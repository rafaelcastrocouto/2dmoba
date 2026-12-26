// Normalize zoom by total viewport area (against a 1280x720 baseline) instead of width or height alone
// so desktop, ultrawide, and mobile viewports see roughly equal tactical battlefield area.
const REFERENCE_VIEW_AREA = 1280 * 720;

export function getGameScale(viewW: number, viewH: number) {
  const viewArea = Math.max(1, viewW) * Math.max(1, viewH);
  return Math.sqrt(viewArea / REFERENCE_VIEW_AREA);
}

/** Converts screen-space pointer coordinates into world coordinates centered around (camX, camY). */
export function screenToWorld(
  screenX: number,
  screenY: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
) {
  const scale = getGameScale(viewW, viewH);
  return {
    x: camX + (screenX - viewW / 2) / scale,
    y: camY + (screenY - viewH / 2) / scale,
  };
}

/** Converts world coordinates into screen-space coordinates centered around (camX, camY). */
export function worldToScreen(
  worldX: number,
  worldY: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
) {
  const scale = getGameScale(viewW, viewH);
  return {
    x: (worldX - camX) * scale + viewW / 2,
    y: (worldY - camY) * scale + viewH / 2,
  };
}
