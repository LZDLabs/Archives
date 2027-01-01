// Lê o personalidade.md (raiz do projeto) e mantém a lista semanal de gírias.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mistralChat } from './mistral-client.js';

const FILE = process.env.PERSONALITY_FILE || fileURLToPath(new URL('../../personalidade.md', import.meta.url));
const SLANG_FILE = process.env.SLANG_FILE || './data/girias.json';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const RETRY = 6 * 60 * 60 * 1000;
const MAX_CHARS = 4000;

let cache = { mtime: -1, rules: [] };
let slang = null;
let nextTry = 0;

function loadRules() {
  try {
    const mtime = statSync(FILE).mtimeMs;
    if (mtime !== cache.mtime) {
      const rules = readFileSync(FILE, 'utf8').split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => /^(--|—|–)/.test(line))
        .map(line => line.replace(/^[-—–]+\s*/, ''))
        .filter(Boolean);
      cache = { mtime, rules };
    }
  } catch {
    cache = { mtime: -1, rules: [] };
  }
  return cache.rules;
}

const wantsSlang = rule => /pesquis/i.test(rule) && /(jovens|g[ií]ria)/i.test(rule);

function loadSlang() {
  if (!slang) {
    try { slang = JSON.parse(readFileSync(SLANG_FILE, 'utf8')); } catch { slang = { at: 0, text: '' }; }
  }
  return slang;
}

// Texto para juntar no prompt das IAs do bot.
export function personalityPrompt() {
  const rules = loadRules();
  const parts = [];
  const own = rules.filter(rule => !wantsSlang(rule)).map(rule => `- ${rule}`).join('\n').slice(0, MAX_CHARS);
  if (own) parts.push(`PERSONALIDADE (definida pelo dono do bot, tem prioridade sobre o estilo padrão):\n${own}`);
  const words = rules.some(wantsSlang) ? loadSlang().text : '';
  if (words) parts.push(`GÍRIAS DO MOMENTO (só vocabulário, use quando encaixar):\n${words}`);
  return parts.join('\n\n');
}

// Atualiza as gírias em segundo plano, no máximo 1 vez por semana.
export async function refreshSlang() {
  const now = Date.now();
  if (now < nextTry || now - loadSlang().at < WEEK || !loadRules().some(wantsSlang)) return false;
  nextTry = now + RETRY;
  const date = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
  try {
    const text = await mistralChat({
      messages: [{
        role: 'user',
        content: `Pesquise na web as gírias e memes que os jovens brasileiros mais usam agora (${date}). Responda só com uma lista de até 15 linhas no formato "- gíria = significado curto". Sem links, sem introdução. Não inclua termos sexuais, preconceituosos ou ofensivos.`
      }],
      temperature: 0.3,
      max_tokens: 700
    }, { timeoutMs: 45000, label: 'gírias', search: true });
    const lines = cleanSearchText(text).split('\n').map(line => line.trim())
      .filter(line => /^[-*•].+[=:–—]/.test(line) && line.length < 160).slice(0, 15);
    if (lines.length < 3) return false;
    slang = { at: now, text: lines.join('\n') };
    mkdirSync('./data', { recursive: true });
    writeFileSync(SLANG_FILE, JSON.stringify(slang));
    console.log(`[GÍRIAS] lista atualizada (${lines.length})`);
    return true;
  } catch (error) {
    console.log('[GÍRIAS] não consegui atualizar:', error?.message || error);
    return false;
  }
}

// A pesquisa da Groq deixa marcas de fonte no texto, tipo 【1†L3-L9】.
export function cleanSearchText(text) {
  return String(text || '').replace(/【[^】]*】/g, '').replace(/[ \t]{2,}/g, ' ').trim();
}
