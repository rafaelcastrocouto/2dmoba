import React from 'react';
import { Copy, Mic, Plus, Trash2, Volume2 } from 'lucide-react';
import type { MapAudioSample } from '../../../game/constants';
import { formatBytesCompact } from './audioEngine';

interface SampleLayersBoxProps {
  samples: MapAudioSample[];
  selectedSampleId: string | null;
  layersIconUrl?: string;
  onSelectSample: (sampleId: string) => void;
  onCreateSynthSample: () => void;
  onCreateRecordedSample: () => void;
  onDuplicateSample: (sampleId: string) => void;
  onDeleteSample: (sampleId: string) => void;
  onRenameSample: (sampleId: string, name: string) => void;
  onPlaySample: (sampleId: string) => void;
}

export const SampleLayersBox: React.FC<SampleLayersBoxProps> = ({
  samples,
  selectedSampleId,
  layersIconUrl,
  onSelectSample,
  onCreateSynthSample,
  onCreateRecordedSample,
  onDuplicateSample,
  onDeleteSample,
  onRenameSample,
  onPlaySample,
}) => (
  <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
        {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span>AUDIO SAMPLES</span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onCreateSynthSample}
          title="Add multi-oscillator synth sample"
          className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-1 text-[#fde68a]"
        >
          <Plus size={10} />
          <span>Synth</span>
        </button>
        <button
          type="button"
          onClick={onCreateRecordedSample}
          title="Add recorded audio slot"
          className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-1 text-[#fca5a5]"
        >
          <Mic size={10} />
          <span>Rec</span>
        </button>
      </div>
    </div>

    <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-40 overflow-y-auto">
      {samples.length === 0 ? (
        <div className="text-[9px] text-[#9b8b78] px-1 py-2 text-center">
          No map samples yet. Create a Synth or Rec sample.
        </div>
      ) : (
        samples.map((sample) => {
          const selected = sample.id === selectedSampleId;
          return (
            <div
              key={sample.id}
              className={`flex items-center gap-1 p-1 border text-[9px] transition-colors ${
                selected
                  ? 'border-[#e6b85f] bg-[#2a1f31] text-[#fff5db]'
                  : 'border-[#3b2d22] bg-[#1a1320] text-[#d4c3a2] hover:border-[#6b5237]'
              }`}
            >
              <button
                type="button"
                onClick={() => onPlaySample(sample.id)}
                title={`Preview "${sample.name}"`}
                aria-label={`Preview ${sample.name}`}
                className="rpg-btn w-5 h-5 p-0 flex items-center justify-center shrink-0"
              >
                <Volume2 size={10} />
              </button>
              <button
                type="button"
                onClick={() => onSelectSample(sample.id)}
                className="flex-1 min-w-0 text-left flex flex-col"
              >
                {selected ? (
                  <input
                    type="text"
                    value={sample.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onRenameSample(sample.id, e.target.value)}
                    aria-label="Sample name"
                    className="bg-transparent text-[9px] text-[#fff5db] outline-none border-b border-[#5b4633] focus:border-[#e6b85f] w-full"
                  />
                ) : (
                  <span className="truncate text-[9px]">{sample.name}</span>
                )}
                <span className="text-[7px] text-[#9b8b78] font-rpg-num truncate">
                  {sample.source === 'recorded' ? 'Recording' : 'Synth'} ·{' '}
                  {sample.durationSec !== undefined ? `${sample.durationSec.toFixed(2)}s` : '0.00s'} ·{' '}
                  {formatBytesCompact(sample.audioWebmBase64)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onDuplicateSample(sample.id)}
                title="Duplicate sample"
                aria-label={`Duplicate ${sample.name}`}
                className="p-0.5 text-[#b7ab9a] hover:text-[#ffe9b3] shrink-0"
              >
                <Copy size={10} />
              </button>
              <button
                type="button"
                onClick={() => onDeleteSample(sample.id)}
                title="Delete sample"
                aria-label={`Delete ${sample.name}`}
                className="p-0.5 text-[#b7ab9a] hover:text-[#fca5a5] shrink-0"
              >
                <Trash2 size={10} />
              </button>
            </div>
          );
        })
      )}
    </div>
  </section>
);
