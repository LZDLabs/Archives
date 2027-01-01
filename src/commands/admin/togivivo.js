import { getPermissionLevel } from '../../core/permissions.js';
import { ensureGroup, getGroup, updateGroup } from '../../database/index.js';
import { forgetChat, parseNicks } from '../../services/togi-alive.js';
import { getAIProviders } from '../../services/togi-ai-config.js';

const ON = ['on', 'ligar', 'ativar'];
const OFF = ['off', 'desligar', 'desativar'];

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
        'Agora eu acompanho a conversa. Qualquer um pode me chamar:\n' +
        '• falando *Togi* ou um apelido meu\n' +
        '• me marcando\n' +
        '• respondendo uma mensagem minha\n\n' +
        '🏷️ ADM cria apelidos: *.togivivo apelidos togizinho, robô*\n' +
        '🔎 Peça "Togi, pesquisa..." que eu procuro na web.\n\n' +
        '🔒 Quando me chamam, as últimas mensagens do grupo vão para a IA (serviço externo) montar a resposta.\n' +
        '🔴 Desligar: *.togivivo off*'
      );
    }

    if (OFF.includes(sub)) {
      updateGroup(chat, { togi_alive: 0 });
      forgetChat(chat);
      return reply('🔴 *Togi Vivo desligado.* Apaguei da memória as mensagens que eu tinha lido.');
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
    return reply(
      `🤖 *TOGI VIVO:* ${Number(group?.togi_alive || 0) ? 'LIGADO 🟢' : 'DESLIGADO 🔴'}\n` +
      `🏷️ Apelidos: *${['togi', ...nicks].join(', ')}*\n\n` +
      '*.togivivo on* / *off*\n' +
      '*.togivivo apelidos nome1, nome2*'
    );
  }
};
