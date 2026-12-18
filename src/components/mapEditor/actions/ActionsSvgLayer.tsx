import React from 'react';
import { MapData, MapPath } from '../../../game/constants';
import { MapActionRule } from '../../../game/mapActions';
import { ActionPickTarget, EditorSnapshot } from '../types';

interface ActionsSvgLayerProps {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  mapPaths: MapPath[];
  selectedRule: MapActionRule | null;
  pickTarget: ActionPickTarget;
}

export const ActionsSvgLayer: React.FC<ActionsSvgLayerProps> = ({
  baseMap,
  snapshot,
  mapPaths,
  selectedRule,
  pickTarget,
}) => {
  const referencedPathPoints: Array<{ key: string; x: number; y: number; label: string }> = [];
  const referencedUnitPoints: Array<{ key: string; x: number; y: number; label: string }> = [];
  const referencedRegionIds = new Set<string>();

  if (selectedRule) {
    selectedRule.triggers.forEach((t) => {
      if (t.regionPathId) referencedRegionIds.add(t.regionPathId);
    });
    selectedRule.conditions.forEach((c) => {
      if (c.regionPathId) referencedRegionIds.add(c.regionPathId);
    });
    selectedRule.actions.forEach((a) => {
      if (a.regionPathId) referencedRegionIds.add(a.regionPathId);
      if (a.pathId) {
        const pathObj = mapPaths.find((p) => p.id === a.pathId);
        if (pathObj && pathObj.points.length > 0) {
          const idx = Math.max(0, Math.min(pathObj.points.length - 1, a.pointIndex ?? 0));
          const pt = pathObj.points[idx];
          referencedPathPoints.push({
            key: `ref-pt-${a.id}`,
            x: pt.x,
            y: pt.y,
            label: `${pathObj.name} #${idx + 1}`,
          });
        }
      } else if (a.x !== undefined && a.y !== undefined && a.type !== 'destroy_unit') {
        referencedPathPoints.push({
          key: `ref-xy-${a.id}`,
          x: a.x,
          y: a.y,
          label: `Spawn (${a.x}, ${a.y})`,
        });
      }
      if ((a.type === 'destroy_unit' || a.targetRef) && a.x !== undefined && a.y !== undefined) {
        referencedUnitPoints.push({
          key: `ref-unit-${a.id}`,
          x: a.x,
          y: a.y,
          label: a.targetRef || 'Target Unit',
        });
      }
    });
  }

  return (
    <g pointerEvents="none">
      {/* Closed region highlights (active when picking closedPath or when rule references one) */}
      {mapPaths
        .filter(
          (p) =>
            p.closed &&
            p.points.length >= 3 &&
            (pickTarget?.kind === 'closedPath' || referencedRegionIds.has(p.id))
        )
        .map((p) => {
          const ptsAttr = p.points.map((pt) => `${pt.x},${pt.y}`).join(' ');
          const cx = Math.round(p.points.reduce((s, pt) => s + pt.x, 0) / p.points.length);
          const cy = Math.round(p.points.reduce((s, pt) => s + pt.y, 0) / p.points.length);
          const highlighted = referencedRegionIds.has(p.id);
          return (
            <g key={`act-reg-${p.id}`}>
              <polygon
                points={ptsAttr}
                fill={highlighted ? 'rgba(52, 211, 153, 0.24)' : 'rgba(250, 204, 21, 0.14)'}
                stroke={highlighted ? '#34d399' : '#facc15'}
                strokeWidth={highlighted ? 7 : 5}
                strokeDasharray="16 10"
              />
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                fill="#fff5db"
                stroke="#0f0b14"
                strokeWidth={6}
                paintOrder="stroke"
                fontSize={24}
                fontWeight="bold"
              >
                {p.name}
              </text>
            </g>
          );
        })}

      {/* Path point targets when picking a path point */}
      {pickTarget?.kind === 'pathPoint' &&
        mapPaths.map((p) => (
          <g key={`act-pick-path-${p.id}`}>
            {p.points.length >= 2 && (
              <polyline
                points={p.points.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={5}
                strokeDasharray="14 8"
                opacity={0.85}
              />
            )}
            {p.points.map((pt, idx) => (
              <g key={`${p.id}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={24}
                  fill="rgba(56, 189, 248, 0.25)"
                  stroke="#38bdf8"
                  strokeWidth={4}
                />
                <text
                  x={pt.x}
                  y={pt.y + 7}
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke="#0f0b14"
                  strokeWidth={4}
                  paintOrder="stroke"
                  fontSize={20}
                  fontWeight="bold"
                >
                  {idx + 1}
                </text>
              </g>
            ))}
          </g>
        ))}

      {/* Unit / structure reticles when picking a unit */}
      {pickTarget?.kind === 'unit' && (
        <g>
          {(['blue', 'red'] as const).map((team) => {
            const tw = baseMap.buildings.towers[team];
            if (tw.deleted || (snapshot.removedStructureIds ?? []).includes(`tower-${team}`)) {
              return null;
            }
            return (
              <circle
                key={`pick-tw-${team}`}
                cx={tw.x}
                cy={tw.y}
                r={44}
                fill="rgba(248, 113, 113, 0.2)"
                stroke="#f87171"
                strokeWidth={5}
                strokeDasharray="10 6"
              />
            );
          })}
          {baseMap.camps
            .filter((c) => !snapshot.removedCampIds.includes(c.id))
            .map((camp) => (
              <circle
                key={`pick-camp-${camp.id}`}
                cx={camp.x}
                cy={camp.y}
                r={38}
                fill="rgba(250, 204, 21, 0.2)"
                stroke="#facc15"
                strokeWidth={4}
                strokeDasharray="8 6"
              />
            ))}
          {snapshot.placedItems.map((item) => (
            <circle
              key={`pick-placed-${item.id}`}
              cx={item.x}
              cy={item.y}
              r={Math.max(28, item.radius + 8)}
              fill="rgba(56, 189, 248, 0.2)"
              stroke="#38bdf8"
              strokeWidth={4}
              strokeDasharray="8 6"
            />
          ))}
        </g>
      )}

      {/* Referenced spawn points from selected rule */}
      {referencedPathPoints.map((pt) => (
        <g key={pt.key}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={30}
            fill="rgba(250, 204, 21, 0.22)"
            stroke="#fde047"
            strokeWidth={5}
          />
          <line x1={pt.x - 40} y1={pt.y} x2={pt.x + 40} y2={pt.y} stroke="#fde047" strokeWidth={3} />
          <line x1={pt.x} y1={pt.y - 40} x2={pt.x} y2={pt.y + 40} stroke="#fde047" strokeWidth={3} />
          <text
            x={pt.x}
            y={pt.y - 38}
            textAnchor="middle"
            fill="#fde047"
            stroke="#0f0b14"
            strokeWidth={5}
            paintOrder="stroke"
            fontSize={20}
            fontWeight="bold"
          >
            {pt.label}
          </text>
        </g>
      ))}

      {/* Referenced unit targets from selected rule */}
      {referencedUnitPoints.map((pt) => (
        <g key={pt.key}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={36}
            fill="rgba(239, 68, 68, 0.24)"
            stroke="#f87171"
            strokeWidth={5}
          />
          <text
            x={pt.x}
            y={pt.y - 42}
            textAnchor="middle"
            fill="#fca5a5"
            stroke="#0f0b14"
            strokeWidth={5}
            paintOrder="stroke"
            fontSize={20}
            fontWeight="bold"
          >
            {pt.label}
          </text>
        </g>
      ))}
    </g>
  );
};
