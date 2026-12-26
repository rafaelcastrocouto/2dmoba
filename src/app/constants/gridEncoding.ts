import type { FloorDebris, Obstacle } from '../types';
import type { DebrisLegendEntry, MapData, MapPath, MapPattern, PropsLegendEntry } from './types';
import { CELL_SIZE } from './gameState';

export const DEFAULT_PROPS_LEGEND: PropsLegendEntry[] = [
  { character: 'T', id: 'roTree', radius: 24, blocksPathfinding: true },
  { character: 'C', id: 'roCypress', radius: 22, blocksPathfinding: true },
  { character: 'P', id: 'roPine', radius: 24, blocksPathfinding: true },
  { character: 'B', id: 'roBoulder', radius: 22, blocksPathfinding: true },
  { character: 'R', id: 'roRuin', radius: 26, blocksPathfinding: true },
  { character: 'I', id: 'roBrokenPillar', radius: 22, blocksPathfinding: true },
  { character: 'S', id: 'roStump', radius: 17, blocksPathfinding: true },
  { character: 'U', id: 'roBush', radius: 17, blocksPathfinding: true },
];

export const DEFAULT_DEBRIS_LEGEND: DebrisLegendEntry[] = [
  { character: 'l', id: 'debrisLeaves', size: 19 },
  { character: 'f', id: 'debrisFlowers', size: 20 },
  { character: 's', id: 'debrisStones', size: 22 },
];

const LEGEND_CHAR_POOL =
  'TCPBMRISUtcpbmrisuLFAClfacadefghijkmnopqvwxyzABDEFGHJKNOPQVWXYZ0123456789';

function findNearestEmptyGridCell(
  grid: string[][],
  targetCol: number,
  targetRow: number,
  tilesX: number,
  tilesY: number
): [number, number] | null {
  if (grid[targetRow]?.[targetCol] === '.') return [targetCol, targetRow];
  const maxRadius = Math.max(tilesX, tilesY);
  for (let rad = 1; rad <= maxRadius; rad++) {
    const candidates: Array<{ c: number; r: number; distSq: number }> = [];
    const rMin = Math.max(0, targetRow - rad);
    const rMax = Math.min(tilesY - 1, targetRow + rad);
    const cMin = Math.max(0, targetCol - rad);
    const cMax = Math.min(tilesX - 1, targetCol + rad);
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        if (Math.max(Math.abs(c - targetCol), Math.abs(r - targetRow)) !== rad) continue;
        if (grid[r][c] !== '.') continue;
        const dc = c - targetCol;
        const dr = r - targetRow;
        candidates.push({ c, r, distSq: dc * dc + dr * dr });
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.distSq - b.distSq);
      return [candidates[0].c, candidates[0].r];
    }
  }
  return null;
}

export function getGameObstacles(mapData: MapData): (Obstacle & { blocksPathfinding: boolean })[] {
  if (Array.isArray(mapData.props) && Array.isArray(mapData.propsLegend)) {
    const cellSize = mapData.world?.cellSize || CELL_SIZE;
    const byChar = new Map(mapData.propsLegend.map((entry) => [entry.character, entry] as const));
    const expanded: (Obstacle & { blocksPathfinding: boolean })[] = [];
    for (let r = 0; r < mapData.props.length; r++) {
      const row = mapData.props[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        const entry = byChar.get(ch);
        if (!entry) continue;
        expanded.push({
          kind: entry.id,
          x: (c + 0.5) * cellSize,
          y: (r + 0.5) * cellSize,
          radius: entry.radius,
          blocksPathfinding: entry.blocksPathfinding,
        });
      }
    }
    return expanded;
  }
  return (mapData.obstacles ?? []).map((o) => ({ ...o }));
}

export function getGameDebris(mapData: MapData): FloorDebris[] {
  if (Array.isArray(mapData.debris) && Array.isArray(mapData.debrisLegend)) {
    const cellSize = mapData.world?.cellSize || CELL_SIZE;
    const byChar = new Map(mapData.debrisLegend.map((entry) => [entry.character, entry] as const));
    const expanded: FloorDebris[] = [];
    for (let r = 0; r < mapData.debris.length; r++) {
      const row = mapData.debris[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        const entry = byChar.get(ch);
        if (!entry) continue;
        expanded.push({
          kind: entry.id,
          x: (c + 0.5) * cellSize,
          y: (r + 0.5) * cellSize,
          size: entry.size,
        });
      }
    }
    return expanded;
  }
  return (mapData.floorDebris ?? []).map((d) => ({ ...d }));
}

export function getGamePaths(mapData: MapData): MapPath[] {
  if (Array.isArray(mapData.paths)) {
    return mapData.paths.map((path) => ({
      id: path.id,
      name: path.name,
      points: path.points.map((pt) => ({ x: pt.x, y: pt.y })),
      closed: Boolean(path.closed),
      ...(path.visible === false ? { visible: false } : {}),
      ...(path.scatter
        ? {
            scatter: {
              procedural: Boolean(path.scatter.procedural),
              spreadCount: Number.isFinite(path.scatter.spreadCount)
                ? path.scatter.spreadCount
                : 12,
              unitTypes: Array.isArray(path.scatter.unitTypes)
                ? [...path.scatter.unitTypes]
                : [],
              pattern: (path.scatter.pattern === 'chess'
                ? 'chess'
                : path.scatter.pattern === 'autotile'
                  ? 'autotile'
                  : 'random') as MapPattern,
              ...(path.scatter.areaMode ? { areaMode: path.scatter.areaMode } : {}),
              ...(path.scatter.seed !== undefined ? { seed: path.scatter.seed } : {}),
              ...(path.scatter.alignToGrid !== undefined
                ? { alignToGrid: path.scatter.alignToGrid }
                : {}),
            },
          }
        : {}),
      ...(path.particleEmitter ? { particleEmitter: { ...path.particleEmitter } } : {}),
      ...(path.pointEmitters
        ? {
            pointEmitters: Object.fromEntries(
              Object.entries(path.pointEmitters).map(([k, v]) => [k, { ...v }])
            ),
          }
        : {}),
    }));
  }
  return [
    {
      id: 'mid-lane',
      name: 'Mid Lane',
      points: [
        { x: mapData.lane.start.x, y: mapData.lane.start.y },
        { x: mapData.lane.end.x, y: mapData.lane.end.y },
      ],
      closed: false,
    },
  ];
}

export function encodeGameProps(
  obstacles: Array<Obstacle & { blocksPathfinding: boolean }>,
  world: { cellSize: number; tilesX: number; tilesY: number },
  existingLegend?: PropsLegendEntry[]
): { props: string[]; propsLegend: PropsLegendEntry[] } {
  const { cellSize, tilesX, tilesY } = world;
  const grid = Array.from({ length: tilesY }, () => Array.from({ length: tilesX }, () => '.'));
  const legend: PropsLegendEntry[] = (
    existingLegend && existingLegend.length > 0 ? existingLegend : DEFAULT_PROPS_LEGEND
  ).map((entry) => ({ ...entry }));
  for (const def of DEFAULT_PROPS_LEGEND) {
    if (!legend.some((e) => e.character === def.character)) {
      legend.push({ ...def });
    }
  }
  const usedChars = new Set<string>(['.', ' ']);
  for (const entry of legend) usedChars.add(entry.character);

  const allocChar = (preferred?: string): string => {
    if (preferred && !usedChars.has(preferred)) {
      usedChars.add(preferred);
      return preferred;
    }
    for (const ch of LEGEND_CHAR_POOL) {
      if (!usedChars.has(ch)) {
        usedChars.add(ch);
        return ch;
      }
    }
    return '?';
  };

  const activeChars = new Set<string>(DEFAULT_PROPS_LEGEND.map((d) => d.character));
  for (const obs of obstacles) {
    let entry = legend.find(
      (e) =>
        e.id === obs.kind &&
        e.radius === obs.radius &&
        e.blocksPathfinding === obs.blocksPathfinding
    );
    if (!entry) {
      const def = DEFAULT_PROPS_LEGEND.find((d) => d.id === obs.kind);
      const preferred =
        def && !obs.blocksPathfinding ? def.character.toLowerCase() : undefined;
      entry = {
        character: allocChar(preferred),
        id: obs.kind,
        radius: obs.radius,
        blocksPathfinding: obs.blocksPathfinding,
      };
      legend.push(entry);
    }
    const targetCol = Math.max(0, Math.min(tilesX - 1, Math.floor(obs.x / cellSize)));
    const targetRow = Math.max(0, Math.min(tilesY - 1, Math.floor(obs.y / cellSize)));
    const spot = findNearestEmptyGridCell(grid, targetCol, targetRow, tilesX, tilesY);
    if (spot) {
      grid[spot[1]][spot[0]] = entry.character;
      activeChars.add(entry.character);
    }
  }

  return {
    props: grid.map((row) => row.join('')),
    propsLegend: legend.filter((entry) => activeChars.has(entry.character)),
  };
}

export function encodeGameDebris(
  debrisList: FloorDebris[],
  world: { cellSize: number; tilesX: number; tilesY: number },
  existingLegend?: DebrisLegendEntry[]
): { debris: string[]; debrisLegend: DebrisLegendEntry[] } {
  const { cellSize, tilesX, tilesY } = world;
  const grid = Array.from({ length: tilesY }, () => Array.from({ length: tilesX }, () => '.'));
  const legend: DebrisLegendEntry[] = (
    existingLegend && existingLegend.length > 0 ? existingLegend : DEFAULT_DEBRIS_LEGEND
  ).map((entry) => ({ ...entry }));
  for (const def of DEFAULT_DEBRIS_LEGEND) {
    if (!legend.some((e) => e.character === def.character)) {
      legend.push({ ...def });
    }
  }
  const usedChars = new Set<string>(['.', ' ']);
  for (const entry of legend) usedChars.add(entry.character);

  const allocChar = (): string => {
    for (const ch of LEGEND_CHAR_POOL) {
      if (!usedChars.has(ch)) {
        usedChars.add(ch);
        return ch;
      }
    }
    return '?';
  };

  const activeChars = new Set<string>(DEFAULT_DEBRIS_LEGEND.map((d) => d.character));
  for (const item of debrisList) {
    let entry =
      legend.find((e) => e.id === item.kind && e.size === item.size) ??
      legend.find((e) => e.id === item.kind);
    if (!entry) {
      entry = {
        character: allocChar(),
        id: item.kind,
        size: item.size || 20,
      };
      legend.push(entry);
    }
    const targetCol = Math.max(0, Math.min(tilesX - 1, Math.floor(item.x / cellSize)));
    const targetRow = Math.max(0, Math.min(tilesY - 1, Math.floor(item.y / cellSize)));
    const spot = findNearestEmptyGridCell(grid, targetCol, targetRow, tilesX, tilesY);
    if (spot) {
      grid[spot[1]][spot[0]] = entry.character;
      activeChars.add(entry.character);
    }
  }

  return {
    debris: grid.map((row) => row.join('')),
    debrisLegend: legend.filter((entry) => activeChars.has(entry.character)),
  };
}

export function isCustomLayerCoordList(tiles: string[]): boolean {
  return tiles.length > 0 && tiles.every((entry) => /^-?\d+,-?\d+$/.test(entry));
}

export function decodeCustomLayerTiles(tiles: string[] | undefined | null): string[] {
  if (!Array.isArray(tiles) || tiles.length === 0) return [];
  if (isCustomLayerCoordList(tiles)) return [...tiles];
  const coords: string[] = [];
  for (let r = 0; r < tiles.length; r++) {
    const row = tiles[r];
    if (typeof row !== 'string') continue;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch !== '.' && ch !== ' ') {
        coords.push(`${c},${r}`);
      }
    }
  }
  return coords;
}

export function encodeCustomLayerTilesToAscii(
  tiles: string[] | undefined | null,
  tilesX: number,
  tilesY: number,
  char = '#'
): string[] {
  const safeCols = Math.max(1, Math.floor(tilesX));
  const safeRows = Math.max(1, Math.floor(tilesY));
  const grid = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => '.')
  );
  const coords = decodeCustomLayerTiles(tiles);
  for (const key of coords) {
    const [colStr, rowStr] = key.split(',');
    const c = Number(colStr);
    const r = Number(rowStr);
    if (Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < safeCols && r < safeRows) {
      grid[r][c] = char;
    }
  }
  return grid.map((row) => row.join(''));
}

const decodedCustomTileSetCache = new WeakMap<string[], Set<string>>();
export function getCustomLayerTileSet(tiles: string[]): Set<string> {
  let set = decodedCustomTileSetCache.get(tiles);
  if (!set) {
    set = new Set(decodeCustomLayerTiles(tiles));
    decodedCustomTileSetCache.set(tiles, set);
  }
  return set;
}
