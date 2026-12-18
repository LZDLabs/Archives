// O YouTube muda o site direto e o yt-dlp antigo para de baixar (é o que faz
// o .play "cair e voltar"). Atualiza o yt-dlp ao ligar o bot e a cada 12h.
import { spawn } from 'node:child_process';
import { findYtDlp } from './providers/youtube-audio.js';

const EVERY_MS = 12 * 60 * 60 * 1000;
let started = false;

function updateOnce() {
  const bin = findYtDlp();
  if (!bin) return;
  const channel = process.env.YTDLP_UPDATE_TO || 'nightly';
  const child = spawn(bin, ['--update-to', channel], { stdio: ['ignore', 'pipe', 'pipe'] });
  const out = [];
  child.stdout.on('data', chunk => out.push(chunk));
  child.stderr.on('data', chunk => out.push(chunk));
  const timer = setTimeout(() => child.kill('SIGKILL'), 120000);
  child.once('error', () => clearTimeout(timer));
  child.once('close', () => {
    clearTimeout(timer);
    const text = Buffer.concat(out).toString();
    if (/Updated yt-dlp to/i.test(text)) console.log(`[TOGI MUSIC] ${text.match(/Updated yt-dlp to[^\n]*/i)[0]}`);
    else if (/package manager|pip|permission|denied/i.test(text)) console.log('[TOGI MUSIC] Não consegui atualizar o yt-dlp sozinho (foi instalado pelo pacman/pip ou sem permissão).');
  });
}

export function startYtDlpAutoUpdate() {
  if (started || process.env.YTDLP_AUTO_UPDATE === '0') return;
  started = true;
  setTimeout(updateOnce, 15000).unref?.();
  setInterval(updateOnce, EVERY_MS).unref?.();
}
