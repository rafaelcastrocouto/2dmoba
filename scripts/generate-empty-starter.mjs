// Generates classic 16-bit SNES/Genesis pixel-art starter atlas + games/empty/empty.json
// Exact 8 sprites: empty-thumb, cardridge_portrait, cardridge_idle, cardridge_move,
// grass0, grass1, grass2, tree.
// Zero external image dependencies (pure Node RGBA + zlib PNG encoder + JSZip for scriptsZip).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import JSZip from 'jszip';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'games', 'empty');
fs.mkdirSync(OUT_DIR, { recursive: true });
const OUT_PNG = path.join(OUT_DIR, 'empty-sprite-collection.png');
const OUT_JSON = path.join(OUT_DIR, 'empty-sprite-collection.json');
const OUT_MAP = path.join(OUT_DIR, 'empty.json');

// --- Curated 16-bit retro SNES/Genesis sunlit meadow palette ---
const P = {
  ink: '#241c2c',
  white: '#fffdf7',
  cream: '#fff5dc',
  butter: '#ffe89c',
  goldHi: '#fff08a',
  gold: '#f5be3b',
  goldDark: '#c9881c',
  goldShade: '#8f5714',
  // Cartridge teal-blue plastic shell
  cartHi: '#9ef2ff',
  cartLight: '#59d2f2',
  cart: '#3498d8',
  cartDark: '#2364a3',
  cartDeep: '#1a4273',
  // Label & accents
  coral: '#ff6e7a',
  coralDark: '#d14357',
  blush: '#ff96a8',
  mint: '#6fe3c1',
  // Grass & foliage (4-tone harmonious meadow)
  grassSpec: '#c5f279',
  grassHi: '#94e063',
  grass: '#59bd54',
  grassDark: '#368d46',
  grassDeep: '#235c3b',
  // Wood bark
  barkHi: '#c4834b',
  bark: '#8f5630',
  barkDark: '#5e3422',
  // Flowers & sky
  skyTop: '#3e92e6',
  skyMid: '#6ec7fa',
  skyLow: '#c2f0ff',
  skyWarm: '#fff4d4',
  cloudHi: '#ffffff',
  cloudMid: '#e6f2ff',
  cloudShade: '#b4cce8',
  mtnFar: '#6ea8c9',
  mtnMid: '#4f9191',
  hillFar: '#4ea86d',
  hillMid: '#46a152',
  sun: '#fff28f',
  sunRing: '#ffd257',
  stoneHi: '#ded8ce',
  stone: '#a89f94',
  dust: '#f7efd7',
  dustShade: '#d9ccb0',
  shadow: '#1e422e',
};

function parseHex(hex) {
  if (!hex) return [0, 0, 0, 0];
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255,
  ];
}

// --- Zero-dependency PNG encoder ---
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Tiny crisp pixel canvas helper ---
function createCanvas(w, h) {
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
  const getA = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return 0;
    return data[(iy * w + ix) * 4 + 3];
  };
  const rect = (x, y, rw, rh, hex, alpha = 255) => {
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) px(x + dx, y + dy, hex, alpha);
    }
  };
  const roundRect = (x, y, rw, rh, r, hex, alpha = 255) => {
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        const cx = dx < r ? r - dx - 0.5 : dx >= rw - r ? dx - (rw - r) + 0.5 : 0;
        const cy = dy < r ? r - dy - 0.5 : dy >= rh - r ? dy - (rh - r) + 0.5 : 0;
        if (cx * cx + cy * cy <= r * r + 0.25) px(x + dx, y + dy, hex, alpha);
      }
    }
  };
  const ellipse = (cx, cy, rx, ry, hex, alpha = 255) => {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) px(x, y, hex, alpha);
      }
    }
  };
  const outline = (hex = P.ink) => {
    const snap = Buffer.from(data);
    const [r, g, b] = parseHex(hex);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (snap[idx + 3] > 20) continue;
        let hit = false;
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            if (snap[(ny * w + nx) * 4 + 3] > 140) {
              hit = true;
              break;
            }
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
  const scaleUp = (factor) => {
    const out = createCanvas(w * factor, h * factor);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sIdx = (y * w + x) * 4;
        if (data[sIdx + 3] === 0) continue;
        for (let sy = 0; sy < factor; sy++) {
          for (let sx = 0; sx < factor; sx++) {
            const dIdx = ((y * factor + sy) * out.w + (x * factor + sx)) * 4;
            out.data[dIdx] = data[sIdx];
            out.data[dIdx + 1] = data[sIdx + 1];
            out.data[dIdx + 2] = data[sIdx + 2];
            out.data[dIdx + 3] = data[sIdx + 3];
          }
        }
      }
    }
    return out;
  };
  return { w, h, data, px, getA, rect, roundRect, ellipse, outline, blit, scaleUp };
}

// Deterministic hash for natural grass & foliage texture
function hash2(x, y, seed = 17) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// ============================================================
// 1. GRASS TILES (grass0, grass1, grass2) — seamless 32×32
// ============================================================
function drawGrassBase(c, seed) {
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const h = hash2(x, y, seed);
      const b = BAYER4[y & 3][x & 3] / 16;
      // Seamless gentle wave modulation
      const wave =
        Math.sin((x / 32) * Math.PI * 2 + seed * 0.4) *
          Math.cos((y / 32) * Math.PI * 2 + seed * 0.7) *
          0.5 +
        0.5;
      let col = P.grass;
      if (wave > 0.72 && h + b * 0.35 > 0.86) col = P.grassHi;
      else if (wave < 0.28 && h - b * 0.25 < 0.2) col = P.grassDark;
      else if (h > 0.93) col = P.grassHi;
      else if (h < 0.08) col = P.grassDark;
      c.px(x, y, col);
    }
  }
}

function drawTuft(c, x, y, hi = P.grassHi, mid = P.grassSpec, dark = P.grassDark) {
  // Subtle dark base
  c.px((x + 32) % 32, (y + 1) % 32, dark);
  c.px((x + 1) % 32, (y + 1) % 32, dark);
  // Blades
  c.px((x - 1 + 32) % 32, (y + 32) % 32, hi);
  c.px((x + 32) % 32, (y + 32) % 32, hi);
  c.px((x + 32) % 32, (y - 1 + 32) % 32, mid);
  c.px((x + 1) % 32, (y + 32) % 32, hi);
  c.px((x + 2) % 32, (y - 1 + 32) % 32, hi);
}

function makeGrass0() {
  const c = createCanvas(32, 32);
  drawGrassBase(c, 11);
  // Soft minimal meadow tufts for clean tiling
  drawTuft(c, 6, 9, P.grassHi, P.grassHi, P.grassDark);
  drawTuft(c, 22, 18, P.grassHi, P.grassHi, P.grassDark);
  drawTuft(c, 14, 27, P.grassHi, P.grassSpec, P.grassDark);
  return c;
}

function makeGrass1() {
  const c = createCanvas(32, 32);
  drawGrassBase(c, 37);
  drawTuft(c, 5, 6);
  drawTuft(c, 19, 10);
  drawTuft(c, 10, 21);
  drawTuft(c, 25, 25);
  // Cute clover patch
  const drawClover = (cx, cy) => {
    c.px(cx, cy + 1, P.grassDeep);
    c.px(cx - 1, cy, P.grassHi);
    c.px(cx + 1, cy, P.grassHi);
    c.px(cx, cy - 1, P.grassSpec);
    c.px(cx, cy, P.grassDark);
  };
  drawClover(14, 14);
  drawClover(27, 7);
  drawClover(4, 27);
  return c;
}

function makeGrass2() {
  const c = createCanvas(32, 32);
  drawGrassBase(c, 73);
  drawTuft(c, 8, 12);
  drawTuft(c, 24, 20);
  drawTuft(c, 16, 26);
  // Tiny cheerful pixel wildflowers
  const drawFlower = (cx, cy, petal, center) => {
    c.px(cx, cy + 1, P.grassDeep);
    c.px(cx - 1, cy, petal);
    c.px(cx + 1, cy, petal);
    c.px(cx, cy - 1, petal);
    c.px(cx, cy + 1, P.grassDark);
    c.px(cx, cy, center);
  };
  drawFlower(7, 7, P.white, P.gold);
  drawFlower(23, 9, P.butter, P.coral);
  drawFlower(14, 19, P.white, P.goldHi);
  drawFlower(26, 26, P.skyLow, P.white);
  return c;
}

// ============================================================
// 2. TREE PROP (tree) — 48×60 classic 16-bit lush leafy tree
// ============================================================
function makeTree() {
  const c = createCanvas(48, 60);
  // Ground shadow
  c.ellipse(24, 54, 17, 4.5, P.shadow, 115);

  const art = createCanvas(48, 60);
  // Trunk + flared roots
  for (let y = 34; y <= 53; y++) {
    const t = (y - 34) / 19;
    const hw = Math.round(3.5 + t * t * 3.8);
    for (let x = 24 - hw; x <= 24 + hw; x++) {
      let col = P.bark;
      if (x <= 24 - hw + 1) col = P.barkHi;
      else if (x >= 24 + hw - 2) col = P.barkDark;
      else if (x === 23 && y % 4 < 2) col = P.barkHi;
      else if (x === 26 && y % 3 === 0) col = P.barkDark;
      art.px(x, y, col);
    }
  }
  // Fork shadow right beneath canopy
  art.rect(19, 34, 11, 3, P.barkDark);

  // Layered canopy clusters (silhouette drawn cleanly, then shaded by light direction)
  const blobs = [
    { cx: 24, cy: 20, rx: 14, ry: 12 },
    { cx: 14, cy: 27, rx: 10, ry: 9 },
    { cx: 34, cy: 27, rx: 10, ry: 9 },
    { cx: 20, cy: 13, rx: 10, ry: 8 },
    { cx: 29, cy: 14, rx: 10, ry: 8 },
    { cx: 24, cy: 30, rx: 13, ry: 7.5 },
  ];
  const mask = new Uint8Array(48 * 60);
  for (const b of blobs) {
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < 48; x++) {
        const dx = (x + 0.5 - b.cx) / b.rx;
        const dy = (y + 0.5 - b.cy) / b.ry;
        if (dx * dx + dy * dy <= 1) mask[y * 48 + x] = 1;
      }
    }
  }
  // Paint 4-tone foliage with subtle Bayer dithering + leafy scallop highlights
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 48; x++) {
      if (!mask[y * 48 + x]) continue;
      const nx = (x - 19) / 20;
      const ny = (y - 16) / 20;
      const d = nx * 0.65 + ny * 0.85;
      const bayer = BAYER4[y & 3][x & 3] / 16 - 0.5;
      const speck = hash2(x, y, 5) - 0.5;
      const v = d + bayer * 0.16 + speck * 0.12;
      let col = P.grass;
      if (v < -0.52) col = P.grassSpec;
      else if (v < -0.14) col = P.grassHi;
      else if (v < 0.34) col = P.grass;
      else if (v < 0.68) col = P.grassDark;
      else col = P.grassDeep;
      art.px(x, y, col);
    }
  }
  // Crisp sunlit leaf cluster arcs inside crown for authentic SNES texture
  const leafArcs = [
    [14, 14, P.grassSpec],
    [19, 10, P.grassSpec],
    [26, 12, P.grassHi],
    [12, 23, P.grassHi],
    [22, 20, P.grassHi],
    [31, 22, P.grassHi],
    [16, 30, P.grassDark],
    [28, 30, P.grassDeep],
  ];
  for (const [lx, ly, col] of leafArcs) {
    art.px(lx, ly, col);
    art.px(lx + 1, ly, col);
    art.px(lx + 2, ly + 1, col);
    art.px(lx - 1, ly + 1, col);
  }
  // A couple of cute tiny white/pink blossom accents
  const blossoms = [
    [17, 17, P.cream],
    [30, 18, P.blush],
    [23, 25, P.butter],
  ];
  for (const [bx, by, col] of blossoms) {
    art.px(bx, by, col);
    art.px(bx + 1, by, col);
  }
  art.outline(P.ink);
  c.blit(art, 0, 0);
  return c;
}

// ============================================================
// 3. CARDRIDGE CHARACTER (cardridge_idle, cardridge_move)
//    Drawn crisp on 32×36 pixel grid, scaled ×2 → 64×72!
// ============================================================
function drawCardridgeBody(art, ox, oy, pose) {
  const isMove = pose === 'move';
  // Cute little gold connector pin feet
  const drawBoot = (bx, by, wide = false) => {
    art.rect(bx, by, wide ? 5 : 4, 4, P.gold);
    art.rect(bx, by, wide ? 5 : 4, 1, P.goldHi);
    art.rect(bx, by + 3, wide ? 5 : 4, 1, P.goldDark);
    art.px(bx + 1, by + 1, P.cream);
    art.px(bx + (wide ? 3 : 2), by + 2, P.goldShade);
  };
  if (isMove) {
    // Energetic stride: back foot pushing off, front foot kicking up
    drawBoot(ox + 6, oy + 26, false);
    drawBoot(ox + 18, oy + 24, true);
  } else {
    drawBoot(ox + 9, oy + 27, false);
    drawBoot(ox + 17, oy + 27, false);
  }

  // Cute gloved arms behind/at sides
  const drawHand = (hx, hy) => {
    art.roundRect(hx, hy, 4, 4, 1.3, P.white);
    art.px(hx + 2, hy + 3, P.cloudShade);
    art.px(hx + 3, hy + 3, P.cloudShade);
  };
  if (isMove) {
    // Swinging back arm + raised front cheering arm!
    art.rect(ox + 3, oy + 18, 3, 2, P.cartDark);
    drawHand(ox + 1, oy + 17);
    art.rect(ox + 25, oy + 11, 3, 3, P.cart);
    drawHand(ox + 26, oy + 8);
  } else {
    // Friendly slightly raised wave/idle arms
    art.rect(ox + 4, oy + 19, 3, 2, P.cartDark);
    drawHand(ox + 2, oy + 19);
    art.rect(ox + 24, oy + 19, 3, 2, P.cart);
    drawHand(ox + 25, oy + 19);
  }

  // Plastic retro game cartridge shell body (18×21)
  const bx = ox + 7;
  const by = oy + (isMove ? 4 : 6);
  const bw = 18;
  const bh = 21;

  // Main shell base with subtle shading
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      // Chamfer top corners
      if ((x === 0 || x === bw - 1) && y === 0) continue;
      // Classic cartridge side grip notches near top
      if (x === 0 && (y === 3 || y === 5)) continue;
      if (x === bw - 1 && (y === 3 || y === 5)) continue;
      let col = P.cart;
      if (y === 0) col = P.cartHi;
      else if (y === 1 || x === 0) col = P.cartLight;
      else if (x === bw - 1 || y === bh - 1) col = P.cartDark;
      else if (x === bw - 2 && y > 3) col = P.cartDark;
      else if (y === bh - 2) col = P.cartDark;
      else if (y >= 2 && y <= 5 && x >= 3 && x <= bw - 4 && y % 2 === 1) {
        // Horizontal grip ridges across the top header
        col = P.cartLight;
      } else if (y >= 2 && y <= 5 && x >= 3 && x <= bw - 4 && y % 2 === 0) {
        col = P.cartDark;
      }
      art.px(bx + x, by + y, col);
    }
  }
  // Top tiny center arrow triangle emboss
  art.px(bx + 8, by + 2, P.cartHi);
  art.px(bx + 9, by + 2, P.cartHi);

  // Recessed cream/butter sticker label (with colorful retro stripe!)
  const lx = bx + 2;
  const ly = by + 7;
  const lw = 14;
  const lh = 11;
  art.rect(lx, ly - 1, lw, 1, P.cartDeep);
  art.rect(lx - 1, ly, 1, lh, P.cartDeep);
  art.rect(lx, ly, lw, lh, P.cream);
  // Subtle cream lower shading
  art.rect(lx, ly + lh - 2, lw, 2, P.butter);
  // Glossy retro rainbow accent stripes at bottom of sticker label
  art.rect(lx + 1, ly + lh - 2, 4, 1, P.coral);
  art.rect(lx + 5, ly + lh - 2, 4, 1, P.gold);
  art.rect(lx + 9, ly + lh - 2, 4, 1, P.mint);
  // Label corner tiny shine
  art.px(lx + 1, ly + 1, P.white);
  art.px(lx + 2, ly + 1, P.white);

  // Expressive kawaii face centered on the cream sticker label!
  const fx = lx + 3;
  const fy = ly + 3;
  if (isMove) {
    // Happy joyful eyes (^ ^ sparkling arcs!)
    art.px(fx, fy + 1, P.ink);
    art.px(fx + 1, fy, P.ink);
    art.px(fx + 2, fy + 1, P.ink);
    art.px(fx + 5, fy + 1, P.ink);
    art.px(fx + 6, fy, P.ink);
    art.px(fx + 7, fy + 1, P.ink);
    // Rosy cheeks
    art.px(fx - 1, fy + 3, P.blush);
    art.px(fx, fy + 3, P.blush);
    art.px(fx + 7, fy + 3, P.blush);
    art.px(fx + 8, fy + 3, P.blush);
    // Wide cheerful open grin!
    art.rect(fx + 2, fy + 3, 4, 1, P.ink);
    art.rect(fx + 3, fy + 4, 2, 1, P.coralDark);
    art.px(fx + 2, fy + 4, P.ink);
    art.px(fx + 5, fy + 4, P.ink);
  } else {
    // Big sparkling kawaii eyes
    art.rect(fx, fy, 2, 3, P.ink);
    art.px(fx, fy, P.white);
    art.rect(fx + 6, fy, 2, 3, P.ink);
    art.px(fx + 6, fy, P.white);
    // Rosy coral cheeks
    art.px(fx - 1, fy + 3, P.blush);
    art.px(fx + 8, fy + 3, P.blush);
    // Sweet smiling mouth cleanly below eyes
    art.px(fx + 2, fy + 3, P.ink);
    art.px(fx + 3, fy + 4, P.ink);
    art.px(fx + 4, fy + 4, P.ink);
    art.px(fx + 5, fy + 3, P.ink);
  }

  // Crisp gold connector contact pins along bottom edge of cartridge
  for (let i = 0; i < 6; i++) {
    const pxX = bx + 3 + i * 2;
    art.px(pxX, by + bh - 1, P.goldHi);
    art.px(pxX + 1, by + bh - 1, P.cartDeep);
  }

  // Top-right plastic specular sheen
  art.px(bx + 2, by + 1, P.white);
  art.px(bx + 3, by + 1, P.cartHi);
}

function makeCardridgeIdle() {
  const small = createCanvas(32, 36);
  drawCardridgeBody(small, 0, 2, 'idle');
  small.outline(P.ink);
  return small.scaleUp(2); // 64×72
}

function makeCardridgeMove() {
  const small = createCanvas(32, 36);
  drawCardridgeBody(small, 0, 0, 'move');
  small.outline(P.ink);
  // Crisp floating dust puffs drawn after outline so they stay separate from the boot
  const dust = createCanvas(32, 36);
  dust.ellipse(2.5, 31.5, 1.8, 1.2, P.dust);
  dust.px(2, 31, P.white);
  dust.ellipse(5, 33.5, 1.3, 0.9, P.dustShade);
  dust.outline(P.cartDeep);
  small.blit(dust, 0, 0);
  return small.scaleUp(2); // 64×72
}

// ============================================================
// 4. CARDRIDGE PORTRAIT (cardridge_portrait) — 64×64
// ============================================================
function makeCardridgePortrait() {
  const c = createCanvas(64, 64);
  // Warm sky gradient with subtle Bayer dithering
  for (let y = 0; y < 64; y++) {
    const t = y / 63;
    const b = (BAYER4[y & 3][0] / 16 - 0.5) * 0.08;
    for (let x = 0; x < 64; x++) {
      const bx = (BAYER4[y & 3][x & 3] / 16 - 0.5) * 0.08;
      const v = t + bx;
      let col = P.skyTop;
      if (v > 0.72) col = P.skyWarm;
      else if (v > 0.45) col = P.skyLow;
      else if (v > 0.2) col = P.skyMid;
      c.px(x, y, col);
    }
    void b;
  }
  // Soft sunlit puffy cloud behind character
  c.ellipse(16, 20, 12, 6, P.cloudMid);
  c.ellipse(22, 16, 9, 6, P.cloudHi);
  c.ellipse(50, 24, 10, 5, P.cloudHi);
  // Rolling lush meadow hills at bottom
  for (let y = 40; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const h1 = 44 + Math.sin(x * 0.085) * 4;
      const h2 = 50 + Math.cos(x * 0.1 + 0.8) * 3;
      if (y >= h2) c.px(x, y, P.grass);
      else if (y >= h1) c.px(x, y, P.grassHi);
    }
  }
  // Little sparkle stars in upper corners
  const drawSparkle = (sx, sy, col) => {
    c.px(sx, sy, P.white);
    c.px(sx - 1, sy, col);
    c.px(sx + 1, sy, col);
    c.px(sx, sy - 1, col);
    c.px(sx, sy + 1, col);
  };
  drawSparkle(11, 10, P.goldHi);
  drawSparkle(53, 12, P.butter);

  // Close-up large crisp Cardridge bust (drawn on 32×32, scaled ×2!)
  const bust = createCanvas(32, 32);
  // Side body shell
  for (let y = 5; y <= 31; y++) {
    for (let x = 5; x <= 26; x++) {
      if ((x === 5 || x === 26) && y === 5) continue;
      if ((x === 5 || x === 26) && (y === 8 || y === 11)) continue;
      let col = P.cart;
      if (y === 5) col = P.cartHi;
      else if (y === 6 || x === 5) col = P.cartLight;
      else if (x === 26 || x === 25) col = P.cartDark;
      else if (y >= 7 && y <= 10 && x >= 8 && x <= 23) {
        col = y % 2 === 0 ? P.cartDark : P.cartLight;
      }
      bust.px(x, y, col);
    }
  }
  // Gold connector hint along bottom
  for (let i = 0; i < 6; i++) {
    bust.rect(8 + i * 3, 29, 2, 3, i % 2 === 0 ? P.goldHi : P.gold);
    bust.px(8 + i * 3, 31, P.goldDark);
  }
  // Cream sticker label
  bust.rect(8, 12, 16, 15, P.cartDeep);
  bust.rect(8, 13, 16, 13, P.cream);
  bust.rect(8, 24, 16, 2, P.butter);
  // Colorful retro stripes at base of sticker
  bust.rect(9, 24, 5, 1, P.coral);
  bust.rect(14, 24, 4, 1, P.gold);
  bust.rect(18, 24, 5, 1, P.mint);
  // Shiny corner gloss
  bust.px(9, 14, P.white);
  bust.px(10, 14, P.white);
  bust.px(9, 15, P.white);

  // Expressive anime eyes with double sparkle!
  bust.rect(11, 16, 3, 4, P.ink);
  bust.px(11, 16, P.white);
  bust.px(13, 18, P.skyMid);
  bust.rect(18, 16, 3, 4, P.ink);
  bust.px(18, 16, P.white);
  bust.px(20, 18, P.skyMid);
  // Rosy cheeks
  bust.rect(9, 20, 2, 2, P.blush);
  bust.rect(21, 20, 2, 2, P.blush);
  // Happy smiling mouth
  bust.px(14, 20, P.ink);
  bust.px(17, 20, P.ink);
  bust.rect(14, 21, 4, 1, P.ink);
  bust.rect(15, 22, 2, 1, P.coralDark);
  bust.outline(P.ink);
  c.blit(bust.scaleUp(2), 0, 0);

  // Crisp classic RPG portrait frame border (dark ink outer + gold inner)
  for (let i = 0; i < 64; i++) {
    c.px(i, 0, P.ink);
    c.px(i, 1, P.ink);
    c.px(i, 62, P.ink);
    c.px(i, 63, P.ink);
    c.px(0, i, P.ink);
    c.px(1, i, P.ink);
    c.px(62, i, P.ink);
    c.px(63, i, P.ink);
  }
  for (let i = 2; i < 62; i++) {
    c.px(i, 2, P.gold);
    c.px(i, 61, P.goldDark);
    c.px(2, i, P.gold);
    c.px(61, i, P.goldDark);
  }
  c.px(2, 2, P.cream);
  c.px(61, 2, P.cream);
  c.px(2, 61, P.goldShade);
  c.px(61, 61, P.goldShade);
  return c;
}

// ============================================================
// 5. EMPTY STARTER THUMBNAIL (empty-thumb) — 256×144 (16:9)
//    Vibrant 16-bit parallax meadow scene featuring Cardridge & tree!
// ============================================================
function makeEmptyThumb(treeSprite, cardridgeIdleSprite) {
  const W = 256;
  const H = 144;
  const c = createCanvas(W, H);

  // Sky gradient with crisp 16-bit dithering
  for (let y = 0; y < 96; y++) {
    const t = y / 95;
    for (let x = 0; x < W; x++) {
      const d = (BAYER4[y & 3][x & 3] / 16 - 0.5) * 0.09;
      const v = t + d;
      let col = P.skyTop;
      if (v > 0.78) col = P.skyWarm;
      else if (v > 0.52) col = P.skyLow;
      else if (v > 0.24) col = P.skyMid;
      c.px(x, y, col);
    }
  }

  // Cheerful sun disk in upper right
  c.ellipse(208, 30, 17, 17, P.sunRing, 180);
  c.ellipse(208, 30, 12, 12, P.sun);
  c.ellipse(205, 27, 6, 6, P.white, 170);

  // Parallax fluffy clouds
  const drawCloud = (cx, cy, sc) => {
    c.ellipse(cx, cy + 2 * sc, 18 * sc, 5 * sc, P.cloudShade);
    c.ellipse(cx, cy, 17 * sc, 6 * sc, P.cloudMid);
    c.ellipse(cx - 7 * sc, cy - 2 * sc, 9 * sc, 5.5 * sc, P.cloudHi);
    c.ellipse(cx + 3 * sc, cy - 4 * sc, 11 * sc, 7 * sc, P.cloudHi);
    c.ellipse(cx + 12 * sc, cy - 1 * sc, 7 * sc, 4.5 * sc, P.cloudHi);
  };
  drawCloud(56, 26, 1.05);
  drawCloud(146, 22, 0.85);
  drawCloud(226, 56, 0.75);

  // Distant mountain range silhouette
  for (let x = 0; x < W; x++) {
    const mY =
      74 -
      Math.abs(Math.sin((x + 18) * 0.022)) * 22 -
      Math.abs(Math.sin(x * 0.048)) * 8;
    for (let y = Math.floor(mY); y < 100; y++) {
      c.px(x, y, y < mY + 2 ? P.cloudMid : P.mtnFar);
    }
  }

  // Mid-ground rolling emerald hills
  for (let x = 0; x < W; x++) {
    const hY = 82 + Math.sin(x * 0.028 + 0.5) * 9 + Math.cos(x * 0.05) * 3;
    for (let y = Math.floor(hY); y < 110; y++) {
      c.px(x, y, y < hY + 2 ? P.grassHi : P.hillFar);
    }
  }

  // Sunlit foreground rolling meadow
  for (let x = 0; x < W; x++) {
    const gY = 96 + Math.sin(x * 0.02 + 2.2) * 5;
    for (let y = Math.floor(gY); y < H; y++) {
      const h = hash2(x, y, 91);
      let col = y < gY + 2 ? P.grassSpec : y < 114 ? P.grassHi : y < 130 ? P.grass : P.grassDark;
      if (y > gY + 4 && h > 0.94) col = P.grassHi;
      else if (y > gY + 4 && h < 0.05) col = P.grassDark;
      c.px(x, y, col);
    }
  }

  // Tiny scattered meadow flowers & pebbles in foreground
  const flowerCoords = [
    [24, 128, P.white, P.gold],
    [74, 118, P.butter, P.coral],
    [96, 134, P.white, P.goldHi],
    [166, 126, P.skyLow, P.white],
    [232, 130, P.white, P.gold],
    [186, 116, P.butter, P.goldDark],
  ];
  for (const [fx, fy, petal, mid] of flowerCoords) {
    c.px(fx - 1, fy, petal);
    c.px(fx + 1, fy, petal);
    c.px(fx, fy - 1, petal);
    c.px(fx, fy + 1, P.grassDeep);
    c.px(fx, fy, mid);
  }
  c.rect(142, 132, 4, 2, P.stone);
  c.px(143, 132, P.stoneHi);

  // Framing pixel-art trees on left and right (reusing our exact tree sprite!)
  c.blit(treeSprite, 14, 56);
  c.blit(treeSprite, 194, 52);

  // Ground shadow & happy Cardridge hero right in the spotlight!
  c.ellipse(128, 124, 24, 6, P.shadow, 120);
  c.blit(cardridgeIdleSprite, 128 - 32, 124 - 64);

  // Joyful floating pixel sparkles around Cardridge
  const sp = (sx, sy, col) => {
    c.px(sx, sy, P.white);
    c.px(sx - 1, sy, col);
    c.px(sx + 1, sy, col);
    c.px(sx, sy - 1, col);
    c.px(sx, sy + 1, col);
    c.px(sx - 2, sy, col, 140);
    c.px(sx + 2, sy, col, 140);
    c.px(sx, sy - 2, col, 140);
    c.px(sx, sy + 2, col, 140);
  };
  sp(92, 68, P.goldHi);
  sp(164, 72, P.cream);
  sp(154, 52, P.gold);

  // Crisp subtle 1px border frame
  for (let x = 0; x < W; x++) {
    c.px(x, 0, P.ink, 180);
    c.px(x, H - 1, P.ink, 210);
  }
  for (let y = 0; y < H; y++) {
    c.px(0, y, P.ink, 180);
    c.px(W - 1, y, P.ink, 180);
  }
  return c;
}

// Tiny crisp 3x5 uppercase pixel font for atlas sheet labels
const FONT_3X5 = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['011', '100', '101', '101', '011'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '010'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '101', '101', '101'],
  N: ['101', '111', '111', '101', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  Q: ['010', '101', '101', '111', '011'],
  R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '011'],
  V: ['101', '101', '101', '010', '010'],
  W: ['101', '101', '101', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '_': ['000', '000', '000', '000', '111'],
  '-': ['000', '000', '111', '000', '000'],
  ' ': ['000', '000', '000', '000', '000'],
  '.': ['000', '000', '000', '000', '010'],
};

function drawBitmapText(c, text, x, y, hex, maxW) {
  const upper = text.toUpperCase();
  const maxChars = Math.max(2, Math.floor((maxW + 1) / 4));
  const lines = [];
  if (upper.length <= maxChars) {
    lines.push(upper);
  } else {
    const splitIdx = upper.lastIndexOf('_', maxChars);
    if (splitIdx > 0) {
      lines.push(upper.slice(0, splitIdx + 1));
      const rest = upper.slice(splitIdx + 1);
      lines.push(rest.length > maxChars ? rest.slice(0, maxChars - 1) + '.' : rest);
    } else {
      lines.push(upper.slice(0, maxChars));
      const rest = upper.slice(maxChars);
      lines.push(rest.length > maxChars ? rest.slice(0, maxChars - 1) + '.' : rest);
    }
  }
  const startY = lines.length === 1 ? y + 9 : y + 2;
  lines.forEach((line, li) => {
    const ly = startY + li * 6;
    for (let i = 0; i < line.length; i++) {
      const glyph = FONT_3X5[line[i]] || FONT_3X5[' '];
      const gx = x + i * 4;
      for (let r = 0; r < 5; r++) {
        for (let col = 0; col < 3; col++) {
          if (glyph[r][col] === '1') c.px(gx + col, ly + r, hex);
        }
      }
    }
  });
}

function drawRectOutline(c, x, y, w, h, hex, alpha = 255) {
  for (let i = 0; i < w; i++) {
    c.px(x + i, y, hex, alpha);
    c.px(x + i, y + h - 1, hex, alpha);
  }
  for (let j = 0; j < h; j++) {
    c.px(x, y + j, hex, alpha);
    c.px(x + w - 1, y + j, hex, alpha);
  }
}

// ============================================================
// BUILD & PACK THE 8 SPRITES ONTO EXACT EDITOR ATLAS FIXED GRID
// Matches src/game/atlas.ts getGridSlotMetrics / computeSpritePositionInSlot
// ============================================================
const grass0 = makeGrass0();
const grass1 = makeGrass1();
const grass2 = makeGrass2();
const tree = makeTree();
const cardridgeIdle = makeCardridgeIdle();
const cardridgeMove = makeCardridgeMove();
const cardridgePortrait = makeCardridgePortrait();
const emptyThumb = makeEmptyThumb(tree, cardridgeIdle);

const GRID = {
  cols: 8,
  cellW: 32,
  cellH: 32,
  spacingX: 14,
  spacingY: 12,
  padX: 12,
  padY: 12,
  labelHeight: 16,
  showLabels: true,
};

const EFF_LABEL = GRID.showLabels ? GRID.labelHeight : 0;
const STEP_X = GRID.cellW + GRID.spacingX; // 46
const STEP_Y = GRID.cellH + EFF_LABEL + GRID.spacingY; // 60

const spritesDef = [
  { key: 'cardridge_portrait', category: 'portraits', canvas: cardridgePortrait, col: 0, row: 0, spanCols: 2, spanRows: 2 },
  { key: 'cardridge_idle', category: 'heroes', canvas: cardridgeIdle, col: 2, row: 0, spanCols: 2, spanRows: 2 },
  { key: 'cardridge_move', category: 'heroes', canvas: cardridgeMove, col: 4, row: 0, spanCols: 2, spanRows: 2 },
  { key: 'tree', category: 'props', canvas: tree, col: 6, row: 0, spanCols: 2, spanRows: 2 },
  { key: 'grass0', category: 'tiles', canvas: grass0, col: 0, row: 2, spanCols: 1, spanRows: 1 },
  { key: 'grass1', category: 'tiles', canvas: grass1, col: 1, row: 2, spanCols: 1, spanRows: 1 },
  { key: 'grass2', category: 'tiles', canvas: grass2, col: 2, row: 2, spanCols: 1, spanRows: 1 },
  { key: 'empty-thumb', category: 'ui', canvas: emptyThumb, col: 0, row: 3, spanCols: 6, spanRows: 3 },
];

const TOTAL_ROWS = Math.max(...spritesDef.map((s) => s.row + s.spanRows)); // 6
const SHEET_W = GRID.padX * 2 + GRID.cols * GRID.cellW + (GRID.cols - 1) * GRID.spacingX; // 378
const SHEET_H = GRID.padY * 2 + TOTAL_ROWS * (GRID.cellH + EFF_LABEL) + (TOTAL_ROWS - 1) * GRID.spacingY; // 372
const sheet = createCanvas(SHEET_W, SHEET_H);

// Track occupied grid cells so empty cells render subtle dashed/light guides matching moba-sprite-collection.png
const occupied = Array.from({ length: TOTAL_ROWS }, () => Array(GRID.cols).fill(false));
for (const s of spritesDef) {
  for (let r = s.row; r < s.row + s.spanRows; r++) {
    for (let c = s.col; c < s.col + s.spanCols; c++) occupied[r][c] = true;
  }
}
for (let r = 0; r < TOTAL_ROWS; r++) {
  for (let c = 0; c < GRID.cols; c++) {
    if (occupied[r][c]) continue;
    const cx = GRID.padX + c * STEP_X;
    const cy = GRID.padY + r * STEP_Y + EFF_LABEL;
    drawRectOutline(sheet, cx, cy, GRID.cellW, GRID.cellH, '#ebe4d8', 255);
  }
}

const atlasSprites = spritesDef.map((s) => {
  const slotX = GRID.padX + s.col * STEP_X;
  const slotY = GRID.padY + s.row * STEP_Y;
  const slotW = s.spanCols * GRID.cellW + Math.max(0, s.spanCols - 1) * GRID.spacingX;
  const slotH = s.spanRows * (GRID.cellH + EFF_LABEL) + Math.max(0, s.spanRows - 1) * GRID.spacingY;
  const contentY = slotY + EFF_LABEL;
  const contentH = Math.max(1, slotH - EFF_LABEL);
  const x = slotX + Math.max(0, Math.floor((slotW - s.canvas.w) / 2));
  const y = contentY + Math.max(0, Math.floor((contentH - s.canvas.h) / 2));

  // Draw crisp slot border & uppercase pixel label matching Editor Atlas style
  drawRectOutline(sheet, slotX, contentY, slotW, contentH, '#dfd5c3', 255);
  drawBitmapText(sheet, s.key, slotX, slotY, '#7d7264', slotW);
  sheet.blit(s.canvas, x, y);

  return {
    key: s.key,
    category: s.category,
    x,
    y,
    w: s.canvas.w,
    h: s.canvas.h,
    col: s.col,
    row: s.row,
    spanCols: s.spanCols,
    spanRows: s.spanRows,
  };
});

const atlasLayout = {
  version: 2,
  sheetWidth: SHEET_W,
  sheetHeight: SHEET_H,
  grid: GRID,
  autotileSets: [],
  sprites: atlasSprites,
};

const pngBuf = encodePng(SHEET_W, SHEET_H, sheet.data);
fs.writeFileSync(OUT_PNG, pngBuf);
fs.writeFileSync(OUT_JSON, JSON.stringify(atlasLayout, null, 2) + '\n');
const atlasImageDataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;

// ============================================================
// BUILD EMPTY STARTER ui_screens.js & scriptsZip
// ============================================================
const uiFlow = {
  screens: [
    {
      id: 'in_game',
      label: 'In-Game HUD',
      category: 'hud',
      componentName: 'GameHud.tsx',
      phase: 'PLAYING',
      visible: true,
      x: 90,
      y: 260,
      width: 196,
      height: 86,
      signals: ['pause_pressed', 'options_pressed', 'match_ended'],
      methods: ['start_match', 'resume_match', 'restore_match', 'restart_match'],
      params: {
        hudSyncIntervalMs: 80,
        minimapInteractive: true,
        autoPauseOnBlur: true,
        hudLayout: 'minimal',
        minimalHud: true,
        hideMinimap: false,
        hideBottomHud: true,
        modeTitle: 'Empty Starter',
      },
      elements: [],
    },
    {
      id: 'pause_modal',
      label: 'Pause Menu',
      category: 'modal',
      componentName: 'GameHud.tsx',
      phase: 'PAUSED',
      visible: true,
      x: 340,
      y: 260,
      width: 196,
      height: 86,
      signals: ['resume_pressed', 'restart_pressed', 'options_pressed', 'main_menu_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: { gamepadScope: 'modal', closeOnEsc: true, pausesSimulation: true },
      elements: [],
    },
    {
      id: 'game_over_modal',
      label: 'Game Over Modal',
      category: 'modal',
      componentName: 'GameHud.tsx',
      phase: 'GAME_OVER',
      visible: true,
      x: 590,
      y: 260,
      width: 196,
      height: 86,
      signals: ['play_again_pressed', 'main_menu_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: { gamepadScope: 'modal', closeOnEsc: false },
      elements: [],
    },
    {
      id: 'options_modal',
      label: 'Options Modal',
      category: 'modal',
      componentName: 'OptionsModal.tsx',
      phase: 'OVERLAY',
      visible: true,
      x: 340,
      y: 410,
      width: 196,
      height: 86,
      signals: ['close_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: { gamepadScope: 'options', closeOnEsc: true, defaultTab: 'graphics' },
      elements: [],
    },
  ],
  connections: [
    { id: 'conn-choosegame-ingame', sourceId: 'choose_map', signal: 'map_load', targetId: 'in_game', method: 'start_match', enabled: true },
    { id: 'conn-ingame-pause', sourceId: 'in_game', signal: 'pause_pressed', targetId: 'pause_modal', method: 'open_modal', enabled: true },
    { id: 'conn-ingame-options', sourceId: 'in_game', signal: 'options_pressed', targetId: 'options_modal', method: 'open_modal', enabled: true },
    { id: 'conn-ingame-gameover', sourceId: 'in_game', signal: 'match_ended', targetId: 'game_over_modal', method: 'open_modal', enabled: true },
    { id: 'conn-pause-resume', sourceId: 'pause_modal', signal: 'resume_pressed', targetId: 'in_game', method: 'resume_match', enabled: true },
    { id: 'conn-pause-restart', sourceId: 'pause_modal', signal: 'restart_pressed', targetId: 'in_game', method: 'restart_match', enabled: true },
    { id: 'conn-pause-options', sourceId: 'pause_modal', signal: 'options_pressed', targetId: 'options_modal', method: 'open_modal', enabled: true },
    { id: 'conn-pause-menu', sourceId: 'pause_modal', signal: 'main_menu_pressed', targetId: 'start_menu', method: 'return_to_menu', enabled: true },
    { id: 'conn-gameover-again', sourceId: 'game_over_modal', signal: 'play_again_pressed', targetId: 'in_game', method: 'restart_match', enabled: true },
    { id: 'conn-gameover-menu', sourceId: 'game_over_modal', signal: 'main_menu_pressed', targetId: 'start_menu', method: 'return_to_menu', enabled: true },
  ],
};

const uiScreensJs = `// Game Gameplay UI Screens & Signal Handlers (ui_screens.js)
// Minimal Empty Starter template (Cardridge spawns directly on grassy meadow).

// @2dmoba-map-ui-flow:start
export const MAP_UI_FLOW = ${JSON.stringify(uiFlow, null, 2)};
// @2dmoba-map-ui-flow:end

export function getMapUiScreens() {
  return MAP_UI_FLOW.screens;
}

export function getMapUiConnections() {
  return MAP_UI_FLOW.connections;
}

export function findMapUiScreen(screenId) {
  return MAP_UI_FLOW.screens.find((screen) => screen.id === screenId) ?? null;
}

export function onMapUiSignal(api, sourceId, signal) {
  if (!sourceId || !signal) return;
  if (signal === "back_to_editor_pressed") {
    api?.log?.("Returning to Editor from " + sourceId);
  }
}

export function onMapStart(api) {
  if (api && api.state) {
    api.state.__hud = {
      minimalHud: true,
      hideBottomHud: true,
      modeTitle: api.map && api.map.name ? api.map.name : "Empty Starter",
    };
  }
}
`;

// Preserve existing controlBindings if present
let existingControlBindings = undefined;
if (fs.existsSync(OUT_MAP)) {
  try {
    const prev = JSON.parse(fs.readFileSync(OUT_MAP, 'utf8'));
    if (prev && prev.controlBindings) existingControlBindings = prev.controlBindings;
  } catch {
    // ignore
  }
}

const zip = new JSZip();
zip.file('ui_screens.js', uiScreensJs);
const zipB64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
const scriptsZip = `data:application/zip;base64,${zipB64}`;

// ============================================================
// BUILD EMPTY STARTER GAME JSON
// ============================================================
const TILES_X = 32;
const TILES_Y = 22;
const CELL_SIZE = 48;
const WORLD_W = TILES_X * CELL_SIZE; // 1536
const WORLD_H = TILES_Y * CELL_SIZE; // 1056
const CENTER_X = Math.round(WORLD_W / 2); // 768
const CENTER_Y = Math.round(WORLD_H / 2); // 528

const emptyStarterGame = {
  id: 'empty-grass',
  name: 'Empty Starter',
  description: 'A clean, editor-friendly grassy starter featuring Cardridge, three grass tiles, and a tree.',
  version: 1,
  closedRegions: false,
  closedRegionsCheck: false,
  world: {
    cellSize: CELL_SIZE,
    tilesX: TILES_X,
    tilesY: TILES_Y,
  },
  pathfinding: {
    cellSize: CELL_SIZE,
    laneBoundaryDistance: 2000,
    heroClearance: 20,
    enforceLaneBoundary: false,
  },
  settings: {
    gameSpeedMultiplier: 1.0,
    initialMatchTime: 0,
    initialWaveTimer: 0,
    initialHeroGold: 0,
    passiveGoldAmount: 0,
    passiveGoldInterval: 1,
    recallDuration: 3,
    goldMineCaptureTime: 3,
    goldMineCooldown: 30,
    goldMineBonusGold: 0,
    goldMineBonusXp: 0,
    cameraMode: 'follow',
    allowMouseMove: true,
    allowWasdMove: true,
    gravityEnabled: false,
    gravityStrength: 980,
    jumpImpulse: 420,
    fogOfWar: false,
  },
  terrain: Array.from({ length: TILES_Y }, () => 'g'.repeat(TILES_X)),
  lane: {
    start: { x: 200, y: WORLD_H - 200 },
    end: { x: WORLD_W - 200, y: 200 },
    halfWidth: 120,
  },
  buildings: {
    fountains: {
      blue: { x: CENTER_X, y: CENTER_Y, radius: 120, pathfindingRadius: 40, healingMultiplier: 2, deleted: true },
      red: { x: CENTER_X, y: CENTER_Y, radius: 120, pathfindingRadius: 40, healingMultiplier: 2, deleted: true },
    },
    forges: {
      blue: { x: CENTER_X, y: CENTER_Y, radius: 32, deleted: true },
      red: { x: CENTER_X, y: CENTER_Y, radius: 32, deleted: true },
    },
    towers: {
      blue: { x: CENTER_X, y: CENTER_Y, radius: 32, deleted: true },
      red: { x: CENTER_X, y: CENTER_Y, radius: 32, deleted: true },
    },
    landmarks: [],
  },
  camps: [],
  propDrawSizes: {
    tree: { width: 64, height: 80 },
  },
  goldMine: {
    captureRadius: 120,
    ringRadius: 96,
  },
  terrainLegend: [
    {
      character: 'g',
      id: 'grass0',
      pattern: 'random',
      variants: ['grass1', 'grass2'],
      blocksPathfinding: false,
    },
  ],
  props: Array.from({ length: TILES_Y }, () => '.'.repeat(TILES_X)),
  propsLegend: [
    {
      character: 'T',
      id: 'tree',
      radius: 22,
      blocksPathfinding: true,
    },
  ],
  debris: Array.from({ length: TILES_Y }, () => '.'.repeat(TILES_X)),
  debrisLegend: [],
  editorLayers: {
    tiles: {
      procedural: true,
      sprites: ['grass0', 'grass1', 'grass2'],
      pattern: 'random',
      grass: {
        procedural: true,
        sprites: ['grass0', 'grass1', 'grass2'],
        pattern: 'random',
      },
      lane: {
        procedural: false,
        sprites: [],
        pattern: 'chess',
      },
      customLayers: [],
      laneDeleted: true,
    },
    path: {
      width: 120,
      procedural: false,
      sprites: [],
      pattern: 'chess',
    },
    objects: {
      procedural: false,
      spreadCount: 0,
      unitTypes: [],
      pattern: 'random',
    },
  },
  proceduralObjects: [],
  playerConfigs: {
    cardridge: {
      id: 'cardridge',
      name: 'Cardridge',
      role: 'Starter Character',
      rangeType: 'Melee',
      attackRange: 64,
      baseHp: 500,
      baseMana: 200,
      manaPerLevel: 20,
      baseAd: 40,
      adPerLevel: 4,
      attackSpeed: 1.0,
      moveSpeed: 235,
      turnRate: 12,
      armor: 10,
      sightRange: 520,
      passiveName: 'Fresh Slot',
      passiveDescription: 'Ready for any adventure you build in the Editor.',
      portrait: 'cardridge_portrait',
      abilities: {
        Q: { key: 'Q', name: 'Action 1', cooldown: 4, manaCost: 0, range: 120, description: 'Starter slot 1.', icon: '' },
        W: { key: 'W', name: 'Action 2', cooldown: 6, manaCost: 0, range: 120, description: 'Starter slot 2.', icon: '' },
        E: { key: 'E', name: 'Action 3', cooldown: 8, manaCost: 0, range: 120, description: 'Starter slot 3.', icon: '' },
        R: { key: 'R', name: 'Action 4', cooldown: 12, manaCost: 0, range: 120, description: 'Starter slot 4.', icon: '' },
      },
      startingLevel: 1,
      maxItems: 4,
      respawnTimeScale: 1,
    },
  },
  frameAnimations: {
    activeAnimationId: 'anim_cardridge_idle',
    animations: [
      {
        id: 'anim_cardridge_idle',
        name: 'Idle',
        unitId: 'cardridge_idle',
        duration: 0.9,
        loopMode: 'linear',
        autoplay: true,
        fps: 20,
        step: 0.05,
        tracks: [
          {
            id: 'tr_idle_sprite',
            name: 'Body:sprite',
            property: 'sprite',
            updateMode: 'discrete',
            enabled: true,
            muted: false,
            keyframes: [
              { id: 'kf_idle_sp0', time: 0, value: 'cardridge_idle', transition: 1 },
            ],
          },
          {
            id: 'tr_idle_sy',
            name: 'Transform:scale_y',
            property: 'scaleY',
            updateMode: 'continuous',
            enabled: true,
            muted: false,
            keyframes: [
              { id: 'kf_idle_sy0', time: 0, value: 1.0, transition: 1 },
              { id: 'kf_idle_sy1', time: 0.45, value: 0.95, transition: 1 },
              { id: 'kf_idle_sy2', time: 0.9, value: 1.0, transition: 1 },
            ],
          },
          {
            id: 'tr_idle_oy',
            name: 'Transform:offset_y',
            property: 'offsetY',
            updateMode: 'continuous',
            enabled: true,
            muted: false,
            keyframes: [
              { id: 'kf_idle_oy0', time: 0, value: 0, transition: 1 },
              { id: 'kf_idle_oy1', time: 0.45, value: 1.5, transition: 1 },
              { id: 'kf_idle_oy2', time: 0.9, value: 0, transition: 1 },
            ],
          },
        ],
      },
      {
        id: 'anim_cardridge_move',
        name: 'Move',
        unitId: 'cardridge_move',
        duration: 0.44,
        loopMode: 'linear',
        autoplay: true,
        fps: 25,
        step: 0.04,
        tracks: [
          {
            id: 'tr_move_sprite',
            name: 'Body:sprite',
            property: 'sprite',
            updateMode: 'discrete',
            enabled: true,
            muted: false,
            keyframes: [
              { id: 'kf_move_sp0', time: 0, value: 'cardridge_move', transition: 1 },
              { id: 'kf_move_sp1', time: 0.22, value: 'cardridge_idle', transition: 1 },
            ],
          },
          {
            id: 'tr_move_oy',
            name: 'Transform:offset_y',
            property: 'offsetY',
            updateMode: 'continuous',
            enabled: true,
            muted: false,
            keyframes: [
              { id: 'kf_move_oy0', time: 0, value: -4, transition: 1 },
              { id: 'kf_move_oy1', time: 0.22, value: 0, transition: 1 },
              { id: 'kf_move_oy2', time: 0.44, value: -4, transition: 1 },
            ],
          },
          {
            id: 'tr_move_rot',
            name: 'Transform:rotation',
            property: 'rotation',
            updateMode: 'continuous',
            enabled: true,
            muted: false,
            keyframes: [
              { id: 'kf_move_r0', time: 0, value: 5, transition: 1 },
              { id: 'kf_move_r1', time: 0.22, value: -4, transition: 1 },
              { id: 'kf_move_r2', time: 0.44, value: 5, transition: 1 },
            ],
          },
        ],
      },
    ],
  },
  actions: [
    {
      id: 'rule_spawn_cardridge',
      name: 'Spawn Cardridge',
      enabled: true,
      triggers: [{ id: 'trig_start', type: 'map_start' }],
      conditions: [{ id: 'cond_always', type: 'always' }],
      actions: [
        {
          id: 'act_spawn_cardridge',
          type: 'spawn_hero',
          team: 'blue',
          spawnMode: 'coords',
          x: CENTER_X,
          y: CENTER_Y,
        },
      ],
    },
  ],
  paths: [],
  uiFlow,
  colorPalette: [
    '#3498d8',
    '#59d2f2',
    '#f5be3b',
    '#ff6e7a',
    '#6fe3c1',
    '#59bd54',
    '#94e063',
    '#8f5630',
    '#fff5dc',
    '#241c2c',
    '#ffffff',
    '#000000',
  ],
  atlasLayout,
  atlasImageDataUrl,
  customSprites: {},
  thumbSprite: 'empty-thumb',
  scriptsZip,
  ...(existingControlBindings ? { controlBindings: existingControlBindings } : {}),
};

fs.writeFileSync(OUT_MAP, JSON.stringify(emptyStarterGame));
console.log(
  `Generated Empty Starter:\n  PNG: ${OUT_PNG} (${pngBuf.length} bytes, ${SHEET_W}x${SHEET_H})\n  Atlas JSON: ${OUT_JSON} (${atlasSprites.length} sprites)\n  Game JSON: ${OUT_MAP} (${fs.statSync(OUT_MAP).size} bytes)`
);
