import React, { useMemo, useState } from 'react';
import { CheckSquare, Copy, Minus, Plus, Square } from 'lucide-react';
import { SPRITE_CATEGORIES, SpriteCategory } from '../../../game/atlas';
import { getSpriteDataUrl } from '../../../game/sprites';
import { SpriteCollectionEntry } from './utils';

interface PaintSpriteCollectionProps {
  editGame?: boolean;
  activeCollection: 'map' | 'game';
  mapSpriteCount: number;
  gameSpriteCount: number;
  onSelectCollection: (collection: 'map' | 'game') => void;
  sprites: SpriteCollectionEntry[];
  search: string;
  onSearchChange: (val: string) => void;
  selectedSpriteKey: string;
  selectedSpriteKeys: string[];
  customSprites: Record<string, string>;
  onSelectSprite: (key: string, opts?: { toggle?: boolean; range?: boolean; orderedKeys?: string[] }) => void;
  onSetSelectedSpriteKeys: (keys: string[], activeKey?: string) => void;
  onCreateSprite: (spec: {
    key: string;
    category: SpriteCategory;
    w: number;
    h: number;
  }) => { ok: boolean; error?: string };
  onDeleteSprites: (keys: string[]) => void;
  onCopyGameSpritesToMap?: (keys: string[]) => void;
}

export const PaintSpriteCollection: React.FC<PaintSpriteCollectionProps> = ({
  editGame = false,
  activeCollection,
  mapSpriteCount,
  gameSpriteCount,
  onSelectCollection,
  sprites,
  search,
  onSearchChange,
  selectedSpriteKey,
  selectedSpriteKeys,
  customSprites,
  onSelectSprite,
  onSetSelectedSpriteKeys,
  onCreateSprite,
  onDeleteSprites,
  onCopyGameSpritesToMap,
}) => {
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [newKey, setNewKey] = useState('');
  const [newCategory, setNewCategory] = useState<SpriteCategory>(
    activeCollection === 'game' ? 'ui' : 'tiles'
  );
  const [newW, setNewW] = useState(32);
  const [newH, setNewH] = useState(32);
  const [createError, setCreateError] = useState('');

  const availableCategories = useMemo(
    () => Array.from(new Set(sprites.map((s) => s.category))),
    [sprites]
  );

  const filteredSprites = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sprites.filter((sprite) => {
      if (categoryFilter !== 'all' && sprite.category !== categoryFilter) return false;
      if (!q) return true;
      return `${sprite.key} ${sprite.category}`.toLowerCase().includes(q);
    });
  }, [sprites, search, categoryFilter]);

  const orderedFilteredKeys = useMemo(() => filteredSprites.map((s) => s.key), [filteredSprites]);
  const selectedSet = useMemo(() => new Set(selectedSpriteKeys), [selectedSpriteKeys]);
  const effectiveSelectedKeys =
    selectedSpriteKeys.length > 0
      ? selectedSpriteKeys
      : selectedSpriteKey
        ? [selectedSpriteKey]
        : [];

  const handleConfirmCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const res = onCreateSprite({
      key: newKey.trim(),
      category: newCategory,
      w: newW,
      h: newH,
    });
    if (!res.ok) {
      setCreateError(res.error ?? 'Could not create sprite.');
      return;
    }
    setCreateError('');
    setNewKey('');
    setCreating(false);
  };

  return (
    <section className="flex flex-col gap-1.5 min-h-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider truncate">
          SPRITE COLLECTION
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <span className="font-rpg-num text-[8px] text-[#c7baaa] mr-0.5">
            {effectiveSelectedKeys.length > 1
              ? `${effectiveSelectedKeys.length}/${sprites.length}`
              : sprites.length}
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setCreateError('');
              setCreating((v) => !v);
            }}
            aria-label="Create new sprite"
            title="Create new sprite in collection"
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
              creating ? 'rpg-btn-active' : ''
            }`}
          >
            <Plus size={10} />
            New
          </button>
          <button
            type="button"
            disabled={sprites.length <= effectiveSelectedKeys.length || effectiveSelectedKeys.length === 0}
            onClick={() => {
              setCreating(false);
              setConfirmDelete((v) => !v);
            }}
            aria-label="Delete selected sprite"
            title="Delete selected sprite(s) from collection"
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 disabled:opacity-40 ${
              confirmDelete ? 'rpg-btn-active' : ''
            }`}
          >
            <Minus size={10} />
            Del{effectiveSelectedKeys.length > 1 ? ` (${effectiveSelectedKeys.length})` : ''}
          </button>
        </div>
      </div>

      {/* Collection Switcher: Map Sprites vs Game Sprites */}
      {editGame && (
        <div className="grid grid-cols-2 gap-1 text-[8px]">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              onSelectCollection('map');
            }}
            className={`rpg-btn py-1 px-1.5 truncate ${
              activeCollection === 'map' ? 'rpg-btn-active text-[#ffe9b3]' : 'text-[#c7baaa]'
            }`}
          >
            Map ({mapSpriteCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              onSelectCollection('game');
            }}
            className={`rpg-btn py-1 px-1.5 truncate ${
              activeCollection === 'game' ? 'rpg-btn-active text-[#7dd3fc]' : 'text-[#c7baaa]'
            }`}
          >
            Game ({gameSpriteCount})
          </button>
        </div>
      )}

      {creating && (
        <form onSubmit={handleConfirmCreate} className="rpg-well p-1.5 flex flex-col gap-1.5 text-[9px]">
          <div className="text-[8px] uppercase tracking-wider text-[#b7d68b]">
            New Sprite Entry ({activeCollection})
          </div>
          <input
            type="text"
            value={newKey}
            onChange={(e) => {
              setNewKey(e.target.value);
              setCreateError('');
            }}
            placeholder="sprite_key_name"
            aria-label="New sprite key"
            className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as SpriteCategory)}
            aria-label="New sprite category"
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
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rpg-btn py-1 text-[8px]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {confirmDelete && effectiveSelectedKeys.length > 0 && (
        <div className="rpg-well p-1.5 flex items-center justify-between gap-1.5 text-[8px] border border-[#f87171]/60">
          <span className="truncate text-[#fca5a5]">
            {effectiveSelectedKeys.length > 1
              ? `Delete ${effectiveSelectedKeys.length} selected sprites?`
              : `Delete "${effectiveSelectedKeys[0]}"?`}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDeleteSprites(effectiveSelectedKeys);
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
        <div className="flex items-center gap-1">
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Filter sprites"
            aria-label="Filter sprites"
            className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px]"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter category"
            className="rpg-well px-1 py-1 text-[8px] text-[#ffe9b3] max-w-22 shrink-0"
          >
            <option value="all">all</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-1 text-[8px] text-[#c7baaa]">
          <span>Click focus · Shift/Ctrl multi-select</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (orderedFilteredKeys.length > 0) {
                  onSetSelectedSpriteKeys(orderedFilteredKeys, orderedFilteredKeys[0]);
                }
              }}
              className="rpg-btn px-1.5 py-0.5 text-[7px]"
              title="Select all visible sprites"
            >
              All ({orderedFilteredKeys.length})
            </button>
            {effectiveSelectedKeys.length > 1 && (
              <button
                type="button"
                onClick={() => onSetSelectedSpriteKeys([selectedSpriteKey], selectedSpriteKey)}
                className="rpg-btn px-1.5 py-0.5 text-[7px]"
                title="Collapse to active sprite only"
              >
                Single
              </button>
            )}
          </div>
        </div>

        {activeCollection === 'game' && onCopyGameSpritesToMap && effectiveSelectedKeys.length > 0 && (
          <button
            type="button"
            onClick={() => onCopyGameSpritesToMap(effectiveSelectedKeys)}
            className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 text-[#7dd3fc]"
          >
            <Copy size={10} />
            Copy {effectiveSelectedKeys.length > 1 ? `${effectiveSelectedKeys.length} ` : ''}to Map Collection
          </button>
        )}

        <div className="max-h-60 min-h-28 overflow-y-auto flex flex-col gap-1 pr-0.5">
          {filteredSprites.map((sprite) => {
            const edited = Boolean(customSprites[sprite.key]);
            const thumbUrl = customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key);
            const isPrimary = selectedSpriteKey === sprite.key;
            const isChecked = selectedSet.has(sprite.key) || isPrimary;
            return (
              <div
                key={sprite.key}
                className={`rpg-btn min-w-0 px-1.5 py-1 flex items-center gap-1 text-left shrink-0 ${
                  isPrimary
                    ? 'rpg-btn-active'
                    : isChecked
                      ? 'border border-[#38bdf8]/70 bg-[#15283a]/60'
                      : ''
                }`}
              >
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectSprite(sprite.key, {
                      toggle: true,
                      orderedKeys: orderedFilteredKeys,
                    });
                    setConfirmDelete(false);
                  }}
                  aria-label={`Toggle ${sprite.key} selection`}
                  className="p-0.5 shrink-0 text-[#7dd3fc] hover:text-[#bae6fd]"
                >
                  {isChecked ? <CheckSquare size={12} /> : <Square size={12} />}
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    onSelectSprite(sprite.key, {
                      toggle: event.ctrlKey || event.metaKey,
                      range: event.shiftKey,
                      orderedKeys: orderedFilteredKeys,
                    });
                    setConfirmDelete(false);
                  }}
                  aria-pressed={isChecked}
                  title={`${sprite.key} (${sprite.w} × ${sprite.h})`}
                  className="min-w-0 flex-1 flex items-center gap-1.5 text-left"
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt=""
                      className="pixel-img w-7 h-7 shrink-0 object-contain"
                    />
                  ) : (
                    <span className="w-7 h-7 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[8px]">{sprite.key}</span>
                    <span className="block truncate text-[7px] text-[#c7baaa]">
                      {sprite.category} · {sprite.w}×{sprite.h}
                    </span>
                  </span>
                  {edited && (
                    <span
                      title="Edited or custom in this map"
                      className="w-2 h-2 rounded-full bg-[#f4d35e] shrink-0"
                    />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
