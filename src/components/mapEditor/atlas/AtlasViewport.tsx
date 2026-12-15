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
  selectedSpriteKeys?: string[];
  showGrid: boolean;
  activeTool: EditorToolId;
  zoom: number;
  viewportSize: { w: number; h: number };
  onSelectSprite: (key: string, opts?: { toggle?: boolean; range?: boolean; orderedKeys?: string[] }) => void;
  onSetSelectedSpriteKeys?: (keys: string[], activeKey?: string) => void;
  onDeleteSprites: (keys: string[]) => void;
  onMoveSpritesBatch: (moves: Array<{ key: string; col: number; row: number }>) => void;
  onStartTouchPan?: (clientX: number, clientY: number, pointerId: number) => void;
}

interface AtlasDragItem {
  key: string;
  origCol: number;
  origRow: number;
  spanCols: number;
  spanRows: number;
}

interface AtlasDragState {
  primaryKey: string;
  items: AtlasDragItem[];
  pointerId: number;
  startSvgX: number;
  startSvgY: number;
  dx: number;
  dy: number;
  dCols: number;
  dRows: number;
  moved: boolean;
}

interface AtlasMarqueeState {
  pointerId: number;
  startSvgX: number;
  startSvgY: number;
  curSvgX: number;
  curSvgY: number;
  additive: boolean;
  initialKeys: string[];
  moved: boolean;
}

export const AtlasViewport: React.FC<AtlasViewportProps> = ({
  manifest,
  customSprites,
  selectedSpriteKey,
  selectedSpriteKeys = [],
  showGrid,
  activeTool,
  zoom,
  viewportSize,
  onSelectSprite,
  onSetSelectedSpriteKeys,
  onDeleteSprites,
  onMoveSpritesBatch,
  onStartTouchPan,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [dragState, setDragState] = useState<AtlasDragState | null>(null);
  const [marqueeState, setMarqueeState] = useState<AtlasMarqueeState | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const selectedSet = useMemo(() => {
    const s = new Set(selectedSpriteKeys);
    if (selectedSpriteKey) s.add(selectedSpriteKey);
    return s;
  }, [selectedSpriteKeys, selectedSpriteKey]);

  const orderedSpriteKeys = useMemo(() => manifest.sprites.map((s) => s.key), [manifest.sprites]);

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
        dragState?.moved
          ? Math.max(...dragState.items.map((it) => Math.max(0, it.origRow + dragState.dRows) + it.spanRows))
          : 1,
        ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))
      ),
    [manifest.sprites, dragState]
  );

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
      const targetKeys =
        selectedSet.has(sprite.key) && selectedSet.size > 1
          ? Array.from(selectedSet)
          : [sprite.key];
      if (manifest.sprites.length > targetKeys.length) {
        onDeleteSprites(targetKeys);
      }
      return;
    }

    const isToggle = e.ctrlKey || e.metaKey;
    const isRange = e.shiftKey;
    const alreadyInGroup = selectedSet.has(sprite.key);

    if (isToggle || isRange || !alreadyInGroup) {
      onSelectSprite(sprite.key, {
        toggle: isToggle,
        range: isRange,
        orderedKeys: orderedSpriteKeys,
      });
    } else {
      // Clicking an already-selected sprite keeps multi-selection intact while focusing it or preparing batch drag
      onSelectSprite(sprite.key, {
        toggle: false,
        range: false,
        orderedKeys: orderedSpriteKeys,
      });
    }

    // Wait: if clicking a sprite inside multi-selection without modifiers, start dragging the whole group,
    // and only collapse selection on mouseup if it didn't move!
    const dragGroupKeys =
      alreadyInGroup && !isToggle && !isRange && selectedSet.size > 1
        ? Array.from(selectedSet)
        : [sprite.key];

    const dragItems: AtlasDragItem[] = dragGroupKeys
      .map((key) => manifest.sprites.find((s) => s.key === key))
      .filter((s): s is SpriteSheetEntry => Boolean(s))
      .map((s) => {
        const spanCols = s.spanCols ?? computeGridSpanCols(s.w, grid);
        const spanRows = s.spanRows ?? computeGridSpanRows(s.h, grid);
        const origCol = Math.max(0, Math.min(grid.cols - spanCols, s.col ?? 0));
        const origRow = Math.max(0, s.row ?? 0);
        return { key: s.key, origCol, origRow, spanCols, spanRows };
      });

    if (alreadyInGroup && !isToggle && !isRange && selectedSet.size > 1 && onSetSelectedSpriteKeys) {
      onSetSelectedSpriteKeys(dragGroupKeys, sprite.key);
    }

    const { x, y } = toSvgCoords(e.clientX, e.clientY);
    try {
      svgRef.current?.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer events
    }

    setDragState({
      primaryKey: sprite.key,
      items: dragItems,
      pointerId: e.pointerId,
      startSvgX: x,
      startSvgY: y,
      dx: 0,
      dy: 0,
      dCols: 0,
      dRows: 0,
      moved: false,
    });
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      if (onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId);
      }
      return;
    }
    if (e.button !== 0) return;
    const { x, y } = toSvgCoords(e.clientX, e.clientY);
    try {
      svgRef.current?.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    setMarqueeState({
      pointerId: e.pointerId,
      startSvgX: x,
      startSvgY: y,
      curSvgX: x,
      curSvgY: y,
      additive: e.shiftKey || e.ctrlKey || e.metaKey,
      initialKeys: Array.from(selectedSet),
      moved: false,
    });
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (marqueeState && e.pointerId === marqueeState.pointerId) {
      const { x, y } = toSvgCoords(e.clientX, e.clientY);
      const moved =
        marqueeState.moved || Math.hypot(x - marqueeState.startSvgX, y - marqueeState.startSvgY) >= 4;
      setMarqueeState((prev) =>
        prev ? { ...prev, curSvgX: x, curSvgY: y, moved } : null
      );
      return;
    }

    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const { x, y } = toSvgCoords(e.clientX, e.clientY);
    const dx = x - dragState.startSvgX;
    const dy = y - dragState.startSvgY;
    const moved = dragState.moved || Math.hypot(dx, dy) >= 4;
    const rawDCols = Math.round(dx / stepX);
    const rawDRows = Math.round(dy / stepY);
    const minDCols = Math.max(...dragState.items.map((it) => -it.origCol));
    const maxDCols = Math.min(...dragState.items.map((it) => grid.cols - it.spanCols - it.origCol));
    const minDRows = Math.max(...dragState.items.map((it) => -it.origRow));
    const dCols = Math.max(minDCols, Math.min(maxDCols, rawDCols));
    const dRows = Math.max(minDRows, rawDRows);

    setDragState((prev) =>
      prev ? { ...prev, dx, dy, dCols, dRows, moved } : null
    );
  };

  const finishPointerInteraction = (e: React.PointerEvent<SVGSVGElement>, cancelled = false) => {
    if (marqueeState && e.pointerId === marqueeState.pointerId) {
      try {
        if (svgRef.current?.hasPointerCapture?.(e.pointerId)) {
          svgRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      const box = marqueeState;
      setMarqueeState(null);
      if (!cancelled && box.moved && onSetSelectedSpriteKeys) {
        const minX = Math.min(box.startSvgX, box.curSvgX);
        const maxX = Math.max(box.startSvgX, box.curSvgX);
        const minY = Math.min(box.startSvgY, box.curSvgY);
        const maxY = Math.max(box.startSvgY, box.curSvgY);
        const hitKeys: string[] = [];
        for (const sprite of manifest.sprites) {
          const metrics = getGridSlotMetrics(
            sprite.col ?? 0,
            sprite.row ?? 0,
            sprite.spanCols ?? 1,
            sprite.spanRows ?? 1,
            grid
          );
          const rx1 = metrics.slotX;
          const ry1 = metrics.contentY;
          const rx2 = metrics.slotX + metrics.slotW;
          const ry2 = metrics.contentY + metrics.contentH;
          if (rx1 <= maxX && rx2 >= minX && ry1 <= maxY && ry2 >= minY) {
            hitKeys.push(sprite.key);
          }
        }
        const merged = box.additive
          ? Array.from(new Set([...box.initialKeys, ...hitKeys]))
          : hitKeys;
        if (merged.length > 0) {
          onSetSelectedSpriteKeys(merged, hitKeys[0] ?? merged[0]);
        }
      }
      return;
    }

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
    if (cancelled) return;

    if (finalDrag.moved && (finalDrag.dCols !== 0 || finalDrag.dRows !== 0)) {
      onMoveSpritesBatch(
        finalDrag.items.map((it) => ({
          key: it.key,
          col: it.origCol + finalDrag.dCols,
          row: it.origRow + finalDrag.dRows,
        }))
      );
    } else if (!finalDrag.moved && !e.shiftKey && !e.ctrlKey && !e.metaKey && onSetSelectedSpriteKeys) {
      if (finalDrag.items.length > 1) {
        onSetSelectedSpriteKeys([finalDrag.primaryKey], finalDrag.primaryKey);
      }
    }
  };

  const draggingKeysSet = useMemo(
    () => new Set(dragState?.moved ? dragState.items.map((i) => i.key) : []),
    [dragState]
  );

  const renderSpriteEntry = (sprite: SpriteSheetEntry, isDraggingOverlay: boolean) => {
    const metrics = getGridSlotMetrics(
      sprite.col ?? 0,
      sprite.row ?? 0,
      sprite.spanCols ?? 1,
      sprite.spanRows ?? 1,
      grid
    );
    const isPrimary = sprite.key === selectedSpriteKey;
    const isSelected = selectedSet.has(sprite.key) || isPrimary;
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
        opacity={isDraggingOverlay ? 0.92 : draggingKeysSet.has(sprite.key) ? 0.28 : 1}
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
            isPrimary
              ? 'rgba(56, 189, 248, 0.20)'
              : isSelected
                ? 'rgba(56, 189, 248, 0.12)'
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
                : isPrimary
                  ? '#38bdf8'
                  : isSelected
                    ? '#7dd3fc'
                    : activeTool === 'eraser'
                      ? '#f87171'
                      : '#fde047'
            }
            strokeWidth={isPrimary || isDraggingOverlay ? 2 : isSelected ? 1.5 : 1.4}
            strokeDasharray={isSelected && !isPrimary && !isDraggingOverlay ? '4 2' : undefined}
            pointerEvents="none"
          />
        )}
      </g>
    );
  };

  const draggedSprites = dragState?.moved
    ? dragState.items
        .map((it) => manifest.sprites.find((s) => s.key === it.key))
        .filter((s): s is SpriteSheetEntry => Boolean(s))
    : [];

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
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={(e) => finishPointerInteraction(e, false)}
        onPointerCancel={(e) => finishPointerInteraction(e, true)}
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
        {dragState?.moved &&
          dragState.items.map((it) => {
            const targetPreviewMetrics = getGridSlotMetrics(
              it.origCol + dragState.dCols,
              it.origRow + dragState.dRows,
              it.spanCols,
              it.spanRows,
              grid
            );
            return (
              <rect
                key={`target-${it.key}`}
                x={targetPreviewMetrics.slotX - 1}
                y={targetPreviewMetrics.contentY - 1}
                width={targetPreviewMetrics.slotW + 2}
                height={targetPreviewMetrics.contentH + 2}
                fill="rgba(56, 189, 248, 0.18)"
                stroke="#38bdf8"
                strokeWidth={2}
                strokeDasharray="4 2"
                pointerEvents="none"
              />
            );
          })}

        {/* Floating dragged sprites preview */}
        {draggedSprites.map((sprite) => renderSpriteEntry(sprite, true))}

        {/* Marquee drag selection box */}
        {marqueeState?.moved && (
          <rect
            x={Math.min(marqueeState.startSvgX, marqueeState.curSvgX)}
            y={Math.min(marqueeState.startSvgY, marqueeState.curSvgY)}
            width={Math.abs(marqueeState.curSvgX - marqueeState.startSvgX)}
            height={Math.abs(marqueeState.curSvgY - marqueeState.startSvgY)}
            fill="rgba(56, 189, 248, 0.16)"
            stroke="#38bdf8"
            strokeWidth={1.6}
            strokeDasharray="5 3"
            pointerEvents="none"
          />
        )}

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
