import { getGameScale, screenToWorld } from '../camera';
import { getCachedOptionsPrefs } from '../keybindings';
import { clearUiEmitterOverrides, ParticlePool, WORLD_PARTICLE_POOL_CAPACITY } from '../particles';
import {
  BLUE_FOUNTAIN,
  BLUE_TOWER_POS,
  CLOSED_REGIONS_CHECK,
  CLOSED_REGIONS_TRIGGER_CHECK,
  getGamePaths,
  getGameSettings,
  getMinionBaseTemplate,
  HAS_CLOSED_REGIONS,
  HERO_RADIUS,
  JUNGLE_CAMPS,
  MAP_DATA,
  type MapPath,
  MINION_RADIUS,
  RECALL_DURATION,
  RED_FOUNTAIN,
  RED_TOWER_POS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import type { MapTriggerType } from '../gameActions';
import { resolveGameScripts } from '../gameScriptsZip';
import {
  buildLaneFlowFields,
  buildGameObstaclesAndJPS,
  clamp,
  dist,
  JumpPointFinder,
  VectorFlowField,
} from '../pathfinding';
import type {
  AbilityKey,
  CombatEntity,
  CreepKind,
  Difficulty,
  EffectiveStats,
  FloatingText,
  FloorDebris,
  GamePhase,
  GoldMineState,
  HeroEntity,
  HeroId,
  JungleCreepEntity,
  KeyboardMoveState,
  KillFeedItem,
  MinionEntity,
  Obstacle,
  Point,
  Projectile,
  SerializedMatchState,
  SlashEffect,
  Team,
  TowerEntity,
  Trap,
  UnitLane,
  Zone,
} from '../types';
import { castAbility, castAbilityFromHud, finishDash, tryAutoCastThirdSkill } from './abilities';
import {
  baselineActionRegionOccupancy,
  beginActionRegionTick,
  dispatchActionTrigger,
  finishActionRegionTick,
  initializeActionTimers,
  spawnWaveFromAction,
  trackEntityInActionRegions,
  updateGoldMines,
  updateGameActionRules,
} from './actions';
import { isPointUnsafeForAi, runAI } from './ai';
import {
  applyRoot,
  applySlow,
  applyStun,
  buybackPlayer,
  buyItem,
  canUseShop,
  createHero,
  dealDamage,
  getBuybackCost,
  getCreepTemplate,
  getEffectiveStats,
  isNearShop,
  knockback,
  levelUpHero,
  onUnitDeath,
  performAttackInPlace,
  performAutoAttack,
  respawnHeroAtFountain,
  respawnHeroAtPosition,
  sellItem,
  unitsInRadius,
} from './combat';
import {
  exportFogGrid,
  getFogCode,
  initFogGrid,
  isDeepFogCell,
  isEntityVisibleToPlayer,
  isFogEnabled,
  isWorldPosExploredByPlayer,
  isWorldPosVisibleToPlayer,
  updateFogOfWar,
} from './fog';
import {
  assignMinionLanePath,
  clampWalkable,
  getLanePaths,
  getMinionFlowField,
  getMinionWaypoint,
  resolveMinionLaneForward,
  resolveNearestLane,
  resolvePathLaneKey,
} from './paths';
import { exportMatchState, restoreMatchState } from './persistence';
import {
  MapScriptRuntime,
  type ScriptScreenContext,
  type ScriptVNode,
} from './scripts';
import type { ActionTriggerContext, EngineInternals } from './types';
import {
  invalidateWorldEmitterCache,
  resolveUnitCollisions,
  updateCamera,
  updateCreep,
  updateHero,
  updateMinion,
  updateProjectiles,
  updateTower,
  updateTransientEffects,
  updateTraps,
  updateZones,
} from './updates';

export type { ActionTriggerContext } from './types';

/**
 * React-free, canvas-free MOBA simulation engine.
 * Owns all mutable match entities, AI behavior, pathfinding, and collision state so
 * the render loop can stay lightweight and full matches can serialize cleanly to JSON.
 */
export class Engine implements EngineInternals {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
  laneFlowFields: Map<UnitLane, VectorFlowField[]>;
  mineProximityTimer = 0;
  minePresence: { blue: boolean; red: boolean }[] = [];
  actionTimerState: Record<string, number> = {};
  actionRegionOccupancy: Record<string, string[]> = {};
  liveTileWalkability: Record<string, 'walkable' | 'blocked'> = {};
  particleEmitterStates: Record<string, boolean> = {};
  particleEmitterAccumulators: Record<string, { accumulator: number }> = {};
  scriptState: Record<string, unknown> = {};
  scriptRuntime = new MapScriptRuntime();
  fogGrid: Uint8Array = new Uint8Array(0);
  fogCols = 0;
  fogRows = 0;

  mapId: string = MAP_DATA.id;
  playerHeroId: HeroId = 'heracles';
  phase: GamePhase = 'START_MENU';
  difficulty: Difficulty = 'champion';
  matchTime = 0;
  winner: Team | null = null;
  endTitle = 'VICTORY';
  endReason = '';

  heroes: HeroEntity[] = [];
  minions: MinionEntity[] = [];
  creeps: JungleCreepEntity[] = [];
  towers: TowerEntity[] = [];
  goldMines: GoldMineState[] = [];
  projectiles: Projectile[] = [];
  traps: Trap[] = [];
  zones: Zone[] = [];
  slashes: SlashEffect[] = [];
  particlePool = new ParticlePool(WORLD_PARTICLE_POOL_CAPACITY);
  floatingTexts: FloatingText[] = [];
  killFeed: KillFeedItem[] = [];
  killFeedId = 1;

  waveTimer = 2.0;
  passiveGoldTimer = 0;
  aiDecisionTimer = 0;

  camX = BLUE_FOUNTAIN.x + 250;
  camY = BLUE_FOUNTAIN.y - 180;
  camLookOffsetX = 0;
  camLookOffsetY = 0;
  cameraLocked = true;
  cameraPanEnabled = true;
  cameraPanAmount = 1.0;
  autoCastThirdSkill = true;
  attackMovePending = false;
  hoveredTargetId: string | null = null;
  predictedTargetId: string | null = null;
  pointerScreenX = 0;
  pointerScreenY = 0;
  pointerActive = false;
  moveClickPulse: { x: number; y: number; t: number } | null = null;
  keyboardMove: KeyboardMoveState | null = null;
  touchMove: { dx: number; dy: number } | null = null;
  gamepadMove: { dx: number; dy: number } | null = null;
  gamepadStickMove: { dx: number; dy: number } | null = null;
  gamepadDpad: { up: boolean; down: boolean; left: boolean; right: boolean } | null = null;
  gamepadAim: { dx: number; dy: number } | null = null;
  scriptClaimedGamepadMove = false;
  heroGrounded = new Set<string>();
  mapOptions: Record<string, string | number | boolean> = {};
  lastViewW = 1280;
  lastViewH = 720;

  constructor() {
    const built = buildGameObstaclesAndJPS();
    this.jps = built.jps;
    this.obstacles = built.obstacles;
    this.floorDebris = built.floorDebris;
    this.laneFlowFields = built.laneFlowFields;
    this.startNewMatch('heracles', 'champion', 'START_MENU');
  }

  rebuildGame() {
    const built = buildGameObstaclesAndJPS();
    this.jps = built.jps;
    this.obstacles = built.obstacles;
    this.floorDebris = built.floorDebris;
    const walkEntries = Object.entries(this.liveTileWalkability);
    if (walkEntries.length > 0) {
      for (const [key, mode] of walkEntries) {
        const [colStr, rowStr] = key.split(',');
        const col = Number(colStr);
        const row = Number(rowStr);
        if (Number.isInteger(col) && Number.isInteger(row)) {
          this.jps.setBlocked(col, row, mode === 'blocked');
        }
      }
      this.laneFlowFields = buildLaneFlowFields(this.jps, getGamePaths(MAP_DATA));
    } else {
      this.laneFlowFields = built.laneFlowFields;
    }
    invalidateWorldEmitterCache(this);
  }

  isFogEnabled(): boolean {
    return isFogEnabled(this);
  }

  getFogDimensions(): { cols: number; rows: number } {
    return { cols: this.fogCols, rows: this.fogRows };
  }

  getFogCode(col: number, row: number): number {
    return getFogCode(this, col, row);
  }

  isDeepFogCell(col: number, row: number): boolean {
    return isDeepFogCell(this, col, row);
  }

  isWorldPosVisibleToPlayer(wx: number, wy: number): boolean {
    return isWorldPosVisibleToPlayer(this, wx, wy);
  }

  isWorldPosExploredByPlayer(wx: number, wy: number): boolean {
    return isWorldPosExploredByPlayer(this, wx, wy);
  }

  isEntityVisibleToPlayer(e: CombatEntity): boolean {
    return isEntityVisibleToPlayer(this, e);
  }

  initFogGrid(initialRows?: string[]): void {
    initFogGrid(this, initialRows);
  }

  exportFogGrid(): string[] {
    return exportFogGrid(this);
  }

  updateFogOfWar(): void {
    updateFogOfWar(this);
  }

  setTileWalkable(col: number, row: number, walkable: boolean): void {
    const key = `${col},${row}`;
    this.liveTileWalkability[key] = walkable ? 'walkable' : 'blocked';
    this.jps.setBlocked(col, row, !walkable);
    const paths = getGamePaths(MAP_DATA);
    if (paths.length > 0) {
      this.laneFlowFields = buildLaneFlowFields(this.jps, paths);
    }
  }

  findPath(x1: number, y1: number, x2: number, y2: number): Point[] {
    return this.jps.findPath(x1, y1, x2, y2);
  }

  setCamera(x: number, y: number, viewW = this.lastViewW, viewH = this.lastViewH): void {
    const mapScale = getGameScale(viewW, viewH);
    const worldViewW = viewW / mapScale;
    const worldViewH = viewH / mapScale;
    const minCamX = Math.min(worldViewW / 2, WORLD_WIDTH / 2);
    const maxCamX = Math.max(WORLD_WIDTH - worldViewW / 2, WORLD_WIDTH / 2);
    const minCamY = Math.min(worldViewH / 2, WORLD_HEIGHT / 2);
    const maxCamY = Math.max(WORLD_HEIGHT - worldViewH / 2, WORLD_HEIGHT / 2);
    this.camX = clamp(x, minCamX, maxCamX);
    this.camY = clamp(y, minCamY, maxCamY);
  }

  compileMapScripts(): void {
    this.scriptRuntime.compileScripts(resolveGameScripts(MAP_DATA));
  }

  renderScriptWorld(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    this.scriptRuntime.onRenderWorld(this, ctx, viewW, viewH);
  }

  renderScriptScreen(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    this.scriptRuntime.onRenderScreen(this, ctx, canvasW, canvasH);
  }

  renderScriptMinimap(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    worldWidth: number,
    worldHeight: number
  ): void {
    this.scriptRuntime.onRenderMinimap(this, ctx, width, height, worldWidth, worldHeight);
  }

  handleScriptGroundClick(wx: number, wy: number, button: number, isAttackMove = false): boolean {
    if (this.phase !== 'PLAYING') return false;
    return this.scriptRuntime.onGroundClick(this, wx, wy, button, isAttackMove);
  }

  handleScriptPointerDown(
    wx: number,
    wy: number,
    screenX: number,
    screenY: number,
    button: number,
    shiftKey: boolean,
    ctrlKey: boolean,
    altKey: boolean,
    isAttackMove = false
  ): boolean {
    if (this.phase !== 'PLAYING') return false;
    return this.scriptRuntime.onPointerDown(this, {
      wx,
      wy,
      screenX,
      screenY,
      button,
      shiftKey,
      ctrlKey,
      altKey,
      attackMove: isAttackMove,
    });
  }

  handleScriptPointerMove(
    wx: number,
    wy: number,
    screenX: number,
    screenY: number,
    button: number,
    shiftKey: boolean,
    ctrlKey: boolean,
    altKey: boolean
  ): void {
    if (this.phase !== 'PLAYING') return;
    this.scriptRuntime.onPointerMove(this, {
      wx,
      wy,
      screenX,
      screenY,
      button,
      shiftKey,
      ctrlKey,
      altKey,
      attackMove: this.attackMovePending,
    });
  }

  handleScriptPointerUp(
    wx: number,
    wy: number,
    screenX: number,
    screenY: number,
    button: number,
    shiftKey: boolean,
    ctrlKey: boolean,
    altKey: boolean
  ): void {
    if (this.phase !== 'PLAYING') return;
    this.scriptRuntime.onPointerUp(this, {
      wx,
      wy,
      screenX,
      screenY,
      button,
      shiftKey,
      ctrlKey,
      altKey,
      attackMove: this.attackMovePending,
    });
  }

  handleScriptMinimapClick(wx: number, wy: number, button: number): boolean {
    if (this.phase !== 'PLAYING') return false;
    return this.scriptRuntime.onMinimapClick(this, wx, wy, button);
  }

  handleScriptHudAction(actionId: string, payload?: unknown): boolean {
    if (this.phase !== 'PLAYING') return false;
    return this.scriptRuntime.onHudAction(this, actionId, payload);
  }

  handleScriptKeyDown(key: string, event: KeyboardEvent): boolean {
    if (this.phase !== 'PLAYING') return false;
    return this.scriptRuntime.onKeyDown(this, key, event);
  }

  handleScriptGamepadButton(action: string, buttonIndex: number): boolean {
    if (this.phase !== 'PLAYING') return false;
    return this.scriptRuntime.onGamepadButton(this, action, buttonIndex);
  }

  initScriptUiScreen(
    screenId: string,
    ctx: ScriptScreenContext
  ): Record<string, unknown> | undefined {
    return this.scriptRuntime.callScreenInit(screenId, ctx);
  }

  renderScriptUiScreen(screenId: string, ctx: ScriptScreenContext): ScriptVNode | null {
    return this.scriptRuntime.renderUiScreen(screenId, ctx);
  }

  handleScriptUiScreenKeyDown(
    screenId: string,
    event: KeyboardEvent,
    ctx: ScriptScreenContext
  ): boolean {
    return this.scriptRuntime.callScreenKeyDown(screenId, event, ctx);
  }

  startNewMatch(
    playerHeroId: HeroId,
    difficulty: Difficulty,
    phase: GamePhase = 'PLAYING',
    mapId: string = MAP_DATA.id,
    initialScriptState?: Record<string, unknown>
  ) {
    this.liveTileWalkability = {};
    this.particleEmitterStates = {};
    this.particleEmitterAccumulators = {};
    clearUiEmitterOverrides();
    this.actionTimerState = {};
    this.actionRegionOccupancy = {};
    this.scriptState = initialScriptState ? { ...initialScriptState } : {};
    this.heroGrounded.clear();
    this.rebuildGame();
    this.compileMapScripts();
    const settings = getGameSettings(MAP_DATA);
    this.mapId = mapId || MAP_DATA.id;
    this.playerHeroId = playerHeroId;
    this.difficulty = difficulty;
    this.phase = phase;
    this.matchTime = settings.initialMatchTime;
    this.winner = null;
    this.endTitle = 'VICTORY';
    this.endReason = '';
    this.waveTimer = settings.initialWaveTimer;
    this.passiveGoldTimer = 0;
    this.aiDecisionTimer = 0;
    this.heroes = [];
    this.minions = [];
    this.creeps = [];
    this.projectiles = [];
    this.traps = [];
    this.zones = [];
    this.slashes = [];
    this.particlePool.clear();
    this.floatingTexts = [];
    this.killFeed = [];
    this.attackMovePending = false;
    this.hoveredTargetId = null;
    this.predictedTargetId = null;
    this.moveClickPulse = null;
    this.keyboardMove = null;
    this.touchMove = null;
    this.gamepadMove = null;
    this.gamepadStickMove = null;
    this.gamepadDpad = null;
    this.gamepadAim = null;
    this.scriptClaimedGamepadMove = false;
    this.cameraLocked = true;
    this.camLookOffsetX = 0;
    this.camLookOffsetY = 0;

    this.goldMines = this.obstacles
      .filter((obs) => obs.kind === 'goldMine')
      .map((obs, idx) => ({
        id: `goldmine_${idx}`,
        x: obs.x,
        y: obs.y,
        owner: null,
        capturingTeam: null,
        progress: 0,
        cooldownTimer: 0,
        contested: false,
      }));
    this.minePresence = this.goldMines.map(() => ({ blue: false, red: false }));
    this.mineProximityTimer = 0.1;

    const blueTowerOv = MAP_DATA.unitOverrides?.towerblue;
    const redTowerOv = MAP_DATA.unitOverrides?.towerred;
    const blueTowerHp = blueTowerOv?.hp ?? BLUE_TOWER_POS.hp ?? 2200;
    const redTowerHp = redTowerOv?.hp ?? RED_TOWER_POS.hp ?? 2200;
    this.towers = [];
    if (!BLUE_TOWER_POS.deleted) {
      this.towers.push({
        id: 'tower_blue',
        team: 'blue',
        lane: this.resolveNearestLane(BLUE_TOWER_POS.x, BLUE_TOWER_POS.y),
        x: BLUE_TOWER_POS.x,
        y: BLUE_TOWER_POS.y,
        radius: BLUE_TOWER_POS.radius,
        hp: blueTowerHp,
        maxHp: blueTowerHp,
        ad: blueTowerOv?.ad ?? BLUE_TOWER_POS.ad ?? 250,
        armor: blueTowerOv?.armor ?? BLUE_TOWER_POS.armor ?? 20,
        attackSpeed: blueTowerOv?.attackSpeed ?? BLUE_TOWER_POS.attackSpeed ?? 0.9,
        range: blueTowerOv?.attackRange ?? BLUE_TOWER_POS.attackRange ?? 318,
        sightRange: blueTowerOv?.sightRange ?? BLUE_TOWER_POS.sightRange ?? 420,
        attackCooldown: 0,
        targetId: null,
        aggroHeroId: null,
        aggroHeroTimer: 0,
        hitFlash: 0,
      });
    }
    if (!RED_TOWER_POS.deleted) {
      this.towers.push({
        id: 'tower_red',
        team: 'red',
        lane: this.resolveNearestLane(RED_TOWER_POS.x, RED_TOWER_POS.y),
        x: RED_TOWER_POS.x,
        y: RED_TOWER_POS.y,
        radius: RED_TOWER_POS.radius,
        hp: redTowerHp,
        maxHp: redTowerHp,
        ad: redTowerOv?.ad ?? RED_TOWER_POS.ad ?? 250,
        armor: redTowerOv?.armor ?? RED_TOWER_POS.armor ?? 20,
        attackSpeed: redTowerOv?.attackSpeed ?? RED_TOWER_POS.attackSpeed ?? 0.9,
        range: redTowerOv?.attackRange ?? RED_TOWER_POS.attackRange ?? 318,
        sightRange: redTowerOv?.sightRange ?? RED_TOWER_POS.sightRange ?? 420,
        attackCooldown: 0,
        targetId: null,
        aggroHeroId: null,
        aggroHeroTimer: 0,
        hitFlash: 0,
      });
    }

    initializeActionTimers(this);
    this.dispatchActionTrigger('map_start', {});
    this.spawnJungleCreeps();
    this.initFogGrid(MAP_DATA.fog);
    const p = this.getPlayer();
    const fallbackCam = !BLUE_FOUNTAIN.deleted
      ? { x: BLUE_FOUNTAIN.x + 250, y: BLUE_FOUNTAIN.y - 180 }
      : !RED_FOUNTAIN.deleted
        ? { x: RED_FOUNTAIN.x - 250, y: RED_FOUNTAIN.y + 180 }
        : { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
    this.camX = p ? p.x : fallbackCam.x;
    this.camY = p ? p.y : fallbackCam.y;
    this.scriptRuntime.onMapStart(this);
    if (HAS_CLOSED_REGIONS && CLOSED_REGIONS_CHECK && CLOSED_REGIONS_TRIGGER_CHECK) {
      baselineActionRegionOccupancy(this);
    } else {
      this.actionRegionOccupancy = {};
    }
    this.updateFogOfWar();
  }

  spawnJungleCreeps() {
    const proceduralObjects = MAP_DATA.proceduralObjects ?? [];
    const proceduralCamps = proceduralObjects.flatMap((object) => {
      const match = /^creep_(wolf|snake|lion)$/.exec(object.itemId);
      if (!match) return [];
      const kind = match[1] as CreepKind;
      return [{
        id: object.id,
        kind,
        name: kind === 'wolf' ? 'Forest Wolf' : kind === 'snake' ? 'Grove Viper' : 'Nemean Lion',
        x: object.x,
        y: object.y,
        count: 1,
      }];
    });

    for (const camp of [...JUNGLE_CAMPS, ...proceduralCamps]) {
      for (let i = 0; i < camp.count; i++) {
        const offsetX = camp.count > 1 ? (i === 0 ? -34 : 34) : 0;
        const offsetY = camp.count > 1 ? (i === 0 ? -16 : 18) : 0;
        const hx = camp.x + offsetX;
        const hy = camp.y + offsetY;
        const stats = this.getCreepTemplate(camp.kind);
        this.creeps.push({
          id: `${camp.id}_${i}`,
          type: 'creep',
          kind: camp.kind,
          name: camp.name,
          team: 'neutral',
          lane: this.resolveNearestLane(hx, hy),
          x: hx,
          y: hy,
          homeX: hx,
          homeY: hy,
          radius: stats.radius,
          facing: camp.x < 1600 ? 1 : -1,
          headingAngle: camp.x < 1600 ? 0 : Math.PI,
          turnRate: stats.turnRate,
          hp: stats.hp,
          maxHp: stats.hp,
          ad: stats.ad,
          armor: stats.armor,
          attackSpeed: stats.attackSpeed,
          attackCooldown: 0,
          attackAnimTimer: 0,
          attackAngle: 0,
          attackRange: stats.attackRange,
          sightRange: stats.sightRange,
          moveSpeed: stats.moveSpeed,
          aggroTargetId: null,
          respawnTimer: 0,
          respawnDuration: stats.respawnDuration,
          goldReward: stats.goldReward,
          xpReward: stats.xpReward,
          hitFlash: 0,
          walkAnimTimer: 0,
          idleAnimTimer: Math.random() * 2.5,
          poisonStacks: 0,
          poisonTimer: 0,
          poisonTickTimer: 0,
          slowTimer: 0,
          slowFactor: 0,
          rootTimer: 0,
          stunTimer: 0,
        });
      }
    }

    for (const [index, object] of proceduralObjects.entries()) {
      const heroMatch = /^hero_(heracles|artemis|hades|dionysus)_(blue|red)_1$/.exec(object.itemId);
      const customDef = MAP_DATA.customUnits?.find((unit) => unit.id === object.itemId);
      const unitOv = MAP_DATA.unitOverrides?.[object.itemId];

      if (heroMatch || customDef?.paletteKind === 'hero') {
        const heroId = (heroMatch ? heroMatch[1] : 'heracles') as HeroId;
        const rawTeam = heroMatch
          ? heroMatch[2]
          : unitOv?.team === 'red'
            ? 'red'
            : customDef?.team ?? 'blue';
        const team: Team = rawTeam === 'red' ? 'red' : 'blue';
        const hero = this.createHero(heroId, team, false, object.itemId);
        hero.id = `hero_procedural_${index}`;
        hero.x = object.x;
        hero.y = object.y;
        hero.lane = this.resolveNearestLane(hero.x, hero.y);
        const opposingTower = hero.team === 'blue' ? RED_TOWER_POS : BLUE_TOWER_POS;
        const opposingFountain = hero.team === 'blue' ? RED_FOUNTAIN : BLUE_FOUNTAIN;
        const objective = !opposingTower.deleted
          ? opposingTower
          : !opposingFountain.deleted
            ? opposingFountain
            : { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
        hero.attackMoveTarget = { x: objective.x, y: objective.y };
        this.setHeroPath(hero, objective.x, objective.y);
        this.heroes.push(hero);
        continue;
      }

      const minionMatch = /^minion_(melee|ranged)_(blue|red)$/.exec(object.itemId);
      if (!minionMatch && customDef?.paletteKind !== 'minion') continue;
      const rawTeam = minionMatch
        ? minionMatch[2]
        : unitOv?.team === 'red'
          ? 'red'
          : customDef?.team ?? 'blue';
      const team: Team = rawTeam === 'red' ? 'red' : 'blue';
      const kind: MinionEntity['kind'] = minionMatch
        ? (minionMatch[1] as MinionEntity['kind'])
        : unitOv?.rangeType === 'Ranged'
          ? 'ranged'
          : 'melee';
      const mBase = getMinionBaseTemplate(kind, MAP_DATA);
      const mOv = unitOv ?? MAP_DATA.unitOverrides?.[`minion_${kind}_${team}`];
      const mHp = mOv?.hp ?? mBase.hp;
      const minion: MinionEntity = {
        id: `minion_procedural_${index}`,
        type: 'minion',
        kind,
        team,
        lane: this.resolveNearestLane(object.x, object.y),
        x: object.x,
        y: object.y,
        radius: mBase.radius || MINION_RADIUS,
        facing: team === 'blue' ? 1 : -1,
        headingAngle: team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35),
        turnRate: mOv?.turnRate ?? mBase.turnRate,
        hp: mHp,
        maxHp: mHp,
        ad: mOv?.ad ?? mBase.ad,
        armor: mOv?.armor ?? mBase.armor,
        attackSpeed: mOv?.attackSpeed ?? mBase.attackSpeed,
        attackCooldown: 0,
        attackAnimTimer: 0,
        attackAngle: 0,
        walkAnimTimer: 0,
        idleAnimTimer: 0,
        attackRange: mOv?.attackRange ?? mBase.attackRange,
        sightRange: mOv?.sightRange ?? mBase.sightRange,
        moveSpeed: mOv?.moveSpeed ?? mBase.moveSpeed,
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
      this.minions.push(minion);
      this.dispatchActionTrigger('unit_spawned', { unit: minion, team: minion.team });
    }
  }

  getCreepTemplate(kind: CreepKind) {
    return getCreepTemplate(kind);
  }

  createHero(heroId: HeroId, team: Team, isPlayer: boolean, overrideKey?: string): HeroEntity {
    return createHero(this, heroId, team, isPlayer, overrideKey);
  }

  getPlayer(): HeroEntity {
    return (this.heroes.find((h) => h.isPlayer) ?? this.heroes[0]) as HeroEntity;
  }

  getEnemy(): HeroEntity {
    return (this.heroes.find((h) => !h.isPlayer) ?? this.heroes[1]) as HeroEntity;
  }

  getEffectiveStats(hero: HeroEntity): EffectiveStats {
    return getEffectiveStats(this, hero);
  }

  isNearShop(hero: HeroEntity): boolean {
    return isNearShop(this, hero);
  }

  canUseShop(hero: HeroEntity): boolean {
    return canUseShop(this, hero);
  }

  buyItem(hero: HeroEntity, itemId: string): boolean {
    return buyItem(this, hero, itemId);
  }

  sellItem(hero: HeroEntity, itemId: string): boolean {
    return sellItem(this, hero, itemId);
  }

  getBuybackCost(hero: HeroEntity): number {
    return getBuybackCost(this, hero);
  }

  respawnHeroAtPosition(h: HeroEntity, x: number, y: number) {
    respawnHeroAtPosition(this, h, x, y);
  }

  respawnHeroAtFountain(h: HeroEntity) {
    respawnHeroAtFountain(this, h);
  }

  buybackPlayer(): boolean {
    return buybackPlayer(this);
  }

  resolveWorldCollisions(e: { x: number; y: number; radius?: number }) {
    this.jps.resolveCircleCollision(e, e.radius || HERO_RADIUS);
  }

  getMinionWaypoint(minion: MinionEntity, target: CombatEntity): Point {
    return getMinionWaypoint(this, minion, target);
  }

  getLanePaths(): MapPath[] {
    return getLanePaths();
  }

  resolvePathLaneKey(path: MapPath): UnitLane {
    return resolvePathLaneKey(this, path);
  }

  resolveNearestLane(x: number, y: number): UnitLane {
    return resolveNearestLane(this, x, y);
  }

  resolveMinionLaneForward(path: MapPath, team: Team): boolean {
    return resolveMinionLaneForward(path, team);
  }

  assignMinionLanePath(m: MinionEntity, preferredPathId?: string, preferredPointIndex?: number) {
    assignMinionLanePath(this, m, preferredPathId, preferredPointIndex);
  }

  getMinionFlowField(m: MinionEntity): { field: VectorFlowField; isFinalPoint: boolean } | null {
    return getMinionFlowField(this, m);
  }

  clampWalkable(wx: number, wy: number, radius = HERO_RADIUS): Point {
    return clampWalkable(this, wx, wy, radius);
  }

  setHeroPath(hero: HeroEntity, gx: number, gy: number) {
    this.cancelRecall(hero);
    const dest = this.clampWalkable(gx, gy);
    hero.lastPathGoal = { x: dest.x, y: dest.y };
    hero.path = this.jps.findPath(hero.x, hero.y, dest.x, dest.y);
  }

  handleGroundOrAttackClick(wx: number, wy: number, isAttackMove = false) {
    if (this.phase !== 'PLAYING') return;
    const p = this.getPlayer();
    if (!p || p.respawnTimer > 0 || p.dash) return;
    this.cancelRecall(p);
    p.stopped = false;

    const hit = this.findEntityAt(wx, wy);
    if (hit && hit.team !== p.team && hit.hp > 0) {
      p.attackTargetId = hit.id;
      p.attackMoveTarget = null;
      p.attackInPlace = true;
      p.path = [];
      p.lastPathGoal = null;
      this.attackMovePending = false;
      this.moveClickPulse = { x: hit.x, y: hit.y, t: 0 };
      return;
    }

    if (!getGameSettings(MAP_DATA).allowMouseMove) {
      this.attackMovePending = false;
      return;
    }

    if (isAttackMove || this.attackMovePending) {
      p.attackMoveTarget = this.clampWalkable(wx, wy);
      p.attackTargetId = null;
      p.attackInPlace = true;
      this.attackMovePending = false;
      this.setHeroPath(p, wx, wy);
      this.moveClickPulse = { x: wx, y: wy, t: 0 };
      return;
    }

    p.attackTargetId = null;
    p.attackMoveTarget = null;
    p.attackInPlace = false;
    this.setHeroPath(p, wx, wy);
    this.moveClickPulse = { x: wx, y: wy, t: 0 };
  }

  followCursor(wx: number, wy: number) {
    if (this.phase !== 'PLAYING') return;
    if (!getGameSettings(MAP_DATA).allowMouseMove) return;
    const p = this.getPlayer();
    if (!p || p.respawnTimer > 0 || p.dash) return;
    this.cancelRecall(p);
    p.stopped = false;
    p.attackTargetId = null;
    p.attackMoveTarget = null;
    p.attackInPlace = false;
    this.attackMovePending = false;

    const dest = this.clampWalkable(wx, wy);
    if (dist(p.x, p.y, dest.x, dest.y) < 10) {
      p.path = [];
      p.lastPathGoal = null;
      return;
    }

    if (this.jps.hasLineOfSight(p.x, p.y, dest.x, dest.y)) {
      p.lastPathGoal = { x: dest.x, y: dest.y };
      p.path = [{ x: dest.x, y: dest.y }];
    } else if (
      p.path.length === 0 ||
      !p.lastPathGoal ||
      dist(p.lastPathGoal.x, p.lastPathGoal.y, dest.x, dest.y) > 24
    ) {
      this.setHeroPath(p, dest.x, dest.y);
    }
  }

  stopPlayerActions() {
    if (this.phase !== 'PLAYING') return;
    const p = this.getPlayer();
    if (!p || p.respawnTimer > 0) return;
    p.path = [];
    p.lastPathGoal = null;
    p.attackTargetId = null;
    p.attackMoveTarget = null;
    p.attackInPlace = false;
    this.cancelRecall(p);
    p.stopped = true;
    this.attackMovePending = false;
    this.addFloatingText(p.x, p.y - 38, 'Stop', '#cbd5e1', 0.85);
  }

  triggerAttackMoveCommand(wx?: number, wy?: number) {
    if (this.phase !== 'PLAYING') return;
    const p = this.getPlayer();
    if (!p || p.respawnTimer > 0 || p.dash) return;
    this.cancelRecall(p);
    p.stopped = false;

    if (wx !== undefined && wy !== undefined) {
      this.handleGroundOrAttackClick(wx, wy, true);
      return;
    }

    const st = this.getEffectiveStats(p);
    const nearest = this.findLowestHpEnemy(p, st.attackRange + 160, true, true);
    if (nearest) {
      const reach = st.attackRange + (nearest.radius || 0) + 6;
      if (dist(p.x, p.y, nearest.x, nearest.y) <= reach && p.attackCooldown <= 0) {
        p.headingAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
        if (Math.abs(nearest.x - p.x) > 1) {
          p.facing = nearest.x >= p.x ? 1 : -1;
        }
        this.performAutoAttack(p, nearest, st);
      }
      p.attackTargetId = nearest.id;
      p.attackMoveTarget = null;
      p.attackInPlace = true;
      p.path = [];
      p.lastPathGoal = null;
      this.moveClickPulse = { x: nearest.x, y: nearest.y, t: 0 };
    } else {
      p.attackTargetId = null;
      p.attackMoveTarget = null;
      p.attackInPlace = true;
      p.path = [];
      p.lastPathGoal = null;
    }
  }

  findEntityAt(wx: number, wy: number): CombatEntity | null {
    let best: CombatEntity | null = null;
    let bestD = Infinity;
    for (const e of [...this.heroes, ...this.minions, ...this.creeps, ...this.towers]) {
      if (e.hp <= 0 || ('hidden' in e && e.hidden)) continue;
      if ('respawnTimer' in e && e.respawnTimer > 0 && 'heroId' in e) continue;
      if (!this.isEntityVisibleToPlayer(e)) continue;
      const r = (e.radius || 16) + 12;
      const d = dist(wx, wy, e.x, e.y);
      if (d <= r && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  updateTargetHighlights(viewW = 1280, viewH = 720) {
    const p = this.getPlayer();
    let hovered: CombatEntity | null = null;
    if (this.pointerActive) {
      const pointer = screenToWorld(
        this.pointerScreenX,
        this.pointerScreenY,
        this.camX,
        this.camY,
        viewW,
        viewH
      );
      hovered = this.findEntityAt(pointer.x, pointer.y);
    }
    this.hoveredTargetId = hovered ? hovered.id : null;

    if (!p || p.hp <= 0 || p.respawnTimer > 0) {
      this.predictedTargetId = null;
      return;
    }

    if (hovered && hovered.team !== p.team) {
      this.predictedTargetId = hovered.id;
      return;
    }

    if (p.attackTargetId) {
      const cur = this.findById(p.attackTargetId);
      if (cur && cur.hp > 0 && cur.team !== p.team && this.isEntityVisibleToPlayer(cur)) {
        this.predictedTargetId = cur.id;
        return;
      }
    }

    const st = this.getEffectiveStats(p);
    const nearest = this.findNearestEnemy(p, st.attackRange + 160, true, true);
    this.predictedTargetId = nearest ? nearest.id : null;
  }

  cancelRecall(hero: HeroEntity, label?: string) {
    if (hero.recallTimer <= 0) return;
    hero.recallTimer = 0;
    if (label) {
      this.addFloatingText(hero.x, hero.y - 40, label, '#fca5a5', 0.95);
    }
  }

  startRecall(hero: HeroEntity) {
    if (hero.respawnTimer > 0 || hero.dash) return;
    hero.recallTimer = RECALL_DURATION;
    hero.path = [];
    hero.lastPathGoal = null;
    hero.attackTargetId = null;
    hero.attackMoveTarget = null;
    hero.attackInPlace = false;
    hero.stopped = false;
    this.addFloatingText(hero.x, hero.y - 40, 'Channeling Recall…', '#93c5fd', 1.0);
  }

  castAbilityFromHud(hero: HeroEntity, key: AbilityKey) {
    castAbilityFromHud(this, hero, key);
  }

  castAbility(hero: HeroEntity, key: AbilityKey, wx: number, wy: number) {
    castAbility(this, hero, key, wx, wy);
  }

  unitsInRadius(x: number, y: number, r: number, friendlyTeam?: Team): CombatEntity[] {
    return unitsInRadius(this, x, y, r, friendlyTeam);
  }

  dealDamage(
    src: CombatEntity | { team: Team } | null,
    tgt: CombatEntity,
    amount: number,
    type: 'physical' | 'magic' | 'true'
  ) {
    dealDamage(this, src, tgt, amount, type);
  }

  hasLivingEnemyTarget(hero: HeroEntity): boolean {
    if (!hero.attackTargetId) return false;
    const target = this.findById(hero.attackTargetId);
    return Boolean(target && target.hp > 0 && target.team !== hero.team);
  }

  applySlow(t: CombatEntity, amt: number, dur: number) {
    applySlow(t, amt, dur);
  }

  applyRoot(t: CombatEntity, dur: number) {
    applyRoot(t, dur);
  }

  applyStun(t: CombatEntity, dur: number) {
    applyStun(this, t, dur);
  }

  knockback(t: CombatEntity, fx: number, fy: number, power: number) {
    knockback(this, t, fx, fy, power);
  }

  onUnitDeath(unit: CombatEntity, killer: CombatEntity | { team: Team } | null) {
    onUnitDeath(this, unit, killer);
  }

  endMatch(title: string, reason: string) {
    this.phase = 'GAME_OVER';
    this.endTitle = title;
    this.endReason = reason;
  }

  spawnBurst(x: number, y: number, color: string, count: number) {
    if (getCachedOptionsPrefs().particlesEnabled === false) return;
    this.particlePool.spawnBurst(x, y, color, count);
  }

  addFloatingText(x: number, y: number, text: string, color: string, scale = 1) {
    this.floatingTexts.push({ x, y, text, color, life: 1.1, maxLife: 1.1, scale });
  }

  addKillFeed(text: string) {
    this.killFeed.unshift({ id: this.killFeedId++, text, life: 5 });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  updateCamera(dt: number, viewW = 1280, viewH = 720) {
    this.lastViewW = viewW;
    this.lastViewH = viewH;
    updateCamera(this, dt, viewW, viewH);
  }

  updateGoldMines(...args: Parameters<typeof updateGoldMines> extends [EngineInternals, ...infer R] ? R : never) {
    updateGoldMines(this, ...args);
  }

  dispatchActionTrigger(eventType: MapTriggerType, ctx: ActionTriggerContext) {
    dispatchActionTrigger(this, eventType, ctx);
  }

  update(dt: number, viewW = 1280, viewH = 720) {
    if (this.phase !== 'PLAYING') return;

    this.lastViewW = viewW;
    this.lastViewH = viewH;
    this.scriptClaimedGamepadMove = false;

    const settings = getGameSettings(MAP_DATA);
    dt *= settings.gameSpeedMultiplier;
    this.matchTime += dt;

    const scriptOutcome = this.scriptRuntime.onUpdate(this, dt);
    if (!scriptOutcome.skipDefaultUpdate) {
      const trackRegions =
        HAS_CLOSED_REGIONS && CLOSED_REGIONS_CHECK && CLOSED_REGIONS_TRIGGER_CHECK
          ? beginActionRegionTick()
          : false;
      for (const h of this.heroes) {
        updateHero(this, h, dt);
        if (trackRegions) trackEntityInActionRegions(h);
      }
      for (const m of this.minions) {
        updateMinion(this, m, dt);
        if (trackRegions) trackEntityInActionRegions(m);
      }
      for (const c of this.creeps) {
        updateCreep(this, c, dt);
        if (trackRegions) trackEntityInActionRegions(c);
      }
      if (getGameSettings(MAP_DATA).physicsEnabled) {
        resolveUnitCollisions(this);
      }
      for (const t of this.towers) {
        updateTower(this, t, dt);
        if (trackRegions) trackEntityInActionRegions(t);
      }
      if (trackRegions) finishActionRegionTick(this);
      updateGameActionRules(this, dt, false);
      updateProjectiles(this, dt);
      updateZones(this, dt);
      updateTraps(this, dt);
      updateTransientEffects(this, dt);

      this.aiDecisionTimer += dt;
      if (this.aiDecisionTimer >= 0.25) {
        this.aiDecisionTimer = 0;
        runAI(this);
      }
    } else {
      updateTransientEffects(this, dt);
    }

    this.scriptRuntime.onAfterUpdate(this, dt);
    this.updateCamera(dt, viewW, viewH);
    this.minions = this.minions.filter((m) => m.hp > 0);
    this.updateFogOfWar();
    this.updateTargetHighlights(viewW, viewH);
  }

  spawnWaveFromAction(action?: import('../gameActions').MapActionDef) {
    spawnWaveFromAction(this, action);
  }

  tryAutoCastThirdSkill(h: HeroEntity, st: EffectiveStats) {
    tryAutoCastThirdSkill(this, h, st);
  }

  finishDash(h: HeroEntity) {
    finishDash(this, h);
  }

  findById(id: string): CombatEntity | undefined {
    for (const h of this.heroes) if (h.id === id) return h;
    for (const m of this.minions) if (m.id === id) return m;
    for (const c of this.creeps) if (c.id === id) return c;
    for (const t of this.towers) if (t.id === id) return t;
    return undefined;
  }

  findNearestEnemy(
    src: CombatEntity,
    range: number,
    includeTowers = true,
    includeNeutral = false
  ): CombatEntity | null {
    let bestUnit: CombatEntity | null = null;
    let bestUnitD = range;
    const restrictToPlayerVision = 'isPlayer' in src && src.isPlayer && this.isFogEnabled();
    const considerUnit = (e: CombatEntity) => {
      if (e.hp <= 0 || e.team === src.team || ('hidden' in e && e.hidden)) return;
      if (restrictToPlayerVision && !this.isEntityVisibleToPlayer(e)) return;
      const radius = e.radius || 0;
      const dx = src.x - e.x;
      const dy = src.y - e.y;
      const distanceSq = dx * dx + dy * dy;
      const maxDistance = bestUnitD + radius;
      if (distanceSq <= maxDistance * maxDistance) {
        const effectiveDistance = Math.sqrt(distanceSq) - radius;
        if (effectiveDistance > bestUnitD) return;
        bestUnitD = effectiveDistance;
        bestUnit = e;
      }
    };

    for (const e of this.heroes) considerUnit(e);
    for (const e of this.minions) considerUnit(e);
    if (includeNeutral) {
      for (const e of this.creeps) considerUnit(e);
    }
    if (bestUnit) return bestUnit;

    if (includeTowers) {
      let bestTower: CombatEntity | null = null;
      let bestTowerD = range;
      for (const t of this.towers) {
        if (t.hp <= 0 || t.team === src.team) continue;
        if (restrictToPlayerVision && !this.isEntityVisibleToPlayer(t)) continue;
        const effectiveD = dist(src.x, src.y, t.x, t.y) - t.radius;
        if (effectiveD <= bestTowerD) {
          bestTowerD = effectiveD;
          bestTower = t;
        }
      }
      return bestTower;
    }

    return null;
  }

  findLowestHpEnemy(
    src: CombatEntity,
    range: number,
    includeTowers = true,
    includeNeutral = false
  ): CombatEntity | null {
    const restrictToPlayerVision = 'isPlayer' in src && src.isPlayer && this.isFogEnabled();
    const candidates: CombatEntity[] = includeNeutral
      ? [...this.heroes, ...this.minions, ...this.creeps]
      : [...this.heroes, ...this.minions];
    const nearbyUnits = candidates.filter(
      (e) =>
        e.hp > 0 &&
        !('hidden' in e && e.hidden) &&
        e.team !== src.team &&
        (!restrictToPlayerVision || this.isEntityVisibleToPlayer(e)) &&
        dist(src.x, src.y, e.x, e.y) - (e.radius || 0) <= range
    );
    if (nearbyUnits.length > 0) {
      const distanceTo = (target: CombatEntity) =>
        dist(src.x, src.y, target.x, target.y) - (target.radius || 0);
      nearbyUnits.sort((a, b) => a.hp - b.hp || distanceTo(a) - distanceTo(b));
      return nearbyUnits[0];
    }

    if (!includeTowers) return null;
    const nearbyTowers = this.towers.filter(
      (t) =>
        t.hp > 0 &&
        t.team !== src.team &&
        (!restrictToPlayerVision || this.isEntityVisibleToPlayer(t)) &&
        dist(src.x, src.y, t.x, t.y) - t.radius <= range
    );
    nearbyTowers.sort(
      (a, b) =>
        a.hp - b.hp ||
        dist(src.x, src.y, a.x, a.y) - a.radius - (dist(src.x, src.y, b.x, b.y) - b.radius)
    );
    return nearbyTowers[0] ?? null;
  }

  performAutoAttack(src: HeroEntity, tgt: CombatEntity, st: EffectiveStats) {
    performAutoAttack(this, src, tgt, st);
  }

  performAttackInPlace(src: HeroEntity, st: EffectiveStats) {
    performAttackInPlace(this, src, st);
  }

  levelUp(h: HeroEntity) {
    levelUpHero(this, h);
  }

  isPointUnsafeForAi(hero: HeroEntity, x: number, y: number): boolean {
    return isPointUnsafeForAi(this, hero, x, y);
  }

  runAI() {
    runAI(this);
  }

  exportMatchState(): SerializedMatchState {
    return exportMatchState(this);
  }

  restoreMatchState(snapshot: SerializedMatchState, targetPhase: GamePhase = 'PLAYING') {
    restoreMatchState(this, snapshot, targetPhase);
  }
}
