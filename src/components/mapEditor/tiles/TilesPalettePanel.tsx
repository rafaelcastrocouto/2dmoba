import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { AutotileSetDef, SpriteSheetEntry } from '../../../game/atlas';
import { MapPattern } from '../../../game/constants';
import { SpritePickerControl } from '../shared/SpritePickerControl';
import { PaletteItem } from '../types';

interface TilesPalettePanelProps {
  activeTileLayerId: string;
  activeLayerName: string;
  activePattern: MapPattern;
  activeAutotileSetId?: string;
  enabledSprites: string[];
  tileItems: PaletteItem[];
  allSprites?: SpriteSheetEntry[];
  customSprites?: Record<string, string>;
  autotileSets: AutotileSetDef[];
  autotileSpriteKeys: Array<{ key: string; label: string }>;
  tileSpriteUrls: Record<string, string>;
  onAddLayerSprite: (layerId: string, spriteId: string) => void;
  onAddLayerSpritesBatch?: (layerId: string, spriteIds: string[]) => void;
  onRemoveLayerSprite: (layerId: string, spriteId: string) => void;
  onSelectAutotileSet: (layerId: string, setId: string) => void;
  editGame?: boolean;
}

export const TilesPalettePanel: React.FC<TilesPalettePanelProps> = ({
  activeTileLayerId,
  activeLayerName,
  activePattern,
  activeAutotileSetId,
  enabledSprites,
  tileItems,
  allSprites,
  customSprites,
  autotileSets,
  autotileSpriteKeys,
  tileSpriteUrls,
  onAddLayerSprite,
  onAddLayerSpritesBatch,
  onRemoveLayerSprite,
  onSelectAutotileSet,
  editGame = false,
}) => {
  const [addingSprite, setAddingSprite] = useState(false);
  const [addMode, setAddMode] = useState<'tiles' | 'collection'>('tiles');
  const [selectedBatchKeys, setSelectedBatchKeys] = useState<string[]>([]);

  const labelFor = (id: string) =>
    tileItems.find((i) => i.id === id)?.label ?? id;

  const availableToAdd = tileItems.filter((item) => !enabledSprites.includes(item.id));
  const commitBatchAdd = (keys: string[]) => {
    const clean = keys.filter((k) => !enabledSprites.includes(k));
    if (clean.length === 0) return;
    if (onAddLayerSpritesBatch) {
      onAddLayerSpritesBatch(activeTileLayerId, clean);
    } else {
      for (const k of clean) onAddLayerSprite(activeTileLayerId, k);
    }
    setSelectedBatchKeys([]);
  };
  const showAutoTiles = activePattern === 'autotile';

  return (
    <div className="flex flex-col gap-2">
      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[8px] uppercase tracking-wider text-[#b7d68b] truncate">
            {activeLayerName} Sprites ({enabledSprites.length})
          </span>
          <button
            type="button"
            onClick={() => setAddingSprite((v) => !v)}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 ${
              addingSprite ? 'rpg-btn-active' : ''
            }`}
            title="Add tile sprites to this layer"
          >
            <Plus size={10} />
            <span>Add</span>
          </button>
        </div>

        {enabledSprites.length === 0 ? (
          <div className="text-[8px] text-[#c7baaa] py-1 text-center">
            No sprites in {activeLayerName}. Click Add to assign tile sprites.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1 max-h-40 overflow-y-auto pr-0.5">
            {enabledSprites.map((spriteId) => {
              const url = tileSpriteUrls[spriteId];
              return (
                <div
                  key={`active-${activeTileLayerId}-${spriteId}`}
                  className="rpg-btn rpg-btn-active p-1 flex flex-col items-center gap-1 text-center relative"
                >
                  <button
                    type="button"
                    onClick={() => onRemoveLayerSprite(activeTileLayerId, spriteId)}
                    aria-label={`Remove ${labelFor(spriteId)} from ${activeLayerName}`}
                    title={`Remove ${labelFor(spriteId)}`}
                    className="absolute top-0.5 right-0.5 rpg-btn w-4 h-4 p-0 flex items-center justify-center text-[#fca5a5]"
                  >
                    <Minus size={9} />
                  </button>
                  <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden mt-1">
                    {url && (
                      <img
                        src={url}
                        alt=""
                        className="pixel-img max-w-[26px] max-h-[26px] object-contain"
                      />
                    )}
                  </span>
                  <span className="text-[8px] leading-tight line-clamp-2 w-full">
                    {labelFor(spriteId)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {addingSprite && (
          <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[8px] text-[#ffe9b3]">Add Sprites</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAddMode('tiles')}
                  className={`rpg-btn px-1.5 py-0.5 text-[7.5px] ${
                    addMode === 'tiles' ? 'rpg-btn-active' : ''
                  }`}
                >
                  Tiles
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('collection')}
                  className={`rpg-btn px-1.5 py-0.5 text-[7.5px] ${
                    addMode === 'collection' ? 'rpg-btn-active' : ''
                  }`}
                >
                  {editGame ? 'All / Map / Game' : 'Map Sprites'}
                </button>
              </div>
            </div>

            {addMode === 'collection' ? (
              <SpritePickerControl
                sprites={allSprites}
                customSprites={customSprites}
                tileSpriteUrls={tileSpriteUrls}
                excludeKeys={enabledSprites}
                multiSelect
                selectedKeys={selectedBatchKeys}
                onChangeSelectedKeys={setSelectedBatchKeys}
                onCommitMulti={commitBatchAdd}
                commitLabel={(n) => `Add (${n})`}
                columns={4}
                maxHeightClass="max-h-36"
                editGame={editGame}
              />
            ) : availableToAdd.length === 0 ? (
              <div className="text-[8px] text-[#c7baaa]">
                All tile sprites are already added. Switch to{' '}
                {editGame ? 'All / Map / Game' : 'Map Sprites'} to pick more.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 max-h-36 overflow-y-auto pr-0.5">
                {availableToAdd.map((item) => (
                  <button
                    key={`add-${activeTileLayerId}-${item.id}`}
                    type="button"
                    onClick={() => onAddLayerSprite(activeTileLayerId, item.id)}
                    title={`Add ${item.label} to ${activeLayerName}`}
                    className="rpg-btn p-1 flex flex-col items-center gap-1 text-center"
                  >
                    <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden">
                      {(tileSpriteUrls[item.id] ?? tileSpriteUrls[item.spriteKey]) && (
                        <img
                          src={tileSpriteUrls[item.id] ?? tileSpriteUrls[item.spriteKey]}
                          alt=""
                          className="pixel-img max-w-[26px] max-h-[26px] object-contain"
                        />
                      )}
                    </span>
                    <span className="text-[8px] leading-tight line-clamp-2 w-full">
                      + {item.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showAutoTiles && (
        <div className="rpg-well p-1.5 flex flex-col gap-1.5">
          <div className="text-[8px] uppercase tracking-wider text-[#6ee7b7]">
            Auto-Tiles (3×3 Auto)
          </div>
          {autotileSets.length > 0 && (
            <div className="flex flex-col gap-1">
              {autotileSets.map((set) => {
                const isSelected = activeAutotileSetId === set.id;
                const centerUrl = tileSpriteUrls[set.slots.c];
                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => onSelectAutotileSet(activeTileLayerId, set.id)}
                    aria-pressed={isSelected}
                    className={`rpg-btn px-1.5 py-1 text-[8px] flex items-center gap-2 ${
                      isSelected ? 'rpg-btn-active' : ''
                    }`}
                  >
                    <span className="rpg-well w-6 h-6 flex items-center justify-center shrink-0 overflow-hidden">
                      {centerUrl && (
                        <img src={centerUrl} alt="" className="pixel-img w-5 h-5 object-contain" />
                      )}
                    </span>
                    <span className="truncate flex-1 text-left">{set.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          {autotileSpriteKeys.length > 0 && (
            <div className="grid grid-cols-3 gap-1 max-h-32 overflow-y-auto pr-0.5 border-t border-[#3b2d22] pt-1">
              {autotileSpriteKeys.map((entry) => {
                const url = tileSpriteUrls[entry.key];
                const included = enabledSprites.includes(entry.key);
                return (
                  <button
                    key={`auto-${entry.key}`}
                    type="button"
                    onClick={() =>
                      included
                        ? onRemoveLayerSprite(activeTileLayerId, entry.key)
                        : onAddLayerSprite(activeTileLayerId, entry.key)
                    }
                    className={`rpg-btn p-1 flex flex-col items-center gap-0.5 text-center ${
                      included ? 'rpg-btn-active' : ''
                    }`}
                    title={entry.key}
                  >
                    <span className="rpg-well w-7 h-7 flex items-center justify-center overflow-hidden">
                      {url && (
                        <img
                          src={url}
                          alt=""
                          className="pixel-img max-w-[24px] max-h-[24px] object-contain"
                        />
                      )}
                    </span>
                    <span className="text-[7px] leading-tight line-clamp-1 w-full">
                      {entry.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
