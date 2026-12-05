import { HeroConfig, HeroId, ShopItem } from './types';
import rawMapData from './map.json';
import { setMapCustomSprites } from './sprites';

import type { FloorDebris, Obstacle, Point } from './types';

export interface JungleCampDef {
  id: string;
  kind: 'wolf' | 'snake' | 'lion';
  name: string;
  x: number;
  y: number;
  count: number;
}

export type MapPattern = 'random' | 'chess';

export interface MapTerrainTileLayerSettings {
  procedural: boolean;
  sprites: string[];
  pattern: MapPattern;
}

export interface MapEditorLayerSettings {
  tiles: {
    procedural: boolean;
    sprites: string[];
    pattern: MapPattern;
    grass: MapTerrainTileLayerSettings;
    lane: MapTerrainTileLayerSettings;
  };
  path: {
    width: number;
    procedural: boolean;
    sprites: string[];
    pattern: MapPattern;
  };
  objects: {
    procedural: boolean;
    spreadCount: number;
    unitTypes: string[];
    pattern: MapPattern;
  };
}

export interface MapBuildings {
  fountains: {
    blue: Point & { radius: number; pathfindingRadius: number; healingMultiplier: number };
    red: Point & { radius: number; pathfindingRadius: number; healingMultiplier: number };
  };
  forges: { blue: Point & { radius: number }; red: Point & { radius: number } };
  towers: { blue: Point & { radius: number }; red: Point & { radius: number } };
  centerPlaza: Point;
  landmarks: (Obstacle & { blocksPathfinding: boolean })[];
}

export interface ProceduralMapObject {
  id: string;
  itemId: string;
  x: number;
  y: number;
}

export interface MapData {
  version: number;
  id: string;
  name: string;
  description: string;
  world: { cellSize: number; tilesX: number; tilesY: number };
  pathfinding: { cellSize: number; laneBoundaryDistance: number; heroClearance: number };
  goldMine: { captureRadius: number; ringRadius: number };
  terrain: string[];
  lane: { start: Point; end: Point; halfWidth: number };
  buildings: MapBuildings;
  structures?: Omit<MapBuildings, 'landmarks'> & { landmarks?: MapBuildings['landmarks'] };
  camps: JungleCampDef[];
  terrainLegend: {
    character: string;
    id: string;
    pattern: 'random' | 'chess';
    variants: string[];
  }[];
  obstacles: (Obstacle & { blocksPathfinding: boolean })[];
  floorDebris: FloorDebris[];
  propDrawSizes: Record<string, { width: number; height: number }>;
  editorLayers?: MapEditorLayerSettings;
  proceduralObjects?: ProceduralMapObject[];
  customSprites?: Record<string, string>;
}

export const DEFAULT_MAP_DATA: MapData = JSON.parse(JSON.stringify(rawMapData)) as MapData;
export const MAP_DATA = rawMapData as MapData;

export const CELL_SIZE = MAP_DATA.world.cellSize;
export const GAME_SPEED_MULTIPLIER = 0.8;
export const WORLD_TILES_X = MAP_DATA.world.tilesX;
export const WORLD_TILES_Y = MAP_DATA.world.tilesY;
export const WORLD_WIDTH = WORLD_TILES_X * CELL_SIZE;
export const WORLD_HEIGHT = WORLD_TILES_Y * CELL_SIZE;
export const JPF_CELL_SIZE = MAP_DATA.pathfinding.cellSize;
export const GRID_COLS = Math.round(WORLD_WIDTH / JPF_CELL_SIZE);
export const GRID_ROWS = Math.round(WORLD_HEIGHT / JPF_CELL_SIZE);

export const LANE_START = MAP_DATA.lane.start;
export const LANE_END = MAP_DATA.lane.end;
export const LANE_HALF_WIDTH = MAP_DATA.lane.halfWidth;

export const BLUE_FOUNTAIN = MAP_DATA.buildings.fountains.blue;
export const RED_FOUNTAIN = MAP_DATA.buildings.fountains.red;
export const BLUE_FORGE_POS = MAP_DATA.buildings.forges.blue;
export const RED_FORGE_POS = MAP_DATA.buildings.forges.red;
export const SHOP_INTERACT_RANGE = 320;
export const MAX_HERO_ITEMS = 4;
export const BLUE_TOWER_POS = MAP_DATA.buildings.towers.blue;
export const RED_TOWER_POS = MAP_DATA.buildings.towers.red;
export const CENTER_PLAZA = MAP_DATA.buildings.centerPlaza;

export const GOLD_MINE_CAPTURE_RADIUS = MAP_DATA.goldMine.captureRadius;
export const GOLD_MINE_RING_RADIUS = MAP_DATA.goldMine.ringRadius;
export const GOLD_MINE_CAPTURE_TIME = 3.2;
export const GOLD_MINE_COOLDOWN = 35;
export const GOLD_MINE_BONUS_GOLD = 150;
export const GOLD_MINE_BONUS_XP = 80;

export const JUNGLE_CAMPS = MAP_DATA.camps;

export function cloneMapData(source: MapData): MapData {
  return JSON.parse(JSON.stringify(source)) as MapData;
}

export function applyMapData(next: MapData): void {
  MAP_DATA.id = next.id;
  MAP_DATA.name = next.name;
  MAP_DATA.description = next.description;
  MAP_DATA.customSprites = next.customSprites ? { ...next.customSprites } : undefined;
  setMapCustomSprites(MAP_DATA.customSprites);
  MAP_DATA.terrain = [...next.terrain];
  MAP_DATA.terrainLegend.splice(
    0,
    MAP_DATA.terrainLegend.length,
    ...next.terrainLegend.map((entry) => ({ ...entry, variants: [...entry.variants] }))
  );
  MAP_DATA.obstacles = next.obstacles.map((o) => ({ ...o }));
  MAP_DATA.buildings.landmarks = next.buildings.landmarks.map((building) => ({ ...building }));
  MAP_DATA.floorDebris = next.floorDebris.map((d) => ({ ...d }));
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
  Object.assign(CENTER_PLAZA, next.buildings.centerPlaza);
  Object.assign(MAP_DATA.lane.start, next.lane.start);
  Object.assign(MAP_DATA.lane.end, next.lane.end);
  MAP_DATA.lane.halfWidth = next.lane.halfWidth;
}

export function resetMapData(): void {
  applyMapData(DEFAULT_MAP_DATA);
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
