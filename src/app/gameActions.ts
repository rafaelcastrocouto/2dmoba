import type { ParticleTargetKind } from './particles';
import type { Point } from './types';

export type MapTriggerType =
  | 'map_start'
  | 'hero_respawn_ready'
  | 'interval'
  | 'unit_spawned'
  | 'unit_destroyed'
  | 'unit_enters_region'
  | 'unit_leaves_region'
  | 'game_time_reached'
  | 'timer_ends'
  | 'tick';

export type RuleUnitKindFilter = 'any' | 'hero' | 'minion' | 'creep' | 'tower';

export interface MapTriggerDef {
  id: string;
  type: MapTriggerType;
  initialDelay?: number;
  seconds?: number;
  unitKind?: RuleUnitKindFilter;
  team?: 'all' | 'blue' | 'red' | 'neutral';
  targetRef?: string;
  regionPathId?: string;
  timerId?: string;
  autoStart?: boolean;
}

export type MapConditionType =
  | 'always'
  | 'team_is'
  | 'unit_matches'
  | 'mine_ready'
  | 'entity_in_region'
  | 'particle_emitting';

export interface MapConditionDef {
  id: string;
  type: MapConditionType;
  team?: 'blue' | 'red' | 'neutral' | 'matching';
  unitKind?: RuleUnitKindFilter;
  targetRef?: string;
  regionPathId?: string;
  particleTargetKind?: ParticleTargetKind;
  particleTargetId?: string;
  particleSubTarget?: string;
  particleExpected?: boolean;
}

export type MapActionType =
  | 'spawn_hero'
  | 'spawn_minion_wave'
  | 'follow_path'
  | 'update_mine_conquest'
  | 'destroy_unit'
  | 'end_match'
  | 'set_region_tiles'
  | 'show_message'
  | 'grant_gold_xp'
  | 'start_timer'
  | 'set_particle_emission';

export interface MapActionDef {
  id: string;
  type: MapActionType;
  team?: 'all' | 'both' | 'blue' | 'red' | 'matching' | 'enemy_of_triggering';
  spawnMode?: 'fountain' | 'path_point' | 'coords';
  pathId?: string;
  pointIndex?: number;
  x?: number;
  y?: number;
  meleeCount?: number;
  rangedCount?: number;
  target?: 'triggering_unit' | 'all_minions';
  captureRadius?: number;
  captureTime?: number;
  cooldown?: number;
  bonusGold?: number;
  bonusXp?: number;
  targetRef?: string;
  unitKind?: RuleUnitKindFilter;
  winner?: 'blue' | 'red' | 'enemy_of_triggering';
  victoryTitle?: string;
  victoryReason?: string;
  defeatTitle?: string;
  defeatReason?: string;
  regionPathId?: string;
  tileId?: string;
  walkability?: 'unchanged' | 'walkable' | 'blocked';
  message?: string;
  gold?: number;
  xp?: number;
  timerId?: string;
  seconds?: number;
  particleTargetKind?: ParticleTargetKind;
  particleTargetId?: string;
  particleSubTarget?: string;
  particleState?: 'on' | 'off' | 'toggle' | 'burst';
  particleBurstCount?: number;
}

export interface MapActionRule {
  id: string;
  name: string;
  enabled: boolean;
  triggers: MapTriggerDef[];
  conditions: MapConditionDef[];
  actions: MapActionDef[];
}

export function createRuleElementId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultTrigger(type: MapTriggerType = 'map_start'): MapTriggerDef {
  const id = createRuleElementId('trig');
  switch (type) {
    case 'interval':
      return { id, type, initialDelay: 2, seconds: 26 };
    case 'tick':
      return { id, type, seconds: 0 };
    case 'unit_spawned':
      return { id, type, unitKind: 'minion' };
    case 'unit_destroyed':
      return { id, type, unitKind: 'tower' };
    case 'unit_enters_region':
    case 'unit_leaves_region':
      return { id, type, unitKind: 'any', team: 'all', regionPathId: '' };
    case 'game_time_reached':
      return { id, type, seconds: 60 };
    case 'timer_ends':
      return { id, type, timerId: 'timer_1', seconds: 15, autoStart: true };
    case 'hero_respawn_ready':
      return { id, type, unitKind: 'hero' };
    default:
      return { id, type };
  }
}

export function createDefaultCondition(type: MapConditionType = 'always'): MapConditionDef {
  const id = createRuleElementId('cond');
  switch (type) {
    case 'team_is':
      return { id, type, team: 'blue' };
    case 'unit_matches':
      return { id, type, unitKind: 'any' };
    case 'entity_in_region':
      return { id, type, team: 'blue', regionPathId: '' };
    case 'particle_emitting':
      return {
        id,
        type,
        particleTargetKind: 'path',
        particleTargetId: '',
        particleSubTarget: '',
        particleExpected: true,
      };
    default:
      return { id, type };
  }
}

export function createDefaultAction(type: MapActionType = 'show_message'): MapActionDef {
  const id = createRuleElementId('act');
  switch (type) {
    case 'spawn_hero':
      return { id, type, team: 'matching', spawnMode: 'fountain' };
    case 'spawn_minion_wave':
      return { id, type, team: 'both', meleeCount: 3, rangedCount: 2, pathId: '' };
    case 'follow_path':
      return { id, type, target: 'triggering_unit', pathId: '' };
    case 'update_mine_conquest':
      return {
        id,
        type,
        captureRadius: 155,
        captureTime: 3.2,
        cooldown: 35,
        bonusGold: 150,
        bonusXp: 80,
      };
    case 'destroy_unit':
      return { id, type, targetRef: '', unitKind: 'any' };
    case 'end_match':
      return {
        id,
        type,
        winner: 'enemy_of_triggering',
        victoryTitle: 'VICTORY',
        victoryReason: 'Rival Citadel shattered!',
        defeatTitle: 'DEFEAT',
        defeatReason: 'Your tower has fallen.',
      };
    case 'set_region_tiles':
      return {
        id,
        type,
        regionPathId: '',
        tileId: 'stone0',
        walkability: 'walkable',
      };
    case 'grant_gold_xp':
      return { id, type, team: 'blue', gold: 100, xp: 50 };
    case 'start_timer':
      return { id, type, timerId: 'timer_1', seconds: 15 };
    case 'set_particle_emission':
      return {
        id,
        type,
        particleTargetKind: 'path',
        particleTargetId: '',
        particleSubTarget: '',
        particleState: 'toggle',
        particleBurstCount: 16,
      };
    default:
      return { id, type, message: 'Trigger executed!' };
  }
}

export function createDefaultGameActionRules(): MapActionRule[] {
  return [
    {
      id: 'rule_hero_spawn',
      name: 'Hero Spawn & Respawn',
      enabled: true,
      triggers: [
        { id: 'trig_hero_start', type: 'map_start' },
        { id: 'trig_hero_respawn', type: 'hero_respawn_ready', unitKind: 'hero' },
      ],
      conditions: [{ id: 'cond_hero_always', type: 'always' }],
      actions: [{ id: 'act_hero_spawn', type: 'spawn_hero', team: 'matching', spawnMode: 'fountain' }],
    },
    {
      id: 'rule_minion_waves',
      name: 'Minion Wave Spawn',
      enabled: true,
      triggers: [{ id: 'trig_minion_wave', type: 'interval', initialDelay: 2, seconds: 26 }],
      conditions: [{ id: 'cond_wave_always', type: 'always' }],
      actions: [
        {
          id: 'act_minion_wave',
          type: 'spawn_minion_wave',
          team: 'both',
          meleeCount: 3,
          rangedCount: 2,
          pathId: '',
        },
      ],
    },
    {
      id: 'rule_minion_follow',
      name: 'Minion Lane Follow',
      enabled: true,
      triggers: [{ id: 'trig_minion_spawned', type: 'unit_spawned', unitKind: 'minion' }],
      conditions: [{ id: 'cond_follow_always', type: 'always' }],
      actions: [{ id: 'act_minion_follow', type: 'follow_path', target: 'triggering_unit', pathId: '' }],
    },
    {
      id: 'rule_mine_conquer',
      name: 'Gold Mine Conquest',
      enabled: true,
      triggers: [{ id: 'trig_mine_tick', type: 'tick', seconds: 0 }],
      conditions: [{ id: 'cond_mine_ready', type: 'mine_ready' }],
      actions: [
        {
          id: 'act_mine_conquest',
          type: 'update_mine_conquest',
          captureRadius: 155,
          captureTime: 3.2,
          cooldown: 35,
          bonusGold: 150,
          bonusXp: 80,
        },
      ],
    },
    {
      id: 'rule_passive_gold',
      name: 'Passive Gold Income',
      enabled: true,
      triggers: [{ id: 'trig_passive_gold', type: 'interval', initialDelay: 1, seconds: 1 }],
      conditions: [{ id: 'cond_passive_gold', type: 'always' }],
      actions: [{ id: 'act_passive_gold', type: 'grant_gold_xp', team: 'all', gold: 2, xp: 0 }],
    },
    {
      id: 'rule_win_condition',
      name: 'Citadel Win Condition',
      enabled: true,
      triggers: [{ id: 'trig_tower_destroyed', type: 'unit_destroyed', unitKind: 'tower' }],
      conditions: [{ id: 'cond_win_always', type: 'always' }],
      actions: [
        {
          id: 'act_end_match',
          type: 'end_match',
          winner: 'enemy_of_triggering',
          victoryTitle: 'VICTORY',
          victoryReason: 'Rival Citadel shattered!',
          defeatTitle: 'DEFEAT',
          defeatReason: 'Your tower has fallen.',
        },
      ],
    },
  ];
}

export function createEmptyGameActionRule(index: number): MapActionRule {
  return {
    id: createRuleElementId('rule'),
    name: `Rule ${index}`,
    enabled: true,
    triggers: [createDefaultTrigger('map_start')],
    conditions: [createDefaultCondition('always')],
    actions: [createDefaultAction('show_message')],
  };
}

export function cloneGameActionRules(rules?: MapActionRule[] | null): MapActionRule[] {
  if (!rules) return [];
  return rules.map((rule) => ({
    id: rule.id,
    name: rule.name,
    enabled: rule.enabled,
    triggers: rule.triggers.map((t) => ({ ...t })),
    conditions: rule.conditions.map((c) => ({ ...c })),
    actions: rule.actions.map((a) => ({ ...a })),
  }));
}

export function actionRulesRequireRegionTriggerCheck(rules?: MapActionRule[] | null): boolean {
  if (!Array.isArray(rules) || rules.length === 0) return false;
  for (const rule of rules) {
    if (!rule?.enabled || !Array.isArray(rule.triggers)) continue;
    for (const trig of rule.triggers) {
      if (trig.type === 'unit_enters_region' || trig.type === 'unit_leaves_region') {
        return true;
      }
    }
  }
  return false;
}

export function actionRulesRequireRegionConditionCheck(rules?: MapActionRule[] | null): boolean {
  if (!Array.isArray(rules) || rules.length === 0) return false;
  for (const rule of rules) {
    if (!rule?.enabled || !Array.isArray(rule.conditions)) continue;
    for (const cond of rule.conditions) {
      if (cond.type === 'entity_in_region') {
        return true;
      }
    }
  }
  return false;
}

export function actionRulesRequireRegionCheck(rules?: MapActionRule[] | null): boolean {
  return (
    actionRulesRequireRegionTriggerCheck(rules) ||
    actionRulesRequireRegionConditionCheck(rules)
  );
}

export function isPointInClosedPolygon(px: number, py: number, pts: Point[]): boolean {
  if (pts.length < 3) return false;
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

export function isValidGameActionRuleArray(raw: unknown): raw is MapActionRule[] {
  if (!Array.isArray(raw)) return false;
  return raw.every((rule) => {
    if (!rule || typeof rule !== 'object') return false;
    const r = rule as Partial<MapActionRule>;
    return (
      typeof r.id === 'string' &&
      typeof r.name === 'string' &&
      typeof r.enabled === 'boolean' &&
      Array.isArray(r.triggers) &&
      r.triggers.every(
        (t) => Boolean(t) && typeof t.id === 'string' && typeof t.type === 'string'
      ) &&
      Array.isArray(r.conditions) &&
      r.conditions.every(
        (c) => Boolean(c) && typeof c.id === 'string' && typeof c.type === 'string'
      ) &&
      Array.isArray(r.actions) &&
      r.actions.every(
        (a) => Boolean(a) && typeof a.id === 'string' && typeof a.type === 'string'
      )
    );
  });
}
