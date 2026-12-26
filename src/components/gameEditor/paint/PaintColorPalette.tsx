import React from 'react';
import { Pipette, Plus } from 'lucide-react';
import { EditorToolId } from '../types';
import { normalizeHexColor } from './utils';

interface PaintColorPaletteProps {
  paletteColors: string[];
  imageColor: string;
  imageColorInput: string;
  activeTool: EditorToolId;
  onSelectPaletteColor: (hex: string) => void;
  onAddPaletteColor: (hex: string) => void;
  onRemovePaletteColor: (hex: string) => void;
  onToggleEyedropper: () => void;
  onChangeColorInput: (raw: string) => void;
  onApplyParsedColor: (hex: string) => void;
  onResetColorInput: () => void;
}

export const PaintColorPalette: React.FC<PaintColorPaletteProps> = ({
  paletteColors,
  imageColor,
  imageColorInput,
  activeTool,
  onSelectPaletteColor,
  onAddPaletteColor,
  onRemovePaletteColor,
  onToggleEyedropper,
  onChangeColorInput,
  onApplyParsedColor,
  onResetColorInput,
}) => {
  const normalizedActive = normalizeHexColor(imageColor) ?? imageColor.toLowerCase();
  const canAddCurrent = !paletteColors.includes(normalizedActive);

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider">COLOR PALETTE</span>
        <span className="font-rpg-num text-[8px] text-[#c7baaa]">{imageColor.toUpperCase()}</span>
      </div>
      <div className="rpg-well p-1.5 flex flex-col gap-2">
        <div className="grid grid-cols-6 gap-1">
          {paletteColors.map((color) => {
            const selected =
              normalizedActive === color.toLowerCase() &&
              (activeTool === 'brush' || activeTool === 'fill');
            return (
              <div key={color} className="relative group">
                <button
                  type="button"
                  onClick={() => onSelectPaletteColor(color)}
                  aria-label={`Select ${color}`}
                  aria-pressed={selected}
                  className={`w-full h-6 border-2 block ${
                    selected ? 'border-white' : 'border-[#4d3c2b]'
                  }`}
                  style={{ backgroundColor: color }}
                />
                {paletteColors.length > 1 && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onRemovePaletteColor(color);
                    }}
                    aria-label={`Remove ${color} from palette`}
                    title={`Remove ${color}`}
                    className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-none bg-[#17111a] border border-[#6d4d38] text-[#fca5a5] text-[8px] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => onAddPaletteColor(normalizedActive)}
            disabled={!canAddCurrent}
            title={
              canAddCurrent
                ? `Add ${normalizedActive.toUpperCase()} to palette`
                : 'Current color is already in palette'
            }
            aria-label="Add current color to palette"
            className="rpg-btn w-full h-6 p-0 flex items-center justify-center disabled:opacity-40"
          >
            <Plus size={12} />
          </button>
        </div>
        <div className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1.5 border-t border-[#3b2d22] pt-1.5">
          <span className="shrink-0">Custom</span>
          <div className="flex items-center gap-1 min-w-0">
            <input
              type="text"
              value={imageColorInput}
              onChange={(event) => {
                const nextVal = event.target.value;
                onChangeColorInput(nextVal);
                const parsed = normalizeHexColor(nextVal);
                if (parsed) {
                  onApplyParsedColor(parsed);
                }
              }}
              onBlur={() => {
                const parsed = normalizeHexColor(imageColorInput);
                if (parsed) {
                  onApplyParsedColor(parsed);
                  onChangeColorInput(parsed);
                } else {
                  onResetColorInput();
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  const parsed = normalizeHexColor(imageColorInput);
                  if (parsed) {
                    onApplyParsedColor(parsed);
                    onChangeColorInput(parsed);
                  } else {
                    onResetColorInput();
                  }
                }
              }}
              placeholder="#f4d35e"
              aria-label="Custom color hex"
              className="rpg-well font-rpg-num w-[70px] px-1.5 py-1 text-[9px] text-[#ffe9b3]"
            />
            <input
              type="color"
              value={imageColor}
              onChange={(event) => onSelectPaletteColor(event.target.value)}
              aria-label="Custom color picker"
              className="h-6 w-7 bg-transparent cursor-pointer shrink-0"
            />
            <button
              type="button"
              onClick={onToggleEyedropper}
              aria-label="Pick color from sprite canvas"
              aria-pressed={activeTool === 'eyedropper'}
              title="Color picker (eyedropper) — also right-click with Draw"
              className={`rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 ${
                activeTool === 'eyedropper' ? 'rpg-btn-active' : ''
              }`}
            >
              <Pipette size={12} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
