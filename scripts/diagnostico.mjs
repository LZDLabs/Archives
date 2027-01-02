// Diagnóstico rápido: node scripts/diagnostico.mjs
import 'dotenv/config';
import { existsSync, openSync, readSync, fstatSync } from 'node:fs';
import sharp from 'sharp';
import { testAIProvider, explainMistralError } from '../src/services/mistral-client.js';
import { searchWeb } from '../src/services/ai-search.js';
import { buildMessages } from '../src/services/togi-alive.js';
import { look } from '../src/services/alive-stickers.js';
import { getAIProviders } from '../src/services/togi-ai-config.js';

const line = () => console.log('━'.repeat(40));
const providers = getAIProviders();

line();
console.log('🤖 TOGI AI');
if (!providers.length) console.log('Nenhuma chave de IA no .env ❌ (coloque GROQ_API_KEY — grátis em console.groq.com/keys)');
for (const [i, ai] of providers.entries()) {
  console.log(`${i === 0 ? 'Principal' : 'Reserva'}: ${ai.name} (${ai.keyEnv}: ${ai.apiKey.slice(0, 6)}…, ${ai.apiKey.length} caracteres) · modelo ${ai.model} · SDS ${ai.lightModel}`);
  const started = Date.now();
  try {
    const answer = await testAIProvider(ai);
    console.log(`  Teste real: ✅ respondeu "${answer}" em ${Date.now() - started}ms`);
  } catch (error) {
    console.log(`  Teste real: ❌ ${error.message}`);
    console.log(`  Explicação: ${explainMistralError(error)}`);
  }
}

if (providers.length) {
  try { console.log(`🔎 Pesquisa na web: ✅ ${(await searchWeb('principal notícia do Brasil hoje')).replace(/\s+/g, ' ').slice(0, 200)}`); }
  catch (error) { console.log(`🔎 Pesquisa na web: ❌ ${error.message}`); }
  // Figurinha de teste: um quadrado vermelho.
  try {
    const red = await sharp({ create: { width: 128, height: 128, channels: 3, background: '#ff0000' } }).webp().toBuffer();
    const seen = await look(red);
    console.log(`🖼️ Ver figurinhas: ${/vermelh/i.test(seen.description) ? '✅' : '⚠️ respondeu, mas não acertou o vermelho:'} ${seen.description}`);
  } catch (error) { console.log(`🖼️ Ver figurinhas: ❌ ${error.message}`); }
}

// Como cada modelo fala: serve para escolher o mais natural.
const groq = providers.find(ai => ai.id === 'groq');
if (groq) {
  const LZ = '1@x';
  const talk = [[LZ, 'LZ', 'Ladrão de figurinhas'], ['bot', 'Togi', 'peguei emprestado'], ['2@x', 'Ana', 'alguém viu meu carregador?'], [LZ, 'LZ', 'Você nem tem figurinha']]
    .map(([who, name, text], i) => ({ who, name, text, target: who === 'bot' ? 'LZ' : who === LZ ? 'Togi' : '', at: Date.now() - (4 - i) * 30000 }));
  console.log('🗣️ Jeito de falar (LZ disse: "Você nem tem figurinha"):');
  for (const model of new Set([groq.visionModel, groq.model, groq.lightModel])) {
    try {
      const messages = buildMessages({ msgs: talk, topics: [] }, { kind: 'called', entries: [talk.at(-1)] }, 'Teste', []);
      console.log(`  ${model}: ${(await testAIProvider({ ...groq, model }, { messages, temperature: 0.8, max_tokens: 300 })).replace(/\s+/g, ' ').slice(0, 250)}`);
    } catch (error) { console.log(`  ${model}: ❌ ${error.message.replace(/org_\w+/g, 'org').slice(0, 200)}`); }
  }
}

// Últimos erros reais da IA, para saber qual limite estourou.
const LOG = '/var/log/togi-bot.log';
if (existsSync(LOG)) {
  const fd = openSync(LOG, 'r');
  const size = fstatSync(fd).size;
  const buffer = Buffer.alloc(Math.min(size, 300000));
  readSync(fd, buffer, 0, buffer.length, size - buffer.length);
  const errors = buffer.toString().split('\n').filter(l => /\[(IA|TOGI VIVO|PESQUISA|FIGURINHAS)\]/.test(l)).slice(-12);
  console.log(`📄 Últimos avisos da IA e das figurinhas: ${errors.length ? '' : 'nenhum'}`);
  for (const l of errors) console.log('  ' + l.replace(/org_\w+/g, 'org').slice(0, 260));
}

line();
console.log('🛡️ ANTI-PALAVRÃO / SDS POR GRUPO');
try {
  await import('../src/database/index.js'); // aplica as colunas novas, se faltar
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(process.env.DATABASE_PATH || './data/togi.sqlite');
  const rows = sqlite.prepare('SELECT jid, subject, anti_profanity, sds_enabled, sds_ai_rules, sds_ai_fights FROM groups').all();
  if (!rows.length) console.log('Nenhum grupo no banco ainda.');
  for (const row of rows) {
    console.log(`• ${row.subject || row.jid}: anti-palavrão ${row.anti_profanity ? 'LIGADO' : 'desligado'} · palavras SDS ${row.sds_enabled ? 'LIGADO' : 'desligado'} · IA regras ${row.sds_ai_rules ? 'LIGADA' : 'desligada'} · brigas ${row.sds_ai_fights ? 'LIGADO' : 'desligado'}`);
  }
} catch (error) {
  console.log('Não consegui ler o banco:', error.message);
}
console.log('Obs.: ADMs do grupo e donos do bot NÃO são punidos (nem pelo anti-palavrão).');
line();
process.exit(0);
