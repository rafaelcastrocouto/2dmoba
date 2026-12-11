import React from 'react';

interface ObjectLayerOptionsProps {
  snapObjectsToGrid: boolean;
  onSnapObjectsToGridChange: (value: boolean) => void;
  showFlowArrows?: boolean;
  onShowFlowArrowsChange?: (value: boolean) => void;
}

export const ObjectLayerOptions: React.FC<ObjectLayerOptionsProps> = ({
  snapObjectsToGrid,
  onSnapObjectsToGridChange,
  showFlowArrows = false,
  onShowFlowArrowsChange,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={snapObjectsToGrid}
        onChange={(event) => onSnapObjectsToGridChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Snap objects to tile grid
    </label>
    {onShowFlowArrowsChange && (
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={showFlowArrows}
          onChange={(event) => onShowFlowArrowsChange(event.target.checked)}
          className="rpg-checkbox"
        />
        Show flow arrows
      </label>
    )}
    <p className="text-[8px] text-[#c7baaa] m-0">
      Drag selected objects or debris with the Select tool to reposition them.
    </p>
  </div>
);
