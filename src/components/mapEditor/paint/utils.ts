import React from 'react';
import { getGridSlotMetrics, SpriteCollectionManifest, SpriteSheetEntry } from '../../../game/atlas';
import { getSpriteCanvas } from '../../../game/sprites';

export type SpriteCollectionEntry = SpriteSheetEntry;

export function createBlankSpriteDataUrl(w: number, h: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.min(512, Math.round(w)));
  canvas.height = Math.max(4, Math.min(512, Math.round(h)));
  return canvas.toDataURL('image/png');
}

export interface ImageBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface InspectedPixel {
  x: number;
  y: number;
  color: string;
  alpha: number;
}

export const PAINT_PALETTE_COLORS = [
  '#f4d35e',
  '#ee964b',
  '#f95738',
  '#8d3f66',
  '#6c4a8f',
  '#4b78a8',
  '#55a078',
  '#a8c66c',
  '#f5ebd1',
  '#28232d',
  '#ffffff',
  '#000000',
];

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return null;
}

export function getCanvasPixelCoords(event: React.PointerEvent<HTMLCanvasElement>): {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
} {
  const canvas = event.currentTarget;
  const bounds = canvas.getBoundingClientRect();
  const x = Math.max(
    0,
    Math.min(
      canvas.width - 1,
      Math.floor(((event.clientX - bounds.left) / Math.max(1, bounds.width)) * canvas.width)
    )
  );
  const y = Math.max(
    0,
    Math.min(
      canvas.height - 1,
      Math.floor(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * canvas.height)
    )
  );
  return { canvas, x, y };
}

export async function exportSpriteCollectionSheet(params: {
  manifest: SpriteCollectionManifest;
  overrides: Record<string, string>;
  drawGuides?: boolean;
}): Promise<{ ok: true; dataUrl: string } | { ok: false; reason: string }> {
  const { manifest, overrides, drawGuides = false } = params;
  const customImages = new Map<string, HTMLImageElement>();
  try {
    await Promise.all(
      Object.entries(overrides).map(
        ([key, dataUrl]) =>
          new Promise<void>((resolve, reject) => {
            const image = new Image();
            image.onload = () => {
              customImages.set(key, image);
              resolve();
            };
            image.onerror = () => reject(new Error(`Could not load custom sprite "${key}".`));
            image.src = dataUrl;
          })
      )
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, reason };
  }

  const canvas = document.createElement('canvas');
  canvas.width = manifest.sheetWidth;
  canvas.height = manifest.sheetHeight;
  const context = canvas.getContext('2d');
  if (!context) {
    return { ok: false, reason: 'canvas rendering is unavailable.' };
  }
  context.imageSmoothingEnabled = false;

  if (drawGuides && manifest.grid) {
    const grid = manifest.grid;
    const totalRows = Math.max(
      1,
      ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))
    );
    context.strokeStyle = 'rgba(120, 96, 72, 0.25)';
    context.lineWidth = 1;
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const m = getGridSlotMetrics(c, r, 1, 1, grid);
        context.strokeRect(m.slotX - 0.5, m.contentY - 0.5, m.slotW + 1, m.contentH + 1);
      }
    }
    if (grid.showLabels && grid.labelHeight > 0) {
      context.font = 'bold 9px monospace';
      context.textBaseline = 'bottom';
      context.fillStyle = '#d4c3a2';
      for (const sprite of manifest.sprites) {
        const m = getGridSlotMetrics(
          sprite.col ?? 0,
          sprite.row ?? 0,
          sprite.spanCols ?? 1,
          sprite.spanRows ?? 1,
          grid
        );
        const label =
          sprite.key.length * 5 > m.slotW
            ? sprite.key.slice(0, Math.max(3, Math.floor(m.slotW / 5)))
            : sprite.key;
        context.fillText(label, m.slotX, m.contentY - 2);
      }
    }
  }

  for (const sprite of manifest.sprites) {
    const source = customImages.get(sprite.key) ?? getSpriteCanvas(sprite.key);
    if (!source) {
      return { ok: false, reason: `missing "${sprite.key}".` };
    }
    context.drawImage(
      source,
      0,
      0,
      source.width,
      source.height,
      sprite.x,
      sprite.y,
      sprite.w,
      sprite.h
    );
  }
  try {
    return { ok: true, dataUrl: canvas.toDataURL('image/png') };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, reason };
  }
}

export function exportSpriteCollectionSheetSync(params: {
  manifest: SpriteCollectionManifest;
  drawGuides?: boolean;
}): { ok: true; dataUrl: string } | { ok: false; reason: string } {
  if (typeof document === 'undefined') {
    return { ok: false, reason: 'document is unavailable.' };
  }
  const { manifest, drawGuides = false } = params;
  const canvas = document.createElement('canvas');
  canvas.width = manifest.sheetWidth;
  canvas.height = manifest.sheetHeight;
  const context = canvas.getContext('2d');
  if (!context) {
    return { ok: false, reason: 'canvas rendering is unavailable.' };
  }
  context.imageSmoothingEnabled = false;

  if (drawGuides && manifest.grid) {
    const grid = manifest.grid;
    const totalRows = Math.max(
      1,
      ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))
    );
    context.strokeStyle = 'rgba(120, 96, 72, 0.25)';
    context.lineWidth = 1;
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const m = getGridSlotMetrics(c, r, 1, 1, grid);
        context.strokeRect(m.slotX - 0.5, m.contentY - 0.5, m.slotW + 1, m.contentH + 1);
      }
    }
  }

  for (const sprite of manifest.sprites) {
    const source = getSpriteCanvas(sprite.key);
    if (!source) {
      return { ok: false, reason: `missing "${sprite.key}".` };
    }
    context.drawImage(
      source,
      0,
      0,
      source.width,
      source.height,
      sprite.x,
      sprite.y,
      sprite.w,
      sprite.h
    );
  }
  try {
    return { ok: true, dataUrl: canvas.toDataURL('image/png') };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, reason };
  }
}
