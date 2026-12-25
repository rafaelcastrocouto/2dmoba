// LAST-RESORT ONLY: Software pixel rasterizer helper.
// Do NOT use canvas/procedural drawing functions for game artwork by default.
// Prefer existing sprite collections or AI image generators first; only use this
// helper when neither is available (e.g., offline deterministic fallback assets).

export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function hash2(x, y, seed = 17) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function parseHex(hex) {
  if (!hex) return [0, 0, 0, 0];
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255,
  ];
}

export function createPixelCanvas(w, h) {
  const data = Buffer.alloc(w * h * 4, 0);
  const px = (x, y, hex, alpha = 255) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    const [r, g, b, a] = parseHex(hex);
    const effA = Math.round((a * alpha) / 255);
    if (effA <= 0) return;
    const idx = (iy * w + ix) * 4;
    if (effA === 255 || data[idx + 3] === 0) {
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = effA;
      return;
    }
    const sA = effA / 255;
    const dA = data[idx + 3] / 255;
    const outA = sA + dA * (1 - sA);
    data[idx] = Math.round((r * sA + data[idx] * dA * (1 - sA)) / outA);
    data[idx + 1] = Math.round((g * sA + data[idx + 1] * dA * (1 - sA)) / outA);
    data[idx + 2] = Math.round((b * sA + data[idx + 2] * dA * (1 - sA)) / outA);
    data[idx + 3] = Math.round(outA * 255);
  };
  const rect = (x, y, rw, rh, hex, alpha = 255) => {
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) px(x + dx, y + dy, hex, alpha);
    }
  };
  const outlineRect = (x, y, rw, rh, hex, alpha = 255) => {
    for (let i = 0; i < rw; i++) {
      px(x + i, y, hex, alpha);
      px(x + i, y + rh - 1, hex, alpha);
    }
    for (let j = 0; j < rh; j++) {
      px(x, y + j, hex, alpha);
      px(x + rw - 1, y + j, hex, alpha);
    }
  };
  const blit = (src, dx, dy) => {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const sIdx = (y * src.w + x) * 4;
        const sa = src.data[sIdx + 3];
        if (sa <= 0) continue;
        const tx = Math.floor(dx + x);
        const ty = Math.floor(dy + y);
        if (tx < 0 || tx >= w || ty < 0 || ty >= h) continue;
        const dIdx = (ty * w + tx) * 4;
        if (sa === 255 || data[dIdx + 3] === 0) {
          data[dIdx] = src.data[sIdx];
          data[dIdx + 1] = src.data[sIdx + 1];
          data[dIdx + 2] = src.data[sIdx + 2];
          data[dIdx + 3] = sa;
        } else {
          const fS = sa / 255;
          const fD = data[dIdx + 3] / 255;
          const oA = fS + fD * (1 - fS);
          data[dIdx] = Math.round((src.data[sIdx] * fS + data[dIdx] * fD * (1 - fS)) / oA);
          data[dIdx + 1] = Math.round((src.data[sIdx + 1] * fS + data[dIdx + 1] * fD * (1 - fS)) / oA);
          data[dIdx + 2] = Math.round((src.data[sIdx + 2] * fS + data[dIdx + 2] * fD * (1 - fS)) / oA);
          data[dIdx + 3] = Math.round(oA * 255);
        }
      }
    }
  };
  const outline = (hex = '#241c2c') => {
    const snap = Buffer.from(data);
    const [r, g, b] = parseHex(hex);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (snap[idx + 3] > 20) continue;
        let hit = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && snap[(ny * w + nx) * 4 + 3] > 140) {
            hit = true;
            break;
          }
        }
        if (hit) {
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    }
  };
  return { w, h, data, px, rect, outlineRect, blit, outline };
}
