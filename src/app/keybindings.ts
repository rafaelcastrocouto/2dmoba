import type {
  KeyboardControlPresetId,
  MapControlBindings,
  MapGamepadBindingDef,
  MapGamepadBindingGroup,
  MapKeyBindingDef,
} from './constants/types';
import { BindableAction, GamepadAction, GamepadBindings, KeyBindings } from './types';

const STORAGE_KEY = '2dmoba_keybinds_v4';
const GAMEPAD_STORAGE_KEY = '2dmoba_gamepad_v1';
const MAP_KEYBINDS_PREFIX = '2dmoba_map_keybinds_v1:';
const MAP_GAMEPAD_PREFIX = '2dmoba_map_gamepad_v1:';
const PREFS_STORAGE_KEY = '2dmoba_options_v4';

export const KEYBOARD_PRESETS: Record<
  KeyboardControlPresetId,
  { id: KeyboardControlPresetId; label: string; description: string; bindings: KeyBindings }
> = {
  arrows_qwer: {
    id: 'arrows_qwer',
    label: 'Arrows & QWER',
    description: 'Arrow keys to move, Space primary action, Q/W/E/R actions.',
    bindings: {
      moveUp: 'arrowup',
      moveDown: 'arrowdown',
      moveLeft: 'arrowleft',
      moveRight: 'arrowright',
      stop: 's',
      attackMove: ' ',
      abilityQ: 'q',
      abilityW: 'w',
      abilityE: 'e',
      abilityR: 'r',
      recall: 'b',
      shop: 'i',
    },
  },
  wasd_mouse: {
    id: 'wasd_mouse',
    label: 'WASD & Mouse',
    description: 'WASD to move, Left/Right Click primary & Action 1, Q/E/R actions.',
    bindings: {
      moveUp: 'w',
      moveDown: 's',
      moveLeft: 'a',
      moveRight: 'd',
      stop: 'x',
      attackMove: 'mouseleft',
      abilityQ: 'mouseright',
      abilityW: 'q',
      abilityE: 'e',
      abilityR: 'r',
      recall: 'b',
      shop: 'i',
    },
  },
};

export const KEYBOARD_PRESET_LIST: Array<(typeof KEYBOARD_PRESETS)[KeyboardControlPresetId]> = [
  KEYBOARD_PRESETS.arrows_qwer,
  KEYBOARD_PRESETS.wasd_mouse,
];

export const DEFAULT_KEYBINDINGS: KeyBindings = {
  ...KEYBOARD_PRESETS.arrows_qwer.bindings,
};

export const DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  attackMove: 0, // A / Cross
  abilityE: 1,   // B / Circle
  abilityQ: 2,   // X / Square
  abilityW: 3,   // Y / Triangle
  stop: 4,       // LB / L1
  abilityR: 5,   // RB / R1
  shop: 6,       // LT / L2
  recall: 7,     // RT / R2
  secondary: 8,  // Select / Back
  pause: 9,      // Start / Options
  stickLeft: 10, // L3
  stickRight: 11,// R3
  dpadUp: 12,    // D-Up
  dpadDown: 13,  // D-Down
  dpadLeft: 14,  // D-Left
  dpadRight: 15, // D-Right
  home: 16,      // Home / System
};

export interface KeyBindingMeta {
  action: BindableAction;
  label: string;
  group: 'Character Movement' | 'Combat & Abilities' | 'Interface';
}

export interface GamepadBindingMeta {
  action: GamepadAction;
  label: string;
  group: MapGamepadBindingGroup;
}

export const KEYBINDING_LIST: KeyBindingMeta[] = [
  { action: 'moveUp', label: 'Move Up', group: 'Character Movement' },
  { action: 'moveDown', label: 'Move Down', group: 'Character Movement' },
  { action: 'moveLeft', label: 'Move Left', group: 'Character Movement' },
  { action: 'moveRight', label: 'Move Right', group: 'Character Movement' },
  { action: 'stop', label: 'Stop / Cancel', group: 'Character Movement' },

  { action: 'attackMove', label: 'Primary Action', group: 'Combat & Abilities' },
  { action: 'abilityQ', label: 'Action 1', group: 'Combat & Abilities' },
  { action: 'abilityW', label: 'Action 2', group: 'Combat & Abilities' },
  { action: 'abilityE', label: 'Action 3', group: 'Combat & Abilities' },
  { action: 'abilityR', label: 'Action 4', group: 'Combat & Abilities' },

  { action: 'recall', label: 'Utility 1', group: 'Interface' },
  { action: 'shop', label: 'Utility 2', group: 'Interface' },
];

export const GAMEPAD_BINDING_LIST: GamepadBindingMeta[] = [
  { action: 'attackMove', label: 'Primary Action', group: 'Combat & Abilities' },
  { action: 'abilityQ', label: 'Action 1', group: 'Combat & Abilities' },
  { action: 'abilityW', label: 'Action 2', group: 'Combat & Abilities' },
  { action: 'abilityE', label: 'Action 3', group: 'Combat & Abilities' },
  { action: 'abilityR', label: 'Action 4', group: 'Combat & Abilities' },
  { action: 'stop', label: 'Stop / Cancel', group: 'Combat & Abilities' },

  { action: 'recall', label: 'Utility 1', group: 'Interface & Utility' },
  { action: 'shop', label: 'Utility 2', group: 'Interface & Utility' },
  { action: 'secondary', label: 'Select / Back', group: 'Interface & Utility' },
  { action: 'pause', label: 'Pause', group: 'Interface & Utility' },
  { action: 'stickLeft', label: 'Left Stick Click', group: 'Interface & Utility' },
  { action: 'stickRight', label: 'Right Stick Click', group: 'Interface & Utility' },
  { action: 'home', label: 'Home / System', group: 'Interface & Utility' },

  { action: 'dpadUp', label: 'Move Up', group: 'Navigation & D-Pad' },
  { action: 'dpadDown', label: 'Move Down', group: 'Navigation & D-Pad' },
  { action: 'dpadLeft', label: 'Move Left', group: 'Navigation & D-Pad' },
  { action: 'dpadRight', label: 'Move Right', group: 'Navigation & D-Pad' },
];

export const DEFAULT_CONTROL_BINDINGS: MapControlBindings = {
  keyboard: KEYBINDING_LIST.map((m) => ({
    action: m.action,
    label: m.label,
    group: m.group,
    defaultKey: DEFAULT_KEYBINDINGS[m.action],
  })),
  gamepad: GAMEPAD_BINDING_LIST.map((m) => ({
    action: m.action,
    label: m.label,
    group: m.group,
    defaultButton: DEFAULT_GAMEPAD_BINDINGS[m.action],
  })),
};

export function cloneControlBindings(src?: MapControlBindings | null): MapControlBindings {
  const normalized = normalizeControlBindings(src);
  const out: MapControlBindings = {
    keyboard: normalized.keyboard.map((item) => ({ ...item })),
    gamepad: normalized.gamepad.map((item) => ({ ...item })),
  };
  if (normalized.keyboardPresets) {
    out.keyboardPresets = JSON.parse(JSON.stringify(normalized.keyboardPresets));
  }
  return out;
}

export function normalizeControlBindings(src?: MapControlBindings | null): MapControlBindings {
  const keyboardByAction = new Map<BindableAction, MapKeyBindingDef>();
  for (const def of DEFAULT_CONTROL_BINDINGS.keyboard) {
    keyboardByAction.set(def.action, { ...def });
  }
  if (Array.isArray(src?.keyboard)) {
    for (const item of src.keyboard) {
      if (!item || !keyboardByAction.has(item.action)) continue;
      const base = keyboardByAction.get(item.action)!;
      keyboardByAction.set(item.action, {
        action: item.action,
        label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : base.label,
        group:
          item.group === 'Character Movement' ||
          item.group === 'Combat & Abilities' ||
          item.group === 'Interface'
            ? item.group
            : base.group,
        defaultKey:
          typeof item.defaultKey === 'string' && item.defaultKey.length > 0
            ? item.defaultKey.toLowerCase()
            : base.defaultKey,
      });
    }
  }

  const gamepadByAction = new Map<GamepadAction, MapGamepadBindingDef>();
  for (const def of DEFAULT_CONTROL_BINDINGS.gamepad) {
    gamepadByAction.set(def.action, { ...def });
  }
  if (Array.isArray(src?.gamepad)) {
    for (const item of src.gamepad) {
      if (!item || !gamepadByAction.has(item.action)) continue;
      const base = gamepadByAction.get(item.action)!;
      const btn =
        typeof item.defaultButton === 'number' &&
        Number.isInteger(item.defaultButton) &&
        item.defaultButton >= 0 &&
        item.defaultButton <= 31
          ? item.defaultButton
          : base.defaultButton;
      gamepadByAction.set(item.action, {
        action: item.action,
        label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : base.label,
        group:
          item.group === 'Combat & Abilities' ||
          item.group === 'Interface & Utility' ||
          item.group === 'Navigation & D-Pad'
            ? item.group
            : base.group,
        defaultButton: btn,
      });
    }
  }

  const result: MapControlBindings = {
    keyboard: DEFAULT_CONTROL_BINDINGS.keyboard.map((d) => keyboardByAction.get(d.action)!),
    gamepad: DEFAULT_CONTROL_BINDINGS.gamepad.map((d) => gamepadByAction.get(d.action)!),
  };

  if (src?.keyboardPresets && typeof src.keyboardPresets === 'object') {
    const cleaned: NonNullable<MapControlBindings['keyboardPresets']> = {};
    for (const presetId of ['arrows_qwer', 'wasd_mouse'] as KeyboardControlPresetId[]) {
      const preset = src.keyboardPresets[presetId];
      if (!preset || typeof preset !== 'object') continue;
      const mapped: Partial<Record<BindableAction, string>> = {};
      for (const action of Object.keys(DEFAULT_KEYBINDINGS) as BindableAction[]) {
        const keyVal = preset[action];
        if (typeof keyVal === 'string' && keyVal.length > 0) {
          mapped[action] = keyVal.toLowerCase();
        }
      }
      if (Object.keys(mapped).length > 0) {
        cleaned[presetId] = mapped;
      }
    }
    if (Object.keys(cleaned).length > 0) {
      result.keyboardPresets = cleaned;
    }
  }

  return result;
}

export function getKeyboardPresetBindings(
  presetId: KeyboardControlPresetId,
  controls?: MapControlBindings | null
): KeyBindings {
  const base: KeyBindings = { ...KEYBOARD_PRESETS[presetId].bindings };
  const override = controls?.keyboardPresets?.[presetId];
  if (override && typeof override === 'object') {
    for (const action of Object.keys(DEFAULT_KEYBINDINGS) as BindableAction[]) {
      const val = override[action];
      if (typeof val === 'string' && val.length > 0) {
        base[action] = val.toLowerCase();
      }
    }
  }
  return base;
}

export function detectKeyboardPreset(
  bindings: KeyBindings,
  controls?: MapControlBindings | null
): KeyboardControlPresetId | null {
  const actions = Object.keys(DEFAULT_KEYBINDINGS) as BindableAction[];
  for (const presetId of ['arrows_qwer', 'wasd_mouse'] as KeyboardControlPresetId[]) {
    const target = getKeyboardPresetBindings(presetId, controls);
    if (actions.every((action) => (bindings[action] ?? '').toLowerCase() === target[action])) {
      return presetId;
    }
  }
  return null;
}

export function getDefaultKeyBindingsFromControls(
  controls?: MapControlBindings | null
): KeyBindings {
  const norm = normalizeControlBindings(controls);
  const out: KeyBindings = { ...DEFAULT_KEYBINDINGS };
  for (const item of norm.keyboard) {
    out[item.action] = item.defaultKey;
  }
  return out;
}

export function getDefaultGamepadBindingsFromControls(
  controls?: MapControlBindings | null
): GamepadBindings {
  const norm = normalizeControlBindings(controls);
  const out: GamepadBindings = { ...DEFAULT_GAMEPAD_BINDINGS };
  for (const item of norm.gamepad) {
    out[item.action] = item.defaultButton;
  }
  return out;
}

export function mouseButtonToKey(button: number): string | null {
  if (button === 0) return 'mouseleft';
  if (button === 1) return 'mousemiddle';
  if (button === 2) return 'mouseright';
  return null;
}

export type UiThemeMode = 'system' | 'light' | 'dark';
export type ResolvedUiTheme = 'light' | 'dark';

export interface UserOptionsPrefs {
  uiTheme: UiThemeMode;
  gamepadEnabled: boolean; // true => poll hardware/simulated controllers
  gamepadDeadzone: number; // 0.05..0.45 analog stick deadzone
  gamepadSimulator: boolean; // true => show interactive virtual gamepad simulator
  maxFps: number;
  vsync: boolean;
  showFps: boolean;
  particlesEnabled: boolean;
  fullscreen: boolean;
  muted: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  bottomHudScale: number; // 0.2..3
  bottomHudOffset: number; // -20..300 px
}

export const DEFAULT_OPTIONS_PREFS: UserOptionsPrefs = {
  uiTheme: 'system',
  gamepadEnabled: true,
  gamepadDeadzone: 0.18,
  gamepadSimulator: false,
  // 30 FPS default keeps pixel-art frame pacing light on CPU/GPU while leaving higher caps optional
  maxFps: 30,
  vsync: false,
  showFps: true,
  particlesEnabled: true,
  fullscreen: false,
  muted: false,
  masterVolume: 0.85,
  sfxVolume: 0.85,
  musicVolume: 0.65,
  bottomHudScale: 1,
  bottomHudOffset: -2,
};

export function resolveUiTheme(mode: UiThemeMode): ResolvedUiTheme {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export function applyUiThemeToDocument(mode: UiThemeMode): ResolvedUiTheme {
  const resolved = resolveUiTheme(mode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.uiTheme = resolved;
    root.dataset.uiThemeMode = mode;
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', resolved === 'dark' ? '#1a1218' : '#e9dcc3');
    }
  }
  return resolved;
}

export function applyBottomHudPrefsToDocument(
  prefs: Pick<UserOptionsPrefs, 'bottomHudScale' | 'bottomHudOffset'>
): void {
  if (typeof document === 'undefined') return;
  const scale = Number.isFinite(prefs.bottomHudScale)
    ? Math.max(0.2, Math.min(3, prefs.bottomHudScale))
    : DEFAULT_OPTIONS_PREFS.bottomHudScale;
  const offset = Number.isFinite(prefs.bottomHudOffset)
    ? Math.max(-20, Math.min(300, Math.round(prefs.bottomHudOffset)))
    : DEFAULT_OPTIONS_PREFS.bottomHudOffset;
  const root = document.documentElement;
  root.style.setProperty('--hud-bottom-scale', String(scale));
  root.style.setProperty('--hud-bottom-offset', `${offset}px`);
}

let cachedOptionsPrefs: UserOptionsPrefs | null = null;
const optionsPrefsListeners = new Set<(prefs: UserOptionsPrefs) => void>();

export function getCachedOptionsPrefs(): UserOptionsPrefs {
  if (!cachedOptionsPrefs) {
    cachedOptionsPrefs = loadOptionsPrefs();
  }
  return cachedOptionsPrefs;
}

export function subscribeOptionsPrefs(
  listener: (prefs: UserOptionsPrefs) => void
): () => void {
  optionsPrefsListeners.add(listener);
  return () => {
    optionsPrefsListeners.delete(listener);
  };
}

export function loadOptionsPrefs(): UserOptionsPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      cachedOptionsPrefs = { ...DEFAULT_OPTIONS_PREFS };
      return cachedOptionsPrefs;
    }
    const parsed = JSON.parse(raw) as Partial<UserOptionsPrefs>;
    const uiTheme: UiThemeMode =
      parsed.uiTheme === 'light' || parsed.uiTheme === 'dark' || parsed.uiTheme === 'system'
        ? parsed.uiTheme
        : DEFAULT_OPTIONS_PREFS.uiTheme;
    const loaded: UserOptionsPrefs = {
      uiTheme,
      gamepadEnabled:
        typeof parsed.gamepadEnabled === 'boolean'
          ? parsed.gamepadEnabled
          : DEFAULT_OPTIONS_PREFS.gamepadEnabled,
      gamepadDeadzone:
        typeof parsed.gamepadDeadzone === 'number' && Number.isFinite(parsed.gamepadDeadzone)
          ? Math.max(0.05, Math.min(0.45, parsed.gamepadDeadzone))
          : DEFAULT_OPTIONS_PREFS.gamepadDeadzone,
      gamepadSimulator:
        typeof parsed.gamepadSimulator === 'boolean'
          ? parsed.gamepadSimulator
          : DEFAULT_OPTIONS_PREFS.gamepadSimulator,
      maxFps:
        typeof parsed.maxFps === 'number' && Number.isFinite(parsed.maxFps)
          ? Math.max(20, Math.min(144, Math.round(parsed.maxFps)))
          : DEFAULT_OPTIONS_PREFS.maxFps,
      vsync:
        typeof parsed.vsync === 'boolean'
          ? parsed.vsync
          : DEFAULT_OPTIONS_PREFS.vsync,
      showFps:
        typeof parsed.showFps === 'boolean'
          ? parsed.showFps
          : DEFAULT_OPTIONS_PREFS.showFps,
      particlesEnabled:
        typeof parsed.particlesEnabled === 'boolean'
          ? parsed.particlesEnabled
          : DEFAULT_OPTIONS_PREFS.particlesEnabled,
      fullscreen:
        typeof parsed.fullscreen === 'boolean'
          ? parsed.fullscreen
          : DEFAULT_OPTIONS_PREFS.fullscreen,
      muted: Boolean(parsed.muted),
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.masterVolume))
          : DEFAULT_OPTIONS_PREFS.masterVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : DEFAULT_OPTIONS_PREFS.sfxVolume,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_OPTIONS_PREFS.musicVolume,
      bottomHudScale:
        typeof parsed.bottomHudScale === 'number' && Number.isFinite(parsed.bottomHudScale)
          ? Math.max(0.2, Math.min(3, parsed.bottomHudScale))
          : DEFAULT_OPTIONS_PREFS.bottomHudScale,
      bottomHudOffset:
        typeof parsed.bottomHudOffset === 'number' && Number.isFinite(parsed.bottomHudOffset)
          ? Math.max(-20, Math.min(300, Math.round(parsed.bottomHudOffset)))
          : DEFAULT_OPTIONS_PREFS.bottomHudOffset,
    };
    cachedOptionsPrefs = loaded;
    return loaded;
  } catch {
    cachedOptionsPrefs = { ...DEFAULT_OPTIONS_PREFS };
    return cachedOptionsPrefs;
  }
}

export function saveOptionsPrefs(prefs: UserOptionsPrefs): void {
  cachedOptionsPrefs = { ...prefs };
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage failures
  }
  for (const listener of optionsPrefsListeners) {
    listener(cachedOptionsPrefs);
  }
}

export function loadKeyBindings(): KeyBindings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDINGS };
    const parsed = JSON.parse(raw) as Partial<Record<BindableAction, string>>;
    const next: KeyBindings = { ...DEFAULT_KEYBINDINGS };
    (Object.keys(DEFAULT_KEYBINDINGS) as BindableAction[]).forEach((action) => {
      if (typeof parsed[action] === 'string' && parsed[action]!.length > 0) {
        next[action] = parsed[action]!;
      }
    });
    return next;
  } catch {
    return { ...DEFAULT_KEYBINDINGS };
  }
}

export function saveKeyBindings(bindings: KeyBindings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // ignore storage failures
  }
}

export function loadGamepadBindings(): GamepadBindings {
  try {
    const raw = localStorage.getItem(GAMEPAD_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAMEPAD_BINDINGS };
    const parsed = JSON.parse(raw) as Partial<Record<GamepadAction, number>>;
    const next: GamepadBindings = { ...DEFAULT_GAMEPAD_BINDINGS };
    (Object.keys(DEFAULT_GAMEPAD_BINDINGS) as GamepadAction[]).forEach((action) => {
      const val = parsed[action];
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 31) {
        next[action] = val;
      }
    });
    return next;
  } catch {
    return { ...DEFAULT_GAMEPAD_BINDINGS };
  }
}

export function saveGamepadBindings(bindings: GamepadBindings): void {
  try {
    localStorage.setItem(GAMEPAD_STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // ignore storage failures
  }
}

export function loadGameKeyBindings(
  mapId: string,
  controls?: MapControlBindings | null
): KeyBindings {
  const defaults = getDefaultKeyBindingsFromControls(controls);
  if (!mapId) return defaults;
  try {
    const raw = localStorage.getItem(`${MAP_KEYBINDS_PREFIX}${mapId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<BindableAction, string>>;
    const next: KeyBindings = { ...defaults };
    (Object.keys(DEFAULT_KEYBINDINGS) as BindableAction[]).forEach((action) => {
      if (typeof parsed[action] === 'string' && parsed[action]!.length > 0) {
        next[action] = parsed[action]!.toLowerCase();
      }
    });
    return next;
  } catch {
    return defaults;
  }
}

export function saveGameKeyBindings(mapId: string, bindings: KeyBindings): void {
  if (!mapId) return;
  try {
    localStorage.setItem(`${MAP_KEYBINDS_PREFIX}${mapId}`, JSON.stringify(bindings));
  } catch {
    // ignore storage failures
  }
}

export function loadMapGamepadBindings(
  mapId: string,
  controls?: MapControlBindings | null
): GamepadBindings {
  const defaults = getDefaultGamepadBindingsFromControls(controls);
  if (!mapId) return defaults;
  try {
    const raw = localStorage.getItem(`${MAP_GAMEPAD_PREFIX}${mapId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<GamepadAction, number>>;
    const next: GamepadBindings = { ...defaults };
    (Object.keys(DEFAULT_GAMEPAD_BINDINGS) as GamepadAction[]).forEach((action) => {
      const val = parsed[action];
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 31) {
        next[action] = val;
      }
    });
    return next;
  } catch {
    return defaults;
  }
}

export function saveMapGamepadBindings(mapId: string, bindings: GamepadBindings): void {
  if (!mapId) return;
  try {
    localStorage.setItem(`${MAP_GAMEPAD_PREFIX}${mapId}`, JSON.stringify(bindings));
  } catch {
    // ignore storage failures
  }
}

export function formatKeyLabel(key: string): string {
  if (key === ' ') return 'Space';
  if (key === 'mouseleft') return 'Left Click';
  if (key === 'mouseright') return 'Right Click';
  if (key === 'mousemiddle') return 'Middle Click';
  if (key === 'arrowup') return '↑ Up';
  if (key === 'arrowdown') return '↓ Down';
  if (key === 'arrowleft') return '← Left';
  if (key === 'arrowright') return '→ Right';
  if (key === 'shift') return 'Shift';
  if (key === 'control') return 'Ctrl';
  if (key === 'alt') return 'Alt';
  if (key === 'tab') return 'Tab';
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function formatKeyShort(key: string): string {
  if (key === ' ') return 'SPC';
  if (key === 'mouseleft') return 'LMB';
  if (key === 'mouseright') return 'RMB';
  if (key === 'mousemiddle') return 'MMB';
  if (key === 'arrowup') return '↑';
  if (key === 'arrowdown') return '↓';
  if (key === 'arrowleft') return '←';
  if (key === 'arrowright') return '→';
  if (key.length === 1) return key.toUpperCase();
  return key.slice(0, 3).toUpperCase();
}

export const GAMEPAD_BUTTON_NAMES: Record<number, string> = {
  0: 'A / ✕',
  1: 'B / ○',
  2: 'X / □',
  3: 'Y / △',
  4: 'LB / L1',
  5: 'RB / R1',
  6: 'LT / L2',
  7: 'RT / R2',
  8: 'Select',
  9: 'Start',
  10: 'L3',
  11: 'R3',
  12: 'D-Up',
  13: 'D-Down',
  14: 'D-Left',
  15: 'D-Right',
  16: 'Home',
};

export function formatGamepadButton(buttonIndex: number): string {
  const name = GAMEPAD_BUTTON_NAMES[buttonIndex];
  return name ? `${name} (B${buttonIndex})` : `Btn ${buttonIndex}`;
}
