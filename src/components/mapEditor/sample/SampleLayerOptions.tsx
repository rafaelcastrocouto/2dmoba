import React from 'react';
import { Download, Sparkles, Upload } from 'lucide-react';
import type { MapAudioSampleSynthParams } from '../../../game/constants';
import { SAMPLE_SYNTH_PRESETS } from './audioEngine';

interface SampleLayerOptionsProps {
  hasSelectedSample: boolean;
  hasWebmPayload: boolean;
  isBaking: boolean;
  onApplyPreset: (presetId: string, synth: MapAudioSampleSynthParams) => void;
  onBakeSelectedToWebm: () => void;
  onDownloadSelectedWebm: () => void;
  onTriggerImportAudioFile: () => void;
}

export const SampleLayerOptions: React.FC<SampleLayerOptionsProps> = ({
  hasSelectedSample,
  hasWebmPayload,
  isBaking,
  onApplyPreset,
  onBakeSelectedToWebm,
  onDownloadSelectedWebm,
  onTriggerImportAudioFile,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5 text-[9px] text-[#d4c3a2]">
    <div className="flex flex-col gap-1">
      <span className="text-[8px] text-[#b7ab9a]">Synth Presets</span>
      <div className="grid grid-cols-2 gap-1">
        {SAMPLE_SYNTH_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onApplyPreset(
                preset.id,
                JSON.parse(JSON.stringify(preset.synth)) as MapAudioSampleSynthParams
              )
            }
            className="rpg-btn px-1.5 py-1 text-[8px] truncate text-left inline-flex items-center gap-1"
            title={`Load "${preset.label}" oscillator patch`}
          >
            <Sparkles size={9} className="text-[#e6b85f] shrink-0" />
            <span className="truncate">{preset.label}</span>
          </button>
        ))}
      </div>
    </div>

    <div className="flex flex-col gap-1 border-t border-[#3b2d22] pt-1.5">
      <button
        type="button"
        disabled={!hasSelectedSample || isBaking}
        onClick={onBakeSelectedToWebm}
        title="Render and encode active sample into game JSON WebM base64 string"
        className="rpg-btn rpg-btn-gold w-full px-2 py-1 text-[8px] inline-flex items-center justify-center gap-1 disabled:opacity-45"
      >
        <span>{isBaking ? 'Encoding WebM...' : 'Bake WebM to Game JSON'}</span>
      </button>
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={onTriggerImportAudioFile}
          title="Import audio file as custom input and encode to WebM"
          className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1"
        >
          <Upload size={10} />
          <span>Load Audio</span>
        </button>
        <button
          type="button"
          disabled={!hasWebmPayload}
          onClick={onDownloadSelectedWebm}
          title="Download active sample as .webm file"
          className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 disabled:opacity-45"
        >
          <Download size={10} />
          <span>Save .webm</span>
        </button>
      </div>
    </div>
  </div>
);
