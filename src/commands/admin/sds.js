import { getPermissionLevel } from '../../core/permissions.js';
import { ensureGroup, getGroup, updateGroup } from '../../database/index.js';
import { getAiSettings, getGroupRules } from '../../services/sds-ai.js';
import { getTogiAIConfig } from '../../services/togi-ai-config.js';

const noKeyWarning = () => (String(getTogiAIConfig().mistral.apiKey || '').trim() ? '' : '\n\n❌ *Atenção:* a chave da Mistral (MISTRAL_API_KEY) não está no .env do servidor. Sem ela a IA não funciona.');
import { configureSecurity, getSdsWords, isSdsEnabled, setSdsEnabled, setSdsWords, parseSecurityDuration } from '../../services/group-security.js';

export default {
  name: 'sds',
  aliases: ['seguranca', 'segurança'],
  category: 'admin',
  description: 'Configura o Sistema de Defesa e Segurança.',
  async execute({ sock, chat, sender, message, isGroup, args, reply }) {
    if (!isGroup) return reply('❌ Use o .sds em um grupo.');
    if (await getPermissionLevel({ sock, chat, jid: sender, message }) < 3) {
      return reply('❌ Apenas administradores podem configurar o SDS.');
    }

    ensureGroup(chat);
    const sub = String(args?.[0] || '').toLowerCase();

    const onOff = value => ['on', 'ligar', 'ativar', 'sim'].includes(value) ? 1 : ['off', 'desligar', 'desativar', 'nao', 'não'].includes(value) ? 0 : null;
    const notifyLabel = { grupo: 'aviso no grupo', pv: 'mensagem no privado da pessoa', adm: 'relatório no privado dos ADMs' };

    if (!sub || sub === 'status') {
      const group = getGroup(chat);
      const words = getSdsWords(chat);
      const ai = getAiSettings(group);
      return reply(
        '🛡️ *SDS — SISTEMA DE DEFESA E SEGURANÇA*\n\n' +
        'Filtro de palavras: *' + (isSdsEnabled(chat) ? 'ATIVADO ✅' : 'DESATIVADO ❌') + '*\n' +
        'Palavras: *' + words.length + '*\n' +
        'Modo: *' + String(group?.sds_action || 'warn').toUpperCase() + '*\n' +
        'Aviso após: *' + Number(group?.sds_warn_after || 5) + '* exclusões\n' +
        'Mute após: *' + Number(group?.sds_mute_after || 3) + '* mutes\n' +
        'Tempo de mute: *' + Math.round(Number(group?.sds_mute_seconds || 600) / 60) + ' min*\n\n' +
        '🤖 *IA DO SDS*\n' +
        'IA das regras: *' + (ai.rules ? 'LIGADA ✅' : 'DESLIGADA ❌') + '*\n' +
        'Quando alguém quebra regra: *' + notifyLabel[ai.notify] + '*' + (ai.remove ? ' + apaga a mensagem' : '') + '\n' +
        'Detector de brigas: *' + (ai.fights ? 'LIGADO ✅' : 'DESLIGADO ❌') + '*\n' +
        'Fecha o grupo por: *' + ai.lockMinutes + ' min*\n' +
        'Tirar ADM que insistir: *' + (ai.demote ? 'SIM' : 'NÃO') + '*\n\n' +
        'Use *.sds ajuda* para ver os comandos.'
      );
    }

    if (sub === 'ia') {
      const opt = String(args?.[1] || '').toLowerCase();
      const flag = onOff(opt);
      if (flag !== null) {
        updateGroup(chat, { sds_ai_rules: flag });
        if (!flag) return reply('🤖 IA das regras: *DESLIGADA ❌*');
        const rules = await getGroupRules(sock, chat);
        return reply('🤖 IA das regras: *LIGADA ✅*' + noKeyWarning() + '\n\n' + (rules.length > 10
          ? '📜 Vou usar as regras da *descrição do grupo* (e do .setregras). Veja com *.sds regras*.'
          : '⚠️ Não achei regras na descrição do grupo nem no *.setregras*. Escreva as regras lá para a IA funcionar.'));
      }
      if (opt === 'avisar') {
        const where = String(args?.[2] || '').toLowerCase();
        const map = { grupo: 'grupo', aviso: 'grupo', pv: 'pv', privado: 'pv', pessoa: 'pv', adm: 'adm', adms: 'adm', dono: 'adm' };
        if (!map[where]) return reply('⚙️ Use *.sds ia avisar grupo*, *.sds ia avisar pv* ou *.sds ia avisar adm*');
        updateGroup(chat, { sds_ai_notify: map[where] });
        return reply('📣 Quando alguém quebrar uma regra: *' + notifyLabel[map[where]] + '*.');
      }
      if (opt === 'apagar') {
        const f = onOff(String(args?.[2] || '').toLowerCase());
        if (f === null) return reply('⚙️ Use *.sds ia apagar on* ou *.sds ia apagar off*');
        updateGroup(chat, { sds_ai_delete: f });
        return reply('🗑️ Apagar mensagem que quebra regra: *' + (f ? 'SIM' : 'NÃO') + '*');
      }
      return reply('⚙️ Use *.sds ia on/off*, *.sds ia avisar grupo/pv/adm* ou *.sds ia apagar on/off*');
    }

    if (sub === 'briga' || sub === 'brigas') {
      const opt = String(args?.[1] || '').toLowerCase();
      const flag = onOff(opt);
      if (flag !== null) {
        updateGroup(chat, { sds_ai_fights: flag });
        return reply('🥊 Detector de brigas: *' + (flag ? 'LIGADO ✅' : 'DESLIGADO ❌') + '*' + (flag ? '\n\nSe a IA detectar briga, eu fecho o grupo (preciso ser ADM).' + noKeyWarning() : ''));
      }
      if (opt === 'tempo') {
        const minutes = Math.trunc(Number(args?.[2]));
        if (!minutes || minutes < 1 || minutes > 240) return reply('⚙️ Use *.sds briga tempo 10* (minutos, de 1 a 240)');
        updateGroup(chat, { sds_ai_lock_minutes: minutes });
        return reply('⏱️ Em briga, o grupo fica fechado por *' + minutes + ' min*.');
      }
      if (opt === 'tiraradm' || opt === 'adm') {
        const f = onOff(String(args?.[2] || '').toLowerCase());
        if (f === null) return reply('⚙️ Use *.sds briga tiraradm on* ou *.sds briga tiraradm off*');
        updateGroup(chat, { sds_ai_demote: f });
        return reply('👮 Tirar ADM de quem insistir com o grupo fechado: *' + (f ? 'SIM' : 'NÃO') + '*');
      }
      return reply('⚙️ Use *.sds briga on/off*, *.sds briga tempo 10* ou *.sds briga tiraradm on/off*');
    }

    if (sub === 'regras') {
      const rules = await getGroupRules(sock, chat);
      return reply(rules.length > 10
        ? '📜 *Regras que a IA do SDS está usando:*\n\n' + rules.slice(0, 1500)
        : '⚠️ Não achei regras. Escreva as regras na *descrição do grupo* ou use *.setregras*.');
    }

    if (sub === 'on' || sub === 'off') {
      setSdsEnabled(chat, sub === 'on');
      return reply('🛡️ SDS: *' + (sub === 'on' ? 'ATIVADO ✅' : 'DESATIVADO ❌') + '*');
    }

    if (sub === 'palavras') {
      const value=args.slice(1).join(' ').trim();
      if (!value) return reply('📝 Use *.sds palavras palavra1, palavra2*');
      const words=setSdsWords(chat,value.split(','));
      return reply('✅ SDS atualizado: *' + words.length + '* palavra(s) configurada(s).');
    }

    if (sub === 'modo') {
      const mode=String(args?.[1] || '').toLowerCase();
      if (!['aviso','mute'].includes(mode)) return reply('⚙️ Use *.sds modo aviso* ou *.sds modo mute*');
      configureSecurity(chat,'sds',{action:mode === 'mute' ? 'mute' : 'warn'});
      return reply('⚙️ Modo SDS: *' + mode.toUpperCase() + '*');
    }

    if (sub === 'aviso') {
      const amount=Math.max(1,Math.min(100,Math.trunc(Number(args?.[1])||0)));
      if (!amount) return reply('⚙️ Use *.sds aviso 5*');
      configureSecurity(chat,'sds',{warnAfter:amount});
      return reply('⚠️ Aviso SDS configurado para *' + amount + ' exclusões*.');
    }

    if (sub === 'mute') {
      const amount=Math.max(1,Math.min(100,Math.trunc(Number(args?.[1])||0)));
      const seconds=parseSecurityDuration(args?.[2]);
      if (!amount || !seconds) return reply('⚙️ Use *.sds mute 3 10:00*');
      configureSecurity(chat,'sds',{action:'mute',muteAfter:amount,muteSeconds:seconds});
      return reply('🔇 SDS: *' + amount + ' mute(s)* por aviso, duração de *' + Math.ceil(seconds / 60) + ' min*.');
    }

    return reply([
      '🛡️ *COMANDOS DO SDS*',
      '',
      '*.sds* — ver tudo que está configurado',
      '*.sds on/off* — filtro de palavras',
      '*.sds palavras palavra1, palavra2*',
      '*.sds modo aviso/mute* — punição usada pelo SDS (palavras e IA)',
      '*.sds aviso 5* · *.sds mute 3 10:00*',
      '',
      '🤖 *IA DAS REGRAS* (lê a descrição do grupo)',
      '*.sds ia on/off*',
      '*.sds ia avisar grupo* — aviso no grupo marcando a pessoa',
      '*.sds ia avisar pv* — mensagem no privado da pessoa',
      '*.sds ia avisar adm* — relatório no privado dos ADMs',
      '*.sds ia apagar on/off* — apagar a mensagem também',
      '*.sds regras* — ver as regras que a IA está usando',
      '',
      '🥊 *DETECTOR DE BRIGAS*',
      '*.sds briga on/off* — fecha o grupo se a IA detectar briga',
      '*.sds briga tempo 10* — minutos com o grupo fechado',
      '*.sds briga tiraradm on/off* — ADM que insistir perde o ADM'
    ].join('\n'));
  }
};