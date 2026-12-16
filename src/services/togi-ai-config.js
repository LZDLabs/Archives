function readEnv(name, fallback = '') {
  const raw = String(process.env[name] ?? '').trim();
  if (!raw) return fallback;

  const first = raw[0];
  const last = raw.at(-1);
  if ((first === '"' || first === "'") && last === first && raw.length >= 2) {
    return raw.slice(1, -1).trim();
  }

  return raw;
}

// IAs aceitas (todas no formato de chat da OpenAI). Ordem padrão: Groq
// (grátis e com limite diário alto), Gemini, Mistral. AI_PROVIDER no .env
// escolhe a primeira. Se uma estourar o limite, o bot passa para a próxima
// que tiver chave.
const PROVIDERS = {
  groq: {
    name: 'Groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keyEnv: 'GROQ_API_KEY',
    modelEnv: 'GROQ_MODEL',
    model: 'llama-3.3-70b-versatile',
    // modelo leve (limite diário bem maior) para o SDS, que analisa muitas mensagens
    lightModelEnv: 'GROQ_MODEL_LEVE',
    lightModel: 'llama-3.1-8b-instant',
    keysUrl: 'console.groq.com/keys'
  },
  gemini: {
    name: 'Gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keyEnv: 'GEMINI_API_KEY',
    modelEnv: 'GEMINI_MODEL',
    model: 'gemini-flash-latest',
    lightModelEnv: 'GEMINI_MODEL_LEVE',
    lightModel: 'gemini-flash-lite-latest',
    keysUrl: 'aistudio.google.com/apikey'
  },
  mistral: {
    name: 'Mistral',
    url: 'https://api.mistral.ai/v1/chat/completions',
    keyEnv: 'MISTRAL_API_KEY',
    modelEnv: 'MISTRAL_MODEL',
    model: 'mistral-small-latest',
    keysUrl: 'console.mistral.ai/api-keys'
  }
};
const ORDER = ['groq', 'gemini', 'mistral'];

function build(id) {
  const p = PROVIDERS[id];
  const model = readEnv(p.modelEnv, p.model);
  const lightModel = p.lightModelEnv ? readEnv(p.lightModelEnv, p.lightModel) : model;
  return { id, ...p, apiKey: readEnv(p.keyEnv), model, lightModel };
}

// Todas as IAs com chave, na ordem em que serão tentadas.
export function getAIProviders() {
  const wanted = readEnv('AI_PROVIDER').toLowerCase();
  const ids = PROVIDERS[wanted] ? [wanted, ...ORDER.filter(id => id !== wanted)] : ORDER;
  return ids.map(build).filter(p => p.apiKey);
}

export function getAIProvider() {
  return getAIProviders()[0] || build(ORDER[0]);
}

export function getTogiAIConfig() {
  const ai = getAIProvider();
  return {
    provider: ai.id,
    ai,
    maxTokens: 500,
    temperature: 0.9,
    historyMessages: 10,
    // compatibilidade com o código antigo
    mistral: { apiKey: ai.apiKey, model: ai.model }
  };
}

export default getTogiAIConfig;
