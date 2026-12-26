import React, { useMemo, useState } from 'react';
import { Check, CheckSquare, Search, Square } from 'lucide-react';
import type { SpriteSheetEntry } from '../../../app/atlas';
import {
  getGameSpriteEntries,
  getGameDefaultSpriteEntries,
  getParticleSpriteEntries,
  getSpriteDataUrl,
} from '../../../app/sprites';

export type SpritePickerCollectionFilter = 'all' | 'map' | 'game' | 'particle';

export interface SpritePickerControlProps {
  sprites?: SpriteSheetEntry[];
  mapSprites?: SpriteSheetEntry[];
  gameSprites?: SpriteSheetEntry[];
  customSprites?: Record<string, string>;
  tileSpriteUrls?: Record<string, string>;
  selectedKey?: string;
  selectedKeys?: string[];
  multiSelect?: boolean;
  onSelectSingle?: (key: string) => void;
  onChangeSelectedKeys?: (keys: string[]) => void;
  onCommitMulti?: (keys: string[]) => void;
  commitLabel?: (count: number) => string;
  allowEmpty?: boolean;
  emptyLabel?: string;
  maxHeightClass?: string;
  columns?: 4 | 5 | 6;
  excludeKeys?: string[];
  compact?: boolean;
  editGame?: boolean;
  defaultCollectionFilter?: SpritePickerCollectionFilter;
}

interface TaggedSpriteEntry {
  entry: SpriteSheetEntry;
  collection: 'map' | 'game' | 'particle';
}

export const SpritePickerControl: React.FC<SpritePickerControlProps> = ({
  sprites,
  mapSprites,
  gameSprites,
  customSprites,
  tileSpriteUrls,
  selectedKey = '',
  selectedKeys = [],
  multiSelect = false,
  onSelectSingle,
  onChangeSelectedKeys,
  onCommitMulti,
  commitLabel = (count) => `Apply (${count})`,
  allowEmpty = false,
  emptyLabel = '(none)',
  maxHeightClass = 'max-h-40',
  columns = 5,
  excludeKeys,
  compact = false,
  editGame = false,
  defaultCollectionFilter = 'all',
}) => {
  const [search, setSearch] = useState('');
  const [collectionFilter, setCollectionFilter] = useState<SpritePickerCollectionFilter>(
    defaultCollectionFilter
  );

  const taggedSprites = useMemo<TaggedSpriteEntry[]>(() => {
    const resolvedGame = editGame ? (gameSprites ?? getGameSpriteEntries()) : [];
    const particleEntries = getParticleSpriteEntries();
    const particleKeySet = new Set(particleEntries.map((p) => p.key));
    const gameKeySet = new Set(getGameSpriteEntries().map((g) => g.key));
    const mapDefaultKeySet = new Set(getGameDefaultSpriteEntries().map((m) => m.key));
    const excluded = excludeKeys ? new Set(excludeKeys) : null;

    const seen = new Set<string>();
    const out: TaggedSpriteEntry[] = [];

    if (sprites && sprites.length > 0 && !mapSprites) {
      for (const sp of sprites) {
        if (seen.has(sp.key) || excluded?.has(sp.key)) continue;
        if (particleKeySet.has(sp.key)) {
          seen.add(sp.key);
          out.push({ entry: sp, collection: 'particle' });
          continue;
        }
        const isGameSprite =
          !mapDefaultKeySet.has(sp.key) && (gameKeySet.has(sp.key) || sp.category === 'ui');
        if (!editGame && isGameSprite) continue;
        seen.add(sp.key);
        out.push({
          entry: sp,
          collection: isGameSprite ? 'game' : 'map',
        });
      }
      if (editGame) {
        for (const gs of resolvedGame) {
          if (seen.has(gs.key) || excluded?.has(gs.key)) continue;
          seen.add(gs.key);
          out.push({ entry: gs, collection: 'game' });
        }
      }
      for (const ps of particleEntries) {
        if (seen.has(ps.key) || excluded?.has(ps.key)) continue;
        seen.add(ps.key);
        out.push({ entry: ps, collection: 'particle' });
      }
      return out;
    }

    const resolvedMap = mapSprites ?? getGameDefaultSpriteEntries();
    for (const ms of resolvedMap) {
      if (seen.has(ms.key) || excluded?.has(ms.key)) continue;
      seen.add(ms.key);
      out.push({
        entry: ms,
        collection: particleKeySet.has(ms.key) ? 'particle' : 'map',
      });
    }
    if (editGame) {
      for (const gs of resolvedGame) {
        if (seen.has(gs.key) || excluded?.has(gs.key)) continue;
        seen.add(gs.key);
        out.push({ entry: gs, collection: 'game' });
      }
    }
    for (const ps of particleEntries) {
      if (seen.has(ps.key) || excluded?.has(ps.key)) continue;
      seen.add(ps.key);
      out.push({ entry: ps, collection: 'particle' });
    }
    return out;
  }, [sprites, mapSprites, gameSprites, excludeKeys, editGame]);

  const counts = useMemo(() => {
    let map = 0;
    let game = 0;
    let particle = 0;
    for (const item of taggedSprites) {
      if (item.collection === 'game') game++;
      else if (item.collection === 'particle') particle++;
      else map++;
    }
    return { all: taggedSprites.length, map, game, particle };
  }, [taggedSprites]);

  const effectiveFilter =
    !editGame && collectionFilter === 'game' ? 'all' : collectionFilter;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return taggedSprites.filter((item) => {
      if (effectiveFilter !== 'all' && item.collection !== effectiveFilter) return false;
      if (!q) return true;
      return `${item.entry.key} ${item.entry.category ?? ''} ${item.collection}`
        .toLowerCase()
        .includes(q);
    });
  }, [taggedSprites, effectiveFilter, search]);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const getThumbUrl = (key: string) =>
    customSprites?.[key] ?? tileSpriteUrls?.[key] ?? getSpriteDataUrl(key);

  const toggleMultiKey = (key: string) => {
    if (!onChangeSelectedKeys) return;
    if (selectedSet.has(key)) {
      onChangeSelectedKeys(selectedKeys.filter((k) => k !== key));
    } else {
      onChangeSelectedKeys([...selectedKeys, key]);
    }
  };

  const selectAllFiltered = () => {
    if (!onChangeSelectedKeys) return;
    const merged = [...selectedKeys];
    const seen = new Set(merged);
    for (const item of filtered) {
      if (!seen.has(item.entry.key)) {
        seen.add(item.entry.key);
        merged.push(item.entry.key);
      }
    }
    onChangeSelectedKeys(merged);
  };

  const gridColsClass =
    columns === 6 ? 'grid-cols-6' : columns === 4 ? 'grid-cols-4' : 'grid-cols-5';

  return (
    <div className="flex flex-col gap-1.5 rpg-well p-1.5">
      <div className="flex items-center gap-1">
        <div className="relative flex-1 min-w-0">
          <Search
            size={10}
            className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[#b7ab9a] pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sprites..."
            aria-label="Search sprites"
            className="rpg-well w-full pl-5 pr-1.5 py-0.5 text-[9px] text-[#fff5db]"
          />
        </div>
        {allowEmpty && onSelectSingle && (
          <button
            type="button"
            onClick={() => onSelectSingle('')}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] shrink-0 ${
              !selectedKey ? 'rpg-btn-active' : ''
            }`}
          >
            {emptyLabel}
          </button>
        )}
      </div>

      <div className={`grid gap-1 ${editGame ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {(editGame
          ? ([
              ['all', `All (${counts.all})`],
              ['map', `Map (${counts.map})`],
              ['game', `Game (${counts.game})`],
              ['particle', `FX (${counts.particle})`],
            ] as const)
          : ([
              ['all', `All (${counts.all})`],
              ['map', `Map (${counts.map})`],
              ['particle', `FX (${counts.particle})`],
            ] as const)
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setCollectionFilter(id)}
            aria-pressed={effectiveFilter === id}
            className={`rpg-btn px-1 py-0.5 text-[7.5px] truncate ${
              effectiveFilter === id ? 'rpg-btn-active' : ''
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {multiSelect && (
        <div className="flex items-center justify-between gap-1 text-[8px] text-[#d4c3a2]">
          <span>{selectedKeys.length} selected</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={selectAllFiltered}
              className="rpg-btn px-1 py-0.5 text-[7.5px] inline-flex items-center gap-0.5"
              title="Select all matching sprites"
            >
              <CheckSquare size={9} />
              All
            </button>
            <button
              type="button"
              onClick={() => onChangeSelectedKeys?.([])}
              disabled={selectedKeys.length === 0}
              className="rpg-btn px-1 py-0.5 text-[7.5px] inline-flex items-center gap-0.5 disabled:opacity-45"
              title="Clear multi-selection"
            >
              <Square size={9} />
              Clear
            </button>
            {onCommitMulti && (
              <button
                type="button"
                disabled={selectedKeys.length === 0}
                onClick={() => onCommitMulti(selectedKeys)}
                className="rpg-btn rpg-btn-gold px-1.5 py-0.5 text-[7.5px] inline-flex items-center gap-0.5 disabled:opacity-45"
              >
                <Check size={9} />
                {commitLabel(selectedKeys.length)}
              </button>
            )}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-[8px] text-[#c7baaa] py-2 text-center">
          No matching sprites found.
        </div>
      ) : (
        <div className={`grid ${gridColsClass} gap-1 ${maxHeightClass} overflow-y-auto pr-0.5`}>
          {filtered.map(({ entry, collection }) => {
            const url = getThumbUrl(entry.key);
            const active = multiSelect
              ? selectedSet.has(entry.key)
              : entry.key === selectedKey;
            return (
              <button
                key={`${collection}-${entry.key}`}
                type="button"
                onClick={() => {
                  if (multiSelect) {
                    toggleMultiKey(entry.key);
                  } else {
                    onSelectSingle?.(entry.key);
                  }
                }}
                title={`${entry.key} [${collection} · ${entry.category}]`}
                aria-pressed={active}
                className={`rpg-btn p-0.5 flex flex-col items-center gap-0.5 text-center relative ${
                  active ? 'rpg-btn-active' : ''
                }`}
              >
                {multiSelect && active && (
                  <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 bg-[#38bdf8] text-[#090d16] flex items-center justify-center text-[7px] font-bold">
                    ✓
                  </span>
                )}
                <span
                  className={`rpg-well ${
                    compact ? 'w-6 h-6' : 'w-7 h-7'
                  } flex items-center justify-center overflow-hidden`}
                >
                  {url && (
                    <img
                      src={url}
                      alt={entry.key}
                      className={`pixel-img ${
                        compact ? 'max-w-[20px] max-h-[20px]' : 'max-w-[24px] max-h-[24px]'
                      } object-contain`}
                    />
                  )}
                </span>
                {!compact && (
                  <span className="text-[7px] leading-tight truncate w-full px-0.5">
                    {entry.key}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
