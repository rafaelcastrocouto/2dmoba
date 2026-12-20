import React, { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { pollGamepads } from '../game/gamepadInput';
import {
  DEFAULT_GAMEPAD_BINDINGS,
  DEFAULT_KEYBINDINGS,
  DEFAULT_OPTIONS_PREFS,
  formatGamepadButton,
  formatKeyLabel,
  GAMEPAD_BINDING_LIST,
  GamepadBindingMeta,
  KEYBINDING_LIST,
  KeyBindingMeta,
  ResolvedUiTheme,
  resolveUiTheme,
  UiThemeMode,
  UserOptionsPrefs,
} from '../game/keybindings';
import { sfx } from '../game/sound';
import { getSpriteDataUrl } from '../game/sprites';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { CustomMapOptionDef, UiScreenNodeDef } from '../game/uiFlow';
import type { MapOptionValue, MapOptionValues } from '../game/mapOptionsStorage';
import {
  BindableAction,
  GamepadAction,
  GamepadBindings,
  KeyBindings,
} from '../game/types';
import { CustomUiElements } from './CustomUiElements';

interface OptionsModalProps {
  screenNode?: UiScreenNodeDef;
  keyBindings: KeyBindings;
  gamepadBindings: GamepadBindings;
  optionsPrefs: UserOptionsPrefs;
  connectedGamepads: string[];
  fullscreenError: string;
  uiTheme?: ResolvedUiTheme;
  customOptionDefs?: CustomMapOptionDef[];
  customOptionValues?: MapOptionValues;
  onToggleUiTheme?: () => void;
  onUpdateBindings: (next: KeyBindings) => void;
  onUpdateGamepadBindings: (next: GamepadBindings) => void;
  onUpdateOptions: (next: UserOptionsPrefs) => void;
  onUpdateCustomOption?: (id: string, value: MapOptionValue) => void;
  onResetCustomOptions?: () => void;
  onClose: () => void;
}

const GROUPS: KeyBindingMeta['group'][] = [
  'Character Movement',
  'Combat & Abilities',
  'Interface',
];

const GAMEPAD_GROUPS: GamepadBindingMeta['group'][] = [
  'Combat & Abilities',
  'Interface & Utility',
];

export const OptionsModal: React.FC<OptionsModalProps> = ({
  screenNode,
  keyBindings,
  gamepadBindings,
  optionsPrefs,
  connectedGamepads,
  fullscreenError,
  uiTheme,
  customOptionDefs,
  customOptionValues,
  onToggleUiTheme,
  onUpdateBindings,
  onUpdateGamepadBindings,
  onUpdateOptions,
  onUpdateCustomOption,
  onResetCustomOptions,
  onClose,
}) => {
  const [listeningAction, setListeningAction] = useState<BindableAction | null>(null);
  const [listeningGamepadAction, setListeningGamepadAction] = useState<GamepadAction | null>(null);
  const [notice, setNotice] = useState<string>('');
  const resolvedTheme = uiTheme ?? resolveUiTheme(optionsPrefs.uiTheme);
  const handleToggleThemeIcon = () => {
    if (onToggleUiTheme) {
      onToggleUiTheme();
      return;
    }
    const nextTheme: UiThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    onUpdateOptions({ ...optionsPrefs, uiTheme: nextTheme });
    sfx.uiConfirm();
  };

  const soundIconSrc = getSpriteDataUrl(
    optionsPrefs.muted ? 'ui_icon_sound_off' : 'ui_icon_sound_on'
  );

  // Keyboard listener (handles Escape to cancel keyboard or gamepad rebinding, or close modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();

      if (listeningGamepadAction) {
        if (k === 'escape') {
          e.preventDefault();
          e.stopPropagation();
          setListeningGamepadAction(null);
          setNotice('Gamepad button rebind cancelled.');
        }
        return;
      }

      if (!listeningAction) {
        if (k === 'escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (k === 'escape') {
        setListeningAction(null);
        setNotice('Rebind cancelled.');
        return;
      }

      if (k === 'unidentified' || k === 'dead') return;

      const prevKey = keyBindings[listeningAction];
      const next: KeyBindings = { ...keyBindings };

      const conflictingMeta = KEYBINDING_LIST.find(
        (m) => m.action !== listeningAction && keyBindings[m.action] === k
      );
      if (conflictingMeta) {
        next[conflictingMeta.action] = prevKey;
        setNotice(
          `Bound "${formatKeyLabel(k)}" (swapped with ${conflictingMeta.label}).`
        );
      } else {
        const currentMeta = KEYBINDING_LIST.find((m) => m.action === listeningAction);
        setNotice(`Bound ${currentMeta?.label ?? 'action'} to "${formatKeyLabel(k)}".`);
      }

      next[listeningAction] = k;
      onUpdateBindings(next);
      sfx.uiConfirm();
      setListeningAction(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningAction, listeningGamepadAction, keyBindings, onUpdateBindings, onClose]);

  // Gamepad button listener using navigator.getGamepads()
  useEffect(() => {
    if (!listeningGamepadAction) return;

    let rafId = 0;
    const initial = pollGamepads(optionsPrefs.gamepadDeadzone, gamepadBindings);
    let prevPressed = new Set<number>(initial.pressedButtons);

    const pollBind = () => {
      const current = pollGamepads(optionsPrefs.gamepadDeadzone, gamepadBindings);
      let newlyPressed: number | null = null;
      for (const btnIdx of current.pressedButtons) {
        if (!prevPressed.has(btnIdx)) {
          newlyPressed = btnIdx;
          break;
        }
      }

      if (newlyPressed !== null) {
        const prevButton = gamepadBindings[listeningGamepadAction];
        const next: GamepadBindings = { ...gamepadBindings };
        const conflict = GAMEPAD_BINDING_LIST.find(
          (m) => m.action !== listeningGamepadAction && gamepadBindings[m.action] === newlyPressed
        );

        if (conflict) {
          next[conflict.action] = prevButton;
          setNotice(
            `Bound ${formatGamepadButton(newlyPressed)} (swapped with ${conflict.label}).`
          );
        } else {
          const currentMeta = GAMEPAD_BINDING_LIST.find(
            (m) => m.action === listeningGamepadAction
          );
          setNotice(
            `Bound ${currentMeta?.label ?? 'action'} to ${formatGamepadButton(newlyPressed)}.`
          );
        }

        next[listeningGamepadAction] = newlyPressed;
        onUpdateGamepadBindings(next);
        sfx.uiConfirm();
        setListeningGamepadAction(null);
        return;
      }

      prevPressed = current.pressedButtons;
      rafId = requestAnimationFrame(pollBind);
    };

    rafId = requestAnimationFrame(pollBind);
    return () => cancelAnimationFrame(rafId);
  }, [
    listeningGamepadAction,
    gamepadBindings,
    optionsPrefs.gamepadDeadzone,
    onUpdateGamepadBindings,
  ]);

  const handleReset = () => {
    setListeningAction(null);
    setListeningGamepadAction(null);
    onUpdateBindings({ ...DEFAULT_KEYBINDINGS });
    onUpdateGamepadBindings({ ...DEFAULT_GAMEPAD_BINDINGS });
    onUpdateOptions({ ...DEFAULT_OPTIONS_PREFS });
    onResetCustomOptions?.();
    setNotice('Restored default options, keybindings, and gamepad button map.');
    sfx.uiConfirm();
  };

  const titleCtrl = resolveUiElementOverride(screenNode, 'el_options_title', {
    className: 'font-rpg-title text-[18px] text-[#fff5db] mt-1 mb-0',
    text: 'OPTIONS',
  });
  const doneBtnCtrl = resolveUiElementOverride(screenNode, 'el_options_btn_done', {
    className: 'rpg-btn rpg-btn-gold px-4 py-2 text-[11px] whitespace-nowrap shrink-0',
    text: 'Done',
    signal: 'close_pressed',
    defaultAction: onClose,
  });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0c0910]/80 p-4 overflow-y-auto"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        data-gamepad-scope="options"
        data-gamepad-listening={listeningAction || listeningGamepadAction ? 'true' : undefined}
        className="rpg-window w-[820px] max-w-[96vw] max-h-[92vh] p-5 flex flex-col"
      >
        <div className="menu-sticky-header shrink-0 sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3">
          <div>
            <p className="text-[10px] tracking-widest text-[#c7a76b] m-0">
              THEME · AUDIO · LAYOUT · KEYBOARD · JOYSTICK
            </p>
            {titleCtrl.visible && <h2 className={titleCtrl.className}>{titleCtrl.text}</h2>}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleThemeIcon}
              data-gamepad-focusable="true"
              aria-label={
                resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
              }
              title={resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="rpg-btn px-2.5 py-2 text-[11px] inline-flex items-center justify-center shrink-0"
            >
              {resolvedTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
            >
              Reset Defaults
            </button>
            {doneBtnCtrl.visible && (
              <button
                type="button"
                onClick={doneBtnCtrl.onClick}
                data-gamepad-default="true"
                data-gamepad-back="true"
                className={doneBtnCtrl.className}
              >
                {doneBtnCtrl.text}
              </button>
            )}
          </div>
        </div>
        <CustomUiElements screen={screenNode} />

        <div className="flex-1 min-h-0 overflow-y-auto pt-3.5 pr-1">
          {/* Audio & Corner Layout Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Audio Volume Bars & Mute */}
            <div className="rpg-well p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between border-b border-[#4d3c2b] pb-1.5">
                <span className="text-[11px] font-bold text-[#e4ba67]">Sound &amp; Volume</span>
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !optionsPrefs.muted;
                    onUpdateOptions({ ...optionsPrefs, muted: nextMuted });
                    if (!nextMuted) sfx.uiConfirm();
                  }}
                  className={`rpg-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] whitespace-nowrap shrink-0 ${
                    !optionsPrefs.muted ? 'rpg-btn-gold' : ''
                  }`}
                >
                  {soundIconSrc && (
                    <img src={soundIconSrc} alt="" className="pixel-img w-3.5 h-3.5" />
                  )}
                  <span>{optionsPrefs.muted ? 'Audio: Muted' : 'Audio: On'}</span>
                </button>
              </div>

              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-[#e6dccb]">Master Volume</span>
                  <span className="font-rpg-num text-[#fde08a]">
                    {Math.round(optionsPrefs.masterVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(optionsPrefs.masterVolume * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    onUpdateOptions({ ...optionsPrefs, masterVolume: val });
                  }}
                  onMouseUp={() => sfx.uiConfirm()}
                  onTouchEnd={() => sfx.uiConfirm()}
                  aria-label="Master Volume"
                  className="rpg-slider"
                />
              </div>

              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-[#e6dccb]">SFX Volume</span>
                  <span className="font-rpg-num text-[#fde08a]">
                    {Math.round(optionsPrefs.sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(optionsPrefs.sfxVolume * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    onUpdateOptions({ ...optionsPrefs, sfxVolume: val });
                  }}
                  onMouseUp={() => sfx.uiConfirm()}
                  onTouchEnd={() => sfx.uiConfirm()}
                  aria-label="SFX Volume"
                  className="rpg-slider"
                />
              </div>

              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-[#e6dccb]">Music Volume</span>
                  <span className="font-rpg-num text-[#fde08a]">
                    {Math.round(optionsPrefs.musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(optionsPrefs.musicVolume * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    onUpdateOptions({ ...optionsPrefs, musicVolume: val });
                  }}
                  onMouseUp={() => sfx.uiConfirm()}
                  onTouchEnd={() => sfx.uiConfirm()}
                  aria-label="Music Volume"
                  className="rpg-slider"
                />
              </div>
            </div>

            {/* Top & Bottom HUD Corner Layout + Gameplay Toggles */}
            <div className="rpg-well p-3 flex flex-col justify-between gap-2">
              <div className="border-b border-[#4d3c2b] pb-1.5">
                <span className="text-[11px] font-bold text-[#e4ba67]">
                  Interface &amp; Gameplay
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-1.5">
                <div className="text-[11px] min-w-0">
                  <div className="text-[#c7a76b] text-[10px]">Interface Theme</div>
                  <div className="text-[#fde08a] font-bold truncate">
                    {optionsPrefs.uiTheme === 'light'
                      ? 'Light Mode'
                      : optionsPrefs.uiTheme === 'dark'
                        ? 'Dark Mode'
                        : 'Match System'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Interface Theme">
                  {(
                    [
                      { mode: 'system', label: 'Auto', Icon: Monitor },
                      { mode: 'light', label: 'Light', Icon: Sun },
                      { mode: 'dark', label: 'Dark', Icon: Moon },
                    ] as const
                  ).map(({ mode, label, Icon }) => {
                    const active = (optionsPrefs.uiTheme ?? 'system') === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        data-gamepad-focusable="true"
                        onClick={() => {
                          onUpdateOptions({ ...optionsPrefs, uiTheme: mode as UiThemeMode });
                          sfx.uiConfirm();
                        }}
                        className={`rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                          active ? 'rpg-btn-gold' : ''
                        }`}
                      >
                        <Icon size={11} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-1.5">
                <div className="text-[11px] min-w-0">
                  <div className="text-[#c7a76b] text-[10px]">Top Row</div>
                  <div className="text-[#fde08a] font-bold truncate">
                    {optionsPrefs.topSwapped
                      ? 'Minimap Left · Status Right'
                      : 'Status Left · Minimap Right'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateOptions({
                      ...optionsPrefs,
                      topSwapped: !optionsPrefs.topSwapped,
                    });
                    sfx.uiConfirm();
                  }}
                  className="rpg-btn rpg-btn-gold px-3 py-1.5 text-[10px] whitespace-nowrap shrink-0"
                >
                  Swap Top
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-1.5">
                <div className="text-[11px] min-w-0">
                  <div className="text-[#c7a76b] text-[10px]">Bottom Row</div>
                  <div className="text-[#fde08a] font-bold truncate">
                    {optionsPrefs.bottomSwapped
                      ? 'Controls Left · Skills Right'
                      : 'Skills Left · Controls Right'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateOptions({
                      ...optionsPrefs,
                      bottomSwapped: !optionsPrefs.bottomSwapped,
                    });
                    sfx.uiConfirm();
                  }}
                  className="rpg-btn rpg-btn-gold px-3 py-1.5 text-[10px] whitespace-nowrap shrink-0"
                >
                  Swap Bottom
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-1.5">
                <div className="text-[11px] min-w-0">
                  <div className="text-[#c7a76b] text-[10px]">3rd Skill (Trap / Buff / Summon)</div>
                  <div className="text-[#fde08a] font-bold truncate">
                    Autocast: {optionsPrefs.autoCastE ? 'Enabled' : 'Disabled'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateOptions({
                      ...optionsPrefs,
                      autoCastE: !optionsPrefs.autoCastE,
                    });
                    sfx.uiConfirm();
                  }}
                  className={`rpg-btn px-3 py-1.5 text-[10px] whitespace-nowrap shrink-0 ${
                    optionsPrefs.autoCastE ? 'rpg-btn-gold' : ''
                  }`}
                >
                  {optionsPrefs.autoCastE ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex flex-col gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2">
                <div>
                  <div className="flex justify-between items-center text-[10px] mb-1">
                    <span className="text-[#c7a76b]">Frame Rate Limit</span>
                    <span className="font-rpg-num text-[#fde08a]">
                      {optionsPrefs.vsync ? 'Screen Refresh' : `${optionsPrefs.maxFps} FPS`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={144}
                    step={1}
                    value={optionsPrefs.maxFps}
                    disabled={optionsPrefs.vsync}
                    onChange={(e) => {
                      onUpdateOptions({ ...optionsPrefs, maxFps: Number(e.target.value) });
                    }}
                    aria-label="Frame Rate Limit"
                    className="rpg-slider"
                  />
                </div>

                <label className="flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                  <span className="text-[#e6dccb] font-bold">VSync (match screen refresh)</span>
                  <input
                    type="checkbox"
                    checked={optionsPrefs.vsync}
                    onChange={(e) => {
                      onUpdateOptions({ ...optionsPrefs, vsync: e.target.checked });
                      sfx.uiConfirm();
                    }}
                    className="rpg-checkbox shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                  <span className="text-[#e6dccb] font-bold">Show FPS below minimap</span>
                  <input
                    type="checkbox"
                    checked={optionsPrefs.showFps}
                    onChange={(e) => {
                      onUpdateOptions({ ...optionsPrefs, showFps: e.target.checked });
                      sfx.uiConfirm();
                    }}
                    className="rpg-checkbox shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                  <span className="text-[#e6dccb] font-bold">Fullscreen</span>
                  <input
                    type="checkbox"
                    checked={optionsPrefs.fullscreen}
                    onChange={(e) => {
                      onUpdateOptions({ ...optionsPrefs, fullscreen: e.target.checked });
                      sfx.uiConfirm();
                    }}
                    className="rpg-checkbox shrink-0"
                  />
                </label>
                {fullscreenError && (
                  <p className="m-0 text-[9px] text-[#ef9a9a]">{fullscreenError}</p>
                )}

                <label className="flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                  <span className="text-[#e6dccb] font-bold">Camera Pan Movement</span>
                  <input
                    type="checkbox"
                    checked={optionsPrefs.cameraPanEnabled}
                    onChange={(e) => {
                      onUpdateOptions({
                        ...optionsPrefs,
                        cameraPanEnabled: e.target.checked,
                      });
                      sfx.uiConfirm();
                    }}
                    className="rpg-checkbox shrink-0"
                  />
                </label>

                <div>
                  <div className="flex justify-between items-center text-[10px] mb-1">
                    <span className="text-[#c7a76b]">Camera Pan Distance</span>
                    <span className="font-rpg-num text-[#fde08a]">
                      {Math.round(optionsPrefs.cameraPanAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={200}
                    step={25}
                    disabled={!optionsPrefs.cameraPanEnabled}
                    value={Math.round(optionsPrefs.cameraPanAmount * 100)}
                    onChange={(e) => {
                      const val = Number(e.target.value) / 100;
                      onUpdateOptions({ ...optionsPrefs, cameraPanAmount: val });
                    }}
                    aria-label="Camera Pan Distance"
                    className="rpg-slider"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Joystick / Gamepad Settings */}
          <div className="rpg-well p-3 mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#4d3c2b] pb-1.5 mb-2.5">
              <span className="text-[11px] font-bold text-[#e4ba67]">
                Joystick &amp; Gamepad
              </span>
              <div className="flex items-center gap-1.5 text-[10px] min-w-0">
                <span
                  className={`inline-block w-2 h-2 shrink-0 ${
                    connectedGamepads.length > 0 ? 'bg-[#4ade80]' : 'bg-[#736478]'
                  }`}
                />
                <span className="text-[#d4c3a2] truncate max-w-[440px]">
                  {connectedGamepads.length > 0
                    ? `Connected: ${connectedGamepads.join(', ')}`
                    : 'No controller detected — plug in gamepad or enable Virtual Simulator'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
              <label className="flex items-center justify-between gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2 cursor-pointer text-[11px]">
                <span className="text-[#e6dccb] font-bold">Enable Joystick</span>
                <input
                  type="checkbox"
                  checked={optionsPrefs.gamepadEnabled}
                  onChange={(e) => {
                    onUpdateOptions({ ...optionsPrefs, gamepadEnabled: e.target.checked });
                    sfx.uiConfirm();
                  }}
                  className="rpg-checkbox shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2 cursor-pointer text-[11px]">
                <span className="text-[#e6dccb] font-bold">Virtual Simulator</span>
                <input
                  type="checkbox"
                  checked={optionsPrefs.gamepadSimulator}
                  onChange={(e) => {
                    onUpdateOptions({ ...optionsPrefs, gamepadSimulator: e.target.checked });
                    sfx.uiConfirm();
                  }}
                  className="rpg-checkbox shrink-0"
                />
              </label>

              <div className="bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-1.5">
                <div className="flex justify-between items-center text-[10px] mb-1">
                  <span className="text-[#c7a76b]">Stick Deadzone</span>
                  <span className="font-rpg-num text-[#fde08a]">
                    {Math.round(optionsPrefs.gamepadDeadzone * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={45}
                  step={5}
                  value={Math.round(optionsPrefs.gamepadDeadzone * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    onUpdateOptions({ ...optionsPrefs, gamepadDeadzone: val });
                  }}
                  aria-label="Analog Stick Deadzone"
                  className="rpg-slider"
                />
              </div>
            </div>

            <p className="mt-2 mb-0 text-[10px] text-[#b7ab9a]">
              Left Stick or D-Pad moves your hero. Right Stick aims abilities and pans the camera.
            </p>
          </div>

          {/* Custom Map Options */}
          {customOptionDefs && customOptionDefs.length > 0 && (
            <div className="rpg-well mt-3 p-3 flex flex-col gap-2">
              <div className="text-[11px] font-bold text-[#e4ba67] border-b border-[#4d3c2b] pb-1.5">
                Map Options
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {customOptionDefs.map((opt) => {
                  const rawVal =
                    customOptionValues && Object.prototype.hasOwnProperty.call(customOptionValues, opt.id)
                      ? customOptionValues[opt.id]
                      : opt.defaultValue;
                  if (opt.type === 'boolean') {
                    const checked = Boolean(rawVal);
                    return (
                      <div
                        key={opt.id}
                        className="bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2 flex flex-col gap-1"
                      >
                        <label className="flex items-center justify-between gap-2 text-[11px] text-[#e6dccb] cursor-pointer">
                          <span className="font-semibold truncate">{opt.label || opt.id}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => onUpdateCustomOption?.(opt.id, e.target.checked)}
                            className="accent-[#e4ba67] shrink-0"
                          />
                        </label>
                        {opt.description && (
                          <span className="text-[9.5px] text-[#b7ab9a]">{opt.description}</span>
                        )}
                      </div>
                    );
                  }
                  if (opt.type === 'number') {
                    const min = typeof opt.min === 'number' ? opt.min : 0;
                    const max = typeof opt.max === 'number' ? opt.max : 10;
                    const step = typeof opt.step === 'number' && opt.step > 0 ? opt.step : 1;
                    const num = Number.isFinite(Number(rawVal)) ? Number(rawVal) : Number(opt.defaultValue) || min;
                    return (
                      <div
                        key={opt.id}
                        className="bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2 flex flex-col gap-1"
                      >
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-[#e6dccb] font-semibold truncate">
                            {opt.label || opt.id}
                          </span>
                          <span className="font-rpg-num text-[#fde08a] shrink-0">{num}</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={num}
                          onChange={(e) => onUpdateCustomOption?.(opt.id, Number(e.target.value))}
                          aria-label={opt.label || opt.id}
                          className="rpg-slider"
                        />
                        {opt.description && (
                          <span className="text-[9.5px] text-[#b7ab9a]">{opt.description}</span>
                        )}
                      </div>
                    );
                  }
                  const choices = Array.isArray(opt.choices) ? opt.choices : [];
                  return (
                    <div
                      key={opt.id}
                      className="bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#e6dccb] font-semibold truncate">
                          {opt.label || opt.id}
                        </span>
                        <select
                          value={String(rawVal ?? choices[0] ?? '')}
                          onChange={(e) => onUpdateCustomOption?.(opt.id, e.target.value)}
                          className="rpg-well px-1.5 py-0.5 text-[10.5px] text-[#ffe9b3] shrink-0"
                        >
                          {choices.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      {opt.description && (
                        <span className="text-[9.5px] text-[#b7ab9a]">{opt.description}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Input hint bar */}
          <div className="rpg-well mt-3 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#d4c3a2]">
              {listeningAction
                ? 'Press any key to assign (Esc to cancel)…'
                : listeningGamepadAction
                  ? 'Press any button on your controller or Virtual Simulator (Esc to cancel)…'
                  : 'Click any key or controller button below to rebind.'}
            </span>
            {notice && <span className="text-[#fde08a]">{notice}</span>}
          </div>

          {/* Keyboard Controls */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
            {GROUPS.map((group) => {
              const items = KEYBINDING_LIST.filter((m) => m.group === group);
              return (
                <div key={group} className="rpg-well p-3">
                  <div className="text-[11px] font-bold text-[#e4ba67] border-b border-[#4d3c2b] pb-1.5 mb-2">
                    Keyboard · {group}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {items.map((meta) => {
                      const isListening = listeningAction === meta.action;
                      return (
                        <div
                          key={meta.action}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-[#e6dccb] truncate">{meta.label}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice('');
                              setListeningGamepadAction(null);
                              setListeningAction(isListening ? null : meta.action);
                            }}
                            className={`rpg-btn min-w-[82px] px-2 py-1 text-[11px] font-rpg-num whitespace-nowrap shrink-0 ${
                              isListening ? 'rpg-btn-gold' : ''
                            }`}
                          >
                            {isListening ? 'Press…' : formatKeyLabel(keyBindings[meta.action])}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gamepad Button Map */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
            {GAMEPAD_GROUPS.map((group) => {
              const items = GAMEPAD_BINDING_LIST.filter((m) => m.group === group);
              return (
                <div key={group} className="rpg-well p-3">
                  <div className="text-[11px] font-bold text-[#e4ba67] border-b border-[#4d3c2b] pb-1.5 mb-2">
                    Gamepad Map · {group}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {items.map((meta) => {
                      const isListening = listeningGamepadAction === meta.action;
                      return (
                        <div
                          key={meta.action}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-[#e6dccb] truncate">{meta.label}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice('');
                              setListeningAction(null);
                              setListeningGamepadAction(isListening ? null : meta.action);
                            }}
                            className={`rpg-btn min-w-[116px] px-2 py-1 text-[11px] font-rpg-num whitespace-nowrap shrink-0 ${
                              isListening ? 'rpg-btn-gold' : ''
                            }`}
                          >
                            {isListening
                              ? 'Press Btn…'
                              : formatGamepadButton(gamepadBindings[meta.action])}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
