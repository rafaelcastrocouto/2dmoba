import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { MapActionRule } from '../../../game/mapActions';

interface ActionLayersBoxProps {
  rules: MapActionRule[];
  selectedRuleId: string | null;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectRule: (ruleId: string) => void;
  onToggleRuleEnabled: (ruleId: string) => void;
  onRenameRule: (ruleId: string, name: string) => void;
  onCreateRule: () => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (ruleId: string, delta: -1 | 1) => void;
}

export const ActionLayersBox: React.FC<ActionLayersBoxProps> = ({
  rules,
  selectedRuleId,
  eyeIconUrl,
  layersIconUrl,
  onSelectRule,
  onToggleRuleEnabled,
  onRenameRule,
  onCreateRule,
  onDeleteRule,
  onMoveRule,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const commitRename = (ruleId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameRule(ruleId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
          <span>ACTION LAYERS</span>
        </div>
        <button
          type="button"
          onClick={onCreateRule}
          title="Add new action rule layer"
          className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
        >
          <Plus size={11} />
          <span>New rule</span>
        </button>
      </div>

      <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-52 overflow-y-auto">
        {rules.length === 0 ? (
          <div className="p-2 text-[9px] text-[#c7baaa] text-center">
            No rules yet. Click New rule to add gameplay triggers.
          </div>
        ) : (
          rules.map((rule, idx) => {
            const isSelected = rule.id === selectedRuleId;
            const ruleLabel = rule.name || `Rule ${idx + 1}`;
            const isEditing = editingId === rule.id;
            return (
              <div key={rule.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleRuleEnabled(rule.id)}
                  title={rule.enabled ? 'Disable rule' : 'Enable rule'}
                  aria-pressed={rule.enabled}
                  className={`rpg-btn w-6 h-6 flex items-center justify-center shrink-0 ${
                    rule.enabled ? 'rpg-btn-active' : 'opacity-45'
                  }`}
                >
                  {eyeIconUrl ? (
                    <img src={eyeIconUrl} alt="" className="pixel-img w-3 h-3" />
                  ) : rule.enabled ? (
                    <Eye size={11} />
                  ) : (
                    <EyeOff size={11} />
                  )}
                </button>
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(rule.id, ruleLabel);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onBlur={() => commitRename(rule.id, ruleLabel)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      aria-label={`Rename ${ruleLabel}`}
                      className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                    />
                    <button
                      type="submit"
                      aria-label="Confirm rule name"
                      className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                    >
                      <Check size={10} />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectRule(rule.id)}
                    onDoubleClick={() => {
                      setEditingId(rule.id);
                      setEditDraft(ruleLabel);
                    }}
                    title="Click to select, double-click to rename"
                    className={`rpg-btn flex-1 px-1.5 py-1 text-left flex items-center justify-between gap-1.5 min-w-0 ${
                      isSelected ? 'rpg-btn-active' : ''
                    }`}
                  >
                    <span className="truncate text-[9px] text-[#fff5db]">{ruleLabel}</span>
                    <span className="font-rpg-num text-[8px] text-[#c7baaa] shrink-0">
                      {rule.triggers.length}T·{rule.conditions.length}C·{rule.actions.length}A
                    </span>
                  </button>
                )}
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(rule.id);
                      setEditDraft(ruleLabel);
                    }}
                    aria-label={`Rename ${ruleLabel}`}
                    title={`Rename ${ruleLabel}`}
                    className="rpg-btn w-5 h-6 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                  >
                    <Pencil size={9} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onMoveRule(rule.id, -1)}
                  disabled={idx === 0}
                  title="Move rule up"
                  className="rpg-btn w-5 h-6 flex items-center justify-center shrink-0 disabled:opacity-35"
                >
                  <ArrowUp size={10} />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveRule(rule.id, 1)}
                  disabled={idx === rules.length - 1}
                  title="Move rule down"
                  className="rpg-btn w-5 h-6 flex items-center justify-center shrink-0 disabled:opacity-35"
                >
                  <ArrowDown size={10} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteRule(rule.id)}
                  title={`Delete ${ruleLabel}`}
                  aria-label={`Delete ${ruleLabel}`}
                  className="rpg-btn w-6 h-6 flex items-center justify-center shrink-0"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
