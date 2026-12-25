import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Film,
  Grid,
  Magnet,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { SpriteCollectionManifest, SpriteSheetEntry } from '../../../game/atlas';
import type {
  FrameAnimationTrack,
  FrameKeyframe,
  FrameLoopMode,
  MapAudioSample,
  MapFrameAnimation,
} from '../../../game/constants';
import {
  BUILTIN_FRAME_AUDIO_KEYS,
  FRAME_TRACK_PROPERTY_META,
  GODOT_EASING_PRESETS,
  godotEase,
} from '../../../game/frameAnimations';
import { getSpriteDataUrl } from '../../../game/sprites';
import { SpritePickerControl } from '../shared/SpritePickerControl';

const LINKED_UNIT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'hero_heracles_blue_1', label: 'Heracles (Hero)' },
  { value: 'hero_artemis_blue_1', label: 'Artemis (Hero)' },
  { value: 'hero_hades_blue_1', label: 'Hades (Hero)' },
  { value: 'hero_dionysus_blue_1', label: 'Dionysus (Hero)' },
  { value: 'minion_melee_blue', label: 'Melee Minion' },
  { value: 'minion_ranged_blue', label: 'Ranged Minion' },
  { value: 'creep_wolf', label: 'Wolf Creep' },
  { value: 'creep_snake', label: 'Snake Creep' },
  { value: 'creep_lion', label: 'Lion Creep' },
];

export interface FrameAnimationsBoxProps {
  animations: MapFrameAnimation[];
  activeAnimationId: string;
  customSprites: Record<string, string>;
  onSelectAnimation: (animId: string) => void;
  onCreateAnimation: () => void;
  onDuplicateAnimation: (animId: string) => void;
  onDeleteAnimation: (animId: string) => void;
  onRestoreBuiltinIdleAttack: () => void;
}

export const FrameAnimationsBox: React.FC<FrameAnimationsBoxProps> = ({
  animations,
  activeAnimationId,
  customSprites,
  onSelectAnimation,
  onCreateAnimation,
  onDuplicateAnimation,
  onDeleteAnimation,
  onRestoreBuiltinIdleAttack,
}) => {
  return (
    <div className="space-y-1.5" data-gamepad-scope="frame-animations-list">
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={onCreateAnimation}
          className="rpg-btn rpg-btn-gold flex items-center gap-1 px-2 py-1 text-[9px]"
        >
          <Plus size={11} />
          <span>New Anim</span>
        </button>
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={onRestoreBuiltinIdleAttack}
          className="rpg-btn flex items-center gap-1 px-2 py-1 text-[9px]"
          title="Ensure built-in Idle & Attack animations for all units exist"
        >
          <RotateCcw size={11} />
          <span>Idle & Attack</span>
        </button>
      </div>

      <div className="max-h-[195px] space-y-1 overflow-y-auto pr-0.5">
        {animations.map((anim) => {
          const selected = anim.id === activeAnimationId;
          const firstSpriteKeyframe = anim.tracks
            .find((t) => t.property === 'sprite' && t.keyframes.length > 0)
            ?.keyframes.find((kf) => typeof kf.value === 'string' && kf.value.trim().length > 0)
            ?.value;
          const previewKey =
            (typeof firstSpriteKeyframe === 'string' ? firstSpriteKeyframe : undefined) ||
            anim.unitId ||
            'hero_heracles_blue_1';
          const thumb = customSprites[previewKey] || getSpriteDataUrl(previewKey);
          return (
            <div
              key={anim.id}
              className={`flex items-center gap-1.5 rounded border px-1.5 py-1 transition-colors ${
                selected
                  ? 'border-[#e4ba67] bg-[#34263a]'
                  : 'border-[#1a1218] bg-[#18111d] hover:bg-[#2b1f2e]'
              }`}
            >
              <button
                type="button"
                data-gamepad-focusable="true"
                onClick={() => onSelectAnimation(anim.id)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={anim.name}
                    className="pixel-img h-6 w-6 shrink-0 rounded border border-[#1a1218] bg-[#120f1a] object-contain"
                  />
                ) : (
                  <Film size={14} className="shrink-0 text-[#fae39c]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10px] font-bold text-[#f5ebd1]">{anim.name}</div>
                  <div className="truncate text-[8px] text-[#c5b593]">
                    {anim.duration.toFixed(2)}s · {anim.tracks.length} tracks ·{' '}
                    {anim.loopMode === 'pingpong'
                      ? 'Ping-Pong'
                      : anim.loopMode === 'linear'
                        ? 'Loop'
                        : 'Once'}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onDuplicateAnimation(anim.id)}
                className="rounded p-1 text-[#c5b593] hover:text-[#fae39c]"
                title="Duplicate animation"
              >
                <Copy size={11} />
              </button>
              <button
                type="button"
                disabled={animations.length <= 1}
                onClick={() => onDeleteAnimation(anim.id)}
                className="rounded p-1 text-[#c5b593] hover:text-red-400 disabled:opacity-35"
                title="Delete animation"
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export interface FramePropertiesSectionProps {
  animation: MapFrameAnimation | null;
  onUpdateAnimationMeta: (
    animId: string,
    patch: Partial<
      Pick<MapFrameAnimation, 'name' | 'unitId' | 'duration' | 'step' | 'fps' | 'loopMode' | 'autoplay'>
    >
  ) => void;
}

export const FramePropertiesSection: React.FC<FramePropertiesSectionProps> = ({
  animation,
  onUpdateAnimationMeta,
}) => {
  if (!animation) {
    return (
      <div className="text-[10px] text-[#c5b593]">
        Select an animation to edit its properties.
      </div>
    );
  }

  return (
    <div className="space-y-1.5 text-[10px]" data-gamepad-scope="frame-anim-properties">
      <div>
        <label className="mb-0.5 block text-[9px] text-[#c5b593]">Animation Name</label>
        <input
          type="text"
          value={animation.name}
          onChange={(e) => onUpdateAnimationMeta(animation.id, { name: e.target.value })}
          className="w-full rounded border border-[#1a1218] bg-[#18111d] px-2 py-1 text-[10px] text-[#f5ebd1]"
        />
      </div>

      <div>
        <label className="mb-0.5 block text-[9px] text-[#c5b593]">Linked Game Unit</label>
        <select
          value={animation.unitId ?? 'hero_heracles_blue_1'}
          onChange={(e) => onUpdateAnimationMeta(animation.id, { unitId: e.target.value })}
          className="w-full rounded border border-[#1a1218] bg-[#18111d] px-1.5 py-1 text-[10px] text-[#f5ebd1]"
        >
          {LINKED_UNIT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div>
          <label className="mb-0.5 block text-[9px] text-[#c5b593]">Length (s)</label>
          <input
            type="number"
            min={0.1}
            max={15}
            step={0.05}
            value={Number(animation.duration.toFixed(2))}
            onChange={(e) =>
              onUpdateAnimationMeta(animation.id, {
                duration: Math.max(0.1, Math.min(15, Number(e.target.value) || 0.5)),
              })
            }
            className="w-full rounded border border-[#1a1218] bg-[#18111d] px-1.5 py-1 text-[10px] text-[#f5ebd1]"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[9px] text-[#c5b593]">Loop Mode</label>
          <select
            value={animation.loopMode}
            onChange={(e) =>
              onUpdateAnimationMeta(animation.id, { loopMode: e.target.value as FrameLoopMode })
            }
            className="w-full rounded border border-[#1a1218] bg-[#18111d] px-1.5 py-1 text-[10px] text-[#f5ebd1]"
          >
            <option value="none">Once (None)</option>
            <option value="linear">Loop (Linear)</option>
            <option value="pingpong">Ping-Pong</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div>
          <label className="mb-0.5 block text-[9px] text-[#c5b593]">Snap Step (s)</label>
          <input
            type="number"
            min={0.01}
            max={1}
            step={0.01}
            value={Number(animation.step.toFixed(3))}
            onChange={(e) =>
              onUpdateAnimationMeta(animation.id, {
                step: Math.max(0.01, Math.min(1, Number(e.target.value) || 0.05)),
              })
            }
            className="w-full rounded border border-[#1a1218] bg-[#18111d] px-1.5 py-1 text-[10px] text-[#f5ebd1]"
          />
        </div>
        <label className="mt-4 flex cursor-pointer items-center gap-1.5 text-[10px] text-[#f5ebd1]">
          <input
            type="checkbox"
            checked={Boolean(animation.autoplay)}
            onChange={(e) => onUpdateAnimationMeta(animation.id, { autoplay: e.target.checked })}
            className="h-3.5 w-3.5"
          />
          <span>Autoplay</span>
        </label>
      </div>
    </div>
  );
};

export interface FrameEasingPanelProps {
  selectedTrack: FrameAnimationTrack | null;
  selectedKeyframe: FrameKeyframe | null;
  showGrid: boolean;
  snapEnabled: boolean;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onUpdateKeyframeTransition: (trackId: string, keyframeId: string, transition: number) => void;
  onApplyEasingToTrack: (trackId: string, transition: number) => void;
}

export const FrameEasingPanel: React.FC<FrameEasingPanelProps> = ({
  selectedTrack,
  selectedKeyframe,
  showGrid,
  snapEnabled,
  onToggleGrid,
  onToggleSnap,
  onUpdateKeyframeTransition,
  onApplyEasingToTrack,
}) => {
  const [draftTransition, setDraftTransition] = useState<number>(1);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const curveDragRef = useRef<{ pointerId: number } | null>(null);

  const activeTransition = selectedKeyframe ? selectedKeyframe.transition : draftTransition;

  const setTransitionValue = (val: number) => {
    const clamped = Math.max(-5, Math.min(5, Math.round(val * 100) / 100));
    setDraftTransition(clamped);
    if (selectedTrack && selectedKeyframe) {
      onUpdateKeyframeTransition(selectedTrack.id, selectedKeyframe.id, clamped);
    }
  };

  // Interactive SVG curve drag (Godot-style vertical curve bend)
  const updateFromCurvePointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const nx = Math.max(0.05, Math.min(0.95, (clientX - rect.left - 8) / Math.max(1, rect.width - 16)));
    const ny = Math.max(0.02, Math.min(0.98, 1 - (clientY - rect.top - 8) / Math.max(1, rect.height - 16)));
    // Map mid drag height smoothly into Godot transition exponent
    const midBias = ny - nx;
    if (Math.abs(midBias) < 0.03) {
      setTransitionValue(1);
    } else if (midBias > 0) {
      // Ease out (< 1.0)
      const ratio = Math.max(0.08, Math.min(0.95, 1 - midBias * 2.1));
      setTransitionValue(ratio);
    } else {
      // Ease in (> 1.0)
      const ratio = Math.max(1.05, Math.min(4.8, 1 + Math.abs(midBias) * 6.5));
      setTransitionValue(ratio);
    }
  };

  const curvePath = useMemo(() => {
    const W = 180;
    const H = 68;
    const pad = 8;
    const pts: string[] = [];
    for (let i = 0; i <= 32; i++) {
      const s = i / 32;
      const e = godotEase(s, activeTransition);
      const px = pad + s * (W - pad * 2);
      const py = H - pad - e * (H - pad * 2);
      pts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [activeTransition]);

  return (
    <div className="space-y-2 text-[10px]" data-gamepad-scope="frame-easing-tools">
      {/* Godot Easing Curve Graph */}
      <div className="rounded border border-[#1a1218] bg-[#18111d] p-1.5">
        <div className="mb-1 flex items-center justify-between text-[9px] text-[#c5b593]">
          <span>Godot Easing Curve</span>
          <span className="font-bold text-[#fae39c]">c = {activeTransition.toFixed(2)}</span>
        </div>
        <svg
          ref={svgRef}
          viewBox="0 0 180 68"
          className="h-[68px] w-full cursor-ns-resize rounded border border-[#2b1f2e] bg-[#120f1a]"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            curveDragRef.current = { pointerId: e.pointerId };
            updateFromCurvePointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (curveDragRef.current?.pointerId === e.pointerId) {
              updateFromCurvePointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (curveDragRef.current?.pointerId === e.pointerId) {
              curveDragRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }
          }}
        >
          <line x1="8" y1="60" x2="172" y2="8" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
          <path d={curvePath} fill="none" stroke="#e4ba67" strokeWidth="2.2" />
        </svg>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-3 gap-1">
        {GODOT_EASING_PRESETS.map((preset) => {
          const active = Math.abs(activeTransition - preset.transition) < 0.08;
          return (
            <button
              key={preset.id}
              type="button"
              data-gamepad-focusable="true"
              onClick={() => setTransitionValue(preset.transition)}
              className={`rpg-btn px-1 py-1 text-[9px] ${active ? 'rpg-btn-gold' : ''}`}
              title={preset.hint}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Fine Transition Slider */}
      <div className="flex items-center gap-1.5">
        <input
          type="range"
          min={-4}
          max={4}
          step={0.05}
          value={Math.max(-4, Math.min(4, activeTransition))}
          onChange={(e) => setTransitionValue(Number(e.target.value))}
          className="min-w-0 flex-1"
        />
        <input
          type="number"
          min={-5}
          max={5}
          step={0.05}
          value={Number(activeTransition.toFixed(2))}
          onChange={(e) => setTransitionValue(Number(e.target.value) || 0)}
          className="w-[50px] rounded border border-[#1a1218] bg-[#18111d] px-1 py-0.5 text-right text-[9px] text-[#f5ebd1]"
        />
      </div>

      {selectedTrack && (
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={() => onApplyEasingToTrack(selectedTrack.id, activeTransition)}
          className="rpg-btn w-full py-1 text-[9px]"
          title="Apply current easing exponent to all keyframes on selected track"
        >
          Apply Easing to &ldquo;{selectedTrack.name}&rdquo;
        </button>
      )}

      {/* Grid & Snap Switches */}
      <div className="grid grid-cols-2 gap-1 pt-0.5">
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={onToggleGrid}
          className={`rpg-btn flex items-center justify-center gap-1 py-1 text-[9px] ${
            showGrid ? 'rpg-btn-active' : ''
          }`}
        >
          <Grid size={11} />
          <span>Grid {showGrid ? 'On' : 'Off'}</span>
        </button>
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={onToggleSnap}
          className={`rpg-btn flex items-center justify-center gap-1 py-1 text-[9px] ${
            snapEnabled ? 'rpg-btn-gold' : ''
          }`}
        >
          <Magnet size={11} />
          <span>Snap {snapEnabled ? 'On' : 'Off'}</span>
        </button>
      </div>
    </div>
  );
};

export interface FrameKeyframeInspectorProps {
  animation: MapFrameAnimation | null;
  selectedTrack: FrameAnimationTrack | null;
  selectedKeyframe: FrameKeyframe | null;
  atlasManifest: SpriteCollectionManifest;
  combinedSprites?: SpriteSheetEntry[];
  customSprites: Record<string, string>;
  audioSamples: MapAudioSample[];
  onUpdateKeyframe: (
    trackId: string,
    keyframeId: string,
    patch: Partial<Pick<FrameKeyframe, 'time' | 'value' | 'transition'>>
  ) => void;
  onInsertSpriteSequence?: (
    trackId: string,
    startTimeSec: number,
    spriteKeys: string[]
  ) => void;
  onDuplicateKeyframe: (trackId: string, keyframeId: string) => void;
  onDeleteKeyframe: (trackId: string, keyframeId: string) => void;
  onAuditionAudioEvent: (audioKey: string) => void;
  editGame?: boolean;
}

export const FrameKeyframeInspector: React.FC<FrameKeyframeInspectorProps> = ({
  animation,
  selectedTrack,
  selectedKeyframe,
  atlasManifest,
  combinedSprites,
  customSprites,
  audioSamples,
  onUpdateKeyframe,
  onInsertSpriteSequence,
  onDuplicateKeyframe,
  onDeleteKeyframe,
  onAuditionAudioEvent,
  editGame = false,
}) => {
  const [sequenceMode, setSequenceMode] = useState(false);
  const [sequenceKeys, setSequenceKeys] = useState<string[]>([]);
  const availableSpriteEntries = editGame ? (combinedSprites ?? atlasManifest.sprites) : atlasManifest.sprites;

  if (!animation || !selectedTrack || !selectedKeyframe) {
    return (
      <div className="text-[10px] text-[#c5b593]">
        Select a diamond keyframe (`◆`) on the timeline or double-click a track lane to inspect and edit its value, sprite frame, or easing.
      </div>
    );
  }

  const meta = FRAME_TRACK_PROPERTY_META[selectedTrack.property];
  const isSprite = selectedTrack.property === 'sprite';
  const isAudio = selectedTrack.property === 'audio';

  return (
    <div className="space-y-2 text-[10px]" data-gamepad-scope="frame-keyframe-inspector">
      <div className="rounded border border-[#403044] bg-[#18111d] px-2 py-1">
        <div className="truncate text-[10px] font-bold text-[#fae39c]">{selectedTrack.name}</div>
        <div className="text-[8px] text-[#c5b593]">
          {meta.label} · Key @ {selectedKeyframe.time.toFixed(3)}s
        </div>
      </div>

      {/* Time */}
      <div>
        <label className="mb-0.5 block text-[9px] text-[#c5b593]">Time (seconds)</label>
        <input
          type="number"
          min={0}
          max={animation.duration}
          step={animation.step || 0.02}
          value={Number(selectedKeyframe.time.toFixed(3))}
          onChange={(e) =>
            onUpdateKeyframe(selectedTrack.id, selectedKeyframe.id, {
              time: Math.max(0, Math.min(animation.duration, Number(e.target.value) || 0)),
            })
          }
          className="w-full rounded border border-[#1a1218] bg-[#18111d] px-2 py-1 text-[10px] text-[#f5ebd1]"
        />
      </div>

      {/* Value Editor by Property Type */}
      {isSprite ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <label className="text-[9px] text-[#c5b593]">Sprite Frame Key</label>
            {onInsertSpriteSequence && (
              <button
                type="button"
                onClick={() => {
                  setSequenceMode((v) => !v);
                  setSequenceKeys([]);
                }}
                className={`rpg-btn px-1.5 py-0.5 text-[7.5px] ${
                  sequenceMode ? 'rpg-btn-active' : ''
                }`}
                title="Select multiple sprites to insert an animation sequence from this timestamp"
              >
                {sequenceMode ? 'Single Pick' : 'Multi-Frame Seq'}
              </button>
            )}
          </div>
          <input
            type="text"
            value={String(selectedKeyframe.value)}
            onChange={(e) =>
              onUpdateKeyframe(selectedTrack.id, selectedKeyframe.id, { value: e.target.value })
            }
            className="w-full rounded border border-[#1a1218] bg-[#18111d] px-2 py-1 text-[10px] text-[#f5ebd1]"
          />
          <SpritePickerControl
            sprites={availableSpriteEntries}
            customSprites={customSprites}
            selectedKey={String(selectedKeyframe.value)}
            multiSelect={sequenceMode}
            selectedKeys={sequenceKeys}
            onChangeSelectedKeys={setSequenceKeys}
            onSelectSingle={(key) =>
              onUpdateKeyframe(selectedTrack.id, selectedKeyframe.id, { value: key })
            }
            onCommitMulti={(keys) => {
              onInsertSpriteSequence?.(selectedTrack.id, selectedKeyframe.time, keys);
              setSequenceKeys([]);
              setSequenceMode(false);
            }}
            commitLabel={(count) => `Insert Seq (${count})`}
            columns={4}
            maxHeightClass="max-h-36"
            editGame={editGame}
          />
        </div>
      ) : isAudio ? (
        <div className="space-y-1.5">
          <label className="block text-[9px] text-[#c5b593]">Sound Effect / Map Sample</label>
          <div className="flex items-center gap-1">
            <select
              value={String(selectedKeyframe.value)}
              onChange={(e) =>
                onUpdateKeyframe(selectedTrack.id, selectedKeyframe.id, { value: e.target.value })
              }
              className="min-w-0 flex-1 rounded border border-[#1a1218] bg-[#18111d] px-1.5 py-1 text-[10px] text-[#f5ebd1]"
            >
              <optgroup label="Built-in Game SFX">
                {BUILTIN_FRAME_AUDIO_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </optgroup>
              {audioSamples.length > 0 && (
                <optgroup label="Map Samples">
                  {audioSamples.map((s) => (
                    <option key={s.id} value={`sample:${s.id}`}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <button
              type="button"
              onClick={() => onAuditionAudioEvent(String(selectedKeyframe.value))}
              className="rpg-btn p-1.5"
              title="Audition SFX"
            >
              <Volume2 size={12} />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[9px] text-[#c5b593]">
            <span>Value ({meta.unit || 'val'})</span>
            <span className="font-bold text-[#fae39c]">
              {Number(selectedKeyframe.value).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={meta.min ?? -50}
            max={meta.max ?? 50}
            step={meta.step ?? 0.1}
            value={Number(selectedKeyframe.value) || 0}
            onChange={(e) =>
              onUpdateKeyframe(selectedTrack.id, selectedKeyframe.id, {
                value: Number(e.target.value),
              })
            }
            className="w-full"
          />
          <input
            type="number"
            step={meta.step ?? 0.1}
            value={Number(selectedKeyframe.value) || 0}
            onChange={(e) =>
              onUpdateKeyframe(selectedTrack.id, selectedKeyframe.id, {
                value: Number(e.target.value) || 0,
              })
            }
            className="w-full rounded border border-[#1a1218] bg-[#18111d] px-2 py-1 text-[10px] text-[#f5ebd1]"
          />
        </div>
      )}

      {/* Actions */}
      <div className="grid grid-cols-2 gap-1 pt-1">
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={() => onDuplicateKeyframe(selectedTrack.id, selectedKeyframe.id)}
          className="rpg-btn flex items-center justify-center gap-1 py-1 text-[9px]"
        >
          <Play size={10} />
          <span>Duplicate</span>
        </button>
        <button
          type="button"
          data-gamepad-focusable="true"
          onClick={() => onDeleteKeyframe(selectedTrack.id, selectedKeyframe.id)}
          className="rpg-btn flex items-center justify-center gap-1 py-1 text-[9px] text-red-300"
        >
          <Trash2 size={10} />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
