import { JumpPointFinder, VectorFlowField } from '../../../game/pathfinding';

export interface FlowFieldPreviewData {
  field: VectorFlowField;
  shaftsD: string;
  headsD: string;
}

export function buildFlowFieldArrowPaths(
  field: VectorFlowField,
  jps: JumpPointFinder
): FlowFieldPreviewData {
  const shafts: string[] = [];
  const heads: string[] = [];
  const halfLen = Math.min(field.cellWidth, field.cellHeight) * 0.27;
  const headBack = halfLen * 0.62;
  const headWing = halfLen * 0.45;

  for (let r = 0; r < field.rows; r++) {
    for (let c = 0; c < field.cols; c++) {
      if (!jps.isWalkable(c, r)) continue;
      const idx = r * field.cols + c;
      if (field.distances[idx] <= 0) continue;
      const vx = field.dirX[idx];
      const vy = field.dirY[idx];
      if (vx === 0 && vy === 0) continue;

      const cx = (c + 0.5) * field.cellWidth;
      const cy = (r + 0.5) * field.cellHeight;
      const sx = (cx - vx * halfLen).toFixed(1);
      const sy = (cy - vy * halfLen).toFixed(1);
      const tx = cx + vx * halfLen;
      const ty = cy + vy * halfLen;
      const txStr = tx.toFixed(1);
      const tyStr = ty.toFixed(1);
      const bx = tx - vx * headBack;
      const by = ty - vy * headBack;
      const w1x = (bx - vy * headWing).toFixed(1);
      const w1y = (by + vx * headWing).toFixed(1);
      const w2x = (bx + vy * headWing).toFixed(1);
      const w2y = (by - vx * headWing).toFixed(1);

      shafts.push(`M${sx} ${sy}L${txStr} ${tyStr}`);
      heads.push(`M${w1x} ${w1y}L${txStr} ${tyStr}L${w2x} ${w2y}`);
    }
  }

  return {
    field,
    shaftsD: shafts.join(''),
    headsD: heads.join(''),
  };
}
