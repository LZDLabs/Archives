import { downloadAudioTarget, getAudioTarget, separatorQueueLength } from '../services/audio-effects.js';
import { INTENSITIES, editQueueLength, formatTime, parseIntensity, processVocalEdit } from '../services/vocal-edit.js';

const HELP = [
  '🎬 *TOGI EDIT*',
  '',
  'Destaca a voz da música em alguns trechos escolhidos automaticamente:',
  'nesses momentos os instrumentos abaixam e a voz sobe.',
  '',
  'Responda a um áudio (ou envie junto) com:',
  '• *.edit* — automático (o Togi escolhe a intensidade de cada trecho)',
  '• *.edit leve* — instrumentos um pouco mais baixos',
  '• *.edit medio* — instrumentos bem mais baixos',
  '• *.edit forte* — a batida quase some, a voz fica sozinha',
  '',
  '⏳ Usa IA para separar a voz: pode levar alguns minutos.'
].join('\n');

export default {
  name: 'edit',
  aliases: ['vozedit', 'destaque'],
  category: 'music',
  description: 'Abaixa os instrumentos e sobe a voz em trechos escolhidos automaticamente.',
  // A separação de voz pode levar minutos; o padrão do bot corta em 90 s.
  timeoutMs: Number(process.env.EDIT_TIMEOUT_MS || 20 * 60 * 1000),
  async execute({ sock, chat, message, reply, args }) {
    const option = String(args?.[0] || '');
    if (['ajuda', 'help'].includes(option.toLowerCase())) return reply(HELP);

    const intensity = parseIntensity(option);
    if (!intensity) return reply(`❌ Intensidade inválida: *${option}*\n\n${HELP}`);

    const target = getAudioTarget(message);
    if (!target?.media) return reply(HELP);

    try {
      const input = await downloadAudioTarget(target);
      const ahead = Math.max(editQueueLength(), separatorQueueLength());
      await reply(ahead
        ? `🎬 *Togi Edit:* na fila (${ahead} antes de você). Já já começo...`
        : '🎬 *Togi Edit:* separando a voz e escolhendo os melhores trechos. Isso pode levar alguns minutos...');

      const result = await processVocalEdit(input, intensity);
      const lines = result.segments.map((seg, index) =>
        `┃ ${index + 1}. ${formatTime(seg.start)} – ${formatTime(seg.end)} · ${INTENSITIES[seg.level].label}`);

      await sock.sendMessage(chat, {
        audio: result.buffer,
        mimetype: result.mimeType,
        fileName: 'togi-edit.mp3',
        ptt: false
      }, { quoted: message });

      await reply([
        '╭━━〔 🎬 TOGI EDIT 〕━━╮',
        `┃ Modo: ${intensity === 'auto' ? 'Automático' : INTENSITIES[intensity].label}`,
        '┃ Trechos com a voz em destaque:',
        ...lines,
        '╰━━━━━━━━━━━━━━━━━━━╯',
        intensity === 'auto' ? '💡 Quer outra intensidade? Responda o mesmo áudio com *.edit leve*, *medio* ou *forte* (fica bem mais rápido).' : ''
      ].filter(Boolean).join('\n'));
    } catch (error) {
      return reply(`❌ Não consegui fazer o edit.\n${error?.message || 'Erro desconhecido'}`);
    }
  }
};
