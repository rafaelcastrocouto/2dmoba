import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  MapAudioSample,
  MapAudioSampleOscillator,
  MapAudioSampleSynthParams,
  SampleFilterType,
  SampleOscillatorWaveform,
} from '../../../game/constants';
import { createDefaultOscillator } from './audioEngine';

interface SampleSynthControlsPanelProps {
  sample: MapAudioSample | null;
  synth: MapAudioSampleSynthParams;
  isBaking: boolean;
  onChangeSynth: (next: MapAudioSampleSynthParams) => void;
  onApplyAudioEdits: () => void;
}

type SynthTab = 'osc' | 'env' | 'edit';

export const SampleSynthControlsPanel: React.FC<SampleSynthControlsPanelProps> = ({
  sample,
  synth,
  isBaking,
  onChangeSynth,
  onApplyAudioEdits,
}) => {
  const [tab, setTab] = useState<SynthTab>('osc');

  if (!sample) {
    return (
      <section className="flex flex-col gap-1.5">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider">SYNTH & AUDIO EDIT</span>
        <div className="rpg-well p-2 text-[9px] text-[#9b8b78]">
          Select or add a sample above to configure oscillators, envelopes, filters, and audio edits.
        </div>
      </section>
    );
  }

  const updateOsc = (oscId: string, patch: Partial<MapAudioSampleOscillator>) => {
    onChangeSynth({
      ...synth,
      oscillators: synth.oscillators.map((osc) => (osc.id === oscId ? { ...osc, ...patch } : osc)),
    });
  };

  const addOsc = () => {
    if (synth.oscillators.length >= 6) return;
    const baseFreq = 220 * Math.pow(1.5, synth.oscillators.length % 3);
    onChangeSynth({
      ...synth,
      oscillators: [
        ...synth.oscillators,
        createDefaultOscillator({
          frequency: Math.round(baseFreq),
          waveform: 'triangle',
          gain: 0.35,
        }),
      ],
    });
  };

  const removeOsc = (oscId: string) => {
    if (synth.oscillators.length <= 1) return;
    onChangeSynth({
      ...synth,
      oscillators: synth.oscillators.filter((osc) => osc.id !== oscId),
    });
  };

  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider">AUDIO CONTROLS</span>
        <span className="text-[8px] text-[#c7baaa] font-rpg-num">
          {synth.oscillators.filter((o) => o.enabled).length}/{synth.oscillators.length} osc
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {(
          [
            ['osc', 'Oscillators'],
            ['env', 'Env & Filter'],
            ['edit', 'Audio Edit'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`rpg-btn px-1.5 py-1 text-[8px] whitespace-nowrap ${
              tab === id ? 'rpg-btn-active' : ''
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rpg-well p-2 flex flex-col gap-2 text-[9px] text-[#d4c3a2]">
        {tab === 'osc' && (
          <>
            {sample.source === 'recorded' && (
              <div className="text-[8px] text-[#fbbf24] border-b border-[#3b2d22] pb-1">
                Active sample uses recorded audio. Switching oscillators or pressing Render Synth creates a synth tone.
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[8px] text-[#b7ab9a]">Noise Layer Mix</span>
              <span className="font-rpg-num text-[#ffe9b3]">{Math.round(synth.noiseMix * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={synth.noiseMix}
              onChange={(e) => onChangeSynth({ ...synth, noiseMix: Number(e.target.value) })}
              className="accent-[#e6b85f] w-full"
            />

            <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto pr-0.5">
              {synth.oscillators.map((osc, idx) => (
                <div
                  key={osc.id}
                  className="border border-[#3b2d22] bg-[#16101c] p-1.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#ffe9b3]">
                      <input
                        type="checkbox"
                        checked={osc.enabled}
                        onChange={(e) => updateOsc(osc.id, { enabled: e.target.checked })}
                        className="accent-[#e6b85f]"
                      />
                      <span>Osc {idx + 1}</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <select
                        value={osc.waveform}
                        onChange={(e) =>
                          updateOsc(osc.id, {
                            waveform: e.target.value as SampleOscillatorWaveform,
                          })
                        }
                        aria-label={`Oscillator ${idx + 1} waveform`}
                        className="rpg-well px-1 py-0.5 text-[8px]"
                      >
                        <option value="sine">Sine</option>
                        <option value="square">Square</option>
                        <option value="sawtooth">Saw</option>
                        <option value="triangle">Triangle</option>
                      </select>
                      {synth.oscillators.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeOsc(osc.id)}
                          aria-label={`Remove Oscillator ${idx + 1}`}
                          className="p-0.5 text-[#9b8b78] hover:text-[#fca5a5]"
                        >
                          <Trash2 size={10} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-[54px_1fr_44px] items-center gap-1 text-[8px]">
                    <span>Freq</span>
                    <input
                      type="range"
                      min="30"
                      max="2400"
                      step="1"
                      value={osc.frequency}
                      onChange={(e) => updateOsc(osc.id, { frequency: Number(e.target.value) })}
                      className="accent-[#e6b85f]"
                    />
                    <span className="font-rpg-num text-right text-[#ffe9b3]">
                      {Math.round(osc.frequency)}Hz
                    </span>

                    <span>Detune</span>
                    <input
                      type="range"
                      min="-600"
                      max="600"
                      step="5"
                      value={osc.detune}
                      onChange={(e) => updateOsc(osc.id, { detune: Number(e.target.value) })}
                      className="accent-[#e6b85f]"
                    />
                    <span className="font-rpg-num text-right text-[#ffe9b3]">{osc.detune}c</span>

                    <span>Gain</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={osc.gain}
                      onChange={(e) => updateOsc(osc.id, { gain: Number(e.target.value) })}
                      className="accent-[#e6b85f]"
                    />
                    <span className="font-rpg-num text-right text-[#ffe9b3]">
                      {Math.round(osc.gain * 100)}%
                    </span>

                    <span>Sweep</span>
                    <input
                      type="range"
                      min="0.15"
                      max="2.5"
                      step="0.05"
                      value={osc.pitchEndRatio}
                      onChange={(e) =>
                        updateOsc(osc.id, { pitchEndRatio: Number(e.target.value) })
                      }
                      className="accent-[#e6b85f]"
                    />
                    <span className="font-rpg-num text-right text-[#ffe9b3]">
                      {osc.pitchEndRatio.toFixed(2)}×
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {synth.oscillators.length < 6 && (
              <button
                type="button"
                onClick={addOsc}
                className="rpg-btn w-full px-2 py-1 text-[8px] inline-flex items-center justify-center gap-1 text-[#fde68a]"
              >
                <Plus size={10} />
                <span>Add Oscillator ({synth.oscillators.length}/6)</span>
              </button>
            )}
          </>
        )}

        {tab === 'env' && (
          <div className="grid grid-cols-[72px_1fr_48px] items-center gap-x-1.5 gap-y-1.5 text-[8px]">
            <span>Duration</span>
            <input
              type="range"
              min="0.08"
              max="4"
              step="0.02"
              value={synth.duration}
              onChange={(e) => onChangeSynth({ ...synth, duration: Number(e.target.value) })}
              className="accent-[#e6b85f]"
            />
            <span className="font-rpg-num text-right text-[#ffe9b3]">
              {synth.duration.toFixed(2)}s
            </span>

            <span>Master</span>
            <input
              type="range"
              min="0.05"
              max="1.2"
              step="0.02"
              value={synth.masterGain}
              onChange={(e) => onChangeSynth({ ...synth, masterGain: Number(e.target.value) })}
              className="accent-[#e6b85f]"
            />
            <span className="font-rpg-num text-right text-[#ffe9b3]">
              {Math.round(synth.masterGain * 100)}%
            </span>

            <span>Attack</span>
            <input
              type="range"
              min="0.002"
              max="1"
              step="0.005"
              value={synth.attack}
              onChange={(e) => onChangeSynth({ ...synth, attack: Number(e.target.value) })}
              className="accent-[#e6b85f]"
            />
            <span className="font-rpg-num text-right text-[#ffe9b3]">
              {synth.attack.toFixed(3)}s
            </span>

            <span>Decay</span>
            <input
              type="range"
              min="0.01"
              max="1.5"
              step="0.01"
              value={synth.decay}
              onChange={(e) => onChangeSynth({ ...synth, decay: Number(e.target.value) })}
              className="accent-[#e6b85f]"
            />
            <span className="font-rpg-num text-right text-[#ffe9b3]">
              {synth.decay.toFixed(2)}s
            </span>

            <span>Sustain</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={synth.sustain}
              onChange={(e) => onChangeSynth({ ...synth, sustain: Number(e.target.value) })}
              className="accent-[#e6b85f]"
            />
            <span className="font-rpg-num text-right text-[#ffe9b3]">
              {Math.round(synth.sustain * 100)}%
            </span>

            <span>Release</span>
            <input
              type="range"
              min="0.01"
              max="2"
              step="0.01"
              value={synth.release}
              onChange={(e) => onChangeSynth({ ...synth, release: Number(e.target.value) })}
              className="accent-[#e6b85f]"
            />
            <span className="font-rpg-num text-right text-[#ffe9b3]">
              {synth.release.toFixed(2)}s
            </span>

            <span className="border-t border-[#3b2d22] pt-1.5">Filter</span>
            <select
              value={synth.filterType}
              onChange={(e) =>
                onChangeSynth({ ...synth, filterType: e.target.value as SampleFilterType })
              }
              aria-label="Filter type"
              className="rpg-well col-span-2 px-1 py-0.5 text-[8px] mt-1.5"
            >
              <option value="lowpass">Lowpass</option>
              <option value="highpass">Highpass</option>
              <option value="bandpass">Bandpass</option>
              <option value="notch">Notch</option>
            </select>

            <span>Cutoff</span>
            <input
              type="range"
              min="60"
              max="14000"
              step="20"
              value={synth.filterFreq}
              onChange={(e) => onChangeSynth({ ...synth, filterFreq: Number(e.target.value) })}
              className="accent-[#7dd3fc]"
            />
            <span className="font-rpg-num text-right text-[#7dd3fc]">
              {Math.round(synth.filterFreq)}Hz
            </span>

            <span>Resonance Q</span>
            <input
              type="range"
              min="0.1"
              max="18"
              step="0.1"
              value={synth.filterQ}
              onChange={(e) => onChangeSynth({ ...synth, filterQ: Number(e.target.value) })}
              className="accent-[#7dd3fc]"
            />
            <span className="font-rpg-num text-right text-[#7dd3fc]">
              {synth.filterQ.toFixed(1)}
            </span>
          </div>
        )}

        {tab === 'edit' && (
          <div className="flex flex-col gap-2 text-[8px]">
            <div className="grid grid-cols-[72px_1fr_48px] items-center gap-x-1.5 gap-y-1.5">
              <span>Rate</span>
              <input
                type="range"
                min="0.25"
                max="2.5"
                step="0.05"
                value={synth.playbackRate}
                onChange={(e) =>
                  onChangeSynth({ ...synth, playbackRate: Number(e.target.value) })
                }
                className="accent-[#e6b85f]"
              />
              <span className="font-rpg-num text-right text-[#ffe9b3]">
                {synth.playbackRate.toFixed(2)}×
              </span>

              <span>Trim Start</span>
              <input
                type="range"
                min="0"
                max={Math.max(0, synth.trimEnd - 0.04)}
                step="0.01"
                value={synth.trimStart}
                onChange={(e) =>
                  onChangeSynth({
                    ...synth,
                    trimStart: Math.min(Number(e.target.value), synth.trimEnd - 0.04),
                  })
                }
                className="accent-[#86efac]"
              />
              <span className="font-rpg-num text-right text-[#86efac]">
                {Math.round(synth.trimStart * 100)}%
              </span>

              <span>Trim End</span>
              <input
                type="range"
                min={Math.min(1, synth.trimStart + 0.04)}
                max="1"
                step="0.01"
                value={synth.trimEnd}
                onChange={(e) =>
                  onChangeSynth({
                    ...synth,
                    trimEnd: Math.max(Number(e.target.value), synth.trimStart + 0.04),
                  })
                }
                className="accent-[#86efac]"
              />
              <span className="font-rpg-num text-right text-[#86efac]">
                {Math.round(synth.trimEnd * 100)}%
              </span>

              <span>Fade In</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={synth.fadeIn}
                onChange={(e) => onChangeSynth({ ...synth, fadeIn: Number(e.target.value) })}
                className="accent-[#e6b85f]"
              />
              <span className="font-rpg-num text-right text-[#ffe9b3]">
                {synth.fadeIn.toFixed(2)}s
              </span>

              <span>Fade Out</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={synth.fadeOut}
                onChange={(e) => onChangeSynth({ ...synth, fadeOut: Number(e.target.value) })}
                className="accent-[#e6b85f]"
              />
              <span className="font-rpg-num text-right text-[#ffe9b3]">
                {synth.fadeOut.toFixed(2)}s
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={synth.normalize}
                  onChange={(e) => onChangeSynth({ ...synth, normalize: e.target.checked })}
                  className="accent-[#e6b85f]"
                />
                <span>Normalize</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={synth.reverse}
                  onChange={(e) => onChangeSynth({ ...synth, reverse: e.target.checked })}
                  className="accent-[#e6b85f]"
                />
                <span>Reverse</span>
              </label>
            </div>

            <button
              type="button"
              disabled={isBaking}
              onClick={onApplyAudioEdits}
              className="rpg-btn rpg-btn-gold w-full px-2 py-1 text-[8px] disabled:opacity-45"
            >
              {isBaking ? 'Encoding WebM...' : 'Apply & Bake WebM'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
