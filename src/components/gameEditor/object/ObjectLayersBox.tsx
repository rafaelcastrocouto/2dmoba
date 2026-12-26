import React, { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import { ObjectLayerKey, UnitTab } from '../types';

interface ObjectLayersBoxProps {
  activeUnitTab: UnitTab;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  layerLabels?: Partial<Record<ObjectLayerKey, string>>;
  counts: Record<ObjectLayerKey, number>;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectObjectLayer: (key: ObjectLayerKey) => void;
  onToggleObjectLayer: (key: ObjectLayerKey) => void;
  onRenameObjectLayer: (key: ObjectLayerKey, name: string) => void;
}

const OBJECT_LAYER_DEFS: Array<{ key: ObjectLayerKey; label: string }> = [
  { key: 'props', label: 'Props' },
  { key: 'debris', label: 'Debris' },
  { key: 'heroes', label: 'Heroes' },
  { key: 'minions', label: 'Minions' },
  { key: 'neutrals', label: 'Neutrals' },
  { key: 'buildings', label: 'Buildings' },
];

export const ObjectLayersBox: React.FC<ObjectLayersBoxProps> = ({
  activeUnitTab,
  objectLayersVisible,
  layerLabels,
  counts,
  eyeIconUrl,
  layersIconUrl,
  onSelectObjectLayer,
  onToggleObjectLayer,
  onRenameObjectLayer,
}) => {
  const [editingKey, setEditingKey] = useState<ObjectLayerKey | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const commitRename = (key: ObjectLayerKey, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameObjectLayer(key, trimmed);
    }
    setEditingKey(null);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
        {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span>LAYERS</span>
      </div>
      <div className="flex flex-col gap-1">
        {OBJECT_LAYER_DEFS.map(({ key, label: defaultLabel }) => {
          const label = layerLabels?.[key]?.trim() || defaultLabel;
          const visible = objectLayersVisible[key];
          const active = activeUnitTab === key;
          const isEditing = editingKey === key;
          return (
            <div
              key={key}
              className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitRename(key, label);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onBlur={() => commitRename(key, label)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingKey(null);
                      }
                    }}
                    autoFocus
                    aria-label={`Rename ${label} layer`}
                    className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
                  />
                  <button
                    type="submit"
                    aria-label="Confirm layer name"
                    className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                  >
                    <Check size={10} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectObjectLayer(key)}
                  onDoubleClick={() => {
                    setEditingKey(key);
                    setEditDraft(label);
                  }}
                  aria-pressed={active}
                  title="Click to select, double-click to rename"
                  className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-2 ${
                    visible ? '' : 'opacity-55'
                  } ${active ? 'rpg-btn-active' : ''}`}
                >
                  <span className="truncate">{label}</span>
                  <span className="font-rpg-num text-[9px] text-[#c7baaa] shrink-0">
                    {counts[key]}
                  </span>
                </button>
              )}
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingKey(key);
                    setEditDraft(label);
                  }}
                  aria-label={`Rename ${label} layer`}
                  title={`Rename ${label}`}
                  className="rpg-btn w-6 h-7 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                >
                  <Pencil size={10} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleObjectLayer(key)}
                aria-label={`${visible ? 'Hide' : 'Show'} ${label} layer`}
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
            </div>
          );
        })}
      </div>
    </section>
  );
};
