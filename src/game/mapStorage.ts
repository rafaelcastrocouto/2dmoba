import { BUILT_IN_MAPS, cloneMapData, DEFAULT_MAP_DATA, MapData } from './constants';

export const CUSTOM_MAPS_STORAGE_KEY = 'olympus_lane_custom_maps_v1';

export interface InGameMapEntry {
  mapData: MapData;
  builtIn: boolean;
}

const BUILT_IN_IDS = new Set(BUILT_IN_MAPS.map((m) => m.id));

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isPoint(val: unknown): boolean {
  return isRecord(val) && Number.isFinite(val.x) && Number.isFinite(val.y);
}

function isValidStoredMap(raw: unknown): raw is MapData {
  if (!isRecord(raw)) return false;
  const buildings = raw.buildings;
  const lane = raw.lane;
  const pathfinding = raw.pathfinding;
  const hasProps =
    (Array.isArray(raw.props) &&
      raw.props.every((row) => typeof row === 'string') &&
      Array.isArray(raw.propsLegend)) ||
    Array.isArray(raw.obstacles);
  const hasDebris =
    (Array.isArray(raw.debris) &&
      raw.debris.every((row) => typeof row === 'string') &&
      Array.isArray(raw.debrisLegend)) ||
    Array.isArray(raw.floorDebris);

  return (
    typeof raw.id === 'string' &&
    raw.id.trim().length > 0 &&
    typeof raw.name === 'string' &&
    raw.name.trim().length > 0 &&
    Array.isArray(raw.terrain) &&
    raw.terrain.every((row) => typeof row === 'string') &&
    Array.isArray(raw.terrainLegend) &&
    hasProps &&
    hasDebris &&
    Array.isArray(raw.camps) &&
    isRecord(lane) &&
    isPoint(lane.start) &&
    isPoint(lane.end) &&
    Number.isFinite(lane.halfWidth) &&
    isRecord(pathfinding) &&
    Number.isFinite(pathfinding.cellSize) &&
    Number.isFinite(pathfinding.heroClearance) &&
    isRecord(buildings) &&
    isRecord(buildings.fountains) &&
    isPoint(buildings.fountains.blue) &&
    isPoint(buildings.fountains.red) &&
    isRecord(buildings.forges) &&
    isPoint(buildings.forges.blue) &&
    isPoint(buildings.forges.red) &&
    isRecord(buildings.towers) &&
    isPoint(buildings.towers.blue) &&
    isPoint(buildings.towers.red) &&
    isPoint(buildings.centerPlaza) &&
    Array.isArray(buildings.landmarks)
  );
}

export function loadCustomInGameMaps(): MapData[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_MAPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const maps: MapData[] = [];
    for (const item of parsed) {
      if (isValidStoredMap(item) && !BUILT_IN_IDS.has(item.id)) {
        maps.push(cloneMapData(item));
      }
    }
    return maps;
  } catch {
    return [];
  }
}

function persistCustomInGameMaps(maps: MapData[]): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(CUSTOM_MAPS_STORAGE_KEY, JSON.stringify(maps));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Could not save map to browser storage: ${err.message}`
          : 'Could not save map to browser storage.',
    };
  }
}

export function getInGameMaps(): InGameMapEntry[] {
  return [
    ...BUILT_IN_MAPS.map((mapData) => ({ mapData: cloneMapData(mapData), builtIn: true })),
    ...loadCustomInGameMaps().map((mapData) => ({ mapData, builtIn: false })),
  ];
}

export function getInGameMapById(mapId: string): MapData {
  const builtIn = BUILT_IN_MAPS.find((m) => m.id === mapId);
  if (builtIn) return cloneMapData(builtIn);
  const custom = loadCustomInGameMaps().find((m) => m.id === mapId);
  if (custom) return custom;
  return cloneMapData(DEFAULT_MAP_DATA);
}

function slugifyMapName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'custom-map';
}

export function saveCustomInGameMap(
  mapData: MapData,
  desiredName: string,
  sourceMapId?: string
): { ok: boolean; savedMap?: MapData; maps?: InGameMapEntry[]; error?: string } {
  const trimmedName = desiredName.trim();
  if (!trimmedName) {
    return { ok: false, error: 'Please enter a map name.' };
  }

  const existingCustom = loadCustomInGameMaps();
  const normalizedTargetName = trimmedName.toLowerCase();
  const matchingIndex = existingCustom.findIndex(
    (m) =>
      (sourceMapId && !BUILT_IN_IDS.has(sourceMapId) && m.id === sourceMapId && m.name.trim().toLowerCase() === normalizedTargetName) ||
      m.name.trim().toLowerCase() === normalizedTargetName
  );

  let nextId: string;
  if (matchingIndex >= 0) {
    nextId = existingCustom[matchingIndex].id;
  } else {
    const baseSlug = slugifyMapName(trimmedName);
    const candidateBase = BUILT_IN_IDS.has(baseSlug) ? `custom-${baseSlug}` : baseSlug;
    const usedIds = new Set([...BUILT_IN_IDS, ...existingCustom.map((m) => m.id)]);
    nextId = candidateBase;
    let counter = 2;
    while (usedIds.has(nextId)) {
      nextId = `${candidateBase}-${counter++}`;
    }
  }

  const savedMap = cloneMapData(mapData);
  savedMap.id = nextId;
  savedMap.name = trimmedName;
  if (!savedMap.description || savedMap.description.trim().length === 0) {
    savedMap.description = 'Custom arena created in Map Editor.';
  }

  const nextCustom = [...existingCustom];
  if (matchingIndex >= 0) {
    nextCustom[matchingIndex] = savedMap;
  } else {
    nextCustom.unshift(savedMap);
  }

  const writeRes = persistCustomInGameMaps(nextCustom);
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }

  return {
    ok: true,
    savedMap: cloneMapData(savedMap),
    maps: getInGameMaps(),
  };
}

export function deleteCustomInGameMap(mapId: string): InGameMapEntry[] {
  if (BUILT_IN_IDS.has(mapId)) return getInGameMaps();
  const next = loadCustomInGameMaps().filter((m) => m.id !== mapId);
  persistCustomInGameMaps(next);
  return getInGameMaps();
}
