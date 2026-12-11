import { HeroConfig, HeroId, ShopItem } from './types';
import rawEmptyMapData from '../../maps/emptyMap.json';
import rawMapData from '../../maps/map.json';
import { setMapCustomSprites } from './sprites';
import type { SpriteCollectionManifest } from './atlas';
import { cloneMapActionRules, type MapActionRule } from './mapActions';
import type { FloorDebris, Obstacle, Point } from './types';

export interface JungleCampDef {
  id: string;
  kind: 'wolf' | 'snake' | 'lion';
  name: string;
  x: number;
  y: number;
  count: number;
}

export type MapPattern = 'random' | 'chess' | 'autotile';

export interface MapTerrainTileLayerSettings {
  procedural: boolean;
  sprites: string[];
  pattern: MapPattern;
  autotileSetId?: string;
  blocksPathfinding?: boolean;
  label?: string;
}

export interface CustomTileLayerDef {
  id: string;
  name: string;
  visible?: boolean;
  procedural: boolean;
  sprites: string[];
  pattern: MapPattern;
  autotileSetId?: string;
  blocksPathfinding?: boolean;
  tiles: string[];
}

export type MapCameraMode = 'moba' | 'follow' | 'side_scroller';
export type MapMirrorAxis =
  | 'diagonal_point'
  | 'diagonal_tl_br'
  | 'diagonal_tr_bl'
  | 'horizontal'
  | 'vertical';

export interface MapGameSettings {
  gameSpeedMultiplier: number;
  initialMatchTime: number;
  initialWaveTimer: number;
  initialHeroGold: number;
  startingHeroLevel: number;
  passiveGoldAmount: number;
  passiveGoldInterval: number;
  shopInteractRange: number;
  maxHeroItems: number;
  recallDuration: number;
  respawnTimeScale: number;
  goldMineCaptureTime: number;
  goldMineCooldown: number;
  goldMineBonusGold: number;
  goldMineBonusXp: number;
  towerMaxHp: number;
  towerAd: number;
  towerArmor: number;
  towerAttackRange: number;
  cameraMode: MapCameraMode;
  mirrorAxis: MapMirrorAxis;
  allowMouseMove: boolean;
  allowWasdMove: boolean;
  gravityEnabled: boolean;
  gravityStrength: number;
  jumpImpulse: number;
  fogOfWar: boolean;
  fogAutotileSetId?: string;
}

export interface MapEditorLayerSettings {
  tiles: {
    procedural: boolean;
    sprites: string[];
    pattern: MapPattern;
    grass: MapTerrainTileLayerSettings;
    lane: MapTerrainTileLayerSettings;
    laneDeleted?: boolean;
    customLayers?: CustomTileLayerDef[];
  };
  path: {
    width: number;
    procedural: boolean;
    sprites: string[];
    pattern: MapPattern;
    autotileSetId?: string;
  };
  objects: {
    procedural: boolean;
    spreadCount: number;
    unitTypes: string[];
    pattern: MapPattern;
    layerLabels?: Partial<
      Record<'props' | 'debris' | 'heroes' | 'minions' | 'neutrals' | 'buildings', string>
    >;
  };
}

export interface MapBuildings {
  fountains: {
    blue: Point & { radius: number; pathfindingRadius: number; healingMultiplier: number };
    red: Point & { radius: number; pathfindingRadius: number; healingMultiplier: number };
  };
  forges: { blue: Point & { radius: number }; red: Point & { radius: number } };
  towers: { blue: Point & { radius: number }; red: Point & { radius: number } };
  landmarks: (Obstacle & { blocksPathfinding: boolean })[];
}

export interface ProceduralMapObject {
  id: string;
  itemId: string;
  x: number;
  y: number;
  blocksPathfinding?: boolean;
}

export interface PropsLegendEntry {
  character: string;
  id: Obstacle['kind'];
  radius: number;
  blocksPathfinding: boolean;
}

export interface DebrisLegendEntry {
  character: string;
  id: FloorDebris['kind'];
  size: number;
}

export interface MapPathScatterSettings {
  procedural: boolean;
  spreadCount: number;
  unitTypes: string[];
  pattern: MapPattern;
  areaMode?: 'region' | 'border';
  seed?: number;
  alignToGrid?: boolean;
}

export interface MapPath {
  id: string;
  name: string;
  points: Point[];
  closed?: boolean;
  visible?: boolean;
  scatter?: MapPathScatterSettings;
}

export interface MapUnitStats {
  hp?: number;
  mana?: number;
  manaPerLevel?: number;
  ad?: number;
  adPerLevel?: number;
  armor?: number;
  attackRange?: number;
  sightRange?: number;
  attackSpeed?: number;
  moveSpeed?: number;
  turnRate?: number;
  rangeType?: 'Melee' | 'Mid-Ranged' | 'Ranged';
  team?: 'blue' | 'red' | 'neutral';
  respawnDuration?: number;
  goldReward?: number;
  xpReward?: number;
  healingMultiplier?: number;
  healRadius?: number;
  blocksPathfinding?: boolean;
}

export interface MapUnitOverride extends MapUnitStats {
  label?: string;
  spriteKey?: string;
  drawSize?: number;
}

export interface MapCustomUnitDef {
  id: string;
  label: string;
  spriteKey: string;
  paletteKind: 'building' | 'neutral' | 'hero' | 'minion';
  unitTab: 'buildings' | 'neutrals' | 'heroes' | 'minions';
  kindHint: string;
  defaultRadius: number;
  drawSize: number;
  previewColor: string;
  team?: 'blue' | 'red';
}

export interface MapData {
  version: number;
  id: string;
  name: string;
  description: string;
  thumbSprite?: string;
  world: { cellSize: number; tilesX: number; tilesY: number };
  pathfinding: {
    cellSize: number;
    laneBoundaryDistance: number;
    heroClearance: number;
    enforceLaneBoundary?: boolean;
  };
  goldMine: { captureRadius: number; ringRadius: number };
  terrain: string[];
  fog?: string[];
  lane: { start: Point; end: Point; halfWidth: number };
  paths?: MapPath[];
  buildings: MapBuildings;
  structures?: Omit<MapBuildings, 'landmarks'> & { landmarks?: MapBuildings['landmarks'] };
  camps: JungleCampDef[];
  terrainLegend: {
    character: string;
    id: string;
    pattern: MapPattern;
    variants: string[];
    autotileSetId?: string;
    blocksPathfinding?: boolean;
  }[];
  props?: string[];
  propsLegend?: PropsLegendEntry[];
  debris?: string[];
  debrisLegend?: DebrisLegendEntry[];
  obstacles?: (Obstacle & { blocksPathfinding: boolean })[];
  floorDebris?: FloorDebris[];
  propDrawSizes: Record<string, { width: number; height: number }>;
  editorLayers?: MapEditorLayerSettings;
  proceduralObjects?: ProceduralMapObject[];
  customSprites?: Record<string, string>;
  atlasLayout?: SpriteCollectionManifest;
  colorPalette?: string[];
  unitOverrides?: Record<string, MapUnitOverride>;
  customUnits?: MapCustomUnitDef[];
  removedPaletteUnitIds?: string[];
  actions?: MapActionRule[];
  settings?: Partial<MapGameSettings>;
}

export const DEFAULT_MAP_SETTINGS: MapGameSettings = {
  gameSpeedMultiplier: 0.8,
  initialMatchTime: 0,
  initialWaveTimer: 2.0,
  initialHeroGold: 0,
  startingHeroLevel: 1,
  passiveGoldAmount: 2,
  passiveGoldInterval: 1,
  shopInteractRange: 320,
  maxHeroItems: 4,
  recallDuration: 3.0,
  respawnTimeScale: 1.0,
  goldMineCaptureTime: 3.2,
  goldMineCooldown: 35,
  goldMineBonusGold: 150,
  goldMineBonusXp: 80,
  towerMaxHp: 2200,
  towerAd: 250,
  towerArmor: 20,
  towerAttackRange: 318,
  cameraMode: 'moba',
  mirrorAxis: 'diagonal_point',
  allowMouseMove: true,
  allowWasdMove: true,
  gravityEnabled: false,
  gravityStrength: 980,
  jumpImpulse: 420,
  fogOfWar: false,
  fogAutotileSetId: 'fog_auto',
};

export function getMapSettings(mapData: Pick<MapData, 'settings'> = MAP_DATA): MapGameSettings {
  const raw = mapData?.settings;
  if (!raw) return { ...DEFAULT_MAP_SETTINGS };
  return {
    ...DEFAULT_MAP_SETTINGS,
    ...raw,
    gameSpeedMultiplier:
      typeof raw.gameSpeedMultiplier === 'number' && Number.isFinite(raw.gameSpeedMultiplier)
        ? Math.max(0.1, Math.min(4, raw.gameSpeedMultiplier))
        : DEFAULT_MAP_SETTINGS.gameSpeedMultiplier,
    initialMatchTime:
      typeof raw.initialMatchTime === 'number' && Number.isFinite(raw.initialMatchTime)
        ? Math.max(0, raw.initialMatchTime)
        : DEFAULT_MAP_SETTINGS.initialMatchTime,
    initialWaveTimer:
      typeof raw.initialWaveTimer === 'number' && Number.isFinite(raw.initialWaveTimer)
        ? Math.max(0, raw.initialWaveTimer)
        : DEFAULT_MAP_SETTINGS.initialWaveTimer,
    initialHeroGold:
      typeof raw.initialHeroGold === 'number' && Number.isFinite(raw.initialHeroGold)
        ? Math.max(0, Math.round(raw.initialHeroGold))
        : DEFAULT_MAP_SETTINGS.initialHeroGold,
    startingHeroLevel:
      typeof raw.startingHeroLevel === 'number' && Number.isFinite(raw.startingHeroLevel)
        ? Math.max(1, Math.min(18, Math.round(raw.startingHeroLevel)))
        : DEFAULT_MAP_SETTINGS.startingHeroLevel,
    passiveGoldAmount:
      typeof raw.passiveGoldAmount === 'number' && Number.isFinite(raw.passiveGoldAmount)
        ? Math.max(0, raw.passiveGoldAmount)
        : DEFAULT_MAP_SETTINGS.passiveGoldAmount,
    passiveGoldInterval:
      typeof raw.passiveGoldInterval === 'number' && Number.isFinite(raw.passiveGoldInterval)
        ? Math.max(0.1, raw.passiveGoldInterval)
        : DEFAULT_MAP_SETTINGS.passiveGoldInterval,
    shopInteractRange:
      typeof raw.shopInteractRange === 'number' && Number.isFinite(raw.shopInteractRange)
        ? Math.max(60, raw.shopInteractRange)
        : DEFAULT_MAP_SETTINGS.shopInteractRange,
    maxHeroItems:
      typeof raw.maxHeroItems === 'number' && Number.isFinite(raw.maxHeroItems)
        ? Math.max(0, Math.min(6, Math.round(raw.maxHeroItems)))
        : DEFAULT_MAP_SETTINGS.maxHeroItems,
    recallDuration:
      typeof raw.recallDuration === 'number' && Number.isFinite(raw.recallDuration)
        ? Math.max(0.2, raw.recallDuration)
        : DEFAULT_MAP_SETTINGS.recallDuration,
    respawnTimeScale:
      typeof raw.respawnTimeScale === 'number' && Number.isFinite(raw.respawnTimeScale)
        ? Math.max(0.1, Math.min(5, raw.respawnTimeScale))
        : DEFAULT_MAP_SETTINGS.respawnTimeScale,
    goldMineCaptureTime:
      typeof raw.goldMineCaptureTime === 'number' && Number.isFinite(raw.goldMineCaptureTime)
        ? Math.max(0.2, raw.goldMineCaptureTime)
        : DEFAULT_MAP_SETTINGS.goldMineCaptureTime,
    goldMineCooldown:
      typeof raw.goldMineCooldown === 'number' && Number.isFinite(raw.goldMineCooldown)
        ? Math.max(0, raw.goldMineCooldown)
        : DEFAULT_MAP_SETTINGS.goldMineCooldown,
    goldMineBonusGold:
      typeof raw.goldMineBonusGold === 'number' && Number.isFinite(raw.goldMineBonusGold)
        ? Math.max(0, Math.round(raw.goldMineBonusGold))
        : DEFAULT_MAP_SETTINGS.goldMineBonusGold,
    goldMineBonusXp:
      typeof raw.goldMineBonusXp === 'number' && Number.isFinite(raw.goldMineBonusXp)
        ? Math.max(0, Math.round(raw.goldMineBonusXp))
        : DEFAULT_MAP_SETTINGS.goldMineBonusXp,
    towerMaxHp:
      typeof raw.towerMaxHp === 'number' && Number.isFinite(raw.towerMaxHp)
        ? Math.max(100, Math.round(raw.towerMaxHp))
        : DEFAULT_MAP_SETTINGS.towerMaxHp,
    towerAd:
      typeof raw.towerAd === 'number' && Number.isFinite(raw.towerAd)
        ? Math.max(0, Math.round(raw.towerAd))
        : DEFAULT_MAP_SETTINGS.towerAd,
    towerArmor:
      typeof raw.towerArmor === 'number' && Number.isFinite(raw.towerArmor)
        ? Math.max(0, Math.round(raw.towerArmor))
        : DEFAULT_MAP_SETTINGS.towerArmor,
    towerAttackRange:
      typeof raw.towerAttackRange === 'number' && Number.isFinite(raw.towerAttackRange)
        ? Math.max(60, Math.round(raw.towerAttackRange))
        : DEFAULT_MAP_SETTINGS.towerAttackRange,
    cameraMode:
      raw.cameraMode === 'follow' || raw.cameraMode === 'side_scroller'
        ? raw.cameraMode
        : 'moba',
    mirrorAxis:
      raw.mirrorAxis === 'diagonal_tl_br' ||
      raw.mirrorAxis === 'diagonal_tr_bl' ||
      raw.mirrorAxis === 'horizontal' ||
      raw.mirrorAxis === 'vertical' ||
      raw.mirrorAxis === 'diagonal_point'
        ? raw.mirrorAxis
        : DEFAULT_MAP_SETTINGS.mirrorAxis,
    allowMouseMove: raw.allowMouseMove ?? DEFAULT_MAP_SETTINGS.allowMouseMove,
    allowWasdMove: raw.allowWasdMove ?? DEFAULT_MAP_SETTINGS.allowWasdMove,
    gravityEnabled: raw.gravityEnabled ?? DEFAULT_MAP_SETTINGS.gravityEnabled,
    gravityStrength:
      typeof raw.gravityStrength === 'number' && Number.isFinite(raw.gravityStrength)
        ? Math.max(50, raw.gravityStrength)
        : DEFAULT_MAP_SETTINGS.gravityStrength,
    jumpImpulse:
      typeof raw.jumpImpulse === 'number' && Number.isFinite(raw.jumpImpulse)
        ? Math.max(50, raw.jumpImpulse)
        : DEFAULT_MAP_SETTINGS.jumpImpulse,
    fogOfWar: typeof raw.fogOfWar === 'boolean' ? raw.fogOfWar : DEFAULT_MAP_SETTINGS.fogOfWar,
    fogAutotileSetId:
      typeof raw.fogAutotileSetId === 'string' && raw.fogAutotileSetId.trim().length > 0
        ? raw.fogAutotileSetId.trim()
        : DEFAULT_MAP_SETTINGS.fogAutotileSetId,
  };
}

export const DEFAULT_MAP_DATA: MapData = JSON.parse(JSON.stringify(rawMapData)) as MapData;
export const EMPTY_MAP_DATA: MapData = JSON.parse(JSON.stringify(rawEmptyMapData)) as MapData;
export const BUILT_IN_MAPS: MapData[] = [DEFAULT_MAP_DATA, EMPTY_MAP_DATA];
export const MAP_DATA = rawMapData as MapData;

const INITIAL_SETTINGS = getMapSettings(MAP_DATA);
export let CELL_SIZE = MAP_DATA.world.cellSize;
export let GAME_SPEED_MULTIPLIER = INITIAL_SETTINGS.gameSpeedMultiplier;
export let WORLD_TILES_X = MAP_DATA.world.tilesX;
export let WORLD_TILES_Y = MAP_DATA.world.tilesY;
export let WORLD_WIDTH = WORLD_TILES_X * CELL_SIZE;
export let WORLD_HEIGHT = WORLD_TILES_Y * CELL_SIZE;
export let GRID_COLS = WORLD_TILES_X;
export let GRID_ROWS = WORLD_TILES_Y;

export const MINION_RADIUS = 12;
export const HERO_RADIUS = 20;
export const MELEE_RANGE = 80;
export const DEFAULT_RANGE = 320;

export const LANE_START = MAP_DATA.lane.start;
export const LANE_END = MAP_DATA.lane.end;

export const BLUE_FOUNTAIN = MAP_DATA.buildings.fountains.blue;
export const RED_FOUNTAIN = MAP_DATA.buildings.fountains.red;
export const BLUE_FORGE_POS = MAP_DATA.buildings.forges.blue;
export const RED_FORGE_POS = MAP_DATA.buildings.forges.red;
export let SHOP_INTERACT_RANGE = INITIAL_SETTINGS.shopInteractRange;
export let MAX_HERO_ITEMS = INITIAL_SETTINGS.maxHeroItems;
export let RECALL_DURATION = INITIAL_SETTINGS.recallDuration;
export const BLUE_TOWER_POS = MAP_DATA.buildings.towers.blue;
export const RED_TOWER_POS = MAP_DATA.buildings.towers.red;

export let GOLD_MINE_CAPTURE_RADIUS = MAP_DATA.goldMine.captureRadius;
export let GOLD_MINE_RING_RADIUS = MAP_DATA.goldMine.ringRadius;
export let GOLD_MINE_CAPTURE_TIME = INITIAL_SETTINGS.goldMineCaptureTime;
export let GOLD_MINE_COOLDOWN = INITIAL_SETTINGS.goldMineCooldown;
export let GOLD_MINE_BONUS_GOLD = INITIAL_SETTINGS.goldMineBonusGold;
export let GOLD_MINE_BONUS_XP = INITIAL_SETTINGS.goldMineBonusXp;

export const JUNGLE_CAMPS = MAP_DATA.camps;

export const DEFAULT_PROPS_LEGEND: PropsLegendEntry[] = [
  { character: 'T', id: 'roTree', radius: 24, blocksPathfinding: true },
  { character: 'C', id: 'roCypress', radius: 22, blocksPathfinding: true },
  { character: 'P', id: 'roPine', radius: 24, blocksPathfinding: true },
  { character: 'B', id: 'roBoulder', radius: 22, blocksPathfinding: true },
  { character: 'R', id: 'roRuin', radius: 26, blocksPathfinding: true },
  { character: 'I', id: 'roBrokenPillar', radius: 22, blocksPathfinding: true },
  { character: 'S', id: 'roStump', radius: 17, blocksPathfinding: true },
  { character: 'U', id: 'roBush', radius: 17, blocksPathfinding: true },
];

export const DEFAULT_DEBRIS_LEGEND: DebrisLegendEntry[] = [
  { character: 'l', id: 'debrisLeaves', size: 19 },
  { character: 'f', id: 'debrisFlowers', size: 20 },
  { character: 's', id: 'debrisStones', size: 22 },
];

const LEGEND_CHAR_POOL =
  'TCPBMRISUtcpbmrisuLFAClfacadefghijkmnopqvwxyzABDEFGHJKNOPQVWXYZ0123456789';

function findNearestEmptyGridCell(
  grid: string[][],
  targetCol: number,
  targetRow: number,
  tilesX: number,
  tilesY: number
): [number, number] | null {
  if (grid[targetRow]?.[targetCol] === '.') return [targetCol, targetRow];
  const maxRadius = Math.max(tilesX, tilesY);
  for (let rad = 1; rad <= maxRadius; rad++) {
    const candidates: Array<{ c: number; r: number; distSq: number }> = [];
    const rMin = Math.max(0, targetRow - rad);
    const rMax = Math.min(tilesY - 1, targetRow + rad);
    const cMin = Math.max(0, targetCol - rad);
    const cMax = Math.min(tilesX - 1, targetCol + rad);
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        if (Math.max(Math.abs(c - targetCol), Math.abs(r - targetRow)) !== rad) continue;
        if (grid[r][c] !== '.') continue;
        const dc = c - targetCol;
        const dr = r - targetRow;
        candidates.push({ c, r, distSq: dc * dc + dr * dr });
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.distSq - b.distSq);
      return [candidates[0].c, candidates[0].r];
    }
  }
  return null;
}

export function getMapObstacles(mapData: MapData): (Obstacle & { blocksPathfinding: boolean })[] {
  if (Array.isArray(mapData.props) && Array.isArray(mapData.propsLegend)) {
    const cellSize = mapData.world?.cellSize || CELL_SIZE;
    const byChar = new Map(mapData.propsLegend.map((entry) => [entry.character, entry] as const));
    const expanded: (Obstacle & { blocksPathfinding: boolean })[] = [];
    for (let r = 0; r < mapData.props.length; r++) {
      const row = mapData.props[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        const entry = byChar.get(ch);
        if (!entry) continue;
        expanded.push({
          kind: entry.id,
          x: (c + 0.5) * cellSize,
          y: (r + 0.5) * cellSize,
          radius: entry.radius,
          blocksPathfinding: entry.blocksPathfinding,
        });
      }
    }
    return expanded;
  }
  return (mapData.obstacles ?? []).map((o) => ({ ...o }));
}

export function getMapDebris(mapData: MapData): FloorDebris[] {
  if (Array.isArray(mapData.debris) && Array.isArray(mapData.debrisLegend)) {
    const cellSize = mapData.world?.cellSize || CELL_SIZE;
    const byChar = new Map(mapData.debrisLegend.map((entry) => [entry.character, entry] as const));
    const expanded: FloorDebris[] = [];
    for (let r = 0; r < mapData.debris.length; r++) {
      const row = mapData.debris[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        const entry = byChar.get(ch);
        if (!entry) continue;
        expanded.push({
          kind: entry.id,
          x: (c + 0.5) * cellSize,
          y: (r + 0.5) * cellSize,
          size: entry.size,
        });
      }
    }
    return expanded;
  }
  return (mapData.floorDebris ?? []).map((d) => ({ ...d }));
}

export function getMapPaths(mapData: MapData): MapPath[] {
  if (Array.isArray(mapData.paths)) {
    return mapData.paths.map((path) => ({
      id: path.id,
      name: path.name,
      points: path.points.map((pt) => ({ x: pt.x, y: pt.y })),
      closed: Boolean(path.closed),
      ...(path.visible === false ? { visible: false } : {}),
      ...(path.scatter
        ? {
            scatter: {
              procedural: Boolean(path.scatter.procedural),
              spreadCount: Number.isFinite(path.scatter.spreadCount)
                ? path.scatter.spreadCount
                : 12,
              unitTypes: Array.isArray(path.scatter.unitTypes)
                ? [...path.scatter.unitTypes]
                : [],
              pattern: (path.scatter.pattern === 'chess'
                ? 'chess'
                : path.scatter.pattern === 'autotile'
                  ? 'autotile'
                  : 'random') as MapPattern,
              ...(path.scatter.areaMode ? { areaMode: path.scatter.areaMode } : {}),
              ...(path.scatter.seed !== undefined ? { seed: path.scatter.seed } : {}),
              ...(path.scatter.alignToGrid !== undefined
                ? { alignToGrid: path.scatter.alignToGrid }
                : {}),
            },
          }
        : {}),
    }));
  }
  return [
    {
      id: 'mid-lane',
      name: 'Mid Lane',
      points: [
        { x: mapData.lane.start.x, y: mapData.lane.start.y },
        { x: mapData.lane.end.x, y: mapData.lane.end.y },
      ],
      closed: false,
    },
  ];
}

export function encodeMapProps(
  obstacles: Array<Obstacle & { blocksPathfinding: boolean }>,
  world: { cellSize: number; tilesX: number; tilesY: number },
  existingLegend?: PropsLegendEntry[]
): { props: string[]; propsLegend: PropsLegendEntry[] } {
  const { cellSize, tilesX, tilesY } = world;
  const grid = Array.from({ length: tilesY }, () => Array.from({ length: tilesX }, () => '.'));
  const legend: PropsLegendEntry[] = (
    existingLegend && existingLegend.length > 0 ? existingLegend : DEFAULT_PROPS_LEGEND
  ).map((entry) => ({ ...entry }));
  for (const def of DEFAULT_PROPS_LEGEND) {
    if (!legend.some((e) => e.character === def.character)) {
      legend.push({ ...def });
    }
  }
  const usedChars = new Set<string>(['.', ' ']);
  for (const entry of legend) usedChars.add(entry.character);

  const allocChar = (preferred?: string): string => {
    if (preferred && !usedChars.has(preferred)) {
      usedChars.add(preferred);
      return preferred;
    }
    for (const ch of LEGEND_CHAR_POOL) {
      if (!usedChars.has(ch)) {
        usedChars.add(ch);
        return ch;
      }
    }
    return '?';
  };

  const activeChars = new Set<string>(DEFAULT_PROPS_LEGEND.map((d) => d.character));
  for (const obs of obstacles) {
    let entry = legend.find(
      (e) =>
        e.id === obs.kind &&
        e.radius === obs.radius &&
        e.blocksPathfinding === obs.blocksPathfinding
    );
    if (!entry) {
      const def = DEFAULT_PROPS_LEGEND.find((d) => d.id === obs.kind);
      const preferred =
        def && !obs.blocksPathfinding ? def.character.toLowerCase() : undefined;
      entry = {
        character: allocChar(preferred),
        id: obs.kind,
        radius: obs.radius,
        blocksPathfinding: obs.blocksPathfinding,
      };
      legend.push(entry);
    }
    const targetCol = Math.max(0, Math.min(tilesX - 1, Math.floor(obs.x / cellSize)));
    const targetRow = Math.max(0, Math.min(tilesY - 1, Math.floor(obs.y / cellSize)));
    const spot = findNearestEmptyGridCell(grid, targetCol, targetRow, tilesX, tilesY);
    if (spot) {
      grid[spot[1]][spot[0]] = entry.character;
      activeChars.add(entry.character);
    }
  }

  return {
    props: grid.map((row) => row.join('')),
    propsLegend: legend.filter((entry) => activeChars.has(entry.character)),
  };
}

export function encodeMapDebris(
  debrisList: FloorDebris[],
  world: { cellSize: number; tilesX: number; tilesY: number },
  existingLegend?: DebrisLegendEntry[]
): { debris: string[]; debrisLegend: DebrisLegendEntry[] } {
  const { cellSize, tilesX, tilesY } = world;
  const grid = Array.from({ length: tilesY }, () => Array.from({ length: tilesX }, () => '.'));
  const legend: DebrisLegendEntry[] = (
    existingLegend && existingLegend.length > 0 ? existingLegend : DEFAULT_DEBRIS_LEGEND
  ).map((entry) => ({ ...entry }));
  for (const def of DEFAULT_DEBRIS_LEGEND) {
    if (!legend.some((e) => e.character === def.character)) {
      legend.push({ ...def });
    }
  }
  const usedChars = new Set<string>(['.', ' ']);
  for (const entry of legend) usedChars.add(entry.character);

  const allocChar = (): string => {
    for (const ch of LEGEND_CHAR_POOL) {
      if (!usedChars.has(ch)) {
        usedChars.add(ch);
        return ch;
      }
    }
    return '?';
  };

  const activeChars = new Set<string>(DEFAULT_DEBRIS_LEGEND.map((d) => d.character));
  for (const item of debrisList) {
    let entry =
      legend.find((e) => e.id === item.kind && e.size === item.size) ??
      legend.find((e) => e.id === item.kind);
    if (!entry) {
      entry = {
        character: allocChar(),
        id: item.kind,
        size: item.size || 20,
      };
      legend.push(entry);
    }
    const targetCol = Math.max(0, Math.min(tilesX - 1, Math.floor(item.x / cellSize)));
    const targetRow = Math.max(0, Math.min(tilesY - 1, Math.floor(item.y / cellSize)));
    const spot = findNearestEmptyGridCell(grid, targetCol, targetRow, tilesX, tilesY);
    if (spot) {
      grid[spot[1]][spot[0]] = entry.character;
      activeChars.add(entry.character);
    }
  }

  return {
    debris: grid.map((row) => row.join('')),
    debrisLegend: legend.filter((entry) => activeChars.has(entry.character)),
  };
}

export function isCustomLayerCoordList(tiles: string[]): boolean {
  return tiles.length > 0 && tiles.every((entry) => /^-?\d+,-?\d+$/.test(entry));
}

export function decodeCustomLayerTiles(tiles: string[] | undefined | null): string[] {
  if (!Array.isArray(tiles) || tiles.length === 0) return [];
  if (isCustomLayerCoordList(tiles)) return [...tiles];
  const coords: string[] = [];
  for (let r = 0; r < tiles.length; r++) {
    const row = tiles[r];
    if (typeof row !== 'string') continue;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch !== '.' && ch !== ' ') {
        coords.push(`${c},${r}`);
      }
    }
  }
  return coords;
}

export function encodeCustomLayerTilesToAscii(
  tiles: string[] | undefined | null,
  tilesX: number,
  tilesY: number,
  char = '#'
): string[] {
  const safeCols = Math.max(1, Math.floor(tilesX));
  const safeRows = Math.max(1, Math.floor(tilesY));
  const grid = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => '.')
  );
  const coords = decodeCustomLayerTiles(tiles);
  for (const key of coords) {
    const [colStr, rowStr] = key.split(',');
    const c = Number(colStr);
    const r = Number(rowStr);
    if (Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < safeCols && r < safeRows) {
      grid[r][c] = char;
    }
  }
  return grid.map((row) => row.join(''));
}

const decodedCustomTileSetCache = new WeakMap<string[], Set<string>>();
export function getCustomLayerTileSet(tiles: string[]): Set<string> {
  let set = decodedCustomTileSetCache.get(tiles);
  if (!set) {
    set = new Set(decodeCustomLayerTiles(tiles));
    decodedCustomTileSetCache.set(tiles, set);
  }
  return set;
}

export function cloneMapData(source: MapData): MapData {
  const copy = JSON.parse(JSON.stringify(source)) as MapData;
  if (copy.buildings && 'centerPlaza' in copy.buildings) {
    delete (copy.buildings as unknown as Record<string, unknown>).centerPlaza;
  }
  return copy;
}

export function applyMapData(next: MapData): void {
  const nextSettings = getMapSettings(next);
  MAP_DATA.id = next.id;
  MAP_DATA.name = next.name;
  MAP_DATA.description = next.description;
  MAP_DATA.thumbSprite = next.thumbSprite;
  MAP_DATA.world = { ...next.world };
  MAP_DATA.goldMine = { ...next.goldMine };
  MAP_DATA.settings = next.settings ? { ...next.settings } : undefined;
  MAP_DATA.propDrawSizes = JSON.parse(JSON.stringify(next.propDrawSizes)) as Record<
    string,
    { width: number; height: number }
  >;

  CELL_SIZE = next.world.cellSize;
  WORLD_TILES_X = next.world.tilesX;
  WORLD_TILES_Y = next.world.tilesY;
  WORLD_WIDTH = WORLD_TILES_X * CELL_SIZE;
  WORLD_HEIGHT = WORLD_TILES_Y * CELL_SIZE;
  GRID_COLS = WORLD_TILES_X;
  GRID_ROWS = WORLD_TILES_Y;
  GAME_SPEED_MULTIPLIER = nextSettings.gameSpeedMultiplier;
  SHOP_INTERACT_RANGE = nextSettings.shopInteractRange;
  MAX_HERO_ITEMS = nextSettings.maxHeroItems;
  RECALL_DURATION = nextSettings.recallDuration;
  GOLD_MINE_CAPTURE_RADIUS = next.goldMine.captureRadius;
  GOLD_MINE_RING_RADIUS = next.goldMine.ringRadius;
  GOLD_MINE_CAPTURE_TIME = nextSettings.goldMineCaptureTime;
  GOLD_MINE_COOLDOWN = nextSettings.goldMineCooldown;
  GOLD_MINE_BONUS_GOLD = nextSettings.goldMineBonusGold;
  GOLD_MINE_BONUS_XP = nextSettings.goldMineBonusXp;

  MAP_DATA.customSprites = next.customSprites ? { ...next.customSprites } : undefined;
  setMapCustomSprites(MAP_DATA.customSprites);
  MAP_DATA.atlasLayout = next.atlasLayout
    ? (JSON.parse(JSON.stringify(next.atlasLayout)) as SpriteCollectionManifest)
    : undefined;
  MAP_DATA.colorPalette = next.colorPalette ? [...next.colorPalette] : undefined;
  MAP_DATA.terrain = [...next.terrain];
  MAP_DATA.fog = next.fog ? [...next.fog] : undefined;
  MAP_DATA.terrainLegend.splice(
    0,
    MAP_DATA.terrainLegend.length,
    ...next.terrainLegend.map((entry) => ({ ...entry, variants: [...entry.variants] }))
  );
  MAP_DATA.props = next.props ? [...next.props] : undefined;
  MAP_DATA.propsLegend = next.propsLegend
    ? next.propsLegend.map((entry) => ({ ...entry }))
    : undefined;
  MAP_DATA.debris = next.debris ? [...next.debris] : undefined;
  MAP_DATA.debrisLegend = next.debrisLegend
    ? next.debrisLegend.map((entry) => ({ ...entry }))
    : undefined;
  MAP_DATA.obstacles = next.obstacles ? next.obstacles.map((o) => ({ ...o })) : undefined;
  MAP_DATA.floorDebris = next.floorDebris ? next.floorDebris.map((d) => ({ ...d })) : undefined;
  MAP_DATA.buildings.landmarks = next.buildings.landmarks.map((building) => ({ ...building }));
  MAP_DATA.editorLayers = next.editorLayers
    ? (JSON.parse(JSON.stringify(next.editorLayers)) as MapEditorLayerSettings)
    : undefined;
  MAP_DATA.proceduralObjects = next.proceduralObjects?.map((item) => ({ ...item }));
  MAP_DATA.camps.splice(0, MAP_DATA.camps.length, ...next.camps.map((c) => ({ ...c })));
  Object.assign(BLUE_FOUNTAIN, next.buildings.fountains.blue);
  Object.assign(RED_FOUNTAIN, next.buildings.fountains.red);
  Object.assign(BLUE_FORGE_POS, next.buildings.forges.blue);
  Object.assign(RED_FORGE_POS, next.buildings.forges.red);
  Object.assign(BLUE_TOWER_POS, next.buildings.towers.blue);
  Object.assign(RED_TOWER_POS, next.buildings.towers.red);
  delete (MAP_DATA.buildings as unknown as Record<string, unknown>).centerPlaza;
  Object.assign(MAP_DATA.lane.start, next.lane.start);
  Object.assign(MAP_DATA.lane.end, next.lane.end);
  MAP_DATA.lane.halfWidth = next.lane.halfWidth;
  MAP_DATA.pathfinding = {
    ...next.pathfinding,
    cellSize: CELL_SIZE,
  };
  MAP_DATA.paths = next.paths ? getMapPaths(next) : undefined;
  MAP_DATA.unitOverrides = next.unitOverrides
    ? (JSON.parse(JSON.stringify(next.unitOverrides)) as Record<string, MapUnitOverride>)
    : undefined;
  MAP_DATA.customUnits = next.customUnits
    ? next.customUnits.map((unit) => ({ ...unit }))
    : undefined;
  MAP_DATA.removedPaletteUnitIds = next.removedPaletteUnitIds
    ? [...next.removedPaletteUnitIds]
    : undefined;
  MAP_DATA.actions = next.actions ? cloneMapActionRules(next.actions) : undefined;
}

export const HERO_CONFIGS: Record<HeroId, HeroConfig> = {
  heracles: {
    id: 'heracles',
    name: 'Heracles',
    role: 'Warrior · Frontline Bruiser',
    rangeType: 'Melee',
    attackRange: 76,
    baseHp: 910,
    baseMana: 300,
    manaPerLevel: 32,
    baseAd: 68,
    adPerLevel: 7.5,
    attackSpeed: 0.9,
    moveSpeed: 212,
    turnRate: 6.0,
    armor: 19,
    sightRange: 460,
    passiveName: 'Twelve Labors',
    passiveDescription: 'Every 3rd club strike deals +45% bonus damage and heals Heracles.',
    portrait: 'portrait_heracles',
    abilities: {
      Q: {
        key: 'Q',
        name: 'Hydra Cleave',
        cooldown: 8,
        manaCost: 50,
        range: 150,
        description: 'Sweeps the battle club in a wide arc, dealing heavy damage and knocking enemies back.',
        icon: 'icon_heracles_E',
      },
      W: {
        key: 'W',
        name: 'Nemean Slam',
        cooldown: 6.5,
        manaCost: 40,
        range: 160,
        description: 'Lunges forward and slams the ground, dealing AoE damage and slowing enemies by 35%.',
        icon: 'icon_heracles_Q',
      },
      E: {
        key: 'E',
        name: "Lion's Hide",
        cooldown: 10,
        manaCost: 45,
        range: 0,
        description: 'Grants a damage-absorbing golden shield and +30% movement speed for 3s.',
        icon: 'icon_heracles_W',
      },
      R: {
        key: 'R',
        name: 'Wrath of Olympus',
        cooldown: 21,
        manaCost: 80,
        range: 350,
        description: 'Leaps to target area, crashing down in a shockwave that stuns enemies for 1.1s.',
        icon: 'icon_heracles_R',
      },
    },
  },
  artemis: {
    id: 'artemis',
    name: 'Artemis',
    role: 'Hunter · Ranged Marksman',
    rangeType: 'Ranged',
    attackRange: 270,
    baseHp: 740,
    baseMana: 340,
    manaPerLevel: 40,
    baseAd: 60,
    adPerLevel: 7,
    attackSpeed: 1.08,
    moveSpeed: 222,
    turnRate: 8.0,
    armor: 12,
    sightRange: 520,
    passiveName: 'Hunt Momentum',
    passiveDescription: 'Hitting enemy heroes builds up to 5 stacks (+8% attack speed & +5% move speed each).',
    portrait: 'portrait_artemis',
    abilities: {
      Q: {
        key: 'Q',
        name: 'Piercing Moonshot',
        cooldown: 5.8,
        manaCost: 40,
        range: 600,
        description: 'Fires a lunar arrow in a line piercing minions and heroes for heavy damage.',
        icon: 'icon_artemis_Q',
      },
      W: {
        key: 'W',
        name: "Stag's Dash",
        cooldown: 8.5,
        manaCost: 45,
        range: 185,
        description: 'Dashes toward cursor while firing a swift silver bolt at the nearest enemy.',
        icon: 'icon_artemis_E',
      },
      E: {
        key: 'E',
        name: 'Snare of the Grove',
        cooldown: 10.5,
        manaCost: 45,
        range: 330,
        description: 'Places an enchanted snare trap that roots the first enemy who steps on it for 1.5s.',
        icon: 'icon_artemis_W',
      },
      R: {
        key: 'R',
        name: 'Rain of Silver',
        cooldown: 21,
        manaCost: 80,
        range: 450,
        description: 'Calls down 5 lunar arrow volleys in target area, dealing sustained AoE damage and slowing 40%.',
        icon: 'icon_artemis_R',
      },
    },
  },
  hades: {
    id: 'hades',
    name: 'Hades',
    role: 'Necromage · Burst Controller',
    rangeType: 'Ranged',
    attackRange: 240,
    baseHp: 800,
    baseMana: 400,
    manaPerLevel: 48,
    baseAd: 54,
    adPerLevel: 6,
    attackSpeed: 0.92,
    moveSpeed: 208,
    turnRate: 6.6,
    armor: 14,
    sightRange: 480,
    passiveName: 'Soul Harvest',
    passiveDescription: 'Enemies killed near Hades restore 25 HP and 8 MP. Minions slain heal for 8 HP.',
    portrait: 'portrait_hades',
    abilities: {
      Q: {
        key: 'Q',
        name: 'Soul Flay',
        cooldown: 6,
        manaCost: 45,
        range: 320,
        description: 'Fires a spectral bolt that deals magic damage and stuns the first enemy hit for 0.8s.',
        icon: 'icon_hades_Q',
      },
      W: {
        key: 'W',
        name: 'Wraith Step',
        cooldown: 9,
        manaCost: 40,
        range: 200,
        description: 'Sinks into the ground and emerges at target location, leaving behind a slowing miasma.',
        icon: 'icon_hades_E',
      },
      E: {
        key: 'E',
        name: 'Underworld Shades',
        cooldown: 11,
        manaCost: 50,
        range: 260,
        description: 'Summons 2 spectral underworld shades for 12s that march and strike nearby foes.',
        icon: 'icon_hades_W',
      },
      R: {
        key: 'R',
        name: 'Dawn of the Dead',
        cooldown: 24,
        manaCost: 90,
        range: 400,
        description: 'Opens the underworld in target area — enemies are pulled inward and take heavy magic damage.',
        icon: 'icon_hades_R',
      },
    },
  },
  dionysus: {
    id: 'dionysus',
    name: 'Dionysus',
    role: 'Offlaner · Poison Bruiser',
    rangeType: 'Mid-Ranged',
    attackRange: 200,
    baseHp: 860,
    baseMana: 320,
    manaPerLevel: 36,
    baseAd: 62,
    adPerLevel: 6.8,
    attackSpeed: 0.95,
    moveSpeed: 218,
    turnRate: 6.8,
    armor: 16,
    sightRange: 460,
    passiveName: 'Intoxication',
    passiveDescription: 'Attacks apply a stacking poison (3s). Each stack deals 4 true dmg/s and reduces enemy armor by 2.',
    portrait: 'portrait_dionysus',
    abilities: {
      Q: {
        key: 'Q',
        name: 'Grape Toss',
        cooldown: 5.5,
        manaCost: 40,
        range: 420,
        description: 'Hurls an exploding grape that splashes poison in an area, slowing enemies by 25% for 2s.',
        icon: 'icon_dionysus_Q',
      },
      W: {
        key: 'W',
        name: "Reveler's Charge",
        cooldown: 9,
        manaCost: 45,
        range: 220,
        description: 'Charges forward, knocking aside enemies and leaving a trail of poison for 2s.',
        icon: 'icon_dionysus_E',
      },
      E: {
        key: 'E',
        name: 'Wine of Madness',
        cooldown: 10,
        manaCost: 50,
        range: 0,
        description: 'Dionysus drinks deeply — his next 3 attacks apply double poison stacks and heal him for 15 HP each.',
        icon: 'icon_dionysus_W',
      },
      R: {
        key: 'R',
        name: 'Bacchanalia',
        cooldown: 22,
        manaCost: 85,
        range: 380,
        description: 'Convulses the ground in a large area, dealing poison damage over 3s and intoxicating all enemies.',
        icon: 'icon_dionysus_R',
      },
    },
  },
};

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'hermes_sandals',
    name: 'Sandals of Hermes',
    cost: 220,
    icon: 'icon_boots',
    summary: '+35 Speed · +10% Atk Spd',
    bonusSpeed: 35,
    bonusAs: 0.1,
  },
  {
    id: 'bronze_xiphos',
    name: 'Bronze Xiphos',
    cost: 300,
    icon: 'icon_sword',
    summary: '+24 Atk Dmg · +18% Atk Spd',
    bonusAd: 24,
    bonusAs: 0.18,
  },
  {
    id: 'aegis_plate',
    name: 'Aegis Breastplate',
    cost: 320,
    icon: 'icon_shield',
    summary: '+190 Max HP · +12 Armor',
    bonusHp: 190,
    bonusArmor: 12,
  },
  {
    id: 'apollos_lyre',
    name: "Apollo's Lyre",
    cost: 280,
    icon: 'icon_lyre',
    summary: '+20% Cooldown · +6 MP/s',
    bonusCdr: 0.2,
    bonusManaRegen: 6,
  },
  {
    id: 'poseidons_trident',
    name: "Poseidon's Trident",
    cost: 650,
    icon: 'icon_trident',
    summary: '+38 Atk Dmg · +25% Atk Spd · +20 Spd',
    bonusAd: 38,
    bonusAs: 0.25,
    bonusSpeed: 20,
  },
  {
    id: 'chronos_hourglass',
    name: 'Chronos Hourglass',
    cost: 720,
    icon: 'icon_hourglass',
    summary: '+25% CDR · +150 HP · +10 MP/s',
    bonusCdr: 0.25,
    bonusHp: 150,
    bonusManaRegen: 10,
  },
  {
    id: 'golden_fleece',
    name: 'Golden Fleece',
    cost: 820,
    icon: 'icon_fleece',
    summary: '+360 HP · +24 Armor · +6 HP/s',
    bonusHp: 360,
    bonusArmor: 24,
    bonusHpRegen: 6,
  },
  {
    id: 'zeus_thunderbolt',
    name: 'Zeus Thunderbolt',
    cost: 950,
    icon: 'icon_thunderbolt',
    summary: '+58 Atk Dmg · +30% Atk Spd · +15% CDR',
    bonusAd: 58,
    bonusAs: 0.3,
    bonusCdr: 0.15,
  },
];
