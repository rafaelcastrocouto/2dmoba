import {
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  AutotileSlot,
  DEFAULT_AUTOTILE_SETS,
} from './atlas';
import { getSpriteCanvas, subscribeSpritesUpdated } from './sprites';

export const AUTOTILE_N = 1;
export const AUTOTILE_NE = 2;
export const AUTOTILE_E = 4;
export const AUTOTILE_SE = 8;
export const AUTOTILE_S = 16;
export const AUTOTILE_SW = 32;
export const AUTOTILE_W = 64;
export const AUTOTILE_NW = 128;
export const AUTOTILE_MASK_FULL = 255;

export function normalizeAutotileMask(rawMask: number): number {
  let mask = rawMask & 0xff;
  if (!(mask & AUTOTILE_N) || !(mask & AUTOTILE_E)) mask &= ~AUTOTILE_NE;
  if (!(mask & AUTOTILE_S) || !(mask & AUTOTILE_E)) mask &= ~AUTOTILE_SE;
  if (!(mask & AUTOTILE_S) || !(mask & AUTOTILE_W)) mask &= ~AUTOTILE_SW;
  if (!(mask & AUTOTILE_N) || !(mask & AUTOTILE_W)) mask &= ~AUTOTILE_NW;
  return mask;
}

/**
 * Computes the canonical 47-case 8-neighbor bitmask at (col, row).
 */
export function computeAutotileMask(
  isSameTile: (col: number, row: number) => boolean,
  col: number,
  row: number
): number {
  let mask = 0;
  if (isSameTile(col, row - 1)) mask |= AUTOTILE_N;
  if (isSameTile(col + 1, row - 1)) mask |= AUTOTILE_NE;
  if (isSameTile(col + 1, row)) mask |= AUTOTILE_E;
  if (isSameTile(col + 1, row + 1)) mask |= AUTOTILE_SE;
  if (isSameTile(col, row + 1)) mask |= AUTOTILE_S;
  if (isSameTile(col - 1, row + 1)) mask |= AUTOTILE_SW;
  if (isSameTile(col - 1, row)) mask |= AUTOTILE_W;
  if (isSameTile(col - 1, row - 1)) mask |= AUTOTILE_NW;
  return normalizeAutotileMask(mask);
}

export function resolveAutotileSet(
  autotileSetId: string | undefined,
  sets: AutotileSetDef[] | undefined,
  fallbackId = 'stone_auto'
): AutotileSetDef | undefined {
  const pool = sets && sets.length > 0 ? sets : DEFAULT_AUTOTILE_SETS;
  if (autotileSetId) {
    const exact = pool.find((set) => set.id === autotileSetId);
    if (exact) return exact;
    const builtIn = DEFAULT_AUTOTILE_SETS.find((set) => set.id === autotileSetId);
    if (builtIn) return builtIn;
  }
  return (
    pool.find((set) => set.id === fallbackId) ??
    DEFAULT_AUTOTILE_SETS.find((set) => set.id === fallbackId) ??
    pool[0]
  );
}

type DrawableSource = HTMLCanvasElement | HTMLImageElement;

const compositedCanvasCache = new Map<string, HTMLCanvasElement>();
const compositedDataUrlCache = new Map<string, string>();
let autotileCacheVersion = 0;
let listenerRegistered = false;

export function clearAutotileCaches(): void {
  compositedCanvasCache.clear();
  compositedDataUrlCache.clear();
  autotileCacheVersion++;
}

function ensureSpriteUpdateSubscription(): void {
  if (listenerRegistered || typeof window === 'undefined') return;
  listenerRegistered = true;
  subscribeSpritesUpdated(() => {
    clearAutotileCaches();
  });
}

function getSignature(set: AutotileSetDef, mask: number, token = ''): string {
  const slotsSig = AUTOTILE_SLOT_ORDER.map((s) => set.slots[s] || '').join(',');
  return `${autotileCacheVersion}|${set.id}|${set.tileSize}|${slotsSig}|${mask}|${token}`;
}

export function renderAutotileTileToCanvas(
  set: AutotileSetDef,
  rawMask: number,
  getSource: (spriteKey: string) => DrawableSource | undefined
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const mask = normalizeAutotileMask(rawMask);
  const centerSrc = getSource(set.slots.c);
  if (!centerSrc) {
    // Fallback to any assigned slot
    const anySlot = AUTOTILE_SLOT_ORDER.map((s) => getSource(set.slots[s])).find(Boolean);
    if (!anySlot) return null;
  }

  const size = Math.max(8, set.tileSize || centerSrc?.width || 32);
  const hs = Math.floor(size / 2);
  const remW = size - hs;
  const remH = size - hs;
  const cornerSize = Math.max(2, Math.min(6, Math.round(size * 0.14)));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  const getSlotSrc = (slot: AutotileSlot): DrawableSource | undefined =>
    getSource(set.slots[slot]) ?? centerSrc;

  const drawSub = (
    slot: AutotileSlot,
    sxFrac: number,
    syFrac: number,
    swFrac: number,
    shFrac: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ) => {
    const src = getSlotSrc(slot);
    if (!src) return;
    const sw = src.width || size;
    const sh = src.height || size;
    ctx.drawImage(
      src,
      Math.round(sxFrac * sw),
      Math.round(syFrac * sh),
      Math.max(1, Math.round(swFrac * sw)),
      Math.max(1, Math.round(shFrac * sh)),
      dx,
      dy,
      dw,
      dh
    );
  };

  const n = Boolean(mask & AUTOTILE_N);
  const ne = Boolean(mask & AUTOTILE_NE);
  const e = Boolean(mask & AUTOTILE_E);
  const se = Boolean(mask & AUTOTILE_SE);
  const s = Boolean(mask & AUTOTILE_S);
  const sw = Boolean(mask & AUTOTILE_SW);
  const w = Boolean(mask & AUTOTILE_W);
  const nw = Boolean(mask & AUTOTILE_NW);

  // 1) Top-Left quadrant (0, 0, hs, hs)
  const tlSlot: AutotileSlot = !w && !n ? 'tl' : w && !n ? 't' : !w && n ? 'l' : 'c';
  drawSub(tlSlot, 0, 0, 0.5, 0.5, 0, 0, hs, hs);
  if (w && n && !nw) {
    const src = getSlotSrc('tl');
    if (src) {
      const cFrac = cornerSize / size;
      drawSub('tl', 0, 0, cFrac, cFrac, 0, 0, cornerSize, cornerSize);
    }
  }

  // 2) Top-Right quadrant (hs, 0, remW, hs)
  const trSlot: AutotileSlot = !e && !n ? 'tr' : e && !n ? 't' : !e && n ? 'r' : 'c';
  drawSub(trSlot, 0.5, 0, 0.5, 0.5, hs, 0, remW, hs);
  if (e && n && !ne) {
    const src = getSlotSrc('tr');
    if (src) {
      const cFrac = cornerSize / size;
      drawSub('tr', 1 - cFrac, 0, cFrac, cFrac, size - cornerSize, 0, cornerSize, cornerSize);
    }
  }

  // 3) Bottom-Left quadrant (0, hs, hs, remH)
  const blSlot: AutotileSlot = !w && !s ? 'bl' : w && !s ? 'b' : !w && s ? 'l' : 'c';
  drawSub(blSlot, 0, 0.5, 0.5, 0.5, 0, hs, hs, remH);
  if (w && s && !sw) {
    const src = getSlotSrc('bl');
    if (src) {
      const cFrac = cornerSize / size;
      drawSub('bl', 0, 1 - cFrac, cFrac, cFrac, 0, size - cornerSize, cornerSize, cornerSize);
    }
  }

  // 4) Bottom-Right quadrant (hs, hs, remW, remH)
  const brSlot: AutotileSlot = !e && !s ? 'br' : e && !s ? 'b' : !e && s ? 'r' : 'c';
  drawSub(brSlot, 0.5, 0.5, 0.5, 0.5, hs, hs, remW, remH);
  if (e && s && !se) {
    const src = getSlotSrc('br');
    if (src) {
      const cFrac = cornerSize / size;
      drawSub(
        'br',
        1 - cFrac,
        1 - cFrac,
        cFrac,
        cFrac,
        size - cornerSize,
        size - cornerSize,
        cornerSize,
        cornerSize
      );
    }
  }

  return canvas;
}

export function getAutotileTileCanvas(
  set: AutotileSetDef,
  rawMask: number
): HTMLCanvasElement | undefined {
  ensureSpriteUpdateSubscription();
  const mask = normalizeAutotileMask(rawMask);
  const key = getSignature(set, mask);
  const cached = compositedCanvasCache.get(key);
  if (cached) return cached;
  const rendered = renderAutotileTileToCanvas(set, mask, (spriteKey) => getSpriteCanvas(spriteKey));
  if (!rendered) return undefined;
  compositedCanvasCache.set(key, rendered);
  return rendered;
}

export function getAutotileTileDataUrl(
  set: AutotileSetDef,
  rawMask: number,
  customSources?: Map<string, DrawableSource>,
  cacheToken = ''
): string | undefined {
  ensureSpriteUpdateSubscription();
  const mask = normalizeAutotileMask(rawMask);
  const key = getSignature(set, mask, cacheToken);
  const cached = compositedDataUrlCache.get(key);
  if (cached) return cached;
  const rendered = renderAutotileTileToCanvas(
    set,
    mask,
    (spriteKey) => customSources?.get(spriteKey) ?? getSpriteCanvas(spriteKey)
  );
  if (!rendered) return undefined;
  try {
    const url = rendered.toDataURL('image/png');
    compositedDataUrlCache.set(key, url);
    return url;
  } catch {
    return undefined;
  }
}
