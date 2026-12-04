import {
  BLUE_FORGE_POS,
  BLUE_FOUNTAIN,
  BLUE_TOWER_POS,
  CELL_SIZE,
  CENTER_PLAZA,
  GRID_COLS,
  GRID_ROWS,
  JUNGLE_CAMPS,
  LANE_END,
  LANE_START,
  RED_FORGE_POS,
  RED_FOUNTAIN,
  RED_TOWER_POS,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from './constants';
import { FloorDebris, Obstacle, Point } from './types';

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

  queryCircle(cx: number, cy: number, r: number, found: T[] = []): T[] {
    if (!this.intersectsCircle(cx, cy, r + this.maxItemRadius)) return found;
    for (const it of this.items) {
      const reach = r + (it.radius || 0);
      if ((it.x - cx) ** 2 + (it.y - cy) ** 2 <= reach * reach) found.push(it);
    }
    if (this.divided) {
      this.nw!.queryCircle(cx, cy, r, found);
      this.ne!.queryCircle(cx, cy, r, found);
      this.sw!.queryCircle(cx, cy, r, found);
      this.se!.queryCircle(cx, cy, r, found);
    }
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

  setBlockedCircle(wx: number, wy: number, radius: number) {
    const minC = Math.max(0, Math.floor((wx - radius) / this.cellWidth));
    const maxC = Math.min(this.cols - 1, Math.floor((wx + radius) / this.cellWidth));
    const minR = Math.max(0, Math.floor((wy - radius) / this.cellHeight));
    const maxR = Math.min(this.rows - 1, Math.floor((wy + radius) / this.cellHeight));
    const radiusSq = radius * radius;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const minX = c * this.cellWidth;
        const maxX = minX + this.cellWidth;
        const minY = r * this.cellHeight;
        const maxY = minY + this.cellHeight;
        const closestX = clamp(wx, minX, maxX);
        const closestY = clamp(wy, minY, maxY);
        const dx = wx - closestX;
        const dy = wy - closestY;
        if (dx * dx + dy * dy <= radiusSq) this.setBlocked(c, r, true);
      }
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
    for (let rad = 1; rad <= 8; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (this.isWalkable(c + dc, r + dr)) return { c: c + dc, r: r + dr };
        }
      }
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
      if (!this.isWalkable(c - dx, r) && this.isWalkable(c, r + dy) && this.isWalkable(c - dx, r + dy)) {
        nbrs.push([c - dx, r + dy]);
      }
      if (!this.isWalkable(c, r - dy) && this.isWalkable(c + dx, r) && this.isWalkable(c + dx, r - dy)) {
        nbrs.push([c + dx, r - dy]);
      }
    } else if (dx) {
      if (this.isWalkable(c + dx, r)) {
        nbrs.push([c + dx, r]);
        if (!this.isWalkable(c, r + 1) && this.isWalkable(c + dx, r + 1)) nbrs.push([c + dx, r + 1]);
        if (!this.isWalkable(c, r - 1) && this.isWalkable(c + dx, r - 1)) nbrs.push([c + dx, r - 1]);
      }
    } else if (dy) {
      if (this.isWalkable(c, r + dy)) {
        nbrs.push([c, r + dy]);
        if (!this.isWalkable(c + 1, r) && this.isWalkable(c + 1, r + dy)) nbrs.push([c + 1, r + dy]);
        if (!this.isWalkable(c - 1, r) && this.isWalkable(c - 1, r + dy)) nbrs.push([c - 1, r + dy]);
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
        if (
          (!this.isWalkable(nc - dc, nr) && this.isWalkable(nc - dc, nr + dr)) ||
          (!this.isWalkable(nc, nr - dr) && this.isWalkable(nc + dc, nr - dr))
        ) {
          return [nc, nr];
        }
        if (this.jump(nc, nr, dc, 0, gc, gr) !== null || this.jump(nc, nr, 0, dr, gc, gr) !== null) {
          return [nc, nr];
        }
      } else if (dc) {
        if (
          (this.isWalkable(nc + dc, nr + 1) && !this.isWalkable(nc, nr + 1)) ||
          (this.isWalkable(nc + dc, nr - 1) && !this.isWalkable(nc, nr - 1))
        ) {
          return [nc, nr];
        }
      } else {
        if (
          (this.isWalkable(nc + 1, nr + dr) && !this.isWalkable(nc + 1, nr)) ||
          (this.isWalkable(nc - 1, nr + dr) && !this.isWalkable(nc - 1, nr))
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
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const g = this.worldToGrid(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      if (!this.isWalkable(g.c, g.r)) return false;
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

    const fallbackScore = new Float32Array(total).fill(Infinity);
    const fallbackClosed = new Uint8Array(total);
    const fallbackParent = new Int32Array(total).fill(-1);
    fallbackScore[si] = 0;
    const fallbackOpen = new MinHeap();
    fallbackOpen.push({ idx: si, c: start.c, r: start.r, f: this.octile(start.c, start.r, goal.c, goal.r) });

    while (fallbackOpen.size > 0) {
      const cur = fallbackOpen.pop()!;
      if (fallbackClosed[cur.idx]) continue;
      if (cur.idx === gi) {
        const pts: Point[] = [];
        let tr = gi;
        while (tr !== -1 && tr !== si) {
          pts.push(this.gridToWorld(tr % this.cols, Math.floor(tr / this.cols)));
          tr = fallbackParent[tr];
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

      fallbackClosed[cur.idx] = 1;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const nc = cur.c + dc;
          const nr = cur.r + dr;
          if (!this.isWalkable(nc, nr)) continue;
          if (dc && dr && (!this.isWalkable(cur.c + dc, cur.r) || !this.isWalkable(cur.c, cur.r + dr))) continue;
          const ni = nr * this.cols + nc;
          if (fallbackClosed[ni]) continue;
          const ng =
            fallbackScore[cur.idx] + Math.hypot(dc * this.cellWidth, dr * this.cellHeight);
          if (ng < fallbackScore[ni]) {
            fallbackScore[ni] = ng;
            fallbackParent[ni] = cur.idx;
            fallbackOpen.push({ idx: ni, c: nc, r: nr, f: ng + this.octile(nc, nr, goal.c, goal.r) });
          }
        }
      }
    }

    return [];
  }
}

const HERO_PATH_CLEARANCE = 20;

function hash2d(c: number, r: number): number {
  const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function buildMapObstaclesAndJPS(): {
  jps: JumpPointFinder;
  obstacles: Obstacle[];
  floorDebris: FloorDebris[];
} {
  const jps = new JumpPointFinder(GRID_COLS, GRID_ROWS, WORLD_WIDTH, WORLD_HEIGHT);
  const obstacles: Obstacle[] = [];
  const floorDebris: FloorDebris[] = [];

  const isNearImportantArea = (wx: number, wy: number) => {
    const dLane = pointToSegmentDist(wx, wy, LANE_START.x, LANE_START.y, LANE_END.x, LANE_END.y);
    if (dLane < 225) return true;
    if (dist(wx, wy, BLUE_FOUNTAIN.x, BLUE_FOUNTAIN.y) < 235) return true;
    if (dist(wx, wy, RED_FOUNTAIN.x, RED_FOUNTAIN.y) < 235) return true;
    if (dist(wx, wy, BLUE_FORGE_POS.x, BLUE_FORGE_POS.y) < 130) return true;
    if (dist(wx, wy, RED_FORGE_POS.x, RED_FORGE_POS.y) < 130) return true;
    if (dist(wx, wy, BLUE_TOWER_POS.x, BLUE_TOWER_POS.y) < 140) return true;
    if (dist(wx, wy, RED_TOWER_POS.x, RED_TOWER_POS.y) < 140) return true;
    if (dist(wx, wy, CENTER_PLAZA.x, CENTER_PLAZA.y) < 130) return true;
    for (const camp of JUNGLE_CAMPS) {
      if (dist(wx, wy, camp.x, camp.y) < 120) return true;
    }
    return false;
  };

  const canPlaceObstacle = (wx: number, wy: number, minGap = 94) => {
    if (isNearImportantArea(wx, wy)) return false;
    for (const obs of obstacles) {
      if (dist(wx, wy, obs.x, obs.y) < minGap) return false;
    }
    return true;
  };

  // Outer forest wall & thick border groves
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const { x: wx, y: wy } = jps.gridToWorld(c, r);
      const dLane = pointToSegmentDist(wx, wy, LANE_START.x, LANE_START.y, LANE_END.x, LANE_END.y);
      if (dLane > 780 || c === 0 || r === 0 || c === GRID_COLS - 1 || r === GRID_ROWS - 1) {
        jps.setBlocked(c, r, true);
      }
    }
  }

  for (let r = 0; r < WORLD_TILES_Y; r++) {
    for (let c = 0; c < WORLD_TILES_X; c++) {
      const wx = (c + 0.5) * CELL_SIZE;
      const wy = (r + 0.5) * CELL_SIZE;
      const dLane = pointToSegmentDist(wx, wy, LANE_START.x, LANE_START.y, LANE_END.x, LANE_END.y);
      if (dLane > 785 && dLane < 960 && (c * 13 + r * 7) % 3 === 0) {
        const h = hash2d(c, r);
        const kind: Obstacle['kind'] =
          h < 0.35 ? 'roTree' : h < 0.62 ? 'roCypress' : h < 0.84 ? 'roPine' : 'roBoulder';
        obstacles.push({ kind, x: wx, y: wy, radius: 24 });
      }
    }
  }

  // Curated ancient ruin landmarks & forest groves on both flanks
  const landmarks: Array<{ kind: Obstacle['kind']; x: number; y: number; radius: number }> = [
    // Upper-left forest ruins
    { kind: 'roRuin', x: 1120, y: 1120, radius: 26 },
    { kind: 'roRuin', x: 1172, y: 1088, radius: 26 },
    { kind: 'roBrokenPillar', x: 1075, y: 1165, radius: 22 },
    { kind: 'roCypress', x: 1240, y: 980, radius: 24 },
    { kind: 'roTree', x: 1390, y: 900, radius: 26 },
    { kind: 'roRuin', x: 1740, y: 740, radius: 26 },
    { kind: 'roBrokenPillar', x: 1805, y: 768, radius: 22 },
    { kind: 'roPine', x: 1960, y: 610, radius: 26 },
    { kind: 'roTree', x: 2040, y: 540, radius: 26 },
    { kind: 'roBoulder', x: 860, y: 1290, radius: 24 },
    { kind: 'roMossRock', x: 925, y: 1245, radius: 22 },
    { kind: 'roStump', x: 1475, y: 840, radius: 18 },
    // Lower-right forest ruins
    { kind: 'roRuin', x: 1520, y: 1620, radius: 26 },
    { kind: 'roRuin', x: 1572, y: 1588, radius: 26 },
    { kind: 'roBrokenPillar', x: 1630, y: 1645, radius: 22 },
    { kind: 'roTree', x: 1860, y: 1470, radius: 26 },
    { kind: 'roCypress', x: 1920, y: 1410, radius: 24 },
    { kind: 'roRuin', x: 2140, y: 1250, radius: 26 },
    { kind: 'roBrokenPillar', x: 2205, y: 1210, radius: 22 },
    { kind: 'roTree', x: 1210, y: 1840, radius: 26 },
    { kind: 'roStump', x: 1280, y: 1890, radius: 18 },
    { kind: 'roBoulder', x: 2380, y: 1060, radius: 24 },
    { kind: 'roMossRock', x: 2445, y: 1020, radius: 22 },
    // Base-flank groves
    { kind: 'roTree', x: 560, y: 1780, radius: 26 },
    { kind: 'roCypress', x: 630, y: 1690, radius: 24 },
    { kind: 'roPine', x: 480, y: 1660, radius: 26 },
    { kind: 'roTree', x: 740, y: 2060, radius: 26 },
    { kind: 'roBush', x: 820, y: 2020, radius: 18 },
    { kind: 'roTree', x: 2540, y: 340, radius: 26 },
    { kind: 'roCypress', x: 2450, y: 410, radius: 24 },
    { kind: 'roTree', x: 2740, y: 580, radius: 26 },
    { kind: 'roPine', x: 2670, y: 690, radius: 26 },
    // Artist-ref tactical buildings: Gold Mines, Watchtowers, Bastions & Arcane Spires
    { kind: 'goldMine', x: 420, y: 1550, radius: 36 },
    { kind: 'goldMine', x: 2840, y: 840, radius: 36 },
    { kind: 'buildingWatchtower', x: 740, y: 1410, radius: 28 },
    { kind: 'buildingWatchtower', x: 2590, y: 1020, radius: 28 },
    { kind: 'buildingBastion', x: 540, y: 2140, radius: 34 },
    { kind: 'buildingBastion', x: 2720, y: 260, radius: 34 },
    { kind: 'buildingMageTower', x: 1320, y: 970, radius: 28 },
    { kind: 'buildingMageTower', x: 1990, y: 1340, radius: 28 },
  ];

  for (const lm of landmarks) {
    obstacles.push({ kind: lm.kind, x: lm.x, y: lm.y, radius: lm.radius });
    jps.setBlockedCircle(lm.x, lm.y, lm.radius + HERO_PATH_CLEARANCE);
  }

  // Procedural forest clusters (trees, cypress, pines, boulders, moss rocks, stumps, bushes)
  // Carefully spaced to form natural glades and winding jungle paths without trapping units
  for (let r = 2; r < WORLD_TILES_Y - 2; r += 2) {
    for (let c = 2; c < WORLD_TILES_X - 2; c += 2) {
      const h = hash2d(c * 3 + 5, r * 5 + 11);
      const wx = (c + 0.5) * CELL_SIZE + (hash2d(c, r) - 0.5) * 26;
      const wy = (r + 0.5) * CELL_SIZE + (hash2d(r, c) - 0.5) * 26;
      const dLane = pointToSegmentDist(wx, wy, LANE_START.x, LANE_START.y, LANE_END.x, LANE_END.y);
      if (dLane < 250 || dLane > 760) continue;

      // Dense outer forest edge, medium mid-forest groves
      const densityThreshold = dLane > 540 ? 0.56 : 0.72;
      if (h > densityThreshold) {
        const minGap = dLane > 540 ? 84 : 112;
        if (canPlaceObstacle(wx, wy, minGap)) {
          const kindRoll = hash2d(c * 7 + 19, r * 11 + 3);
          let kind: Obstacle['kind'] = 'roTree';
          let radius = 24;
          if (kindRoll < 0.24) {
            kind = 'roTree';
            radius = 24;
          } else if (kindRoll < 0.44) {
            kind = 'roCypress';
            radius = 22;
          } else if (kindRoll < 0.6) {
            kind = 'roPine';
            radius = 24;
          } else if (kindRoll < 0.72) {
            kind = 'roMossRock';
            radius = 20;
          } else if (kindRoll < 0.81) {
            kind = 'roBoulder';
            radius = 22;
          } else if (kindRoll < 0.89) {
            kind = 'roStump';
            radius = 17;
          } else if (kindRoll < 0.95) {
            kind = 'roBrokenPillar';
            radius = 22;
          } else {
            kind = 'roBush';
            radius = 17;
          }
          obstacles.push({ kind, x: wx, y: wy, radius });
          jps.setBlockedCircle(wx, wy, radius + HERO_PATH_CLEARANCE);
        }
      }
    }
  }

  // Non-blocking forest floor debris (leaves, pebbles, wildflowers, amphora shards, cracked stone)
  for (let r = 1; r < WORLD_TILES_Y - 1; r++) {
    for (let c = 1; c < WORLD_TILES_X - 1; c++) {
      const h = hash2d(c * 17 + 7, r * 23 + 13);
      if (h < 0.73) continue;
      const wx = (c + 0.5) * CELL_SIZE + (hash2d(c + 2, r + 9) - 0.5) * 30;
      const wy = (r + 0.5) * CELL_SIZE + (hash2d(r + 4, c + 6) - 0.5) * 30;
      const dLane = pointToSegmentDist(wx, wy, LANE_START.x, LANE_START.y, LANE_END.x, LANE_END.y);
      if (dLane > 840) continue;

      const roll = hash2d(c * 29, r * 31);
      let kind: FloorDebris['kind'];
      if (dLane < 180) {
        // Road/lane edge stone cracks & shards
        if (roll < 0.5) kind = 'debrisCracks';
        else if (roll < 0.85) kind = 'debrisStones';
        else kind = 'debrisShards';
      } else {
        // Forest floor foliage & ancient rubble
        if (roll < 0.34) kind = 'debrisLeaves';
        else if (roll < 0.58) kind = 'debrisFlowers';
        else if (roll < 0.78) kind = 'debrisStones';
        else if (roll < 0.91) kind = 'debrisShards';
        else kind = 'debrisCracks';
      }
      floorDebris.push({ kind, x: wx, y: wy, size: 18 + Math.floor(roll * 6) });
    }
  }

  // Fountains, Forges, and Towers JPS blocking
  [BLUE_FOUNTAIN, RED_FOUNTAIN].forEach((f) => {
    const basinRadius = 48;
    jps.setBlockedCircle(f.x, f.y, basinRadius + HERO_PATH_CLEARANCE);
  });

  [
    { team: 'blue' as const, x: BLUE_FORGE_POS.x, y: BLUE_FORGE_POS.y, radius: BLUE_FORGE_POS.radius },
    { team: 'red' as const, x: RED_FORGE_POS.x, y: RED_FORGE_POS.y, radius: RED_FORGE_POS.radius },
  ].forEach((fg) => {
    obstacles.push({ kind: 'forgeBuilding', team: fg.team, x: fg.x, y: fg.y, radius: fg.radius });
    jps.setBlockedCircle(fg.x, fg.y, fg.radius + HERO_PATH_CLEARANCE);
  });

  [BLUE_TOWER_POS, RED_TOWER_POS].forEach((tp) => {
    jps.setBlockedCircle(tp.x, tp.y, 32 + HERO_PATH_CLEARANCE);
  });

  // Sort obstacles by Y once for clean rendering if needed
  obstacles.sort((a, b) => a.y - b.y);

  return { jps, obstacles, floorDebris };
}

export const WORLD_BOUNDS = { WORLD_WIDTH, WORLD_HEIGHT };
