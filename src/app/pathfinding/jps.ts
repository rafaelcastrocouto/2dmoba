import type { Point } from '../types';
import { clamp } from './math';

interface HeapNode {
  idx: number;
  c: number;
  r: number;
  f: number;
}

class MinHeap {
  data: HeapNode[] = [];
  push(node: HeapNode) {
    this.data.push(node);
    let i = this.data.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.data[p].f <= this.data[i].f) break;
      [this.data[p], this.data[i]] = [this.data[i], this.data[p]];
      i = p;
    }
  }
  pop(): HeapNode | undefined {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0 && last) {
      this.data[0] = last;
      let i = 0;
      const len = this.data.length;
      while (true) {
        let s = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < len && this.data[l].f < this.data[s].f) s = l;
        if (r < len && this.data[r].f < this.data[s].f) s = r;
        if (s === i) break;
        [this.data[i], this.data[s]] = [this.data[s], this.data[i]];
        i = s;
      }
    }
    return top;
  }
  get size() {
    return this.data.length;
  }
}

/**
 * Grid-based Jump Point Search (JPS) pathfinder with octile distance heuristic
 * and line-of-sight string-pulling on the tile collision grid.
 */
export class JumpPointFinder {
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  grid: Uint8Array;
  private scratchGScore: Float32Array;
  private scratchClosed: Uint8Array;
  private scratchParent: Int32Array;
  private scratchHeap: MinHeap;

  constructor(cols: number, rows: number, worldWidth: number, worldHeight: number) {
    this.cols = cols;
    this.rows = rows;
    this.cellWidth = worldWidth / cols;
    this.cellHeight = worldHeight / rows;
    const total = cols * rows;
    this.grid = new Uint8Array(total);
    this.scratchGScore = new Float32Array(total);
    this.scratchClosed = new Uint8Array(total);
    this.scratchParent = new Int32Array(total);
    this.scratchHeap = new MinHeap();
  }

  setBlocked(c: number, r: number, b: boolean) {
    if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) {
      this.grid[r * this.cols + c] = b ? 1 : 0;
    }
  }

  setBlockedRect(wx: number, wy: number, halfW: number, halfH: number, blocked = true) {
    const eps = 1e-4;
    const minC = Math.max(0, Math.floor((wx - halfW + eps) / this.cellWidth));
    const maxC = Math.min(this.cols - 1, Math.floor((wx + halfW - eps) / this.cellWidth));
    const minR = Math.max(0, Math.floor((wy - halfH + eps) / this.cellHeight));
    const maxR = Math.min(this.rows - 1, Math.floor((wy + halfH - eps) / this.cellHeight));

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        this.setBlocked(c, r, blocked);
      }
    }
  }

  resolveCircleCollision(pos: { x: number; y: number }, radius: number) {
    const cw = this.cellWidth;
    const ch = this.cellHeight;
    const worldW = this.cols * cw;
    const worldH = this.rows * ch;
    const r = Math.max(1, radius);
    const rSq = r * r;

    pos.x = clamp(pos.x, r, worldW - r);
    pos.y = clamp(pos.y, r, worldH - r);

    for (let iter = 0; iter < 2; iter++) {
      let moved = false;
      const minC = Math.max(0, Math.floor((pos.x - r) / cw));
      const maxC = Math.min(this.cols - 1, Math.floor((pos.x + r) / cw));
      const minR = Math.max(0, Math.floor((pos.y - r) / ch));
      const maxR = Math.min(this.rows - 1, Math.floor((pos.y + r) / ch));

      for (let row = minR; row <= maxR; row++) {
        const top = row * ch;
        const bottom = top + ch;
        for (let col = minC; col <= maxC; col++) {
          if (this.isWalkable(col, row)) continue;
          const left = col * cw;
          const right = left + cw;
          const qx = clamp(pos.x, left, right);
          const qy = clamp(pos.y, top, bottom);
          const dx = pos.x - qx;
          const dy = pos.y - qy;

          if (dx !== 0 && dy !== 0) continue;

          if (dx === 0 && dy === 0) {
            const dLeft = pos.x - left;
            const dRight = right - pos.x;
            const dTop = pos.y - top;
            const dBottom = bottom - pos.y;
            let bestDist = Infinity;
            let bestX = pos.x;
            let bestY = pos.y;

            if (this.isWalkable(col - 1, row) && dLeft < bestDist) {
              bestDist = dLeft;
              bestX = left - r;
              bestY = pos.y;
            }
            if (this.isWalkable(col + 1, row) && dRight < bestDist) {
              bestDist = dRight;
              bestX = right + r;
              bestY = pos.y;
            }
            if (this.isWalkable(col, row - 1) && dTop < bestDist) {
              bestDist = dTop;
              bestX = pos.x;
              bestY = top - r;
            }
            if (this.isWalkable(col, row + 1) && dBottom < bestDist) {
              bestDist = dBottom;
              bestX = pos.x;
              bestY = bottom + r;
            }

            if (bestDist < Infinity) {
              pos.x = bestX;
              pos.y = bestY;
            } else {
              const nw = this.findNearestWalkable(col, row);
              if (nw.c !== col || nw.r !== row) {
                const pt = this.gridToWorld(nw.c, nw.r);
                pos.x = pt.x;
                pos.y = pt.y;
              }
            }
            moved = true;
          } else if (dx !== 0) {
            if (Math.abs(dx) < r) {
              pos.x = dx > 0 ? right + r : left - r;
              moved = true;
            }
          } else if (Math.abs(dy) < r) {
            pos.y = dy > 0 ? bottom + r : top - r;
            moved = true;
          }
        }
      }

      const cMin2 = Math.max(0, Math.floor((pos.x - r) / cw));
      const cMax2 = Math.min(this.cols - 1, Math.floor((pos.x + r) / cw));
      const rMin2 = Math.max(0, Math.floor((pos.y - r) / ch));
      const rMax2 = Math.min(this.rows - 1, Math.floor((pos.y + r) / ch));

      for (let row = rMin2; row <= rMax2; row++) {
        const top = row * ch;
        const bottom = top + ch;
        for (let col = cMin2; col <= cMax2; col++) {
          if (this.isWalkable(col, row)) continue;
          const left = col * cw;
          const right = left + cw;
          const qx = clamp(pos.x, left, right);
          const qy = clamp(pos.y, top, bottom);
          const dx = pos.x - qx;
          const dy = pos.y - qy;
          const distSq = dx * dx + dy * dy;
          if (distSq > 1e-8 && distSq < rSq) {
            const d = Math.sqrt(distSq);
            pos.x = qx + (dx / d) * r;
            pos.y = qy + (dy / d) * r;
            moved = true;
          }
        }
      }

      pos.x = clamp(pos.x, r, worldW - r);
      pos.y = clamp(pos.y, r, worldH - r);
      if (!moved) break;
    }
  }

  isWalkable(c: number, r: number): boolean {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return false;
    return this.grid[r * this.cols + c] === 0;
  }

  worldToGrid(wx: number, wy: number) {
    return {
      c: Math.max(0, Math.min(this.cols - 1, Math.floor(wx / this.cellWidth))),
      r: Math.max(0, Math.min(this.rows - 1, Math.floor(wy / this.cellHeight))),
    };
  }

  gridToWorld(c: number, r: number): Point {
    return { x: (c + 0.5) * this.cellWidth, y: (r + 0.5) * this.cellHeight };
  }

  getCellBounds(c: number, r: number) {
    return {
      left: c * this.cellWidth,
      right: (c + 1) * this.cellWidth,
      top: r * this.cellHeight,
      bottom: (r + 1) * this.cellHeight,
    };
  }

  findNearestWalkable(c: number, r: number) {
    if (this.isWalkable(c, r)) return { c, r };
    for (let rad = 1; rad <= 10; rad++) {
      let bestC = c;
      let bestR = r;
      let bestDistSq = Infinity;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
          if (!this.isWalkable(c + dc, r + dr)) continue;
          const distSq = dc * dc + dr * dr;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestC = c + dc;
            bestR = r + dr;
          }
        }
      }
      if (bestDistSq < Infinity) return { c: bestC, r: bestR };
    }
    return { c, r };
  }

  octile(c1: number, r1: number, c2: number, r2: number): number {
    const dx = Math.abs(c1 - c2);
    const dy = Math.abs(r1 - r2);
    const diagonal = Math.min(dx, dy) * Math.hypot(this.cellWidth, this.cellHeight);
    return diagonal + Math.abs(dx - dy) * (dx > dy ? this.cellWidth : this.cellHeight);
  }

  getSuccessors(c: number, r: number, pc: number, pr: number): [number, number][] {
    const nbrs: [number, number][] = [];
    if (pc === -1) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          if (dc && dr) {
            if (this.isWalkable(c + dc, r) && this.isWalkable(c, r + dr) && this.isWalkable(c + dc, r + dr)) {
              nbrs.push([c + dc, r + dr]);
            }
          } else if (this.isWalkable(c + dc, r + dr)) {
            nbrs.push([c + dc, r + dr]);
          }
        }
      }
      return nbrs;
    }
    const dx = Math.sign(c - pc);
    const dy = Math.sign(r - pr);
    if (dx && dy) {
      if (this.isWalkable(c, r + dy)) nbrs.push([c, r + dy]);
      if (this.isWalkable(c + dx, r)) nbrs.push([c + dx, r]);
      if (this.isWalkable(c, r + dy) && this.isWalkable(c + dx, r) && this.isWalkable(c + dx, r + dy)) {
        nbrs.push([c + dx, r + dy]);
      }
    } else if (dx) {
      const walkAhead = this.isWalkable(c + dx, r);
      if (walkAhead) nbrs.push([c + dx, r]);
      if (this.isWalkable(c, r + 1) && !this.isWalkable(c - dx, r + 1)) {
        nbrs.push([c, r + 1]);
        if (walkAhead && this.isWalkable(c + dx, r + 1)) nbrs.push([c + dx, r + 1]);
      }
      if (this.isWalkable(c, r - 1) && !this.isWalkable(c - dx, r - 1)) {
        nbrs.push([c, r - 1]);
        if (walkAhead && this.isWalkable(c + dx, r - 1)) nbrs.push([c + dx, r - 1]);
      }
    } else if (dy) {
      const walkAhead = this.isWalkable(c, r + dy);
      if (walkAhead) nbrs.push([c, r + dy]);
      if (this.isWalkable(c + 1, r) && !this.isWalkable(c + 1, r - dy)) {
        nbrs.push([c + 1, r]);
        if (walkAhead && this.isWalkable(c + 1, r + dy)) nbrs.push([c + 1, r + dy]);
      }
      if (this.isWalkable(c - 1, r) && !this.isWalkable(c - 1, r - dy)) {
        nbrs.push([c - 1, r]);
        if (walkAhead && this.isWalkable(c - 1, r + dy)) nbrs.push([c - 1, r + dy]);
      }
    }
    return nbrs;
  }

  jump(c: number, r: number, dc: number, dr: number, gc: number, gr: number): [number, number] | null {
    let nc = c + dc;
    let nr = r + dr;
    while (true) {
      if (!this.isWalkable(nc, nr)) return null;
      if (dc && dr && (!this.isWalkable(nc - dc, nr) || !this.isWalkable(nc, nr - dr))) return null;
      if (nc === gc && nr === gr) return [nc, nr];
      if (dc && dr) {
        if (this.jump(nc, nr, dc, 0, gc, gr) !== null || this.jump(nc, nr, 0, dr, gc, gr) !== null) {
          return [nc, nr];
        }
      } else if (dc) {
        if (
          (this.isWalkable(nc, nr + 1) && !this.isWalkable(nc - dc, nr + 1)) ||
          (this.isWalkable(nc, nr - 1) && !this.isWalkable(nc - dc, nr - 1))
        ) {
          return [nc, nr];
        }
      } else {
        if (
          (this.isWalkable(nc + 1, nr) && !this.isWalkable(nc + 1, nr - dr)) ||
          (this.isWalkable(nc - 1, nr) && !this.isWalkable(nc - 1, nr - dr))
        ) {
          return [nc, nr];
        }
      }
      nc += dc;
      nr += dr;
    }
  }

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const start = this.worldToGrid(x1, y1);
    const end = this.worldToGrid(x2, y2);
    if (!this.isWalkable(start.c, start.r) || !this.isWalkable(end.c, end.r)) return false;
    const steps = Math.ceil(
      Math.hypot(x2 - x1, y2 - y1) / (Math.min(this.cellWidth, this.cellHeight) * 0.25)
    );
    let prevC = start.c;
    let prevR = start.r;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const g = this.worldToGrid(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      if (!this.isWalkable(g.c, g.r)) return false;
      if (
        g.c !== prevC &&
        g.r !== prevR &&
        (!this.isWalkable(prevC, g.r) || !this.isWalkable(g.c, prevR))
      ) {
        return false;
      }
      prevC = g.c;
      prevR = g.r;
    }
    return true;
  }

  findPath(sx: number, sy: number, gx: number, gy: number): Point[] {
    if (this.hasLineOfSight(sx, sy, gx, gy)) return [{ x: gx, y: gy }];
    const sRaw = this.worldToGrid(sx, sy);
    const gRaw = this.worldToGrid(gx, gy);
    const start = this.findNearestWalkable(sRaw.c, sRaw.r);
    const goal = this.findNearestWalkable(gRaw.c, gRaw.r);
    if (start.c === goal.c && start.r === goal.r) return [this.gridToWorld(goal.c, goal.r)];

    const total = this.cols * this.rows;
    if (this.scratchGScore.length !== total) {
      this.scratchGScore = new Float32Array(total);
      this.scratchClosed = new Uint8Array(total);
      this.scratchParent = new Int32Array(total);
    }
    const gScore = this.scratchGScore;
    const closed = this.scratchClosed;
    const parent = this.scratchParent;
    gScore.fill(Infinity);
    closed.fill(0);
    parent.fill(-1);
    const si = start.r * this.cols + start.c;
    const gi = goal.r * this.cols + goal.c;
    gScore[si] = 0;
    const open = this.scratchHeap;
    open.data.length = 0;
    open.push({ idx: si, c: start.c, r: start.r, f: this.octile(start.c, start.r, goal.c, goal.r) });
    while (open.size > 0) {
      const cur = open.pop()!;
      if (cur.idx === gi) {
        const pts: Point[] = [];
        let tr = gi;
        while (tr !== -1 && tr !== si) {
          pts.push(this.gridToWorld(tr % this.cols, Math.floor(tr / this.cols)));
          tr = parent[tr];
        }
        pts.reverse();
        if (pts.length > 0 && this.isWalkable(gRaw.c, gRaw.r)) pts[pts.length - 1] = { x: gx, y: gy };
        const sm: Point[] = [];
        let anchor: Point = { x: sx, y: sy };
        for (let i = 0; i < pts.length; i++) {
          if (i === pts.length - 1 || !this.hasLineOfSight(anchor.x, anchor.y, pts[i + 1].x, pts[i + 1].y)) {
            sm.push(pts[i]);
            anchor = pts[i];
          }
        }
        return sm.length > 0 ? sm : [{ x: gx, y: gy }];
      }
      if (closed[cur.idx]) continue;
      closed[cur.idx] = 1;
      const pi = parent[cur.idx];
      const pc = pi === -1 ? -1 : pi % this.cols;
      const pr = pi === -1 ? -1 : Math.floor(pi / this.cols);
      const nbrs = this.getSuccessors(cur.c, cur.r, pc, pr);
      for (const [nc, nr] of nbrs) {
        const jp = this.jump(cur.c, cur.r, Math.sign(nc - cur.c), Math.sign(nr - cur.r), goal.c, goal.r);
        if (!jp) continue;
        const [jc, jr] = jp;
        const ji = jr * this.cols + jc;
        if (closed[ji]) continue;
        const ng =
          gScore[cur.idx] +
          Math.hypot((jc - cur.c) * this.cellWidth, (jr - cur.r) * this.cellHeight);
        if (ng < gScore[ji]) {
          gScore[ji] = ng;
          parent[ji] = cur.idx;
          open.push({ idx: ji, c: jc, r: jr, f: ng + this.octile(jc, jr, goal.c, goal.r) });
        }
      }
    }

    return [];
  }
}
