import React, { useState } from 'react';
import { ArrowLeft, Code2, Lock, Pencil, Play, Plus, RotateCcw, Trash2, Zap } from 'lucide-react';
import type { SpriteSheetEntry } from '../../../app/atlas';
import type { MapControlBindings } from '../../../app/constants/types';
import {
  cloneControlBindings,
  DEFAULT_CONTROL_BINDINGS,
  formatGamepadButton,
  formatKeyLabel,
  getKeyboardPresetBindings,
  KEYBOARD_PRESET_LIST,
  normalizeControlBindings,
} from '../../../app/keybindings';
import {
  CustomMapOptionDef,
  CustomMapOptionType,
  DEFAULT_UI_FLOW_DATA,
  findDomElementById,
  getUiScreenScope,
  isUiBoundaryConnectionLockedFromDelete,
  isUiConnectionDestinationLocked,
  isUiConnectionOriginLocked,
  isUiDomElementLocked,
  UiDomElementDef,
  UiDomTag,
  UiFlowGraph,
  UiScreenCategory,
  UiScreenNodeDef,
  UiScreenParamValue,
  UiScreenScope,
  UiSignalConnection,
  updateDomElementById,
} from '../../../app/uiFlow';
import { getParticleTargetKey } from '../../../app/particles';
import { getSpriteDataUrl } from '../../../app/sprites';
import { ParticleEmitterInspector } from '../shared/ParticleEmitterInspector';
import { SpritePickerControl } from '../shared/SpritePickerControl';
import { UiConnectionTransitionBox } from './UiConnectionTransitionBox';
import { getEffectiveScreenDomElements, type MapHudContext } from './uiDefaultDom';

interface UiPropertiesSectionProps {
  graph: UiFlowGraph;
  allScreens?: UiScreenNodeDef[];
  selectedScreen: UiScreenNodeDef | null;
  selectedConnection: UiSignalConnection | null;
  editingScreen: UiScreenNodeDef | null;
  selectedDomElementId: string | null;
  atlasSprites: SpriteSheetEntry[];
  editGame?: boolean;
  controlBindings?: MapControlBindings;
  mapHudContext?: MapHudContext;
  onUpdateControlBindings?: (next: MapControlBindings) => void;
  onUpdateScreen: (screenId: string, updater: (cur: UiScreenNodeDef) => UiScreenNodeDef) => void;
  onEditScreen: (screenId: string) => void;
  onOpenScreenFile?: (screen: UiScreenNodeDef) => void;
  onSelectDomElement: (elementId: string | null) => void;
  onUpdateEditingScreenElements: (nextElements: UiDomElementDef[], logMsg?: string) => void;
  onCreateConnectionQuick: (sourceId: string, signal: string, targetId: string, method: string) => void;
  onDeleteScreen: (screenId: string) => void;
  onUpdateConnection: (
    connId: string,
    updater: (cur: UiSignalConnection) => UiSignalConnection
  ) => void;
  onDeleteConnection: (connId: string) => void;
  onSelectConnection: (connId: string) => void;
  onSelectScreen: (screenId: string) => void;
  onStartConnectFrom: (screenId: string) => void;
  onTestEmitSignal: (sourceId: string, signal: string, payloadJson?: string) => void;
}

const CATEGORIES: UiScreenCategory[] = ['menu', 'gameplay', 'modal', 'panel', 'editor'];
const DOM_TAGS: UiDomTag[] = [
  'div',
  'section',
  'header',
  'h1',
  'h2',
  'p',
  'span',
  'button',
  'img',
  'input',
  'a',
];
const QUICK_CLASS_CHIPS = [
  'rpg-window',
  'rpg-well',
  'rpg-panel',
  'rpg-btn',
  'rpg-btn-gold',
  'rpg-btn-active',
  'font-rpg-title',
  'w-full',
  'text-center',
  'text-[#ffe9b3]',
  'text-[#fca5a5]',
  'text-[#86efac]',
  'flex',
  'flex-col',
  'gap-2',
  'p-3',
];

export const UiPropertiesSection: React.FC<UiPropertiesSectionProps> = ({
  graph,
  allScreens,
  selectedScreen,
  selectedConnection,
  editingScreen,
  selectedDomElementId,
  atlasSprites,
  editGame = false,
  controlBindings,
  mapHudContext,
  onUpdateControlBindings,
  onUpdateScreen,
  onEditScreen,
  onOpenScreenFile,
  onSelectDomElement,
  onUpdateEditingScreenElements,
  onCreateConnectionQuick,
  onDeleteScreen,
  onUpdateConnection,
  onDeleteConnection,
  onSelectConnection,
  onStartConnectFrom,
  onTestEmitSignal,
}) => {
  const [newSignalName, setNewSignalName] = useState('');
  const [newMethodName, setNewMethodName] = useState('');
  const [newParamKey, setNewParamKey] = useState('');
  const [newParamVal, setNewParamVal] = useState('');
  const [quickTargetScreenId, setQuickTargetScreenId] = useState('');
  const [showSpritePicker, setShowSpritePicker] = useState(false);

  if (editingScreen && selectedDomElementId) {
    const domElements = getEffectiveScreenDomElements(
      editingScreen,
      controlBindings,
      mapHudContext
    );
    const selectedEl = findDomElementById(domElements, selectedDomElementId);
    if (selectedEl) {
      const isElLocked = isUiDomElementLocked(editingScreen.id, selectedEl.id, editGame);
      const updateSelectedEl = (updater: (el: UiDomElementDef) => UiDomElementDef) => {
        if (isElLocked) return;
        onUpdateEditingScreenElements(
          updateDomElementById(domElements, selectedEl.id, updater)
        );
      };

      const toggleClassToken = (token: string) => {
        if (isElLocked) return;
        const tokens = selectedEl.className.split(/\s+/).filter(Boolean);
        const has = tokens.includes(token);
        const nextTokens = has ? tokens.filter((t) => t !== token) : [...tokens, token];
        updateSelectedEl((el) => ({ ...el, className: nextTokens.join(' ') }));
      };

      const classTokenSet = new Set(selectedEl.className.split(/\s+/).filter(Boolean));
      const matchedConnections = selectedEl.onClickSignal
        ? graph.connections.filter(
            (c) =>
              c.sourceId === editingScreen.id && c.signal === selectedEl.onClickSignal
          )
        : [];
      const resolvedQuickTargetId =
        quickTargetScreenId && graph.screens.some((s) => s.id === quickTargetScreenId)
          ? quickTargetScreenId
          : graph.screens.find((s) => s.id !== editingScreen.id)?.id ?? editingScreen.id;
      const resolvedQuickTarget = graph.screens.find((s) => s.id === resolvedQuickTargetId);

      return (
        <div className="rpg-well p-2 flex flex-col gap-2 text-[10px]">
          <div className="flex items-center justify-between gap-1.5 border-b border-[#3b2d22] pb-1.5">
            <div className="min-w-0">
              <div className="text-[11px] text-[#7dd3fc] font-semibold truncate font-mono">
                &lt;{selectedEl.tag}&gt; {selectedEl.label || selectedEl.id}
              </div>
              <div className="text-[8px] text-[#94a3b8] font-mono truncate">
                id: {selectedEl.id}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectDomElement(null)}
              title="Inspect Screen Properties"
              className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 shrink-0"
            >
              <ArrowLeft size={9} />
              Screen
            </button>
          </div>

          {isElLocked && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#2d1f0d] border border-[#b45309]/70 text-[#fcd34d] text-[8.5px]">
              <Lock size={10} className="shrink-0" />
              <span>Locked while Edit Game is off — enable Edit Game in Game Settings to edit.</span>
            </div>
          )}

          <div className="grid grid-cols-[68px_1fr] items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2]">
            <span>Tag</span>
            <select
              value={selectedEl.tag}
              disabled={isElLocked}
              onChange={(e) =>
                updateSelectedEl((el) => ({ ...el, tag: e.target.value as UiDomTag }))
              }
              className="rpg-well px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {DOM_TAGS.map((t) => (
                <option key={t} value={t}>
                  &lt;{t}&gt;
                </option>
              ))}
            </select>

            <span>Visible</span>
            <label className={`inline-flex items-center gap-1.5 text-[#ffe9b3] ${isElLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
              <input
                type="checkbox"
                disabled={isElLocked}
                checked={selectedEl.visible !== false}
                onChange={(e) =>
                  updateSelectedEl((el) => ({ ...el, visible: e.target.checked }))
                }
                className="accent-[#e6b85f]"
              />
              {selectedEl.visible !== false ? 'Shown' : 'Hidden'}
            </label>

            <span>Text</span>
            <input
              type="text"
              disabled={isElLocked}
              placeholder="(no text)"
              value={selectedEl.text ?? ''}
              onChange={(e) =>
                updateSelectedEl((el) => ({ ...el, text: e.target.value }))
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3] disabled:opacity-60 disabled:cursor-not-allowed"
            />

            <span>Label</span>
            <input
              type="text"
              disabled={isElLocked}
              placeholder="Friendly name"
              value={selectedEl.label ?? ''}
              onChange={(e) =>
                updateSelectedEl((el) => ({ ...el, label: e.target.value || undefined }))
              }
              className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3] disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          {/* CSS / Tailwind Classes */}
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1">
            <div className="text-[8.5px] uppercase tracking-wider text-[#ffe9b3]">
              Classes (CSS &amp; Tailwind)
            </div>
            <textarea
              rows={3}
              disabled={isElLocked}
              value={selectedEl.className}
              onChange={(e) =>
                updateSelectedEl((el) => ({ ...el, className: e.target.value }))
              }
              aria-label="Element CSS classes"
              className="rpg-well w-full p-1.5 font-mono text-[8.5px] text-[#bbf7d0] resize-y disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {QUICK_CLASS_CHIPS.map((chip) => {
                const active = classTokenSet.has(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    disabled={isElLocked}
                    onClick={() => toggleClassToken(chip)}
                    className={`px-1 py-0.5 rounded text-[7.5px] font-mono border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#2a3b2e] border-[#4ade80] text-[#bbf7d0]'
                        : 'bg-[#1a1322] border-[#4d3c2b] text-[#c7baaa] hover:text-[#ffe9b3]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Button / Click Event Binding */}
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[8.5px] uppercase tracking-wider text-[#fde68a] inline-flex items-center gap-1">
                <Zap size={10} />
                Button / Click Event
              </span>
              {selectedEl.onClickSignal && (
                <button
                  type="button"
                  onClick={() =>
                    onTestEmitSignal(editingScreen.id, selectedEl.onClickSignal!)
                  }
                  className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 text-[#bbf7d0]"
                >
                  <Play size={8} />
                  Test
                </button>
              )}
            </div>

            <select
              disabled={isElLocked}
              value={
                !selectedEl.onClickSignal
                  ? ''
                  : editingScreen.signals.includes(selectedEl.onClickSignal)
                    ? selectedEl.onClickSignal
                    : '__custom__'
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__') return;
                updateSelectedEl((el) => ({
                  ...el,
                  onClickSignal: val || undefined,
                }));
              }}
              className="rpg-well px-1.5 py-1 text-[9px] text-[#fde68a] font-mono disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="">(No click event)</option>
              {editingScreen.signals.map((sig) => (
                <option key={sig} value={sig}>
                  emit("{sig}")
                </option>
              ))}
              {selectedEl.onClickSignal &&
                !editingScreen.signals.includes(selectedEl.onClickSignal) && (
                  <option value="__custom__">
                    Custom: {selectedEl.onClickSignal}
                  </option>
                )}
            </select>

            <div className="flex items-center gap-1">
              <input
                type="text"
                disabled={isElLocked}
                placeholder="event signal (e.g. start_clicked)"
                value={selectedEl.onClickSignal ?? ''}
                onChange={(e) =>
                  updateSelectedEl((el) => ({
                    ...el,
                    onClickSignal: e.target.value || undefined,
                  }))
                }
                aria-label="Button onClick signal name"
                className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 font-mono text-[8.5px] text-[#ffe9b3] disabled:opacity-60 disabled:cursor-not-allowed"
              />
              {!isElLocked &&
                selectedEl.onClickSignal &&
                !editingScreen.signals.includes(selectedEl.onClickSignal.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      const sig = selectedEl.onClickSignal?.trim().replace(/\s+/g, '_');
                      if (!sig) return;
                      onUpdateScreen(editingScreen.id, (s) => ({
                        ...s,
                        signals: s.signals.includes(sig) ? s.signals : [...s.signals, sig],
                      }));
                    }}
                    title="Register signal on screen"
                    className="rpg-btn px-1.5 py-0.5 text-[8px] text-[#bbf7d0] shrink-0"
                  >
                    + Signal
                  </button>
                )}
            </div>

            {selectedEl.onClickSignal && (
              <div className="rpg-panel p-1.5 flex flex-col gap-1 text-[8px]">
                {matchedConnections.length > 0 ? (
                  matchedConnections.map((c) => (
                    <div key={c.id} className="font-mono text-[#7dd3fc] truncate">
                      → {c.targetId}.{c.method}()
                    </div>
                  ))
                ) : (
                  <div className="text-[#94a3b8]">No target connected to this event yet.</div>
                )}
                {resolvedQuickTarget && (
                  <div className="flex items-center gap-1 pt-0.5">
                    <select
                      value={resolvedQuickTargetId}
                      onChange={(e) => setQuickTargetScreenId(e.target.value)}
                      className="rpg-well flex-1 min-w-0 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                    >
                      {graph.screens.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const sig = selectedEl.onClickSignal?.trim();
                        if (!sig) return;
                        onCreateConnectionQuick(
                          editingScreen.id,
                          sig,
                          resolvedQuickTarget.id,
                          resolvedQuickTarget.methods[0] ?? 'open_screen'
                        );
                      }}
                      className="rpg-btn px-1.5 py-0.5 text-[8px] text-[#bbf7d0] shrink-0"
                    >
                      + Link
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {(selectedEl.tag === 'img' || selectedEl.tag === 'button' || selectedEl.tag === 'a') && (
            <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5 text-[9px] text-[#d4c3a2]">
              <div className="grid grid-cols-[68px_1fr] items-center gap-x-2 gap-y-1">
                <span>Sprite Key</span>
                <div className="flex items-center gap-1 min-w-0">
                  <select
                    disabled={isElLocked}
                    value={selectedEl.spriteKey ?? ''}
                    onChange={(e) =>
                      updateSelectedEl((el) => ({
                        ...el,
                        spriteKey: e.target.value || undefined,
                      }))
                    }
                    className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 font-mono text-[8.5px] text-[#ffe9b3] disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">(none)</option>
                    {atlasSprites.map((sp) => (
                      <option key={sp.key} value={sp.key}>
                        {sp.key}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isElLocked}
                    onClick={() => setShowSpritePicker((v) => !v)}
                    title="Browse Map & Game sprite collections"
                    className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-1 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                      showSpritePicker ? 'rpg-btn-active' : ''
                    }`}
                  >
                    {selectedEl.spriteKey && getSpriteDataUrl(selectedEl.spriteKey) && (
                      <img
                        src={getSpriteDataUrl(selectedEl.spriteKey)}
                        alt=""
                        className="pixel-img w-3 h-3 object-contain"
                      />
                    )}
                    <span>{showSpritePicker ? 'Hide' : 'Pick'}</span>
                  </button>
                </div>
              </div>

              {showSpritePicker && !isElLocked && (
                <SpritePickerControl
                  sprites={atlasSprites}
                  selectedKey={selectedEl.spriteKey ?? ''}
                  allowEmpty
                  emptyLabel="None"
                  onSelectSingle={(key) => {
                    updateSelectedEl((el) => ({
                      ...el,
                      spriteKey: key || undefined,
                    }));
                    setShowSpritePicker(false);
                  }}
                  columns={5}
                  maxHeightClass="max-h-36"
                  editGame={editGame}
                />
              )}

              {selectedEl.tag === 'a' && (
                <div className="grid grid-cols-[68px_1fr] items-center gap-x-2">
                  <span>URL</span>
                  <input
                    type="text"
                    value={selectedEl.href ?? ''}
                    onChange={(e) =>
                      updateSelectedEl((el) => ({
                        ...el,
                        href: e.target.value || undefined,
                      }))
                    }
                    className="rpg-well px-1.5 py-0.5 font-mono text-[8.5px] text-[#ffe9b3]"
                  />
                </div>
              )}
            </div>
          )}

          <ParticleEmitterInspector
            title="ELEMENT PARTICLES"
            value={selectedEl.particleEmitter}
            allowedModes={['point', 'line', 'area', 'burst']}
            defaultMode="point"
            sprites={atlasSprites}
            editGame={editGame}
            disabled={isElLocked}
            clearLabel="Clear"
            testBurstTargetKey={getParticleTargetKey('uiElement', editingScreen.id, selectedEl.id)}
            onChange={(next) =>
              updateSelectedEl((el) => ({
                ...el,
                particleEmitter: next,
              }))
            }
          />
        </div>
      );
    }
  }

  if (selectedConnection) {
    const fullScreenList =
      allScreens && allScreens.length > 0 ? allScreens : graph.screens;
    const fallbackScreenById = new Map(
      DEFAULT_UI_FLOW_DATA.screens.map((s) => [s.id, s])
    );
    const findScreenAny = (id: string): UiScreenNodeDef | undefined =>
      fullScreenList.find((s) => s.id === id) ?? fallbackScreenById.get(id);
    const scopeById = new Map<string, UiScreenScope>();
    for (const s of fullScreenList) {
      scopeById.set(s.id, getUiScreenScope(s));
    }
    const sourceScreen = findScreenAny(selectedConnection.sourceId);
    const targetScreen = findScreenAny(selectedConnection.targetId);
    const sourceSignals = sourceScreen?.signals ?? [];
    const targetMethods = targetScreen?.methods ?? [];
    const originLocked = isUiConnectionOriginLocked(selectedConnection, editGame);
    const destinationLocked = isUiConnectionDestinationLocked(
      selectedConnection,
      editGame,
      scopeById
    );
    const deleteLocked = isUiBoundaryConnectionLockedFromDelete(
      selectedConnection,
      editGame,
      scopeById
    );
    const sourceInVisibleGraph = graph.screens.some(
      (s) => s.id === selectedConnection.sourceId
    );
    const targetInVisibleGraph = graph.screens.some(
      (s) => s.id === selectedConnection.targetId
    );

    return (
      <div className="flex flex-col gap-2">
        <div className="rpg-well p-2 flex flex-col gap-2 text-[10px]">
        <div className="flex items-center justify-between gap-2 border-b border-[#3b2d22] pb-1.5">
          <div className="min-w-0">
            <div className="text-[11px] text-[#7dd3fc] font-semibold truncate">
              Signal Connection
            </div>
            <div className="text-[8.5px] text-[#c7baaa] font-mono truncate">
              {selectedConnection.sourceId}.{selectedConnection.signal} →{' '}
              {selectedConnection.targetId}.{selectedConnection.method}
            </div>
          </div>
          <label className="inline-flex items-center gap-1 text-[9px] text-[#ffe9b3] shrink-0">
            <input
              type="checkbox"
              checked={selectedConnection.enabled}
              onChange={(e) =>
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  enabled: e.target.checked,
                }))
              }
              className="accent-[#e6b85f]"
            />
            On
          </label>
        </div>

        <div className="grid grid-cols-[78px_1fr] items-center gap-x-2 gap-y-1.5 text-[9px] text-[#d4c3a2]">
          <span className="inline-flex items-center gap-1">
            From Screen
          </span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <select
              value={selectedConnection.sourceId}
              disabled={originLocked}
              title={
                originLocked
                  ? 'From Screen is locked for Choose Game (map_load) and Resume/Main Menu buttons while Edit Game is off'
                  : 'Select source screen'
              }
              onChange={(e) => {
                if (originLocked) return;
                const nextSrcId = e.target.value;
                const nextSrc = findScreenAny(nextSrcId);
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  sourceId: nextSrcId,
                  signal:
                    nextSrc && nextSrc.signals.length > 0 && !nextSrc.signals.includes(c.signal)
                      ? nextSrc.signals[0]
                      : c.signal,
                }));
              }}
              className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3] disabled:opacity-65 disabled:cursor-not-allowed"
            >
              {!sourceInVisibleGraph && (
                <option value={selectedConnection.sourceId}>
                  {sourceScreen
                    ? `${sourceScreen.label} (${sourceScreen.id})`
                    : selectedConnection.sourceId}
                </option>
              )}
              {graph.screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.id})
                </option>
              ))}
            </select>
            {originLocked && (
              <span className="text-[7.5px] text-[#f59e0b]">
                Locked while Edit Game is off
              </span>
            )}
          </div>

          <span>Emit Signal</span>
          <div className="flex flex-col gap-1">
            {sourceSignals.length > 0 && (
              <select
                value={
                  sourceSignals.includes(selectedConnection.signal)
                    ? selectedConnection.signal
                    : '__custom__'
                }
                onChange={(e) => {
                  if (e.target.value !== '__custom__') {
                    onUpdateConnection(selectedConnection.id, (c) => ({
                      ...c,
                      signal: e.target.value,
                    }));
                  }
                }}
                className="rpg-well px-1.5 py-0.5 text-[9px] text-[#fde68a]"
              >
                {sourceSignals.map((sig) => (
                  <option key={sig} value={sig}>
                    {sig}()
                  </option>
                ))}
                {!sourceSignals.includes(selectedConnection.signal) && (
                  <option value="__custom__">Custom: {selectedConnection.signal}</option>
                )}
              </select>
            )}
            <input
              type="text"
              value={selectedConnection.signal}
              onChange={(e) =>
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  signal: e.target.value,
                }))
              }
              aria-label="Signal name"
              className="rpg-well px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
            />
          </div>

          <span>To Screen</span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <select
              value={selectedConnection.targetId}
              disabled={destinationLocked}
              title={
                destinationLocked
                  ? 'To Screen is locked for Resume Match, Main Menu, and Game-screen links while Edit Game is off'
                  : 'Select destination screen'
              }
              onChange={(e) => {
                if (destinationLocked) return;
                const nextTgtId = e.target.value;
                const nextTgt = findScreenAny(nextTgtId);
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  targetId: nextTgtId,
                  method:
                    nextTgt && nextTgt.methods.length > 0 && !nextTgt.methods.includes(c.method)
                      ? nextTgt.methods[0]
                      : c.method,
                }));
              }}
              className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3] disabled:opacity-65 disabled:cursor-not-allowed"
            >
              {!targetInVisibleGraph && (
                <option value={selectedConnection.targetId}>
                  {targetScreen
                    ? `${targetScreen.label} (${targetScreen.id})`
                    : selectedConnection.targetId}
                </option>
              )}
              {graph.screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.id})
                </option>
              ))}
            </select>
            {destinationLocked && (
              <span className="text-[7.5px] text-[#f59e0b]">
                Locked while Edit Game is off
              </span>
            )}
          </div>

          <span>Call Method</span>
          <div className="flex flex-col gap-1">
            {targetMethods.length > 0 && (
              <select
                value={
                  targetMethods.includes(selectedConnection.method)
                    ? selectedConnection.method
                    : '__custom__'
                }
                onChange={(e) => {
                  if (e.target.value !== '__custom__') {
                    onUpdateConnection(selectedConnection.id, (c) => ({
                      ...c,
                      method: e.target.value,
                    }));
                  }
                }}
                className="rpg-well px-1.5 py-0.5 text-[9px] text-[#7dd3fc]"
              >
                {targetMethods.map((m) => (
                  <option key={m} value={m}>
                    {m}()
                  </option>
                ))}
                {!targetMethods.includes(selectedConnection.method) && (
                  <option value="__custom__">Custom: {selectedConnection.method}</option>
                )}
              </select>
            )}
            <input
              type="text"
              value={selectedConnection.method}
              onChange={(e) =>
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  method: e.target.value,
                }))
              }
              aria-label="Target method"
              className="rpg-well px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
            />
          </div>

          <span>Condition</span>
          <input
            type="text"
            placeholder="e.g. isEditorTest"
            value={selectedConnection.condition ?? ''}
            onChange={(e) =>
              onUpdateConnection(selectedConnection.id, (c) => ({
                ...c,
                condition: e.target.value || undefined,
              }))
            }
            className="rpg-well px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
          />

          <span>Payload</span>
          <input
            type="text"
            placeholder='{"key":"val"}'
            value={selectedConnection.payloadJson ?? ''}
            onChange={(e) =>
              onUpdateConnection(selectedConnection.id, (c) => ({
                ...c,
                payloadJson: e.target.value || undefined,
              }))
            }
            className="rpg-well px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
          />
        </div>

        <div className="flex items-center gap-3 text-[9px] text-[#d4c3a2] pt-0.5">
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(selectedConnection.deferred)}
              onChange={(e) =>
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  deferred: e.target.checked,
                }))
              }
              className="accent-[#e6b85f]"
            />
            CONNECT_DEFERRED
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(selectedConnection.oneShot)}
              onChange={(e) =>
                onUpdateConnection(selectedConnection.id, (c) => ({
                  ...c,
                  oneShot: e.target.checked,
                }))
              }
              className="accent-[#e6b85f]"
            />
            ONE_SHOT
          </label>
        </div>

        <pre className="rpg-panel p-1.5 text-[8px] font-mono text-[#bbf7d0] overflow-x-auto whitespace-pre-wrap break-all m-0">
          {`${selectedConnection.sourceId}.connect(\n  "${selectedConnection.signal}",\n  ${selectedConnection.targetId}.${selectedConnection.method}\n)`}
        </pre>

        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() =>
              onTestEmitSignal(
                selectedConnection.sourceId,
                selectedConnection.signal,
                selectedConnection.payloadJson
              )
            }
            className="rpg-btn flex-1 px-2 py-1 text-[9px] inline-flex items-center justify-center gap-1 text-[#fde68a]"
          >
            <Play size={11} />
            Test emit()
          </button>
          <button
            type="button"
            disabled={deleteLocked}
            onClick={() => {
              if (!deleteLocked) onDeleteConnection(selectedConnection.id);
            }}
            title={
              deleteLocked
                ? 'Game boundary link cannot be deleted while Edit Game is off (uncheck On to disable)'
                : 'Delete connection'
            }
            className="rpg-btn px-2 py-1 text-[9px] inline-flex items-center gap-1 text-[#fca5a5] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Trash2 size={11} />
            Delete
          </button>
        </div>
        </div>

        <UiConnectionTransitionBox
          connection={selectedConnection}
          sourceLabel={sourceScreen?.label}
          targetLabel={targetScreen?.label}
          onUpdateConnection={onUpdateConnection}
        />
      </div>
    );
  }

  if (selectedScreen) {
    const outgoing = graph.connections.filter((c) => c.sourceId === selectedScreen.id);
    const incoming = graph.connections.filter((c) => c.targetId === selectedScreen.id);

    const handleAddSignal = () => {
      const clean = newSignalName.trim().replace(/\s+/g, '_');
      if (!clean || selectedScreen.signals.includes(clean)) return;
      onUpdateScreen(selectedScreen.id, (s) => ({
        ...s,
        signals: [...s.signals, clean],
      }));
      setNewSignalName('');
    };

    const handleAddMethod = () => {
      const clean = newMethodName.trim().replace(/\s+/g, '_');
      if (!clean || selectedScreen.methods.includes(clean)) return;
      onUpdateScreen(selectedScreen.id, (s) => ({
        ...s,
        methods: [...s.methods, clean],
      }));
      setNewMethodName('');
    };

    const parseParamValue = (raw: string): UiScreenParamValue => {
      if (raw === 'true') return true;
      if (raw === 'false') return false;
      const num = Number(raw);
      if (raw.trim() !== '' && Number.isFinite(num)) return num;
      return raw;
    };

    const handleAddParam = () => {
      const cleanKey = newParamKey.trim();
      if (!cleanKey) return;
      onUpdateScreen(selectedScreen.id, (s) => ({
        ...s,
        params: {
          ...s.params,
          [cleanKey]: parseParamValue(newParamVal),
        },
      }));
      setNewParamKey('');
      setNewParamVal('');
    };

    return (
      <div className="rpg-well p-2 flex flex-col gap-2 text-[10px]">
        <div className="flex items-center justify-between gap-1.5 border-b border-[#3b2d22] pb-1.5">
          <div className="min-w-0">
            <div className="text-[11px] text-[#fff5db] font-semibold truncate">
              {selectedScreen.label}
            </div>
            <div className="text-[8.5px] text-[#94a3b8] font-mono truncate">
              screen id: {selectedScreen.id}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEditScreen(selectedScreen.id)}
              title="Maximize screen & edit DOM elements"
              className="rpg-btn rpg-btn-gold px-1.5 py-0.5 text-[8.5px] inline-flex items-center gap-0.5"
            >
              <Pencil size={9} />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onStartConnectFrom(selectedScreen.id)}
              title="Create new signal arrow from this screen"
              className="rpg-btn px-1.5 py-0.5 text-[8.5px] text-[#bbf7d0]"
            >
              + Link
            </button>
            {graph.screens.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteScreen(selectedScreen.id)}
                title="Remove screen"
                className="rpg-btn px-1.5 py-0.5 text-[8.5px] text-[#fca5a5]"
              >
                <Trash2 size={10} />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-[72px_1fr] items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2]">
          <span>Name</span>
          <input
            type="text"
            value={selectedScreen.label}
            onChange={(e) =>
              onUpdateScreen(selectedScreen.id, (s) => ({ ...s, label: e.target.value }))
            }
            className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
          />

          <span>Category</span>
          <select
            value={selectedScreen.category}
            onChange={(e) =>
              onUpdateScreen(selectedScreen.id, (s) => ({
                ...s,
                category: e.target.value as UiScreenCategory,
              }))
            }
            className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <span>DOM File</span>
          <div className="flex items-center gap-1 min-w-0">
            <input
              type="text"
              value={selectedScreen.componentName}
              onChange={(e) =>
                onUpdateScreen(selectedScreen.id, (s) => ({ ...s, componentName: e.target.value }))
              }
              className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
            />
            {onOpenScreenFile && (
              <button
                type="button"
                onClick={() => onOpenScreenFile(selectedScreen)}
                title={`Open ${selectedScreen.componentName} in Script Mode`}
                aria-label={`Open ${selectedScreen.componentName} in Script Mode`}
                className="rpg-btn px-1.5 py-0.5 text-[8.5px] inline-flex items-center gap-0.5 text-[#93c5fd] shrink-0"
              >
                <Code2 size={10} />
                <span>Open</span>
              </button>
            )}
          </div>

          <span>Phase</span>
          <input
            type="text"
            placeholder="Optional GamePhase"
            value={selectedScreen.phase ?? ''}
            onChange={(e) =>
              onUpdateScreen(selectedScreen.id, (s) => ({
                ...s,
                phase: e.target.value || undefined,
              }))
            }
            className="rpg-well px-1.5 py-0.5 font-mono text-[9px] text-[#ffe9b3]"
          />

          <span>Node X / Y</span>
          <div className="grid grid-cols-2 gap-1">
            <input
              type="number"
              value={selectedScreen.x}
              onChange={(e) =>
                onUpdateScreen(selectedScreen.id, (s) => ({
                  ...s,
                  x: Number(e.target.value) || 0,
                }))
              }
              className="rpg-well px-1 py-0.5 font-rpg-num text-right text-[9px] text-[#ffe9b3]"
            />
            <input
              type="number"
              value={selectedScreen.y}
              onChange={(e) =>
                onUpdateScreen(selectedScreen.id, (s) => ({
                  ...s,
                  y: Number(e.target.value) || 0,
                }))
              }
              className="rpg-well px-1 py-0.5 font-rpg-num text-right text-[9px] text-[#ffe9b3]"
            />
          </div>
        </div>

        {/* Emitted Signals */}
        <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1">
          <div className="text-[8.5px] uppercase tracking-wider text-[#fde68a]">
            Signals (emit_signal)
          </div>
          <div className="flex flex-col gap-1 max-h-28 overflow-y-auto pr-0.5">
            {selectedScreen.signals.map((sig) => (
              <div key={sig} className="flex items-center justify-between gap-1 text-[8.5px]">
                <span className="font-mono text-[#ffe9b3] truncate">{sig}()</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTestEmitSignal(selectedScreen.id, sig)}
                    title={`Emit ${sig}() live`}
                    className="rpg-btn px-1 py-0.5 text-[7.5px] text-[#bbf7d0]"
                  >
                    Emit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScreen(selectedScreen.id, (s) => ({
                        ...s,
                        signals: s.signals.filter((x) => x !== sig),
                      }))
                    }
                    className="text-[#fca5a5] hover:text-white px-0.5"
                    aria-label={`Remove signal ${sig}`}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              placeholder="new_signal"
              value={newSignalName}
              onChange={(e) => setNewSignalName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSignal();
                }
              }}
              className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 font-mono text-[8.5px] text-[#ffe9b3]"
            />
            <button
              type="button"
              onClick={handleAddSignal}
              className="rpg-btn px-1.5 py-0.5 text-[8.5px]"
              aria-label="Add signal"
            >
              <Plus size={10} />
            </button>
          </div>
        </div>

        {/* Callable Methods */}
        <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1">
          <div className="text-[8.5px] uppercase tracking-wider text-[#7dd3fc]">
            Target Methods (connect)
          </div>
          <div className="flex flex-wrap gap-1">
            {selectedScreen.methods.map((fn) => (
              <span
                key={fn}
                className="rpg-panel px-1.5 py-0.5 text-[8px] font-mono text-[#bfdbfe] inline-flex items-center gap-1"
              >
                {fn}()
                <button
                  type="button"
                  onClick={() =>
                    onUpdateScreen(selectedScreen.id, (s) => ({
                      ...s,
                      methods: s.methods.filter((x) => x !== fn),
                    }))
                  }
                  className="text-[#fca5a5] hover:text-white"
                  aria-label={`Remove method ${fn}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              placeholder="new_method"
              value={newMethodName}
              onChange={(e) => setNewMethodName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddMethod();
                }
              }}
              className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 font-mono text-[8.5px] text-[#ffe9b3]"
            />
            <button
              type="button"
              onClick={handleAddMethod}
              className="rpg-btn px-1.5 py-0.5 text-[8.5px]"
              aria-label="Add method"
            >
              <Plus size={10} />
            </button>
          </div>
        </div>

        {/* Screen DOM Parameters */}
        <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1">
          <div className="text-[8.5px] uppercase tracking-wider text-[#d4c3a2]">
            Screen DOM Params
          </div>
          <div className="flex flex-col gap-1 max-h-28 overflow-y-auto pr-0.5">
            {Object.entries(selectedScreen.params).map(([k, val]) => (
              <div key={k} className="grid grid-cols-[1fr_90px_auto] items-center gap-1 text-[8.5px]">
                <span className="font-mono text-[#c7baaa] truncate" title={k}>
                  {k}
                </span>
                {typeof val === 'boolean' ? (
                  <label className="inline-flex items-center justify-end gap-1 text-[#ffe9b3]">
                    <input
                      type="checkbox"
                      checked={val}
                      onChange={(e) =>
                        onUpdateScreen(selectedScreen.id, (s) => ({
                          ...s,
                          params: { ...s.params, [k]: e.target.checked },
                        }))
                      }
                      className="accent-[#e6b85f]"
                    />
                    {String(val)}
                  </label>
                ) : (
                  <input
                    type={typeof val === 'number' ? 'number' : 'text'}
                    value={val}
                    onChange={(e) =>
                      onUpdateScreen(selectedScreen.id, (s) => ({
                        ...s,
                        params: {
                          ...s.params,
                          [k]: typeof val === 'number' ? Number(e.target.value) : e.target.value,
                        },
                      }))
                    }
                    className="rpg-well px-1 py-0.5 font-mono text-[8.5px] text-[#ffe9b3]"
                  />
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateScreen(selectedScreen.id, (s) => {
                      const nextParams = { ...s.params };
                      delete nextParams[k];
                      return { ...s, params: nextParams };
                    })
                  }
                  className="text-[#fca5a5] px-0.5"
                  aria-label={`Delete param ${k}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-1">
            <input
              type="text"
              placeholder="paramKey"
              value={newParamKey}
              onChange={(e) => setNewParamKey(e.target.value)}
              className="rpg-well min-w-0 px-1 py-0.5 font-mono text-[8px] text-[#ffe9b3]"
            />
            <input
              type="text"
              placeholder="value"
              value={newParamVal}
              onChange={(e) => setNewParamVal(e.target.value)}
              className="rpg-well min-w-0 px-1 py-0.5 font-mono text-[8px] text-[#ffe9b3]"
            />
            <button
              type="button"
              onClick={handleAddParam}
              className="rpg-btn px-1.5 py-0.5 text-[8px]"
              aria-label="Add param"
            >
              <Plus size={10} />
            </button>
          </div>
        </div>

        <ParticleEmitterInspector
          title="SCREEN PARTICLES"
          value={selectedScreen.particleEmitter}
          allowedModes={['point', 'line', 'area', 'burst']}
          defaultMode="area"
          sprites={atlasSprites}
          editGame={editGame}
          clearLabel="Clear"
          testBurstTargetKey={getParticleTargetKey('uiScreen', selectedScreen.id)}
          onChange={(next) =>
            onUpdateScreen(selectedScreen.id, (s) => ({
              ...s,
              particleEmitter: next,
            }))
          }
        />

        {/* Custom Map Options (options_modal only) */}
        {selectedScreen.id === 'options_modal' && (
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <div className="text-[8.5px] uppercase tracking-wider text-[#e4ba67]">
                Custom Game Options ({selectedScreen.customOptions?.length ?? 0})
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateScreen(selectedScreen.id, (s) => {
                    const existing = s.customOptions ?? [];
                    let idx = existing.length + 1;
                    while (existing.some((o) => o.id === `option_${idx}`)) idx++;
                    const nextOpt: CustomMapOptionDef = {
                      id: `option_${idx}`,
                      label: `Custom Option ${idx}`,
                      type: 'boolean',
                      defaultValue: false,
                    };
                    return { ...s, customOptions: [...existing, nextOpt] };
                  })
                }
                className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
              >
                <Plus size={10} /> Add
              </button>
            </div>
            {(selectedScreen.customOptions?.length ?? 0) === 0 ? (
              <div className="text-[8px] text-[#9b8d79] leading-snug">
                Expose map-specific toggles, sliders, or dropdowns inside the in-game Options modal.
                Read them from scripts via <code className="text-[#fde68a]">api.mapOptions</code>.
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                {(selectedScreen.customOptions ?? []).map((opt, optIdx) => {
                  const updateOpt = (patch: Partial<CustomMapOptionDef>) =>
                    onUpdateScreen(selectedScreen.id, (s) => {
                      const list = [...(s.customOptions ?? [])];
                      const cur = list[optIdx];
                      if (!cur) return s;
                      list[optIdx] = { ...cur, ...patch };
                      return { ...s, customOptions: list };
                    });
                  const removeOpt = () =>
                    onUpdateScreen(selectedScreen.id, (s) => ({
                      ...s,
                      customOptions: (s.customOptions ?? []).filter((_, i) => i !== optIdx),
                    }));

                  return (
                    <div
                      key={`${optIdx}-${opt.id}`}
                      className="rpg-panel p-1.5 flex flex-col gap-1"
                    >
                      <div className="grid grid-cols-[1fr_72px_auto] gap-1 items-center">
                        <input
                          type="text"
                          value={opt.label}
                          placeholder="Label"
                          onChange={(e) => updateOpt({ label: e.target.value })}
                          className="rpg-well min-w-0 px-1 py-0.5 text-[8.5px] text-[#fff5db]"
                        />
                        <select
                          value={opt.type}
                          onChange={(e) => {
                            const nextType = e.target.value as CustomMapOptionType;
                            if (nextType === 'boolean') {
                              updateOpt({
                                type: 'boolean',
                                defaultValue: Boolean(opt.defaultValue),
                                min: undefined,
                                max: undefined,
                                step: undefined,
                                choices: undefined,
                              });
                            } else if (nextType === 'number') {
                              updateOpt({
                                type: 'number',
                                defaultValue: Number.isFinite(Number(opt.defaultValue))
                                  ? Number(opt.defaultValue)
                                  : 1,
                                min: opt.min ?? 0,
                                max: opt.max ?? 10,
                                step: opt.step ?? 1,
                                choices: undefined,
                              });
                            } else {
                              const choices =
                                opt.choices && opt.choices.length > 0
                                  ? opt.choices
                                  : ['Normal', 'Hard'];
                              updateOpt({
                                type: 'select',
                                choices,
                                defaultValue: choices[0],
                                min: undefined,
                                max: undefined,
                                step: undefined,
                              });
                            }
                          }}
                          className="rpg-well px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                        >
                          <option value="boolean">Toggle</option>
                          <option value="number">Slider</option>
                          <option value="select">Select</option>
                        </select>
                        <button
                          type="button"
                          onClick={removeOpt}
                          className="text-[#fca5a5] px-0.5"
                          aria-label={`Delete custom option ${opt.label || opt.id}`}
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>

                      <div className="grid grid-cols-[1fr_auto] gap-1 items-center">
                        <input
                          type="text"
                          value={opt.id}
                          placeholder="option_id"
                          onChange={(e) =>
                            updateOpt({
                              id: e.target.value.replace(/[^a-zA-Z0-9_]/g, ''),
                            })
                          }
                          className="rpg-well min-w-0 px-1 py-0.5 font-mono text-[8px] text-[#c7a76b]"
                        />
                        {opt.type === 'boolean' && (
                          <label className="flex items-center gap-1 text-[8px] text-[#d4c3a2] cursor-pointer whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={Boolean(opt.defaultValue)}
                              onChange={(e) => updateOpt({ defaultValue: e.target.checked })}
                            />
                            Default
                          </label>
                        )}
                      </div>

                      {opt.type === 'number' && (
                        <div className="grid grid-cols-4 gap-1">
                          <label className="flex flex-col gap-0.5 text-[7px] text-[#9b8d79]">
                            Default
                            <input
                              type="number"
                              value={Number(opt.defaultValue) || 0}
                              onChange={(e) => updateOpt({ defaultValue: Number(e.target.value) })}
                              className="rpg-well px-1 py-0.5 font-mono text-[8px] text-[#ffe9b3] w-full"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5 text-[7px] text-[#9b8d79]">
                            Min
                            <input
                              type="number"
                              value={opt.min ?? 0}
                              onChange={(e) => updateOpt({ min: Number(e.target.value) })}
                              className="rpg-well px-1 py-0.5 font-mono text-[8px] text-[#ffe9b3] w-full"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5 text-[7px] text-[#9b8d79]">
                            Max
                            <input
                              type="number"
                              value={opt.max ?? 10}
                              onChange={(e) => updateOpt({ max: Number(e.target.value) })}
                              className="rpg-well px-1 py-0.5 font-mono text-[8px] text-[#ffe9b3] w-full"
                            />
                          </label>
                          <label className="flex flex-col gap-0.5 text-[7px] text-[#9b8d79]">
                            Step
                            <input
                              type="number"
                              value={opt.step ?? 1}
                              onChange={(e) =>
                                updateOpt({ step: Math.max(0.01, Number(e.target.value) || 1) })
                              }
                              className="rpg-well px-1 py-0.5 font-mono text-[8px] text-[#ffe9b3] w-full"
                            />
                          </label>
                        </div>
                      )}

                      {opt.type === 'select' && (
                        <div className="flex flex-col gap-1">
                          <input
                            type="text"
                            value={(opt.choices ?? []).join(', ')}
                            placeholder="Choice 1, Choice 2, Choice 3"
                            onChange={(e) => {
                              const choices = e.target.value
                                .split(',')
                                .map((c) => c.trim())
                                .filter(Boolean);
                              const curDefault = String(opt.defaultValue ?? '');
                              updateOpt({
                                choices,
                                defaultValue: choices.includes(curDefault)
                                  ? curDefault
                                  : (choices[0] ?? ''),
                              });
                            }}
                            className="rpg-well px-1 py-0.5 text-[8px] text-[#ffe9b3]"
                          />
                          {(opt.choices ?? []).length > 0 && (
                            <select
                              value={String(opt.defaultValue ?? '')}
                              onChange={(e) => updateOpt({ defaultValue: e.target.value })}
                              className="rpg-well px-1 py-0.5 text-[8px] text-[#d4c3a2]"
                            >
                              {(opt.choices ?? []).map((c) => (
                                <option key={c} value={c}>
                                  Default: {c}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      <input
                        type="text"
                        value={opt.description ?? ''}
                        placeholder="Optional helper text"
                        onChange={(e) =>
                          updateOpt({ description: e.target.value || undefined })
                        }
                        className="rpg-well px-1 py-0.5 text-[7.5px] text-[#c7baaa]"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Map Keyboard & Gamepad Controls (options_modal only) */}
        {selectedScreen.id === 'options_modal' && onUpdateControlBindings && (() => {
          const normalizedControls = normalizeControlBindings(controlBindings);
          const updateKbItem = (
            action: string,
            patch: Partial<(typeof normalizedControls.keyboard)[number]>
          ) => {
            onUpdateControlBindings({
              keyboard: normalizedControls.keyboard.map((item) =>
                item.action === action ? { ...item, ...patch } : item
              ),
              gamepad: normalizedControls.gamepad.map((item) => ({ ...item })),
            });
          };
          const updateGpItem = (
            action: string,
            patch: Partial<(typeof normalizedControls.gamepad)[number]>
          ) => {
            onUpdateControlBindings({
              keyboard: normalizedControls.keyboard.map((item) => ({ ...item })),
              gamepad: normalizedControls.gamepad.map((item) =>
                item.action === action ? { ...item, ...patch } : item
              ),
            });
          };
          const gpGroups = Array.from(
            new Set(normalizedControls.gamepad.map((item) => item.group))
          );
          return (
            <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-1">
                <div className="text-[8.5px] uppercase tracking-wider text-[#e4ba67]">
                  Map Controls (Keyboard &amp; Joystick)
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateControlBindings(cloneControlBindings(DEFAULT_CONTROL_BINDINGS))}
                  title="Reset map control labels & defaults to generic defaults"
                  className="rpg-btn px-1.5 py-0.5 text-[7.5px] inline-flex items-center gap-0.5"
                >
                  <RotateCcw size={9} /> Reset
                </button>
              </div>
              <div className="text-[8px] text-[#9b8d79] leading-snug">
                Personalize action labels and default keys/buttons saved inside this map JSON.
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[7.5px] text-[#c7a76b]">Preset:</span>
                {KEYBOARD_PRESET_LIST.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => {
                      const presetKeys = getKeyboardPresetBindings(preset.id, normalizedControls);
                      onUpdateControlBindings({
                        ...normalizedControls,
                        keyboard: normalizedControls.keyboard.map((item) => ({
                          ...item,
                          defaultKey: presetKeys[item.action],
                        })),
                        gamepad: normalizedControls.gamepad.map((item) => ({ ...item })),
                      });
                    }}
                    className="rpg-btn px-1.5 py-0.5 text-[7.5px] whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1 max-h-64 overflow-y-auto pr-0.5">
                <div className="text-[7.5px] uppercase tracking-wider text-[#fde68a] pt-0.5">
                  Keyboard ({normalizedControls.keyboard.length})
                </div>
                {normalizedControls.keyboard.map((item) => (
                  <div
                    key={`kb-${item.action}`}
                    className="grid grid-cols-[1fr_64px] gap-1 items-center"
                  >
                    <input
                      type="text"
                      value={item.label}
                      aria-label={`Keyboard label for ${item.action}`}
                      title={`${item.action} · ${item.group}`}
                      onChange={(e) => updateKbItem(item.action, { label: e.target.value })}
                      className="rpg-well min-w-0 px-1 py-0.5 text-[8px] text-[#fff5db]"
                    />
                    <input
                      type="text"
                      value={item.defaultKey}
                      aria-label={`Default key for ${item.action}`}
                      title={`Default key (${formatKeyLabel(item.defaultKey)})`}
                      onChange={(e) => {
                        const raw = e.target.value.toLowerCase();
                        updateKbItem(item.action, {
                          defaultKey: raw.length > 0 ? raw : item.defaultKey,
                        });
                      }}
                      className="rpg-well min-w-0 px-1 py-0.5 font-mono text-[8px] text-center text-[#fde68a]"
                    />
                  </div>
                ))}
                {gpGroups.map((group) => {
                  const items = normalizedControls.gamepad.filter((item) => item.group === group);
                  return (
                    <React.Fragment key={group}>
                      <div className="text-[7.5px] uppercase tracking-wider text-[#7dd3fc] pt-1">
                        Joystick · {group} ({items.length})
                      </div>
                      {items.map((item) => (
                        <div
                          key={`gp-${item.action}`}
                          className="grid grid-cols-[1fr_54px] gap-1 items-center"
                        >
                          <input
                            type="text"
                            value={item.label}
                            aria-label={`Gamepad label for ${item.action}`}
                            title={`${item.action} · ${item.group}`}
                            onChange={(e) => updateGpItem(item.action, { label: e.target.value })}
                            className="rpg-well min-w-0 px-1 py-0.5 text-[8px] text-[#fff5db]"
                          />
                          <input
                            type="number"
                            min={0}
                            max={31}
                            step={1}
                            value={item.defaultButton}
                            aria-label={`Default gamepad button for ${item.action}`}
                            title={`Default button (${formatGamepadButton(item.defaultButton)})`}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isInteger(n) && n >= 0 && n <= 31) {
                                updateGpItem(item.action, { defaultButton: n });
                              }
                            }}
                            className="rpg-well min-w-0 px-1 py-0.5 font-mono text-[8px] text-center text-[#7dd3fc]"
                          />
                        </div>
                      ))}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Linked Edges */}
        {(outgoing.length > 0 || incoming.length > 0) && (
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1">
            <div className="text-[8.5px] uppercase tracking-wider text-[#d4c3a2]">
              Connected Flows ({outgoing.length} out · {incoming.length} in)
            </div>
            <div className="flex flex-col gap-0.5 max-h-24 overflow-y-auto">
              {outgoing.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectConnection(c.id)}
                  className="rpg-btn px-1.5 py-0.5 text-[8px] font-mono text-left flex justify-between gap-1 text-[#fde68a]"
                >
                  <span className="truncate">
                    → {c.targetId}.{c.method}
                  </span>
                  <span className="text-[#94a3b8] shrink-0">{c.signal}</span>
                </button>
              ))}
              {incoming.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectConnection(c.id)}
                  className="rpg-btn px-1.5 py-0.5 text-[8px] font-mono text-left flex justify-between gap-1 text-[#7dd3fc]"
                >
                  <span className="truncate">
                    ← {c.sourceId}.{c.signal}
                  </span>
                  <span className="text-[#94a3b8] shrink-0">{c.method}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rpg-well p-2.5 flex flex-col gap-1.5 text-[9.5px] text-[#c7baaa]">
      <div className="text-[10.5px] text-[#fff5db] font-semibold">Game UI & Signal Flowchart</div>
      <p className="m-0 leading-relaxed text-[9px]">
        Click any screen box or arrow in the flowchart to inspect and edit its DOM parameters,
        emitted signals, and event-driven <code className="text-[#fde68a]">connect()</code> targets.
      </p>
      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[9px] font-rpg-num text-[#ffe9b3]">
        <div className="rpg-panel px-2 py-1">Screens: {graph.screens.length}</div>
        <div className="rpg-panel px-2 py-1">Connections: {graph.connections.length}</div>
      </div>
    </div>
  );
};
