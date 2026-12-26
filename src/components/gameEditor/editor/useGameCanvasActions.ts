import React from 'react';
import {
  AutotileSetDef,
  packSpritesFixedGrid,
  SpriteCollectionManifest,
  SpriteSheetEntry,
} from '../../../app/atlas';
import {
  cloneGameData,
  CustomTileLayerDef,
  getGamePaths,
  MapCustomUnitDef,
  MapData,
  MapEditorLayerSettings,
  MapMirrorAxis,
  MapPath,
  MapPathScatterSettings,
  ProceduralMapObject,
} from '../../../app/constants';
import {
  createDefaultGameActionRules,
  createEmptyGameActionRule,
  createRuleElementId,
  isPointInClosedPolygon,
  MapActionRule,
  RuleUnitKindFilter,
} from '../../../app/gameActions';
import { getSpriteDataUrl } from '../../../app/sprites';
import { normalizeSpriteCollectionManifest } from '../atlas';
import {
  applyCutPathFromBaseGame,
  cloneRuleForClipboard,
  collectAllEntitiesInObjectLayer,
  computeImageRegionFromBox,
  copyPathsFromSelection,
  copyTilesFromGame,
  cutTilesFromSnapshot,
  EditorClipboardData,
  isClipboardCompatibleWithMode,
  pastePathFromClipboard,
  pasteTilesToSnapshot,
  serializeEntitiesToClipboardItems,
  snapCoordToTileCenter,
} from '../clipboard';
import {
  collectObjectsInSelection,
  eraseAtPointSnapshot,
  placeObjectSnapshot,
} from '../object';
import { createBlankSpriteDataUrl, ImageBox } from '../paint';
import {
  applyPathPaintSnapshot,
  buildPathEntity,
  buildPathPointEntity,
  findPathLineHit,
  findPathPointHit,
} from '../path';
import {
  applyTileAreaSnapshot,
  buildInspectedTileEntity,
  floodFillTileSnapshot,
  paintTileSnapshot,
  TileArea,
} from '../tiles';
import {
  ActionPickTarget,
  cloneSnapshot,
  DEBRIS_ITEMS,
  EditorLayerMode,
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  LayerKey,
  mirrorGridCell,
  mirrorWorldPoint,
  ObjectLayerKey,
  ObjectOverride,
  PaletteItem,
  PlacedMapItem,
  PROP_ITEMS,
  SelectedMapEntity,
  SelectionDrag,
  syncLaneFromPaths,
  TERRAIN_ITEMS,
  TERRAIN_SPRITE_IDS,
  UNIT_ITEMS,
  UnitTab,
} from '../types';
import { findClosedPathHit, findMirroredTwinPath } from './pathUtils';
import { AtlasUndoEntry, ImageUndoEntry, ObjectDragState } from './types';

interface UseMapCanvasActionsParams {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  undoStack: EditorSnapshot[];
  redoStack: EditorSnapshot[];
  imageUndoStack: ImageUndoEntry[];
  imageRedoStack: ImageUndoEntry[];
  atlasUndoStack: AtlasUndoEntry[];
  atlasRedoStack: AtlasUndoEntry[];
  editorMode: EditorMode;
  activeTool: EditorToolId;
  unitTab: UnitTab;
  selectedBrushId: string;
  activeBrush: PaletteItem;
  mirrorSymmetry: boolean;
  mirrorAxis: MapMirrorAxis;
  showLanePath: boolean;
  hidePathLines: boolean;
  showPathRegions: boolean;
  selectedLayerMode: EditorLayerMode;
  selectedLayerKey: LayerKey;
  selectedTileLayerId: string;
  activeTileLayerName: string;
  layerSettings: MapEditorLayerSettings;
  layersVisible: Record<LayerKey, boolean>;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  customTileLayers: CustomTileLayerDef[];
  customUnits: MapCustomUnitDef[];
  activeUnitItems: PaletteItem[];
  allEditorPaletteItems: PaletteItem[];
  visibleUnitItems: PaletteItem[];
  allTileItems: PaletteItem[];
  objectOverrides: Record<string, ObjectOverride>;
  objectEditorItemId: string;
  mapPaths: MapPath[];
  visibleMapPaths: MapPath[];
  selectedPathId: string | null;
  selectedPathObj: MapPath | null;
  activePathScatter: MapPathScatterSettings;
  selectedPathScatteredObjects: ProceduralMapObject[];
  mapActions: MapActionRule[];
  selectedRuleId: string | null;
  selectedRule: MapActionRule | null;
  pickTarget: ActionPickTarget;
  atlasManifest: SpriteCollectionManifest;
  autotileSets: AutotileSetDef[];
  selectedImageSprite: SpriteSheetEntry | undefined;
  imageReady: boolean;
  selectedPixelArea: ImageBox | null;
  selectedTileArea: TileArea | null;
  selectedEntity: SelectedMapEntity;
  boxSelectedEntities: SelectedMapEntity[];
  hoverCoords: { x: number; y: number; col: number; row: number } | null;
  selectionBox: { x1: number; y1: number; x2: number; y2: number } | null;
  snapObjectsToGrid: boolean;
  snapPathsToGrid: boolean;
  editorClipboard: EditorClipboardData | null;
  baseDebrisByTile: Map<string, string>;
  effectiveDebrisByTile: Map<string, string>;
  worldCellSize: number;
  worldTilesX: number;
  worldTilesY: number;
  worldWidth: number;
  worldHeight: number;
  imageCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  latestCustomSpritesRef: React.MutableRefObject<Record<string, string>>;
  latestAtlasManifestRef: React.MutableRefObject<SpriteCollectionManifest>;
  latestSelectedSpriteKeyRef: React.MutableRefObject<string>;
  latestSelectedSpriteKeysRef: React.MutableRefObject<string[]>;
  isPaintingRef: React.MutableRefObject<boolean>;
  strokePaintedKeysRef: React.MutableRefObject<Set<string>>;
  selectionDragRef: React.MutableRefObject<SelectionDrag | null>;
  objectDragRef: React.MutableRefObject<ObjectDragState | null>;
  imageSelectionDragRef: React.MutableRefObject<{ x: number; y: number } | null>;
  saveCurrentModeScroll: () => void;
  onStartTouchPan?: (
    clientX: number,
    clientY: number,
    pointerId: number,
    targetEl?: HTMLElement | null,
    onTapWithoutPan?: () => void
  ) => void;
  commitImageEdit: (statusText?: string) => string | null;
  handleDeleteCollectionSprite: (key: string) => void;
  setBaseMap: React.Dispatch<React.SetStateAction<MapData>>;
  setSnapshot: React.Dispatch<React.SetStateAction<EditorSnapshot>>;
  setUndoStack: React.Dispatch<React.SetStateAction<EditorSnapshot[]>>;
  setRedoStack: React.Dispatch<React.SetStateAction<EditorSnapshot[]>>;
  setImageUndoStack: React.Dispatch<React.SetStateAction<ImageUndoEntry[]>>;
  setImageRedoStack: React.Dispatch<React.SetStateAction<ImageUndoEntry[]>>;
  setAtlasUndoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setAtlasRedoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setCustomSprites: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setSelectedImageSpriteKey: React.Dispatch<React.SetStateAction<string>>;
  setSelectedImageSpriteKeys: React.Dispatch<React.SetStateAction<string[]>>;
  setImageReloadNonce: React.Dispatch<React.SetStateAction<number>>;
  setAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>>;
  setSelectedPixelArea: React.Dispatch<React.SetStateAction<ImageBox | null>>;
  setSelectedTileArea: React.Dispatch<React.SetStateAction<TileArea | null>>;
  setSelectedTileLayerId: React.Dispatch<React.SetStateAction<string>>;
  setEditorClipboard: React.Dispatch<React.SetStateAction<EditorClipboardData | null>>;
  setSelectedPathId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEntity: React.Dispatch<React.SetStateAction<SelectedMapEntity>>;
  setBoxSelectedEntities: React.Dispatch<React.SetStateAction<SelectedMapEntity[]>>;
  setMapActions: React.Dispatch<React.SetStateAction<MapActionRule[]>>;
  setSelectedRuleId: React.Dispatch<React.SetStateAction<string | null>>;
  setPickTarget: React.Dispatch<React.SetStateAction<ActionPickTarget>>;
  setEditorMode: React.Dispatch<React.SetStateAction<EditorMode>>;
  setSelectedLayerMode: React.Dispatch<React.SetStateAction<EditorLayerMode>>;
  setSelectedLayerKey: React.Dispatch<React.SetStateAction<LayerKey>>;
  setSelectedBrushId: React.Dispatch<React.SetStateAction<string>>;
  setActiveTool: React.Dispatch<React.SetStateAction<EditorToolId>>;
  setLayersVisible: React.Dispatch<React.SetStateAction<Record<LayerKey, boolean>>>;
  setLayerSettings: React.Dispatch<React.SetStateAction<MapEditorLayerSettings>>;
  setUnitTab: React.Dispatch<React.SetStateAction<UnitTab>>;
  setObjectLayersVisible: React.Dispatch<React.SetStateAction<Record<ObjectLayerKey, boolean>>>;
  setImageSelectionBox: React.Dispatch<React.SetStateAction<ImageBox | null>>;
  setSelectionBox: React.Dispatch<
    React.SetStateAction<{ x1: number; y1: number; x2: number; y2: number } | null>
  >;
  setObjectEditorItemId: React.Dispatch<React.SetStateAction<string>>;
  setCustomUnits: React.Dispatch<React.SetStateAction<MapCustomUnitDef[]>>;
  setRemovedPaletteUnitIds: React.Dispatch<React.SetStateAction<string[]>>;
  setHoverCoords: React.Dispatch<
    React.SetStateAction<{ x: number; y: number; col: number; row: number } | null>
  >;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
}

export function useGameCanvasActions(params: UseMapCanvasActionsParams) {
  const {
    baseMap,
    snapshot,
    undoStack,
    redoStack,
    imageUndoStack,
    imageRedoStack,
    atlasUndoStack,
    atlasRedoStack,
    editorMode,
    activeTool,
    unitTab,
    selectedBrushId,
    activeBrush,
    mirrorSymmetry,
    mirrorAxis,
    showLanePath,
    hidePathLines,
    showPathRegions,
    selectedLayerMode,
    selectedLayerKey,
    selectedTileLayerId,
    activeTileLayerName,
    layerSettings,
    objectLayersVisible,
    customTileLayers,
    customUnits,
    activeUnitItems,
    allEditorPaletteItems,
    visibleUnitItems,
    allTileItems,
    objectOverrides,
    objectEditorItemId,
    mapPaths,
    visibleMapPaths,
    selectedPathId,
    selectedPathObj,
    activePathScatter,
    selectedPathScatteredObjects,
    mapActions,
    selectedRuleId,
    selectedRule,
    pickTarget,
    atlasManifest,
    autotileSets,
    selectedImageSprite,
    imageReady,
    selectedPixelArea,
    selectedTileArea,
    selectedEntity,
    boxSelectedEntities,
    snapObjectsToGrid,
    snapPathsToGrid,
    editorClipboard,
    baseDebrisByTile,
    effectiveDebrisByTile,
    worldCellSize,
    worldTilesX,
    worldTilesY,
    worldWidth,
    worldHeight,
    imageCanvasRef,
    latestCustomSpritesRef,
    latestAtlasManifestRef,
    latestSelectedSpriteKeyRef,
    latestSelectedSpriteKeysRef,
    isPaintingRef,
    strokePaintedKeysRef,
    selectionDragRef,
    objectDragRef,
    imageSelectionDragRef,
    saveCurrentModeScroll,
    onStartTouchPan,
    commitImageEdit,
    handleDeleteCollectionSprite,
    setBaseMap,
    setSnapshot,
    setUndoStack,
    setRedoStack,
    setImageUndoStack,
    setImageRedoStack,
    setAtlasUndoStack,
    setAtlasRedoStack,
    setCustomSprites,
    setSelectedImageSpriteKey,
    setSelectedImageSpriteKeys,
    setImageReloadNonce,
    setAtlasManifest,
    setSelectedPixelArea,
    setSelectedTileArea,
    setSelectedTileLayerId,
    setEditorClipboard,
    setSelectedPathId,
    setSelectedEntity,
    setBoxSelectedEntities,
    setMapActions,
    setSelectedRuleId,
    setPickTarget,
    setEditorMode,
    setSelectedLayerMode,
    setSelectedLayerKey,
    setSelectedBrushId,
    setActiveTool,
    setLayersVisible,
    setLayerSettings,
    setUnitTab,
    setObjectLayersVisible,
    setImageSelectionBox,
    setSelectionBox,
    setObjectEditorItemId,
    setCustomUnits,
    setRemovedPaletteUnitIds,
    setHoverCoords,
    setStatusMessage,
  } = params;

  const stopPainting = () => {
    isPaintingRef.current = false;
    strokePaintedKeysRef.current.clear();
  };

  const commitSnapshot = (next: EditorSnapshot) => {
    setUndoStack((prev) => [...prev.slice(-29), cloneSnapshot(snapshot)]);
    setRedoStack([]);
    setSnapshot(next);
  };

  const updateSelectedPathScatter = (
    updater: (current: MapPathScatterSettings) => MapPathScatterSettings
  ) => {
    if (!selectedPathObj) return;
    const targetPathId = selectedPathObj.id;
    const nextScatter = updater({
      ...activePathScatter,
      unitTypes: [...activePathScatter.unitTypes],
    });
    setBaseMap((current) => {
      const next = cloneGameData(current);
      const currentPaths = getGamePaths(next);
      const hasPerPathScatter = currentPaths.some((p) => p.scatter !== undefined);
      const nextPaths = currentPaths.map((p, idx) => {
        if (p.id === targetPathId) {
          return {
            ...p,
            scatter: {
              ...nextScatter,
              unitTypes: [...nextScatter.unitTypes],
            },
          };
        }
        if (
          !hasPerPathScatter &&
          idx === 0 &&
          layerSettings.objects.procedural &&
          p.scatter === undefined
        ) {
          return {
            ...p,
            scatter: {
              ...layerSettings.objects,
              unitTypes: [...layerSettings.objects.unitTypes],
            },
          };
        }
        return p;
      });
      return syncLaneFromPaths(next, nextPaths);
    });
    setLayerSettings((current) => ({
      ...current,
      objects: {
        ...nextScatter,
        unitTypes: [...nextScatter.unitTypes],
      },
    }));
  };

  const handleReseedSelectedPathScatter = () => {
    if (!selectedPathObj) return;
    updateSelectedPathScatter((current) => ({
      ...current,
      seed: ((current.seed ?? 0) + 1) % 10000,
    }));
    setStatusMessage(`Reseeded scattered objects for ${selectedPathObj.name}.`);
  };

  const handleStampScatteredUnits = () => {
    if (!selectedPathObj || selectedPathScatteredObjects.length === 0) return;
    let next = cloneSnapshot(snapshot);
    let stampedCount = 0;
    for (const procObj of selectedPathScatteredObjects) {
      const paletteItem = allEditorPaletteItems.find((item) => item.id === procObj.itemId);
      if (!paletteItem || paletteItem.paletteKind === 'terrain') {
        continue;
      }
      if (paletteItem.paletteKind === 'debris') {
        const col = Math.max(0, Math.min(worldTilesX - 1, Math.floor(procObj.x / worldCellSize)));
        const row = Math.max(0, Math.min(worldTilesY - 1, Math.floor(procObj.y / worldCellSize)));
        next.paintedDebris[`${col},${row}`] = paletteItem.id;
        stampedCount++;
        continue;
      }
      const res = placeObjectSnapshot({
        snapshot: next,
        item: paletteItem,
        x: procObj.x,
        y: procObj.y,
        mirrorSymmetry: false,
        mirrorAxis,
        objectOverrides,
        paletteItems: allEditorPaletteItems,
        worldWidth,
        worldHeight,
      });
      next = res.next;
      stampedCount++;
    }
    if (stampedCount === 0) return;
    commitSnapshot(next);
    updateSelectedPathScatter((current) => ({
      ...current,
      procedural: false,
    }));
    setStatusMessage(
      `Stamped ${stampedCount} scattered object${stampedCount === 1 ? '' : 's'} from ${selectedPathObj.name} onto the map.`
    );
  };

  const handleUpdateActionRule = (
    ruleId: string,
    updater: (rule: MapActionRule) => MapActionRule
  ) => {
    setMapActions((current) => current.map((rule) => (rule.id === ruleId ? updater(rule) : rule)));
  };

  const handleCreateActionRule = () => {
    const created = createEmptyGameActionRule(mapActions.length + 1);
    setMapActions((current) => [...current, created]);
    setSelectedRuleId(created.id);
    setPickTarget(null);
    setStatusMessage(`Created action rule "${created.name}".`);
  };

  const handleDeleteActionRule = (ruleId: string) => {
    const target = mapActions.find((r) => r.id === ruleId);
    const remaining = mapActions.filter((r) => r.id !== ruleId);
    setMapActions(remaining);
    if (selectedRuleId === ruleId) {
      setSelectedRuleId(remaining[0]?.id ?? null);
    }
    if (pickTarget?.ruleId === ruleId) {
      setPickTarget(null);
    }
    if (target) setStatusMessage(`Deleted action rule "${target.name}".`);
  };

  const handleDuplicateActionRule = (ruleId: string) => {
    const source = mapActions.find((r) => r.id === ruleId);
    if (!source) return;
    const copy: MapActionRule = {
      id: createRuleElementId('rule'),
      name: `${source.name} Copy`,
      enabled: source.enabled,
      triggers: source.triggers.map((t) => ({ ...t, id: createRuleElementId('trig') })),
      conditions: source.conditions.map((c) => ({ ...c, id: createRuleElementId('cond') })),
      actions: source.actions.map((a) => ({ ...a, id: createRuleElementId('act') })),
    };
    setMapActions((current) => [...current, copy]);
    setSelectedRuleId(copy.id);
    setStatusMessage(`Duplicated "${source.name}".`);
  };

  const handleMoveActionRule = (ruleId: string, delta: -1 | 1) => {
    setMapActions((current) => {
      const idx = current.findIndex((r) => r.id === ruleId);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleToggleActionRuleEnabled = (ruleId: string) => {
    let nextEnabled = true;
    setMapActions((current) =>
      current.map((r) => {
        if (r.id !== ruleId) return r;
        nextEnabled = !r.enabled;
        return { ...r, enabled: nextEnabled };
      })
    );
    const name = mapActions.find((r) => r.id === ruleId)?.name ?? 'Rule';
    setStatusMessage(`${nextEnabled ? 'Enabled' : 'Disabled'} action rule "${name}".`);
  };

  const handleResetDefaultActionRules = () => {
    const defaults = createDefaultGameActionRules();
    setMapActions(defaults);
    setSelectedRuleId(defaults[0]?.id ?? null);
    setPickTarget(null);
    setStatusMessage('Restored default MOBA map action rules.');
  };

  const handleUndo = () => {
    if (editorMode === 'image') {
      if (imageUndoStack.length === 0) {
        setStatusMessage('Nothing left to undo.');
        return;
      }
      const previous = imageUndoStack[imageUndoStack.length - 1];
      const currentCustomSprites = { ...latestCustomSpritesRef.current };
      setImageRedoStack((prev) => [
        ...prev,
        {
          spriteKey: previous.spriteKey,
          selectedSpriteKeys: [...latestSelectedSpriteKeysRef.current],
          customSprites: currentCustomSprites,
        },
      ]);
      setImageUndoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = previous.customSprites;
      setCustomSprites(previous.customSprites);
      setSelectedImageSpriteKey(previous.spriteKey);
      if (previous.selectedSpriteKeys?.length) {
        setSelectedImageSpriteKeys(previous.selectedSpriteKeys);
      }
      setImageReloadNonce((n) => n + 1);
      setStatusMessage(`Undid image edit on "${previous.spriteKey}".`);
      return;
    }
    if (editorMode === 'atlas') {
      if (atlasUndoStack.length === 0) {
        setStatusMessage('Nothing left to undo in Atlas.');
        return;
      }
      const previous = atlasUndoStack[atlasUndoStack.length - 1];
      setAtlasRedoStack((prev) => [
        ...prev,
        {
          manifest: normalizeSpriteCollectionManifest(latestAtlasManifestRef.current),
          customSprites: { ...latestCustomSpritesRef.current },
          selectedSpriteKey: latestSelectedSpriteKeyRef.current,
          selectedSpriteKeys: [...latestSelectedSpriteKeysRef.current],
        },
      ]);
      setAtlasUndoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = previous.customSprites;
      setCustomSprites(previous.customSprites);
      setAtlasManifest(previous.manifest);
      const nextPrimary = previous.manifest.sprites.some((s) => s.key === previous.selectedSpriteKey)
        ? previous.selectedSpriteKey
        : previous.manifest.sprites[0]?.key ?? '';
      setSelectedImageSpriteKey(nextPrimary);
      if (previous.selectedSpriteKeys?.length) {
        const valid = previous.selectedSpriteKeys.filter((k) =>
          previous.manifest.sprites.some((s) => s.key === k)
        );
        setSelectedImageSpriteKeys(valid.length > 0 ? valid : nextPrimary ? [nextPrimary] : []);
      }
      setImageReloadNonce((n) => n + 1);
      setStatusMessage('Undid atlas edit.');
      return;
    }
    if (undoStack.length === 0) {
      setStatusMessage('Nothing left to undo.');
      return;
    }
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev, cloneSnapshot(snapshot)]);
    setUndoStack((prev) => prev.slice(0, -1));
    setSnapshot(previous);
    setStatusMessage('Undid last map edit.');
  };

  const handleRedo = () => {
    if (editorMode === 'image') {
      if (imageRedoStack.length === 0) {
        setStatusMessage('Nothing left to redo.');
        return;
      }
      const restored = imageRedoStack[imageRedoStack.length - 1];
      const currentCustomSprites = { ...latestCustomSpritesRef.current };
      setImageUndoStack((prev) => [
        ...prev,
        {
          spriteKey: restored.spriteKey,
          selectedSpriteKeys: [...latestSelectedSpriteKeysRef.current],
          customSprites: currentCustomSprites,
        },
      ]);
      setImageRedoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = restored.customSprites;
      setCustomSprites(restored.customSprites);
      setSelectedImageSpriteKey(restored.spriteKey);
      if (restored.selectedSpriteKeys?.length) {
        setSelectedImageSpriteKeys(restored.selectedSpriteKeys);
      }
      setImageReloadNonce((n) => n + 1);
      setStatusMessage(`Redid image edit on "${restored.spriteKey}".`);
      return;
    }
    if (editorMode === 'atlas') {
      if (atlasRedoStack.length === 0) {
        setStatusMessage('Nothing left to redo in Atlas.');
        return;
      }
      const restored = atlasRedoStack[atlasRedoStack.length - 1];
      setAtlasUndoStack((prev) => [
        ...prev,
        {
          manifest: normalizeSpriteCollectionManifest(latestAtlasManifestRef.current),
          customSprites: { ...latestCustomSpritesRef.current },
          selectedSpriteKey: latestSelectedSpriteKeyRef.current,
          selectedSpriteKeys: [...latestSelectedSpriteKeysRef.current],
        },
      ]);
      setAtlasRedoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = restored.customSprites;
      setCustomSprites(restored.customSprites);
      setAtlasManifest(restored.manifest);
      const nextPrimary = restored.manifest.sprites.some((s) => s.key === restored.selectedSpriteKey)
        ? restored.selectedSpriteKey
        : restored.manifest.sprites[0]?.key ?? '';
      setSelectedImageSpriteKey(nextPrimary);
      if (restored.selectedSpriteKeys?.length) {
        const valid = restored.selectedSpriteKeys.filter((k) =>
          restored.manifest.sprites.some((s) => s.key === k)
        );
        setSelectedImageSpriteKeys(valid.length > 0 ? valid : nextPrimary ? [nextPrimary] : []);
      }
      setImageReloadNonce((n) => n + 1);
      setStatusMessage('Redid atlas edit.');
      return;
    }
    if (redoStack.length === 0) {
      setStatusMessage('Nothing left to redo.');
      return;
    }
    const restored = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, cloneSnapshot(snapshot)]);
    setRedoStack((prev) => prev.slice(0, -1));
    setSnapshot(restored);
    setStatusMessage('Redid map edit.');
  };

  const handleCopyOrCutSelection = (isCut: boolean) => {
    const labelVerb = isCut ? 'Cut' : 'Copied';

    if (editorMode === 'image') {
      const canvas = imageCanvasRef.current;
      if (!selectedImageSprite || !imageReady || !canvas) {
        setStatusMessage('Open a sprite in Image mode first.');
        return;
      }
      const rect = selectedPixelArea
        ? computeImageRegionFromBox(selectedPixelArea)
        : { x: 0, y: 0, w: canvas.width, h: canvas.height };
      const offscreen = document.createElement('canvas');
      offscreen.width = rect.w;
      offscreen.height = rect.h;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) {
        setStatusMessage('Canvas rendering unavailable for clipboard copy.');
        return;
      }
      offCtx.imageSmoothingEnabled = false;
      offCtx.drawImage(canvas, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
      const dataUrl = offscreen.toDataURL('image/png');
      setEditorClipboard({
        mode: 'image',
        dataUrl,
        w: rect.w,
        h: rect.h,
        originX: rect.x,
        originY: rect.y,
        isPartial: Boolean(selectedPixelArea),
        sourceSpriteKey: selectedImageSprite.key,
      });
      if (isCut) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
          commitImageEdit(
            selectedPixelArea
              ? `Cut ${rect.w}×${rect.h} px from "${selectedImageSprite.key}".`
              : `Cut sprite image "${selectedImageSprite.key}".`
          );
        }
      } else {
        setStatusMessage(
          selectedPixelArea
            ? `Copied ${rect.w}×${rect.h} px region from "${selectedImageSprite.key}".`
            : `Copied sprite image "${selectedImageSprite.key}".`
        );
      }
      return;
    }

    if (editorMode === 'atlas') {
      if (!selectedImageSprite) {
        setStatusMessage('Select a sprite cell in the atlas first.');
        return;
      }
      const url =
        latestCustomSpritesRef.current[selectedImageSprite.key] ??
        getSpriteDataUrl(selectedImageSprite.key) ??
        createBlankSpriteDataUrl(selectedImageSprite.w, selectedImageSprite.h);
      setEditorClipboard({
        mode: 'atlas',
        entry: { ...selectedImageSprite },
        dataUrl: url,
      });
      if (isCut) {
        if (atlasManifest.sprites.length <= 1) {
          setStatusMessage('Copied sprite; cannot cut the last remaining atlas sprite.');
          return;
        }
        handleDeleteCollectionSprite(selectedImageSprite.key);
        setStatusMessage(`Cut "${selectedImageSprite.key}" from atlas.`);
      } else {
        setStatusMessage(`Copied atlas sprite "${selectedImageSprite.key}".`);
      }
      return;
    }

    if (editorMode === 'tiles') {
      const copied = copyTilesFromGame({
        baseMap,
        snapshot,
        selectedTileLayerId,
        selectedTileArea,
      });
      if (!copied) {
        setStatusMessage('No tiles found in selected layer or region.');
        return;
      }
      setEditorClipboard(copied);
      if (isCut) {
        const { next, removedCount } = cutTilesFromSnapshot({
          baseMap,
          snapshot,
          selectedTileLayerId,
          selectedTileArea,
        });
        if (removedCount > 0) commitSnapshot(next);
        setStatusMessage(
          `Cut ${copied.cells.length} tile${copied.cells.length === 1 ? '' : 's'} from ${
            selectedTileArea ? 'selected region' : activeTileLayerName
          }.`
        );
      } else {
        setStatusMessage(
          `Copied ${copied.cells.length} tile${copied.cells.length === 1 ? '' : 's'} from ${
            selectedTileArea ? 'selected region' : activeTileLayerName
          }.`
        );
      }
      return;
    }

    if (editorMode === 'paths') {
      const { clipboard, pointRefsToCut, wholePathIdToCut } = copyPathsFromSelection({
        mapPaths,
        selectedPathId,
        selectedEntity,
        boxSelectedEntities,
      });
      if (!clipboard) {
        setStatusMessage('Select path points or a path first.');
        return;
      }
      setEditorClipboard(clipboard);
      if (isCut) {
        const { nextBaseMap } = applyCutPathFromBaseGame({
          baseMap,
          pointRefsToCut,
          wholePathIdToCut,
        });
        setBaseMap(nextBaseMap);
        const remainingPaths = getGamePaths(nextBaseMap);
        setBoxSelectedEntities([]);
        if (wholePathIdToCut) {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Path Cut',
            kind: 'Path Selection',
            behavior: 'Press Ctrl+V to paste path',
            x: 0,
            y: 0,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        } else {
          const remaining = selectedPathId
            ? remainingPaths.find((p) => p.id === selectedPathId) ?? null
            : null;
          if (remaining) {
            setSelectedEntity(buildPathEntity(remaining, layerSettings.path.width));
          } else {
            setSelectedPathId(null);
            setSelectedEntity({
              source: 'none',
              title: 'Points Cut',
              kind: 'Path Selection',
              behavior: 'Press Ctrl+V to paste connected path',
              x: 0,
              y: 0,
              radius: 0,
              spriteKey: 'ui_icon_path',
            });
          }
        }
        setStatusMessage(
          `Cut ${clipboard.points.length} path point${clipboard.points.length === 1 ? '' : 's'}.`
        );
      } else {
        setStatusMessage(
          clipboard.isPartialPoints
            ? `Copied ${clipboard.points.length} selected point${clipboard.points.length === 1 ? '' : 's'} (reconnected by index order).`
            : `Copied path (${clipboard.points.length} points).`
        );
      }
      return;
    }

    if (editorMode === 'objects') {
      const isObjectSource = (src?: SelectedMapEntity['source']) =>
        src === 'placed' ||
        src === 'obstacle' ||
        src === 'building' ||
        src === 'camp' ||
        src === 'structure' ||
        src === 'debris';

      const selectedObjects = boxSelectedEntities.filter((e) => isObjectSource(e.source));
      const targets =
        selectedObjects.length > 0
          ? selectedObjects
          : isObjectSource(selectedEntity.source)
            ? [selectedEntity]
            : collectAllEntitiesInObjectLayer({
                layer: unitTab,
                baseMap,
                snapshot,
                effectiveDebrisByTile,
                objectOverrides,
                allPaletteItems: allEditorPaletteItems,
              });

      if (targets.length === 0) {
        setStatusMessage(`No selected units or objects in the ${unitTab} layer.`);
        return;
      }

      const items = serializeEntitiesToClipboardItems({
        entities: targets,
        snapshot,
        objectOverrides,
        allPaletteItems: allEditorPaletteItems,
      });

      setEditorClipboard({
        mode: 'objects',
        sourceLayer: unitTab,
        items,
        pasteCount: 0,
      });

      if (isCut) {
        const next = cloneSnapshot(snapshot);
        const placedIds = new Set<string>();
        const obsIndices = new Set<number>();
        const buildingIndices = new Set<number>();
        const campIds = new Set<string>();
        const structureIds = new Set<string>();
        const debrisKeys = new Set<string>();

        for (const ent of targets) {
          if (!ent.id) continue;
          if (ent.source === 'placed') placedIds.add(ent.id);
          else if (ent.source === 'obstacle') {
            const idx = Number(ent.id);
            if (Number.isInteger(idx)) obsIndices.add(idx);
          } else if (ent.source === 'building') {
            const idx = Number(ent.id);
            if (Number.isInteger(idx)) buildingIndices.add(idx);
          } else if (ent.source === 'camp') campIds.add(ent.id);
          else if (ent.source === 'structure') structureIds.add(ent.id);
          else if (ent.source === 'debris') debrisKeys.add(ent.id);
        }

        next.placedItems = next.placedItems.filter((p) => !placedIds.has(p.id));
        next.removedObstacleIndices.push(
          ...[...obsIndices].filter((idx) => !next.removedObstacleIndices.includes(idx))
        );
        next.removedBuildingIndices.push(
          ...[...buildingIndices].filter((idx) => !next.removedBuildingIndices.includes(idx))
        );
        next.removedCampIds.push(...[...campIds].filter((id) => !next.removedCampIds.includes(id)));
        next.removedStructureIds ??= [];
        next.removedStructureIds.push(
          ...[...structureIds].filter((id) => !next.removedStructureIds.includes(id))
        );
        debrisKeys.forEach((key) => {
          if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
          else delete next.paintedDebris[key];
        });

        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'Objects Cut',
          kind: 'Object Selection',
          behavior: 'Press Ctrl+V to paste',
          x: 0,
          y: 0,
          radius: 24,
          spriteKey: 'ui_icon_select',
        });
      }

      setStatusMessage(
        `${labelVerb} ${items.length} ${
          selectedObjects.length > 0 || isObjectSource(selectedEntity.source) ? 'selected' : unitTab
        } object${items.length === 1 ? '' : 's'}.`
      );
      return;
    }

    if (editorMode === 'actions') {
      if (!selectedRule) {
        setStatusMessage('Select an action rule first.');
        return;
      }
      setEditorClipboard({
        mode: 'actions',
        rule: cloneRuleForClipboard(selectedRule),
      });
      if (isCut) {
        handleDeleteActionRule(selectedRule.id);
        setStatusMessage(`Cut action rule "${selectedRule.name}".`);
      } else {
        setStatusMessage(`Copied action rule "${selectedRule.name}".`);
      }
    }
  };

  const handlePasteSelection = () => {
    if (!editorClipboard) {
      setStatusMessage('Clipboard is empty.');
      return;
    }
    if (!isClipboardCompatibleWithMode(editorClipboard, editorMode)) {
      setStatusMessage(
        `Clipboard holds ${editorClipboard.mode} data. Switch to ${editorClipboard.mode} mode to paste.`
      );
      return;
    }

    if (editorClipboard.mode === 'image') {
      const canvas = imageCanvasRef.current;
      if (!selectedImageSprite || !imageReady || !canvas) {
        setStatusMessage('Open a sprite in Image mode first.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const liveCanvas = imageCanvasRef.current;
        const ctx = liveCanvas?.getContext('2d');
        if (!liveCanvas || !ctx) return;
        const destX = selectedPixelArea
          ? selectedPixelArea.x1
          : editorClipboard.isPartial && editorClipboard.originX < liveCanvas.width
            ? editorClipboard.originX
            : 0;
        const destY = selectedPixelArea
          ? selectedPixelArea.y1
          : editorClipboard.isPartial && editorClipboard.originY < liveCanvas.height
            ? editorClipboard.originY
            : 0;
        ctx.imageSmoothingEnabled = false;
        if (!editorClipboard.isPartial && !selectedPixelArea) {
          ctx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
        }
        ctx.drawImage(img, destX, destY);
        if (editorClipboard.isPartial || selectedPixelArea) {
          setSelectedPixelArea({
            x1: destX,
            y1: destY,
            x2: Math.min(liveCanvas.width - 1, destX + editorClipboard.w - 1),
            y2: Math.min(liveCanvas.height - 1, destY + editorClipboard.h - 1),
          });
        }
        commitImageEdit(
          `Pasted ${editorClipboard.w}×${editorClipboard.h} px into "${selectedImageSprite.key}".`
        );
      };
      img.src = editorClipboard.dataUrl;
      return;
    }

    if (editorClipboard.mode === 'atlas') {
      setAtlasUndoStack((prev) => [
        ...prev.slice(-29),
        {
          manifest: normalizeSpriteCollectionManifest(latestAtlasManifestRef.current),
          customSprites: { ...latestCustomSpritesRef.current },
          selectedSpriteKey: latestSelectedSpriteKeyRef.current,
        },
      ]);
      setAtlasRedoStack([]);
      const baseKey = editorClipboard.entry.key.replace(/_copy(_\d+)?$/, '') + '_copy';
      let newKey = baseKey;
      let suffix = 2;
      while (atlasManifest.sprites.some((s) => s.key === newKey)) {
        newKey = `${baseKey}_${suffix++}`;
      }
      const nextCustomSprites = {
        ...latestCustomSpritesRef.current,
        [newKey]: editorClipboard.dataUrl,
      };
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
          {
            key: newKey,
            category: editorClipboard.entry.category,
            w: editorClipboard.entry.w,
            h: editorClipboard.entry.h,
          },
        ],
        atlasManifest.grid,
        autotileSets
      );
      setAtlasManifest(nextManifest);
      setSelectedImageSpriteKey(newKey);
      setImageReloadNonce((n) => n + 1);
      setStatusMessage(`Pasted sprite "${newKey}" into atlas.`);
      return;
    }

    if (editorClipboard.mode === 'tiles') {
      let anchorCol = editorClipboard.originCol;
      let anchorRow = editorClipboard.originRow;
      let shouldAdvancePasteCount = false;

      if (selectedTileArea) {
        anchorCol = Math.min(selectedTileArea.col1, selectedTileArea.col2);
        anchorRow = Math.min(selectedTileArea.row1, selectedTileArea.row2);
      } else if (selectedEntity.source === 'tile' && selectedEntity.id) {
        const [c, r] = selectedEntity.id.split(',').map(Number);
        if (Number.isInteger(c) && Number.isInteger(r)) {
          anchorCol = c;
          anchorRow = r;
        }
      } else if (selectedTileLayerId === editorClipboard.sourceLayerId) {
        const offset = editorClipboard.pasteCount + 1;
        anchorCol = Math.max(
          0,
          Math.min(worldTilesX - editorClipboard.width, editorClipboard.originCol + offset)
        );
        anchorRow = Math.max(
          0,
          Math.min(worldTilesY - editorClipboard.height, editorClipboard.originRow + offset)
        );
        shouldAdvancePasteCount = true;
      }

      const { next, appliedCount, pastedArea } = pasteTilesToSnapshot({
        snapshot,
        clipboard: editorClipboard,
        targetTileLayerId: selectedTileLayerId,
        anchorCol,
        anchorRow,
        worldTilesX,
        worldTilesY,
      });
      commitSnapshot(next);
      setSelectedTileArea(pastedArea);
      if (shouldAdvancePasteCount) {
        setEditorClipboard((curr) =>
          curr && curr.mode === 'tiles' ? { ...curr, pasteCount: curr.pasteCount + 1 } : curr
        );
      }
      setStatusMessage(
        `Pasted ${appliedCount} tile${appliedCount === 1 ? '' : 's'} to ${activeTileLayerName}.`
      );
      return;
    }

    if (editorClipboard.mode === 'paths') {
      const currentPaths = getGamePaths(baseMap);
      const newPath = pastePathFromClipboard({
        clipboard: editorClipboard,
        existingPaths: currentPaths,
        snapPathsToGrid,
        world: { cellSize: worldCellSize, tilesX: worldTilesX, tilesY: worldTilesY },
      });
      const nextPaths = [...currentPaths, newPath];
      setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
      setSelectedPathId(newPath.id);
      setBoxSelectedEntities(newPath.points.map((_, idx) => buildPathPointEntity(newPath, idx)));
      setSelectedEntity(buildPathEntity(newPath, layerSettings.path.width));
      setEditorClipboard((curr) =>
        curr && curr.mode === 'paths' ? { ...curr, pasteCount: curr.pasteCount + 1 } : curr
      );
      setStatusMessage(`Pasted ${newPath.name} (${newPath.points.length} points).`);
      return;
    }

    if (editorClipboard.mode === 'objects') {
      const step = editorClipboard.pasteCount + 1;
      const offset = step * worldCellSize;
      const next = cloneSnapshot(snapshot);
      const pastedEntities: SelectedMapEntity[] = [];

      editorClipboard.items.forEach((item, index) => {
        let nx = Math.max(0, Math.min(worldWidth, Math.round(item.x + offset)));
        let ny = Math.max(0, Math.min(worldHeight, Math.round(item.y + offset)));
        if (item.entityKind === 'debris') {
          const col = Math.max(0, Math.min(worldTilesX - 1, Math.floor(nx / worldCellSize)));
          const row = Math.max(0, Math.min(worldTilesY - 1, Math.floor(ny / worldCellSize)));
          const key = `${col},${row}`;
          const sx = Math.round(col * worldCellSize + worldCellSize / 2);
          const sy = Math.round(row * worldCellSize + worldCellSize / 2);
          next.paintedDebris[key] = item.itemId;
          pastedEntities.push({
            id: key,
            itemId: item.itemId,
            source: 'debris',
            title: item.label,
            kind: 'Floor Debris',
            behavior: 'Pasted debris',
            x: sx,
            y: sy,
            radius: 14,
            blocksPathfinding: false,
            spriteKey: item.spriteKey,
          });
          return;
        }

        if (snapObjectsToGrid) {
          nx = snapCoordToTileCenter(nx, 'x', {
            cellSize: worldCellSize,
            tilesX: worldTilesX,
            tilesY: worldTilesY,
          });
          ny = snapCoordToTileCenter(ny, 'y', {
            cellSize: worldCellSize,
            tilesX: worldTilesX,
            tilesY: worldTilesY,
          });
        }
        const placed: PlacedMapItem = {
          id: `placed-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
          itemId: item.itemId,
          label: item.label,
          kindHint: item.kindHint,
          paletteKind: item.paletteKind as PlacedMapItem['paletteKind'],
          spriteKey: item.spriteKey,
          x: nx,
          y: ny,
          radius: item.radius,
          drawSize: item.drawSize,
          color: item.color,
          team: item.team,
          blocksPathfinding: item.blocksPathfinding,
        };
        next.placedItems.push(placed);
        pastedEntities.push({
          id: placed.id,
          itemId: placed.itemId,
          source: 'placed',
          title: placed.label,
          kind: placed.kindHint,
          behavior: 'Pasted object',
          x: placed.x,
          y: placed.y,
          radius: placed.radius,
          team: placed.team,
          blocksPathfinding: placed.blocksPathfinding,
          spriteKey: placed.spriteKey,
        });
      });

      commitSnapshot(next);
      setBoxSelectedEntities(pastedEntities);
      if (pastedEntities.length > 0) setSelectedEntity(pastedEntities[0]);
      setEditorClipboard((curr) =>
        curr && curr.mode === 'objects' ? { ...curr, pasteCount: curr.pasteCount + 1 } : curr
      );
      setStatusMessage(
        `Pasted ${pastedEntities.length} object${pastedEntities.length === 1 ? '' : 's'}.`
      );
      return;
    }

    if (editorClipboard.mode === 'actions') {
      const cloned = cloneRuleForClipboard(editorClipboard.rule);
      const existingNames = new Set(mapActions.map((r) => r.name));
      const baseName = cloned.name.replace(/\s+Copy(\s+\d+)?$/, '') + ' Copy';
      let finalName = baseName;
      let suffix = 2;
      while (existingNames.has(finalName)) {
        finalName = `${baseName} ${suffix++}`;
      }
      cloned.name = finalName;
      setMapActions((current) => [...current, cloned]);
      setSelectedRuleId(cloned.id);
      setStatusMessage(`Pasted action rule "${cloned.name}".`);
    }
  };

  const handleSelectTileLayer = (layerId: string) => {
    saveCurrentModeScroll();
    setSelectedTileLayerId(layerId);
    setEditorMode('tiles');
    setSelectedLayerMode('tiles');
    setSelectedLayerKey(layerId === 'lane' ? 'terrainLane' : 'terrain');
    setSelectedBrushId(layerId === 'lane' ? 'stone0' : 'grass0');
    if (activeTool === 'select') setActiveTool('brush');
    const name =
      layerId === 'grass'
        ? layerSettings.tiles.grass.label ?? 'Grass'
        : layerId === 'lane'
          ? layerSettings.tiles.lane.label ?? 'Lane'
          : customTileLayers.find((l) => l.id === layerId)?.name ?? 'Custom Layer';
    setStatusMessage(`Selected ${name} tile layer.`);
  };

  const handleToggleTileLayerVisibility = (layerId: string) => {
    if (layerId === 'grass' || layerId === 'lane') {
      const key: LayerKey = layerId === 'lane' ? 'terrainLane' : 'terrain';
      const label =
        layerId === 'lane'
          ? layerSettings.tiles.lane.label ?? 'Lane'
          : layerSettings.tiles.grass.label ?? 'Grass';
      setLayersVisible((prev) => {
        const next = !prev[key];
        setStatusMessage(`${next ? 'Shown' : 'Hidden'} ${label} layer.`);
        return { ...prev, [key]: next };
      });
      return;
    }
    setLayerSettings((current) => ({
      ...current,
      tiles: {
        ...current.tiles,
        customLayers: (current.tiles.customLayers ?? []).map((layer) =>
          layer.id === layerId ? { ...layer, visible: layer.visible === false } : layer
        ),
      },
    }));
  };

  const handleCreateCustomTileLayer = (name: string) => {
    const id = `tilelayer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const newLayer: CustomTileLayerDef = {
      id,
      name,
      visible: true,
      procedural: true,
      sprites: ['grass0'],
      pattern: 'random',
      autotileSetId: autotileSets[0]?.id ?? 'grass_auto',
      blocksPathfinding: false,
      tiles: [],
    };
    setLayerSettings((current) => ({
      ...current,
      tiles: {
        ...current.tiles,
        customLayers: [...(current.tiles.customLayers ?? []), newLayer],
      },
    }));
    const nextSnap = cloneSnapshot(snapshot);
    nextSnap.customLayerTiles[id] = [];
    commitSnapshot(nextSnap);
    setSelectedTileLayerId(id);
    setSelectedLayerKey('terrain');
    if (activeTool === 'select') setActiveTool('brush');
    setStatusMessage(`Created tile layer "${name}". Paint tiles or pick sprites / 3×3 autotile.`);
  };

  const handleDeleteCustomTileLayer = (layerId: string) => {
    if (layerId === 'lane') {
      const nextSnap = cloneSnapshot(snapshot);
      for (const [key, tileId] of Object.entries(nextSnap.paintedTiles)) {
        if (tileId.startsWith('stone')) {
          delete nextSnap.paintedTiles[key];
        }
      }
      commitSnapshot(nextSnap);
      setBaseMap((current) => {
        const next = cloneGameData(current);
        next.terrain = next.terrain.map((row) => row.replace(/l/g, 'g'));
        return next;
      });
      setLayerSettings((current) => ({
        ...current,
        tiles: {
          ...current.tiles,
          laneDeleted: true,
        },
      }));
      setLayersVisible((prev) => ({ ...prev, terrainLane: false }));
      if (selectedTileLayerId === 'lane') {
        setSelectedTileLayerId('grass');
        setSelectedLayerKey('terrain');
        setSelectedBrushId('grass0');
      }
      setStatusMessage(`Deleted "${layerSettings.tiles.lane.label ?? 'Lane'}" tile layer.`);
      return;
    }
    const target = customTileLayers.find((l) => l.id === layerId);
    setLayerSettings((current) => ({
      ...current,
      tiles: {
        ...current.tiles,
        customLayers: (current.tiles.customLayers ?? []).filter((l) => l.id !== layerId),
      },
    }));
    const nextSnap = cloneSnapshot(snapshot);
    delete nextSnap.customLayerTiles[layerId];
    commitSnapshot(nextSnap);
    if (selectedTileLayerId === layerId) {
      setSelectedTileLayerId('grass');
      setSelectedLayerKey('terrain');
      setSelectedBrushId('grass0');
    }
    if (target) setStatusMessage(`Deleted tile layer "${target.name}".`);
  };

  const handleRenameTileLayer = (layerId: string, name: string) => {
    if (layerId === 'grass' || layerId === 'lane') {
      setLayerSettings((current) => ({
        ...current,
        tiles: {
          ...current.tiles,
          [layerId]: { ...current.tiles[layerId], label: name },
        },
      }));
      return;
    }
    setLayerSettings((current) => ({
      ...current,
      tiles: {
        ...current.tiles,
        customLayers: (current.tiles.customLayers ?? []).map((l) =>
          l.id === layerId ? { ...l, name } : l
        ),
      },
    }));
  };

  const handleAddLayerSprite = (layerId: string, spriteId: string) => {
    setLayerSettings((current) => {
      if (layerId === 'grass' || layerId === 'lane') {
        if (current.tiles[layerId].sprites.includes(spriteId)) return current;
        return {
          ...current,
          tiles: {
            ...current.tiles,
            [layerId]: {
              ...current.tiles[layerId],
              sprites: [...current.tiles[layerId].sprites, spriteId],
            },
          },
        };
      }
      return {
        ...current,
        tiles: {
          ...current.tiles,
          customLayers: (current.tiles.customLayers ?? []).map((layer) =>
            layer.id === layerId && !layer.sprites.includes(spriteId)
              ? { ...layer, sprites: [...layer.sprites, spriteId] }
              : layer
          ),
        },
      };
    });
    setStatusMessage(`Added "${spriteId}" to ${activeTileLayerName}.`);
  };

  const handleAddLayerSpritesBatch = (layerId: string, spriteIds: string[]) => {
    const unique = Array.from(new Set(spriteIds.filter(Boolean)));
    if (unique.length === 0) return;
    setLayerSettings((current) => {
      if (layerId === 'grass' || layerId === 'lane') {
        const existing = new Set(current.tiles[layerId].sprites);
        const toAdd = unique.filter((id) => !existing.has(id));
        if (toAdd.length === 0) return current;
        return {
          ...current,
          tiles: {
            ...current.tiles,
            [layerId]: {
              ...current.tiles[layerId],
              sprites: [...current.tiles[layerId].sprites, ...toAdd],
            },
          },
        };
      }
      return {
        ...current,
        tiles: {
          ...current.tiles,
          customLayers: (current.tiles.customLayers ?? []).map((layer) => {
            if (layer.id !== layerId) return layer;
            const existing = new Set(layer.sprites);
            const toAdd = unique.filter((id) => !existing.has(id));
            if (toAdd.length === 0) return layer;
            return { ...layer, sprites: [...layer.sprites, ...toAdd] };
          }),
        },
      };
    });
    setStatusMessage(`Added ${unique.length} sprites to ${activeTileLayerName}.`);
  };

  const handleRemoveLayerSprite = (layerId: string, spriteId: string) => {
    setLayerSettings((current) => {
      if (layerId === 'grass' || layerId === 'lane') {
        return {
          ...current,
          tiles: {
            ...current.tiles,
            [layerId]: {
              ...current.tiles[layerId],
              sprites: current.tiles[layerId].sprites.filter((id) => id !== spriteId),
            },
          },
        };
      }
      return {
        ...current,
        tiles: {
          ...current.tiles,
          customLayers: (current.tiles.customLayers ?? []).map((layer) =>
            layer.id === layerId
              ? { ...layer, sprites: layer.sprites.filter((id) => id !== spriteId) }
              : layer
          ),
        },
      };
    });
    setStatusMessage(`Removed "${spriteId}" from ${activeTileLayerName}.`);
  };

  const handleSelectAutotileSet = (layerId: string, setId: string) => {
    setLayerSettings((current) => {
      if (layerId === 'grass' || layerId === 'lane') {
        return {
          ...current,
          tiles: {
            ...current.tiles,
            [layerId]: { ...current.tiles[layerId], autotileSetId: setId },
          },
        };
      }
      return {
        ...current,
        tiles: {
          ...current.tiles,
          customLayers: (current.tiles.customLayers ?? []).map((layer) =>
            layer.id === layerId ? { ...layer, autotileSetId: setId } : layer
          ),
        },
      };
    });
    setStatusMessage(`Selected 3×3 autotile set "${setId}" for ${activeTileLayerName}.`);
  };

  const handleRenamePathLayer = (pathId: string, name: string) => {
    const nextPaths = getGamePaths(baseMap).map((path) =>
      path.id === pathId ? { ...path, name } : path
    );
    setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
    if (selectedEntity.source === 'path' && selectedEntity.id === pathId) {
      setSelectedEntity((curr) => ({ ...curr, title: name }));
    }
    setStatusMessage(`Renamed path to "${name}".`);
  };

  const handleRenameObjectLayer = (key: ObjectLayerKey, name: string) => {
    setLayerSettings((current) => ({
      ...current,
      objects: {
        ...current.objects,
        layerLabels: {
          ...(current.objects.layerLabels ?? {}),
          [key]: name,
        },
      },
    }));
    setStatusMessage(`Renamed ${key} layer to "${name}".`);
  };

  const handleRenameActionRule = (ruleId: string, name: string) => {
    setMapActions((current) =>
      current.map((rule) => (rule.id === ruleId ? { ...rule, name } : rule))
    );
  };

  const handleTogglePathVisibility = (pathId: string) => {
    const nextPaths = getGamePaths(baseMap).map((path) =>
      path.id === pathId ? { ...path, visible: path.visible === false ? true : false } : path
    );
    setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
    const toggled = nextPaths.find((p) => p.id === pathId);
    if (toggled) {
      setStatusMessage(`${toggled.visible === false ? 'Hidden' : 'Shown'} ${toggled.name}.`);
    }
  };

  const handleCreateNewPath = () => {
    const currentPaths = getGamePaths(baseMap);
    const newPath: MapPath = {
      id: `path-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `Path ${currentPaths.length + 1}`,
      points: [],
      closed: false,
      visible: true,
    };
    const nextPaths = [...currentPaths, newPath];
    setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
    setSelectedPathId(newPath.id);
    setBoxSelectedEntities([]);
    setSelectedEntity(buildPathEntity(newPath, layerSettings.path.width));
    setActiveTool('addPoint');
    setStatusMessage(`Created ${newPath.name}. Click map with Add point to place waypoints.`);
  };

  const handleDeletePathLayer = (pathId: string) => {
    const currentPaths = getGamePaths(baseMap);
    const target = currentPaths.find((p) => p.id === pathId);
    const twin =
      mirrorSymmetry && target
        ? findMirroredTwinPath(currentPaths, target, worldWidth, worldHeight, worldCellSize, mirrorAxis)
        : null;
    const idsToDelete = new Set<string>([pathId, ...(twin ? [twin.id] : [])]);
    const nextPaths = currentPaths.filter((p) => !idsToDelete.has(p.id));
    setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
    if (selectedPathId && idsToDelete.has(selectedPathId)) {
      setSelectedPathId(null);
      setBoxSelectedEntities([]);
      setSelectedEntity({
        source: 'none',
        title: 'No Path Selected',
        kind: 'Path Selection',
        behavior: 'Select a path layer or add a new path',
        x: 0,
        y: 0,
        radius: 0,
        spriteKey: 'ui_icon_path',
      });
    }
    if (target) setStatusMessage(`Deleted ${target.name}.`);
  };

  const handleSelectObjectLayer = (key: ObjectLayerKey) => {
    saveCurrentModeScroll();
    setEditorMode('objects');
    setSelectedLayerMode('objects');
    setUnitTab(key);
    if (key === 'props') {
      setSelectedBrushId(PROP_ITEMS[0].id);
    } else if (key === 'debris') {
      setSelectedBrushId(DEBRIS_ITEMS[0].id);
    } else {
      const firstMatch = activeUnitItems.find((item) => item.unitTab === key);
      if (firstMatch) setSelectedBrushId(firstMatch.id);
    }
    const label = layerSettings.objects.layerLabels?.[key] || key;
    setStatusMessage(`Selected ${label} object layer.`);
  };

  const handleToggleObjectLayer = (key: ObjectLayerKey) => {
    const label = layerSettings.objects.layerLabels?.[key] || key;
    setObjectLayersVisible((prev) => {
      const next = !prev[key];
      setStatusMessage(`${next ? 'Shown' : 'Hidden'} ${label} layer.`);
      return { ...prev, [key]: next };
    });
  };

  const selectEditorMode = (mode: EditorMode) => {
    saveCurrentModeScroll();
    setEditorMode(mode);
    setPickTarget(null);
    setSelectedPathId(null);
    setSelectedTileArea(null);
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    imageSelectionDragRef.current = null;
    selectionDragRef.current = null;
    setSelectionBox(null);
    setBoxSelectedEntities([]);
    if (mode === 'image') {
      setActiveTool('brush');
      setStatusMessage('Image mode selected. All sprite edits auto-save to this map.');
      return;
    }
    if (mode === 'atlas') {
      setActiveTool('select');
      setStatusMessage('Atlas mode selected. Edit fixed grid, spacing, sprite names, and 3×3 autotiles.');
      return;
    }
    if (mode === 'frame') {
      setActiveTool('select');
      setStatusMessage(
        'Frame mode selected. Edit unit Idle & Attack animations, timeline keyframes, tracks, and easing curves.'
      );
      return;
    }
    setActiveTool('select');
    if (mode === 'actions') {
      setSelectedRuleId((cur) =>
        cur && mapActions.some((r) => r.id === cur) ? cur : mapActions[0]?.id ?? null
      );
      setStatusMessage('Action mode selected. Edit triggers, conditions, and actions in the panel.');
      return;
    }
    if (mode === 'sample') {
      setStatusMessage(
        'Sample mode selected. Synthesize multi-oscillator audio, inspect spectrogram, or record WebM.'
      );
      return;
    }
    if (mode === 'midi') {
      setActiveTool('brush');
      setStatusMessage(
        'MIDI mode selected. Stamp notes with sprite icons, play/record MIDI devices, and compose map music.'
      );
      return;
    }
    if (mode === 'ui') {
      setStatusMessage(
        'UI mode selected. Arrange screens, connect event signals, or inspect screen/link parameters.'
      );
      return;
    }
    if (mode === 'script') {
      setStatusMessage('Script mode selected. Edit project files, tabs, zip archive, or export standalone index.html.');
      return;
    }
    if (mode === 'tiles') {
      setSelectedLayerMode('tiles');
      setSelectedLayerKey(selectedTileLayerId === 'lane' ? 'terrainLane' : 'terrain');
      setSelectedBrushId(selectedTileLayerId === 'lane' ? 'stone0' : 'grass0');
      setSelectedEntity({
        source: 'none',
        title: 'Tiles Mode',
        kind: 'Terrain Selection',
        behavior: 'Click a tile or drag a rectangle to select tiles',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'grass0',
      });
    } else if (mode === 'paths') {
      setSelectedLayerMode('path');
      setSelectedLayerKey('lane');
      setSelectedBrushId('stone0');
      setSelectedEntity({
        source: 'none',
        title: 'Paths Mode',
        kind: 'Path Selection',
        behavior: 'Select lane points or edit path waypoints',
        x: 0,
        y: 0,
        radius: 18,
        spriteKey: 'ui_icon_path',
      });
    } else {
      setSelectedLayerMode('objects');
      setSelectedLayerKey('obstacles');
      setSelectedBrushId('roTree');
      setUnitTab('props');
      setSelectedEntity({
        source: 'none',
        title: 'Object Mode',
        kind: 'Object Selection',
        behavior: 'Click or drag a box to select props, units, and buildings',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'roTree',
      });
    }
    setStatusMessage(
      mode === 'objects'
        ? 'Object mode selected.'
        : mode === 'paths'
          ? 'Path mode selected.'
          : `${mode[0].toUpperCase()}${mode.slice(1)} mode selected.`
    );
  };

  const updateSelectedProperty = (
    property: 'x' | 'y' | 'blocksPathfinding',
    value: number | boolean
  ) => {
    setSelectedEntity((current) => ({
      ...current,
      [property]: value,
    }));

    if (property === 'blocksPathfinding' && typeof value === 'boolean') {
      if (selectedEntity.source === 'placed' && selectedEntity.id) {
        const next = cloneSnapshot(snapshot);
        next.placedItems = next.placedItems.map((item) =>
          item.id === selectedEntity.id ? { ...item, blocksPathfinding: value } : item
        );
        commitSnapshot(next);
      } else if (
        (selectedEntity.source === 'obstacle' || selectedEntity.source === 'building') &&
        selectedEntity.id
      ) {
        const index = Number(selectedEntity.id);
        setBaseMap((current) => {
          const next = cloneGameData(current);
          const collection =
            selectedEntity.source === 'obstacle'
              ? next.obstacles ?? (next.obstacles = [])
              : next.buildings.landmarks;
          if (collection[index]) {
            collection[index] = { ...collection[index], blocksPathfinding: value };
          }
          return next;
        });
      }
      return;
    }

    if (typeof value !== 'number') return;
    const boundedValue = Math.max(
      0,
      Math.min(property === 'x' ? worldWidth : worldHeight, value)
    );
    setSelectedEntity((current) => ({ ...current, [property]: boundedValue }));

    if (selectedEntity.source === 'placed' && selectedEntity.id) {
      const next = cloneSnapshot(snapshot);
      next.placedItems = next.placedItems.map((item) =>
        item.id === selectedEntity.id ? { ...item, [property]: boundedValue } : item
      );
      commitSnapshot(next);
      return;
    }

    if (
      selectedEntity.source === 'debris' &&
      selectedEntity.id &&
      (property === 'x' || property === 'y')
    ) {
      const nextX = property === 'x' ? boundedValue : selectedEntity.x;
      const nextY = property === 'y' ? boundedValue : selectedEntity.y;
      const newCol = Math.max(0, Math.min(worldTilesX - 1, Math.floor(nextX / worldCellSize)));
      const newRow = Math.max(0, Math.min(worldTilesY - 1, Math.floor(nextY / worldCellSize)));
      const oldKey = selectedEntity.id;
      const newKey = `${newCol},${newRow}`;
      const snappedX = Math.round(newCol * worldCellSize + worldCellSize / 2);
      const snappedY = Math.round(newRow * worldCellSize + worldCellSize / 2);
      if (oldKey !== newKey) {
        const debrisKind =
          selectedEntity.itemId ??
          selectedEntity.spriteKey ??
          effectiveDebrisByTile.get(oldKey) ??
          'debrisLeaves';
        const next = cloneSnapshot(snapshot);
        if (baseDebrisByTile.has(oldKey)) next.paintedDebris[oldKey] = '';
        else delete next.paintedDebris[oldKey];
        next.paintedDebris[newKey] = debrisKind;
        commitSnapshot(next);
        const updatedEntity: SelectedMapEntity = {
          ...selectedEntity,
          id: newKey,
          x: snappedX,
          y: snappedY,
        };
        setSelectedEntity(updatedEntity);
        setBoxSelectedEntities([updatedEntity]);
      } else {
        setSelectedEntity((current) => ({ ...current, x: snappedX, y: snappedY }));
      }
      return;
    }

    if (
      selectedEntity.source === 'pathPoint' &&
      selectedEntity.id &&
      (property === 'x' || property === 'y')
    ) {
      const sep = selectedEntity.id.lastIndexOf(':');
      const pathId = sep > 0 ? selectedEntity.id.slice(0, sep) : '';
      const pointIndex = sep > 0 ? Number(selectedEntity.id.slice(sep + 1)) : -1;
      if (pathId && Number.isInteger(pointIndex) && pointIndex >= 0) {
        setBaseMap((current) => {
          const next = cloneGameData(current);
          const nextPaths = getGamePaths(next).map((path) => {
            if (path.id !== pathId || !path.points[pointIndex]) return path;
            const nextPoints = path.points.map((pt, idx) =>
              idx === pointIndex ? { ...pt, [property]: boundedValue } : pt
            );
            return { ...path, points: nextPoints };
          });
          return syncLaneFromPaths(next, nextPaths);
        });
      }
      return;
    }

    const selectedId = selectedEntity.id;
    if (!selectedId) {
      return;
    }
    const index = Number(selectedId);
    setBaseMap((current) => {
      const next = cloneGameData(current);
      if (selectedEntity.source === 'obstacle' && next.obstacles?.[index]) {
        next.obstacles[index] = { ...next.obstacles[index], [property]: boundedValue };
      } else if (selectedEntity.source === 'building' && next.buildings.landmarks[index]) {
        next.buildings.landmarks[index] = {
          ...next.buildings.landmarks[index],
          [property]: boundedValue,
        };
      } else if (selectedEntity.source === 'camp' && (property === 'x' || property === 'y')) {
        next.camps = next.camps.map((camp) =>
          camp.id === selectedId ? { ...camp, [property]: boundedValue } : camp
        );
      } else if (selectedEntity.source === 'structure') {
        const [part, team] = selectedId.split('-');
        if (
          (part === 'fountain' || part === 'forge' || part === 'tower') &&
          (team === 'blue' || team === 'red')
        ) {
          const collection =
            part === 'fountain'
              ? next.buildings.fountains
              : part === 'forge'
                ? next.buildings.forges
                : next.buildings.towers;
          if (property === 'x' || property === 'y') {
            collection[team][property] = boundedValue;
          }
        }
      }
      return next;
    });
  };

  const toWorldCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const x = Math.round(nx * worldWidth);
    const y = Math.round(ny * worldHeight);
    const col = Math.max(0, Math.min(worldTilesX - 1, Math.floor(x / worldCellSize)));
    const row = Math.max(0, Math.min(worldTilesY - 1, Math.floor(y / worldCellSize)));
    return { x, y, col, row };
  };

  const inspectTile = (col: number, row: number) => {
    const { entity, tileId } = buildInspectedTileEntity({
      baseMap,
      snapshot,
      effectiveDebrisByTile,
      layerSettings,
      col,
      row,
    });
    setBoxSelectedEntities([]);
    setSelectedEntity(entity);
    setStatusMessage(`Inspected tile (${col}, ${row}) [${tileId}].`);
  };

  const updateSelectedTile = (itemId: string) => {
    if (selectedEntity.source !== 'tile' || !selectedEntity.id) return;
    const next = cloneSnapshot(snapshot);
    next.paintedTiles[selectedEntity.id] = itemId;
    commitSnapshot(next);
    const item = allTileItems.find((candidate) => candidate.id === itemId) ?? TERRAIN_ITEMS[0];
    setSelectedEntity((current) => ({
      ...current,
      title: `Tile (${selectedEntity.id})`,
      kind: `Terrain (${item.id})`,
      spriteKey: item.spriteKey,
    }));
    setStatusMessage(`Set tile ${selectedEntity.id} to ${item.label}.`);
  };

  const toggleLayerSprite = (layerId: string, spriteId: string) => {
    setLayerSettings((current) => {
      if (layerId === 'path') {
        const sprites = current.path.sprites.includes(spriteId)
          ? current.path.sprites.filter((id) => id !== spriteId)
          : [...current.path.sprites, spriteId];
        return { ...current, path: { ...current.path, sprites } };
      }
      if (layerId === 'grass' || layerId === 'lane') {
        const sprites = current.tiles[layerId].sprites.includes(spriteId)
          ? current.tiles[layerId].sprites.filter((id) => id !== spriteId)
          : [...current.tiles[layerId].sprites, spriteId];
        return {
          ...current,
          tiles: { ...current.tiles, [layerId]: { ...current.tiles[layerId], sprites } },
        };
      }
      return {
        ...current,
        tiles: {
          ...current.tiles,
          customLayers: (current.tiles.customLayers ?? []).map((layer) => {
            if (layer.id !== layerId) return layer;
            const sprites = layer.sprites.includes(spriteId)
              ? layer.sprites.filter((id) => id !== spriteId)
              : [...layer.sprites, spriteId];
            return { ...layer, sprites };
          }),
        },
      };
    });
  };

  const selectPaletteItem = (item: PaletteItem) => {
    if (selectedLayerKey === 'lane' && item.paletteKind === 'terrain') {
      const included = !layerSettings.path.sprites.includes(item.id);
      toggleLayerSprite('path', item.id);
      setStatusMessage(
        `${included ? 'Added' : 'Removed'} ${item.label} ${included ? 'to' : 'from'} path paint.`
      );
      return;
    }

    if (selectedLayerKey === 'lane' && item.paletteKind !== 'terrain') {
      if (!selectedPathObj) return;
      const alreadyIncluded = activePathScatter.unitTypes.includes(item.id);
      updateSelectedPathScatter((current) => ({
        ...current,
        procedural: alreadyIncluded ? current.procedural : true,
        unitTypes: alreadyIncluded
          ? current.unitTypes.filter((id) => id !== item.id)
          : [...current.unitTypes, item.id],
      }));
      setStatusMessage(
        `${alreadyIncluded ? 'Removed' : 'Added'} ${item.label} ${
          alreadyIncluded ? 'from' : 'to'
        } ${selectedPathObj.name} scatter.`
      );
      return;
    }

    setSelectedBrushId(item.id);
    if (item.unitTab) setUnitTab(item.unitTab);
    if (item.paletteKind === 'debris' && editorMode === 'objects') {
      setObjectEditorItemId(item.id);
      setActiveTool('add');
    } else if (item.paletteKind !== 'terrain' && item.paletteKind !== 'debris') {
      setObjectEditorItemId(item.id);
      setActiveTool('add');
    } else {
      setActiveTool('brush');
    }
    const behavior =
      item.paletteKind === 'terrain' || item.paletteKind === 'debris'
        ? 'Painted onto terrain tiles'
        : 'Placed on battlefield coordinates';
    setSelectedEntity({
      source: 'palette',
      itemId: item.id,
      title: item.label,
      kind: item.kindHint,
      behavior,
      x: 0,
      y: 0,
      radius: item.defaultRadius,
      team: item.team,
      spriteKey: item.spriteKey,
    });
    setStatusMessage(`Selected ${item.label} (${behavior.toLowerCase()}).`);
  };

  const handleAddPaletteUnit = () => {
    if (
      unitTab !== 'heroes' &&
      unitTab !== 'minions' &&
      unitTab !== 'neutrals' &&
      unitTab !== 'buildings'
    ) {
      return;
    }
    const tabMeta: Record<
      'heroes' | 'minions' | 'neutrals' | 'buildings',
      Omit<MapCustomUnitDef, 'id' | 'label'> & { baseName: string }
    > = {
      heroes: {
        baseName: 'Custom Hero',
        spriteKey: 'hero_heracles_blue_1',
        paletteKind: 'hero',
        unitTab: 'heroes',
        kindHint: 'Custom Hero Unit',
        defaultRadius: 24,
        drawSize: 86,
        previewColor: '#3b82f6',
        team: 'blue',
      },
      minions: {
        baseName: 'Custom Minion',
        spriteKey: 'minion_melee_blue',
        paletteKind: 'minion',
        unitTab: 'minions',
        kindHint: 'Custom Lane Minion',
        defaultRadius: 16,
        drawSize: 54,
        previewColor: '#60a5fa',
        team: 'blue',
      },
      neutrals: {
        baseName: 'Custom Creep',
        spriteKey: 'creep_wolf',
        paletteKind: 'neutral',
        unitTab: 'neutrals',
        kindHint: 'Custom Neutral Camp',
        defaultRadius: 22,
        drawSize: 64,
        previewColor: '#a3b478',
      },
      buildings: {
        baseName: 'Custom Building',
        spriteKey: 'buildingWatchtower',
        paletteKind: 'building',
        unitTab: 'buildings',
        kindHint: 'Custom Building',
        defaultRadius: 28,
        drawSize: 96,
        previewColor: '#b8945e',
      },
    };
    const meta = tabMeta[unitTab];
    const existingCount = customUnits.filter((unit) => unit.unitTab === unitTab).length + 1;
    const id = `custom_${meta.paletteKind}_${Date.now().toString(36).slice(-5)}_${existingCount}`;
    const newUnit: MapCustomUnitDef = {
      id,
      label: `${meta.baseName} ${existingCount}`,
      spriteKey: meta.spriteKey,
      paletteKind: meta.paletteKind,
      unitTab: meta.unitTab,
      kindHint: meta.kindHint,
      defaultRadius: meta.defaultRadius,
      drawSize: meta.drawSize,
      previewColor: meta.previewColor,
      team: meta.team,
    };
    setCustomUnits((current) => [...current, newUnit]);
    setSelectedBrushId(newUnit.id);
    setObjectEditorItemId(newUnit.id);
    setActiveTool('add');
    setStatusMessage(`Added "${newUnit.label}" to the ${unitTab} palette.`);
  };

  const handleRemovePaletteUnit = () => {
    const target = visibleUnitItems.find((item) => item.id === selectedBrushId);
    if (!target || target.paletteKind === 'prop' || target.paletteKind === 'debris') return;
    const isCustom = customUnits.some((unit) => unit.id === target.id);
    if (isCustom) {
      setCustomUnits((current) => current.filter((unit) => unit.id !== target.id));
    } else {
      setRemovedPaletteUnitIds((current) =>
        current.includes(target.id) ? current : [...current, target.id]
      );
    }
    const remaining = visibleUnitItems.filter((item) => item.id !== target.id);
    const fallbackId = remaining[0]?.id ?? PROP_ITEMS[0].id;
    setSelectedBrushId(fallbackId);
    if (objectEditorItemId === target.id) {
      setObjectEditorItemId(fallbackId);
    }
    setStatusMessage(`Removed "${target.label}" from the Objects Palette.`);
  };

  const handleRestoreDefaultUnits = () => {
    const builtInIdsInTab = new Set(
      UNIT_ITEMS.filter((item) => item.unitTab === unitTab).map((item) => item.id)
    );
    setRemovedPaletteUnitIds((current) => {
      const filtered = current.filter((id) => !builtInIdsInTab.has(id));
      return filtered.length === current.length ? [] : filtered;
    });
    setStatusMessage(`Restored default ${unitTab} units to the Objects Palette.`);
  };

  const paintTileAt = (col: number, row: number, pushHistory: boolean) => {
    const tileKey = `${col},${row}`;
    if (strokePaintedKeysRef.current.has(tileKey)) return;
    strokePaintedKeysRef.current.add(tileKey);

    const { next, entity } = paintTileSnapshot({
      snapshot,
      col,
      row,
      editorMode,
      selectedLayerKey,
      selectedTileLayerId,
      activeBrush,
      mirrorSymmetry,
      mirrorAxis,
      worldTilesX,
      worldTilesY,
      cellSize: worldCellSize,
    });

    if (pushHistory) {
      commitSnapshot(next);
    } else {
      setSnapshot(next);
    }

    setSelectedEntity(entity);
    setStatusMessage(
      `Painted ${
        editorMode === 'tiles' ? activeTileLayerName : activeBrush.label
      } at tile (${col}, ${row})${mirrorSymmetry ? ' + mirrored' : ''}.`
    );
  };

  const floodFillTileAt = (startCol: number, startRow: number) => {
    if (activeBrush.paletteKind !== 'terrain') {
      paintTileAt(startCol, startRow, true);
      return;
    }
    const { next, filledCount } = floodFillTileSnapshot({
      baseMap,
      snapshot,
      startCol,
      startRow,
      selectedLayerKey,
      selectedTileLayerId,
      activeBrush,
      mirrorSymmetry,
      mirrorAxis,
      worldTilesX,
      worldTilesY,
    });
    if (!next) {
      setStatusMessage(`Tiles here are already ${activeTileLayerName}.`);
      return;
    }
    commitSnapshot(next);
    setStatusMessage(`Flood filled ${filledCount} tile(s) on ${activeTileLayerName}.`);
  };

  const applyTileArea = (clear: boolean) => {
    if (!selectedTileArea) return;
    const { next, tileId } = applyTileAreaSnapshot({
      snapshot,
      selectedTileArea,
      selectedLayerKey,
      selectedTileLayerId,
      baseDebrisByTile,
      mirrorSymmetry,
      mirrorAxis,
      clear,
      worldTilesX,
      worldTilesY,
    });
    commitSnapshot(next);
    setStatusMessage(
      `${clear ? 'Cleared' : `Filled with ${tileId === 'stone0' ? 'Lane' : activeTileLayerName}`} selected tile area.`
    );
  };

  const applyPathPaintToTiles = () => {
    const sprites = layerSettings.path.sprites.filter((id) => TERRAIN_SPRITE_IDS.has(id));
    if (sprites.length === 0) {
      setStatusMessage('Select at least one sprite in Path Paint first.');
      return;
    }
    const targetPaths = (selectedPathObj ? [selectedPathObj] : mapPaths).filter(
      (path) => path.points.length > 0
    );
    if (targetPaths.length === 0) {
      setStatusMessage('Add path points before painting tiles.');
      return;
    }
    const { next, paintedCount } = applyPathPaintSnapshot({
      snapshot,
      layerSettings,
      targetPaths,
      mirrorSymmetry,
      mirrorAxis,
      worldTilesX,
      worldTilesY,
      cellSize: worldCellSize,
    });
    commitSnapshot(next);
    setStatusMessage(
      `Painted ${paintedCount} tile(s) along ${selectedPathObj ? selectedPathObj.name : 'paths'}.`
    );
  };

  const placeObjectAt = (x: number, y: number, overrideItem?: PaletteItem) => {
    const item = overrideItem ?? activeBrush;
    if (item.paletteKind === 'terrain' || item.paletteKind === 'debris') return;
    const placeX = snapObjectsToGrid
      ? Math.round(Math.floor(x / worldCellSize) * worldCellSize + worldCellSize / 2)
      : x;
    const placeY = snapObjectsToGrid
      ? Math.round(Math.floor(y / worldCellSize) * worldCellSize + worldCellSize / 2)
      : y;
    const { next, entity } = placeObjectSnapshot({
      snapshot,
      item,
      x: placeX,
      y: placeY,
      mirrorSymmetry,
      mirrorAxis,
      objectOverrides,
      paletteItems: allEditorPaletteItems,
      worldWidth,
      worldHeight,
    });
    commitSnapshot(next);
    setSelectedEntity(entity);
    setStatusMessage(
      `Placed ${item.label} at (${placeX}, ${placeY})${mirrorSymmetry ? ' + mirrored' : ''}.`
    );
  };

  const eraseAtPoint = (x: number, y: number, col: number, row: number) => {
    if (
      editorMode === 'tiles' &&
      selectedTileLayerId !== 'grass' &&
      selectedTileLayerId !== 'lane'
    ) {
      const key = `${col},${row}`;
      const mirroredCell = mirrorGridCell(col, row, worldTilesX, worldTilesY, mirrorAxis);
      const mirroredKey = `${mirroredCell.col},${mirroredCell.row}`;
      const currentList = snapshot.customLayerTiles[selectedTileLayerId] ?? [];
      if (currentList.includes(key) || (mirrorSymmetry && currentList.includes(mirroredKey))) {
        const next = cloneSnapshot(snapshot);
        next.customLayerTiles[selectedTileLayerId] = currentList.filter(
          (k) => k !== key && (!mirrorSymmetry || k !== mirroredKey)
        );
        commitSnapshot(next);
        setStatusMessage(`Erased tile (${col}, ${row}) from ${activeTileLayerName}.`);
        return;
      }
    }
    const { next, message } = eraseAtPointSnapshot({
      baseMap,
      snapshot,
      effectiveDebrisByTile,
      baseDebrisByTile,
      x,
      y,
      col,
      row,
      mirrorSymmetry,
      mirrorAxis,
    });
    if (next) commitSnapshot(next);
    setStatusMessage(message);
  };

  const selectPathLine = (path: MapPath) => {
    const entity = buildPathEntity(path, layerSettings.path.width);
    setSelectedPathId(path.id);
    setBoxSelectedEntities([]);
    setSelectedEntity(entity);
    setStatusMessage(`Selected ${path.name} (${path.points.length} points).`);
  };

  const selectPathPointItem = (path: MapPath, pointIndex: number) => {
    const entity = buildPathPointEntity(path, pointIndex);
    setSelectedPathId(path.id);
    setBoxSelectedEntities([entity]);
    setSelectedEntity(entity);
    setStatusMessage(`Selected ${entity.title} (${entity.x}, ${entity.y}).`);
  };

  const togglePathClosed = (pathId: string, closed: boolean) => {
    const currentPaths = getGamePaths(baseMap);
    const target = currentPaths.find((p) => p.id === pathId);
    const twin =
      mirrorSymmetry && target
        ? findMirroredTwinPath(currentPaths, target, worldWidth, worldHeight, worldCellSize, mirrorAxis)
        : null;
    const idsToToggle = new Set<string>([pathId, ...(twin ? [twin.id] : [])]);
    const nextPaths = currentPaths.map((p) => (idsToToggle.has(p.id) ? { ...p, closed } : p));
    setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
    const updated = nextPaths.find((p) => p.id === pathId);
    if (updated && selectedEntity.source === 'path' && selectedEntity.id === pathId) {
      setSelectedEntity(buildPathEntity(updated, layerSettings.path.width));
    }
    setStatusMessage(
      `${updated?.name ?? 'Path'} set to ${closed ? 'closed' : 'open'}${twin ? ' + mirrored' : ''}.`
    );
  };

  const updatePathParticleEmitter = (
    pathId: string,
    config: import('../../../app/particles').ParticleEmitterConfig | undefined,
    pointIndex?: number
  ) => {
    const currentPaths = getGamePaths(baseMap);
    const nextPaths = currentPaths.map((p) => {
      if (p.id !== pathId) return p;
      if (pointIndex !== undefined) {
        const nextPointEmitters = { ...(p.pointEmitters ?? {}) };
        const key = String(pointIndex);
        if (config) {
          nextPointEmitters[key] = config;
        } else {
          delete nextPointEmitters[key];
        }
        return {
          ...p,
          pointEmitters:
            Object.keys(nextPointEmitters).length > 0 ? nextPointEmitters : undefined,
        };
      }
      return {
        ...p,
        particleEmitter: config,
      };
    });
    setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
  };

  const updatePlacedObjectParticleEmitter = (
    placedId: string,
    config: import('../../../app/particles').ParticleEmitterConfig | undefined
  ) => {
    const next = cloneSnapshot(snapshot);
    next.placedItems = next.placedItems.map((item) =>
      item.id === placedId ? { ...item, particleEmitter: config } : item
    );
    commitSnapshot(next);
  };

  const handleDeleteSelected = () => {
    if (
      boxSelectedEntities.length > 0 &&
      boxSelectedEntities.every((entity) => entity.source === 'pathPoint')
    ) {
      const removalsByPath = new Map<string, Set<number>>();
      boxSelectedEntities.forEach((entity) => {
        if (!entity.id) return;
        const sep = entity.id.lastIndexOf(':');
        if (sep <= 0) return;
        const pathId = entity.id.slice(0, sep);
        const ptIdx = Number(entity.id.slice(sep + 1));
        if (!Number.isInteger(ptIdx)) return;
        if (!removalsByPath.has(pathId)) removalsByPath.set(pathId, new Set());
        removalsByPath.get(pathId)!.add(ptIdx);
      });
      if (removalsByPath.size > 0) {
        const currentPaths = getGamePaths(baseMap);
        if (mirrorSymmetry) {
          const tol = Math.max(24, worldCellSize * 0.65);
          for (const [pathId, idxSet] of [...removalsByPath.entries()]) {
            const pathObj = currentPaths.find((p) => p.id === pathId);
            if (!pathObj) continue;
            for (const ptIdx of idxSet) {
              const pt = pathObj.points[ptIdx];
              if (!pt) continue;
              const m = mirrorWorldPoint(pt.x, pt.y, worldWidth, worldHeight, mirrorAxis);
              if (Math.hypot(m.x - pt.x, m.y - pt.y) <= 12) continue;
              for (const candidatePath of currentPaths) {
                candidatePath.points.forEach((cPt, cIdx) => {
                  if (Math.hypot(cPt.x - m.x, cPt.y - m.y) <= tol) {
                    if (!removalsByPath.has(candidatePath.id)) {
                      removalsByPath.set(candidatePath.id, new Set());
                    }
                    removalsByPath.get(candidatePath.id)!.add(cIdx);
                  }
                });
              }
            }
          }
        }
        const nextPaths = currentPaths
          .map((path) => {
            const toRemove = removalsByPath.get(path.id);
            if (!toRemove) return path;
            return {
              ...path,
              points: path.points.filter((_, idx) => !toRemove.has(idx)),
            };
          })
          .filter((path) => path.points.length > 0);
        setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
        setBoxSelectedEntities([]);
        const remainingSelected = selectedPathId
          ? nextPaths.find((p) => p.id === selectedPathId) ?? null
          : null;
        if (remainingSelected) {
          setSelectedEntity(buildPathEntity(remainingSelected, layerSettings.path.width));
        } else {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Selection Cleared',
            kind: 'Path Selection',
            behavior: 'Ready',
            x: 0,
            y: 0,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        }
        setStatusMessage(
          `Deleted ${boxSelectedEntities.length} selected path point(s)${
            mirrorSymmetry ? ' + mirrored' : ''
          }.`
        );
        return;
      }
    }

    if (boxSelectedEntities.length > 1) {
      const next = cloneSnapshot(snapshot);
      const placedIds = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'placed' && entity.id)
          .map((entity) => entity.id!)
      );
      const obstacleIndices = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'obstacle' && entity.id)
          .map((entity) => Number(entity.id))
          .filter((index) => Number.isInteger(index))
      );
      const campIds = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'camp' && entity.id)
          .map((entity) => entity.id!)
      );
      const buildingIndices = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'building' && entity.id)
          .map((entity) => Number(entity.id))
          .filter((index) => Number.isInteger(index))
      );
      const structureIds = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'structure' && entity.id)
          .map((entity) => entity.id!)
      );
      const debrisKeys = new Set(
        boxSelectedEntities
          .filter((entity) => entity.source === 'debris' && entity.id)
          .map((entity) => entity.id!)
      );
      if (mirrorSymmetry) {
        const tol = Math.max(24, worldCellSize * 0.65);
        for (const entity of boxSelectedEntities) {
          const m = mirrorWorldPoint(entity.x, entity.y, worldWidth, worldHeight, mirrorAxis);
          if (Math.hypot(m.x - entity.x, m.y - entity.y) <= 12) continue;
          if (entity.source === 'placed') {
            const mp = next.placedItems.find(
              (item) => !placedIds.has(item.id) && Math.hypot(item.x - m.x, item.y - m.y) <= tol
            );
            if (mp) placedIds.add(mp.id);
          } else if (entity.source === 'obstacle') {
            (baseMap.obstacles ?? []).forEach((obs, idx) => {
              if (
                !obstacleIndices.has(idx) &&
                Math.hypot(obs.x - m.x, obs.y - m.y) <= Math.max(24, obs.radius)
              ) {
                obstacleIndices.add(idx);
              }
            });
          } else if (entity.source === 'building') {
            baseMap.buildings.landmarks.forEach((b, idx) => {
              if (
                !buildingIndices.has(idx) &&
                Math.hypot(b.x - m.x, b.y - m.y) <= Math.max(24, b.radius)
              ) {
                buildingIndices.add(idx);
              }
            });
          } else if (entity.source === 'camp') {
            const mc = baseMap.camps.find(
              (c) => !campIds.has(c.id) && Math.hypot(c.x - m.x, c.y - m.y) <= 44
            );
            if (mc) campIds.add(mc.id);
          } else if (entity.source === 'structure' && entity.id) {
            const [part, team] = entity.id.split('-');
            if (part && (team === 'blue' || team === 'red')) {
              const otherTeam = team === 'blue' ? 'red' : 'blue';
              const twinId = `${part}-${otherTeam}`;
              const twinDeleted =
                part === 'fountain'
                  ? baseMap.buildings.fountains[otherTeam].deleted
                  : part === 'forge'
                    ? baseMap.buildings.forges[otherTeam].deleted
                    : baseMap.buildings.towers[otherTeam].deleted;
              if (!twinDeleted) structureIds.add(twinId);
            }
          } else if (entity.source === 'debris' && entity.id) {
            const [cStr, rStr] = entity.id.split(',');
            const mc = mirrorGridCell(
              Number(cStr),
              Number(rStr),
              worldTilesX,
              worldTilesY,
              mirrorAxis
            );
            debrisKeys.add(`${mc.col},${mc.row}`);
          }
        }
      }
      next.removedStructureIds ??= [];
      const removedCount =
        next.placedItems.filter((item) => placedIds.has(item.id)).length +
        [...obstacleIndices].filter((index) => !next.removedObstacleIndices.includes(index)).length +
        [...buildingIndices].filter((index) => !next.removedBuildingIndices.includes(index)).length +
        [...campIds].filter((id) => !next.removedCampIds.includes(id)).length +
        [...structureIds].filter((id) => !next.removedStructureIds.includes(id)).length +
        [...debrisKeys].filter((key) => effectiveDebrisByTile.has(key)).length;
      if (removedCount === 0) {
        setStatusMessage('The selection contains no deletable objects.');
        return;
      }

      next.placedItems = next.placedItems.filter((item) => !placedIds.has(item.id));
      next.removedObstacleIndices.push(
        ...[...obstacleIndices].filter((index) => !next.removedObstacleIndices.includes(index))
      );
      next.removedBuildingIndices.push(
        ...[...buildingIndices].filter((index) => !next.removedBuildingIndices.includes(index))
      );
      next.removedCampIds.push(...[...campIds].filter((id) => !next.removedCampIds.includes(id)));
      next.removedStructureIds.push(
        ...[...structureIds].filter((id) => !next.removedStructureIds.includes(id))
      );
      debrisKeys.forEach((key) => {
        if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
        else delete next.paintedDebris[key];
      });
      commitSnapshot(next);
      setBoxSelectedEntities([]);
      setSelectedEntity({
        source: 'none',
        title: 'Selection Cleared',
        kind: 'Editor',
        behavior: 'Ready',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'ui_icon_select',
      });
      setStatusMessage(`Deleted ${removedCount} selected object${removedCount === 1 ? '' : 's'}.`);
      return;
    }

    if (!selectedEntity.id) return;
    if (selectedEntity.source === 'path') {
      const currentPaths = getGamePaths(baseMap);
      const target = currentPaths.find((p) => p.id === selectedEntity.id);
      const twin =
        mirrorSymmetry && target
          ? findMirroredTwinPath(currentPaths, target, worldWidth, worldHeight, worldCellSize, mirrorAxis)
          : null;
      const idsToDelete = new Set<string>([selectedEntity.id, ...(twin ? [twin.id] : [])]);
      const nextPaths = currentPaths.filter((p) => !idsToDelete.has(p.id));
      setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
      setSelectedPathId(null);
      setBoxSelectedEntities([]);
      setStatusMessage(`Deleted ${selectedEntity.title}${twin ? ' + mirrored' : ''}.`);
      setSelectedEntity({
        source: 'none',
        title: 'Path Deleted',
        kind: 'Path Selection',
        behavior: 'Ready',
        x: 0,
        y: 0,
        radius: 0,
        spriteKey: 'ui_icon_path',
      });
      return;
    }
    if (selectedEntity.source === 'pathPoint') {
      const sep = selectedEntity.id.lastIndexOf(':');
      const pathId = sep > 0 ? selectedEntity.id.slice(0, sep) : '';
      const ptIdx = sep > 0 ? Number(selectedEntity.id.slice(sep + 1)) : -1;
      if (pathId && Number.isInteger(ptIdx) && ptIdx >= 0) {
        const currentPaths = getGamePaths(baseMap);
        const removals = new Map<string, Set<number>>([[pathId, new Set([ptIdx])]]);
        if (mirrorSymmetry) {
          const srcPt = currentPaths.find((p) => p.id === pathId)?.points[ptIdx];
          if (srcPt) {
            const m = mirrorWorldPoint(srcPt.x, srcPt.y, worldWidth, worldHeight, mirrorAxis);
            if (Math.hypot(m.x - srcPt.x, m.y - srcPt.y) > 12) {
              const tol = Math.max(24, worldCellSize * 0.65);
              for (const candidatePath of currentPaths) {
                candidatePath.points.forEach((cPt, cIdx) => {
                  if (Math.hypot(cPt.x - m.x, cPt.y - m.y) <= tol) {
                    if (!removals.has(candidatePath.id)) removals.set(candidatePath.id, new Set());
                    removals.get(candidatePath.id)!.add(cIdx);
                  }
                });
              }
            }
          }
        }
        const nextPaths = currentPaths
          .map((p) => {
            const set = removals.get(p.id);
            return set ? { ...p, points: p.points.filter((_, idx) => !set.has(idx)) } : p;
          })
          .filter((p) => p.points.length > 0);
        setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
        setBoxSelectedEntities([]);
        const remaining = nextPaths.find((p) => p.id === pathId) ?? null;
        if (remaining) {
          setSelectedPathId(remaining.id);
          setSelectedEntity(buildPathEntity(remaining, layerSettings.path.width));
        } else {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Selection Cleared',
            kind: 'Path Selection',
            behavior: 'Ready',
            x: 0,
            y: 0,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        }
        setStatusMessage(
          `Removed ${selectedEntity.title}${mirrorSymmetry ? ' + mirrored' : ''}.`
        );
      }
      return;
    }

    const next = cloneSnapshot(snapshot);
    const mirroredPt = mirrorSymmetry
      ? mirrorWorldPoint(selectedEntity.x, selectedEntity.y, worldWidth, worldHeight, mirrorAxis)
      : null;
    const hasDistinctMirror =
      Boolean(mirroredPt) &&
      Math.hypot((mirroredPt?.x ?? 0) - selectedEntity.x, (mirroredPt?.y ?? 0) - selectedEntity.y) >
        12;

    if (selectedEntity.source === 'placed') {
      next.placedItems = next.placedItems.filter((p) => p.id !== selectedEntity.id);
      if (hasDistinctMirror && mirroredPt) {
        const mIdx = next.placedItems.findIndex(
          (p) =>
            Math.hypot(p.x - mirroredPt.x, p.y - mirroredPt.y) <=
            Math.max(24, worldCellSize * 0.65)
        );
        if (mIdx >= 0) next.placedItems.splice(mIdx, 1);
      }
      commitSnapshot(next);
      setBoxSelectedEntities([]);
      setStatusMessage(
        `Deleted ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`
      );
      setSelectedEntity({
        source: 'none',
        title: 'Selection Cleared',
        kind: 'Editor',
        behavior: 'Ready',
        x: 0,
        y: 0,
        radius: 24,
        spriteKey: 'ui_icon_select',
      });
    } else if (selectedEntity.source === 'obstacle') {
      const idx = Number(selectedEntity.id);
      if (!Number.isNaN(idx) && !next.removedObstacleIndices.includes(idx)) {
        next.removedObstacleIndices.push(idx);
        if (hasDistinctMirror && mirroredPt) {
          const mIdx = (baseMap.obstacles ?? []).findIndex(
            (obs, cIdx) =>
              cIdx !== idx &&
              !next.removedObstacleIndices.includes(cIdx) &&
              Math.hypot(obs.x - mirroredPt.x, obs.y - mirroredPt.y) <= Math.max(24, obs.radius)
          );
          if (mIdx >= 0) next.removedObstacleIndices.push(mIdx);
        }
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(
          `Removed ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`
        );
      }
    } else if (selectedEntity.source === 'building') {
      const idx = Number(selectedEntity.id);
      if (!Number.isNaN(idx) && !next.removedBuildingIndices.includes(idx)) {
        next.removedBuildingIndices.push(idx);
        if (hasDistinctMirror && mirroredPt) {
          const mIdx = baseMap.buildings.landmarks.findIndex(
            (b, cIdx) =>
              cIdx !== idx &&
              !next.removedBuildingIndices.includes(cIdx) &&
              Math.hypot(b.x - mirroredPt.x, b.y - mirroredPt.y) <= Math.max(24, b.radius)
          );
          if (mIdx >= 0) next.removedBuildingIndices.push(mIdx);
        }
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(
          `Removed ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`
        );
      }
    } else if (selectedEntity.source === 'camp') {
      if (!next.removedCampIds.includes(selectedEntity.id)) {
        next.removedCampIds.push(selectedEntity.id);
        if (hasDistinctMirror && mirroredPt) {
          const mCamp = baseMap.camps.find(
            (c) =>
              c.id !== selectedEntity.id &&
              !next.removedCampIds.includes(c.id) &&
              Math.hypot(c.x - mirroredPt.x, c.y - mirroredPt.y) <= 44
          );
          if (mCamp) next.removedCampIds.push(mCamp.id);
        }
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(
          `Removed ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`
        );
      }
    } else if (selectedEntity.source === 'structure') {
      next.removedStructureIds ??= [];
      if (!next.removedStructureIds.includes(selectedEntity.id)) {
        next.removedStructureIds.push(selectedEntity.id);
        let mirroredAdded = false;
        if (mirrorSymmetry) {
          const [part, team] = selectedEntity.id.split('-');
          if (part && (team === 'blue' || team === 'red')) {
            const otherTeam = team === 'blue' ? 'red' : 'blue';
            const twinId = `${part}-${otherTeam}`;
            const twinDeleted =
              part === 'fountain'
                ? baseMap.buildings.fountains[otherTeam].deleted
                : part === 'forge'
                  ? baseMap.buildings.forges[otherTeam].deleted
                  : baseMap.buildings.towers[otherTeam].deleted;
            if (!twinDeleted && !next.removedStructureIds.includes(twinId)) {
              next.removedStructureIds.push(twinId);
              mirroredAdded = true;
            }
          }
        }
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'Selection Cleared',
          kind: 'Editor',
          behavior: 'Ready',
          x: 0,
          y: 0,
          radius: 24,
          spriteKey: 'ui_icon_select',
        });
        setStatusMessage(
          `Removed ${selectedEntity.title}${mirroredAdded ? ' + mirrored' : ''}.`
        );
      }
    } else if (selectedEntity.source === 'debris') {
      const key = selectedEntity.id;
      if (effectiveDebrisByTile.has(key)) {
        if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
        else delete next.paintedDebris[key];
        if (mirrorSymmetry) {
          const [cStr, rStr] = key.split(',');
          const mCell = mirrorGridCell(
            Number(cStr),
            Number(rStr),
            worldTilesX,
            worldTilesY,
            mirrorAxis
          );
          const mKey = `${mCell.col},${mCell.row}`;
          if (mKey !== key) {
            if (baseDebrisByTile.has(mKey)) next.paintedDebris[mKey] = '';
            else delete next.paintedDebris[mKey];
          }
        }
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'Selection Cleared',
          kind: 'Editor',
          behavior: 'Ready',
          x: 0,
          y: 0,
          radius: 24,
          spriteKey: 'ui_icon_select',
        });
        setStatusMessage(
          `Removed ${selectedEntity.title} debris${mirrorSymmetry ? ' + mirrored' : ''}.`
        );
      }
    }
  };

  const applyActionPick = (x: number, y: number) => {
    if (!pickTarget) return;
    const { ruleId, scope, itemId, kind } = pickTarget;

    if (kind === 'pathPoint') {
      const pointHit = findPathPointHit(mapPaths, x, y, 56);
      let pickedPath = pointHit?.path;
      let pickedIdx = pointHit?.pointIndex ?? 0;

      if (!pickedPath) {
        const lineHit = findPathLineHit(mapPaths, x, y, 48, true);
        if (lineHit && lineHit.points.length > 0) {
          pickedPath = lineHit;
          let bestDist = Infinity;
          lineHit.points.forEach((pt, idx) => {
            const d = Math.hypot(pt.x - x, pt.y - y);
            if (d < bestDist) {
              bestDist = d;
              pickedIdx = idx;
            }
          });
        }
      }

      if (pickedPath && pickedPath.points[pickedIdx]) {
        const pt = pickedPath.points[pickedIdx];
        handleUpdateActionRule(ruleId, (rule) => ({
          ...rule,
          actions:
            scope === 'action'
              ? rule.actions.map((a) =>
                  a.id === itemId
                    ? {
                        ...a,
                        ...(a.type === 'spawn_hero' ? { spawnMode: 'path_point' as const } : {}),
                        pathId: pickedPath.id,
                        pointIndex: pickedIdx,
                        x: Math.round(pt.x),
                        y: Math.round(pt.y),
                      }
                    : a
                )
              : rule.actions,
        }));
        setPickTarget(null);
        setStatusMessage(
          `Picked ${pickedPath.name} point #${pickedIdx + 1} (${Math.round(pt.x)}, ${Math.round(pt.y)}).`
        );
        return;
      }

      const currentAction =
        scope === 'action'
          ? mapActions.find((r) => r.id === ruleId)?.actions.find((a) => a.id === itemId)
          : undefined;
      if (
        currentAction &&
        (currentAction.type === 'spawn_hero' || currentAction.type === 'spawn_minion_wave')
      ) {
        handleUpdateActionRule(ruleId, (rule) => ({
          ...rule,
          actions: rule.actions.map((a) =>
            a.id === itemId
              ? {
                  ...a,
                  ...(a.type === 'spawn_hero' ? { spawnMode: 'coords' as const } : {}),
                  pathId: '',
                  pointIndex: undefined,
                  x,
                  y,
                }
              : a
          ),
        }));
        setPickTarget(null);
        setStatusMessage(`Picked spawn coordinates (${x}, ${y}).`);
        return;
      }

      setStatusMessage('Click directly near a lane path line or point.');
      return;
    }

    if (kind === 'unit') {
      const allVisible = {
        props: true,
        debris: false,
        heroes: true,
        minions: true,
        neutrals: true,
        buildings: true,
      };
      let hits = collectObjectsInSelection({
        baseMap,
        snapshot,
        objectLayersVisible: allVisible,
        end: { x, y },
        left: x,
        right: x,
        top: y,
        bottom: y,
        isClick: true,
      });
      if (hits.length === 0) {
        hits = collectObjectsInSelection({
          baseMap,
          snapshot,
          objectLayersVisible: allVisible,
          end: { x, y },
          left: x - 64,
          right: x + 64,
          top: y - 64,
          bottom: y + 64,
          isClick: false,
        }).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      }
      if (hits.length === 0) {
        setStatusMessage('No unit, camp, or building found there. Click closer to a map object.');
        return;
      }

      const hit = hits[0];
      let targetRef = hit.id ?? '';
      let inferredKind: RuleUnitKindFilter = 'any';
      if (hit.source === 'structure') {
        targetRef = hit.id ?? '';
        if (targetRef.startsWith('tower')) inferredKind = 'tower';
      } else if (hit.source === 'camp') {
        targetRef = `camp:${hit.id}`;
        inferredKind = 'creep';
      } else if (hit.source === 'building') {
        targetRef = `landmark:${hit.id}`;
      } else if (hit.source === 'obstacle') {
        targetRef = `obstacle:${hit.id}`;
      } else if (hit.source === 'placed') {
        targetRef = `placed:${hit.id}`;
        if (hit.itemId?.startsWith('hero')) inferredKind = 'hero';
        else if (hit.itemId?.startsWith('minion')) inferredKind = 'minion';
        else if (hit.itemId?.startsWith('creep')) inferredKind = 'creep';
        else if (hit.itemId?.startsWith('tower')) inferredKind = 'tower';
      }

      handleUpdateActionRule(ruleId, (rule) => ({
        ...rule,
        triggers:
          scope === 'trigger'
            ? rule.triggers.map((t) =>
                t.id === itemId ? { ...t, targetRef, unitKind: inferredKind } : t
              )
            : rule.triggers,
        conditions:
          scope === 'condition'
            ? rule.conditions.map((c) =>
                c.id === itemId ? { ...c, targetRef, unitKind: inferredKind } : c
              )
            : rule.conditions,
        actions:
          scope === 'action'
            ? rule.actions.map((a) =>
                a.id === itemId
                  ? { ...a, targetRef, x: hit.x, y: hit.y, unitKind: inferredKind }
                  : a
              )
            : rule.actions,
      }));
      setPickTarget(null);
      setStatusMessage(`Picked "${hit.title}" (${targetRef}) at (${hit.x}, ${hit.y}).`);
      return;
    }

    if (kind === 'closedPath') {
      const closedPaths = mapPaths.filter((p) => p.closed && p.points.length >= 3);
      const regionHit =
        closedPaths.find((p) => isPointInClosedPolygon(x, y, p.points)) ??
        findPathLineHit(closedPaths, x, y, 42);
      if (!regionHit) {
        setStatusMessage(
          closedPaths.length === 0
            ? 'No closed path regions exist yet. Create and close a path in Path mode first.'
            : 'Click inside or on the border of a closed path polygon.'
        );
        return;
      }
      handleUpdateActionRule(ruleId, (rule) => ({
        ...rule,
        triggers:
          scope === 'trigger'
            ? rule.triggers.map((t) =>
                t.id === itemId ? { ...t, regionPathId: regionHit.id } : t
              )
            : rule.triggers,
        conditions:
          scope === 'condition'
            ? rule.conditions.map((c) =>
                c.id === itemId ? { ...c, regionPathId: regionHit.id } : c
              )
            : rule.conditions,
        actions:
          scope === 'action'
            ? rule.actions.map((a) =>
                a.id === itemId ? { ...a, regionPathId: regionHit.id } : a
              )
            : rule.actions,
      }));
      setPickTarget(null);
      setStatusMessage(`Picked closed region "${regionHit.name}".`);
    }
  };

  const applyObjectDragDelta = (drag: ObjectDragState, dx: number, dy: number) => {
    const nextSnapshot = cloneSnapshot(drag.initialSnapshot);
    const nextBaseMap = cloneGameData(drag.initialBaseMap);
    let touchedSnapshot = false;
    let touchedBaseMap = false;

    const debrisMoves: Array<{ oldKey: string; newKey: string; kind: string }> = [];
    const updatedEntities: SelectedMapEntity[] = [];
    const draggedKeys = new Set(drag.entities.map((e) => `${e.source}:${e.id ?? ''}`));
    const mirrorTol = Math.max(24, worldCellSize * 0.65);

    for (const entity of drag.entities) {
      let nx = Math.max(0, Math.min(worldWidth, Math.round(entity.x + dx)));
      let ny = Math.max(0, Math.min(worldHeight, Math.round(entity.y + dy)));
      const snapThis = snapObjectsToGrid || entity.source === 'debris';
      const nc = Math.max(0, Math.min(worldTilesX - 1, Math.floor(nx / worldCellSize)));
      const nr = Math.max(0, Math.min(worldTilesY - 1, Math.floor(ny / worldCellSize)));
      if (snapThis) {
        nx = Math.round(nc * worldCellSize + worldCellSize / 2);
        ny = Math.round(nr * worldCellSize + worldCellSize / 2);
      }
      const origMirror = mirrorSymmetry
        ? mirrorWorldPoint(entity.x, entity.y, worldWidth, worldHeight, mirrorAxis)
        : null;
      const newMirrorRaw = mirrorSymmetry
        ? mirrorWorldPoint(nx, ny, worldWidth, worldHeight, mirrorAxis)
        : null;
      const newMirrorCell =
        newMirrorRaw && snapThis
          ? {
              col: Math.max(0, Math.min(worldTilesX - 1, Math.floor(newMirrorRaw.x / worldCellSize))),
              row: Math.max(0, Math.min(worldTilesY - 1, Math.floor(newMirrorRaw.y / worldCellSize))),
            }
          : null;
      const newMirror = newMirrorRaw
        ? snapThis && newMirrorCell
          ? {
              x: Math.round(newMirrorCell.col * worldCellSize + worldCellSize / 2),
              y: Math.round(newMirrorCell.row * worldCellSize + worldCellSize / 2),
            }
          : newMirrorRaw
        : null;
      const hasDistinctMirror =
        Boolean(origMirror) &&
        Math.hypot((origMirror?.x ?? 0) - entity.x, (origMirror?.y ?? 0) - entity.y) > 12;

      if (entity.source === 'placed' && entity.id) {
        const mirroredTarget =
          hasDistinctMirror && origMirror && newMirror
            ? drag.initialSnapshot.placedItems.find(
                (item) =>
                  item.id !== entity.id &&
                  !draggedKeys.has(`placed:${item.id}`) &&
                  Math.hypot(item.x - origMirror.x, item.y - origMirror.y) <= mirrorTol
              )
            : null;
        nextSnapshot.placedItems = nextSnapshot.placedItems.map((item) => {
          if (item.id === entity.id) return { ...item, x: nx, y: ny };
          if (mirroredTarget && newMirror && item.id === mirroredTarget.id) {
            return { ...item, x: newMirror.x, y: newMirror.y };
          }
          return item;
        });
        touchedSnapshot = true;
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'debris' && entity.id) {
        const newKey = `${nc},${nr}`;
        const kind = entity.itemId ?? entity.spriteKey ?? 'debrisLeaves';
        debrisMoves.push({ oldKey: entity.id, newKey, kind });
        if (mirrorSymmetry) {
          const [ocStr, orStr] = entity.id.split(',');
          const origMCell = mirrorGridCell(
            Number(ocStr),
            Number(orStr),
            worldTilesX,
            worldTilesY,
            mirrorAxis
          );
          const newMCell = mirrorGridCell(nc, nr, worldTilesX, worldTilesY, mirrorAxis);
          const origMKey = `${origMCell.col},${origMCell.row}`;
          const newMKey = `${newMCell.col},${newMCell.row}`;
          if (
            origMKey !== entity.id &&
            !draggedKeys.has(`debris:${origMKey}`) &&
            effectiveDebrisByTile.has(origMKey)
          ) {
            debrisMoves.push({
              oldKey: origMKey,
              newKey: newMKey,
              kind: effectiveDebrisByTile.get(origMKey) ?? kind,
            });
          }
        }
        touchedSnapshot = true;
        updatedEntities.push({ ...entity, id: newKey, x: nx, y: ny });
      } else if (entity.source === 'obstacle' && entity.id) {
        const idx = Number(entity.id);
        if (nextBaseMap.obstacles?.[idx]) {
          nextBaseMap.obstacles[idx] = { ...nextBaseMap.obstacles[idx], x: nx, y: ny };
          touchedBaseMap = true;
          if (hasDistinctMirror && origMirror && newMirror) {
            const mIdx = (drag.initialBaseMap.obstacles ?? []).findIndex(
              (obs, cIdx) =>
                cIdx !== idx &&
                !draggedKeys.has(`obstacle:${cIdx}`) &&
                Math.hypot(obs.x - origMirror.x, obs.y - origMirror.y) <=
                  Math.max(mirrorTol, obs.radius)
            );
            if (mIdx >= 0 && nextBaseMap.obstacles[mIdx]) {
              nextBaseMap.obstacles[mIdx] = {
                ...nextBaseMap.obstacles[mIdx],
                x: newMirror.x,
                y: newMirror.y,
              };
            }
          }
        }
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'building' && entity.id) {
        const idx = Number(entity.id);
        if (nextBaseMap.buildings.landmarks[idx]) {
          nextBaseMap.buildings.landmarks[idx] = {
            ...nextBaseMap.buildings.landmarks[idx],
            x: nx,
            y: ny,
          };
          touchedBaseMap = true;
          if (hasDistinctMirror && origMirror && newMirror) {
            const mIdx = drag.initialBaseMap.buildings.landmarks.findIndex(
              (b, cIdx) =>
                cIdx !== idx &&
                !draggedKeys.has(`building:${cIdx}`) &&
                Math.hypot(b.x - origMirror.x, b.y - origMirror.y) <= Math.max(mirrorTol, b.radius)
            );
            if (mIdx >= 0 && nextBaseMap.buildings.landmarks[mIdx]) {
              nextBaseMap.buildings.landmarks[mIdx] = {
                ...nextBaseMap.buildings.landmarks[mIdx],
                x: newMirror.x,
                y: newMirror.y,
              };
            }
          }
        }
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'camp' && entity.id) {
        const mCamp =
          hasDistinctMirror && origMirror
            ? drag.initialBaseMap.camps.find(
                (c) =>
                  c.id !== entity.id &&
                  !draggedKeys.has(`camp:${c.id}`) &&
                  Math.hypot(c.x - origMirror.x, c.y - origMirror.y) <= 44
              )
            : null;
        nextBaseMap.camps = nextBaseMap.camps.map((camp) => {
          if (camp.id === entity.id) return { ...camp, x: nx, y: ny };
          if (mCamp && newMirror && camp.id === mCamp.id) {
            return { ...camp, x: newMirror.x, y: newMirror.y };
          }
          return camp;
        });
        touchedBaseMap = true;
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'structure' && entity.id) {
        const [part, team] = entity.id.split('-');
        if (
          (part === 'fountain' || part === 'forge' || part === 'tower') &&
          (team === 'blue' || team === 'red')
        ) {
          const collection =
            part === 'fountain'
              ? nextBaseMap.buildings.fountains
              : part === 'forge'
                ? nextBaseMap.buildings.forges
                : nextBaseMap.buildings.towers;
          collection[team].x = nx;
          collection[team].y = ny;
          if (mirrorSymmetry && newMirror) {
            const otherTeam = team === 'blue' ? 'red' : 'blue';
            if (!draggedKeys.has(`structure:${part}-${otherTeam}`)) {
              collection[otherTeam].x = newMirror.x;
              collection[otherTeam].y = newMirror.y;
            }
          }
          touchedBaseMap = true;
        }
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'pathPoint' && entity.id) {
        const sep = entity.id.lastIndexOf(':');
        const pathId = sep > 0 ? entity.id.slice(0, sep) : '';
        const ptIdx = sep > 0 ? Number(entity.id.slice(sep + 1)) : -1;
        let pnx = Math.max(0, Math.min(worldWidth, Math.round(entity.x + dx)));
        let pny = Math.max(0, Math.min(worldHeight, Math.round(entity.y + dy)));
        const worldDim = { cellSize: worldCellSize, tilesX: worldTilesX, tilesY: worldTilesY };
        if (snapPathsToGrid) {
          pnx = snapCoordToTileCenter(pnx, 'x', worldDim);
          pny = snapCoordToTileCenter(pny, 'y', worldDim);
        }
        if (pathId && Number.isInteger(ptIdx) && ptIdx >= 0) {
          const pathOrigMirror = mirrorSymmetry
            ? mirrorWorldPoint(entity.x, entity.y, worldWidth, worldHeight, mirrorAxis)
            : null;
          const pathNewMirrorRaw = mirrorSymmetry
            ? mirrorWorldPoint(pnx, pny, worldWidth, worldHeight, mirrorAxis)
            : null;
          const pathNewMirror = pathNewMirrorRaw
            ? snapPathsToGrid
              ? {
                  x: snapCoordToTileCenter(pathNewMirrorRaw.x, 'x', worldDim),
                  y: snapCoordToTileCenter(pathNewMirrorRaw.y, 'y', worldDim),
                }
              : pathNewMirrorRaw
            : null;
          const hasPathMirror =
            Boolean(pathOrigMirror) &&
            Math.hypot((pathOrigMirror?.x ?? 0) - entity.x, (pathOrigMirror?.y ?? 0) - entity.y) > 12;
          const initialPaths = getGamePaths(drag.initialBaseMap);
          nextBaseMap.paths = getGamePaths(nextBaseMap).map((path) => {
            const initPath = initialPaths.find((ip) => ip.id === path.id);
            let changed = false;
            const nextPts = path.points.map((pt, idx) => {
              if (path.id === pathId && idx === ptIdx) {
                changed = true;
                return { x: pnx, y: pny };
              }
              if (
                hasPathMirror &&
                pathOrigMirror &&
                pathNewMirror &&
                !draggedKeys.has(`pathPoint:${path.id}:${idx}`)
              ) {
                const origPt = initPath?.points[idx];
                if (
                  origPt &&
                  Math.hypot(origPt.x - pathOrigMirror.x, origPt.y - pathOrigMirror.y) <= mirrorTol
                ) {
                  changed = true;
                  return { x: pathNewMirror.x, y: pathNewMirror.y };
                }
              }
              return pt;
            });
            return changed ? { ...path, points: nextPts } : path;
          });
          syncLaneFromPaths(nextBaseMap, nextBaseMap.paths);
          touchedBaseMap = true;
        }
        updatedEntities.push({ ...entity, x: pnx, y: pny });
      } else if (entity.source === 'path' && entity.id) {
        const initialPaths = getGamePaths(drag.initialBaseMap);
        const initPath = initialPaths.find((p) => p.id === entity.id);
        if (initPath && initPath.points.length > 0) {
          const worldDim = { cellSize: worldCellSize, tilesX: worldTilesX, tilesY: worldTilesY };
          let moveDx = Math.round(dx);
          let moveDy = Math.round(dy);
          if (snapPathsToGrid) {
            const firstPt = initPath.points[0];
            moveDx = snapCoordToTileCenter(firstPt.x + moveDx, 'x', worldDim) - firstPt.x;
            moveDy = snapCoordToTileCenter(firstPt.y + moveDy, 'y', worldDim) - firstPt.y;
          }
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          for (const pt of initPath.points) {
            minX = Math.min(minX, pt.x);
            maxX = Math.max(maxX, pt.x);
            minY = Math.min(minY, pt.y);
            maxY = Math.max(maxY, pt.y);
          }
          moveDx = Math.max(-minX, Math.min(worldWidth - maxX, moveDx));
          moveDy = Math.max(-minY, Math.min(worldHeight - maxY, moveDy));

          const twin = mirrorSymmetry
            ? findMirroredTwinPath(
                initialPaths,
                initPath,
                worldWidth,
                worldHeight,
                worldCellSize,
                mirrorAxis
              )
            : null;

          let twinDx = 0;
          let twinDy = 0;
          if (twin && twin.id !== initPath.id && twin.points.length > 0) {
            const mZero = mirrorWorldPoint(0, 0, worldWidth, worldHeight, mirrorAxis);
            const mMoved = mirrorWorldPoint(moveDx, moveDy, worldWidth, worldHeight, mirrorAxis);
            twinDx = Math.round(mMoved.x - mZero.x);
            twinDy = Math.round(mMoved.y - mZero.y);
            let tMinX = Infinity;
            let tMaxX = -Infinity;
            let tMinY = Infinity;
            let tMaxY = -Infinity;
            for (const pt of twin.points) {
              tMinX = Math.min(tMinX, pt.x);
              tMaxX = Math.max(tMaxX, pt.x);
              tMinY = Math.min(tMinY, pt.y);
              tMaxY = Math.max(tMaxY, pt.y);
            }
            twinDx = Math.max(-tMinX, Math.min(worldWidth - tMaxX, twinDx));
            twinDy = Math.max(-tMinY, Math.min(worldHeight - tMaxY, twinDy));
          }

          let updatedMainPath: MapPath = initPath;
          nextBaseMap.paths = getGamePaths(nextBaseMap).map((path) => {
            if (path.id === initPath.id) {
              const movedPath: MapPath = {
                ...path,
                points: initPath.points.map((pt) => ({
                  x: Math.max(0, Math.min(worldWidth, Math.round(pt.x + moveDx))),
                  y: Math.max(0, Math.min(worldHeight, Math.round(pt.y + moveDy))),
                })),
              };
              updatedMainPath = movedPath;
              return movedPath;
            }
            if (twin && path.id === twin.id && twin.id !== initPath.id) {
              return {
                ...path,
                points: twin.points.map((pt) => ({
                  x: Math.max(0, Math.min(worldWidth, Math.round(pt.x + twinDx))),
                  y: Math.max(0, Math.min(worldHeight, Math.round(pt.y + twinDy))),
                })),
              };
            }
            return path;
          });
          syncLaneFromPaths(nextBaseMap, nextBaseMap.paths);
          touchedBaseMap = true;
          updatedEntities.push(buildPathEntity(updatedMainPath, layerSettings.path.width));
        } else {
          updatedEntities.push(entity);
        }
      } else {
        updatedEntities.push(entity);
      }
    }

    if (debrisMoves.length > 0) {
      for (const move of debrisMoves) {
        if (baseDebrisByTile.has(move.oldKey)) nextSnapshot.paintedDebris[move.oldKey] = '';
        else delete nextSnapshot.paintedDebris[move.oldKey];
      }
      for (const move of debrisMoves) {
        nextSnapshot.paintedDebris[move.newKey] = move.kind;
      }
    }

    if (touchedSnapshot) setSnapshot(nextSnapshot);
    if (touchedBaseMap) setBaseMap(nextBaseMap);
    if (updatedEntities.length > 0) {
      const isWholePathDrag = updatedEntities.some((e) => e.source === 'path');
      setBoxSelectedEntities(isWholePathDrag ? [] : updatedEntities);
      setSelectedEntity(updatedEntities[0]);
    }
  };

  const nudgeSelectionWithArrows = (
    dxDir: number,
    dyDir: number,
    coarseShift: boolean
  ): boolean => {
    if (activeTool !== 'select') return false;
    if (editorMode === 'objects') {
      const isObjectSource = (src?: SelectedMapEntity['source']) =>
        src === 'placed' ||
        src === 'obstacle' ||
        src === 'building' ||
        src === 'camp' ||
        src === 'structure' ||
        src === 'debris';
      const selectedObjects = boxSelectedEntities.filter((e) => isObjectSource(e.source));
      const targets =
        selectedObjects.length > 0
          ? selectedObjects
          : isObjectSource(selectedEntity.source)
            ? [selectedEntity]
            : [];
      if (targets.length === 0) return false;
      const usesTileGrid = snapObjectsToGrid || targets.every((t) => t.source === 'debris');
      const step = usesTileGrid
        ? worldCellSize
        : coarseShift
          ? worldCellSize
          : Math.max(4, Math.round(worldCellSize / 8));
      const drag: ObjectDragState = {
        startX: 0,
        startY: 0,
        entities: targets.map((t) => ({ ...t })),
        initialSnapshot: cloneSnapshot(snapshot),
        initialBaseMap: cloneGameData(baseMap),
        moved: true,
      };
      applyObjectDragDelta(drag, dxDir * step, dyDir * step);
      if (targets.some((t) => t.source === 'placed' || t.source === 'debris')) {
        setUndoStack((prev) => [...prev.slice(-29), drag.initialSnapshot]);
        setRedoStack([]);
      }
      setStatusMessage(
        targets.length === 1
          ? `Moved ${targets[0].title}.`
          : `Moved ${targets.length} selected objects.`
      );
      return true;
    }

    if (editorMode === 'paths') {
      const selectedPts = boxSelectedEntities.filter((e) => e.source === 'pathPoint');
      const targets =
        selectedPts.length > 0
          ? selectedPts
          : selectedEntity.source === 'pathPoint' || selectedEntity.source === 'path'
            ? [selectedEntity]
            : selectedPathObj
              ? [buildPathEntity(selectedPathObj, layerSettings.path.width)]
              : [];
      if (targets.length === 0) return false;
      const step = snapPathsToGrid
        ? worldCellSize
        : coarseShift
          ? worldCellSize
          : Math.max(4, Math.round(worldCellSize / 8));
      const drag: ObjectDragState = {
        startX: 0,
        startY: 0,
        entities: targets.map((t) => ({ ...t })),
        initialSnapshot: cloneSnapshot(snapshot),
        initialBaseMap: cloneGameData(baseMap),
        moved: true,
      };
      applyObjectDragDelta(drag, dxDir * step, dyDir * step);
      setStatusMessage(
        targets.length === 1
          ? `Moved ${targets[0].title}.`
          : `Moved ${targets.length} path points.`
      );
      return true;
    }

    return false;
  };

  const finishObjectDrag = (): boolean => {
    const drag = objectDragRef.current;
    if (!drag) return false;
    objectDragRef.current = null;
    if (drag.moved) {
      const usedSnapshot = drag.entities.some(
        (entity) => entity.source === 'placed' || entity.source === 'debris'
      );
      if (usedSnapshot) {
        setUndoStack((prev) => [...prev.slice(-29), drag.initialSnapshot]);
        setRedoStack([]);
      }
      setStatusMessage(
        drag.entities.length === 1
          ? `Moved ${drag.entities[0].title}.`
          : `Moved ${drag.entities.length} selected objects.`
      );
    } else if (drag.entities.length > 0) {
      const target = drag.entities[0];
      setStatusMessage(`Selected ${target.title} (${target.x}, ${target.y}).`);
    }
    return true;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const isTouch = e.pointerType === 'touch';
    const capturePointer = () => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events
      }
    };
    const { x, y, col, row } = toWorldCoords(e);
    strokePaintedKeysRef.current.clear();

    if (editorMode === 'actions') {
      if (pickTarget) {
        applyActionPick(x, y);
      } else if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, undefined, () => {
          setStatusMessage('Action mode: edit rules on the right, or click a Pick button first.');
        });
      } else {
        setStatusMessage('Action mode: edit rules on the right, or click a Pick button first.');
      }
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'erasePath') {
      const currentPaths = getGamePaths(baseMap);
      const closestPath = findPathLineHit(currentPaths, x, y, 36, true);
      if (!closestPath) {
        setStatusMessage('Click directly on a path line or point to erase it.');
        return;
      }
      const twin = mirrorSymmetry
        ? findMirroredTwinPath(
            currentPaths,
            closestPath,
            worldWidth,
            worldHeight,
            worldCellSize,
            mirrorAxis
          )
        : null;
      const idsToErase = new Set<string>([closestPath.id, ...(twin ? [twin.id] : [])]);
      const nextPaths = currentPaths.filter((p) => !idsToErase.has(p.id));
      setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
      if (selectedPathId && idsToErase.has(selectedPathId)) {
        setSelectedPathId(null);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'Path Erased',
          kind: 'Path Selection',
          behavior: 'Click Add point to start a new path',
          x,
          y,
          radius: 0,
          spriteKey: 'ui_icon_path',
        });
      }
      setStatusMessage(`Erased ${closestPath.name}${twin ? ' + mirrored' : ''}.`);
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'erasePoint') {
      const currentPaths = getGamePaths(baseMap);
      const hit = findPathPointHit(currentPaths, x, y, 42);
      if (!hit) {
        setStatusMessage('Click near a path point to erase it.');
        return;
      }
      const erasedPath = hit.path;
      const hitPointIdx = hit.pointIndex;
      const removals = new Map<string, Set<number>>([[erasedPath.id, new Set([hitPointIdx])]]);
      if (mirrorSymmetry) {
        const srcPt = erasedPath.points[hitPointIdx];
        if (srcPt) {
          const m = mirrorWorldPoint(srcPt.x, srcPt.y, worldWidth, worldHeight, mirrorAxis);
          if (Math.hypot(m.x - srcPt.x, m.y - srcPt.y) > 12) {
            const tol = Math.max(24, worldCellSize * 0.65);
            for (const candidatePath of currentPaths) {
              candidatePath.points.forEach((cPt, cIdx) => {
                if (Math.hypot(cPt.x - m.x, cPt.y - m.y) <= tol) {
                  if (!removals.has(candidatePath.id)) removals.set(candidatePath.id, new Set());
                  removals.get(candidatePath.id)!.add(cIdx);
                }
              });
            }
          }
        }
      }
      const nextPaths = currentPaths
        .map((p) => {
          const set = removals.get(p.id);
          return set ? { ...p, points: p.points.filter((_, idx) => !set.has(idx)) } : p;
        })
        .filter((p) => p.points.length > 0);
      setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
      const updated = nextPaths.find((p) => p.id === erasedPath.id) ?? null;
      if (selectedPathId === erasedPath.id) {
        setBoxSelectedEntities([]);
        if (updated) {
          setSelectedEntity(buildPathEntity(updated, layerSettings.path.width));
        } else {
          setSelectedPathId(null);
          setSelectedEntity({
            source: 'none',
            title: 'Path Removed',
            kind: 'Path Selection',
            behavior: 'Click Add point to start a new path',
            x,
            y,
            radius: 0,
            spriteKey: 'ui_icon_path',
          });
        }
      }
      setStatusMessage(
        `Removed point ${hitPointIdx + 1} from ${erasedPath.name}${
          mirrorSymmetry ? ' + mirrored' : ''
        }.`
      );
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'addPoint') {
      const worldDim = { cellSize: worldCellSize, tilesX: worldTilesX, tilesY: worldTilesY };
      const px = snapPathsToGrid ? snapCoordToTileCenter(x, 'x', worldDim) : x;
      const py = snapPathsToGrid ? snapCoordToTileCenter(y, 'y', worldDim) : y;
      const mirroredRaw = mirrorWorldPoint(px, py, worldWidth, worldHeight, mirrorAxis);
      const mx = snapPathsToGrid ? snapCoordToTileCenter(mirroredRaw.x, 'x', worldDim) : mirroredRaw.x;
      const my = snapPathsToGrid ? snapCoordToTileCenter(mirroredRaw.y, 'y', worldDim) : mirroredRaw.y;
      const hasDistinctMirror = mirrorSymmetry && Math.hypot(mx - px, my - py) > 12;
      const currentPaths = getGamePaths(baseMap);
      const targetIndex = selectedPathId
        ? currentPaths.findIndex((p) => p.id === selectedPathId)
        : -1;
      if (targetIndex >= 0) {
        const targetPath = currentPaths[targetIndex];
        const nextPoints = [...targetPath.points, { x: px, y: py }];
        const updatedPath: MapPath = { ...targetPath, points: nextPoints };
        let nextPaths = currentPaths.map((p, idx) => (idx === targetIndex ? updatedPath : p));
        if (hasDistinctMirror) {
          const twin = findMirroredTwinPath(
            currentPaths,
            targetPath,
            worldWidth,
            worldHeight,
            worldCellSize,
            mirrorAxis
          );
          if (twin) {
            nextPaths = nextPaths.map((p) =>
              p.id === twin.id ? { ...p, points: [...p.points, { x: mx, y: my }] } : p
            );
          } else {
            const tol = Math.max(28, worldCellSize * 0.7);
            const isSelfSymmetric =
              targetPath.points.length >= 2 &&
              targetPath.points.every((pt) => {
                const mp = mirrorWorldPoint(pt.x, pt.y, worldWidth, worldHeight, mirrorAxis);
                return targetPath.points.some((o) => Math.hypot(o.x - mp.x, o.y - mp.y) <= tol);
              });
            if (isSelfSymmetric) {
              const mirroredSelf: MapPath = {
                ...updatedPath,
                points: [...updatedPath.points, { x: mx, y: my }],
              };
              nextPaths = nextPaths.map((p, idx) => (idx === targetIndex ? mirroredSelf : p));
            } else {
              const mirroredPts = nextPoints.map((pt) => {
                const mp = mirrorWorldPoint(pt.x, pt.y, worldWidth, worldHeight, mirrorAxis);
                return {
                  x: snapPathsToGrid ? snapCoordToTileCenter(mp.x, 'x', worldDim) : mp.x,
                  y: snapPathsToGrid ? snapCoordToTileCenter(mp.y, 'y', worldDim) : mp.y,
                };
              });
              nextPaths = [
                ...nextPaths,
                {
                  id: `${targetPath.id}-mirror`,
                  name: `${targetPath.name} (Mirror)`,
                  points: mirroredPts,
                  closed: targetPath.closed,
                },
              ];
            }
          }
        }
        setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
        const newPointIndex = nextPoints.length - 1;
        selectPathPointItem(updatedPath, newPointIndex);
        setStatusMessage(
          `Added point ${newPointIndex + 1} (${px}, ${py}) to ${updatedPath.name}${
            hasDistinctMirror ? ' + mirrored' : ''
          }.`
        );
      } else {
        const baseId = `path-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const baseName = `Path ${currentPaths.length + 1}`;
        const newPath: MapPath = {
          id: baseId,
          name: baseName,
          points: [{ x: px, y: py }],
          closed: false,
        };
        const nextPaths = [...currentPaths, newPath];
        if (hasDistinctMirror) {
          nextPaths.push({
            id: `${baseId}-mirror`,
            name: `${baseName} (Mirror)`,
            points: [{ x: mx, y: my }],
            closed: false,
          });
        }
        setBaseMap((current) => syncLaneFromPaths(cloneGameData(current), nextPaths));
        selectPathPointItem(newPath, 0);
        setStatusMessage(
          `Created ${newPath.name} with point 1 at (${px}, ${py})${
            hasDistinctMirror ? ' + mirrored' : ''
          }.`
        );
      }
      return;
    }

    if (
      selectedLayerMode === 'tiles' &&
      (activeTool === 'spawn' ||
        (activeTool === 'brush' &&
          activeBrush.paletteKind !== 'terrain' &&
          activeBrush.paletteKind !== 'debris'))
    ) {
      setStatusMessage('Raster mode paints tile and debris sprites only.');
      return;
    }

    if (
      selectedLayerMode === 'objects' &&
      (activeTool === 'fill' ||
        (activeTool === 'brush' && activeBrush.paletteKind === 'terrain'))
    ) {
      setStatusMessage('Object mode places props, debris, units, and buildings.');
      return;
    }

    if (activeTool === 'select') {
      const svgWidth = Math.max(200, e.currentTarget.getBoundingClientRect().width);
      const touchPad = isTouch ? Math.max(16, (18 * worldWidth) / svgWidth) : 0;

      if (editorMode === 'paths') {
        const hitPt = findPathPointHit(visibleMapPaths, x, y, 30 + touchPad);
        if (hitPt) {
          const hit = buildPathPointEntity(hitPt.path, hitPt.pointIndex);
          const alreadySelected = boxSelectedEntities.some(
            (ent) => ent.source === hit.source && ent.id === hit.id
          );
          const dragEntities =
            alreadySelected && boxSelectedEntities.length > 0 ? boxSelectedEntities : [hit];
          if (!alreadySelected) {
            setBoxSelectedEntities([hit]);
            setSelectedPathId(hitPt.path.id);
            setSelectedEntity(hit);
          }
          capturePointer();
          objectDragRef.current = {
            startX: x,
            startY: y,
            entities: dragEntities.map((ent) => ({ ...ent })),
            initialSnapshot: cloneSnapshot(snapshot),
            initialBaseMap: cloneGameData(baseMap),
            moved: false,
          };
          return;
        }
        const hitLinePath = !hidePathLines
          ? findPathLineHit(visibleMapPaths, x, y, 24 + touchPad)
          : null;
        const hitWholePath =
          hitLinePath ?? (showPathRegions ? findClosedPathHit(visibleMapPaths, x, y) : null);
        if (hitWholePath) {
          const pathEntity = buildPathEntity(hitWholePath, layerSettings.path.width);
          setSelectedPathId(hitWholePath.id);
          setBoxSelectedEntities([]);
          setSelectedEntity(pathEntity);
          capturePointer();
          objectDragRef.current = {
            startX: x,
            startY: y,
            entities: [{ ...pathEntity }],
            initialSnapshot: cloneSnapshot(snapshot),
            initialBaseMap: cloneGameData(baseMap),
            moved: false,
          };
          return;
        }
      }
      if (editorMode === 'objects') {
        const hitList = collectObjectsInSelection({
          baseMap,
          snapshot,
          objectLayersVisible,
          effectiveDebrisByTile,
          end: { x, y },
          left: x,
          right: x,
          top: y,
          bottom: y,
          isClick: true,
          hitPadding: touchPad,
        });
        if (hitList.length > 0) {
          const hit = hitList[0];
          const alreadySelected = boxSelectedEntities.some(
            (ent) => ent.source === hit.source && ent.id === hit.id
          );
          const dragEntities =
            alreadySelected && boxSelectedEntities.length > 0 ? boxSelectedEntities : [hit];
          if (!alreadySelected) {
            setBoxSelectedEntities([hit]);
            setSelectedEntity(hit);
            if (hit.itemId && allEditorPaletteItems.some((item) => item.id === hit.itemId)) {
              setObjectEditorItemId(hit.itemId);
            }
          }
          capturePointer();
          objectDragRef.current = {
            startX: x,
            startY: y,
            entities: dragEntities.map((ent) => ({ ...ent })),
            initialSnapshot: cloneSnapshot(snapshot),
            initialBaseMap: cloneGameData(baseMap),
            moved: false,
          };
          return;
        }
      }
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, undefined, () => {
          if (editorMode === 'tiles') {
            inspectTile(col, row);
            return;
          }
          if (editorMode === 'paths') {
            setSelectedPathId(null);
            setBoxSelectedEntities([]);
            setSelectedEntity({
              source: 'none',
              title: 'No Path Selected',
              kind: 'Path Selection',
              behavior: 'Tap a line or point to select & drag',
              x,
              y,
              radius: 0,
              spriteKey: 'ui_icon_path',
            });
            return;
          }
          if (editorMode === 'objects') {
            setBoxSelectedEntities([]);
            setSelectedEntity({
              source: 'none',
              title: 'Empty Terrain',
              kind: 'Selection',
              behavior: 'Tap an object to select or drag it',
              x,
              y,
              radius: 0,
              spriteKey: 'grass0',
            });
          }
        });
        return;
      }
      capturePointer();
      selectionDragRef.current = { x, y, col, row };
      setSelectionBox({ x1: x, y1: y, x2: x, y2: y });
      if (editorMode === 'tiles') setSelectedTileArea(null);
      setBoxSelectedEntities([]);
      return;
    }

    if (activeTool === 'eraser') {
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, undefined, () => {
          eraseAtPoint(x, y, col, row);
        });
        return;
      }
      capturePointer();
      eraseAtPoint(x, y, col, row);
      return;
    }

    if (activeTool === 'fill') {
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, undefined, () => {
          floodFillTileAt(col, row);
        });
        return;
      }
      capturePointer();
      floodFillTileAt(col, row);
      return;
    }

    if (activeTool === 'spawn') {
      const flagItem: PaletteItem = {
        id: 'spawn_marker',
        label: 'Spawn Marker',
        spriteKey: 'ui_icon_flag',
        paletteKind: 'prop',
        kindHint: 'Spawn / Objective Flag',
        defaultRadius: 20,
        drawSize: 44,
        previewColor: '#ef4444',
      };
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, undefined, () => {
          placeObjectAt(x, y, flagItem);
        });
        return;
      }
      capturePointer();
      placeObjectAt(x, y, flagItem);
      return;
    }

    if (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris') {
      capturePointer();
      isPaintingRef.current = true;
      paintTileAt(col, row, true);
    } else {
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, undefined, () => {
          placeObjectAt(x, y);
        });
        return;
      }
      capturePointer();
      placeObjectAt(x, y);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const coords = toWorldCoords(e);
    setHoverCoords(coords);
    if (objectDragRef.current) {
      const drag = objectDragRef.current;
      const dx = coords.x - drag.startX;
      const dy = coords.y - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      applyObjectDragDelta(drag, dx, dy);
      return;
    }
    if (selectionDragRef.current) {
      const start = selectionDragRef.current;
      setSelectionBox({ x1: start.x, y1: start.y, x2: coords.x, y2: coords.y });
      return;
    }
    if (
      isPaintingRef.current &&
      (activeTool === 'brush' || activeTool === 'add') &&
      (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris')
    ) {
      paintTileAt(coords.col, coords.row, false);
    }
  };

  const isEntitySelectableInMode = (entity: SelectedMapEntity) => {
    if (
      editorMode === 'image' ||
      editorMode === 'atlas' ||
      editorMode === 'frame' ||
      editorMode === 'tiles' ||
      editorMode === 'actions' ||
      editorMode === 'sample' ||
      editorMode === 'midi' ||
      editorMode === 'ui' ||
      editorMode === 'script'
    ) {
      return false;
    }
    if (editorMode === 'paths') return entity.source === 'path' || entity.source === 'pathPoint';
    return (
      entity.source === 'placed' ||
      entity.source === 'obstacle' ||
      entity.source === 'building' ||
      entity.source === 'camp' ||
      entity.source === 'structure' ||
      entity.source === 'debris'
    );
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }
    if (finishObjectDrag()) {
      stopPainting();
      return;
    }
    const start = selectionDragRef.current;
    if (!start) {
      stopPainting();
      return;
    }

    const end = toWorldCoords(e);
    selectionDragRef.current = null;
    setSelectionBox(null);
    const left = Math.min(start.x, end.x);
    const right = Math.max(start.x, end.x);
    const top = Math.min(start.y, end.y);
    const bottom = Math.max(start.y, end.y);
    const isClick = right - left < 12 && bottom - top < 12;

    if (editorMode === 'tiles') {
      if (isClick) {
        inspectTile(start.col, start.row);
      } else {
        setSelectedTileArea({
          col1: Math.min(start.col, end.col),
          row1: Math.min(start.row, end.row),
          col2: Math.max(start.col, end.col),
          row2: Math.max(start.row, end.row),
        });
        setBoxSelectedEntities([]);
        setStatusMessage(
          `Selected tile area: ${Math.abs(end.col - start.col) + 1} × ${
            Math.abs(end.row - start.row) + 1
          }.`
        );
      }
      stopPainting();
      return;
    }

    const intersectsSelection = (x: number, y: number, radius = 0) =>
      x + radius >= left && x - radius <= right && y + radius >= top && y - radius <= bottom;

    if (editorMode === 'paths') {
      const currentPaths = visibleMapPaths;
      if (isClick) {
        const hitPoint = findPathPointHit(currentPaths, end.x, end.y, 30);
        if (hitPoint) {
          selectPathPointItem(hitPoint.path, hitPoint.pointIndex);
          stopPainting();
          return;
        }

        const hitLinePath = !hidePathLines ? findPathLineHit(currentPaths, end.x, end.y, 22) : null;
        if (hitLinePath) {
          selectPathLine(hitLinePath);
          stopPainting();
          return;
        }

        const hitRegionPath = showPathRegions
          ? findClosedPathHit(currentPaths, end.x, end.y)
          : null;
        if (hitRegionPath) {
          selectPathLine(hitRegionPath);
          stopPainting();
          return;
        }

        setSelectedPathId(null);
        setBoxSelectedEntities([]);
        setSelectedEntity({
          source: 'none',
          title: 'No Path Selected',
          kind: 'Path Selection',
          behavior: 'Click a line or point, or drag a box to select points',
          x: Math.round((left + right) / 2),
          y: Math.round((top + bottom) / 2),
          radius: 0,
          spriteKey: 'ui_icon_path',
        });
        setStatusMessage('No path or point selected.');
        stopPainting();
        return;
      }

      const selectedPoints: SelectedMapEntity[] = [];
      const selectedPathIds = new Set<string>();
      for (const path of currentPaths) {
        path.points.forEach((pt, idx) => {
          if (intersectsSelection(pt.x, pt.y, 18)) {
            selectedPoints.push(buildPathPointEntity(path, idx));
            selectedPathIds.add(path.id);
          }
        });
      }
      setBoxSelectedEntities(selectedPoints);
      if (selectedPoints.length > 0) {
        setSelectedPathId(selectedPathIds.size === 1 ? [...selectedPathIds][0] : null);
        setSelectedEntity(selectedPoints[0]);
        setStatusMessage(
          selectedPoints.length === 1
            ? `Selected ${selectedPoints[0].title} (${selectedPoints[0].x}, ${selectedPoints[0].y}).`
            : `Selected ${selectedPoints.length} path points.`
        );
      } else {
        setSelectedPathId(null);
        setSelectedEntity({
          source: 'none',
          title: 'No Path Points Selected',
          kind: 'Path Selection',
          behavior: 'Click a line or point, or drag a box to select points',
          x: Math.round((left + right) / 2),
          y: Math.round((top + bottom) / 2),
          radius: 0,
          spriteKey: 'ui_icon_path',
        });
        setStatusMessage('No path points selected.');
      }
      stopPainting();
      return;
    }

    const finalSelection = collectObjectsInSelection({
      baseMap,
      snapshot,
      objectLayersVisible,
      effectiveDebrisByTile,
      end,
      left,
      right,
      top,
      bottom,
      isClick,
    });
    setBoxSelectedEntities(finalSelection);
    if (finalSelection.length > 0) {
      setSelectedEntity(finalSelection[0]);
      if (
        finalSelection[0].itemId &&
        allEditorPaletteItems.some((item) => item.id === finalSelection[0].itemId)
      ) {
        setObjectEditorItemId(finalSelection[0].itemId);
      }
      setStatusMessage(
        finalSelection.length === 1
          ? `Selected ${finalSelection[0].title} (${finalSelection[0].x}, ${finalSelection[0].y}).`
          : `Selected ${finalSelection.length} objects in the selection box.`
      );
    } else {
      setSelectedEntity({
        source: 'none',
        title: 'No Objects Selected',
        kind: 'Object Selection',
        behavior: 'Click an object or drag a box to select objects',
        x: Math.round((left + right) / 2),
        y: Math.round((top + bottom) / 2),
        radius: 0,
      });
      setStatusMessage('No objects selected.');
    }
    stopPainting();
  };

  const handleSelectMapObject = (e: React.MouseEvent, entity: SelectedMapEntity) => {
    if (e.button !== 0) return;
    if (activeTool === 'eraser') return;
    if (activeTool !== 'select') return;
    if (editorMode === 'objects') return;
    if (editorMode === 'paths') return;
    if (!isEntitySelectableInMode(entity)) return;
    e.stopPropagation();
    if (entity.source === 'path') {
      setSelectedPathId(entity.id ?? null);
      setBoxSelectedEntities([]);
      setSelectedEntity(entity);
      setStatusMessage(`Selected ${entity.title}.`);
      return;
    }
    if (entity.source === 'pathPoint' && entity.id) {
      const sep = entity.id.lastIndexOf(':');
      if (sep > 0) setSelectedPathId(entity.id.slice(0, sep));
    }
    setBoxSelectedEntities([entity]);
    setSelectedEntity(entity);
    setStatusMessage(`Inspecting ${entity.title} (${entity.x}, ${entity.y}).`);
  };

  return {
    stopPainting,
    commitSnapshot,
    updateSelectedPathScatter,
    handleReseedSelectedPathScatter,
    handleStampScatteredUnits,
    handleUpdateActionRule,
    handleCreateActionRule,
    handleDeleteActionRule,
    handleDuplicateActionRule,
    handleMoveActionRule,
    handleToggleActionRuleEnabled,
    handleResetDefaultActionRules,
    handleUndo,
    handleRedo,
    handleCopyOrCutSelection,
    handlePasteSelection,
    handleSelectTileLayer,
    handleToggleTileLayerVisibility,
    handleCreateCustomTileLayer,
    handleDeleteCustomTileLayer,
    handleRenameTileLayer,
    handleAddLayerSprite,
    handleAddLayerSpritesBatch,
    handleRemoveLayerSprite,
    handleSelectAutotileSet,
    handleRenamePathLayer,
    handleRenameObjectLayer,
    handleRenameActionRule,
    handleTogglePathVisibility,
    handleCreateNewPath,
    handleDeletePathLayer,
    handleSelectObjectLayer,
    handleToggleObjectLayer,
    selectEditorMode,
    updateSelectedProperty,
    updateSelectedTile,
    selectPaletteItem,
    handleAddPaletteUnit,
    handleRemovePaletteUnit,
    handleRestoreDefaultUnits,
    applyTileArea,
    applyPathPaintToTiles,
    selectPathLine,
    selectPathPointItem,
    togglePathClosed,
    updatePathParticleEmitter,
    updatePlacedObjectParticleEmitter,
    handleDeleteSelected,
    finishObjectDrag,
    nudgeSelectionWithArrows,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerUp,
    handleSelectMapObject,
  };
}
