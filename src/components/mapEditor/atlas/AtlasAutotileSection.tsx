import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  AUTOTILE_SLOT_LABELS,
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  AutotileSlot,
} from '../../../game/atlas';
import { computeAutotileMask, getAutotileTileDataUrl } from '../../../game/autotile';
import { getSpriteDataUrl } from '../../../game/sprites';

interface AtlasAutotileSectionProps {
  autotileSets: AutotileSetDef[];
  selectedSpriteKey: string;
  customSprites: Record<string, string>;
  onAssignSlot: (setId: string, slot: AutotileSlot, spriteKey: string) => void;
  onCreateAutotileSet: (spec: {
    name: string;
    tileSize: number;
    fillColor: string;
    rimColor: string;
  }) => { ok: boolean; error?: string; setId?: string };
  onSelectSprite: (key: string) => void;
}

export const AtlasAutotileSection: React.FC<AtlasAutotileSectionProps> = ({
  autotileSets,
  selectedSpriteKey,
  customSprites,
  onAssignSlot,
  onCreateAutotileSet,
  onSelectSprite,
}) => {
  const [activeSetId, setActiveSetId] = useState(autotileSets[0]?.id ?? 'stone_auto');
  const [creatingSet, setCreatingSet] = useState(false);
  const [newSetName, setNewSetName] = useState('');
  const [newTileSize, setNewTileSize] = useState(32);
  const [newFillColor, setNewFillColor] = useState('#7d6c53');
  const [newRimColor, setNewRimColor] = useState('#f4d35e');
  const [setError, setSetError] = useState('');
  const [customImages, setCustomImages] = useState<Map<string, HTMLImageElement>>(
    () => new Map()
  );

  const activeSet = useMemo(
    () => autotileSets.find((s) => s.id === activeSetId) ?? autotileSets[0],
    [autotileSets, activeSetId]
  );

  useEffect(() => {
    let cancelled = false;
    const entries = Object.entries(customSprites);
    if (entries.length === 0) {
      setCustomImages(new Map());
      return;
    }
    const loaded = new Map<string, HTMLImageElement>();
    Promise.all(
      entries.map(
        ([k, url]) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              loaded.set(k, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
          })
      )
    ).then(() => {
      if (!cancelled) setCustomImages(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [customSprites]);

  // Live 3x3 autotile preview shape (4x4 sample demonstrating isolated, inner-corner & full edges)
  const previewShape = useMemo(
    () => [
      [1, 0, 1, 1],
      [0, 0, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 0, 1],
    ],
    []
  );

  const customToken = useMemo(() => {
    if (!activeSet) return '';
    return AUTOTILE_SLOT_ORDER.map((slot) => {
      const key = activeSet.slots[slot];
      const url = customSprites[key];
      return url ? `${key}:${url.length}:${url.slice(-10)}` : key;
    }).join('|');
  }, [activeSet, customSprites]);

  const handleCreateSet = (event: React.FormEvent) => {
    event.preventDefault();
    const res = onCreateAutotileSet({
      name: newSetName.trim(),
      tileSize: newTileSize,
      fillColor: newFillColor,
      rimColor: newRimColor,
    });
    if (!res.ok) {
      setSetError(res.error ?? 'Could not create 3x3 set.');
      return;
    }
    if (res.setId) setActiveSetId(res.setId);
    setNewSetName('');
    setSetError('');
    setCreatingSet(false);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] text-[#6ee7b7] tracking-wider">3×3 AUTOTILES</span>
        <button
          type="button"
          onClick={() => {
            setSetError('');
            setCreatingSet((v) => !v);
          }}
          className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
            creatingSet ? 'rpg-btn-active' : ''
          }`}
        >
          <Plus size={10} />
          New 3×3
        </button>
      </div>

      {creatingSet && (
        <form onSubmit={handleCreateSet} className="rpg-well p-1.5 flex flex-col gap-1.5 text-[8px]">
          <input
            type="text"
            value={newSetName}
            onChange={(e) => {
              setNewSetName(e.target.value);
              setSetError('');
            }}
            placeholder="e.g. marble_road"
            aria-label="New autotile set name"
            className="rpg-well px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          />
          <div className="grid grid-cols-3 gap-1 items-center">
            <label className="flex items-center justify-between gap-1 text-[#d4c3a2]">
              <span>Size</span>
              <input
                type="number"
                min={16}
                max={64}
                step={8}
                value={newTileSize}
                onChange={(e) =>
                  setNewTileSize(Math.max(16, Math.min(64, Number(e.target.value) || 32)))
                }
                className="rpg-well font-rpg-num w-11 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
              />
            </label>
            <label className="flex items-center gap-1 text-[#d4c3a2]">
              <span>Fill</span>
              <input
                type="color"
                value={newFillColor}
                onChange={(e) => setNewFillColor(e.target.value)}
                className="h-5 w-7 bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1 text-[#d4c3a2]">
              <span>Rim</span>
              <input
                type="color"
                value={newRimColor}
                onChange={(e) => setNewRimColor(e.target.value)}
                className="h-5 w-7 bg-transparent cursor-pointer"
              />
            </label>
          </div>
          {setError && <div className="text-[#f87171]">{setError}</div>}
          <div className="grid grid-cols-2 gap-1">
            <button type="submit" className="rpg-btn-gold py-1 text-[8px] text-[#fff5db]">
              Generate 9 Tiles
            </button>
            <button
              type="button"
              onClick={() => setCreatingSet(false)}
              className="rpg-btn py-1 text-[8px]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <select
          value={activeSet?.id ?? ''}
          onChange={(e) => setActiveSetId(e.target.value)}
          aria-label="Active 3x3 autotile set"
          className="rpg-well w-full px-1 py-0.5 text-[9px] text-[#ffe9b3]"
        >
          {autotileSets.map((set) => (
            <option key={set.id} value={set.id}>
              {set.name} ({set.id})
            </option>
          ))}
        </select>

        {activeSet && (
          <>
            <div className="text-[8px] text-[#c7baaa]">
              Click slot to bind "{selectedSpriteKey || 'sprite'}" (Shift+click inspects):
            </div>
            <div className="grid grid-cols-3 gap-1">
              {AUTOTILE_SLOT_ORDER.map((slot) => {
                const key = activeSet.slots[slot];
                const url = customSprites[key] ?? getSpriteDataUrl(key);
                const isSelected = key === selectedSpriteKey;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={(e) => {
                      if (e.shiftKey || !selectedSpriteKey || selectedSpriteKey === key) {
                        if (key) onSelectSprite(key);
                      } else {
                        onAssignSlot(activeSet.id, slot, selectedSpriteKey);
                      }
                    }}
                    title={`${AUTOTILE_SLOT_LABELS[slot]}: ${key || 'empty'} (Click to assign "${selectedSpriteKey}", Shift+Click to select)`}
                    className={`rpg-btn p-1 flex flex-col items-center gap-0.5 ${
                      isSelected ? 'rpg-btn-active' : ''
                    }`}
                  >
                    <div className="w-7 h-7 bg-[#17121b] flex items-center justify-center overflow-hidden">
                      {url ? (
                        <img src={url} alt={key} className="pixel-img w-7 h-7 object-contain" />
                      ) : (
                        <span className="text-[7px] text-[#8d7d63]">—</span>
                      )}
                    </div>
                    <span className="text-[7px] text-[#ffe9b3]">{AUTOTILE_SLOT_LABELS[slot]}</span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#3b2d22] pt-1.5 flex items-center justify-between gap-2">
              <div className="text-[8px] text-[#c7baaa]">
                <div>47-Tile</div>
                <div>Preview</div>
              </div>
              <div className="grid grid-cols-4 gap-0 bg-[#18121c] p-1 border border-[#4d3c2b]">
                {previewShape.flatMap((rowArr, r) =>
                  rowArr.map((cell, c) => {
                    if (!cell) {
                      return <div key={`p-${r}-${c}`} className="w-5 h-5 bg-[#2a3b1a]" />;
                    }
                    const mask = computeAutotileMask(
                      (nc, nr) => Boolean(previewShape[nr]?.[nc]),
                      c,
                      r
                    );
                    const url = getAutotileTileDataUrl(activeSet, mask, customImages, customToken);
                    return url ? (
                      <img
                        key={`p-${r}-${c}`}
                        src={url}
                        alt=""
                        className="pixel-img w-5 h-5 block"
                      />
                    ) : (
                      <div key={`p-${r}-${c}`} className="w-5 h-5 bg-[#7d6c53]" />
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
