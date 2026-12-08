import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AutotileSetDef, AUTOTILE_SLOT_ORDER } from '../../game/atlas';
import {
  AUTOTILE_MASK_FULL,
  computeAutotileMask,
  getAutotileTileDataUrl,
  resolveAutotileSet,
} from '../../game/autotile';
import {
  CELL_SIZE,
  CustomTileLayerDef,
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
  selectedTileLayerId?: string;
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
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
    const mc = WORLD_TILES_X - 1 - col;
    const mr = WORLD_TILES_Y - 1 - row;
    applyAt(mc, mr);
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
  selectedTileLayerId?: string;
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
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
      snapshot.paintedTiles[startKey] ?? getDefaultTileKindFromMap(baseMap, startCol, startRow);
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
      const currentKind = next.paintedTiles[k] ?? getDefaultTileKindFromMap(baseMap, c, r);
      if (currentKind !== targetKind) continue;

      layerSet.add(k);
      if (mirrorSymmetry) {
        layerSet.add(`${WORLD_TILES_X - 1 - c},${WORLD_TILES_Y - 1 - r}`);
      }
      filledCount++;
      if (c > 0) queue.push([c - 1, r]);
      if (c < WORLD_TILES_X - 1) queue.push([c + 1, r]);
      if (r > 0) queue.push([c, r - 1]);
      if (r < WORLD_TILES_Y - 1) queue.push([c, r + 1]);
    }
    next.customLayerTiles[selectedTileLayerId] = Array.from(layerSet);
    return { next, filledCount };
  }

  const targetKind =
    snapshot.paintedTiles[startKey] ?? getDefaultTileKindFromMap(baseMap, startCol, startRow);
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

    const currentKind = next.paintedTiles[k] ?? getDefaultTileKindFromMap(baseMap, c, r);
    if (currentKind !== targetKind) continue;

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
  selectedTileLayerId?: string;
  baseDebrisByTile: Map<string, string>;
  mirrorSymmetry: boolean;
  clear: boolean;
}): { next: EditorSnapshot; tileId: string } {
  const {
    snapshot,
    selectedTileArea,
    selectedLayerKey,
    selectedTileLayerId,
    baseDebrisByTile,
    mirrorSymmetry,
    clear,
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
          applyCustomAt(WORLD_TILES_X - 1 - col, WORLD_TILES_Y - 1 - row);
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
        applyAt(WORLD_TILES_X - 1 - col, WORLD_TILES_Y - 1 - row);
      }
    }
  }
  return { next, tileId };
}

interface TilesLayersBoxProps {
  selectedTileLayerId: string;
  grassVisible: boolean;
  laneVisible: boolean;
  grassPatternLabel: string;
  laneTileCount: number;
  lanePatternLabel: string;
  customTileLayers: CustomTileLayerDef[];
  customLayerTiles: Record<string, string[]>;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectTileLayer: (layerId: string) => void;
  onToggleTileLayerVisibility: (layerId: string) => void;
  onCreateTileLayer: (name: string) => void;
  onDeleteCustomTileLayer: (layerId: string) => void;
}

export const TilesLayersBox: React.FC<TilesLayersBoxProps> = ({
  selectedTileLayerId,
  grassVisible,
  laneVisible,
  grassPatternLabel,
  laneTileCount,
  lanePatternLabel,
  customTileLayers,
  customLayerTiles,
  eyeIconUrl,
  layersIconUrl,
  onSelectTileLayer,
  onToggleTileLayerVisibility,
  onCreateTileLayer,
  onDeleteCustomTileLayer,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newName.trim() || `Tile Layer ${customTileLayers.length + 1}`;
    onCreateTileLayer(label);
    setNewName('');
    setCreating(false);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
          <span>LAYERS</span>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          title="Add a new tile layer"
          className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
            creating ? 'rpg-btn-active' : ''
          }`}
        >
          <Plus size={10} />
          <span>New</span>
        </button>
      </div>

      {creating && (
        <form onSubmit={handleSubmit} className="rpg-well p-1.5 flex items-center gap-1">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`Tile Layer ${customTileLayers.length + 1}`}
            aria-label="New tile layer name"
            className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <button type="submit" className="rpg-btn-gold px-2 py-1 text-[8px] text-[#fff5db] shrink-0">
            Add
          </button>
        </form>
      )}

      <div className="flex flex-col gap-1">
        <div
          className={`flex items-center gap-1 ${
            selectedTileLayerId === 'grass' ? 'ring-1 ring-[#e6b85f]' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectTileLayer('grass')}
            aria-pressed={selectedTileLayerId === 'grass'}
            className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
              grassVisible ? '' : 'opacity-55'
            } ${selectedTileLayerId === 'grass' ? 'rpg-btn-active' : ''}`}
          >
            <span className="truncate">Grass</span>
            <span className="font-rpg-num text-[9px] text-[#c7baaa] shrink-0">
              {grassPatternLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onToggleTileLayerVisibility('grass')}
            aria-label={`${grassVisible ? 'Hide' : 'Show'} Grass layer`}
            aria-pressed={grassVisible}
            className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
          >
            {eyeIconUrl && (
              <img
                src={eyeIconUrl}
                alt=""
                className={`pixel-img w-3.5 h-3.5 ${grassVisible ? '' : 'grayscale opacity-50'}`}
              />
            )}
          </button>
        </div>

        <div
          className={`flex items-center gap-1 ${
            selectedTileLayerId === 'lane' ? 'ring-1 ring-[#e6b85f]' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectTileLayer('lane')}
            aria-pressed={selectedTileLayerId === 'lane'}
            className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
              laneVisible ? '' : 'opacity-55'
            } ${selectedTileLayerId === 'lane' ? 'rpg-btn-active' : ''}`}
          >
            <span className="truncate">Lane</span>
            <span className="font-rpg-num text-[9px] text-[#c7baaa] shrink-0">
              {laneTileCount} · {lanePatternLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onToggleTileLayerVisibility('lane')}
            aria-label={`${laneVisible ? 'Hide' : 'Show'} Lane layer`}
            aria-pressed={laneVisible}
            className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
          >
            {eyeIconUrl && (
              <img
                src={eyeIconUrl}
                alt=""
                className={`pixel-img w-3.5 h-3.5 ${laneVisible ? '' : 'grayscale opacity-50'}`}
              />
            )}
          </button>
        </div>

        {customTileLayers.map((layer) => {
          const visible = layer.visible !== false;
          const active = selectedTileLayerId === layer.id;
          const tileCount = (customLayerTiles[layer.id] ?? layer.tiles).length;
          return (
            <div
              key={layer.id}
              className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
            >
              <button
                type="button"
                onClick={() => onSelectTileLayer(layer.id)}
                aria-pressed={active}
                className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-1.5 ${
                  visible ? '' : 'opacity-55'
                } ${active ? 'rpg-btn-active' : ''}`}
              >
                <span className="truncate">{layer.name}</span>
                <span className="font-rpg-num text-[8px] text-[#c7baaa] shrink-0">
                  {tileCount} · {layer.pattern === 'autotile' ? '3×3' : layer.procedural ? layer.pattern : 'fixed'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onToggleTileLayerVisibility(layer.id)}
                aria-label={`${visible ? 'Hide' : 'Show'} ${layer.name} layer`}
                aria-pressed={visible}
                className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
              >
                {eyeIconUrl && (
                  <img
                    src={eyeIconUrl}
                    alt=""
                    className={`pixel-img w-3.5 h-3.5 ${visible ? '' : 'grayscale opacity-50'}`}
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => onDeleteCustomTileLayer(layer.id)}
                aria-label={`Delete ${layer.name} layer`}
                title={`Delete ${layer.name}`}
                className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface TilesLayerOptionsProps {
  activeTileLayerId: string;
  activeLayerName: string;
  isCustomLayer: boolean;
  activeTerrainSettings: MapTerrainTileLayerSettings;
  autotileSets: AutotileSetDef[];
  onRenameCustomLayer?: (name: string) => void;
  onUpdateTerrainSettings: (
    layerId: string,
    updater: (current: MapTerrainTileLayerSettings) => MapTerrainTileLayerSettings
  ) => void;
}

export const TilesLayerOptions: React.FC<TilesLayerOptionsProps> = ({
  activeTileLayerId,
  activeLayerName,
  isCustomLayer,
  activeTerrainSettings,
  autotileSets,
  onRenameCustomLayer,
  onUpdateTerrainSettings,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    {isCustomLayer && onRenameCustomLayer && (
      <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1.5">
        <span className="shrink-0">Layer name</span>
        <input
          type="text"
          value={activeLayerName}
          onChange={(e) => onRenameCustomLayer(e.target.value)}
          aria-label="Tile layer name"
          className="rpg-well min-w-0 flex-1 px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
        />
      </label>
    )}
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={activeTerrainSettings.procedural}
        onChange={(event) =>
          onUpdateTerrainSettings(activeTileLayerId, (current) => ({
            ...current,
            procedural: event.target.checked,
          }))
        }
        className="rpg-checkbox"
      />
      Procedural {activeLayerName.toLowerCase()} tiles
    </label>
    <div className="grid grid-cols-3 gap-1">
      {([
        ['random', 'Random'],
        ['chess', 'Chess'],
        ['autotile', '3×3 Auto'],
      ] as const).map(([pattern, label]) => (
        <button
          key={pattern}
          type="button"
          disabled={!activeTerrainSettings.procedural && pattern !== 'autotile'}
          onClick={() =>
            onUpdateTerrainSettings(activeTileLayerId, (current) => ({
              ...current,
              procedural: pattern === 'autotile' ? true : current.procedural,
              pattern,
              autotileSetId:
                current.autotileSetId ??
                (activeTileLayerId === 'lane' ? 'stone_auto' : 'grass_auto'),
            }))
          }
          aria-pressed={activeTerrainSettings.pattern === pattern}
          className={`rpg-btn px-1 py-0.5 text-[8px] disabled:opacity-45 ${
            activeTerrainSettings.pattern === pattern ? 'rpg-btn-active' : ''
          }`}
        >
          {label}
        </button>
      ))}
    </div>
    {activeTerrainSettings.pattern === 'autotile' && autotileSets.length > 0 && (
      <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1.5 border-t border-[#3b2d22] pt-1">
        <span className="shrink-0">3×3 Set</span>
        <select
          value={
            activeTerrainSettings.autotileSetId ??
            (activeTileLayerId === 'lane' ? 'stone_auto' : 'grass_auto')
          }
          onChange={(e) =>
            onUpdateTerrainSettings(activeTileLayerId, (current) => ({
              ...current,
              autotileSetId: e.target.value,
            }))
          }
          className="rpg-well min-w-0 flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
        >
          {autotileSets.map((set) => (
            <option key={set.id} value={set.id}>
              {set.name}
            </option>
          ))}
        </select>
      </label>
    )}
  </div>
);

interface TilesPalettePanelProps {
  activeTileLayerId: string;
  activeLayerName: string;
  enabledSprites: string[];
  grassTerrainItems: PaletteItem[];
  stoneTerrainItems: PaletteItem[];
  extraTerrainItems?: PaletteItem[];
  tileSpriteUrls: Record<string, string>;
  onToggleLayerSprite: (layerId: string, spriteId: string) => void;
}

export const TilesPalettePanel: React.FC<TilesPalettePanelProps> = ({
  activeTileLayerId,
  activeLayerName,
  enabledSprites,
  grassTerrainItems,
  stoneTerrainItems,
  extraTerrainItems = [],
  tileSpriteUrls,
  onToggleLayerSprite,
}) => {
  const renderTerrainVariant = (item: PaletteItem) => {
    const checked = enabledSprites.includes(item.id);
    return (
      <label
        key={`${activeTileLayerId}-${item.id}`}
        className={`rpg-btn p-1 flex flex-col items-center gap-1 text-center cursor-pointer ${
          checked ? 'rpg-btn-active' : ''
        }`}
        title={`${item.label} ${checked ? 'included in' : 'excluded from'} ${activeLayerName}`}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onToggleLayerSprite(activeTileLayerId, item.id)}
          aria-label={`${item.label} ${activeLayerName} tile`}
          className="rpg-checkbox"
        />
        <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden">
          {tileSpriteUrls[item.spriteKey] || tileSpriteUrls[item.id] ? (
            <img
              src={tileSpriteUrls[item.id] ?? tileSpriteUrls[item.spriteKey]}
              alt=""
              className="pixel-img max-w-[26px] max-h-[26px] object-contain"
            />
          ) : null}
        </span>
        <span className="text-[8px] leading-tight line-clamp-2 w-full">{item.label}</span>
      </label>
    );
  };

  return (
    <div className="grid grid-cols-3 gap-1 max-h-60 overflow-y-auto pr-0.5">
      {grassTerrainItems.map(renderTerrainVariant)}
      {stoneTerrainItems.map(renderTerrainVariant)}
      {extraTerrainItems.map(renderTerrainVariant)}
    </div>
  );
};

interface TilesSvgLayerProps {
  baseMap: MapData;
  autotileSets: AutotileSetDef[];
  customSprites: Record<string, string>;
  layersVisible: Record<LayerKey, boolean>;
  debrisVisible: boolean;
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
  baseMap,
  autotileSets,
  customSprites,
  layersVisible,
  debrisVisible,
  tileSpriteUrls,
  grassPreviewId,
  stonePreviewId,
  layerSettings,
  baseStoneCells,
  snapshot,
  paintedTileEntries,
  paintedDebrisEntries,
}) => {
  const [customImages, setCustomImages] = useState<Map<string, HTMLImageElement>>(
    () => new Map()
  );

  const customTileLayers = useMemo(
    () => layerSettings.tiles.customLayers ?? [],
    [layerSettings.tiles.customLayers]
  );

  const grassAuto = layerSettings.tiles.grass.pattern === 'autotile';
  const laneAuto = layerSettings.tiles.lane.pattern === 'autotile';
  const anyCustomAuto = customTileLayers.some(
    (layer) => layer.visible !== false && layer.pattern === 'autotile'
  );
  const grassAutoSet = useMemo(
    () =>
      grassAuto
        ? resolveAutotileSet(layerSettings.tiles.grass.autotileSetId, autotileSets, 'grass_auto')
        : undefined,
    [grassAuto, layerSettings.tiles.grass.autotileSetId, autotileSets]
  );
  const stoneAutoSet = useMemo(
    () =>
      laneAuto
        ? resolveAutotileSet(layerSettings.tiles.lane.autotileSetId, autotileSets, 'stone_auto')
        : undefined,
    [laneAuto, layerSettings.tiles.lane.autotileSetId, autotileSets]
  );

  useEffect(() => {
    if (!grassAuto && !laneAuto && !anyCustomAuto) return;
    const entries = Object.entries(customSprites);
    if (entries.length === 0) {
      setCustomImages(new Map());
      return;
    }
    let cancelled = false;
    const map = new Map<string, HTMLImageElement>();
    Promise.all(
      entries.map(
        ([k, url]) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              map.set(k, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
          })
      )
    ).then(() => {
      if (!cancelled) setCustomImages(map);
    });
    return () => {
      cancelled = true;
    };
  }, [grassAuto, laneAuto, anyCustomAuto, customSprites]);

  const customToken = useMemo(() => {
    if (!grassAutoSet && !stoneAutoSet && !anyCustomAuto) return '';
    const customLayerSetKeys = customTileLayers
      .filter((layer) => layer.visible !== false && layer.pattern === 'autotile')
      .flatMap((layer) => {
        const set = resolveAutotileSet(layer.autotileSetId, autotileSets, 'grass_auto');
        return set ? AUTOTILE_SLOT_ORDER.map((s) => set.slots[s]) : [];
      });
    const keys = [
      ...(grassAutoSet ? AUTOTILE_SLOT_ORDER.map((s) => grassAutoSet.slots[s]) : []),
      ...(stoneAutoSet ? AUTOTILE_SLOT_ORDER.map((s) => stoneAutoSet.slots[s]) : []),
      ...customLayerSetKeys,
    ];
    return keys
      .map((k) => {
        const url = customSprites[k];
        return url ? `${k}:${url.length}:${url.slice(-10)}` : k;
      })
      .join('|');
  }, [grassAutoSet, stoneAutoSet, anyCustomAuto, customTileLayers, autotileSets, customSprites]);

  const terrainCharAt = useMemo(() => {
    const painted = snapshot.paintedTiles;
    const terrainRows = baseMap.terrain;
    return (col: number, row: number): 'g' | 'l' => {
      if (col < 0 || row < 0 || col >= WORLD_TILES_X || row >= WORLD_TILES_Y) return 'g';
      const override = painted[`${col},${row}`];
      if (override) return override.startsWith('stone') ? 'l' : 'g';
      return terrainRows[row]?.[col] === 'l' ? 'l' : 'g';
    };
  }, [baseMap.terrain, snapshot.paintedTiles]);

  const grassEdgeTiles = useMemo(() => {
    if (!layersVisible.terrain || !grassAutoSet) return [];
    const list: Array<{ col: number; row: number; url: string }> = [];
    const isGrass = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= WORLD_TILES_X || r >= WORLD_TILES_Y) return true;
      return terrainCharAt(c, r) === 'g';
    };
    for (let r = 0; r < WORLD_TILES_Y; r++) {
      for (let c = 0; c < WORLD_TILES_X; c++) {
        if (terrainCharAt(c, r) !== 'g') continue;
        const mask = computeAutotileMask(isGrass, c, r);
        if (mask === AUTOTILE_MASK_FULL) continue;
        const url = getAutotileTileDataUrl(grassAutoSet, mask, customImages, customToken);
        if (url) list.push({ col: c, row: r, url });
      }
    }
    return list;
  }, [layersVisible.terrain, grassAutoSet, terrainCharAt, customImages, customToken]);

  const laneAutotiles = useMemo(() => {
    if (!layersVisible.terrainLane || !stoneAutoSet) return [];
    const list: Array<{ col: number; row: number; url: string }> = [];
    const isLane = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= WORLD_TILES_X || r >= WORLD_TILES_Y) return false;
      return terrainCharAt(c, r) === 'l';
    };
    for (let r = 0; r < WORLD_TILES_Y; r++) {
      for (let c = 0; c < WORLD_TILES_X; c++) {
        if (terrainCharAt(c, r) !== 'l') continue;
        const mask = computeAutotileMask(isLane, c, r);
        const url = getAutotileTileDataUrl(stoneAutoSet, mask, customImages, customToken);
        if (url) list.push({ col: c, row: r, url });
      }
    }
    return list;
  }, [layersVisible.terrainLane, stoneAutoSet, terrainCharAt, customImages, customToken]);

  const renderedCustomLayers = useMemo(() => {
    return customTileLayers
      .filter((layer) => layer.visible !== false)
      .map((layer) => {
        const tiles = snapshot.customLayerTiles[layer.id] ?? layer.tiles;
        const tileSet = new Set(tiles);
        const autoSet =
          layer.pattern === 'autotile'
            ? resolveAutotileSet(layer.autotileSetId, autotileSets, 'grass_auto')
            : undefined;
        const items: Array<{ col: number; row: number; url?: string; key: string }> = [];
        for (const key of tiles) {
          const [colStr, rowStr] = key.split(',');
          const col = Number(colStr);
          const row = Number(rowStr);
          if (!Number.isInteger(col) || !Number.isInteger(row)) continue;
          let url: string | undefined;
          if (autoSet) {
            const mask = computeAutotileMask((nc, nr) => tileSet.has(`${nc},${nr}`), col, row);
            url = getAutotileTileDataUrl(autoSet, mask, customImages, customToken) ?? undefined;
          } else if (layer.sprites.length > 0) {
            const variantIndex = layer.procedural
              ? layer.pattern === 'chess'
                ? (col + row) % layer.sprites.length
                : Math.floor(terrainHash(col, row) * layer.sprites.length)
              : 0;
            const spriteId = layer.sprites[variantIndex];
            url = tileSpriteUrls[spriteId];
          }
          items.push({ col, row, url, key });
        }
        return { id: layer.id, items };
      });
  }, [
    customTileLayers,
    snapshot.customLayerTiles,
    autotileSets,
    customImages,
    customToken,
    tileSpriteUrls,
  ]);

  const grassBaseFill = useMemo(() => {
    if (!layersVisible.terrain) return '#1b2019';
    if (grassAutoSet) {
      const centerKey = grassAutoSet.slots.c;
      if (tileSpriteUrls[centerKey]) {
        return 'url(#editor-pattern-grass-auto-c)';
      }
    }
    if (tileSpriteUrls[grassPreviewId] && layerSettings.tiles.grass.sprites.includes(grassPreviewId)) {
      return 'url(#editor-pattern-grass0)';
    }
    return '#4a6e25';
  }, [layersVisible.terrain, grassAutoSet, tileSpriteUrls, grassPreviewId, layerSettings.tiles.grass.sprites]);

  return (
    <>
      <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill={grassBaseFill} />

      {grassEdgeTiles.map(({ col, row, url }) => (
        <image
          key={`gauto-${col}-${row}`}
          href={url}
          x={col * CELL_SIZE}
          y={row * CELL_SIZE}
          width={CELL_SIZE}
          height={CELL_SIZE}
          preserveAspectRatio="none"
        />
      ))}

      {layersVisible.terrainLane &&
        (stoneAutoSet ? (
          laneAutotiles.map(({ col, row, url }) => (
            <image
              key={`lauto-${col}-${row}`}
              href={url}
              x={col * CELL_SIZE}
              y={row * CELL_SIZE}
              width={CELL_SIZE}
              height={CELL_SIZE}
              preserveAspectRatio="none"
            />
          ))
        ) : (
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
          })
        ))}

      {paintedTileEntries.map(([key, itemId]) => {
        const [colStr, rowStr] = key.split(',');
        const col = Number(colStr);
        const row = Number(rowStr);
        const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
        const laneTile = itemId.startsWith('stone');
        if (laneTile && stoneAutoSet) return null;
        if (!laneTile && grassAutoSet) return null;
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

      {renderedCustomLayers.map((layer) => (
        <g key={`custom-tile-layer-${layer.id}`}>
          {layer.items.map(({ col, row, url, key }) =>
            url ? (
              <image
                key={`${layer.id}-${key}`}
                href={url}
                x={col * CELL_SIZE}
                y={row * CELL_SIZE}
                width={CELL_SIZE}
                height={CELL_SIZE}
                preserveAspectRatio="none"
              />
            ) : (
              <rect
                key={`${layer.id}-${key}`}
                x={col * CELL_SIZE}
                y={row * CELL_SIZE}
                width={CELL_SIZE}
                height={CELL_SIZE}
                fill="#4a6e25"
              />
            )
          )}
        </g>
      ))}

      {debrisVisible &&
        paintedDebrisEntries.map(([key, itemId]) => {
          const [colStr, rowStr] = key.split(',');
          const col = Number(colStr);
          const row = Number(rowStr);
          const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
          const spriteUrl = tileSpriteUrls[itemId];
          if (spriteUrl) {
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
};

export const TILE_INSPECT_OPTIONS = TERRAIN_ITEMS;
