// Shared fixed-grid atlas helpers matching src/game/atlas.ts.
import fs from 'node:fs';

export const DEFAULT_SPRITE_GRID = {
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

export function normalizeManifestEntries(manifest) {
  const raw = manifest?.sprites;
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') return Object.values(raw);
  return [];
}

export function readSpriteManifest(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function writeSpriteManifest(filePath, manifest) {
  fs.writeFileSync(filePath, JSON.stringify(manifest, null, 2) + '\n');
}

export function computeGridSpanCols(spriteW, grid = DEFAULT_SPRITE_GRID) {
  if (spriteW <= grid.cellW) return 1;
  const stepX = Math.max(1, grid.cellW + grid.spacingX);
  return Math.max(1, Math.min(grid.cols, 1 + Math.ceil((spriteW - grid.cellW) / stepX)));
}

export function computeGridSpanRows(spriteH, grid = DEFAULT_SPRITE_GRID) {
  if (spriteH <= grid.cellH) return 1;
  const effLabel = grid.showLabels ? grid.labelHeight : 0;
  const stepY = Math.max(1, grid.cellH + effLabel + grid.spacingY);
  return Math.max(1, 1 + Math.ceil((spriteH - grid.cellH) / stepY));
}

export function getGridSlotMetrics(col, row, spanCols, spanRows, grid = DEFAULT_SPRITE_GRID) {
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
  w,
  h,
  col,
  row,
  spanCols,
  spanRows,
  grid = DEFAULT_SPRITE_GRID
) {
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

/**
 * Packs a list of sprite descriptors (`{ key, category, w, h, col?, row?, spanCols?, spanRows? }`)
 * into a fixed-grid manifest without overlapping cells.
 */
export function layoutFixedGridSprites(items, rawGrid = {}, autotileSets = []) {
  const grid = { ...DEFAULT_SPRITE_GRID, ...rawGrid };
  const effLabel = grid.showLabels ? grid.labelHeight : 0;
  const occupied = [];

  const ensureRows = (rows) => {
    while (occupied.length < rows) occupied.push(new Array(grid.cols).fill(false));
  };
  const canPlace = (col, row, spanCols, spanRows) => {
    if (col < 0 || col + spanCols > grid.cols) return false;
    ensureRows(row + spanRows);
    for (let r = row; r < row + spanRows; r++) {
      for (let c = col; c < col + spanCols; c++) {
        if (occupied[r][c]) return false;
      }
    }
    return true;
  };
  const markOccupied = (col, row, spanCols, spanRows) => {
    ensureRows(row + spanRows);
    for (let r = row; r < row + spanRows; r++) {
      for (let c = col; c < col + spanCols; c++) occupied[r][c] = true;
    }
  };
  const findSlot = (spanCols, spanRows) => {
    for (let r = 0; r < 2000; r++) {
      for (let c = 0; c <= grid.cols - spanCols; c++) {
        if (canPlace(c, r, spanCols, spanRows)) return { col: c, row: r };
      }
    }
    return { col: 0, row: occupied.length };
  };

  const sprites = items.map((item) => {
    const spanCols = item.spanCols ?? computeGridSpanCols(item.w, grid);
    const spanRows = item.spanRows ?? computeGridSpanRows(item.h, grid);
    const hasPos = typeof item.col === 'number' && typeof item.row === 'number';
    const { col, row } = hasPos ? { col: item.col, row: item.row } : findSlot(spanCols, spanRows);
    markOccupied(col, row, spanCols, spanRows);
    const { x, y } = computeSpritePositionInSlot(
      item.w,
      item.h,
      col,
      row,
      spanCols,
      spanRows,
      grid
    );
    return {
      key: item.key,
      category: item.category ?? 'tiles',
      x,
      y,
      w: item.w,
      h: item.h,
      col,
      row,
      spanCols,
      spanRows,
    };
  });

  const totalRows = Math.max(1, occupied.length);
  const sheetWidth = grid.padX * 2 + grid.cols * grid.cellW + Math.max(0, grid.cols - 1) * grid.spacingX;
  const sheetHeight =
    grid.padY * 2 + totalRows * (grid.cellH + effLabel) + Math.max(0, totalRows - 1) * grid.spacingY;

  return {
    version: 2,
    sheetWidth,
    sheetHeight,
    grid,
    autotileSets,
    sprites,
  };
}
