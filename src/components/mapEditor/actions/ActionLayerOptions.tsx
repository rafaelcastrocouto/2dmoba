import React from 'react';

interface ActionLayerOptionsProps {
  onResetDefaults: () => void;
}

export const ActionLayerOptions: React.FC<ActionLayerOptionsProps> = ({ onResetDefaults }) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5 text-[8px] text-[#d4c3a2]">
    <p className="m-0 text-[#c7baaa] leading-relaxed">
      Gameplay rules run directly from this map&apos;s JSON during matches. Disable or edit any rule
      to customize spawns, waves, objectives, tiles, or win rules.
    </p>
    <button
      type="button"
      onClick={onResetDefaults}
      className="rpg-btn self-start px-2 py-1 text-[8px]"
    >
      Restore default MOBA rules
    </button>
  </div>
);
