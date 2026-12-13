import React from 'react';
import {
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  AutotileSlot,
  computeGridSpanCols,
  moveAtlasSpriteToCell,
  optimizeSpriteGridLayout,
  packSpritesFixedGrid,
  realignSpritesToGrid,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteSheetEntry,
  SpriteGridConfig,
} from '../../../game/atlas';
import { MapCustomUnitDef } from '../../../game/constants';
import { getSpriteDataUrl } from '../../../game/sprites';
import { createStarterAutotileSlotDataUrl, normalizeSpriteCollectionManifest } from '../atlas';
import { createBlankSpriteDataUrl } from '../paint';
import { ObjectOverride } from '../types';
import { AtlasUndoEntry } from './types';

interface UseAtlasEditorActionsParams {
  atlasManifest: SpriteCollectionManifest;
  autotileSets: AutotileSetDef[];
  selectedImageSpriteKey: string;
  imageWorkspaceKey: string;
  latestCustomSpritesRef: React.MutableRefObject<Record<string, string>>;
  latestAtlasManifestRef: React.MutableRefObject<SpriteCollectionManifest>;
  latestSelectedSpriteKeyRef: React.MutableRefObject<string>;
  setAtlasUndoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setAtlasRedoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>>;
  setCustomSprites: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setSelectedImageSpriteKey: React.Dispatch<React.SetStateAction<string>>;
  setImageWorkspaceKey: React.Dispatch<React.SetStateAction<string>>;
  setImageReloadNonce: React.Dispatch<React.SetStateAction<number>>;
  setObjectOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
  setCustomUnits: React.Dispatch<React.SetStateAction<MapCustomUnitDef[]>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
}

export function useAtlasEditorActions(params: UseAtlasEditorActionsParams) {
  const {
    atlasManifest,
    autotileSets,
    selectedImageSpriteKey,
    imageWorkspaceKey,
    latestCustomSpritesRef,
    latestAtlasManifestRef,
    latestSelectedSpriteKeyRef,
    setAtlasUndoStack,
    setAtlasRedoStack,
    setAtlasManifest,
    setCustomSprites,
    setSelectedImageSpriteKey,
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
      },
    ]);
    setAtlasRedoStack([]);
  };

  const handleExportAtlasJson = () => {
    const json = JSON.stringify(atlasManifest, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sprite-collection.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported sprite-collection.json fixed-grid manifest.');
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
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Created sprite "${cleanKey}" (${spec.w}×${spec.h}px) in collection.`);
    return { ok: true };
  };

  const handleDeleteCollectionSprite = (key: string) => {
    if (atlasManifest.sprites.length <= 1) {
      setStatusMessage('At least one sprite must remain in the collection.');
      return;
    }
    pushAtlasUndo();
    const remainingSprites = atlasManifest.sprites.filter((s) => s.key !== key);
    const nextSets: AutotileSetDef[] = autotileSets.map((set) => {
      const updatedSlots = { ...set.slots };
      for (const slot of AUTOTILE_SLOT_ORDER) {
        if (updatedSlots[slot] === key) {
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
    if (latestCustomSpritesRef.current[key]) {
      const nextCustom = { ...latestCustomSpritesRef.current };
      delete nextCustom[key];
      latestCustomSpritesRef.current = nextCustom;
      setCustomSprites(nextCustom);
    }
    if (selectedImageSpriteKey === key) {
      setSelectedImageSpriteKey(nextManifest.sprites[0]?.key ?? '');
      setImageReloadNonce((n) => n + 1);
    }
    if (imageWorkspaceKey === key) {
      setImageWorkspaceKey(nextManifest.sprites[0]?.key ?? '');
    }
    setStatusMessage(`Deleted sprite "${key}" from collection.`);
  };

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
    if (selectedImageSpriteKey === oldKey) {
      setSelectedImageSpriteKey(newKey);
    }
    setStatusMessage(`Renamed sprite "${oldKey}" → "${newKey}".`);
    return { ok: true };
  };

  const handleChangeAtlasSpriteCategory = (key: string, category: SpriteCategory) => {
    pushAtlasUndo();
    setAtlasManifest((curr) => ({
      ...curr,
      sprites: curr.sprites.map((s) => (s.key === key ? { ...s, category } : s)),
    }));
    setStatusMessage(`Moved "${key}" to ${category}.`);
  };

  const handleMoveAtlasSprite = (spriteKey: string, targetCol: number, targetRow: number) => {
    const target = atlasManifest.sprites.find((s) => s.key === spriteKey);
    if (!target) return false;
    const spanCols = computeGridSpanCols(target.w, atlasManifest.grid);
    const clampedCol = Math.max(
      0,
      Math.min(atlasManifest.grid.cols - spanCols, Math.round(targetCol))
    );
    const clampedRow = Math.max(0, Math.round(targetRow));
    if (clampedCol === (target.col ?? 0) && clampedRow === (target.row ?? 0)) {
      return false;
    }
    pushAtlasUndo();
    const nextManifest = moveAtlasSpriteToCell(
      atlasManifest,
      spriteKey,
      clampedCol,
      clampedRow,
      autotileSets
    );
    setAtlasManifest(nextManifest);
    const moved = nextManifest.sprites.find((s) => s.key === spriteKey);
    setStatusMessage(
      `Moved "${spriteKey}" to grid (${moved?.col ?? clampedCol}, ${moved?.row ?? clampedRow}).`
    );
    return true;
  };

  const handleNudgeAtlasSprite = (dxCols: number, dyRows: number): boolean => {
    if (!selectedImageSpriteKey) return false;
    const current = atlasManifest.sprites.find((s) => s.key === selectedImageSpriteKey);
    if (!current) return false;
    return handleMoveAtlasSprite(
      current.key,
      (current.col ?? 0) + dxCols,
      (current.row ?? 0) + dyRows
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
    setStatusMessage(`Created 3×3 autotile set "${rawName}" with 9 linked tiles.`);
    return { ok: true, setId: id };
  };

  return {
    pushAtlasUndo,
    handleExportAtlasJson,
    handleCreateCollectionSprite,
    handleDeleteCollectionSprite,
    handleRenameAtlasSprite,
    handleChangeAtlasSpriteCategory,
    handleMoveAtlasSprite,
    handleNudgeAtlasSprite,
    handleUpdateAtlasGrid,
    handleOptimizeAtlasGrid,
    handleAssignAutotileSlot,
    handleCreateAutotileSet,
  };
}
