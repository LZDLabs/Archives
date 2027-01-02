import { getPermissionLevel, isOwnerMessage } from '../../core/permissions.js';
import { ensureGroup, getGroup, updateGroup } from '../../database/index.js';
import { forgetChat, MODES, modeOf, parseNicks } from '../../services/togi-alive.js';
import { ACCOUNT, countStickers, seeSticker } from '../../services/alive-stickers.js';
import { unwrapMessageContent } from '../../utils/message.js';
import { getAIProviders } from '../../services/togi-ai-config.js';

const ON = ['on', 'ligar', 'ativar'];
const OFF = ['off', 'desligar', 'desativar'];
const MODE_TEXT = {
  quieto: 'só falo quando me chamarem',
  normal: 'entro na conversa de vez em quando e puxo assunto se o grupo parar',
  falante: 'entro mais na conversa e puxo assunto mais vezes'
};

export default {
  name: 'togivivo',
  aliases: ['togialive'],
  category: 'admin',
  description: 'O Togi participa da conversa do grupo quando é chamado.',
  async execute({ sock, chat, sender, message, isGroup, args, reply }) {
    if (!isGroup) return reply('❌ Use o .togivivo em um grupo.');
    if (await getPermissionLevel({ sock, chat, jid: sender, message }) < 3) {
      return reply('❌ Só ADM pode mexer no Togi Vivo.');
    }
    ensureGroup(chat);
    const sub = String(args?.[0] || '').toLowerCase();

    if (ON.includes(sub)) {
      if (!getAIProviders().length) return reply('❌ Falta a chave de IA no .env do servidor (GROQ_API_KEY).');
      updateGroup(chat, { togi_alive: 1 });
      return reply(
        '🟢 *TOGI VIVO LIGADO*\n\n' +
        'Agora eu sou do grupo: entro no papo de vez em quando e puxo assunto se parar. Pra falar comigo na hora:\n' +
        '• falando *Togi* ou um apelido meu\n' +
        '• me marcando\n' +
        '• respondendo uma mensagem minha\n\n' +
        '🏷️ ADM cria apelidos: *.togivivo apelidos togizinho, robô*\n' +
        '🎚️ Quanto eu falo: *.togivivo modo quieto / normal / falante*\n' +
        '🔎 Peça "Togi, pesquisa..." que eu procuro na web.\n\n' +
        '🔒 Leio e guardo as mensagens dos últimos 3 dias para lembrar do papo, e parte delas e as figurinhas vão para a IA (serviço externo).\n' +
        '🔴 Desligar: *.togivivo off*'
      );
    }

    if (OFF.includes(sub)) {
      updateGroup(chat, { togi_alive: 0 });
      forgetChat(chat);
      return reply('🔴 *Togi Vivo desligado.* Apaguei as mensagens e figurinhas que eu tinha guardado.');
    }

    // Dono ensina uma figurinha que vale em todos os grupos.
    if (['fig', 'figurinha'].includes(sub)) {
      if (!isOwnerMessage(message, sender)) return reply('❌ Só o dono do bot pode me dar figurinhas.');
      const context = Object.values(unwrapMessageContent(message) || {}).find(part => part?.contextInfo)?.contextInfo;
      const sticker = unwrapMessageContent({ message: context?.quotedMessage })?.stickerMessage;
      if (!sticker) return reply('🖼️ Responda uma figurinha com *.togivivo fig*.');
      const seen = await seeSticker(ACCOUNT, sticker);
      return reply(seen ? `🖼️ Guardei. Vi isto: ${seen}` : '❌ Não consegui ver essa figurinha agora (limite da IA ou arquivo expirado). Tente daqui a pouco.');
    }

    if (sub === 'modo') {
      const mode = String(args?.[1] || '').toLowerCase();
      if (!Object.hasOwn(MODES, mode)) return reply('🎚️ Use *.togivivo modo quieto*, *normal* ou *falante*:\n' + Object.entries(MODE_TEXT).map(([name, text]) => `• *${name}*: ${text}`).join('\n'));
      updateGroup(chat, { togi_alive_mode: mode });
      return reply(`🎚️ Modo *${mode}*: ${MODE_TEXT[mode]}.`);
    }

    if (sub === 'apelidos' || sub === 'apelido') {
      const raw = args.slice(1).join(' ');
      if (!raw) return reply('🏷️ Use *.togivivo apelidos togizinho, robô* (separados por vírgula) ou *.togivivo apelidos limpar*.');
      const nicks = raw.toLowerCase() === 'limpar' ? [] : parseNicks(raw);
      if (!nicks.length && raw.toLowerCase() !== 'limpar') return reply('❌ Apelido precisa ter de 2 a 25 letras.');
      updateGroup(chat, { togi_alive_nicks: nicks.join(',') });
      return reply(nicks.length ? `🏷️ Agora também atendo por: *${nicks.join(', ')}*` : '🏷️ Apelidos apagados. Atendo só por *Togi*.');
    }

    const group = getGroup(chat);
    const nicks = parseNicks(group?.togi_alive_nicks);
    const figs = countStickers(chat);
    return reply(
      `🤖 *TOGI VIVO:* ${Number(group?.togi_alive || 0) ? 'LIGADO 🟢' : 'DESLIGADO 🔴'}\n` +
      `🎚️ Modo: *${modeOf(group)}* (${MODE_TEXT[modeOf(group)]})\n` +
      `🏷️ Apelidos: *${['togi', ...nicks].join(', ')}*\n` +
      `🖼️ Figurinhas: *${figs.account}* da minha conta e *${figs.group}* deste grupo\n\n` +
      '*.togivivo on* / *off*\n' +
      '*.togivivo modo quieto / normal / falante*\n' +
      '*.togivivo apelidos nome1, nome2*\n' +
      '*.togivivo fig* (dono, respondendo uma figurinha)'
    );
  }
};
