import React, { useMemo, useState } from 'react';
import {
  getGridSlotMetrics,
  SpriteCollectionManifest,
  SpriteSheetEntry,
} from '../../../game/atlas';
import { getSpriteDataUrl } from '../../../game/sprites';
import { EditorToolId } from '../types';

interface AtlasViewportProps {
  manifest: SpriteCollectionManifest;
  customSprites: Record<string, string>;
  selectedSpriteKey: string;
  showGrid: boolean;
  activeTool: EditorToolId;
  zoom: number;
  viewportSize: { w: number; h: number };
  onSelectSprite: (key: string) => void;
  onDeleteSprite: (key: string) => void;
}

export const AtlasViewport: React.FC<AtlasViewportProps> = ({
  manifest,
  customSprites,
  selectedSpriteKey,
  showGrid,
  activeTool,
  zoom,
  viewportSize,
  onSelectSprite,
  onDeleteSprite,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const { displayW, displayH } = useMemo(() => {
    const pad = 32;
    const availW = Math.max(180, viewportSize.w - pad);
    const availH = Math.max(160, viewportSize.h - pad);
    const fitScale = Math.min(availW / manifest.sheetWidth, availH / manifest.sheetHeight);
    const minScale = Math.min(1, Math.max(140 / manifest.sheetWidth, 140 / manifest.sheetHeight));
    const scale = Math.max(minScale, fitScale * zoom);
    return {
      displayW: Math.round(manifest.sheetWidth * scale),
      displayH: Math.round(manifest.sheetHeight * scale),
    };
  }, [manifest.sheetWidth, manifest.sheetHeight, viewportSize, zoom]);

  const grid = manifest.grid;
  const totalRows = useMemo(
    () => Math.max(1, ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))),
    [manifest.sprites]
  );

  // Compute bounding rectangles for each 3x3 autotile group visible on the sheet
  const autotileBlocks = useMemo(() => {
    const groups = new Map<string, SpriteSheetEntry[]>();
    for (const s of manifest.sprites) {
      if (s.autotileGroup) {
        const list = groups.get(s.autotileGroup) ?? [];
        list.push(s);
        groups.set(s.autotileGroup, list);
      }
    }
    const result: Array<{ id: string; x: number; y: number; w: number; h: number }> = [];
    for (const [id, members] of groups.entries()) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const m of members) {
        const metrics = getGridSlotMetrics(
          m.col ?? 0,
          m.row ?? 0,
          m.spanCols ?? 1,
          m.spanRows ?? 1,
          grid
        );
        minX = Math.min(minX, metrics.slotX);
        minY = Math.min(minY, metrics.slotY);
        maxX = Math.max(maxX, metrics.slotX + metrics.slotW);
        maxY = Math.max(maxY, metrics.contentY + metrics.contentH);
      }
      if (Number.isFinite(minX)) {
        result.push({ id, x: minX - 2, y: minY - 2, w: maxX - minX + 4, h: maxY - minY + 4 });
      }
    }
    return result;
  }, [manifest.sprites, grid]);

  return (
    <div
      style={{ width: `${displayW}px`, height: `${displayH}px` }}
      className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38] bg-[#18121c]"
    >
      <svg
        viewBox={`0 0 ${manifest.sheetWidth} ${manifest.sheetHeight}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block select-none"
        onPointerLeave={() => setHoveredKey(null)}
      >
        <defs>
          <pattern id="atlas-checker" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="8" height="8" fill="#211926" />
            <rect x="8" y="0" width="8" height="8" fill="#1a141f" />
            <rect x="0" y="8" width="8" height="8" fill="#1a141f" />
            <rect x="8" y="8" width="8" height="8" fill="#211926" />
          </pattern>
        </defs>

        <rect width={manifest.sheetWidth} height={manifest.sheetHeight} fill="url(#atlas-checker)" />

        {/* 3x3 Autotile group highlights */}
        {autotileBlocks.map((block) => (
          <g key={`auto-blk-${block.id}`} pointerEvents="none">
            <rect
              x={block.x}
              y={block.y}
              width={block.w}
              height={block.h}
              fill="rgba(52, 211, 153, 0.06)"
              stroke="#34d399"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          </g>
        ))}

        {/* Sprites and cell labels */}
        {manifest.sprites.map((sprite) => {
          const metrics = getGridSlotMetrics(
            sprite.col ?? 0,
            sprite.row ?? 0,
            sprite.spanCols ?? 1,
            sprite.spanRows ?? 1,
            grid
          );
          const isSelected = sprite.key === selectedSpriteKey;
          const isHovered = sprite.key === hoveredKey;
          const url = customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key);
          const maxChars = Math.max(4, Math.floor(metrics.slotW / 5));
          const displayLabel =
            sprite.key.length > maxChars
              ? `${sprite.key.slice(0, maxChars - 1)}…`
              : sprite.key;

          return (
            <g
              key={sprite.key}
              className="cursor-pointer"
              onPointerEnter={() => setHoveredKey(sprite.key)}
              onClick={(e) => {
                if (e.button !== 0) return;
                if (activeTool === 'eraser') {
                  if (manifest.sprites.length > 1) {
                    onDeleteSprite(sprite.key);
                  }
                } else {
                  onSelectSprite(sprite.key);
                }
              }}
            >
              <rect
                x={metrics.slotX}
                y={metrics.contentY}
                width={metrics.slotW}
                height={metrics.contentH}
                fill={
                  isSelected
                    ? 'rgba(56, 189, 248, 0.16)'
                    : isHovered
                      ? activeTool === 'eraser'
                        ? 'rgba(248, 113, 113, 0.18)'
                        : 'rgba(253, 224, 71, 0.12)'
                      : 'transparent'
                }
              />
              {grid.showLabels && grid.labelHeight > 0 && (
                <text
                  x={metrics.slotX + 1}
                  y={metrics.contentY - 3}
                  fontSize={8}
                  fontFamily="monospace"
                  fill={isSelected ? '#7dd3fc' : sprite.autotileGroup ? '#6ee7b7' : '#d4c3a2'}
                  pointerEvents="none"
                >
                  {displayLabel}
                </text>
              )}
              {url && (
                <image
                  href={url}
                  x={sprite.x}
                  y={sprite.y}
                  width={sprite.w}
                  height={sprite.h}
                  preserveAspectRatio="none"
                  style={{ imageRendering: 'pixelated' }}
                />
              )}
              {(isSelected || isHovered) && (
                <rect
                  x={metrics.slotX - 1}
                  y={metrics.contentY - 1}
                  width={metrics.slotW + 2}
                  height={metrics.contentH + 2}
                  fill="none"
                  stroke={
                    isSelected
                      ? '#38bdf8'
                      : activeTool === 'eraser'
                        ? '#f87171'
                        : '#fde047'
                  }
                  strokeWidth={isSelected ? 2 : 1.4}
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}

        {/* Fixed grid cells & spacing gutters overlay */}
        {showGrid && (
          <g pointerEvents="none">
            {Array.from({ length: totalRows }, (_, r) =>
              Array.from({ length: grid.cols }, (_, c) => {
                const m = getGridSlotMetrics(c, r, 1, 1, grid);
                return (
                  <g key={`grid-cell-${c}-${r}`}>
                    {(grid.spacingX > 0 ||
                      grid.spacingY > 0 ||
                      (grid.showLabels && grid.labelHeight > 0)) && (
                      <rect
                        x={m.slotX}
                        y={m.slotY}
                        width={m.slotW}
                        height={m.slotH}
                        fill="none"
                        stroke="rgba(212, 195, 162, 0.28)"
                        strokeWidth={0.7}
                        strokeDasharray="2 2"
                      />
                    )}
                    <rect
                      x={m.slotX}
                      y={m.contentY}
                      width={m.slotW}
                      height={m.contentH}
                      fill="none"
                      stroke="rgba(246, 216, 135, 0.55)"
                      strokeWidth={0.9}
                    />
                  </g>
                );
              })
            )}
          </g>
        )}
      </svg>
    </div>
  );
};
