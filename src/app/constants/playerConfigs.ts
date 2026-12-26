import type { HeroConfig, HeroId } from '../types';
import type { MapData } from './types';

function clonePlayerConfig(cfg: HeroConfig): HeroConfig {
  return {
    ...cfg,
    abilities: {
      Q: { ...cfg.abilities.Q },
      W: { ...cfg.abilities.W },
      E: { ...cfg.abilities.E },
      R: { ...cfg.abilities.R },
    },
  };
}

/**
 * Empty generic defaults — all game-specific player/hero stats live exclusively
 * inside each game's JSON file (e.g. `games/moba/moba.json` -> `playerConfigs`).
 */
export const DEFAULT_PLAYER_CONFIGS: Partial<Record<HeroId, HeroConfig>> = {};

export function resolvePlayerConfigsFromGameData(
  gameData?: Pick<MapData, 'playerConfigs' | 'heroConfigs'> | null
): Record<HeroId, HeroConfig> {
  const fromGame = gameData?.playerConfigs ?? gameData?.heroConfigs;
  const resolved = {} as Record<HeroId, HeroConfig>;
  if (!fromGame) return resolved;
  for (const [key, cfg] of Object.entries(fromGame)) {
    if (!cfg) continue;
    resolved[key as HeroId] = clonePlayerConfig(cfg);
  }
  return resolved;
}

export const PLAYER_CONFIGS: Record<HeroId, HeroConfig> = {} as Record<HeroId, HeroConfig>;

export function syncPlayerConfigsFromGameData(
  gameData?: Pick<MapData, 'playerConfigs' | 'heroConfigs'> | null
): void {
  const resolved = resolvePlayerConfigsFromGameData(gameData);
  for (const key of Object.keys(PLAYER_CONFIGS)) {
    delete PLAYER_CONFIGS[key as HeroId];
  }
  for (const [key, cfg] of Object.entries(resolved)) {
    PLAYER_CONFIGS[key as HeroId] = cfg;
  }
}

// Backward-compatible aliases for legacy imports & existing game scripts
export const DEFAULT_HERO_CONFIGS = DEFAULT_PLAYER_CONFIGS;
export const HERO_CONFIGS = PLAYER_CONFIGS;
export const resolveHeroConfigsFromGameData = resolvePlayerConfigsFromGameData;
export const syncHeroConfigsFromGameData = syncPlayerConfigsFromGameData;
