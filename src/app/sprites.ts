import GAME_SPRITE_COLLECTION from '../../assets/sprite-collection.json';
import PARTICLE_SPRITE_COLLECTION from '../../assets/particle-sprites.json';
import SPRITE_COLLECTION from '../../games/empty/empty-sprite-collection.json';
import {
  extractSpriteSheetEntries,
  normalizeSpriteCategory,
  normalizeSpriteCollectionManifest,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteSheetEntry,
} from './atlas';

export type { SpriteCategory };

export interface SpriteCanvasContextLike {
  imageSmoothingEnabled: boolean;
  clearRect(x: number, y: number, w: number, h: number): void;
  drawImage(
    image: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void;
}

export interface SpriteCanvasLike {
  width: number;
  height: number;
  getContext(id: '2d'): SpriteCanvasContextLike | null;
}

export interface RegisteredSpriteMeta {
  key: string;
  category: SpriteCategory;
  w: number;
  h: number;
}

export interface PopulateSpritesOptions {
  sheetUrl?: string;
  gameSheetUrl?: string;
  particleSheetUrl?: string;
  sourceImage?: CanvasImageSource | null;
  gameSourceImage?: CanvasImageSource | null;
  particleSourceImage?: CanvasImageSource | null;
  onLoaded?: () => void;
}

export const ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
export const GAME_ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
export const PARTICLE_ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
export const MAP_ATLAS_ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
const DATA_URL_CACHE: Record<string, string> = {};
const MAP_CUSTOM_ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
const MAP_CUSTOM_DATA_URL_CACHE: Record<string, string> = {};
const MAP_ATLAS_DATA_URL_CACHE: Record<string, string> = {};
const UPDATE_LISTENERS = new Set<() => void>();
let mapCustomSpriteGeneration = 0;
let mapAtlasSheetGeneration = 0;
let defaultSpriteCollectionUrl = './games/empty/empty-sprite-collection.png';
let defaultGameSpriteCollectionUrl = './assets/sprite-collection.png';
let defaultParticleSpriteCollectionUrl = './assets/particle-sprites.png';
let spritesSheetLoaded = false;
let gameSpritesSheetLoaded = false;
let particleSpritesSheetLoaded = false;

export const NORMALIZED_MAP_SPRITE_COLLECTION: SpriteCollectionManifest =
  normalizeSpriteCollectionManifest(SPRITE_COLLECTION as Partial<SpriteCollectionManifest>);

export const NORMALIZED_GAME_SPRITE_COLLECTION: SpriteCollectionManifest =
  normalizeSpriteCollectionManifest(GAME_SPRITE_COLLECTION as Partial<SpriteCollectionManifest>);

export const NORMALIZED_PARTICLE_SPRITE_COLLECTION: SpriteCollectionManifest =
  normalizeSpriteCollectionManifest(PARTICLE_SPRITE_COLLECTION as Partial<SpriteCollectionManifest>);

export function getGameSpriteManifest(): SpriteCollectionManifest {
  return NORMALIZED_GAME_SPRITE_COLLECTION;
}

export function getGameSpriteEntries(): SpriteSheetEntry[] {
  return NORMALIZED_GAME_SPRITE_COLLECTION.sprites;
}

export function getParticleSpriteManifest(): SpriteCollectionManifest {
  return NORMALIZED_PARTICLE_SPRITE_COLLECTION;
}

export function getParticleSpriteEntries(): SpriteSheetEntry[] {
  return NORMALIZED_PARTICLE_SPRITE_COLLECTION.sprites;
}

export function getGameDefaultSpriteEntries(): SpriteSheetEntry[] {
  return NORMALIZED_MAP_SPRITE_COLLECTION.sprites;
}

export function getAllCombinedSpriteEntries(
  mapEntries: SpriteSheetEntry[] = NORMALIZED_MAP_SPRITE_COLLECTION.sprites
): Array<SpriteSheetEntry & { collection: 'map' | 'game' | 'particle' }> {
  const seen = new Set<string>();
  const out: Array<SpriteSheetEntry & { collection: 'map' | 'game' | 'particle' }> = [];
  for (const entry of mapEntries) {
    if (seen.has(entry.key)) continue;
    seen.add(entry.key);
    out.push({ ...entry, collection: 'map' });
  }
  for (const entry of NORMALIZED_PARTICLE_SPRITE_COLLECTION.sprites) {
    if (seen.has(entry.key)) continue;
    seen.add(entry.key);
    out.push({ ...entry, collection: 'particle' });
  }
  for (const entry of NORMALIZED_GAME_SPRITE_COLLECTION.sprites) {
    if (seen.has(entry.key)) continue;
    seen.add(entry.key);
    out.push({ ...entry, collection: 'game' });
  }
  return out;
}

export function setDefaultSpriteCollectionUrl(url: string): void {
  if (url) {
    defaultSpriteCollectionUrl = url;
  }
}

export function setDefaultGameSpriteCollectionUrl(url: string): void {
  if (url) {
    defaultGameSpriteCollectionUrl = url;
  }
}

export function setDefaultParticleSpriteCollectionUrl(url: string): void {
  if (url) {
    defaultParticleSpriteCollectionUrl = url;
  }
}

export function isSpriteCollectionLoaded(): boolean {
  return spritesSheetLoaded && gameSpritesSheetLoaded && particleSpritesSheetLoaded;
}

export function getSpriteCanvas(key: string): HTMLCanvasElement | undefined {
  return (
    MAP_CUSTOM_ASSET_CACHE[key] ??
    MAP_ATLAS_ASSET_CACHE[key] ??
    PARTICLE_ASSET_CACHE[key] ??
    ASSET_CACHE[key] ??
    GAME_ASSET_CACHE[key]
  );
}

export function clearSpriteDataUrlCacheKey(key?: string): void {
  if (key) {
    delete DATA_URL_CACHE[key];
    delete MAP_CUSTOM_DATA_URL_CACHE[key];
    delete MAP_ATLAS_DATA_URL_CACHE[key];
    return;
  }
  for (const existing of Object.keys(DATA_URL_CACHE)) {
    delete DATA_URL_CACHE[existing];
  }
  for (const existing of Object.keys(MAP_CUSTOM_DATA_URL_CACHE)) {
    delete MAP_CUSTOM_DATA_URL_CACHE[existing];
  }
  for (const existing of Object.keys(MAP_ATLAS_DATA_URL_CACHE)) {
    delete MAP_ATLAS_DATA_URL_CACHE[existing];
  }
}

export function setGameAtlasSheet(
  atlasImageDataUrl?: string,
  atlasLayout?: SpriteCollectionManifest
): void {
  const generation = ++mapAtlasSheetGeneration;
  for (const key of Object.keys(MAP_ATLAS_ASSET_CACHE)) {
    delete MAP_ATLAS_ASSET_CACHE[key];
  }
  for (const key of Object.keys(MAP_ATLAS_DATA_URL_CACHE)) {
    delete MAP_ATLAS_DATA_URL_CACHE[key];
  }
  if (
    !atlasImageDataUrl ||
    typeof atlasImageDataUrl !== 'string' ||
    !atlasImageDataUrl.startsWith('data:image/png;base64,') ||
    typeof Image === 'undefined' ||
    typeof document === 'undefined'
  ) {
    notifySpritesUpdated();
    return;
  }

  const layoutSprites = extractSpriteSheetEntries(
    atlasLayout?.sprites as SpriteSheetEntry[] | Record<string, SpriteSheetEntry> | undefined
  );
  const entries = (
    layoutSprites.length > 0 ? layoutSprites : NORMALIZED_MAP_SPRITE_COLLECTION.sprites
  ) as SpriteSheetEntry[];
  const image = new Image();
  image.onload = () => {
    if (generation !== mapAtlasSheetGeneration) return;
    sliceSpritesFromImage(
      entries,
      image,
      (w, h) => {
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        return cv as unknown as SpriteCanvasLike;
      },
      (key, _category, cv) => {
        MAP_ATLAS_ASSET_CACHE[key] = cv as unknown as HTMLCanvasElement;
        delete MAP_ATLAS_DATA_URL_CACHE[key];
      },
      false
    );
    syncCssUiSprites();
    notifySpritesUpdated();
  };
  image.onerror = () => {
    if (generation === mapAtlasSheetGeneration) {
      console.error('Could not load map bundled atlasImageDataUrl.');
    }
  };
  image.src = atlasImageDataUrl;
}

export function setGameCustomSprites(sprites?: Record<string, string>): void {
  const generation = ++mapCustomSpriteGeneration;
  for (const key of Object.keys(MAP_CUSTOM_ASSET_CACHE)) {
    delete MAP_CUSTOM_ASSET_CACHE[key];
  }
  for (const key of Object.keys(MAP_CUSTOM_DATA_URL_CACHE)) {
    delete MAP_CUSTOM_DATA_URL_CACHE[key];
  }
  syncCssUiSprites();
  if (!sprites || typeof Image === 'undefined' || typeof document === 'undefined') return;

  for (const [key, dataUrl] of Object.entries(sprites)) {
    if (!dataUrl.startsWith('data:image/png;base64,')) {
      console.error(`Custom sprite "${key}" is not a PNG data URL.`);
      continue;
    }

    const image = new Image();
    image.onload = () => {
      if (generation !== mapCustomSpriteGeneration) return;
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) {
        console.error(`Could not create a canvas for custom sprite "${key}".`);
        return;
      }
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0);
      MAP_CUSTOM_ASSET_CACHE[key] = canvas;
      MAP_CUSTOM_DATA_URL_CACHE[key] = dataUrl;
      syncCssUiSprites();
      notifySpritesUpdated();
    };
    image.onerror = () => {
      if (generation === mapCustomSpriteGeneration) {
        console.error(`Could not load custom sprite "${key}".`);
      }
    };
    image.src = dataUrl;
  }
}

export function subscribeSpritesUpdated(listener: () => void): () => void {
  UPDATE_LISTENERS.add(listener);
  return () => {
    UPDATE_LISTENERS.delete(listener);
  };
}

function notifySpritesUpdated(): void {
  for (const listener of UPDATE_LISTENERS) {
    listener();
  }
}

function sliceSpritesFromImage<TCanvas extends SpriteCanvasLike>(
  entries: SpriteSheetEntry[],
  image: CanvasImageSource,
  createCanvas: (w: number, h: number) => TCanvas,
  onRegister?: (key: string, category: SpriteCategory, canvas: TCanvas) => void,
  invalidateDefaultDataUrlCache = true
): void {
  for (const entry of entries) {
    const category = normalizeSpriteCategory(
      typeof entry.category === 'string' ? entry.category : undefined,
      entry.key,
      entry.autotileSlot
    );
    const cv = createCanvas(entry.w, entry.h);
    cv.width = entry.w;
    cv.height = entry.h;
    const cx = cv.getContext('2d');
    if (cx) {
      cx.imageSmoothingEnabled = false;
      cx.clearRect(0, 0, entry.w, entry.h);
      cx.drawImage(image, entry.x, entry.y, entry.w, entry.h, 0, 0, entry.w, entry.h);
    }
    if (invalidateDefaultDataUrlCache) {
      delete DATA_URL_CACHE[entry.key];
    }
    onRegister?.(entry.key, category, cv);
  }
}

/**
 * Registers sprites declared in `games/empty/empty-sprite-collection.json` (default game sprites)
 * and `assets/sprite-collection.json` (global shell UI/icons), slicing them from
 * their respective PNG sheets.
 */
export function populateAllSprites<TCanvas extends SpriteCanvasLike>(
  createCanvas: (w: number, h: number) => TCanvas,
  onRegister?: (
    key: string,
    category: SpriteCategory,
    canvas: TCanvas,
    collection: 'map' | 'game' | 'particle'
  ) => void,
  options?: PopulateSpritesOptions
): RegisteredSpriteMeta[] {
  const mapEntries = NORMALIZED_MAP_SPRITE_COLLECTION.sprites;
  const gameEntries = NORMALIZED_GAME_SPRITE_COLLECTION.sprites;
  const particleEntries = NORMALIZED_PARTICLE_SPRITE_COLLECTION.sprites;
  const metas: RegisteredSpriteMeta[] = [];

  const registerPlaceholders = (
    entries: SpriteSheetEntry[],
    hasImmediateSource: boolean,
    collection: 'map' | 'game' | 'particle'
  ) => {
    for (const entry of entries) {
      const category = normalizeSpriteCategory(
        typeof entry.category === 'string' ? entry.category : undefined,
        entry.key,
        entry.autotileSlot
      );
      metas.push({ key: entry.key, category, w: entry.w, h: entry.h });
      if (!hasImmediateSource) {
        const cv = createCanvas(entry.w, entry.h);
        cv.width = entry.w;
        cv.height = entry.h;
        const cx = cv.getContext('2d');
        if (cx) {
          cx.imageSmoothingEnabled = false;
        }
        onRegister?.(entry.key, category, cv, collection);
      }
    }
  };

  registerPlaceholders(mapEntries, Boolean(options?.sourceImage), 'map');
  registerPlaceholders(gameEntries, Boolean(options?.gameSourceImage), 'game');
  registerPlaceholders(particleEntries, Boolean(options?.particleSourceImage), 'particle');

  if (options?.sourceImage) {
    sliceSpritesFromImage(mapEntries, options.sourceImage, createCanvas, (k, cat, cv) =>
      onRegister?.(k, cat, cv, 'map')
    );
    spritesSheetLoaded = true;
  } else {
    const sheetUrl = options?.sheetUrl ?? defaultSpriteCollectionUrl;
    if (typeof Image !== 'undefined' && sheetUrl) {
      const sheetImg = new Image();
      sheetImg.onload = () => {
        sliceSpritesFromImage(mapEntries, sheetImg, createCanvas, (k, cat, cv) =>
          onRegister?.(k, cat, cv, 'map')
        );
        spritesSheetLoaded = true;
        options?.onLoaded?.();
      };
      sheetImg.onerror = () => {
        console.error(`Failed to load map sprite collection image from "${sheetUrl}".`);
      };
      sheetImg.src = sheetUrl;
    }
  }

  if (options?.gameSourceImage) {
    sliceSpritesFromImage(gameEntries, options.gameSourceImage, createCanvas, (k, cat, cv) =>
      onRegister?.(k, cat, cv, 'game')
    );
    gameSpritesSheetLoaded = true;
  } else {
    const gameSheetUrl = options?.gameSheetUrl ?? defaultGameSpriteCollectionUrl;
    if (typeof Image !== 'undefined' && gameSheetUrl) {
      const gameImg = new Image();
      gameImg.onload = () => {
        sliceSpritesFromImage(gameEntries, gameImg, createCanvas, (k, cat, cv) =>
          onRegister?.(k, cat, cv, 'game')
        );
        gameSpritesSheetLoaded = true;
        options?.onLoaded?.();
      };
      gameImg.onerror = () => {
        console.error(`Failed to load game sprite collection image from "${gameSheetUrl}".`);
      };
      gameImg.src = gameSheetUrl;
    }
  }

  if (options?.particleSourceImage) {
    sliceSpritesFromImage(particleEntries, options.particleSourceImage, createCanvas, (k, cat, cv) =>
      onRegister?.(k, cat, cv, 'particle')
    );
    particleSpritesSheetLoaded = true;
  } else {
    const particleSheetUrl = options?.particleSheetUrl ?? defaultParticleSpriteCollectionUrl;
    if (typeof Image !== 'undefined' && particleSheetUrl) {
      const particleImg = new Image();
      particleImg.onload = () => {
        sliceSpritesFromImage(particleEntries, particleImg, createCanvas, (k, cat, cv) =>
          onRegister?.(k, cat, cv, 'particle')
        );
        particleSpritesSheetLoaded = true;
        options?.onLoaded?.();
      };
      particleImg.onerror = () => {
        console.error(`Failed to load particle sprite collection image from "${particleSheetUrl}".`);
      };
      particleImg.src = particleSheetUrl;
    }
  }

  if (options?.sourceImage && options?.gameSourceImage && options?.particleSourceImage) {
    options.onLoaded?.();
  }

  return metas;
}

// Inject 9-slice RPG borders and bar textures into CSS custom properties
// so HTML menus/HUD share the exact sprite-collection textures.
export function syncCssUiSprites(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const cssVars: Array<[string, string]> = [
    ['--ui-window-frame', 'ui_window_frame'],
    ['--ui-panel-frame', 'ui_panel_frame'],
    ['--ui-panel-selected', 'ui_panel_selected'],
    ['--ui-well-frame', 'ui_well_frame'],
    ['--ui-btn-normal', 'ui_btn_normal'],
    ['--ui-btn-gold', 'ui_btn_gold'],
    ['--ui-bar-hp', 'ui_bar_hp'],
    ['--ui-bar-mp', 'ui_bar_mp'],
    ['--ui-bar-tower-blue', 'ui_bar_tower_blue'],
    ['--ui-bar-tower-red', 'ui_bar_tower_red'],
  ];
  for (const [cssVar, spriteKey] of cssVars) {
    const url = getSpriteDataUrlRaw(spriteKey);
    if (url) {
      root.style.setProperty(cssVar, `url("${url}")`);
    }
  }
}

function getSpriteDataUrlRaw(key: string): string {
  const mapCustomSprite = MAP_CUSTOM_ASSET_CACHE[key];
  if (mapCustomSprite) {
    if (MAP_CUSTOM_DATA_URL_CACHE[key]) return MAP_CUSTOM_DATA_URL_CACHE[key];
    const encoded = mapCustomSprite.toDataURL();
    MAP_CUSTOM_DATA_URL_CACHE[key] = encoded;
    return encoded;
  }
  const mapAtlasSprite = MAP_ATLAS_ASSET_CACHE[key];
  if (mapAtlasSprite) {
    if (MAP_ATLAS_DATA_URL_CACHE[key]) return MAP_ATLAS_DATA_URL_CACHE[key];
    const encoded = mapAtlasSprite.toDataURL();
    MAP_ATLAS_DATA_URL_CACHE[key] = encoded;
    return encoded;
  }
  if (DATA_URL_CACHE[key]) return DATA_URL_CACHE[key];
  if (PARTICLE_ASSET_CACHE[key] && particleSpritesSheetLoaded) {
    DATA_URL_CACHE[key] = PARTICLE_ASSET_CACHE[key].toDataURL();
    return DATA_URL_CACHE[key];
  }
  if (GAME_ASSET_CACHE[key] && gameSpritesSheetLoaded) {
    DATA_URL_CACHE[key] = GAME_ASSET_CACHE[key].toDataURL();
    return DATA_URL_CACHE[key];
  }
  const sp = ASSET_CACHE[key];
  if (sp && spritesSheetLoaded) {
    DATA_URL_CACHE[key] = sp.toDataURL();
    return DATA_URL_CACHE[key];
  }
  return '';
}

let initialized = false;

/**
 * Initializes ASSET_CACHE, GAME_ASSET_CACHE, and PARTICLE_ASSET_CACHE from the separate
 * map, game, and particle sprite collection sheets.
 */
export function ensureSpritesInitialized(
  mapSheetUrl?: string,
  gameSheetUrl?: string,
  particleSheetUrl?: string
): void {
  if (mapSheetUrl) {
    setDefaultSpriteCollectionUrl(mapSheetUrl);
  }
  if (gameSheetUrl) {
    setDefaultGameSpriteCollectionUrl(gameSheetUrl);
  }
  if (particleSheetUrl) {
    setDefaultParticleSpriteCollectionUrl(particleSheetUrl);
  }
  if (initialized) return;
  initialized = true;

  populateAllSprites(
    (w, h) => {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      return cv as unknown as SpriteCanvasLike;
    },
    (key, _category, cv, collection) => {
      if (collection === 'game') {
        GAME_ASSET_CACHE[key] = cv as unknown as HTMLCanvasElement;
      } else if (collection === 'particle') {
        PARTICLE_ASSET_CACHE[key] = cv as unknown as HTMLCanvasElement;
      } else {
        ASSET_CACHE[key] = cv as unknown as HTMLCanvasElement;
      }
    },
    {
      sheetUrl: defaultSpriteCollectionUrl,
      gameSheetUrl: defaultGameSpriteCollectionUrl,
      particleSheetUrl: defaultParticleSpriteCollectionUrl,
      onLoaded: () => {
        syncCssUiSprites();
        notifySpritesUpdated();
      },
    }
  );
}

export function getSpriteDataUrl(key: string): string {
  ensureSpritesInitialized();
  return getSpriteDataUrlRaw(key);
}
