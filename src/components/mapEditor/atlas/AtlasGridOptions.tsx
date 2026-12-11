import React, { useEffect, useState } from 'react';
import { Grid3X3, Sparkles } from 'lucide-react';
import {
  clampGridConfig,
  SpriteCollectionManifest,
  SpriteGridConfig,
} from '../../../game/atlas';

interface AtlasGridOptionsProps {
  manifest: SpriteCollectionManifest;
  onUpdateGrid: (grid: SpriteGridConfig) => void;
  onOptimizeGrid: (grid: SpriteGridConfig) => void;
  onExportPng: () => void;
  onExportJson: () => void;
}

export const AtlasGridOptions: React.FC<AtlasGridOptionsProps> = ({
  manifest,
  onUpdateGrid,
  onOptimizeGrid,
  onExportPng,
  onExportJson,
}) => {
  const [draft, setDraft] = useState<SpriteGridConfig>(() => ({ ...manifest.grid }));

  useEffect(() => {
    setDraft({ ...manifest.grid });
  }, [manifest.grid]);

  const numField = (
    label: string,
    key: keyof Omit<SpriteGridConfig, 'showLabels'>,
    min: number,
    max: number
  ) => (
    <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1">
      <span className="truncate">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={draft[key]}
        onChange={(e) =>
          setDraft((prev) => ({
            ...prev,
            [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)),
          }))
        }
        className="rpg-well font-rpg-num w-14 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
      />
    </label>
  );

  return (
    <div className="rpg-well p-1.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[8px] text-[#c7baaa]">
        <span>Sheet Size</span>
        <span className="font-rpg-num text-[#ffe9b3]">
          {manifest.sheetWidth} × {manifest.sheetHeight} px
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        {numField('Cols', 'cols', 3, 48)}
        {numField('Cell W', 'cellW', 8, 256)}
        {numField('Cell H', 'cellH', 8, 256)}
        {numField('Space X', 'spacingX', 0, 128)}
        {numField('Space Y', 'spacingY', 0, 128)}
        {numField('Pad X', 'padX', 0, 128)}
        {numField('Pad Y', 'padY', 0, 128)}
        {numField('Label H', 'labelHeight', 8, 40)}
      </div>
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={draft.showLabels}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, showLabels: e.target.checked }))
          }
          className="rpg-checkbox"
        />
        Draw grid cell labels
      </label>
      <div className="grid grid-cols-2 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => onUpdateGrid(clampGridConfig(draft))}
          className="rpg-btn-gold py-1 px-1.5 text-[8px] text-[#fff5db] inline-flex items-center justify-center gap-1"
        >
          <Grid3X3 size={10} />
          Update Grid
        </button>
        <button
          type="button"
          onClick={() => onOptimizeGrid(clampGridConfig(draft))}
          className="rpg-btn py-1 px-1.5 text-[8px] text-[#6ee7b7] inline-flex items-center justify-center gap-1"
        >
          <Sparkles size={10} />
          Optimize Grid
        </button>
        <button
          type="button"
          onClick={onExportPng}
          className="rpg-btn py-1 px-1.5 text-[8px]"
        >
          Export PNG
        </button>
        <button
          type="button"
          onClick={onExportJson}
          className="rpg-btn py-1 px-1.5 text-[8px]"
        >
          Export JSON
        </button>
      </div>
    </div>
  );
};
