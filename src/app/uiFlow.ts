import { cloneParticleEmitter, type ParticleEmitterConfig } from './particles';
import rawUiJsonText from '../ui.json?raw';

export type UiScreenCategory = 'menu' | 'gameplay' | 'modal' | 'panel' | 'editor';

export type UiScreenScope = 'map' | 'game';

export type UiScreenParamValue = string | number | boolean;

export type UiDomTag =
  | 'div'
  | 'section'
  | 'header'
  | 'h1'
  | 'h2'
  | 'p'
  | 'span'
  | 'button'
  | 'img'
  | 'input'
  | 'a';

export interface UiDomElementDef {
  id: string;
  tag: UiDomTag;
  label?: string;
  text?: string;
  className: string;
  onClickSignal?: string;
  spriteKey?: string;
  href?: string;
  visible?: boolean;
  particleEmitter?: ParticleEmitterConfig;
  children?: UiDomElementDef[];
}

export type CustomMapOptionType = 'boolean' | 'number' | 'select';

export interface CustomMapOptionDef {
  id: string;
  label: string;
  type: CustomMapOptionType;
  defaultValue: UiScreenParamValue;
  min?: number;
  max?: number;
  step?: number;
  choices?: string[];
  description?: string;
}

export interface UiScreenNodeDef {
  id: string;
  label: string;
  category: UiScreenCategory;
  scope?: UiScreenScope;
  componentName: string;
  phase?: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  signals: string[];
  methods: string[];
  params: Record<string, UiScreenParamValue>;
  elements?: UiDomElementDef[];
  customOptions?: CustomMapOptionDef[];
  particleEmitter?: ParticleEmitterConfig;
}

export type UiScreenTransitionType =
  | 'none'
  | 'fade'
  | 'dip'
  | 'bar_wipe'
  | 'diagonal_slide'
  | 'shutter'
  | 'iris_mask'
  | 'noise_dissolve'
  | 'pixelation';

export type UiTransitionEasing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out';
export type UiTransitionDirection = 'left' | 'right' | 'up' | 'down';
export type UiDiagonalSlideMode = 'wipe' | 'slide' | 'push';
export type UiShutterOrientation = 'horizontal' | 'vertical';
export type UiShutterStyle = 'blinds' | 'curtain';
export type UiIrisShape = 'circle' | 'diamond' | 'box';

export interface UiScreenTransitionConfig {
  type: UiScreenTransitionType;
  durationMs: number;
  easing: UiTransitionEasing;
  /** Color used by 'dip' (e.g. fade to black), optional two-phase wipes, or dissolve edge tint. */
  color?: string;
  /** Fraction [0..0.5] of duration held at full color in a 'dip' transition. */
  holdRatio?: number;
  /** Bar wipe travel direction. */
  direction?: UiTransitionDirection;
  /** Number of bars for 'bar_wipe' (2..24). */
  barCount?: number;
  /** Stagger ratio [0..0.85] across bars in 'bar_wipe'. */
  stagger?: number;
  /** Diagonal angle in degrees [0..360) for 'diagonal_slide'. */
  angleDeg?: number;
  /** Motion style for 'diagonal_slide'. */
  slideMode?: UiDiagonalSlideMode;
  /** Axis orientation for 'shutter'. */
  orientation?: UiShutterOrientation;
  /** Number of slats for 'shutter' blinds (2..24). */
  slatCount?: number;
  /** Visual pattern for 'shutter'. */
  shutterStyle?: UiShutterStyle;
  /** Cutout shape for 'iris_mask'. */
  irisShape?: UiIrisShape;
  /** Normalized iris center X [0..1]. */
  centerX?: number;
  /** Normalized iris center Y [0..1]. */
  centerY?: number;
  /** Softness feather [0..0.35] for wipe/iris edges. */
  feather?: number;
  /** Whether iris_mask / bar_wipe / shutter runs a 2-phase close-then-open dip. */
  twoPhase?: boolean;
  /** Pattern scale (px) for 'noise_dissolve' (4..64). */
  noiseScale?: number;
  /** Alpha threshold softness [0.02..0.45] for 'noise_dissolve'. */
  softness?: number;
  /** Deterministic seed integer for 'noise_dissolve'. */
  seed?: number;
  /** Maximum mosaic block size (px) at midpoint of 'pixelation' (8..96). */
  maxPixelSize?: number;
}

export const UI_TRANSITION_TYPES: Array<{ id: UiScreenTransitionType; label: string }> = [
  { id: 'none', label: 'None (Instant)' },
  { id: 'fade', label: 'Cross-Fade' },
  { id: 'dip', label: 'Fade / Dip to Color' },
  { id: 'bar_wipe', label: 'Bar Wipe' },
  { id: 'diagonal_slide', label: 'Diagonal Slide' },
  { id: 'shutter', label: 'Shutters' },
  { id: 'iris_mask', label: 'Iris Mask' },
  { id: 'noise_dissolve', label: 'Noise Alpha Dissolve' },
  { id: 'pixelation', label: 'Pixelation' },
];

export const UI_TRANSITION_EASINGS: Array<{ id: UiTransitionEasing; label: string }> = [
  { id: 'linear', label: 'Linear' },
  { id: 'ease_in', label: 'Ease In' },
  { id: 'ease_out', label: 'Ease Out' },
  { id: 'ease_in_out', label: 'Ease In-Out' },
];

export function createFadeToBlackTransition(durationMs = 650): UiScreenTransitionConfig {
  return {
    type: 'dip',
    durationMs,
    easing: 'ease_in_out',
    color: '#000000',
    holdRatio: 0.15,
  };
}

export function createDefaultTransitionConfig(
  type: UiScreenTransitionType
): UiScreenTransitionConfig {
  switch (type) {
    case 'none':
      return { type: 'none', durationMs: 0, easing: 'linear' };
    case 'fade':
      return { type: 'fade', durationMs: 400, easing: 'ease_in_out' };
    case 'dip':
      return createFadeToBlackTransition(650);
    case 'bar_wipe':
      return {
        type: 'bar_wipe',
        durationMs: 600,
        easing: 'ease_in_out',
        direction: 'right',
        barCount: 8,
        stagger: 0.45,
        feather: 0.04,
        twoPhase: false,
        color: '#000000',
      };
    case 'diagonal_slide':
      return {
        type: 'diagonal_slide',
        durationMs: 550,
        easing: 'ease_out',
        angleDeg: 35,
        slideMode: 'slide',
        feather: 0.03,
      };
    case 'shutter':
      return {
        type: 'shutter',
        durationMs: 600,
        easing: 'ease_in_out',
        orientation: 'horizontal',
        slatCount: 10,
        shutterStyle: 'blinds',
        twoPhase: true,
        color: '#0d0914',
      };
    case 'iris_mask':
      return {
        type: 'iris_mask',
        durationMs: 700,
        easing: 'ease_in_out',
        irisShape: 'circle',
        centerX: 0.5,
        centerY: 0.5,
        feather: 0.06,
        twoPhase: true,
        color: '#000000',
      };
    case 'noise_dissolve':
      return {
        type: 'noise_dissolve',
        durationMs: 650,
        easing: 'ease_in_out',
        noiseScale: 16,
        softness: 0.18,
        seed: 1337,
        color: '#f5c56b',
      };
    case 'pixelation':
      return {
        type: 'pixelation',
        durationMs: 650,
        easing: 'ease_in_out',
        maxPixelSize: 48,
      };
  }
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeHexColor(raw: unknown, fallback = '#000000'): string {
  if (typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return fallback;
}

export function normalizeUiScreenTransition(raw: unknown): UiScreenTransitionConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Partial<UiScreenTransitionConfig>;
  const validTypes = new Set<UiScreenTransitionType>([
    'none',
    'fade',
    'dip',
    'bar_wipe',
    'diagonal_slide',
    'shutter',
    'iris_mask',
    'noise_dissolve',
    'pixelation',
  ]);
  const type: UiScreenTransitionType =
    obj.type && validTypes.has(obj.type) ? obj.type : 'none';
  const validEasings = new Set<UiTransitionEasing>([
    'linear',
    'ease_in',
    'ease_out',
    'ease_in_out',
  ]);
  const easing: UiTransitionEasing =
    obj.easing && validEasings.has(obj.easing) ? obj.easing : 'ease_in_out';

  const base = createDefaultTransitionConfig(type);
  const durationMs =
    type === 'none'
      ? Math.round(clampNum(obj.durationMs, 0, 5000, 0))
      : Math.round(clampNum(obj.durationMs, 80, 5000, base.durationMs));

  const out: UiScreenTransitionConfig = {
    type,
    durationMs,
    easing,
  };

  if (type === 'dip') {
    out.color = sanitizeHexColor(obj.color, base.color);
    out.holdRatio = clampNum(obj.holdRatio, 0, 0.5, base.holdRatio ?? 0.15);
  } else if (type === 'bar_wipe') {
    out.direction =
      obj.direction === 'left' ||
      obj.direction === 'right' ||
      obj.direction === 'up' ||
      obj.direction === 'down'
        ? obj.direction
        : base.direction;
    out.barCount = Math.round(clampNum(obj.barCount, 2, 24, base.barCount ?? 8));
    out.stagger = clampNum(obj.stagger, 0, 0.85, base.stagger ?? 0.45);
    out.feather = clampNum(obj.feather, 0, 0.25, base.feather ?? 0.04);
    out.twoPhase = typeof obj.twoPhase === 'boolean' ? obj.twoPhase : Boolean(base.twoPhase);
    out.color = sanitizeHexColor(obj.color, base.color);
  } else if (type === 'diagonal_slide') {
    out.angleDeg = Math.round(clampNum(obj.angleDeg, 0, 359, base.angleDeg ?? 35));
    out.slideMode =
      obj.slideMode === 'wipe' || obj.slideMode === 'slide' || obj.slideMode === 'push'
        ? obj.slideMode
        : base.slideMode;
    out.feather = clampNum(obj.feather, 0, 0.25, base.feather ?? 0.03);
  } else if (type === 'shutter') {
    out.orientation =
      obj.orientation === 'horizontal' || obj.orientation === 'vertical'
        ? obj.orientation
        : base.orientation;
    out.slatCount = Math.round(clampNum(obj.slatCount, 2, 24, base.slatCount ?? 10));
    out.shutterStyle =
      obj.shutterStyle === 'blinds' || obj.shutterStyle === 'curtain'
        ? obj.shutterStyle
        : base.shutterStyle;
    out.twoPhase = typeof obj.twoPhase === 'boolean' ? obj.twoPhase : Boolean(base.twoPhase);
    out.color = sanitizeHexColor(obj.color, base.color);
  } else if (type === 'iris_mask') {
    out.irisShape =
      obj.irisShape === 'circle' || obj.irisShape === 'diamond' || obj.irisShape === 'box'
        ? obj.irisShape
        : base.irisShape;
    out.centerX = clampNum(obj.centerX, 0, 1, base.centerX ?? 0.5);
    out.centerY = clampNum(obj.centerY, 0, 1, base.centerY ?? 0.5);
    out.feather = clampNum(obj.feather, 0, 0.35, base.feather ?? 0.06);
    out.twoPhase = typeof obj.twoPhase === 'boolean' ? obj.twoPhase : Boolean(base.twoPhase);
    out.color = sanitizeHexColor(obj.color, base.color);
  } else if (type === 'noise_dissolve') {
    out.noiseScale = Math.round(clampNum(obj.noiseScale, 4, 64, base.noiseScale ?? 16));
    out.softness = clampNum(obj.softness, 0.02, 0.45, base.softness ?? 0.18);
    out.seed = Math.round(clampNum(obj.seed, 1, 999999, base.seed ?? 1337));
    if (obj.color !== undefined) {
      out.color = obj.color === '' ? '' : sanitizeHexColor(obj.color, '');
    } else if (base.color) {
      out.color = base.color;
    }
  } else if (type === 'pixelation') {
    out.maxPixelSize = Math.round(clampNum(obj.maxPixelSize, 8, 96, base.maxPixelSize ?? 48));
  }

  return out;
}

export function cloneUiScreenTransition(
  transition?: UiScreenTransitionConfig
): UiScreenTransitionConfig | undefined {
  if (!transition) return undefined;
  return normalizeUiScreenTransition(transition) ?? { ...transition };
}

export function describeUiScreenTransition(transition?: UiScreenTransitionConfig): string {
  if (!transition || transition.type === 'none') return 'Instant';
  const entry = UI_TRANSITION_TYPES.find((t) => t.id === transition.type);
  const label =
    transition.type === 'dip' && transition.color?.toLowerCase() === '#000000'
      ? 'Fade to Black'
      : entry?.label ?? transition.type;
  return `${label} (${transition.durationMs}ms)`;
}

export interface UiSignalConnection {
  id: string;
  sourceId: string;
  signal: string;
  targetId: string;
  method: string;
  enabled: boolean;
  condition?: string;
  payloadJson?: string;
  deferred?: boolean;
  oneShot?: boolean;
  transition?: UiScreenTransitionConfig;
}

export interface UiFlowGraph {
  screens: UiScreenNodeDef[];
  connections: UiSignalConnection[];
}

export interface UiFlowDocument extends UiFlowGraph {
  version?: number;
  worldWidth?: number;
  worldHeight?: number;
}

export interface UiSignalEmissionRecord {
  id: string;
  timestamp: number;
  sourceId: string;
  signal: string;
  matchedConnections: number;
  payload?: unknown;
}

export const UI_FLOW_WORLD_W = 1480;
export const UI_FLOW_WORLD_H = 980;
export const UI_FLOW_STORAGE_KEY = '2dmoba_ui_json_v1';

export const MAP_UI_SCREEN_IDS = new Set<string>([
  'choose_hero',
  'choose_faction',
  'choose_stage',
  'choose_chess_mode',
  'choose_map_mode',
  'in_game',
  'shop_drawer',
  'buyback_banner',
  'pause_modal',
  'game_over_modal',
]);

export const MAP_EDITOR_UI_SCREEN_ID = 'map_editor';

export const LOCKED_MAP_UI_ELEMENT_IDS: Record<string, ReadonlySet<string>> = {
  pause_modal: new Set(['el_pause_btn_resume', 'el_pause_btn_menu']),
  options_modal: new Set([
    'el_options_btn_theme',
    'el_options_btn_reset',
    'el_options_btn_done',
  ]),
};

const LOCKED_PAUSE_BUTTON_SIGNALS = new Set(['resume_pressed', 'main_menu_pressed']);

export function isUiDomElementLocked(
  screenId: string,
  elementId: string,
  editGame: boolean
): boolean {
  if (editGame) return false;
  return Boolean(LOCKED_MAP_UI_ELEMENT_IDS[screenId]?.has(elementId));
}

export function getUiScreenScope(
  screen: Pick<UiScreenNodeDef, 'id' | 'scope'>
): UiScreenScope {
  if (screen.id === 'options_modal') {
    return 'game';
  }
  if (screen.scope === 'map' || screen.scope === 'game') {
    return screen.scope;
  }
  return MAP_UI_SCREEN_IDS.has(screen.id) ? 'map' : 'game';
}

export function isChooseGameLoadConnection(
  conn: Pick<UiSignalConnection, 'id' | 'sourceId' | 'signal'>
): boolean {
  return (
    conn.sourceId === 'choose_map' &&
    (conn.signal === 'map_load' ||
      conn.signal === 'continue_pressed' ||
      conn.id === 'conn-choosemap-hero')
  );
}

export function isGameOwnedUiConnection(
  conn: Pick<UiSignalConnection, 'sourceId' | 'targetId'>,
  scopeById: Map<string, UiScreenScope>
): boolean {
  const srcScope =
    scopeById.get(conn.sourceId) ?? (MAP_UI_SCREEN_IDS.has(conn.sourceId) ? 'map' : 'game');
  const tgtScope =
    scopeById.get(conn.targetId) ?? (MAP_UI_SCREEN_IDS.has(conn.targetId) ? 'map' : 'game');
  return srcScope === 'map' && tgtScope === 'map';
}

export function isGameBoundaryUiConnection(
  conn: Pick<UiSignalConnection, 'id' | 'sourceId' | 'signal' | 'targetId'>,
  scopeById: Map<string, UiScreenScope>
): boolean {
  if (
    conn.sourceId === MAP_EDITOR_UI_SCREEN_ID ||
    conn.targetId === MAP_EDITOR_UI_SCREEN_ID
  ) {
    return false;
  }
  const srcScope =
    scopeById.get(conn.sourceId) ?? (MAP_UI_SCREEN_IDS.has(conn.sourceId) ? 'map' : 'game');
  const tgtScope =
    scopeById.get(conn.targetId) ?? (MAP_UI_SCREEN_IDS.has(conn.targetId) ? 'map' : 'game');
  if (isChooseGameLoadConnection(conn) && tgtScope === 'map') {
    return true;
  }
  if (
    srcScope === 'map' &&
    tgtScope === 'game' &&
    (conn.sourceId === 'pause_modal' ||
      conn.sourceId === 'game_over_modal' ||
      conn.targetId === 'start_menu' ||
      conn.targetId === 'options_modal' ||
      (conn.targetId === 'choose_map' && conn.signal === 'back_pressed'))
  ) {
    return true;
  }
  return false;
}

export function isGameFlowVisibleConnection(
  conn: Pick<UiSignalConnection, 'id' | 'sourceId' | 'signal' | 'targetId'>,
  scopeById: Map<string, UiScreenScope>
): boolean {
  return (
    isGameOwnedUiConnection(conn, scopeById) ||
    isGameBoundaryUiConnection(conn, scopeById)
  );
}

export function isUiConnectionOriginLocked(
  conn: Pick<UiSignalConnection, 'id' | 'sourceId' | 'signal' | 'targetId'>,
  editGame: boolean
): boolean {
  if (editGame) return false;
  if (isChooseGameLoadConnection(conn)) return true;
  if (conn.sourceId === 'pause_modal' && LOCKED_PAUSE_BUTTON_SIGNALS.has(conn.signal)) {
    return true;
  }
  return false;
}

export function isUiConnectionDestinationLocked(
  conn: Pick<UiSignalConnection, 'id' | 'sourceId' | 'signal' | 'targetId'>,
  editGame: boolean,
  scopeById?: Map<string, UiScreenScope>
): boolean {
  if (editGame) return false;
  if (conn.sourceId === 'pause_modal' && LOCKED_PAUSE_BUTTON_SIGNALS.has(conn.signal)) {
    return true;
  }
  if (conn.sourceId === 'game_over_modal' && conn.signal === 'main_menu_pressed') {
    return true;
  }
  const tgtScope =
    scopeById?.get(conn.targetId) ?? (MAP_UI_SCREEN_IDS.has(conn.targetId) ? 'map' : 'game');
  return tgtScope === 'game';
}

export function isUiBoundaryConnectionLockedFromDelete(
  conn: Pick<UiSignalConnection, 'id' | 'sourceId' | 'signal' | 'targetId'>,
  editGame: boolean,
  scopeById?: Map<string, UiScreenScope>
): boolean {
  if (editGame) return false;
  if (isChooseGameLoadConnection(conn)) return true;
  if (conn.sourceId === 'pause_modal' && LOCKED_PAUSE_BUTTON_SIGNALS.has(conn.signal)) {
    return true;
  }
  if (conn.sourceId === 'game_over_modal' && conn.signal === 'main_menu_pressed') {
    return true;
  }
  const tgtScope =
    scopeById?.get(conn.targetId) ?? (MAP_UI_SCREEN_IDS.has(conn.targetId) ? 'map' : 'game');
  return tgtScope === 'game';
}

export function extractGameUiFlow(graph: UiFlowGraph): UiFlowGraph {
  const cloned = cloneUiFlowGraph(graph);
  const scopeById = new Map<string, UiScreenScope>();
  for (const s of cloned.screens) {
    scopeById.set(s.id, getUiScreenScope(s));
  }
  const screens = cloned.screens
    .filter((s) => scopeById.get(s.id) === 'map')
    .map((s) => ({ ...s, scope: 'map' as const }));
  const mapIds = new Set(screens.map((s) => s.id));
  const connections = cloned.connections
    .filter((c) => {
      if (!isGameFlowVisibleConnection(c, scopeById)) return false;
      const srcScope =
        scopeById.get(c.sourceId) ?? (MAP_UI_SCREEN_IDS.has(c.sourceId) ? 'map' : 'game');
      const tgtScope =
        scopeById.get(c.targetId) ?? (MAP_UI_SCREEN_IDS.has(c.targetId) ? 'map' : 'game');
      const srcValid = srcScope === 'map' ? mapIds.has(c.sourceId) : isChooseGameLoadConnection(c);
      const tgtValid =
        tgtScope === 'map'
          ? mapIds.has(c.targetId) || c.targetId === 'options_modal'
          : c.targetId === 'start_menu' ||
            c.targetId === 'options_modal' ||
            (c.targetId === 'choose_map' && c.signal === 'back_pressed');
      return srcValid && tgtValid;
    })
    .map((c) => ({
      ...c,
      ...(c.transition ? { transition: cloneUiScreenTransition(c.transition) } : {}),
    }));
  return { screens, connections };
}

export function extractShellUiFlow(graph: UiFlowGraph): UiFlowGraph {
  const cloned = cloneUiFlowGraph(graph);
  const scopeById = new Map<string, UiScreenScope>();
  for (const s of cloned.screens) {
    scopeById.set(s.id, getUiScreenScope(s));
  }
  const screens = cloned.screens
    .filter((s) => scopeById.get(s.id) === 'game')
    .map((s) => ({ ...s, scope: 'game' as const }));
  const connections = cloned.connections.filter(
    (c) => !isGameOwnedUiConnection(c, scopeById)
  );
  return { screens, connections };
}

export function mergeShellAndGameUiFlow(
  gameGraph?: UiFlowGraph | null,
  mapUiFlow?: UiFlowGraph | null
): UiFlowGraph {
  const fallback = cloneUiFlowGraph(DEFAULT_UI_FLOW_DATA);
  const normalizedGame = gameGraph && isValidUiFlowGraph(gameGraph)
    ? cloneUiFlowGraph(gameGraph)
    : cloneUiFlowGraph(fallback);
  const gamePart = extractShellUiFlow(normalizedGame);
  if (gamePart.screens.length === 0) {
    const fallbackGame = extractShellUiFlow(fallback);
    gamePart.screens = fallbackGame.screens;
    if (gamePart.connections.length === 0) {
      gamePart.connections = fallbackGame.connections;
    }
  }

  const hasCustomMapFlow = Boolean(mapUiFlow && isValidUiFlowGraph(mapUiFlow));
  const mapSource = hasCustomMapFlow
    ? cloneUiFlowGraph(mapUiFlow)
    : cloneUiFlowGraph(
        normalizedGame.screens.some((s) => getUiScreenScope(s) === 'map')
          ? normalizedGame
          : fallback
      );
  const mapPart = extractGameUiFlow(mapSource);
  if (mapPart.screens.length === 0) {
    const fallbackMap = extractGameUiFlow(fallback);
    mapPart.screens = fallbackMap.screens;
    if (!hasCustomMapFlow) {
      mapPart.connections = fallbackMap.connections;
    }
  }

  const screenById = new Map<string, UiScreenNodeDef>();
  for (const s of gamePart.screens) {
    screenById.set(s.id, { ...s, scope: 'game' });
  }
  for (const s of mapPart.screens) {
    screenById.set(s.id, { ...s, scope: 'map' });
  }
  if (!screenById.has('options_modal')) {
    const fallbackOpts = fallback.screens.find((s) => s.id === 'options_modal');
    if (fallbackOpts) {
      screenById.set('options_modal', { ...fallbackOpts, scope: 'game' });
    }
  }
  const screens = Array.from(screenById.values());
  const validScreenIds = new Set(screens.map((s) => s.id));

  const hasMapLoadOverride =
    hasCustomMapFlow && mapPart.connections.some((c) => isChooseGameLoadConnection(c));

  const connById = new Map<string, UiSignalConnection>();
  for (const c of gamePart.connections) {
    if (hasMapLoadOverride && c.id === 'conn-choosemap-hero') {
      continue;
    }
    if (validScreenIds.has(c.sourceId) && validScreenIds.has(c.targetId)) {
      connById.set(c.id, c);
    }
  }
  for (const c of mapPart.connections) {
    if (validScreenIds.has(c.sourceId) && validScreenIds.has(c.targetId)) {
      connById.set(c.id, c);
    }
  }
  if (hasCustomMapFlow) {
    const mapScreenIds = new Set(mapPart.screens.map((s) => s.id));
    for (const c of mapSource.connections) {
      if (connById.has(c.id)) continue;
      if (
        mapScreenIds.has(c.sourceId) &&
        validScreenIds.has(c.targetId) &&
        !MAP_UI_SCREEN_IDS.has(c.targetId)
      ) {
        connById.set(c.id, {
          ...c,
          ...(c.transition ? { transition: cloneUiScreenTransition(c.transition) } : {}),
        });
      }
    }
  }
  return {
    screens,
    connections: Array.from(connById.values()),
  };
}

export function filterUiFlowGraphForEditor(
  graph: UiFlowGraph,
  editGame: boolean
): UiFlowGraph {
  const scopeById = new Map<string, UiScreenScope>();
  const annotatedScreens = graph.screens.map((s) => {
    const scope = getUiScreenScope(s);
    scopeById.set(s.id, scope);
    return { ...s, scope };
  });
  if (editGame) {
    return {
      screens: annotatedScreens,
      connections: graph.connections.map((c) => ({
        ...c,
        ...(c.transition ? { transition: cloneUiScreenTransition(c.transition) } : {}),
      })),
    };
  }
  const allScreenIds = new Set(annotatedScreens.map((s) => s.id));
  const visibleScreens = annotatedScreens.filter((s) => s.scope === 'map');
  const visibleIds = new Set(visibleScreens.map((s) => s.id));
  const visibleConnections = graph.connections
    .filter((c) => {
      if (!allScreenIds.has(c.sourceId) || !allScreenIds.has(c.targetId)) return false;
      if (!isGameFlowVisibleConnection(c, scopeById)) return false;
      const srcScope = scopeById.get(c.sourceId);
      const tgtScope = scopeById.get(c.targetId);
      if (srcScope === 'map' && !visibleIds.has(c.sourceId)) return false;
      if (tgtScope === 'map' && !visibleIds.has(c.targetId)) return false;
      return true;
    })
    .map((c) => ({
      ...c,
      ...(c.transition ? { transition: cloneUiScreenTransition(c.transition) } : {}),
    }));
  return {
    screens: visibleScreens,
    connections: visibleConnections,
  };
}

export function cloneDomElements(elements?: UiDomElementDef[]): UiDomElementDef[] | undefined {
  if (!Array.isArray(elements)) return undefined;
  return elements.map((el) => ({
    ...el,
    ...(el.particleEmitter ? { particleEmitter: cloneParticleEmitter(el.particleEmitter) } : {}),
    children: cloneDomElements(el.children),
  }));
}

export function findDomElementById(
  elements: UiDomElementDef[] | undefined,
  elementId: string | null
): UiDomElementDef | null {
  if (!elements || !elementId) return null;
  for (const el of elements) {
    if (el.id === elementId) return el;
    const found = findDomElementById(el.children, elementId);
    if (found) return found;
  }
  return null;
}

export function updateDomElementById(
  elements: UiDomElementDef[],
  elementId: string,
  updater: (el: UiDomElementDef) => UiDomElementDef
): UiDomElementDef[] {
  return elements.map((el) => {
    const nextEl = el.id === elementId ? updater(el) : el;
    if (nextEl.children && nextEl.children.length > 0) {
      return {
        ...nextEl,
        children: updateDomElementById(nextEl.children, elementId, updater),
      };
    }
    return nextEl;
  });
}

export function deleteDomElementById(
  elements: UiDomElementDef[],
  elementId: string
): UiDomElementDef[] {
  const out: UiDomElementDef[] = [];
  for (const el of elements) {
    if (el.id === elementId) continue;
    out.push(
      el.children
        ? {
            ...el,
            children: deleteDomElementById(el.children, elementId),
          }
        : el
    );
  }
  return out;
}

export function insertDomElement(
  elements: UiDomElementDef[],
  parentId: string | null,
  newElement: UiDomElementDef
): UiDomElementDef[] {
  if (!parentId) {
    return [...elements, newElement];
  }
  let inserted = false;
  const attach = (list: UiDomElementDef[]): UiDomElementDef[] =>
    list.map((el) => {
      if (el.id === parentId) {
        inserted = true;
        return {
          ...el,
          children: [...(el.children ?? []), newElement],
        };
      }
      if (el.children && el.children.length > 0) {
        return {
          ...el,
          children: attach(el.children),
        };
      }
      return el;
    });
  const next = attach(elements);
  return inserted ? next : [...next, newElement];
}

export function moveDomElementOrder(
  elements: UiDomElementDef[],
  elementId: string,
  delta: -1 | 1
): UiDomElementDef[] {
  const idx = elements.findIndex((el) => el.id === elementId);
  if (idx >= 0) {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= elements.length) return elements;
    const copy = [...elements];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    return copy;
  }
  return elements.map((el) =>
    el.children && el.children.length > 0
      ? {
          ...el,
          children: moveDomElementOrder(el.children, elementId, delta),
        }
      : el
  );
}

export function flattenDomElements(elements?: UiDomElementDef[]): UiDomElementDef[] {
  if (!elements || elements.length === 0) return [];
  const list: UiDomElementDef[] = [];
  const walk = (arr: UiDomElementDef[]) => {
    for (const el of arr) {
      list.push(el);
      if (el.children && el.children.length > 0) {
        walk(el.children);
      }
    }
  };
  walk(elements);
  return list;
}

function parseRawUiFlowDocument(rawText: string): UiFlowGraph {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (isValidUiFlowGraph(parsed)) {
      return {
        screens: parsed.screens,
        connections: parsed.connections,
      };
    }
  } catch {
    // Fall back to empty graph only if src/ui.json cannot be parsed
  }
  return { screens: [], connections: [] };
}

export const DEFAULT_UI_FLOW_TEXT = rawUiJsonText;
export const DEFAULT_UI_FLOW_DATA: UiFlowGraph = parseRawUiFlowDocument(rawUiJsonText);

export function createDefaultUiFlowGraph(): UiFlowGraph {
  return cloneUiFlowGraph(DEFAULT_UI_FLOW_DATA);
}

function migrateChooseMapElements(
  elements?: UiDomElementDef[]
): UiDomElementDef[] | undefined {
  if (!elements) return undefined;
  return elements.map((el) => ({
    ...el,
    onClickSignal:
      el.onClickSignal === 'continue_pressed' ? 'map_load' : el.onClickSignal,
    children: migrateChooseMapElements(el.children),
  }));
}

export function cloneUiFlowGraph(graph?: UiFlowGraph | null): UiFlowGraph {
  const source = graph ?? DEFAULT_UI_FLOW_DATA;
  return {
    screens: source.screens.map((s) => {
      const baseElements = cloneDomElements(s.elements);
      const signals = s.signals.map((sig) =>
        s.id === 'choose_map' && sig === 'continue_pressed' ? 'map_load' : sig
      );
      const dedupedSignals =
        s.id === 'choose_map' ? Array.from(new Set(signals)) : [...s.signals];
      const customOptions = Array.isArray(s.customOptions)
        ? s.customOptions.map((opt) => ({
            ...opt,
            ...(Array.isArray(opt.choices) ? { choices: [...opt.choices] } : {}),
          }))
        : undefined;
      return {
        ...s,
        scope:
          s.id === 'options_modal'
            ? 'map'
            : (s.scope ?? (MAP_UI_SCREEN_IDS.has(s.id) ? 'map' : 'game')),
        signals: dedupedSignals,
        methods: [...s.methods],
        params: { ...s.params },
        elements:
          s.id === 'choose_map' && baseElements
            ? migrateChooseMapElements(baseElements)
            : baseElements,
        ...(s.particleEmitter ? { particleEmitter: cloneParticleEmitter(s.particleEmitter) } : {}),
        ...(customOptions ? { customOptions } : {}),
      };
    }),
    connections: source.connections.map((c) => ({
      ...c,
      signal:
        c.sourceId === 'choose_map' && c.signal === 'continue_pressed'
          ? 'map_load'
          : c.signal,
      ...(c.transition ? { transition: cloneUiScreenTransition(c.transition) } : {}),
    })),
  };
}

export function isValidUiFlowGraph(raw: unknown): raw is UiFlowGraph {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as Partial<UiFlowGraph>;
  if (!Array.isArray(candidate.screens) || !Array.isArray(candidate.connections)) return false;
  const validScreens = candidate.screens.every(
    (s) =>
      Boolean(s) &&
      typeof s.id === 'string' &&
      typeof s.label === 'string' &&
      typeof s.category === 'string' &&
      typeof s.componentName === 'string' &&
      typeof s.visible === 'boolean' &&
      Number.isFinite(s.x) &&
      Number.isFinite(s.y) &&
      Number.isFinite(s.width) &&
      Number.isFinite(s.height) &&
      Array.isArray(s.signals) &&
      Array.isArray(s.methods) &&
      Boolean(s.params) &&
      typeof s.params === 'object' &&
      (s.elements === undefined || Array.isArray(s.elements))
  );
  const validConnections = candidate.connections.every(
    (c) =>
      Boolean(c) &&
      typeof c.id === 'string' &&
      typeof c.sourceId === 'string' &&
      typeof c.signal === 'string' &&
      typeof c.targetId === 'string' &&
      typeof c.method === 'string' &&
      typeof c.enabled === 'boolean' &&
      (c.transition === undefined || (typeof c.transition === 'object' && c.transition !== null))
  );
  return validScreens && validConnections;
}

export function serializeUiFlowToJsonText(graph: UiFlowGraph): string {
  const doc: UiFlowDocument = {
    version: 1,
    worldWidth: UI_FLOW_WORLD_W,
    worldHeight: UI_FLOW_WORLD_H,
    screens: graph.screens.map((s) => ({
      ...s,
      signals: [...s.signals],
      methods: [...s.methods],
      params: { ...s.params },
      ...(s.elements ? { elements: cloneDomElements(s.elements) } : {}),
    })),
    connections: graph.connections.map((c) => ({
      ...c,
      ...(c.transition ? { transition: cloneUiScreenTransition(c.transition) } : {}),
    })),
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export function getUiScreenNode(
  graph: UiFlowGraph,
  screenId: string
): UiScreenNodeDef | undefined {
  return graph.screens.find((s) => s.id === screenId);
}

const uiFlowListeners = new Set<(graph: UiFlowGraph) => void>();

export function backfillDefaultConnectionTransitions(graph: UiFlowGraph): UiFlowGraph {
  const defaultById = new Map(
    DEFAULT_UI_FLOW_DATA.connections
      .filter((c) => c.transition !== undefined)
      .map((c) => [c.id, c.transition!])
  );
  if (defaultById.size === 0) return graph;
  let changed = false;
  const connections = graph.connections.map((c) => {
    if (c.transition === undefined) {
      const defTrans = defaultById.get(c.id);
      if (defTrans) {
        changed = true;
        return { ...c, transition: cloneUiScreenTransition(defTrans) };
      }
    }
    return c;
  });
  return changed ? { ...graph, connections } : graph;
}

export function getLiveUiFlowGraph(): UiFlowGraph {
  if (typeof window !== 'undefined') {
    const standaloneUi = (
      window as unknown as { __2DMOBA_STANDALONE_UI__?: unknown }
    ).__2DMOBA_STANDALONE_UI__;
    if (isValidUiFlowGraph(standaloneUi)) {
      return backfillDefaultConnectionTransitions(cloneUiFlowGraph(standaloneUi));
    }
    try {
      const stored = window.localStorage.getItem(UI_FLOW_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (isValidUiFlowGraph(parsed)) {
          return backfillDefaultConnectionTransitions(cloneUiFlowGraph(parsed));
        }
      }
    } catch {
      // Ignore storage read or parse errors
    }
  }
  return createDefaultUiFlowGraph();
}

export function saveLiveUiFlowGraph(graph: UiFlowGraph): UiFlowGraph {
  const cloned = cloneUiFlowGraph(graph);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(UI_FLOW_STORAGE_KEY, serializeUiFlowToJsonText(cloned));
    } catch {
      // Ignore storage quota errors
    }
  }
  for (const listener of uiFlowListeners) {
    listener(cloneUiFlowGraph(cloned));
  }
  return cloned;
}

export function resetLiveUiFlowGraph(): UiFlowGraph {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(UI_FLOW_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  const fresh = createDefaultUiFlowGraph();
  for (const listener of uiFlowListeners) {
    listener(cloneUiFlowGraph(fresh));
  }
  return fresh;
}

export function subscribeUiFlowUpdated(listener: (graph: UiFlowGraph) => void): () => void {
  uiFlowListeners.add(listener);
  return () => {
    uiFlowListeners.delete(listener);
  };
}

export function autoLayoutUiFlowGraph(graph: UiFlowGraph): UiFlowGraph {
  const columns: Record<UiScreenCategory, UiScreenNodeDef[]> = {
    menu: [],
    gameplay: [],
    panel: [],
    modal: [],
    editor: [],
  };
  for (const screen of graph.screens) {
    (columns[screen.category] ?? columns.panel).push(screen);
  }
  const colOrder: UiScreenCategory[] = ['menu', 'gameplay', 'editor', 'panel', 'modal'];
  const next = cloneUiFlowGraph(graph);
  const byId = new Map(next.screens.map((s) => [s.id, s]));

  let colX = 48;
  for (const cat of colOrder) {
    const items = columns[cat];
    if (items.length === 0) continue;
    let rowY = 70;
    for (const item of items) {
      const target = byId.get(item.id);
      if (target) {
        target.x = colX;
        target.y = rowY;
      }
      rowY += (item.height || 86) + 44;
    }
    colX += 276;
  }
  return next;
}

export type UiSignalListener = (
  payload: unknown,
  meta: { sourceId: string; signal: string; connectionId?: string }
) => void;

export interface UiSignalBoundSubscription {
  connectionId: string;
  sourceId: string;
  signal: string;
  targetId: string;
  method: string;
  enabled: boolean;
  condition?: string;
  deferred?: boolean;
  oneShot?: boolean;
  transition?: UiScreenTransitionConfig;
  connection: UiSignalConnection;
  listener: UiSignalListener;
}

export type UiConditionEvaluator = (condition: string, payload?: unknown) => boolean;

export type UiSignalTransitionRunner = (
  transition: UiScreenTransitionConfig,
  connection: UiSignalConnection,
  commit: () => void,
  meta: { sourceId: string; signal: string; payload?: unknown }
) => void;

export class UiSignalBus {
  private graphSubs: UiSignalBoundSubscription[] = [];
  private directSubs = new Map<string, Set<UiSignalListener>>();
  private conditionEvaluator: UiConditionEvaluator | null = null;
  private transitionRunner: UiSignalTransitionRunner | null = null;
  private log: UiSignalEmissionRecord[] = [];
  private logListeners = new Set<(records: UiSignalEmissionRecord[]) => void>();
  private seq = 1;

  public setTransitionHandler(handler: UiSignalTransitionRunner | null): void {
    this.transitionRunner = handler;
  }

  public connect(sourceId: string, signal: string, listener: UiSignalListener): () => void {
    const key = `${sourceId}::${signal}`;
    let set = this.directSubs.get(key);
    if (!set) {
      set = new Set();
      this.directSubs.set(key, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.directSubs.delete(key);
      }
    };
  }

  public bindGraph(
    graph: UiFlowGraph,
    handlers: Record<string, Record<string, (payload?: unknown) => void>>,
    evaluateCondition?: UiConditionEvaluator
  ): void {
    this.graphSubs = [];
    this.conditionEvaluator = evaluateCondition ?? null;
    for (const conn of graph.connections) {
      if (!conn.enabled) continue;
      const targetHandlers = handlers[conn.targetId];
      const fn = targetHandlers?.[conn.method];
      if (!fn) continue;
      const normalizedTransition = normalizeUiScreenTransition(conn.transition);
      this.graphSubs.push({
        connectionId: conn.id,
        sourceId: conn.sourceId,
        signal: conn.signal,
        targetId: conn.targetId,
        method: conn.method,
        enabled: conn.enabled,
        condition: conn.condition,
        deferred: conn.deferred,
        oneShot: conn.oneShot,
        transition: normalizedTransition,
        connection: {
          ...conn,
          ...(normalizedTransition ? { transition: normalizedTransition } : {}),
        },
        listener: (payload) => {
          let mergedPayload = payload;
          if (conn.payloadJson && conn.payloadJson.trim()) {
            try {
              const parsed = JSON.parse(conn.payloadJson);
              if (
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed) &&
                payload &&
                typeof payload === 'object' &&
                !Array.isArray(payload)
              ) {
                mergedPayload = { ...(parsed as object), ...(payload as object) };
              } else {
                mergedPayload = parsed;
              }
            } catch {
              // Ignore malformed custom JSON payload; pass original payload
            }
          }
          fn(mergedPayload);
        },
      });
    }
  }

  public emit(sourceId: string, signal: string, payload?: unknown): number {
    let matched = 0;
    const oneShotsToRemove = new Set<string>();

    for (const sub of this.graphSubs) {
      if (!sub.enabled || sub.sourceId !== sourceId || sub.signal !== signal) continue;
      if (sub.condition && sub.condition.trim() && this.conditionEvaluator) {
        if (!this.conditionEvaluator(sub.condition.trim(), payload)) {
          continue;
        }
      }
      matched++;
      const invoke = () => sub.listener(payload, { sourceId, signal, connectionId: sub.connectionId });
      const activeTransition =
        sub.transition && sub.transition.type !== 'none' && sub.transition.durationMs > 0
          ? sub.transition
          : undefined;
      if (activeTransition && this.transitionRunner) {
        const runWithTransition = () =>
          this.transitionRunner!(
            cloneUiScreenTransition(activeTransition)!,
            { ...sub.connection },
            invoke,
            { sourceId, signal, payload }
          );
        if (sub.deferred) {
          queueMicrotask(runWithTransition);
        } else {
          runWithTransition();
        }
      } else if (sub.deferred) {
        queueMicrotask(invoke);
      } else {
        invoke();
      }
      if (sub.oneShot) {
        oneShotsToRemove.add(sub.connectionId);
      }
    }

    if (oneShotsToRemove.size > 0) {
      this.graphSubs = this.graphSubs.filter((s) => !oneShotsToRemove.has(s.connectionId));
    }

    const direct = this.directSubs.get(`${sourceId}::${signal}`);
    if (direct) {
      for (const listener of direct) {
        matched++;
        listener(payload, { sourceId, signal });
      }
    }

    const record: UiSignalEmissionRecord = {
      id: `sig-${this.seq++}`,
      timestamp: Date.now(),
      sourceId,
      signal,
      matchedConnections: matched,
      payload,
    };
    this.log = [record, ...this.log.slice(0, 24)];
    for (const cb of this.logListeners) {
      cb(this.log);
    }
    return matched;
  }

  public getLog(): UiSignalEmissionRecord[] {
    return this.log;
  }

  public clearLog(): void {
    this.log = [];
    for (const cb of this.logListeners) {
      cb(this.log);
    }
  }

  public subscribeLog(listener: (records: UiSignalEmissionRecord[]) => void): () => void {
    this.logListeners.add(listener);
    return () => {
      this.logListeners.delete(listener);
    };
  }
}

export const uiSignalBus = new UiSignalBus();
