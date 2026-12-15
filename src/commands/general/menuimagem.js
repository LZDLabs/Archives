import config from '../../config.js';

export default {
  name: 'menuimagem',
  aliases: ['imagemmenu', 'imagem'],
  category: 'geral',
  description: 'Menu de imagens e metadinhas',
  async execute({ reply }) {
    const p = config.bot.prefix;
    return reply(`╭━━━〔 🖼️💜 IMAGENS 〕━━━╮
┃
┃ 🖼️ *METADINHAS*
┃ • ${p}metadinha <tema> — par de metadinhas
┃ • ${p}metadinha — tema surpresa 🎲
┃ • ${p}metadinha temas — ver ideias de temas
┃
┃ 💡 *EXEMPLOS*
┃ • ${p}metadinha anime
┃ • ${p}metadinha casal fofo — 💑
┃ • ${p}metadinha amigos dark — 👦👦
┃ • ${p}metadinha amigas sanrio — 👧👧
┃
┃ 💜 Cada pedido traz um par diferente.
╰━━━━━━━━━━━━━━━━━━━━━━╯`);
  }
};
