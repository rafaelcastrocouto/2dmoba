import React from 'react';
import { Archive, FileCode2, FilePlus2, RefreshCw, RotateCcw, Upload } from 'lucide-react';

interface ScriptLayerOptionsProps {
  wordWrap: boolean;
  modifiedCount: number;
  busyLabel: string | null;
  editGame?: boolean;
  onToggleWordWrap: (next: boolean) => void;
  onExportProjectZip: () => void;
  onExportStandaloneIndex: () => void;
  onTriggerImportZip: () => void;
  onSyncActiveMapJson: () => void;
  onSyncUiJson: () => void;
  onCreateStarterMapScript: () => void;
  onResetAllFiles: () => void;
}

export const ScriptLayerOptions: React.FC<ScriptLayerOptionsProps> = ({
  wordWrap,
  modifiedCount,
  busyLabel,
  editGame = false,
  onToggleWordWrap,
  onExportProjectZip,
  onExportStandaloneIndex,
  onTriggerImportZip,
  onSyncActiveMapJson,
  onSyncUiJson,
  onCreateStarterMapScript,
  onResetAllFiles,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5 text-[9px] text-[#d4c3a2]">
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={Boolean(busyLabel)}
        onClick={onExportProjectZip}
        title="Bundle code, maps, and assets into a downloadable .zip archive"
        className="rpg-btn rpg-btn-gold w-full px-2 py-1.5 text-[9px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
      >
        <Archive size={12} />
        <span>{busyLabel === 'zip' ? 'Packing ZIP...' : 'Export Project (.zip)'}</span>
      </button>
      <button
        type="button"
        disabled={Boolean(busyLabel)}
        onClick={onExportStandaloneIndex}
        title="Build a standalone single-file index.html including your game, src/ui.json, HTML, and CSS edits"
        className="rpg-btn w-full px-2 py-1.5 text-[9px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
      >
        <FileCode2 size={12} className="text-[#7dd3fc]" />
        <span>
          {busyLabel === 'html' ? 'Building index.html...' : 'Export Standalone index.html'}
        </span>
      </button>
    </div>

    <div className="flex flex-col gap-1 border-t border-[#3b2d22] pt-1.5">
      <button
        type="button"
        onClick={onCreateStarterMapScript}
        title="Create a starter custom JS module in map-scripts/ attached to the active game JSON"
        className="rpg-btn w-full px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 text-[#fde68a]"
      >
        <FilePlus2 size={10} />
        <span>+ New Game Script (map-scripts/)</span>
      </button>
      {editGame && (
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={onSyncActiveMapJson}
            title="Write current Editor state into its game JSON inside the zip"
            className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1"
          >
            <RefreshCw size={10} />
            <span>Sync Game JSON</span>
          </button>
          <button
            type="button"
            onClick={onSyncUiJson}
            title="Write current UI Flow layout & connections into src/ui.json inside the zip"
            className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1"
          >
            <RefreshCw size={10} className="text-[#38bdf8]" />
            <span>Sync UI JSON</span>
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={onTriggerImportZip}
        title="Load files from a .zip project archive"
        className="rpg-btn w-full px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1"
      >
        <Upload size={10} />
        <span>Import .zip</span>
      </button>
    </div>

    <div className="flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5 text-[8px]">
      <label className="inline-flex items-center gap-1.5 cursor-pointer">
        <input
          type="checkbox"
          checked={wordWrap}
          onChange={(e) => onToggleWordWrap(e.target.checked)}
          className="accent-[#e6b85f]"
        />
        <span>Word Wrap</span>
      </label>
      <button
        type="button"
        disabled={modifiedCount === 0}
        onClick={onResetAllFiles}
        title="Restore all files back to baseline"
        className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-1 disabled:opacity-40"
      >
        <RotateCcw size={9} />
        <span>Reset ({modifiedCount})</span>
      </button>
    </div>
  </div>
);
