import React from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { InGameMapEntry } from '../../game/mapStorage';
import { ActionRow, EditorPanel } from './types';

export const DEFAULT_ACTION_ROWS: ActionRow[] = [
  { event: 'Map starts', condition: 'Always', action: 'Show message' },
];

export const ACTION_FIELDS = [
  ['Event', 'event', ['Map starts', 'Unit enters region', 'Timer expires', 'Unit dies']],
  [
    'Condition',
    'condition',
    ['Always', 'Unit belongs to team', 'Region is occupied', 'Timer is active'],
  ],
  ['Action', 'action', ['Show message', 'Create unit', 'Play sound', 'Set variable']],
] as const;

interface EditorPanelModalProps {
  editorPanel: EditorPanel;
  currentMapId: string;
  inGameMaps: InGameMapEntry[];
  saveMapName: string;
  saveMapError: string;
  actionRows: ActionRow[];
  onClose: () => void;
  onLoadInGameMap: (entry: InGameMapEntry) => void;
  onDeleteInGameMap: (mapId: string, mapName: string) => void;
  onSaveMapNameChange: (name: string) => void;
  onConfirmSaveInGame: (event?: React.FormEvent) => void;
  onActionRowsChange: React.Dispatch<React.SetStateAction<ActionRow[]>>;
}

export const EditorPanelModal: React.FC<EditorPanelModalProps> = ({
  editorPanel,
  currentMapId,
  inGameMaps,
  saveMapName,
  saveMapError,
  actionRows,
  onClose,
  onLoadInGameMap,
  onDeleteInGameMap,
  onSaveMapNameChange,
  onConfirmSaveInGame,
  onActionRowsChange,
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
            {editorPanel === 'actions'
              ? 'ACTION EDITOR'
              : editorPanel === 'openMap'
                ? 'OPEN IN-GAME MAP'
                : 'SAVE MAP IN-GAME'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            data-gamepad-back="true"
            data-gamepad-default={editorPanel === 'actions' ? 'true' : undefined}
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

        {editorPanel === 'actions' && (
          <div className="flex flex-col gap-2">
            <div className="text-[8px] text-[#c7baaa]">
              Trigger prototype — these rules are visual mockups and are not connected to gameplay
              yet.
            </div>
            {actionRows.map((row, index) => (
              <div
                key={index}
                className="rpg-well p-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_30px] items-end"
              >
                {ACTION_FIELDS.map(([label, property, options]) => (
                  <label key={property} className="text-[8px] text-[#ffe9b3] flex flex-col gap-1">
                    {label}
                    <select
                      value={row[property]}
                      onChange={(event) =>
                        onActionRowsChange((current) =>
                          current.map((item, rowIndex) =>
                            rowIndex === index ? { ...item, [property]: event.target.value } : item
                          )
                        )
                      }
                      className="rpg-well p-1 text-[8px]"
                    >
                      {options.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onActionRowsChange((current) =>
                      current.filter((_, rowIndex) => rowIndex !== index)
                    )
                  }
                  aria-label="Remove trigger row"
                  disabled={actionRows.length === 1}
                  className="rpg-btn w-7 h-7 flex items-center justify-center disabled:opacity-40"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onActionRowsChange((current) => [
                  ...current,
                  {
                    event: 'Map starts',
                    condition: 'Always',
                    action: 'Show message',
                  },
                ])
              }
              className="rpg-btn self-start px-2 py-1.5 text-[9px] inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add trigger
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
