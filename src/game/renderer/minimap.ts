import { getMapScale } from '../camera';
import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  LANE_END,
  LANE_START,
  MAP_DATA,
  RED_FORGE_POS,
  RED_FOUNTAIN,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import type { MobaEngine } from '../engine';

export function renderMinimap(
  mmCtx: CanvasRenderingContext2D,
  engine: MobaEngine,
  viewW: number,
  viewH: number
) {
  const mapScale = getMapScale(viewW, viewH);
  const worldViewW = viewW / mapScale;
  const worldViewH = viewH / mapScale;
  const fogEnabled = engine.isFogEnabled();
  mmCtx.fillStyle = '#4f7328';
  mmCtx.fillRect(0, 0, 192, 141);
  const sx = 192 / WORLD_WIDTH;
  const sy = 141 / WORLD_HEIGHT;

  mmCtx.strokeStyle = '#8d928b';
  mmCtx.lineWidth = Math.max(4, MAP_DATA.lane.halfWidth * 2 * sx);
  mmCtx.beginPath();
  mmCtx.moveTo(LANE_START.x * sx, LANE_START.y * sy);
  mmCtx.lineTo(LANE_END.x * sx, LANE_END.y * sy);
  mmCtx.stroke();

  for (const obs of engine.obstacles) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(obs.x, obs.y)) continue;
    if (obs.kind === 'forgeBuilding') {
      mmCtx.fillStyle = obs.team === 'red' ? '#f87171' : '#60a5fa';
      mmCtx.fillRect(obs.x * sx - 2.5, obs.y * sy - 2.5, 5, 5);
    } else if (obs.kind === 'goldMine') {
      continue;
    } else if (obs.kind === 'buildingWatchtower') {
      mmCtx.fillStyle = '#bac0bc';
      mmCtx.fillRect(obs.x * sx - 2, obs.y * sy - 2, 4, 4);
    } else {
      mmCtx.fillStyle = '#243d18';
      mmCtx.fillRect(obs.x * sx - 1, obs.y * sy - 1, 2, 2);
    }
  }

  for (const mine of engine.goldMines) {
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(mine.x, mine.y)) continue;
    const mineVisible = !fogEnabled || engine.isWorldPosVisibleToPlayer(mine.x, mine.y);
    const mx = mine.x * sx;
    const my = mine.y * sy;
    mmCtx.fillStyle = mineVisible && mine.cooldownTimer > 0 ? '#78716c' : '#fde047';
    mmCtx.fillRect(mx - 2.5, my - 2.5, 5, 5);
    if (!mineVisible || mine.cooldownTimer <= 0) {
      mmCtx.strokeStyle = mineVisible && mine.progress > 0 ? '#ffffff' : 'rgba(253, 224, 71, 0.7)';
      mmCtx.lineWidth = 1;
      mmCtx.beginPath();
      mmCtx.arc(mx, my, 4.5, 0, Math.PI * 2);
      mmCtx.stroke();
    }
  }

  for (const c of engine.creeps) {
    if (c.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(c)) continue;
    mmCtx.fillStyle = c.kind === 'lion' ? '#f59e0b' : c.kind === 'snake' ? '#4ade80' : '#cbd5e1';
    const r = c.kind === 'lion' ? 3 : 2;
    mmCtx.beginPath();
    mmCtx.arc(c.x * sx, c.y * sy, r, 0, Math.PI * 2);
    mmCtx.fill();
  }

  for (const f of [BLUE_FOUNTAIN, RED_FOUNTAIN]) {
    if (f.deleted) continue;
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(f.x, f.y)) continue;
    mmCtx.fillStyle = f === BLUE_FOUNTAIN ? '#3b82f6' : '#ef4444';
    mmCtx.beginPath();
    mmCtx.arc(f.x * sx, f.y * sy, 5, 0, Math.PI * 2);
    mmCtx.fill();
  }
  for (const forge of [BLUE_FORGE_POS, RED_FORGE_POS]) {
    if (forge.deleted) continue;
    if (fogEnabled && !engine.isWorldPosExploredByPlayer(forge.x, forge.y)) continue;
    mmCtx.fillStyle = forge === BLUE_FORGE_POS ? '#60a5fa' : '#f87171';
    mmCtx.fillRect(forge.x * sx - 2.5, forge.y * sy - 2.5, 5, 5);
  }

  for (const t of engine.towers) {
    if (t.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(t)) continue;
    mmCtx.fillStyle = t.team === 'blue' ? '#93c5fd' : '#fca5a5';
    mmCtx.fillRect(t.x * sx - 3, t.y * sy - 3, 6, 6);
  }

  for (const h of engine.heroes) {
    if (h.hp <= 0) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(h)) continue;
    mmCtx.fillStyle = h.isPlayer ? '#fde047' : h.team === 'blue' ? '#60a5fa' : '#ef4444';
    mmCtx.beginPath();
    mmCtx.arc(h.x * sx, h.y * sy, h.isPlayer ? 4 : 3, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.strokeStyle = '#000';
    mmCtx.lineWidth = 1;
    mmCtx.stroke();
  }

  for (const m of engine.minions) {
    if (m.hp <= 0 || m.hidden) continue;
    if (fogEnabled && !engine.isEntityVisibleToPlayer(m)) continue;
    mmCtx.fillStyle = m.team === 'blue' ? '#60a5fa' : '#f87171';
    mmCtx.fillRect(m.x * sx - 1, m.y * sy - 1, 2, 2);
  }

  if (fogEnabled) {
    const { cols, rows } = engine.getFogDimensions();
    const tileW = 192 / cols;
    const tileH = 141 / rows;
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        const code = engine.getFogCode(c, r);
        if (code === 2) {
          c++;
          continue;
        }
        let end = c + 1;
        while (end < cols && engine.getFogCode(end, r) === code) {
          end++;
        }
        mmCtx.fillStyle = code === 0 ? '#07050b' : 'rgba(7, 5, 11, 0.54)';
        mmCtx.fillRect(
          c * tileW,
          r * tileH,
          Math.ceil((end - c) * tileW + 0.3),
          Math.ceil(tileH + 0.3)
        );
        c = end;
      }
    }
  }

  engine.renderScriptMinimap(mmCtx, 192, 141, WORLD_WIDTH, WORLD_HEIGHT);

  mmCtx.strokeStyle = '#f3ead3';
  mmCtx.lineWidth = 1;
  const vl = (engine.camX - worldViewW / 2) * sx;
  const vt = (engine.camY - worldViewH / 2) * sy;
  mmCtx.strokeRect(vl, vt, worldViewW * sx, worldViewH * sy);
}
