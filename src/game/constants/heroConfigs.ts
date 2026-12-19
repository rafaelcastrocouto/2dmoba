import rawMapData from '../../../maps/mobaMap.json';
import type { HeroConfig, HeroId } from '../types';
import type { MapData } from './types';

function cloneHeroConfig(cfg: HeroConfig): HeroConfig {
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

const RAW_MAP_HERO_CONFIGS = (
  rawMapData as unknown as { heroConfigs?: Partial<Record<HeroId, HeroConfig>> }
).heroConfigs;

const HERO_IDS: HeroId[] = ['heracles', 'artemis', 'hades', 'dionysus'];

export const DEFAULT_HERO_CONFIGS: Record<HeroId, HeroConfig> = {
  heracles: cloneHeroConfig(RAW_MAP_HERO_CONFIGS?.heracles as HeroConfig),
  artemis: cloneHeroConfig(RAW_MAP_HERO_CONFIGS?.artemis as HeroConfig),
  hades: cloneHeroConfig(RAW_MAP_HERO_CONFIGS?.hades as HeroConfig),
  dionysus: cloneHeroConfig(RAW_MAP_HERO_CONFIGS?.dionysus as HeroConfig),
};

export function resolveHeroConfigsFromMapData(
  mapData?: Pick<MapData, 'heroConfigs'> | null
): Record<HeroId, HeroConfig> {
  const fromMap = mapData?.heroConfigs;
  const resolved = {} as Record<HeroId, HeroConfig>;
  for (const heroId of HERO_IDS) {
    const base = DEFAULT_HERO_CONFIGS[heroId];
    const override = fromMap?.[heroId];
    if (!override) {
      resolved[heroId] = cloneHeroConfig(base);
      continue;
    }
    resolved[heroId] = {
      ...base,
      ...override,
      abilities: {
        Q: { ...base.abilities.Q, ...(override.abilities?.Q ?? {}) },
        W: { ...base.abilities.W, ...(override.abilities?.W ?? {}) },
        E: { ...base.abilities.E, ...(override.abilities?.E ?? {}) },
        R: { ...base.abilities.R, ...(override.abilities?.R ?? {}) },
      },
    };
  }
  return resolved;
}

export const HERO_CONFIGS: Record<HeroId, HeroConfig> = resolveHeroConfigsFromMapData(
  rawMapData as Pick<MapData, 'heroConfigs'>
);

export function syncHeroConfigsFromMapData(
  mapData?: Pick<MapData, 'heroConfigs'> | null
): void {
  const resolved = resolveHeroConfigsFromMapData(mapData);
  for (const heroId of HERO_IDS) {
    HERO_CONFIGS[heroId] = resolved[heroId];
  }
}
