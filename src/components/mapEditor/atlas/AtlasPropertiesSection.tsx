import React, { useEffect, useState } from 'react';
import { Copy, Paintbrush, Trash2 } from 'lucide-react';
import {
  AUTOTILE_SLOT_LABELS,
  AutotileSetDef,
  SPRITE_CATEGORIES,
  SpriteCategory,
  SpriteSheetEntry,
} from '../../../game/atlas';
import { getSpriteDataUrl } from '../../../game/sprites';

interface AtlasPropertiesSectionProps {
  activeCollection?: 'map' | 'game';
  selectedSprite: SpriteSheetEntry | undefined;
  selectedSprites?: SpriteSheetEntry[];
  customSprites: Record<string, string>;
  autotileSets: AutotileSetDef[];
  canDelete: boolean;
  onFocusSprite?: (key: string) => void;
  onRenameSprite: (oldKey: string, newKey: string) => { ok: boolean; error?: string };
  onChangeCategoriesBatch: (keys: string[], category: SpriteCategory) => void;
  onEditPixels: (keys: string[]) => void;
  onDeleteSprites: (keys: string[]) => void;
  onCopyGameSpritesToMap?: (keys: string[]) => void;
}

export const AtlasPropertiesSection: React.FC<AtlasPropertiesSectionProps> = ({
  activeCollection = 'map',
  selectedSprite,
  selectedSprites = [],
  customSprites,
  autotileSets,
  canDelete,
  onFocusSprite,
  onRenameSprite,
  onChangeCategoriesBatch,
  onEditPixels,
  onDeleteSprites,
  onCopyGameSpritesToMap,
}) => {
  const [nameDraft, setNameDraft] = useState(selectedSprite?.key ?? '');
  const [renameError, setRenameError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  const effectiveSelected =
    selectedSprites.length > 0 ? selectedSprites : selectedSprite ? [selectedSprite] : [];
  const effectiveKeys = effectiveSelected.map((s) => s.key);
  const isMulti = effectiveSelected.length > 1;

  useEffect(() => {
    setNameDraft(selectedSprite?.key ?? '');
    setRenameError('');
    setConfirmRemove(false);
  }, [selectedSprite?.key, effectiveSelected.length]);

  if (!selectedSprite) {
    return (
      <div className="rpg-well p-2 text-[9px] text-[#c7baaa]">
        Click a sprite (or drag a box) in the atlas sheet or collection to inspect and edit it.
      </div>
    );
  }

  const assignedSet = selectedSprite.autotileGroup
    ? autotileSets.find((s) => s.id === selectedSprite.autotileGroup)
    : undefined;

  const handleRenameSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const res = onRenameSprite(selectedSprite.key, nameDraft.trim());
    if (!res.ok) {
      setRenameError(res.error ?? 'Could not rename sprite.');
      return;
    }
    setRenameError('');
  };

  return (
    <div className="rpg-well p-2 flex flex-col gap-2 text-[9px]">
      {isMulti ? (
        <div className="flex flex-col gap-1.5 border-b border-[#3b2d22] pb-2">
          <div className="text-[10px] text-[#7dd3fc]">
            {effectiveSelected.length} sprites selected
          </div>
          <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
            {effectiveSelected.map((sp) => {
              const url = customSprites[sp.key] ?? getSpriteDataUrl(sp.key);
              const isFocus = sp.key === selectedSprite.key;
              return (
                <button
                  key={sp.key}
                  type="button"
                  onClick={() => onFocusSprite?.(sp.key)}
                  title={`${sp.key} (${sp.col}, ${sp.row})`}
                  className={`rpg-btn p-0.5 ${isFocus ? 'rpg-btn-active' : ''}`}
                >
                  {url ? (
                    <img src={url} alt={sp.key} className="pixel-img w-5 h-5 object-contain" />
                  ) : (
                    <span className="w-5 h-5 block" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="text-[8px] text-[#c7baaa]">
            Drag any selected sprite to move group, or press arrow keys to nudge.
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
            {(() => {
              const previewUrl =
                customSprites[selectedSprite.key] ?? getSpriteDataUrl(selectedSprite.key);
              return previewUrl ? (
                <img
                  src={previewUrl}
                  alt={selectedSprite.key}
                  className="pixel-img max-w-8 max-h-8 object-contain"
                />
              ) : null;
            })()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] text-[#fff5db] truncate">{selectedSprite.key}</div>
            <div className="text-[8px] text-[#c7baaa] truncate">
              {selectedSprite.w}×{selectedSprite.h} px · Cell ({selectedSprite.col},{' '}
              {selectedSprite.row})
            </div>
            <div className="text-[8px] text-[#e6b85f] truncate">
              Span {selectedSprite.spanCols}×{selectedSprite.spanRows} · ({selectedSprite.x},{' '}
              {selectedSprite.y})
            </div>
          </div>
        </div>
      )}

      {!isMulti && (
        <form onSubmit={handleRenameSubmit} className="flex flex-col gap-1 border-t border-[#3b2d22] pt-1.5">
          <span className="text-[8px] text-[#d4c3a2]">Sprite Name</span>
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => {
                setNameDraft(e.target.value);
                setRenameError('');
              }}
              aria-label="Edit sprite name"
              className="rpg-well flex-1 min-w-0 px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
            />
            <button
              type="submit"
              disabled={!nameDraft.trim() || nameDraft.trim() === selectedSprite.key}
              className="rpg-btn-gold px-2 py-0.5 text-[8px] text-[#fff5db] disabled:opacity-45 shrink-0"
            >
              Rename
            </button>
          </div>
          {renameError && <div className="text-[8px] text-[#f87171]">{renameError}</div>}
        </form>
      )}

      <label className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5">
        <span>{isMulti ? `Category (apply to ${effectiveSelected.length})` : 'Category'}</span>
        <select
          value={selectedSprite.category}
          onChange={(e) =>
            onChangeCategoriesBatch(effectiveKeys, e.target.value as SpriteCategory)
          }
          className="rpg-well px-1 py-0.5 text-[9px] text-[#ffe9b3]"
        >
          {SPRITE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </label>

      {!isMulti && assignedSet && selectedSprite.autotileSlot && (
        <div className="text-[8px] text-[#6ee7b7] bg-[#142923] border border-[#2d6352] px-1.5 py-1">
          3×3 Set: {assignedSet.name} ({AUTOTILE_SLOT_LABELS[selectedSprite.autotileSlot]})
        </div>
      )}

      <div className="grid grid-cols-2 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => onEditPixels(effectiveKeys)}
          className="rpg-btn py-1 px-1.5 text-[8px] inline-flex items-center justify-center gap-1"
        >
          <Paintbrush size={10} />
          Edit{isMulti ? ` (${effectiveSelected.length})` : ' Pixels'}
        </button>
        <button
          type="button"
          disabled={!canDelete}
          onClick={() => setConfirmRemove((v) => !v)}
          className="rpg-btn py-1 px-1.5 text-[8px] inline-flex items-center justify-center gap-1 text-[#fca5a5] disabled:opacity-40"
        >
          <Trash2 size={10} />
          Remove{isMulti ? ` (${effectiveSelected.length})` : ''}
        </button>
      </div>

      {activeCollection === 'game' && onCopyGameSpritesToMap && (
        <button
          type="button"
          onClick={() => onCopyGameSpritesToMap(effectiveKeys)}
          className="rpg-btn py-1 px-1.5 text-[8px] inline-flex items-center justify-center gap-1 text-[#7dd3fc]"
        >
          <Copy size={10} />
          Copy {isMulti ? `${effectiveSelected.length} ` : ''}to Map Collection
        </button>
      )}

      {confirmRemove && (
        <div className="rpg-panel p-1.5 flex items-center justify-between gap-1 text-[8px]">
          <span className="text-[#fca5a5] truncate">
            {isMulti ? `Remove ${effectiveSelected.length} sprites?` : 'Remove sprite?'}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => {
                onDeleteSprites(effectiveKeys);
                setConfirmRemove(false);
              }}
              className="rpg-btn px-1.5 py-0.5 text-[8px] text-[#fca5a5]"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              className="rpg-btn px-1.5 py-0.5 text-[8px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
