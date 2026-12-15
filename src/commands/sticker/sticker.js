import { ensureUser } from '../../database/index.js';
import { getName } from '../../utils/message.js';
import { applyStickerMetadata } from '../../services/stickers.js';
import { getStickerMedia, mediaToStickerWithAudio } from '../../services/sticker-media.js';

async function groupName(sock, chat) {
  if (!chat?.endsWith?.('@g.us')) return 'Privado';
  try {
    const metadata = await sock.groupMetadata(chat);
    return metadata?.subject || 'Grupo';
  } catch {
    return 'Grupo';
  }
}

export default {
  name: 'sticker',
  aliases: ['s', 'fig', 'smudo', 'figmudo', 'ssemsom'],
  category: 'sticker',
  description: 'Transforma imagem, vídeo, GIF ou figurinha em uma FIG do Togi (vídeo com som manda o som junto).',
  async execute({ sock, chat, message, sender, reply, commandName = '', args = [] }) {
    // .smudo (ou ".s mudo") cria só a figurinha, sem mandar o som do vídeo.
    const mute = ['smudo', 'figmudo', 'ssemsom'].includes(commandName) || ['mudo', 'semsom', 'sem'].includes(String(args[0] || '').toLowerCase());
    const source = getStickerMedia(message);
    if (!source) {
      return reply('🖼️ Envie ou responda uma *imagem, vídeo, GIF ou figurinha* com *.s*.');
    }

    try {
      const { webp, audio } = await mediaToStickerWithAudio(source, { withAudio: !mute });
      const user = ensureUser(sender, getName(message));
      const nick = String(user?.sticker_nick || '').trim();
      const requester = message?.pushName || sender?.split('@')[0] || 'Usuário';

      const finalWebp = await applyStickerMetadata(
        webp,
        nick,
        requester,
        await groupName(sock, chat),
        { mode: 'normal' }
      );

      const sent = await sock.sendMessage(chat, { sticker: finalWebp }, { quoted: message });
      // O WhatsApp não guarda som dentro da figurinha: o som vai logo em
      // seguida como áudio, respondendo a própria figurinha.
      if (audio) {
        await sock.sendMessage(chat, { audio, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: sent || message });
      }
    } catch (error) {
      return reply(`❌ Não consegui criar a figurinha.\n${error?.message || 'Erro desconhecido'}`);
    }
  }
};
