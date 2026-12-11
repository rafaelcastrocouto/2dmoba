import React from 'react';

interface PaintLayerOptionsProps {
  imageReady: boolean;
  canRevert: boolean;
  onClearSprite: () => void;
  onRevertSprite: () => void;
  onExportPng: () => void;
  onExportSheet: () => void;
}

export const PaintLayerOptions: React.FC<PaintLayerOptionsProps> = ({
  imageReady,
  canRevert,
  onClearSprite,
  onRevertSprite,
  onExportPng,
  onExportSheet,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <p className="text-[8px] text-[#c7baaa] m-0">
      Every stroke automatically saves into the active layer sprite.
    </p>
    <div className="grid grid-cols-2 gap-1">
      <button
        type="button"
        onClick={onClearSprite}
        disabled={!imageReady}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        Clear layer
      </button>
      <button
        type="button"
        onClick={onRevertSprite}
        disabled={!canRevert}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        Revert default
      </button>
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
