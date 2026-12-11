import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { MapPath } from '../../../game/constants';

interface PathLayersBoxProps {
  paths: MapPath[];
  selectedPathId: string | null;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectPath: (path: MapPath) => void;
  onTogglePathVisibility: (pathId: string) => void;
  onRenamePath: (pathId: string, name: string) => void;
  onCreatePath: () => void;
  onDeletePath: (pathId: string) => void;
}

export const PathLayersBox: React.FC<PathLayersBoxProps> = ({
  paths,
  selectedPathId,
  eyeIconUrl,
  layersIconUrl,
  onSelectPath,
  onTogglePathVisibility,
  onRenamePath,
  onCreatePath,
  onDeletePath,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const commitRename = (pathId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenamePath(pathId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
          <span>LAYERS</span>
        </div>
        <button
          type="button"
          onClick={onCreatePath}
          title="Add a new path"
          className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
        >
          <Plus size={10} />
          <span>New</span>
        </button>
      </div>

      <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
        {paths.length === 0 ? (
          <div className="rpg-well p-2 text-center text-[8px] text-[#c7baaa]">
            No paths on map. Click New or use Add point to create one.
          </div>
        ) : (
          paths.map((path) => {
            const visible = path.visible !== false;
            const active = selectedPathId === path.id;
            const isEditing = editingId === path.id;
            return (
              <div
                key={path.id}
                className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(path.id, path.name);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onBlur={() => commitRename(path.id, path.name)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      aria-label={`Rename ${path.name} path`}
                      className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                    />
                    <button
                      type="submit"
                      aria-label="Confirm path name"
                      className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                    >
                      <Check size={10} />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectPath(path)}
                    onDoubleClick={() => {
                      setEditingId(path.id);
                      setEditDraft(path.name);
                    }}
                    aria-pressed={active}
                    title="Click to select, double-click to rename"
                    className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
                      visible ? '' : 'opacity-55'
                    } ${active ? 'rpg-btn-active' : ''}`}
                  >
                    <span className="truncate">{path.name}</span>
                    <span className="font-rpg-num text-[8px] text-[#c7baaa] shrink-0">
                      {path.points.length} pts{path.closed ? ' · loop' : ''}
                    </span>
                  </button>
                )}
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(path.id);
                      setEditDraft(path.name);
                    }}
                    aria-label={`Rename ${path.name}`}
                    title={`Rename ${path.name}`}
                    className="rpg-btn w-6 h-7 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                  >
                    <Pencil size={10} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onTogglePathVisibility(path.id)}
                  aria-label={`${visible ? 'Hide' : 'Show'} ${path.name} path`}
                  aria-pressed={visible}
                  className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0"
                >
                  {eyeIconUrl && (
                    <img
                      src={eyeIconUrl}
                      alt=""
                      className={`pixel-img w-3.5 h-3.5 ${visible ? '' : 'grayscale opacity-50'}`}
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePath(path.id)}
                  aria-label={`Delete ${path.name}`}
                  title={`Delete ${path.name}`}
                  className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
