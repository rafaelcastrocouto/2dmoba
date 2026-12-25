import React from 'react';
import {
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  AutotileSlot,
  computeGridSpanCols,
  moveAtlasSpritesBatch,
  optimizeSpriteGridLayout,
  packSpritesFixedGrid,
  realignSpritesToGrid,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteGridConfig,
  SpriteSheetEntry,
} from '../../../game/atlas';
import { MapCustomUnitDef } from '../../../game/constants';
import { getSpriteDataUrl } from '../../../game/sprites';
import { createStarterAutotileSlotDataUrl, normalizeSpriteCollectionManifest } from '../atlas';
import { createBlankSpriteDataUrl } from '../paint';
import { ObjectOverride } from '../types';
import { AtlasUndoEntry } from './types';

interface UseAtlasEditorActionsParams {
  activeCollection: 'map' | 'game';
  atlasManifest: SpriteCollectionManifest;
  mapAtlasManifest: SpriteCollectionManifest;
  autotileSets: AutotileSetDef[];
  selectedImageSpriteKey: string;
  selectedImageSpriteKeys: string[];
  imageWorkspaceKey: string;
  latestCustomSpritesRef: React.MutableRefObject<Record<string, string>>;
  latestAtlasManifestRef: React.MutableRefObject<SpriteCollectionManifest>;
  latestSelectedSpriteKeyRef: React.MutableRefObject<string>;
  latestSelectedSpriteKeysRef: React.MutableRefObject<string[]>;
  setActiveSpriteCollection: React.Dispatch<React.SetStateAction<'map' | 'game'>>;
  setAtlasUndoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setAtlasRedoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>>;
  setMapAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>>;
  setCustomSprites: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setSelectedImageSpriteKey: React.Dispatch<React.SetStateAction<string>>;
  setSelectedImageSpriteKeys: React.Dispatch<React.SetStateAction<string[]>>;
  setImageWorkspaceKey: React.Dispatch<React.SetStateAction<string>>;
  setImageReloadNonce: React.Dispatch<React.SetStateAction<number>>;
  setObjectOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
  setCustomUnits: React.Dispatch<React.SetStateAction<MapCustomUnitDef[]>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
}

export function useAtlasEditorActions(params: UseAtlasEditorActionsParams) {
  const {
    activeCollection,
    atlasManifest,
    mapAtlasManifest,
    autotileSets,
    selectedImageSpriteKey,
    selectedImageSpriteKeys,
    imageWorkspaceKey,
    latestCustomSpritesRef,
    latestAtlasManifestRef,
    latestSelectedSpriteKeyRef,
    latestSelectedSpriteKeysRef,
    setActiveSpriteCollection,
    setAtlasUndoStack,
    setAtlasRedoStack,
    setAtlasManifest,
    setMapAtlasManifest,
    setCustomSprites,
    setSelectedImageSpriteKey,
    setSelectedImageSpriteKeys,
    setImageWorkspaceKey,
    setImageReloadNonce,
    setObjectOverrides,
    setCustomUnits,
    setStatusMessage,
  } = params;

  const pushAtlasUndo = () => {
    setAtlasUndoStack((prev) => [
      ...prev.slice(-29),
      {
        manifest: normalizeSpriteCollectionManifest(latestAtlasManifestRef.current),
        customSprites: { ...latestCustomSpritesRef.current },
        selectedSpriteKey: latestSelectedSpriteKeyRef.current,
        selectedSpriteKeys: [...latestSelectedSpriteKeysRef.current],
      },
    ]);
    setAtlasRedoStack([]);
  };

  const handleExportAtlasJson = () => {
    const fileName =
      activeCollection === 'game' ? 'game-sprite-collection.json' : 'empty-sprite-collection.json';
    const json = JSON.stringify(atlasManifest, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${fileName} fixed-grid manifest.`);
  };

  const handleCreateCollectionSprite = (spec: {
    key: string;
    category: SpriteCategory | string;
    w: number;
    h: number;
  }): { ok: boolean; error?: string } => {
    const cleanKey = spec.key.trim();
    if (!cleanKey) {
      return { ok: false, error: 'Enter a sprite name.' };
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(cleanKey)) {
      return { ok: false, error: 'Use letters, numbers, "_" or "-".' };
    }
    if (atlasManifest.sprites.some((s) => s.key === cleanKey)) {
      return { ok: false, error: `Sprite "${cleanKey}" already exists.` };
    }
    pushAtlasUndo();
    const blankUrl = createBlankSpriteDataUrl(spec.w, spec.h);
    const nextCustomSprites = { ...latestCustomSpritesRef.current, [cleanKey]: blankUrl };
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    const nextManifest = packSpritesFixedGrid(
      [
        ...atlasManifest.sprites.map((s) => ({
          key: s.key,
          category: s.category,
          w: s.w,
          h: s.h,
          autotileGroup: s.autotileGroup,
          autotileSlot: s.autotileSlot,
        })),
        { key: cleanKey, category: spec.category, w: spec.w, h: spec.h },
      ],
      atlasManifest.grid,
      autotileSets
    );
    setAtlasManifest(nextManifest);
    setSelectedImageSpriteKey(cleanKey);
    setSelectedImageSpriteKeys([cleanKey]);
    setImageWorkspaceKey(cleanKey);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Created sprite "${cleanKey}" (${spec.w}×${spec.h}px) in ${activeCollection} collection.`);
    return { ok: true };
  };

  const handleDeleteCollectionSprites = (keys: string[]) => {
    const uniqueKeys = Array.from(new Set(keys)).filter((k) =>
      atlasManifest.sprites.some((s) => s.key === k)
    );
    if (uniqueKeys.length === 0) return;
    if (atlasManifest.sprites.length - uniqueKeys.length < 1) {
      setStatusMessage('At least one sprite must remain in the collection.');
      return;
    }
    pushAtlasUndo();
    const deleteSet = new Set(uniqueKeys);
    const remainingSprites = atlasManifest.sprites.filter((s) => !deleteSet.has(s.key));
    const nextSets: AutotileSetDef[] = autotileSets.map((set) => {
      const updatedSlots = { ...set.slots };
      for (const slot of AUTOTILE_SLOT_ORDER) {
        if (deleteSet.has(updatedSlots[slot])) {
          updatedSlots[slot] = '';
        }
      }
      return { ...set, slots: updatedSlots };
    });
    const nextManifest = packSpritesFixedGrid(
      remainingSprites.map((s) => ({
        key: s.key,
        category: s.category,
        w: s.w,
        h: s.h,
        autotileGroup: s.autotileGroup,
        autotileSlot: s.autotileSlot,
      })),
      atlasManifest.grid,
      nextSets
    );
    setAtlasManifest(nextManifest);
    const nextCustom = { ...latestCustomSpritesRef.current };
    let customChanged = false;
    for (const k of uniqueKeys) {
      if (nextCustom[k]) {
        delete nextCustom[k];
        customChanged = true;
      }
    }
    if (customChanged) {
      latestCustomSpritesRef.current = nextCustom;
      setCustomSprites(nextCustom);
    }
    const fallbackKey = nextManifest.sprites[0]?.key ?? '';
    const survivingSelected = selectedImageSpriteKeys.filter((k) => !deleteSet.has(k));
    setSelectedImageSpriteKeys(
      survivingSelected.length > 0 ? survivingSelected : fallbackKey ? [fallbackKey] : []
    );
    if (deleteSet.has(selectedImageSpriteKey)) {
      const nextPrimary = survivingSelected[0] ?? fallbackKey;
      setSelectedImageSpriteKey(nextPrimary);
      setImageReloadNonce((n) => n + 1);
    }
    if (deleteSet.has(imageWorkspaceKey)) {
      setImageWorkspaceKey(survivingSelected[0] ?? fallbackKey);
    }
    setStatusMessage(
      uniqueKeys.length === 1
        ? `Deleted sprite "${uniqueKeys[0]}" from ${activeCollection} collection.`
        : `Deleted ${uniqueKeys.length} sprites from ${activeCollection} collection.`
    );
  };

  const handleDeleteCollectionSprite = (key: string) => handleDeleteCollectionSprites([key]);

  const handleRenameAtlasSprite = (
    oldKey: string,
    rawNewKey: string
  ): { ok: boolean; error?: string } => {
    const newKey = rawNewKey.trim();
    if (!newKey) return { ok: false, error: 'Name cannot be empty.' };
    if (!/^[a-zA-Z0-9_-]+$/.test(newKey)) {
      return { ok: false, error: 'Use letters, numbers, "_" or "-".' };
    }
    if (newKey === oldKey) return { ok: true };
    if (atlasManifest.sprites.some((s) => s.key === newKey)) {
      return { ok: false, error: `"${newKey}" is already used.` };
    }
    pushAtlasUndo();
    const existingDataUrl = latestCustomSpritesRef.current[oldKey] ?? getSpriteDataUrl(oldKey);
    const nextCustomSprites = { ...latestCustomSpritesRef.current };
    delete nextCustomSprites[oldKey];
    if (existingDataUrl) {
      nextCustomSprites[newKey] = existingDataUrl;
    }
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);

    const nextSets: AutotileSetDef[] = autotileSets.map((set) => {
      const updatedSlots = { ...set.slots };
      for (const slot of AUTOTILE_SLOT_ORDER) {
        if (updatedSlots[slot] === oldKey) {
          updatedSlots[slot] = newKey;
        }
      }
      return { ...set, slots: updatedSlots };
    });

    const nextManifest = realignSpritesToGrid(
      atlasManifest.sprites.map((s) =>
        s.key === oldKey ? { ...s, key: newKey } : { ...s }
      ),
      atlasManifest.grid,
      nextSets
    );
    setAtlasManifest(nextManifest);

    setObjectOverrides((curr) => {
      let changed = false;
      const next = { ...curr };
      for (const [id, ov] of Object.entries(curr)) {
        if (ov.spriteKey === oldKey) {
          next[id] = { ...ov, spriteKey: newKey };
          changed = true;
        }
      }
      return changed ? next : curr;
    });
    setCustomUnits((curr) =>
      curr.map((u) => (u.spriteKey === oldKey ? { ...u, spriteKey: newKey } : u))
    );
    setSelectedImageSpriteKeys((curr) => curr.map((k) => (k === oldKey ? newKey : k)));
    if (selectedImageSpriteKey === oldKey) {
      setSelectedImageSpriteKey(newKey);
    }
    if (imageWorkspaceKey === oldKey) {
      setImageWorkspaceKey(newKey);
    }
    setStatusMessage(`Renamed sprite "${oldKey}" → "${newKey}".`);
    return { ok: true };
  };

  const handleChangeAtlasSpritesCategory = (keys: string[], category: SpriteCategory) => {
    const keySet = new Set(keys);
    if (keySet.size === 0) return;
    pushAtlasUndo();
    setAtlasManifest((curr) => ({
      ...curr,
      sprites: curr.sprites.map((s) => (keySet.has(s.key) ? { ...s, category } : s)),
    }));
    setStatusMessage(
      keySet.size === 1
        ? `Moved "${keys[0]}" to ${category}.`
        : `Moved ${keySet.size} sprites to ${category}.`
    );
  };

  const handleMoveAtlasSpritesBatch = (
    moves: Array<{ key: string; col: number; row: number }>
  ): boolean => {
    if (moves.length === 0) return false;
    const validMoves = moves
      .map((m) => {
        const target = atlasManifest.sprites.find((s) => s.key === m.key);
        if (!target) return null;
        const spanCols = target.spanCols ?? computeGridSpanCols(target.w, atlasManifest.grid);
        const col = Math.max(0, Math.min(atlasManifest.grid.cols - spanCols, Math.round(m.col)));
        const row = Math.max(0, Math.round(m.row));
        return { key: m.key, col, row, origCol: target.col ?? 0, origRow: target.row ?? 0 };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (validMoves.length === 0) return false;
    if (validMoves.every((m) => m.col === m.origCol && m.row === m.origRow)) return false;

    pushAtlasUndo();
    const nextManifest = moveAtlasSpritesBatch(
      atlasManifest,
      validMoves.map(({ key, col, row }) => ({ key, col, row })),
      autotileSets
    );
    setAtlasManifest(nextManifest);
    if (validMoves.length === 1) {
      const moved = nextManifest.sprites.find((s) => s.key === validMoves[0].key);
      setStatusMessage(
        `Moved "${validMoves[0].key}" to grid (${moved?.col ?? validMoves[0].col}, ${
          moved?.row ?? validMoves[0].row
        }).`
      );
    } else {
      setStatusMessage(`Moved ${validMoves.length} sprites on atlas grid.`);
    }
    return true;
  };

  const handleNudgeAtlasSprite = (dxCols: number, dyRows: number): boolean => {
    const targetKeys =
      selectedImageSpriteKeys.length > 0
        ? selectedImageSpriteKeys
        : selectedImageSpriteKey
          ? [selectedImageSpriteKey]
          : [];
    if (targetKeys.length === 0) return false;
    const entries = targetKeys
      .map((k) => atlasManifest.sprites.find((s) => s.key === k))
      .filter((s): s is SpriteSheetEntry => Boolean(s));
    if (entries.length === 0) return false;

    const minDx = Math.max(...entries.map((s) => -(s.col ?? 0)));
    const maxDx = Math.min(
      ...entries.map(
        (s) => atlasManifest.grid.cols - (s.spanCols ?? computeGridSpanCols(s.w, atlasManifest.grid)) - (s.col ?? 0)
      )
    );
    const minDy = Math.max(...entries.map((s) => -(s.row ?? 0)));
    const clampedDx = Math.max(minDx, Math.min(maxDx, dxCols));
    const clampedDy = Math.max(minDy, dyRows);
    if (clampedDx === 0 && clampedDy === 0) return false;

    return handleMoveAtlasSpritesBatch(
      entries.map((s) => ({
        key: s.key,
        col: (s.col ?? 0) + clampedDx,
        row: (s.row ?? 0) + clampedDy,
      }))
    );
  };

  const handleCopyGameSpritesToMap = (keys: string[]) => {
    const uniqueKeys = Array.from(new Set(keys));
    if (uniqueKeys.length === 0) return;

    const nextCustomSprites = { ...latestCustomSpritesRef.current };
    const existingMapKeys = new Set(mapAtlasManifest.sprites.map((s) => s.key));
    const additions: Array<{
      key: string;
      category: SpriteCategory | string;
      w: number;
      h: number;
      autotileGroup?: string;
      autotileSlot?: AutotileSlot;
    }> = [];
    const copiedKeys: string[] = [];

    for (const key of uniqueKeys) {
      const source = atlasManifest.sprites.find((s) => s.key === key);
      if (!source) continue;
      const dataUrl = latestCustomSpritesRef.current[key] ?? getSpriteDataUrl(key);
      if (dataUrl) {
        nextCustomSprites[key] = dataUrl;
      }
      if (!existingMapKeys.has(key)) {
        existingMapKeys.add(key);
        additions.push({
          key: source.key,
          category: source.category,
          w: source.w,
          h: source.h,
          autotileGroup: source.autotileGroup,
          autotileSlot: source.autotileSlot,
        });
      }
      copiedKeys.push(key);
    }

    if (copiedKeys.length === 0) return;

    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);

    if (additions.length > 0) {
      const nextMapManifest = packSpritesFixedGrid(
        [
          ...mapAtlasManifest.sprites.map((s) => ({
            key: s.key,
            category: s.category,
            w: s.w,
            h: s.h,
            autotileGroup: s.autotileGroup,
            autotileSlot: s.autotileSlot,
          })),
          ...additions,
        ],
        mapAtlasManifest.grid,
        mapAtlasManifest.autotileSets ?? autotileSets
      );
      setMapAtlasManifest(nextMapManifest);
    }

    setActiveSpriteCollection('map');
    setSelectedImageSpriteKeys(copiedKeys);
    setSelectedImageSpriteKey(copiedKeys[0]);
    setImageWorkspaceKey(copiedKeys[0]);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(
      `Copied ${copiedKeys.length} game sprite${copiedKeys.length === 1 ? '' : 's'} into Map Collection.`
    );
  };

  const handleUpdateAtlasGrid = (nextGrid: SpriteGridConfig) => {
    pushAtlasUndo();
    const nextManifest = realignSpritesToGrid(
      atlasManifest.sprites.map((s) => ({ ...s })),
      nextGrid,
      autotileSets
    );
    setAtlasManifest(nextManifest);
    setStatusMessage(
      `Updated fixed grid: ${nextManifest.grid.cols} cols (${nextManifest.grid.cellW}×${nextManifest.grid.cellH}) → ${nextManifest.sheetWidth}×${nextManifest.sheetHeight}px.`
    );
  };

  const handleOptimizeAtlasGrid = (draftGrid: SpriteGridConfig) => {
    pushAtlasUndo();
    const { manifest: optimized, previousArea, optimizedArea } = optimizeSpriteGridLayout(
      atlasManifest.sprites.map((s) => ({
        key: s.key,
        category: s.category,
        w: s.w,
        h: s.h,
        autotileGroup: s.autotileGroup,
        autotileSlot: s.autotileSlot,
      })),
      draftGrid,
      autotileSets
    );
    setAtlasManifest(optimized);
    const savedPct =
      previousArea > 0
        ? Math.max(0, Math.round(((previousArea - optimizedArea) / previousArea) * 100))
        : 0;
    setStatusMessage(
      `Optimized atlas: ${optimized.grid.cols} cols · ${optimized.grid.cellW}×${optimized.grid.cellH}px cells (${optimized.sheetWidth}×${optimized.sheetHeight}px, ${savedPct}% area saved).`
    );
  };

  const handleAssignAutotileSlot = (setId: string, slot: AutotileSlot, spriteKey: string) => {
    pushAtlasUndo();
    const nextSets = autotileSets.map((set) =>
      set.id === setId ? { ...set, slots: { ...set.slots, [slot]: spriteKey } } : set
    );
    const nextManifest = packSpritesFixedGrid(
      atlasManifest.sprites.map((s) => ({
        key: s.key,
        category: s.category,
        w: s.w,
        h: s.h,
        autotileGroup:
          s.autotileGroup === setId && s.autotileSlot === slot ? undefined : s.autotileGroup,
        autotileSlot:
          s.autotileGroup === setId && s.autotileSlot === slot ? undefined : s.autotileSlot,
      })),
      atlasManifest.grid,
      nextSets
    );
    setAtlasManifest(nextManifest);
    setStatusMessage(`Assigned "${spriteKey}" to 3×3 slot ${slot.toUpperCase()} in ${setId}.`);
  };

  const handleCreateAutotileSet = (spec: {
    name: string;
    tileSize: number;
    fillColor: string;
    rimColor: string;
  }): { ok: boolean; error?: string; setId?: string } => {
    const rawName = spec.name.trim();
    if (!rawName) return { ok: false, error: 'Enter a set name.' };
    const id = rawName
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!id) return { ok: false, error: 'Name must include letters or numbers.' };
    if (autotileSets.some((s) => s.id === id)) {
      return { ok: false, error: `Autotile set "${id}" already exists.` };
    }

    pushAtlasUndo();
    const nextCustomSprites = { ...latestCustomSpritesRef.current };
    const newItems: Array<{
      key: string;
      category: SpriteCategory;
      w: number;
      h: number;
      autotileGroup: string;
      autotileSlot: AutotileSlot;
    }> = [];
    const slots = {} as Record<AutotileSlot, string>;

    for (const slot of AUTOTILE_SLOT_ORDER) {
      const spriteKey = `${id}_${slot}`;
      if (atlasManifest.sprites.some((s: SpriteSheetEntry) => s.key === spriteKey)) {
        return { ok: false, error: `Sprite "${spriteKey}" already exists.` };
      }
      slots[slot] = spriteKey;
      const url = createStarterAutotileSlotDataUrl(
        slot,
        spec.fillColor,
        spec.rimColor,
        '#28232d',
        spec.tileSize
      );
      if (url) nextCustomSprites[spriteKey] = url;
      newItems.push({
        key: spriteKey,
        category: 'auto-tiles',
        w: spec.tileSize,
        h: spec.tileSize,
        autotileGroup: id,
        autotileSlot: slot,
      });
    }

    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);

    const newSet: AutotileSetDef = {
      id,
      name: rawName,
      tileSize: spec.tileSize,
      slots,
    };
    const nextSets = [...autotileSets, newSet];
    const nextManifest = packSpritesFixedGrid(
      [
        ...atlasManifest.sprites.map((s) => ({
          key: s.key,
          category: s.category,
          w: s.w,
          h: s.h,
          autotileGroup: s.autotileGroup,
          autotileSlot: s.autotileSlot,
        })),
        ...newItems,
      ],
      atlasManifest.grid,
      nextSets
    );
    setAtlasManifest(nextManifest);
    setSelectedImageSpriteKey(slots.c);
    setSelectedImageSpriteKeys(Object.values(slots));
    setImageWorkspaceKey(slots.c);
    setStatusMessage(`Created 3×3 autotile set "${rawName}" with 9 linked tiles.`);
    return { ok: true, setId: id };
  };

  return {
    pushAtlasUndo,
    handleExportAtlasJson,
    handleCreateCollectionSprite,
    handleDeleteCollectionSprites,
    handleDeleteCollectionSprite,
    handleRenameAtlasSprite,
    handleChangeAtlasSpritesCategory,
    handleMoveAtlasSpritesBatch,
    handleNudgeAtlasSprite,
    handleCopyGameSpritesToMap,
    handleUpdateAtlasGrid,
    handleOptimizeAtlasGrid,
    handleAssignAutotileSlot,
    handleCreateAutotileSet,
  };
}
