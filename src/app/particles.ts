import type { Particle, Point } from './types';

export type ParticleEmissionMode = 'point' | 'line' | 'area' | 'burst';

export interface ParticleEmitterConfig {
  enabled: boolean;
  spriteKey: string;
  mode: ParticleEmissionMode;
  rate: number;
  maxParticles: number;
  burstCount: number;
  speedMin: number;
  speedMax: number;
  angleDeg: number;
  spreadDeg: number;
  lifeMin: number;
  lifeMax: number;
  sizeMin: number;
  sizeMax: number;
  gravityY: number;
  driftX: number;
  alphaStart: number;
  alphaEnd: number;
  tint?: string;
  additive?: boolean;
  color?: string;
}

export interface ParticlePresetDef {
  id: string;
  label: string;
  config: ParticleEmitterConfig;
}

export const DEFAULT_PARTICLE_SPRITE_KEY = 'particle_firefly_dust';

export const DEFAULT_PARTICLE_EMITTER: ParticleEmitterConfig = {
  enabled: false,
  spriteKey: DEFAULT_PARTICLE_SPRITE_KEY,
  mode: 'point',
  rate: 8,
  maxParticles: 40,
  burstCount: 12,
  speedMin: 12,
  speedMax: 34,
  angleDeg: -90,
  spreadDeg: 180,
  lifeMin: 1.4,
  lifeMax: 3.2,
  sizeMin: 10,
  sizeMax: 18,
  gravityY: -6,
  driftX: 8,
  alphaStart: 0.9,
  alphaEnd: 0,
  additive: true,
  color: '#fde047',
};

export const DEFAULT_MENU_PARTICLE_EMITTER: ParticleEmitterConfig = {
  enabled: true,
  spriteKey: DEFAULT_PARTICLE_SPRITE_KEY,
  mode: 'area',
  rate: 6,
  maxParticles: 34,
  burstCount: 14,
  speedMin: 6,
  speedMax: 18,
  angleDeg: -75,
  spreadDeg: 110,
  lifeMin: 3.2,
  lifeMax: 6.4,
  sizeMin: 8,
  sizeMax: 18,
  gravityY: -4,
  driftX: 10,
  alphaStart: 0.85,
  alphaEnd: 0,
  additive: true,
  color: '#fde68a',
};

export const PARTICLE_PRESETS: ParticlePresetDef[] = [
  {
    id: 'firefly_dust',
    label: 'Firefly Dust',
    config: { ...DEFAULT_MENU_PARTICLE_EMITTER },
  },
  {
    id: 'sparkle_burst',
    label: 'Sparkle Burst',
    config: {
      enabled: true,
      spriteKey: DEFAULT_PARTICLE_SPRITE_KEY,
      mode: 'burst',
      rate: 0,
      maxParticles: 48,
      burstCount: 18,
      speedMin: 35,
      speedMax: 110,
      angleDeg: -90,
      spreadDeg: 360,
      lifeMin: 0.45,
      lifeMax: 1.0,
      sizeMin: 10,
      sizeMax: 20,
      gravityY: 60,
      driftX: 0,
      alphaStart: 1,
      alphaEnd: 0,
      additive: true,
      color: '#fef08a',
    },
  },
  {
    id: 'rising_motes',
    label: 'Rising Motes',
    config: {
      enabled: true,
      spriteKey: DEFAULT_PARTICLE_SPRITE_KEY,
      mode: 'line',
      rate: 10,
      maxParticles: 40,
      burstCount: 12,
      speedMin: 16,
      speedMax: 42,
      angleDeg: -90,
      spreadDeg: 40,
      lifeMin: 1.2,
      lifeMax: 2.6,
      sizeMin: 8,
      sizeMax: 16,
      gravityY: -18,
      driftX: 6,
      alphaStart: 0.9,
      alphaEnd: 0,
      additive: true,
      color: '#fde047',
    },
  },
  {
    id: 'magic_trail',
    label: 'Magic Trail',
    config: {
      enabled: true,
      spriteKey: DEFAULT_PARTICLE_SPRITE_KEY,
      mode: 'point',
      rate: 14,
      maxParticles: 50,
      burstCount: 16,
      speedMin: 10,
      speedMax: 28,
      angleDeg: -90,
      spreadDeg: 180,
      lifeMin: 0.8,
      lifeMax: 1.8,
      sizeMin: 10,
      sizeMax: 16,
      gravityY: -8,
      driftX: 0,
      alphaStart: 0.95,
      alphaEnd: 0,
      tint: '#7dd3fc',
      additive: true,
      color: '#7dd3fc',
    },
  },
];

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function createDefaultParticleEmitter(
  overrides?: Partial<ParticleEmitterConfig>
): ParticleEmitterConfig {
  return {
    ...DEFAULT_PARTICLE_EMITTER,
    ...(overrides ?? {}),
  };
}

export function cloneParticleEmitter(
  config?: ParticleEmitterConfig | null
): ParticleEmitterConfig | undefined {
  if (!config || typeof config !== 'object') return undefined;
  return { ...normalizeParticleEmitterConfig(config) };
}

export function normalizeParticleEmitterConfig(
  raw?: Partial<ParticleEmitterConfig> | null
): ParticleEmitterConfig {
  const src = raw ?? {};
  const mode: ParticleEmissionMode =
    src.mode === 'point' || src.mode === 'line' || src.mode === 'area' || src.mode === 'burst'
      ? src.mode
      : DEFAULT_PARTICLE_EMITTER.mode;
  const speedMin = clampNum(src.speedMin, DEFAULT_PARTICLE_EMITTER.speedMin, 0, 600);
  const speedMax = Math.max(speedMin, clampNum(src.speedMax, DEFAULT_PARTICLE_EMITTER.speedMax, 0, 600));
  const lifeMin = clampNum(src.lifeMin, DEFAULT_PARTICLE_EMITTER.lifeMin, 0.05, 20);
  const lifeMax = Math.max(lifeMin, clampNum(src.lifeMax, DEFAULT_PARTICLE_EMITTER.lifeMax, 0.05, 20));
  const sizeMin = clampNum(src.sizeMin, DEFAULT_PARTICLE_EMITTER.sizeMin, 2, 128);
  const sizeMax = Math.max(sizeMin, clampNum(src.sizeMax, DEFAULT_PARTICLE_EMITTER.sizeMax, 2, 128));
  return {
    enabled: Boolean(src.enabled),
    spriteKey:
      typeof src.spriteKey === 'string' && src.spriteKey.trim().length > 0
        ? src.spriteKey.trim()
        : DEFAULT_PARTICLE_SPRITE_KEY,
    mode,
    rate: clampNum(src.rate, DEFAULT_PARTICLE_EMITTER.rate, 0, 120),
    maxParticles: Math.round(clampNum(src.maxParticles, DEFAULT_PARTICLE_EMITTER.maxParticles, 1, 300)),
    burstCount: Math.round(clampNum(src.burstCount, DEFAULT_PARTICLE_EMITTER.burstCount, 1, 120)),
    speedMin,
    speedMax,
    angleDeg: clampNum(src.angleDeg, DEFAULT_PARTICLE_EMITTER.angleDeg, -360, 360),
    spreadDeg: clampNum(src.spreadDeg, DEFAULT_PARTICLE_EMITTER.spreadDeg, 0, 360),
    lifeMin,
    lifeMax,
    sizeMin,
    sizeMax,
    gravityY: clampNum(src.gravityY, DEFAULT_PARTICLE_EMITTER.gravityY, -500, 500),
    driftX: clampNum(src.driftX, DEFAULT_PARTICLE_EMITTER.driftX, -500, 500),
    alphaStart: clampNum(src.alphaStart, DEFAULT_PARTICLE_EMITTER.alphaStart, 0, 1),
    alphaEnd: clampNum(src.alphaEnd, DEFAULT_PARTICLE_EMITTER.alphaEnd, 0, 1),
    ...(typeof src.tint === 'string' && src.tint.trim() ? { tint: src.tint.trim() } : {}),
    additive: typeof src.additive === 'boolean' ? src.additive : DEFAULT_PARTICLE_EMITTER.additive,
    ...(typeof src.color === 'string' && src.color.trim() ? { color: src.color.trim() } : {}),
  };
}

export type ParticleTargetKind = 'path' | 'pathPoint' | 'object' | 'uiScreen' | 'uiElement';

export function getParticleTargetKey(
  kind: ParticleTargetKind,
  id: string,
  subIndexOrId?: string | number
): string {
  if (kind === 'pathPoint') return `pathPoint:${id}:${subIndexOrId ?? 0}`;
  if (kind === 'uiElement') return `uiElement:${id}:${subIndexOrId ?? ''}`;
  return `${kind}:${id}`;
}

export interface EmissionBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EmissionGeometry {
  origin?: Point;
  points?: Point[];
  closed?: boolean;
  bounds?: EmissionBounds;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pointInPolygon(x: number, y: number, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export const WORLD_PARTICLE_POOL_CAPACITY = 512;
export const OVERLAY_PARTICLE_POOL_MAX_CAPACITY = 256;

const SCRATCH_ORIGIN: Point = { x: 0, y: 0 };

function sampleEmissionOriginInto(
  out: Point,
  config: ParticleEmitterConfig,
  geometry: EmissionGeometry
): void {
  const { mode } = config;
  const pts = geometry.points;

  if (mode === 'area' && geometry.bounds) {
    out.x = geometry.bounds.x + Math.random() * geometry.bounds.w;
    out.y = geometry.bounds.y + Math.random() * geometry.bounds.h;
    return;
  }

  if (mode === 'area' && pts && pts.length >= 3) {
    let minX = pts[0].x;
    let maxX = pts[0].x;
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (let i = 1; i < pts.length; i++) {
      const pt = pts[i];
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    for (let attempt = 0; attempt < 16; attempt++) {
      const rx = randomBetween(minX, maxX);
      const ry = randomBetween(minY, maxY);
      if (pointInPolygon(rx, ry, pts)) {
        out.x = rx;
        out.y = ry;
        return;
      }
    }
    out.x = (minX + maxX) * 0.5;
    out.y = (minY + maxY) * 0.5;
    return;
  }

  if ((mode === 'line' || mode === 'area') && pts && pts.length >= 2) {
    const segCount = geometry.closed && pts.length >= 3 ? pts.length : pts.length - 1;
    const segIdx = Math.floor(Math.random() * segCount);
    const a = pts[segIdx];
    const b = pts[(segIdx + 1) % pts.length];
    const t = Math.random();
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    return;
  }

  if (geometry.origin) {
    out.x = geometry.origin.x;
    out.y = geometry.origin.y;
    return;
  }
  if (pts && pts.length > 0) {
    out.x = pts[0].x;
    out.y = pts[0].y;
    return;
  }
  if (geometry.bounds) {
    out.x = geometry.bounds.x + geometry.bounds.w * 0.5;
    out.y = geometry.bounds.y + geometry.bounds.h * 0.5;
    return;
  }
  out.x = 0;
  out.y = 0;
}

export function sampleEmissionOrigin(
  config: ParticleEmitterConfig,
  geometry: EmissionGeometry
): Point {
  const out: Point = { x: 0, y: 0 };
  sampleEmissionOriginInto(out, config, geometry);
  return out;
}

export function writeParticleFromEmitter(
  target: Particle,
  config: ParticleEmitterConfig,
  geometry: EmissionGeometry,
  emitterKey?: string,
  lifeScale = 1
): void {
  sampleEmissionOriginInto(SCRATCH_ORIGIN, config, geometry);
  const angleRad =
    ((config.angleDeg + randomBetween(-config.spreadDeg * 0.5, config.spreadDeg * 0.5)) *
      Math.PI) /
    180;
  const speed = randomBetween(config.speedMin, config.speedMax);
  const maxLife = randomBetween(config.lifeMin, config.lifeMax);
  target.x = SCRATCH_ORIGIN.x;
  target.y = SCRATCH_ORIGIN.y;
  target.vx = Math.cos(angleRad) * speed;
  target.vy = Math.sin(angleRad) * speed;
  target.life = maxLife * lifeScale;
  target.maxLife = maxLife;
  target.color = config.tint || config.color || '#fde047';
  target.size = randomBetween(config.sizeMin, config.sizeMax);
  target.spriteKey = config.spriteKey || undefined;
  target.gravityY = config.gravityY;
  target.driftX = config.driftX;
  target.alphaStart = config.alphaStart;
  target.alphaEnd = config.alphaEnd;
  target.tint = config.tint;
  target.additive = config.additive;
  target.emitterKey = emitterKey;
  target.phase = Math.random() * Math.PI * 2;
}

export function writeBurstParticle(
  target: Particle,
  x: number,
  y: number,
  color: string
): void {
  const a = Math.random() * Math.PI * 2;
  const sp = 40 + Math.random() * 120;
  target.x = x;
  target.y = y;
  target.vx = Math.cos(a) * sp;
  target.vy = Math.sin(a) * sp - 20;
  target.life = 0.5 + Math.random() * 0.4;
  target.maxLife = 0.9;
  target.color = color;
  target.size = 2 + Math.random() * 3;
  target.spriteKey = undefined;
  target.gravityY = 200;
  target.driftX = 0;
  target.alphaStart = 1;
  target.alphaEnd = 0;
  target.tint = undefined;
  target.additive = false;
  target.emitterKey = undefined;
  target.phase = undefined;
}

export function createParticleFromEmitter(
  config: ParticleEmitterConfig,
  geometry: EmissionGeometry,
  emitterKey?: string
): Particle {
  const slot: Particle = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 1,
    maxLife: 1,
    color: '#fde047',
    size: 4,
  };
  writeParticleFromEmitter(slot, config, geometry, emitterKey);
  return slot;
}

/**
 * Fixed-capacity reusable particle pool with O(1) swap-and-pop removal,
 * O(1) per-emitter active counters, and ring-cursor overwrite when full.
 */
export class ParticlePool {
  readonly slots: Particle[];
  readonly capacity: number;
  activeCount = 0;
  private ringCursor = 0;
  private readonly emitterCounts = new Map<string, number>();

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.round(capacity));
    this.slots = new Array<Particle>(this.capacity);
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i] = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        color: '#fde047',
        size: 4,
      };
    }
  }

  getEmitterCount(emitterKey?: string): number {
    if (!emitterKey) return this.activeCount;
    return this.emitterCounts.get(emitterKey) ?? 0;
  }

  clear(): void {
    this.activeCount = 0;
    this.ringCursor = 0;
    this.emitterCounts.clear();
  }

  acquire(emitterKey?: string): Particle {
    let slot: Particle;
    if (this.activeCount < this.capacity) {
      slot = this.slots[this.activeCount];
      this.activeCount++;
    } else {
      const idx = this.ringCursor;
      this.ringCursor = (idx + 1) % this.capacity;
      slot = this.slots[idx];
      if (slot.emitterKey) {
        const prev = this.emitterCounts.get(slot.emitterKey);
        if (prev !== undefined && prev > 1) {
          this.emitterCounts.set(slot.emitterKey, prev - 1);
        } else {
          this.emitterCounts.delete(slot.emitterKey);
        }
      }
    }
    if (emitterKey) {
      slot.emitterKey = emitterKey;
      this.emitterCounts.set(emitterKey, (this.emitterCounts.get(emitterKey) ?? 0) + 1);
    } else {
      slot.emitterKey = undefined;
    }
    return slot;
  }

  releaseAt(i: number): void {
    const lastIdx = this.activeCount - 1;
    if (i < 0 || i > lastIdx) return;
    const dead = this.slots[i];
    if (dead.emitterKey) {
      const prev = this.emitterCounts.get(dead.emitterKey);
      if (prev !== undefined && prev > 1) {
        this.emitterCounts.set(dead.emitterKey, prev - 1);
      } else {
        this.emitterCounts.delete(dead.emitterKey);
      }
    }
    if (i !== lastIdx) {
      const last = this.slots[lastIdx];
      this.slots[i] = last;
      this.slots[lastIdx] = dead;
    }
    this.activeCount = lastIdx;
    if (this.ringCursor >= this.activeCount) {
      this.ringCursor = 0;
    }
  }

  spawnFromEmitter(
    config: ParticleEmitterConfig,
    geometry: EmissionGeometry,
    emitterKey?: string,
    lifeScale = 1
  ): Particle {
    const slot = this.acquire(emitterKey);
    writeParticleFromEmitter(slot, config, geometry, emitterKey, lifeScale);
    return slot;
  }

  spawnBurst(x: number, y: number, color: string, count: number): void {
    const clamped = Math.max(0, Math.min(this.capacity, Math.round(count)));
    for (let i = 0; i < clamped; i++) {
      const slot = this.acquire();
      writeBurstParticle(slot, x, y, color);
    }
  }

  advance(dt: number, wobble = false): void {
    let i = 0;
    while (i < this.activeCount) {
      const p = this.slots[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.releaseAt(i);
        continue;
      }
      const grav = typeof p.gravityY === 'number' ? p.gravityY : 200;
      const drift = typeof p.driftX === 'number' ? p.driftX : 0;
      p.vy += grav * dt;
      if (wobble && p.phase !== undefined) {
        p.phase += dt * 1.8;
        p.x += (p.vx + Math.sin(p.phase) * drift) * dt;
      } else {
        p.vx += drift * dt;
        p.x += p.vx * dt;
      }
      p.y += p.vy * dt;
      i++;
    }
  }
}

export interface StepEmitterState {
  accumulator: number;
}

export function stepEmitterPool(
  pool: ParticlePool,
  state: StepEmitterState,
  config: ParticleEmitterConfig,
  geometry: EmissionGeometry,
  dt: number,
  enabled: boolean,
  emitterKey?: string,
  densityScale = 1
): void {
  const maxAllowed = Math.max(1, Math.round(config.maxParticles * densityScale));

  if (enabled && config.mode !== 'burst' && config.rate > 0) {
    let activeCount = pool.getEmitterCount(emitterKey);
    state.accumulator += config.rate * densityScale * dt;
    while (state.accumulator >= 1 && activeCount < maxAllowed) {
      state.accumulator -= 1;
      pool.spawnFromEmitter(config, geometry, emitterKey);
      activeCount++;
    }
    if (state.accumulator > 2) state.accumulator = 0;
  } else {
    state.accumulator = 0;
  }
}

export function stepEmitterParticles(
  particles: Particle[],
  state: StepEmitterState,
  config: ParticleEmitterConfig,
  geometry: EmissionGeometry,
  dt: number,
  enabled: boolean,
  emitterKey?: string,
  densityScale = 1
): void {
  const maxAllowed = Math.max(1, Math.round(config.maxParticles * densityScale));

  if (enabled && config.mode !== 'burst' && config.rate > 0) {
    let activeCount = 0;
    if (emitterKey) {
      for (let i = 0; i < particles.length; i++) {
        if (particles[i].emitterKey === emitterKey) activeCount++;
      }
    } else {
      activeCount = particles.length;
    }

    state.accumulator += config.rate * densityScale * dt;
    while (state.accumulator >= 1 && activeCount < maxAllowed) {
      state.accumulator -= 1;
      particles.push(createParticleFromEmitter(config, geometry, emitterKey));
      activeCount++;
    }
    if (state.accumulator > 2) state.accumulator = 0;
  } else {
    state.accumulator = 0;
  }
}

export function advanceParticlePool(particles: Particle[], dt: number, wobble = false): void {
  let i = 0;
  while (i < particles.length) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      const lastIdx = particles.length - 1;
      if (i !== lastIdx) {
        particles[i] = particles[lastIdx];
      }
      particles.pop();
      continue;
    }
    const grav = typeof p.gravityY === 'number' ? p.gravityY : 200;
    const drift = typeof p.driftX === 'number' ? p.driftX : 0;
    p.vy += grav * dt;
    if (wobble && p.phase !== undefined) {
      p.phase += dt * 1.8;
      p.x += (p.vx + Math.sin(p.phase) * drift) * dt;
    } else {
      p.vx += drift * dt;
      p.x += p.vx * dt;
    }
    p.y += p.vy * dt;
    i++;
  }
}

// Lightweight global UI emitter override + burst event bus shared by Action Mode and UI overlays.
const uiEmitterOverrides = new Map<string, boolean>();
const uiOverrideListeners = new Set<() => void>();
const uiBurstListeners = new Set<(targetKey: string, count?: number) => void>();

export function setUiEmitterOverride(targetKey: string, enabled: boolean): void {
  if (!targetKey) return;
  uiEmitterOverrides.set(targetKey, enabled);
  for (const listener of uiOverrideListeners) listener();
}

export function getUiEmitterOverride(targetKey: string): boolean | undefined {
  return uiEmitterOverrides.get(targetKey);
}

export function clearUiEmitterOverrides(): void {
  uiEmitterOverrides.clear();
  for (const listener of uiOverrideListeners) listener();
}

export function subscribeUiEmitterOverrides(listener: () => void): () => void {
  uiOverrideListeners.add(listener);
  return () => {
    uiOverrideListeners.delete(listener);
  };
}

export function emitUiParticleBurst(targetKey: string, count?: number): void {
  if (!targetKey) return;
  for (const listener of uiBurstListeners) listener(targetKey, count);
}

export function subscribeUiParticleBurst(
  listener: (targetKey: string, count?: number) => void
): () => void {
  uiBurstListeners.add(listener);
  return () => {
    uiBurstListeners.delete(listener);
  };
}
