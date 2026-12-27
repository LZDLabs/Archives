// Pedido de código de pareamento que ESPERA a resposta do WhatsApp.
//
// O requestPairingCode do Baileys 6.7.x só envia o pedido e já devolve o
// código, sem ver a resposta. Se o WhatsApp recusa (bad-request, muitos
// pedidos seguidos, etc.), o bot mostra um código que nunca vai funcionar e
// o celular diz "Não foi possível conectar o dispositivo". Aqui fazemos o
// mesmo pedido, mas esperamos a resposta (como o Baileys 7.x faz): se o
// WhatsApp recusar, dá erro com o motivo em vez de mostrar um código morto.
import { randomBytes } from 'node:crypto';
import {
  aesEncryptCTR,
  bytesToCrockford,
  derivePairingCodeKey,
  getPlatformId,
  jidEncode,
  S_WHATSAPP_NET
} from '@whiskeysockets/baileys';

export async function requestPairingCodeChecked(sock, phoneNumber, browser, timeoutMs = 20000) {
  const creds = sock.authState.creds;
  const pairingCode = bytesToCrockford(randomBytes(5));
  const previous = { me: creds.me, pairingCode: creds.pairingCode };
  const me = { id: jidEncode(phoneNumber, 's.whatsapp.net'), name: '~' };
  creds.pairingCode = pairingCode;
  creds.me = me;
  sock.ev.emit('creds.update', creds);

  const salt = randomBytes(32);
  const iv = randomBytes(16);
  const key = await derivePairingCodeKey(pairingCode, salt);
  const wrapped = Buffer.concat([salt, iv, aesEncryptCTR(creds.pairingEphemeralKeyPair.public, key, iv)]);

  try {
    await sock.query({
      tag: 'iq',
      attrs: { to: S_WHATSAPP_NET, type: 'set', id: sock.generateMessageTag(), xmlns: 'md' },
      content: [{
        tag: 'link_code_companion_reg',
        attrs: { jid: me.id, stage: 'companion_hello', should_show_push_notification: 'true' },
        content: [
          { tag: 'link_code_pairing_wrapped_companion_ephemeral_pub', attrs: {}, content: wrapped },
          { tag: 'companion_server_auth_key_pub', attrs: {}, content: creds.noiseKey.public },
          { tag: 'companion_platform_id', attrs: {}, content: getPlatformId(browser[1]) },
          { tag: 'companion_platform_display', attrs: {}, content: `${browser[1]} (${browser[0]})` },
          { tag: 'link_code_pairing_nonce', attrs: {}, content: '0' }
        ]
      }]
    }, timeoutMs);
  } catch (error) {
    // Pedido recusado: desfaz o creds.me, senão a próxima conexão tentaria
    // LOGIN com uma sessão que nunca foi registrada (401).
    if (creds.pairingCode === pairingCode && creds.me === me) {
      creds.pairingCode = previous.pairingCode;
      creds.me = previous.me;
      sock.ev.emit('creds.update', creds);
    }
    throw error;
  }
  return pairingCode;
}

// Traduz a recusa do WhatsApp para o log.
export function explainPairingRefusal(error) {
  const text = String(error?.message || '').toLowerCase();
  const code = error?.data ?? error?.output?.statusCode;
  if (/rate|overlimit|too.?many/.test(text) || code === 429) return 'O WhatsApp bloqueou por pedidos demais. Desligue o bot e espere (pode levar algumas horas).';
  if (/bad.?request/.test(text) || code === 400) return 'O WhatsApp recusou o pedido (bad-request).';
  if (/not.?found|no.?account|404/.test(text) || code === 404) return 'O WhatsApp não achou conta nesse número.';
  if (/timed?\s?out|excedeu/.test(text) || code === 408) return 'O WhatsApp não respondeu a tempo.';
  return 'O WhatsApp recusou o pedido.';
}
