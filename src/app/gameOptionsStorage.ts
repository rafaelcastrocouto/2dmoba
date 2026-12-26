import type { CustomMapOptionDef } from './uiFlow';

const MAP_OPTIONS_STORAGE_PREFIX = '2dmoba_map_options_v1:';

export type MapOptionValue = string | number | boolean;
export type MapOptionValues = Record<string, MapOptionValue>;

export function coerceGameOptionValue(
  def: CustomMapOptionDef,
  raw: unknown
): MapOptionValue {
  if (def.type === 'boolean') {
    return typeof raw === 'boolean' ? raw : Boolean(def.defaultValue);
  }
  if (def.type === 'number') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    const fallback = typeof def.defaultValue === 'number' ? def.defaultValue : Number(def.defaultValue) || 0;
    let val = Number.isFinite(n) ? n : fallback;
    if (typeof def.min === 'number' && Number.isFinite(def.min)) {
      val = Math.max(def.min, val);
    }
    if (typeof def.max === 'number' && Number.isFinite(def.max)) {
      val = Math.min(def.max, val);
    }
    return val;
  }
  const choices = Array.isArray(def.choices) ? def.choices.filter((c) => typeof c === 'string' && c.length > 0) : [];
  if (typeof raw === 'string' && (choices.length === 0 || choices.includes(raw))) {
    return raw;
  }
  if (typeof def.defaultValue === 'string' && (choices.length === 0 || choices.includes(def.defaultValue))) {
    return def.defaultValue;
  }
  return choices[0] ?? String(def.defaultValue ?? '');
}

export function getDefaultGameOptionValues(
  defs: CustomMapOptionDef[] = []
): MapOptionValues {
  const values: MapOptionValues = {};
  for (const def of defs) {
    if (!def.id) continue;
    values[def.id] = coerceGameOptionValue(def, def.defaultValue);
  }
  return values;
}

export function loadGameOptionValues(
  mapId: string,
  defs: CustomMapOptionDef[] = []
): MapOptionValues {
  const defaults = getDefaultGameOptionValues(defs);
  if (defs.length === 0 || !mapId) return defaults;
  try {
    const raw = window.localStorage.getItem(`${MAP_OPTIONS_STORAGE_PREFIX}${mapId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaults;
    const result: MapOptionValues = { ...defaults };
    for (const def of defs) {
      if (!def.id) continue;
      if (Object.prototype.hasOwnProperty.call(parsed, def.id)) {
        result[def.id] = coerceGameOptionValue(def, (parsed as Record<string, unknown>)[def.id]);
      }
    }
    return result;
  } catch {
    return defaults;
  }
}

export function saveGameOptionValues(
  mapId: string,
  values: MapOptionValues
): void {
  if (!mapId) return;
  try {
    window.localStorage.setItem(
      `${MAP_OPTIONS_STORAGE_PREFIX}${mapId}`,
      JSON.stringify(values)
    );
  } catch {
    // Ignore storage quota or sandbox errors
  }
}
