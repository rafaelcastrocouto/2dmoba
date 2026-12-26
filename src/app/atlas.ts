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

  return buildManifestFromEntries(entries, grid, autotileSets);
}

export function computeAtlasSheetDimensions(
  entries: SpriteSheetEntry[],
  grid: SpriteGridConfig
): { sheetWidth: number; sheetHeight: number } {
  let maxUsedRow = 1;
  let maxRightPx =
    grid.padX * 2 + grid.cols * grid.cellW + Math.max(0, grid.cols - 1) * grid.spacingX;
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
    sheetWidth: Math.max(64, maxRightPx),
    sheetHeight: Math.max(64, gridHeight, maxBottomPx),
  };
}

function buildManifestFromEntries(
  entries: SpriteSheetEntry[],
  grid: SpriteGridConfig,
  autotileSets: AutotileSetDef[] = DEFAULT_AUTOTILE_SETS
): SpriteCollectionManifest {
  const { sheetWidth, sheetHeight } = computeAtlasSheetDimensions(entries, grid);
  return {
    version: 2,
    sheetWidth,
    sheetHeight,
    grid,
    autotileSets: autotileSets.map((set) => ({
      ...set,
      slots: { ...set.slots },
    })),
    sprites: entries,
  };
}

export function realignSpritesToGrid(
  sprites: SpriteSheetEntry[],
  rawGrid?: Partial<SpriteGridConfig> | null,
  autotileSets: AutotileSetDef[] = DEFAULT_AUTOTILE_SETS
): SpriteCollectionManifest {
  const grid = clampGridConfig(rawGrid);
  if (sprites.length === 0) {
    return buildManifestFromEntries([], grid, autotileSets);
  }

  const occupied = new Set<string>();
  const realigned: SpriteSheetEntry[] = [];
  let canPreserveAll = true;

  for (const s of sprites) {
    const col = Number.isFinite(s.col) ? Math.max(0, Math.round(s.col)) : -1;
    const row = Number.isFinite(s.row) ? Math.max(0, Math.round(s.row)) : -1;
    const spanCols = computeGridSpanCols(s.w, grid);
    const spanRows = computeGridSpanRows(s.h, grid);
    if (col < 0 || row < 0 || col + spanCols > grid.cols) {
      canPreserveAll = false;
      break;
    }
    let overlaps = false;
    for (let r = row; r < row + spanRows; r++) {
      for (let c = col; c < col + spanCols; c++) {
        const cellKey = `${c},${r}`;
        if (occupied.has(cellKey)) {
          overlaps = true;
          break;
        }
        occupied.add(cellKey);
      }
      if (overlaps) break;
    }
    if (overlaps) {
      canPreserveAll = false;
      break;
    }
    const pos = computeSpritePositionInSlot(s.w, s.h, col, row, spanCols, spanRows, grid);
    realigned.push({
      ...s,
      col,
      row,
      spanCols,
      spanRows,
      x: pos.x,
      y: pos.y,
    });
  }

  if (canPreserveAll) {
    return buildManifestFromEntries(realigned, grid, autotileSets);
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

export function moveAtlasSpriteToCell(
  manifest: SpriteCollectionManifest,
  spriteKey: string,
  targetCol: number,
  targetRow: number,
  autotileSets: AutotileSetDef[] = manifest.autotileSets ?? DEFAULT_AUTOTILE_SETS
): SpriteCollectionManifest {
  const grid = clampGridConfig(manifest.grid);
  const target = manifest.sprites.find((s) => s.key === spriteKey);
  if (!target) return manifest;

  const targetSpanCols = computeGridSpanCols(target.w, grid);
  const targetSpanRows = computeGridSpanRows(target.h, grid);
  const nextCol = Math.max(0, Math.min(grid.cols - targetSpanCols, Math.round(targetCol)));
  const nextRow = Math.max(0, Math.round(targetRow));

  if (
    nextCol === (target.col ?? 0) &&
    nextRow === (target.row ?? 0) &&
    targetSpanCols === (target.spanCols ?? 1) &&
    targetSpanRows === (target.spanRows ?? 1)
  ) {
    return realignSpritesToGrid(manifest.sprites, grid, autotileSets);
  }

  const origCol = Math.max(0, Math.min(grid.cols - targetSpanCols, target.col ?? 0));
  const origRow = Math.max(0, target.row ?? 0);

  const rectsOverlap = (
    c1: number,
    r1: number,
    sc1: number,
    sr1: number,
    c2: number,
    r2: number,
    sc2: number,
    sr2: number
  ) => c1 < c2 + sc2 && c1 + sc1 > c2 && r1 < r2 + sr2 && r1 + sr1 > r2;

  const normalizedOthers = manifest.sprites
    .filter((s) => s.key !== spriteKey)
    .map((s) => ({
      ...s,
      col: Math.max(0, s.col ?? 0),
      row: Math.max(0, s.row ?? 0),
      spanCols: computeGridSpanCols(s.w, grid),
      spanRows: computeGridSpanRows(s.h, grid),
    }));

  const overlappingOthers = normalizedOthers.filter((o) =>
    rectsOverlap(nextCol, nextRow, targetSpanCols, targetSpanRows, o.col, o.row, o.spanCols, o.spanRows)
  );
  const nonOverlappingOthers = normalizedOthers.filter(
    (o) =>
      !rectsOverlap(nextCol, nextRow, targetSpanCols, targetSpanRows, o.col, o.row, o.spanCols, o.spanRows)
  );

  const occupied = new Set<string>();
  const markCells = (col: number, row: number, sc: number, sr: number) => {
    for (let r = row; r < row + sr; r++) {
      for (let c = col; c < col + sc; c++) {
        occupied.add(`${c},${r}`);
      }
    }
  };
  const canPlace = (col: number, row: number, sc: number, sr: number): boolean => {
    if (col < 0 || row < 0 || col + sc > grid.cols) return false;
    for (let r = row; r < row + sr; r++) {
      for (let c = col; c < col + sc; c++) {
        if (occupied.has(`${c},${r}`)) return false;
      }
    }
    return true;
  };

  markCells(nextCol, nextRow, targetSpanCols, targetSpanRows);
  for (const o of nonOverlappingOthers) {
    markCells(o.col, o.row, o.spanCols, o.spanRows);
  }

  const placementMap = new Map<string, { col: number; row: number; spanCols: number; spanRows: number }>();
  placementMap.set(spriteKey, {
    col: nextCol,
    row: nextRow,
    spanCols: targetSpanCols,
    spanRows: targetSpanRows,
  });
  for (const o of nonOverlappingOthers) {
    placementMap.set(o.key, {
      col: o.col,
      row: o.row,
      spanCols: o.spanCols,
      spanRows: o.spanRows,
    });
  }

  // If a single overlapping sprite fits cleanly in the dragged sprite's vacated slot, swap directly.
  if (
    overlappingOthers.length === 1 &&
    canPlace(origCol, origRow, overlappingOthers[0].spanCols, overlappingOthers[0].spanRows)
  ) {
    const collider = overlappingOthers[0];
    markCells(origCol, origRow, collider.spanCols, collider.spanRows);
    placementMap.set(collider.key, {
      col: origCol,
      row: origRow,
      spanCols: collider.spanCols,
      spanRows: collider.spanRows,
    });
  } else {
    for (const collider of overlappingOthers) {
      let placedCol = 0;
      let placedRow = 0;
      if (canPlace(origCol, origRow, collider.spanCols, collider.spanRows)) {
        placedCol = origCol;
        placedRow = origRow;
      } else {
        let found = false;
        for (let r = 0; r < 1000 && !found; r++) {
          for (let c = 0; c <= grid.cols - collider.spanCols; c++) {
            if (canPlace(c, r, collider.spanCols, collider.spanRows)) {
              placedCol = c;
              placedRow = r;
              found = true;
              break;
            }
          }
        }
      }
      markCells(placedCol, placedRow, collider.spanCols, collider.spanRows);
      placementMap.set(collider.key, {
        col: placedCol,
        row: placedRow,
        spanCols: collider.spanCols,
        spanRows: collider.spanRows,
      });
    }
  }

  const nextEntries: SpriteSheetEntry[] = manifest.sprites.map((s) => {
    const placed = placementMap.get(s.key) ?? {
      col: s.col ?? 0,
      row: s.row ?? 0,
      spanCols: computeGridSpanCols(s.w, grid),
      spanRows: computeGridSpanRows(s.h, grid),
    };
    const pos = computeSpritePositionInSlot(
      s.w,
      s.h,
      placed.col,
      placed.row,
      placed.spanCols,
      placed.spanRows,
      grid
    );
    return {
      ...s,
      col: placed.col,
      row: placed.row,
      spanCols: placed.spanCols,
      spanRows: placed.spanRows,
      x: pos.x,
      y: pos.y,
    };
  });

  return buildManifestFromEntries(nextEntries, grid, autotileSets);
}

/**
 * Moves multiple sprites together to new fixed-grid coordinates, keeping non-colliding
 * sprites anchored and vacating/relocating colliders cleanly into free slots.
 */
export function moveAtlasSpritesBatch(
  manifest: SpriteCollectionManifest,
  moves: Array<{ key: string; col: number; row: number }>,
  autotileSets: AutotileSetDef[] = DEFAULT_AUTOTILE_SETS
): SpriteCollectionManifest {
  if (moves.length === 0) return manifest;
  if (moves.length === 1) {
    return moveAtlasSpriteToCell(manifest, moves[0].key, moves[0].col, moves[0].row, autotileSets);
  }
  const grid = clampGridConfig(manifest.grid);
  const rectsOverlap = (
    c1: number,
    r1: number,
    sc1: number,
    sr1: number,
    c2: number,
    r2: number,
    sc2: number,
    sr2: number
  ) => c1 < c2 + sc2 && c1 + sc1 > c2 && r1 < r2 + sr2 && r1 + sr1 > r2;

  const moveByKey = new Map(moves.map((m) => [m.key, m]));
  const normalizedEntries = manifest.sprites.map((s) => {
    const sc = s.spanCols ?? computeGridSpanCols(s.w, grid);
    const sr = s.spanRows ?? computeGridSpanRows(s.h, grid);
    const curCol = Math.max(0, Math.min(grid.cols - sc, s.col ?? 0));
    const curRow = Math.max(0, s.row ?? 0);
    return { entry: s, col: curCol, row: curRow, spanCols: sc, spanRows: sr };
  });

  const targetPlaced: Array<{
    entry: SpriteSheetEntry;
    origCol: number;
    origRow: number;
    nextCol: number;
    nextRow: number;
    spanCols: number;
    spanRows: number;
  }> = [];
  const staticEntries: typeof normalizedEntries = [];

  for (const item of normalizedEntries) {
    const req = moveByKey.get(item.entry.key);
    if (!req) {
      staticEntries.push(item);
      continue;
    }
    targetPlaced.push({
      entry: item.entry,
      origCol: item.col,
      origRow: item.row,
      nextCol: Math.max(0, Math.min(grid.cols - item.spanCols, Math.round(req.col))),
      nextRow: Math.max(0, Math.round(req.row)),
      spanCols: item.spanCols,
      spanRows: item.spanRows,
    });
  }

  if (targetPlaced.length === 0) return manifest;

  const occupied = new Set<string>();
  const markCells = (col: number, row: number, sc: number, sr: number) => {
    for (let r = row; r < row + sr; r++) {
      for (let c = col; c < col + sc; c++) {
        occupied.add(`${c},${r}`);
      }
    }
  };
  const canPlace = (col: number, row: number, sc: number, sr: number): boolean => {
    if (col < 0 || row < 0 || col + sc > grid.cols) return false;
    for (let r = row; r < row + sr; r++) {
      for (let c = col; c < col + sc; c++) {
        if (occupied.has(`${c},${r}`)) return false;
      }
    }
    return true;
  };

  const placementMap = new Map<
    string,
    { col: number; row: number; spanCols: number; spanRows: number }
  >();

  // Place moving sprites in desired positions (de-conflicting if two moving sprites collide)
  for (const mv of targetPlaced) {
    let placedCol = mv.nextCol;
    let placedRow = mv.nextRow;
    if (!canPlace(placedCol, placedRow, mv.spanCols, mv.spanRows)) {
      let found = false;
      for (let r = placedRow; r < 1000 && !found; r++) {
        for (let c = 0; c <= grid.cols - mv.spanCols; c++) {
          if (canPlace(c, r, mv.spanCols, mv.spanRows)) {
            placedCol = c;
            placedRow = r;
            found = true;
            break;
          }
        }
      }
    }
    markCells(placedCol, placedRow, mv.spanCols, mv.spanRows);
    placementMap.set(mv.entry.key, {
      col: placedCol,
      row: placedRow,
      spanCols: mv.spanCols,
      spanRows: mv.spanRows,
    });
  }

  // Keep static sprites that don't overlap any newly placed cell
  const colliders: typeof staticEntries = [];
  for (const st of staticEntries) {
    const overlapsMoved = Array.from(placementMap.values()).some((p) =>
      rectsOverlap(st.col, st.row, st.spanCols, st.spanRows, p.col, p.row, p.spanCols, p.spanRows)
    );
    if (!overlapsMoved && canPlace(st.col, st.row, st.spanCols, st.spanRows)) {
      markCells(st.col, st.row, st.spanCols, st.spanRows);
      placementMap.set(st.entry.key, {
        col: st.col,
        row: st.row,
        spanCols: st.spanCols,
        spanRows: st.spanRows,
      });
    } else {
      colliders.push(st);
    }
  }

  // Relocate any displaced static sprites into vacated slots or earliest free slots
  const vacatedSlots = targetPlaced.map((m) => ({ col: m.origCol, row: m.origRow }));
  for (const col of colliders) {
    let placedCol = 0;
    let placedRow = 0;
    let found = false;
    for (const vac of vacatedSlots) {
      if (canPlace(vac.col, vac.row, col.spanCols, col.spanRows)) {
        placedCol = vac.col;
        placedRow = vac.row;
        found = true;
        break;
      }
    }
    for (let r = 0; r < 1000 && !found; r++) {
      for (let c = 0; c <= grid.cols - col.spanCols; c++) {
        if (canPlace(c, r, col.spanCols, col.spanRows)) {
          placedCol = c;
          placedRow = r;
          found = true;
          break;
        }
      }
    }
    markCells(placedCol, placedRow, col.spanCols, col.spanRows);
    placementMap.set(col.entry.key, {
      col: placedCol,
      row: placedRow,
      spanCols: col.spanCols,
      spanRows: col.spanRows,
    });
  }

  const nextEntries: SpriteSheetEntry[] = manifest.sprites.map((s) => {
    const placed = placementMap.get(s.key) ?? {
      col: s.col ?? 0,
      row: s.row ?? 0,
      spanCols: computeGridSpanCols(s.w, grid),
      spanRows: computeGridSpanRows(s.h, grid),
    };
    const pos = computeSpritePositionInSlot(
      s.w,
      s.h,
      placed.col,
      placed.row,
      placed.spanCols,
      placed.spanRows,
      grid
    );
    return {
      ...s,
      col: placed.col,
      row: placed.row,
      spanCols: placed.spanCols,
      spanRows: placed.spanRows,
      x: pos.x,
      y: pos.y,
    };
  });

  return buildManifestFromEntries(nextEntries, grid, autotileSets);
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

export function extractSpriteSheetEntries(
  raw: SpriteSheetEntry[] | Record<string, SpriteSheetEntry> | null | undefined
): SpriteSheetEntry[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') return Object.values(raw).filter(Boolean);
  return [];
}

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

  const sprites = extractSpriteSheetEntries(
    raw?.sprites as SpriteSheetEntry[] | Record<string, SpriteSheetEntry> | undefined
  );
  if (raw?.version === 2 && raw.grid && sprites.every((s) => Number.isFinite(s.col))) {
    return realignSpritesToGrid(sprites, grid, autotileSets);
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

