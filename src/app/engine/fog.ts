import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  CELL_SIZE,
  getGameSettings,
  GRID_COLS,
  GRID_ROWS,
  HERO_CONFIGS,
  MAP_DATA,
  RED_FORGE_POS,
  RED_FOUNTAIN,
} from '../constants';
import { clamp } from '../pathfinding';
import type { CombatEntity, Team } from '../types';
import { isTower } from './math';
import type { EngineInternals } from './types';

export function hasFogGrid(engine: EngineInternals): boolean {
  return (
    engine.fogCols > 0 &&
    engine.fogRows > 0 &&
    engine.fogGrid.length === engine.fogCols * engine.fogRows
  );
}

export function isFogEnabled(engine: EngineInternals): boolean {
  return getGameSettings(MAP_DATA).fogOfWar && hasFogGrid(engine);
}

export function getFogCode(engine: EngineInternals, col: number, row: number): number {
  if (!isFogEnabled(engine)) return 2;
  const cc = clamp(col, 0, engine.fogCols - 1);
  const rr = clamp(row, 0, engine.fogRows - 1);
  return engine.fogGrid[rr * engine.fogCols + cc];
}

export function isDeepFogCell(engine: EngineInternals, col: number, row: number): boolean {
  if (!isFogEnabled(engine)) return false;
  if (col < 0 || col >= engine.fogCols || row < 0 || row >= engine.fogRows) return false;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (getFogCode(engine, col + dc, row + dr) !== 0) return false;
    }
  }
  return true;
}

export function isWorldPosVisibleToPlayer(engine: EngineInternals, wx: number, wy: number): boolean {
  if (!isFogEnabled(engine)) return true;
  const col = clamp(Math.floor(wx / CELL_SIZE), 0, engine.fogCols - 1);
  const row = clamp(Math.floor(wy / CELL_SIZE), 0, engine.fogRows - 1);
  return engine.fogGrid[row * engine.fogCols + col] === 2;
}

export function isWorldPosExploredByPlayer(engine: EngineInternals, wx: number, wy: number): boolean {
  if (!isFogEnabled(engine)) return true;
  const col = clamp(Math.floor(wx / CELL_SIZE), 0, engine.fogCols - 1);
  const row = clamp(Math.floor(wy / CELL_SIZE), 0, engine.fogRows - 1);
  return engine.fogGrid[row * engine.fogCols + col] !== 0;
}

export function isEntityVisibleToPlayer(engine: EngineInternals, e: CombatEntity): boolean {
  if (!isFogEnabled(engine)) return true;
  const playerTeam = engine.getPlayer()?.team ?? 'blue';
  if (e.team === playerTeam) return true;
  if (isTower(e)) return isWorldPosExploredByPlayer(engine, e.x, e.y);
  return isWorldPosVisibleToPlayer(engine, e.x, e.y);
}

export function revealFogCircle(
  engine: EngineInternals,
  wx: number,
  wy: number,
  radius: number
): void {
  if (!hasFogGrid(engine) || radius <= 0) return;
  const minC = clamp(Math.floor((wx - radius) / CELL_SIZE), 0, engine.fogCols - 1);
  const maxC = clamp(Math.floor((wx + radius) / CELL_SIZE), 0, engine.fogCols - 1);
  const minR = clamp(Math.floor((wy - radius) / CELL_SIZE), 0, engine.fogRows - 1);
  const maxR = clamp(Math.floor((wy + radius) / CELL_SIZE), 0, engine.fogRows - 1);
  const radiusSq = radius * radius;
  for (let r = minR; r <= maxR; r++) {
    const cy = (r + 0.5) * CELL_SIZE;
    const dy = cy - wy;
    const dySq = dy * dy;
    const rowOffset = r * engine.fogCols;
    for (let c = minC; c <= maxC; c++) {
      const cx = (c + 0.5) * CELL_SIZE;
      const dx = cx - wx;
      if (dx * dx + dySq <= radiusSq) {
        engine.fogGrid[rowOffset + c] = 2;
      }
    }
  }
}

export function initFogGrid(engine: EngineInternals, initialRows?: string[]): void {
  engine.fogCols = Math.max(1, GRID_COLS);
  engine.fogRows = Math.max(1, GRID_ROWS);
  engine.fogGrid = new Uint8Array(engine.fogCols * engine.fogRows);
  if (Array.isArray(initialRows) && initialRows.length > 0) {
    const rows = Math.min(engine.fogRows, initialRows.length);
    for (let r = 0; r < rows; r++) {
      const line = initialRows[r];
      if (typeof line !== 'string') continue;
      const cols = Math.min(engine.fogCols, line.length);
      const rowOffset = r * engine.fogCols;
      for (let c = 0; c < cols; c++) {
        const ch = line[c];
        engine.fogGrid[rowOffset + c] = ch === 'N' ? 2 : ch === 'H' ? 1 : 0;
      }
    }
  }
  updateFogOfWar(engine);
}

export function exportFogGrid(engine: EngineInternals): string[] {
  if (!hasFogGrid(engine)) return [];
  const out: string[] = new Array(engine.fogRows);
  for (let r = 0; r < engine.fogRows; r++) {
    const rowOffset = r * engine.fogCols;
    let line = '';
    for (let c = 0; c < engine.fogCols; c++) {
      const code = engine.fogGrid[rowOffset + c];
      line += code === 2 ? 'N' : code === 1 ? 'H' : 'F';
    }
    out[r] = line;
  }
  return out;
}

export function updateFogOfWar(engine: EngineInternals): void {
  if (engine.fogCols !== GRID_COLS || engine.fogRows !== GRID_ROWS || !hasFogGrid(engine)) {
    engine.fogCols = Math.max(1, GRID_COLS);
    engine.fogRows = Math.max(1, GRID_ROWS);
    engine.fogGrid = new Uint8Array(engine.fogCols * engine.fogRows);
  }
  if (!getGameSettings(MAP_DATA).fogOfWar) return;

  // Downgrade previously active sight tiles ('N' = 2) to explored half-fog ('H' = 1)
  for (let i = 0; i < engine.fogGrid.length; i++) {
    if (engine.fogGrid[i] === 2) engine.fogGrid[i] = 1;
  }

  const playerTeam: Team = engine.getPlayer()?.team ?? 'blue';
  for (const h of engine.heroes) {
    if (h.hp <= 0 || h.respawnTimer > 0 || h.team !== playerTeam) continue;
    revealFogCircle(engine, h.x, h.y, h.sightRange || HERO_CONFIGS[h.heroId]?.sightRange || 450);
  }
  for (const m of engine.minions) {
    if (m.hp <= 0 || m.team !== playerTeam) continue;
    revealFogCircle(engine, m.x, m.y, m.sightRange || (m.isSummon ? 260 : 280));
  }
  for (const t of engine.towers) {
    if (t.hp <= 0 || t.team !== playerTeam) continue;
    revealFogCircle(engine, t.x, t.y, t.sightRange || 420);
  }

  const allyFountain = playerTeam === 'blue' ? BLUE_FOUNTAIN : RED_FOUNTAIN;
  if (!allyFountain.deleted) revealFogCircle(engine, allyFountain.x, allyFountain.y, 420);
  const allyForge = playerTeam === 'blue' ? BLUE_FORGE_POS : RED_FORGE_POS;
  if (!allyForge.deleted) revealFogCircle(engine, allyForge.x, allyForge.y, 300);

  for (const obs of engine.obstacles) {
    if (obs.kind === 'buildingWatchtower' && (!obs.team || obs.team === playerTeam)) {
      revealFogCircle(engine, obs.x, obs.y, 520);
    } else if (obs.kind === 'forgeBuilding' && (!obs.team || obs.team === playerTeam)) {
      revealFogCircle(engine, obs.x, obs.y, 300);
    }
  }
  for (const mine of engine.goldMines) {
    if (mine.owner === playerTeam) {
      revealFogCircle(engine, mine.x, mine.y, 320);
    }
  }

  const scriptCircles: { x: number; y: number; radius: number }[] = [];
  engine.scriptRuntime.onCollectFogVision(engine, scriptCircles);
  for (const vc of scriptCircles) {
    if (vc && Number.isFinite(vc.x) && Number.isFinite(vc.y) && vc.radius > 0) {
      revealFogCircle(engine, vc.x, vc.y, vc.radius);
    }
  }
}
