import type {
  MapControlBindings,
  MapGamepadBindingDef,
  MapKeyBindingDef,
} from './constants/types';
import { BindableAction, GamepadAction, GamepadBindings, KeyBindings } from './types';

const STORAGE_KEY = '2dmoba_keybinds_v4';
const GAMEPAD_STORAGE_KEY = '2dmoba_gamepad_v1';
const MAP_KEYBINDS_PREFIX = '2dmoba_map_keybinds_v1:';
const MAP_GAMEPAD_PREFIX = '2dmoba_map_gamepad_v1:';
const PREFS_STORAGE_KEY = '2dmoba_options_v4';

export const DEFAULT_KEYBINDINGS: KeyBindings = {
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
};

export const DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  attackMove: 0, // A / Cross
  abilityQ: 2,   // X / Square
  abilityW: 3,   // Y / Triangle
  abilityE: 1,   // B / Circle
  abilityR: 5,   // RB / R1
  stop: 4,       // LB / L1
  recall: 7,     // RT / R2
  shop: 6,       // LT / L2
  pause: 9,      // Start / Options
};

export interface KeyBindingMeta {
  action: BindableAction;
  label: string;
  group: 'Character Movement' | 'Combat & Abilities' | 'Interface';
}

export interface GamepadBindingMeta {
  action: GamepadAction;
  label: string;
  group: 'Combat & Abilities' | 'Interface & Utility';
}

export const KEYBINDING_LIST: KeyBindingMeta[] = [
  { action: 'moveUp', label: 'Move Up', group: 'Character Movement' },
  { action: 'moveDown', label: 'Move Down', group: 'Character Movement' },
  { action: 'moveLeft', label: 'Move Left', group: 'Character Movement' },
  { action: 'moveRight', label: 'Move Right', group: 'Character Movement' },
  { action: 'stop', label: 'Stop Actions', group: 'Character Movement' },

  { action: 'attackMove', label: 'Attack', group: 'Combat & Abilities' },
  { action: 'abilityQ', label: 'Ability 1', group: 'Combat & Abilities' },
  { action: 'abilityW', label: 'Ability 2', group: 'Combat & Abilities' },
  { action: 'abilityE', label: 'Ability 3', group: 'Combat & Abilities' },
  { action: 'abilityR', label: 'Ultimate', group: 'Combat & Abilities' },

  { action: 'recall', label: 'Base Teleport', group: 'Interface' },
  { action: 'shop', label: 'Open Shop', group: 'Interface' },
];

export const GAMEPAD_BINDING_LIST: GamepadBindingMeta[] = [
  { action: 'attackMove', label: 'Attack', group: 'Combat & Abilities' },
  { action: 'abilityQ', label: 'Ability 1', group: 'Combat & Abilities' },
  { action: 'abilityW', label: 'Ability 2', group: 'Combat & Abilities' },
  { action: 'abilityE', label: 'Ability 3', group: 'Combat & Abilities' },
  { action: 'abilityR', label: 'Ultimate', group: 'Combat & Abilities' },
  { action: 'stop', label: 'Stop Actions', group: 'Combat & Abilities' },

  { action: 'recall', label: 'Base Teleport', group: 'Interface & Utility' },
  { action: 'shop', label: 'Open Shop', group: 'Interface & Utility' },
  { action: 'pause', label: 'Pause Match', group: 'Interface & Utility' },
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
  return {
    keyboard: normalized.keyboard.map((item) => ({ ...item })),
    gamepad: normalized.gamepad.map((item) => ({ ...item })),
  };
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
          item.group === 'Combat & Abilities' || item.group === 'Interface & Utility'
            ? item.group
            : base.group,
        defaultButton: btn,
      });
    }
  }

  return {
    keyboard: DEFAULT_CONTROL_BINDINGS.keyboard.map((d) => keyboardByAction.get(d.action)!),
    gamepad: DEFAULT_CONTROL_BINDINGS.gamepad.map((d) => gamepadByAction.get(d.action)!),
  };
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

export type UiThemeMode = 'system' | 'light' | 'dark';
export type ResolvedUiTheme = 'light' | 'dark';

export interface UserOptionsPrefs {
  uiTheme: UiThemeMode;
  topSwapped: boolean; // false => Time/Bars Left, Minimap Right
  bottomSwapped: boolean; // false => Skills Left, Mobile Controls Right
  autoCastE: boolean; // true => automatically cast 3rd skill (trap/buff/summon)
  cameraPanEnabled: boolean; // true => mouse/touch gently pans camera around hero
  cameraPanAmount: number; // 0.25..2.0 multiplier for how far camera pans from hero
  gamepadEnabled: boolean; // true => poll hardware/simulated controllers
  gamepadDeadzone: number; // 0.05..0.45 analog stick deadzone
  gamepadSimulator: boolean; // true => show interactive virtual gamepad simulator
  maxFps: number;
  vsync: boolean;
  showFps: boolean;
  fullscreen: boolean;
  muted: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
}

export const DEFAULT_OPTIONS_PREFS: UserOptionsPrefs = {
  uiTheme: 'system',
  topSwapped: false,
  bottomSwapped: false,
  autoCastE: true,
  cameraPanEnabled: true,
  cameraPanAmount: 1.0,
  gamepadEnabled: true,
  gamepadDeadzone: 0.18,
  gamepadSimulator: false,
  // 30 FPS default keeps pixel-art frame pacing light on CPU/GPU while leaving higher caps optional
  maxFps: 30,
  vsync: false,
  showFps: true,
  fullscreen: false,
  muted: false,
  masterVolume: 0.85,
  sfxVolume: 0.85,
  musicVolume: 0.65,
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

export function loadOptionsPrefs(): UserOptionsPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OPTIONS_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserOptionsPrefs>;
    const uiTheme: UiThemeMode =
      parsed.uiTheme === 'light' || parsed.uiTheme === 'dark' || parsed.uiTheme === 'system'
        ? parsed.uiTheme
        : DEFAULT_OPTIONS_PREFS.uiTheme;
    return {
      uiTheme,
      topSwapped: Boolean(parsed.topSwapped),
      bottomSwapped: Boolean(parsed.bottomSwapped),
      autoCastE:
        typeof parsed.autoCastE === 'boolean'
          ? parsed.autoCastE
          : DEFAULT_OPTIONS_PREFS.autoCastE,
      cameraPanEnabled:
        typeof parsed.cameraPanEnabled === 'boolean'
          ? parsed.cameraPanEnabled
          : DEFAULT_OPTIONS_PREFS.cameraPanEnabled,
      cameraPanAmount:
        typeof parsed.cameraPanAmount === 'number'
          ? Math.max(0.25, Math.min(2.0, parsed.cameraPanAmount))
          : DEFAULT_OPTIONS_PREFS.cameraPanAmount,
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
    };
  } catch {
    return { ...DEFAULT_OPTIONS_PREFS };
  }
}

export function saveOptionsPrefs(prefs: UserOptionsPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage failures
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

export function loadMapKeyBindings(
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

export function saveMapKeyBindings(mapId: string, bindings: KeyBindings): void {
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
  if (key === 'arrowup') return '↑';
  if (key === 'arrowdown') return '↓';
  if (key === 'arrowleft') return '←';
  if (key === 'arrowright') return '→';
  if (key.length === 1) return key.toUpperCase();
  return key.slice(0, 3).toUpperCase();
}

const GAMEPAD_BUTTON_NAMES: Record<number, string> = {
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
