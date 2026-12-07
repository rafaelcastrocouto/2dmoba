import React from 'react';
import SPRITE_COLLECTION from '../../assets/sprite-collection.json';
import { ASSET_CACHE, getSpriteDataUrl } from '../../game/sprites';
import { EditorToolId } from './types';

export interface SpriteCollectionEntry {
  key: string;
  category: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ImageBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface InspectedPixel {
  x: number;
  y: number;
  color: string;
  alpha: number;
}

export const PAINT_PALETTE_COLORS = [
  '#f4d35e',
  '#ee964b',
  '#f95738',
  '#8d3f66',
  '#6c4a8f',
  '#4b78a8',
  '#55a078',
  '#a8c66c',
  '#f5ebd1',
  '#28232d',
  '#ffffff',
  '#000000',
];

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return null;
}

export function getCanvasPixelCoords(event: React.PointerEvent<HTMLCanvasElement>): {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
} {
  const canvas = event.currentTarget;
  const bounds = canvas.getBoundingClientRect();
  const x = Math.max(
    0,
    Math.min(
      canvas.width - 1,
      Math.floor(((event.clientX - bounds.left) / Math.max(1, bounds.width)) * canvas.width)
    )
  );
  const y = Math.max(
    0,
    Math.min(
      canvas.height - 1,
      Math.floor(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * canvas.height)
    )
  );
  return { canvas, x, y };
}

export async function exportSpriteCollectionSheet(params: {
  overrides: Record<string, string>;
}): Promise<{ ok: true; dataUrl: string } | { ok: false; reason: string }> {
  const customImages = new Map<string, HTMLImageElement>();
  try {
    await Promise.all(
      Object.entries(params.overrides).map(
        ([key, dataUrl]) =>
          new Promise<void>((resolve, reject) => {
            const image = new Image();
            image.onload = () => {
              customImages.set(key, image);
              resolve();
            };
            image.onerror = () => reject(new Error(`Could not load custom sprite "${key}".`));
            image.src = dataUrl;
          })
      )
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, reason };
  }

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_COLLECTION.sheetWidth;
  canvas.height = SPRITE_COLLECTION.sheetHeight;
  const context = canvas.getContext('2d');
  if (!context) {
    return { ok: false, reason: 'canvas rendering is unavailable.' };
  }
  context.imageSmoothingEnabled = false;
  for (const sprite of SPRITE_COLLECTION.sprites) {
    const source = customImages.get(sprite.key) ?? ASSET_CACHE[sprite.key];
    if (!source) {
      return { ok: false, reason: `missing "${sprite.key}".` };
    }
    context.drawImage(
      source,
      0,
      0,
      source.width,
      source.height,
      sprite.x,
      sprite.y,
      sprite.w,
      sprite.h
    );
  }
  try {
    return { ok: true, dataUrl: canvas.toDataURL('image/png') };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, reason };
  }
}

interface PaintViewportProps {
  imageDisplayW: number;
  imageDisplayH: number;
  selectedImageSprite: SpriteCollectionEntry | undefined;
  imageCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  showGrid: boolean;
  selectedPixelArea: ImageBox | null;
  imageSelectionBox: ImageBox | null;
  hoverImagePixel: { x: number; y: number } | null;
  activeTool: EditorToolId;
  onPointerDown: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
}

export const PaintViewport: React.FC<PaintViewportProps> = ({
  imageDisplayW,
  imageDisplayH,
  selectedImageSprite,
  imageCanvasRef,
  showGrid,
  selectedPixelArea,
  imageSelectionBox,
  hoverImagePixel,
  activeTool,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
}) => (
  <div
    style={{
      width: `${imageDisplayW}px`,
      height: `${imageDisplayH}px`,
    }}
    className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38] bg-[#1e1722]"
  >
    {selectedImageSprite && (
      <>
        <svg
          viewBox={`0 0 ${selectedImageSprite.w} ${selectedImageSprite.h}`}
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            <pattern id="image-checker" width="2" height="2" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="1" height="1" fill="#2a2230" />
              <rect x="1" y="0" width="1" height="1" fill="#1e1824" />
              <rect x="0" y="1" width="1" height="1" fill="#1e1824" />
              <rect x="1" y="1" width="1" height="1" fill="#2a2230" />
            </pattern>
          </defs>
          <rect
            width={selectedImageSprite.w}
            height={selectedImageSprite.h}
            fill="url(#image-checker)"
          />
        </svg>
        <canvas
          ref={imageCanvasRef}
          aria-label={`Pixel editor for ${selectedImageSprite.key}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={onPointerLeave}
          className="pixel-img relative z-10 w-full h-full block touch-none cursor-crosshair"
        />
        <svg
          viewBox={`0 0 ${selectedImageSprite.w} ${selectedImageSprite.h}`}
          preserveAspectRatio="none"
          className="absolute inset-0 z-20 w-full h-full pointer-events-none"
        >
          {showGrid && selectedImageSprite.w <= 96 && selectedImageSprite.h <= 96 && (
            <g opacity={0.28}>
              {Array.from({ length: selectedImageSprite.w + 1 }, (_, gx) => (
                <line
                  key={`px-${gx}`}
                  x1={gx}
                  y1={0}
                  x2={gx}
                  y2={selectedImageSprite.h}
                  stroke="#d4c3a2"
                  strokeWidth={0.05}
                />
              ))}
              {Array.from({ length: selectedImageSprite.h + 1 }, (_, gy) => (
                <line
                  key={`py-${gy}`}
                  x1={0}
                  y1={gy}
                  x2={selectedImageSprite.w}
                  y2={gy}
                  stroke="#d4c3a2"
                  strokeWidth={0.05}
                />
              ))}
            </g>
          )}
          {selectedPixelArea && (
            <rect
              x={selectedPixelArea.x1}
              y={selectedPixelArea.y1}
              width={selectedPixelArea.x2 - selectedPixelArea.x1 + 1}
              height={selectedPixelArea.y2 - selectedPixelArea.y1 + 1}
              fill="rgba(56, 189, 248, 0.22)"
              stroke="#38bdf8"
              strokeWidth={Math.max(0.12, selectedImageSprite.w / 180)}
              strokeDasharray={`${Math.max(0.3, selectedImageSprite.w / 48)} ${Math.max(0.2, selectedImageSprite.w / 72)}`}
            />
          )}
          {imageSelectionBox && (
            <rect
              x={Math.min(imageSelectionBox.x1, imageSelectionBox.x2)}
              y={Math.min(imageSelectionBox.y1, imageSelectionBox.y2)}
              width={Math.abs(imageSelectionBox.x2 - imageSelectionBox.x1) + 1}
              height={Math.abs(imageSelectionBox.y2 - imageSelectionBox.y1) + 1}
              fill="rgba(56, 189, 248, 0.16)"
              stroke="#38bdf8"
              strokeWidth={Math.max(0.1, selectedImageSprite.w / 220)}
              strokeDasharray={`${Math.max(0.25, selectedImageSprite.w / 60)} ${Math.max(0.15, selectedImageSprite.w / 90)}`}
            />
          )}
          {hoverImagePixel && (
            <rect
              x={hoverImagePixel.x}
              y={hoverImagePixel.y}
              width={1}
              height={1}
              fill="none"
              stroke={
                activeTool === 'eraser'
                  ? '#f87171'
                  : activeTool === 'select'
                    ? '#38bdf8'
                    : '#fde047'
              }
              strokeWidth={0.12}
            />
          )}
        </svg>
      </>
    )}
  </div>
);

interface PaintPropertiesSectionProps {
  selectedImageSprite: SpriteCollectionEntry | undefined;
  customSprites: Record<string, string>;
  imageColor: string;
  hoverImagePixel: { x: number; y: number } | null;
  inspectedPixel: InspectedPixel | null;
  selectedPixelArea: ImageBox | null;
}

export const PaintPropertiesSection: React.FC<PaintPropertiesSectionProps> = ({
  selectedImageSprite,
  customSprites,
  imageColor,
  hoverImagePixel,
  inspectedPixel,
  selectedPixelArea,
}) => (
  <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
    {selectedImageSprite ? (
      <>
        <div className="flex items-center gap-2">
          <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
            <img
              src={customSprites[selectedImageSprite.key] ?? getSpriteDataUrl(selectedImageSprite.key)}
              alt={selectedImageSprite.key}
              className="pixel-img max-w-8 max-h-8 object-contain"
            />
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

interface PaintColorPaletteProps {
  imageColor: string;
  imageColorInput: string;
  activeTool: EditorToolId;
  onSelectPaletteColor: (hex: string) => void;
  onChangeColorInput: (raw: string) => void;
  onApplyParsedColor: (hex: string) => void;
  onResetColorInput: () => void;
}

export const PaintColorPalette: React.FC<PaintColorPaletteProps> = ({
  imageColor,
  imageColorInput,
  activeTool,
  onSelectPaletteColor,
  onChangeColorInput,
  onApplyParsedColor,
  onResetColorInput,
}) => (
  <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] text-[#ffe9b3] tracking-wider">COLOR PALETTE</span>
      <span className="font-rpg-num text-[8px] text-[#c7baaa]">{imageColor.toUpperCase()}</span>
    </div>
    <div className="rpg-well p-1.5 flex flex-col gap-2">
      <div className="grid grid-cols-6 gap-1">
        {PAINT_PALETTE_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onSelectPaletteColor(color)}
            aria-label={`Select ${color}`}
            aria-pressed={imageColor === color && activeTool === 'brush'}
            className={`w-full h-6 border-2 ${
              imageColor === color && activeTool === 'brush' ? 'border-white' : 'border-[#4d3c2b]'
            }`}
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <div className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
        <span className="shrink-0">Custom color</span>
        <div className="flex items-center gap-1.5 min-w-0">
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
            className="rpg-well font-rpg-num w-20 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <input
            type="color"
            value={imageColor}
            onChange={(event) => onSelectPaletteColor(event.target.value)}
            aria-label="Custom color picker"
            className="h-6 w-8 bg-transparent cursor-pointer shrink-0"
          />
        </div>
      </div>
    </div>
  </section>
);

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
      Every stroke automatically saves into this map’s custom sprites.
    </p>
    <div className="grid grid-cols-2 gap-1">
      <button
        type="button"
        onClick={onClearSprite}
        disabled={!imageReady}
        className="rpg-btn px-1.5 py-1 text-[8px] disabled:opacity-45"
      >
        Clear sprite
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

interface PaintSpriteCollectionProps {
  search: string;
  onSearchChange: (val: string) => void;
  selectedSpriteKey: string;
  customSprites: Record<string, string>;
  onSelectSprite: (key: string) => void;
}

export const PaintSpriteCollection: React.FC<PaintSpriteCollectionProps> = ({
  search,
  onSearchChange,
  selectedSpriteKey,
  customSprites,
  onSelectSprite,
}) => (
  <section className="flex flex-col gap-1.5 min-h-0">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] text-[#ffe9b3] tracking-wider">SPRITE COLLECTION</span>
      <span className="font-rpg-num text-[8px] text-[#c7baaa]">
        {SPRITE_COLLECTION.sprites.length} sprites
      </span>
    </div>
    <div className="rpg-well p-1.5 flex flex-col gap-1.5">
      <input
        type="search"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder="Filter sprites"
        aria-label="Filter sprites"
        className="rpg-well w-full px-1.5 py-1 text-[9px]"
      />
      <div className="max-h-64 min-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
        {SPRITE_COLLECTION.sprites
          .filter((sprite) =>
            `${sprite.key} ${sprite.category}`.toLowerCase().includes(search.toLowerCase())
          )
          .map((sprite) => {
            const edited = Boolean(customSprites[sprite.key]);
            return (
              <button
                key={sprite.key}
                type="button"
                onClick={() => onSelectSprite(sprite.key)}
                aria-pressed={selectedSpriteKey === sprite.key}
                title={`${sprite.key} (${sprite.w} × ${sprite.h})`}
                className={`rpg-btn min-w-0 px-1.5 py-1 flex items-center gap-1.5 text-left shrink-0 ${
                  selectedSpriteKey === sprite.key ? 'rpg-btn-active' : ''
                }`}
              >
                <img
                  src={customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key)}
                  alt=""
                  className="pixel-img w-7 h-7 shrink-0 object-contain"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[8px]">{sprite.key}</span>
                  <span className="block truncate text-[7px] text-[#c7baaa]">
                    {sprite.category} · {sprite.w}×{sprite.h}
                  </span>
                </span>
                {edited && (
                  <span
                    title="Edited in this map"
                    className="w-2 h-2 rounded-full bg-[#f4d35e] shrink-0"
                  />
                )}
              </button>
            );
          })}
      </div>
    </div>
  </section>
);
