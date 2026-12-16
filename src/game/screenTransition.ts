import {
  cloneUiScreenTransition,
  UiScreenTransitionConfig,
  UiTransitionEasing,
} from './uiFlow';

export interface ScreenTransitionRequest {
  id: number;
  config: UiScreenTransitionConfig;
  commit: () => void;
  isPreview?: boolean;
  sourceLabel?: string;
  targetLabel?: string;
}

type TransitionListener = (req: ScreenTransitionRequest) => void;

class ScreenTransitionController {
  private listeners = new Set<TransitionListener>();
  private seq = 1;

  public subscribe(listener: TransitionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public trigger(
    config: UiScreenTransitionConfig,
    commit: () => void,
    opts?: { isPreview?: boolean; sourceLabel?: string; targetLabel?: string }
  ): boolean {
    if (this.listeners.size === 0) {
      commit();
      return false;
    }
    const req: ScreenTransitionRequest = {
      id: this.seq++,
      config: cloneUiScreenTransition(config) ?? { ...config },
      commit,
      isPreview: opts?.isPreview,
      sourceLabel: opts?.sourceLabel,
      targetLabel: opts?.targetLabel,
    };
    for (const listener of this.listeners) {
      listener(req);
    }
    return true;
  }

  public preview(
    config: UiScreenTransitionConfig,
    labels?: { sourceLabel?: string; targetLabel?: string }
  ): void {
    const previewConfig: UiScreenTransitionConfig =
      config.type === 'none'
        ? { type: 'fade', durationMs: 320, easing: 'ease_in_out' }
        : {
            ...(cloneUiScreenTransition(config) ?? config),
            durationMs: Math.max(120, config.durationMs || 500),
          };
    this.trigger(previewConfig, () => {}, {
      isPreview: true,
      sourceLabel: labels?.sourceLabel,
      targetLabel: labels?.targetLabel,
    });
  }
}

export const screenTransitionBus = new ScreenTransitionController();

export function applyTransitionEasing(t: number, easing: UiTransitionEasing): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return x;
    case 'ease_in':
      return x * x * x;
    case 'ease_out': {
      const inv = 1 - x;
      return 1 - inv * inv * inv;
    }
    case 'ease_in_out':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
}

export function transitionNeedsTwoPhaseSwitch(config: UiScreenTransitionConfig): boolean {
  if (config.type === 'dip' || config.type === 'pixelation') return true;
  if (
    (config.type === 'bar_wipe' || config.type === 'shutter' || config.type === 'iris_mask') &&
    config.twoPhase
  ) {
    return true;
  }
  return false;
}

export function transitionNeedsToCapture(config: UiScreenTransitionConfig): boolean {
  if (config.type === 'pixelation') return true;
  if (config.type === 'diagonal_slide' && config.slideMode === 'push') return true;
  return false;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageFitted(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  objectFit: string
): void {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (!nw || !nh || w <= 0 || h <= 0) return;

  if (objectFit === 'cover') {
    const scale = Math.max(w / nw, h / nh);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (nw - sw) / 2;
    const sy = (nh - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    return;
  }
  if (objectFit === 'contain') {
    const scale = Math.min(w / nw, h / nh);
    const dw = nw * scale;
    const dh = nh * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return;
  }
  ctx.drawImage(img, x, y, w, h);
}

/**
 * Synchronously composites canvases, backdrop images, RPG boxes, and text under `rootEl`
 * onto an offscreen canvas for crisp, zero-taint transition rendering.
 */
export function captureScreenSnapshot(
  rootEl: HTMLElement | null,
  width: number,
  height: number,
  ignoreEl?: HTMLElement | null
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#14101a';
  ctx.fillRect(0, 0, w, h);

  if (!rootEl) return canvas;

  const rootRect = rootEl.getBoundingClientRect();
  const offsetX = rootRect.left;
  const offsetY = rootRect.top;

  const paintNode = (el: Element): void => {
    if (el === ignoreEl) return;
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const opacity = parseFloat(style.opacity || '1');
    if (!Number.isFinite(opacity) || opacity <= 0.01) return;

    const rect = el.getBoundingClientRect();
    const rx = rect.left - offsetX;
    const ry = rect.top - offsetY;
    const rw = rect.width;
    const rh = rect.height;

    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * Math.min(1, opacity);

    if (el instanceof HTMLCanvasElement) {
      if (rw > 0 && rh > 0 && el.width > 0 && el.height > 0) {
        try {
          ctx.drawImage(el, rx, ry, rw, rh);
        } catch {
          // Ignore tainted canvases if any
        }
      }
    } else if (el instanceof HTMLImageElement) {
      if (rw > 0 && rh > 0 && el.complete && el.naturalWidth > 0) {
        try {
          const prevSmooth = ctx.imageSmoothingEnabled;
          ctx.imageSmoothingEnabled = style.imageRendering !== 'pixelated';
          drawImageFitted(ctx, el, rx, ry, rw, rh, style.objectFit || 'fill');
          ctx.imageSmoothingEnabled = prevSmooth;
        } catch {
          // Ignore tainted images
        }
      }
    } else if (rw > 0 && rh > 0) {
      const bg = style.backgroundColor;
      const hasBg =
        bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';
      const borderW = parseFloat(style.borderTopWidth || '0') || 0;
      const borderCol = style.borderTopColor;
      const hasBorder =
        borderW > 0 &&
        borderCol &&
        borderCol !== 'transparent' &&
        borderCol !== 'rgba(0, 0, 0, 0)';
      const radius = parseFloat(style.borderTopLeftRadius || '0') || 0;

      if (hasBg || hasBorder) {
        drawRoundedRectPath(ctx, rx, ry, rw, rh, radius);
        if (hasBg) {
          ctx.fillStyle = bg;
          ctx.fill();
        }
        if (hasBorder) {
          ctx.lineWidth = borderW;
          ctx.strokeStyle = borderCol;
          ctx.stroke();
        }
      }
    }

    if (el instanceof HTMLElement && !(el instanceof HTMLCanvasElement)) {
      const shouldClip = style.overflow === 'hidden' || style.overflowX === 'hidden';
      if (shouldClip && rw > 0 && rh > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
      }

      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) {
          const text = child.textContent?.replace(/\s+/g, ' ').trim();
          if (!text) continue;
          try {
            const range = document.createRange();
            range.selectNodeContents(child);
            const tRect = range.getBoundingClientRect();
            if (tRect.width > 0 && tRect.height > 0) {
              ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
              ctx.fillStyle = style.color || '#ffe9b3';
              ctx.textBaseline = 'middle';
              ctx.textAlign = 'left';
              ctx.fillText(
                text,
                tRect.left - offsetX,
                tRect.top - offsetY + tRect.height / 2,
                Math.max(10, tRect.width + 6)
              );
            }
          } catch {
            // Ignore text range measurement issues
          }
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          paintNode(child as Element);
        }
      }

      if (shouldClip && rw > 0 && rh > 0) {
        ctx.restore();
      }
    }

    ctx.globalAlpha = prevAlpha;
  };

  paintNode(rootEl);
  return canvas;
}

export function buildPreviewTargetCanvas(
  width: number,
  height: number,
  config: UiScreenTransitionConfig,
  sourceLabel = 'Current Screen',
  targetLabel = 'Next Screen'
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e1b4b');
  grad.addColorStop(1, '#140e1f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative grid on preview target
  ctx.strokeStyle = 'rgba(226, 190, 120, 0.12)';
  ctx.lineWidth = 1;
  const step = 48;
  for (let gx = 0; gx < w; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Center RPG preview card representing destination screen
  const cardW = Math.min(460, Math.max(240, w * 0.48));
  const cardH = Math.min(220, Math.max(140, h * 0.34));
  const cx = (w - cardW) / 2;
  const cy = (h - cardH) / 2;

  drawRoundedRectPath(ctx, cx, cy, cardW, cardH, 10);
  ctx.fillStyle = 'rgba(26, 20, 34, 0.96)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d9b163';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('TRANSITION PREVIEW', w / 2, cy + 36);

  ctx.fillStyle = '#fff5db';
  ctx.font = 'bold 22px serif';
  ctx.fillText(targetLabel, w / 2, cy + cardH / 2 - 6);

  ctx.fillStyle = '#c7baaa';
  ctx.font = '13px monospace';
  ctx.fillText(`${sourceLabel}  ->  ${targetLabel}`, w / 2, cy + cardH / 2 + 28);

  ctx.fillStyle = '#fde68a';
  ctx.font = '12px monospace';
  ctx.fillText(
    `${config.type.toUpperCase()} · ${config.durationMs}ms · ${config.easing}`,
    w / 2,
    cy + cardH - 30
  );

  return c;
}

export interface NoiseDissolveField {
  cols: number;
  rows: number;
  values: Float32Array;
  maskCanvas: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
  imageData: ImageData;
}

function hash2d(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothValueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy, seed);
  const b = hash2d(ix + 1, iy, seed);
  const c = hash2d(ix, iy + 1, seed);
  const d = hash2d(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function createNoiseDissolveField(
  width: number,
  height: number,
  noiseScale = 16,
  seed = 1337
): NoiseDissolveField {
  const safeScale = Math.max(4, Math.min(64, noiseScale));
  const maxDim = 260;
  const aspect = width / Math.max(1, height);
  const cols = Math.max(
    48,
    Math.min(maxDim, Math.round(width / Math.max(2, safeScale * 0.35)))
  );
  const rows = Math.max(32, Math.min(maxDim, Math.round(cols / Math.max(0.35, aspect))));

  const values = new Float32Array(cols * rows);
  const freq = Math.max(2, width / Math.max(16, safeScale * 5));
  for (let r = 0; r < rows; r++) {
    const ny = (r / rows) * (freq / Math.max(0.5, aspect));
    for (let c = 0; c < cols; c++) {
      const nx = (c / cols) * freq;
      const n1 = smoothValueNoise(nx, ny, seed);
      const n2 = smoothValueNoise(nx * 2.15 + 17.3, ny * 2.15 + 31.7, seed + 101);
      const n3 = smoothValueNoise(nx * 4.5 + 53.1, ny * 4.5 + 11.9, seed + 251);
      values[r * cols + c] = Math.max(0, Math.min(1, n1 * 0.58 + n2 * 0.28 + n3 * 0.14));
    }
  }

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = cols;
  maskCanvas.height = rows;
  const maskCtx = maskCanvas.getContext('2d')!;
  const imageData = maskCtx.createImageData(cols, rows);
  return { cols, rows, values, maskCanvas, maskCtx, imageData };
}

function parseHexRgb(hex?: string): [number, number, number] | null {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex.trim())) return null;
  const clean = hex.trim().slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export interface TransitionRenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  rawProgress: number;
  config: UiScreenTransitionConfig;
  fromCanvas: HTMLCanvasElement;
  toCanvas: HTMLCanvasElement | null;
  isPreview: boolean;
  noiseField: NoiseDissolveField | null;
  scratchCanvas: HTMLCanvasElement;
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  shape: 'circle' | 'diamond' | 'box',
  cx: number,
  cy: number,
  radius: number
): void {
  const r = Math.max(0.5, radius);
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'diamond') {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else {
    ctx.rect(cx - r, cy - r, r * 2, r * 2);
  }
}

export function renderScreenTransitionFrame({
  ctx,
  width,
  height,
  rawProgress,
  config,
  fromCanvas,
  toCanvas,
  isPreview,
  noiseField,
  scratchCanvas,
}: TransitionRenderContext): void {
  const p = Math.max(0, Math.min(1, rawProgress));
  ctx.clearRect(0, 0, width, height);

  const twoPhase = transitionNeedsTwoPhaseSwitch(config);
  const baseCanvas =
    twoPhase ? (p < 0.5 ? fromCanvas : toCanvas) : toCanvas;

  // In preview mode (or before two-phase capture), draw destination beneath cutout effects
  if (isPreview && !twoPhase && toCanvas) {
    ctx.drawImage(toCanvas, 0, 0, width, height);
  } else if (twoPhase && baseCanvas && isPreview) {
    ctx.drawImage(baseCanvas, 0, 0, width, height);
  }

  switch (config.type) {
    case 'none': {
      return;
    }

    case 'fade': {
      const e = applyTransitionEasing(p, config.easing);
      ctx.save();
      ctx.globalAlpha = 1 - e;
      ctx.drawImage(fromCanvas, 0, 0, width, height);
      ctx.restore();
      return;
    }

    case 'dip': {
      const hold = Math.max(0, Math.min(0.5, config.holdRatio ?? 0.15));
      const ramp = Math.max(0.001, (1 - hold) / 2);
      const color = config.color || '#000000';
      let coverAlpha = 1;
      if (p < ramp) {
        coverAlpha = applyTransitionEasing(p / ramp, config.easing);
      } else if (p > 1 - ramp) {
        coverAlpha = 1 - applyTransitionEasing((p - (1 - ramp)) / ramp, config.easing);
      }
      if (isPreview && p < 0.5) {
        ctx.drawImage(fromCanvas, 0, 0, width, height);
      } else if (isPreview && p >= 0.5 && toCanvas) {
        ctx.drawImage(toCanvas, 0, 0, width, height);
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, coverAlpha));
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    }

    case 'bar_wipe': {
      const dir = config.direction ?? 'right';
      const bars = Math.max(2, Math.min(24, config.barCount ?? 8));
      const stagger = Math.max(0, Math.min(0.85, config.stagger ?? 0.45));
      const color = config.color || '#000000';
      const horizontalTravel = dir === 'left' || dir === 'right';
      const barSize = (horizontalTravel ? height : width) / bars;
      const span = horizontalTravel ? width : height;

      const drawBarsMask = (
        targetCtx: CanvasRenderingContext2D,
        phaseProgress: number,
        fillMode: boolean
      ) => {
        const localWin = Math.max(0.08, 1 - stagger);
        for (let i = 0; i < bars; i++) {
          const delay = bars > 1 ? (i / (bars - 1)) * stagger : 0;
          const barRaw = Math.max(0, Math.min(1, (phaseProgress - delay) / localWin));
          const barEase = applyTransitionEasing(barRaw, config.easing);
          if (barEase <= 0.001) continue;
          const len = span * barEase;
          let bx = 0;
          let by = 0;
          let bw = 0;
          let bh = 0;
          if (dir === 'right') {
            bx = 0;
            by = i * barSize;
            bw = len;
            bh = barSize + 1;
          } else if (dir === 'left') {
            bx = width - len;
            by = i * barSize;
            bw = len;
            bh = barSize + 1;
          } else if (dir === 'down') {
            bx = i * barSize;
            by = 0;
            bw = barSize + 1;
            bh = len;
          } else {
            bx = i * barSize;
            by = height - len;
            bw = barSize + 1;
            bh = len;
          }
          if (fillMode) {
            targetCtx.fillRect(bx, by, bw, bh);
          } else {
            targetCtx.fillRect(bx, by, bw, bh);
          }
        }
      };

      if (config.twoPhase) {
        ctx.fillStyle = color;
        if (p < 0.5) {
          if (isPreview) ctx.drawImage(fromCanvas, 0, 0, width, height);
          ctx.fillStyle = color;
          drawBarsMask(ctx, p * 2, true);
        } else {
          if (isPreview && toCanvas) ctx.drawImage(toCanvas, 0, 0, width, height);
          const sCtx = scratchCanvas.getContext('2d');
          if (sCtx) {
            if (scratchCanvas.width !== width || scratchCanvas.height !== height) {
              scratchCanvas.width = width;
              scratchCanvas.height = height;
            }
            sCtx.clearRect(0, 0, width, height);
            sCtx.fillStyle = color;
            sCtx.fillRect(0, 0, width, height);
            sCtx.globalCompositeOperation = 'destination-out';
            drawBarsMask(sCtx, (p - 0.5) * 2, false);
            sCtx.globalCompositeOperation = 'source-over';
            ctx.drawImage(scratchCanvas, 0, 0, width, height);
          }
        }
        return;
      }

      // Single-phase: mask out fromCanvas with destination-out bars revealing Screen B
      const sCtx = scratchCanvas.getContext('2d');
      if (sCtx) {
        if (scratchCanvas.width !== width || scratchCanvas.height !== height) {
          scratchCanvas.width = width;
          scratchCanvas.height = height;
        }
        sCtx.clearRect(0, 0, width, height);
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.drawImage(fromCanvas, 0, 0, width, height);
        sCtx.globalCompositeOperation = 'destination-out';
        sCtx.fillStyle = '#000000';
        drawBarsMask(sCtx, p, false);
        sCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(scratchCanvas, 0, 0, width, height);
      }
      return;
    }

    case 'diagonal_slide': {
      const e = applyTransitionEasing(p, config.easing);
      const rad = ((config.angleDeg ?? 35) * Math.PI) / 180;
      const ux = Math.cos(rad);
      const uy = Math.sin(rad);
      const slideMode = config.slideMode ?? 'slide';

      const corners = [
        [0, 0],
        [width, 0],
        [0, height],
        [width, height],
      ];
      let minProj = Infinity;
      let maxProj = -Infinity;
      for (const [cx, cy] of corners) {
        const proj = cx * ux + cy * uy;
        if (proj < minProj) minProj = proj;
        if (proj > maxProj) maxProj = proj;
      }
      const span = Math.max(1, maxProj - minProj);

      if (slideMode === 'slide') {
        ctx.save();
        ctx.translate(ux * span * e, uy * span * e);
        ctx.drawImage(fromCanvas, 0, 0, width, height);
        ctx.restore();
        return;
      }

      if (slideMode === 'push') {
        if (toCanvas) {
          ctx.save();
          ctx.translate(-ux * span * (1 - e), -uy * span * (1 - e));
          ctx.drawImage(toCanvas, 0, 0, width, height);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(ux * span * e, uy * span * e);
        ctx.drawImage(fromCanvas, 0, 0, width, height);
        ctx.restore();
        return;
      }

      // 'wipe': diagonal clip plane across fromCanvas
      const cut = minProj + span * e;
      const featherPx = Math.max(0, (config.feather ?? 0.03) * span * 0.25);
      const sCtx = scratchCanvas.getContext('2d');
      if (sCtx) {
        if (scratchCanvas.width !== width || scratchCanvas.height !== height) {
          scratchCanvas.width = width;
          scratchCanvas.height = height;
        }
        sCtx.clearRect(0, 0, width, height);
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.drawImage(fromCanvas, 0, 0, width, height);
        sCtx.globalCompositeOperation = 'destination-out';

        const x0 = width / 2 + ux * (minProj - (width / 2 * ux + height / 2 * uy));
        const y0 = height / 2 + uy * (minProj - (width / 2 * ux + height / 2 * uy));
        const grad = sCtx.createLinearGradient(
          x0 + ux * (cut - minProj - featherPx),
          y0 + uy * (cut - minProj - featherPx),
          x0 + ux * (cut - minProj + featherPx + 1),
          y0 + uy * (cut - minProj + featherPx + 1)
        );
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        sCtx.fillStyle = grad;
        sCtx.fillRect(0, 0, width, height);
        sCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(scratchCanvas, 0, 0, width, height);
      }
      return;
    }

    case 'shutter': {
      const orientation = config.orientation ?? 'horizontal';
      const slats = Math.max(2, Math.min(24, config.slatCount ?? 10));
      const style = config.shutterStyle ?? 'blinds';
      const color = config.color || '#0d0914';
      const isHoriz = orientation === 'horizontal';
      const stripTotal = isHoriz ? height : width;
      const stripLen = isHoriz ? width : height;

      const drawShutterStrips = (
        targetCtx: CanvasRenderingContext2D,
        openFraction: number
      ) => {
        if (style === 'curtain') {
          const halfCount = Math.max(1, Math.round(slats / 2));
          const halfW = (isHoriz ? height : width) / (halfCount * 2);
          for (let i = 0; i < halfCount * 2; i++) {
            const pairStart = Math.floor(i / 2) * halfW * 2;
            const pairMid = pairStart + halfW;
            const size = halfW * openFraction;
            if (size <= 0.4) continue;
            if (isHoriz) {
              const y = i % 2 === 0 ? pairStart : pairMid + (halfW - size);
              targetCtx.fillRect(0, y, stripLen, size + 0.5);
            } else {
              const x = i % 2 === 0 ? pairStart : pairMid + (halfW - size);
              targetCtx.fillRect(x, 0, size + 0.5, stripLen);
            }
          }
          return;
        }

        const slatSize = stripTotal / slats;
        for (let i = 0; i < slats; i++) {
          const offset = i * slatSize;
          const sz = slatSize * openFraction;
          if (sz <= 0.4) continue;
          const centerPad = (slatSize - sz) / 2;
          if (isHoriz) {
            targetCtx.fillRect(0, offset + centerPad, stripLen, sz + 0.5);
          } else {
            targetCtx.fillRect(offset + centerPad, 0, sz + 0.5, stripLen);
          }
        }
      };

      if (config.twoPhase) {
        if (p < 0.5) {
          if (isPreview) ctx.drawImage(fromCanvas, 0, 0, width, height);
          const closeP = applyTransitionEasing(p * 2, config.easing);
          ctx.fillStyle = color;
          drawShutterStrips(ctx, closeP);
        } else {
          if (isPreview && toCanvas) ctx.drawImage(toCanvas, 0, 0, width, height);
          const openP = applyTransitionEasing((p - 0.5) * 2, config.easing);
          ctx.fillStyle = color;
          drawShutterStrips(ctx, 1 - openP);
        }
        return;
      }

      const revealP = applyTransitionEasing(p, config.easing);
      const sCtx = scratchCanvas.getContext('2d');
      if (sCtx) {
        if (scratchCanvas.width !== width || scratchCanvas.height !== height) {
          scratchCanvas.width = width;
          scratchCanvas.height = height;
        }
        sCtx.clearRect(0, 0, width, height);
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.drawImage(fromCanvas, 0, 0, width, height);
        sCtx.globalCompositeOperation = 'destination-out';
        sCtx.fillStyle = '#000000';
        drawShutterStrips(sCtx, revealP);
        sCtx.globalCompositeOperation = 'source-over';
        ctx.drawImage(scratchCanvas, 0, 0, width, height);
      }
      return;
    }

    case 'iris_mask': {
      const shape = config.irisShape ?? 'circle';
      const cx = (config.centerX ?? 0.5) * width;
      const cy = (config.centerY ?? 0.5) * height;
      const feather = Math.max(0, Math.min(0.35, config.feather ?? 0.06));
      const color = config.color || '#000000';

      const corners = [
        [0, 0],
        [width, 0],
        [0, height],
        [width, height],
      ];
      let maxR = 1;
      for (const [x, y] of corners) {
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        const d =
          shape === 'circle'
            ? Math.hypot(dx, dy)
            : shape === 'diamond'
              ? dx + dy
              : Math.max(dx, dy);
        if (d > maxR) maxR = d;
      }
      maxR *= 1.04;

      const sCtx = scratchCanvas.getContext('2d');
      if (!sCtx) return;
      if (scratchCanvas.width !== width || scratchCanvas.height !== height) {
        scratchCanvas.width = width;
        scratchCanvas.height = height;
      }

      const punchIris = (radius: number, fillSource: HTMLCanvasElement | string) => {
        sCtx.clearRect(0, 0, width, height);
        sCtx.globalCompositeOperation = 'source-over';
        if (typeof fillSource === 'string') {
          sCtx.fillStyle = fillSource;
          sCtx.fillRect(0, 0, width, height);
        } else {
          sCtx.drawImage(fillSource, 0, 0, width, height);
        }
        if (radius <= 0.5) return;
        sCtx.globalCompositeOperation = 'destination-out';
        const featherPx = radius * feather * 2.2;
        if (shape === 'circle' && featherPx > 2) {
          const inner = Math.max(0, radius - featherPx);
          const grad = sCtx.createRadialGradient(cx, cy, inner, cx, cy, radius);
          grad.addColorStop(0, 'rgba(0,0,0,1)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          sCtx.fillStyle = grad;
          sCtx.beginPath();
          sCtx.arc(cx, cy, radius, 0, Math.PI * 2);
          sCtx.fill();
        } else {
          sCtx.fillStyle = '#000000';
          traceShapePath(sCtx, shape, cx, cy, radius);
          sCtx.fill();
        }
        sCtx.globalCompositeOperation = 'source-over';
      };

      if (config.twoPhase) {
        if (p < 0.5) {
          if (isPreview) ctx.drawImage(fromCanvas, 0, 0, width, height);
          const e = applyTransitionEasing(p * 2, config.easing);
          punchIris(maxR * (1 - e), color);
          ctx.drawImage(scratchCanvas, 0, 0, width, height);
        } else {
          if (isPreview && toCanvas) ctx.drawImage(toCanvas, 0, 0, width, height);
          const e = applyTransitionEasing((p - 0.5) * 2, config.easing);
          punchIris(maxR * e, color);
          ctx.drawImage(scratchCanvas, 0, 0, width, height);
        }
        return;
      }

      const e = applyTransitionEasing(p, config.easing);
      punchIris(maxR * e, fromCanvas);
      ctx.drawImage(scratchCanvas, 0, 0, width, height);
      return;
    }

    case 'noise_dissolve': {
      const e = applyTransitionEasing(p, config.easing);
      const softness = Math.max(0.02, Math.min(0.45, config.softness ?? 0.18));
      const edgeRgb = parseHexRgb(config.color);
      const field =
        noiseField ?? createNoiseDissolveField(width, height, config.noiseScale, config.seed);

      const threshold = e * (1 + softness * 2) - softness;
      const data = field.imageData.data;
      const vals = field.values;

      for (let i = 0; i < vals.length; i++) {
        const n = vals[i];
        const alphaFloat = Math.max(0, Math.min(1, (n - threshold) / softness));
        const idx = i * 4;
        if (edgeRgb && alphaFloat > 0.02 && alphaFloat < 0.85) {
          const glow = Math.sin((alphaFloat / 0.85) * Math.PI);
          data[idx] = edgeRgb[0];
          data[idx + 1] = edgeRgb[1];
          data[idx + 2] = edgeRgb[2];
          data[idx + 3] = Math.round(alphaFloat * 255);
          // Encode edge boost smoothly via alpha overlay
          if (glow > 0.25) {
            data[idx + 3] = Math.round(Math.min(1, alphaFloat + glow * 0.25) * 255);
          }
        } else {
          data[idx] = 255;
          data[idx + 1] = 255;
          data[idx + 2] = 255;
          data[idx + 3] = Math.round(alphaFloat * 255);
        }
      }
      field.maskCtx.putImageData(field.imageData, 0, 0);

      const sCtx = scratchCanvas.getContext('2d');
      if (!sCtx) return;
      if (scratchCanvas.width !== width || scratchCanvas.height !== height) {
        scratchCanvas.width = width;
        scratchCanvas.height = height;
      }
      sCtx.clearRect(0, 0, width, height);
      sCtx.globalCompositeOperation = 'source-over';
      sCtx.imageSmoothingEnabled = false;
      sCtx.drawImage(field.maskCanvas, 0, 0, width, height);
      sCtx.globalCompositeOperation = 'source-in';
      sCtx.imageSmoothingEnabled = true;
      sCtx.drawImage(fromCanvas, 0, 0, width, height);

      if (edgeRgb) {
        // Add subtle burn/magic rim on dissolving frontier
        for (let i = 0; i < vals.length; i++) {
          const n = vals[i];
          const alphaFloat = (n - threshold) / softness;
          const idx = i * 4;
          if (alphaFloat > 0.05 && alphaFloat < 0.72) {
            const glow = Math.sin(((alphaFloat - 0.05) / 0.67) * Math.PI);
            data[idx] = edgeRgb[0];
            data[idx + 1] = edgeRgb[1];
            data[idx + 2] = edgeRgb[2];
            data[idx + 3] = Math.round(glow * 195);
          } else {
            data[idx + 3] = 0;
          }
        }
        field.maskCtx.putImageData(field.imageData, 0, 0);
        sCtx.globalCompositeOperation = 'lighter';
        sCtx.imageSmoothingEnabled = false;
        sCtx.drawImage(field.maskCanvas, 0, 0, width, height);
      }

      sCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(scratchCanvas, 0, 0, width, height);
      return;
    }

    case 'pixelation': {
      const maxBlock = Math.max(4, Math.min(96, config.maxPixelSize ?? 48));
      const inPhase1 = p < 0.5;
      const source = inPhase1 ? fromCanvas : toCanvas ?? fromCanvas;
      const subP = inPhase1 ? p * 2 : 1 - (p - 0.5) * 2;
      const e = applyTransitionEasing(subP, config.easing);
      const blockSize = Math.max(1, 1 + (maxBlock - 1) * e);

      const smallW = Math.max(2, Math.round(width / blockSize));
      const smallH = Math.max(2, Math.round(height / blockSize));
      if (scratchCanvas.width !== smallW || scratchCanvas.height !== smallH) {
        scratchCanvas.width = smallW;
        scratchCanvas.height = smallH;
      }
      const sCtx = scratchCanvas.getContext('2d');
      if (!sCtx) return;
      sCtx.clearRect(0, 0, smallW, smallH);
      sCtx.imageSmoothingEnabled = true;
      sCtx.drawImage(source, 0, 0, smallW, smallH);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(scratchCanvas, 0, 0, width, height);
      ctx.restore();
      return;
    }
  }
}
