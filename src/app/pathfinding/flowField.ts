import type { JumpPointFinder } from './jps';

function hasGridSupercoverLOS(
  jps: JumpPointFinder,
  c1: number,
  r1: number,
  c2: number,
  r2: number
): boolean {
  if (c1 === c2 && r1 === r2) return jps.isWalkable(c1, r1);
  let c = c1;
  let r = r1;
  const dx = c2 - c1;
  const dy = r2 - r1;
  const stepC = Math.sign(dx);
  const stepR = Math.sign(dy);
  const tDeltaC = stepC === 0 ? Infinity : Math.abs(1 / dx);
  const tDeltaR = stepR === 0 ? Infinity : Math.abs(1 / dy);
  let tMaxC = stepC === 0 ? Infinity : 0.5 * tDeltaC;
  let tMaxR = stepR === 0 ? Infinity : 0.5 * tDeltaR;
  const maxSteps = Math.abs(dx) + Math.abs(dy) + 2;

  for (let i = 0; i < maxSteps; i++) {
    if (c === c2 && r === r2) return true;
    if (Math.abs(tMaxC - tMaxR) < 0.08) {
      if (!jps.isWalkable(c + stepC, r) || !jps.isWalkable(c, r + stepR)) return false;
      c += stepC;
      r += stepR;
      tMaxC += tDeltaC;
      tMaxR += tDeltaR;
    } else if (tMaxC < tMaxR) {
      c += stepC;
      tMaxC += tDeltaC;
    } else {
      r += stepR;
      tMaxR += tDeltaR;
    }
    if (!jps.isWalkable(c, r)) return false;
  }
  return c === c2 && r === r2;
}

/**
 * Grid Vector Flow Field built by running a single backward BFS pass from a destination point,
 * storing a normalized 2D directional vector in every cell for O(1) lane minion steering.
 */
export class VectorFlowField {
  readonly targetX: number;
  readonly targetY: number;
  readonly goalCol: number;
  readonly goalRow: number;
  readonly cols: number;
  readonly rows: number;
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly distances: Int32Array;
  readonly dirX: Float32Array;
  readonly dirY: Float32Array;

  constructor(jps: JumpPointFinder, targetX: number, targetY: number) {
    this.targetX = targetX;
    this.targetY = targetY;
    this.cols = jps.cols;
    this.rows = jps.rows;
    this.cellWidth = jps.cellWidth;
    this.cellHeight = jps.cellHeight;

    const total = this.cols * this.rows;
    this.distances = new Int32Array(total).fill(-1);
    this.dirX = new Float32Array(total);
    this.dirY = new Float32Array(total);

    const gRaw = jps.worldToGrid(targetX, targetY);
    const rawWalkable = jps.isWalkable(gRaw.c, gRaw.r);
    const goal = jps.findNearestWalkable(gRaw.c, gRaw.r);
    const gc = goal.c;
    const gr = goal.r;
    this.goalCol = gc;
    this.goalRow = gr;
    const gi = gr * this.cols + gc;

    const goalX = rawWalkable ? targetX : (gc + 0.5) * this.cellWidth;
    const goalY = rawWalkable ? targetY : (gr + 0.5) * this.cellHeight;

    const queue = new Int32Array(total);
    const pivotC = new Int16Array(total);
    const pivotR = new Int16Array(total);
    const pivotCost = new Float32Array(total);
    const totalCost = new Float32Array(total);

    this.distances[gi] = 0;
    pivotC[gi] = gc;
    pivotR[gi] = gr;
    pivotCost[gi] = 0;
    totalCost[gi] = 0;

    let head = 0;
    let tail = 0;
    queue[tail++] = gi;

    const cardDc = [1, -1, 0, 0];
    const cardDr = [0, 0, 1, -1];

    while (head < tail) {
      const ci = queue[head++];
      const c = ci % this.cols;
      const r = (ci / this.cols) | 0;
      const d = this.distances[ci];

      for (let k = 0; k < 4; k++) {
        const nc = c + cardDc[k];
        const nr = r + cardDr[k];
        if (!jps.isWalkable(nc, nr)) continue;
        const ni = nr * this.cols + nc;
        if (this.distances[ni] === -1) {
          this.distances[ni] = d + 1;
          queue[tail++] = ni;
        }
      }

      if (ci === gi) continue;

      let bestCost = Infinity;
      let bestPc = gc;
      let bestPr = gr;
      let bestPCost = 0;
      let fallbackDc = 0;
      let fallbackDr = 0;
      let fallbackCost = Infinity;
      let lastTestedPivotKey = -1;
      let lastTestedLos = false;

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dc === 0 && dr === 0) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (!jps.isWalkable(nc, nr)) continue;
          if (dc !== 0 && dr !== 0 && (!jps.isWalkable(c + dc, r) || !jps.isWalkable(c, r + dr))) {
            continue;
          }
          const ni = nr * this.cols + nc;
          const nd = this.distances[ni];
          if (nd === -1 || nd >= d) continue;

          const stepCost = totalCost[ni] + Math.hypot(dc, dr);
          if (stepCost < fallbackCost) {
            fallbackCost = stepCost;
            fallbackDc = dc;
            fallbackDr = dr;
          }

          const pc = pivotC[ni];
          const pr = pivotR[ni];
          const pKey = pr * this.cols + pc;
          let los: boolean;
          if (pKey === lastTestedPivotKey) {
            los = lastTestedLos;
          } else {
            los = hasGridSupercoverLOS(jps, c, r, pc, pr);
            lastTestedPivotKey = pKey;
            lastTestedLos = los;
          }

          if (los) {
            const cand = pivotCost[ni] + Math.hypot(c - pc, r - pr);
            if (cand < bestCost) {
              bestCost = cand;
              bestPc = pc;
              bestPr = pr;
              bestPCost = pivotCost[ni];
            }
          } else if (stepCost < bestCost) {
            bestCost = stepCost;
            bestPc = nc;
            bestPr = nr;
            bestPCost = totalCost[ni];
          }
        }
      }

      pivotC[ci] = bestPc;
      pivotR[ci] = bestPr;
      pivotCost[ci] = bestPCost;
      totalCost[ci] = bestCost;

      const wx = (c + 0.5) * this.cellWidth;
      const wy = (r + 0.5) * this.cellHeight;
      const px = bestPc === gc && bestPr === gr ? goalX : (bestPc + 0.5) * this.cellWidth;
      const py = bestPc === gc && bestPr === gr ? goalY : (bestPr + 0.5) * this.cellHeight;
      let vx = px - wx;
      let vy = py - wy;

      if (vx > 0 && !jps.isWalkable(c + 1, r)) vx = 0;
      if (vx < 0 && !jps.isWalkable(c - 1, r)) vx = 0;
      if (vy > 0 && !jps.isWalkable(c, r + 1)) vy = 0;
      if (vy < 0 && !jps.isWalkable(c, r - 1)) vy = 0;
      const sx = vx > 0.05 ? 1 : vx < -0.05 ? -1 : 0;
      const sy = vy > 0.05 ? 1 : vy < -0.05 ? -1 : 0;
      if (sx !== 0 && sy !== 0 && !jps.isWalkable(c + sx, r + sy)) {
        if (Math.abs(vx) >= Math.abs(vy)) vy = 0;
        else vx = 0;
      }

      let len = Math.hypot(vx, vy);
      if (len < 1e-4 && (fallbackDc !== 0 || fallbackDr !== 0)) {
        vx = fallbackDc;
        vy = fallbackDr;
        len = Math.hypot(vx, vy);
      }
      if (len > 1e-6) {
        this.dirX[ci] = vx / len;
        this.dirY[ci] = vy / len;
      }
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        if (idx === gi) {
          const vx = targetX - (c + 0.5) * this.cellWidth;
          const vy = targetY - (r + 0.5) * this.cellHeight;
          const len = Math.hypot(vx, vy);
          if (len > 1e-6) {
            this.dirX[idx] = vx / len;
            this.dirY[idx] = vy / len;
          }
          continue;
        }
        if (this.distances[idx] !== -1) continue;

        let bestCost = Infinity;
        let bvx = 0;
        let bvy = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dc === 0 && dr === 0) continue;
            const nc = c + dc;
            const nr = r + dr;
            if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
            const ni = nr * this.cols + nc;
            if (this.distances[ni] !== -1 && totalCost[ni] < bestCost) {
              bestCost = totalCost[ni];
              const len = Math.hypot(dc, dr);
              bvx = dc / len;
              bvy = dr / len;
            }
          }
        }
        if (bestCost < Infinity) {
          this.dirX[idx] = bvx;
          this.dirY[idx] = bvy;
        } else {
          const vx = targetX - (c + 0.5) * this.cellWidth;
          const vy = targetY - (r + 0.5) * this.cellHeight;
          const len = Math.hypot(vx, vy);
          if (len > 1e-6) {
            this.dirX[idx] = vx / len;
            this.dirY[idx] = vy / len;
          }
        }
      }
    }
  }

  getCellIndex(wx: number, wy: number): number {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor(wx / this.cellWidth)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor(wy / this.cellHeight)));
    return r * this.cols + c;
  }

  sample(wx: number, wy: number): { vx: number; vy: number } {
    const idx = this.getCellIndex(wx, wy);
    return { vx: this.dirX[idx], vy: this.dirY[idx] };
  }
}
