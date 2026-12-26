import {
  extractSpriteSheetEntries,
  normalizeSpriteCategory,
  type SpriteCollectionManifest,
  type SpriteSheetEntry,
} from '../../app/atlas';
import {
  CELL_SIZE,
  cloneGameData,
  DEFAULT_MAP_DATA,
  encodeCustomLayerTilesToAscii,
  encodeGameDebris,
  encodeGameProps,
  getCreepBaseTemplate,
  getGameDebris,
  getGameObstacles,
  getGamePaths,
  getMinionBaseTemplate,
  HERO_CONFIGS,
  MAP_DATA,
  MapAudioSample,
  MapControlBindings,
  MapCustomUnitDef,
  MapData,
  MapEditorLayerSettings,
  MapFrameAnimationLibrary,
  MapMirrorAxis,
  MapPath,
  MapSoundtrack,
  MapTerrainTileLayerSettings,
  MapUnitOverride,
  MapUnitStats,
  resolveHeroConfigsFromGameData,
  syncClosedRegionFlags,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../app/constants';
import { cloneFrameAnimationLibrary } from '../../app/frameAnimations';
import { cloneGameActionRules, MapActionRule } from '../../app/gameActions';
import { cloneGameScripts, packScriptsZipDataUrlSync } from '../../app/gameScriptsZip';
import { cloneParticleEmitter, type ParticleEmitterConfig } from '../../app/particles';
import { FloorDebris, HeroId, Obstacle } from '../../app/types';
import { extractGameUiFlow, UiFlowGraph } from '../../app/uiFlow';
import { exportSpriteCollectionSheetSync } from './paint/utils';

export type EditorToolId =
  | 'select'
  | 'brush'
  | 'fill'
  | 'eyedropper'
  | 'eraser'
  | 'addPoint'
  | 'erasePath'
  | 'erasePoint'
  | 'add'
  | 'spawn';
export type UnitTab = 'props' | 'debris' | 'buildings' | 'neutrals' | 'heroes' | 'minions';
export type PaletteKind = 'terrain' | 'debris' | 'prop' | 'building' | 'neutral' | 'hero' | 'minion';
export type LayerKey = 'terrain' | 'terrainLane' | 'lane' | 'obstacles' | 'buildings' | 'camps';
export type ObjectLayerKey = 'props' | 'debris' | 'heroes' | 'minions' | 'neutrals' | 'buildings';
export type EditorLayerMode = 'tiles' | 'path' | 'objects';
export type EditorMode =
  | 'image'
  | 'atlas'
  | 'frame'
  | 'tiles'
  | 'paths'
  | 'objects'
  | 'actions'
  | 'sample'
  | 'midi'
  | 'ui'
  | 'script';
export type EditorPanel = 'openMap' | 'saveMap' | 'mapSettings' | null;

export type ActionPickTarget =
  | {
      ruleId: string;
      scope: 'trigger' | 'condition' | 'action';
      itemId: string;
      kind: 'pathPoint' | 'unit' | 'closedPath';
    }
  | null;

export function mirrorWorldPoint(
  x: number,
  y: number,
  worldWidth: number,
  worldHeight: number,
  axis: MapMirrorAxis = 'diagonal_point'
): { x: number; y: number } {
  const safeW = Math.max(1, worldWidth);
  const safeH = Math.max(1, worldHeight);
  let mx = x;
  let my = y;
  if (axis === 'vertical') {
    mx = safeW - x;
    my = y;
  } else if (axis === 'horizontal') {
    mx = x;
    my = safeH - y;
  } else if (axis === 'diagonal_tl_br') {
    mx = (y / safeH) * safeW;
    my = (x / safeW) * safeH;
  } else if (axis === 'diagonal_tr_bl') {
    mx = ((safeH - y) / safeH) * safeW;
    my = ((safeW - x) / safeW) * safeH;
  } else {
    mx = safeW - x;
    my = safeH - y;
  }
  return {
    x: Math.max(0, Math.min(safeW, Math.round(mx))),
    y: Math.max(0, Math.min(safeH, Math.round(my))),
  };
}

export function mirrorGridCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  axis: MapMirrorAxis = 'diagonal_point'
): { col: number; row: number } {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  let mc = col;
  let mr = row;
  if (axis === 'vertical') {
    mc = safeCols - 1 - col;
    mr = row;
  } else if (axis === 'horizontal') {
    mc = col;
    mr = safeRows - 1 - row;
  } else if (axis === 'diagonal_tl_br') {
    if (safeCols === safeRows) {
      mc = row;
      mr = col;
    } else {
      mc = Math.floor(((row + 0.5) / safeRows) * safeCols);
      mr = Math.floor(((col + 0.5) / safeCols) * safeRows);
    }
  } else if (axis === 'diagonal_tr_bl') {
    if (safeCols === safeRows) {
      mc = safeRows - 1 - row;
      mr = safeCols - 1 - col;
    } else {
      mc = Math.floor(((safeRows - 0.5 - row) / safeRows) * safeCols);
      mr = Math.floor(((safeCols - 0.5 - col) / safeCols) * safeRows);
    }
  } else {
    mc = safeCols - 1 - col;
    mr = safeRows - 1 - row;
  }
  return {
    col: Math.max(0, Math.min(safeCols - 1, mc)),
    row: Math.max(0, Math.min(safeRows - 1, mr)),
  };
}

export function getMirrorGuideLines(
  width: number,
  height: number,
  axis: MapMirrorAxis = 'diagonal_point'
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  if (axis === 'vertical') {
    return [{ x1: width / 2, y1: 0, x2: width / 2, y2: height }];
  }
  if (axis === 'horizontal') {
    return [{ x1: 0, y1: height / 2, x2: width, y2: height / 2 }];
  }
  if (axis === 'diagonal_tl_br') {
    return [{ x1: 0, y1: 0, x2: width, y2: height }];
  }
  if (axis === 'diagonal_tr_bl') {
    return [{ x1: width, y1: 0, x2: 0, y2: height }];
  }
  return [
    { x1: 0, y1: 0, x2: width, y2: height },
    { x1: width, y1: 0, x2: 0, y2: height },
  ];
}

export function getMirrorAxisLabel(axis: MapMirrorAxis = 'diagonal_point'): string {
  switch (axis) {
    case 'vertical':
      return 'Vertical mirror';
    case 'horizontal':
      return 'Horizontal mirror';
    case 'diagonal_tl_br':
      return 'Diagonal (\\) mirror';
    case 'diagonal_tr_bl':
      return 'Diagonal (/) mirror';
    default:
      return 'Diagonal 180° mirror';
  }
}

export interface ImageSpriteLayer {
  id: string;
  name?: string;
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
  particleEmitter?: ParticleEmitterConfig;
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
  removedStructureIds: string[];
  removedCampIds: string[];
}

export interface ObjectOverride {
  label: string;
  radius: number;
  drawSize: number;
  spriteKey?: string;
  stats?: MapUnitStats;
  particleEmitter?: ParticleEmitterConfig;
}

export const EDITOR_MAP_STORAGE_KEY = '2dmoba_editor_map_v1';

export const TERRAIN_ITEMS: PaletteItem[] = [
  { id: 'grass0', label: 'Meadow', spriteKey: 'grass0', group: 'grass', paletteKind: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#567e2c' },
  { id: 'grass1', label: 'Clover', spriteKey: 'grass1', group: 'grass', paletteKind: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#4c7325' },
  { id: 'grass2', label: 'Wild', spriteKey: 'grass2', group: 'grass', paletteKind: 'terrain', kindHint: 'Grass Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#618b33' },

  { id: 'stone0', label: 'Stone A', spriteKey: 'stone0', group: 'stone', paletteKind: 'terrain', kindHint: 'Stone Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#8d7d63' },
  { id: 'stone1', label: 'Stone B', spriteKey: 'stone1', group: 'stone', paletteKind: 'terrain', kindHint: 'Stone Tile', defaultRadius: 24, drawSize: CELL_SIZE, previewColor: '#78694c' },

  { id: 'debrisLeaves', label: 'Leaves', spriteKey: 'debrisLeaves', group: 'debris', paletteKind: 'debris', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#6f8e3b' },
  { id: 'debrisFlowers', label: 'Flowers', spriteKey: 'debrisFlowers', group: 'debris', paletteKind: 'debris', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#e6c86b' },
  { id: 'debrisStones', label: 'Pebbles', spriteKey: 'debrisStones', group: 'debris', paletteKind: 'debris', kindHint: 'Floor Debris', defaultRadius: 14, drawSize: 28, previewColor: '#9f9482' },
];

export const PROP_ITEMS: PaletteItem[] = [
  { id: 'roTree', label: 'Oak Tree', spriteKey: 'roTree', paletteKind: 'prop', kindHint: 'Forest Prop', defaultRadius: 24, drawSize: 72, previewColor: '#315d29' },
  { id: 'roCypress', label: 'Cypress', spriteKey: 'roCypress', paletteKind: 'prop', kindHint: 'Forest Prop', defaultRadius: 22, drawSize: 76, previewColor: '#294c24' },
  { id: 'roPine', label: 'Alpine Pine', spriteKey: 'roPine', paletteKind: 'prop', kindHint: 'Forest Prop', defaultRadius: 24, drawSize: 72, previewColor: '#254328' },
  { id: 'roBoulder', label: 'Boulder', spriteKey: 'roBoulder', paletteKind: 'prop', kindHint: 'Rock Prop', defaultRadius: 22, drawSize: 56, previewColor: '#828791' },
  { id: 'roRuin', label: 'Temple Ruin', spriteKey: 'roRuin', paletteKind: 'prop', kindHint: 'Ruin Prop', defaultRadius: 26, drawSize: 66, previewColor: '#a69a87' },
  { id: 'roBrokenPillar', label: 'Pillar', spriteKey: 'roBrokenPillar', paletteKind: 'prop', kindHint: 'Ruin Prop', defaultRadius: 22, drawSize: 54, previewColor: '#b7ab98' },
  { id: 'roStump', label: 'Stump', spriteKey: 'roStump', paletteKind: 'prop', kindHint: 'Forest Prop', defaultRadius: 17, drawSize: 46, previewColor: '#7a5738' },
  { id: 'roBush', label: 'Bush', spriteKey: 'roBush', paletteKind: 'prop', kindHint: 'Foliage Prop', defaultRadius: 17, drawSize: 48, previewColor: '#48742f' },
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
      sightRange: cfg.sightRange,
      attackSpeed: cfg.attackSpeed,
      moveSpeed: cfg.moveSpeed,
      turnRate: cfg.turnRate,
      rangeType: cfg.rangeType,
      startingLevel: cfg.startingLevel ?? 1,
      maxItems: cfg.maxItems ?? 4,
      respawnTimeScale: cfg.respawnTimeScale ?? 1,
      team: item.team ?? 'blue',
    };
  }
  if (item.paletteKind === 'minion') {
    const isRanged = item.id.includes('ranged');
    const tpl = getMinionBaseTemplate(isRanged ? 'ranged' : 'melee', MAP_DATA);
    return {
      hp: tpl.hp,
      ad: tpl.ad,
      armor: tpl.armor,
      attackRange: tpl.attackRange,
      sightRange: tpl.sightRange,
      attackSpeed: tpl.attackSpeed,
      moveSpeed: tpl.moveSpeed,
      turnRate: tpl.turnRate,
      rangeType: isRanged ? 'Ranged' : 'Melee',
      team: item.team ?? 'blue',
    };
  }
  if (item.paletteKind === 'neutral') {
    const kind =
      item.id === 'creep_snake' ? 'snake' : item.id === 'creep_lion' ? 'lion' : 'wolf';
    const tpl = getCreepBaseTemplate(kind, MAP_DATA);
    return {
      hp: tpl.hp,
      ad: tpl.ad,
      armor: tpl.armor,
      attackRange: tpl.attackRange,
      sightRange: tpl.sightRange,
      attackSpeed: tpl.attackSpeed,
      moveSpeed: tpl.moveSpeed,
      turnRate: tpl.turnRate,
      rangeType: 'Melee',
      team: 'neutral',
      respawnDuration: tpl.respawnDuration,
      goldReward: tpl.goldReward,
      xpReward: tpl.xpReward,
    };
  }
  if (item.paletteKind === 'building') {
    if (item.id.startsWith('tower')) {
      return {
        hp: 2200,
        ad: 250,
        armor: 20,
        attackRange: 318,
        sightRange: 420,
        attackSpeed: 0.9,
        team: item.team ?? 'neutral',
        blocksPathfinding: true,
      };
    }
    if (item.id.startsWith('fountain')) {
      return {
        healingMultiplier: 2,
        healRadius: 150,
        shopInteractRange: 320,
        sightRange: 420,
        team: item.team ?? 'blue',
        blocksPathfinding: true,
      };
    }
    if (item.id.startsWith('forge')) {
      return {
        hp: 1500,
        ad: 0,
        armor: 15,
        attackRange: 0,
        sightRange: 300,
        attackSpeed: 0,
        shopInteractRange: 320,
        team: item.team ?? 'neutral',
        blocksPathfinding: true,
      };
    }
    return {
      hp: 1500,
      ad: 0,
      armor: 15,
      attackRange: 0,
      sightRange: item.id === 'buildingWatchtower' ? 520 : 300,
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

export function hydrateObjectOverridesFromGame(
  mapData: MapData | null | undefined,
  paletteItems: PaletteItem[]
): Record<string, ObjectOverride> {
  const result: Record<string, ObjectOverride> = {};
  if (!mapData?.unitOverrides) return result;
  for (const [itemId, raw] of Object.entries(mapData.unitOverrides)) {
    const item = paletteItems.find((candidate) => candidate.id === itemId);
    const { label, spriteKey, drawSize, particleEmitter, ...stats } = raw;
    result[itemId] = {
      label: label ?? item?.label ?? itemId,
      radius: item?.defaultRadius ?? 24,
      drawSize: drawSize ?? item?.drawSize ?? 64,
      spriteKey: spriteKey ?? item?.spriteKey,
      stats: Object.keys(stats).length > 0 ? { ...stats } : undefined,
      ...(particleEmitter ? { particleEmitter: cloneParticleEmitter(particleEmitter) } : {}),
    };
  }
  if (mapData?.buildings) {
    const hydrateBuilding = (itemId: string, stats: MapUnitStats) => {
      const cleaned = Object.fromEntries(
        Object.entries(stats).filter(([, v]) => v !== undefined)
      ) as MapUnitStats;
      if (Object.keys(cleaned).length === 0) return;
      const item = paletteItems.find((candidate) => candidate.id === itemId);
      const existing = result[itemId];
      result[itemId] = {
        label: existing?.label ?? item?.label ?? itemId,
        radius: existing?.radius ?? item?.defaultRadius ?? 32,
        drawSize: existing?.drawSize ?? item?.drawSize ?? 96,
        spriteKey: existing?.spriteKey ?? item?.spriteKey,
        stats: { ...cleaned, ...(existing?.stats ?? {}) },
      };
    };
    const bt = mapData.buildings.towers.blue;
    hydrateBuilding('towerblue', {
      hp: bt.hp,
      ad: bt.ad,
      armor: bt.armor,
      attackRange: bt.attackRange,
      attackSpeed: bt.attackSpeed,
      sightRange: bt.sightRange,
    });
    const rt = mapData.buildings.towers.red;
    hydrateBuilding('towerred', {
      hp: rt.hp,
      ad: rt.ad,
      armor: rt.armor,
      attackRange: rt.attackRange,
      attackSpeed: rt.attackSpeed,
      sightRange: rt.sightRange,
    });
    hydrateBuilding('fountainblue', {
      healingMultiplier: mapData.buildings.fountains.blue.healingMultiplier,
      shopInteractRange: mapData.buildings.fountains.blue.shopInteractRange,
    });
    hydrateBuilding('fountainred', {
      healingMultiplier: mapData.buildings.fountains.red.healingMultiplier,
      shopInteractRange: mapData.buildings.fountains.red.shopInteractRange,
    });
    hydrateBuilding('forgeblue', {
      shopInteractRange: mapData.buildings.forges.blue.shopInteractRange,
    });
    hydrateBuilding('forgered', {
      shopInteractRange: mapData.buildings.forges.red.shopInteractRange,
    });
  }
  return result;
}

export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5];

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
  removedStructureIds: [],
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
    placedItems: s.placedItems.map((p) => ({
      ...p,
      ...(p.particleEmitter ? { particleEmitter: cloneParticleEmitter(p.particleEmitter) } : {}),
    })),
    removedObstacleIndices: [...(s.removedObstacleIndices ?? [])],
    removedBuildingIndices: [...(s.removedBuildingIndices ?? [])],
    removedStructureIds: [...(s.removedStructureIds ?? [])],
    removedCampIds: [...(s.removedCampIds ?? [])],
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
      unitTypes: [...(mapData?.editorLayers?.objects?.unitTypes ?? DEFAULT_LAYER_SETTINGS.objects.unitTypes)],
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

export function hydrateEditorGameData(mapData: MapData): MapData {
  const cloned = cloneGameData(mapData);
  cloned.obstacles = getGameObstacles(cloned);
  cloned.floorDebris = getGameDebris(cloned);
  cloned.paths = getGamePaths(cloned);
  delete cloned.props;
  delete cloned.propsLegend;
  delete cloned.debris;
  delete cloned.debrisLegend;
  if (cloned.atlasLayout) {
    cloned.atlasLayout = {
      ...cloned.atlasLayout,
      sprites: extractSpriteSheetEntries(
        cloned.atlasLayout.sprites as SpriteSheetEntry[] | Record<string, SpriteSheetEntry> | undefined
      ).map((sprite) => ({
        ...sprite,
        category: normalizeSpriteCategory(sprite.category, sprite.key, sprite.autotileSlot),
      })),
    };
  }
  return cloned;
}

export function hydratePlacedItemsFromGameData(
  mapData: MapData,
  customUnits?: MapCustomUnitDef[]
): PlacedMapItem[] {
  const objects = mapData.proceduralObjects ?? [];
  if (objects.length === 0) return [];
  const paletteItems: PaletteItem[] = [
    ...ALL_PALETTE_ITEMS,
    ...(customUnits ?? mapData.customUnits ?? []).map(customUnitDefToPaletteItem),
  ];
  const byId = new Map(paletteItems.map((item) => [item.id, item] as const));
  const result: PlacedMapItem[] = [];
  for (const obj of objects) {
    if (!obj || typeof obj.id !== 'string' || obj.id.startsWith('procedural-')) continue;
    const item = byId.get(obj.itemId);
    if (!item || (item.paletteKind !== 'hero' && item.paletteKind !== 'minion')) continue;
    result.push({
      id: obj.id,
      itemId: item.id,
      paletteKind: item.paletteKind,
      label: item.label,
      kindHint: item.kindHint,
      spriteKey: item.spriteKey,
      drawSize: item.drawSize,
      radius: item.defaultRadius,
      team: item.team,
      color: item.previewColor,
      blocksPathfinding: Boolean(obj.blocksPathfinding),
      ...(obj.particleEmitter ? { particleEmitter: cloneParticleEmitter(obj.particleEmitter) } : {}),
      x: obj.x,
      y: obj.y,
    });
  }
  return result;
}

export function serializeEditedGameData(params: {
  baseMap: MapData;
  customSprites: Record<string, string>;
  colorPalette?: string[];
  atlasManifest?: SpriteCollectionManifest;
  atlasImageDataUrl?: string;
  layerSettings: MapEditorLayerSettings;
  objectOverrides: Record<string, ObjectOverride>;
  customUnits?: MapCustomUnitDef[];
  removedPaletteUnitIds?: string[];
  actions?: MapActionRule[];
  audioSamples?: MapAudioSample[];
  soundtrack?: MapSoundtrack;
  frameAnimations?: MapFrameAnimationLibrary;
  scripts?: Record<string, string>;
  scriptsZip?: string;
  uiFlow?: UiFlowGraph;
  controlBindings?: MapControlBindings;
  snapshot: EditorSnapshot;
  getProceduralObjects: (mapData: MapData, settings: MapEditorLayerSettings) => MapData['proceduralObjects'];
}): MapData {
  const {
    baseMap,
    customSprites,
    colorPalette,
    atlasManifest,
    atlasImageDataUrl,
    layerSettings,
    objectOverrides,
    customUnits,
    removedPaletteUnitIds,
    actions,
    audioSamples,
    soundtrack,
    frameAnimations,
    scripts,
    scriptsZip,
    uiFlow,
    controlBindings,
    snapshot,
    getProceduralObjects,
  } = params;
  const out = cloneGameData(baseMap);
  const hasHeroOverride = Object.keys(objectOverrides).some((id) =>
    /^hero_(heracles|artemis|hades|dionysus)_/.test(id)
  );
  if (baseMap.playerConfigs !== undefined || baseMap.heroConfigs !== undefined || hasHeroOverride) {
    out.playerConfigs = resolveHeroConfigsFromGameData(baseMap);
    delete out.heroConfigs;
  }
  if (actions !== undefined) {
    out.actions = cloneGameActionRules(actions);
  } else if (baseMap.actions) {
    out.actions = cloneGameActionRules(baseMap.actions);
  }
  if (audioSamples !== undefined) {
    out.audioSamples =
      audioSamples.length > 0
        ? (JSON.parse(JSON.stringify(audioSamples)) as MapAudioSample[])
        : undefined;
  } else if (baseMap.audioSamples?.length) {
    out.audioSamples = JSON.parse(JSON.stringify(baseMap.audioSamples)) as MapAudioSample[];
  }
  if (soundtrack !== undefined) {
    out.soundtrack =
      soundtrack.songs.length > 0
        ? (JSON.parse(JSON.stringify(soundtrack)) as MapSoundtrack)
        : undefined;
  } else if (baseMap.soundtrack?.songs?.length) {
    out.soundtrack = JSON.parse(JSON.stringify(baseMap.soundtrack)) as MapSoundtrack;
  }
  if (frameAnimations !== undefined) {
    out.frameAnimations =
      frameAnimations.animations.length > 0
        ? cloneFrameAnimationLibrary(frameAnimations)
        : undefined;
  } else if (baseMap.frameAnimations?.animations?.length) {
    out.frameAnimations = cloneFrameAnimationLibrary(baseMap.frameAnimations);
  }
  if (scripts !== undefined) {
    const clonedScripts = cloneGameScripts(scripts);
    if (clonedScripts && Object.keys(clonedScripts).length > 0) {
      out.scriptsZip = scriptsZip || packScriptsZipDataUrlSync(clonedScripts);
    } else {
      delete out.scriptsZip;
    }
  } else if (baseMap.scriptsZip) {
    out.scriptsZip = baseMap.scriptsZip;
  } else {
    const legacyScripts = cloneGameScripts(baseMap.scripts);
    if (legacyScripts && Object.keys(legacyScripts).length > 0) {
      out.scriptsZip = packScriptsZipDataUrlSync(legacyScripts);
    } else {
      delete out.scriptsZip;
    }
  }
  delete out.scripts;
  if (uiFlow !== undefined) {
    out.uiFlow = extractGameUiFlow(uiFlow);
  } else if (baseMap.uiFlow) {
    out.uiFlow = extractGameUiFlow(baseMap.uiFlow);
  }
  if (controlBindings !== undefined) {
    out.controlBindings = JSON.parse(JSON.stringify(controlBindings)) as MapControlBindings;
  } else if (baseMap.controlBindings) {
    out.controlBindings = JSON.parse(
      JSON.stringify(baseMap.controlBindings)
    ) as MapControlBindings;
  }
  if (baseMap.data !== undefined) {
    out.data = JSON.parse(JSON.stringify(baseMap.data)) as Record<string, unknown>;
  }
  out.customSprites = Object.keys(customSprites).length ? { ...customSprites } : undefined;
  out.colorPalette = colorPalette && colorPalette.length > 0 ? [...colorPalette] : undefined;
  const resolvedAtlasManifest = atlasManifest
    ? (JSON.parse(JSON.stringify(atlasManifest)) as SpriteCollectionManifest)
    : out.atlasLayout;
  out.atlasLayout = resolvedAtlasManifest;
  if (atlasImageDataUrl && atlasImageDataUrl.startsWith('data:image/png;base64,')) {
    out.atlasImageDataUrl = atlasImageDataUrl;
  } else if (!out.atlasImageDataUrl && resolvedAtlasManifest) {
    const bundled = exportSpriteCollectionSheetSync({
      manifest: resolvedAtlasManifest,
      drawGuides: false,
    });
    if (bundled.ok) {
      out.atlasImageDataUrl = bundled.dataUrl;
    }
  }
  out.customUnits =
    customUnits && customUnits.length > 0 ? customUnits.map((unit) => ({ ...unit })) : undefined;
  out.removedPaletteUnitIds =
    removedPaletteUnitIds && removedPaletteUnitIds.length > 0
      ? [...removedPaletteUnitIds]
      : undefined;
  const defaultObjectsJson = JSON.stringify(DEFAULT_LAYER_SETTINGS.objects);
  const shouldKeepEditorObjects =
    baseMap.editorLayers?.objects !== undefined ||
    JSON.stringify(layerSettings.objects) !== defaultObjectsJson;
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
      ...(layerSettings.tiles.laneDeleted ? { laneDeleted: true } : {}),
      customLayers: (layerSettings.tiles.customLayers ?? []).map((layer) => ({
        ...layer,
        sprites: [...layer.sprites],
        tiles: encodeCustomLayerTilesToAscii(
          snapshot.customLayerTiles[layer.id] ?? layer.tiles,
          out.world.tilesX,
          out.world.tilesY
        ),
      })),
    },
    path: { ...layerSettings.path, sprites: [...layerSettings.path.sprites] },
    ...(shouldKeepEditorObjects
      ? {
          objects: {
            ...layerSettings.objects,
            unitTypes: [...layerSettings.objects.unitTypes],
            ...(layerSettings.objects.layerLabels
              ? { layerLabels: { ...layerSettings.objects.layerLabels } }
              : {}),
          },
        }
      : {}),
  } as MapEditorLayerSettings;
  syncLaneFromPaths(out, getGamePaths(baseMap));
  out.lane.halfWidth = layerSettings.path.width / 2;
  out.proceduralObjects = (getProceduralObjects(out, layerSettings) ?? []).map((obj) => ({
    ...obj,
    ...(objectOverrides[obj.itemId]?.stats?.blocksPathfinding !== undefined
      ? { blocksPathfinding: objectOverrides[obj.itemId]?.stats?.blocksPathfinding }
      : {}),
  }));

  const serializedOverrides: Record<string, MapUnitOverride> = {};
  for (const [itemId, override] of Object.entries(objectOverrides)) {
    out.propDrawSizes[itemId] = { width: override.drawSize, height: override.drawSize };
    const entry: MapUnitOverride = {
      ...(override.stats ?? {}),
      label: override.label,
      drawSize: override.drawSize,
    };
    if (override.spriteKey) entry.spriteKey = override.spriteKey;
    if (override.particleEmitter) {
      entry.particleEmitter = cloneParticleEmitter(override.particleEmitter);
    }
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
  if (objectOverrides.fountainblue?.stats?.shopInteractRange !== undefined) {
    out.buildings.fountains.blue.shopInteractRange =
      objectOverrides.fountainblue.stats.shopInteractRange;
  }
  if (objectOverrides.fountainred?.stats?.shopInteractRange !== undefined) {
    out.buildings.fountains.red.shopInteractRange =
      objectOverrides.fountainred.stats.shopInteractRange;
  }
  if (objectOverrides.forgeblue?.stats?.shopInteractRange !== undefined) {
    out.buildings.forges.blue.shopInteractRange =
      objectOverrides.forgeblue.stats.shopInteractRange;
  }
  if (objectOverrides.forgered?.stats?.shopInteractRange !== undefined) {
    out.buildings.forges.red.shopInteractRange =
      objectOverrides.forgered.stats.shopInteractRange;
  }
  for (const team of ['blue', 'red'] as const) {
    const towerStats = objectOverrides[`tower${team}`]?.stats;
    if (!towerStats) continue;
    const dst = out.buildings.towers[team];
    if (towerStats.hp !== undefined) dst.hp = towerStats.hp;
    if (towerStats.ad !== undefined) dst.ad = towerStats.ad;
    if (towerStats.armor !== undefined) dst.armor = towerStats.armor;
    if (towerStats.attackRange !== undefined) dst.attackRange = towerStats.attackRange;
    if (towerStats.attackSpeed !== undefined) dst.attackSpeed = towerStats.attackSpeed;
    if (towerStats.sightRange !== undefined) dst.sightRange = towerStats.sightRange;
  }
  if (out.playerConfigs) {
    for (const [itemId, ov] of Object.entries(objectOverrides)) {
      const m = /^hero_(heracles|artemis|hades|dionysus)_/.exec(itemId);
      if (!m || !ov.stats) continue;
      const heroId = m[1] as HeroId;
      const cfg = out.playerConfigs[heroId];
      if (!cfg) continue;
      if (ov.stats.startingLevel !== undefined) cfg.startingLevel = ov.stats.startingLevel;
      if (ov.stats.maxItems !== undefined) cfg.maxItems = ov.stats.maxItems;
      if (ov.stats.respawnTimeScale !== undefined) cfg.respawnTimeScale = ov.stats.respawnTimeScale;
    }
  }

  out.terrainLegend = out.terrainLegend.map((entry) => {
    if (entry.character !== 'g' && entry.character !== 'l') {
      return { ...entry, variants: [...entry.variants] };
    }
    const terrainSettings =
      entry.character === 'l' ? layerSettings.tiles.lane : layerSettings.tiles.grass;
    const group = entry.character === 'l' ? 'stone' : 'grass';
    const fallbackSprite = TERRAIN_ITEMS.find((item) => item.group === group)?.id ?? entry.id;
    const variants = terrainSettings.sprites.filter((sprite) => Boolean(sprite));
    const enabledSprites = variants.length > 0 ? variants : [fallbackSprite];
    return {
      ...entry,
      id: enabledSprites[0],
      variants: terrainSettings.procedural ? enabledSprites.slice(1) : [],
      pattern: terrainSettings.pattern,
      autotileSetId: terrainSettings.autotileSetId ?? entry.autotileSetId,
      blocksPathfinding: Boolean(terrainSettings.blocksPathfinding),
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

  for (const structId of snapshot.removedStructureIds ?? []) {
    const [part, team] = structId.split('-');
    if (team !== 'blue' && team !== 'red') continue;
    if (part === 'fountain') out.buildings.fountains[team].deleted = true;
    else if (part === 'forge') out.buildings.forges[team].deleted = true;
    else if (part === 'tower') out.buildings.towers[team].deleted = true;
  }

  for (const placed of snapshot.placedItems) {
    if (placed.itemId === 'fountainblue' || placed.itemId === 'fountainred') {
      const team = placed.itemId === 'fountainblue' ? 'blue' : 'red';
      out.buildings.fountains[team].x = placed.x;
      out.buildings.fountains[team].y = placed.y;
      delete out.buildings.fountains[team].deleted;
    } else if (placed.itemId === 'towerblue' || placed.itemId === 'towerred') {
      const team = placed.itemId === 'towerblue' ? 'blue' : 'red';
      out.buildings.towers[team].x = placed.x;
      out.buildings.towers[team].y = placed.y;
      delete out.buildings.towers[team].deleted;
    } else if (placed.itemId === 'forgeblue' || placed.itemId === 'forgered') {
      const team = placed.itemId === 'forgeblue' ? 'blue' : 'red';
      out.buildings.forges[team].x = placed.x;
      out.buildings.forges[team].y = placed.y;
      delete out.buildings.forges[team].deleted;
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
        ...(placed.blocksPathfinding ? { blocksPathfinding: true } : {}),
      } as MapData['camps'][number]);
    }
  }
  const placedItemIds = new Set(snapshot.placedItems.map((placed) => placed.id));
  const preservedNonPaletteObjects = (baseMap.proceduralObjects ?? []).filter(
    (obj) =>
      obj &&
      typeof obj.id === 'string' &&
      !obj.id.startsWith('procedural-') &&
      !placedItemIds.has(obj.id) &&
      !snapshot.placedItems.some((p) => p.id === obj.id) &&
      (() => {
        const knownPalette = ALL_PALETTE_ITEMS.find((p) => p.id === obj.itemId);
        if (knownPalette && (knownPalette.paletteKind === 'hero' || knownPalette.paletteKind === 'minion')) {
          return false;
        }
        const customPalette = (customUnits ?? baseMap.customUnits ?? []).find(
          (u) => u.id === obj.itemId
        );
        if (customPalette) return false;
        return true;
      })()
  );
  out.proceduralObjects.push(
    ...preservedNonPaletteObjects.map((obj) => ({ ...obj })),
    ...snapshot.placedItems
      .filter((placed) => placed.paletteKind === 'hero' || placed.paletteKind === 'minion')
      .map(({ id, itemId, x, y, blocksPathfinding, particleEmitter }) => ({
        id,
        itemId,
        x,
        y,
        ...(blocksPathfinding !== undefined ? { blocksPathfinding } : {}),
        ...(particleEmitter ? { particleEmitter: cloneParticleEmitter(particleEmitter) } : {}),
      }))
  );

  const encodedProps = encodeGameProps(mergedObstacles, out.world, out.propsLegend);
  out.props = encodedProps.props;
  out.propsLegend = encodedProps.propsLegend;
  delete out.obstacles;

  // 3) Merge floor debris and encode as string grid + legend
  const cellSize = out.world.cellSize || CELL_SIZE;
  const debrisByTile = new Map<string, FloorDebris>();
  for (const fd of out.floorDebris ?? []) {
    const c = Math.max(0, Math.min(out.world.tilesX - 1, Math.floor(fd.x / cellSize)));
    const r = Math.max(0, Math.min(out.world.tilesY - 1, Math.floor(fd.y / cellSize)));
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
      x: c * cellSize + cellSize / 2,
      y: r * cellSize + cellSize / 2,
      size: objectOverrides[debrisKind]?.drawSize ?? 20,
    });
  }
  const encodedDebris = encodeGameDebris(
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

  // 5) Synchronize ASCII fog array when fogOfWar is active
  if (out.settings?.fogOfWar) {
    const safeCols = Math.max(1, out.world.tilesX);
    const safeRows = Math.max(1, out.world.tilesY);
    const sourceFog = Array.isArray(out.fog) ? out.fog : [];
    const nextFog: string[] = [];
    for (let r = 0; r < safeRows; r++) {
      const existing = typeof sourceFog[r] === 'string' ? sourceFog[r] : '';
      nextFog.push(
        existing.length >= safeCols
          ? existing.slice(0, safeCols)
          : existing + 'F'.repeat(safeCols - existing.length)
      );
    }
    out.fog = nextFog;
  } else {
    delete out.fog;
  }

  syncClosedRegionFlags(out);
  return out;
}
