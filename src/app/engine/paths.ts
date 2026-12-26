import {
  BLUE_FOUNTAIN,
  getGamePaths,
  HERO_RADIUS,
  MAP_DATA,
  type MapPath,
  MELEE_RANGE,
  RED_FOUNTAIN,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import { clamp, dist, pointToSegmentDist, resolveLaneId, VectorFlowField } from '../pathfinding';
import type { CombatEntity, MinionEntity, Point, Team, UnitLane } from '../types';
import { isTower } from './math';
import type { EngineInternals } from './types';

export function getMinionWaypoint(
  engine: EngineInternals,
  minion: MinionEntity,
  target: CombatEntity
): Point {
  const dx = target.x - minion.x;
  const dy = target.y - minion.y;
  const distanceSq = dx * dx + dy * dy;
  if (distanceSq === 0) return { x: target.x, y: target.y };

  const distance = Math.sqrt(distanceSq);
  const ux = dx / distance;
  const uy = dy / distance;
  const cellStep = Math.min(engine.jps.cellWidth, engine.jps.cellHeight);
  const maxRayDist = isTower(target)
    ? Math.max(0, distance - target.radius - cellStep * 0.5)
    : distance;
  const steps = Math.max(1, Math.ceil(maxRayDist / (cellStep * 0.25)));

  let blockedCol = -1;
  let blockedRow = -1;
  let prev = engine.jps.worldToGrid(minion.x, minion.y);

  for (let i = 1; i <= steps; i++) {
    const rayDist = (maxRayDist * i) / steps;
    const g = engine.jps.worldToGrid(minion.x + ux * rayDist, minion.y + uy * rayDist);
    if (!engine.jps.isWalkable(g.c, g.r)) {
      blockedCol = g.c;
      blockedRow = g.r;
      break;
    }
    if (g.c !== prev.c && g.r !== prev.r) {
      if (!engine.jps.isWalkable(prev.c, g.r)) {
        blockedCol = prev.c;
        blockedRow = g.r;
        break;
      }
      if (!engine.jps.isWalkable(g.c, prev.r)) {
        blockedCol = g.c;
        blockedRow = prev.r;
        break;
      }
    }
    prev = g;
  }

  if (blockedCol === -1) return { x: target.x, y: target.y };

  const bounds = engine.jps.getCellBounds(blockedCol, blockedRow);
  const pad = minion.radius + 8;
  const candidates: Point[] = [
    { x: bounds.left - pad, y: bounds.top - pad },
    { x: bounds.right + pad, y: bounds.top - pad },
    { x: bounds.left - pad, y: bounds.bottom + pad },
    { x: bounds.right + pad, y: bounds.bottom + pad },
  ];

  const centerX = (bounds.left + bounds.right) * 0.5;
  const centerY = (bounds.top + bounds.bottom) * 0.5;
  for (const side of [1, -1] as const) {
    const sideOffset = cellStep * 0.5 + pad;
    candidates.push({
      x: centerX - uy * side * sideOffset,
      y: centerY + ux * side * sideOffset,
    });
  }

  let bestPoint: Point | null = null;
  let bestScore = Infinity;
  for (const cand of candidates) {
    const g = engine.jps.worldToGrid(cand.x, cand.y);
    if (!engine.jps.isWalkable(g.c, g.r)) continue;
    const resolved = { x: cand.x, y: cand.y };
    engine.jps.resolveCircleCollision(resolved, minion.radius);
    const score = dist(minion.x, minion.y, resolved.x, resolved.y) + dist(resolved.x, resolved.y, target.x, target.y);
    if (score < bestScore) {
      bestScore = score;
      bestPoint = resolved;
    }
  }

  if (bestPoint) return bestPoint;

  const nw = engine.jps.findNearestWalkable(blockedCol, blockedRow);
  return engine.jps.gridToWorld(nw.c, nw.r);
}

export function getLanePaths(): MapPath[] {
  const all = getGamePaths(MAP_DATA);
  const open = all.filter((p) => !p.closed && p.points.length >= 2);
  return open.length > 0 ? open : all.filter((p) => p.points.length > 0);
}

export function resolvePathLaneKey(engine: EngineInternals, path: MapPath): UnitLane {
  const resolved = resolveLaneId(path);
  if (engine.laneFlowFields.has(resolved)) return resolved;
  if (engine.laneFlowFields.has(path.id)) return path.id;
  return resolved;
}

export function resolveNearestLane(engine: EngineInternals, x: number, y: number): UnitLane {
  const paths = getLanePaths();
  if (paths.length === 0) return 'mid';
  let bestPath = paths[0];
  let bestDist = Infinity;
  for (const path of paths) {
    if (path.points.length === 1) {
      const d = dist(x, y, path.points[0].x, path.points[0].y);
      if (d < bestDist) {
        bestDist = d;
        bestPath = path;
      }
      continue;
    }
    for (let i = 0; i < path.points.length - 1; i++) {
      const a = path.points[i];
      const b = path.points[i + 1];
      const d = pointToSegmentDist(x, y, a.x, a.y, b.x, b.y);
      if (d < bestDist) {
        bestDist = d;
        bestPath = path;
      }
    }
  }
  return resolvePathLaneKey(engine, bestPath);
}

export function resolveMinionLaneForward(path: MapPath, team: Team): boolean {
  if (path.points.length <= 1) return true;
  const first = path.points[0];
  const last = path.points[path.points.length - 1];
  const padX = Math.min(240, WORLD_WIDTH * 0.25);
  const padY = Math.min(240, WORLD_HEIGHT * 0.25);
  const blueRef = !BLUE_FOUNTAIN.deleted
    ? BLUE_FOUNTAIN
    : { x: padX, y: WORLD_HEIGHT - padY };
  const redRef = !RED_FOUNTAIN.deleted
    ? RED_FOUNTAIN
    : { x: WORLD_WIDTH - padX, y: padY };
  const blueStartsFirst =
    dist(first.x, first.y, blueRef.x, blueRef.y) +
      dist(last.x, last.y, redRef.x, redRef.y) <=
    dist(first.x, first.y, redRef.x, redRef.y) +
      dist(last.x, last.y, blueRef.x, blueRef.y);
  return team === 'blue' ? blueStartsFirst : !blueStartsFirst;
}

export function assignMinionLanePath(
  engine: EngineInternals,
  m: MinionEntity,
  preferredPathId?: string,
  preferredPointIndex?: number
): void {
  const paths = getLanePaths();
  if (paths.length === 0) {
    m.lane = m.lane || 'mid';
    return;
  }

  let chosen = preferredPathId
    ? paths.find((p) => p.id === preferredPathId || resolvePathLaneKey(engine, p) === preferredPathId)
    : m.lane
      ? paths.find((p) => p.id === m.lane || resolvePathLaneKey(engine, p) === m.lane)
      : undefined;
  if (!chosen) {
    let bestDist = Infinity;
    for (const path of paths) {
      if (path.points.length === 1) {
        const d = dist(m.x, m.y, path.points[0].x, path.points[0].y);
        if (d < bestDist) {
          bestDist = d;
          chosen = path;
        }
        continue;
      }
      for (let i = 0; i < path.points.length - 1; i++) {
        const a = path.points[i];
        const b = path.points[i + 1];
        const d = pointToSegmentDist(m.x, m.y, a.x, a.y, b.x, b.y);
        if (d < bestDist) {
          bestDist = d;
          chosen = path;
        }
      }
    }
  }
  if (!chosen) chosen = paths[0];

  const forward = resolveMinionLaneForward(chosen, m.team);
  let pointIndex = 0;
  if (
    typeof preferredPointIndex === 'number' &&
    Number.isInteger(preferredPointIndex) &&
    preferredPointIndex >= 0 &&
    preferredPointIndex < chosen.points.length
  ) {
    pointIndex = preferredPointIndex;
  } else if (chosen.points.length > 1) {
    let bestSegIdx = 0;
    let bestSegDist = Infinity;
    for (let i = 0; i < chosen.points.length - 1; i++) {
      const a = chosen.points[i];
      const b = chosen.points[i + 1];
      const d = pointToSegmentDist(m.x, m.y, a.x, a.y, b.x, b.y);
      if (d < bestSegDist) {
        bestSegDist = d;
        bestSegIdx = i;
      }
    }
    pointIndex = forward ? bestSegIdx + 1 : bestSegIdx;
  }

  m.lane = resolvePathLaneKey(engine, chosen);
  m.lanePointIndex = pointIndex;
  m.laneForward = forward;
}

export function getMinionFlowField(
  engine: EngineInternals,
  m: MinionEntity
): { field: VectorFlowField; isFinalPoint: boolean } | null {
  if (
    !m.lane ||
    m.lanePointIndex === undefined ||
    m.laneForward === undefined ||
    !engine.laneFlowFields.has(m.lane)
  ) {
    assignMinionLanePath(engine, m);
  }
  let fields = m.lane ? engine.laneFlowFields.get(m.lane) : undefined;
  if (!fields || fields.length === 0) {
    for (const candidate of engine.laneFlowFields.values()) {
      if (candidate.length > 0) {
        fields = candidate;
        break;
      }
    }
  }
  if (!fields || fields.length === 0) return null;

  const forward = m.laneForward ?? m.team === 'blue';
  let idx = clamp(m.lanePointIndex ?? (forward ? fields.length - 1 : 0), 0, fields.length - 1);
  let isFinal = forward ? idx >= fields.length - 1 : idx <= 0;

  while (!isFinal && dist(m.x, m.y, fields[idx].targetX, fields[idx].targetY) <= MELEE_RANGE) {
    idx = forward ? idx + 1 : idx - 1;
    m.lanePointIndex = idx;
    isFinal = forward ? idx >= fields.length - 1 : idx <= 0;
  }

  return { field: fields[idx], isFinalPoint: isFinal };
}

export function clampWalkable(
  engine: EngineInternals,
  wx: number,
  wy: number,
  radius = HERO_RADIUS
): Point {
  const minX = engine.jps.cellWidth + radius;
  const maxX = WORLD_WIDTH - engine.jps.cellWidth - radius;
  const minY = engine.jps.cellHeight + radius;
  const maxY = WORLD_HEIGHT - engine.jps.cellHeight - radius;
  const x = minX <= maxX ? clamp(wx, minX, maxX) : WORLD_WIDTH / 2;
  const y = minY <= maxY ? clamp(wy, minY, maxY) : WORLD_HEIGHT / 2;
  const g = engine.jps.worldToGrid(x, y);
  const pt = engine.jps.isWalkable(g.c, g.r)
    ? { x, y }
    : engine.jps.gridToWorld(...(() => {
        const nw = engine.jps.findNearestWalkable(g.c, g.r);
        return [nw.c, nw.r] as const;
      })());
  engine.jps.resolveCircleCollision(pt, radius);
  return pt;
}
