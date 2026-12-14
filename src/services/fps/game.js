// Lógica do Togi FPS: jogo por turnos, cada mensagem = até 4 ações.
import { LEVELS } from './levels.js';

const TURN = Math.PI / 4; // 45° por clique
const RADIUS = 0.25;
export const MAX_ACTIONS = 4;

export const ENEMY_TYPES = {
  E: { name: 'Drone', hp: 2, damage: [4, 9], range: 7, accuracy: 0.5 },
  B: { name: 'Brutamonte', hp: 5, damage: [7, 13], range: 5, accuracy: 0.5 }
};

const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export function isWall(game, x, y) {
  const row = game.map[Math.floor(y)];
  if (!row) return true;
  const c = row[Math.floor(x)];
  return c === undefined || c === '#' || c === '%' || c === '&';
}

function loadLevel(game, index) {
  const level = LEVELS[index];
  game.level = index;
  game.levelName = level.name;
  game.map = level.map.map(r => r.replace(/[PEBHAX]/g, '.'));
  game.objects = [];
  level.map.forEach((row, y) => [...row].forEach((c, x) => {
    const pos = { x: x + 0.5, y: y + 0.5 };
    if (c === 'P') { game.px = pos.x; game.py = pos.y; game.angle = 0; }
    else if (ENEMY_TYPES[c]) game.objects.push({ ...pos, kind: c, hp: ENEMY_TYPES[c].hp, alive: true, alert: false, hurt: 0 });
    else if (c === 'H' || c === 'A' || c === 'X') game.objects.push({ ...pos, kind: c, alive: true });
  }));
}

export function newGame() {
  const game = { hp: 100, ammo: 12, kills: 0, turns: 0, over: false, won: false, flash: 0, hurt: 0, log: [] };
  loadLevel(game, 0);
  return game;
}

function clearPath(game, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(d / 0.1);
  for (let i = 1; i < n; i++) {
    if (isWall(game, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
  }
  return true;
}

function blocked(game, x, y, self) {
  if (isWall(game, x - RADIUS, y - RADIUS) || isWall(game, x + RADIUS, y - RADIUS)
    || isWall(game, x - RADIUS, y + RADIUS) || isWall(game, x + RADIUS, y + RADIUS)) return true;
  return game.objects.some(o => o !== self && o.alive && ENEMY_TYPES[o.kind] && Math.hypot(o.x - x, o.y - y) < 0.6);
}

// Movimento em grade: sempre de um bloco para outro (8 direções), sem
// enroscar em quinas. Na diagonal, os dois lados precisam estar livres.
function move(game, sign) {
  const dx = Math.round(Math.cos(game.angle)) * sign;
  const dy = Math.round(Math.sin(game.angle)) * sign;
  const cx = Math.floor(game.px), cy = Math.floor(game.py);
  const nx = cx + dx + 0.5, ny = cy + dy + 0.5;
  const diagonalBlocked = dx && dy && (isWall(game, cx + dx + 0.5, cy + 0.5) || isWall(game, cx + 0.5, cy + dy + 0.5));
  if (isWall(game, nx, ny) || diagonalBlocked) { game.log.push('🧱 Parede no caminho.'); return; }
  if (game.objects.some(o => o.alive && ENEMY_TYPES[o.kind] && Math.hypot(o.x - nx, o.y - ny) < 0.6)) {
    game.log.push('👾 Tem um inimigo no caminho!');
    return;
  }
  game.px = nx; game.py = ny;
}

function shoot(game) {
  if (game.ammo <= 0) { game.log.push('🔫 Sem munição! Procure caixas amarelas.'); return; }
  game.ammo -= 1;
  game.flash = 1;
  const dx = Math.cos(game.angle), dy = Math.sin(game.angle);
  let target = null, best = Infinity;
  for (const o of game.objects) {
    if (!o.alive || !ENEMY_TYPES[o.kind]) continue;
    const vx = o.x - game.px, vy = o.y - game.py;
    const dist = Math.hypot(vx, vy);
    const forward = vx * dx + vy * dy;
    if (forward <= 0 || dist > 12) continue;
    // Mira automática: até ~22° do centro (meio clique de giro).
    const off = Math.acos(Math.min(1, forward / dist));
    if (off > Math.PI / 8 + Math.atan(0.3 / dist)) continue;
    if (!clearPath(game, game.px, game.py, o.x, o.y)) continue;
    if (dist < best) { best = dist; target = o; }
  }
  if (!target) { game.log.push('💨 O tiro não acertou nada.'); return; }
  const chance = Math.max(0.55, 0.95 - best * 0.04);
  if (Math.random() > chance) { game.log.push(`💨 Errou o ${ENEMY_TYPES[target.kind].name}!`); target.alert = true; return; }
  const dmg = rand(1, 3);
  target.hp -= dmg;
  target.alert = true;
  target.hurt = 1;
  if (target.hp <= 0) {
    target.alive = false;
    game.kills += 1;
    game.log.push(`💥 ${ENEMY_TYPES[target.kind].name} destruído!`);
    if (Math.random() < 0.4) game.objects.push({ x: target.x, y: target.y, kind: 'A', alive: true });
  } else {
    game.log.push(`🎯 Acertou o ${ENEMY_TYPES[target.kind].name}!`);
  }
}

function pickups(game) {
  for (const o of game.objects) {
    if (!o.alive || ENEMY_TYPES[o.kind]) continue;
    if (Math.hypot(o.x - game.px, o.y - game.py) > 0.7) continue;
    if (o.kind === 'H') {
      if (game.hp >= 100) continue;
      o.alive = false; game.hp = Math.min(100, game.hp + 30); game.log.push('❤️ +30 de vida.');
    } else if (o.kind === 'A') {
      o.alive = false; game.ammo += 8; game.log.push('📦 +8 de munição.');
    } else if (o.kind === 'X') {
      if (game.level + 1 >= LEVELS.length) {
        game.over = true; game.won = true; game.log.push('🏆 Você escapou de todas as fases!');
      } else {
        loadLevel(game, game.level + 1);
        game.hp = Math.min(100, game.hp + 20);
        game.log.push(`🚪 Fase concluída! Entrando em ${game.levelName}...`);
      }
      return;
    }
  }
}

function enemiesAct(game) {
  for (const o of game.objects) {
    if (!o.alive || !ENEMY_TYPES[o.kind] || game.over) continue;
    const type = ENEMY_TYPES[o.kind];
    const vx = game.px - o.x, vy = game.py - o.y;
    const dist = Math.hypot(vx, vy);
    const sees = dist < 9 && clearPath(game, o.x, o.y, game.px, game.py);
    if (sees) o.alert = true;
    if (!o.alert || dist > 14) continue;
    if (sees && dist <= type.range && (dist < 1.6 || Math.random() < 0.5)) {
      const chance = Math.max(0.2, type.accuracy - dist * 0.03 + (dist < 1.6 ? 0.25 : 0));
      if (Math.random() < chance) {
        const dmg = rand(...type.damage);
        game.hp -= dmg;
        game.hurt = 1;
        game.log.push(`🩸 ${type.name} te acertou (-${dmg}).`);
        if (game.hp <= 0) { game.hp = 0; game.over = true; game.log.push('☠️ Você morreu.'); }
      }
      continue;
    }
    if (dist < 1.2) continue;
    const step = o.kind === 'B' ? 0.5 : 0.7;
    const nx = o.x + vx / dist * step, ny = o.y + vy / dist * step;
    if (!blocked(game, nx, o.y, o) && Math.hypot(nx - game.px, o.y - game.py) > 0.8) o.x = nx;
    if (!blocked(game, o.x, ny, o) && Math.hypot(o.x - game.px, ny - game.py) > 0.8) o.y = ny;
  }
}

// Botões: 1 ⬅ virar · 2 ⬆ andar · 3 ➡ virar · 4 ⬇ voltar · 5 💥 atirar
const KEYMAP = { 1: 'L', 2: 'F', 3: 'R', 4: 'B', 5: 'S', a: 'L', w: 'F', d: 'R', s: 'B', f: 'S', q: 'L', e: 'R', x: 'S' };

export function parseActions(text) {
  const clean = String(text || '').toLowerCase().replace(/\s+/g, '');
  if (!clean || clean.length > 12 || !/^[12345wasdfqex]+$/.test(clean)) return null;
  return [...clean].map(c => KEYMAP[c]).slice(0, MAX_ACTIONS);
}

export function play(game, actions) {
  game.log = [];
  game.flash = 0;
  game.hurt = 0;
  for (const o of game.objects) o.hurt = 0;
  for (const a of actions) {
    if (game.over) break;
    const startLevel = game.level;
    if (a === 'L') game.angle -= TURN;
    else if (a === 'R') game.angle += TURN;
    else if (a === 'F') move(game, 1);
    else if (a === 'B') move(game, -1);
    else if (a === 'S') shoot(game);
    game.angle = Math.round(((game.angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / TURN) * TURN;
    pickups(game);
    if (game.level !== startLevel || game.over) break;
    enemiesAct(game);
    game.turns += 1;
  }
  return game;
}

export function enemiesLeft(game) {
  return game.objects.filter(o => o.alive && ENEMY_TYPES[o.kind]).length;
}
