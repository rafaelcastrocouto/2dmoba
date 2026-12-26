import type { CreepKind } from '../types';
import type { CreepTemplate, MapData, MinionTemplate } from './types';

/**
 * Neutral zeroed fallback — game-specific unit stats live inside each game JSON
 * (e.g. `games/moba/moba.json` and `games/rts/rts.json` -> `unitsTemplate`).
 */
const NEUTRAL_CREEP_FALLBACK: CreepTemplate = {
  hp: 100,
  ad: 10,
  armor: 0,
  attackSpeed: 1.0,
  attackRange: 48,
  sightRange: 250,
  moveSpeed: 100,
  turnRate: 6.0,
  radius: 16,
  respawnDuration: 30,
  goldReward: 0,
  xpReward: 0,
};

const NEUTRAL_MINION_FALLBACK: MinionTemplate = {
  hp: 100,
  ad: 10,
  armor: 0,
  attackSpeed: 1.0,
  attackRange: 48,
  sightRange: 250,
  moveSpeed: 100,
  turnRate: 6.0,
  radius: 12,
};

export const DEFAULT_CREEP_TEMPLATES: Partial<Record<CreepKind, CreepTemplate>> = {};
export const DEFAULT_MINION_TEMPLATES: Partial<Record<'melee' | 'ranged', MinionTemplate>> = {};

export function getCreepBaseTemplate(
  kind: CreepKind,
  gameData?: Pick<MapData, 'unitsTemplate' | 'creepTemplates'> | null
): CreepTemplate {
  const fromGame = gameData?.unitsTemplate?.creeps?.[kind] ?? gameData?.creepTemplates?.[kind];
  if (!fromGame) return { ...NEUTRAL_CREEP_FALLBACK };
  return { ...NEUTRAL_CREEP_FALLBACK, ...fromGame };
}

export function getMinionBaseTemplate(
  kind: 'melee' | 'ranged',
  gameData?: Pick<MapData, 'unitsTemplate' | 'minionTemplates'> | null
): MinionTemplate {
  const fromGame = gameData?.unitsTemplate?.minions?.[kind] ?? gameData?.minionTemplates?.[kind];
  if (!fromGame) return { ...NEUTRAL_MINION_FALLBACK };
  return { ...NEUTRAL_MINION_FALLBACK, ...fromGame };
}
