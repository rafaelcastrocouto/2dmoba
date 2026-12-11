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

export class SoftwareContext2D {
  imageSmoothingEnabled = false;
  fillStyle = '#000000';
  strokeStyle = '#000000';
  lineWidth = 1;
  globalAlpha = 1;
  font = '10px monospace';
  textAlign = 'left';
  textBaseline = 'alphabetic';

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

export class SoftwareCanvas {
  rgba: Uint8Array;
  private ctx: SoftwareContext2D;

  constructor(public width: number, public height: number) {
    this.rgba = new Uint8Array(width * height * 4);
    this.ctx = new SoftwareContext2D(this);
  }

  getContext(): SoftwareContext2D {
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
