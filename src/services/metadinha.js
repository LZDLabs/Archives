import { createHash } from 'node:crypto';

const SEARCH_SOURCES = [
  {
    name: 'Bing Images',
    buildUrl: (query, page = 0) =>
      `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&form=HDRSC2&adlt=strict&first=${page * 35 + 1}`,
    marker: '"murl":"'
  },
  {
    name: 'Google Images',
    buildUrl: (query, page = 0) =>
      `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}&start=${page * 20}`,
    marker: '"ou":"'
  }
];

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
      'user-agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36',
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

async function splitMatchingPair(image) {
  try {
    const sharpModule = await import('sharp');
    const sharp = sharpModule.default || sharpModule;
    const metadata = await sharp(image.buffer).metadata();

    const width = Number(metadata.width || 0);
    const height = Number(metadata.height || 0);
    if (width < 500 || height < 500) return null;

    const ratio = width / height;

    // Cada metade precisa ser aproximadamente QUADRADA.
    // Isso impede pegar uma foto de duas pessoas e cortar na cintura.
    if (ratio < 1.78 || ratio > 2.22) return null;

    const halfWidth = Math.floor(width / 2);
    const halfRatio = halfWidth / height;

    if (halfRatio < 0.82 || halfRatio > 1.18) return null;

    const left = await sharp(image.buffer)
      .extract({ left: 0, top: 0, width: halfWidth, height })
      .jpeg({ quality: 92 })
      .toBuffer();

    const right = await sharp(image.buffer)
      .extract({ left: halfWidth, top: 0, width: width - halfWidth, height })
      .jpeg({ quality: 92 })
      .toBuffer();

    return [
      { buffer: left, mimeType: 'image/jpeg', sourceUrl: image.url },
      { buffer: right, mimeType: 'image/jpeg', sourceUrl: image.url }
    ];
  } catch {
    return null;
  }
}

export function buildMetadinhaQueries(theme = 'anime', type = 'random') {
  const cleanTheme = resolveMetadinhaTheme(theme) || 'anime';
  const bases = STYLE_QUERIES[type] || STYLE_QUERIES.random;
  const extras = ['side by side', 'pfp 2 in 1', 'split pfp', 'matching pfp collage', 'icons pair'];

  return bases.flatMap(base => extras.map(extra => `${cleanTheme} ${base} ${extra}`));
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
    for (const source of SEARCH_SOURCES) {
      jobs.push({ source, query, page: Math.floor(Math.random() * 3) });
    }
  }

  const results = await Promise.allSettled(jobs.map(async ({ source, query, page }) => {
    const html = await fetchText(source.buildUrl(query, page));
    return extractMarkedUrls(decodeHtml(html), source.marker);
  }));

  const seen = new Set();
  const fresh = [];
  const old = [];
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const url of result.value) {
      if (seen.has(url)) continue;
      seen.add(url);
      (wasSent(chat, url) ? old : fresh).push(url);
    }
  }
  return { fresh: shuffle(fresh), old: shuffle(old) };
}

async function findPair(urls, chat) {
  // Baixa em lotes paralelos para responder rápido.
  for (let i = 0; i < Math.min(urls.length, 60); i += 6) {
    const batch = urls.slice(i, i + 6);
    const pairs = await Promise.allSettled(batch.map(async url => {
      const image = await downloadImage(url);
      const pair = await splitMatchingPair(image);
      if (!pair) throw new Error('não é par');
      const fingerprint = createHash('sha1').update(image.buffer).digest('hex');
      if (wasSent(chat, fingerprint)) throw new Error('repetida');
      return { url, fingerprint, pair };
    }));
    const found = pairs.find(p => p.status === 'fulfilled');
    if (found) {
      markSent(chat, found.value.url);
      markSent(chat, found.value.fingerprint);
      return found.value.pair;
    }
  }
  return null;
}

export async function searchMetadinhaImages(theme = 'anime', type = 'random', chat = '') {
  const queries = buildMetadinhaQueries(theme, type);

  for (let round = 0; round < 2; round++) {
    const { fresh, old } = await collectCandidates(queries, chat);
    const pair = await findPair(fresh, chat);
    if (pair) return pair;
    // Última tentativa: aceita uma que já saiu, melhor que não mandar nada.
    if (round === 1 && old.length) {
      const again = await findPair(old, '');
      if (again) return again;
    }
  }

  throw new Error('Não encontrei um par de metadinhas compatível com esse tema. Tente outro tema.');
}
