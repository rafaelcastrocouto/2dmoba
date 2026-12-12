import React from 'react';
import { LayoutGrid, Link2, RotateCcw } from 'lucide-react';

interface UiLayerOptionsProps {
  snapToGrid: boolean;
  showArrowLabels: boolean;
  isAddingConnection: boolean;
  pendingConnectSourceId: string | null;
  onSnapToGridChange: (next: boolean) => void;
  onShowArrowLabelsChange: (next: boolean) => void;
  onToggleAddConnectionTool: () => void;
  onAutoLayout: () => void;
  onResetDefaults: () => void;
}

export const UiLayerOptions: React.FC<UiLayerOptionsProps> = ({
  snapToGrid,
  showArrowLabels,
  isAddingConnection,
  pendingConnectSourceId,
  onSnapToGridChange,
  onShowArrowLabelsChange,
  onToggleAddConnectionTool,
  onAutoLayout,
  onResetDefaults,
}) => (
  <div className="rpg-well p-2 flex flex-col gap-2 text-[9.5px] text-[#d4c3a2]">
    <label className="flex items-center justify-between gap-2 cursor-pointer">
      <span>Snap Screen Boxes</span>
      <input
        type="checkbox"
        checked={snapToGrid}
        onChange={(e) => onSnapToGridChange(e.target.checked)}
        className="accent-[#e6b85f]"
      />
    </label>
    <label className="flex items-center justify-between gap-2 cursor-pointer">
      <span>Show All Signal Labels</span>
      <input
        type="checkbox"
        checked={showArrowLabels}
        onChange={(e) => onShowArrowLabelsChange(e.target.checked)}
        className="accent-[#e6b85f]"
      />
    </label>

    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
      <button
        type="button"
        onClick={onToggleAddConnectionTool}
        className={`rpg-btn px-2 py-1 text-[8.5px] inline-flex items-center justify-center gap-1 ${
          isAddingConnection ? 'rpg-btn-active' : ''
        }`}
      >
        <Link2 size={11} />
        {pendingConnectSourceId ? 'Pick Target...' : 'Connect'}
      </button>
      <button
        type="button"
        onClick={onAutoLayout}
        className="rpg-btn px-2 py-1 text-[8.5px] inline-flex items-center justify-center gap-1"
      >
        <LayoutGrid size={11} />
        Auto-Layout
      </button>
    </div>

    <button
      type="button"
      onClick={onResetDefaults}
      className="rpg-btn px-2 py-1 text-[8.5px] inline-flex items-center justify-center gap-1 text-[#fde68a]"
    >
      <RotateCcw size={11} />
      Restore Default UI Flow
    </button>
  </div>
);
