import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Layers, Minus, Pencil, Pipette, Plus, Trash2 } from 'lucide-react';
import {
  getGridSlotMetrics,
  SPRITE_CATEGORIES,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteSheetEntry,
} from '../../game/atlas';
import { MapMirrorAxis } from '../../game/constants';
import { ASSET_CACHE, getSpriteDataUrl } from '../../game/sprites';
import {
  EditorToolId,
  getMirrorGuideLines,
  ImageSpriteLayer,
  mirrorGridCell,
} from './types';

export type SpriteCollectionEntry = SpriteSheetEntry;

export function createBlankSpriteDataUrl(w: number, h: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.min(512, Math.round(w)));
  canvas.height = Math.max(4, Math.min(512, Math.round(h)));
  return canvas.toDataURL('image/png');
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
  manifest: SpriteCollectionManifest;
  overrides: Record<string, string>;
  drawGuides?: boolean;
}): Promise<{ ok: true; dataUrl: string } | { ok: false; reason: string }> {
  const { manifest, overrides, drawGuides = false } = params;
  const customImages = new Map<string, HTMLImageElement>();
  try {
    await Promise.all(
      Object.entries(overrides).map(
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
  canvas.width = manifest.sheetWidth;
  canvas.height = manifest.sheetHeight;
  const context = canvas.getContext('2d');
  if (!context) {
    return { ok: false, reason: 'canvas rendering is unavailable.' };
  }
  context.imageSmoothingEnabled = false;

  if (drawGuides && manifest.grid) {
    const grid = manifest.grid;
    const totalRows = Math.max(
      1,
      ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))
    );
    context.strokeStyle = 'rgba(120, 96, 72, 0.25)';
    context.lineWidth = 1;
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const m = getGridSlotMetrics(c, r, 1, 1, grid);
        context.strokeRect(m.slotX - 0.5, m.contentY - 0.5, m.slotW + 1, m.contentH + 1);
      }
    }
    if (grid.showLabels && grid.labelHeight > 0) {
      context.font = 'bold 9px monospace';
      context.textBaseline = 'bottom';
      context.fillStyle = '#d4c3a2';
      for (const sprite of manifest.sprites) {
        const m = getGridSlotMetrics(
          sprite.col ?? 0,
          sprite.row ?? 0,
          sprite.spanCols ?? 1,
          sprite.spanRows ?? 1,
          grid
        );
        const label =
          sprite.key.length * 5 > m.slotW
            ? sprite.key.slice(0, Math.max(3, Math.floor(m.slotW / 5)))
            : sprite.key;
        context.fillText(label, m.slotX, m.contentY - 2);
      }
    }
  }

  for (const sprite of manifest.sprites) {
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
  layers?: ImageSpriteLayer[];
  activeLayerId?: string;
  customSprites?: Record<string, string>;
  imageCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  showGrid: boolean;
  mirrorSymmetry?: boolean;
  mirrorAxis?: MapMirrorAxis;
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
  layers,
  activeLayerId,
  customSprites = {},
  imageCanvasRef,
  showGrid,
  mirrorSymmetry = false,
  mirrorAxis = 'diagonal_point',
  selectedPixelArea,
  imageSelectionBox,
  hoverImagePixel,
  activeTool,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
}) => {
  const effectiveLayers: ImageSpriteLayer[] =
    layers && layers.length > 0
      ? layers
      : selectedImageSprite
        ? [{ id: 'base', spriteKey: selectedImageSprite.key, visible: true, opacity: 1 }]
        : [];
  const resolvedActiveId = activeLayerId ?? effectiveLayers[effectiveLayers.length - 1]?.id ?? 'base';

  return (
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
          {effectiveLayers.map((layer, index) => {
            const zIndex = index + 2;
            if (layer.id === resolvedActiveId) {
              return (
                <canvas
                  key={layer.id}
                  ref={imageCanvasRef}
                  aria-label={`Pixel editor for ${selectedImageSprite.key}`}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerCancel}
                  onPointerLeave={onPointerLeave}
                  onContextMenu={(event) => event.preventDefault()}
                  style={{
                    zIndex,
                    opacity: layer.visible ? layer.opacity : 0,
                  }}
                  className="pixel-img absolute inset-0 w-full h-full block touch-none cursor-crosshair"
                />
              );
            }
            if (!layer.visible) return null;
            const url = customSprites[layer.spriteKey] ?? getSpriteDataUrl(layer.spriteKey);
            if (!url) return null;
            return (
              <img
                key={layer.id}
                src={url}
                alt=""
                style={{
                  zIndex,
                  opacity: layer.opacity,
                }}
                className="pixel-img absolute inset-0 w-full h-full object-fill pointer-events-none select-none"
              />
            );
          })}
          <svg
            viewBox={`0 0 ${selectedImageSprite.w} ${selectedImageSprite.h}`}
            preserveAspectRatio="none"
            style={{ zIndex: effectiveLayers.length + 5 }}
            className="absolute inset-0 w-full h-full pointer-events-none"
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
          {mirrorSymmetry &&
            getMirrorGuideLines(selectedImageSprite.w, selectedImageSprite.h, mirrorAxis).map(
              (line, idx) => (
                <line
                  key={`img-mirror-${idx}`}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke="#38bdf8"
                  strokeWidth={Math.max(0.1, Math.min(selectedImageSprite.w, selectedImageSprite.h) / 140)}
                  strokeDasharray={`${Math.max(0.4, selectedImageSprite.w / 24)} ${Math.max(0.3, selectedImageSprite.w / 32)}`}
                  opacity={0.72}
                />
              )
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
                  : activeTool === 'select' || activeTool === 'eyedropper'
                    ? '#38bdf8'
                    : '#fde047'
              }
              strokeWidth={0.12}
            />
          )}
          {mirrorSymmetry &&
            hoverImagePixel &&
            activeTool !== 'select' &&
            activeTool !== 'eyedropper' && (() => {
            const mirrored = mirrorGridCell(
              hoverImagePixel.x,
              hoverImagePixel.y,
              selectedImageSprite.w,
              selectedImageSprite.h,
              mirrorAxis
            );
            if (mirrored.col === hoverImagePixel.x && mirrored.row === hoverImagePixel.y) {
              return null;
            }
            return (
              <rect
                x={mirrored.col}
                y={mirrored.row}
                width={1}
                height={1}
                fill="none"
                stroke={activeTool === 'eraser' ? '#fca5a5' : '#38bdf8'}
                strokeWidth={0.12}
                strokeDasharray="0.25 0.15"
                opacity={0.85}
              />
            );
          })()}
        </svg>
      </>
    )}
  </div>
  );
};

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

interface PaintLayersBoxProps {
  layers: ImageSpriteLayer[];
  activeLayerId: string;
  customSprites: Record<string, string>;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectLayer: (layerId: string) => void;
  onToggleLayerVisibility: (layerId: string) => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onChangeLayerOpacity: (layerId: string, opacity: number) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onAddLayer: () => void;
  onDeleteLayer: (layerId: string) => void;
  onMergeVisible: () => void;
}

export const PaintLayersBox: React.FC<PaintLayersBoxProps> = ({
  layers,
  activeLayerId,
  customSprites,
  eyeIconUrl,
  layersIconUrl,
  onSelectLayer,
  onToggleLayerVisibility,
  onRenameLayer,
  onChangeLayerOpacity,
  onMoveLayer,
  onAddLayer,
  onDeleteLayer,
  onMergeVisible,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const displayLayers = [...layers].reverse();
  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[layers.length - 1];
  const activeIndex = layers.findIndex((l) => l.id === activeLayer?.id);

  const commitRename = (layerId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameLayer(layerId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
          <span>LAYERS</span>
        </div>
        <div className="flex items-center gap-1">
          {layers.length > 1 && (
            <button
              type="button"
              onClick={onMergeVisible}
              title="Flatten visible layers onto base sprite"
              className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
            >
              <Layers size={10} />
              <span>Merge</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddLayer}
            title="Create new sprite layer"
            aria-label="New sprite layer"
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Plus size={10} />
            <span>New</span>
          </button>
        </div>
      </div>

      <div className="rpg-well p-1 flex flex-col gap-1 max-h-44 overflow-y-auto">
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeLayer?.id;
          const thumbUrl = customSprites[layer.spriteKey] ?? getSpriteDataUrl(layer.spriteKey);
          const layerLabel = layer.name || layer.spriteKey;
          const isEditing = editingId === layer.id;
          return (
            <div
              key={layer.id}
              className={`flex items-center gap-1 ${isActive ? 'ring-1 ring-[#e6b85f]' : ''}`}
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitRename(layer.id, layerLabel);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onBlur={() => commitRename(layer.id, layerLabel)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                    autoFocus
                    aria-label={`Rename ${layerLabel} layer`}
                    className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[8px] text-[#ffe9b3]"
                  />
                  <button
                    type="submit"
                    aria-label="Confirm layer name"
                    className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                  >
                    <Check size={10} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectLayer(layer.id)}
                  onDoubleClick={() => {
                    setEditingId(layer.id);
                    setEditDraft(layerLabel);
                  }}
                  aria-pressed={isActive}
                  title={`Click to select "${layerLabel}", double-click to rename`}
                  className={`rpg-btn px-1.5 py-1 text-[8px] flex-1 min-w-0 flex items-center gap-1.5 text-left ${
                    layer.visible ? '' : 'opacity-55'
                  } ${isActive ? 'rpg-btn-active' : ''}`}
                >
                  <span className="rpg-well w-5 h-5 flex items-center justify-center shrink-0 overflow-hidden">
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt=""
                        className="pixel-img max-w-[18px] max-h-[18px] object-contain"
                      />
                    )}
                  </span>
                  <span className="truncate flex-1">{layerLabel}</span>
                  <span className="font-rpg-num text-[7px] text-[#c7baaa] shrink-0">
                    {Math.round(layer.opacity * 100)}%
                  </span>
                </button>
              )}
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(layer.id);
                    setEditDraft(layerLabel);
                  }}
                  aria-label={`Rename ${layerLabel} layer`}
                  title={`Rename ${layerLabel}`}
                  className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                >
                  <Pencil size={9} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleLayerVisibility(layer.id)}
                aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layerLabel} layer`}
                aria-pressed={layer.visible}
                className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
              >
                {eyeIconUrl && (
                  <img
                    src={eyeIconUrl}
                    alt=""
                    className={`pixel-img w-3 h-3 ${layer.visible ? '' : 'grayscale opacity-50'}`}
                  />
                )}
              </button>
              {layers.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteLayer(layer.id)}
                  aria-label={`Delete ${layerLabel} layer`}
                  title="Delete layer"
                  className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
                >
                  <Trash2 size={10} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {activeLayer && (
        <div className="rpg-well px-1.5 py-1 flex items-center justify-between gap-1.5 text-[8px] text-[#d4c3a2]">
          <span className="shrink-0">Opacity</span>
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={Math.round(activeLayer.opacity * 100)}
            onChange={(e) => onChangeLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
            aria-label="Active layer opacity"
            className="flex-1 min-w-0 accent-[#e6b85f]"
          />
          <span className="font-rpg-num w-7 text-right text-[#ffe9b3]">
            {Math.round(activeLayer.opacity * 100)}%
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={activeIndex < 0 || activeIndex >= layers.length - 1}
              onClick={() => onMoveLayer(activeLayer.id, 'up')}
              aria-label="Move layer up"
              title="Move layer up"
              className="rpg-btn w-5 h-5 p-0 flex items-center justify-center disabled:opacity-40"
            >
              <ArrowUp size={10} />
            </button>
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onMoveLayer(activeLayer.id, 'down')}
              aria-label="Move layer down"
              title="Move layer down"
              className="rpg-btn w-5 h-5 p-0 flex items-center justify-center disabled:opacity-40"
            >
              <ArrowDown size={10} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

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

interface PaintSpriteCollectionProps {
  sprites: SpriteCollectionEntry[];
  search: string;
  onSearchChange: (val: string) => void;
  selectedSpriteKey: string;
  customSprites: Record<string, string>;
  onSelectSprite: (key: string) => void;
  onCreateSprite: (spec: {
    key: string;
    category: SpriteCategory;
    w: number;
    h: number;
  }) => { ok: boolean; error?: string };
  onDeleteSprite: (key: string) => void;
}

export const PaintSpriteCollection: React.FC<PaintSpriteCollectionProps> = ({
  sprites,
  search,
  onSearchChange,
  selectedSpriteKey,
  customSprites,
  onSelectSprite,
  onCreateSprite,
  onDeleteSprite,
}) => {
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newCategory, setNewCategory] = useState<SpriteCategory>('tiles');
  const [newW, setNewW] = useState(32);
  const [newH, setNewH] = useState(32);
  const [createError, setCreateError] = useState('');

  const handleConfirmCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const res = onCreateSprite({
      key: newKey.trim(),
      category: newCategory,
      w: newW,
      h: newH,
    });
    if (!res.ok) {
      setCreateError(res.error ?? 'Could not create sprite.');
      return;
    }
    setCreateError('');
    setNewKey('');
    setCreating(false);
  };

  return (
    <section className="flex flex-col gap-1.5 min-h-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider truncate">
          SPRITE COLLECTION
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <span className="font-rpg-num text-[8px] text-[#c7baaa] mr-0.5">
            {sprites.length}
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setCreateError('');
              setCreating((v) => !v);
            }}
            aria-label="Create new sprite"
            title="Create new sprite in collection"
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
              creating ? 'rpg-btn-active' : ''
            }`}
          >
            <Plus size={10} />
            New
          </button>
          <button
            type="button"
            disabled={sprites.length <= 1 || !selectedSpriteKey}
            onClick={() => {
              setCreating(false);
              setConfirmDelete((v) => !v);
            }}
            aria-label="Delete selected sprite"
            title="Delete selected sprite from collection"
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 disabled:opacity-40 ${
              confirmDelete ? 'rpg-btn-active' : ''
            }`}
          >
            <Minus size={10} />
            Del
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleConfirmCreate} className="rpg-well p-1.5 flex flex-col gap-1.5 text-[9px]">
          <div className="text-[8px] uppercase tracking-wider text-[#b7d68b]">
            New Sprite Entry
          </div>
          <input
            type="text"
            value={newKey}
            onChange={(e) => {
              setNewKey(e.target.value);
              setCreateError('');
            }}
            placeholder="sprite_key_name"
            aria-label="New sprite key"
            className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as SpriteCategory)}
            aria-label="New sprite category"
            className="rpg-well px-1 py-1 text-[9px] text-[#ffe9b3]"
          >
            {SPRITE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-1">
            <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1">
              <span>W</span>
              <input
                type="number"
                min={4}
                max={512}
                value={newW}
                onChange={(e) => setNewW(Math.max(4, Math.min(512, Number(e.target.value) || 32)))}
                className="rpg-well font-rpg-num w-14 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
              />
            </label>
            <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1">
              <span>H</span>
              <input
                type="number"
                min={4}
                max={512}
                value={newH}
                onChange={(e) => setNewH(Math.max(4, Math.min(512, Number(e.target.value) || 32)))}
                className="rpg-well font-rpg-num w-14 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
              />
            </label>
          </div>
          {createError && <div className="text-[8px] text-[#f87171]">{createError}</div>}
          <div className="grid grid-cols-2 gap-1">
            <button type="submit" className="rpg-btn-gold py-1 text-[8px] text-[#fff5db]">
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rpg-btn py-1 text-[8px]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {confirmDelete && selectedSpriteKey && (
        <div className="rpg-well p-1.5 flex items-center justify-between gap-1.5 text-[8px] border border-[#f87171]/60">
          <span className="truncate text-[#fca5a5]">Delete "{selectedSpriteKey}"?</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDeleteSprite(selectedSpriteKey);
                setConfirmDelete(false);
              }}
              className="rpg-btn px-1.5 py-0.5 text-[8px] text-[#fca5a5]"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rpg-btn px-1.5 py-0.5 text-[8px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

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
          {sprites
            .filter((sprite) =>
              `${sprite.key} ${sprite.category}`.toLowerCase().includes(search.toLowerCase())
            )
            .map((sprite) => {
              const edited = Boolean(customSprites[sprite.key]);
              return (
                <button
                  key={sprite.key}
                  type="button"
                  onClick={() => {
                    onSelectSprite(sprite.key);
                    setConfirmDelete(false);
                  }}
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
                      title="Edited or custom in this map"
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
};
