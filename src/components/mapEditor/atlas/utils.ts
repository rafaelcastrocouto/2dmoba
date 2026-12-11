import {
  AutotileSlot,
  clampGridConfig,
  DEFAULT_AUTOTILE_SETS,
  packSpritesFixedGrid,
  SpriteCollectionManifest,
} from '../../../game/atlas';

export function normalizeSpriteCollectionManifest(
  raw: Partial<SpriteCollectionManifest> | null | undefined
): SpriteCollectionManifest {
  const grid = clampGridConfig(raw?.grid);
  const autotileSets = (() => {
    if (Array.isArray(raw?.autotileSets) && raw.autotileSets.length > 0) {
      const existingIds = new Set(raw.autotileSets.map((s) => s.id));
      const missingDefaults = DEFAULT_AUTOTILE_SETS.filter((s) => !existingIds.has(s.id));
      return [...raw.autotileSets, ...missingDefaults].map((set) => ({
        ...set,
        slots: { ...set.slots },
      }));
    }
    return DEFAULT_AUTOTILE_SETS.map((set) => ({ ...set, slots: { ...set.slots } }));
  })();

  const sprites = Array.isArray(raw?.sprites) ? raw.sprites : [];
  if (raw?.version === 2 && raw.grid && sprites.every((s) => Number.isFinite(s.col))) {
    return {
      version: 2,
      sheetWidth: raw.sheetWidth ?? 64,
      sheetHeight: raw.sheetHeight ?? 64,
      grid,
      autotileSets,
      sprites: sprites.map((s) => ({ ...s })),
    };
  }
  return packSpritesFixedGrid(
    sprites.map((s) => ({
      key: s.key,
      category: s.category,
      w: s.w,
      h: s.h,
      autotileGroup: s.autotileGroup,
      autotileSlot: s.autotileSlot,
    })),
    grid,
    autotileSets
  );
}

export function createStarterAutotileSlotDataUrl(
  slot: AutotileSlot,
  fillColor = '#7d6c53',
  rimColor = '#f4d35e',
  edgeColor = '#28232d',
  tileSize = 32
): string {
  const size = Math.max(8, Math.min(128, Math.round(tileSize)));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const top = slot === 'tl' || slot === 't' || slot === 'tr';
  const bottom = slot === 'bl' || slot === 'b' || slot === 'br';
  const left = slot === 'tl' || slot === 'l' || slot === 'bl';
  const right = slot === 'tr' || slot === 'r' || slot === 'br';
  const rim = Math.max(2, Math.round(size * 0.12));

  ctx.fillStyle = fillColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle pixel texture variation
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(
    Math.floor(size * 0.15),
    Math.floor(size * 0.18),
    Math.max(2, Math.floor(size * 0.28)),
    Math.max(2, Math.floor(size * 0.2))
  );
  ctx.fillRect(
    Math.floor(size * 0.56),
    Math.floor(size * 0.58),
    Math.max(2, Math.floor(size * 0.26)),
    Math.max(2, Math.floor(size * 0.2))
  );

  if (top) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, 0, size, 1);
    ctx.fillStyle = rimColor;
    ctx.fillRect(0, 1, size, rim);
  }
  if (bottom) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, size - 1, size, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, size - 1 - rim, size, rim);
  }
  if (left) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, 0, 1, size);
    ctx.fillStyle = rimColor;
    ctx.fillRect(1, 0, rim, size);
  }
  if (right) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(size - 1, 0, 1, size);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(size - 1 - rim, 0, rim, size);
  }
  return canvas.toDataURL('image/png');
}
