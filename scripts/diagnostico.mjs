// Diagnóstico rápido: node scripts/diagnostico.mjs
import 'dotenv/config';
import { mistralChat, explainMistralError } from '../src/services/mistral-client.js';
import { getTogiAIConfig } from '../src/services/togi-ai-config.js';

const line = () => console.log('━'.repeat(40));
const config = getTogiAIConfig();
const key = String(config.mistral.apiKey || '');

line();
console.log('🤖 TOGI AI (Mistral)');
console.log(`Chave no .env: ${key ? `SIM (${key.slice(0, 6)}…, ${key.length} caracteres)` : 'NÃO ❌'}`);
console.log(`Modelo: ${config.mistral.model}`);
if (key) {
  const started = Date.now();
  try {
    const answer = await mistralChat({ messages: [{ role: 'user', content: 'Responda só: ok' }], max_tokens: 5 }, { label: 'diagnóstico' });
    console.log(`Teste real: ✅ respondeu "${answer}" em ${Date.now() - started}ms`);
  } catch (error) {
    console.log(`Teste real: ❌ ${error.message}`);
    console.log(`Explicação: ${explainMistralError(error)}`);
  }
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
