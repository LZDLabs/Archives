// Diagnóstico rápido: node scripts/diagnostico.mjs
import 'dotenv/config';
import { testAIProvider, explainMistralError } from '../src/services/mistral-client.js';
import { searchWeb } from '../src/services/ai-search.js';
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
