import React, { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, Sparkles, Zap } from 'lucide-react';
import type { SpriteSheetEntry } from '../../../app/atlas';
import {
  cloneParticleEmitter,
  createDefaultParticleEmitter,
  DEFAULT_PARTICLE_SPRITE_KEY,
  emitUiParticleBurst,
  normalizeParticleEmitterConfig,
  PARTICLE_PRESETS,
  type ParticleEmissionMode,
  type ParticleEmitterConfig,
} from '../../../app/particles';
import { getParticleSpriteEntries, getSpriteDataUrl } from '../../../app/sprites';
import { SpritePickerControl } from './SpritePickerControl';

export interface ParticleEmitterInspectorProps {
  title?: string;
  value?: ParticleEmitterConfig;
  allowedModes?: ParticleEmissionMode[];
  defaultMode?: ParticleEmissionMode;
  sprites?: SpriteSheetEntry[];
  tileSpriteUrls?: Record<string, string>;
  editGame?: boolean;
  disabled?: boolean;
  defaultExpanded?: boolean;
  clearLabel?: string;
  testBurstTargetKey?: string;
  onChange: (next: ParticleEmitterConfig | undefined) => void;
}

const MODE_LABELS: Record<ParticleEmissionMode, string> = {
  point: 'Point',
  line: 'Line',
  area: 'Area',
  burst: 'Burst',
};

export const ParticleEmitterInspector: React.FC<ParticleEmitterInspectorProps> = ({
  title = 'PARTICLES',
  value,
  allowedModes = ['point', 'line', 'area', 'burst'],
  defaultMode,
  sprites,
  tileSpriteUrls,
  editGame = false,
  disabled = false,
  defaultExpanded = false,
  clearLabel,
  testBurstTargetKey,
  onChange,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded || Boolean(value?.enabled));
  const [showSpritePicker, setShowSpritePicker] = useState(false);

  const effectiveConfig = normalizeParticleEmitterConfig(
    value ?? createDefaultParticleEmitter({ mode: defaultMode ?? allowedModes[0] ?? 'point' })
  );
  const isEnabled = Boolean(value?.enabled);
  const particleSprites = getParticleSpriteEntries();
  const spriteUrl =
    tileSpriteUrls?.[effectiveConfig.spriteKey] ?? getSpriteDataUrl(effectiveConfig.spriteKey);

  const updatePatch = (patch: Partial<ParticleEmitterConfig>) => {
    if (disabled) return;
    onChange(normalizeParticleEmitterConfig({ ...effectiveConfig, ...patch }));
  };

  const applyPreset = (presetConfig: ParticleEmitterConfig) => {
    if (disabled) return;
    const nextMode = allowedModes.includes(presetConfig.mode)
      ? presetConfig.mode
      : (defaultMode ?? allowedModes[0] ?? 'point');
    onChange(
      normalizeParticleEmitterConfig({
        ...presetConfig,
        enabled: true,
        mode: nextMode,
      })
    );
    setExpanded(true);
  };

  const handleToggleEnabled = (checked: boolean) => {
    if (disabled) return;
    const base =
      cloneParticleEmitter(value) ??
      createDefaultParticleEmitter({
        mode: defaultMode ?? allowedModes[0] ?? 'point',
        spriteKey: DEFAULT_PARTICLE_SPRITE_KEY,
      });
    onChange({ ...base, enabled: checked });
    if (checked) setExpanded(true);
  };

  return (
    <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5 text-[9px] text-[#d4c3a2]">
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 min-w-0 text-left text-[8.5px] uppercase tracking-wider text-[#fde68a] hover:text-[#fff5db]"
        >
          {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
          <Sparkles size={10} className={isEnabled ? 'text-[#fde047]' : 'text-[#9b8d79]'} />
          <span className="truncate">{title}</span>
          {isEnabled && (
            <span className="text-[7px] text-[#86efac] font-mono shrink-0">ON</span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {clearLabel && value !== undefined && !disabled && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              title={clearLabel}
              className="rpg-btn px-1 py-0.5 text-[7px] inline-flex items-center gap-0.5"
            >
              <RotateCcw size={8} />
              {clearLabel}
            </button>
          )}
          <label
            className={`inline-flex items-center gap-1 text-[8px] text-[#ffe9b3] ${
              disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={isEnabled}
              disabled={disabled}
              onChange={(e) => handleToggleEnabled(e.target.checked)}
              className="rpg-checkbox"
            />
            Emit
          </label>
        </div>
      </div>

      {expanded && (
        <div className="rpg-panel p-1.5 flex flex-col gap-1.5">
          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1">
            {PARTICLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => applyPreset(preset.config)}
                className="rpg-btn px-1.5 py-0.5 text-[7.5px] disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Sprite Picker Row */}
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="text-[8px] shrink-0">Sprite</span>
            <div className="flex items-center gap-1 min-w-0 flex-1 justify-end">
              <span className="rpg-well w-5 h-5 flex items-center justify-center shrink-0 overflow-hidden">
                {spriteUrl && (
                  <img
                    src={spriteUrl}
                    alt={effectiveConfig.spriteKey}
                    className="pixel-img max-w-4 max-h-4 object-contain"
                  />
                )}
              </span>
              <select
                aria-label="Particle sprite key"
                disabled={disabled}
                value={effectiveConfig.spriteKey}
                onChange={(e) => updatePatch({ spriteKey: e.target.value })}
                className="rpg-well min-w-0 flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3] font-mono"
              >
                {particleSprites.map((sp) => (
                  <option key={`fx-${sp.key}`} value={sp.key}>
                    {sp.key}
                  </option>
                ))}
                {!particleSprites.some((sp) => sp.key === effectiveConfig.spriteKey) && (
                  <option value={effectiveConfig.spriteKey}>
                    {effectiveConfig.spriteKey}
                  </option>
                )}
              </select>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setShowSpritePicker((v) => !v)}
                className={`rpg-btn px-1.5 py-0.5 text-[7.5px] shrink-0 ${
                  showSpritePicker ? 'rpg-btn-active' : ''
                }`}
              >
                {showSpritePicker ? 'Hide' : 'Pick'}
              </button>
            </div>
          </div>

          {showSpritePicker && !disabled && (
            <SpritePickerControl
              sprites={sprites}
              tileSpriteUrls={tileSpriteUrls}
              selectedKey={effectiveConfig.spriteKey}
              defaultCollectionFilter="particle"
              onSelectSingle={(key) => {
                updatePatch({ spriteKey: key });
                setShowSpritePicker(false);
              }}
              columns={5}
              maxHeightClass="max-h-32"
              editGame={editGame}
            />
          )}

          {/* Mode + Rate + Max + Burst */}
          <div className="grid grid-cols-2 gap-1.5 text-[8px]">
            <label className="flex flex-col gap-0.5">
              <span>Mode</span>
              <select
                disabled={disabled}
                value={
                  allowedModes.includes(effectiveConfig.mode)
                    ? effectiveConfig.mode
                    : allowedModes[0]
                }
                onChange={(e) =>
                  updatePatch({ mode: e.target.value as ParticleEmissionMode })
                }
                className="rpg-well px-1 py-0.5 text-[8px] text-[#ffe9b3]"
              >
                {allowedModes.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5">
              <span>Max Active</span>
              <input
                type="number"
                disabled={disabled}
                min={1}
                max={300}
                value={effectiveConfig.maxParticles}
                onChange={(e) =>
                  updatePatch({ maxParticles: Math.max(1, Number(e.target.value) || 1) })
                }
                className="rpg-well px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
              />
            </label>

            {effectiveConfig.mode !== 'burst' ? (
              <label className="flex flex-col gap-0.5">
                <span>Rate / sec</span>
                <input
                  type="number"
                  disabled={disabled}
                  min={0}
                  max={120}
                  step={0.5}
                  value={effectiveConfig.rate}
                  onChange={(e) =>
                    updatePatch({ rate: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="rpg-well px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </label>
            ) : (
              <label className="flex flex-col gap-0.5">
                <span>Burst Count</span>
                <input
                  type="number"
                  disabled={disabled}
                  min={1}
                  max={120}
                  value={effectiveConfig.burstCount}
                  onChange={(e) =>
                    updatePatch({ burstCount: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="rpg-well px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </label>
            )}

            <label className="flex flex-col gap-0.5">
              <span>Angle / Spread°</span>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Particle angle degrees"
                  min={-360}
                  max={360}
                  value={effectiveConfig.angleDeg}
                  onChange={(e) => updatePatch({ angleDeg: Number(e.target.value) || 0 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Particle spread degrees"
                  min={0}
                  max={360}
                  value={effectiveConfig.spreadDeg}
                  onChange={(e) => updatePatch({ spreadDeg: Number(e.target.value) || 0 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </div>
            </label>

            <label className="flex flex-col gap-0.5">
              <span>Speed (min/max)</span>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Min speed"
                  min={0}
                  max={600}
                  value={effectiveConfig.speedMin}
                  onChange={(e) => updatePatch({ speedMin: Number(e.target.value) || 0 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Max speed"
                  min={0}
                  max={600}
                  value={effectiveConfig.speedMax}
                  onChange={(e) => updatePatch({ speedMax: Number(e.target.value) || 0 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </div>
            </label>

            <label className="flex flex-col gap-0.5">
              <span>Life s (min/max)</span>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Min life"
                  min={0.05}
                  max={20}
                  step={0.1}
                  value={effectiveConfig.lifeMin}
                  onChange={(e) => updatePatch({ lifeMin: Number(e.target.value) || 0.1 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Max life"
                  min={0.05}
                  max={20}
                  step={0.1}
                  value={effectiveConfig.lifeMax}
                  onChange={(e) => updatePatch({ lifeMax: Number(e.target.value) || 0.1 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </div>
            </label>

            <label className="flex flex-col gap-0.5">
              <span>Size px (min/max)</span>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Min size"
                  min={2}
                  max={128}
                  value={effectiveConfig.sizeMin}
                  onChange={(e) => updatePatch({ sizeMin: Number(e.target.value) || 2 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Max size"
                  min={2}
                  max={128}
                  value={effectiveConfig.sizeMax}
                  onChange={(e) => updatePatch({ sizeMax: Number(e.target.value) || 2 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </div>
            </label>

            <label className="flex flex-col gap-0.5">
              <span>Gravity / Drift X</span>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Gravity Y"
                  min={-500}
                  max={500}
                  value={effectiveConfig.gravityY}
                  onChange={(e) => updatePatch({ gravityY: Number(e.target.value) || 0 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Drift X"
                  min={-500}
                  max={500}
                  value={effectiveConfig.driftX}
                  onChange={(e) => updatePatch({ driftX: Number(e.target.value) || 0 })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </div>
            </label>

            <label className="flex flex-col gap-0.5">
              <span>Alpha (start/end)</span>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="Start alpha"
                  min={0}
                  max={1}
                  step={0.05}
                  value={effectiveConfig.alphaStart}
                  onChange={(e) => updatePatch({ alphaStart: Number(e.target.value) })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
                <input
                  type="number"
                  disabled={disabled}
                  aria-label="End alpha"
                  min={0}
                  max={1}
                  step={0.05}
                  value={effectiveConfig.alphaEnd}
                  onChange={(e) => updatePatch({ alphaEnd: Number(e.target.value) })}
                  className="rpg-well min-w-0 px-1 py-0.5 text-right font-rpg-num text-[8px] text-[#ffe9b3]"
                />
              </div>
            </label>

            <div className="flex flex-col gap-0.5">
              <span>Tint (opt)</span>
              <div className="flex items-center gap-1">
                <input
                  type="color"
                  disabled={disabled}
                  value={effectiveConfig.tint ?? '#fde047'}
                  onChange={(e) => updatePatch({ tint: e.target.value, color: e.target.value })}
                  className="w-6 h-5 bg-transparent border border-[#4d3c2b] cursor-pointer disabled:opacity-50"
                />
                {effectiveConfig.tint && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => updatePatch({ tint: undefined })}
                    className="rpg-btn px-1 py-0.5 text-[7px]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[8px] text-[#ffe9b3] cursor-pointer">
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(effectiveConfig.additive)}
                onChange={(e) => updatePatch({ additive: e.target.checked })}
                className="rpg-checkbox"
              />
              Additive glow
            </label>
            {testBurstTargetKey && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => emitUiParticleBurst(testBurstTargetKey, effectiveConfig.burstCount)}
                className="rpg-btn px-1.5 py-0.5 text-[7.5px] inline-flex items-center gap-1 text-[#bbf7d0]"
              >
                <Zap size={9} />
                Test Burst
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
