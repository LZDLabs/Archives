import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from '../utils/ffmpeg.js';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);
export const MAX_STICKER_VIDEO_SECONDS = 10;
export const MAX_STICKER_MEDIA_BYTES = 25 * 1024 * 1024;

export async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export function unwrapMessageContent(content) {
  let value = content;
  for (let i = 0; i < 5 && value; i++) {
    if (value.ephemeralMessage?.message) value = value.ephemeralMessage.message;
    else if (value.viewOnceMessage?.message) value = value.viewOnceMessage.message;
    else if (value.viewOnceMessageV2?.message) value = value.viewOnceMessageV2.message;
    else if (value.documentWithCaptionMessage?.message) value = value.documentWithCaptionMessage.message;
    else break;
  }
  return value;
}

function detectMedia(content) {
  if (content?.stickerMessage) return { media: content.stickerMessage, type: 'sticker' };
  if (content?.imageMessage) return { media: content.imageMessage, type: 'image' };
  if (content?.videoMessage) return { media: content.videoMessage, type: 'video' };
  return null;
}

export function getStickerMedia(message) {
  const current = unwrapMessageContent(message?.message);
  const direct = detectMedia(current);
  if (direct) return direct;

  const quoted = unwrapMessageContent(current?.extendedTextMessage?.contextInfo?.quotedMessage);
  return detectMedia(quoted);
}

// Limites de tamanho: o WhatsApp recusa/não baixa figurinhas muito grandes.
// Animadas devem ficar abaixo de ~1 MB; estáticas, bem menores.
export const MAX_ANIMATED_STICKER_BYTES = Number(process.env.STICKER_MAX_ANIMATED_KB || 900) * 1024;
export const MAX_STATIC_STICKER_BYTES = Number(process.env.STICKER_MAX_STATIC_KB || 300) * 1024;

// Tentativas da melhor para a mais leve; para na primeira que couber.
const VIDEO_ATTEMPTS = [
  { fps: 15, size: 512, quality: 60, seconds: 10 },
  { fps: 12, size: 512, quality: 45, seconds: 10 },
  { fps: 10, size: 448, quality: 35, seconds: 8 },
  { fps: 10, size: 384, quality: 30, seconds: 7 },
  { fps: 8, size: 320, quality: 25, seconds: 6 }
];

async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'togi-sticker-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function encodeVideoWebp(inputPath, outputPath, { fps, size, quality, seconds }) {
  // format=rgba antes do pad + yuva420p na saída: mantém a borda TRANSPARENTE.
  // Sem isso o libwebp salva sem canal alfa e as sobras viram faixas pretas.
  // setsar=1 corrige vídeos com pixel não quadrado (que ficavam esticados).
  const filter = [
    `fps=${fps}`,
    `scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=lanczos`,
    'setsar=1',
    'format=rgba',
    'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'
  ].join(',');
  await execFileAsync(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', inputPath,
    '-t', String(seconds),
    '-vf', filter,
    '-an',
    '-c:v', 'libwebp',
    '-pix_fmt', 'yuva420p',
    '-q:v', String(quality),
    '-compression_level', '6',
    '-loop', '0',
    '-preset', 'picture',
    outputPath
  ], { maxBuffer: 4 * 1024 * 1024, timeout: 120000 });
  return readFile(outputPath);
}

async function videoToAnimatedWebp(input) {
  if (!ffmpegPath) throw new Error('FFmpeg não está disponível para converter o vídeo.');

  return withTempDir(async dir => {
    const inputPath = join(dir, 'input');
    await writeFile(inputPath, input);
    let smallest = null;
    for (const [i, attempt] of VIDEO_ATTEMPTS.entries()) {
      const webp = await encodeVideoWebp(inputPath, join(dir, `out${i}.webp`), attempt);
      if (webp.length <= MAX_ANIMATED_STICKER_BYTES) return webp;
      if (!smallest || webp.length < smallest.length) smallest = webp;
    }
    throw new Error(`O vídeo é pesado demais para virar figurinha (${Math.round(smallest.length / 1024)} KB mesmo comprimido). Tente um trecho mais curto.`);
  });
}

// Extrai o som do vídeo como áudio de voz (opus). Retorna null se o vídeo
// não tiver áudio ou se o áudio for só silêncio.
export async function extractStickerAudio(input, seconds = MAX_STICKER_VIDEO_SECONDS) {
  if (!ffmpegPath || !input?.length) return null;
  return withTempDir(async dir => {
    const inputPath = join(dir, 'input');
    const outputPath = join(dir, 'audio.ogg');
    await writeFile(inputPath, input);
    try {
      const { stderr } = await execFileAsync(ffmpegPath, [
        '-hide_banner', '-nostats', '-y',
        '-i', inputPath,
        '-t', String(seconds),
        '-map', '0:a:0',
        '-af', 'volumedetect',
        '-ac', '1', '-ar', '48000',
        '-c:a', 'libopus', '-b:a', '64k',
        outputPath
      ], { maxBuffer: 8 * 1024 * 1024, timeout: 60000 });
      const max = Number(/max_volume:\s*(-?[\d.]+) dB/.exec(stderr)?.[1]);
      if (Number.isFinite(max) && max < -45) return null; // faixa muda
      const audio = await readFile(outputPath);
      return audio.length > 1000 ? audio : null;
    } catch {
      return null; // sem faixa de áudio
    }
  });
}

async function imageToWebp(input, animated = false) {
  const base = () => sharp(input, animated ? { animated: true } : undefined)
    .resize(512, 512, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    });

  const limit = animated ? MAX_ANIMATED_STICKER_BYTES : MAX_STATIC_STICKER_BYTES;
  let out = null;
  for (const quality of animated ? [75, 55, 40, 28] : [82, 70, 55, 40]) {
    out = await base().webp({ quality, effort: 5 }).toBuffer();
    if (out.length <= limit) return out;
  }
  if (animated) throw new Error(`O GIF é pesado demais para virar figurinha (${Math.round(out.length / 1024)} KB). Tente um mais curto.`);
  return out;
}

// Figurinha recebida já pronta: só reprocessa se estiver grande demais.
async function shrinkSticker(input) {
  const meta = await sharp(input, { animated: true }).metadata().catch(() => null);
  const animated = Number(meta?.pages || 1) > 1;
  const limit = animated ? MAX_ANIMATED_STICKER_BYTES : MAX_STATIC_STICKER_BYTES;
  if (input.length <= limit) return input;
  return imageToWebp(input, animated);
}

async function downloadSourceBuffer(source) {
  if (!source?.media || !source?.type) throw new Error('Mídia inválida para figurinha.');

  if (source.media.seconds && Number(source.media.seconds) > MAX_STICKER_VIDEO_SECONDS) {
    throw new Error(`A mídia animada pode ter no máximo ${MAX_STICKER_VIDEO_SECONDS} segundos.`);
  }

  const stream = await downloadContentFromMessage(source.media, source.type);
  const input = await streamToBuffer(stream);
  if (!input.length) throw new Error('A mídia recebida está vazia.');
  if (input.length > MAX_STICKER_MEDIA_BYTES) throw new Error('A mídia excede o limite de 25 MB.');
  return input;
}

export async function bufferToStickerWebp(input, source) {
  if (source.type === 'sticker') return shrinkSticker(input);
  if (source.type === 'video') return videoToAnimatedWebp(input);

  const isGif = String(source.media.mimetype || '').toLowerCase() === 'image/gif';
  return imageToWebp(input, isGif);
}

export async function mediaToStickerWebp(source) {
  const input = await downloadSourceBuffer(source);
  return bufferToStickerWebp(input, source);
}

// Para o .s: devolve a figurinha e, se for vídeo com som, o áudio também.
export async function mediaToStickerWithAudio(source, { withAudio = true } = {}) {
  const input = await downloadSourceBuffer(source);
  const webp = await bufferToStickerWebp(input, source);
  const canHaveAudio = withAudio && source.type === 'video' && !source.media.gifPlayback;
  const audio = canHaveAudio ? await extractStickerAudio(input) : null;
  return { webp, audio };
}

export async function stickerCoverWebp(input) {
  return sharp(input, { animated: false })
    .resize(512, 512, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .webp({ quality: 86 })
    .toBuffer();
}
