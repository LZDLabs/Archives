import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YTdownload from '@hoangquyet/ytdown';
import ffmpegPath from '../../../utils/ffmpeg.js';
import { spawn } from 'node:child_process';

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

export async function transcodeToMp3(inputPath) {
  if (!ffmpegPath) throw new Error('FFmpeg não foi encontrado.');

  const outputPath = path.join(
    os.tmpdir(),
    `togi-${Date.now()}-${Math.random().toString(16).slice(2)}.mp3`
  );

  await new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inputPath,
      '-vn',
      '-ac',
      '2',
      '-ar',
      '44100',
      '-b:a',
      '128k',
      '-f',
      'mp3',
      outputPath
    ]);

    const errors = [];
    ffmpeg.stderr.on('data', chunk => errors.push(chunk));
    ffmpeg.once('error', reject);
    ffmpeg.once('close', code => {
      if (code !== 0) {
        return reject(new Error(
          `FFmpeg falhou (${code}): ${Buffer.concat(errors).toString().slice(0, 500)}`
        ));
      }
      resolve();
    });
  });

  try {
    const buffer = await fs.readFile(outputPath);
    if (!buffer.length) throw new Error('FFmpeg gerou áudio vazio.');
    if (buffer.length > MAX_AUDIO_BYTES) {
      throw new Error('Áudio convertido excedeu o limite permitido pelo Togi.');
    }
    return buffer;
  } finally {
    await fs.rm(outputPath, { force: true }).catch(() => {});
  }
}

// ───────────── yt-dlp (downloader principal) ─────────────
// O YouTube passou a bloquear o ytdown neste servidor (LOGIN_REQUIRED / 403).
// O yt-dlp, imitando outros "clientes" do YouTube, passa pelo bloqueio.
// Testado no servidor: web_safari, default, mweb, tv_simply e web_embedded
// baixaram; android_vr, tv e ios não. O que funcionar é lembrado e tentado
// primeiro no próximo download.
//   YTDLP_PATH       caminho do yt-dlp (padrão: procura no PATH)
//   YOUTUBE_COOKIES  cookies.txt de uma conta (padrão: ./data/youtube-cookies.txt)
//   YTDLP_CLIENTS    ordem dos clientes (separados por vírgula)
const YTDLP_CLIENTS = String(process.env.YTDLP_CLIENTS || 'web_safari,default,mweb,tv_simply,web_embedded')
  .split(',').map(item => item.trim()).filter(Boolean);
const YTDLP_ATTEMPT_TIMEOUT_MS = 40000;
let workingClient = null;

export function findYtDlp() {
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const candidate of [process.env.YTDLP_PATH, ...dirs.map(dir => path.join(dir, 'yt-dlp'))]) {
    if (!candidate) continue;
    try { fsSync.accessSync(candidate, fsSync.constants.X_OK); return candidate; } catch {}
  }
  return null;
}

function explainYtDlpError(stderr) {
  const text = String(stderr || '');
  if (/Sign in to confirm|LOGIN_REQUIRED|not a bot/i.test(text)) return 'pede login';
  if (/Requested format is not available|Only images are available/i.test(text)) return 'sem formatos';
  if (/HTTP Error 403/i.test(text)) return '403';
  if (/Video unavailable|Private video/i.test(text)) return 'vídeo indisponível';
  const line = text.split('\n').find(item => /ERROR/i.test(item)) || text;
  return line.replace(/^.*?ERROR:\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'erro desconhecido';
}

function runYtDlp(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const errors = [];
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('demorou demais')); }, YTDLP_ATTEMPT_TIMEOUT_MS);
    child.stderr.on('data', chunk => errors.push(chunk));
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(explainYtDlpError(Buffer.concat(errors).toString())));
    });
  });
}

async function downloadWithYtDlp(videoUrl) {
  const bin = findYtDlp();
  if (!bin) throw new Error('yt-dlp não instalado');

  const cookies = path.resolve(process.env.YOUTUBE_COOKIES || './data/youtube-cookies.txt');
  const hasCookies = fsSync.existsSync(cookies);
  const clients = [...new Set([workingClient, ...YTDLP_CLIENTS].filter(Boolean))];
  const failures = [];
  let loginWalls = 0;

  for (const client of clients) {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'togi-ytdlp-'));
    const args = [
      '--no-playlist', '--no-progress', '--no-part', '--socket-timeout', '15',
      '--js-runtimes', `node:${process.execPath}`,
      '--extractor-args', `youtube:player_client=${client}`,
      // Só o áudio; se o cliente só oferecer vídeo com áudio junto, pega a
      // menor resolução (o áudio é o mesmo e o download fica bem menor).
      '-f', 'bestaudio/best[height<=240]/worst[acodec!=none]/best',
      '-o', path.join(tempDir, 'audio.%(ext)s')
    ];
    if (hasCookies) {
      // Cópia: o yt-dlp regrava o arquivo de cookies.
      await fs.copyFile(cookies, path.join(tempDir, 'cookies.txt'));
      args.push('--cookies', path.join(tempDir, 'cookies.txt'));
    }
    args.push(videoUrl);

    try {
      await runYtDlp(bin, args);
      const name = (await fs.readdir(tempDir)).find(item => item.startsWith('audio.'));
      const file = name ? path.join(tempDir, name) : null;
      const stat = file ? await fs.stat(file).catch(() => null) : null;
      if (!stat?.isFile() || !stat.size) throw new Error('não gerou arquivo');
      if (workingClient !== client) console.log(`[TOGI MUSIC] yt-dlp: usando o cliente "${client}".`);
      workingClient = client;
      return file;
    } catch (error) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      const reason = String(error?.message || error);
      failures.push(`${client}: ${reason}`);
      // Quando o YouTube pede login, o bloqueio vale para o VÍDEO, não para o
      // cliente: não adianta testar todos. O .play passa ao próximo resultado.
      const blockedVideo = reason === 'pede login' || reason === 'vídeo indisponível' ||
        (client === workingClient && reason === 'sem formatos');
      if (blockedVideo && (client === workingClient || ++loginWalls >= 2)) break;
    }
  }
  throw new Error(`yt-dlp (${failures.join('; ')})${hasCookies ? '' : ' [sem cookies]'}`);
}

async function downloadRawAudio(videoUrl) {
  let ytDlpError = null;
  try {
    return await downloadWithYtDlp(videoUrl);
  } catch (error) {
    ytDlpError = error;
    // Vídeo bloqueado com pedido de login: o ytdown bate no mesmo bloqueio.
    if (/pede login|sem formatos/.test(String(error?.message))) throw new Error(`Falha no download do YouTube: ${error.message}`);
  }
  try {
    return await downloadWithYtdown(videoUrl);
  } catch (error) {
    throw new Error(`${error?.message || error} | ${ytDlpError?.message || ''}`);
  }
}

// Downloader original (ytdown), sem alterações. Usado como reserva.
async function downloadWithYtdown(videoUrl) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'togi-ytdown-'));
  const inputPath = path.join(tempDir, 'audio');

  try {
    const result = await YTdownload.down(videoUrl, {
      audioOnly: true,
      output: inputPath
    });

    const candidates = [
      result?.path,
      result?.filePath,
      inputPath,
      `${inputPath}.m4a`,
      `${inputPath}.webm`,
      `${inputPath}.mp3`,
      `${inputPath}.opus`
    ].filter(Boolean);

    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile() && stat.size > 0) return candidate;
      } catch {}
    }

    throw new Error('O downloader não gerou um arquivo de áudio utilizável.');
  } catch (error) {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw new Error(`Falha no download do YouTube: ${error?.message || error}`);
  }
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
  const inputPath = await downloadRawAudio(videoUrl);
  const tempDir = path.dirname(inputPath);

  try {
    const buffer = await transcodeToMp3(inputPath);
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
