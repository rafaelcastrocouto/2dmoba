import { MapPath, MapMirrorAxis } from '../../../game/constants';
import { isPointInClosedPolygon } from '../../../game/mapActions';
import { mirrorWorldPoint } from '../types';

export function findClosedPathHit(paths: MapPath[], px: number, py: number): MapPath | null {
  let bestPath: MapPath | null = null;
  let bestArea = Infinity;
  for (const path of paths) {
    if (!path.closed || path.points.length < 3) continue;
    if (!isPointInClosedPolygon(px, py, path.points)) continue;
    let twiceArea = 0;
    for (let i = 0; i < path.points.length; i++) {
      const curr = path.points[i];
      const next = path.points[(i + 1) % path.points.length];
      twiceArea += curr.x * next.y - next.x * curr.y;
    }
    const area = Math.abs(twiceArea) / 2;
    if (area < bestArea) {
      bestArea = area;
      bestPath = path;
    }
  }
  return bestPath;
}

export function findMirroredTwinPath(
  paths: MapPath[],
  target: MapPath,
  worldWidth: number,
  worldHeight: number,
  worldCellSize: number,
  mirrorAxis: MapMirrorAxis
): MapPath | null {
  const mirrorIdA = target.id.endsWith('-mirror')
    ? target.id.slice(0, -'-mirror'.length)
    : `${target.id}-mirror`;
  const byId = paths.find((p) => p.id !== target.id && p.id === mirrorIdA);
  if (byId) return byId;
  if (target.points.length === 0) return null;
  const tol = Math.max(32, worldCellSize * 0.75);
  for (const candidate of paths) {
    if (candidate.id === target.id || candidate.points.length !== target.points.length) continue;
    const allMatch = target.points.every((pt, idx) => {
      const m = mirrorWorldPoint(pt.x, pt.y, worldWidth, worldHeight, mirrorAxis);
      const cPt = candidate.points[idx];
      const revPt = candidate.points[candidate.points.length - 1 - idx];
      return (
        Math.hypot(cPt.x - m.x, cPt.y - m.y) <= tol ||
        Math.hypot(revPt.x - m.x, revPt.y - m.y) <= tol
      );
    });
    if (allMatch) return candidate;
  }
  return null;
}
