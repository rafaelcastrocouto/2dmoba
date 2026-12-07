import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  Eraser,
  FolderOpen,
  Image as ImageIcon,
  Minus,
  MousePointer2,
  Paintbrush,
  PaintBucket,
  Plus,
  Route,
  Save,
  Trash2,
  Trees,
  Workflow,
  X,
} from 'lucide-react';
import SPRITE_COLLECTION from '../assets/sprite-collection.json';
import {
  CELL_SIZE,
  cloneMapData,
  DEFAULT_MAP_DATA,
  encodeMapDebris,
  encodeMapProps,
  getMapDebris,
  getMapObstacles,
  getMapPaths,
  MapBuildings,
  MapData,
  MapEditorLayerSettings,
  MapPath,
  MapPathScatterSettings,
  MapTerrainTileLayerSettings,
  ProceduralMapObject,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../game/constants';
import {
  deleteCustomInGameMap,
  getInGameMaps,
  InGameMapEntry,
  saveCustomInGameMap,
} from '../game/mapStorage';
import { pointToSegmentDist } from '../game/pathfinding';
import { ASSET_CACHE, getSpriteDataUrl } from '../game/sprites';
import { FloorDebris, Obstacle } from '../game/types';

interface MapEditorMenuProps {
  onBack: () => void;
  onTestMap: (mapData: MapData) => void;
  initialMap?: MapData | null;
}

type EditorToolId =
  | 'select'
  | 'brush'
  | 'fill'
  | 'eraser'
  | 'addPoint'
  | 'erasePath'
  | 'erasePoint'
  | 'add'
  | 'spawn';
type AssetTab = 'terrain' | 'props';
type UnitTab = 'props' | 'buildings' | 'neutrals' | 'heroes' | 'minions';
type PaletteKind = 'terrain' | 'debris' | 'prop' | 'building' | 'neutral' | 'hero' | 'minion';
type LayerKey = 'terrain' | 'terrainLane' | 'lane' | 'obstacles' | 'buildings' | 'camps';
type EditorLayerMode = 'tiles' | 'path' | 'objects';
type EditorMode = 'image' | 'tiles' | 'paths' | 'objects';
type EditorPanel = 'actions' | 'openMap' | 'saveMap' | null;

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
  source?:
    | 'placed'
    | 'obstacle'
    | 'building'
    | 'camp'
    | 'structure'
    | 'tile'
    | 'palette'
    | 'path'
    | 'pathPoint'
    | 'none';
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

interface SelectionDrag {
  x: number;
  y: number;
  col: number;
  row: number;
}

interface EditorSnapshot {
  paintedTiles: Record<string, string>;
  paintedDebris: Record<string, string>;
  placedItems: PlacedMapItem[];
  removedObstacleIndices: number[];
  removedBuildingIndices: number[];
  removedCampIds: string[];
}

const EDITOR_MAP_STORAGE_KEY = 'olympus_lane_editor_map_v1';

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
const TILE_MODE_ITEMS = TERRAIN_ITEMS
  .filter((item) => item.id === 'grass0' || item.id === 'stone0')
  .map((item) => ({ ...item, label: item.id === 'stone0' ? 'Lane' : 'Grass' }));
const TERRAIN_SPRITE_IDS = new Set(
  TERRAIN_ITEMS.filter((item) => item.paletteKind === 'terrain').map((item) => item.id)
);
const SPRITE_COLLECTION_KEYS = new Set(SPRITE_COLLECTION.sprites.map((sprite) => sprite.key));

const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const DEFAULT_LAYER_SETTINGS: MapEditorLayerSettings = {
  tiles: {
    procedural: true,
    sprites: TERRAIN_ITEMS.map((item) => item.id),
    pattern: 'random',
    grass: {
      procedural: true,
      sprites: ['grass0', 'grass1', 'grass2'],
      pattern: 'random',
    },
    lane: {
      procedural: true,
      sprites: ['stone0', 'stone1'],
      pattern: 'chess',
    },
  },
  path: {
    width: DEFAULT_MAP_DATA.lane.halfWidth * 2,
    procedural: true,
    sprites: TERRAIN_ITEMS.filter((item) => item.paletteKind === 'terrain').map((item) => item.id),
    pattern: 'chess',
  },
  objects: {
    procedural: false,
    spreadCount: 12,
    unitTypes: UNIT_ITEMS.filter((item) => item.paletteKind !== 'building').map((item) => item.id),
    pattern: 'random',
  },
};

function getLayerSettings(mapData?: MapData | null): MapEditorLayerSettings {
  const getTerrainSettings = (
    kind: 'grass' | 'lane',
    defaults: MapTerrainTileLayerSettings
  ): MapTerrainTileLayerSettings => {
    const saved = mapData?.editorLayers?.tiles?.[kind];
    if (saved) return { ...saved, sprites: [...saved.sprites] };
    const legacy = mapData?.editorLayers?.tiles;
    if (legacy) {
      const groupIds = kind === 'grass' ? ['grass0', 'grass1', 'grass2'] : ['stone0', 'stone1'];
      return {
        ...defaults,
        procedural: legacy.procedural,
        sprites: legacy.sprites.filter((id) => groupIds.includes(id)),
        pattern: legacy.pattern,
      };
    }
    const character = kind === 'grass' ? 'g' : 'l';
    const legend = mapData?.terrainLegend.find((entry) => entry.character === character);
    if (legend) {
      return {
        procedural: legend.variants.length > 0,
        sprites: [legend.id, ...legend.variants],
        pattern: legend.pattern,
      };
    }
    return { ...defaults, sprites: [...defaults.sprites] };
  };
  return {
    tiles: {
      ...DEFAULT_LAYER_SETTINGS.tiles,
      ...mapData?.editorLayers?.tiles,
      sprites: [...(mapData?.editorLayers?.tiles.sprites ?? DEFAULT_LAYER_SETTINGS.tiles.sprites)],
      grass: getTerrainSettings('grass', DEFAULT_LAYER_SETTINGS.tiles.grass),
      lane: getTerrainSettings('lane', DEFAULT_LAYER_SETTINGS.tiles.lane),
    },
    path: {
      ...DEFAULT_LAYER_SETTINGS.path,
      width: mapData?.lane.halfWidth
        ? mapData.lane.halfWidth * 2
        : DEFAULT_LAYER_SETTINGS.path.width,
      ...mapData?.editorLayers?.path,
      sprites: [...(mapData?.editorLayers?.path.sprites ?? DEFAULT_LAYER_SETTINGS.path.sprites)],
    },
    objects: {
      ...DEFAULT_LAYER_SETTINGS.objects,
      ...mapData?.editorLayers?.objects,
      unitTypes: [...(mapData?.editorLayers?.objects.unitTypes ?? DEFAULT_LAYER_SETTINGS.objects.unitTypes)],
    },
  };
}

const EMPTY_SNAPSHOT: EditorSnapshot = {
  paintedTiles: {},
  paintedDebris: {},
  placedItems: [],
  removedObstacleIndices: [],
  removedBuildingIndices: [],
  removedCampIds: [],
};

function cloneSnapshot(s: EditorSnapshot): EditorSnapshot {
  return {
    paintedTiles: { ...s.paintedTiles },
    paintedDebris: { ...s.paintedDebris },
    placedItems: s.placedItems.map((p) => ({ ...p })),
    removedObstacleIndices: [...s.removedObstacleIndices],
    removedBuildingIndices: [...s.removedBuildingIndices],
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

function isPointInPolygon(px: number, py: number, pts: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function scatterObjectsAlongPath(
  path: MapPath,
  pathIndex: number,
  scatter: MapPathScatterSettings,
  pathWidth: number,
  worldW: number,
  worldH: number
): ProceduralMapObject[] {
  const unitTypes = scatter.unitTypes.filter((id) => UNIT_ITEMS.some((item) => item.id === id));
  const count = scatter.procedural ? Math.max(0, Math.min(100, Math.floor(scatter.spreadCount))) : 0;
  if (count === 0 || unitTypes.length === 0 || path.points.length === 0) return [];

  const hash = (a: number, b: number, c: number) => {
    const value = Math.sin((a + 1) * 127.1 + (b + 1) * 311.7 + (c + 1) * 74.7) * 43758.5453123;
    return value - Math.floor(value);
  };
  const clampX = (val: number) => Math.max(0, Math.min(worldW, Math.round(val)));
  const clampY = (val: number) => Math.max(0, Math.min(worldH, Math.round(val)));
  const pickUnitId = (index: number) => {
    const unitIndex =
      scatter.pattern === 'chess'
        ? index % unitTypes.length
        : Math.floor(hash(pathIndex, index, 1) * unitTypes.length);
    return unitTypes[unitIndex];
  };

  if (path.closed && path.points.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let twiceArea = 0;
    for (let i = 0; i < path.points.length; i++) {
      const curr = path.points[i];
      const next = path.points[(i + 1) % path.points.length];
      if (curr.x < minX) minX = curr.x;
      if (curr.x > maxX) maxX = curr.x;
      if (curr.y < minY) minY = curr.y;
      if (curr.y > maxY) maxY = curr.y;
      twiceArea += curr.x * next.y - next.x * curr.y;
    }
    const area = Math.abs(twiceArea) / 2;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);

    if (area >= 100) {
      if (scatter.pattern === 'chess') {
        const step = Math.max(28, Math.sqrt(area / Math.max(1, count * 1.25)));
        const insidePts: Array<{ x: number; y: number }> = [];
        for (let py = minY + step * 0.5; py <= maxY; py += step) {
          for (let px = minX + step * 0.5; px <= maxX; px += step) {
            if (isPointInPolygon(px, py, path.points)) {
              insidePts.push({ x: px, y: py });
            }
          }
        }
        if (insidePts.length > 0) {
          return Array.from({ length: count }, (_, index) => {
            const pt =
              insidePts.length >= count
                ? insidePts[Math.floor(((index + 0.5) * insidePts.length) / count)]
                : insidePts[index % insidePts.length];
            return {
              id: `procedural-${path.id}-${index}`,
              itemId: pickUnitId(index),
              x: clampX(pt.x),
              y: clampY(pt.y),
            };
          });
        }
      } else {
        const centroid = path.points.reduce(
          (acc, pt) => ({ x: acc.x + pt.x / path.points.length, y: acc.y + pt.y / path.points.length }),
          { x: 0, y: 0 }
        );
        return Array.from({ length: count }, (_, index) => {
          let chosenX = centroid.x;
          let chosenY = centroid.y;
          for (let attempt = 0; attempt < 48; attempt++) {
            const rx = minX + hash(pathIndex, index * 49 + attempt, 2) * spanX;
            const ry = minY + hash(pathIndex, index * 49 + attempt, 3) * spanY;
            if (isPointInPolygon(rx, ry, path.points)) {
              chosenX = rx;
              chosenY = ry;
              break;
            }
          }
          return {
            id: `procedural-${path.id}-${index}`,
            itemId: pickUnitId(index),
            x: clampX(chosenX),
            y: clampY(chosenY),
          };
        });
      }
    }
  }

  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; len: number }> = [];
  for (let i = 0; i + 1 < path.points.length; i++) {
    const a = path.points[i];
    const b = path.points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 0.5) segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, len });
  }
  if (path.closed && path.points.length >= 3) {
    const first = path.points[0];
    const last = path.points[path.points.length - 1];
    const len = Math.hypot(first.x - last.x, first.y - last.y);
    if (len > 0.5) segments.push({ x1: last.x, y1: last.y, x2: first.x, y2: first.y, len });
  }

  if (segments.length === 0) {
    const origin = path.points[0];
    const radiusMax = Math.max(24, pathWidth / 2);
    return Array.from({ length: count }, (_, index) => {
      const angle =
        scatter.pattern === 'chess'
          ? (index / count) * Math.PI * 2
          : hash(pathIndex, index, 4) * Math.PI * 2;
      const dist =
        scatter.pattern === 'chess'
          ? radiusMax * 0.65
          : (0.2 + 0.8 * hash(pathIndex, index, 5)) * radiusMax;
      return {
        id: `procedural-${path.id}-${index}`,
        itemId: pickUnitId(index),
        x: clampX(origin.x + Math.cos(angle) * dist),
        y: clampY(origin.y + Math.sin(angle) * dist),
      };
    });
  }

  const totalLength = segments.reduce((sum, seg) => sum + seg.len, 0);
  const maxHalf = Math.max(12, pathWidth / 2);
  return Array.from({ length: count }, (_, index) => {
    const posRand = hash(pathIndex, index, 6);
    const sideRand = hash(pathIndex, index, 7);
    const t =
      scatter.pattern === 'chess'
        ? (index + 1) / (count + 1)
        : Math.min(0.9999, (index + posRand * 0.8) / count);
    let remaining = t * totalLength;
    let activeSeg = segments[segments.length - 1];
    for (const seg of segments) {
      if (remaining <= seg.len) {
        activeSeg = seg;
        break;
      }
      remaining -= seg.len;
    }
    const localT = activeSeg.len > 0 ? remaining / activeSeg.len : 0;
    const dx = activeSeg.x2 - activeSeg.x1;
    const dy = activeSeg.y2 - activeSeg.y1;
    const normalX = -dy / activeSeg.len;
    const normalY = dx / activeSeg.len;
    const side =
      scatter.pattern === 'chess'
        ? index % 2 === 0
          ? 1
          : -1
        : sideRand < 0.5
          ? 1
          : -1;
    const offset =
      side *
      Math.min(
        maxHalf,
        scatter.pattern === 'chess' ? Math.min(72, maxHalf) : 16 + Math.round(posRand * Math.max(24, maxHalf - 16))
      );
    return {
      id: `procedural-${path.id}-${index}`,
      itemId: pickUnitId(index),
      x: clampX(activeSeg.x1 + dx * localT + normalX * offset),
      y: clampY(activeSeg.y1 + dy * localT + normalY * offset),
    };
  });
}

function getProceduralMapObjects(
  mapData: MapData,
  settings: MapEditorLayerSettings
): ProceduralMapObject[] {
  const paths = getMapPaths(mapData);
  const worldW = mapData.world.tilesX * mapData.world.cellSize;
  const worldH = mapData.world.tilesY * mapData.world.cellSize;
  const hasPerPathScatter = paths.some((path) => path.scatter !== undefined);

  if (hasPerPathScatter) {
    return paths.flatMap((path, pathIndex) =>
      path.scatter?.procedural
        ? scatterObjectsAlongPath(path, pathIndex, path.scatter, settings.path.width, worldW, worldH)
        : []
    );
  }

  if (!settings.objects.procedural) return [];
  const fallbackPath: MapPath = paths[0] ?? {
    id: 'mid-lane',
    name: 'Mid Lane',
    points: [mapData.lane.start, mapData.lane.end],
    closed: false,
  };
  return scatterObjectsAlongPath(fallbackPath, 0, settings.objects, settings.path.width, worldW, worldH);
}

function isValidMapData(raw: unknown): raw is MapData {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<MapData> & { structures?: MapData['structures'] };
  const buildings = candidate.buildings ?? candidate.structures;
  const layerSettings = candidate.editorLayers;
  const validPattern = (pattern: unknown) => pattern === 'random' || pattern === 'chess';
  const validTileSettings = (settings: unknown) =>
    settings === undefined ||
    (Boolean(settings) &&
      typeof settings === 'object' &&
      Array.isArray((settings as MapTerrainTileLayerSettings).sprites) &&
      typeof (settings as MapTerrainTileLayerSettings).procedural === 'boolean' &&
      validPattern((settings as MapTerrainTileLayerSettings).pattern));
  const validLayers =
    layerSettings === undefined ||
    (Array.isArray(layerSettings.tiles?.sprites) &&
      typeof layerSettings.tiles.procedural === 'boolean' &&
      validPattern(layerSettings.tiles.pattern) &&
      validTileSettings(layerSettings.tiles.grass) &&
      validTileSettings(layerSettings.tiles.lane) &&
      Array.isArray(layerSettings.path?.sprites) &&
      typeof layerSettings.path.width === 'number' &&
      layerSettings.path.width > 0 &&
      typeof layerSettings.path.procedural === 'boolean' &&
      validPattern(layerSettings.path.pattern) &&
      Array.isArray(layerSettings.objects?.unitTypes) &&
      typeof layerSettings.objects.procedural === 'boolean' &&
      Number.isFinite(layerSettings.objects.spreadCount) &&
      validPattern(layerSettings.objects.pattern));
  const validProceduralObjects =
    candidate.proceduralObjects === undefined ||
    (Array.isArray(candidate.proceduralObjects) &&
      candidate.proceduralObjects.every(
        (object) =>
          typeof object.id === 'string' &&
          typeof object.itemId === 'string' &&
          Number.isFinite(object.x) &&
          Number.isFinite(object.y)
      ));
  const validCustomSprites =
    candidate.customSprites === undefined ||
    (Boolean(candidate.customSprites) &&
      typeof candidate.customSprites === 'object' &&
      !Array.isArray(candidate.customSprites) &&
      Object.entries(candidate.customSprites).every(
        ([key, dataUrl]) =>
          SPRITE_COLLECTION_KEYS.has(key) &&
          typeof dataUrl === 'string' &&
          dataUrl.startsWith('data:image/png;base64,')
      ));
  const hasProps =
    (Array.isArray(candidate.props) &&
      candidate.props.every((row) => typeof row === 'string') &&
      Array.isArray(candidate.propsLegend)) ||
    Array.isArray(candidate.obstacles);
  const hasDebris =
    candidate.debris === undefined ||
    (Array.isArray(candidate.debris) &&
      candidate.debris.every((row) => typeof row === 'string') &&
      Array.isArray(candidate.debrisLegend));
  const validPaths =
    candidate.paths === undefined ||
    (Array.isArray(candidate.paths) &&
      candidate.paths.every(
        (path) =>
          Boolean(path) &&
          typeof path.id === 'string' &&
          typeof path.name === 'string' &&
          Array.isArray(path.points) &&
          path.points.every(
            (pt) => Boolean(pt) && Number.isFinite(pt.x) && Number.isFinite(pt.y)
          ) &&
          (path.closed === undefined || typeof path.closed === 'boolean') &&
          (path.scatter === undefined ||
            (Boolean(path.scatter) &&
              typeof path.scatter === 'object' &&
              typeof path.scatter.procedural === 'boolean' &&
              Number.isFinite(path.scatter.spreadCount) &&
              Array.isArray(path.scatter.unitTypes) &&
              validPattern(path.scatter.pattern)))
      ));
  return (
    typeof candidate.name === 'string' &&
    Array.isArray(candidate.terrain) &&
    candidate.terrain.length > 0 &&
    Array.isArray(candidate.terrainLegend) &&
    hasProps &&
    hasDebris &&
    Array.isArray(candidate.camps) &&
    validLayers &&
    validProceduralObjects &&
    validCustomSprites &&
    validPaths &&
    Boolean(buildings?.fountains?.blue) &&
    Boolean(buildings?.fountains?.red) &&
    Boolean(buildings?.towers?.blue) &&
    Boolean(buildings?.towers?.red) &&
    Boolean(buildings?.centerPlaza) &&
    Array.isArray(buildings?.landmarks ?? [])
  );
}

function syncLaneFromPaths(mapData: MapData, paths: MapPath[]): MapData {
  mapData.paths = paths;
  if (paths.length > 0 && paths[0].points.length > 0) {
    const first = paths[0].points[0];
    const last = paths[0].points[paths[0].points.length - 1];
    mapData.lane.start = { x: first.x, y: first.y };
    mapData.lane.end = { x: last.x, y: last.y };
  }
  return mapData;
}

function hydrateEditorMapData(mapData: MapData): MapData {
  const cloned = cloneMapData(mapData);
  cloned.obstacles = getMapObstacles(cloned);
  cloned.floorDebris = getMapDebris(cloned);
  cloned.paths = getMapPaths(cloned);
  return cloned;
}

function normalizeMapData(raw: unknown): MapData {
  let candidate = raw;
  if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
    const root = candidate as Record<string, unknown>;
    const state = root.state;
    if (state && typeof state === 'object' && !Array.isArray(state)) {
      candidate = (state as Record<string, unknown>).mapData;
    } else if (Array.isArray(root.saves)) {
      const savedMaps = root.saves
        .map((save) =>
          save && typeof save === 'object' && !Array.isArray(save)
            ? (save as Record<string, unknown>).state
            : undefined
        )
        .map((savedState) =>
          savedState && typeof savedState === 'object' && !Array.isArray(savedState)
            ? (savedState as Record<string, unknown>).mapData
            : undefined
        )
        .filter((mapData) => mapData !== undefined);
      if (savedMaps.length !== 1) {
        throw new Error('A save bundle must contain exactly one map to import.');
      }
      candidate = savedMaps[0];
    }
  }
  if (!isValidMapData(candidate)) throw new Error('File does not contain valid map data.');
  const source = candidate as Partial<MapData> & { structures?: MapData['structures'] };
  const buildings = source.buildings ?? source.structures;
  if (!buildings) throw new Error('Map is missing buildings data');
  const { structures: _legacyStructures, ...rest } = source;
  const legacyBuildingKinds = new Set([
    'goldMine',
    'forgeBuilding',
    'buildingWatchtower',
    'buildingBastion',
    'buildingMageTower',
  ]);
  const expandedObstacles = getMapObstacles(source as MapData);
  const expandedDebris = getMapDebris(source as MapData);
  const hasLandmarks = Array.isArray((buildings as Partial<MapBuildings>).landmarks);
  const legacyLandmarks = hasLandmarks
    ? (buildings as Partial<MapBuildings>).landmarks ?? []
    : expandedObstacles.filter((obstacle) => legacyBuildingKinds.has(obstacle.kind));
  const obstacles = hasLandmarks
    ? expandedObstacles
    : expandedObstacles.filter((obstacle) => !legacyBuildingKinds.has(obstacle.kind));
  return {
    ...rest,
    obstacles,
    floorDebris: expandedDebris,
    buildings: {
      ...buildings,
      landmarks: legacyLandmarks.map((building) => ({ ...building })),
    },
  } as MapData;
}

export const MapEditorMenu: React.FC<MapEditorMenuProps> = ({ onBack, onTestMap, initialMap }) => {
  const [baseMap, setBaseMap] = useState<MapData>(() =>
    hydrateEditorMapData(initialMap ?? DEFAULT_MAP_DATA)
  );
  const [activeTool, setActiveTool] = useState<EditorToolId>('brush');
  const [assetTab, setAssetTab] = useState<AssetTab>('terrain');
  const [unitTab, setUnitTab] = useState<UnitTab>('buildings');
  const [selectedBrushId, setSelectedBrushId] = useState<string>('grass0');
  const [showGrid, setShowGrid] = useState(true);
  const [mirrorSymmetry, setMirrorSymmetry] = useState(true);
  const [showLanePath, setShowLanePath] = useState(true);
  const [hidePathLines, setHidePathLines] = useState(false);
  const [showPathRegions, setShowPathRegions] = useState(true);
  const [selectedLayerMode, setSelectedLayerMode] = useState<EditorLayerMode>('tiles');
  const [editorMode, setEditorMode] = useState<EditorMode>('tiles');
  const [editorPanel, setEditorPanel] = useState<EditorPanel>(null);
  const [inGameMaps, setInGameMaps] = useState<InGameMapEntry[]>(() => getInGameMaps());
  const [saveMapName, setSaveMapName] = useState('');
  const [saveMapError, setSaveMapError] = useState('');
  const [objectOverrides, setObjectOverrides] = useState<
    Record<string, { label: string; radius: number; drawSize: number }>
  >({});
  const [objectEditorItemId, setObjectEditorItemId] = useState('roTree');
  const [customSprites, setCustomSprites] = useState<Record<string, string>>(() => ({
    ...initialMap?.customSprites,
  }));
  const [selectedImageSpriteKey, setSelectedImageSpriteKey] = useState(
    SPRITE_COLLECTION.sprites[0]?.key ?? 'roTree'
  );
  const [imageSpriteSearch, setImageSpriteSearch] = useState('');
  const [imageColor, setImageColor] = useState('#f4d35e');
  const [imageColorInput, setImageColorInput] = useState('#f4d35e');
  const [imageReady, setImageReady] = useState(false);
  const [imageReloadNonce, setImageReloadNonce] = useState(0);
  const [hoverImagePixel, setHoverImagePixel] = useState<{ x: number; y: number } | null>(null);
  const [inspectedPixel, setInspectedPixel] = useState<{
    x: number;
    y: number;
    color: string;
    alpha: number;
  } | null>(null);
  const [actionRows, setActionRows] = useState([
    { event: 'Map starts', condition: 'Always', action: 'Show message' },
  ]);
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [selectedLayerKey, setSelectedLayerKey] = useState<LayerKey>('terrain');
  const [layerSettings, setLayerSettings] = useState<MapEditorLayerSettings>(() =>
    getLayerSettings(initialMap ?? DEFAULT_MAP_DATA)
  );
  const [zoomIndex, setZoomIndex] = useState(2); // 100%
  const [layersVisible, setLayersVisible] = useState<Record<LayerKey, boolean>>({
    terrain: true,
    terrainLane: true,
    lane: true,
    obstacles: true,
    buildings: true,
    camps: true,
  });
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number; col: number; row: number } | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<SelectedMapEntity>(() => ({
    source: 'structure',
    title: initialMap?.name ?? 'Center Plaza',
    kind: initialMap ? 'Loaded Map' : 'Lane Objective Hub',
    behavior: initialMap ? 'Returned from map test' : 'Map landmark',
    x: initialMap?.buildings.centerPlaza.x ?? DEFAULT_MAP_DATA.buildings.centerPlaza.x,
    y: initialMap?.buildings.centerPlaza.y ?? DEFAULT_MAP_DATA.buildings.centerPlaza.y,
    radius: 190,
    spriteKey: 'stone0',
  }));
  const [boxSelectedEntities, setBoxSelectedEntities] = useState<SelectedMapEntity[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [selectedTileArea, setSelectedTileArea] = useState<{
    col1: number;
    row1: number;
    col2: number;
    row2: number;
  } | null>(null);
  const [imageSelectionBox, setImageSelectionBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [selectedPixelArea, setSelectedPixelArea] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const [snapshot, setSnapshot] = useState<EditorSnapshot>(EMPTY_SNAPSHOT);
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const [imageUndoStack, setImageUndoStack] = useState<
    Array<{ spriteKey: string; customSprites: Record<string, string> }>
  >([]);
  const [imageRedoStack, setImageRedoStack] = useState<
    Array<{ spriteKey: string; customSprites: Record<string, string> }>
  >([]);
  const isPaintingRef = useRef(false);
  const strokePaintedKeysRef = useRef<Set<string>>(new Set());
  const selectionDragRef = useRef<SelectionDrag | null>(null);
  const imageSelectionDragRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageStrokeDirtyRef = useRef(false);
  const latestCustomSpritesRef = useRef(customSprites);
  latestCustomSpritesRef.current = customSprites;
  const viewportMainRef = useRef<HTMLElement | null>(null);
  const viewportScrollRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 720, h: 520 });

  const [statusMessage, setStatusMessage] = useState<string>(
    'Paint Terrain tiles, place Props or Units, or Save / Load / Test your map.'
  );
  const selectedImageSprite = SPRITE_COLLECTION.sprites.find(
    (sprite) => sprite.key === selectedImageSpriteKey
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

  useEffect(() => {
    const el = viewportMainRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1 : -1;
      setZoomIndex((current) => {
        const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, current + delta));
        if (next !== current) {
          setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
        }
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (editorMode !== 'image' || !selectedImageSprite) return;
    const canvas = imageCanvasRef.current;
    if (!canvas) return;
    setImageReady(false);
    imageStrokeDirtyRef.current = false;
    imageSelectionDragRef.current = null;
    setImageSelectionBox(null);
    setSelectedPixelArea(null);
    setHoverImagePixel(null);
    setInspectedPixel(null);
    canvas.width = selectedImageSprite.w;
    canvas.height = selectedImageSprite.h;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not open sprite: canvas rendering is unavailable.');
      return;
    }

    const image = new Image();
    image.onload = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setImageReady(true);
    };
    image.onerror = () => {
      setImageReady(false);
      setStatusMessage(`Could not load sprite "${selectedImageSprite.key}".`);
    };
    image.src =
      latestCustomSpritesRef.current[selectedImageSprite.key] ??
      getSpriteDataUrl(selectedImageSprite.key);

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [editorMode, selectedImageSprite, imageReloadNonce]);

  const zoom = ZOOM_LEVELS[zoomIndex];

  const { imageDisplayW, imageDisplayH } = useMemo(() => {
    if (!selectedImageSprite) return { imageDisplayW: 256, imageDisplayH: 256 };
    const pad = 40;
    const availW = Math.max(160, viewportSize.w - pad);
    const availH = Math.max(140, viewportSize.h - pad);
    const baseFit = Math.min(availW / selectedImageSprite.w, availH / selectedImageSprite.h);
    const baseScale = Math.max(1, Math.min(12, baseFit * 0.75));
    return {
      imageDisplayW: Math.max(32, Math.round(selectedImageSprite.w * baseScale * zoom)),
      imageDisplayH: Math.max(32, Math.round(selectedImageSprite.h * baseScale * zoom)),
    };
  }, [selectedImageSprite, viewportSize, zoom]);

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
    () => {
      const item = ALL_PALETTE_ITEMS.find((candidate) => candidate.id === selectedBrushId) ?? TERRAIN_ITEMS[0];
      return editorMode === 'tiles' && item.paletteKind === 'terrain'
        ? { ...item, label: item.id.startsWith('stone') ? 'Lane' : 'Grass' }
        : item;
    },
    [editorMode, selectedBrushId]
  );

  const grassTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'grass'), []);
  const stoneTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'stone'), []);
  const visibleUnitItems = useMemo(
    () => {
      if (editorMode === 'objects') {
        if (unitTab === 'props') return PROP_ITEMS;
        return UNIT_ITEMS.filter((item) => item.unitTab === unitTab);
      }
      if (selectedLayerKey === 'obstacles') return PROP_ITEMS;
      if (selectedLayerKey === 'buildings') {
        return UNIT_ITEMS.filter((item) => item.paletteKind === 'building');
      }
      if (selectedLayerKey === 'camps') {
        return UNIT_ITEMS.filter((item) => item.paletteKind === 'neutral');
      }
      return UNIT_ITEMS.filter((item) => item.unitTab === unitTab && item.paletteKind !== 'building');
    },
    [editorMode, selectedLayerKey, unitTab]
  );
  const proceduralObjects = useMemo(
    () => getProceduralMapObjects(baseMap, layerSettings),
    [baseMap, layerSettings]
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

  const mapPaths = useMemo(() => getMapPaths(baseMap), [baseMap]);
  const selectedPathObj = useMemo(
    () => (selectedPathId ? mapPaths.find((p) => p.id === selectedPathId) ?? null : null),
    [mapPaths, selectedPathId]
  );
  const activePathScatter = useMemo<MapPathScatterSettings>(() => {
    if (!selectedPathObj) return layerSettings.objects;
    if (selectedPathObj.scatter) return selectedPathObj.scatter;
    const hasPerPathScatter = mapPaths.some((p) => p.scatter !== undefined);
    if (!hasPerPathScatter && mapPaths[0]?.id === selectedPathObj.id && layerSettings.objects.procedural) {
      return layerSettings.objects;
    }
    return {
      procedural: false,
      spreadCount: layerSettings.objects.spreadCount,
      unitTypes: [...layerSettings.objects.unitTypes],
      pattern: layerSettings.objects.pattern,
    };
  }, [selectedPathObj, mapPaths, layerSettings.objects]);

  const updateSelectedPathScatter = (
    updater: (current: MapPathScatterSettings) => MapPathScatterSettings
  ) => {
    if (!selectedPathObj) return;
    const targetPathId = selectedPathObj.id;
    const nextScatter = updater({
      ...activePathScatter,
      unitTypes: [...activePathScatter.unitTypes],
    });
    setBaseMap((current) => {
      const next = cloneMapData(current);
      const currentPaths = getMapPaths(next);
      const hasPerPathScatter = currentPaths.some((p) => p.scatter !== undefined);
      const nextPaths = currentPaths.map((p, idx) => {
        if (p.id === targetPathId) {
          return {
            ...p,
            scatter: {
              ...nextScatter,
              unitTypes: [...nextScatter.unitTypes],
            },
          };
        }
        if (
          !hasPerPathScatter &&
          idx === 0 &&
          layerSettings.objects.procedural &&
          p.scatter === undefined
        ) {
          return {
            ...p,
            scatter: {
              ...layerSettings.objects,
              unitTypes: [...layerSettings.objects.unitTypes],
            },
          };
        }
        return p;
      });
      return syncLaneFromPaths(next, nextPaths);
    });
    setLayerSettings((current) => ({
      ...current,
      objects: {
        ...nextScatter,
        unitTypes: [...nextScatter.unitTypes],
      },
    }));
  };

  const layerDefs = useMemo<Array<{ key: LayerKey; label: string; countLabel: string }>>(
    () => [
      { key: 'terrain', label: 'Grass', countLabel: `${WORLD_TILES_X}×${WORLD_TILES_Y}` },
      { key: 'terrainLane', label: 'Lane', countLabel: `${baseStoneCells.length} tiles` },
      { key: 'lane', label: 'Path', countLabel: `${mapPaths.length} path${mapPaths.length === 1 ? '' : 's'}` },
      {
        key: 'obstacles',
        label: 'Props & Ruins',
        countLabel: `${(baseMap.obstacles ?? []).length - snapshot.removedObstacleIndices.length + snapshot.placedItems.filter((p) => p.paletteKind === 'prop').length}`,
      },
      {
        key: 'buildings',
        label: 'Buildings',
        countLabel: `${baseMap.buildings.landmarks.length - snapshot.removedBuildingIndices.length + 6 + snapshot.placedItems.filter((p) => p.paletteKind === 'building').length}`,
      },
      {
        key: 'camps',
        label: 'Units & Camps',
        countLabel: `${baseMap.camps.length - snapshot.removedCampIds.length + snapshot.placedItems.filter((p) => p.paletteKind !== 'prop' && p.paletteKind !== 'building').length}`,
      },
    ],
    [baseMap, snapshot]
  );
  const visibleLayerDefs = layerDefs;
  const isLayerEditable = (key: LayerKey) => {
    if (editorMode === 'image') return false;
    if (editorMode === 'tiles') return key === 'terrain' || key === 'terrainLane';
    if (editorMode === 'paths') return key === 'lane';
    return key === 'obstacles' || key === 'buildings' || key === 'camps';
  };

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
    Object.assign(urls, customSprites);
    return urls;
  }, [customSprites]);

  const getEditorSpriteDimensions = (
    spriteKey: string,
    fallback?: { width: number; height: number }
  ) => {
    const item = ALL_PALETTE_ITEMS.find((candidate) => candidate.spriteKey === spriteKey);
    const dimensions =
      baseMap.propDrawSizes[spriteKey] ??
      fallback ?? {
        width: item?.drawSize ?? 48,
        height: item?.drawSize ?? 48,
      };
    return dimensions;
  };

  const renderMapSprite = (
    spriteKey: string,
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    pointerEvents: React.SVGProps<SVGImageElement>['pointerEvents'] = 'all'
  ) => {
    const url = tileSpriteUrls[spriteKey];
    if (!url) return null;
    return (
      <image
        key={key}
        href={url}
        x={x - width / 2}
        y={y - height / 2}
        width={width}
        height={height}
        preserveAspectRatio="none"
        pointerEvents={pointerEvents}
      />
    );
  };

  const buildEditedMapData = (): MapData => {
    const out = cloneMapData(baseMap);
    out.customSprites = Object.keys(customSprites).length ? { ...customSprites } : undefined;
    out.editorLayers = {
      tiles: {
        ...layerSettings.tiles,
        procedural: layerSettings.tiles.grass.procedural,
        pattern: layerSettings.tiles.grass.pattern,
        sprites: [
          ...new Set([
            ...layerSettings.tiles.sprites.filter((id) => !TERRAIN_SPRITE_IDS.has(id)),
            ...layerSettings.tiles.grass.sprites,
            ...layerSettings.tiles.lane.sprites,
          ]),
        ],
        grass: {
          ...layerSettings.tiles.grass,
          sprites: [...layerSettings.tiles.grass.sprites],
        },
        lane: {
          ...layerSettings.tiles.lane,
          sprites: [...layerSettings.tiles.lane.sprites],
        },
      },
      path: { ...layerSettings.path, sprites: [...layerSettings.path.sprites] },
      objects: { ...layerSettings.objects, unitTypes: [...layerSettings.objects.unitTypes] },
    };
    syncLaneFromPaths(out, getMapPaths(baseMap));
    out.lane.halfWidth = layerSettings.path.width / 2;
    out.proceduralObjects = getProceduralMapObjects(out, layerSettings);
    for (const [itemId, override] of Object.entries(objectOverrides)) {
      out.propDrawSizes[itemId] = { width: override.drawSize, height: override.drawSize };
    }
    out.terrainLegend = out.terrainLegend.map((entry) => {
      const terrainSettings =
        entry.character === 'l' ? layerSettings.tiles.lane : layerSettings.tiles.grass;
      const group = entry.character === 'l' ? 'stone' : 'grass';
      const fallbackSprite = TERRAIN_ITEMS.find((item) => item.group === group)?.id ?? entry.id;
      const variants = terrainSettings.sprites.filter((sprite) =>
        TERRAIN_SPRITE_IDS.has(sprite)
      );
      const enabledSprites = variants.length > 0 ? variants : [fallbackSprite];
      return {
        ...entry,
        id: enabledSprites[0],
        variants: terrainSettings.procedural ? enabledSprites.slice(1) : [],
        pattern: terrainSettings.pattern,
      };
    });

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
    const mergedObstacles = (out.obstacles ?? []).filter((_, idx) => !removedObsSet.has(idx));
    const removedBuildingsSet = new Set(snapshot.removedBuildingIndices);
    out.buildings.landmarks = out.buildings.landmarks.filter((_, idx) => !removedBuildingsSet.has(idx));

    for (const placed of snapshot.placedItems) {
      if (placed.itemId === 'fountainblue' || placed.itemId === 'fountainred') {
        const team = placed.itemId === 'fountainblue' ? 'blue' : 'red';
        out.buildings.fountains[team].x = placed.x;
        out.buildings.fountains[team].y = placed.y;
      } else if (placed.itemId === 'towerblue' || placed.itemId === 'towerred') {
        const team = placed.itemId === 'towerblue' ? 'blue' : 'red';
        out.buildings.towers[team].x = placed.x;
        out.buildings.towers[team].y = placed.y;
      } else if (placed.itemId === 'forgeblue' || placed.itemId === 'forgered') {
        const team = placed.itemId === 'forgeblue' ? 'blue' : 'red';
        out.buildings.forges[team].x = placed.x;
        out.buildings.forges[team].y = placed.y;
      } else if (placed.paletteKind === 'prop' && placed.itemId !== 'spawn_marker') {
        mergedObstacles.push({
          kind: placed.itemId as Obstacle['kind'],
          x: placed.x,
          y: placed.y,
          radius: placed.radius,
          blocksPathfinding: placed.blocksPathfinding,
        });
      } else if (placed.paletteKind === 'building' && placed.itemId !== 'spawn_marker') {
        out.buildings.landmarks.push({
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
    out.proceduralObjects.push(
      ...snapshot.placedItems
        .filter((placed) => placed.paletteKind === 'hero' || placed.paletteKind === 'minion')
        .map(({ id, itemId, x, y }) => ({ id, itemId, x, y }))
    );

    const encodedProps = encodeMapProps(mergedObstacles, out.world, out.propsLegend);
    out.props = encodedProps.props;
    out.propsLegend = encodedProps.propsLegend;
    delete out.obstacles;

    // 3) Merge floor debris and encode as string grid + legend
    const debrisByTile = new Map<string, FloorDebris>();
    for (const fd of out.floorDebris ?? []) {
      const c = Math.max(0, Math.min(out.world.tilesX - 1, Math.floor(fd.x / CELL_SIZE)));
      const r = Math.max(0, Math.min(out.world.tilesY - 1, Math.floor(fd.y / CELL_SIZE)));
      debrisByTile.set(`${c},${r}`, fd);
    }
    for (const [key, debrisKind] of Object.entries(snapshot.paintedDebris)) {
      if (!debrisKind) {
        debrisByTile.delete(key);
        continue;
      }
      const [colStr, rowStr] = key.split(',');
      const c = Number(colStr);
      const r = Number(rowStr);
      debrisByTile.set(key, {
        kind: debrisKind as FloorDebris['kind'],
        x: c * CELL_SIZE + CELL_SIZE / 2,
        y: r * CELL_SIZE + CELL_SIZE / 2,
        size: 20,
      });
    }
    const encodedDebris = encodeMapDebris(
      Array.from(debrisByTile.values()),
      out.world,
      out.debrisLegend
    );
    out.debris = encodedDebris.debris;
    out.debrisLegend = encodedDebris.debrisLegend;
    delete out.floorDebris;

    // 4) Remove deleted camps
    const removedCampSet = new Set(snapshot.removedCampIds);
    out.camps = out.camps.filter((c) => !removedCampSet.has(c.id));

    return out;
  };

  const loadMapIntoEditor = (mapData: MapData, status: string) => {
    const hydrated = hydrateEditorMapData(mapData);
    setBaseMap(hydrated);
    setLayerSettings(getLayerSettings(hydrated));
    latestCustomSpritesRef.current = { ...hydrated.customSprites };
    setCustomSprites({ ...hydrated.customSprites });
    setImageReloadNonce((n) => n + 1);
    setSnapshot(EMPTY_SNAPSHOT);
    setUndoStack([]);
    setRedoStack([]);
    setImageUndoStack([]);
    setImageRedoStack([]);
    setSelectedTileArea(null);
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    imageSelectionDragRef.current = null;
    selectionDragRef.current = null;
    setSelectionBox(null);
    setSelectedPathId(null);
    setBoxSelectedEntities([]);
    setSelectedEntity({
      source: 'structure',
      title: hydrated.name,
      kind: 'Loaded Map',
      behavior: 'Map JSON loaded',
      x: hydrated.buildings.centerPlaza.x,
      y: hydrated.buildings.centerPlaza.y,
      radius: 190,
      spriteKey: 'ui_icon_map',
    });
    setStatusMessage(status);
  };

  const handleOpenInGameMapDialog = () => {
    setInGameMaps(getInGameMaps());
    setEditorPanel('openMap');
  };

  const handleLoadInGameMap = (entry: InGameMapEntry) => {
    loadMapIntoEditor(entry.mapData, `Opened in-game map "${entry.mapData.name}".`);
    setEditorPanel(null);
  };

  const handleDeleteInGameCustomMap = (mapId: string, mapName: string) => {
    const nextMaps = deleteCustomInGameMap(mapId);
    setInGameMaps(nextMaps);
    setStatusMessage(`Deleted saved map "${mapName}".`);
  };

  const handleOpenSaveMapDialog = () => {
    setInGameMaps(getInGameMaps());
    setSaveMapName(baseMap.name || 'Custom Map');
    setSaveMapError('');
    setEditorPanel('saveMap');
  };

  const handleConfirmSaveInGame = (event?: React.FormEvent) => {
    event?.preventDefault();
    const edited = buildEditedMapData();
    const res = saveCustomInGameMap(edited, saveMapName, baseMap.id);
    if (!res.ok || !res.savedMap) {
      setSaveMapError(res.error || 'Could not save map.');
      return;
    }
    if (res.maps) setInGameMaps(res.maps);
    loadMapIntoEditor(res.savedMap, `Saved "${res.savedMap.name}" to in-game maps.`);
    setEditorPanel(null);
  };

  const handleExportMap = () => {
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
    setStatusMessage(`Exported ${edited.id || 'olympus-lane'}-map.json.`);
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
      const normalized = normalizeMapData(parsed);
      loadMapIntoEditor(normalized, `Loaded map "${normalized.name}" from ${file.name}.`);
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? `Could not load map JSON: ${error.message}` : 'Could not load map JSON.'
      );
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
    if (editorMode === 'image') {
      if (imageUndoStack.length === 0) {
        setStatusMessage('Nothing left to undo.');
        return;
      }
      const previous = imageUndoStack[imageUndoStack.length - 1];
      const currentCustomSprites = { ...latestCustomSpritesRef.current };
      setImageRedoStack((prev) => [
        ...prev,
        { spriteKey: previous.spriteKey, customSprites: currentCustomSprites },
      ]);
      setImageUndoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = previous.customSprites;
      setCustomSprites(previous.customSprites);
      setSelectedImageSpriteKey(previous.spriteKey);
      setImageReloadNonce((n) => n + 1);
      setStatusMessage(`Undid image edit on "${previous.spriteKey}".`);
      return;
    }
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
    if (editorMode === 'image') {
      if (imageRedoStack.length === 0) {
        setStatusMessage('Nothing left to redo.');
        return;
      }
      const restored = imageRedoStack[imageRedoStack.length - 1];
      const currentCustomSprites = { ...latestCustomSpritesRef.current };
      setImageUndoStack((prev) => [
        ...prev,
        { spriteKey: restored.spriteKey, customSprites: currentCustomSprites },
      ]);
      setImageRedoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = restored.customSprites;
      setCustomSprites(restored.customSprites);
      setSelectedImageSpriteKey(restored.spriteKey);
      setImageReloadNonce((n) => n + 1);
      setStatusMessage(`Redid image edit on "${restored.spriteKey}".`);
      return;
    }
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

  const undoHandlerRef = useRef(handleUndo);
  undoHandlerRef.current = handleUndo;
  const redoHandlerRef = useRef(handleRedo);
  redoHandlerRef.current = handleRedo;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editorPanel !== null) return;
      if (!event.ctrlKey && !event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undoHandlerRef.current();
      } else if ((key === 'y' && !event.shiftKey) || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        redoHandlerRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorPanel]);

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

  const toggleLayer = (key: LayerKey) => {
    setLayersVisible((prev) => {
      const next = !prev[key];
      setStatusMessage(`${next ? 'Shown' : 'Hidden'} layer: ${layerDefs.find((l) => l.key === key)?.label}`);
      return { ...prev, [key]: next };
    });
  };

  const selectEditorMode = (mode: EditorMode) => {
    setEditorMode(mode);
    setSelectedPathId(null);
    setSelectedTileArea(null);
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    imageSelectionDragRef.current = null;
    selectionDragRef.current = null;
    setSelectionBox(null);
    setBoxSelectedEntities([]);
    if (mode === 'image') {
      setActiveTool('brush');
      setStatusMessage('Image mode selected. All sprite edits auto-save to this map.');
      return;
    }
    setActiveTool('select');
    if (mode === 'tiles') {
      setSelectedLayerMode('tiles');
      setSelectedLayerKey('terrain');
      setSelectedBrushId('grass0');
      setAssetTab('terrain');
      setSelectedEntity({
        source: 'none',
        title: 'Tiles Mode',
        kind: 'Terrain Selection',
        behavior: 'Click a tile or drag a rectangle to select tiles',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'grass0',
      });
    } else if (mode === 'paths') {
      setSelectedLayerMode('path');
      setSelectedLayerKey('lane');
      setSelectedBrushId('stone0');
      setSelectedEntity({
        source: 'none',
        title: 'Paths Mode',
        kind: 'Path Selection',
        behavior: 'Select lane points or edit path waypoints',
        x: 0,
        y: 0,
        radius: 18,
        spriteKey: 'ui_icon_path',
      });
    } else {
      setSelectedLayerMode('objects');
      setSelectedLayerKey('obstacles');
      setSelectedBrushId('roTree');
      setUnitTab('props');
      setSelectedEntity({
        source: 'none',
        title: 'Object Mode',
        kind: 'Object Selection',
        behavior: 'Click or drag a box to select props, units, and buildings',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'roTree',
      });
    }
    setStatusMessage(
      mode === 'objects'
        ? 'Object mode selected.'
        : `${mode[0].toUpperCase()}${mode.slice(1)} mode selected.`
    );
  };

  const selectLayer = (key: LayerKey) => {
    setSelectedLayerKey(key);
    setSelectedPathId(null);
    setSelectedTileArea(null);
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    imageSelectionDragRef.current = null;
    selectionDragRef.current = null;
    setSelectionBox(null);
    if (key === 'terrain' || key === 'terrainLane') {
      setEditorMode('tiles');
      setSelectedLayerMode('tiles');
      setSelectedBrushId(key === 'terrainLane' ? 'stone0' : 'grass0');
      setActiveTool('brush');
      setAssetTab('terrain');
    } else if (key === 'lane') {
      setEditorMode('paths');
      setSelectedLayerMode('path');
      setSelectedBrushId('stone0');
      setActiveTool('select');
      setUnitTab('heroes');
    } else {
      setEditorMode('objects');
      setSelectedLayerMode('objects');
      setActiveTool('add');
      setUnitTab(key === 'obstacles' ? 'props' : key === 'buildings' ? 'buildings' : 'neutrals');
      setSelectedBrushId(key === 'obstacles' ? 'roTree' : key === 'buildings' ? 'buildingWatchtower' : 'creep_wolf');
    }
    setBoxSelectedEntities([]);
    setStatusMessage(`Selected ${layerDefs.find((layer) => layer.key === key)?.label} layer.`);
  };

  const updateSelectedProperty = (
    property: 'x' | 'y' | 'radius' | 'blocksPathfinding',
    value: number | boolean
  ) => {
    setSelectedEntity((current) => ({
      ...current,
      [property]: value,
    }));

    if (property === 'blocksPathfinding' && typeof value === 'boolean') {
      if (selectedEntity.source === 'placed' && selectedEntity.id) {
        const next = cloneSnapshot(snapshot);
        next.placedItems = next.placedItems.map((item) =>
          item.id === selectedEntity.id ? { ...item, blocksPathfinding: value } : item
        );
        commitSnapshot(next);
      } else if (
        (selectedEntity.source === 'obstacle' || selectedEntity.source === 'building') &&
        selectedEntity.id
      ) {
        const index = Number(selectedEntity.id);
        setBaseMap((current) => {
          const next = cloneMapData(current);
          const collection =
            selectedEntity.source === 'obstacle'
              ? next.obstacles ?? (next.obstacles = [])
              : next.buildings.landmarks;
          if (collection[index]) collection[index] = { ...collection[index], blocksPathfinding: value };
          return next;
        });
      }
      return;
    }

    if (typeof value !== 'number') return;
    const boundedValue =
      property === 'radius'
        ? Math.max(1, Math.min(500, value))
        : Math.max(0, Math.min(property === 'x' ? WORLD_WIDTH : WORLD_HEIGHT, value));
    setSelectedEntity((current) => ({ ...current, [property]: boundedValue }));

    if (selectedEntity.source === 'placed' && selectedEntity.id) {
      const next = cloneSnapshot(snapshot);
      next.placedItems = next.placedItems.map((item) =>
        item.id === selectedEntity.id ? { ...item, [property]: boundedValue } : item
      );
      commitSnapshot(next);
      return;
    }

    if (selectedEntity.source === 'pathPoint' && selectedEntity.id && (property === 'x' || property === 'y')) {
      const sep = selectedEntity.id.lastIndexOf(':');
      const pathId = sep > 0 ? selectedEntity.id.slice(0, sep) : '';
      const pointIndex = sep > 0 ? Number(selectedEntity.id.slice(sep + 1)) : -1;
      if (pathId && Number.isInteger(pointIndex) && pointIndex >= 0) {
        setBaseMap((current) => {
          const next = cloneMapData(current);
          const nextPaths = getMapPaths(next).map((path) => {
            if (path.id !== pathId || !path.points[pointIndex]) return path;
            const nextPoints = path.points.map((pt, idx) =>
              idx === pointIndex ? { ...pt, [property]: boundedValue } : pt
            );
            return { ...path, points: nextPoints };
          });
          return syncLaneFromPaths(next, nextPaths);
        });
      }
      return;
    }

    const selectedId = selectedEntity.id;
    if (!selectedId) {
      if (
        selectedEntity.source === 'structure' &&
        (property === 'x' || property === 'y')
      ) {
        setBaseMap((current) => {
          const next = cloneMapData(current);
          next.buildings.centerPlaza[property] = boundedValue;
          return next;
        });
      }
      return;
    }
    const index = Number(selectedId);
    setBaseMap((current) => {
      const next = cloneMapData(current);
      if (selectedEntity.source === 'obstacle' && next.obstacles?.[index]) {
        next.obstacles[index] = { ...next.obstacles[index], [property]: boundedValue };
      } else if (selectedEntity.source === 'building' && next.buildings.landmarks[index]) {
        next.buildings.landmarks[index] = { ...next.buildings.landmarks[index], [property]: boundedValue };
      } else if (
        selectedEntity.source === 'camp' &&
        (property === 'x' || property === 'y')
      ) {
        next.camps = next.camps.map((camp) =>
          camp.id === selectedId ? { ...camp, [property]: boundedValue } : camp
        );
      } else if (selectedEntity.source === 'structure') {
        const [part, team] = selectedId.split('-');
        if (
          (part === 'fountain' || part === 'forge' || part === 'tower') &&
          (team === 'blue' || team === 'red')
        ) {
          const collection =
            part === 'fountain'
              ? next.buildings.fountains
              : part === 'forge'
                ? next.buildings.forges
                : next.buildings.towers;
          if (property === 'x' || property === 'y') {
            collection[team][property] = boundedValue;
          } else if (property === 'radius') {
            collection[team].radius = boundedValue;
          }
        }
      }
      return next;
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

  const baseDebrisByTile = useMemo(() => {
    const map = new Map<string, string>();
    for (const fd of baseMap.floorDebris ?? []) {
      const c = Math.max(0, Math.min(WORLD_TILES_X - 1, Math.floor(fd.x / CELL_SIZE)));
      const r = Math.max(0, Math.min(WORLD_TILES_Y - 1, Math.floor(fd.y / CELL_SIZE)));
      map.set(`${c},${r}`, fd.kind);
    }
    return map;
  }, [baseMap.floorDebris]);

  const effectiveDebrisByTile = useMemo(() => {
    const map = new Map(baseDebrisByTile);
    for (const [key, value] of Object.entries(snapshot.paintedDebris)) {
      if (!value) map.delete(key);
      else map.set(key, value);
    }
    return map;
  }, [baseDebrisByTile, snapshot.paintedDebris]);

  const inspectTile = (col: number, row: number) => {
    const key = `${col},${row}`;
    const tileId = snapshot.paintedTiles[key] ?? getDefaultTileKindFromMap(baseMap, col, row);
    const debrisId = effectiveDebrisByTile.get(key);
    setBoxSelectedEntities([]);
    setSelectedEntity({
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
    });
    setStatusMessage(`Inspected tile (${col}, ${row}) [${tileId}].`);
  };

  const updateSelectedTile = (itemId: string) => {
    if (selectedEntity.source !== 'tile' || !selectedEntity.id) return;
    const next = cloneSnapshot(snapshot);
    next.paintedTiles[selectedEntity.id] = itemId;
    commitSnapshot(next);
    const item = TERRAIN_ITEMS.find((candidate) => candidate.id === itemId) ?? TERRAIN_ITEMS[0];
    setSelectedEntity((current) => ({
      ...current,
      title: `Tile (${selectedEntity.id})`,
      kind: `Terrain (${item.id})`,
      spriteKey: item.spriteKey,
    }));
    setStatusMessage(`Set tile ${selectedEntity.id} to ${item.label}.`);
  };

  const selectPaletteItem = (item: PaletteItem) => {
    if (selectedLayerKey === 'lane' && item.paletteKind === 'terrain') {
      const included = !layerSettings.path.sprites.includes(item.id);
      toggleLayerSprite('path', item.id);
      setStatusMessage(
        `${included ? 'Added' : 'Removed'} ${item.label} ${included ? 'to' : 'from'} path paint.`
      );
      return;
    }

    if (
      selectedLayerKey === 'lane' &&
      item.paletteKind !== 'terrain' &&
      item.paletteKind !== 'debris'
    ) {
      if (!selectedPathObj) return;
      const alreadyIncluded = activePathScatter.unitTypes.includes(item.id);
      updateSelectedPathScatter((current) => ({
        ...current,
        procedural: alreadyIncluded ? current.procedural : true,
        unitTypes: alreadyIncluded
          ? current.unitTypes.filter((id) => id !== item.id)
          : [...current.unitTypes, item.id],
      }));
      setStatusMessage(
        `${alreadyIncluded ? 'Removed' : 'Added'} ${
          item.label
        } ${alreadyIncluded ? 'from' : 'to'} ${selectedPathObj.name} scatter.`
      );
      return;
    }

    setSelectedBrushId(item.id);
    if (item.assetTab) setAssetTab(item.assetTab);
    if (item.unitTab) setUnitTab(item.unitTab);
    if (item.paletteKind !== 'terrain' && item.paletteKind !== 'debris') {
      setObjectEditorItemId(item.id);
      setActiveTool('add');
    } else {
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

    if (pushHistory) {
      commitSnapshot(next);
    } else {
      setSnapshot(next);
    }

    setSelectedEntity({
      id: tileKey,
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

      const tileId = selectedLayerKey === 'terrainLane' ? 'stone0' : 'grass0';
      next.paintedTiles[k] = tileId;
      if (mirrorSymmetry) {
        next.paintedTiles[`${WORLD_TILES_X - 1 - c},${WORLD_TILES_Y - 1 - r}`] =
          tileId;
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

  const applyTileArea = (clear: boolean) => {
    if (!selectedTileArea) return;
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
    commitSnapshot(next);
    setStatusMessage(
      `${clear ? 'Cleared' : `Filled with ${tileId === 'stone0' ? 'Lane' : 'Grass'}`} selected tile area.`
    );
  };

  const applyPathPaintToTiles = () => {
    const sprites = layerSettings.path.sprites.filter((id) => TERRAIN_SPRITE_IDS.has(id));
    if (sprites.length === 0) {
      setStatusMessage('Select at least one sprite in Path Paint first.');
      return;
    }
    const targetPaths = (selectedPathObj ? [selectedPathObj] : mapPaths).filter(
      (path) => path.points.length > 0
    );
    if (targetPaths.length === 0) {
      setStatusMessage('Add path points before painting tiles.');
      return;
    }
    const terrainHash = (c: number, r: number) => {
      const value = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123;
      return value - Math.floor(value);
    };

    const halfWidth = layerSettings.path.width / 2;
    const next = cloneSnapshot(snapshot);
    let paintedCount = 0;

    for (let row = 0; row < WORLD_TILES_Y; row++) {
      for (let col = 0; col < WORLD_TILES_X; col++) {
        const wx = (col + 0.5) * CELL_SIZE;
        const wy = (row + 0.5) * CELL_SIZE;
        let hit = false;

        for (const path of targetPaths) {
          if (path.points.length === 1) {
            if (Math.hypot(wx - path.points[0].x, wy - path.points[0].y) <= halfWidth) {
              hit = true;
              break;
            }
            continue;
          }
          for (let i = 0; i + 1 < path.points.length; i++) {
            if (
              pointToSegmentDist(
                wx,
                wy,
                path.points[i].x,
                path.points[i].y,
                path.points[i + 1].x,
                path.points[i + 1].y
              ) <= halfWidth
            ) {
              hit = true;
              break;
            }
          }
          if (hit) break;
          if (path.closed && path.points.length >= 3) {
            const first = path.points[0];
            const last = path.points[path.points.length - 1];
            if (
              pointToSegmentDist(wx, wy, last.x, last.y, first.x, first.y) <= halfWidth ||
              isPointInPolygon(wx, wy, path.points)
            ) {
              hit = true;
              break;
            }
          }
        }

        if (!hit) continue;
        const spriteIndex =
          !layerSettings.path.procedural || sprites.length === 1
            ? 0
            : layerSettings.path.pattern === 'chess'
              ? (col + row) % sprites.length
              : Math.floor(terrainHash(col, row) * sprites.length);
        const tileId = sprites[spriteIndex];
        next.paintedTiles[`${col},${row}`] = tileId;
        if (mirrorSymmetry) {
          next.paintedTiles[`${WORLD_TILES_X - 1 - col},${WORLD_TILES_Y - 1 - row}`] = tileId;
        }
        paintedCount++;
      }
    }

    commitSnapshot(next);
    setStatusMessage(
      `Painted ${paintedCount} tile(s) along ${selectedPathObj ? selectedPathObj.name : 'paths'}.`
    );
  };

  const placeObjectAt = (x: number, y: number, overrideItem?: PaletteItem) => {
    const item = overrideItem ?? activeBrush;
    if (item.paletteKind === 'terrain' || item.paletteKind === 'debris') return;

    const next = cloneSnapshot(snapshot);
    const placed: PlacedMapItem = {
      id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemId: item.id,
      label: objectOverrides[item.id]?.label ?? item.label,
      kindHint: item.kindHint,
      paletteKind: item.paletteKind,
      spriteKey: item.spriteKey,
      x,
      y,
      radius: objectOverrides[item.id]?.radius ?? item.defaultRadius,
      drawSize: objectOverrides[item.id]?.drawSize ?? item.drawSize,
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
          radius: objectOverrides[mirroredItem.id]?.radius ?? mirroredItem.defaultRadius,
          drawSize: objectOverrides[mirroredItem.id]?.drawSize ?? mirroredItem.drawSize,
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
    const mirroredX = WORLD_WIDTH - x;
    const mirroredY = WORLD_HEIGHT - y;
    const mirroredCol = WORLD_TILES_X - 1 - col;
    const mirroredRow = WORLD_TILES_Y - 1 - row;
    const hasDistinctMirror = mirrorSymmetry && Math.hypot(mirroredX - x, mirroredY - y) > 12;

    const hitPlacedIdx = [...next.placedItems]
      .reverse()
      .findIndex((p) => Math.hypot(p.x - x, p.y - y) <= Math.max(28, p.radius));
    if (hitPlacedIdx >= 0) {
      const realIdx = next.placedItems.length - 1 - hitPlacedIdx;
      const removed = next.placedItems[realIdx];
      next.placedItems.splice(realIdx, 1);
      if (hasDistinctMirror) {
        const mirroredIdx = next.placedItems.findIndex(
          (item) =>
            Math.hypot(item.x - mirroredX, item.y - mirroredY) <=
            Math.max(12, Math.min(32, removed.radius * 0.25))
        );
        if (mirroredIdx >= 0) next.placedItems.splice(mirroredIdx, 1);
      }
      commitSnapshot(next);
      setStatusMessage(
        `Erased placed ${removed.label} at (${removed.x}, ${removed.y})${
          hasDistinctMirror ? ' and its mirrored object' : ''
        }.`
      );
      return;
    }

    const key = `${col},${row}`;
    const mirroredKey = `${mirroredCol},${mirroredRow}`;
    if (effectiveDebrisByTile.has(key) || (mirrorSymmetry && effectiveDebrisByTile.has(mirroredKey))) {
      if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
      else delete next.paintedDebris[key];
      if (mirrorSymmetry) {
        if (baseDebrisByTile.has(mirroredKey)) next.paintedDebris[mirroredKey] = '';
        else delete next.paintedDebris[mirroredKey];
      }
      commitSnapshot(next);
      setStatusMessage(`Erased floor debris at tile (${col}, ${row})${mirrorSymmetry ? ' + mirrored' : ''}.`);
      return;
    }

    if (next.paintedTiles[key] || (mirrorSymmetry && next.paintedTiles[mirroredKey])) {
      delete next.paintedTiles[key];
      if (mirrorSymmetry) delete next.paintedTiles[mirroredKey];
      commitSnapshot(next);
      setStatusMessage(
        `Reset painted terrain tile (${col}, ${row}) to map default${mirrorSymmetry ? ' + mirrored' : ''}.`
      );
      return;
    }

    const baseObstacles = baseMap.obstacles ?? [];
    const obsIdx = baseObstacles.findIndex(
      (obs, idx) =>
        !next.removedObstacleIndices.includes(idx) &&
        Math.hypot(obs.x - x, obs.y - y) <= Math.max(24, obs.radius)
    );
    if (obsIdx >= 0) {
      next.removedObstacleIndices.push(obsIdx);
      if (hasDistinctMirror) {
        const obstacle = baseObstacles[obsIdx];
        const mirroredIdx = baseObstacles.findIndex(
          (candidate, index) =>
            index !== obsIdx &&
            !next.removedObstacleIndices.includes(index) &&
            Math.hypot(candidate.x - (WORLD_WIDTH - obstacle.x), candidate.y - (WORLD_HEIGHT - obstacle.y)) <=
              Math.max(24, candidate.radius)
        );
        if (mirroredIdx >= 0) next.removedObstacleIndices.push(mirroredIdx);
      }
      commitSnapshot(next);
      setStatusMessage(
        `Erased ${baseObstacles[obsIdx].kind} obstacle${hasDistinctMirror ? ' and its mirrored obstacle' : ''}.`
      );
      return;
    }

    const buildingIdx = baseMap.buildings.landmarks.findIndex(
      (building, idx) =>
        !next.removedBuildingIndices.includes(idx) &&
        Math.hypot(building.x - x, building.y - y) <= Math.max(24, building.radius)
    );
    if (buildingIdx >= 0) {
      next.removedBuildingIndices.push(buildingIdx);
      if (hasDistinctMirror) {
        const building = baseMap.buildings.landmarks[buildingIdx];
        const mirroredIdx = baseMap.buildings.landmarks.findIndex(
          (candidate, index) =>
            index !== buildingIdx &&
            !next.removedBuildingIndices.includes(index) &&
            Math.hypot(
              candidate.x - (WORLD_WIDTH - building.x),
              candidate.y - (WORLD_HEIGHT - building.y)
            ) <= Math.max(24, candidate.radius)
        );
        if (mirroredIdx >= 0) next.removedBuildingIndices.push(mirroredIdx);
      }
      commitSnapshot(next);
      setStatusMessage(
        `Erased ${baseMap.buildings.landmarks[buildingIdx].kind} building${
          hasDistinctMirror ? ' and its mirrored building' : ''
        }.`
      );
      return;
    }

    const campHit = baseMap.camps.find(
      (c) => !next.removedCampIds.includes(c.id) && Math.hypot(c.x - x, c.y - y) <= 44
    );
    if (campHit) {
      next.removedCampIds.push(campHit.id);
      if (hasDistinctMirror) {
        const mirroredCamp = baseMap.camps.find(
          (candidate) =>
            candidate.id !== campHit.id &&
            !next.removedCampIds.includes(candidate.id) &&
            Math.hypot(
              candidate.x - (WORLD_WIDTH - campHit.x),
              candidate.y - (WORLD_HEIGHT - campHit.y)
            ) <= 44
        );
        if (mirroredCamp) next.removedCampIds.push(mirroredCamp.id);
      }
      commitSnapshot(next);
      setStatusMessage(
        `Erased ${campHit.name} camp${hasDistinctMirror ? ' and its mirrored camp' : ''}.`
      );
      return;
    }

    setStatusMessage(`Nothing erasable at tile (${col}, ${row}).`);
  };

  const buildPathEntity = (path: MapPath): SelectedMapEntity => {
    const count = path.points.length;
    const cx = count > 0 ? Math.round(path.points.reduce((sum, pt) => sum + pt.x, 0) / count) : 0;
    const cy = count > 0 ? Math.round(path.points.reduce((sum, pt) => sum + pt.y, 0) / count) : 0;
    return {
      id: path.id,
      source: 'path',
      title: path.name,
      kind: `Path (${count} point${count === 1 ? '' : 's'})`,
      behavior: path.closed ? 'Closed path' : 'Open path',
      x: cx,
      y: cy,
      radius: Math.round(layerSettings.path.width / 2),
      spriteKey: 'ui_icon_path',
    };
  };

  const buildPathPointEntity = (path: MapPath, pointIndex: number): SelectedMapEntity => {
    const pt = path.points[pointIndex] ?? { x: 0, y: 0 };
    return {
      id: `${path.id}:${pointIndex}`,
      source: 'pathPoint',
      title: `${path.name} · Point ${pointIndex + 1}`,
      kind: 'Path Point',
      behavior: `Point ${pointIndex + 1} of ${path.points.length}`,
      x: Math.round(pt.x),
      y: Math.round(pt.y),
      radius: 18,
      spriteKey: 'ui_icon_path',
    };
  };

  const selectPathLine = (path: MapPath) => {
    const entity = buildPathEntity(path);
    setSelectedPathId(path.id);
    setBoxSelectedEntities([]);
    setSelectedEntity(entity);
    setStatusMessage(`Selected ${path.name} (${path.points.length} points).`);
  };

  const selectPathPointItem = (path: MapPath, pointIndex: number) => {
    const entity = buildPathPointEntity(path, pointIndex);
    setSelectedPathId(path.id);
    setBoxSelectedEntities([entity]);
    setSelectedEntity(entity);
    setStatusMessage(`Selected ${entity.title} (${entity.x}, ${entity.y}).`);
  };

  const togglePathClosed = (pathId: string, closed: boolean) => {
    const currentPaths = getMapPaths(baseMap);
    const nextPaths = currentPaths.map((p) => (p.id === pathId ? { ...p, closed } : p));
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
    const updated = nextPaths.find((p) => p.id === pathId);
    if (updated && selectedEntity.source === 'path' && selectedEntity.id === pathId) {
      setSelectedEntity(buildPathEntity(updated));
    }
    setStatusMessage(`${updated?.name ?? 'Path'} set to ${closed ? 'closed' : 'open'}.`);
  };

  const handleDeleteSelected = () => {
    if (
      boxSelectedEntities.length > 0 &&
      boxSelectedEntities.every((entity) => entity.source === 'pathPoint')
    ) {
      const removalsByPath = new Map<string, Set<number>>();
      boxSelectedEntities.forEach((entity) => {
        if (!entity.id) return;
        const sep = entity.id.lastIndexOf(':');
        if (sep <= 0) return;
        const pathId = entity.id.slice(0, sep);
        const ptIdx = Number(entity.id.slice(sep + 1));
        if (!Number.isInteger(ptIdx)) return;
        if (!removalsByPath.has(pathId)) removalsByPath.set(pathId, new Set());
        removalsByPath.get(pathId)!.add(ptIdx);
      });
      if (removalsByPath.size > 0) {
        const currentPaths = getMapPaths(baseMap);
        const nextPaths = currentPaths
          .map((path) => {
            const toRemove = removalsByPath.get(path.id);
            if (!toRemove) return path;
            return {
              ...path,
              points: path.points.filter((_, idx) => !toRemove.has(idx)),
            };
          })
          .filter((path) => path.points.length > 0);
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
        setBoxSelectedEntities([]);
        const remainingSelected = selectedPathId
          ? nextPaths.find((p) => p.id === selectedPathId) ?? null
          : null;
        if (remainingSelected) {
          setSelectedEntity(buildPathEntity(remainingSelected));
        } else {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Selection Cleared',
            kind: 'Path Selection',
            behavior: 'Ready',
            x: 0,
            y: 0,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        }
        setStatusMessage(`Deleted ${boxSelectedEntities.length} selected path point(s).`);
        return;
      }
    }

    if (boxSelectedEntities.length > 1) {
      const next = cloneSnapshot(snapshot);
      const placedIds = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'placed' && entity.id)
          .map((entity) => entity.id!)
      );
      const obstacleIndices = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'obstacle' && entity.id)
          .map((entity) => Number(entity.id))
          .filter((index) => Number.isInteger(index))
      );
      const campIds = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'camp' && entity.id)
          .map((entity) => entity.id!)
      );
      const buildingIndices = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'building' && entity.id)
          .map((entity) => Number(entity.id))
          .filter((index) => Number.isInteger(index))
      );
      const removedCount =
        next.placedItems.filter((item) => placedIds.has(item.id)).length +
        [...obstacleIndices].filter((index) => !next.removedObstacleIndices.includes(index)).length +
        [...buildingIndices].filter((index) => !next.removedBuildingIndices.includes(index)).length +
        [...campIds].filter((id) => !next.removedCampIds.includes(id)).length;
      if (removedCount === 0) {
        setStatusMessage('The selection contains no deletable objects.');
        return;
      }

      next.placedItems = next.placedItems.filter((item) => !placedIds.has(item.id));
      next.removedObstacleIndices.push(
        ...[...obstacleIndices].filter((index) => !next.removedObstacleIndices.includes(index))
      );
      next.removedBuildingIndices.push(
        ...[...buildingIndices].filter((index) => !next.removedBuildingIndices.includes(index))
      );
      next.removedCampIds.push(...[...campIds].filter((id) => !next.removedCampIds.includes(id)));
      commitSnapshot(next);
      setBoxSelectedEntities([]);
      setSelectedEntity({
        source: 'none',
        title: 'Selection Cleared',
        kind: 'Editor',
        behavior: 'Ready',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'ui_icon_select',
      });
      setStatusMessage(`Deleted ${removedCount} selected object${removedCount === 1 ? '' : 's'}.`);
      return;
    }

    if (!selectedEntity.id) return;
    if (selectedEntity.source === 'path') {
      const nextPaths = getMapPaths(baseMap).filter((p) => p.id !== selectedEntity.id);
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
      setSelectedPathId(null);
      setBoxSelectedEntities([]);
      setStatusMessage(`Deleted ${selectedEntity.title}.`);
      setSelectedEntity({
        source: 'none',
        title: 'Path Deleted',
        kind: 'Path Selection',
        behavior: 'Ready',
        x: 0,
        y: 0,
        radius: 0,
        spriteKey: 'ui_icon_path',
      });
      return;
    }
    if (selectedEntity.source === 'pathPoint') {
      const sep = selectedEntity.id.lastIndexOf(':');
      const pathId = sep > 0 ? selectedEntity.id.slice(0, sep) : '';
      const ptIdx = sep > 0 ? Number(selectedEntity.id.slice(sep + 1)) : -1;
      if (pathId && Number.isInteger(ptIdx) && ptIdx >= 0) {
        const currentPaths = getMapPaths(baseMap);
        const nextPaths = currentPaths
          .map((p) =>
            p.id === pathId ? { ...p, points: p.points.filter((_, idx) => idx !== ptIdx) } : p
          )
          .filter((p) => p.points.length > 0);
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
        setBoxSelectedEntities([]);
        const remaining = nextPaths.find((p) => p.id === pathId) ?? null;
        if (remaining) {
          setSelectedPathId(remaining.id);
          setSelectedEntity(buildPathEntity(remaining));
        } else {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Selection Cleared',
            kind: 'Path Selection',
            behavior: 'Ready',
            x: 0,
            y: 0,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        }
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
      return;
    }

    const next = cloneSnapshot(snapshot);
    if (selectedEntity.source === 'placed') {
      next.placedItems = next.placedItems.filter((p) => p.id !== selectedEntity.id);
      commitSnapshot(next);
      setBoxSelectedEntities([]);
      setStatusMessage(`Deleted ${selectedEntity.title}.`);
      setSelectedEntity({
        source: 'none',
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
        setBoxSelectedEntities([]);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    } else if (selectedEntity.source === 'building') {
      const idx = Number(selectedEntity.id);
      if (!Number.isNaN(idx) && !next.removedBuildingIndices.includes(idx)) {
        next.removedBuildingIndices.push(idx);
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    } else if (selectedEntity.source === 'camp') {
      if (!next.removedCampIds.includes(selectedEntity.id)) {
        next.removedCampIds.push(selectedEntity.id);
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    }
  };

  const handleCanvasPointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y, col, row } = toWorldCoords(e);
    strokePaintedKeysRef.current.clear();

    if (selectedLayerMode === 'path' && activeTool === 'erasePath') {
      const currentPaths = getMapPaths(baseMap);
      let closestPath: MapPath | null = null;
      let minDist = 36;
      for (const path of currentPaths) {
        for (const pt of path.points) {
          const d = Math.hypot(pt.x - x, pt.y - y);
          if (d <= minDist) {
            minDist = d;
            closestPath = path;
          }
        }
        for (let i = 0; i + 1 < path.points.length; i++) {
          const d = pointToSegmentDist(
            x,
            y,
            path.points[i].x,
            path.points[i].y,
            path.points[i + 1].x,
            path.points[i + 1].y
          );
          if (d <= minDist) {
            minDist = d;
            closestPath = path;
          }
        }
        if (path.closed && path.points.length >= 3) {
          const first = path.points[0];
          const last = path.points[path.points.length - 1];
          const d = pointToSegmentDist(x, y, last.x, last.y, first.x, first.y);
          if (d <= minDist) {
            minDist = d;
            closestPath = path;
          }
        }
      }
      if (!closestPath) {
        setStatusMessage('Click directly on a path line or point to erase it.');
        return;
      }
      const nextPaths = currentPaths.filter((p) => p.id !== closestPath!.id);
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
      if (selectedPathId === closestPath.id) {
        setSelectedPathId(null);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'Path Erased',
          kind: 'Path Selection',
          behavior: 'Click Add point to start a new path',
          x,
          y,
          radius: 0,
          spriteKey: 'ui_icon_path',
        });
      }
      setStatusMessage(`Erased ${closestPath.name}.`);
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'erasePoint') {
      const currentPaths = getMapPaths(baseMap);
      let hitPath: MapPath | null = null;
      let hitPointIdx = -1;
      let minDist = 42;
      for (const path of currentPaths) {
        for (let idx = 0; idx < path.points.length; idx++) {
          const pt = path.points[idx];
          const d = Math.hypot(pt.x - x, pt.y - y);
          if (d <= minDist) {
            minDist = d;
            hitPath = path;
            hitPointIdx = idx;
          }
        }
      }
      if (!hitPath || hitPointIdx < 0) {
        setStatusMessage('Click near a path point to erase it.');
        return;
      }
      const erasedPath: MapPath = hitPath;
      const nextPaths = currentPaths
        .map((p) =>
          p.id === erasedPath.id
            ? { ...p, points: p.points.filter((_, idx) => idx !== hitPointIdx) }
            : p
        )
        .filter((p) => p.points.length > 0);
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
      const updated = nextPaths.find((p) => p.id === erasedPath.id) ?? null;
      if (selectedPathId === erasedPath.id) {
        setBoxSelectedEntities([]);
        if (updated) {
          setSelectedEntity(buildPathEntity(updated));
        } else {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Path Removed',
            kind: 'Path Selection',
            behavior: 'Click Add point to start a new path',
            x,
            y,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        }
      }
      setStatusMessage(`Removed point ${hitPointIdx + 1} from ${erasedPath.name}.`);
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'addPoint') {
      const currentPaths = getMapPaths(baseMap);
      const targetIndex = selectedPathId
        ? currentPaths.findIndex((p) => p.id === selectedPathId)
        : -1;
      if (targetIndex >= 0) {
        const targetPath = currentPaths[targetIndex];
        const nextPoints = [...targetPath.points, { x, y }];
        const updatedPath: MapPath = { ...targetPath, points: nextPoints };
        const nextPaths = currentPaths.map((p, idx) => (idx === targetIndex ? updatedPath : p));
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
        const newPointIndex = nextPoints.length - 1;
        selectPathPointItem(updatedPath, newPointIndex);
        setStatusMessage(`Added point ${newPointIndex + 1} (${x}, ${y}) to ${updatedPath.name}.`);
      } else {
        const newPath: MapPath = {
          id: `path-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: `Path ${currentPaths.length + 1}`,
          points: [{ x, y }],
          closed: false,
        };
        const nextPaths = [...currentPaths, newPath];
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
        selectPathPointItem(newPath, 0);
        setStatusMessage(`Created ${newPath.name} with point 1 at (${x}, ${y}).`);
      }
      return;
    }

    if (
      selectedLayerMode === 'tiles' &&
      (activeTool === 'spawn' ||
        (activeTool === 'brush' &&
          activeBrush.paletteKind !== 'terrain' &&
          activeBrush.paletteKind !== 'debris'))
    ) {
      setStatusMessage('Raster mode paints tile and debris sprites only.');
      return;
    }

    if (
      selectedLayerMode === 'objects' &&
      (activeTool === 'fill' ||
        (activeTool === 'brush' &&
          (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris')))
    ) {
      setStatusMessage('Point mode places objects and units only.');
      return;
    }

    if (activeTool === 'select') {
      selectionDragRef.current = { x, y, col, row };
      setSelectionBox({ x1: x, y1: y, x2: x, y2: y });
      if (editorMode === 'tiles') setSelectedTileArea(null);
      setBoxSelectedEntities([]);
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
    if (selectionDragRef.current) {
      const start = selectionDragRef.current;
      setSelectionBox({ x1: start.x, y1: start.y, x2: coords.x, y2: coords.y });
      return;
    }
    if (
      isPaintingRef.current &&
      activeTool === 'brush' &&
      (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris')
    ) {
      paintTileAt(coords.col, coords.row, false);
    }
  };

  const isEntitySelectableInMode = (entity: SelectedMapEntity) => {
    if (editorMode === 'image' || editorMode === 'tiles') return false;
    if (editorMode === 'paths') return entity.source === 'path' || entity.source === 'pathPoint';
    return (
      entity.source === 'placed' ||
      entity.source === 'obstacle' ||
      entity.source === 'building' ||
      entity.source === 'camp' ||
      entity.source === 'structure'
    );
  };

  const handleCanvasPointerUp = (e: React.MouseEvent<SVGSVGElement>) => {
    const start = selectionDragRef.current;
    if (!start) {
      stopPainting();
      return;
    }

    const end = toWorldCoords(e);
    selectionDragRef.current = null;
    setSelectionBox(null);
    const left = Math.min(start.x, end.x);
    const right = Math.max(start.x, end.x);
    const top = Math.min(start.y, end.y);
    const bottom = Math.max(start.y, end.y);
    const isClick = right - left < 12 && bottom - top < 12;

    if (editorMode === 'tiles') {
      if (isClick) {
        inspectTile(start.col, start.row);
      } else {
        setSelectedTileArea({
          col1: Math.min(start.col, end.col),
          row1: Math.min(start.row, end.row),
          col2: Math.max(start.col, end.col),
          row2: Math.max(start.row, end.row),
        });
        setBoxSelectedEntities([]);
        setStatusMessage(
          `Selected tile area: ${Math.abs(end.col - start.col) + 1} × ${Math.abs(end.row - start.row) + 1}.`
        );
      }
      stopPainting();
      return;
    }

    const intersectsSelection = (x: number, y: number, radius = 0) =>
      x + radius >= left && x - radius <= right && y + radius >= top && y - radius <= bottom;

    if (editorMode === 'paths') {
      const currentPaths = layersVisible.lane ? getMapPaths(baseMap) : [];
      if (isClick) {
        let hitPath: MapPath | null = null;
        let hitPtIdx = -1;
        let minPointDist = 30;
        for (const path of currentPaths) {
          for (let idx = 0; idx < path.points.length; idx++) {
            const pt = path.points[idx];
            const d = Math.hypot(pt.x - end.x, pt.y - end.y);
            if (d <= minPointDist) {
              minPointDist = d;
              hitPath = path;
              hitPtIdx = idx;
            }
          }
        }
        if (hitPath && hitPtIdx >= 0) {
          selectPathPointItem(hitPath, hitPtIdx);
          stopPainting();
          return;
        }

        let hitLinePath: MapPath | null = null;
        if (!hidePathLines) {
          let minLineDist = 22;
          for (const path of currentPaths) {
            for (let i = 0; i + 1 < path.points.length; i++) {
              const d = pointToSegmentDist(
                end.x,
                end.y,
                path.points[i].x,
                path.points[i].y,
                path.points[i + 1].x,
                path.points[i + 1].y
              );
              if (d <= minLineDist) {
                minLineDist = d;
                hitLinePath = path;
              }
            }
            if (path.closed && path.points.length >= 3) {
              const first = path.points[0];
              const last = path.points[path.points.length - 1];
              const d = pointToSegmentDist(end.x, end.y, last.x, last.y, first.x, first.y);
              if (d <= minLineDist) {
                minLineDist = d;
                hitLinePath = path;
              }
            }
          }
        }
        if (hitLinePath) {
          selectPathLine(hitLinePath);
          stopPainting();
          return;
        }

        setSelectedPathId(null);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'No Path Selected',
          kind: 'Path Selection',
          behavior: 'Click a line or point, or drag a box to select points',
          x: Math.round((left + right) / 2),
          y: Math.round((top + bottom) / 2),
          radius: 0,
          spriteKey: 'ui_icon_path',
        });
        setStatusMessage('No path or point selected.');
        stopPainting();
        return;
      }

      const selectedPoints: SelectedMapEntity[] = [];
      const selectedPathIds = new Set<string>();
      for (const path of currentPaths) {
        path.points.forEach((pt, idx) => {
          if (intersectsSelection(pt.x, pt.y, 18)) {
            selectedPoints.push(buildPathPointEntity(path, idx));
            selectedPathIds.add(path.id);
          }
        });
      }
      setBoxSelectedEntities(selectedPoints);
      if (selectedPoints.length > 0) {
        setSelectedPathId(selectedPathIds.size === 1 ? [...selectedPathIds][0] : null);
        setSelectedEntity(selectedPoints[0]);
        setStatusMessage(
          selectedPoints.length === 1
            ? `Selected ${selectedPoints[0].title} (${selectedPoints[0].x}, ${selectedPoints[0].y}).`
            : `Selected ${selectedPoints.length} path points.`
        );
      } else {
        setSelectedPathId(null);
        setSelectedEntity({
          source: 'none',
          title: 'No Path Points Selected',
          kind: 'Path Selection',
          behavior: 'Click a line or point, or drag a box to select points',
          x: Math.round((left + right) / 2),
          y: Math.round((top + bottom) / 2),
          radius: 0,
          spriteKey: 'ui_icon_path',
        });
        setStatusMessage('No path points selected.');
      }
      stopPainting();
      return;
    }

    const selected: SelectedMapEntity[] = [];

    // Object mode: props, obstacles, buildings, structures, camps, and placed items
    if (layersVisible.obstacles) {
      (baseMap.obstacles ?? []).forEach((obstacle, index) => {
        if (snapshot.removedObstacleIndices.includes(index)) return;
        const hit = isClick
          ? Math.hypot(obstacle.x - end.x, obstacle.y - end.y) <= Math.max(24, obstacle.radius)
          : intersectsSelection(obstacle.x, obstacle.y, obstacle.radius);
        if (!hit) return;
        const isMine = obstacle.kind === 'goldMine';
        const isBuilding =
          obstacle.kind.startsWith('building') || obstacle.kind === 'forgeBuilding';
        selected.push({
          id: String(index),
          source: 'obstacle',
          title: obstacle.kind,
          kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
          behavior: isBuilding ? 'Built-in map building' : 'Built-in map obstacle',
          x: Math.round(obstacle.x),
          y: Math.round(obstacle.y),
          radius: obstacle.radius,
          blocksPathfinding: obstacle.blocksPathfinding,
          spriteKey:
            obstacle.kind === 'forgeBuilding'
              ? obstacle.team === 'red'
                ? 'forgered'
                : 'forgeblue'
              : obstacle.kind,
        });
      });
    }

    if (layersVisible.buildings) {
      baseMap.buildings.landmarks.forEach((building, index) => {
        if (snapshot.removedBuildingIndices.includes(index)) return;
        const hit = isClick
          ? Math.hypot(building.x - end.x, building.y - end.y) <= Math.max(24, building.radius)
          : intersectsSelection(building.x, building.y, building.radius);
        if (!hit) return;
        const isMine = building.kind === 'goldMine';
        selected.push({
          id: String(index),
          source: 'building',
          title: building.kind,
          kind: isMine ? 'Gold Mine' : 'Landmark Building',
          behavior: 'Built-in map building',
          x: Math.round(building.x),
          y: Math.round(building.y),
          radius: building.radius,
          blocksPathfinding: building.blocksPathfinding,
          spriteKey:
            building.kind === 'forgeBuilding'
              ? building.team === 'red'
                ? 'forgered'
                : 'forgeblue'
              : building.kind,
        });
      });

      (['blue', 'red'] as const).forEach((team) => {
        const teamLabel = team === 'blue' ? 'Blue' : 'Red';
        const structures = [
          {
            id: `fountain-${team}`,
            title: `${teamLabel} Fountain`,
            kind: 'Citadel Spawn',
            point: baseMap.buildings.fountains[team],
            spriteKey: `fountain${team}`,
          },
          {
            id: `forge-${team}`,
            title: `${teamLabel} Forge`,
            kind: 'Item Shop',
            point: baseMap.buildings.forges[team],
            spriteKey: `forge${team}`,
          },
          {
            id: `tower-${team}`,
            title: `${teamLabel} Tower`,
            kind: 'Defense Turret',
            point: baseMap.buildings.towers[team],
            spriteKey: `tower${team}`,
          },
        ];
        structures.forEach(({ id, title, kind, point, spriteKey }) => {
          const r = point.radius ?? 42;
          const hit = isClick
            ? Math.hypot(point.x - end.x, point.y - end.y) <= Math.max(32, r)
            : intersectsSelection(point.x, point.y, r);
          if (!hit) return;
          selected.push({
            id,
            source: 'structure',
            title,
            kind,
            behavior: 'Core map structure',
            x: point.x,
            y: point.y,
            radius: r,
            team,
            spriteKey,
          });
        });
      });
    }

    if (layersVisible.camps) {
      baseMap.camps.forEach((camp) => {
        if (snapshot.removedCampIds.includes(camp.id)) return;
        const hit = isClick
          ? Math.hypot(camp.x - end.x, camp.y - end.y) <= 44
          : intersectsSelection(camp.x, camp.y, 44);
        if (!hit) return;
        selected.push({
          id: camp.id,
          source: 'camp',
          title: camp.name,
          kind: `Jungle Camp (${camp.count}× ${camp.kind})`,
          behavior: 'Built-in neutral camp',
          x: camp.x,
          y: camp.y,
          radius: camp.kind === 'lion' ? 36 : 24,
          spriteKey: `creep_${camp.kind}`,
        });
      });
    }

    if (
      (layersVisible.buildings || layersVisible.lane) &&
      (isClick
        ? Math.hypot(baseMap.buildings.centerPlaza.x - end.x, baseMap.buildings.centerPlaza.y - end.y) <= 28
        : intersectsSelection(baseMap.buildings.centerPlaza.x, baseMap.buildings.centerPlaza.y, 190))
    ) {
      selected.push({
        source: 'structure',
        title: 'Center Plaza',
        kind: 'Lane Objective Hub',
        behavior: 'Built-in map landmark',
        x: baseMap.buildings.centerPlaza.x,
        y: baseMap.buildings.centerPlaza.y,
        radius: 190,
        spriteKey: 'stone0',
      });
    }

    snapshot.placedItems.forEach((placed) => {
      const visible =
        placed.paletteKind === 'prop'
          ? layersVisible.obstacles
          : placed.paletteKind === 'building'
            ? layersVisible.buildings
            : layersVisible.camps;
      if (!visible) return;
      const r = Math.max(placed.radius, placed.drawSize / 2);
      const hit = isClick
        ? Math.hypot(placed.x - end.x, placed.y - end.y) <= Math.max(24, r)
        : intersectsSelection(placed.x, placed.y, r);
      if (!hit) return;
      selected.push({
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
      });
    });

    const finalSelection = isClick && selected.length > 1 ? [selected[selected.length - 1]] : selected;
    setBoxSelectedEntities(finalSelection);
    if (finalSelection.length > 0) {
      setSelectedEntity(finalSelection[0]);
      setStatusMessage(
        finalSelection.length === 1
          ? `Selected ${finalSelection[0].title} (${finalSelection[0].x}, ${finalSelection[0].y}).`
          : `Selected ${finalSelection.length} objects in the selection box.`
      );
    } else {
      setSelectedEntity({
        source: 'none',
        title: 'No Objects Selected',
        kind: 'Object Selection',
        behavior: 'Click an object or drag a box to select objects',
        x: Math.round((left + right) / 2),
        y: Math.round((top + bottom) / 2),
        radius: 0,
      });
      setStatusMessage('No objects selected.');
    }
    stopPainting();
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
    if (!isEntitySelectableInMode(entity)) return;
    e.stopPropagation();
    if (entity.source === 'path') {
      setSelectedPathId(entity.id ?? null);
      setBoxSelectedEntities([]);
      setSelectedEntity(entity);
      setStatusMessage(`Selected ${entity.title}.`);
      return;
    }
    if (entity.source === 'pathPoint' && entity.id) {
      const sep = entity.id.lastIndexOf(':');
      if (sep > 0) setSelectedPathId(entity.id.slice(0, sep));
    }
    setBoxSelectedEntities([entity]);
    setSelectedEntity(entity);
    setStatusMessage(`Inspecting ${entity.title} (${entity.x}, ${entity.y}).`);
  };

  const isBoxSelected = (source: SelectedMapEntity['source'], id: string | undefined) =>
    Boolean(id && boxSelectedEntities.some((entity) => entity.source === source && entity.id === id));

  const selectedIconUrl = selectedEntity.spriteKey
    ? tileSpriteUrls[selectedEntity.spriteKey] ?? getSpriteDataUrl(selectedEntity.spriteKey)
    : '';
  const canDeleteSelected =
    boxSelectedEntities.some((entity) =>
      entity.source === 'placed' ||
      entity.source === 'obstacle' ||
      entity.source === 'building' ||
      entity.source === 'camp' ||
      entity.source === 'path' ||
      entity.source === 'pathPoint'
    ) ||
    selectedEntity.source === 'placed' ||
    selectedEntity.source === 'obstacle' ||
    selectedEntity.source === 'building' ||
    selectedEntity.source === 'camp' ||
    selectedEntity.source === 'path' ||
    selectedEntity.source === 'pathPoint';

  const paintedTileEntries = Object.entries(snapshot.paintedTiles);
  const paintedDebrisEntries = Array.from(effectiveDebrisByTile.entries());
  const grassPreviewId =
    TERRAIN_ITEMS.find((item) => item.paletteKind === 'terrain' && layerSettings.tiles.grass.sprites.includes(item.id))?.id ??
    'grass0';
  const stonePreviewId =
    TERRAIN_ITEMS.find((item) => item.paletteKind === 'terrain' && layerSettings.tiles.lane.sprites.includes(item.id))?.id ??
    'stone0';
  const pathPreviewId = layerSettings.path.sprites[0];

  const renderPaletteButton = (item: PaletteItem) => {
    const thumb = tileSpriteUrls[item.id];
    const selected =
      selectedLayerKey === 'lane'
        ? item.paletteKind === 'terrain'
          ? layerSettings.path.sprites.includes(item.id)
          : item.paletteKind !== 'debris' && activePathScatter.unitTypes.includes(item.id)
        : selectedBrushId === item.id;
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
          onChange={() => toggleLayerSprite(layer, item.id)}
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

  const toggleLayerSprite = (layer: 'grass' | 'lane' | 'path', spriteId: string) => {
    setLayerSettings((current) => {
      if (layer === 'path') {
        const sprites = current.path.sprites.includes(spriteId)
          ? current.path.sprites.filter((id) => id !== spriteId)
          : [...current.path.sprites, spriteId];
        return { ...current, path: { ...current.path, sprites } };
      }
      const sprites = current.tiles[layer].sprites.includes(spriteId)
        ? current.tiles[layer].sprites.filter((id) => id !== spriteId)
        : [...current.tiles[layer].sprites, spriteId];
      return {
        ...current,
        tiles: { ...current.tiles, [layer]: { ...current.tiles[layer], sprites } },
      };
    });
  };

  const toggleProceduralUnitType = (itemId: string) => {
    setLayerSettings((current) => {
      const unitTypes = current.objects.unitTypes.includes(itemId)
        ? current.objects.unitTypes.filter((id) => id !== itemId)
        : [...current.objects.unitTypes, itemId];
      return { ...current, objects: { ...current.objects, unitTypes } };
    });
  };

  const rgbToHex = (r: number, g: number, b: number) =>
    `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;

  const normalizeHexColor = (raw: string): string | null => {
    const trimmed = raw.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
      const expanded = trimmed
        .split('')
        .map((ch) => ch + ch)
        .join('')
        .toLowerCase();
      return `#${expanded}`;
    }
    if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
      return `#${trimmed.toLowerCase()}`;
    }
    return null;
  };

  const selectPaletteColor = (hex: string, switchToBrush = true) => {
    const normalized = normalizeHexColor(hex) ?? hex.toLowerCase();
    setImageColor(normalized);
    setImageColorInput(normalized);
    if (switchToBrush && activeTool !== 'brush') {
      setActiveTool('brush');
    }
  };

  const getCanvasPixelCoords = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const bounds = canvas.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(
        canvas.width - 1,
        Math.floor(((event.clientX - bounds.left) / Math.max(1, bounds.width)) * canvas.width)
      )
    );
    const y = Math.max(
      0,
      Math.min(
        canvas.height - 1,
        Math.floor(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * canvas.height)
      )
    );
    return { canvas, x, y };
  };

  const commitImageEdit = (statusText?: string) => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady) return null;
    try {
      const prevCustomSprites = { ...latestCustomSpritesRef.current };
      const dataUrl = canvas.toDataURL('image/png');
      imageStrokeDirtyRef.current = false;
      const nextCustomSprites = { ...prevCustomSprites, [selectedImageSprite.key]: dataUrl };
      if (prevCustomSprites[selectedImageSprite.key] !== dataUrl) {
        setImageUndoStack((prev) => [
          ...prev.slice(-29),
          { spriteKey: selectedImageSprite.key, customSprites: prevCustomSprites },
        ]);
        setImageRedoStack([]);
      }
      latestCustomSpritesRef.current = nextCustomSprites;
      setCustomSprites(nextCustomSprites);
      setStatusMessage(statusText ?? `Auto-saved "${selectedImageSprite.key}" to map.`);
      return dataUrl;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStatusMessage(`Could not save sprite "${selectedImageSprite.key}": ${reason}`);
      return null;
    }
  };

  const applyImageToolAt = (event: React.PointerEvent<HTMLCanvasElement>, isPointerDown: boolean) => {
    if (!selectedImageSprite || !imageReady) return;
    const { canvas, x, y } = getCanvasPixelCoords(event);
    setHoverImagePixel({ x, y });
    if (activeTool === 'select') return;
    const isPressed = isPointerDown || (event.buttons & 1) !== 0;
    if (!isPressed) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }

    if (activeTool === 'eraser') {
      context.clearRect(x, y, 1, 1);
    } else {
      context.fillStyle = imageColor;
      context.fillRect(x, y, 1, 1);
    }
    imageStrokeDirtyRef.current = true;
    event.preventDefault();
  };

  const handleImagePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedImageSprite || !imageReady) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (activeTool === 'select') {
      const { x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      imageSelectionDragRef.current = { x, y };
      setImageSelectionBox({ x1: x, y1: y, x2: x, y2: y });
      setSelectedPixelArea(null);
      event.preventDefault();
      return;
    }
    applyImageToolAt(event, true);
  };

  const handleImagePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'select') {
      if (!selectedImageSprite || !imageReady) return;
      const { x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      const start = imageSelectionDragRef.current;
      if (start) {
        setImageSelectionBox({ x1: start.x, y1: start.y, x2: x, y2: y });
      }
      return;
    }
    applyImageToolAt(event, false);
  };

  const handleImagePointerUp = (event?: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'select' && imageSelectionDragRef.current) {
      const start = imageSelectionDragRef.current;
      imageSelectionDragRef.current = null;
      const end =
        event && selectedImageSprite && imageReady
          ? getCanvasPixelCoords(event)
          : {
              x: imageSelectionBox?.x2 ?? start.x,
              y: imageSelectionBox?.y2 ?? start.y,
            };
      setImageSelectionBox(null);
      const x1 = Math.min(start.x, end.x);
      const x2 = Math.max(start.x, end.x);
      const y1 = Math.min(start.y, end.y);
      const y2 = Math.max(start.y, end.y);
      if (x1 === x2 && y1 === y2) {
        setSelectedPixelArea(null);
        const canvas = imageCanvasRef.current;
        const context = canvas?.getContext('2d');
        if (context) {
          const [r, g, b, alpha] = context.getImageData(x1, y1, 1, 1).data;
          const hex = rgbToHex(r, g, b);
          setInspectedPixel({ x: x1, y: y1, color: hex, alpha });
          if (alpha > 0) {
            selectPaletteColor(hex, false);
            setStatusMessage(`Picked ${hex} at pixel (${x1}, ${y1}).`);
          } else {
            setStatusMessage(`Selected transparent pixel (${x1}, ${y1}).`);
          }
        }
      } else {
        setSelectedPixelArea({ x1, y1, x2, y2 });
        setStatusMessage(`Selected pixel area: ${x2 - x1 + 1} × ${y2 - y1 + 1}.`);
      }
      return;
    }
    if (imageStrokeDirtyRef.current) {
      commitImageEdit();
    }
  };

  const applyPixelArea = (clear: boolean) => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady || !selectedPixelArea) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }
    const w = selectedPixelArea.x2 - selectedPixelArea.x1 + 1;
    const h = selectedPixelArea.y2 - selectedPixelArea.y1 + 1;
    if (clear) {
      context.clearRect(selectedPixelArea.x1, selectedPixelArea.y1, w, h);
    } else {
      context.fillStyle = imageColor;
      context.fillRect(selectedPixelArea.x1, selectedPixelArea.y1, w, h);
    }
    commitImageEdit(
      `${clear ? 'Cleared' : `Filled with ${imageColor.toUpperCase()}`} ${w} × ${h} px in "${selectedImageSprite.key}" and saved to map.`
    );
  };

  const handleClearImageSprite = () => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not clear sprite: canvas rendering is unavailable.');
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    commitImageEdit(`Cleared "${selectedImageSprite.key}" and saved to map.`);
  };

  const handleRevertImageSprite = () => {
    if (!selectedImageSprite || !latestCustomSpritesRef.current[selectedImageSprite.key]) return;
    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites };
    delete nextCustomSprites[selectedImageSprite.key];
    setImageUndoStack((prev) => [
      ...prev.slice(-29),
      { spriteKey: selectedImageSprite.key, customSprites: prevCustomSprites },
    ]);
    setImageRedoStack([]);
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Reverted "${selectedImageSprite.key}" to default sprite.`);
  };

  const handleExportImage = () => {
    if (!selectedImageSprite || !imageReady) return;
    const dataUrl = imageStrokeDirtyRef.current
      ? commitImageEdit()
      : imageCanvasRef.current?.toDataURL('image/png') ??
        customSprites[selectedImageSprite.key] ??
        getSpriteDataUrl(selectedImageSprite.key);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${selectedImageSprite.key}.png`;
    link.click();
    setStatusMessage(`Exported ${selectedImageSprite.key}.png.`);
  };

  const handleExportSpriteCollection = async () => {
    if (!selectedImageSprite || !imageReady) return;
    const currentSprite = imageStrokeDirtyRef.current ? commitImageEdit() : null;
    const overrides = currentSprite
      ? { ...customSprites, [selectedImageSprite.key]: currentSprite }
      : { ...customSprites };
    const customImages = new Map<string, HTMLImageElement>();
    try {
      await Promise.all(
        Object.entries(overrides).map(
          ([key, dataUrl]) =>
            new Promise<void>((resolve, reject) => {
              const image = new Image();
              image.onload = () => {
                customImages.set(key, image);
                resolve();
              };
              image.onerror = () => reject(new Error(`Could not load custom sprite "${key}".`));
              image.src = dataUrl;
            })
        )
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStatusMessage(`Could not export the sprite collection: ${reason}`);
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_COLLECTION.sheetWidth;
    canvas.height = SPRITE_COLLECTION.sheetHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not export the sprite collection: canvas rendering is unavailable.');
      return;
    }
    context.imageSmoothingEnabled = false;
    for (const sprite of SPRITE_COLLECTION.sprites) {
      const source = customImages.get(sprite.key) ?? ASSET_CACHE[sprite.key];
      if (!source) {
        setStatusMessage(`Could not export the sprite collection: missing "${sprite.key}".`);
        return;
      }
      context.drawImage(
        source,
        0,
        0,
        source.width,
        source.height,
        sprite.x,
        sprite.y,
        sprite.w,
        sprite.h
      );
    }
    try {
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = 'sprite-collection.png';
      link.click();
      setStatusMessage('Exported sprite-collection.png with all saved sprite edits.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStatusMessage(`Could not export the sprite collection: ${reason}`);
    }
  };

  const toolItems =
    editorMode === 'image'
      ? [
          { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
          { id: 'brush' as const, label: 'Draw', icon: <Paintbrush size={16} /> },
          { id: 'eraser' as const, label: 'Erase', icon: <Eraser size={16} /> },
        ]
      : editorMode === 'tiles'
        ? [
            { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
            { id: 'brush' as const, label: 'Paint', icon: <Paintbrush size={16} /> },
            { id: 'fill' as const, label: 'Fill', icon: <PaintBucket size={16} /> },
          ]
        : editorMode === 'paths'
          ? [
              { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
              { id: 'addPoint' as const, label: 'Add point', icon: <Plus size={16} /> },
              { id: 'erasePath' as const, label: 'Erase path', icon: <Eraser size={16} /> },
              { id: 'erasePoint' as const, label: 'Erase point', icon: <X size={16} /> },
            ]
          : [
              { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
              { id: 'add' as const, label: 'Add', icon: <Plus size={16} /> },
              { id: 'eraser' as const, label: 'Erase', icon: <Eraser size={16} /> },
            ];

  const objectEditorItem =
    ALL_PALETTE_ITEMS.find((item) => item.id === objectEditorItemId) ?? PROP_ITEMS[0];
  const activeTerrainLayer = selectedLayerKey === 'terrainLane' ? 'lane' : 'grass';
  const activeTerrainSettings = layerSettings.tiles[activeTerrainLayer];

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-2 sm:p-4 overflow-hidden"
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
        className="rpg-window map-editor-window p-2.5 sm:p-3 flex flex-col gap-2 overflow-hidden"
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

          <div
            role="toolbar"
            aria-label="Secondary bar"
            className="order-3 flex flex-wrap items-center gap-1"
          >
            {([
              ['image', 'Image', <ImageIcon size={15} />],
              ['tiles', 'Tiles', <Box size={15} />],
              ['paths', 'Paths', <Route size={15} />],
              ['objects', 'Object', <Trees size={15} />],
            ] as const).map(([mode, label, icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => selectEditorMode(mode)}
                aria-pressed={editorMode === mode}
                title={`${label} mode`}
                data-gamepad-default={mode === 'tiles' ? 'true' : undefined}
                className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
                  editorMode === mode ? 'rpg-btn-active' : ''
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}

            <div className="h-7 border-l border-[#6b5237] mx-1" />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomIndex === 0}
                aria-label="Zoom out"
                title="Zoom out"
                className="rpg-btn px-1.5 py-1.5 disabled:opacity-45"
              >
                <Minus size={14} />
              </button>
              <input
                type="number"
                min="50"
                max="300"
                step="25"
                value={Math.round(zoom * 100)}
                onChange={(event) => {
                  const percentage = Number(event.target.value);
                  if (!Number.isFinite(percentage)) return;
                  const closestIndex = ZOOM_LEVELS.reduce(
                    (closest, level, index) =>
                      Math.abs(level * 100 - percentage) <
                      Math.abs(ZOOM_LEVELS[closest] * 100 - percentage)
                        ? index
                        : closest,
                    0
                  );
                  setZoomIndex(closestIndex);
                }}
                aria-label="Zoom percentage"
                title="Zoom percentage"
                className="rpg-well px-1 py-1 font-rpg-num text-[10px] text-[#ffe9b3] w-14 text-center"
              />
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomIndex === ZOOM_LEVELS.length - 1}
                aria-label="Zoom in"
                title="Zoom in"
                className="rpg-btn px-1.5 py-1.5 disabled:opacity-45"
              >
                <Plus size={14} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowGrid((v) => !v);
                setStatusMessage(`Tile grid ${!showGrid ? 'enabled' : 'disabled'}.`);
              }}
              aria-pressed={showGrid}
              className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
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
              className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
                mirrorSymmetry ? 'rpg-btn-active' : ''
              }`}
            >
              {icons.mirror && <img src={icons.mirror} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Mirror</span>
            </button>
            <div className="h-7 border-l border-[#6b5237] mx-1" />
            <button
              type="button"
              onClick={() => setEditorPanel('actions')}
              title="Open action editor"
              className="rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1"
            >
              <Workflow size={15} />
              <span className="hidden xl:inline">Action editor</span>
            </button>
          </div>

          <div
            role="toolbar"
            aria-label="Topbar"
            className="order-2 flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={handleOpenInGameMapDialog}
              title="Open map from in-game list"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <FolderOpen size={13} />
              <span>Open map</span>
            </button>
            <button
              type="button"
              onClick={handleOpenSaveMapDialog}
              title="Save map to in-game list"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <Save size={13} />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={editorMode === 'image' ? imageUndoStack.length === 0 : undoStack.length === 0}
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
              disabled={editorMode === 'image' ? imageRedoStack.length === 0 : redoStack.length === 0}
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
              onClick={handleExportMap}
              title="Export map JSON file"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <Download size={13} />
              <span>Export</span>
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
        <div className="flex-1 min-h-0 grid grid-cols-[48px_minmax(0,1fr)] lg:grid-cols-[48px_minmax(0,1fr)_312px] gap-2 overflow-y-auto lg:overflow-hidden content-start lg:content-stretch pr-0.5 lg:pr-0">
          {/* Box 1: Icon-only Vertical Toolbox (no horizontal scrollbar) */}
          <aside
            aria-label="Map editor tools"
            className="rpg-panel w-full p-1.5 flex flex-col items-center gap-1.5 min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden"
          >
            {toolItems.map((tool) => {
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.id);
                    if (tool.id === 'addPoint' || tool.id === 'erasePath' || tool.id === 'erasePoint') {
                      setSelectedLayerMode('path');
                      setSelectedLayerKey('lane');
                    }
                    setStatusMessage(`Tool: ${tool.label}`);
                  }}
                  title={tool.label}
                  aria-label={tool.label}
                  aria-pressed={active}
                  data-gamepad-default={
                    tool.id ===
                    (editorMode === 'tiles' || editorMode === 'image'
                      ? 'brush'
                      : 'select')
                      ? 'true'
                      : undefined
                  }
                  className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                    active ? 'rpg-btn-active' : ''
                  }`}
                >
                  {tool.icon}
                </button>
              );
            })}
          </aside>

          {/* Center: Interactive Battlefield Map / Sprite Viewport */}
          <main
            ref={viewportMainRef}
            className="rpg-well relative min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden bg-[#151c10]"
          >
            <div className="h-9 min-h-9 max-h-9 flex items-center justify-between gap-2 px-2.5 bg-[#1b1420]/90 border-b border-[#4d3c2b] text-[10px] text-[#d4c3a2] shrink-0 overflow-hidden">
              <span className="flex-1 min-w-0 truncate">
                {editorMode === 'image'
                  ? activeTool === 'select'
                    ? `Drag a rectangle to select pixels for fill; click a pixel to pick color (${selectedImageSprite?.key ?? 'sprite'})`
                    : activeTool === 'eraser'
                      ? `Click or drag pixels to erase · auto-saved to map`
                      : `Click or drag pixels to draw (${imageColor}) · auto-saved to map`
                  : editorMode === 'tiles' && activeTool === 'select'
                    ? 'Drag a rectangle to select tiles; click a tile to inspect it'
                    : editorMode === 'paths' && activeTool === 'select'
                      ? 'Click a path line or point, or drag a box to select points'
                      : editorMode === 'paths' && activeTool === 'addPoint'
                        ? selectedPathObj
                          ? `Click map to add a point to ${selectedPathObj.name}`
                          : 'Click map to start a new path'
                        : editorMode === 'paths' && activeTool === 'erasePath'
                          ? 'Click a path line or point to erase that path'
                          : editorMode === 'paths' && activeTool === 'erasePoint'
                            ? 'Click a path point to remove it'
                            : editorMode === 'objects' && activeTool === 'select'
                              ? 'Click or drag to select props, units, and buildings'
                              : selectedLayerMode === 'objects' && layerSettings.objects.procedural
                                ? `Point Mode: ${proceduralObjects.length} procedural unit placements previewed`
                                  : activeTool === 'select'
                                    ? 'Click to inspect or drag to box-select objects'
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
              <span className="font-rpg-num text-[#ffe9b3] whitespace-nowrap shrink-0">
                {editorMode === 'image'
                  ? selectedImageSprite
                    ? hoverImagePixel
                      ? `Pixel (${hoverImagePixel.x}, ${hoverImagePixel.y}) · ${selectedImageSprite.w} × ${selectedImageSprite.h}`
                      : `${selectedImageSprite.w} × ${selectedImageSprite.h} px`
                    : 'No sprite'
                  : hoverCoords
                    ? `Tile (${hoverCoords.col}, ${hoverCoords.row}) · ${hoverCoords.x}, ${hoverCoords.y}`
                    : `${WORLD_WIDTH} × ${WORLD_HEIGHT}`}
              </span>
              {editorMode === 'image' && selectedPixelArea && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => applyPixelArea(false)}
                    title={`Fill selected pixels with ${imageColor}`}
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Fill area
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPixelArea(true)}
                    title="Clear selected pixels"
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Clear area
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPixelArea(null)}
                    aria-label="Clear pixel selection"
                    className="rpg-btn w-6 h-6 flex items-center justify-center"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              {editorMode === 'tiles' && selectedTileArea && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => applyTileArea(false)}
                    title={`Fill selected tiles with ${activeBrush.label}`}
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Fill area
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTileArea(true)}
                    title="Clear selected tile overrides"
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Clear area
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTileArea(null)}
                    aria-label="Clear tile selection"
                    className="rpg-btn w-6 h-6 flex items-center justify-center"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={viewportScrollRef}
              className="flex-1 min-h-0 overflow-auto p-2.5 flex"
            >
              {editorMode === 'image' ? (
                <div
                  style={{
                    width: `${imageDisplayW}px`,
                    height: `${imageDisplayH}px`,
                  }}
                  className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38] bg-[#1e1722]"
                >
                  {selectedImageSprite && (
                    <>
                      <svg
                        viewBox={`0 0 ${selectedImageSprite.w} ${selectedImageSprite.h}`}
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <defs>
                          <pattern id="image-checker" width="2" height="2" patternUnits="userSpaceOnUse">
                            <rect x="0" y="0" width="1" height="1" fill="#2a2230" />
                            <rect x="1" y="0" width="1" height="1" fill="#1e1824" />
                            <rect x="0" y="1" width="1" height="1" fill="#1e1824" />
                            <rect x="1" y="1" width="1" height="1" fill="#2a2230" />
                          </pattern>
                        </defs>
                        <rect width={selectedImageSprite.w} height={selectedImageSprite.h} fill="url(#image-checker)" />
                      </svg>
                      <canvas
                        ref={imageCanvasRef}
                        aria-label={`Pixel editor for ${selectedImageSprite.key}`}
                        onPointerDown={handleImagePointerDown}
                        onPointerMove={handleImagePointerMove}
                        onPointerUp={(e) => handleImagePointerUp(e)}
                        onPointerCancel={() => {
                          imageSelectionDragRef.current = null;
                          setImageSelectionBox(null);
                          if (imageStrokeDirtyRef.current) {
                            commitImageEdit();
                          }
                        }}
                        onPointerLeave={() => {
                          setHoverImagePixel(null);
                          if (imageStrokeDirtyRef.current) {
                            commitImageEdit();
                          }
                        }}
                        className="pixel-img relative z-10 w-full h-full block touch-none cursor-crosshair"
                      />
                      <svg
                        viewBox={`0 0 ${selectedImageSprite.w} ${selectedImageSprite.h}`}
                        preserveAspectRatio="none"
                        className="absolute inset-0 z-20 w-full h-full pointer-events-none"
                      >
                        {showGrid && selectedImageSprite.w <= 96 && selectedImageSprite.h <= 96 && (
                          <g opacity={0.28}>
                            {Array.from({ length: selectedImageSprite.w + 1 }, (_, gx) => (
                              <line
                                key={`px-${gx}`}
                                x1={gx}
                                y1={0}
                                x2={gx}
                                y2={selectedImageSprite.h}
                                stroke="#d4c3a2"
                                strokeWidth={0.05}
                              />
                            ))}
                            {Array.from({ length: selectedImageSprite.h + 1 }, (_, gy) => (
                              <line
                                key={`py-${gy}`}
                                x1={0}
                                y1={gy}
                                x2={selectedImageSprite.w}
                                y2={gy}
                                stroke="#d4c3a2"
                                strokeWidth={0.05}
                              />
                            ))}
                          </g>
                        )}
                        {selectedPixelArea && (
                          <rect
                            x={selectedPixelArea.x1}
                            y={selectedPixelArea.y1}
                            width={selectedPixelArea.x2 - selectedPixelArea.x1 + 1}
                            height={selectedPixelArea.y2 - selectedPixelArea.y1 + 1}
                            fill="rgba(56, 189, 248, 0.22)"
                            stroke="#38bdf8"
                            strokeWidth={Math.max(0.12, selectedImageSprite.w / 180)}
                            strokeDasharray={`${Math.max(0.3, selectedImageSprite.w / 48)} ${Math.max(0.2, selectedImageSprite.w / 72)}`}
                          />
                        )}
                        {imageSelectionBox && (
                          <rect
                            x={Math.min(imageSelectionBox.x1, imageSelectionBox.x2)}
                            y={Math.min(imageSelectionBox.y1, imageSelectionBox.y2)}
                            width={Math.abs(imageSelectionBox.x2 - imageSelectionBox.x1) + 1}
                            height={Math.abs(imageSelectionBox.y2 - imageSelectionBox.y1) + 1}
                            fill="rgba(56, 189, 248, 0.16)"
                            stroke="#38bdf8"
                            strokeWidth={Math.max(0.1, selectedImageSprite.w / 220)}
                            strokeDasharray={`${Math.max(0.25, selectedImageSprite.w / 60)} ${Math.max(0.15, selectedImageSprite.w / 90)}`}
                          />
                        )}
                        {hoverImagePixel && (
                          <rect
                            x={hoverImagePixel.x}
                            y={hoverImagePixel.y}
                            width={1}
                            height={1}
                            fill="none"
                            stroke={
                              activeTool === 'eraser'
                                ? '#f87171'
                                : activeTool === 'select'
                                  ? '#38bdf8'
                                  : '#fde047'
                            }
                            strokeWidth={0.12}
                          />
                        )}
                      </svg>
                    </>
                  )}
                </div>
              ) : (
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
                    selectionDragRef.current = null;
                    setSelectionBox(null);
                    stopPainting();
                  }}
                  onMouseUp={handleCanvasPointerUp}
                  className="w-full h-full block cursor-crosshair"
                >
                  <defs>
                    {tileSpriteUrls[grassPreviewId] && (
                      <pattern
                        id="editor-pattern-grass0"
                        width={CELL_SIZE}
                        height={CELL_SIZE}
                        patternUnits="userSpaceOnUse"
                      >
                        <image
                          href={tileSpriteUrls[grassPreviewId]}
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          preserveAspectRatio="none"
                        />
                      </pattern>
                    )}
                    {tileSpriteUrls[stonePreviewId] && (
                      <pattern
                        id="editor-pattern-stone0"
                        width={CELL_SIZE}
                        height={CELL_SIZE}
                        patternUnits="userSpaceOnUse"
                      >
                        <image
                          href={tileSpriteUrls[stonePreviewId]}
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          preserveAspectRatio="none"
                        />
                      </pattern>
                    )}
                    {pathPreviewId && tileSpriteUrls[pathPreviewId] && (
                      <pattern
                        id="editor-path-pattern"
                        width={CELL_SIZE}
                        height={CELL_SIZE}
                        patternUnits="userSpaceOnUse"
                      >
                        <image
                          href={tileSpriteUrls[pathPreviewId]}
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          preserveAspectRatio="none"
                        />
                      </pattern>
                    )}
                  </defs>

                  {/* Base Terrain Layer (Sprites vs Procedural tiling) */}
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

                  {/* Painted Terrain Tiles */}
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
                        (itemId !== 'grass0' && itemId !== 'stone0'
                          ? true
                          : enabledSprites.includes(itemId));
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

                  {/* Painted Floor Debris */}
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

                  {/* Lane & Center Plaza Pathing Guides */}
                  {layersVisible.lane && (
                    <g>
                      <circle
                        cx={baseMap.buildings.centerPlaza.x}
                        cy={baseMap.buildings.centerPlaza.y}
                        r={190}
                        fill="none"
                        stroke="#b7a175"
                        strokeWidth={5}
                        strokeDasharray="18 12"
                        opacity={0.7}
                      />
                      {showPathRegions &&
                        mapPaths.map((path) => {
                          if (!path.closed || path.points.length < 3) return null;
                          const regionD = `M ${path.points[0].x} ${path.points[0].y} ${path.points
                            .slice(1)
                            .map((pt) => `L ${pt.x} ${pt.y}`)
                            .join(' ')} Z`;
                          return (
                            <path
                              key={`region-${path.id}`}
                              d={regionD}
                              fill="rgba(56, 189, 248, 0.18)"
                              stroke="none"
                              pointerEvents="none"
                            />
                          );
                        })}
                      {showLanePath && (
                        <>
                          {mapPaths.map((path, pathIdx) => {
                            const hasLine = path.points.length >= 2;
                            const d = hasLine
                              ? `M ${path.points[0].x} ${path.points[0].y} ${path.points
                                  .slice(1)
                                  .map((pt) => `L ${pt.x} ${pt.y}`)
                                  .join(' ')}${path.closed && path.points.length >= 3 ? ' Z' : ''}`
                              : '';
                            const isPathSelected =
                              selectedPathId === path.id && selectedEntity.source === 'path';
                            return (
                              <g key={path.id}>
                                {hasLine && !hidePathLines && layerSettings.path.sprites.length > 0 && (
                                  <path
                                    d={d}
                                    fill="none"
                                    stroke={
                                      pathPreviewId && tileSpriteUrls[pathPreviewId]
                                        ? 'url(#editor-path-pattern)'
                                        : '#fbbf24'
                                    }
                                    strokeWidth={layerSettings.path.width}
                                    opacity={0.28}
                                    pointerEvents="none"
                                  />
                                )}
                                {hasLine && !hidePathLines && (
                                  <path
                                    d={d}
                                    fill="none"
                                    stroke={isPathSelected ? '#38bdf8' : '#fbbf24'}
                                    strokeWidth={isPathSelected ? 8 : 6}
                                    strokeDasharray="36 22"
                                    opacity={isPathSelected ? 0.95 : 0.75}
                                    pointerEvents="none"
                                  />
                                )}
                                {hasLine && !hidePathLines && (
                                  <path
                                    d={d}
                                    fill="none"
                                    stroke="transparent"
                                    strokeWidth={28}
                                    pointerEvents={
                                      editorMode === 'paths' && activeTool === 'select'
                                        ? 'stroke'
                                        : 'none'
                                    }
                                    onClick={(e) => handleSelectMapObject(e, buildPathEntity(path))}
                                  />
                                )}
                                {path.points.map((point, ptIdx) => {
                                  const pointEntityId = `${path.id}:${ptIdx}`;
                                  const selected =
                                    (selectedEntity.source === 'pathPoint' &&
                                      selectedEntity.id === pointEntityId) ||
                                    isBoxSelected('pathPoint', pointEntityId);
                                  const ptLabel =
                                    pathIdx === 0 && path.points.length === 2
                                      ? ptIdx === 0
                                        ? 'START'
                                        : 'END'
                                      : `P${ptIdx + 1}`;
                                  return (
                                    <g
                                      key={pointEntityId}
                                      pointerEvents={
                                        editorMode === 'paths' && activeTool === 'select'
                                          ? 'all'
                                          : 'none'
                                      }
                                      onClick={(e) =>
                                        handleSelectMapObject(e, buildPathPointEntity(path, ptIdx))
                                      }
                                    >
                                      {selected && (
                                        <circle
                                          cx={point.x}
                                          cy={point.y}
                                          r={28}
                                          fill="none"
                                          stroke="#fde047"
                                          strokeWidth={6}
                                          pointerEvents="none"
                                        />
                                      )}
                                      <circle
                                        cx={point.x}
                                        cy={point.y}
                                        r={18}
                                        fill={selectedLayerMode === 'path' ? '#38bdf8' : '#fbbf24'}
                                        stroke={selected ? '#fde047' : '#fff5db'}
                                        strokeWidth={4}
                                      />
                                      <text
                                        x={point.x}
                                        y={point.y - 28}
                                        textAnchor="middle"
                                        fill="#fff5db"
                                        fontSize={18}
                                        fontWeight="bold"
                                        pointerEvents="none"
                                      >
                                        {ptLabel}
                                      </text>
                                    </g>
                                  );
                                })}
                              </g>
                            );
                          })}
                          <circle
                            cx={baseMap.buildings.centerPlaza.x}
                            cy={baseMap.buildings.centerPlaza.y}
                            r={26}
                            fill="#fde047"
                            opacity={0.75}
                            pointerEvents={
                              activeTool === 'select' && editorMode !== 'objects' ? 'none' : 'all'
                            }
                            onClick={(e) =>
                              handleSelectMapObject(e, {
                                source: 'structure',
                                title: 'Center Plaza',
                                kind: 'Lane Objective Hub',
                                behavior: 'Built-in map landmark',
                                x: baseMap.buildings.centerPlaza.x,
                                y: baseMap.buildings.centerPlaza.y,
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
                  {showGrid && (layersVisible.terrain || layersVisible.terrainLane) && (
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
                      {(baseMap.obstacles ?? []).map((obs, idx) => {
                        if (snapshot.removedObstacleIndices.includes(idx)) return null;
                        const isMine = obs.kind === 'goldMine';
                        const isBuilding =
                          obs.kind.startsWith('building') || obs.kind === 'forgeBuilding';
                        const obsSelectable = activeTool !== 'select' || editorMode === 'objects';
                        const spriteKey =
                          obs.kind === 'forgeBuilding'
                            ? obs.team === 'red'
                              ? 'forgered'
                              : 'forgeblue'
                            : obs.kind;
                        const dimensions = getEditorSpriteDimensions(
                          spriteKey,
                          obs.kind === 'forgeBuilding' ? { width: 56, height: 68 } : undefined
                        );
                        return (
                          <g
                            key={`${obs.kind}-${idx}`}
                            pointerEvents={obsSelectable ? undefined : 'none'}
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
                                spriteKey,
                              })
                            }
                          >
                            {renderMapSprite(
                              spriteKey,
                              `obstacle-${obs.kind}-${idx}`,
                              obs.x,
                              obs.y,
                              dimensions.width,
                              dimensions.height,
                              obsSelectable ? 'all' : 'none'
                            )}
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Built-in Jungle Camps */}
                  {layersVisible.camps && (
                    <g>
                      {baseMap.camps.map((camp) => {
                        if (snapshot.removedCampIds.includes(camp.id)) return null;
                        const spriteKey = `creep_${camp.kind}`;
                        const dimensions = getEditorSpriteDimensions(spriteKey);
                        const campSelectable = activeTool !== 'select' || editorMode === 'objects';
                        return (
                          <g
                            key={camp.id}
                            pointerEvents={campSelectable ? undefined : 'none'}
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
                                spriteKey,
                              })
                            }
                          >
                            {renderMapSprite(
                              spriteKey,
                              `camp-${camp.id}`,
                              camp.x,
                              camp.y,
                              dimensions.width,
                              dimensions.height,
                              campSelectable ? 'all' : 'none'
                            )}
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Bases, Forges & Towers */}
                  {layersVisible.buildings && (
                    <g>
                      {baseMap.buildings.landmarks.map((building, index) => {
                        if (snapshot.removedBuildingIndices.includes(index)) return null;
                        const isMine = building.kind === 'goldMine';
                        const buildingSelectable = activeTool !== 'select' || editorMode === 'objects';
                        const spriteKey =
                          building.kind === 'forgeBuilding'
                            ? building.team === 'red'
                              ? 'forgered'
                              : 'forgeblue'
                            : building.kind;
                        const dimensions = getEditorSpriteDimensions(
                          spriteKey,
                          building.kind === 'forgeBuilding' ? { width: 56, height: 68 } : undefined
                        );
                        return (
                          <g
                            key={`landmark-${building.kind}-${index}`}
                            pointerEvents={buildingSelectable ? undefined : 'none'}
                            onClick={(e) =>
                              handleSelectMapObject(e, {
                                id: String(index),
                                source: 'building',
                                title: building.kind,
                                kind: isMine ? 'Gold Mine' : 'Landmark Building',
                                behavior: 'Built-in map building',
                                x: building.x,
                                y: building.y,
                                radius: building.radius,
                                blocksPathfinding: building.blocksPathfinding,
                                spriteKey,
                              })
                            }
                          >
                            {renderMapSprite(
                              spriteKey,
                              `landmark-${building.kind}-${index}`,
                              building.x,
                              building.y,
                              dimensions.width,
                              dimensions.height,
                              buildingSelectable ? 'all' : 'none'
                            )}
                          </g>
                        );
                      })}
                      {(['blue', 'red'] as const).map((team) => {
                        const fountain = baseMap.buildings.fountains[team];
                        const forge = baseMap.buildings.forges[team];
                        const tower = baseMap.buildings.towers[team];
                        const structureSelectable = activeTool !== 'select' || editorMode === 'objects';
                        const structures = [
                          {
                            id: `fountain-${team}`,
                            title: `${team === 'blue' ? 'Blue' : 'Red'} Fountain`,
                            kind: 'Citadel Spawn',
                            point: fountain,
                            spriteKey: `fountain${team}`,
                            dimensions: { width: 96, height: 96 },
                          },
                          {
                            id: `forge-${team}`,
                            title: `${team === 'blue' ? 'Blue' : 'Red'} Forge`,
                            kind: 'Item Shop',
                            point: forge,
                            spriteKey: `forge${team}`,
                            dimensions: { width: 56, height: 68 },
                          },
                          {
                            id: `tower-${team}`,
                            title: `${team === 'blue' ? 'Blue' : 'Red'} Tower`,
                            kind: 'Defense Turret',
                            point: tower,
                            spriteKey: `tower${team}`,
                            dimensions: { width: 80, height: 120 },
                          },
                        ];
                        return (
                          <g key={team}>
                            {structures.map(({ id, title, kind, point, spriteKey, dimensions }) => (
                              <g
                                key={`${spriteKey}-${team}`}
                                pointerEvents={structureSelectable ? undefined : 'none'}
                                onClick={(e) =>
                                  handleSelectMapObject(e, {
                                    id,
                                    source: 'structure',
                                    title,
                                    kind,
                                    behavior: 'Core base structure',
                                    x: point.x,
                                    y: point.y,
                                    radius: point.radius,
                                    team,
                                    spriteKey,
                                  })
                                }
                              >
                                {renderMapSprite(
                                  spriteKey,
                                  `${spriteKey}-${team}`,
                                  point.x,
                                  point.y,
                                  dimensions.width,
                                  dimensions.height,
                                  structureSelectable ? 'all' : 'none'
                                )}
                              </g>
                            ))}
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
                            ? layersVisible.buildings
                            : layersVisible.camps;
                      if (!visible) return null;
                      const placedSelectable =
                        activeTool !== 'select' || editorMode === 'objects';
                      const selected =
                        selectedEntity.id === placed.id || isBoxSelected('placed', placed.id);
                      return (
                        <g
                          key={placed.id}
                          pointerEvents={placedSelectable ? undefined : 'none'}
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
                          {selected && (
                            <circle
                              cx={placed.x}
                              cy={placed.y}
                              r={Math.max(20, placed.radius)}
                              fill="none"
                              stroke="#fde047"
                              strokeWidth={7}
                              pointerEvents="none"
                            />
                          )}
                          {renderMapSprite(
                            placed.spriteKey,
                            `placed-${placed.id}`,
                            placed.x,
                            placed.y,
                            placed.drawSize,
                            placed.drawSize,
                            placedSelectable ? 'all' : 'none'
                          )}
                        </g>
                      );
                    })}
                  </g>

                  {layersVisible.camps && proceduralObjects.length > 0 && (
                    <g pointerEvents="none">
                      {proceduralObjects.map((placed) => {
                        const item = UNIT_ITEMS.find((candidate) => candidate.id === placed.itemId);
                        if (!item) return null;
                        const url = tileSpriteUrls[item.id];
                        return (
                          <g key={placed.id}>
                            {url && renderMapSprite(
                              item.id,
                              `procedural-${placed.id}`,
                              placed.x,
                              placed.y,
                              item.drawSize,
                              item.drawSize
                            )}
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {boxSelectedEntities.map((entity) => (
                    <circle
                      key={`${entity.source}-${entity.id}`}
                      cx={entity.x}
                      cy={entity.y}
                      r={Math.max(28, entity.radius + 10)}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={5}
                      strokeDasharray="10 7"
                      pointerEvents="none"
                    />
                  ))}

                  {editorMode === 'tiles' && selectedTileArea && (
                    <rect
                      x={selectedTileArea.col1 * CELL_SIZE}
                      y={selectedTileArea.row1 * CELL_SIZE}
                      width={(selectedTileArea.col2 - selectedTileArea.col1 + 1) * CELL_SIZE}
                      height={(selectedTileArea.row2 - selectedTileArea.row1 + 1) * CELL_SIZE}
                      fill="rgba(56, 189, 248, 0.18)"
                      stroke="#38bdf8"
                      strokeWidth={6}
                      strokeDasharray="18 10"
                      pointerEvents="none"
                    />
                  )}

                  {selectionBox && (
                    <rect
                      x={Math.min(selectionBox.x1, selectionBox.x2)}
                      y={Math.min(selectionBox.y1, selectionBox.y2)}
                      width={Math.abs(selectionBox.x2 - selectionBox.x1)}
                      height={Math.abs(selectionBox.y2 - selectionBox.y1)}
                      fill="rgba(56, 189, 248, 0.14)"
                      stroke="#38bdf8"
                      strokeWidth={3}
                      strokeDasharray="12 8"
                      pointerEvents="none"
                    />
                  )}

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
              )}
            </div>
          </main>

          {/* Box 2: Properties -> (Color Palette / Object Editor) -> Layers -> Layer Options -> Palettes */}
          <aside className="rpg-panel p-2.5 col-span-2 lg:col-span-1 flex flex-col sm:grid sm:grid-cols-2 lg:flex lg:flex-col gap-3 min-h-[540px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden">
            {/* Sub-column A: Properties -> Color Palette / Object Editor -> Layers -> Layer Options */}
            <div className="flex flex-col gap-3">
              {/* 1. Properties */}
              <section className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                    {icons.settings && <img src={icons.settings} alt="" className="pixel-img w-3.5 h-3.5" />}
                    <span>PROPERTIES</span>
                  </div>
                  {editorMode !== 'image' && canDeleteSelected && (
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

                {editorMode === 'image' ? (
                  <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
                    {selectedImageSprite ? (
                      <>
                        <div className="flex items-center gap-2">
                          <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
                            <img
                              src={customSprites[selectedImageSprite.key] ?? getSpriteDataUrl(selectedImageSprite.key)}
                              alt={selectedImageSprite.key}
                              className="pixel-img max-w-8 max-h-8 object-contain"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[10px] text-[#fff5db] truncate">{selectedImageSprite.key}</div>
                            <div className="text-[9px] text-[#c7baaa] truncate">{selectedImageSprite.category}</div>
                            <div className="text-[8px] text-[#e6b85f] truncate">
                              {customSprites[selectedImageSprite.key]
                                ? 'Edited · Auto-saved to map'
                                : 'Default sprite'}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2] border-t border-[#3b2d22] pt-1.5">
                          <span>Dimensions</span>
                          <span className="font-rpg-num text-right text-[#ffe9b3]">
                            {selectedImageSprite.w} × {selectedImageSprite.h} px
                          </span>
                          <span>Active color</span>
                          <span className="font-rpg-num text-right text-[#ffe9b3] inline-flex items-center justify-end gap-1.5">
                            <span
                              className="w-3 h-3 border border-[#4d3c2b] inline-block"
                              style={{ backgroundColor: imageColor }}
                            />
                            {imageColor.toUpperCase()}
                          </span>
                          <span>Pixel</span>
                          <span className="font-rpg-num text-right text-[#ffe9b3]">
                            {hoverImagePixel
                              ? `${hoverImagePixel.x}, ${hoverImagePixel.y}`
                              : inspectedPixel
                                ? `${inspectedPixel.x}, ${inspectedPixel.y}`
                                : '—'}
                          </span>
                          {inspectedPixel && (
                            <>
                              <span>Picked RGBA</span>
                              <span className="font-rpg-num text-right text-[#ffe9b3]">
                                {inspectedPixel.alpha === 0
                                  ? 'Transparent'
                                  : `${inspectedPixel.color.toUpperCase()} (${inspectedPixel.alpha})`}
                              </span>
                            </>
                          )}
                          {selectedPixelArea && (
                            <>
                              <span>Selection</span>
                              <span className="font-rpg-num text-right text-[#7dd3fc]">
                                {selectedPixelArea.x2 - selectedPixelArea.x1 + 1} ×{' '}
                                {selectedPixelArea.y2 - selectedPixelArea.y1 + 1} px
                              </span>
                            </>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="text-[9px] text-[#c7baaa]">Select a sprite from the collection.</div>
                    )}
                  </div>
                ) : (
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
                      <div className="text-[11px] text-[#fff5db] truncate">
                        {boxSelectedEntities.length > 1
                          ? `${boxSelectedEntities.length} objects selected`
                          : selectedEntity.title}
                      </div>
                      <div className="text-[9px] text-[#c7baaa] truncate">{selectedEntity.kind}</div>
                      <div className="text-[8px] text-[#e6b85f] truncate">{selectedEntity.behavior}</div>
                    </div>
                  </div>

                  {selectedEntity.source === 'tile' && (
                    <label className="text-[9px] text-[#d4c3a2] flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
                      Terrain tile
                      <select
                        value={
                          (selectedEntity.id && snapshot.paintedTiles[selectedEntity.id]) ??
                          getDefaultTileKindFromMap(
                            baseMap,
                            Number(selectedEntity.id?.split(',')[0] ?? 0),
                            Number(selectedEntity.id?.split(',')[1] ?? 0)
                          )
                        }
                        onChange={(event) => updateSelectedTile(event.target.value)}
                        className="rpg-well max-w-36 px-1 py-1 text-[9px]"
                      >
                        {TILE_MODE_ITEMS.map((item) => (
                          <option key={item.id} value={item.id}>{item.label}</option>
                        ))}
                      </select>
                    </label>
                  )}

                  {(selectedEntity.source === 'path' || selectedEntity.source === 'pathPoint') &&
                    selectedPathObj && (
                      <div className="flex flex-col gap-1.5 border-t border-[#3b2d22] pt-1.5 text-[9px] text-[#d4c3a2]">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-[#ffe9b3] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedPathObj.closed)}
                              onChange={(event) =>
                                togglePathClosed(selectedPathObj.id, event.target.checked)
                              }
                              className="rpg-checkbox"
                            />
                            Closed path
                          </label>
                          {selectedEntity.source === 'pathPoint' && (
                            <button
                              type="button"
                              onClick={() => selectPathLine(selectedPathObj)}
                              className="rpg-btn px-1.5 py-0.5 text-[8px]"
                            >
                              Path info
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[#ffe9b3]">
                          <span>Points ({selectedPathObj.points.length})</span>
                          <span className="text-[8px] text-[#c7baaa]">Click to select</span>
                        </div>
                        <div className="max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
                          {selectedPathObj.points.map((pt, ptIndex) => {
                            const ptId = `${selectedPathObj.id}:${ptIndex}`;
                            const isPtActive =
                              selectedEntity.source === 'pathPoint' && selectedEntity.id === ptId;
                            return (
                              <button
                                key={ptId}
                                type="button"
                                onClick={() => selectPathPointItem(selectedPathObj, ptIndex)}
                                aria-pressed={isPtActive}
                                className={`rpg-btn px-2 py-1 text-[9px] flex items-center justify-between gap-2 text-left shrink-0 ${
                                  isPtActive ? 'rpg-btn-active' : ''
                                }`}
                              >
                                <span className="truncate text-[#fff5db]">
                                  Point {ptIndex + 1}
                                </span>
                                <span className="font-rpg-num text-[#ffe9b3] shrink-0">
                                  {Math.round(pt.x)}, {Math.round(pt.y)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  <div className="grid grid-cols-2 items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2] border-t border-[#3b2d22] pt-1.5">
                    <label htmlFor="selected-x">World X</label>
                    <input
                      id="selected-x"
                      type="number"
                      min="0"
                      max={WORLD_WIDTH}
                      value={selectedEntity.x}
                      disabled={
                        boxSelectedEntities.length > 1 ||
                        selectedEntity.source === 'tile' ||
                        selectedEntity.source === 'path' ||
                        selectedEntity.source === 'none' ||
                        selectedEntity.source === 'palette'
                      }
                      onChange={(event) => updateSelectedProperty('x', Number(event.target.value))}
                      className="rpg-well w-full px-1 py-0.5 text-right font-rpg-num text-[#ffe9b3] disabled:opacity-50"
                    />
                    <label htmlFor="selected-y">World Y</label>
                    <input
                      id="selected-y"
                      type="number"
                      min="0"
                      max={WORLD_HEIGHT}
                      value={selectedEntity.y}
                      disabled={
                        boxSelectedEntities.length > 1 ||
                        selectedEntity.source === 'tile' ||
                        selectedEntity.source === 'path' ||
                        selectedEntity.source === 'none' ||
                        selectedEntity.source === 'palette'
                      }
                      onChange={(event) => updateSelectedProperty('y', Number(event.target.value))}
                      className="rpg-well w-full px-1 py-0.5 text-right font-rpg-num text-[#ffe9b3] disabled:opacity-50"
                    />
                    <span>Tile Col / Row</span>
                    <span className="font-rpg-num text-right text-[#ffe9b3]">
                      {Math.floor(selectedEntity.x / CELL_SIZE)}, {Math.floor(selectedEntity.y / CELL_SIZE)}
                    </span>
                    <label htmlFor="selected-radius">Radius</label>
                    <input
                      id="selected-radius"
                      type="number"
                      min="1"
                      max="500"
                      value={selectedEntity.radius}
                      disabled={
                        boxSelectedEntities.length > 1 ||
                        selectedEntity.source === 'camp' ||
                        (selectedEntity.source === 'structure' && !selectedEntity.id) ||
                        selectedEntity.source === 'tile' ||
                        selectedEntity.source === 'path' ||
                        selectedEntity.source === 'pathPoint' ||
                        selectedEntity.source === 'none' ||
                        selectedEntity.source === 'palette'
                      }
                      onChange={(event) => updateSelectedProperty('radius', Number(event.target.value))}
                      className="rpg-well w-full px-1 py-0.5 text-right font-rpg-num text-[#ffe9b3] disabled:opacity-50"
                    />
                    {selectedEntity.team && (
                      <>
                        <span>Team:</span>
                        <span className="text-right uppercase text-[#ffe9b3]">{selectedEntity.team}</span>
                      </>
                    )}
                    {selectedEntity.blocksPathfinding !== undefined && (
                      <>
                        <span>Blocks Path:</span>
                        <input
                          type="checkbox"
                          checked={selectedEntity.blocksPathfinding}
                          disabled={boxSelectedEntities.length > 1}
                          onChange={(event) =>
                            updateSelectedProperty('blocksPathfinding', event.target.checked)
                          }
                          aria-label="Blocks pathfinding"
                          className="justify-self-end accent-[#e6b85f]"
                        />
                      </>
                    )}
                  </div>
                </div>
                )}
              </section>

              {/* Color Palette (below Properties in Image mode) */}
              {editorMode === 'image' && (
                <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#ffe9b3] tracking-wider">COLOR PALETTE</span>
                    <span className="font-rpg-num text-[8px] text-[#c7baaa]">{imageColor.toUpperCase()}</span>
                  </div>
                  <div className="rpg-well p-1.5 flex flex-col gap-2">
                    <div className="grid grid-cols-6 gap-1">
                      {[
                        '#f4d35e',
                        '#ee964b',
                        '#f95738',
                        '#8d3f66',
                        '#6c4a8f',
                        '#4b78a8',
                        '#55a078',
                        '#a8c66c',
                        '#f5ebd1',
                        '#28232d',
                        '#ffffff',
                        '#000000',
                      ].map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => selectPaletteColor(color)}
                          aria-label={`Select ${color}`}
                          aria-pressed={imageColor === color && activeTool === 'brush'}
                          className={`w-full h-6 border-2 ${
                            imageColor === color && activeTool === 'brush'
                              ? 'border-white'
                              : 'border-[#4d3c2b]'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                    <div className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
                      <span className="shrink-0">Custom color</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <input
                          type="text"
                          value={imageColorInput}
                          onChange={(event) => {
                            const nextVal = event.target.value;
                            setImageColorInput(nextVal);
                            const parsed = normalizeHexColor(nextVal);
                            if (parsed) {
                              setImageColor(parsed);
                            }
                          }}
                          onBlur={() => {
                            const parsed = normalizeHexColor(imageColorInput);
                            if (parsed) {
                              setImageColor(parsed);
                              setImageColorInput(parsed);
                            } else {
                              setImageColorInput(imageColor);
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              const parsed = normalizeHexColor(imageColorInput);
                              if (parsed) {
                                setImageColor(parsed);
                                setImageColorInput(parsed);
                              } else {
                                setImageColorInput(imageColor);
                              }
                            }
                          }}
                          placeholder="#f4d35e"
                          aria-label="Custom color hex"
                          className="rpg-well font-rpg-num w-20 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                        />
                        <input
                          type="color"
                          value={imageColor}
                          onChange={(event) => selectPaletteColor(event.target.value)}
                          aria-label="Custom color picker"
                          className="h-6 w-8 bg-transparent cursor-pointer shrink-0"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Object Editor (under Properties, shown only in Object mode) */}
              {editorMode === 'objects' && (
                <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                      <Trees size={13} className="shrink-0" />
                      <span>OBJECT EDITOR</span>
                    </div>
                    <span className="text-[8px] text-[#c7baaa] truncate">
                      {objectEditorItem.kindHint}
                    </span>
                  </div>
                  <div className="rpg-well p-2 flex flex-col gap-2 text-[9px]">
                    <div className="flex items-center gap-2">
                      <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
                        <img
                          src={tileSpriteUrls[objectEditorItem.id]}
                          alt={objectEditorItem.label}
                          className="pixel-img max-w-8 max-h-8 object-contain"
                        />
                      </div>
                      <label className="min-w-0 flex-1 text-[9px] text-[#d4c3a2] flex flex-col gap-1">
                        <span>Object / unit</span>
                        <select
                          value={objectEditorItemId}
                          onChange={(event) => setObjectEditorItemId(event.target.value)}
                          className="rpg-well w-full px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                        >
                          <optgroup label="Props">
                            {PROP_ITEMS.map((item) => (
                              <option key={item.id} value={item.id}>{item.label}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Units and buildings">
                            {UNIT_ITEMS.map((item) => (
                              <option key={item.id} value={item.id}>{item.label}</option>
                            ))}
                          </optgroup>
                        </select>
                      </label>
                    </div>
                    <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-1 border-t border-[#3b2d22] pt-1.5">
                      <span>Display name</span>
                      <input
                        value={objectOverrides[objectEditorItem.id]?.label ?? objectEditorItem.label}
                        onChange={(event) =>
                          setObjectOverrides((current) => ({
                            ...current,
                            [objectEditorItem.id]: {
                              label: event.target.value,
                              radius: current[objectEditorItem.id]?.radius ?? objectEditorItem.defaultRadius,
                              drawSize: current[objectEditorItem.id]?.drawSize ?? objectEditorItem.drawSize,
                            },
                          }))
                        }
                        className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        ['Collision radius', 'radius', objectEditorItem.defaultRadius],
                        ['Sprite size', 'drawSize', objectEditorItem.drawSize],
                      ] as const).map(([label, property, defaultValue]) => (
                        <label key={property} className="text-[9px] text-[#d4c3a2] flex flex-col gap-1">
                          <span>{label}</span>
                          <input
                            type="number"
                            min="1"
                            max="500"
                            value={objectOverrides[objectEditorItem.id]?.[property] ?? defaultValue}
                            onChange={(event) =>
                              setObjectOverrides((current) => ({
                                ...current,
                                [objectEditorItem.id]: {
                                  label: current[objectEditorItem.id]?.label ?? objectEditorItem.label,
                                  radius: property === 'radius'
                                    ? Math.max(1, Number(event.target.value) || 1)
                                    : current[objectEditorItem.id]?.radius ?? objectEditorItem.defaultRadius,
                                  drawSize: property === 'drawSize'
                                    ? Math.max(1, Number(event.target.value) || 1)
                                    : current[objectEditorItem.id]?.drawSize ?? objectEditorItem.drawSize,
                                },
                              }))
                            }
                            className="rpg-well px-1.5 py-1 text-right text-[9px] font-rpg-num text-[#ffe9b3]"
                          />
                        </label>
                      ))}
                    </div>
                    <p className="text-[8px] text-[#c7baaa] m-0">
                      Applied to new placements in this editor session.
                    </p>
                  </div>
                </section>
              )}

              {/* Layer visibility */}
              <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                  {icons.layers && <img src={icons.layers} alt="" className="pixel-img w-3.5 h-3.5" />}
                  <span>LAYERS</span>
                </div>
                <div className="flex flex-col gap-1">
                  {visibleLayerDefs.map((layer) => {
                    const visible = layersVisible[layer.key];
                    const editable = isLayerEditable(layer.key);
                    return (
                      <div
                        key={layer.key}
                        className={`flex items-center gap-1 ${
                          selectedLayerKey === layer.key ? 'ring-1 ring-[#e6b85f]' : ''
                        } ${editable ? '' : 'opacity-50'}`}
                      >
                        <button
                          type="button"
                          onClick={() => selectLayer(layer.key)}
                          aria-pressed={selectedLayerKey === layer.key}
                          title={`Select ${layer.label} layer${editable ? '' : ' and switch editor mode'}`}
                          className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
                            visible ? '' : 'opacity-55'
                          } ${selectedLayerKey === layer.key ? 'rpg-btn-active' : ''}`}
                        >
                          <span className="truncate">{layer.label}</span>
                          <span className="font-rpg-num text-[9px] text-[#c7baaa] shrink-0">
                            {layer.key === 'terrain'
                              ? `${layerSettings.tiles.grass.procedural ? layerSettings.tiles.grass.pattern : 'fixed'}`
                              : layer.key === 'terrainLane'
                                ? `${layerSettings.tiles.lane.procedural ? layerSettings.tiles.lane.pattern : 'fixed'}`
                              : layer.key === 'lane'
                                ? `${layerSettings.path.width}px`
                                : layer.countLabel}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayer(layer.key)}
                          aria-label={`${visible ? 'Hide' : 'Show'} ${layer.label} layer`}
                          aria-pressed={visible}
                          className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
                        >
                          {icons.eye && (
                            <img
                              src={icons.eye}
                              alt=""
                              className={`pixel-img w-3.5 h-3.5 ${visible ? '' : 'grayscale opacity-50'}`}
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                    {icons.layers && <img src={icons.layers} alt="" className="pixel-img w-3.5 h-3.5" />}
                    <span>LAYER OPTIONS</span>
                  </div>
                  <span className="text-[8px] uppercase text-[#7dd3fc]">{editorMode}</span>
                </div>

                {editorMode === 'image' && (
                  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
                    <p className="text-[8px] text-[#c7baaa] m-0">
                      Every stroke automatically saves into this map’s custom sprites.
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={handleClearImageSprite}
                        disabled={!imageReady}
                        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
                      >
                        Clear sprite
                      </button>
                      <button
                        type="button"
                        onClick={handleRevertImageSprite}
                        disabled={!imageReady || !selectedImageSprite || !customSprites[selectedImageSprite.key]}
                        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
                      >
                        Revert default
                      </button>
                      <button
                        type="button"
                        onClick={handleExportImage}
                        disabled={!imageReady}
                        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
                      >
                        Export PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExportSpriteCollection()}
                        disabled={!imageReady}
                        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
                      >
                        Export Sheet
                      </button>
                    </div>
                  </div>
                )}

                {editorMode !== 'image' &&
                  selectedLayerMode === 'tiles' &&
                  (selectedLayerKey === 'terrain' || selectedLayerKey === 'terrainLane') && (
                  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
                    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={activeTerrainSettings.procedural}
                        onChange={(event) =>
                          setLayerSettings((current) => ({
                            ...current,
                            tiles: {
                              ...current.tiles,
                              [activeTerrainLayer]: {
                                ...current.tiles[activeTerrainLayer],
                                procedural: event.target.checked,
                              },
                            },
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
                          setLayerSettings((current) => ({
                            ...current,
                            tiles: {
                              ...current.tiles,
                              [activeTerrainLayer]: {
                                ...current.tiles[activeTerrainLayer],
                                pattern,
                              },
                            },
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
                )}

                {editorMode !== 'image' && selectedLayerMode === 'path' && (
                  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
                    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={showLanePath}
                        onChange={(event) => setShowLanePath(event.target.checked)}
                        className="rpg-checkbox"
                      />
                      Show path guide
                    </label>
                    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={hidePathLines}
                        onChange={(event) => setHidePathLines(event.target.checked)}
                        className="rpg-checkbox"
                      />
                      Hide dashed lines
                    </label>
                    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={showPathRegions}
                        onChange={(event) => setShowPathRegions(event.target.checked)}
                        className="rpg-checkbox"
                      />
                      Show regions
                    </label>
                  </div>
                )}

                {editorMode === 'objects' && selectedLayerMode === 'objects' && (
                  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
                    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={layerSettings.objects.procedural}
                        onChange={(event) =>
                          setLayerSettings((current) => ({
                            ...current,
                            objects: { ...current.objects, procedural: event.target.checked },
                          }))
                        }
                        className="rpg-checkbox"
                      />
                      Procedural object spread
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
                      <span>Units to spread</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={layerSettings.objects.spreadCount}
                        disabled={!layerSettings.objects.procedural}
                        onChange={(event) =>
                          setLayerSettings((current) => ({
                            ...current,
                            objects: {
                              ...current.objects,
                              spreadCount: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                            },
                          }))
                        }
                        className="rpg-well w-14 px-1 py-0.5 text-right text-[9px] disabled:opacity-45"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      {(['random', 'chess'] as const).map((pattern) => (
                        <button
                          key={pattern}
                          type="button"
                          disabled={!layerSettings.objects.procedural}
                          onClick={() =>
                            setLayerSettings((current) => ({
                              ...current,
                              objects: { ...current.objects, pattern },
                            }))
                          }
                          aria-pressed={layerSettings.objects.pattern === pattern}
                          className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
                            layerSettings.objects.pattern === pattern ? 'rpg-btn-active' : ''
                          }`}
                        >
                          {pattern}
                        </button>
                      ))}
                    </div>
                    <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                      {(['heroes', 'minions', 'neutrals', 'buildings'] as UnitTab[]).map((tab) => (
                        <div key={tab}>
                          <div className="text-[8px] uppercase text-[#b7d68b]">{tab}</div>
                          {UNIT_ITEMS.filter((item) => item.unitTab === tab).map((item) => (
                            <label key={item.id} className="flex items-center gap-1 text-[8px] text-[#d4c3a2]">
                              <input
                                type="checkbox"
                                checked={layerSettings.objects.unitTypes.includes(item.id)}
                                disabled={!layerSettings.objects.procedural}
                                onChange={() => toggleProceduralUnitType(item.id)}
                                className="rpg-checkbox"
                              />
                              <span className="truncate">{item.label}</span>
                            </label>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </section>
            </div>

            {/* Sub-column B: Palette Box */}
            <div className="border-t border-[#4d3c2b] pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-2.5 flex flex-col gap-3">
              {editorMode === 'image' ? (
                <section className="flex flex-col gap-1.5 min-h-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#ffe9b3] tracking-wider">SPRITE COLLECTION</span>
                    <span className="font-rpg-num text-[8px] text-[#c7baaa]">
                      {SPRITE_COLLECTION.sprites.length} sprites
                    </span>
                  </div>
                  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
                    <input
                      type="search"
                      value={imageSpriteSearch}
                      onChange={(event) => setImageSpriteSearch(event.target.value)}
                      placeholder="Filter sprites"
                      aria-label="Filter sprites"
                      className="rpg-well w-full px-1.5 py-1 text-[9px]"
                    />
                    <div className="max-h-64 min-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
                      {SPRITE_COLLECTION.sprites
                        .filter((sprite) =>
                          `${sprite.key} ${sprite.category}`
                            .toLowerCase()
                            .includes(imageSpriteSearch.toLowerCase())
                        )
                        .map((sprite) => {
                          const edited = Boolean(customSprites[sprite.key]);
                          return (
                            <button
                              key={sprite.key}
                              type="button"
                              onClick={() => setSelectedImageSpriteKey(sprite.key)}
                              aria-pressed={selectedImageSpriteKey === sprite.key}
                              title={`${sprite.key} (${sprite.w} × ${sprite.h})`}
                              className={`rpg-btn min-w-0 px-1.5 py-1 flex items-center gap-1.5 text-left shrink-0 ${
                                selectedImageSpriteKey === sprite.key ? 'rpg-btn-active' : ''
                              }`}
                            >
                              <img
                                src={customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key)}
                                alt=""
                                className="pixel-img w-7 h-7 shrink-0 object-contain"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[8px]">{sprite.key}</span>
                                <span className="block truncate text-[7px] text-[#c7baaa]">
                                  {sprite.category} · {sprite.w}×{sprite.h}
                                </span>
                              </span>
                              {edited && (
                                <span
                                  title="Edited in this map"
                                  className="w-2 h-2 rounded-full bg-[#f4d35e] shrink-0"
                                />
                              )}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </section>
              ) : (
                <>
              {/* 3. Tile palette */}
              {(selectedLayerKey === 'terrain' ||
                selectedLayerKey === 'terrainLane' ||
                (selectedLayerKey === 'lane' && Boolean(selectedPathObj))) && (
              <section className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#ffe9b3] tracking-wider">
                    {editorMode === 'tiles' ? 'TERRAIN PALETTE' : 'PATH PAINT'}
                  </span>
                  <span className="text-[8px] text-[#c7baaa]">
                    {editorMode === 'tiles'
                      ? `${activeTerrainLayer} sprites`
                      : `${selectedPathObj?.name ?? 'Path'} · ${layerSettings.path.sprites.length} sprites`}
                  </span>
                </div>
                <div className="flex flex-col gap-2 rpg-well p-1.5">
                  {editorMode === 'tiles' ? (
                    <div className="grid grid-cols-3 gap-1">
                      {grassTerrainItems.map((item) => renderTerrainVariant(item, activeTerrainLayer))}
                      {stoneTerrainItems.map((item) => renderTerrainVariant(item, activeTerrainLayer))}
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-1.5 border-b border-[#3b2d22] pb-2">
                        <label className="flex items-center justify-between gap-2 text-[9px] text-[#ffe9b3]">
                          <span>Path width</span>
                          <span className="font-rpg-num">{layerSettings.path.width}px</span>
                        </label>
                        <input
                          type="range"
                          min="48"
                          max="900"
                          step="12"
                          value={layerSettings.path.width}
                          onChange={(event) =>
                            setLayerSettings((current) => ({
                              ...current,
                              path: { ...current.path, width: Number(event.target.value) },
                            }))
                          }
                          aria-label="Path width"
                          className="w-full accent-[#e6b85f]"
                        />
                        <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                          <input
                            type="checkbox"
                            checked={layerSettings.path.procedural}
                            onChange={(event) =>
                              setLayerSettings((current) => ({
                                ...current,
                                path: { ...current.path, procedural: event.target.checked },
                              }))
                            }
                            className="rpg-checkbox"
                          />
                          Procedural path sprites
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          {(['random', 'chess'] as const).map((pattern) => (
                            <button
                              key={pattern}
                              type="button"
                              disabled={!layerSettings.path.procedural}
                              onClick={() =>
                                setLayerSettings((current) => ({
                                  ...current,
                                  path: { ...current.path, pattern },
                                }))
                              }
                              aria-pressed={layerSettings.path.pattern === pattern}
                              className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
                                layerSettings.path.pattern === pattern ? 'rpg-btn-active' : ''
                              }`}
                            >
                              {pattern}
                            </button>
                          ))}
                        </div>
                      </div>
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
                      <button
                        type="button"
                        onClick={applyPathPaintToTiles}
                        title="Apply path width and procedural sprites to map tiles"
                        className="rpg-btn rpg-btn-gold w-full py-1.5 text-[9px] inline-flex items-center justify-center gap-1.5"
                      >
                        <Paintbrush size={13} />
                        <span>Paint</span>
                      </button>
                    </>
                  )}
                </div>
              </section>
              )}

              {/* 4. Object / Unit palette */}
              {selectedLayerKey !== 'terrain' &&
                selectedLayerKey !== 'terrainLane' &&
                (selectedLayerKey !== 'lane' || Boolean(selectedPathObj)) && (
              <section className={`${selectedLayerKey === 'lane' ? 'border-t border-[#4d3c2b] pt-2.5' : ''} flex flex-col gap-1.5`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#ffe9b3] tracking-wider">
                    {editorMode === 'objects' ? 'OBJECTS PALETTE' : 'UNITS SCATTER'}
                  </span>
                  <span className="text-[8px] text-[#c7baaa]">
                    {selectedLayerKey === 'lane'
                      ? `${selectedPathObj?.name ?? 'Path'} · ${activePathScatter.unitTypes.length} selected`
                      : 'Place on Map'}
                  </span>
                </div>

                {selectedLayerKey === 'lane' && (
                  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
                    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={activePathScatter.procedural}
                        onChange={(event) =>
                          updateSelectedPathScatter((current) => ({
                            ...current,
                            procedural: event.target.checked,
                          }))
                        }
                        className="rpg-checkbox"
                      />
                      Scatter units along path
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
                      <span>Units to scatter</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={activePathScatter.spreadCount}
                        disabled={!activePathScatter.procedural}
                        onChange={(event) =>
                          updateSelectedPathScatter((current) => ({
                            ...current,
                            spreadCount: Math.max(
                              0,
                              Math.min(100, Number(event.target.value) || 0)
                            ),
                          }))
                        }
                        className="rpg-well w-14 px-1 py-0.5 text-right text-[9px] disabled:opacity-45"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      {(['random', 'chess'] as const).map((pattern) => (
                        <button
                          key={pattern}
                          type="button"
                          disabled={!activePathScatter.procedural}
                          onClick={() =>
                            updateSelectedPathScatter((current) => ({
                              ...current,
                              pattern,
                            }))
                          }
                          aria-pressed={activePathScatter.pattern === pattern}
                          className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
                            activePathScatter.pattern === pattern ? 'rpg-btn-active' : ''
                          }`}
                        >
                          {pattern}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(selectedLayerKey === 'lane' || editorMode === 'objects') && (
                  <div className="grid grid-cols-3 gap-1">
                    {(editorMode === 'objects'
                      ? ['props', 'heroes', 'minions', 'neutrals', 'buildings']
                      : ['heroes', 'minions', 'neutrals']
                    ).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setUnitTab(tab as UnitTab);
                          if (editorMode === 'objects') {
                            setSelectedLayerKey(
                              tab === 'props'
                                ? 'obstacles'
                                : tab === 'buildings'
                                  ? 'buildings'
                                  : 'camps'
                            );
                          }
                        }}
                        aria-pressed={unitTab === tab}
                        className={`rpg-btn px-1 py-1 text-[8px] capitalize truncate ${
                          unitTab === tab ? 'rpg-btn-active' : ''
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                )}

                <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
                  {visibleUnitItems.map(renderPaletteButton)}
                </div>
              </section>
              )}
                </>
              )}
            </div>
          </aside>
        </div>

        {editorPanel && (
          <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#08060b]/80 p-3">
            <section
              data-gamepad-scope="modal"
              className="rpg-window w-[620px] max-w-[94vw] max-h-[90dvh] overflow-auto p-4 flex flex-col gap-3"
            >
              <header className="flex items-center justify-between gap-3 border-b border-[#4d3c2b] pb-2">
                <h2 className="font-rpg-title text-[12px] text-[#fff5db] m-0">
                  {editorPanel === 'actions'
                    ? 'ACTION EDITOR'
                    : editorPanel === 'openMap'
                      ? 'OPEN IN-GAME MAP'
                      : 'SAVE MAP IN-GAME'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditorPanel(null)}
                  data-gamepad-back="true"
                  data-gamepad-default={editorPanel === 'actions' ? 'true' : undefined}
                  aria-label="Close modal"
                  className="rpg-btn w-8 h-8 flex items-center justify-center"
                >
                  <X size={16} />
                </button>
              </header>

              {editorPanel === 'openMap' && (
                <div className="flex flex-col gap-2">
                  <p className="text-[10px] text-[#c7baaa] m-0">
                    Choose a built-in or saved in-game map to load into the editor.
                  </p>
                  <div className="flex flex-col gap-1.5 max-h-[55vh] overflow-y-auto pr-1">
                    {inGameMaps.map((entry, index) => (
                      <div key={entry.mapData.id} className="flex items-stretch gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLoadInGameMap(entry)}
                          data-gamepad-default={index === 0 ? 'true' : undefined}
                          className={`rpg-btn flex-1 p-2.5 text-left flex items-center justify-between gap-3 ${
                            baseMap.id === entry.mapData.id ? 'rpg-btn-active' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[12px] text-[#ffe9b3] truncate">
                              {entry.mapData.name}
                            </div>
                            <div className="text-[9px] text-[#c7baaa] truncate">
                              {entry.mapData.description}
                            </div>
                          </div>
                          <span className="text-[9px] text-[#d4c3a2] whitespace-nowrap">
                            {entry.builtIn ? 'Built-in' : 'Saved'}
                          </span>
                        </button>
                        {!entry.builtIn && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteInGameCustomMap(entry.mapData.id, entry.mapData.name)
                            }
                            title={`Delete ${entry.mapData.name}`}
                            aria-label={`Delete ${entry.mapData.name}`}
                            className="rpg-btn px-2.5 flex items-center justify-center shrink-0"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editorPanel === 'saveMap' && (
                <form onSubmit={handleConfirmSaveInGame} className="flex flex-col gap-3">
                  <label className="text-[10px] text-[#ffe9b3] flex flex-col gap-1.5">
                    Map name
                    <input
                      type="text"
                      value={saveMapName}
                      onChange={(event) => {
                        setSaveMapName(event.target.value);
                        if (saveMapError) setSaveMapError('');
                      }}
                      placeholder="Enter map name..."
                      data-gamepad-default="true"
                      autoFocus
                      className="rpg-well px-2.5 py-2 text-[12px] text-[#fff5db]"
                    />
                  </label>
                  <p className="text-[9px] text-[#c7baaa] m-0">
                    {inGameMaps.some(
                      (entry) =>
                        !entry.builtIn &&
                        entry.mapData.name.trim().toLowerCase() === saveMapName.trim().toLowerCase()
                    )
                      ? 'A saved custom map with this name already exists and will be updated.'
                      : 'Saves this map to your in-game maps list for editing and play.'}
                  </p>
                  {saveMapError && (
                    <div className="text-[10px] text-[#fca5a5]">{saveMapError}</div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditorPanel(null)}
                      className="rpg-btn px-3 py-1.5 text-[10px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rpg-btn rpg-btn-gold px-4 py-1.5 text-[10px] inline-flex items-center gap-1"
                    >
                      <Save size={13} />
                      <span>Save map</span>
                    </button>
                  </div>
                </form>
              )}

              {editorPanel === 'actions' && (
                <div className="flex flex-col gap-2">
                  <div className="text-[8px] text-[#c7baaa]">
                    Trigger prototype — these rules are visual mockups and are not connected to gameplay yet.
                  </div>
                  {actionRows.map((row, index) => (
                    <div key={index} className="rpg-well p-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_30px] items-end">
                      {([
                        ['Event', 'event', ['Map starts', 'Unit enters region', 'Timer expires', 'Unit dies']],
                        ['Condition', 'condition', ['Always', 'Unit belongs to team', 'Region is occupied', 'Timer is active']],
                        ['Action', 'action', ['Show message', 'Create unit', 'Play sound', 'Set variable']],
                      ] as const).map(([label, property, options]) => (
                        <label key={property} className="text-[8px] text-[#ffe9b3] flex flex-col gap-1">
                          {label}
                          <select
                            value={row[property]}
                            onChange={(event) =>
                              setActionRows((current) =>
                                current.map((item, rowIndex) =>
                                  rowIndex === index ? { ...item, [property]: event.target.value } : item
                                )
                              )
                            }
                            className="rpg-well p-1 text-[8px]"
                          >
                            {options.map((option) => <option key={option}>{option}</option>)}
                          </select>
                        </label>
                      ))}
                      <button
                        type="button"
                        onClick={() => setActionRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                        aria-label="Remove trigger row"
                        disabled={actionRows.length === 1}
                        className="rpg-btn w-7 h-7 flex items-center justify-center disabled:opacity-40"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActionRows((current) => [...current, {
                      event: 'Map starts',
                      condition: 'Always',
                      action: 'Show message',
                    }])}
                    className="rpg-btn self-start px-2 py-1.5 text-[9px] inline-flex items-center gap-1"
                  >
                    <Plus size={13} /> Add trigger
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Bottom Status Bar */}
        <footer className="rpg-well px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#d4c3a2] shrink-0">
          <span className="truncate text-[#ffe9b3]">{statusMessage}</span>
          <span className="font-rpg-num text-[9px] text-[#b7ab9a] whitespace-nowrap">
            {editorMode === 'image'
              ? `TOOL: ${activeTool === 'brush' ? 'DRAW' : activeTool === 'eraser' ? 'ERASE' : 'SELECT'} · SPRITE: ${(selectedImageSprite?.key ?? 'NONE').toUpperCase()} · EDITED: ${Object.keys(customSprites).length}`
              : `TOOL: ${activeTool.toUpperCase()} · ACTIVE: ${activeBrush.label.toUpperCase()} · TILES: ${paintedTileEntries.length} · OBJECTS: ${snapshot.placedItems.length}`}
          </span>
        </footer>
      </section>
    </div>
  );
};
