import React from 'react';
import { MapPath } from '../../../game/constants';
import { SelectedMapEntity } from '../types';

interface PathPropertiesSectionProps {
  selectedEntitySource: SelectedMapEntity['source'];
  selectedEntityId?: string;
  selectedPathObj: MapPath;
  onTogglePathClosed: (pathId: string, closed: boolean) => void;
  onSelectPathLine: (path: MapPath) => void;
  onSelectPathPoint: (path: MapPath, ptIndex: number) => void;
}

export const PathPropertiesSection: React.FC<PathPropertiesSectionProps> = ({
  selectedEntitySource,
  selectedEntityId,
  selectedPathObj,
  onTogglePathClosed,
  onSelectPathLine,
  onSelectPathPoint,
}) => (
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
    <div className="flex items-center justify-between text-[#ffe9b3]">
      <span>Points ({selectedPathObj.points.length})</span>
      <span className="text-[8px] text-[#c7baaa]">Click to select</span>
    </div>
    <div className="max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
      {selectedPathObj.points.map((pt, ptIndex) => {
        const ptId = `${selectedPathObj.id}:${ptIndex}`;
        const isPtActive = selectedEntitySource === 'pathPoint' && selectedEntityId === ptId;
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
            <span className="truncate text-[#fff5db]">Point {ptIndex + 1}</span>
            <span className="font-rpg-num text-[#ffe9b3] shrink-0">
              {Math.round(pt.x)}, {Math.round(pt.y)}
            </span>
          </button>
        );
      })}
    </div>
  </div>
);
