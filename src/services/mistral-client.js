// Cliente único de IA para a Togi AI e o SDS (Groq, Gemini ou Mistral).
// - fila global: um pedido por vez, com intervalo mínimo;
// - tenta de novo sozinho em erro do servidor (5xx), rede e demora;
// - se uma IA estourar o limite grátis, recusar a chave ou pedir plano,
//   passa para a próxima que tiver chave no .env e deixa a primeira
//   "descansando" até o limite voltar.
import { getAIProvider, getAIProviders } from './togi-ai-config.js';

const MIN_GAP_MS = Number(process.env.MISTRAL_MIN_GAP_MS || 1200);
const MAX_ATTEMPTS = 3;
const cooldown = new Map(); // id da IA -> até quando não usar
let chain = Promise.resolve();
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
  if (kind === 'servidor') return `a ${ai.name} está com instabilidade agora.`;
  return `erro inesperado ao falar com a ${ai.name}.`;
}

async function requestOnce(ai, body, timeoutMs, light) {
  const payload = { ...body };
  // Modelos do Gemini "pensam" antes de responder e isso gasta o limite de
  // tokens; com limite baixo a resposta saía vazia.
  if (ai.id === 'gemini' && payload.max_tokens) payload.max_tokens = Math.max(payload.max_tokens * 4, 2048);
  const model = light ? ai.lightModel : ai.model;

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
    if (status === 429 || /rate.?limit|quota|exhausted/i.test(details)) {
      const wait = Number(response.headers.get('retry-after')) * 1000 || 0;
      throw Object.assign(new MistralError(`Limite de ${ai.name}: ${details}`, { status, kind: 'limite', ai }), { wait });
    }
    if (status === 402 || /subscription|billing/i.test(details)) throw new MistralError(`${ai.name}: ${details}`, { status, kind: 'plano', ai });
    if (status === 401 || status === 403 || /api.?key/i.test(details)) throw new MistralError(`${ai.name} recusou a chave: ${details}`, { status, kind: 'chave', ai });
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

async function tryProvider(ai, body, timeoutMs, label, light) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const wait = MIN_GAP_MS - (Date.now() - lastAt);
    if (wait > 0) await sleep(wait);
    lastAt = Date.now();
    try {
      return await requestOnce(ai, body, timeoutMs, light);
    } catch (error) {
      lastError = error;
      // limite curto (por minuto): espera um pouco uma vez antes de trocar de IA
      if (error.kind === 'limite' && attempt === 1 && error.wait && error.wait <= 8000) {
        console.log(`[IA] ${label}: ${error.message} — esperando ${Math.ceil(error.wait / 1000)}s`);
        await sleep(error.wait);
        continue;
      }
      if (!error?.retryable || attempt === MAX_ATTEMPTS) break;
      console.log(`[IA] ${label}: ${error.message} — tentando de novo (${attempt + 1}/${MAX_ATTEMPTS})`);
      await sleep(1000 * attempt);
    }
  }
  throw lastError;
}

// body: { messages, temperature, max_tokens, response_format, ... }
// light: usa o modelo leve (o SDS usa, para gastar menos do limite grátis).
export function mistralChat(body, { timeoutMs = 30000, label = 'IA', light = false } = {}) {
  const job = chain.then(async () => {
    const all = getAIProviders();
    if (!all.length) throw new MistralError('Nenhuma chave de IA no .env.', { kind: 'sem-chave', ai: getAIProvider() });
    const now = Date.now();
    const ready = all.filter(ai => (cooldown.get(ai.id) || 0) <= now);
    const resting = all.filter(ai => (cooldown.get(ai.id) || 0) > now)
      .sort((a, b) => cooldown.get(a.id) - cooldown.get(b.id));
    const queue = ready.length ? ready : resting.slice(0, 1);

    let lastError;
    for (const ai of queue) {
      try {
        return await tryProvider(ai, body, timeoutMs, label, light);
      } catch (error) {
        lastError = error;
        if (!['limite', 'plano', 'chave'].includes(error?.kind)) break;
        const rest = error.kind === 'limite' ? Math.min(Math.max(error.wait || 0, 60000), 3600000) : 600000;
        cooldown.set(ai.id, Date.now() + rest);
        const next = queue[queue.indexOf(ai) + 1];
        console.log(`[IA] ${label}: ${error.message}${next ? ` — trocando para ${next.name}` : ''}`);
      }
    }
    throw lastError;
  });
  chain = job.catch(() => {});
  return job;
}

// Testa uma IA específica, sem trocar para a reserva (usado no diagnóstico).
export function testAIProvider(ai) {
  return tryProvider(ai, { messages: [{ role: 'user', content: 'Responda só: ok' }], max_tokens: 20 }, 30000, 'diagnóstico', false);
}
