import { MAP_DATA } from '../constants';
import { getSpriteCanvas } from '../sprites';

export function terrainHash(c: number, r: number) {
  const value = Math.sin(c * 127.1 + r * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

export function worldToScreen(
  wx: number,
  wy: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
) {
  return { x: wx - (camX - viewW / 2), y: wy - (camY - viewH / 2) };
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
  centered = true
) {
  const sp = getSpriteCanvas(key);
  if (!sp) return;
  if (centered) ctx.drawImage(sp, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  else ctx.drawImage(sp, Math.round(x), Math.round(y), w, h);
}

export function getObstacleDrawSize(kind: string): { width: number; height: number } {
  return MAP_DATA.propDrawSizes[kind] || { width: 32, height: 32 };
}

export const CREEP_DRAW_SIZE: Record<'wolf' | 'snake' | 'lion', [number, number]> = {
  wolf: [40, 32],
  snake: [36, 32],
  lion: [54, 44],
};

export function drawFakeShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  castScale = 1.25,
  castOffsetX = 4,
  castOffsetY = 2
) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 14, 0.24)';
  ctx.beginPath();
  ctx.ellipse(
    x + castOffsetX,
    y + castOffsetY,
    rx * castScale,
    ry * castScale,
    0.16,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.fillStyle = 'rgba(8, 6, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.9, ry * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawTargetHudHighlight(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  boxLeft: number,
  boxTop: number,
  boxW: number,
  boxH: number,
  ringYOffset: number,
  ringRx: number,
  ringRy: number,
  isHovered: boolean,
  isPredictedAttack: boolean,
  isEnemy: boolean,
  time: number
) {
  if (!isHovered && !isPredictedAttack) return;

  const pulse = 0.72 + 0.28 * Math.sin(time * 7);
  const color = isPredictedAttack
    ? isHovered
      ? '#fde047'
      : '#f87171'
    : isEnemy
      ? '#fde047'
      : '#7dd3fc';

  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = isPredictedAttack ? 2.5 : 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + ringYOffset, ringRx, ringRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (isPredictedAttack) {
    ctx.globalAlpha = 0.18 * pulse;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy + ringYOffset, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = '#140e18';
  ctx.lineWidth = 4;
  const arm = Math.max(5, Math.min(9, Math.round(Math.min(boxW, boxH) * 0.22)));
  const x0 = Math.round(boxLeft);
  const y0 = Math.round(boxTop);
  const x1 = Math.round(boxLeft + boxW);
  const y1 = Math.round(boxTop + boxH);

  const traceCorners = () => {
    ctx.beginPath();
    ctx.moveTo(x0, y0 + arm);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + arm, y0);
    ctx.moveTo(x1 - arm, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y0 + arm);
    ctx.moveTo(x0, y1 - arm);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0 + arm, y1);
    ctx.moveTo(x1 - arm, y1);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1, y1 - arm);
    ctx.stroke();
  };

  traceCorners();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  traceCorners();

  if (isPredictedAttack) {
    const bob = Math.sin(time * 8) * 1.5;
    const tipY = y0 - 4 + bob;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#140e18';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, tipY + 5);
    ctx.lineTo(cx - 5, tipY - 2);
    ctx.lineTo(cx + 5, tipY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
