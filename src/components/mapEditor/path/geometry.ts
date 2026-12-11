import { MapPath } from '../../../game/constants';
import { pointToSegmentDist } from '../../../game/pathfinding';
import { SelectedMapEntity } from '../types';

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
