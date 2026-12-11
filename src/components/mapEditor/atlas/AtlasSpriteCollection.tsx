import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  SPRITE_CATEGORIES,
  SpriteCategory,
  SpriteSheetEntry,
} from '../../../game/atlas';
import { getSpriteDataUrl } from '../../../game/sprites';

interface AtlasSpriteCollectionProps {
  sprites: SpriteSheetEntry[];
  search: string;
  onSearchChange: (val: string) => void;
  selectedSpriteKey: string;
  customSprites: Record<string, string>;
  onSelectSprite: (key: string) => void;
  onCreateSprite: (spec: {
    key: string;
    category: SpriteCategory;
    w: number;
    h: number;
  }) => { ok: boolean; error?: string };
  onDeleteSprite: (key: string) => void;
}

export const AtlasSpriteCollection: React.FC<AtlasSpriteCollectionProps> = ({
  sprites,
  search,
  onSearchChange,
  selectedSpriteKey,
  customSprites,
  onSelectSprite,
  onCreateSprite,
  onDeleteSprite,
}) => {
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newCategory, setNewCategory] = useState<SpriteCategory>('tiles');
  const [newW, setNewW] = useState(32);
  const [newH, setNewH] = useState(32);
  const [createError, setCreateError] = useState('');

  const handleConfirmCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const res = onCreateSprite({
      key: newKey.trim(),
      category: newCategory,
      w: newW,
      h: newH,
    });
    if (!res.ok) {
      setCreateError(res.error ?? 'Could not add sprite.');
      return;
    }
    setNewKey('');
    setCreateError('');
    setCreating(false);
  };

  return (
    <section className="flex flex-col gap-1.5 min-h-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider truncate">
          ATLAS SPRITES
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <span className="font-rpg-num text-[8px] text-[#c7baaa] mr-0.5">
            {sprites.length}
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setCreateError('');
              setCreating((v) => !v);
            }}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
              creating ? 'rpg-btn-active' : ''
            }`}
          >
            <Plus size={10} />
            Add
          </button>
          <button
            type="button"
            disabled={sprites.length <= 1 || !selectedSpriteKey}
            onClick={() => {
              setCreating(false);
              setConfirmDelete((v) => !v);
            }}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 disabled:opacity-40 ${
              confirmDelete ? 'rpg-btn-active' : ''
            }`}
          >
            <Minus size={10} />
            Remove
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleConfirmCreate} className="rpg-well p-1.5 flex flex-col gap-1.5 text-[9px]">
          <input
            type="text"
            value={newKey}
            onChange={(e) => {
              setNewKey(e.target.value);
              setCreateError('');
            }}
            placeholder="new_atlas_sprite"
            aria-label="New atlas sprite key"
            className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as SpriteCategory)}
            className="rpg-well px-1 py-1 text-[9px] text-[#ffe9b3]"
          >
            {SPRITE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-1">
            <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1">
              <span>W</span>
              <input
                type="number"
                min={4}
                max={512}
                value={newW}
                onChange={(e) => setNewW(Math.max(4, Math.min(512, Number(e.target.value) || 32)))}
                className="rpg-well font-rpg-num w-14 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
              />
            </label>
            <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1">
              <span>H</span>
              <input
                type="number"
                min={4}
                max={512}
                value={newH}
                onChange={(e) => setNewH(Math.max(4, Math.min(512, Number(e.target.value) || 32)))}
                className="rpg-well font-rpg-num w-14 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
              />
            </label>
          </div>
          {createError && <div className="text-[8px] text-[#f87171]">{createError}</div>}
          <div className="grid grid-cols-2 gap-1">
            <button type="submit" className="rpg-btn-gold py-1 text-[8px] text-[#fff5db]">
              Add
            </button>
            <button type="button" onClick={() => setCreating(false)} className="rpg-btn py-1 text-[8px]">
              Cancel
            </button>
          </div>
        </form>
      )}

      {confirmDelete && selectedSpriteKey && (
        <div className="rpg-well p-1.5 flex items-center justify-between gap-1 text-[8px] border border-[#f87171]/60">
          <span className="truncate text-[#fca5a5]">Remove "{selectedSpriteKey}"?</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => {
                onDeleteSprite(selectedSpriteKey);
                setConfirmDelete(false);
              }}
              className="rpg-btn px-1.5 py-0.5 text-[8px] text-[#fca5a5]"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rpg-btn px-1.5 py-0.5 text-[8px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Filter atlas sprites"
          aria-label="Filter atlas sprites"
          className="rpg-well w-full px-1.5 py-1 text-[9px]"
        />
        <div className="max-h-60 min-h-28 overflow-y-auto flex flex-col gap-1 pr-0.5">
          {sprites
            .filter((sprite) =>
              `${sprite.key} ${sprite.category} ${sprite.autotileGroup ?? ''}`
                .toLowerCase()
                .includes(search.toLowerCase())
            )
            .map((sprite) => {
              const thumbUrl = customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key);
              return (
                <button
                  key={sprite.key}
                  type="button"
                  onClick={() => {
                    onSelectSprite(sprite.key);
                    setConfirmDelete(false);
                  }}
                  aria-pressed={selectedSpriteKey === sprite.key}
                  className={`rpg-btn min-w-0 px-1.5 py-1 flex items-center gap-1.5 text-left shrink-0 ${
                    selectedSpriteKey === sprite.key ? 'rpg-btn-active' : ''
                  }`}
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt=""
                      className="pixel-img w-6 h-6 shrink-0 object-contain"
                    />
                  ) : (
                    <span className="w-6 h-6 shrink-0" aria-hidden="true" />
                  )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[8px]">{sprite.key}</span>
                  <span className="block truncate text-[7px] text-[#c7baaa]">
                    ({sprite.col},{sprite.row}) · {sprite.w}×{sprite.h}
                  </span>
                </span>
                {sprite.autotileGroup && (
                  <span className="text-[7px] text-[#6ee7b7] shrink-0">3×3</span>
                )}
                </button>
              );
            })}
        </div>
      </div>
    </section>
  );
};
