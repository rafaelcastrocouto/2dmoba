import React, { useState } from 'react';
import { Check, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { CustomTileLayerDef, decodeCustomLayerTiles } from '../../../game/constants';

interface TilesLayersBoxProps {
  selectedTileLayerId: string;
  grassLabel: string;
  laneLabel: string;
  grassVisible: boolean;
  laneVisible: boolean;
  laneDeleted?: boolean;
  grassBlocks: boolean;
  laneBlocks: boolean;
  grassPatternLabel: string;
  laneTileCount: number;
  lanePatternLabel: string;
  customTileLayers: CustomTileLayerDef[];
  customLayerTiles: Record<string, string[]>;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectTileLayer: (layerId: string) => void;
  onToggleTileLayerVisibility: (layerId: string) => void;
  onCreateTileLayer: (name: string) => void;
  onRenameTileLayer: (layerId: string, name: string) => void;
  onDeleteCustomTileLayer: (layerId: string) => void;
}

export const TilesLayersBox: React.FC<TilesLayersBoxProps> = ({
  selectedTileLayerId,
  grassLabel,
  laneLabel,
  grassVisible,
  laneVisible,
  laneDeleted = false,
  grassBlocks,
  laneBlocks,
  grassPatternLabel,
  laneTileCount,
  lanePatternLabel,
  customTileLayers,
  customLayerTiles,
  eyeIconUrl,
  layersIconUrl,
  onSelectTileLayer,
  onToggleTileLayerVisibility,
  onCreateTileLayer,
  onRenameTileLayer,
  onDeleteCustomTileLayer,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newName.trim() || `Tile Layer ${customTileLayers.length + 1}`;
    onCreateTileLayer(label);
    setNewName('');
    setCreating(false);
  };

  const commitRename = (layerId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameTileLayer(layerId, trimmed);
    }
    setEditingId(null);
  };

  const renderLayerRow = (params: {
    id: string;
    label: string;
    meta: string;
    visible: boolean;
    blocks: boolean;
    deletable?: boolean;
  }) => {
    const { id, label, meta, visible, blocks, deletable } = params;
    const active = selectedTileLayerId === id;
    const isEditing = editingId === id;

    return (
      <div
        key={id}
        className={`flex items-center gap-1 ${active ? 'ring-1 ring-[#e6b85f]' : ''}`}
      >
        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitRename(id, label);
            }}
            className="flex-1 min-w-0 flex items-center gap-1"
          >
            <input
              type="text"
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onBlur={() => commitRename(id, label)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setEditingId(null);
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
            onClick={() => onSelectTileLayer(id)}
            onDoubleClick={() => {
              setEditingId(id);
              setEditDraft(label);
            }}
            aria-pressed={active}
            title="Click to select, double-click to rename"
            className={`rpg-btn px-2 py-1 text-[9px] flex-1 min-w-0 flex items-center justify-between gap-1.5 ${
              visible ? '' : 'opacity-55'
            } ${active ? 'rpg-btn-active' : ''}`}
          >
            <span className="truncate flex items-center gap-1">
              {blocks && (
                <ShieldAlert
                  size={10}
                  className="text-[#f87171] shrink-0"
                  aria-label="Blocks pathfinding"
                />
              )}
              <span className="truncate">{label}</span>
            </span>
            <span className="font-rpg-num text-[8px] text-[#c7baaa] shrink-0">{meta}</span>
          </button>
        )}
        {!isEditing && (
          <button
            type="button"
            onClick={() => {
              setEditingId(id);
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
          onClick={() => onToggleTileLayerVisibility(id)}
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
        {deletable && (
          <button
            type="button"
            onClick={() => onDeleteCustomTileLayer(id)}
            aria-label={`Delete ${label} layer`}
            title={`Delete ${label}`}
            className="rpg-btn w-7 h-7 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
          >
            <Trash2 size={11} />
          </button>
        )}
      </div>
    );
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
          onClick={() => setCreating((v) => !v)}
          title="Add a new tile layer"
          className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
            creating ? 'rpg-btn-active' : ''
          }`}
        >
          <Plus size={10} />
          <span>New</span>
        </button>
      </div>

      {creating && (
        <form onSubmit={handleSubmit} className="rpg-well p-1.5 flex items-center gap-1">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`Tile Layer ${customTileLayers.length + 1}`}
            aria-label="New tile layer name"
            className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <button type="submit" className="rpg-btn-gold px-2 py-1 text-[8px] text-[#fff5db] shrink-0">
            Add
          </button>
        </form>
      )}

      <div className="flex flex-col gap-1">
        {[...customTileLayers].reverse().map((layer) =>
          renderLayerRow({
            id: layer.id,
            label: layer.name,
            meta: `${(customLayerTiles[layer.id] ?? decodeCustomLayerTiles(layer.tiles)).length} · ${
              layer.pattern === 'autotile' ? '3×3' : layer.procedural ? layer.pattern : 'fixed'
            }`,
            visible: layer.visible !== false,
            blocks: Boolean(layer.blocksPathfinding),
            deletable: true,
          })
        )}
        {!laneDeleted &&
          renderLayerRow({
            id: 'lane',
            label: laneLabel,
            meta: `${laneTileCount} · ${lanePatternLabel}`,
            visible: laneVisible,
            blocks: laneBlocks,
            deletable: true,
          })}
        {renderLayerRow({
          id: 'grass',
          label: grassLabel,
          meta: grassPatternLabel,
          visible: grassVisible,
          blocks: grassBlocks,
        })}
      </div>
    </section>
  );
};
