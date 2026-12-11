import React from 'react';
import { Save, Trash2, X } from 'lucide-react';
import { InGameMapEntry } from '../../../game/mapStorage';
import { EditorPanel } from '../types';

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
