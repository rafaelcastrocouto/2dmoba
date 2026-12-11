import React, { useEffect, useMemo, useState } from 'react';
import {
  Grid3X3,
  Minus,
  Paintbrush,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AUTOTILE_SLOT_LABELS,
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  AutotileSlot,
  clampGridConfig,
  DEFAULT_AUTOTILE_SETS,
  getGridSlotMetrics,
  packSpritesFixedGrid,
  SPRITE_CATEGORIES,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteGridConfig,
  SpriteSheetEntry,
} from '../../game/atlas';
import { computeAutotileMask, getAutotileTileDataUrl } from '../../game/autotile';
import { getSpriteDataUrl } from '../../game/sprites';
import { EditorToolId } from './types';

export function normalizeSpriteCollectionManifest(
  raw: Partial<SpriteCollectionManifest> | null | undefined
): SpriteCollectionManifest {
  const grid = clampGridConfig(raw?.grid);
  const autotileSets = (() => {
    if (Array.isArray(raw?.autotileSets) && raw.autotileSets.length > 0) {
      const existingIds = new Set(raw.autotileSets.map((s) => s.id));
      const missingDefaults = DEFAULT_AUTOTILE_SETS.filter((s) => !existingIds.has(s.id));
      return [...raw.autotileSets, ...missingDefaults].map((set) => ({
        ...set,
        slots: { ...set.slots },
      }));
    }
    return DEFAULT_AUTOTILE_SETS.map((set) => ({ ...set, slots: { ...set.slots } }));
  })();

  const sprites = Array.isArray(raw?.sprites) ? raw.sprites : [];
  if (raw?.version === 2 && raw.grid && sprites.every((s) => Number.isFinite(s.col))) {
    return {
      version: 2,
      sheetWidth: raw.sheetWidth ?? 64,
      sheetHeight: raw.sheetHeight ?? 64,
      grid,
      autotileSets,
      sprites: sprites.map((s) => ({ ...s })),
    };
  }
  return packSpritesFixedGrid(
    sprites.map((s) => ({
      key: s.key,
      category: s.category,
      w: s.w,
      h: s.h,
      autotileGroup: s.autotileGroup,
      autotileSlot: s.autotileSlot,
    })),
    grid,
    autotileSets
  );
}

export function createStarterAutotileSlotDataUrl(
  slot: AutotileSlot,
  fillColor = '#7d6c53',
  rimColor = '#f4d35e',
  edgeColor = '#28232d',
  tileSize = 32
): string {
  const size = Math.max(8, Math.min(128, Math.round(tileSize)));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const top = slot === 'tl' || slot === 't' || slot === 'tr';
  const bottom = slot === 'bl' || slot === 'b' || slot === 'br';
  const left = slot === 'tl' || slot === 'l' || slot === 'bl';
  const right = slot === 'tr' || slot === 'r' || slot === 'br';
  const rim = Math.max(2, Math.round(size * 0.12));

  ctx.fillStyle = fillColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle pixel texture variation
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(Math.floor(size * 0.15), Math.floor(size * 0.18), Math.max(2, Math.floor(size * 0.28)), Math.max(2, Math.floor(size * 0.2)));
  ctx.fillRect(Math.floor(size * 0.56), Math.floor(size * 0.58), Math.max(2, Math.floor(size * 0.26)), Math.max(2, Math.floor(size * 0.2)));

  if (top) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, 0, size, 1);
    ctx.fillStyle = rimColor;
    ctx.fillRect(0, 1, size, rim);
  }
  if (bottom) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, size - 1, size, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, size - 1 - rim, size, rim);
  }
  if (left) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(0, 0, 1, size);
    ctx.fillStyle = rimColor;
    ctx.fillRect(1, 0, rim, size);
  }
  if (right) {
    ctx.fillStyle = edgeColor;
    ctx.fillRect(size - 1, 0, 1, size);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(size - 1 - rim, 0, rim, size);
  }
  return canvas.toDataURL('image/png');
}

interface AtlasViewportProps {
  manifest: SpriteCollectionManifest;
  customSprites: Record<string, string>;
  selectedSpriteKey: string;
  showGrid: boolean;
  activeTool: EditorToolId;
  zoom: number;
  viewportSize: { w: number; h: number };
  onSelectSprite: (key: string) => void;
  onDeleteSprite: (key: string) => void;
}

export const AtlasViewport: React.FC<AtlasViewportProps> = ({
  manifest,
  customSprites,
  selectedSpriteKey,
  showGrid,
  activeTool,
  zoom,
  viewportSize,
  onSelectSprite,
  onDeleteSprite,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const { displayW, displayH } = useMemo(() => {
    const pad = 32;
    const availW = Math.max(180, viewportSize.w - pad);
    const availH = Math.max(160, viewportSize.h - pad);
    const fitScale = Math.min(availW / manifest.sheetWidth, availH / manifest.sheetHeight);
    const minScale = Math.min(1, Math.max(140 / manifest.sheetWidth, 140 / manifest.sheetHeight));
    const scale = Math.max(minScale, fitScale * zoom);
    return {
      displayW: Math.round(manifest.sheetWidth * scale),
      displayH: Math.round(manifest.sheetHeight * scale),
    };
  }, [manifest.sheetWidth, manifest.sheetHeight, viewportSize, zoom]);

  const grid = manifest.grid;
  const totalRows = useMemo(
    () => Math.max(1, ...manifest.sprites.map((s) => (s.row ?? 0) + (s.spanRows ?? 1))),
    [manifest.sprites]
  );

  // Compute bounding rectangles for each 3x3 autotile group visible on the sheet
  const autotileBlocks = useMemo(() => {
    const groups = new Map<string, SpriteSheetEntry[]>();
    for (const s of manifest.sprites) {
      if (s.autotileGroup) {
        const list = groups.get(s.autotileGroup) ?? [];
        list.push(s);
        groups.set(s.autotileGroup, list);
      }
    }
    const result: Array<{ id: string; x: number; y: number; w: number; h: number }> = [];
    for (const [id, members] of groups.entries()) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const m of members) {
        const metrics = getGridSlotMetrics(
          m.col ?? 0,
          m.row ?? 0,
          m.spanCols ?? 1,
          m.spanRows ?? 1,
          grid
        );
        minX = Math.min(minX, metrics.slotX);
        minY = Math.min(minY, metrics.slotY);
        maxX = Math.max(maxX, metrics.slotX + metrics.slotW);
        maxY = Math.max(maxY, metrics.contentY + metrics.contentH);
      }
      if (Number.isFinite(minX)) {
        result.push({ id, x: minX - 2, y: minY - 2, w: maxX - minX + 4, h: maxY - minY + 4 });
      }
    }
    return result;
  }, [manifest.sprites, grid]);

  return (
    <div
      style={{ width: `${displayW}px`, height: `${displayH}px` }}
      className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38] bg-[#18121c]"
    >
      <svg
        viewBox={`0 0 ${manifest.sheetWidth} ${manifest.sheetHeight}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block select-none"
        onPointerLeave={() => setHoveredKey(null)}
      >
        <defs>
          <pattern id="atlas-checker" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="8" height="8" fill="#211926" />
            <rect x="8" y="0" width="8" height="8" fill="#1a141f" />
            <rect x="0" y="8" width="8" height="8" fill="#1a141f" />
            <rect x="8" y="8" width="8" height="8" fill="#211926" />
          </pattern>
        </defs>

        <rect width={manifest.sheetWidth} height={manifest.sheetHeight} fill="url(#atlas-checker)" />

        {/* 3x3 Autotile group highlights */}
        {autotileBlocks.map((block) => (
          <g key={`auto-blk-${block.id}`} pointerEvents="none">
            <rect
              x={block.x}
              y={block.y}
              width={block.w}
              height={block.h}
              fill="rgba(52, 211, 153, 0.06)"
              stroke="#34d399"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          </g>
        ))}

        {/* Sprites and cell labels */}
        {manifest.sprites.map((sprite) => {
          const metrics = getGridSlotMetrics(
            sprite.col ?? 0,
            sprite.row ?? 0,
            sprite.spanCols ?? 1,
            sprite.spanRows ?? 1,
            grid
          );
          const isSelected = sprite.key === selectedSpriteKey;
          const isHovered = sprite.key === hoveredKey;
          const url = customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key);
          const maxChars = Math.max(4, Math.floor(metrics.slotW / 5));
          const displayLabel =
            sprite.key.length > maxChars
              ? `${sprite.key.slice(0, maxChars - 1)}…`
              : sprite.key;

          return (
            <g
              key={sprite.key}
              className="cursor-pointer"
              onPointerEnter={() => setHoveredKey(sprite.key)}
              onClick={(e) => {
                if (e.button !== 0) return;
                if (activeTool === 'eraser') {
                  if (manifest.sprites.length > 1) {
                    onDeleteSprite(sprite.key);
                  }
                } else {
                  onSelectSprite(sprite.key);
                }
              }}
            >
              <rect
                x={metrics.slotX}
                y={metrics.contentY}
                width={metrics.slotW}
                height={metrics.contentH}
                fill={
                  isSelected
                    ? 'rgba(56, 189, 248, 0.16)'
                    : isHovered
                      ? activeTool === 'eraser'
                        ? 'rgba(248, 113, 113, 0.18)'
                        : 'rgba(253, 224, 71, 0.12)'
                      : 'transparent'
                }
              />
              {grid.showLabels && grid.labelHeight > 0 && (
                <text
                  x={metrics.slotX + 1}
                  y={metrics.contentY - 3}
                  fontSize={8}
                  fontFamily="monospace"
                  fill={isSelected ? '#7dd3fc' : sprite.autotileGroup ? '#6ee7b7' : '#d4c3a2'}
                  pointerEvents="none"
                >
                  {displayLabel}
                </text>
              )}
              {url && (
                <image
                  href={url}
                  x={sprite.x}
                  y={sprite.y}
                  width={sprite.w}
                  height={sprite.h}
                  preserveAspectRatio="none"
                  style={{ imageRendering: 'pixelated' }}
                />
              )}
              {(isSelected || isHovered) && (
                <rect
                  x={metrics.slotX - 1}
                  y={metrics.contentY - 1}
                  width={metrics.slotW + 2}
                  height={metrics.contentH + 2}
                  fill="none"
                  stroke={
                    isSelected
                      ? '#38bdf8'
                      : activeTool === 'eraser'
                        ? '#f87171'
                        : '#fde047'
                  }
                  strokeWidth={isSelected ? 2 : 1.4}
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}

        {/* Fixed grid cells & spacing gutters overlay */}
        {showGrid && (
          <g pointerEvents="none">
            {Array.from({ length: totalRows }, (_, r) =>
              Array.from({ length: grid.cols }, (_, c) => {
                const m = getGridSlotMetrics(c, r, 1, 1, grid);
                return (
                  <g key={`grid-cell-${c}-${r}`}>
                    {(grid.spacingX > 0 || grid.spacingY > 0 || (grid.showLabels && grid.labelHeight > 0)) && (
                      <rect
                        x={m.slotX}
                        y={m.slotY}
                        width={m.slotW}
                        height={m.slotH}
                        fill="none"
                        stroke="rgba(212, 195, 162, 0.28)"
                        strokeWidth={0.7}
                        strokeDasharray="2 2"
                      />
                    )}
                    <rect
                      x={m.slotX}
                      y={m.contentY}
                      width={m.slotW}
                      height={m.contentH}
                      fill="none"
                      stroke="rgba(246, 216, 135, 0.55)"
                      strokeWidth={0.9}
                    />
                  </g>
                );
              })
            )}
          </g>
        )}
      </svg>
    </div>
  );
};

interface AtlasPropertiesSectionProps {
  selectedSprite: SpriteSheetEntry | undefined;
  customSprites: Record<string, string>;
  autotileSets: AutotileSetDef[];
  canDelete: boolean;
  onRenameSprite: (oldKey: string, newKey: string) => { ok: boolean; error?: string };
  onChangeCategory: (key: string, category: SpriteCategory) => void;
  onEditPixels: (key: string) => void;
  onDeleteSprite: (key: string) => void;
}

export const AtlasPropertiesSection: React.FC<AtlasPropertiesSectionProps> = ({
  selectedSprite,
  customSprites,
  autotileSets,
  canDelete,
  onRenameSprite,
  onChangeCategory,
  onEditPixels,
  onDeleteSprite,
}) => {
  const [nameDraft, setNameDraft] = useState(selectedSprite?.key ?? '');
  const [renameError, setRenameError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    setNameDraft(selectedSprite?.key ?? '');
    setRenameError('');
    setConfirmRemove(false);
  }, [selectedSprite?.key]);

  if (!selectedSprite) {
    return (
      <div className="rpg-well p-2 text-[9px] text-[#c7baaa]">
        Click a sprite in the atlas sheet or collection to inspect and rename it.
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
      <div className="flex items-center gap-2">
        <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
          <img
            src={customSprites[selectedSprite.key] ?? getSpriteDataUrl(selectedSprite.key)}
            alt={selectedSprite.key}
            className="pixel-img max-w-8 max-h-8 object-contain"
          />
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

      <label className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5">
        <span>Category</span>
        <select
          value={selectedSprite.category}
          onChange={(e) =>
            onChangeCategory(selectedSprite.key, e.target.value as SpriteCategory)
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

      {assignedSet && selectedSprite.autotileSlot && (
        <div className="text-[8px] text-[#6ee7b7] bg-[#142923] border border-[#2d6352] px-1.5 py-1">
          3×3 Set: {assignedSet.name} ({AUTOTILE_SLOT_LABELS[selectedSprite.autotileSlot]})
        </div>
      )}

      <div className="grid grid-cols-2 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => onEditPixels(selectedSprite.key)}
          className="rpg-btn py-1 px-1.5 text-[8px] inline-flex items-center justify-center gap-1"
        >
          <Paintbrush size={10} />
          Edit Pixels
        </button>
        <button
          type="button"
          disabled={!canDelete}
          onClick={() => setConfirmRemove((v) => !v)}
          className="rpg-btn py-1 px-1.5 text-[8px] inline-flex items-center justify-center gap-1 text-[#fca5a5] disabled:opacity-40"
        >
          <Trash2 size={10} />
          Remove
        </button>
      </div>

      {confirmRemove && (
        <div className="rpg-panel p-1.5 flex items-center justify-between gap-1 text-[8px]">
          <span className="text-[#fca5a5] truncate">Remove sprite?</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => {
                onDeleteSprite(selectedSprite.key);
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

interface AtlasGridOptionsProps {
  manifest: SpriteCollectionManifest;
  onUpdateGrid: (grid: SpriteGridConfig) => void;
  onOptimizeGrid: (grid: SpriteGridConfig) => void;
  onExportPng: () => void;
  onExportJson: () => void;
}

export const AtlasGridOptions: React.FC<AtlasGridOptionsProps> = ({
  manifest,
  onUpdateGrid,
  onOptimizeGrid,
  onExportPng,
  onExportJson,
}) => {
  const [draft, setDraft] = useState<SpriteGridConfig>(() => ({ ...manifest.grid }));

  useEffect(() => {
    setDraft({ ...manifest.grid });
  }, [manifest.grid]);

  const numField = (
    label: string,
    key: keyof Omit<SpriteGridConfig, 'showLabels'>,
    min: number,
    max: number
  ) => (
    <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1">
      <span className="truncate">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={draft[key]}
        onChange={(e) =>
          setDraft((prev) => ({
            ...prev,
            [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)),
          }))
        }
        className="rpg-well font-rpg-num w-14 px-1 py-0.5 text-right text-[9px] text-[#ffe9b3]"
      />
    </label>
  );

  return (
    <div className="rpg-well p-1.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[8px] text-[#c7baaa]">
        <span>Sheet Size</span>
        <span className="font-rpg-num text-[#ffe9b3]">
          {manifest.sheetWidth} × {manifest.sheetHeight} px
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        {numField('Cols', 'cols', 3, 48)}
        {numField('Cell W', 'cellW', 8, 256)}
        {numField('Cell H', 'cellH', 8, 256)}
        {numField('Space X', 'spacingX', 0, 128)}
        {numField('Space Y', 'spacingY', 0, 128)}
        {numField('Pad X', 'padX', 0, 128)}
        {numField('Pad Y', 'padY', 0, 128)}
        {numField('Label H', 'labelHeight', 8, 40)}
      </div>
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={draft.showLabels}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, showLabels: e.target.checked }))
          }
          className="rpg-checkbox"
        />
        Draw grid cell labels
      </label>
      <div className="grid grid-cols-2 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => onUpdateGrid(clampGridConfig(draft))}
          className="rpg-btn-gold py-1 px-1.5 text-[8px] text-[#fff5db] inline-flex items-center justify-center gap-1"
        >
          <Grid3X3 size={10} />
          Update Grid
        </button>
        <button
          type="button"
          onClick={() => onOptimizeGrid(clampGridConfig(draft))}
          className="rpg-btn py-1 px-1.5 text-[8px] text-[#6ee7b7] inline-flex items-center justify-center gap-1"
        >
          <Sparkles size={10} />
          Optimize Grid
        </button>
        <button
          type="button"
          onClick={onExportPng}
          className="rpg-btn py-1 px-1.5 text-[8px]"
        >
          Export PNG
        </button>
        <button
          type="button"
          onClick={onExportJson}
          className="rpg-btn py-1 px-1.5 text-[8px]"
        >
          Export JSON
        </button>
      </div>
    </div>
  );
};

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
                onChange={(e) => setNewTileSize(Math.max(16, Math.min(64, Number(e.target.value) || 32)))}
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
            .map((sprite) => (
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
                <img
                  src={customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key)}
                  alt=""
                  className="pixel-img w-6 h-6 shrink-0 object-contain"
                />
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
            ))}
        </div>
      </div>
    </section>
  );
};
