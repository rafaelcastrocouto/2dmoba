import React from 'react';
import {
  CELL_SIZE,
  MapData,
  MapEditorLayerSettings,
  MapTerrainTileLayerSettings,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../../game/constants';
import {
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  EditorMode,
  EditorSnapshot,
  LayerKey,
  PaletteItem,
  SelectedMapEntity,
  TERRAIN_ITEMS,
} from './types';

export interface TileArea {
  col1: number;
  row1: number;
  col2: number;
  row2: number;
}

export function getDefaultTileKindFromMap(mapData: MapData, col: number, row: number): string {
  const line = mapData.terrain[row];
  const ch = line ? line[col] : 'g';
  return ch === 'l' ? 'stone0' : 'grass0';
}

export function terrainHash(c: number, r: number): number {
  const value = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123;
  return value - Math.floor(value);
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
  const key = `${col},${row}`;
  const tileId = snapshot.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, col, row);
  const debrisId = effectiveDebrisByTile.get(key);
  return {
    tileId,
    entity: {
      id: key,
      source: 'tile',
      title: `Tile (${col}, ${row})`,
      kind: debrisId ? `${tileId} + ${debrisId}` : `Terrain (${tileId})`,
      behavior: `Procedural: ${
        tileId.startsWith('stone')
          ? layerSettings.tiles.lane.procedural
            ? layerSettings.tiles.lane.pattern
            : 'off'
          : layerSettings.tiles.grass.procedural
            ? layerSettings.tiles.grass.pattern
            : 'off'
      }`,
      x: col * CELL_SIZE + CELL_SIZE / 2,
      y: row * CELL_SIZE + CELL_SIZE / 2,
      radius: CELL_SIZE / 2,
      spriteKey: debrisId ?? tileId,
    },
  };
}

export function paintTileSnapshot(params: {
  snapshot: EditorSnapshot;
  col: number;
  row: number;
  editorMode: EditorMode;
  selectedLayerKey: LayerKey;
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
}): { next: EditorSnapshot; entity: SelectedMapEntity } {
  const { snapshot, col, row, editorMode, selectedLayerKey, activeBrush, mirrorSymmetry } = params;
  const tileKey = `${col},${row}`;
  const next = cloneSnapshot(snapshot);
  const tileId =
    editorMode === 'tiles'
      ? selectedLayerKey === 'terrainLane'
        ? 'stone0'
        : 'grass0'
      : activeBrush.id;
  const applyAt = (c: number, r: number) => {
    const k = `${c},${r}`;
    if (editorMode !== 'tiles' && activeBrush.paletteKind === 'debris') {
      next.paintedDebris[k] = activeBrush.id;
    } else {
      next.paintedTiles[k] = tileId;
    }
  };

  applyAt(col, row);
  if (mirrorSymmetry) {
    const mc = WORLD_TILES_X - 1 - col;
    const mr = WORLD_TILES_Y - 1 - row;
    applyAt(mc, mr);
  }

  return {
    next,
    entity: {
      id: tileKey,
      source: 'tile',
      title: `${activeBrush.label} (${col}, ${row})`,
      kind: activeBrush.kindHint,
      behavior: 'Painted tile',
      x: col * CELL_SIZE + CELL_SIZE / 2,
      y: row * CELL_SIZE + CELL_SIZE / 2,
      radius: CELL_SIZE / 2,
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
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
}): { next: EditorSnapshot | null; filledCount: number } {
  const { baseMap, snapshot, startCol, startRow, selectedLayerKey, activeBrush, mirrorSymmetry } =
    params;
  const startKey = `${startCol},${startRow}`;
  const targetKind =
    snapshot.paintedTiles[startKey] ?? getDefaultTileKindFromMap(baseMap, startCol, startRow);
  if (targetKind === activeBrush.id) {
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

    const currentKind = next.paintedTiles[k] ?? getDefaultTileKindFromMap(baseMap, c, r);
    if (currentKind !== targetKind) continue;

    const tileId = selectedLayerKey === 'terrainLane' ? 'stone0' : 'grass0';
    next.paintedTiles[k] = tileId;
    if (mirrorSymmetry) {
      next.paintedTiles[`${WORLD_TILES_X - 1 - c},${WORLD_TILES_Y - 1 - r}`] = tileId;
    }
    filledCount++;

    if (c > 0) queue.push([c - 1, r]);
    if (c < WORLD_TILES_X - 1) queue.push([c + 1, r]);
    if (r > 0) queue.push([c, r - 1]);
    if (r < WORLD_TILES_Y - 1) queue.push([c, r + 1]);
  }

  return { next, filledCount };
}

export function applyTileAreaSnapshot(params: {
  snapshot: EditorSnapshot;
  selectedTileArea: TileArea;
  selectedLayerKey: LayerKey;
  baseDebrisByTile: Map<string, string>;
  mirrorSymmetry: boolean;
  clear: boolean;
}): { next: EditorSnapshot; tileId: string } {
  const { snapshot, selectedTileArea, selectedLayerKey, baseDebrisByTile, mirrorSymmetry, clear } =
    params;
  const next = cloneSnapshot(snapshot);
  const tileId = selectedLayerKey === 'terrainLane' ? 'stone0' : 'grass0';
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
        applyAt(WORLD_TILES_X - 1 - col, WORLD_TILES_Y - 1 - row);
      }
    }
  }
  return { next, tileId };
}

interface TilesLayerOptionsProps {
  activeTerrainLayer: 'grass' | 'lane';
  activeTerrainSettings: MapTerrainTileLayerSettings;
  onUpdateTerrainSettings: (
    layer: 'grass' | 'lane',
    updater: (current: MapTerrainTileLayerSettings) => MapTerrainTileLayerSettings
  ) => void;
}

export const TilesLayerOptions: React.FC<TilesLayerOptionsProps> = ({
  activeTerrainLayer,
  activeTerrainSettings,
  onUpdateTerrainSettings,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={activeTerrainSettings.procedural}
        onChange={(event) =>
          onUpdateTerrainSettings(activeTerrainLayer, (current) => ({
            ...current,
            procedural: event.target.checked,
          }))
        }
        className="rpg-checkbox"
      />
      Procedural {activeTerrainLayer} tiles
    </label>
    <div className="grid grid-cols-2 gap-1">
      {(['random', 'chess'] as const).map((pattern) => (
        <button
          key={pattern}
          type="button"
          disabled={!activeTerrainSettings.procedural}
          onClick={() =>
            onUpdateTerrainSettings(activeTerrainLayer, (current) => ({
              ...current,
              pattern,
            }))
          }
          aria-pressed={activeTerrainSettings.pattern === pattern}
          className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
            activeTerrainSettings.pattern === pattern ? 'rpg-btn-active' : ''
          }`}
        >
          {pattern}
        </button>
      ))}
    </div>
  </div>
);

interface TilesPalettePanelProps {
  activeTerrainLayer: 'grass' | 'lane';
  grassTerrainItems: PaletteItem[];
  stoneTerrainItems: PaletteItem[];
  layerSettings: MapEditorLayerSettings;
  tileSpriteUrls: Record<string, string>;
  onToggleLayerSprite: (layer: 'grass' | 'lane', spriteId: string) => void;
}

export const TilesPalettePanel: React.FC<TilesPalettePanelProps> = ({
  activeTerrainLayer,
  grassTerrainItems,
  stoneTerrainItems,
  layerSettings,
  tileSpriteUrls,
  onToggleLayerSprite,
}) => {
  const renderTerrainVariant = (item: PaletteItem, layer: 'grass' | 'lane') => {
    const checked = layerSettings.tiles[layer].sprites.includes(item.id);
    return (
      <label
        key={`${layer}-${item.id}`}
        className={`rpg-btn p-1 flex flex-col items-center gap-1 text-center cursor-pointer ${
          checked ? 'rpg-btn-active' : ''
        }`}
        title={`${item.label} ${checked ? 'included in' : 'excluded from'} procedural ${layer} tiles`}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onToggleLayerSprite(layer, item.id)}
          aria-label={`${item.label} ${layer} procedural tile`}
          className="rpg-checkbox"
        />
        <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden">
          <img
            src={tileSpriteUrls[item.id]}
            alt=""
            className="pixel-img max-w-[26px] max-h-[26px] object-contain"
          />
        </span>
        <span className="text-[8px] leading-tight line-clamp-2 w-full">{item.label}</span>
      </label>
    );
  };

  return (
    <div className="grid grid-cols-3 gap-1">
      {grassTerrainItems.map((item) => renderTerrainVariant(item, activeTerrainLayer))}
      {stoneTerrainItems.map((item) => renderTerrainVariant(item, activeTerrainLayer))}
    </div>
  );
};

interface TilesSvgLayerProps {
  layersVisible: Record<LayerKey, boolean>;
  tileSpriteUrls: Record<string, string>;
  grassPreviewId: string;
  stonePreviewId: string;
  layerSettings: MapEditorLayerSettings;
  baseStoneCells: Array<{ col: number; row: number }>;
  snapshot: EditorSnapshot;
  paintedTileEntries: Array<[string, string]>;
  paintedDebrisEntries: Array<[string, string]>;
}

export const TilesSvgLayer: React.FC<TilesSvgLayerProps> = ({
  layersVisible,
  tileSpriteUrls,
  grassPreviewId,
  stonePreviewId,
  layerSettings,
  baseStoneCells,
  snapshot,
  paintedTileEntries,
  paintedDebrisEntries,
}) => (
  <>
    <rect
      width={WORLD_WIDTH}
      height={WORLD_HEIGHT}
      fill={
        layersVisible.terrain &&
        tileSpriteUrls[grassPreviewId] &&
        layerSettings.tiles.grass.sprites.includes(grassPreviewId)
          ? 'url(#editor-pattern-grass0)'
          : layersVisible.terrain
            ? '#4a6e25'
            : '#1b2019'
      }
    />
    {layersVisible.terrainLane &&
      baseStoneCells.map(({ col, row }) => {
        if (snapshot.paintedTiles[`${col},${row}`]) return null;
        return (
          <rect
            key={`base-l-${col}-${row}`}
            x={col * CELL_SIZE}
            y={row * CELL_SIZE}
            width={CELL_SIZE}
            height={CELL_SIZE}
            fill={
              tileSpriteUrls[stonePreviewId] &&
              layerSettings.tiles.lane.sprites.includes(stonePreviewId)
                ? 'url(#editor-pattern-stone0)'
                : '#7a6a4d'
            }
          />
        );
      })}

    {paintedTileEntries.map(([key, itemId]) => {
      const [colStr, rowStr] = key.split(',');
      const col = Number(colStr);
      const row = Number(rowStr);
      const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
      const laneTile = itemId.startsWith('stone');
      if (laneTile ? !layersVisible.terrainLane : !layersVisible.terrain) return null;
      const previewId = laneTile ? stonePreviewId : grassPreviewId;
      const enabledSprites = laneTile
        ? layerSettings.tiles.lane.sprites
        : layerSettings.tiles.grass.sprites;
      const hasSpecificSprite =
        Boolean(tileSpriteUrls[itemId]) &&
        (itemId !== 'grass0' && itemId !== 'stone0' ? true : enabledSprites.includes(itemId));
      const displayId = hasSpecificSprite ? itemId : previewId;
      const spriteUrl = tileSpriteUrls[displayId];
      if ((hasSpecificSprite || enabledSprites.includes(previewId)) && spriteUrl) {
        return (
          <image
            key={`tile-${key}`}
            href={spriteUrl}
            x={col * CELL_SIZE}
            y={row * CELL_SIZE}
            width={CELL_SIZE}
            height={CELL_SIZE}
            preserveAspectRatio="none"
          />
        );
      }
      return (
        <rect
          key={`tile-${key}`}
          x={col * CELL_SIZE}
          y={row * CELL_SIZE}
          width={CELL_SIZE}
          height={CELL_SIZE}
          fill={laneTile ? '#7a6a4d' : item?.previewColor ?? '#4a6e25'}
        />
      );
    })}

    {layersVisible.terrain &&
      paintedDebrisEntries.map(([key, itemId]) => {
        const [colStr, rowStr] = key.split(',');
        const col = Number(colStr);
        const row = Number(rowStr);
        const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
        const spriteUrl = tileSpriteUrls[itemId];
        if (layerSettings.tiles.sprites.includes(itemId) && spriteUrl) {
          return (
            <image
              key={`debris-${key}`}
              href={spriteUrl}
              x={col * CELL_SIZE + 8}
              y={row * CELL_SIZE + 8}
              width={CELL_SIZE - 16}
              height={CELL_SIZE - 16}
            />
          );
        }
        return (
          <circle
            key={`debris-${key}`}
            cx={col * CELL_SIZE + CELL_SIZE / 2}
            cy={row * CELL_SIZE + CELL_SIZE / 2}
            r={10}
            fill={item?.previewColor ?? '#9f9482'}
          />
        );
      })}
  </>
);

export const TILE_INSPECT_OPTIONS = TERRAIN_ITEMS;
