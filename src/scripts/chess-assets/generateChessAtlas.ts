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
}

function hash(x: number, y: number, seed = 1): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return v - Math.floor(v);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseColor(color: string): [number, number, number, number] {
  const s = color.trim().toLowerCase();
  if (s.startsWith('#')) {
    const [r, g, b] = hexToRgb(s);
    return [r, g, b, 1];
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(',').map((p) => Number(p.trim()));
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 ? parts[3] : 1];
  }
  return [255, 255, 255, 1];
}

function fillRectRgba(
  canvas: SoftwareCanvas,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string | [number, number, number, number]
): void {
  const [sr, sg, sb, sa] = Array.isArray(color) ? color : parseColor(color);
  if (sa <= 0) return;
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(canvas.width, Math.floor(x + w));
  const y1 = Math.min(canvas.height, Math.floor(y + h));
  const dst = canvas.rgba;
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const idx = (py * canvas.width + px) * 4;
      if (sa >= 0.999) {
        dst[idx] = clampByte(sr);
        dst[idx + 1] = clampByte(sg);
        dst[idx + 2] = clampByte(sb);
        dst[idx + 3] = 255;
      } else {
        const da = dst[idx + 3] / 255;
        const oa = sa + da * (1 - sa);
        if (oa <= 0) continue;
        dst[idx] = clampByte((sr * sa + dst[idx] * da * (1 - sa)) / oa);
        dst[idx + 1] = clampByte((sg * sa + dst[idx + 1] * da * (1 - sa)) / oa);
        dst[idx + 2] = clampByte((sb * sa + dst[idx + 2] * da * (1 - sa)) / oa);
        dst[idx + 3] = clampByte(oa * 255);
      }
    }
  }
}

function makeWoodTile(
  baseHex: string,
  grainHex: string,
  highlightHex: string,
  bevelLight: string | null,
  bevelDark: string | null,
  seed: number,
  horizontal = true
): SpriteItem & { _canvas?: SoftwareCanvas } {
  const size = 64;
  const c = new SoftwareCanvas(size, size);
  const [br, bg, bb] = hexToRgb(baseHex);
  const [gr, gg, gb] = hexToRgb(grainHex);
  const [hr, hg, hb] = hexToRgb(highlightHex);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = horizontal ? x : y;
      const v = horizontal ? y : x;
      const wave =
        Math.sin((v * 0.42) + Math.sin(u * 0.08 + seed) * 2.1 + seed * 1.7) * 0.5 + 0.5;
      const fine = Math.sin(v * 1.35 + u * 0.04 + seed * 3.1) * 0.5 + 0.5;
      const n = (hash(x, y, seed) - 0.5) * 0.14;
      const t = Math.max(0, Math.min(1, wave * 0.58 + fine * 0.25 + n));
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.5) {
        const k = t * 2;
        r = gr + (br - gr) * k;
        g = gg + (bg - gg) * k;
        b = gb + (bb - gb) * k;
      } else {
        const k = (t - 0.5) * 2;
        r = br + (hr - br) * k * 0.55;
        g = bg + (hg - bg) * k * 0.55;
        b = bb + (hb - bb) * k * 0.55;
      }
      const idx = (y * size + x) * 4;
      c.rgba[idx] = clampByte(r);
      c.rgba[idx + 1] = clampByte(g);
      c.rgba[idx + 2] = clampByte(b);
      c.rgba[idx + 3] = 255;
    }
  }

  if (bevelLight) {
    fillRectRgba(c, 0, 0, size, 1, bevelLight);
    fillRectRgba(c, 0, 0, 1, size, bevelLight);
  }
  if (bevelDark) {
    fillRectRgba(c, 0, size - 1, size, 1, bevelDark);
    fillRectRgba(c, size - 1, 0, 1, size, bevelDark);
  }

  return { key: '', category: 'tiles', w: size, h: size, rgba: c.rgba };
}

function makeFrameTile(kind: 'h' | 'v' | 'c'): SpriteItem {
  const size = 64;
  const base = makeWoodTile('#4D3222', '#341F14', '#6E4933', 'rgba(218,180,126,0.22)', 'rgba(18,10,6,0.5)', kind === 'v' ? 31 : 27, kind !== 'v');
  const c = new SoftwareCanvas(size, size);
  c.blitFrom(base.rgba, size, size, 0, 0);

  const drawBrassLine = (x: number, y: number, w: number, h: number) => {
    fillRectRgba(c, x, y, w, h, '#8F6828');
    if (w >= h) fillRectRgba(c, x, y + 1, w, Math.max(1, h - 2), '#D4A44C');
    else fillRectRgba(c, x + 1, y, Math.max(1, w - 2), h, '#D4A44C');
    if (w >= h) fillRectRgba(c, x, y + 1, w, 1, '#F3D89A');
    else fillRectRgba(c, x + 1, y, 1, h, '#F3D89A');
  };

  if (kind === 'h') {
    fillRectRgba(c, 0, 0, size, 3, 'rgba(24,13,8,0.45)');
    fillRectRgba(c, 0, size - 3, size, 3, 'rgba(24,13,8,0.45)');
    drawBrassLine(0, 10, size, 4);
    drawBrassLine(0, size - 14, size, 4);
    fillRectRgba(c, 0, 18, size, 2, 'rgba(245,216,158,0.16)');
    fillRectRgba(c, 0, size - 20, size, 2, 'rgba(20,10,6,0.28)');
  } else if (kind === 'v') {
    fillRectRgba(c, 0, 0, 3, size, 'rgba(24,13,8,0.45)');
    fillRectRgba(c, size - 3, 0, 3, size, 'rgba(24,13,8,0.45)');
    drawBrassLine(10, 0, 4, size);
    drawBrassLine(size - 14, 0, 4, size);
    fillRectRgba(c, 18, 0, 2, size, 'rgba(245,216,158,0.16)');
    fillRectRgba(c, size - 20, 0, 2, size, 'rgba(20,10,6,0.28)');
  } else {
    fillRectRgba(c, 0, 0, size, size, '#2A180F');
    fillRectRgba(c, 4, 4, size - 8, size - 8, '#533524');
    fillRectRgba(c, 8, 8, size - 16, size - 16, '#8F6828');
    fillRectRgba(c, 12, 12, size - 24, size - 24, '#3E2618');
    fillRectRgba(c, 26, 18, 12, 28, '#D4A44C');
    fillRectRgba(c, 18, 26, 28, 12, '#D4A44C');
    fillRectRgba(c, 28, 22, 8, 20, '#F3D89A');
    fillRectRgba(c, 22, 28, 20, 8, '#F3D89A');
    fillRectRgba(c, 29, 29, 6, 6, '#6E4C1B');
    fillRectRgba(c, 30, 30, 3, 3, '#FFE8B0');
    const rivets = [[15, 15], [46, 15], [15, 46], [46, 46]];
    for (const [rx, ry] of rivets) {
      fillRectRgba(c, rx, ry, 3, 3, '#D4A44C');
      fillRectRgba(c, rx, ry, 1, 1, '#FFEAB5');
    }
  }

  return {
    key: kind === 'h' ? 'chess_frame_h' : kind === 'v' ? 'chess_frame_v' : 'chess_frame_c',
    category: 'tiles',
    w: size,
    h: size,
    rgba: c.rgba,
  };
}

// ---------------------------------------------------------------------------
// Classic pixel-art Staunton chess pieces (24x24 design grid -> crisp 48x48)
// Palette tokens:
//   '.' = transparent
//   'O' = outer outline
//   'D' = deep shadow body
//   'M' = mid body
//   'L' = highlight body
//   'H' = specular rim
//   'G' = brass/gold trim accent
// ---------------------------------------------------------------------------

const PIECE_ART: Record<'k' | 'q' | 'r' | 'b' | 'n' | 'p', string[]> = {
  p: [
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
    '.........OOOOOO.........',
    '........OHLLLLMO........',
    '........OLMMMMDO........',
    '........OMMMMDOO........',
    '.........OMMMDO.........',
    '........OOGGGGOO........',
    '.........OMMMDO.........',
    '.........OLMMDO.........',
    '........OLMMMDOO........',
    '........OLMMMDOO........',
    '.......OOMMMMDDDO.......',
    '......OHLMMMMMDDO.......',
    '......OMMMMMMMMMDO......',
    '.....OOGGGGGGGGGGOO.....',
    '.....OHLLLLMMMMMMDO.....',
    '.....ODDDDDDDDDDDDO.....',
    '......OOOOOOOOOOOO......',
    '........................',
  ],
  r: [
    '........................',
    '........................',
    '........................',
    '....OOOO..OOOO..OOOO....',
    '....OHLO..OHLO..OHLO....',
    '....OLMO..OLMO..OLMO....',
    '....OLMMOOOMMOOOMMDO....',
    '....OLMMMMMMMMMMMMDO....',
    '.....ODDDDDDDDDDDDO.....',
    '......OOGGGGGGGGOO......',
    '.......OLMMMMMMDO.......',
    '.......OLMMMMMMDO.......',
    '.......OLMMMMMMDO.......',
    '.......OLMMMDMMDO.......',
    '.......OLMMMMMMDO.......',
    '......OOLMMMMMMDOO......',
    '......OHLMMMMMMMDDO.....',
    '.....OOMMMMMMMMMMDOO....',
    '....OOGGGGGGGGGGGGOO....',
    '....OHLLLLMMMMMMMMDO....',
    '....OHLLLLMMMMMMMMDO....',
    '....ODDDDDDDDDDDDDDO....',
    '.....OOOOOOOOOOOOOO.....',
    '........................',
  ],
  n: [
    '........................',
    '........................',
    '...........OO.OO........',
    '..........OHLOLMO.......',
    '.........OHLLMMMOO......',
    '.......OOOHLMMMMMOO.....',
    '......OHLLLMOMMMMDO.....',
    '.....OHLLMMMMMMMMDMO....',
    '....OHLMMMMMMMMMMDMO....',
    '....OMMMMMMMMMMMMDMO....',
    '....ODDMOOOMMMMMMMDO....',
    '.....OOO..OMMMMMMMDO....',
    '..........OLMMMMMDMO....',
    '.........OLMMMMMMDMO....',
    '........OLMMMMMMMDMO....',
    '.......OLMMMMMMMMDMO....',
    '......OLMMMMMMMMMMDO....',
    '.....OOGGGGGGGGGGGOO....',
    '.....OHLLLLMMMMMMMDO....',
    '....OOHLLLLMMMMMMMDOO...',
    '....OHLLLLMMMMMMMMDDO...',
    '....ODDDDDDDDDDDDDDDO...',
    '.....OOOOOOOOOOOOOOO....',
    '........................',
  ],
  b: [
    '........................',
    '...........OO...........',
    '..........OHLO..........',
    '..........OMMO..........',
    '.........OOGGOO.........',
    '........OHLLMMMO........',
    '.......OHLLMOMMMO.......',
    '......OHLLLMOMMMDO......',
    '......OLMMOOOOMMDO......',
    '......OLMMMOMMMMDO......',
    '.......OLMMMMMMDO.......',
    '........OMMMMMDO........',
    '.......OOGGGGGGOO.......',
    '........OLMMMMDO........',
    '........OLMMMMDO........',
    '.......OLMMMMMMDO.......',
    '......OLMMMMMMMMDO......',
    '.....OOGGGGGGGGGGGOO....',
    '.....OHLLLLMMMMMMMDO....',
    '....OOHLLLLMMMMMMMDOO...',
    '....OHLLLLMMMMMMMMDDO...',
    '....ODDDDDDDDDDDDDDDO...',
    '.....OOOOOOOOOOOOOOO....',
    '........................',
  ],
  q: [
    '........................',
    '..OO......OOOO......OO..',
    '.OHLO....OHLLMO....OHLO.',
    '..OO..OO.OMMMMO.OO..OO..',
    '..OM.OHLO.OMMO.OHLO.MO..',
    '..OM.OMMO.OMMO.OMMO.MO..',
    '..OLMOMMMOOMMOOMMMOMDO..',
    '..OLLMMMMMMMMMMMMMMDO...',
    '...OLMMMMMMMMMMMMMMDO...',
    '...OOGGGGGGGGGGGGGGOO...',
    '....OHLLLLMMMMMMMMDO....',
    '....ODDDDDDDDDDDDDDO....',
    '.....OOLMMMMMMMMDOO.....',
    '......OLMMMMMMMMDO......',
    '......OLMMMMMMMMDO......',
    '.....OOLMMMMMMMMDOO.....',
    '....OOHLMMMMMMMMDDOO....',
    '....OOGGGGGGGGGGGGOO....',
    '...OOHLLLLMMMMMMMMDOO...',
    '...OHLLLLMMMMMMMMMDDO...',
    '...OHLLLLMMMMMMMMMDDO...',
    '...ODDDDDDDDDDDDDDDDO...',
    '....OOOOOOOOOOOOOOOO....',
    '........................',
  ],
  k: [
    '...........OO...........',
    '..........OHLO..........',
    '........OOOHLOOO........',
    '........OHLLLLMO........',
    '........OOOMMOOO........',
    '..........OMMO..........',
    '......OOOOGGGGOOOO......',
    '....OOHLLMMMMMMMLLOO....',
    '...OHLLMMMMMMMMMMMLDO...',
    '...OLMMMMMOMMMMMMMMDO...',
    '...OLMMMOOOOOOMMMMMDO...',
    '...OLMMMMMOMMMMMMMMDO...',
    '....OLMMMMMMMMMMMMDO....',
    '....OOGGGGGGGGGGGGOO....',
    '.....OHLLLLMMMMMMDO.....',
    '......ODDDDDDDDDDO......',
    '......OLMMMMMMMMDO......',
    '.....OOLMMMMMMMMDOO.....',
    '....OOGGGGGGGGGGGGOO....',
    '...OOHLLLLMMMMMMMMDOO...',
    '...OHLLLLMMMMMMMMMDDO...',
    '...OHLLLLMMMMMMMMMDDO...',
    '...ODDDDDDDDDDDDDDDDO...',
    '....OOOOOOOOOOOOOOOO....',
  ],
};

function renderPiece(color: 'w' | 'b', piece: 'k' | 'q' | 'r' | 'b' | 'n' | 'p'): SpriteItem {
  const art = PIECE_ART[piece];
  const srcSize = 24;
  const outSize = 48;
  const c = new SoftwareCanvas(outSize, outSize);

  const palette: Record<string, string> =
    color === 'w'
      ? {
          O: '#2D1C12', // crisp warm espresso outline
          D: '#B9A180', // warm carved ivory shadow
          M: '#E7D6B8', // ivory body
          L: '#F5EBD6', // warm sunlit ivory highlight
          H: '#FFFDF5', // crisp porcelain rim
          G: '#C8983E', // antique brass collar trim
        }
      : {
          O: '#140C08', // deep obsidian-walnut outline
          D: '#241812', // ebony base shadow
          M: '#3F2D22', // dark carved walnut body
          L: '#634838', // warm mahogany bevel highlight
          H: '#9E7B64', // subtle candlelit rim specular
          G: '#D4A44C', // gleaming antique brass trim
        };

  for (let y = 0; y < srcSize; y++) {
    const row = art[y] || '';
    for (let x = 0; x < srcSize; x++) {
      const ch = row[x] || '.';
      if (ch === '.') continue;
      const col = palette[ch];
      if (!col) continue;
      fillRectRgba(c, x * 2, y * 2, 2, 2, col);
    }
  }

  return {
    key: `chess_${color}_${piece}`,
    category: 'minions',
    w: outSize,
    h: outSize,
    rgba: c.rgba,
  };
}

function buildAllItems(): SpriteItem[] {
  const items: SpriteItem[] = [];

  const walnut0 = makeWoodTile('#332015', '#21130C', '#492E1F', null, null, 11, true);
  walnut0.key = 'chess_walnut0';
  items.push(walnut0);

  const walnut1 = makeWoodTile('#2F1D13', '#1E110A', '#442A1C', null, null, 19, true);
  walnut1.key = 'chess_walnut1';
  items.push(walnut1);

  const ivory0 = makeWoodTile('#EADCC2', '#D8C5A4', '#F8F0DF', 'rgba(255,252,240,0.45)', 'rgba(92,62,38,0.22)', 41, true);
  ivory0.key = 'chess_ivory0';
  items.push(ivory0);

  const ivory1 = makeWoodTile('#E6D7BC', '#D3BF9D', '#F5EBD6', 'rgba(255,252,240,0.42)', 'rgba(92,62,38,0.24)', 53, false);
  ivory1.key = 'chess_ivory1';
  items.push(ivory1);

  const oak0 = makeWoodTile('#8C5E3C', '#6B4429', '#AD7952', 'rgba(245,212,164,0.22)', 'rgba(32,18,10,0.38)', 67, true);
  oak0.key = 'chess_oak0';
  items.push(oak0);

  const oak1 = makeWoodTile('#855837', '#633E24', '#A5724C', 'rgba(245,212,164,0.20)', 'rgba(32,18,10,0.40)', 79, false);
  oak1.key = 'chess_oak1';
  items.push(oak1);

  items.push(makeFrameTile('h'));
  items.push(makeFrameTile('v'));
  items.push(makeFrameTile('c'));

  const pieceOrder: Array<'k' | 'q' | 'r' | 'b' | 'n' | 'p'> = ['k', 'q', 'r', 'b', 'n', 'p'];
  for (const color of ['w', 'b'] as const) {
    for (const piece of pieceOrder) {
      items.push(renderPiece(color, piece));
    }
  }

  return items;
}

function renderSheet(
  manifest: SpriteCollectionManifest,
  itemsMap: Map<string, SpriteItem>
): SoftwareCanvas {
  const sheet = new SoftwareCanvas(manifest.sheetWidth, manifest.sheetHeight);
  const cx = sheet.getContext();
  const { cols, cellW, cellH, spacingX, spacingY, padX, padY, showLabels, labelHeight } =
    manifest.grid;
  const effLabel = showLabels ? labelHeight : 0;
  const stepX = cellW + spacingX;
  const stepY = cellH + effLabel + spacingY;
  const totalRows = Math.max(1, ...manifest.sprites.map((s) => s.row + s.spanRows));
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = padX + c * stepX;
      const gy = padY + r * stepY;
      cx.strokeStyle = 'rgba(120, 96, 72, 0.14)';
      cx.lineWidth = 1;
      cx.strokeRect(gx, gy + effLabel, cellW - 1, cellH - 1);
    }
  }
  for (const entry of manifest.sprites) {
    const item = itemsMap.get(entry.key);
    if (!item) continue;
    const slot = getGridSlotMetrics(
      entry.col,
      entry.row,
      entry.spanCols,
      entry.spanRows,
      manifest.grid
    );
    if (showLabels && effLabel >= 8) {
      sheet.drawText(
        entry.key.slice(0, Math.max(5, Math.floor((slot.slotW - 2) / 6))),
        slot.slotX + 1,
        slot.slotY,
        '#cbbda4',
        1
      );
    }
    cx.strokeStyle = 'rgba(212, 164, 76, 0.42)';
    cx.lineWidth = 1;
    cx.strokeRect(entry.x - 1, entry.y - 1, entry.w + 1, entry.h + 1);
    sheet.blitFrom(item.rgba, item.w, item.h, entry.x, entry.y);
  }
  return sheet;
}

export function generateChessSpriteCollection(): void {
  const items = buildAllItems();
  const map = new Map(items.map((it) => [it.key, it]));
  const atlasInputs: SpriteAtlasInputItem[] = items.map((it) => ({
    key: it.key,
    category: it.category,
    w: it.w,
    h: it.h,
  }));
  const grid: SpriteGridConfig = {
    ...DEFAULT_SPRITE_GRID_CONFIG,
    cols: 8,
    cellW: 64,
    cellH: 64,
  };
  const manifest = packSpritesFixedGrid(atlasInputs, grid, DEFAULT_AUTOTILE_SETS);
  const sheet = renderSheet(manifest, map);
  const pngBuf = encodePng(manifest.sheetWidth, manifest.sheetHeight, sheet.rgba);
  fs.mkdirSync(path.resolve('assets'), { recursive: true });
  fs.writeFileSync(path.resolve('assets/chess-sprite-collection.png'), pngBuf);
  fs.writeFileSync(
    path.resolve('assets/chess-sprite-collection.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );
  console.log(
    `Generated chess-sprite-collection: ${manifest.sprites.length} sprites (${manifest.sheetWidth}x${manifest.sheetHeight}, ${Math.round(pngBuf.length / 1024)}KB)`
  );
}

generateChessSpriteCollection();
