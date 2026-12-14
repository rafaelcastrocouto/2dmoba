import React, { useMemo, useRef, useState } from 'react';
import {
  computeGridSpanCols,
  computeGridSpanRows,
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
  onMoveSpriteToCell: (key: string, targetCol: number, targetRow: number) => void;
  onStartTouchPan?: (clientX: number, clientY: number, pointerId: number) => void;
}

interface AtlasDragState {
  key: string;
  pointerId: number;
  origCol: number;
  origRow: number;
  spanCols: number;
  spanRows: number;
  startSvgX: number;
  startSvgY: number;
  dx: number;
  dy: number;
  targetCol: number;
  targetRow: number;
  moved: boolean;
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
  onMoveSpriteToCell,
  onStartTouchPan,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [dragState, setDragState] = useState<AtlasDragState | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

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
  const effLabel = grid.showLabels ? grid.labelHeight : 0;
  const stepX = Math.max(1, grid.cellW + grid.spacingX);
  const stepY = Math.max(1, grid.cellH + effLabel + grid.spacingY);

  const totalRows = useMemo(
    () =>
      Math.max(
        1,
        dragState?.moved ? dragState.targetRow + dragState.spanRows : 1,
        ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))
      ),
    [manifest.sprites, dragState]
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

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: nx * manifest.sheetWidth,
      y: ny * manifest.sheetHeight,
    };
  };

  const handleSpritePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    sprite: SpriteSheetEntry
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    if (activeTool === 'eraser') {
      if (manifest.sprites.length > 1) {
        onDeleteSprite(sprite.key);
      }
      return;
    }

    onSelectSprite(sprite.key);
    const { x, y } = toSvgCoords(e.clientX, e.clientY);
    const spanCols = sprite.spanCols ?? computeGridSpanCols(sprite.w, grid);
    const spanRows = sprite.spanRows ?? computeGridSpanRows(sprite.h, grid);
    const origCol = Math.max(0, Math.min(grid.cols - spanCols, sprite.col ?? 0));
    const origRow = Math.max(0, sprite.row ?? 0);

    try {
      svgRef.current?.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointer capture
    }

    setDragState({
      key: sprite.key,
      pointerId: e.pointerId,
      origCol,
      origRow,
      spanCols,
      spanRows,
      startSvgX: x,
      startSvgY: y,
      dx: 0,
      dy: 0,
      targetCol: origCol,
      targetRow: origRow,
      moved: false,
    });
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const { x, y } = toSvgCoords(e.clientX, e.clientY);
    const dx = x - dragState.startSvgX;
    const dy = y - dragState.startSvgY;
    const moved = dragState.moved || Math.hypot(dx, dy) >= 4;
    const targetCol = Math.max(
      0,
      Math.min(grid.cols - dragState.spanCols, dragState.origCol + Math.round(dx / stepX))
    );
    const targetRow = Math.max(0, dragState.origRow + Math.round(dy / stepY));
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            dx,
            dy,
            targetCol,
            targetRow,
            moved,
          }
        : null
    );
  };

  const finishSpriteDrag = (e: React.PointerEvent<SVGSVGElement>, cancelled = false) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    try {
      if (svgRef.current?.hasPointerCapture?.(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failures
    }
    const finalDrag = dragState;
    setDragState(null);
    if (
      !cancelled &&
      finalDrag.moved &&
      (finalDrag.targetCol !== finalDrag.origCol || finalDrag.targetRow !== finalDrag.origRow)
    ) {
      onMoveSpriteToCell(finalDrag.key, finalDrag.targetCol, finalDrag.targetRow);
    }
  };

  const renderSpriteEntry = (sprite: SpriteSheetEntry, isDraggingOverlay: boolean) => {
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
    const dragTransform =
      isDraggingOverlay && dragState?.moved
        ? `translate(${dragState.dx} ${dragState.dy})`
        : undefined;

    return (
      <g
        key={isDraggingOverlay ? `drag-${sprite.key}` : sprite.key}
        transform={dragTransform}
        opacity={isDraggingOverlay ? 0.92 : dragState?.moved && dragState.key === sprite.key ? 0.28 : 1}
        className={
          activeTool === 'eraser'
            ? 'cursor-pointer touch-none'
            : 'cursor-move touch-none'
        }
        pointerEvents={isDraggingOverlay ? 'none' : undefined}
        onPointerEnter={isDraggingOverlay ? undefined : () => setHoveredKey(sprite.key)}
        onPointerDown={
          isDraggingOverlay ? undefined : (e) => handleSpritePointerDown(e, sprite)
        }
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
        {(isSelected || isHovered || isDraggingOverlay) && (
          <rect
            x={metrics.slotX - 1}
            y={metrics.contentY - 1}
            width={metrics.slotW + 2}
            height={metrics.contentH + 2}
            fill="none"
            stroke={
              isDraggingOverlay
                ? '#fde047'
                : isSelected
                  ? '#38bdf8'
                  : activeTool === 'eraser'
                    ? '#f87171'
                    : '#fde047'
            }
            strokeWidth={isSelected || isDraggingOverlay ? 2 : 1.4}
            pointerEvents="none"
          />
        )}
      </g>
    );
  };

  const draggedSprite = dragState?.moved
    ? manifest.sprites.find((s) => s.key === dragState.key) ?? null
    : null;
  const targetPreviewMetrics = dragState?.moved
    ? getGridSlotMetrics(
        dragState.targetCol,
        dragState.targetRow,
        dragState.spanCols,
        dragState.spanRows,
        grid
      )
    : null;

  return (
    <div
      style={{ width: `${displayW}px`, height: `${displayH}px` }}
      className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38] bg-[#18121c]"
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${manifest.sheetWidth} ${manifest.sheetHeight}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block select-none touch-none"
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' && onStartTouchPan) {
            onStartTouchPan(e.clientX, e.clientY, e.pointerId);
          }
        }}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={(e) => finishSpriteDrag(e, false)}
        onPointerCancel={(e) => finishSpriteDrag(e, true)}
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
        {manifest.sprites.map((sprite) => renderSpriteEntry(sprite, false))}

        {/* Target grid slot preview while dragging */}
        {targetPreviewMetrics && (
          <g pointerEvents="none">
            <rect
              x={targetPreviewMetrics.slotX - 1}
              y={targetPreviewMetrics.contentY - 1}
              width={targetPreviewMetrics.slotW + 2}
              height={targetPreviewMetrics.contentH + 2}
              fill="rgba(56, 189, 248, 0.18)"
              stroke="#38bdf8"
              strokeWidth={2}
              strokeDasharray="4 2"
            />
          </g>
        )}

        {/* Floating dragged sprite preview */}
        {draggedSprite && renderSpriteEntry(draggedSprite, true)}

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
