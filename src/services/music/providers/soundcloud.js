// Reserva do .play quando o YouTube bloqueia o servidor: procura a MESMA
// música no SoundCloud (pelo yt-dlp, sem conta) e só aceita se o título
// bater com o que foi pedido. Nunca manda música "nada a ver".
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { findYtDlp, transcodeToMp3 } from './youtube-audio.js';

const STOP = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'the', 'of', 'and', 'ft', 'feat', 'musica', 'music', 'official', 'video', 'clipe', 'audio', 'lyrics', 'letra']);

function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function words(value) {
  return normalize(value).split(' ').filter(word => word && !STOP.has(word));
}

// Quanto do pedido aparece no título/artista (0 a 1).
export function matchScore(query, title, artist = '') {
  const wanted = words(query);
  if (!wanted.length) return 0;
  const have = new Set(words(`${title} ${artist}`));
  const found = wanted.filter(word => have.has(word) || [...have].some(h => h.length >= 4 && word.length >= 4 && (h.startsWith(word) || word.startsWith(h))));
  return found.length / wanted.length;
}

function run(bin, args, timeoutMs, wantStdout = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', wantStdout ? 'pipe' : 'ignore', 'pipe'] });
    const out = [];
    const err = [];
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('demorou demais')); }, timeoutMs);
    child.stdout?.on('data', chunk => out.push(chunk));
    child.stderr.on('data', chunk => err.push(chunk));
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) return resolve(Buffer.concat(out).toString());
      const line = Buffer.concat(err).toString().split('\n').find(item => /ERROR/i.test(item)) || 'falhou';
      reject(new Error(line.replace(/^.*?ERROR:\s*/i, '').trim().slice(0, 120)));
    });
  });
}

export async function searchSoundCloudTracks(query, max = 6) {
  const bin = findYtDlp();
  if (!bin) return [];
  const json = await run(bin, ['--flat-playlist', '-J', '--socket-timeout', '15', `scsearch${max}:${query}`], 30000, true);
  const entries = JSON.parse(json)?.entries || [];
  return entries
    .map(entry => ({
      title: String(entry.title || '').trim(),
      artist: String(entry.uploader || entry.artist || 'Artista desconhecido').trim(),
      url: String(entry.url || entry.webpage_url || '').trim(),
      duration: Number(entry.duration || 0),
      views: Number(entry.view_count || 0),
      thumbnail: String(entry.thumbnails?.at?.(-1)?.url || entry.thumbnail || ''),
      score: matchScore(query, entry.title, entry.uploader)
    }))
    // pelo menos 2/3 das palavras do pedido no título; descarta prévias de 30s
    .filter(item => item.url && item.score >= 0.65 && (!item.duration || item.duration > 40))
    .sort((a, b) => b.score - a.score);
}

export async function downloadSoundCloudAudio(url) {
  const bin = findYtDlp();
  if (!bin) throw new Error('yt-dlp não instalado');
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'togi-sc-'));
  try {
    await run(bin, ['--no-playlist', '--no-progress', '--no-part', '--socket-timeout', '15', '-f', 'bestaudio/best', '-o', path.join(tempDir, 'audio.%(ext)s'), url], 60000);
    const name = (await fs.readdir(tempDir)).find(item => item.startsWith('audio.'));
    if (!name) throw new Error('não gerou arquivo');
    const buffer = await transcodeToMp3(path.join(tempDir, name));
    return { buffer, mimeType: 'audio/mpeg', extension: 'mp3' };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
