import { getCachedOptionsPrefs } from '../keybindings';
import {
  emitUiParticleBurst,
  getParticleTargetKey,
  getUiEmitterOverride,
  setUiEmitterOverride,
  type ParticleEmitterConfig,
} from '../particles';
import {
  BLUE_FOUNTAIN,
  CELL_SIZE,
  CLOSED_REGIONS_CHECK,
  CLOSED_REGIONS_TRIGGER_CHECK,
  decodeCustomLayerTiles,
  encodeCustomLayerTilesToAscii,
  getGamePaths,
  getMinionBaseTemplate,
  GOLD_MINE_BONUS_GOLD,
  GOLD_MINE_BONUS_XP,
  GOLD_MINE_CAPTURE_RADIUS,
  GOLD_MINE_CAPTURE_TIME,
  GOLD_MINE_COOLDOWN,
  HAS_CLOSED_REGIONS,
  HERO_CONFIGS,
  HERO_RADIUS,
  MAP_DATA,
  type MapPath,
  MINION_RADIUS,
  RED_FOUNTAIN,
} from '../constants';
import {
  isPointInClosedPolygon,
  type MapActionDef,
  type MapActionRule,
  type MapConditionDef,
  type MapTriggerType,
  type RuleUnitKindFilter,
} from '../gameActions';
import { clamp, dist } from '../pathfinding';
import { sfx } from '../sound';
import type { CombatEntity, HeroId, MinionEntity, Team, UnitLane } from '../types';
import { getTeamSpawnAnchor } from './combat';
import { enemyOf, isCreep, isHero, isMinion, isTower, nextId } from './math';
import type { ActionTriggerContext, EngineInternals } from './types';

export function updateGoldMines(
  engine: EngineInternals,
  dt: number,
  captureRadius = GOLD_MINE_CAPTURE_RADIUS,
  captureTime = GOLD_MINE_CAPTURE_TIME,
  cooldownDuration = GOLD_MINE_COOLDOWN,
  bonusGold = GOLD_MINE_BONUS_GOLD,
  bonusXp = GOLD_MINE_BONUS_XP
): void {
  if (captureRadius <= 0) return;
  engine.mineProximityTimer += dt;
  if (engine.mineProximityTimer >= 0.1) {
    engine.mineProximityTimer %= 0.1;
    const captureRadiusSq = captureRadius * captureRadius;
    for (let i = 0; i < engine.goldMines.length; i++) {
      const mine = engine.goldMines[i];
      const presence = engine.minePresence[i];
      if (!presence) continue;
      presence.blue = false;
      presence.red = false;
      for (const hero of engine.heroes) {
        if (hero.hp <= 0) continue;
        const dx = hero.x - mine.x;
        const dy = hero.y - mine.y;
        if (dx * dx + dy * dy > captureRadiusSq) continue;
        if (hero.team === 'blue') presence.blue = true;
        else presence.red = true;
      }
    }
  }

  for (let i = 0; i < engine.goldMines.length; i++) {
    const mine = engine.goldMines[i];
    if (mine.cooldownTimer > 0) {
      mine.cooldownTimer = Math.max(0, mine.cooldownTimer - dt);
      mine.contested = false;
      mine.progress = 0;
      mine.capturingTeam = null;
      continue;
    }

    const presence = engine.minePresence[i] ?? { blue: false, red: false };
    const { blue: blueNear, red: redNear } = presence;

    if (blueNear && redNear) {
      mine.contested = true;
      continue;
    }

    mine.contested = false;
    const activeTeam: Team | null = blueNear ? 'blue' : redNear ? 'red' : null;
    const safeCaptureTime = Math.max(0.2, captureTime);

    if (activeTeam) {
      if (mine.capturingTeam && mine.capturingTeam !== activeTeam && mine.progress > 0) {
        mine.progress = Math.max(0, mine.progress - (dt / safeCaptureTime) * 1.5);
        if (mine.progress <= 0) {
          mine.capturingTeam = activeTeam;
        }
      } else {
        mine.capturingTeam = activeTeam;
        mine.progress = Math.min(1, mine.progress + dt / safeCaptureTime);
      }

      if (mine.progress >= 1) {
        mine.owner = activeTeam;
        mine.capturingTeam = null;
        mine.progress = 0;
        mine.cooldownTimer = cooldownDuration;

        const hero = engine.heroes.find((h) => h.team === activeTeam);
        if (hero) {
          hero.gold += bonusGold;
          hero.totalGold += bonusGold;
          hero.xp += bonusXp;
          if (hero.isPlayer) sfx.gold();
          engine.addFloatingText(
            mine.x,
            mine.y - 48,
            `+${bonusGold}g CONQUERED!`,
            '#fde047',
            1.15
          );
          engine.addKillFeed(
            `${HERO_CONFIGS[hero.heroId]?.name ?? hero.heroId} conquered a Gold Mine (+${bonusGold}g)!`
          );
        }
        engine.spawnBurst(mine.x, mine.y, '#fbbf24', 18);
      }
    } else if (mine.progress > 0) {
      mine.progress = Math.max(0, mine.progress - dt * 0.35);
      if (mine.progress <= 0) {
        mine.capturingTeam = null;
      }
    }
  }
}

type CachedRegionInfo = {
  path: MapPath;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  currIds: string[];
  currSet: Set<string>;
};

let cachedActionsRef: unknown = null;
let cachedPathsRef: unknown = null;
let cachedActiveRules: MapActionRule[] = [];
let cachedTrackedRegions: CachedRegionInfo[] = [];

function refreshCachedRulesAndRegions(): void {
  const actionsRef = MAP_DATA.actions;
  const pathsRef = MAP_DATA.paths;
  if (actionsRef === cachedActionsRef && pathsRef === cachedPathsRef) return;
  cachedActionsRef = actionsRef;
  cachedPathsRef = pathsRef;
  cachedActiveRules = (actionsRef ?? []).filter((r) => r.enabled);

  if (
    !HAS_CLOSED_REGIONS ||
    !CLOSED_REGIONS_CHECK ||
    !CLOSED_REGIONS_TRIGGER_CHECK ||
    cachedActiveRules.length === 0
  ) {
    cachedTrackedRegions = [];
    return;
  }

  const closedPaths = getGamePaths(MAP_DATA).filter((p) => p.closed && p.points.length >= 3);
  if (closedPaths.length === 0) {
    cachedTrackedRegions = [];
    return;
  }

  const referencedIds = new Set<string>();
  let tracksAnyRegion = false;
  for (const rule of cachedActiveRules) {
    for (const trig of rule.triggers) {
      if (trig.type === 'unit_enters_region' || trig.type === 'unit_leaves_region') {
        if (trig.regionPathId) {
          referencedIds.add(trig.regionPathId);
        } else {
          tracksAnyRegion = true;
        }
      }
    }
  }
  if (!tracksAnyRegion && referencedIds.size === 0) {
    cachedTrackedRegions = [];
    return;
  }

  const chosen = tracksAnyRegion ? closedPaths : closedPaths.filter((p) => referencedIds.has(p.id));
  cachedTrackedRegions = chosen.map((path) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of path.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    return {
      path,
      minX,
      maxX,
      minY,
      maxY,
      currIds: [],
      currSet: new Set<string>(),
    };
  });
}

export function getActiveActionRules(): MapActionRule[] {
  refreshCachedRulesAndRegions();
  return cachedActiveRules;
}

export function hasTrackedActionRegions(): boolean {
  if (!HAS_CLOSED_REGIONS || !CLOSED_REGIONS_CHECK || !CLOSED_REGIONS_TRIGGER_CHECK) return false;
  refreshCachedRulesAndRegions();
  return cachedTrackedRegions.length > 0;
}

const regionEntityLookup = new Map<string, CombatEntity>();

export function beginActionRegionTick(): boolean {
  if (!HAS_CLOSED_REGIONS || !CLOSED_REGIONS_CHECK || !CLOSED_REGIONS_TRIGGER_CHECK) return false;
  refreshCachedRulesAndRegions();
  if (cachedTrackedRegions.length === 0) return false;
  regionEntityLookup.clear();
  for (const region of cachedTrackedRegions) {
    region.currIds.length = 0;
    region.currSet.clear();
  }
  return true;
}

export function trackEntityInActionRegions(ent: CombatEntity): void {
  if (
    !HAS_CLOSED_REGIONS ||
    !CLOSED_REGIONS_CHECK ||
    !CLOSED_REGIONS_TRIGGER_CHECK ||
    ent.hp <= 0 ||
    cachedTrackedRegions.length === 0
  ) {
    return;
  }
  regionEntityLookup.set(ent.id, ent);
  const x = ent.x;
  const y = ent.y;
  for (let i = 0; i < cachedTrackedRegions.length; i++) {
    const region = cachedTrackedRegions[i];
    if (x < region.minX || x > region.maxX || y < region.minY || y > region.maxY) continue;
    if (isPointInClosedPolygon(x, y, region.path.points)) {
      region.currIds.push(ent.id);
      region.currSet.add(ent.id);
    }
  }
}

export function finishActionRegionTick(engine: EngineInternals): void {
  if (
    !HAS_CLOSED_REGIONS ||
    !CLOSED_REGIONS_CHECK ||
    !CLOSED_REGIONS_TRIGGER_CHECK ||
    cachedTrackedRegions.length === 0
  ) {
    return;
  }
  for (let i = 0; i < cachedTrackedRegions.length; i++) {
    const region = cachedTrackedRegions[i];
    const regionId = region.path.id;
    const prevArr = engine.actionRegionOccupancy[regionId];
    const hasPrevRecord = prevArr !== undefined;

    if (hasPrevRecord) {
      // Check for newly entered units
      if (region.currIds.length > 0) {
        const prevSet = new Set(prevArr);
        for (let j = 0; j < region.currIds.length; j++) {
          const id = region.currIds[j];
          if (!prevSet.has(id)) {
            const ent = regionEntityLookup.get(id);
            if (ent) {
              dispatchActionTrigger(engine, 'unit_enters_region', {
                unit: ent,
                team: ent.team === 'blue' || ent.team === 'red' ? ent.team : undefined,
                pathId: regionId,
              });
            }
          }
        }
      }
      // Check for left units
      for (let j = 0; j < prevArr.length; j++) {
        const prevId = prevArr[j];
        if (!region.currSet.has(prevId)) {
          const livingEnt = regionEntityLookup.get(prevId);
          if (livingEnt) {
            dispatchActionTrigger(engine, 'unit_leaves_region', {
              unit: livingEnt,
              team: livingEnt.team === 'blue' || livingEnt.team === 'red' ? livingEnt.team : undefined,
              pathId: regionId,
            });
          }
        }
      }
    }

    engine.actionRegionOccupancy[regionId] = region.currIds.slice();
  }
  regionEntityLookup.clear();
}

export function baselineActionRegionOccupancy(engine: EngineInternals): void {
  if (!HAS_CLOSED_REGIONS || !CLOSED_REGIONS_CHECK || !CLOSED_REGIONS_TRIGGER_CHECK) {
    engine.actionRegionOccupancy = {};
    return;
  }
  refreshCachedRulesAndRegions();
  if (cachedTrackedRegions.length === 0) return;
  beginActionRegionTick();
  for (const h of engine.heroes) trackEntityInActionRegions(h);
  for (const m of engine.minions) trackEntityInActionRegions(m);
  for (const c of engine.creeps) trackEntityInActionRegions(c);
  for (const t of engine.towers) trackEntityInActionRegions(t);
  for (const region of cachedTrackedRegions) {
    engine.actionRegionOccupancy[region.path.id] = region.currIds.slice();
  }
  regionEntityLookup.clear();
}

export function initializeActionTimers(engine: EngineInternals): void {
  engine.actionTimerState = {};
  engine.actionRegionOccupancy = {};
  for (const rule of getActiveActionRules()) {
    for (const trigger of rule.triggers) {
      if (trigger.type === 'interval') {
        const initial = trigger.initialDelay ?? trigger.seconds ?? 26;
        engine.actionTimerState[trigger.id] = Math.max(0, initial);
      } else if (trigger.type === 'tick' && trigger.seconds && trigger.seconds > 0) {
        engine.actionTimerState[trigger.id] = trigger.seconds;
      } else if (
        trigger.type === 'timer_ends' &&
        trigger.autoStart !== false &&
        typeof trigger.seconds === 'number' &&
        trigger.seconds > 0
      ) {
        const timerKey = trigger.timerId?.trim() || trigger.id;
        engine.actionTimerState[`tmr:${timerKey}`] = trigger.seconds;
      }
    }
  }
}

export function updateGameActionRules(
  engine: EngineInternals,
  dt: number,
  evaluateRegions = true
): void {
  const activeRules = getActiveActionRules();
  if (activeRules.length === 0) return;

  // 1. Advance active named/auto-start countdown timers (`tmr:<timerKey>`)
  const activeTimerKeys = Object.keys(engine.actionTimerState).filter((k) =>
    k.startsWith('tmr:')
  );
  const expiredTimerKeys: string[] = [];
  for (const key of activeTimerKeys) {
    const cur = engine.actionTimerState[key];
    if (typeof cur !== 'number' || cur <= 0) continue;
    const next = cur - dt;
    if (next <= 0) {
      delete engine.actionTimerState[key];
      expiredTimerKeys.push(key.slice(4));
    } else {
      engine.actionTimerState[key] = next;
    }
  }

  for (const expiredKey of expiredTimerKeys) {
    for (const rule of activeRules) {
      const matched = rule.triggers.some(
        (t) => t.type === 'timer_ends' && (t.timerId?.trim() || t.id) === expiredKey
      );
      if (matched) {
        executeActionRuleIfMatch(engine, rule, { dt });
      }
    }
  }

  // 2. Evaluate tick, interval, and game_time_reached triggers
  for (const rule of activeRules) {
    for (const trigger of rule.triggers) {
      if (trigger.type === 'tick') {
        if (trigger.seconds && trigger.seconds > 0) {
          const rem = (engine.actionTimerState[trigger.id] ?? trigger.seconds) - dt;
          if (rem <= 0) {
            engine.actionTimerState[trigger.id] = Math.max(0.05, trigger.seconds + rem);
            executeActionRuleIfMatch(engine, rule, { dt: trigger.seconds });
          } else {
            engine.actionTimerState[trigger.id] = rem;
          }
        } else {
          executeActionRuleIfMatch(engine, rule, { dt });
        }
      } else if (trigger.type === 'interval') {
        const fallbackPeriod = Math.max(0.1, trigger.seconds ?? 26);
        const nextRemaining =
          (engine.actionTimerState[trigger.id] ?? trigger.initialDelay ?? fallbackPeriod) - dt;
        if (nextRemaining <= 0) {
          engine.actionTimerState[trigger.id] = fallbackPeriod;
          executeActionRuleIfMatch(engine, rule, { dt });
        } else {
          engine.actionTimerState[trigger.id] = nextRemaining;
        }
      } else if (trigger.type === 'game_time_reached') {
        const gtKey = `gt:${trigger.id}`;
        if (!engine.actionTimerState[gtKey]) {
          const targetSec = Math.max(0, trigger.seconds ?? 60);
          if (engine.matchTime >= targetSec) {
            engine.actionTimerState[gtKey] = 1;
            executeActionRuleIfMatch(engine, rule, { dt });
          }
        }
      }
    }
  }

  // 3. Evaluate unit enters / leaves closed region transitions when not streamed inside entity loops
  if (
    evaluateRegions &&
    HAS_CLOSED_REGIONS &&
    CLOSED_REGIONS_CHECK &&
    CLOSED_REGIONS_TRIGGER_CHECK &&
    hasTrackedActionRegions()
  ) {
    beginActionRegionTick();
    for (const h of engine.heroes) trackEntityInActionRegions(h);
    for (const m of engine.minions) trackEntityInActionRegions(m);
    for (const c of engine.creeps) trackEntityInActionRegions(c);
    for (const t of engine.towers) trackEntityInActionRegions(t);
    finishActionRegionTick(engine);
  }
}

function matchesUnitKindFilter(unit: CombatEntity | undefined, filter?: RuleUnitKindFilter): boolean {
  if (!filter || filter === 'any') return true;
  if (!unit) return false;
  if (filter === 'hero') return isHero(unit);
  if (filter === 'minion') return isMinion(unit);
  if (filter === 'creep') return isCreep(unit);
  if (filter === 'tower') return isTower(unit);
  return false;
}

function matchesTargetRef(unit: CombatEntity | undefined, targetRef?: string): boolean {
  if (!targetRef) return true;
  if (!unit) return false;
  if (unit.id === targetRef) return true;
  if (targetRef === 'tower-blue') return unit.id === 'tower_blue';
  if (targetRef === 'tower-red') return unit.id === 'tower_red';
  if (targetRef.startsWith('camp:')) {
    const campId = targetRef.slice(5);
    return unit.id === campId || unit.id.startsWith(`${campId}_`);
  }
  return false;
}

export function dispatchActionTrigger(
  engine: EngineInternals,
  eventType: MapTriggerType,
  ctx: ActionTriggerContext
): void {
  for (const rule of getActiveActionRules()) {
    const matched = rule.triggers.some((t) => {
      if (t.type !== eventType) return false;
      if (
        (t.type === 'unit_enters_region' || t.type === 'unit_leaves_region') &&
        t.regionPathId &&
        t.regionPathId !== ctx.pathId
      ) {
        return false;
      }
      if (t.team && t.team !== 'all') {
        const unitTeam = ctx.unit?.team ?? ctx.team;
        if (unitTeam !== t.team) return false;
      }
      if (!matchesUnitKindFilter(ctx.unit, t.unitKind)) return false;
      if (!matchesTargetRef(ctx.unit, t.targetRef)) return false;
      return true;
    });
    if (!matched) continue;
    executeActionRuleIfMatch(engine, rule, ctx);
  }
}

function evaluateCondition(
  engine: EngineInternals,
  cond: MapConditionDef,
  ctx: ActionTriggerContext
): boolean {
  switch (cond.type) {
    case 'always':
      return true;
    case 'team_is': {
      const team = ctx.unit?.team ?? ctx.team;
      if (!cond.team || cond.team === 'matching') return Boolean(team);
      return team === cond.team;
    }
    case 'unit_matches':
      return (
        matchesUnitKindFilter(ctx.unit, cond.unitKind) &&
        matchesTargetRef(ctx.unit, cond.targetRef)
      );
    case 'mine_ready':
      return engine.goldMines.some((m) => m.cooldownTimer <= 0 || m.progress > 0);
    case 'entity_in_region': {
      if (!HAS_CLOSED_REGIONS || !CLOSED_REGIONS_CHECK || !cond.regionPathId) return false;
      const region = getGamePaths(MAP_DATA).find(
        (p) => p.closed && p.id === cond.regionPathId && p.points.length >= 3
      );
      if (!region) return false;
      const pool: CombatEntity[] = [...engine.heroes, ...engine.minions, ...engine.creeps];
      return pool.some((e) => {
        if (e.hp <= 0) return false;
        if (cond.team && cond.team !== 'matching' && e.team !== cond.team) return false;
        return isPointInClosedPolygon(e.x, e.y, region.points);
      });
    }
    case 'particle_emitting': {
      const kind = cond.particleTargetKind ?? 'path';
      const targetId = cond.particleTargetId?.trim() ?? '';
      if (!targetId) return false;
      const sub = kind === 'pathPoint' ? Number(cond.particleSubTarget ?? 0) : cond.particleSubTarget;
      const targetKey = getParticleTargetKey(kind, targetId, sub);
      const isUi = kind === 'uiScreen' || kind === 'uiElement';
      const override = isUi ? getUiEmitterOverride(targetKey) : engine.particleEmitterStates[targetKey];
      const baseEnabled = resolveParticleEmitterDefaultEnabled(kind, targetId, cond.particleSubTarget);
      const current = override !== undefined ? override : baseEnabled;
      const expected = cond.particleExpected !== false;
      return current === expected;
    }
    default:
      return true;
  }
}

function executeActionRuleIfMatch(
  engine: EngineInternals,
  rule: MapActionRule,
  ctx: ActionTriggerContext
): void {
  if (!rule.enabled) return;
  if (!rule.conditions.every((cond) => evaluateCondition(engine, cond, ctx))) return;
  for (const action of rule.actions) {
    executeAction(engine, action, ctx);
  }
}

function resolveSpawnCoordinates(
  engine: EngineInternals,
  action: MapActionDef,
  team: Team
): { x: number; y: number; pathId?: string } {
  const mode = action.spawnMode ?? (action.pathId ? 'path_point' : 'fountain');
  if (mode === 'path_point' && action.pathId) {
    const path = getGamePaths(MAP_DATA).find((p) => p.id === action.pathId);
    if (path && path.points.length > 0) {
      const idx = clamp(action.pointIndex ?? 0, 0, path.points.length - 1);
      const pt = path.points[idx];
      const safe = engine.clampWalkable(pt.x, pt.y, HERO_RADIUS);
      return { x: safe.x, y: safe.y, pathId: path.id };
    }
  }
  if (mode === 'coords' && typeof action.x === 'number' && typeof action.y === 'number') {
    const safe = engine.clampWalkable(action.x, action.y, HERO_RADIUS);
    return { x: safe.x, y: safe.y };
  }
  const anchor = getTeamSpawnAnchor(team);
  const safe = engine.clampWalkable(anchor.x, anchor.y, HERO_RADIUS);
  return { x: safe.x, y: safe.y };
}

function getOpposingHeroId(playerHeroId: HeroId): HeroId {
  return playerHeroId === 'heracles'
    ? 'artemis'
    : playerHeroId === 'artemis'
      ? 'heracles'
      : playerHeroId === 'hades'
        ? 'dionysus'
        : 'hades';
}

function executeAction(
  engine: EngineInternals,
  action: MapActionDef,
  ctx: ActionTriggerContext
): void {
  switch (action.type) {
    case 'spawn_hero': {
      if (ctx.unit && isHero(ctx.unit)) {
        if (action.team === 'blue' && ctx.unit.team !== 'blue') return;
        if (action.team === 'red' && ctx.unit.team !== 'red') return;
        const pos = resolveSpawnCoordinates(engine, action, ctx.unit.team);
        engine.respawnHeroAtPosition(ctx.unit, pos.x, pos.y);
        return;
      }
      const teams: Team[] =
        action.team === 'blue'
          ? ['blue']
          : action.team === 'red'
            ? ['red']
            : ['blue', 'red'];
      for (const team of teams) {
        const existing = engine.heroes.find((h) => h.team === team);
        const pos = resolveSpawnCoordinates(engine, action, team);
        if (existing) {
          if (existing.hp <= 0 || existing.respawnTimer > 0) {
            engine.respawnHeroAtPosition(existing, pos.x, pos.y);
          }
        } else {
          const heroId =
            team === 'blue' ? engine.playerHeroId : getOpposingHeroId(engine.playerHeroId);
          const created = engine.createHero(heroId, team, team === 'blue');
          created.x = pos.x;
          created.y = pos.y;
          created.lane = engine.resolveNearestLane(pos.x, pos.y);
          engine.heroes.push(created);
          dispatchActionTrigger(engine, 'unit_spawned', { unit: created, team: created.team });
        }
      }
      break;
    }

    case 'spawn_minion_wave': {
      spawnWaveFromAction(engine, action);
      break;
    }

    case 'follow_path': {
      const targets: MinionEntity[] =
        action.target === 'all_minions'
          ? engine.minions.filter((m) => m.hp > 0)
          : ctx.unit && isMinion(ctx.unit)
            ? [ctx.unit]
            : [];
      const chosenPathId = action.pathId || ctx.pathId;
      for (const minion of targets) {
        engine.assignMinionLanePath(minion, chosenPathId, action.pointIndex);
      }
      break;
    }

    case 'update_mine_conquest': {
      updateGoldMines(
        engine,
        ctx.dt ?? 0,
        action.captureRadius ?? GOLD_MINE_CAPTURE_RADIUS,
        action.captureTime ?? GOLD_MINE_CAPTURE_TIME,
        action.cooldown ?? GOLD_MINE_COOLDOWN,
        action.bonusGold ?? GOLD_MINE_BONUS_GOLD,
        action.bonusXp ?? GOLD_MINE_BONUS_XP
      );
      break;
    }

    case 'destroy_unit': {
      executeDestroyUnitAction(engine, action, ctx);
      break;
    }

    case 'end_match': {
      if (engine.phase === 'GAME_OVER') return;
      const unitTeam = ctx.unit?.team ?? ctx.team;
      let winner: Team = 'blue';
      if (action.winner === 'blue' || action.winner === 'red') {
        winner = action.winner;
      } else if (unitTeam === 'blue' || unitTeam === 'red') {
        winner = enemyOf(unitTeam);
      }
      engine.winner = winner;
      if (winner === 'blue') {
        engine.endMatch(
          action.victoryTitle || 'VICTORY',
          action.victoryReason || 'Rival Citadel shattered!'
        );
        sfx.victory();
      } else {
        engine.endMatch(
          action.defeatTitle || 'DEFEAT',
          action.defeatReason || 'Your tower has fallen.'
        );
        sfx.defeat();
      }
      break;
    }

    case 'set_region_tiles': {
      executeSetRegionTiles(engine, action);
      break;
    }

    case 'show_message': {
      const msg = action.message?.trim();
      if (msg) {
        engine.addKillFeed(msg);
        const p = engine.getPlayer();
        if (p) engine.addFloatingText(p.x, p.y - 54, msg, '#fde047', 1.1);
      }
      break;
    }

    case 'grant_gold_xp': {
      const goldAmt = action.gold ?? 0;
      const xpAmt = action.xp ?? 0;
      for (const hero of engine.heroes) {
        if (action.team === 'blue' && hero.team !== 'blue') continue;
        if (action.team === 'red' && hero.team !== 'red') continue;
        if (action.team === 'matching' && ctx.team && hero.team !== ctx.team) continue;
        hero.gold += goldAmt;
        hero.totalGold += Math.max(0, goldAmt);
        hero.xp += xpAmt;
      }
      break;
    }

    case 'start_timer': {
      const timerKey = action.timerId?.trim() || 'timer_1';
      const dur = Math.max(0.05, action.seconds ?? 15);
      engine.actionTimerState[`tmr:${timerKey}`] = dur;
      break;
    }

    case 'set_particle_emission': {
      const kind = action.particleTargetKind ?? 'path';
      const targetId = action.particleTargetId?.trim() ?? '';
      if (!targetId) break;
      const sub = kind === 'pathPoint' ? Number(action.particleSubTarget ?? 0) : action.particleSubTarget;
      const targetKey = getParticleTargetKey(kind, targetId, sub);
      const mode = action.particleState ?? 'toggle';
      const isUi = kind === 'uiScreen' || kind === 'uiElement';

      if (mode === 'burst') {
        const count = Math.max(1, Math.min(120, Math.round(action.particleBurstCount ?? 16)));
        if (isUi) {
          emitUiParticleBurst(targetKey, count);
        } else {
          const resolved = resolveWorldEmitterGeometry(kind, targetId, condSubToStr(action.particleSubTarget));
          if (resolved && getCachedOptionsPrefs().particlesEnabled !== false) {
            for (let i = 0; i < count; i++) {
              engine.particlePool.spawnFromEmitter(resolved.config, resolved.geometry, targetKey);
            }
          }
        }
        break;
      }

      const currentOverride = isUi ? getUiEmitterOverride(targetKey) : engine.particleEmitterStates[targetKey];
      const baseEnabled = resolveParticleEmitterDefaultEnabled(kind, targetId, action.particleSubTarget);
      const current = currentOverride !== undefined ? currentOverride : baseEnabled;
      const next = mode === 'on' ? true : mode === 'off' ? false : !current;
      if (isUi) {
        setUiEmitterOverride(targetKey, next);
      } else {
        engine.particleEmitterStates[targetKey] = next;
      }
      break;
    }
  }
}

function condSubToStr(sub?: string): string | undefined {
  return typeof sub === 'string' && sub.trim().length > 0 ? sub.trim() : undefined;
}

function resolveParticleEmitterDefaultEnabled(
  kind: 'path' | 'pathPoint' | 'object' | 'uiScreen' | 'uiElement',
  targetId: string,
  subTarget?: string
): boolean {
  if (kind === 'path') {
    const p = getGamePaths(MAP_DATA).find((item) => item.id === targetId);
    return Boolean(p?.particleEmitter?.enabled);
  }
  if (kind === 'pathPoint') {
    const p = getGamePaths(MAP_DATA).find((item) => item.id === targetId);
    const idx = Number(subTarget ?? 0);
    return Boolean(p?.pointEmitters?.[String(idx)]?.enabled);
  }
  if (kind === 'object') {
    const obj = MAP_DATA.proceduralObjects?.find((item) => item.id === targetId);
    if (!obj) return false;
    return Boolean((obj.particleEmitter ?? MAP_DATA.unitOverrides?.[obj.itemId]?.particleEmitter)?.enabled);
  }
  if (kind === 'uiScreen') {
    const screen = MAP_DATA.uiFlow?.screens?.find((s) => s.id === targetId);
    return Boolean(screen?.particleEmitter?.enabled);
  }
  if (kind === 'uiElement') {
    const screen = MAP_DATA.uiFlow?.screens?.find((s) => s.id === targetId);
    const walk = (els?: Array<{ id: string; particleEmitter?: ParticleEmitterConfig; children?: unknown[] }>): boolean => {
      if (!els) return false;
      for (const el of els) {
        if (el.id === subTarget) return Boolean(el.particleEmitter?.enabled);
        if (Array.isArray(el.children) && walk(el.children as typeof els)) return true;
      }
      return false;
    };
    return walk(screen?.elements);
  }
  return false;
}

function resolveWorldEmitterGeometry(
  kind: 'path' | 'pathPoint' | 'object',
  targetId: string,
  subTarget?: string
): {
  config: ParticleEmitterConfig;
  geometry: { origin?: { x: number; y: number }; points?: Array<{ x: number; y: number }>; closed?: boolean };
} | null {
  if (kind === 'path') {
    const p = getGamePaths(MAP_DATA).find((item) => item.id === targetId);
    if (!p || !p.particleEmitter) return null;
    return { config: p.particleEmitter, geometry: { points: p.points, closed: p.closed } };
  }
  if (kind === 'pathPoint') {
    const p = getGamePaths(MAP_DATA).find((item) => item.id === targetId);
    const idx = Number(subTarget ?? 0);
    const pt = p?.points[idx];
    const cfg = p?.pointEmitters?.[String(idx)];
    if (!p || !pt || !cfg) return null;
    return { config: cfg, geometry: { origin: pt } };
  }
  const obj = MAP_DATA.proceduralObjects?.find((item) => item.id === targetId);
  if (!obj) return null;
  const cfg = obj.particleEmitter ?? MAP_DATA.unitOverrides?.[obj.itemId]?.particleEmitter;
  if (!cfg) return null;
  return { config: cfg, geometry: { origin: { x: obj.x, y: obj.y } } };
}

function executeDestroyUnitAction(
  engine: EngineInternals,
  action: MapActionDef,
  ctx: ActionTriggerContext
): void {
  const candidates: CombatEntity[] = [
    ...engine.towers,
    ...engine.heroes,
    ...engine.creeps,
    ...engine.minions,
  ].filter((e) => e.hp > 0);

  let matchedUnit: CombatEntity | undefined;
  if (action.targetRef) {
    matchedUnit = candidates.find((c) => matchesTargetRef(c, action.targetRef));
  }
  if (!matchedUnit && typeof action.x === 'number' && typeof action.y === 'number') {
    let bestDist = 72;
    for (const candidate of candidates) {
      if (!matchesUnitKindFilter(candidate, action.unitKind)) continue;
      const d = dist(candidate.x, candidate.y, action.x, action.y);
      if (d < bestDist) {
        bestDist = d;
        matchedUnit = candidate;
      }
    }
  }
  if (!matchedUnit && ctx.unit && ctx.unit.hp > 0) {
    if (matchesUnitKindFilter(ctx.unit, action.unitKind)) {
      matchedUnit = ctx.unit;
    }
  }

  if (matchedUnit) {
    matchedUnit.hp = 0;
    engine.spawnBurst(matchedUnit.x, matchedUnit.y, '#ef4444', 18);
    engine.onUnitDeath(matchedUnit, null);
    return;
  }

  // Also support destroying static map obstacles, landmarks, or gold mines picked on the editor canvas
  const refX = action.x;
  const refY = action.y;
  let mapChanged = false;
  if (action.targetRef?.startsWith('building:') || action.targetRef?.startsWith('landmark:')) {
    const idx = Number(action.targetRef.split(':')[1]);
    if (Number.isInteger(idx) && MAP_DATA.buildings.landmarks[idx]) {
      const target = MAP_DATA.buildings.landmarks[idx];
      engine.spawnBurst(target.x, target.y, '#fbbf24', 14);
      MAP_DATA.buildings.landmarks.splice(idx, 1);
      mapChanged = true;
    }
  }
  if (!mapChanged && typeof refX === 'number' && typeof refY === 'number') {
    const mineIdx = engine.goldMines.findIndex((m) => dist(m.x, m.y, refX, refY) <= 56);
    if (mineIdx >= 0) {
      const mine = engine.goldMines[mineIdx];
      engine.spawnBurst(mine.x, mine.y, '#fbbf24', 16);
      engine.goldMines.splice(mineIdx, 1);
      engine.minePresence.splice(mineIdx, 1);
      if (MAP_DATA.obstacles) {
        MAP_DATA.obstacles = MAP_DATA.obstacles.filter(
          (obs) => !(obs.kind === 'goldMine' && dist(obs.x, obs.y, refX, refY) <= 56)
        );
      }
      mapChanged = true;
    } else if (MAP_DATA.obstacles) {
      const obsIdx = MAP_DATA.obstacles.findIndex((obs) => dist(obs.x, obs.y, refX, refY) <= 56);
      if (obsIdx >= 0) {
        const obs = MAP_DATA.obstacles[obsIdx];
        engine.spawnBurst(obs.x, obs.y, '#cbd5e1', 12);
        MAP_DATA.obstacles.splice(obsIdx, 1);
        mapChanged = true;
      }
    }
  }
  if (mapChanged) {
    engine.rebuildGame();
  }
}

function executeSetRegionTiles(engine: EngineInternals, action: MapActionDef): void {
  if (!action.regionPathId) return;
  const region = getGamePaths(MAP_DATA).find(
    (p) => p.id === action.regionPathId && p.points.length >= 3
  );
  if (!region) return;

  const tileId = action.tileId || 'stone0';
  const isStone = tileId.startsWith('stone') || tileId === 'l';
  const isGrass = tileId.startsWith('grass') || tileId === 'g';
  const nextChar = isStone ? 'l' : 'g';

  const rows = MAP_DATA.terrain.length;
  const cols = MAP_DATA.terrain[0]?.length ?? 0;
  const terrainGrid = MAP_DATA.terrain.map((row) => row.split(''));
  const customCellKeys: string[] = [];
  const customEraseKeys = new Set<string>();
  let changedCount = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = (c + 0.5) * CELL_SIZE;
      const wy = (r + 0.5) * CELL_SIZE;
      if (!isPointInClosedPolygon(wx, wy, region.points)) continue;
      changedCount++;
      const key = `${c},${r}`;
      if (isStone || isGrass) {
        if (terrainGrid[r] && terrainGrid[r][c] !== nextChar) {
          terrainGrid[r][c] = nextChar;
        }
        customEraseKeys.add(key);
      } else {
        customCellKeys.push(key);
      }
      if (action.walkability === 'walkable' || action.walkability === 'blocked') {
        engine.liveTileWalkability[key] = action.walkability;
      }
    }
  }

  if (changedCount === 0) return;

  if (isStone || isGrass) {
    MAP_DATA.terrain = terrainGrid.map((chars) => chars.join(''));
  }

  if (customCellKeys.length > 0 || customEraseKeys.size > 0) {
    if (!MAP_DATA.editorLayers) {
      MAP_DATA.editorLayers = {
        tiles: {
          procedural: true,
          sprites: ['grass0', 'stone0'],
          pattern: 'random',
          grass: { procedural: true, sprites: ['grass0', 'grass1', 'grass2'], pattern: 'random' },
          lane: { procedural: true, sprites: ['stone0', 'stone1'], pattern: 'chess' },
          customLayers: [],
        },
        path: { width: 350, procedural: true, sprites: ['stone0', 'stone1'], pattern: 'chess' },
        objects: { procedural: false, spreadCount: 12, unitTypes: [], pattern: 'random' },
      };
    }
    const existingCustom = (MAP_DATA.editorLayers.tiles.customLayers ?? []).map((layer) => {
      if (customEraseKeys.size === 0) return layer;
      const decoded = decodeCustomLayerTiles(layer.tiles);
      const filtered = decoded.filter((k) => !customEraseKeys.has(k));
      return filtered.length === decoded.length
        ? layer
        : { ...layer, tiles: encodeCustomLayerTilesToAscii(filtered, cols, rows) };
    });
    if (customCellKeys.length > 0) {
      const runtimeLayerId = `action_region_${tileId}`;
      const existingIdx = existingCustom.findIndex((l) => l.id === runtimeLayerId);
      if (existingIdx >= 0) {
        const decoded = decodeCustomLayerTiles(existingCustom[existingIdx].tiles);
        const merged = Array.from(new Set([...decoded, ...customCellKeys]));
        existingCustom[existingIdx] = {
          ...existingCustom[existingIdx],
          tiles: encodeCustomLayerTilesToAscii(merged, cols, rows),
          visible: true,
        };
      } else {
        existingCustom.push({
          id: runtimeLayerId,
          name: `Action ${tileId}`,
          visible: true,
          procedural: false,
          sprites: [tileId],
          pattern: 'random',
          tiles: encodeCustomLayerTilesToAscii(customCellKeys, cols, rows),
        });
      }
    }
    MAP_DATA.editorLayers.tiles.customLayers = existingCustom;
  }

  engine.rebuildGame();
  for (const h of engine.heroes) {
    if (h.hp > 0 && h.respawnTimer <= 0 && h.path.length > 0 && h.lastPathGoal) {
      engine.setHeroPath(h, h.lastPathGoal.x, h.lastPathGoal.y);
    }
  }
}

export function spawnWaveFromAction(engine: EngineInternals, action?: MapActionDef): void {
  const allPaths = getGamePaths(MAP_DATA);
  const explicitPath = action?.pathId
    ? allPaths.find((p) => p.id === action.pathId)
    : undefined;
  const lanePaths = engine.getLanePaths();
  const lanesToSpawn: Array<MapPath | undefined> = explicitPath
    ? [explicitPath]
    : lanePaths.length > 0
      ? lanePaths
      : [undefined];

  const meleeCount = Math.max(0, Math.min(20, Math.round(action?.meleeCount ?? 3)));
  const rangedCount = Math.max(0, Math.min(20, Math.round(action?.rangedCount ?? 2)));
  const teams: Team[] =
    action?.team === 'blue'
      ? ['blue']
      : action?.team === 'red'
        ? ['red']
        : ['blue', 'red'];

  for (const wavePath of lanesToSpawn) {
    const laneId: UnitLane = wavePath ? engine.resolvePathLaneKey(wavePath) : 'mid';
    for (const team of teams) {
      const f = team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
      const anchor = getTeamSpawnAnchor(team);
      const dir = team === 'blue' ? 1 : -1;
      let sx = !f.deleted ? f.x + dir * 130 : anchor.x;
      let sy = !f.deleted ? f.y - dir * 100 : anchor.y;
      let headingAngle = team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35);

      if (
        explicitPath &&
        typeof action?.pointIndex === 'number' &&
        explicitPath.points[action.pointIndex]
      ) {
        const pickedPt = explicitPath.points[action.pointIndex];
        const clamped = engine.clampWalkable(pickedPt.x, pickedPt.y);
        sx = clamped.x;
        sy = clamped.y;
        const nextPt =
          explicitPath.points[action.pointIndex + 1] ??
          explicitPath.points[action.pointIndex - 1];
        if (nextPt) {
          headingAngle = Math.atan2(nextPt.y - pickedPt.y, nextPt.x - pickedPt.x);
        }
      } else if (typeof action?.x === 'number' && typeof action?.y === 'number') {
        const clamped = engine.clampWalkable(action.x, action.y);
        sx = clamped.x;
        sy = clamped.y;
      } else if ((lanesToSpawn.length > 1 || explicitPath) && wavePath && wavePath.points.length >= 2) {
        const forward = engine.resolveMinionLaneForward(wavePath, team);
        const startPt = forward ? wavePath.points[0] : wavePath.points[wavePath.points.length - 1];
        const nextPt = forward ? wavePath.points[1] : wavePath.points[wavePath.points.length - 2];
        const useFountain = !f.deleted && dist(startPt.x, startPt.y, f.x, f.y) <= 450;
        const fromX = useFountain ? f.x : startPt.x;
        const fromY = useFountain ? f.y : startPt.y;
        const vx = nextPt.x - fromX;
        const vy = nextPt.y - fromY;
        const vLen = Math.hypot(vx, vy) || 1;
        const stepOut = useFountain ? 160 : 40;
        const clamped = engine.clampWalkable(fromX + (vx / vLen) * stepOut, fromY + (vy / vLen) * stepOut);
        sx = clamped.x;
        sy = clamped.y;
        headingAngle = Math.atan2(vy, vx);
      }

      const meleeBase = getMinionBaseTemplate('melee', MAP_DATA);
      const meleeOv = MAP_DATA.unitOverrides?.[`minion_melee_${team}`];
      const meleeHp = meleeOv?.hp ?? meleeBase.hp;
      for (let i = 0; i < meleeCount; i++) {
        const melee: MinionEntity = {
          id: nextId('minion'),
          type: 'minion',
          kind: 'melee',
          team,
          lane: laneId,
          x: sx + (i - 1) * 28,
          y: sy + (i - 1) * 22,
          radius: meleeBase.radius || MINION_RADIUS,
          facing: team === 'blue' ? 1 : -1,
          headingAngle,
          turnRate: meleeOv?.turnRate ?? meleeBase.turnRate,
          hp: meleeHp,
          maxHp: meleeHp,
          ad: meleeOv?.ad ?? meleeBase.ad,
          armor: meleeOv?.armor ?? meleeBase.armor,
          attackSpeed: meleeOv?.attackSpeed ?? meleeBase.attackSpeed,
          attackCooldown: 0,
          attackAnimTimer: 0,
          attackAngle: 0,
          walkAnimTimer: 0,
          idleAnimTimer: Math.random() * 2.0,
          attackRange: meleeOv?.attackRange ?? meleeBase.attackRange,
          sightRange: meleeOv?.sightRange ?? meleeBase.sightRange,
          moveSpeed: meleeOv?.moveSpeed ?? meleeBase.moveSpeed,
          path: [],
          lastPathGoal: null,
          attackTargetId: null,
          hitFlash: 0,
          poisonStacks: 0,
          poisonTimer: 0,
          poisonTickTimer: 0,
          slowTimer: 0,
          slowFactor: 0,
          rootTimer: 0,
          stunTimer: 0,
        };
        engine.resolveWorldCollisions(melee);
        engine.minions.push(melee);
        dispatchActionTrigger(engine, 'unit_spawned', {
          unit: melee,
          team: melee.team,
          pathId: wavePath?.id,
        });
      }
      const rangedBase = getMinionBaseTemplate('ranged', MAP_DATA);
      const rangedOv = MAP_DATA.unitOverrides?.[`minion_ranged_${team}`];
      const rangedHp = rangedOv?.hp ?? rangedBase.hp;
      for (let i = 0; i < rangedCount; i++) {
        const ranged: MinionEntity = {
          id: nextId('minion'),
          type: 'minion',
          kind: 'ranged',
          team,
          lane: laneId,
          x: sx - dir * 28 + (i - 0.5) * 32,
          y: sy + dir * 24 + (i - 0.5) * 26,
          radius: rangedBase.radius || MINION_RADIUS,
          facing: team === 'blue' ? 1 : -1,
          headingAngle,
          turnRate: rangedOv?.turnRate ?? rangedBase.turnRate,
          hp: rangedHp,
          maxHp: rangedHp,
          ad: rangedOv?.ad ?? rangedBase.ad,
          armor: rangedOv?.armor ?? rangedBase.armor,
          attackSpeed: rangedOv?.attackSpeed ?? rangedBase.attackSpeed,
          attackCooldown: 0,
          attackAnimTimer: 0,
          attackAngle: 0,
          walkAnimTimer: 0,
          idleAnimTimer: Math.random() * 2.0,
          attackRange: rangedOv?.attackRange ?? rangedBase.attackRange,
          sightRange: rangedOv?.sightRange ?? rangedBase.sightRange,
          moveSpeed: rangedOv?.moveSpeed ?? rangedBase.moveSpeed,
          path: [],
          lastPathGoal: null,
          attackTargetId: null,
          hitFlash: 0,
          poisonStacks: 0,
          poisonTimer: 0,
          poisonTickTimer: 0,
          slowTimer: 0,
          slowFactor: 0,
          rootTimer: 0,
          stunTimer: 0,
        };
        engine.resolveWorldCollisions(ranged);
        engine.minions.push(ranged);
        dispatchActionTrigger(engine, 'unit_spawned', {
          unit: ranged,
          team: ranged.team,
          pathId: wavePath?.id,
        });
      }
    }
  }
}
