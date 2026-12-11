export type SpriteCategory =
  | 'tiles'
  | 'auto-tiles'
  | 'debris'
  | 'props'
  | 'heroes'
  | 'minions'
  | 'neutrals'
  | 'buildings'
  | 'portraits'
  | 'icons'
  | 'ui';

export const SPRITE_CATEGORIES: SpriteCategory[] = [
  'tiles',
  'auto-tiles',
  'debris',
  'props',
  'heroes',
  'minions',
  'neutrals',
  'buildings',
  'portraits',
  'icons',
  'ui',
];

export function normalizeSpriteCategory(
  raw: string | undefined,
  key: string,
  autotileSlot?: string
): SpriteCategory {
  if (raw && (SPRITE_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as SpriteCategory;
  }
  const lowerKey = key.toLowerCase();
  if (autotileSlot || lowerKey.includes('_auto_')) return 'auto-tiles';
  if (lowerKey.startsWith('grass') || lowerKey.startsWith('stone')) return 'tiles';
  if (lowerKey.startsWith('debris')) return 'debris';
  if (lowerKey.startsWith('ro')) return 'props';
  if (lowerKey.startsWith('hero_')) return 'heroes';
  if (lowerKey.startsWith('minion_')) return 'minions';
  if (lowerKey.startsWith('creep_')) return 'neutrals';
  if (
    lowerKey.startsWith('fountain') ||
    lowerKey.startsWith('tower') ||
    lowerKey.startsWith('forge') ||
    lowerKey === 'goldmine' ||
    lowerKey.startsWith('building')
  ) {
    return 'buildings';
  }
  if (lowerKey.startsWith('portrait_')) return 'portraits';
  if (lowerKey.startsWith('ui_')) return 'ui';
  if (
    lowerKey.startsWith('icon_') ||
    lowerKey.startsWith('arrow') ||
    lowerKey.startsWith('orb') ||
    lowerKey.startsWith('trap') ||
    lowerKey === 'goldcoin'
  ) {
    return 'icons';
  }
  if (raw === 'UI & HUD') return 'ui';
  if (raw === 'Structures & Creeps') return 'buildings';
  if (raw === 'Champions & Portraits') return 'heroes';
  if (raw === 'Minions, Projectiles & Icons') return 'icons';
  return 'tiles';
}

export type AutotileSlot = 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br';

export const AUTOTILE_SLOT_ORDER: AutotileSlot[] = [
  'tl',
  't',
  'tr',
  'l',
  'c',
  'r',
  'bl',
  'b',
  'br',
];

export const AUTOTILE_SLOT_LABELS: Record<AutotileSlot, string> = {
  tl: 'TL',
  t: 'Top',
  tr: 'TR',
  l: 'Left',
  c: 'Center',
  r: 'Right',
  bl: 'BL',
  b: 'Bottom',
  br: 'BR',
};

export interface AutotileSetDef {
  id: string;
  name: string;
  tileSize: number;
  slots: Record<AutotileSlot, string>;
}

export interface SpriteGridConfig {
  cols: number;
  cellW: number;
  cellH: number;
  spacingX: number;
  spacingY: number;
  padX: number;
  padY: number;
  labelHeight: number;
  showLabels: boolean;
}

export interface SpriteAtlasInputItem {
  key: string;
  category: SpriteCategory | string;
  w: number;
  h: number;
  autotileGroup?: string;
  autotileSlot?: AutotileSlot;
}

export interface SpriteSheetEntry {
  key: string;
  category: SpriteCategory | string;
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
  row: number;
  spanCols: number;
  spanRows: number;
  autotileGroup?: string;
  autotileSlot?: AutotileSlot;
}

export interface SpriteCollectionManifest {
  version: number;
  sheetWidth: number;
  sheetHeight: number;
  grid: SpriteGridConfig;
  autotileSets?: AutotileSetDef[];
  sprites: SpriteSheetEntry[];
}

export const DEFAULT_SPRITE_GRID_CONFIG: SpriteGridConfig = {
  cols: 16,
  cellW: 32,
  cellH: 32,
  spacingX: 14,
  spacingY: 12,
  padX: 12,
  padY: 12,
  labelHeight: 16,
  showLabels: true,
};

export const DEFAULT_AUTOTILE_SETS: AutotileSetDef[] = [
  {
    id: 'stone_auto',
    name: 'Olympian Stone 3x3',
    tileSize: 32,
    slots: {
      tl: 'stone_auto_tl',
      t: 'stone_auto_t',
      tr: 'stone_auto_tr',
      l: 'stone_auto_l',
      c: 'stone_auto_c',
      r: 'stone_auto_r',
      bl: 'stone_auto_bl',
      b: 'stone_auto_b',
      br: 'stone_auto_br',
    },
  },
  {
    id: 'grass_auto',
    name: 'Moss Meadow 3x3',
    tileSize: 32,
    slots: {
      tl: 'grass_auto_tl',
      t: 'grass_auto_t',
      tr: 'grass_auto_tr',
      l: 'grass_auto_l',
      c: 'grass_auto_c',
      r: 'grass_auto_r',
      bl: 'grass_auto_bl',
      b: 'grass_auto_b',
      br: 'grass_auto_br',
    },
  },
  {
    id: 'fog_auto',
    name: 'Fog of War 3x3',
    tileSize: 32,
    slots: {
      tl: 'fog_auto_tl',
      t: 'fog_auto_t',
      tr: 'fog_auto_tr',
      l: 'fog_auto_l',
      c: 'fog_auto_c',
      r: 'fog_auto_r',
      bl: 'fog_auto_bl',
      b: 'fog_auto_b',
      br: 'fog_auto_br',
    },
  },
];

export function clampGridConfig(raw?: Partial<SpriteGridConfig> | null): SpriteGridConfig {
  const base = DEFAULT_SPRITE_GRID_CONFIG;
  const cols = Math.max(3, Math.min(48, Math.round(raw?.cols ?? base.cols)));
  const cellW = Math.max(8, Math.min(256, Math.round(raw?.cellW ?? base.cellW)));
  const cellH = Math.max(8, Math.min(256, Math.round(raw?.cellH ?? base.cellH)));
  const spacingX = Math.max(0, Math.min(128, Math.round(raw?.spacingX ?? base.spacingX)));
  const spacingY = Math.max(0, Math.min(128, Math.round(raw?.spacingY ?? base.spacingY)));
  const padX = Math.max(0, Math.min(128, Math.round(raw?.padX ?? base.padX)));
  const padY = Math.max(0, Math.min(128, Math.round(raw?.padY ?? base.padY)));
  const showLabels = raw?.showLabels ?? base.showLabels;
  const labelHeight = showLabels
    ? Math.max(8, Math.min(40, Math.round(raw?.labelHeight ?? base.labelHeight)))
    : 0;
  return {
    cols,
    cellW,
    cellH,
    spacingX,
    spacingY,
    padX,
    padY,
    labelHeight,
    showLabels,
  };
}

export function computeGridSpanCols(spriteW: number, grid: SpriteGridConfig): number {
  if (spriteW <= grid.cellW) return 1;
  const stepX = Math.max(1, grid.cellW + grid.spacingX);
  const span = 1 + Math.ceil((spriteW - grid.cellW) / stepX);
  return Math.max(1, Math.min(grid.cols, span));
}

export function computeGridSpanRows(spriteH: number, grid: SpriteGridConfig): number {
  if (spriteH <= grid.cellH) return 1;
  const effLabel = grid.showLabels ? grid.labelHeight : 0;
  const stepY = Math.max(1, grid.cellH + effLabel + grid.spacingY);
  const span = 1 + Math.ceil((spriteH - grid.cellH) / stepY);
  return Math.max(1, span);
}

export function getGridSlotMetrics(
  col: number,
  row: number,
  spanCols: number,
  spanRows: number,
  grid: SpriteGridConfig
): {
  slotX: number;
  slotY: number;
  slotW: number;
  slotH: number;
  contentY: number;
  contentH: number;
} {
  const effLabel = grid.showLabels ? grid.labelHeight : 0;
  const stepX = grid.cellW + grid.spacingX;
  const stepY = grid.cellH + effLabel + grid.spacingY;
  const slotX = grid.padX + col * stepX;
  const slotY = grid.padY + row * stepY;
  const slotW = spanCols * grid.cellW + Math.max(0, spanCols - 1) * grid.spacingX;
  const slotH =
    spanRows * (grid.cellH + effLabel) + Math.max(0, spanRows - 1) * grid.spacingY;
  const contentY = slotY + effLabel;
  const contentH = Math.max(1, slotH - effLabel);
  return { slotX, slotY, slotW, slotH, contentY, contentH };
}

export function computeSpritePositionInSlot(
  w: number,
  h: number,
  col: number,
  row: number,
  spanCols: number,
  spanRows: number,
  grid: SpriteGridConfig
): { x: number; y: number } {
  const { slotX, slotW, contentY, contentH } = getGridSlotMetrics(
    col,
    row,
    spanCols,
    spanRows,
    grid
  );
  return {
    x: slotX + Math.max(0, Math.floor((slotW - w) / 2)),
    y: contentY + Math.max(0, Math.floor((contentH - h) / 2)),
  };
}

export function inferAutotileMappings(
  autotileSets: AutotileSetDef[]
): Map<string, { groupId: string; slot: AutotileSlot }> {
  const map = new Map<string, { groupId: string; slot: AutotileSlot }>();
  for (const set of autotileSets) {
    for (const slot of AUTOTILE_SLOT_ORDER) {
      const spriteKey = set.slots[slot];
      if (spriteKey) {
        map.set(spriteKey, { groupId: set.id, slot });
      }
    }
  }
  return map;
}

/**
 * Deterministically packs all sprites and 3x3 autotile blocks onto a uniform fixed grid.
 * Each 3x3 autotile set is kept contiguous in a 3x3 block of cells whenever cols >= 3 * tileSpan.
 */
export function packSpritesFixedGrid(
  items: SpriteAtlasInputItem[],
  rawGrid?: Partial<SpriteGridConfig> | null,
  autotileSets: AutotileSetDef[] = DEFAULT_AUTOTILE_SETS
): SpriteCollectionManifest {
  const grid = clampGridConfig(rawGrid);
  const autoMap = inferAutotileMappings(autotileSets);
  const occupied: boolean[][] = [];

  const ensureRows = (neededRows: number) => {
    while (occupied.length < neededRows) {
      occupied.push(new Array<boolean>(grid.cols).fill(false));
    }
  };

  const canPlace = (col: number, row: number, spanCols: number, spanRows: number): boolean => {
    if (col < 0 || col + spanCols > grid.cols) return false;
    ensureRows(row + spanRows);
    for (let r = row; r < row + spanRows; r++) {
      for (let c = col; c < col + spanCols; c++) {
        if (occupied[r][c]) return false;
      }
    }
    return true;
  };

  const markOccupied = (col: number, row: number, spanCols: number, spanRows: number) => {
    ensureRows(row + spanRows);
    for (let r = row; r < row + spanRows; r++) {
      for (let c = col; c < col + spanCols; c++) {
        occupied[r][c] = true;
      }
    }
  };

  const findNextSlot = (spanCols: number, spanRows: number): { col: number; row: number } => {
    let r = 0;
    while (r < 1000) {
      for (let c = 0; c <= grid.cols - spanCols; c++) {
        if (canPlace(c, r, spanCols, spanRows)) {
          return { col: c, row: r };
        }
      }
      r++;
    }
    return { col: 0, row: occupied.length };
  };

  const itemByKey = new Map<string, SpriteAtlasInputItem>();
  for (const item of items) {
    itemByKey.set(item.key, item);
  }

  const placedKeys = new Set<string>();
  const entries: SpriteSheetEntry[] = [];

  // Build ordered queue: when encountering the first member of a complete 3x3 autotile set,
  // place the entire 3x3 set as a contiguous 3x3 grid block.
  const orderedAutotileSetsByTrigger = new Map<string, AutotileSetDef>();
  for (const set of autotileSets) {
    const firstPresent = AUTOTILE_SLOT_ORDER.map((slot) => set.slots[slot]).find((k) =>
      itemByKey.has(k)
    );
    if (firstPresent) {
      orderedAutotileSetsByTrigger.set(firstPresent, set);
    }
  }

  for (const item of items) {
    if (placedKeys.has(item.key)) continue;

    const triggeredSet = orderedAutotileSetsByTrigger.get(item.key);
    if (triggeredSet) {
      const slotItems = AUTOTILE_SLOT_ORDER.map((slot) => ({
        slot,
        sprite: itemByKey.get(triggeredSet.slots[slot]),
      })).filter((entry): entry is { slot: AutotileSlot; sprite: SpriteAtlasInputItem } =>
        Boolean(entry.sprite && !placedKeys.has(entry.sprite.key))
      );

      if (slotItems.length > 0) {
        const maxSubCols = Math.max(
          ...slotItems.map(({ sprite }) => computeGridSpanCols(sprite.w, grid))
        );
        const maxSubRows = Math.max(
          ...slotItems.map(({ sprite }) => computeGridSpanRows(sprite.h, grid))
        );

        if (maxSubCols * 3 <= grid.cols) {
          const { col: baseCol, row: baseRow } = findNextSlot(maxSubCols * 3, maxSubRows * 3);
          markOccupied(baseCol, baseRow, maxSubCols * 3, maxSubRows * 3);
          for (let idx = 0; idx < AUTOTILE_SLOT_ORDER.length; idx++) {
            const slot = AUTOTILE_SLOT_ORDER[idx];
            const sprite = itemByKey.get(triggeredSet.slots[slot]);
            if (!sprite || placedKeys.has(sprite.key)) continue;
            const localCol = idx % 3;
            const localRow = Math.floor(idx / 3);
            const col = baseCol + localCol * maxSubCols;
            const row = baseRow + localRow * maxSubRows;
            const pos = computeSpritePositionInSlot(
              sprite.w,
              sprite.h,
              col,
              row,
              maxSubCols,
              maxSubRows,
              grid
            );
            placedKeys.add(sprite.key);
            entries.push({
              key: sprite.key,
              category: normalizeSpriteCategory(
                typeof sprite.category === 'string' ? sprite.category : undefined,
                sprite.key,
                slot
              ),
              x: pos.x,
              y: pos.y,
              w: sprite.w,
              h: sprite.h,
              col,
              row,
              spanCols: maxSubCols,
              spanRows: maxSubRows,
              autotileGroup: triggeredSet.id,
              autotileSlot: slot,
            });
          }
          continue;
        }
      }
    }

    const spanCols = computeGridSpanCols(item.w, grid);
    const spanRows = computeGridSpanRows(item.h, grid);
    const { col, row } = findNextSlot(spanCols, spanRows);
    markOccupied(col, row, spanCols, spanRows);
    const pos = computeSpritePositionInSlot(item.w, item.h, col, row, spanCols, spanRows, grid);
    const mapping = autoMap.get(item.key);
    placedKeys.add(item.key);
    const resolvedSlot = item.autotileSlot ?? mapping?.slot;
    entries.push({
      key: item.key,
      category: normalizeSpriteCategory(
        typeof item.category === 'string' ? item.category : undefined,
        item.key,
        resolvedSlot
      ),
      x: pos.x,
      y: pos.y,
      w: item.w,
      h: item.h,
      col,
      row,
      spanCols,
      spanRows,
      autotileGroup: item.autotileGroup ?? mapping?.groupId,
      autotileSlot: resolvedSlot,
    });
  }

  let maxUsedRow = 1;
  let maxRightPx = grid.padX * 2 + grid.cols * grid.cellW + Math.max(0, grid.cols - 1) * grid.spacingX;
  let maxBottomPx = 0;

  for (const entry of entries) {
    maxUsedRow = Math.max(maxUsedRow, entry.row + entry.spanRows);
    maxRightPx = Math.max(maxRightPx, entry.x + entry.w + grid.padX);
    maxBottomPx = Math.max(maxBottomPx, entry.y + entry.h + grid.padY);
  }

  const effLabel = grid.showLabels ? grid.labelHeight : 0;
  const gridHeight =
    grid.padY * 2 +
    maxUsedRow * (grid.cellH + effLabel) +
    Math.max(0, maxUsedRow - 1) * grid.spacingY;

  return {
    version: 2,
    sheetWidth: Math.max(64, maxRightPx),
    sheetHeight: Math.max(64, gridHeight, maxBottomPx),
    grid,
    autotileSets: autotileSets.map((set) => ({
      ...set,
      slots: { ...set.slots },
    })),
    sprites: entries,
  };
}

/**
 * Optimizes fixed-grid column count, cell size, and ordering to pack sprites tightly
 * while preserving spacing, 3x3 autotile blocks, and clean aspect ratio.
 */
export function optimizeSpriteGridLayout(
  items: SpriteAtlasInputItem[],
  currentGrid?: Partial<SpriteGridConfig> | null,
  autotileSets: AutotileSetDef[] = DEFAULT_AUTOTILE_SETS
): {
  manifest: SpriteCollectionManifest;
  previousArea: number;
  optimizedArea: number;
} {
  const baseGrid = clampGridConfig(currentGrid);
  const currentPacked = packSpritesFixedGrid(items, baseGrid, autotileSets);
  const previousArea = currentPacked.sheetWidth * currentPacked.sheetHeight;

  const autoMap = inferAutotileMappings(autotileSets);
  const categoryRank = new Map(SPRITE_CATEGORIES.map((cat, idx) => [cat, idx]));

  // Keep 3x3 autotile blocks intact, sort other sprites by height/span bucket so uniform rows pack tightly
  const sortedItems = [...items].sort((a, b) => {
    const aAuto = autoMap.has(a.key) ? 0 : 1;
    const bAuto = autoMap.has(b.key) ? 0 : 1;
    if (aAuto !== bAuto) return aAuto - bAuto;
    if (aAuto === 0 && bAuto === 0) {
      const ag = autoMap.get(a.key)!;
      const bg = autoMap.get(b.key)!;
      if (ag.groupId !== bg.groupId) return ag.groupId.localeCompare(bg.groupId);
      return AUTOTILE_SLOT_ORDER.indexOf(ag.slot) - AUTOTILE_SLOT_ORDER.indexOf(bg.slot);
    }
    const hDiff = b.h - a.h;
    if (Math.abs(hDiff) > 4) return hDiff;
    const wDiff = b.w - a.w;
    if (Math.abs(wDiff) > 4) return wDiff;
    const cDiff = (categoryRank.get(a.category as SpriteCategory) ?? 99) -
      (categoryRank.get(b.category as SpriteCategory) ?? 99);
    if (cDiff !== 0) return cDiff;
    return a.key.localeCompare(b.key);
  });

  const candidateCellSizes = Array.from(
    new Set([16, 24, 32, 36, 40, 48, baseGrid.cellW].filter((n) => n >= 16 && n <= 96))
  );
  const candidateCols = [8, 10, 12, 14, 16, 18, 20, 22, 24];

  let bestManifest = currentPacked;
  let bestScore = Infinity;

  for (const cellSize of candidateCellSizes) {
    for (const cols of candidateCols) {
      const candidateGrid = clampGridConfig({
        ...baseGrid,
        cols,
        cellW: cellSize,
        cellH: cellSize,
      });
      const candidate = packSpritesFixedGrid(sortedItems, candidateGrid, autotileSets);
      const area = candidate.sheetWidth * candidate.sheetHeight;
      const aspect = Math.max(
        candidate.sheetWidth / Math.max(1, candidate.sheetHeight),
        candidate.sheetHeight / Math.max(1, candidate.sheetWidth)
      );
      const aspectPenalty = aspect > 2.0 ? 1 + (aspect - 2.0) * 0.45 : 1;
      const score = area * aspectPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestManifest = candidate;
      }
    }
  }

  return {
    manifest: bestManifest,
    previousArea,
    optimizedArea: bestManifest.sheetWidth * bestManifest.sheetHeight,
  };
}
