import { AUTOTILE_SLOT_ORDER, AutotileSlot, SpriteCategory } from './atlas';
import { GENERATED_SPRITES } from './generatedSprites';
import { PAL } from './palette';
import { drawStructureSprites } from './spriteBuildings';
import { drawSkillOrItemIcon } from './spriteIcons';
import { drawHeroPortrait } from './spritePortraits';
import { drawUnitSprites } from './spriteUnits';
import { HeroId } from './types';

export type { SpriteCategory };

export interface SpriteCanvasContextLike {
  imageSmoothingEnabled: boolean;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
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

// Offscreen sprite canvases & cached data URLs populated once at startup so zero external image requests are needed.
export const ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
const DATA_URL_CACHE: Record<string, string> = {};
const MAP_CUSTOM_ASSET_CACHE: Record<string, HTMLCanvasElement> = {};
const UPDATE_LISTENERS = new Set<() => void>();
let mapCustomSpriteGeneration = 0;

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

function px(cx: SpriteCanvasContextLike, x: number, y: number, w: number, h: number, color: string) {
  cx.fillStyle = color;
  cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function populateAllSprites<TCanvas extends SpriteCanvasLike>(
  createCanvas: (w: number, h: number) => TCanvas,
  onRegister?: (key: string, category: SpriteCategory, canvas: TCanvas) => void
): RegisteredSpriteMeta[] {
  const metas: RegisteredSpriteMeta[] = [];

  const makeSprite = (
    key: string,
    category: SpriteCategory,
    w: number,
    h: number,
    drawFn: (cx: SpriteCanvasContextLike, w: number, h: number) => void
  ): TCanvas => {
    const cv = createCanvas(w, h);
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext('2d')!;
    cx.imageSmoothingEnabled = false;
    drawFn(cx, w, h);
    metas.push({ key, category, w, h });
    if (onRegister) onRegister(key, category, cv);
    return cv;
  };

  // =====================================================================
  // 1. TERRAIN & FOREST (Painterly 16-bit mossy turf, flagstones, trees)
  // =====================================================================
  [0, 1, 2].forEach((variant) => {
    makeSprite('grass' + variant, 'tiles', 32, 32, (cx) => {
      const base = variant === 0 ? PAL.grassBase : variant === 1 ? PAL.grassMid : PAL.grassDark;
      px(cx, 0, 0, 32, 32, base);
      // Soft painterly mottled moss patches
      px(cx, 2, 3, 9, 6, PAL.grassMid);
      px(cx, 4, 4, 5, 3, PAL.grassLight);
      px(cx, 17, 15, 11, 7, variant === 1 ? PAL.grassLight : PAL.grassDark);
      px(cx, 4, 21, 10, 6, PAL.grassDeep);
      px(cx, 19, 4, 8, 5, PAL.grassBase);
      // Classic 16-bit pixel grass blades
      const tufts =
        variant === 0
          ? [
              [6, 7],
              [22, 9],
              [13, 21],
              [26, 26],
            ]
          : variant === 1
          ? [
              [4, 14],
              [17, 5],
              [24, 19],
              [10, 27],
            ]
          : [
              [8, 6],
              [25, 11],
              [5, 22],
              [19, 25],
            ];
      tufts.forEach(([tx, ty], i) => {
        px(cx, tx, ty + 2, 4, 1, PAL.grassDeep);
        px(cx, tx, ty, 1, 2, i % 2 ? PAL.grassLight : PAL.grassGlint);
        px(cx, tx + 2, ty + 1, 1, 2, PAL.grassLight);
        px(cx, tx + 3, ty, 1, 2, PAL.grassGlint);
      });
      // Delicate meadow clover & flowers matching artist ref
      if (variant === 2) {
        px(cx, 12, 13, 2, 2, PAL.parchment);
        px(cx, 12, 14, 1, 1, PAL.goldBright);
        px(cx, 26, 5, 2, 2, PAL.goldShine);
      } else if (variant === 1) {
        px(cx, 27, 27, 2, 2, PAL.parchment);
        px(cx, 28, 28, 1, 1, PAL.goldShine);
      }
    });
  });

  [0, 1].forEach((kind) => {
    makeSprite('stone' + kind, 'tiles', 32, 32, (cx) => {
      // Mossy earth mortar beneath weathered courtyard flagstones
      px(cx, 0, 0, 32, 32, PAL.grassDark);
      px(cx, 3, 2, 10, 28, PAL.stoneDeep);
      px(cx, 16, 4, 12, 26, PAL.stoneDeep);
      const slabs =
        kind === 0
          ? [
              [1, 1, 13, 10],
              [16, 2, 14, 9],
              [2, 13, 9, 16],
              [13, 13, 17, 8],
              [14, 23, 16, 8],
            ]
          : [
              [2, 1, 10, 13],
              [14, 2, 16, 10],
              [13, 14, 17, 9],
              [1, 16, 10, 14],
              [14, 25, 15, 6],
            ];
      slabs.forEach(([x, y, w, h], idx) => {
        px(cx, x, y, w, h, PAL.stoneDeep);
        px(cx, x + 1, y + 1, w - 2, h - 2, idx % 2 === 0 ? PAL.stoneMid : PAL.stoneLight);
        px(cx, x + 1, y + 1, w - 3, 2, PAL.stoneHi);
        px(cx, x + 2, y + 2, Math.max(2, w - 6), 1, PAL.stoneBright);
        px(cx, x + 1, y + h - 2, w - 2, 1, PAL.stoneDark);
      });
      // Moss blades tucked in slab cracks
      px(cx, 13, 10, 2, 2, PAL.grassLight);
      px(cx, 11, 21, 2, 2, PAL.grassMid);
    });
  });

  const edgeFlags = (slot: AutotileSlot) => ({
    top: slot === 'tl' || slot === 't' || slot === 'tr',
    bottom: slot === 'bl' || slot === 'b' || slot === 'br',
    left: slot === 'tl' || slot === 'l' || slot === 'bl',
    right: slot === 'tr' || slot === 'r' || slot === 'br',
  });

  AUTOTILE_SLOT_ORDER.forEach((slot) => {
    makeSprite(`stone_auto_${slot}`, 'auto-tiles', 32, 32, (cx) => {
      const { top, bottom, left, right } = edgeFlags(slot);
      // Base weathered stone mortar & inner flagstones
      px(cx, 0, 0, 32, 32, PAL.stoneDeep);
      const slabs = [
        [1, 1, 14, 14],
        [17, 1, 14, 14],
        [1, 17, 14, 14],
        [17, 17, 14, 14],
      ];
      slabs.forEach(([sx, sy, sw, sh], idx) => {
        px(cx, sx, sy, sw, sh, idx % 2 === 0 ? PAL.stoneMid : PAL.stoneLight);
        px(cx, sx, sy, sw - 1, 2, PAL.stoneHi);
        px(cx, sx + 1, sy + 1, sw - 5, 1, PAL.stoneBright);
        px(cx, sx, sy + sh - 1, sw, 1, PAL.stoneDark);
      });
      // Outer curb & beveled rim along exposed edges
      if (top) {
        px(cx, 0, 0, 32, 2, PAL.grassDark);
        px(cx, 0, 2, 32, 1, PAL.ink);
        px(cx, 0, 3, 32, 2, PAL.stoneBright);
        px(cx, 0, 5, 32, 1, PAL.stoneHi);
      }
      if (bottom) {
        px(cx, 0, 30, 32, 2, PAL.grassDeep);
        px(cx, 0, 29, 32, 1, PAL.ink);
        px(cx, 0, 26, 32, 3, PAL.stoneDark);
        px(cx, 0, 25, 32, 1, PAL.stoneDeep);
      }
      if (left) {
        px(cx, 0, 0, 2, 32, PAL.grassDark);
        px(cx, 2, 0, 1, 32, PAL.ink);
        px(cx, 3, 0, 2, 32, PAL.stoneBright);
        px(cx, 5, 0, 1, 32, PAL.stoneHi);
      }
      if (right) {
        px(cx, 30, 0, 2, 32, PAL.grassDeep);
        px(cx, 29, 0, 1, 32, PAL.ink);
        px(cx, 26, 0, 3, 32, PAL.stoneDark);
        px(cx, 25, 0, 1, 32, PAL.stoneDeep);
      }
      // Corner rounding & stone rivets on 2-edge corners
      if (top && left) {
        px(cx, 0, 0, 4, 4, PAL.grassDark);
        px(cx, 3, 3, 2, 2, PAL.ink);
        px(cx, 4, 4, 2, 2, PAL.stoneBright);
      }
      if (top && right) {
        px(cx, 28, 0, 4, 4, PAL.grassDark);
        px(cx, 27, 3, 2, 2, PAL.ink);
        px(cx, 26, 4, 2, 2, PAL.stoneHi);
      }
      if (bottom && left) {
        px(cx, 0, 28, 4, 4, PAL.grassDeep);
        px(cx, 3, 27, 2, 2, PAL.ink);
        px(cx, 4, 26, 2, 2, PAL.stoneMid);
      }
      if (bottom && right) {
        px(cx, 28, 28, 4, 4, PAL.grassDeep);
        px(cx, 27, 27, 2, 2, PAL.ink);
        px(cx, 26, 26, 2, 2, PAL.stoneDark);
      }
    });
  });

  AUTOTILE_SLOT_ORDER.forEach((slot) => {
    makeSprite(`grass_auto_${slot}`, 'auto-tiles', 32, 32, (cx) => {
      const { top, bottom, left, right } = edgeFlags(slot);
      px(cx, 0, 0, 32, 32, PAL.grassBase);
      px(cx, 3, 4, 9, 6, PAL.grassMid);
      px(cx, 18, 17, 10, 7, PAL.grassLight);
      px(cx, 6, 20, 8, 6, PAL.grassDark);
      px(cx, 9, 10, 3, 2, PAL.grassGlint);
      px(cx, 21, 9, 3, 2, PAL.grassGlint);
      if (top) {
        px(cx, 0, 0, 32, 2, PAL.grassDeep);
        px(cx, 0, 2, 32, 2, PAL.grassGlint);
        px(cx, 0, 4, 32, 1, PAL.grassLight);
      }
      if (bottom) {
        px(cx, 0, 30, 32, 2, PAL.leafDeep);
        px(cx, 0, 27, 32, 3, PAL.grassDeep);
        px(cx, 0, 26, 32, 1, PAL.grassDark);
      }
      if (left) {
        px(cx, 0, 0, 2, 32, PAL.grassDeep);
        px(cx, 2, 0, 2, 32, PAL.grassGlint);
        px(cx, 4, 0, 1, 32, PAL.grassLight);
      }
      if (right) {
        px(cx, 30, 0, 2, 32, PAL.leafDeep);
        px(cx, 27, 0, 3, 32, PAL.grassDeep);
        px(cx, 26, 0, 1, 32, PAL.grassDark);
      }
      if (top && left) {
        px(cx, 0, 0, 3, 3, PAL.leafDeep);
        px(cx, 3, 3, 2, 2, PAL.grassGlint);
      }
      if (top && right) {
        px(cx, 29, 0, 3, 3, PAL.leafDeep);
        px(cx, 27, 3, 2, 2, PAL.grassLight);
      }
      if (bottom && left) {
        px(cx, 0, 29, 3, 3, PAL.leafDeep);
        px(cx, 3, 27, 2, 2, PAL.grassDark);
      }
      if (bottom && right) {
        px(cx, 29, 29, 3, 3, PAL.leafDeep);
        px(cx, 27, 27, 2, 2, PAL.grassDeep);
      }
    });
  });

  AUTOTILE_SLOT_ORDER.forEach((slot) => {
    makeSprite(`fog_auto_${slot}`, 'auto-tiles', 32, 32, (cx) => {
      const { top, bottom, left, right } = edgeFlags(slot);
      cx.clearRect(0, 0, 32, 32);

      // StarCraft-style dark shroud with dithered soft rim and rounded corners on exposed edges
      const rimDepth = 8;
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const dTop = top ? y : 99;
          const dBottom = bottom ? 31 - y : 99;
          const dLeft = left ? x : 99;
          const dRight = right ? 31 - x : 99;

          let dist = Math.min(dTop, dBottom, dLeft, dRight);
          // Round exposed corners smoothly by blending orthogonal edge distances
          if (top && left && x < rimDepth && y < rimDepth) {
            dist = Math.min(dist, rimDepth - Math.hypot(rimDepth - x, rimDepth - y));
          }
          if (top && right && x > 31 - rimDepth && y < rimDepth) {
            dist = Math.min(dist, rimDepth - Math.hypot(rimDepth - (31 - x), rimDepth - y));
          }
          if (bottom && left && x < rimDepth && y > 31 - rimDepth) {
            dist = Math.min(dist, rimDepth - Math.hypot(rimDepth - x, rimDepth - (31 - y)));
          }
          if (bottom && right && x > 31 - rimDepth && y > 31 - rimDepth) {
            dist = Math.min(dist, rimDepth - Math.hypot(rimDepth - (31 - x), rimDepth - (31 - y)));
          }

          if (dist < 0.8) continue;

          // Subtle deterministic dither so edges look crisp and organic without banding
          const checker = ((x + y) & 1) === 0;
          const wave = ((x * 3 + y * 5) & 7);

          if (dist < 2.2) {
            if (checker && wave < 5) {
              px(cx, x, y, 1, 1, 'rgba(7,5,11,0.34)');
            }
          } else if (dist < 4.2) {
            px(cx, x, y, 1, 1, checker || wave < 4 ? 'rgba(7,5,11,0.62)' : 'rgba(7,5,11,0.44)');
          } else if (dist < 6.4) {
            px(cx, x, y, 1, 1, checker || wave < 5 ? 'rgba(7,5,11,0.88)' : 'rgba(13,10,22,0.78)');
          } else {
            const cloud = ((x * 7 + y * 11) % 19 === 0) || ((x * 13 + y * 3) % 29 === 0);
            px(cx, x, y, 1, 1, cloud ? '#0d0a16' : '#07050b');
          }
        }
      }
    });
  });

  makeSprite('roBoulder', 'props', 30, 26, (cx) => {
    px(cx, 3, 4, 24, 19, PAL.ink);
    px(cx, 2, 8, 26, 14, PAL.ink);
    px(cx, 4, 6, 22, 15, PAL.stoneDark);
    px(cx, 5, 7, 20, 10, PAL.stoneMid);
    px(cx, 6, 7, 16, 6, PAL.stoneLight);
    px(cx, 8, 8, 9, 4, PAL.stoneHi);
    px(cx, 18, 17, 6, 3, PAL.stoneDeep);
  });

  // Lush Painterly 16-bit Deciduous Tree (inspired by 01a23ee6 artist ref)
  makeSprite('roTree', 'props', 36, 44, (cx) => {
    // Flared bark trunk with mossy root base
    px(cx, 13, 25, 10, 17, PAL.ink);
    px(cx, 11, 37, 14, 5, PAL.ink);
    px(cx, 14, 26, 8, 14, PAL.barkMid);
    px(cx, 12, 38, 12, 3, PAL.barkDark);
    px(cx, 15, 27, 3, 12, PAL.barkLight);
    px(cx, 17, 33, 3, 4, PAL.barkDeep);
    px(cx, 10, 39, 4, 2, PAL.leafMid);

    // Richly sculpted mottled foliage clusters
    px(cx, 3, 10, 30, 19, PAL.ink);
    px(cx, 6, 4, 24, 24, PAL.ink);
    px(cx, 5, 12, 26, 15, PAL.leafDeep);
    px(cx, 7, 6, 22, 19, PAL.leafShadow);
    // Mid-tone leaf clusters
    px(cx, 5, 11, 13, 11, PAL.leafMid);
    px(cx, 17, 11, 13, 11, PAL.leafMid);
    px(cx, 8, 6, 19, 12, PAL.leafBright);
    px(cx, 10, 7, 12, 6, PAL.leafSun);
    px(cx, 7, 13, 7, 5, PAL.leafBright);
    px(cx, 20, 13, 7, 5, PAL.leafBright);
    px(cx, 12, 16, 11, 6, PAL.leafMid);
    px(cx, 13, 17, 6, 3, PAL.leafSun);
  });

  makeSprite('roCypress', 'props', 30, 52, (cx) => {
    px(cx, 12, 38, 6, 12, PAL.ink);
    px(cx, 13, 39, 4, 10, PAL.barkMid);
    px(cx, 11, 2, 8, 9, PAL.ink);
    px(cx, 8, 9, 14, 14, PAL.ink);
    px(cx, 6, 19, 18, 21, PAL.ink);
    px(cx, 12, 4, 6, 8, PAL.leafShadow);
    px(cx, 10, 10, 10, 12, PAL.leafMid);
    px(cx, 8, 20, 14, 18, PAL.leafMid);
    px(cx, 9, 11, 6, 23, PAL.leafBright);
    px(cx, 10, 12, 3, 14, PAL.leafSun);
    px(cx, 16, 28, 5, 8, PAL.leafDeep);
  });

  makeSprite('roPine', 'props', 36, 46, (cx) => {
    px(cx, 15, 32, 6, 12, PAL.ink);
    px(cx, 16, 33, 4, 10, PAL.barkDark);
    px(cx, 4, 22, 28, 12, PAL.ink);
    px(cx, 7, 13, 22, 11, PAL.ink);
    px(cx, 11, 4, 14, 11, PAL.ink);
    px(cx, 6, 24, 24, 8, PAL.leafDeep);
    px(cx, 7, 24, 18, 5, PAL.leafShadow);
    px(cx, 9, 15, 18, 8, PAL.leafMid);
    px(cx, 13, 6, 10, 8, PAL.leafBright);
    px(cx, 14, 7, 5, 5, PAL.leafSun);
  });

  // Glowing Runestone Pillar inspired by l80wCt
  makeSprite('roRuin', 'props', 30, 34, (cx) => {
    px(cx, 5, 3, 20, 30, PAL.ink);
    px(cx, 6, 4, 18, 28, PAL.stoneMid);
    px(cx, 7, 5, 16, 6, PAL.stoneHi);
    px(cx, 7, 11, 14, 19, PAL.stoneLight);
    px(cx, 20, 11, 3, 20, PAL.stoneDark);
    // Glowing ancient cyan rune glyph
    px(cx, 13, 13, 4, 3, PAL.cyanBright);
    px(cx, 14, 16, 2, 5, PAL.cyanHi);
    px(cx, 12, 19, 6, 2, PAL.cyanBright);
    px(cx, 13, 22, 4, 3, PAL.cyanMid);
    // Base moss tuft
    px(cx, 5, 29, 6, 3, PAL.leafBright);
  });

  makeSprite('roBrokenPillar', 'props', 36, 24, (cx) => {
    px(cx, 2, 6, 32, 14, PAL.ink);
    px(cx, 4, 8, 28, 10, PAL.stoneMid);
    px(cx, 5, 9, 26, 4, PAL.stoneHi);
    px(cx, 8, 14, 20, 3, PAL.stoneDark);
    px(cx, 12, 8, 2, 10, PAL.stoneDeep);
    px(cx, 21, 8, 2, 10, PAL.stoneDeep);
    px(cx, 10, 6, 10, 4, PAL.leafMid);
    px(cx, 12, 7, 5, 2, PAL.leafSun);
  });

  makeSprite('roStump', 'props', 26, 24, (cx) => {
    px(cx, 5, 8, 16, 14, PAL.ink);
    px(cx, 7, 11, 12, 9, PAL.barkMid);
    px(cx, 8, 8, 10, 6, PAL.woodPale);
    px(cx, 10, 10, 6, 2, PAL.earthMid);
    px(cx, 4, 18, 4, 4, PAL.barkDark);
    px(cx, 18, 18, 4, 4, PAL.barkDark);
  });

  makeSprite('roBush', 'props', 28, 24, (cx) => {
    px(cx, 2, 6, 24, 16, PAL.ink);
    px(cx, 4, 8, 20, 12, PAL.leafShadow);
    px(cx, 5, 7, 16, 9, PAL.leafMid);
    px(cx, 7, 8, 11, 5, PAL.leafBright);
    px(cx, 9, 8, 5, 3, PAL.leafSun);
    px(cx, 8, 13, 2, 2, PAL.redBright);
    px(cx, 17, 11, 2, 2, PAL.redBright);
    px(cx, 14, 15, 2, 2, PAL.goldShine);
  });

  makeSprite('debrisLeaves', 'debris', 20, 16, (cx) => {
    px(cx, 2, 4, 4, 3, PAL.earthMid);
    px(cx, 8, 9, 5, 3, PAL.goldMid);
    px(cx, 14, 3, 4, 3, PAL.earthDark);
    px(cx, 4, 11, 3, 2, PAL.leafMid);
  });
  makeSprite('debrisStones', 'debris', 20, 16, (cx) => {
    px(cx, 3, 5, 5, 4, PAL.stoneDark);
    px(cx, 4, 5, 3, 2, PAL.stoneHi);
    px(cx, 12, 9, 6, 4, PAL.stoneDeep);
    px(cx, 13, 9, 3, 2, PAL.stoneLight);
    px(cx, 9, 3, 3, 3, PAL.stoneMid);
  });
  makeSprite('debrisFlowers', 'debris', 20, 16, (cx) => {
    px(cx, 4, 6, 3, 3, PAL.goldShine);
    px(cx, 5, 7, 1, 1, PAL.earthDark);
    px(cx, 12, 4, 3, 3, PAL.parchment);
    px(cx, 13, 5, 1, 1, PAL.goldBright);
    px(cx, 10, 11, 3, 3, PAL.purpHi);
    px(cx, 3, 12, 2, 2, PAL.leafBright);
  });
  // =====================================================================
  // 2. STRUCTURES, BUILDINGS, CREEPS, CHAMPIONS & MINIONS (4-frame anims)
  // =====================================================================
  drawStructureSprites(makeSprite);
  drawUnitSprites(makeSprite);

  (['heracles', 'artemis', 'hades', 'dionysus'] as HeroId[]).forEach((heroId) => {
    makeSprite('portrait_' + heroId, 'portraits', 64, 64, (cx) => {
      drawHeroPortrait(cx, heroId);
    });
  });

  makeSprite('arrowSilver', 'icons', 20, 8, (cx) => {
    px(cx, 0, 3, 14, 2, PAL.stoneHi);
    px(cx, 12, 1, 6, 6, PAL.parchment);
    px(cx, 14, 2, 3, 4, PAL.ink);
    px(cx, 0, 2, 4, 4, PAL.leafBright);
  });

  makeSprite('arrowMoonshot', 'icons', 26, 10, (cx) => {
    px(cx, 0, 4, 20, 2, PAL.cyanBright);
    px(cx, 16, 1, 8, 8, PAL.cyanHi);
    px(cx, 19, 2, 4, 6, PAL.ink);
    px(cx, 0, 3, 5, 4, PAL.cyanBright);
  });

  makeSprite('orbBlue', 'icons', 18, 18, (cx) => {
    cx.beginPath();
    cx.arc(9, 9, 8, 0, Math.PI * 2);
    cx.fillStyle = PAL.ink;
    cx.fill();
    cx.beginPath();
    cx.arc(9, 9, 6, 0, Math.PI * 2);
    cx.fillStyle = PAL.blueBright;
    cx.fill();
    cx.beginPath();
    cx.arc(7, 7, 2, 0, Math.PI * 2);
    cx.fillStyle = PAL.blueHi;
    cx.fill();
  });

  makeSprite('orbRed', 'icons', 18, 18, (cx) => {
    cx.beginPath();
    cx.arc(9, 9, 8, 0, Math.PI * 2);
    cx.fillStyle = PAL.ink;
    cx.fill();
    cx.beginPath();
    cx.arc(9, 9, 6, 0, Math.PI * 2);
    cx.fillStyle = PAL.redBright;
    cx.fill();
    cx.beginPath();
    cx.arc(7, 7, 2, 0, Math.PI * 2);
    cx.fillStyle = PAL.redHi;
    cx.fill();
  });

  makeSprite('orbPurple', 'icons', 18, 18, (cx) => {
    cx.beginPath();
    cx.arc(9, 9, 8, 0, Math.PI * 2);
    cx.fillStyle = PAL.ink;
    cx.fill();
    cx.beginPath();
    cx.arc(9, 9, 6, 0, Math.PI * 2);
    cx.fillStyle = PAL.purpBright;
    cx.fill();
    cx.beginPath();
    cx.arc(7, 7, 2, 0, Math.PI * 2);
    cx.fillStyle = PAL.purpHi;
    cx.fill();
  });

  makeSprite('trapGrove', 'icons', 32, 32, (cx) => {
    cx.strokeStyle = PAL.ink;
    cx.lineWidth = 3;
    cx.beginPath();
    cx.arc(16, 16, 12, 0, Math.PI * 2);
    cx.stroke();
    cx.strokeStyle = PAL.leafBright;
    cx.lineWidth = 2;
    cx.beginPath();
    cx.arc(16, 16, 12, 0, Math.PI * 2);
    cx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      px(cx, 16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11, 3, 3, PAL.goldShine);
    }
  });

  makeSprite('goldCoin', 'icons', 16, 16, (cx) => {
    cx.beginPath();
    cx.arc(8, 8, 7, 0, Math.PI * 2);
    cx.fillStyle = PAL.ink;
    cx.fill();
    cx.beginPath();
    cx.arc(8, 8, 5, 0, Math.PI * 2);
    cx.fillStyle = PAL.goldBright;
    cx.fill();
    cx.beginPath();
    cx.arc(6, 6, 1.8, 0, Math.PI * 2);
    cx.fillStyle = PAL.goldShine;
    cx.fill();
  });

  const SKILL_AND_ITEM_KEYS = [
    'heracles_Q',
    'heracles_W',
    'heracles_E',
    'heracles_R',
    'artemis_Q',
    'artemis_W',
    'artemis_E',
    'artemis_R',
    'hades_Q',
    'hades_W',
    'hades_E',
    'hades_R',
    'dionysus_Q',
    'dionysus_W',
    'dionysus_E',
    'dionysus_R',
    'boots',
    'sword',
    'shield',
    'lyre',
    'trident',
    'hourglass',
    'fleece',
    'thunderbolt',
  ];

  SKILL_AND_ITEM_KEYS.forEach((key) => {
    makeSprite('icon_' + key, 'icons', 32, 32, (cx) => {
      drawSkillOrItemIcon(cx, key);
    });
  });

  // =====================================================================
  // 5. UI & HUD ARTWORK (Lumina Pixel + Classic RPG Bronze/Gold Palette)
  // =====================================================================

  // 9-slice RPG Window Frame (48x48, warm espresso-bronze-gold trim)
  makeSprite('ui_window_frame', 'ui', 48, 48, (cx) => {
    px(cx, 0, 0, 48, 48, PAL.inkDeep);
    px(cx, 2, 2, 44, 44, PAL.bronzeDark);
    px(cx, 4, 4, 40, 40, PAL.goldMid);
    px(cx, 6, 6, 36, 36, PAL.bronzeDeep);
    px(cx, 8, 8, 32, 32, PAL.uiBgMid);
    px(cx, 10, 10, 28, 12, PAL.uiBgLight);
    // Specular trim lines
    px(cx, 8, 4, 32, 1, PAL.goldShine);
    px(cx, 4, 8, 1, 32, PAL.goldShine);
    px(cx, 8, 43, 32, 1, PAL.goldDeep);
    px(cx, 43, 8, 1, 32, PAL.goldDeep);
    // Corner gold rivets
    [
      [3, 3],
      [41, 3],
      [3, 41],
      [41, 41],
    ].forEach(([rx, ry]) => {
      px(cx, rx, ry, 4, 4, PAL.goldBright);
      px(cx, rx + 1, ry + 1, 2, 2, PAL.goldShine);
    });
  });

  // 9-slice RPG Panel Frame (36x36)
  makeSprite('ui_panel_frame', 'ui', 36, 36, (cx) => {
    px(cx, 0, 0, 36, 36, PAL.inkDeep);
    px(cx, 2, 2, 32, 32, PAL.bronzeDark);
    px(cx, 4, 4, 28, 28, PAL.bronzeLight);
    px(cx, 6, 6, 24, 24, PAL.uiBgDeep);
    px(cx, 3, 3, 3, 3, PAL.goldBright);
    px(cx, 30, 3, 3, 3, PAL.goldBright);
    px(cx, 3, 30, 3, 3, PAL.goldBright);
    px(cx, 30, 30, 3, 3, PAL.goldBright);
  });

  // 9-slice Selected Hero Card Frame (36x36)
  makeSprite('ui_panel_selected', 'ui', 36, 36, (cx) => {
    px(cx, 0, 0, 36, 36, PAL.inkDeep);
    px(cx, 2, 2, 32, 32, PAL.goldBright);
    px(cx, 4, 4, 28, 28, PAL.goldDeep);
    px(cx, 6, 6, 24, 24, PAL.uiBgLight);
    px(cx, 2, 2, 4, 4, PAL.goldShine);
    px(cx, 30, 2, 4, 4, PAL.goldShine);
    px(cx, 2, 30, 4, 4, PAL.goldShine);
    px(cx, 30, 30, 4, 4, PAL.goldShine);
  });

  // 9-slice Recessed Pill/Well Frame (24x24, Lumina Pixel bronze-dark groove)
  makeSprite('ui_well_frame', 'ui', 24, 24, (cx) => {
    px(cx, 0, 0, 24, 24, PAL.inkDeep);
    px(cx, 1, 1, 22, 22, PAL.bronzeDark);
    px(cx, 3, 3, 18, 18, PAL.uiWell);
    px(cx, 3, 2, 18, 1, PAL.bronzeMid);
    px(cx, 3, 21, 18, 1, PAL.bronzeLight);
  });

  // 9-slice Normal RPG Button (32x24)
  makeSprite('ui_btn_normal', 'ui', 32, 24, (cx) => {
    px(cx, 0, 0, 32, 24, PAL.inkDeep);
    px(cx, 2, 2, 28, 20, PAL.uiBgLight);
    px(cx, 2, 2, 28, 2, PAL.bronzeLight);
    px(cx, 2, 2, 2, 20, PAL.bronzeLight);
    px(cx, 2, 20, 28, 2, PAL.uiBgDeep);
    px(cx, 28, 2, 2, 20, PAL.uiBgDeep);
    px(cx, 4, 4, 24, 7, '#493957');
  });

  // 9-slice Gold Primary RPG Button (32x24)
  makeSprite('ui_btn_gold', 'ui', 32, 24, (cx) => {
    px(cx, 0, 0, 32, 24, PAL.inkDeep);
    px(cx, 2, 2, 28, 20, PAL.goldMid);
    px(cx, 2, 2, 28, 2, PAL.goldShine);
    px(cx, 2, 2, 2, 20, PAL.goldShine);
    px(cx, 2, 20, 28, 2, PAL.goldDeep);
    px(cx, 28, 2, 2, 20, PAL.goldDeep);
    px(cx, 4, 4, 24, 8, PAL.goldBright);
  });

  // Skill Slot Frame Overlay (48x48, transparent interior)
  makeSprite('ui_skill_frame', 'ui', 48, 48, (cx) => {
    px(cx, 0, 0, 48, 4, PAL.inkDeep);
    px(cx, 0, 44, 48, 4, PAL.inkDeep);
    px(cx, 0, 0, 4, 48, PAL.inkDeep);
    px(cx, 44, 0, 4, 48, PAL.inkDeep);
    px(cx, 2, 2, 44, 2, PAL.goldBright);
    px(cx, 2, 44, 44, 2, PAL.bronzeMid);
    px(cx, 2, 2, 2, 44, PAL.goldBright);
    px(cx, 44, 2, 2, 44, PAL.bronzeMid);
    px(cx, 1, 1, 5, 5, PAL.goldShine);
    px(cx, 42, 1, 5, 5, PAL.goldShine);
    px(cx, 1, 42, 5, 5, PAL.goldShine);
    px(cx, 42, 42, 5, 5, PAL.goldShine);
  });

  // Ornate Segmented Medieval HP/MP Bars (inspired by hpbar_ref_0b673034.webp)
  makeSprite('ui_bar_hp', 'ui', 64, 14, (cx) => {
    px(cx, 0, 0, 64, 14, PAL.goldDeep);
    px(cx, 0, 1, 64, 1, PAL.goldShine);
    px(cx, 0, 12, 64, 1, PAL.goldMid);
    px(cx, 0, 2, 64, 10, PAL.redMid);
    px(cx, 0, 3, 64, 3, PAL.redBright);
    px(cx, 0, 3, 64, 1, PAL.redHi);
    px(cx, 0, 9, 64, 3, PAL.redDeep);
    // Crisp dark ruby segments every 8px matching artist ref
    for (let sx = 7; sx < 64; sx += 8) {
      px(cx, sx, 2, 1, 10, PAL.inkDeep);
      px(cx, sx - 1, 3, 1, 3, PAL.redHi);
    }
  });

  makeSprite('ui_bar_mp', 'ui', 64, 12, (cx) => {
    px(cx, 0, 0, 64, 12, PAL.goldDeep);
    px(cx, 0, 1, 64, 1, PAL.goldBright);
    px(cx, 0, 10, 64, 1, PAL.goldDeep);
    px(cx, 0, 2, 64, 8, PAL.blueMid);
    px(cx, 0, 3, 64, 3, PAL.blueBright);
    px(cx, 0, 3, 64, 1, PAL.blueHi);
    px(cx, 0, 8, 64, 2, PAL.blueDeep);
    for (let sx = 7; sx < 64; sx += 8) {
      px(cx, sx, 2, 1, 8, PAL.inkDeep);
    }
  });

  makeSprite('ui_bar_tower_blue', 'ui', 48, 10, (cx) => {
    px(cx, 0, 0, 48, 10, PAL.blueMid);
    px(cx, 0, 1, 48, 3, PAL.blueBright);
    px(cx, 0, 2, 48, 1, PAL.blueHi);
    px(cx, 0, 8, 48, 2, PAL.blueDeep);
    for (let sx = 7; sx < 48; sx += 8) {
      px(cx, sx, 1, 1, 8, PAL.inkDeep);
    }
  });

  makeSprite('ui_bar_tower_red', 'ui', 48, 10, (cx) => {
    px(cx, 0, 0, 48, 10, PAL.redMid);
    px(cx, 0, 1, 48, 3, PAL.redBright);
    px(cx, 0, 2, 48, 1, PAL.redHi);
    px(cx, 0, 8, 48, 2, PAL.redDeep);
    for (let sx = 7; sx < 48; sx += 8) {
      px(cx, sx, 1, 1, 8, PAL.inkDeep);
    }
  });

  // Ornate Filigree Gold-Rimmed Heart & Mana Medallions (18x18, per hpbar_ref_0b673034.webp)
  makeSprite('ui_badge_hp', 'ui', 18, 18, (cx) => {
    // Decorative top scroll curl
    px(cx, 12, 1, 5, 3, PAL.inkDeep);
    px(cx, 13, 2, 3, 1, PAL.goldShine);
    // Gold-framed heart crest
    px(cx, 3, 3, 5, 5, PAL.inkDeep);
    px(cx, 10, 3, 5, 5, PAL.inkDeep);
    px(cx, 2, 5, 14, 6, PAL.inkDeep);
    px(cx, 4, 10, 10, 4, PAL.inkDeep);
    px(cx, 6, 13, 6, 3, PAL.inkDeep);
    px(cx, 8, 15, 2, 2, PAL.inkDeep);
    // Gold filigree border
    px(cx, 4, 4, 4, 4, PAL.goldBright);
    px(cx, 10, 4, 4, 4, PAL.goldBright);
    px(cx, 3, 6, 12, 4, PAL.goldMid);
    px(cx, 5, 10, 8, 3, PAL.goldMid);
    px(cx, 7, 13, 4, 2, PAL.goldDeep);
    px(cx, 4, 4, 2, 2, PAL.goldShine);
    // Ruby heart interior + specular highlight
    px(cx, 5, 5, 3, 3, PAL.redBright);
    px(cx, 10, 5, 3, 3, PAL.redMid);
    px(cx, 4, 7, 10, 3, PAL.redMid);
    px(cx, 6, 10, 6, 2, PAL.redDeep);
    px(cx, 8, 12, 2, 2, PAL.redDeep);
    px(cx, 5, 5, 2, 2, PAL.redHi);
    px(cx, 5, 5, 1, 1, '#ffffff');
  });

  makeSprite('ui_badge_mp', 'ui', 18, 18, (cx) => {
    cx.beginPath();
    cx.arc(9, 9, 8, 0, Math.PI * 2);
    cx.fillStyle = PAL.inkDeep;
    cx.fill();
    cx.beginPath();
    cx.arc(9, 9, 6.8, 0, Math.PI * 2);
    cx.fillStyle = PAL.goldBright;
    cx.fill();
    cx.beginPath();
    cx.arc(9, 9, 5, 0, Math.PI * 2);
    cx.fillStyle = PAL.blueDeep;
    cx.fill();
    // Glowing sapphire droplet
    px(cx, 8, 4, 2, 2, PAL.cyanHi);
    px(cx, 7, 6, 4, 5, PAL.blueBright);
    px(cx, 7, 9, 4, 3, PAL.blueMid);
    px(cx, 7, 6, 1, 2, '#ffffff');
  });

  makeSprite('ui_badge_tower_blue', 'ui', 16, 16, (cx) => {
    cx.beginPath();
    cx.arc(8, 8, 7.5, 0, Math.PI * 2);
    cx.fillStyle = PAL.inkDeep;
    cx.fill();
    cx.beginPath();
    cx.arc(8, 8, 6.2, 0, Math.PI * 2);
    cx.fillStyle = PAL.stoneHi;
    cx.fill();
    cx.beginPath();
    cx.arc(8, 8, 4.5, 0, Math.PI * 2);
    cx.fillStyle = PAL.blueDeep;
    cx.fill();
    px(cx, 6, 4, 4, 7, PAL.blueHi);
    px(cx, 5, 4, 6, 2, PAL.parchment);
  });

  makeSprite('ui_badge_tower_red', 'ui', 16, 16, (cx) => {
    cx.beginPath();
    cx.arc(8, 8, 7.5, 0, Math.PI * 2);
    cx.fillStyle = PAL.inkDeep;
    cx.fill();
    cx.beginPath();
    cx.arc(8, 8, 6.2, 0, Math.PI * 2);
    cx.fillStyle = PAL.stoneHi;
    cx.fill();
    cx.beginPath();
    cx.arc(8, 8, 4.5, 0, Math.PI * 2);
    cx.fillStyle = PAL.redDeep;
    cx.fill();
    px(cx, 6, 4, 4, 7, PAL.redHi);
    px(cx, 5, 4, 6, 2, PAL.parchment);
  });

  // Compact HUD Button Icons (16x16)
  makeSprite('ui_icon_shop', 'ui', 16, 16, (cx) => {
    px(cx, 2, 5, 12, 4, PAL.inkDeep);
    px(cx, 3, 6, 10, 2, PAL.goldBright);
    px(cx, 5, 9, 6, 4, PAL.inkDeep);
    px(cx, 6, 9, 4, 3, PAL.goldMid);
    px(cx, 3, 12, 10, 3, PAL.stoneLight);
    px(cx, 7, 1, 3, 4, PAL.stoneHi);
  });

  makeSprite('ui_icon_lock', 'ui', 16, 16, (cx) => {
    px(cx, 5, 2, 6, 6, PAL.inkDeep);
    px(cx, 6, 3, 4, 4, PAL.stoneHi);
    px(cx, 7, 4, 2, 3, PAL.inkDeep);
    px(cx, 3, 7, 10, 8, PAL.inkDeep);
    px(cx, 4, 8, 8, 6, PAL.goldBright);
    px(cx, 7, 10, 2, 3, PAL.inkDeep);
  });

  makeSprite('ui_icon_unlock', 'ui', 16, 16, (cx) => {
    px(cx, 7, 1, 6, 6, PAL.inkDeep);
    px(cx, 8, 2, 4, 4, PAL.stoneHi);
    px(cx, 9, 3, 2, 3, PAL.inkDeep);
    px(cx, 3, 7, 10, 8, PAL.inkDeep);
    px(cx, 4, 8, 8, 6, PAL.stoneLight);
    px(cx, 7, 10, 2, 3, PAL.inkDeep);
  });

  makeSprite('ui_icon_sound_on', 'ui', 16, 16, (cx) => {
    px(cx, 2, 6, 4, 4, PAL.goldShine);
    px(cx, 5, 4, 4, 8, PAL.goldMid);
    px(cx, 11, 5, 2, 6, PAL.cyanBright);
    px(cx, 13, 3, 2, 10, PAL.cyanHi);
  });

  makeSprite('ui_icon_sound_off', 'ui', 16, 16, (cx) => {
    px(cx, 2, 6, 4, 4, PAL.stoneLight);
    px(cx, 5, 4, 4, 8, PAL.stoneDark);
    px(cx, 10, 5, 2, 2, PAL.redBright);
    px(cx, 13, 5, 2, 2, PAL.redBright);
    px(cx, 11, 7, 3, 2, PAL.redBright);
    px(cx, 10, 9, 2, 2, PAL.redBright);
    px(cx, 13, 9, 2, 2, PAL.redBright);
  });

  makeSprite('ui_icon_pause', 'ui', 16, 16, (cx) => {
    px(cx, 3, 2, 4, 12, PAL.inkDeep);
    px(cx, 9, 2, 4, 12, PAL.inkDeep);
    px(cx, 4, 3, 2, 10, PAL.goldShine);
    px(cx, 10, 3, 2, 10, PAL.goldShine);
  });

  makeSprite('ui_icon_recall', 'ui', 16, 16, (cx) => {
    px(cx, 6, 1, 4, 14, PAL.inkDeep);
    px(cx, 4, 4, 8, 8, PAL.inkDeep);
    px(cx, 7, 2, 2, 12, PAL.blueBright);
    px(cx, 5, 5, 6, 6, PAL.cyanBright);
    px(cx, 7, 5, 2, 4, PAL.cyanHi);
  });

  makeSprite('ui_icon_controls', 'ui', 16, 16, (cx) => {
    px(cx, 1, 4, 14, 9, PAL.inkDeep);
    px(cx, 2, 5, 12, 7, PAL.stoneDark);
    px(cx, 4, 7, 2, 3, PAL.goldShine);
    px(cx, 3, 8, 4, 1, PAL.goldShine);
    px(cx, 10, 7, 2, 2, PAL.redBright);
    px(cx, 12, 8, 2, 2, PAL.jadeBright);
  });

  makeSprite('ui_icon_attack', 'ui', 16, 16, (cx) => {
    // Diagonal bronze-steel sword from bottom-left hilt to top-right blade tip
    for (let i = 0; i < 8; i++) {
      const bx = 5 + i;
      const by = 10 - i;
      px(cx, bx - 1, by - 1, 4, 4, PAL.inkDeep);
    }
    for (let i = 0; i < 8; i++) {
      const bx = 5 + i;
      const by = 10 - i;
      px(cx, bx, by, 2, 2, i > 4 ? PAL.goldShine : PAL.stoneHi);
    }
    // Crossguard & pommel
    px(cx, 3, 8, 5, 5, PAL.inkDeep);
    px(cx, 4, 9, 3, 3, PAL.goldBright);
    px(cx, 1, 12, 3, 3, PAL.redBright);
    // Crimson slash glint
    px(cx, 11, 2, 3, 2, PAL.redHi);
  });

  makeSprite('ui_icon_stop', 'ui', 16, 16, (cx) => {
    // Octagonal bronze-rimmed crimson halt emblem
    px(cx, 4, 1, 8, 14, PAL.inkDeep);
    px(cx, 1, 4, 14, 8, PAL.inkDeep);
    px(cx, 3, 3, 10, 10, PAL.inkDeep);
    px(cx, 5, 2, 6, 12, PAL.redMid);
    px(cx, 2, 5, 12, 6, PAL.redMid);
    px(cx, 4, 4, 8, 8, PAL.redBright);
    px(cx, 5, 4, 6, 2, PAL.redHi);
    // Crisp cream halt bar / palm sigil
    px(cx, 5, 6, 6, 4, PAL.parchment);
    px(cx, 6, 7, 4, 2, '#ffffff');
  });

  // Map Editor & Utility Icons (16x16)
  makeSprite('ui_icon_select', 'ui', 16, 16, (cx) => {
    // Crisp RPG pointer cursor
    px(cx, 3, 1, 2, 12, PAL.inkDeep);
    px(cx, 5, 2, 2, 10, PAL.inkDeep);
    px(cx, 7, 4, 2, 7, PAL.inkDeep);
    px(cx, 9, 6, 2, 5, PAL.inkDeep);
    px(cx, 11, 8, 2, 3, PAL.inkDeep);
    px(cx, 8, 11, 3, 4, PAL.inkDeep);
    px(cx, 4, 2, 1, 9, PAL.parchment);
    px(cx, 5, 3, 2, 7, PAL.goldShine);
    px(cx, 7, 5, 2, 4, PAL.goldBright);
    px(cx, 9, 7, 2, 2, PAL.goldMid);
    px(cx, 8, 10, 2, 4, PAL.goldBright);
  });

  makeSprite('ui_icon_brush', 'ui', 16, 16, (cx) => {
    // Diagonal wooden handle, gold ferrule & cyan-tipped bristles
    for (let i = 0; i < 6; i++) {
      px(cx, 8 + i - 1, 6 - i - 1, 4, 4, PAL.inkDeep);
    }
    for (let i = 0; i < 6; i++) {
      px(cx, 8 + i, 6 - i, 2, 2, i < 2 ? PAL.goldBright : PAL.barkLight);
    }
    px(cx, 3, 7, 6, 6, PAL.inkDeep);
    px(cx, 2, 10, 5, 5, PAL.inkDeep);
    px(cx, 4, 8, 4, 4, PAL.cyanBright);
    px(cx, 3, 11, 4, 3, PAL.cyanHi);
    px(cx, 3, 12, 2, 2, '#ffffff');
  });

  makeSprite('ui_icon_fill', 'ui', 16, 16, (cx) => {
    // Tilted silver-bronze paint bucket with pouring cyan paint
    px(cx, 4, 2, 8, 9, PAL.inkDeep);
    px(cx, 2, 5, 10, 6, PAL.inkDeep);
    px(cx, 5, 3, 6, 7, PAL.stoneLight);
    px(cx, 3, 6, 7, 4, PAL.stoneHi);
    px(cx, 5, 2, 6, 2, PAL.goldBright);
    // Pouring paint stream & drop
    px(cx, 11, 7, 3, 6, PAL.inkDeep);
    px(cx, 12, 8, 2, 4, PAL.cyanBright);
    px(cx, 11, 13, 3, 2, PAL.cyanHi);
  });

  makeSprite('ui_icon_eraser', 'ui', 16, 16, (cx) => {
    // Two-tone angled eraser block
    px(cx, 5, 2, 9, 8, PAL.inkDeep);
    px(cx, 2, 5, 9, 8, PAL.inkDeep);
    px(cx, 6, 3, 7, 5, PAL.redHi);
    px(cx, 7, 4, 5, 2, '#ffffff');
    px(cx, 3, 6, 6, 6, PAL.goldBright);
    px(cx, 4, 7, 4, 4, PAL.parchment);
    px(cx, 2, 13, 12, 2, PAL.stoneLight);
  });

  makeSprite('ui_icon_grid', 'ui', 16, 16, (cx) => {
    px(cx, 1, 1, 14, 14, PAL.inkDeep);
    px(cx, 2, 2, 12, 12, PAL.uiBgMid);
    // Outer frame + 2 vertical + 2 horizontal grid lines
    px(cx, 2, 2, 12, 1, PAL.goldBright);
    px(cx, 2, 13, 12, 1, PAL.goldMid);
    px(cx, 2, 2, 1, 12, PAL.goldBright);
    px(cx, 13, 2, 1, 12, PAL.goldMid);
    px(cx, 6, 3, 1, 10, PAL.bronzeLight);
    px(cx, 10, 3, 1, 10, PAL.bronzeLight);
    px(cx, 3, 6, 10, 1, PAL.bronzeLight);
    px(cx, 3, 10, 10, 1, PAL.bronzeLight);
  });

  makeSprite('ui_icon_layers', 'ui', 16, 16, (cx) => {
    // Three stacked isometric map plates
    px(cx, 2, 9, 12, 5, PAL.inkDeep);
    px(cx, 3, 10, 10, 3, PAL.bronzeMid);
    px(cx, 2, 5, 12, 5, PAL.inkDeep);
    px(cx, 3, 6, 10, 3, PAL.cyanBright);
    px(cx, 2, 1, 12, 5, PAL.inkDeep);
    px(cx, 3, 2, 10, 3, PAL.goldShine);
    px(cx, 4, 2, 6, 1, '#ffffff');
  });

  makeSprite('ui_icon_undo', 'ui', 16, 16, (cx) => {
    // Left-curved gold rewind arrow
    px(cx, 2, 4, 6, 6, PAL.inkDeep);
    px(cx, 6, 3, 8, 5, PAL.inkDeep);
    px(cx, 10, 7, 4, 6, PAL.inkDeep);
    px(cx, 5, 10, 8, 4, PAL.inkDeep);
    px(cx, 3, 6, 4, 2, PAL.goldShine);
    px(cx, 5, 4, 2, 6, PAL.goldBright);
    px(cx, 7, 4, 6, 3, PAL.goldBright);
    px(cx, 11, 7, 2, 5, PAL.goldMid);
    px(cx, 6, 11, 6, 2, PAL.goldMid);
  });

  makeSprite('ui_icon_redo', 'ui', 16, 16, (cx) => {
    // Right-curved gold forward arrow
    px(cx, 8, 4, 6, 6, PAL.inkDeep);
    px(cx, 2, 3, 8, 5, PAL.inkDeep);
    px(cx, 2, 7, 4, 6, PAL.inkDeep);
    px(cx, 3, 10, 8, 4, PAL.inkDeep);
    px(cx, 9, 6, 4, 2, PAL.goldShine);
    px(cx, 9, 4, 2, 6, PAL.goldBright);
    px(cx, 3, 4, 6, 3, PAL.goldBright);
    px(cx, 3, 7, 2, 5, PAL.goldMid);
    px(cx, 4, 11, 6, 2, PAL.goldMid);
  });

  makeSprite('ui_icon_zoom_in', 'ui', 16, 16, (cx) => {
    px(cx, 2, 1, 9, 9, PAL.inkDeep);
    px(cx, 3, 2, 7, 7, PAL.goldBright);
    px(cx, 4, 3, 5, 5, PAL.cyanDeep);
    px(cx, 6, 4, 1, 3, PAL.cyanHi);
    px(cx, 5, 5, 3, 1, PAL.cyanHi);
    px(cx, 9, 8, 6, 6, PAL.inkDeep);
    px(cx, 10, 9, 4, 4, PAL.bronzeMid);
    px(cx, 11, 10, 3, 3, PAL.goldMid);
  });

  makeSprite('ui_icon_zoom_out', 'ui', 16, 16, (cx) => {
    px(cx, 2, 1, 9, 9, PAL.inkDeep);
    px(cx, 3, 2, 7, 7, PAL.goldBright);
    px(cx, 4, 3, 5, 5, PAL.cyanDeep);
    px(cx, 5, 5, 3, 1, PAL.cyanHi);
    px(cx, 9, 8, 6, 6, PAL.inkDeep);
    px(cx, 10, 9, 4, 4, PAL.bronzeMid);
    px(cx, 11, 10, 3, 3, PAL.goldMid);
  });

  makeSprite('ui_icon_save', 'ui', 16, 16, (cx) => {
    // Classic 16-bit save diskette in bronze/navy/gold
    px(cx, 1, 1, 14, 14, PAL.inkDeep);
    px(cx, 2, 2, 12, 12, PAL.blueMid);
    px(cx, 4, 2, 7, 5, PAL.stoneHi);
    px(cx, 8, 3, 2, 3, PAL.inkDeep);
    px(cx, 4, 9, 8, 5, PAL.parchment);
    px(cx, 5, 10, 6, 1, PAL.goldMid);
    px(cx, 5, 12, 6, 1, PAL.stoneMid);
  });

  makeSprite('ui_icon_load', 'ui', 16, 16, (cx) => {
    // Open bronze-gold folder with parchment sheet
    px(cx, 1, 3, 7, 3, PAL.inkDeep);
    px(cx, 1, 5, 14, 9, PAL.inkDeep);
    px(cx, 2, 4, 5, 2, PAL.goldMid);
    px(cx, 3, 5, 10, 3, PAL.parchment);
    px(cx, 2, 7, 12, 6, PAL.goldBright);
    px(cx, 3, 8, 10, 4, PAL.goldMid);
    px(cx, 3, 8, 10, 1, PAL.goldShine);
  });

  makeSprite('ui_icon_play', 'ui', 16, 16, (cx) => {
    // Emerald & gold play triangle
    px(cx, 3, 1, 4, 14, PAL.inkDeep);
    px(cx, 7, 3, 4, 10, PAL.inkDeep);
    px(cx, 11, 5, 3, 6, PAL.inkDeep);
    px(cx, 4, 2, 2, 12, PAL.jadeBright);
    px(cx, 6, 3, 2, 10, PAL.jadeBright);
    px(cx, 8, 4, 2, 8, PAL.jadeHi);
    px(cx, 10, 6, 2, 4, PAL.goldShine);
    px(cx, 12, 7, 1, 2, '#ffffff');
  });

  makeSprite('ui_icon_trash', 'ui', 16, 16, (cx) => {
    px(cx, 5, 1, 6, 3, PAL.inkDeep);
    px(cx, 2, 3, 12, 3, PAL.inkDeep);
    px(cx, 3, 5, 10, 10, PAL.inkDeep);
    px(cx, 6, 2, 4, 1, PAL.stoneHi);
    px(cx, 3, 4, 10, 1, PAL.stoneHi);
    px(cx, 4, 6, 8, 8, PAL.stoneMid);
    px(cx, 5, 7, 2, 6, PAL.stoneDark);
    px(cx, 9, 7, 2, 6, PAL.stoneDark);
  });

  makeSprite('ui_icon_eye', 'ui', 16, 16, (cx) => {
    px(cx, 3, 4, 10, 8, PAL.inkDeep);
    px(cx, 1, 6, 14, 4, PAL.inkDeep);
    px(cx, 4, 5, 8, 6, PAL.parchment);
    px(cx, 2, 7, 12, 2, PAL.parchment);
    px(cx, 6, 6, 4, 4, PAL.cyanBright);
    px(cx, 7, 7, 2, 2, PAL.inkDeep);
    px(cx, 7, 6, 1, 1, '#ffffff');
  });

  makeSprite('ui_icon_mirror', 'ui', 16, 16, (cx) => {
    // Vertical gold symmetry axis with mirrored blue & red chevrons
    px(cx, 7, 1, 2, 14, PAL.inkDeep);
    px(cx, 7, 2, 2, 12, PAL.goldShine);
    px(cx, 1, 4, 5, 8, PAL.inkDeep);
    px(cx, 2, 5, 3, 6, PAL.blueBright);
    px(cx, 3, 6, 2, 4, PAL.blueHi);
    px(cx, 10, 4, 5, 8, PAL.inkDeep);
    px(cx, 11, 5, 3, 6, PAL.redBright);
    px(cx, 11, 6, 2, 4, PAL.redHi);
  });

  makeSprite('ui_icon_path', 'ui', 16, 16, (cx) => {
    // Curved lane route with two gold waypoints
    px(cx, 2, 10, 5, 5, PAL.inkDeep);
    px(cx, 3, 11, 3, 3, PAL.blueBright);
    px(cx, 9, 1, 5, 5, PAL.inkDeep);
    px(cx, 10, 2, 3, 3, PAL.redBright);
    px(cx, 5, 8, 3, 3, PAL.goldShine);
    px(cx, 7, 6, 3, 3, PAL.goldBright);
    px(cx, 9, 5, 2, 2, PAL.goldShine);
  });

  makeSprite('ui_icon_settings', 'ui', 16, 16, (cx) => {
    px(cx, 6, 1, 4, 14, PAL.inkDeep);
    px(cx, 1, 6, 14, 4, PAL.inkDeep);
    px(cx, 3, 3, 10, 10, PAL.inkDeep);
    px(cx, 7, 2, 2, 12, PAL.goldBright);
    px(cx, 2, 7, 12, 2, PAL.goldBright);
    px(cx, 4, 4, 8, 8, PAL.stoneHi);
    px(cx, 6, 6, 4, 4, PAL.inkDeep);
    px(cx, 7, 7, 2, 2, PAL.goldShine);
  });

  makeSprite('ui_icon_map', 'ui', 16, 16, (cx) => {
    // Folded parchment battlefield map with blue-to-red diagonal lane
    px(cx, 1, 2, 14, 12, PAL.inkDeep);
    px(cx, 2, 3, 12, 10, PAL.parchment);
    px(cx, 6, 3, 1, 10, PAL.bronzeLight);
    px(cx, 10, 3, 1, 10, PAL.bronzeLight);
    px(cx, 3, 10, 3, 2, PAL.blueBright);
    px(cx, 6, 8, 4, 2, PAL.earthMid);
    px(cx, 10, 4, 3, 3, PAL.redBright);
  });

  makeSprite('ui_icon_flag', 'ui', 16, 16, (cx) => {
    // Gold pennant staff + crimson banner
    px(cx, 3, 1, 3, 14, PAL.inkDeep);
    px(cx, 5, 2, 9, 7, PAL.inkDeep);
    px(cx, 4, 2, 1, 12, PAL.goldShine);
    px(cx, 5, 3, 7, 5, PAL.redBright);
    px(cx, 6, 4, 5, 2, PAL.goldBright);
  });

  makeSprite('ui_icon_github', 'ui', 16, 16, (cx) => {
    // GitHub Octocat emblem inside dark circular crest
    px(cx, 2, 1, 12, 14, PAL.inkDeep);
    px(cx, 1, 2, 14, 12, PAL.inkDeep);
    px(cx, 3, 2, 10, 12, '#241926');
    px(cx, 2, 3, 12, 10, '#241926');
    // Cat ears
    px(cx, 4, 3, 2, 2, '#ffffff');
    px(cx, 10, 3, 2, 2, '#ffffff');
    // Head
    px(cx, 4, 5, 8, 4, '#ffffff');
    px(cx, 3, 6, 10, 2, '#ffffff');
    // Torso & legs
    px(cx, 5, 9, 6, 5, PAL.parchment);
    px(cx, 7, 13, 2, 1, '#241926');
    // Tail curl
    px(cx, 3, 10, 2, 2, PAL.parchment);
    px(cx, 2, 9, 2, 2, PAL.parchment);
  });

  makeSprite('ui_icon_discord', 'ui', 16, 16, (cx) => {
    // Discordlyde crest inside blurple rounded badge
    px(cx, 2, 1, 12, 14, PAL.inkDeep);
    px(cx, 1, 2, 14, 12, PAL.inkDeep);
    px(cx, 2, 2, 12, 12, '#5865f2');
    px(cx, 2, 12, 12, 2, '#4752c4');
    // Ears / top shoulders
    px(cx, 4, 4, 2, 1, '#ffffff');
    px(cx, 10, 4, 2, 1, '#ffffff');
    // Main visor face
    px(cx, 3, 5, 10, 5, '#ffffff');
    px(cx, 4, 9, 8, 1, PAL.parchment);
    // Lower controller handles
    px(cx, 3, 10, 3, 2, '#ffffff');
    px(cx, 10, 10, 3, 2, '#ffffff');
    // Blurple eyes
    px(cx, 5, 6, 2, 2, '#4752c4');
    px(cx, 9, 6, 2, 2, '#4752c4');
  });

  // Default Page Favicon Emblem (32x32)
  makeSprite('ui_favicon', 'ui', 32, 32, (cx) => {
    // Rounded-corner dark obsidian crest
    px(cx, 2, 0, 28, 32, PAL.inkDeep);
    px(cx, 0, 2, 32, 28, PAL.inkDeep);
    px(cx, 1, 1, 30, 30, PAL.inkDeep);
    // Beveled antique gold outer frame
    px(cx, 2, 2, 28, 28, PAL.goldMid);
    px(cx, 3, 2, 26, 2, PAL.goldShine);
    px(cx, 2, 3, 2, 26, PAL.goldShine);
    px(cx, 3, 28, 26, 2, PAL.goldDeep);
    px(cx, 28, 3, 2, 26, PAL.goldDeep);
    // Corner rivets
    px(cx, 3, 3, 2, 2, PAL.goldBright);
    px(cx, 27, 3, 2, 2, PAL.goldBright);
    px(cx, 3, 27, 2, 2, PAL.goldBright);
    px(cx, 27, 27, 2, 2, PAL.goldBright);
    // Deep twilight plum interior
    px(cx, 4, 4, 24, 24, PAL.uiBgDeep);
    px(cx, 4, 4, 24, 12, PAL.uiBgMid);
    // Diagonal lane stones + Blue & Red faction corners
    for (let i = 0; i < 6; i++) {
      px(cx, 6 + i * 3, 21 - i * 3, 5, 5, PAL.stoneDark);
      px(cx, 7 + i * 3, 22 - i * 3, 3, 3, PAL.stoneMid);
    }
    px(cx, 4, 20, 8, 8, PAL.blueDark);
    px(cx, 5, 22, 5, 5, PAL.blueBright);
    px(cx, 6, 23, 2, 2, PAL.blueHi);
    px(cx, 20, 4, 8, 8, PAL.redDark);
    px(cx, 22, 5, 5, 5, PAL.redBright);
    px(cx, 23, 6, 2, 2, PAL.redHi);
    // Bold central Olympian golden thunderbolt
    px(cx, 14, 5, 9, 8, PAL.inkDeep);
    px(cx, 9, 11, 12, 7, PAL.inkDeep);
    px(cx, 12, 16, 9, 11, PAL.inkDeep);
    px(cx, 15, 6, 7, 6, PAL.goldBright);
    px(cx, 10, 12, 10, 5, PAL.goldShine);
    px(cx, 13, 17, 7, 8, PAL.goldBright);
    px(cx, 16, 7, 3, 4, PAL.goldShine);
    px(cx, 12, 13, 5, 3, '#ffffff');
    px(cx, 14, 18, 3, 5, PAL.goldShine);
  });

  // Hero Buff & Status Icons (16x16)
  makeSprite('ui_buff_might', 'ui', 16, 16, (cx) => {
    // Golden Nemean star/crest
    px(cx, 6, 1, 4, 14, PAL.inkDeep);
    px(cx, 1, 6, 14, 4, PAL.inkDeep);
    px(cx, 3, 3, 10, 10, PAL.inkDeep);
    px(cx, 7, 2, 2, 12, PAL.goldBright);
    px(cx, 2, 7, 12, 2, PAL.goldBright);
    px(cx, 4, 4, 8, 8, PAL.orangeMid);
    px(cx, 5, 5, 6, 6, PAL.goldBright);
    px(cx, 6, 6, 4, 4, PAL.goldShine);
    px(cx, 7, 7, 2, 2, '#ffffff');
  });

  makeSprite('ui_buff_shield', 'ui', 16, 16, (cx) => {
    // Golden Lion's Hide heater shield
    px(cx, 2, 1, 12, 9, PAL.inkDeep);
    px(cx, 4, 10, 8, 3, PAL.inkDeep);
    px(cx, 6, 13, 4, 2, PAL.inkDeep);
    px(cx, 3, 2, 10, 7, PAL.goldBright);
    px(cx, 5, 9, 6, 3, PAL.goldMid);
    px(cx, 7, 12, 2, 2, PAL.goldDeep);
    px(cx, 5, 4, 6, 5, PAL.goldShine);
    px(cx, 6, 5, 3, 3, '#ffffff');
  });

  makeSprite('ui_buff_speed', 'ui', 16, 16, (cx) => {
    // Cyan/gold wind wing swiftness icon
    px(cx, 2, 4, 12, 8, PAL.inkDeep);
    px(cx, 3, 5, 9, 2, PAL.cyanHi);
    px(cx, 5, 7, 8, 2, PAL.cyanBright);
    px(cx, 2, 9, 9, 2, PAL.goldShine);
    px(cx, 10, 3, 4, 4, PAL.goldBright);
    px(cx, 11, 4, 2, 2, '#ffffff');
  });

  makeSprite('ui_buff_stack', 'ui', 16, 16, (cx) => {
    // Glowing amber-emerald diamond sigil for hero passives/charges
    px(cx, 6, 1, 4, 14, PAL.inkDeep);
    px(cx, 1, 6, 14, 4, PAL.inkDeep);
    px(cx, 3, 3, 10, 10, PAL.inkDeep);
    px(cx, 7, 2, 2, 12, PAL.goldBright);
    px(cx, 2, 7, 12, 2, PAL.goldBright);
    px(cx, 4, 4, 8, 8, PAL.jadeBright);
    px(cx, 6, 6, 4, 4, PAL.goldShine);
  });

  makeSprite('ui_status_stun', 'ui', 16, 16, (cx) => {
    // Crackling yellow-white stun bolt
    px(cx, 7, 1, 6, 6, PAL.inkDeep);
    px(cx, 4, 6, 8, 5, PAL.inkDeep);
    px(cx, 5, 10, 6, 5, PAL.inkDeep);
    px(cx, 8, 2, 4, 4, PAL.goldBright);
    px(cx, 5, 7, 6, 3, PAL.goldShine);
    px(cx, 6, 11, 3, 3, PAL.goldBright);
    px(cx, 7, 7, 2, 2, '#ffffff');
  });

  makeSprite('ui_status_root', 'ui', 16, 16, (cx) => {
    // Thorny vine snare
    px(cx, 2, 3, 12, 10, PAL.inkDeep);
    px(cx, 3, 4, 10, 2, PAL.jadeBright);
    px(cx, 3, 10, 10, 2, PAL.jadeMid);
    px(cx, 3, 4, 2, 8, PAL.jadeBright);
    px(cx, 11, 4, 2, 8, PAL.jadeDeep);
    px(cx, 6, 6, 4, 4, PAL.redBright);
    px(cx, 7, 7, 2, 2, PAL.goldShine);
  });

  makeSprite('ui_status_slow', 'ui', 16, 16, (cx) => {
    // Icy sapphire frost drop
    px(cx, 6, 1, 4, 4, PAL.inkDeep);
    px(cx, 4, 5, 8, 6, PAL.inkDeep);
    px(cx, 3, 8, 10, 6, PAL.inkDeep);
    px(cx, 7, 2, 2, 4, PAL.cyanHi);
    px(cx, 5, 6, 6, 5, PAL.blueBright);
    px(cx, 4, 9, 8, 4, PAL.cyanBright);
    px(cx, 6, 8, 2, 3, '#ffffff');
  });

  makeSprite('ui_status_poison', 'ui', 16, 16, (cx) => {
    // Toxic violet-emerald venom drop
    px(cx, 6, 1, 4, 4, PAL.inkDeep);
    px(cx, 4, 5, 8, 6, PAL.inkDeep);
    px(cx, 3, 8, 10, 6, PAL.inkDeep);
    px(cx, 7, 2, 2, 4, PAL.jadeHi);
    px(cx, 5, 6, 6, 5, PAL.purpBright);
    px(cx, 4, 9, 8, 4, PAL.jadeBright);
    px(cx, 6, 9, 2, 2, PAL.purpHi);
  });

  // Single Lane thumbnail & menu background artwork (330x184)
  makeSprite('ui_single_lane', 'ui', 330, 184, (cx) => {
    px(cx, 0, 0, 330, 184, PAL.uiBgDeep);
    px(cx, 0, 0, 165, 184, PAL.grassMid);
    px(cx, 165, 0, 165, 184, '#3d2236');
  });

  return metas;
}

function loadGeneratedImageIntoCache(key: string, dataUrl: string): void {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return;
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const cx = cv.getContext('2d')!;
    cx.imageSmoothingEnabled = false;
    cx.drawImage(img, 0, 0);
    ASSET_CACHE[key] = cv;
    DATA_URL_CACHE[key] = dataUrl;
    syncCssUiSprites();
    notifySpritesUpdated();
  };
  img.src = dataUrl;
}

// Inject generated 9-slice RPG borders and bar textures into CSS custom properties
// so HTML menus/HUD share the exact same pixel palette and any `sprites:update` overrides.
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
  DATA_URL_CACHE[key] = sp.toDataURL();
  return DATA_URL_CACHE[key];
}

let initialized = false;

/**
 * Generates all procedural sprites synchronously into ASSET_CACHE, then asynchronously
 * overlays any custom pixel edits baked into `generatedSprites.ts` via `npm run sprites:update`.
 */
export function ensureSpritesInitialized(): void {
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
    }
  );

  // Overlay any assets updated via `npm run sprites:update`
  for (const [key, entry] of Object.entries(GENERATED_SPRITES)) {
    if (entry && entry.dataUrl) {
      DATA_URL_CACHE[key] = entry.dataUrl;
      loadGeneratedImageIntoCache(key, entry.dataUrl);
    }
  }

  syncCssUiSprites();
}

export function getSpriteDataUrl(key: string): string {
  ensureSpritesInitialized();
  return getSpriteDataUrlRaw(key);
}
