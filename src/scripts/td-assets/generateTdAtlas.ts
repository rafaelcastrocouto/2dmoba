import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_AUTOTILE_SETS,
  DEFAULT_SPRITE_GRID_CONFIG,
  getGridSlotMetrics,
  packSpritesFixedGrid,
  SpriteAtlasInputItem,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteGridConfig,
} from '../../game/atlas';
import { encodePng } from '../sprite-collection/pngCodec';
import { SoftwareCanvas } from '../sprite-collection/softwareCanvas';

interface SpriteItem {
  key: string;
  category: SpriteCategory;
  w: number;
  h: number;
  rgba: Uint8Array;
  autotileGroup?: string;
  autotileSlot?: 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br';
}

function makeCanvas(w: number, h: number): SoftwareCanvas {
  return new SoftwareCanvas(w, h);
}

function hash(x: number, y: number, seed = 1): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return v - Math.floor(v);
}

function parseColor(color: string): [number, number, number, number] {
  const s = color.trim().toLowerCase();
  if (s === '#fff' || s === 'white') return [255, 255, 255, 255];
  if (s === '#000' || s === 'black') return [0, 0, 0, 255];
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        255,
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        255,
      ];
    }
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(',').map((p) => Number(p.trim()));
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 ? Math.round(parts[3] * 255) : 255];
  }
  return [255, 255, 255, 255];
}

function px(cv: SoftwareCanvas, x: number, y: number, color: string, w = 1, h = 1): void {
  const [r, g, b, a] = parseColor(color);
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(cv.width, Math.round(x) + Math.round(w));
  const y1 = Math.min(cv.height, Math.round(y) + Math.round(h));
  const data = cv.rgba;
  for (let py = y0; py < y1; py++) {
    for (let pxx = x0; pxx < x1; pxx++) {
      const idx = (py * cv.width + pxx) * 4;
      if (a >= 255) {
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      } else if (a > 0) {
        const sa = a / 255;
        const da = data[idx + 3] / 255;
        const oa = sa + da * (1 - sa);
        data[idx] = Math.round((r * sa + data[idx] * da * (1 - sa)) / oa);
        data[idx + 1] = Math.round((g * sa + data[idx + 1] * da * (1 - sa)) / oa);
        data[idx + 2] = Math.round((b * sa + data[idx + 2] * da * (1 - sa)) / oa);
        data[idx + 3] = Math.round(oa * 255);
      }
    }
  }
}

function blitOver(dst: SoftwareCanvas, src: SoftwareCanvas, dx: number, dy: number): void {
  for (let sy = 0; sy < src.height; sy++) {
    const ty = Math.round(dy + sy);
    if (ty < 0 || ty >= dst.height) continue;
    for (let sx = 0; sx < src.width; sx++) {
      const tx = Math.round(dx + sx);
      if (tx < 0 || tx >= dst.width) continue;
      const si = (sy * src.width + sx) * 4;
      const sa = src.rgba[si + 3] / 255;
      if (sa <= 0) continue;
      const di = (ty * dst.width + tx) * 4;
      const da = dst.rgba[di + 3] / 255;
      const oa = sa + da * (1 - sa);
      dst.rgba[di] = Math.round((src.rgba[si] * sa + dst.rgba[di] * da * (1 - sa)) / oa);
      dst.rgba[di + 1] = Math.round((src.rgba[si + 1] * sa + dst.rgba[di + 1] * da * (1 - sa)) / oa);
      dst.rgba[di + 2] = Math.round((src.rgba[si + 2] * sa + dst.rgba[di + 2] * da * (1 - sa)) / oa);
      dst.rgba[di + 3] = Math.round(oa * 255);
    }
  }
}

function ell(cv: SoftwareCanvas, cxPos: number, cyPos: number, rx: number, ry: number, color: string): void {
  const x0 = Math.floor(cxPos - rx);
  const x1 = Math.ceil(cxPos + rx);
  const y0 = Math.floor(cyPos - ry);
  const y1 = Math.ceil(cyPos + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cxPos) / Math.max(0.5, rx);
      const dy = (y + 0.5 - cyPos) / Math.max(0.5, ry);
      if (dx * dx + dy * dy <= 1) {
        px(cv, x, y, color);
      }
    }
  }
}

function line(cv: SoftwareCanvas, x0: number, y0: number, x1: number, y1: number, color: string, thickness = 1): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    px(cv, Math.round(x - thickness / 2), Math.round(y - thickness / 2), color, thickness, thickness);
  }
}

function outline(cv: SoftwareCanvas, color = '#1b1410'): void {
  const { width, height, rgba } = cv;
  const toPaint: Array<[number, number]> = [];
  const aAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : rgba[(y * width + x) * 4 + 3];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (aAt(x, y) > 10) continue;
      if (aAt(x - 1, y) > 200 || aAt(x + 1, y) > 200 || aAt(x, y - 1) > 200 || aAt(x, y + 1) > 200) {
        toPaint.push([x, y]);
      }
    }
  }
  for (const [x, y] of toPaint) px(cv, x, y, color);
}

// ---------- TERRAIN & PROPS ----------

function drawGrassTile(seed: number, variant = 0): SoftwareCanvas {
  const cv = makeCanvas(32, 32);
  const shades = ['#4e8236', '#568d3b', '#477631', '#609a43'];
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const n = hash(x, y, seed + variant * 13);
      const col = n > 0.86 ? shades[3] : n > 0.56 ? shades[1] : n > 0.2 ? shades[0] : shades[2];
      px(cv, x, y, col);
    }
  }
  // Subtle sunlit grass blades & occasional daisies
  for (let i = 0; i < 6; i++) {
    const gx = Math.floor(hash(i, 2, seed * 7) * 28) + 2;
    const gy = Math.floor(hash(i, 9, seed * 11) * 26) + 3;
    px(cv, gx, gy, '#73b34f');
    px(cv, gx + 1, gy + 1, '#3b6428');
    px(cv, gx, gy + 1, '#4b7e34');
  }
  if (variant === 2) {
    px(cv, 9, 12, '#fff5d1');
    px(cv, 10, 12, '#e4ba67');
    px(cv, 22, 22, '#fff5d1');
    px(cv, 23, 22, '#d97b66');
  } else if (variant === 3) {
    px(cv, 14, 18, '#fde68a');
    px(cv, 13, 18, '#fff8dc');
    px(cv, 15, 18, '#fff8dc');
    px(cv, 14, 17, '#fff8dc');
    px(cv, 14, 19, '#fff8dc');
  }
  return cv;
}

function drawStoneTile(seed: number, variant = 0): SoftwareCanvas {
  const cv = makeCanvas(32, 32);
  const shades = ['#c8b794', '#bfa983', '#d4c5a3', '#a6926e'];
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const n = hash(x, y, seed + variant * 17);
      const col = n > 0.82 ? shades[2] : n > 0.45 ? shades[0] : n > 0.16 ? shades[1] : shades[3];
      px(cv, x, y, col);
    }
  }
  // Subtle cobblestone paving seams
  const seams: Array<[number, number, number, number]> = [
    [2, 5, 11, 8],
    [15, 4, 12, 9],
    [4, 16, 13, 8],
    [19, 15, 10, 10],
  ];
  for (const [sx, sy, sw, sh] of seams) {
    px(cv, sx, sy, '#e0d3b6', sw, 1);
    px(cv, sx, sy + sh - 1, '#96825f', sw, 1);
    px(cv, sx, sy, '#d8cab0', 1, sh - 1);
    px(cv, sx + sw - 1, sy + 1, '#9b8662', 1, sh - 1);
  }
  return cv;
}

function drawStoneAuto(slot: 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br'): SoftwareCanvas {
  const cv = drawStoneTile(40, slot === 'c' ? 1 : 0);
  const top = slot.includes('t');
  const bot = slot.includes('b');
  const left = slot.includes('l');
  const right = slot.includes('r');
  const gEdge = (x: number, y: number) => {
    const n = hash(x, y, 88);
    return n > 0.65 ? '#5b9440' : n > 0.3 ? '#4b7e34' : '#3a6326';
  };
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const n = hash(x, y, 91) * 2.5;
      const inTop = top && y < 6 + n;
      const inBot = bot && y > 25 - n;
      const inLeft = left && x < 6 + n;
      const inRight = right && x > 25 - n;
      if (inTop || inBot || inLeft || inRight) {
        px(cv, x, y, gEdge(x, y));
      } else if (
        (top && y < 8 + n) ||
        (bot && y > 23 - n) ||
        (left && x < 8 + n) ||
        (right && x > 23 - n)
      ) {
        px(cv, x, y, '#85704f');
      }
    }
  }
  return cv;
}

function drawFogAuto(slot: 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br'): SoftwareCanvas {
  const cv = makeCanvas(32, 32);
  px(cv, 0, 0, slot === 'c' ? 'rgba(18, 22, 32, 0.92)' : 'rgba(18, 22, 32, 0.65)', 32, 32);
  return cv;
}

function drawPine(): SoftwareCanvas {
  const cv = makeCanvas(44, 56);
  // Trunk
  px(cv, 19, 39, '#5c3c24', 6, 13);
  px(cv, 20, 39, '#7a5233', 2, 12);
  // 3 layered sunlit conifer tiers
  const tiers: Array<[number, number, number, string, string]> = [
    [39, 17, 15, '#254a24', '#396f2e'],
    [30, 14, 14, '#2b5726', '#468536'],
    [21, 11, 14, '#336529', '#5aa043'],
  ];
  for (const [baseY, halfW, h, dark, light] of tiers) {
    for (let dy = 0; dy < h; dy++) {
      const span = Math.round(((h - dy) / h) * halfW);
      const y = baseY - dy;
      for (let dx = -span; dx <= span; dx++) {
        const col = dx < 0 && dy > h * 0.2 ? light : dx > span * 0.45 ? '#1b381b' : dark;
        px(cv, 22 + dx, y, col);
      }
    }
  }
  outline(cv, '#172315');
  return cv;
}

function drawOakTree(): SoftwareCanvas {
  const cv = makeCanvas(48, 56);
  px(cv, 20, 36, '#5c3c24', 8, 16);
  px(cv, 21, 36, '#7a5233', 3, 15);
  ell(cv, 24, 26, 17, 14, '#264d23');
  ell(cv, 16, 22, 10, 9, '#396f2e');
  ell(cv, 32, 23, 10, 9, '#2e5c27');
  ell(cv, 22, 18, 12, 10, '#4d8f38');
  ell(cv, 18, 15, 7, 5, '#6cb24c');
  outline(cv, '#172315');
  return cv;
}

function drawBoulder(): SoftwareCanvas {
  const cv = makeCanvas(36, 32);
  ell(cv, 18, 19, 14, 10, '#5a6266');
  ell(cv, 16, 16, 11, 7, '#7e888c');
  ell(cv, 13, 13, 6, 4, '#a7b0b4');
  px(cv, 20, 22, '#3d4549', 5, 3);
  outline(cv, '#1f2426');
  return cv;
}

function drawBush(): SoftwareCanvas {
  const cv = makeCanvas(30, 24);
  ell(cv, 15, 14, 11, 7, '#2d5c25');
  ell(cv, 11, 12, 7, 5, '#468536');
  ell(cv, 19, 13, 6, 5, '#3a702d');
  ell(cv, 13, 9, 4, 3, '#69b04a');
  px(cv, 9, 12, '#e1493c', 2, 2);
  px(cv, 17, 11, '#fde047', 2, 2);
  outline(cv, '#162415');
  return cv;
}

function drawRuin(): SoftwareCanvas {
  const cv = makeCanvas(36, 36);
  px(cv, 8, 12, '#7d8078', 8, 20);
  px(cv, 9, 12, '#a7aaa0', 3, 19);
  px(cv, 18, 20, '#72756e', 11, 12);
  px(cv, 19, 20, '#9ea197', 4, 11);
  px(cv, 6, 9, '#b5b8ae', 12, 4);
  px(cv, 8, 28, '#4d7e34', 6, 3);
  outline(cv, '#222420');
  return cv;
}

function drawConcretePad(): SoftwareCanvas {
  const cv = makeCanvas(56, 56);
  // Outer bevel shadow
  ell(cv, 28, 30, 25, 19, '#3e4447');
  // Main weathered concrete platform
  ell(cv, 28, 28, 24, 18, '#8a9296');
  ell(cv, 28, 27, 21, 15, '#a8b0b4');
  // Inner carved slab square
  px(cv, 16, 19, '#7a8286', 24, 16);
  px(cv, 17, 20, '#bfc7ca', 22, 14);
  // Subtle cross-joint lines & corner rivets
  px(cv, 27, 20, '#939b9f', 2, 14);
  px(cv, 17, 26, '#939b9f', 22, 2);
  for (const [rx, ry] of [[19, 22], [35, 22], [19, 31], [35, 31]]) {
    px(cv, rx, ry, '#5e666a', 2, 2);
  }
  // Small green hammer/build emblem hints
  px(cv, 25, 24, '#e4ba67', 6, 2);
  px(cv, 27, 26, '#8d5b34', 2, 5);
  // Grass tufts tucked around concrete base
  px(cv, 6, 33, '#4c8434', 4, 3);
  px(cv, 46, 32, '#4c8434', 4, 3);
  px(cv, 12, 42, '#5e9b41', 5, 2);
  outline(cv, '#252a2c');
  return cv;
}

function drawKingdomGate(): SoftwareCanvas {
  const cv = makeCanvas(84, 104);
  // Base shadow
  ell(cv, 42, 92, 38, 9, '#2a221b');
  // Twin stone side towers
  for (const tx of [6, 56]) {
    px(cv, tx, 28, '#95999c', 22, 62);
    px(cv, tx + 2, 28, '#bcc1c4', 8, 60);
    px(cv, tx + 16, 28, '#6e7377', 6, 60);
    // Battlements
    for (let bx = 0; bx < 22; bx += 6) {
      px(cv, tx + bx, 21, '#c9ced1', 4, 8);
    }
    // Royal blue pointed roof cap
    for (let ry = 0; ry < 14; ry++) {
      const span = Math.round(((14 - ry) / 14) * 12);
      px(cv, tx + 11 - span, 20 - ry, ry % 2 === 0 ? '#2b5ca8' : '#1f4582', span * 2, 1);
    }
    // Pennant flag
    px(cv, tx + 10, 2, '#d4af37', 2, 8);
    px(cv, tx + 12, 3, '#e6b84c', 8, 4);
  }
  // Center gate wall
  px(cv, 26, 40, '#aeb3b6', 32, 50);
  px(cv, 26, 36, '#cbd0d3', 32, 6);
  // Arched dark gateway + iron portcullis
  px(cv, 30, 56, '#1f1916', 24, 34);
  ell(cv, 42, 56, 12, 10, '#1f1916');
  for (let gx = 33; gx <= 51; gx += 4) px(cv, gx, 48, '#555c61', 2, 42);
  for (let gy = 56; gy <= 82; gy += 8) px(cv, 30, gy, '#697176', 24, 2);
  // Royal golden crest above arch
  ell(cv, 42, 44, 6, 5, '#e4ba67');
  ell(cv, 42, 44, 4, 3, '#2b5ca8');
  outline(cv, '#1a1512');
  return cv;
}

function drawBarricade(): SoftwareCanvas {
  const cv = makeCanvas(56, 44);
  // Wooden posts
  px(cv, 8, 12, '#694022', 6, 26);
  px(cv, 42, 12, '#694022', 6, 26);
  px(cv, 25, 16, '#5c371c', 6, 22);
  // Cross beams
  px(cv, 5, 16, '#8f5b34', 46, 7);
  px(cv, 5, 16, '#b37a49', 46, 2);
  px(cv, 5, 27, '#8f5b34', 46, 7);
  px(cv, 5, 27, '#b37a49', 46, 2);
  // Red X sign board
  px(cv, 20, 14, '#c93c2e', 16, 18);
  line(cv, 23, 17, 33, 29, '#fff5db', 2);
  line(cv, 33, 17, 23, 29, '#fff5db', 2);
  outline(cv, '#1b1410');
  return cv;
}

function drawSpawnPortal(): SoftwareCanvas {
  const cv = makeCanvas(48, 56);
  ell(cv, 24, 46, 20, 7, '#211815');
  // Jagged dark stone arch
  px(cv, 6, 16, '#48434a', 10, 32);
  px(cv, 32, 16, '#48434a', 10, 32);
  px(cv, 8, 10, '#5d5761', 32, 10);
  // Crimson cave mouth
  px(cv, 15, 20, '#2a0f12', 18, 28);
  ell(cv, 24, 24, 9, 8, '#3b1318');
  ell(cv, 24, 28, 5, 6, '#7a1f1f');
  // Twin braziers
  px(cv, 9, 26, '#e85d22', 4, 5);
  px(cv, 10, 24, '#fde047', 2, 3);
  px(cv, 35, 26, '#e85d22', 4, 5);
  px(cv, 36, 24, '#fde047', 2, 3);
  outline(cv, '#161114');
  return cv;
}

// ---------- TOWERS (4 Families x 5 Variants = 20 Sprites) ----------

function towerBase(cv: SoftwareCanvas, w = 56, h = 68, tint = '#8d9599'): void {
  ell(cv, w / 2, h - 10, 22, 10, '#44494c');
  ell(cv, w / 2, h - 12, 20, 9, tint);
  ell(cv, w / 2, h - 13, 17, 7, '#b2babd');
}

function drawArrowTower(tier: 1 | 2 | 3 | '4a' | '4b'): SoftwareCanvas {
  const cv = makeCanvas(56, 68);
  towerBase(cv, 56, 68, '#8a8274');
  const is4a = tier === '4a';
  const is4b = tier === '4b';
  const tNum = is4a || is4b ? 4 : tier;
  const height = 22 + tNum * 5 + (is4b ? 5 : 0);
  const topY = 54 - height;

  // Wooden/stone tower shaft
  const shaftW = is4a ? 28 : is4b ? 20 : 22 + tNum;
  const sx = 28 - Math.floor(shaftW / 2);
  px(cv, sx, topY + 10, tNum >= 3 ? '#7c848a' : '#855834', shaftW, height - 8);
  px(cv, sx + 2, topY + 10, tNum >= 3 ? '#a6aeb3' : '#ab7548', Math.floor(shaftW * 0.4), height - 9);
  // Arrow slit window
  px(cv, 26, topY + 20, '#1e1712', 4, 8);

  // Platform deck
  px(cv, 28 - Math.floor(shaftW / 2) - 4, topY + 6, '#6b4528', shaftW + 8, 7);
  px(cv, 28 - Math.floor(shaftW / 2) - 4, topY + 6, '#b98756', shaftW + 8, 2);

  // Roof / Specialty crown
  if (is4a) {
    // Multi-Shot Volley: triple golden-trimmed bow turret!
    px(cv, 10, topY + 2, '#2d6a3e', 36, 7);
    px(cv, 12, topY, '#e4ba67', 32, 3);
    for (const bx of [14, 28, 42]) {
      line(cv, bx - 4, topY + 5, bx + 4, topY + 1, '#f4e3c0', 2);
      px(cv, bx - 1, topY - 4, '#fff5db', 2, 6);
    }
    px(cv, 25, topY - 9, '#e4ba67', 6, 5);
  } else if (is4b) {
    // Sniper Spire: tall crimson pennant & eagle scope
    for (let r = 0; r < 14; ry_check(r), r++) {
      const sp = Math.round(((14 - r) / 14) * 14);
      px(cv, 28 - sp, topY + 6 - r, r % 2 === 0 ? '#9e2a2b' : '#7a1f20', sp * 2, 1);
    }
    px(cv, 27, topY - 14, '#e4ba67', 2, 8);
    px(cv, 29, topY - 13, '#d9483b', 10, 4);
    px(cv, 28, topY + 10, '#f5d27a', 12, 3);
  } else {
    const roofColor = tNum === 1 ? '#5f7e3d' : tNum === 2 ? '#3d7041' : '#2a5a4e';
    const roofHi = tNum === 1 ? '#80a653' : tNum === 2 ? '#5a9c5f' : '#408675';
    const roofH = 9 + tNum * 2;
    for (let r = 0; r < roofH; r++) {
      const sp = Math.round(((roofH - r) / roofH) * (shaftW / 2 + 5));
      px(cv, 28 - sp, topY + 6 - r, r > roofH * 0.4 ? roofHi : roofColor, sp * 2, 1);
    }
    if (tNum >= 2) {
      px(cv, 27, topY + 6 - roofH - 6, '#d4af37', 2, 6);
      px(cv, 29, topY + 6 - roofH - 5, '#e4ba67', 7, 3);
    }
  }
  outline(cv, '#1b1410');
  return cv;
}
function ry_check(_r: number) {}

function drawCannonTower(tier: 1 | 2 | 3 | '4a' | '4b'): SoftwareCanvas {
  const cv = makeCanvas(56, 68);
  towerBase(cv, 56, 68, '#727678');
  const is4a = tier === '4a';
  const is4b = tier === '4b';
  const tNum = is4a || is4b ? 4 : tier;

  // Heavy octagonal bastion base
  const bw = 34 + (is4a ? 6 : 0);
  const bx = 28 - Math.floor(bw / 2);
  px(cv, bx, 34, '#606669', bw, 22);
  px(cv, bx + 2, 34, '#889094', Math.floor(bw * 0.42), 20);
  // Battlement notches
  for (let x = bx; x < bx + bw - 2; x += 7) {
    px(cv, x, 30, '#9fa8ac', 5, 5);
  }
  if (is4a) {
    // Cluster Shell: brass triple mortar barrels
    px(cv, 14, 21, '#3d3f42', 8, 12);
    px(cv, 24, 17, '#2d2f33', 8, 16);
    px(cv, 34, 21, '#3d3f42', 8, 12);
    px(cv, 13, 21, '#e4ba67', 10, 3);
    px(cv, 23, 17, '#e4ba67', 10, 3);
    px(cv, 33, 21, '#e4ba67', 10, 3);
    px(cv, 26, 13, '#f97316', 4, 4);
    px(cv, 27, 14, '#fde047', 2, 2);
  } else if (is4b) {
    // Heavy Howitzer: massive iron barrel with amber glow vents
    px(cv, 20, 14, '#24272a', 16, 20);
    px(cv, 22, 14, '#4c5258', 5, 18);
    px(cv, 18, 12, '#d4af37', 20, 4);
    px(cv, 18, 25, '#d4af37', 20, 3);
    px(cv, 14, 38, '#f97316', 5, 6);
    px(cv, 37, 38, '#f97316', 5, 6);
    px(cv, 15, 39, '#fde047', 3, 4);
    px(cv, 38, 39, '#fde047', 3, 4);
  } else {
    const barrelW = 10 + tNum * 2;
    px(cv, 28 - Math.floor(barrelW / 2), 20 - tNum, '#2d3134', barrelW, 16 + tNum);
    px(cv, 28 - Math.floor(barrelW / 2) + 2, 20 - tNum, '#565d62', 3, 14 + tNum);
    px(cv, 28 - Math.floor(barrelW / 2) - 1, 19 - tNum, '#8c693e', barrelW + 2, 3);
    if (tNum >= 3) {
      px(cv, 28 - Math.floor(barrelW / 2) - 1, 26, '#e4ba67', barrelW + 2, 2);
    }
  }
  outline(cv, '#17181a');
  return cv;
}

function drawIceTower(tier: 1 | 2 | 3 | '4a' | '4b'): SoftwareCanvas {
  const cv = makeCanvas(56, 68);
  towerBase(cv, 56, 68, '#7a92a8');
  const is4a = tier === '4a';
  const is4b = tier === '4b';
  const tNum = is4a || is4b ? 4 : tier;
  const h = 22 + tNum * 4 + (is4b ? 4 : 0);
  const topY = 54 - h;

  // Arcane stone spire
  const sw = 20 + (is4a ? 6 : 0);
  px(cv, 28 - Math.floor(sw / 2), topY + 10, '#5a6d85', sw, h - 8);
  px(cv, 28 - Math.floor(sw / 2) + 2, topY + 10, '#8ba3be', Math.floor(sw * 0.4), h - 9);
  // Rune stripes
  px(cv, 26, topY + 18, '#7dd3fc', 4, 8);

  if (is4a) {
    // Blizzard Pillar: wide floating snowflake crystal crown
    ell(cv, 28, topY + 4, 15, 10, '#0284c7');
    ell(cv, 28, topY + 2, 11, 7, '#38bdf8');
    ell(cv, 28, topY, 6, 4, '#e0f2fe');
    for (const [ox, oy] of [[-12, -4], [12, -4], [0, -10], [-10, 8], [10, 8]]) {
      px(cv, 28 + ox - 1, topY + oy - 1, '#e0f2fe', 3, 3);
    }
  } else if (is4b) {
    // Shatter Lance: tall sharp cobalt prism obelisk
    for (let r = 0; r < 24; r++) {
      const sp = Math.max(1, Math.round(((24 - r) / 24) * 10));
      px(cv, 28 - sp, topY + 10 - r, r > 12 ? '#bae6fd' : r > 5 ? '#38bdf8' : '#0369a1', sp * 2, 1);
    }
    px(cv, 27, topY - 12, '#ffffff', 2, 16);
    px(cv, 15, topY + 6, '#38bdf8', 4, 10);
    px(cv, 37, topY + 6, '#38bdf8', 4, 10);
  } else {
    // Glowing frost crystal orb
    const rad = 6 + tNum * 2;
    ell(cv, 28, topY + 4, rad, rad, '#0284c7');
    ell(cv, 27, topY + 2, rad - 2, rad - 2, '#38bdf8');
    ell(cv, 26, topY + 1, Math.max(2, rad - 5), Math.max(2, rad - 5), '#e0f2fe');
    // Holding stone prongs
    px(cv, 28 - rad - 1, topY + 4, '#cbd5e1', 3, 8);
    px(cv, 28 + rad - 2, topY + 4, '#94a3b8', 3, 8);
  }
  outline(cv, '#121d2b');
  return cv;
}

function drawBarracksTower(tier: 1 | 2 | 3 | '4a' | '4b'): SoftwareCanvas {
  const cv = makeCanvas(56, 68);
  towerBase(cv, 56, 68, '#8a857c');
  const is4a = tier === '4a';
  const is4b = tier === '4b';
  const tNum = is4a || is4b ? 4 : tier;

  const wallCol = is4a ? '#d7dce0' : is4b ? '#5c6166' : tNum >= 2 ? '#9ea5a8' : '#8b6543';
  const wallHi = is4a ? '#f1f5f9' : is4b ? '#858b91' : tNum >= 2 ? '#c4cbd0' : '#b2835a';
  const roofCol = is4a ? '#e4ba67' : is4b ? '#a62c2b' : tNum === 1 ? '#3d6aa3' : tNum === 2 ? '#2c548a' : '#1e4273';

  // Hall body
  px(cv, 10, 28, wallCol, 36, 26);
  px(cv, 12, 28, wallHi, 14, 24);
  // Pitched hall roof / dome
  if (is4a) {
    ell(cv, 28, 25, 18, 12, '#e4ba67');
    ell(cv, 25, 22, 11, 7, '#fde68a');
    px(cv, 27, 8, '#fff8dc', 2, 10);
    px(cv, 23, 11, '#fff8dc', 10, 2);
  } else {
    for (let r = 0; r < 14; r++) {
      const sp = 21 - r;
      px(cv, 28 - sp, 28 - r, r > 7 ? '#d96b6b' : roofCol, sp * 2, 1);
      if (!is4b && r > 7) px(cv, 28 - sp, 28 - r, '#5a8fd1', sp * 2, 1);
    }
    if (is4b) {
      // Twin crossed halberds emblem
      line(cv, 19, 14, 37, 26, '#e2e8f0', 2);
      line(cv, 37, 14, 19, 26, '#e2e8f0', 2);
    }
  }
  // Arched barracks doorway
  px(cv, 22, 39, '#241913', 12, 15);
  ell(cv, 28, 39, 6, 5, '#241913');
  // Shield banner crest
  px(cv, 13, 33, is4a ? '#fde047' : is4b ? '#d9483b' : '#3b82f6', 6, 8);
  px(cv, 37, 33, is4a ? '#fde047' : is4b ? '#d9483b' : '#3b82f6', 6, 8);
  outline(cv, '#1b1612');
  return cv;
}

// ---------- 5 CREEPS (Increasing HP & Silhouette) ----------

function drawGoblin(frame: 1 | 2): SoftwareCanvas {
  const cv = makeCanvas(26, 28);
  const bob = frame === 2 ? -1 : 0;
  // Legs
  px(cv, 9, 20 + bob, '#3f6e26', 3, 5);
  px(cv, 14, 21 - bob, '#3f6e26', 3, 5);
  // Body tunic
  px(cv, 8, 13 + bob, '#6e472b', 10, 8);
  // Green head + pointed ears
  ell(cv, 13, 9 + bob, 6, 5, '#68b03c');
  px(cv, 4, 7 + bob, '#55962e', 4, 3);
  px(cv, 18, 7 + bob, '#55962e', 4, 3);
  // Eyes
  px(cv, 10, 8 + bob, '#fde047', 2, 2);
  px(cv, 15, 8 + bob, '#fde047', 2, 2);
  // Small dagger
  line(cv, 18, 16 + bob, 22, 11 + bob, '#cbd5e1', 2);
  outline(cv, '#141f0f');
  return cv;
}

function drawBandit(frame: 1 | 2): SoftwareCanvas {
  const cv = makeCanvas(30, 32);
  const bob = frame === 2 ? -1 : 0;
  px(cv, 10, 23 + bob, '#332419', 4, 6);
  px(cv, 16, 24 - bob, '#332419', 4, 6);
  // Cloak torso
  px(cv, 9, 13 + bob, '#8f332c', 12, 11);
  px(cv, 10, 13 + bob, '#b3463c', 5, 10);
  // Hooded head
  ell(cv, 15, 9 + bob, 6, 6, '#5c3b2e');
  px(cv, 11, 8 + bob, '#e8be96', 8, 4);
  px(cv, 12, 9 + bob, '#1c1512', 2, 2);
  px(cv, 17, 9 + bob, '#1c1512', 2, 2);
  // Buckler & sword
  ell(cv, 7, 18 + bob, 4, 4, '#8d99a0');
  line(cv, 21, 18 + bob, 26, 10 + bob, '#e2e8f0', 2);
  outline(cv, '#1c1310');
  return cv;
}

function drawOrc(frame: 1 | 2): SoftwareCanvas {
  const cv = makeCanvas(36, 38);
  const bob = frame === 2 ? -1 : 0;
  px(cv, 11, 27 + bob, '#453020', 5, 7);
  px(cv, 20, 28 - bob, '#453020', 5, 7);
  // Broad muscular chest & pauldrons
  px(cv, 8, 13 + bob, '#5a8f3d', 20, 15);
  px(cv, 6, 12 + bob, '#52585c', 8, 6);
  px(cv, 22, 12 + bob, '#52585c', 8, 6);
  // Chest belt
  px(cv, 8, 22 + bob, '#6b4226', 20, 3);
  px(cv, 16, 21 + bob, '#d4af37', 4, 5);
  // Head + tusks
  ell(cv, 18, 9 + bob, 7, 6, '#4d7e34');
  px(cv, 14, 12 + bob, '#fff5db', 2, 3);
  px(cv, 20, 12 + bob, '#fff5db', 2, 3);
  px(cv, 14, 7 + bob, '#ef4444', 2, 2);
  px(cv, 20, 7 + bob, '#ef4444', 2, 2);
  // Heavy cleaver
  px(cv, 27, 8 + bob, '#94a3b8', 5, 16);
  outline(cv, '#141a10');
  return cv;
}

function drawKnight(frame: 1 | 2): SoftwareCanvas {
  const cv = makeCanvas(36, 40);
  const bob = frame === 2 ? -1 : 0;
  px(cv, 12, 29 + bob, '#3f454a', 5, 7);
  px(cv, 19, 30 - bob, '#3f454a', 5, 7);
  // Red cape behind
  px(cv, 9, 15 + bob, '#7f1d1d', 18, 15);
  // Heavy steel plate torso
  px(cv, 10, 14 + bob, '#8f9ba3', 16, 15);
  px(cv, 12, 14 + bob, '#cbd5e1', 6, 13);
  // Visor helmet + plume
  ell(cv, 18, 9 + bob, 6, 6, '#a8b5bd');
  px(cv, 13, 9 + bob, '#1e2428', 10, 2);
  px(cv, 16, 2 + bob, '#dc2626', 4, 4);
  // Tower shield
  px(cv, 5, 16 + bob, '#475569', 8, 13);
  px(cv, 7, 18 + bob, '#e4ba67', 4, 9);
  // Broadsword
  line(cv, 26, 22 + bob, 31, 9 + bob, '#e2e8f0', 3);
  outline(cv, '#14181c');
  return cv;
}

function drawGolem(frame: 1 | 2): SoftwareCanvas {
  const cv = makeCanvas(48, 54);
  const bob = frame === 2 ? -2 : 0;
  // Massive stone legs
  px(cv, 12, 36 + bob, '#5a5f63', 9, 14);
  px(cv, 27, 38 - bob, '#5a5f63', 9, 14);
  // Towering boulder torso
  ell(cv, 24, 24 + bob, 16, 14, '#6b7278');
  ell(cv, 21, 20 + bob, 11, 9, '#919a9f');
  // Huge stone fist arms
  px(cv, 3, 18 + bob, '#575d61', 10, 20);
  px(cv, 35, 18 - bob, '#575d61', 10, 20);
  // Glowing amber molten core
  ell(cv, 24, 24 + bob, 6, 6, '#ea580c');
  ell(cv, 24, 24 + bob, 3, 3, '#fde047');
  // Crowned head ridge + glowing eyes
  px(cv, 15, 7 + bob, '#7c848a', 18, 9);
  px(cv, 18, 11 + bob, '#fde047', 4, 3);
  px(cv, 26, 11 + bob, '#fde047', 4, 3);
  outline(cv, '#181a1c');
  return cv;
}

// ---------- SOLDIERS ----------

function drawSoldier(kind: 'militia' | 'paladin' | 'halberd', frame: 1 | 2): SoftwareCanvas {
  const w = kind === 'militia' ? 26 : 30;
  const h = kind === 'militia' ? 30 : 34;
  const cv = makeCanvas(w, h);
  const cx = Math.floor(w / 2);
  const bob = frame === 2 ? -1 : 0;

  const tunic = kind === 'paladin' ? '#f8fafc' : kind === 'halberd' ? '#b91c1c' : '#2563eb';
  const trim = kind === 'paladin' ? '#e4ba67' : kind === 'halberd' ? '#fde047' : '#cbd5e1';
  const helm = kind === 'paladin' ? '#f5d27a' : '#cbd5e1';

  px(cv, cx - 4, h - 9 + bob, '#334155', 3, 6);
  px(cv, cx + 1, h - 8 - bob, '#334155', 3, 6);
  px(cv, cx - 5, h - 18 + bob, tunic, 10, 10);
  px(cv, cx - 2, h - 18 + bob, trim, 4, 9);
  ell(cv, cx, h - 22 + bob, 5, 5, '#f2cfb0');
  px(cv, cx - 5, h - 27 + bob, helm, 10, 5);
  // Shield
  px(cv, cx - 9, h - 17 + bob, trim, 5, 8);
  // Weapon
  if (kind === 'halberd') {
    line(cv, cx + 5, h - 7 + bob, cx + 9, h - 29 + bob, '#784824', 2);
    px(cv, cx + 6, h - 30 + bob, '#e2e8f0', 5, 6);
  } else if (kind === 'paladin') {
    line(cv, cx + 6, h - 12 + bob, cx + 9, h - 23 + bob, '#d4af37', 2);
    px(cv, cx + 5, h - 25 + bob, '#f8fafc', 7, 5);
  } else {
    line(cv, cx + 6, h - 13 + bob, cx + 9, h - 22 + bob, '#e2e8f0', 2);
  }
  outline(cv, '#141a24');
  return cv;
}

// ---------- PROJECTILES ----------

function drawArrowProj(sniper = false): SoftwareCanvas {
  const cv = makeCanvas(sniper ? 24 : 20, sniper ? 10 : 8);
  const mid = Math.floor(cv.height / 2);
  px(cv, 3, mid - 1, sniper ? '#f5d27a' : '#7a5233', cv.width - 7, 2);
  px(cv, cv.width - 6, mid - 2, sniper ? '#fde047' : '#e2e8f0', 5, 4);
  px(cv, 1, mid - 2, sniper ? '#ef4444' : '#f8fafc', 4, 4);
  outline(cv, '#1b1410');
  return cv;
}

function drawCannonProj(): SoftwareCanvas {
  const cv = makeCanvas(16, 16);
  ell(cv, 8, 8, 6, 6, '#272a2e');
  ell(cv, 6, 6, 2, 2, '#6c757d');
  px(cv, 10, 1, '#fde047', 3, 3);
  px(cv, 11, 2, '#f97316', 2, 2);
  outline(cv, '#111214');
  return cv;
}

function drawIceProj(lance = false): SoftwareCanvas {
  const cv = makeCanvas(lance ? 26 : 18, lance ? 10 : 18);
  if (lance) {
    px(cv, 2, 3, '#0284c7', 16, 4);
    px(cv, 6, 4, '#bae6fd', 16, 2);
    px(cv, 19, 2, '#e0f2fe', 5, 6);
  } else {
    ell(cv, 9, 9, 6, 6, '#0284c7');
    ell(cv, 9, 9, 4, 4, '#38bdf8');
    ell(cv, 8, 8, 2, 2, '#e0f2fe');
  }
  outline(cv, '#0c1c2b');
  return cv;
}

// ---------- UI ICONS (32x32) ----------

function drawIcon(drawBody: (cv: SoftwareCanvas) => void, bg = '#2b221c'): SoftwareCanvas {
  const cv = makeCanvas(32, 32);
  px(cv, 2, 2, bg, 28, 28);
  px(cv, 2, 2, '#63503b', 28, 2);
  px(cv, 2, 28, '#17110d', 28, 2);
  drawBody(cv);
  return cv;
}

function drawThumb(): SoftwareCanvas {
  const cv = makeCanvas(330, 184);
  // Sky & sunlit horizon
  for (let y = 0; y < 56; y++) {
    const col = y < 22 ? '#6fa8dc' : y < 40 ? '#9dc6e8' : '#c8e0c5';
    px(cv, 0, y, col, 330, 1);
  }
  // Rolling sunlit green valley hills
  ell(cv, 70, 88, 120, 48, '#3f7330');
  ell(cv, 240, 84, 140, 50, '#3a6b2b');
  px(cv, 0, 56, '#4f8638', 330, 128);
  for (let y = 56; y < 184; y += 6) {
    for (let x = 0; x < 330; x += 6) {
      const n = hash(x, y, 22);
      if (n > 0.72) px(cv, x, y, '#629d44', 6, 6);
      else if (n < 0.2) px(cv, x, y, '#43732e', 6, 6);
    }
  }
  // Winding limestone road across the pass
  const roadPts: Array<[number, number]> = [
    [0, 118], [45, 112], [95, 92], [148, 96], [190, 126], [240, 124], [286, 102], [330, 102],
  ];
  for (let i = 0; i < roadPts.length - 1; i++) {
    line(cv, roadPts[i][0], roadPts[i][1], roadPts[i + 1][0], roadPts[i + 1][1], '#857152', 26);
    line(cv, roadPts[i][0], roadPts[i][1], roadPts[i + 1][0], roadPts[i + 1][1], '#cbb996', 20);
  }
  // North flank road merging
  line(cv, 60, 56, 110, 68, '#857152', 18);
  line(cv, 60, 56, 110, 68, '#cbb996', 13);
  line(cv, 110, 68, 148, 96, '#857152', 18);
  line(cv, 110, 68, 148, 96, '#cbb996', 13);

  // Pine clusters
  const pine = drawPine();
  for (const [tx, ty] of [[8, 36], [150, 26], [202, 34], [26, 128], [134, 124], [242, 134]]) {
    blitOver(cv, pine, tx, ty);
  }

  // Mini towers along concrete pads
  const arrowT = drawArrowTower('4a');
  const cannonT = drawCannonTower(3);
  const iceT = drawIceTower('4a');
  const gate = drawKingdomGate();
  blitOver(cv, arrowT, 66, 98);
  blitOver(cv, iceT, 148, 30);
  blitOver(cv, cannonT, 198, 66);
  blitOver(cv, gate, 250, 34);

  // Invading creeps marching from left
  const gob = drawGoblin(1);
  const orc = drawOrc(1);
  const golem = drawGolem(1);
  blitOver(cv, gob, 18, 98);
  blitOver(cv, orc, 44, 92);
  blitOver(cv, golem, 122, 68);

  // Crisp vignette border + sunlit title banner
  px(cv, 0, 0, '#1e1712', 330, 3);
  px(cv, 0, 181, '#1e1712', 330, 3);
  px(cv, 0, 0, '#1e1712', 3, 184);
  px(cv, 327, 0, '#1e1712', 3, 184);
  return cv;
}

// ---------- PACK & RENDER ----------

function buildAllItems(): SpriteItem[] {
  const items: SpriteItem[] = [];
  const push = (
    key: string,
    category: SpriteCategory,
    cv: SoftwareCanvas,
    autotileGroup?: string,
    autotileSlot?: SpriteItem['autotileSlot']
  ) => {
    items.push({ key, category, w: cv.width, h: cv.height, rgba: cv.rgba, autotileGroup, autotileSlot });
  };

  // Grass & stone tiles
  push('grass1', 'tiles', drawGrassTile(1, 0));
  push('grass2', 'tiles', drawGrassTile(2, 1));
  push('grass3', 'tiles', drawGrassTile(3, 2));
  push('grass4', 'tiles', drawGrassTile(4, 3));
  push('stone1', 'tiles', drawStoneTile(11, 0));
  push('stone2', 'tiles', drawStoneTile(12, 1));
  push('stone3', 'tiles', drawStoneTile(13, 2));
  push('stone4', 'tiles', drawStoneTile(14, 3));

  const slots: Array<'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br'> = [
    'tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br',
  ];
  for (const s of slots) push(`stone_auto_${s}`, 'auto-tiles', drawStoneAuto(s), 'stone_auto', s);
  for (const s of slots) push(`grass_auto_${s}`, 'auto-tiles', drawGrassTile(50 + slots.indexOf(s), 0), 'grass_auto', s);
  for (const s of slots) push(`fog_auto_${s}`, 'auto-tiles', drawFogAuto(s), 'fog_auto', s);

  // Ground debris
  push('debrisLeaves', 'debris', (() => { const c = makeCanvas(24, 24); px(c, 6, 12, '#6ba844', 4, 3); px(c, 14, 15, '#c9933b', 4, 3); return c; })());
  push('debrisStones', 'debris', (() => { const c = makeCanvas(24, 24); ell(c, 9, 14, 4, 3, '#8f989c'); ell(c, 16, 16, 3, 2, '#b0b8bc'); return c; })());
  push('debrisFlowers', 'debris', (() => { const c = makeCanvas(24, 24); px(c, 7, 10, '#fff5db', 3, 3); px(c, 8, 11, '#e4ba67'); px(c, 16, 15, '#f87171', 3, 3); px(c, 17, 16, '#fde047'); return c; })());

  // Scenery & structures
  push('roPine', 'props', drawPine());
  push('roTree', 'props', drawOakTree());
  push('roBoulder', 'props', drawBoulder());
  push('roBush', 'props', drawBush());
  push('roRuin', 'props', drawRuin());
  push('td_pad_concrete', 'buildings', drawConcretePad());
  push('td_gate_kingdom', 'buildings', drawKingdomGate());
  push('td_barricade', 'buildings', drawBarricade());
  push('td_portal_spawn', 'buildings', drawSpawnPortal());

  // 20 tower sprites
  for (const t of [1, 2, 3, '4a', '4b'] as const) {
    push(`td_arrow_${t}`, 'buildings', drawArrowTower(t));
    push(`td_cannon_${t}`, 'buildings', drawCannonTower(t));
    push(`td_ice_${t}`, 'buildings', drawIceTower(t));
    push(`td_barracks_${t}`, 'buildings', drawBarracksTower(t));
  }

  // 5 creep types x 2 frames
  push('td_creep_goblin', 'minions', drawGoblin(1));
  push('td_creep_goblin_2', 'minions', drawGoblin(2));
  push('td_creep_bandit', 'minions', drawBandit(1));
  push('td_creep_bandit_2', 'minions', drawBandit(2));
  push('td_creep_orc', 'minions', drawOrc(1));
  push('td_creep_orc_2', 'minions', drawOrc(2));
  push('td_creep_knight', 'minions', drawKnight(1));
  push('td_creep_knight_2', 'minions', drawKnight(2));
  push('td_creep_golem', 'neutrals', drawGolem(1));
  push('td_creep_golem_2', 'neutrals', drawGolem(2));

  // 3 soldier tiers x 2 frames
  push('td_soldier_militia', 'heroes', drawSoldier('militia', 1));
  push('td_soldier_militia_2', 'heroes', drawSoldier('militia', 2));
  push('td_soldier_paladin', 'heroes', drawSoldier('paladin', 1));
  push('td_soldier_paladin_2', 'heroes', drawSoldier('paladin', 2));
  push('td_soldier_halberd', 'heroes', drawSoldier('halberd', 1));
  push('td_soldier_halberd_2', 'heroes', drawSoldier('halberd', 2));

  // Projectiles
  push('td_proj_arrow', 'icons', drawArrowProj(false));
  push('td_proj_sniper', 'icons', drawArrowProj(true));
  push('td_proj_cannon', 'icons', drawCannonProj());
  push('td_proj_ice', 'icons', drawIceProj(false));
  push('td_proj_lance', 'icons', drawIceProj(true));

  // UI Icons
  push('td_ico_arrow', 'icons', drawIcon((c) => { line(c, 7, 24, 24, 7, '#e4ba67', 3); px(c, 19, 6, '#fff5db', 6, 3); px(c, 22, 8, '#fff5db', 3, 6); }, '#273a24'));
  push('td_ico_cannon', 'icons', drawIcon((c) => { ell(c, 14, 18, 8, 8, '#3f454a'); px(c, 18, 7, '#fde047', 6, 5); px(c, 19, 8, '#f97316', 4, 3); }, '#38302b'));
  push('td_ico_ice', 'icons', drawIcon((c) => { ell(c, 16, 16, 9, 9, '#0284c7'); ell(c, 16, 15, 6, 6, '#38bdf8'); ell(c, 15, 13, 3, 3, '#e0f2fe'); }, '#1a2a3d'));
  push('td_ico_barracks', 'icons', drawIcon((c) => { px(c, 8, 7, '#cbd5e1', 16, 14); ell(c, 16, 20, 8, 6, '#3b82f6'); px(c, 15, 9, '#e4ba67', 2, 16); px(c, 10, 14, '#e4ba67', 12, 2); }, '#252c38'));

  push('td_ico_multishot', 'icons', drawIcon((c) => {
    line(c, 6, 24, 18, 8, '#fde047', 2);
    line(c, 12, 25, 24, 9, '#fff5db', 2);
    line(c, 18, 25, 26, 14, '#fde047', 2);
  }, '#293c21'));
  push('td_ico_sniper', 'icons', drawIcon((c) => {
    ell(c, 16, 16, 9, 9, '#ef4444');
    ell(c, 16, 16, 6, 6, '#2b1c1c');
    px(c, 15, 5, '#fde047', 2, 22);
    px(c, 5, 15, '#fde047', 22, 2);
  }, '#3a1f1f'));
  push('td_ico_cluster', 'icons', drawIcon((c) => {
    ell(c, 11, 13, 5, 5, '#f97316');
    ell(c, 21, 14, 5, 5, '#ef4444');
    ell(c, 16, 21, 5, 5, '#fde047');
  }, '#3b2419'));
  push('td_ico_howitzer', 'icons', drawIcon((c) => {
    px(c, 9, 10, '#4b5563', 14, 14);
    px(c, 11, 7, '#e4ba67', 10, 4);
    px(c, 13, 18, '#f97316', 6, 4);
  }, '#302b28'));
  push('td_ico_blizzard', 'icons', drawIcon((c) => {
    px(c, 15, 6, '#e0f2fe', 2, 20);
    px(c, 6, 15, '#e0f2fe', 20, 2);
    line(c, 9, 9, 23, 23, '#7dd3fc', 2);
    line(c, 23, 9, 9, 23, '#7dd3fc', 2);
  }, '#152c44'));
  push('td_ico_shatter', 'icons', drawIcon((c) => {
    line(c, 7, 25, 25, 7, '#bae6fd', 4);
    line(c, 8, 24, 24, 8, '#ffffff', 2);
  }, '#12273d'));
  push('td_ico_paladin', 'icons', drawIcon((c) => {
    ell(c, 16, 16, 10, 10, '#e4ba67');
    px(c, 14, 8, '#fff8dc', 4, 16);
    px(c, 9, 13, '#fff8dc', 14, 4);
  }, '#3b331d'));
  push('td_ico_halberd', 'icons', drawIcon((c) => {
    line(c, 7, 25, 23, 9, '#94a3b8', 3);
    px(c, 18, 6, '#ef4444', 7, 7);
    px(c, 19, 7, '#fde047', 4, 4);
  }, '#3a1f1f'));

  push('td_ico_upgrade', 'icons', drawIcon((c) => { px(c, 14, 12, '#86efac', 4, 13); px(c, 9, 12, '#86efac', 14, 4); px(c, 12, 8, '#bbf7d0', 8, 4); px(c, 14, 5, '#ecfdf5', 4, 3); }, '#1f3622'));
  push('td_ico_sell', 'icons', drawIcon((c) => { ell(c, 16, 16, 9, 9, '#d97706'); ell(c, 16, 16, 7, 7, '#fde047'); px(c, 15, 11, '#92400e', 2, 10); }, '#362a18'));
  push('td_ico_rally', 'icons', drawIcon((c) => { px(c, 10, 6, '#d4af37', 2, 20); px(c, 12, 7, '#3b82f6', 12, 8); px(c, 14, 9, '#93c5fd', 7, 3); }, '#1f2838'));
  push('td_ico_wave', 'icons', drawIcon((c) => { ell(c, 16, 16, 9, 9, '#d9483b'); ell(c, 16, 15, 6, 5, '#f5ebd1'); px(c, 12, 14, '#1b1410', 3, 3); px(c, 17, 14, '#1b1410', 3, 3); }, '#3d1c19'));
  push('td_ico_lives', 'icons', drawIcon((c) => { ell(c, 12, 13, 5, 5, '#ef4444'); ell(c, 20, 13, 5, 5, '#ef4444'); for (let y = 0; y < 10; y++) px(c, 7 + y, 16 + y, '#ef4444', 18 - y * 2, 1); }, '#3d1919'));
  push('td_ico_speed', 'icons', drawIcon((c) => { for (let i = 0; i < 8; i++) { px(c, 8 + i, 9 + i, '#fde047', 2, 14 - i * 2); px(c, 16 + i, 9 + i, '#fde047', 2, 14 - i * 2); } }, '#2d281a'));
  push('td_ico_armor', 'icons', drawIcon((c) => { px(c, 8, 7, '#cbd5e1', 16, 12); ell(c, 16, 18, 8, 7, '#94a3b8'); px(c, 14, 9, '#475569', 4, 12); }, '#222831'));
  push('td_ico_slow', 'icons', drawIcon((c) => { px(c, 15, 7, '#7dd3fc', 2, 18); px(c, 7, 15, '#7dd3fc', 18, 2); line(c, 10, 10, 22, 22, '#e0f2fe', 2); line(c, 22, 10, 10, 22, '#e0f2fe', 2); }, '#14263b'));
  push('td_ico_star', 'icons', drawIcon((c) => { ell(c, 16, 16, 5, 5, '#fde047'); px(c, 15, 5, '#fde047', 2, 22); px(c, 5, 15, '#fde047', 22, 2); line(c, 9, 9, 23, 23, '#f59e0b', 2); line(c, 23, 9, 9, 23, '#f59e0b', 2); }, '#362b14'));
  push('td_ico_gold', 'icons', drawIcon((c) => { ell(c, 16, 16, 9, 9, '#b45309'); ell(c, 16, 15, 7, 7, '#fde047'); ell(c, 14, 13, 2, 2, '#fffbeb'); }, '#362b14'));

  // Thumbnail banner (330x184)
  push('td-thumb', 'ui', drawThumb());

  return items;
}

function renderSheet(manifest: SpriteCollectionManifest, itemsMap: Map<string, SpriteItem>): SoftwareCanvas {
  const sheet = new SoftwareCanvas(manifest.sheetWidth, manifest.sheetHeight);
  const cx = sheet.getContext();
  const { cols, cellW, cellH, spacingX, spacingY, padX, padY, showLabels, labelHeight } = manifest.grid;
  const effLabel = showLabels ? labelHeight : 0;
  const stepX = cellW + spacingX;
  const stepY = cellH + effLabel + spacingY;
  const totalRows = Math.max(1, ...manifest.sprites.map((s) => s.row + s.spanRows));
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = padX + c * stepX;
      const gy = padY + r * stepY;
      cx.strokeStyle = 'rgba(120, 96, 72, 0.16)';
      cx.lineWidth = 1;
      cx.strokeRect(gx, gy + effLabel, cellW - 1, cellH - 1);
    }
  }
  for (const entry of manifest.sprites) {
    const item = itemsMap.get(entry.key);
    if (!item) continue;
    const slot = getGridSlotMetrics(entry.col, entry.row, entry.spanCols, entry.spanRows, manifest.grid);
    if (showLabels && effLabel >= 8) {
      sheet.drawText(entry.key.slice(0, Math.max(5, Math.floor((slot.slotW - 2) / 6))), slot.slotX + 1, slot.slotY, '#cbbda4', 1);
    }
    cx.strokeStyle = entry.autotileGroup ? 'rgba(132, 204, 22, 0.55)' : 'rgba(196, 154, 88, 0.45)';
    cx.lineWidth = 1;
    cx.strokeRect(entry.x - 1, entry.y - 1, entry.w + 1, entry.h + 1);
    sheet.blitFrom(item.rgba, item.w, item.h, entry.x, entry.y);
  }
  return sheet;
}

export function generateTdSpriteCollection(): void {
  const items = buildAllItems();
  const map = new Map(items.map((it) => [it.key, it]));
  const atlasInputs: SpriteAtlasInputItem[] = items.map((it) => ({
    key: it.key,
    category: it.category,
    w: it.w,
    h: it.h,
    autotileGroup: it.autotileGroup,
    autotileSlot: it.autotileSlot,
  }));
  const grid: SpriteGridConfig = { ...DEFAULT_SPRITE_GRID_CONFIG, cols: 16 };
  const manifest = packSpritesFixedGrid(atlasInputs, grid, DEFAULT_AUTOTILE_SETS);
  const sheet = renderSheet(manifest, map);
  const pngBuf = encodePng(manifest.sheetWidth, manifest.sheetHeight, sheet.rgba);
  fs.mkdirSync(path.resolve('assets'), { recursive: true });
  fs.writeFileSync(path.resolve('assets/td-sprite-collection.png'), pngBuf);
  fs.writeFileSync(path.resolve('assets/td-sprite-collection.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    `Generated td-sprite-collection: ${manifest.sprites.length} sprites (${manifest.sheetWidth}x${manifest.sheetHeight}, ${Math.round(pngBuf.length / 1024)}KB)`
  );
}

generateTdSpriteCollection();
