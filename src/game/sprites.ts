import SPRITE_COLLECTION from '../../assets/sprite-collection.json';
import { normalizeSpriteCategory, SpriteCategory, SpriteSheetEntry } from './atlas';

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
  sourceImage?: CanvasImageSource | null;
  onLoaded?: () => void;
}

export const ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
const DATA_URL_CACHE: Record<string, string> = {};
const MAP_CUSTOM_ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
const UPDATE_LISTENERS = new Set<() => void>();
let mapCustomSpriteGeneration = 0;
let defaultSpriteCollectionUrl = './assets/sprite-collection.png';
let spritesSheetLoaded = false;

export function setDefaultSpriteCollectionUrl(url: string): void {
  if (url) {
    defaultSpriteCollectionUrl = url;
  }
}

export function isSpriteCollectionLoaded(): boolean {
  return spritesSheetLoaded;
}

export function getSpriteCanvas(key: string): HTMLCanvasElement | undefined {
  return MAP_CUSTOM_ASSET_CACHE[key] ?? ASSET_CACHE[key];
}

export function setMapCustomSprites(sprites?: Record<string, string>): void {
  const generation = ++mapCustomSpriteGeneration;
  for (const key of Object.keys(MAP_CUSTOM_ASSET_CACHE)) {
    delete MAP_CUSTOM_ASSET_CACHE[key];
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
  onRegister?: (key: string, category: SpriteCategory, canvas: TCanvas) => void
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
    delete DATA_URL_CACHE[entry.key];
    onRegister?.(entry.key, category, cv);
  }
}

/**
 * Registers all sprites declared in `assets/sprite-collection.json` and slices
 * their pixels directly from the `assets/sprite-collection.png` image URL.
 */
export function populateAllSprites<TCanvas extends SpriteCanvasLike>(
  createCanvas: (w: number, h: number) => TCanvas,
  onRegister?: (key: string, category: SpriteCategory, canvas: TCanvas) => void,
  options?: PopulateSpritesOptions
): RegisteredSpriteMeta[] {
  const entries = (SPRITE_COLLECTION.sprites ?? []) as SpriteSheetEntry[];
  const metas: RegisteredSpriteMeta[] = [];

  for (const entry of entries) {
    const category = normalizeSpriteCategory(
      typeof entry.category === 'string' ? entry.category : undefined,
      entry.key,
      entry.autotileSlot
    );
    metas.push({ key: entry.key, category, w: entry.w, h: entry.h });

    if (!options?.sourceImage) {
      const cv = createCanvas(entry.w, entry.h);
      cv.width = entry.w;
      cv.height = entry.h;
      const cx = cv.getContext('2d');
      if (cx) {
        cx.imageSmoothingEnabled = false;
      }
      onRegister?.(entry.key, category, cv);
    }
  }

  if (options?.sourceImage) {
    sliceSpritesFromImage(entries, options.sourceImage, createCanvas, onRegister);
    spritesSheetLoaded = true;
    options.onLoaded?.();
    return metas;
  }

  const sheetUrl = options?.sheetUrl ?? defaultSpriteCollectionUrl;
  if (typeof Image !== 'undefined' && sheetUrl) {
    const sheetImg = new Image();
    sheetImg.onload = () => {
      sliceSpritesFromImage(entries, sheetImg, createCanvas, onRegister);
      spritesSheetLoaded = true;
      options?.onLoaded?.();
    };
    sheetImg.onerror = () => {
      console.error(`Failed to load sprite collection image from "${sheetUrl}".`);
    };
    sheetImg.src = sheetUrl;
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
  if (mapCustomSprite) return mapCustomSprite.toDataURL();
  if (DATA_URL_CACHE[key]) return DATA_URL_CACHE[key];
  const sp = ASSET_CACHE[key];
  if (!sp) return '';
  if (!spritesSheetLoaded) return '';
  DATA_URL_CACHE[key] = sp.toDataURL();
  return DATA_URL_CACHE[key];
}

let initialized = false;

/**
 * Initializes ASSET_CACHE and slices all sprites from `assets/sprite-collection.png`
 * using the manifest in `assets/sprite-collection.json`.
 */
export function ensureSpritesInitialized(sheetUrl?: string): void {
  if (sheetUrl) {
    setDefaultSpriteCollectionUrl(sheetUrl);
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
    (key, _category, cv) => {
      ASSET_CACHE[key] = cv as unknown as HTMLCanvasElement;
    },
    {
      sheetUrl: defaultSpriteCollectionUrl,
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
