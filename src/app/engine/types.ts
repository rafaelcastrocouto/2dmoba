import type {
  CombatEntity,
  Difficulty,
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
import type { JumpPointFinder, VectorFlowField } from '../pathfinding';
import type { ParticlePool } from '../particles';
import type { MapScriptRuntime } from './scripts';

export interface ActionTriggerContext {
  unit?: CombatEntity;
  killer?: CombatEntity | { team: Team } | null;
  team?: Team;
  dt?: number;
  pathId?: string;
}

export interface EngineInternals {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
  laneFlowFields: Map<UnitLane, VectorFlowField[]>;
  mineProximityTimer: number;
  minePresence: { blue: boolean; red: boolean }[];
  actionTimerState: Record<string, number>;
  actionRegionOccupancy: Record<string, string[]>;
  liveTileWalkability: Record<string, 'walkable' | 'blocked'>;
  particleEmitterStates: Record<string, boolean>;
  particleEmitterAccumulators: Record<string, { accumulator: number }>;
  scriptState: Record<string, unknown>;
  mapOptions: Record<string, string | number | boolean>;
  scriptRuntime: MapScriptRuntime;
  fogGrid: Uint8Array;
  fogCols: number;
  fogRows: number;
  heroGrounded: Set<string>;

  mapId: string;
  playerHeroId: HeroId;
  phase: GamePhase;
  difficulty: Difficulty;
  matchTime: number;
  winner: Team | null;
  endTitle: string;
  endReason: string;

  heroes: HeroEntity[];
  minions: MinionEntity[];
  creeps: JungleCreepEntity[];
  towers: TowerEntity[];
  goldMines: GoldMineState[];
  projectiles: Projectile[];
  traps: Trap[];
  zones: Zone[];
  slashes: SlashEffect[];
  particlePool: ParticlePool;
  floatingTexts: FloatingText[];
  killFeed: KillFeedItem[];
  killFeedId: number;

  waveTimer: number;
  passiveGoldTimer: number;
  aiDecisionTimer: number;

  camX: number;
  camY: number;
  camLookOffsetX: number;
  camLookOffsetY: number;
  cameraLocked: boolean;
  cameraPanEnabled: boolean;
  cameraPanAmount: number;
  autoCastThirdSkill: boolean;
  attackMovePending: boolean;
  hoveredTargetId: string | null;
  predictedTargetId: string | null;
  pointerScreenX: number;
  pointerScreenY: number;
  pointerActive: boolean;
  moveClickPulse: { x: number; y: number; t: number } | null;
  keyboardMove: KeyboardMoveState | null;
  touchMove: { dx: number; dy: number } | null;
  gamepadMove: { dx: number; dy: number } | null;
  gamepadStickMove: { dx: number; dy: number } | null;
  gamepadDpad: { up: boolean; down: boolean; left: boolean; right: boolean } | null;
  gamepadAim: { dx: number; dy: number } | null;
  scriptClaimedGamepadMove: boolean;
  lastViewW: number;
  lastViewH: number;

  rebuildGame(): void;
  getPlayer(): HeroEntity;
  getEnemy(): HeroEntity;
  findById(id: string): CombatEntity | undefined;
  clampWalkable(wx: number, wy: number, radius?: number): Point;
  resolveWorldCollisions(e: { x: number; y: number; radius?: number }): void;
  setHeroPath(hero: HeroEntity, gx: number, gy: number): void;
  cancelRecall(hero: HeroEntity, label?: string): void;
  addFloatingText(x: number, y: number, text: string, color: string, scale?: number): void;
  addKillFeed(text: string): void;
  spawnBurst(x: number, y: number, color: string, count: number): void;
  endMatch(title: string, reason: string): void;
  isEntityVisibleToPlayer(e: CombatEntity): boolean;
  isWorldPosVisibleToPlayer(wx: number, wy: number): boolean;
  isWorldPosExploredByPlayer(wx: number, wy: number): boolean;
  hasLivingEnemyTarget(hero: HeroEntity): boolean;
  resolveNearestLane(x: number, y: number): UnitLane;
  assignMinionLanePath(m: MinionEntity, preferredPathId?: string, preferredPointIndex?: number): void;
  getMinionFlowField(m: MinionEntity): { field: VectorFlowField; isFinalPoint: boolean } | null;
  getMinionWaypoint(minion: MinionEntity, target: CombatEntity): Point;
  getLanePaths(): import('../constants').MapPath[];
  resolvePathLaneKey(path: import('../constants').MapPath): UnitLane;
  resolveMinionLaneForward(path: import('../constants').MapPath, team: Team): boolean;
  getEffectiveStats(hero: HeroEntity): import('../types').EffectiveStats;
  findNearestEnemy(src: CombatEntity, range: number, includeTowers?: boolean, includeNeutral?: boolean): CombatEntity | null;
  findLowestHpEnemy(src: CombatEntity, range: number, includeTowers?: boolean, includeNeutral?: boolean): CombatEntity | null;
  unitsInRadius(x: number, y: number, r: number, friendlyTeam?: Team): CombatEntity[];
  dealDamage(src: CombatEntity | { team: Team } | null, tgt: CombatEntity, amount: number, type: 'physical' | 'magic' | 'true'): void;
  applySlow(t: CombatEntity, amt: number, dur: number): void;
  applyRoot(t: CombatEntity, dur: number): void;
  applyStun(t: CombatEntity, dur: number): void;
  knockback(t: CombatEntity, fx: number, fy: number, power: number): void;
  onUnitDeath(unit: CombatEntity, killer: CombatEntity | { team: Team } | null): void;
  performAutoAttack(src: HeroEntity, tgt: CombatEntity, st: import('../types').EffectiveStats): void;
  performAttackInPlace(src: HeroEntity, st: import('../types').EffectiveStats): void;
  levelUp(h: HeroEntity): void;
  castAbility(hero: HeroEntity, key: import('../types').AbilityKey, wx: number, wy: number): void;
  finishDash(h: HeroEntity): void;
  tryAutoCastThirdSkill(h: HeroEntity, st: import('../types').EffectiveStats): void;
  createHero(heroId: HeroId, team: Team, isPlayer: boolean, overrideKey?: string): HeroEntity;
  respawnHeroAtPosition(h: HeroEntity, x: number, y: number): void;
  dispatchActionTrigger(eventType: import('../gameActions').MapTriggerType, ctx: ActionTriggerContext): void;
  isPointUnsafeForAi(hero: HeroEntity, x: number, y: number): boolean;
  initFogGrid(initialRows?: string[]): void;
  updateFogOfWar(): void;
  exportFogGrid(): string[];
  setTileWalkable(col: number, row: number, walkable: boolean): void;
  findPath(x1: number, y1: number, x2: number, y2: number): Point[];
  setCamera(x: number, y: number, viewW?: number, viewH?: number): void;
  compileMapScripts(): void;
  renderScriptWorld(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void;
  renderScriptScreen(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void;
  renderScriptMinimap(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    worldWidth: number,
    worldHeight: number
  ): void;
  handleScriptGroundClick(wx: number, wy: number, button: number, isAttackMove?: boolean): boolean;
  handleScriptPointerDown(
    wx: number,
    wy: number,
    screenX: number,
    screenY: number,
    button: number,
    shiftKey: boolean,
    ctrlKey: boolean,
    altKey: boolean,
    isAttackMove?: boolean
  ): boolean;
  handleScriptPointerMove(
    wx: number,
    wy: number,
    screenX: number,
    screenY: number,
    button: number,
    shiftKey: boolean,
    ctrlKey: boolean,
    altKey: boolean
  ): void;
  handleScriptPointerUp(
    wx: number,
    wy: number,
    screenX: number,
    screenY: number,
    button: number,
    shiftKey: boolean,
    ctrlKey: boolean,
    altKey: boolean
  ): void;
  handleScriptMinimapClick(wx: number, wy: number, button: number): boolean;
  handleScriptHudAction(actionId: string, payload?: unknown): boolean;
  handleScriptKeyDown(key: string, event: KeyboardEvent): boolean;
  handleScriptGamepadButton(action: string, buttonIndex: number): boolean;
  exportMatchState(): SerializedMatchState;
}
