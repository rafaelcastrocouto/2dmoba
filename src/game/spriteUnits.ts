import { PAL } from './palette';
import type { SpriteCanvasContextLike, SpriteCategory } from './sprites';

type UnitFrame = 'idle1' | 'idle2' | 'atk1' | 'atk2';

function px(cx: SpriteCanvasContextLike, x: number, y: number, w: number, h: number, color: string) {
  cx.fillStyle = color;
  cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawUnitSprites(
  makeSprite: (
    key: string,
    category: SpriteCategory,
    w: number,
    h: number,
    drawFn: (cx: SpriteCanvasContextLike, w: number, h: number) => void
  ) => void
): void {
  const UNIT_FRAMES: Array<{ id: UnitFrame; suffix: string }> = [
    { id: 'idle1', suffix: '' },
    { id: 'idle2', suffix: '_idle2' },
    { id: 'atk1', suffix: '_atk1' },
    { id: 'atk2', suffix: '_atk2' },
  ];

  // ===================================================================
  // 1. JUNGLE CREEPS (Wolf, Snake, Nemean Lion) — 4 frames each
  // ===================================================================
  (['wolf', 'snake', 'lion'] as const).forEach((creepKind) => {
    UNIT_FRAMES.forEach(({ id, suffix }) => {
      const isIdle2 = id === 'idle2';
      const isAtk1 = id === 'atk1';
      const isAtk2 = id === 'atk2';

      if (creepKind === 'wolf') {
        // Dire Timber Wolf (40x32)
        makeSprite('creep_wolf' + suffix, 'Structures & Creeps', 40, 32, (cx) => {
          const bx = isAtk1 ? -2 : isAtk2 ? 3 : 0;
          const by = isIdle2 ? 1 : isAtk1 ? 1 : isAtk2 ? -1 : 0;
          const legStride = isIdle2 ? 1 : isAtk1 ? -2 : isAtk2 ? 3 : 0;

          cx.fillStyle = 'rgba(0,0,0,0.3)';
          cx.beginPath();
          cx.ellipse(20 + bx * 0.5, 28, 14, 4, 0, 0, Math.PI * 2);
          cx.fill();

          // Tail (flicks up on idle2 / atk2)
          const tailY = isIdle2 ? 11 : isAtk2 ? 10 : 13;
          px(cx, 2 + bx, tailY + by, 8, 5, PAL.ink);
          px(cx, 3 + bx, tailY + 1 + by, 6, 3, PAL.stoneDark);
          px(cx, 3 + bx, tailY + 1 + by, 3, 2, PAL.stoneHi);

          // Legs
          px(cx, 10 + bx - legStride, 21, 4, 7, PAL.ink);
          px(cx, 11 + bx - legStride, 21, 2, 6, PAL.stoneDark);
          px(cx, 16 + bx, 22, 4, 6, PAL.ink);
          px(cx, 17 + bx, 22, 2, 5, PAL.stoneDeep);
          px(cx, 24 + bx + legStride, 21, 4, 7, PAL.ink);
          px(cx, 25 + bx + legStride, 21, 2, 6, PAL.stoneLight);

          // Torso & fur ruff
          px(cx, 8 + bx, 12 + by, 20, 11, PAL.ink);
          px(cx, 9 + bx, 13 + by, 18, 9, PAL.stoneDark);
          px(cx, 10 + bx, 13 + by, 15, 4, PAL.stoneMid);
          px(cx, 11 + bx, 18 + by, 12, 3, PAL.stoneHi);
          px(cx, 21 + bx, 9 + by, 8, 11, PAL.ink);
          px(cx, 22 + bx, 10 + by, 6, 9, PAL.stoneLight);
          px(cx, 23 + bx, 10 + by, 3, 5, PAL.stoneBright);

          // Head & Snout
          const hx = bx + (isAtk2 ? 2 : isAtk1 ? -1 : 0);
          const hy = by + (isAtk1 ? 1 : 0);
          px(cx, 24 + hx, 5 + hy, 11, 10, PAL.ink);
          px(cx, 25 + hx, 6 + hy, 9, 8, PAL.stoneDark);
          px(cx, 26 + hx, 6 + hy, 6, 4, PAL.stoneLight);
          px(cx, 25 + hx, 2 + hy, 3, 4, PAL.ink);
          px(cx, 29 + hx, 2 + hy, 3, 4, PAL.ink);
          px(cx, 26 + hx, 3 + hy, 1, 2, PAL.stoneHi);

          // Jaws (wide open snarl on atk2)
          px(cx, 32 + hx, 9 + hy, 6, isAtk2 ? 7 : 6, PAL.ink);
          px(cx, 32 + hx, 10 + hy, 5, 3, PAL.stoneLight);
          px(cx, 36 + hx, 10 + hy, 2, 2, PAL.inkDeep);
          px(cx, 33 + hx, isAtk2 ? 14 + hy : 13 + hy, 4, 2, PAL.parchment);

          // Glowing emerald predator eyes
          px(cx, 29 + hx, 8 + hy, 3, 2, isAtk2 ? PAL.goldShine : PAL.jadeBright);
          px(cx, 30 + hx, 8 + hy, 1, 1, PAL.jadeHi);

          // Claw/fang swipe trail on atk2
          if (isAtk2) {
            px(cx, 36, 7, 3, 10, PAL.parchment);
            px(cx, 37, 9, 2, 6, PAL.jadeHi);
          }
        });
      } else if (creepKind === 'snake') {
        // Grove Viper (36x32)
        makeSprite('creep_snake' + suffix, 'Structures & Creeps', 36, 32, (cx) => {
          const coilX = isAtk1 ? -2 : isAtk2 ? 3 : 0;
          const headRaise = isIdle2 ? -1 : isAtk1 ? 2 : isAtk2 ? -2 : 0;

          cx.fillStyle = 'rgba(0,0,0,0.28)';
          cx.beginPath();
          cx.ellipse(18 + coilX * 0.4, 28, 13, 4, 0, 0, Math.PI * 2);
          cx.fill();

          // Lower coiled body with golden diamond bands
          px(cx, 5 + coilX * 0.5, 20, 24, 8, PAL.ink);
          px(cx, 6 + coilX * 0.5, 21, 22, 6, PAL.jadeDeep);
          px(cx, 8 + coilX * 0.5, 22, 18, 3, PAL.jadeMid);
          px(cx, 10 + coilX * 0.5, 22, 3, 3, PAL.goldShine);
          px(cx, 17 + coilX * 0.5, 22, 3, 3, PAL.goldShine);
          px(cx, 24 + coilX * 0.5, 22, 2, 3, PAL.goldShine);

          // Mid coil
          px(cx, 9 + coilX * 0.6, 14 + (isIdle2 ? 1 : 0), 16, 7, PAL.ink);
          px(cx, 10 + coilX * 0.6, 15 + (isIdle2 ? 1 : 0), 14, 5, PAL.jadeMid);
          px(cx, 12 + coilX * 0.6, 15 + (isIdle2 ? 1 : 0), 9, 3, PAL.jadeBright);

          // Neck & Venomous Hood
          const hx = coilX + (isAtk2 ? 2 : isAtk1 ? -2 : 0);
          px(cx, 18 + hx, 7 + headRaise, 8, 10, PAL.ink);
          px(cx, 19 + hx, 8 + headRaise, 6, 8, PAL.jadeBright);
          px(cx, 20 + hx, 9 + headRaise, 2, 6, PAL.jadeHi);

          // Head
          px(cx, 18 + hx, 4 + headRaise, 12, 8, PAL.ink);
          px(cx, 19 + hx, 5 + headRaise, 10, 6, PAL.jadeMid);
          px(cx, 20 + hx, 5 + headRaise, 7, 3, PAL.jadeBright);
          px(cx, 25 + hx, 6 + headRaise, 3, 2, PAL.redBright);
          px(cx, 26 + hx, 6 + headRaise, 1, 1, PAL.goldShine);

          // Forked tongue / venomous fangs
          if (isAtk2) {
            px(cx, 29 + hx, 9 + headRaise, 2, 3, PAL.parchment);
            px(cx, 31 + hx, 7 + headRaise, 4, 2, PAL.jadeHi);
            px(cx, 32 + hx, 10 + headRaise, 3, 2, PAL.redBright);
          } else if (!isIdle2) {
            px(cx, 30 + hx, 8 + headRaise, 4, 1, PAL.redBright);
            px(cx, 33 + hx, 7 + headRaise, 2, 1, PAL.redBright);
            px(cx, 33 + hx, 9 + headRaise, 2, 1, PAL.redBright);
          }
        });
      } else {
        // Nemean Lion Boss (54x44)
        makeSprite('creep_lion' + suffix, 'Structures & Creeps', 54, 44, (cx) => {
          const bx = isAtk1 ? -2 : isAtk2 ? 3 : 0;
          const by = isIdle2 ? 1 : isAtk1 ? 1 : isAtk2 ? -2 : 0;
          const pawStep = isIdle2 ? 1 : isAtk1 ? -2 : isAtk2 ? 4 : 0;

          cx.fillStyle = 'rgba(0,0,0,0.34)';
          cx.beginPath();
          cx.ellipse(27 + bx * 0.4, 39, 20, 6, 0, 0, Math.PI * 2);
          cx.fill();

          // Tail
          px(cx, 3 + bx, (isIdle2 ? 16 : 18) + by, 8, 4, PAL.ink);
          px(cx, 4 + bx, (isIdle2 ? 17 : 19) + by, 6, 2, PAL.goldMid);
          px(cx, 1 + bx, (isIdle2 ? 14 : 16) + by, 5, 5, PAL.ink);
          px(cx, 2 + bx, (isIdle2 ? 15 : 17) + by, 3, 3, PAL.bronzeDeep);

          // Muscular Legs
          px(cx, 11 + bx - pawStep * 0.5, 27, 6, 12, PAL.ink);
          px(cx, 12 + bx - pawStep * 0.5, 28, 4, 10, PAL.goldMid);
          px(cx, 18 + bx, 29, 5, 10, PAL.ink);
          px(cx, 19 + bx, 30, 3, 8, PAL.bronzeMid);
          px(cx, 31 + bx + pawStep, 27 - (isAtk2 ? 3 : 0), 6, 12, PAL.ink);
          px(cx, 32 + bx + pawStep, 28 - (isAtk2 ? 3 : 0), 4, 10, PAL.goldBright);

          // Golden Hide Body
          px(cx, 9 + bx, 15 + by, 28, 15, PAL.ink);
          px(cx, 10 + bx, 16 + by, 26, 13, PAL.goldMid);
          px(cx, 12 + bx, 16 + by, 20, 6, PAL.goldBright);
          px(cx, 14 + bx, 17 + by, 12, 3, PAL.goldShine);

          // Majestic Bronze Mane & Head
          const hx = bx + (isAtk2 ? 2 : isAtk1 ? -1 : 0);
          px(cx, 26 + hx, 4 + by, 21, 23, PAL.ink);
          px(cx, 27 + hx, 6 + by, 18, 19, PAL.bronzeDeep);
          px(cx, 28 + hx, 7 + by, 14, 14, PAL.barkMid);
          px(cx, 30 + hx, 8 + by, 8, 8, PAL.goldDeep);
          px(cx, 33 + hx, 9 + by, 13, 13, PAL.ink);
          px(cx, 34 + hx, 10 + by, 11, 11, PAL.goldBright);
          px(cx, 35 + hx, 10 + by, 8, 5, PAL.goldShine);
          px(cx, 33 + hx, 5 + by, 4, 4, PAL.ink);
          px(cx, 34 + hx, 6 + by, 2, 2, PAL.goldBright);
          px(cx, 39 + hx, 12 + by, 3, 2, PAL.redBright);
          px(cx, 40 + hx, 12 + by, 1, 1, PAL.goldShine);

          // Snout & Roaring Fangs
          px(cx, 43 + hx, 16 + by, 5, isAtk2 ? 6 : 4, PAL.ink);
          px(cx, 43 + hx, 16 + by, 4, 2, PAL.goldShine);
          px(cx, 46 + hx, 15 + by, 2, 2, PAL.inkDeep);
          px(cx, 43 + hx, isAtk2 ? 20 + by : 19 + by, 3, 2, PAL.parchment);

          // Golden Claw Swipe on atk2
          if (isAtk2) {
            px(cx, 46, 14, 4, 16, PAL.goldShine);
            px(cx, 48, 16, 4, 12, PAL.orangeHi);
          }
        });
      }
    });
  });

  // ===================================================================
  // 2. CHAMPIONS (64x72) — Blue & Red teams, 4 frames (_1, _idle2, _atk1, _atk2)
  // ===================================================================
  const HERO_FRAMES: Array<{ id: UnitFrame; suffix: string }> = [
    { id: 'idle1', suffix: '_1' },
    { id: 'idle2', suffix: '_idle2' },
    { id: 'atk1', suffix: '_atk1' },
    { id: 'atk2', suffix: '_atk2' },
  ];

  (['heracles', 'artemis', 'hades', 'dionysus'] as const).forEach((heroKind) => {
    (['blue', 'red'] as const).forEach((team) => {
      const teamCloak = team === 'blue' ? PAL.blueMid : PAL.redMid;
      const teamCloakHi = team === 'blue' ? PAL.blueBright : PAL.redBright;
      const teamCloakDark = team === 'blue' ? PAL.blueDeep : PAL.redDeep;

      HERO_FRAMES.forEach(({ id, suffix }) => {
        const isIdle2 = id === 'idle2';
        const isAtk1 = id === 'atk1';
        const isAtk2 = id === 'atk2';
        const torsoY = isIdle2 ? 1 : isAtk1 ? 1 : isAtk2 ? -1 : 0;
        const bodyX = isAtk1 ? -2 : isAtk2 ? 3 : 0;
        const stride = isIdle2 ? 1 : isAtk1 ? -2 : isAtk2 ? 3 : 0;

        if (heroKind === 'heracles') {
          // HERACLES (Bronze Lion-Champion with Heavy Oak Club)
          makeSprite(`hero_heracles_${team}${suffix}`, 'Champions & Portraits', 64, 72, (cx) => {
            cx.fillStyle = 'rgba(0,0,0,0.34)';
            cx.beginPath();
            cx.ellipse(31 + bodyX * 0.4, 66, 20, 6, 0, 0, Math.PI * 2);
            cx.fill();

            // Flowing Team Cloak
            const cloakWave = isIdle2 ? -1 : isAtk2 ? -3 : 0;
            px(cx, 11 + bodyX + cloakWave, 27 + torsoY, 13, 29, PAL.ink);
            px(cx, 12 + bodyX + cloakWave, 28 + torsoY, 11, 27, teamCloakDark);
            px(cx, 13 + bodyX + cloakWave, 29 + torsoY, 7, 23, teamCloak);
            px(cx, 14 + bodyX + cloakWave, 30 + torsoY, 3, 18, teamCloakHi);

            // Muscular Legs & Bronze Greaves
            px(cx, 20 + bodyX - stride, 50, 8, 15, PAL.ink);
            px(cx, 33 + bodyX + stride, 50, 8, 15, PAL.ink);
            px(cx, 21 + bodyX - stride, 51, 6, 6, PAL.skinMid);
            px(cx, 34 + bodyX + stride, 51, 6, 6, PAL.skinMid);
            px(cx, 21 + bodyX - stride, 55, 6, 9, PAL.bronzeMid);
            px(cx, 34 + bodyX + stride, 55, 6, 9, PAL.bronzeMid);
            px(cx, 22 + bodyX - stride, 56, 2, 7, PAL.goldBright);
            px(cx, 35 + bodyX + stride, 56, 2, 7, PAL.goldBright);
            px(cx, 19 + bodyX - stride, 62, 9, 4, PAL.barkDeep);
            px(cx, 33 + bodyX + stride, 62, 9, 4, PAL.barkDeep);

            // Leather Pteruges Skirt
            px(cx, 19 + bodyX, 42 + torsoY, 23, 10, PAL.ink);
            px(cx, 20 + bodyX, 43 + torsoY, 21, 8, PAL.barkDark);
            [21, 26, 31, 36].forEach((sx) => {
              px(cx, sx + bodyX, 44 + torsoY, 3, 7, PAL.bronzeMid);
              px(cx, sx + bodyX, 44 + torsoY, 2, 3, PAL.goldBright);
            });

            // Sculpted Bronze Cuirass
            px(cx, 17 + bodyX, 24 + torsoY, 27, 20, PAL.ink);
            px(cx, 18 + bodyX, 25 + torsoY, 25, 18, PAL.goldDeep);
            px(cx, 19 + bodyX, 26 + torsoY, 23, 11, PAL.goldMid);
            px(cx, 20 + bodyX, 27 + torsoY, 9, 6, PAL.goldBright);
            px(cx, 31 + bodyX, 27 + torsoY, 9, 6, PAL.goldBright);
            px(cx, 25 + bodyX, 34 + torsoY, 10, 6, PAL.goldMid);
            px(cx, 18 + bodyX, 40 + torsoY, 25, 3, PAL.goldShine);
            px(cx, 28 + bodyX, 39 + torsoY, 5, 5, PAL.redMid);

            // Lion-pelt Pauldron
            px(cx, 14 + bodyX, 19 + torsoY, 16, 13, PAL.ink);
            px(cx, 15 + bodyX, 20 + torsoY, 14, 11, PAL.goldDeep);
            px(cx, 16 + bodyX, 21 + torsoY, 11, 7, PAL.goldBright);
            px(cx, 17 + bodyX, 21 + torsoY, 6, 4, PAL.goldShine);
            px(cx, 15 + bodyX, 28 + torsoY, 6, 6, PAL.bronzeDark);

            // Left & Right Arms
            px(cx, 13 + bodyX, 27 + torsoY, 6, 15, PAL.ink);
            px(cx, 14 + bodyX, 28 + torsoY, 4, 13, PAL.skinShadow);
            px(cx, 41 + bodyX, 26 + torsoY, 8, 15, PAL.ink);
            px(cx, 42 + bodyX, 27 + torsoY, 6, 13, PAL.skinMid);
            px(cx, 42 + bodyX, 28 + torsoY, 3, 6, PAL.skinLight);
            px(cx, 42 + bodyX, 37 + torsoY, 6, 4, PAL.bronzeMid);

            // Bearded Olympian Head & Circlet
            px(cx, 21 + bodyX, 8 + torsoY, 19, 18, PAL.ink);
            px(cx, 22 + bodyX, 9 + torsoY, 17, 16, PAL.skinMid);
            px(cx, 23 + bodyX, 10 + torsoY, 12, 7, PAL.skinHi);
            px(cx, 22 + bodyX, 19 + torsoY, 17, 6, PAL.barkDark);
            px(cx, 24 + bodyX, 21 + torsoY, 13, 4, PAL.barkMid);
            px(cx, 21 + bodyX, 6 + torsoY, 19, 6, PAL.ink);
            px(cx, 22 + bodyX, 7 + torsoY, 17, 5, PAL.barkMid);
            px(cx, 23 + bodyX, 7 + torsoY, 10, 3, PAL.barkLight);
            px(cx, 21 + bodyX, 10 + torsoY, 4, 4, PAL.goldShine);
            px(cx, 36 + bodyX, 10 + torsoY, 4, 4, PAL.goldShine);
            px(cx, 25 + bodyX, 14 + torsoY, 4, 3, PAL.ink);
            px(cx, 33 + bodyX, 14 + torsoY, 4, 3, PAL.ink);
            px(cx, 26 + bodyX, 14 + torsoY, 2, 2, PAL.parchment);
            px(cx, 34 + bodyX, 14 + torsoY, 2, 2, PAL.parchment);

            // Heavy Iron-banded Oak Club (rotates back on atk1, slams down horizontally on atk2!)
            if (isAtk2) {
              // Sweeping horizontal smash + impact arc
              px(cx, 42, 31, 20, 6, PAL.ink);
              px(cx, 43, 32, 18, 4, PAL.barkMid);
              px(cx, 48, 22, 14, 15, PAL.ink);
              px(cx, 49, 23, 12, 13, PAL.barkLight);
              px(cx, 50, 24, 6, 8, PAL.woodPale);
              px(cx, 52, 23, 3, 13, PAL.stoneHi);
              px(cx, 57, 23, 3, 13, PAL.stoneDark);
              // Golden smash arc
              px(cx, 54, 11, 5, 11, PAL.goldShine);
              px(cx, 57, 15, 5, 22, PAL.orangeHi);
              px(cx, 53, 37, 6, 8, PAL.goldBright);
            } else if (isAtk1) {
              // Raised wind-up behind shoulder
              px(cx, 43, 14, 6, 26, PAL.ink);
              px(cx, 44, 15, 4, 24, PAL.barkMid);
              px(cx, 38, 2, 15, 17, PAL.ink);
              px(cx, 39, 3, 13, 15, PAL.barkDark);
              px(cx, 40, 4, 8, 12, PAL.barkLight);
              px(cx, 39, 6, 13, 3, PAL.stoneDark);
              px(cx, 39, 13, 13, 3, PAL.stoneHi);
            } else {
              const clubLift = isIdle2 ? -2 : 0;
              px(cx, 46, 20 + clubLift, 6, 34, PAL.ink);
              px(cx, 47, 21 + clubLift, 4, 32, PAL.barkMid);
              px(cx, 43, 8 + clubLift, 15, 18, PAL.ink);
              px(cx, 44, 9 + clubLift, 13, 16, PAL.barkDark);
              px(cx, 45, 10 + clubLift, 8, 13, PAL.barkLight);
              px(cx, 46, 11 + clubLift, 4, 7, PAL.woodPale);
              px(cx, 44, 12 + clubLift, 13, 3, PAL.stoneDark);
              px(cx, 44, 20 + clubLift, 13, 3, PAL.stoneDark);
              px(cx, 46, 12 + clubLift, 3, 2, PAL.stoneHi);
              px(cx, 51, 20 + clubLift, 3, 2, PAL.stoneHi);
            }
          });
        } else if (heroKind === 'artemis') {
          // ARTEMIS (Moonlight Huntress with Silver Recurve Bow)
          makeSprite(`hero_artemis_${team}${suffix}`, 'Champions & Portraits', 64, 72, (cx) => {
            cx.fillStyle = 'rgba(0,0,0,0.3)';
            cx.beginPath();
            cx.ellipse(30 + bodyX * 0.4, 66, 17, 5, 0, 0, Math.PI * 2);
            cx.fill();

            // Quiver
            px(cx, 15 + bodyX, 15 + torsoY, 8, 16, PAL.ink);
            px(cx, 16 + bodyX, 16 + torsoY, 6, 14, PAL.barkDark);
            px(cx, 15 + bodyX, 11 + torsoY, 3, 5, PAL.stoneHi);
            px(cx, 19 + bodyX, 12 + torsoY, 3, 4, PAL.jadeHi);

            // Cape
            const capeSway = isIdle2 ? -1 : isAtk2 ? -2 : 0;
            px(cx, 13 + bodyX + capeSway, 27 + torsoY, 13, 28, PAL.ink);
            px(cx, 14 + bodyX + capeSway, 28 + torsoY, 11, 26, PAL.jadeDeep);
            px(cx, 15 + bodyX + capeSway, 29 + torsoY, 8, 22, PAL.jadeMid);
            px(cx, 16 + bodyX + capeSway, 30 + torsoY, 4, 16, teamCloak);

            // Boots & Legs
            px(cx, 22 + bodyX - stride, 48, 6, 16, PAL.ink);
            px(cx, 32 + bodyX + stride, 48, 6, 16, PAL.ink);
            px(cx, 23 + bodyX - stride, 49, 4, 6, PAL.skinLight);
            px(cx, 33 + bodyX + stride, 49, 4, 6, PAL.skinLight);
            px(cx, 23 + bodyX - stride, 54, 4, 10, PAL.barkDark);
            px(cx, 33 + bodyX + stride, 54, 4, 10, PAL.barkDark);
            px(cx, 23 + bodyX - stride, 54, 4, 2, PAL.stoneHi);
            px(cx, 33 + bodyX + stride, 54, 4, 2, PAL.stoneHi);

            // Ranger Tunic & Silver Belt
            px(cx, 19 + bodyX, 25 + torsoY, 21, 24, PAL.ink);
            px(cx, 20 + bodyX, 26 + torsoY, 19, 22, PAL.jadeDeep);
            px(cx, 21 + bodyX, 27 + torsoY, 17, 12, PAL.jadeMid);
            px(cx, 22 + bodyX, 28 + torsoY, 8, 8, PAL.jadeBright);
            px(cx, 20 + bodyX, 38 + torsoY, 19, 3, PAL.stoneLight);
            px(cx, 28 + bodyX, 37 + torsoY, 4, 5, PAL.jadeHi);
            px(cx, 24 + bodyX, 42 + torsoY, 2, 6, PAL.jadeDeep);
            px(cx, 31 + bodyX, 42 + torsoY, 2, 6, PAL.jadeDeep);
            px(cx, 20 + bodyX, 46 + torsoY, 19, 2, PAL.stoneHi);

            // Draw Arm
            const drawShift = isAtk1 ? -6 : isAtk2 ? 2 : 0;
            px(cx, 38 + bodyX + drawShift * 0.4, 27 + torsoY, 9, 9, PAL.ink);
            px(cx, 39 + bodyX + drawShift * 0.4, 28 + torsoY, 7, 7, PAL.skinLight);
            px(cx, 41 + bodyX + drawShift * 0.4, 29 + torsoY, 4, 5, PAL.stoneHi);

            // Head & Hair & Moon Diadem
            px(cx, 20 + bodyX, 8 + torsoY, 18, 18, PAL.ink);
            px(cx, 21 + bodyX, 9 + torsoY, 16, 16, PAL.skinLight);
            px(cx, 22 + bodyX, 10 + torsoY, 12, 8, PAL.skinHi);
            px(cx, 19 + bodyX, 6 + torsoY, 19, 7, PAL.ink);
            px(cx, 20 + bodyX, 7 + torsoY, 17, 6, PAL.earthDark);
            px(cx, 21 + bodyX, 7 + torsoY, 11, 4, PAL.earthMid);
            px(cx, 17 + bodyX, 12 + torsoY, 5, 13, PAL.earthDark);
            px(cx, 27 + bodyX, 4 + torsoY, 6, 5, PAL.ink);
            px(cx, 28 + bodyX, 5 + torsoY, 4, 3, PAL.stoneHi);
            px(cx, 29 + bodyX, 6 + torsoY, 2, 2, PAL.cyanHi);
            px(cx, 25 + bodyX, 14 + torsoY, 3, 4, PAL.ink);
            px(cx, 32 + bodyX, 14 + torsoY, 3, 4, PAL.ink);
            px(cx, 26 + bodyX, 15 + torsoY, 2, 2, PAL.jadeHi);
            px(cx, 33 + bodyX, 15 + torsoY, 2, 2, PAL.jadeHi);
            px(cx, 26 + bodyX, 14 + torsoY, 1, 1, '#ffffff');
            px(cx, 33 + bodyX, 14 + torsoY, 1, 1, '#ffffff');

            // Silver Moon Bow (pulled taut on atk1, glowing arrow nocked/fired on atk2)
            const bowX = 41 + bodyX + (isAtk2 ? 2 : 0);
            const bowY = 32 + (isIdle2 ? -1 : 0);
            cx.strokeStyle = PAL.ink;
            cx.lineWidth = 5;
            cx.beginPath();
            cx.arc(bowX, bowY, 17, -Math.PI / 2.2, Math.PI / 2.2);
            cx.stroke();
            cx.strokeStyle = PAL.stoneHi;
            cx.lineWidth = 3;
            cx.beginPath();
            cx.arc(bowX, bowY, 17, -Math.PI / 2.2, Math.PI / 2.2);
            cx.stroke();

            // String + Nocked Moon Arrow
            const stringPullX = isAtk1 ? bowX - 6 : isAtk2 ? bowX + 2 : bowX + 1;
            cx.strokeStyle = PAL.cyanHi;
            cx.lineWidth = 1.5;
            cx.beginPath();
            cx.moveTo(bowX + 1, bowY - 17);
            cx.lineTo(stringPullX, bowY);
            cx.lineTo(bowX + 1, bowY + 17);
            cx.stroke();

            if (isAtk1) {
              px(cx, stringPullX, bowY - 1, 15, 2, PAL.cyanHi);
              px(cx, stringPullX + 12, bowY - 3, 5, 6, PAL.parchment);
            } else if (isAtk2) {
              px(cx, bowX + 3, bowY - 2, 13, 4, PAL.cyanBright);
              px(cx, bowX + 12, bowY - 4, 5, 8, PAL.cyanHi);
            }
          });
        } else if (heroKind === 'hades') {
          // HADES (Lord of Tartarus with Horned Helm & Soul-Bident)
          makeSprite(`hero_hades_${team}${suffix}`, 'Champions & Portraits', 64, 72, (cx) => {
            cx.fillStyle = 'rgba(0,0,0,0.35)';
            cx.beginPath();
            cx.ellipse(30 + bodyX * 0.4, 66, 19, 6, 0, 0, Math.PI * 2);
            cx.fill();

            const floatY = isIdle2 ? -2 : isAtk2 ? -2 : 0;
            const staffLift = isIdle2 ? -2 : isAtk1 ? -5 : isAtk2 ? 2 : 0;
            const staffPush = isAtk2 ? 3 : isAtk1 ? -3 : 0;

            // Underworld Cloak & Robes
            px(cx, 12 + bodyX, 24 + torsoY + floatY, 15, 37, PAL.ink);
            px(cx, 13 + bodyX, 25 + torsoY + floatY, 13, 35, PAL.purpDeep);
            px(cx, 15 + bodyX, 26 + torsoY + floatY, 8, 30, PAL.purpDark);
            px(cx, 17 + bodyX, 25 + torsoY + floatY, 25, 38, PAL.ink);
            px(cx, 18 + bodyX, 26 + torsoY + floatY, 23, 36, PAL.purpDeep);
            px(cx, 20 + bodyX, 27 + torsoY + floatY, 19, 25, PAL.purpDark);
            px(cx, 23 + bodyX, 28 + torsoY + floatY, 12, 32, PAL.purpMid);
            px(cx, 18 + bodyX, 25 + torsoY + floatY, 23, 5, teamCloak);
            px(cx, 18 + bodyX, 41 + torsoY + floatY, 23, 3, PAL.purpBright);
            px(cx, 26 + bodyX, 39 + torsoY + floatY, 7, 22, PAL.purpMid);
            px(cx, 28 + bodyX, 40 + torsoY + floatY, 3, 20, PAL.purpHi);

            // Iron Pauldrons
            px(cx, 13 + bodyX, 22 + torsoY + floatY, 10, 9, PAL.ink);
            px(cx, 14 + bodyX, 23 + torsoY + floatY, 8, 7, PAL.stoneDark);
            px(cx, 15 + bodyX, 23 + torsoY + floatY, 5, 3, PAL.stoneHi);
            px(cx, 37 + bodyX, 22 + torsoY + floatY, 10, 9, PAL.ink);
            px(cx, 38 + bodyX, 23 + torsoY + floatY, 8, 7, PAL.stoneDark);
            px(cx, 39 + bodyX, 23 + torsoY + floatY, 5, 3, PAL.stoneHi);

            // Pale Face & Horned Crown
            px(cx, 21 + bodyX, 9 + torsoY + floatY, 18, 17, PAL.ink);
            px(cx, 22 + bodyX, 10 + torsoY + floatY, 16, 15, '#cbb8cc');
            px(cx, 23 + bodyX, 11 + torsoY + floatY, 11, 7, '#e5d9e6');
            px(cx, 20 + bodyX, 8 + torsoY + floatY, 20, 6, PAL.ink);
            px(cx, 21 + bodyX, 9 + torsoY + floatY, 18, 4, PAL.purpDeep);
            px(cx, 18 + bodyX, 3 + torsoY + floatY, 5, 8, PAL.ink);
            px(cx, 37 + bodyX, 3 + torsoY + floatY, 5, 8, PAL.ink);
            px(cx, 19 + bodyX, 4 + torsoY + floatY, 3, 6, PAL.stoneLight);
            px(cx, 38 + bodyX, 4 + torsoY + floatY, 3, 6, PAL.stoneLight);
            px(cx, 23 + bodyX, 5 + torsoY + floatY, 14, 5, PAL.stoneDeep);
            px(cx, 28 + bodyX, 4 + torsoY + floatY, 4, 4, PAL.purpBright);
            px(cx, 24 + bodyX, 15 + torsoY + floatY, 4, 3, PAL.ink);
            px(cx, 32 + bodyX, 15 + torsoY + floatY, 4, 3, PAL.ink);
            px(cx, 25 + bodyX, 15 + torsoY + floatY, 2, 2, PAL.purpHi);
            px(cx, 33 + bodyX, 15 + torsoY + floatY, 2, 2, PAL.purpHi);

            // Casting Hand & Soul-Bident
            px(cx, 41 + bodyX, 29 + torsoY + floatY, 7, 10, PAL.ink);
            px(cx, 42 + bodyX, 30 + torsoY + floatY, 5, 8, '#cbb8cc');
            const sx = 46 + staffPush;
            const sy = 16 + staffLift;
            px(cx, sx, sy, 5, 47, PAL.ink);
            px(cx, sx + 1, sy + 1, 3, 45, PAL.stoneDeep);
            px(cx, sx + 2, sy + 1, 1, 45, PAL.stoneLight);
            px(cx, sx - 5, sy - 10, 4, 12, PAL.ink);
            px(cx, sx + 6, sy - 10, 4, 12, PAL.ink);
            px(cx, sx - 4, sy - 9, 2, 10, PAL.stoneHi);
            px(cx, sx + 7, sy - 9, 2, 10, PAL.stoneHi);
            cx.beginPath();
            cx.arc(sx + 2.5, sy - 3, isAtk2 ? 7 : isIdle2 ? 6.5 : 6, 0, Math.PI * 2);
            cx.fillStyle = isAtk2 ? PAL.purpHi : PAL.purpBright;
            cx.fill();
            cx.beginPath();
            cx.arc(sx + 1.5, sy - 4, 2.5, 0, Math.PI * 2);
            cx.fillStyle = '#ffffff';
            cx.fill();
          });
        } else {
          // DIONYSUS (Festive God of Revelry with Ivy Crown & Thyrsus)
          makeSprite(`hero_dionysus_${team}${suffix}`, 'Champions & Portraits', 64, 72, (cx) => {
            cx.fillStyle = 'rgba(0,0,0,0.3)';
            cx.beginPath();
            cx.ellipse(30 + bodyX * 0.4, 66, 18, 6, 0, 0, Math.PI * 2);
            cx.fill();

            const sashShift = isIdle2 ? -1 : isAtk2 ? 2 : 0;
            px(cx, 12 + bodyX + sashShift, 26 + torsoY, 13, 28, PAL.ink);
            px(cx, 13 + bodyX + sashShift, 27 + torsoY, 11, 26, PAL.purpDark);
            px(cx, 14 + bodyX + sashShift, 28 + torsoY, 7, 22, PAL.purpMid);

            // Sandaled Legs
            px(cx, 21 + bodyX - stride, 48, 7, 16, PAL.ink);
            px(cx, 32 + bodyX + stride, 48, 7, 16, PAL.ink);
            px(cx, 22 + bodyX - stride, 49, 5, 11, PAL.skinMid);
            px(cx, 33 + bodyX + stride, 49, 5, 11, PAL.skinMid);
            px(cx, 21 + bodyX - stride, 60, 7, 4, PAL.barkMid);
            px(cx, 32 + bodyX + stride, 60, 7, 4, PAL.barkMid);

            // Grape Tunic & Leopard-skin Sash
            px(cx, 18 + bodyX, 25 + torsoY, 24, 25, PAL.ink);
            px(cx, 19 + bodyX, 26 + torsoY, 22, 23, PAL.purpDark);
            px(cx, 20 + bodyX, 27 + torsoY, 20, 15, PAL.purpMid);
            px(cx, 20 + bodyX, 45 + torsoY, 20, 3, PAL.goldBright);
            for (let i = 0; i < 5; i++) {
              px(cx, 21 + bodyX + i * 3, 27 + torsoY + i * 3, 7, 5, PAL.goldMid);
              px(cx, 23 + bodyX + i * 3, 28 + torsoY + i * 3, 2, 2, PAL.barkDeep);
            }
            px(cx, 19 + bodyX, 39 + torsoY, 22, 3, PAL.goldShine);
            px(cx, 19 + bodyX, 25 + torsoY, 22, 3, teamCloak);
            px(cx, 40 + bodyX, 28 + torsoY, 7, 11, PAL.ink);
            px(cx, 41 + bodyX, 29 + torsoY, 5, 9, PAL.skinMid);

            // Head & Ivy-Grape Wreath
            px(cx, 20 + bodyX, 8 + torsoY, 19, 18, PAL.ink);
            px(cx, 21 + bodyX, 9 + torsoY, 17, 16, PAL.skinMid);
            px(cx, 22 + bodyX, 10 + torsoY, 12, 8, PAL.skinHi);
            px(cx, 19 + bodyX, 6 + torsoY, 21, 7, PAL.ink);
            px(cx, 20 + bodyX, 7 + torsoY, 19, 5, PAL.barkDeep);
            px(cx, 19 + bodyX, 8 + torsoY, 21, 3, PAL.leafMid);
            px(cx, 21 + bodyX, 7 + torsoY, 4, 3, PAL.leafBright);
            px(cx, 35 + bodyX, 7 + torsoY, 4, 3, PAL.leafBright);
            px(cx, 19 + bodyX, 10 + torsoY, 3, 4, PAL.purpBright);
            px(cx, 38 + bodyX, 10 + torsoY, 3, 4, PAL.purpBright);
            px(cx, 24 + bodyX, 14 + torsoY, 4, 3, PAL.ink);
            px(cx, 32 + bodyX, 14 + torsoY, 4, 3, PAL.ink);
            px(cx, 25 + bodyX, 14 + torsoY, 2, 2, PAL.parchment);
            px(cx, 33 + bodyX, 14 + torsoY, 2, 2, PAL.parchment);
            px(cx, 27 + bodyX, 20 + torsoY, 6, 2, PAL.redMid);

            // Thyrsus Staff (tilted back on atk1, bursts grape magic forward on atk2)
            const tx = 46 + (isAtk1 ? -4 : isAtk2 ? 4 : 0);
            const ty = 17 + (isIdle2 ? -2 : isAtk1 ? -4 : isAtk2 ? 2 : 0);
            px(cx, tx, ty, 5, 45, PAL.ink);
            px(cx, tx + 1, ty + 1, 3, 43, PAL.goldMid);
            px(cx, tx + 2, ty + 1, 1, 43, PAL.goldShine);
            px(cx, tx, ty + 7, 5, 3, PAL.leafBright);
            px(cx, tx, ty + 16, 5, 3, PAL.leafBright);
            px(cx, tx - 3, ty - 12, 11, 13, PAL.ink);
            px(cx, tx - 2, ty - 11, 9, 11, PAL.leafMid);
            px(cx, tx - 1, ty - 10, 6, 7, PAL.leafSun);
            px(cx, tx - 3, ty - 3, 4, 5, PAL.purpBright);
            if (isAtk2) {
              px(cx, tx + 7, ty - 9, 6, 6, PAL.purpHi);
              px(cx, tx + 9, ty - 3, 5, 5, PAL.orangeHi);
            }
          });
        }
      });
    });
  });

  // ===================================================================
  // 3. MINIONS (26x30) — Melee & Ranged, Blue & Red, 4 frames each
  // ===================================================================
  (['melee', 'ranged'] as const).forEach((kind) => {
    (['blue', 'red'] as const).forEach((team) => {
      UNIT_FRAMES.forEach(({ id, suffix }) => {
        const isIdle2 = id === 'idle2';
        const isAtk1 = id === 'atk1';
        const isAtk2 = id === 'atk2';
        const by = isIdle2 ? 1 : isAtk2 ? -1 : 0;
        const bx = isAtk1 ? -1 : isAtk2 ? 2 : 0;
        const legOff = isIdle2 ? 1 : isAtk2 ? 2 : 0;

        makeSprite(`minion_${kind}_${team}${suffix}`, 'Minions, Projectiles & Icons', 26, 30, (cx) => {
          const isBlue = team === 'blue';
          const armor = isBlue ? PAL.blueMid : PAL.redMid;
          const armorLight = isBlue ? PAL.blueBright : PAL.redBright;
          const crest = isBlue ? PAL.blueHi : PAL.redHi;

          cx.fillStyle = 'rgba(0,0,0,0.28)';
          cx.beginPath();
          cx.ellipse(13, 28, 9, 3, 0, 0, Math.PI * 2);
          cx.fill();

          // Feet
          px(cx, 7 + bx - legOff, 20, 4, 7, PAL.ink);
          px(cx, 15 + bx + legOff, 20, 4, 7, PAL.ink);

          // Armor torso
          px(cx, 5 + bx, 9 + by, 16, 14, PAL.ink);
          px(cx, 6 + bx, 10 + by, 14, 12, armor);
          px(cx, 6 + bx, 10 + by, 14, 5, armorLight);

          // Face & Helm
          px(cx, 7 + bx, 2 + by, 12, 10, PAL.ink);
          px(cx, 8 + bx, 3 + by, 10, 8, PAL.skinLight);
          px(cx, 9 + bx, 6 + by, 3, 3, PAL.ink);
          px(cx, 14 + bx, 6 + by, 3, 3, PAL.ink);
          px(cx, 7 + bx, 0 + by, 12, 4, PAL.ink);
          px(cx, 8 + bx, 1 + by, 10, 3, crest);

          if (kind === 'melee') {
            if (isAtk2) {
              // Forward halberd slash
              px(cx, 14, 14, 11, 3, PAL.ink);
              px(cx, 20, 10, 5, 9, PAL.stoneHi);
              px(cx, 22, 11, 3, 6, PAL.parchment);
            } else if (isAtk1) {
              px(cx, 18, 6, 3, 16, PAL.ink);
              px(cx, 17, 2, 6, 6, PAL.stoneLight);
              px(cx, 18, 3, 4, 4, PAL.parchment);
            } else {
              px(cx, 21, 10 + by, 3, 16, PAL.ink);
              px(cx, 20, 6 + by, 6, 6, PAL.stoneLight);
              px(cx, 21, 7 + by, 4, 4, PAL.parchment);
            }
          } else {
            const bowX = isAtk2 ? 22 : isAtk1 ? 19 : 21;
            cx.strokeStyle = PAL.ink;
            cx.lineWidth = 2;
            cx.beginPath();
            cx.arc(bowX, 16 + by, 7, -Math.PI / 2, Math.PI / 2);
            cx.stroke();
            cx.strokeStyle = isAtk2 ? crest : PAL.goldBright;
            cx.lineWidth = 1;
            cx.beginPath();
            cx.arc(bowX, 16 + by, 7, -Math.PI / 2, Math.PI / 2);
            cx.stroke();
            if (isAtk2) {
              px(cx, 22, 14, 4, 4, crest);
            }
          }
        });
      });
    });
  });
}
