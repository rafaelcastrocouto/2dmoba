import {
  AutotileSlot,
  normalizeSpriteCollectionManifest,
} from '../../../game/atlas';

export { normalizeSpriteCollectionManifest };

export function createStarterAutotileSlotDataUrl(
  slot: AutotileSlot,
  fillColor = '#7d6c53',
  rimColor = '#f4d35e',
  edgeColor = '#28232d',
  tileSize = 32
): string {
  const size = Math.max(8, Math.min(128, Math.round(tileSize)));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const top = slot === 'tl' || slot === 't' || slot === 'tr';
  const bottom = slot === 'bl' || slot === 'b' || slot === 'br';
  const left = slot === 'tl' || slot === 'l' || slot === 'bl';
  const right = slot === 'tr' || slot === 'r' || slot === 'br';
  const rim = Math.max(2, Math.round(size * 0.12));

  ctx.fillStyle = fillColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle pixel texture variation
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(
    Math.floor(size * 0.15),
    Math.floor(size * 0.18),
    Math.max(2, Math.floor(size * 0.28)),
    Math.max(2, Math.floor(size * 0.2))
  );
  ctx.fillRect(
    Math.floor(size * 0.56),
    Math.floor(size * 0.58),
    Math.max(2, Math.floor(size * 0.26)),
    Math.max(2, Math.floor(size * 0.2))
  );

  if (top) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, 0, size, 1);
    ctx.fillStyle = rimColor;
    ctx.fillRect(0, 1, size, rim);
  }
  if (bottom) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, size - 1, size, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, size - 1 - rim, size, rim);
  }
  if (left) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, 0, 1, size);
    ctx.fillStyle = rimColor;
    ctx.fillRect(1, 0, rim, size);
  }
  if (right) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(size - 1, 0, 1, size);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(size - 1 - rim, 0, rim, size);
  }
  return canvas.toDataURL('image/png');
}
