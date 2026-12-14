import config from '../config.js';
import { endFpsGame, handleFpsInput, hasFpsGame, startFpsGame } from '../services/fps/session.js';

export default {
  name: 'fps',
  aliases: ['arena', 'bunker'],
  category: 'games',
  description: 'FPS em 3D jogado direto na conversa, com botões na tela.',
  async execute({ sock, chat, sender, message, args = [], reply }) {
    const prefix = config.bot.prefix;
    const option = String(args[0] || '').toLowerCase();

    if (['ajuda', 'help'].includes(option)) {
      return reply([
        '╭━━━〔 🎮 TOGI FPS 〕━━━╮',
        `┃ ${prefix}fps — começar uma partida`,
        `┃ ${prefix}fps sair — encerrar`,
        '┃',
        '┃ Durante o jogo, responda só com',
        '┃ os números dos botões da tela:',
        '┃ 1 ⬅️ virar · 2 ⬆️ andar',
        '┃ 3 ➡️ virar · 4 ⬇️ voltar · 5 💥 atirar',
        '┃ Junte até 4 de uma vez: ex. 225',
        '┃',
        '┃ Mate os invasores e ache o',
        '┃ portal azul para passar de fase.',
        '╰━━━━━━━━━━━━━━━━━━━━━━╯'
      ].join('\n'));
    }

    if (['sair', 'parar', 'stop'].includes(option)) {
      return reply(endFpsGame(chat, sender) ? '🛑 Partida de FPS encerrada.' : 'Você não tem partida de FPS aberta aqui.');
    }

    // ".fps 225" também funciona como controle, caso prefira usar o prefixo.
    if (option && hasFpsGame(chat, sender)) {
      const handled = await handleFpsInput({ sock, chat, sender, message, text: args.join(''), prefix });
      if (handled) return;
      return reply('Use os botões 1 a 5 (ex.: 225). Para recomeçar, mande só .fps');
    }

    return startFpsGame({ sock, chat, sender, message, prefix });
  }
};
