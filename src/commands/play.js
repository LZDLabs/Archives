import { downloadTrack, getAudioPayload } from '../services/music.js';
import { searchYouTubeTracks } from '../services/music/providers/youtube.js';
import { searchLicensedTracks } from '../services/music/providers/licensed.js';

function clean(value, fallback = 'Não informado') {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text || fallback;
}

function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  if (!total) return 'Não informado';
  return `${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, '0')}`;
}

function formatViews(value) {
  const views = Number(value) || 0;
  return views ? views.toLocaleString('pt-BR') : 'Não informado';
}

function truncate(value, max = 300) {
  const text = clean(value, 'Sem descrição');
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function mentionText(jid) {
  const number = clean(jid).split('@')[0];
  return number ? `@${number}` : 'usuário';
}

async function fetchThumbnail(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const type = String(response.headers.get('content-type') || '');
    if (!type.startsWith('image/')) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) return null;
    return buffer;
  } catch {
    return null;
  }
}

export default {
  name: 'play',
  aliases: [],
  category: 'music',
  description: 'Pesquisa a música e tenta múltiplos resultados até encontrar um áudio disponível.',
  async execute({ sock, chat, message, reply, args, sender }) {
    const query = args.join(' ').trim();
    if (!query) return reply('🎵 Use: *.play <nome da música>*\n\nExemplo: *.play Silent Circles GD*');

    await reply(`🔎 Pesquisando *${query}*...`);

    let candidates = [];
    try {
      candidates = await searchYouTubeTracks(query, 5);
    } catch (error) {
      console.error('[TOGI MUSIC SEARCH]', error);
    }

    if (!candidates.length) {
      return reply('❌ Não encontrei essa música.');
    }

    let identified = null;
    let track = null;
    let audio = null;
    let lastError = null;
    let youtubeError = null;
    let fallbackError = null;
    // O bot encerra qualquer comando após 90s. Reserva tempo para a fonte
    // alternativa e para o envio em vez de gastar tudo tentando o YouTube.
    const startedAt = Date.now();
    const youtubeBudgetMs = Number(process.env.MUSIC_YOUTUBE_BUDGET_MS || 55000);

    for (const candidate of candidates) {
      if (Date.now() - startedAt > youtubeBudgetMs) {
        console.warn('[TOGI MUSIC FALLBACK] Tempo do YouTube esgotado; pulando os demais resultados.');
        break;
      }
      try {
        const candidateTrack = {
          ...candidate,
          source: 'YouTube',
          name: candidate.title,
          artist_name: candidate.artist
        };

        audio = await downloadTrack(candidateTrack);
        identified = candidate;
        track = candidateTrack;
        break;
      } catch (error) {
        lastError = error;
        youtubeError ??= error;
        console.warn(`[TOGI MUSIC FALLBACK] Falha em "${candidate.title}": ${error?.message || error}`);
      }
    }

    if (!identified || !track || !audio) {
      console.warn('[TOGI MUSIC FALLBACK] YouTube indisponível para a pesquisa. Tentando fontes licenciadas...');
      try {
        const licensed = await searchLicensedTracks(query, query);
        if (licensed) {
          audio = await downloadTrack(licensed);
          track = {
            ...licensed,
            source: licensed.source || 'Fonte licenciada',
            name: licensed.name,
            artist_name: licensed.artist_name
          };
          identified = {
            title: licensed.name,
            artist: licensed.artist_name,
            duration: licensed.duration,
            views: 0,
            ago: 'Fonte licenciada',
            description: licensed.license || 'Áudio com licença livre.',
            url: licensed.url || '',
            thumbnail: ''
          };
        }
      } catch (error) {
        lastError = error;
        fallbackError = error;
        console.warn('[TOGI MUSIC FALLBACK] Fontes licenciadas também falharam:', error?.message || error);
      }
    }

    if (!identified || !track || !audio) {
      console.error('[TOGI MUSIC DOWNLOAD] Todas as fontes falharam:', lastError);
      const short = error => String(error?.message || error || '').replace(/\s+/g, ' ').trim().slice(0, 400);
      const reasons = [];
      if (youtubeError) reasons.push(`▶️ YouTube: ${short(youtubeError)}`);
      reasons.push(`📀 Fonte alternativa: ${fallbackError ? short(fallbackError) : 'nenhuma música livre encontrada com esse nome'}`);
      if (!reasons.length) reasons.push('nenhuma fonte retornou áudio');
      return reply(`❌ Não consegui preparar o áudio. Tente outra versão ou outro nome da música.\n\n🔧 Motivo:\n${reasons.join('\n')}`);
    }

    const player = [
      '╭━━━〔 🎵 𝐌𝐔𝐒𝐈𝐂 𝐏𝐋𝐀𝐘𝐄𝐑 〕━━━╮',
      `┃ 👤 Solicitado por: ${mentionText(sender)}`,
      '╰━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
      '',
      '╭━━〔 🎧 𝐃𝐄𝐓𝐀𝐋𝐇𝐄𝐒 〕━━╮',
      `┃ 🎵 *Título:* ${clean(identified.title)}`,
      `┃ ⏳ *Duração:* ${formatDuration(identified.duration)}`,
      `┃ 📊 *Views:* ${formatViews(identified.views)}`,
      `┃ 🎤 *Artista:* ${clean(identified.artist, 'Artista desconhecido')}`,
      `┃ 📅 *Postado:* ${clean(identified.ago)}`,
      `┃ 🌐 *Link:* ${clean(identified.url)}`,
      `┃ 📝 *Descrição:* ${truncate(identified.description)}`,
      '╰━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
      '',
      '╭━━〔 ⌁ 𝐏𝐑𝐎𝐂𝐄𝐒𝐒𝐀𝐍𝐃𝐎 〕━━╮',
      '┃ 🎧 Áudio encontrado e processado!',
      '┃ ıllı.ıllı.ıllı.ıllı',
      '╰━━━━━━━━━━━━━━━━━━━━━━━━━━╯'
    ].join('\n');

    const thumbnail = await fetchThumbnail(identified.thumbnail);
    if (thumbnail) {
      await sock.sendMessage(chat, {
        image: thumbnail,
        caption: player,
        mentions: sender ? [sender] : []
      }, { quoted: message });
    } else {
      await reply(player, { mentions: sender ? [sender] : [] });
    }

    try {
      const payload = getAudioPayload(audio, {
        ...track,
        name: identified.title || track.name,
        artist_name: identified.artist || track.artist_name
      });
      await sock.sendMessage(chat, payload, { quoted: message });
    } catch (error) {
      console.error('[TOGI MUSIC SEND]', error);
      return reply('❌ O áudio foi preparado, mas não consegui enviá-lo.');
    }
  }
};
