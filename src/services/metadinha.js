import { createHash } from 'node:crypto';

const SEARCH_SOURCES = [
  {
    name: 'Bing Images',
    // aspect-wide: pede imagens largas (onde ficam os pares lado a lado).
    buildUrl: (query, page = 0, wide = true) =>
      `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&form=HDRSC2&adlt=strict&first=${page * 35 + 1}${wide ? '&qft=%2Bfilterui%3Aaspect-wide' : ''}`,
    marker: '"murl":"'
  },
  {
    name: 'Google Images',
    buildUrl: (query, page = 0) =>
      `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}&start=${page * 20}`,
    marker: '"ou":"'
  }
];

const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36';
const debug = (...args) => { if (process.env.METADINHA_DEBUG) console.log('[METADINHA]', ...args); };

const STYLE_QUERIES = {
  mm: ['two boys matching pfp', 'boys matching icons', 'male matching pfp', 'best friends boys matching icons', 'bros matching pfp'],
  ff: ['two girls matching pfp', 'girls matching icons', 'female matching pfp', 'best friends girls matching icons', 'bff matching pfp'],
  mf: ['couple matching pfp', 'boy girl matching icons', 'couple matching icons', 'his and hers matching pfp', 'matching pfp for couples'],
  random: ['matching pfp', 'matching icons', 'matching pfp pair', 'duo matching pfp', 'matching profile pictures']
};

// Temas em português -> termo de busca (em inglês acha muito mais resultado).
export const METADINHA_THEMES = {
  anime: 'anime', manga: 'manga', dark: 'dark aesthetic', sombrio: 'dark aesthetic', fofo: 'cute', fofa: 'cute', cute: 'cute',
  gato: 'cat', gatos: 'cat', cachorro: 'dog', cachorros: 'dog', urso: 'bear', aesthetic: 'aesthetic', estetica: 'aesthetic', estético: 'aesthetic',
  kpop: 'kpop', bts: 'bts', naruto: 'naruto', onepiece: 'one piece', 'one piece': 'one piece', jujutsu: 'jujutsu kaisen',
  demonslayer: 'demon slayer', 'demon slayer': 'demon slayer', dragonball: 'dragon ball', 'dragon ball': 'dragon ball',
  bleach: 'bleach', chainsaw: 'chainsaw man', 'chainsaw man': 'chainsaw man', hellokitty: 'hello kitty', 'hello kitty': 'hello kitty',
  sanrio: 'sanrio', kuromi: 'kuromi', desenho: 'cartoon', cartoon: 'cartoon', emo: 'emo', grunge: 'grunge', y2k: 'y2k',
  coquette: 'coquette', pixel: 'pixel art', meme: 'meme', memes: 'meme', engracado: 'funny', engraçado: 'funny',
  homemaranha: 'spiderman', 'homem aranha': 'spiderman', spiderman: 'spiderman', batman: 'batman', marvel: 'marvel',
  disney: 'disney', ghibli: 'studio ghibli', pokemon: 'pokemon', minecraft: 'minecraft', roblox: 'roblox', games: 'gaming',
  jogo: 'gaming', bob: 'spongebob', 'bob esponja': 'spongebob', simpsons: 'simpsons', shrek: 'shrek', sonic: 'sonic',
  natal: 'christmas', halloween: 'halloween', 'dia dos namorados': 'valentines', flor: 'flower', flores: 'flowers',
  lua: 'moon sun', sol: 'sun moon', anjo: 'angel devil', demonio: 'angel devil', vintage: 'vintage', preto: 'black and white'
};

export const METADINHA_POPULAR = ['anime', 'dark', 'fofo', 'gato', 'kpop', 'naruto', 'jujutsu', 'demon slayer', 'sanrio', 'desenho', 'emo', 'y2k', 'homem aranha', 'pokemon', 'ghibli', 'meme', 'lua', 'anjo'];

export function resolveMetadinhaTheme(theme) {
  const clean = normalize(theme).toLowerCase();
  if (!clean) return null;
  const plain = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return METADINHA_THEMES[clean] || METADINHA_THEMES[plain] || METADINHA_THEMES[plain.replace(/\s+/g, '')] || clean;
}

function normalize(value) {
  return String(value || '')
    .trim()
    .replaceAll('\n', ' ')
    .replaceAll('\r', ' ')
    .replaceAll('\t', ' ')
    .split(' ')
    .filter(Boolean)
    .join(' ')
    .slice(0, 60);
}

function decodeHtml(value) {
  return String(value || '')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

function extractMarkedUrls(html, marker) {
  const urls = [];
  const seen = new Set();
  let cursor = 0;

  while (true) {
    const start = html.indexOf(marker, cursor);
    if (start === -1) break;

    const valueStart = start + marker.length;
    const valueEnd = html.indexOf('"', valueStart);
    if (valueEnd === -1) break;

    const url = html.slice(valueStart, valueEnd).replaceAll('\\/', '/');

    if ((url.startsWith('http://') || url.startsWith('https://')) && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }

    cursor = valueEnd + 1;
  }

  return urls;
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      'user-agent': UA,
      'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8'
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) throw new Error(`Fonte respondeu HTTP ${response.status}`);
  return response.text();
}

async function downloadImage(url) {
  const response = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36',
      accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) throw new Error(`Imagem respondeu HTTP ${response.status}`);

  const contentType = response.headers.get('content-type') || '';
  const buffer = Buffer.from(await response.arrayBuffer());

  if (buffer.length > 8 * 1024 * 1024) throw new Error('Imagem muito grande.');
  if (!contentType.startsWith('image/')) throw new Error('Resultado não é uma imagem.');

  return { buffer, mimeType: contentType.split(';')[0] || 'image/jpeg', url };
}

async function cut(sharp, buffer, region) {
  return sharp(buffer).extract(region).jpeg({ quality: 92 }).toBuffer();
}

// Procura a "emenda" entre as duas fotos perto do meio da imagem: ou uma
// borda forte (cor muda de repente de cima a baixo) ou uma faixa lisa (o
// espaço entre as fotos). Imagem comum (um personagem só, uma cena) não tem
// isso, e aí NÃO cortamos — antes cortava no meio e saía cabeça/barriga.
async function findSeam(sharp, buffer, width) {
  const W = Math.min(400, width);
  const { data, info } = await sharp(buffer).resize({ width: W }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const px = (x, y) => data[y * w + x];

  const diff = new Array(w).fill(0); // diferença média entre coluna x-1 e x
  const flat = new Array(w).fill(0); // desvio da coluna (0 = coluna lisa)
  for (let x = 0; x < w; x++) {
    let sum = 0, sumSq = 0, d = 0;
    for (let y = 0; y < h; y++) {
      const v = px(x, y);
      sum += v; sumSq += v * v;
      if (x > 0) d += Math.abs(v - px(x - 1, y));
    }
    diff[x] = d / h;
    flat[x] = Math.sqrt(Math.max(0, sumSq / h - (sum / h) ** 2));
  }
  const sorted = [...diff].slice(1).sort((a, b) => a - b);
  const baseline = sorted[Math.floor(sorted.length / 2)] || 1;
  const from = Math.floor(w * 0.44), to = Math.ceil(w * 0.56);

  // 1) faixa lisa (espaço entre as fotos), com conteúdo dos dois lados.
  let run = null;
  for (let x = from; x <= to; x++) {
    if (flat[x] < 4) {
      if (!run) run = { start: x, end: x }; else run.end = x;
    } else if (run) break;
  }
  if (run && flat[Math.max(0, run.start - 3)] > 12 && flat[Math.min(w - 1, run.end + 3)] > 12) {
    const scale = width / w;
    return { left: Math.round(run.start * scale), right: Math.round((run.end + 1) * scale), kind: 'faixa' };
  }

  // 2) borda forte: a coluna da emenda destoa muito das outras.
  let best = -1, bestDiff = 0;
  for (let x = from; x <= to; x++) if (diff[x] > bestDiff) { bestDiff = diff[x]; best = x; }
  if (best > 0 && bestDiff >= Math.max(18, baseline * 4)) {
    const cut = Math.round(best * width / w);
    return { left: cut, right: cut, kind: 'borda' };
  }
  return null;
}

// Aceita só metadinha lado a lado (2:1) com emenda visível no meio.
export async function splitMatchingPair(image) {
  try {
    const sharpModule = await import('sharp');
    const sharp = sharpModule.default || sharpModule;
    const metadata = await sharp(image.buffer).metadata();

    const width = Number(metadata.width || 0);
    const height = Number(metadata.height || 0);
    const ratio = width / height;
    if (height < 150 || ratio < 1.75 || ratio > 2.3) return null;

    const seam = await findSeam(sharp, image.buffer, width);
    if (!seam) return null;

    const halves = [
      { left: 0, top: 0, width: seam.left, height },
      { left: seam.right, top: 0, width: width - seam.right, height }
    ];
    // Cada lado precisa ser praticamente quadrado (formato de foto de perfil).
    if (halves.some(r => r.width / height < 0.82 || r.width / height > 1.22)) return null;

    const pair = await Promise.all(halves.map(region => cut(sharp, image.buffer, region)));
    return pair.map(buffer => ({ buffer, mimeType: 'image/jpeg', sourceUrl: image.url }));
  } catch {
    return null;
  }
}

const looksLikePair = (w, h) => !w || !h || (w / h >= 1.75 && w / h <= 2.3);

// DuckDuckGo devolve JSON com largura/altura: dá para filtrar antes de baixar.
async function searchDuckDuckGo(query, page = 0) {
  const home = await fetchText(`https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`);
  const vqd = /vqd=["']?([\d-]+)["']?/.exec(home)?.[1];
  if (!vqd) throw new Error('DuckDuckGo sem token');
  const response = await fetch(`https://duckduckgo.com/i.js?l=wt-wt&o=json&q=${encodeURIComponent(query)}&vqd=${vqd}&f=,,,,,&p=1${page ? `&s=${page * 100}` : ''}`, {
    headers: { 'user-agent': UA, referer: 'https://duckduckgo.com/', accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`DuckDuckGo HTTP ${response.status}`);
  const data = await response.json();
  return (data.results || [])
    .filter(r => r.image && looksLikePair(Number(r.width), Number(r.height)))
    .map(r => r.image);
}

export function buildMetadinhaQueries(theme = 'anime', type = 'random') {
  const cleanTheme = resolveMetadinhaTheme(theme) || 'anime';
  const bases = STYLE_QUERIES[type] || STYLE_QUERIES.random;
  const extras = ['', 'side by side', '2 in 1', 'split'];

  return bases.flatMap(base => extras.map(extra => `${cleanTheme} ${base} ${extra}`.trim()));
}

export function getMetadinhaOptions() {
  return [
    { key: 'mm', label: '👦👦 Amigos' },
    { key: 'ff', label: '👧👧 Amigas' },
    { key: 'mf', label: '💑 Casal' },
    { key: 'random', label: '🎲 Aleatório' }
  ];
}

export function getPublicSearchSources() {
  return SEARCH_SOURCES.map(source => source.name);
}

// Lembra o que já foi enviado em cada chat para não repetir metadinha.
const SENT_LIMIT = 400;
const sentByChat = new Map();

function wasSent(chat, key) {
  return sentByChat.get(chat || 'geral')?.has(key);
}

function markSent(chat, key) {
  const id = chat || 'geral';
  const set = sentByChat.get(id) || new Set();
  set.add(key);
  while (set.size > SENT_LIMIT) set.delete(set.values().next().value);
  sentByChat.set(id, set);
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function collectCandidates(queries, chat) {
  // Sorteia buscas e páginas diferentes a cada pedido: é isso que evita
  // a mesma metadinha sair sempre (antes era sempre a 1ª da 1ª página).
  const jobs = [];
  for (const query of shuffle(queries).slice(0, 4)) {
    const page = Math.floor(Math.random() * 3);
    for (const source of SEARCH_SOURCES) {
      jobs.push({ name: source.name, run: async () => extractMarkedUrls(decodeHtml(await fetchText(source.buildUrl(query, page))), source.marker) });
    }
    jobs.push({ name: 'DuckDuckGo', run: () => searchDuckDuckGo(query, page) });
  }

  const results = await Promise.allSettled(jobs.map(job => job.run()));
  const stats = {};
  const seen = new Set();
  const fresh = [];
  const old = [];
  results.forEach((result, i) => {
    const name = jobs[i].name;
    stats[name] ||= { ok: 0, erro: 0, urls: 0, ultimoErro: '' };
    if (result.status !== 'fulfilled') {
      stats[name].erro += 1;
      stats[name].ultimoErro = result.reason?.message || String(result.reason);
      return;
    }
    stats[name].ok += 1;
    stats[name].urls += result.value.length;
    for (const url of result.value) {
      if (seen.has(url)) continue;
      seen.add(url);
      (wasSent(chat, url) ? old : fresh).push(url);
    }
  });
  lastStats.fontes = stats;
  debug('fontes', JSON.stringify(stats));
  return { fresh: shuffle(fresh), old: shuffle(old) };
}

async function findPair(urls, chat, allowRepeat = false) {
  // Baixa em lotes paralelos para responder rápido.
  for (let i = 0; i < Math.min(urls.length, 96); i += 8) {
    const batch = urls.slice(i, i + 8);
    const pairs = await Promise.allSettled(batch.map(async url => {
      const image = await downloadImage(url);
      const pair = await splitMatchingPair(image);
      if (!pair) throw new Error('não é par');
      const fingerprint = createHash('sha1').update(image.buffer).digest('hex');
      if (!allowRepeat && wasSent(chat, fingerprint)) throw new Error('repetida');
      return { url, fingerprint, pair };
    }));
    for (const p of pairs) {
      const reason = p.status === 'fulfilled' ? 'par encontrado' : (p.reason?.message || 'erro');
      lastStats.imagens[reason] = (lastStats.imagens[reason] || 0) + 1;
    }
    const found = pairs.find(p => p.status === 'fulfilled');
    if (found) {
      markSent(chat, found.value.url);
      markSent(chat, found.value.fingerprint);
      return found.value.pair;
    }
  }
  return null;
}

// Resumo da última busca (para diagnosticar no servidor).
let lastStats = { fontes: {}, imagens: {} };
export function getLastMetadinhaStats() { return lastStats; }

export async function searchMetadinhaImages(theme = 'anime', type = 'random', chat = '') {
  lastStats = { fontes: {}, imagens: {} };
  const queries = buildMetadinhaQueries(theme, type);

  for (let round = 0; round < 2; round++) {
    const { fresh, old } = await collectCandidates(queries, chat);
    const pair = await findPair(fresh, chat);
    if (pair) return pair;
    // Última tentativa: aceita uma que já saiu, melhor que não mandar nada.
    if (round === 1 && old.length) {
      const again = await findPair(old, chat, true);
      if (again) return again;
    }
  }

  console.log('[METADINHA] nenhum par encontrado:', JSON.stringify(lastStats));
  throw new Error('Não encontrei um par de metadinhas compatível com esse tema. Tente outro tema.');
}
