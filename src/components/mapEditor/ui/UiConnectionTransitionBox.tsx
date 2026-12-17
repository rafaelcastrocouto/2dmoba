import React from 'react';
import { Eye, Sparkles } from 'lucide-react';
import {
  cloneUiScreenTransition,
  createDefaultTransitionConfig,
  createFadeToBlackTransition,
  describeUiScreenTransition,
  normalizeUiScreenTransition,
  UI_TRANSITION_EASINGS,
  UI_TRANSITION_TYPES,
  UiDiagonalSlideMode,
  UiIrisShape,
  UiScreenTransitionConfig,
  UiScreenTransitionType,
  UiShutterOrientation,
  UiShutterStyle,
  UiSignalConnection,
  UiTransitionDirection,
  UiTransitionEasing,
} from '../../../game/uiFlow';
import { screenTransitionBus } from '../../../game/screenTransition';

interface UiConnectionTransitionBoxProps {
  connection: UiSignalConnection;
  sourceLabel?: string;
  targetLabel?: string;
  onUpdateConnection: (
    connId: string,
    updater: (cur: UiSignalConnection) => UiSignalConnection
  ) => void;
}

export const UiConnectionTransitionBox: React.FC<UiConnectionTransitionBoxProps> = ({
  connection,
  sourceLabel,
  targetLabel,
  onUpdateConnection,
}) => {
  const current: UiScreenTransitionConfig =
    cloneUiScreenTransition(connection.transition) ?? {
      type: 'none',
      durationMs: 0,
      easing: 'linear',
    };

  const setTransition = (next: UiScreenTransitionConfig) => {
    const normalized = normalizeUiScreenTransition(next) ?? next;
    onUpdateConnection(connection.id, (c) => ({
      ...c,
      transition: normalized,
    }));
  };

  const patchTransition = (patch: Partial<UiScreenTransitionConfig>) => {
    setTransition({
      ...current,
      ...patch,
    });
  };

  const handleTypeChange = (nextType: UiScreenTransitionType) => {
    const nextDefault = createDefaultTransitionConfig(nextType);
    if (current.type !== 'none' && nextType !== 'none') {
      nextDefault.durationMs = current.durationMs || nextDefault.durationMs;
      nextDefault.easing = current.easing;
    }
    setTransition(nextDefault);
  };

  const handlePreview = () => {
    screenTransitionBus.preview(current, {
      sourceLabel: sourceLabel || connection.sourceId,
      targetLabel: targetLabel || connection.targetId,
    });
  };

  const isFadeToBlackActive =
    current.type === 'dip' && (current.color ?? '').toLowerCase() === '#000000';

  return (
    <div
      className="rpg-well p-2 flex flex-col gap-2 text-[10px]"
      data-testid="ui-connection-transition-box"
    >
      <div className="flex items-center justify-between gap-1.5 border-b border-[#3b2d22] pb-1.5">
        <div className="min-w-0 flex items-center gap-1">
          <Sparkles size={11} className="text-[#fde68a] shrink-0" />
          <div className="min-w-0">
            <div className="text-[10.5px] text-[#fde68a] font-semibold truncate">
              Screen Transition
            </div>
            <div className="text-[8px] text-[#c7baaa] truncate">
              {describeUiScreenTransition(current)}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setTransition(createFadeToBlackTransition(650))}
            title="Apply Fade to Black preset"
            className={`rpg-btn px-1.5 py-0.5 text-[8px] ${
              isFadeToBlackActive ? 'rpg-btn-active' : ''
            }`}
          >
            Fade Black
          </button>
          <button
            type="button"
            onClick={handlePreview}
            title="Preview transition effect"
            className="rpg-btn rpg-btn-gold px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Eye size={9} />
            Preview
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[78px_1fr] items-center gap-x-2 gap-y-1.5 text-[9px] text-[#d4c3a2]">
        <span>Effect</span>
        <select
          aria-label="Transition type"
          value={current.type}
          onChange={(e) => handleTypeChange(e.target.value as UiScreenTransitionType)}
          className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
        >
          {UI_TRANSITION_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>

        {current.type !== 'none' && (
          <>
            <span>Duration</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="range"
                min={100}
                max={2500}
                step={50}
                value={current.durationMs}
                onChange={(e) => patchTransition({ durationMs: Number(e.target.value) })}
                aria-label="Transition duration slider"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <input
                type="number"
                min={80}
                max={5000}
                step={50}
                value={current.durationMs}
                onChange={(e) =>
                  patchTransition({ durationMs: Math.max(80, Number(e.target.value) || 400) })
                }
                aria-label="Transition duration ms"
                className="rpg-well w-14 px-1 py-0.5 font-rpg-num text-right text-[9px] text-[#ffe9b3]"
              />
            </div>

            <span>Easing</span>
            <select
              aria-label="Transition easing"
              value={current.easing}
              onChange={(e) => patchTransition({ easing: e.target.value as UiTransitionEasing })}
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              {UI_TRANSITION_EASINGS.map((es) => (
                <option key={es.id} value={es.id}>
                  {es.label}
                </option>
              ))}
            </select>
          </>
        )}

        {/* Dip to Color */}
        {current.type === 'dip' && (
          <>
            <span>Dip Color</span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={current.color || '#000000'}
                onChange={(e) => patchTransition({ color: e.target.value })}
                aria-label="Dip color picker"
                className="w-6 h-5 rounded border border-[#4d3c2b] bg-transparent cursor-pointer shrink-0"
              />
              <input
                type="text"
                value={current.color || '#000000'}
                onChange={(e) => patchTransition({ color: e.target.value })}
                aria-label="Dip color hex"
                className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
              />
            </div>

            <span>Hold (%)</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={0}
                max={50}
                step={5}
                value={Math.round((current.holdRatio ?? 0.15) * 100)}
                onChange={(e) => patchTransition({ holdRatio: Number(e.target.value) / 100 })}
                aria-label="Dip hold percentage"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                {Math.round((current.holdRatio ?? 0.15) * 100)}%
              </span>
            </div>
          </>
        )}

        {/* Bar Wipe */}
        {current.type === 'bar_wipe' && (
          <>
            <span>Direction</span>
            <select
              aria-label="Bar wipe direction"
              value={current.direction ?? 'right'}
              onChange={(e) =>
                patchTransition({ direction: e.target.value as UiTransitionDirection })
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              <option value="right">Left → Right</option>
              <option value="left">Right → Left</option>
              <option value="down">Top → Bottom</option>
              <option value="up">Bottom → Top</option>
            </select>

            <span>Bars</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={2}
                max={24}
                step={1}
                value={current.barCount ?? 8}
                onChange={(e) => patchTransition({ barCount: Number(e.target.value) })}
                aria-label="Bar count"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-7 text-right text-[#ffe9b3]">
                {current.barCount ?? 8}
              </span>
            </div>

            <span>Stagger</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={Math.round((current.stagger ?? 0.45) * 100)}
                onChange={(e) => patchTransition({ stagger: Number(e.target.value) / 100 })}
                aria-label="Bar stagger percentage"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                {Math.round((current.stagger ?? 0.45) * 100)}%
              </span>
            </div>

            <span>2-Phase</span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 text-[#ffe9b3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(current.twoPhase)}
                  onChange={(e) => patchTransition({ twoPhase: e.target.checked })}
                  className="accent-[#e6b85f]"
                />
                Cover &amp; Open
              </label>
              {current.twoPhase && (
                <input
                  type="color"
                  value={current.color || '#000000'}
                  onChange={(e) => patchTransition({ color: e.target.value })}
                  aria-label="Bar wipe cover color"
                  className="w-6 h-5 rounded border border-[#4d3c2b] bg-transparent cursor-pointer shrink-0"
                />
              )}
            </div>
          </>
        )}

        {/* Diagonal Slide */}
        {current.type === 'diagonal_slide' && (
          <>
            <span>Motion</span>
            <select
              aria-label="Diagonal slide mode"
              value={current.slideMode ?? 'slide'}
              onChange={(e) =>
                patchTransition({ slideMode: e.target.value as UiDiagonalSlideMode })
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              <option value="slide">Slide Out</option>
              <option value="push">Push Screen</option>
              <option value="wipe">Diagonal Wipe</option>
            </select>

            <span>Angle (°)</span>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="range"
                  min={0}
                  max={359}
                  step={5}
                  value={current.angleDeg ?? 35}
                  onChange={(e) => patchTransition({ angleDeg: Number(e.target.value) })}
                  aria-label="Diagonal angle degrees"
                  className="flex-1 min-w-0 accent-[#e6b85f]"
                />
                <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                  {current.angleDeg ?? 35}°
                </span>
              </div>
              <div className="flex gap-1">
                {[35, 45, 135, 225, 315].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => patchTransition({ angleDeg: deg })}
                    className={`rpg-btn px-1 py-0.5 text-[7.5px] font-rpg-num ${
                      (current.angleDeg ?? 35) === deg ? 'rpg-btn-active' : ''
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            {current.slideMode === 'wipe' && (
              <>
                <span>Feather</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={1}
                    value={Math.round((current.feather ?? 0.03) * 100)}
                    onChange={(e) => patchTransition({ feather: Number(e.target.value) / 100 })}
                    aria-label="Diagonal wipe feather"
                    className="flex-1 min-w-0 accent-[#e6b85f]"
                  />
                  <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                    {Math.round((current.feather ?? 0.03) * 100)}%
                  </span>
                </div>
              </>
            )}
          </>
        )}

        {/* Shutters */}
        {current.type === 'shutter' && (
          <>
            <span>Style</span>
            <select
              aria-label="Shutter style"
              value={current.shutterStyle ?? 'blinds'}
              onChange={(e) =>
                patchTransition({ shutterStyle: e.target.value as UiShutterStyle })
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              <option value="blinds">Slatted Blinds</option>
              <option value="curtain">Stage Curtains</option>
            </select>

            <span>Axis</span>
            <select
              aria-label="Shutter orientation"
              value={current.orientation ?? 'horizontal'}
              onChange={(e) =>
                patchTransition({ orientation: e.target.value as UiShutterOrientation })
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              <option value="horizontal">Horizontal</option>
              <option value="vertical">Vertical</option>
            </select>

            <span>Slats</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={2}
                max={24}
                step={1}
                value={current.slatCount ?? 10}
                onChange={(e) => patchTransition({ slatCount: Number(e.target.value) })}
                aria-label="Shutter slat count"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-7 text-right text-[#ffe9b3]">
                {current.slatCount ?? 10}
              </span>
            </div>

            <span>2-Phase</span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 text-[#ffe9b3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(current.twoPhase)}
                  onChange={(e) => patchTransition({ twoPhase: e.target.checked })}
                  className="accent-[#e6b85f]"
                />
                Close &amp; Open
              </label>
              {current.twoPhase && (
                <input
                  type="color"
                  value={current.color || '#0d0914'}
                  onChange={(e) => patchTransition({ color: e.target.value })}
                  aria-label="Shutter blade color"
                  className="w-6 h-5 rounded border border-[#4d3c2b] bg-transparent cursor-pointer shrink-0"
                />
              )}
            </div>
          </>
        )}

        {/* Iris Mask */}
        {current.type === 'iris_mask' && (
          <>
            <span>Shape</span>
            <select
              aria-label="Iris shape"
              value={current.irisShape ?? 'circle'}
              onChange={(e) => patchTransition({ irisShape: e.target.value as UiIrisShape })}
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              <option value="circle">Circle</option>
              <option value="diamond">Diamond</option>
              <option value="box">Rectangle</option>
            </select>

            <span>Center X/Y</span>
            <div className="grid grid-cols-2 gap-1">
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={Math.round((current.centerX ?? 0.5) * 100)}
                onChange={(e) => patchTransition({ centerX: Number(e.target.value) / 100 })}
                aria-label="Iris center X percent"
                className="rpg-well px-1 py-0.5 font-rpg-num text-right text-[9px] text-[#ffe9b3]"
              />
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={Math.round((current.centerY ?? 0.5) * 100)}
                onChange={(e) => patchTransition({ centerY: Number(e.target.value) / 100 })}
                aria-label="Iris center Y percent"
                className="rpg-well px-1 py-0.5 font-rpg-num text-right text-[9px] text-[#ffe9b3]"
              />
            </div>

            <span>Feather</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={0}
                max={35}
                step={1}
                value={Math.round((current.feather ?? 0.06) * 100)}
                onChange={(e) => patchTransition({ feather: Number(e.target.value) / 100 })}
                aria-label="Iris feather percent"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                {Math.round((current.feather ?? 0.06) * 100)}%
              </span>
            </div>

            <span>2-Phase</span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 text-[#ffe9b3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(current.twoPhase)}
                  onChange={(e) => patchTransition({ twoPhase: e.target.checked })}
                  className="accent-[#e6b85f]"
                />
                Close &amp; Open
              </label>
              {current.twoPhase && (
                <input
                  type="color"
                  value={current.color || '#000000'}
                  onChange={(e) => patchTransition({ color: e.target.value })}
                  aria-label="Iris matte color"
                  className="w-6 h-5 rounded border border-[#4d3c2b] bg-transparent cursor-pointer shrink-0"
                />
              )}
            </div>
          </>
        )}

        {/* Noise Alpha Dissolve */}
        {current.type === 'noise_dissolve' && (
          <>
            <span>Grain (px)</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={4}
                max={64}
                step={2}
                value={current.noiseScale ?? 16}
                onChange={(e) => patchTransition({ noiseScale: Number(e.target.value) })}
                aria-label="Noise scale"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                {current.noiseScale ?? 16}
              </span>
            </div>

            <span>Softness</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={2}
                max={45}
                step={1}
                value={Math.round((current.softness ?? 0.18) * 100)}
                onChange={(e) => patchTransition({ softness: Number(e.target.value) / 100 })}
                aria-label="Noise softness percent"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                {Math.round((current.softness ?? 0.18) * 100)}%
              </span>
            </div>

            <span>Seed</span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={999999}
                value={current.seed ?? 1337}
                onChange={(e) =>
                  patchTransition({ seed: Math.max(1, Number(e.target.value) || 1) })
                }
                aria-label="Noise seed"
                className="rpg-well flex-1 min-w-0 px-1 py-0.5 font-rpg-num text-right text-[9px] text-[#ffe9b3]"
              />
              <button
                type="button"
                onClick={() =>
                  patchTransition({ seed: Math.floor(100 + Math.random() * 8999) })
                }
                className="rpg-btn px-1.5 py-0.5 text-[8px] shrink-0"
              >
                Rand
              </button>
            </div>

            <span>Edge Glow</span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 text-[#ffe9b3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(current.color)}
                  onChange={(e) =>
                    patchTransition({ color: e.target.checked ? '#f5c56b' : '' })
                  }
                  className="accent-[#e6b85f]"
                />
                Tint
              </label>
              {current.color && (
                <input
                  type="color"
                  value={current.color}
                  onChange={(e) => patchTransition({ color: e.target.value })}
                  aria-label="Dissolve edge glow color"
                  className="w-6 h-5 rounded border border-[#4d3c2b] bg-transparent cursor-pointer shrink-0"
                />
              )}
            </div>
          </>
        )}

        {/* Pixelation */}
        {current.type === 'pixelation' && (
          <>
            <span>Block (px)</span>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={8}
                max={96}
                step={4}
                value={current.maxPixelSize ?? 48}
                onChange={(e) => patchTransition({ maxPixelSize: Number(e.target.value) })}
                aria-label="Max pixel block size"
                className="flex-1 min-w-0 accent-[#e6b85f]"
              />
              <span className="font-rpg-num w-9 text-right text-[#ffe9b3]">
                {current.maxPixelSize ?? 48}px
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
