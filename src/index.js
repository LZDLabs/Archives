import 'dotenv/config';
import makeWASocket, { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import P from 'pino';
import fs from 'node:fs/promises';
import config from './config.js';
import { loadCommands } from './core/command-loader.js';
import { ensureUser, ensureGroup, isGroupMuted, isSoAdmEnabled, updateGroup, clearExpiredMutes, clearAllSoAdm, clearAllGroupMutes, getScheduledGroups } from './database/index.js';
import { getText, getSender, getName, unwrapMessageContent } from './utils/message.js';
import { askTogi, isTogiActive } from './services/togi-ai.js';
import { explainMistralError } from './services/mistral-client.js';
import { getAfk, clearAfk } from './services/afk-store.js';
import { moderateGroupMessage } from './services/group-security.js';
import { getCommandReaction } from './config/reactions.js';
import { getPermissionLevel, isOwnerMessage } from './core/permissions.js';
import { scheduleSupabaseSync } from './services/supabase-persistence.js';
import { hasFpsGame, handleFpsInput } from './services/fps/session.js';
import { observeGroupMessage } from './services/sds-ai.js';
import { observeAlive, recordOld, startAliveTopics } from './services/togi-alive.js';
import { learnRecentStickers, syncFavoriteStickers } from './services/account-sync.js';
import { learnAccountStickers } from './services/alive-stickers.js';
import { queueSendsPerChat, wasSentByBot } from './utils/send-queue.js';
import { startYtDlpAutoUpdate } from './services/music/ytdlp-update.js';
import { requestPairingCodeChecked, explainPairingRefusal } from './services/pairing-code.js';

function isTerminalWriteError(error) { const code = String(error?.code || '').toUpperCase(); const errno = Number(error?.errno); return code === 'EPIPE' || code === 'EDQUOT' || errno === -32 || errno === -122; }
function handleStdIOError(error) { if (isTerminalWriteError(error)) return; try { process.stderr.write(`[STDIO] ${error?.message || 'erro de escrita'}\n`); } catch {} }
process.stdout?.on?.('error', handleStdIOError);
process.stderr?.on?.('error', handleStdIOError);
process.on('uncaughtException', error => { if (isTerminalWriteError(error)) return; try { process.stderr.write(`[FATAL] ${error?.stack || error?.message || error}\n`); } catch {} process.exitCode = 1; });
process.on('unhandledRejection', error => { if (isTerminalWriteError(error)) return; try { process.stderr.write(`[UNHANDLED] ${error?.stack || error?.message || error}\n`); } catch {} });

const logger = P({ level: process.env.BAILEYS_LOG_LEVEL || 'warn' });
const logEveryMessage = process.env.LOG_MESSAGES === '1';
let commands = new Map();
let restartTimer = null;
let reconnectAttempts = 0;
// Só UMA conexão com o WhatsApp por vez. Cada conexão nova recebe um número;
// eventos de uma conexão antiga são ignorados (uma conexão velha gerando
// código cancelava o código da nova e nenhum código funcionava).
let activeSock = null;
let socketSerial = 0;
// Códigos de pareamento gerados sem o celular confirmar. Depois de vários
// seguidos, pausa: centenas de pedidos fazem o WhatsApp bloquear o número.
let unpairedCodes = 0;
const PAIRING_MAX_TRIES = Number(process.env.PAIRING_MAX_TRIES || 6);
const PAIRING_PAUSE_MS = Number(process.env.PAIRING_PAUSE_MIN || 30) * 60000;
// WhatsApp respondeu "rate-overlimit": cada pedido novo prolonga o bloqueio.
// O bot para de pedir código por um bom tempo, sozinho.
const PAIRING_RATE_PAUSE_MS = Number(process.env.PAIRING_RATE_PAUSE_MIN || 90) * 60000;
let pairingRateLimited = false;
// Identidade do aparelho no WhatsApp. "Chrome (Mac OS)" é a que está pareando
// por código sem erro; BOT_BROWSER=ubuntu|windows|mac no .env para trocar.
const botBrowser = () => ({ ubuntu: Browsers.ubuntu, windows: Browsers.windows }[String(process.env.BOT_BROWSER || '').toLowerCase()] || Browsers.macOS)('Chrome');
const USE_QR = String(process.env.PAIRING_MODE || '').toLowerCase() === 'qr';
const clock = () => new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const separator = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';
function logInfo(title, details = []) { console.log(`\n${separator}`); console.log(title); for (const detail of details) console.log(detail); console.log(separator); }
function logError(title, details = []) { console.error(`\n${separator}`); console.error(title); for (const detail of details) console.error(detail); console.error(separator); }
function displayJid(jid) { return String(jid || '').split('@')[0] || 'desconhecido'; }
function displayChat(chat, isGroup) { return isGroup ? chat : 'Conversa privada'; }
function normalizePhone(value) { return String(value || '').replace(/\D/g, ''); }
function normalizeJid(value) { const raw = String(value || '').trim(); if (!raw) return ''; if (raw.includes('@')) return raw.split(':')[0]; return raw.split(':')[0] + '@s.whatsapp.net'; }
function jidNumber(value) { return normalizePhone(String(value || '').split('@')[0].split(':')[0]); }
function getSelfJids(sock, pairingPhone) { const values = [sock?.user?.id, sock?.user?.jid, pairingPhone ? `${pairingPhone}@s.whatsapp.net` : '']; return [...new Set(values.map(normalizeJid).filter(Boolean))]; }
function isSelfMessage(message, sock, pairingPhone) { if (message?.key?.fromMe) return true; const selfNumbers = new Set(getSelfJids(sock, pairingPhone).map(jidNumber).filter(Boolean)); if (!selfNumbers.size) return false; const candidates = [message?.key?.participantPn, message?.key?.senderPn, message?.key?.participant, message?.key?.remoteJidAlt, message?.key?.remoteJid].map(jidNumber).filter(Boolean); return candidates.some(number => selfNumbers.has(number)); }
// Mensagem atrasada (chegou de uma vez depois de uma queda): não vira aviso de
// briga nem conversa do Togi Vivo fora de hora.
function isOldMessage(message) { const at = Number(message?.messageTimestamp || 0) * 1000; return at > 0 && Date.now() - at > 90000; }
const ON_DEMAND = 6; // histórico que o próprio bot pediu (Togi Vivo)
const HISTORY_ON_PAIRING = [0, 3];
// Figurinhas da conta do bot: as que mandam pelo celular dela e as recentes.
function learnFromOwnMessage(message) {
  if (!message?.key?.fromMe || wasSentByBot(message.key.id)) return;
  const content = unwrapMessageContent(message);
  if (content?.stickerMessage) learnAccountStickers([content.stickerMessage]);
  const history = content?.protocolMessage?.historySyncNotification;
  if (history && HISTORY_ON_PAIRING.includes(history.syncType ?? 0)) void learnRecentStickers(history);
}
async function withTimeout(promise, timeoutMs, label) { let timer; try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} excedeu ${timeoutMs}ms`)), timeoutMs); timer.unref?.(); })]); } finally { clearTimeout(timer); } }
async function reactToCommand(sock, message, command) { const emoji = getCommandReaction(command); if (!emoji) return; try { await withTimeout(sock.sendMessage(message.key.remoteJid, { react: { text: emoji, key: message.key } }), 10000, 'Reação'); } catch (error) { logger.debug({ err: error }, 'Não foi possível reagir ao comando.'); } }
function getMentionedJids(message) { const context = message?.message?.extendedTextMessage?.contextInfo || message?.message?.imageMessage?.contextInfo || message?.message?.videoMessage?.contextInfo || message?.message?.documentMessage?.contextInfo; return Array.isArray(context?.mentionedJid) ? context.mentionedJid : []; }
function formatAfkDuration(since) { const elapsedMs = Math.max(0, Date.now() - since); const minutes = Math.floor(elapsedMs / 60000); if (minutes < 1) return 'menos de 1 minuto'; if (minutes === 1) return '1 minuto'; if (minutes < 60) return `${minutes} minutos`; const hours = Math.floor(minutes / 60), remaining = minutes % 60; if (remaining === 0) return hours === 1 ? '1 hora' : `${hours} horas`; return `${hours}h ${remaining}min`; }
function getAfkKeys({ effectiveSender, sender, pairingPhone, sock }) { const keys = [effectiveSender, sender, sock?.user?.id, pairingPhone ? `${pairingPhone}@s.whatsapp.net` : ''].filter(Boolean); return [...new Set(keys)]; }

function findAfkEntry(keys) { for (const key of keys) { const entry = getAfk(key); if (entry) return { key, entry }; } return null; }

function saoPauloClock() {
  const now = new Date();
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  return { date, time };
}

function replaceCommunityVariables(template, name, subject) {
  return String(template || '')
    .replaceAll('{nome}', name || 'Usuário')
    .replaceAll('{grupo}', subject || 'este grupo');
}

async function fetchProfileImage(sock, jid) {
  try {
    if (typeof sock.profilePictureUrl !== 'function') return null;
    const url = await sock.profilePictureUrl(jid, 'image');
    const response = await fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 WhatsApp Togi Bot' },
      redirect: 'follow'
    });
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length && buffer.length <= 8 * 1024 * 1024 ? buffer : null;
  } catch {
    return null;
  }
}

function defaultCommunityMessage(action, name, subject) {
  const group = subject || 'este grupo';
  if (action === 'add') {
    return [
      '╭━━━━━━〔 👋 𝙱𝙴𝙼-𝚅𝙸𝙽𝙳𝙾 〕━━━━━━╮',
      '',
      '💜 Olá, @' + String(name || 'Usuário').replace(/^@/, '') + '!',
      '',
      'Você entrou no',
      '『 ' + group + ' 』',
      '',
      'É um prazer ter você aqui! 💜',
      '',
      '╰━━━━━━━━━━━━━━━━━━━━━━━━╯'
    ].join('\n');
  }

  return [
    '╭━━━━━━〔 👋 𝙰𝚃É 𝙼𝙰𝙸𝚂 〕━━━━━━╮',
    '',
    '👋 Até mais, @' + String(name || 'Usuário').replace(/^@/, '') + '!',
    '',
    'Você saiu do',
    '『 ' + group + ' 』',
    '',
    'Obrigado por participar do grupo. 💜',
    '',
    '╰━━━━━━━━━━━━━━━━━━━━━━━━╯'
  ].join('\n');
}

async function sendCommunityEvent(sock, update) {
  const chat = update?.id;
  if (!chat?.endsWith('@g.us')) return;
  if (!['add', 'remove'].includes(update?.action)) return;

  const metadata = await sock.groupMetadata(chat).catch(() => null);
  const subject = metadata?.subject || chat;
  const group = ensureGroup(chat, subject);

  const enabledKey = update.action === 'add' ? 'welcome_enabled' : 'goodbye_enabled';
  const messageKey = update.action === 'add' ? 'welcome_message' : 'goodbye_message';
  if (Number(group?.[enabledKey] ?? 1) === 0) return;

  for (const jid of update.participants || []) {
    const display = String(jid || '').split('@')[0].split(':')[0];
    const custom = String(group?.[messageKey] || '').trim();
    const base = defaultCommunityMessage(update.action, display, subject);
    const extra = custom
      ? '\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n📝 *Mensagem do ADM:*\n' +
        replaceCommunityVariables(custom, display, subject)
      : '';

    const text = base + extra;
    const image = await fetchProfileImage(sock, jid);

    try {
      const payload = image
        ? { image, mimetype: 'image/jpeg', caption: text, mentions: [jid] }
        : { text, mentions: [jid] };
      await sock.sendMessage(chat, payload);
    } catch (error) {
      console.log('⚠️ Falha no Community Manager:', error?.message || 'erro desconhecido');
    }
  }
}

async function processGroupSchedules(sock) {
  try {
    const groups = getScheduledGroups();
    const clock = saoPauloClock();

    for (const settings of groups) {
      const chat = settings?.jid;
      if (!String(chat).endsWith('@g.us')) continue;

      const last = String(settings?.schedule_last_action || '');
      if (clock.time === settings.close_time && last !== clock.date + '|close') {
        try {
          await sock.groupSettingUpdate(chat, 'announcement');
          updateGroup(chat, { schedule_last_action: clock.date + '|close' });
          console.log('🔒 Horário automático: grupo fechado', chat);
        } catch (error) {
          console.log('⚠️ Não consegui fechar automaticamente ' + chat + ':', error?.message || 'erro desconhecido');
        }
      } else if (clock.time === settings.open_time && last !== clock.date + '|open') {
        try {
          await sock.groupSettingUpdate(chat, 'not_announcement');
          updateGroup(chat, { schedule_last_action: clock.date + '|open' });
          console.log('🔓 Horário automático: grupo aberto', chat);
        } catch (error) {
          console.log('⚠️ Não consegui abrir automaticamente ' + chat + ':', error?.message || 'erro desconhecido');
        }
      }
    }
  } catch (error) {
    console.log('⚠️ Falha no agendador de grupos:', error?.message || 'erro desconhecido');
  } finally {
    try { clearExpiredMutes(); } catch {}
  }
}

async function handleAfk(sock, message, effectiveSender, sender, pairingPhone, isGroup, reply, autoDisable = true) { if (autoDisable && !isSelfMessage(message, sock, pairingPhone)) { const ownAfk = findAfkEntry(getAfkKeys({ effectiveSender, sender, pairingPhone, sock })); if (ownAfk) { clearAfk(ownAfk.key); await reply(`👋 @${effectiveSender.split('@')[0]} saiu do AFK!\n⏱️ Tempo ausente: ${formatAfkDuration(ownAfk.entry.since)}\n📝 Motivo: ${ownAfk.entry.reason}`, { mentions: [effectiveSender] }); } } if (!isGroup) return; const mentioned = [...new Set(getMentionedJids(message))]; if (!mentioned.length) return; const notices = [], mentions = []; for (const jid of mentioned) { const entry = getAfk(jid); if (!entry) continue; notices.push(`💤 @${jid.split('@')[0]} está AFK.\n📝 Motivo: ${entry.reason}\n⏱️ Ausente há ${formatAfkDuration(entry.since)}`); mentions.push(jid); } if (notices.length) await reply(`╭━━━〔 💤 𝐀𝐅𝐊 〕━━━╮\n${notices.join('\n\n')}\n╰━━━━━━━━━━━━━━━━━━╯`, { mentions }); }

async function startBot() {
  if (process.env.RECOVER_COMMAND_LOCKS === '1') {
    const soadmCleared = clearAllSoAdm();
    const mutesCleared = clearAllGroupMutes();
    console.log(`🧹 Recuperação: SOADM desligado em ${soadmCleared} grupo(s); ${mutesCleared} mute(s) removido(s).`);
  }
  await fs.mkdir(config.connection.authDir, { recursive: true });
  // Carrega os comandos só uma vez. Recarregar a cada reconexão duplicava os
  // módulos na memória e zerava jogos/sessões em andamento.
  if (!commands.size) commands = await loadCommands();
  let { state, saveCreds } = await useMultiFileAuthState(config.connection.authDir);
  // Pareamento que ficou pela metade: o código foi pedido (o Baileys grava
  // creds.me nesse momento), mas nunca foi confirmado no celular. Com creds.me
  // preenchido o Baileys tenta LOGIN em vez de PAREAMENTO e o WhatsApp responde
  // 401 "Connection Failure" sem nunca gerar um código novo. Limpa e recomeça.
  if (!state.creds.registered && state.creds.me && !state.creds.account) {
    logInfo('🧹 PAREAMENTO INCOMPLETO DESCARTADO', ['🔑 Um código novo será gerado.']);
    await fs.rm(config.connection.authDir, { recursive: true, force: true });
    await fs.mkdir(config.connection.authDir, { recursive: true });
    ({ state, saveCreds } = await useMultiFileAuthState(config.connection.authDir));
  }
  const { version } = await fetchLatestBaileysVersion();
  const messageCache = new Map();
  const mutedFloodState = new Map();
  let scheduleTimer = null;
  if (activeSock) {
    const old = activeSock;
    activeSock = null;
    try { old.end?.(undefined); } catch {}
    try { old.ws?.close?.(); } catch {}
  }
  const mySerial = ++socketSerial;
  // qrTimeout 60s: cada código de pareamento vale ~5 min (antes ~1-2 min).
  const sock = makeWASocket({ version, auth: state, logger, printQRInTerminal: false, qrTimeout: 60000, browser: botBrowser(), markOnlineOnConnect: false, emitOwnEvents: false, syncFullHistory: false, keepAliveIntervalMs: 20000, connectTimeoutMs: 30000, defaultQueryTimeoutMs: 60000, retryRequestDelayMs: 250, maxMsgRetryCount: 3, shouldSyncHistoryMessage: item => item?.syncType === ON_DEMAND, getMessage: async key => messageCache.get(key.id)?.message || undefined });
  activeSock = sock;
  sock.ev.on('creds.update', saveCreds);
  queueSendsPerChat(sock);
  startYtDlpAutoUpdate();
  startAliveTopics(() => activeSock);
  const pairingPhone = normalizePhone(config.connection.pairingPhone);
  let pairingRequested = false;
  let connectionClosed = false;

  async function requestPairingIfNeeded() {
    if (state.creds.registered || !pairingPhone || pairingRequested || connectionClosed) return;
    pairingRequested = true;
    try {
      // Só é chamado depois do primeiro QR: o handshake de registro já terminou
      // e o WhatsApp está aguardando o pareamento.
      const code = await withTimeout(requestPairingCodeChecked(sock, pairingPhone, botBrowser()), 25000, 'Solicitação do pairing code');
      if (connectionClosed) return;
      unpairedCodes += 1;
      logInfo('🔐 TOGI BOT — PAIRING CODE', [
        `📱 Número: +${pairingPhone}`,
        `🔑 Código: ${code}`,
        `🕒 Gerado às ${clock()} (conexão #${mySerial}) — vale ~5 min ou até aparecer outro código`,
        `🖥️ Aparece no celular como: ${botBrowser()[1]} (${botBrowser()[0]})`,
        `🔢 Tentativa ${unpairedCodes} de ${PAIRING_MAX_TRIES} (depois pausa ${Math.round(PAIRING_PAUSE_MS / 60000)} min)`,
        '💡 No WhatsApp, abra Dispositivos conectados e use a opção de conectar por código.'
      ]);
    } catch (error) {
      // Não pede de novo nesta conexão: repetir pedido recusado piora o bloqueio.
      unpairedCodes += 1;
      logError('❌ WHATSAPP RECUSOU O PEDIDO DE CÓDIGO', [
        `📄 ${explainPairingRefusal(error)}`,
        `💥 Resposta: ${error?.message || 'desconhecida'}${error?.data ? ` (${error.data})` : ''} · ${clock()} (conexão #${mySerial})`,
        `🔢 Tentativa ${unpairedCodes} de ${PAIRING_MAX_TRIES}`
      ]);
      const reason = `${error?.message || ''} ${error?.data || ''}`;
      if (/rate|overlimit|429/i.test(reason)) {
        pairingRateLimited = true;
        try { sock.end(undefined); } catch {}
      }
    }
  }

  logInfo(`🚀 ${config.bot.name} iniciando`, [`📦 ${commands.size} comandos carregados`, `🗃️ Banco: ${process.env.DATABASE_PATH || './data/togi.sqlite'}`, '🛡️ Anti-palavrão: liga por grupo com .antipalavrao on']);

  // Solicita o código somente quando o WhatsApp emite o primeiro QR.
  // NÃO usar o evento "connecting": ele dispara antes do handshake, e o
  // requestPairingCode grava creds.me na hora. Com creds.me preenchido o
  // handshake vira uma tentativa de LOGIN e o WhatsApp responde 401.
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (mySerial !== socketSerial) return; // conexão antiga: ignora
    if (qr && USE_QR && !state.creds.registered) {
      // Modo QR (PAIRING_MODE=qr no .env): não depende do número de telefone.
      try {
        const { default: qrcode } = await import('qrcode-terminal');
        qrcode.generate(qr, { small: true }, art => logInfo('📷 TOGI BOT — QR CODE', [
          `🕒 ${clock()} (conexão #${mySerial}) — troca a cada ~60s`,
          '💡 No celular do bot: Aparelhos conectados → Conectar aparelho → aponte a câmera.',
          art
        ]));
      } catch (error) {
        logError('❌ FALHA AO MOSTRAR O QR', [`💥 ${error?.message || error}`]);
      }
    } else if (!state.creds.registered && pairingPhone && !pairingRequested && !connectionClosed && qr) {
      void requestPairingIfNeeded();
    }
    if (connection === 'open') { setTimeout(() => { if (activeSock === sock) syncFavoriteStickers(sock, state.keys).catch(error => console.log('[FIGURINHAS] erro:', error?.message || error)); }, 30000).unref?.(); reconnectAttempts = 0; unpairedCodes = 0; logInfo('🟢 TOGI CONECTADO', [`🤖 ${config.bot.name}`, `📦 ${commands.size} comandos disponíveis`]); if (!scheduleTimer) { scheduleTimer = setInterval(() => processGroupSchedules(sock), 60000); scheduleTimer.unref?.(); processGroupSchedules(sock).catch(() => {}); } }
    if (connection === 'close') {
      connectionClosed = true;
      if (scheduleTimer) { clearInterval(scheduleTimer); scheduleTimer = null; }
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      logError('🔌 CONEXÃO ENCERRADA', [
        `📡 Código: ${statusCode ?? 'desconhecido'} · ${clock()} (conexão #${mySerial})`,
        `📄 Motivo: ${lastDisconnect?.error?.message || 'não informado'}`,
        `🔁 Reinício limpo: ${loggedOut ? 'NÃO — sessão precisa parear' : 'SIM'}`
      ]);

      // Reinicia o socket dentro do mesmo processo. O bootstrap mantém o lock
      // da instância; não dependemos de um watchdog externo.
      if (restartTimer) return;
      // Backoff progressivo evita reinícios em loop durante instabilidade de rede.
      let reconnectDelay = loggedOut ? 1500 : Math.min(60000, 5000 * (2 ** Math.min(reconnectAttempts, 4)));
      if (!loggedOut) reconnectAttempts += 1;
      if (!state.creds.registered && pairingRateLimited) {
        pairingRateLimited = false;
        unpairedCodes = 0;
        reconnectDelay = PAIRING_RATE_PAUSE_MS;
        logError('⏸️ PAREAMENTO PAUSADO — NÚMERO BLOQUEADO POR PEDIDOS DEMAIS', [
          `⏳ O bot vai esperar ${Math.round(PAIRING_RATE_PAUSE_MS / 60000)} min antes de pedir outro código.`,
          '🚫 Não rode novo-codigo.sh nem reinicie antes disso: cada pedido aumenta o bloqueio.'
        ]);
      } else if (!state.creds.registered && unpairedCodes >= PAIRING_MAX_TRIES) {
        reconnectDelay = PAIRING_PAUSE_MS;
        unpairedCodes = 0;
        logError('⏸️ PAREAMENTO PAUSADO', [
          `🔑 ${PAIRING_MAX_TRIES} códigos seguidos sem o celular confirmar.`,
          `⏳ Pausando ${Math.round(PAIRING_PAUSE_MS / 60000)} min para o WhatsApp não bloquear o número.`,
          '💡 Para tentar agora: togictl restart togi-bot'
        ]);
      }
      logInfo('⏳ NOVA TENTATIVA DE CONEXÃO', [`🔁 Tentando novamente em ${Math.ceil(reconnectDelay / 1000)}s.`]);
      restartTimer = setTimeout(async () => {
        restartTimer = null;
        try {
          if (loggedOut) {
            // 401 = sessão recusada. Limpa apenas as credenciais do Baileys.
            await fs.rm(config.connection.authDir, { recursive: true, force: true });
            await fs.mkdir(config.connection.authDir, { recursive: true });
            logInfo('🔐 SESSÃO PRECISA SER VINCULADA NOVAMENTE', [
              '📱 A autenticação anterior foi recusada.',
              '🔑 O Togi vai gerar um novo código de pareamento.'
            ]);
          }
          await startBot();
        } catch (error) {
          logError('❌ FALHA AO REINICIAR A CONEXÃO', [
            `💥 ${error?.message || 'Erro desconhecido'}`
          ]);
          restartTimer = setTimeout(() => {
            restartTimer = null;
            startBot().catch(err => logError('❌ FALHA NA NOVA TENTATIVA', [`💥 ${err?.message || err}`]));
          }, 5000);
          // Não usar unref: o processo precisa permanecer vivo até a reconexão.
        }
      }, reconnectDelay);
      // Não usar unref: o processo precisa permanecer vivo até a reconexão.
    }
  });
  if (!state.creds.registered && !pairingPhone) console.log('⚠️ PAIRING_PHONE não configurado.'); else if (state.creds.registered) console.log('🔑 Sessão existente encontrada.');
  sock.ev.on('group-participants.update', async update => { try { await sendCommunityEvent(sock, update); } catch (error) { console.log('⚠️ Erro no Community Manager:', error?.message || 'erro desconhecido'); } });
  sock.ev.on('messaging-history.set', ({ messages }) => { try { recordOld(sock, messages, { more: true }); } catch (error) { console.log('[TOGI VIVO] erro no histórico:', error?.message || error); } });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    // 'append' = mensagens antigas/sincronizadas na reconexão. Processá-las
    // executava comandos antigos de novo (ex.: pagamentos e punições repetidos).
    for (const message of messages || []) { try { learnFromOwnMessage(message); } catch {} }
    if (type !== 'notify') { try { recordOld(sock, messages); } catch (error) { console.log('[TOGI VIVO] erro no histórico:', error?.message || error); } return; }
    for (const message of messages || []) {
      if (!message?.message) continue;
      messageCache.set(message.key.id, message);
      if (messageCache.size > 200) messageCache.delete(messageCache.keys().next().value);
      const text = getText(message).trim(), sender = getSender(message), chat = message.key.remoteJid, isGroup = chat?.endsWith('@g.us'), userName = getName(message), selfJids = getSelfJids(sock, pairingPhone), effectiveSender = isSelfMessage(message, sock, pairingPhone) ? (selfJids[0] || normalizeJid(sender)) : normalizeJid(sender);
      if (isSelfMessage(message, sock, pairingPhone)) continue;
      ensureUser(effectiveSender, userName); if (isGroup) ensureGroup(chat);
      if (logEveryMessage) logInfo('💬 NOVA MENSAGEM', [`👤 Usuário: ${userName || 'desconhecido'} (${displayJid(effectiveSender)})`, `👥 Grupo: ${displayChat(chat, isGroup)}`, `📝 Mensagem: ${text || '[sem texto]'}`]);
      const reply = async (content, options = {}) => { const payload = { text: String(content), ...options }; try { if (message.key.fromMe) return await sock.sendMessage(chat, payload); return await sock.sendMessage(chat, payload, { quoted: message }); } catch (error) { logError('⚠️ RESPOSTA FALHOU, TENTANDO DE NOVO', [`👥 Grupo: ${displayChat(chat, isGroup)}`, `💥 ${error?.message || 'Erro desconhecido'}`]); try { return await sock.sendMessage(chat, payload); } catch (retryError) { logError('❌ FALHA AO ENVIAR RESPOSTA', [`👥 Grupo: ${displayChat(chat, isGroup)}`, `💥 ${retryError?.message || 'Erro desconhecido'}`]); return null; } } };
      let parsedCommandName = ''; if (text.startsWith(config.bot.prefix)) { const body = text.slice(config.bot.prefix.length).trim(); parsedCommandName = body.split(/\s+/)[0]?.toLowerCase() || ''; }
      const isAfkToggle = parsedCommandName === 'afk' || parsedCommandName === 'ausente';
      if (isGroup && isGroupMuted(chat, effectiveSender)) { try { await sock.sendMessage(chat, { delete: message.key }); } catch (error) { logger.debug({ err: error }, 'Não foi possível apagar mensagem de usuário mutado.'); } const now = Date.now(); const key = chat + '::' + effectiveSender; const previous = mutedFloodState.get(key) || { lastNotice: 0, attempts: 0 }; previous.attempts += 1; if (now - previous.lastNotice >= 15000) { previous.lastNotice = now; try { await sock.sendMessage(chat, { text: '🔇 @' + effectiveSender.split('@')[0] + ' está em castigo/mute e não pode enviar mensagens agora. Pare de floodar o grupo.', mentions: [effectiveSender] }); } catch {} } mutedFloodState.set(key, previous); if (mutedFloodState.size > 500) mutedFloodState.delete(mutedFloodState.keys().next().value); continue; }
      if (isGroup && isSoAdmEnabled(chat) && parsedCommandName && parsedCommandName !== 'soadm') {
        if (!isOwnerMessage(message, effectiveSender)) {
          try {
            const permission = await getPermissionLevel({ sock, chat, jid: effectiveSender, message });
            if (permission < 3) continue;
          } catch (error) {
            logger.warn({ err: error }, 'SOADM: falha ao verificar ADM; liberando comando para não travar o grupo.');
          }
        }
      }
      try { await handleAfk(sock, message, effectiveSender, sender, pairingPhone, isGroup, reply, !isAfkToggle); } catch (error) { logger.debug({ err: error }, 'Falha ao processar AFK.'); }
      if (isGroup && !message.key.fromMe && !isAfkToggle && !['sds','antipalavrao','antipalavras'].includes(parsedCommandName)) { try { const moderated = await moderateGroupMessage({ sock, chat, message, sender: effectiveSender }); if (moderated?.moderated) { if (text && !isOldMessage(message)) observeGroupMessage({ sock, chat, message, sender: effectiveSender, text, userName, prefix: config.bot.prefix, moderated: true }).catch(() => {}); if (text && !isOldMessage(message)) observeAlive({ sock, chat, message, sender: effectiveSender, text, userName, recordOnly: true }).catch(() => {}); continue; } } catch (error) { logError('❌ ERRO NO SISTEMA DE SEGURANÇA', [`👥 Grupo: ${chat}`, `👤 Usuário: ${displayJid(effectiveSender)}`, `💥 ${error?.message || 'Erro desconhecido'}`]); } }
      // SDS com IA (regras do grupo e brigas): roda em segundo plano, não atrasa os comandos.
      if (isGroup && !message.key.fromMe && text && !isOldMessage(message)) observeGroupMessage({ sock, chat, message, sender: effectiveSender, text, userName, prefix: config.bot.prefix }).catch(error => console.log('[SDS-IA] erro:', error?.message || error));
      // Togi FPS: com partida aberta, os números dos botões (ex.: 225) controlam o jogo sem prefixo.
      if (!text.startsWith(config.bot.prefix) && hasFpsGame(chat, effectiveSender)) { try { if (await handleFpsInput({ sock, chat, sender: effectiveSender, message, text, prefix: config.bot.prefix })) continue; } catch (error) { logError('❌ ERRO NO TOGI FPS', [`👥 Grupo: ${displayChat(chat, isGroup)}`, `💥 ${error?.message || 'Erro desconhecido'}`]); continue; } }
      if (text && !text.startsWith(config.bot.prefix) && isTogiActive(chat, effectiveSender)) { if (isGroup && !isOldMessage(message)) observeAlive({ sock, chat, message, sender: effectiveSender, text, userName, recordOnly: true }).catch(() => {}); try { const answer = await askTogi(chat, effectiveSender, text, userName); if (answer) await reply(answer); } catch (error) { logError('❌ ERRO NA TOGI AI', [`👤 Usuário: ${userName || displayJid(effectiveSender)}`, `👥 Grupo: ${displayChat(chat, isGroup)}`, `💥 ${error?.message || 'Erro desconhecido'}`]); if (error?.name !== 'AbortError') await reply(`❌ A Togi AI não conseguiu responder agora: ${explainMistralError(error)}`); } continue; }
      if (isGroup && isOldMessage(message)) { try { recordOld(sock, [message]); } catch {} }
      // Togi Vivo: acompanha a conversa e responde em segundo plano quando é chamado.
      if (!text.startsWith(config.bot.prefix)) { if (isGroup && !isOldMessage(message)) observeAlive({ sock, chat, message, sender: effectiveSender, text, userName }).catch(error => console.log('[TOGI VIVO] erro:', error?.message || error)); continue; }
      const body = text.slice(config.bot.prefix.length).trim(); if (!body) continue;
      const words = body.split(/\s+/); let name = words[0]?.toLowerCase() || ''; let args = words.slice(1); let command = commands.get(name);
      const maxParts = Math.min(5, words.length);
      if (!command) for (let size = maxParts; size >= 2; size--) { const candidate = words.slice(0, size).join(' ').toLowerCase(); const found = commands.get(candidate); if (!found) continue; name = candidate; args = words.slice(size); command = found; break; }
      if (!command) { console.log(`⚠️ Comando não encontrado: .${name}`); continue; }

      const commandWordCount = name.split(/\s+/).length;
      let commandEnd = 0;
      let consumedWords = 0;

      while (commandEnd < body.length && consumedWords < commandWordCount) {
        while (commandEnd < body.length && /\s/.test(body[commandEnd])) commandEnd += 1;
        while (commandEnd < body.length && !/\s/.test(body[commandEnd])) commandEnd += 1;
        consumedWords += 1;
      }

      const commandText = body.slice(commandEnd).replace(/^\s+/, '');

      logInfo('⚙️ COMANDO', [`👤 Usuário: ${userName || displayJid(effectiveSender)}`, `👥 Grupo: ${displayChat(chat, isGroup)}`, `▶️ Executando: .${name}${args.length ? ` ${args.join(' ')}` : ''}`]);
      void reactToCommand(sock, message, command);
      try { await withTimeout(command.execute({ sock, message, sender: effectiveSender, chat, args, text: commandText, rawText: text, commandName: name.toLowerCase(), isGroup, reply, commands, react: async emoji => { try { await withTimeout(sock.sendMessage(chat, { react: { text: emoji, key: message.key } }), 10000, 'Reação'); } catch {} } }), name === 'onlyreverb' ? Number(process.env.ONLY_REVERB_TIMEOUT_MS || 1200000) : (Number(command.timeoutMs) || 90000), `Comando .${name}`); console.log(`✅ Comando concluído: .${name}`); scheduleSupabaseSync(); } catch (error) { logError('❌ ERRO NO COMANDO', [`👤 Usuário: ${userName || displayJid(effectiveSender)}`, `👥 Grupo: ${displayChat(chat, isGroup)}`, `⚙️ Comando: .${name}`, `💥 ${error?.message || 'Erro desconhecido'}`]); await reply(`❌ Erro ao executar .${name}: ${error?.message || 'erro desconhecido'}`); }
    }
  });
}
startBot().catch(error => logError('❌ FALHA FATAL AO INICIAR O TOGI BOT', [`💥 ${error?.message || 'Erro desconhecido'}`]));
