import React, { useState } from 'react';
import { Check, Paintbrush, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  CELL_SIZE,
  getMapPaths,
  MapData,
  MapEditorLayerSettings,
  MapPath,
  MapPathScatterSettings,
  ProceduralMapObject,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../game/constants';
import {
  JumpPointFinder,
  pointToSegmentDist,
  VectorFlowField,
} from '../../game/pathfinding';
import {
  cloneSnapshot,
  EditorLayerMode,
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  PaletteItem,
  SelectedMapEntity,
  TERRAIN_SPRITE_IDS,
  UNIT_ITEMS,
  UnitTab,
} from './types';
import { terrainHash } from './tiles';

export function isPointInPolygon(
  px: number,
  py: number,
  pts: Array<{ x: number; y: number }>
): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function scatterObjectsAlongPath(
  path: MapPath,
  pathIndex: number,
  scatter: MapPathScatterSettings,
  pathWidth: number,
  worldW: number,
  worldH: number
): ProceduralMapObject[] {
  const unitTypes = scatter.unitTypes.filter((id) => UNIT_ITEMS.some((item) => item.id === id));
  const count = scatter.procedural
    ? Math.max(0, Math.min(100, Math.floor(scatter.spreadCount)))
    : 0;
  if (count === 0 || unitTypes.length === 0 || path.points.length === 0) return [];

  const hash = (a: number, b: number, c: number) => {
    const value = Math.sin((a + 1) * 127.1 + (b + 1) * 311.7 + (c + 1) * 74.7) * 43758.5453123;
    return value - Math.floor(value);
  };
  const clampX = (val: number) => Math.max(0, Math.min(worldW, Math.round(val)));
  const clampY = (val: number) => Math.max(0, Math.min(worldH, Math.round(val)));
  const pickUnitId = (index: number) => {
    const unitIndex =
      scatter.pattern === 'chess'
        ? index % unitTypes.length
        : Math.floor(hash(pathIndex, index, 1) * unitTypes.length);
    return unitTypes[unitIndex];
  };

  if (path.closed && path.points.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let twiceArea = 0;
    for (let i = 0; i < path.points.length; i++) {
      const curr = path.points[i];
      const next = path.points[(i + 1) % path.points.length];
      if (curr.x < minX) minX = curr.x;
      if (curr.x > maxX) maxX = curr.x;
      if (curr.y < minY) minY = curr.y;
      if (curr.y > maxY) maxY = curr.y;
      twiceArea += curr.x * next.y - next.x * curr.y;
    }
    const area = Math.abs(twiceArea) / 2;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);

    if (area >= 100) {
      if (scatter.pattern === 'chess') {
        const step = Math.max(28, Math.sqrt(area / Math.max(1, count * 1.25)));
        const insidePts: Array<{ x: number; y: number }> = [];
        for (let py = minY + step * 0.5; py <= maxY; py += step) {
          for (let px = minX + step * 0.5; px <= maxX; px += step) {
            if (isPointInPolygon(px, py, path.points)) {
              insidePts.push({ x: px, y: py });
            }
          }
        }
        if (insidePts.length > 0) {
          return Array.from({ length: count }, (_, index) => {
            const pt =
              insidePts.length >= count
                ? insidePts[Math.floor(((index + 0.5) * insidePts.length) / count)]
                : insidePts[index % insidePts.length];
            return {
              id: `procedural-${path.id}-${index}`,
              itemId: pickUnitId(index),
              x: clampX(pt.x),
              y: clampY(pt.y),
            };
          });
        }
      } else {
        const centroid = path.points.reduce(
          (acc, pt) => ({
            x: acc.x + pt.x / path.points.length,
            y: acc.y + pt.y / path.points.length,
          }),
          { x: 0, y: 0 }
        );
        return Array.from({ length: count }, (_, index) => {
          let chosenX = centroid.x;
          let chosenY = centroid.y;
          for (let attempt = 0; attempt < 48; attempt++) {
            const rx = minX + hash(pathIndex, index * 49 + attempt, 2) * spanX;
            const ry = minY + hash(pathIndex, index * 49 + attempt, 3) * spanY;
            if (isPointInPolygon(rx, ry, path.points)) {
              chosenX = rx;
              chosenY = ry;
              break;
            }
          }
          return {
            id: `procedural-${path.id}-${index}`,
            itemId: pickUnitId(index),
            x: clampX(chosenX),
            y: clampY(chosenY),
          };
        });
      }
    }
  }

  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; len: number }> = [];
  for (let i = 0; i + 1 < path.points.length; i++) {
    const a = path.points[i];
    const b = path.points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 0.5) segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, len });
  }
  if (path.closed && path.points.length >= 3) {
    const first = path.points[0];
    const last = path.points[path.points.length - 1];
    const len = Math.hypot(first.x - last.x, first.y - last.y);
    if (len > 0.5) segments.push({ x1: last.x, y1: last.y, x2: first.x, y2: first.y, len });
  }

  if (segments.length === 0) {
    const origin = path.points[0];
    const radiusMax = Math.max(24, pathWidth / 2);
    return Array.from({ length: count }, (_, index) => {
      const angle =
        scatter.pattern === 'chess'
          ? (index / count) * Math.PI * 2
          : hash(pathIndex, index, 4) * Math.PI * 2;
      const dist =
        scatter.pattern === 'chess'
          ? radiusMax * 0.65
          : (0.2 + 0.8 * hash(pathIndex, index, 5)) * radiusMax;
      return {
        id: `procedural-${path.id}-${index}`,
        itemId: pickUnitId(index),
        x: clampX(origin.x + Math.cos(angle) * dist),
        y: clampY(origin.y + Math.sin(angle) * dist),
      };
    });
  }

  const totalLength = segments.reduce((sum, seg) => sum + seg.len, 0);
  const maxHalf = Math.max(12, pathWidth / 2);
  return Array.from({ length: count }, (_, index) => {
    const posRand = hash(pathIndex, index, 6);
    const sideRand = hash(pathIndex, index, 7);
    const t =
      scatter.pattern === 'chess'
        ? (index + 1) / (count + 1)
        : Math.min(0.9999, (index + posRand * 0.8) / count);
    let remaining = t * totalLength;
    let activeSeg = segments[segments.length - 1];
    for (const seg of segments) {
      if (remaining <= seg.len) {
        activeSeg = seg;
        break;
      }
      remaining -= seg.len;
    }
    const localT = activeSeg.len > 0 ? remaining / activeSeg.len : 0;
    const dx = activeSeg.x2 - activeSeg.x1;
    const dy = activeSeg.y2 - activeSeg.y1;
    const normalX = -dy / activeSeg.len;
    const normalY = dx / activeSeg.len;
    const side =
      scatter.pattern === 'chess'
        ? index % 2 === 0
          ? 1
          : -1
        : sideRand < 0.5
          ? 1
          : -1;
    const offset =
      side *
      Math.min(
        maxHalf,
        scatter.pattern === 'chess'
          ? Math.min(72, maxHalf)
          : 16 + Math.round(posRand * Math.max(24, maxHalf - 16))
      );
    return {
      id: `procedural-${path.id}-${index}`,
      itemId: pickUnitId(index),
      x: clampX(activeSeg.x1 + dx * localT + normalX * offset),
      y: clampY(activeSeg.y1 + dy * localT + normalY * offset),
    };
  });
}

export function getProceduralMapObjects(
  mapData: MapData,
  settings: MapEditorLayerSettings
): ProceduralMapObject[] {
  const paths = getMapPaths(mapData);
  const worldW = mapData.world.tilesX * mapData.world.cellSize;
  const worldH = mapData.world.tilesY * mapData.world.cellSize;
  const hasPerPathScatter = paths.some((path) => path.scatter !== undefined);

  if (hasPerPathScatter) {
    return paths.flatMap((path, pathIndex) =>
      path.scatter?.procedural
        ? scatterObjectsAlongPath(
            path,
            pathIndex,
            path.scatter,
            settings.path.width,
            worldW,
            worldH
          )
        : []
    );
  }

  if (!settings.objects.procedural) return [];
  const fallbackPath: MapPath = paths[0] ?? {
    id: 'mid-lane',
    name: 'Mid Lane',
    points: [mapData.lane.start, mapData.lane.end],
    closed: false,
  };
  return scatterObjectsAlongPath(
    fallbackPath,
    0,
    settings.objects,
    settings.path.width,
    worldW,
    worldH
  );
}

export function buildPathEntity(path: MapPath, pathWidth: number): SelectedMapEntity {
  const count = path.points.length;
  const cx = count > 0 ? Math.round(path.points.reduce((sum, pt) => sum + pt.x, 0) / count) : 0;
  const cy = count > 0 ? Math.round(path.points.reduce((sum, pt) => sum + pt.y, 0) / count) : 0;
  return {
    id: path.id,
    source: 'path',
    title: path.name,
    kind: `Path (${count} point${count === 1 ? '' : 's'})`,
    behavior: path.closed ? 'Closed path' : 'Open path',
    x: cx,
    y: cy,
    radius: Math.round(pathWidth / 2),
    spriteKey: 'ui_icon_path',
  };
}

export function buildPathPointEntity(path: MapPath, pointIndex: number): SelectedMapEntity {
  const pt = path.points[pointIndex] ?? { x: 0, y: 0 };
  return {
    id: `${path.id}:${pointIndex}`,
    source: 'pathPoint',
    title: `${path.name} · Point ${pointIndex + 1}`,
    kind: 'Path Point',
    behavior: `Point ${pointIndex + 1} of ${path.points.length}`,
    x: Math.round(pt.x),
    y: Math.round(pt.y),
    radius: 18,
    spriteKey: 'ui_icon_path',
  };
}

export function applyPathPaintSnapshot(params: {
  snapshot: EditorSnapshot;
  layerSettings: MapEditorLayerSettings;
  targetPaths: MapPath[];
  mirrorSymmetry: boolean;
  worldTilesX?: number;
  worldTilesY?: number;
  cellSize?: number;
}): { next: EditorSnapshot; paintedCount: number } {
  const {
    snapshot,
    layerSettings,
    targetPaths,
    mirrorSymmetry,
    worldTilesX = WORLD_TILES_X,
    worldTilesY = WORLD_TILES_Y,
    cellSize = CELL_SIZE,
  } = params;
  const sprites = layerSettings.path.sprites.filter((id) => TERRAIN_SPRITE_IDS.has(id));
  const halfWidth = layerSettings.path.width / 2;
  const next = cloneSnapshot(snapshot);
  let paintedCount = 0;

  for (let row = 0; row < worldTilesY; row++) {
    for (let col = 0; col < worldTilesX; col++) {
      const wx = (col + 0.5) * cellSize;
      const wy = (row + 0.5) * cellSize;
      let hit = false;

      for (const path of targetPaths) {
        if (path.points.length === 1) {
          if (Math.hypot(wx - path.points[0].x, wy - path.points[0].y) <= halfWidth) {
            hit = true;
            break;
          }
          continue;
        }
        for (let i = 0; i + 1 < path.points.length; i++) {
          if (
            pointToSegmentDist(
              wx,
              wy,
              path.points[i].x,
              path.points[i].y,
              path.points[i + 1].x,
              path.points[i + 1].y
            ) <= halfWidth
          ) {
            hit = true;
            break;
          }
        }
        if (hit) break;
        if (path.closed && path.points.length >= 3) {
          const first = path.points[0];
          const last = path.points[path.points.length - 1];
          if (
            pointToSegmentDist(wx, wy, last.x, last.y, first.x, first.y) <= halfWidth ||
            isPointInPolygon(wx, wy, path.points)
          ) {
            hit = true;
            break;
          }
        }
      }

      if (!hit) continue;
      const spriteIndex =
        !layerSettings.path.procedural || sprites.length === 1
          ? 0
          : layerSettings.path.pattern === 'chess'
            ? (col + row) % sprites.length
            : Math.floor(terrainHash(col, row) * sprites.length);
      const tileId = sprites[spriteIndex];
      next.paintedTiles[`${col},${row}`] = tileId;
      if (mirrorSymmetry) {
        next.paintedTiles[`${worldTilesX - 1 - col},${worldTilesY - 1 - row}`] = tileId;
      }
      paintedCount++;
    }
  }

  return { next, paintedCount };
}

export function findPathPointHit(
  currentPaths: MapPath[],
  x: number,
  y: number,
  maxDist: number
): { path: MapPath; pointIndex: number } | null {
  let hitPath: MapPath | null = null;
  let hitPtIdx = -1;
  let minPointDist = maxDist;
  for (const path of currentPaths) {
    for (let idx = 0; idx < path.points.length; idx++) {
      const pt = path.points[idx];
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d <= minPointDist) {
        minPointDist = d;
        hitPath = path;
        hitPtIdx = idx;
      }
    }
  }
  return hitPath && hitPtIdx >= 0 ? { path: hitPath, pointIndex: hitPtIdx } : null;
}

export function findPathLineHit(
  currentPaths: MapPath[],
  x: number,
  y: number,
  maxDist: number,
  includePoints = false
): MapPath | null {
  let closestPath: MapPath | null = null;
  let minDist = maxDist;
  for (const path of currentPaths) {
    if (includePoints) {
      for (const pt of path.points) {
        const d = Math.hypot(pt.x - x, pt.y - y);
        if (d <= minDist) {
          minDist = d;
          closestPath = path;
        }
      }
    }
    for (let i = 0; i + 1 < path.points.length; i++) {
      const d = pointToSegmentDist(
        x,
        y,
        path.points[i].x,
        path.points[i].y,
        path.points[i + 1].x,
        path.points[i + 1].y
      );
      if (d <= minDist) {
        minDist = d;
        closestPath = path;
      }
    }
    if (path.closed && path.points.length >= 3) {
      const first = path.points[0];
      const last = path.points[path.points.length - 1];
      const d = pointToSegmentDist(x, y, last.x, last.y, first.x, first.y);
      if (d <= minDist) {
        minDist = d;
        closestPath = path;
      }
    }
  }
  return closestPath;
}

interface PathPropertiesSectionProps {
  selectedEntitySource: SelectedMapEntity['source'];
  selectedEntityId?: string;
  selectedPathObj: MapPath;
  onTogglePathClosed: (pathId: string, closed: boolean) => void;
  onSelectPathLine: (path: MapPath) => void;
  onSelectPathPoint: (path: MapPath, ptIndex: number) => void;
}

export const PathPropertiesSection: React.FC<PathPropertiesSectionProps> = ({
  selectedEntitySource,
  selectedEntityId,
  selectedPathObj,
  onTogglePathClosed,
  onSelectPathLine,
  onSelectPathPoint,
}) => (
  <div className="flex flex-col gap-1.5 border-t border-[#3b2d22] pt-1.5 text-[9px] text-[#d4c3a2]">
    <div className="flex items-center justify-between gap-2">
      <label className="flex items-center gap-1.5 text-[#ffe9b3] cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(selectedPathObj.closed)}
          onChange={(event) => onTogglePathClosed(selectedPathObj.id, event.target.checked)}
          className="rpg-checkbox"
        />
        Closed path
      </label>
      {selectedEntitySource === 'pathPoint' && (
        <button
          type="button"
          onClick={() => onSelectPathLine(selectedPathObj)}
          className="rpg-btn px-1.5 py-0.5 text-[8px]"
        >
          Path info
        </button>
      )}
    </div>
    <div className="flex items-center justify-between text-[#ffe9b3]">
      <span>Points ({selectedPathObj.points.length})</span>
      <span className="text-[8px] text-[#c7baaa]">Click to select</span>
    </div>
    <div className="max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
      {selectedPathObj.points.map((pt, ptIndex) => {
        const ptId = `${selectedPathObj.id}:${ptIndex}`;
        const isPtActive = selectedEntitySource === 'pathPoint' && selectedEntityId === ptId;
        return (
          <button
            key={ptId}
            type="button"
            onClick={() => onSelectPathPoint(selectedPathObj, ptIndex)}
            aria-pressed={isPtActive}
            className={`rpg-btn px-2 py-1 text-[9px] flex items-center justify-between gap-2 text-left shrink-0 ${
              isPtActive ? 'rpg-btn-active' : ''
            }`}
          >
            <span className="truncate text-[#fff5db]">Point {ptIndex + 1}</span>
            <span className="font-rpg-num text-[#ffe9b3] shrink-0">
              {Math.round(pt.x)}, {Math.round(pt.y)}
            </span>
          </button>
        );
      })}
    </div>
  </div>
);

export interface FlowFieldPreviewData {
  field: VectorFlowField;
  shaftsD: string;
  headsD: string;
}

export function buildFlowFieldArrowPaths(
  field: VectorFlowField,
  jps: JumpPointFinder
): FlowFieldPreviewData {
  const shafts: string[] = [];
  const heads: string[] = [];
  const halfLen = Math.min(field.cellWidth, field.cellHeight) * 0.27;
  const headBack = halfLen * 0.62;
  const headWing = halfLen * 0.45;

  for (let r = 0; r < field.rows; r++) {
    for (let c = 0; c < field.cols; c++) {
      if (!jps.isWalkable(c, r)) continue;
      const idx = r * field.cols + c;
      if (field.distances[idx] <= 0) continue;
      const vx = field.dirX[idx];
      const vy = field.dirY[idx];
      if (vx === 0 && vy === 0) continue;

      const cx = (c + 0.5) * field.cellWidth;
      const cy = (r + 0.5) * field.cellHeight;
      const sx = (cx - vx * halfLen).toFixed(1);
      const sy = (cy - vy * halfLen).toFixed(1);
      const tx = cx + vx * halfLen;
      const ty = cy + vy * halfLen;
      const txStr = tx.toFixed(1);
      const tyStr = ty.toFixed(1);
      const bx = tx - vx * headBack;
      const by = ty - vy * headBack;
      const w1x = (bx - vy * headWing).toFixed(1);
      const w1y = (by + vx * headWing).toFixed(1);
      const w2x = (bx + vy * headWing).toFixed(1);
      const w2y = (by - vx * headWing).toFixed(1);

      shafts.push(`M${sx} ${sy}L${txStr} ${tyStr}`);
      heads.push(`M${w1x} ${w1y}L${txStr} ${tyStr}L${w2x} ${w2y}`);
    }
  }

  return {
    field,
    shaftsD: shafts.join(''),
    headsD: heads.join(''),
  };
}

interface PathLayerOptionsProps {
  snapPathsToGrid: boolean;
  showLanePath: boolean;
  hidePathLines: boolean;
  showPathRegions: boolean;
  showFlowArrows: boolean;
  onSnapPathsToGridChange: (val: boolean) => void;
  onShowLanePathChange: (val: boolean) => void;
  onHidePathLinesChange: (val: boolean) => void;
  onShowPathRegionsChange: (val: boolean) => void;
  onShowFlowArrowsChange: (val: boolean) => void;
}

export const PathLayerOptions: React.FC<PathLayerOptionsProps> = ({
  snapPathsToGrid,
  showLanePath,
  hidePathLines,
  showPathRegions,
  showFlowArrows,
  onSnapPathsToGridChange,
  onShowLanePathChange,
  onHidePathLinesChange,
  onShowPathRegionsChange,
  onShowFlowArrowsChange,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3] cursor-pointer">
      <input
        type="checkbox"
        checked={snapPathsToGrid}
        onChange={(event) => onSnapPathsToGridChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Snap points to grid
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={showLanePath}
        onChange={(event) => onShowLanePathChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Show path guide
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={hidePathLines}
        onChange={(event) => onHidePathLinesChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Hide dashed lines
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={showPathRegions}
        onChange={(event) => onShowPathRegionsChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Show regions
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={showFlowArrows}
        onChange={(event) => onShowFlowArrowsChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Show flow arrows
    </label>
  </div>
);

interface PathPaintPanelProps {
  layerSettings: MapEditorLayerSettings;
  grassTerrainItems: PaletteItem[];
  stoneTerrainItems: PaletteItem[];
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
  onUpdatePathSettings: (
    updater: (current: MapEditorLayerSettings['path']) => MapEditorLayerSettings['path']
  ) => void;
  onPaint: () => void;
}

export const PathPaintPanel: React.FC<PathPaintPanelProps> = ({
  layerSettings,
  grassTerrainItems,
  stoneTerrainItems,
  renderPaletteButton,
  onUpdatePathSettings,
  onPaint,
}) => (
  <>
    <div className="flex flex-col gap-1.5 border-b border-[#3b2d22] pb-2">
      <label className="flex items-center justify-between gap-2 text-[9px] text-[#ffe9b3]">
        <span>Path width</span>
        <span className="font-rpg-num">{layerSettings.path.width}px</span>
      </label>
      <input
        type="range"
        min="48"
        max="900"
        step="12"
        value={layerSettings.path.width}
        onChange={(event) =>
          onUpdatePathSettings((current) => ({
            ...current,
            width: Number(event.target.value),
          }))
        }
        aria-label="Path width"
        className="w-full accent-[#e6b85f]"
      />
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={layerSettings.path.procedural}
          onChange={(event) =>
            onUpdatePathSettings((current) => ({
              ...current,
              procedural: event.target.checked,
            }))
          }
          className="rpg-checkbox"
        />
        Procedural path sprites
      </label>
      <div className="grid grid-cols-2 gap-1">
        {(['random', 'chess'] as const).map((pattern) => (
          <button
            key={pattern}
            type="button"
            disabled={!layerSettings.path.procedural}
            onClick={() =>
              onUpdatePathSettings((current) => ({
                ...current,
                pattern,
              }))
            }
            aria-pressed={layerSettings.path.pattern === pattern}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
              layerSettings.path.pattern === pattern ? 'rpg-btn-active' : ''
            }`}
          >
            {pattern}
          </button>
        ))}
      </div>
    </div>
    <div>
      <div className="text-[8px] text-[#b7d68b] tracking-wider mb-1">GRASS</div>
      <div className="grid grid-cols-3 gap-1">{grassTerrainItems.map(renderPaletteButton)}</div>
    </div>
    <div>
      <div className="text-[8px] text-[#d6c29f] tracking-wider mb-1">STONE</div>
      <div className="grid grid-cols-3 gap-1">{stoneTerrainItems.map(renderPaletteButton)}</div>
    </div>
    <button
      type="button"
      onClick={onPaint}
      title="Apply path width and procedural sprites to map tiles"
      className="rpg-btn rpg-btn-gold w-full py-1.5 text-[9px] inline-flex items-center justify-center gap-1.5"
    >
      <Paintbrush size={13} />
      <span>Paint</span>
    </button>
  </>
);

interface UnitsScatterControlsProps {
  activePathScatter: MapPathScatterSettings;
  onUpdateSelectedPathScatter: (
    updater: (current: MapPathScatterSettings) => MapPathScatterSettings
  ) => void;
  unitTab: UnitTab;
  onSelectUnitTab: (tab: UnitTab) => void;
  visibleUnitItems: PaletteItem[];
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
}

export const UnitsScatterControls: React.FC<UnitsScatterControlsProps> = ({
  activePathScatter,
  onUpdateSelectedPathScatter,
  unitTab,
  onSelectUnitTab,
  visibleUnitItems,
  renderPaletteButton,
}) => (
  <>
    <div className="rpg-well p-1.5 flex flex-col gap-1.5">
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={activePathScatter.procedural}
          onChange={(event) =>
            onUpdateSelectedPathScatter((current) => ({
              ...current,
              procedural: event.target.checked,
            }))
          }
          className="rpg-checkbox"
        />
        Scatter units along path
      </label>
      <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
        <span>Units to scatter</span>
        <input
          type="number"
          min="0"
          max="100"
          value={activePathScatter.spreadCount}
          disabled={!activePathScatter.procedural}
          onChange={(event) =>
            onUpdateSelectedPathScatter((current) => ({
              ...current,
              spreadCount: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
            }))
          }
          className="rpg-well w-14 px-1 py-0.5 text-right text-[9px] disabled:opacity-45"
        />
      </label>
      <div className="grid grid-cols-2 gap-1">
        {(['random', 'chess'] as const).map((pattern) => (
          <button
            key={pattern}
            type="button"
            disabled={!activePathScatter.procedural}
            onClick={() =>
              onUpdateSelectedPathScatter((current) => ({
                ...current,
                pattern,
              }))
            }
            aria-pressed={activePathScatter.pattern === pattern}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
              activePathScatter.pattern === pattern ? 'rpg-btn-active' : ''
            }`}
          >
            {pattern}
          </button>
        ))}
      </div>
    </div>

    <div className="grid grid-cols-3 gap-1">
      {(['heroes', 'minions', 'neutrals'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          onClick={() => onSelectUnitTab(tab)}
          aria-pressed={unitTab === tab}
          className={`rpg-btn px-1 py-1 text-[8px] capitalize truncate ${
            unitTab === tab ? 'rpg-btn-active' : ''
          }`}
        >
          {tab}
        </button>
      ))}
    </div>

    <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
      {visibleUnitItems.map(renderPaletteButton)}
    </div>
  </>
);

interface PathLayersBoxProps {
  paths: MapPath[];
  selectedPathId: string | null;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectPath: (path: MapPath) => void;
  onTogglePathVisibility: (pathId: string) => void;
  onRenamePath: (pathId: string, name: string) => void;
  onCreatePath: () => void;
  onDeletePath: (pathId: string) => void;
}

export const PathLayersBox: React.FC<PathLayersBoxProps> = ({
  paths,
  selectedPathId,
  eyeIconUrl,
  layersIconUrl,
  onSelectPath,
  onTogglePathVisibility,
  onRenamePath,
  onCreatePath,
  onDeletePath,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const commitRename = (pathId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenamePath(pathId, trimmed);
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
        <button
          type="button"
          onClick={onCreatePath}
          title="Add a new path"
          className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
        >
          <Plus size={10} />
          <span>New</span>
        </button>
      </div>

      <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
        {paths.length === 0 ? (
          <div className="rpg-well p-2 text-center text-[8px] text-[#c7baaa]">
            No paths on map. Click New or use Add point to create one.
          </div>
        ) : (
          paths.map((path) => {
            const visible = path.visible !== false;
            const active = selectedPathId === path.id;
            const isEditing = editingId === path.id;
            return (
              <div
                key={path.id}
                className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(path.id, path.name);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onBlur={() => commitRename(path.id, path.name)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      aria-label={`Rename ${path.name} path`}
                      className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                    />
                    <button
                      type="submit"
                      aria-label="Confirm path name"
                      className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                    >
                      <Check size={10} />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectPath(path)}
                    onDoubleClick={() => {
                      setEditingId(path.id);
                      setEditDraft(path.name);
                    }}
                    aria-pressed={active}
                    title="Click to select, double-click to rename"
                    className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
                      visible ? '' : 'opacity-55'
                    } ${active ? 'rpg-btn-active' : ''}`}
                  >
                    <span className="truncate">{path.name}</span>
                    <span className="font-rpg-num text-[8px] text-[#c7baaa] shrink-0">
                      {path.points.length} pts{path.closed ? ' · loop' : ''}
                    </span>
                  </button>
                )}
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(path.id);
                      setEditDraft(path.name);
                    }}
                    aria-label={`Rename ${path.name}`}
                    title={`Rename ${path.name}`}
                    className="rpg-btn w-6 h-7 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                  >
                    <Pencil size={10} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onTogglePathVisibility(path.id)}
                  aria-label={`${visible ? 'Hide' : 'Show'} ${path.name} path`}
                  aria-pressed={visible}
                  className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
                >
                  {eyeIconUrl && (
                    <img
                      src={eyeIconUrl}
                      alt=""
                      className={`pixel-img w-3.5 h-3.5 ${visible ? '' : 'grayscale opacity-50'}`}
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePath(path.id)}
                  aria-label={`Delete ${path.name}`}
                  title={`Delete ${path.name}`}
                  className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

interface PathSvgLayerProps {
  baseMap: MapData;
  mapPaths: MapPath[];
  showPathRegions: boolean;
  showLanePath: boolean;
  hidePathLines: boolean;
  showFlowArrows: boolean;
  flowFieldPreview: FlowFieldPreviewData | null;
  layerSettings: MapEditorLayerSettings;
  pathPreviewId: string | undefined;
  tileSpriteUrls: Record<string, string>;
  selectedPathId: string | null;
  hoveredPathId?: string | null;
  hoveredPathPointId?: string | null;
  selectedEntity: SelectedMapEntity;
  selectedLayerMode: EditorLayerMode;
  editorMode: EditorMode;
  activeTool: EditorToolId;
  isBoxSelected: (source: SelectedMapEntity['source'], id: string | undefined) => boolean;
  onSelectMapObject: (e: React.MouseEvent, entity: SelectedMapEntity) => void;
}

export const PathSvgLayer: React.FC<PathSvgLayerProps> = ({
  baseMap,
  mapPaths,
  showPathRegions,
  showLanePath,
  hidePathLines,
  showFlowArrows,
  flowFieldPreview,
  layerSettings,
  pathPreviewId,
  tileSpriteUrls,
  selectedPathId,
  hoveredPathId = null,
  hoveredPathPointId = null,
  selectedEntity,
  selectedLayerMode,
  editorMode,
  activeTool,
  isBoxSelected,
  onSelectMapObject,
}) => (
  <g>
    {showFlowArrows && flowFieldPreview && (
      <g pointerEvents="none" opacity={0.82}>
        <path
          d={flowFieldPreview.shaftsD}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <path
          d={flowFieldPreview.headsD}
          fill="none"
          stroke="#e0f2fe"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={flowFieldPreview.field.targetX}
          cy={flowFieldPreview.field.targetY}
          r={34}
          fill="rgba(56, 189, 248, 0.14)"
          stroke="#38bdf8"
          strokeWidth={4}
          strokeDasharray="10 8"
        />
      </g>
    )}
    {showPathRegions &&
      mapPaths
        .filter((path) => path.visible !== false)
        .map((path) => {
          if (!path.closed || path.points.length < 3) return null;
          const regionD = `M ${path.points[0].x} ${path.points[0].y} ${path.points
            .slice(1)
            .map((pt) => `L ${pt.x} ${pt.y}`)
            .join(' ')} Z`;
          return (
            <path
              key={`region-${path.id}`}
              d={regionD}
              fill="rgba(56, 189, 248, 0.18)"
              stroke="none"
              pointerEvents="none"
            />
          );
        })}
    {showLanePath && (
      <>
        {mapPaths
          .filter((path) => path.visible !== false)
          .map((path, pathIdx) => {
            const hasLine = path.points.length >= 2;
            const d = hasLine
              ? `M ${path.points[0].x} ${path.points[0].y} ${path.points
                  .slice(1)
                  .map((pt) => `L ${pt.x} ${pt.y}`)
                  .join(' ')}${path.closed && path.points.length >= 3 ? ' Z' : ''}`
              : '';
          const isPathSelected = selectedPathId === path.id && selectedEntity.source === 'path';
          const isPathHovered = hoveredPathId === path.id;
          return (
            <g key={path.id}>
              {hasLine && !hidePathLines && layerSettings.path.sprites.length > 0 && (
                <path
                  d={d}
                  fill="none"
                  stroke={
                    pathPreviewId && tileSpriteUrls[pathPreviewId]
                      ? 'url(#editor-path-pattern)'
                      : '#fbbf24'
                  }
                  strokeWidth={layerSettings.path.width}
                  opacity={0.28}
                  pointerEvents="none"
                />
              )}
              {hasLine && !hidePathLines && isPathHovered && (
                <path
                  d={d}
                  fill="none"
                  stroke="#fde047"
                  strokeWidth={16}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.35}
                  pointerEvents="none"
                />
              )}
              {hasLine && !hidePathLines && (
                <path
                  d={d}
                  fill="none"
                  stroke={isPathSelected ? '#38bdf8' : isPathHovered ? '#fde047' : '#fbbf24'}
                  strokeWidth={isPathSelected || isPathHovered ? 8 : 6}
                  strokeDasharray="36 22"
                  opacity={isPathSelected || isPathHovered ? 0.95 : 0.75}
                  pointerEvents="none"
                />
              )}
              {hasLine && !hidePathLines && (
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={28}
                  className={editorMode === 'paths' && activeTool === 'select' ? 'cursor-pointer' : undefined}
                  pointerEvents={
                    editorMode === 'paths' && activeTool === 'select' ? 'stroke' : 'none'
                  }
                  onClick={(e) =>
                    onSelectMapObject(e, buildPathEntity(path, layerSettings.path.width))
                  }
                />
              )}
              {path.points.map((point, ptIdx) => {
                const pointEntityId = `${path.id}:${ptIdx}`;
                const selected =
                  (selectedEntity.source === 'pathPoint' && selectedEntity.id === pointEntityId) ||
                  isBoxSelected('pathPoint', pointEntityId);
                const hovered = hoveredPathPointId === pointEntityId;
                const ptLabel =
                  pathIdx === 0 && path.points.length === 2
                    ? ptIdx === 0
                      ? 'START'
                      : 'END'
                    : `P${ptIdx + 1}`;
                return (
                  <g
                    key={pointEntityId}
                    className={
                      editorMode === 'paths' && activeTool === 'select' ? 'cursor-pointer' : undefined
                    }
                    pointerEvents={
                      editorMode === 'paths' && activeTool === 'select' ? 'all' : 'none'
                    }
                    onClick={(e) => onSelectMapObject(e, buildPathPointEntity(path, ptIdx))}
                  >
                    {selected && (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={28}
                        fill="none"
                        stroke="#fde047"
                        strokeWidth={6}
                        pointerEvents="none"
                      />
                    )}
                    {hovered && !selected && (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={26}
                        fill="rgba(253, 224, 71, 0.22)"
                        stroke="#fde047"
                        strokeWidth={4}
                        pointerEvents="none"
                      />
                    )}
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={18}
                      fill={selectedLayerMode === 'path' ? '#38bdf8' : '#fbbf24'}
                      stroke={selected || hovered ? '#fde047' : '#fff5db'}
                      strokeWidth={4}
                    />
                    <text
                      x={point.x}
                      y={point.y - 28}
                      textAnchor="middle"
                      fill="#fff5db"
                      fontSize={18}
                      fontWeight="bold"
                      pointerEvents="none"
                    >
                      {ptLabel}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </>
    )}
  </g>
);
