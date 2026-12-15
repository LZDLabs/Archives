import config from '../config.js';
import { METADINHA_POPULAR, getMetadinhaOptions, resolveMetadinhaTheme, searchMetadinhaImages } from '../services/metadinha.js';

// Palavras que escolhem o tipo do par (podem vir em qualquer posição).
const TYPE_WORDS = {
  mm: 'mm', amigos: 'mm', meninos: 'mm', menino: 'mm', bros: 'mm', manos: 'mm',
  ff: 'ff', amigas: 'ff', meninas: 'ff', menina: 'ff', bff: 'ff', bffs: 'ff',
  mf: 'mf', casal: 'mf', namorados: 'mf', namorado: 'mf', namorada: 'mf',
  random: 'random', aleatorio: 'random', 'aleatório': 'random'
};

export function parseMetadinhaArgs(args = []) {
  let type = 'random';
  const words = [];
  for (const word of args) {
    const key = String(word).toLowerCase();
    if (TYPE_WORDS[key] && type === 'random') type = TYPE_WORDS[key];
    else if (key) words.push(word);
  }
  // Sem tema: sorteia um tema popular para vir sempre algo diferente.
  const theme = words.join(' ').trim() || METADINHA_POPULAR[Math.floor(Math.random() * METADINHA_POPULAR.length)];
  return { type, theme };
}

export default {
  name: 'metadinha',
  aliases: ['matchingpfp', 'metadinhas'],
  category: 'fun',
  description: 'Envia um par de metadinhas: .metadinha <tema> (ex.: .metadinha anime).',
  async execute({ sock, chat, message, reply, args = [] }) {
    const p = config.bot.prefix;
    const first = String(args[0] || '').toLowerCase();

    if (['ajuda', 'help', 'opcoes', 'opções', 'temas', 'tema'].includes(first)) {
      return reply([
        '🖼️ *METADINHAS*',
        '',
        `Use: *${p}metadinha <tema>*`,
        `Ex.: *${p}metadinha anime* · *${p}metadinha gato* · *${p}metadinha naruto*`,
        `Só *${p}metadinha* = tema surpresa 🎲`,
        '',
        'Quer um tipo de par? Coloque junto:',
        `💑 *casal* — ${p}metadinha casal anime`,
        `👦👦 *amigos* — ${p}metadinha amigos dark`,
        `👧👧 *amigas* — ${p}metadinha amigas fofo`,
        '',
        '🎨 Temas populares:',
        METADINHA_POPULAR.join(' · '),
        '',
        '💡 Vale qualquer tema (personagem, anime, cor...). Cada pedido traz um par diferente.'
      ].join('\n'));
    }

    const { type, theme } = parseMetadinhaArgs(args);
    const option = getMetadinhaOptions().find(x => x.key === type)?.label || '🎲 Aleatório';

    try {
      await reply(`🖼️ Procurando metadinha de *${theme}*...`);
      const images = await searchMetadinhaImages(resolveMetadinhaTheme(theme), type, chat);

      await sock.sendMessage(chat, {
        image: images[0].buffer,
        mimetype: images[0].mimeType,
        caption: `🖼️ *METADINHA 1/2* · ${theme}\n${option}`
      }, { quoted: message });

      await sock.sendMessage(chat, {
        image: images[1].buffer,
        mimetype: images[1].mimeType,
        caption: `🖼️ *METADINHA 2/2*\n💜 Quer outra? Manda *${p}metadinha ${theme}* de novo.`
      }, { quoted: message });
    } catch (error) {
      return reply(`❌ Não achei metadinha de *${theme}* agora.\n${error?.message || 'Tente outro tema.'}\nVeja ideias em *${p}metadinha temas*.`);
    }
  }
};
