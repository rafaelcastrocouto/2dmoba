import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  BLUE_TOWER_POS,
  applyMapData,
  CELL_SIZE,
  cloneMapData,
  decodeCustomLayerTiles,
  DEFAULT_RANGE,
  encodeCustomLayerTilesToAscii,
  getMapPaths,
  getMapSettings,
  GOLD_MINE_BONUS_GOLD,
  GOLD_MINE_BONUS_XP,
  GOLD_MINE_CAPTURE_RADIUS,
  GOLD_MINE_CAPTURE_TIME,
  GOLD_MINE_COOLDOWN,
  GAME_SPEED_MULTIPLIER,
  GRID_COLS,
  GRID_ROWS,
  HERO_CONFIGS,
  HERO_RADIUS,
  JUNGLE_CAMPS,
  MAP_DATA,
  type MapPath,
  MAX_HERO_ITEMS,
  MELEE_RANGE,
  MINION_RADIUS,
  RECALL_DURATION,
  RED_FORGE_POS,
  RED_FOUNTAIN,
  RED_TOWER_POS,
  SHOP_INTERACT_RANGE,
  SHOP_ITEMS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { getMapScale, screenToWorld } from './camera';
import {
  buildLaneFlowFields,
  buildMapObstaclesAndJPS,
  clamp,
  dist,
  JumpPointFinder,
  pointToSegmentDist,
  resolveLaneId,
  VectorFlowField,
} from './pathfinding';
import {
  isPointInClosedPolygon,
  type MapActionDef,
  type MapActionRule,
  type MapConditionDef,
  type MapTriggerType,
  type RuleUnitKindFilter,
} from './mapActions';
import { sfx } from './sound';
import {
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
  Particle,
  Point,
  Projectile,
  SerializedMatchState,
  SerializedProjectile,
  SlashEffect,
  Team,
  TowerEntity,
  Trap,
  UnitLane,
  Zone,
} from './types';

let uid = 1;
const nextId = (p: string) => `${p}_${uid++}`;

function enemyOf(team: Team): Team {
  return team === 'blue' ? 'red' : 'blue';
}

function isHero(e: CombatEntity): e is HeroEntity {
  return 'heroId' in e;
}

function isMinion(e: CombatEntity): e is MinionEntity {
  return 'type' in e && e.type === 'minion';
}

function isCreep(e: CombatEntity): e is JungleCreepEntity {
  return 'type' in e && e.type === 'creep';
}

function isTower(e: CombatEntity): e is TowerEntity {
  return e.id.startsWith('tower');
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function shortestAngleDiff(from: number, to: number): number {
  return normalizeAngle(to - from);
}

function steerHeading(
  unit: { headingAngle: number; facing: 1 | -1; turnRate: number },
  targetAngle: number,
  dt: number
): number {
  const diff = shortestAngleDiff(unit.headingAngle, targetAngle);
  const maxStep = unit.turnRate * dt;
  if (Math.abs(diff) <= maxStep) {
    unit.headingAngle = normalizeAngle(targetAngle);
  } else {
    unit.headingAngle = normalizeAngle(unit.headingAngle + Math.sign(diff) * maxStep);
  }
  const cosH = Math.cos(unit.headingAngle);
  if (cosH > 0.12) unit.facing = 1;
  else if (cosH < -0.12) unit.facing = -1;
  return Math.abs(shortestAngleDiff(unit.headingAngle, targetAngle));
}

function stepUnitWithTurn(
  unit: {
    x: number;
    y: number;
    headingAngle: number;
    facing: 1 | -1;
    turnRate: number;
    walkAnimTimer: number;
  },
  targetAngle: number,
  maxMoveDist: number,
  speed: number,
  dt: number,
  isWaypoint = false
): number {
  const angleDiff = steerHeading(unit, targetAngle, dt);
  // Traditional MOBA turn commitment: sharp reversals (> ~66 deg) pivot in place first,
  // and very close waypoints align before stepping so units never orbit a point.
  if (angleDiff > 1.15 || (isWaypoint && maxMoveDist < 36 && angleDiff > 0.45)) {
    unit.walkAnimTimer += dt * 0.65;
    return angleDiff;
  }
  const alignScale =
    angleDiff <= 0.22 ? 1 : Math.max(0.22, Math.cos((angleDiff - 0.22) * 0.85));
  const step = Math.min(speed * alignScale * dt, maxMoveDist);
  unit.x += Math.cos(unit.headingAngle) * step;
  unit.y += Math.sin(unit.headingAngle) * step;
  unit.walkAnimTimer += dt * (0.45 + 0.55 * alignScale);
  return angleDiff;
}

/**
 * React-free, canvas-free MOBA simulation engine.
 * Owns all mutable match entities, AI behavior, pathfinding, and collision state so
 * the render loop can stay lightweight and full matches can serialize cleanly to JSON.
 */
export interface ActionTriggerContext {
  unit?: CombatEntity;
  killer?: CombatEntity | { team: Team } | null;
  team?: Team;
  dt?: number;
  pathId?: string;
}

export class MobaEngine {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
  laneFlowFields: Map<UnitLane, VectorFlowField[]>;
  private mineProximityTimer = 0;
  private minePresence: { blue: boolean; red: boolean }[] = [];
  private actionTimerState: Record<string, number> = {};
  private liveTileWalkability: Record<string, 'walkable' | 'blocked'> = {};
  private fogGrid: Uint8Array = new Uint8Array(0);
  private fogCols = 0;
  private fogRows = 0;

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
  particles: Particle[] = [];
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
  gamepadAim: { dx: number; dy: number } | null = null;
  private heroGrounded = new Set<string>();

  constructor() {
    const built = buildMapObstaclesAndJPS();
    this.jps = built.jps;
    this.obstacles = built.obstacles;
    this.floorDebris = built.floorDebris;
    this.laneFlowFields = built.laneFlowFields;
    this.startNewMatch('heracles', 'champion', 'START_MENU');
  }

  rebuildMap() {
    const built = buildMapObstaclesAndJPS();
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
      this.laneFlowFields = buildLaneFlowFields(this.jps, getMapPaths(MAP_DATA));
    } else {
      this.laneFlowFields = built.laneFlowFields;
    }
  }

  hasFogGrid(): boolean {
    return (
      this.fogCols > 0 &&
      this.fogRows > 0 &&
      this.fogGrid.length === this.fogCols * this.fogRows
    );
  }

  isFogEnabled(): boolean {
    return getMapSettings(MAP_DATA).fogOfWar && this.hasFogGrid();
  }

  getFogDimensions(): { cols: number; rows: number } {
    return { cols: this.fogCols, rows: this.fogRows };
  }

  getFogCode(col: number, row: number): number {
    if (!this.isFogEnabled()) return 2;
    const cc = clamp(col, 0, this.fogCols - 1);
    const rr = clamp(row, 0, this.fogRows - 1);
    return this.fogGrid[rr * this.fogCols + cc];
  }

  isDeepFogCell(col: number, row: number): boolean {
    if (!this.isFogEnabled()) return false;
    if (col < 0 || col >= this.fogCols || row < 0 || row >= this.fogRows) return false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (this.getFogCode(col + dc, row + dr) !== 0) return false;
      }
    }
    return true;
  }

  isWorldPosVisibleToPlayer(wx: number, wy: number): boolean {
    if (!this.isFogEnabled()) return true;
    const col = clamp(Math.floor(wx / CELL_SIZE), 0, this.fogCols - 1);
    const row = clamp(Math.floor(wy / CELL_SIZE), 0, this.fogRows - 1);
    return this.fogGrid[row * this.fogCols + col] === 2;
  }

  isWorldPosExploredByPlayer(wx: number, wy: number): boolean {
    if (!this.isFogEnabled()) return true;
    const col = clamp(Math.floor(wx / CELL_SIZE), 0, this.fogCols - 1);
    const row = clamp(Math.floor(wy / CELL_SIZE), 0, this.fogRows - 1);
    return this.fogGrid[row * this.fogCols + col] !== 0;
  }

  isEntityVisibleToPlayer(e: CombatEntity): boolean {
    if (!this.isFogEnabled()) return true;
    const playerTeam = this.getPlayer()?.team ?? 'blue';
    if (e.team === playerTeam) return true;
    if (isTower(e)) return this.isWorldPosExploredByPlayer(e.x, e.y);
    return this.isWorldPosVisibleToPlayer(e.x, e.y);
  }

  private revealFogCircle(wx: number, wy: number, radius: number): void {
    if (!this.hasFogGrid() || radius <= 0) return;
    const minC = clamp(Math.floor((wx - radius) / CELL_SIZE), 0, this.fogCols - 1);
    const maxC = clamp(Math.floor((wx + radius) / CELL_SIZE), 0, this.fogCols - 1);
    const minR = clamp(Math.floor((wy - radius) / CELL_SIZE), 0, this.fogRows - 1);
    const maxR = clamp(Math.floor((wy + radius) / CELL_SIZE), 0, this.fogRows - 1);
    const radiusSq = radius * radius;
    for (let r = minR; r <= maxR; r++) {
      const cy = (r + 0.5) * CELL_SIZE;
      const dy = cy - wy;
      const dySq = dy * dy;
      const rowOffset = r * this.fogCols;
      for (let c = minC; c <= maxC; c++) {
        const cx = (c + 0.5) * CELL_SIZE;
        const dx = cx - wx;
        if (dx * dx + dySq <= radiusSq) {
          this.fogGrid[rowOffset + c] = 2;
        }
      }
    }
  }

  initFogGrid(initialRows?: string[]): void {
    this.fogCols = Math.max(1, GRID_COLS);
    this.fogRows = Math.max(1, GRID_ROWS);
    this.fogGrid = new Uint8Array(this.fogCols * this.fogRows);
    if (Array.isArray(initialRows) && initialRows.length > 0) {
      const rows = Math.min(this.fogRows, initialRows.length);
      for (let r = 0; r < rows; r++) {
        const line = initialRows[r];
        if (typeof line !== 'string') continue;
        const cols = Math.min(this.fogCols, line.length);
        const rowOffset = r * this.fogCols;
        for (let c = 0; c < cols; c++) {
          const ch = line[c];
          this.fogGrid[rowOffset + c] = ch === 'N' ? 2 : ch === 'H' ? 1 : 0;
        }
      }
    }
    this.updateFogOfWar();
  }

  exportFogGrid(): string[] {
    if (!this.hasFogGrid()) return [];
    const out: string[] = new Array(this.fogRows);
    for (let r = 0; r < this.fogRows; r++) {
      const rowOffset = r * this.fogCols;
      let line = '';
      for (let c = 0; c < this.fogCols; c++) {
        const code = this.fogGrid[rowOffset + c];
        line += code === 2 ? 'N' : code === 1 ? 'H' : 'F';
      }
      out[r] = line;
    }
    return out;
  }

  updateFogOfWar(): void {
    if (this.fogCols !== GRID_COLS || this.fogRows !== GRID_ROWS || !this.hasFogGrid()) {
      this.fogCols = Math.max(1, GRID_COLS);
      this.fogRows = Math.max(1, GRID_ROWS);
      this.fogGrid = new Uint8Array(this.fogCols * this.fogRows);
    }
    if (!getMapSettings(MAP_DATA).fogOfWar) return;

    // Downgrade previously active sight tiles ('N' = 2) to explored half-fog ('H' = 1)
    for (let i = 0; i < this.fogGrid.length; i++) {
      if (this.fogGrid[i] === 2) this.fogGrid[i] = 1;
    }

    const playerTeam: Team = this.getPlayer()?.team ?? 'blue';
    for (const h of this.heroes) {
      if (h.hp <= 0 || h.respawnTimer > 0 || h.team !== playerTeam) continue;
      this.revealFogCircle(h.x, h.y, h.sightRange || HERO_CONFIGS[h.heroId].sightRange);
    }
    for (const m of this.minions) {
      if (m.hp <= 0 || m.team !== playerTeam) continue;
      this.revealFogCircle(m.x, m.y, m.sightRange || (m.isSummon ? 260 : 280));
    }
    for (const t of this.towers) {
      if (t.hp <= 0 || t.team !== playerTeam) continue;
      this.revealFogCircle(t.x, t.y, t.sightRange || 420);
    }

    const allyFountain = playerTeam === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    this.revealFogCircle(allyFountain.x, allyFountain.y, 420);
    const allyForge = playerTeam === 'blue' ? BLUE_FORGE_POS : RED_FORGE_POS;
    this.revealFogCircle(allyForge.x, allyForge.y, 300);

    for (const obs of this.obstacles) {
      if (obs.kind === 'buildingWatchtower' && (!obs.team || obs.team === playerTeam)) {
        this.revealFogCircle(obs.x, obs.y, 520);
      } else if (obs.kind === 'forgeBuilding' && (!obs.team || obs.team === playerTeam)) {
        this.revealFogCircle(obs.x, obs.y, 300);
      }
    }
    for (const mine of this.goldMines) {
      if (mine.owner === playerTeam) {
        this.revealFogCircle(mine.x, mine.y, 320);
      }
    }
  }

  startNewMatch(
    playerHeroId: HeroId,
    difficulty: Difficulty,
    phase: GamePhase = 'PLAYING',
    mapId: string = MAP_DATA.id
  ) {
    this.liveTileWalkability = {};
    this.actionTimerState = {};
    this.heroGrounded.clear();
    this.rebuildMap();
    const settings = getMapSettings(MAP_DATA);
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
    this.particles = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.attackMovePending = false;
    this.hoveredTargetId = null;
    this.predictedTargetId = null;
    this.moveClickPulse = null;
    this.keyboardMove = null;
    this.touchMove = null;
    this.gamepadMove = null;
    this.gamepadAim = null;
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
    const blueTowerHp = blueTowerOv?.hp ?? settings.towerMaxHp;
    const redTowerHp = redTowerOv?.hp ?? settings.towerMaxHp;
    this.towers = [
      {
        id: 'tower_blue',
        team: 'blue',
        lane: this.resolveNearestLane(BLUE_TOWER_POS.x, BLUE_TOWER_POS.y),
        x: BLUE_TOWER_POS.x,
        y: BLUE_TOWER_POS.y,
        radius: BLUE_TOWER_POS.radius,
        hp: blueTowerHp,
        maxHp: blueTowerHp,
        ad: blueTowerOv?.ad ?? settings.towerAd,
        armor: blueTowerOv?.armor ?? settings.towerArmor,
        attackSpeed: blueTowerOv?.attackSpeed ?? 0.9,
        range: blueTowerOv?.attackRange ?? settings.towerAttackRange,
        sightRange: blueTowerOv?.sightRange ?? 420,
        attackCooldown: 0,
        targetId: null,
        aggroHeroId: null,
        aggroHeroTimer: 0,
        hitFlash: 0,
      },
      {
        id: 'tower_red',
        team: 'red',
        lane: this.resolveNearestLane(RED_TOWER_POS.x, RED_TOWER_POS.y),
        x: RED_TOWER_POS.x,
        y: RED_TOWER_POS.y,
        radius: RED_TOWER_POS.radius,
        hp: redTowerHp,
        maxHp: redTowerHp,
        ad: redTowerOv?.ad ?? settings.towerAd,
        armor: redTowerOv?.armor ?? settings.towerArmor,
        attackSpeed: redTowerOv?.attackSpeed ?? 0.9,
        range: redTowerOv?.attackRange ?? settings.towerAttackRange,
        sightRange: redTowerOv?.sightRange ?? 420,
        attackCooldown: 0,
        targetId: null,
        aggroHeroId: null,
        aggroHeroTimer: 0,
        hitFlash: 0,
      },
    ];

    this.initializeActionTimers();
    this.dispatchActionTrigger('map_start', {});
    this.spawnJungleCreeps();
    this.initFogGrid(MAP_DATA.fog);

    const p = this.getPlayer();
    this.camX = p ? p.x : BLUE_FOUNTAIN.x + 250;
    this.camY = p ? p.y : BLUE_FOUNTAIN.y - 180;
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
        const objective = hero.team === 'blue' ? RED_TOWER_POS : BLUE_TOWER_POS;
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
      const isRanged = kind === 'ranged';
      const mOv = unitOv ?? MAP_DATA.unitOverrides?.[`minion_${kind}_${team}`];
      const mHp = mOv?.hp ?? (isRanged ? 140 : 200);
      const minion: MinionEntity = {
        id: `minion_procedural_${index}`,
        type: 'minion',
        kind,
        team,
        lane: this.resolveNearestLane(object.x, object.y),
        x: object.x,
        y: object.y,
        radius: MINION_RADIUS,
        facing: team === 'blue' ? 1 : -1,
        headingAngle: team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35),
        turnRate: mOv?.turnRate ?? (isRanged ? 6.8 : 6.4),
        hp: mHp,
        maxHp: mHp,
        ad: mOv?.ad ?? (isRanged ? 22 : 18),
        armor: mOv?.armor ?? (isRanged ? 2 : 4),
        attackSpeed: mOv?.attackSpeed ?? (isRanged ? 0.95 : 1.2),
        attackCooldown: 0,
        attackAnimTimer: 0,
        attackAngle: 0,
        walkAnimTimer: 0,
        idleAnimTimer: 0,
        attackRange: mOv?.attackRange ?? (isRanged ? 175 : 50),
        sightRange: mOv?.sightRange ?? 280,
        moveSpeed: mOv?.moveSpeed ?? (isRanged ? 94 : 98),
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
    const base =
      kind === 'wolf'
        ? {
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
          }
        : kind === 'snake'
          ? {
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
            }
          : {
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
            };
    const ov = MAP_DATA.unitOverrides?.[`creep_${kind}`];
    if (!ov) return base;
    return {
      ...base,
      hp: ov.hp ?? base.hp,
      ad: ov.ad ?? base.ad,
      armor: ov.armor ?? base.armor,
      attackSpeed: ov.attackSpeed ?? base.attackSpeed,
      attackRange: ov.attackRange ?? base.attackRange,
      sightRange: ov.sightRange ?? base.sightRange,
      moveSpeed: ov.moveSpeed ?? base.moveSpeed,
      turnRate: ov.turnRate ?? base.turnRate,
      respawnDuration: ov.respawnDuration ?? base.respawnDuration,
      goldReward: ov.goldReward ?? base.goldReward,
      xpReward: ov.xpReward ?? base.xpReward,
    };
  }

  createHero(heroId: HeroId, team: Team, isPlayer: boolean, overrideKey?: string): HeroEntity {
    const cfg = HERO_CONFIGS[heroId];
    const ov =
      (overrideKey ? MAP_DATA.unitOverrides?.[overrideKey] : undefined) ??
      MAP_DATA.unitOverrides?.[`hero_${heroId}_${team}_1`];
    const baseHp = ov?.hp ?? cfg.baseHp;
    const baseMana = ov?.mana ?? cfg.baseMana;
    const f = team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    const spawnPos = this.clampWalkable(
      team === 'blue' ? f.x + 85 : f.x - 85,
      team === 'blue' ? f.y - 65 : f.y + 65,
      HERO_RADIUS
    );

    const settings = getMapSettings(MAP_DATA);
    const hero: HeroEntity = {
      id: 'hero_' + team,
      heroId,
      team,
      lane: this.resolveNearestLane(spawnPos.x, spawnPos.y),
      isPlayer,
      x: spawnPos.x,
      y: spawnPos.y,
      vx: 0,
      vy: 0,
      radius: HERO_RADIUS,
      facing: team === 'blue' ? 1 : -1,
      headingAngle: team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35),
      turnRate: ov?.turnRate ?? cfg.turnRate,
      hp: baseHp,
      maxHp: baseHp,
      shield: 0,
      shieldTimer: 0,
      mana: baseMana,
      maxMana: baseMana,
      level: 1,
      xp: 0,
      xpToNext: 120,
      gold: settings.initialHeroGold,
      totalGold: settings.initialHeroGold,
      kills: 0,
      deaths: 0,
      cs: 0,
      towerDamage: 0,
      ad: ov?.ad ?? cfg.baseAd,
      attackSpeed: ov?.attackSpeed ?? cfg.attackSpeed,
      moveSpeed: ov?.moveSpeed ?? cfg.moveSpeed,
      armor: ov?.armor ?? cfg.armor,
      attackRange: ov?.attackRange ?? cfg.attackRange,
      sightRange: ov?.sightRange ?? cfg.sightRange,
      cdr: 0,
      manaRegen: 4.8,
      items: [],
      path: [],
      attackTargetId: null,
      attackMoveTarget: null,
      attackInPlace: false,
      attackCooldown: 0,
      attackAnimTimer: 0,
      attackAngle: 0,
      walkAnimTimer: 0,
      idleAnimTimer: team === 'blue' ? 0 : 0.45,
      cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
      passiveStacks: 0,
      passiveTimer: 0,
      autoCounter: 0,
      wineCharges: 0,
      slowTimer: 0,
      slowFactor: 0,
      stunTimer: 0,
      rootTimer: 0,
      buffSpeedTimer: 0,
      buffSpeedFactor: 0,
      jungleBuffTimer: 0,
      jungleBuffAd: 0,
      jungleBuffArmor: 0,
      recallTimer: 0,
      dash: null,
      respawnTimer: 0,
      buybacksUsed: 0,
      hitFlash: 0,
      lastPathGoal: null,
      poisonStacks: 0,
      poisonTimer: 0,
      poisonTickTimer: 0,
      voidStacks: 0,
    };
    const startLvl = Math.max(1, settings.startingHeroLevel);
    for (let lvl = 1; lvl < startLvl; lvl++) {
      hero.level++;
      hero.xpToNext = Math.round(hero.xpToNext * 1.25);
      hero.maxHp *= 1.05;
      hero.hp = hero.maxHp;
      hero.maxMana += cfg.manaPerLevel;
      hero.mana = hero.maxMana;
      hero.ad += cfg.adPerLevel;
    }
    return hero;
  }

  getPlayer(): HeroEntity {
    return (this.heroes.find((h) => h.isPlayer) ?? this.heroes[0]) as HeroEntity;
  }

  getEnemy(): HeroEntity {
    return (this.heroes.find((h) => !h.isPlayer) ?? this.heroes[1]) as HeroEntity;
  }

  getEffectiveStats(hero: HeroEntity): EffectiveStats {
    let bonusAd = hero.jungleBuffTimer > 0 ? hero.jungleBuffAd : 0;
    let bonusAs = 0;
    let bonusSpeed = 0;
    let bonusArmor = hero.jungleBuffTimer > 0 ? hero.jungleBuffArmor : 0;
    let bonusCdr = 0;
    let bonusManaRegen = 0;
    let bonusHpRegen = 0;

    for (const id of hero.items) {
      const it = SHOP_ITEMS.find((x) => x.id === id);
      if (!it) continue;
      bonusAd += it.bonusAd || 0;
      bonusAs += it.bonusAs || 0;
      bonusSpeed += it.bonusSpeed || 0;
      bonusArmor += it.bonusArmor || 0;
      bonusCdr += it.bonusCdr || 0;
      bonusManaRegen += it.bonusManaRegen || 0;
      bonusHpRegen += it.bonusHpRegen || 0;
    }

    let asMult = 1 + bonusAs;
    let spdMult = 1;
    if (hero.heroId === 'artemis' && hero.passiveStacks > 0) {
      asMult += hero.passiveStacks * 0.08;
      spdMult += hero.passiveStacks * 0.05;
    }
    if (hero.buffSpeedTimer > 0) spdMult += hero.buffSpeedFactor;
    if (hero.slowTimer > 0) spdMult *= 1 - hero.slowFactor;

    return {
      ad: hero.ad + bonusAd,
      attackSpeed: hero.attackSpeed * asMult,
      moveSpeed: (hero.moveSpeed + bonusSpeed) * spdMult,
      armor: hero.armor + bonusArmor,
      attackRange: hero.attackRange,
      cdr: Math.min(0.4, hero.cdr + bonusCdr),
      manaRegen: hero.manaRegen + bonusManaRegen,
      hpRegen: bonusHpRegen,
      sightRange: hero.sightRange || HERO_CONFIGS[hero.heroId].sightRange,
    };
  }

  isNearShop(hero: HeroEntity): boolean {
    const fountain = hero.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    const forge = hero.team === 'blue' ? BLUE_FORGE_POS : RED_FORGE_POS;
    if (
      dist(hero.x, hero.y, fountain.x, fountain.y) <= SHOP_INTERACT_RANGE ||
      dist(hero.x, hero.y, forge.x, forge.y) <= SHOP_INTERACT_RANGE
    ) {
      return true;
    }
    return this.obstacles.some(
      (obs) =>
        obs.kind === 'forgeBuilding' &&
        (!obs.team || obs.team === hero.team) &&
        dist(hero.x, hero.y, obs.x, obs.y) <= SHOP_INTERACT_RANGE
    );
  }

  // Allow fallen players to browse, buy, or sell items during death downtime
  canUseShop(hero: HeroEntity): boolean {
    return hero.respawnTimer > 0 || this.isNearShop(hero);
  }

  buyItem(hero: HeroEntity, itemId: string): boolean {
    if (!this.canUseShop(hero)) {
      if (hero.isPlayer) {
        this.addFloatingText(hero.x, hero.y - 40, 'Return to Forge / Base to buy!', '#fca5a5', 1.0);
      }
      return false;
    }
    if (hero.items.length >= MAX_HERO_ITEMS) {
      if (hero.isPlayer) {
        this.addFloatingText(
          hero.x,
          hero.y - 40,
          `Inventory full (max ${MAX_HERO_ITEMS} items)!`,
          '#fca5a5',
          1.0
        );
      }
      return false;
    }
    if (hero.items.includes(itemId)) return false;
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item || hero.gold < item.cost) return false;

    hero.gold -= item.cost;
    hero.items.push(item.id);
    if (item.bonusHp) {
      hero.maxHp += item.bonusHp;
      if (hero.respawnTimer <= 0 && hero.hp > 0) {
        hero.hp += item.bonusHp;
      }
    }
    if (hero.isPlayer) sfx.gold();
    this.addFloatingText(hero.x, hero.y - 40, '+ ' + item.name, '#fde047', 1.05);
    this.spawnBurst(hero.x, hero.y, '#fbbf24', 10);
    return true;
  }

  sellItem(hero: HeroEntity, itemId: string): boolean {
    if (!this.canUseShop(hero)) {
      if (hero.isPlayer) {
        this.addFloatingText(hero.x, hero.y - 40, 'Return to Forge / Base to sell!', '#fca5a5', 1.0);
      }
      return false;
    }
    const idx = hero.items.indexOf(itemId);
    if (idx === -1) return false;
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;

    const refund = Math.floor(item.cost * 0.5);
    hero.items.splice(idx, 1);
    hero.gold += refund;
    if (item.bonusHp) {
      hero.maxHp = Math.max(100, hero.maxHp - item.bonusHp);
      if (hero.respawnTimer <= 0 && hero.hp > 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp);
      }
    }
    if (hero.isPlayer) sfx.gold();
    this.addFloatingText(hero.x, hero.y - 40, `+${refund}g Sold ${item.name}`, '#fde047', 1.05);
    this.spawnBurst(hero.x, hero.y, '#fbbf24', 8);
    return true;
  }

  getBuybackCost(hero: HeroEntity): number {
    return Math.round(100 + hero.level * 35 + hero.buybacksUsed * 40);
  }

  // Shared rebirth routine for natural respawn, rule spawns, and buyback:
  // restores full HP & MP and clears active dashes, recalls, and lingering debuffs.
  respawnHeroAtPosition(h: HeroEntity, x: number, y: number) {
    const spawnPos = this.clampWalkable(x, y, h.radius || HERO_RADIUS);
    h.respawnTimer = 0;
    h.x = spawnPos.x;
    h.y = spawnPos.y;
    h.facing = h.team === 'blue' ? 1 : -1;
    h.headingAngle = h.team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35);
    h.hp = h.maxHp;
    h.mana = h.maxMana;
    h.path = [];
    h.dash = null;
    h.recallTimer = 0;
    h.attackTargetId = null;
    h.attackMoveTarget = null;
    h.attackInPlace = false;
    h.poisonStacks = 0;
    h.poisonTimer = 0;
    h.poisonTickTimer = 0;
    h.stunTimer = 0;
    h.rootTimer = 0;
    h.slowTimer = 0;
    h.hitFlash = 0;
    h.shield = 0;
    h.shieldTimer = 0;
  }

  respawnHeroAtFountain(h: HeroEntity) {
    const f = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    this.respawnHeroAtPosition(
      h,
      f.x + (h.team === 'blue' ? 85 : -85),
      f.y + (h.team === 'blue' ? -65 : 65)
    );
  }

  buybackPlayer(): boolean {
    if (this.phase !== 'PLAYING') return false;
    const p = this.getPlayer();
    if (!p || p.respawnTimer <= 0) return false;
    const cost = this.getBuybackCost(p);
    if (p.gold < cost) return false;

    p.gold -= cost;
    p.buybacksUsed += 1;
    this.respawnHeroAtFountain(p);

    sfx.levelUp();
    this.spawnBurst(p.x, p.y, '#fde047', 18);
    this.addFloatingText(p.x, p.y - 44, `BUYBACK (-${cost}g)!`, '#fde047', 1.15);
    this.addKillFeed(`${HERO_CONFIGS[p.heroId].name} bought back into battle!`);
    return true;
  }

  resolveWorldCollisions(e: { x: number; y: number; radius?: number }) {
    const r = e.radius || HERO_RADIUS;
    this.jps.resolveCircleCollision(e, r);
  }

  getMinionWaypoint(minion: MinionEntity, target: CombatEntity): Point {
    const dx = target.x - minion.x;
    const dy = target.y - minion.y;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq === 0) return { x: target.x, y: target.y };

    const distance = Math.sqrt(distanceSq);
    const ux = dx / distance;
    const uy = dy / distance;
    const cellStep = Math.min(this.jps.cellWidth, this.jps.cellHeight);
    const maxRayDist = isTower(target)
      ? Math.max(0, distance - target.radius - cellStep * 0.5)
      : distance;
    const steps = Math.max(1, Math.ceil(maxRayDist / (cellStep * 0.25)));

    let blockedCol = -1;
    let blockedRow = -1;
    let prev = this.jps.worldToGrid(minion.x, minion.y);

    for (let i = 1; i <= steps; i++) {
      const rayDist = (maxRayDist * i) / steps;
      const g = this.jps.worldToGrid(minion.x + ux * rayDist, minion.y + uy * rayDist);
      if (!this.jps.isWalkable(g.c, g.r)) {
        blockedCol = g.c;
        blockedRow = g.r;
        break;
      }
      if (g.c !== prev.c && g.r !== prev.r) {
        if (!this.jps.isWalkable(prev.c, g.r)) {
          blockedCol = prev.c;
          blockedRow = g.r;
          break;
        }
        if (!this.jps.isWalkable(g.c, prev.r)) {
          blockedCol = g.c;
          blockedRow = prev.r;
          break;
        }
      }
      prev = g;
    }

    if (blockedCol === -1) return { x: target.x, y: target.y };

    const bounds = this.jps.getCellBounds(blockedCol, blockedRow);
    const pad = minion.radius + 8;
    const candidates: Point[] = [
      { x: bounds.left - pad, y: bounds.top - pad },
      { x: bounds.right + pad, y: bounds.top - pad },
      { x: bounds.left - pad, y: bounds.bottom + pad },
      { x: bounds.right + pad, y: bounds.bottom + pad },
    ];

    const centerX = (bounds.left + bounds.right) * 0.5;
    const centerY = (bounds.top + bounds.bottom) * 0.5;
    for (const side of [1, -1] as const) {
      const sideOffset = cellStep * 0.5 + pad;
      candidates.push({
        x: centerX - uy * side * sideOffset,
        y: centerY + ux * side * sideOffset,
      });
    }

    let bestPoint: Point | null = null;
    let bestScore = Infinity;
    for (const cand of candidates) {
      const g = this.jps.worldToGrid(cand.x, cand.y);
      if (!this.jps.isWalkable(g.c, g.r)) continue;
      const resolved = { x: cand.x, y: cand.y };
      this.jps.resolveCircleCollision(resolved, minion.radius);
      const score = dist(minion.x, minion.y, resolved.x, resolved.y) + dist(resolved.x, resolved.y, target.x, target.y);
      if (score < bestScore) {
        bestScore = score;
        bestPoint = resolved;
      }
    }

    if (bestPoint) return bestPoint;

    const nw = this.jps.findNearestWalkable(blockedCol, blockedRow);
    return this.jps.gridToWorld(nw.c, nw.r);
  }

  private getLanePaths(): MapPath[] {
    const all = getMapPaths(MAP_DATA);
    const open = all.filter((p) => !p.closed && p.points.length >= 2);
    return open.length > 0 ? open : all.filter((p) => p.points.length > 0);
  }

  private resolvePathLaneKey(path: MapPath): UnitLane {
    const resolved = resolveLaneId(path);
    if (this.laneFlowFields.has(resolved)) return resolved;
    if (this.laneFlowFields.has(path.id)) return path.id;
    return resolved;
  }

  private resolveNearestLane(x: number, y: number): UnitLane {
    const paths = this.getLanePaths();
    if (paths.length === 0) return 'mid';
    let bestPath = paths[0];
    let bestDist = Infinity;
    for (const path of paths) {
      if (path.points.length === 1) {
        const d = dist(x, y, path.points[0].x, path.points[0].y);
        if (d < bestDist) {
          bestDist = d;
          bestPath = path;
        }
        continue;
      }
      for (let i = 0; i < path.points.length - 1; i++) {
        const a = path.points[i];
        const b = path.points[i + 1];
        const d = pointToSegmentDist(x, y, a.x, a.y, b.x, b.y);
        if (d < bestDist) {
          bestDist = d;
          bestPath = path;
        }
      }
    }
    return this.resolvePathLaneKey(bestPath);
  }

  private resolveMinionLaneForward(path: MapPath, team: Team): boolean {
    if (path.points.length <= 1) return true;
    const first = path.points[0];
    const last = path.points[path.points.length - 1];
    const blueStartsFirst =
      dist(first.x, first.y, BLUE_FOUNTAIN.x, BLUE_FOUNTAIN.y) +
        dist(last.x, last.y, RED_FOUNTAIN.x, RED_FOUNTAIN.y) <=
      dist(first.x, first.y, RED_FOUNTAIN.x, RED_FOUNTAIN.y) +
        dist(last.x, last.y, BLUE_FOUNTAIN.x, BLUE_FOUNTAIN.y);
    return team === 'blue' ? blueStartsFirst : !blueStartsFirst;
  }

  private assignMinionLanePath(
    m: MinionEntity,
    preferredPathId?: string,
    preferredPointIndex?: number
  ) {
    const paths = this.getLanePaths();
    if (paths.length === 0) {
      m.lane = m.lane || 'mid';
      return;
    }

    let chosen = preferredPathId
      ? paths.find((p) => p.id === preferredPathId || this.resolvePathLaneKey(p) === preferredPathId)
      : m.lane
        ? paths.find((p) => p.id === m.lane || this.resolvePathLaneKey(p) === m.lane)
        : undefined;
    if (!chosen) {
      let bestDist = Infinity;
      for (const path of paths) {
        if (path.points.length === 1) {
          const d = dist(m.x, m.y, path.points[0].x, path.points[0].y);
          if (d < bestDist) {
            bestDist = d;
            chosen = path;
          }
          continue;
        }
        for (let i = 0; i < path.points.length - 1; i++) {
          const a = path.points[i];
          const b = path.points[i + 1];
          const d = pointToSegmentDist(m.x, m.y, a.x, a.y, b.x, b.y);
          if (d < bestDist) {
            bestDist = d;
            chosen = path;
          }
        }
      }
    }
    if (!chosen) chosen = paths[0];

    const forward = this.resolveMinionLaneForward(chosen, m.team);
    let pointIndex = 0;
    if (
      typeof preferredPointIndex === 'number' &&
      Number.isInteger(preferredPointIndex) &&
      preferredPointIndex >= 0 &&
      preferredPointIndex < chosen.points.length
    ) {
      pointIndex = preferredPointIndex;
    } else if (chosen.points.length > 1) {
      let bestSegIdx = 0;
      let bestSegDist = Infinity;
      for (let i = 0; i < chosen.points.length - 1; i++) {
        const a = chosen.points[i];
        const b = chosen.points[i + 1];
        const d = pointToSegmentDist(m.x, m.y, a.x, a.y, b.x, b.y);
        if (d < bestSegDist) {
          bestSegDist = d;
          bestSegIdx = i;
        }
      }
      pointIndex = forward ? bestSegIdx + 1 : bestSegIdx;
    }

    m.lane = this.resolvePathLaneKey(chosen);
    m.lanePointIndex = pointIndex;
    m.laneForward = forward;
  }

  private getMinionFlowField(
    m: MinionEntity
  ): { field: VectorFlowField; isFinalPoint: boolean } | null {
    if (
      !m.lane ||
      m.lanePointIndex === undefined ||
      m.laneForward === undefined ||
      !this.laneFlowFields.has(m.lane)
    ) {
      this.assignMinionLanePath(m);
    }
    let fields = m.lane ? this.laneFlowFields.get(m.lane) : undefined;
    if (!fields || fields.length === 0) {
      for (const candidate of this.laneFlowFields.values()) {
        if (candidate.length > 0) {
          fields = candidate;
          break;
        }
      }
    }
    if (!fields || fields.length === 0) return null;

    const forward = m.laneForward ?? m.team === 'blue';
    let idx = clamp(m.lanePointIndex ?? (forward ? fields.length - 1 : 0), 0, fields.length - 1);
    let isFinal = forward ? idx >= fields.length - 1 : idx <= 0;

    while (!isFinal && dist(m.x, m.y, fields[idx].targetX, fields[idx].targetY) <= MELEE_RANGE) {
      idx = forward ? idx + 1 : idx - 1;
      m.lanePointIndex = idx;
      isFinal = forward ? idx >= fields.length - 1 : idx <= 0;
    }

    return { field: fields[idx], isFinalPoint: isFinal };
  }

  clampWalkable(wx: number, wy: number, radius = HERO_RADIUS): Point {
    const x = clamp(wx, this.jps.cellWidth + radius, WORLD_WIDTH - this.jps.cellWidth - radius);
    const y = clamp(wy, this.jps.cellHeight + radius, WORLD_HEIGHT - this.jps.cellHeight - radius);
    const g = this.jps.worldToGrid(x, y);
    const pt = this.jps.isWalkable(g.c, g.r)
      ? { x, y }
      : this.jps.gridToWorld(...(() => {
          const nw = this.jps.findNearestWalkable(g.c, g.r);
          return [nw.c, nw.r] as const;
        })());
    this.jps.resolveCircleCollision(pt, radius);
    return pt;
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

    if (!getMapSettings(MAP_DATA).allowMouseMove) {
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
    if (!getMapSettings(MAP_DATA).allowMouseMove) return;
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
      if (e.hp <= 0) continue;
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
    if (hero.respawnTimer > 0 || hero.stunTimer > 0 || hero.dash) return;
    const ab = HERO_CONFIGS[hero.heroId].abilities[key];
    if (!ab) return;

    // 0. Dedicated right-stick directional aim from gamepad if tilted
    if (
      hero.isPlayer &&
      this.gamepadAim &&
      ab.range > 0 &&
      Math.hypot(this.gamepadAim.dx, this.gamepadAim.dy) > 0.25
    ) {
      const len = Math.hypot(this.gamepadAim.dx, this.gamepadAim.dy) || 1;
      this.castAbility(
        hero,
        key,
        hero.x + (this.gamepadAim.dx / len) * Math.max(120, ab.range),
        hero.y + (this.gamepadAim.dy / len) * Math.max(120, ab.range)
      );
      return;
    }

    // 1. Movement skill (W) prefers active joystick / WASD direction
    if (key === 'W' && hero.isPlayer) {
      const km = this.keyboardMove;
      const tm = this.touchMove;
      const gm = this.gamepadMove;
      const dx =
        (km ? (km.right ? 1 : 0) - (km.left ? 1 : 0) : 0) +
        (tm ? tm.dx : 0) +
        (gm ? gm.dx : 0);
      const dy =
        (km ? (km.down ? 1 : 0) - (km.up ? 1 : 0) : 0) +
        (tm ? tm.dy : 0) +
        (gm ? gm.dy : 0);
      if (Math.hypot(dx, dy) > 0.1) {
        const len = Math.hypot(dx, dy);
        this.castAbility(
          hero,
          key,
          hero.x + (dx / len) * ab.range,
          hero.y + (dy / len) * ab.range
        );
        return;
      }
    }

    // 2. Active attack target or nearest enemy within extended cast reach
    let target: CombatEntity | null = null;
    if (hero.attackTargetId) {
      const found = this.findById(hero.attackTargetId);
      if (found && found.hp > 0 && found.team !== hero.team) {
        target = found;
      }
    }
    if (!target) {
      target = this.findNearestEnemy(hero, Math.max(ab.range + 160, 440), true, true);
    }
    if (target) {
      this.castAbility(hero, key, target.x, target.y);
      return;
    }

    // 3. Fallback to movement direction or facing down lane
    const km = hero.isPlayer ? this.keyboardMove : null;
    const tm = hero.isPlayer ? this.touchMove : null;
    const gm = hero.isPlayer ? this.gamepadMove : null;
    const dx =
      (km ? (km.right ? 1 : 0) - (km.left ? 1 : 0) : 0) +
      (tm ? tm.dx : 0) +
      (gm ? gm.dx : 0);
    const dy =
      (km ? (km.down ? 1 : 0) - (km.up ? 1 : 0) : 0) +
      (tm ? tm.dy : 0) +
      (gm ? gm.dy : 0);
    if (Math.hypot(dx, dy) > 0.1) {
      const len = Math.hypot(dx, dy);
      this.castAbility(
        hero,
        key,
        hero.x + (dx / len) * Math.max(120, ab.range),
        hero.y + (dy / len) * Math.max(120, ab.range)
      );
    } else {
      this.castAbility(
        hero,
        key,
        hero.x + hero.facing * 200,
        hero.y + (hero.team === 'blue' ? -60 : 60)
      );
    }
  }

  castAbility(hero: HeroEntity, key: AbilityKey, wx: number, wy: number) {
    if (hero.respawnTimer > 0 || hero.stunTimer > 0 || hero.dash) return;
    const ab = HERO_CONFIGS[hero.heroId].abilities[key];
    if (!ab) return;
    const st = this.getEffectiveStats(hero);
    if (hero.cooldowns[key] > 0 || hero.mana < ab.manaCost) return;

    hero.mana -= ab.manaCost;
    hero.cooldowns[key] = ab.cooldown * (1 - st.cdr);
    this.cancelRecall(hero);
    hero.stopped = false;
    if (hero.isPlayer) sfx.skill(key);

    const dirX = wx - hero.x;
    const dirY = wy - hero.y;
    const dLen = Math.hypot(dirX, dirY) || 1;
    const dx = dirX / dLen;
    const dy = dirY / dLen;
    if (ab.range > 0) {
      hero.headingAngle = Math.atan2(dy, dx);
      if (Math.abs(dirX) > 1) hero.facing = dirX >= 0 ? 1 : -1;
    }
    hero.attackAnimTimer = 0.28;
    hero.attackAngle = ab.range > 0 ? Math.atan2(dy, dx) : hero.headingAngle;

    if (hero.heroId === 'heracles') {
      if (key === 'Q') {
        const targets = this.unitsInRadius(hero.x, hero.y, ab.range, hero.team);
        for (const t of targets) {
          this.dealDamage(hero, t, st.ad * 1.3 + 30, 'physical');
          if (!isTower(t)) this.knockback(t, hero.x, hero.y, 90);
        }
        this.slashes.push({
          x: hero.x,
          y: hero.y,
          angle: Math.atan2(dy, dx),
          radius: ab.range,
          color: '#f97316',
          life: 0.24,
          maxLife: 0.24,
        });
        this.spawnBurst(hero.x, hero.y, '#e67e22', 14);
      } else if (key === 'W') {
        const dest = this.clampWalkable(
          hero.x + dx * Math.min(ab.range, dLen),
          hero.y + dy * Math.min(ab.range, dLen)
        );
        hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.25, type: 'slam', radius: 95 };
      } else if (key === 'E') {
        hero.shield = 180 + hero.level * 15;
        hero.shieldTimer = 3;
        hero.buffSpeedTimer = 3;
        hero.buffSpeedFactor = 0.3;
        this.spawnBurst(hero.x, hero.y, '#fde047', 12);
      } else if (key === 'R') {
        const dest = this.clampWalkable(
          hero.x + dx * Math.min(ab.range, dLen),
          hero.y + dy * Math.min(ab.range, dLen)
        );
        hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.32, type: 'wrath', radius: 130 };
      }
    } else if (hero.heroId === 'artemis') {
      if (key === 'Q') {
        this.projectiles.push({
          type: 'moonshot',
          x: hero.x,
          y: hero.y,
          dx,
          dy,
          speed: 900,
          dmg: st.ad * 1.4 + 40,
          team: hero.team,
          srcId: hero.id,
          radius: 14,
          life: 1.2,
          pierce: true,
          hitIds: new Set(),
        });
      } else if (key === 'W') {
        const dest = this.clampWalkable(
          hero.x + dx * Math.min(ab.range, dLen),
          hero.y + dy * Math.min(ab.range, dLen)
        );
        hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.2, type: 'dash', radius: 0 };
        this.projectiles.push({
          type: 'arrow',
          x: hero.x,
          y: hero.y,
          dx,
          dy,
          speed: 800,
          dmg: st.ad * 0.8 + 20,
          team: hero.team,
          srcId: hero.id,
          radius: 10,
          life: 0.6,
          pierce: false,
        });
      } else if (key === 'E') {
        const t = this.clampWalkable(
          hero.x + dx * Math.min(ab.range, dLen),
          hero.y + dy * Math.min(ab.range, dLen)
        );
        this.traps.push({ x: t.x, y: t.y, team: hero.team, srcId: hero.id, radius: 34, life: 12, armTime: 0.4 });
      } else if (key === 'R') {
        const cx = hero.x + dx * Math.min(ab.range, dLen);
        const cy = hero.y + dy * Math.min(ab.range, dLen);
        for (let i = 0; i < 5; i++) {
          this.zones.push({
            type: 'volley',
            x: cx,
            y: cy,
            radius: 90,
            team: hero.team,
            srcId: hero.id,
            dmg: st.ad * 0.5 + 15,
            delay: i * 0.2,
            life: 0.5,
            tickTimer: 0,
          });
        }
      }
    } else if (hero.heroId === 'hades') {
      if (key === 'Q') {
        this.projectiles.push({
          type: 'soulbolt',
          x: hero.x,
          y: hero.y,
          dx,
          dy,
          speed: 620,
          dmg: st.ad * 1.1 + 35,
          team: hero.team,
          srcId: hero.id,
          radius: 14,
          life: 1.2,
          pierce: false,
        });
      } else if (key === 'W') {
        const dest = this.clampWalkable(
          hero.x + dx * Math.min(ab.range, dLen),
          hero.y + dy * Math.min(ab.range, dLen)
        );
        hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.25, type: 'wraith', radius: 0 };
        this.zones.push({
          type: 'miasma',
          x: hero.x,
          y: hero.y,
          radius: 70,
          team: hero.team,
          srcId: hero.id,
          dmg: st.ad * 0.3 + 8,
          delay: 0,
          life: 2.5,
          tickTimer: 0,
        });
      } else if (key === 'E') {
        // Remove previous summons from this Hades so max 2 active shades exist
        this.minions = this.minions.filter(
          (m) => !(m.isSummon && m.summonOwnerId === hero.id)
        );
        const spawnBase = this.clampWalkable(
          hero.x + dx * Math.min(72, dLen),
          hero.y + dy * Math.min(72, dLen)
        );
        for (let i = 0; i < 2; i++) {
          const offsetAngle = Math.atan2(dy, dx) + (i === 0 ? -0.6 : 0.6);
          const pos = this.clampWalkable(
            spawnBase.x + Math.cos(offsetAngle) * 26,
            spawnBase.y + Math.sin(offsetAngle) * 26
          );
          const shade: MinionEntity = {
            id: nextId('shade'),
            type: 'minion',
            kind: i === 0 ? 'melee' : 'ranged',
            team: hero.team,
            lane: this.resolveNearestLane(pos.x, pos.y),
            x: pos.x,
            y: pos.y,
            radius: MINION_RADIUS,
            facing: hero.facing,
            headingAngle: hero.headingAngle,
            turnRate: 7.5,
            hp: 165 + hero.level * 22,
            maxHp: 165 + hero.level * 22,
            ad: 20 + Math.round(st.ad * 0.22),
            armor: 5 + hero.level,
            attackSpeed: 1.25,
            attackCooldown: 0,
            attackAnimTimer: 0,
            attackAngle: 0,
            walkAnimTimer: 0,
            idleAnimTimer: Math.random() * 1.5,
            attackRange: i === 0 ? 52 : 170,
            sightRange: 260,
            moveSpeed: 132,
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
            isSummon: true,
            lifeTimer: 12,
            summonOwnerId: hero.id,
          };
          this.assignMinionLanePath(shade);
          this.minions.push(shade);
          this.spawnBurst(pos.x, pos.y, '#a855f7', 10);
        }
        this.addFloatingText(hero.x, hero.y - 42, 'Raise Shades!', '#c084fc', 1.0);
      } else if (key === 'R') {
        const cx = hero.x + dx * Math.min(ab.range, dLen);
        const cy = hero.y + dy * Math.min(ab.range, dLen);
        this.zones.push({
          type: 'underworld',
          x: cx,
          y: cy,
          radius: 130,
          team: hero.team,
          srcId: hero.id,
          dmg: st.ad * 1.5 + 40,
          delay: 0.2,
          life: 0.8,
          tickTimer: 0,
          pull: true,
        });
      }
    } else if (hero.heroId === 'dionysus') {
      if (key === 'Q') {
        const cx = hero.x + dx * Math.min(ab.range, dLen);
        const cy = hero.y + dy * Math.min(ab.range, dLen);
        this.projectiles.push({
          type: 'grape',
          x: hero.x,
          y: hero.y,
          tx: cx,
          ty: cy,
          dmg: st.ad * 0.9 + 25,
          team: hero.team,
          srcId: hero.id,
          radius: 80,
          speed: 520,
          life: 1.5,
        });
      } else if (key === 'W') {
        const dest = this.clampWalkable(
          hero.x + dx * Math.min(ab.range, dLen),
          hero.y + dy * Math.min(ab.range, dLen)
        );
        hero.dash = { tx: dest.x, ty: dest.y, t: 0, dur: 0.24, type: 'charge', radius: 55 };
        this.zones.push({
          type: 'poisontrail',
          x: hero.x,
          y: hero.y,
          radius: 50,
          team: hero.team,
          srcId: hero.id,
          dmg: st.ad * 0.2 + 6,
          delay: 0,
          life: 2.5,
          tickTimer: 0,
          poison: true,
        });
      } else if (key === 'E') {
        hero.wineCharges = 3;
        hero.buffSpeedTimer = 2;
        hero.buffSpeedFactor = 0.15;
        this.addFloatingText(hero.x, hero.y - 40, 'Wine of Madness!', '#e67e22', 1.0);
      } else if (key === 'R') {
        const cx = hero.x + dx * Math.min(ab.range, dLen);
        const cy = hero.y + dy * Math.min(ab.range, dLen);
        this.zones.push({
          type: 'bacchanalia',
          x: cx,
          y: cy,
          radius: 150,
          team: hero.team,
          srcId: hero.id,
          dmg: st.ad * 0.35 + 8,
          delay: 0.1,
          life: 3,
          tickTimer: 0,
          poison: true,
        });
      }
    }
  }

  /**
   * Returns all living combat entities NOT on `friendlyTeam` (includes enemy team + neutral creeps).
   */
  unitsInRadius(x: number, y: number, r: number, friendlyTeam?: Team): CombatEntity[] {
    const out: CombatEntity[] = [];
    const consider = (e: CombatEntity) => {
      if (e.hp <= 0) return;
      if (friendlyTeam && e.team === friendlyTeam) return;
      const reach = r + (e.radius || 16);
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= reach * reach) out.push(e);
    };
    for (const e of this.heroes) consider(e);
    for (const e of this.minions) consider(e);
    for (const e of this.creeps) consider(e);
    for (const e of this.towers) consider(e);
    return out;
  }

  dealDamage(
    src: CombatEntity | { team: Team } | null,
    tgt: CombatEntity,
    amount: number,
    type: 'physical' | 'magic' | 'true'
  ) {
    if (tgt.hp <= 0) return;
    if (isHero(tgt) && amount > 0) {
      this.cancelRecall(tgt, 'Recall Interrupted');
    }
    let dmg = amount;
    if (type === 'physical') {
      const baseArmor = isHero(tgt) ? this.getEffectiveStats(tgt).armor : tgt.armor || 0;
      const poisonShred =
        !isTower(tgt) && tgt.poisonStacks > 0 && tgt.poisonTimer > 0 ? tgt.poisonStacks * 2 : 0;
      const effectiveArmor = Math.max(0, baseArmor - poisonShred);
      dmg = amount * (100 / (100 + effectiveArmor));
    }
    if (isHero(tgt) && tgt.shield > 0) {
      const absorbed = Math.min(tgt.shield, dmg);
      tgt.shield -= absorbed;
      dmg -= absorbed;
    }

    const actualDmg = Math.min(tgt.hp, dmg);
    tgt.hp = Math.max(0, tgt.hp - dmg);
    tgt.hitFlash = 0.15;

    if (
      isHero(tgt) &&
      tgt.isPlayer &&
      src &&
      'id' in src &&
      src.team !== tgt.team &&
      (!tgt.attackTargetId || !this.hasLivingEnemyTarget(tgt))
    ) {
      tgt.attackTargetId = src.id;
    }

    if (src && 'heroId' in src && isTower(tgt)) {
      src.towerDamage += actualDmg;
    }

    // Aggro neutral jungle creeps when hit by a hero
    if (isCreep(tgt) && src && 'heroId' in src) {
      tgt.aggroTargetId = src.id;
      for (const ally of this.creeps) {
        if (ally.hp > 0 && !ally.aggroTargetId && dist(ally.x, ally.y, tgt.x, tgt.y) < 180) {
          ally.aggroTargetId = src.id;
        }
      }
    }

    this.addFloatingText(
      tgt.x,
      tgt.y - 30,
      Math.max(1, Math.round(dmg)).toString(),
      type === 'magic' ? '#c084fc' : type === 'true' ? '#f87171' : '#fff',
      0.9
    );

    if (tgt.hp <= 0) {
      this.onUnitDeath(tgt, src);
      if (src && 'heroId' in src && src.isPlayer && tgt.team !== src.team) {
        const stats = this.getEffectiveStats(src);
        const nextTarget = this.findLowestHpEnemy(src, stats.attackRange + 160, true, true);
        src.attackTargetId = nextTarget?.id ?? null;
        src.attackInPlace = true;
      }
    }
  }

  hasLivingEnemyTarget(hero: HeroEntity): boolean {
    if (!hero.attackTargetId) return false;
    const target = this.findById(hero.attackTargetId);
    return Boolean(target && target.hp > 0 && target.team !== hero.team);
  }

  applySlow(t: CombatEntity, amt: number, dur: number) {
    if (isTower(t)) return;
    t.slowTimer = Math.max(t.slowTimer || 0, dur);
    t.slowFactor = Math.max(t.slowFactor || 0, amt);
  }

  applyRoot(t: CombatEntity, dur: number) {
    if (isTower(t)) return;
    t.rootTimer = Math.max(t.rootTimer || 0, dur);
  }

  applyStun(t: CombatEntity, dur: number) {
    if (isTower(t)) return;
    if (isHero(t)) this.cancelRecall(t, 'Recall Interrupted');
    t.stunTimer = Math.max(t.stunTimer || 0, dur);
  }

  knockback(t: CombatEntity, fx: number, fy: number, power: number) {
    if (isTower(t)) return;
    if (isHero(t)) this.cancelRecall(t, 'Recall Interrupted');
    const dx = t.x - fx;
    const dy = t.y - fy;
    const d = Math.hypot(dx, dy) || 1;
    t.x += (dx / d) * power * 0.4;
    t.y += (dy / d) * power * 0.4;
  }

  onUnitDeath(unit: CombatEntity, killer: CombatEntity | { team: Team } | null) {
    // Hades Soul Harvest passive check
    for (const h of this.heroes) {
      if (h.hp > 0 && h.heroId === 'hades' && unit.team !== h.team && dist(h.x, h.y, unit.x, unit.y) <= 420) {
        if (isMinion(unit) || isCreep(unit)) {
          h.hp = Math.min(h.maxHp, h.hp + 8);
          h.mana = Math.min(h.maxMana, h.mana + 3);
        } else if (isHero(unit)) {
          h.hp = Math.min(h.maxHp, h.hp + 25);
          h.mana = Math.min(h.maxMana, h.mana + 8);
        }
        h.voidStacks++;
      }
    }

    if (isCreep(unit)) {
      unit.respawnTimer = unit.respawnDuration;
      unit.aggroTargetId = null;
      unit.poisonStacks = 0;
      unit.poisonTimer = 0;

      const killerHero =
        killer && 'heroId' in killer
          ? killer
          : this.heroes.find((h) => h.hp > 0 && dist(h.x, h.y, unit.x, unit.y) < 320) || null;

      if (killerHero) {
        killerHero.cs++;
        killerHero.gold += unit.goldReward;
        killerHero.totalGold += unit.goldReward;
        killerHero.xp += unit.xpReward;
        if (killerHero.isPlayer) sfx.gold();

        if (unit.kind === 'wolf') {
          killerHero.buffSpeedTimer = Math.max(killerHero.buffSpeedTimer, 6);
          killerHero.buffSpeedFactor = Math.max(killerHero.buffSpeedFactor, 0.18);
          this.addFloatingText(killerHero.x, killerHero.y - 42, 'Wolf Swiftness!', '#cbd5e1', 1.0);
        } else if (unit.kind === 'snake') {
          killerHero.mana = Math.min(killerHero.maxMana, killerHero.mana + 45);
          this.addFloatingText(killerHero.x, killerHero.y - 42, '+45 MP', '#4ade80', 1.0);
        } else if (unit.kind === 'lion') {
          killerHero.hp = Math.min(killerHero.maxHp, killerHero.hp + 120);
          killerHero.jungleBuffTimer = 20;
          killerHero.jungleBuffAd = 15;
          killerHero.jungleBuffArmor = 10;
          this.addFloatingText(killerHero.x, killerHero.y - 44, 'Nemean Might!', '#fbbf24', 1.15);
          this.addKillFeed(`${HERO_CONFIGS[killerHero.heroId].name} slayed the Nemean Lion!`);
        }
      }
      this.spawnBurst(unit.x, unit.y, unit.kind === 'lion' ? '#fbbf24' : '#94a3b8', 12);
      return;
    }

    if (isMinion(unit)) {
      if (unit.isSummon) {
        this.spawnBurst(unit.x, unit.y, '#a855f7', 8);
        return;
      }
      const killerIsHero = killer && 'heroId' in killer;
      const teamBeneficiary =
        unit.team === 'red'
          ? this.getPlayer()
          : this.getEnemy() ?? this.heroes.find((h) => h.team !== unit.team);
      if (killerIsHero && (!teamBeneficiary || killer.team === teamBeneficiary.team)) {
        killer.cs++;
        killer.gold += 25;
        killer.totalGold += 25;
        killer.xp += 35;
        if (killer.isPlayer) sfx.gold();
      } else if (teamBeneficiary && dist(teamBeneficiary.x, teamBeneficiary.y, unit.x, unit.y) <= 520) {
        teamBeneficiary.gold += 12;
        teamBeneficiary.totalGold += 12;
        teamBeneficiary.xp += 25;
      }
      this.spawnBurst(unit.x, unit.y, '#fbbf24', 6);
    } else if (isHero(unit)) {
      unit.deaths++;
      unit.respawnTimer = (5 + unit.level * 1.5) * getMapSettings(MAP_DATA).respawnTimeScale;
      unit.poisonStacks = 0;
      unit.poisonTimer = 0;
      unit.poisonTickTimer = 0;
      unit.slowTimer = 0;
      unit.rootTimer = 0;
      unit.stunTimer = 0;
      unit.hitFlash = 0;
      unit.shield = 0;
      unit.shieldTimer = 0;
      unit.recallTimer = 0;
      unit.dash = null;
      unit.path = [];
      unit.attackTargetId = null;
      unit.attackMoveTarget = null;
      unit.attackInPlace = false;
      const k =
        (unit.team === 'blue' ? this.getEnemy() : this.getPlayer()) ??
        this.heroes.find((h) => h.team !== unit.team);
      if (k) {
        k.kills++;
        k.gold += 300;
        k.totalGold += 300;
        k.xp += 150;
        this.addKillFeed(`${HERO_CONFIGS[k.heroId].name} slayed ${HERO_CONFIGS[unit.heroId].name}!`);
        if (k.isPlayer) sfx.kill();
      } else {
        this.addKillFeed(`${HERO_CONFIGS[unit.heroId].name} fell!`);
      }
      this.spawnBurst(unit.x, unit.y, '#ef4444', 20);
      if (unit.isPlayer) sfx.impact();
    }

    this.dispatchActionTrigger('unit_destroyed', {
      unit,
      killer,
      team: unit.team,
    });
  }

  endMatch(title: string, reason: string) {
    this.phase = 'GAME_OVER';
    this.endTitle = title;
    this.endReason = reason;
  }

  spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  addFloatingText(x: number, y: number, text: string, color: string, scale = 1) {
    this.floatingTexts.push({ x, y, text, color, life: 1.1, maxLife: 1.1, scale });
  }

  addKillFeed(text: string) {
    this.killFeed.unshift({ id: this.killFeedId++, text, life: 5 });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  updateCamera(dt: number, viewW = 1280, viewH = 720) {
    const p = this.getPlayer();
    if (!p) return;
    const mapScale = getMapScale(viewW, viewH);
    const worldViewW = viewW / mapScale;
    const worldViewH = viewH / mapScale;
    const cameraMode = getMapSettings(MAP_DATA).cameraMode;
    const allowLookOffset = this.cameraPanEnabled && cameraMode === 'moba';
    if (!allowLookOffset) {
      this.camLookOffsetX = 0;
      this.camLookOffsetY = 0;
    }
    const maxOffsetX = allowLookOffset
      ? Math.max(30, Math.min(viewW * 0.4, Math.min(180, viewW * 0.22) * this.cameraPanAmount)) /
        mapScale
      : 0;
    const maxOffsetY = allowLookOffset
      ? Math.max(24, Math.min(viewH * 0.38, Math.min(130, viewH * 0.22) * this.cameraPanAmount)) /
        mapScale
      : 0;
    const clampedOx = clamp(this.camLookOffsetX, -maxOffsetX, maxOffsetX);
    const clampedOy = clamp(this.camLookOffsetY, -maxOffsetY, maxOffsetY);
    const minCamX = Math.min(worldViewW / 2, WORLD_WIDTH / 2);
    const maxCamX = Math.max(WORLD_WIDTH - worldViewW / 2, WORLD_WIDTH / 2);
    const minCamY = Math.min(worldViewH / 2, WORLD_HEIGHT / 2);
    const maxCamY = Math.max(WORLD_HEIGHT - worldViewH / 2, WORLD_HEIGHT / 2);
    const leadX = cameraMode === 'side_scroller' ? p.facing * Math.min(110, worldViewW * 0.1) : 0;
    const targetX = clamp(p.x + leadX + clampedOx, minCamX, maxCamX);
    const targetY = clamp(p.y + clampedOy, minCamY, maxCamY);
    const maxStep = (cameraMode === 'side_scroller' ? 1400 : 900) * dt;
    const moveTowardTarget = (current: number, target: number) => {
      if (dt <= 0) return target;
      const easedDelta = (target - current) * Math.min(1, dt * 10);
      return current + clamp(easedDelta, -maxStep, maxStep);
    };
    const lockMarginX = cameraMode === 'side_scroller' ? Math.max(120, Math.abs(leadX) + 20) : maxOffsetX;
    const minHeroCamX = clamp(p.x - lockMarginX, minCamX, maxCamX);
    const maxHeroCamX = clamp(p.x + lockMarginX, minCamX, maxCamX);
    const minHeroCamY = clamp(p.y - maxOffsetY, minCamY, maxCamY);
    const maxHeroCamY = clamp(p.y + maxOffsetY, minCamY, maxCamY);
    this.camX = clamp(
      moveTowardTarget(this.camX, targetX),
      minHeroCamX,
      maxHeroCamX
    );
    this.camY = clamp(
      moveTowardTarget(this.camY, targetY),
      minHeroCamY,
      maxHeroCamY
    );
  }

  updateGoldMines(
    dt: number,
    captureRadius = GOLD_MINE_CAPTURE_RADIUS,
    captureTime = GOLD_MINE_CAPTURE_TIME,
    cooldownDuration = GOLD_MINE_COOLDOWN,
    bonusGold = GOLD_MINE_BONUS_GOLD,
    bonusXp = GOLD_MINE_BONUS_XP
  ) {
    this.mineProximityTimer += dt;
    if (this.mineProximityTimer >= 0.1) {
      this.mineProximityTimer %= 0.1;
      const captureRadiusSq = captureRadius * captureRadius;
      for (let i = 0; i < this.goldMines.length; i++) {
        const mine = this.goldMines[i];
        const presence = this.minePresence[i];
        if (!presence) continue;
        presence.blue = false;
        presence.red = false;
        for (const hero of this.heroes) {
          if (hero.hp <= 0) continue;
          const dx = hero.x - mine.x;
          const dy = hero.y - mine.y;
          if (dx * dx + dy * dy > captureRadiusSq) continue;
          if (hero.team === 'blue') presence.blue = true;
          else presence.red = true;
        }
      }
    }

    for (let i = 0; i < this.goldMines.length; i++) {
      const mine = this.goldMines[i];
      if (mine.cooldownTimer > 0) {
        mine.cooldownTimer = Math.max(0, mine.cooldownTimer - dt);
        mine.contested = false;
        mine.progress = 0;
        mine.capturingTeam = null;
        continue;
      }

      const presence = this.minePresence[i] ?? { blue: false, red: false };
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

          const hero = this.heroes.find((h) => h.team === activeTeam);
          if (hero) {
            hero.gold += bonusGold;
            hero.totalGold += bonusGold;
            hero.xp += bonusXp;
            if (hero.isPlayer) sfx.gold();
            this.addFloatingText(
              mine.x,
              mine.y - 48,
              `+${bonusGold}g CONQUERED!`,
              '#fde047',
              1.15
            );
            this.addKillFeed(
              `${HERO_CONFIGS[hero.heroId].name} conquered a Gold Mine (+${bonusGold}g)!`
            );
          }
          this.spawnBurst(mine.x, mine.y, '#fbbf24', 18);
        }
      } else if (mine.progress > 0) {
        mine.progress = Math.max(0, mine.progress - dt * 0.35);
        if (mine.progress <= 0) {
          mine.capturingTeam = null;
        }
      }
    }
  }

  private getActiveActionRules(): MapActionRule[] {
    return (MAP_DATA.actions ?? []).filter((r) => r.enabled);
  }

  private initializeActionTimers() {
    this.actionTimerState = {};
    for (const rule of this.getActiveActionRules()) {
      for (const trigger of rule.triggers) {
        if (trigger.type === 'interval') {
          const initial = trigger.initialDelay ?? trigger.seconds ?? 26;
          this.actionTimerState[trigger.id] = Math.max(0, initial);
        } else if (trigger.type === 'tick' && trigger.seconds && trigger.seconds > 0) {
          this.actionTimerState[trigger.id] = trigger.seconds;
        }
      }
    }
  }

  private updateMapActionRules(dt: number) {
    for (const rule of this.getActiveActionRules()) {
      for (const trigger of rule.triggers) {
        if (trigger.type === 'tick') {
          if (trigger.seconds && trigger.seconds > 0) {
            const rem = (this.actionTimerState[trigger.id] ?? trigger.seconds) - dt;
            if (rem <= 0) {
              this.actionTimerState[trigger.id] = Math.max(0.05, trigger.seconds + rem);
              this.executeActionRuleIfMatch(rule, { dt: trigger.seconds });
            } else {
              this.actionTimerState[trigger.id] = rem;
            }
          } else {
            this.executeActionRuleIfMatch(rule, { dt });
          }
        } else if (trigger.type === 'interval') {
          const fallbackPeriod = Math.max(0.1, trigger.seconds ?? 26);
          const nextRemaining =
            (this.actionTimerState[trigger.id] ?? trigger.initialDelay ?? fallbackPeriod) - dt;
          if (nextRemaining <= 0) {
            this.actionTimerState[trigger.id] = fallbackPeriod;
            this.executeActionRuleIfMatch(rule, { dt });
          } else {
            this.actionTimerState[trigger.id] = nextRemaining;
          }
        }
      }
    }
  }

  private matchesUnitKindFilter(unit: CombatEntity | undefined, filter?: RuleUnitKindFilter): boolean {
    if (!filter || filter === 'any') return true;
    if (!unit) return false;
    if (filter === 'hero') return isHero(unit);
    if (filter === 'minion') return isMinion(unit);
    if (filter === 'creep') return isCreep(unit);
    if (filter === 'tower') return isTower(unit);
    return false;
  }

  private matchesTargetRef(unit: CombatEntity | undefined, targetRef?: string): boolean {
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

  private dispatchActionTrigger(eventType: MapTriggerType, ctx: ActionTriggerContext) {
    for (const rule of this.getActiveActionRules()) {
      const matched = rule.triggers.some((t) => {
        if (t.type !== eventType) return false;
        if (!this.matchesUnitKindFilter(ctx.unit, t.unitKind)) return false;
        if (!this.matchesTargetRef(ctx.unit, t.targetRef)) return false;
        return true;
      });
      if (!matched) continue;
      this.executeActionRuleIfMatch(rule, ctx);
    }
  }

  private evaluateCondition(cond: MapConditionDef, ctx: ActionTriggerContext): boolean {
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
          this.matchesUnitKindFilter(ctx.unit, cond.unitKind) &&
          this.matchesTargetRef(ctx.unit, cond.targetRef)
        );
      case 'mine_ready':
        return this.goldMines.some((m) => m.cooldownTimer <= 0 || m.progress > 0);
      case 'entity_in_region': {
        if (!cond.regionPathId) return false;
        const region = getMapPaths(MAP_DATA).find(
          (p) => p.id === cond.regionPathId && p.points.length >= 3
        );
        if (!region) return false;
        const pool: CombatEntity[] = [...this.heroes, ...this.minions, ...this.creeps];
        return pool.some((e) => {
          if (e.hp <= 0) return false;
          if (cond.team && cond.team !== 'matching' && e.team !== cond.team) return false;
          return isPointInClosedPolygon(e.x, e.y, region.points);
        });
      }
      default:
        return true;
    }
  }

  private executeActionRuleIfMatch(rule: MapActionRule, ctx: ActionTriggerContext) {
    if (!rule.enabled) return;
    if (!rule.conditions.every((cond) => this.evaluateCondition(cond, ctx))) return;
    for (const action of rule.actions) {
      this.executeAction(action, ctx);
    }
  }

  private resolveSpawnCoordinates(
    action: MapActionDef,
    team: Team
  ): { x: number; y: number; pathId?: string } {
    const mode = action.spawnMode ?? (action.pathId ? 'path_point' : 'fountain');
    if (mode === 'path_point' && action.pathId) {
      const path = getMapPaths(MAP_DATA).find((p) => p.id === action.pathId);
      if (path && path.points.length > 0) {
        const idx = clamp(action.pointIndex ?? 0, 0, path.points.length - 1);
        const pt = path.points[idx];
        const safe = this.clampWalkable(pt.x, pt.y, HERO_RADIUS);
        return { x: safe.x, y: safe.y, pathId: path.id };
      }
    }
    if (mode === 'coords' && typeof action.x === 'number' && typeof action.y === 'number') {
      const safe = this.clampWalkable(action.x, action.y, HERO_RADIUS);
      return { x: safe.x, y: safe.y };
    }
    const f = team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    const safe = this.clampWalkable(
      team === 'blue' ? f.x + 85 : f.x - 85,
      team === 'blue' ? f.y - 65 : f.y + 65,
      HERO_RADIUS
    );
    return { x: safe.x, y: safe.y };
  }

  private getOpposingHeroId(playerHeroId: HeroId): HeroId {
    return playerHeroId === 'heracles'
      ? 'artemis'
      : playerHeroId === 'artemis'
        ? 'heracles'
        : playerHeroId === 'hades'
          ? 'dionysus'
          : 'hades';
  }

  private executeAction(action: MapActionDef, ctx: ActionTriggerContext) {
    switch (action.type) {
      case 'spawn_hero': {
        if (ctx.unit && isHero(ctx.unit)) {
          if (action.team === 'blue' && ctx.unit.team !== 'blue') return;
          if (action.team === 'red' && ctx.unit.team !== 'red') return;
          const pos = this.resolveSpawnCoordinates(action, ctx.unit.team);
          this.respawnHeroAtPosition(ctx.unit, pos.x, pos.y);
          return;
        }
        const teams: Team[] =
          action.team === 'blue'
            ? ['blue']
            : action.team === 'red'
              ? ['red']
              : ['blue', 'red'];
        for (const team of teams) {
          const existing = this.heroes.find((h) => h.team === team);
          const pos = this.resolveSpawnCoordinates(action, team);
          if (existing) {
            if (existing.hp <= 0 || existing.respawnTimer > 0) {
              this.respawnHeroAtPosition(existing, pos.x, pos.y);
            }
          } else {
            const heroId =
              team === 'blue' ? this.playerHeroId : this.getOpposingHeroId(this.playerHeroId);
            const created = this.createHero(heroId, team, team === 'blue');
            created.x = pos.x;
            created.y = pos.y;
            created.lane = this.resolveNearestLane(pos.x, pos.y);
            this.heroes.push(created);
            this.dispatchActionTrigger('unit_spawned', { unit: created, team: created.team });
          }
        }
        break;
      }

      case 'spawn_minion_wave': {
        this.spawnWaveFromAction(action);
        break;
      }

      case 'follow_path': {
        const targets: MinionEntity[] =
          action.target === 'all_minions'
            ? this.minions.filter((m) => m.hp > 0)
            : ctx.unit && isMinion(ctx.unit)
              ? [ctx.unit]
              : [];
        const chosenPathId = action.pathId || ctx.pathId;
        for (const minion of targets) {
          this.assignMinionLanePath(minion, chosenPathId, action.pointIndex);
        }
        break;
      }

      case 'update_mine_conquest': {
        this.updateGoldMines(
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
        this.executeDestroyUnitAction(action, ctx);
        break;
      }

      case 'end_match': {
        if (this.phase === 'GAME_OVER') return;
        const unitTeam = ctx.unit?.team ?? ctx.team;
        let winner: Team = 'blue';
        if (action.winner === 'blue' || action.winner === 'red') {
          winner = action.winner;
        } else if (unitTeam === 'blue' || unitTeam === 'red') {
          winner = enemyOf(unitTeam);
        }
        this.winner = winner;
        if (winner === 'blue') {
          this.endMatch(
            action.victoryTitle || 'VICTORY',
            action.victoryReason || 'Rival Citadel shattered!'
          );
          sfx.victory();
        } else {
          this.endMatch(
            action.defeatTitle || 'DEFEAT',
            action.defeatReason || 'Your tower has fallen.'
          );
          sfx.defeat();
        }
        break;
      }

      case 'set_region_tiles': {
        this.executeSetRegionTiles(action);
        break;
      }

      case 'show_message': {
        const msg = action.message?.trim();
        if (msg) {
          this.addKillFeed(msg);
          const p = this.getPlayer();
          if (p) this.addFloatingText(p.x, p.y - 54, msg, '#fde047', 1.1);
        }
        break;
      }

      case 'grant_gold_xp': {
        const goldAmt = action.gold ?? 0;
        const xpAmt = action.xp ?? 0;
        for (const hero of this.heroes) {
          if (action.team === 'blue' && hero.team !== 'blue') continue;
          if (action.team === 'red' && hero.team !== 'red') continue;
          if (action.team === 'matching' && ctx.team && hero.team !== ctx.team) continue;
          hero.gold += goldAmt;
          hero.totalGold += Math.max(0, goldAmt);
          hero.xp += xpAmt;
        }
        break;
      }
    }
  }

  private executeDestroyUnitAction(action: MapActionDef, ctx: ActionTriggerContext) {
    const candidates: CombatEntity[] = [
      ...this.towers,
      ...this.heroes,
      ...this.creeps,
      ...this.minions,
    ].filter((e) => e.hp > 0);

    let matchedUnit: CombatEntity | undefined;
    if (action.targetRef) {
      matchedUnit = candidates.find((c) => this.matchesTargetRef(c, action.targetRef));
    }
    if (!matchedUnit && typeof action.x === 'number' && typeof action.y === 'number') {
      let bestDist = 72;
      for (const candidate of candidates) {
        if (!this.matchesUnitKindFilter(candidate, action.unitKind)) continue;
        const d = dist(candidate.x, candidate.y, action.x, action.y);
        if (d < bestDist) {
          bestDist = d;
          matchedUnit = candidate;
        }
      }
    }
    if (!matchedUnit && ctx.unit && ctx.unit.hp > 0) {
      if (this.matchesUnitKindFilter(ctx.unit, action.unitKind)) {
        matchedUnit = ctx.unit;
      }
    }

    if (matchedUnit) {
      matchedUnit.hp = 0;
      this.spawnBurst(matchedUnit.x, matchedUnit.y, '#ef4444', 18);
      this.onUnitDeath(matchedUnit, null);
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
        this.spawnBurst(target.x, target.y, '#fbbf24', 14);
        MAP_DATA.buildings.landmarks.splice(idx, 1);
        mapChanged = true;
      }
    }
    if (!mapChanged && typeof refX === 'number' && typeof refY === 'number') {
      const mineIdx = this.goldMines.findIndex((m) => dist(m.x, m.y, refX, refY) <= 56);
      if (mineIdx >= 0) {
        const mine = this.goldMines[mineIdx];
        this.spawnBurst(mine.x, mine.y, '#fbbf24', 16);
        this.goldMines.splice(mineIdx, 1);
        this.minePresence.splice(mineIdx, 1);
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
          this.spawnBurst(obs.x, obs.y, '#cbd5e1', 12);
          MAP_DATA.obstacles.splice(obsIdx, 1);
          mapChanged = true;
        }
      }
    }
    if (mapChanged) {
      this.rebuildMap();
    }
  }

  private executeSetRegionTiles(action: MapActionDef) {
    if (!action.regionPathId) return;
    const region = getMapPaths(MAP_DATA).find(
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
          this.liveTileWalkability[key] = action.walkability;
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

    this.rebuildMap();
    for (const h of this.heroes) {
      if (h.hp > 0 && h.respawnTimer <= 0 && h.path.length > 0 && h.lastPathGoal) {
        this.setHeroPath(h, h.lastPathGoal.x, h.lastPathGoal.y);
      }
    }
  }

  update(dt: number, viewW = 1280, viewH = 720) {
    if (this.phase !== 'PLAYING') return;

    const settings = getMapSettings(MAP_DATA);
    dt *= settings.gameSpeedMultiplier;
    this.matchTime += dt;

    if (!MAP_DATA.actions) {
      this.passiveGoldTimer += dt;
      if (this.passiveGoldTimer >= settings.passiveGoldInterval) {
        this.passiveGoldTimer -= settings.passiveGoldInterval;
        if (settings.passiveGoldAmount > 0) {
          for (const h of this.heroes) {
            h.gold += settings.passiveGoldAmount;
            h.totalGold += settings.passiveGoldAmount;
          }
        }
      }
    }

    this.updateMapActionRules(dt);
    for (const h of this.heroes) this.updateHero(h, dt);
    for (const m of this.minions) this.updateMinion(m, dt);
    for (const c of this.creeps) this.updateCreep(c, dt);
    this.resolveUnitCollisions();
    for (const t of this.towers) this.updateTower(t, dt);
    this.updateProjectiles(dt);
    this.updateZones(dt);
    this.updateTraps(dt);
    this.updateSlashes(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateKillFeed(dt);

    this.aiDecisionTimer += dt;
    if (this.aiDecisionTimer >= 0.25) {
      this.aiDecisionTimer = 0;
      this.runAI();
    }

    this.updateCamera(dt, viewW, viewH);
    this.minions = this.minions.filter((m) => m.hp > 0);
    this.updateFogOfWar();
    this.updateTargetHighlights(viewW, viewH);
  }

  spawnWaveFromAction(action?: MapActionDef) {
    const allPaths = getMapPaths(MAP_DATA);
    const explicitPath = action?.pathId
      ? allPaths.find((p) => p.id === action.pathId)
      : undefined;
    const lanePaths = this.getLanePaths();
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
      const laneId: UnitLane = wavePath ? this.resolvePathLaneKey(wavePath) : 'mid';
      for (const team of teams) {
        const f = team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
        const dir = team === 'blue' ? 1 : -1;
        let sx = f.x + dir * 130;
        let sy = f.y - dir * 100;
        let headingAngle = team === 'blue' ? Math.atan2(-1, 1.35) : Math.atan2(1, -1.35);

        if (
          explicitPath &&
          typeof action?.pointIndex === 'number' &&
          explicitPath.points[action.pointIndex]
        ) {
          const pickedPt = explicitPath.points[action.pointIndex];
          const clamped = this.clampWalkable(pickedPt.x, pickedPt.y);
          sx = clamped.x;
          sy = clamped.y;
          const nextPt =
            explicitPath.points[action.pointIndex + 1] ??
            explicitPath.points[action.pointIndex - 1];
          if (nextPt) {
            headingAngle = Math.atan2(nextPt.y - pickedPt.y, nextPt.x - pickedPt.x);
          }
        } else if (typeof action?.x === 'number' && typeof action?.y === 'number') {
          const clamped = this.clampWalkable(action.x, action.y);
          sx = clamped.x;
          sy = clamped.y;
        } else if ((lanesToSpawn.length > 1 || explicitPath) && wavePath && wavePath.points.length >= 2) {
          const forward = this.resolveMinionLaneForward(wavePath, team);
          const startPt = forward ? wavePath.points[0] : wavePath.points[wavePath.points.length - 1];
          const nextPt = forward ? wavePath.points[1] : wavePath.points[wavePath.points.length - 2];
          const fromX = dist(startPt.x, startPt.y, f.x, f.y) <= 450 ? f.x : startPt.x;
          const fromY = dist(startPt.x, startPt.y, f.x, f.y) <= 450 ? f.y : startPt.y;
          const vx = nextPt.x - fromX;
          const vy = nextPt.y - fromY;
          const vLen = Math.hypot(vx, vy) || 1;
          const stepOut = fromX === f.x && fromY === f.y ? 160 : 40;
          const clamped = this.clampWalkable(fromX + (vx / vLen) * stepOut, fromY + (vy / vLen) * stepOut);
          sx = clamped.x;
          sy = clamped.y;
          headingAngle = Math.atan2(vy, vx);
        }

        for (let i = 0; i < meleeCount; i++) {
          const melee: MinionEntity = {
            id: nextId('minion'),
            type: 'minion',
            kind: 'melee',
            team,
            lane: laneId,
            x: sx + (i - 1) * 28,
            y: sy + (i - 1) * 22,
            radius: MINION_RADIUS,
            facing: team === 'blue' ? 1 : -1,
            headingAngle,
            turnRate: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.turnRate ?? 6.4,
            hp: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.hp ?? 200,
            maxHp: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.hp ?? 200,
            ad: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.ad ?? 18,
            armor: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.armor ?? 4,
            attackSpeed: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.attackSpeed ?? 1.2,
            attackCooldown: 0,
            attackAnimTimer: 0,
            attackAngle: 0,
            walkAnimTimer: 0,
            idleAnimTimer: Math.random() * 2.0,
            attackRange: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.attackRange ?? 50,
            sightRange: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.sightRange ?? 280,
            moveSpeed: MAP_DATA.unitOverrides?.[`minion_melee_${team}`]?.moveSpeed ?? 98,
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
          this.resolveWorldCollisions(melee);
          this.minions.push(melee);
          this.dispatchActionTrigger('unit_spawned', {
            unit: melee,
            team: melee.team,
            pathId: wavePath?.id,
          });
        }
        for (let i = 0; i < rangedCount; i++) {
          const rangedOv = MAP_DATA.unitOverrides?.[`minion_ranged_${team}`];
          const rangedHp = rangedOv?.hp ?? 140;
          const ranged: MinionEntity = {
            id: nextId('minion'),
            type: 'minion',
            kind: 'ranged',
            team,
            lane: laneId,
            x: sx - dir * 28 + (i - 0.5) * 32,
            y: sy + dir * 24 + (i - 0.5) * 26,
            radius: MINION_RADIUS,
            facing: team === 'blue' ? 1 : -1,
            headingAngle,
            turnRate: rangedOv?.turnRate ?? 6.8,
            hp: rangedHp,
            maxHp: rangedHp,
            ad: rangedOv?.ad ?? 22,
            armor: rangedOv?.armor ?? 2,
            attackSpeed: rangedOv?.attackSpeed ?? 0.95,
            attackCooldown: 0,
            attackAnimTimer: 0,
            attackAngle: 0,
            walkAnimTimer: 0,
            idleAnimTimer: Math.random() * 2.0,
            attackRange: rangedOv?.attackRange ?? 175,
            sightRange: rangedOv?.sightRange ?? 280,
            moveSpeed: rangedOv?.moveSpeed ?? 94,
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
          this.resolveWorldCollisions(ranged);
          this.minions.push(ranged);
          this.dispatchActionTrigger('unit_spawned', {
            unit: ranged,
            team: ranged.team,
            pathId: wavePath?.id,
          });
        }
      }
    }
  }

  resolveUnitCollisions() {
    type Collider = {
      entity: HeroEntity | MinionEntity | JungleCreepEntity;
      radius: number;
      mass: number;
    };

    const colliders: Collider[] = [];
    for (const h of this.heroes) {
      if (h.hp <= 0 || h.respawnTimer > 0) continue;
      // Airborne leaps (Heracles R) and underground blinks (Hades W) pass over units cleanly
      if (h.dash && (h.dash.type === 'wrath' || h.dash.type === 'wraith')) continue;
      colliders.push({ entity: h, radius: h.radius, mass: h.dash ? 4.5 : 3.0 });
    }
    for (const m of this.minions) {
      if (m.hp <= 0) continue;
      colliders.push({
        entity: m,
        radius: m.radius,
        mass: m.kind === 'melee' ? 1.2 : 1.0,
      });
    }
    for (const c of this.creeps) {
      if (c.hp <= 0) continue;
      colliders.push({
        entity: c,
        radius: c.radius,
        mass: c.kind === 'lion' ? 3.5 : 1.4,
      });
    }

    const n = colliders.length;
    if (n < 2) return;
    const displaced = new Uint8Array(n);

    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < n; i++) {
        const a = colliders[i];
        for (let j = i + 1; j < n; j++) {
          const b = colliders[j];
          const minDist = a.radius + b.radius + 1.5;
          const dx = b.entity.x - a.entity.x;
          const dy = b.entity.y - a.entity.y;
          const d = Math.hypot(dx, dy);
          if (d < minDist) {
            const overlap = minDist - d;
            const nx = d > 0.001 ? dx / d : Math.cos(i * 1.7 + j);
            const ny = d > 0.001 ? dy / d : Math.sin(i * 1.7 + j);
            const totalMass = a.mass + b.mass;
            const pushA = overlap * (b.mass / totalMass);
            const pushB = overlap * (a.mass / totalMass);
            a.entity.x -= nx * pushA;
            a.entity.y -= ny * pushA;
            b.entity.x += nx * pushB;
            b.entity.y += ny * pushB;
            displaced[i] = 1;
            displaced[j] = 1;
          }
        }
      }
    }

    for (let i = 0; i < n; i++) {
      if (displaced[i]) {
        this.resolveWorldCollisions(colliders[i].entity);
      }
    }
  }

  updateCreep(c: JungleCreepEntity, dt: number) {
    if (c.hp <= 0) {
      c.respawnTimer -= dt;
      if (c.respawnTimer <= 0) {
        c.x = c.homeX;
        c.y = c.homeY;
        c.hp = c.maxHp;
        c.aggroTargetId = null;
        c.poisonStacks = 0;
        c.poisonTimer = 0;
        c.slowTimer = 0;
        c.rootTimer = 0;
        c.stunTimer = 0;
        this.spawnBurst(c.x, c.y, '#86efac', 8);
      }
      return;
    }

    c.idleAnimTimer += dt;
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
    if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - dt);
    if (c.attackAnimTimer > 0) c.attackAnimTimer = Math.max(0, c.attackAnimTimer - dt);
    if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
    if (c.rootTimer > 0) c.rootTimer = Math.max(0, c.rootTimer - dt);

    if (c.poisonTimer > 0 && c.poisonStacks > 0) {
      c.poisonTimer -= dt;
      c.poisonTickTimer += dt;
      if (c.poisonTickTimer >= 0.5) {
        c.poisonTickTimer -= 0.5;
        const dionysus = this.heroes.find((x) => x.heroId === 'dionysus') || null;
        this.dealDamage(dionysus, c, c.poisonStacks * 2, 'true');
        if (c.hp <= 0) return;
      }
      if (c.poisonTimer <= 0) c.poisonStacks = 0;
    }

    if (c.stunTimer > 0) {
      c.stunTimer = Math.max(0, c.stunTimer - dt);
      return;
    }

    if (c.aggroTargetId) {
      const tgt = this.findById(c.aggroTargetId);
      const tooFarFromHome = dist(c.x, c.y, c.homeX, c.homeY) > 360;
      if (!tgt || tgt.hp <= 0 || tooFarFromHome) {
        c.aggroTargetId = null;
      } else {
        const reach = c.attackRange + (tgt.radius || 16) + 4;
        const d = dist(c.x, c.y, tgt.x, tgt.y);
        const targetAngle = Math.atan2(tgt.y - c.y, tgt.x - c.x);

        if (d <= reach) {
          const angleDiff = steerHeading(c, targetAngle, dt);
          if (angleDiff <= 0.42 && c.attackCooldown <= 0) {
            c.attackCooldown = 1 / c.attackSpeed;
            c.attackAnimTimer = 0.3;
            c.attackAngle = c.headingAngle;
            this.dealDamage(null, tgt, c.ad, 'physical');
            this.slashes.push({
              x: c.x,
              y: c.y,
              angle: c.attackAngle,
              radius: c.attackRange + 8,
              color: c.kind === 'lion' ? '#f59e0b' : c.kind === 'snake' ? '#4ade80' : '#cbd5e1',
              life: 0.16,
              maxLife: 0.16,
            });
            if (c.kind === 'snake' && !isTower(tgt)) {
              tgt.poisonStacks = Math.min(4, (tgt.poisonStacks || 0) + 1);
              tgt.poisonTimer = 2.5;
            }
          } else if (angleDiff > 0.42) {
            c.walkAnimTimer += dt * 0.55;
          }
        } else if (c.rootTimer <= 0) {
          const spd = c.slowTimer > 0 ? c.moveSpeed * (1 - c.slowFactor) : c.moveSpeed;
          stepUnitWithTurn(c, targetAngle, d, spd, dt, false);
        } else {
          steerHeading(c, targetAngle, dt);
        }
      }
    } else {
      const dHome = dist(c.x, c.y, c.homeX, c.homeY);
      if (dHome > 10 && c.rootTimer <= 0) {
        const homeAngle = Math.atan2(c.homeY - c.y, c.homeX - c.x);
        stepUnitWithTurn(c, homeAngle, dHome, c.moveSpeed, dt, true);
      }
      if (c.hp < c.maxHp) {
        c.hp = Math.min(c.maxHp, c.hp + 25 * dt);
      }
    }

    this.resolveWorldCollisions(c);
  }

  updateHero(h: HeroEntity, dt: number) {
    if (h.hp <= 0 || h.respawnTimer > 0) {
      const wasCounting = h.respawnTimer > 0;
      if (wasCounting) {
        h.respawnTimer = Math.max(0, h.respawnTimer - dt);
      }
      if (wasCounting && h.respawnTimer <= 0) {
        this.dispatchActionTrigger('hero_respawn_ready', { unit: h, team: h.team, dt });
      }
      return;
    }

    h.idleAnimTimer += dt;
    for (const k of ['Q', 'W', 'E', 'R'] as AbilityKey[]) {
      if (h.cooldowns[k] > 0) h.cooldowns[k] = Math.max(0, h.cooldowns[k] - dt);
    }
    if (h.hitFlash > 0) h.hitFlash -= dt;
    if (h.attackAnimTimer > 0) h.attackAnimTimer = Math.max(0, h.attackAnimTimer - dt);
    if (h.attackCooldown > 0) h.attackCooldown = Math.max(0, h.attackCooldown - dt);
    if (h.slowTimer > 0) h.slowTimer = Math.max(0, h.slowTimer - dt);
    if (h.rootTimer > 0) h.rootTimer = Math.max(0, h.rootTimer - dt);
    if (h.buffSpeedTimer > 0) h.buffSpeedTimer = Math.max(0, h.buffSpeedTimer - dt);
    if (h.jungleBuffTimer > 0) h.jungleBuffTimer = Math.max(0, h.jungleBuffTimer - dt);
    if (h.shieldTimer > 0) {
      h.shieldTimer -= dt;
      if (h.shieldTimer <= 0) h.shield = 0;
    }
    if (h.passiveTimer > 0) {
      h.passiveTimer -= dt;
      if (h.passiveTimer <= 0) h.passiveStacks = 0;
    }

    if (h.poisonTimer > 0 && h.poisonStacks > 0) {
      h.poisonTimer -= dt;
      h.poisonTickTimer += dt;
      if (h.poisonTickTimer >= 0.5) {
        h.poisonTickTimer -= 0.5;
        const dionysus = this.heroes.find((x) => x.heroId === 'dionysus' && x.team !== h.team) || null;
        this.dealDamage(dionysus, h, h.poisonStacks * 2, 'true');
      }
      if (h.poisonTimer <= 0) h.poisonStacks = 0;
    }

    if (h.stunTimer > 0) {
      h.stunTimer = Math.max(0, h.stunTimer - dt);
      return;
    }

    const settings = getMapSettings(MAP_DATA);
    const st = this.getEffectiveStats(h);
    const km = h.isPlayer && settings.allowWasdMove ? this.keyboardMove : null;
    const tm = h.isPlayer ? this.touchMove : null;
    const gm = h.isPlayer ? this.gamepadMove : null;
    const kbDx = km ? (km.right ? 1 : 0) - (km.left ? 1 : 0) : 0;
    const kbDy = km ? (km.down ? 1 : 0) - (km.up ? 1 : 0) : 0;
    const touchDx = tm ? tm.dx : 0;
    const touchDy = tm ? tm.dy : 0;
    const gpDx = gm ? gm.dx : 0;
    const gpDy = gm ? gm.dy : 0;
    const rawMoveDx = kbDx + touchDx + gpDx;
    const rawMoveDy = settings.gravityEnabled ? 0 : kbDy + touchDy + gpDy;
    const isDirectMoving = settings.gravityEnabled
      ? Math.abs(rawMoveDx) > 0.08
      : Math.hypot(rawMoveDx, rawMoveDy) > 0.08;

    if (settings.gravityEnabled) {
      if (h.rootTimer <= 0 && !h.dash) {
        const horizMag = clamp(rawMoveDx, -1, 1);
        if (Math.abs(horizMag) > 0.08) {
          const moveStep = st.moveSpeed * horizMag * dt;
          h.x += moveStep;
          h.facing = horizMag >= 0 ? 1 : -1;
          h.headingAngle = horizMag >= 0 ? 0 : Math.PI;
          h.walkAnimTimer += Math.abs(moveStep) * 0.06;
          h.path = [];
          h.attackTargetId = null;
          h.attackMoveTarget = null;
          h.attackInPlace = false;
          this.cancelRecall(h);
          h.stopped = false;
        }
        const wantsJump = (km?.up ?? false) || gpDy < -0.5 || touchDy < -0.5;
        if (wantsJump && this.heroGrounded.has(h.id)) {
          h.vy = -settings.jumpImpulse;
          this.heroGrounded.delete(h.id);
          this.cancelRecall(h);
        }
      }
    } else if (h.rootTimer <= 0 && !h.dash && isDirectMoving) {
      const mag = Math.hypot(rawMoveDx, rawMoveDy) || 1;
      const scale = Math.min(1, mag);
      const desiredAngle = Math.atan2(rawMoveDy, rawMoveDx);
      stepUnitWithTurn(h, desiredAngle, 9999, st.moveSpeed * scale, dt, false);
      h.path = [];
      h.attackTargetId = null;
      h.attackMoveTarget = null;
      h.attackInPlace = false;
      this.cancelRecall(h);
      h.stopped = false;
    } else if (h.dash || (h.rootTimer <= 0 && h.path.length > 0)) {
      this.cancelRecall(h);
    }

    if (h.recallTimer > 0) {
      h.recallTimer -= dt;
      if (h.recallTimer <= 1e-6) {
        h.recallTimer = 0;
        const f = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
        const dest = this.clampWalkable(
          f.x + (h.team === 'blue' ? 85 : -85),
          f.y + (h.team === 'blue' ? -65 : 65),
          h.radius || HERO_RADIUS
        );
        h.x = dest.x;
        h.y = dest.y;
        this.spawnBurst(h.x, h.y, '#93c5fd', 12);
      }
    }

    if (h.dash) {
      h.dash.t += dt;
      const t = Math.min(1, h.dash.t / h.dash.dur);
      const rate = Math.min(1, dt / Math.max(0.05, h.dash.dur - h.dash.t + dt));
      if (Math.hypot(h.dash.tx - h.x, h.dash.ty - h.y) > 2) {
        h.headingAngle = Math.atan2(h.dash.ty - h.y, h.dash.tx - h.x);
      }
      h.x += (h.dash.tx - h.x) * rate;
      h.y += (h.dash.ty - h.y) * rate;
      if (t >= 1) {
        this.finishDash(h);
        h.dash = null;
      }
    }

    if (!h.dash && !isDirectMoving) {
      let target: CombatEntity | null = null;
      if (h.attackTargetId) {
        const found = this.findById(h.attackTargetId);
        if (found && found.hp > 0 && (!h.isPlayer || this.isEntityVisibleToPlayer(found))) {
          target = found;
        } else {
          h.attackTargetId = null;
        }
      }

      if (!target && (h.attackMoveTarget || (h.isPlayer && h.attackInPlace))) {
        const near = this.findLowestHpEnemy(h, st.attackRange + 160, true, true);
        if (near) {
          target = near;
          h.attackTargetId = near.id;
        }
      }

      if (!target && !h.stopped && h.path.length === 0 && h.recallTimer <= 0) {
        const near = this.findLowestHpEnemy(h, st.attackRange + 12, !h.isPlayer, false);
        if (near) target = near;
      }

      if (target) {
        const reach = st.attackRange + (target.radius || 0) + 4;
        const d = dist(h.x, h.y, target.x, target.y);
        const aiInDanger = !h.isPlayer && this.isPointUnsafeForAi(h, h.x, h.y);
        const targetInDangerForAi =
          !h.isPlayer && d > reach && this.isPointUnsafeForAi(h, target.x, target.y);

        if (aiInDanger || targetInDangerForAi) {
          h.attackTargetId = null;
          h.attackMoveTarget = null;
        } else if (d <= reach) {
          h.path = [];
          const targetAngle = Math.atan2(target.y - h.y, target.x - h.x);
          const angleDiff = steerHeading(h, targetAngle, dt);
          if (angleDiff <= 0.35 && h.attackCooldown <= 0) {
            this.performAutoAttack(h, target, st);
          } else if (angleDiff > 0.35) {
            h.walkAnimTimer += dt * 0.55;
          }
        } else if (h.rootTimer <= 0 && (h.attackTargetId === target.id || !h.isPlayer)) {
          if (
            h.path.length === 0 ||
            !h.lastPathGoal ||
            dist(h.lastPathGoal.x, h.lastPathGoal.y, target.x, target.y) > 28
          ) {
            this.setHeroPath(h, target.x, target.y);
          }
        }
      } else if (
        h.isPlayer &&
        h.attackInPlace &&
        h.path.length === 0 &&
        h.recallTimer <= 0 &&
        h.attackCooldown <= 0
      ) {
        this.performAttackInPlace(h, st);
      }
    }

    if (h.rootTimer <= 0 && !h.dash && !isDirectMoving && h.path.length > 0) {
      const wp = h.path[0];
      const dx = wp.x - h.x;
      const dy = wp.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d < 12) {
        h.path.shift();
        if (h.path.length === 0) h.attackMoveTarget = null;
      } else {
        const wpAngle = Math.atan2(dy, dx);
        stepUnitWithTurn(h, wpAngle, d, st.moveSpeed, dt, true);
      }
    }

    if (settings.gravityEnabled && !h.dash) {
      h.vy = Math.min(1400, h.vy + settings.gravityStrength * dt);
      const predictedY = h.y + h.vy * dt;
      h.y = predictedY;
      this.resolveWorldCollisions(h);
      if (h.vy >= 0 && (h.y < predictedY - 0.1 || h.y >= WORLD_HEIGHT - (h.radius || HERO_RADIUS) - 0.5)) {
        h.vy = 0;
        this.heroGrounded.add(h.id);
      } else if (h.vy < 0 && h.y > predictedY + 0.1) {
        h.vy = 0;
        this.heroGrounded.delete(h.id);
      } else {
        this.heroGrounded.delete(h.id);
      }
    } else {
      this.resolveWorldCollisions(h);
    }

    const f = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    if (dist(h.x, h.y, f.x, f.y) <= f.radius) {
      h.hp = Math.min(h.maxHp, h.hp + 60 * f.healingMultiplier * dt);
      h.mana = Math.min(h.maxMana, h.mana + 30 * f.healingMultiplier * dt);
    }
    if (st.hpRegen > 0 && h.hp > 0) {
      h.hp = Math.min(h.maxHp, h.hp + st.hpRegen * dt);
    }
    h.mana = Math.min(h.maxMana, h.mana + st.manaRegen * dt);
    if (h.xp >= h.xpToNext) this.levelUp(h);

    if (h.isPlayer && this.autoCastThirdSkill) {
      this.tryAutoCastThirdSkill(h, st);
    }
  }

  tryAutoCastThirdSkill(h: HeroEntity, st: EffectiveStats) {
    if (h.respawnTimer > 0 || h.stunTimer > 0 || h.dash || h.recallTimer > 0) return;
    const ab = HERO_CONFIGS[h.heroId].abilities.E;
    if (!ab || h.cooldowns.E > 0 || h.mana < ab.manaCost) return;

    const fountain = h.team === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
    if (dist(h.x, h.y, fountain.x, fountain.y) <= fountain.radius + 15) return;

    let target: CombatEntity | null = null;
    if (h.attackTargetId) {
      const found = this.findById(h.attackTargetId);
      if (found && found.hp > 0 && found.team !== h.team) target = found;
    }

    if (h.heroId === 'heracles') {
      const threat = target && dist(h.x, h.y, target.x, target.y) <= 260
        ? target
        : this.findNearestEnemy(h, 250, true, false);
      if (threat) this.castAbility(h, 'E', threat.x, threat.y);
    } else if (h.heroId === 'artemis') {
      const prey = target && dist(h.x, h.y, target.x, target.y) <= ab.range
        ? target
        : this.findNearestEnemy(h, ab.range, false, true);
      if (prey) this.castAbility(h, 'E', prey.x, prey.y);
    } else if (h.heroId === 'hades') {
      const prey = target && dist(h.x, h.y, target.x, target.y) <= 420
        ? target
        : this.findNearestEnemy(h, 390, true, false);
      if (prey) this.castAbility(h, 'E', prey.x, prey.y);
    } else if (h.heroId === 'dionysus') {
      if (h.wineCharges > 0) return;
      const prey = target && dist(h.x, h.y, target.x, target.y) <= st.attackRange + 120
        ? target
        : this.findNearestEnemy(h, st.attackRange + 110, true, true);
      if (prey) this.castAbility(h, 'E', prey.x, prey.y);
    }
  }

  finishDash(h: HeroEntity) {
    if (!h.dash) return;
    const d = h.dash;
    const st = this.getEffectiveStats(h);
    if (d.type === 'slam') {
      const targets = this.unitsInRadius(h.x, h.y, d.radius, h.team);
      for (const t of targets) {
        this.dealDamage(h, t, st.ad * 1.2 + 40, 'physical');
        this.applySlow(t, 0.35, 2);
      }
      this.spawnBurst(h.x, h.y, '#e67e22', 18);
    } else if (d.type === 'wrath') {
      const targets = this.unitsInRadius(h.x, h.y, d.radius, h.team);
      for (const t of targets) {
        this.dealDamage(h, t, st.ad * 1.8 + 60, 'physical');
        this.applyStun(t, 1.1);
      }
      this.spawnBurst(h.x, h.y, '#f1c40f', 24);
    } else if (d.type === 'charge') {
      const targets = this.unitsInRadius(h.x, h.y, d.radius, h.team);
      for (const t of targets) {
        this.dealDamage(h, t, st.ad * 1.0 + 20, 'physical');
      }
      this.spawnBurst(h.x, h.y, '#e67e22', 12);
    }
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
      if (e.hp <= 0 || e.team === src.team) return;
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
    this.cancelRecall(src);
    src.attackCooldown = 1 / st.attackSpeed;
    src.attackAnimTimer = 0.3;
    src.attackAngle = Math.atan2(tgt.y - src.y, tgt.x - src.x);
    if (Math.abs(tgt.x - src.x) > 1) src.facing = tgt.x >= src.x ? 1 : -1;

    const isMelee = HERO_CONFIGS[src.heroId].rangeType === 'Melee';
    if (isMelee) {
      this.dealDamage(src, tgt, st.ad, 'physical');
      this.slashes.push({
        x: src.x,
        y: src.y,
        angle: src.attackAngle,
        radius: st.attackRange + 8,
        color: '#fde047',
        life: 0.16,
        maxLife: 0.16,
      });
      this.spawnBurst(tgt.x, tgt.y, '#fef08a', 4);
      if (src.isPlayer) sfx.melee();

      if (src.heroId === 'heracles') {
        src.autoCounter = (src.autoCounter || 0) + 1;
        if (src.autoCounter % 3 === 0) {
          this.dealDamage(src, tgt, st.ad * 0.45, 'physical');
          const healAmt = Math.round(st.ad * 0.25);
          src.hp = Math.min(src.maxHp, src.hp + healAmt);
          this.addFloatingText(src.x, src.y - 40, `+${healAmt} HP`, '#34d399', 2.7);
        }
      }
    } else {
      const projType: Projectile['type'] =
        src.heroId === 'dionysus' ? 'grape_auto' : src.heroId === 'hades' ? 'orbPurple' : 'arrow';
      this.projectiles.push({
        type: projType,
        x: src.x + Math.cos(src.attackAngle) * 14,
        y: src.y + Math.sin(src.attackAngle) * 14,
        tx: tgt.x,
        ty: tgt.y,
        tgtId: tgt.id,
        srcId: src.id,
        dmg: st.ad,
        speed: 720,
        team: src.team,
        radius: 8,
        life: 1.4,
      });
      if (src.isPlayer) {
        if (src.heroId === 'artemis') sfx.bow();
        else sfx.spellBolt();
      }
    }
  }

  performAttackInPlace(src: HeroEntity, st: EffectiveStats) {
    this.cancelRecall(src);
    src.attackCooldown = 1 / st.attackSpeed;
    src.attackAnimTimer = 0.3;
    src.attackAngle = src.headingAngle;

    if (HERO_CONFIGS[src.heroId].rangeType === 'Melee') {
      this.slashes.push({
        x: src.x,
        y: src.y,
        angle: src.attackAngle,
        radius: st.attackRange + 8,
        color: '#fde047',
        life: 0.16,
        maxLife: 0.16,
      });
      if (src.isPlayer) sfx.melee();
      return;
    }

    const type: Projectile['type'] =
      src.heroId === 'dionysus' ? 'grape_auto' : src.heroId === 'hades' ? 'orbPurple' : 'arrow';
    const dx = Math.cos(src.headingAngle);
    const dy = Math.sin(src.headingAngle);
    this.projectiles.push({
      type,
      x: src.x + dx * 14,
      y: src.y + dy * 14,
      dx,
      dy,
      srcId: src.id,
      dmg: st.ad,
      speed: 720,
      team: src.team,
      radius: 8,
      life: 1.4,
    });

    if (src.isPlayer) {
      if (src.heroId === 'artemis') sfx.bow();
      else sfx.spellBolt();
    }
  }

  levelUp(h: HeroEntity) {
    h.xp -= h.xpToNext;
    h.level++;
    h.xpToNext = Math.round(h.xpToNext * 1.25);
    const cfg = HERO_CONFIGS[h.heroId];
    // Grant +5% max HP and a modest 10% heal instead of a full HP reset so level-ups don't swing duels unfairly
    h.maxHp *= 1.05;
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.1);
    h.maxMana += cfg.manaPerLevel;
    h.mana = h.maxMana;
    h.ad += cfg.adPerLevel;
    if (h.isPlayer) {
      sfx.levelUp();
      this.addFloatingText(h.x, h.y - 50, 'LEVEL UP!', '#fde047', 1.2);
    }
  }

  updateMinion(m: MinionEntity, dt: number) {
    if (m.hp <= 0) return;
    if (m.isSummon && m.lifeTimer !== undefined) {
      m.lifeTimer -= dt;
      if (m.lifeTimer <= 0) {
        m.hp = 0;
        this.spawnBurst(m.x, m.y, '#a855f7', 6);
        return;
      }
    }
    m.idleAnimTimer += dt;
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
    if (m.attackCooldown > 0) m.attackCooldown = Math.max(0, m.attackCooldown - dt);
    if (m.attackAnimTimer > 0) m.attackAnimTimer = Math.max(0, m.attackAnimTimer - dt);
    if (m.slowTimer > 0) m.slowTimer = Math.max(0, m.slowTimer - dt);
    if (m.rootTimer > 0) m.rootTimer = Math.max(0, m.rootTimer - dt);

    if (m.poisonTimer > 0 && m.poisonStacks > 0) {
      m.poisonTimer -= dt;
      m.poisonTickTimer += dt;
      if (m.poisonTickTimer >= 0.5) {
        m.poisonTickTimer -= 0.5;
        const dionysus = this.heroes.find((x) => x.heroId === 'dionysus' && x.team !== m.team) || null;
        this.dealDamage(dionysus, m, m.poisonStacks * 2, 'true');
        if (m.hp <= 0) return;
      }
      if (m.poisonTimer <= 0) m.poisonStacks = 0;
    }

    if (m.stunTimer > 0) {
      m.stunTimer = Math.max(0, m.stunTimer - dt);
      return;
    }

    // Minions target opposing lane units only (never neutral jungle creeps)
    let target: CombatEntity | null = null;
    const nearbyEnemy = this.findNearestEnemy(m, 260, false, false);
    if (nearbyEnemy) {
      target = nearbyEnemy;
      m.attackTargetId = nearbyEnemy.id;
    } else {
      if (m.attackTargetId) {
        const cur = this.findById(m.attackTargetId);
        if (
          cur &&
          cur.hp > 0 &&
          cur.team !== 'neutral' &&
          dist(m.x, m.y, cur.x, cur.y) - (cur.radius || 0) <= DEFAULT_RANGE
        ) {
          target = cur;
        } else {
          m.attackTargetId = null;
        }
      }
      if (!target) {
        let bestTower: TowerEntity | null = null;
        let bestTowerD = DEFAULT_RANGE;
        for (const t of this.towers) {
          if (t.hp <= 0 || t.team === m.team) continue;
          const dTower = dist(m.x, m.y, t.x, t.y) - t.radius;
          if (dTower <= bestTowerD) {
            bestTowerD = dTower;
            bestTower = t;
          }
        }
        if (bestTower) {
          target = bestTower;
          m.attackTargetId = bestTower.id;
        }
      }
    }

    if (target) {
      const reach = m.attackRange + (target.radius || 0) + 4;
      const d = dist(m.x, m.y, target.x, target.y);
      if (d <= reach) {
        m.path = [];
        const targetAngle = Math.atan2(target.y - m.y, target.x - m.x);
        const angleDiff = steerHeading(m, targetAngle, dt);
        if (angleDiff <= 0.38 && m.attackCooldown <= 0) {
          m.attackCooldown = 1 / m.attackSpeed;
          m.attackAnimTimer = 0.28;
          m.attackAngle = m.headingAngle;
          if (m.kind === 'ranged') {
            this.projectiles.push({
              type: m.isSummon ? 'orbPurple' : 'arrow',
              x: m.x,
              y: m.y,
              tx: target.x,
              ty: target.y,
              tgtId: target.id,
              srcId: m.id,
              dmg: m.ad,
              speed: 540,
              team: m.team,
              radius: 6,
              life: 1.4,
            });
          } else {
            this.dealDamage(m, target, m.ad, m.isSummon ? 'magic' : 'physical');
            this.slashes.push({
              x: m.x,
              y: m.y,
              angle: m.attackAngle,
              radius: m.attackRange + 4,
              color: m.isSummon ? '#c084fc' : m.team === 'blue' ? '#93c5fd' : '#fca5a5',
              life: 0.14,
              maxLife: 0.14,
            });
          }
        } else if (angleDiff > 0.38) {
          m.walkAnimTimer += dt * 0.55;
        }
      } else if (m.rootTimer <= 0) {
        if (
          m.path.length === 0 ||
          !m.lastPathGoal ||
          dist(m.lastPathGoal.x, m.lastPathGoal.y, target.x, target.y) > 40
        ) {
          m.lastPathGoal = { x: target.x, y: target.y };
          m.path = [this.getMinionWaypoint(m, target)];
        }
        if (m.path.length > 0) {
          const wp = m.path[0];
          const dx = wp.x - m.x;
          const dy = wp.y - m.y;
          const dd = Math.hypot(dx, dy);
          if (dd < 12) {
            m.path.shift();
          } else {
            const spd = m.slowTimer > 0 ? m.moveSpeed * (1 - m.slowFactor) : m.moveSpeed;
            const wpAngle = Math.atan2(dy, dx);
            stepUnitWithTurn(m, wpAngle, dd, spd, dt, true);
          }
        }
      }
    } else if (m.rootTimer <= 0 && m.lanePointIndex !== undefined) {
      // Lane march follows precomputed cached Vector Flow Fields without per-minion pathfinding
      m.path = [];
      m.lastPathGoal = null;
      const flowEntry = this.getMinionFlowField(m);
      const spd = m.slowTimer > 0 ? m.moveSpeed * (1 - m.slowFactor) : m.moveSpeed;
      if (flowEntry) {
        const { field, isFinalPoint } = flowEntry;
        const distToGoal = dist(m.x, m.y, field.targetX, field.targetY);
        if (isFinalPoint && distToGoal <= MELEE_RANGE) {
          const fallbackTower = this.towers.find((t) => t.team !== m.team && t.hp > 0);
          const fallbackTarget =
            fallbackTower || this.heroes.find((h) => h.team !== m.team && h.hp > 0) || null;
          if (fallbackTarget) {
            const wp = this.getMinionWaypoint(m, fallbackTarget);
            const dx = wp.x - m.x;
            const dy = wp.y - m.y;
            const dd = Math.hypot(dx, dy);
            if (dd > 1) stepUnitWithTurn(m, Math.atan2(dy, dx), dd, spd, dt, true);
          }
        } else {
          const cellIdx = field.getCellIndex(m.x, m.y);
          const vx = field.dirX[cellIdx];
          const vy = field.dirY[cellIdx];
          if (vx !== 0 || vy !== 0) {
            stepUnitWithTurn(m, Math.atan2(vy, vx), CELL_SIZE, spd, dt, true);
          }
        }
      }
    }

    this.resolveWorldCollisions(m);
  }

  updateTower(t: TowerEntity, dt: number) {
    if (t.hp <= 0) {
      t.targetId = null;
      return;
    }
    if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
    if (t.attackCooldown > 0) t.attackCooldown = Math.max(0, t.attackCooldown - dt);
    if (t.aggroHeroTimer > 0) t.aggroHeroTimer = Math.max(0, t.aggroHeroTimer - dt);

    let target: CombatEntity | null = null;
    if (t.targetId) {
      const existing = this.findById(t.targetId);
      if (
        existing &&
        existing.hp > 0 &&
        existing.team !== t.team &&
        dist(t.x, t.y, existing.x, existing.y) <= t.range
      ) {
        target = existing;
      }
    }
    if (!target) {
      let bestD = t.range;
      for (const m of this.minions) {
        if (m.hp <= 0 || m.team === t.team) continue;
        const d = dist(t.x, t.y, m.x, m.y);
        if (d < bestD) {
          bestD = d;
          target = m;
        }
      }
    }
    if (!target) {
      for (const h of this.heroes) {
        if (h.hp <= 0 || h.team === t.team) continue;
        const d = dist(t.x, t.y, h.x, h.y);
        if (d < t.range) {
          target = h;
          break;
        }
      }
    }
    t.targetId = target ? target.id : null;

    if (t.attackCooldown <= 0 && target) {
      t.attackCooldown = 1 / t.attackSpeed;
      this.projectiles.push({
        type: t.team === 'blue' ? 'orbBlue' : 'orbRed',
        x: t.x,
        y: t.y - 10,
        tx: target.x,
        ty: target.y,
        tgtId: target.id,
        srcId: t.id,
        dmg: t.ad,
        speed: 600,
        team: t.team,
        radius: 8,
        life: 1.5,
      });
      sfx.tower();
    }
  }

  updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const srcEntity = (p.srcId ? this.findById(p.srcId) : undefined) || { team: p.team };

      if (p.tgtId) {
        const tgt = this.findById(p.tgtId);
        if (!tgt || tgt.hp <= 0) {
          this.projectiles.splice(i, 1);
          continue;
        }
        const dx = tgt.x - p.x;
        const dy = tgt.y - p.y;
        const d = Math.hypot(dx, dy);
        p.dx = d > 0.001 ? dx / d : 1;
        p.dy = d > 0.001 ? dy / d : 0;
        const step = p.speed * dt;

        if (d <= step + (tgt.radius || 8) * 0.45) {
          if (p.type === 'grape') {
            this.explodeGrape(p, tgt.x, tgt.y, srcEntity);
          } else if (p.type === 'grape_auto') {
            this.dealDamage(srcEntity, tgt, p.dmg, 'physical');
            this.spawnBurst(tgt.x, tgt.y, '#a855f7', 5);
            if (!isTower(tgt)) {
              const stacksToAdd =
                srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0 ? 2 : 1;
              tgt.poisonStacks = Math.min(8, (tgt.poisonStacks || 0) + stacksToAdd);
              tgt.poisonTimer = 3;
            }
            if (srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0) {
              srcEntity.wineCharges--;
              srcEntity.hp = Math.min(srcEntity.maxHp, srcEntity.hp + 15);
              this.addFloatingText(srcEntity.x, srcEntity.y - 36, '+15 HP', '#34d399', 2.55);
            }
          } else if (p.type === 'soulbolt') {
            this.dealDamage(srcEntity, tgt, p.dmg, 'magic');
            this.applyStun(tgt, 0.8);
          } else {
            const dmgType = p.type === 'orbPurple' ? 'magic' : 'physical';
            this.dealDamage(srcEntity, tgt, p.dmg, dmgType);
            if (srcEntity && 'heroId' in srcEntity && srcEntity.heroId === 'artemis' && isHero(tgt)) {
              srcEntity.passiveStacks = Math.min(5, (srcEntity.passiveStacks || 0) + 1);
              srcEntity.passiveTimer = 5.0;
            }
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      } else if (p.tx !== undefined && p.ty !== undefined) {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const d = Math.hypot(dx, dy);
        p.dx = d > 0.001 ? dx / d : 1;
        p.dy = d > 0.001 ? dy / d : 0;
        const step = p.speed * dt;
        if (d <= step) {
          if (p.type === 'grape') this.explodeGrape(p, p.tx, p.ty, srcEntity);
          this.projectiles.splice(i, 1);
          continue;
        }
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      } else if (p.dx !== undefined && p.dy !== undefined) {
        p.x += p.dx * p.speed * dt;
        p.y += p.dy * p.speed * dt;
        for (const e of [...this.heroes, ...this.minions, ...this.creeps]) {
          if (e.hp <= 0 || e.team === p.team) continue;
          if (p.hitIds && p.hitIds.has(e.id)) continue;
          if (dist(p.x, p.y, e.x, e.y) < (e.radius || 16) + p.radius) {
            if (p.hitIds) p.hitIds.add(e.id);
            if (p.type === 'soulbolt') {
              this.dealDamage(srcEntity, e, p.dmg, 'magic');
              this.applyStun(e, 0.8);
            } else if (p.type === 'grape_auto') {
              this.dealDamage(srcEntity, e, p.dmg, 'physical');
              this.spawnBurst(e.x, e.y, '#a855f7', 5);
              if (!isTower(e)) {
                const stacksToAdd =
                  srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0 ? 2 : 1;
                e.poisonStacks = Math.min(8, (e.poisonStacks || 0) + stacksToAdd);
                e.poisonTimer = 3;
              }
              if (srcEntity && 'heroId' in srcEntity && srcEntity.wineCharges > 0) {
                srcEntity.wineCharges--;
                srcEntity.hp = Math.min(srcEntity.maxHp, srcEntity.hp + 15);
                this.addFloatingText(srcEntity.x, srcEntity.y - 36, '+15 HP', '#34d399', 2.55);
              }
            } else if (p.type === 'moonshot' || p.type === 'arrow') {
              this.dealDamage(srcEntity, e, p.dmg, 'physical');
              if (srcEntity && 'heroId' in srcEntity && srcEntity.heroId === 'artemis' && isHero(e)) {
                srcEntity.passiveStacks = Math.min(5, (srcEntity.passiveStacks || 0) + 1);
                srcEntity.passiveTimer = 5.0;
              }
            } else {
              this.dealDamage(srcEntity, e, p.dmg, 'magic');
            }
            if (!p.pierce) {
              this.projectiles.splice(i, 1);
              break;
            }
          }
        }
      }
    }
  }

  explodeGrape(p: Projectile, tx: number, ty: number, src: CombatEntity | { team: Team }) {
    const targets = this.unitsInRadius(tx, ty, 80, p.team);
    for (const t of targets) {
      this.dealDamage(src, t, p.dmg, 'magic');
      this.applySlow(t, 0.25, 2);
      if (!isTower(t)) {
        t.poisonStacks = Math.min(8, (t.poisonStacks || 0) + 1);
        t.poisonTimer = 3;
      }
    }
    this.spawnBurst(tx, ty, '#e67e22', 14);
  }

  updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      if (z.delay && z.delay > 0) {
        z.delay -= dt;
        continue;
      }
      z.life -= dt;
      z.tickTimer = (z.tickTimer || 0) + dt;
      if (z.tickTimer >= 0.4) {
        z.tickTimer -= 0.4;
        const srcEntity = this.findById(z.srcId) || { team: z.team };
        const targets = this.unitsInRadius(z.x, z.y, z.radius, z.team);
        for (const t of targets) {
          if (z.dmg > 0) this.dealDamage(srcEntity, t, z.dmg, 'magic');
          if (z.poison && !isTower(t)) {
            t.poisonStacks = Math.min(8, (t.poisonStacks || 0) + 1);
            t.poisonTimer = 3;
          }
          if (z.type === 'volley' || z.type === 'miasma') this.applySlow(t, 0.4, 1);
          if (z.pull && !isTower(t)) {
            const dx = z.x - t.x;
            const dy = z.y - t.y;
            const d = Math.hypot(dx, dy) || 1;
            t.x += (dx / d) * 60 * dt * 2.5;
            t.y += (dy / d) * 60 * dt * 2.5;
          }
        }
      }
      if (z.life <= 0) this.zones.splice(i, 1);
    }
  }

  updateTraps(dt: number) {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      tr.life -= dt;
      if (tr.armTime > 0) {
        tr.armTime -= dt;
        continue;
      }
      const srcEntity = this.findById(tr.srcId) || { team: tr.team };
      for (const e of [...this.heroes, ...this.minions, ...this.creeps]) {
        if (e.hp <= 0 || e.team === tr.team) continue;
        if (dist(tr.x, tr.y, e.x, e.y) < tr.radius) {
          this.applyRoot(e, 1.5);
          this.dealDamage(srcEntity, e, 30, 'magic');
          this.addFloatingText(e.x, e.y - 30, 'Rooted!', '#a3e4d7', 1.0);
          this.traps.splice(i, 1);
          break;
        }
      }
      if (tr.life <= 0 && this.traps[i] === tr) this.traps.splice(i, 1);
    }
  }

  updateSlashes(dt: number) {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
  }

  updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 30 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  updateKillFeed(dt: number) {
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].life -= dt;
      if (this.killFeed[i].life <= 0) this.killFeed.splice(i, 1);
    }
  }

  hasFriendlyMinionTankingTower(hero: HeroEntity, tower: TowerEntity): boolean {
    if (tower.hp <= 0 || tower.team === hero.team) return false;
    if (tower.targetId === hero.id) return false;
    const friendlyMinionsInRange = this.minions.filter(
      (m) =>
        m.hp > 0 &&
        m.team === hero.team &&
        dist(m.x, m.y, tower.x, tower.y) <= tower.range - 12
    );
    if (friendlyMinionsInRange.length === 0) return false;
    if (tower.targetId) {
      const tgt = this.findById(tower.targetId);
      if (tgt && tgt.hp > 0 && tgt.team === hero.team && isMinion(tgt)) {
        return true;
      }
      if (tgt && isHero(tgt)) return false;
    }
    return true;
  }

  isPointInEnemyFountainDanger(hero: HeroEntity, x: number, y: number): boolean {
    const enemyFountain = hero.team === 'blue' ? RED_FOUNTAIN : BLUE_FOUNTAIN;
    return dist(x, y, enemyFountain.x, enemyFountain.y) <= enemyFountain.radius + 115;
  }

  isPointInUntankedEnemyTower(hero: HeroEntity, x: number, y: number): boolean {
    for (const t of this.towers) {
      if (t.hp <= 0 || t.team === hero.team) continue;
      if (
        dist(x, y, t.x, t.y) <= t.range + 42 &&
        !this.hasFriendlyMinionTankingTower(hero, t)
      ) {
        return true;
      }
    }
    return false;
  }

  isPointUnsafeForAi(hero: HeroEntity, x: number, y: number): boolean {
    return (
      this.isPointInEnemyFountainDanger(hero, x, y) ||
      this.isPointInUntankedEnemyTower(hero, x, y)
    );
  }

  getSafeStagingOutsidePoint(fromX: number, fromY: number, safeDist: number): Point {
    const vx = RED_TOWER_POS.x - fromX;
    const vy = RED_TOWER_POS.y - fromY;
    const len = Math.hypot(vx, vy) || 1;
    return this.clampWalkable(fromX + (vx / len) * safeDist, fromY + (vy / len) * safeDist);
  }

  runAI() {
    const ai = this.getEnemy();
    if (!ai || ai.hp <= 0 || ai.respawnTimer > 0 || ai.stunTimer > 0) return;

    const p = this.getPlayer();
    const difficulty = this.difficulty;
    const aggroRange = difficulty === 'titan' ? 650 : difficulty === 'champion' ? 480 : 350;
    const skillChance = difficulty === 'titan' ? 0.65 : difficulty === 'champion' ? 0.4 : 0.22;

    const dPlayer = p && p.hp > 0 ? dist(ai.x, ai.y, p.x, p.y) : Infinity;
    const st = this.getEffectiveStats(ai);
    const enemyTower = this.towers.find((t) => t.team === 'blue' && t.hp > 0) || null;
    const targetedByEnemyTower = Boolean(enemyTower && enemyTower.targetId === ai.id);

    if (ai.hp < ai.maxHp * 0.24) {
      ai.attackTargetId = null;
      ai.attackMoveTarget = null;
      if (ai.path.length === 0) this.setHeroPath(ai, RED_FOUNTAIN.x - 40, RED_FOUNTAIN.y + 40);
      return;
    }

    // Immediately retreat if inside untanked enemy tower range, enemy fountain, or targeted by tower
    if (targetedByEnemyTower || this.isPointUnsafeForAi(ai, ai.x, ai.y)) {
      ai.attackTargetId = null;
      ai.attackMoveTarget = null;
      const dangerCenter = this.isPointInEnemyFountainDanger(ai, ai.x, ai.y)
        ? BLUE_FOUNTAIN
        : enemyTower || BLUE_TOWER_POS;
      const safeRadius = this.isPointInEnemyFountainDanger(ai, ai.x, ai.y)
        ? BLUE_FOUNTAIN.radius + 160
        : (enemyTower ? enemyTower.range : 318) + 100;
      const retreatPt = this.getSafeStagingOutsidePoint(dangerCenter.x, dangerCenter.y, safeRadius);
      if (ai.path.length === 0 || dist(ai.x, ai.y, retreatPt.x, retreatPt.y) > 40) {
        this.setHeroPath(ai, retreatPt.x, retreatPt.y);
      }
      return;
    }

    const playerSafeToEngage =
      Boolean(p) &&
      p.hp > 0 &&
      !this.isPointInEnemyFountainDanger(ai, p.x, p.y) &&
      !this.isPointInUntankedEnemyTower(ai, p.x, p.y);

    if (
      p &&
      p.hp > 0 &&
      dPlayer < HERO_CONFIGS[ai.heroId].abilities.Q.range + 100 &&
      Math.random() < skillChance
    ) {
      const keys = (['Q', 'W', 'E', 'R'] as AbilityKey[]).filter((k) => {
        const ab = HERO_CONFIGS[ai.heroId].abilities[k];
        if (ai.cooldowns[k] > 0 || ai.mana < ab.manaCost) return false;
        // Prevent AI from dashing (W) or leaping (Heracles R) into an untanked tower or enemy fountain
        const isGapCloser = k === 'W' || (ai.heroId === 'heracles' && k === 'R');
        if (isGapCloser) {
          const dx = p.x - ai.x;
          const dy = p.y - ai.y;
          const len = Math.hypot(dx, dy) || 1;
          const step = Math.min(ab.range, len);
          const landX = ai.x + (dx / len) * step;
          const landY = ai.y + (dy / len) * step;
          if (this.isPointUnsafeForAi(ai, landX, landY) || !playerSafeToEngage) {
            return false;
          }
        }
        return true;
      });
      if (keys.length > 0) {
        const k = keys[Math.floor(Math.random() * keys.length)];
        this.castAbility(ai, k, p.x, p.y);
        return;
      }
    }

    // Poke player only if within safe range from current safe spot, or if player isn't sheltered under untanked tower/fountain
    if (
      p &&
      p.hp > 0 &&
      dPlayer <= st.attackRange + p.radius + 16 &&
      !this.isPointInEnemyFountainDanger(ai, p.x, p.y) &&
      (playerSafeToEngage || !enemyTower || this.hasFriendlyMinionTankingTower(ai, enemyTower))
    ) {
      ai.attackTargetId = p.id;
      ai.path = [];
      return;
    }

    const nearUnit = this.findNearestEnemy(ai, st.attackRange + 80, true, false);
    if (nearUnit) {
      const canHitFromSafeSpot =
        dist(ai.x, ai.y, nearUnit.x, nearUnit.y) <= st.attackRange + (nearUnit.radius || 0) &&
        (!isTower(nearUnit) || this.hasFriendlyMinionTankingTower(ai, nearUnit));
      const targetIsSafe =
        !this.isPointUnsafeForAi(ai, nearUnit.x, nearUnit.y) &&
        (!isTower(nearUnit) || this.hasFriendlyMinionTankingTower(ai, nearUnit));

      if (canHitFromSafeSpot || targetIsSafe) {
        ai.attackTargetId = nearUnit.id;
        return;
      }
    }

    ai.attackTargetId = null;
    if (
      p &&
      playerSafeToEngage &&
      (dPlayer < aggroRange || (p.hp < p.maxHp * 0.5 && dPlayer < 750))
    ) {
      if (ai.path.length === 0 || Math.random() < 0.2) this.setHeroPath(ai, p.x, p.y);
    } else if (enemyTower) {
      if (this.hasFriendlyMinionTankingTower(ai, enemyTower)) {
        if (ai.path.length === 0 || Math.random() < 0.1) {
          this.setHeroPath(ai, enemyTower.x, enemyTower.y);
        }
      } else {
        // Hold safely outside enemy tower range until friendly minions step in and take tower aggro
        const waitPt = this.getSafeStagingOutsidePoint(
          enemyTower.x,
          enemyTower.y,
          enemyTower.range + 95
        );
        if (dist(ai.x, ai.y, waitPt.x, waitPt.y) > 45 && (ai.path.length === 0 || Math.random() < 0.15)) {
          this.setHeroPath(ai, waitPt.x, waitPt.y);
        }
      }
    } else {
      // Enemy tower is down: advance only to safe range outside enemy fountain
      const siegePt = this.getSafeStagingOutsidePoint(
        BLUE_FOUNTAIN.x,
        BLUE_FOUNTAIN.y,
        BLUE_FOUNTAIN.radius + 145
      );
      if (dist(ai.x, ai.y, siegePt.x, siegePt.y) > 45 && (ai.path.length === 0 || Math.random() < 0.12)) {
        this.setHeroPath(ai, siegePt.x, siegePt.y);
      }
    }
  }

  exportMatchState(): SerializedMatchState {
    // Convert Set<string> (`hitIds` on piercing projectiles) into string[] so JSON.stringify preserves it
    const serializedProjectiles: SerializedProjectile[] = this.projectiles.map((p) => {
      const { hitIds, ...rest } = p;
      return {
        ...JSON.parse(JSON.stringify(rest)),
        hitIds: hitIds ? Array.from(hitIds) : undefined,
      };
    });

    return {
      mapId: this.mapId || MAP_DATA.id,
      mapData: cloneMapData(MAP_DATA),
      difficulty: this.difficulty,
      playerHeroId: this.playerHeroId,
      matchTime: this.matchTime,
      winner: this.winner,
      endTitle: this.endTitle,
      endReason: this.endReason,
      waveTimer: this.waveTimer,
      passiveGoldTimer: this.passiveGoldTimer,
      aiDecisionTimer: this.aiDecisionTimer,
      killFeedId: this.killFeedId,
      nextUid: uid,
      camX: this.camX,
      camY: this.camY,
      cameraLocked: this.cameraLocked,
      autoCastThirdSkill: this.autoCastThirdSkill,
      mineProximityTimer: this.mineProximityTimer,
      actionTimerState: { ...this.actionTimerState },
      liveTileWalkability: { ...this.liveTileWalkability },
      fog: this.isFogEnabled() || this.hasFogGrid() ? this.exportFogGrid() : undefined,
      heroes: JSON.parse(JSON.stringify(this.heroes)) as HeroEntity[],
      minions: JSON.parse(JSON.stringify(this.minions)) as MinionEntity[],
      creeps: JSON.parse(JSON.stringify(this.creeps)) as JungleCreepEntity[],
      towers: JSON.parse(JSON.stringify(this.towers)) as TowerEntity[],
      goldMines: JSON.parse(JSON.stringify(this.goldMines)) as GoldMineState[],
      projectiles: serializedProjectiles,
      traps: JSON.parse(JSON.stringify(this.traps)) as Trap[],
      zones: JSON.parse(JSON.stringify(this.zones)) as Zone[],
      killFeed: JSON.parse(JSON.stringify(this.killFeed)) as KillFeedItem[],
    };
  }

  restoreMatchState(snapshot: SerializedMatchState, targetPhase: GamePhase = 'PLAYING') {
    this.liveTileWalkability = snapshot.liveTileWalkability
      ? { ...snapshot.liveTileWalkability }
      : {};
    if (snapshot.mapData) {
      applyMapData(snapshot.mapData);
      this.rebuildMap();
    } else {
      this.rebuildMap();
    }
    this.mapId = snapshot.mapId || MAP_DATA.id;
    this.difficulty = snapshot.difficulty || 'champion';
    this.playerHeroId =
      snapshot.playerHeroId ??
      snapshot.heroes?.find((h) => h.isPlayer)?.heroId ??
      'heracles';
    this.matchTime = typeof snapshot.matchTime === 'number' ? snapshot.matchTime : 0;
    this.winner = snapshot.winner ?? null;
    this.endTitle = snapshot.endTitle || 'VICTORY';
    this.endReason = snapshot.endReason || '';
    this.waveTimer = typeof snapshot.waveTimer === 'number' ? snapshot.waveTimer : 2.0;
    this.passiveGoldTimer =
      typeof snapshot.passiveGoldTimer === 'number' ? snapshot.passiveGoldTimer : 0;
    this.aiDecisionTimer =
      typeof snapshot.aiDecisionTimer === 'number' ? snapshot.aiDecisionTimer : 0;
    this.killFeedId = typeof snapshot.killFeedId === 'number' ? snapshot.killFeedId : 1;
    this.mineProximityTimer =
      typeof snapshot.mineProximityTimer === 'number' ? snapshot.mineProximityTimer : 0.1;
    this.actionTimerState = snapshot.actionTimerState
      ? { ...snapshot.actionTimerState }
      : {};

    this.heroes = JSON.parse(JSON.stringify(snapshot.heroes || [])) as HeroEntity[];
    this.minions = JSON.parse(JSON.stringify(snapshot.minions || [])) as MinionEntity[];
    this.creeps = JSON.parse(JSON.stringify(snapshot.creeps || [])) as JungleCreepEntity[];
    this.towers = JSON.parse(JSON.stringify(snapshot.towers || [])) as TowerEntity[];
    for (const h of this.heroes) {
      if (!h.lane) h.lane = this.resolveNearestLane(h.x, h.y);
      if (typeof h.sightRange !== 'number') {
        h.sightRange = HERO_CONFIGS[h.heroId].sightRange;
      }
    }
    for (const c of this.creeps) {
      if (!c.lane) c.lane = this.resolveNearestLane(c.homeX ?? c.x, c.homeY ?? c.y);
      if (typeof c.sightRange !== 'number') c.sightRange = 300;
    }
    for (const t of this.towers) {
      if (!t.lane) t.lane = this.resolveNearestLane(t.x, t.y);
      if (typeof t.sightRange !== 'number') t.sightRange = 420;
    }
    for (const m of this.minions) {
      const legacyPathId = (m as MinionEntity & { lanePathId?: string }).lanePathId;
      if (!m.lane) {
        m.lane = legacyPathId || this.resolveNearestLane(m.x, m.y);
      }
      if (legacyPathId !== undefined) {
        delete (m as MinionEntity & { lanePathId?: string }).lanePathId;
      }
      if (typeof m.sightRange !== 'number') {
        m.sightRange = m.isSummon ? 260 : 280;
      }
      if (!this.laneFlowFields.has(m.lane) || m.lanePointIndex === undefined || m.laneForward === undefined) {
        this.assignMinionLanePath(m, m.lane);
      }
    }
    this.goldMines = JSON.parse(JSON.stringify(snapshot.goldMines || [])) as GoldMineState[];
    this.traps = JSON.parse(JSON.stringify(snapshot.traps || [])) as Trap[];
    this.zones = JSON.parse(JSON.stringify(snapshot.zones || [])) as Zone[];
    this.killFeed = JSON.parse(JSON.stringify(snapshot.killFeed || [])) as KillFeedItem[];
    this.initFogGrid(snapshot.fog ?? MAP_DATA.fog);

    this.projectiles = (snapshot.projectiles || []).map((p) => {
      const { hitIds, ...rest } = p;
      const cloned = JSON.parse(JSON.stringify(rest)) as Projectile;
      if (Array.isArray(hitIds)) {
        cloned.hitIds = new Set(hitIds);
      }
      return cloned;
    });

    // Advance uid safely past snapshot's counter and any existing generated entity suffixes
    let maxExistingSuffix = 0;
    for (const m of this.minions) {
      const idx = m.id.lastIndexOf('_');
      if (idx !== -1) {
        const parsedNum = Number(m.id.slice(idx + 1));
        if (Number.isFinite(parsedNum)) maxExistingSuffix = Math.max(maxExistingSuffix, parsedNum);
      }
    }
    uid = Math.max(uid, snapshot.nextUid || 1, maxExistingSuffix + 1);

    // Rebuild deterministic navigation/mine lookup and clear transient visual/input buffers
    this.minePresence = this.goldMines.map(() => ({ blue: false, red: false }));
    this.slashes = [];
    this.particles = [];
    this.floatingTexts = [];
    this.attackMovePending = false;
    this.hoveredTargetId = null;
    this.predictedTargetId = null;
    this.moveClickPulse = null;
    this.keyboardMove = null;
    this.touchMove = null;
    this.gamepadMove = null;
    this.gamepadAim = null;

    this.camX = typeof snapshot.camX === 'number' ? snapshot.camX : BLUE_FOUNTAIN.x;
    this.camY = typeof snapshot.camY === 'number' ? snapshot.camY : BLUE_FOUNTAIN.y;
    this.cameraLocked =
      typeof snapshot.cameraLocked === 'boolean' ? snapshot.cameraLocked : true;
    this.autoCastThirdSkill =
      typeof snapshot.autoCastThirdSkill === 'boolean'
        ? snapshot.autoCastThirdSkill
        : this.autoCastThirdSkill;
    this.camLookOffsetX = 0;
    this.camLookOffsetY = 0;
    this.phase = targetPhase;
  }
}

