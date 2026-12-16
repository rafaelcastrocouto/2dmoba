import React, { useMemo, useRef, useState } from 'react';
import {
  MAP_EDITOR_UI_SCREEN_ID,
  UI_FLOW_WORLD_H,
  UI_FLOW_WORLD_W,
  UiFlowGraph,
  UiScreenCategory,
  UiScreenNodeDef,
  UiSignalConnection,
} from '../../../game/uiFlow';
import { EditorToolId } from '../types';

export const CATEGORY_THEME: Record<
  UiScreenCategory,
  { headerBg: string; border: string; badgeText: string; badgeBg: string; label: string }
> = {
  menu: {
    headerBg: '#1e3a5f',
    border: '#60a5fa',
    badgeText: '#bfdbfe',
    badgeBg: '#172554',
    label: 'MENU',
  },
  gameplay: {
    headerBg: '#14532d',
    border: '#4ade80',
    badgeText: '#bbf7d0',
    badgeBg: '#052e16',
    label: 'HUD',
  },
  modal: {
    headerBg: '#78350f',
    border: '#fbbf24',
    badgeText: '#fde68a',
    badgeBg: '#451a03',
    label: 'MODAL',
  },
  panel: {
    headerBg: '#4c1d95',
    border: '#c084fc',
    badgeText: '#e9d5ff',
    badgeBg: '#2e1065',
    label: 'PANEL',
  },
  editor: {
    headerBg: '#7f1d1d',
    border: '#f87171',
    badgeText: '#fecaca',
    badgeBg: '#450a0a',
    label: 'EDITOR',
  },
};

interface UiFlowViewportProps {
  graph: UiFlowGraph;
  activeTool: EditorToolId;
  showGrid: boolean;
  snapToGrid: boolean;
  showArrowLabels: boolean;
  editGame?: boolean;
  selectedScreenId: string | null;
  selectedConnectionId: string | null;
  pendingConnectSourceId: string | null;
  onSelectScreen: (screenId: string | null) => void;
  onSelectConnection: (connectionId: string | null) => void;
  onMoveScreen: (screenId: string, x: number, y: number, commit: boolean) => void;
  onBeginDragScreen: () => void;
  onDeleteScreen: (screenId: string) => void;
  onDeleteConnection: (connectionId: string) => void;
  onSetPendingConnectSource: (screenId: string | null) => void;
  onCreateConnection: (sourceId: string, targetId: string) => void;
  onEditScreen: (screenId: string) => void;
  onStartTouchPan?: (
    clientX: number,
    clientY: number,
    pointerId: number,
    onTapWithoutPan?: () => void
  ) => void;
}

function getScreenCenter(s: UiScreenNodeDef): { x: number; y: number } {
  return { x: s.x + s.width / 2, y: s.y + s.height / 2 };
}

function clipRayToRectBorder(
  cx: number,
  cy: number,
  targetX: number,
  targetY: number,
  rect: { x: number; y: number; width: number; height: number },
  pad = 4
): { x: number; y: number } {
  const dx = targetX - cx;
  const dy = targetY - cy;
  const hw = rect.width / 2 + pad;
  const hh = rect.height / 2 + pad;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: cx + hw, y: cy };
  }
  const scaleX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const scale = Math.min(scaleX, scaleY);
  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

function computeConnectionGeometry(
  source: UiScreenNodeDef,
  target: UiScreenNodeDef,
  pairIndex: number,
  pairTotal: number,
  hasReverse: boolean
): {
  pathD: string;
  labelX: number;
  labelY: number;
} {
  if (source.id === target.id) {
    const startX = source.x + source.width - 28;
    const startY = source.y - 2;
    const endX = source.x + source.width + 2;
    const endY = source.y + 34;
    const loopLift = 44 + pairIndex * 22;
    const c1x = startX + 12;
    const c1y = startY - loopLift;
    const c2x = endX + loopLift;
    const c2y = endY - 12;
    return {
      pathD: `M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`,
      labelX: source.x + source.width + 26,
      labelY: source.y - 16 - pairIndex * 18,
    };
  }

  const sc = getScreenCenter(source);
  const tc = getScreenCenter(target);
  const dx = tc.x - sc.x;
  const dy = tc.y - sc.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / dist;
  const ny = dx / dist;

  // Separate parallel lines & bidirectional opposite arrows
  const centeredOffset = (pairIndex - (pairTotal - 1) / 2) * 34;
  const bidirectionalBias = hasReverse ? 24 : 0;
  const curveOffset = centeredOffset + bidirectionalBias;

  const midX = (sc.x + tc.x) / 2 + nx * curveOffset;
  const midY = (sc.y + tc.y) / 2 + ny * curveOffset;

  const start = clipRayToRectBorder(sc.x, sc.y, midX, midY, source, 3);
  const end = clipRayToRectBorder(tc.x, tc.y, midX, midY, target, 8);

  const ctrlX = (start.x + end.x) / 2 + nx * curveOffset * 1.15;
  const ctrlY = (start.y + end.y) / 2 + ny * curveOffset * 1.15;

  // Point at t = 0.5 on quadratic Bezier
  const labelX = 0.25 * start.x + 0.5 * ctrlX + 0.25 * end.x;
  const labelY = 0.25 * start.y + 0.5 * ctrlY + 0.25 * end.y;

  return {
    pathD: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    labelX,
    labelY,
  };
}

export const UiFlowViewport: React.FC<UiFlowViewportProps> = ({
  graph,
  activeTool,
  showGrid,
  snapToGrid,
  showArrowLabels,
  editGame = false,
  selectedScreenId,
  selectedConnectionId,
  pendingConnectSourceId,
  onSelectScreen,
  onSelectConnection,
  onMoveScreen,
  onBeginDragScreen,
  onDeleteScreen,
  onDeleteConnection,
  onSetPendingConnectSource,
  onCreateConnection,
  onEditScreen,
  onStartTouchPan,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    screenId: string;
    startPointerX: number;
    startPointerY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [hoveredScreenId, setHoveredScreenId] = useState<string | null>(null);
  const [hoveredConnectionId, setHoveredConnectionId] = useState<string | null>(null);
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(null);

  const toDiagramCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(UI_FLOW_WORLD_W, rx * UI_FLOW_WORLD_W)),
      y: Math.max(0, Math.min(UI_FLOW_WORLD_H, ry * UI_FLOW_WORLD_H)),
    };
  };

  const screenMap = useMemo(() => {
    const m = new Map<string, UiScreenNodeDef>();
    for (const s of graph.screens) {
      m.set(s.id, s);
    }
    return m;
  }, [graph.screens]);

  const visibleScreens = useMemo(
    () => graph.screens.filter((s) => s.visible !== false),
    [graph.screens]
  );

  const visibleConnections = useMemo(() => {
    const visIds = new Set(visibleScreens.map((s) => s.id));
    return graph.connections.filter((c) => visIds.has(c.sourceId) && visIds.has(c.targetId));
  }, [graph.connections, visibleScreens]);

  const connectionGeometries = useMemo(() => {
    const pairGroups = new Map<string, UiSignalConnection[]>();
    const edgeDirSet = new Set<string>();
    for (const c of visibleConnections) {
      const key = `${c.sourceId}=>${c.targetId}`;
      edgeDirSet.add(key);
      const list = pairGroups.get(key) ?? [];
      list.push(c);
      pairGroups.set(key, list);
    }

    const items: Array<{
      conn: UiSignalConnection;
      pathD: string;
      labelX: number;
      labelY: number;
    }> = [];

    for (const c of visibleConnections) {
      const source = screenMap.get(c.sourceId);
      const target = screenMap.get(c.targetId);
      if (!source || !target) continue;
      const key = `${c.sourceId}=>${c.targetId}`;
      const revKey = `${c.targetId}=>${c.sourceId}`;
      const group = pairGroups.get(key) ?? [c];
      const idx = group.indexOf(c);
      const hasReverse = edgeDirSet.has(revKey) && c.sourceId !== c.targetId;
      const geom = computeConnectionGeometry(source, target, idx, group.length, hasReverse);
      items.push({ conn: c, ...geom });
    }
    return items;
  }, [visibleConnections, screenMap]);

  const pendingSource = pendingConnectSourceId ? screenMap.get(pendingConnectSourceId) : undefined;

  const snapVal = (v: number) => (snapToGrid ? Math.round(v / 20) * 20 : Math.round(v));

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toDiagramCoords(e.clientX, e.clientY);
    setPointerWorld(pt);
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = pt.x - drag.startPointerX;
    const dy = pt.y - drag.startPointerY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      onBeginDragScreen();
    }
    const screen = screenMap.get(drag.screenId);
    const w = screen?.width ?? 196;
    const h = screen?.height ?? 86;
    const nx = Math.max(8, Math.min(UI_FLOW_WORLD_W - w - 8, snapVal(drag.origX + dx)));
    const ny = Math.max(8, Math.min(UI_FLOW_WORLD_H - h - 8, snapVal(drag.origY + dy)));
    onMoveScreen(drag.screenId, nx, ny, false);
  };

  const handleSvgPointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e && e.pointerId !== drag.pointerId) return;
    if (e) {
      try {
        if (svgRef.current?.hasPointerCapture?.(e.pointerId)) {
          svgRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    dragRef.current = null;
    if (drag.moved) {
      const screen = screenMap.get(drag.screenId);
      if (screen) {
        onMoveScreen(drag.screenId, screen.x, screen.y, true);
      }
    }
  };

  const handleSvgBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 2) {
        if (pendingConnectSourceId) {
          onSetPendingConnectSource(null);
        }
        return;
      }
      if (e.button !== 0) return;
    }
    const isBgHit =
      e.target === svgRef.current || (e.target as Element).getAttribute('data-bg-hit') === 'true';
    if (!isBgHit) return;

    const clearBackground = () => {
      if (pendingConnectSourceId) {
        onSetPendingConnectSource(null);
        return;
      }
      onSelectScreen(null);
      onSelectConnection(null);
    };

    if (e.pointerType === 'touch' && onStartTouchPan) {
      onStartTouchPan(e.clientX, e.clientY, e.pointerId, clearBackground);
      return;
    }

    clearBackground();
  };

  const handleNodePointerDown = (e: React.PointerEvent<SVGGElement>, screen: UiScreenNodeDef) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 2) {
        e.stopPropagation();
        if (pendingConnectSourceId) onSetPendingConnectSource(null);
        return;
      }
      if (e.button !== 0) return;
    }
    e.stopPropagation();

    if (activeTool === 'eraser') {
      if (!editGame && screen.id === MAP_EDITOR_UI_SCREEN_ID) return;
      onDeleteScreen(screen.id);
      return;
    }

    if (activeTool === 'add') {
      if (!pendingConnectSourceId) {
        onSetPendingConnectSource(screen.id);
        onSelectScreen(screen.id);
      } else {
        onCreateConnection(pendingConnectSourceId, screen.id);
        onSetPendingConnectSource(null);
      }
      return;
    }

    onSelectConnection(null);
    onSelectScreen(screen.id);

    try {
      svgRef.current?.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic events
    }

    const pt = toDiagramCoords(e.clientX, e.clientY);
    dragRef.current = {
      pointerId: e.pointerId,
      screenId: screen.id,
      startPointerX: pt.x,
      startPointerY: pt.y,
      origX: screen.x,
      origY: screen.y,
      moved: false,
    };
  };

  const handleConnectionPointerDown = (
    e: React.PointerEvent<SVGGElement>,
    conn: UiSignalConnection
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    const selectOrDelete = () => {
      if (activeTool === 'eraser') {
        onDeleteConnection(conn.id);
        return;
      }
      onSelectScreen(null);
      onSelectConnection(conn.id);
    };
    if (e.pointerType === 'touch' && onStartTouchPan) {
      onStartTouchPan(e.clientX, e.clientY, e.pointerId, selectOrDelete);
      return;
    }
    selectOrDelete();
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${UI_FLOW_WORLD_W} ${UI_FLOW_WORLD_H}`}
      role="img"
      aria-label="Game UI screens and event signal flow diagram"
      onPointerDown={handleSvgBackgroundPointerDown}
      onPointerMove={handleSvgPointerMove}
      onPointerUp={(e) => handleSvgPointerUp(e)}
      onPointerCancel={(e) => handleSvgPointerUp(e)}
      onPointerLeave={() => {
        setPointerWorld(null);
      }}
      className={`w-full h-full block select-none touch-none ${
        activeTool === 'add'
          ? 'cursor-crosshair'
          : activeTool === 'eraser'
            ? 'cursor-not-allowed'
            : 'cursor-default'
      }`}
    >
      <defs>
        <marker
          id="ui-arrow-default"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="8"
          markerHeight="8"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#b79862" />
        </marker>
        <marker
          id="ui-arrow-selected"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="9"
          markerHeight="9"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#38bdf8" />
        </marker>
        <marker
          id="ui-arrow-hover"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="9"
          markerHeight="9"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#fde047" />
        </marker>
        <marker
          id="ui-arrow-erase"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="9"
          markerHeight="9"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#ef4444" />
        </marker>
        <marker
          id="ui-arrow-disabled"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="8"
          markerHeight="8"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#5b4e44" />
        </marker>
        <marker
          id="ui-arrow-preview"
          viewBox="0 0 12 12"
          refX="10"
          refY="6"
          markerWidth="9"
          markerHeight="9"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#4ade80" />
        </marker>
      </defs>

      <rect
        x={0}
        y={0}
        width={UI_FLOW_WORLD_W}
        height={UI_FLOW_WORLD_H}
        fill="#120f1a"
        data-bg-hit="true"
      />

      {showGrid && (
        <g pointerEvents="none" opacity={0.22}>
          {Array.from({ length: Math.floor(UI_FLOW_WORLD_W / 40) + 1 }, (_, i) => (
            <line
              key={`uv-${i}`}
              x1={i * 40}
              y1={0}
              x2={i * 40}
              y2={UI_FLOW_WORLD_H}
              stroke={i % 4 === 0 ? '#78624a' : '#3a2f2a'}
              strokeWidth={i % 4 === 0 ? 1.5 : 0.8}
            />
          ))}
          {Array.from({ length: Math.floor(UI_FLOW_WORLD_H / 40) + 1 }, (_, j) => (
            <line
              key={`uh-${j}`}
              x1={0}
              y1={j * 40}
              x2={UI_FLOW_WORLD_W}
              y2={j * 40}
              stroke={j % 4 === 0 ? '#78624a' : '#3a2f2a'}
              strokeWidth={j % 4 === 0 ? 1.5 : 0.8}
            />
          ))}
        </g>
      )}

      {/* Top flowchart legend */}
      <g transform="translate(18, 16)" pointerEvents="none">
        <rect
          x={0}
          y={0}
          width={494}
          height={26}
          rx={4}
          fill="#1b1524"
          fillOpacity={0.9}
          stroke="#4d3c2b"
          strokeWidth={1}
        />
        <text x={12} y={17} fill="#ffe9b3" fontSize={10} fontWeight="bold">
          UI SIGNAL FLOW:
        </text>
        <circle cx={126} cy={13} r={4} fill="#fbbf24" />
        <text x={134} y={17} fill="#d4c3a2" fontSize={9.5}>
          emit(signal)
        </text>
        <circle cx={214} cy={13} r={4} fill="#38bdf8" />
        <text x={222} y={17} fill="#d4c3a2" fontSize={9.5}>
          connect(target.method)
        </text>
        <text x={356} y={17} fill="#9ca3af" fontSize={9.5}>
          {visibleScreens.length} screens · {visibleConnections.length} links
        </text>
      </g>

      {/* Directed Signal Connections */}
      <g>
        {connectionGeometries.map(({ conn, pathD, labelX, labelY }) => {
          const isSelected = selectedConnectionId === conn.id;
          const isHovered = hoveredConnectionId === conn.id;
          const isLinkedToSelectedScreen =
            Boolean(selectedScreenId) &&
            (conn.sourceId === selectedScreenId || conn.targetId === selectedScreenId);

          const strokeColor =
            isHovered && activeTool === 'eraser'
              ? '#ef4444'
              : isSelected
                ? '#38bdf8'
                : isHovered
                  ? '#fde047'
                  : !conn.enabled
                    ? '#5b4e44'
                    : isLinkedToSelectedScreen
                      ? '#f59e0b'
                      : '#b79862';

          const markerEnd =
            isHovered && activeTool === 'eraser'
              ? 'url(#ui-arrow-erase)'
              : isSelected
                ? 'url(#ui-arrow-selected)'
                : isHovered
                  ? 'url(#ui-arrow-hover)'
                  : !conn.enabled
                    ? 'url(#ui-arrow-disabled)'
                    : 'url(#ui-arrow-default)';

          const labelText = `${conn.signal}()`;
          const pillW = Math.min(184, Math.max(76, labelText.length * 6.1 + 16));

          return (
            <g
              key={conn.id}
              onPointerEnter={() => setHoveredConnectionId(conn.id)}
              onPointerLeave={() => setHoveredConnectionId((c) => (c === conn.id ? null : c))}
              onPointerDown={(e) => handleConnectionPointerDown(e, conn)}
              className="cursor-pointer touch-none"
            >
              {/* Wide invisible hit stroke */}
              <path d={pathD} fill="none" stroke="transparent" strokeWidth={16} />
              <path
                d={pathD}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isSelected || isHovered ? 3 : isLinkedToSelectedScreen ? 2.5 : 1.9}
                strokeDasharray={!conn.enabled ? '5 4' : conn.deferred ? '8 3' : undefined}
                opacity={!conn.enabled && !isSelected ? 0.55 : 0.95}
                markerEnd={markerEnd}
              />

              {(showArrowLabels || isSelected || isHovered || isLinkedToSelectedScreen) && (
                <g transform={`translate(${labelX}, ${labelY})`}>
                  <rect
                    x={-pillW / 2}
                    y={-10}
                    width={pillW}
                    height={19}
                    rx={4}
                    fill={
                      isSelected
                        ? '#0c2740'
                        : isHovered && activeTool === 'eraser'
                          ? '#450a0a'
                          : '#1c1623'
                    }
                    stroke={strokeColor}
                    strokeWidth={isSelected || isHovered ? 1.5 : 1}
                    fillOpacity={0.94}
                  />
                  <text
                    x={0}
                    y={3}
                    textAnchor="middle"
                    fill={isSelected ? '#7dd3fc' : conn.enabled ? '#ffe9b3' : '#9ca3af'}
                    fontSize={9}
                    fontFamily="monospace"
                  >
                    {labelText.length > 26 ? `${labelText.slice(0, 24)}..` : labelText}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* Pending rubber-band arrow in Add Connection tool */}
      {activeTool === 'add' && pendingSource && pointerWorld && (
        <g pointerEvents="none">
          {(() => {
            const sc = getScreenCenter(pendingSource);
            const targetScreen = hoveredScreenId ? screenMap.get(hoveredScreenId) : undefined;
            const targetPt = targetScreen ? getScreenCenter(targetScreen) : pointerWorld;
            const start = clipRayToRectBorder(sc.x, sc.y, targetPt.x, targetPt.y, pendingSource, 4);
            const end = targetScreen
              ? clipRayToRectBorder(targetPt.x, targetPt.y, sc.x, sc.y, targetScreen, 8)
              : targetPt;
            return (
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="#4ade80"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                markerEnd="url(#ui-arrow-preview)"
              />
            );
          })()}
        </g>
      )}

      {/* Screen / Panel / Modal Flowchart Nodes */}
      <g>
        {visibleScreens.map((screen) => {
          const theme = CATEGORY_THEME[screen.category] ?? CATEGORY_THEME.panel;
          const isSelected = selectedScreenId === screen.id;
          const isPendingSource = pendingConnectSourceId === screen.id;
          const isHovered = hoveredScreenId === screen.id;
          const isLockedBridgeHub = !editGame && screen.id === MAP_EDITOR_UI_SCREEN_ID;
          const isEraseHover = isHovered && activeTool === 'eraser' && !isLockedBridgeHub;
          const outCount = visibleConnections.filter((c) => c.sourceId === screen.id).length;
          const inCount = visibleConnections.filter((c) => c.targetId === screen.id).length;

          const borderStroke = isEraseHover
            ? '#ef4444'
            : isPendingSource
              ? '#4ade80'
              : isSelected
                ? '#38bdf8'
                : isHovered
                  ? '#fde047'
                  : theme.border;

          return (
            <g
              key={screen.id}
              transform={`translate(${screen.x}, ${screen.y})`}
              onPointerEnter={() => setHoveredScreenId(screen.id)}
              onPointerLeave={() => setHoveredScreenId((h) => (h === screen.id ? null : h))}
              onPointerDown={(e) => handleNodePointerDown(e, screen)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (!isLockedBridgeHub) {
                  onEditScreen(screen.id);
                }
              }}
              className={`touch-none ${activeTool === 'select' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
            >
              {/* Subtle drop shadow */}
              <rect
                x={3}
                y={4}
                width={screen.width}
                height={screen.height}
                rx={6}
                fill="#000000"
                fillOpacity={0.45}
              />

              {/* Main Card Body */}
              <rect
                x={0}
                y={0}
                width={screen.width}
                height={screen.height}
                rx={6}
                fill="#1d1824"
                stroke={borderStroke}
                strokeWidth={isSelected || isPendingSource || isEraseHover ? 2.8 : 1.6}
              />

              {/* Colored Header Strip */}
              <path
                d={`M 0 6 Q 0 0 6 0 L ${screen.width - 6} 0 Q ${screen.width} 0 ${screen.width} 6 L ${screen.width} 24 L 0 24 Z`}
                fill={theme.headerBg}
              />
              <line
                x1={0}
                y1={24}
                x2={screen.width}
                y2={24}
                stroke={borderStroke}
                strokeOpacity={0.5}
                strokeWidth={1}
              />

              {/* Category Badge, Edit Button & Title */}
              <text x={8} y={15.5} fill="#fff5db" fontSize={10.5} fontWeight="bold">
                {screen.label.length > 14 ? `${screen.label.slice(0, 12)}..` : screen.label}
              </text>
              {isLockedBridgeHub ? (
                <g pointerEvents="none">
                  <rect
                    x={screen.width - 84}
                    y={4}
                    width={32}
                    height={15}
                    rx={3}
                    fill="#241733"
                    stroke="#a855f7"
                    strokeWidth={0.8}
                  />
                  <text
                    x={screen.width - 68}
                    y={14}
                    textAnchor="middle"
                    fill="#e9d5ff"
                    fontSize={7.5}
                    fontWeight="bold"
                  >
                    HUB
                  </text>
                </g>
              ) : (
                <g
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    e.stopPropagation();
                    onEditScreen(screen.id);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-pointer touch-none"
                >
                  <title>Edit {screen.label} DOM</title>
                  <rect
                    x={screen.width - 84}
                    y={4}
                    width={32}
                    height={15}
                    rx={3}
                    fill="#292033"
                    stroke="#e4ba67"
                    strokeWidth={0.9}
                  />
                  <text
                    x={screen.width - 68}
                    y={14}
                    textAnchor="middle"
                    fill="#ffe9b3"
                    fontSize={7.5}
                    fontWeight="bold"
                  >
                    Edit
                  </text>
                </g>
              )}
              <rect
                x={screen.width - 48}
                y={4}
                width={42}
                height={15}
                rx={3}
                fill={theme.badgeBg}
              />
              <text
                x={screen.width - 27}
                y={14.5}
                textAnchor="middle"
                fill={theme.badgeText}
                fontSize={7.5}
                fontWeight="bold"
              >
                {theme.label}
              </text>

              {/* DOM Component & Phase */}
              <text x={9} y={40} fill="#d4c3a2" fontSize={9} fontFamily="monospace">
                {screen.componentName.length > 25
                  ? `${screen.componentName.slice(0, 23)}..`
                  : screen.componentName}
              </text>
              <text x={9} y={54} fill="#94a3b8" fontSize={8.5} fontFamily="monospace">
                id: {screen.id}
                {screen.phase ? ` · ${screen.phase}` : ''}
              </text>

              {/* Footer: Input methods (left) & Output signals (right) */}
              <line
                x1={8}
                y1={screen.height - 23}
                x2={screen.width - 8}
                y2={screen.height - 23}
                stroke="#33283c"
                strokeWidth={1}
              />
              <circle cx={11} cy={screen.height - 11} r={3.5} fill="#38bdf8" />
              <text x={18} y={screen.height - 8} fill="#7dd3fc" fontSize={8}>
                in: {inCount} ({screen.methods.length} fn)
              </text>
              <text
                x={screen.width - 18}
                y={screen.height - 8}
                textAnchor="end"
                fill="#fde68a"
                fontSize={8}
              >
                out: {outCount} ({screen.signals.length} sig)
              </text>
              <circle cx={screen.width - 11} cy={screen.height - 11} r={3.5} fill="#fbbf24" />

              {/* Left/Right edge connector ports */}
              <circle
                cx={0}
                cy={screen.height / 2}
                r={4}
                fill="#1d1824"
                stroke="#38bdf8"
                strokeWidth={1.6}
              />
              <circle
                cx={screen.width}
                cy={screen.height / 2}
                r={4}
                fill="#1d1824"
                stroke="#fbbf24"
                strokeWidth={1.6}
              />
            </g>
          );
        })}
      </g>
    </svg>
  );
};
