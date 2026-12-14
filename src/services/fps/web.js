// Monta o Togi FPS "ao vivo": um arquivo HTML único que roda no celular,
// com as mesmas fases e texturas do modo por imagem.
import fs from 'node:fs';
import { LEVELS } from './levels.js';
import { shade, spriteTexel, wallTexel } from './render.js';

const TEMPLATE = new URL('./web/togi-fps.html', import.meta.url);
let cached = null;

export function buildFpsHtml() {
  if (cached) return cached;
  const html = fs.readFileSync(TEMPLATE, 'utf8')
    .replace('/*__LEVELS__*/null', () => JSON.stringify(LEVELS.map(l => ({ name: l.name, map: l.map }))))
    .replace('/*__TEXELS__*/', () => `const shade = ${shade};\n${wallTexel}\n${spriteTexel}`);
  cached = Buffer.from(html, 'utf8');
  return cached;
}
