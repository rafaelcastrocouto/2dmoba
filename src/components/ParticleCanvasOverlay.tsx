import React, { useEffect, useRef } from 'react';
import { getCachedOptionsPrefs, subscribeOptionsPrefs } from '../app/keybindings';
import {
  OVERLAY_PARTICLE_POOL_MAX_CAPACITY,
  ParticlePool,
  stepEmitterPool,
  type EmissionGeometry,
  type ParticleEmitterConfig,
  type ParticleEmissionMode,
  getUiEmitterOverride,
  subscribeUiEmitterOverrides,
  subscribeUiParticleBurst,
} from '../app/particles';
import { getSpriteCanvas, subscribeSpritesUpdated } from '../app/sprites';
import type { Particle } from '../app/types';

// Pixel-art overlay renders at half CSS resolution and upscales crisply with nearest-neighbor.
const OVERLAY_RESOLUTION_SCALE = 0.5;

export interface ParticleCanvasOverlayProps {
  config?: ParticleEmitterConfig;
  targetKey?: string;
  modeOverride?: ParticleEmissionMode;
  className?: string;
  prewarm?: boolean;
  respectReducedMotion?: boolean;
}

export const ParticleCanvasOverlay: React.FC<ParticleCanvasOverlayProps> = ({
  config,
  targetKey,
  modeOverride,
  className = '',
  prewarm = false,
  respectReducedMotion = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef<ParticleEmitterConfig | undefined>(config);
  const targetKeyRef = useRef<string | undefined>(targetKey);
  const modeOverrideRef = useRef<ParticleEmissionMode | undefined>(modeOverride);
  const syncActivityRef = useRef<(() => void) | null>(null);

  configRef.current = config;
  targetKeyRef.current = targetKey;
  modeOverrideRef.current = modeOverride;

  // Wake immediately when React props toggle emission on or change emitter config.
  useEffect(() => {
    syncActivityRef.current?.();
  }, [config?.enabled, config?.mode, config?.rate, config?.maxParticles, targetKey, modeOverride]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const initialCfg = configRef.current;
    const poolCapacity = Math.min(
      OVERLAY_PARTICLE_POOL_MAX_CAPACITY,
      Math.max(48, Math.round((initialCfg?.maxParticles ?? 48) + (initialCfg?.burstCount ?? 0)))
    );
    const pool = new ParticlePool(poolCapacity);
    const emitterState = { accumulator: 0 };
    const spriteCache = new Map<string, HTMLCanvasElement | null>();

    // Pre-allocated reusable geometry object to avoid per-frame allocations.
    const geom: EmissionGeometry = {
      origin: { x: 0, y: 0 },
      bounds: { x: 0, y: 0, w: 0, h: 0 },
      points: [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ],
      closed: false,
    };

    let width = 0;
    let height = 0;
    let backingW = 0;
    let backingH = 0;
    let reducedMotion = false;
    let mediaQuery: MediaQueryList | null = null;
    let rafId = 0;
    let isRunning = false;
    let isCanvasHidden = true;
    let lastSimTime = performance.now();
    let lastFrameTime = 0;
    let hasPrewarmed = false;
    let unmounted = false;

    const computeFrameInterval = (vsync: boolean, maxFps: number): number =>
      vsync ? 0 : 1000 / Math.max(20, Math.min(144, maxFps));

    const initialPrefs = getCachedOptionsPrefs();
    let frameInterval = computeFrameInterval(initialPrefs.vsync, initialPrefs.maxFps);
    let particlesGlobalEnabled = initialPrefs.particlesEnabled !== false;

    const setCanvasVisible = (visible: boolean) => {
      const nextHidden = !visible;
      if (isCanvasHidden === nextHidden) return;
      isCanvasHidden = nextHidden;
      canvas.style.display = visible ? '' : 'none';
    };

    // Start hidden until we confirm emission or a burst needs rendering.
    canvas.style.display = 'none';

    const readReducedMotion = () => {
      if (!respectReducedMotion || typeof window === 'undefined' || !window.matchMedia) {
        reducedMotion = false;
        return;
      }
      reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    };

    const updateGeometry = (w: number, h: number) => {
      if (geom.origin) {
        geom.origin.x = w * 0.5;
        geom.origin.y = h * 0.5;
      }
      if (geom.bounds) {
        geom.bounds.w = w;
        geom.bounds.h = h;
      }
      if (geom.points) {
        geom.points[0].x = 0;
        geom.points[0].y = h * 0.5;
        geom.points[1].x = w;
        geom.points[1].y = h * 0.5;
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const nextW = Math.max(0, Math.round(rect.width));
      const nextH = Math.max(0, Math.round(rect.height));
      if (nextW <= 0 || nextH <= 0) {
        width = 0;
        height = 0;
        return;
      }
      const nextBackingW = Math.max(1, Math.round(nextW * OVERLAY_RESOLUTION_SCALE));
      const nextBackingH = Math.max(1, Math.round(nextH * OVERLAY_RESOLUTION_SCALE));
      if (
        nextW === width &&
        nextH === height &&
        nextBackingW === backingW &&
        nextBackingH === backingH
      ) {
        return;
      }
      width = nextW;
      height = nextH;
      backingW = nextBackingW;
      backingH = nextBackingH;
      canvas.width = backingW;
      canvas.height = backingH;
      ctx.setTransform(backingW / width, 0, 0, backingH / height, 0, 0);
      ctx.imageSmoothingEnabled = false;
      updateGeometry(width, height);
    };

    const getEffectiveConfig = (): ParticleEmitterConfig | undefined => {
      const base = configRef.current;
      if (!base) return undefined;
      if (!modeOverrideRef.current || modeOverrideRef.current === base.mode) return base;
      return { ...base, mode: modeOverrideRef.current };
    };

    const isEmitterEnabled = (cfg: ParticleEmitterConfig): boolean => {
      const key = targetKeyRef.current;
      if (key) {
        const override = getUiEmitterOverride(key);
        if (override !== undefined) return override;
      }
      return Boolean(cfg.enabled);
    };

    const canEmitContinuously = (cfg: ParticleEmitterConfig | undefined): boolean => {
      if (!particlesGlobalEnabled || !cfg) return false;
      return isEmitterEnabled(cfg) && cfg.mode !== 'burst' && cfg.rate > 0;
    };

    const maybePrewarm = (cfg: ParticleEmitterConfig | undefined) => {
      if (!prewarm || hasPrewarmed || width <= 0 || height <= 0) return;
      if (!cfg || !canEmitContinuously(cfg)) return;
      hasPrewarmed = true;
      const scale = reducedMotion ? 0.35 : 1;
      const warmCount = Math.max(
        4,
        Math.min(cfg.maxParticles, Math.round(cfg.maxParticles * 0.55 * scale))
      );
      for (let i = 0; i < warmCount; i++) {
        const lifeScale = 0.2 + Math.random() * 0.8;
        pool.spawnFromEmitter(cfg, geom, targetKeyRef.current, lifeScale);
      }
    };

    const drawParticle = (p: Particle) => {
      const progress = p.maxLife > 0 ? Math.max(0, Math.min(1, 1 - p.life / p.maxLife)) : 1;
      const alphaStart = typeof p.alphaStart === 'number' ? p.alphaStart : 1;
      const alphaEnd = typeof p.alphaEnd === 'number' ? p.alphaEnd : 0;
      const alpha = alphaStart + (alphaEnd - alphaStart) * progress;
      if (alpha <= 0.01) return;

      // Subtle gentle pulse for drifting ambient dust motes
      const pulse = p.phase !== undefined ? 0.82 + 0.18 * Math.sin(p.phase * 1.4) : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * pulse));

      const size = Math.max(2, Math.round(p.size));
      const drawX = Math.round(p.x - size * 0.5);
      const drawY = Math.round(p.y - size * 0.5);

      let sprite: HTMLCanvasElement | null = null;
      if (p.spriteKey) {
        const cached = spriteCache.get(p.spriteKey);
        if (cached !== undefined) {
          sprite = cached;
        } else {
          sprite = getSpriteCanvas(p.spriteKey) ?? null;
          spriteCache.set(p.spriteKey, sprite);
        }
      }

      if (sprite) {
        ctx.drawImage(sprite, drawX, drawY, size, size);
      } else {
        ctx.fillStyle = p.tint || p.color || '#fde047';
        ctx.fillRect(drawX, drawY, size, size);
      }
    };

    const sleep = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isRunning = false;
      if (width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);
      }
      setCanvasVisible(false);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (unmounted) return;

      // Respect Options frame-rate limit (vsync = unthrottled rAF).
      if (frameInterval > 0 && lastFrameTime > 0 && now - lastFrameTime < frameInterval - 0.5) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.1, Math.max(0.001, (now - lastSimTime) / 1000));
      lastSimTime = now;
      lastFrameTime = now;

      const cfg = getEffectiveConfig();
      const continuous = canEmitContinuously(cfg);

      if (!document.hidden) {
        if (width <= 0 || height <= 0) {
          resize();
        }
        maybePrewarm(cfg);

        if (cfg && width > 0 && height > 0) {
          const densityScale = reducedMotion ? 0.25 : 1;
          stepEmitterPool(
            pool,
            emitterState,
            cfg,
            geom,
            dt,
            continuous,
            targetKeyRef.current,
            densityScale
          );
        }
        pool.advance(dt, true);

        if (pool.activeCount === 0 && !continuous) {
          sleep();
          return;
        }

        if (width > 0 && height > 0) {
          setCanvasVisible(true);
          ctx.clearRect(0, 0, width, height);

          const activeCount = pool.activeCount;
          if (activeCount > 0) {
            const slots = pool.slots;
            let additiveCount = 0;
            spriteCache.clear();

            // Pass 1: standard source-over particles
            ctx.globalCompositeOperation = 'source-over';
            for (let i = 0; i < activeCount; i++) {
              const p = slots[i];
              if (p.additive) {
                additiveCount++;
                continue;
              }
              drawParticle(p);
            }

            // Pass 2: additive glow particles in a single composite switch
            if (additiveCount > 0) {
              ctx.globalCompositeOperation = 'lighter';
              for (let i = 0; i < activeCount; i++) {
                const p = slots[i];
                if (!p.additive) continue;
                drawParticle(p);
              }
              ctx.globalCompositeOperation = 'source-over';
            }
            ctx.globalAlpha = 1;
          }
        }
      } else if (pool.activeCount === 0 && !continuous) {
        sleep();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const wake = () => {
      if (unmounted) return;
      const cfg = getEffectiveConfig();
      const continuous = canEmitContinuously(cfg);
      if (!continuous && pool.activeCount === 0) {
        emitterState.accumulator = 0;
        sleep();
        return;
      }
      setCanvasVisible(true);
      if (width <= 0 || height <= 0) resize();
      maybePrewarm(cfg);
      if (!isRunning) {
        isRunning = true;
        lastSimTime = performance.now();
        lastFrameTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    syncActivityRef.current = wake;

    const spawnBurst = (countOverride?: number) => {
      if (!particlesGlobalEnabled) return;
      const cfg = getEffectiveConfig();
      if (!cfg) return;
      if (width <= 0 || height <= 0) resize();
      if (width <= 0 || height <= 0) return;
      const count = Math.max(1, Math.min(120, Math.round(countOverride ?? cfg.burstCount)));
      for (let i = 0; i < count; i++) {
        pool.spawnFromEmitter(cfg, geom, targetKeyRef.current);
      }
      wake();
    };

    readReducedMotion();
    if (typeof window !== 'undefined' && window.matchMedia) {
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    }
    const onMotionChange = () => readReducedMotion();
    mediaQuery?.addEventListener?.('change', onMotionChange);

    const ro =
      typeof ResizeObserver !== 'undefined' && canvas.parentElement
        ? new ResizeObserver(() => {
            resize();
            if (!isRunning && canEmitContinuously(getEffectiveConfig()) && width > 0 && height > 0) {
              wake();
            }
          })
        : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const unsubOverrides = subscribeUiEmitterOverrides(() => {
      const cfg = getEffectiveConfig();
      if (!canEmitContinuously(cfg)) {
        emitterState.accumulator = 0;
      }
      wake();
    });
    const unsubBurst = subscribeUiParticleBurst((burstKey, count) => {
      if (targetKeyRef.current && burstKey === targetKeyRef.current) {
        spawnBurst(count);
      }
    });
    const unsubSprites = subscribeSpritesUpdated(() => {
      spriteCache.clear();
    });
    const unsubPrefs = subscribeOptionsPrefs((prefs) => {
      frameInterval = computeFrameInterval(prefs.vsync, prefs.maxFps);
      lastFrameTime = 0;
      const nextEnabled = prefs.particlesEnabled !== false;
      if (nextEnabled !== particlesGlobalEnabled) {
        particlesGlobalEnabled = nextEnabled;
        if (!particlesGlobalEnabled) {
          emitterState.accumulator = 0;
          pool.clear();
          hasPrewarmed = false;
          sleep();
        } else {
          wake();
        }
      }
    });

    // Only measure and start the loop immediately if emission is actually active.
    if (canEmitContinuously(getEffectiveConfig())) {
      resize();
      wake();
    }

    return () => {
      unmounted = true;
      syncActivityRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      mediaQuery?.removeEventListener?.('change', onMotionChange);
      ro?.disconnect();
      unsubOverrides();
      unsubBurst();
      unsubSprites();
      unsubPrefs();
    };
  }, [respectReducedMotion, prewarm]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full pixel-img ${className}`}
      style={{ display: 'none' }}
    />
  );
};
