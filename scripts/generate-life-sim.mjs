// Generates classic 16-bit SNES/Genesis pixel-art sprite collection + atlas + games/life-sim/life-sim.json
// Zero external image dependencies (pure Node RGBA + zlib PNG encoder + JSZip for scriptsZip).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import JSZip from 'jszip';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'games', 'life-sim');
fs.mkdirSync(OUT_DIR, { recursive: true });
const OUT_PNG = path.join(OUT_DIR, 'life-sprite-collection.png');
const OUT_JSON = path.join(OUT_DIR, 'life-sprite-collection.json');
const OUT_MAP = path.join(OUT_DIR, 'life-sim.json');
const SCRIPTS_DIR = path.join(ROOT, 'scripts', 'game-generation', 'games', 'life-sim');

// --- Palette: Curated 16-bit SNES/Genesis sunlit cozy colors ---
const INK = '#2a1f36';
const P = {
  ink: INK,
  white: '#fffdf7',
  cream: '#fff5e1',
  butter: '#ffe8a8',
  sand: '#f1d3a2',
  peach: '#ffc49b',
  skinLight: '#ffe0c4',
  skinWarm: '#f5be96',
  skinShade: '#d99873',
  blush: '#ff8da1',
  coral: '#ff6f7a',
  coralDark: '#cc4556',
  coralDeep: '#9e2e44',
  pink: '#ff9ec2',
  pinkLight: '#ffd1e3',
  pinkDark: '#d86694',
  berry: '#e0426a',
  red: '#ec4f5b',
  orange: '#ff9e42',
  gold: '#ffd24a',
  goldDark: '#d99a26',
  goldShade: '#a66d1b',
  yellow: '#fff07c',
  grassHi: '#9ae670',
  grass: '#63c75c',
  grassDark: '#3f994a',
  grassDeep: '#2b6e3f',
  mintHi: '#c8fff0',
  mint: '#6fe0c7',
  mintDark: '#3ea89e',
  aquaHi: '#b5f5ff',
  aqua: '#56c7d9',
  aquaDark: '#318ea6',
  skyHi: '#a6e1ff',
  sky: '#5fb6f0',
  skyDark: '#377eb8',
  lavender: '#d7b8ff',
  purple: '#9d72d9',
  purpleDark: '#6944a1',
  woodHi: '#e3a86b',
  wood: '#bf7e45',
  woodDark: '#8c5330',
  woodDeep: '#5c3322',
  stoneHi: '#f0e7db',
  stone: '#cfc3b6',
  stoneDark: '#9e9087',
  roofRedHi: '#ff8c75',
  roofRed: '#df594d',
  roofRedDark: '#a3323b',
  roofBlueHi: '#7ee3e8',
  roofBlue: '#48b2bf',
  roofBlueDark: '#2b778a',
  roofGoldHi: '#ffe078',
  roofGold: '#f2af38',
  roofGoldDark: '#bc7520',
  choco: '#6b4232',
  chocoHi: '#915c45',
  greyHi: '#e4e8f0',
  grey: '#a9b3c4',
  greyDark: '#687387',
};

function parseHex(hex) {
  if (!hex) return [0, 0, 0, 0];
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
  return [r, g, b, a];
}

// --- Zero-dependency PNG encoder ---
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Software Pixel Canvas ---
class PxCanvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = Buffer.alloc(w * h * 4);
  }
  px(x, y, hex) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const [r, g, b, a] = parseHex(hex);
    if (a === 0) return;
    const idx = (iy * this.w + ix) * 4;
    if (a >= 255 || this.data[idx + 3] === 0) {
      this.data[idx] = r;
      this.data[idx + 1] = g;
      this.data[idx + 2] = b;
      this.data[idx + 3] = a;
    } else {
      const f = a / 255;
      this.data[idx] = Math.round(this.data[idx] * (1 - f) + r * f);
      this.data[idx + 1] = Math.round(this.data[idx + 1] * (1 - f) + g * f);
      this.data[idx + 2] = Math.round(this.data[idx + 2] * (1 - f) + b * f);
      this.data[idx + 3] = Math.min(255, Math.round(this.data[idx + 3] + a * (1 - this.data[idx + 3] / 255)));
    }
  }
  getAlpha(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[(y * this.w + x) * 4 + 3];
  }
  rect(x, y, w, h, hex) {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.px(x + dx, y + dy, hex);
  }
  ditherRect(x, y, w, h, c1, c2) {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.px(x + dx, y + dy, ((dx + dy) & 1) === 0 ? c1 : c2);
  }
  strokeRect(x, y, w, h, hex) {
    for (let dx = 0; dx < w; dx++) { this.px(x + dx, y, hex); this.px(x + dx, y + h - 1, hex); }
    for (let dy = 0; dy < h; dy++) { this.px(x, y + dy, hex); this.px(x + w - 1, y + dy, hex); }
  }
  ellipse(cx, cy, rx, ry, hex, ditherHex = null) {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1.0) {
          this.px(x, y, ditherHex && ((x + y) & 1) === 0 ? ditherHex : hex);
        }
      }
    }
  }
  circle(cx, cy, r, hex) { this.ellipse(cx, cy, r, r, hex); }
  line(x0, y0, x1, y1, hex, thick = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      if (thick <= 1) this.px(x, y, hex);
      else this.rect(x - Math.floor(thick / 2), y - Math.floor(thick / 2), thick, thick, hex);
    }
  }
  poly(pts, hex, ditherHex = null) {
    let minY = this.h, maxY = 0;
    for (const [, y] of pts) { minY = Math.min(minY, Math.floor(y)); maxY = Math.max(maxY, Math.ceil(y)); }
    for (let y = Math.max(0, minY); y <= Math.min(this.h - 1, maxY); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
          xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.floor(xs[k]));
        const b = Math.min(this.w - 1, Math.ceil(xs[k + 1]));
        for (let x = a; x <= b; x++) {
          this.px(x, y, ditherHex && ((x + y) & 1) === 0 ? ditherHex : hex);
        }
      }
    }
  }
  roundRect(x, y, w, h, r, hex) {
    this.rect(x + r, y, w - r * 2, h, hex);
    this.rect(x, y + r, w, h - r * 2, hex);
    this.circle(x + r, y + r, r, hex);
    this.circle(x + w - r - 1, y + r, r, hex);
    this.circle(x + r, y + h - r - 1, r, hex);
    this.circle(x + w - r - 1, y + h - r - 1, r, hex);
  }
  outline(hex = INK) {
    const out = Buffer.from(this.data);
    const [r, g, b, a] = parseHex(hex);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.getAlpha(x, y) > 0) continue;
        if (
          this.getAlpha(x - 1, y) > 0 ||
          this.getAlpha(x + 1, y) > 0 ||
          this.getAlpha(x, y - 1) > 0 ||
          this.getAlpha(x, y + 1) > 0
        ) {
          const idx = (y * this.w + x) * 4;
          out[idx] = r; out[idx + 1] = g; out[idx + 2] = b; out[idx + 3] = a;
        }
      }
    }
    this.data = out;
  }
  blit(src, dx, dy) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const sidx = (y * src.w + x) * 4;
        const a = src.data[sidx + 3];
        if (a === 0) continue;
        const tx = Math.round(dx + x);
        const ty = Math.round(dy + y);
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const tidx = (ty * this.w + tx) * 4;
        if (a >= 255 || this.data[tidx + 3] === 0) {
          src.data.copy(this.data, tidx, sidx, sidx + 4);
        } else {
          const f = a / 255;
          this.data[tidx] = Math.round(this.data[tidx] * (1 - f) + src.data[sidx] * f);
          this.data[tidx + 1] = Math.round(this.data[tidx + 1] * (1 - f) + src.data[sidx + 1] * f);
          this.data[tidx + 2] = Math.round(this.data[tidx + 2] * (1 - f) + src.data[sidx + 2] * f);
          this.data[tidx + 3] = 255;
        }
      }
    }
  }
}

function makeSprite(w, h, draw, addOutline = true) {
  const c = new PxCanvas(w, h);
  draw(c);
  if (addOutline) c.outline(INK);
  return c;
}

// --- Sprite Generators ---
function isoTile(topA, topB, edgeL, edgeR, deco = null) {
  return makeSprite(64, 38, (c) => {
    const cx = 32, cy = 17, rx = 30, ry = 15;
    // top diamond
    c.poly([[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]], topA, topB);
    // front edges (3D lip)
    c.poly([[cx - rx, cy], [cx, cy + ry], [cx, cy + ry + 5], [cx - rx, cy + 5]], edgeL);
    c.poly([[cx + rx, cy], [cx, cy + ry], [cx, cy + ry + 5], [cx + rx, cy + 5]], edgeR);
    // highlight ridge
    c.line(cx - rx + 2, cy - 1, cx, cy - ry + 1, '#ffffff38');
    if (deco) deco(c, cx, cy);
  }, true);
}

function buildIsoHouse(roofHi, roofMid, roofDark, wallL, wallR, signType, accent) {
  return makeSprite(96, 96, (c) => {
    // Ground isometric shadow lip + cobblestone base
    c.poly([[48, 88], [86, 69], [48, 51], [10, 69]], P.grassDeep);
    c.poly([[48, 86], [83, 68], [48, 52], [13, 68]], P.grassDark);
    // Left wall & right wall (3D iso box with warm/cool shading)
    c.poly([[16, 46], [48, 62], [48, 84], [16, 68]], wallL);
    c.poly([[48, 62], [80, 46], [80, 68], [48, 84]], wallR);
    // Subtle plaster / wood siding lines
    for (let s = 4; s <= 18; s += 5) {
      c.line(17, 46 + s, 47, 62 + s, '#00000014');
      c.line(49, 62 + s, 79, 46 + s, '#00000018');
    }
    // Stone plinth foundation
    c.poly([[16, 64], [48, 80], [48, 84], [16, 68]], P.stone);
    c.poly([[48, 80], [80, 64], [80, 68], [48, 84]], P.stoneDark);
    // Gabled shingled roof left & right with subtle 16-bit dither
    c.poly([[9, 48], [48, 17], [48, 43], [15, 55]], roofHi, roofMid);
    c.poly([[48, 17], [87, 48], [81, 55], [48, 43]], roofMid, roofDark);
    // Shingle highlights
    for (let ry = 24; ry <= 44; ry += 6) {
      const span = Math.round((ry - 17) * 1.1);
      c.line(48 - span, ry, 48, ry - 4, '#ffffff2c');
      c.line(48, ry - 4, 48 + span, ry, '#00000022');
    }
    // Front gable facade
    c.poly([[16, 46], [48, 28], [80, 46], [48, 62]], roofMid, roofHi);
    c.poly([[21, 46], [48, 32], [48, 60], [21, 46]], wallL);
    c.poly([[48, 32], [75, 46], [48, 60]], wallR);
    // Crisp dark architectural trim
    c.line(9, 48, 48, 17, INK, 2);
    c.line(48, 17, 87, 48, INK, 2);
    c.line(16, 46, 48, 62, INK, 2);
    c.line(48, 62, 80, 46, INK, 2);
    // Eaves ridge sparkle
    c.line(11, 47, 47, 19, P.white);
    c.rect(47, 15, 3, 4, P.gold);

    if (signType === 'house') {
      // Cozy brick chimney with animated-style smoke puffs
      c.rect(61, 14, 10, 18, P.coralDark);
      c.ditherRect(62, 16, 8, 14, P.coral, P.coralDark);
      c.rect(59, 12, 14, 4, P.stoneHi);
      c.rect(60, 15, 12, 1, P.stoneDark);
      c.circle(66, 7, 4, P.white);
      c.circle(71, 4, 3, P.cream);
      c.px(65, 6, P.aquaHi);
      // Arched walnut door with step
      c.poly([[22, 74], [36, 81], [40, 79], [26, 72]], P.stoneHi);
      c.roundRect(26, 55, 12, 21, 3, P.woodDeep);
      c.rect(28, 57, 8, 17, P.wood);
      c.rect(28, 57, 3, 17, P.woodHi);
      c.px(34, 66, P.gold);
      // Festive wreath with berry bow
      c.circle(32, 62, 3.2, P.grass);
      c.circle(32, 62, 1.5, P.wood);
      c.px(32, 59, P.coral); c.px(30, 62, P.red); c.px(34, 63, P.gold);
      // Glowing mullioned window + flower box
      c.rect(55, 55, 16, 13, P.woodDeep);
      c.rect(57, 57, 12, 9, P.skyHi);
      c.rect(57, 57, 5, 9, P.butter);
      c.line(63, 57, 63, 66, P.woodDeep);
      c.line(57, 61, 69, 61, P.woodDeep);
      c.rect(54, 68, 18, 4, P.wood);
      c.px(57, 67, P.coral); c.px(60, 66, P.grassHi); c.px(63, 67, P.gold); c.px(66, 66, P.pink); c.px(69, 67, P.coral);
      // Attic round heart-warm window
      c.circle(48, 43, 6, P.woodDeep);
      c.circle(48, 43, 4.5, P.skyHi);
      c.circle(46, 41, 1.8, P.white);
      // Side porch lantern
      c.rect(39, 59, 3, 4, P.gold);
      c.px(40, 60, P.white);
      // Welcome mat
      c.poly([[23, 77], [33, 82], [38, 79], [28, 74]], P.coral);
      c.line(25, 77, 33, 81, P.butter);
    } else if (signType === 'bakery') {
      // Giant golden croissant rooftop sign with warm brass mount
      c.rect(45, 21, 6, 6, P.woodDeep);
      c.ellipse(48, 17, 14, 8, P.goldDark);
      c.ellipse(48, 16, 12, 6, P.gold);
      c.ellipse(48, 14, 7, 3, P.yellow);
      c.line(41, 15, 43, 19, P.goldShade); c.line(48, 13, 48, 19, P.goldShade); c.line(55, 15, 53, 19, P.goldShade);
      // Scalloped striped coral & cream cafe awning
      for (let i = 0; i < 6; i++) {
        const col = i % 2 === 0 ? P.coral : P.cream;
        const shd = i % 2 === 0 ? P.coralDark : P.sand;
        c.rect(18 + i * 5, 47 + Math.floor(i * 1.6), 5, 9, col);
        c.circle(20 + i * 5, 56 + Math.floor(i * 1.6), 2.5, shd);
        c.rect(49 + i * 5, 57 - Math.floor(i * 1.6), 5, 9, col);
        c.circle(51 + i * 5, 66 - Math.floor(i * 1.6), 2.5, shd);
      }
      // Big bakery display window with tiny frosted pastries
      c.rect(52, 56, 23, 15, P.woodDeep);
      c.rect(54, 58, 19, 11, P.butter);
      c.line(56, 60, 62, 66, P.white);
      c.circle(58, 66, 3, P.pink); c.px(58, 63, P.red);
      c.circle(64, 66, 3, P.gold); c.px(64, 63, P.white);
      c.circle(70, 66, 3, P.coral); c.px(70, 64, P.yellow);
      // Glass pane door + hanging OPEN sign
      c.roundRect(24, 57, 14, 20, 2, P.woodDeep);
      c.rect(26, 59, 10, 16, P.wood);
      c.rect(27, 60, 8, 8, P.butter);
      c.px(35, 70, P.gold);
      c.rect(28, 64, 6, 3, P.coral);
    } else if (signType === 'petshop') {
      // Cute sculpted paw-print billboard on roof
      c.circle(48, 18, 11, P.aquaDark);
      c.circle(48, 17, 10, P.white);
      c.circle(48, 20, 4, accent);
      c.circle(44, 14, 2, accent);
      c.circle(48, 12, 2, accent);
      c.circle(52, 14, 2, accent);
      c.px(47, 19, P.white);
      // Bubbly glass shop window with peeking puppy & kitten
      c.rect(53, 55, 22, 15, P.aquaDark);
      c.rect(55, 57, 18, 11, P.aquaHi);
      c.line(56, 59, 61, 64, P.white);
      c.circle(60, 65, 4, P.sand); c.circle(57, 64, 1.5, P.wood); c.circle(63, 64, 1.5, P.wood);
      c.circle(69, 65, 4, P.pinkLight); c.px(66, 61, P.pink); c.px(72, 61, P.pink);
      c.px(59, 64, INK); c.px(61, 64, INK);
      c.px(68, 64, INK); c.px(70, 64, INK);
      // Floating iridescent bubbles!
      c.circle(22, 34, 4.5, P.aquaHi); c.circle(21, 33, 2, P.white);
      c.circle(75, 31, 3.5, P.mintHi); c.px(74, 30, P.white);
      c.circle(16, 42, 2.5, P.white);
      // Arched aqua doorway
      c.roundRect(24, 56, 14, 20, 3, P.aquaDark);
      c.rect(26, 58, 10, 16, P.aqua);
      c.rect(27, 59, 4, 14, P.mintHi);
      c.px(34, 67, P.gold);
    }
  }, true);
}

function buildMiniBuilding(roofA, roofB, wallL, wallR, winCol) {
  return makeSprite(56, 56, (c) => {
    c.poly([[28, 53], [49, 42], [28, 31], [7, 42]], P.grassDark);
    c.poly([[10, 30], [28, 39], [28, 51], [10, 42]], wallL);
    c.poly([[28, 39], [46, 30], [46, 42], [28, 51]], wallR);
    c.poly([[5, 30], [28, 11], [51, 30], [28, 41]], roofA, roofB);
    c.line(6, 29, 28, 12, P.white);
    c.rect(16, 36, 7, 10, P.woodDeep);
    c.rect(17, 37, 5, 8, P.wood);
    c.px(21, 41, P.gold);
    c.rect(32, 33, 9, 9, P.woodDeep);
    c.rect(33, 34, 7, 7, winCol);
    c.line(36, 34, 36, 41, P.woodDeep);
    c.circle(28, 25, 3, P.white);
    c.rect(31, 42, 11, 2, P.wood);
    c.px(33, 41, P.coral); c.px(37, 41, P.gold);
  }, true);
}

function buildTree(cHi, cMid, cDark) {
  return makeSprite(48, 56, (c) => {
    c.ellipse(24, 50, 11, 4, P.grassDeep);
    c.rect(20, 35, 8, 16, P.woodDeep);
    c.rect(21, 35, 5, 15, P.wood);
    c.rect(21, 35, 2, 14, P.woodHi);
    c.ellipse(24, 24, 18, 15, cDark);
    c.ellipse(24, 22, 16, 14, cMid, cDark);
    c.circle(15, 22, 9, cMid);
    c.circle(32, 22, 8.5, cDark);
    c.ellipse(20, 15, 11, 7, cHi);
    c.circle(29, 17, 5, cHi);
    c.px(14, 28, P.coral); c.px(30, 27, P.gold); c.px(22, 22, P.cream); c.px(18, 13, P.white);
  }, true);
}

function buildAvatar(hair, hairHi, outfit, outfitDark, skin, frame = 0, twin = false, spiky = false, hairShade = null) {
  return makeSprite(48, 64, (c) => {
    const bob = frame === 1 ? -2 : 0;
    const armLift = frame === 1 ? -4 : 0;
    const hShade = hairShade || INK;
    // Little stitched shoes
    c.ellipse(18, 57, 5.5, 3, P.woodDeep);
    c.ellipse(18, 56, 4.5, 2, P.chocoHi);
    c.ellipse(30, 57, 5.5, 3, P.woodDeep);
    c.ellipse(30, 56, 4.5, 2, P.chocoHi);
    // White socks + legs
    c.rect(16, 48, 5, 7, skin);
    c.rect(16, 52, 5, 3, P.white);
    c.rect(27, 48, 5, 7, skin);
    c.rect(27, 52, 5, 3, P.white);
    // Cute shaded outfit body + collar
    c.roundRect(13, 32 + bob, 22, 19, 5, outfitDark);
    c.roundRect(14, 32 + bob, 20, 16, 4, outfit);
    c.rect(14, 44 + bob, 20, 5, outfitDark);
    // Little collar + golden button
    c.poly([[18, 32 + bob], [24, 36 + bob], [30, 32 + bob]], P.cream);
    c.circle(24, 39 + bob, 1.5, P.gold);
    // Bouncy arms with cuffs
    c.ellipse(10, 38 + bob + armLift, 4, 6, outfit);
    c.circle(10, 44 + bob + armLift, 3.2, skin);
    c.ellipse(38, 38 + bob - armLift, 4, 6, outfit);
    c.circle(38, 44 + bob - armLift, 3.2, skin);
    // Back hair / twin tails
    if (twin) {
      c.ellipse(9, 25 + bob, 6.5, 10.5, hShade);
      c.ellipse(9, 24 + bob, 5.5, 9, hair);
      c.ellipse(8, 21 + bob, 2.5, 4, hairHi);
      c.circle(12, 18 + bob, 2.5, P.pink);
      c.ellipse(39, 25 + bob, 6.5, 10.5, hShade);
      c.ellipse(39, 24 + bob, 5.5, 9, hair);
      c.ellipse(38, 21 + bob, 2.5, 4, hairHi);
      c.circle(36, 18 + bob, 2.5, P.pink);
    }
    // Round kawaii head with subtle warm cheek shading
    c.ellipse(24, 22 + bob, 14, 13, P.skinShade);
    c.ellipse(24, 21 + bob, 13.5, 12.2, skin);
    // Hair top + volume + glossy anime crescent highlight
    c.ellipse(24, 14 + bob, 15.5, 9.5, hShade);
    c.ellipse(24, 13 + bob, 14.5, 8.5, hair);
    c.ellipse(20, 10 + bob, 7.5, 3.5, hairHi);
    c.px(16, 10 + bob, P.white);
    if (spiky) {
      c.poly([[12, 12 + bob], [15, 3 + bob], [21, 10 + bob]], hair);
      c.poly([[20, 10 + bob], [25, 2 + bob], [30, 10 + bob]], hairHi);
      c.poly([[28, 11 + bob], [35, 4 + bob], [36, 13 + bob]], hair);
    }
    // Side bangs framing cheeks
    c.rect(10, 16 + bob, 4.5, 10, hair);
    c.rect(33.5, 16 + bob, 4.5, 10, hair);
    // Tiny ears
    c.circle(10, 23 + bob, 2, skin);
    c.circle(38, 23 + bob, 2, skin);
    // Expressive glossy eyes with double catchlights
    c.ellipse(19, 23 + bob, 2.4, 3.3, INK);
    c.ellipse(29, 23 + bob, 2.4, 3.3, INK);
    c.px(18, 21 + bob, P.white); c.px(20, 24 + bob, P.aquaHi);
    c.px(28, 21 + bob, P.white); c.px(30, 24 + bob, P.aquaHi);
    // Rosy blush cheeks
    c.ellipse(14.5, 27 + bob, 3, 2, P.blush);
    c.ellipse(33.5, 27 + bob, 3, 2, P.blush);
    // Cheerful smile
    c.line(22, 28 + bob, 26, 28 + bob, INK);
    c.px(24, 29 + bob, P.coral);
  }, true);
}

function buildPet(species, mode = 'clean', frame = 0) {
  return makeSprite(48, 48, (c) => {
    const bob = frame === 1 ? -2 : 0;
    const bodyCol =
      species === 'puppy' ? (mode === 'dirty' ? '#c59c72' : '#f7d49e') :
      species === 'kitten' ? (mode === 'dirty' ? '#cfb0a0' : '#ffe6d4') :
      (mode === 'dirty' ? '#d4c9d6' : '#fff8fc');
    const bodyShade =
      species === 'puppy' ? (mode === 'dirty' ? '#a07850' : '#dfb374') :
      species === 'kitten' ? (mode === 'dirty' ? '#ae8c7c' : '#ecc1a8') :
      (mode === 'dirty' ? '#b0a2b5' : '#eadbe8');
    const earCol =
      species === 'puppy' ? P.wood :
      species === 'kitten' ? P.pink : P.pinkLight;
    // Ears
    if (species === 'bunny') {
      c.ellipse(18, 12 + bob, 4.5, 10.5, bodyCol);
      c.ellipse(30, 12 + bob, 4.5, 10.5, bodyCol);
      c.ellipse(18, 13 + bob, 2.2, 6.5, earCol);
      c.ellipse(30, 13 + bob, 2.2, 6.5, earCol);
    } else if (species === 'kitten') {
      c.poly([[11, 21 + bob], [14, 7 + bob], [22, 16 + bob]], bodyCol);
      c.poly([[37, 21 + bob], [34, 7 + bob], [26, 16 + bob]], bodyCol);
      c.poly([[14, 18 + bob], [15, 11 + bob], [19, 16 + bob]], earCol);
      c.poly([[34, 18 + bob], [33, 11 + bob], [29, 16 + bob]], earCol);
    } else {
      c.ellipse(10.5, 24 + bob, 5.5, 9.5, earCol);
      c.ellipse(37.5, 24 + bob, 5.5, 9.5, earCol);
    }
    // Tail wag
    c.circle(39, 31 - bob, 4.5, bodyCol);
    c.circle(40, 30 - bob, 2.2, P.white);
    // Shaded body + belly fluff
    c.ellipse(24, 33 + bob, 13.5, 10.5, bodyShade);
    c.ellipse(24, 32 + bob, 12.5, 9.5, bodyCol);
    c.ellipse(24, 35 + bob, 7.5, 5.5, P.white);
    // Little paws
    c.ellipse(17, 41, 4.5, 3, P.white);
    c.ellipse(31, 41, 4.5, 3, P.white);
    c.px(16, 42, P.pinkLight); c.px(30, 42, P.pinkLight);
    // Cute Head with highlight
    c.ellipse(24, 22 + bob, 12.5, 10.5, bodyShade);
    c.ellipse(24, 21 + bob, 12, 9.8, bodyCol);
    c.ellipse(20, 14 + bob, 5, 2, P.white);
    // Collar bell
    if (mode !== 'soap') {
      c.rect(17, 29 + bob, 14, 3, species === 'puppy' ? P.coral : species === 'kitten' ? P.aqua : P.pink);
      c.circle(24, 32 + bob, 2.2, P.gold);
    }
    // Eyes & nose
    c.circle(19, 21.5 + bob, 2.2, INK);
    c.circle(29, 21.5 + bob, 2.2, INK);
    c.px(18, 20.5 + bob, P.white);
    c.px(28, 20.5 + bob, P.white);
    c.circle(24, 24.5 + bob, 1.8, species === 'puppy' ? P.choco : P.coral);
    c.ellipse(14.5, 24.5 + bob, 2.2, 1.5, P.blush);
    c.ellipse(33.5, 24.5 + bob, 2.2, 1.5, P.blush);
    // State overlays
    if (mode === 'dirty') {
      c.circle(17, 34, 3.2, P.wood);
      c.circle(30, 31, 3.2, P.woodDark);
      c.circle(25, 15, 2.8, P.wood);
      c.circle(21, 37, 2.2, P.woodDark);
      c.px(16, 20, P.wood);
    } else if (mode === 'soap') {
      c.circle(15, 15 + bob, 5.5, P.white); c.circle(14, 14 + bob, 2.5, P.aquaHi);
      c.circle(33, 16 + bob, 5.5, P.white); c.circle(34, 15 + bob, 2.5, P.aquaHi);
      c.circle(24, 11 + bob, 6.5, P.white); c.circle(23, 10 + bob, 2.5, P.aquaHi);
      c.circle(14, 30 + bob, 4.5, P.aquaHi); c.px(13, 28 + bob, P.white);
      c.circle(34, 29 + bob, 4.5, P.aquaHi); c.px(33, 27 + bob, P.white);
    } else if (frame === 1) {
      c.circle(38, 12, 2.2, P.gold); c.px(38, 12, P.white);
      c.circle(10, 14, 2.2, P.aquaHi); c.px(10, 14, P.white);
    }
  }, true);
}

function buildInteriorTile(a, b, mode) {
  return makeSprite(32, 32, (c) => {
    if (mode === 'wood') {
      c.ditherRect(0, 0, 32, 32, a, b);
      for (let y = 0; y < 32; y += 8) {
        c.line(0, y, 31, y, P.woodDark);
        c.line(0, y + 1, 31, y + 1, '#ffffff20');
      }
      c.line(16, 0, 16, 8, P.woodDark); c.px(14, 3, P.woodDeep);
      c.line(8, 8, 8, 16, P.woodDark); c.px(10, 11, P.woodDeep);
      c.line(24, 16, 24, 24, P.woodDark); c.px(22, 19, P.woodDeep);
      c.line(12, 24, 12, 32, P.woodDark); c.px(14, 27, P.woodDeep);
    } else if (mode === 'checker') {
      c.rect(0, 0, 16, 16, a); c.rect(16, 0, 16, 16, b);
      c.rect(0, 16, 16, 16, b); c.rect(16, 16, 16, 16, a);
      c.line(0, 0, 15, 0, '#ffffff45'); c.line(0, 0, 0, 15, '#ffffff35');
      c.line(16, 16, 31, 16, '#ffffff45'); c.line(16, 16, 16, 31, '#ffffff35');
      c.line(0, 15, 31, 15, '#00000012'); c.line(0, 31, 31, 31, '#00000012');
    } else if (mode === 'wall') {
      c.rect(0, 0, 32, 32, a);
      for (let x = 0; x < 32; x += 8) {
        c.rect(x, 0, 3, 22, b);
        c.line(x + 3, 0, x + 3, 22, '#ffffff28');
      }
      // Wainscoting panel rail
      c.rect(0, 20, 32, 2, '#ffffff55');
      c.rect(0, 22, 32, 10, b);
      c.strokeRect(1, 23, 14, 8, '#00000018');
      c.strokeRect(17, 23, 14, 8, '#00000018');
    } else if (mode === 'rug') {
      c.rect(0, 0, 32, 32, a);
      c.strokeRect(2, 2, 28, 28, b);
      c.strokeRect(5, 5, 22, 22, P.cream);
      c.ditherRect(8, 8, 16, 16, a, b);
      c.px(15, 15, P.gold); c.px(16, 16, P.gold);
      // Little fringe dots
      for (let x = 2; x < 30; x += 4) { c.px(x, 0, P.cream); c.px(x, 31, P.cream); }
    }
  }, false);
}

// --- Collect all sprites ---
const sprites = {};
const add = (key, category, canvas) => {
  sprites[key] = { key, category, canvas };
};

// Isometric Town Tiles
add('iso_grass_a', 'terrain', isoTile(P.grass, P.grassHi, P.grassDark, P.grassDeep, (c, cx, cy) => {
  c.px(cx - 10, cy + 1, P.grassHi); c.px(cx - 9, cy, P.grassHi);
  c.px(cx + 8, cy - 3, P.grassDark);
}));
add('iso_grass_b', 'terrain', isoTile(P.grassDark, P.grass, P.grassDeep, P.grassDeep, (c, cx, cy) => {
  c.px(cx + 5, cy + 3, P.grassHi); c.px(cx - 7, cy - 4, P.grass);
}));
add('iso_flower', 'terrain', isoTile(P.grass, P.grassHi, P.grassDark, P.grassDeep, (c, cx, cy) => {
  c.circle(cx - 9, cy - 2, 2.2, P.pink); c.px(cx - 9, cy - 2, P.yellow);
  c.circle(cx + 9, cy + 2, 2.2, P.yellow); c.px(cx + 9, cy + 2, P.coral);
  c.circle(cx + 1, cy - 6, 2, P.white); c.px(cx + 1, cy - 6, P.skyHi);
}));
add('iso_road', 'terrain', isoTile(P.sand, P.cream, P.wood, P.woodDark, (c, cx, cy) => {
  c.ellipse(cx - 7, cy - 2, 4.5, 2.2, P.stoneHi);
  c.ellipse(cx + 7, cy + 2, 4, 2, P.stone);
  c.ellipse(cx + 1, cy - 5, 3, 1.5, P.stoneHi);
}));
add('iso_plaza', 'terrain', isoTile(P.cream, P.stoneHi, P.stone, P.stoneDark, (c, cx, cy) => {
  c.poly([[cx, cy - 8], [cx + 16, cy], [cx, cy + 8], [cx - 16, cy]], P.peach);
  c.poly([[cx, cy - 5], [cx + 10, cy], [cx, cy + 5], [cx - 10, cy]], P.butter);
}));
add('iso_water_a', 'terrain', isoTile(P.aqua, P.skyHi, P.aquaDark, P.skyDark, (c, cx, cy) => {
  c.line(cx - 10, cy - 2, cx - 2, cy - 2, P.white);
  c.line(cx + 2, cy + 3, cx + 10, cy + 3, P.white);
}));
add('iso_water_b', 'terrain', isoTile(P.sky, P.aqua, P.skyDark, P.aquaDark, (c, cx, cy) => {
  c.line(cx - 4, cy - 4, cx + 5, cy - 4, P.white);
  c.line(cx - 9, cy + 2, cx - 1, cy + 2, P.white);
}));

// Hero Clickable Buildings
add('bldg_house', 'buildings', buildIsoHouse(P.roofRedHi, P.roofRed, P.roofRedDark, P.cream, P.sand, 'house', P.coral));
add('bldg_bakery', 'buildings', buildIsoHouse(P.roofGoldHi, P.roofGold, P.roofGoldDark, P.butter, P.peach, 'bakery', P.gold));
add('bldg_petshop', 'buildings', buildIsoHouse(P.roofBlueHi, P.roofBlue, P.roofBlueDark, P.mintHi, P.aquaHi, 'petshop', P.aqua));

// Town Decor Buildings & Props
add('deco_cottage_pink', 'buildings', buildMiniBuilding(P.pink, P.pinkDark, P.cream, P.pinkLight, P.butter));
add('deco_cottage_blue', 'buildings', buildMiniBuilding(P.sky, P.skyDark, P.white, P.aquaHi, P.butter));
add('deco_shop_yellow', 'buildings', buildMiniBuilding(P.gold, P.goldDark, P.cream, P.butter, P.pinkLight));
add('deco_tree_a', 'props', buildTree(P.grassHi, P.grass, P.grassDark));
add('deco_tree_b', 'props', buildTree(P.pinkLight, P.pink, P.pinkDark));
add('deco_bush', 'props', makeSprite(40, 32, (c) => {
  c.ellipse(20, 20, 15, 9, P.grass, P.grassDark);
  c.circle(13, 18, 7, P.grassHi);
  c.circle(27, 19, 6, P.grass);
  c.px(14, 21, P.coral); c.px(23, 17, P.gold); c.px(28, 22, P.pink);
}));
add('deco_lamp', 'props', makeSprite(32, 52, (c) => {
  c.rect(14, 18, 4, 30, P.greyDark);
  c.ellipse(16, 48, 7, 3, P.greyDark);
  c.circle(16, 14, 7, P.yellow);
  c.circle(16, 14, 4, P.white);
  c.rect(11, 8, 10, 3, P.greyDark);
}));
add('deco_bench', 'props', makeSprite(48, 36, (c) => {
  c.rect(8, 12, 32, 6, P.wood);
  c.rect(8, 20, 32, 6, P.woodHi);
  c.rect(10, 24, 4, 9, P.choco);
  c.rect(34, 24, 4, 9, P.choco);
}));
for (let f = 0; f < 2; f++) {
  add(`deco_fountain_${f}`, 'props', makeSprite(56, 56, (c) => {
    c.ellipse(28, 40, 22, 11, P.stone);
    c.ellipse(28, 38, 18, 8, P.aqua);
    c.rect(24, 22, 8, 16, P.stoneHi);
    c.ellipse(28, 22, 10, 4, P.stone);
    c.ellipse(28, 21, 7, 2, P.aquaHi);
    c.circle(28, 14 - f * 2, 4, P.white);
    c.circle(21, 20 + f * 3, 2, P.aquaHi);
    c.circle(35, 21 + (1 - f) * 3, 2, P.aquaHi);
  }));
}

// Interior Wall Decor Props
add('deco_painting', 'props', makeSprite(44, 34, (c) => {
  c.rect(3, 3, 38, 28, P.woodDark);
  c.rect(6, 6, 32, 22, P.skyHi);
  c.circle(28, 12, 4, P.yellow);
  c.poly([[6, 28], [16, 16], [28, 28]], P.grass);
  c.poly([[18, 28], [29, 18], [38, 28]], P.grassDark);
  c.strokeRect(4, 4, 36, 26, P.gold);
}));
add('deco_clock', 'props', makeSprite(32, 32, (c) => {
  c.circle(16, 16, 13, P.woodDark);
  c.circle(16, 16, 10, P.cream);
  c.circle(16, 16, 2, P.coral);
  c.line(16, 16, 16, 9, INK, 2);
  c.line(16, 16, 22, 16, INK, 2);
  c.px(16, 7, P.goldDark); c.px(25, 16, P.goldDark); c.px(16, 25, P.goldDark); c.px(7, 16, P.goldDark);
}));
add('deco_banner', 'props', makeSprite(68, 24, (c) => {
  c.line(2, 6, 66, 8, P.woodDark, 2);
  const cols = [P.coral, P.gold, P.mint, P.pink, P.sky];
  for (let i = 0; i < 5; i++) {
    const bx = 6 + i * 12;
    c.poly([[bx, 7], [bx + 10, 7], [bx + 5, 19]], cols[i]);
    c.px(bx + 5, 10, P.white);
  }
}));
add('deco_shelf', 'props', makeSprite(54, 36, (c) => {
  c.rect(4, 24, 46, 6, P.wood);
  c.rect(4, 28, 46, 3, P.woodDark);
  c.rect(10, 12, 7, 12, P.coral);
  c.rect(19, 10, 7, 14, P.sky);
  c.circle(34, 17, 6, P.grass);
  c.rect(31, 20, 6, 4, P.peach);
  c.circle(44, 19, 4, P.gold);
}));

// Interior Room Tiles (walls, floors, rugs)
add('tile_wood_a', 'terrain', buildInteriorTile(P.woodHi, P.wood, 'wood'));
add('tile_wood_b', 'terrain', buildInteriorTile(P.wood, P.sand, 'wood'));
add('tile_carpet_pink', 'terrain', buildInteriorTile(P.pinkLight, P.pink, 'rug'));
add('tile_carpet_mint', 'terrain', buildInteriorTile(P.mintHi, P.mint, 'rug'));
add('tile_bath_a', 'terrain', buildInteriorTile(P.aquaHi, P.white, 'checker'));
add('tile_bath_b', 'terrain', buildInteriorTile(P.white, P.mintHi, 'checker'));
add('tile_bakery_a', 'terrain', buildInteriorTile(P.cream, P.butter, 'checker'));
add('tile_bakery_b', 'terrain', buildInteriorTile(P.peach, P.cream, 'checker'));
add('tile_kitchen_a', 'terrain', buildInteriorTile(P.stoneHi, P.peach, 'checker'));
add('tile_kitchen_b', 'terrain', buildInteriorTile(P.peach, P.sand, 'checker'));
add('tile_spa_a', 'terrain', buildInteriorTile(P.mintHi, P.white, 'checker'));
add('tile_spa_b', 'terrain', buildInteriorTile(P.aquaHi, P.mintHi, 'checker'));
add('tile_wall_house', 'terrain', buildInteriorTile(P.cream, P.butter, 'wall'));
add('tile_wall_bed', 'terrain', buildInteriorTile('#f5e8ff', P.lavender, 'wall'));
add('tile_wall_bath', 'terrain', buildInteriorTile('#e3fbfb', P.aquaHi, 'wall'));
add('tile_wall_bakery', 'terrain', buildInteriorTile('#fff1db', P.peach, 'wall'));
add('tile_wall_kitchen', 'terrain', buildInteriorTile('#ffebd1', P.sand, 'wall'));
add('tile_wall_spa', 'terrain', buildInteriorTile('#e3faf4', P.mint, 'wall'));

// 4 Kawaii Avatars (2 bounce frames each)
for (let f = 0; f < 2; f++) {
  add(`avatar_mimi_${f}`, 'units', buildAvatar(P.coral, P.roofRedHi, P.mint, P.mintDark, P.skinLight, f, false, false, P.coralDeep));
  add(`avatar_leo_${f}`, 'units', buildAvatar(P.choco, P.chocoHi, P.sky, P.skyDark, P.skinWarm, f, false, true, P.woodDeep));
  add(`avatar_hana_${f}`, 'units', buildAvatar(P.goldDark, P.gold, P.lavender, P.purple, P.skinLight, f, true, false, P.goldShade));
  add(`avatar_kai_${f}`, 'units', buildAvatar(P.aquaDark, P.aqua, P.gold, P.goldDark, P.skinWarm, f, false, true, '#1c5368'));
}

// 3 Cute Pets (clean frames + dirty + soapy)
for (const sp of ['puppy', 'kitten', 'bunny']) {
  add(`pet_${sp}_0`, 'units', buildPet(sp, 'clean', 0));
  add(`pet_${sp}_1`, 'units', buildPet(sp, 'clean', 1));
  add(`pet_${sp}_dirty`, 'units', buildPet(sp, 'dirty', 0));
  add(`pet_${sp}_soap`, 'units', buildPet(sp, 'soap', 0));
}

// Layered Hats, Accessories & Full Outfits
add('hat_crown', 'items', makeSprite(32, 28, (c) => {
  c.poly([[4, 22], [4, 10], [10, 16], [16, 5], [22, 16], [28, 10], [28, 22]], P.gold);
  c.rect(4, 20, 24, 4, P.goldDark);
  c.circle(16, 16, 2.2, P.coral); c.circle(9, 18, 1.8, P.aqua); c.circle(23, 18, 1.8, P.mint);
  c.px(16, 7, P.white);
}));
add('hat_chef', 'items', makeSprite(32, 32, (c) => {
  c.circle(10, 13, 7, P.white); c.circle(16, 9, 8, P.white); c.circle(22, 13, 7, P.white);
  c.rect(7, 16, 18, 11, P.cream); c.rect(7, 23, 18, 3, P.greyHi);
  c.line(12, 17, 12, 22, P.stone); c.line(20, 17, 20, 22, P.stone);
}));
add('hat_bow', 'items', makeSprite(32, 24, (c) => {
  c.ellipse(9, 12, 7, 6, P.pink); c.ellipse(23, 12, 7, 6, P.pink);
  c.ellipse(9, 11, 4, 3, P.pinkLight); c.ellipse(23, 11, 4, 3, P.pinkLight);
  c.circle(16, 12, 4, P.coral); c.px(15, 11, P.white);
}));
add('hat_sunhat', 'items', makeSprite(36, 24, (c) => {
  c.ellipse(18, 17, 16, 5, P.butter);
  c.ellipse(18, 11, 9, 6, P.gold);
  c.rect(9, 13, 18, 3, P.coral);
  c.px(14, 8, P.white);
}));
add('hat_cap', 'items', makeSprite(34, 24, (c) => {
  c.ellipse(16, 13, 11, 7, P.mint);
  c.ellipse(14, 10, 7, 4, P.mintHi);
  c.ellipse(22, 17, 9, 3, P.mintDark);
  c.circle(16, 6, 2, P.white);
}));
add('hat_bunnyears', 'items', makeSprite(34, 34, (c) => {
  c.ellipse(11, 14, 4.5, 11, P.white); c.ellipse(11, 15, 2, 7, P.pink);
  c.ellipse(23, 14, 4.5, 11, P.white); c.ellipse(23, 15, 2, 7, P.pink);
  c.rect(8, 25, 18, 4, P.pinkLight);
}));
add('hat_beanie', 'items', makeSprite(32, 26, (c) => {
  c.ellipse(16, 15, 11, 8, P.berry);
  c.rect(5, 17, 22, 5, P.pinkDark);
  c.circle(16, 6, 3.5, P.white);
  c.line(8, 18, 8, 21, P.berry); c.line(16, 18, 16, 21, P.berry); c.line(24, 18, 24, 21, P.berry);
}));
add('hat_glasses', 'items', makeSprite(32, 18, (c) => {
  c.circle(9, 9, 6, P.purple); c.circle(23, 9, 6, P.purple);
  c.circle(9, 9, 4, P.aquaHi); c.circle(23, 9, 4, P.aquaHi);
  c.rect(14, 8, 4, 2, P.gold);
  c.px(7, 7, P.white); c.px(21, 7, P.white);
}));
add('hat_scarf', 'items', makeSprite(32, 24, (c) => {
  c.roundRect(4, 6, 24, 9, 3, P.coral);
  c.rect(8, 12, 7, 10, P.coralDark);
  c.rect(8, 16, 7, 2, P.butter);
}));
add('hat_ribbon', 'items', makeSprite(32, 22, (c) => {
  c.poly([[16, 10], [6, 4], [7, 15]], P.gold);
  c.poly([[16, 10], [26, 4], [25, 15]], P.gold);
  c.circle(16, 10, 3.5, P.coral);
  c.px(15, 9, P.white);
}));
// Full Layered Outfits (torso clothes!)
add('outfit_apron', 'items', makeSprite(30, 28, (c) => {
  c.rect(9, 4, 3, 7, P.white); c.rect(18, 4, 3, 7, P.white);
  c.roundRect(5, 9, 20, 16, 3, P.white);
  c.rect(7, 15, 16, 8, P.cream);
  c.rect(10, 17, 10, 4, P.coral);
  c.line(3, 12, 27, 12, P.coral, 2);
}));
add('outfit_sweater', 'items', makeSprite(32, 26, (c) => {
  c.roundRect(5, 5, 22, 17, 4, P.peach);
  c.rect(1, 7, 5, 11, P.orange); c.rect(26, 7, 5, 11, P.orange);
  c.rect(5, 17, 22, 4, P.coral);
  c.circle(16, 12, 3, P.yellow);
}));
add('outfit_pajama', 'items', makeSprite(32, 26, (c) => {
  c.roundRect(5, 5, 22, 17, 4, P.skyHi);
  c.rect(1, 7, 5, 11, P.sky); c.rect(26, 7, 5, 11, P.sky);
  c.circle(11, 11, 2, P.yellow); c.circle(20, 15, 2, P.yellow); c.circle(19, 9, 1.5, P.white);
  c.rect(11, 5, 10, 3, P.white);
}));
add('outfit_overalls', 'items', makeSprite(32, 26, (c) => {
  c.rect(9, 4, 3, 7, P.skyDark); c.rect(20, 4, 3, 7, P.skyDark);
  c.roundRect(6, 9, 20, 14, 3, P.sky);
  c.rect(8, 17, 16, 6, P.skyDark);
  c.circle(10, 10, 1.5, P.gold); c.circle(22, 10, 1.5, P.gold);
  c.rect(12, 13, 8, 4, P.skyHi);
}));
add('outfit_dress', 'items', makeSprite(32, 28, (c) => {
  c.roundRect(8, 4, 16, 10, 3, P.pink);
  c.poly([[8, 12], [24, 12], [29, 25], [3, 25]], P.berry);
  c.rect(7, 12, 18, 3, P.gold);
  c.px(11, 20, P.pinkLight); c.px(21, 19, P.pinkLight); c.px(16, 22, P.white);
}));
add('outfit_smock', 'items', makeSprite(32, 26, (c) => {
  c.roundRect(5, 5, 22, 17, 4, P.mint);
  c.rect(1, 7, 5, 11, P.mintDark); c.rect(26, 7, 5, 11, P.mintDark);
  c.circle(16, 13, 3.5, P.white);
  c.circle(16, 13, 1.5, P.aqua);
}));

// Furniture & Interactive Props
add('prop_sofa', 'props', makeSprite(80, 52, (c) => {
  c.roundRect(6, 10, 68, 28, 6, P.coral);
  c.roundRect(12, 14, 27, 16, 4, P.roofRedHi);
  c.roundRect(41, 14, 27, 16, 4, P.roofRedHi);
  c.roundRect(4, 26, 72, 16, 5, P.coralDark);
  c.rect(10, 42, 6, 6, P.woodDark); c.rect(64, 42, 6, 6, P.woodDark);
}));
add('prop_tv', 'props', makeSprite(64, 52, (c) => {
  c.rect(10, 32, 44, 16, P.wood); c.rect(12, 34, 40, 12, P.woodHi);
  c.roundRect(8, 6, 48, 30, 4, P.greyDark);
  c.rect(12, 10, 40, 22, P.skyHi);
  c.circle(24, 20, 5, P.gold); c.circle(38, 22, 6, P.pink);
  c.line(22, 6, 16, 2, P.grey); c.line(42, 6, 48, 2, P.grey);
}));
add('prop_lamp_on', 'props', makeSprite(36, 56, (c) => {
  c.rect(16, 22, 4, 28, P.woodDark); c.ellipse(18, 50, 9, 3, P.goldDark);
  c.poly([[6, 22], [12, 8], [24, 8], [30, 22]], P.yellow, P.gold);
  c.ellipse(18, 22, 10, 3, P.white);
}));
add('prop_lamp_off', 'props', makeSprite(36, 56, (c) => {
  c.rect(16, 22, 4, 28, P.woodDark); c.ellipse(18, 50, 9, 3, P.greyDark);
  c.poly([[6, 22], [12, 8], [24, 8], [30, 22]], P.cream, P.stone);
}));
add('prop_plant', 'props', makeSprite(40, 48, (c) => {
  c.poly([[11, 28], [29, 28], [26, 44], [14, 44]], P.coral);
  c.rect(9, 26, 22, 4, P.roofRedHi);
  c.ellipse(20, 17, 10, 11, P.grass);
  c.ellipse(13, 21, 7, 5, P.grassHi);
  c.ellipse(27, 20, 7, 5, P.grassDark);
}));
add('prop_tea_table', 'props', makeSprite(64, 44, (c) => {
  c.rect(10, 22, 6, 18, P.woodDark); c.rect(48, 22, 6, 18, P.woodDark);
  c.roundRect(4, 10, 56, 16, 4, P.woodHi);
  c.rect(6, 20, 52, 6, P.wood);
}));
add('prop_mug', 'items', makeSprite(28, 28, (c) => {
  c.roundRect(6, 9, 14, 14, 3, P.pinkLight);
  c.ellipse(13, 10, 6, 2, P.choco);
  c.rect(19, 12, 4, 8, P.pink);
  c.px(11, 5, P.white); c.px(14, 3, P.white);
}));
add('prop_book', 'items', makeSprite(28, 28, (c) => {
  c.rect(5, 6, 18, 18, P.purple); c.rect(7, 8, 14, 14, P.lavender);
  c.rect(5, 6, 4, 18, P.purpleDark); c.rect(11, 11, 8, 3, P.gold);
}));
add('prop_bed', 'props', makeSprite(84, 60, (c) => {
  c.roundRect(6, 8, 72, 22, 4, P.wood);
  c.roundRect(8, 22, 68, 30, 5, P.cream);
  c.roundRect(12, 16, 28, 14, 4, P.white);
  c.roundRect(44, 16, 28, 14, 4, P.white);
  c.roundRect(8, 28, 68, 22, 4, P.lavender, P.pinkLight);
  c.rect(8, 46, 68, 6, P.woodDark);
}));
add('prop_teddy', 'items', makeSprite(36, 40, (c) => {
  c.circle(11, 11, 5, P.wood); c.circle(25, 11, 5, P.wood);
  c.circle(18, 17, 9, P.woodHi); c.ellipse(18, 29, 9, 9, P.wood);
  c.ellipse(18, 30, 5, 5, P.sand);
  c.circle(15, 16, 1.5, INK); c.circle(21, 16, 1.5, INK); c.circle(18, 19, 1.5, P.choco);
}));
add('prop_pillow', 'items', makeSprite(36, 28, (c) => {
  c.roundRect(3, 5, 30, 18, 6, P.white);
  c.rect(6, 16, 24, 5, P.aquaHi);
  c.px(18, 11, P.gold);
}));
add('prop_nightstand', 'props', makeSprite(40, 44, (c) => {
  c.roundRect(6, 10, 28, 28, 3, P.wood);
  c.rect(9, 16, 22, 8, P.woodHi); c.px(20, 20, P.gold);
  c.rect(9, 26, 22, 8, P.woodHi); c.px(20, 30, P.gold);
}));
add('prop_wardrobe', 'props', makeSprite(60, 72, (c) => {
  c.roundRect(6, 6, 48, 60, 4, P.wood);
  c.rect(10, 10, 19, 50, P.peach);
  c.rect(31, 10, 19, 50, P.peach);
  c.circle(25, 36, 2, P.gold); c.circle(35, 36, 2, P.gold);
}));
add('prop_gift', 'items', makeSprite(36, 36, (c) => {
  c.rect(5, 13, 26, 19, P.pink); c.rect(3, 9, 30, 7, P.coral);
  c.rect(15, 9, 6, 23, P.gold); c.rect(5, 19, 26, 4, P.gold);
  c.circle(13, 7, 4, P.gold); c.circle(23, 7, 4, P.gold);
}));
add('prop_tub', 'props', makeSprite(80, 56, (c) => {
  c.roundRect(6, 20, 68, 26, 10, P.white);
  c.ellipse(40, 22, 30, 9, P.aquaHi);
  c.circle(22, 18, 6, P.white); c.circle(34, 15, 7, P.white); c.circle(50, 16, 7, P.white); c.circle(60, 19, 5, P.white);
  c.rect(14, 46, 6, 5, P.gold); c.rect(60, 46, 6, 5, P.gold);
}));
add('prop_duck', 'items', makeSprite(32, 32, (c) => {
  c.ellipse(16, 21, 11, 7, P.gold);
  c.circle(13, 12, 6, P.yellow);
  c.rect(5, 12, 5, 3, P.orange); c.px(11, 10, INK);
}));
add('prop_soap', 'items', makeSprite(32, 32, (c) => {
  c.roundRect(8, 12, 16, 15, 4, P.pinkLight);
  c.rect(13, 6, 6, 6, P.white); c.rect(11, 5, 10, 3, P.aqua);
  c.circle(24, 9, 3, P.aquaHi); c.circle(6, 11, 2, P.white);
}));
add('prop_toothbrush', 'items', makeSprite(32, 32, (c) => {
  c.line(7, 25, 23, 9, P.mint, 4);
  c.rect(20, 6, 8, 6, P.white);
  c.px(25, 5, P.aquaHi);
}));
add('prop_mirror', 'props', makeSprite(48, 56, (c) => {
  c.ellipse(24, 24, 18, 20, P.gold);
  c.ellipse(24, 24, 14, 16, P.aquaHi);
  c.line(15, 16, 28, 30, P.white, 2);
  c.rect(10, 44, 28, 8, P.white);
}));
add('prop_towel', 'items', makeSprite(36, 30, (c) => {
  c.roundRect(4, 14, 28, 12, 4, P.mint);
  c.roundRect(6, 8, 24, 10, 4, P.mintHi);
  c.rect(4, 19, 28, 3, P.white);
}));
add('prop_display_case', 'props', makeSprite(84, 58, (c) => {
  c.rect(6, 28, 72, 26, P.wood); c.rect(10, 32, 64, 18, P.woodHi);
  c.rect(8, 8, 68, 22, P.aquaHi); c.strokeRect(8, 8, 68, 22, P.woodDark);
  c.line(14, 14, 30, 26, P.white, 2); c.line(48, 12, 60, 22, P.white, 2);
  c.rect(10, 24, 64, 3, P.cream);
}));
add('prop_register', 'props', makeSprite(44, 44, (c) => {
  c.roundRect(6, 22, 32, 16, 3, P.gold);
  c.rect(10, 10, 18, 12, P.greyDark); c.rect(12, 12, 14, 8, P.mintHi);
  c.rect(10, 28, 24, 6, P.goldDark);
}));
add('prop_bell', 'items', makeSprite(28, 28, (c) => {
  c.ellipse(14, 19, 10, 6, P.gold);
  c.circle(14, 11, 2, P.goldDark);
  c.rect(4, 20, 20, 3, P.woodDark);
}));
add('prop_croissant', 'items', makeSprite(34, 28, (c) => {
  c.ellipse(17, 16, 12, 7, P.gold);
  c.ellipse(17, 14, 7, 5, P.orange);
  c.ellipse(17, 13, 4, 2, P.yellow);
}));
add('prop_cupcake', 'items', makeSprite(32, 34, (c) => {
  c.poly([[8, 18], [24, 18], [21, 30], [11, 30]], P.sand);
  c.ellipse(16, 15, 10, 7, P.pink); c.ellipse(16, 10, 6, 4, P.pinkLight);
  c.circle(16, 7, 3, P.coral);
}));
add('prop_cake', 'items', makeSprite(38, 36, (c) => {
  c.ellipse(19, 26, 15, 6, P.white);
  c.roundRect(8, 14, 22, 14, 3, P.butter);
  c.rect(8, 12, 22, 6, P.pink);
  c.circle(14, 10, 2.5, P.red); c.circle(19, 9, 2.5, P.red); c.circle(24, 10, 2.5, P.red);
}));
add('prop_espresso', 'items', makeSprite(30, 30, (c) => {
  c.ellipse(14, 23, 10, 3, P.white);
  c.roundRect(7, 10, 14, 13, 3, P.cream);
  c.ellipse(14, 11, 5, 2, P.choco);
  c.rect(20, 12, 4, 7, P.stoneHi);
}));
add('prop_bread', 'items', makeSprite(36, 28, (c) => {
  c.ellipse(18, 16, 14, 9, P.woodHi);
  c.ellipse(18, 12, 10, 4, P.butter);
  c.line(12, 13, 14, 17, P.woodDark); c.line(20, 13, 22, 17, P.woodDark);
}));
add('prop_oven_off', 'props', makeSprite(64, 62, (c) => {
  c.roundRect(8, 10, 48, 46, 4, P.cream);
  c.rect(10, 12, 44, 10, P.coral);
  c.circle(18, 17, 3, P.white); c.circle(32, 17, 3, P.white); c.circle(46, 17, 3, P.white);
  c.roundRect(14, 26, 36, 24, 3, P.greyDark);
  c.rect(18, 30, 28, 16, P.grey);
}));
add('prop_oven_on', 'props', makeSprite(64, 62, (c) => {
  c.roundRect(8, 10, 48, 46, 4, P.cream);
  c.rect(10, 12, 44, 10, P.coral);
  c.circle(18, 17, 3, P.yellow); c.circle(32, 17, 3, P.yellow); c.circle(46, 17, 3, P.yellow);
  c.roundRect(14, 26, 36, 24, 3, P.choco);
  c.rect(18, 30, 28, 16, P.orange, P.gold);
  c.ellipse(32, 40, 8, 4, P.yellow);
}));
add('prop_bowl', 'items', makeSprite(36, 30, (c) => {
  c.ellipse(18, 18, 14, 9, P.aqua);
  c.ellipse(18, 13, 12, 5, P.cream);
  c.ellipse(18, 13, 9, 3, P.butter);
}));
add('prop_whisk', 'items', makeSprite(28, 34, (c) => {
  c.line(14, 30, 14, 16, P.wood, 3);
  c.ellipse(14, 11, 6, 8, P.greyHi);
  c.ellipse(14, 11, 3, 7, P.greyDark);
}));
add('prop_dough', 'items', makeSprite(32, 26, (c) => {
  c.ellipse(16, 16, 11, 7, P.butter);
  c.ellipse(14, 13, 6, 3, P.white);
}));
add('prop_flour', 'items', makeSprite(32, 34, (c) => {
  c.roundRect(6, 9, 20, 21, 4, P.cream);
  c.rect(6, 16, 20, 6, P.sky);
  c.ellipse(16, 8, 7, 3, P.white);
}));
add('prop_berry', 'items', makeSprite(30, 30, (c) => {
  c.ellipse(15, 17, 9, 10, P.red);
  c.poly([[8, 9], [15, 12], [22, 9], [15, 5]], P.grass);
  c.px(12, 16, P.yellow); c.px(18, 18, P.yellow); c.px(14, 22, P.yellow);
}));
add('prop_pet_tub', 'props', makeSprite(84, 58, (c) => {
  c.roundRect(6, 18, 72, 30, 10, P.mint);
  c.roundRect(8, 22, 68, 20, 8, P.mintHi);
  c.ellipse(42, 20, 30, 9, P.aquaHi);
  c.circle(24, 16, 5, P.white); c.circle(58, 15, 6, P.white);
  c.circle(42, 36, 5, P.aquaDark); // cute paw badge on tub!
  c.circle(38, 30, 2, P.aquaDark); c.circle(46, 30, 2, P.aquaDark);
}));
add('prop_shampoo', 'items', makeSprite(32, 38, (c) => {
  c.roundRect(8, 12, 16, 22, 4, P.aqua);
  c.rect(12, 6, 8, 6, P.white); c.rect(10, 4, 12, 3, P.pink);
  c.circle(16, 22, 4, P.white);
}));
add('prop_shower', 'items', makeSprite(36, 36, (c) => {
  c.line(8, 30, 16, 16, P.greyDark, 3);
  c.ellipse(22, 13, 8, 6, P.greyHi);
  c.px(25, 18, P.aquaHi); c.px(28, 21, P.aqua); c.px(22, 21, P.aquaHi);
}));
add('prop_brush', 'items', makeSprite(34, 30, (c) => {
  c.ellipse(15, 13, 9, 6, P.pink);
  c.rect(22, 12, 9, 5, P.wood);
  c.rect(8, 19, 14, 5, P.butter);
}));
add('prop_pet_towel', 'items', makeSprite(36, 30, (c) => {
  c.roundRect(4, 12, 28, 13, 4, P.aqua);
  c.roundRect(6, 7, 24, 10, 4, P.white);
  c.rect(4, 18, 28, 3, P.gold);
}));
add('prop_treat', 'items', makeSprite(32, 26, (c) => {
  c.circle(8, 9, 4, P.sand); c.circle(8, 16, 4, P.sand);
  c.circle(24, 9, 4, P.sand); c.circle(24, 16, 4, P.sand);
  c.rect(8, 9, 16, 7, P.woodHi);
}));
add('prop_ball', 'items', makeSprite(30, 30, (c) => {
  c.circle(15, 15, 11, P.coral);
  c.ellipse(15, 15, 11, 5, P.gold);
  c.circle(11, 10, 3, P.white);
}));
add('prop_dryer', 'items', makeSprite(36, 32, (c) => {
  c.roundRect(6, 8, 22, 12, 5, P.lavender);
  c.rect(24, 10, 6, 8, P.purpleDark);
  c.rect(12, 18, 6, 11, P.purple);
}));

// FX & Emote Icons
add('fx_heart', 'fx', makeSprite(24, 24, (c) => {
  c.circle(8, 9, 5, P.coral); c.circle(16, 9, 5, P.coral);
  c.poly([[3, 10], [21, 10], [12, 21]], P.coral);
  c.px(7, 7, P.white);
}));
add('fx_star', 'fx', makeSprite(24, 24, (c) => {
  c.poly([[12, 2], [15, 9], [22, 9], [16, 14], [18, 21], [12, 17], [6, 21], [8, 14], [2, 9], [9, 9]], P.gold);
  c.px(11, 8, P.white);
}));
add('fx_coin', 'fx', makeSprite(24, 24, (c) => {
  c.circle(12, 12, 9, P.gold); c.circle(12, 12, 6, P.yellow); c.rect(11, 8, 2, 8, P.goldDark);
}));
add('fx_bubble', 'fx', makeSprite(24, 24, (c) => {
  c.circle(12, 12, 8, P.aquaHi); c.circle(12, 12, 6, P.white); c.px(9, 8, P.aquaHi);
}));
add('fx_sparkle', 'fx', makeSprite(24, 24, (c) => {
  c.poly([[12, 2], [14, 10], [22, 12], [14, 14], [12, 22], [10, 14], [2, 12], [10, 10]], P.aquaHi);
  c.circle(12, 12, 3, P.white);
}));
add('fx_drop', 'fx', makeSprite(24, 24, (c) => {
  c.poly([[12, 3], [19, 14], [5, 14]], P.sky);
  c.circle(12, 15, 7, P.aqua); c.px(10, 13, P.white);
}));
add('fx_steam', 'fx', makeSprite(24, 24, (c) => {
  c.circle(9, 14, 5, P.white); c.circle(15, 11, 6, P.cream); c.circle(14, 16, 4, P.white);
}));
add('fx_zzz', 'fx', makeSprite(24, 24, (c) => {
  c.line(5, 7, 13, 7, P.lavender, 2); c.line(13, 7, 5, 15, P.lavender, 2); c.line(5, 15, 13, 15, P.lavender, 2);
  c.line(14, 13, 20, 13, P.white, 2); c.line(20, 13, 14, 19, P.white, 2); c.line(14, 19, 20, 19, P.white, 2);
}));
add('fx_note', 'fx', makeSprite(24, 24, (c) => {
  c.rect(11, 4, 3, 14, P.purple); c.rect(11, 4, 9, 4, P.purple);
  c.ellipse(9, 18, 4, 3, P.pink);
}));
add('fx_paw', 'fx', makeSprite(24, 24, (c) => {
  c.circle(12, 15, 5, P.pink);
  c.circle(7, 9, 2.5, P.pink); c.circle(12, 7, 2.5, P.pink); c.circle(17, 9, 2.5, P.pink);
}));

// Postcard Map Thumbnail (160x120) — classic 16-bit sunlit diorama
const thumb = new PxCanvas(160, 120);
for (let y = 0; y < 120; y++) {
  const t = y / 120;
  const col =
    t < 0.22 ? P.sky :
    t < 0.34 ? ((y & 1) === 0 ? P.sky : P.skyHi) :
    t < 0.48 ? P.skyHi :
    t < 0.56 ? ((y & 1) === 0 ? P.skyHi : P.butter) :
    t < 0.64 ? P.butter : P.grass;
  thumb.rect(0, y, 160, 1, col);
}
// Radiant pixel sun
thumb.circle(136, 22, 11, P.yellow);
thumb.circle(136, 22, 8, P.white);
// Fluffy clouds
thumb.ellipse(28, 20, 17, 7, P.white); thumb.ellipse(20, 22, 10, 5, P.cream);
thumb.ellipse(92, 16, 14, 5, P.white);
// Layered hills
thumb.ellipse(38, 66, 56, 22, P.grassHi);
thumb.ellipse(126, 65, 58, 24, P.grassDark);
// Floating town diamond + plaza + winding path
thumb.poly([[80, 56], [150, 88], [80, 118], [10, 88]], P.grass, P.grassHi);
thumb.poly([[80, 70], [118, 88], [80, 106], [42, 88]], P.cream, P.peach);
thumb.poly([[80, 76], [104, 88], [80, 100], [56, 88]], P.butter);
// Tiny stamped hero buildings + trees + fountain
function stampScale(dest, src, dx, dy, dw, dh) {
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const sx = Math.floor((x / dw) * src.w);
      const sy = Math.floor((y / dh) * src.h);
      const si = (sy * src.w + sx) * 4;
      if (src.data[si + 3] === 0) continue;
      const ti = ((dy + y) * dest.w + (dx + x)) * 4;
      if (dx + x >= 0 && dx + x < dest.w && dy + y >= 0 && dy + y < dest.h) {
        src.data.copy(dest.data, ti, si, si + 4);
      }
    }
  }
}
stampScale(thumb, sprites.deco_tree_a.canvas, 4, 42, 24, 28);
stampScale(thumb, sprites.deco_tree_b.canvas, 134, 40, 24, 28);
stampScale(thumb, sprites.bldg_bakery.canvas, 50, 16, 60, 60);
stampScale(thumb, sprites.bldg_house.canvas, 10, 38, 60, 60);
stampScale(thumb, sprites.bldg_petshop.canvas, 90, 38, 60, 60);
stampScale(thumb, sprites.deco_fountain_0.canvas, 64, 68, 32, 32);
stampScale(thumb, sprites.avatar_mimi_0.canvas, 44, 72, 18, 24);
stampScale(thumb, sprites.pet_puppy_0.canvas, 102, 76, 18, 18);
add('life_thumb', 'ui', thumb);

// --- Shelf-pack Atlas PNG ---
const PAD = 6;
const list = Object.values(sprites).sort((a, b) => b.canvas.h - a.canvas.h || a.key.localeCompare(b.key));
const SHEET_W = 640;
let cx = PAD, cy = PAD, rowH = 0;
const placements = [];
for (const sp of list) {
  if (cx + sp.canvas.w + PAD > SHEET_W) {
    cx = PAD;
    cy += rowH + PAD;
    rowH = 0;
  }
  placements.push({ key: sp.key, category: sp.category, x: cx, y: cy, w: sp.canvas.w, h: sp.canvas.h, canvas: sp.canvas });
  cx += sp.canvas.w + PAD;
  rowH = Math.max(rowH, sp.canvas.h);
}
const SHEET_H = Math.max(256, cy + rowH + PAD);
const sheet = new PxCanvas(SHEET_W, SHEET_H);
const atlasSpritesArr = [];
const customSpritesObj = {};
placements.forEach((p) => {
  sheet.blit(p.canvas, p.x, p.y);
  atlasSpritesArr.push({
    key: p.key,
    category: p.category,
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
    col: 0,
    row: 0,
    spanCols: 1,
    spanRows: 1,
  });
  const spPng = encodePng(p.w, p.h, p.canvas.data);
  customSpritesObj[p.key] = `data:image/png;base64,${spPng.toString('base64')}`;
});

const sheetPng = encodePng(SHEET_W, SHEET_H, sheet.data);
const atlasImageDataUrl = `data:image/png;base64,${sheetPng.toString('base64')}`;
const atlasLayout = {
  version: 1,
  sheetWidth: SHEET_W,
  sheetHeight: SHEET_H,
  grid: { cols: 10, cellW: 64, cellH: 64, spacingX: 0, spacingY: 0, padX: PAD, padY: PAD, labelHeight: 0, showLabels: false },
  autotileSets: [],
  sprites: atlasSpritesArr,
};

fs.writeFileSync(OUT_PNG, sheetPng);
fs.writeFileSync(OUT_JSON, JSON.stringify(atlasLayout, null, 2));

// --- Frame Animations (Step 3: Frame Mode) ---
function makeBounceAnim(id, name, baseKey) {
  return {
    id,
    name,
    unitId: `${baseKey}_0`,
    duration: 0.7,
    step: 0.1,
    fps: 10,
    loopMode: 'linear',
    autoplay: true,
    tracks: [
      {
        id: `${id}_sp`,
        name: 'Body:sprite',
        property: 'sprite',
        updateMode: 'discrete',
        enabled: true,
        muted: false,
        keyframes: [
          { id: `${id}_k1`, time: 0, value: `${baseKey}_0`, transition: 1 },
          { id: `${id}_k2`, time: 0.35, value: `${baseKey}_1`, transition: 1 },
        ],
      },
      {
        id: `${id}_sy`,
        name: 'Transform:scale_y',
        property: 'scaleY',
        updateMode: 'continuous',
        enabled: true,
        muted: false,
        keyframes: [
          { id: `${id}_s1`, time: 0, value: 1.0, transition: 1 },
          { id: `${id}_s2`, time: 0.35, value: 1.06, transition: 1 },
          { id: `${id}_s3`, time: 0.7, value: 1.0, transition: 1 },
        ],
      },
    ],
  };
}

const frameAnimations = {
  activeAnimationId: 'avatar_mimi_idle',
  animations: [
    makeBounceAnim('avatar_mimi_idle', 'Mimi Idle Bounce', 'avatar_mimi'),
    makeBounceAnim('avatar_leo_idle', 'Leo Idle Bounce', 'avatar_leo'),
    makeBounceAnim('avatar_hana_idle', 'Hana Idle Bounce', 'avatar_hana'),
    makeBounceAnim('avatar_kai_idle', 'Kai Idle Bounce', 'avatar_kai'),
    makeBounceAnim('pet_puppy_happy', 'Puppy Happy Hop', 'pet_puppy'),
    makeBounceAnim('pet_kitten_happy', 'Kitten Happy Hop', 'pet_kitten'),
    makeBounceAnim('pet_bunny_happy', 'Bunny Happy Hop', 'pet_bunny'),
    makeBounceAnim('fountain_sparkle', 'Plaza Fountain Sparkle', 'deco_fountain'),
  ],
};

// --- Synth Audio Samples (Step 7: Sample Mode) ---
function synthSample(id, name, iconSpriteKey, baseMidiNote, opts) {
  return {
    id,
    name,
    source: 'synth',
    iconSpriteKey,
    baseMidiNote,
    synth: {
      duration: opts.duration ?? 0.22,
      masterGain: opts.gain ?? 0.36,
      attack: opts.attack ?? 0.006,
      decay: opts.decay ?? 0.08,
      sustain: opts.sustain ?? 0.25,
      release: opts.release ?? 0.08,
      filterType: 'lowpass',
      filterFreq: opts.freqCut ?? 4200,
      filterQ: 1.2,
      noiseMix: opts.noise ?? 0,
      playbackRate: 1,
      trimStart: 0,
      trimEnd: 1,
      fadeIn: 0.004,
      fadeOut: 0.04,
      normalize: true,
      reverse: false,
      oscillators: [
        {
          id: `${id}_o1`,
          enabled: true,
          waveform: opts.wave ?? 'triangle',
          frequency: opts.freq ?? 520,
          detune: 0,
          gain: 0.85,
          pitchEndRatio: opts.pitchEnd ?? 1.0,
        },
      ],
    },
  };
}

const audioSamples = [
  synthSample('life_lead', 'Sunny Marimba Lead', 'fx_note', 72, { wave: 'square', freq: 523, duration: 0.28, sustain: 0.35, gain: 0.26 }),
  synthSample('life_bass', 'Warm Triangle Bass', 'fx_note', 48, { wave: 'triangle', freq: 131, duration: 0.35, sustain: 0.45, gain: 0.36, freqCut: 1400 }),
  synthSample('life_bell_inst', 'Chime Sparkle', 'fx_star', 84, { wave: 'sine', freq: 1046, duration: 0.36, sustain: 0.2, gain: 0.24 }),
  synthSample('life_pop', 'Pickup Pop', 'fx_sparkle', 72, { wave: 'sine', freq: 420, pitchEnd: 1.55, duration: 0.11, gain: 0.35 }),
  synthSample('life_drop', 'Soft Drop', 'fx_sparkle', 60, { wave: 'triangle', freq: 240, pitchEnd: 0.65, duration: 0.12, gain: 0.35 }),
  synthSample('life_bell', 'Shop Door Bell', 'prop_bell', 84, { wave: 'sine', freq: 988, pitchEnd: 1.02, duration: 0.35, gain: 0.3 }),
  synthSample('life_coin', 'Coin Chime', 'fx_coin', 80, { wave: 'square', freq: 988, pitchEnd: 1.33, duration: 0.18, gain: 0.22 }),
  synthSample('life_reward', 'Reward Fanfare', 'fx_star', 76, { wave: 'square', freq: 659, pitchEnd: 1.5, duration: 0.36, gain: 0.24 }),
  synthSample('life_bubble', 'Soap Bubble', 'fx_bubble', 74, { wave: 'sine', freq: 520, pitchEnd: 1.9, duration: 0.14, gain: 0.3 }),
  synthSample('life_splash', 'Shower Splash', 'fx_drop', 68, { wave: 'triangle', freq: 600, pitchEnd: 0.7, duration: 0.24, noise: 0.55, gain: 0.3 }),
  synthSample('life_bark', 'Puppy Bark', 'pet_puppy_0', 62, { wave: 'sawtooth', freq: 340, pitchEnd: 1.35, duration: 0.16, gain: 0.28, freqCut: 1600 }),
  synthSample('life_meow', 'Kitten Meow', 'pet_kitten_0', 74, { wave: 'triangle', freq: 620, pitchEnd: 1.28, duration: 0.28, gain: 0.28 }),
  synthSample('life_ding', 'Oven Ding', 'prop_oven_on', 86, { wave: 'sine', freq: 1320, pitchEnd: 1.0, duration: 0.42, gain: 0.28 }),
  synthSample('life_yawn', 'Cozy Nap Chime', 'fx_zzz', 67, { wave: 'sine', freq: 440, pitchEnd: 0.75, duration: 0.4, gain: 0.24 }),
];

// --- Looping SNES Soundtrack (Step 7: MIDI Mode) ---
const leadMelody = [
  [0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 84, 2],
  [8, 81, 2], [10, 79, 2], [12, 76, 4],
  [16, 74, 2], [18, 77, 2], [20, 81, 2], [22, 79, 2],
  [24, 76, 2], [26, 74, 2], [28, 72, 4],
  [32, 72, 2], [34, 74, 2], [36, 76, 2], [38, 79, 2],
  [40, 84, 2], [42, 83, 2], [44, 81, 4],
  [48, 79, 2], [50, 77, 2], [52, 76, 2], [54, 74, 2],
  [56, 72, 4], [60, 79, 4],
];
const bassLine = [
  [0, 48, 4], [4, 55, 4], [8, 53, 4], [12, 48, 4],
  [16, 50, 4], [20, 55, 4], [24, 48, 4], [28, 55, 4],
  [32, 48, 4], [36, 52, 4], [40, 53, 4], [44, 53, 4],
  [48, 55, 4], [52, 55, 4], [56, 48, 4], [60, 48, 4],
];
const bellArp = [
  [0, 84, 2], [6, 88, 2], [12, 84, 2], [18, 89, 2],
  [24, 86, 2], [30, 84, 2], [36, 88, 2], [42, 91, 2],
  [48, 89, 2], [54, 86, 2], [58, 84, 4],
];

const notes = [];
leadMelody.forEach(([step, midi, dur], i) => notes.push({ id: `ld_${i}`, instrumentId: 'inst_lead', midi, step, durationSteps: dur, velocity: 0.72 }));
bassLine.forEach(([step, midi, dur], i) => notes.push({ id: `bs_${i}`, instrumentId: 'inst_bass', midi, step, durationSteps: dur, velocity: 0.65 }));
bellArp.forEach(([step, midi, dur], i) => notes.push({ id: `bl_${i}`, instrumentId: 'inst_bell', midi, step, durationSteps: dur, velocity: 0.48 }));

const soundtrack = {
  activeSongId: 'life_theme_sunny',
  autoPlayInGame: true,
  songs: [
    {
      id: 'life_theme_sunny',
      name: 'Sunny Town Stroll',
      bpm: 118,
      stepsPerBar: 16,
      totalBars: 4,
      quantize: '1/16',
      loop: true,
      instruments: [
        { id: 'inst_lead', name: 'Sunny Lead', sampleId: 'life_lead', spriteKey: 'fx_note', baseMidiNote: 72, volume: 0.62, transpose: 0 },
        { id: 'inst_bass', name: 'Warm Bass', sampleId: 'life_bass', spriteKey: 'fx_note', baseMidiNote: 48, volume: 0.72, transpose: 0 },
        { id: 'inst_bell', name: 'Sparkle Bell', sampleId: 'life_bell_inst', spriteKey: 'fx_star', baseMidiNote: 84, volume: 0.45, transpose: 0 },
      ],
      notes,
    },
  ],
};

// --- Action Mode Reward Rules (Step 6) ---
function rewardRule(id, name, targetRef, message, gold) {
  return {
    id,
    name,
    enabled: true,
    triggers: [{ id: `${id}_t`, type: 'unit_spawned', unitKind: 'any', targetRef }],
    conditions: [{ id: `${id}_c`, type: 'always' }],
    actions: [
      { id: `${id}_a1`, type: 'show_message', message },
      { id: `${id}_a2`, type: 'grant_gold_xp', target: 'triggering_unit', gold, xp: 10 },
    ],
  };
}
const actions = [
  rewardRule('act_clean_pet', 'Clean Pet Reward', 'clean_pet', 'Sparkling clean pet! +25 coins', 25),
  rewardRule('act_bake', 'Bake Pastry Reward', 'bake_pastry', 'Fresh baked pastry! +15 coins', 15),
  rewardRule('act_serve', 'Serve Customer Reward', 'serve_pastry', 'Happy customer! +18 coins', 18),
  rewardRule('act_dress', 'Dress Up Reward', 'dress_up', 'Cute new outfit! +8 coins', 8),
  rewardRule('act_bath', 'Bath & Brush Reward', 'bath_time', 'Fresh & bubbly! +10 coins', 10),
  rewardRule('act_rest', 'Cozy Rest Reward', 'cozy_rest', 'Sweet dreams! +10 coins', 10),
];

// --- Custom Units (Step 5: Draggable palette objects editable in Objects Mode) ---
const customUnits = [
  { id: 'life_mimi', label: 'Mimi', spriteKey: 'avatar_mimi_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Playable avatar', defaultRadius: 18, drawSize: 56, previewColor: P.mint, team: 'blue' },
  { id: 'life_leo', label: 'Leo', spriteKey: 'avatar_leo_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Playable avatar', defaultRadius: 18, drawSize: 56, previewColor: P.sky, team: 'blue' },
  { id: 'life_hana', label: 'Hana', spriteKey: 'avatar_hana_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Playable avatar', defaultRadius: 18, drawSize: 56, previewColor: P.lavender, team: 'blue' },
  { id: 'life_kai', label: 'Kai', spriteKey: 'avatar_kai_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Playable avatar', defaultRadius: 18, drawSize: 56, previewColor: P.gold, team: 'blue' },
  { id: 'life_puppy', label: 'Mochi Pup', spriteKey: 'pet_puppy_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Washable pet', defaultRadius: 16, drawSize: 48, previewColor: P.sand, team: 'blue' },
  { id: 'life_kitten', label: 'Pudding Cat', spriteKey: 'pet_kitten_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Washable pet', defaultRadius: 16, drawSize: 48, previewColor: P.pinkLight, team: 'blue' },
  { id: 'life_bunny', label: 'Boba Bunny', spriteKey: 'pet_bunny_0', paletteKind: 'minion', unitTab: 'minions', kindHint: 'Washable pet', defaultRadius: 16, drawSize: 48, previewColor: P.white, team: 'blue' },
  { id: 'life_house', label: 'Cozy House', spriteKey: 'bldg_house', paletteKind: 'prop', unitTab: 'props', kindHint: 'Clickable building (3 rooms)', defaultRadius: 30, drawSize: 96, previewColor: P.coral, team: 'neutral' },
  { id: 'life_bakery', label: 'Sunny Bakery', spriteKey: 'bldg_bakery', paletteKind: 'prop', unitTab: 'props', kindHint: 'Clickable building (2 rooms)', defaultRadius: 30, drawSize: 96, previewColor: P.gold, team: 'neutral' },
  { id: 'life_petshop', label: 'Bubble Pet Shop', spriteKey: 'bldg_petshop', paletteKind: 'prop', unitTab: 'props', kindHint: 'Clickable building (Pet Spa)', defaultRadius: 30, drawSize: 96, previewColor: P.aqua, team: 'neutral' },
  { id: 'life_sofa', label: 'Plush Sofa', spriteKey: 'prop_sofa', paletteKind: 'prop', unitTab: 'props', kindHint: 'Living room furniture', defaultRadius: 22, drawSize: 72, previewColor: P.coral, team: 'neutral' },
  { id: 'life_bed', label: 'Cozy Bed', spriteKey: 'prop_bed', paletteKind: 'prop', unitTab: 'props', kindHint: 'Bedroom nap spot', defaultRadius: 22, drawSize: 72, previewColor: P.lavender, team: 'neutral' },
  { id: 'life_tub', label: 'Bubble Tub', spriteKey: 'prop_tub', paletteKind: 'prop', unitTab: 'props', kindHint: 'Bathroom tub', defaultRadius: 22, drawSize: 72, previewColor: P.aquaHi, team: 'neutral' },
  { id: 'life_pet_tub', label: 'Pet Spa Tub', spriteKey: 'prop_pet_tub', paletteKind: 'prop', unitTab: 'props', kindHint: 'Pet grooming tub', defaultRadius: 22, drawSize: 72, previewColor: P.mint, team: 'neutral' },
  { id: 'life_oven', label: 'Bakery Oven', spriteKey: 'prop_oven_off', paletteKind: 'prop', unitTab: 'props', kindHint: 'Bake fresh dough', defaultRadius: 20, drawSize: 60, previewColor: P.orange, team: 'neutral' },
  { id: 'life_cake', label: 'Berry Cake', spriteKey: 'prop_cake', paletteKind: 'prop', unitTab: 'props', kindHint: 'Draggable pastry', defaultRadius: 12, drawSize: 36, previewColor: P.pink, team: 'neutral' },
];

// Pack scripts/*.js into scriptsZip
const zip = new JSZip();
const scriptFiles = fs.readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith('.js')).sort();
for (const fname of scriptFiles) {
  zip.file(fname, fs.readFileSync(path.join(SCRIPTS_DIR, fname), 'utf8'));
}
const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
const scriptsZip = `data:application/zip;base64,${zipBuf.toString('base64')}`;

// Compact ASCII terrain grid (16x12 town overview for editor Tiles Mode)
const TILES_X = 16;
const TILES_Y = 12;
const terrain = [
  'gggggggggggggggg',
  'ggfgggfgfggfgggg',
  'gggrrrrrrrrrrrgg',
  'ggrppppppppppgrg',
  'ggprppwppwppprgg',
  'ggprppppppppprgg',
  'ggrppwppppwppgrg',
  'gggrrrrrrrrrrrgg',
  'ggfggfggfggfgggg',
  'gggggwwwwwwggggg',
  'ggggwwwwwwwwgggg',
  'gggggggggggggggg',
];
const props = Array.from({ length: TILES_Y }, () => '.'.repeat(TILES_X));
const debris = Array.from({ length: TILES_Y }, () => '.'.repeat(TILES_X));

const uiFlow = {
  screens: [
    {
      id: 'in_game',
      label: 'Sunny Town',
      category: 'gameplay',
      scope: 'map',
      componentName: 'GameHud.tsx',
      phase: 'PLAYING',
      visible: true,
      x: 520,
      y: 120,
      width: 220,
      height: 88,
      signals: ['pause_pressed', 'options_pressed', 'match_ended'],
      methods: ['start_match', 'resume_match', 'restore_match', 'restart_match'],
      params: {
        hudSyncIntervalMs: 120,
        minimalHud: true,
        hideMinimap: true,
        topActions: 'House,Bakery,Pet Shop',
      },
    },
    {
      id: 'pause_modal',
      label: 'Pause Menu',
      category: 'modal',
      scope: 'map',
      componentName: 'GameHud.tsx',
      phase: 'PAUSED',
      visible: true,
      x: 820,
      y: 80,
      width: 204,
      height: 88,
      signals: ['resume_pressed', 'restart_pressed', 'options_pressed', 'main_menu_pressed'],
      methods: ['open_modal'],
      params: { gamepadScope: 'modal' },
    },
    {
      id: 'game_over_modal',
      label: 'Summary',
      category: 'modal',
      scope: 'map',
      componentName: 'GameHud.tsx',
      phase: 'GAME_OVER',
      visible: true,
      x: 820,
      y: 220,
      width: 204,
      height: 88,
      signals: ['play_again_pressed', 'main_menu_pressed'],
      methods: ['open_modal'],
      params: { gamepadScope: 'modal' },
    },
    {
      id: 'options_modal',
      label: 'Options',
      category: 'modal',
      scope: 'map',
      componentName: 'OptionsModal.tsx',
      phase: 'OPTIONS',
      visible: true,
      x: 1100,
      y: 120,
      width: 204,
      height: 88,
      signals: ['close_pressed'],
      methods: ['open_options'],
      params: { gamepadScope: 'options' },
    },
  ],
  connections: [
    { id: 'c_load', sourceId: 'choose_map', signal: 'map_load', targetId: 'in_game', method: 'start_match', enabled: true },
    { id: 'c_pause', sourceId: 'in_game', signal: 'pause_pressed', targetId: 'pause_modal', method: 'open_modal', enabled: true },
    { id: 'c_opts', sourceId: 'in_game', signal: 'options_pressed', targetId: 'options_modal', method: 'open_options', enabled: true },
    { id: 'c_end', sourceId: 'in_game', signal: 'match_ended', targetId: 'game_over_modal', method: 'open_modal', enabled: true },
    { id: 'c_res', sourceId: 'pause_modal', signal: 'resume_pressed', targetId: 'in_game', method: 'resume_match', enabled: true },
    { id: 'c_rst', sourceId: 'pause_modal', signal: 'restart_pressed', targetId: 'in_game', method: 'restart_match', enabled: true },
    { id: 'c_popts', sourceId: 'pause_modal', signal: 'options_pressed', targetId: 'options_modal', method: 'open_options', enabled: true },
    { id: 'c_pmenu', sourceId: 'pause_modal', signal: 'main_menu_pressed', targetId: 'start_menu', method: 'return_to_menu', enabled: true },
    { id: 'c_again', sourceId: 'game_over_modal', signal: 'play_again_pressed', targetId: 'in_game', method: 'restart_match', enabled: true },
    { id: 'c_gmenu', sourceId: 'game_over_modal', signal: 'main_menu_pressed', targetId: 'start_menu', method: 'return_to_menu', enabled: true },
  ],
};

const mapData = {
  version: 1,
  id: 'sunny-life',
  name: 'Sunny Life',
  description: '16-bit Life Sim town with 3 clickable buildings (House, Bakery, Pet Shop), 6 swipeable 2D rooms, wardrobe dress-up, and character item interactions.',
  thumbSprite: 'life_thumb',
  customSprites: customSpritesObj,
  world: { cellSize: 48, tilesX: TILES_X, tilesY: TILES_Y, width: TILES_X * 48, height: TILES_Y * 48 },
  settings: {
    gameSpeedMultiplier: 1,
    initialMatchTime: 0,
    initialWaveTimer: 999,
    initialHeroGold: 0,
    passiveGoldAmount: 0,
    passiveGoldInterval: 10,
    recallDuration: 3,
    goldMineCaptureTime: 3,
    goldMineCooldown: 99,
    goldMineBonusGold: 0,
    goldMineBonusXp: 0,
    cameraMode: 'follow',
    mirrorAxis: 'diagonal_point',
    allowMouseMove: false,
    allowWasdMove: false,
    physicsEnabled: false,
    gravityEnabled: false,
    gravityStrength: 980,
    jumpImpulse: 420,
    fogOfWar: false,
    fogAutotileSetId: 'fog_auto',
    editGame: false,
  },
  goldMine: { captureRadius: 60, ringRadius: 48 },
  lane: { start: { x: 160, y: 288 }, end: { x: 608, y: 288 }, halfWidth: 160 },
  buildings: {
    fountains: {
      blue: { x: 0, y: 0, radius: 32, pathfindingRadius: 16, deleted: true },
      red: { x: 768, y: 576, radius: 32, pathfindingRadius: 16, deleted: true },
    },
    forges: {
      blue: { x: 0, y: 0, radius: 24, deleted: true },
      red: { x: 768, y: 576, radius: 24, deleted: true },
    },
    towers: {
      blue: { x: 0, y: 0, radius: 24, deleted: true },
      red: { x: 768, y: 576, radius: 24, deleted: true },
    },
    landmarks: [],
  },
  propDrawSizes: {},
  terrainLegend: [
    { character: 'g', id: 'iso_grass_a', pattern: 'random', variants: ['iso_grass_b'] },
    { character: 'f', id: 'iso_flower', pattern: 'random', variants: [] },
    { character: 'r', id: 'iso_road', pattern: 'random', variants: [] },
    { character: 'p', id: 'iso_plaza', pattern: 'random', variants: [] },
    { character: 'w', id: 'iso_water_a', pattern: 'random', variants: ['iso_water_b'] },
  ],
  terrain,
  propsLegend: [],
  props,
  debrisLegend: [],
  debris,
  camps: [],
  paths: [],
  pathfinding: { cellSize: 48, laneBoundaryDistance: 0, heroClearance: 16, enforceLaneBoundary: false },
  actions,
  scriptsZip,
  playerConfigs: {},
  shopItems: [],
  unitsTemplate: {},
  controlBindings: {
    keyboard: [
      { action: 'moveUp', label: 'Cursor Up', group: 'Character Movement', defaultKey: 'arrowup' },
      { action: 'moveDown', label: 'Cursor Down', group: 'Character Movement', defaultKey: 'arrowdown' },
      { action: 'moveLeft', label: 'Prev Room', group: 'Character Movement', defaultKey: 'arrowleft' },
      { action: 'moveRight', label: 'Next Room', group: 'Character Movement', defaultKey: 'arrowright' },
      { action: 'stop', label: 'Close Picker', group: 'Character Movement', defaultKey: 's' },
      { action: 'attackMove', label: 'Tap / Grab', group: 'Combat & Abilities', defaultKey: ' ' },
      { action: 'abilityQ', label: 'House', group: 'Combat & Abilities', defaultKey: '1' },
      { action: 'abilityW', label: 'Bakery', group: 'Combat & Abilities', defaultKey: '2' },
      { action: 'abilityE', label: 'Pet Shop', group: 'Combat & Abilities', defaultKey: '3' },
      { action: 'abilityR', label: 'Town', group: 'Combat & Abilities', defaultKey: 't' },
      { action: 'recall', label: 'Friends', group: 'Interface', defaultKey: 'f' },
      { action: 'shop', label: 'Wardrobe', group: 'Interface', defaultKey: 'c' },
    ],
    gamepad: [
      { action: 'attackMove', label: 'Grab / Tap / Drop', group: 'Combat & Abilities', defaultButton: 0 },
      { action: 'abilityE', label: 'Cancel / Town', group: 'Combat & Abilities', defaultButton: 1 },
      { action: 'abilityQ', label: 'Wardrobe / House', group: 'Combat & Abilities', defaultButton: 2 },
      { action: 'abilityW', label: 'Friends / Bakery', group: 'Combat & Abilities', defaultButton: 3 },
      { action: 'stop', label: 'Previous Room', group: 'Combat & Abilities', defaultButton: 4 },
      { action: 'abilityR', label: 'Next Room', group: 'Combat & Abilities', defaultButton: 5 },
      { action: 'shop', label: 'Drop Item / Pet Shop', group: 'Interface & Utility', defaultButton: 6 },
      { action: 'recall', label: 'Back to Town', group: 'Interface & Utility', defaultButton: 7 },
      { action: 'secondary', label: 'Select / Back', group: 'Interface & Utility', defaultButton: 8 },
      { action: 'pause', label: 'Pause', group: 'Interface & Utility', defaultButton: 9 },
      { action: 'stickLeft', label: 'Left Stick Click', group: 'Interface & Utility', defaultButton: 10 },
      { action: 'stickRight', label: 'Right Stick Click', group: 'Interface & Utility', defaultButton: 11 },
      { action: 'home', label: 'Home / System', group: 'Interface & Utility', defaultButton: 16 },
      { action: 'dpadUp', label: 'Move Cursor Up', group: 'Navigation & D-Pad', defaultButton: 12 },
      { action: 'dpadDown', label: 'Move Cursor Down', group: 'Navigation & D-Pad', defaultButton: 13 },
      { action: 'dpadLeft', label: 'Move Cursor Left', group: 'Navigation & D-Pad', defaultButton: 14 },
      { action: 'dpadRight', label: 'Move Cursor Right', group: 'Navigation & D-Pad', defaultButton: 15 },
    ],
  },
  customUnits,
  audioSamples,
  soundtrack,
  frameAnimations,
  atlasLayout,
  atlasImageDataUrl,
  uiFlow,
  data: {
    backdropColor: '#67c2ff',
    hudBoxes: [
      { id: 'el_hud_life_stats', label: 'Town / Room Stats' },
      { id: 'el_hud_life_utils', label: 'BGM & Reset' },
      { id: 'el_hud_life_emotes', label: 'Emotes' },
      { id: 'el_hud_life_rooms', label: 'Places & Rooms' },
    ],
  },
  proceduralObjects: [
    { id: 'obj_house', itemId: 'life_house', x: 192, y: 264, blocksPathfinding: false },
    { id: 'obj_bakery', itemId: 'life_bakery', x: 384, y: 168, blocksPathfinding: false },
    { id: 'obj_petshop', itemId: 'life_petshop', x: 576, y: 264, blocksPathfinding: false },
    { id: 'obj_mimi', itemId: 'life_mimi', x: 240, y: 312, blocksPathfinding: false },
    { id: 'obj_puppy', itemId: 'life_puppy', x: 528, y: 312, blocksPathfinding: false },
  ],
};

fs.writeFileSync(OUT_MAP, JSON.stringify(mapData));
console.log(
  `Generated Life Sim map!\n` +
  `  PNG: ${OUT_PNG} (${sheetPng.length} bytes, ${SHEET_W}x${SHEET_H})\n` +
  `  Sprites: ${list.length}\n` +
  `  Frame Animations: ${frameAnimations.animations.length}\n` +
  `  Actions: ${actions.length}\n` +
  `  Audio Samples: ${audioSamples.length}\n` +
  `  Soundtrack Notes: ${notes.length}\n` +
  `  Scripts: ${scriptFiles.join(', ')}\n` +
  `  Map JSON: ${OUT_MAP} (${fs.statSync(OUT_MAP).size} bytes)`
);
