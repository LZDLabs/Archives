// Fonte bitmap 5x7 desenhada no próprio código: não depende de fontes
// instaladas no servidor. Cada caractere são 7 linhas de 5 bits.
const GLYPHS = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31], '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  ':': [0, 12, 12, 0, 12, 12, 0], '/': [1, 1, 2, 4, 8, 16, 16],
  '+': [0, 4, 4, 31, 4, 4, 0], '-': [0, 0, 0, 31, 0, 0, 0],
  '!': [4, 4, 4, 4, 4, 0, 4], '.': [0, 0, 0, 0, 0, 12, 12],
  '%': [24, 25, 2, 4, 8, 19, 3], '?': [14, 17, 1, 2, 4, 0, 4],
  // Setas e símbolos dos botões.
  '^': [4, 14, 21, 4, 4, 4, 4], 'v': [4, 4, 4, 4, 21, 14, 4],
  '<': [0, 4, 8, 31, 8, 4, 0], '>': [0, 4, 2, 31, 2, 4, 0],
  '{': [2, 7, 18, 16, 16, 17, 14], '}': [8, 28, 9, 1, 1, 17, 14],
  '*': [0, 21, 14, 31, 14, 21, 0], '#': [0, 10, 31, 10, 31, 10, 0]
};

export const CHAR_W = 6; // 5 px + 1 de espaço
export const CHAR_H = 7;

export function textWidth(text, scale = 1) {
  return String(text).length * CHAR_W * scale - scale;
}

// Desenha texto num buffer RGB (largura w). Letras minúsculas viram maiúsculas,
// exceto 'v', que é a seta para baixo.
export function drawText(buf, w, h, x, y, text, color, scale = 1) {
  let cx = x;
  for (const raw of String(text)) {
    const ch = raw === 'v' ? 'v' : raw.toUpperCase();
    const rows = GLYPHS[ch] || GLYPHS['?'];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (!(rows[r] & (16 >> c))) continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = cx + c * scale + sx, py = y + r * scale + sy;
            if (px < 0 || py < 0 || px >= w || py >= h) continue;
            const i = (py * w + px) * 3;
            buf[i] = color[0]; buf[i + 1] = color[1]; buf[i + 2] = color[2];
          }
        }
      }
    }
    cx += CHAR_W * scale;
  }
}
