import { HERO_CONFIGS, MAP_DATA } from './constants';
import type { MobaEngine } from './engine';
import {
  SaveBundleV1,
  SavedMatchMeta,
  SavedMatchRecord,
  SerializedMatchState,
} from './types';

// Versioned localStorage collection storing full match snapshots + lightweight list metadata.
export const SAVE_STORAGE_KEY = '2dmoba_saves_v1';
export const SAVE_SCHEMA_VERSION = 1 as const;

export interface ImportConflict {
  existing: SavedMatchRecord;
  incoming: SavedMatchRecord;
}

export interface ImportAnalysisResult {
  addedCount: number;
  replacedCount: number;
  skippedEqualCount: number;
  conflicts: ImportConflict[];
  mergedSaves: SavedMatchRecord[];
}

export type ImportConflictResolution =
  | 'keep_local'
  | 'overwrite_with_older'
  | 'save_as_copy';

function makeSaveId(): string {
  return `save_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function parseDateMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function sortSavesDesc(saves: SavedMatchRecord[]): SavedMatchRecord[] {
  return [...saves].sort((a, b) => parseDateMs(b.updatedAt) - parseDateMs(a.updatedAt));
}

function isValidHeroId(id: unknown): boolean {
  return id === 'heracles' || id === 'artemis' || id === 'hades' || id === 'dionysus';
}

function isValidDifficulty(diff: unknown): boolean {
  return diff === 'acolyte' || diff === 'champion' || diff === 'titan';
}

function isRecordObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isValidMapDataSnapshot(value: unknown): boolean {
  if (!isRecordObject(value)) return false;
  const isPoint = (point: unknown) =>
    isRecordObject(point) && Number.isFinite(point.x) && Number.isFinite(point.y);
  const buildings = value.buildings;
  const lane = value.lane;
  const pathfinding = value.pathfinding;

  const hasProps =
    (Array.isArray(value.props) &&
      value.props.every((row) => typeof row === 'string') &&
      Array.isArray(value.propsLegend)) ||
    Array.isArray(value.obstacles);
  const hasDebris =
    (Array.isArray(value.debris) &&
      value.debris.every((row) => typeof row === 'string') &&
      Array.isArray(value.debrisLegend)) ||
    Array.isArray(value.floorDebris);

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    Array.isArray(value.terrain) &&
    value.terrain.every((row) => typeof row === 'string') &&
    (value.fog === undefined ||
      (Array.isArray(value.fog) && value.fog.every((row) => typeof row === 'string'))) &&
    Array.isArray(value.terrainLegend) &&
    hasProps &&
    hasDebris &&
    Array.isArray(value.camps) &&
    isRecordObject(lane) &&
    isPoint(lane.start) &&
    isPoint(lane.end) &&
    Number.isFinite(lane.halfWidth) &&
    isRecordObject(pathfinding) &&
    Number.isFinite(pathfinding.cellSize) &&
    Number.isFinite(pathfinding.heroClearance) &&
    isRecordObject(buildings) &&
    isRecordObject(buildings.fountains) &&
    isPoint(buildings.fountains.blue) &&
    isPoint(buildings.fountains.red) &&
    isRecordObject(buildings.forges) &&
    isPoint(buildings.forges.blue) &&
    isPoint(buildings.forges.red) &&
    isRecordObject(buildings.towers) &&
    isPoint(buildings.towers.blue) &&
    isPoint(buildings.towers.red) &&
    Array.isArray(buildings.landmarks)
  );
}

function validateSavedMatchRecord(raw: unknown): SavedMatchRecord | null {
  if (!isRecordObject(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) return null;
  if (raw.schemaVersion !== SAVE_SCHEMA_VERSION) return null;

  const state = raw.state;
  const meta = raw.meta;
  if (!isRecordObject(state) || !isRecordObject(meta)) return null;
  if (state.mapData !== undefined && !isValidMapDataSnapshot(state.mapData)) return null;
  if (
    state.fog !== undefined &&
    (!Array.isArray(state.fog) || !state.fog.every((row) => typeof row === 'string'))
  ) {
    return null;
  }
  if (!Array.isArray(state.heroes)) return null;
  if (!Array.isArray(state.towers)) return null;
  if (state.heroes.length > 0 && (!isValidHeroId(meta.playerHeroId) || !isValidHeroId(meta.enemyHeroId))) return null;
  if (!isValidDifficulty(meta.difficulty)) return null;

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === 'string' && parseDateMs(raw.createdAt) > 0
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === 'string' && parseDateMs(raw.updatedAt) > 0
      ? raw.updatedAt
      : createdAt;

  const clonedState = JSON.parse(JSON.stringify(state)) as SerializedMatchState;
  const clonedMeta = JSON.parse(JSON.stringify(meta)) as SavedMatchMeta;

  return {
    id: raw.id,
    name:
      typeof raw.name === 'string' && raw.name.trim().length > 0
        ? raw.name
        : `${HERO_CONFIGS[clonedMeta.playerHeroId]?.name ?? clonedState.mapData?.name ?? 'Match'} · ${formatClock(clonedMeta.matchTime || 0)}`,
    createdAt,
    updatedAt,
    schemaVersion: 1,
    meta: clonedMeta,
    state: clonedState,
  };
}

export function loadSavedMatches(): SavedMatchRecord[] {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const rawList = Array.isArray(parsed)
      ? parsed
      : isRecordObject(parsed) && Array.isArray(parsed.saves)
        ? parsed.saves
        : [];
    const valid: SavedMatchRecord[] = [];
    for (const item of rawList) {
      const rec = validateSavedMatchRecord(item);
      if (rec) valid.push(rec);
    }
    return sortSavesDesc(valid);
  } catch {
    return [];
  }
}

export function persistSavedMatches(saves: SavedMatchRecord[]): { ok: boolean; error?: string } {
  try {
    const sorted = sortSavesDesc(saves);
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(sorted));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Could not write saves to browser storage: ${err.message}`
          : 'Could not write saves to browser storage.',
    };
  }
}

export function createSavedMatchRecord(
  engine: MobaEngine,
  customName?: string
): { ok: boolean; record?: SavedMatchRecord; saves?: SavedMatchRecord[]; error?: string } {
  const player = engine.getPlayer();
  const enemy = engine.heroes.find((h) => !h.isPlayer) ?? player;
  const blueTower = engine.towers.find((t) => t.team === 'blue');
  const redTower = engine.towers.find((t) => t.team === 'red');
  const state = engine.exportMatchState();
  const nowIso = new Date().toISOString();
  const playerHeroId = player?.heroId ?? engine.playerHeroId;
  const enemyHeroId = enemy?.heroId ?? playerHeroId;
  const heroCfg = HERO_CONFIGS[playerHeroId];
  const baseLabel = player ? heroCfg?.name ?? 'Hero' : MAP_DATA.name || 'Match';
  const label =
    customName && customName.trim().length > 0
      ? customName.trim()
      : `${baseLabel} · ${formatClock(state.matchTime)}`;

  const record: SavedMatchRecord = {
    id: makeSaveId(),
    name: label,
    createdAt: nowIso,
    updatedAt: nowIso,
    schemaVersion: SAVE_SCHEMA_VERSION,
    meta: {
      mapId: state.mapId || MAP_DATA.id,
      difficulty: state.difficulty,
      playerHeroId,
      enemyHeroId,
      matchTime: state.matchTime,
      playerLevel: player?.level ?? 1,
      kills: player?.kills ?? 0,
      deaths: player?.deaths ?? 0,
      cs: player?.cs ?? 0,
      gold: player ? Math.floor(player.gold) : 0,
      blueTowerHp: blueTower ? Math.max(0, Math.round(blueTower.hp)) : 0,
      redTowerHp: redTower ? Math.max(0, Math.round(redTower.hp)) : 0,
    },
    state,
  };

  const existing = loadSavedMatches();
  const next = sortSavesDesc([record, ...existing]);
  const writeRes = persistSavedMatches(next);
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }
  return { ok: true, record, saves: next };
}

export function deleteSavedMatch(id: string): SavedMatchRecord[] {
  const next = loadSavedMatches().filter((s) => s.id !== id);
  persistSavedMatches(next);
  return next;
}

export function buildExportBundle(saves: SavedMatchRecord[] = loadSavedMatches()): SaveBundleV1 {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    saves: sortSavesDesc(saves),
  };
}

export function exportSavesToFile(): { count: number; filename: string } {
  const saves = loadSavedMatches();
  const bundle = buildExportBundle(saves);
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `2dmoba-saves-${datePart}.json`;
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { count: saves.length, filename };
}

export function analyzeAndApplyImport(rawJsonText: string): {
  ok: boolean;
  error?: string;
  result?: ImportAnalysisResult;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return { ok: false, error: 'Selected file is not valid JSON.' };
  }

  let candidateList: unknown[] = [];
  if (Array.isArray(parsed)) {
    candidateList = parsed;
  } else if (isRecordObject(parsed) && Array.isArray(parsed.saves)) {
    if (
      parsed.schemaVersion !== undefined &&
      parsed.schemaVersion !== SAVE_SCHEMA_VERSION
    ) {
      return {
        ok: false,
        error: `Unsupported save bundle version (${String(parsed.schemaVersion)}).`,
      };
    }
    candidateList = parsed.saves;
  } else if (isRecordObject(parsed) && parsed.state && parsed.meta) {
    candidateList = [parsed];
  } else {
    return {
      ok: false,
      error: 'File does not match 2DMOBA save format.',
    };
  }

  const incomingRecords: SavedMatchRecord[] = [];
  for (const item of candidateList) {
    const valid = validateSavedMatchRecord(item);
    if (valid) incomingRecords.push(valid);
  }

  if (incomingRecords.length === 0) {
    return {
      ok: false,
      error: 'No valid saved matches were found in this file.',
    };
  }

  const existing = loadSavedMatches();
  const mapById = new Map<string, SavedMatchRecord>();
  for (const rec of existing) {
    mapById.set(rec.id, rec);
  }

  let addedCount = 0;
  let replacedCount = 0;
  let skippedEqualCount = 0;
  const conflicts: ImportConflict[] = [];

  // Merge policy per save ID:
  // - New ID -> add
  // - Matching ID with newer timestamp -> auto-replace local copy
  // - Matching ID with older timestamp -> queue conflict for explicit user choice in LoadMenu
  for (const incoming of incomingRecords) {
    const current = mapById.get(incoming.id);
    if (!current) {
      mapById.set(incoming.id, incoming);
      addedCount++;
      continue;
    }

    const incomingMs = parseDateMs(incoming.updatedAt);
    const currentMs = parseDateMs(current.updatedAt);

    if (incomingMs > currentMs) {
      mapById.set(incoming.id, incoming);
      replacedCount++;
    } else if (incomingMs < currentMs) {
      conflicts.push({ existing: current, incoming });
    } else {
      skippedEqualCount++;
    }
  }

  const mergedSaves = sortSavesDesc(Array.from(mapById.values()));
  const writeRes = persistSavedMatches(mergedSaves);
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }

  return {
    ok: true,
    result: {
      addedCount,
      replacedCount,
      skippedEqualCount,
      conflicts,
      mergedSaves,
    },
  };
}

export function resolveImportConflict(
  conflict: ImportConflict,
  resolution: ImportConflictResolution
): { ok: boolean; saves: SavedMatchRecord[]; error?: string } {
  const current = loadSavedMatches();
  let next = [...current];

  if (resolution === 'keep_local') {
    return { ok: true, saves: sortSavesDesc(next) };
  }

  if (resolution === 'overwrite_with_older') {
    const idx = next.findIndex((s) => s.id === conflict.existing.id);
    if (idx !== -1) {
      next[idx] = conflict.incoming;
    } else {
      next.unshift(conflict.incoming);
    }
  } else if (resolution === 'save_as_copy') {
    const copyRecord: SavedMatchRecord = {
      ...JSON.parse(JSON.stringify(conflict.incoming)),
      id: makeSaveId(),
      name: `${conflict.incoming.name} (Imported)`,
    };
    next.unshift(copyRecord);
  }

  const sorted = sortSavesDesc(next);
  const writeRes = persistSavedMatches(sorted);
  if (!writeRes.ok) {
    return { ok: false, saves: sortSavesDesc(current), error: writeRes.error };
  }
  return { ok: true, saves: sorted };
}
