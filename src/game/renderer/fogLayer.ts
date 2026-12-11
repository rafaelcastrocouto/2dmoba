import type { AutotileSetDef } from '../atlas';
import { computeAutotileMask, getAutotileTileCanvas, resolveAutotileSet } from '../autotile';
import { CELL_SIZE, getMapSettings, MAP_DATA } from '../constants';
import type { MobaEngine } from '../engine';
import { worldToScreen } from './helpers';

export function renderFogOfWarLayer(
  ctx: CanvasRenderingContext2D,
  engine: MobaEngine,
  c0: number,
  c1: number,
  r0: number,
  r1: number,
  viewW: number,
  viewH: number,
  autotileSets: AutotileSetDef[] | undefined
) {
  const { cols, rows } = engine.getFogDimensions();
  if (cols <= 0 || rows <= 0) return;

  const settings = getMapSettings(MAP_DATA);
  const fogAutoSet = resolveAutotileSet(settings.fogAutotileSetId, autotileSets, 'fog_auto');
  const minC = Math.max(0, c0 - 1);
  const maxC = Math.min(cols - 1, c1 + 1);
  const minR = Math.max(0, r0 - 1);
  const maxR = Math.min(rows - 1, r1 + 1);

  // Pass 1: Explored half-opacity fog ('H' = 1) + edge shroud ('F' = 0 bordering 'H'/'N')
  ctx.save();
  ctx.globalAlpha = 0.54;
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const code = engine.getFogCode(c, r);
      if (code === 2) continue;
      if (code === 0 && engine.isDeepFogCell(c, r)) continue;
      const sp = worldToScreen(
        c * CELL_SIZE,
        r * CELL_SIZE,
        engine.camX,
        engine.camY,
        viewW,
        viewH
      );
      const dx = Math.round(sp.x);
      const dy = Math.round(sp.y);
      if (fogAutoSet) {
        const mask = computeAutotileMask((nc, nr) => engine.getFogCode(nc, nr) !== 2, c, r);
        const tileCanvas = getAutotileTileCanvas(fogAutoSet, mask);
        if (tileCanvas) {
          ctx.drawImage(tileCanvas, dx, dy, CELL_SIZE, CELL_SIZE);
          continue;
        }
      }
      ctx.fillStyle = '#07050b';
      ctx.fillRect(dx, dy, CELL_SIZE, CELL_SIZE);
    }
  }

  // Pass 2: Full starting/unexplored fog ('F' = 0) at 100% opacity
  ctx.globalAlpha = 1;
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      if (engine.getFogCode(c, r) !== 0) continue;
      const sp = worldToScreen(
        c * CELL_SIZE,
        r * CELL_SIZE,
        engine.camX,
        engine.camY,
        viewW,
        viewH
      );
      const dx = Math.round(sp.x);
      const dy = Math.round(sp.y);
      if (fogAutoSet) {
        const mask = computeAutotileMask((nc, nr) => engine.getFogCode(nc, nr) === 0, c, r);
        const tileCanvas = getAutotileTileCanvas(fogAutoSet, mask);
        if (tileCanvas) {
          ctx.drawImage(tileCanvas, dx, dy, CELL_SIZE, CELL_SIZE);
          continue;
        }
      }
      ctx.fillStyle = '#07050b';
      ctx.fillRect(dx, dy, CELL_SIZE, CELL_SIZE);
    }
  }
  ctx.restore();
}
