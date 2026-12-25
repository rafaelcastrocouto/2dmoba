import emptySpriteCollectionUrl from '../../../games/empty/empty-sprite-collection.png';
import lifeSpriteCollectionUrl from '../../../games/life-sim/life-sprite-collection.png';
import mobaSpriteCollectionUrl from '../../../games/moba/moba-sprite-collection.png';
import rtsSpriteCollectionUrl from '../../../games/rts/rts-sprite-collection.png';
import tdSpriteCollectionUrl from '../../../games/td/td-sprite-collection.png';
import tetroSpriteCollectionUrl from '../../../games/tetro/tetro-sprite-collection.png';
import rawChessGameData from '../../../games/chess/chess.json';
import rawEmptyGameData from '../../../games/empty/empty.json';
import rawLifeSimGameData from '../../../games/life-sim/life-sim.json';
import rawMobaGameData from '../../../games/moba/moba.json';
import rawRtsGameData from '../../../games/rts/rts.json';
import rawTdGameData from '../../../games/td/td.json';
import rawTetroGameData from '../../../games/tetro/tetro.json';
import type { SpriteCollectionManifest } from '../atlas';
import {
  actionRulesRequireRegionCheck,
  actionRulesRequireRegionTriggerCheck,
  cloneMapActionRules,
} from '../mapActions';
import { cloneMapScripts } from '../mapScriptsZip';
import { sfx } from '../sound';
import { setMapAtlasSheet, setMapCustomSprites } from '../sprites';
import { cloneUiFlowGraph } from '../uiFlow';
import { getMapPaths } from './gridEncoding';
import { syncPlayerConfigsFromMapData } from './playerConfigs';
import { syncShopItemsFromMapData } from './shopItems';
import type { MapData, MapEditorLayerSettings, MapGameSettings, MapUnitOverride } from './types';

export const DEFAULT_MAP_SETTINGS: MapGameSettings = {
  gameSpeedMultiplier: 1.0,
  initialMatchTime: 0,
  initialWaveTimer: 0,
  initialHeroGold: 0,
  passiveGoldAmount: 0,
  passiveGoldInterval: 1,
  recallDuration: 3.0,
  goldMineCaptureTime: 3.0,
  goldMineCooldown: 30,
  goldMineBonusGold: 0,
  goldMineBonusXp: 0,
  cameraMode: 'follow',
  mirrorAxis: 'diagonal_point',
  allowMouseMove: true,
  allowWasdMove: true,
  physicsEnabled: true,
  gravityEnabled: false,
  gravityStrength: 980,
  jumpImpulse: 420,
  fogOfWar: false,
  fogAutotileSetId: 'fog_auto',
  editGame: false,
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
    passiveGoldAmount:
      typeof raw.passiveGoldAmount === 'number' && Number.isFinite(raw.passiveGoldAmount)
        ? Math.max(0, raw.passiveGoldAmount)
        : DEFAULT_MAP_SETTINGS.passiveGoldAmount,
    passiveGoldInterval:
      typeof raw.passiveGoldInterval === 'number' && Number.isFinite(raw.passiveGoldInterval)
        ? Math.max(0.1, raw.passiveGoldInterval)
        : DEFAULT_MAP_SETTINGS.passiveGoldInterval,
    recallDuration:
      typeof raw.recallDuration === 'number' && Number.isFinite(raw.recallDuration)
        ? Math.max(0.2, raw.recallDuration)
        : DEFAULT_MAP_SETTINGS.recallDuration,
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
    cameraMode:
      raw.cameraMode === 'moba' || raw.cameraMode === 'follow' || raw.cameraMode === 'side_scroller'
        ? raw.cameraMode
        : DEFAULT_MAP_SETTINGS.cameraMode,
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
    physicsEnabled:
      typeof raw.physicsEnabled === 'boolean'
        ? raw.physicsEnabled
        : DEFAULT_MAP_SETTINGS.physicsEnabled,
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
    editGame: typeof raw.editGame === 'boolean' ? raw.editGame : DEFAULT_MAP_SETTINGS.editGame,
  };
}

const standaloneOverrideMaps =
  typeof window !== 'undefined'
    ? (
        window as unknown as {
          __2DMOBA_STANDALONE_MAPS__?: { defaultMap?: MapData; emptyMap?: MapData };
        }
      ).__2DMOBA_STANDALONE_MAPS__
    : undefined;

function hydrateBuiltInAtlas(source: MapData, fallbackUrl: string): MapData {
  const copy = JSON.parse(JSON.stringify(source)) as MapData;
  if (!copy.atlasImageDataUrl && fallbackUrl.startsWith('data:image/png;base64,')) {
    copy.atlasImageDataUrl = fallbackUrl;
  }
  return copy;
}

const initialMobaGameSource = standaloneOverrideMaps?.defaultMap ?? (rawMobaGameData as unknown as MapData);
const initialEmptyGameSource = standaloneOverrideMaps?.emptyMap ?? (rawEmptyGameData as unknown as MapData);

export const DEFAULT_MAP_DATA: MapData = hydrateBuiltInAtlas(
  initialMobaGameSource,
  mobaSpriteCollectionUrl
);
export const RTS_MAP_DATA: MapData = hydrateBuiltInAtlas(
  rawRtsGameData as unknown as MapData,
  rtsSpriteCollectionUrl
);
export const TD_MAP_DATA: MapData = hydrateBuiltInAtlas(
  rawTdGameData as unknown as MapData,
  tdSpriteCollectionUrl
);
export const CHESS_MAP_DATA: MapData = JSON.parse(
  JSON.stringify(rawChessGameData)
) as MapData;
export const TETRO_MAP_DATA: MapData = hydrateBuiltInAtlas(
  rawTetroGameData as unknown as MapData,
  tetroSpriteCollectionUrl
);
export const LIFE_SIM_MAP_DATA: MapData = hydrateBuiltInAtlas(
  rawLifeSimGameData as unknown as MapData,
  lifeSpriteCollectionUrl
);
export const EMPTY_MAP_DATA: MapData = hydrateBuiltInAtlas(
  initialEmptyGameSource,
  emptySpriteCollectionUrl
);

export const DEFAULT_EDITOR_GAME: MapData = EMPTY_MAP_DATA;

export const BUILT_IN_MAPS: MapData[] = [
  EMPTY_MAP_DATA,
  DEFAULT_MAP_DATA,
  RTS_MAP_DATA,
  TD_MAP_DATA,
  CHESS_MAP_DATA,
  TETRO_MAP_DATA,
  LIFE_SIM_MAP_DATA,
];

export const BUILT_IN_MAP_FILES: Record<string, MapData> = {
  'games/chess/chess.json': CHESS_MAP_DATA,
  'games/empty/empty.json': EMPTY_MAP_DATA,
  'games/life-sim/life-sim.json': LIFE_SIM_MAP_DATA,
  'games/moba/moba.json': DEFAULT_MAP_DATA,
  'games/rts/rts.json': RTS_MAP_DATA,
  'games/td/td.json': TD_MAP_DATA,
  'games/tetro/tetro.json': TETRO_MAP_DATA,
};

export const MAP_DATA = hydrateBuiltInAtlas(
  initialMobaGameSource,
  mobaSpriteCollectionUrl
);

// Canonical game-centric aliases
export const BUILT_IN_GAMES = BUILT_IN_MAPS;
export const BUILT_IN_GAME_FILES = BUILT_IN_MAP_FILES;
export const GAME_DATA = MAP_DATA;

export let HAS_CLOSED_REGIONS = false;
export let CLOSED_REGIONS_CHECK = false;
export let CLOSED_REGIONS_TRIGGER_CHECK = false;

export function computeClosedRegionFlags(
  mapData: Pick<MapData, 'paths' | 'actions'>
): {
  closedRegions: boolean;
  closedRegionsCheck: boolean;
  closedRegionsTriggerCheck: boolean;
} {
  const closedRegions = Array.isArray(mapData.paths)
    ? mapData.paths.some((p) => Boolean(p?.closed) && Array.isArray(p.points) && p.points.length >= 3)
    : false;
  const closedRegionsTriggerCheck = actionRulesRequireRegionTriggerCheck(mapData.actions);
  const closedRegionsCheck =
    closedRegionsTriggerCheck || actionRulesRequireRegionCheck(mapData.actions);
  return { closedRegions, closedRegionsCheck, closedRegionsTriggerCheck };
}

export function syncClosedRegionFlags(mapData: MapData = MAP_DATA): {
  closedRegions: boolean;
  closedRegionsCheck: boolean;
  closedRegionsTriggerCheck: boolean;
} {
  const flags = computeClosedRegionFlags(mapData);
  mapData.closedRegions = flags.closedRegions;
  mapData.closedRegionsCheck = flags.closedRegionsCheck;
  if (mapData === MAP_DATA) {
    HAS_CLOSED_REGIONS = flags.closedRegions;
    CLOSED_REGIONS_CHECK = flags.closedRegionsCheck;
    CLOSED_REGIONS_TRIGGER_CHECK = flags.closedRegionsTriggerCheck;
  }
  return flags;
}

for (const builtInMap of BUILT_IN_MAPS) {
  syncClosedRegionFlags(builtInMap);
}
syncClosedRegionFlags(MAP_DATA);

sfx.registerMapSamples(MAP_DATA.audioSamples);
sfx.setSoundtrack(MAP_DATA.soundtrack);
syncPlayerConfigsFromMapData(MAP_DATA);
syncShopItemsFromMapData(MAP_DATA);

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
export let SHOP_INTERACT_RANGE = 320;
export let MAX_HERO_ITEMS = 4;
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
  MAP_DATA.propDrawSizes = next.propDrawSizes
    ? (JSON.parse(JSON.stringify(next.propDrawSizes)) as Record<
        string,
        { width: number; height: number }
      >)
    : {};

  CELL_SIZE = next.world.cellSize;
  WORLD_TILES_X = next.world.tilesX;
  WORLD_TILES_Y = next.world.tilesY;
  WORLD_WIDTH = WORLD_TILES_X * CELL_SIZE;
  WORLD_HEIGHT = WORLD_TILES_Y * CELL_SIZE;
  GRID_COLS = WORLD_TILES_X;
  GRID_ROWS = WORLD_TILES_Y;
  GAME_SPEED_MULTIPLIER = nextSettings.gameSpeedMultiplier;
  SHOP_INTERACT_RANGE =
    next.buildings?.forges?.blue?.shopInteractRange ??
    next.buildings?.fountains?.blue?.shopInteractRange ??
    320;
  const playerCfgSource = next.playerConfigs ?? next.heroConfigs ?? {};
  const playerCfgList = Object.values(playerCfgSource);
  const firstMaxItems = playerCfgList.find(
    (h) => typeof h?.maxItems === 'number' && Number.isFinite(h.maxItems)
  )?.maxItems;
  MAX_HERO_ITEMS =
    typeof firstMaxItems === 'number' ? Math.max(0, Math.min(6, Math.round(firstMaxItems))) : 4;
  RECALL_DURATION = nextSettings.recallDuration;
  GOLD_MINE_CAPTURE_RADIUS = next.goldMine.captureRadius;
  GOLD_MINE_RING_RADIUS = next.goldMine.ringRadius;
  GOLD_MINE_CAPTURE_TIME = nextSettings.goldMineCaptureTime;
  GOLD_MINE_COOLDOWN = nextSettings.goldMineCooldown;
  GOLD_MINE_BONUS_GOLD = nextSettings.goldMineBonusGold;
  GOLD_MINE_BONUS_XP = nextSettings.goldMineBonusXp;

  MAP_DATA.atlasLayout = next.atlasLayout
    ? (JSON.parse(JSON.stringify(next.atlasLayout)) as SpriteCollectionManifest)
    : undefined;
  MAP_DATA.atlasImageDataUrl =
    typeof next.atlasImageDataUrl === 'string' &&
    next.atlasImageDataUrl.startsWith('data:image/png;base64,')
      ? next.atlasImageDataUrl
      : undefined;
  setMapAtlasSheet(MAP_DATA.atlasImageDataUrl, MAP_DATA.atlasLayout);
  MAP_DATA.customSprites = next.customSprites ? { ...next.customSprites } : undefined;
  setMapCustomSprites(MAP_DATA.customSprites);
  MAP_DATA.colorPalette = next.colorPalette ? [...next.colorPalette] : undefined;
  MAP_DATA.terrain = [...next.terrain];
  MAP_DATA.fog = next.fog ? [...next.fog] : undefined;
  MAP_DATA.terrainLegend.splice(
    0,
    MAP_DATA.terrainLegend.length,
    ...next.terrainLegend.map((entry) => ({
      ...entry,
      variants: Array.isArray(entry.variants) ? [...entry.variants] : [],
    }))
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
  MAP_DATA.buildings.landmarks = Array.isArray(next.buildings.landmarks)
    ? next.buildings.landmarks.map((building) => ({ ...building }))
    : [];
  MAP_DATA.editorLayers = next.editorLayers
    ? (JSON.parse(JSON.stringify(next.editorLayers)) as MapEditorLayerSettings)
    : undefined;
  MAP_DATA.proceduralObjects = next.proceduralObjects?.map((item) => ({ ...item }));
  MAP_DATA.camps.splice(
    0,
    MAP_DATA.camps.length,
    ...(Array.isArray(next.camps) ? next.camps.map((c) => ({ ...c })) : [])
  );
  const syncBuildingPoint = <T extends { deleted?: boolean }>(target: T, source: T) => {
    Object.assign(target, source);
    if (source.deleted) target.deleted = true;
    else delete target.deleted;
  };
  syncBuildingPoint(BLUE_FOUNTAIN, next.buildings.fountains.blue);
  syncBuildingPoint(RED_FOUNTAIN, next.buildings.fountains.red);
  syncBuildingPoint(BLUE_FORGE_POS, next.buildings.forges.blue);
  syncBuildingPoint(RED_FORGE_POS, next.buildings.forges.red);
  syncBuildingPoint(BLUE_TOWER_POS, next.buildings.towers.blue);
  syncBuildingPoint(RED_TOWER_POS, next.buildings.towers.red);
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
  MAP_DATA.audioSamples = next.audioSamples
    ? (JSON.parse(JSON.stringify(next.audioSamples)) as MapData['audioSamples'])
    : undefined;
  sfx.registerMapSamples(MAP_DATA.audioSamples);
  MAP_DATA.soundtrack = next.soundtrack
    ? (JSON.parse(JSON.stringify(next.soundtrack)) as MapData['soundtrack'])
    : undefined;
  sfx.setSoundtrack(MAP_DATA.soundtrack);
  MAP_DATA.frameAnimations = next.frameAnimations
    ? (JSON.parse(JSON.stringify(next.frameAnimations)) as MapData['frameAnimations'])
    : undefined;
  MAP_DATA.scriptsZip =
    typeof next.scriptsZip === 'string' && next.scriptsZip.length > 0
      ? next.scriptsZip
      : undefined;
  MAP_DATA.scripts = next.scripts ? cloneMapScripts(next.scripts) : undefined;
  MAP_DATA.uiFlow = next.uiFlow ? cloneUiFlowGraph(next.uiFlow) : undefined;
  MAP_DATA.controlBindings = next.controlBindings
    ? (JSON.parse(JSON.stringify(next.controlBindings)) as MapData['controlBindings'])
    : undefined;
  MAP_DATA.data = next.data
    ? (JSON.parse(JSON.stringify(next.data)) as MapData['data'])
    : undefined;
  const resolvedPlayers = next.playerConfigs ?? next.heroConfigs;
  MAP_DATA.playerConfigs = resolvedPlayers
    ? (JSON.parse(JSON.stringify(resolvedPlayers)) as MapData['playerConfigs'])
    : undefined;
  delete MAP_DATA.heroConfigs;
  MAP_DATA.shopItems = next.shopItems
    ? (JSON.parse(JSON.stringify(next.shopItems)) as MapData['shopItems'])
    : undefined;
  const mergedCreeps = next.unitsTemplate?.creeps ?? next.creepTemplates;
  const mergedMinions = next.unitsTemplate?.minions ?? next.minionTemplates;
  MAP_DATA.unitsTemplate =
    mergedCreeps || mergedMinions
      ? (JSON.parse(
          JSON.stringify({
            ...(mergedCreeps ? { creeps: mergedCreeps } : {}),
            ...(mergedMinions ? { minions: mergedMinions } : {}),
          })
        ) as MapData['unitsTemplate'])
      : undefined;
  delete MAP_DATA.creepTemplates;
  delete MAP_DATA.minionTemplates;
  syncClosedRegionFlags(MAP_DATA);
  syncPlayerConfigsFromMapData(MAP_DATA);
  syncShopItemsFromMapData(MAP_DATA);
}

export const cloneGameData = cloneMapData;
export const applyGameData = applyMapData;
