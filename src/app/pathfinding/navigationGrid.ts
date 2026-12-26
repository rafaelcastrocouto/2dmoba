import {
  CELL_SIZE,
  decodeCustomLayerTiles,
  getGameDebris,
  getGameObstacles,
  getGamePaths,
  GRID_COLS,
  GRID_ROWS,
  MAP_DATA,
  type MapData,
  type MapPath,
} from '../constants';
import type { FloorDebris, Obstacle, UnitLane } from '../types';
import { VectorFlowField } from './flowField';
import { JumpPointFinder } from './jps';
import { pointToSegmentDist } from './math';

export function resolveLaneId(path: Pick<MapPath, 'id' | 'name'>): UnitLane {
  const idLower = path.id.trim().toLowerCase();
  if (idLower === 'mid' || idLower === 'mid-lane' || idLower === 'middle') return 'mid';
  if (idLower === 'top' || idLower === 'top-lane') return 'top';
  if (idLower === 'bot' || idLower === 'bot-lane' || idLower === 'bottom' || idLower === 'bottom-lane') {
    return 'bot';
  }
  return path.id || 'mid';
}

export function buildLaneFlowFields(
  jps: JumpPointFinder,
  paths: MapPath[]
): Map<UnitLane, VectorFlowField[]> {
  const cache = new Map<UnitLane, VectorFlowField[]>();
  for (const path of paths) {
    const pointFields = path.points.map((pt) => new VectorFlowField(jps, pt.x, pt.y));
    const resolved = resolveLaneId(path);
    const key: UnitLane = cache.has(resolved) ? path.id : resolved;
    cache.set(key, pointFields);
  }
  return cache;
}

export function buildNavigationGrid(mapData: MapData = MAP_DATA): {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
} {
  const cellSize = mapData.world?.cellSize || CELL_SIZE;
  const cols = mapData.world?.tilesX || GRID_COLS;
  const rows = mapData.world?.tilesY || GRID_ROWS;
  const worldW = cols * cellSize;
  const worldH = rows * cellSize;
  const jps = new JumpPointFinder(cols, rows, worldW, worldH);
  const mapObstacles = getGameObstacles(mapData);
  const obstacles = [...mapObstacles, ...mapData.buildings.landmarks].map(
    ({ blocksPathfinding: _blocksPathfinding, ...obstacle }) => obstacle
  );
  const proceduralBuildingKinds: Record<string, { kind: Obstacle['kind']; radius: number }> = {
    fountainblue: { kind: 'buildingWatchtower', radius: 32 },
    fountainred: { kind: 'buildingWatchtower', radius: 32 },
    towerblue: { kind: 'buildingWatchtower', radius: 32 },
    towerred: { kind: 'buildingWatchtower', radius: 32 },
    forgeblue: { kind: 'forgeBuilding', radius: 32 },
    forgered: { kind: 'forgeBuilding', radius: 32 },
    goldMine: { kind: 'goldMine', radius: 36 },
    buildingWatchtower: { kind: 'buildingWatchtower', radius: 32 },
    roTree: { kind: 'roTree', radius: 24 },
    roCypress: { kind: 'roCypress', radius: 22 },
    roPine: { kind: 'roPine', radius: 24 },
    roBoulder: { kind: 'roBoulder', radius: 22 },
    roRuin: { kind: 'roRuin', radius: 26 },
    roBrokenPillar: { kind: 'roBrokenPillar', radius: 22 },
    roStump: { kind: 'roStump', radius: 17 },
    roBush: { kind: 'roBush', radius: 17 },
  };
  const floorDebris = getGameDebris(mapData);
  const proceduralDebrisKinds = new Set(['debrisLeaves', 'debrisFlowers', 'debrisStones']);
  for (const object of mapData.proceduralObjects ?? []) {
    if (proceduralDebrisKinds.has(object.itemId)) {
      floorDebris.push({
        kind: object.itemId as FloorDebris['kind'],
        x: object.x,
        y: object.y,
        size: 20,
      });
      continue;
    }
    const spec = proceduralBuildingKinds[object.itemId];
    if (spec) {
      const { kind, radius } = spec;
      const team =
        kind === 'forgeBuilding'
          ? object.itemId === 'forgered'
            ? 'red'
            : 'blue'
          : undefined;
      obstacles.push(
        team
          ? { kind, team, x: object.x, y: object.y, radius }
          : { kind, x: object.x, y: object.y, radius }
      );
      if (object.blocksPathfinding !== false) {
        jps.setBlockedRect(object.x, object.y, radius, radius);
      }
    } else if (object.blocksPathfinding) {
      jps.setBlockedRect(object.x, object.y, 18, 18);
    }
  }
  const lane = mapData.lane;
  const pathfinding = mapData.pathfinding;
  const enforceLaneBoundary = pathfinding.enforceLaneBoundary === true;
  const laneDeleted = Boolean(mapData.editorLayers?.tiles?.laneDeleted);
  const openPaths = getGamePaths(mapData).filter((p) => !p.closed && p.points.length >= 2);
  const blockedTerrainChars = new Set<string>();
  for (const entry of mapData.terrainLegend ?? []) {
    if (entry.blocksPathfinding) blockedTerrainChars.add(entry.character);
  }
  if (mapData.editorLayers?.tiles?.grass?.blocksPathfinding) {
    blockedTerrainChars.add('g');
  }
  if (!laneDeleted && mapData.editorLayers?.tiles?.lane?.blocksPathfinding) {
    blockedTerrainChars.add('l');
  }

  for (let r = 0; r < rows; r++) {
    const terrainRow = mapData.terrain[r] ?? '';
    for (let c = 0; c < cols; c++) {
      const rawCh = terrainRow[c] ?? 'g';
      const ch = laneDeleted && rawCh === 'l' ? 'g' : rawCh;
      if (blockedTerrainChars.has(ch)) {
        jps.setBlocked(c, r, true);
        continue;
      }
      if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) {
        jps.setBlocked(c, r, true);
        continue;
      }
      if (!enforceLaneBoundary) continue;
      const { x, y } = jps.gridToWorld(c, r);
      let dLane = pointToSegmentDist(x, y, lane.start.x, lane.start.y, lane.end.x, lane.end.y);
      if (openPaths.length > 0) {
        dLane = Infinity;
        for (const path of openPaths) {
          for (let i = 0; i < path.points.length - 1; i++) {
            const a = path.points[i];
            const b = path.points[i + 1];
            const segDist = pointToSegmentDist(x, y, a.x, a.y, b.x, b.y);
            if (segDist < dLane) dLane = segDist;
          }
        }
      }
      if (dLane > pathfinding.laneBoundaryDistance) {
        jps.setBlocked(c, r, true);
      }
    }
  }

  for (const customLayer of mapData.editorLayers?.tiles?.customLayers ?? []) {
    if (customLayer.visible === false || !customLayer.blocksPathfinding) continue;
    for (const tileKey of decodeCustomLayerTiles(customLayer.tiles)) {
      const [colStr, rowStr] = tileKey.split(',');
      const c = Number(colStr);
      const r = Number(rowStr);
      if (Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < cols && r < rows) {
        jps.setBlocked(c, r, true);
      }
    }
  }

  const hasPropGrid = Array.isArray(mapData.props) && Array.isArray(mapData.propsLegend);
  for (const obstacle of mapObstacles) {
    if (!obstacle.blocksPathfinding) continue;
    if (hasPropGrid && obstacle.radius <= cellSize * 0.55) {
      const g = jps.worldToGrid(obstacle.x, obstacle.y);
      jps.setBlocked(g.c, g.r, true);
    } else {
      jps.setBlockedRect(obstacle.x, obstacle.y, obstacle.radius, obstacle.radius);
    }
  }

  for (const camp of mapData.camps) {
    if ((camp as { blocksPathfinding?: boolean }).blocksPathfinding) {
      const campRadius = camp.kind === 'lion' ? 32 : 22;
      jps.setBlockedRect(camp.x, camp.y, campRadius, campRadius);
    }
  }

  for (const landmark of mapData.buildings.landmarks) {
    if (landmark.blocksPathfinding) {
      jps.setBlockedRect(landmark.x, landmark.y, landmark.radius, landmark.radius);
    }
  }

  for (const fountain of Object.values(mapData.buildings.fountains)) {
    if (fountain.deleted) continue;
    jps.setBlockedRect(
      fountain.x,
      fountain.y,
      fountain.pathfindingRadius,
      fountain.pathfindingRadius
    );
  }

  for (const tower of Object.values(mapData.buildings.towers)) {
    if (tower.deleted) continue;
    jps.setBlockedRect(tower.x, tower.y, tower.radius, tower.radius);
  }

  for (const forge of Object.values(mapData.buildings.forges)) {
    if (forge.deleted) continue;
    const half = forge.radius || 34;
    jps.setBlockedRect(forge.x, forge.y, half, half);
  }

  obstacles.sort((a, b) => a.y - b.y);
  return { jps, obstacles, floorDebris };
}

export function buildGameObstaclesAndJPS(mapData: MapData = MAP_DATA): {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
  laneFlowFields: Map<UnitLane, VectorFlowField[]>;
} {
  const { jps, obstacles, floorDebris } = buildNavigationGrid(mapData);
  const laneFlowFields = buildLaneFlowFields(jps, getGamePaths(mapData));
  return { jps, obstacles, floorDebris, laneFlowFields };
}
