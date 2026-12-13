import type { CreepKind } from '../types';
import type { CreepTemplate, MapData, MinionTemplate } from './types';

export const DEFAULT_CREEP_TEMPLATES: Record<CreepKind, CreepTemplate> = {
  wolf: {
    hp: 240,
    ad: 16,
    armor: 6,
    attackSpeed: 1.25,
    attackRange: 44,
    sightRange: 300,
    moveSpeed: 145,
    turnRate: 8.2,
    radius: 16,
    respawnDuration: 30,
    goldReward: 35,
    xpReward: 45,
  },
  snake: {
    hp: 210,
    ad: 18,
    armor: 4,
    attackSpeed: 1.05,
    attackRange: 62,
    sightRange: 300,
    moveSpeed: 118,
    turnRate: 6.8,
    radius: 15,
    respawnDuration: 30,
    goldReward: 40,
    xpReward: 50,
  },
  lion: {
    hp: 540,
    ad: 30,
    armor: 14,
    attackSpeed: 0.95,
    attackRange: 56,
    sightRange: 300,
    moveSpeed: 132,
    turnRate: 5.0,
    radius: 24,
    respawnDuration: 45,
    goldReward: 95,
    xpReward: 110,
  },
};

export const DEFAULT_MINION_TEMPLATES: Record<'melee' | 'ranged', MinionTemplate> = {
  melee: {
    hp: 200,
    ad: 18,
    armor: 4,
    attackSpeed: 1.2,
    attackRange: 50,
    sightRange: 280,
    moveSpeed: 98,
    turnRate: 6.4,
    radius: 12,
  },
  ranged: {
    hp: 140,
    ad: 22,
    armor: 2,
    attackSpeed: 0.95,
    attackRange: 175,
    sightRange: 280,
    moveSpeed: 94,
    turnRate: 6.8,
    radius: 12,
  },
};

export function getCreepBaseTemplate(
  kind: CreepKind,
  mapData?: Pick<MapData, 'creepTemplates'> | null
): CreepTemplate {
  const base = DEFAULT_CREEP_TEMPLATES[kind];
  const fromMap = mapData?.creepTemplates?.[kind];
  if (!fromMap) return { ...base };
  return { ...base, ...fromMap };
}

export function getMinionBaseTemplate(
  kind: 'melee' | 'ranged',
  mapData?: Pick<MapData, 'minionTemplates'> | null
): MinionTemplate {
  const base = DEFAULT_MINION_TEMPLATES[kind];
  const fromMap = mapData?.minionTemplates?.[kind];
  if (!fromMap) return { ...base };
  return { ...base, ...fromMap };
}
