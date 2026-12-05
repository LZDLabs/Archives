import fs from 'node:fs/promises';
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

async function downloadRawAudio(videoUrl) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'togi-ytdown-'));

  try {
    // "output" é a PASTA de saída no ytdown (não o caminho do arquivo).
    // O arquivo gerado vem em result.path; antes o bot criava uma subpasta
    // "audio" que nunca era apagada do /tmp.
    const result = await YTdownload.down(videoUrl, {
      audioOnly: true,
      output: tempDir,
      ffmpegPath: ffmpegPath || null
    });

    const candidates = [result?.path, result?.audioPath, result?.filePath].filter(Boolean);
    for (const name of await fs.readdir(tempDir).catch(() => [])) candidates.push(path.join(tempDir, name));

    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile() && stat.size > 0) return { inputPath: candidate, tempDir };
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
