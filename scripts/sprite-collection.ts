import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { GENERATED_SPRITES } from '../src/game/generatedSprites';
import {
  populateAllSprites,
  SpriteCanvasContextLike,
  SpriteCanvasLike,
  SpriteCategory,
} from '../src/game/sprites';

export const DEFAULT_COLLECTION_PNG = path.resolve(
  process.cwd(),
  'src/assets/sprite-collection.png'
);
export const DEFAULT_COLLECTION_JSON = path.resolve(
  process.cwd(),
  'src/assets/sprite-collection.json'
);
export const DEFAULT_GENERATED_TS = path.resolve(
  process.cwd(),
  'src/game/generatedSprites.ts'
);

export interface SpriteSheetEntry {
  key: string;
  category: SpriteCategory;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpriteCollectionManifest {
  version: number;
  sheetWidth: number;
  sheetHeight: number;
  sprites: SpriteSheetEntry[];
}

// ============================================================================
// Pure-TypeScript PNG Encoder & Decoder (supports RGBA, RGB, Indexed, Grayscale)
// ============================================================================

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.alloc(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  const crcInput = out.subarray(4, 8 + len);
  out.writeUInt32BE(crc32(crcInput), 8 + len);
  return out;
}

export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // Filter None
    const rowIn = y * stride;
    Buffer.from(rgba.buffer, rgba.byteOffset + rowIn, stride).copy(raw, rowOut + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterScanlines(
  raw: Uint8Array,
  width: number,
  height: number,
  bppBits: number
): Uint8Array {
  const rowBytes = Math.ceil((width * bppBits) / 8);
  const filterStep = Math.max(1, Math.ceil(bppBits / 8));
  const out = new Uint8Array(rowBytes * height);

  for (let y = 0; y < height; y++) {
    const inOff = y * (rowBytes + 1);
    const filter = raw[inOff];
    const outOff = y * rowBytes;

    for (let x = 0; x < rowBytes; x++) {
      const val = raw[inOff + 1 + x];
      const a = x >= filterStep ? out[outOff + x - filterStep] : 0;
      const b = y > 0 ? out[(y - 1) * rowBytes + x] : 0;
      const c = y > 0 && x >= filterStep ? out[(y - 1) * rowBytes + x - filterStep] : 0;

      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;

      out[outOff + x] = recon;
    }
  }
  return out;
}

export function decodePng(buffer: Buffer): { width: number; height: number; rgba: Uint8Array } {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buffer[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatChunks: Buffer[] = [];

  while (offset + 8 <= buffer.length) {
    const len = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    const chunk = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    } else if (type === 'PLTE') {
      palette = new Uint8Array(chunk);
    } else if (type === 'tRNS') {
      trns = new Uint8Array(chunk);
    } else if (type === 'IDAT') {
      idatChunks.push(chunk);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0) throw new Error('Invalid PNG dimensions');
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));

  const channels =
    colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : 4;
  const bppBits = channels * bitDepth;

  const rgba = new Uint8Array(width * height * 4);

  const decodePixelsInto = (
    unfiltered: Uint8Array,
    pw: number,
    ph: number,
    mapCoord: (lx: number, ly: number) => [number, number]
  ) => {
    const rowBytes = Math.ceil((pw * bppBits) / 8);
    for (let ly = 0; ly < ph; ly++) {
      const rowOff = ly * rowBytes;
      for (let lx = 0; lx < pw; lx++) {
        const [gx, gy] = mapCoord(lx, ly);
        const dst = (gy * width + gx) * 4;
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 255;

        if (colorType === 6) {
          const byteStep = bitDepth === 16 ? 8 : 4;
          const idx = rowOff + lx * byteStep;
          const step = bitDepth === 16 ? 2 : 1;
          r = unfiltered[idx];
          g = unfiltered[idx + step];
          b = unfiltered[idx + step * 2];
          a = unfiltered[idx + step * 3];
        } else if (colorType === 2) {
          const byteStep = bitDepth === 16 ? 6 : 3;
          const idx = rowOff + lx * byteStep;
          const step = bitDepth === 16 ? 2 : 1;
          r = unfiltered[idx];
          g = unfiltered[idx + step];
          b = unfiltered[idx + step * 2];
          if (trns && trns.length >= 6) {
            const tr = trns[1];
            const tg = trns[3];
            const tb = trns[5];
            if (r === tr && g === tg && b === tb) a = 0;
          }
        } else if (colorType === 3) {
          let index = 0;
          if (bitDepth === 8) {
            index = unfiltered[rowOff + lx];
          } else {
            const perByte = 8 / bitDepth;
            const bIdx = rowOff + Math.floor(lx / perByte);
            const shift = (perByte - 1 - (lx % perByte)) * bitDepth;
            const mask = (1 << bitDepth) - 1;
            index = (unfiltered[bIdx] >> shift) & mask;
          }
          if (palette && index * 3 + 2 < palette.length) {
            r = palette[index * 3];
            g = palette[index * 3 + 1];
            b = palette[index * 3 + 2];
            a = trns && index < trns.length ? trns[index] : 255;
          }
        } else if (colorType === 0) {
          let v = 0;
          if (bitDepth === 8) v = unfiltered[rowOff + lx];
          else if (bitDepth === 16) v = unfiltered[rowOff + lx * 2];
          else {
            const perByte = 8 / bitDepth;
            const bIdx = rowOff + Math.floor(lx / perByte);
            const shift = (perByte - 1 - (lx % perByte)) * bitDepth;
            const maxVal = (1 << bitDepth) - 1;
            v = Math.round(((unfiltered[bIdx] >> shift) & maxVal) * (255 / maxVal));
          }
          r = g = b = v;
          if (trns && trns.length >= 2 && v === trns[1]) a = 0;
        } else if (colorType === 4) {
          const step = bitDepth === 16 ? 2 : 1;
          const idx = rowOff + lx * step * 2;
          r = g = b = unfiltered[idx];
          a = unfiltered[idx + step];
        }

        rgba[dst] = r;
        rgba[dst + 1] = g;
        rgba[dst + 2] = b;
        rgba[dst + 3] = a;
      }
    }
  };

  if (interlace === 0) {
    const unfiltered = unfilterScanlines(inflated, width, height, bppBits);
    decodePixelsInto(unfiltered, width, height, (x, y) => [x, y]);
  } else {
    // Adam7 de-interlace
    const passes = [
      [0, 0, 8, 8],
      [4, 0, 8, 8],
      [0, 4, 4, 8],
      [2, 0, 4, 4],
      [0, 2, 2, 4],
      [1, 0, 2, 2],
      [0, 1, 1, 2],
    ];
    let inPos = 0;
    for (const [x0, y0, dx, dy] of passes) {
      const pw = Math.ceil((width - x0) / dx);
      const ph = Math.ceil((height - y0) / dy);
      if (pw <= 0 || ph <= 0) continue;
      const rowBytes = Math.ceil((pw * bppBits) / 8);
      const passBytes = (rowBytes + 1) * ph;
      const passSlice = inflated.subarray(inPos, inPos + passBytes);
      inPos += passBytes;
      const unfiltered = unfilterScanlines(passSlice, pw, ph, bppBits);
      decodePixelsInto(unfiltered, pw, ph, (lx, ly) => [x0 + lx * dx, y0 + ly * dy]);
    }
  }

  return { width, height, rgba };
}

// ============================================================================
// Pure-TS Software Canvas2D Implementation for Node.js Asset Rendering
// ============================================================================

const BITMAP_FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function parseCssColor(color: string): [number, number, number, number] {
  const s = color.trim().toLowerCase();
  if (s === '#fff' || s === 'white') return [255, 255, 255, 1];
  if (s === '#000' || s === 'black') return [0, 0, 0, 1];
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        1,
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        1,
      ];
    }
    if (hex.length === 8) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        parseInt(hex.slice(6, 8), 16) / 255,
      ];
    }
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(',').map((p) => Number(p.trim()));
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 ? parts[3] : 1];
  }
  return [255, 255, 255, 1];
}

class SoftwareContext2D implements SpriteCanvasContextLike {
  imageSmoothingEnabled = false;
  fillStyle = '#000000';
  strokeStyle = '#000000';
  lineWidth = 1;
  globalAlpha = 1;
  font = '10px monospace';
  textAlign = 'left';
  textBaseline = 'alphabetic';

  private subpaths: Array<{ pts: Array<[number, number]>; closed: boolean }> = [];

  constructor(private readonly canvas: SoftwareCanvas) {}

  private blend(x: number, y: number, r: number, g: number, b: number, a: number) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || yi < 0 || xi >= this.canvas.width || yi >= this.canvas.height) return;
    const srcA = Math.max(0, Math.min(1, a * this.globalAlpha));
    if (srcA <= 0) return;

    const idx = (yi * this.canvas.width + xi) * 4;
    const dst = this.canvas.rgba;
    if (srcA >= 0.999) {
      dst[idx] = r;
      dst[idx + 1] = g;
      dst[idx + 2] = b;
      dst[idx + 3] = 255;
      return;
    }
    const dstA = dst[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    dst[idx] = Math.round((r * srcA + dst[idx] * dstA * (1 - srcA)) / outA);
    dst[idx + 1] = Math.round((g * srcA + dst[idx + 1] * dstA * (1 - srcA)) / outA);
    dst[idx + 2] = Math.round((b * srcA + dst[idx + 2] * dstA * (1 - srcA)) / outA);
    dst[idx + 3] = Math.round(outA * 255);
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const [r, g, b, a] = parseCssColor(this.fillStyle);
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = Math.round(x + w);
    const y1 = Math.round(y + h);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blend(px, py, r, g, b, a);
      }
    }
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    const [r, g, b, a] = parseCssColor(this.strokeStyle);
    const lw = Math.max(1, Math.round(this.lineWidth));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.floor(x + w);
    const y1 = Math.floor(y + h);
    for (let t = 0; t < lw; t++) {
      for (let px = x0; px <= x1; px++) {
        this.blend(px, y0 + t, r, g, b, a);
        this.blend(px, y1 - t, r, g, b, a);
      }
      for (let py = y0; py <= y1; py++) {
        this.blend(x0 + t, py, r, g, b, a);
        this.blend(x1 - t, py, r, g, b, a);
      }
    }
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.canvas.width, Math.round(x + w));
    const y1 = Math.min(this.canvas.height, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = (py * this.canvas.width + px) * 4;
        this.canvas.rgba[idx] = 0;
        this.canvas.rgba[idx + 1] = 0;
        this.canvas.rgba[idx + 2] = 0;
        this.canvas.rgba[idx + 3] = 0;
      }
    }
  }

  beginPath(): void {
    this.subpaths = [];
  }

  moveTo(x: number, y: number): void {
    this.subpaths.push({ pts: [[x, y]], closed: false });
  }

  lineTo(x: number, y: number): void {
    if (this.subpaths.length === 0) {
      this.subpaths.push({ pts: [[x, y]], closed: false });
    } else {
      this.subpaths[this.subpaths.length - 1].pts.push([x, y]);
    }
  }

  arc(cx: number, cy: number, r: number, start: number, end: number): void {
    this.ellipse(cx, cy, r, r, 0, start, end);
  }

  ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    start: number,
    end: number
  ): void {
    const span = end - start;
    const steps = Math.max(24, Math.ceil(Math.max(rx, ry) * 6));
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const a = start + (span * i) / steps;
      const ex = Math.cos(a) * rx;
      const ey = Math.sin(a) * ry;
      pts.push([cx + ex * cosR - ey * sinR, cy + ex * sinR + ey * cosR]);
    }
    this.subpaths.push({ pts, closed: Math.abs(span) >= Math.PI * 1.99 });
  }

  fill(): void {
    const [r, g, b, a] = parseCssColor(this.fillStyle);
    for (const sp of this.subpaths) {
      const pts = sp.pts;
      if (pts.length < 3) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [px, py] of pts) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(this.canvas.height - 1, Math.ceil(maxY));
      const x0 = Math.max(0, Math.floor(minX));
      const x1 = Math.min(this.canvas.width - 1, Math.ceil(maxX));

      for (let py = y0; py <= y1; py++) {
        const sy = py + 0.5;
        const xs: number[] = [];
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if ((yi > sy) !== (yj > sy)) {
            xs.push(((xj - xi) * (sy - yi)) / (yj - yi) + xi);
          }
        }
        xs.sort((u, v) => u - v);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const sx0 = Math.max(x0, Math.floor(xs[k] + 0.25));
          const sx1 = Math.min(x1, Math.floor(xs[k + 1] - 0.25));
          for (let px = sx0; px <= sx1; px++) {
            this.blend(px, py, r, g, b, a);
          }
        }
      }
    }
  }

  stroke(): void {
    const [r, g, b, a] = parseCssColor(this.strokeStyle);
    const radius = Math.max(0.5, this.lineWidth / 2);
    const stampDisk = (cx: number, cy: number) => {
      const rCeil = Math.ceil(radius);
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          if (dx * dx + dy * dy <= radius * radius + 0.35) {
            this.blend(Math.round(cx + dx), Math.round(cy + dy), r, g, b, a);
          }
        }
      }
    };

    for (const sp of this.subpaths) {
      const pts = sp.pts;
      if (pts.length === 0) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const dist = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(1, Math.ceil(dist * 2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          stampDisk(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        }
      }
    }
  }

  fillText(text: string, x: number, y: number): void {
    const [r, g, b, a] = parseCssColor(this.fillStyle);
    const sizeMatch = this.font.match(/(\d+)px/);
    const pxSize = sizeMatch ? Number(sizeMatch[1]) : 10;
    const scale = Math.max(1, Math.round(pxSize / 7));
    const upper = text.toUpperCase();
    const charW = 5 * scale;
    const gap = scale;
    const totalW = upper.length * charW + Math.max(0, upper.length - 1) * gap;
    const totalH = 7 * scale;

    let startX = x;
    if (this.textAlign === 'center') startX = x - totalW / 2;
    else if (this.textAlign === 'right') startX = x - totalW;

    let startY = y;
    if (this.textBaseline === 'middle') startY = y - totalH / 2;
    else if (this.textBaseline === 'bottom') startY = y - totalH;
    else if (this.textBaseline === 'alphabetic') startY = y - totalH + scale;

    for (let i = 0; i < upper.length; i++) {
      const glyph = BITMAP_FONT_5X7[upper[i]] || BITMAP_FONT_5X7[' '];
      const gx = Math.round(startX + i * (charW + gap));
      const gy = Math.round(startY);
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === '1') {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                this.blend(gx + col * scale + sx, gy + row * scale + sy, r, g, b, a);
              }
            }
          }
        }
      }
    }
  }
}

export class SoftwareCanvas implements SpriteCanvasLike {
  rgba: Uint8Array;
  private ctx: SoftwareContext2D;

  constructor(public width: number, public height: number) {
    this.rgba = new Uint8Array(width * height * 4);
    this.ctx = new SoftwareContext2D(this);
  }

  getContext(): SpriteCanvasContextLike {
    return this.ctx;
  }

  blitFrom(src: Uint8Array, sw: number, sh: number, dx: number, dy: number) {
    for (let y = 0; y < sh; y++) {
      const ty = dy + y;
      if (ty < 0 || ty >= this.height) continue;
      for (let x = 0; x < sw; x++) {
        const tx = dx + x;
        if (tx < 0 || tx >= this.width) continue;
        const sIdx = (y * sw + x) * 4;
        const dIdx = (ty * this.width + tx) * 4;
        this.rgba[dIdx] = src[sIdx];
        this.rgba[dIdx + 1] = src[sIdx + 1];
        this.rgba[dIdx + 2] = src[sIdx + 2];
        this.rgba[dIdx + 3] = src[sIdx + 3];
      }
    }
  }

  drawText(text: string, x: number, y: number, color: string, scale = 1) {
    this.ctx.fillStyle = color;
    this.ctx.font = `${7 * scale}px monospace`;
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'top';
    this.ctx.fillText(text, x, y);
  }
}

// ============================================================================
// Function 1: Copy all artwork (game + UI + HUD) into a single sprite sheet
// ============================================================================

function wrapSpriteKey(key: string, maxChars: number): string[] {
  // Split on underscores and camelCase boundaries so wrapped labels stay legible
  const rawSegments = key.split('_');
  const tokens: string[] = [];
  rawSegments.forEach((seg, segIdx) => {
    const camelParts = seg.match(/[A-Z]+(?=[A-Z][a-z]|$)|[A-Z]?[a-z0-9]+|[A-Z0-9]+/g) || [seg];
    camelParts.forEach((part, partIdx) => {
      const suffix = segIdx < rawSegments.length - 1 && partIdx === camelParts.length - 1 ? '_' : '';
      tokens.push(part + suffix);
    });
  });

  const lines: string[] = [];
  let current = '';

  for (const tok of tokens) {
    if (tok.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < tok.length; i += maxChars) {
        const slice = tok.slice(i, i + maxChars);
        if (slice.length === maxChars && i + maxChars < tok.length) {
          lines.push(slice);
        } else {
          current = slice;
        }
      }
      continue;
    }

    if (!current) {
      current = tok;
    } else if (current.length + tok.length <= maxChars) {
      current += tok;
    } else {
      lines.push(current);
      current = tok;
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [key];
}

export function exportSpriteCollection(
  outputImagePath = DEFAULT_COLLECTION_PNG,
  manifestPath = DEFAULT_COLLECTION_JSON,
  fresh = false
): SpriteCollectionManifest {
  const spritesMap = new Map<
    string,
    { key: string; category: SpriteCategory; w: number; h: number; rgba: Uint8Array }
  >();

  populateAllSprites(
    (w, h) => new SoftwareCanvas(w, h),
    (key, category, cv) => {
      let w = cv.width;
      let h = cv.height;
      let rgba = cv.rgba;

      // Preserve any previously imported custom edits from generatedSprites.ts unless fresh=true
      const override = fresh ? undefined : GENERATED_SPRITES[key];
      if (override && override.dataUrl.startsWith('data:image/png;base64,')) {
        const b64 = override.dataUrl.slice('data:image/png;base64,'.length);
        const decoded = decodePng(Buffer.from(b64, 'base64'));
        w = decoded.width;
        h = decoded.height;
        rgba = decoded.rgba;
      }

      spritesMap.set(key, { key, category, w, h, rgba });
    }
  );

  const categories: SpriteCategory[] = [
    'Terrain & Forest',
    'Structures & Creeps',
    'Champions & Portraits',
    'Minions, Projectiles & Icons',
    'UI & HUD',
  ];

  const GRID_COLS = 18;
  const colW = 70;
  const padX = 12;
  const sheetWidth = padX * 2 + GRID_COLS * colW; // 1284px
  const rowGap = 6;
  const sectionHeaderHeight = 18;
  const sectionGap = 10;
  const lineHeight = 8;
  const labelTopPad = 2;
  const labelBottomGap = 3;

  interface GridSpriteMeta {
    key: string;
    category: SpriteCategory;
    w: number;
    h: number;
    spanCols: number;
    lines: string[];
  }

  const toGridMeta = (item: {
    key: string;
    category: SpriteCategory;
    w: number;
    h: number;
  }): GridSpriteMeta => {
    // Allow 2px border + 2px horizontal safety inside grid span
    const spanCols = Math.min(GRID_COLS, Math.max(1, Math.ceil((item.w + 4) / colW)));
    const maxChars = Math.max(10, Math.floor((spanCols * colW - 4) / 6));
    const lines = wrapSpriteKey(item.key, maxChars);
    return {
      key: item.key,
      category: item.category,
      w: item.w,
      h: item.h,
      spanCols,
      lines,
    };
  };

  // Partition a list of sprites sequentially into grid rows up to maxCols columns wide
  const packGridRows = (items: GridSpriteMeta[], maxCols: number): GridSpriteMeta[][] => {
    const rows: GridSpriteMeta[][] = [];
    let currentRow: GridSpriteMeta[] = [];
    let usedCols = 0;
    for (const item of items) {
      if (currentRow.length > 0 && usedCols + item.spanCols > maxCols) {
        rows.push(currentRow);
        currentRow = [];
        usedCols = 0;
      }
      currentRow.push(item);
      usedCols += item.spanCols;
    }
    if (currentRow.length > 0) rows.push(currentRow);
    return rows;
  };

  // Explicit ordering within each category so identical units, frames, and portraits stay neighbors
  const buildCategoryRows = (
    cat: SpriteCategory,
    rawItems: Array<{ key: string; category: SpriteCategory; w: number; h: number }>
  ): { rows: GridSpriteMeta[][]; banner?: GridSpriteMeta } => {
    const byKey = new Map(rawItems.map((item) => [item.key, item]));
    const consumed = new Set<string>();
    const takeKeys = (keys: string[]): GridSpriteMeta[] => {
      const list: GridSpriteMeta[] = [];
      for (const k of keys) {
        const item = byKey.get(k);
        if (item && !consumed.has(k)) {
          consumed.add(k);
          list.push(toGridMeta(item));
        }
      }
      return list;
    };
    const takeRemaining = (): GridSpriteMeta[] =>
      rawItems.filter((item) => !consumed.has(item.key)).map((item) => {
        consumed.add(item.key);
        return toGridMeta(item);
      });

    if (cat === 'Structures & Creeps') {
      const structures = takeKeys([
        'fountainblue',
        'fountainred',
        'towerblue',
        'towerred',
        'forgeblue',
        'forgered',
        'goldMine',
        'buildingWatchtower',
      ]);
      const creeps = takeKeys([
        'creep_wolf',
        'creep_wolf_idle2',
        'creep_wolf_atk1',
        'creep_wolf_atk2',
        'creep_snake',
        'creep_snake_idle2',
        'creep_snake_atk1',
        'creep_snake_atk2',
        'creep_lion',
        'creep_lion_idle2',
        'creep_lion_atk1',
        'creep_lion_atk2',
      ]);
      const rest = takeRemaining();
      return {
        rows: [
          ...packGridRows(structures, GRID_COLS),
          ...packGridRows([...creeps, ...rest], GRID_COLS),
        ],
      };
    }

    if (cat === 'Champions & Portraits') {
      const ordered: GridSpriteMeta[] = [];
      for (const hero of ['heracles', 'artemis', 'hades', 'dionysus']) {
        for (const team of ['blue', 'red']) {
          ordered.push(
            ...takeKeys([
              `hero_${hero}_${team}_1`,
              `hero_${hero}_${team}_idle2`,
              `hero_${hero}_${team}_atk1`,
              `hero_${hero}_${team}_atk2`,
            ])
          );
        }
        ordered.push(...takeKeys([`portrait_${hero}`]));
      }
      ordered.push(...takeRemaining());
      return { rows: packGridRows(ordered, GRID_COLS) };
    }

    if (cat === 'Minions, Projectiles & Icons') {
      const minions = takeKeys([
        'minion_melee_blue',
        'minion_melee_blue_idle2',
        'minion_melee_blue_atk1',
        'minion_melee_blue_atk2',
        'minion_melee_red',
        'minion_melee_red_idle2',
        'minion_melee_red_atk1',
        'minion_melee_red_atk2',
        'minion_ranged_blue',
        'minion_ranged_blue_idle2',
        'minion_ranged_blue_atk1',
        'minion_ranged_blue_atk2',
        'minion_ranged_red',
        'minion_ranged_red_idle2',
        'minion_ranged_red_atk1',
        'minion_ranged_red_atk2',
      ]);
      const projectilesAndItems = takeKeys([
        'arrowSilver',
        'arrowMoonshot',
        'orbBlue',
        'orbRed',
        'orbPurple',
        'trapGrove',
        'goldCoin',
        'icon_boots',
        'icon_sword',
        'icon_shield',
        'icon_lyre',
        'icon_trident',
        'icon_hourglass',
        'icon_fleece',
        'icon_thunderbolt',
      ]);
      const heroSkillIcons = takeKeys([
        'icon_heracles_Q',
        'icon_heracles_W',
        'icon_heracles_E',
        'icon_heracles_R',
        'icon_artemis_Q',
        'icon_artemis_W',
        'icon_artemis_E',
        'icon_artemis_R',
        'icon_hades_Q',
        'icon_hades_W',
        'icon_hades_E',
        'icon_hades_R',
        'icon_dionysus_Q',
        'icon_dionysus_W',
        'icon_dionysus_E',
        'icon_dionysus_R',
      ]);
      const rest = takeRemaining();
      return {
        rows: [
          ...packGridRows(minions, GRID_COLS),
          ...packGridRows(projectilesAndItems, GRID_COLS),
          ...packGridRows([...heroSkillIcons, ...rest], GRID_COLS),
        ],
      };
    }

    if (cat === 'UI & HUD') {
      const diorama = byKey.get('ui_diorama_bg');
      let banner: GridSpriteMeta | undefined;
      if (diorama) {
        consumed.add('ui_diorama_bg');
        banner = toGridMeta(diorama);
      }
      const ordered = takeRemaining();
      return { rows: [], banner, ...({ uiItems: ordered } as { uiItems: GridSpriteMeta[] }) };
    }

    return { rows: packGridRows(takeRemaining(), GRID_COLS) };
  };

  const entries: SpriteSheetEntry[] = [];
  const itemLayoutMap = new Map<string, { lines: string[]; labelX: number }>();
  const sectionHeaders: Array<{ title: string; y: number }> = [];

  const placeGridRow = (row: GridSpriteMeta[], startCol: number, rowTopY: number): number => {
    const maxLabelLines = Math.max(...row.map((r) => r.lines.length));
    const rowLabelBlockH = labelTopPad + maxLabelLines * lineHeight + labelBottomGap;
    const rowMaxSpriteH = Math.max(...row.map((r) => r.h));

    let colCursor = startCol;
    for (const item of row) {
      const cellX = padX + colCursor * colW;
      const cellSpanW = item.spanCols * colW;
      const spriteX = cellX + Math.floor((cellSpanW - item.w) / 2);
      const spriteY = rowTopY + rowLabelBlockH;

      entries.push({
        key: item.key,
        category: item.category,
        x: spriteX,
        y: spriteY,
        w: item.w,
        h: item.h,
      });
      itemLayoutMap.set(item.key, {
        lines: item.lines,
        labelX: cellX + 2,
      });
      colCursor += item.spanCols;
    }

    return rowLabelBlockH + rowMaxSpriteH + rowGap;
  };

  let cursorY = 10;
  for (const cat of categories) {
    const rawItems = Array.from(spritesMap.values()).filter((s) => s.category === cat);
    if (rawItems.length === 0) continue;

    sectionHeaders.push({ title: cat.toUpperCase(), y: cursorY });
    cursorY += sectionHeaderHeight + 4;

    if (cat === 'UI & HUD') {
      const built = buildCategoryRows(cat, rawItems) as {
        rows: GridSpriteMeta[][];
        banner?: GridSpriteMeta;
        uiItems?: GridSpriteMeta[];
      };
      const uiItems = built.uiItems ?? [];
      if (built.banner && built.banner.spanCols < GRID_COLS) {
        const banner = built.banner;
        const bannerUsedH = placeGridRow([banner], 0, cursorY);
        const bannerBottomY = cursorY + bannerUsedH;
        const rightStartCol = banner.spanCols;
        const rightCols = GRID_COLS - rightStartCol;

        let rightY = cursorY;
        const overflowItems: GridSpriteMeta[] = [];
        let itemIdx = 0;

        // Pack rows beside the diorama banner until reaching its height
        while (itemIdx < uiItems.length && rightY < bannerBottomY - rowGap) {
          const row: GridSpriteMeta[] = [];
          let usedCols = 0;
          while (itemIdx < uiItems.length && usedCols + uiItems[itemIdx].spanCols <= rightCols) {
            row.push(uiItems[itemIdx]);
            usedCols += uiItems[itemIdx].spanCols;
            itemIdx++;
          }
          if (row.length === 0) break;
          rightY += placeGridRow(row, rightStartCol, rightY);
        }
        while (itemIdx < uiItems.length) {
          overflowItems.push(uiItems[itemIdx++]);
        }

        cursorY = Math.max(bannerBottomY, rightY);
        if (overflowItems.length > 0) {
          for (const row of packGridRows(overflowItems, GRID_COLS)) {
            cursorY += placeGridRow(row, 0, cursorY);
          }
        }
      } else {
        const allItems = built.banner ? [built.banner, ...uiItems] : uiItems;
        for (const row of packGridRows(allItems, GRID_COLS)) {
          cursorY += placeGridRow(row, 0, cursorY);
        }
      }
      cursorY += sectionGap - rowGap;
      continue;
    }

    const { rows } = buildCategoryRows(cat, rawItems);
    for (const row of rows) {
      cursorY += placeGridRow(row, 0, cursorY);
    }

    cursorY += sectionGap - rowGap;
  }

  const usedHeight = cursorY + 8;
  const sheetHeight = usedHeight;
  const sheet = new SoftwareCanvas(sheetWidth, sheetHeight);
  const cx = sheet.getContext();

  // Draw section headers & subtle external cell guides (leaving sprite interiors transparent!)
  for (const hdr of sectionHeaders) {
    cx.fillStyle = '#1b1722';
    cx.fillRect(8, hdr.y, sheetWidth - 16, 15);
    cx.fillStyle = '#c49a58';
    cx.fillRect(8, hdr.y + 14, sheetWidth - 16, 1);
    sheet.drawText(hdr.title, 14, hdr.y + 4, '#fde08a', 1);
  }

  for (const entry of entries) {
    const item = spritesMap.get(entry.key)!;
    const layout = itemLayoutMap.get(entry.key) ?? { lines: [entry.key], labelX: entry.x - 1 };
    const lines = layout.lines;
    // Draw wrapped label lines bottom-aligned strictly above the 1px guide border at entry.y - 1
    for (let li = 0; li < lines.length; li++) {
      const lineY = entry.y - labelBottomGap - (lines.length - li) * lineHeight;
      sheet.drawText(lines[li], layout.labelX, lineY, '#cbbda4', 1);
    }
    // 1px guide border strictly outside [x, x+w) x [y, y+h)
    cx.strokeStyle = 'rgba(196, 154, 88, 0.55)';
    cx.lineWidth = 1;
    cx.strokeRect(entry.x - 1, entry.y - 1, entry.w + 1, entry.h + 1);
    // Blit exact sprite pixels inside [x, y, w, h]
    sheet.blitFrom(item.rgba, item.w, item.h, entry.x, entry.y);
  }

  fs.mkdirSync(path.dirname(outputImagePath), { recursive: true });
  fs.writeFileSync(outputImagePath, encodePng(sheetWidth, sheetHeight, sheet.rgba));

  const manifest: SpriteCollectionManifest = {
    version: 1,
    sheetWidth,
    sheetHeight,
    sprites: entries,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(
    `Exported ${entries.length} sprites (${sheetWidth}x${sheetHeight}, used height ${usedHeight}px) -> ${path.relative(
      process.cwd(),
      outputImagePath
    )}`
  );
  return manifest;
}

// ============================================================================
// Function 2: Update all assets in code from the edited sprite collection image
// ============================================================================

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function edgeIsGuideRemnant(
  decoded: { width: number; height: number; rgba: Uint8Array },
  coords: Array<[number, number]>
): boolean {
  if (coords.length < 4) return false;
  let maxA = 0;
  let guideLike = 0;
  for (const [x, y] of coords) {
    const a = decoded.rgba[(y * decoded.width + x) * 4 + 3];
    if (a > maxA) maxA = a;
    if (a >= 18 && a <= 120) guideLike++;
  }
  const firstA = decoded.rgba[(coords[0][1] * decoded.width + coords[0][0]) * 4 + 3];
  const lastA =
    decoded.rgba[(coords[coords.length - 1][1] * decoded.width + coords[coords.length - 1][0]) * 4 + 3];
  return maxA <= 125 && guideLike >= Math.ceil(coords.length * 0.55) && firstA >= 16 && lastA >= 16;
}

function extractResampledSprite(
  decoded: { width: number; height: number; rgba: Uint8Array },
  entry: SpriteSheetEntry,
  sx: number,
  sy: number
): Uint8Array {
  const out = new Uint8Array(entry.w * entry.h * 4);

  // Detect whether this sprite is full-bleed opaque (terrain tiles, portraits, icons, solid UI panels/bars)
  const coreX0 = clampInt(Math.ceil((entry.x + 1.2) * sx), 0, decoded.width - 1);
  const coreX1 = clampInt(Math.floor((entry.x + entry.w - 1.2) * sx), coreX0, decoded.width - 1);
  const coreY0 = clampInt(Math.ceil((entry.y + 1.2) * sy), 0, decoded.height - 1);
  const coreY1 = clampInt(Math.floor((entry.y + entry.h - 1.2) * sy), coreY0, decoded.height - 1);

  let coreMinA = 255;
  for (let y = coreY0; y <= coreY1; y++) {
    for (let x = coreX0; x <= coreX1; x++) {
      const a = decoded.rgba[(y * decoded.width + x) * 4 + 3];
      if (a < coreMinA) coreMinA = a;
    }
  }
  const isOpaque = coreMinA >= 200;

  let bx0: number;
  let bx1: number;
  let by0: number;
  let by1: number;

  if (isOpaque) {
    // Full-bleed tiles/panels: stay strictly inside the gold guide border and lock alpha to 255 for seamless tiling
    bx0 = clampInt(Math.ceil((entry.x + 1.05) * sx), 0, decoded.width - 1);
    bx1 = clampInt(Math.floor((entry.x + entry.w - 1.05) * sx), bx0, decoded.width - 1);
    by0 = clampInt(Math.ceil((entry.y + 1.05) * sy), 0, decoded.height - 1);
    by1 = clampInt(Math.floor((entry.y + entry.h - 1.05) * sy), by0, decoded.height - 1);
  } else {
    // Transparent cutouts: frame inside the external guide lines and trim any guide-border bleed on outer edges
    bx0 = clampInt(Math.round((entry.x + 0.85) * sx), 0, decoded.width - 1);
    bx1 = clampInt(Math.floor((entry.x + entry.w - 0.85) * sx), bx0, decoded.width - 1);
    by0 = clampInt(Math.round((entry.y + 0.85) * sy), 0, decoded.height - 1);
    by1 = clampInt(Math.floor((entry.y + entry.h - 0.85) * sy), by0, decoded.height - 1);

    if (by1 - by0 >= 4) {
      const topRow: Array<[number, number]> = [];
      const botRow: Array<[number, number]> = [];
      for (let x = bx0; x <= bx1; x++) {
        topRow.push([x, by0]);
        botRow.push([x, by1]);
      }
      if (edgeIsGuideRemnant(decoded, topRow)) by0++;
      if (edgeIsGuideRemnant(decoded, botRow)) by1--;
    }
    if (bx1 - bx0 >= 4) {
      const leftCol: Array<[number, number]> = [];
      const rightCol: Array<[number, number]> = [];
      for (let y = by0; y <= by1; y++) {
        leftCol.push([bx0, y]);
        rightCol.push([bx1, y]);
      }
      if (edgeIsGuideRemnant(decoded, leftCol)) bx0++;
      if (edgeIsGuideRemnant(decoded, rightCol)) bx1--;
    }
  }

  for (let ty = 0; ty < entry.h; ty++) {
    const v = entry.h > 1 ? ty / (entry.h - 1) : 0.5;
    const py = clampInt(Math.round(by0 + v * (by1 - by0)), by0, by1);
    for (let tx = 0; tx < entry.w; tx++) {
      const u = entry.w > 1 ? tx / (entry.w - 1) : 0.5;
      const px = clampInt(Math.round(bx0 + u * (bx1 - bx0)), bx0, bx1);
      const sIdx = (py * decoded.width + px) * 4;
      const dIdx = (ty * entry.w + tx) * 4;
      let r = decoded.rgba[sIdx];
      let g = decoded.rgba[sIdx + 1];
      let b = decoded.rgba[sIdx + 2];
      let a = decoded.rgba[sIdx + 3];

      if (isOpaque) {
        a = 255;
      } else if (a <= 28) {
        r = 0;
        g = 0;
        b = 0;
        a = 0;
      }

      out[dIdx] = r;
      out[dIdx + 1] = g;
      out[dIdx + 2] = b;
      out[dIdx + 3] = a;
    }
  }

  // Strip isolated low-alpha edge halo speckles that sit disconnected on the outer box boundary
  if (!isOpaque && entry.w >= 4 && entry.h >= 4) {
    const alphaAt = (x: number, y: number) => out[(y * entry.w + x) * 4 + 3];
    const clearAt = (x: number, y: number) => {
      const i = (y * entry.w + x) * 4;
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    };
    for (let tx = 0; tx < entry.w; tx++) {
      if (alphaAt(tx, 0) > 0 && alphaAt(tx, 0) < 105 && alphaAt(tx, 1) === 0) clearAt(tx, 0);
      const by = entry.h - 1;
      if (alphaAt(tx, by) > 0 && alphaAt(tx, by) < 105 && alphaAt(tx, by - 1) === 0) clearAt(tx, by);
    }
    for (let ty = 0; ty < entry.h; ty++) {
      if (alphaAt(0, ty) > 0 && alphaAt(0, ty) < 105 && alphaAt(1, ty) === 0) clearAt(0, ty);
      const rx = entry.w - 1;
      if (alphaAt(rx, ty) > 0 && alphaAt(rx, ty) < 105 && alphaAt(rx - 1, ty) === 0) clearAt(rx, ty);
    }
  }

  return out;
}

export function updateAssetsFromSpriteCollection(
  inputImagePath = DEFAULT_COLLECTION_PNG,
  manifestPath = DEFAULT_COLLECTION_JSON,
  generatedTsPath = DEFAULT_GENERATED_TS
): number {
  if (!fs.existsSync(inputImagePath)) {
    throw new Error(`Sprite collection image not found: ${inputImagePath}`);
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Sprite collection manifest not found: ${manifestPath}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SpriteCollectionManifest;
  const decoded = decodePng(fs.readFileSync(inputImagePath));
  const scaled = decoded.width !== manifest.sheetWidth || decoded.height !== manifest.sheetHeight;
  const sx = decoded.width / manifest.sheetWidth;
  const sy = decoded.height / manifest.sheetHeight;

  if (scaled) {
    console.log(
      `Scaling sprite extraction from ${decoded.width}x${decoded.height} -> manifest ${manifest.sheetWidth}x${manifest.sheetHeight}`
    );
  }

  const lines: string[] = [
    '// Auto-generated by `scripts/sprite-collection.ts` (`updateAssetsFromSpriteCollection`).',
    '// Edit `src/assets/sprite-collection.png` in any external pixel/image editor,',
    '// then run `npm run sprites:update` to update all assets in code.',
    '',
    'export interface GeneratedSpriteEntry {',
    '  w: number;',
    '  h: number;',
    '  dataUrl: string;',
    '}',
    '',
    'export const GENERATED_SPRITES: Record<string, GeneratedSpriteEntry> = {',
  ];

  let count = 0;
  for (const entry of manifest.sprites) {
    let sliceRgba: Uint8Array;
    if (scaled) {
      sliceRgba = extractResampledSprite(decoded, entry, sx, sy);
    } else {
      sliceRgba = new Uint8Array(entry.w * entry.h * 4);
      for (let syPx = 0; syPx < entry.h; syPx++) {
        const gy = entry.y + syPx;
        if (gy < 0 || gy >= decoded.height) continue;
        for (let sxPx = 0; sxPx < entry.w; sxPx++) {
          const gx = entry.x + sxPx;
          if (gx < 0 || gx >= decoded.width) continue;
          const sIdx = (gy * decoded.width + gx) * 4;
          const dIdx = (syPx * entry.w + sxPx) * 4;
          sliceRgba[dIdx] = decoded.rgba[sIdx];
          sliceRgba[dIdx + 1] = decoded.rgba[sIdx + 1];
          sliceRgba[dIdx + 2] = decoded.rgba[sIdx + 2];
          sliceRgba[dIdx + 3] = decoded.rgba[sIdx + 3];
        }
      }
    }

    const pngBuf = encodePng(entry.w, entry.h, sliceRgba);
    const dataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;
    lines.push(
      `  ${JSON.stringify(entry.key)}: { w: ${entry.w}, h: ${entry.h}, dataUrl: ${JSON.stringify(
        dataUrl
      )} },`
    );
    count++;
  }

  lines.push('};', '');
  fs.writeFileSync(generatedTsPath, lines.join('\n'), 'utf8');

  console.log(
    `Updated ${count} assets in code -> ${path.relative(process.cwd(), generatedTsPath)}`
  );
  return count;
}

// CLI Runner
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const cmd = (process.argv[2] || 'export').toLowerCase();
  const fresh = process.argv.includes('--fresh');
  const inputFlagIdx = process.argv.indexOf('--input');
  const positionalArg = process.argv.slice(3).find((a) => !a.startsWith('--'));
  const inputArg =
    inputFlagIdx >= 0 && process.argv[inputFlagIdx + 1]
      ? path.resolve(process.argv[inputFlagIdx + 1])
      : positionalArg
        ? path.resolve(positionalArg)
        : DEFAULT_COLLECTION_PNG;

  if (cmd === 'export') {
    exportSpriteCollection(DEFAULT_COLLECTION_PNG, DEFAULT_COLLECTION_JSON, fresh);
  } else if (cmd === 'update' || cmd === 'import') {
    updateAssetsFromSpriteCollection(inputArg, DEFAULT_COLLECTION_JSON, DEFAULT_GENERATED_TS);
  } else if (cmd === 'sync') {
    updateAssetsFromSpriteCollection(inputArg, DEFAULT_COLLECTION_JSON, DEFAULT_GENERATED_TS);
    exportSpriteCollection(DEFAULT_COLLECTION_PNG, DEFAULT_COLLECTION_JSON, fresh);
  } else {
    console.error('Usage: tsx scripts/sprite-collection.ts <export|update|sync> [imagePath] [--fresh]');
    process.exit(1);
  }
}
