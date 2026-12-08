import SPRITE_COLLECTION from '../../assets/sprite-collection.json';
import type { SpriteCollectionManifest } from '../../game/atlas';
import {
  CELL_SIZE,
  cloneMapData,
  CustomTileLayerDef,
  DEFAULT_MAP_DATA,
  encodeMapDebris,
  encodeMapProps,
  getMapDebris,
  getMapObstacles,
  getMapPaths,
  HERO_CONFIGS,
  MapBuildings,
  MapCustomUnitDef,
  MapData,
  MapEditorLayerSettings,
  MapPath,
  MapTerrainTileLayerSettings,
  MapUnitOverride,
  MapUnitStats,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../game/constants';
import { FloorDebris, HeroId, Obstacle } from '../../game/types';

export type EditorToolId =
  | 'select'
  | 'brush'
  | 'fill'
  | 'eraser'
  | 'addPoint'
  | 'erasePath'
  | 'erasePoint'
  | 'add'
  | 'spawn';
export type AssetTab = 'terrain' | 'props';
export type UnitTab = 'props' | 'debris' | 'buildings' | 'neutrals' | 'heroes' | 'minions';
export type PaletteKind = 'terrain' | 'debris' | 'prop' | 'building' | 'neutral' | 'hero' | 'minion';
export type LayerKey = 'terrain' | 'terrainLane' | 'lane' | 'obstacles' | 'buildings' | 'camps';
export type ObjectLayerKey = 'props' | 'debris' | 'heroes' | 'minions' | 'neutrals' | 'buildings';
export type EditorLayerMode = 'tiles' | 'path' | 'objects';
export type EditorMode = 'image' | 'tiles' | 'atlas' | 'paths' | 'objects';
export type EditorPanel = 'actions' | 'openMap' | 'saveMap' | null;

export interface ImageSpriteLayer {
  id: string;
  spriteKey: string;
  visible: boolean;
  opacity: number;
}

export const DEFAULT_OBJECT_LAYERS_VISIBLE: Record<ObjectLayerKey, boolean> = {
  props: true,
  debris: true,
  heroes: true,
  minions: true,
  neutrals: true,
  buildings: true,
};

export interface PaletteItem {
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

export interface PlacedMapItem {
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

export interface SelectedMapEntity {
  id?: string;
  itemId?: string;
  source?:
    | 'placed'
    | 'obstacle'
    | 'building'
    | 'camp'
    | 'structure'
    | 'debris'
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

export interface SelectionDrag {
  x: number;
  y: number;
  col: number;
  row: number;
}

export interface EditorSnapshot {
  paintedTiles: Record<string, string>;
  paintedDebris: Record<string, string>;
  customLayerTiles: Record<string, string[]>;
  placedItems: PlacedMapItem[];
  removedObstacleIndices: number[];
  removedBuildingIndices: number[];
  removedCampIds: string[];
}

export interface ObjectOverride {
  label: string;
  radius: number;
  drawSize: number;
  spriteKey?: string;
  stats?: MapUnitStats;
}

export interface ActionRow {
  event: string;
  condition: string;
  action: string;
}

export const EDITOR_MAP_STORAGE_KEY = 'olympus_lane_editor_map_v1';

export const TERRAIN_ITEMS: PaletteItem[] = [
  { id: 'grass0', label: 'Meadow', spriteKey: 'grass0', group: 'grass', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#567e2c' },
  { id: 'grass1', label: 'Clover', spriteKey: 'grass1', group: 'grass', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#4c7325' },
  { id: 'grass2', label: 'Wild', spriteKey: 'grass2', group: 'grass', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#618b33' },

  { id: 'stone0', label: 'Stone A', spriteKey: 'stone0', group: 'stone', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Stone Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#8d7d63' },
  { id: 'stone1', label: 'Stone B', spriteKey: 'stone1', group: 'stone', paletteKind: 'terrain', assetTab: 'terrain', kindHint: 'Stone Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#78694c' },

  { id: 'debrisLeaves', label: 'Leaves', spriteKey: 'debrisLeaves', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#6f8e3b' },
  { id: 'debrisFlowers', label: 'Flowers', spriteKey: 'debrisFlowers', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#e6c86b' },
  { id: 'debrisStones', label: 'Pebbles', spriteKey: 'debrisStones', group: 'debris', paletteKind: 'debris', assetTab: 'terrain', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#9f9482' },
];

export const PROP_ITEMS: PaletteItem[] = [
  { id: 'roTree', label: 'Oak Tree', spriteKey: 'roTree', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 24, drawSize: 72, previewColor: '#315d29' },
  { id: 'roCypress', label: 'Cypress', spriteKey: 'roCypress', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 22, drawSize: 76, previewColor: '#294c24' },
  { id: 'roPine', label: 'Alpine Pine', spriteKey: 'roPine', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 24, drawSize: 72, previewColor: '#254328' },
  { id: 'roBoulder', label: 'Boulder', spriteKey: 'roBoulder', paletteKind: 'prop', assetTab: 'props', kindHint: 'Rock Prop', defaultRadius: 22, drawSize: 56, previewColor: '#828791' },
  { id: 'roRuin', label: 'Temple Ruin', spriteKey: 'roRuin', paletteKind: 'prop', assetTab: 'props', kindHint: 'Ruin Prop', defaultRadius: 26, drawSize: 66, previewColor: '#a69a87' },
  { id: 'roBrokenPillar', label: 'Pillar', spriteKey: 'roBrokenPillar', paletteKind: 'prop', assetTab: 'props', kindHint: 'Ruin Prop', defaultRadius: 22, drawSize: 54, previewColor: '#b7ab98' },
  { id: 'roStump', label: 'Stump', spriteKey: 'roStump', paletteKind: 'prop', assetTab: 'props', kindHint: 'Forest Prop', defaultRadius: 17, drawSize: 46, previewColor: '#7a5738' },
  { id: 'roBush', label: 'Bush', spriteKey: 'roBush', paletteKind: 'prop', assetTab: 'props', kindHint: 'Foliage Prop', defaultRadius: 17, drawSize: 48, previewColor: '#48742f' },
];

export const UNIT_ITEMS: PaletteItem[] = [
  // Buildings
  { id: 'fountainblue', label: 'Blue Base', spriteKey: 'fountainblue', paletteKind: 'building', unitTab: 'buildings', team: 'blue', kindHint: 'Citadel Fountain', defaultRadius: 150, drawSize: 168, previewColor: '#4b88c9' },
  { id: 'fountainred', label: 'Red Base', spriteKey: 'fountainred', paletteKind: 'building', unitTab: 'buildings', team: 'red', kindHint: 'Citadel Fountain', defaultRadius: 150, drawSize: 168, previewColor: '#c94b4b' },
  { id: 'towerblue', label: 'Blue Tower', spriteKey: 'towerblue', paletteKind: 'building', unitTab: 'buildings', team: 'blue', kindHint: 'Lane Tower', defaultRadius: 32, drawSize: 120, previewColor: '#60a5fa' },
  { id: 'towerred', label: 'Red Tower', spriteKey: 'towerred', paletteKind: 'building', unitTab: 'buildings', team: 'red', kindHint: 'Lane Tower', defaultRadius: 32, drawSize: 120, previewColor: '#f87171' },
  { id: 'forgeblue', label: 'Blue Forge', spriteKey: 'forgeblue', paletteKind: 'building', unitTab: 'buildings', team: 'blue', kindHint: 'Item Forge', defaultRadius: 34, drawSize: 88, previewColor: '#93c5fd' },
  { id: 'forgered', label: 'Red Forge', spriteKey: 'forgered', paletteKind: 'building', unitTab: 'buildings', team: 'red', kindHint: 'Item Forge', defaultRadius: 34, drawSize: 88, previewColor: '#fca5a5' },
  { id: 'goldMine', label: 'Gold Mine', spriteKey: 'goldMine', paletteKind: 'building', unitTab: 'buildings', kindHint: 'Neutral Objective', defaultRadius: 36, drawSize: 102, previewColor: '#fbbf24' },
  { id: 'buildingWatchtower', label: 'Watchtower', spriteKey: 'buildingWatchtower', paletteKind: 'building', unitTab: 'buildings', kindHint: 'Landmark Building', defaultRadius: 28, drawSize: 96, previewColor: '#b8945e' },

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

export const DEBRIS_ITEMS: PaletteItem[] = TERRAIN_ITEMS
  .filter((item) => item.paletteKind === 'debris')
  .map((item) => ({ ...item, unitTab: 'debris' as const }));

export const ALL_PALETTE_ITEMS: PaletteItem[] = [...TERRAIN_ITEMS, ...PROP_ITEMS, ...UNIT_ITEMS];
export const TILE_MODE_ITEMS = TERRAIN_ITEMS
  .filter((item) => item.id === 'grass0' || item.id === 'stone0')
  .map((item) => ({ ...item, label: item.id === 'stone0' ? 'Lane' : 'Grass' }));
export const TERRAIN_SPRITE_IDS = new Set(
  TERRAIN_ITEMS.filter((item) => item.paletteKind === 'terrain').map((item) => item.id)
);
export const SPRITE_COLLECTION_KEYS = new Set(
  SPRITE_COLLECTION.sprites.map((sprite) => sprite.key)
);

export function customUnitDefToPaletteItem(def: MapCustomUnitDef): PaletteItem {
  return {
    id: def.id,
    label: def.label,
    spriteKey: def.spriteKey,
    paletteKind: def.paletteKind,
    unitTab: def.unitTab,
    kindHint: def.kindHint,
    defaultRadius: def.defaultRadius,
    drawSize: def.drawSize,
    previewColor: def.previewColor,
    team: def.team,
  };
}

export function getDefaultUnitStats(item: PaletteItem): MapUnitStats {
  if (item.paletteKind === 'hero') {
    const heroMatch = /^hero_(heracles|artemis|hades|dionysus)_/.exec(item.id);
    const heroId: HeroId = (heroMatch?.[1] as HeroId | undefined) ?? 'heracles';
    const cfg = HERO_CONFIGS[heroId];
    return {
      hp: cfg.baseHp,
      mana: cfg.baseMana,
      manaPerLevel: cfg.manaPerLevel,
      ad: cfg.baseAd,
      adPerLevel: cfg.adPerLevel,
      armor: cfg.armor,
      attackRange: cfg.attackRange,
      attackSpeed: cfg.attackSpeed,
      moveSpeed: cfg.moveSpeed,
      turnRate: cfg.turnRate,
      rangeType: cfg.rangeType,
      team: item.team ?? 'blue',
    };
  }
  if (item.paletteKind === 'minion') {
    const isRanged = item.id.includes('ranged');
    return {
      hp: isRanged ? 140 : 200,
      ad: isRanged ? 22 : 18,
      armor: isRanged ? 2 : 4,
      attackRange: isRanged ? 175 : 50,
      attackSpeed: isRanged ? 0.95 : 1.2,
      moveSpeed: isRanged ? 94 : 98,
      turnRate: isRanged ? 6.8 : 6.4,
      rangeType: isRanged ? 'Ranged' : 'Melee',
      team: item.team ?? 'blue',
    };
  }
  if (item.paletteKind === 'neutral') {
    if (item.id === 'creep_snake') {
      return {
        hp: 210,
        ad: 18,
        armor: 4,
        attackRange: 62,
        attackSpeed: 1.05,
        moveSpeed: 118,
        turnRate: 6.8,
        rangeType: 'Melee',
        team: 'neutral',
        respawnDuration: 30,
        goldReward: 40,
        xpReward: 50,
      };
    }
    if (item.id === 'creep_lion') {
      return {
        hp: 540,
        ad: 30,
        armor: 14,
        attackRange: 56,
        attackSpeed: 0.95,
        moveSpeed: 132,
        turnRate: 5.0,
        rangeType: 'Melee',
        team: 'neutral',
        respawnDuration: 45,
        goldReward: 95,
        xpReward: 110,
      };
    }
    return {
      hp: 240,
      ad: 16,
      armor: 6,
      attackRange: 44,
      attackSpeed: 1.25,
      moveSpeed: 145,
      turnRate: 8.2,
      rangeType: 'Melee',
      team: 'neutral',
      respawnDuration: 30,
      goldReward: 35,
      xpReward: 45,
    };
  }
  if (item.paletteKind === 'building') {
    if (item.id.startsWith('tower')) {
      return {
        hp: 2200,
        ad: 250,
        armor: 20,
        attackRange: 318,
        attackSpeed: 0.9,
        team: item.team ?? 'neutral',
        blocksPathfinding: true,
      };
    }
    if (item.id.startsWith('fountain')) {
      return {
        healingMultiplier: 2,
        healRadius: 150,
        team: item.team ?? 'blue',
        blocksPathfinding: true,
      };
    }
    return {
      hp: 1500,
      ad: 0,
      armor: 15,
      attackRange: 0,
      attackSpeed: 0,
      team: item.team ?? 'neutral',
      blocksPathfinding: true,
    };
  }
  if (item.paletteKind === 'prop') {
    return { blocksPathfinding: true };
  }
  return { blocksPathfinding: false };
}

export function hydrateObjectOverridesFromMap(
  mapData: MapData | null | undefined,
  paletteItems: PaletteItem[]
): Record<string, ObjectOverride> {
  const result: Record<string, ObjectOverride> = {};
  if (!mapData?.unitOverrides) return result;
  for (const [itemId, raw] of Object.entries(mapData.unitOverrides)) {
    const item = paletteItems.find((candidate) => candidate.id === itemId);
    const { label, spriteKey, drawSize, ...stats } = raw;
    result[itemId] = {
      label: label ?? item?.label ?? itemId,
      radius: item?.defaultRadius ?? 24,
      drawSize: drawSize ?? item?.drawSize ?? 64,
      spriteKey: spriteKey ?? item?.spriteKey,
      stats: Object.keys(stats).length > 0 ? { ...stats } : undefined,
    };
  }
  return result;
}

export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

export const DEFAULT_LAYER_SETTINGS: MapEditorLayerSettings = {
  tiles: {
    procedural: true,
    sprites: TERRAIN_ITEMS.map((item) => item.id),
    pattern: 'random',
    grass: {
      procedural: true,
      sprites: ['grass0', 'grass1', 'grass2'],
      pattern: 'random',
      autotileSetId: 'grass_auto',
    },
    lane: {
      procedural: true,
      sprites: ['stone0', 'stone1'],
      pattern: 'chess',
      autotileSetId: 'stone_auto',
    },
  },
  path: {
    width: DEFAULT_MAP_DATA.lane.halfWidth * 2,
    procedural: true,
    sprites: TERRAIN_ITEMS.filter((item) => item.paletteKind === 'terrain').map((item) => item.id),
    pattern: 'chess',
    autotileSetId: 'stone_auto',
  },
  objects: {
    procedural: false,
    spreadCount: 12,
    unitTypes: UNIT_ITEMS.filter((item) => item.paletteKind !== 'building').map((item) => item.id),
    pattern: 'random',
  },
};

export const EMPTY_SNAPSHOT: EditorSnapshot = {
  paintedTiles: {},
  paintedDebris: {},
  customLayerTiles: {},
  placedItems: [],
  removedObstacleIndices: [],
  removedBuildingIndices: [],
  removedCampIds: [],
};

export function cloneSnapshot(s: EditorSnapshot): EditorSnapshot {
  const customLayerTiles: Record<string, string[]> = {};
  for (const [layerId, tiles] of Object.entries(s.customLayerTiles ?? {})) {
    customLayerTiles[layerId] = [...tiles];
  }
  return {
    paintedTiles: { ...s.paintedTiles },
    paintedDebris: { ...s.paintedDebris },
    customLayerTiles,
    placedItems: s.placedItems.map((p) => ({ ...p })),
    removedObstacleIndices: [...s.removedObstacleIndices],
    removedBuildingIndices: [...s.removedBuildingIndices],
    removedCampIds: [...s.removedCampIds],
  };
}

export function getLayerSettings(mapData?: MapData | null): MapEditorLayerSettings {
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
        procedural: legend.variants.length > 0 || legend.pattern === 'autotile',
        sprites: [legend.id, ...legend.variants],
        pattern: legend.pattern,
        autotileSetId: legend.autotileSetId ?? defaults.autotileSetId,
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
      customLayers: (mapData?.editorLayers?.tiles?.customLayers ?? []).map((layer) => ({
        ...layer,
        sprites: [...layer.sprites],
        tiles: [...layer.tiles],
      })),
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

export function syncLaneFromPaths(mapData: MapData, paths: MapPath[]): MapData {
  mapData.paths = paths;
  if (paths.length > 0 && paths[0].points.length > 0) {
    const first = paths[0].points[0];
    const last = paths[0].points[paths[0].points.length - 1];
    mapData.lane.start = { x: first.x, y: first.y };
    mapData.lane.end = { x: last.x, y: last.y };
  }
  return mapData;
}

export function hydrateEditorMapData(mapData: MapData): MapData {
  const cloned = cloneMapData(mapData);
  cloned.obstacles = getMapObstacles(cloned);
  cloned.floorDebris = getMapDebris(cloned);
  cloned.paths = getMapPaths(cloned);
  return cloned;
}

export function isValidMapData(raw: unknown): raw is MapData {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<MapData> & { structures?: MapData['structures'] };
  const buildings = candidate.buildings ?? candidate.structures;
  const layerSettings = candidate.editorLayers;
  const validPattern = (pattern: unknown) =>
    pattern === 'random' || pattern === 'chess' || pattern === 'autotile';
  const validTileSettings = (settings: unknown) =>
    settings === undefined ||
    (Boolean(settings) &&
      typeof settings === 'object' &&
      Array.isArray((settings as MapTerrainTileLayerSettings).sprites) &&
      typeof (settings as MapTerrainTileLayerSettings).procedural === 'boolean' &&
      validPattern((settings as MapTerrainTileLayerSettings).pattern) &&
      ((settings as MapTerrainTileLayerSettings).autotileSetId === undefined ||
        typeof (settings as MapTerrainTileLayerSettings).autotileSetId === 'string'));
  const validCustomTileLayers =
    layerSettings?.tiles?.customLayers === undefined ||
    (Array.isArray(layerSettings.tiles.customLayers) &&
      layerSettings.tiles.customLayers.every(
        (layer: CustomTileLayerDef) =>
          Boolean(layer) &&
          typeof layer.id === 'string' &&
          typeof layer.name === 'string' &&
          (layer.visible === undefined || typeof layer.visible === 'boolean') &&
          typeof layer.procedural === 'boolean' &&
          Array.isArray(layer.sprites) &&
          validPattern(layer.pattern) &&
          Array.isArray(layer.tiles) &&
          (layer.autotileSetId === undefined || typeof layer.autotileSetId === 'string')
      ));
  const validLayers =
    layerSettings === undefined ||
    (Array.isArray(layerSettings.tiles?.sprites) &&
      typeof layerSettings.tiles.procedural === 'boolean' &&
      validPattern(layerSettings.tiles.pattern) &&
      validTileSettings(layerSettings.tiles.grass) &&
      validTileSettings(layerSettings.tiles.lane) &&
      validCustomTileLayers &&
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
          typeof key === 'string' &&
          key.trim().length > 0 &&
          typeof dataUrl === 'string' &&
          dataUrl.startsWith('data:image/png;base64,')
      ));
  const validAtlasLayout =
    candidate.atlasLayout === undefined ||
    (Boolean(candidate.atlasLayout) &&
      typeof candidate.atlasLayout === 'object' &&
      Array.isArray(candidate.atlasLayout.sprites) &&
      typeof candidate.atlasLayout.sheetWidth === 'number' &&
      typeof candidate.atlasLayout.sheetHeight === 'number' &&
      Boolean(candidate.atlasLayout.grid));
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
          (path.visible === undefined || typeof path.visible === 'boolean') &&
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
    validAtlasLayout &&
    validPaths &&
    Boolean(buildings?.fountains?.blue) &&
    Boolean(buildings?.fountains?.red) &&
    Boolean(buildings?.towers?.blue) &&
    Boolean(buildings?.towers?.red) &&
    Boolean(buildings?.centerPlaza) &&
    Array.isArray(buildings?.landmarks ?? [])
  );
}

export function normalizeMapData(raw: unknown): MapData {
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

export function serializeEditedMapData(params: {
  baseMap: MapData;
  customSprites: Record<string, string>;
  atlasManifest?: SpriteCollectionManifest;
  layerSettings: MapEditorLayerSettings;
  objectOverrides: Record<string, ObjectOverride>;
  customUnits?: MapCustomUnitDef[];
  removedPaletteUnitIds?: string[];
  snapshot: EditorSnapshot;
  getProceduralObjects: (mapData: MapData, settings: MapEditorLayerSettings) => MapData['proceduralObjects'];
}): MapData {
  const {
    baseMap,
    customSprites,
    atlasManifest,
    layerSettings,
    objectOverrides,
    customUnits,
    removedPaletteUnitIds,
    snapshot,
    getProceduralObjects,
  } = params;
  const out = cloneMapData(baseMap);
  out.customSprites = Object.keys(customSprites).length ? { ...customSprites } : undefined;
  out.atlasLayout = atlasManifest
    ? (JSON.parse(JSON.stringify(atlasManifest)) as SpriteCollectionManifest)
    : out.atlasLayout;
  out.customUnits =
    customUnits && customUnits.length > 0 ? customUnits.map((unit) => ({ ...unit })) : undefined;
  out.removedPaletteUnitIds =
    removedPaletteUnitIds && removedPaletteUnitIds.length > 0
      ? [...removedPaletteUnitIds]
      : undefined;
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
      customLayers: (layerSettings.tiles.customLayers ?? []).map((layer) => ({
        ...layer,
        sprites: [...layer.sprites],
        tiles: [...(snapshot.customLayerTiles[layer.id] ?? layer.tiles)],
      })),
    },
    path: { ...layerSettings.path, sprites: [...layerSettings.path.sprites] },
    objects: { ...layerSettings.objects, unitTypes: [...layerSettings.objects.unitTypes] },
  };
  syncLaneFromPaths(out, getMapPaths(baseMap));
  out.lane.halfWidth = layerSettings.path.width / 2;
  out.proceduralObjects = getProceduralObjects(out, layerSettings) ?? [];

  const serializedOverrides: Record<string, MapUnitOverride> = {};
  for (const [itemId, override] of Object.entries(objectOverrides)) {
    out.propDrawSizes[itemId] = { width: override.drawSize, height: override.drawSize };
    const entry: MapUnitOverride = {
      ...(override.stats ?? {}),
      label: override.label,
      drawSize: override.drawSize,
    };
    if (override.spriteKey) entry.spriteKey = override.spriteKey;
    serializedOverrides[itemId] = entry;
  }
  out.unitOverrides = Object.keys(serializedOverrides).length > 0 ? serializedOverrides : undefined;
  if (objectOverrides.fountainblue?.stats?.healingMultiplier !== undefined) {
    out.buildings.fountains.blue.healingMultiplier =
      objectOverrides.fountainblue.stats.healingMultiplier;
  }
  if (objectOverrides.fountainred?.stats?.healingMultiplier !== undefined) {
    out.buildings.fountains.red.healingMultiplier =
      objectOverrides.fountainred.stats.healingMultiplier;
  }

  out.terrainLegend = out.terrainLegend.map((entry) => {
    const terrainSettings =
      entry.character === 'l' ? layerSettings.tiles.lane : layerSettings.tiles.grass;
    const group = entry.character === 'l' ? 'stone' : 'grass';
    const fallbackSprite = TERRAIN_ITEMS.find((item) => item.group === group)?.id ?? entry.id;
    const variants = terrainSettings.sprites.filter((sprite) => TERRAIN_SPRITE_IDS.has(sprite));
    const enabledSprites = variants.length > 0 ? variants : [fallbackSprite];
    return {
      ...entry,
      id: enabledSprites[0],
      variants: terrainSettings.procedural ? enabledSprites.slice(1) : [],
      pattern: terrainSettings.pattern,
      autotileSetId: terrainSettings.autotileSetId ?? entry.autotileSetId,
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
  out.buildings.landmarks = out.buildings.landmarks.filter(
    (_, idx) => !removedBuildingsSet.has(idx)
  );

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
      const rawKind = placed.itemId.replace('creep_', '');
      const kind: 'wolf' | 'snake' | 'lion' =
        rawKind === 'wolf' || rawKind === 'snake' || rawKind === 'lion' ? rawKind : 'wolf';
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
    const overrideSize = objectOverrides[fd.kind]?.drawSize;
    debrisByTile.set(`${c},${r}`, overrideSize ? { ...fd, size: overrideSize } : fd);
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
      size: objectOverrides[debrisKind]?.drawSize ?? 20,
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
}
