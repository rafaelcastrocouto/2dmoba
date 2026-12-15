import React from 'react';
import {
  BUILT_IN_MAPS,
  CELL_SIZE,
  getMapObstacles,
  getMapPaths,
  MapData,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../game/constants';
import { getSpriteDataUrl } from '../game/sprites';

const BUILT_IN_MAP_IDS = new Set(BUILT_IN_MAPS.map((m) => m.id));

export function isBuiltInMapId(mapId: string): boolean {
  return BUILT_IN_MAP_IDS.has(mapId);
}

interface MapPreviewSvgProps {
  mapData: MapData;
  className?: string;
}

export const MapPreviewSvg: React.FC<MapPreviewSvgProps> = ({ mapData, className = '' }) => {
  const thumbKey = mapData.thumbSprite?.trim();
  const thumbUrl = thumbKey
    ? (mapData.customSprites?.[thumbKey] ?? getSpriteDataUrl(thumbKey))
    : '';

  if (thumbUrl) {
    return (
      <div
        role="img"
        aria-label={`${mapData.name} map preview`}
        className={`${className} overflow-hidden flex items-center justify-center`}
      >
        <img
          src={thumbUrl}
          alt={`${mapData.name} map preview`}
          className="pixel-img block w-full h-full object-cover"
        />
      </div>
    );
  }

  const cellSize = mapData.world?.cellSize || CELL_SIZE;
  const tilesX = mapData.world?.tilesX || mapData.terrain[0]?.length || WORLD_TILES_X;
  const tilesY = mapData.world?.tilesY || mapData.terrain.length || WORLD_TILES_Y;
  const worldWidth = tilesX * cellSize;
  const worldHeight = tilesY * cellSize;

  const mapPaths = getMapPaths(mapData);
  const showPaths =
    (mapData.editorLayers?.path.sprites.length ?? 1) > 0 || (mapData.paths?.length ?? 0) > 0;
  const mapProps = getMapObstacles(mapData);
  const proceduralObjects = mapData.proceduralObjects ?? [];

  const proceduralCamps = proceduralObjects.flatMap((obj) => {
    const match = /^creep_(wolf|snake|lion)$/.exec(obj.itemId);
    if (!match) return [];
    return [{ id: obj.id, kind: match[1], x: obj.x, y: obj.y }];
  });

  const proceduralUnits = proceduralObjects.flatMap((obj) => {
    if (/^hero_(heracles|artemis|hades|dionysus)_(blue|red)_1$/.test(obj.itemId)) {
      const team = obj.itemId.includes('_red_') ? 'red' : 'blue';
      return [{ id: obj.id, x: obj.x, y: obj.y, team, r: 30 }];
    }
    if (/^minion_(melee|ranged)_(blue|red)$/.test(obj.itemId)) {
      const team = obj.itemId.endsWith('_red') ? 'red' : 'blue';
      return [{ id: obj.id, x: obj.x, y: obj.y, team, r: 16 }];
    }
    return [];
  });

  return (
    <svg
      viewBox={`0 0 ${worldWidth} ${worldHeight}`}
      role="img"
      aria-label={`${mapData.name} map preview`}
      className={`map-preview-svg ${className}`.trim()}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect width={worldWidth} height={worldHeight} fill="#4f7328" />
      {mapData.terrain.map((row, r) =>
        Array.from(row).map((ch, c) =>
          ch === 'l' ? (
            <rect
              key={`t-${r}-${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize}
              height={cellSize}
              fill="#78694c"
            />
          ) : null
        )
      )}

      {showPaths &&
        mapPaths.map((path, idx) => {
          if (path.points.length < 2) return null;
          const d =
            path.points
              .map((pt, pIdx) => `${pIdx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
              .join(' ') + (path.closed ? ' Z' : '');
          const strokeW = Math.max(24, (mapData.lane?.halfWidth ?? 70) * 2);
          return (
            <g key={`path-${path.id}-${idx}`}>
              <path d={d} fill="none" stroke="#78694c" strokeWidth={strokeW} strokeLinejoin="round" />
              <path
                d={d}
                fill="none"
                stroke="#b09a6b"
                strokeWidth={8}
                strokeDasharray="28 18"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

      {mapProps.map((prop, idx) => (
        <circle
          key={`p-${idx}`}
          cx={prop.x}
          cy={prop.y}
          r={Math.max(18, prop.radius)}
          fill={
            prop.kind === 'roBoulder' || prop.kind === 'roRuin' || prop.kind === 'roBrokenPillar'
              ? '#64748b'
              : '#2d4c1e'
          }
        />
      ))}

      {mapData.buildings.landmarks.map((landmark, idx) => (
        <rect
          key={`lm-${idx}-${landmark.x}-${landmark.y}`}
          x={landmark.x - 28}
          y={landmark.y - 28}
          width={56}
          height={56}
          fill={landmark.kind === 'goldMine' ? '#fbbf24' : '#b8945e'}
          stroke="#1a1218"
          strokeWidth={6}
        />
      ))}

      {[...mapData.camps, ...proceduralCamps].map((camp) => (
        <circle
          key={camp.id}
          cx={camp.x}
          cy={camp.y}
          r={camp.kind === 'lion' ? 32 : 22}
          fill={camp.kind === 'lion' ? '#d97706' : '#a3b478'}
          stroke="#f1d59a"
          strokeWidth={5}
        />
      ))}

      {Object.entries(mapData.buildings.towers)
        .filter(([, tower]) => !tower.deleted)
        .map(([team, tower], idx) => (
          <rect
            key={`tw-${team}-${idx}-${tower.x}-${tower.y}`}
            x={tower.x - 34}
            y={tower.y - 34}
            width={68}
            height={68}
            fill={team === 'blue' ? '#4b88c9' : '#c94b4b'}
            stroke="#f7d889"
            strokeWidth={6}
          />
        ))}

      {Object.entries(mapData.buildings.fountains)
        .filter(([, fountain]) => !fountain.deleted)
        .map(([team, fountain], idx) => (
          <circle
            key={`fn-${team}-${idx}-${fountain.x}-${fountain.y}`}
            cx={fountain.x}
            cy={fountain.y}
            r={fountain.radius}
            fill={team === 'blue' ? '#3b82f6' : '#ef4444'}
            stroke="#fef08a"
            strokeWidth={8}
          />
        ))}

      {proceduralUnits.map((unit) => (
        <circle
          key={unit.id}
          cx={unit.x}
          cy={unit.y}
          r={unit.r}
          fill={unit.team === 'blue' ? '#93c5fd' : '#fca5a5'}
          stroke="#1a1218"
          strokeWidth={5}
        />
      ))}
    </svg>
  );
};
