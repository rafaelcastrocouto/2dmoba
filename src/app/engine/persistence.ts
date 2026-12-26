import {
  applyGameData,
  BLUE_FOUNTAIN,
  cloneGameData,
  HERO_CONFIGS,
  MAP_DATA,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import type {
  GamePhase,
  GoldMineState,
  HeroEntity,
  JungleCreepEntity,
  KillFeedItem,
  MinionEntity,
  Projectile,
  SerializedMatchState,
  SerializedProjectile,
  TowerEntity,
  Trap,
  Zone,
} from '../types';
import { getUid, setUid } from './math';
import type { EngineInternals } from './types';

export function exportMatchState(engine: EngineInternals): SerializedMatchState {
  // Convert Set<string> (`hitIds` on piercing projectiles) into string[] so JSON.stringify preserves it
  const serializedProjectiles: SerializedProjectile[] = engine.projectiles.map((p) => {
    const { hitIds, ...rest } = p;
    return {
      ...JSON.parse(JSON.stringify(rest)),
      hitIds: hitIds ? Array.from(hitIds) : undefined,
    };
  });

  const fogRows = engine.exportFogGrid();
  return {
    mapId: engine.mapId || MAP_DATA.id,
    mapData: cloneGameData(MAP_DATA),
    difficulty: engine.difficulty,
    playerHeroId: engine.playerHeroId,
    matchTime: engine.matchTime,
    winner: engine.winner,
    endTitle: engine.endTitle,
    endReason: engine.endReason,
    waveTimer: engine.waveTimer,
    passiveGoldTimer: engine.passiveGoldTimer,
    aiDecisionTimer: engine.aiDecisionTimer,
    killFeedId: engine.killFeedId,
    nextUid: getUid(),
    camX: engine.camX,
    camY: engine.camY,
    cameraLocked: engine.cameraLocked,
    autoCastThirdSkill: engine.autoCastThirdSkill,
    mineProximityTimer: engine.mineProximityTimer,
    actionTimerState: { ...engine.actionTimerState },
    actionRegionOccupancy: JSON.parse(
      JSON.stringify(engine.actionRegionOccupancy ?? {})
    ) as Record<string, string[]>,
    liveTileWalkability: { ...engine.liveTileWalkability },
    particleEmitterStates: { ...engine.particleEmitterStates },
    scriptState: JSON.parse(JSON.stringify(engine.scriptState ?? {})) as Record<string, unknown>,
    fog: fogRows.length > 0 ? fogRows : undefined,
    heroes: JSON.parse(JSON.stringify(engine.heroes)) as HeroEntity[],
    minions: JSON.parse(JSON.stringify(engine.minions)) as MinionEntity[],
    creeps: JSON.parse(JSON.stringify(engine.creeps)) as JungleCreepEntity[],
    towers: JSON.parse(JSON.stringify(engine.towers)) as TowerEntity[],
    goldMines: JSON.parse(JSON.stringify(engine.goldMines)) as GoldMineState[],
    projectiles: serializedProjectiles,
    traps: JSON.parse(JSON.stringify(engine.traps)) as Trap[],
    zones: JSON.parse(JSON.stringify(engine.zones)) as Zone[],
    killFeed: JSON.parse(JSON.stringify(engine.killFeed)) as KillFeedItem[],
  };
}

export function restoreMatchState(
  engine: EngineInternals,
  snapshot: SerializedMatchState,
  targetPhase: GamePhase = 'PLAYING'
): void {
  engine.liveTileWalkability = snapshot.liveTileWalkability
    ? { ...snapshot.liveTileWalkability }
    : {};
  engine.particleEmitterStates = snapshot.particleEmitterStates
    ? { ...snapshot.particleEmitterStates }
    : {};
  engine.particleEmitterAccumulators = {};
  engine.scriptState = snapshot.scriptState
    ? (JSON.parse(JSON.stringify(snapshot.scriptState)) as Record<string, unknown>)
    : {};
  if (snapshot.mapData) {
    applyGameData(snapshot.mapData);
    engine.rebuildGame();
  } else {
    engine.rebuildGame();
  }
  engine.compileMapScripts();
  engine.mapId = snapshot.mapId || MAP_DATA.id;
  engine.difficulty = snapshot.difficulty || 'champion';
  engine.playerHeroId =
    snapshot.playerHeroId ??
    snapshot.heroes?.find((h) => h.isPlayer)?.heroId ??
    'heracles';
  engine.matchTime = typeof snapshot.matchTime === 'number' ? snapshot.matchTime : 0;
  engine.winner = snapshot.winner ?? null;
  engine.endTitle = snapshot.endTitle || 'VICTORY';
  engine.endReason = snapshot.endReason || '';
  engine.waveTimer = typeof snapshot.waveTimer === 'number' ? snapshot.waveTimer : 2.0;
  engine.passiveGoldTimer =
    typeof snapshot.passiveGoldTimer === 'number' ? snapshot.passiveGoldTimer : 0;
  engine.aiDecisionTimer =
    typeof snapshot.aiDecisionTimer === 'number' ? snapshot.aiDecisionTimer : 0;
  engine.killFeedId = typeof snapshot.killFeedId === 'number' ? snapshot.killFeedId : 1;
  engine.mineProximityTimer =
    typeof snapshot.mineProximityTimer === 'number' ? snapshot.mineProximityTimer : 0.1;
  engine.actionTimerState = snapshot.actionTimerState
    ? { ...snapshot.actionTimerState }
    : {};
  engine.actionRegionOccupancy = snapshot.actionRegionOccupancy
    ? (JSON.parse(JSON.stringify(snapshot.actionRegionOccupancy)) as Record<string, string[]>)
    : {};

  engine.heroes = JSON.parse(JSON.stringify(snapshot.heroes || [])) as HeroEntity[];
  engine.minions = JSON.parse(JSON.stringify(snapshot.minions || [])) as MinionEntity[];
  engine.creeps = JSON.parse(JSON.stringify(snapshot.creeps || [])) as JungleCreepEntity[];
  engine.towers = JSON.parse(JSON.stringify(snapshot.towers || [])) as TowerEntity[];
  for (const h of engine.heroes) {
    if (!h.lane) h.lane = engine.resolveNearestLane(h.x, h.y);
    if (typeof h.sightRange !== 'number') {
      h.sightRange = HERO_CONFIGS[h.heroId]?.sightRange ?? 450;
    }
  }
  for (const c of engine.creeps) {
    if (!c.lane) c.lane = engine.resolveNearestLane(c.homeX ?? c.x, c.homeY ?? c.y);
    if (typeof c.sightRange !== 'number') c.sightRange = 300;
  }
  for (const t of engine.towers) {
    if (!t.lane) t.lane = engine.resolveNearestLane(t.x, t.y);
    if (typeof t.sightRange !== 'number') t.sightRange = 420;
  }
  for (const m of engine.minions) {
    const legacyPathId = (m as MinionEntity & { lanePathId?: string }).lanePathId;
    if (!m.lane) {
      m.lane = legacyPathId || engine.resolveNearestLane(m.x, m.y);
    }
    if (legacyPathId !== undefined) {
      delete (m as MinionEntity & { lanePathId?: string }).lanePathId;
    }
    if (typeof m.sightRange !== 'number') {
      m.sightRange = m.isSummon ? 260 : 280;
    }
    if (
      !m.disableAutoAggro &&
      (!engine.laneFlowFields.has(m.lane) || m.lanePointIndex === undefined || m.laneForward === undefined)
    ) {
      engine.assignMinionLanePath(m, m.lane);
    }
  }
  engine.goldMines = JSON.parse(JSON.stringify(snapshot.goldMines || [])) as GoldMineState[];
  engine.traps = JSON.parse(JSON.stringify(snapshot.traps || [])) as Trap[];
  engine.zones = JSON.parse(JSON.stringify(snapshot.zones || [])) as Zone[];
  engine.killFeed = JSON.parse(JSON.stringify(snapshot.killFeed || [])) as KillFeedItem[];
  engine.initFogGrid(snapshot.fog ?? MAP_DATA.fog);

  engine.projectiles = (snapshot.projectiles || []).map((p) => {
    const { hitIds, ...rest } = p;
    const cloned = JSON.parse(JSON.stringify(rest)) as Projectile;
    if (Array.isArray(hitIds)) {
      cloned.hitIds = new Set(hitIds);
    }
    return cloned;
  });

  // Advance uid safely past snapshot's counter and any existing generated entity suffixes
  let maxExistingSuffix = 0;
  for (const m of engine.minions) {
    const idx = m.id.lastIndexOf('_');
    if (idx !== -1) {
      const parsedNum = Number(m.id.slice(idx + 1));
      if (Number.isFinite(parsedNum)) maxExistingSuffix = Math.max(maxExistingSuffix, parsedNum);
    }
  }
  setUid(Math.max(getUid(), snapshot.nextUid || 1, maxExistingSuffix + 1));

  // Rebuild deterministic navigation/mine lookup and clear transient visual/input buffers
  engine.minePresence = engine.goldMines.map(() => ({ blue: false, red: false }));
  engine.slashes = [];
  engine.particlePool.clear();
  engine.floatingTexts = [];
  engine.attackMovePending = false;
  engine.hoveredTargetId = null;
  engine.predictedTargetId = null;
  engine.moveClickPulse = null;
  engine.keyboardMove = null;
  engine.touchMove = null;
  engine.gamepadMove = null;
  engine.gamepadStickMove = null;
  engine.gamepadDpad = null;
  engine.gamepadAim = null;
  engine.scriptClaimedGamepadMove = false;

  engine.camX =
    typeof snapshot.camX === 'number'
      ? snapshot.camX
      : !BLUE_FOUNTAIN.deleted
        ? BLUE_FOUNTAIN.x
        : WORLD_WIDTH / 2;
  engine.camY =
    typeof snapshot.camY === 'number'
      ? snapshot.camY
      : !BLUE_FOUNTAIN.deleted
        ? BLUE_FOUNTAIN.y
        : WORLD_HEIGHT / 2;
  engine.cameraLocked =
    typeof snapshot.cameraLocked === 'boolean' ? snapshot.cameraLocked : true;
  engine.autoCastThirdSkill =
    typeof snapshot.autoCastThirdSkill === 'boolean'
      ? snapshot.autoCastThirdSkill
      : engine.autoCastThirdSkill;
  engine.camLookOffsetX = 0;
  engine.camLookOffsetY = 0;
  engine.scriptRuntime.onRestoreMatch(engine);
  engine.phase = targetPhase;
}
