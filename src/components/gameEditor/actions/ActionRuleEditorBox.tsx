import React from 'react';
import { Crosshair, Plus, X } from 'lucide-react';
import { MapPath } from '../../../app/constants';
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
} from '../../../app/gameActions';
import type { ParticleTargetKind } from '../../../app/particles';
import { flattenDomElements, type UiScreenNodeDef } from '../../../app/uiFlow';
import { ActionPickTarget } from '../types';
import {
  ACTION_LABELS,
  CONDITION_LABELS,
  TRIGGER_LABELS,
  UNIT_KIND_OPTIONS,
} from './constants';

const PARTICLE_TARGET_KIND_OPTIONS: Array<[ParticleTargetKind, string]> = [
  ['path', 'Path line / region'],
  ['pathPoint', 'Path point'],
  ['object', 'Placed object'],
  ['uiScreen', 'UI screen'],
  ['uiElement', 'UI element'],
];

interface ActionRuleEditorBoxProps {
  rule: MapActionRule | null;
  mapPaths: MapPath[];
  availableTileIds: string[];
  placedObjectIds?: Array<{ id: string; label: string }>;
  uiScreens?: UiScreenNodeDef[];
  pickTarget: ActionPickTarget;
  onStartPick: (target: NonNullable<ActionPickTarget>) => void;
  onCancelPick: () => void;
  onUpdateRule: (ruleId: string, updater: (rule: MapActionRule) => MapActionRule) => void;
}

export const ActionRuleEditorBox: React.FC<ActionRuleEditorBoxProps> = ({
  rule,
  mapPaths,
  availableTileIds,
  placedObjectIds = [],
  uiScreens = [],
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

            {(trig.type === 'unit_enters_region' || trig.type === 'unit_leaves_region') && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-0.5">
                    Team
                    <select
                      value={trig.team ?? 'all'}
                      onChange={(e) =>
                        updateTrigger(trig.id, (t) => ({
                          ...t,
                          team: e.target.value as MapTriggerDef['team'],
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                    >
                      <option value="all">Any team</option>
                      <option value="blue">Blue</option>
                      <option value="red">Red</option>
                      <option value="neutral">Neutral</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Unit filter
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
                  </label>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <select
                    aria-label="Trigger closed region"
                    value={trig.regionPathId ?? ''}
                    onChange={(e) =>
                      updateTrigger(trig.id, (t) => ({ ...t, regionPathId: e.target.value }))
                    }
                    className="rpg-well flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                  >
                    <option value="">Any closed region...</option>
                    {closedPaths.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {renderPickButton('trigger', trig.id, 'closedPath', 'Pick Region')}
                </div>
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
                {closedPaths.length === 0 && (
                  <div className="text-[7px] text-[#fca5a5]">
                    Tip: Create a closed path in Path mode to define a selectable region.
                  </div>
                )}
              </div>
            )}

            {trig.type === 'game_time_reached' && (
              <label className="flex items-center justify-between gap-2 text-[#d4c3a2]">
                <span>At game time (s)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={trig.seconds ?? 60}
                  onChange={(e) =>
                    updateTrigger(trig.id, (t) => ({
                      ...t,
                      seconds: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="rpg-well w-20 px-1 py-0.5 text-right text-[#ffe9b3] font-rpg-num"
                />
              </label>
            )}

            {trig.type === 'timer_ends' && (
              <div className="flex flex-col gap-1 text-[#d4c3a2]">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-0.5">
                    Timer ID
                    <input
                      type="text"
                      value={trig.timerId ?? ''}
                      placeholder="timer_1"
                      onChange={(e) =>
                        updateTrigger(trig.id, (t) => ({ ...t, timerId: e.target.value }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Duration (s)
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={trig.seconds ?? 15}
                      onChange={(e) =>
                        updateTrigger(trig.id, (t) => ({
                          ...t,
                          seconds: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                    />
                  </label>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[8px] text-[#c7baaa] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trig.autoStart !== false}
                    onChange={(e) =>
                      updateTrigger(trig.id, (t) => ({ ...t, autoStart: e.target.checked }))
                    }
                  />
                  <span>Auto-start on map start (uncheck if started via action)</span>
                </label>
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

            {cond.type === 'particle_emitting' && (() => {
              const kind: ParticleTargetKind = cond.particleTargetKind ?? 'path';
              const targetId = cond.particleTargetId ?? '';
              const selectedPath =
                kind === 'pathPoint' ? mapPaths.find((p) => p.id === targetId) : undefined;
              const selectedScreen =
                kind === 'uiElement' ? uiScreens.find((s) => s.id === targetId) : undefined;
              return (
                <div className="flex flex-col gap-1 text-[#d4c3a2]">
                  <div className="grid grid-cols-2 gap-1">
                    <label className="flex flex-col gap-0.5">
                      Target type
                      <select
                        value={kind}
                        onChange={(e) =>
                          updateCondition(cond.id, (c) => ({
                            ...c,
                            particleTargetKind: e.target.value as ParticleTargetKind,
                            particleTargetId: '',
                            particleSubTarget: '',
                          }))
                        }
                        className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                      >
                        {PARTICLE_TARGET_KIND_OPTIONS.map(([val, lbl]) => (
                          <option key={val} value={val}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      Expected state
                      <select
                        value={cond.particleExpected === false ? 'off' : 'on'}
                        onChange={(e) =>
                          updateCondition(cond.id, (c) => ({
                            ...c,
                            particleExpected: e.target.value === 'on',
                          }))
                        }
                        className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                      >
                        <option value="on">Emitting (ON)</option>
                        <option value="off">Stopped (OFF)</option>
                      </select>
                    </label>
                  </div>

                  {(kind === 'path' || kind === 'pathPoint') && (
                    <select
                      aria-label="Particle path target"
                      value={targetId}
                      onChange={(e) =>
                        updateCondition(cond.id, (c) => ({
                          ...c,
                          particleTargetId: e.target.value,
                          particleSubTarget: kind === 'pathPoint' ? '0' : '',
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="">Select path...</option>
                      {mapPaths.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.id})
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === 'object' && (
                    placedObjectIds.length > 0 ? (
                      <select
                        aria-label="Particle object target"
                        value={targetId}
                        onChange={(e) =>
                          updateCondition(cond.id, (c) => ({
                            ...c,
                            particleTargetId: e.target.value,
                          }))
                        }
                        className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                      >
                        <option value="">Select object...</option>
                        {placedObjectIds.map((obj) => (
                          <option key={obj.id} value={obj.id}>
                            {obj.label} ({obj.id})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        placeholder="Object ID"
                        value={targetId}
                        onChange={(e) =>
                          updateCondition(cond.id, (c) => ({
                            ...c,
                            particleTargetId: e.target.value,
                          }))
                        }
                        className="rpg-well px-1 py-0.5 font-mono text-[#ffe9b3]"
                      />
                    )
                  )}

                  {(kind === 'uiScreen' || kind === 'uiElement') && (
                    <select
                      aria-label="Particle UI screen target"
                      value={targetId}
                      onChange={(e) =>
                        updateCondition(cond.id, (c) => ({
                          ...c,
                          particleTargetId: e.target.value,
                          particleSubTarget: '',
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="">Select UI screen...</option>
                      {uiScreens.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label} ({s.id})
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === 'pathPoint' && selectedPath && (
                    <select
                      aria-label="Particle path point index"
                      value={cond.particleSubTarget ?? '0'}
                      onChange={(e) =>
                        updateCondition(cond.id, (c) => ({
                          ...c,
                          particleSubTarget: e.target.value,
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      {selectedPath.points.map((_, idx) => (
                        <option key={idx} value={String(idx)}>
                          Point {idx + 1}
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === 'uiElement' && (() => {
                    const flatEls = flattenDomElements(selectedScreen?.elements);
                    return (
                      <>
                        <input
                          type="text"
                          list={flatEls.length > 0 ? `cond-ui-els-${cond.id}` : undefined}
                          placeholder="Element ID (e.g. el_start_btn_new_game)"
                          value={cond.particleSubTarget ?? ''}
                          onChange={(e) =>
                            updateCondition(cond.id, (c) => ({
                              ...c,
                              particleSubTarget: e.target.value,
                            }))
                          }
                          className="rpg-well px-1 py-0.5 font-mono text-[#ffe9b3]"
                        />
                        {flatEls.length > 0 && (
                          <datalist id={`cond-ui-els-${cond.id}`}>
                            {flatEls.map((el) => (
                              <option key={el.id} value={el.id}>
                                {el.label || el.text || el.tag}
                              </option>
                            ))}
                          </datalist>
                        )}
                      </>
                    );
                  })()}
                </div>
              );
            })()}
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

            {act.type === 'start_timer' && (
              <div className="grid grid-cols-2 gap-1.5 text-[#d4c3a2]">
                <label className="flex flex-col gap-0.5">
                  Timer ID
                  <input
                    type="text"
                    value={act.timerId ?? 'timer_1'}
                    placeholder="timer_1"
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({ ...a, timerId: e.target.value }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  Duration (s)
                  <input
                    type="number"
                    min="0.1"
                    step="0.5"
                    value={act.seconds ?? 15}
                    onChange={(e) =>
                      updateAction(act.id, (a) => ({
                        ...a,
                        seconds: Math.max(0.1, Number(e.target.value) || 0.1),
                      }))
                    }
                    className="rpg-well px-1 py-0.5 text-[#ffe9b3] font-rpg-num"
                  />
                </label>
              </div>
            )}

            {act.type === 'set_particle_emission' && (() => {
              const kind: ParticleTargetKind = act.particleTargetKind ?? 'path';
              const targetId = act.particleTargetId ?? '';
              const mode = act.particleState ?? 'toggle';
              const selectedPath =
                kind === 'pathPoint' ? mapPaths.find((p) => p.id === targetId) : undefined;
              return (
                <div className="flex flex-col gap-1 text-[#d4c3a2]">
                  <div className="grid grid-cols-2 gap-1">
                    <label className="flex flex-col gap-0.5">
                      Target type
                      <select
                        value={kind}
                        onChange={(e) =>
                          updateAction(act.id, (a) => ({
                            ...a,
                            particleTargetKind: e.target.value as ParticleTargetKind,
                            particleTargetId: '',
                            particleSubTarget: '',
                          }))
                        }
                        className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                      >
                        {PARTICLE_TARGET_KIND_OPTIONS.map(([val, lbl]) => (
                          <option key={val} value={val}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      Mode
                      <select
                        value={mode}
                        onChange={(e) =>
                          updateAction(act.id, (a) => ({
                            ...a,
                            particleState: e.target.value as MapActionDef['particleState'],
                          }))
                        }
                        className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                      >
                        <option value="on">Turn ON</option>
                        <option value="off">Turn OFF</option>
                        <option value="toggle">Toggle ON/OFF</option>
                        <option value="burst">Trigger Burst</option>
                      </select>
                    </label>
                  </div>

                  {(kind === 'path' || kind === 'pathPoint') && (
                    <select
                      aria-label="Action particle path target"
                      value={targetId}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          particleTargetId: e.target.value,
                          particleSubTarget: kind === 'pathPoint' ? '0' : '',
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="">Select path...</option>
                      {mapPaths.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.id})
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === 'object' && (
                    placedObjectIds.length > 0 ? (
                      <select
                        aria-label="Action particle object target"
                        value={targetId}
                        onChange={(e) =>
                          updateAction(act.id, (a) => ({
                            ...a,
                            particleTargetId: e.target.value,
                          }))
                        }
                        className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                      >
                        <option value="">Select object...</option>
                        {placedObjectIds.map((obj) => (
                          <option key={obj.id} value={obj.id}>
                            {obj.label} ({obj.id})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        placeholder="Object ID"
                        value={targetId}
                        onChange={(e) =>
                          updateAction(act.id, (a) => ({
                            ...a,
                            particleTargetId: e.target.value,
                          }))
                        }
                        className="rpg-well px-1 py-0.5 font-mono text-[#ffe9b3]"
                      />
                    )
                  )}

                  {(kind === 'uiScreen' || kind === 'uiElement') && (
                    <select
                      aria-label="Action particle UI screen target"
                      value={targetId}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          particleTargetId: e.target.value,
                          particleSubTarget: '',
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      <option value="">Select UI screen...</option>
                      {uiScreens.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label} ({s.id})
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === 'pathPoint' && selectedPath && (
                    <select
                      aria-label="Action particle path point index"
                      value={act.particleSubTarget ?? '0'}
                      onChange={(e) =>
                        updateAction(act.id, (a) => ({
                          ...a,
                          particleSubTarget: e.target.value,
                        }))
                      }
                      className="rpg-well px-1 py-0.5 text-[#ffe9b3]"
                    >
                      {selectedPath.points.map((_, idx) => (
                        <option key={idx} value={String(idx)}>
                          Point {idx + 1}
                        </option>
                      ))}
                    </select>
                  )}

                  {kind === 'uiElement' && (() => {
                    const selectedScreen = uiScreens.find((s) => s.id === targetId);
                    const flatEls = flattenDomElements(selectedScreen?.elements);
                    return (
                      <>
                        <input
                          type="text"
                          list={flatEls.length > 0 ? `act-ui-els-${act.id}` : undefined}
                          placeholder="Element ID (e.g. el_start_btn_new_game)"
                          value={act.particleSubTarget ?? ''}
                          onChange={(e) =>
                            updateAction(act.id, (a) => ({
                              ...a,
                              particleSubTarget: e.target.value,
                            }))
                          }
                          className="rpg-well px-1 py-0.5 font-mono text-[#ffe9b3]"
                        />
                        {flatEls.length > 0 && (
                          <datalist id={`act-ui-els-${act.id}`}>
                            {flatEls.map((el) => (
                              <option key={el.id} value={el.id}>
                                {el.label || el.text || el.tag}
                              </option>
                            ))}
                          </datalist>
                        )}
                      </>
                    );
                  })()}

                  {mode === 'burst' && (
                    <label className="flex items-center justify-between gap-2">
                      <span>Burst count</span>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={act.particleBurstCount ?? 12}
                        onChange={(e) =>
                          updateAction(act.id, (a) => ({
                            ...a,
                            particleBurstCount: Math.max(1, Math.min(120, Number(e.target.value) || 1)),
                          }))
                        }
                        className="rpg-well w-16 px-1 py-0.5 text-right font-rpg-num text-[#ffe9b3]"
                      />
                    </label>
                  )}
                </div>
              );
            })()}
          </div>
        ))}
      </div>
    </section>
  );
};
