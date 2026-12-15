import React, { useState } from 'react';
import { Grid, Maximize2 } from 'lucide-react';
import { MapMirrorAxis } from '../../../game/constants';
import { getSpriteDataUrl } from '../../../game/sprites';
import {
  EditorToolId,
  getMirrorGuideLines,
  ImageSpriteLayer,
  mirrorGridCell,
} from '../types';
import { ImageBox, SpriteCollectionEntry } from './utils';

interface PaintViewportProps {
  imageDisplayW: number;
  imageDisplayH: number;
  selectedImageSprite: SpriteCollectionEntry | undefined;
  selectedSprites?: SpriteCollectionEntry[];
  onFocusSpriteKey?: (key: string) => void;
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
  selectedSprites = [],
  onFocusSpriteKey,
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
  const [multiViewMode, setMultiViewMode] = useState<'canvas' | 'grid'>('canvas');
  const effectiveLayers: ImageSpriteLayer[] =
    layers && layers.length > 0
      ? layers
      : selectedImageSprite
        ? [{ id: 'base', spriteKey: selectedImageSprite.key, visible: true, opacity: 1 }]
        : [];
  const resolvedActiveId = activeLayerId ?? effectiveLayers[effectiveLayers.length - 1]?.id ?? 'base';
  const isMulti = selectedSprites.length > 1;

  return (
    <div className="flex-none m-auto flex flex-col items-center gap-2 max-w-full">
      {isMulti && (
        <div className="rpg-panel px-2 py-1.5 flex flex-col gap-1.5 max-w-[min(92vw,720px)]">
          <div className="flex items-center justify-between gap-2 text-[8px] text-[#ffe9b3]">
            <span>
              MULTI-SPRITE ({selectedSprites.length} selected · active:{' '}
              <span className="text-[#7dd3fc]">{selectedImageSprite?.key}</span>)
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMultiViewMode('canvas')}
                className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-1 ${
                  multiViewMode === 'canvas' ? 'rpg-btn-active' : ''
                }`}
              >
                <Maximize2 size={10} />
                Canvas + Strip
              </button>
              <button
                type="button"
                onClick={() => setMultiViewMode('grid')}
                className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-1 ${
                  multiViewMode === 'grid' ? 'rpg-btn-active' : ''
                }`}
              >
                <Grid size={10} />
                Grid ({selectedSprites.length})
              </button>
            </div>
          </div>

          {multiViewMode === 'canvas' ? (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {selectedSprites.map((sp) => {
                const thumbUrl = customSprites[sp.key] ?? getSpriteDataUrl(sp.key);
                const isFocused = selectedImageSprite?.key === sp.key;
                return (
                  <button
                    key={sp.key}
                    type="button"
                    onClick={() => onFocusSpriteKey?.(sp.key)}
                    title={`Edit ${sp.key} (${sp.w}×${sp.h})`}
                    className={`rpg-btn px-1.5 py-1 flex items-center gap-1 shrink-0 ${
                      isFocused ? 'rpg-btn-active' : ''
                    }`}
                  >
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt=""
                        className="pixel-img w-6 h-6 object-contain shrink-0"
                      />
                    )}
                    <span className="text-[8px] max-w-20 truncate">{sp.key}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5 max-h-56 overflow-y-auto p-1">
              {selectedSprites.map((sp) => {
                const thumbUrl = customSprites[sp.key] ?? getSpriteDataUrl(sp.key);
                const isFocused = selectedImageSprite?.key === sp.key;
                return (
                  <button
                    key={sp.key}
                    type="button"
                    onClick={() => {
                      onFocusSpriteKey?.(sp.key);
                      setMultiViewMode('canvas');
                    }}
                    className={`rpg-well p-1.5 flex flex-col items-center gap-1 text-center ${
                      isFocused ? 'ring-2 ring-[#38bdf8]' : 'hover:ring-1 hover:ring-[#e6b85f]'
                    }`}
                  >
                    <div className="w-14 h-14 flex items-center justify-center bg-[var(--ui-stage-bg)] border border-[#4d3c2b]">
                      {thumbUrl && (
                        <img
                          src={thumbUrl}
                          alt={sp.key}
                          className="pixel-img max-w-12 max-h-12 object-contain"
                        />
                      )}
                    </div>
                    <span className="text-[8px] text-[#ffe9b3] truncate w-full">{sp.key}</span>
                    <span className="text-[7px] text-[#c7baaa] font-rpg-num">
                      {sp.w}×{sp.h}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div
        style={{
          width: `${imageDisplayW}px`,
          height: `${imageDisplayH}px`,
        }}
        className="flex-none shrink-0 relative shadow-[0_0_0_2px_#6d4d38] bg-[var(--ui-stage-bg)]"
      >
      {selectedImageSprite && (
        <>
          <svg
            viewBox={`0 0 ${selectedImageSprite.w} ${selectedImageSprite.h}`}
            preserveAspectRatio="none"
            className="sprite-preserve absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <pattern id="image-checker" width="2" height="2" patternUnits="userSpaceOnUse">
                <rect x="0" y="0" width="1" height="1" fill="var(--ui-checker-a)" />
                <rect x="1" y="0" width="1" height="1" fill="var(--ui-checker-b)" />
                <rect x="0" y="1" width="1" height="1" fill="var(--ui-checker-b)" />
                <rect x="1" y="1" width="1" height="1" fill="var(--ui-checker-a)" />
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
                    strokeWidth={Math.max(
                      0.1,
                      Math.min(selectedImageSprite.w, selectedImageSprite.h) / 140
                    )}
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
              activeTool !== 'eyedropper' &&
              (() => {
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
    </div>
  );
};
