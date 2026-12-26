import React from 'react';

interface PathLayerOptionsProps {
  snapPathsToGrid: boolean;
  showLanePath: boolean;
  hidePathLines: boolean;
  showPathRegions: boolean;
  showFlowArrows: boolean;
  onSnapPathsToGridChange: (val: boolean) => void;
  onShowLanePathChange: (val: boolean) => void;
  onHidePathLinesChange: (val: boolean) => void;
  onShowPathRegionsChange: (val: boolean) => void;
  onShowFlowArrowsChange: (val: boolean) => void;
}

export const PathLayerOptions: React.FC<PathLayerOptionsProps> = ({
  snapPathsToGrid,
  showLanePath,
  hidePathLines,
  showPathRegions,
  showFlowArrows,
  onSnapPathsToGridChange,
  onShowLanePathChange,
  onHidePathLinesChange,
  onShowPathRegionsChange,
  onShowFlowArrowsChange,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3] cursor-pointer">
      <input
        type="checkbox"
        checked={snapPathsToGrid}
        onChange={(event) => onSnapPathsToGridChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Snap points to grid
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={showLanePath}
        onChange={(event) => onShowLanePathChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Show path guide
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={hidePathLines}
        onChange={(event) => onHidePathLinesChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Hide dashed lines
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={showPathRegions}
        onChange={(event) => onShowPathRegionsChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Show regions
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={showFlowArrows}
        onChange={(event) => onShowFlowArrowsChange(event.target.checked)}
        className="rpg-checkbox"
      />
      Show flow arrows
    </label>
  </div>
);
