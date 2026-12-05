import fs from 'node:fs';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

// Localiza um executável do FFmpeg que realmente exista.
// Ordem: FFMPEG_PATH (.env) → binário do ffmpeg-static → "ffmpeg" no PATH.
// O ffmpeg-static só baixa o binário no script de instalação do npm; se esse
// script não rodou (npm com scripts bloqueados, --ignore-scripts, falha de
// rede), o caminho existe na teoria mas o arquivo não, e toda conversão de
// áudio/vídeo falhava com "spawn ENOENT".

function isExecutable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function findInPath(name) {
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = process.platform === 'win32' ? [`${name}.exe`, name] : [name];
  for (const dir of dirs) {
    for (const candidate of names) {
      const full = path.join(dir, candidate);
      if (isExecutable(full)) return full;
    }
  }
  return null;
}

function resolveFfmpeg() {
  const fromEnv = String(process.env.FFMPEG_PATH || '').trim();
  if (fromEnv && isExecutable(fromEnv)) return fromEnv;
  if (ffmpegStatic && isExecutable(ffmpegStatic)) return ffmpegStatic;
  return findInPath('ffmpeg');
}

export const ffmpegPath = resolveFfmpeg();

if (!ffmpegPath) {
  console.warn('⚠️ FFmpeg não encontrado: .play, efeitos de áudio e figurinhas animadas não vão funcionar. Instale o ffmpeg no servidor ou defina FFMPEG_PATH no .env.');
}

export default ffmpegPath;
