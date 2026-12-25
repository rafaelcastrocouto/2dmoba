import React from 'react';
import SPRITE_COLLECTION from '../../../../games/empty/empty-sprite-collection.json';
import { SpriteCollectionManifest } from '../../../game/atlas';
import {
  CELL_SIZE,
  decodeCustomLayerTiles,
  getMapSettings,
  MapAudioSample,
  MapControlBindings,
  MapCustomUnitDef,
  MapData,
  MapEditorLayerSettings,
  MapFrameAnimationLibrary,
  MapMirrorAxis,
  MapSoundtrack,
  syncHeroConfigsFromMapData,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../../game/constants';
import {
  cloneFrameAnimationLibrary,
  createStarterFrameAnimationLibrary,
} from '../../../game/frameAnimations';
import { cloneControlBindings } from '../../../game/keybindings';
import { cloneMapActionRules, MapActionRule } from '../../../game/mapActions';
import { resolveMapScripts } from '../../../game/mapScriptsZip';
import {
  ensureMapUiScriptEntry,
  MAP_UI_SCRIPT_FILENAME,
  parseMapUiFlowFromScript,
} from '../../../game/mapUiScripts';
import { cloneSoundtrack, createStarterSoundtrack } from '../midi';
import { cloneAudioSamples } from '../sample';
import {
  filterUiFlowGraphForEditor,
  getLiveUiFlowGraph,
  mergeGameAndMapUiFlow,
  UiFlowGraph,
} from '../../../game/uiFlow';
import {
  deleteCustomInGameMap,
  extractMapCandidatesFromJsonText,
  getInGameMaps,
  ImportedMapCandidate,
  InGameMapEntry,
  saveCustomInGameMap,
} from '../../../game/mapStorage';
import { normalizeSpriteCollectionManifest } from '../atlas';
import { setMapAtlasSheet } from '../../../game/sprites';
import { ImageBox, PAINT_PALETTE_COLORS } from '../paint';
import { getProceduralMapObjects } from '../path';
import { TileArea } from '../tiles';
import {
  ActionPickTarget,
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  customUnitDefToPaletteItem,
  EDITOR_MAP_STORAGE_KEY,
  EditorPanel,
  EditorSnapshot,
  EMPTY_SNAPSHOT,
  getLayerSettings,
  hydrateEditorMapData,
  hydrateObjectOverridesFromMap,
  hydratePlacedItemsFromMapData,
  ImageSpriteLayer,
  LayerKey,
  ObjectOverride,
  SelectedMapEntity,
  SelectionDrag,
  serializeEditedMapData,
} from '../types';
import { AtlasUndoEntry, ImageUndoEntry, ObjectDragState } from './types';

interface UseMapPersistenceParams {
  baseMap: MapData;
  customSprites: Record<string, string>;
  atlasManifest: SpriteCollectionManifest;
  layerSettings: MapEditorLayerSettings;
  objectOverrides: Record<string, ObjectOverride>;
  customUnits: MapCustomUnitDef[];
  removedPaletteUnitIds: string[];
  mapActions: MapActionRule[];
  audioSamples: MapAudioSample[];
  soundtrack: MapSoundtrack;
  frameAnimations: MapFrameAnimationLibrary;
  mapScripts: Record<string, string>;
  getPackedScriptsZip?: (scripts: Record<string, string>) => string | undefined;
  uiFlow: UiFlowGraph;
  controlBindings?: MapControlBindings;
  imagePaletteColors: string[];
  snapshot: EditorSnapshot;
  mirrorSymmetry: boolean;
  mirrorAxis: MapMirrorAxis;
  selectedImageSpriteKey: string;
  saveMapName: string;
  fileInputRef: React.MutableRefObject<HTMLInputElement | null>;
  latestCustomSpritesRef: React.MutableRefObject<Record<string, string>>;
  latestAtlasImageDataUrlRef?: React.MutableRefObject<string | undefined>;
  imageSelectionDragRef: React.MutableRefObject<{ x: number; y: number } | null>;
  selectionDragRef: React.MutableRefObject<SelectionDrag | null>;
  objectDragRef: React.MutableRefObject<ObjectDragState | null>;
  setBaseMap: React.Dispatch<React.SetStateAction<MapData>>;
  setLayerSettings: React.Dispatch<React.SetStateAction<MapEditorLayerSettings>>;
  setCustomUnits: React.Dispatch<React.SetStateAction<MapCustomUnitDef[]>>;
  setRemovedPaletteUnitIds: React.Dispatch<React.SetStateAction<string[]>>;
  setObjectOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
  setAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>>;
  setCustomSprites: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setSelectedImageSpriteKey: React.Dispatch<React.SetStateAction<string>>;
  setSelectedImageSpriteKeys?: React.Dispatch<React.SetStateAction<string[]>>;
  setImageWorkspaceKey: React.Dispatch<React.SetStateAction<string>>;
  setImageLayerStacks: React.Dispatch<React.SetStateAction<Record<string, ImageSpriteLayer[]>>>;
  setActiveImageLayerIds: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setImagePaletteColors: React.Dispatch<React.SetStateAction<string[]>>;
  setImageReloadNonce: React.Dispatch<React.SetStateAction<number>>;
  setSnapshot: React.Dispatch<React.SetStateAction<EditorSnapshot>>;
  setLayersVisible: React.Dispatch<React.SetStateAction<Record<LayerKey, boolean>>>;
  setUndoStack: React.Dispatch<React.SetStateAction<EditorSnapshot[]>>;
  setRedoStack: React.Dispatch<React.SetStateAction<EditorSnapshot[]>>;
  setImageUndoStack: React.Dispatch<React.SetStateAction<ImageUndoEntry[]>>;
  setImageRedoStack: React.Dispatch<React.SetStateAction<ImageUndoEntry[]>>;
  setAtlasUndoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setAtlasRedoStack: React.Dispatch<React.SetStateAction<AtlasUndoEntry[]>>;
  setSelectedTileArea: React.Dispatch<React.SetStateAction<TileArea | null>>;
  setSelectedTileLayerId: React.Dispatch<React.SetStateAction<string>>;
  setSelectedPixelArea: React.Dispatch<React.SetStateAction<ImageBox | null>>;
  setImageSelectionBox: React.Dispatch<React.SetStateAction<ImageBox | null>>;
  setSelectionBox: React.Dispatch<
    React.SetStateAction<{ x1: number; y1: number; x2: number; y2: number } | null>
  >;
  setSelectedPathId: React.Dispatch<React.SetStateAction<string | null>>;
  setBoxSelectedEntities: React.Dispatch<React.SetStateAction<SelectedMapEntity[]>>;
  setMapActions: React.Dispatch<React.SetStateAction<MapActionRule[]>>;
  setAudioSamples: React.Dispatch<React.SetStateAction<MapAudioSample[]>>;
  setSelectedSampleId: React.Dispatch<React.SetStateAction<string | null>>;
  setSoundtrack: React.Dispatch<React.SetStateAction<MapSoundtrack>>;
  setActiveMidiSongId: React.Dispatch<React.SetStateAction<string>>;
  setActiveMidiInstrumentId: React.Dispatch<React.SetStateAction<string>>;
  setFrameAnimations: React.Dispatch<React.SetStateAction<MapFrameAnimationLibrary>>;
  setFrameUndoStack: React.Dispatch<React.SetStateAction<MapFrameAnimationLibrary[]>>;
  setFrameRedoStack: React.Dispatch<React.SetStateAction<MapFrameAnimationLibrary[]>>;
  setSelectedFrameAnimationId: React.Dispatch<React.SetStateAction<string>>;
  setSelectedFrameTrackId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedFrameKeyframeId: React.Dispatch<React.SetStateAction<string | null>>;
  setMapScripts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSyncMapScriptsToIde?: (scripts?: Record<string, string>, editGame?: boolean) => void;
  onEditGameChange?: (editGame: boolean) => void;
  setSelectedRuleId: React.Dispatch<React.SetStateAction<string | null>>;
  setPickTarget: React.Dispatch<React.SetStateAction<ActionPickTarget>>;
  setUiFlow: React.Dispatch<React.SetStateAction<UiFlowGraph>>;
  setControlBindings?: React.Dispatch<React.SetStateAction<MapControlBindings>>;
  setUiUndoStack: React.Dispatch<React.SetStateAction<UiFlowGraph[]>>;
  setUiRedoStack: React.Dispatch<React.SetStateAction<UiFlowGraph[]>>;
  setSelectedUiScreenId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingUiScreenId?: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedUiDomElementId?: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedUiConnectionId: React.Dispatch<React.SetStateAction<string | null>>;
  setPendingConnectSourceId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEntity: React.Dispatch<React.SetStateAction<SelectedMapEntity>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
  setInGameMaps: React.Dispatch<React.SetStateAction<InGameMapEntry[]>>;
  setEditorPanel: React.Dispatch<React.SetStateAction<EditorPanel>>;
  setSaveMapName: React.Dispatch<React.SetStateAction<string>>;
  setSaveMapError: React.Dispatch<React.SetStateAction<string>>;
  setPendingImportFile: React.Dispatch<
    React.SetStateAction<{ fileName: string; candidates: ImportedMapCandidate[] } | null>
  >;
  onSavedMap?: (savedMap: MapData) => void;
  onTestMap: (mapData: MapData) => void;
}

export function useMapPersistence(params: UseMapPersistenceParams) {
  const {
    baseMap,
    customSprites,
    atlasManifest,
    layerSettings,
    objectOverrides,
    customUnits,
    removedPaletteUnitIds,
    mapActions,
    audioSamples,
    soundtrack,
    frameAnimations,
    mapScripts,
    getPackedScriptsZip,
    uiFlow,
    controlBindings,
    imagePaletteColors,
    snapshot,
    mirrorSymmetry,
    mirrorAxis,
    selectedImageSpriteKey,
    saveMapName,
    fileInputRef,
    latestCustomSpritesRef,
    latestAtlasImageDataUrlRef,
    imageSelectionDragRef,
    selectionDragRef,
    objectDragRef,
    setBaseMap,
    setLayerSettings,
    setCustomUnits,
    setRemovedPaletteUnitIds,
    setObjectOverrides,
    setAtlasManifest,
    setCustomSprites,
    setSelectedImageSpriteKey,
    setSelectedImageSpriteKeys,
    setImageWorkspaceKey,
    setImageLayerStacks,
    setActiveImageLayerIds,
    setImagePaletteColors,
    setImageReloadNonce,
    setSnapshot,
    setLayersVisible,
    setUndoStack,
    setRedoStack,
    setImageUndoStack,
    setImageRedoStack,
    setAtlasUndoStack,
    setAtlasRedoStack,
    setSelectedTileArea,
    setSelectedTileLayerId,
    setSelectedPixelArea,
    setImageSelectionBox,
    setSelectionBox,
    setSelectedPathId,
    setBoxSelectedEntities,
    setMapActions,
    setAudioSamples,
    setSelectedSampleId,
    setSoundtrack,
    setActiveMidiSongId,
    setActiveMidiInstrumentId,
    setFrameAnimations,
    setFrameUndoStack,
    setFrameRedoStack,
    setSelectedFrameAnimationId,
    setSelectedFrameTrackId,
    setSelectedFrameKeyframeId,
    setMapScripts,
    onSyncMapScriptsToIde,
    onEditGameChange,
    setSelectedRuleId,
    setPickTarget,
    setUiFlow,
    setControlBindings,
    setUiUndoStack,
    setUiRedoStack,
    setSelectedUiScreenId,
    setEditingUiScreenId,
    setSelectedUiDomElementId,
    setSelectedUiConnectionId,
    setPendingConnectSourceId,
    setSelectedEntity,
    setStatusMessage,
    setInGameMaps,
    setEditorPanel,
    setSaveMapName,
    setSaveMapError,
    setPendingImportFile,
    onSavedMap,
    onTestMap,
  } = params;

  const buildEditedMapData = (): MapData =>
    serializeEditedMapData({
      baseMap,
      customSprites,
      atlasManifest,
      atlasImageDataUrl: latestAtlasImageDataUrlRef?.current,
      layerSettings,
      objectOverrides,
      customUnits,
      removedPaletteUnitIds,
      actions: mapActions,
      audioSamples,
      soundtrack,
      frameAnimations,
      scripts: mapScripts,
      scriptsZip: getPackedScriptsZip?.(mapScripts),
      uiFlow,
      controlBindings,
      colorPalette: imagePaletteColors,
      snapshot,
      getProceduralObjects: (m, s) => getProceduralMapObjects(m, s, mirrorSymmetry, mirrorAxis),
    });

  const loadMapIntoEditor = (mapData: MapData, status: string) => {
    const hydrated = hydrateEditorMapData(mapData);
    syncHeroConfigsFromMapData(hydrated);
    const loadedCustomUnits = hydrated.customUnits?.map((unit) => ({ ...unit })) ?? [];
    const loadedRemovedUnitIds = hydrated.removedPaletteUnitIds
      ? [...hydrated.removedPaletteUnitIds]
      : [];
    setBaseMap(hydrated);
    setLayerSettings(getLayerSettings(hydrated));
    setCustomUnits(loadedCustomUnits);
    setRemovedPaletteUnitIds(loadedRemovedUnitIds);
    setObjectOverrides(
      hydrateObjectOverridesFromMap(hydrated, [
        ...ALL_PALETTE_ITEMS,
        ...loadedCustomUnits.map(customUnitDefToPaletteItem),
      ])
    );
    const loadedManifest = normalizeSpriteCollectionManifest(
      (hydrated.atlasLayout ?? SPRITE_COLLECTION) as Partial<SpriteCollectionManifest>
    );
    setMapAtlasSheet(hydrated.atlasImageDataUrl, loadedManifest);
    if (latestAtlasImageDataUrlRef) {
      latestAtlasImageDataUrlRef.current = hydrated.atlasImageDataUrl;
    }
    setAtlasManifest(loadedManifest);
    latestCustomSpritesRef.current = { ...hydrated.customSprites };
    setCustomSprites({ ...hydrated.customSprites });
    const nextSpriteKey = loadedManifest.sprites.some((s) => s.key === selectedImageSpriteKey)
      ? selectedImageSpriteKey
      : loadedManifest.sprites[0]?.key ?? 'roTree';
    setSelectedImageSpriteKey(nextSpriteKey);
    setSelectedImageSpriteKeys?.(nextSpriteKey ? [nextSpriteKey] : []);
    setImageWorkspaceKey(nextSpriteKey);
    setImageLayerStacks({});
    setActiveImageLayerIds({});
    setImagePaletteColors(
      hydrated.colorPalette?.length ? [...hydrated.colorPalette] : [...PAINT_PALETTE_COLORS]
    );
    setImageReloadNonce((n) => n + 1);
    const hydratedSnapshot = cloneSnapshot(EMPTY_SNAPSHOT);
    for (const layer of hydrated.editorLayers?.tiles?.customLayers ?? []) {
      hydratedSnapshot.customLayerTiles[layer.id] = decodeCustomLayerTiles(layer.tiles);
    }
    hydratedSnapshot.placedItems = hydratePlacedItemsFromMapData(hydrated, loadedCustomUnits);
    setSnapshot(hydratedSnapshot);
    setLayersVisible((prev) => ({
      ...prev,
      terrainLane: !hydrated.editorLayers?.tiles?.laneDeleted,
    }));
    setUndoStack([]);
    setRedoStack([]);
    setImageUndoStack([]);
    setImageRedoStack([]);
    setAtlasUndoStack([]);
    setAtlasRedoStack([]);
    setSelectedTileArea(null);
    setSelectedTileLayerId('grass');
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    imageSelectionDragRef.current = null;
    selectionDragRef.current = null;
    objectDragRef.current = null;
    setSelectionBox(null);
    setSelectedPathId(null);
    setBoxSelectedEntities([]);
    const loadedActions = hydrated.actions ? cloneMapActionRules(hydrated.actions) : [];
    setMapActions(loadedActions);
    const loadedAudioSamples = cloneAudioSamples(hydrated.audioSamples);
    setAudioSamples(loadedAudioSamples);
    setSelectedSampleId(loadedAudioSamples[0]?.id ?? null);
    const loadedSoundtrack =
      cloneSoundtrack(hydrated.soundtrack) ?? createStarterSoundtrack();
    setSoundtrack(loadedSoundtrack);
    const initialSong =
      loadedSoundtrack.songs.find((s) => s.id === loadedSoundtrack.activeSongId) ??
      loadedSoundtrack.songs[0];
    setActiveMidiSongId(initialSong?.id ?? '');
    setActiveMidiInstrumentId(initialSong?.instruments[0]?.id ?? '');
    const loadedFrameAnimations =
      cloneFrameAnimationLibrary(hydrated.frameAnimations) ??
      createStarterFrameAnimationLibrary();
    setFrameAnimations(loadedFrameAnimations);
    setFrameUndoStack([]);
    setFrameRedoStack([]);
    const initialFrameAnim =
      loadedFrameAnimations.animations.find(
        (a) => a.id === loadedFrameAnimations.activeAnimationId
      ) ?? loadedFrameAnimations.animations[0];
    setSelectedFrameAnimationId(initialFrameAnim?.id ?? '');
    setSelectedFrameTrackId(initialFrameAnim?.tracks[0]?.id ?? null);
    setSelectedFrameKeyframeId(initialFrameAnim?.tracks[0]?.keyframes[0]?.id ?? null);
    const loadedScriptsRaw = resolveMapScripts(hydrated) ?? {};
    const scriptParsedUiFlow = loadedScriptsRaw[MAP_UI_SCRIPT_FILENAME]
      ? parseMapUiFlowFromScript(loadedScriptsRaw[MAP_UI_SCRIPT_FILENAME])
      : null;
    const loadedUiFlow = mergeGameAndMapUiFlow(
      getLiveUiFlowGraph(),
      hydrated.uiFlow ?? scriptParsedUiFlow
    );
    const loadedScripts = ensureMapUiScriptEntry(loadedScriptsRaw, loadedUiFlow);
    const loadedEditGame = Boolean(getMapSettings(hydrated).editGame);
    onEditGameChange?.(loadedEditGame);
    setMapScripts(loadedScripts);
    onSyncMapScriptsToIde?.(loadedScripts, loadedEditGame);
    setSelectedRuleId(loadedActions[0]?.id ?? null);
    setPickTarget(null);
    setUiFlow(loadedUiFlow);
    setControlBindings?.(cloneControlBindings(hydrated.controlBindings));
    setUiUndoStack([]);
    setUiRedoStack([]);
    const visibleUi = filterUiFlowGraphForEditor(loadedUiFlow, loadedEditGame);
    setSelectedUiScreenId(visibleUi.screens[0]?.id ?? null);
    setEditingUiScreenId?.(null);
    setSelectedUiDomElementId?.(null);
    setSelectedUiConnectionId(null);
    setPendingConnectSourceId(null);
    const loadedCellSize = hydrated.world?.cellSize ?? CELL_SIZE;
    setSelectedEntity({
      source: 'none',
      title: hydrated.name,
      kind: 'Loaded Map',
      behavior: 'Map loaded',
      x: Math.round(((hydrated.world?.tilesX ?? WORLD_TILES_X) * loadedCellSize) / 2),
      y: Math.round(((hydrated.world?.tilesY ?? WORLD_TILES_Y) * loadedCellSize) / 2),
      radius: 0,
      spriteKey: 'ui_icon_map',
    });
    setStatusMessage(status);
  };

  const handleOpenInGameMapDialog = () => {
    setInGameMaps(getInGameMaps());
    setEditorPanel('openMap');
  };

  const handleLoadInGameMap = (entry: InGameMapEntry) => {
    loadMapIntoEditor(entry.mapData, `Opened in-game map "${entry.mapData.name}".`);
    setEditorPanel(null);
  };

  const handleDeleteInGameCustomMap = (mapId: string, mapName: string) => {
    const nextMaps = deleteCustomInGameMap(mapId);
    setInGameMaps(nextMaps);
    setStatusMessage(`Deleted saved map "${mapName}".`);
  };

  const handleOpenSaveMapDialog = () => {
    setInGameMaps(getInGameMaps());
    setSaveMapName(baseMap.name || 'Custom Map');
    setSaveMapError('');
    setEditorPanel('saveMap');
  };

  const handleConfirmSaveInGame = (event?: React.FormEvent) => {
    event?.preventDefault();
    const edited = buildEditedMapData();
    const res = saveCustomInGameMap(edited, saveMapName, baseMap.id);
    if (!res.ok || !res.savedMap) {
      setSaveMapError(res.error || 'Could not save map.');
      return;
    }
    if (res.maps) setInGameMaps(res.maps);
    loadMapIntoEditor(res.savedMap, `Saved "${res.savedMap.name}" to in-game maps.`);
    onSavedMap?.(res.savedMap);
    setEditorPanel(null);
  };

  const handleExportMap = () => {
    const edited = buildEditedMapData();
    try {
      window.localStorage.setItem(EDITOR_MAP_STORAGE_KEY, JSON.stringify(edited));
    } catch {
      // Ignore quota errors if localStorage is restricted
    }
    const json = JSON.stringify(edited, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${edited.id || '2dmoba'}-map.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${edited.id || '2dmoba'}-map.json.`);
  };

  const handleTriggerLoad = () => {
    fileInputRef.current?.click();
  };

  const loadImportedCandidateIntoEditor = (candidate: ImportedMapCandidate, fileName: string) => {
    const label =
      candidate.sourceKind === 'save'
        ? `Loaded map "${candidate.mapData.name}" from save "${candidate.sourceLabel}" (${fileName}).`
        : `Loaded map "${candidate.mapData.name}" from ${fileName}.`;
    loadMapIntoEditor(candidate.mapData, label);
  };

  const handleLoadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const extracted = extractMapCandidatesFromJsonText(text);
      if (!extracted.ok || !extracted.candidates) {
        setStatusMessage(extracted.error ?? 'Could not load map from file.');
        return;
      }
      if (extracted.candidates.length === 1) {
        loadImportedCandidateIntoEditor(extracted.candidates[0], file.name);
        return;
      }
      setPendingImportFile({ fileName: file.name, candidates: extracted.candidates });
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? `Could not load map JSON: ${error.message}`
          : 'Could not load map JSON.'
      );
    }
  };

  const handleTest = () => {
    const edited = buildEditedMapData();
    try {
      window.localStorage.setItem(EDITOR_MAP_STORAGE_KEY, JSON.stringify(edited));
    } catch {
      // Ignore storage failures
    }
    onTestMap(edited);
  };

  return {
    buildEditedMapData,
    loadMapIntoEditor,
    handleOpenInGameMapDialog,
    handleLoadInGameMap,
    handleDeleteInGameCustomMap,
    handleOpenSaveMapDialog,
    handleConfirmSaveInGame,
    handleExportMap,
    handleTriggerLoad,
    loadImportedCandidateIntoEditor,
    handleLoadFile,
    handleTest,
  };
}
