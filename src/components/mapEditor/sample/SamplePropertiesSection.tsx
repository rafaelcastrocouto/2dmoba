import React from 'react';
import type { MapAudioSample } from '../../../game/constants';
import { formatBytesCompact } from './audioEngine';

interface SamplePropertiesSectionProps {
  selectedSample: MapAudioSample | null;
  onUpdateSampleMeta: (sampleId: string, patch: Partial<Pick<MapAudioSample, 'id' | 'name'>>) => void;
}

export const SamplePropertiesSection: React.FC<SamplePropertiesSectionProps> = ({
  selectedSample,
  onUpdateSampleMeta,
}) => {
  if (!selectedSample) {
    return (
      <div className="rpg-well p-2 text-[9px] text-[#9b8b78]">
        Select or create an audio sample to inspect its ID, duration, and WebM base64 payload.
      </div>
    );
  }

  return (
    <div className="rpg-well p-2 flex flex-col gap-1.5 text-[9px] text-[#d4c3a2]">
      <label className="flex flex-col gap-0.5">
        <span className="text-[8px] text-[#b7ab9a]">Sample Name</span>
        <input
          type="text"
          value={selectedSample.name}
          onChange={(e) => onUpdateSampleMeta(selectedSample.id, { name: e.target.value })}
          className="rpg-well px-1.5 py-1 text-[9px] text-[#fff5db]"
        />
      </label>

      <label className="flex flex-col gap-0.5">
        <span className="text-[8px] text-[#b7ab9a]">Script ID (`api.sfx.playSample`)</span>
        <input
          type="text"
          value={selectedSample.id}
          onChange={(e) =>
            onUpdateSampleMeta(selectedSample.id, {
              id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '_'),
            })
          }
          className="rpg-well px-1.5 py-1 font-mono text-[9px] text-[#7dd3fc]"
        />
      </label>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-[#3b2d22] pt-1.5">
        <span className="text-[#b7ab9a]">Source</span>
        <span className="text-right text-[#ffe9b3]">
          {selectedSample.source === 'recorded' ? 'Recorded Audio' : 'Multi-Osc Synth'}
        </span>
        <span className="text-[#b7ab9a]">Duration</span>
        <span className="text-right font-rpg-num text-[#ffe9b3]">
          {selectedSample.durationSec !== undefined
            ? `${selectedSample.durationSec.toFixed(3)} s`
            : '0.000 s'}
        </span>
        <span className="text-[#b7ab9a]">Game JSON Format</span>
        <span className="text-right font-rpg-num text-[#86efac]">
          {formatBytesCompact(selectedSample.audioWebmBase64)}
        </span>
      </div>

      {selectedSample.audioWebmBase64 && (
        <div className="text-[7px] font-mono text-[#8f7d68] truncate border-t border-[#3b2d22] pt-1">
          {selectedSample.audioWebmBase64.slice(0, 44)}...
        </div>
      )}
    </div>
  );
};
