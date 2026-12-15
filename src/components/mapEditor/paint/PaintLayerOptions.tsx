import React from 'react';

interface PaintLayerOptionsProps {
  imageReady: boolean;
  canRevert: boolean;
  selectedCount?: number;
  onClearSprite: () => void;
  onRevertSprite: () => void;
  onExportPng: () => void;
  onExportSheet: () => void;
  onFlipBatchHorizontal?: () => void;
  onExportSelectedSheet?: () => void;
}

export const PaintLayerOptions: React.FC<PaintLayerOptionsProps> = ({
  imageReady,
  canRevert,
  selectedCount = 1,
  onClearSprite,
  onRevertSprite,
  onExportPng,
  onExportSheet,
  onFlipBatchHorizontal,
  onExportSelectedSheet,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <p className="text-[8px] text-[#c7baaa] m-0">
      {selectedCount > 1
        ? `Batch actions apply to all ${selectedCount} selected sprites.`
        : 'Every stroke automatically saves into the active layer sprite.'}
    </p>
    <div className="grid grid-cols-2 gap-1">
      <button
        type="button"
        onClick={onClearSprite}
        disabled={!imageReady}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        {selectedCount > 1 ? `Clear (${selectedCount})` : 'Clear layer'}
      </button>
      <button
        type="button"
        onClick={onRevertSprite}
        disabled={!canRevert}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        {selectedCount > 1 ? `Revert (${selectedCount})` : 'Revert default'}
      </button>
      {selectedCount > 1 && onFlipBatchHorizontal && (
        <button
          type="button"
          onClick={onFlipBatchHorizontal}
          disabled={!imageReady}
          className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
        >
          Flip H ({selectedCount})
        </button>
      )}
      {selectedCount > 1 && onExportSelectedSheet && (
        <button
          type="button"
          onClick={onExportSelectedSheet}
          disabled={!imageReady}
          className="rpg-btn px-1.5 py-1 text-[8px] text-[#7dd3fc] disabled:opacity-45"
        >
          Export Sel ({selectedCount})
        </button>
      )}
      <button
        type="button"
        onClick={onExportPng}
        disabled={!imageReady}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        Export PNG
      </button>
      <button
        type="button"
        onClick={onExportSheet}
        disabled={!imageReady}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        Export Sheet
      </button>
    </div>
  </div>
);
