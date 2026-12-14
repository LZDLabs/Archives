import config from '../config.js';
import { endFpsGame, handleFpsInput, hasFpsGame, startFpsGame } from '../services/fps/session.js';
import { buildFpsHtml } from '../services/fps/web.js';

export default {
  name: 'fps',
  aliases: ['arena', 'bunker'],
  category: 'games',
  description: 'FPS em 3D ao vivo: o bot manda o jogo, você toca e joga com botões na tela.',
  async execute({ sock, chat, sender, message, args = [], reply }) {
    const prefix = config.bot.prefix;
    const option = String(args[0] || '').toLowerCase();

    if (['ajuda', 'help'].includes(option)) {
      return reply([
        '╭━━━〔 🎮 TOGI FPS 〕━━━╮',
        `┃ ${prefix}fps — recebe o jogo ao vivo`,
        '┃ Toque no arquivo e jogue com os',
        '┃ botões da tela (◀ ▲ ▶ « ▼ » FOGO).',
        '┃',
        `┃ ${prefix}fps imagem — modo por turnos`,
        `┃ ${prefix}fps sair — encerra o modo imagem`,
        '┃ No modo imagem, responda só com',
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

    if (['imagem', 'foto', 'turno'].includes(option)) return startFpsGame({ sock, chat, sender, message, prefix });

    // ".fps 225" também funciona como controle, caso prefira usar o prefixo.
    if (option && hasFpsGame(chat, sender)) {
      const handled = await handleFpsInput({ sock, chat, sender, message, text: args.join(''), prefix });
      if (handled) return;
      return reply('Use os botões 1 a 5 (ex.: 225). Para recomeçar, mande só .fps');
    }

    // Padrão: manda o jogo ao vivo como arquivo HTML (abre e roda no celular).
    return sock.sendMessage(chat, {
      document: buildFpsHtml(),
      mimetype: 'text/html',
      fileName: 'TOGI-FPS.html',
      caption: [
        '🎮 *TOGI FPS — AO VIVO*',
        '',
        '👆 Toque no arquivo para abrir o jogo.',
        '◀ ▶ virar · ▲ ▼ andar · « » de lado · *FOGO* atira',
        'Mate os invasores e ache o portal azul de cada fase.',
        '',
        `Se não abrir, use *${prefix}fps imagem* (modo por turnos).`
      ].join('\n')
    }, { quoted: message });
  }
};
