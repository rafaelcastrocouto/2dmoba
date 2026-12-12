export type UiScreenCategory = 'menu' | 'gameplay' | 'modal' | 'panel' | 'editor';

export type UiScreenParamValue = string | number | boolean;

export interface UiScreenNodeDef {
  id: string;
  label: string;
  category: UiScreenCategory;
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

export function createDefaultUiFlowGraph(): UiFlowGraph {
  const screens: UiScreenNodeDef[] = [
    {
      id: 'start_menu',
      label: 'Main Menu',
      category: 'menu',
      componentName: 'StartMenu.tsx',
      phase: 'START_MENU',
      visible: true,
      x: 40,
      y: 230,
      width: 196,
      height: 86,
      signals: [
        'new_game_pressed',
        'quick_play_pressed',
        'load_game_pressed',
        'map_editor_pressed',
        'options_pressed',
      ],
      methods: ['open_screen', 'return_to_menu'],
      params: {
        gamepadScope: 'screen',
        backdrop: 'assets/background.jpg',
        titleBanner: true,
      },
    },
    {
      id: 'choose_map',
      label: 'Choose Map',
      category: 'menu',
      componentName: 'MapSelectMenu.tsx',
      phase: 'MAP_SELECT',
      visible: true,
      x: 320,
      y: 90,
      width: 196,
      height: 86,
      signals: ['continue_pressed', 'map_selected', 'import_pressed', 'back_pressed'],
      methods: ['open_screen', 'refresh_maps'],
      params: {
        gamepadScope: 'screen',
        allowImportJson: true,
        allowDeleteCustom: true,
      },
    },
    {
      id: 'choose_hero',
      label: 'Choose Hero',
      category: 'menu',
      componentName: 'HeroSelectMenu.tsx',
      phase: 'HERO_SELECT',
      visible: true,
      x: 590,
      y: 90,
      width: 196,
      height: 86,
      signals: ['start_match_pressed', 'hero_selected', 'difficulty_changed', 'back_pressed'],
      methods: ['open_screen', 'set_difficulty'],
      params: {
        gamepadScope: 'screen',
        defaultHero: 'heracles',
        defaultDifficulty: 'champion',
      },
    },
    {
      id: 'load_menu',
      label: 'Load Game',
      category: 'menu',
      componentName: 'LoadMenu.tsx',
      phase: 'LOAD_MENU',
      visible: true,
      x: 320,
      y: 230,
      width: 196,
      height: 86,
      signals: ['load_save_pressed', 'conflict_detected', 'back_pressed'],
      methods: ['open_screen', 'refresh_saves'],
      params: {
        gamepadScope: 'screen',
        maxSavesShown: 20,
      },
    },
    {
      id: 'save_conflict_modal',
      label: 'Import Conflict Modal',
      category: 'modal',
      componentName: 'LoadMenu.tsx (Modal)',
      visible: true,
      x: 320,
      y: 365,
      width: 196,
      height: 82,
      signals: ['conflict_resolved', 'cancel_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: {
        gamepadScope: 'modal',
        closeOnEsc: true,
      },
    },
    {
      id: 'in_game',
      label: 'In-Game HUD',
      category: 'gameplay',
      componentName: 'GameHud.tsx',
      phase: 'PLAYING',
      visible: true,
      x: 870,
      y: 165,
      width: 210,
      height: 92,
      signals: ['pause_pressed', 'shop_toggled', 'options_pressed', 'hero_died', 'match_ended'],
      methods: ['start_match', 'resume_match', 'restore_match', 'restart_match'],
      params: {
        hudSyncIntervalMs: 80,
        minimapInteractive: true,
        autoPauseOnBlur: true,
      },
    },
    {
      id: 'shop_drawer',
      label: 'Item Shop Drawer',
      category: 'panel',
      componentName: 'GameHud.tsx (Shop)',
      visible: true,
      x: 1185,
      y: 45,
      width: 196,
      height: 82,
      signals: ['item_bought', 'item_sold', 'close_pressed'],
      methods: ['toggle_drawer', 'close_drawer'],
      params: {
        gamepadScope: 'shop',
        requireNearShop: true,
        maxItems: 6,
      },
    },
    {
      id: 'buyback_banner',
      label: 'Buyback Panel',
      category: 'panel',
      componentName: 'GameHud.tsx (Buyback)',
      visible: true,
      x: 1185,
      y: 160,
      width: 196,
      height: 82,
      signals: ['buyback_pressed'],
      methods: ['show_on_death', 'hide_panel'],
      params: {
        gamepadScope: 'buyback',
      },
    },
    {
      id: 'pause_modal',
      label: 'Pause Menu Modal',
      category: 'modal',
      componentName: 'GameHud.tsx (Pause)',
      phase: 'PAUSED',
      visible: true,
      x: 1185,
      y: 280,
      width: 196,
      height: 86,
      signals: [
        'resume_pressed',
        'restart_pressed',
        'save_pressed',
        'options_pressed',
        'change_hero_pressed',
        'main_menu_pressed',
        'back_to_editor_pressed',
      ],
      methods: ['open_modal', 'close_modal'],
      params: {
        gamepadScope: 'modal',
        closeOnEsc: true,
        pausesSimulation: true,
      },
    },
    {
      id: 'game_over_modal',
      label: 'Game Over Modal',
      category: 'modal',
      componentName: 'GameHud.tsx (End)',
      phase: 'GAME_OVER',
      visible: true,
      x: 1185,
      y: 410,
      width: 196,
      height: 86,
      signals: [
        'play_again_pressed',
        'change_hero_pressed',
        'main_menu_pressed',
        'back_to_editor_pressed',
      ],
      methods: ['open_modal', 'close_modal'],
      params: {
        gamepadScope: 'modal',
        closeOnEsc: false,
      },
    },
    {
      id: 'options_modal',
      label: 'Options Modal',
      category: 'modal',
      componentName: 'OptionsModal.tsx',
      visible: true,
      x: 40,
      y: 475,
      width: 196,
      height: 86,
      signals: ['prefs_updated', 'bindings_updated', 'close_pressed'],
      methods: ['open_options', 'close_options'],
      params: {
        gamepadScope: 'options',
        closeOnEsc: true,
        defaultTab: 'graphics',
      },
    },
    {
      id: 'gamepad_simulator',
      label: 'Gamepad Simulator',
      category: 'panel',
      componentName: 'GamepadSimulatorOverlay.tsx',
      visible: true,
      x: 40,
      y: 630,
      width: 196,
      height: 82,
      signals: ['simulator_disabled', 'button_pressed'],
      methods: ['toggle_overlay', 'destroy_overlay'],
      params: {
        gamepadScope: 'ignore',
        draggable: true,
      },
    },
    {
      id: 'map_editor',
      label: 'Map Editor',
      category: 'editor',
      componentName: 'MapEditorMenu.tsx',
      phase: 'MAP_EDITOR',
      visible: true,
      x: 590,
      y: 475,
      width: 210,
      height: 92,
      signals: [
        'test_map_pressed',
        'open_map_pressed',
        'save_map_pressed',
        'settings_pressed',
        'import_file_selected',
        'back_pressed',
      ],
      methods: ['open_editor', 'return_to_editor'],
      params: {
        gamepadScope: 'screen',
        defaultMode: 'tiles',
      },
    },
    {
      id: 'editor_open_save_modal',
      label: 'Open / Save Map Modal',
      category: 'modal',
      componentName: 'EditorPanelModal.tsx',
      visible: true,
      x: 895,
      y: 430,
      width: 196,
      height: 82,
      signals: ['map_loaded', 'map_saved', 'close_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: {
        gamepadScope: 'modal',
        closeOnEsc: true,
      },
    },
    {
      id: 'map_settings_modal',
      label: 'Map Settings Modal',
      category: 'modal',
      componentName: 'settingsModal.tsx',
      visible: true,
      x: 895,
      y: 550,
      width: 196,
      height: 82,
      signals: ['settings_applied', 'close_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: {
        gamepadScope: 'modal',
        tabs: 'general,gameplay,economy',
      },
    },
    {
      id: 'map_import_picker_modal',
      label: 'Map Import Picker Modal',
      category: 'modal',
      componentName: 'MapImportPickerModal.tsx',
      visible: true,
      x: 895,
      y: 670,
      width: 196,
      height: 82,
      signals: ['candidate_picked', 'cancel_pressed'],
      methods: ['open_modal', 'close_modal'],
      params: {
        gamepadScope: 'modal',
        closeOnEsc: true,
      },
    },
  ];

  const connections: UiSignalConnection[] = [
    {
      id: 'conn-start-choosemap',
      sourceId: 'start_menu',
      signal: 'new_game_pressed',
      targetId: 'choose_map',
      method: 'open_screen',
      enabled: true,
    },
    {
      id: 'conn-start-quickplay',
      sourceId: 'start_menu',
      signal: 'quick_play_pressed',
      targetId: 'in_game',
      method: 'start_match',
      enabled: true,
    },
    {
      id: 'conn-start-load',
      sourceId: 'start_menu',
      signal: 'load_game_pressed',
      targetId: 'load_menu',
      method: 'open_screen',
      enabled: true,
    },
    {
      id: 'conn-start-editor',
      sourceId: 'start_menu',
      signal: 'map_editor_pressed',
      targetId: 'map_editor',
      method: 'open_editor',
      enabled: true,
    },
    {
      id: 'conn-start-options',
      sourceId: 'start_menu',
      signal: 'options_pressed',
      targetId: 'options_modal',
      method: 'open_options',
      enabled: true,
    },
    {
      id: 'conn-choosemap-hero',
      sourceId: 'choose_map',
      signal: 'continue_pressed',
      targetId: 'choose_hero',
      method: 'open_screen',
      enabled: true,
    },
    {
      id: 'conn-choosemap-back',
      sourceId: 'choose_map',
      signal: 'back_pressed',
      targetId: 'start_menu',
      method: 'return_to_menu',
      enabled: true,
    },
    {
      id: 'conn-choosemap-import',
      sourceId: 'choose_map',
      signal: 'import_pressed',
      targetId: 'map_import_picker_modal',
      method: 'open_modal',
      enabled: true,
    },
    {
      id: 'conn-choosehero-start',
      sourceId: 'choose_hero',
      signal: 'start_match_pressed',
      targetId: 'in_game',
      method: 'start_match',
      enabled: true,
    },
    {
      id: 'conn-choosehero-back',
      sourceId: 'choose_hero',
      signal: 'back_pressed',
      targetId: 'choose_map',
      method: 'open_screen',
      enabled: true,
      condition: '!isEditorTest',
    },
    {
      id: 'conn-choosehero-editor',
      sourceId: 'choose_hero',
      signal: 'back_pressed',
      targetId: 'map_editor',
      method: 'return_to_editor',
      enabled: true,
      condition: 'isEditorTest',
    },
    {
      id: 'conn-load-ingame',
      sourceId: 'load_menu',
      signal: 'load_save_pressed',
      targetId: 'in_game',
      method: 'restore_match',
      enabled: true,
    },
    {
      id: 'conn-load-conflict',
      sourceId: 'load_menu',
      signal: 'conflict_detected',
      targetId: 'save_conflict_modal',
      method: 'open_modal',
      enabled: true,
    },
    {
      id: 'conn-load-back',
      sourceId: 'load_menu',
      signal: 'back_pressed',
      targetId: 'start_menu',
      method: 'return_to_menu',
      enabled: true,
    },
    {
      id: 'conn-ingame-shop',
      sourceId: 'in_game',
      signal: 'shop_toggled',
      targetId: 'shop_drawer',
      method: 'toggle_drawer',
      enabled: true,
    },
    {
      id: 'conn-ingame-buyback',
      sourceId: 'in_game',
      signal: 'hero_died',
      targetId: 'buyback_banner',
      method: 'show_on_death',
      enabled: true,
    },
    {
      id: 'conn-ingame-pause',
      sourceId: 'in_game',
      signal: 'pause_pressed',
      targetId: 'pause_modal',
      method: 'open_modal',
      enabled: true,
    },
    {
      id: 'conn-ingame-options',
      sourceId: 'in_game',
      signal: 'options_pressed',
      targetId: 'options_modal',
      method: 'open_options',
      enabled: true,
    },
    {
      id: 'conn-ingame-gameover',
      sourceId: 'in_game',
      signal: 'match_ended',
      targetId: 'game_over_modal',
      method: 'open_modal',
      enabled: true,
    },
    {
      id: 'conn-pause-resume',
      sourceId: 'pause_modal',
      signal: 'resume_pressed',
      targetId: 'in_game',
      method: 'resume_match',
      enabled: true,
    },
    {
      id: 'conn-pause-restart',
      sourceId: 'pause_modal',
      signal: 'restart_pressed',
      targetId: 'in_game',
      method: 'restart_match',
      enabled: true,
    },
    {
      id: 'conn-pause-options',
      sourceId: 'pause_modal',
      signal: 'options_pressed',
      targetId: 'options_modal',
      method: 'open_options',
      enabled: true,
    },
    {
      id: 'conn-pause-hero',
      sourceId: 'pause_modal',
      signal: 'change_hero_pressed',
      targetId: 'choose_hero',
      method: 'open_screen',
      enabled: true,
    },
    {
      id: 'conn-pause-menu',
      sourceId: 'pause_modal',
      signal: 'main_menu_pressed',
      targetId: 'start_menu',
      method: 'return_to_menu',
      enabled: true,
    },
    {
      id: 'conn-pause-editor',
      sourceId: 'pause_modal',
      signal: 'back_to_editor_pressed',
      targetId: 'map_editor',
      method: 'return_to_editor',
      enabled: true,
      condition: 'isEditorTest',
    },
    {
      id: 'conn-gameover-again',
      sourceId: 'game_over_modal',
      signal: 'play_again_pressed',
      targetId: 'in_game',
      method: 'restart_match',
      enabled: true,
    },
    {
      id: 'conn-gameover-hero',
      sourceId: 'game_over_modal',
      signal: 'change_hero_pressed',
      targetId: 'choose_hero',
      method: 'open_screen',
      enabled: true,
    },
    {
      id: 'conn-gameover-menu',
      sourceId: 'game_over_modal',
      signal: 'main_menu_pressed',
      targetId: 'start_menu',
      method: 'return_to_menu',
      enabled: true,
    },
    {
      id: 'conn-gameover-editor',
      sourceId: 'game_over_modal',
      signal: 'back_to_editor_pressed',
      targetId: 'map_editor',
      method: 'return_to_editor',
      enabled: true,
      condition: 'isEditorTest',
    },
    {
      id: 'conn-options-gamepad',
      sourceId: 'options_modal',
      signal: 'prefs_updated',
      targetId: 'gamepad_simulator',
      method: 'toggle_overlay',
      enabled: true,
      condition: 'gamepadSimulator === true',
    },
    {
      id: 'conn-editor-test',
      sourceId: 'map_editor',
      signal: 'test_map_pressed',
      targetId: 'in_game',
      method: 'start_match',
      enabled: true,
    },
    {
      id: 'conn-editor-back',
      sourceId: 'map_editor',
      signal: 'back_pressed',
      targetId: 'start_menu',
      method: 'return_to_menu',
      enabled: true,
    },
    {
      id: 'conn-editor-opensave',
      sourceId: 'map_editor',
      signal: 'open_map_pressed',
      targetId: 'editor_open_save_modal',
      method: 'open_modal',
      enabled: true,
    },
    {
      id: 'conn-editor-settings',
      sourceId: 'map_editor',
      signal: 'settings_pressed',
      targetId: 'map_settings_modal',
      method: 'open_modal',
      enabled: true,
    },
    {
      id: 'conn-editor-import',
      sourceId: 'map_editor',
      signal: 'import_file_selected',
      targetId: 'map_import_picker_modal',
      method: 'open_modal',
      enabled: true,
    },
  ];

  return { screens, connections };
}

export function cloneUiFlowGraph(graph?: UiFlowGraph | null): UiFlowGraph {
  const source = graph ?? createDefaultUiFlowGraph();
  return {
    screens: source.screens.map((s) => ({
      ...s,
      signals: [...s.signals],
      methods: [...s.methods],
      params: { ...s.params },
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
      typeof s.params === 'object'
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
