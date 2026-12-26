import type { MapData } from './constants';

export type Team = 'blue' | 'red';
export type UnitTeam = Team | 'neutral';
export type UnitLane = 'mid' | 'top' | 'bot' | (string & {});
export type HeroId = 'heracles' | 'artemis' | 'hades' | 'dionysus' | (string & {});
export type AbilityKey = 'Q' | 'W' | 'E' | 'R';
export type Difficulty = 'acolyte' | 'champion' | 'titan';
export type RtsFactionId = 'human' | 'undead';
export type ChessMode = 'ai' | 'local';
export type ChessDifficulty = 'novice' | 'club' | 'master';
export type ChessColor = 'w' | 'b';
export type GamePhase =
  | 'START_MENU'
  | 'LOAD_MENU'
  | 'MAP_SELECT'
  | 'MAP_EDITOR'
  | 'HERO_SELECT'
  | 'FACTION_SELECT'
  | 'STAGE_SELECT'
  | 'CHESS_SETUP'
  | 'MAP_SETUP'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER';
export type CreepKind = 'wolf' | 'snake' | 'lion';

export type BindableAction =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'stop'
  | 'attackMove'
  | 'abilityQ'
  | 'abilityW'
  | 'abilityE'
  | 'abilityR'
  | 'recall'
  | 'shop';

export type KeyBindings = Record<BindableAction, string>;

export type GamepadAction =
  | 'attackMove'
  | 'abilityQ'
  | 'abilityW'
  | 'abilityE'
  | 'abilityR'
  | 'stop'
  | 'recall'
  | 'shop'
  | 'secondary'
  | 'pause'
  | 'stickLeft'
  | 'stickRight'
  | 'dpadUp'
  | 'dpadDown'
  | 'dpadLeft'
  | 'dpadRight'
  | 'home';

export type GamepadBindings = Record<GamepadAction, number>;

export interface Point {
  x: number;
  y: number;
}

export interface AbilityConfig {
  key: AbilityKey;
  name: string;
  cooldown: number;
  manaCost: number;
  range: number;
  description: string;
  icon: string;
}

export interface HeroConfig {
  id: HeroId;
  name: string;
  role: string;
  rangeType: 'Melee' | 'Ranged' | 'Mid-Ranged';
  attackRange: number;
  baseHp: number;
  baseMana: number;
  manaPerLevel: number;
  baseAd: number;
  adPerLevel: number;
  attackSpeed: number;
  moveSpeed: number;
  turnRate: number;
  armor: number;
  sightRange: number;
  passiveName: string;
  passiveDescription: string;
  portrait: string;
  startingLevel?: number;
  maxItems?: number;
  respawnTimeScale?: number;
  abilities: Record<AbilityKey, AbilityConfig>;
}

export interface ShopItem {
  id: string;
  name: string;
  cost: number;
  icon: string;
  summary: string;
  bonusAd?: number;
  bonusAs?: number;
  bonusSpeed?: number;
  bonusHp?: number;
  bonusHpRegen?: number;
  bonusArmor?: number;
  bonusCdr?: number;
  bonusManaRegen?: number;
}

export interface GoldMineState {
  id: string;
  x: number;
  y: number;
  owner: Team | null;
  capturingTeam: Team | null;
  progress: number;
  cooldownTimer: number;
  contested: boolean;
}

export interface HeroDash {
  tx: number;
  ty: number;
  t: number;
  dur: number;
  type: 'slam' | 'wrath' | 'dash' | 'wraith' | 'charge';
  radius: number;
  passThroughUnits?: boolean;
}

export interface HeroEntity {
  id: string;
  heroId: HeroId;
  team: Team;
  lane: UnitLane;
  isPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facing: 1 | -1;
  headingAngle: number;
  turnRate: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldTimer: number;
  mana: number;
  maxMana: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  totalGold: number;
  kills: number;
  deaths: number;
  cs: number;
  towerDamage: number;
  ad: number;
  attackSpeed: number;
  moveSpeed: number;
  armor: number;
  attackRange: number;
  sightRange: number;
  cdr: number;
  manaRegen: number;
  items: string[];
  path: Point[];
  attackTargetId: string | null;
  attackMoveTarget: Point | null;
  attackInPlace: boolean;
  attackCooldown: number;
  attackAnimTimer: number;
  attackAngle: number;
  walkAnimTimer: number;
  idleAnimTimer: number;
  cooldowns: Record<AbilityKey, number>;
  passiveStacks: number;
  passiveTimer: number;
  autoCounter: number;
  wineCharges: number;
  slowTimer: number;
  slowFactor: number;
  stunTimer: number;
  rootTimer: number;
  buffSpeedTimer: number;
  buffSpeedFactor: number;
  jungleBuffTimer: number;
  jungleBuffAd: number;
  jungleBuffArmor: number;
  recallTimer: number;
  dash: HeroDash | null;
  respawnTimer: number;
  buybacksUsed: number;
  hitFlash: number;
  lastPathGoal: Point | null;
  poisonStacks: number;
  poisonTimer: number;
  poisonTickTimer: number;
  voidStacks: number;
  stopped?: boolean;
  _chainHit?: boolean;
}

export interface MinionEntity {
  id: string;
  type: 'minion';
  kind: 'melee' | 'ranged';
  team: Team;
  lane: UnitLane;
  x: number;
  y: number;
  radius: number;
  facing: 1 | -1;
  headingAngle: number;
  turnRate: number;
  hp: number;
  maxHp: number;
  ad: number;
  armor: number;
  attackSpeed: number;
  attackCooldown: number;
  attackAnimTimer: number;
  attackAngle: number;
  walkAnimTimer: number;
  idleAnimTimer: number;
  attackRange: number;
  sightRange: number;
  moveSpeed: number;
  path: Point[];
  lastPathGoal: Point | null;
  attackTargetId: string | null;
  hitFlash: number;
  poisonStacks: number;
  poisonTimer: number;
  poisonTickTimer: number;
  slowTimer: number;
  slowFactor: number;
  rootTimer: number;
  stunTimer: number;
  isSummon?: boolean;
  lifeTimer?: number;
  summonOwnerId?: string;
  lanePointIndex?: number;
  laneForward?: boolean;
  customUnitId?: string;
  spriteKey?: string;
  drawWidth?: number;
  drawHeight?: number;
  projectileType?: Projectile['type'];
  disableAutoAggro?: boolean;
  hideHpBar?: boolean;
  hidden?: boolean;
  _chainHit?: boolean;
}

export interface JungleCreepEntity {
  id: string;
  type: 'creep';
  kind: CreepKind;
  name: string;
  team: 'neutral';
  lane: UnitLane;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  radius: number;
  facing: 1 | -1;
  headingAngle: number;
  turnRate: number;
  hp: number;
  maxHp: number;
  ad: number;
  armor: number;
  attackSpeed: number;
  attackCooldown: number;
  attackAnimTimer: number;
  attackAngle: number;
  attackRange: number;
  sightRange: number;
  moveSpeed: number;
  aggroTargetId: string | null;
  respawnTimer: number;
  respawnDuration: number;
  goldReward: number;
  xpReward: number;
  hitFlash: number;
  walkAnimTimer: number;
  idleAnimTimer: number;
  poisonStacks: number;
  poisonTimer: number;
  poisonTickTimer: number;
  slowTimer: number;
  slowFactor: number;
  rootTimer: number;
  stunTimer: number;
  _chainHit?: boolean;
}

export interface TowerEntity {
  id: string;
  team: Team;
  lane: UnitLane;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  ad: number;
  armor: number;
  attackSpeed: number;
  range: number;
  sightRange: number;
  attackCooldown: number;
  targetId: string | null;
  aggroHeroId: string | null;
  aggroHeroTimer: number;
  hitFlash: number;
  spriteKey?: string;
  drawWidth?: number;
  drawHeight?: number;
  progress?: number;
}

export interface ScriptHudCommand {
  id: string;
  label: string;
  hotkey?: string;
  icon?: string;
  costGold?: number;
  costLumber?: number;
  costSupply?: number;
  description?: string;
  disabled?: boolean;
  active?: boolean;
  badge?: string;
}

export interface ScriptHudQueueItem {
  id: string;
  label: string;
  icon?: string;
  progress: number;
}

export interface ScriptHudGroup {
  id: string;
  label: string;
  count: number;
  icon?: string;
  active?: boolean;
}

export interface ScriptHudStatBadge {
  label: string;
  value: string;
}

export interface ScriptHudSelectionUnit {
  id: string;
  label: string;
  icon?: string;
  hp?: number;
  maxHp?: number;
  active?: boolean;
}

export interface ScriptHudTheme {
  windowBg?: string;
  windowBorder?: string;
  windowShadow?: string;
  windowRadius?: string;
  dividerColor?: string;
  wellBg?: string;
  wellBorder?: string;
  btnBg?: string;
  btnBorder?: string;
  btnText?: string;
  btnActiveBg?: string;
  btnActiveBorder?: string;
  btnActiveText?: string;
  btnRadius?: string;
  titleColor?: string;
  labelColor?: string;
  valueColor?: string;
  accentColor?: string;
  textColor?: string;
}

export interface ScriptHudMiniGrid {
  id: string;
  cols: number;
  rows: number;
  spriteKey?: string;
  color?: string;
  cells: Array<[number, number]>;
  dimmed?: boolean;
}

export interface ScriptHudButton {
  id: string;
  label: string;
  title?: string;
  hotkey?: string;
  active?: boolean;
  disabled?: boolean;
  holdable?: boolean;
  tone?: 'normal' | 'gold' | 'accent';
  span?: number;
}

export interface ScriptHudCornerBox {
  id: string;
  title: string;
  stats?: ScriptHudStatBadge[];
  previews?: ScriptHudMiniGrid[];
  buttons?: ScriptHudButton[];
  emptyText?: string;
  headerActions?: boolean;
}

export interface ScriptHudControlBox {
  title?: string;
  cols: number;
  rows: ScriptHudButton[][];
}

export interface ScriptHudState {
  modeTitle?: string;
  resources?: {
    gold?: number;
    lumber?: number;
    supplyUsed?: number;
    supplyMax?: number;
    tierLabel?: string;
  };
  idleWorkers?: number;
  selection?: {
    title: string;
    subtitle?: string;
    icon?: string;
    hp?: number;
    maxHp?: number;
    count?: number;
    stats?: ScriptHudStatBadge[];
    queue?: ScriptHudQueueItem[];
    units?: ScriptHudSelectionUnit[];
  };
  controlGroups?: ScriptHudGroup[];
  commands?: ScriptHudCommand[];
  summaryStats?: ScriptHudStatBadge[];
  resourceLabels?: {
    gold?: string;
    second?: string;
    secondIcon?: string;
    third?: string;
    thirdIcon?: string;
  };
  topActions?: Array<{
    id: string;
    label: string;
    hotkey?: string;
    icon?: string;
    badge?: string;
    active?: boolean;
    disabled?: boolean;
    title?: string;
  }>;
  gameOverActions?: Array<{
    id: string;
    label: string;
    gold?: boolean;
  }>;
  starsEarned?: number;
  minimalHud?: boolean;
  statusText?: string;
  statusTone?: 'normal' | 'warning' | 'active';
  hideMinimap?: boolean;
  hideBottomHud?: boolean;
  hudTheme?: ScriptHudTheme;
  cornerBoxes?: {
    topLeft?: ScriptHudCornerBox[];
    topRight?: ScriptHudCornerBox[];
  };
  bottomControls?: {
    left?: ScriptHudControlBox;
    right?: ScriptHudControlBox;
  };
  modalPicker?: {
    title: string;
    subtitle?: string;
    actionId: string;
    items: Array<{ id: string; label: string; icon?: string }>;
  };
}

export type CombatEntity = HeroEntity | MinionEntity | JungleCreepEntity | TowerEntity;

export interface Projectile {
  type: 'arrow' | 'moonshot' | 'orbBlue' | 'orbRed' | 'orbPurple' | 'soulbolt' | 'grape' | 'grape_auto';
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  tx?: number;
  ty?: number;
  tgtId?: string;
  srcId?: string;
  dmg: number;
  speed: number;
  team: Team;
  radius: number;
  life: number;
  pierce?: boolean;
  hitIds?: Set<string>;
}

export interface Trap {
  x: number;
  y: number;
  team: Team;
  srcId: string;
  radius: number;
  life: number;
  armTime: number;
  dmg?: number;
  rootDuration?: number;
  triggerText?: string;
  triggerColor?: string;
}

export interface Zone {
  type: 'volley' | 'underworld' | 'miasma' | 'poisontrail' | 'bacchanalia' | 'chain';
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  len?: number;
  radius: number;
  team: Team;
  srcId: string;
  dmg: number;
  delay?: number;
  life: number;
  tickTimer: number;
  pull?: boolean;
  poison?: boolean;
  slow?: number;
  slowDuration?: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  spriteKey?: string;
  gravityY?: number;
  driftX?: number;
  alphaStart?: number;
  alphaEnd?: number;
  tint?: string;
  additive?: boolean;
  emitterKey?: string;
  phase?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface KillFeedItem {
  id: number;
  text: string;
  life: number;
}

export interface Obstacle {
  kind:
    | 'roBoulder'
    | 'roTree'
    | 'roCypress'
    | 'roPine'
    | 'roRuin'
    | 'roBrokenPillar'
    | 'roStump'
    | 'roBush'
    | 'forgeBuilding'
    | 'goldMine'
    | 'buildingWatchtower';
  x: number;
  y: number;
  radius: number;
  team?: Team;
  shopInteractRange?: number;
}

export interface FloorDebris {
  kind: 'debrisLeaves' | 'debrisStones' | 'debrisFlowers';
  x: number;
  y: number;
  size: number;
}

export interface KeyboardMoveState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface EffectiveStats {
  ad: number;
  attackSpeed: number;
  moveSpeed: number;
  armor: number;
  attackRange: number;
  cdr: number;
  manaRegen: number;
  hpRegen: number;
  sightRange: number;
}

export interface HeroStatusBadge {
  id: string;
  label: string;
  detail: string;
  icon: string;
  kind: 'buff' | 'debuff';
  badgeText?: string;
}

export interface SerializedProjectile extends Omit<Projectile, 'hitIds'> {
  hitIds?: string[];
}

export interface SerializedMatchState {
  mapId: string;
  mapData?: MapData;
  difficulty: Difficulty;
  playerHeroId?: HeroId;
  matchTime: number;
  winner: Team | null;
  endTitle: string;
  endReason: string;
  waveTimer: number;
  passiveGoldTimer: number;
  aiDecisionTimer: number;
  killFeedId: number;
  nextUid: number;
  camX: number;
  camY: number;
  cameraLocked: boolean;
  autoCastThirdSkill: boolean;
  mineProximityTimer: number;
  actionTimerState?: Record<string, number>;
  actionRegionOccupancy?: Record<string, string[]>;
  liveTileWalkability?: Record<string, 'walkable' | 'blocked'>;
  particleEmitterStates?: Record<string, boolean>;
  scriptState?: Record<string, unknown>;
  fog?: string[];
  heroes: HeroEntity[];
  minions: MinionEntity[];
  creeps: JungleCreepEntity[];
  towers: TowerEntity[];
  goldMines: GoldMineState[];
  projectiles: SerializedProjectile[];
  traps: Trap[];
  zones: Zone[];
  killFeed: KillFeedItem[];
}

export interface SavedMatchMeta {
  mapId: string;
  difficulty: Difficulty;
  playerHeroId: HeroId;
  enemyHeroId: HeroId;
  matchTime: number;
  playerLevel: number;
  kills: number;
  deaths: number;
  cs: number;
  gold: number;
  blueTowerHp: number;
  redTowerHp: number;
}

export interface SavedMatchRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 1;
  meta: SavedMatchMeta;
  state: SerializedMatchState;
}

export interface SaveBundleV1 {
  schemaVersion: 1;
  exportedAt: string;
  saves: SavedMatchRecord[];
}


