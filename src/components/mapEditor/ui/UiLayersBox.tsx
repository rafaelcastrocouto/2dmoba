import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  MAP_EDITOR_UI_SCREEN_ID,
  UiScreenCategory,
  UiScreenNodeDef,
  UiSignalConnection,
} from '../../../game/uiFlow';
import { CATEGORY_THEME } from './UiFlowViewport';

interface UiLayersBoxProps {
  screens: UiScreenNodeDef[];
  connections: UiSignalConnection[];
  selectedScreenId: string | null;
  editingScreenId: string | null;
  layersIconUrl: string;
  editGame?: boolean;
  onSelectScreen: (screenId: string) => void;
  onEditScreen: (screenId: string) => void;
  onToggleScreenVisible: (screenId: string) => void;
  onCreateScreen: (label: string, category: UiScreenCategory) => void;
  onDeleteScreen: (screenId: string) => void;
}

export const UiLayersBox: React.FC<UiLayersBoxProps> = ({
  screens,
  connections,
  selectedScreenId,
  editingScreenId,
  layersIconUrl,
  editGame = false,
  onSelectScreen,
  onEditScreen,
  onToggleScreenVisible,
  onCreateScreen,
  onDeleteScreen,
}) => {
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] = useState<UiScreenCategory>('modal');

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    onCreateScreen(trimmed, newCategory);
    setNewLabel('');
    setCreating(false);
  };

  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
          <span>UI SCREENS ({screens.length})</span>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="rpg-btn px-1.5 py-0.5 text-[8.5px] inline-flex items-center gap-0.5 text-[#bbf7d0]"
        >
          <Plus size={10} />
          Screen
        </button>
      </div>

      {creating && (
        <form onSubmit={handleSubmitCreate} className="rpg-well p-1.5 flex flex-col gap-1.5">
          <input
            type="text"
            placeholder="Screen / Modal label"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            autoFocus
            className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <div className="flex items-center gap-1">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as UiScreenCategory)}
              className="rpg-well flex-1 px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            >
              <option value="menu">menu</option>
              <option value="gameplay">gameplay</option>
              <option value="modal">modal</option>
              <option value="panel">panel</option>
              <option value="editor">editor</option>
            </select>
            <button type="submit" className="rpg-btn px-2 py-0.5 text-[8.5px] text-[#bbf7d0]">
              Add
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rpg-btn px-2 py-0.5 text-[8.5px]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rpg-well p-1 flex flex-col gap-1 max-h-56 overflow-y-auto">
        {screens.map((screen) => {
          const isSelected = selectedScreenId === screen.id;
          const theme = CATEGORY_THEME[screen.category] ?? CATEGORY_THEME.panel;
          const outCount = connections.filter((c) => c.sourceId === screen.id).length;
          const inCount = connections.filter((c) => c.targetId === screen.id).length;
          const isLockedBridgeHub = !editGame && screen.id === MAP_EDITOR_UI_SCREEN_ID;

          return (
            <div
              key={screen.id}
              onClick={() => onSelectScreen(screen.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectScreen(screen.id);
                }
              }}
              className={`rpg-btn px-1.5 py-1 flex items-center justify-between gap-1.5 text-left ${
                isSelected ? 'rpg-btn-active' : ''
              } ${screen.visible === false ? 'opacity-55' : ''}`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleScreenVisible(screen.id);
                  }}
                  title={screen.visible === false ? 'Show screen in diagram' : 'Hide screen from diagram'}
                  className="p-0.5 text-[#d4c3a2] hover:text-[#ffe9b3] shrink-0"
                >
                  {screen.visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: theme.border }}
                />
                <div className="min-w-0">
                  <div className="text-[9.5px] text-[#fff5db] truncate">{screen.label}</div>
                  <div className="text-[7.5px] text-[#94a3b8] font-mono truncate">
                    {isLockedBridgeHub ? 'HUB bridge' : theme.label} · {inCount} in / {outCount} out
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {isLockedBridgeHub ? (
                  <span
                    title="Enable Edit Game in Map Settings to edit Map Editor screen DOM"
                    className="px-1.5 py-0.5 text-[7.5px] font-mono text-[#c084fc] border border-[#7e22ce]/60 rounded shrink-0"
                  >
                    HUB
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditScreen(screen.id);
                    }}
                    title={`Edit ${screen.label} DOM elements`}
                    className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 shrink-0 ${
                      editingScreenId === screen.id ? 'rpg-btn-gold' : 'text-[#ffe9b3]'
                    }`}
                  >
                    <Pencil size={9} />
                    <span>Edit</span>
                  </button>
                )}
                {!isLockedBridgeHub && screens.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteScreen(screen.id);
                    }}
                    title={`Delete ${screen.label}`}
                    className="p-0.5 text-[#9ca3af] hover:text-[#fca5a5] shrink-0"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
