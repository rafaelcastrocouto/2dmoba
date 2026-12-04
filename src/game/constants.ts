import { HeroConfig, HeroId, ShopItem } from './types';

export const CELL_SIZE = 48;
export const GAME_SPEED_MULTIPLIER = 0.8;
export const GRID_COLS = 64;
export const GRID_ROWS = 64;
export const WORLD_TILES_X = 68;
export const WORLD_TILES_Y = 50;
export const WORLD_WIDTH = WORLD_TILES_X * CELL_SIZE;
export const WORLD_HEIGHT = WORLD_TILES_Y * CELL_SIZE;

export const LANE_START = { x: 250, y: 2150 };
export const LANE_END = { x: 3014, y: 250 };
export const LANE_HALF_WIDTH = 175;

export const BLUE_FOUNTAIN = { x: 265, y: 2135, radius: 125 };
export const RED_FOUNTAIN = { x: 2999, y: 265, radius: 125 };
export const BLUE_FORGE_POS = { x: 205, y: 1920, radius: 34 };
export const RED_FORGE_POS = { x: 3059, y: 480, radius: 34 };
export const SHOP_INTERACT_RANGE = 320;
export const MAX_HERO_ITEMS = 4;
export const BLUE_TOWER_POS = { x: 960, y: 1620 };
export const RED_TOWER_POS = { x: 2304, y: 780 };
export const CENTER_PLAZA = { x: 1632, y: 1200 };

export const GOLD_MINE_CAPTURE_RADIUS = 148;
export const GOLD_MINE_RING_RADIUS = 112;
export const GOLD_MINE_CAPTURE_TIME = 3.2;
export const GOLD_MINE_COOLDOWN = 35;
export const GOLD_MINE_BONUS_GOLD = 150;
export const GOLD_MINE_BONUS_XP = 80;

export interface JungleCampDef {
  id: string;
  kind: 'wolf' | 'snake' | 'lion';
  name: string;
  x: number;
  y: number;
  count: number;
}

export const JUNGLE_CAMPS: JungleCampDef[] = [
  { id: 'camp_nw_wolves', kind: 'wolf', name: 'Forest Wolf', x: 990, y: 980, count: 2 },
  { id: 'camp_nw_snakes', kind: 'snake', name: 'Grove Viper', x: 1580, y: 690, count: 2 },
  { id: 'camp_nw_lion', kind: 'lion', name: 'Nemean Lion', x: 1320, y: 580, count: 1 },
  { id: 'camp_se_wolves', kind: 'wolf', name: 'Forest Wolf', x: 2260, y: 1410, count: 2 },
  { id: 'camp_se_snakes', kind: 'snake', name: 'Grove Viper', x: 1690, y: 1730, count: 2 },
  { id: 'camp_se_lion', kind: 'lion', name: 'Nemean Lion', x: 1960, y: 1790, count: 1 },
];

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
