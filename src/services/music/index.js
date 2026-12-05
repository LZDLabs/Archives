import { resolveMusic } from './resolver.js';
import { getAudioPayload, getAudioFileName, prepareAudio } from './converter.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { downloadYouTubeAudio, transcodeToMp3 } from './providers/youtube-audio.js';

const MAX_AUDIO_BYTES = Number(process.env.MUSIC_MAX_BYTES || 20 * 1024 * 1024);
// Tamanho máximo do arquivo ORIGINAL baixado das fontes alternativas. Se ele
// passar do limite de envio, é convertido para um MP3 menor em vez de recusado.
const MAX_SOURCE_BYTES = Number(process.env.MUSIC_SOURCE_MAX_BYTES || 150 * 1024 * 1024);

export { resolveMusic, getAudioPayload, getAudioFileName, prepareAudio };

export async function downloadTrack(track) {
  if (track?.source === 'YouTube' && track?.url) {
    const result = await downloadYouTubeAudio(track);
    return {
      buffer: prepareAudio(result.buffer),
      mimeType: result.mimeType,
      extension: result.extension
    };
  }

  const url = String(track?.audiodownload || '').trim();
  if (!url || !/^https:\/\//i.test(url)) {
    throw new Error('Esta faixa não possui uma fonte de áudio disponível.');
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Falha ao baixar o áudio (HTTP ${response.status}).`);

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_SOURCE_BYTES) throw new Error('O arquivo original da fonte alternativa é grande demais.');

  const original = Buffer.from(await response.arrayBuffer());
  if (!original.length) throw new Error('O áudio retornado está vazio.');
  const mimeType = response.headers.get('content-type')?.split(';')[0] || 'audio/mpeg';

  if (original.length <= MAX_AUDIO_BYTES && /mpeg|mp3/i.test(mimeType)) {
    return { buffer: prepareAudio(original), mimeType: 'audio/mpeg', extension: 'mp3' };
  }

  // Grande demais ou em outro formato (FLAC, OGG...): converte para MP3.
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'togi-src-'));
  try {
    const inputPath = path.join(tempDir, 'source');
    await fs.writeFile(inputPath, original);
    const buffer = await transcodeToMp3(inputPath, track?.duration);
    return { buffer: prepareAudio(buffer), mimeType: 'audio/mpeg', extension: 'mp3' };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
