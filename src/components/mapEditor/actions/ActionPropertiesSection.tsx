import React from 'react';
import { MapActionRule } from '../../../game/mapActions';
import { ActionPickTarget } from '../types';

interface ActionPropertiesSectionProps {
  selectedRule: MapActionRule | null;
  pickTarget: ActionPickTarget;
  onUpdateRule: (ruleId: string, updater: (rule: MapActionRule) => MapActionRule) => void;
  onDuplicateRule: (ruleId: string) => void;
  onCancelPick: () => void;
}

export const ActionPropertiesSection: React.FC<ActionPropertiesSectionProps> = ({
  selectedRule,
  pickTarget,
  onUpdateRule,
  onDuplicateRule,
  onCancelPick,
}) => {
  if (!selectedRule) {
    return (
      <div className="rpg-well p-2 text-[9px] text-[#c7baaa] flex flex-col gap-1">
        <div className="text-[10px] text-[#fff5db]">No Action Layer Selected</div>
        <div>Select or create an action layer below to edit its triggers, conditions, and actions.</div>
      </div>
    );
  }

  return (
    <div className="rpg-well p-2 flex flex-col gap-1.5 text-[9px]">
      <label className="text-[#d4c3a2] flex flex-col gap-1">
        Rule Layer Name
        <input
          type="text"
          value={selectedRule.name}
          onChange={(event) =>
            onUpdateRule(selectedRule.id, (r) => ({ ...r, name: event.target.value }))
          }
          className="rpg-well px-1.5 py-1 text-[10px] text-[#fff5db]"
        />
      </label>
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <label className="flex items-center gap-1.5 text-[#ffe9b3] cursor-pointer">
          <input
            type="checkbox"
            checked={selectedRule.enabled}
            onChange={(event) =>
              onUpdateRule(selectedRule.id, (r) => ({ ...r, enabled: event.target.checked }))
            }
            className="accent-[#e6b85f]"
          />
          <span>Enabled in gameplay</span>
        </label>
        <button
          type="button"
          onClick={() => onDuplicateRule(selectedRule.id)}
          className="rpg-btn px-2 py-0.5 text-[8px]"
        >
          Duplicate
        </button>
      </div>
      <div className="text-[8px] text-[#c7baaa] border-t border-[#3b2d22] pt-1 flex justify-between">
        <span>Triggers: {selectedRule.triggers.length}</span>
        <span>Conditions: {selectedRule.conditions.length}</span>
        <span>Actions: {selectedRule.actions.length}</span>
      </div>
      {pickTarget && (
        <div className="bg-[#382714] border border-[#f59e0b] px-2 py-1 flex items-center justify-between gap-2">
          <span className="text-[8px] text-[#fde047]">
            Picking{' '}
            {pickTarget.kind === 'pathPoint'
              ? 'path point'
              : pickTarget.kind === 'unit'
                ? 'unit / building'
                : 'closed region'}{' '}
            on map...
          </span>
          <button type="button" onClick={onCancelPick} className="rpg-btn px-1.5 py-0.5 text-[8px]">
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};
