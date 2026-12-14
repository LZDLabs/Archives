// Partidas ativas do Togi FPS (uma por pessoa em cada chat, só na memória).
import { newGame, play, parseActions, enemiesLeft, MAX_ACTIONS } from './game.js';
import { renderGame } from './render.js';

const IDLE_MS = 20 * 60 * 1000;
const games = new Map();
const busy = new Set();

const keyOf = (chat, sender) => `${chat}::${sender}`;

function sweep() {
  const now = Date.now();
  for (const [k, g] of games) if (now - g.lastAt > IDLE_MS) games.delete(k);
}

export function hasFpsGame(chat, sender) {
  sweep();
  return games.has(keyOf(chat, sender));
}

export function endFpsGame(chat, sender) {
  return games.delete(keyOf(chat, sender));
}

function caption(game, prefix) {
  const lines = [];
  if (game.log.length) lines.push(...game.log.slice(-5), '');
  if (game.over) {
    lines.push(game.won ? '🏆 *VOCÊ VENCEU O TOGI FPS!*' : '☠️ *FIM DE JOGO*');
    lines.push(`Abates: ${game.kills} · Turnos: ${game.turns}`);
    lines.push(`Manda *${prefix}fps* pra jogar de novo.`);
    return lines.join('\n');
  }
  lines.push(`🎮 *TOGI FPS* · ${game.levelName} · ❤️ ${game.hp} · 🔫 ${game.ammo} · 👾 ${enemiesLeft(game)}`);
  lines.push(`Responda com os botões: *1* ⬅️ · *2* ⬆️ · *3* ➡️ · *4* ⬇️ · *5* 💥`);
  lines.push(`Pode juntar até ${MAX_ACTIONS}: ex. *225* (anda, anda, atira).`);
  return lines.join('\n');
}

async function send(sock, chat, message, game, prefix) {
  const image = await renderGame(game);
  return sock.sendMessage(chat, { image, caption: caption(game, prefix) }, { quoted: message });
}

export async function startFpsGame({ sock, chat, sender, message, prefix }) {
  const game = newGame();
  game.lastAt = Date.now();
  game.log = ['🚨 Invasores no bunker! Ache o portal azul para fugir.'];
  games.set(keyOf(chat, sender), game);
  await send(sock, chat, message, game, prefix);
}

// Retorna true se a mensagem era um comando do jogo (e foi tratada).
export async function handleFpsInput({ sock, chat, sender, message, text, prefix }) {
  const key = keyOf(chat, sender);
  const game = games.get(key);
  if (!game) return false;
  const actions = parseActions(text);
  if (!actions) return false;
  if (busy.has(key)) return true;
  busy.add(key);
  try {
    play(game, actions);
    game.lastAt = Date.now();
    if (game.over) games.delete(key);
    await send(sock, chat, message, game, prefix);
  } finally {
    busy.delete(key);
  }
  return true;
}
