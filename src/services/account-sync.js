// O que a conta do bot já tem no WhatsApp: figurinhas favoritas, recentes e
// mensagens antigas dos grupos com o Togi Vivo ligado.
import { decodePatches, decodeSyncdSnapshot, downloadHistory, extractSyncdPatches, newLTHashState } from '@whiskeysockets/baileys';
import { learnAccountStickers } from './alive-stickers.js';

const COLLECTIONS = ['regular_low', 'regular', 'regular_high'];
const TWELVE_HOURS = 12 * 60 * 60 * 1000;
let lastSync = 0;

// Lê uma cópia das configurações da conta. Não altera nada: usa um estado
// próprio, sem mexer no que o Baileys guarda da sessão.
async function readCollection(sock, keys, name) {
  const getKey = async id => (await keys.get('app-state-sync-key', [id]))[id];
  const found = {};
  let state = newLTHashState();
  for (let page = 0; page < 10; page++) {
    const result = await sock.query({
      tag: 'iq',
      attrs: { to: 's.whatsapp.net', xmlns: 'w:sync:app:state', type: 'set' },
      content: [{ tag: 'sync', attrs: {}, content: [{ tag: 'collection', attrs: { name, version: String(state.version), return_snapshot: String(!state.version) } }] }]
    });
    const data = (await extractSyncdPatches(result, {}))[name];
    if (!data) break;
    if (data.snapshot) {
      const read = await decodeSyncdSnapshot(name, data.snapshot, getKey, undefined, false);
      state = read.state;
      Object.assign(found, read.mutationMap);
    }
    if (data.patches.length) {
      const read = await decodePatches(name, data.patches, state, getKey, {}, undefined, undefined, false);
      state = read.state;
      Object.assign(found, read.mutationMap);
    }
    if (!data.hasMorePatches) break;
  }
  return Object.values(found);
}

export async function syncFavoriteStickers(sock, keys) {
  if (Date.now() - lastSync < TWELVE_HOURS) return 0;
  lastSync = Date.now();
  const stickers = [];
  for (const name of COLLECTIONS) {
    try {
      for (const { syncAction } of await readCollection(sock, keys, name)) {
        const sticker = syncAction?.value?.stickerAction;
        if (sticker?.isFavorite && sticker.mediaKey?.length) stickers.push(sticker);
      }
    } catch (error) {
      console.log(`[FIGURINHAS] não li ${name}:`, error?.message || error);
    }
  }
  const added = learnAccountStickers(stickers);
  console.log(`[FIGURINHAS] favoritas da conta: ${stickers.length} (${added} novas para aprender)`);
  return stickers.length;
}

// As recentes só chegam quando o aparelho é conectado.
export async function learnRecentStickers(notification) {
  try {
    const { recentStickers = [] } = await downloadHistory(notification, {});
    if (recentStickers.length) console.log(`[FIGURINHAS] recentes da conta: ${recentStickers.length} (${learnAccountStickers(recentStickers)} novas para aprender)`);
  } catch (error) {
    console.log('[FIGURINHAS] não li as recentes:', error?.message || error);
  }
}
