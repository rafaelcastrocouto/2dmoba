import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

interface Pt {
  x: number;
  y: number;
}

const CELL_SIZE = 40;
const TILES_X = 40;
const TILES_Y = 24;
const WORLD_W = TILES_X * CELL_SIZE; // 1600
const WORLD_H = TILES_Y * CELL_SIZE; // 960
const OX = 160;
const OY = 120;

const shiftPt = (p: Pt): Pt => ({ x: p.x + OX, y: p.y + OY });

const KINGDOM_GATE: Pt = shiftPt({ x: 1188, y: 360 });

const LANES: Record<'center' | 'north' | 'south', Pt[]> = {
  center: [
    { x: 64, y: 360 },
    { x: 256, y: 360 },
    { x: 320, y: 290 },
    { x: 492, y: 290 },
    { x: 556, y: 410 },
    { x: 758, y: 410 },
    { x: 822, y: 330 },
    { x: 980, y: 330 },
    { x: 1032, y: 360 },
    { x: 1188, y: 360 },
  ].map(shiftPt),
  north: [
    { x: 88, y: 176 },
    { x: 290, y: 176 },
    { x: 422, y: 176 },
    { x: 500, y: 224 },
    { x: 650, y: 224 },
    { x: 730, y: 184 },
    { x: 912, y: 184 },
    { x: 992, y: 304 },
    { x: 1032, y: 360 },
    { x: 1188, y: 360 },
  ].map(shiftPt),
  south: [
    { x: 88, y: 516 },
    { x: 304, y: 516 },
    { x: 422, y: 516 },
    { x: 504, y: 492 },
    { x: 682, y: 492 },
    { x: 782, y: 512 },
    { x: 940, y: 472 },
    { x: 1004, y: 396 },
    { x: 1032, y: 360 },
    { x: 1188, y: 360 },
  ].map(shiftPt),
};

const PADS: Array<{ id: string; x: number; y: number; laneHint: string }> = [
  { id: 'p01', x: 186 + OX, y: 280 + OY, laneHint: 'west-north' },
  { id: 'p02', x: 186 + OX, y: 438 + OY, laneHint: 'west-south' },
  { id: 'p03', x: 336 + OX, y: 230 + OY, laneHint: 'north-bend' },
  { id: 'p04', x: 416 + OX, y: 356 + OY, laneHint: 'mid-west' },
  { id: 'p05', x: 412 + OX, y: 444 + OY, laneHint: 'south-west' },
  { id: 'p06', x: 572 + OX, y: 158 + OY, laneHint: 'north-ridge' },
  { id: 'p07', x: 586 + OX, y: 292 + OY, laneHint: 'center-cross' },
  { id: 'p08', x: 598 + OX, y: 562 + OY, laneHint: 'south-valley' },
  { id: 'p09', x: 676 + OX, y: 332 + OY, laneHint: 'center-heart' },
  { id: 'p10', x: 774 + OX, y: 258 + OY, laneHint: 'north-mid' },
  { id: 'p11', x: 848 + OX, y: 418 + OY, laneHint: 'center-south' },
  { id: 'p12', x: 828 + OX, y: 120 + OY, laneHint: 'north-high' },
  { id: 'p13', x: 904 + OX, y: 262 + OY, laneHint: 'north-east' },
  { id: 'p14', x: 896 + OX, y: 556 + OY, laneHint: 'south-flank' },
  { id: 'p15', x: 1068 + OX, y: 280 + OY, laneHint: 'gate-north' },
  { id: 'p16', x: 1068 + OX, y: 440 + OY, laneHint: 'gate-south' },
];

function pointToSegDist(px: number, py: number, a: Pt, b: Pt): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  if (len2 < 0.0001) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / len2));
  return Math.hypot(px - (a.x + vx * t), py - (a.y + vy * t));
}

function minDistToAnyLane(px: number, py: number): number {
  let best = Infinity;
  for (const pts of Object.values(LANES)) {
    for (let i = 0; i < pts.length - 1; i++) {
      const d = pointToSegDist(px, py, pts[i], pts[i + 1]);
      if (d < best) best = d;
    }
  }
  return best;
}

function buildTerrainAndProps() {
  const terrainRows: string[] = [];
  const propsRows: string[] = [];
  const debrisRows: string[] = [];

  // Seeded RNG for deterministic picturesque valley
  let seed = 20261219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < TILES_Y; row++) {
    let tRow = '';
    let pRow = '';
    let dRow = '';
    for (let col = 0; col < TILES_X; col++) {
      const wx = (col + 0.5) * CELL_SIZE;
      const wy = (row + 0.5) * CELL_SIZE;
      const laneDist = minDistToAnyLane(wx, wy);

      // Carve stone road tiles along lanes and courtyard around Kingdom Gate
      const gateDist = Math.hypot(wx - KINGDOM_GATE.x, wy - KINGDOM_GATE.y);
      const isRoad = laneDist <= 28 || gateDist <= 58;
      tRow += isRoad ? 's' : 'g';

      // Clear buffer around pads, portals, gate, and road
      let padDist = Infinity;
      for (const pad of PADS) {
        const d = Math.hypot(wx - pad.x, wy - pad.y);
        if (d < padDist) padDist = d;
      }
      const nearEdge = row === 0 || row === TILES_Y - 1 || col === 0 || col === TILES_X - 1;
      const nearSpawn =
        Math.hypot(wx - LANES.center[0].x, wy - LANES.center[0].y) < 58 ||
        Math.hypot(wx - LANES.north[0].x, wy - LANES.north[0].y) < 58 ||
        Math.hypot(wx - LANES.south[0].x, wy - LANES.south[0].y) < 58;

      if (!isRoad && laneDist > 48 && padDist > 52 && gateDist > 92 && !nearSpawn) {
        const r = rand();
        if (nearEdge && r < 0.72) {
          pRow += r < 0.42 ? 'P' : r < 0.62 ? 'T' : 'B';
        } else if (!nearEdge && r < 0.14) {
          pRow += r < 0.05 ? 'P' : r < 0.09 ? 'T' : r < 0.12 ? 'U' : r < 0.135 ? 'B' : 'R';
        } else {
          pRow += '.';
        }
      } else {
        pRow += '.';
      }

      if (isRoad && rand() < 0.22) {
        dRow += 's';
      } else if (!isRoad && padDist > 36 && rand() < 0.18) {
        dRow += rand() < 0.5 ? 'f' : 'l';
      } else {
        dRow += '.';
      }
    }
    terrainRows.push(tRow);
    propsRows.push(pRow);
    debrisRows.push(dRow);
  }

  return { terrainRows, propsRows, debrisRows };
}

function buildScripts(): Record<string, string> {
  const dataJs = `// ============================================================
// Sunlit Kingdom Pass - 01 TD Data & Balance Specs
// ============================================================
(function () {
  var root = typeof globalThis !== 'undefined' ? globalThis : window;
  var NS = (root.__tdKingdom = root.__tdKingdom || {});

  NS.WORLD_W = ${WORLD_W};
  NS.WORLD_H = ${WORLD_H};
  NS.GATE = ${JSON.stringify(KINGDOM_GATE)};
  NS.LANES = ${JSON.stringify(LANES)};
  NS.PADS = ${JSON.stringify(PADS)};
  NS.MAX_LIVES = 20;
  NS.PAD_RADIUS = 30;

  NS.PORTALS = {
    center: { x: ${LANES.center[0].x}, y: ${LANES.center[0].y}, label: 'Center Pass' },
    north: { x: ${LANES.north[0].x}, y: ${LANES.north[0].y}, label: 'North Pass' },
    south: { x: ${LANES.south[0].x}, y: ${LANES.south[0].y}, label: 'South Pass' },
  };

  NS.DIFF_HP_MULT = {
    acolyte: 0.8,
    champion: 1.0,
    titan: 1.35,
  };

  NS.DIFF_GOLD_BONUS = {
    acolyte: 40,
    champion: 0,
    titan: 0,
  };

  NS.CREEPS = {
    goblin: {
      id: 'goblin',
      name: 'Goblin Scout',
      hp: 60,
      speed: 86,
      armor: 0,
      bounty: 7,
      lives: 1,
      radius: 13,
      dmg: 8,
      sprite: 'td_creep_goblin',
    },
    bandit: {
      id: 'bandit',
      name: 'Bandit Footman',
      hp: 125,
      speed: 68,
      armor: 2,
      bounty: 11,
      lives: 1,
      radius: 15,
      dmg: 14,
      sprite: 'td_creep_bandit',
    },
    orc: {
      id: 'orc',
      name: 'Orc Brute',
      hp: 280,
      speed: 50,
      armor: 4,
      bounty: 18,
      lives: 2,
      radius: 18,
      dmg: 26,
      sprite: 'td_creep_orc',
    },
    knight: {
      id: 'knight',
      name: 'Ironclad Knight',
      hp: 520,
      speed: 44,
      armor: 12,
      bounty: 28,
      lives: 3,
      radius: 19,
      dmg: 38,
      sprite: 'td_creep_knight',
    },
    golem: {
      id: 'golem',
      name: 'Siege Golem',
      hp: 1450,
      speed: 32,
      armor: 14,
      bounty: 90,
      lives: 5,
      radius: 26,
      dmg: 70,
      sprite: 'td_creep_golem',
      isBoss: true,
    },
  };

  NS.TOWERS = {
    arrow: {
      family: 'arrow',
      shortLabel: 'Arrow',
      icon: 'td_ico_arrow',
      hotkey: '1',
      tiers: {
        '1': { name: 'Arrow Outpost', cost: 70, dmg: 16, range: 165, cd: 0.72, sprite: 'td_arrow_1', desc: 'Fast single-target arrows.' },
        '2': { name: 'Marksman Tower', cost: 110, dmg: 28, range: 185, cd: 0.64, sprite: 'td_arrow_2', desc: 'Longer reach & sharper bolts.' },
        '3': { name: 'Sharpshooter Spire', cost: 160, dmg: 44, range: 205, cd: 0.54, sprite: 'td_arrow_3', desc: 'Rapid volley defense.' },
        '4a': { name: 'Multi-Shot Volley', cost: 230, dmg: 34, range: 215, cd: 0.52, multishot: 3, sprite: 'td_arrow_4a', icon: 'td_ico_multishot', desc: 'Fires 3 arrows at nearby foes.' },
        '4b': { name: 'Sniper Spire', cost: 240, dmg: 125, range: 295, cd: 1.15, armorPierce: 0.5, critChance: 0.22, critMult: 2.2, sprite: 'td_arrow_4b', icon: 'td_ico_sniper', desc: 'Extreme range, piercing crits.' },
      },
    },
    cannon: {
      family: 'cannon',
      shortLabel: 'Cannon',
      icon: 'td_ico_cannon',
      hotkey: '2',
      tiers: {
        '1': { name: 'Bombard Emplacement', cost: 125, dmg: 32, range: 155, cd: 1.9, splash: 58, sprite: 'td_cannon_1', desc: 'Explosive splash vs swarms.' },
        '2': { name: 'Siege Battery', cost: 160, dmg: 54, range: 168, cd: 1.78, splash: 68, sprite: 'td_cannon_2', desc: 'Wider blast & heavier shells.' },
        '3': { name: 'Iron Mortar', cost: 210, dmg: 82, range: 182, cd: 1.66, splash: 78, sprite: 'td_cannon_3', desc: 'Crushing siege bombardment.' },
        '4a': { name: 'Cluster Shell', cost: 270, dmg: 95, range: 192, cd: 1.75, splash: 84, clusters: 4, clusterDmg: 42, clusterSplash: 44, sprite: 'td_cannon_4a', icon: 'td_ico_cluster', desc: 'Splits into 4 shrapnel blasts.' },
        '4b': { name: 'Heavy Howitzer', cost: 280, dmg: 165, range: 215, cd: 2.25, splash: 96, stun: 0.85, sprite: 'td_cannon_4b', icon: 'td_ico_howitzer', desc: 'Massive shockwave stuns foes.' },
      },
    },
    ice: {
      family: 'ice',
      shortLabel: 'Ice Mage',
      icon: 'td_ico_ice',
      hotkey: '3',
      tiers: {
        '1': { name: 'Frost Apprentice', cost: 100, dmg: 20, range: 158, cd: 1.15, slow: 0.32, slowDur: 2.2, magic: true, sprite: 'td_ice_1', desc: 'Ignores armor & slows foes.' },
        '2': { name: 'Cryo Spire', cost: 135, dmg: 36, range: 172, cd: 1.05, slow: 0.40, slowDur: 2.5, magic: true, sprite: 'td_ice_2', desc: 'Deeper chill against knights.' },
        '3': { name: 'Glacial Sanctum', cost: 185, dmg: 58, range: 186, cd: 0.95, slow: 0.48, slowDur: 2.8, magic: true, sprite: 'td_ice_3', desc: 'Strong frost magic & control.' },
        '4a': { name: 'Blizzard Pillar', cost: 245, dmg: 48, range: 192, cd: 1.15, slow: 0.55, slowDur: 3.2, aoeRadius: 88, magic: true, sprite: 'td_ice_4a', icon: 'td_ico_blizzard', desc: 'AoE frost storm slows packs.' },
        '4b': { name: 'Shatter Lance', cost: 255, dmg: 118, range: 228, cd: 1.25, slow: 0.60, slowDur: 2.5, freeze: 0.9, magic: true, sprite: 'td_ice_4b', icon: 'td_ico_shatter', desc: 'Deep-freezes & shatters armor.' },
      },
    },
    barracks: {
      family: 'barracks',
      shortLabel: 'Barracks',
      icon: 'td_ico_barracks',
      hotkey: '4',
      tiers: {
        '1': { name: 'Militia Barracks', cost: 80, range: 145, soldierHp: 110, soldierDmg: 9, soldierArmor: 1, soldierCd: 0.95, respawn: 7.5, soldierSprite: 'td_soldier_militia', sprite: 'td_barracks_1', desc: 'Trains 3 melee blockers.' },
        '2': { name: 'Footman Garrison', cost: 115, range: 155, soldierHp: 185, soldierDmg: 15, soldierArmor: 3, soldierCd: 0.90, respawn: 7.0, soldierSprite: 'td_soldier_militia', sprite: 'td_barracks_2', desc: 'Tougher armored defenders.' },
        '3': { name: 'Knight Barracks', cost: 165, range: 165, soldierHp: 280, soldierDmg: 23, soldierArmor: 5, soldierCd: 0.85, respawn: 6.5, soldierSprite: 'td_soldier_paladin', sprite: 'td_barracks_3', desc: 'Stalwart vanguard knights.' },
        '4a': { name: 'Paladin Keep', cost: 230, range: 175, soldierHp: 420, soldierDmg: 32, soldierArmor: 7, soldierCd: 0.82, respawn: 6.0, healRate: 14, soldierSprite: 'td_soldier_paladin', sprite: 'td_barracks_4a', icon: 'td_ico_paladin', desc: 'Self-healing armored paladins.' },
        '4b': { name: 'Halberdier Guard', cost: 235, range: 175, soldierHp: 330, soldierDmg: 44, soldierArmor: 5, soldierCd: 0.78, respawn: 6.0, cleave: 42, soldierSprite: 'td_soldier_halberd', sprite: 'td_barracks_4b', icon: 'td_ico_halberd', desc: 'Sweeping cleave halberdiers.' },
      },
    },
  };

  function g(lane, type, count, interval, delay) {
    return { lane: lane, type: type, count: count, interval: interval, delay: delay || 0 };
  }

  NS.STAGES = [
    {
      id: 1,
      name: 'Outpost Road',
      startingGold: 240,
      activeLanes: ['center'],
      waves: [
        [g('center', 'goblin', 6, 1.0, 0)],
        [g('center', 'goblin', 8, 0.85, 0), g('center', 'bandit', 2, 1.2, 3.0)],
        [g('center', 'bandit', 6, 1.0, 0), g('center', 'goblin', 6, 0.75, 2.5)],
        [g('center', 'goblin', 10, 0.65, 0), g('center', 'bandit', 6, 0.95, 2.0)],
        [g('center', 'bandit', 8, 0.85, 0), g('center', 'orc', 2, 1.8, 3.5)],
      ],
    },
    {
      id: 2,
      name: 'Timber Crossing',
      startingGold: 280,
      activeLanes: ['center', 'north'],
      waves: [
        [g('center', 'goblin', 6, 0.95, 0), g('north', 'goblin', 5, 1.0, 1.0)],
        [g('center', 'bandit', 5, 1.0, 0), g('north', 'goblin', 7, 0.8, 0.8)],
        [g('center', 'orc', 2, 1.8, 0), g('north', 'bandit', 5, 1.0, 1.0)],
        [g('center', 'goblin', 10, 0.65, 0), g('north', 'orc', 2, 1.7, 1.5)],
        [g('center', 'bandit', 7, 0.85, 0), g('north', 'bandit', 7, 0.85, 0.5)],
        [g('center', 'orc', 4, 1.5, 0), g('north', 'goblin', 10, 0.6, 1.0), g('north', 'orc', 2, 1.8, 4.0)],
      ],
    },
    {
      id: 3,
      name: 'Twin Bridge',
      startingGold: 320,
      activeLanes: ['center', 'south'],
      waves: [
        [g('center', 'bandit', 6, 0.9, 0), g('south', 'goblin', 7, 0.85, 0.5)],
        [g('center', 'orc', 3, 1.5, 0), g('south', 'bandit', 6, 0.95, 1.0)],
        [g('center', 'goblin', 10, 0.6, 0), g('south', 'knight', 1, 2.0, 2.5)],
        [g('center', 'knight', 2, 2.2, 0), g('south', 'orc', 3, 1.5, 1.0)],
        [g('center', 'bandit', 8, 0.8, 0), g('south', 'knight', 2, 2.0, 1.5)],
        [g('center', 'orc', 4, 1.35, 0), g('south', 'bandit', 8, 0.75, 0.5)],
        [g('center', 'knight', 3, 1.8, 0), g('south', 'orc', 4, 1.4, 1.0)],
        [g('center', 'knight', 3, 1.7, 0), g('south', 'knight', 3, 1.7, 1.5), g('center', 'orc', 4, 1.3, 4.0)],
      ],
    },
    {
      id: 4,
      name: 'Three-Way Siege',
      startingGold: 380,
      activeLanes: ['north', 'center', 'south'],
      waves: [
        [g('north', 'goblin', 6, 0.8, 0), g('center', 'bandit', 6, 0.85, 0.5), g('south', 'goblin', 6, 0.8, 1.0)],
        [g('north', 'bandit', 6, 0.85, 0), g('center', 'orc', 3, 1.4, 0.5), g('south', 'bandit', 6, 0.85, 1.0)],
        [g('north', 'orc', 3, 1.4, 0), g('center', 'knight', 2, 1.9, 0.5), g('south', 'orc', 3, 1.4, 1.0)],
        [g('north', 'goblin', 10, 0.55, 0), g('center', 'bandit', 9, 0.7, 0.5), g('south', 'knight', 2, 1.9, 1.5)],
        [g('north', 'knight', 2, 1.9, 0), g('center', 'orc', 5, 1.2, 0.5), g('south', 'orc', 4, 1.3, 1.0)],
        [g('north', 'orc', 4, 1.25, 0), g('center', 'knight', 4, 1.6, 0.5), g('south', 'bandit', 8, 0.7, 1.0)],
        [g('north', 'knight', 3, 1.65, 0), g('center', 'goblin', 12, 0.5, 0), g('south', 'knight', 3, 1.65, 1.5)],
        [g('north', 'orc', 5, 1.2, 0), g('center', 'knight', 4, 1.5, 0.8), g('south', 'orc', 5, 1.2, 1.2)],
        [g('north', 'knight', 4, 1.5, 0), g('center', 'knight', 4, 1.5, 0.5), g('south', 'knight', 4, 1.5, 1.0)],
      ],
    },
    {
      id: 5,
      name: "King's Last Stand",
      startingGold: 450,
      activeLanes: ['north', 'center', 'south'],
      waves: [
        [g('north', 'bandit', 7, 0.75, 0), g('center', 'orc', 3, 1.3, 0.4), g('south', 'bandit', 7, 0.75, 0.8)],
        [g('north', 'orc', 4, 1.2, 0), g('center', 'knight', 2, 1.7, 0.5), g('south', 'orc', 4, 1.2, 1.0)],
        [g('north', 'knight', 2, 1.7, 0), g('center', 'bandit', 10, 0.6, 0.3), g('south', 'knight', 2, 1.7, 1.0)],
        [g('north', 'goblin', 14, 0.45, 0), g('center', 'golem', 1, 2.0, 2.0), g('south', 'orc', 4, 1.2, 1.0)],
        [g('north', 'knight', 3, 1.5, 0), g('center', 'orc', 5, 1.1, 0.6), g('south', 'knight', 3, 1.5, 1.0)],
        [g('north', 'orc', 5, 1.15, 0), g('center', 'knight', 4, 1.4, 0.4), g('south', 'golem', 1, 2.0, 2.5)],
        [g('north', 'golem', 1, 2.0, 0.5), g('center', 'knight', 4, 1.35, 0), g('south', 'orc', 6, 1.05, 1.0)],
        [g('north', 'knight', 4, 1.35, 0), g('center', 'golem', 2, 3.0, 1.5), g('south', 'knight', 4, 1.35, 0.5)],
        [g('north', 'golem', 1, 2.0, 0), g('center', 'knight', 5, 1.25, 0.5), g('south', 'golem', 1, 2.0, 1.5)],
        [g('north', 'golem', 2, 3.8, 0.5), g('center', 'golem', 2, 3.5, 0), g('south', 'golem', 1, 2.0, 2.0), g('center', 'knight', 6, 1.1, 1.0)],
      ],
    },
  ];

  NS.getStage = function (stageId) {
    var id = Math.max(1, Math.min(NS.STAGES.length, Math.round(Number(stageId) || 1)));
    return NS.STAGES[id - 1];
  };

  NS.getPadById = function (st, id) {
    for (var i = 0; i < st.pads.length; i++) {
      if (st.pads[i].id === id) return st.pads[i];
    }
    return null;
  };
})();
`;

  const simJs = `// ============================================================
// Sunlit Kingdom Pass - 02 TD Simulation, Combat & HUD Sync
// ============================================================
(function () {
  var root = typeof globalThis !== 'undefined' ? globalThis : window;
  var NS = (root.__tdKingdom = root.__tdKingdom || {});

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function nextUid(st, prefix) {
    st.uid = (st.uid || 1) + 1;
    return prefix + '_' + st.uid;
  }

  var sfxLastMs = {};
  function playSfx(api, name, cooldownMs) {
    if (!api || !api.sfx || typeof api.sfx[name] !== 'function') return;
    var now = Date.now();
    var last = sfxLastMs[name] || 0;
    if (cooldownMs && now - last < cooldownMs) return;
    sfxLastMs[name] = now;
    try {
      api.sfx[name]();
    } catch (_e) {
      // ignore audio errors in headless tests
    }
  }

  function clearBlockedBySoldiers(st, removedIds) {
    if (!removedIds || removedIds.length === 0) return;
    for (var i = 0; i < st.creeps.length; i++) {
      var cr = st.creeps[i];
      if (cr.blockedBy && removedIds.indexOf(cr.blockedBy) !== -1) {
        cr.blockedBy = null;
      }
    }
  }

  function initTdState(api) {
    var st = api.state;
    var stage = NS.getStage(st.stageId);
    var diff = api.difficulty || 'champion';
    var goldBonus = NS.DIFF_GOLD_BONUS[diff] || 0;

    st.stageId = stage.id;
    st.stageName = stage.name;
    st.difficulty = diff;
    st.gold = stage.startingGold + goldBonus;
    st.lives = NS.MAX_LIVES;
    st.maxLives = NS.MAX_LIVES;
    st.waveIndex = 0; // 0 = before Wave 1; 1..N = current wave number
    st.totalWaves = stage.waves.length;
    st.waveCountdown = 9.0;
    st.waveCountdownMax = 9.0;
    st.betweenWaves = true;
    st.activeLanes = stage.activeLanes.slice();
    st.speedMult = 1;
    st.gameOver = false;
    st.victory = false;
    st.starsEarned = 0;
    st.kills = 0;
    st.totalGoldEarned = st.gold;
    st.uid = 1;
    st.selectedPadId = null;
    st.hoveredPadId = null;
    st.hoveredPortal = null;
    st.rallyMode = false;
    st.gateFlashTimer = 0;
    st.bannerText = 'Stage ' + stage.id + ': ' + stage.name;
    st.bannerTimer = 3.2;

    st.pads = NS.PADS.map(function (p) {
      return { id: p.id, x: p.x, y: p.y, tower: null };
    });
    st.creeps = [];
    st.soldiers = [];
    st.projectiles = [];
    st.fx = [];
    st.spawnQueue = [];
    st.elapsed = 0;

    api.setCamera(NS.WORLD_W / 2, NS.WORLD_H / 2);
    NS.syncHud(api);
  }

  function defaultRallyForPad(pad) {
    var bestPt = { x: pad.x, y: pad.y };
    var bestD = Infinity;
    var lanes = NS.LANES;
    var keys = Object.keys(lanes);
    for (var k = 0; k < keys.length; k++) {
      var pts = lanes[keys[k]];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i];
        var b = pts[i + 1];
        var vx = b.x - a.x;
        var vy = b.y - a.y;
        var len2 = vx * vx + vy * vy;
        var t = len2 > 0.001 ? Math.max(0, Math.min(1, ((pad.x - a.x) * vx + (pad.y - a.y) * vy) / len2)) : 0;
        var cx = a.x + vx * t;
        var cy = a.y + vy * t;
        var d = dist(pad.x, pad.y, cx, cy);
        if (d < bestD) {
          bestD = d;
          bestPt = { x: Math.round(cx), y: Math.round(cy) };
        }
      }
    }
    return bestPt;
  }

  function spawnSoldiersForTower(st, pad) {
    var t = pad.tower;
    if (!t || t.family !== 'barracks') return;
    var spec = NS.TOWERS.barracks.tiers[t.tier];
    var rally = t.rally || defaultRallyForPad(pad);
    t.rally = rally;
    // Remove previous soldiers owned by this tower and unblock any creeps tied to them
    var removedIds = [];
    st.soldiers = st.soldiers.filter(function (s) {
      if (s.padId === pad.id) {
        removedIds.push(s.id);
        return false;
      }
      return true;
    });
    clearBlockedBySoldiers(st, removedIds);
    var offsets = [
      { ox: -16, oy: -8 },
      { ox: 16, oy: -6 },
      { ox: 0, oy: 12 },
    ];
    for (var i = 0; i < 3; i++) {
      st.soldiers.push({
        id: nextUid(st, 'sol'),
        padId: pad.id,
        slot: i,
        x: rally.x + offsets[i].ox,
        y: rally.y + offsets[i].oy,
        homeX: rally.x + offsets[i].ox,
        homeY: rally.y + offsets[i].oy,
        hp: spec.soldierHp,
        maxHp: spec.soldierHp,
        dmg: spec.soldierDmg,
        armor: spec.soldierArmor,
        cd: spec.soldierCd,
        cdTimer: 0,
        respawnTime: spec.respawn,
        respawnTimer: 0,
        healRate: spec.healRate || 0,
        cleave: spec.cleave || 0,
        sprite: spec.soldierSprite,
        dead: false,
        facing: -1,
        targetId: null,
        anim: Math.random() * 6,
      });
    }
  }

  var TARGET_MODES = ['first', 'strong', 'close', 'last'];
  var TARGET_LABELS = {
    first: 'First',
    strong: 'Strong',
    close: 'Close',
    last: 'Last',
  };
  var TARGET_BADGES = {
    first: '1st',
    strong: 'HI',
    close: 'NR',
    last: 'LST',
  };

  NS.cycleTargetMode = function (api, padId) {
    var st = api.state;
    if (st.gameOver) return false;
    var pad = NS.getPadById(st, padId);
    if (!pad || !pad.tower || pad.tower.family === 'barracks') return false;
    var cur = pad.tower.targetMode || 'first';
    var idx = TARGET_MODES.indexOf(cur);
    var next = TARGET_MODES[(idx + 1) % TARGET_MODES.length];
    pad.tower.targetMode = next;
    api.addFloatingText(pad.x, pad.y - 30, 'Target: ' + TARGET_LABELS[next], '#e0f2fe', 0.85);
    playSfx(api, 'uiConfirm', 80);
    NS.syncHud(api);
    return true;
  };

  NS.buildTower = function (api, padId, family) {
    var st = api.state;
    if (st.gameOver) return false;
    var pad = NS.getPadById(st, padId);
    if (!pad || pad.tower) return false;
    var famDef = NS.TOWERS[family];
    if (!famDef) return false;
    var spec = famDef.tiers['1'];
    if (st.gold < spec.cost) {
      api.addFloatingText(pad.x, pad.y - 26, 'Need ' + spec.cost + 'g', '#fca5a5', 0.9);
      return false;
    }
    st.gold -= spec.cost;
    pad.tower = {
      family: family,
      tier: '1',
      invested: spec.cost,
      cdTimer: 0.15,
      targetMode: family === 'barracks' ? null : 'first',
      recoilTimer: 0,
      muzzleTimer: 0,
      lastShotAngle: 0,
      rally: family === 'barracks' ? defaultRallyForPad(pad) : null,
      kills: 0,
    };
    if (family === 'barracks') {
      spawnSoldiersForTower(st, pad);
    }
    api.spawnBurst(pad.x, pad.y, '#fde08a', 10);
    api.addFloatingText(pad.x, pad.y - 26, spec.name, '#ffe9b3', 0.85);
    playSfx(api, 'uiConfirm', 80);
    NS.syncHud(api);
    return true;
  };

  NS.upgradeTower = function (api, padId, nextTier) {
    var st = api.state;
    if (st.gameOver) return false;
    var pad = NS.getPadById(st, padId);
    if (!pad || !pad.tower) return false;
    var famDef = NS.TOWERS[pad.tower.family];
    if (!famDef) return false;
    var cur = pad.tower.tier;
    var targetTier = nextTier;
    if (!targetTier) {
      if (cur === '1') targetTier = '2';
      else if (cur === '2') targetTier = '3';
      else return false;
    }
    // Validate allowed transitions
    var valid =
      (cur === '1' && targetTier === '2') ||
      (cur === '2' && targetTier === '3') ||
      (cur === '3' && (targetTier === '4a' || targetTier === '4b'));
    if (!valid) return false;
    var spec = famDef.tiers[targetTier];
    if (!spec) return false;
    if (st.gold < spec.cost) {
      api.addFloatingText(pad.x, pad.y - 26, 'Need ' + spec.cost + 'g', '#fca5a5', 0.9);
      return false;
    }
    st.gold -= spec.cost;
    pad.tower.tier = targetTier;
    pad.tower.invested += spec.cost;
    if (pad.tower.family === 'barracks') {
      spawnSoldiersForTower(st, pad);
    }
    api.spawnBurst(pad.x, pad.y, '#fbbf24', 14);
    api.addFloatingText(pad.x, pad.y - 28, spec.name, '#fde08a', 0.95);
    playSfx(api, 'levelUp', 120);
    NS.syncHud(api);
    return true;
  };

  NS.sellTower = function (api, padId) {
    var st = api.state;
    if (st.gameOver) return false;
    var pad = NS.getPadById(st, padId);
    if (!pad || !pad.tower) return false;
    var refund = Math.round(pad.tower.invested * 0.7);
    st.gold += refund;
    var removedIds = [];
    st.soldiers = st.soldiers.filter(function (s) {
      if (s.padId === pad.id) {
        removedIds.push(s.id);
        return false;
      }
      return true;
    });
    clearBlockedBySoldiers(st, removedIds);
    pad.tower = null;
    st.rallyMode = false;
    api.spawnBurst(pad.x, pad.y, '#f59e0b', 10);
    api.addFloatingText(pad.x, pad.y - 24, '+' + refund + 'g', '#fde08a', 0.95);
    playSfx(api, 'gold', 100);
    NS.syncHud(api);
    return true;
  };

  NS.setRallyPoint = function (api, padId, wx, wy) {
    var st = api.state;
    var pad = NS.getPadById(st, padId);
    if (!pad || !pad.tower || pad.tower.family !== 'barracks') return false;
    var spec = NS.TOWERS.barracks.tiers[pad.tower.tier];
    var dx = wx - pad.x;
    var dy = wy - pad.y;
    var d = Math.hypot(dx, dy);
    var maxR = spec.range;
    var rx = wx;
    var ry = wy;
    if (d > maxR && d > 0.01) {
      rx = pad.x + (dx / d) * maxR;
      ry = pad.y + (dy / d) * maxR;
    }
    rx = Math.max(40, Math.min(NS.WORLD_W - 40, Math.round(rx)));
    ry = Math.max(70, Math.min(NS.WORLD_H - 70, Math.round(ry)));
    pad.tower.rally = { x: rx, y: ry };
    var offsets = [
      { ox: -16, oy: -8 },
      { ox: 16, oy: -6 },
      { ox: 0, oy: 12 },
    ];
    for (var i = 0; i < st.soldiers.length; i++) {
      var s = st.soldiers[i];
      if (s.padId !== pad.id) continue;
      s.homeX = rx + offsets[s.slot % 3].ox;
      s.homeY = ry + offsets[s.slot % 3].oy;
      s.targetId = null;
    }
    st.rallyMode = false;
    api.spawnBurst(rx, ry, '#86efac', 8);
    api.addFloatingText(rx, ry - 18, 'Rally Set', '#86efac', 0.85);
    NS.syncHud(api);
    return true;
  };

  NS.callNextWave = function (api, isEarly) {
    var st = api.state;
    if (st.gameOver) return false;
    var stage = NS.getStage(st.stageId);
    if (st.waveIndex >= stage.waves.length) return false;

    if (isEarly && st.betweenWaves && st.waveIndex > 0 && st.waveCountdown > 0.5) {
      var bonus = Math.max(5, Math.round(st.waveCountdown * 3));
      st.gold += bonus;
      st.totalGoldEarned += bonus;
      api.addFloatingText(NS.WORLD_W / 2, 130, 'Early Call +' + bonus + 'g!', '#fde08a', 1.15);
      playSfx(api, 'gold', 120);
    } else {
      playSfx(api, 'uiConfirm', 120);
    }

    var waveGroups = stage.waves[st.waveIndex];
    st.waveIndex += 1;
    st.betweenWaves = false;
    st.waveCountdown = 0;

    for (var gIdx = 0; gIdx < waveGroups.length; gIdx++) {
      var grp = waveGroups[gIdx];
      for (var c = 0; c < grp.count; c++) {
        st.spawnQueue.push({
          lane: grp.lane,
          type: grp.type,
          timer: grp.delay + c * grp.interval,
        });
      }
    }

    st.bannerText = 'Wave ' + st.waveIndex + ' / ' + stage.waves.length;
    st.bannerTimer = 2.4;
    NS.syncHud(api);
    return true;
  };

  NS.toggleSpeed = function (api) {
    var st = api.state;
    st.speedMult = st.speedMult >= 2 ? 1 : 2;
    NS.syncHud(api);
    return true;
  };

  function applyDamageToCreep(api, st, creep, rawDmg, opts) {
    if (!creep || creep.dead) return;
    var dmg = rawDmg;
    if (!opts || !opts.magic) {
      var effArmor = creep.armor * (1 - ((opts && opts.armorPierce) || 0));
      dmg = Math.max(1, dmg - effArmor);
    }
    creep.hp -= dmg;
    creep.hitFlash = 0.14;
    if (opts && opts.slow && opts.slow > (creep.slowAmt || 0)) {
      creep.slowAmt = opts.slow;
      creep.slowTimer = Math.max(creep.slowTimer || 0, opts.slowDur || 2.0);
    } else if (opts && opts.slow && opts.slow === creep.slowAmt) {
      creep.slowTimer = Math.max(creep.slowTimer || 0, opts.slowDur || 2.0);
    }
    if (opts && opts.stun) {
      creep.stunTimer = Math.max(creep.stunTimer || 0, opts.stun);
    }
    if (opts && opts.freeze) {
      creep.freezeTimer = Math.max(creep.freezeTimer || 0, opts.freeze);
    }
    if (creep.hp <= 0) {
      creep.dead = true;
      st.kills += 1;
      st.gold += creep.bounty;
      st.totalGoldEarned += creep.bounty;
      if (opts && opts.ownerPadId) {
        var pad = NS.getPadById(st, opts.ownerPadId);
        if (pad && pad.tower) pad.tower.kills += 1;
      }
      api.spawnBurst(creep.x, creep.y, creep.isBoss ? '#fbbf24' : '#e4ba67', creep.isBoss ? 20 : 8);
      api.addFloatingText(creep.x, creep.y - 16, '+' + creep.bounty + 'g', '#fde08a', creep.isBoss ? 1.15 : 0.78);
      if (creep.isBoss) {
        playSfx(api, 'kill', 150);
      } else {
        playSfx(api, 'gold', 180);
      }
    }
  }

  function stepCreeps(api, st, dt) {
    for (var i = 0; i < st.creeps.length; i++) {
      var c = st.creeps[i];
      if (c.dead) continue;
      if (c.hitFlash > 0) c.hitFlash -= dt;
      if (c.slowTimer > 0) {
        c.slowTimer -= dt;
        if (c.slowTimer <= 0) c.slowAmt = 0;
      }
      if (c.stunTimer > 0) {
        c.stunTimer -= dt;
        continue;
      }
      if (c.freezeTimer > 0) {
        c.freezeTimer -= dt;
        continue;
      }

      // Blocked by a living soldier?
      if (c.blockedBy) {
        var blk = null;
        for (var si = 0; si < st.soldiers.length; si++) {
          if (st.soldiers[si].id === c.blockedBy && !st.soldiers[si].dead) {
            blk = st.soldiers[si];
            break;
          }
        }
        if (!blk || dist(c.x, c.y, blk.x, blk.y) > 44) {
          c.blockedBy = null;
        } else {
          c.attackCd -= dt;
          if (c.attackCd <= 0) {
            c.attackCd = 1.05;
            var sdmg = Math.max(1, c.dmg - blk.armor);
            blk.hp -= sdmg;
            if (blk.hp <= 0) {
              blk.dead = true;
              blk.hp = 0;
              blk.respawnTimer = blk.respawnTime;
              blk.targetId = null;
              c.blockedBy = null;
              api.spawnBurst(blk.x, blk.y, '#fca5a5', 8);
            }
          }
          continue;
        }
      }

      var lanePts = NS.LANES[c.lane] || NS.LANES.center;
      var targetPt = lanePts[Math.min(c.wpIndex, lanePts.length - 1)];
      var dx = targetPt.x - c.x;
      var dy = targetPt.y - c.y;
      var d = Math.hypot(dx, dy);
      var spd = c.speed * (1 - (c.slowAmt || 0));
      var step = spd * dt;
      c.anim += dt * (4 + spd / 28);
      if (Math.abs(dx) > 0.2) c.facing = dx >= 0 ? 1 : -1;

      if (d <= step + 2) {
        c.x = targetPt.x;
        c.y = targetPt.y;
        c.wpIndex += 1;
        c.progress += d;
        if (c.wpIndex >= lanePts.length) {
          // Leaked into Kingdom Gate
          c.dead = true;
          c.leaked = true;
          st.lives = Math.max(0, st.lives - c.lives);
          st.gateFlashTimer = 0.55;
          playSfx(api, 'impact', 120);
          api.spawnBurst(NS.GATE.x, NS.GATE.y, '#ef4444', 14);
          api.addFloatingText(NS.GATE.x - 16, NS.GATE.y - 36, '-' + c.lives + ' Life', '#f87171', 1.1);
          if (st.lives <= 0) {
            triggerGameOver(api, st, false);
            return;
          }
        }
      } else {
        c.x += (dx / d) * step;
        c.y += (dy / d) * step;
        c.progress += step;
      }
    }
    st.creeps = st.creeps.filter(function (c) {
      return !c.dead;
    });
  }

  function stepSoldiers(api, st, dt) {
    for (var i = 0; i < st.soldiers.length; i++) {
      var s = st.soldiers[i];
      if (s.dead) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.dead = false;
          s.hp = s.maxHp;
          s.x = s.homeX;
          s.y = s.homeY;
          api.spawnBurst(s.x, s.y, '#86efac', 6);
        }
        continue;
      }
      if (s.healRate > 0 && s.hp < s.maxHp) {
        s.hp = Math.min(s.maxHp, s.hp + s.healRate * dt);
      }
      if (s.cdTimer > 0) s.cdTimer -= dt;

      // Acquire nearest unblocked creep within engage radius of rally
      var target = null;
      if (s.targetId) {
        for (var k = 0; k < st.creeps.length; k++) {
          if (st.creeps[k].id === s.targetId && !st.creeps[k].dead && dist(st.creeps[k].x, st.creeps[k].y, s.homeX, s.homeY) < 92) {
            target = st.creeps[k];
            break;
          }
        }
      }
      if (!target) {
        s.targetId = null;
        var bestD = 76;
        for (var m = 0; m < st.creeps.length; m++) {
          var cr = st.creeps[m];
          if (cr.dead) continue;
          if (cr.blockedBy && cr.blockedBy !== s.id) continue;
          var d = dist(s.homeX, s.homeY, cr.x, cr.y);
          if (d < bestD) {
            bestD = d;
            target = cr;
          }
        }
        if (target) {
          s.targetId = target.id;
          target.blockedBy = s.id;
        }
      }

      if (target) {
        var tx = target.x + (s.x < target.x ? -18 : 18);
        var ty = target.y;
        var dTo = dist(s.x, s.y, tx, ty);
        s.facing = target.x >= s.x ? 1 : -1;
        if (dTo > 8) {
          var mv = 98 * dt;
          s.x += ((tx - s.x) / dTo) * Math.min(mv, dTo);
          s.y += ((ty - s.y) / dTo) * Math.min(mv, dTo);
          s.anim += dt * 7;
        } else if (s.cdTimer <= 0) {
          s.cdTimer = s.cd;
          playSfx(api, 'melee', 190);
          if (s.cleave > 0) {
            for (var cl = 0; cl < st.creeps.length; cl++) {
              var cc = st.creeps[cl];
              if (!cc.dead && dist(s.x, s.y, cc.x, cc.y) <= s.cleave + cc.radius) {
                applyDamageToCreep(api, st, cc, s.dmg, { ownerPadId: s.padId });
              }
            }
            st.fx.push({ kind: 'cleave', x: s.x, y: s.y, r: s.cleave, life: 0.18, maxLife: 0.18 });
          } else {
            applyDamageToCreep(api, st, target, s.dmg, { ownerPadId: s.padId });
          }
        }
      } else {
        var dh = dist(s.x, s.y, s.homeX, s.homeY);
        if (dh > 3) {
          s.facing = s.homeX >= s.x ? 1 : -1;
          var hm = 92 * dt;
          s.x += ((s.homeX - s.x) / dh) * Math.min(hm, dh);
          s.y += ((s.homeY - s.y) / dh) * Math.min(hm, dh);
          s.anim += dt * 6;
        }
      }
    }
  }

  function stepTowers(api, st, dt) {
    for (var i = 0; i < st.pads.length; i++) {
      var pad = st.pads[i];
      var t = pad.tower;
      if (!t || t.family === 'barracks') continue;
      if (t.recoilTimer > 0) t.recoilTimer = Math.max(0, t.recoilTimer - dt);
      if (t.muzzleTimer > 0) t.muzzleTimer = Math.max(0, t.muzzleTimer - dt);
      if (t.cdTimer > 0) {
        t.cdTimer -= dt;
        continue;
      }
      var spec = NS.TOWERS[t.family].tiers[t.tier];
      var inRange = [];
      for (var k = 0; k < st.creeps.length; k++) {
        var cr = st.creeps[k];
        if (!cr.dead && dist(pad.x, pad.y, cr.x, cr.y) <= spec.range + cr.radius * 0.5) {
          inRange.push(cr);
        }
      }
      if (inRange.length === 0) continue;
      var mode = t.targetMode || 'first';
      inRange.sort(function (a, b) {
        if (mode === 'strong') {
          if (b.hp !== a.hp) return b.hp - a.hp;
          return b.progress - a.progress;
        }
        if (mode === 'close') {
          return dist(pad.x, pad.y, a.x, a.y) - dist(pad.x, pad.y, b.x, b.y);
        }
        if (mode === 'last') {
          return a.progress - b.progress;
        }
        return b.progress - a.progress;
      });
      t.cdTimer = spec.cd;
      var primary = inRange[0];
      t.lastShotAngle = Math.atan2(primary.y - (pad.y - 22), primary.x - pad.x);
      t.recoilTimer = 0.14;
      t.muzzleTimer = 0.16;

      if (t.family === 'arrow') {
        playSfx(api, 'bow', 110);
        var shots = spec.multishot || 1;
        for (var sh = 0; sh < shots; sh++) {
          var tgt = inRange[sh % inRange.length];
          var isCrit = spec.critChance && Math.random() < spec.critChance;
          st.projectiles.push({
            kind: t.tier === '4b' ? 'sniper' : 'arrow',
            sprite: t.tier === '4b' ? 'td_proj_sniper' : 'td_proj_arrow',
            x: pad.x,
            y: pad.y - 22,
            tx: tgt.x,
            ty: tgt.y,
            tgtId: tgt.id,
            speed: t.tier === '4b' ? 560 : 420,
            dmg: isCrit ? Math.round(spec.dmg * spec.critMult) : spec.dmg,
            crit: isCrit,
            armorPierce: spec.armorPierce || 0,
            ownerPadId: pad.id,
          });
          if (t.tier === '4b') {
            st.fx.push({
              kind: 'tracer',
              sx: pad.x,
              sy: pad.y - 22,
              tx: tgt.x,
              ty: tgt.y,
              life: 0.16,
              maxLife: 0.16,
            });
          }
        }
      } else if (t.family === 'cannon') {
        playSfx(api, 'tower', 180);
        var ctgt = primary;
        var travel = Math.max(0.32, Math.min(0.68, dist(pad.x, pad.y, ctgt.x, ctgt.y) / 290));
        st.projectiles.push({
          kind: 'cannon',
          sprite: 'td_proj_cannon',
          x: pad.x,
          y: pad.y - 22,
          sx: pad.x,
          sy: pad.y - 22,
          tx: ctgt.x,
          ty: ctgt.y,
          t: 0,
          dur: travel,
          dmg: spec.dmg,
          splash: spec.splash || 58,
          clusters: spec.clusters || 0,
          clusterDmg: spec.clusterDmg || 0,
          clusterSplash: spec.clusterSplash || 42,
          stun: spec.stun || 0,
          ownerPadId: pad.id,
        });
      } else if (t.family === 'ice') {
        playSfx(api, 'spellBolt', 130);
        var itgt = primary;
        st.projectiles.push({
          kind: t.tier === '4b' ? 'lance' : 'ice',
          sprite: t.tier === '4b' ? 'td_proj_lance' : 'td_proj_ice',
          x: pad.x,
          y: pad.y - 26,
          tx: itgt.x,
          ty: itgt.y,
          tgtId: itgt.id,
          speed: t.tier === '4b' ? 460 : 350,
          dmg: spec.dmg,
          magic: true,
          slow: spec.slow,
          slowDur: spec.slowDur,
          aoeRadius: spec.aoeRadius || 0,
          freeze: spec.freeze || 0,
          ownerPadId: pad.id,
        });
      }
    }
  }

  function stepProjectiles(api, st, dt) {
    var alive = [];
    for (var i = 0; i < st.projectiles.length; i++) {
      var p = st.projectiles[i];
      if (p.kind === 'cannon') {
        p.t += dt;
        var u = Math.min(1, p.t / p.dur);
        p.x = p.sx + (p.tx - p.sx) * u;
        p.y = p.sy + (p.ty - p.sy) * u - Math.sin(u * Math.PI) * 58;
        if (u >= 1) {
          st.fx.push({ kind: 'boom', x: p.tx, y: p.ty, r: p.splash, life: 0.28, maxLife: 0.28 });
          for (var ci = 0; ci < st.creeps.length; ci++) {
            var cc = st.creeps[ci];
            if (!cc.dead && dist(p.tx, p.ty, cc.x, cc.y) <= p.splash + cc.radius * 0.4) {
              applyDamageToCreep(api, st, cc, p.dmg, { stun: p.stun, ownerPadId: p.ownerPadId });
            }
          }
          if (p.clusters > 0) {
            for (var cl = 0; cl < p.clusters; cl++) {
              var ang = (cl / p.clusters) * Math.PI * 2 + Math.random() * 0.5;
              var bx = p.tx + Math.cos(ang) * 44;
              var by = p.ty + Math.sin(ang) * 34;
              alive.push({
                kind: 'cannon',
                sprite: 'td_proj_cannon',
                x: p.tx,
                y: p.ty,
                sx: p.tx,
                sy: p.ty,
                tx: bx,
                ty: by,
                t: 0,
                dur: 0.26,
                dmg: p.clusterDmg,
                splash: p.clusterSplash,
                clusters: 0,
                stun: 0,
                ownerPadId: p.ownerPadId,
              });
            }
          }
        } else {
          alive.push(p);
        }
        continue;
      }

      // Homing projectile (arrow, sniper, ice, lance)
      if (p.tgtId) {
        for (var k = 0; k < st.creeps.length; k++) {
          if (st.creeps[k].id === p.tgtId && !st.creeps[k].dead) {
            p.tx = st.creeps[k].x;
            p.ty = st.creeps[k].y;
            break;
          }
        }
      }
      var dx = p.tx - p.x;
      var dy = p.ty - p.y;
      var d = Math.hypot(dx, dy);
      var step = p.speed * dt;
      if (d <= step + 6) {
        if (p.aoeRadius > 0) {
          st.fx.push({ kind: 'blizzard', x: p.tx, y: p.ty, r: p.aoeRadius, life: 0.42, maxLife: 0.42 });
          for (var ai = 0; ai < st.creeps.length; ai++) {
            var ac = st.creeps[ai];
            if (!ac.dead && dist(p.tx, p.ty, ac.x, ac.y) <= p.aoeRadius + ac.radius * 0.4) {
              applyDamageToCreep(api, st, ac, p.dmg, {
                magic: true,
                slow: p.slow,
                slowDur: p.slowDur,
                ownerPadId: p.ownerPadId,
              });
            }
          }
        } else if (p.tgtId) {
          for (var ti = 0; ti < st.creeps.length; ti++) {
            var tc = st.creeps[ti];
            if (tc.id === p.tgtId && !tc.dead) {
              applyDamageToCreep(api, st, tc, p.dmg, {
                magic: p.magic,
                armorPierce: p.armorPierce,
                slow: p.slow,
                slowDur: p.slowDur,
                freeze: p.freeze,
                ownerPadId: p.ownerPadId,
              });
              if (p.crit) {
                api.addFloatingText(tc.x, tc.y - 22, 'CRIT ' + p.dmg, '#fde08a', 0.9);
              }
              if (p.freeze) {
                st.fx.push({ kind: 'freeze', x: tc.x, y: tc.y, r: 28, life: 0.35, maxLife: 0.35 });
              }
              break;
            }
          }
        }
      } else {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
        p.angle = Math.atan2(dy, dx);
        alive.push(p);
      }
    }
    st.projectiles = alive;
  }

  function triggerGameOver(api, st, victory) {
    if (st.gameOver) return;
    st.gameOver = true;
    st.victory = victory;
    var stars = 0;
    if (victory) {
      if (st.lives >= 18) stars = 3;
      else if (st.lives >= 10) stars = 2;
      else stars = 1;
    }
    st.starsEarned = stars;
    playSfx(api, victory ? 'victory' : 'defeat', 0);
    NS.syncHud(api);
    if (victory) {
      api.endMatch(
        'VICTORY',
        'Stage ' + st.stageId + ' (' + st.stageName + ') cleared with ' + st.lives + ' lives!'
      );
    } else {
      api.endMatch(
        'DEFEAT',
        'The Kingdom Gate fell on Wave ' + st.waveIndex + ' of ' + st.totalWaves + '.'
      );
    }
  }

  NS.syncHud = function (api) {
    var st = api.state;
    var stage = NS.getStage(st.stageId);
    var pad = st.selectedPadId ? NS.getPadById(st, st.selectedPadId) : null;
    var commands = [];
    var selection = null;

    if (pad && !pad.tower) {
      selection = {
        title: 'Build Slot (' + pad.id.toUpperCase() + ')',
        subtitle: 'Select a tower to construct',
        icon: 'td_pad_concrete',
        stats: [
          { label: 'Gold', value: Math.floor(st.gold) + 'g' },
          { label: 'Pads', value: st.pads.filter(function (x) { return Boolean(x.tower); }).length + '/' + st.pads.length },
        ],
      };
      var fams = ['arrow', 'cannon', 'ice', 'barracks'];
      for (var fi = 0; fi < fams.length; fi++) {
        var fam = NS.TOWERS[fams[fi]];
        var t1 = fam.tiers['1'];
        commands.push({
          id: 'build_' + fams[fi],
          label: fam.shortLabel,
          hotkey: fam.hotkey,
          icon: fam.icon,
          costGold: t1.cost,
          disabled: st.gold < t1.cost,
          description: t1.desc,
        });
      }
    } else if (pad && pad.tower) {
      var tw = pad.tower;
      var famDef = NS.TOWERS[tw.family];
      var spec = famDef.tiers[tw.tier];
      var tierLabel = tw.tier === '4a' ? 'IV-A' : tw.tier === '4b' ? 'IV-B' : 'Tier ' + tw.tier;
      var stats = [{ label: 'Kills', value: String(tw.kills || 0) }];
      if (tw.family === 'barracks') {
        var aliveCnt = 0;
        var minRespawn = Infinity;
        for (var bi = 0; bi < st.soldiers.length; bi++) {
          var sol = st.soldiers[bi];
          if (sol.padId !== pad.id) continue;
          if (!sol.dead) aliveCnt += 1;
          else if (sol.respawnTimer < minRespawn) minRespawn = sol.respawnTimer;
        }
        stats.push({
          label: 'Soldiers',
          value: aliveCnt + '/3' + (minRespawn < Infinity ? ' (' + Math.ceil(minRespawn) + 's)' : ''),
        });
        stats.push({ label: 'HP', value: String(spec.soldierHp) });
        stats.push({ label: 'DMG', value: String(spec.soldierDmg) });
      } else {
        stats.push({ label: 'DMG', value: String(spec.dmg) });
        stats.push({ label: 'RNG', value: String(spec.range) });
        if (spec.slow) stats.push({ label: 'SLW', value: Math.round(spec.slow * 100) + '%' });
      }
      selection = {
        title: spec.name,
        subtitle: tierLabel + ' · ' + famDef.shortLabel + (tw.family !== 'barracks' ? ' · ' + TARGET_LABELS[tw.targetMode || 'first'] : ''),
        icon: spec.sprite,
        stats: stats,
      };

      function deltaDesc(curSpec, nextSpec) {
        var parts = [];
        if (tw.family === 'barracks') {
          if (nextSpec.soldierHp !== curSpec.soldierHp) parts.push('HP ' + curSpec.soldierHp + '→' + nextSpec.soldierHp);
          if (nextSpec.soldierDmg !== curSpec.soldierDmg) parts.push('DMG ' + curSpec.soldierDmg + '→' + nextSpec.soldierDmg);
          if (nextSpec.soldierArmor !== curSpec.soldierArmor) parts.push('ARM ' + curSpec.soldierArmor + '→' + nextSpec.soldierArmor);
        } else {
          if (nextSpec.dmg !== curSpec.dmg) parts.push('DMG ' + curSpec.dmg + '→' + nextSpec.dmg);
          if (nextSpec.range !== curSpec.range) parts.push('RNG ' + curSpec.range + '→' + nextSpec.range);
          if (nextSpec.slow && nextSpec.slow !== curSpec.slow) {
            parts.push('SLW ' + Math.round((curSpec.slow || 0) * 100) + '→' + Math.round(nextSpec.slow * 100) + '%');
          }
        }
        return nextSpec.name + ': ' + nextSpec.desc + (parts.length ? ' (' + parts.join(' · ') + ')' : '');
      }

      if (tw.tier === '1' || tw.tier === '2') {
        var nxt = tw.tier === '1' ? '2' : '3';
        var nSpec = famDef.tiers[nxt];
        commands.push({
          id: 'upgrade_' + nxt,
          label: 'Upgrade',
          hotkey: 'U',
          icon: 'td_ico_upgrade',
          costGold: nSpec.cost,
          disabled: st.gold < nSpec.cost,
          description: deltaDesc(spec, nSpec),
        });
      } else if (tw.tier === '3') {
        var aSpec = famDef.tiers['4a'];
        var bSpec = famDef.tiers['4b'];
        commands.push({
          id: 'upgrade_4a',
          label: aSpec.name.split(' ')[0],
          hotkey: 'U',
          icon: aSpec.icon || 'td_ico_upgrade',
          costGold: aSpec.cost,
          disabled: st.gold < aSpec.cost,
          description: deltaDesc(spec, aSpec),
        });
        commands.push({
          id: 'upgrade_4b',
          label: bSpec.name.split(' ')[0],
          hotkey: 'I',
          icon: bSpec.icon || 'td_ico_upgrade',
          costGold: bSpec.cost,
          disabled: st.gold < bSpec.cost,
          description: deltaDesc(spec, bSpec),
        });
      }
      if (tw.family === 'barracks') {
        commands.push({
          id: 'rally',
          label: st.rallyMode ? 'Click Road' : 'Rally',
          hotkey: 'R',
          icon: 'td_ico_rally',
          active: st.rallyMode,
          description: 'Click on the road to reposition defenders.',
        });
      } else {
        var tm = tw.targetMode || 'first';
        commands.push({
          id: 'cycle_target',
          label: TARGET_LABELS[tm],
          hotkey: 'T',
          icon: 'td_ico_sniper',
          badge: TARGET_BADGES[tm],
          description: 'Cycle targeting priority (First, Strong, Close, Last).',
        });
      }
      var refund = Math.round(tw.invested * 0.7);
      commands.push({
        id: 'sell',
        label: 'Sell',
        hotkey: 'X',
        icon: 'td_ico_sell',
        badge: '+' + refund + 'g',
        description: 'Refunds 70% of invested gold (' + refund + 'g).',
      });
    } else {
      selection = {
        title: 'Stage ' + stage.id + ' · ' + stage.name,
        subtitle: st.activeLanes.length + (st.activeLanes.length === 1 ? ' active lane' : ' active lanes') + ' · Click a stone pad',
        icon: 'td_gate_kingdom',
        stats: [
          { label: 'Gold', value: Math.floor(st.gold) + 'g' },
          { label: 'Lives', value: st.lives + '/' + st.maxLives },
          { label: 'Wave', value: st.waveIndex + '/' + st.totalWaves },
        ],
      };
      commands.push({
        id: 'call_wave',
        label: st.waveIndex >= st.totalWaves ? 'Final Wave' : 'Call Wave',
        hotkey: 'Space',
        icon: 'td_ico_wave',
        disabled: st.waveIndex >= st.totalWaves || !st.betweenWaves,
        badge: st.betweenWaves && st.waveIndex > 0 ? '+' + Math.max(5, Math.round(st.waveCountdown * 3)) + 'g' : undefined,
        description: 'Send the next wave early for bonus gold.',
      });
      commands.push({
        id: 'toggle_speed',
        label: st.speedMult >= 2 ? 'Speed 2x' : 'Speed 1x',
        hotkey: 'F',
        icon: 'td_ico_speed',
        active: st.speedMult >= 2,
        description: 'Toggle between 1x and 2x simulation speed.',
      });
    }

    var topActions = [
      {
        id: 'call_wave',
        label: st.waveIndex >= st.totalWaves ? 'Last Wave' : st.betweenWaves ? 'Wave (' + Math.ceil(st.waveCountdown) + 's)' : 'Wave Active',
        hotkey: 'Space',
        icon: 'td_ico_wave',
        disabled: st.waveIndex >= st.totalWaves || !st.betweenWaves,
        active: st.betweenWaves && st.waveIndex < st.totalWaves,
        badge: st.betweenWaves && st.waveIndex > 0 && st.waveIndex < st.totalWaves ? '+' + Math.max(5, Math.round(st.waveCountdown * 3)) + 'g' : undefined,
        title: 'Call next wave now for bonus gold',
      },
      {
        id: 'toggle_speed',
        label: st.speedMult >= 2 ? '2x' : '1x',
        hotkey: 'F',
        icon: 'td_ico_speed',
        active: st.speedMult >= 2,
        title: 'Toggle simulation speed',
      },
    ];

    var gameOverActions = [];
    if (st.gameOver) {
      if (st.victory && st.stageId < NS.STAGES.length) {
        gameOverActions.push({ id: 'td_next_stage', label: 'Next Stage', gold: true });
      }
      gameOverActions.push({ id: 'td_retry_stage', label: st.victory ? 'Replay Stage' : 'Retry Stage', gold: !st.victory || st.stageId >= NS.STAGES.length });
      gameOverActions.push({ id: 'td_choose_stage', label: 'Choose Stage', gold: false });
    }

    st.__hud = {
      modeTitle: 'Stage ' + stage.id + ' · ' + stage.name,
      resources: {
        gold: Math.floor(st.gold),
        lumber: st.lives,
        supplyUsed: st.waveIndex,
        supplyMax: st.totalWaves,
        tierLabel: st.activeLanes.length + 'L',
      },
      resourceLabels: {
        gold: 'Gold',
        second: 'Lives',
        secondIcon: 'td_ico_lives',
        third: 'Wave',
        thirdIcon: 'td_ico_wave',
      },
      topActions: topActions,
      selection: selection,
      commands: commands,
      starsEarned: st.victory ? st.starsEarned : undefined,
      gameOverActions: gameOverActions,
      summaryStats: [
        { label: 'Stage', value: st.stageId + ' · ' + st.stageName },
        { label: 'Lives Remaining', value: st.lives + ' / ' + st.maxLives },
        { label: 'Creeps Defeated', value: String(st.kills) },
        { label: 'Total Gold', value: Math.floor(st.totalGoldEarned) + 'g' },
      ],
    };
  };

  function onMapStart(api) {
    initTdState(api);
  }

  function onRestoreMatch(api) {
    if (!api.state || !Array.isArray(api.state.pads)) {
      initTdState(api);
      return;
    }
    var st = api.state;
    st.rallyMode = false;
    st.hoveredPortal = null;
    if (typeof st.gateFlashTimer !== 'number') st.gateFlashTimer = 0;
    if (!st.speedMult) st.speedMult = 1;
    if (!st.waveCountdownMax) st.waveCountdownMax = 12.0;
    for (var i = 0; i < st.pads.length; i++) {
      var tw = st.pads[i].tower;
      if (tw && tw.family !== 'barracks' && !tw.targetMode) tw.targetMode = 'first';
    }
    NS.syncHud(api);
  }

  function onUpdate(api, rawDt) {
    var st = api.state;
    if (!st || !Array.isArray(st.pads)) {
      initTdState(api);
      return { skipDefaultUpdate: true };
    }
    if (st.gameOver) return { skipDefaultUpdate: true };

    var dt = Math.min(0.05, rawDt) * (st.speedMult || 1);
    st.elapsed = (st.elapsed || 0) + dt;
    if (st.bannerTimer > 0) st.bannerTimer -= rawDt;
    if (st.gateFlashTimer > 0) st.gateFlashTimer = Math.max(0, st.gateFlashTimer - rawDt);

    var stage = NS.getStage(st.stageId);
    var hpMult = NS.DIFF_HP_MULT[st.difficulty || 'champion'] || 1.0;

    // Wave countdown / auto-start
    if (st.betweenWaves && st.waveIndex < stage.waves.length) {
      st.waveCountdown -= dt;
      if (st.waveCountdown <= 0) {
        NS.callNextWave(api, false);
      }
    }

    // Spawn creeps from queue
    if (st.spawnQueue.length > 0) {
      var remaining = [];
      for (var qi = 0; qi < st.spawnQueue.length; qi++) {
        var sq = st.spawnQueue[qi];
        sq.timer -= dt;
        if (sq.timer <= 0) {
          var def = NS.CREEPS[sq.type] || NS.CREEPS.goblin;
          var startPt = (NS.LANES[sq.lane] || NS.LANES.center)[0];
          var maxHp = Math.round(def.hp * hpMult);
          st.creeps.push({
            id: nextUid(st, 'crp'),
            type: def.id,
            name: def.name,
            lane: sq.lane,
            x: startPt.x,
            y: startPt.y,
            wpIndex: 1,
            progress: 0,
            hp: maxHp,
            maxHp: maxHp,
            speed: def.speed,
            armor: def.armor,
            bounty: def.bounty,
            lives: def.lives,
            radius: def.radius,
            dmg: def.dmg,
            sprite: def.sprite,
            isBoss: Boolean(def.isBoss),
            slowAmt: 0,
            slowTimer: 0,
            stunTimer: 0,
            freezeTimer: 0,
            hitFlash: 0,
            facing: 1,
            blockedBy: null,
            attackCd: 0.4,
            anim: Math.random() * 6,
            dead: false,
          });
        } else {
          remaining.push(sq);
        }
      }
      st.spawnQueue = remaining;
    }

    stepSoldiers(api, st, dt);
    stepCreeps(api, st, dt);
    if (st.gameOver) return { skipDefaultUpdate: true };
    stepTowers(api, st, dt);
    stepProjectiles(api, st, dt);

    // Step visual FX
    st.fx = st.fx.filter(function (fx) {
      fx.life -= dt;
      return fx.life > 0;
    });

    // Wave clear detection
    if (!st.betweenWaves && st.spawnQueue.length === 0 && st.creeps.length === 0) {
      if (st.waveIndex >= stage.waves.length) {
        triggerGameOver(api, st, true);
        return { skipDefaultUpdate: true };
      }
      st.betweenWaves = true;
      st.waveCountdown = 12.0;
      st.waveCountdownMax = 12.0;
      var clearBonus = 20 + st.waveIndex * 6;
      st.gold += clearBonus;
      st.totalGoldEarned += clearBonus;
      api.addFloatingText(NS.WORLD_W / 2, 130, 'Wave Clear +' + clearBonus + 'g', '#86efac', 1.1);
      playSfx(api, 'gold', 120);
    }

    NS.syncHud(api);
    return { skipDefaultUpdate: true };
  }

  exports.onMapStart = onMapStart;
  exports.onRestoreMatch = onRestoreMatch;
  exports.onUpdate = onUpdate;
})();
`;

  const inputJs = `// ============================================================
// Sunlit Kingdom Pass - 03 TD Input & HUD Command Handlers
// ============================================================
(function () {
  var root = typeof globalThis !== 'undefined' ? globalThis : window;
  var NS = (root.__tdKingdom = root.__tdKingdom || {});

  function findPadAt(st, wx, wy) {
    for (var i = 0; i < st.pads.length; i++) {
      var p = st.pads[i];
      if (Math.hypot(wx - p.x, wy - p.y) <= (NS.PAD_RADIUS || 30) + 6) {
        return p;
      }
    }
    return null;
  }

  function findActivePortalAt(st, wx, wy) {
    var active = st.activeLanes || [];
    for (var i = 0; i < active.length; i++) {
      var key = active[i];
      var portal = NS.PORTALS[key];
      if (!portal) continue;
      if (Math.hypot(wx - portal.x, wy - portal.y) <= 36) {
        return key;
      }
    }
    return null;
  }

  function getRadialButtons(st, pad) {
    if (!pad) return [];
    var R = 64;
    var btnR = 23;
    var btns = [];
    function clampBtn(ox, oy, spec) {
      var bx = Math.max(btnR + 8, Math.min(NS.WORLD_W - btnR - 8, pad.x + ox));
      var by = Math.max(btnR + 8, Math.min(NS.WORLD_H - btnR - 8, pad.y + oy));
      btns.push({
        cmd: spec.cmd,
        x: bx,
        y: by,
        r: btnR,
        icon: spec.icon,
        label: spec.label,
        badge: spec.badge || '',
        affordable: spec.affordable !== false,
        ringColor: spec.ringColor || '#d5b470',
      });
    }
    if (!pad.tower) {
      var defs = [
        { fam: 'arrow', ox: -48, oy: -46, ring: '#facc15' },
        { fam: 'cannon', ox: 48, oy: -46, ring: '#fb923c' },
        { fam: 'ice', ox: -48, oy: 46, ring: '#38bdf8' },
        { fam: 'barracks', ox: 48, oy: 46, ring: '#4ade80' },
      ];
      for (var i = 0; i < defs.length; i++) {
        var d = defs[i];
        var fam = NS.TOWERS[d.fam];
        var t1 = fam.tiers['1'];
        clampBtn(d.ox, d.oy, {
          cmd: 'build_' + d.fam,
          icon: fam.icon,
          label: fam.shortLabel,
          badge: t1.cost + 'g',
          affordable: st.gold >= t1.cost,
          ringColor: d.ring,
        });
      }
      return btns;
    }

    var tw = pad.tower;
    var fDef = NS.TOWERS[tw.family];
    if (tw.tier === '1' || tw.tier === '2') {
      var nxt = tw.tier === '1' ? '2' : '3';
      var nSpec = fDef.tiers[nxt];
      clampBtn(0, -R, {
        cmd: 'upgrade_' + nxt,
        icon: 'td_ico_upgrade',
        label: 'Up ' + nxt,
        badge: nSpec.cost + 'g',
        affordable: st.gold >= nSpec.cost,
        ringColor: '#fde08a',
      });
    } else if (tw.tier === '3') {
      var aSpec = fDef.tiers['4a'];
      var bSpec = fDef.tiers['4b'];
      clampBtn(-44, -52, {
        cmd: 'upgrade_4a',
        icon: aSpec.icon || 'td_ico_upgrade',
        label: aSpec.name.split(' ')[0],
        badge: aSpec.cost + 'g',
        affordable: st.gold >= aSpec.cost,
        ringColor: '#38bdf8',
      });
      clampBtn(44, -52, {
        cmd: 'upgrade_4b',
        icon: bSpec.icon || 'td_ico_upgrade',
        label: bSpec.name.split(' ')[0],
        badge: bSpec.cost + 'g',
        affordable: st.gold >= bSpec.cost,
        ringColor: '#c084fc',
      });
    }
    if (tw.family === 'barracks') {
      clampBtn(-R, 0, {
        cmd: 'rally',
        icon: 'td_ico_rally',
        label: st.rallyMode ? 'Road!' : 'Rally',
        badge: '',
        affordable: true,
        ringColor: st.rallyMode ? '#fde08a' : '#4ade80',
      });
    } else {
      clampBtn(-R, 0, {
        cmd: 'cycle_target',
        icon: 'td_ico_sniper',
        label: 'Aim',
        badge: (tw.targetMode || 'first').slice(0, 3).toUpperCase(),
        affordable: true,
        ringColor: '#94a3b8',
      });
    }
    var refund = Math.round((tw.invested || 0) * 0.7);
    clampBtn(0, R, {
      cmd: 'sell',
      icon: 'td_ico_sell',
      label: 'Sell',
      badge: '+' + refund + 'g',
      affordable: true,
      ringColor: '#f87171',
    });
    return btns;
  }

  function findRadialButtonAt(st, pad, wx, wy) {
    var btns = getRadialButtons(st, pad);
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (Math.hypot(wx - b.x, wy - b.y) <= b.r + 4) {
        return b;
      }
    }
    return null;
  }

  NS.getRadialButtons = getRadialButtons;

  function onPointerMove(api, evOrWx, maybeWy) {
    var st = api.state;
    if (!st || !Array.isArray(st.pads)) return;
    var wx = typeof evOrWx === 'object' && evOrWx !== null ? evOrWx.wx : evOrWx;
    var wy = typeof evOrWx === 'object' && evOrWx !== null ? evOrWx.wy : maybeWy;
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
    st.pointerWorldX = wx;
    st.pointerWorldY = wy;
    var selPad = st.selectedPadId ? NS.getPadById(st, st.selectedPadId) : null;
    if (selPad && !st.rallyMode) {
      var rb = findRadialButtonAt(st, selPad, wx, wy);
      st.hoveredRadialCmd = rb ? rb.cmd : null;
    } else {
      st.hoveredRadialCmd = null;
    }
    var pad = findPadAt(st, wx, wy);
    st.hoveredPadId = pad ? pad.id : null;
    st.hoveredPortal = pad ? null : findActivePortalAt(st, wx, wy);
  }

  function onGroundClick(api, wx, wy, button) {
    var st = api.state;
    if (!st || !Array.isArray(st.pads) || st.gameOver) return false;

    // Right-click sets rally point if a barracks is selected, else cancels
    if (button === 2) {
      if (st.selectedPadId) {
        var sp = NS.getPadById(st, st.selectedPadId);
        if (sp && sp.tower && sp.tower.family === 'barracks') {
          NS.setRallyPoint(api, sp.id, wx, wy);
          return true;
        }
      }
      st.rallyMode = false;
      st.selectedPadId = null;
      st.hoveredRadialCmd = null;
      NS.syncHud(api);
      return true;
    }

    if (st.rallyMode && st.selectedPadId) {
      NS.setRallyPoint(api, st.selectedPadId, wx, wy);
      return true;
    }

    // Check radial ring buttons around currently selected pad first
    if (st.selectedPadId) {
      var selPad = NS.getPadById(st, st.selectedPadId);
      if (selPad) {
        var hitBtn = findRadialButtonAt(st, selPad, wx, wy);
        if (hitBtn) {
          executeCommand(api, hitBtn.cmd);
          return true;
        }
      }
    }

    var clicked = findPadAt(st, wx, wy);
    if (clicked) {
      st.selectedPadId = clicked.id;
      st.rallyMode = false;
      st.hoveredRadialCmd = null;
      NS.syncHud(api);
      return true;
    }

    // Click an active spawn portal between waves to call early!
    var clickedPortal = findActivePortalAt(st, wx, wy);
    if (clickedPortal && st.betweenWaves && st.waveIndex < st.totalWaves) {
      NS.callNextWave(api, true);
      return true;
    }

    st.selectedPadId = null;
    st.rallyMode = false;
    st.hoveredRadialCmd = null;
    NS.syncHud(api);
    return true;
  }

  function executeCommand(api, cmdId) {
    var st = api.state;
    if (!st || st.gameOver) return false;
    if (cmdId === 'call_wave') return NS.callNextWave(api, true);
    if (cmdId === 'toggle_speed') return NS.toggleSpeed(api);
    var padId = st.selectedPadId;
    if (!padId) return false;
    if (cmdId.indexOf('build_') === 0) {
      return NS.buildTower(api, padId, cmdId.slice(6));
    }
    if (cmdId.indexOf('upgrade_') === 0) {
      return NS.upgradeTower(api, padId, cmdId.slice(8));
    }
    if (cmdId === 'cycle_target') {
      return NS.cycleTargetMode(api, padId);
    }
    if (cmdId === 'sell') {
      return NS.sellTower(api, padId);
    }
    if (cmdId === 'rally') {
      st.rallyMode = !st.rallyMode;
      NS.syncHud(api);
      return true;
    }
    return false;
  }

  function onHudAction(api, actionId, payload) {
    if (actionId === 'command' || actionId === 'top_action') {
      return executeCommand(api, String(payload || ''));
    }
    return false;
  }

  function onKeyDown(api, key) {
    var st = api.state;
    if (!st || st.gameOver) return false;
    var k = String(key || '').toLowerCase();
    if (k === ' ') {
      NS.callNextWave(api, true);
      return true;
    }
    if (k === 'f') {
      NS.toggleSpeed(api);
      return true;
    }
    if (k === 'escape' && (st.selectedPadId || st.rallyMode)) {
      st.rallyMode = false;
      st.selectedPadId = null;
      NS.syncHud(api);
      return true;
    }
    var pad = st.selectedPadId ? NS.getPadById(st, st.selectedPadId) : null;
    if (!pad) return false;
    if (!pad.tower) {
      if (k === '1') return NS.buildTower(api, pad.id, 'arrow');
      if (k === '2') return NS.buildTower(api, pad.id, 'cannon');
      if (k === '3') return NS.buildTower(api, pad.id, 'ice');
      if (k === '4') return NS.buildTower(api, pad.id, 'barracks');
    } else {
      if (k === 'u') {
        if (pad.tower.tier === '1') return NS.upgradeTower(api, pad.id, '2');
        if (pad.tower.tier === '2') return NS.upgradeTower(api, pad.id, '3');
        if (pad.tower.tier === '3') return NS.upgradeTower(api, pad.id, '4a');
      }
      if (k === 'i' && pad.tower.tier === '3') {
        return NS.upgradeTower(api, pad.id, '4b');
      }
      if (k === 'x') return NS.sellTower(api, pad.id);
      if (k === 't' && pad.tower.family !== 'barracks') {
        return NS.cycleTargetMode(api, pad.id);
      }
      if (k === 'r' && pad.tower.family === 'barracks') {
        st.rallyMode = !st.rallyMode;
        NS.syncHud(api);
        return true;
      }
    }
    return false;
  }

  exports.onPointerMove = onPointerMove;
  exports.onGroundClick = onGroundClick;
  exports.onHudAction = onHudAction;
  exports.onKeyDown = onKeyDown;
})();
`;

  const renderJs = `// ============================================================
// Sunlit Kingdom Pass - 04 TD World & Screen Renderer
// ============================================================
(function () {
  var root = typeof globalThis !== 'undefined' ? globalThis : window;
  var NS = (root.__tdKingdom = root.__tdKingdom || {});

  function strokeLanePath(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  function onRenderWorld(api, ctx, viewW, viewH) {
    var st = api.state;
    if (!st || !Array.isArray(st.pads)) return;

    var camX = api.engine && typeof api.engine.camX === 'number' ? api.engine.camX : NS.WORLD_W / 2;
    var camY = api.engine && typeof api.engine.camY === 'number' ? api.engine.camY : NS.WORLD_H / 2;
    var vW = typeof viewW === 'number' && viewW > 0 ? viewW : NS.WORLD_W;
    var vH = typeof viewH === 'number' && viewH > 0 ? viewH : NS.WORLD_H;

    ctx.save();
    ctx.translate(vW / 2 - camX, vH / 2 - camY);
    try {

    var activeSet = {};
    for (var al = 0; al < (st.activeLanes || []).length; al++) {
      activeSet[st.activeLanes[al]] = true;
    }

    var time = st.elapsed || 0;
    var laneNames = ['north', 'south', 'center'];

    // 1. Smooth sunlit stone roads (layered curb, limestone roadbed, paving center)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Curb border
    ctx.strokeStyle = '#624d33';
    ctx.lineWidth = 58;
    for (var ln1 = 0; ln1 < laneNames.length; ln1++) {
      strokeLanePath(ctx, NS.LANES[laneNames[ln1]]);
    }
    // Base roadbed
    ctx.strokeStyle = '#b9a27b';
    ctx.lineWidth = 48;
    for (var ln2 = 0; ln2 < laneNames.length; ln2++) {
      strokeLanePath(ctx, NS.LANES[laneNames[ln2]]);
    }
    // Sunlit cobblestone center
    ctx.strokeStyle = '#d8c7a6';
    ctx.lineWidth = 34;
    for (var ln3 = 0; ln3 < laneNames.length; ln3++) {
      strokeLanePath(ctx, NS.LANES[laneNames[ln3]]);
    }
    // Subtle cobble seams
    ctx.strokeStyle = 'rgba(138, 114, 78, 0.25)';
    ctx.lineWidth = 24;
    ctx.setLineDash([7, 20]);
    for (var ln4 = 0; ln4 < laneNames.length; ln4++) {
      strokeLanePath(ctx, NS.LANES[laneNames[ln4]]);
    }
    ctx.setLineDash([]);

    // Dim inactive lanes subtly so active routes pop
    ctx.strokeStyle = 'rgba(54, 74, 34, 0.34)';
    ctx.lineWidth = 52;
    for (var lni = 0; lni < laneNames.length; lni++) {
      var lk = laneNames[lni];
      if (!activeSet[lk]) strokeLanePath(ctx, NS.LANES[lk]);
    }

    // Animated directional chevrons on active paths
    for (var ln = 0; ln < laneNames.length; ln++) {
      var laneKey = laneNames[ln];
      if (!activeSet[laneKey]) continue;
      ctx.strokeStyle = 'rgba(255, 244, 205, 0.32)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 20]);
      ctx.lineDashOffset = -time * 28;
      strokeLanePath(ctx, NS.LANES[laneKey]);
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Spawn portals & wooden barricades on inactive lanes
    var canCallEarly = Boolean(st.betweenWaves && st.waveIndex < st.totalWaves);
    var cdRatio = st.waveCountdownMax > 0 ? Math.max(0, Math.min(1, st.waveCountdown / st.waveCountdownMax)) : 0;
    for (var pn = 0; pn < laneNames.length; pn++) {
      var pKey = laneNames[pn];
      var portal = NS.PORTALS[pKey];
      if (activeSet[pKey]) {
        var isHovPortal = st.hoveredPortal === pKey;
        // Pulsing arcane swirl ring under portal
        ctx.save();
        var pulse = 0.55 + 0.45 * Math.sin(time * 4.5 + pn);
        ctx.fillStyle = isHovPortal
          ? 'rgba(253, 224, 138, 0.32)'
          : 'rgba(192, 132, 252, ' + (0.18 + pulse * 0.14).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(portal.x, portal.y + 8, 28 + pulse * 4, 14 + pulse * 2, 0, 0, Math.PI * 2);
        ctx.fill();
        if (canCallEarly) {
          ctx.strokeStyle = isHovPortal ? '#fde08a' : 'rgba(253, 224, 138, 0.85)';
          ctx.lineWidth = isHovPortal ? 4 : 3;
          ctx.beginPath();
          ctx.arc(portal.x, portal.y - 4, 31, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cdRatio));
          ctx.stroke();
        }
        ctx.restore();
        api.drawSprite(ctx, 'td_portal_spawn', portal.x, portal.y - 6, 48, 56, true);
        if (canCallEarly && isHovPortal) {
          ctx.save();
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(24, 16, 12, 0.86)';
          ctx.fillRect(portal.x - 28, portal.y - 48, 56, 16);
          ctx.fillStyle = '#fde08a';
          ctx.fillText('CALL WAVE', portal.x, portal.y - 36);
          ctx.restore();
        }
      } else {
        api.drawSprite(ctx, 'td_barricade', portal.x + 18, portal.y, 56, 44, true);
      }
    }

    // 3. Kingdom Gate on east exit + waving pennants + leak flash
    if (st.gateFlashTimer > 0) {
      ctx.save();
      var ga = Math.min(1, st.gateFlashTimer / 0.55);
      ctx.fillStyle = 'rgba(239, 68, 68, ' + (ga * 0.45).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(NS.GATE.x, NS.GATE.y - 6, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    api.drawSprite(ctx, 'td_gate_kingdom', NS.GATE.x, NS.GATE.y - 14, 84, 104, true);
    // Waving royal banners atop gate turrets
    var bannerWave = Math.sin(time * 5.2) * 3;
    ctx.save();
    var bxOffsets = [-22, 22];
    for (var bf = 0; bf < bxOffsets.length; bf++) {
      var fx0 = NS.GATE.x + bxOffsets[bf];
      var fy0 = NS.GATE.y - 62;
      ctx.fillStyle = '#5c4128';
      ctx.fillRect(fx0 - 1, fy0 - 10, 2, 12);
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(fx0 + 1, fy0 - 10);
      ctx.lineTo(fx0 + 13, fy0 - 7 + bannerWave * 0.5);
      ctx.lineTo(fx0 + 1, fy0 - 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fde08a';
      ctx.fillRect(fx0 + 3, fy0 - 7, 3, 2);
    }
    ctx.restore();

    // 4. Concrete build pads + range preview ring
    var selPad = st.selectedPadId ? NS.getPadById(st, st.selectedPadId) : null;
    if (selPad) {
      var r = 165;
      var col = 'rgba(253, 224, 138, 0.14)';
      var stroke = 'rgba(253, 224, 138, 0.72)';
      if (selPad.tower) {
        var sp = NS.TOWERS[selPad.tower.family].tiers[selPad.tower.tier];
        r = sp.range;
        if (selPad.tower.family === 'ice') {
          col = 'rgba(125, 211, 252, 0.14)';
          stroke = 'rgba(125, 211, 252, 0.78)';
        } else if (selPad.tower.family === 'barracks') {
          col = 'rgba(134, 239, 172, 0.13)';
          stroke = 'rgba(134, 239, 172, 0.78)';
        }
      }
      ctx.save();
      ctx.fillStyle = col;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(selPad.x, selPad.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (var i = 0; i < st.pads.length; i++) {
      var pad = st.pads[i];
      var isSel = pad.id === st.selectedPadId;
      var isHov = pad.id === st.hoveredPadId;

      api.drawSprite(ctx, 'td_pad_concrete', pad.x, pad.y, 56, 56, true);

      if (!pad.tower) {
        // Subtle buildable + emblem on empty stone pad
        ctx.save();
        ctx.fillStyle = isSel || isHov ? 'rgba(253, 224, 138, 0.92)' : 'rgba(255, 244, 214, 0.55)';
        ctx.fillRect(pad.x - 8, pad.y - 2, 16, 4);
        ctx.fillRect(pad.x - 2, pad.y - 8, 4, 16);
        ctx.restore();
      }

      if (isSel || isHov) {
        ctx.save();
        ctx.strokeStyle = isSel ? '#fbbf24' : 'rgba(255, 245, 219, 0.75)';
        ctx.lineWidth = isSel ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, 31, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (pad.tower) {
        var tw = pad.tower;
        var tSpec = NS.TOWERS[tw.family].tiers[tw.tier];
        var recoilLift = tw.recoilTimer > 0 ? Math.sin((tw.recoilTimer / 0.14) * Math.PI) * 3.5 : 0;
        api.drawSprite(ctx, tSpec.sprite, pad.x, pad.y - 12 - recoilLift, 56, 68, true);

        // Muzzle flash on recent fire
        if (tw.muzzleTimer > 0 && tw.family !== 'barracks') {
          var ma = Math.max(0, tw.muzzleTimer / 0.16);
          var mx = pad.x + Math.cos(tw.lastShotAngle || 0) * 14;
          var my = pad.y - 24 + Math.sin(tw.lastShotAngle || 0) * 10;
          ctx.save();
          ctx.fillStyle =
            tw.family === 'ice'
              ? 'rgba(125, 211, 252, ' + (ma * 0.85).toFixed(2) + ')'
              : tw.family === 'cannon'
                ? 'rgba(251, 146, 60, ' + (ma * 0.92).toFixed(2) + ')'
                : 'rgba(254, 240, 138, ' + (ma * 0.85).toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(mx, my, tw.family === 'cannon' ? 11 * ma + 3 : 6 * ma + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Tier pips
        var pipCount = tw.tier === '4a' || tw.tier === '4b' ? 4 : Number(tw.tier) || 1;
        for (var pi = 0; pi < pipCount; pi++) {
          ctx.fillStyle = pipCount === 4 ? '#38bdf8' : '#fbbf24';
          ctx.fillRect(pad.x - (pipCount * 7) / 2 + pi * 7 + 1, pad.y + 20, 5, 4);
        }

        // Barracks respawn arc when any soldier is dead
        if (tw.family === 'barracks') {
          var bestRespawn = 0;
          var bestMax = 0;
          for (var rs = 0; rs < st.soldiers.length; rs++) {
            var rSol = st.soldiers[rs];
            if (rSol.padId === pad.id && rSol.dead) {
              if (!bestMax || rSol.respawnTimer < bestRespawn) {
                bestRespawn = rSol.respawnTimer;
                bestMax = rSol.respawnTime || 7;
              }
            }
          }
          if (bestMax > 0) {
            var frac = Math.max(0, Math.min(1, 1 - bestRespawn / bestMax));
            ctx.save();
            ctx.strokeStyle = 'rgba(20, 16, 12, 0.7)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(pad.x, pad.y, 26, -Math.PI / 2, Math.PI * 1.5);
            ctx.stroke();
            ctx.strokeStyle = '#4ade80';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(pad.x, pad.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Selected tower target priority badge
        if (isSel && tw.family !== 'barracks' && tw.targetMode && tw.targetMode !== 'first') {
          ctx.save();
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(18, 12, 10, 0.85)';
          ctx.fillRect(pad.x - 18, pad.y - 49, 36, 13);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillText(tw.targetMode.toUpperCase(), pad.x, pad.y - 39);
          ctx.restore();
        }

        // Barracks rally flag
        if (isSel && tw.family === 'barracks' && tw.rally) {
          var rf = tw.rally;
          ctx.save();
          ctx.strokeStyle = 'rgba(134, 239, 172, 0.7)';
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(pad.x, pad.y);
          ctx.lineTo(rf.x, rf.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(rf.x - 1, rf.y - 16, 2, 16);
          ctx.beginPath();
          ctx.moveTo(rf.x + 1, rf.y - 16);
          ctx.lineTo(rf.x + 13, rf.y - 12);
          ctx.lineTo(rf.x + 1, rf.y - 7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 5. Soldiers
    for (var si = 0; si < st.soldiers.length; si++) {
      var s = st.soldiers[si];
      if (s.dead) continue;
      var sKey = Math.floor(s.anim) % 2 === 1 ? s.sprite + '_2' : s.sprite;
      ctx.save();
      if (s.facing < 0) {
        ctx.translate(s.x, s.y);
        ctx.scale(-1, 1);
        api.drawSprite(ctx, sKey, 0, -4, 30, 34, true);
      } else {
        api.drawSprite(ctx, sKey, s.x, s.y - 4, 30, 34, true);
      }
      ctx.restore();
      if (s.hp < s.maxHp) {
        ctx.fillStyle = '#1b1410';
        ctx.fillRect(s.x - 11, s.y - 24, 22, 4);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(s.x - 10, s.y - 23, Math.round(20 * Math.max(0, s.hp / s.maxHp)), 2);
      }
    }

    // 6. Creeps (Y-sorted so southern creeps overlap cleanly)
    var sortedCreeps = st.creeps.slice().sort(function (a, b) {
      return a.y - b.y;
    });
    for (var ci = 0; ci < sortedCreeps.length; ci++) {
      var c = sortedCreeps[ci];
      var frameKey = Math.floor(c.anim) % 2 === 1 ? c.sprite + '_2' : c.sprite;
      var sz = c.isBoss ? 56 : c.radius >= 18 ? 40 : 32;

      // Ground shadow
      ctx.fillStyle = 'rgba(18, 12, 8, 0.35)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 8, c.radius * 0.8, c.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      if (c.facing < 0) {
        ctx.translate(c.x, c.y);
        ctx.scale(-1, 1);
        api.drawSprite(ctx, frameKey, 0, -4, sz, sz, true);
      } else {
        api.drawSprite(ctx, frameKey, c.x, c.y - 4, sz, sz, true);
      }
      ctx.restore();

      if (c.freezeTimer > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(c.x, c.y - 4, c.radius + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (c.slowTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.82)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y + 6, c.radius * 0.9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Stun stars orbiting above head
      if (c.stunTimer > 0) {
        ctx.save();
        ctx.fillStyle = '#fde08a';
        for (var stn = 0; stn < 3; stn++) {
          var sa = time * 8 + (stn * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(c.x + Math.cos(sa) * 10, c.y - sz * 0.52 - 11 + Math.sin(sa) * 3, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // HP bar + armor shield badge for heavily armored creeps
      var bw = c.isBoss ? 52 : 26;
      var bhY = Math.round(c.y - sz * 0.58 - 6);
      var pct = Math.max(0, Math.min(1, c.hp / c.maxHp));
      ctx.fillStyle = '#140f0c';
      ctx.fillRect(Math.round(c.x - bw / 2), bhY, bw, 5);
      ctx.fillStyle = pct > 0.55 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#f87171';
      ctx.fillRect(Math.round(c.x - bw / 2 + 1), bhY + 1, Math.round((bw - 2) * pct), 3);
      if ((c.armor || 0) >= 8) {
        var shx = Math.round(c.x - bw / 2 - 5);
        var shy = bhY + 2;
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(shx, shy - 4);
        ctx.lineTo(shx + 4, shy - 2);
        ctx.lineTo(shx + 3, shy + 3);
        ctx.lineTo(shx, shy + 5);
        ctx.lineTo(shx - 3, shy + 3);
        ctx.lineTo(shx - 4, shy - 2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 7. Projectiles
    for (var pr = 0; pr < st.projectiles.length; pr++) {
      var p = st.projectiles[pr];
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.angle !== undefined && p.kind !== 'cannon') ctx.rotate(p.angle);
      var pw = p.kind === 'cannon' ? 18 : p.kind === 'sniper' || p.kind === 'lance' ? 24 : 20;
      var ph = p.kind === 'cannon' ? 18 : 12;
      api.drawSprite(ctx, p.sprite, 0, 0, pw, ph, true);
      ctx.restore();
    }

    // 8. Combat FX
    for (var fi = 0; fi < st.fx.length; fi++) {
      var fx = st.fx[fi];
      var a = Math.max(0, fx.life / fx.maxLife);
      ctx.save();
      if (fx.kind === 'boom') {
        ctx.fillStyle = 'rgba(251, 146, 60, ' + (a * 0.42).toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(253, 224, 138, ' + (a * 0.85).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r * (1.05 - a * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (fx.kind === 'blizzard' || fx.kind === 'freeze') {
        ctx.fillStyle = 'rgba(125, 211, 252, ' + (a * 0.35).toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(224, 242, 254, ' + (a * 0.8).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (fx.kind === 'cleave') {
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + (a * 0.75).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r * (0.7 + (1 - a) * 0.3), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'tracer') {
        ctx.strokeStyle = 'rgba(254, 249, 195, ' + (a * 0.92).toFixed(2) + ')';
        ctx.lineWidth = 2.5 * a + 0.8;
        ctx.beginPath();
        ctx.moveTo(fx.sx, fx.sy);
        ctx.lineTo(fx.tx, fx.ty);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 9. Radial tower build / upgrade / sell ring on selected pad
    if (selPad && !st.rallyMode && !st.gameOver && typeof NS.getRadialButtons === 'function') {
      var radialBtns = NS.getRadialButtons(st, selPad);
      if (radialBtns.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 138, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(selPad.x, selPad.y, 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        for (var rbi = 0; rbi < radialBtns.length; rbi++) {
          var rb = radialBtns[rbi];
          var isRbHov = st.hoveredRadialCmd === rb.cmd;
          ctx.save();
          ctx.globalAlpha = rb.affordable ? 1 : 0.62;
          ctx.fillStyle = isRbHov ? 'rgba(54, 40, 26, 0.96)' : 'rgba(26, 19, 14, 0.92)';
          ctx.beginPath();
          ctx.arc(rb.x, rb.y, rb.r + (isRbHov ? 2 : 0), 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = !rb.affordable ? '#7f1d1d' : isRbHov ? '#fff5db' : rb.ringColor;
          ctx.lineWidth = isRbHov ? 3 : 2;
          ctx.stroke();

          if (rb.icon) {
            api.drawSprite(ctx, rb.icon, rb.x, rb.y - 3, 26, 26, true);
          }

          if (rb.badge) {
            ctx.fillStyle = 'rgba(18, 12, 10, 0.95)';
            ctx.fillRect(rb.x - 20, rb.y + rb.r - 9, 40, 14);
            ctx.strokeStyle = !rb.affordable ? '#ef4444' : '#a98b5b';
            ctx.lineWidth = 1;
            ctx.strokeRect(rb.x - 20, rb.y + rb.r - 9, 40, 14);
            ctx.font = 'bold 9.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = !rb.affordable ? '#fca5a5' : rb.cmd === 'sell' ? '#86efac' : '#fde08a';
            ctx.fillText(rb.badge, rb.x, rb.y + rb.r + 1.5);
          }

          if (isRbHov && rb.label) {
            ctx.font = 'bold 9.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(18, 12, 10, 0.94)';
            ctx.fillRect(rb.x - 28, rb.y - rb.r - 17, 56, 14);
            ctx.fillStyle = '#fff5db';
            ctx.fillText(rb.label, rb.x, rb.y - rb.r - 6.5);
          }
          ctx.restore();
        }
      }
    }
    } finally {
      ctx.restore();
    }
  }

  function onRenderScreen(api, ctx, viewW, viewH) {
    var st = api.state;
    if (!st) return;

    var bannerVisible = Boolean(st.bannerTimer && st.bannerTimer > 0 && st.bannerText);
    if (bannerVisible) {
      var alpha = Math.min(1, st.bannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 18px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(18, 12, 10, 0.78)';
      ctx.fillRect(viewW / 2 - 150, 18, 300, 36);
      ctx.strokeStyle = '#d5b470';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(viewW / 2 - 150, 18, 300, 36);
      ctx.fillStyle = '#ffe9b3';
      ctx.fillText(st.bannerText, viewW / 2, 42);
      ctx.restore();
    }

    // Siege Golem Boss HP Bar centered near top
    var bosses = [];
    for (var i = 0; i < (st.creeps || []).length; i++) {
      if (st.creeps[i].isBoss && !st.creeps[i].dead) bosses.push(st.creeps[i]);
    }
    if (bosses.length > 0) {
      var totalHp = 0;
      var totalMax = 0;
      for (var b = 0; b < bosses.length; b++) {
        totalHp += Math.max(0, bosses[b].hp);
        totalMax += Math.max(1, bosses[b].maxHp);
      }
      var barW = 280;
      var bx = Math.round(viewW / 2 - barW / 2);
      var by = bannerVisible ? 64 : 18;
      ctx.save();
      ctx.fillStyle = 'rgba(20, 14, 12, 0.88)';
      ctx.fillRect(bx - 10, by - 4, barW + 20, 36);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 10, by - 4, barW + 20, 36);
      ctx.font = 'bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(
        bosses.length > 1 ? 'Siege Golems x' + bosses.length + ' (' + Math.ceil(totalHp) + '/' + totalMax + ')' : 'Siege Golem (' + Math.ceil(totalHp) + '/' + totalMax + ')',
        viewW / 2,
        by + 9
      );
      ctx.fillStyle = '#1f1614';
      ctx.fillRect(bx, by + 15, barW, 10);
      var bPct = Math.max(0, Math.min(1, totalHp / totalMax));
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(bx + 1, by + 16, Math.round((barW - 2) * bPct), 8);
      ctx.restore();
    }

    // Next-wave preview tooltip when hovering an active spawn portal between waves
    if (st.hoveredPortal && st.betweenWaves && st.waveIndex < st.totalWaves) {
      var stage = NS.getStage(st.stageId);
      var waveGroups = stage.waves[st.waveIndex] || [];
      var counts = {};
      var anyForLane = false;
      for (var wg = 0; wg < waveGroups.length; wg++) {
        var grp = waveGroups[wg];
        if (grp.lane === st.hoveredPortal) {
          counts[grp.type] = (counts[grp.type] || 0) + grp.count;
          anyForLane = true;
        }
      }
      if (!anyForLane) {
        for (var wg2 = 0; wg2 < waveGroups.length; wg2++) {
          var grp2 = waveGroups[wg2];
          counts[grp2.type] = (counts[grp2.type] || 0) + grp2.count;
        }
      }
      var lines = [];
      var keys = Object.keys(counts);
      for (var ki = 0; ki < keys.length; ki++) {
        var def = NS.CREEPS[keys[ki]];
        lines.push((def ? def.name : keys[ki]) + ' x' + counts[keys[ki]]);
      }
      var earlyBonus = st.waveIndex > 0 ? Math.max(5, Math.round(st.waveCountdown * 3)) : 0;
      var portal = NS.PORTALS[st.hoveredPortal] || { x: 100, y: 200 };
      var screenPt =
        api && typeof api.worldToScreen === 'function'
          ? api.worldToScreen(portal.x, portal.y, viewW, viewH)
          : { x: portal.x * (viewW / NS.WORLD_W), y: portal.y * (viewH / NS.WORLD_H) };
      var tx = Math.min(viewW - 190, Math.max(12, Math.round(screenPt.x + 36)));
      var ty = Math.min(viewH - 120, Math.max(54, Math.round(screenPt.y - 36)));
      var th = 34 + lines.length * 14 + (earlyBonus > 0 ? 15 : 0);

      ctx.save();
      ctx.fillStyle = 'rgba(20, 14, 12, 0.92)';
      ctx.fillRect(tx, ty, 178, th);
      ctx.strokeStyle = '#d5b470';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, ty, 178, th);
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('Wave ' + (st.waveIndex + 1) + ' (' + portal.label + ')', tx + 8, ty + 16);
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#f5ebd1';
      for (var li = 0; li < lines.length; li++) {
        ctx.fillText(lines[li], tx + 8, ty + 32 + li * 14);
      }
      if (earlyBonus > 0) {
        ctx.fillStyle = '#86efac';
        ctx.fillText('Click portal: +' + earlyBonus + 'g early', tx + 8, ty + 32 + lines.length * 14 + 2);
      }
      ctx.restore();
    }
  }

  function onRenderMinimap(api, ctx, width, height, worldW, worldH) {
    var st = api.state;
    if (!st) return;
    var ww = worldW || NS.WORLD_W || 1600;
    var wh = worldH || NS.WORLD_H || 960;
    var sx = width / ww;
    var sy = height / wh;

    // 1. Meadow background
    ctx.save();
    ctx.fillStyle = '#3d6628';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#30521f';
    ctx.fillRect(0, 0, width, 10);
    ctx.fillRect(0, height - 10, width, 10);

    // 2. Curved stone lanes
    var activeSet = {};
    for (var al = 0; al < (st.activeLanes || []).length; al++) {
      activeSet[st.activeLanes[al]] = true;
    }
    var laneNames = ['north', 'south', 'center'];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var ln = 0; ln < laneNames.length; ln++) {
      var lk = laneNames[ln];
      var pts = NS.LANES[lk];
      ctx.strokeStyle = activeSet[lk] ? '#c8b48e' : '#6c6854';
      ctx.lineWidth = Math.max(4, Math.round(42 * sy));
      ctx.beginPath();
      ctx.moveTo(pts[0].x * sx, pts[0].y * sy);
      for (var wp = 1; wp < pts.length; wp++) ctx.lineTo(pts[wp].x * sx, pts[wp].y * sy);
      ctx.stroke();

      var portal = NS.PORTALS[lk];
      if (activeSet[lk]) {
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.arc(portal.x * sx, portal.y * sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect((portal.x + 12) * sx - 2, portal.y * sy - 4, 4, 8);
      }
    }

    // 3. Kingdom Gate
    ctx.fillStyle = st.gateFlashTimer > 0 ? '#ef4444' : '#fbbf24';
    ctx.fillRect(NS.GATE.x * sx - 4, NS.GATE.y * sy - 6, 8, 12);
    ctx.strokeStyle = '#1c140e';
    ctx.lineWidth = 1;
    ctx.strokeRect(NS.GATE.x * sx - 4, NS.GATE.y * sy - 6, 8, 12);

    // 4. Pads & Towers colored by family
    var famColor = {
      arrow: '#facc15',
      cannon: '#fb923c',
      ice: '#38bdf8',
      barracks: '#4ade80',
    };
    for (var i = 0; i < (st.pads || []).length; i++) {
      var pad = st.pads[i];
      var px = pad.x * sx;
      var py = pad.y * sy;
      ctx.fillStyle = pad.tower ? famColor[pad.tower.family] || '#fde08a' : '#9ca3af';
      ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      if (pad.id === st.selectedPadId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px - 4, py - 4, 8, 8);
      }
    }

    // 5. Creeps & Siege Golem bosses
    var pulse = 0.5 + 0.5 * Math.sin((st.elapsed || 0) * 6);
    for (var ci = 0; ci < (st.creeps || []).length; ci++) {
      var cr = st.creeps[ci];
      if (cr.dead) continue;
      ctx.fillStyle = cr.isBoss ? '#f97316' : '#ef4444';
      ctx.beginPath();
      ctx.arc(cr.x * sx, cr.y * sy, cr.isBoss ? 3.5 + pulse : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  exports.onRenderWorld = onRenderWorld;
  exports.onRenderScreen = onRenderScreen;
  exports.onRenderMinimap = onRenderMinimap;
})();
`;

  return {
    '01_td_data.js': dataJs,
    '02_td_sim.js': simJs,
    '03_td_input.js': inputJs,
    '04_td_render.js': renderJs,
  };
}

async function main() {
  // Verify pad clearances before writing
  let minLaneD = Infinity;
  let minPadD = Infinity;
  for (let i = 0; i < PADS.length; i++) {
    const p = PADS[i];
    const ld = minDistToAnyLane(p.x, p.y);
    if (ld < minLaneD) minLaneD = ld;
    if (ld < 42) {
      console.warn(`Pad ${p.id} close to lane: ${ld.toFixed(1)}px`);
    }
    for (let j = i + 1; j < PADS.length; j++) {
      const q = PADS[j];
      const pd = Math.hypot(p.x - q.x, p.y - q.y);
      if (pd < minPadD) minPadD = pd;
      if (pd < 68) {
        console.warn(`Pads ${p.id} & ${q.id} close: ${pd.toFixed(1)}px`);
      }
    }
  }
  console.log(`Pad checks: min lane dist=${minLaneD.toFixed(1)}px, min pad-pad dist=${minPadD.toFixed(1)}px`);

  const atlasJsonPath = path.resolve(process.cwd(), 'assets/td-sprite-collection.json');
  const atlasPngPath = path.resolve(process.cwd(), 'assets/td-sprite-collection.png');
  const atlasLayout = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf8'));
  const atlasPng = fs.readFileSync(atlasPngPath);
  const atlasImageDataUrl = `data:image/png;base64,${atlasPng.toString('base64')}`;

  const scripts = buildScripts();
  const zip = new JSZip();
  for (const [name, content] of Object.entries(scripts)) {
    zip.file(name, content);
  }
  const zipB64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
  const scriptsZip = `data:application/zip;base64,${zipB64}`;

  const { terrainRows, propsRows, debrisRows } = buildTerrainAndProps();

  const tdMap = {
    version: 1,
    id: 'sunlit-kingdom-pass',
    name: 'Sunlit Kingdom Pass',
    description:
      '5-stage valley tower defense with 4 upgradable towers (Arrow, Cannon, Ice Mage, Barracks), branching Tier 4 specialties, and 3 converging lanes.',
    thumbSprite: 'td-thumb',
    closedRegions: false,
    closedRegionsCheck: false,
    world: {
      cellSize: CELL_SIZE,
      tilesX: TILES_X,
      tilesY: TILES_Y,
    },
    settings: {
      gameSpeedMultiplier: 1,
      initialMatchTime: 0,
      initialWaveTimer: 9999,
      initialHeroGold: 240,
      startingHeroLevel: 1,
      passiveGoldAmount: 0,
      passiveGoldInterval: 10,
      shopInteractRange: 1,
      maxHeroItems: 0,
      recallDuration: 3,
      respawnTimeScale: 1,
      goldMineCaptureTime: 3.2,
      goldMineCooldown: 9999,
      goldMineBonusGold: 0,
      goldMineBonusXp: 0,
      towerMaxHp: 2200,
      towerAd: 0,
      towerArmor: 4,
      towerAttackRange: 180,
      cameraMode: 'moba',
      mirrorAxis: 'diagonal_point',
      allowMouseMove: false,
      allowWasdMove: false,
      gravityEnabled: false,
      gravityStrength: 980,
      jumpImpulse: 420,
      fogOfWar: false,
      fogAutotileSetId: 'fog_auto',
      editGame: false,
    },
    goldMine: {
      captureRadius: 0,
      ringRadius: 0,
    },
    lane: {
      start: { x: LANES.center[0].x, y: LANES.center[0].y },
      end: { x: KINGDOM_GATE.x, y: KINGDOM_GATE.y },
      halfWidth: 400,
    },
    buildings: {
      fountains: {
        blue: { x: KINGDOM_GATE.x, y: KINGDOM_GATE.y, radius: 40, pathfindingRadius: 20, deleted: true },
        red: { x: LANES.center[0].x, y: LANES.center[0].y, radius: 40, pathfindingRadius: 20, deleted: true },
      },
      forges: {
        blue: { x: KINGDOM_GATE.x, y: KINGDOM_GATE.y, radius: 24, deleted: true },
        red: { x: LANES.center[0].x, y: LANES.center[0].y, radius: 24, deleted: true },
      },
      towers: {
        blue: { x: KINGDOM_GATE.x, y: KINGDOM_GATE.y, radius: 24, deleted: true },
        red: { x: LANES.center[0].x, y: LANES.center[0].y, radius: 24, deleted: true },
      },
      landmarks: [],
    },
    propDrawSizes: {
      roPine: { width: 44, height: 56 },
      roTree: { width: 48, height: 54 },
      roBoulder: { width: 38, height: 34 },
      roBush: { width: 30, height: 26 },
      roRuin: { width: 42, height: 40 },
    },
    terrainLegend: [
      { character: 'g', id: 'grass0', pattern: 'random', variants: ['grass1', 'grass2', 'grass3', 'grass4'] },
      { character: 's', id: 'stone0', pattern: 'random', variants: ['stone1', 'stone2', 'stone3', 'stone4'] },
    ],
    terrain: terrainRows,
    propsLegend: [
      { character: 'T', id: 'roTree', radius: 18, blocksPathfinding: false },
      { character: 'P', id: 'roPine', radius: 18, blocksPathfinding: false },
      { character: 'B', id: 'roBoulder', radius: 16, blocksPathfinding: false },
      { character: 'R', id: 'roRuin', radius: 20, blocksPathfinding: false },
      { character: 'U', id: 'roBush', radius: 14, blocksPathfinding: false },
    ],
    props: propsRows,
    debrisLegend: [
      { character: 'l', id: 'debrisLeaves', size: 18 },
      { character: 'f', id: 'debrisFlowers', size: 18 },
      { character: 's', id: 'debrisStones', size: 18 },
    ],
    debris: debrisRows,
    camps: [],
    paths: [],
    pathfinding: {
      cellSize: CELL_SIZE,
      laneBoundaryDistance: 2400,
      heroClearance: 16,
      enforceLaneBoundary: false,
    },
    actions: [],
    scriptsZip,
    heroConfigs: {},
    shopItems: [],
    creepTemplates: {},
    minionTemplates: {},
    customUnits: [],
    audioSamples: [],
    soundtrack: { activeSongId: null, autoPlayInGame: false, songs: [] },
    atlasLayout,
    atlasImageDataUrl,
    uiFlow: {
      screens: [
        {
          id: 'choose_stage',
          label: 'Choose Stage',
          category: 'menu',
          scope: 'map',
          componentName: 'StageSelectMenu.tsx',
          phase: 'STAGE_SELECT',
          visible: true,
          x: 590,
          y: 90,
          width: 196,
          height: 86,
          signals: ['start_match_pressed', 'stage_selected', 'difficulty_changed', 'back_pressed'],
          methods: ['open_screen', 'set_difficulty', 'set_stage'],
          params: {
            gamepadScope: 'stage-select',
            defaultStage: 1,
            defaultDifficulty: 'champion',
          },
        },
        {
          id: 'in_game',
          label: 'Tower Defense HUD',
          category: 'gameplay',
          scope: 'map',
          componentName: 'GameHud.tsx',
          phase: 'PLAYING',
          visible: true,
          x: 870,
          y: 165,
          width: 210,
          height: 92,
          signals: ['pause_pressed', 'options_pressed', 'match_ended'],
          methods: ['start_match', 'resume_match', 'restore_match', 'restart_match'],
          params: {
            hudSyncIntervalMs: 80,
            minimapInteractive: true,
            autoPauseOnBlur: true,
          },
        },
        {
          id: 'pause_modal',
          label: 'Pause Menu Modal',
          category: 'modal',
          scope: 'map',
          componentName: 'GameHud.tsx (Pause)',
          phase: 'PAUSED',
          visible: true,
          x: 1185,
          y: 280,
          width: 196,
          height: 86,
          signals: [
            'resume_pressed',
            'restart_pressed',
            'save_pressed',
            'options_pressed',
            'main_menu_pressed',
            'back_to_editor_pressed',
          ],
          methods: ['open_modal', 'close_modal'],
          params: {
            gamepadScope: 'modal',
            closeOnEsc: true,
            pausesSimulation: true,
          },
        },
        {
          id: 'game_over_modal',
          label: 'Game Over Modal',
          category: 'modal',
          scope: 'map',
          componentName: 'GameHud.tsx (End)',
          phase: 'GAME_OVER',
          visible: true,
          x: 1185,
          y: 410,
          width: 196,
          height: 86,
          signals: ['play_again_pressed', 'main_menu_pressed', 'back_to_editor_pressed'],
          methods: ['open_modal', 'close_modal'],
          params: {
            gamepadScope: 'modal',
            closeOnEsc: false,
          },
        },
      ],
      connections: [
        { id: 'conn-choosemap-td', sourceId: 'choose_map', signal: 'map_load', targetId: 'choose_stage', method: 'open_screen', enabled: true },
        {
          id: 'conn-choosestage-start',
          sourceId: 'choose_stage',
          signal: 'start_match_pressed',
          targetId: 'in_game',
          method: 'start_match',
          enabled: true,
          transition: { type: 'dip', durationMs: 550, easing: 'ease_in_out', color: '#000000', holdRatio: 0.15 },
        },
        { id: 'conn-choosestage-back', sourceId: 'choose_stage', signal: 'back_pressed', targetId: 'choose_map', method: 'open_screen', enabled: true, condition: '!isEditorTest' },
        { id: 'conn-choosestage-editor', sourceId: 'choose_stage', signal: 'back_pressed', targetId: 'map_editor', method: 'return_to_editor', enabled: true, condition: 'isEditorTest' },
        { id: 'conn-ingame-pause', sourceId: 'in_game', signal: 'pause_pressed', targetId: 'pause_modal', method: 'open_modal', enabled: true },
        { id: 'conn-ingame-gameover', sourceId: 'in_game', signal: 'match_ended', targetId: 'game_over_modal', method: 'open_modal', enabled: true },
        { id: 'conn-pause-resume', sourceId: 'pause_modal', signal: 'resume_pressed', targetId: 'in_game', method: 'resume_match', enabled: true },
        { id: 'conn-pause-restart', sourceId: 'pause_modal', signal: 'restart_pressed', targetId: 'in_game', method: 'restart_match', enabled: true },
        { id: 'conn-pause-options', sourceId: 'pause_modal', signal: 'options_pressed', targetId: 'options_modal', method: 'open_options', enabled: true },
        { id: 'conn-pause-menu', sourceId: 'pause_modal', signal: 'main_menu_pressed', targetId: 'start_menu', method: 'return_to_menu', enabled: true },
        { id: 'conn-gameover-again', sourceId: 'game_over_modal', signal: 'play_again_pressed', targetId: 'in_game', method: 'restart_match', enabled: true },
        { id: 'conn-gameover-menu', sourceId: 'game_over_modal', signal: 'main_menu_pressed', targetId: 'start_menu', method: 'return_to_menu', enabled: true },
      ],
    },
  };

  const outPath = path.resolve(process.cwd(), 'maps/tdMap.json');
  fs.writeFileSync(outPath, JSON.stringify(tdMap, null, 2) + '\n', 'utf8');
  console.log(`Generated ${outPath} (${Math.round(fs.statSync(outPath).size / 1024)}KB) with ${Object.keys(scripts).length} scripts`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
