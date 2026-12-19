import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AutotileSetDef,
  DEFAULT_AUTOTILE_SETS,
  DEFAULT_SPRITE_GRID_CONFIG,
  getGridSlotMetrics,
  normalizeSpriteCategory,
  packSpritesFixedGrid,
  SpriteAtlasInputItem,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteGridConfig,
  SpriteSheetEntry,
} from '../../game/atlas';
import { writeFaviconIcoFromRgba } from './favicon';
import { decodePng, encodePng } from './pngCodec';
import { SoftwareCanvas } from './softwareCanvas';

export const DEFAULT_COLLECTION_PNG = path.resolve(
  process.cwd(),
  'assets/moba-sprite-collection.png'
);
export const DEFAULT_COLLECTION_JSON = path.resolve(
  process.cwd(),
  'assets/moba-sprite-collection.json'
);
export const DEFAULT_RTS_COLLECTION_PNG = path.resolve(
  process.cwd(),
  'assets/rts-sprite-collection.png'
);
export const DEFAULT_RTS_COLLECTION_JSON = path.resolve(
  process.cwd(),
  'assets/rts-sprite-collection.json'
);
export const DEFAULT_TD_COLLECTION_PNG = path.resolve(
  process.cwd(),
  'assets/td-sprite-collection.png'
);
export const DEFAULT_TD_COLLECTION_JSON = path.resolve(
  process.cwd(),
  'assets/td-sprite-collection.json'
);
export const DEFAULT_GAME_COLLECTION_PNG = path.resolve(
  process.cwd(),
  'assets/game-sprite-collection.png'
);
export const DEFAULT_GAME_COLLECTION_JSON = path.resolve(
  process.cwd(),
  'assets/game-sprite-collection.json'
);
export const DEFAULT_FAVICON_ICO = path.resolve(process.cwd(), 'assets/favicon.ico');

export type { SpriteCollectionManifest, SpriteSheetEntry };

const MAP_ICON_KEYS = new Set([
  'arrowSilver',
  'arrowMoonshot',
  'orbBlue',
  'orbRed',
  'orbPurple',
  'trapGrove',
]);

const HERO_ABILITY_ICON_RE = /^icon_(heracles|artemis|hades|dionysus)_[qwer]$/i;

export function isGameCollectionSprite(entry: Pick<SpriteSheetEntry, 'key' | 'category'>): boolean {
  if (entry.category === 'portraits' || entry.key.startsWith('portrait_')) return false;
  if (HERO_ABILITY_ICON_RE.test(entry.key)) return false;
  if (entry.category === 'ui' || entry.key.startsWith('ui_')) return true;
  if (entry.category === 'icons' && !MAP_ICON_KEYS.has(entry.key)) return true;
  if (entry.key === 'goldCoin' || entry.key.startsWith('icon_')) return true;
  return false;
}

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function wrapSpriteKey(key: string, maxChars: number): string[] {
  const rawSegments = key.split('_');
  const tokens: string[] = [];
  rawSegments.forEach((seg, segIdx) => {
    const camelParts = seg.match(/[A-Z]+(?=[A-Z][a-z]|$)|[A-Z]?[a-z0-9]+|[A-Z0-9]+/g) || [seg];
    camelParts.forEach((part, partIdx) => {
      const suffix = segIdx < rawSegments.length - 1 && partIdx === camelParts.length - 1 ? '_' : '';
      tokens.push(part + suffix);
    });
  });

  const lines: string[] = [];
  let current = '';

  for (const tok of tokens) {
    if (tok.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < tok.length; i += maxChars) {
        const slice = tok.slice(i, i + maxChars);
        if (slice.length === maxChars && i + maxChars < tok.length) {
          lines.push(slice);
        } else {
          current = slice;
        }
      }
      continue;
    }

    if (!current) {
      current = tok;
    } else if (current.length + tok.length <= maxChars) {
      current += tok;
    } else {
      lines.push(current);
      current = tok;
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [key];
}

function truncateLabelForSlot(key: string, maxChars: number): string[] {
  const lines = wrapSpriteKey(key, Math.max(4, maxChars));
  if (lines.length <= 2) return lines;
  return [lines[0], lines[1].slice(0, Math.max(3, maxChars - 1)) + '.'];
}

function edgeIsGuideRemnant(
  decoded: { width: number; height: number; rgba: Uint8Array },
  coords: Array<[number, number]>
): boolean {
  if (coords.length < 4) return false;
  let maxA = 0;
  let guideLike = 0;
  for (const [x, y] of coords) {
    const a = decoded.rgba[(y * decoded.width + x) * 4 + 3];
    if (a > maxA) maxA = a;
    if (a >= 18 && a <= 120) guideLike++;
  }
  const firstA = decoded.rgba[(coords[0][1] * decoded.width + coords[0][0]) * 4 + 3];
  const lastA =
    decoded.rgba[(coords[coords.length - 1][1] * decoded.width + coords[coords.length - 1][0]) * 4 + 3];
  return maxA <= 125 && guideLike >= Math.ceil(coords.length * 0.55) && firstA >= 16 && lastA >= 16;
}

function extractExactSprite(
  decoded: { width: number; height: number; rgba: Uint8Array },
  entry: SpriteSheetEntry
): Uint8Array {
  const out = new Uint8Array(entry.w * entry.h * 4);
  for (let syPx = 0; syPx < entry.h; syPx++) {
    const gy = entry.y + syPx;
    if (gy < 0 || gy >= decoded.height) continue;
    for (let sxPx = 0; sxPx < entry.w; sxPx++) {
      const gx = entry.x + sxPx;
      if (gx < 0 || gx >= decoded.width) continue;
      const sIdx = (gy * decoded.width + gx) * 4;
      const dIdx = (syPx * entry.w + sxPx) * 4;
      out[dIdx] = decoded.rgba[sIdx];
      out[dIdx + 1] = decoded.rgba[sIdx + 1];
      out[dIdx + 2] = decoded.rgba[sIdx + 2];
      out[dIdx + 3] = decoded.rgba[sIdx + 3];
    }
  }
  return out;
}

function extractResampledSprite(
  decoded: { width: number; height: number; rgba: Uint8Array },
  entry: SpriteSheetEntry,
  sx: number,
  sy: number
): Uint8Array {
  const out = new Uint8Array(entry.w * entry.h * 4);
  const coreX0 = clampInt(Math.ceil((entry.x + 1.2) * sx), 0, decoded.width - 1);
  const coreX1 = clampInt(Math.floor((entry.x + entry.w - 1.2) * sx), coreX0, decoded.width - 1);
  const coreY0 = clampInt(Math.ceil((entry.y + 1.2) * sy), 0, decoded.height - 1);
  const coreY1 = clampInt(Math.floor((entry.y + entry.h - 1.2) * sy), coreY0, decoded.height - 1);

  let coreMinA = 255;
  for (let y = coreY0; y <= coreY1; y++) {
    for (let x = coreX0; x <= coreX1; x++) {
      const a = decoded.rgba[(y * decoded.width + x) * 4 + 3];
      if (a < coreMinA) coreMinA = a;
    }
  }
  const isOpaque = coreMinA >= 200;

  let bx0: number;
  let bx1: number;
  let by0: number;
  let by1: number;

  if (isOpaque) {
    bx0 = clampInt(Math.ceil((entry.x + 1.05) * sx), 0, decoded.width - 1);
    bx1 = clampInt(Math.floor((entry.x + entry.w - 1.05) * sx), bx0, decoded.width - 1);
    by0 = clampInt(Math.ceil((entry.y + 1.05) * sy), 0, decoded.height - 1);
    by1 = clampInt(Math.floor((entry.y + entry.h - 1.05) * sy), by0, decoded.height - 1);
  } else {
    bx0 = clampInt(Math.round((entry.x + 0.85) * sx), 0, decoded.width - 1);
    bx1 = clampInt(Math.floor((entry.x + entry.w - 0.85) * sx), bx0, decoded.width - 1);
    by0 = clampInt(Math.round((entry.y + 0.85) * sy), 0, decoded.height - 1);
    by1 = clampInt(Math.floor((entry.y + entry.h - 0.85) * sy), by0, decoded.height - 1);

    if (by1 - by0 >= 4) {
      const topRow: Array<[number, number]> = [];
      const botRow: Array<[number, number]> = [];
      for (let x = bx0; x <= bx1; x++) {
        topRow.push([x, by0]);
        botRow.push([x, by1]);
      }
      if (edgeIsGuideRemnant(decoded, topRow)) by0++;
      if (edgeIsGuideRemnant(decoded, botRow)) by1--;
    }
    if (bx1 - bx0 >= 4) {
      const leftCol: Array<[number, number]> = [];
      const rightCol: Array<[number, number]> = [];
      for (let y = by0; y <= by1; y++) {
        leftCol.push([bx0, y]);
        rightCol.push([bx1, y]);
      }
      if (edgeIsGuideRemnant(decoded, leftCol)) bx0++;
      if (edgeIsGuideRemnant(decoded, rightCol)) bx1--;
    }
  }

  for (let ty = 0; ty < entry.h; ty++) {
    const v = entry.h > 1 ? ty / (entry.h - 1) : 0.5;
    const py = clampInt(Math.round(by0 + v * (by1 - by0)), by0, by1);
    for (let tx = 0; tx < entry.w; tx++) {
      const u = entry.w > 1 ? tx / (entry.w - 1) : 0.5;
      const px = clampInt(Math.round(bx0 + u * (bx1 - bx0)), bx0, bx1);
      const sIdx = (py * decoded.width + px) * 4;
      const dIdx = (ty * entry.w + tx) * 4;
      let r = decoded.rgba[sIdx];
      let g = decoded.rgba[sIdx + 1];
      let b = decoded.rgba[sIdx + 2];
      let a = decoded.rgba[sIdx + 3];

      if (isOpaque) {
        a = 255;
      } else if (a <= 28) {
        r = 0;
        g = 0;
        b = 0;
        a = 0;
      }

      out[dIdx] = r;
      out[dIdx + 1] = g;
      out[dIdx + 2] = b;
      out[dIdx + 3] = a;
    }
  }

  if (!isOpaque && entry.w >= 4 && entry.h >= 4) {
    const alphaAt = (x: number, y: number) => out[(y * entry.w + x) * 4 + 3];
    const clearAt = (x: number, y: number) => {
      const i = (y * entry.w + x) * 4;
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    };
    for (let tx = 0; tx < entry.w; tx++) {
      if (alphaAt(tx, 0) > 0 && alphaAt(tx, 0) < 105 && alphaAt(tx, 1) === 0) clearAt(tx, 0);
      const by = entry.h - 1;
      if (alphaAt(tx, by) > 0 && alphaAt(tx, by) < 105 && alphaAt(tx, by - 1) === 0) clearAt(tx, by);
    }
    for (let ty = 0; ty < entry.h; ty++) {
      if (alphaAt(0, ty) > 0 && alphaAt(0, ty) < 105 && alphaAt(1, ty) === 0) clearAt(0, ty);
      const rx = entry.w - 1;
      if (alphaAt(rx, ty) > 0 && alphaAt(rx, ty) < 105 && alphaAt(rx - 1, ty) === 0) clearAt(rx, ty);
    }
  }

  return out;
}

function renderPackedSpriteSheet(
  manifest: SpriteCollectionManifest,
  spritesMap: Map<string, { w: number; h: number; rgba: Uint8Array }>
): SoftwareCanvas {
  const sheet = new SoftwareCanvas(manifest.sheetWidth, manifest.sheetHeight);
  const cx = sheet.getContext();
  const { cols, cellW, cellH, spacingX, spacingY, padX, padY, showLabels, labelHeight } =
    manifest.grid;
  const effLabel = showLabels ? labelHeight : 0;
  const stepX = cellW + spacingX;
  const stepY = cellH + effLabel + spacingY;
  const totalRows = Math.max(1, ...manifest.sprites.map((s) => s.row + s.spanRows));

  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = padX + c * stepX;
      const gy = padY + r * stepY;
      cx.strokeStyle = 'rgba(120, 96, 72, 0.16)';
      cx.lineWidth = 1;
      cx.strokeRect(gx, gy + effLabel, cellW - 1, cellH - 1);
    }
  }

  const drawExternalGuide = spacingX >= 4 && spacingY >= 4;
  for (const entry of manifest.sprites) {
    const item = spritesMap.get(entry.key);
    if (!item) continue;

    const slot = getGridSlotMetrics(
      entry.col,
      entry.row,
      entry.spanCols,
      entry.spanRows,
      manifest.grid
    );

    if (showLabels && effLabel >= 8) {
      const maxChars = Math.max(5, Math.floor((slot.slotW - 2) / 6));
      const lines = truncateLabelForSlot(entry.key, maxChars);
      const lineH = 8;
      const linesToDraw = effLabel >= 16 ? lines.slice(0, 2) : lines.slice(0, 1);
      linesToDraw.forEach((line, idx) => {
        const ly = slot.slotY + idx * lineH;
        if (ly + 7 <= slot.contentY) {
          sheet.drawText(line, slot.slotX + 1, ly, '#cbbda4', 1);
        }
      });
    }

    if (drawExternalGuide && entry.x >= 1 && entry.y >= 1) {
      cx.strokeStyle = entry.autotileGroup
        ? 'rgba(132, 204, 22, 0.55)'
        : 'rgba(196, 154, 88, 0.45)';
      cx.lineWidth = 1;
      cx.strokeRect(entry.x - 1, entry.y - 1, entry.w + 1, entry.h + 1);
    }

    sheet.blitFrom(item.rgba, item.w, item.h, entry.x, entry.y);
  }

  return sheet;
}

export function exportSpriteCollection(
  outputImagePath = DEFAULT_COLLECTION_PNG,
  manifestPath = DEFAULT_COLLECTION_JSON,
  _fresh = false,
  faviconPath = DEFAULT_FAVICON_ICO
): SpriteCollectionManifest {
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Sprite collection manifest not found: ${manifestPath}`);
  }
  if (!fs.existsSync(outputImagePath)) {
    throw new Error(`Sprite collection image not found: ${outputImagePath}`);
  }

  const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SpriteCollectionManifest;
  const decoded = decodePng(fs.readFileSync(outputImagePath));
  const scaled = decoded.width !== prev.sheetWidth || decoded.height !== prev.sheetHeight;
  const sx = decoded.width / Math.max(1, prev.sheetWidth);
  const sy = decoded.height / Math.max(1, prev.sheetHeight);

  const spritesMap = new Map<
    string,
    { key: string; category: SpriteCategory; w: number; h: number; rgba: Uint8Array }
  >();

  for (const entry of prev.sprites) {
    const category = normalizeSpriteCategory(
      typeof entry.category === 'string' ? entry.category : undefined,
      entry.key,
      entry.autotileSlot
    );
    const rgba = scaled
      ? extractResampledSprite(decoded, entry, sx, sy)
      : extractExactSprite(decoded, entry);
    spritesMap.set(entry.key, { key: entry.key, category, w: entry.w, h: entry.h, rgba });
  }

  let autotileSets: AutotileSetDef[] = DEFAULT_AUTOTILE_SETS;
  if (Array.isArray(prev.autotileSets) && prev.autotileSets.length > 0) {
    const existingIds = new Set(prev.autotileSets.map((s) => s.id));
    const missingDefaults = DEFAULT_AUTOTILE_SETS.filter((s) => !existingIds.has(s.id));
    autotileSets = [...prev.autotileSets, ...missingDefaults];
  }

  const gridConfig: SpriteGridConfig = {
    ...DEFAULT_SPRITE_GRID_CONFIG,
    ...prev.grid,
  };

  const orderedItems: SpriteAtlasInputItem[] = prev.sprites.map((entry) => ({
    key: entry.key,
    category: normalizeSpriteCategory(
      typeof entry.category === 'string' ? entry.category : undefined,
      entry.key,
      entry.autotileSlot
    ),
    w: entry.w,
    h: entry.h,
    autotileGroup: entry.autotileGroup,
    autotileSlot: entry.autotileSlot,
  }));

  const manifest = packSpritesFixedGrid(orderedItems, gridConfig, autotileSets);
  const sheet = renderPackedSpriteSheet(manifest, spritesMap);

  fs.mkdirSync(path.dirname(outputImagePath), { recursive: true });
  fs.writeFileSync(outputImagePath, encodePng(manifest.sheetWidth, manifest.sheetHeight, sheet.rgba));
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const faviconSprite = spritesMap.get('ui_favicon');
  if (faviconSprite) {
    writeFaviconIcoFromRgba(faviconSprite.w, faviconSprite.h, faviconSprite.rgba, faviconPath);
    console.log(`Exported favicon -> ${path.relative(process.cwd(), faviconPath)}`);
  }

  console.log(
    `Exported ${manifest.sprites.length} sprites on ${manifest.grid.cols}-col ${manifest.grid.cellW}x${manifest.grid.cellH} fixed grid (${manifest.sheetWidth}x${manifest.sheetHeight}) -> ${path.relative(
      process.cwd(),
      outputImagePath
    )}`
  );
  return manifest;
}

export function updateAssetsFromSpriteCollection(
  inputImagePath = DEFAULT_COLLECTION_PNG,
  manifestPath = DEFAULT_COLLECTION_JSON,
  outputImagePath = DEFAULT_COLLECTION_PNG,
  faviconPath = DEFAULT_FAVICON_ICO
): number {
  if (!fs.existsSync(inputImagePath)) {
    throw new Error(`Sprite collection image not found: ${inputImagePath}`);
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Sprite collection manifest not found: ${manifestPath}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SpriteCollectionManifest;
  const decoded = decodePng(fs.readFileSync(inputImagePath));
  const scaled = decoded.width !== manifest.sheetWidth || decoded.height !== manifest.sheetHeight;
  const sx = decoded.width / Math.max(1, manifest.sheetWidth);
  const sy = decoded.height / Math.max(1, manifest.sheetHeight);

  if (scaled) {
    console.log(
      `Scaling sprite extraction from ${decoded.width}x${decoded.height} -> manifest ${manifest.sheetWidth}x${manifest.sheetHeight}`
    );
  }

  const spritesMap = new Map<string, { w: number; h: number; rgba: Uint8Array }>();
  for (const entry of manifest.sprites) {
    const sliceRgba = scaled
      ? extractResampledSprite(decoded, entry, sx, sy)
      : extractExactSprite(decoded, entry);
    spritesMap.set(entry.key, { w: entry.w, h: entry.h, rgba: sliceRgba });
    if (entry.key === 'ui_favicon') {
      writeFaviconIcoFromRgba(entry.w, entry.h, sliceRgba, faviconPath);
    }
  }

  const sheet = renderPackedSpriteSheet(manifest, spritesMap);
  fs.mkdirSync(path.dirname(outputImagePath), { recursive: true });
  fs.writeFileSync(outputImagePath, encodePng(manifest.sheetWidth, manifest.sheetHeight, sheet.rgba));

  console.log(
    `Updated ${manifest.sprites.length} sprites in ${path.relative(process.cwd(), outputImagePath)}`
  );
  return manifest.sprites.length;
}

function loadSpritesFromCollectionFiles(
  imagePath: string,
  manifestPath: string
): {
  manifest: SpriteCollectionManifest;
  spritesMap: Map<string, { key: string; category: SpriteCategory; w: number; h: number; rgba: Uint8Array }>;
} {
  const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SpriteCollectionManifest;
  const decoded = decodePng(fs.readFileSync(imagePath));
  const scaled = decoded.width !== prev.sheetWidth || decoded.height !== prev.sheetHeight;
  const sx = decoded.width / Math.max(1, prev.sheetWidth);
  const sy = decoded.height / Math.max(1, prev.sheetHeight);
  const spritesMap = new Map<
    string,
    { key: string; category: SpriteCategory; w: number; h: number; rgba: Uint8Array }
  >();
  for (const entry of prev.sprites) {
    const category = normalizeSpriteCategory(
      typeof entry.category === 'string' ? entry.category : undefined,
      entry.key,
      entry.autotileSlot
    );
    const rgba = scaled
      ? extractResampledSprite(decoded, entry, sx, sy)
      : extractExactSprite(decoded, entry);
    spritesMap.set(entry.key, { key: entry.key, category, w: entry.w, h: entry.h, rgba });
  }
  return { manifest: prev, spritesMap };
}

export function splitGameAndMapCollections(
  mapImagePath = DEFAULT_COLLECTION_PNG,
  mapManifestPath = DEFAULT_COLLECTION_JSON,
  gameImagePath = DEFAULT_GAME_COLLECTION_PNG,
  gameManifestPath = DEFAULT_GAME_COLLECTION_JSON,
  faviconPath = DEFAULT_FAVICON_ICO
): { mapManifest: SpriteCollectionManifest; gameManifest: SpriteCollectionManifest } {
  const combinedSprites = new Map<
    string,
    {
      entry: SpriteSheetEntry;
      category: SpriteCategory;
      w: number;
      h: number;
      rgba: Uint8Array;
    }
  >();

  let baseGrid: SpriteGridConfig = { ...DEFAULT_SPRITE_GRID_CONFIG };
  let baseAutotiles: AutotileSetDef[] = [...DEFAULT_AUTOTILE_SETS];

  if (fs.existsSync(gameImagePath) && fs.existsSync(gameManifestPath)) {
    const loadedGame = loadSpritesFromCollectionFiles(gameImagePath, gameManifestPath);
    for (const entry of loadedGame.manifest.sprites) {
      const sp = loadedGame.spritesMap.get(entry.key);
      if (sp) combinedSprites.set(entry.key, { entry, ...sp });
    }
  }

  if (fs.existsSync(mapImagePath) && fs.existsSync(mapManifestPath)) {
    const loadedMap = loadSpritesFromCollectionFiles(mapImagePath, mapManifestPath);
    baseGrid = { ...DEFAULT_SPRITE_GRID_CONFIG, ...loadedMap.manifest.grid };
    if (Array.isArray(loadedMap.manifest.autotileSets) && loadedMap.manifest.autotileSets.length > 0) {
      const existingIds = new Set(loadedMap.manifest.autotileSets.map((s) => s.id));
      baseAutotiles = [
        ...loadedMap.manifest.autotileSets,
        ...DEFAULT_AUTOTILE_SETS.filter((s) => !existingIds.has(s.id)),
      ];
    }
    for (const entry of loadedMap.manifest.sprites) {
      const sp = loadedMap.spritesMap.get(entry.key);
      if (sp) combinedSprites.set(entry.key, { entry, ...sp });
    }
  }

  const mapItems: SpriteAtlasInputItem[] = [];
  const mapPixels = new Map<string, { w: number; h: number; rgba: Uint8Array }>();
  const gameItems: SpriteAtlasInputItem[] = [];
  const gamePixels = new Map<string, { w: number; h: number; rgba: Uint8Array }>();

  for (const item of combinedSprites.values()) {
    const atlasItem: SpriteAtlasInputItem = {
      key: item.entry.key,
      category: item.category,
      w: item.w,
      h: item.h,
      autotileGroup: item.entry.autotileGroup,
      autotileSlot: item.entry.autotileSlot,
    };
    if (isGameCollectionSprite({ key: item.entry.key, category: item.category })) {
      gameItems.push(atlasItem);
      gamePixels.set(item.entry.key, { w: item.w, h: item.h, rgba: item.rgba });
    } else {
      mapItems.push(atlasItem);
      mapPixels.set(item.entry.key, { w: item.w, h: item.h, rgba: item.rgba });
    }
  }

  const mapManifest = packSpritesFixedGrid(mapItems, baseGrid, baseAutotiles);
  const mapSheet = renderPackedSpriteSheet(mapManifest, mapPixels);
  fs.mkdirSync(path.dirname(mapImagePath), { recursive: true });
  fs.writeFileSync(mapImagePath, encodePng(mapManifest.sheetWidth, mapManifest.sheetHeight, mapSheet.rgba));
  fs.writeFileSync(mapManifestPath, JSON.stringify(mapManifest, null, 2) + '\n', 'utf8');

  const gameGrid: SpriteGridConfig = {
    ...baseGrid,
    cols: Math.min(baseGrid.cols, 12),
  };
  const gameManifest = packSpritesFixedGrid(gameItems, gameGrid, []);
  const gameSheet = renderPackedSpriteSheet(gameManifest, gamePixels);
  fs.mkdirSync(path.dirname(gameImagePath), { recursive: true });
  fs.writeFileSync(gameImagePath, encodePng(gameManifest.sheetWidth, gameManifest.sheetHeight, gameSheet.rgba));
  fs.writeFileSync(gameManifestPath, JSON.stringify(gameManifest, null, 2) + '\n', 'utf8');

  const faviconSprite = gamePixels.get('ui_favicon');
  if (faviconSprite) {
    writeFaviconIcoFromRgba(faviconSprite.w, faviconSprite.h, faviconSprite.rgba, faviconPath);
    console.log(`Exported favicon -> ${path.relative(process.cwd(), faviconPath)}`);
  }

  console.log(
    `Split collections: ${mapManifest.sprites.length} map sprites (${mapManifest.sheetWidth}x${mapManifest.sheetHeight}) + ${gameManifest.sprites.length} game sprites (${gameManifest.sheetWidth}x${gameManifest.sheetHeight})`
  );
  return { mapManifest, gameManifest };
}

export function bundleMapJsonSpriteCollections(
  mapImagePath = DEFAULT_COLLECTION_PNG,
  mapManifestPath = DEFAULT_COLLECTION_JSON
): void {
  const manifest = JSON.parse(fs.readFileSync(mapManifestPath, 'utf8')) as SpriteCollectionManifest;
  const pngBytes = fs.readFileSync(mapImagePath);
  const dataUrl = `data:image/png;base64,${pngBytes.toString('base64')}`;

  for (const relPath of ['maps/emptyMap.json', 'maps/mobaMap.json']) {
    const absPath = path.resolve(process.cwd(), relPath);
    if (!fs.existsSync(absPath)) continue;
    const rawMap = JSON.parse(fs.readFileSync(absPath, 'utf8')) as Record<string, unknown>;
    rawMap.atlasLayout = manifest;
    rawMap.atlasImageDataUrl = dataUrl;
    fs.writeFileSync(absPath, JSON.stringify(rawMap, null, 2) + '\n', 'utf8');
    console.log(`Bundled map sprite collection (${manifest.sprites.length} sprites, ${Math.round(dataUrl.length / 1024)}KB base64) -> ${relPath}`);
  }

  const rtsMapPath = path.resolve(process.cwd(), 'maps/rtsMap.json');
  if (
    fs.existsSync(rtsMapPath) &&
    fs.existsSync(DEFAULT_RTS_COLLECTION_PNG) &&
    fs.existsSync(DEFAULT_RTS_COLLECTION_JSON)
  ) {
    const rtsManifest = JSON.parse(
      fs.readFileSync(DEFAULT_RTS_COLLECTION_JSON, 'utf8')
    ) as SpriteCollectionManifest;
    const rtsPngBytes = fs.readFileSync(DEFAULT_RTS_COLLECTION_PNG);
    const rtsDataUrl = `data:image/png;base64,${rtsPngBytes.toString('base64')}`;
    const rawRtsMap = JSON.parse(fs.readFileSync(rtsMapPath, 'utf8')) as Record<string, unknown>;
    rawRtsMap.atlasLayout = rtsManifest;
    rawRtsMap.atlasImageDataUrl = rtsDataUrl;
    fs.writeFileSync(rtsMapPath, JSON.stringify(rawRtsMap, null, 2) + '\n', 'utf8');
    console.log(`Bundled RTS sprite collection (${rtsManifest.sprites.length} sprites, ${Math.round(rtsDataUrl.length / 1024)}KB base64) -> maps/rtsMap.json`);
  }

  const tdMapPath = path.resolve(process.cwd(), 'maps/tdMap.json');
  if (
    fs.existsSync(tdMapPath) &&
    fs.existsSync(DEFAULT_TD_COLLECTION_PNG) &&
    fs.existsSync(DEFAULT_TD_COLLECTION_JSON)
  ) {
    const tdManifest = JSON.parse(
      fs.readFileSync(DEFAULT_TD_COLLECTION_JSON, 'utf8')
    ) as SpriteCollectionManifest;
    const tdPngBytes = fs.readFileSync(DEFAULT_TD_COLLECTION_PNG);
    const tdDataUrl = `data:image/png;base64,${tdPngBytes.toString('base64')}`;
    const rawTdMap = JSON.parse(fs.readFileSync(tdMapPath, 'utf8')) as Record<string, unknown>;
    rawTdMap.atlasLayout = tdManifest;
    rawTdMap.atlasImageDataUrl = tdDataUrl;
    fs.writeFileSync(tdMapPath, JSON.stringify(rawTdMap, null, 2) + '\n', 'utf8');
    console.log(`Bundled TD sprite collection (${tdManifest.sprites.length} sprites, ${Math.round(tdDataUrl.length / 1024)}KB base64) -> maps/tdMap.json`);
  }
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const cmd = (process.argv[2] || 'export').toLowerCase();
  const fresh = process.argv.includes('--fresh');
  const targetIdx = process.argv.indexOf('--target');
  const target = targetIdx >= 0 && process.argv[targetIdx + 1] ? process.argv[targetIdx + 1].toLowerCase() : 'all';
  const inputFlagIdx = process.argv.indexOf('--input');
  const positionalArg = process.argv.slice(3).find((a) => !a.startsWith('--'));

  const runTarget = (which: 'map' | 'game') => {
    const pngPath = which === 'game' ? DEFAULT_GAME_COLLECTION_PNG : DEFAULT_COLLECTION_PNG;
    const jsonPath = which === 'game' ? DEFAULT_GAME_COLLECTION_JSON : DEFAULT_COLLECTION_JSON;
    const inputArg =
      inputFlagIdx >= 0 && process.argv[inputFlagIdx + 1]
        ? path.resolve(process.argv[inputFlagIdx + 1])
        : positionalArg
          ? path.resolve(positionalArg)
          : pngPath;

    if (cmd === 'export') {
      exportSpriteCollection(pngPath, jsonPath, fresh);
    } else if (cmd === 'update' || cmd === 'import') {
      updateAssetsFromSpriteCollection(inputArg, jsonPath, pngPath);
    } else if (cmd === 'sync') {
      updateAssetsFromSpriteCollection(inputArg, jsonPath, pngPath);
      exportSpriteCollection(pngPath, jsonPath, fresh);
    }
  };

  if (cmd === 'split') {
    splitGameAndMapCollections();
    bundleMapJsonSpriteCollections();
  } else if (cmd === 'bundle-maps') {
    bundleMapJsonSpriteCollections();
  } else if (cmd === 'export' || cmd === 'update' || cmd === 'import' || cmd === 'sync') {
    if (target === 'game') {
      runTarget('game');
    } else if (target === 'map') {
      runTarget('map');
    } else {
      if (fs.existsSync(DEFAULT_COLLECTION_JSON)) runTarget('map');
      if (fs.existsSync(DEFAULT_GAME_COLLECTION_JSON)) runTarget('game');
    }
  } else {
    console.error(
      'Usage: tsx src/scripts/sprite-collection/index.ts <export|update|sync|split|bundle-maps> [imagePath] [--fresh] [--target map|game|all]'
    );
    process.exit(1);
  }
}
