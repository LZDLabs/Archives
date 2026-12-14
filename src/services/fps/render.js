// Desenha a tela do Togi FPS (raycasting) e os botões de controle numa imagem.
import sharp from 'sharp';
import { drawText, textWidth } from './font.js';
import { ENEMY_TYPES, enemiesLeft, isWall } from './game.js';
import { LEVELS } from './levels.js';

const VW = 320, VH = 200; // resolução interna da visão 3D
const SCALE = 2;
const W = VW * SCALE; // 640
const HUD_H = 64, PAD_H = 96;
const H = VH * SCALE + HUD_H + PAD_H;

function fillRect(buf, x, y, w, h, color) {
  for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) {
      const i = (yy * W + xx) * 3;
      buf[i] = color[0]; buf[i + 1] = color[1]; buf[i + 2] = color[2];
    }
  }
}

export const shade = (c, f) => [Math.min(255, c[0] * f) | 0, Math.min(255, c[1] * f) | 0, Math.min(255, c[2] * f) | 0];

// Texturas procedurais: u,v em [0,1).
export function wallTexel(type, u, v) {
  if (type === '#') { // tijolos
    const row = Math.floor(v * 8);
    const off = row % 2 ? 0.25 : 0;
    const bx = ((u + off) * 4) % 1;
    const mortar = (v * 8) % 1 < 0.12 || bx < 0.05;
    if (mortar) return [70, 66, 60];
    const n = ((row * 7 + Math.floor((u + off) * 4) * 13) % 5) * 8;
    return [150 + n, 60 + n / 2, 45];
  }
  if (type === '%') { // painéis de metal
    const pu = (u * 2) % 1, pv = (v * 2) % 1;
    if (pu < 0.04 || pv < 0.04) return [40, 45, 55];
    const rivet = (Math.abs(pu - 0.12) < 0.04 || Math.abs(pu - 0.88) < 0.04) && (Math.abs(pv - 0.12) < 0.04 || Math.abs(pv - 0.88) < 0.04);
    if (rivet) return [200, 205, 215];
    const g = 110 + Math.floor(pv * 30);
    return [g - 10, g, g + 15];
  }
  // & pedra verde com musgo
  const cell = Math.floor(u * 3) + Math.floor(v * 3) * 3;
  const edge = (u * 3) % 1 < 0.06 || (v * 3) % 1 < 0.06;
  if (edge) return [30, 45, 30];
  const n = (cell * 37) % 30;
  return [60 + n, 105 + n, 70 + n / 2];
}

// Sprites: retorna cor ou null (transparente).
export function spriteTexel(obj, u, v, tick) {
  const cx = u - 0.5;
  if (obj.kind === 'E') { // drone flutuante: esfera vermelha com olho
    const cy = v - 0.45, r = Math.hypot(cx, cy);
    if (r < 0.38) {
      const eye = Math.hypot(cx, cy + 0.02);
      if (eye < 0.11) return eye < 0.05 ? [20, 0, 0] : [255, 230, 60];
      if (Math.abs(cy - 0.12) < 0.025 && Math.abs(cx) < 0.25) return [40, 10, 10];
      const light = 1.2 - r * 1.4 - cy * 0.6;
      return obj.hurt ? [255, 255, 255] : shade([200, 30, 40], light);
    }
    if (v > 0.82 && v < 0.95 && Math.abs(cx) < 0.06 + (tick % 2) * 0.03) return [255, 140, 0]; // propulsor
    return null;
  }
  if (obj.kind === 'B') { // brutamonte roxo
    if (v < 0.12 && (Math.abs(cx + 0.18) < 0.05 || Math.abs(cx - 0.18) < 0.05) && v > 0.02) return [230, 220, 190]; // chifres
    const head = Math.hypot(cx, (v - 0.22) * 1.2) < 0.15;
    const body = v > 0.3 && v < 0.75 && Math.abs(cx) < 0.32 - (v - 0.3) * 0.15;
    const legs = v >= 0.75 && v < 1 && (Math.abs(cx + 0.13) < 0.08 || Math.abs(cx - 0.13) < 0.08);
    const arms = v > 0.32 && v < 0.62 && Math.abs(cx) >= 0.3 && Math.abs(cx) < 0.42;
    if (head && Math.abs(v - 0.21) < 0.03 && Math.abs(Math.abs(cx) - 0.06) < 0.03) return [120, 255, 80];
    if (head || body || legs || arms) return obj.hurt ? [255, 255, 255] : shade([120, 50, 150], 1.1 - v * 0.5);
    return null;
  }
  if (obj.kind === 'H') { // kit médico
    if (v < 0.6 || Math.abs(cx) > 0.25) return null;
    const cross = (Math.abs(cx) < 0.06 && v > 0.65 && v < 0.95) || (Math.abs(v - 0.8) < 0.05 && Math.abs(cx) < 0.17);
    return cross ? [220, 20, 30] : [235, 235, 235];
  }
  if (obj.kind === 'A') { // caixa de munição
    if (v < 0.68 || Math.abs(cx) > 0.22) return null;
    if (Math.abs(v - 0.8) < 0.03) return [80, 60, 10];
    return [220, 180, 30];
  }
  if (obj.kind === 'X') { // portal de saída
    const r = Math.hypot(cx, (v - 0.55) * 0.9);
    const ring = Math.abs(r - 0.3 - (tick % 3) * 0.02) < 0.06;
    if (ring) return [60, 255, 240];
    if (r < 0.25) return [20, 120 + (tick % 3) * 30, 160];
    return null;
  }
  return null;
}

function renderView(game) {
  const view = new Uint8Array(VW * VH * 3);
  const zbuf = new Float32Array(VW);
  const dirX = Math.cos(game.angle), dirY = Math.sin(game.angle);
  const planeX = -dirY * 0.66, planeY = dirX * 0.66;
  const tick = game.turns;

  // Teto e chão com gradiente.
  for (let y = 0; y < VH; y++) {
    const t = Math.abs(y - VH / 2) / (VH / 2);
    const c = y < VH / 2
      ? [25 + t * 30, 25 + t * 25, 40 + t * 35]
      : [45 + t * 55, 38 + t * 40, 30 + t * 25];
    for (let x = 0; x < VW; x++) {
      const i = (y * VW + x) * 3;
      const check = y >= VH / 2 && ((x >> 3) + (y >> 2)) % 2 ? 0.92 : 1;
      view[i] = c[0] * check; view[i + 1] = c[1] * check; view[i + 2] = c[2] * check;
    }
  }

  // Paredes (DDA).
  for (let x = 0; x < VW; x++) {
    const cam = 2 * x / VW - 1;
    const rx = dirX + planeX * cam, ry = dirY + planeY * cam;
    let mx = Math.floor(game.px), my = Math.floor(game.py);
    const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
    const sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1;
    let sdx = rx < 0 ? (game.px - mx) * ddx : (mx + 1 - game.px) * ddx;
    let sdy = ry < 0 ? (game.py - my) * ddy : (my + 1 - game.py) * ddy;
    let side = 0, hit = false, steps = 0;
    while (!hit && steps++ < 64) {
      if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
      if (isWall(game, mx + 0.5, my + 0.5)) hit = true;
    }
    const dist = Math.max(0.05, side === 0 ? sdx - ddx : sdy - ddy);
    zbuf[x] = dist;
    const type = game.map[my]?.[mx] || '#';
    let wallX = side === 0 ? game.py + dist * ry : game.px + dist * rx;
    wallX -= Math.floor(wallX);
    const lineH = Math.floor(VH / dist);
    const top = Math.floor(VH / 2 - lineH / 2);
    const light = Math.max(0.18, Math.min(1, 1.3 / (0.6 + dist * 0.25))) * (side ? 0.78 : 1);
    for (let y = Math.max(0, top); y < Math.min(VH, top + lineH); y++) {
      const c = wallTexel(type, wallX, (y - top) / lineH);
      const i = (y * VW + x) * 3;
      view[i] = Math.min(255, c[0] * light); view[i + 1] = Math.min(255, c[1] * light); view[i + 2] = Math.min(255, c[2] * light);
    }
  }

  // Sprites (do mais longe para o mais perto).
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const sprites = game.objects.filter(o => o.alive)
    .map(o => ({ o, d: (o.x - game.px) ** 2 + (o.y - game.py) ** 2 }))
    .sort((a, b) => b.d - a.d);
  for (const { o } of sprites) {
    const sx0 = o.x - game.px, sy0 = o.y - game.py;
    const tx = invDet * (dirY * sx0 - dirX * sy0);
    const ty = invDet * (-planeY * sx0 + planeX * sy0);
    if (ty <= 0.15) continue;
    const screenX = Math.floor(VW / 2 * (1 + tx / ty));
    const size = Math.abs(Math.floor(VH / ty));
    const bob = o.kind === 'E' ? Math.floor(-size * 0.12) : 0;
    const top = Math.floor(VH / 2 - size / 2) + bob;
    const left = screenX - (size >> 1);
    const light = Math.max(0.3, Math.min(1, 1.4 / (0.6 + ty * 0.22)));
    for (let x = Math.max(0, left); x < Math.min(VW, left + size); x++) {
      if (ty >= zbuf[x]) continue;
      const u = (x - left) / size;
      for (let y = Math.max(0, top); y < Math.min(VH, top + size); y++) {
        const c = spriteTexel(o, u, (y - top) / size, tick);
        if (!c) continue;
        const f = o.kind === 'X' ? 1 : light;
        const i = (y * VW + x) * 3;
        view[i] = Math.min(255, c[0] * f); view[i + 1] = Math.min(255, c[1] * f); view[i + 2] = Math.min(255, c[2] * f);
      }
    }
  }
  return view;
}

function drawWeapon(buf, game) {
  const baseY = VH * SCALE;
  const cx = W / 2;
  if (game.flash) { // clarão do tiro
    for (let r = 46; r > 0; r -= 6) fillRect(buf, cx - r, baseY - 150 - r / 2, r * 2, r, r > 30 ? [255, 150, 30] : [255, 240, 150]);
  }
  fillRect(buf, cx - 22, baseY - 140, 44, 60, [70, 75, 85]); // cano
  fillRect(buf, cx - 14, baseY - 150, 28, 14, [40, 42, 50]);
  fillRect(buf, cx - 40, baseY - 82, 80, 82, [95, 100, 112]); // corpo
  fillRect(buf, cx - 40, baseY - 82, 80, 8, [130, 135, 150]);
  fillRect(buf, cx - 70, baseY - 40, 34, 40, [205, 160, 120]); // mãos
  fillRect(buf, cx + 36, baseY - 40, 34, 40, [205, 160, 120]);
  // mira
  fillRect(buf, cx - 1, VH - 8, 2, 16, [255, 255, 255]);
  fillRect(buf, cx - 8, VH - 1, 16, 2, [255, 255, 255]);
}

function drawHud(buf, game) {
  const y0 = VH * SCALE;
  fillRect(buf, 0, y0, W, HUD_H, [30, 30, 36]);
  fillRect(buf, 0, y0, W, 3, [90, 90, 105]);
  const hpColor = game.hp > 50 ? [90, 230, 90] : game.hp > 25 ? [240, 200, 50] : [240, 60, 60];
  drawText(buf, W, H, 16, y0 + 12, 'VIDA', [170, 170, 180], 2);
  drawText(buf, W, H, 16, y0 + 34, `${game.hp}%`, hpColor, 3);
  drawText(buf, W, H, 150, y0 + 12, 'BALAS', [170, 170, 180], 2);
  drawText(buf, W, H, 150, y0 + 34, String(game.ammo), [240, 200, 60], 3);
  drawText(buf, W, H, 270, y0 + 12, `FASE ${game.level + 1}/${LEVELS.length}`, [170, 170, 180], 2);
  drawText(buf, W, H, 270, y0 + 38, game.levelName, [120, 200, 255], 2);
  drawText(buf, W, H, 420, y0 + 12, 'INIMIGOS', [170, 170, 180], 2);
  drawText(buf, W, H, 420, y0 + 34, String(enemiesLeft(game)), [240, 110, 110], 3);

  // Minimapa (3 px por bloco) no canto direito do HUD.
  const ms = 3, mx0 = W - 16 * ms - 10, my0 = y0 + 8;
  for (let y = 0; y < game.map.length; y++) {
    for (let x = 0; x < game.map[y].length; x++) {
      fillRect(buf, mx0 + x * ms, my0 + y * ms, ms, ms, isWall(game, x + 0.5, y + 0.5) ? [110, 110, 125] : [45, 45, 55]);
    }
  }
  const exit = game.objects.find(o => o.kind === 'X' && o.alive);
  if (exit) fillRect(buf, mx0 + Math.floor(exit.x) * ms, my0 + Math.floor(exit.y) * ms, ms, ms, [60, 255, 240]);
  const pxm = mx0 + Math.floor(game.px * ms), pym = my0 + Math.floor(game.py * ms);
  fillRect(buf, pxm - 1, pym - 1, 3, 3, [255, 255, 80]);
  fillRect(buf, pxm + Math.round(Math.cos(game.angle) * 3), pym + Math.round(Math.sin(game.angle) * 3), 1, 1, [255, 255, 80]);
}

export const BUTTONS = [
  { key: '1', icon: '<', label: 'VIRAR' },
  { key: '2', icon: '^', label: 'ANDAR' },
  { key: '3', icon: '>', label: 'VIRAR' },
  { key: '4', icon: 'v', label: 'VOLTAR' },
  { key: '5', icon: '*', label: 'ATIRAR' }
];

function drawPad(buf) {
  const y0 = VH * SCALE + HUD_H;
  fillRect(buf, 0, y0, W, PAD_H, [18, 18, 22]);
  const bw = 112, gap = (W - bw * BUTTONS.length) / (BUTTONS.length + 1);
  BUTTONS.forEach((b, i) => {
    const x = Math.round(gap + i * (bw + gap)), y = y0 + 10, h = PAD_H - 20;
    const fire = b.key === '5';
    fillRect(buf, x, y, bw, h, fire ? [150, 35, 35] : [55, 58, 70]);
    fillRect(buf, x, y, bw, 4, fire ? [220, 80, 80] : [100, 105, 125]);
    fillRect(buf, x, y + h - 4, bw, 4, fire ? [90, 20, 20] : [30, 32, 40]);
    // número do botão
    fillRect(buf, x + 6, y + 10, 26, 26, [240, 240, 240]);
    drawText(buf, W, H, x + 13, y + 13, b.key, [20, 20, 20], 3);
    drawText(buf, W, H, x + 50, y + 10, b.icon, [255, 255, 255], 4);
    const lw = textWidth(b.label, 2);
    drawText(buf, W, H, x + Math.round((bw - lw) / 2), y + 50, b.label, [230, 230, 230], 2);
  });
}

function drawOverlay(buf, game) {
  if (game.hurt) { // borda vermelha ao levar dano
    for (let t = 0; t < 10; t++) {
      const c = [200 - t * 12, 0, 0];
      fillRect(buf, t, t, W - 2 * t, 1, c); fillRect(buf, t, VH * SCALE - 1 - t, W - 2 * t, 1, c);
      fillRect(buf, t, t, 1, VH * SCALE - 2 * t, c); fillRect(buf, W - 1 - t, t, 1, VH * SCALE - 2 * t, c);
    }
  }
  if (!game.over) return;
  const text = game.won ? 'VITORIA!' : 'VOCE MORREU';
  const color = game.won ? [80, 255, 120] : [255, 60, 60];
  fillRect(buf, 0, VH * SCALE / 2 - 50, W, 100, [0, 0, 0]);
  drawText(buf, W, H, Math.round((W - textWidth(text, 6)) / 2), VH * SCALE / 2 - 36, text, color, 6);
  const sub = `ABATES: ${game.kills}  TURNOS: ${game.turns}`;
  drawText(buf, W, H, Math.round((W - textWidth(sub, 2)) / 2), VH * SCALE / 2 + 22, sub, [220, 220, 220], 2);
}

export async function renderGame(game) {
  const buf = new Uint8Array(W * H * 3);
  const view = renderView(game);
  for (let y = 0; y < VH * SCALE; y++) {
    const sy = (y / SCALE) | 0;
    for (let x = 0; x < W; x++) {
      const s = (sy * VW + ((x / SCALE) | 0)) * 3, d = (y * W + x) * 3;
      buf[d] = view[s]; buf[d + 1] = view[s + 1]; buf[d + 2] = view[s + 2];
    }
  }
  if (!game.over) drawWeapon(buf, game);
  drawOverlay(buf, game);
  drawHud(buf, game);
  drawPad(buf);
  return sharp(Buffer.from(buf.buffer), { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 82 }).toBuffer();
}

export { ENEMY_TYPES };
