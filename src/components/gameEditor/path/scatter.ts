import {
  CELL_SIZE,
  getGamePaths,
  MapData,
  MapEditorLayerSettings,
  MapMirrorAxis,
  MapPath,
  MapPathScatterSettings,
  ProceduralMapObject,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../../app/constants';
import { pointToSegmentDist } from '../../../app/pathfinding';
import { terrainHash } from '../tiles';
import {
  cloneSnapshot,
  DEBRIS_ITEMS,
  EditorSnapshot,
  mirrorGridCell,
  mirrorWorldPoint,
  PROP_ITEMS,
  TERRAIN_SPRITE_IDS,
  UNIT_ITEMS,
} from '../types';
import { isPointInPolygon } from './geometry';

export function scatterObjectsAlongPath(
  path: MapPath,
  pathIndex: number,
  scatter: MapPathScatterSettings,
  pathWidth: number,
  worldW: number,
  worldH: number,
  validUnitIds?: Set<string>,
  cellSize: number = CELL_SIZE,
  mirrorSymmetry: boolean = false,
  mirrorAxis: MapMirrorAxis = 'diagonal_point'
): ProceduralMapObject[] {
  const allowedIds =
    validUnitIds ??
    new Set([
      ...UNIT_ITEMS.map((item) => item.id),
      ...PROP_ITEMS.map((item) => item.id),
      ...DEBRIS_ITEMS.map((item) => item.id),
    ]);
  const unitTypes = scatter.unitTypes.filter((id) => allowedIds.has(id));
  const count = scatter.procedural
    ? Math.max(0, Math.min(100, Math.floor(scatter.spreadCount)))
    : 0;
  if (count === 0 || unitTypes.length === 0 || path.points.length === 0) return [];

  const alignToGrid = scatter.alignToGrid !== false;
  const maxCols = Math.max(1, Math.floor(worldW / cellSize));
  const maxRows = Math.max(1, Math.floor(worldH / cellSize));
  const seedOffset = (scatter.seed ?? 0) * 19.37;
  const hash = (a: number, b: number, c: number) => {
    const value =
      Math.sin((a + 1) * 127.1 + (b + 1) * 311.7 + (c + 1) * 74.7 + seedOffset) * 43758.5453123;
    return value - Math.floor(value);
  };
  const clampX = (val: number) => Math.max(0, Math.min(worldW, Math.round(val)));
  const clampY = (val: number) => Math.max(0, Math.min(worldH, Math.round(val)));
  const snapX = (val: number) => {
    const clamped = clampX(val);
    if (!alignToGrid) return clamped;
    const col = Math.max(0, Math.min(maxCols - 1, Math.floor(clamped / cellSize)));
    return clampX(col * cellSize + cellSize / 2);
  };
  const snapY = (val: number) => {
    const clamped = clampY(val);
    if (!alignToGrid) return clamped;
    const row = Math.max(0, Math.min(maxRows - 1, Math.floor(clamped / cellSize)));
    return clampY(row * cellSize + cellSize / 2);
  };
  const pickUnitId = (index: number) => {
    const unitIndex =
      scatter.pattern === 'chess'
        ? index % unitTypes.length
        : Math.floor(hash(pathIndex, index, 1) * unitTypes.length);
    return unitTypes[unitIndex];
  };

  const applyGridAndMirror = (rawObjects: ProceduralMapObject[]): ProceduralMapObject[] => {
    const snapped = rawObjects.map((obj) => ({
      ...obj,
      x: snapX(obj.x),
      y: snapY(obj.y),
    }));
    if (!mirrorSymmetry) return snapped;
    const result: ProceduralMapObject[] = [];
    for (const obj of snapped) {
      result.push(obj);
      const mirrored = mirrorWorldPoint(obj.x, obj.y, worldW, worldH, mirrorAxis);
      const mx = snapX(mirrored.x);
      const my = snapY(mirrored.y);
      if (Math.hypot(mx - obj.x, my - obj.y) >= Math.max(8, cellSize * 0.25)) {
        result.push({
          ...obj,
          id: `${obj.id}-m`,
          x: mx,
          y: my,
        });
      }
    }
    return result;
  };

  const fillRegion = Boolean(path.closed && path.points.length >= 3 && scatter.areaMode !== 'border');
  if (fillRegion) {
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

    if (area >= 64) {
      const collectGridInside = (gridStep: number): Array<{ x: number; y: number }> => {
        const pts: Array<{ x: number; y: number }> = [];
        for (let py = minY + gridStep * 0.5; py <= maxY; py += gridStep) {
          for (let px = minX + gridStep * 0.5; px <= maxX; px += gridStep) {
            if (isPointInPolygon(px, py, path.points)) {
              pts.push({ x: px, y: py });
            }
          }
        }
        return pts;
      };
      const collectTileCentersInside = (): Array<{ x: number; y: number }> => {
        const pts: Array<{ x: number; y: number }> = [];
        const cStart = Math.max(0, Math.floor(minX / cellSize));
        const cEnd = Math.min(maxCols - 1, Math.floor(maxX / cellSize));
        const rStart = Math.max(0, Math.floor(minY / cellSize));
        const rEnd = Math.min(maxRows - 1, Math.floor(maxY / cellSize));
        for (let r = rStart; r <= rEnd; r++) {
          for (let c = cStart; c <= cEnd; c++) {
            const cx = c * cellSize + cellSize / 2;
            const cy = r * cellSize + cellSize / 2;
            if (isPointInPolygon(cx, cy, path.points)) {
              pts.push({ x: cx, y: cy });
            }
          }
        }
        return pts;
      };

      if (scatter.pattern === 'chess') {
        let insidePts = alignToGrid ? collectTileCentersInside() : [];
        if (insidePts.length === 0) {
          let step = Math.max(24, Math.sqrt(area / Math.max(1, count * 1.25)));
          insidePts = collectGridInside(step);
          if (insidePts.length < count && step > 14) {
            step = Math.max(12, step * 0.5);
            insidePts = collectGridInside(step);
          }
        }
        if (insidePts.length > 0) {
          return applyGridAndMirror(
            Array.from({ length: count }, (_, index) => {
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
            })
          );
        }
      } else {
        const centroid = path.points.reduce(
          (acc, pt) => ({
            x: acc.x + pt.x / path.points.length,
            y: acc.y + pt.y / path.points.length,
          }),
          { x: 0, y: 0 }
        );
        let fallbackPt = isPointInPolygon(centroid.x, centroid.y, path.points)
          ? centroid
          : path.points[0];
        if (!isPointInPolygon(fallbackPt.x, fallbackPt.y, path.points)) {
          const coarse = collectGridInside(Math.max(12, Math.min(spanX, spanY) / 8));
          if (coarse.length > 0) fallbackPt = coarse[0];
        }
        return applyGridAndMirror(
          Array.from({ length: count }, (_, index) => {
            let chosenX = clampX(fallbackPt.x);
            let chosenY = clampY(fallbackPt.y);
            for (let attempt = 0; attempt < 64; attempt++) {
              const rx = clampX(minX + hash(pathIndex, index * 65 + attempt, 2) * spanX);
              const ry = clampY(minY + hash(pathIndex, index * 65 + attempt, 3) * spanY);
              const testX = alignToGrid ? snapX(rx) : rx;
              const testY = alignToGrid ? snapY(ry) : ry;
              if (isPointInPolygon(testX, testY, path.points)) {
                chosenX = testX;
                chosenY = testY;
                break;
              }
            }
            return {
              id: `procedural-${path.id}-${index}`,
              itemId: pickUnitId(index),
              x: chosenX,
              y: chosenY,
            };
          })
        );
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
    return applyGridAndMirror(
      Array.from({ length: count }, (_, index) => {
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
      })
    );
  }

  const totalLength = segments.reduce((sum, seg) => sum + seg.len, 0);
  const maxHalf = Math.max(12, pathWidth / 2);
  return applyGridAndMirror(
    Array.from({ length: count }, (_, index) => {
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
    })
  );
}

export function getProceduralGameObjects(
  mapData: MapData,
  settings: MapEditorLayerSettings,
  mirrorSymmetry: boolean = false,
  mirrorAxis?: MapMirrorAxis
): ProceduralMapObject[] {
  const paths = getGamePaths(mapData);
  const cellSize = mapData.world.cellSize || CELL_SIZE;
  const worldW = mapData.world.tilesX * cellSize;
  const worldH = mapData.world.tilesY * cellSize;
  const resolvedMirrorAxis = mirrorAxis ?? mapData.settings?.mirrorAxis ?? 'diagonal_point';
  const validUnitIds = new Set<string>([
    ...UNIT_ITEMS.map((item) => item.id),
    ...PROP_ITEMS.map((item) => item.id),
    ...DEBRIS_ITEMS.map((item) => item.id),
    ...(mapData.customUnits ?? []).map((u) => u.id),
  ]);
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
            worldH,
            validUnitIds,
            cellSize,
            mirrorSymmetry,
            resolvedMirrorAxis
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
    worldH,
    validUnitIds,
    cellSize,
    mirrorSymmetry,
    resolvedMirrorAxis
  );
}

export function applyPathPaintSnapshot(params: {
  snapshot: EditorSnapshot;
  layerSettings: MapEditorLayerSettings;
  targetPaths: MapPath[];
  mirrorSymmetry: boolean;
  mirrorAxis?: MapMirrorAxis;
  worldTilesX?: number;
  worldTilesY?: number;
  cellSize?: number;
}): { next: EditorSnapshot; paintedCount: number } {
  const {
    snapshot,
    layerSettings,
    targetPaths,
    mirrorSymmetry,
    mirrorAxis = 'diagonal_point',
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
        const mirrored = mirrorGridCell(col, row, worldTilesX, worldTilesY, mirrorAxis);
        next.paintedTiles[`${mirrored.col},${mirrored.row}`] = tileId;
      }
      paintedCount++;
    }
  }

  return { next, paintedCount };
}
