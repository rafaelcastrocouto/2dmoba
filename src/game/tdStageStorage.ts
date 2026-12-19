import type { Difficulty } from './types';

export interface StageProgressEntry {
  bestStars: number;
  cleared: boolean;
  bestDifficulty?: Difficulty;
}

export type StageProgressMap = Record<string, StageProgressEntry>;

const STORAGE_PREFIX = '2dmoba_stage_progress_v1:';

export function loadStageProgress(mapId: string): StageProgressMap {
  if (typeof localStorage === 'undefined' || !mapId) return {};
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + mapId);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as StageProgressMap;
  } catch {
    return {};
  }
}

export function saveStageVictory(
  mapId: string,
  stageId: number | string,
  stars: number,
  difficulty: Difficulty
): StageProgressMap {
  const current = loadStageProgress(mapId);
  const key = String(stageId);
  const clampedStars = Math.max(1, Math.min(3, Math.round(stars)));
  const prev = current[key];
  const diffRank: Record<Difficulty, number> = { acolyte: 1, champion: 2, titan: 3 };
  const bestDifficulty =
    !prev?.bestDifficulty || diffRank[difficulty] >= diffRank[prev.bestDifficulty]
      ? difficulty
      : prev.bestDifficulty;
  current[key] = {
    bestStars: Math.max(prev?.bestStars ?? 0, clampedStars),
    cleared: true,
    bestDifficulty,
  };
  if (typeof localStorage !== 'undefined' && mapId) {
    try {
      localStorage.setItem(STORAGE_PREFIX + mapId, JSON.stringify(current));
    } catch {
      // Ignore storage quota errors
    }
  }
  return current;
}

export function clearStageProgress(mapId: string): StageProgressMap {
  if (typeof localStorage !== 'undefined' && mapId) {
    try {
      localStorage.removeItem(STORAGE_PREFIX + mapId);
    } catch {
      // Ignore storage errors
    }
  }
  return {};
}
