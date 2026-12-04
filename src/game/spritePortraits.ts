import { PAL } from './palette';
import type { SpriteCanvasContextLike } from './sprites';
import { HeroId } from './types';

function px(cx: SpriteCanvasContextLike, x: number, y: number, w: number, h: number, color: string) {
  cx.fillStyle = color;
  cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawRoundedHead(
  cx: SpriteCanvasContextLike,
  ox: number,
  oy: number,
  w: number,
  h: number,
  outline: string,
  base: string,
  hi: string,
  shadow: string
) {
  // Stepped 16-bit portrait skull & tapered jawline
  px(cx, ox + 3, oy, w - 6, h, outline);
  px(cx, ox + 1, oy + 2, w - 2, h - 6, outline);
  px(cx, ox, oy + 5, w, h - 12, outline);

  px(cx, ox + 4, oy + 2, w - 8, h - 4, base);
  px(cx, ox + 2, oy + 4, w - 4, h - 9, base);
  // Jawline shadow
  px(cx, ox + 4, oy + h - 7, w - 8, 4, shadow);
  px(cx, ox + 2, oy + 12, 3, h - 18, shadow);
  px(cx, ox + w - 5, oy + 12, 3, h - 18, shadow);
  // Forehead & cheekbone highlight
  px(cx, ox + 5, oy + 4, w - 12, 8, hi);
  px(cx, ox + 4, oy + 14, 5, 5, hi);
  px(cx, ox + w - 10, oy + 14, 4, 5, hi);
}

export function drawHeroPortrait(cx: SpriteCanvasContextLike, heroId: HeroId): void {
  // Frame & classic atmospheric background
  const bgMap: Record<HeroId, [string, string, string]> = {
    heracles: ['#4d2219', '#7d3924', '#a8532e'],
    artemis: ['#183c2b', '#265c3e', '#3a7d52'],
    hades: ['#211433', '#361f54', '#522f7d'],
    dionysus: ['#33193d', '#54295e', '#783c7d'],
  };
  const [bgTop, bgMid, bgBot] = bgMap[heroId];

  px(cx, 0, 0, 64, 64, PAL.ink);
  px(cx, 2, 2, 60, 60, PAL.bronzeDark);
  px(cx, 3, 3, 58, 58, PAL.goldMid);
  px(cx, 4, 4, 56, 56, PAL.ink);
  // Layered sky backdrop inside portrait
  px(cx, 5, 5, 54, 18, bgTop);
  px(cx, 5, 23, 54, 18, bgMid);
  px(cx, 5, 41, 54, 18, bgBot);
  // Subtle dithered horizon glow
  for (let x = 6; x < 58; x += 4) {
    px(cx, x, 22, 2, 1, bgMid);
    px(cx, x + 2, 40, 2, 1, bgBot);
  }

  if (heroId === 'heracles') {
    // Sunlit torch aura behind shoulder
    px(cx, 10, 12, 44, 34, '#8f4426');
    // Broad shoulders & Nemean lion pelt mantle
    px(cx, 7, 42, 50, 17, PAL.ink);
    px(cx, 9, 44, 46, 15, PAL.bronzeMid);
    px(cx, 12, 45, 22, 14, PAL.goldMid);
    // Lion pelt jaw & fangs on left shoulder
    px(cx, 6, 33, 20, 22, PAL.ink);
    px(cx, 8, 35, 16, 18, PAL.goldMid);
    px(cx, 9, 36, 12, 10, PAL.goldBright);
    px(cx, 11, 37, 6, 4, PAL.goldShine);
    px(cx, 10, 46, 3, 5, PAL.parchment);
    px(cx, 15, 47, 3, 4, PAL.parchment);
    px(cx, 11, 41, 3, 2, PAL.redMid);
    // Right bronze chest strap & red cape clasp
    px(cx, 38, 43, 14, 16, PAL.redDark);
    px(cx, 40, 44, 10, 15, PAL.redMid);
    px(cx, 39, 46, 4, 4, PAL.goldBright);
    // Thick heroic neck
    px(cx, 25, 36, 14, 11, PAL.ink);
    px(cx, 26, 37, 12, 10, PAL.skinShadow);
    px(cx, 28, 37, 8, 7, PAL.skinMid);

    // Sculpted face
    drawRoundedHead(cx, 20, 12, 24, 28, PAL.ink, PAL.skinMid, PAL.skinLight, PAL.skinShadow);

    // Golden laurel/headband & thick chestnut hair
    px(cx, 18, 9, 28, 10, PAL.ink);
    px(cx, 20, 10, 24, 7, PAL.barkDark);
    px(cx, 22, 10, 14, 4, PAL.barkMid);
    px(cx, 18, 15, 28, 4, PAL.goldMid);
    px(cx, 20, 15, 24, 2, PAL.goldBright);
    // Sideburns
    px(cx, 19, 17, 4, 12, PAL.barkDark);
    px(cx, 41, 17, 4, 12, PAL.barkDark);

    // Expressive fierce brows & eyes
    px(cx, 23, 21, 7, 2, PAL.barkDeep);
    px(cx, 34, 21, 7, 2, PAL.barkDeep);
    px(cx, 24, 23, 5, 4, PAL.ink);
    px(cx, 35, 23, 5, 4, PAL.ink);
    px(cx, 25, 24, 3, 2, PAL.parchment);
    px(cx, 36, 24, 3, 2, PAL.parchment);
    px(cx, 26, 24, 2, 2, PAL.barkMid);
    px(cx, 37, 24, 2, 2, PAL.barkMid);
    // Nose bridge
    px(cx, 31, 24, 2, 6, PAL.skinShadow);
    px(cx, 30, 28, 4, 2, PAL.skinLight);

    // Thick warrior beard & determined grin
    px(cx, 20, 30, 24, 11, PAL.ink);
    px(cx, 21, 31, 22, 9, PAL.barkDark);
    px(cx, 23, 32, 18, 6, PAL.barkMid);
    px(cx, 28, 32, 8, 2, PAL.parchment); // fierce grin
    px(cx, 26, 36, 12, 3, PAL.barkLight);
  } else if (heroId === 'artemis') {
    // Moonlit stars
    px(cx, 11, 10, 2, 2, PAL.cyanHi);
    px(cx, 50, 14, 2, 2, PAL.cyanHi);
    px(cx, 14, 28, 1, 1, PAL.jadeHi);

    // Emerald ranger hood & cloak shoulders
    px(cx, 10, 42, 44, 17, PAL.ink);
    px(cx, 12, 44, 40, 15, PAL.jadeDeep);
    px(cx, 15, 45, 34, 14, PAL.jadeMid);
    px(cx, 20, 46, 24, 13, PAL.jadeBright);
    // Quiver strap & moon brooch
    px(cx, 16, 44, 6, 15, PAL.barkMid);
    px(cx, 40, 44, 6, 15, PAL.barkMid);
    px(cx, 29, 47, 6, 6, PAL.ink);
    px(cx, 30, 48, 4, 4, PAL.cyanBright);
    px(cx, 31, 49, 2, 2, PAL.cyanHi);

    // Slender neck
    px(cx, 27, 36, 10, 11, PAL.ink);
    px(cx, 28, 37, 8, 9, PAL.skinShadow);
    px(cx, 29, 37, 6, 6, PAL.skinLight);

    // Braided copper-auburn hair behind shoulders
    px(cx, 15, 16, 10, 30, PAL.ink);
    px(cx, 41, 16, 8, 28, PAL.ink);
    px(cx, 16, 18, 8, 26, PAL.earthDark);
    px(cx, 42, 18, 6, 24, PAL.earthDark);
    px(cx, 17, 20, 5, 20, PAL.earthMid);

    // Sculpted face
    drawRoundedHead(cx, 21, 13, 22, 26, PAL.ink, PAL.skinLight, PAL.skinHi, PAL.skinMid);

    // Flowing auburn bangs & side locks
    px(cx, 19, 9, 26, 10, PAL.ink);
    px(cx, 21, 10, 22, 8, PAL.earthDark);
    px(cx, 22, 11, 16, 5, PAL.earthMid);
    px(cx, 24, 12, 9, 3, PAL.earthLight);
    px(cx, 20, 16, 4, 14, PAL.earthMid);
    px(cx, 40, 16, 4, 14, PAL.earthMid);

    // Silver crescent moon circlet
    px(cx, 20, 13, 24, 3, PAL.stoneHi);
    px(cx, 29, 8, 6, 6, PAL.ink);
    px(cx, 30, 9, 4, 4, PAL.cyanBright);
    px(cx, 31, 9, 2, 3, PAL.cyanHi);

    // Sharp hunter eyes & lashes
    px(cx, 24, 22, 5, 2, PAL.barkDark);
    px(cx, 35, 22, 5, 2, PAL.barkDark);
    px(cx, 24, 24, 5, 4, PAL.ink);
    px(cx, 35, 24, 5, 4, PAL.ink);
    px(cx, 25, 25, 3, 3, PAL.jadeHi);
    px(cx, 36, 25, 3, 3, PAL.jadeHi);
    px(cx, 26, 25, 1, 1, '#ffffff');
    px(cx, 37, 25, 1, 1, '#ffffff');
    // Delicate nose & serene mouth
    px(cx, 31, 26, 2, 4, PAL.skinShadow);
    px(cx, 29, 33, 6, 2, '#b86c5c');
    px(cx, 30, 33, 4, 1, '#d98875');
  } else if (heroId === 'hades') {
    // Spectral wisps in Tartarus background
    px(cx, 10, 16, 3, 8, PAL.purpBright);
    px(cx, 50, 20, 3, 9, PAL.purpBright);

    // Spiked obsidian-steel pauldrons & royal underworld mantle
    px(cx, 6, 41, 52, 18, PAL.ink);
    px(cx, 8, 43, 48, 16, PAL.purpDeep);
    px(cx, 14, 44, 36, 15, PAL.purpDark);
    px(cx, 6, 38, 16, 14, PAL.stoneDeep);
    px(cx, 42, 38, 16, 14, PAL.stoneDeep);
    px(cx, 8, 39, 12, 5, PAL.stoneLight);
    px(cx, 44, 39, 12, 5, PAL.stoneLight);
    px(cx, 27, 46, 10, 10, PAL.purpMid);
    px(cx, 30, 48, 4, 6, PAL.purpHi);

    // Neck & high collar
    px(cx, 22, 35, 20, 12, PAL.ink);
    px(cx, 26, 36, 12, 10, '#a696aa');

    // Pale chiseled face
    drawRoundedHead(cx, 20, 13, 24, 27, PAL.ink, '#cbb8cc', '#e5d9e6', '#9d89a3');

    // Horned iron & obsidian crown
    px(cx, 13, 6, 7, 13, PAL.ink);
    px(cx, 44, 6, 7, 13, PAL.ink);
    px(cx, 14, 7, 5, 11, PAL.stoneMid);
    px(cx, 45, 7, 5, 11, PAL.stoneMid);
    px(cx, 15, 7, 2, 8, PAL.stoneHi);
    px(cx, 46, 7, 2, 8, PAL.stoneHi);
    px(cx, 19, 11, 26, 8, PAL.ink);
    px(cx, 21, 12, 22, 6, PAL.stoneDeep);
    px(cx, 22, 13, 20, 3, PAL.stoneMid);
    // Amethyst crown gem
    px(cx, 29, 9, 6, 7, PAL.ink);
    px(cx, 30, 10, 4, 5, PAL.purpBright);
    px(cx, 31, 11, 2, 3, PAL.purpHi);

    // Glowing amethyst eyes & gaunt brow
    px(cx, 23, 22, 6, 2, PAL.purpDeep);
    px(cx, 35, 22, 6, 2, PAL.purpDeep);
    px(cx, 24, 24, 5, 4, PAL.ink);
    px(cx, 35, 24, 5, 4, PAL.ink);
    px(cx, 25, 25, 3, 2, PAL.purpBright);
    px(cx, 36, 25, 3, 2, PAL.purpBright);
    px(cx, 26, 25, 1, 1, PAL.purpHi);
    px(cx, 37, 25, 1, 1, PAL.purpHi);
    // Sharp nose & stern mouth
    px(cx, 31, 25, 2, 5, '#9d89a3');
    px(cx, 28, 34, 8, 2, PAL.purpDark);
  } else {
    // Dionysus — warm dusk vineyard backdrop
    px(cx, 9, 42, 46, 17, PAL.ink);
    px(cx, 11, 44, 42, 15, PAL.purpDark);
    px(cx, 15, 45, 34, 14, PAL.purpMid);
    // Leopard pelt draped diagonally across shoulder
    px(cx, 10, 42, 24, 17, PAL.ink);
    px(cx, 12, 44, 20, 15, PAL.goldMid);
    px(cx, 14, 45, 14, 10, PAL.goldBright);
    px(cx, 14, 47, 3, 3, PAL.barkDeep);
    px(cx, 22, 51, 3, 3, PAL.barkDeep);
    px(cx, 18, 54, 3, 3, PAL.barkDeep);
    // Gold shoulder pin
    px(cx, 41, 46, 5, 5, PAL.goldBright);

    // Neck
    px(cx, 26, 36, 12, 10, PAL.ink);
    px(cx, 27, 37, 10, 9, PAL.skinShadow);
    px(cx, 28, 37, 8, 6, PAL.skinMid);

    // Sculpted face
    drawRoundedHead(cx, 20, 13, 24, 27, PAL.ink, PAL.skinMid, PAL.skinLight, PAL.skinShadow);

    // Tousled dark curls + Ivy & Grape crown wreath
    px(cx, 18, 8, 28, 11, PAL.ink);
    px(cx, 19, 9, 26, 8, PAL.barkDeep);
    px(cx, 21, 10, 18, 5, PAL.barkDark);
    px(cx, 17, 16, 4, 11, PAL.barkDeep);
    px(cx, 43, 16, 4, 11, PAL.barkDeep);

    // Ivy leaves across brow
    px(cx, 17, 12, 30, 5, PAL.ink);
    px(cx, 18, 13, 28, 3, PAL.leafMid);
    px(cx, 21, 12, 6, 4, PAL.leafBright);
    px(cx, 30, 11, 5, 4, PAL.leafSun);
    px(cx, 38, 12, 6, 4, PAL.leafBright);
    // Hanging purple grape clusters by temples
    px(cx, 15, 16, 5, 7, PAL.ink);
    px(cx, 44, 16, 5, 7, PAL.ink);
    px(cx, 16, 17, 3, 5, PAL.purpBright);
    px(cx, 45, 17, 3, 5, PAL.purpBright);
    px(cx, 16, 18, 2, 2, PAL.purpHi);
    px(cx, 45, 18, 2, 2, PAL.purpHi);

    // Warm charismatic eyes & smirk
    px(cx, 24, 21, 5, 2, PAL.barkDeep);
    px(cx, 35, 21, 5, 2, PAL.barkDeep);
    px(cx, 24, 23, 5, 4, PAL.ink);
    px(cx, 35, 23, 5, 4, PAL.ink);
    px(cx, 25, 24, 3, 2, PAL.parchment);
    px(cx, 36, 24, 3, 2, PAL.parchment);
    px(cx, 26, 24, 2, 2, PAL.purpDark);
    px(cx, 37, 24, 2, 2, PAL.purpDark);
    px(cx, 31, 25, 2, 5, PAL.skinShadow);
    px(cx, 27, 33, 9, 2, '#9e4e44');
    px(cx, 34, 32, 3, 2, '#9e4e44');
    px(cx, 29, 33, 5, 1, PAL.parchment);
  }

  // Ornate brass corner rivets on portrait frame
  [
    [1, 1],
    [58, 1],
    [1, 58],
    [58, 58],
  ].forEach(([rx, ry]) => {
    px(cx, rx, ry, 5, 5, PAL.ink);
    px(cx, rx + 1, ry + 1, 3, 3, PAL.goldBright);
    px(cx, rx + 1, ry + 1, 1, 1, PAL.goldShine);
  });
}
