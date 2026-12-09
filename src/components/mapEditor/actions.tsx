import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { MapData, MapPath } from '../../game/constants';
import {
  createDefaultAction,
  createDefaultCondition,
  createDefaultTrigger,
  MapActionDef,
  MapActionRule,
  MapActionType,
  MapConditionDef,
  MapConditionType,
  MapTriggerDef,
  MapTriggerType,
  RuleUnitKindFilter,
} from '../../game/mapActions';
import { InGameMapEntry } from '../../game/mapStorage';
import { ActionPickTarget, EditorPanel, EditorSnapshot } from './types';

interface EditorPanelModalProps {
  editorPanel: EditorPanel;
  currentMapId: string;
  inGameMaps: InGameMapEntry[];
  saveMapName: string;
  saveMapError: string;
  onClose: () => void;
  onLoadInGameMap: (entry: InGameMapEntry) => void;
  onDeleteInGameMap: (mapId: string, mapName: string) => void;
  onSaveMapNameChange: (name: string) => void;
  onConfirmSaveInGame: (event?: React.FormEvent) => void;
}

export const EditorPanelModal: React.FC<EditorPanelModalProps> = ({
  editorPanel,
  currentMapId,
  inGameMaps,
  saveMapName,
  saveMapError,
  onClose,
  onLoadInGameMap,
  onDeleteInGameMap,
  onSaveMapNameChange,
  onConfirmSaveInGame,
}) => {
  if (!editorPanel) return null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#08060b]/80 p-3">
      <section
        data-gamepad-scope="modal"
        className="rpg-window w-[620px] max-w-[94vw] max-h-[90dvh] overflow-auto p-4 flex flex-col gap-3"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#4d3c2b] pb-2">
          <h2 className="font-rpg-title text-[12px] text-[#fff5db] m-0">
            {editorPanel === 'openMap' ? 'OPEN IN-GAME MAP' : 'SAVE MAP IN-GAME'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            data-gamepad-back="true"
            aria-label="Close modal"
            className="rpg-btn w-8 h-8 flex items-center justify-center"
          >
            <X size={16} />
          </button>
        </header>

        {editorPanel === 'openMap' && (
          <div className="flex flex-col gap-2">
            <p className="text-[10px] text-[#c7baaa] m-0">
              Choose a built-in or saved in-game map to load into the editor.
            </p>
            <div className="flex flex-col gap-1.5 max-h-[55vh] overflow-y-auto pr-1">
              {inGameMaps.map((entry, index) => (
                <div key={entry.mapData.id} className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLoadInGameMap(entry)}
                    data-gamepad-default={index === 0 ? 'true' : undefined}
                    className={`rpg-btn flex-1 p-2.5 text-left flex items-center justify-between gap-3 ${
                      currentMapId === entry.mapData.id ? 'rpg-btn-active' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] text-[#ffe9b3] truncate">{entry.mapData.name}</div>
                      <div className="text-[9px] text-[#c7baaa] truncate">
                        {entry.mapData.description}
                      </div>
                    </div>
                    <span className="text-[9px] text-[#d4c3a2] whitespace-nowrap">
                      {entry.builtIn ? 'Built-in' : 'Saved'}
                    </span>
                  </button>
                  {!entry.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeleteInGameMap(entry.mapData.id, entry.mapData.name)}
                      title={`Delete ${entry.mapData.name}`}
                      aria-label={`Delete ${entry.mapData.name}`}
                      className="rpg-btn px-2.5 flex items-center justify-center shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {editorPanel === 'saveMap' && (
          <form onSubmit={onConfirmSaveInGame} className="flex flex-col gap-3">
            <label className="text-[10px] text-[#ffe9b3] flex flex-col gap-1.5">
              Map name
              <input
                type="text"
                value={saveMapName}
                onChange={(event) => onSaveMapNameChange(event.target.value)}
                placeholder="Enter map name..."
                data-gamepad-default="true"
                autoFocus
                className="rpg-well px-2.5 py-2 text-[12px] text-[#fff5db]"
              />
            </label>
            <p className="text-[9px] text-[#c7baaa] m-0">
              {inGameMaps.some(
                (entry) =>
                  !entry.builtIn &&
                  entry.mapData.name.trim().toLowerCase() === saveMapName.trim().toLowerCase()
              )
                ? 'A saved custom map with this name already exists and will be updated.'
                : 'Saves this map to your in-game maps list for editing and play.'}
            </p>
            {saveMapError && <div className="text-[10px] text-[#fca5a5]">{saveMapError}</div>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rpg-btn px-3 py-1.5 text-[10px]">
                Cancel
              </button>
              <button
                type="submit"
                className="rpg-btn rpg-btn-gold px-4 py-1.5 text-[10px] inline-flex items-center gap-1"
              >
                <Save size={13} />
                <span>Save map</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

const TRIGGER_LABELS: Array<[MapTriggerType, string]> = [
  ['map_start', 'Map starts'],
  ['hero_respawn_ready', 'Hero respawn ready'],
  ['interval', 'Every N seconds'],
  ['unit_spawned', 'Unit spawned'],
  ['unit_destroyed', 'Unit destroyed'],
  ['tick', 'Continuous tick'],
];

const CONDITION_LABELS: Array<[MapConditionType, string]> = [
  ['always', 'Always'],
  ['team_is', 'Team matches'],
  ['unit_matches', 'Unit matches'],
  ['mine_ready', 'Gold mine ready'],
  ['entity_in_region', 'Unit inside region'],
];

const ACTION_LABELS: Array<[MapActionType, string]> = [
  ['spawn_hero', 'Spawn / respawn hero'],
  ['spawn_minion_wave', 'Spawn minion wave'],
  ['follow_path', 'Follow lane path'],
  ['update_mine_conquest', 'Update mine conquest'],
  ['destroy_unit', 'Destroy unit / object'],
  ['end_match', 'End match (Win / Lose)'],
  ['set_region_tiles', 'Set region tiles'],
  ['show_message', 'Show announcement'],
  ['grant_gold_xp', 'Grant gold & XP'],
];

const UNIT_KIND_OPTIONS: Array<[RuleUnitKindFilter, string]> = [
  ['any', 'Any unit'],
  ['hero', 'Hero'],
  ['minion', 'Minion'],
  ['creep', 'Jungle creep'],
  ['tower', 'Citadel tower'],
];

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

interface ActionRuleEditorBoxProps {
  rule: MapActionRule | null;
  mapPaths: MapPath[];
  availableTileIds: string[];
  pickTarget: ActionPickTarget;
  onStartPick: (target: NonNullable<ActionPickTarget>) => void;
  onCancelPick: () => void;
  onUpdateRule: (ruleId: string, updater: (rule: MapActionRule) => MapActionRule) => void;
}

export const ActionRuleEditorBox: React.FC<ActionRuleEditorBoxProps> = ({
  rule,
  mapPaths,
  availableTileIds,
  pickTarget,
  onStartPick,
  onCancelPick,
  onUpdateRule,
}) => {
  if (!rule) {
    return (
      <section className="flex flex-col gap-1.5">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider">RULE EDIT BOX</span>
        <div className="rpg-well p-3 text-[9px] text-[#c7baaa]">
          Select a rule from Action Layers to configure its triggers, conditions, and actions.
        </div>
      </section>
    );
  }

  const closedPaths = mapPaths.filter((p) => p.closed && p.points.length >= 3);
  const pathNameOf = (pathId?: string) =>
    pathId ? mapPaths.find((p) => p.id === pathId)?.name ?? pathId : 'Auto (match lanes)';
  const regionNameOf = (regionId?: string) =>
    regionId ? mapPaths.find((p) => p.id === regionId)?.name ?? regionId : 'None picked';

  const isPicking = (scope: 'trigger' | 'condition' | 'action', itemId: string) =>
    pickTarget?.ruleId === rule.id && pickTarget.scope === scope && pickTarget.itemId === itemId;

  const renderPickButton = (
    scope: 'trigger' | 'condition' | 'action',
    itemId: string,
    kind: 'pathPoint' | 'unit' | 'closedPath',
    label: string
  ) => {
    const active = isPicking(scope, itemId);
    return (
      <button
        type="button"
        onClick={() =>
          active
            ? onCancelPick()
            : onStartPick({ ruleId: rule.id, scope, itemId, kind })
        }
        className={`rpg-btn px-2 py-0.5 text-[8px] inline-flex items-center gap-1 ${
          active ? 'rpg-btn-gold' : ''
        }`}
      >
        <Crosshair size={10} />
        <span>{active ? 'Click map (Cancel)' : label}</span>
      </button>
    );
  };

  const updateTrigger = (trigId: string, updater: (t: MapTriggerDef) => MapTriggerDef) => {
    onUpdateRule(rule.id, (r) => ({
      ...r,
      triggers: r.triggers.map((t) => (t.id === trigId ? updater(t) : t)),
    }));
  };

  const updateCondition = (condId: string, updater: (c: MapConditionDef) => MapConditionDef) => {
    onUpdateRule(rule.id, (r) => ({
      ...r,
      conditions: r.conditions.map((c) => (c.id === condId ? updater(c) : c)),
    }));
  };

  const updateAction = (actId: string, updater: (a: MapActionDef) => MapActionDef) => {
    onUpdateRule(rule.id, (r) => ({
      ...r,
      actions: r.actions.map((a) => (a.id === actId ? updater(a) : a)),
    }));
  };

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider truncate">
          EDIT: {rule.name.toUpperCase()}
        </span>
        <span className="text-[8px] text-[#7dd3fc] shrink-0">
          {rule.enabled ? 'ACTIVE' : 'DISABLED'}
        </span>
      </div>

      {/* TRIGGERS */}
      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] text-[#93c5fd] tracking-wide">
            TRIGGERS ({rule.triggers.length})
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateRule(rule.id, (r) => ({
                ...r,
                triggers: [...r.triggers, createDefaultTrigger('map_start')],
              }))
            }
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Plus size={10} />
            <span>Trigger</span>
          </button>
        </div>

        {rule.triggers.map((trig) => (
          <div key={trig.id} className="bg-[#18121f] border border-[#3d2e22] p-1.5 flex flex-col gap-1.5 text-[8px]">
            <div className="flex items-center gap-1">
              <select
                aria-label="Trigger type"
                value={trig.type}
                onChange={(event) => {
                  const nextType = event.target.value as MapTriggerType;
                  const fresh = createDefaultTrigger(nextType);
                  updateTrigger(trig.id, () => ({ ...fresh, id: trig.id }));
                }}
                className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#fff5db]"
              >
                {TRIGGER_LABELS.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={rule.triggers.length <= 1}
                onClick={() =>
                  onUpdateRule(rule.id, (r) => ({
                    ...r,
                    triggers: r.triggers.filter((t) => t.id !== trig.id),
                  }))
                }
                title="Remove trigger"
                className="rpg-btn w-5 h-5 flex items-center justify-center disabled:opacity-35"
              >
                <X size={10} />
              </button>
            </div>

            {trig.type === 'interval' && (
              <div className="grid grid-cols-2 gap-1.5 text-[#d4c3a2]">
                <label className="flex flex-col gap-0.5">
                  First delay (s)
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={trig.initialDelay ?? 2}
                    onChange={(e) =>
                      updateTrigger(trig.id, (t) => ({
                        ...t,
                        initialDelay: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  Repeat every (s)
                  <input
                    type="number"
                    min="0.1"
                    step="0.5"
                    value={trig.seconds ?? 26}
                    onChange={(e) =>
                      updateTrigger(trig.id, (t) => ({
                        ...t,
                        seconds: Math.max(0.1, Number(e.target.value) || 0.1),
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
              </div>
            )}

            {trig.type === 'tick' && (
              <label className="flex items-center justify-between gap-2 text-[#d4c3a2]">
                <span>Interval (0 = every frame)</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={trig.seconds ?? 0}
                  onChange={(e) =>
                    updateTrigger(trig.id, (t) => ({
                      ...t,
                      seconds: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="rpg-well w-16 px-1 py-0.5 text-right text-[#ffe9b3] font-rpg-num"
                />
              </label>
            )}

            {(trig.type === 'unit_spawned' ||
              trig.type === 'unit_destroyed' ||
              trig.type === 'hero_respawn_ready') && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <div className="flex items-center justify-between gap-2">
                  <span>Unit filter</span>
                  <select
                    value={trig.unitKind ?? 'any'}
                    onChange={(e) =>
                      updateTrigger(trig.id, (t) => ({
                        ...t,
                        unitKind: e.target.value as RuleUnitKindFilter,
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                  >
                    {UNIT_KIND_OPTIONS.map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                {trig.type === 'unit_destroyed' && (
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[#c7baaa]">
                      Target: {trig.targetRef ? trig.targetRef : 'Any matching'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {trig.targetRef && (
                        <button
                          type="button"
                          onClick={() =>
                            updateTrigger(trig.id, (t) => ({ ...t, targetRef: '' }))
                          }
                          className="rpg-btn px-1 py-0.5 text-[8px]"
                        >
                          Clear
                        </button>
                      )}
                      {renderPickButton('trigger', trig.id, 'unit', 'Pick Unit')}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* CONDITIONS */}
      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] text-[#fde047] tracking-wide">
            CONDITIONS ({rule.conditions.length})
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateRule(rule.id, (r) => ({
                ...r,
                conditions: [...r.conditions, createDefaultCondition('always')],
              }))
            }
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Plus size={10} />
            <span>Condition</span>
          </button>
        </div>

        {rule.conditions.map((cond) => (
          <div key={cond.id} className="bg-[#18121f] border border-[#3d2e22] p-1.5 flex flex-col gap-1.5 text-[8px]">
            <div className="flex items-center gap-1">
              <select
                aria-label="Condition type"
                value={cond.type}
                onChange={(event) => {
                  const nextType = event.target.value as MapConditionType;
                  const fresh = createDefaultCondition(nextType);
                  updateCondition(cond.id, () => ({ ...fresh, id: cond.id }));
                }}
                className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#fff5db]"
              >
                {CONDITION_LABELS.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  onUpdateRule(rule.id, (r) => ({
                    ...r,
                    conditions: r.conditions.filter((c) => c.id !== cond.id),
                  }))
                }
                title="Remove condition"
                className="rpg-btn w-5 h-5 flex items-center justify-center"
              >
                <X size={10} />
              </button>
            </div>

            {cond.type === 'team_is' && (
              <label className="flex items-center justify-between gap-2 text-[#d4c3a2]">
                <span>Team</span>
                <select
                  value={cond.team ?? 'blue'}
                  onChange={(e) =>
                    updateCondition(cond.id, (c) => ({
                      ...c,
                      team: e.target.value as MapConditionDef['team'],
                    }))
                  }
                  className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                >
                  <option value="blue">Blue</option>
                  <option value="red">Red</option>
                  <option value="neutral">Neutral</option>
                  <option value="matching">Any matching</option>
                </select>
              </label>
            )}

            {cond.type === 'unit_matches' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <label className="flex items-center justify-between gap-2">
                  <span>Unit kind</span>
                  <select
                    value={cond.unitKind ?? 'any'}
                    onChange={(e) =>
                      updateCondition(cond.id, (c) => ({
                        ...c,
                        unitKind: e.target.value as RuleUnitKindFilter,
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  >
                    {UNIT_KIND_OPTIONS.map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[#c7baaa]">
                    Target: {cond.targetRef ? cond.targetRef : 'Any'}
                  </span>
                  {renderPickButton('condition', cond.id, 'unit', 'Pick Unit')}
                </div>
              </div>
            )}

            {cond.type === 'entity_in_region' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <label className="flex items-center justify-between gap-2">
                  <span>Team</span>
                  <select
                    value={cond.team ?? 'blue'}
                    onChange={(e) =>
                      updateCondition(cond.id, (c) => ({
                        ...c,
                        team: e.target.value as MapConditionDef['team'],
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  >
                    <option value="blue">Blue</option>
                    <option value="red">Red</option>
                    <option value="matching">Any team</option>
                  </select>
                </label>
                <div className="flex items-center justify-between gap-1">
                  <select
                    aria-label="Condition closed region"
                    value={cond.regionPathId ?? ''}
                    onChange={(e) =>
                      updateCondition(cond.id, (c) => ({ ...c, regionPathId: e.target.value }))
                    }
                    className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                  >
                    <option value="">Select closed region...</option>
                    {closedPaths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {renderPickButton('condition', cond.id, 'closedPath', 'Pick Region')}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* ACTIONS */}
      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] text-[#86efac] tracking-wide">
            ACTIONS ({rule.actions.length})
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateRule(rule.id, (r) => ({
                ...r,
                actions: [...r.actions, createDefaultAction('show_message')],
              }))
            }
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Plus size={10} />
            <span>Action</span>
          </button>
        </div>

        {rule.actions.map((act) => (
          <div key={act.id} className="bg-[#18121f] border border-[#3d2e22] p-1.5 flex flex-col gap-1.5 text-[8px]">
            <div className="flex items-center gap-1">
              <select
                aria-label="Action type"
                value={act.type}
                onChange={(event) => {
                  const nextType = event.target.value as MapActionType;
                  const fresh = createDefaultAction(nextType);
                  updateAction(act.id, () => ({ ...fresh, id: act.id }));
                }}
                className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#fff5db]"
              >
                {ACTION_LABELS.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={rule.actions.length <= 1}
                onClick={() =>
                  onUpdateRule(rule.id, (r) => ({
                    ...r,
                    actions: r.actions.filter((a) => a.id !== act.id),
                  }))
                }
                title="Remove action"
                className="rpg-btn w-5 h-5 flex items-center justify-center disabled:opacity-35"
              >
                <X size={10} />
              </button>
            </div>

            {act.type === 'spawn_hero' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-0.5">
                    Team
                    <select
                      value={act.team ?? 'matching'}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          team: e.target.value as MapActionDef['team'],
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="matching">Matching / Both</option>
                      <option value="both">Both</option>
                      <option value="blue">Blue only</option>
                      <option value="red">Red only</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Spawn mode
                    <select
                      value={act.spawnMode ?? 'fountain'}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          spawnMode: e.target.value as MapActionDef['spawnMode'],
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="fountain">Base fountain</option>
                      <option value="path_point">Path point</option>
                      <option value="coords">Coordinates</option>
                    </select>
                  </label>
                </div>
                {(act.spawnMode === 'path_point' || act.spawnMode === 'coords') && (
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <span className="truncate text-[#c7baaa]">
                      {act.pathId
                        ? `${pathNameOf(act.pathId)} #${(act.pointIndex ?? 0) + 1}`
                        : act.x !== undefined && act.y !== undefined
                          ? `(${act.x}, ${act.y})`
                          : 'No point picked'}
                    </span>
                    {renderPickButton('action', act.id, 'pathPoint', 'Pick Point')}
                  </div>
                )}
              </div>
            )}

            {act.type === 'spawn_minion_wave' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <div className="grid grid-cols-3 gap-1">
                  <label className="flex flex-col gap-0.5">
                    Team
                    <select
                      value={act.team ?? 'both'}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          team: e.target.value as MapActionDef['team'],
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="both">Both</option>
                      <option value="blue">Blue</option>
                      <option value="red">Red</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Melee
                    <input
                      type="number"
                      min="0"
                      max="20"
                      value={act.meleeCount ?? 3}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          meleeCount: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Ranged
                    <input
                      type="number"
                      min="0"
                      max="20"
                      value={act.rangedCount ?? 2}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          rangedCount: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <select
                    aria-label="Wave lane path"
                    value={act.pathId ?? ''}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        pathId: e.target.value,
                        pointIndex: undefined,
                      }))
                    }
                    className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                  >
                    <option value="">All lane paths (auto)</option>
                    {mapPaths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {renderPickButton('action', act.id, 'pathPoint', 'Pick Point')}
                </div>
                {(act.pointIndex !== undefined || (act.x !== undefined && act.y !== undefined)) && (
                  <div className="flex items-center justify-between text-[#7dd3fc]">
                    <span>
                      Spawn point:{' '}
                      {act.pointIndex !== undefined
                        ? `${pathNameOf(act.pathId)} #${act.pointIndex + 1}`
                        : `(${act.x}, ${act.y})`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          pointIndex: undefined,
                          x: undefined,
                          y: undefined,
                        }))
                      }
                      className="rpg-btn px-1 py-0.5 text-[7px]"
                    >
                      Auto
                    </button>
                  </div>
                )}
              </div>
            )}

            {act.type === 'follow_path' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <label className="flex items-center justify-between gap-2">
                  <span>Target</span>
                  <select
                    value={act.target ?? 'triggering_unit'}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        target: e.target.value as MapActionDef['target'],
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  >
                    <option value="triggering_unit">Triggering unit</option>
                    <option value="all_minions">All active minions</option>
                  </select>
                </label>
                <div className="flex items-center justify-between gap-1">
                  <select
                    aria-label="Follow path"
                    value={act.pathId ?? ''}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, pathId: e.target.value }))
                    }
                    className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                  >
                    <option value="">Wave / nearest lane path</option>
                    {mapPaths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {renderPickButton('action', act.id, 'pathPoint', 'Pick Path')}
                </div>
              </div>
            )}

            {act.type === 'update_mine_conquest' && (
              <div className="grid grid-cols-2 gap-1 text-[#d4c3a2]">
                <label className="flex flex-col gap-0.5">
                  Radius (px)
                  <input
                    type="number"
                    min="40"
                    value={act.captureRadius ?? 155}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        captureRadius: Math.max(40, Number(e.target.value) || 40),
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  Capture (s)
                  <input
                    type="number"
                    min="0.3"
                    step="0.2"
                    value={act.captureTime ?? 3.2}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        captureTime: Math.max(0.3, Number(e.target.value) || 0.3),
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  Cooldown (s)
                  <input
                    type="number"
                    min="1"
                    value={act.cooldown ?? 35}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        cooldown: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  Gold / XP
                  <div className="grid grid-cols-2 gap-1">
                    <input
                      type="number"
                      aria-label="Mine bonus gold"
                      value={act.bonusGold ?? 150}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          bonusGold: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                    />
                    <input
                      type="number"
                      aria-label="Mine bonus XP"
                      value={act.bonusXp ?? 80}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          bonusXp: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                    />
                  </div>
                </label>
              </div>
            )}

            {act.type === 'destroy_unit' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <label className="flex items-center justify-between gap-2">
                  <span>Fallback kind</span>
                  <select
                    value={act.unitKind ?? 'any'}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        unitKind: e.target.value as RuleUnitKindFilter,
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  >
                    {UNIT_KIND_OPTIONS.map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[#c7baaa]">
                    {act.targetRef
                      ? `Target: ${act.targetRef}`
                      : act.x !== undefined && act.y !== undefined
                        ? `At (${act.x}, ${act.y})`
                        : 'Triggering unit / none picked'}
                  </span>
                  {renderPickButton('action', act.id, 'unit', 'Pick Unit')}
                </div>
              </div>
            )}

            {act.type === 'end_match' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <label className="flex items-center justify-between gap-2">
                  <span>Winner</span>
                  <select
                    value={act.winner ?? 'enemy_of_triggering'}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        winner: e.target.value as MapActionDef['winner'],
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  >
                    <option value="enemy_of_triggering">Opposing team of unit</option>
                    <option value="blue">Blue wins</option>
                    <option value="red">Red wins</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="text"
                    placeholder="Victory title"
                    value={act.victoryTitle ?? 'VICTORY'}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, victoryTitle: e.target.value }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  />
                  <input
                    type="text"
                    placeholder="Defeat title"
                    value={act.defeatTitle ?? 'DEFEAT'}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, defeatTitle: e.target.value }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  />
                </div>
              </div>
            )}

            {act.type === 'set_region_tiles' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <div className="flex items-center justify-between gap-1">
                  <select
                    aria-label="Target closed region"
                    value={act.regionPathId ?? ''}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, regionPathId: e.target.value }))
                    }
                    className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                  >
                    <option value="">{regionNameOf(act.regionPathId)}</option>
                    {closedPaths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {renderPickButton('action', act.id, 'closedPath', 'Pick Region')}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <label className="flex flex-col gap-0.5">
                    Tile sprite
                    <select
                      value={act.tileId ?? 'stone0'}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({ ...a, tileId: e.target.value }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      {availableTileIds.map((tileId) => (
                        <option key={tileId} value={tileId}>
                          {tileId}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Pathfinding
                    <select
                      value={act.walkability ?? 'walkable'}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          walkability: e.target.value as MapActionDef['walkability'],
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="unchanged">Unchanged</option>
                      <option value="walkable">Walkable</option>
                      <option value="blocked">Blocked (Wall)</option>
                    </select>
                  </label>
                </div>
                {closedPaths.length === 0 && (
                  <div className="text-[7px] text-[#fca5a5]">
                    Tip: Create a closed path in Path mode to define a selectable region.
                  </div>
                )}
              </div>
            )}

            {act.type === 'show_message' && (
              <input
                type="text"
                value={act.message ?? ''}
                placeholder="Announcement text..."
                onChange={(e) =>
                  updateAction(act.id, (a) => ({ ...a, message: e.target.value }))
                }
                className="rpg-well px-1.5 py-0.5 text-[8px] text-[#ffe9b3]"
              />
            )}

            {act.type === 'grant_gold_xp' && (
              <div className="grid grid-cols-3 gap-1 text-[#d4c3a2]">
                <label className="flex flex-col gap-0.5">
                  Team
                  <select
                    value={act.team ?? 'blue'}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        team: e.target.value as MapActionDef['team'],
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  >
                    <option value="blue">Blue</option>
                    <option value="red">Red</option>
                    <option value="all">Both</option>
                    <option value="matching">Trigger team</option>
                  </select>
                </label>
                <label className="flex flex-col gap-0.5">
                  Gold
                  <input
                    type="number"
                    value={act.gold ?? 100}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, gold: Number(e.target.value) || 0 }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  XP
                  <input
                    type="number"
                    value={act.xp ?? 50}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, xp: Number(e.target.value) || 0 }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

interface ActionsSvgLayerProps {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  mapPaths: MapPath[];
  selectedRule: MapActionRule | null;
  pickTarget: ActionPickTarget;
}

export const ActionsSvgLayer: React.FC<ActionsSvgLayerProps> = ({
  baseMap,
  snapshot,
  mapPaths,
  selectedRule,
  pickTarget,
}) => {
  const referencedPathPoints: Array<{ key: string; x: number; y: number; label: string }> = [];
  const referencedUnitPoints: Array<{ key: string; x: number; y: number; label: string }> = [];
  const referencedRegionIds = new Set<string>();

  if (selectedRule) {
    selectedRule.conditions.forEach((c) => {
      if (c.regionPathId) referencedRegionIds.add(c.regionPathId);
    });
    selectedRule.actions.forEach((a) => {
      if (a.regionPathId) referencedRegionIds.add(a.regionPathId);
      if (a.pathId) {
        const pathObj = mapPaths.find((p) => p.id === a.pathId);
        if (pathObj && pathObj.points.length > 0) {
          const idx = Math.max(0, Math.min(pathObj.points.length - 1, a.pointIndex ?? 0));
          const pt = pathObj.points[idx];
          referencedPathPoints.push({
            key: `ref-pt-${a.id}`,
            x: pt.x,
            y: pt.y,
            label: `${pathObj.name} #${idx + 1}`,
          });
        }
      } else if (a.x !== undefined && a.y !== undefined && a.type !== 'destroy_unit') {
        referencedPathPoints.push({
          key: `ref-xy-${a.id}`,
          x: a.x,
          y: a.y,
          label: `Spawn (${a.x}, ${a.y})`,
        });
      }
      if ((a.type === 'destroy_unit' || a.targetRef) && a.x !== undefined && a.y !== undefined) {
        referencedUnitPoints.push({
          key: `ref-unit-${a.id}`,
          x: a.x,
          y: a.y,
          label: a.targetRef || 'Target Unit',
        });
      }
    });
  }

  return (
    <g pointerEvents="none">
      {/* Closed region highlights (active when picking closedPath or when rule references one) */}
      {mapPaths
        .filter(
          (p) =>
            p.closed &&
            p.points.length >= 3 &&
            (pickTarget?.kind === 'closedPath' || referencedRegionIds.has(p.id))
        )
        .map((p) => {
          const ptsAttr = p.points.map((pt) => `${pt.x},${pt.y}`).join(' ');
          const cx = Math.round(p.points.reduce((s, pt) => s + pt.x, 0) / p.points.length);
          const cy = Math.round(p.points.reduce((s, pt) => s + pt.y, 0) / p.points.length);
          const highlighted = referencedRegionIds.has(p.id);
          return (
            <g key={`act-reg-${p.id}`}>
              <polygon
                points={ptsAttr}
                fill={highlighted ? 'rgba(52, 211, 153, 0.24)' : 'rgba(250, 204, 21, 0.14)'}
                stroke={highlighted ? '#34d399' : '#facc15'}
                strokeWidth={highlighted ? 7 : 5}
                strokeDasharray="16 10"
              />
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                fill="#fff5db"
                stroke="#0f0b14"
                strokeWidth={6}
                paintOrder="stroke"
                fontSize={24}
                fontWeight="bold"
              >
                {p.name}
              </text>
            </g>
          );
        })}

      {/* Path point targets when picking a path point */}
      {pickTarget?.kind === 'pathPoint' &&
        mapPaths.map((p) => (
          <g key={`act-pick-path-${p.id}`}>
            {p.points.length >= 2 && (
              <polyline
                points={p.points.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={5}
                strokeDasharray="14 8"
                opacity={0.85}
              />
            )}
            {p.points.map((pt, idx) => (
              <g key={`${p.id}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={24}
                  fill="rgba(56, 189, 248, 0.25)"
                  stroke="#38bdf8"
                  strokeWidth={4}
                />
                <text
                  x={pt.x}
                  y={pt.y + 7}
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke="#0f0b14"
                  strokeWidth={4}
                  paintOrder="stroke"
                  fontSize={20}
                  fontWeight="bold"
                >
                  {idx + 1}
                </text>
              </g>
            ))}
          </g>
        ))}

      {/* Unit / structure reticles when picking a unit */}
      {pickTarget?.kind === 'unit' && (
        <g>
          {(['blue', 'red'] as const).map((team) => {
            const tw = baseMap.buildings.towers[team];
            return (
              <circle
                key={`pick-tw-${team}`}
                cx={tw.x}
                cy={tw.y}
                r={44}
                fill="rgba(248, 113, 113, 0.2)"
                stroke="#f87171"
                strokeWidth={5}
                strokeDasharray="10 6"
              />
            );
          })}
          {baseMap.camps
            .filter((c) => !snapshot.removedCampIds.includes(c.id))
            .map((camp) => (
              <circle
                key={`pick-camp-${camp.id}`}
                cx={camp.x}
                cy={camp.y}
                r={38}
                fill="rgba(250, 204, 21, 0.2)"
                stroke="#facc15"
                strokeWidth={4}
                strokeDasharray="8 6"
              />
            ))}
          {snapshot.placedItems.map((item) => (
            <circle
              key={`pick-placed-${item.id}`}
              cx={item.x}
              cy={item.y}
              r={Math.max(28, item.radius + 8)}
              fill="rgba(56, 189, 248, 0.2)"
              stroke="#38bdf8"
              strokeWidth={4}
              strokeDasharray="8 6"
            />
          ))}
        </g>
      )}

      {/* Referenced spawn points from selected rule */}
      {referencedPathPoints.map((pt) => (
        <g key={pt.key}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={30}
            fill="rgba(250, 204, 21, 0.22)"
            stroke="#fde047"
            strokeWidth={5}
          />
          <line x1={pt.x - 40} y1={pt.y} x2={pt.x + 40} y2={pt.y} stroke="#fde047" strokeWidth={3} />
          <line x1={pt.x} y1={pt.y - 40} x2={pt.x} y2={pt.y + 40} stroke="#fde047" strokeWidth={3} />
          <text
            x={pt.x}
            y={pt.y - 38}
            textAnchor="middle"
            fill="#fde047"
            stroke="#0f0b14"
            strokeWidth={5}
            paintOrder="stroke"
            fontSize={20}
            fontWeight="bold"
          >
            {pt.label}
          </text>
        </g>
      ))}

      {/* Referenced unit targets from selected rule */}
      {referencedUnitPoints.map((pt) => (
        <g key={pt.key}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={36}
            fill="rgba(239, 68, 68, 0.24)"
            stroke="#f87171"
            strokeWidth={5}
          />
          <text
            x={pt.x}
            y={pt.y - 42}
            textAnchor="middle"
            fill="#fca5a5"
            stroke="#0f0b14"
            strokeWidth={5}
            paintOrder="stroke"
            fontSize={20}
            fontWeight="bold"
          >
            {pt.label}
          </text>
        </g>
      ))}
    </g>
  );
};
