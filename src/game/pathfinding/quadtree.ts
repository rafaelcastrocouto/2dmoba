import { CELL_SIZE } from '../constants';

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
