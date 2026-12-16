import rawUiJsonText from '../../ui.JSON?raw';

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
  children?: UiDomElementDef[];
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
  'in_game',
  'shop_drawer',
  'buyback_banner',
  'pause_modal',
  'game_over_modal',
]);

export const MAP_EDITOR_UI_SCREEN_ID = 'map_editor';

export function getUiScreenScope(
  screen: Pick<UiScreenNodeDef, 'id' | 'scope'>
): UiScreenScope {
  if (screen.scope === 'map' || screen.scope === 'game') {
    return screen.scope;
  }
  return MAP_UI_SCREEN_IDS.has(screen.id) ? 'map' : 'game';
}

export function isMapOwnedUiConnection(
  conn: Pick<UiSignalConnection, 'sourceId' | 'targetId'>,
  scopeById: Map<string, UiScreenScope>
): boolean {
  const srcScope =
    scopeById.get(conn.sourceId) ?? (MAP_UI_SCREEN_IDS.has(conn.sourceId) ? 'map' : 'game');
  const tgtScope =
    scopeById.get(conn.targetId) ?? (MAP_UI_SCREEN_IDS.has(conn.targetId) ? 'map' : 'game');
  if (srcScope === 'map' && tgtScope === 'map') return true;
  if (srcScope === 'map' && conn.targetId === MAP_EDITOR_UI_SCREEN_ID) return true;
  if (tgtScope === 'map' && conn.sourceId === MAP_EDITOR_UI_SCREEN_ID) return true;
  return false;
}

export function extractMapUiFlow(graph: UiFlowGraph): UiFlowGraph {
  const cloned = cloneUiFlowGraph(graph);
  const scopeById = new Map<string, UiScreenScope>();
  for (const s of cloned.screens) {
    scopeById.set(s.id, getUiScreenScope(s));
  }
  const screens = cloned.screens
    .filter((s) => scopeById.get(s.id) === 'map')
    .map((s) => ({ ...s, scope: 'map' as const }));
  const mapIds = new Set(screens.map((s) => s.id));
  const connections = cloned.connections.filter(
    (c) =>
      isMapOwnedUiConnection(c, scopeById) &&
      (mapIds.has(c.sourceId) || c.sourceId === MAP_EDITOR_UI_SCREEN_ID) &&
      (mapIds.has(c.targetId) || c.targetId === MAP_EDITOR_UI_SCREEN_ID)
  );
  return { screens, connections };
}

export function extractGameUiFlow(graph: UiFlowGraph): UiFlowGraph {
  const cloned = cloneUiFlowGraph(graph);
  const scopeById = new Map<string, UiScreenScope>();
  for (const s of cloned.screens) {
    scopeById.set(s.id, getUiScreenScope(s));
  }
  const screens = cloned.screens
    .filter((s) => scopeById.get(s.id) === 'game')
    .map((s) => ({ ...s, scope: 'game' as const }));
  const connections = cloned.connections.filter(
    (c) => !isMapOwnedUiConnection(c, scopeById)
  );
  return { screens, connections };
}

export function mergeGameAndMapUiFlow(
  gameGraph?: UiFlowGraph | null,
  mapUiFlow?: UiFlowGraph | null
): UiFlowGraph {
  const fallback = cloneUiFlowGraph(DEFAULT_UI_FLOW_DATA);
  const normalizedGame = gameGraph && isValidUiFlowGraph(gameGraph)
    ? cloneUiFlowGraph(gameGraph)
    : cloneUiFlowGraph(fallback);
  const gamePart = extractGameUiFlow(normalizedGame);
  if (gamePart.screens.length === 0) {
    const fallbackGame = extractGameUiFlow(fallback);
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
  const mapPart = extractMapUiFlow(mapSource);
  if (mapPart.screens.length === 0) {
    const fallbackMap = extractMapUiFlow(fallback);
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
  const screens = Array.from(screenById.values());
  const validScreenIds = new Set(screens.map((s) => s.id));

  const connById = new Map<string, UiSignalConnection>();
  for (const c of gamePart.connections) {
    if (validScreenIds.has(c.sourceId) && validScreenIds.has(c.targetId)) {
      connById.set(c.id, c);
    }
  }
  for (const c of mapPart.connections) {
    if (validScreenIds.has(c.sourceId) && validScreenIds.has(c.targetId)) {
      connById.set(c.id, c);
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
      connections: graph.connections.map((c) => ({ ...c })),
    };
  }
  const visibleScreens = annotatedScreens.filter(
    (s) => s.scope === 'map' || s.id === MAP_EDITOR_UI_SCREEN_ID
  );
  const visibleIds = new Set(visibleScreens.map((s) => s.id));
  const visibleConnections = graph.connections
    .filter(
      (c) =>
        visibleIds.has(c.sourceId) &&
        visibleIds.has(c.targetId) &&
        isMapOwnedUiConnection(c, scopeById)
    )
    .map((c) => ({ ...c }));
  return {
    screens: visibleScreens,
    connections: visibleConnections,
  };
}

export function cloneDomElements(elements?: UiDomElementDef[]): UiDomElementDef[] | undefined {
  if (!Array.isArray(elements)) return undefined;
  return elements.map((el) => ({
    ...el,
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
    // Fall back to empty graph only if ui.JSON cannot be parsed
  }
  return { screens: [], connections: [] };
}

export const DEFAULT_UI_FLOW_TEXT = rawUiJsonText;
export const DEFAULT_UI_FLOW_DATA: UiFlowGraph = parseRawUiFlowDocument(rawUiJsonText);

export function createDefaultUiFlowGraph(): UiFlowGraph {
  return cloneUiFlowGraph(DEFAULT_UI_FLOW_DATA);
}

export function cloneUiFlowGraph(graph?: UiFlowGraph | null): UiFlowGraph {
  const source = graph ?? DEFAULT_UI_FLOW_DATA;
  return {
    screens: source.screens.map((s) => ({
      ...s,
      scope: s.scope ?? (MAP_UI_SCREEN_IDS.has(s.id) ? 'map' : 'game'),
      signals: [...s.signals],
      methods: [...s.methods],
      params: { ...s.params },
      elements: cloneDomElements(s.elements),
    })),
    connections: source.connections.map((c) => ({ ...c })),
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
      typeof c.enabled === 'boolean'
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
    connections: graph.connections.map((c) => ({ ...c })),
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

export function getLiveUiFlowGraph(): UiFlowGraph {
  if (typeof window !== 'undefined') {
    const standaloneUi = (
      window as unknown as { __2DMOBA_STANDALONE_UI__?: unknown }
    ).__2DMOBA_STANDALONE_UI__;
    if (isValidUiFlowGraph(standaloneUi)) {
      return cloneUiFlowGraph(standaloneUi);
    }
    try {
      const stored = window.localStorage.getItem(UI_FLOW_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (isValidUiFlowGraph(parsed)) {
          return cloneUiFlowGraph(parsed);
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
  listener: UiSignalListener;
}

export type UiConditionEvaluator = (condition: string, payload?: unknown) => boolean;

export class UiSignalBus {
  private graphSubs: UiSignalBoundSubscription[] = [];
  private directSubs = new Map<string, Set<UiSignalListener>>();
  private conditionEvaluator: UiConditionEvaluator | null = null;
  private log: UiSignalEmissionRecord[] = [];
  private logListeners = new Set<(records: UiSignalEmissionRecord[]) => void>();
  private seq = 1;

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
      if (sub.deferred) {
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
