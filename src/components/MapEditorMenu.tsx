import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CELL_SIZE,
  cloneMapData,
  DEFAULT_MAP_DATA,
  MapData,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../game/constants';
import { getSpriteDataUrl } from '../game/sprites';
import { FloorDebris, Obstacle } from '../game/types';

interface MapEditorMenuProps {
  onBack: () => void;
  onTestMap: (mapData: MapData) => void;
}

type EditorToolId = 'select' | 'brush' | 'fill' | 'eraser' | 'path' | 'spawn';
type AssetTab = 'terrain' | 'props';
type UnitTab = 'buildings' | 'neutrals' | 'heroes' | 'minions';
type PaletteKind = 'terrain' | 'debris' | 'prop' | 'building' | 'neutral' | 'hero' | 'minion';
type LayerKey = 'terrain' | 'lane' | 'obstacles' | 'structures' | 'camps';
type TerrainTilingMode = 'sprites' | 'procedural';

interface PaletteItem {
  id: string;
  label: string;
  spriteKey: string;
  group?: 'grass' | 'stone' | 'debris';
  paletteKind: PaletteKind;
  assetTab?: AssetTab;
  unitTab?: UnitTab;
  kindHint: string;
  defaultRadius: number;
  drawSize: number;
  previewColor: string;
  team?: 'blue' | 'red';
}

interface PlacedMapItem {
  id: string;
  itemId: string;
  label: string;
  kindHint: string;
  paletteKind: Exclude<PaletteKind, 'terrain' | 'debris'>;
  spriteKey: string;
  x: number;
  y: number;
  radius: number;
  drawSize: number;
  color: string;
  team?: 'blue' | 'red';
  blocksPathfinding: boolean;
}

interface SelectedMapEntity {
  id?: string;
  source?: 'placed' | 'obstacle' | 'camp' | 'structure' | 'tile' | 'palette';
  title: string;
  kind: string;
  behavior: string;
  x: number;
  y: number;
  radius: number;
  team?: string;
  blocksPathfinding?: boolean;
  spriteKey?: string;
}

interface EditorSnapshot {
  paintedTiles: Record<string, string>;
  paintedDebris: Record<string, string>;
  placedItems: PlacedMapItem[];
  removedObstacleIndices: number[];
  removedCampIds: string[];
}

const EDITOR_MAP_STORAGE_KEY = 'olympus_lane_editor_map_v1';

const TOOL_ITEMS: Array<{ id: EditorToolId; label: string; iconKey: string }> = [
  { id: 'select', label: 'Select / Inspect', iconKey: 'ui_icon_select' },
  { id: 'brush', label: 'Paint Terrain / Place Object', iconKey: 'ui_icon_brush' },
  { id: 'fill', label: 'Flood Fill Terrain', iconKey: 'ui_icon_fill' },
  { id: 'eraser', label: 'Erase Tile or Object', iconKey: 'ui_icon_eraser' },
  { id: 'path', label: 'Toggle Lane Path Overlay', iconKey: 'ui_icon_path' },
  { id: 'spawn', label: 'Place Spawn / Objective Marker', iconKey: 'ui_icon_flag' },
];

const TERRAIN_ITEMS: PaletteItem[] = [
  { id: 'grass0', label: 'Meadow', spriteKey: 'grass0', group: 'grass', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#567e2c' },
  { id: 'grass1', label: 'Clover', spriteKey: 'grass1', group: 'grass', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#4c7325' },
  { id: 'grass2', label: 'Wild', spriteKey: 'grass2', group: 'grass', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#618b33' },

  { id: 'stone0', label: 'Stone A', spriteKey: 'stone0', group: 'stone', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Stone Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#8d7d63' },
  { id: 'stone1', label: 'Stone B', spriteKey: 'stone1', group: 'stone', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Stone Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#78694c' },

  { id: 'debrisLeaves', label: 'Leaves', spriteKey: 'debrisLeaves', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#6f8e3b' },
  { id: 'debrisFlowers', label: 'Flowers', spriteKey: 'debrisFlowers', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#e6c86b' },
  { id: 'debrisStones', label: 'Pebbles', spriteKey: 'debrisStones', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#9f9482' },
  { id: 'debrisShards', label: 'Shards', spriteKey: 'debrisShards', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#a8906f' },
  { id: 'debrisCracks', label: 'Cracks', spriteKey: 'debrisCracks', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#615646' },
];

const PROP_ITEMS: PaletteItem[] = [
  { id: 'roTree', label: 'Oak Tree', spriteKey: 'roTree', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 24, drawSize: 72, previewColor: '#315d29' },
  { id: 'roCypress', label: 'Cypress', spriteKey: 'roCypress', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 22, drawSize: 76, previewColor: '#294c24' },
  { id: 'roPine', label: 'Alpine Pine', spriteKey: 'roPine', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 24, drawSize: 72, previewColor: '#254328' },
  { id: 'roBoulder', label: 'Boulder', spriteKey: 'roBoulder', paletteKind: 'prop', assetTab: 'props', kindHint: 'Rock Prop', defaultRadius: 22, drawSize: 56, previewColor: '#828791' },
  { id: 'roMossRock', label: 'Moss Rock', spriteKey: 'roMossRock', paletteKind: 'prop', assetTab: 'props', kindHint: 'Rock Prop', defaultRadius: 20, drawSize: 54, previewColor: '#6c8064' },
  { id: 'roRuin', label: 'Temple Ruin', spriteKey: 'roRuin', paletteKind: 'prop', assetTab: 'props', kindHint: 'Ruin Prop', defaultRadius: 26, drawSize: 66, previewColor: '#a69a87' },
  { id: 'roBrokenPillar', label: 'Pillar', spriteKey: 'roBrokenPillar', paletteKind: 'prop', assetTab: 'props', kindHint: 'Ruin Prop', defaultRadius: 22, drawSize: 54, previewColor: '#b7ab98' },
  { id: 'roStump', label: 'Stump', spriteKey: 'roStump', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 17, drawSize: 46, previewColor: '#7a5738' },
  { id: 'roBush', label: 'Bush', spriteKey: 'roBush', paletteKind: 'prop', assetTab: 'props', kindHint: 'Foliage Prop', defaultRadius: 17, drawSize: 48, previewColor: '#48742f' },
];

const UNIT_ITEMS: PaletteItem[] = [
  // Buildings
  { id: 'fountainblue', label: 'Blue Base', spriteKey: 'fountainblue', paletteKind: 'building', unitTab: 'buildings', team: 'blue', kindHint: 'Citadel Fountain', defaultRadius: 150, drawSize: 168, previewColor: '#4b88c9' },
  { id: 'fountainred', label: 'Red Base', spriteKey: 'fountainred', paletteKind: 'building', unitTab: 'buildings', team: 'red', kindHint: 'Citadel Fountain', defaultRadius: 150, drawSize: 168, previewColor: '#c94b4b' },
  { id: 'towerblue', label: 'Blue Tower', spriteKey: 'towerblue', paletteKind: 'building', unitTab: 'buildings', team: 'blue', kindHint: 'Lane Tower', defaultRadius: 32, drawSize: 120, previewColor: '#60a5fa' },
  { id: 'towerred', label: 'Red Tower', spriteKey: 'towerred', paletteKind: 'building', unitTab: 'buildings', team: 'red', kindHint: 'Lane Tower', defaultRadius: 32, drawSize: 120, previewColor: '#f87171' },
  { id: 'forgeblue', label: 'Blue Forge', spriteKey: 'forgeblue', paletteKind: 'building', unitTab: 'buildings', team: 'blue', kindHint: 'Item Forge', defaultRadius: 34, drawSize: 88, previewColor: '#93c5fd' },
  { id: 'forgered', label: 'Red Forge', spriteKey: 'forgered', paletteKind: 'building', unitTab: 'buildings', team: 'red', kindHint: 'Item Forge', defaultRadius: 34, drawSize: 88, previewColor: '#fca5a5' },
  { id: 'goldMine', label: 'Gold Mine', spriteKey: 'goldMine', paletteKind: 'building', unitTab: 'buildings', kindHint: 'Neutral Objective', defaultRadius: 36, drawSize: 102, previewColor: '#fbbf24' },
  { id: 'buildingWatchtower', label: 'Watchtower', spriteKey: 'buildingWatchtower', paletteKind: 'building', unitTab: 'buildings', kindHint: 'Landmark Building', defaultRadius: 28, drawSize: 96, previewColor: '#b8945e' },
  { id: 'buildingBastion', label: 'Bastion', spriteKey: 'buildingBastion', paletteKind: 'building', unitTab: 'buildings', kindHint: 'Landmark Building', defaultRadius: 34, drawSize: 96, previewColor: '#94a3b8' },
  { id: 'buildingMageTower', label: 'Mage Tower', spriteKey: 'buildingMageTower', paletteKind: 'building', unitTab: 'buildings', kindHint: 'Landmark Building', defaultRadius: 28, drawSize: 102, previewColor: '#a78bfa' },

  // Neutrals
  { id: 'creep_wolf', label: 'Forest Wolf', spriteKey: 'creep_wolf', paletteKind: 'neutral', unitTab: 'neutrals', kindHint: 'Neutral Camp', defaultRadius: 22, drawSize: 64, previewColor: '#a3b478' },
  { id: 'creep_snake', label: 'Grove Viper', spriteKey: 'creep_snake', paletteKind: 'neutral', unitTab: 'neutrals', kindHint: 'Neutral Camp', defaultRadius: 22, drawSize: 60, previewColor: '#84cc16' },
  { id: 'creep_lion', label: 'Nemean Lion', spriteKey: 'creep_lion', paletteKind: 'neutral', unitTab: 'neutrals', kindHint: 'Neutral Boss', defaultRadius: 32, drawSize: 86, previewColor: '#f59e0b' },

  // Heroes
  { id: 'hero_heracles_blue_1', label: 'Heracles B', spriteKey: 'hero_heracles_blue_1', paletteKind: 'hero', unitTab: 'heroes', team: 'blue', kindHint: 'Blue Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#3b82f6' },
  { id: 'hero_artemis_blue_1', label: 'Artemis B', spriteKey: 'hero_artemis_blue_1', paletteKind: 'hero', unitTab: 'heroes', team: 'blue', kindHint: 'Blue Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#3b82f6' },
  { id: 'hero_hades_blue_1', label: 'Hades B', spriteKey: 'hero_hades_blue_1', paletteKind: 'hero', unitTab: 'heroes', team: 'blue', kindHint: 'Blue Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#3b82f6' },
  { id: 'hero_dionysus_blue_1', label: 'Dionysus B', spriteKey: 'hero_dionysus_blue_1', paletteKind: 'hero', unitTab: 'heroes', team: 'blue', kindHint: 'Blue Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#3b82f6' },
  { id: 'hero_heracles_red_1', label: 'Heracles R', spriteKey: 'hero_heracles_red_1', paletteKind: 'hero', unitTab: 'heroes', team: 'red', kindHint: 'Red Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#ef4444' },
  { id: 'hero_artemis_red_1', label: 'Artemis R', spriteKey: 'hero_artemis_red_1', paletteKind: 'hero', unitTab: 'heroes', team: 'red', kindHint: 'Red Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#ef4444' },
  { id: 'hero_hades_red_1', label: 'Hades R', spriteKey: 'hero_hades_red_1', paletteKind: 'hero', unitTab: 'heroes', team: 'red', kindHint: 'Red Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#ef4444' },
  { id: 'hero_dionysus_red_1', label: 'Dionysus R', spriteKey: 'hero_dionysus_red_1', paletteKind: 'hero', unitTab: 'heroes', team: 'red', kindHint: 'Red Hero Spawn', defaultRadius: 24, drawSize: 86, previewColor: '#ef4444' },

  // Minions
  { id: 'minion_melee_blue', label: 'Blue Melee', spriteKey: 'minion_melee_blue', paletteKind: 'minion', unitTab: 'minions', team: 'blue', kindHint: 'Blue Lane Minion', defaultRadius: 16, drawSize: 54, previewColor: '#60a5fa' },
  { id: 'minion_ranged_blue', label: 'Blue Ranged', spriteKey: 'minion_ranged_blue', paletteKind: 'minion', unitTab: 'minions', team: 'blue', kindHint: 'Blue Lane Minion', defaultRadius: 16, drawSize: 54, previewColor: '#60a5fa' },
  { id: 'minion_melee_red', label: 'Red Melee', spriteKey: 'minion_melee_red', paletteKind: 'minion', unitTab: 'minions', team: 'red', kindHint: 'Red Lane Minion', defaultRadius: 16, drawSize: 54, previewColor: '#f87171' },
  { id: 'minion_ranged_red', label: 'Red Ranged', spriteKey: 'minion_ranged_red', paletteKind: 'minion', unitTab: 'minions', team: 'red', kindHint: 'Red Lane Minion', defaultRadius: 16, drawSize: 54, previewColor: '#f87171' },
];

const ALL_PALETTE_ITEMS: PaletteItem[] = [...TERRAIN_ITEMS, ...PROP_ITEMS, ...UNIT_ITEMS];

const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

const EMPTY_SNAPSHOT: EditorSnapshot = {
  paintedTiles: {},
  paintedDebris: {},
  placedItems: [],
  removedObstacleIndices: [],
  removedCampIds: [],
};

function cloneSnapshot(s: EditorSnapshot): EditorSnapshot {
  return {
    paintedTiles: { ...s.paintedTiles },
    paintedDebris: { ...s.paintedDebris },
    placedItems: s.placedItems.map((p) => ({ ...p })),
    removedObstacleIndices: [...s.removedObstacleIndices],
    removedCampIds: [...s.removedCampIds],
  };
}

function getDefaultTileKindFromMap(mapData: MapData, col: number, row: number): string {
  const line = mapData.terrain[row];
  const ch = line ? line[col] : 'g';
  return ch === 'l' ? 'stone0' : 'grass0';
}

function swapTeamItem(item: PaletteItem): PaletteItem {
  if (!item.team) return item;
  const targetTeam = item.team === 'blue' ? 'red' : 'blue';
  if (item.id.includes('blue') || item.id.includes('red')) {
    const swappedId = item.id.replace(item.team, targetTeam);
    return ALL_PALETTE_ITEMS.find((p) => p.id === swappedId) ?? item;
  }
  return item;
}

function isValidMapData(raw: unknown): raw is MapData {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<MapData>;
  return (
    typeof candidate.name === 'string' &&
    Array.isArray(candidate.terrain) &&
    candidate.terrain.length > 0 &&
    Array.isArray(candidate.obstacles) &&
    Array.isArray(candidate.camps) &&
    Boolean(candidate.structures?.fountains?.blue) &&
    Boolean(candidate.structures?.fountains?.red) &&
    Boolean(candidate.structures?.towers?.blue) &&
    Boolean(candidate.structures?.towers?.red)
  );
}

export const MapEditorMenu: React.FC<MapEditorMenuProps> = ({ onBack, onTestMap }) => {
  const [baseMap, setBaseMap] = useState<MapData>(() => cloneMapData(DEFAULT_MAP_DATA));
  const [activeTool, setActiveTool] = useState<EditorToolId>('brush');
  const [assetTab, setAssetTab] = useState<AssetTab>('terrain');
  const [unitTab, setUnitTab] = useState<UnitTab>('buildings');
  const [selectedBrushId, setSelectedBrushId] = useState<string>('stone0');
  const [showGrid, setShowGrid] = useState(true);
  const [mirrorSymmetry, setMirrorSymmetry] = useState(true);
  const [showLanePath, setShowLanePath] = useState(true);
  const [terrainTilingMode, setTerrainTilingMode] = useState<TerrainTilingMode>('sprites');
  const [zoomIndex, setZoomIndex] = useState(2); // 100%
  const [layersVisible, setLayersVisible] = useState<Record<LayerKey, boolean>>({
    terrain: true,
    lane: true,
    obstacles: true,
    structures: true,
    camps: true,
  });
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number; col: number; row: number } | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<SelectedMapEntity>({
    source: 'structure',
    title: 'Center Plaza',
    kind: 'Lane Objective Hub',
    behavior: 'Map landmark',
    x: DEFAULT_MAP_DATA.structures.centerPlaza.x,
    y: DEFAULT_MAP_DATA.structures.centerPlaza.y,
    radius: 190,
    spriteKey: 'stone0',
  });

  const [snapshot, setSnapshot] = useState<EditorSnapshot>(EMPTY_SNAPSHOT);
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const isPaintingRef = useRef(false);
  const strokePaintedKeysRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportScrollRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 720, h: 520 });

  const [statusMessage, setStatusMessage] = useState<string>(
    'Paint Terrain tiles, place Props or Units, or Save / Load / Test your map.'
  );

  useEffect(() => {
    const el = viewportScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      setViewportSize({
        w: Math.max(200, el.clientWidth),
        h: Math.max(160, el.clientHeight),
      });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const zoom = ZOOM_LEVELS[zoomIndex];

  const { displayW, displayH } = useMemo(() => {
    const pad = 20;
    const availW = Math.max(200, viewportSize.w - pad);
    const availH = Math.max(160, viewportSize.h - pad);
    const fitScale = Math.min(availW / WORLD_WIDTH, availH / WORLD_HEIGHT);
    return {
      displayW: Math.max(160, Math.round(WORLD_WIDTH * fitScale * zoom)),
      displayH: Math.max(120, Math.round(WORLD_HEIGHT * fitScale * zoom)),
    };
  }, [viewportSize, zoom]);

  const activeBrush = useMemo(
    () => ALL_PALETTE_ITEMS.find((item) => item.id === selectedBrushId) ?? TERRAIN_ITEMS[0],
    [selectedBrushId]
  );

  const grassTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'grass'), []);
  const stoneTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'stone'), []);
  const debrisTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'debris'), []);
  const visibleUnitItems = useMemo(
    () => UNIT_ITEMS.filter((item) => item.unitTab === unitTab),
    [unitTab]
  );

  const baseStoneCells = useMemo(() => {
    const cells: Array<{ col: number; row: number }> = [];
    for (let r = 0; r < baseMap.terrain.length; r++) {
      const rowStr = baseMap.terrain[r];
      for (let c = 0; c < rowStr.length; c++) {
        if (rowStr[c] === 'l') cells.push({ col: c, row: r });
      }
    }
    return cells;
  }, [baseMap]);

  const layerDefs = useMemo<Array<{ key: LayerKey; label: string; countLabel: string }>>(
    () => [
      { key: 'terrain', label: 'Terrain Tiles', countLabel: `${WORLD_TILES_X}×${WORLD_TILES_Y}` },
      { key: 'lane', label: 'Lane & Pathing', countLabel: `${baseMap.lane.halfWidth * 2}px` },
      {
        key: 'obstacles',
        label: 'Props & Ruins',
        countLabel: `${baseMap.obstacles.length - snapshot.removedObstacleIndices.length + snapshot.placedItems.filter((p) => p.paletteKind === 'prop').length}`,
      },
      { key: 'structures', label: 'Buildings', countLabel: '6' },
      {
        key: 'camps',
        label: 'Units & Camps',
        countLabel: `${baseMap.camps.length - snapshot.removedCampIds.length + snapshot.placedItems.filter((p) => p.paletteKind !== 'prop' && p.paletteKind !== 'building').length}`,
      },
    ],
    [baseMap, snapshot]
  );

  const icons = useMemo(
    () => ({
      map: getSpriteDataUrl('ui_icon_map'),
      undo: getSpriteDataUrl('ui_icon_undo'),
      redo: getSpriteDataUrl('ui_icon_redo'),
      grid: getSpriteDataUrl('ui_icon_grid'),
      mirror: getSpriteDataUrl('ui_icon_mirror'),
      path: getSpriteDataUrl('ui_icon_path'),
      zoomIn: getSpriteDataUrl('ui_icon_zoom_in'),
      zoomOut: getSpriteDataUrl('ui_icon_zoom_out'),
      trash: getSpriteDataUrl('ui_icon_trash'),
      load: getSpriteDataUrl('ui_icon_load'),
      save: getSpriteDataUrl('ui_icon_save'),
      play: getSpriteDataUrl('ui_icon_play'),
      layers: getSpriteDataUrl('ui_icon_layers'),
      eye: getSpriteDataUrl('ui_icon_eye'),
      settings: getSpriteDataUrl('ui_icon_settings'),
      flag: getSpriteDataUrl('ui_icon_flag'),
    }),
    []
  );

  const tileSpriteUrls = useMemo(() => {
    const urls: Record<string, string> = {};
    for (const item of ALL_PALETTE_ITEMS) {
      urls[item.id] = getSpriteDataUrl(item.spriteKey);
    }
    return urls;
  }, []);

  const buildEditedMapData = (): MapData => {
    const out = cloneMapData(baseMap);

    // 1) Merge painted terrain tiles back into MAP_DATA.terrain ('g' vs 'l')
    const terrainChars = out.terrain.map((row) => row.split(''));
    for (const [key, itemId] of Object.entries(snapshot.paintedTiles)) {
      const [colStr, rowStr] = key.split(',');
      const c = Number(colStr);
      const r = Number(rowStr);
      if (terrainChars[r] && c >= 0 && c < terrainChars[r].length) {
        terrainChars[r][c] = itemId.startsWith('stone') ? 'l' : 'g';
      }
    }
    out.terrain = terrainChars.map((chars) => chars.join(''));

    // 2) Merge obstacles (minus erased, plus placed props & non-core buildings)
    const removedObsSet = new Set(snapshot.removedObstacleIndices);
    out.obstacles = out.obstacles.filter((_, idx) => !removedObsSet.has(idx));

    for (const placed of snapshot.placedItems) {
      if (placed.itemId === 'fountainblue' || placed.itemId === 'fountainred') {
        const team = placed.itemId === 'fountainblue' ? 'blue' : 'red';
        out.structures.fountains[team].x = placed.x;
        out.structures.fountains[team].y = placed.y;
      } else if (placed.itemId === 'towerblue' || placed.itemId === 'towerred') {
        const team = placed.itemId === 'towerblue' ? 'blue' : 'red';
        out.structures.towers[team].x = placed.x;
        out.structures.towers[team].y = placed.y;
      } else if (placed.itemId === 'forgeblue' || placed.itemId === 'forgered') {
        const team = placed.itemId === 'forgeblue' ? 'blue' : 'red';
        out.structures.forges[team].x = placed.x;
        out.structures.forges[team].y = placed.y;
      } else if (
        (placed.paletteKind === 'prop' || placed.paletteKind === 'building') &&
        placed.itemId !== 'spawn_marker'
      ) {
        out.obstacles.push({
          kind: placed.itemId as Obstacle['kind'],
          x: placed.x,
          y: placed.y,
          radius: placed.radius,
          blocksPathfinding: placed.blocksPathfinding,
        });
      } else if (placed.paletteKind === 'neutral') {
        const kind = placed.itemId.replace('creep_', '') as 'wolf' | 'snake' | 'lion';
        out.camps.push({
          id: placed.id,
          kind,
          name: placed.label,
          x: placed.x,
          y: placed.y,
          count: kind === 'lion' ? 1 : 2,
        });
      }
    }

    // 3) Merge painted floor debris
    for (const [key, debrisKind] of Object.entries(snapshot.paintedDebris)) {
      const [colStr, rowStr] = key.split(',');
      const c = Number(colStr);
      const r = Number(rowStr);
      out.floorDebris.push({
        kind: debrisKind as FloorDebris['kind'],
        x: c * CELL_SIZE + CELL_SIZE / 2,
        y: r * CELL_SIZE + CELL_SIZE / 2,
        size: 24,
      });
    }

    // 4) Remove deleted camps
    const removedCampSet = new Set(snapshot.removedCampIds);
    out.camps = out.camps.filter((c) => !removedCampSet.has(c.id));

    return out;
  };

  const handleSaveMap = () => {
    const edited = buildEditedMapData();
    try {
      window.localStorage.setItem(EDITOR_MAP_STORAGE_KEY, JSON.stringify(edited));
    } catch {
      // Ignore quota errors if localStorage is restricted
    }
    const json = JSON.stringify(edited, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${edited.id || 'olympus-lane'}-map.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(`Saved map and downloaded ${edited.id || 'olympus-lane'}-map.json.`);
  };

  const handleTriggerLoad = () => {
    fileInputRef.current?.click();
  };

  const handleLoadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!isValidMapData(parsed)) {
        setStatusMessage('Invalid map JSON file: missing terrain, obstacles, camps, or structures.');
        return;
      }
      setBaseMap(cloneMapData(parsed));
      setSnapshot(EMPTY_SNAPSHOT);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedEntity({
        source: 'structure',
        title: parsed.name,
        kind: 'Loaded Map',
        behavior: 'Map JSON loaded',
        x: parsed.structures.centerPlaza.x,
        y: parsed.structures.centerPlaza.y,
        radius: 190,
        spriteKey: 'ui_icon_map',
      });
      setStatusMessage(`Loaded map "${parsed.name}" from ${file.name}.`);
    } catch {
      setStatusMessage('Could not parse map JSON file.');
    }
  };

  const handleTest = () => {
    const edited = buildEditedMapData();
    try {
      window.localStorage.setItem(EDITOR_MAP_STORAGE_KEY, JSON.stringify(edited));
    } catch {
      // Ignore storage failures
    }
    onTestMap(edited);
  };

  const commitSnapshot = (next: EditorSnapshot) => {
    setUndoStack((prev) => [...prev.slice(-29), cloneSnapshot(snapshot)]);
    setRedoStack([]);
    setSnapshot(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) {
      setStatusMessage('Nothing left to undo.');
      return;
    }
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev, cloneSnapshot(snapshot)]);
    setUndoStack((prev) => prev.slice(0, -1));
    setSnapshot(previous);
    setStatusMessage('Undid last map edit.');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) {
      setStatusMessage('Nothing left to redo.');
      return;
    }
    const restored = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, cloneSnapshot(snapshot)]);
    setRedoStack((prev) => prev.slice(0, -1));
    setSnapshot(restored);
    setStatusMessage('Redid map edit.');
  };

  const handleZoomOut = () => {
    setZoomIndex((z) => {
      const next = Math.max(0, z - 1);
      setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
      return next;
    });
  };

  const handleZoomIn = () => {
    setZoomIndex((z) => {
      const next = Math.min(ZOOM_LEVELS.length - 1, z + 1);
      setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
      return next;
    });
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (e.deltaY < 0) handleZoomIn();
    else handleZoomOut();
  };

  const toggleLayer = (key: LayerKey) => {
    setLayersVisible((prev) => {
      const next = !prev[key];
      setStatusMessage(`${next ? 'Shown' : 'Hidden'} layer: ${layerDefs.find((l) => l.key === key)?.label}`);
      return { ...prev, [key]: next };
    });
  };

  const toWorldCoords = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const x = Math.round(nx * WORLD_WIDTH);
    const y = Math.round(ny * WORLD_HEIGHT);
    const col = Math.max(0, Math.min(WORLD_TILES_X - 1, Math.floor(x / CELL_SIZE)));
    const row = Math.max(0, Math.min(WORLD_TILES_Y - 1, Math.floor(y / CELL_SIZE)));
    return { x, y, col, row };
  };

  const selectPaletteItem = (item: PaletteItem) => {
    setSelectedBrushId(item.id);
    if (item.assetTab) setAssetTab(item.assetTab);
    if (item.unitTab) setUnitTab(item.unitTab);
    if (activeTool === 'select' || activeTool === 'eraser') {
      setActiveTool('brush');
    }
    const behavior =
      item.paletteKind === 'terrain' || item.paletteKind === 'debris'
        ? 'Painted onto terrain tiles'
        : 'Placed on battlefield coordinates';
    setSelectedEntity({
      source: 'palette',
      title: item.label,
      kind: item.kindHint,
      behavior,
      x: 0,
      y: 0,
      radius: item.defaultRadius,
      team: item.team,
      spriteKey: item.spriteKey,
    });
    setStatusMessage(`Selected ${item.label} (${behavior.toLowerCase()}).`);
  };

  const paintTileAt = (col: number, row: number, pushHistory: boolean) => {
    const tileKey = `${col},${row}`;
    if (strokePaintedKeysRef.current.has(tileKey)) return;
    strokePaintedKeysRef.current.add(tileKey);

    const next = cloneSnapshot(snapshot);
    const applyAt = (c: number, r: number) => {
      const k = `${c},${r}`;
      if (activeBrush.paletteKind === 'debris') {
        next.paintedDebris[k] = activeBrush.id;
      } else {
        next.paintedTiles[k] = activeBrush.id;
      }
    };

    applyAt(col, row);
    if (mirrorSymmetry) {
      const mc = WORLD_TILES_X - 1 - col;
      const mr = WORLD_TILES_Y - 1 - row;
      applyAt(mc, mr);
    }

    if (pushHistory) {
      commitSnapshot(next);
    } else {
      setSnapshot(next);
    }

    setSelectedEntity({
      source: 'tile',
      title: `${activeBrush.label} (${col}, ${row})`,
      kind: activeBrush.kindHint,
      behavior: 'Painted tile',
      x: col * CELL_SIZE + CELL_SIZE / 2,
      y: row * CELL_SIZE + CELL_SIZE / 2,
      radius: CELL_SIZE / 2,
      spriteKey: activeBrush.spriteKey,
    });
    setStatusMessage(
      `Painted ${activeBrush.label} at tile (${col}, ${row})${mirrorSymmetry ? ' + mirrored' : ''}.`
    );
  };

  const floodFillTileAt = (startCol: number, startRow: number) => {
    if (activeBrush.paletteKind !== 'terrain') {
      paintTileAt(startCol, startRow, true);
      return;
    }

    const startKey = `${startCol},${startRow}`;
    const targetKind =
      snapshot.paintedTiles[startKey] ?? getDefaultTileKindFromMap(baseMap, startCol, startRow);
    if (targetKind === activeBrush.id) {
      setStatusMessage(`Tiles here are already ${activeBrush.label}.`);
      return;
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

      next.paintedTiles[k] = activeBrush.id;
      if (mirrorSymmetry) {
        next.paintedTiles[`${WORLD_TILES_X - 1 - c},${WORLD_TILES_Y - 1 - r}`] = activeBrush.id;
      }
      filledCount++;

      if (c > 0) queue.push([c - 1, r]);
      if (c < WORLD_TILES_X - 1) queue.push([c + 1, r]);
      if (r > 0) queue.push([c, r - 1]);
      if (r < WORLD_TILES_Y - 1) queue.push([c, r + 1]);
    }

    commitSnapshot(next);
    setStatusMessage(`Flood filled ${filledCount} tile(s) with ${activeBrush.label}.`);
  };

  const placeObjectAt = (x: number, y: number, overrideItem?: PaletteItem) => {
    const item = overrideItem ?? activeBrush;
    if (item.paletteKind === 'terrain' || item.paletteKind === 'debris') return;

    const next = cloneSnapshot(snapshot);
    const placed: PlacedMapItem = {
      id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemId: item.id,
      label: item.label,
      kindHint: item.kindHint,
      paletteKind: item.paletteKind,
      spriteKey: item.spriteKey,
      x,
      y,
      radius: item.defaultRadius,
      drawSize: item.drawSize,
      color: item.previewColor,
      team: item.team,
      blocksPathfinding: item.paletteKind === 'prop' || item.paletteKind === 'building',
    };
    next.placedItems.push(placed);

    if (mirrorSymmetry) {
      const mirroredItem = swapTeamItem(item);
      const mx = WORLD_WIDTH - x;
      const my = WORLD_HEIGHT - y;
      if (Math.hypot(mx - x, my - y) > 12) {
        next.placedItems.push({
          id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-m`,
          itemId: mirroredItem.id,
          label: mirroredItem.label,
          kindHint: mirroredItem.kindHint,
          paletteKind: mirroredItem.paletteKind as PlacedMapItem['paletteKind'],
          spriteKey: mirroredItem.spriteKey,
          x: mx,
          y: my,
          radius: mirroredItem.defaultRadius,
          drawSize: mirroredItem.drawSize,
          color: mirroredItem.previewColor,
          team: mirroredItem.team,
          blocksPathfinding: mirroredItem.paletteKind === 'prop' || mirroredItem.paletteKind === 'building',
        });
      }
    }

    commitSnapshot(next);
    setSelectedEntity({
      id: placed.id,
      source: 'placed',
      title: placed.label,
      kind: placed.kindHint,
      behavior: 'Placed object',
      x,
      y,
      radius: placed.radius,
      team: placed.team,
      blocksPathfinding: placed.blocksPathfinding,
      spriteKey: placed.spriteKey,
    });
    setStatusMessage(`Placed ${item.label} at (${x}, ${y})${mirrorSymmetry ? ' + mirrored' : ''}.`);
  };

  const eraseAtPoint = (x: number, y: number, col: number, row: number) => {
    const next = cloneSnapshot(snapshot);

    const hitPlacedIdx = [...next.placedItems]
      .reverse()
      .findIndex((p) => Math.hypot(p.x - x, p.y - y) <= Math.max(28, p.radius));
    if (hitPlacedIdx >= 0) {
      const realIdx = next.placedItems.length - 1 - hitPlacedIdx;
      const removed = next.placedItems[realIdx];
      next.placedItems.splice(realIdx, 1);
      commitSnapshot(next);
      setStatusMessage(`Erased placed ${removed.label} at (${removed.x}, ${removed.y}).`);
      return;
    }

    const key = `${col},${row}`;
    if (next.paintedDebris[key]) {
      delete next.paintedDebris[key];
      if (mirrorSymmetry) delete next.paintedDebris[`${WORLD_TILES_X - 1 - col},${WORLD_TILES_Y - 1 - row}`];
      commitSnapshot(next);
      setStatusMessage(`Erased floor debris at tile (${col}, ${row}).`);
      return;
    }

    if (next.paintedTiles[key]) {
      delete next.paintedTiles[key];
      if (mirrorSymmetry) delete next.paintedTiles[`${WORLD_TILES_X - 1 - col},${WORLD_TILES_Y - 1 - row}`];
      commitSnapshot(next);
      setStatusMessage(`Reset painted terrain tile (${col}, ${row}) to map default.`);
      return;
    }

    const obsIdx = baseMap.obstacles.findIndex(
      (obs, idx) =>
        !next.removedObstacleIndices.includes(idx) &&
        Math.hypot(obs.x - x, obs.y - y) <= Math.max(24, obs.radius)
    );
    if (obsIdx >= 0) {
      next.removedObstacleIndices.push(obsIdx);
      commitSnapshot(next);
      setStatusMessage(`Erased ${baseMap.obstacles[obsIdx].kind} obstacle.`);
      return;
    }

    const campHit = baseMap.camps.find(
      (c) => !next.removedCampIds.includes(c.id) && Math.hypot(c.x - x, c.y - y) <= 44
    );
    if (campHit) {
      next.removedCampIds.push(campHit.id);
      commitSnapshot(next);
      setStatusMessage(`Erased ${campHit.name} camp.`);
      return;
    }

    setStatusMessage(`Nothing erasable at tile (${col}, ${row}).`);
  };

  const handleDeleteSelected = () => {
    if (!selectedEntity.id) return;
    const next = cloneSnapshot(snapshot);
    if (selectedEntity.source === 'placed') {
      next.placedItems = next.placedItems.filter((p) => p.id !== selectedEntity.id);
      commitSnapshot(next);
      setStatusMessage(`Deleted ${selectedEntity.title}.`);
      setSelectedEntity({
        source: 'tile',
        title: 'Selection Cleared',
        kind: 'Editor',
        behavior: 'Ready',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'ui_icon_select',
      });
    } else if (selectedEntity.source === 'obstacle') {
      const idx = Number(selectedEntity.id);
      if (!Number.isNaN(idx) && !next.removedObstacleIndices.includes(idx)) {
        next.removedObstacleIndices.push(idx);
        commitSnapshot(next);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    } else if (selectedEntity.source === 'camp') {
      if (!next.removedCampIds.includes(selectedEntity.id)) {
        next.removedCampIds.push(selectedEntity.id);
        commitSnapshot(next);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    }
  };

  const handleCanvasPointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y, col, row } = toWorldCoords(e);
    strokePaintedKeysRef.current.clear();

    if (activeTool === 'select') {
      const key = `${col},${row}`;
      const tileId = snapshot.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, col, row);
      const debrisId = snapshot.paintedDebris[key];
      setSelectedEntity({
        source: 'tile',
        title: `Tile (${col}, ${row})`,
        kind: debrisId ? `${tileId} + ${debrisId}` : `Terrain (${tileId})`,
        behavior: `Tiling: ${terrainTilingMode}`,
        x: col * CELL_SIZE + CELL_SIZE / 2,
        y: row * CELL_SIZE + CELL_SIZE / 2,
        radius: CELL_SIZE / 2,
        spriteKey: debrisId ?? tileId,
      });
      setStatusMessage(`Inspected tile (${col}, ${row}) [${tileId}].`);
      return;
    }

    if (activeTool === 'eraser') {
      eraseAtPoint(x, y, col, row);
      return;
    }

    if (activeTool === 'fill') {
      floodFillTileAt(col, row);
      return;
    }

    if (activeTool === 'spawn') {
      const flagItem: PaletteItem = {
        id: 'spawn_marker',
        label: 'Spawn Marker',
        spriteKey: 'ui_icon_flag',
        paletteKind: 'prop',
        kindHint: 'Spawn / Objective Flag',
        defaultRadius: 20,
        drawSize: 44,
        previewColor: '#ef4444',
      };
      placeObjectAt(x, y, flagItem);
      return;
    }

    if (activeTool === 'path') {
      setShowLanePath((v) => !v);
      setStatusMessage(`Lane path overlay ${!showLanePath ? 'shown' : 'hidden'}.`);
      return;
    }

    if (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris') {
      isPaintingRef.current = true;
      paintTileAt(col, row, true);
    } else {
      placeObjectAt(x, y);
    }
  };

  const handleCanvasPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const coords = toWorldCoords(e);
    setHoverCoords(coords);
    if (
      isPaintingRef.current &&
      activeTool === 'brush' &&
      (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris')
    ) {
      paintTileAt(coords.col, coords.row, false);
    }
  };

  const stopPainting = () => {
    isPaintingRef.current = false;
    strokePaintedKeysRef.current.clear();
  };

  const handleSelectMapObject = (e: React.MouseEvent, entity: SelectedMapEntity) => {
    if (activeTool === 'eraser') {
      return;
    }
    if (activeTool !== 'select') return;
    e.stopPropagation();
    setSelectedEntity(entity);
    setStatusMessage(`Inspecting ${entity.title} (${entity.x}, ${entity.y}).`);
  };

  const selectedIconUrl = selectedEntity.spriteKey ? getSpriteDataUrl(selectedEntity.spriteKey) : '';
  const canDeleteSelected =
    selectedEntity.source === 'placed' ||
    selectedEntity.source === 'obstacle' ||
    selectedEntity.source === 'camp';

  const paintedTileEntries = Object.entries(snapshot.paintedTiles);
  const paintedDebrisEntries = Object.entries(snapshot.paintedDebris);

  const renderPaletteButton = (item: PaletteItem) => {
    const thumb = tileSpriteUrls[item.id];
    const selected = selectedBrushId === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => selectPaletteItem(item)}
        aria-pressed={selected}
        title={`${item.label} — ${item.kindHint}`}
        className={`rpg-btn p-1 flex flex-col items-center gap-1 text-center ${
          selected ? 'rpg-btn-active' : ''
        }`}
      >
        <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden">
          {thumb && (
            <img
              src={thumb}
              alt={item.label}
              className="pixel-img max-w-[26px] max-h-[26px] object-contain"
            />
          )}
        </span>
        <span className="text-[8px] leading-tight line-clamp-2 w-full">{item.label}</span>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/80 p-2 sm:p-4 overflow-hidden"
      onMouseUp={stopPainting}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleLoadFile}
        className="hidden"
      />

      <section
        data-gamepad-scope="screen"
        className="rpg-window w-[1240px] max-w-[98vw] h-[94dvh] max-h-[94dvh] p-2.5 sm:p-3 flex flex-col gap-2 overflow-hidden"
      >
        {/* Top Editor Toolbar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#4d3c2b] pb-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {icons.map && <img src={icons.map} alt="" className="pixel-img w-5 h-5 shrink-0" />}
            <div className="min-w-0">
              <h1 className="font-rpg-title text-[13px] sm:text-[16px] text-[#fff5db] m-0 truncate">
                MAP EDITOR
              </h1>
              <p className="text-[10px] text-[#c7baaa] m-0 truncate">
                {baseMap.name} · {WORLD_TILES_X}×{WORLD_TILES_Y} tiles ({WORLD_WIDTH}×{WORLD_HEIGHT}px)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              aria-label="Undo"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
            >
              {icons.undo && <img src={icons.undo} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              aria-label="Redo"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
            >
              {icons.redo && <img src={icons.redo} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Redo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowGrid((v) => !v);
                setStatusMessage(`Tile grid ${!showGrid ? 'enabled' : 'disabled'}.`);
              }}
              aria-pressed={showGrid}
              className={`rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 ${
                showGrid ? 'rpg-btn-active' : ''
              }`}
            >
              {icons.grid && <img src={icons.grid} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Grid</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMirrorSymmetry((v) => !v);
                setStatusMessage(`Diagonal mirror ${!mirrorSymmetry ? 'enabled' : 'disabled'}.`);
              }}
              aria-pressed={mirrorSymmetry}
              className={`rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 ${
                mirrorSymmetry ? 'rpg-btn-active' : ''
              }`}
            >
              {icons.mirror && <img src={icons.mirror} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Mirror</span>
            </button>

            <div className="flex items-center gap-1 px-0.5">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomIndex === 0}
                aria-label="Zoom out"
                title="Zoom Out"
                className="rpg-btn px-1.5 py-1.5 disabled:opacity-45"
              >
                {icons.zoomOut && <img src={icons.zoomOut} alt="" className="pixel-img w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomIndex(2);
                  setStatusMessage('Zoom reset to 100%.');
                }}
                title="Reset zoom to 100%"
                className="rpg-btn px-1.5 py-1 font-rpg-num text-[10px] text-[#ffe9b3] w-11 text-center"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomIndex === ZOOM_LEVELS.length - 1}
                aria-label="Zoom in"
                title="Zoom In"
                className="rpg-btn px-1.5 py-1.5 disabled:opacity-45"
              >
                {icons.zoomIn && <img src={icons.zoomIn} alt="" className="pixel-img w-3.5 h-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                commitSnapshot(EMPTY_SNAPSHOT);
                setStatusMessage('Reset edits back to current base map.');
              }}
              title="Reset map edits"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.trash && <img src={icons.trash} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden md:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerLoad}
              title="Load map JSON file"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.load && <img src={icons.load} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden md:inline">Load</span>
            </button>

            <button
              type="button"
              onClick={handleSaveMap}
              title="Save and download map JSON"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.save && <img src={icons.save} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden md:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={handleTest}
              title="Playtest current map in match"
              className="rpg-btn rpg-btn-gold px-2.5 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.play && <img src={icons.play} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Test</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              data-gamepad-back="true"
              className="rpg-btn px-3 py-1.5 text-[10px] whitespace-nowrap"
            >
              Back
            </button>
          </div>
        </header>

        {/* Responsive 3-Column Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-[64px_minmax(0,1fr)] lg:grid-cols-[64px_minmax(0,1fr)_312px] gap-2 overflow-y-auto lg:overflow-hidden content-start lg:content-stretch pr-0.5 lg:pr-0">
          {/* Box 1: Icon-only Vertical Toolbox (no horizontal scrollbar) */}
          <aside
            aria-label="Map editor tools"
            className="rpg-panel w-full p-1.5 flex flex-col items-center gap-1.5 min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden"
          >
            {TOOL_ITEMS.map((tool) => {
              const iconSrc = getSpriteDataUrl(tool.iconKey);
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.id);
                    setStatusMessage(`Tool: ${tool.label}`);
                  }}
                  title={tool.label}
                  aria-label={tool.label}
                  aria-pressed={active}
                  data-gamepad-default={tool.id === 'brush' ? 'true' : undefined}
                  className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                    active ? 'rpg-btn-active' : ''
                  }`}
                >
                  {iconSrc && <img src={iconSrc} alt="" className="pixel-img w-4 h-4" />}
                </button>
              );
            })}

            <div className="w-6 border-t border-[#4d3c2b] my-0.5 shrink-0" />

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              title="Zoom In"
              aria-label="Zoom In"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 disabled:opacity-45"
            >
              {icons.zoomIn && <img src={icons.zoomIn} alt="" className="pixel-img w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomIndex === 0}
              title="Zoom Out"
              aria-label="Zoom Out"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 disabled:opacity-45"
            >
              {icons.zoomOut && <img src={icons.zoomOut} alt="" className="pixel-img w-4 h-4" />}
            </button>
          </aside>

          {/* Center: Interactive Battlefield Map Viewport */}
          <main
            onWheel={handleWheelZoom}
            className="rpg-well relative min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden bg-[#151c10]"
          >
            <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#1b1420]/90 border-b border-[#4d3c2b] text-[10px] text-[#d4c3a2] shrink-0">
              <span className="truncate">
                {activeTool === 'select'
                  ? 'Click map or object to inspect'
                  : activeTool === 'eraser'
                    ? 'Click any tile, prop, or unit to erase'
                    : activeTool === 'fill'
                      ? `Click terrain to flood fill (${activeBrush.label})`
                      : activeTool === 'spawn'
                        ? 'Click map to place spawn / objective marker'
                        : activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris'
                          ? `Click or drag to paint ${activeBrush.label}`
                          : `Click map to place ${activeBrush.label}`}
              </span>
              <span className="font-rpg-num text-[#ffe9b3] whitespace-nowrap ml-2">
                {hoverCoords
                  ? `Tile (${hoverCoords.col}, ${hoverCoords.row}) · ${hoverCoords.x}, ${hoverCoords.y}`
                  : `${WORLD_WIDTH} × ${WORLD_HEIGHT}`}
              </span>
            </div>

            <div
              ref={viewportScrollRef}
              className="flex-1 min-h-0 overflow-auto p-2.5 flex"
            >
              <div
                style={{
                  width: `${displayW}px`,
                  height: `${displayH}px`,
                }}
                className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38]"
              >
                <svg
                  viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
                  role="img"
                  aria-label="Olympus Lane map editor canvas"
                  onMouseDown={handleCanvasPointerDown}
                  onMouseMove={handleCanvasPointerMove}
                  onMouseLeave={() => {
                    setHoverCoords(null);
                    stopPainting();
                  }}
                  onMouseUp={stopPainting}
                  className="w-full h-full block cursor-crosshair"
                >
                  <defs>
                    {tileSpriteUrls.grass0 && (
                      <pattern
                        id="editor-pattern-grass0"
                        width={CELL_SIZE}
                        height={CELL_SIZE}
                        patternUnits="userSpaceOnUse"
                      >
                        <image
                          href={tileSpriteUrls.grass0}
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          preserveAspectRatio="none"
                        />
                      </pattern>
                    )}
                    {tileSpriteUrls.stone0 && (
                      <pattern
                        id="editor-pattern-stone0"
                        width={CELL_SIZE}
                        height={CELL_SIZE}
                        patternUnits="userSpaceOnUse"
                      >
                        <image
                          href={tileSpriteUrls.stone0}
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          preserveAspectRatio="none"
                        />
                      </pattern>
                    )}
                  </defs>

                  {/* Base Terrain Layer (Sprites vs Procedural tiling) */}
                  {layersVisible.terrain ? (
                    <>
                      <rect
                        width={WORLD_WIDTH}
                        height={WORLD_HEIGHT}
                        fill={
                          terrainTilingMode === 'sprites' && tileSpriteUrls.grass0
                            ? 'url(#editor-pattern-grass0)'
                            : '#4a6e25'
                        }
                      />
                      {/* Render baseMap stone cells ('l') unless overridden */}
                      {baseStoneCells.map(({ col, row }) => {
                        if (snapshot.paintedTiles[`${col},${row}`]) return null;
                        return (
                          <rect
                            key={`base-l-${col}-${row}`}
                            x={col * CELL_SIZE}
                            y={row * CELL_SIZE}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
                            fill={
                              terrainTilingMode === 'sprites' && tileSpriteUrls.stone0
                                ? 'url(#editor-pattern-stone0)'
                                : '#7a6a4d'
                            }
                          />
                        );
                      })}
                    </>
                  ) : (
                    <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="#1b2019" />
                  )}

                  {/* Painted Terrain Tiles */}
                  {layersVisible.terrain &&
                    paintedTileEntries.map(([key, itemId]) => {
                      const [colStr, rowStr] = key.split(',');
                      const col = Number(colStr);
                      const row = Number(rowStr);
                      const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
                      const spriteUrl = tileSpriteUrls[itemId];
                      if (terrainTilingMode === 'sprites' && spriteUrl) {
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
                          fill={item?.previewColor ?? '#567e2c'}
                        />
                      );
                    })}

                  {/* Painted Floor Debris */}
                  {layersVisible.terrain &&
                    paintedDebrisEntries.map(([key, itemId]) => {
                      const [colStr, rowStr] = key.split(',');
                      const col = Number(colStr);
                      const row = Number(rowStr);
                      const item = ALL_PALETTE_ITEMS.find((p) => p.id === itemId);
                      const spriteUrl = tileSpriteUrls[itemId];
                      if (terrainTilingMode === 'sprites' && spriteUrl) {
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

                  {/* Lane & Center Plaza Pathing Guides */}
                  {layersVisible.lane && (
                    <g>
                      <circle
                        cx={baseMap.structures.centerPlaza.x}
                        cy={baseMap.structures.centerPlaza.y}
                        r={190}
                        fill="none"
                        stroke="#b7a175"
                        strokeWidth={5}
                        strokeDasharray="18 12"
                        opacity={0.7}
                      />
                      {showLanePath && (
                        <>
                          <path
                            d={`M ${baseMap.lane.start.x} ${baseMap.lane.start.y} L ${baseMap.lane.end.x} ${baseMap.lane.end.y}`}
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth={10}
                            strokeDasharray="36 22"
                            opacity={0.75}
                          />
                          <circle
                            cx={baseMap.structures.centerPlaza.x}
                            cy={baseMap.structures.centerPlaza.y}
                            r={26}
                            fill="#fde047"
                            opacity={0.75}
                            onClick={(e) =>
                              handleSelectMapObject(e, {
                                source: 'structure',
                                title: 'Center Plaza',
                                kind: 'Lane Objective Hub',
                                behavior: 'Built-in map landmark',
                                x: baseMap.structures.centerPlaza.x,
                                y: baseMap.structures.centerPlaza.y,
                                radius: 190,
                                spriteKey: 'stone0',
                              })
                            }
                          />
                        </>
                      )}
                    </g>
                  )}

                  {/* Optional Terrain Grid */}
                  {showGrid && layersVisible.terrain && (
                    <g opacity={0.28} pointerEvents="none">
                      {Array.from({ length: WORLD_TILES_X + 1 }, (_, i) => (
                        <line
                          key={`gx-${i}`}
                          x1={i * CELL_SIZE}
                          y1={0}
                          x2={i * CELL_SIZE}
                          y2={WORLD_HEIGHT}
                          stroke={i % 5 === 0 ? '#f6d887' : '#d4c3a2'}
                          strokeWidth={i % 5 === 0 ? 3 : 1}
                        />
                      ))}
                      {Array.from({ length: WORLD_TILES_Y + 1 }, (_, j) => (
                        <line
                          key={`gy-${j}`}
                          x1={0}
                          y1={j * CELL_SIZE}
                          x2={WORLD_WIDTH}
                          y2={j * CELL_SIZE}
                          stroke={j % 5 === 0 ? '#f6d887' : '#d4c3a2'}
                          strokeWidth={j % 5 === 0 ? 3 : 1}
                        />
                      ))}
                    </g>
                  )}

                  {/* Mirror Symmetry Axis */}
                  {mirrorSymmetry && (
                    <line
                      x1={0}
                      y1={0}
                      x2={WORLD_WIDTH}
                      y2={WORLD_HEIGHT}
                      stroke="#38bdf8"
                      strokeWidth={6}
                      strokeDasharray="24 16"
                      opacity={0.75}
                      pointerEvents="none"
                    />
                  )}

                  {/* Built-in Forest, Ruins, Landmarks & Gold Mines */}
                  {layersVisible.obstacles && (
                    <g>
                      {baseMap.obstacles.map((obs, idx) => {
                        if (snapshot.removedObstacleIndices.includes(idx)) return null;
                        const isMine = obs.kind === 'goldMine';
                        const isBuilding =
                          obs.kind.startsWith('building') || obs.kind === 'forgeBuilding';
                        const isRock = obs.kind === 'roBoulder' || obs.kind === 'roMossRock';
                        const isRuin = obs.kind === 'roRuin' || obs.kind === 'roBrokenPillar';
                        const fill = isMine
                          ? '#f59e0b'
                          : isBuilding
                            ? '#a78bfa'
                            : isRock
                              ? '#828791'
                              : isRuin
                                ? '#c2b59b'
                                : '#295023';
                        return (
                          <circle
                            key={`${obs.kind}-${idx}`}
                            cx={obs.x}
                            cy={obs.y}
                            r={Math.max(12, obs.radius)}
                            fill={fill}
                            stroke={obs.blocksPathfinding ? '#1a1218' : '#739549'}
                            strokeWidth={obs.blocksPathfinding ? 4 : 2}
                            opacity={obs.blocksPathfinding ? 0.92 : 0.72}
                            onClick={(e) =>
                              handleSelectMapObject(e, {
                                id: String(idx),
                                source: 'obstacle',
                                title: obs.kind,
                                kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
                                behavior: 'Built-in map obstacle',
                                x: Math.round(obs.x),
                                y: Math.round(obs.y),
                                radius: obs.radius,
                                blocksPathfinding: obs.blocksPathfinding,
                                spriteKey: obs.kind === 'forgeBuilding' ? 'forgeblue' : obs.kind,
                              })
                            }
                          />
                        );
                      })}
                    </g>
                  )}

                  {/* Built-in Jungle Camps */}
                  {layersVisible.camps && (
                    <g>
                      {baseMap.camps.map((camp) => {
                        if (snapshot.removedCampIds.includes(camp.id)) return null;
                        return (
                          <g
                            key={camp.id}
                            onClick={(e) =>
                              handleSelectMapObject(e, {
                                id: camp.id,
                                source: 'camp',
                                title: camp.name,
                                kind: `Jungle Camp (${camp.count}× ${camp.kind})`,
                                behavior: 'Built-in neutral camp',
                                x: camp.x,
                                y: camp.y,
                                radius: camp.kind === 'lion' ? 36 : 24,
                                spriteKey: `creep_${camp.kind}`,
                              })
                            }
                          >
                            <circle
                              cx={camp.x}
                              cy={camp.y}
                              r={camp.kind === 'lion' ? 54 : 38}
                              fill={camp.kind === 'lion' ? '#d97706' : '#84cc16'}
                              fillOpacity={0.28}
                              stroke="#fde68a"
                              strokeWidth={6}
                            />
                            <circle
                              cx={camp.x}
                              cy={camp.y}
                              r={16}
                              fill={camp.kind === 'lion' ? '#fbbf24' : '#bef264'}
                            />
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Bases, Forges & Towers */}
                  {layersVisible.structures && (
                    <g>
                      {(['blue', 'red'] as const).map((team) => {
                        const fountain = baseMap.structures.fountains[team];
                        const forge = baseMap.structures.forges[team];
                        const tower = baseMap.structures.towers[team];
                        const teamColor = team === 'blue' ? '#3b82f6' : '#ef4444';
                        const teamLight = team === 'blue' ? '#dbeafe' : '#fee2e2';

                        return (
                          <g key={team}>
                            <circle
                              cx={fountain.x}
                              cy={fountain.y}
                              r={fountain.radius}
                              fill={teamColor}
                              fillOpacity={0.65}
                              stroke={teamLight}
                              strokeWidth={10}
                              onClick={(e) =>
                                handleSelectMapObject(e, {
                                  source: 'structure',
                                  title: `${team === 'blue' ? 'Blue' : 'Red'} Fountain`,
                                  kind: 'Citadel Spawn',
                                  behavior: 'Core base structure',
                                  x: fountain.x,
                                  y: fountain.y,
                                  radius: fountain.radius,
                                  team,
                                  spriteKey: `fountain${team}`,
                                })
                              }
                            />
                            <rect
                              x={forge.x - forge.radius}
                              y={forge.y - forge.radius}
                              width={forge.radius * 2}
                              height={forge.radius * 2}
                              fill={teamColor}
                              stroke="#fbbf24"
                              strokeWidth={7}
                              onClick={(e) =>
                                handleSelectMapObject(e, {
                                  source: 'structure',
                                  title: `${team === 'blue' ? 'Blue' : 'Red'} Forge`,
                                  kind: 'Item Shop',
                                  behavior: 'Core base structure',
                                  x: forge.x,
                                  y: forge.y,
                                  radius: forge.radius,
                                  team,
                                  spriteKey: `forge${team}`,
                                })
                              }
                            />
                            <rect
                              x={tower.x - 42}
                              y={tower.y - 42}
                              width={84}
                              height={84}
                              fill={teamColor}
                              stroke={teamLight}
                              strokeWidth={8}
                              onClick={(e) =>
                                handleSelectMapObject(e, {
                                  source: 'structure',
                                  title: `${team === 'blue' ? 'Blue' : 'Red'} Tower`,
                                  kind: 'Defense Turret',
                                  behavior: 'Core lane structure',
                                  x: tower.x,
                                  y: tower.y,
                                  radius: tower.radius,
                                  team,
                                  spriteKey: `tower${team}`,
                                })
                              }
                            />
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* User-Placed Props & Units */}
                  <g>
                    {snapshot.placedItems.map((placed) => {
                      const visible =
                        placed.paletteKind === 'prop'
                          ? layersVisible.obstacles
                          : placed.paletteKind === 'building'
                            ? layersVisible.structures
                            : layersVisible.camps;
                      if (!visible) return null;
                      const url = getSpriteDataUrl(placed.spriteKey);
                      const selected = selectedEntity.id === placed.id;
                      return (
                        <g
                          key={placed.id}
                          onClick={(e) =>
                            handleSelectMapObject(e, {
                              id: placed.id,
                              source: 'placed',
                              title: placed.label,
                              kind: placed.kindHint,
                              behavior: 'Placed on map',
                              x: placed.x,
                              y: placed.y,
                              radius: placed.radius,
                              team: placed.team,
                              blocksPathfinding: placed.blocksPathfinding,
                              spriteKey: placed.spriteKey,
                            })
                          }
                        >
                          <circle
                            cx={placed.x}
                            cy={placed.y}
                            r={Math.max(20, placed.radius)}
                            fill={placed.color}
                            fillOpacity={0.28}
                            stroke={selected ? '#fde047' : '#fff5db'}
                            strokeWidth={selected ? 7 : 3}
                          />
                          {url && (
                            <image
                              href={url}
                              x={placed.x - placed.drawSize / 2}
                              y={placed.y - placed.drawSize / 2}
                              width={placed.drawSize}
                              height={placed.drawSize}
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>

                  {/* Hover Tile Reticle */}
                  {hoverCoords && (
                    <rect
                      x={hoverCoords.col * CELL_SIZE}
                      y={hoverCoords.row * CELL_SIZE}
                      width={CELL_SIZE}
                      height={CELL_SIZE}
                      fill={
                        activeTool === 'eraser'
                          ? 'rgba(239, 68, 68, 0.25)'
                          : 'rgba(253, 224, 71, 0.22)'
                      }
                      stroke={activeTool === 'eraser' ? '#f87171' : '#fde047'}
                      strokeWidth={4}
                      pointerEvents="none"
                    />
                  )}
                </svg>
              </div>
            </div>
          </main>

          {/* Box 2: Inspector -> Layers -> Asset Palette -> Units Palette */}
          <aside className="rpg-panel p-2.5 col-span-2 lg:col-span-1 flex flex-col sm:grid sm:grid-cols-2 lg:flex lg:flex-col gap-3 min-h-[540px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden">
            {/* Sub-column A: Inspector + Layers */}
            <div className="flex flex-col gap-3">
              {/* 1. Inspector */}
              <section className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                    {icons.settings && <img src={icons.settings} alt="" className="pixel-img w-3.5 h-3.5" />}
                    <span>INSPECTOR</span>
                  </div>
                  {canDeleteSelected && (
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      title="Delete selected item"
                      className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-1"
                    >
                      {icons.trash && <img src={icons.trash} alt="" className="pixel-img w-3 h-3" />}
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
                  <div className="flex items-center gap-2">
                    <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
                      {selectedIconUrl && (
                        <img
                          src={selectedIconUrl}
                          alt={selectedEntity.title}
                          className="pixel-img max-w-7 max-h-7 object-contain"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#fff5db] truncate">{selectedEntity.title}</div>
                      <div className="text-[9px] text-[#c7baaa] truncate">{selectedEntity.kind}</div>
                      <div className="text-[8px] text-[#e6b85f] truncate">{selectedEntity.behavior}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] text-[#d4c3a2] border-t border-[#3b2d22] pt-1.5">
                    <span>World X / Y:</span>
                    <span className="font-rpg-num text-right text-[#ffe9b3]">
                      {selectedEntity.x}, {selectedEntity.y}
                    </span>
                    <span>Tile Col / Row:</span>
                    <span className="font-rpg-num text-right text-[#ffe9b3]">
                      {Math.floor(selectedEntity.x / CELL_SIZE)}, {Math.floor(selectedEntity.y / CELL_SIZE)}
                    </span>
                    <span>Radius:</span>
                    <span className="font-rpg-num text-right text-[#ffe9b3]">{selectedEntity.radius}px</span>
                    {selectedEntity.team && (
                      <>
                        <span>Team:</span>
                        <span className="text-right uppercase text-[#ffe9b3]">{selectedEntity.team}</span>
                      </>
                    )}
                    {selectedEntity.blocksPathfinding !== undefined && (
                      <>
                        <span>Blocks Path:</span>
                        <span className="text-right text-[#ffe9b3]">
                          {selectedEntity.blocksPathfinding ? 'Yes' : 'No'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </section>

              {/* 2. Layers */}
              <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                    {icons.layers && <img src={icons.layers} alt="" className="pixel-img w-3.5 h-3.5" />}
                    <span>LAYERS</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {(['sprites', 'procedural'] as TerrainTilingMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setTerrainTilingMode(mode);
                          setStatusMessage(
                            `Terrain layer tiling: ${mode === 'sprites' ? 'Pixel Sprites' : 'Procedural'}`
                          );
                        }}
                        aria-pressed={terrainTilingMode === mode}
                        title={`Use ${mode} terrain tiling`}
                        className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize ${
                          terrainTilingMode === mode ? 'rpg-btn-active' : ''
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  {layerDefs.map((layer) => {
                    const visible = layersVisible[layer.key];
                    return (
                      <button
                        key={layer.key}
                        type="button"
                        onClick={() => toggleLayer(layer.key)}
                        aria-pressed={visible}
                        className={`rpg-btn px-2 py-1 text-[9px] flex items-center justify-between gap-2 ${
                          visible ? '' : 'opacity-55'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          {icons.eye && (
                            <img
                              src={icons.eye}
                              alt=""
                              className={`pixel-img w-3.5 h-3.5 ${visible ? '' : 'grayscale opacity-50'}`}
                            />
                          )}
                          <span className="truncate">{layer.label}</span>
                        </span>
                        <span className="font-rpg-num text-[9px] text-[#c7baaa] shrink-0">
                          {layer.key === 'terrain' ? terrainTilingMode : layer.countLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Sub-column B: Asset Palette + Units Palette */}
            <div className="border-t border-[#4d3c2b] pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-2.5 flex flex-col gap-3">
              {/* 3. Asset Palette */}
              <section className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#ffe9b3] tracking-wider">ASSET PALETTE</span>
                  <span className="text-[8px] text-[#c7baaa]">
                    {assetTab === 'terrain' ? 'Paint Tiles' : 'Place Props'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {(['terrain', 'props'] as AssetTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setAssetTab(tab)}
                      aria-pressed={assetTab === tab}
                      className={`rpg-btn px-2 py-1 text-[9px] capitalize ${
                        assetTab === tab ? 'rpg-btn-active' : ''
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {assetTab === 'terrain' ? (
                  <div className="flex flex-col gap-2 rpg-well p-1.5">
                    <div>
                      <div className="text-[8px] text-[#b7d68b] tracking-wider mb-1">GRASS</div>
                      <div className="grid grid-cols-3 gap-1">
                        {grassTerrainItems.map(renderPaletteButton)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[8px] text-[#d6c29f] tracking-wider mb-1">STONE</div>
                      <div className="grid grid-cols-3 gap-1">
                        {stoneTerrainItems.map(renderPaletteButton)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[8px] text-[#c7baaa] tracking-wider mb-1">DEBRIS</div>
                      <div className="grid grid-cols-3 gap-1">
                        {debrisTerrainItems.map(renderPaletteButton)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
                    {PROP_ITEMS.map(renderPaletteButton)}
                  </div>
                )}
              </section>

              {/* 4. Units Palette */}
              <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#ffe9b3] tracking-wider">UNITS PALETTE</span>
                  <span className="text-[8px] text-[#c7baaa]">Place on Map</span>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(['buildings', 'neutrals', 'heroes', 'minions'] as UnitTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setUnitTab(tab)}
                      aria-pressed={unitTab === tab}
                      className={`rpg-btn px-1 py-1 text-[8px] capitalize truncate ${
                        unitTab === tab ? 'rpg-btn-active' : ''
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
                  {visibleUnitItems.map(renderPaletteButton)}
                </div>
              </section>
            </div>
          </aside>
        </div>

        {/* Bottom Status Bar */}
        <footer className="rpg-well px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#d4c3a2] shrink-0">
          <span className="truncate text-[#ffe9b3]">{statusMessage}</span>
          <span className="font-rpg-num text-[9px] text-[#b7ab9a] whitespace-nowrap">
            TOOL: {activeTool.toUpperCase()} · ACTIVE: {activeBrush.label.toUpperCase()} · TILES:{' '}
            {paintedTileEntries.length} · OBJECTS: {snapshot.placedItems.length}
          </span>
        </footer>
      </section>
    </div>
  );
};
