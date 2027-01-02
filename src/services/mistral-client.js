// Cliente único de IA para a Togi AI e o SDS (Groq, Gemini ou Mistral).
// - duas filas (conversa e SDS), um pedido por vez em cada, com intervalo mínimo;
// - tenta de novo sozinho em erro do servidor (5xx), rede e demora;
// - se uma IA estourar o limite grátis, recusar a chave ou pedir plano,
//   passa para a próxima que tiver chave no .env e deixa a primeira
//   "descansando" até o limite voltar.
import { getAIProvider, getAIProviders } from './togi-ai-config.js';

const MIN_GAP_MS = Number(process.env.MISTRAL_MIN_GAP_MS || 1200);
const MAX_ATTEMPTS = 3;
const cooldown = new Map(); // IA:modelo -> até quando não usar
const failures = new Map(); // IA:modelo -> último erro, enquanto descansa
const MAX_WAIT_MS = 25000;  // limite por minuto: espera até isso antes de desistir
const chains = { chat: Promise.resolve(), sds: Promise.resolve(), vision: Promise.resolve() }; // o SDS não espera a conversa
let lastAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export class MistralError extends Error {
  constructor(message, { status = 0, kind = 'erro', retryable = false, ai = null } = {}) {
    super(message);
    this.name = 'MistralError';
    this.status = status;
    this.kind = kind;
    this.retryable = retryable;
    this.ai = ai;
  }
}

// Mensagem curta e clara para mostrar no WhatsApp.
export function explainMistralError(error) {
  const ai = error?.ai || getAIProvider();
  const kind = error?.kind;
  if (kind === 'sem-chave') return 'nenhuma chave de IA no .env do servidor. Crie uma grátis em console.groq.com/keys e coloque GROQ_API_KEY no .env.';
  if (kind === 'plano') return `a conta da ${ai.name} não tem plano ativo para a API (pede assinatura/cartão). Use a Groq grátis: crie a chave em console.groq.com/keys e coloque GROQ_API_KEY no .env.`;
  if (kind === 'chave') return `a chave da ${ai.name} foi recusada (inválida ou apagada). Gere outra em ${ai.keysUrl}.`;
  if (kind === 'limite') return `o limite grátis da ${ai.name} acabou por agora. Tenta de novo daqui a pouco (ou coloque mais uma chave de outra IA no .env para o bot trocar sozinho).`;
  if (kind === 'tempo') return `a ${ai.name} demorou demais para responder.`;
  if (kind === 'rede') return `o servidor não conseguiu se conectar à ${ai.name}.`;
  if (kind === 'modelo') return `o modelo de IA configurado da ${ai.name} não existe mais.`;
  if (kind === 'servidor') return `a ${ai.name} está com instabilidade agora.`;
  return `erro inesperado ao falar com a ${ai.name}.`;
}

async function requestOnce(ai, body, timeoutMs, model, search) {
  const payload = { ...body };
  // Modelos do Gemini "pensam" antes de responder e isso gasta o limite de
  // tokens; com limite baixo a resposta saía vazia.
  if (ai.id === 'gemini' && payload.max_tokens) payload.max_tokens = Math.max(payload.max_tokens * 4, 2048);
  // Os gpt-oss da Groq também "pensam" e isso conta no limite de tokens.
  if (ai.id === 'groq' && model.startsWith('openai/gpt-oss')) {
    payload.reasoning_effort ||= 'low';
    if (payload.max_tokens) payload.max_tokens += search || payload.reasoning_effort !== 'low' ? (search ? 2000 : 1200) : 700;
  } else if (ai.id === 'groq' && model.startsWith('qwen/')) {
    payload.reasoning_effort = 'none';
  } else {
    delete payload.reasoning_effort;
  }
  if (search) {
    payload.tools = [{ type: 'browser_search' }];
    payload.tool_choice = 'required';
  }

  let response;
  try {
    response = await fetch(ai.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.apiKey}` },
      body: JSON.stringify({ model, stream: false, ...payload }),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new MistralError(`${ai.name} demorou mais de ${timeoutMs}ms.`, { kind: 'tempo', retryable: true, ai });
    }
    const cause = error?.cause?.code || error?.cause?.message || error?.message || 'falha de rede';
    throw new MistralError(`Sem conexão com ${ai.name} (${cause}).`, { kind: 'rede', retryable: true, ai });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const raw = Array.isArray(data) ? data[0] : data;
    const details = raw?.error?.message || raw?.message || raw?.detail || `HTTP ${response.status}`;
    const status = response.status;
    if (status === 429 || status === 413 || /rate.?limit|quota|exhausted/i.test(details)) {
      const wait = Number(response.headers.get('retry-after')) * 1000 || 0;
      throw Object.assign(new MistralError(`Limite de ${ai.name}: ${details}`, { status, kind: 'limite', ai }), { wait });
    }
    if (status === 402 || /subscription|billing/i.test(details)) throw new MistralError(`${ai.name}: ${details}`, { status, kind: 'plano', ai });
    if (status === 401 || status === 403 || /api.?key/i.test(details)) throw new MistralError(`${ai.name} recusou a chave: ${details}`, { status, kind: 'chave', ai });
    if (status === 404 || /model.*(not exist|not found|decommission|deprecat)/i.test(details)) throw new MistralError(`${ai.name}: ${details}`, { status, kind: 'modelo', ai });
    if (status >= 500) throw new MistralError(`${ai.name} instável: ${details}`, { status, kind: 'servidor', retryable: true, ai });
    throw new MistralError(`${ai.name}: ${details}`, { status, ai });
  }

  const content = data?.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map(part => typeof part === 'string' ? part : part?.text || '').join('').trim()
    : String(content || '').trim();
  if (!text) throw new MistralError(`${ai.name} não retornou texto.`, { kind: 'servidor', retryable: true, ai });
  return text;
}

async function tryProvider(ai, body, timeoutMs, label, model, once = false, search = once) {
  let lastError;
  // pesquisa é demorada: uma tentativa só, para não travar a fila
  const maxAttempts = once ? 1 : MAX_ATTEMPTS;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const wait = MIN_GAP_MS - (Date.now() - lastAt);
    if (wait > 0) await sleep(wait);
    lastAt = Date.now();
    try {
      return await requestOnce(ai, body, timeoutMs, model, search);
    } catch (error) {
      lastError = error;
      // limite curto (por minuto): espera um pouco uma vez antes de trocar de IA
      if (error.kind === 'limite' && attempt < maxAttempts && attempt === 1 && error.wait && error.wait <= 8000) {
        console.log(`[IA] ${label}: ${error.message} — esperando ${Math.ceil(error.wait / 1000)}s`);
        await sleep(error.wait);
        continue;
      }
      if (!error?.retryable || attempt === maxAttempts) break;
      console.log(`[IA] ${label}: ${error.message} — tentando de novo (${attempt + 1}/${maxAttempts})`);
      await sleep(1000 * attempt);
    }
  }
  throw lastError;
}

// body: { messages, temperature, max_tokens, response_format, ... }
// light: usa o modelo leve (o SDS usa, para gastar menos do limite grátis).
// casual: conversa do grupo; na Groq começa pelo modelo que fala mais natural.
// vision: a mensagem tem imagem; usa só modelos que enxergam.
// search: pesquisa na web antes de responder (só a Groq tem).
export function mistralChat(body, { timeoutMs = 30000, label = 'IA', light = false, search = false, vision = false, casual = false } = {}) {
  const lane = vision ? 'vision' : light ? 'sds' : 'chat';
  const job = chains[lane].then(async () => {
    const all = getAIProviders();
    if (!all.length) throw new MistralError('Nenhuma chave de IA no .env.', { kind: 'sem-chave', ai: getAIProvider() });
    // Cada IA entra com o modelo pedido e, de reserva, o outro modelo dela.
    const options = all
      .filter(ai => !search || (ai.id === 'groq' && ai.model.startsWith('openai/gpt-oss')))
      .flatMap(ai => (vision ? [ai.visionModel].filter(Boolean) : [...new Set(light || search ? [ai.lightModel, ai.model] : (casual && ai.id === 'groq' ? [ai.visionModel, ai.model, ai.lightModel] : [ai.model, ai.lightModel, ai.visionModel]).filter(Boolean))]).map(model => ({ ai, model, key: `${ai.id}:${model}` })));
    if (!options.length && vision) throw new MistralError('Nenhuma IA com chave enxerga imagem.', { kind: 'sem-visao', ai: getAIProvider() });
    if (!options.length) throw new MistralError('Pesquisa na web precisa da GROQ_API_KEY.', { kind: 'sem-pesquisa', ai: getAIProvider() });
    const until = option => cooldown.get(option.key) || 0;
    const now = Date.now();
    const ready = options.filter(option => until(option) <= now);
    const queue = ready.length ? ready : options.sort((a, b) => until(a) - until(b)).slice(0, 1);

    const skip = new Set(); // IA com a chave recusada: não adianta tentar o outro modelo
    for (const option of queue) {
      const { ai, model, key } = option;
      if (skip.has(ai.id)) continue;
      try {
        const answer = await tryProvider(ai, body, timeoutMs, label, model, search || vision, search);
        failures.delete(key);
        return answer;
      } catch (error) {
        failures.set(key, error);
        if (!['limite', 'plano', 'chave', 'modelo', 'servidor'].includes(error?.kind)) throw error;
        if (error.kind === 'servidor') { console.log(`[IA] ${label}: ${model}: ${error.message}`); continue; }
        // Limite estourado só na pesquisa não tira o modelo da conversa normal.
        if (search && error.kind === 'limite') { console.log(`[IA] ${label}: ${model}: ${error.message}`); continue; }
        const rest = error.kind === 'limite' ? Math.min(error.wait ? error.wait + 1000 : 60000, 3600000) : 600000;
        cooldown.set(key, Date.now() + rest);
        if (['plano', 'chave'].includes(error.kind)) {
          skip.add(ai.id);
          for (const other of options) if (other.ai.id === ai.id) cooldown.set(other.key, Date.now() + rest);
        }
        console.log(`[IA] ${label}: ${model}: ${error.message}`);
      }
    }
    // Só falta o limite por minuto voltar: espera e tenta mais uma vez.
    const limited = option => failures.get(option.key)?.kind === 'limite';
    if (lane === 'chat' && !search) {
      const next = options.filter(limited).sort((a, b) => until(a) - until(b))[0];
      const wait = next ? until(next) - Date.now() : Infinity;
      if (wait <= MAX_WAIT_MS) {
        console.log(`[IA] ${label}: tudo no limite, esperando ${Math.max(0, Math.ceil(wait / 1000))}s`);
        if (wait > 0) await sleep(wait);
        try { return await tryProvider(next.ai, body, timeoutMs, label, next.model, true, false); }
        catch (error) { failures.set(next.key, error); }
      }
    }
    // Mostra o erro da IA principal, e não o de uma reserva sem plano.
    const errors = options.map(option => failures.get(option.key)).filter(Boolean);
    throw errors.find(error => !['plano', 'chave'].includes(error.kind)) || errors[0];
  });
  chains[lane] = job.catch(() => {});
  return job;
}

// Testa uma IA específica, sem trocar para a reserva (usado no diagnóstico).
export function testAIProvider(ai, body = { messages: [{ role: 'user', content: 'Responda só: ok' }], max_tokens: 20 }) {
  return tryProvider(ai, body, 30000, 'diagnóstico', ai.model);
}
