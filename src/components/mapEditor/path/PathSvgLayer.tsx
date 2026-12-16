import React from 'react';
import { MapData, MapEditorLayerSettings, MapPath } from '../../../game/constants';
import {
  EditorLayerMode,
  EditorMode,
  EditorToolId,
  SelectedMapEntity,
} from '../types';
import { FlowFieldPreviewData } from './flowFieldPreview';
import { buildPathEntity, buildPathPointEntity } from './geometry';

interface PathSvgLayerProps {
  baseMap: MapData;
  mapPaths: MapPath[];
  showPathRegions: boolean;
  showLanePath: boolean;
  hidePathLines: boolean;
  showFlowArrows: boolean;
  flowFieldPreview: FlowFieldPreviewData | null;
  layerSettings: MapEditorLayerSettings;
  pathPreviewId: string | undefined;
  tileSpriteUrls: Record<string, string>;
  selectedPathId: string | null;
  hoveredPathId?: string | null;
  hoveredPathPointId?: string | null;
  selectedEntity: SelectedMapEntity;
  selectedLayerMode: EditorLayerMode;
  editorMode: EditorMode;
  activeTool: EditorToolId;
  worldUnitsPerScreenPx?: number;
  isBoxSelected: (source: SelectedMapEntity['source'], id: string | undefined) => boolean;
  onSelectMapObject: (e: React.MouseEvent, entity: SelectedMapEntity) => void;
}

export const PathSvgLayer: React.FC<PathSvgLayerProps> = ({
  mapPaths,
  showPathRegions,
  showLanePath,
  hidePathLines,
  showFlowArrows,
  flowFieldPreview,
  layerSettings,
  pathPreviewId,
  tileSpriteUrls,
  selectedPathId,
  hoveredPathId = null,
  hoveredPathPointId = null,
  selectedEntity,
  selectedLayerMode,
  editorMode,
  activeTool,
  worldUnitsPerScreenPx = 1,
  isBoxSelected,
  onSelectMapObject,
}) => {
  const pathLineWidthBoost = editorMode === 'paths' ? worldUnitsPerScreenPx : 0;
  return (
  <g>
    {showFlowArrows && flowFieldPreview && (
      <g pointerEvents="none" opacity={0.82}>
        <path
          d={flowFieldPreview.shaftsD}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <path
          d={flowFieldPreview.headsD}
          fill="none"
          stroke="#e0f2fe"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={flowFieldPreview.field.targetX}
          cy={flowFieldPreview.field.targetY}
          r={34}
          fill="rgba(56, 189, 248, 0.14)"
          stroke="#38bdf8"
          strokeWidth={4}
          strokeDasharray="10 8"
        />
      </g>
    )}
    {showPathRegions &&
      mapPaths
        .filter((path) => path.visible !== false)
        .map((path) => {
          if (!path.closed || path.points.length < 3) return null;
          const regionD = `M ${path.points[0].x} ${path.points[0].y} ${path.points
            .slice(1)
            .map((pt) => `L ${pt.x} ${pt.y}`)
            .join(' ')} Z`;
          const isRegionSelected = selectedPathId === path.id && selectedEntity.source === 'path';
          const isRegionHovered = hoveredPathId === path.id;
          return (
            <path
              key={`region-${path.id}`}
              d={regionD}
              fill={
                isRegionSelected
                  ? 'rgba(56, 189, 248, 0.3)'
                  : isRegionHovered
                    ? 'rgba(253, 224, 71, 0.22)'
                    : 'rgba(56, 189, 248, 0.16)'
              }
              stroke={isRegionSelected ? '#38bdf8' : isRegionHovered ? '#fde047' : 'none'}
              strokeWidth={isRegionSelected || isRegionHovered ? 4 + pathLineWidthBoost : 0}
              pointerEvents="none"
            />
          );
        })}
    {showLanePath && (
      <>
        {mapPaths
          .filter((path) => path.visible !== false)
          .map((path, pathIdx) => {
            const hasLine = path.points.length >= 2;
            const d = hasLine
              ? `M ${path.points[0].x} ${path.points[0].y} ${path.points
                  .slice(1)
                  .map((pt) => `L ${pt.x} ${pt.y}`)
                  .join(' ')}${path.closed && path.points.length >= 3 ? ' Z' : ''}`
              : '';
            const isPathSelected = selectedPathId === path.id && selectedEntity.source === 'path';
            const isPathHovered = hoveredPathId === path.id;
            return (
              <g key={path.id}>
                {hasLine && !hidePathLines && layerSettings.path.sprites.length > 0 && (
                  <path
                    d={d}
                    fill="none"
                    stroke={
                      pathPreviewId && tileSpriteUrls[pathPreviewId]
                        ? 'url(#editor-path-pattern)'
                        : '#fbbf24'
                    }
                    strokeWidth={layerSettings.path.width + pathLineWidthBoost}
                    opacity={0.28}
                    pointerEvents="none"
                  />
                )}
                {hasLine && !hidePathLines && isPathHovered && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#fde047"
                    strokeWidth={16 + pathLineWidthBoost}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.35}
                    pointerEvents="none"
                  />
                )}
                {hasLine && !hidePathLines && (
                  <path
                    d={d}
                    fill="none"
                    stroke={isPathSelected ? '#38bdf8' : isPathHovered ? '#fde047' : '#fbbf24'}
                    strokeWidth={(isPathSelected || isPathHovered ? 8 : 6) + pathLineWidthBoost}
                    strokeDasharray="36 22"
                    opacity={isPathSelected || isPathHovered ? 0.95 : 0.75}
                    pointerEvents="none"
                  />
                )}
                {hasLine && !hidePathLines && (
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={28 + pathLineWidthBoost}
                    className={editorMode === 'paths' && activeTool === 'select' ? 'cursor-move' : undefined}
                    pointerEvents={
                      editorMode === 'paths' && activeTool === 'select' ? 'stroke' : 'none'
                    }
                    onClick={(e) =>
                      onSelectMapObject(e, buildPathEntity(path, layerSettings.path.width))
                    }
                  />
                )}
                {path.points.map((point, ptIdx) => {
                  const pointEntityId = `${path.id}:${ptIdx}`;
                  const selected =
                    (selectedEntity.source === 'pathPoint' && selectedEntity.id === pointEntityId) ||
                    isBoxSelected('pathPoint', pointEntityId);
                  const hovered = hoveredPathPointId === pointEntityId;
                  const ptLabel =
                    pathIdx === 0 && path.points.length === 2
                      ? ptIdx === 0
                        ? 'START'
                        : 'END'
                      : `P${ptIdx + 1}`;
                  return (
                    <g
                      key={pointEntityId}
                      className={
                        editorMode === 'paths' && activeTool === 'select' ? 'cursor-move' : undefined
                      }
                      pointerEvents={
                        editorMode === 'paths' && activeTool === 'select' ? 'all' : 'none'
                      }
                      onClick={(e) => onSelectMapObject(e, buildPathPointEntity(path, ptIdx))}
                    >
                      {selected && (
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r={28}
                          fill="none"
                          stroke="#fde047"
                          strokeWidth={6}
                          pointerEvents="none"
                        />
                      )}
                      {hovered && !selected && (
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r={26}
                          fill="rgba(253, 224, 71, 0.22)"
                          stroke="#fde047"
                          strokeWidth={4}
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={18}
                        fill={selectedLayerMode === 'path' ? '#38bdf8' : '#fbbf24'}
                        stroke={selected || hovered ? '#fde047' : '#fff5db'}
                        strokeWidth={4}
                      />
                      <text
                        x={point.x}
                        y={point.y - 28}
                        textAnchor="middle"
                        fill="#fff5db"
                        fontSize={18}
                        fontWeight="bold"
                        pointerEvents="none"
                      >
                        {ptLabel}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
      </>
    )}
  </g>
  );
};
