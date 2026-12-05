const REFERENCE_VIEW_AREA = 1280 * 720;

export function getMapScale(viewW: number, viewH: number) {
  const viewArea = Math.max(1, viewW) * Math.max(1, viewH);
  return Math.sqrt(viewArea / REFERENCE_VIEW_AREA);
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
) {
  const scale = getMapScale(viewW, viewH);
  return {
    x: camX + (screenX - viewW / 2) / scale,
    y: camY + (screenY - viewH / 2) / scale,
  };
}
