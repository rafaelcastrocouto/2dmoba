import { PAL } from './palette';
import type { SpriteCanvasContextLike } from './sprites';

function px(cx: SpriteCanvasContextLike, x: number, y: number, w: number, h: number, color: string) {
  cx.fillStyle = color;
  cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawStructureSprites(
  makeSprite: (
    key: string,
    category: 'Structures & Creeps',
    w: number,
    h: number,
    drawFn: (cx: SpriteCanvasContextLike, w: number, h: number) => void
  ) => void
): void {
  // 1. Isometric Tiered Stone Fountains (96x96)
  (['blue', 'red'] as const).forEach((team) => {
    makeSprite('fountain' + team, 'Structures & Creeps', 96, 96, (cx) => {
      const waterDeep = team === 'blue' ? PAL.blueDark : PAL.redDark;
      const waterMid = team === 'blue' ? PAL.blueMid : PAL.redMid;
      const waterHi = team === 'blue' ? PAL.blueHi : PAL.redHi;

      // Ground shadow
      cx.fillStyle = 'rgba(0,0,0,0.34)';
      cx.beginPath();
      cx.ellipse(48, 56, 44, 28, 0, 0, Math.PI * 2);
      cx.fill();

      // Stone outer rim (isometric oval basin)
      cx.fillStyle = PAL.ink;
      cx.beginPath();
      cx.ellipse(48, 52, 42, 27, 0, 0, Math.PI * 2);
      cx.fill();
      cx.fillStyle = PAL.stoneDark;
      cx.beginPath();
      cx.ellipse(48, 53, 39, 24, 0, 0, Math.PI * 2);
      cx.fill();
      cx.fillStyle = PAL.stoneLight;
      cx.beginPath();
      cx.ellipse(48, 48, 39, 23, 0, 0, Math.PI * 2);
      cx.fill();
      cx.fillStyle = PAL.stoneHi;
      cx.beginPath();
      cx.ellipse(48, 46, 36, 20, 0, 0, Math.PI * 2);
      cx.fill();

      // Glowing mystical water pool
      cx.fillStyle = waterDeep;
      cx.beginPath();
      cx.ellipse(48, 47, 31, 17, 0, 0, Math.PI * 2);
      cx.fill();
      cx.fillStyle = waterMid;
      cx.beginPath();
      cx.ellipse(48, 48, 28, 14, 0, 0, Math.PI * 2);
      cx.fill();
      cx.fillStyle = waterHi;
      cx.beginPath();
      cx.ellipse(44, 46, 15, 7, 0, 0, Math.PI * 2);
      cx.fill();

      // Central sculpted fountain obelisk & upper bowl
      px(cx, 41, 24, 14, 25, PAL.ink);
      px(cx, 42, 25, 12, 23, PAL.stoneMid);
      px(cx, 43, 25, 6, 22, PAL.stoneHi);
      px(cx, 37, 29, 22, 6, PAL.ink);
      px(cx, 38, 30, 20, 4, PAL.stoneLight);
      px(cx, 40, 28, 16, 2, waterHi);
      // Water jets cascading down
      px(cx, 40, 34, 2, 10, waterHi);
      px(cx, 54, 34, 2, 10, waterHi);
      px(cx, 47, 17, 2, 7, waterHi);
      px(cx, 45, 20, 6, 4, waterHi);
    });
  });

  // 2. Fortress Towers (80x120) — inspired by FSGGD7dVsAE5SOB & 01a23ee6
  (['blue', 'red'] as const).forEach((team) => {
    makeSprite('tower' + team, 'Structures & Creeps', 80, 120, (cx) => {
      const accentDeep = team === 'blue' ? PAL.blueDeep : PAL.redDeep;
      const accentMid = team === 'blue' ? PAL.blueMid : PAL.redMid;
      const accentHi = team === 'blue' ? PAL.blueHi : PAL.redHi;

      // Ground grass apron + shadow
      cx.fillStyle = 'rgba(0,0,0,0.34)';
      cx.beginPath();
      cx.ellipse(40, 108, 30, 10, 0, 0, Math.PI * 2);
      cx.fill();

      // Flared stone plinth base
      px(cx, 14, 94, 52, 21, PAL.ink);
      px(cx, 16, 95, 48, 18, PAL.stoneDark);
      px(cx, 18, 95, 32, 16, PAL.stoneMid);
      px(cx, 18, 95, 44, 4, PAL.stoneHi);

      // Tapered cylindrical stone shaft with brick courses
      px(cx, 22, 34, 36, 62, PAL.ink);
      px(cx, 24, 36, 32, 58, PAL.stoneDark);
      px(cx, 25, 36, 20, 58, PAL.stoneMid);
      px(cx, 27, 36, 8, 58, PAL.stoneLight);
      for (let y = 40; y < 92; y += 8) {
        px(cx, 24, y, 32, 1, PAL.stoneDeep);
        px(cx, y % 16 === 0 ? 34 : 44, y - 7, 1, 7, PAL.stoneDeep);
      }
      // Arched doorway & glowing slit windows
      px(cx, 35, 80, 10, 14, PAL.inkDeep);
      px(cx, 37, 82, 6, 12, accentDeep);
      px(cx, 38, 52, 4, 9, PAL.inkDeep);
      px(cx, 39, 53, 2, 7, accentHi);
      px(cx, 38, 66, 4, 8, PAL.inkDeep);
      px(cx, 39, 67, 2, 6, accentHi);

      // Dual stone battlement collars
      px(cx, 18, 44, 44, 12, PAL.ink);
      px(cx, 20, 46, 40, 8, PAL.stoneMid);
      px(cx, 20, 46, 26, 4, PAL.stoneHi);
      [21, 29, 37, 45, 53].forEach((bx) => px(cx, bx, 43, 5, 4, PAL.stoneLight));

      px(cx, 17, 24, 46, 13, PAL.ink);
      px(cx, 19, 26, 42, 9, PAL.stoneMid);
      px(cx, 19, 26, 28, 4, PAL.stoneHi);
      [20, 28, 36, 44, 52].forEach((bx) => px(cx, bx, 23, 5, 4, PAL.stoneHi));

      // Steep pitched roof spire + team banner/orb
      for (let row = 0; row < 18; row++) {
        const half = Math.max(2, Math.round(20 - row * 1.05));
        const ry = 23 - row;
        px(cx, 40 - half - 1, ry, half * 2 + 2, 2, PAL.ink);
        px(cx, 40 - half, ry, half * 2, 1, accentDeep);
        px(cx, 40 - half, ry, Math.max(2, half), 1, accentMid);
        if (row % 3 === 0) px(cx, 40 - half + 1, ry, Math.max(1, half - 2), 1, accentHi);
      }
      // Spire tip & glowing beacon crystal
      px(cx, 38, 2, 4, 6, PAL.goldBright);
      px(cx, 39, 3, 2, 3, PAL.goldShine);
    });
  });

  // 3. Olympian Forges (56x68) — detailed stone-and-timber shop buildings
  (['blue', 'red'] as const).forEach((team) => {
    makeSprite('forge' + team, 'Structures & Creeps', 56, 68, (cx) => {
      const banner = team === 'blue' ? PAL.blueMid : PAL.redMid;
      const bannerHi = team === 'blue' ? PAL.blueHi : PAL.redHi;
      px(cx, 2, 4, 52, 62, PAL.ink);
      px(cx, 4, 6, 48, 58, PAL.stoneMid);
      px(cx, 4, 6, 48, 12, PAL.stoneHi);
      px(cx, 6, 8, 44, 4, PAL.parchment);
      // Doric side pillars
      px(cx, 6, 18, 6, 44, PAL.stoneLight);
      px(cx, 44, 18, 6, 44, PAL.stoneLight);
      px(cx, 7, 18, 2, 44, PAL.stoneHi);
      px(cx, 45, 18, 2, 44, PAL.stoneHi);
      // Team awning
      px(cx, 4, 17, 48, 6, PAL.ink);
      px(cx, 5, 18, 46, 4, banner);
      px(cx, 7, 18, 42, 2, bannerHi);
      // Timber workshop & blazing hearth
      px(cx, 13, 24, 30, 38, PAL.barkDark);
      px(cx, 15, 26, 26, 34, PAL.barkMid);
      px(cx, 18, 29, 20, 17, PAL.inkDeep);
      px(cx, 20, 31, 16, 13, PAL.orangeMid);
      px(cx, 22, 33, 12, 9, PAL.goldBright);
      px(cx, 25, 35, 6, 5, PAL.goldShine);
      // Heavy iron anvil
      px(cx, 19, 49, 18, 5, PAL.stoneMid);
      px(cx, 23, 54, 10, 6, PAL.stoneDeep);
      px(cx, 17, 59, 22, 4, PAL.stoneHi);
    });
  });

  // 4. NEW BUILDING: Gold Mine (84x76) — inspired by gold_mine_73e9a416.jpg
  makeSprite('goldMine', 'Structures & Creeps', 84, 76, (cx) => {
    cx.fillStyle = 'rgba(0,0,0,0.34)';
    cx.beginPath();
    cx.ellipse(42, 65, 38, 11, 0, 0, Math.PI * 2);
    cx.fill();

    // Jagged craggy rock peak backdrop
    px(cx, 22, 6, 24, 32, PAL.ink);
    px(cx, 42, 12, 28, 36, PAL.ink);
    px(cx, 10, 22, 64, 42, PAL.ink);
    px(cx, 6, 36, 72, 28, PAL.ink);

    // Shaded mountain rock faces
    px(cx, 24, 8, 20, 32, PAL.stoneMid);
    px(cx, 26, 10, 10, 24, PAL.stoneLight);
    px(cx, 44, 14, 24, 34, PAL.stoneDark);
    px(cx, 46, 16, 12, 22, PAL.stoneMid);
    px(cx, 12, 24, 60, 38, PAL.stoneMid);
    px(cx, 8, 38, 68, 24, PAL.stoneDark);
    px(cx, 14, 26, 28, 24, PAL.stoneLight);
    px(cx, 18, 28, 12, 12, PAL.stoneHi);
    // Mossy tufts around rocky base
    px(cx, 8, 56, 14, 7, PAL.leafMid);
    px(cx, 60, 55, 16, 8, PAL.leafShadow);
    px(cx, 10, 57, 8, 3, PAL.leafBright);

    // Timber-framed cavern entrance (bottom-left)
    px(cx, 16, 40, 28, 25, PAL.inkDeep);
    px(cx, 14, 37, 32, 8, PAL.ink);
    px(cx, 16, 38, 28, 6, PAL.barkMid);
    px(cx, 18, 39, 22, 3, PAL.earthLight); // pitched timber roof beam
    px(cx, 18, 45, 4, 19, PAL.barkDark);
    px(cx, 38, 45, 4, 19, PAL.barkDark);
    // Glowing golden cavern interior
    px(cx, 22, 45, 16, 18, PAL.goldMid);
    px(cx, 24, 47, 12, 14, PAL.goldBright);
    px(cx, 26, 49, 8, 10, PAL.goldShine);
    // Gold ore nuggets stacked outside entrance
    px(cx, 44, 56, 8, 6, PAL.ink);
    px(cx, 45, 57, 6, 4, PAL.goldBright);
    px(cx, 46, 57, 3, 2, PAL.goldShine);
  });

  // 5. NEW BUILDING: Wooden Guard Watchtower (64x88) — inspired by FSGGD7dVsAE5SOB right
  makeSprite('buildingWatchtower', 'Structures & Creeps', 64, 88, (cx) => {
    cx.fillStyle = PAL.leafShadow;
    cx.beginPath();
    cx.ellipse(32, 77, 24, 8, 0, 0, Math.PI * 2);
    cx.fill();

    // Heavy timber support legs & cross-bracing
    px(cx, 15, 36, 6, 42, PAL.ink);
    px(cx, 43, 36, 6, 42, PAL.ink);
    px(cx, 16, 37, 4, 40, PAL.barkMid);
    px(cx, 44, 37, 4, 40, PAL.barkMid);
    px(cx, 17, 37, 2, 40, PAL.woodPale);
    px(cx, 45, 37, 2, 40, PAL.woodPale);
    // Cross beams
    px(cx, 18, 52, 28, 4, PAL.ink);
    px(cx, 19, 53, 26, 2, PAL.barkLight);
    px(cx, 18, 66, 28, 4, PAL.ink);
    px(cx, 19, 67, 26, 2, PAL.barkLight);
    // Central wooden ladder
    px(cx, 27, 34, 10, 44, PAL.ink);
    px(cx, 28, 35, 2, 42, PAL.woodPale);
    px(cx, 34, 35, 2, 42, PAL.woodPale);
    for (let y = 39; y <= 73; y += 6) {
      px(cx, 29, y, 6, 2, PAL.earthLight);
    }

    // Elevated lookout deck box
    px(cx, 11, 20, 42, 18, PAL.ink);
    px(cx, 13, 22, 38, 14, PAL.barkDark);
    px(cx, 14, 24, 36, 10, PAL.barkMid);
    px(cx, 15, 22, 34, 3, PAL.woodPale);

    // Shingled gable timber roof
    px(cx, 9, 8, 46, 15, PAL.ink);
    px(cx, 12, 6, 40, 15, PAL.ink);
    px(cx, 11, 10, 42, 11, PAL.earthMid);
    px(cx, 14, 8, 36, 9, PAL.woodPale);
    px(cx, 17, 9, 20, 4, PAL.goldShine);
  });

  // 6. NEW BUILDING: Fortified Stone Bastion (76x76) — inspired by 01a23ee6 & FSGGD7dVsAE5SOB center
  makeSprite('buildingBastion', 'Structures & Creeps', 76, 76, (cx) => {
    cx.fillStyle = 'rgba(0,0,0,0.34)';
    cx.beginPath();
    cx.ellipse(38, 66, 33, 9, 0, 0, Math.PI * 2);
    cx.fill();

    // Main square stone keep
    px(cx, 12, 22, 52, 46, PAL.ink);
    px(cx, 14, 24, 48, 42, PAL.stoneDark);
    px(cx, 15, 25, 28, 40, PAL.stoneMid);
    px(cx, 16, 26, 20, 20, PAL.stoneLight);
    for (let y = 32; y < 64; y += 8) {
      px(cx, 14, y, 48, 1, PAL.stoneDeep);
    }
    // Arched oak double doors
    px(cx, 29, 44, 18, 22, PAL.inkDeep);
    px(cx, 31, 46, 14, 20, PAL.barkMid);
    px(cx, 37, 46, 2, 20, PAL.barkDeep);
    px(cx, 33, 52, 10, 2, PAL.stoneHi);
    // Upper crenellated battlements & arrow slits
    px(cx, 10, 14, 56, 12, PAL.ink);
    px(cx, 12, 16, 52, 8, PAL.stoneLight);
    [13, 23, 33, 43, 53].forEach((bx) => {
      px(cx, bx, 11, 7, 6, PAL.ink);
      px(cx, bx + 1, 12, 5, 5, PAL.stoneHi);
    });
    // Rooftop torchlight braziers
    px(cx, 22, 32, 4, 8, PAL.inkDeep);
    px(cx, 23, 33, 2, 6, PAL.orangeHi);
    px(cx, 50, 32, 4, 8, PAL.inkDeep);
    px(cx, 51, 33, 2, 6, PAL.orangeHi);
  });

  // 7. NEW BUILDING: Arcane Spire Keep (64x96) — inspired by FSGGD7dVsAE5SOB left crimson-roofed spire
  makeSprite('buildingMageTower', 'Structures & Creeps', 64, 96, (cx) => {
    cx.fillStyle = PAL.leafShadow;
    cx.beginPath();
    cx.ellipse(32, 85, 25, 8, 0, 0, Math.PI * 2);
    cx.fill();

    // Tall cylindrical masonry column
    px(cx, 18, 30, 28, 56, PAL.ink);
    px(cx, 20, 32, 24, 52, PAL.stoneDark);
    px(cx, 21, 32, 14, 52, PAL.stoneMid);
    px(cx, 23, 32, 6, 52, PAL.stoneLight);
    for (let y = 38; y < 82; y += 7) {
      px(cx, 20, y, 24, 1, PAL.stoneDeep);
    }
    // Mid-tower & upper stone balconies
    px(cx, 14, 48, 36, 9, PAL.ink);
    px(cx, 16, 50, 32, 5, PAL.stoneHi);
    px(cx, 14, 28, 36, 9, PAL.ink);
    px(cx, 16, 30, 32, 5, PAL.stoneHi);
    // Glowing embrasures
    px(cx, 30, 68, 4, 12, PAL.inkDeep);
    px(cx, 31, 70, 2, 8, PAL.goldShine);
    px(cx, 30, 38, 4, 7, PAL.inkDeep);
    px(cx, 31, 39, 2, 5, PAL.cyanBright);

    // Conical crimson-tiled spire roof + side dormer gable
    for (let row = 0; row < 20; row++) {
      const half = Math.max(2, Math.round(19 - row * 0.9));
      const ry = 27 - row;
      px(cx, 32 - half - 1, ry, half * 2 + 2, 2, PAL.ink);
      px(cx, 32 - half, ry, half * 2, 1, PAL.redDark);
      px(cx, 32 - half, ry, Math.max(2, half), 1, PAL.redMid);
      if (row % 3 === 0) px(cx, 32 - half + 1, ry, Math.max(1, half - 2), 1, PAL.redBright);
    }
    // Side turret peak
    px(cx, 19, 10, 7, 10, PAL.ink);
    px(cx, 20, 11, 5, 8, PAL.redBright);
  });
}
