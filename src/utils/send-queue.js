// Envios em FILA por conversa. Antes a reação e a resposta saíam ao mesmo
// tempo no mesmo grupo; quando o WhatsApp precisava distribuir as chaves do
// grupo, os dois envios competiam e a resposta às vezes se perdia (o bot
// "só reagia"). Cada envio tem limite de tempo para a fila nunca travar.
// IDs das mensagens que o bot mandou, para reconhecer quem responde a elas.
const sentIds = new Set();
function rememberSent(id) {
  if (!id) return;
  sentIds.add(id);
  if (sentIds.size > 3000) sentIds.delete(sentIds.values().next().value);
}
export const wasSentByBot = id => sentIds.has(id);

export function queueSendsPerChat(sock, timeoutMs = 45000, hardCapMs = 120000) {
  const rawSendMessage = sock.sendMessage.bind(sock);
  const queues = new Map();

  const limit = (promise, ms, message) => {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
        timer.unref?.();
      })
    ]).finally(() => clearTimeout(timer));
  };

  sock.sendMessage = (jid, content, options) => {
    const previous = queues.get(jid) || Promise.resolve();
    let raw;
    // Só começa quando o envio anterior dessa conversa terminar.
    const gate = previous.then(() => { raw = Promise.resolve().then(() => rawSendMessage(jid, content, options)); raw.then(sent => rememberSent(sent?.key?.id), () => {}); });
    // Quem pediu recebe erro se o PRÓPRIO envio passar do limite...
    const result = gate.then(() => limit(raw, timeoutMs, `Envio ao WhatsApp excedeu ${timeoutMs}ms`));
    // ...mas a fila espera ele terminar de verdade (até o limite maior),
    // para dois envios nunca rodarem juntos no mesmo grupo.
    const link = gate.then(() => limit(raw, hardCapMs, 'limite da fila')).catch(() => {});
    queues.set(jid, link);
    link.finally(() => { if (queues.get(jid) === link) queues.delete(jid); });
    return result;
  };
  return sock;
}
