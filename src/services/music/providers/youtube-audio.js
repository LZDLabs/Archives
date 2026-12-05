import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import YTdownload from '@hoangquyet/ytdown';
import ffmpegPath from '../../../utils/ffmpeg.js';
import { spawn } from 'node:child_process';
import { existsSync, accessSync, constants as fsConstants } from 'node:fs';

const MAX_AUDIO_BYTES = Number(process.env.MUSIC_MAX_BYTES || 20 * 1024 * 1024);
const CACHE_DIR = path.resolve(process.env.MUSIC_CACHE_DIR || './data/music-cache');
const CACHE_TTL = Number(process.env.MUSIC_CACHE_TTL || 6 * 60 * 60 * 1000);
const CACHE_MAX_BYTES = Number(process.env.MUSIC_CACHE_MAX_BYTES || 64 * 1024 * 1024);
const CACHE_MAX_FILES = Number(process.env.MUSIC_CACHE_MAX_FILES || 24);

function cacheFile(videoId) {
  return path.join(CACHE_DIR, `${videoId}.mp3`);
}

async function pruneCache() {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    const names = await fs.readdir(CACHE_DIR);
    const now = Date.now();
    const files = [];

    for (const name of names) {
      const file = path.join(CACHE_DIR, name);
      try {
        const stat = await fs.stat(file);
        if (!stat.isFile()) continue;
        if (now - stat.mtimeMs > CACHE_TTL) {
          await fs.rm(file, { force: true });
          continue;
        }
        files.push({ file, size: stat.size, mtimeMs: stat.mtimeMs });
      } catch {}
    }

    files.sort((a, b) => b.mtimeMs - a.mtimeMs);

    let keptBytes = 0;
    let keptFiles = 0;
    for (const entry of files) {
      const fits = keptFiles < CACHE_MAX_FILES && keptBytes + entry.size <= CACHE_MAX_BYTES;
      if (!fits) {
        await fs.rm(entry.file, { force: true }).catch(() => {});
        continue;
      }
      keptFiles += 1;
      keptBytes += entry.size;
    }
  } catch {}
}

async function readCache(videoId) {
  try {
    const file = cacheFile(videoId);
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs > CACHE_TTL) return null;
    const buffer = await fs.readFile(file);
    if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) return null;
    return buffer;
  } catch {
    return null;
  }
}

async function writeCache(videoId, buffer) {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await pruneCache();
    await fs.writeFile(cacheFile(videoId), buffer);
    await pruneCache();
  } catch (error) {
    console.error('[TOGI MUSIC CACHE]', error);
  }
}

function resolveVideoUrl(video) {
  const url = String(video?.url || '').trim();
  if (url) return url;

  const videoId = String(video?.videoId || '').trim();
  if (videoId) return `https://www.youtube.com/watch?v=${videoId}`;

  throw new Error('URL do vídeo do YouTube inválida.');
}

// Escolhe a qualidade pela duração para o MP3 caber no limite, em vez de
// recusar músicas longas. 128 kbps cabe ~20 min em 20 MB; acima disso a
// qualidade cai aos poucos (mínimo 32 kbps mono, ~80 min).
const BITRATE_STEPS = [128, 96, 64, 48, 32];
const TARGET_BYTES = Math.floor(MAX_AUDIO_BYTES * 0.92);

function pickStartBitrate(durationSeconds) {
  const seconds = Number(durationSeconds) || 0;
  if (!seconds) return 128;
  const fits = Math.floor((TARGET_BYTES * 8) / seconds / 1000);
  return BITRATE_STEPS.find(step => step <= fits) ?? 32;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args]);
    const errors = [];
    ffmpeg.stderr.on('data', chunk => errors.push(chunk));
    ffmpeg.once('error', reject);
    ffmpeg.once('close', code => {
      if (code !== 0) {
        return reject(new Error(`FFmpeg falhou (${code}): ${Buffer.concat(errors).toString().slice(0, 500)}`));
      }
      resolve();
    });
  });
}

export async function transcodeToMp3(inputPath, durationSeconds = 0) {
  if (!ffmpegPath) throw new Error('FFmpeg não foi encontrado no servidor.');

  const outputPath = path.join(os.tmpdir(), `togi-${Date.now()}-${Math.random().toString(16).slice(2)}.mp3`);
  const first = pickStartBitrate(durationSeconds);

  try {
    for (const kbps of BITRATE_STEPS.filter(step => step <= first)) {
      const channels = kbps <= 48 ? '1' : '2';
      await runFfmpeg(['-y', '-i', inputPath, '-vn', '-ac', channels, '-ar', '44100', '-b:a', `${kbps}k`, '-f', 'mp3', outputPath]);
      const buffer = await fs.readFile(outputPath);
      if (!buffer.length) throw new Error('FFmpeg gerou áudio vazio.');
      if (buffer.length <= MAX_AUDIO_BYTES) return buffer;
      console.warn(`[TOGI MUSIC] ${kbps} kbps ainda ficou grande (${Math.round(buffer.length / 1048576)} MB); reduzindo a qualidade.`);
    }
    throw new Error(`A música é longa demais para enviar pelo WhatsApp (limite de ${Math.round(MAX_AUDIO_BYTES / 1048576)} MB mesmo na menor qualidade).`);
  } finally {
    await fs.rm(outputPath, { force: true }).catch(() => {});
  }
}

// ───────────── yt-dlp (downloader principal) ─────────────
// O YouTube bloqueia muitos servidores de datacenter ("Sign in to confirm
// you're not a bot" / HTTP 403). O yt-dlp é atualizado com frequência e aceita
// cookies de uma conta logada, que é o que normalmente resolve esse bloqueio.
//   YTDLP_PATH       caminho do yt-dlp (padrão: procura no PATH)
//   YOUTUBE_COOKIES  arquivo cookies.txt (padrão: ./data/youtube-cookies.txt)
//   YOUTUBE_PROXY    proxy opcional, ex.: http://usuario:senha@host:porta

function findYtDlp() {
  const candidates = [process.env.YTDLP_PATH, ...String(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(dir => path.join(dir, 'yt-dlp'))];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try { accessSync(candidate, fsConstants.X_OK); return candidate; } catch {}
  }
  return null;
}

function cookiesFile() {
  const file = path.resolve(process.env.YOUTUBE_COOKIES || './data/youtube-cookies.txt');
  return existsSync(file) ? file : null;
}

// Clientes do YouTube que o yt-dlp pode imitar. Quando o YouTube bloqueia um
// (403 / "Sign in to confirm you're not a bot"), outro costuma passar. O bot
// tenta em ordem e lembra o último que funcionou, que vira o primeiro da fila.
//   YTDLP_CLIENTS=web_safari,mweb,default   (ordem personalizada)
const YTDLP_CLIENTS = String(process.env.YTDLP_CLIENTS || 'web_safari,mweb,default,android_vr,tv_simply,web_embedded')
  .split(',').map(item => item.trim()).filter(Boolean);
const YTDLP_TOTAL_BUDGET_MS = Number(process.env.YTDLP_TOTAL_BUDGET_MS || 40000);
let preferredClient = null;

// Resume o erro do yt-dlp em poucas palavras, incluindo os avisos que
// explicam a causa (ex.: formatos escondidos por falta de PO Token).
function summarizeYtDlpError(raw) {
  const text = String(raw || '');
  const poToken = /PO Token|po_token|missing a url/i.test(text);
  if (/Sign in to confirm|LOGIN_REQUIRED|not a bot/i.test(text)) return 'pede login (bloqueio anti-robô)';
  if (/Requested format is not available|Only images are available/i.test(text)) {
    return poToken ? 'formatos escondidos (YouTube exigiu PO Token)' : 'nenhum formato de áudio oferecido';
  }
  if (/HTTP Error 403/i.test(text)) return poToken ? '403 (YouTube exigiu PO Token)' : '403 bloqueado';
  if (/page needs to be reloaded/i.test(text)) return 'página recusada';
  if (/Video unavailable|Private video|removed/i.test(text)) return 'vídeo indisponível';
  const line = text.split('\n').find(item => /ERROR/i.test(item)) || text;
  return line.replace(/^.*?ERROR:\s*(\[[^\]]+\]\s*[\w-]+:\s*)?/i, '').replace(/\s+/g, ' ').trim().slice(0, 90);
}

function runYtDlp(bin, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const errors = [];
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`excedeu ${Math.round(timeoutMs / 1000)}s`)); }, timeoutMs);
    child.stderr.on('data', chunk => errors.push(chunk));
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      reject(new Error(summarizeYtDlpError(Buffer.concat(errors).toString())));
    });
  });
}

async function findAudioFile(dir) {
  for (const name of await fs.readdir(dir).catch(() => [])) {
    if (!name.startsWith('audio.')) continue;
    const file = path.join(dir, name);
    const stat = await fs.stat(file).catch(() => null);
    if (stat?.isFile() && stat.size > 0) return file;
  }
  return null;
}

async function downloadWithYtDlp(videoUrl, tempDir) {
  const bin = findYtDlp();
  if (!bin) throw new Error('yt-dlp não instalado');

  const baseArgs = [
    '--no-playlist', '--no-progress', '--no-part',
    '--socket-timeout', '15',
    '--js-runtimes', `node:${process.execPath}`,
    // Prefere só o áudio. Alguns clientes (ex.: web_safari) só oferecem vídeo
    // com áudio junto; aí pega a MENOR resolução (o áudio é o mesmo) em vez do
    // vídeo em alta, que deixava o download ~20x maior e mais lento.
    '-f', process.env.YTDLP_FORMAT || 'bestaudio/best[height<=240]/worst[acodec!=none]/best',
    '--concurrent-fragments', '4'
  ];
  const cookies = cookiesFile();
  if (cookies) {
    // Cópia por download: o yt-dlp regrava o arquivo de cookies, e dois
    // .play ao mesmo tempo poderiam corromper o original.
    const copy = path.join(tempDir, 'cookies.txt');
    await fs.copyFile(cookies, copy);
    baseArgs.push('--cookies', copy);
  }
  if (process.env.YOUTUBE_PROXY) baseArgs.push('--proxy', process.env.YOUTUBE_PROXY);

  // Opções extras manuais. Um "youtube:player_client=X" ali vira só o
  // primeiro cliente da fila; os outros continuam como reserva.
  const extra = String(process.env.YTDLP_EXTRA_ARGS || '').trim().split(/\s+/).filter(Boolean);
  let configuredClients = [];
  for (let i = 0; i < extra.length; i++) {
    const match = extra[i].match(/^youtube:player_client=(.+)$/);
    if (!match) continue;
    configuredClients = match[1].split(',').map(item => item.trim()).filter(Boolean);
    const dropFrom = extra[i - 1] === '--extractor-args' ? i - 1 : i;
    extra.splice(dropFrom, i - dropFrom + 1);
    break;
  }
  const clients = [...new Set([preferredClient, ...configuredClients, ...YTDLP_CLIENTS].filter(Boolean))];

  const startedAt = Date.now();
  const failures = [];
  const knownGood = preferredClient;
  let loginWalls = 0;
  for (const client of clients) {
    const remaining = YTDLP_TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 5000) { failures.push('tempo esgotado'); break; }

    const attemptDir = path.join(tempDir, `yt-${client}`);
    await fs.mkdir(attemptDir, { recursive: true });
    const args = [...baseArgs, ...extra];
    args.push('--extractor-args', `youtube:player_client=${client}`);
    args.push('-o', path.join(attemptDir, 'audio.%(ext)s'), videoUrl);

    try {
      await runYtDlp(bin, args, remaining);
      const file = await findAudioFile(attemptDir);
      if (!file) throw new Error('não gerou arquivo de áudio');
      if (preferredClient !== client) {
        preferredClient = client;
        console.log(`[TOGI MUSIC] yt-dlp: cliente "${client}" funcionou e será usado primeiro.`);
      }
      return file;
    } catch (error) {
      const message = String(error?.message || error);
      failures.push(`${client}: ${message}`);
      await fs.rm(attemptDir, { recursive: true, force: true }).catch(() => {});

      // "Pede login" e "vídeo indisponível" costumam valer para o VÍDEO, não
      // para o cliente: o YouTube bloqueia vídeo por vídeo. Nesses casos não
      // adianta testar todos os clientes; é melhor o .play passar logo para o
      // próximo resultado da busca. E o cliente bom não deve ser "esquecido".
      const perVideo = /pede login|vídeo indisponível/.test(message) ||
        (client === knownGood && /nenhum formato|formatos escondidos/.test(message));
      if (perVideo) {
        loginWalls += 1;
        if (client === knownGood || loginWalls >= 2) break;
        continue;
      }
      if (client === preferredClient) preferredClient = null;
    }
  }
  throw new Error(`yt-dlp — ${failures.join('; ')}${cookies ? '' : ' (sem cookies do YouTube)'}`);
}

// Mantém o yt-dlp atualizado: o YouTube muda com frequência e versões antigas
// param de funcionar. Atualiza ao iniciar e depois a cada 24h (YTDLP_AUTO_UPDATE=0 desliga).
function autoUpdateYtDlp() {
  if (process.env.YTDLP_AUTO_UPDATE === '0') return;
  const bin = findYtDlp();
  if (!bin) return;
  const child = spawn(bin, ['-U'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const output = [];
  child.stdout.on('data', chunk => output.push(chunk));
  child.stderr.on('data', chunk => output.push(chunk));
  child.once('error', () => {});
  child.once('close', () => {
    const text = Buffer.concat(output).toString();
    if (/Updated yt-dlp to/i.test(text)) console.log(`[TOGI MUSIC] ${text.match(/Updated yt-dlp to[^\n]*/i)[0]}`);
    else if (/ERROR/i.test(text)) console.warn(`[TOGI MUSIC] Não consegui atualizar o yt-dlp: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
  });
}
autoUpdateYtDlp();
setInterval(autoUpdateYtDlp, 24 * 60 * 60 * 1000).unref?.();

// ───────────── ytdown (alternativa) ─────────────
async function downloadWithYtdown(videoUrl, tempDir) {
  // "output" é a PASTA de saída no ytdown (não o caminho do arquivo).
  const outDir = path.join(tempDir, 'ytdown');
  const result = await YTdownload.down(videoUrl, {
    audioOnly: true,
    output: outDir,
    ffmpegPath: ffmpegPath || null
  });

  const candidates = [result?.path, result?.audioPath, result?.filePath].filter(Boolean);
  for (const name of await fs.readdir(outDir).catch(() => [])) candidates.push(path.join(outDir, name));
  for (const candidate of candidates) {
    const stat = await fs.stat(candidate).catch(() => null);
    if (stat?.isFile() && stat.size > 0) return candidate;
  }
  throw new Error('o downloader não gerou um arquivo de áudio utilizável');
}

async function downloadRawAudio(videoUrl) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'togi-ytdown-'));
  const errors = [];

  for (const [label, method] of [['yt-dlp', downloadWithYtDlp], ['ytdown', downloadWithYtdown]]) {
    // Se o yt-dlp já viu o vídeo pedir login, o ytdown vai bater no mesmo
    // bloqueio: pula para economizar tempo para o próximo resultado.
    if (label === 'ytdown' && /pede login|nenhum formato|formatos escondidos/.test(errors.join(' '))) continue;
    try {
      return { inputPath: await method(videoUrl, tempDir), tempDir };
    } catch (error) {
      const message = String(error?.message || error);
      errors.push(message.startsWith(label) ? message : `${label}: ${message}`);
    }
  }

  await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  throw new Error(`Falha no download do YouTube — ${errors.join(' | ')}`);
}

export async function downloadYouTubeAudio(video) {
  const videoId = String(video?.videoId || '').trim();
  if (!videoId) throw new Error('ID do vídeo do YouTube inválido.');

  await pruneCache();
  const cached = await readCache(videoId);
  if (cached) {
    return {
      buffer: cached,
      mimeType: 'audio/mpeg',
      extension: 'mp3',
      cached: true
    };
  }

  const videoUrl = resolveVideoUrl(video);
  const { inputPath, tempDir } = await downloadRawAudio(videoUrl);

  try {
    const buffer = await transcodeToMp3(inputPath, video?.duration);
    await writeCache(videoId, buffer);

    return {
      buffer,
      mimeType: 'audio/mpeg',
      extension: 'mp3',
      cached: false
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
