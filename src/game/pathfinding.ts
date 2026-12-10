import {
  CELL_SIZE,
  decodeCustomLayerTiles,
  getMapDebris,
  getMapObstacles,
  getMapPaths,
  GRID_COLS,
  GRID_ROWS,
  MAP_DATA,
  type MapData,
  type MapPath,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { FloorDebris, Obstacle, Point, type UnitLane } from './types';

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);

export function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp((wx * vx + wy * vy) / lenSq, 0, 1) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

/**
 * Spatial index for static circular obstacles (rocks, trees, towers).
 * Tracks `maxItemRadius` per node so `queryCircle` never misses oversized props whose centers
 * lie in neighboring quadrants.
 */
export class Quadtree<T extends { x: number; y: number; radius?: number }> {
  x: number;
  y: number;
  w: number;
  h: number;
  capacity: number;
  maxDepth: number;
  depth: number;
  maxItemRadius = 0;
  items: T[] = [];
  divided = false;
  nw: Quadtree<T> | null = null;
  ne: Quadtree<T> | null = null;
  sw: Quadtree<T> | null = null;
  se: Quadtree<T> | null = null;
  private queryCache = new Map<number, T[]>();

  constructor(x: number, y: number, w: number, h: number, capacity = 6, maxDepth = 6, depth = 0) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.capacity = capacity;
    this.maxDepth = maxDepth;
    this.depth = depth;
  }

  clear() {
    this.items.length = 0;
    this.maxItemRadius = 0;
    this.divided = false;
    this.nw = this.ne = this.sw = this.se = null;
    if (this.depth === 0 && this.queryCache.size > 0) this.queryCache.clear();
  }

  contains(px: number, py: number) {
    return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h;
  }

  intersectsCircle(cx: number, cy: number, r: number) {
    const qx = Math.max(this.x, Math.min(cx, this.x + this.w));
    const qy = Math.max(this.y, Math.min(cy, this.y + this.h));
    return (cx - qx) ** 2 + (cy - qy) ** 2 <= r * r;
  }

  subdivide() {
    const hw = this.w / 2;
    const hh = this.h / 2;
    const d = this.depth + 1;
    this.nw = new Quadtree<T>(this.x, this.y, hw, hh, this.capacity, this.maxDepth, d);
    this.ne = new Quadtree<T>(this.x + hw, this.y, hw, hh, this.capacity, this.maxDepth, d);
    this.sw = new Quadtree<T>(this.x, this.y + hh, hw, hh, this.capacity, this.maxDepth, d);
    this.se = new Quadtree<T>(this.x + hw, this.y + hh, hw, hh, this.capacity, this.maxDepth, d);
    this.divided = true;
  }

  insert(item: T): boolean {
    if (!this.contains(item.x, item.y)) return false;
    if (this.depth === 0 && this.queryCache.size > 0) this.queryCache.clear();
    this.maxItemRadius = Math.max(this.maxItemRadius, item.radius || 0);
    if (this.items.length < this.capacity || this.depth >= this.maxDepth) {
      this.items.push(item);
      return true;
    }
    if (!this.divided) this.subdivide();
    return (
      this.nw!.insert(item) ||
      this.ne!.insert(item) ||
      this.sw!.insert(item) ||
      this.se!.insert(item)
    );
  }

  private collectCircle(cx: number, cy: number, r: number, found: T[]) {
    if (!this.intersectsCircle(cx, cy, r + this.maxItemRadius)) return;
    for (const it of this.items) {
      const reach = r + (it.radius || 0);
      if ((it.x - cx) ** 2 + (it.y - cy) ** 2 <= reach * reach) found.push(it);
    }
    if (this.divided) {
      this.nw!.collectCircle(cx, cy, r, found);
      this.ne!.collectCircle(cx, cy, r, found);
      this.sw!.collectCircle(cx, cy, r, found);
      this.se!.collectCircle(cx, cy, r, found);
    }
  }

  queryCircle(cx: number, cy: number, r: number, found: T[] = []): T[] {
    const bucketRange = Math.ceil(r);
    const col = Math.floor((cx - this.x) / CELL_SIZE);
    const row = Math.floor((cy - this.y) / CELL_SIZE);
    if (
      this.depth === 0 &&
      col >= 0 &&
      col < 4096 &&
      row >= 0 &&
      row < 4096 &&
      bucketRange >= 0 &&
      bucketRange < 65536
    ) {
      const key = (bucketRange * 4096 + row) * 4096 + col;
      let bucket = this.queryCache.get(key);
      if (!bucket) {
        const tileCx = this.x + (col + 0.5) * CELL_SIZE;
        const tileCy = this.y + (row + 0.5) * CELL_SIZE;
        const tilePad = Math.ceil(CELL_SIZE * Math.SQRT1_2);
        bucket = [];
        this.collectCircle(tileCx, tileCy, bucketRange + tilePad, bucket);
        this.queryCache.set(key, bucket);
      }
      for (const it of bucket) {
        const reach = r + (it.radius || 0);
        if ((it.x - cx) ** 2 + (it.y - cy) ** 2 <= reach * reach) found.push(it);
      }
      return found;
    }
    this.collectCircle(cx, cy, r, found);
    return found;
  }
}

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

  constructor(cols: number, rows: number, worldWidth: number, worldHeight: number) {
    this.cols = cols;
    this.rows = rows;
    this.cellWidth = worldWidth / cols;
    this.cellHeight = worldHeight / rows;
    this.grid = new Uint8Array(cols * rows);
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

  /**
   * Resolves a moving circular body against rectangular blocked cells of the pathfinding grid.
   * Resolves flat face overlaps before convex corners on each pass so sliding along multi-tile
   * walls never snags on internal seams between adjacent blocked tiles.
   */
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

      // Phase 1: Face/cardinal overlaps and center-inside-tile recovery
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

      // Phase 2: Exposed convex corners after flat faces have been separated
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
    const gScore = new Float32Array(total).fill(Infinity);
    const closed = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const si = start.r * this.cols + start.c;
    const gi = goal.r * this.cols + goal.c;
    gScore[si] = 0;
    const open = new MinHeap();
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
        // String-pull waypoints using line-of-sight checks so units walk smooth diagonals instead of grid stair-steps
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

    // Single backward BFS pass from destination across the grid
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

      // Clamp vector components that would clip directly adjacent blocked cells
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

    // Ensure goal cell and any blocked/unreachable cells also store safe directional vectors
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

export function resolveLaneId(path: Pick<MapPath, 'id' | 'name'>): UnitLane {
  const idLower = path.id.trim().toLowerCase();
  if (idLower === 'mid' || idLower === 'mid-lane' || idLower === 'middle') return 'mid';
  if (idLower === 'top' || idLower === 'top-lane') return 'top';
  if (idLower === 'bot' || idLower === 'bot-lane' || idLower === 'bottom' || idLower === 'bottom-lane') {
    return 'bot';
  }
  return path.id || 'mid';
}

export function buildLaneFlowFields(
  jps: JumpPointFinder,
  paths: MapPath[]
): Map<UnitLane, VectorFlowField[]> {
  const cache = new Map<UnitLane, VectorFlowField[]>();
  for (const path of paths) {
    const pointFields = path.points.map((pt) => new VectorFlowField(jps, pt.x, pt.y));
    const resolved = resolveLaneId(path);
    const key: UnitLane = cache.has(resolved) ? path.id : resolved;
    cache.set(key, pointFields);
  }
  return cache;
}

export function buildNavigationGrid(mapData: MapData = MAP_DATA): {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
} {
  const cellSize = mapData.world?.cellSize || CELL_SIZE;
  const cols = mapData.world?.tilesX || GRID_COLS;
  const rows = mapData.world?.tilesY || GRID_ROWS;
  const worldW = cols * cellSize;
  const worldH = rows * cellSize;
  const jps = new JumpPointFinder(cols, rows, worldW, worldH);
  const mapObstacles = getMapObstacles(mapData);
  const obstacles = [...mapObstacles, ...mapData.buildings.landmarks].map(
    ({ blocksPathfinding: _blocksPathfinding, ...obstacle }) => obstacle
  );
  const proceduralBuildingKinds: Record<string, { kind: Obstacle['kind']; radius: number }> = {
    fountainblue: { kind: 'buildingWatchtower', radius: 32 },
    fountainred: { kind: 'buildingWatchtower', radius: 32 },
    towerblue: { kind: 'buildingWatchtower', radius: 32 },
    towerred: { kind: 'buildingWatchtower', radius: 32 },
    forgeblue: { kind: 'forgeBuilding', radius: 32 },
    forgered: { kind: 'forgeBuilding', radius: 32 },
    goldMine: { kind: 'goldMine', radius: 36 },
    buildingWatchtower: { kind: 'buildingWatchtower', radius: 32 },
    roTree: { kind: 'roTree', radius: 24 },
    roCypress: { kind: 'roCypress', radius: 22 },
    roPine: { kind: 'roPine', radius: 24 },
    roBoulder: { kind: 'roBoulder', radius: 22 },
    roRuin: { kind: 'roRuin', radius: 26 },
    roBrokenPillar: { kind: 'roBrokenPillar', radius: 22 },
    roStump: { kind: 'roStump', radius: 17 },
    roBush: { kind: 'roBush', radius: 17 },
  };
  const floorDebris = getMapDebris(mapData);
  const proceduralDebrisKinds = new Set(['debrisLeaves', 'debrisFlowers', 'debrisStones']);
  for (const object of mapData.proceduralObjects ?? []) {
    if (proceduralDebrisKinds.has(object.itemId)) {
      floorDebris.push({
        kind: object.itemId as FloorDebris['kind'],
        x: object.x,
        y: object.y,
        size: 20,
      });
      continue;
    }
    const spec = proceduralBuildingKinds[object.itemId];
    if (spec) {
      const { kind, radius } = spec;
      const team =
        kind === 'forgeBuilding'
          ? object.itemId === 'forgered'
            ? 'red'
            : 'blue'
          : undefined;
      obstacles.push(
        team
          ? { kind, team, x: object.x, y: object.y, radius }
          : { kind, x: object.x, y: object.y, radius }
      );
      if (object.blocksPathfinding !== false) {
        jps.setBlockedRect(object.x, object.y, radius, radius);
      }
    } else if (object.blocksPathfinding) {
      jps.setBlockedRect(object.x, object.y, 18, 18);
    }
  }
  const lane = mapData.lane;
  const pathfinding = mapData.pathfinding;
  const enforceLaneBoundary = pathfinding.enforceLaneBoundary === true;
  const laneDeleted = Boolean(mapData.editorLayers?.tiles?.laneDeleted);
  const openPaths = getMapPaths(mapData).filter((p) => !p.closed && p.points.length >= 2);
  const blockedTerrainChars = new Set<string>();
  for (const entry of mapData.terrainLegend ?? []) {
    if (entry.blocksPathfinding) blockedTerrainChars.add(entry.character);
  }
  if (mapData.editorLayers?.tiles?.grass?.blocksPathfinding) {
    blockedTerrainChars.add('g');
  }
  if (!laneDeleted && mapData.editorLayers?.tiles?.lane?.blocksPathfinding) {
    blockedTerrainChars.add('l');
  }

  for (let r = 0; r < rows; r++) {
    const terrainRow = mapData.terrain[r] ?? '';
    for (let c = 0; c < cols; c++) {
      const rawCh = terrainRow[c] ?? 'g';
      const ch = laneDeleted && rawCh === 'l' ? 'g' : rawCh;
      if (blockedTerrainChars.has(ch)) {
        jps.setBlocked(c, r, true);
        continue;
      }
      if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) {
        jps.setBlocked(c, r, true);
        continue;
      }
      if (!enforceLaneBoundary) continue;
      const { x, y } = jps.gridToWorld(c, r);
      let dLane = pointToSegmentDist(x, y, lane.start.x, lane.start.y, lane.end.x, lane.end.y);
      if (openPaths.length > 0) {
        dLane = Infinity;
        for (const path of openPaths) {
          for (let i = 0; i < path.points.length - 1; i++) {
            const a = path.points[i];
            const b = path.points[i + 1];
            const segDist = pointToSegmentDist(x, y, a.x, a.y, b.x, b.y);
            if (segDist < dLane) dLane = segDist;
          }
        }
      }
      if (dLane > pathfinding.laneBoundaryDistance) {
        jps.setBlocked(c, r, true);
      }
    }
  }

  for (const customLayer of mapData.editorLayers?.tiles?.customLayers ?? []) {
    if (customLayer.visible === false || !customLayer.blocksPathfinding) continue;
    for (const tileKey of decodeCustomLayerTiles(customLayer.tiles)) {
      const [colStr, rowStr] = tileKey.split(',');
      const c = Number(colStr);
      const r = Number(rowStr);
      if (Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < cols && r < rows) {
        jps.setBlocked(c, r, true);
      }
    }
  }

  // Stamp static blocks as rectangular tile footprints matching the path collision grid 1:1
  const hasPropGrid = Array.isArray(mapData.props) && Array.isArray(mapData.propsLegend);
  for (const obstacle of mapObstacles) {
    if (!obstacle.blocksPathfinding) continue;
    if (hasPropGrid && obstacle.radius <= cellSize * 0.55) {
      const g = jps.worldToGrid(obstacle.x, obstacle.y);
      jps.setBlocked(g.c, g.r, true);
    } else {
      jps.setBlockedRect(obstacle.x, obstacle.y, obstacle.radius, obstacle.radius);
    }
  }

  for (const camp of mapData.camps) {
    if ((camp as { blocksPathfinding?: boolean }).blocksPathfinding) {
      const campRadius = camp.kind === 'lion' ? 32 : 22;
      jps.setBlockedRect(camp.x, camp.y, campRadius, campRadius);
    }
  }

  for (const landmark of mapData.buildings.landmarks) {
    if (landmark.blocksPathfinding) {
      jps.setBlockedRect(landmark.x, landmark.y, landmark.radius, landmark.radius);
    }
  }

  for (const fountain of Object.values(mapData.buildings.fountains)) {
    jps.setBlockedRect(
      fountain.x,
      fountain.y,
      fountain.pathfindingRadius,
      fountain.pathfindingRadius
    );
  }

  for (const tower of Object.values(mapData.buildings.towers)) {
    jps.setBlockedRect(tower.x, tower.y, tower.radius, tower.radius);
  }

  for (const forge of Object.values(mapData.buildings.forges)) {
    const half = forge.radius || 34;
    jps.setBlockedRect(forge.x, forge.y, half, half);
  }

  obstacles.sort((a, b) => a.y - b.y);
  return { jps, obstacles, floorDebris };
}

export function buildMapObstaclesAndJPS(mapData: MapData = MAP_DATA): {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
  laneFlowFields: Map<UnitLane, VectorFlowField[]>;
} {
  const { jps, obstacles, floorDebris } = buildNavigationGrid(mapData);
  const laneFlowFields = buildLaneFlowFields(jps, getMapPaths(mapData));
  return { jps, obstacles, floorDebris, laneFlowFields };
}
