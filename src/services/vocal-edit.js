// .edit — destaca a voz em alguns trechos escolhidos automaticamente.
//
// 1. Separa a voz com a mesma IA do Only Reverb (HT-Demucs via ONNX).
// 2. Instrumentos = música original − voz (subtração de fase).
// 3. Analisa o volume da voz e dos instrumentos ao longo da música e escolhe
//    as frases em que a voz está mais forte e clara.
// 4. Só nesses trechos abaixa os instrumentos e sobe a voz, com fades suaves.
//    Fora deles a música fica idêntica à original (voz + instrumentos = original).

import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runExternal, runFfmpeg } from './audio-effects.js';

const MAX_OUTPUT_BYTES = Number(process.env.MUSIC_MAX_BYTES || 20 * 1024 * 1024);
const CACHE_DIR = resolve(process.env.EDIT_CACHE_DIR || './data/edit-cache');
const CACHE_MAX_FILES = 4;

const ANALYSIS_RATE = 8000;   // Hz — suficiente para medir volume
const FRAME_SECONDS = 0.1;
const FADE_IN = 0.35;
const FADE_OUT = 0.6;

// Ganho dos instrumentos e da voz dentro dos trechos escolhidos.
export const INTENSITIES = {
  leve:  { instruments: 0.5,  voice: 1.2,  label: 'Leve' },   // instrumentos −6 dB
  medio: { instruments: 0.25, voice: 1.35, label: 'Médio' },  // instrumentos −12 dB
  forte: { instruments: 0.08, voice: 1.5,  label: 'Forte' }   // instrumentos −22 dB
};

export function parseIntensity(value) {
  const text = String(value || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!text || text === 'auto' || text === 'automatico') return 'auto';
  if (INTENSITIES[text]) return text;
  return null;
}

// ───────────── fila: um .edit por vez (a IA usa bastante CPU/RAM) ─────────────
let queue = Promise.resolve();
let waiting = 0;
export function editQueueLength() { return waiting; }
function enqueue(task) {
  waiting += 1;
  const run = queue.then(task, task);
  queue = run.catch(() => {}).finally(() => { waiting -= 1; });
  return run;
}

// ───────────── separação da voz (com cache) ─────────────
async function separateVocals(inputPath, workDir, hash) {
  const cached = join(CACHE_DIR, `${hash}.flac`);
  const vocalsPath = join(workDir, 'vocals.flac');
  try {
    await stat(cached);
    await copyFile(cached, vocalsPath);
    return { vocalsPath, fromCache: true };
  } catch {}

  const pythonPath = process.env.TOGI_AUDIO_PYTHON || join(process.cwd(), '.venv-audio', 'bin', 'python');
  if (!process.env.TOGI_AUDIO_PYTHON) {
    await stat(pythonPath).catch(() => {
      throw new Error('O motor de separação de voz não está instalado. Execute uma vez: bash scripts/setup-audio-ai.sh');
    });
  }
  const stemsDir = join(workDir, 'stems');
  const scriptPath = join(process.cwd(), 'scripts', 'only-reverb-separate.py');
  await runExternal(pythonPath, [scriptPath, 'normal', inputPath, stemsDir]);

  const wav = join(stemsDir, 'vocals.wav');
  const wavStat = await stat(wav).catch(() => null);
  if (!wavStat?.size) throw new Error('A IA não gerou a faixa de voz.');
  await runFfmpeg(['-y', '-i', wav, '-c:a', 'flac', vocalsPath]);

  try {
    await mkdir(CACHE_DIR, { recursive: true });
    await copyFile(vocalsPath, cached);
    const files = await Promise.all((await readdir(CACHE_DIR)).map(async name => {
      const full = join(CACHE_DIR, name);
      return { full, time: (await stat(full)).mtimeMs };
    }));
    files.sort((a, b) => b.time - a.time);
    for (const old of files.slice(CACHE_MAX_FILES)) await rm(old.full, { force: true });
  } catch {}
  return { vocalsPath, fromCache: false };
}

// ───────────── análise ─────────────
async function decodeMono(path, outPath) {
  await runFfmpeg(['-y', '-i', path, '-ac', '1', '-ar', String(ANALYSIS_RATE), '-f', 'f32le', outPath]);
  const buffer = await readFile(outPath);
  return new Float32Array(buffer.buffer, buffer.byteOffset, Math.floor(buffer.length / 4));
}

function rmsFrames(samples) {
  const size = Math.round(ANALYSIS_RATE * FRAME_SECONDS);
  const frames = new Float64Array(Math.floor(samples.length / size));
  for (let f = 0; f < frames.length; f++) {
    let sum = 0;
    for (let i = f * size; i < (f + 1) * size; i++) sum += samples[i] * samples[i];
    frames[f] = Math.sqrt(sum / size);
  }
  // Suaviza (média móvel de 3 quadros) para não reagir a picos isolados.
  const smooth = new Float64Array(frames.length);
  for (let f = 0; f < frames.length; f++) {
    const a = frames[Math.max(0, f - 1)], b = frames[f], c = frames[Math.min(frames.length - 1, f + 1)];
    smooth[f] = (a + b + c) / 3;
  }
  return smooth;
}

function percentile(values, p) {
  const sorted = Array.from(values).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

// Encontra as frases de voz e escolhe as melhores.
export function chooseSegments(voice, instruments, { maxSegments } = {}) {
  const frames = Math.min(voice.length, instruments.length);
  const duration = frames * FRAME_SECONDS;
  const loud = percentile(voice.subarray(0, frames), 0.95);
  if (loud < 1e-3) return [];
  const threshold = loud * 0.3;

  // 1. Frases: quadros com voz ativa, juntando pausas curtas (até 0,5 s).
  const phrases = [];
  let start = -1, lastActive = -1;
  for (let f = 0; f < frames; f++) {
    if (voice[f] >= threshold) {
      if (start < 0) start = f;
      lastActive = f;
    } else if (start >= 0 && f - lastActive > 5) {
      phrases.push([start, lastActive + 1]);
      start = -1;
    }
  }
  if (start >= 0) phrases.push([start, lastActive + 1]);

  // 2. Cada frase vira um trecho de 2,5 s a 9 s (o melhor pedaço, se for longa).
  const minLen = Math.round(2.5 / FRAME_SECONDS);
  const maxLen = Math.round(9 / FRAME_SECONDS);
  const candidates = [];
  for (const [a, b] of phrases) {
    if (b - a < minLen) continue;
    let bestStart = a, bestSum = -1;
    const len = Math.min(maxLen, b - a);
    for (let s = a; s + len <= b; s += 2) {
      let sum = 0;
      for (let f = s; f < s + len; f++) sum += voice[f];
      if (sum > bestSum) { bestSum = sum; bestStart = s; }
    }
    const end = bestStart + len;
    const startSec = bestStart * FRAME_SECONDS;
    const endSec = end * FRAME_SECONDS;
    if (startSec < 2 || endSec > duration - 1.5) continue;

    let v = 0, inst = 0;
    for (let f = bestStart; f < end; f++) { v += voice[f]; inst += instruments[f]; }
    v /= len; inst /= len;
    // Voz forte + voz clara em relação aos instrumentos + frase de bom tamanho.
    const clarity = Math.min(3, v / Math.max(inst, 1e-4));
    const score = (v / loud) * (0.6 + 0.4 * clarity / 3) * Math.sqrt(len * FRAME_SECONDS / 9);
    candidates.push({ start: startSec, end: endSec, score, clarity });
  }

  // 3. Quantos trechos: ~1 a cada 45 s de música (1 a 4), com 8 s entre eles.
  const count = maxSegments ?? Math.max(1, Math.min(4, Math.round(duration / 45)));
  const chosen = [];
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some(item => candidate.start < item.end + 8 && candidate.end > item.start - 8);
    if (!tooClose) chosen.push(candidate);
  }
  return chosen.sort((a, b) => a.start - b.start);
}

// No automático, o melhor trecho ganha o efeito forte e os outros o médio.
// Se a voz estiver pouco clara na mixagem, tudo fica no médio (soa mais natural).
function assignIntensities(segments, intensity) {
  if (intensity !== 'auto') return segments.map(seg => ({ ...seg, level: intensity }));
  const best = segments.reduce((top, seg) => (seg.score > (top?.score ?? -1) ? seg : top), null);
  return segments.map(seg => ({
    ...seg,
    level: seg === best && seg.clarity >= 0.8 ? 'forte' : 'medio'
  }));
}

// ───────────── mixagem ─────────────
function envelope(segments, key) {
  // Ganho = 1 fora dos trechos; dentro, rampa suave até o ganho do trecho.
  const terms = segments.map(seg => {
    const gain = INTENSITIES[seg.level][key];
    const a = (seg.start - FADE_IN).toFixed(3);
    const b = (seg.end + FADE_OUT).toFixed(3);
    const w = `clip(min((t-${a})/${FADE_IN},(${b}-t)/${FADE_OUT}),0,1)`;
    return `${(gain - 1).toFixed(4)}*${w}`;
  });
  return terms.length ? `1+${terms.join('+')}` : '1';
}

async function render(originalPath, vocalsPath, segments, outPath, bitrate) {
  const graph =
    '[0:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[orig];' +
    '[1:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=2[v1][v2];' +
    '[v1]volume=-1[vneg];' +
    `[orig][vneg]amix=inputs=2:normalize=0:duration=first,volume='${envelope(segments, 'instruments')}':eval=frame[inst];` +
    `[v2]volume='${envelope(segments, 'voice')}':eval=frame[voc];` +
    '[inst][voc]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95:level=disabled[out]';
  await runFfmpeg([
    '-y', '-i', originalPath, '-i', vocalsPath,
    '-filter_complex', graph, '-map', '[out]', '-vn',
    '-c:a', 'libmp3lame', '-b:a', bitrate, '-f', 'mp3', outPath
  ]);
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export async function processVocalEdit(buffer, intensity = 'auto') {
  const hash = createHash('sha1').update(buffer).digest('hex');
  return enqueue(async () => {
    const dir = await mkdtemp(join(tmpdir(), 'togi-edit-'));
    try {
      const inputPath = join(dir, 'source-audio');
      await writeFile(inputPath, buffer);

      const { vocalsPath, fromCache } = await separateVocals(inputPath, dir, hash);

      const original = await decodeMono(inputPath, join(dir, 'orig.f32'));
      const vocals = await decodeMono(vocalsPath, join(dir, 'voc.f32'));
      const n = Math.min(original.length, vocals.length);
      const instruments = new Float32Array(n);
      for (let i = 0; i < n; i++) instruments[i] = original[i] - vocals[i];

      const voiceFrames = rmsFrames(vocals.subarray(0, n));
      const instFrames = rmsFrames(instruments);
      const segments = assignIntensities(chooseSegments(voiceFrames, instFrames), intensity);
      if (!segments.length) {
        throw new Error('Não encontrei trechos com voz clara nessa música. Ela pode ser instrumental ou curta demais.');
      }

      const outPath = join(dir, 'edit.mp3');
      await render(inputPath, vocalsPath, segments, outPath, '192k');
      let out = await readFile(outPath);
      if (out.length > MAX_OUTPUT_BYTES) {
        await render(inputPath, vocalsPath, segments, outPath, '96k');
        out = await readFile(outPath);
      }
      if (!out.length || out.length > MAX_OUTPUT_BYTES) throw new Error('O áudio gerado ficou grande demais para enviar.');

      return { buffer: out, mimeType: 'audio/mpeg', segments, fromCache };
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
}
