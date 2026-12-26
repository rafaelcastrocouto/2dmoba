import {
  CELL_SIZE,
  MapData,
  MapEditorLayerSettings,
  MapMirrorAxis,
  MapPattern,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../../app/constants';
import {
  cloneSnapshot,
  EditorMode,
  EditorSnapshot,
  LayerKey,
  mirrorGridCell,
  PaletteItem,
  SelectedMapEntity,
} from '../types';

export interface TileArea {
  col1: number;
  row1: number;
  col2: number;
  row2: number;
}

export function getDefaultTileKindFromGame(mapData: MapData, col: number, row: number): string {
  if (mapData.editorLayers?.tiles?.laneDeleted) return 'grass0';
  const line = mapData.terrain[row];
  const ch = line ? line[col] : 'g';
  return ch === 'l' ? 'stone0' : 'grass0';
}

export function terrainHash(c: number, r: number): number {
  const value = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

export function pickTerrainVariantSprite(
  sprites: string[],
  procedural: boolean,
  pattern: MapPattern,
  col: number,
  row: number,
  fallback: string
): string {
  if (sprites.length === 0) return fallback;
  if (!procedural || sprites.length === 1) return sprites[0];
  if (pattern === 'chess') {
    return sprites[(col + row) % sprites.length];
  }
  const idx = Math.floor(terrainHash(col, row) * sprites.length);
  return sprites[Math.max(0, Math.min(sprites.length - 1, idx))];
}

export function buildInspectedTileEntity(params: {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  effectiveDebrisByTile: Map<string, string>;
  layerSettings: MapEditorLayerSettings;
  col: number;
  row: number;
}): { entity: SelectedMapEntity; tileId: string } {
  const { baseMap, snapshot, effectiveDebrisByTile, layerSettings, col, row } = params;
  const cellSize = baseMap.world?.cellSize || CELL_SIZE;
  const key = `${col},${row}`;
  const tileId = snapshot.paintedTiles[key] ?? getDefaultTileKindFromGame(baseMap, col, row);
  const debrisId = effectiveDebrisByTile.get(key);
  const isLane = tileId.startsWith('stone');
  const layerCfg = isLane ? layerSettings.tiles.lane : layerSettings.tiles.grass;
  const resolvedSprite = pickTerrainVariantSprite(
    layerCfg.sprites,
    layerCfg.procedural,
    layerCfg.pattern,
    col,
    row,
    tileId
  );
  return {
    tileId: resolvedSprite,
    entity: {
      id: key,
      source: 'tile',
      title: `Tile (${col}, ${row})`,
      kind: debrisId ? `${resolvedSprite} + ${debrisId}` : `Terrain (${resolvedSprite})`,
      behavior: `Procedural: ${
        layerCfg.procedural ? layerCfg.pattern : 'off'
      }${layerCfg.blocksPathfinding ? ' · Blocked' : ''}`,
      x: col * cellSize + cellSize / 2,
      y: row * cellSize + cellSize / 2,
      radius: cellSize / 2,
      blocksPathfinding: Boolean(layerCfg.blocksPathfinding),
      spriteKey: debrisId ?? resolvedSprite,
    },
  };
}

export function paintTileSnapshot(params: {
  snapshot: EditorSnapshot;
  col: number;
  row: number;
  editorMode: EditorMode;
  selectedLayerKey: LayerKey;
  selectedTileLayerId?: string;
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
  mirrorAxis?: MapMirrorAxis;
  worldTilesX?: number;
  worldTilesY?: number;
  cellSize?: number;
}): { next: EditorSnapshot; entity: SelectedMapEntity } {
  const {
    snapshot,
    col,
    row,
    editorMode,
    selectedLayerKey,
    selectedTileLayerId,
    activeBrush,
    mirrorSymmetry,
    mirrorAxis = 'diagonal_point',
    worldTilesX = WORLD_TILES_X,
    worldTilesY = WORLD_TILES_Y,
    cellSize = CELL_SIZE,
  } = params;
  const tileKey = `${col},${row}`;
  const next = cloneSnapshot(snapshot);
  const isCustomTileLayer =
    editorMode === 'tiles' &&
    Boolean(selectedTileLayerId) &&
    selectedTileLayerId !== 'grass' &&
    selectedTileLayerId !== 'lane';

  const tileId =
    editorMode === 'tiles'
      ? selectedTileLayerId === 'lane' || selectedLayerKey === 'terrainLane'
        ? 'stone0'
        : 'grass0'
      : activeBrush.id;

  const customSet =
    isCustomTileLayer && selectedTileLayerId
      ? new Set(next.customLayerTiles[selectedTileLayerId] ?? [])
      : null;

  const applyAt = (c: number, r: number) => {
    const k = `${c},${r}`;
    if (customSet) {
      customSet.add(k);
    } else if (editorMode !== 'tiles' && activeBrush.paletteKind === 'debris') {
      next.paintedDebris[k] = activeBrush.id;
    } else {
      next.paintedTiles[k] = tileId;
    }
  };

  applyAt(col, row);
  if (mirrorSymmetry) {
    const mirrored = mirrorGridCell(col, row, worldTilesX, worldTilesY, mirrorAxis);
    applyAt(mirrored.col, mirrored.row);
  }

  if (customSet && selectedTileLayerId) {
    next.customLayerTiles[selectedTileLayerId] = Array.from(customSet);
  }

  return {
    next,
    entity: {
      id: tileKey,
      source: 'tile',
      title: `${activeBrush.label} (${col}, ${row})`,
      kind: isCustomTileLayer ? 'Custom Tile Layer' : activeBrush.kindHint,
      behavior: 'Painted tile',
      x: col * cellSize + cellSize / 2,
      y: row * cellSize + cellSize / 2,
      radius: cellSize / 2,
      spriteKey: activeBrush.spriteKey,
    },
  };
}

export function floodFillTileSnapshot(params: {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  startCol: number;
  startRow: number;
  selectedLayerKey: LayerKey;
  selectedTileLayerId?: string;
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
  mirrorAxis?: MapMirrorAxis;
  worldTilesX?: number;
  worldTilesY?: number;
}): { next: EditorSnapshot | null; filledCount: number } {
  const {
    baseMap,
    snapshot,
    startCol,
    startRow,
    selectedLayerKey,
    selectedTileLayerId,
    activeBrush,
    mirrorSymmetry,
    mirrorAxis = 'diagonal_point',
    worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X,
    worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y,
  } = params;
  const startKey = `${startCol},${startRow}`;
  const isCustomTileLayer =
    Boolean(selectedTileLayerId) &&
    selectedTileLayerId !== 'grass' &&
    selectedTileLayerId !== 'lane';

  if (isCustomTileLayer && selectedTileLayerId) {
    const next = cloneSnapshot(snapshot);
    const layerSet = new Set(next.customLayerTiles[selectedTileLayerId] ?? []);
    if (layerSet.has(startKey)) {
      return { next: null, filledCount: 0 };
    }
    const targetKind =
      snapshot.paintedTiles[startKey] ?? getDefaultTileKindFromGame(baseMap, startCol, startRow);
    const visited = new Set<string>();
    const queue: Array<[number, number]> = [[startCol, startRow]];
    let filledCount = 0;
    const maxFill = 420;

    while (queue.length > 0 && filledCount < maxFill) {
      const [c, r] = queue.shift()!;
      const k = `${c},${r}`;
      if (visited.has(k)) continue;
      visited.add(k);
      if (layerSet.has(k)) continue;
      const currentKind = next.paintedTiles[k] ?? getDefaultTileKindFromGame(baseMap, c, r);
      if (currentKind !== targetKind) continue;

      layerSet.add(k);
      if (mirrorSymmetry) {
        const mirrored = mirrorGridCell(c, r, worldTilesX, worldTilesY, mirrorAxis);
        layerSet.add(`${mirrored.col},${mirrored.row}`);
      }
      filledCount++;
      if (c > 0) queue.push([c - 1, r]);
      if (c < worldTilesX - 1) queue.push([c + 1, r]);
      if (r > 0) queue.push([c, r - 1]);
      if (r < worldTilesY - 1) queue.push([c, r + 1]);
    }
    next.customLayerTiles[selectedTileLayerId] = Array.from(layerSet);
    return { next, filledCount };
  }

  const targetKind =
    snapshot.paintedTiles[startKey] ?? getDefaultTileKindFromGame(baseMap, startCol, startRow);
  const tileId =
    selectedTileLayerId === 'lane' || selectedLayerKey === 'terrainLane' ? 'stone0' : 'grass0';
  if (targetKind === tileId && targetKind === activeBrush.id) {
    return { next: null, filledCount: 0 };
  }
  if (targetKind === tileId) {
    return { next: null, filledCount: 0 };
  }

  const next = cloneSnapshot(snapshot);
  const visited = new Set<string>();
  const queue: Array<[number, number]> = [[startCol, startRow]];
  let filledCount = 0;
  const maxFill = 420;

  while (queue.length > 0 && filledCount < maxFill) {
    const [c, r] = queue.shift()!;
    const k = `${c},${r}`;
    if (visited.has(k)) continue;
    visited.add(k);

    const currentKind = next.paintedTiles[k] ?? getDefaultTileKindFromGame(baseMap, c, r);
    if (currentKind !== targetKind) continue;

    next.paintedTiles[k] = tileId;
    if (mirrorSymmetry) {
      const mirrored = mirrorGridCell(c, r, worldTilesX, worldTilesY, mirrorAxis);
      next.paintedTiles[`${mirrored.col},${mirrored.row}`] = tileId;
    }
    filledCount++;

    if (c > 0) queue.push([c - 1, r]);
    if (c < worldTilesX - 1) queue.push([c + 1, r]);
    if (r > 0) queue.push([c, r - 1]);
    if (r < worldTilesY - 1) queue.push([c, r + 1]);
  }

  return { next, filledCount };
}

export function applyTileAreaSnapshot(params: {
  snapshot: EditorSnapshot;
  selectedTileArea: TileArea;
  selectedLayerKey: LayerKey;
  selectedTileLayerId?: string;
  baseDebrisByTile: Map<string, string>;
  mirrorSymmetry: boolean;
  mirrorAxis?: MapMirrorAxis;
  clear: boolean;
  worldTilesX?: number;
  worldTilesY?: number;
}): { next: EditorSnapshot; tileId: string } {
  const {
    snapshot,
    selectedTileArea,
    selectedLayerKey,
    selectedTileLayerId,
    baseDebrisByTile,
    mirrorSymmetry,
    mirrorAxis = 'diagonal_point',
    clear,
    worldTilesX = WORLD_TILES_X,
    worldTilesY = WORLD_TILES_Y,
  } = params;
  const next = cloneSnapshot(snapshot);
  const isCustomTileLayer =
    Boolean(selectedTileLayerId) &&
    selectedTileLayerId !== 'grass' &&
    selectedTileLayerId !== 'lane';

  if (isCustomTileLayer && selectedTileLayerId) {
    const layerSet = new Set(next.customLayerTiles[selectedTileLayerId] ?? []);
    const applyCustomAt = (col: number, row: number) => {
      const key = `${col},${row}`;
      if (clear) layerSet.delete(key);
      else layerSet.add(key);
    };
    for (let row = selectedTileArea.row1; row <= selectedTileArea.row2; row++) {
      for (let col = selectedTileArea.col1; col <= selectedTileArea.col2; col++) {
        applyCustomAt(col, row);
        if (mirrorSymmetry) {
          const mirrored = mirrorGridCell(col, row, worldTilesX, worldTilesY, mirrorAxis);
          applyCustomAt(mirrored.col, mirrored.row);
        }
      }
    }
    next.customLayerTiles[selectedTileLayerId] = Array.from(layerSet);
    return { next, tileId: selectedTileLayerId };
  }

  const tileId =
    selectedTileLayerId === 'lane' || selectedLayerKey === 'terrainLane' ? 'stone0' : 'grass0';
  const applyAt = (col: number, row: number) => {
    const key = `${col},${row}`;
    if (clear) {
      delete next.paintedTiles[key];
      if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
      else delete next.paintedDebris[key];
    } else {
      next.paintedTiles[key] = tileId;
      if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
      else delete next.paintedDebris[key];
    }
  };
  for (let row = selectedTileArea.row1; row <= selectedTileArea.row2; row++) {
    for (let col = selectedTileArea.col1; col <= selectedTileArea.col2; col++) {
      applyAt(col, row);
      if (mirrorSymmetry) {
        const mirrored = mirrorGridCell(col, row, worldTilesX, worldTilesY, mirrorAxis);
        applyAt(mirrored.col, mirrored.row);
      }
    }
  }
  return { next, tileId };
}
