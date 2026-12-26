import React from 'react';
import type { SpriteSheetEntry } from '../../../app/atlas';
import { MapPath } from '../../../app/constants';
import type { ParticleEmitterConfig } from '../../../app/particles';
import { ParticleEmitterInspector } from '../shared/ParticleEmitterInspector';
import { SelectedMapEntity } from '../types';

interface PathPropertiesSectionProps {
  selectedEntitySource: SelectedMapEntity['source'];
  selectedEntityId?: string;
  selectedPathObj: MapPath;
  sprites?: SpriteSheetEntry[];
  tileSpriteUrls?: Record<string, string>;
  editGame?: boolean;
  onTogglePathClosed: (pathId: string, closed: boolean) => void;
  onSelectPathLine: (path: MapPath) => void;
  onSelectPathPoint: (path: MapPath, ptIndex: number) => void;
  onUpdatePathParticleEmitter?: (
    pathId: string,
    config: ParticleEmitterConfig | undefined,
    pointIndex?: number
  ) => void;
}

export const PathPropertiesSection: React.FC<PathPropertiesSectionProps> = ({
  selectedEntitySource,
  selectedEntityId,
  selectedPathObj,
  sprites,
  tileSpriteUrls,
  editGame = false,
  onTogglePathClosed,
  onSelectPathLine,
  onSelectPathPoint,
  onUpdatePathParticleEmitter,
}) => {
  const selectedPointIndex = (() => {
    if (selectedEntitySource !== 'pathPoint' || !selectedEntityId) return undefined;
    const sep = selectedEntityId.lastIndexOf(':');
    if (sep <= 0) return undefined;
    const idx = Number(selectedEntityId.slice(sep + 1));
    return Number.isInteger(idx) && idx >= 0 ? idx : undefined;
  })();

  const activePointEmitter =
    selectedPointIndex !== undefined
      ? selectedPathObj.pointEmitters?.[String(selectedPointIndex)]
      : undefined;

  return (
    <div className="flex flex-col gap-1.5 border-t border-[#3b2d22] pt-1.5 text-[9px] text-[#d4c3a2]">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-[#ffe9b3] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(selectedPathObj.closed)}
            onChange={(event) => onTogglePathClosed(selectedPathObj.id, event.target.checked)}
            className="rpg-checkbox"
          />
          Closed path
        </label>
        {selectedEntitySource === 'pathPoint' && (
          <button
            type="button"
            onClick={() => onSelectPathLine(selectedPathObj)}
            className="rpg-btn px-1.5 py-0.5 text-[8px]"
          >
            Path info
          </button>
        )}
      </div>

      {onUpdatePathParticleEmitter && (
        selectedPointIndex !== undefined ? (
          <ParticleEmitterInspector
            title={`POINT ${selectedPointIndex + 1} PARTICLES`}
            value={activePointEmitter}
            allowedModes={['point', 'burst']}
            defaultMode="point"
            sprites={sprites}
            tileSpriteUrls={tileSpriteUrls}
            editGame={editGame}
            clearLabel="Clear"
            onChange={(next) =>
              onUpdatePathParticleEmitter(selectedPathObj.id, next, selectedPointIndex)
            }
          />
        ) : (
          <ParticleEmitterInspector
            title="PATH PARTICLES"
            value={selectedPathObj.particleEmitter}
            allowedModes={['point', 'line', 'area', 'burst']}
            defaultMode={selectedPathObj.closed ? 'area' : 'line'}
            sprites={sprites}
            tileSpriteUrls={tileSpriteUrls}
            editGame={editGame}
            clearLabel="Clear"
            onChange={(next) => onUpdatePathParticleEmitter(selectedPathObj.id, next)}
          />
        )
      )}

      <div className="flex items-center justify-between text-[#ffe9b3]">
        <span>Points ({selectedPathObj.points.length})</span>
        <span className="text-[8px] text-[#c7baaa]">Click to select</span>
      </div>
      <div className="max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
        {selectedPathObj.points.map((pt, ptIndex) => {
          const ptId = `${selectedPathObj.id}:${ptIndex}`;
          const isPtActive = selectedEntitySource === 'pathPoint' && selectedEntityId === ptId;
          const hasPtFx = Boolean(selectedPathObj.pointEmitters?.[String(ptIndex)]?.enabled);
          return (
            <button
              key={ptId}
              type="button"
              onClick={() => onSelectPathPoint(selectedPathObj, ptIndex)}
              aria-pressed={isPtActive}
              className={`rpg-btn px-2 py-1 text-[9px] flex items-center justify-between gap-2 text-left shrink-0 ${
                isPtActive ? 'rpg-btn-active' : ''
              }`}
            >
              <span className="truncate text-[#fff5db] inline-flex items-center gap-1">
                Point {ptIndex + 1}
                {hasPtFx && (
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full bg-[#fde047]"
                    title="Emits particles"
                  />
                )}
              </span>
              <span className="font-rpg-num text-[#ffe9b3] shrink-0">
                {Math.round(pt.x)}, {Math.round(pt.y)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
