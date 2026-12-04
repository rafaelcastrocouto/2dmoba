import { BindableAction, KeyBindings } from './types';

const STORAGE_KEY = 'olympus_lane_keybinds_v4';
const PREFS_STORAGE_KEY = 'olympus_lane_options_v4';
const LEGACY_PREFS_STORAGE_KEYS = [
  'olympus_lane_options_v3',
  'olympus_lane_options_v2',
];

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

export interface KeyBindingMeta {
  action: BindableAction;
  label: string;
  group: 'Character Movement' | 'Combat & Abilities' | 'Interface';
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

export interface UserOptionsPrefs {
  topSwapped: boolean; // false => Time/Bars Left, Minimap Right
  bottomSwapped: boolean; // false => Skills Left, Mobile Controls Right
  autoCastE: boolean; // true => automatically cast 3rd skill (trap/buff/summon)
  cameraPanEnabled: boolean; // true => mouse/touch gently pans camera around hero
  cameraPanAmount: number; // 0.25..2.0 multiplier for how far camera pans from hero
  maxFps: number;
  vsync: boolean;
  showFps: boolean;
  fullscreen: boolean;
  muted: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export const DEFAULT_OPTIONS_PREFS: UserOptionsPrefs = {
  topSwapped: false,
  bottomSwapped: false,
  autoCastE: true,
  cameraPanEnabled: true,
  cameraPanAmount: 1.0,
  maxFps: 30,
  vsync: false,
  showFps: true,
  fullscreen: false,
  muted: false,
  masterVolume: 0.85,
  sfxVolume: 0.85,
};

export function loadOptionsPrefs(): UserOptionsPrefs {
  try {
    const currentRaw = localStorage.getItem(PREFS_STORAGE_KEY);
    const raw =
      currentRaw ??
      LEGACY_PREFS_STORAGE_KEYS.map((key) => localStorage.getItem(key)).find(
        (value) => value !== null
      ) ??
      null;
    if (!raw) return { ...DEFAULT_OPTIONS_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserOptionsPrefs>;
    const isLegacy = currentRaw === null;
    return {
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
      maxFps:
        !isLegacy && typeof parsed.maxFps === 'number' && Number.isFinite(parsed.maxFps)
          ? Math.max(20, Math.min(144, Math.round(parsed.maxFps)))
          : DEFAULT_OPTIONS_PREFS.maxFps,
      vsync:
        !isLegacy && typeof parsed.vsync === 'boolean'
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
