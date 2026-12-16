// Cliente único da Mistral para a Togi AI e o SDS.
// - fila global: um pedido por vez, com intervalo mínimo (a conta gratuita
//   recusa pedidos muito seguidos com HTTP 429 — era isso que fazia a IA
//   "às vezes" ficar indisponível);
// - tenta de novo sozinho em limite (429), erro do servidor (5xx) e rede.
import { getTogiAIConfig } from './togi-ai-config.js';

const MIN_GAP_MS = Number(process.env.MISTRAL_MIN_GAP_MS || 1200);
const MAX_ATTEMPTS = 4;
let chain = Promise.resolve();
let lastAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export class MistralError extends Error {
  constructor(message, { status = 0, kind = 'erro', retryable = false } = {}) {
    super(message);
    this.name = 'MistralError';
    this.status = status;
    this.kind = kind;
    this.retryable = retryable;
  }
}

// Mensagem curta e clara para mostrar no WhatsApp.
export function explainMistralError(error) {
  const kind = error?.kind;
  if (kind === 'sem-chave') return 'a chave da Mistral (MISTRAL_API_KEY) não está no .env do servidor.';
  if (kind === 'plano') return 'a conta da Mistral não tem plano ativo para a API. Ative um plano (o "Experiment" é grátis) em console.mistral.ai.';
  if (kind === 'chave') return 'a chave da Mistral foi recusada (inválida ou apagada). Gere outra no painel da Mistral.';
  if (kind === 'limite') return 'muitas mensagens ao mesmo tempo (limite da Mistral). Tenta de novo em alguns segundos.';
  if (kind === 'tempo') return 'a Mistral demorou demais para responder.';
  if (kind === 'rede') return 'o servidor não conseguiu se conectar à Mistral.';
  if (kind === 'servidor') return 'a Mistral está com instabilidade agora.';
  return 'erro inesperado ao falar com a Mistral.';
}

async function requestOnce(body, timeoutMs) {
  const config = getTogiAIConfig();
  const apiKey = String(config.mistral.apiKey || '').trim();
  if (!apiKey) throw new MistralError('MISTRAL_API_KEY não configurada.', { kind: 'sem-chave' });

  let response;
  try {
    response = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: String(config.mistral.model || 'mistral-small-latest'), stream: false, ...body }),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new MistralError(`Mistral demorou mais de ${timeoutMs}ms.`, { kind: 'tempo', retryable: true });
    }
    const cause = error?.cause?.code || error?.cause?.message || error?.message || 'falha de rede';
    throw new MistralError(`Sem conexão com a Mistral (${cause}).`, { kind: 'rede', retryable: true });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = data?.error?.message || data?.message || data?.detail || `HTTP ${response.status}`;
    const status = response.status;
    if (status === 402 || /subscription|billing|plan/i.test(details)) throw new MistralError(`Mistral: ${details}`, { status, kind: 'plano' });
    if (status === 401 || status === 403) throw new MistralError(`Mistral recusou a chave: ${details}`, { status, kind: 'chave' });
    if (status === 429) {
      const wait = Number(response.headers.get('retry-after')) * 1000 || 0;
      throw Object.assign(new MistralError(`Limite da Mistral: ${details}`, { status, kind: 'limite', retryable: true }), { wait });
    }
    if (status >= 500) throw new MistralError(`Mistral instável: ${details}`, { status, kind: 'servidor', retryable: true });
    throw new MistralError(`Mistral: ${details}`, { status });
  }

  const content = data?.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map(part => typeof part === 'string' ? part : part?.text || '').join('').trim()
    : String(content || '').trim();
  if (!text) throw new MistralError('Mistral não retornou texto.', { kind: 'servidor', retryable: true });
  return text;
}

// body: { messages, temperature, max_tokens, response_format, ... }
export function mistralChat(body, { timeoutMs = 30000, label = 'IA' } = {}) {
  const job = chain.then(async () => {
    let lastError;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const wait = MIN_GAP_MS - (Date.now() - lastAt);
      if (wait > 0) await sleep(wait);
      lastAt = Date.now();
      try {
        return await requestOnce(body, timeoutMs);
      } catch (error) {
        lastError = error;
        if (!error?.retryable || attempt === MAX_ATTEMPTS) break;
        const backoff = error.wait || (error.kind === 'limite' ? 2000 * attempt : 1000 * attempt);
        console.log(`[MISTRAL] ${label}: ${error.message} — tentando de novo (${attempt + 1}/${MAX_ATTEMPTS}) em ${Math.round(backoff / 1000)}s`);
        await sleep(Math.min(backoff, 15000));
      }
    }
    throw lastError;
  });
  chain = job.catch(() => {});
  return job;
}
