import React from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { PaletteItem, UnitTab } from '../types';

interface ObjectPaletteControlsProps {
  unitTab: UnitTab;
  onSelectObjectTab: (tab: UnitTab) => void;
  visibleUnitItems: PaletteItem[];
  canRemoveSelectedUnit: boolean;
  hasRemovedBuiltInUnits: boolean;
  onAddPaletteUnit: () => void;
  onRemovePaletteUnit: () => void;
  onRestoreDefaultUnits: () => void;
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
}

export const ObjectPaletteControls: React.FC<ObjectPaletteControlsProps> = ({
  unitTab,
  onSelectObjectTab,
  visibleUnitItems,
  canRemoveSelectedUnit,
  hasRemovedBuiltInUnits,
  onAddPaletteUnit,
  onRemovePaletteUnit,
  onRestoreDefaultUnits,
  renderPaletteButton,
}) => {
  const isUnitTab =
    unitTab === 'heroes' ||
    unitTab === 'minions' ||
    unitTab === 'neutrals' ||
    unitTab === 'buildings';

  return (
    <>
      <div className="grid grid-cols-3 gap-1">
        {(['props', 'debris', 'heroes', 'minions', 'neutrals', 'buildings'] as const).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onSelectObjectTab(tab)}
              aria-pressed={unitTab === tab}
              className={`rpg-btn px-1 py-1 text-[8px] capitalize truncate ${
                unitTab === tab ? 'rpg-btn-active' : ''
              }`}
            >
              {tab}
            </button>
          )
        )}
      </div>

      {isUnitTab && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAddPaletteUnit}
            title={`Add a new unit to ${unitTab}`}
            className="rpg-btn flex-1 px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1"
          >
            <Plus size={11} />
            <span>Add unit</span>
          </button>
          <button
            type="button"
            onClick={onRemovePaletteUnit}
            disabled={!canRemoveSelectedUnit}
            title="Remove selected unit from palette"
            className="rpg-btn flex-1 px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 disabled:opacity-45"
          >
            <Minus size={11} />
            <span>Remove</span>
          </button>
          {hasRemovedBuiltInUnits && (
            <button
              type="button"
              onClick={onRestoreDefaultUnits}
              title="Restore removed built-in units"
              aria-label="Restore default units"
              className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center"
            >
              <RotateCcw size={11} />
            </button>
          )}
        </div>
      )}

      <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
        {visibleUnitItems.length > 0 ? (
          visibleUnitItems.map(renderPaletteButton)
        ) : (
          <div className="col-span-3 py-3 text-center text-[8px] text-[#c7baaa]">
            No items in this category. Click Add unit to create one.
          </div>
        )}
      </div>
    </>
  );
};
