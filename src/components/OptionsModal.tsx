import React, { useEffect, useState } from 'react';
import {
  DEFAULT_KEYBINDINGS,
  DEFAULT_OPTIONS_PREFS,
  formatKeyLabel,
  KEYBINDING_LIST,
  KeyBindingMeta,
  UserOptionsPrefs,
} from '../game/keybindings';
import { sfx } from '../game/sound';
import { getSpriteDataUrl } from '../game/sprites';
import { BindableAction, KeyBindings } from '../game/types';

interface OptionsModalProps {
  keyBindings: KeyBindings;
  optionsPrefs: UserOptionsPrefs;
  fullscreenError: string;
  onUpdateBindings: (next: KeyBindings) => void;
  onUpdateOptions: (next: UserOptionsPrefs) => void;
  onClose: () => void;
}

const GROUPS: KeyBindingMeta['group'][] = [
  'Character Movement',
  'Combat & Abilities',
  'Interface',
];

export const OptionsModal: React.FC<OptionsModalProps> = ({
  keyBindings,
  optionsPrefs,
  fullscreenError,
  onUpdateBindings,
  onUpdateOptions,
  onClose,
}) => {
  const [listeningAction, setListeningAction] = useState<BindableAction | null>(null);
  const [notice, setNotice] = useState<string>('');

  const soundIconSrc = getSpriteDataUrl(
    optionsPrefs.muted ? 'ui_icon_sound_off' : 'ui_icon_sound_on'
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();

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
      setListeningAction(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningAction, keyBindings, onUpdateBindings, onClose]);

  const handleReset = () => {
    setListeningAction(null);
    onUpdateBindings({ ...DEFAULT_KEYBINDINGS });
    onUpdateOptions({ ...DEFAULT_OPTIONS_PREFS });
    setNotice('Restored default options and keybindings.');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0c0910]/80 p-4 overflow-y-auto"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="rpg-window w-[820px] max-w-[96vw] max-h-[92vh] p-5 flex flex-col">
        <div className="menu-sticky-header shrink-0 sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3">
          <div>
            <p className="text-[10px] tracking-widest text-[#c7a76b] m-0">
              AUDIO · LAYOUT · INPUT
            </p>
            <h2
              className="font-rpg-title text-[18px] text-[#fff5db] mt-1 mb-0"
            >
              OPTIONS
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rpg-btn rpg-btn-gold px-4 py-2 text-[11px] whitespace-nowrap shrink-0"
            >
              Done
            </button>
          </div>
        </div>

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
                <span>{optionsPrefs.muted ? 'SFX: Muted' : 'SFX: On'}</span>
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
                <span className="font-rpg-num text-[#b7ab9a] text-[10px]">Coming Soon</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={50}
                disabled
                aria-label="Music Volume (Coming Soon)"
                className="rpg-slider"
              />
            </div>
          </div>

          {/* Top & Bottom HUD Corner Layout + Gameplay Toggles */}
          <div className="rpg-well p-3 flex flex-col justify-between gap-2">
            <div className="border-b border-[#4d3c2b] pb-1.5">
              <span className="text-[11px] font-bold text-[#e4ba67]">
                HUD &amp; Gameplay
              </span>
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

        {/* Keybind hint bar */}
        <div className="rpg-well mt-3 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[#d4c3a2]">
            {listeningAction
              ? 'Press any key to assign (Esc to cancel)…'
              : 'Click any key button to rebind. Mouse movement or touch gently pans camera.'}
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
                  {group}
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
        </div>
      </div>
    </div>
  );
};
