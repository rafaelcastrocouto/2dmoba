import {
  BUILT_IN_MAPS,
  cloneMapData,
  CustomTileLayerDef,
  DEFAULT_MAP_DATA,
  getMapDebris,
  getMapObstacles,
  HERO_CONFIGS,
  MapBuildings,
  MapData,
  MapTerrainTileLayerSettings,
  resolveHeroConfigsFromMapData,
  syncClosedRegionFlags,
} from './constants';
import {
  extractSpriteSheetEntries,
  normalizeSpriteCategory,
  type SpriteCollectionManifest,
  type SpriteSheetEntry,
} from './atlas';
import { isValidMapActionRuleArray } from './mapActions';
import {
  isValidMapScriptsZipDataUrl,
  packScriptsZipDataUrlSync,
  resolveMapScripts,
} from './mapScriptsZip';
import type { HeroId } from './types';
import { isValidFrameAnimationLibrary } from './frameAnimations';
import { isValidUiFlowGraph } from './uiFlow';

export const CUSTOM_MAPS_STORAGE_KEY = '2dmoba_custom_maps_v1';

export interface InGameMapEntry {
  mapData: MapData;
  builtIn: boolean;
}

export interface ImportedMapCandidate {
  id: string;
  mapData: MapData;
  sourceKind: 'map' | 'save';
  sourceLabel: string;
  subtitle: string;
}

const BUILT_IN_IDS = new Set(BUILT_IN_MAPS.map((m) => m.id));

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isPoint(val: unknown): boolean {
  return isRecord(val) && Number.isFinite(val.x) && Number.isFinite(val.y);
}

function validPattern(pattern: unknown): boolean {
  return pattern === 'random' || pattern === 'chess' || pattern === 'autotile';
}

function validTileSettings(settings: unknown): boolean {
  if (settings === undefined) return true;
  if (!isRecord(settings)) return false;
  return (
    Array.isArray((settings as unknown as MapTerrainTileLayerSettings).sprites) &&
    typeof (settings as unknown as MapTerrainTileLayerSettings).procedural === 'boolean' &&
    validPattern((settings as unknown as MapTerrainTileLayerSettings).pattern) &&
    ((settings as unknown as MapTerrainTileLayerSettings).autotileSetId === undefined ||
      typeof (settings as unknown as MapTerrainTileLayerSettings).autotileSetId === 'string') &&
    ((settings as unknown as MapTerrainTileLayerSettings).blocksPathfinding === undefined ||
      typeof (settings as unknown as MapTerrainTileLayerSettings).blocksPathfinding === 'boolean') &&
    ((settings as unknown as MapTerrainTileLayerSettings).label === undefined ||
      typeof (settings as unknown as MapTerrainTileLayerSettings).label === 'string')
  );
}

export function isValidMapJson(raw: unknown): raw is MapData {
  if (!isRecord(raw)) return false;
  const candidate = raw as Partial<MapData> & { structures?: MapData['structures'] };
  const buildings = candidate.buildings ?? candidate.structures;
  const lane = candidate.lane;
  const pathfinding = candidate.pathfinding;
  const layerSettings = candidate.editorLayers;

  const validCustomTileLayers =
    layerSettings?.tiles?.customLayers === undefined ||
    (Array.isArray(layerSettings.tiles.customLayers) &&
      layerSettings.tiles.customLayers.every(
        (layer: CustomTileLayerDef) =>
          Boolean(layer) &&
          typeof layer.id === 'string' &&
          typeof layer.name === 'string' &&
          (layer.visible === undefined || typeof layer.visible === 'boolean') &&
          typeof layer.procedural === 'boolean' &&
          Array.isArray(layer.sprites) &&
          validPattern(layer.pattern) &&
          Array.isArray(layer.tiles) &&
          layer.tiles.every((row) => typeof row === 'string') &&
          (layer.autotileSetId === undefined || typeof layer.autotileSetId === 'string') &&
          (layer.blocksPathfinding === undefined || typeof layer.blocksPathfinding === 'boolean')
      ));

  const validLayers =
    layerSettings === undefined ||
    (Array.isArray(layerSettings.tiles?.sprites) &&
      typeof layerSettings.tiles.procedural === 'boolean' &&
      validPattern(layerSettings.tiles.pattern) &&
      validTileSettings(layerSettings.tiles.grass) &&
      validTileSettings(layerSettings.tiles.lane) &&
      (layerSettings.tiles.laneDeleted === undefined ||
        typeof layerSettings.tiles.laneDeleted === 'boolean') &&
      validCustomTileLayers &&
      Array.isArray(layerSettings.path?.sprites) &&
      typeof layerSettings.path.width === 'number' &&
      layerSettings.path.width > 0 &&
      typeof layerSettings.path.procedural === 'boolean' &&
      validPattern(layerSettings.path.pattern) &&
      Array.isArray(layerSettings.objects?.unitTypes) &&
      typeof layerSettings.objects.procedural === 'boolean' &&
      Number.isFinite(layerSettings.objects.spreadCount) &&
      validPattern(layerSettings.objects.pattern));

  const validProceduralObjects =
    candidate.proceduralObjects === undefined ||
    (Array.isArray(candidate.proceduralObjects) &&
      candidate.proceduralObjects.every(
        (object) =>
          isRecord(object) &&
          typeof object.id === 'string' &&
          typeof object.itemId === 'string' &&
          Number.isFinite(object.x) &&
          Number.isFinite(object.y)
      ));

  const validCustomSprites =
    candidate.customSprites === undefined ||
    (isRecord(candidate.customSprites) &&
      Object.entries(candidate.customSprites).every(
        ([key, dataUrl]) =>
          typeof key === 'string' &&
          key.trim().length > 0 &&
          typeof dataUrl === 'string' &&
          dataUrl.startsWith('data:image/png;base64,')
      ));

  const validAtlasLayout =
    candidate.atlasLayout === undefined ||
    (isRecord(candidate.atlasLayout) &&
      (Array.isArray(candidate.atlasLayout.sprites) || isRecord(candidate.atlasLayout.sprites)) &&
      typeof candidate.atlasLayout.sheetWidth === 'number' &&
      typeof candidate.atlasLayout.sheetHeight === 'number' &&
      isRecord(candidate.atlasLayout.grid));

  const validAtlasImageDataUrl =
    candidate.atlasImageDataUrl === undefined ||
    (typeof candidate.atlasImageDataUrl === 'string' &&
      candidate.atlasImageDataUrl.startsWith('data:image/png;base64,'));

  const hasProps =
    (Array.isArray(candidate.props) &&
      candidate.props.every((row) => typeof row === 'string') &&
      Array.isArray(candidate.propsLegend)) ||
    Array.isArray(candidate.obstacles);

  const hasDebris =
    candidate.debris === undefined ||
    (Array.isArray(candidate.debris) &&
      candidate.debris.every((row) => typeof row === 'string') &&
      Array.isArray(candidate.debrisLegend)) ||
    Array.isArray(candidate.floorDebris);

  const validPaths =
    candidate.paths === undefined ||
    (Array.isArray(candidate.paths) &&
      candidate.paths.every(
        (path) =>
          Boolean(path) &&
          typeof path.id === 'string' &&
          typeof path.name === 'string' &&
          Array.isArray(path.points) &&
          path.points.every(
            (pt) => Boolean(pt) && Number.isFinite(pt.x) && Number.isFinite(pt.y)
          ) &&
          (path.closed === undefined || typeof path.closed === 'boolean') &&
          (path.visible === undefined || typeof path.visible === 'boolean') &&
          (path.scatter === undefined ||
            (isRecord(path.scatter) &&
              typeof path.scatter.procedural === 'boolean' &&
              Number.isFinite(path.scatter.spreadCount) &&
              Array.isArray(path.scatter.unitTypes) &&
              validPattern(path.scatter.pattern)))
      ));

  const validActions =
    candidate.actions === undefined || isValidMapActionRuleArray(candidate.actions);

  const validScripts =
    candidate.scripts === undefined ||
    (isRecord(candidate.scripts) &&
      Object.entries(candidate.scripts).every(
        ([name, code]) => typeof name === 'string' && name.trim().length > 0 && typeof code === 'string'
      ));

  const validScriptsZip =
    candidate.scriptsZip === undefined || isValidMapScriptsZipDataUrl(candidate.scriptsZip);

  const validUiFlow =
    candidate.uiFlow === undefined || isValidUiFlowGraph(candidate.uiFlow);

  const validPlayerConfigs =
    candidate.playerConfigs === undefined || isRecord(candidate.playerConfigs);

  const validHeroConfigs =
    candidate.heroConfigs === undefined || isRecord(candidate.heroConfigs);

  const validShopItems =
    candidate.shopItems === undefined ||
    (Array.isArray(candidate.shopItems) &&
      candidate.shopItems.every(
        (item) =>
          isRecord(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.cost === 'number'
      ));

  const validUnitsTemplate =
    candidate.unitsTemplate === undefined || isRecord(candidate.unitsTemplate);

  const validCreepTemplates =
    candidate.creepTemplates === undefined || isRecord(candidate.creepTemplates);

  const validMinionTemplates =
    candidate.minionTemplates === undefined || isRecord(candidate.minionTemplates);

  const validColorPalette =
    candidate.colorPalette === undefined ||
    (Array.isArray(candidate.colorPalette) &&
      candidate.colorPalette.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)));

  const validFog =
    candidate.fog === undefined ||
    (Array.isArray(candidate.fog) &&
      candidate.fog.every((row) => typeof row === 'string' && /^[FHN]+$/.test(row)));

  const validSoundtrack =
    candidate.soundtrack === undefined ||
    (isRecord(candidate.soundtrack) &&
      Array.isArray(candidate.soundtrack.songs) &&
      candidate.soundtrack.songs.every(
        (song) =>
          isRecord(song) &&
          typeof song.id === 'string' &&
          typeof song.name === 'string' &&
          typeof song.bpm === 'number' &&
          Array.isArray(song.instruments) &&
          Array.isArray(song.notes)
      ));

  const validFrameAnimations =
    candidate.frameAnimations === undefined || isValidFrameAnimationLibrary(candidate.frameAnimations);

  return (
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    (candidate.thumbSprite === undefined || typeof candidate.thumbSprite === 'string') &&
    Array.isArray(candidate.terrain) &&
    candidate.terrain.length > 0 &&
    candidate.terrain.every((row) => typeof row === 'string') &&
    validFog &&
    Array.isArray(candidate.terrainLegend) &&
    hasProps &&
    hasDebris &&
    Array.isArray(candidate.camps) &&
    validLayers &&
    validProceduralObjects &&
    validCustomSprites &&
    validAtlasLayout &&
    validAtlasImageDataUrl &&
    validColorPalette &&
    validPaths &&
    (candidate.closedRegions === undefined || typeof candidate.closedRegions === 'boolean') &&
    (candidate.closedRegionsCheck === undefined ||
      typeof candidate.closedRegionsCheck === 'boolean') &&
    validActions &&
    validSoundtrack &&
    validFrameAnimations &&
    validScripts &&
    validScriptsZip &&
    validUiFlow &&
    validPlayerConfigs &&
    validHeroConfigs &&
    validShopItems &&
    validUnitsTemplate &&
    validCreepTemplates &&
    validMinionTemplates &&
    (candidate.settings === undefined || isRecord(candidate.settings)) &&
    isRecord(lane) &&
    isPoint(lane.start) &&
    isPoint(lane.end) &&
    Number.isFinite(lane.halfWidth) &&
    isRecord(pathfinding) &&
    Number.isFinite(pathfinding.cellSize) &&
    Number.isFinite(pathfinding.heroClearance) &&
    (pathfinding.enforceLaneBoundary === undefined ||
      typeof pathfinding.enforceLaneBoundary === 'boolean') &&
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
    (buildings.landmarks === undefined || Array.isArray(buildings.landmarks))
  );
}

function isValidStoredMap(raw: unknown): raw is MapData {
  return isRecord(raw) && typeof raw.id === 'string' && raw.id.trim().length > 0 && isValidMapJson(raw);
}

export function normalizeMapDataFromJson(raw: unknown): MapData {
  if (!isValidMapJson(raw)) {
    throw new Error('File does not contain valid map data.');
  }
  const source = raw as Partial<MapData> & { structures?: MapData['structures'] };
  const buildings = source.buildings ?? source.structures;
  if (!buildings) throw new Error('Map is missing buildings data.');
  const { structures: _legacyStructures, ...rest } = source;
  const legacyBuildingKinds = new Set([
    'goldMine',
    'forgeBuilding',
    'buildingWatchtower',
  ]);
  const expandedObstacles = getMapObstacles(source as MapData);
  const expandedDebris = getMapDebris(source as MapData);
  const hasLandmarks = Array.isArray((buildings as Partial<MapBuildings>).landmarks);
  const legacyLandmarks = hasLandmarks
    ? (buildings as Partial<MapBuildings>).landmarks ?? []
    : expandedObstacles.filter((obstacle) => legacyBuildingKinds.has(obstacle.kind));
  const obstacles = hasLandmarks
    ? expandedObstacles
    : expandedObstacles.filter((obstacle) => !legacyBuildingKinds.has(obstacle.kind));
  const cleanedBuildings = { ...buildings } as Record<string, unknown>;
  delete cleanedBuildings.centerPlaza;
  const resolvedName = (source.name ?? 'Custom Game').trim() || 'Custom Game';
  const resolvedId =
    typeof source.id === 'string' && source.id.trim().length > 0
      ? source.id.trim()
      : slugifyMapName(resolvedName);

  const normalizedAtlasLayout: SpriteCollectionManifest | undefined = rest.atlasLayout
    ? {
        ...rest.atlasLayout,
        sprites: extractSpriteSheetEntries(
          rest.atlasLayout.sprites as SpriteSheetEntry[] | Record<string, SpriteSheetEntry> | undefined
        ).map((sprite) => ({
          ...sprite,
          category: normalizeSpriteCategory(sprite.category, sprite.key, sprite.autotileSlot),
        })),
      }
    : undefined;

  const resolvedScripts = resolveMapScripts(rest);
  const normalizedScriptsZip =
    rest.scriptsZip && isValidMapScriptsZipDataUrl(rest.scriptsZip)
      ? rest.scriptsZip
      : resolvedScripts
        ? packScriptsZipDataUrlSync(resolvedScripts)
        : undefined;

  const normalized = cloneMapData({
    ...rest,
    id: resolvedId,
    name: resolvedName,
    description:
      typeof source.description === 'string' && source.description.trim().length > 0
        ? source.description
        : 'Custom arena.',
    ...(normalizedAtlasLayout ? { atlasLayout: normalizedAtlasLayout } : {}),
    ...(typeof rest.atlasImageDataUrl === 'string' &&
    rest.atlasImageDataUrl.startsWith('data:image/png;base64,')
      ? { atlasImageDataUrl: rest.atlasImageDataUrl }
      : {}),
    scripts: undefined,
    scriptsZip: normalizedScriptsZip,
    ...(rest.playerConfigs !== undefined || rest.heroConfigs !== undefined
      ? { playerConfigs: resolveHeroConfigsFromMapData(rest), heroConfigs: undefined }
      : {}),
    obstacles,
    floorDebris: expandedDebris,
    buildings: {
      ...(cleanedBuildings as Omit<MapBuildings, 'landmarks'>),
      landmarks: legacyLandmarks.map((building) => ({ ...building })),
    },
  } as MapData);
  syncClosedRegionFlags(normalized);
  return normalized;
}

function formatSaveClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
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
        const cloned = cloneMapData(item);
        if (!cloned.scriptsZip && cloned.scripts) {
          const packed = packScriptsZipDataUrlSync(cloned.scripts);
          if (packed) cloned.scriptsZip = packed;
          delete cloned.scripts;
        }
        syncClosedRegionFlags(cloned);
        maps.push(cloned);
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

export function findInGameMapById(mapId: string): MapData | null {
  const builtIn = BUILT_IN_MAPS.find((m) => m.id === mapId);
  if (builtIn) return cloneMapData(builtIn);
  const custom = loadCustomInGameMaps().find((m) => m.id === mapId);
  return custom ? custom : null;
}

export function getInGameMapById(mapId: string): MapData {
  return findInGameMapById(mapId) ?? cloneMapData(DEFAULT_MAP_DATA);
}

function extractSaveCandidate(saveRaw: unknown, index: number): ImportedMapCandidate | null {
  if (!isRecord(saveRaw) || !isRecord(saveRaw.state)) return null;
  const state = saveRaw.state;
  const meta = isRecord(saveRaw.meta) ? saveRaw.meta : null;

  let resolvedMap: MapData | null = null;
  if (state.mapData !== undefined && isValidMapJson(state.mapData)) {
    resolvedMap = normalizeMapDataFromJson(state.mapData);
  } else if (typeof state.mapId === 'string' && state.mapId.trim().length > 0) {
    resolvedMap = findInGameMapById(state.mapId.trim());
  }
  if (!resolvedMap) return null;

  const saveName =
    typeof saveRaw.name === 'string' && saveRaw.name.trim().length > 0
      ? saveRaw.name.trim()
      : resolvedMap.name;
  const heroId = meta && typeof meta.playerHeroId === 'string' ? (meta.playerHeroId as HeroId) : null;
  const heroName = heroId && HERO_CONFIGS[heroId] ? HERO_CONFIGS[heroId].name : null;
  const matchTime =
    meta && typeof meta.matchTime === 'number' && Number.isFinite(meta.matchTime)
      ? formatSaveClock(meta.matchTime)
      : null;
  const subtitleParts = [resolvedMap.name];
  if (heroName) subtitleParts.push(heroName);
  if (matchTime) subtitleParts.push(matchTime);

  return {
    id: `save-${index}-${typeof saveRaw.id === 'string' ? saveRaw.id : resolvedMap.id}`,
    mapData: resolvedMap,
    sourceKind: 'save',
    sourceLabel: saveName,
    subtitle: subtitleParts.join(' · '),
  };
}

export function extractMapCandidatesFromJsonText(rawJsonText: string): {
  ok: boolean;
  candidates?: ImportedMapCandidate[];
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return { ok: false, error: 'Selected file is not valid JSON.' };
  }

  const candidates: ImportedMapCandidate[] = [];

  if (Array.isArray(parsed)) {
    parsed.forEach((item, index) => {
      const fromSave = extractSaveCandidate(item, index);
      if (fromSave) {
        candidates.push(fromSave);
      } else if (isValidMapJson(item)) {
        const normalized = normalizeMapDataFromJson(item);
        candidates.push({
          id: `map-${index}-${normalized.id}`,
          mapData: normalized,
          sourceKind: 'map',
          sourceLabel: normalized.name,
          subtitle: normalized.description,
        });
      }
    });
  } else if (isRecord(parsed)) {
    if (Array.isArray(parsed.saves)) {
      parsed.saves.forEach((save, index) => {
        const candidate = extractSaveCandidate(save, index);
        if (candidate) candidates.push(candidate);
      });
      if (candidates.length === 0) {
        return {
          ok: false,
          error: 'No valid custom maps were found inside this saved game file.',
        };
      }
    } else if (Array.isArray(parsed.maps)) {
      parsed.maps.forEach((item, index) => {
        if (isValidMapJson(item)) {
          const normalized = normalizeMapDataFromJson(item);
          candidates.push({
            id: `map-${index}-${normalized.id}`,
            mapData: normalized,
            sourceKind: 'map',
            sourceLabel: normalized.name,
            subtitle: normalized.description,
          });
        }
      });
    } else {
      const fromSingleSave = extractSaveCandidate(parsed, 0);
      if (fromSingleSave) {
        candidates.push(fromSingleSave);
      } else if (isValidMapJson(parsed)) {
        const normalized = normalizeMapDataFromJson(parsed);
        candidates.push({
          id: `map-0-${normalized.id}`,
          mapData: normalized,
          sourceKind: 'map',
          sourceLabel: normalized.name,
          subtitle: normalized.description,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return {
      ok: false,
      error: 'Selected file does not contain a valid game JSON or saved match.',
    };
  }

  return { ok: true, candidates };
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
    return { ok: false, error: 'Please enter a game name.' };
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
    savedMap.description = 'Custom game created in Editor.';
  }
  syncClosedRegionFlags(savedMap);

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
