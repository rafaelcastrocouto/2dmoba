import React from 'react';
import { getSpriteDataUrl } from '../../../game/sprites';
import { ImageBox, InspectedPixel, SpriteCollectionEntry } from './utils';

interface PaintPropertiesSectionProps {
  selectedImageSprite: SpriteCollectionEntry | undefined;
  selectedSprites?: SpriteCollectionEntry[];
  customSprites: Record<string, string>;
  imageColor: string;
  hoverImagePixel: { x: number; y: number } | null;
  inspectedPixel: InspectedPixel | null;
  selectedPixelArea: ImageBox | null;
  onFocusSprite?: (key: string) => void;
}

export const PaintPropertiesSection: React.FC<PaintPropertiesSectionProps> = ({
  selectedImageSprite,
  selectedSprites = [],
  customSprites,
  imageColor,
  hoverImagePixel,
  inspectedPixel,
  selectedPixelArea,
  onFocusSprite,
}) => (
  <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
    {selectedSprites.length > 1 && (
      <div className="border-b border-[#3b2d22] pb-1.5 flex flex-col gap-1">
        <div className="text-[9px] text-[#7dd3fc]">
          {selectedSprites.length} sprites selected
        </div>
        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
          {selectedSprites.map((sp) => {
            const url = customSprites[sp.key] ?? getSpriteDataUrl(sp.key);
            const active = selectedImageSprite?.key === sp.key;
            return (
              <button
                key={sp.key}
                type="button"
                onClick={() => onFocusSprite?.(sp.key)}
                title={`${sp.key} (${sp.w}×${sp.h})`}
                className={`rpg-btn p-0.5 ${active ? 'rpg-btn-active' : ''}`}
              >
                {url ? (
                  <img src={url} alt={sp.key} className="pixel-img w-5 h-5 object-contain" />
                ) : (
                  <span className="w-5 h-5 block" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    )}
    {selectedImageSprite ? (
      <>
        <div className="flex items-center gap-2">
          <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
            {(() => {
              const previewUrl =
                customSprites[selectedImageSprite.key] ??
                getSpriteDataUrl(selectedImageSprite.key);
              return previewUrl ? (
                <img
                  src={previewUrl}
                  alt={selectedImageSprite.key}
                  className="pixel-img max-w-8 max-h-8 object-contain"
                />
              ) : null;
            })()}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-[#fff5db] truncate">{selectedImageSprite.key}</div>
            <div className="text-[9px] text-[#c7baaa] truncate">{selectedImageSprite.category}</div>
            <div className="text-[8px] text-[#e6b85f] truncate">
              {customSprites[selectedImageSprite.key]
                ? 'Edited · Auto-saved to map'
                : 'Default sprite'}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2] border-t border-[#3b2d22] pt-1.5">
          <span>Dimensions</span>
          <span className="font-rpg-num text-right text-[#ffe9b3]">
            {selectedImageSprite.w} × {selectedImageSprite.h} px
          </span>
          <span>Active color</span>
          <span className="font-rpg-num text-right text-[#ffe9b3] inline-flex items-center justify-end gap-1.5">
            <span
              className="w-3 h-3 border border-[#4d3c2b] inline-block"
              style={{ backgroundColor: imageColor }}
            />
            {imageColor.toUpperCase()}
          </span>
          <span>Pixel</span>
          <span className="font-rpg-num text-right text-[#ffe9b3]">
            {hoverImagePixel
              ? `${hoverImagePixel.x}, ${hoverImagePixel.y}`
              : inspectedPixel
                ? `${inspectedPixel.x}, ${inspectedPixel.y}`
                : '—'}
          </span>
          {inspectedPixel && (
            <>
              <span>Picked RGBA</span>
              <span className="font-rpg-num text-right text-[#ffe9b3]">
                {inspectedPixel.alpha === 0
                  ? 'Transparent'
                  : `${inspectedPixel.color.toUpperCase()} (${inspectedPixel.alpha})`}
              </span>
            </>
          )}
          {selectedPixelArea && (
            <>
              <span>Selection</span>
              <span className="font-rpg-num text-right text-[#7dd3fc]">
                {selectedPixelArea.x2 - selectedPixelArea.x1 + 1} ×{' '}
                {selectedPixelArea.y2 - selectedPixelArea.y1 + 1} px
              </span>
            </>
          )}
        </div>
      </>
    ) : (
      <div className="text-[9px] text-[#c7baaa]">Select a sprite from the collection.</div>
    )}
  </div>
);
