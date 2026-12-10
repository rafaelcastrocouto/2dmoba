import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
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
  decodeCustomLayerTiles,
  MapData,
  MapEditorLayerSettings,
  MapMirrorAxis,
  MapPattern,
  MapTerrainTileLayerSettings,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../game/constants';
import {
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  EditorMode,
  EditorSnapshot,
  LayerKey,
  mirrorGridCell,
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
  const tileId = snapshot.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, col, row);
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

interface TilesLayersBoxProps {
  selectedTileLayerId: string;
  grassLabel: string;
  laneLabel: string;
  grassVisible: boolean;
  laneVisible: boolean;
  laneDeleted?: boolean;
  grassBlocks: boolean;
  laneBlocks: boolean;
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
  onRenameTileLayer: (layerId: string, name: string) => void;
  onDeleteCustomTileLayer: (layerId: string) => void;
}

export const TilesLayersBox: React.FC<TilesLayersBoxProps> = ({
  selectedTileLayerId,
  grassLabel,
  laneLabel,
  grassVisible,
  laneVisible,
  laneDeleted = false,
  grassBlocks,
  laneBlocks,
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
  onRenameTileLayer,
  onDeleteCustomTileLayer,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newName.trim() || `Tile Layer ${customTileLayers.length + 1}`;
    onCreateTileLayer(label);
    setNewName('');
    setCreating(false);
  };

  const commitRename = (layerId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameTileLayer(layerId, trimmed);
    }
    setEditingId(null);
  };

  const renderLayerRow = (params: {
    id: string;
    label: string;
    meta: string;
    visible: boolean;
    blocks: boolean;
    deletable?: boolean;
  }) => {
    const { id, label, meta, visible, blocks, deletable } = params;
    const active = selectedTileLayerId === id;
    const isEditing = editingId === id;

    return (
      <div
        key={id}
        className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
      >
        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitRename(id, label);
            }}
            className="flex-1 min-w-0 flex items-center gap-1"
          >
            <input
              type="text"
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onBlur={() => commitRename(id, label)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setEditingId(null);
                }
              }}
              autoFocus
              aria-label={`Rename ${label} layer`}
              className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
            />
            <button
              type="submit"
              aria-label="Confirm layer name"
              className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
            >
              <Check size={10} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => onSelectTileLayer(id)}
            onDoubleClick={() => {
              setEditingId(id);
              setEditDraft(label);
            }}
            aria-pressed={active}
            title="Click to select, double-click to rename"
            className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-1.5 ${
              visible ? '' : 'opacity-55'
            } ${active ? 'rpg-btn-active' : ''}`}
          >
            <span className="truncate flex items-center gap-1">
              {blocks && (
                <ShieldAlert
                  size={10}
                  className="text-[#f87171] shrink-0"
                  aria-label="Blocks pathfinding"
                />
              )}
              <span className="truncate">{label}</span>
            </span>
            <span className="font-rpg-num text-[8px] text-[#c7baaa] shrink-0">{meta}</span>
          </button>
        )}
        {!isEditing && (
          <button
            type="button"
            onClick={() => {
              setEditingId(id);
              setEditDraft(label);
            }}
            aria-label={`Rename ${label} layer`}
            title={`Rename ${label}`}
            className="rpg-btn w-6 h-7 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
          >
            <Pencil size={10} />
          </button>
        )}
        <button
          type="button"
          onClick={() => onToggleTileLayerVisibility(id)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label} layer`}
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
        {deletable && (
          <button
            type="button"
            onClick={() => onDeleteCustomTileLayer(id)}
            aria-label={`Delete ${label} layer`}
            title={`Delete ${label}`}
            className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
          >
            <Trash2 size={11} />
          </button>
        )}
      </div>
    );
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
        {[...customTileLayers].reverse().map((layer) =>
          renderLayerRow({
            id: layer.id,
            label: layer.name,
            meta: `${(customLayerTiles[layer.id] ?? decodeCustomLayerTiles(layer.tiles)).length} · ${
              layer.pattern === 'autotile' ? '3×3' : layer.procedural ? layer.pattern : 'fixed'
            }`,
            visible: layer.visible !== false,
            blocks: Boolean(layer.blocksPathfinding),
            deletable: true,
          })
        )}
        {!laneDeleted &&
          renderLayerRow({
            id: 'lane',
            label: laneLabel,
            meta: `${laneTileCount} · ${lanePatternLabel}`,
            visible: laneVisible,
            blocks: laneBlocks,
            deletable: true,
          })}
        {renderLayerRow({
          id: 'grass',
          label: grassLabel,
          meta: grassPatternLabel,
          visible: grassVisible,
          blocks: grassBlocks,
        })}
      </div>
    </section>
  );
};

interface TilesLayerOptionsProps {
  activeTileLayerId: string;
  activeLayerName: string;
  activeTerrainSettings: MapTerrainTileLayerSettings;
  autotileSets: AutotileSetDef[];
  onRenameLayer: (layerId: string, name: string) => void;
  onUpdateTerrainSettings: (
    layerId: string,
    updater: (current: MapTerrainTileLayerSettings) => MapTerrainTileLayerSettings
  ) => void;
}

export const TilesLayerOptions: React.FC<TilesLayerOptionsProps> = ({
  activeTileLayerId,
  activeLayerName,
  activeTerrainSettings,
  autotileSets,
  onRenameLayer,
  onUpdateTerrainSettings,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1.5">
      <span className="shrink-0">Layer name</span>
      <input
        type="text"
        value={activeLayerName}
        onChange={(e) => onRenameLayer(activeTileLayerId, e.target.value)}
        aria-label="Tile layer name"
        className="rpg-well min-w-0 flex-1 px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
      />
    </label>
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
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={Boolean(activeTerrainSettings.blocksPathfinding)}
        onChange={(event) =>
          onUpdateTerrainSettings(activeTileLayerId, (current) => ({
            ...current,
            blocksPathfinding: event.target.checked,
          }))
        }
        className="rpg-checkbox"
      />
      Block movement &amp; pathfinding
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
  activePattern: MapPattern;
  activeAutotileSetId?: string;
  enabledSprites: string[];
  tileItems: PaletteItem[];
  autotileSets: AutotileSetDef[];
  autotileSpriteKeys: Array<{ key: string; label: string }>;
  tileSpriteUrls: Record<string, string>;
  onAddLayerSprite: (layerId: string, spriteId: string) => void;
  onRemoveLayerSprite: (layerId: string, spriteId: string) => void;
  onSelectAutotileSet: (layerId: string, setId: string) => void;
}

export const TilesPalettePanel: React.FC<TilesPalettePanelProps> = ({
  activeTileLayerId,
  activeLayerName,
  activePattern,
  activeAutotileSetId,
  enabledSprites,
  tileItems,
  autotileSets,
  autotileSpriteKeys,
  tileSpriteUrls,
  onAddLayerSprite,
  onRemoveLayerSprite,
  onSelectAutotileSet,
}) => {
  const [addingSprite, setAddingSprite] = useState(false);

  const labelFor = (id: string) =>
    tileItems.find((i) => i.id === id)?.label ?? id;

  const availableToAdd = tileItems.filter((item) => !enabledSprites.includes(item.id));
  const showAutoTiles = activePattern === 'autotile';

  return (
    <div className="flex flex-col gap-2">
      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[8px] uppercase tracking-wider text-[#b7d68b] truncate">
            {activeLayerName} Sprites ({enabledSprites.length})
          </span>
          <button
            type="button"
            onClick={() => setAddingSprite((v) => !v)}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
              addingSprite ? 'rpg-btn-active' : ''
            }`}
            title="Add tile sprites to this layer"
          >
            <Plus size={10} />
            <span>Add</span>
          </button>
        </div>

        {enabledSprites.length === 0 ? (
          <div className="text-[8px] text-[#c7baaa] py-1 text-center">
            No sprites in {activeLayerName}. Click Add to assign tile sprites.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1 max-h-40 overflow-y-auto pr-0.5">
            {enabledSprites.map((spriteId) => {
              const url = tileSpriteUrls[spriteId];
              return (
                <div
                  key={`active-${activeTileLayerId}-${spriteId}`}
                  className="rpg-btn rpg-btn-active p-1 flex flex-col items-center gap-1 text-center relative"
                >
                  <button
                    type="button"
                    onClick={() => onRemoveLayerSprite(activeTileLayerId, spriteId)}
                    aria-label={`Remove ${labelFor(spriteId)} from ${activeLayerName}`}
                    title={`Remove ${labelFor(spriteId)}`}
                    className="absolute top-0.5 right-0.5 rpg-btn w-4 h-4 p-0 flex items-center justify-center text-[#fca5a5]"
                  >
                    <Minus size={9} />
                  </button>
                  <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden mt-1">
                    {url && (
                      <img
                        src={url}
                        alt=""
                        className="pixel-img max-w-[26px] max-h-[26px] object-contain"
                      />
                    )}
                  </span>
                  <span className="text-[8px] leading-tight line-clamp-2 w-full">
                    {labelFor(spriteId)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {addingSprite && (
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1">
            <div className="text-[8px] text-[#ffe9b3]">Add Tile Sprite (category: tiles)</div>
            {availableToAdd.length === 0 ? (
              <div className="text-[8px] text-[#c7baaa]">All tile sprites are already added.</div>
            ) : (
              <div className="grid grid-cols-3 gap-1 max-h-36 overflow-y-auto pr-0.5">
                {availableToAdd.map((item) => (
                  <button
                    key={`add-${activeTileLayerId}-${item.id}`}
                    type="button"
                    onClick={() => onAddLayerSprite(activeTileLayerId, item.id)}
                    title={`Add ${item.label} to ${activeLayerName}`}
                    className="rpg-btn p-1 flex flex-col items-center gap-1 text-center"
                  >
                    <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden">
                      {(tileSpriteUrls[item.id] ?? tileSpriteUrls[item.spriteKey]) && (
                        <img
                          src={tileSpriteUrls[item.id] ?? tileSpriteUrls[item.spriteKey]}
                          alt=""
                          className="pixel-img max-w-[26px] max-h-[26px] object-contain"
                        />
                      )}
                    </span>
                    <span className="text-[8px] leading-tight line-clamp-2 w-full">
                      + {item.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showAutoTiles && (
        <div className="rpg-well p-1.5 flex flex-col gap-1.5">
          <div className="text-[8px] uppercase tracking-wider text-[#6ee7b7]">
            Auto-Tiles (3×3 Auto)
          </div>
          {autotileSets.length > 0 && (
            <div className="flex flex-col gap-1">
              {autotileSets.map((set) => {
                const isSelected = activeAutotileSetId === set.id;
                const centerUrl = tileSpriteUrls[set.slots.c];
                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => onSelectAutotileSet(activeTileLayerId, set.id)}
                    aria-pressed={isSelected}
                    className={`rpg-btn px-1.5 py-1 text-[8px] flex items-center gap-2 ${
                      isSelected ? 'rpg-btn-active' : ''
                    }`}
                  >
                    <span className="rpg-well w-6 h-6 flex items-center justify-center shrink-0 overflow-hidden">
                      {centerUrl && (
                        <img src={centerUrl} alt="" className="pixel-img w-5 h-5 object-contain" />
                      )}
                    </span>
                    <span className="truncate flex-1 text-left">{set.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          {autotileSpriteKeys.length > 0 && (
            <div className="grid grid-cols-3 gap-1 max-h-32 overflow-y-auto pr-0.5 border-t border-[#3b2d22] pt-1">
              {autotileSpriteKeys.map((entry) => {
                const url = tileSpriteUrls[entry.key];
                const included = enabledSprites.includes(entry.key);
                return (
                  <button
                    key={`auto-${entry.key}`}
                    type="button"
                    onClick={() =>
                      included
                        ? onRemoveLayerSprite(activeTileLayerId, entry.key)
                        : onAddLayerSprite(activeTileLayerId, entry.key)
                    }
                    className={`rpg-btn p-1 flex flex-col items-center gap-0.5 text-center ${
                      included ? 'rpg-btn-active' : ''
                    }`}
                    title={entry.key}
                  >
                    <span className="rpg-well w-7 h-7 flex items-center justify-center overflow-hidden">
                      {url && (
                        <img
                          src={url}
                          alt=""
                          className="pixel-img max-w-[24px] max-h-[24px] object-contain"
                        />
                      )}
                    </span>
                    <span className="text-[7px] leading-tight line-clamp-1 w-full">
                      {entry.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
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

  const cellSize = baseMap.world?.cellSize || CELL_SIZE;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const worldWidth = worldTilesX * cellSize;
  const worldHeight = worldTilesY * cellSize;

  const customTileLayers = useMemo(
    () => layerSettings.tiles.customLayers ?? [],
    [layerSettings.tiles.customLayers]
  );

  const grassCfg = layerSettings.tiles.grass;
  const laneCfg = layerSettings.tiles.lane;
  const laneDeleted = Boolean(layerSettings.tiles.laneDeleted);
  const grassAuto = grassCfg.pattern === 'autotile';
  const laneAuto = !laneDeleted && laneCfg.pattern === 'autotile';
  const anyCustomAuto = customTileLayers.some(
    (layer) => layer.visible !== false && layer.pattern === 'autotile'
  );
  const grassAutoSet = useMemo(
    () =>
      grassAuto
        ? resolveAutotileSet(grassCfg.autotileSetId, autotileSets, 'grass_auto')
        : undefined,
    [grassAuto, grassCfg.autotileSetId, autotileSets]
  );
  const stoneAutoSet = useMemo(
    () =>
      laneAuto
        ? resolveAutotileSet(laneCfg.autotileSetId, autotileSets, 'stone_auto')
        : undefined,
    [laneAuto, laneCfg.autotileSetId, autotileSets]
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
      if (col < 0 || row < 0 || col >= worldTilesX || row >= worldTilesY) return 'g';
      const override = painted[`${col},${row}`];
      if (override) return override.startsWith('stone') && !laneDeleted ? 'l' : 'g';
      return !laneDeleted && terrainRows[row]?.[col] === 'l' ? 'l' : 'g';
    };
  }, [baseMap.terrain, snapshot.paintedTiles, worldTilesX, worldTilesY, laneDeleted]);

  const grassEdgeTiles = useMemo(() => {
    if (!layersVisible.terrain || !grassAutoSet) return [];
    const list: Array<{ col: number; row: number; url: string }> = [];
    const isGrass = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= worldTilesX || r >= worldTilesY) return true;
      return terrainCharAt(c, r) === 'g';
    };
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        if (terrainCharAt(c, r) !== 'g') continue;
        const mask = computeAutotileMask(isGrass, c, r);
        if (mask === AUTOTILE_MASK_FULL) continue;
        const url = getAutotileTileDataUrl(grassAutoSet, mask, customImages, customToken);
        if (url) list.push({ col: c, row: r, url });
      }
    }
    return list;
  }, [layersVisible.terrain, grassAutoSet, terrainCharAt, customImages, customToken, worldTilesX, worldTilesY]);

  const grassVariantOverlays = useMemo(() => {
    if (!layersVisible.terrain || grassAutoSet || !grassCfg.procedural || grassCfg.sprites.length <= 1) {
      return [];
    }
    const baseSprite = grassCfg.sprites[0];
    const items: Array<{ col: number; row: number; url: string }> = [];
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        if (terrainCharAt(c, r) !== 'g') continue;
        const spriteId = pickTerrainVariantSprite(
          grassCfg.sprites,
          grassCfg.procedural,
          grassCfg.pattern,
          c,
          r,
          grassPreviewId
        );
        if (spriteId === baseSprite) continue;
        const url = tileSpriteUrls[spriteId];
        if (url) items.push({ col: c, row: r, url });
      }
    }
    return items;
  }, [
    layersVisible.terrain,
    grassAutoSet,
    grassCfg.procedural,
    grassCfg.sprites,
    grassCfg.pattern,
    grassPreviewId,
    terrainCharAt,
    tileSpriteUrls,
    worldTilesX,
    worldTilesY,
  ]);

  const laneAutotiles = useMemo(() => {
    if (laneDeleted || !layersVisible.terrainLane || !stoneAutoSet) return [];
    const list: Array<{ col: number; row: number; url: string }> = [];
    const isLane = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= worldTilesX || r >= worldTilesY) return false;
      return terrainCharAt(c, r) === 'l';
    };
    for (let r = 0; r < worldTilesY; r++) {
      for (let c = 0; c < worldTilesX; c++) {
        if (terrainCharAt(c, r) !== 'l') continue;
        const mask = computeAutotileMask(isLane, c, r);
        const url = getAutotileTileDataUrl(stoneAutoSet, mask, customImages, customToken);
        if (url) list.push({ col: c, row: r, url });
      }
    }
    return list;
  }, [laneDeleted, layersVisible.terrainLane, stoneAutoSet, terrainCharAt, customImages, customToken, worldTilesX, worldTilesY]);

  const renderedCustomLayers = useMemo(() => {
    return customTileLayers
      .filter((layer) => layer.visible !== false)
      .map((layer) => {
        const tiles = snapshot.customLayerTiles[layer.id] ?? decodeCustomLayerTiles(layer.tiles);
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
            const spriteId = pickTerrainVariantSprite(
              layer.sprites,
              layer.procedural,
              layer.pattern,
              col,
              row,
              layer.sprites[0]
            );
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

  const primaryGrassSprite = grassCfg.sprites[0];
  const grassBaseFill = useMemo(() => {
    if (!layersVisible.terrain) return '#1b2019';
    if (grassAutoSet) {
      const centerKey = grassAutoSet.slots.c;
      if (tileSpriteUrls[centerKey]) {
        return 'url(#editor-pattern-grass-auto-c)';
      }
    }
    if (primaryGrassSprite && tileSpriteUrls[primaryGrassSprite]) {
      return `url(#editor-pattern-${primaryGrassSprite})`;
    }
    if (grassCfg.sprites.length > 0 && tileSpriteUrls[grassPreviewId]) {
      return `url(#editor-pattern-${grassPreviewId})`;
    }
    return '#4a6e25';
  }, [
    layersVisible.terrain,
    grassAutoSet,
    tileSpriteUrls,
    primaryGrassSprite,
    grassCfg.sprites.length,
    grassPreviewId,
  ]);

  return (
    <>
      <rect width={worldWidth} height={worldHeight} fill={grassBaseFill} />

      {grassVariantOverlays.map(({ col, row, url }) => (
        <image
          key={`gvar-${col}-${row}`}
          href={url}
          x={col * cellSize}
          y={row * cellSize}
          width={cellSize}
          height={cellSize}
          preserveAspectRatio="none"
        />
      ))}

      {grassEdgeTiles.map(({ col, row, url }) => (
        <image
          key={`gauto-${col}-${row}`}
          href={url}
          x={col * cellSize}
          y={row * cellSize}
          width={cellSize}
          height={cellSize}
          preserveAspectRatio="none"
        />
      ))}

      {!laneDeleted &&
        layersVisible.terrainLane &&
        (stoneAutoSet ? (
          laneAutotiles.map(({ col, row, url }) => (
            <image
              key={`lauto-${col}-${row}`}
              href={url}
              x={col * cellSize}
              y={row * cellSize}
              width={cellSize}
              height={cellSize}
              preserveAspectRatio="none"
            />
          ))
        ) : (
          baseStoneCells.map(({ col, row }) => {
            if (snapshot.paintedTiles[`${col},${row}`]) return null;
            const spriteId = pickTerrainVariantSprite(
              laneCfg.sprites,
              laneCfg.procedural,
              laneCfg.pattern,
              col,
              row,
              stonePreviewId
            );
            const url = laneCfg.sprites.length > 0 ? tileSpriteUrls[spriteId] : undefined;
            if (url) {
              return (
                <image
                  key={`base-l-${col}-${row}`}
                  href={url}
                  x={col * cellSize}
                  y={row * cellSize}
                  width={cellSize}
                  height={cellSize}
                  preserveAspectRatio="none"
                />
              );
            }
            return (
              <rect
                key={`base-l-${col}-${row}`}
                x={col * cellSize}
                y={row * cellSize}
                width={cellSize}
                height={cellSize}
                fill="#7a6a4d"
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
        if (laneTile && (laneDeleted || stoneAutoSet)) return null;
        if (!laneTile && grassAutoSet) return null;
        if (laneTile ? !layersVisible.terrainLane : !layersVisible.terrain) return null;
        const activeLayerCfg = laneTile ? laneCfg : grassCfg;
        const previewId = laneTile ? stonePreviewId : grassPreviewId;
        const variantId = pickTerrainVariantSprite(
          activeLayerCfg.sprites,
          activeLayerCfg.procedural,
          activeLayerCfg.pattern,
          col,
          row,
          previewId
        );
        const spriteUrl =
          activeLayerCfg.sprites.length > 0
            ? tileSpriteUrls[variantId] ?? tileSpriteUrls[itemId]
            : undefined;
        if (spriteUrl) {
          return (
            <image
              key={`tile-${key}`}
              href={spriteUrl}
              x={col * cellSize}
              y={row * cellSize}
              width={cellSize}
              height={cellSize}
              preserveAspectRatio="none"
            />
          );
        }
        return (
          <rect
            key={`tile-${key}`}
            x={col * cellSize}
            y={row * cellSize}
            width={cellSize}
            height={cellSize}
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
                x={col * cellSize}
                y={row * cellSize}
                width={cellSize}
                height={cellSize}
                preserveAspectRatio="none"
              />
            ) : (
              <rect
                key={`${layer.id}-${key}`}
                x={col * cellSize}
                y={row * cellSize}
                width={cellSize}
                height={cellSize}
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
                x={col * cellSize + 8}
                y={row * cellSize + 8}
                width={cellSize - 16}
                height={cellSize - 16}
              />
            );
          }
          return (
            <circle
              key={`debris-${key}`}
              cx={col * cellSize + cellSize / 2}
              cy={row * cellSize + cellSize / 2}
              r={10}
              fill={item?.previewColor ?? '#9f9482'}
            />
          );
        })}
    </>
  );
};
