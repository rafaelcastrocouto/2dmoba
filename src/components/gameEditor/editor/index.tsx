import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Code2,
  Eraser,
  Film,
  Link2,
  MousePointer2,
  Music,
  Paintbrush,
  PaintBucket,
  Plus,
  X,
} from 'lucide-react';
import SPRITE_COLLECTION from '../../../../games/empty/empty-sprite-collection.json';
import {
  DEFAULT_AUTOTILE_SETS,
  SpriteCollectionManifest,
} from '../../../app/atlas';
import { resolveAutotileSet } from '../../../app/autotile';
import {
  CELL_SIZE,
  decodeCustomLayerTiles,
  DEFAULT_EDITOR_GAME,
  FrameAnimationTrack,
  FrameKeyframe,
  FrameTrackProperty,
  getGamePaths,
  getGameSettings,
  MapAudioSample,
  MapAudioSampleSynthParams,
  MapControlBindings,
  MapCustomUnitDef,
  MapData,
  MapEditorLayerSettings,
  MapFrameAnimation,
  MapFrameAnimationLibrary,
  MapMidiInstrument,
  MapMidiSong,
  MapPath,
  MapPathScatterSettings,
  MapSoundtrack,
  MapTerrainTileLayerSettings,
  MidiQuantizeGrid,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../../../app/constants';
import {
  cloneFrameAnimation,
  cloneFrameAnimationLibrary,
  collectTriggeredAudioEvents,
  createBuiltinIdleAndAttackAnimations,
  createFrameId,
  createStarterFrameAnimationLibrary,
  evaluateTrackValue,
  FRAME_TRACK_PROPERTY_META,
  normalizeFrameTime,
  resolveLoopTime,
  snapFrameTime,
  sortTrackKeyframes,
} from '../../../app/frameAnimations';
import { cloneControlBindings } from '../../../app/keybindings';
import {
  cloneGameActionRules,
  createDefaultGameActionRules,
  MapActionRule,
} from '../../../app/gameActions';
import {
  cloneGameScripts,
  packScriptsZipDataUrl,
  packScriptsZipDataUrlSync,
  resolveGameScripts,
} from '../../../app/gameScriptsZip';
import {
  ensureMapUiScriptEntry,
  MAP_UI_SCRIPT_PATH,
  parseGameUiFlowFromScript,
  serializeGameUiFlowToScript,
} from '../../../app/gameUiScripts';
import {
  getGames,
  ImportedMapCandidate,
  InGameMapEntry,
} from '../../../app/gameStorage';
import { buildNavigationGrid, VectorFlowField } from '../../../app/pathfinding';
import { dataUrlToArrayBuffer, sfx } from '../../../app/sound';
import {
  getGameSpriteManifest,
  getSpriteDataUrl,
  setGameAtlasSheet,
  subscribeSpritesUpdated,
} from '../../../app/sprites';
import {
  autoLayoutUiFlowGraph,
  cloneUiFlowGraph,
  createDefaultUiFlowGraph,
  DEFAULT_UI_FLOW_DATA,
  extractGameUiFlow,
  extractShellUiFlow,
  filterUiFlowGraphForEditor,
  getLiveUiFlowGraph,
  getUiScreenScope,
  isUiBoundaryConnectionLockedFromDelete,
  isUiConnectionDestinationLocked,
  isUiConnectionOriginLocked,
  isValidUiFlowGraph,
  mergeShellAndGameUiFlow,
  saveLiveUiFlowGraph,
  serializeUiFlowToJsonText,
  UI_FLOW_WORLD_H,
  UI_FLOW_WORLD_W,
  UiDomElementDef,
  UiFlowGraph,
  UiScreenCategory,
  UiScreenNodeDef,
  UiScreenScope,
  UiSignalConnection,
  UiSignalEmissionRecord,
  uiSignalBus,
} from '../../../app/uiFlow';
import { GameImportPickerModal } from '../../GameImportPickerModal';
import { EditorPanelModal } from '../actions';
import { normalizeSpriteCollectionManifest } from '../atlas';
import { EditorClipboardData } from '../clipboard';
import { collectObjectsInSelection } from '../object';
import {
  exportSpriteCollectionSheet,
  ImageBox,
  InspectedPixel,
  PAINT_PALETTE_COLORS,
} from '../paint';
import {
  buildFlowFieldArrowPaths,
  findPathLineHit,
  findPathPointHit,
  getProceduralGameObjects,
} from '../path';
import {
  cloneMidiSong,
  cloneSoundtrack,
  createEmptyMidiSong,
  createStarterKondoSong,
  createStarterSoundtrack,
  generateProceduralMidiSong,
  getQuantizeStepSize,
  listMidiInputDevices,
  mergeSnesStarterSamples,
  MidiInputDeviceInfo,
  midiToNoteName,
  parseMidiMessageData,
  ProceduralSongStyle,
  quantizeStep,
  QWERTY_KEY_TO_MIDI,
  requestWebMidiAccess,
} from '../midi';
import {
  applyAudioEditParams,
  AudioInputDeviceOption,
  AudioInputSourceKind,
  blobToWebmDataUrl,
  cloneAudioSamples,
  computeSpectrogramData,
  createDefaultAudioSample,
  createDefaultSynthParams,
  createSampleId,
  decodeAudioDataUrl,
  encodeAudioBufferToWebmDataUrl,
  formatBytesCompact,
  getEditorAudioContext,
  pickPreferredWebmMimeType,
  renderSynthToAudioBuffer,
  SpectrogramData,
} from '../sample';
import { GameSettingsModal } from '../settingsModal';
import {
  CodeMirrorHandle,
  generateStandaloneIndexHtml,
  getDefaultOpenScriptPaths,
  MAP_SCRIPTS_FOLDER_PREFIX,
  normalizeProjectPath,
  ProjectZipStore,
  STARTER_MAP_SCRIPT_TEMPLATE,
} from '../script';
import { TileArea } from '../tiles';
import {
  ActionPickTarget,
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  customUnitDefToPaletteItem,
  DEBRIS_ITEMS,
  DEFAULT_OBJECT_LAYERS_VISIBLE,
  EditorLayerMode,
  EditorMode,
  EditorPanel,
  EditorSnapshot,
  EditorToolId,
  EMPTY_SNAPSHOT,
  getLayerSettings,
  getMirrorAxisLabel,
  hydrateEditorGameData,
  hydrateObjectOverridesFromGame,
  hydratePlacedItemsFromGameData,
  ImageSpriteLayer,
  LayerKey,
  ObjectLayerKey,
  ObjectOverride,
  PaletteItem,
  PROP_ITEMS,
  SelectedMapEntity,
  SelectionDrag,
  serializeEditedGameData,
  TERRAIN_ITEMS,
  TERRAIN_SPRITE_IDS,
  UNIT_ITEMS,
  UnitTab,
  ZOOM_LEVELS,
} from '../types';
import { resolveGameHudContext } from '../ui';
import { EditorHeaderToolbar } from './EditorHeaderToolbar';
import { EditorSidebar } from './EditorSidebar';
import { EditorViewport } from './EditorViewport';
import { findClosedPathHit } from './pathUtils';
import { AtlasUndoEntry, ImageUndoEntry, GameEditorMenuProps, ObjectDragState } from './types';
import { useAtlasEditorActions } from './useAtlasEditorActions';
import { useImageEditorActions } from './useImageEditorActions';
import { useGameCanvasActions } from './useGameCanvasActions';
import { useGamePersistence } from './useGamePersistence';

export type { GameEditorMenuProps } from './types';

const LAST_EDITOR_MODE_KEY = '2dmoba_last_editor_mode_v1';
const VALID_EDITOR_MODES = new Set<EditorMode>([
  'image',
  'atlas',
  'frame',
  'tiles',
  'paths',
  'objects',
  'actions',
  'sample',
  'midi',
  'ui',
  'script',
]);

function loadLastEditorMode(): EditorMode {
  try {
    const raw = window.localStorage.getItem(LAST_EDITOR_MODE_KEY);
    if (raw && VALID_EDITOR_MODES.has(raw as EditorMode)) {
      return raw as EditorMode;
    }
  } catch {
    // Ignore storage errors
  }
  return 'tiles';
}

export const GameEditorMenu: React.FC<GameEditorMenuProps> = ({
  uiTheme,
  onToggleUiTheme,
  onBack,
  onTestMap,
  onSavedMap,
  onMapNameChange,
  initialMap,
}) => {
  const [spriteRevision, setSpriteRevision] = useState(0);
  useEffect(() => subscribeSpritesUpdated(() => setSpriteRevision((r) => r + 1)), []);

  const [baseMap, setBaseMap] = useState<MapData>(() =>
    hydrateEditorGameData(initialMap ?? DEFAULT_EDITOR_GAME)
  );
  const worldCellSize = baseMap.world?.cellSize || CELL_SIZE;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const worldWidth = worldTilesX * worldCellSize;
  const worldHeight = worldTilesY * worldCellSize;
  const mirrorAxis = getGameSettings(baseMap).mirrorAxis;
  const editGame = Boolean(getGameSettings(baseMap).editGame);

  const [activeTool, setActiveTool] = useState<EditorToolId>('brush');
  const [unitTab, setUnitTab] = useState<UnitTab>('buildings');
  const [selectedBrushId, setSelectedBrushId] = useState<string>('grass0');
  const [showGrid, setShowGrid] = useState(true);
  const [mirrorSymmetry, setMirrorSymmetry] = useState(true);
  const [showLanePath, setShowLanePath] = useState(true);
  const [hidePathLines, setHidePathLines] = useState(false);
  const [showPathRegions, setShowPathRegions] = useState(true);
  const [showFlowArrows, setShowFlowArrows] = useState(false);
  const [selectedLayerMode, setSelectedLayerMode] = useState<EditorLayerMode>('tiles');
  const [editorMode, setEditorMode] = useState<EditorMode>(() => loadLastEditorMode());
  useEffect(() => {
    try {
      window.localStorage.setItem(LAST_EDITOR_MODE_KEY, editorMode);
    } catch {
      // Ignore storage errors
    }
  }, [editorMode]);
  const [editorPanel, setEditorPanel] = useState<EditorPanel>(null);
  const [pendingImportFile, setPendingImportFile] = useState<{
    fileName: string;
    candidates: ImportedMapCandidate[];
  } | null>(null);
  const [inGameMaps, setInGameMaps] = useState<InGameMapEntry[]>(() => getGames());
  const [saveMapName, setSaveMapName] = useState('');
  const [saveMapError, setSaveMapError] = useState('');
  const [customUnits, setCustomUnits] = useState<MapCustomUnitDef[]>(
    () => initialMap?.customUnits?.map((unit) => ({ ...unit })) ?? []
  );
  const [removedPaletteUnitIds, setRemovedPaletteUnitIds] = useState<string[]>(() =>
    initialMap?.removedPaletteUnitIds ? [...initialMap.removedPaletteUnitIds] : []
  );
  const [snapObjectsToGrid, setSnapObjectsToGrid] = useState(true);
  const [snapPathsToGrid, setSnapPathsToGrid] = useState(true);
  const [editorClipboard, setEditorClipboard] = useState<EditorClipboardData | null>(null);
  const [objectOverrides, setObjectOverrides] = useState<Record<string, ObjectOverride>>(() =>
    hydrateObjectOverridesFromGame(initialMap ?? DEFAULT_EDITOR_GAME, [
      ...ALL_PALETTE_ITEMS,
      ...(initialMap?.customUnits ?? []).map(customUnitDefToPaletteItem),
    ])
  );
  const [objectEditorItemId, setObjectEditorItemId] = useState('roTree');
  const [activeSpriteCollection, setActiveSpriteCollection] = useState<'map' | 'game'>('map');
  const activeSpriteCollectionRef = useRef<'map' | 'game'>('map');
  activeSpriteCollectionRef.current = activeSpriteCollection;
  const [mapAtlasManifest, setMapAtlasManifest] = useState<SpriteCollectionManifest>(() =>
    normalizeSpriteCollectionManifest(
      (initialMap?.atlasLayout ?? SPRITE_COLLECTION) as Partial<SpriteCollectionManifest>
    )
  );
  const [gameAtlasManifest, setGameAtlasManifest] = useState<SpriteCollectionManifest>(() =>
    normalizeSpriteCollectionManifest(getGameSpriteManifest())
  );
  const atlasManifest =
    activeSpriteCollection === 'game' ? gameAtlasManifest : mapAtlasManifest;
  const setAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>> = (
    updater
  ) => {
    if (activeSpriteCollectionRef.current === 'game') {
      setGameAtlasManifest(updater);
    } else {
      setMapAtlasManifest(updater);
    }
  };
  const [customSprites, setCustomSprites] = useState<Record<string, string>>(() => ({
    ...initialMap?.customSprites,
  }));
  const initialSpriteKey =
    mapAtlasManifest.sprites[0]?.key ?? SPRITE_COLLECTION.sprites[0]?.key ?? 'roTree';
  const [selectedImageSpriteKey, setSelectedImageSpriteKey] = useState(initialSpriteKey);
  const [selectedImageSpriteKeys, setSelectedImageSpriteKeys] = useState<string[]>(() =>
    initialSpriteKey ? [initialSpriteKey] : []
  );
  const [imageWorkspaceKey, setImageWorkspaceKey] = useState(initialSpriteKey);
  const [imageLayerStacks, setImageLayerStacks] = useState<Record<string, ImageSpriteLayer[]>>({});
  const [activeImageLayerIds, setActiveImageLayerIds] = useState<Record<string, string>>({});
  const [imageSpriteSearch, setImageSpriteSearch] = useState('');
  const [imageColor, setImageColor] = useState('#f4d35e');
  const [imageColorInput, setImageColorInput] = useState('#f4d35e');
  const [imagePaletteColors, setImagePaletteColors] = useState<string[]>(() =>
    initialMap?.colorPalette?.length ? [...initialMap.colorPalette] : [...PAINT_PALETTE_COLORS]
  );
  const [imageReady, setImageReady] = useState(false);
  const [imageReloadNonce, setImageReloadNonce] = useState(0);
  const [hoverImagePixel, setHoverImagePixel] = useState<{ x: number; y: number } | null>(null);
  const [inspectedPixel, setInspectedPixel] = useState<InspectedPixel | null>(null);
  const [mapActions, setMapActions] = useState<MapActionRule[]>(() =>
    initialMap?.actions ? cloneGameActionRules(initialMap.actions) : createDefaultGameActionRules()
  );
  const [audioSamples, setAudioSamples] = useState<MapAudioSample[]>(() =>
    initialMap?.audioSamples?.length
      ? cloneAudioSamples(initialMap.audioSamples)
      : mergeSnesStarterSamples([])
  );
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(
    () => initialMap?.audioSamples?.[0]?.id ?? 'snes_pulse_lead'
  );
  const [soundtrack, setSoundtrack] = useState<MapSoundtrack>(() =>
    cloneSoundtrack(initialMap?.soundtrack) ?? createStarterSoundtrack()
  );
  const [midiUndoStack, setMidiUndoStack] = useState<MapSoundtrack[]>([]);
  const [midiRedoStack, setMidiRedoStack] = useState<MapSoundtrack[]>([]);
  const [activeMidiSongId, setActiveMidiSongId] = useState<string>(() => {
    const initial = initialMap?.soundtrack;
    return initial?.activeSongId ?? initial?.songs?.[0]?.id ?? 'song_kingdom_march_85';
  });
  const [activeMidiInstrumentId, setActiveMidiInstrumentId] = useState<string>(() => {
    const initial = initialMap?.soundtrack;
    const firstSong =
      initial?.songs?.find((s) => s.id === initial.activeSongId) ?? initial?.songs?.[0];
    return firstSong?.instruments?.[0]?.id ?? 'inst_lead';
  });
  const [frameAnimations, setFrameAnimations] = useState<MapFrameAnimationLibrary>(
    () =>
      cloneFrameAnimationLibrary(initialMap?.frameAnimations) ??
      createStarterFrameAnimationLibrary()
  );
  const [frameUndoStack, setFrameUndoStack] = useState<MapFrameAnimationLibrary[]>([]);
  const [frameRedoStack, setFrameRedoStack] = useState<MapFrameAnimationLibrary[]>([]);
  const [selectedFrameAnimationId, setSelectedFrameAnimationId] = useState<string>(() => {
    const lib = initialMap?.frameAnimations;
    return lib?.activeAnimationId ?? lib?.animations?.[0]?.id ?? 'anim_heracles_idle';
  });
  const [selectedFrameTrackId, setSelectedFrameTrackId] = useState<string | null>(() => {
    const lib = initialMap?.frameAnimations ?? createStarterFrameAnimationLibrary();
    const anim =
      lib.animations.find((a) => a.id === lib.activeAnimationId) ?? lib.animations[0];
    return anim?.tracks[0]?.id ?? null;
  });
  const [selectedFrameKeyframeId, setSelectedFrameKeyframeId] = useState<string | null>(() => {
    const lib = initialMap?.frameAnimations ?? createStarterFrameAnimationLibrary();
    const anim =
      lib.animations.find((a) => a.id === lib.activeAnimationId) ?? lib.animations[0];
    return anim?.tracks[0]?.keyframes[0]?.id ?? null;
  });
  const [isFramePlaying, setIsFramePlaying] = useState(false);
  const [framePlayDirection, setFramePlayDirection] = useState<1 | -1>(1);
  const [framePlayheadSec, setFramePlayheadSec] = useState(0);
  const [framePlaybackSpeed, setFramePlaybackSpeed] = useState(1);
  const [frameShowGrid, setFrameShowGrid] = useState(true);
  const [frameSnapEnabled, setFrameSnapEnabled] = useState(true);
  const [frameOnionSkinEnabled, setFrameOnionSkinEnabled] = useState(false);
  const [mapScripts, setMapScripts] = useState<Record<string, string>>(() => {
    const raw = resolveGameScripts(initialMap ?? DEFAULT_EDITOR_GAME) ?? {};
    const scriptUi = raw['ui_screens.js'] ? parseGameUiFlowFromScript(raw['ui_screens.js']) : null;
    const mergedUi = mergeShellAndGameUiFlow(getLiveUiFlowGraph(), initialMap?.uiFlow ?? scriptUi);
    return ensureMapUiScriptEntry(raw, mergedUi);
  });
  const packedScriptsZipRef = useRef<{ signature: string; zipDataUrl: string | undefined }>({
    signature: '',
    zipDataUrl: (initialMap ?? DEFAULT_EDITOR_GAME).scriptsZip,
  });

  const getMapScriptsSignature = (scripts: Record<string, string>): string => {
    const normalized = cloneGameScripts(scripts);
    if (!normalized) return '';
    return JSON.stringify(Object.entries(normalized).sort(([a], [b]) => a.localeCompare(b)));
  };

  useEffect(() => {
    const signature = getMapScriptsSignature(mapScripts);
    if (!signature) {
      packedScriptsZipRef.current = { signature: '', zipDataUrl: undefined };
      return;
    }
    if (packedScriptsZipRef.current.signature === signature && packedScriptsZipRef.current.zipDataUrl) {
      return;
    }
    let cancelled = false;
    void packScriptsZipDataUrl(mapScripts).then((zipDataUrl) => {
      if (!cancelled) {
        packedScriptsZipRef.current = { signature, zipDataUrl };
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mapScripts]);

  const getPackedScriptsZip = (scripts: Record<string, string>): string | undefined => {
    const signature = getMapScriptsSignature(scripts);
    if (!signature) return undefined;
    if (packedScriptsZipRef.current.signature === signature && packedScriptsZipRef.current.zipDataUrl) {
      return packedScriptsZipRef.current.zipDataUrl;
    }
    const packed = packScriptsZipDataUrlSync(scripts);
    packedScriptsZipRef.current = { signature, zipDataUrl: packed };
    return packed;
  };
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(() => {
    const initialRules = initialMap?.actions ?? createDefaultGameActionRules();
    return initialRules[0]?.id ?? null;
  });
  const [pickTarget, setPickTarget] = useState<ActionPickTarget>(null);
  const [uiFlow, setUiFlow] = useState<UiFlowGraph>(() => {
    const raw = resolveGameScripts(initialMap ?? DEFAULT_EDITOR_GAME) ?? {};
    const scriptUi = raw['ui_screens.js'] ? parseGameUiFlowFromScript(raw['ui_screens.js']) : null;
    return mergeShellAndGameUiFlow(getLiveUiFlowGraph(), initialMap?.uiFlow ?? scriptUi);
  });
  const [controlBindings, setControlBindings] = useState<MapControlBindings>(() =>
    cloneControlBindings(initialMap?.controlBindings)
  );
  const displayUiFlow = useMemo(
    () => filterUiFlowGraphForEditor(uiFlow, editGame),
    [uiFlow, editGame]
  );
  const activeMapHudContext = useMemo(
    () =>
      resolveGameHudContext(
        baseMap,
        uiFlow.screens.find((s) => s.id === 'in_game')
      ),
    [baseMap, uiFlow.screens]
  );
  const uiFlowRef = useRef<UiFlowGraph>(uiFlow);
  uiFlowRef.current = uiFlow;
  const [uiUndoStack, setUiUndoStack] = useState<UiFlowGraph[]>([]);
  const [uiRedoStack, setUiRedoStack] = useState<UiFlowGraph[]>([]);
  const uiDragUndoRef = useRef<UiFlowGraph | null>(null);
  const [selectedUiScreenId, setSelectedUiScreenId] = useState<string | null>(() => {
    const initialVisible = filterUiFlowGraphForEditor(uiFlow, editGame);
    return initialVisible.screens[0]?.id ?? null;
  });
  const [editingUiScreenId, setEditingUiScreenId] = useState<string | null>(null);
  const [selectedUiDomElementId, setSelectedUiDomElementId] = useState<string | null>(null);
  const [selectedUiConnectionId, setSelectedUiConnectionId] = useState<string | null>(null);
  const [pendingConnectSourceId, setPendingConnectSourceId] = useState<string | null>(null);
  const [snapUiToGrid, setSnapUiToGrid] = useState(true);
  const [showUiArrowLabels, setShowUiArrowLabels] = useState(true);
  const [uiSignalLog, setUiSignalLog] = useState<UiSignalEmissionRecord[]>(() =>
    uiSignalBus.getLog()
  );
  useEffect(() => uiSignalBus.subscribeLog(setUiSignalLog), []);

  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [selectedLayerKey, setSelectedLayerKey] = useState<LayerKey>('terrain');
  const [selectedTileLayerId, setSelectedTileLayerId] = useState<string>('grass');
  const [layerSettings, setLayerSettings] = useState<MapEditorLayerSettings>(() =>
    getLayerSettings(initialMap ?? DEFAULT_EDITOR_GAME)
  );
  const [zoomIndexByMode, setZoomIndexByMode] = useState<Record<EditorMode, number>>({
    image: 2,
    atlas: 2,
    frame: 2,
    tiles: 2,
    paths: 2,
    objects: 2,
    actions: 2,
    sample: 2,
    midi: 2,
    ui: 2,
    script: 2,
  });
  const [uiDomZoomIndexByScreenId, setUiDomZoomIndexByScreenId] = useState<Record<string, number>>(
    {}
  );
  const editingUiScreenIdRef = useRef<string | null>(editingUiScreenId);
  editingUiScreenIdRef.current = editingUiScreenId;
  const isEditingUiDom = editorMode === 'ui' && Boolean(editingUiScreenId);
  const zoomIndex = isEditingUiDom
    ? (uiDomZoomIndexByScreenId[editingUiScreenId!] ?? 2)
    : zoomIndexByMode[editorMode];
  const editorModeRef = useRef<EditorMode>(editorMode);
  editorModeRef.current = editorMode;
  const [statusMessage, setStatusMessage] = useState<string>(
    'Paint Terrain tiles, place Props or Units, or Save / Load / Test your map.'
  );
  const setZoomIndexForCurrentMode = (updater: number | ((current: number) => number)) => {
    const mode = editorModeRef.current;
    const screenId = editingUiScreenIdRef.current;
    if (mode === 'ui' && screenId) {
      setUiDomZoomIndexByScreenId((prev) => {
        const current = prev[screenId] ?? 2;
        const rawNext = typeof updater === 'function' ? updater(current) : updater;
        const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, rawNext));
        if (next !== current) {
          setStatusMessage(`UI Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
        }
        return next === current ? prev : { ...prev, [screenId]: next };
      });
      return;
    }
    setZoomIndexByMode((prev) => {
      const current = prev[mode];
      const rawNext = typeof updater === 'function' ? updater(current) : updater;
      const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, rawNext));
      if (next !== current) {
        setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
      }
      return next === current ? prev : { ...prev, [mode]: next };
    });
  };
  const [layersVisible, setLayersVisible] = useState<Record<LayerKey, boolean>>({
    terrain: true,
    terrainLane: !(initialMap ?? DEFAULT_EDITOR_GAME)?.editorLayers?.tiles?.laneDeleted,
    lane: true,
    obstacles: true,
    buildings: true,
    camps: true,
  });
  const [objectLayersVisible, setObjectLayersVisible] = useState<Record<ObjectLayerKey, boolean>>(
    () => ({ ...DEFAULT_OBJECT_LAYERS_VISIBLE })
  );
  const [hoverCoords, setHoverCoords] = useState<{
    x: number;
    y: number;
    col: number;
    row: number;
  } | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<SelectedMapEntity>(() => ({
    source: 'none',
    title: initialMap?.name ?? DEFAULT_EDITOR_GAME.name,
    kind: initialMap ? 'Loaded Map' : 'Arena Overview',
    behavior: initialMap ? 'Returned from map test' : 'Select an object or paint terrain',
    x: Math.round(
      ((initialMap?.world?.tilesX ?? WORLD_TILES_X) *
        (initialMap?.world?.cellSize ?? CELL_SIZE)) /
        2
    ),
    y: Math.round(
      ((initialMap?.world?.tilesY ?? WORLD_TILES_Y) *
        (initialMap?.world?.cellSize ?? CELL_SIZE)) /
        2
    ),
    radius: 0,
    spriteKey: 'ui_icon_map',
  }));
  const [boxSelectedEntities, setBoxSelectedEntities] = useState<SelectedMapEntity[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [selectedTileArea, setSelectedTileArea] = useState<TileArea | null>(null);
  const [imageSelectionBox, setImageSelectionBox] = useState<ImageBox | null>(null);
  const [selectedPixelArea, setSelectedPixelArea] = useState<ImageBox | null>(null);

  const [snapshot, setSnapshot] = useState<EditorSnapshot>(() => {
    const base = cloneSnapshot(EMPTY_SNAPSHOT);
    for (const layer of initialMap?.editorLayers?.tiles?.customLayers ?? []) {
      base.customLayerTiles[layer.id] = decodeCustomLayerTiles(layer.tiles);
    }
    if (initialMap) {
      base.placedItems = hydratePlacedItemsFromGameData(initialMap, initialMap.customUnits);
    }
    return base;
  });
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const [imageUndoStack, setImageUndoStack] = useState<ImageUndoEntry[]>([]);
  const [imageRedoStack, setImageRedoStack] = useState<ImageUndoEntry[]>([]);
  const [atlasUndoStack, setAtlasUndoStack] = useState<AtlasUndoEntry[]>([]);
  const [atlasRedoStack, setAtlasRedoStack] = useState<AtlasUndoEntry[]>([]);

  const latestAtlasManifestRef = useRef(atlasManifest);
  latestAtlasManifestRef.current = atlasManifest;
  const latestAtlasImageDataUrlRef = useRef<string | undefined>(initialMap?.atlasImageDataUrl);
  const latestSelectedSpriteKeyRef = useRef(selectedImageSpriteKey);
  latestSelectedSpriteKeyRef.current = selectedImageSpriteKey;
  const latestSelectedSpriteKeysRef = useRef(selectedImageSpriteKeys);
  latestSelectedSpriteKeysRef.current = selectedImageSpriteKeys;
  const middlePanRef = useRef<{
    target: HTMLElement | null;
    isMainViewport: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const touchPanRef = useRef<{
    pointerId: number;
    target: HTMLElement;
    isMainViewport: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    moved: boolean;
    onTapWithoutPan?: () => void;
  } | null>(null);
  const isPaintingRef = useRef(false);
  const strokePaintedKeysRef = useRef<Set<string>>(new Set());
  const selectionDragRef = useRef<SelectionDrag | null>(null);
  const objectDragRef = useRef<ObjectDragState | null>(null);
  const imageSelectionDragRef = useRef<{ x: number; y: number } | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const codeMirrorRef = useRef<CodeMirrorHandle | null>(null);
  const scriptStoreRef = useRef<ProjectZipStore | null>(null);
  if (!scriptStoreRef.current) {
    const store = new ProjectZipStore();
    store.syncMapScripts(mapScripts);
    if (JSON.stringify(uiFlow) !== JSON.stringify(DEFAULT_UI_FLOW_DATA)) {
      store.writeFile('src/ui.json', serializeUiFlowToJsonText(uiFlow));
    }
    scriptStoreRef.current = store;
  }
  const scriptStore = scriptStoreRef.current;
  const [scriptRevision, setScriptRevision] = useState(0);
  const [scriptCacheResetNonce, setScriptCacheResetNonce] = useState(0);
  const [openScriptTabs, setOpenScriptTabs] = useState<string[]>(() =>
    getDefaultOpenScriptPaths(scriptStore)
  );
  const [activeScriptPath, setActiveScriptPath] = useState<string>(
    () => getDefaultOpenScriptPaths(scriptStore)[0] ?? ''
  );
  const [scriptWordWrap, setScriptWordWrap] = useState(false);
  const [scriptCursor, setScriptCursor] = useState({ line: 1, col: 1 });
  const [scriptHistoryStatus, setScriptHistoryStatus] = useState({
    canUndo: false,
    canRedo: false,
  });
  const [scriptBusyLabel, setScriptBusyLabel] = useState<string | null>(null);
  const [creatingNewScriptFile, setCreatingNewScriptFile] = useState(false);

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageStrokeDirtyRef = useRef(false);
  const latestCustomSpritesRef = useRef(customSprites);
  latestCustomSpritesRef.current = customSprites;
  const viewportMainRef = useRef<HTMLElement | null>(null);
  const viewportBoundsRef = useRef<HTMLDivElement | null>(null);
  const viewportScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollByModeRef = useRef<Record<EditorMode, { left: number; top: number }>>({
    image: { left: 0, top: 0 },
    atlas: { left: 0, top: 0 },
    frame: { left: 0, top: 0 },
    tiles: { left: 0, top: 0 },
    paths: { left: 0, top: 0 },
    objects: { left: 0, top: 0 },
    actions: { left: 0, top: 0 },
    sample: { left: 0, top: 0 },
    midi: { left: 0, top: 0 },
    ui: { left: 0, top: 0 },
    script: { left: 0, top: 0 },
  });
  const isRestoringScrollRef = useRef(false);
  const saveCurrentModeScroll = () => {
    const el = viewportScrollRef.current;
    if (!el || isRestoringScrollRef.current) return;
    scrollByModeRef.current[editorModeRef.current] = {
      left: el.scrollLeft,
      top: el.scrollTop,
    };
  };
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 720, h: 520 });

  useEffect(() => {
    onMapNameChange?.(baseMap.name);
  }, [baseMap.name, onMapNameChange]);

  useEffect(() => {
    if (initialMap?.atlasImageDataUrl) {
      setGameAtlasSheet(initialMap.atlasImageDataUrl, mapAtlasManifest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void exportSpriteCollectionSheet({
        manifest: mapAtlasManifest,
        overrides: customSprites,
        drawGuides: false,
      }).then((res) => {
        if (!cancelled && res.ok) {
          latestAtlasImageDataUrlRef.current = res.dataUrl;
        }
      });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mapAtlasManifest, customSprites, spriteRevision]);

  const selectedImageSprite =
    atlasManifest.sprites.find((sprite) => sprite.key === selectedImageSpriteKey) ??
    atlasManifest.sprites[0];
  const selectedImageSprites = useMemo(() => {
    const selectedSet = new Set(selectedImageSpriteKeys);
    const matched = atlasManifest.sprites.filter((sprite) => selectedSet.has(sprite.key));
    if (matched.length > 0) return matched;
    return selectedImageSprite ? [selectedImageSprite] : [];
  }, [atlasManifest.sprites, selectedImageSpriteKeys, selectedImageSprite]);
  const canRevertSelectedSprites = useMemo(
    () =>
      Boolean(
        imageReady && selectedImageSprites.some((sprite) => Boolean(customSprites[sprite.key]))
      ),
    [imageReady, selectedImageSprites, customSprites]
  );
  const combinedAtlasSprites = useMemo(
    () => [
      ...mapAtlasManifest.sprites,
      ...gameAtlasManifest.sprites.filter(
        (gs) => !mapAtlasManifest.sprites.some((ms) => ms.key === gs.key)
      ),
    ],
    [mapAtlasManifest.sprites, gameAtlasManifest.sprites]
  );
  const currentImageLayers = useMemo<ImageSpriteLayer[]>(() => {
    const existing = imageLayerStacks[imageWorkspaceKey];
    if (existing && existing.length > 0) {
      const valid = existing.filter((layer) =>
        atlasManifest.sprites.some((s) => s.key === layer.spriteKey)
      );
      if (valid.length > 0) return valid;
    }
    return imageWorkspaceKey
      ? [
          {
            id: `layer-base-${imageWorkspaceKey}`,
            spriteKey: imageWorkspaceKey,
            visible: true,
            opacity: 1,
          },
        ]
      : [];
  }, [imageLayerStacks, imageWorkspaceKey, atlasManifest.sprites]);
  const activeImageLayerId = useMemo(() => {
    const wanted = activeImageLayerIds[imageWorkspaceKey];
    if (wanted && currentImageLayers.some((l) => l.id === wanted)) return wanted;
    return currentImageLayers[currentImageLayers.length - 1]?.id ?? '';
  }, [activeImageLayerIds, imageWorkspaceKey, currentImageLayers]);
  const autotileSets = useMemo(
    () => atlasManifest.autotileSets ?? DEFAULT_AUTOTILE_SETS,
    [atlasManifest.autotileSets]
  );

  useEffect(() => {
    const el = viewportBoundsRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      setViewportSize({
        w: Math.max(200, el.clientWidth),
        h: Math.max(160, el.clientHeight),
      });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = viewportScrollRef.current;
    if (!el) return;
    const saved = scrollByModeRef.current[editorMode] ?? { left: 0, top: 0 };
    isRestoringScrollRef.current = true;
    el.scrollLeft = saved.left;
    el.scrollTop = saved.top;
    const rafId = window.requestAnimationFrame(() => {
      const currentEl = viewportScrollRef.current;
      if (currentEl) {
        currentEl.scrollLeft = saved.left;
        currentEl.scrollTop = saved.top;
      }
      isRestoringScrollRef.current = false;
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      isRestoringScrollRef.current = false;
    };
  }, [editorMode]);

  useEffect(() => {
    const el = viewportMainRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (editorModeRef.current === 'script') return;
      if (
        editorModeRef.current === 'ui' &&
        editingUiScreenIdRef.current &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        return;
      }
      if (event.deltaY === 0) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1 : -1;
      setZoomIndexForCurrentMode((current) => current + delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const startMiddlePan = (
    clientX: number,
    clientY: number,
    targetEl?: HTMLElement | null
  ) => {
    const el = targetEl ?? viewportScrollRef.current;
    if (!el) return;
    middlePanRef.current = {
      target: el,
      isMainViewport: el === viewportScrollRef.current,
      startX: clientX,
      startY: clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
  };

  const startTouchPan = (
    clientX: number,
    clientY: number,
    pointerId: number,
    targetEl?: HTMLElement | null,
    onTapWithoutPan?: () => void
  ) => {
    const el = targetEl ?? viewportScrollRef.current;
    if (!el) return;
    touchPanRef.current = {
      pointerId,
      target: el,
      isMainViewport: el === viewportScrollRef.current,
      startX: clientX,
      startY: clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      moved: false,
      onTapWithoutPan,
    };
  };

  useEffect(() => {
    const onWindowMouseMove = (event: MouseEvent) => {
      const pan = middlePanRef.current;
      if (!pan) return;
      const el = pan.target ?? viewportScrollRef.current;
      if (!el) return;
      el.scrollLeft = pan.scrollLeft - (event.clientX - pan.startX);
      el.scrollTop = pan.scrollTop - (event.clientY - pan.startY);
      if (pan.isMainViewport) {
        scrollByModeRef.current[editorModeRef.current] = {
          left: el.scrollLeft,
          top: el.scrollTop,
        };
      }
    };
    const onWindowMouseUp = (event: MouseEvent) => {
      if (event.button === 1 || middlePanRef.current) {
        middlePanRef.current = null;
      }
    };
    const onWindowPointerMove = (event: PointerEvent) => {
      const pan = touchPanRef.current;
      if (!pan || event.pointerId !== pan.pointerId) return;
      const dx = event.clientX - pan.startX;
      const dy = event.clientY - pan.startY;
      if (!pan.moved && Math.hypot(dx, dy) >= 5) {
        pan.moved = true;
      }
      if (!pan.moved) return;
      pan.target.scrollLeft = pan.scrollLeft - dx;
      pan.target.scrollTop = pan.scrollTop - dy;
      if (pan.isMainViewport) {
        scrollByModeRef.current[editorModeRef.current] = {
          left: pan.target.scrollLeft,
          top: pan.target.scrollTop,
        };
      }
    };
    const finishTouchPan = (event: PointerEvent, cancelled: boolean) => {
      const pan = touchPanRef.current;
      if (!pan || event.pointerId !== pan.pointerId) return;
      touchPanRef.current = null;
      if (!cancelled && !pan.moved) {
        pan.onTapWithoutPan?.();
      }
    };
    const onWindowPointerUp = (event: PointerEvent) => finishTouchPan(event, false);
    const onWindowPointerCancel = (event: PointerEvent) => finishTouchPan(event, true);
    const onWindowBlur = () => {
      middlePanRef.current = null;
      touchPanRef.current = null;
    };
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, []);

  useEffect(() => {
    if (editorMode !== 'image' || !selectedImageSprite) return;
    const canvas = imageCanvasRef.current;
    if (!canvas) return;
    setImageReady(false);
    imageStrokeDirtyRef.current = false;
    imageSelectionDragRef.current = null;
    setImageSelectionBox(null);
    setSelectedPixelArea(null);
    setHoverImagePixel(null);
    setInspectedPixel(null);
    canvas.width = selectedImageSprite.w;
    canvas.height = selectedImageSprite.h;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not open sprite: canvas rendering is unavailable.');
      return;
    }

    const src =
      latestCustomSpritesRef.current[selectedImageSprite.key] ??
      getSpriteDataUrl(selectedImageSprite.key);
    if (!src) return;

    const image = new Image();
    image.onload = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setImageReady(true);
    };
    image.onerror = () => {
      setImageReady(false);
      setStatusMessage(`Could not load sprite "${selectedImageSprite.key}".`);
    };
    image.src = src;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [editorMode, selectedImageSprite, imageReloadNonce, spriteRevision]);

  const zoom = ZOOM_LEVELS[zoomIndex];

  const { imageDisplayW, imageDisplayH } = useMemo(() => {
    if (!selectedImageSprite) return { imageDisplayW: 256, imageDisplayH: 256 };
    const pad = 40;
    const availW = Math.max(160, viewportSize.w - pad);
    const availH = Math.max(140, viewportSize.h - pad);
    const baseFit = Math.min(availW / selectedImageSprite.w, availH / selectedImageSprite.h);
    const baseScale = Math.max(1, Math.min(12, baseFit * 0.75));
    return {
      imageDisplayW: Math.max(32, Math.round(selectedImageSprite.w * baseScale * zoom)),
      imageDisplayH: Math.max(32, Math.round(selectedImageSprite.h * baseScale * zoom)),
    };
  }, [selectedImageSprite, viewportSize, zoom]);

  const { displayW, displayH } = useMemo(() => {
    const pad = 20;
    const availW = Math.max(200, viewportSize.w - pad);
    const availH = Math.max(160, viewportSize.h - pad);
    const fitScale = Math.min(availW / worldWidth, availH / worldHeight);
    return {
      displayW: Math.max(160, Math.round(worldWidth * fitScale * zoom)),
      displayH: Math.max(120, Math.round(worldHeight * fitScale * zoom)),
    };
  }, [viewportSize, worldWidth, worldHeight, zoom]);

  const { uiDisplayW, uiDisplayH } = useMemo(() => {
    const pad = 20;
    const availW = Math.max(200, viewportSize.w - pad);
    const availH = Math.max(160, viewportSize.h - pad);
    const fitScale = Math.min(availW / UI_FLOW_WORLD_W, availH / UI_FLOW_WORLD_H);
    return {
      uiDisplayW: Math.max(320, Math.round(UI_FLOW_WORLD_W * fitScale * zoom)),
      uiDisplayH: Math.max(220, Math.round(UI_FLOW_WORLD_H * fitScale * zoom)),
    };
  }, [viewportSize, zoom]);

  const activeUnitItems = useMemo<PaletteItem[]>(() => {
    const removedSet = new Set(removedPaletteUnitIds);
    const baseUnits = UNIT_ITEMS.filter((item) => !removedSet.has(item.id));
    const customPaletteUnits = customUnits.map(customUnitDefToPaletteItem);
    return [...baseUnits, ...customPaletteUnits].map((item) => {
      const override = objectOverrides[item.id];
      if (!override) return item;
      return {
        ...item,
        label: override.label || item.label,
        spriteKey: override.spriteKey || item.spriteKey,
        drawSize: override.drawSize || item.drawSize,
      };
    });
  }, [customUnits, removedPaletteUnitIds, objectOverrides]);

  const allEditorPaletteItems = useMemo<PaletteItem[]>(
    () => [...TERRAIN_ITEMS, ...PROP_ITEMS, ...DEBRIS_ITEMS, ...activeUnitItems],
    [activeUnitItems]
  );

  const activeBrush = useMemo(() => {
    const item =
      allEditorPaletteItems.find((candidate) => candidate.id === selectedBrushId) ??
      ALL_PALETTE_ITEMS.find((candidate) => candidate.id === selectedBrushId) ??
      TERRAIN_ITEMS[0];
    return editorMode === 'tiles' && item.paletteKind === 'terrain'
      ? { ...item, label: item.id.startsWith('stone') ? 'Lane' : 'Grass' }
      : item;
  }, [allEditorPaletteItems, editorMode, selectedBrushId]);

  const grassTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'grass'), []);
  const stoneTerrainItems = useMemo(() => TERRAIN_ITEMS.filter((i) => i.group === 'stone'), []);
  const extraTerrainItems = useMemo<PaletteItem[]>(() => {
    return mapAtlasManifest.sprites
      .filter((s) => s.category === 'tiles' && !TERRAIN_SPRITE_IDS.has(s.key) && !s.autotileSlot)
      .map((s) => ({
        id: s.key,
        label: s.key,
        spriteKey: s.key,
        group: 'grass',
        paletteKind: 'terrain',
        kindHint: 'Custom Tile Sprite',
        defaultRadius: 24,
        drawSize: worldCellSize,
        previewColor: '#618b33',
      }));
  }, [mapAtlasManifest.sprites, worldCellSize]);
  const allTileItems = useMemo<PaletteItem[]>(
    () => [...grassTerrainItems, ...stoneTerrainItems, ...extraTerrainItems],
    [grassTerrainItems, stoneTerrainItems, extraTerrainItems]
  );
  const autotileSpriteKeys = useMemo(
    () =>
      mapAtlasManifest.sprites
        .filter((s) => s.category === 'auto-tiles')
        .map((s) => ({ key: s.key, label: s.key })),
    [mapAtlasManifest.sprites]
  );
  const availableTileIds = useMemo(() => allTileItems.map((item) => item.id), [allTileItems]);
  const selectedRule = useMemo(
    () => mapActions.find((rule) => rule.id === selectedRuleId) ?? null,
    [mapActions, selectedRuleId]
  );
  const visibleUnitItems = useMemo(() => {
    if (editorMode === 'objects' || editorMode === 'paths') {
      if (unitTab === 'props') return PROP_ITEMS;
      if (unitTab === 'debris') return DEBRIS_ITEMS;
      return activeUnitItems.filter((item) => item.unitTab === unitTab);
    }
    if (selectedLayerKey === 'obstacles') return PROP_ITEMS;
    if (selectedLayerKey === 'buildings') {
      return activeUnitItems.filter((item) => item.paletteKind === 'building');
    }
    if (selectedLayerKey === 'camps') {
      return activeUnitItems.filter((item) => item.paletteKind === 'neutral');
    }
    return activeUnitItems.filter(
      (item) => item.unitTab === unitTab && item.paletteKind !== 'building'
    );
  }, [activeUnitItems, editorMode, selectedLayerKey, unitTab]);
  const proceduralObjects = useMemo(
    () => getProceduralGameObjects(baseMap, layerSettings, mirrorSymmetry, mirrorAxis),
    [baseMap, layerSettings, mirrorSymmetry, mirrorAxis]
  );

  const baseStoneCells = useMemo(() => {
    if (layerSettings.tiles.laneDeleted) return [];
    const cells: Array<{ col: number; row: number }> = [];
    for (let r = 0; r < baseMap.terrain.length; r++) {
      const rowStr = baseMap.terrain[r];
      for (let c = 0; c < rowStr.length; c++) {
        if (rowStr[c] === 'l') cells.push({ col: c, row: r });
      }
    }
    return cells;
  }, [baseMap, layerSettings.tiles.laneDeleted]);

  const mapPaths = useMemo(() => getGamePaths(baseMap), [baseMap]);
  const visibleMapPaths = useMemo(
    () => mapPaths.filter((path) => path.visible !== false),
    [mapPaths]
  );
  const selectedPathObj = useMemo(
    () => (selectedPathId ? mapPaths.find((p) => p.id === selectedPathId) ?? null : null),
    [mapPaths, selectedPathId]
  );
  const activePathScatter = useMemo<MapPathScatterSettings>(() => {
    if (!selectedPathObj) return layerSettings.objects;
    if (selectedPathObj.scatter) return selectedPathObj.scatter;
    const hasPerPathScatter = mapPaths.some((p) => p.scatter !== undefined);
    if (
      !hasPerPathScatter &&
      mapPaths[0]?.id === selectedPathObj.id &&
      layerSettings.objects.procedural
    ) {
      return layerSettings.objects;
    }
    return {
      procedural: false,
      spreadCount: layerSettings.objects.spreadCount,
      unitTypes: [...layerSettings.objects.unitTypes],
      pattern: layerSettings.objects.pattern,
    };
  }, [selectedPathObj, mapPaths, layerSettings.objects]);

  const selectedPathScatteredObjects = useMemo(() => {
    if (!selectedPathObj) return [];
    const prefix = `procedural-${selectedPathObj.id}-`;
    return proceduralObjects.filter((obj) => obj.id.startsWith(prefix));
  }, [proceduralObjects, selectedPathObj]);

  const icons = useMemo(
    () => ({
      undo: getSpriteDataUrl('ui_icon_undo'),
      redo: getSpriteDataUrl('ui_icon_redo'),
      grid: getSpriteDataUrl('ui_icon_grid'),
      mirror: getSpriteDataUrl('ui_icon_mirror'),
      path: getSpriteDataUrl('ui_icon_path'),
      zoomIn: getSpriteDataUrl('ui_icon_zoom_in'),
      zoomOut: getSpriteDataUrl('ui_icon_zoom_out'),
      trash: getSpriteDataUrl('ui_icon_trash'),
      load: getSpriteDataUrl('ui_icon_load'),
      save: getSpriteDataUrl('ui_icon_save'),
      play: getSpriteDataUrl('ui_icon_play'),
      layers: getSpriteDataUrl('ui_icon_layers'),
      eye: getSpriteDataUrl('ui_icon_eye'),
      settings: getSpriteDataUrl('ui_icon_settings'),
      flag: getSpriteDataUrl('ui_icon_flag'),
    }),
    [spriteRevision]
  );

  const tileSpriteUrls = useMemo(() => {
    const urls: Record<string, string> = {};
    for (const sprite of combinedAtlasSprites) {
      urls[sprite.key] = customSprites[sprite.key] ?? getSpriteDataUrl(sprite.key);
    }
    for (const item of [...ALL_PALETTE_ITEMS, ...activeUnitItems]) {
      const resolvedKey = objectOverrides[item.id]?.spriteKey ?? item.spriteKey;
      const dataUrl = customSprites[resolvedKey] ?? getSpriteDataUrl(resolvedKey);
      urls[item.id] = dataUrl;
      if (!urls[resolvedKey]) urls[resolvedKey] = dataUrl;
    }
    Object.assign(urls, customSprites);
    return urls;
  }, [combinedAtlasSprites, activeUnitItems, customSprites, objectOverrides, spriteRevision]);

  const customTileLayers = useMemo(
    () => layerSettings.tiles.customLayers ?? [],
    [layerSettings.tiles.customLayers]
  );
  const activeCustomTileLayer = customTileLayers.find((l) => l.id === selectedTileLayerId);
  const activeTileLayerSettings: MapTerrainTileLayerSettings = activeCustomTileLayer
    ? {
        procedural: activeCustomTileLayer.procedural,
        sprites: activeCustomTileLayer.sprites,
        pattern: activeCustomTileLayer.pattern,
        autotileSetId: activeCustomTileLayer.autotileSetId,
        blocksPathfinding: Boolean(activeCustomTileLayer.blocksPathfinding),
      }
    : selectedTileLayerId === 'lane'
      ? layerSettings.tiles.lane
      : layerSettings.tiles.grass;
  const activeTileLayerName = activeCustomTileLayer
    ? activeCustomTileLayer.name
    : selectedTileLayerId === 'lane'
      ? layerSettings.tiles.lane.label ?? 'Lane'
      : layerSettings.tiles.grass.label ?? 'Grass';

  const baseDebrisByTile = useMemo(() => {
    const map = new Map<string, string>();
    for (const fd of baseMap.floorDebris ?? []) {
      const c = Math.max(0, Math.min(worldTilesX - 1, Math.floor(fd.x / worldCellSize)));
      const r = Math.max(0, Math.min(worldTilesY - 1, Math.floor(fd.y / worldCellSize)));
      map.set(`${c},${r}`, fd.kind);
    }
    return map;
  }, [baseMap.floorDebris, worldTilesX, worldTilesY, worldCellSize]);

  const effectiveDebrisByTile = useMemo(() => {
    const map = new Map(baseDebrisByTile);
    for (const [key, value] of Object.entries(snapshot.paintedDebris)) {
      if (!value) map.delete(key);
      else map.set(key, value);
    }
    return map;
  }, [baseDebrisByTile, snapshot.paintedDebris]);

  const flowFieldPreview = useMemo(() => {
    if (!showFlowArrows) return null;
    let targetPt: { x: number; y: number } | null = null;
    if (selectedEntity.source === 'pathPoint' && selectedEntity.id) {
      const sep = selectedEntity.id.lastIndexOf(':');
      if (sep !== -1) {
        const pathId = selectedEntity.id.slice(0, sep);
        const ptIndex = Number(selectedEntity.id.slice(sep + 1));
        const pathObj = mapPaths.find((p) => p.id === pathId);
        if (pathObj && Number.isInteger(ptIndex) && pathObj.points[ptIndex]) {
          targetPt = pathObj.points[ptIndex];
        }
      }
    }
    if (!targetPt && selectedPathId) {
      const pathObj = mapPaths.find((p) => p.id === selectedPathId);
      if (pathObj && pathObj.points.length > 0) {
        targetPt = pathObj.points[pathObj.points.length - 1];
      }
    }
    if (!targetPt) {
      const openPath = mapPaths.find((p) => !p.closed && p.points.length > 0) ?? mapPaths[0];
      targetPt =
        openPath && openPath.points.length > 0
          ? openPath.points[openPath.points.length - 1]
          : baseMap.lane.end;
    }

    const editedMap = serializeEditedGameData({
      baseMap,
      customSprites,
      atlasManifest: mapAtlasManifest,
      layerSettings,
      objectOverrides,
      customUnits,
      removedPaletteUnitIds,
      actions: mapActions,
      uiFlow,
      controlBindings,
      colorPalette: imagePaletteColors,
      snapshot,
      getProceduralObjects: (m, s) => getProceduralGameObjects(m, s, mirrorSymmetry, mirrorAxis),
    });
    const { jps } = buildNavigationGrid(editedMap);
    const field = new VectorFlowField(jps, targetPt.x, targetPt.y);
    return buildFlowFieldArrowPaths(field, jps);
  }, [
    showFlowArrows,
    baseMap,
    customSprites,
    mapAtlasManifest,
    layerSettings,
    objectOverrides,
    customUnits,
    removedPaletteUnitIds,
    mapActions,
    uiFlow,
    imagePaletteColors,
    mirrorSymmetry,
    mirrorAxis,
    snapshot,
    mapPaths,
    selectedPathId,
    selectedEntity,
  ]);

  const hoveredPathTarget = useMemo<{
    pathId: string | null;
    pointId: string | null;
  }>(() => {
    if (
      activeTool !== 'select' ||
      editorMode !== 'paths' ||
      !hoverCoords ||
      selectionBox ||
      !showLanePath
    ) {
      return { pathId: null, pointId: null };
    }
    const hitPoint = findPathPointHit(visibleMapPaths, hoverCoords.x, hoverCoords.y, 30);
    if (hitPoint) {
      return { pathId: null, pointId: `${hitPoint.path.id}:${hitPoint.pointIndex}` };
    }
    if (!hidePathLines) {
      const hitLine = findPathLineHit(visibleMapPaths, hoverCoords.x, hoverCoords.y, 22);
      if (hitLine) {
        return { pathId: hitLine.id, pointId: null };
      }
    }
    if (showPathRegions) {
      const hitRegion = findClosedPathHit(visibleMapPaths, hoverCoords.x, hoverCoords.y);
      if (hitRegion) {
        return { pathId: hitRegion.id, pointId: null };
      }
    }
    return { pathId: null, pointId: null };
  }, [
    activeTool,
    editorMode,
    hoverCoords,
    selectionBox,
    showLanePath,
    showPathRegions,
    visibleMapPaths,
    hidePathLines,
  ]);

  const hoveredObject = useMemo<SelectedMapEntity | null>(() => {
    if (
      activeTool !== 'select' ||
      editorMode !== 'objects' ||
      !hoverCoords ||
      selectionBox ||
      objectDragRef.current
    ) {
      return null;
    }
    const hits = collectObjectsInSelection({
      baseMap,
      snapshot,
      objectLayersVisible,
      effectiveDebrisByTile,
      end: { x: hoverCoords.x, y: hoverCoords.y },
      left: hoverCoords.x,
      right: hoverCoords.x,
      top: hoverCoords.y,
      bottom: hoverCoords.y,
      isClick: true,
    });
    return hits[0] ?? null;
  }, [
    activeTool,
    editorMode,
    hoverCoords,
    selectionBox,
    baseMap,
    snapshot,
    objectLayersVisible,
    effectiveDebrisByTile,
  ]);

  const persistence = useGamePersistence({
    baseMap,
    customSprites,
    atlasManifest: mapAtlasManifest,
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
    setAtlasManifest: setMapAtlasManifest,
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
    onEditGameChange: (nextEditGame) => {
      if (!nextEditGame && activeSpriteCollectionRef.current === 'game') {
        const firstMapKey = mapAtlasManifest.sprites[0]?.key ?? '';
        activeSpriteCollectionRef.current = 'map';
        setActiveSpriteCollection('map');
        setSelectedImageSpriteKey(firstMapKey);
        setSelectedImageSpriteKeys(firstMapKey ? [firstMapKey] : []);
        setImageWorkspaceKey(firstMapKey);
        setSelectedPixelArea(null);
        setImageSelectionBox(null);
      }
    },
    onSyncMapScriptsToIde: (nextScripts, nextEditGame) => {
      const allowGameFiles = nextEditGame ?? editGame;
      scriptStore.syncMapScripts(nextScripts);
      const defaults = getDefaultOpenScriptPaths(scriptStore);
      setOpenScriptTabs((prev) => {
        const kept = prev.filter(
          (p) =>
            scriptStore.hasFile(p) && (allowGameFiles || p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX))
        );
        const nextMapPaths = scriptStore
          .getEditablePaths()
          .filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX) && !kept.includes(p));
        const merged = [...nextMapPaths.slice(0, 3), ...kept];
        return merged.length > 0 ? merged : defaults;
      });
      setActiveScriptPath((curr) => {
        if (
          curr &&
          scriptStore.hasFile(curr) &&
          (allowGameFiles || curr.startsWith(MAP_SCRIPTS_FOLDER_PREFIX))
        ) {
          return curr;
        }
        const firstMapScript = scriptStore
          .getEditablePaths()
          .find((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX));
        return firstMapScript ?? defaults[0] ?? '';
      });
      setScriptRevision((r) => r + 1);
      setScriptCacheResetNonce((n) => n + 1);
    },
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
  });

  const atlasActions = useAtlasEditorActions({
    activeCollection: activeSpriteCollection,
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
  });

  const imageActions = useImageEditorActions({
    activeCollection: activeSpriteCollection,
    activeTool,
    imageColor,
    mirrorSymmetry,
    mirrorAxis,
    imageReady,
    selectedImageSprite,
    selectedImageSpriteKeys,
    imageWorkspaceKey,
    currentImageLayers,
    imageLayerStacks,
    customSprites,
    atlasManifest,
    autotileSets,
    selectedPixelArea,
    imageSelectionBox,
    imageCanvasRef,
    imageStrokeDirtyRef,
    latestCustomSpritesRef,
    latestSelectedSpriteKeysRef,
    imageSelectionDragRef,
    setActiveTool,
    setImageColor,
    setImageColorInput,
    setImagePaletteColors,
    setHoverImagePixel,
    setInspectedPixel,
    setImageSelectionBox,
    setSelectedPixelArea,
    setImageUndoStack,
    setImageRedoStack,
    setCustomSprites,
    setImageReloadNonce,
    setImageWorkspaceKey,
    setActiveImageLayerIds,
    setSelectedImageSpriteKey,
    setSelectedImageSpriteKeys,
    setImageLayerStacks,
    setAtlasManifest,
    setStatusMessage,
    onStartTouchPan: startTouchPan,
    handleCreateCollectionSprite: atlasActions.handleCreateCollectionSprite,
    handleDeleteCollectionSprite: atlasActions.handleDeleteCollectionSprite,
  });

  const canvasActions = useGameCanvasActions({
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
    layersVisible,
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
    hoverCoords,
    selectionBox,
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
    onStartTouchPan: startTouchPan,
    commitImageEdit: imageActions.commitImageEdit,
    handleDeleteCollectionSprite: atlasActions.handleDeleteCollectionSprite,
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
  });

  const syncUiJsonFromGraph = (
    graph: UiFlowGraph,
    options?: { syncGlobalGameUi?: boolean }
  ) => {
    scriptStore.writeFile(MAP_UI_SCRIPT_PATH, serializeGameUiFlowToScript(graph));
    setMapScripts(scriptStore.extractMapScripts());
    if (options?.syncGlobalGameUi) {
      saveLiveUiFlowGraph(graph);
      scriptStore.writeFile('src/ui.json', serializeUiFlowToJsonText(graph));
    } else if (editGame) {
      // Keep global shell edits in src/ui.json while keeping game-scoped HUD/screen edits strictly inside each game.
      const gameOnly = extractShellUiFlow(graph);
      const currentGlobal = getLiveUiFlowGraph();
      const mergedGlobal = mergeShellAndGameUiFlow(gameOnly, extractGameUiFlow(currentGlobal));
      saveLiveUiFlowGraph(mergedGlobal);
      scriptStore.writeFile('src/ui.json', serializeUiFlowToJsonText(mergedGlobal));
    }
    setScriptRevision((r) => r + 1);
  };

  const commitUiGraph = (next: UiFlowGraph, statusText?: string) => {
    setUiUndoStack((prev) => [...prev.slice(-29), cloneUiFlowGraph(uiFlow)]);
    setUiRedoStack([]);
    setUiFlow(next);
    syncUiJsonFromGraph(next);
    if (statusText) setStatusMessage(statusText);
  };

  const handleUndoUi = () => {
    if (uiUndoStack.length === 0) {
      setStatusMessage('Nothing left to undo in UI flow.');
      return;
    }
    const previous = uiUndoStack[uiUndoStack.length - 1];
    const visiblePrev = filterUiFlowGraphForEditor(previous, editGame);
    setUiRedoStack((prev) => [...prev, cloneUiFlowGraph(uiFlow)]);
    setUiUndoStack((prev) => prev.slice(0, -1));
    setUiFlow(previous);
    syncUiJsonFromGraph(previous);
    setSelectedUiScreenId((cur) =>
      cur && visiblePrev.screens.some((s) => s.id === cur)
        ? cur
        : visiblePrev.screens[0]?.id ?? null
    );
    setEditingUiScreenId((cur) =>
      cur && visiblePrev.screens.some((s) => s.id === cur) ? cur : null
    );
    setSelectedUiConnectionId((cur) =>
      cur && visiblePrev.connections.some((c) => c.id === cur) ? cur : null
    );
    setPendingConnectSourceId(null);
    setStatusMessage('Undid UI flow edit.');
  };

  const handleRedoUi = () => {
    if (uiRedoStack.length === 0) {
      setStatusMessage('Nothing left to redo in UI flow.');
      return;
    }
    const restored = uiRedoStack[uiRedoStack.length - 1];
    const visibleRestored = filterUiFlowGraphForEditor(restored, editGame);
    setUiUndoStack((prev) => [...prev, cloneUiFlowGraph(uiFlow)]);
    setUiRedoStack((prev) => prev.slice(0, -1));
    setUiFlow(restored);
    syncUiJsonFromGraph(restored);
    setSelectedUiScreenId((cur) =>
      cur && visibleRestored.screens.some((s) => s.id === cur)
        ? cur
        : visibleRestored.screens[0]?.id ?? null
    );
    setEditingUiScreenId((cur) =>
      cur && visibleRestored.screens.some((s) => s.id === cur) ? cur : null
    );
    setSelectedUiConnectionId((cur) =>
      cur && visibleRestored.connections.some((c) => c.id === cur) ? cur : null
    );
    setPendingConnectSourceId(null);
    setStatusMessage('Redid UI flow edit.');
  };

  const handleBeginDragUiScreen = () => {
    uiDragUndoRef.current = cloneUiFlowGraph(uiFlow);
  };

  const handleMoveUiScreen = (screenId: string, x: number, y: number, commit: boolean) => {
    if (commit && uiDragUndoRef.current) {
      const preDrag = uiDragUndoRef.current;
      uiDragUndoRef.current = null;
      const beforeNode = preDrag.screens.find((s) => s.id === screenId);
      if (beforeNode && (beforeNode.x !== x || beforeNode.y !== y)) {
        setUiUndoStack((prev) => [...prev.slice(-29), preDrag]);
        setUiRedoStack([]);
      }
    }
    const current = uiFlowRef.current;
    const nextFlow: UiFlowGraph = {
      ...current,
      screens: current.screens.map((s) => (s.id === screenId ? { ...s, x, y } : s)),
    };
    uiFlowRef.current = nextFlow;
    setUiFlow(nextFlow);
    if (commit) {
      syncUiJsonFromGraph(nextFlow);
    }
  };

  const handleSelectUiScreen = (screenId: string | null) => {
    setSelectedUiScreenId(screenId);
    if (screenId) setSelectedUiConnectionId(null);
  };

  const handleEditUiScreen = (screenId: string) => {
    const target = uiFlow.screens.find((s) => s.id === screenId);
    if (!target) return;
    if (!editGame && getUiScreenScope(target) !== 'map') {
      setStatusMessage(`"${target.label}" is locked — enable "Edit Game" in Game Settings to edit it.`);
      return;
    }
    setEditingUiScreenId(screenId);
    setSelectedUiScreenId(screenId);
    setSelectedUiConnectionId(null);
    setSelectedUiDomElementId(null);
    setPendingConnectSourceId(null);
    setActiveTool('select');
    setStatusMessage(`Editing "${target.label}" DOM — click elements to inspect classes & button events.`);
  };

  const handleExitEditUiScreen = () => {
    setEditingUiScreenId(null);
    setSelectedUiDomElementId(null);
    setStatusMessage('Returned to UI Signal Flowchart.');
  };

  const handleUpdateEditingScreenElements = (
    nextElements: UiDomElementDef[],
    logMsg?: string
  ) => {
    if (!editingUiScreenId) return;
    const next = cloneUiFlowGraph(uiFlow);
    next.screens = next.screens.map((s) =>
      s.id === editingUiScreenId ? { ...s, elements: nextElements } : s
    );
    commitUiGraph(next, logMsg);
  };

  const handleResetDefaultScreenElements = () => {
    if (!editingUiScreenId) return;
    const target = uiFlow.screens.find((s) => s.id === editingUiScreenId);
    if (!target) return;
    const next = cloneUiFlowGraph(uiFlow);
    next.screens = next.screens.map((s) => {
      if (s.id !== editingUiScreenId) return s;
      const copy = { ...s };
      delete copy.elements;
      return copy;
    });
    setSelectedUiDomElementId(null);
    commitUiGraph(next, `Restored default DOM layout for "${target.label}".`);
  };

  const handleCreateUiConnectionQuick = (
    sourceId: string,
    signal: string,
    targetId: string,
    method: string
  ) => {
    const source = uiFlow.screens.find((s) => s.id === sourceId);
    const target = uiFlow.screens.find((s) => s.id === targetId);
    if (!source || !target) return;
    const conn: UiSignalConnection = {
      id: `conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sourceId,
      signal,
      targetId,
      method,
      enabled: true,
    };
    const next = cloneUiFlowGraph(uiFlow);
    next.screens = next.screens.map((s) =>
      s.id === sourceId && !s.signals.includes(signal)
        ? { ...s, signals: [...s.signals, signal] }
        : s
    );
    next.connections.push(conn);
    commitUiGraph(next, `Linked ${source.label}.${signal}() → ${target.label}.${method}()`);
  };

  const handleSelectUiConnection = (connId: string | null) => {
    setSelectedUiConnectionId(connId);
    if (connId) setSelectedUiScreenId(null);
  };

  const handleToggleUiScreenVisible = (screenId: string) => {
    const target = uiFlow.screens.find((s) => s.id === screenId);
    if (!target) return;
    const nextVisible = target.visible === false;
    commitUiGraph(
      {
        ...cloneUiFlowGraph(uiFlow),
        screens: uiFlow.screens.map((s) =>
          s.id === screenId ? { ...s, visible: nextVisible } : s
        ),
      },
      `${nextVisible ? 'Shown' : 'Hidden'} UI screen "${target.label}".`
    );
  };

  const handleCreateUiScreen = (label: string, category: UiScreenCategory) => {
    const cleanSlug =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'custom_screen';
    let id = cleanSlug;
    let suffix = 2;
    while (uiFlow.screens.some((s) => s.id === id)) {
      id = `${cleanSlug}_${suffix++}`;
    }
    const idx = uiFlow.screens.length;
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const created: UiScreenNodeDef = {
      id,
      label,
      category,
      scope: 'map',
      componentName: `${label.replace(/[^a-zA-Z0-9]+/g, '') || 'Custom'}Screen.tsx`,
      phase: category.toUpperCase(),
      x: Math.min(UI_FLOW_WORLD_W - 220, 80 + col * 310),
      y: Math.min(UI_FLOW_WORLD_H - 120, 80 + row * 190),
      width: 210,
      height: 100,
      visible: true,
      signals: ['opened', 'closed', 'action_triggered'],
      methods: ['open_screen', 'close_screen'],
      params: {
        gamepadScope: category === 'modal' ? 'modal' : 'screen',
        backdropOpacity: category === 'modal' ? 0.65 : 0.35,
      },
    };
    const next = cloneUiFlowGraph(uiFlow);
    next.screens.push(created);
    commitUiGraph(next, `Added UI screen "${created.label}".`);
    setSelectedUiScreenId(created.id);
    setSelectedUiConnectionId(null);
  };

  const handleDeleteUiScreen = (screenId: string) => {
    const target = uiFlow.screens.find((s) => s.id === screenId);
    if (!target) return;
    if (!editGame && getUiScreenScope(target) !== 'map') {
      setStatusMessage(`"${target.label}" is locked — enable "Edit Game" in Game Settings to remove it.`);
      return;
    }
    if (uiFlow.screens.length <= 1) {
      setStatusMessage('Cannot delete the last remaining UI screen.');
      return;
    }
    const next = cloneUiFlowGraph(uiFlow);
    next.screens = next.screens.filter((s) => s.id !== screenId);
    next.connections = next.connections.filter(
      (c) => c.sourceId !== screenId && c.targetId !== screenId
    );
    commitUiGraph(next, `Deleted UI screen "${target.label}" and its signal links.`);
    const nextVisible = filterUiFlowGraphForEditor(next, editGame);
    if (selectedUiScreenId === screenId) {
      setSelectedUiScreenId(nextVisible.screens[0]?.id ?? null);
    }
    if (editingUiScreenId === screenId) {
      setEditingUiScreenId(null);
      setSelectedUiDomElementId(null);
    }
    if (pendingConnectSourceId === screenId) {
      setPendingConnectSourceId(null);
    }
    if (
      selectedUiConnectionId &&
      !nextVisible.connections.some((c) => c.id === selectedUiConnectionId)
    ) {
      setSelectedUiConnectionId(null);
    }
  };

  const handleUpdateUiScreen = (
    screenId: string,
    updater: (cur: UiScreenNodeDef) => UiScreenNodeDef
  ) => {
    const next = cloneUiFlowGraph(uiFlow);
    next.screens = next.screens.map((s) => (s.id === screenId ? updater(s) : s));
    commitUiGraph(next);
  };

  const handleCreateUiConnection = (sourceId: string, targetId: string) => {
    const source = uiFlow.screens.find((s) => s.id === sourceId);
    const target = uiFlow.screens.find((s) => s.id === targetId);
    if (!source || !target) return;
    const signal = source.signals[0] ?? 'signal_emitted';
    const method = target.methods[0] ?? 'open_screen';
    const conn: UiSignalConnection = {
      id: `conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sourceId,
      signal,
      targetId,
      method,
      enabled: true,
    };
    const next = cloneUiFlowGraph(uiFlow);
    next.connections.push(conn);
    commitUiGraph(next, `Connected ${source.label}.${signal}() → ${target.label}.${method}()`);
    setSelectedUiConnectionId(conn.id);
    setSelectedUiScreenId(null);
    setPendingConnectSourceId(null);
  };

  const buildUiScopeById = (screens: UiScreenNodeDef[]): Map<string, UiScreenScope> => {
    const scopeById = new Map<string, UiScreenScope>();
    for (const s of screens) {
      scopeById.set(s.id, getUiScreenScope(s));
    }
    return scopeById;
  };

  const handleDeleteUiConnection = (connId: string) => {
    const target = uiFlow.connections.find((c) => c.id === connId);
    if (!target) return;
    const scopeById = buildUiScopeById(uiFlow.screens);
    if (isUiBoundaryConnectionLockedFromDelete(target, editGame, scopeById)) {
      setStatusMessage(
        `Connection ${target.sourceId}.${target.signal} → ${target.targetId} is a game boundary link locked while "Edit Game" is off (toggle On to disable).`
      );
      return;
    }
    const next = cloneUiFlowGraph(uiFlow);
    next.connections = next.connections.filter((c) => c.id !== connId);
    commitUiGraph(
      next,
      `Deleted signal link ${target.sourceId}.${target.signal} → ${target.targetId}.${target.method}.`
    );
    if (selectedUiConnectionId === connId) {
      setSelectedUiConnectionId(null);
    }
  };

  const handleUpdateUiConnection = (
    connId: string,
    updater: (cur: UiSignalConnection) => UiSignalConnection
  ) => {
    const curConn = uiFlow.connections.find((c) => c.id === connId);
    if (!curConn) return;
    const scopeById = buildUiScopeById(uiFlow.screens);
    const originLocked = isUiConnectionOriginLocked(curConn, editGame);
    const destinationLocked = isUiConnectionDestinationLocked(curConn, editGame, scopeById);

    const next = cloneUiFlowGraph(uiFlow);
    next.connections = next.connections.map((c) => {
      if (c.id !== connId) return c;
      const updated = updater(c);
      if (originLocked && updated.sourceId !== c.sourceId) {
        return { ...updated, sourceId: c.sourceId };
      }
      if (destinationLocked && updated.targetId !== c.targetId) {
        return { ...updated, targetId: c.targetId };
      }
      return updated;
    });
    commitUiGraph(next);
  };

  const handleReconnectUiConnection = (
    connId: string,
    endpoint: 'origin' | 'destination',
    nextScreenId: string
  ) => {
    const curConn = uiFlow.connections.find((c) => c.id === connId);
    const nextScreen = uiFlow.screens.find((s) => s.id === nextScreenId);
    if (!curConn || !nextScreen) return;
    const scopeById = buildUiScopeById(uiFlow.screens);

    if (endpoint === 'origin') {
      if (isUiConnectionOriginLocked(curConn, editGame)) {
        setStatusMessage(
          'Arrow origin is locked for Choose Game (map_load) while "Edit Game" is off.'
        );
        return;
      }
      if (!editGame && getUiScreenScope(nextScreen) !== 'map') {
        setStatusMessage('Cannot move arrow origin to a Game screen while "Edit Game" is off.');
        return;
      }
      if (curConn.sourceId === nextScreenId) return;
      const nextSignal =
        nextScreen.signals.length > 0 && !nextScreen.signals.includes(curConn.signal)
          ? nextScreen.signals[0]
          : curConn.signal;
      const next = cloneUiFlowGraph(uiFlow);
      next.connections = next.connections.map((c) =>
        c.id === connId ? { ...c, sourceId: nextScreenId, signal: nextSignal } : c
      );
      commitUiGraph(
        next,
        `Reconnected origin to ${nextScreen.label}.${nextSignal}() → ${curConn.targetId}.${curConn.method}()`
      );
      return;
    }

    if (isUiConnectionDestinationLocked(curConn, editGame, scopeById)) {
      setStatusMessage(
        'Arrow destination is locked for Pause Menu and Game Over links while "Edit Game" is off.'
      );
      return;
    }
    if (!editGame && getUiScreenScope(nextScreen) !== 'map') {
      setStatusMessage('Cannot move arrow destination to a Game screen while "Edit Game" is off.');
      return;
    }
    if (curConn.targetId === nextScreenId) return;
    const nextMethod =
      nextScreen.methods.length > 0 && !nextScreen.methods.includes(curConn.method)
        ? nextScreen.methods[0]
        : curConn.method;
    const next = cloneUiFlowGraph(uiFlow);
    next.connections = next.connections.map((c) =>
      c.id === connId ? { ...c, targetId: nextScreenId, method: nextMethod } : c
    );
    commitUiGraph(
      next,
      `Reconnected destination to ${curConn.sourceId}.${curConn.signal}() → ${nextScreen.label}.${nextMethod}()`
    );
  };

  const handleToggleUiConnectionEnabled = (connId: string) => {
    const target = uiFlow.connections.find((c) => c.id === connId);
    if (!target) return;
    const nextEnabled = !target.enabled;
    const next = cloneUiFlowGraph(uiFlow);
    next.connections = next.connections.map((c) =>
      c.id === connId ? { ...c, enabled: nextEnabled } : c
    );
    commitUiGraph(
      next,
      `${nextEnabled ? 'Enabled' : 'Disabled'} connection ${target.sourceId}.${target.signal}.`
    );
  };

  const handleTestUiEmitSignal = (sourceId: string, signal: string, payloadJson?: string) => {
    let payload: unknown = undefined;
    if (payloadJson && payloadJson.trim()) {
      try {
        payload = JSON.parse(payloadJson);
      } catch {
        payload = payloadJson;
      }
    }
    const delivered = uiSignalBus.emit(sourceId, signal, payload);
    setStatusMessage(
      `Emitted ${sourceId}.${signal}() -> ${delivered} live connection${delivered === 1 ? '' : 's'} notified.`
    );
  };

  const handleAutoLayoutUiFlow = () => {
    if (editGame) {
      commitUiGraph(autoLayoutUiFlowGraph(uiFlow), 'Auto-arranged UI screens by screen category.');
      return;
    }
    const laidOutVisible = autoLayoutUiFlowGraph(displayUiFlow);
    const posById = new Map(laidOutVisible.screens.map((s) => [s.id, { x: s.x, y: s.y }]));
    const merged: UiFlowGraph = {
      screens: uiFlow.screens.map((s) => {
        const pos = posById.get(s.id);
        return pos ? { ...s, x: pos.x, y: pos.y } : s;
      }),
      connections: uiFlow.connections.map((c) => ({ ...c })),
    };
    commitUiGraph(merged, 'Auto-arranged map UI screens by screen category.');
  };

  const handleResetDefaultUiFlow = () => {
    const freshDefault = createDefaultUiFlowGraph();
    const nextGraph = editGame
      ? freshDefault
      : mergeShellAndGameUiFlow(uiFlow, extractGameUiFlow(freshDefault));
    const visible = filterUiFlowGraphForEditor(nextGraph, editGame);
    commitUiGraph(
      nextGraph,
      editGame
        ? 'Restored default shell src/ui.json flowchart and signal connections.'
        : 'Restored default map UI screens and editor signal connections.'
    );
    setSelectedUiScreenId(visible.screens[0]?.id ?? null);
    setEditingUiScreenId(null);
    setSelectedUiDomElementId(null);
    setSelectedUiConnectionId(null);
    setPendingConnectSourceId(null);
  };

  const undoHandlerRef = useRef(() => {
    if (editorModeRef.current === 'ui') handleUndoUi();
    else if (editorModeRef.current === 'frame') handleUndoFrame();
    else canvasActions.handleUndo();
  });
  undoHandlerRef.current = () => {
    if (editorModeRef.current === 'ui') handleUndoUi();
    else if (editorModeRef.current === 'frame') handleUndoFrame();
    else canvasActions.handleUndo();
  };
  const redoHandlerRef = useRef(() => {
    if (editorModeRef.current === 'ui') handleRedoUi();
    else if (editorModeRef.current === 'frame') handleRedoFrame();
    else canvasActions.handleRedo();
  });
  redoHandlerRef.current = () => {
    if (editorModeRef.current === 'ui') handleRedoUi();
    else if (editorModeRef.current === 'frame') handleRedoFrame();
    else canvasActions.handleRedo();
  };
  const copyHandlerRef = useRef(() => canvasActions.handleCopyOrCutSelection(false));
  copyHandlerRef.current = () => canvasActions.handleCopyOrCutSelection(false);
  const cutHandlerRef = useRef(() => canvasActions.handleCopyOrCutSelection(true));
  cutHandlerRef.current = () => canvasActions.handleCopyOrCutSelection(true);
  const pasteHandlerRef = useRef(canvasActions.handlePasteSelection);
  pasteHandlerRef.current = canvasActions.handlePasteSelection;
  const arrowKeyHandlerRef = useRef(
    (dx: number, dy: number, shiftKey: boolean): boolean => {
      if (editorModeRef.current === 'atlas') {
        return atlasActions.handleNudgeAtlasSprite(dx, dy);
      }
      if (editorModeRef.current === 'objects' || editorModeRef.current === 'paths') {
        return canvasActions.nudgeSelectionWithArrows(dx, dy, shiftKey);
      }
      return false;
    }
  );
  arrowKeyHandlerRef.current = (dx: number, dy: number, shiftKey: boolean): boolean => {
    if (editorModeRef.current === 'atlas') {
      return atlasActions.handleNudgeAtlasSprite(dx, dy);
    }
    if (editorModeRef.current === 'objects' || editorModeRef.current === 'paths') {
      return canvasActions.nudgeSelectionWithArrows(dx, dy, shiftKey);
    }
    return false;
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editorPanel !== null || pendingImportFile !== null) return;
      if (event.key === 'Escape' && pendingConnectSourceId !== null) {
        event.preventDefault();
        setPendingConnectSourceId(null);
        setStatusMessage('Cancelled new UI signal connection.');
        return;
      }
      if (event.key === 'Escape' && pickTarget !== null) {
        event.preventDefault();
        setPickTarget(null);
        setStatusMessage('Cancelled map target pick.');
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('.cm-editor')))
      ) {
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        if (
          event.key === 'ArrowUp' ||
          event.key === 'ArrowDown' ||
          event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight'
        ) {
          const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
          const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
          if (arrowKeyHandlerRef.current(dx, dy, event.shiftKey)) {
            event.preventDefault();
          }
          return;
        }
      }
      if (!event.ctrlKey && !event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undoHandlerRef.current();
      } else if ((key === 'y' && !event.shiftKey) || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        redoHandlerRef.current();
      } else if (key === 'c' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        copyHandlerRef.current();
      } else if (key === 'x' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        cutHandlerRef.current();
      } else if (key === 'v' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        pasteHandlerRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorPanel, pendingImportFile, pickTarget, pendingConnectSourceId]);

  const getEditorSpriteDimensions = (
    spriteKey: string,
    fallback?: { width: number; height: number }
  ) => {
    const item = allEditorPaletteItems.find((candidate) => candidate.spriteKey === spriteKey);
    const override = item ? objectOverrides[item.id] : objectOverrides[spriteKey];
    if (override?.drawSize) {
      return { width: override.drawSize, height: override.drawSize };
    }
    return (
      baseMap.propDrawSizes[spriteKey] ??
      fallback ?? {
        width: item?.drawSize ?? 48,
        height: item?.drawSize ?? 48,
      }
    );
  };

  const renderMapSprite = (
    spriteKey: string,
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    pointerEvents: React.SVGProps<SVGImageElement>['pointerEvents'] = 'all'
  ) => {
    const url = tileSpriteUrls[spriteKey] ?? customSprites[spriteKey] ?? getSpriteDataUrl(spriteKey);
    if (!url) return null;
    return (
      <image
        key={key}
        href={url}
        x={x - width / 2}
        y={y - height / 2}
        width={width}
        height={height}
        preserveAspectRatio="none"
        pointerEvents={pointerEvents}
      />
    );
  };

  const isBoxSelected = (source: SelectedMapEntity['source'], id: string | undefined) =>
    Boolean(
      id && boxSelectedEntities.some((entity) => entity.source === source && entity.id === id)
    );

  const selectedIconUrl = selectedEntity.spriteKey
    ? tileSpriteUrls[selectedEntity.spriteKey] ?? getSpriteDataUrl(selectedEntity.spriteKey)
    : '';
  const canDeleteSelected =
    boxSelectedEntities.some(
      (entity) =>
        entity.source === 'placed' ||
        entity.source === 'obstacle' ||
        entity.source === 'building' ||
        entity.source === 'camp' ||
        entity.source === 'structure' ||
        entity.source === 'debris' ||
        entity.source === 'path' ||
        entity.source === 'pathPoint'
    ) ||
    selectedEntity.source === 'placed' ||
    selectedEntity.source === 'obstacle' ||
    selectedEntity.source === 'building' ||
    selectedEntity.source === 'camp' ||
    selectedEntity.source === 'structure' ||
    selectedEntity.source === 'debris' ||
    selectedEntity.source === 'path' ||
    selectedEntity.source === 'pathPoint';

  const paintedTileEntries = Object.entries(snapshot.paintedTiles);
  const paintedDebrisEntries = Array.from(effectiveDebrisByTile.entries());
  const grassPreviewId =
    allTileItems.find((item) => layerSettings.tiles.grass.sprites.includes(item.id))?.id ??
    layerSettings.tiles.grass.sprites[0] ??
    'grass0';
  const stonePreviewId =
    allTileItems.find((item) => layerSettings.tiles.lane.sprites.includes(item.id))?.id ??
    layerSettings.tiles.lane.sprites[0] ??
    'stone0';
  const pathPreviewId = layerSettings.path.sprites[0];
  const grassAutoCenterId = useMemo(() => {
    const set = resolveAutotileSet(
      layerSettings.tiles.grass.autotileSetId,
      autotileSets,
      'grass_auto'
    );
    return set?.slots.c ?? 'grass_auto_c';
  }, [layerSettings.tiles.grass.autotileSetId, autotileSets]);

  const selectedSample = useMemo(
    () => audioSamples.find((s) => s.id === selectedSampleId) ?? audioSamples[0] ?? null,
    [audioSamples, selectedSampleId]
  );
  const sampleSynth = useMemo<MapAudioSampleSynthParams>(
    () => selectedSample?.synth ?? createDefaultSynthParams(),
    [selectedSample]
  );

  const [sampleActiveBuffer, setSampleActiveBuffer] = useState<AudioBuffer | null>(null);
  const [sampleSpectrogram, setSampleSpectrogram] = useState<SpectrogramData | null>(null);
  const [isPlayingSample, setIsPlayingSample] = useState(false);
  const [loopSamplePreview, setLoopSamplePreview] = useState(false);
  const [samplePlaybackProgress, setSamplePlaybackProgress] = useState(0);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveInputLevel, setLiveInputLevel] = useState(0);
  const [liveFftBins, setLiveFftBins] = useState<Uint8Array | null>(null);
  const [isBakingSample, setIsBakingSample] = useState(false);
  const [sampleInputSourceKind, setSampleInputSourceKind] = useState<AudioInputSourceKind>('mic');
  const [sampleSelectedDeviceId, setSampleSelectedDeviceId] = useState<string>('');
  const [sampleAudioDevices, setSampleAudioDevices] = useState<AudioInputDeviceOption[]>([]);
  const [sampleHoverInfo, setSampleHoverInfo] = useState<{
    timeSec: number;
    freqHz: number;
    db: number;
  } | null>(null);

  const sampleSourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const samplePlayRafRef = useRef<number | null>(null);
  const rawRecordedBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const synthBakeSigRef = useRef<Record<string, string>>({});
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingRafRef = useRef<number | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordingTargetSampleIdRef = useRef<string | null>(null);
  const loopSamplePreviewRef = useRef(loopSamplePreview);
  loopSamplePreviewRef.current = loopSamplePreview;

  // Keep global sfx registry aligned with live edited map audio samples
  useEffect(() => {
    sfx.registerGameSamples(audioSamples);
  }, [audioSamples]);

  // Seed a starter multi-oscillator patch when entering Sample Mode with an empty library
  useEffect(() => {
    if (editorMode === 'sample' && audioSamples.length === 0) {
      const starter = createDefaultAudioSample(1);
      setAudioSamples([starter]);
      setSelectedSampleId(starter.id);
    }
  }, [editorMode, audioSamples.length]);

  const stopSamplePlayback = () => {
    if (samplePlayRafRef.current !== null) {
      window.cancelAnimationFrame(samplePlayRafRef.current);
      samplePlayRafRef.current = null;
    }
    if (sampleSourceNodeRef.current) {
      try {
        sampleSourceNodeRef.current.onended = null;
        sampleSourceNodeRef.current.stop();
        sampleSourceNodeRef.current.disconnect();
      } catch {
        // already stopped
      }
      sampleSourceNodeRef.current = null;
    }
    setIsPlayingSample(false);
    setSamplePlaybackProgress(0);
  };

  const cleanupRecordingStream = () => {
    if (recordingRafRef.current !== null) {
      window.cancelAnimationFrame(recordingRafRef.current);
      recordingRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current = null;
    }
    setLiveInputLevel(0);
    setLiveFftBins(null);
  };

  useEffect(() => {
    return () => {
      stopSamplePlayback();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupRecordingStream();
    };
  }, []);

  const micPermissionRequestedRef = useRef(false);

  const refreshAudioDevices = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      setSampleAudioDevices([]);
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Audio Input ${idx + 1}`,
        }));
      setSampleAudioDevices(inputs);
      if (!sampleSelectedDeviceId && inputs[0]?.deviceId) {
        setSampleSelectedDeviceId(inputs[0].deviceId);
      }
    } catch {
      // ignore permissions restrictions until capture starts
    }
  };

  useEffect(() => {
    if (editorMode !== 'sample') return;
    let cancelled = false;

    const ensureSampleMicAccess = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices) return;
      if (!micPermissionRequestedRef.current && navigator.mediaDevices.getUserMedia) {
        micPermissionRequestedRef.current = true;
        let shouldPrompt = true;
        if (navigator.permissions?.query) {
          try {
            const status = await navigator.permissions.query({
              name: 'microphone' as PermissionName,
            });
            if (status.state === 'granted' || status.state === 'denied') {
              shouldPrompt = false;
            }
          } catch {
            // Safari/unsupported permissions API: fall through to getUserMedia prompt
          }
        }
        if (shouldPrompt) {
          try {
            const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            for (const track of probeStream.getTracks()) {
              track.stop();
            }
          } catch {
            if (!cancelled) {
              setStatusMessage(
                'Microphone permission denied or blocked; synth & custom audio file input remain available.'
              );
            }
          }
        }
      }
      if (!cancelled) {
        await refreshAudioDevices();
      }
    };

    void ensureSampleMicAccess();
    return () => {
      cancelled = true;
    };
  }, [editorMode]);

  const computeEffectiveSampleBuffer = async (
    target: MapAudioSample
  ): Promise<AudioBuffer | null> => {
    const synth = target.synth ?? createDefaultSynthParams();
    if (target.source === 'recorded') {
      if (!target.audioWebmBase64) return null;
      const cacheKey = `${target.id}:${target.audioWebmBase64.length}:${target.audioWebmBase64.slice(-24)}`;
      let rawBuf = rawRecordedBufferCacheRef.current.get(cacheKey);
      if (!rawBuf) {
        const decoded = await decodeAudioDataUrl(target.audioWebmBase64);
        if (!decoded) return null;
        rawBuf = decoded;
        rawRecordedBufferCacheRef.current.set(cacheKey, rawBuf);
      }
      return applyAudioEditParams(rawBuf, synth, true);
    }
    return renderSynthToAudioBuffer(synth);
  };

  // Recompute waveform + STFT spectrogram whenever active sample or synth/edit params change
  useEffect(() => {
    if (!selectedSample) {
      setSampleActiveBuffer(null);
      setSampleSpectrogram(null);
      return;
    }
    let cancelled = false;
    void computeEffectiveSampleBuffer(selectedSample)
      .then((buf) => {
        if (cancelled) return;
        setSampleActiveBuffer(buf);
        setSampleSpectrogram(buf ? computeSpectrogramData(buf) : null);
        if (
          buf &&
          (selectedSample.durationSec === undefined ||
            Math.abs(selectedSample.durationSec - buf.duration) > 0.01)
        ) {
          setAudioSamples((curr) =>
            curr.map((s) =>
              s.id === selectedSample.id
                ? { ...s, durationSec: Number(buf.duration.toFixed(3)) }
                : s
            )
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSampleActiveBuffer(null);
          setSampleSpectrogram(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedSample?.id,
    selectedSample?.source,
    selectedSample?.audioWebmBase64,
    selectedSample?.synth,
  ]);

  // Debounce-bake synth samples into audioWebmBase64 so map JSON always holds playable WebM base64
  useEffect(() => {
    if (!selectedSample || selectedSample.source !== 'synth') return;
    const synthSig = JSON.stringify(selectedSample.synth ?? {});
    if (selectedSample.audioWebmBase64 && synthBakeSigRef.current[selectedSample.id] === synthSig) {
      return;
    }
    const sampleId = selectedSample.id;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const buf = await renderSynthToAudioBuffer(selectedSample.synth ?? createDefaultSynthParams());
          const webmDataUrl = await encodeAudioBufferToWebmDataUrl(buf);
          synthBakeSigRef.current[sampleId] = synthSig;
          setAudioSamples((curr) =>
            curr.map((s) =>
              s.id === sampleId
                ? {
                    ...s,
                    audioWebmBase64: webmDataUrl,
                    durationSec: Number(buf.duration.toFixed(3)),
                  }
                : s
            )
          );
        } catch {
          // Headless/muted browsers without MediaRecorder retain synth recipe & duration cleanly
        }
      })();
    }, 550);
    return () => window.clearTimeout(timer);
  }, [selectedSample?.id, selectedSample?.source, selectedSample?.synth]);

  const playAudioBufferPreview = (buf: AudioBuffer, label: string) => {
    stopSamplePlayback();
    const ctx = getEditorAudioContext();
    if (!ctx) {
      setStatusMessage('Web Audio API is unavailable in this browser.');
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loopSamplePreviewRef.current;
    src.connect(ctx.destination);
    const startTime = ctx.currentTime;
    const duration = Math.max(0.05, buf.duration);
    sampleSourceNodeRef.current = src;
    setIsPlayingSample(true);
    setSamplePlaybackProgress(0);

    const tick = () => {
      if (sampleSourceNodeRef.current !== src) return;
      const elapsed = ctx.currentTime - startTime;
      if (loopSamplePreviewRef.current) {
        setSamplePlaybackProgress((elapsed % duration) / duration);
        samplePlayRafRef.current = window.requestAnimationFrame(tick);
      } else if (elapsed < duration) {
        setSamplePlaybackProgress(Math.min(1, elapsed / duration));
        samplePlayRafRef.current = window.requestAnimationFrame(tick);
      } else {
        setSamplePlaybackProgress(0);
      }
    };
    samplePlayRafRef.current = window.requestAnimationFrame(tick);

    src.onended = () => {
      if (sampleSourceNodeRef.current === src) {
        sampleSourceNodeRef.current = null;
        if (samplePlayRafRef.current !== null) {
          window.cancelAnimationFrame(samplePlayRafRef.current);
          samplePlayRafRef.current = null;
        }
        setIsPlayingSample(false);
        setSamplePlaybackProgress(0);
      }
    };
    src.start(0);
    setStatusMessage(`Playing audio sample "${label}".`);
  };

  const handleTogglePlaySample = () => {
    if (isPlayingSample) {
      stopSamplePlayback();
      return;
    }
    if (!selectedSample) return;
    if (sampleActiveBuffer) {
      playAudioBufferPreview(sampleActiveBuffer, selectedSample.name);
      return;
    }
    void computeEffectiveSampleBuffer(selectedSample).then((buf) => {
      if (!buf) {
        setStatusMessage(`"${selectedSample.name}" has no audio data yet — record or load audio.`);
        return;
      }
      playAudioBufferPreview(buf, selectedSample.name);
    });
  };

  const handlePlaySampleById = (sampleId: string) => {
    const target = audioSamples.find((s) => s.id === sampleId);
    if (!target) return;
    setSelectedSampleId(sampleId);
    void computeEffectiveSampleBuffer(target).then((buf) => {
      if (!buf) {
        setStatusMessage(`"${target.name}" has no audio data yet.`);
        return;
      }
      playAudioBufferPreview(buf, target.name);
    });
  };

  const handleCreateSynthSample = () => {
    const next = createDefaultAudioSample(audioSamples.length + 1);
    setAudioSamples((curr) => [...curr, next]);
    setSelectedSampleId(next.id);
    setStatusMessage(`Created multi-oscillator sample "${next.name}".`);
  };

  const handleCreateRecordedSample = () => {
    const next: MapAudioSample = {
      id: createSampleId('rec'),
      name: `Recording ${audioSamples.filter((s) => s.source === 'recorded').length + 1}`,
      source: 'recorded',
      durationSec: 0,
      synth: createDefaultSynthParams({
        filterFreq: 12000,
        filterQ: 0.7,
        masterGain: 1,
      }),
    };
    setAudioSamples((curr) => [...curr, next]);
    setSelectedSampleId(next.id);
    setStatusMessage(`Created recorded sample slot "${next.name}". Click Record or load a custom file.`);
  };

  const handleDuplicateSample = (sampleId: string) => {
    const src = audioSamples.find((s) => s.id === sampleId);
    if (!src) return;
    const copy: MapAudioSample = {
      ...(JSON.parse(JSON.stringify(src)) as MapAudioSample),
      id: createSampleId(src.source === 'recorded' ? 'rec' : 'sfx'),
      name: `${src.name} Copy`,
    };
    setAudioSamples((curr) => [...curr, copy]);
    setSelectedSampleId(copy.id);
    setStatusMessage(`Duplicated "${src.name}" -> "${copy.name}".`);
  };

  const handleDeleteSample = (sampleId: string) => {
    const victim = audioSamples.find((s) => s.id === sampleId);
    if (!victim) return;
    if (selectedSampleId === sampleId) stopSamplePlayback();
    setAudioSamples((curr) => {
      const filtered = curr.filter((s) => s.id !== sampleId);
      if (selectedSampleId === sampleId) {
        setSelectedSampleId(filtered[0]?.id ?? null);
      }
      return filtered;
    });
    setStatusMessage(`Deleted audio sample "${victim.name}".`);
  };

  const handleRenameSample = (sampleId: string, name: string) => {
    setAudioSamples((curr) => curr.map((s) => (s.id === sampleId ? { ...s, name } : s)));
  };

  const handleUpdateSampleMeta = (
    sampleId: string,
    patch: Partial<Pick<MapAudioSample, 'id' | 'name'>>
  ) => {
    const nextId = patch.id?.trim();
    if (nextId && nextId !== sampleId && audioSamples.some((s) => s.id === nextId)) {
      setStatusMessage(`Sample ID "${nextId}" is already in use.`);
      return;
    }
    setAudioSamples((curr) =>
      curr.map((s) =>
        s.id === sampleId
          ? { ...s, ...patch, id: nextId || s.id }
          : s
      )
    );
    if (nextId && selectedSampleId === sampleId) {
      setSelectedSampleId(nextId);
    }
  };

  const handleChangeSampleSynth = (nextSynth: MapAudioSampleSynthParams) => {
    if (!selectedSample) return;
    setAudioSamples((curr) =>
      curr.map((s) => (s.id === selectedSample.id ? { ...s, synth: nextSynth } : s))
    );
  };

  const handleApplySamplePreset = (presetId: string, presetSynth: MapAudioSampleSynthParams) => {
    if (!selectedSample) {
      const created: MapAudioSample = {
        id: createSampleId(presetId),
        name: `Synth ${presetId}`,
        source: 'synth',
        durationSec: presetSynth.duration,
        synth: presetSynth,
      };
      setAudioSamples([created]);
      setSelectedSampleId(created.id);
      setStatusMessage(`Created "${created.name}" from preset.`);
      return;
    }
    setAudioSamples((curr) =>
      curr.map((s) =>
        s.id === selectedSample.id
          ? {
              ...s,
              source: 'synth',
              durationSec: presetSynth.duration,
              synth: presetSynth,
            }
          : s
      )
    );
    setStatusMessage(`Applied "${presetId}" synth preset to "${selectedSample.name}".`);
  };

  const handleBakeSelectedSampleToWebm = async () => {
    if (!selectedSample) return;
    setIsBakingSample(true);
    setStatusMessage(`Encoding "${selectedSample.name}" to WebM base64...`);
    try {
      const buf = await computeEffectiveSampleBuffer(selectedSample);
      if (!buf) {
        setStatusMessage(`No audio buffer available to encode for "${selectedSample.name}".`);
        return;
      }
      const webmDataUrl = await encodeAudioBufferToWebmDataUrl(buf);
      const cleanEditSynth: MapAudioSampleSynthParams = {
        ...(selectedSample.synth ?? createDefaultSynthParams()),
        ...(selectedSample.source === 'recorded'
          ? {
              trimStart: 0,
              trimEnd: 1,
              playbackRate: 1,
              fadeIn: 0,
              fadeOut: 0,
              reverse: false,
            }
          : {}),
      };
      if (selectedSample.source === 'synth') {
        synthBakeSigRef.current[selectedSample.id] = JSON.stringify(cleanEditSynth);
      }
      setAudioSamples((curr) =>
        curr.map((s) =>
          s.id === selectedSample.id
            ? {
                ...s,
                audioWebmBase64: webmDataUrl,
                durationSec: Number(buf.duration.toFixed(3)),
                synth: cleanEditSynth,
              }
            : s
        )
      );
      setStatusMessage(
        `Saved "${selectedSample.name}" to map data as WebM base64 (${formatBytesCompact(webmDataUrl)}).`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? `WebM encoding unavailable: ${err.message}`
          : 'Could not encode audio buffer to WebM.'
      );
    } finally {
      setIsBakingSample(false);
    }
  };

  const handleDownloadSelectedSampleWebm = () => {
    if (!selectedSample?.audioWebmBase64) return;
    const buffer = dataUrlToArrayBuffer(selectedSample.audioWebmBase64);
    if (!buffer) return;
    const bytes = new Uint8Array(buffer);
    const safeName =
      selectedSample.name
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_|_$/g, '') || selectedSample.id;
    downloadBlobFile(new Blob([bytes], { type: 'audio/webm' }), `${safeName}.webm`);
    setStatusMessage(`Downloaded "${safeName}.webm".`);
  };

  const handleStartAudioRecording = async () => {
    if (isRecordingAudio) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      setStatusMessage('Media recording is unavailable in this browser.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setStatusMessage('MediaRecorder API is unavailable in this browser.');
      return;
    }

    stopSamplePlayback();

    // Record into active empty recording slot, or create a fresh recorded sample slot
    let targetId = selectedSample?.id ?? null;
    if (!selectedSample || selectedSample.source === 'synth' || selectedSample.audioWebmBase64) {
      const created: MapAudioSample = {
        id: createSampleId('rec'),
        name: `Recording ${audioSamples.filter((s) => s.source === 'recorded').length + 1}`,
        source: 'recorded',
        durationSec: 0,
        synth: createDefaultSynthParams({
          filterFreq: 12000,
          filterQ: 0.7,
          masterGain: 1,
        }),
      };
      setAudioSamples((curr) => [...curr, created]);
      setSelectedSampleId(created.id);
      targetId = created.id;
    }
    recordingTargetSampleIdRef.current = targetId;

    try {
      let stream: MediaStream;
      if (sampleInputSourceKind === 'system') {
        stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
        if (stream.getAudioTracks().length === 0) {
          for (const t of stream.getTracks()) t.stop();
          setStatusMessage('System/Tab share had no audio track enabled.');
          return;
        }
      } else {
        const audioConstraint: MediaTrackConstraints | boolean =
          sampleInputSourceKind === 'device' && sampleSelectedDeviceId
            ? { deviceId: { exact: sampleSelectedDeviceId } }
            : true;
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      }

      mediaStreamRef.current = stream;
      void refreshAudioDevices();

      const audioCtx = getEditorAudioContext();
      let analyser: AnalyserNode | null = null;
      let fftBuffer: Uint8Array<ArrayBuffer> | null = null;
      if (audioCtx) {
        const audioOnlyStream = new MediaStream(stream.getAudioTracks());
        const sourceNode = audioCtx.createMediaStreamSource(audioOnlyStream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.7;
        sourceNode.connect(analyser);
        fftBuffer = new Uint8Array(analyser.frequencyBinCount);
      }

      const mimeType = pickPreferredWebmMimeType();
      const recordStream = new MediaStream(stream.getAudioTracks());
      const recorder = mimeType
        ? new MediaRecorder(recordStream, { mimeType })
        : new MediaRecorder(recordStream);
      recordedChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      const startedAt = performance.now();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);

      const updateMeter = () => {
        if (mediaRecorderRef.current !== recorder) return;
        setRecordingSeconds((performance.now() - startedAt) / 1000);
        if (analyser && fftBuffer) {
          analyser.getByteFrequencyData(fftBuffer);
          let sum = 0;
          for (let i = 0; i < fftBuffer.length; i++) sum += fftBuffer[i];
          setLiveInputLevel(Math.min(1, sum / Math.max(1, fftBuffer.length * 95)));
          setLiveFftBins(new Uint8Array(fftBuffer));
        }
        recordingRafRef.current = window.requestAnimationFrame(updateMeter);
      };
      recordingRafRef.current = window.requestAnimationFrame(updateMeter);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        cleanupRecordingStream();
        setIsRecordingAudio(false);
        mediaRecorderRef.current = null;
        const blob = new Blob(recordedChunksRef.current, { type: mimeType || 'audio/webm' });
        const saveTargetId = recordingTargetSampleIdRef.current;
        if (!saveTargetId || blob.size === 0) {
          setStatusMessage('Recording cancelled (no audio captured).');
          return;
        }
        setIsBakingSample(true);
        void (async () => {
          try {
            const webmDataUrl = await blobToWebmDataUrl(blob);
            const decoded = await decodeAudioDataUrl(webmDataUrl);
            const dur = decoded ? Number(decoded.duration.toFixed(3)) : Number(((performance.now() - startedAt) / 1000).toFixed(3));
            setAudioSamples((curr) =>
              curr.map((s) =>
                s.id === saveTargetId
                  ? {
                      ...s,
                      source: 'recorded',
                      audioWebmBase64: webmDataUrl,
                      durationSec: dur,
                    }
                  : s
              )
            );
            setStatusMessage(
              `Recorded ${dur.toFixed(2)}s audio and stored WebM base64 (${formatBytesCompact(webmDataUrl)}) in map data.`
            );
          } catch {
            setStatusMessage('Failed to encode recorded audio to WebM base64.');
          } finally {
            setIsBakingSample(false);
          }
        })();
      };

      recorder.start(100);
      setStatusMessage('Recording audio... press Stop when finished.');
    } catch (err) {
      cleanupRecordingStream();
      setIsRecordingAudio(false);
      setStatusMessage(
        err instanceof Error
          ? `Audio capture permission denied or unavailable: ${err.message}`
          : 'Could not start microphone or custom audio recording.'
      );
    }
  };

  const handleStopAudioRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanupRecordingStream();
      setIsRecordingAudio(false);
    }
  };

  const handleImportAudioFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setIsBakingSample(true);
    setStatusMessage(`Importing "${file.name}" and converting to WebM base64...`);
    try {
      const ctx = getEditorAudioContext();
      const arrBuf = await file.arrayBuffer();
      let decoded: AudioBuffer | null = null;
      if (ctx) {
        try {
          decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        } catch {
          decoded = null;
        }
      }
      let webmDataUrl: string;
      if (decoded) {
        try {
          webmDataUrl = await encodeAudioBufferToWebmDataUrl(decoded);
        } catch {
          webmDataUrl = await blobToWebmDataUrl(file);
        }
      } else {
        webmDataUrl = await blobToWebmDataUrl(file);
        decoded = await decodeAudioDataUrl(webmDataUrl);
      }
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Custom Audio';
      const nextSample: MapAudioSample = {
        id: createSampleId('rec'),
        name: baseName,
        source: 'recorded',
        durationSec: decoded ? Number(decoded.duration.toFixed(3)) : 0,
        audioWebmBase64: webmDataUrl,
        synth: createDefaultSynthParams({
          filterFreq: 12000,
          filterQ: 0.7,
          masterGain: 1,
        }),
      };
      setAudioSamples((curr) => [...curr, nextSample]);
      setSelectedSampleId(nextSample.id);
      setStatusMessage(
        `Imported "${file.name}" (${nextSample.durationSec?.toFixed(2) ?? '0.00'}s · ${formatBytesCompact(webmDataUrl)}) as WebM base64.`
      );
    } catch {
      setStatusMessage(`Could not decode "${file.name}". Try WAV, MP3, OGG, or WebM.`);
    } finally {
      setIsBakingSample(false);
    }
  };

  // ---- MIDI Mode State, Playback Sequencer, Quantized MIDI Input & Song Editing ----
  const activeMidiSong = useMemo<MapMidiSong>(
    () =>
      soundtrack.songs.find((s) => s.id === activeMidiSongId) ??
      soundtrack.songs[0] ??
      createStarterKondoSong(),
    [soundtrack.songs, activeMidiSongId]
  );
  const midiResolvedInstrumentId = useMemo(() => {
    if (activeMidiSong.instruments.some((i) => i.id === activeMidiInstrumentId)) {
      return activeMidiInstrumentId;
    }
    return activeMidiSong.instruments[0]?.id ?? '';
  }, [activeMidiSong.instruments, activeMidiInstrumentId]);

  const [isMidiPlaying, setIsMidiPlaying] = useState(false);
  const [midiPlayheadStep, setMidiPlayheadStep] = useState(0);
  const [midiCursorStep, setMidiCursorStep] = useState(0);
  const [midiMetronomeEnabled, setMidiMetronomeEnabled] = useState(false);
  const [isMidiRecording, setIsMidiRecording] = useState(false);
  const [midiAccessGranted, setMidiAccessGranted] = useState(false);
  const [midiDevices, setMidiDevices] = useState<MidiInputDeviceInfo[]>([]);
  const [selectedMidiDeviceId, setSelectedMidiDeviceId] = useState<string>('__all__');
  const [midiAuditionEnabled, setMidiAuditionEnabled] = useState(true);
  const [lastMidiEventLabel, setLastMidiEventLabel] = useState('');
  const [activePressedMidis, setActivePressedMidis] = useState<number[]>([]);
  const [selectedMidiNoteId, setSelectedMidiNoteId] = useState<string | null>(null);
  const midiSupported =
    typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

  const soundtrackRef = useRef(soundtrack);
  soundtrackRef.current = soundtrack;
  const activeMidiSongRef = useRef(activeMidiSong);
  activeMidiSongRef.current = activeMidiSong;
  const midiResolvedInstrumentIdRef = useRef(midiResolvedInstrumentId);
  midiResolvedInstrumentIdRef.current = midiResolvedInstrumentId;
  const audioSamplesRef = useRef(audioSamples);
  audioSamplesRef.current = audioSamples;
  const isMidiPlayingRef = useRef(isMidiPlaying);
  isMidiPlayingRef.current = isMidiPlaying;
  const isMidiRecordingRef = useRef(isMidiRecording);
  isMidiRecordingRef.current = isMidiRecording;
  const midiAuditionEnabledRef = useRef(midiAuditionEnabled);
  midiAuditionEnabledRef.current = midiAuditionEnabled;
  const midiMetronomeRef = useRef(midiMetronomeEnabled);
  midiMetronomeRef.current = midiMetronomeEnabled;
  const midiPlayheadStepRef = useRef(midiPlayheadStep);
  midiPlayheadStepRef.current = midiPlayheadStep;
  const midiCursorStepRef = useRef(midiCursorStep);
  midiCursorStepRef.current = midiCursorStep;
  const selectedMidiDeviceIdRef = useRef(selectedMidiDeviceId);
  selectedMidiDeviceIdRef.current = selectedMidiDeviceId;

  const midiAccessRef = useRef<MIDIAccess | null>(null);
  const midiAccessRequestedRef = useRef(false);
  const midiSeqTimerRef = useRef<number | null>(null);
  const midiSeqRafRef = useRef<number | null>(null);
  const midiSeqStartCtxTimeRef = useRef(0);
  const midiSeqStartStepOffsetRef = useRef(0);
  const midiSeqScheduledUntilRef = useRef(-0.001);
  const midiSeqMetronomeBeatRef = useRef(-1);

  // Sync live map soundtrack with runtime SoundFX so Test button immediately plays edited songs
  useEffect(() => {
    sfx.setSoundtrack(soundtrack);
  }, [soundtrack]);

  // Seed SNES '85 samples & starter melody when entering MIDI mode if missing
  useEffect(() => {
    if (editorMode !== 'midi') return;
    setAudioSamples((curr) => {
      const merged = mergeSnesStarterSamples(curr);
      return merged.length === curr.length ? curr : merged;
    });
    if (soundtrack.songs.length === 0) {
      const starter = createStarterSoundtrack();
      setSoundtrack(starter);
      setActiveMidiSongId(starter.songs[0].id);
      setActiveMidiInstrumentId(starter.songs[0].instruments[0]?.id ?? '');
    }
  }, [editorMode, soundtrack.songs.length]);

  const stopMidiPlayback = (rewind = false) => {
    if (midiSeqTimerRef.current !== null) {
      window.clearInterval(midiSeqTimerRef.current);
      midiSeqTimerRef.current = null;
    }
    if (midiSeqRafRef.current !== null) {
      window.cancelAnimationFrame(midiSeqRafRef.current);
      midiSeqRafRef.current = null;
    }
    setIsMidiPlaying(false);
    if (rewind) {
      setMidiPlayheadStep(0);
      midiPlayheadStepRef.current = 0;
    }
  };

  useEffect(() => {
    if (editorMode !== 'midi' && isMidiPlayingRef.current) {
      stopMidiPlayback(false);
    }
  }, [editorMode]);

  useEffect(() => {
    return () => {
      if (midiSeqTimerRef.current !== null) window.clearInterval(midiSeqTimerRef.current);
      if (midiSeqRafRef.current !== null) window.cancelAnimationFrame(midiSeqRafRef.current);
      if (midiAccessRef.current) {
        midiAccessRef.current.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
      }
    };
  }, []);

  const commitSoundtrackChange = (
    updater: (cur: MapSoundtrack) => MapSoundtrack,
    pushUndo = true
  ) => {
    setSoundtrack((prev) => {
      const next = updater(prev);
      if (pushUndo && next !== prev) {
        setMidiUndoStack((u) => [...u.slice(-29), cloneSoundtrack(prev)!]);
        setMidiRedoStack([]);
      }
      return next;
    });
  };

  const handleUpdateActiveMidiSong = (
    updater: (cur: MapMidiSong) => MapMidiSong,
    pushUndo = true
  ) => {
    const targetId = activeMidiSongRef.current.id;
    commitSoundtrackChange(
      (st) => ({
        ...st,
        songs: st.songs.map((s) => (s.id === targetId ? updater(s) : s)),
      }),
      pushUndo
    );
  };

  const handleUndoMidi = () => {
    setMidiUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setMidiRedoStack((r) => [...r, cloneSoundtrack(soundtrackRef.current)!]);
      setSoundtrack(previous);
      setStatusMessage('Undid MIDI sheet edit.');
      return u.slice(0, -1);
    });
  };

  const handleRedoMidi = () => {
    setMidiRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setMidiUndoStack((u) => [...u, cloneSoundtrack(soundtrackRef.current)!]);
      setSoundtrack(next);
      setStatusMessage('Redid MIDI sheet edit.');
      return r.slice(0, -1);
    });
  };

  const handleAuditionMidiNote = (
    midi: number,
    instrumentId?: string,
    velocity = 0.88
  ) => {
    const song = activeMidiSongRef.current;
    const inst =
      song.instruments.find((i) => i.id === (instrumentId ?? midiResolvedInstrumentIdRef.current)) ??
      song.instruments[0];
    if (!inst) return;
    const sample = audioSamplesRef.current.find((s) => s.id === inst.sampleId);
    sfx.playSampleNote(
      inst.sampleId,
      midi + (inst.transpose ?? 0),
      velocity * (inst.volume ?? 0.85),
      0.34,
      'music',
      0,
      sample,
      inst.baseMidiNote ?? sample?.baseMidiNote ?? 60,
      true
    );
  };

  const handleAddMidiNote = (
    midi: number,
    step: number,
    durationSteps = 2,
    velocity = 0.88
  ): string => {
    const instId = midiResolvedInstrumentIdRef.current;
    const id = `mn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    handleUpdateActiveMidiSong((cur) => {
      const filtered = cur.notes.filter(
        (n) => !(n.instrumentId === instId && n.midi === midi && Math.abs(n.step - step) < 0.05)
      );
      return {
        ...cur,
        notes: [
          ...filtered,
          { id, instrumentId: instId, midi, step, durationSteps, velocity },
        ],
      };
    });
    setSelectedMidiNoteId(id);
    return id;
  };

  const handleMoveMidiNote = (noteId: string, midi: number, step: number) => {
    handleUpdateActiveMidiSong(
      (cur) => ({
        ...cur,
        notes: cur.notes.map((n) => (n.id === noteId ? { ...n, midi, step } : n)),
      }),
      false
    );
  };

  const handleDeleteMidiNote = (noteId: string) => {
    handleUpdateActiveMidiSong((cur) => ({
      ...cur,
      notes: cur.notes.filter((n) => n.id !== noteId),
    }));
    if (selectedMidiNoteId === noteId) setSelectedMidiNoteId(null);
  };

  const startMidiPlayback = (fromStep = midiPlayheadStepRef.current) => {
    const ctx = sfx.ensureContext();
    if (!ctx) {
      setStatusMessage('Web Audio API unavailable in this browser.');
      return;
    }
    const song = activeMidiSongRef.current;
    const totalSteps = Math.max(16, (song.totalBars || 8) * (song.stepsPerBar || 16));
    const startOffset = fromStep >= totalSteps - 0.1 ? 0 : Math.max(0, fromStep);

    for (const inst of song.instruments) {
      const smp = audioSamplesRef.current.find((s) => s.id === inst.sampleId);
      if (smp) void sfx.preloadSample(smp);
    }

    if (midiSeqTimerRef.current !== null) window.clearInterval(midiSeqTimerRef.current);
    if (midiSeqRafRef.current !== null) window.cancelAnimationFrame(midiSeqRafRef.current);

    midiSeqStartCtxTimeRef.current = ctx.currentTime;
    midiSeqStartStepOffsetRef.current = startOffset;
    midiSeqScheduledUntilRef.current = startOffset - 0.0001;
    midiSeqMetronomeBeatRef.current = Math.floor(startOffset / 4) - 1;
    setIsMidiPlaying(true);

    const scheduleTick = () => {
      const curCtx = sfx.ensureContext();
      const curSong = activeMidiSongRef.current;
      if (!curCtx) return;
      const stepDur = 60 / Math.max(40, curSong.bpm) / 4;
      const stepsTotal = Math.max(16, (curSong.totalBars || 8) * (curSong.stepsPerBar || 16));
      const elapsedSteps = (curCtx.currentTime - midiSeqStartCtxTimeRef.current) / stepDur;
      const rawStep = midiSeqStartStepOffsetRef.current + elapsedSteps;
      const lookaheadSteps = 0.1 / stepDur;
      const windowEnd = curSong.loop ? rawStep + lookaheadSteps : Math.min(stepsTotal, rawStep + lookaheadSteps);

      if (windowEnd > midiSeqScheduledUntilRef.current) {
        const fromLinear = midiSeqScheduledUntilRef.current;
        const startCycle = Math.floor(Math.max(0, fromLinear) / stepsTotal);
        const endCycle = Math.floor(Math.max(0, windowEnd) / stepsTotal);
        const anySolo = curSong.instruments.some((i) => i.solo);
        const instById = new Map<string, MapMidiInstrument>();
        for (const i of curSong.instruments) instById.set(i.id, i);

        for (let cycle = startCycle; cycle <= endCycle; cycle++) {
          const cycleOff = cycle * stepsTotal;
          for (const note of curSong.notes) {
            const lin = cycleOff + note.step;
            if (lin <= fromLinear || lin > windowEnd) continue;
            const inst = instById.get(note.instrumentId);
            if (!inst || inst.muted || (anySolo && !inst.solo)) continue;
            const delaySec = Math.max(0, (lin - rawStep) * stepDur);
            const durSec = Math.max(0.08, (note.durationSteps ?? 2) * stepDur * 1.15);
            const sample = audioSamplesRef.current.find((s) => s.id === inst.sampleId);
            sfx.playSampleNote(
              inst.sampleId,
              note.midi + (inst.transpose ?? 0),
              (note.velocity ?? 0.85) * (inst.volume ?? 0.85),
              durSec,
              'music',
              delaySec,
              sample,
              inst.baseMidiNote ?? sample?.baseMidiNote ?? 60,
              true
            );
          }

          if (midiMetronomeRef.current) {
            for (let bStep = 0; bStep < stepsTotal; bStep += 4) {
              const beatIdx = Math.round((cycleOff + bStep) / 4);
              const lin = cycleOff + bStep;
              if (lin > fromLinear && lin <= windowEnd && beatIdx > midiSeqMetronomeBeatRef.current) {
                midiSeqMetronomeBeatRef.current = beatIdx;
                const delaySec = Math.max(0, (lin - rawStep) * stepDur);
                sfx.playMetronomeClick(bStep % (curSong.stepsPerBar || 16) === 0, delaySec, true);
              }
            }
          }
        }
        midiSeqScheduledUntilRef.current = windowEnd;
      }

      if (!curSong.loop && rawStep >= stepsTotal) {
        stopMidiPlayback(true);
      }
    };

    const rafTick = () => {
      if (!isMidiPlayingRef.current) return;
      const curCtx = sfx.ctx;
      const curSong = activeMidiSongRef.current;
      if (curCtx) {
        const stepDur = 60 / Math.max(40, curSong.bpm) / 4;
        const stepsTotal = Math.max(16, (curSong.totalBars || 8) * (curSong.stepsPerBar || 16));
        const raw =
          midiSeqStartStepOffsetRef.current +
          (curCtx.currentTime - midiSeqStartCtxTimeRef.current) / stepDur;
        const wrapped = curSong.loop ? raw % stepsTotal : Math.min(stepsTotal, raw);
        setMidiPlayheadStep(wrapped);
        midiPlayheadStepRef.current = wrapped;
      }
      midiSeqRafRef.current = window.requestAnimationFrame(rafTick);
    };

    scheduleTick();
    midiSeqTimerRef.current = window.setInterval(scheduleTick, 25);
    midiSeqRafRef.current = window.requestAnimationFrame(rafTick);
  };

  const handleToggleMidiPlay = () => {
    if (isMidiPlaying) {
      stopMidiPlayback(false);
    } else {
      startMidiPlayback(midiPlayheadStepRef.current);
    }
  };

  const bindMidiAccessListeners = (access: MIDIAccess) => {
    const syncDevices = () => {
      const list = listMidiInputDevices(access);
      setMidiDevices(list);
      access.inputs.forEach((input) => {
        input.onmidimessage = (ev) => {
          const devFilter = selectedMidiDeviceIdRef.current;
          if (devFilter && devFilter !== '__all__' && input.id !== devFilter) return;
          if (!ev.data) return;
          const parsed = parseMidiMessageData(ev.data);
          if (parsed.kind === 'noteon') {
            setActivePressedMidis((prev) =>
              prev.includes(parsed.note) ? prev : [...prev, parsed.note]
            );
            setLastMidiEventLabel(
              `${midiToNoteName(parsed.note)} · vel ${Math.round(parsed.velocity * 127)}`
            );
            if (midiAuditionEnabledRef.current) {
              handleAuditionMidiNote(parsed.note, undefined, parsed.velocity);
            }
            if (isMidiRecordingRef.current) {
              const curSong = activeMidiSongRef.current;
              const stepsTotal = Math.max(
                16,
                (curSong.totalBars || 8) * (curSong.stepsPerBar || 16)
              );
              const qSize = Math.max(
                0.5,
                Math.round(getQuantizeStepSize(curSong.quantize) * 2) / 2
              );
              const targetStep = isMidiPlayingRef.current
                ? quantizeStep(midiPlayheadStepRef.current, curSong.quantize, stepsTotal)
                : quantizeStep(midiCursorStepRef.current, curSong.quantize, stepsTotal);
              handleAddMidiNote(parsed.note, targetStep, Math.max(1, Math.round(qSize)), parsed.velocity);
              if (!isMidiPlayingRef.current) {
                const nextCursor = (targetStep + Math.max(1, Math.round(qSize))) % stepsTotal;
                setMidiCursorStep(nextCursor);
                midiCursorStepRef.current = nextCursor;
              }
            }
          } else if (parsed.kind === 'noteoff') {
            setActivePressedMidis((prev) => prev.filter((n) => n !== parsed.note));
          }
        };
      });
    };

    syncDevices();
    access.onstatechange = syncDevices;
  };

  const handleConnectMidiDevices = async () => {
    const access = await requestWebMidiAccess();
    if (!access) {
      setStatusMessage(
        'Web MIDI access unavailable or denied. You can still use the on-screen piano or QWERTY keys.'
      );
      return;
    }
    midiAccessRef.current = access;
    setMidiAccessGranted(true);
    bindMidiAccessListeners(access);
    const count = listMidiInputDevices(access).length;
    setStatusMessage(
      count > 0
        ? `Connected ${count} MIDI input device${count === 1 ? '' : 's'}.`
        : 'MIDI ready — plug in a USB MIDI keyboard or use on-screen keys.'
    );
  };

  // Probe Web MIDI only when entering MIDI Mode (never on startup)
  useEffect(() => {
    if (editorMode !== 'midi') return;
    if (midiAccessRequestedRef.current || !midiSupported) return;
    midiAccessRequestedRef.current = true;
    void handleConnectMidiDevices();
  }, [editorMode, midiSupported]);

  // QWERTY piano & spacebar transport inside MIDI mode
  useEffect(() => {
    if (editorMode !== 'midi') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === ' ') {
        e.preventDefault();
        if (isMidiPlayingRef.current) stopMidiPlayback(false);
        else startMidiPlayback(midiPlayheadStepRef.current);
        return;
      }
      const midi = QWERTY_KEY_TO_MIDI[e.key.toLowerCase()];
      if (midi !== undefined) {
        setActivePressedMidis((prev) => (prev.includes(midi) ? prev : [...prev, midi]));
        setLastMidiEventLabel(`${midiToNoteName(midi)} (Key)`);
        if (midiAuditionEnabledRef.current) {
          handleAuditionMidiNote(midi, undefined, 0.9);
        }
        if (isMidiRecordingRef.current) {
          const curSong = activeMidiSongRef.current;
          const stepsTotal = Math.max(
            16,
            (curSong.totalBars || 8) * (curSong.stepsPerBar || 16)
          );
          const qSize = Math.max(1, Math.round(getQuantizeStepSize(curSong.quantize)));
          const targetStep = isMidiPlayingRef.current
            ? quantizeStep(midiPlayheadStepRef.current, curSong.quantize, stepsTotal)
            : quantizeStep(midiCursorStepRef.current, curSong.quantize, stepsTotal);
          handleAddMidiNote(midi, targetStep, qSize, 0.9);
          if (!isMidiPlayingRef.current) {
            const nextCur = (targetStep + qSize) % stepsTotal;
            setMidiCursorStep(nextCur);
            midiCursorStepRef.current = nextCur;
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const midi = QWERTY_KEY_TO_MIDI[e.key.toLowerCase()];
      if (midi !== undefined) {
        setActivePressedMidis((prev) => prev.filter((n) => n !== midi));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [editorMode]);

  // ── Frame Mode (Godot AnimationPlayer Timeline) ───────────────────────────
  const activeFrameAnimation = useMemo<MapFrameAnimation | null>(() => {
    if (frameAnimations.animations.length === 0) return null;
    return (
      frameAnimations.animations.find((a) => a.id === selectedFrameAnimationId) ??
      frameAnimations.animations[0] ??
      null
    );
  }, [frameAnimations, selectedFrameAnimationId]);

  const frameAnimationsRef = useRef(frameAnimations);
  frameAnimationsRef.current = frameAnimations;
  const activeFrameAnimationRef = useRef(activeFrameAnimation);
  activeFrameAnimationRef.current = activeFrameAnimation;
  const isFramePlayingRef = useRef(isFramePlaying);
  isFramePlayingRef.current = isFramePlaying;
  const framePlayDirectionRef = useRef(framePlayDirection);
  framePlayDirectionRef.current = framePlayDirection;
  const framePlayheadSecRef = useRef(framePlayheadSec);
  framePlayheadSecRef.current = framePlayheadSec;
  const framePlaybackSpeedRef = useRef(framePlaybackSpeed);
  framePlaybackSpeedRef.current = framePlaybackSpeed;

  const pushFrameUndoSnapshot = () => {
    const snap = cloneFrameAnimationLibrary(frameAnimationsRef.current);
    if (!snap) return;
    setFrameUndoStack((u) => [...u.slice(-29), snap]);
    setFrameRedoStack([]);
  };

  const commitFrameChange = (
    updater: (cur: MapFrameAnimationLibrary) => MapFrameAnimationLibrary,
    pushUndo = true
  ) => {
    setFrameAnimations((prev) => {
      const next = updater(prev);
      if (pushUndo && next !== prev) {
        const snap = cloneFrameAnimationLibrary(prev);
        if (snap) {
          setFrameUndoStack((u) => [...u.slice(-29), snap]);
          setFrameRedoStack([]);
        }
      }
      return next;
    });
  };

  const handleUndoFrame = () => {
    setFrameUndoStack((u) => {
      if (u.length === 0) return u;
      const prevLib = u[u.length - 1];
      const curSnap = cloneFrameAnimationLibrary(frameAnimationsRef.current);
      if (curSnap) setFrameRedoStack((r) => [...r, curSnap]);
      setFrameAnimations(prevLib);
      setStatusMessage('Undid Frame timeline edit.');
      return u.slice(0, -1);
    });
  };

  const handleRedoFrame = () => {
    setFrameRedoStack((r) => {
      if (r.length === 0) return r;
      const nextLib = r[r.length - 1];
      const curSnap = cloneFrameAnimationLibrary(frameAnimationsRef.current);
      if (curSnap) setFrameUndoStack((u) => [...u, curSnap]);
      setFrameAnimations(nextLib);
      setStatusMessage('Redid Frame timeline edit.');
      return r.slice(0, -1);
    });
  };

  const triggerFrameAudioKey = (audioKey: string) => {
    if (!audioKey) return;
    if (audioKey.startsWith('sample:')) {
      const sampleId = audioKey.slice('sample:'.length);
      const sample = audioSamplesRef.current.find((s) => s.id === sampleId);
      if (sample) {
        void sfx.playSample(sample.id, 0.9);
      }
      return;
    }
    if (audioKey === 'melee') sfx.melee();
    else if (audioKey === 'bow') sfx.bow();
    else if (audioKey === 'spellBolt') sfx.spellBolt();
    else if (audioKey === 'impact') sfx.impact();
    else if (audioKey === 'tower') sfx.tower();
    else if (audioKey === 'gold') sfx.gold();
    else if (audioKey === 'levelUp') sfx.levelUp();
    else if (audioKey.startsWith('skill:')) {
      const slot = audioKey.slice('skill:'.length) as 'Q' | 'W' | 'E' | 'R';
      sfx.skill(slot);
    }
  };

  useEffect(() => {
    if (editorMode !== 'frame' && isFramePlayingRef.current) {
      setIsFramePlaying(false);
    }
  }, [editorMode]);

  useEffect(() => {
    if (!isFramePlaying || editorMode !== 'frame') return;
    let rafId = 0;
    let lastTs = performance.now();
    let pingPongDir: 1 | -1 = framePlayDirectionRef.current;

    const tick = (now: number) => {
      const anim = activeFrameAnimationRef.current;
      if (!anim) {
        setIsFramePlaying(false);
        return;
      }
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000)) * framePlaybackSpeedRef.current;
      lastTs = now;
      const dur = Math.max(0.05, anim.duration);
      const prevT = framePlayheadSecRef.current;
      let nextT = prevT + dt * pingPongDir;

      if (anim.loopMode === 'none') {
        if (nextT >= dur) {
          nextT = dur;
          setFramePlayheadSec(nextT);
          framePlayheadSecRef.current = nextT;
          setIsFramePlaying(false);
          return;
        }
        if (nextT <= 0) {
          nextT = 0;
          setFramePlayheadSec(nextT);
          framePlayheadSecRef.current = nextT;
          setIsFramePlaying(false);
          return;
        }
      } else if (anim.loopMode === 'pingpong') {
        if (nextT >= dur) {
          nextT = dur - (nextT - dur);
          pingPongDir = -1;
        } else if (nextT <= 0) {
          nextT = -nextT;
          pingPongDir = 1;
        }
        nextT = Math.max(0, Math.min(dur, nextT));
      } else {
        nextT = resolveLoopTime(nextT, dur, 'linear');
      }

      const events = collectTriggeredAudioEvents(anim, prevT, nextT);
      for (const ev of events) {
        triggerFrameAudioKey(ev);
      }

      framePlayheadSecRef.current = nextT;
      setFramePlayheadSec(nextT);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isFramePlaying, editorMode]);

  const handleSelectFrameAnimation = (animId: string) => {
    setIsFramePlaying(false);
    setSelectedFrameAnimationId(animId);
    setFrameAnimations((prev) => ({ ...prev, activeAnimationId: animId }));
    const found = frameAnimationsRef.current.animations.find((a) => a.id === animId);
    setFramePlayheadSec(0);
    framePlayheadSecRef.current = 0;
    setSelectedFrameTrackId(found?.tracks[0]?.id ?? null);
    setSelectedFrameKeyframeId(found?.tracks[0]?.keyframes[0]?.id ?? null);
  };

  const handleCreateFrameAnimation = () => {
    const newId = createFrameId('anim');
    const spriteKey = activeFrameAnimation?.unitId || selectedImageSpriteKey || 'hero_heracles_blue_1';
    const created: MapFrameAnimation = {
      id: newId,
      name: `Animation ${frameAnimations.animations.length + 1}`,
      unitId: spriteKey,
      duration: 1.0,
      step: 0.05,
      fps: 20,
      loopMode: 'linear',
      autoplay: false,
      tracks: [
        {
          id: createFrameId('tr'),
          name: 'Body:sprite',
          property: 'sprite',
          updateMode: 'discrete',
          enabled: true,
          keyframes: [{ id: createFrameId('kf'), time: 0, value: spriteKey, transition: 0 }],
        },
        {
          id: createFrameId('tr'),
          name: 'Transform:offset_y',
          property: 'offsetY',
          updateMode: 'continuous',
          enabled: true,
          keyframes: [
            { id: createFrameId('kf'), time: 0, value: 0, transition: -2 },
            { id: createFrameId('kf'), time: 0.5, value: -2, transition: -2 },
            { id: createFrameId('kf'), time: 1.0, value: 0, transition: 1 },
          ],
        },
      ],
    };
    commitFrameChange((lib) => ({
      activeAnimationId: created.id,
      animations: [...lib.animations, created],
    }));
    setSelectedFrameAnimationId(created.id);
    setSelectedFrameTrackId(created.tracks[0].id);
    setSelectedFrameKeyframeId(created.tracks[0].keyframes[0].id);
    setFramePlayheadSec(0);
    setStatusMessage(`Created animation "${created.name}".`);
  };

  const handleDuplicateFrameAnimation = (animId: string) => {
    const src = frameAnimationsRef.current.animations.find((a) => a.id === animId);
    if (!src) return;
    const copy = cloneFrameAnimation(src);
    copy.id = createFrameId('anim');
    copy.name = `${src.name} Copy`;
    copy.tracks = copy.tracks.map((tr) => ({
      ...tr,
      id: createFrameId('tr'),
      keyframes: tr.keyframes.map((kf) => ({ ...kf, id: createFrameId('kf') })),
    }));
    commitFrameChange((lib) => ({
      activeAnimationId: copy.id,
      animations: [...lib.animations, copy],
    }));
    setSelectedFrameAnimationId(copy.id);
    setSelectedFrameTrackId(copy.tracks[0]?.id ?? null);
    setSelectedFrameKeyframeId(copy.tracks[0]?.keyframes[0]?.id ?? null);
    setStatusMessage(`Duplicated "${src.name}".`);
  };

  const handleDeleteFrameAnimation = (animId: string) => {
    if (frameAnimationsRef.current.animations.length <= 1) return;
    const target = frameAnimationsRef.current.animations.find((a) => a.id === animId);
    commitFrameChange((lib) => {
      const nextAnims = lib.animations.filter((a) => a.id !== animId);
      const nextActive = lib.activeAnimationId === animId ? nextAnims[0]?.id : lib.activeAnimationId;
      return { activeAnimationId: nextActive, animations: nextAnims };
    });
    if (selectedFrameAnimationId === animId) {
      const fallback = frameAnimationsRef.current.animations.find((a) => a.id !== animId);
      setSelectedFrameAnimationId(fallback?.id ?? '');
      setSelectedFrameTrackId(fallback?.tracks[0]?.id ?? null);
      setSelectedFrameKeyframeId(fallback?.tracks[0]?.keyframes[0]?.id ?? null);
    }
    if (target) setStatusMessage(`Deleted animation "${target.name}".`);
  };

  const handleRestoreBuiltinIdleAttack = () => {
    const builtins = createBuiltinIdleAndAttackAnimations();
    commitFrameChange((lib) => {
      const existingIds = new Set(lib.animations.map((a) => a.id));
      const merged = [...lib.animations];
      for (const b of builtins) {
        if (!existingIds.has(b.id)) merged.push(b);
      }
      return { ...lib, animations: merged };
    });
    setStatusMessage('Loaded built-in game Idle & Attack animations.');
  };

  const handleUpdateFrameAnimationMeta = (
    animId: string,
    patch: Partial<Pick<MapFrameAnimation, 'name' | 'unitId' | 'duration' | 'step' | 'fps' | 'loopMode' | 'autoplay'>>
  ) => {
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((anim) => {
        if (anim.id !== animId) return anim;
        const nextDur = patch.duration !== undefined ? Math.max(0.1, patch.duration) : anim.duration;
        return {
          ...anim,
          ...patch,
          duration: nextDur,
          tracks: anim.tracks.map((tr) => ({
            ...tr,
            keyframes: tr.keyframes.map((kf) => ({
              ...kf,
              time: Math.min(nextDur, kf.time),
            })),
          })),
        };
      }),
    }));
    if (patch.duration !== undefined && framePlayheadSec > patch.duration) {
      setFramePlayheadSec(patch.duration);
    }
  };

  const handleAddFrameTrack = (property: FrameTrackProperty) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    const meta = FRAME_TRACK_PROPERTY_META[property];
    const defaultVal =
      property === 'sprite' ? anim.unitId || meta.defaultValue : meta.defaultValue;
    const newTrack: FrameAnimationTrack = {
      id: createFrameId('tr'),
      name: meta.defaultTrackName,
      property,
      updateMode: meta.defaultUpdateMode,
      enabled: true,
      keyframes: [
        {
          id: createFrameId('kf'),
          time: snapFrameTime(framePlayheadSecRef.current, anim.step, frameSnapEnabled, anim.duration),
          value: defaultVal,
          transition: meta.defaultUpdateMode === 'discrete' ? 0 : 1,
        },
      ],
    };
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id ? { ...a, tracks: [...a.tracks, newTrack] } : a
      ),
    }));
    setSelectedFrameTrackId(newTrack.id);
    setSelectedFrameKeyframeId(newTrack.keyframes[0].id);
    setStatusMessage(`Added track "${newTrack.name}".`);
  };

  const handleDeleteFrameTrack = (trackId: string) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    const removed = anim.tracks.find((t) => t.id === trackId);
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id ? { ...a, tracks: a.tracks.filter((t) => t.id !== trackId) } : a
      ),
    }));
    if (selectedFrameTrackId === trackId) {
      const nextTrack = anim.tracks.find((t) => t.id !== trackId) ?? null;
      setSelectedFrameTrackId(nextTrack?.id ?? null);
      setSelectedFrameKeyframeId(nextTrack?.keyframes[0]?.id ?? null);
    }
    if (removed) setStatusMessage(`Removed track "${removed.name}".`);
  };

  const handleToggleFrameTrackMute = (trackId: string) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) => (t.id === trackId ? { ...t, muted: !t.muted } : t)),
            }
          : a
      ),
    }));
  };

  const handleToggleFrameTrackUpdateMode = (trackId: string) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? { ...t, updateMode: t.updateMode === 'discrete' ? 'continuous' : 'discrete' }
                  : t
              ),
            }
          : a
      ),
    }));
  };

  const handleInsertFrameKeyframeAt = (
    trackId: string,
    timeSec: number,
    explicitValue?: number | string
  ): string | null => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return null;
    const track = anim.tracks.find((t) => t.id === trackId);
    if (!track) return null;
    const snapped = normalizeFrameTime(timeSec, anim.duration);
    const meta = FRAME_TRACK_PROPERTY_META[track.property];
    const evalVal =
      explicitValue !== undefined
        ? explicitValue
        : evaluateTrackValue(track, snapped, anim.duration, anim.loopMode) ??
          (track.property === 'sprite' ? anim.unitId || meta.defaultValue : meta.defaultValue);
    const roundedVal =
      typeof evalVal === 'number' ? Math.round(evalVal * 1000) / 1000 : evalVal;
    const newKf: FrameKeyframe = {
      id: createFrameId('kf'),
      time: snapped,
      value: roundedVal,
      transition: track.updateMode === 'discrete' ? 0 : 1,
    };
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? { ...t, keyframes: sortTrackKeyframes([...t.keyframes, newKf]) }
                  : t
              ),
            }
          : a
      ),
    }));
    setSelectedFrameTrackId(trackId);
    setSelectedFrameKeyframeId(newKf.id);
    return newKf.id;
  };

  const handleInsertFrameSpriteSequence = (
    trackId: string,
    startTimeSec: number,
    spriteKeys: string[]
  ) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim || spriteKeys.length === 0) return;
    const track = anim.tracks.find((t) => t.id === trackId);
    if (!track || track.property !== 'sprite') return;
    const step = Math.max(0.02, anim.step || 0.08);
    const neededDuration = Math.max(
      anim.duration,
      Number((startTimeSec + (spriteKeys.length - 1) * step + 0.02).toFixed(2))
    );
    const inserted: FrameKeyframe[] = spriteKeys.map((spriteKey, index) => ({
      id: createFrameId('kf'),
      time: normalizeFrameTime(startTimeSec + index * step, neededDuration),
      value: spriteKey,
      transition: 0,
    }));
    const insertedTimes = new Set(inserted.map((k) => k.time));
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              duration: neededDuration,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? {
                      ...t,
                      keyframes: sortTrackKeyframes([
                        ...t.keyframes.filter(
                          (k) => !insertedTimes.has(normalizeFrameTime(k.time, neededDuration))
                        ),
                        ...inserted,
                      ]),
                    }
                  : t
              ),
            }
          : a
      ),
    }));
    setSelectedFrameTrackId(trackId);
    setSelectedFrameKeyframeId(inserted[0].id);
    setStatusMessage(
      `Inserted ${inserted.length}-frame sprite sequence on "${track.name}" starting at ${startTimeSec.toFixed(2)}s.`
    );
  };

  const handleMoveFrameKeyframe = (
    trackId: string,
    keyframeId: string,
    nextTimeSec: number,
    commitUndo = false
  ) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    const clamped = normalizeFrameTime(nextTimeSec, anim.duration);
    commitFrameChange(
      (lib) => ({
        ...lib,
        animations: lib.animations.map((a) =>
          a.id === anim.id
            ? {
                ...a,
                tracks: a.tracks.map((t) =>
                  t.id === trackId
                    ? {
                        ...t,
                        keyframes: sortTrackKeyframes(
                          t.keyframes.map((k) => (k.id === keyframeId ? { ...k, time: clamped } : k))
                        ),
                      }
                    : t
                ),
              }
            : a
        ),
      }),
      commitUndo
    );
  };

  const handleUpdateFrameKeyframe = (
    trackId: string,
    keyframeId: string,
    patch: Partial<Pick<FrameKeyframe, 'time' | 'value' | 'transition'>>
  ) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? {
                      ...t,
                      keyframes: sortTrackKeyframes(
                        t.keyframes.map((k) =>
                          k.id === keyframeId
                            ? {
                                ...k,
                                ...patch,
                                time:
                                  patch.time !== undefined
                                    ? normalizeFrameTime(patch.time, anim.duration)
                                    : k.time,
                              }
                            : k
                        )
                      ),
                    }
                  : t
              ),
            }
          : a
      ),
    }));
  };

  const handleDuplicateFrameKeyframe = (trackId: string, keyframeId: string) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    const track = anim.tracks.find((t) => t.id === trackId);
    const kf = track?.keyframes.find((k) => k.id === keyframeId);
    if (!kf) return;
    const nextTime = normalizeFrameTime(
      kf.time + Math.max(0.02, anim.step || 0.05),
      anim.duration
    );
    const copy: FrameKeyframe = {
      ...kf,
      id: createFrameId('kf'),
      time: nextTime,
    };
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? { ...t, keyframes: sortTrackKeyframes([...t.keyframes, copy]) }
                  : t
              ),
            }
          : a
      ),
    }));
    setSelectedFrameKeyframeId(copy.id);
  };

  const handleDeleteFrameKeyframe = (trackId: string, keyframeId: string) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? { ...t, keyframes: t.keyframes.filter((k) => k.id !== keyframeId) }
                  : t
              ),
            }
          : a
      ),
    }));
    if (selectedFrameKeyframeId === keyframeId) {
      setSelectedFrameKeyframeId(null);
    }
  };

  const handleApplyEasingToFrameTrack = (trackId: string, transition: number) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    commitFrameChange((lib) => ({
      ...lib,
      animations: lib.animations.map((a) =>
        a.id === anim.id
          ? {
              ...a,
              tracks: a.tracks.map((t) =>
                t.id === trackId
                  ? {
                      ...t,
                      keyframes: t.keyframes.map((k) => ({ ...k, transition })),
                    }
                  : t
              ),
            }
          : a
      ),
    }));
    setStatusMessage(`Applied easing c=${transition.toFixed(2)} across track.`);
  };

  const handleCommitFrameStageOffset = (
    offsetX: number,
    offsetY: number,
    commitUndo = false
  ) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    const t = snapFrameTime(
      framePlayheadSecRef.current,
      anim.step,
      frameSnapEnabled,
      anim.duration
    );
    commitFrameChange(
      (lib) => ({
        ...lib,
        animations: lib.animations.map((a) => {
          if (a.id !== anim.id) return a;
          const nextTracks = [...a.tracks];
          const upsertOffset = (prop: 'offsetX' | 'offsetY', name: string, val: number) => {
            let idx = nextTracks.findIndex((tr) => tr.property === prop);
            if (idx === -1) {
              const created: FrameAnimationTrack = {
                id: createFrameId('tr'),
                name,
                property: prop,
                updateMode: 'continuous',
                enabled: true,
                keyframes: [{ id: createFrameId('kf'), time: t, value: val, transition: 1 }],
              };
              nextTracks.push(created);
              return;
            }
            const tr = nextTracks[idx];
            const nearIdx = tr.keyframes.findIndex((k) => Math.abs(k.time - t) < 0.015);
            const nextKfs =
              nearIdx >= 0
                ? tr.keyframes.map((k, i) => (i === nearIdx ? { ...k, value: val } : k))
                : sortTrackKeyframes([
                    ...tr.keyframes,
                    { id: createFrameId('kf'), time: t, value: val, transition: 1 },
                  ]);
            nextTracks[idx] = { ...tr, keyframes: nextKfs };
          };
          upsertOffset('offsetX', 'Transform:offset_x', offsetX);
          upsertOffset('offsetY', 'Transform:offset_y', offsetY);
          return { ...a, tracks: nextTracks };
        }),
      }),
      commitUndo
    );
  };

  const handleToggleFramePlay = (direction: 1 | -1 = 1) => {
    const anim = activeFrameAnimationRef.current;
    if (!anim) return;
    if (isFramePlayingRef.current && framePlayDirectionRef.current === direction) {
      setIsFramePlaying(false);
      return;
    }
    if (anim.loopMode === 'none') {
      if (direction === 1 && framePlayheadSecRef.current >= anim.duration - 0.005) {
        setFramePlayheadSec(0);
        framePlayheadSecRef.current = 0;
      } else if (direction === -1 && framePlayheadSecRef.current <= 0.005) {
        setFramePlayheadSec(anim.duration);
        framePlayheadSecRef.current = anim.duration;
      }
    }
    setFramePlayDirection(direction);
    setIsFramePlaying(true);
  };

  const handleStopFrame = () => {
    setIsFramePlaying(false);
    setFramePlayheadSec(0);
    framePlayheadSecRef.current = 0;
  };

  const handleQuantizeAllMidiNotes = () => {
    handleUpdateActiveMidiSong((cur) => {
      const totalSteps = Math.max(16, (cur.totalBars || 8) * (cur.stepsPerBar || 16));
      return {
        ...cur,
        notes: cur.notes.map((n) => ({
          ...n,
          step: quantizeStep(n.step, cur.quantize, totalSteps),
        })),
      };
    });
    setStatusMessage(`Quantized all notes in "${activeMidiSong.name}" to ${activeMidiSong.quantize}.`);
  };

  const handleTransposeMidiSong = (semitones: number) => {
    handleUpdateActiveMidiSong((cur) => ({
      ...cur,
      notes: cur.notes.map((n) => ({
        ...n,
        midi: Math.max(36, Math.min(96, n.midi + semitones)),
      })),
    }));
    setStatusMessage(`Transposed "${activeMidiSong.name}" by ${semitones > 0 ? `+${semitones}` : semitones} st.`);
  };

  const handleGenerateMidiSong = (style: ProceduralSongStyle) => {
    handleUpdateActiveMidiSong((cur) => generateProceduralMidiSong(style, cur));
    setStatusMessage(`Generated ${style} composition on "${activeMidiSong.name}".`);
  };

  const handleLoadSnesSamplePack = () => {
    setAudioSamples((curr) => mergeSnesStarterSamples(curr));
    setStatusMessage("SNES '85 sample kit loaded and available for MIDI instruments.");
  };

  const handleLoadStarterKondoSong = () => {
    const starter = createStarterKondoSong();
    const copy: MapMidiSong = {
      ...starter,
      id: `song_${Date.now().toString(36)}`,
    };
    setAudioSamples((curr) => mergeSnesStarterSamples(curr));
    commitSoundtrackChange((st) => ({
      ...st,
      activeSongId: copy.id,
      songs: [...st.songs, copy],
    }));
    setActiveMidiSongId(copy.id);
    setActiveMidiInstrumentId(copy.instruments[0]?.id ?? '');
    setStatusMessage(`Added "${copy.name}" inspired by Koji Kondo SNES/85 style.`);
  };

  const renderPaletteButton = (item: PaletteItem) => {
    const thumb = tileSpriteUrls[item.id];
    const selected =
      selectedLayerKey === 'lane'
        ? item.paletteKind === 'terrain'
          ? layerSettings.path.sprites.includes(item.id)
          : activePathScatter.unitTypes.includes(item.id)
        : selectedBrushId === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => canvasActions.selectPaletteItem(item)}
        aria-pressed={selected}
        title={`${item.label} — ${item.kindHint}`}
        className={`rpg-btn p-1 flex flex-col items-center gap-1 text-center ${
          selected ? 'rpg-btn-active' : ''
        }`}
      >
        <span className="rpg-well w-8 h-8 flex items-center justify-center overflow-hidden">
          {thumb && (
            <img
              src={thumb}
              alt={item.label}
              className="pixel-img max-w-[26px] max-h-[26px] object-contain"
            />
          )}
        </span>
        <span className="text-[8px] leading-tight line-clamp-2 w-full">{item.label}</span>
      </button>
    );
  };

  const toolItems =
    editorMode === 'image'
      ? [
          { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
          { id: 'brush' as const, label: 'Draw', icon: <Paintbrush size={16} /> },
          { id: 'fill' as const, label: 'Fill', icon: <PaintBucket size={16} /> },
          { id: 'eraser' as const, label: 'Erase', icon: <Eraser size={16} /> },
        ]
      : editorMode === 'atlas'
        ? [
            { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
            { id: 'eraser' as const, label: 'Remove', icon: <Eraser size={16} /> },
          ]
        : editorMode === 'frame'
          ? [
              { id: 'select' as const, label: 'Select / Scrub', icon: <MousePointer2 size={16} /> },
              { id: 'add' as const, label: 'Insert Keyframe', icon: <Plus size={16} /> },
              { id: 'eraser' as const, label: 'Erase Keyframe', icon: <Eraser size={16} /> },
            ]
        : editorMode === 'tiles'
          ? [
              { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
              { id: 'brush' as const, label: 'Paint', icon: <Paintbrush size={16} /> },
              { id: 'fill' as const, label: 'Fill', icon: <PaintBucket size={16} /> },
              { id: 'eraser' as const, label: 'Erase', icon: <Eraser size={16} /> },
            ]
          : editorMode === 'paths'
            ? [
                { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
                { id: 'addPoint' as const, label: 'Add point', icon: <Plus size={16} /> },
                { id: 'erasePath' as const, label: 'Erase path', icon: <Eraser size={16} /> },
                { id: 'erasePoint' as const, label: 'Erase point', icon: <X size={16} /> },
              ]
            : editorMode === 'actions'
              ? [{ id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> }]
              : editorMode === 'sample'
                ? [{ id: 'select' as const, label: 'Audio Lab', icon: <AudioLines size={16} /> }]
                : editorMode === 'midi'
                  ? [
                      { id: 'brush' as const, label: 'Stamp Note', icon: <Music size={16} /> },
                      { id: 'select' as const, label: 'Select / Move Note', icon: <MousePointer2 size={16} /> },
                      { id: 'eraser' as const, label: 'Erase Note', icon: <Eraser size={16} /> },
                    ]
                  : editorMode === 'ui'
                    ? [
                        { id: 'select' as const, label: 'Select & Move', icon: <MousePointer2 size={16} /> },
                        { id: 'add' as const, label: 'New Connection', icon: <Link2 size={16} /> },
                        { id: 'eraser' as const, label: 'Delete', icon: <Eraser size={16} /> },
                      ]
                    : editorMode === 'script'
                      ? [{ id: 'select' as const, label: 'Code Editor', icon: <Code2 size={16} /> }]
                      : [
                          { id: 'select' as const, label: 'Select', icon: <MousePointer2 size={16} /> },
                          { id: 'add' as const, label: 'Add', icon: <Plus size={16} /> },
                          { id: 'eraser' as const, label: 'Erase', icon: <Eraser size={16} /> },
                        ];

  const objectEditorItem =
    allEditorPaletteItems.find((item) => item.id === objectEditorItemId) ?? PROP_ITEMS[0];
  const canRemoveSelectedUnit =
    (unitTab === 'heroes' ||
      unitTab === 'minions' ||
      unitTab === 'neutrals' ||
      unitTab === 'buildings') &&
    visibleUnitItems.some((item) => item.id === selectedBrushId);
  const hasRemovedBuiltInUnits = removedPaletteUnitIds.length > 0;

  const objectLayerCounts = useMemo<Record<ObjectLayerKey, number>>(() => {
    let propsCount = snapshot.placedItems.filter((p) => p.paletteKind === 'prop').length;
    const removedStructures = snapshot.removedStructureIds ?? [];
    let coreStructuresCount = 0;
    for (const team of ['blue', 'red'] as const) {
      if (!baseMap.buildings.fountains[team].deleted && !removedStructures.includes(`fountain-${team}`)) {
        coreStructuresCount++;
      }
      if (!baseMap.buildings.forges[team].deleted && !removedStructures.includes(`forge-${team}`)) {
        coreStructuresCount++;
      }
      if (!baseMap.buildings.towers[team].deleted && !removedStructures.includes(`tower-${team}`)) {
        coreStructuresCount++;
      }
    }
    let builtInBuildings =
      baseMap.buildings.landmarks.length - snapshot.removedBuildingIndices.length + coreStructuresCount;
    (baseMap.obstacles ?? []).forEach((obs, idx) => {
      if (snapshot.removedObstacleIndices.includes(idx)) return;
      if (
        obs.kind === 'goldMine' ||
        obs.kind.startsWith('building') ||
        obs.kind === 'forgeBuilding'
      ) {
        builtInBuildings++;
      } else {
        propsCount++;
      }
    });
    const heroesCount =
      snapshot.placedItems.filter((p) => p.paletteKind === 'hero').length +
      proceduralObjects.filter(
        (p) => activeUnitItems.find((u) => u.id === p.itemId)?.paletteKind === 'hero'
      ).length;
    const minionsCount =
      snapshot.placedItems.filter((p) => p.paletteKind === 'minion').length +
      proceduralObjects.filter(
        (p) => activeUnitItems.find((u) => u.id === p.itemId)?.paletteKind === 'minion'
      ).length;
    const neutralsCount =
      baseMap.camps.length -
      snapshot.removedCampIds.length +
      snapshot.placedItems.filter((p) => p.paletteKind === 'neutral').length +
      proceduralObjects.filter(
        (p) => activeUnitItems.find((u) => u.id === p.itemId)?.paletteKind === 'neutral'
      ).length;
    const buildingsCount =
      builtInBuildings +
      snapshot.placedItems.filter((p) => p.paletteKind === 'building').length +
      proceduralObjects.filter(
        (p) => activeUnitItems.find((u) => u.id === p.itemId)?.paletteKind === 'building'
      ).length;
    return {
      props: propsCount,
      debris: effectiveDebrisByTile.size,
      heroes: heroesCount,
      minions: minionsCount,
      neutrals: neutralsCount,
      buildings: buildingsCount,
    };
  }, [baseMap, snapshot, effectiveDebrisByTile, proceduralObjects, activeUnitItems]);

  const canUndo =
    editorMode === 'script'
      ? scriptHistoryStatus.canUndo
      : editorMode === 'ui'
        ? uiUndoStack.length > 0
        : editorMode === 'midi'
          ? midiUndoStack.length > 0
          : editorMode === 'frame'
            ? frameUndoStack.length > 0
            : editorMode === 'image'
              ? imageUndoStack.length > 0
              : editorMode === 'atlas'
                ? atlasUndoStack.length > 0
                : undoStack.length > 0;
  const canRedo =
    editorMode === 'script'
      ? scriptHistoryStatus.canRedo
      : editorMode === 'ui'
        ? uiRedoStack.length > 0
        : editorMode === 'midi'
          ? midiRedoStack.length > 0
          : editorMode === 'frame'
            ? frameRedoStack.length > 0
            : editorMode === 'image'
              ? imageRedoStack.length > 0
              : editorMode === 'atlas'
                ? atlasRedoStack.length > 0
                : redoStack.length > 0;

  const downloadBlobFile = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleOpenScriptFile = (path: string) => {
    const clean = normalizeProjectPath(path);
    if (!clean || !scriptStore.hasFile(clean)) return;
    if (!editGame && !clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
      setStatusMessage('Enable "Edit Game" in Game Settings to open game source files.');
      return;
    }
    setOpenScriptTabs((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setActiveScriptPath(clean);
    setStatusMessage(`Opened "${clean}".`);
  };

  const resolveScriptPathForUiScreen = (screen: UiScreenNodeDef): string | null => {
    const baseName = screen.componentName.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const aliases: Record<string, string> = {
      'GameEditorMenu.tsx': 'src/components/gameEditor/editor/index.tsx',
      'MapEditorMenu.tsx': 'src/components/gameEditor/editor/index.tsx',
      'EditorPanelModal.tsx': 'src/components/gameEditor/editor/EditorPanelModal.tsx',
    };
    const mapped = aliases[baseName] ?? baseName;
    const normalizedCandidate = normalizeProjectPath(mapped);
    if (normalizedCandidate && scriptStore.hasFile(normalizedCandidate)) {
      return normalizedCandidate;
    }
    const allPaths = scriptStore.getEditablePaths();
    if (normalizedCandidate) {
      const lower = normalizedCandidate.toLowerCase();
      const suffix = `/${lower}`;
      const matched = allPaths.find(
        (p) => p.toLowerCase() === lower || p.toLowerCase().endsWith(suffix)
      );
      if (matched) return matched;
    }
    if (getUiScreenScope(screen) === 'map' && scriptStore.hasFile(MAP_UI_SCRIPT_PATH)) {
      return MAP_UI_SCRIPT_PATH;
    }
    return null;
  };

  const handleOpenUiScreenFileInScript = (screen: UiScreenNodeDef) => {
    const targetPath = resolveScriptPathForUiScreen(screen);
    if (!targetPath) {
      setStatusMessage(`No matching script file found for "${screen.componentName}".`);
      return;
    }
    setOpenScriptTabs((prev) => (prev.includes(targetPath) ? prev : [...prev, targetPath]));
    setActiveScriptPath(targetPath);
    setEditorMode('script');
    setStatusMessage(`Opened "${targetPath}" in Script mode.`);
    window.requestAnimationFrame(() => codeMirrorRef.current?.focus());
  };

  const handleCloseScriptTab = (path: string) => {
    setOpenScriptTabs((prev) => {
      const next = prev.filter((p) => p !== path);
      if (activeScriptPath === path) {
        const idx = prev.indexOf(path);
        const fallback = next[Math.max(0, idx - 1)] ?? next[0] ?? '';
        setActiveScriptPath(fallback);
      }
      return next;
    });
  };

  const handleCloseOtherScriptTabs = (keepPath: string) => {
    if (!keepPath) return;
    setOpenScriptTabs([keepPath]);
    setActiveScriptPath(keepPath);
  };

  const applyUiJsonTextIfValid = (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText);
      if (!isValidUiFlowGraph(parsed)) return;
      const cloned = cloneUiFlowGraph(parsed);
      setUiFlow(cloned);
      saveLiveUiFlowGraph(cloned);
      setSelectedUiScreenId((cur) =>
        cur && cloned.screens.some((s) => s.id === cur) ? cur : cloned.screens[0]?.id ?? null
      );
      setSelectedUiConnectionId((cur) =>
        cur && cloned.connections.some((c) => c.id === cur) ? cur : null
      );
    } catch {
      // Allow in-progress JSON edits in CodeMirror
    }
  };

  const syncMapScriptsStateFromStore = () => {
    const nextScripts = scriptStore.extractMapScripts();
    setMapScripts(nextScripts);
    if (scriptStore.hasFile(MAP_UI_SCRIPT_PATH)) {
      const parsedMapUi = parseGameUiFlowFromScript(scriptStore.getFileContent(MAP_UI_SCRIPT_PATH));
      if (parsedMapUi) {
        const merged = mergeShellAndGameUiFlow(uiFlowRef.current, parsedMapUi);
        uiFlowRef.current = merged;
        setUiFlow(merged);
      }
    }
  };

  const handleScriptContentChange = (path: string, nextContent: string) => {
    const clean = normalizeProjectPath(path);
    scriptStore.writeFile(clean, nextContent);
    if (clean.toLowerCase() === 'src/ui.json' || clean.toLowerCase() === 'ui.json') {
      applyUiJsonTextIfValid(nextContent);
    } else if (clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
      syncMapScriptsStateFromStore();
    }
    setScriptRevision((r) => r + 1);
  };

  const handleCreateScriptFile = (
    rawPath: string,
    initialContent?: string
  ): { ok: boolean; error?: string } => {
    let clean = normalizeProjectPath(rawPath);
    if (!clean || clean.endsWith('/')) {
      return { ok: false, error: 'Enter a valid relative file path (e.g. map-scripts/custom_rules.js).' };
    }
    if (!editGame && !clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
      if (!clean.includes('/')) {
        clean = `${MAP_SCRIPTS_FOLDER_PREFIX}${clean}`;
      } else {
        return {
          ok: false,
          error: 'Enable "Edit Game" in Game Settings to create files outside map-scripts/.',
        };
      }
    }
    if (scriptStore.hasFile(clean)) {
      return { ok: false, error: `"${clean}" already exists.` };
    }
    const stub =
      initialContent !== undefined
        ? initialContent
        : clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX) &&
            (clean.endsWith('.js') || clean.endsWith('.ts'))
          ? STARTER_MAP_SCRIPT_TEMPLATE
          : clean.toLowerCase().endsWith('.json')
            ? '{\n  \n}\n'
            : clean.endsWith('.css')
              ? '/* Custom stylesheet */\n'
              : `// ${clean}\nexport {};\n`;
    scriptStore.writeFile(clean, stub);
    if (clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
      syncMapScriptsStateFromStore();
    }
    setScriptRevision((r) => r + 1);
    setOpenScriptTabs((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setActiveScriptPath(clean);
    setStatusMessage(`Created "${clean}" inside project zip.`);
    return { ok: true };
  };

  const handleCreateStarterMapScript = () => {
    let candidate = `${MAP_SCRIPTS_FOLDER_PREFIX}custom_rules.js`;
    let suffix = 2;
    while (scriptStore.hasFile(candidate)) {
      candidate = `${MAP_SCRIPTS_FOLDER_PREFIX}custom_rules_${suffix++}.js`;
    }
    handleCreateScriptFile(candidate, STARTER_MAP_SCRIPT_TEMPLATE);
  };

  const handleRenameScriptFile = (
    oldPath: string,
    rawNewPath: string
  ): { ok: boolean; error?: string } => {
    const cleanOld = normalizeProjectPath(oldPath);
    const cleanNew = normalizeProjectPath(rawNewPath);
    if (!cleanNew || cleanNew.endsWith('/')) {
      return { ok: false, error: 'Enter a valid relative file path.' };
    }
    if (
      !editGame &&
      (!cleanOld.startsWith(MAP_SCRIPTS_FOLDER_PREFIX) ||
        !cleanNew.startsWith(MAP_SCRIPTS_FOLDER_PREFIX))
    ) {
      return {
        ok: false,
        error: 'Enable "Edit Game" in Game Settings to move or rename files outside map-scripts/.',
      };
    }
    if (cleanNew !== cleanOld && scriptStore.hasFile(cleanNew)) {
      return { ok: false, error: `"${cleanNew}" already exists.` };
    }
    if (cleanNew === cleanOld) return { ok: true };
    const renamed = scriptStore.renameFile(cleanOld, cleanNew);
    if (!renamed) {
      return { ok: false, error: 'Could not rename file.' };
    }
    if (
      cleanOld.startsWith(MAP_SCRIPTS_FOLDER_PREFIX) ||
      renamed.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)
    ) {
      syncMapScriptsStateFromStore();
    }
    setOpenScriptTabs((prev) => prev.map((p) => (p === oldPath ? renamed : p)));
    if (activeScriptPath === oldPath) {
      setActiveScriptPath(renamed);
    }
    setScriptRevision((r) => r + 1);
    setStatusMessage(`Renamed "${oldPath}" -> "${renamed}".`);
    return { ok: true };
  };

  const handleDeleteScriptFile = (path: string) => {
    const clean = normalizeProjectPath(path);
    if (!scriptStore.deleteFile(clean)) return;
    if (clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
      syncMapScriptsStateFromStore();
    }
    handleCloseScriptTab(path);
    setScriptRevision((r) => r + 1);
    setStatusMessage(`Removed "${path}" from zip archive.`);
  };

  const handleRevertScriptFile = (path: string) => {
    const clean = normalizeProjectPath(path);
    if (!scriptStore.resetFile(clean)) return;
    if (clean.toLowerCase() === 'src/ui.json' || clean.toLowerCase() === 'ui.json') {
      applyUiJsonTextIfValid(scriptStore.getFileContent(clean));
    } else if (clean.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)) {
      syncMapScriptsStateFromStore();
    }
    setScriptRevision((r) => r + 1);
    setScriptCacheResetNonce((n) => n + 1);
    setStatusMessage(`Reverted "${path}" to project baseline.`);
  };

  const handleResetAllScriptFiles = () => {
    scriptStore.resetAll();
    if (scriptStore.hasFile('src/ui.json')) {
      applyUiJsonTextIfValid(scriptStore.getFileContent('src/ui.json'));
    }
    syncMapScriptsStateFromStore();
    const defaults = getDefaultOpenScriptPaths(scriptStore);
    setOpenScriptTabs((prev) => {
      const remaining = prev.filter(
        (p) => scriptStore.hasFile(p) && (editGame || p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX))
      );
      return remaining.length > 0 ? remaining : defaults;
    });
    setActiveScriptPath((curr) =>
      curr && scriptStore.hasFile(curr) && (editGame || curr.startsWith(MAP_SCRIPTS_FOLDER_PREFIX))
        ? curr
        : defaults[0] ?? ''
    );
    setScriptRevision((r) => r + 1);
    setScriptCacheResetNonce((n) => n + 1);
    setStatusMessage('Restored all script archive files to baseline.');
  };

  const handleSelectSpriteCollection = (collection: 'map' | 'game') => {
    if (collection === 'game' && !editGame) return;
    if (collection === activeSpriteCollection) return;
    if (imageStrokeDirtyRef.current) {
      void imageActions.commitImageEdit();
    }
    const targetManifest = collection === 'game' ? gameAtlasManifest : mapAtlasManifest;
    const firstKey = targetManifest.sprites[0]?.key ?? '';
    activeSpriteCollectionRef.current = collection;
    setActiveSpriteCollection(collection);
    setSelectedImageSpriteKey(firstKey);
    setSelectedImageSpriteKeys(firstKey ? [firstKey] : []);
    setImageWorkspaceKey(firstKey);
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    setStatusMessage(
      collection === 'game'
        ? `Viewing Game Sprite Collection (${targetManifest.sprites.length} UI/HUD/icon sprites).`
        : `Viewing Map Sprite Collection (${targetManifest.sprites.length} map sprites).`
    );
  };

  const handleFocusImageSpriteKey = (key: string) => {
    if (!key) return;
    if (imageStrokeDirtyRef.current) {
      void imageActions.commitImageEdit();
    }
    setSelectedImageSpriteKey(key);
    setImageWorkspaceKey(key);
    setSelectedPixelArea(null);
    setImageSelectionBox(null);
    setStatusMessage(`Focused "${key}" for editing.`);
  };

  const handleSyncActiveMapJson = () => {
    const serialized = serializeEditedGameData({
      baseMap,
      customSprites,
      atlasManifest: mapAtlasManifest,
      atlasImageDataUrl: latestAtlasImageDataUrlRef.current,
      layerSettings,
      objectOverrides,
      customUnits,
      removedPaletteUnitIds,
      actions: mapActions,
      audioSamples,
      soundtrack,
      frameAnimations,
      scripts: mapScripts,
      scriptsZip: getPackedScriptsZip(mapScripts),
      uiFlow,
      controlBindings,
      colorPalette: imagePaletteColors,
      snapshot,
      getProceduralObjects: (m, s) => getProceduralGameObjects(m, s, mirrorSymmetry, mirrorAxis),
    });
    const targetPath =
      serialized.id === DEFAULT_EDITOR_GAME.id
        ? 'games/empty/empty.json'
        : `games/${serialized.id}/${serialized.id}.json`;
    scriptStore.writeFile(targetPath, `${JSON.stringify(serialized, null, 2)}\n`);
    setScriptRevision((r) => r + 1);
    setOpenScriptTabs((prev) => (prev.includes(targetPath) ? prev : [...prev, targetPath]));
    setActiveScriptPath(targetPath);
    setStatusMessage(`Synced current editor game "${serialized.name}" -> ${targetPath}.`);
  };

  const handleSyncUiJson = () => {
    const targetPath = 'src/ui.json';
    saveLiveUiFlowGraph(uiFlow);
    scriptStore.writeFile(targetPath, serializeUiFlowToJsonText(uiFlow));
    setScriptRevision((r) => r + 1);
    setOpenScriptTabs((prev) => (prev.includes(targetPath) ? prev : [...prev, targetPath]));
    setActiveScriptPath(targetPath);
    setStatusMessage(
      `Synced UI flow (${uiFlow.screens.length} screens, ${uiFlow.connections.length} links) -> ${targetPath}.`
    );
  };

  const handleExportProjectZip = async () => {
    setScriptBusyLabel('zip');
    try {
      const blob = await scriptStore.exportProjectZipBlob();
      const safeName = (baseMap.name || '2dmoba-project')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      downloadBlobFile(blob, `${safeName || '2dmoba'}-project.zip`);
      setStatusMessage(
        `Exported project archive (${scriptStore.getEditablePaths().length} files + ${scriptStore.getBinaryAssetPaths().length} assets).`
      );
    } catch {
      setStatusMessage('Failed to export project ZIP archive.');
    } finally {
      setScriptBusyLabel(null);
    }
  };

  const handleExportStandaloneIndex = async () => {
    setScriptBusyLabel('html');
    try {
      const packedZip =
        getPackedScriptsZip(mapScripts) ?? (await packScriptsZipDataUrl(mapScripts));
      const serialized = serializeEditedGameData({
        baseMap,
        customSprites,
        atlasManifest: mapAtlasManifest,
        atlasImageDataUrl: latestAtlasImageDataUrlRef.current,
        layerSettings,
        objectOverrides,
        customUnits,
        removedPaletteUnitIds,
        actions: mapActions,
        audioSamples,
        soundtrack,
        frameAnimations,
        scripts: mapScripts,
        scriptsZip: packedZip,
        uiFlow,
        controlBindings,
        colorPalette: imagePaletteColors,
        snapshot,
        getProceduralObjects: (m, s) => getProceduralGameObjects(m, s, mirrorSymmetry, mirrorAxis),
      });
      const result = await generateStandaloneIndexHtml(scriptStore, serialized, uiFlow);
      downloadBlobFile(new Blob([result.html], { type: 'text/html;charset=utf-8' }), 'index.html');
      const overridesLabel =
        result.appliedOverrides.length > 0
          ? ` with overrides (${result.appliedOverrides.join(', ')})`
          : '';
      setStatusMessage(
        result.source === 'fallback-shell'
          ? `Exported standalone index.html${overridesLabel}. Run npm run build first for full single-file script bundle.`
          : `Exported standalone single-file index.html${overridesLabel}.`
      );
    } catch {
      setStatusMessage('Failed to build standalone index.html.');
    } finally {
      setScriptBusyLabel(null);
    }
  };

  const handleImportZipFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setScriptBusyLabel('zip');
    try {
      const { loadedCount } = await scriptStore.importFromZip(file);
      if (scriptStore.hasFile('src/ui.json')) {
        applyUiJsonTextIfValid(scriptStore.getFileContent('src/ui.json'));
      }
      syncMapScriptsStateFromStore();
      const defaults = getDefaultOpenScriptPaths(scriptStore);
      setOpenScriptTabs(defaults);
      setActiveScriptPath(defaults[0] ?? '');
      setScriptRevision((r) => r + 1);
      setScriptCacheResetNonce((n) => n + 1);
      setStatusMessage(`Imported "${file.name}" (${loadedCount} files loaded into Script IDE).`);
    } catch {
      setStatusMessage(`Could not import "${file.name}" as a project zip.`);
    } finally {
      setScriptBusyLabel(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-1.5 sm:p-2.5 overflow-hidden"
      onMouseUp={canvasActions.stopPainting}
      onPointerUp={canvasActions.stopPainting}
      onPointerCancel={canvasActions.stopPainting}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={persistence.handleLoadFile}
        className="hidden"
      />
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip"
        onChange={(e) => void handleImportZipFile(e)}
        className="hidden"
      />
      <input
        ref={audioFileInputRef}
        type="file"
        accept="audio/*,.webm,.wav,.mp3,.ogg,.m4a"
        onChange={(e) => void handleImportAudioFile(e)}
        className="hidden"
      />

      <section
        data-gamepad-scope="screen"
        className="rpg-window map-editor-window relative p-2.5 sm:p-3 flex flex-col gap-2 overflow-hidden"
      >
        <EditorHeaderToolbar
          icons={icons}
          baseMap={baseMap}
          worldTilesX={worldTilesX}
          worldTilesY={worldTilesY}
          worldWidth={worldWidth}
          worldHeight={worldHeight}
          editorMode={editorMode}
          zoomIndex={zoomIndex}
          zoom={zoom}
          editorClipboard={editorClipboard}
          canUndo={canUndo}
          canRedo={canRedo}
          uiTheme={uiTheme}
          onToggleUiTheme={onToggleUiTheme}
          onOpenSettings={() => setEditorPanel('mapSettings')}
          onSelectMode={canvasActions.selectEditorMode}
          onZoomOut={() => setZoomIndexForCurrentMode((z) => z - 1)}
          onZoomIn={() => setZoomIndexForCurrentMode((z) => z + 1)}
          onZoomSelectIndex={(idx) => setZoomIndexForCurrentMode(idx)}
          onOpenInGameMapDialog={persistence.handleOpenInGameMapDialog}
          onOpenSaveMapDialog={persistence.handleOpenSaveMapDialog}
          onCut={() => canvasActions.handleCopyOrCutSelection(true)}
          onCopy={() => canvasActions.handleCopyOrCutSelection(false)}
          onPaste={canvasActions.handlePasteSelection}
          onUndo={() => {
            if (editorMode === 'script') {
              codeMirrorRef.current?.undo();
              return;
            }
            if (editorMode === 'ui') {
              handleUndoUi();
              return;
            }
            if (editorMode === 'midi') {
              handleUndoMidi();
              return;
            }
            if (editorMode === 'frame') {
              handleUndoFrame();
              return;
            }
            canvasActions.handleUndo();
          }}
          onRedo={() => {
            if (editorMode === 'script') {
              codeMirrorRef.current?.redo();
              return;
            }
            if (editorMode === 'ui') {
              handleRedoUi();
              return;
            }
            if (editorMode === 'midi') {
              handleRedoMidi();
              return;
            }
            if (editorMode === 'frame') {
              handleRedoFrame();
              return;
            }
            canvasActions.handleRedo();
          }}
          onReset={() => {
            canvasActions.commitSnapshot(EMPTY_SNAPSHOT);
            setStatusMessage('Reset edits back to current base map.');
          }}
          onTriggerLoad={persistence.handleTriggerLoad}
          onExportMap={persistence.handleExportMap}
          onTest={persistence.handleTest}
          onBack={onBack}
        />

        <div className="flex-1 min-h-0 grid grid-cols-[48px_minmax(0,1fr)] lg:grid-cols-[48px_minmax(0,1fr)_312px] gap-2 overflow-y-auto lg:overflow-hidden content-start lg:content-stretch pr-0.5 lg:pr-0">
          <EditorViewport
            editGame={editGame}
            toolItems={toolItems}
            activeTool={activeTool}
            editorMode={editorMode}
            selectedLayerMode={selectedLayerMode}
            selectedPathObj={selectedPathObj}
            pickTarget={pickTarget}
            activeBrush={activeBrush}
            selectedImageSprite={selectedImageSprite}
            selectedImageSpriteKey={selectedImageSpriteKey}
            selectedImageSpriteKeys={selectedImageSpriteKeys}
            selectedImageSprites={selectedImageSprites}
            currentImageLayers={currentImageLayers}
            activeImageLayerId={activeImageLayerId}
            customSprites={customSprites}
            imageColor={imageColor}
            hoverImagePixel={hoverImagePixel}
            selectedPixelArea={selectedPixelArea}
            imageSelectionBox={imageSelectionBox}
            imageDisplayW={imageDisplayW}
            imageDisplayH={imageDisplayH}
            atlasManifest={atlasManifest}
            zoom={zoom}
            viewportSize={viewportSize}
            displayW={displayW}
            displayH={displayH}
            worldCellSize={worldCellSize}
            worldTilesX={worldTilesX}
            worldTilesY={worldTilesY}
            worldWidth={worldWidth}
            worldHeight={worldHeight}
            hoverCoords={hoverCoords}
            selectedTileArea={selectedTileArea}
            selectionBox={selectionBox}
            showGrid={showGrid}
            mirrorSymmetry={mirrorSymmetry}
            mirrorAxis={mirrorAxis}
            gridIcon={icons.grid}
            mirrorIcon={icons.mirror}
            showPathRegions={showPathRegions}
            showLanePath={showLanePath}
            hidePathLines={hidePathLines}
            showFlowArrows={showFlowArrows}
            flowFieldPreview={flowFieldPreview}
            availableTileIds={availableTileIds}
            customTileLayers={customTileLayers}
            layerSettings={layerSettings}
            layersVisible={layersVisible}
            objectLayersVisible={objectLayersVisible}
            tileSpriteUrls={tileSpriteUrls}
            grassPreviewId={grassPreviewId}
            stonePreviewId={stonePreviewId}
            grassAutoCenterId={grassAutoCenterId}
            pathPreviewId={pathPreviewId}
            baseMap={baseMap}
            autotileSets={autotileSets}
            baseStoneCells={baseStoneCells}
            snapshot={snapshot}
            paintedTileEntries={paintedTileEntries}
            paintedDebrisEntries={paintedDebrisEntries}
            mapPaths={mapPaths}
            selectedPathId={selectedPathId}
            hoveredPathTarget={hoveredPathTarget}
            hoveredObject={hoveredObject}
            selectedEntity={selectedEntity}
            boxSelectedEntities={boxSelectedEntities}
            proceduralObjects={proceduralObjects}
            activeUnitItems={activeUnitItems}
            selectedRule={selectedRule}
            viewportMainRef={viewportMainRef}
            viewportBoundsRef={viewportBoundsRef}
            viewportScrollRef={viewportScrollRef}
            imageCanvasRef={imageCanvasRef}
            onStartMiddlePan={startMiddlePan}
            onStartTouchPan={startTouchPan}
            imageSelectionDragRef={imageSelectionDragRef}
            imageStrokeDirtyRef={imageStrokeDirtyRef}
            selectionDragRef={selectionDragRef}
            objectDragRef={objectDragRef}
            onSelectTool={(toolId) => {
              setActiveTool(toolId);
              if (toolId === 'addPoint' || toolId === 'erasePath' || toolId === 'erasePoint') {
                setSelectedLayerMode('path');
                setSelectedLayerKey('lane');
              }
              const label = toolItems.find((t) => t.id === toolId)?.label ?? toolId;
              setStatusMessage(`Tool: ${label}`);
            }}
            onToggleGrid={() => {
              const next = !showGrid;
              setShowGrid(next);
              setStatusMessage(
                `${
                  editorMode === 'atlas'
                    ? 'Atlas grid'
                    : editorMode === 'image'
                      ? 'Pixel grid'
                      : editorMode === 'ui'
                        ? 'UI grid'
                        : 'Tile grid'
                } ${next ? 'enabled' : 'disabled'}.`
              );
            }}
            onToggleMirror={() => {
              setMirrorSymmetry((v) => !v);
              setStatusMessage(
                `${getMirrorAxisLabel(mirrorAxis)} ${!mirrorSymmetry ? 'enabled' : 'disabled'}.`
              );
            }}
            onApplyPixelArea={imageActions.applyPixelArea}
            onClearSelectedPixelArea={() => setSelectedPixelArea(null)}
            onApplyTileArea={canvasActions.applyTileArea}
            onClearSelectedTileArea={() => setSelectedTileArea(null)}
            onSaveCurrentModeScroll={saveCurrentModeScroll}
            onImagePointerDown={imageActions.handleImagePointerDown}
            onImagePointerMove={imageActions.handleImagePointerMove}
            onImagePointerUp={imageActions.handleImagePointerUp}
            onCommitImageEdit={() => void imageActions.commitImageEdit()}
            onSetHoverImagePixel={setHoverImagePixel}
            onSetImageSelectionBox={setImageSelectionBox}
            onFocusImageSpriteKey={handleFocusImageSpriteKey}
            onSelectAtlasSprite={(key, opts) => {
              imageActions.handleSelectCollectionSprite(key, opts);
              setStatusMessage(`Selected atlas sprite "${key}".`);
            }}
            onSetSelectedSpriteKeys={imageActions.handleSetSelectedSpriteKeys}
            onDeleteAtlasSprites={atlasActions.handleDeleteCollectionSprites}
            onMoveAtlasSpritesBatch={atlasActions.handleMoveAtlasSpritesBatch}
            onCanvasPointerDown={canvasActions.handleCanvasPointerDown}
            onCanvasPointerMove={canvasActions.handleCanvasPointerMove}
            onCanvasPointerUp={canvasActions.handleCanvasPointerUp}
            onCanvasPointerLeave={() => {
              setHoverCoords(null);
              canvasActions.finishObjectDrag();
              selectionDragRef.current = null;
              setSelectionBox(null);
              canvasActions.stopPainting();
            }}
            onCanvasPointerCancel={() => {
              setHoverCoords(null);
              canvasActions.finishObjectDrag();
              selectionDragRef.current = null;
              setSelectionBox(null);
              canvasActions.stopPainting();
            }}
            getEditorSpriteDimensions={getEditorSpriteDimensions}
            renderMapSprite={renderMapSprite}
            isBoxSelected={isBoxSelected}
            onSelectMapObject={canvasActions.handleSelectMapObject}
            scriptStore={scriptStore}
            openScriptTabs={openScriptTabs}
            activeScriptPath={activeScriptPath}
            scriptRevision={scriptRevision}
            scriptCacheResetNonce={scriptCacheResetNonce}
            scriptWordWrap={scriptWordWrap}
            scriptCursor={scriptCursor}
            codeMirrorRef={codeMirrorRef}
            onSelectScriptTab={(path) => {
              setActiveScriptPath(path);
              codeMirrorRef.current?.focus();
            }}
            onCloseScriptTab={handleCloseScriptTab}
            onCloseOtherScriptTabs={handleCloseOtherScriptTabs}
            onScriptContentChange={handleScriptContentChange}
            onRevertScriptFile={handleRevertScriptFile}
            onPromptCreateScriptFile={() => setCreatingNewScriptFile(true)}
            onScriptCursorChange={setScriptCursor}
            onScriptHistoryChange={setScriptHistoryStatus}
            onExportProjectZip={() => void handleExportProjectZip()}
            onExportStandaloneIndex={() => void handleExportStandaloneIndex()}
            onTriggerImportZip={() => zipInputRef.current?.click()}
            uiFlow={displayUiFlow}
            allUiScreens={uiFlow.screens}
            controlBindings={controlBindings}
            mapHudContext={activeMapHudContext}
            uiDomZoom={zoom}
            uiDomCanZoomOut={zoomIndex > 0}
            uiDomCanZoomIn={zoomIndex < ZOOM_LEVELS.length - 1}
            onUiDomZoomOut={() => setZoomIndexForCurrentMode((z) => z - 1)}
            onUiDomZoomIn={() => setZoomIndexForCurrentMode((z) => z + 1)}
            onUiDomZoomReset={() => setZoomIndexForCurrentMode(2)}
            uiDisplayW={uiDisplayW}
            uiDisplayH={uiDisplayH}
            snapUiToGrid={snapUiToGrid}
            showUiArrowLabels={showUiArrowLabels}
            selectedUiScreenId={selectedUiScreenId}
            editingUiScreenId={editingUiScreenId}
            selectedUiDomElementId={selectedUiDomElementId}
            selectedUiConnectionId={selectedUiConnectionId}
            pendingConnectSourceId={pendingConnectSourceId}
            onSelectUiScreen={handleSelectUiScreen}
            onEditUiScreen={handleEditUiScreen}
            onOpenUiScreenFile={handleOpenUiScreenFileInScript}
            onExitEditUiScreen={handleExitEditUiScreen}
            onSelectUiDomElement={setSelectedUiDomElementId}
            onUpdateEditingScreenElements={handleUpdateEditingScreenElements}
            onResetDefaultScreenElements={handleResetDefaultScreenElements}
            onTestUiEmitSignal={handleTestUiEmitSignal}
            onSelectUiConnection={handleSelectUiConnection}
            onMoveUiScreen={handleMoveUiScreen}
            onBeginDragUiScreen={handleBeginDragUiScreen}
            onDeleteUiScreen={handleDeleteUiScreen}
            onDeleteUiConnection={handleDeleteUiConnection}
            onSetPendingConnectSource={setPendingConnectSourceId}
            onCreateUiConnection={handleCreateUiConnection}
            onReconnectUiConnection={handleReconnectUiConnection}
            onBlockedUiInteraction={setStatusMessage}
            selectedSample={selectedSample}
            sampleSynth={sampleSynth}
            sampleSpectrogram={sampleSpectrogram}
            sampleActiveBuffer={sampleActiveBuffer}
            isPlayingSample={isPlayingSample}
            loopSamplePreview={loopSamplePreview}
            samplePlaybackProgress={samplePlaybackProgress}
            isRecordingAudio={isRecordingAudio}
            recordingSeconds={recordingSeconds}
            liveInputLevel={liveInputLevel}
            liveFftBins={liveFftBins}
            isBakingSample={isBakingSample}
            sampleInputSourceKind={sampleInputSourceKind}
            sampleSelectedDeviceId={sampleSelectedDeviceId}
            sampleAudioDevices={sampleAudioDevices}
            sampleHoverInfo={sampleHoverInfo}
            onTogglePlaySample={handleTogglePlaySample}
            onToggleLoopSample={() => setLoopSamplePreview((v) => !v)}
            onStartAudioRecording={() => void handleStartAudioRecording()}
            onStopAudioRecording={handleStopAudioRecording}
            onSelectSampleInputSource={(kind, deviceId) => {
              setSampleInputSourceKind(kind);
              if (deviceId) setSampleSelectedDeviceId(deviceId);
            }}
            onRefreshAudioDevices={() => void refreshAudioDevices()}
            onTriggerImportAudioFile={() => audioFileInputRef.current?.click()}
            onUpdateSampleTrim={(trimStart, trimEnd) =>
              handleChangeSampleSynth({ ...sampleSynth, trimStart, trimEnd })
            }
            onHoverSampleSpectrogram={setSampleHoverInfo}
            onBakeSelectedSampleToWebm={() => void handleBakeSelectedSampleToWebm()}
            midiSong={activeMidiSong}
            audioSamples={audioSamples}
            midiActiveInstrumentId={midiResolvedInstrumentId}
            isMidiPlaying={isMidiPlaying}
            midiPlayheadStep={midiPlayheadStep}
            midiCursorStep={midiCursorStep}
            midiMetronomeEnabled={midiMetronomeEnabled}
            isMidiRecording={isMidiRecording}
            midiSupported={midiSupported}
            midiAccessGranted={midiAccessGranted}
            midiDevices={midiDevices}
            selectedMidiDeviceId={selectedMidiDeviceId}
            midiAuditionEnabled={midiAuditionEnabled}
            lastMidiEventLabel={lastMidiEventLabel}
            activePressedMidis={activePressedMidis}
            selectedMidiNoteId={selectedMidiNoteId}
            onSelectMidiInstrument={(id) => setActiveMidiInstrumentId(id)}
            onToggleMidiPlay={handleToggleMidiPlay}
            onStopMidi={() => stopMidiPlayback(true)}
            onToggleMidiLoop={() =>
              handleUpdateActiveMidiSong((cur) => ({ ...cur, loop: !cur.loop }))
            }
            onChangeMidiBpm={(bpm) =>
              handleUpdateActiveMidiSong((cur) => ({
                ...cur,
                bpm: Math.max(40, Math.min(240, Math.round(bpm || 120))),
              }))
            }
            onChangeMidiTotalBars={(bars) =>
              handleUpdateActiveMidiSong((cur) => ({
                ...cur,
                totalBars: Math.max(2, Math.min(32, Math.round(bars || 8))),
              }))
            }
            onChangeMidiQuantize={(grid) =>
              handleUpdateActiveMidiSong((cur) => ({ ...cur, quantize: grid }))
            }
            onToggleMidiMetronome={() => setMidiMetronomeEnabled((v) => !v)}
            onToggleMidiRecording={() => setIsMidiRecording((v) => !v)}
            onConnectMidi={() => void handleConnectMidiDevices()}
            onSelectMidiDevice={(deviceId) => setSelectedMidiDeviceId(deviceId)}
            onToggleMidiAudition={() => setMidiAuditionEnabled((v) => !v)}
            onSetMidiCursorStep={(step) => setMidiCursorStep(step)}
            onSelectMidiNote={(id) => setSelectedMidiNoteId(id)}
            onAddMidiNote={handleAddMidiNote}
            onMoveMidiNote={handleMoveMidiNote}
            onDeleteMidiNote={handleDeleteMidiNote}
            onAuditionMidiNote={handleAuditionMidiNote}
            onGenerateMidiSong={handleGenerateMidiSong}
            onQuantizeAllMidiNotes={handleQuantizeAllMidiNotes}
            frameAnimationsList={frameAnimations.animations}
            activeFrameAnimation={activeFrameAnimation}
            selectedFrameTrackId={selectedFrameTrackId}
            selectedFrameKeyframeId={selectedFrameKeyframeId}
            spriteRevision={spriteRevision}
            isFramePlaying={isFramePlaying}
            framePlayDirection={framePlayDirection}
            framePlayheadSec={framePlayheadSec}
            framePlaybackSpeed={framePlaybackSpeed}
            frameShowGrid={frameShowGrid}
            frameSnapEnabled={frameSnapEnabled}
            frameOnionSkinEnabled={frameOnionSkinEnabled}
            onSelectFrameAnimation={handleSelectFrameAnimation}
            onCreateFrameAnimation={handleCreateFrameAnimation}
            onDuplicateFrameAnimation={handleDuplicateFrameAnimation}
            onDeleteFrameAnimation={handleDeleteFrameAnimation}
            onUpdateFrameAnimationMeta={handleUpdateFrameAnimationMeta}
            onToggleFramePlay={handleToggleFramePlay}
            onStopFrame={handleStopFrame}
            onScrubFrameTime={(t) => {
              setIsFramePlaying(false);
              const clamped = normalizeFrameTime(t, activeFrameAnimation?.duration ?? 1);
              framePlayheadSecRef.current = clamped;
              setFramePlayheadSec(clamped);
            }}
            onChangeFramePlaybackSpeed={setFramePlaybackSpeed}
            onToggleFrameGrid={() => setFrameShowGrid((v) => !v)}
            onToggleFrameSnap={() => setFrameSnapEnabled((v) => !v)}
            onToggleFrameOnionSkin={() => setFrameOnionSkinEnabled((v) => !v)}
            onSelectFrameTrack={(trackId) => setSelectedFrameTrackId(trackId)}
            onAddFrameTrack={handleAddFrameTrack}
            onDeleteFrameTrack={handleDeleteFrameTrack}
            onToggleFrameTrackMute={handleToggleFrameTrackMute}
            onToggleFrameTrackUpdateMode={handleToggleFrameTrackUpdateMode}
            onSelectFrameKeyframe={(trackId, kfId) => {
              setSelectedFrameTrackId(trackId);
              setSelectedFrameKeyframeId(kfId);
            }}
            onInsertFrameKeyframeAt={handleInsertFrameKeyframeAt}
            onMoveFrameKeyframe={handleMoveFrameKeyframe}
            onDeleteFrameKeyframe={handleDeleteFrameKeyframe}
            onCommitFrameStageOffset={handleCommitFrameStageOffset}
            onPushFrameUndoSnapshot={pushFrameUndoSnapshot}
          />

          <EditorSidebar
            icons={icons}
            editGame={editGame}
            editorMode={editorMode}
            activeTool={activeTool}
            baseMap={baseMap}
            snapshot={snapshot}
            worldCellSize={worldCellSize}
            worldWidth={worldWidth}
            worldHeight={worldHeight}
            canDeleteSelected={canDeleteSelected}
            selectedIconUrl={selectedIconUrl}
            selectedEntity={selectedEntity}
            boxSelectedEntities={boxSelectedEntities}
            activeSpriteCollection={activeSpriteCollection}
            mapSpriteCount={mapAtlasManifest.sprites.length}
            gameSpriteCount={gameAtlasManifest.sprites.length}
            selectedImageSprite={selectedImageSprite}
            selectedImageSpriteKey={selectedImageSpriteKey}
            selectedImageSpriteKeys={selectedImageSpriteKeys}
            selectedImageSprites={selectedImageSprites}
            combinedSprites={combinedAtlasSprites}
            atlasManifest={atlasManifest}
            autotileSets={autotileSets}
            customSprites={customSprites}
            imageReady={imageReady}
            canRevertSelectedSprites={canRevertSelectedSprites}
            imageColor={imageColor}
            imageColorInput={imageColorInput}
            imagePaletteColors={imagePaletteColors}
            hoverImagePixel={hoverImagePixel}
            inspectedPixel={inspectedPixel}
            selectedPixelArea={selectedPixelArea}
            currentImageLayers={currentImageLayers}
            activeImageLayerId={activeImageLayerId}
            imageSpriteSearch={imageSpriteSearch}
            selectedRule={selectedRule}
            selectedRuleId={selectedRuleId}
            mapActions={mapActions}
            pickTarget={pickTarget}
            selectedPathId={selectedPathId}
            selectedPathObj={selectedPathObj}
            mapPaths={mapPaths}
            snapPathsToGrid={snapPathsToGrid}
            showLanePath={showLanePath}
            hidePathLines={hidePathLines}
            showPathRegions={showPathRegions}
            showFlowArrows={showFlowArrows}
            snapObjectsToGrid={snapObjectsToGrid}
            layerSettings={layerSettings}
            layersVisible={layersVisible}
            selectedTileLayerId={selectedTileLayerId}
            customTileLayers={customTileLayers}
            baseStoneCells={baseStoneCells}
            activeTileLayerName={activeTileLayerName}
            activeTileLayerSettings={activeTileLayerSettings}
            availableTileIds={availableTileIds}
            allTileItems={allTileItems}
            grassTerrainItems={grassTerrainItems}
            stoneTerrainItems={stoneTerrainItems}
            autotileSpriteKeys={autotileSpriteKeys}
            tileSpriteUrls={tileSpriteUrls}
            activePathScatter={activePathScatter}
            selectedPathScatteredObjects={selectedPathScatteredObjects}
            unitTab={unitTab}
            objectLayersVisible={objectLayersVisible}
            objectLayerCounts={objectLayerCounts}
            objectEditorItem={objectEditorItem}
            objectEditorItemId={objectEditorItemId}
            activeUnitItems={activeUnitItems}
            visibleUnitItems={visibleUnitItems}
            objectOverrides={objectOverrides}
            canRemoveSelectedUnit={canRemoveSelectedUnit}
            hasRemovedBuiltInUnits={hasRemovedBuiltInUnits}
            onDeleteSelected={canvasActions.handleDeleteSelected}
            onSelectEditorMode={canvasActions.selectEditorMode}
            onSelectSpriteCollection={handleSelectSpriteCollection}
            onFocusImageSpriteKey={handleFocusImageSpriteKey}
            onSelectCollectionSprite={imageActions.handleSelectCollectionSprite}
            onSetSelectedSpriteKeys={imageActions.handleSetSelectedSpriteKeys}
            onCreateCollectionSprite={atlasActions.handleCreateCollectionSprite}
            onDeleteCollectionSprites={atlasActions.handleDeleteCollectionSprites}
            onCopyGameSpritesToMap={atlasActions.handleCopyGameSpritesToMap}
            onRenameAtlasSprite={atlasActions.handleRenameAtlasSprite}
            onChangeAtlasSpritesCategory={atlasActions.handleChangeAtlasSpritesCategory}
            onFlipBatchHorizontal={imageActions.handleFlipBatchHorizontal}
            onExportSelectedSheet={() => void imageActions.handleExportSelectedSheet()}
            onUpdateAtlasGrid={atlasActions.handleUpdateAtlasGrid}
            onOptimizeAtlasGrid={atlasActions.handleOptimizeAtlasGrid}
            onAssignAutotileSlot={atlasActions.handleAssignAutotileSlot}
            onCreateAutotileSet={atlasActions.handleCreateAutotileSet}
            onSelectImageSpriteKey={(key, msg) => {
              setSelectedImageSpriteKey(key);
              setSelectedImageSpriteKeys((curr) => (curr.includes(key) ? curr : [key]));
              if (msg) setStatusMessage(msg);
            }}
            onUpdateActionRule={canvasActions.handleUpdateActionRule}
            onDuplicateActionRule={canvasActions.handleDuplicateActionRule}
            onCancelPick={() => setPickTarget(null)}
            onUpdateSelectedTile={canvasActions.updateSelectedTile}
            onTogglePathClosed={canvasActions.togglePathClosed}
            onUpdatePathParticleEmitter={canvasActions.updatePathParticleEmitter}
            onUpdatePlacedObjectParticleEmitter={canvasActions.updatePlacedObjectParticleEmitter}
            onSelectPathLine={canvasActions.selectPathLine}
            onSelectPathPoint={canvasActions.selectPathPointItem}
            onUpdateSelectedProperty={canvasActions.updateSelectedProperty}
            onSelectObjectEditorItemId={setObjectEditorItemId}
            onUpdateObjectOverrides={setObjectOverrides}
            onResetItemOverride={(itemId) => {
              setObjectOverrides((current) => {
                const next = { ...current };
                delete next[itemId];
                return next;
              });
              setStatusMessage(`Reset ${objectEditorItem.label} properties to defaults.`);
            }}
            onSelectPaletteColor={(hex) => imageActions.selectPaletteColor(hex)}
            onAddPaletteColor={imageActions.handleAddPaletteColor}
            onRemovePaletteColor={imageActions.handleRemovePaletteColor}
            onToggleEyedropper={() => {
              const nextTool = activeTool === 'eyedropper' ? 'brush' : 'eyedropper';
              setActiveTool(nextTool);
              setStatusMessage(
                nextTool === 'eyedropper'
                  ? 'Color picker active — click any pixel on the sprite.'
                  : 'Draw tool active.'
              );
            }}
            onChangeColorInput={setImageColorInput}
            onApplyParsedColor={setImageColor}
            onResetColorInput={() => setImageColorInput(imageColor)}
            onSelectImageLayer={imageActions.handleSelectImageLayer}
            onToggleImageLayerVisibility={imageActions.handleToggleImageLayerVisibility}
            onRenameImageLayer={imageActions.handleRenameImageLayer}
            onChangeImageLayerOpacity={imageActions.handleChangeImageLayerOpacity}
            onMoveImageLayer={imageActions.handleMoveImageLayer}
            onAddImageLayer={imageActions.handleAddImageLayer}
            onDeleteImageLayer={imageActions.handleDeleteImageLayer}
            onMergeVisibleImageLayers={() => void imageActions.handleMergeVisibleImageLayers()}
            onSelectTileLayer={canvasActions.handleSelectTileLayer}
            onToggleTileLayerVisibility={canvasActions.handleToggleTileLayerVisibility}
            onCreateTileLayer={canvasActions.handleCreateCustomTileLayer}
            onRenameTileLayer={canvasActions.handleRenameTileLayer}
            onDeleteCustomTileLayer={canvasActions.handleDeleteCustomTileLayer}
            onTogglePathVisibility={canvasActions.handleTogglePathVisibility}
            onRenamePath={canvasActions.handleRenamePathLayer}
            onCreatePath={canvasActions.handleCreateNewPath}
            onDeletePath={canvasActions.handleDeletePathLayer}
            onSelectObjectLayer={canvasActions.handleSelectObjectLayer}
            onToggleObjectLayer={canvasActions.handleToggleObjectLayer}
            onRenameObjectLayer={canvasActions.handleRenameObjectLayer}
            onSelectRule={(ruleId) => {
              setSelectedRuleId(ruleId);
              setPickTarget(null);
            }}
            onToggleRuleEnabled={canvasActions.handleToggleActionRuleEnabled}
            onRenameRule={canvasActions.handleRenameActionRule}
            onCreateRule={canvasActions.handleCreateActionRule}
            onDeleteRule={canvasActions.handleDeleteActionRule}
            onMoveRule={canvasActions.handleMoveActionRule}
            onClearSprite={imageActions.handleClearImageSprite}
            onRevertSprite={imageActions.handleRevertImageSprite}
            onExportPng={imageActions.handleExportImage}
            onExportSheet={() => void imageActions.handleExportSpriteCollection()}
            onExportAtlasJson={atlasActions.handleExportAtlasJson}
            onUpdateTerrainSettings={(layerId, updater) =>
              setLayerSettings((current) => {
                if (layerId === 'grass' || layerId === 'lane') {
                  return {
                    ...current,
                    tiles: {
                      ...current.tiles,
                      [layerId]: updater(current.tiles[layerId]),
                    },
                  };
                }
                return {
                  ...current,
                  tiles: {
                    ...current.tiles,
                    customLayers: (current.tiles.customLayers ?? []).map((layer) => {
                      if (layer.id !== layerId) return layer;
                      const nextSettings = updater({
                        procedural: layer.procedural,
                        sprites: layer.sprites,
                        pattern: layer.pattern,
                        autotileSetId: layer.autotileSetId,
                        blocksPathfinding: layer.blocksPathfinding,
                      });
                      return {
                        ...layer,
                        procedural: nextSettings.procedural,
                        sprites: nextSettings.sprites,
                        pattern: nextSettings.pattern,
                        autotileSetId: nextSettings.autotileSetId,
                        blocksPathfinding: nextSettings.blocksPathfinding,
                      };
                    }),
                  },
                };
              })
            }
            onSnapPathsToGridChange={setSnapPathsToGrid}
            onShowLanePathChange={setShowLanePath}
            onHidePathLinesChange={setHidePathLines}
            onShowPathRegionsChange={setShowPathRegions}
            onShowFlowArrowsChange={setShowFlowArrows}
            onSnapObjectsToGridChange={setSnapObjectsToGrid}
            onResetDefaultActionRules={canvasActions.handleResetDefaultActionRules}
            onImageSpriteSearchChange={setImageSpriteSearch}
            onStartPick={(target) => {
              setPickTarget(target);
              setStatusMessage(
                target.kind === 'pathPoint'
                  ? 'Click a lane path point on the map.'
                  : target.kind === 'unit'
                    ? 'Click a unit, camp, or building on the map.'
                    : 'Click inside a closed path polygon on the map.'
              );
            }}
            onAddLayerSprite={canvasActions.handleAddLayerSprite}
            onAddLayerSpritesBatch={canvasActions.handleAddLayerSpritesBatch}
            onRemoveLayerSprite={canvasActions.handleRemoveLayerSprite}
            onSelectAutotileSet={canvasActions.handleSelectAutotileSet}
            onUpdatePathSettings={(updater) =>
              setLayerSettings((current) => ({
                ...current,
                path: updater(current.path),
              }))
            }
            onApplyPathPaint={canvasActions.applyPathPaintToTiles}
            onUpdateSelectedPathScatter={canvasActions.updateSelectedPathScatter}
            onReseedScatter={canvasActions.handleReseedSelectedPathScatter}
            onStampScatteredUnits={canvasActions.handleStampScatteredUnits}
            onSelectUnitTab={setUnitTab}
            onAddPaletteUnit={canvasActions.handleAddPaletteUnit}
            onRemovePaletteUnit={canvasActions.handleRemovePaletteUnit}
            onRestoreDefaultUnits={canvasActions.handleRestoreDefaultUnits}
            renderPaletteButton={renderPaletteButton}
            scriptStore={scriptStore}
            openScriptTabs={openScriptTabs}
            activeScriptPath={activeScriptPath}
            scriptRevision={scriptRevision}
            scriptCursor={scriptCursor}
            scriptWordWrap={scriptWordWrap}
            scriptBusyLabel={scriptBusyLabel}
            creatingNewScriptFile={creatingNewScriptFile}
            onSetCreatingNewScriptFile={setCreatingNewScriptFile}
            onOpenScriptFile={handleOpenScriptFile}
            onSelectScriptTab={(path) => {
              setActiveScriptPath(path);
              codeMirrorRef.current?.focus();
            }}
            onCloseScriptTab={handleCloseScriptTab}
            onCreateScriptFile={handleCreateScriptFile}
            onRenameScriptFile={handleRenameScriptFile}
            onDeleteScriptFile={handleDeleteScriptFile}
            onRevertScriptFile={handleRevertScriptFile}
            onResetAllScriptFiles={handleResetAllScriptFiles}
            onToggleScriptWordWrap={setScriptWordWrap}
            onExportProjectZip={() => void handleExportProjectZip()}
            onExportStandaloneIndex={() => void handleExportStandaloneIndex()}
            onTriggerImportZip={() => zipInputRef.current?.click()}
            onSyncActiveMapJson={handleSyncActiveMapJson}
            onSyncUiJson={handleSyncUiJson}
            onCreateStarterMapScript={handleCreateStarterMapScript}
            uiFlow={displayUiFlow}
            allUiScreens={uiFlow.screens}
            controlBindings={controlBindings}
            mapHudContext={activeMapHudContext}
            onUpdateControlBindings={(next) => {
              setControlBindings(cloneControlBindings(next));
              setStatusMessage('Updated map control bindings (save map to persist).');
            }}
            selectedUiScreenId={selectedUiScreenId}
            editingUiScreenId={editingUiScreenId}
            selectedUiDomElementId={selectedUiDomElementId}
            selectedUiConnectionId={selectedUiConnectionId}
            pendingConnectSourceId={pendingConnectSourceId}
            snapUiToGrid={snapUiToGrid}
            showUiArrowLabels={showUiArrowLabels}
            uiSignalLog={uiSignalLog}
            onSelectUiScreen={handleSelectUiScreen}
            onEditUiScreen={handleEditUiScreen}
            onOpenUiScreenFile={handleOpenUiScreenFileInScript}
            onSelectUiDomElement={setSelectedUiDomElementId}
            onUpdateEditingScreenElements={handleUpdateEditingScreenElements}
            onCreateUiConnectionQuick={handleCreateUiConnectionQuick}
            onSelectUiConnection={handleSelectUiConnection}
            onToggleUiScreenVisible={handleToggleUiScreenVisible}
            onCreateUiScreen={handleCreateUiScreen}
            onDeleteUiScreen={handleDeleteUiScreen}
            onUpdateUiScreen={handleUpdateUiScreen}
            onUpdateUiConnection={handleUpdateUiConnection}
            onToggleUiConnectionEnabled={handleToggleUiConnectionEnabled}
            onDeleteUiConnection={handleDeleteUiConnection}
            onStartUiConnectFrom={(screenId) => {
              setActiveTool('add');
              setPendingConnectSourceId(screenId);
              setStatusMessage(`Connecting from "${screenId}" — click any target screen.`);
            }}
            onTestUiEmitSignal={handleTestUiEmitSignal}
            onSnapUiToGridChange={setSnapUiToGrid}
            onShowUiArrowLabelsChange={setShowUiArrowLabels}
            onToggleUiAddConnectionTool={() => {
              const nextTool = activeTool === 'add' ? 'select' : 'add';
              setActiveTool(nextTool);
              if (nextTool !== 'add') setPendingConnectSourceId(null);
              setStatusMessage(
                nextTool === 'add'
                  ? 'New Connection tool active — click source then target screen.'
                  : 'Select & Move tool active.'
              );
            }}
            onAutoLayoutUiFlow={handleAutoLayoutUiFlow}
            onResetDefaultUiFlow={handleResetDefaultUiFlow}
            onClearUiSignalLog={() => uiSignalBus.clearLog()}
            audioSamples={audioSamples}
            selectedSample={selectedSample}
            selectedSampleId={selectedSampleId}
            sampleSynth={sampleSynth}
            isBakingSample={isBakingSample}
            onSelectSample={(id) => {
              stopSamplePlayback();
              setSelectedSampleId(id);
            }}
            onCreateSynthSample={handleCreateSynthSample}
            onCreateRecordedSample={handleCreateRecordedSample}
            onDuplicateSample={handleDuplicateSample}
            onDeleteSample={handleDeleteSample}
            onRenameSample={handleRenameSample}
            onPlaySampleById={handlePlaySampleById}
            onUpdateSampleMeta={handleUpdateSampleMeta}
            onChangeSampleSynth={handleChangeSampleSynth}
            onApplySamplePreset={handleApplySamplePreset}
            onBakeSelectedSampleToWebm={() => void handleBakeSelectedSampleToWebm()}
            onDownloadSelectedSampleWebm={handleDownloadSelectedSampleWebm}
            onTriggerImportAudioFile={() => audioFileInputRef.current?.click()}
            soundtrack={soundtrack}
            midiSong={activeMidiSong}
            midiActiveInstrumentId={midiResolvedInstrumentId}
            onUpdateMidiSong={(updater) => handleUpdateActiveMidiSong(updater)}
            onToggleSoundtrackAutoPlay={(autoPlay) =>
              commitSoundtrackChange((st) => ({ ...st, autoPlayInGame: autoPlay }))
            }
            onClearMidiSongNotes={() => {
              handleUpdateActiveMidiSong((cur) => ({ ...cur, notes: [] }));
              setStatusMessage(`Cleared all notes from "${activeMidiSong.name}".`);
            }}
            onSelectMidiSong={(songId) => {
              stopMidiPlayback(true);
              setActiveMidiSongId(songId);
              const found = soundtrack.songs.find((s) => s.id === songId);
              setActiveMidiInstrumentId(found?.instruments[0]?.id ?? '');
            }}
            onSetMapSoundtrackSong={(songId) => {
              commitSoundtrackChange((st) => ({ ...st, activeSongId: songId }));
              const chosen = soundtrack.songs.find((s) => s.id === songId);
              setStatusMessage(`Set "${chosen?.name ?? songId}" as active Map Soundtrack.`);
            }}
            onCreateMidiSong={() => {
              const created = createEmptyMidiSong(soundtrack.songs.length + 1, audioSamples);
              commitSoundtrackChange((st) => ({ ...st, songs: [...st.songs, created] }));
              setActiveMidiSongId(created.id);
              setActiveMidiInstrumentId(created.instruments[0]?.id ?? '');
              setStatusMessage(`Created new song "${created.name}".`);
            }}
            onDuplicateMidiSong={(songId) => {
              const src = soundtrack.songs.find((s) => s.id === songId);
              if (!src) return;
              const copy: MapMidiSong = {
                ...cloneMidiSong(src),
                id: `song_${Date.now().toString(36)}`,
                name: `${src.name} Copy`,
              };
              commitSoundtrackChange((st) => ({ ...st, songs: [...st.songs, copy] }));
              setActiveMidiSongId(copy.id);
              setStatusMessage(`Duplicated "${src.name}".`);
            }}
            onDeleteMidiSong={(songId) => {
              if (soundtrack.songs.length <= 1) return;
              commitSoundtrackChange((st) => {
                const nextSongs = st.songs.filter((s) => s.id !== songId);
                const nextActive =
                  st.activeSongId === songId ? nextSongs[0]?.id : st.activeSongId;
                return { ...st, activeSongId: nextActive, songs: nextSongs };
              });
              if (activeMidiSongId === songId) {
                const fallback = soundtrack.songs.find((s) => s.id !== songId);
                setActiveMidiSongId(fallback?.id ?? '');
                setActiveMidiInstrumentId(fallback?.instruments[0]?.id ?? '');
              }
            }}
            onLoadStarterKondoSong={handleLoadStarterKondoSong}
            onChangeMidiQuantize={(grid) =>
              handleUpdateActiveMidiSong((cur) => ({ ...cur, quantize: grid }))
            }
            onQuantizeAllMidiNotes={handleQuantizeAllMidiNotes}
            onTransposeMidiSong={handleTransposeMidiSong}
            onGenerateMidiSong={handleGenerateMidiSong}
            onLoadSnesSamplePack={handleLoadSnesSamplePack}
            onSelectMidiInstrument={(id) => setActiveMidiInstrumentId(id)}
            onAddMidiInstrument={() => {
              const fallbackSample = audioSamples[0];
              if (!fallbackSample) return;
              const newInst: MapMidiInstrument = {
                id: `inst_${Date.now().toString(36)}`,
                name: fallbackSample.name,
                sampleId: fallbackSample.id,
                spriteKey: fallbackSample.iconSpriteKey ?? 'orbBlue',
                baseMidiNote: fallbackSample.baseMidiNote ?? 60,
                volume: 0.85,
                transpose: 0,
              };
              handleUpdateActiveMidiSong((cur) => ({
                ...cur,
                instruments: [...cur.instruments, newInst],
              }));
              setActiveMidiInstrumentId(newInst.id);
            }}
            onDeleteMidiInstrument={(instrumentId) => {
              if (activeMidiSong.instruments.length <= 1) return;
              handleUpdateActiveMidiSong((cur) => ({
                ...cur,
                instruments: cur.instruments.filter((i) => i.id !== instrumentId),
                notes: cur.notes.filter((n) => n.instrumentId !== instrumentId),
              }));
              if (midiResolvedInstrumentId === instrumentId) {
                const nextInst = activeMidiSong.instruments.find((i) => i.id !== instrumentId);
                setActiveMidiInstrumentId(nextInst?.id ?? '');
              }
            }}
            onUpdateMidiInstrument={(instrumentId, patch) =>
              handleUpdateActiveMidiSong((cur) => ({
                ...cur,
                instruments: cur.instruments.map((i) =>
                  i.id === instrumentId ? { ...i, ...patch } : i
                ),
              }))
            }
            onAuditionMidiInstrument={(instrumentId) =>
              handleAuditionMidiNote(60, instrumentId, 0.88)
            }
            frameAnimationsLibrary={frameAnimations}
            activeFrameAnimation={activeFrameAnimation}
            selectedFrameTrackId={selectedFrameTrackId}
            selectedFrameKeyframeId={selectedFrameKeyframeId}
            frameShowGrid={frameShowGrid}
            frameSnapEnabled={frameSnapEnabled}
            onSelectFrameAnimation={handleSelectFrameAnimation}
            onCreateFrameAnimation={handleCreateFrameAnimation}
            onDuplicateFrameAnimation={handleDuplicateFrameAnimation}
            onDeleteFrameAnimation={handleDeleteFrameAnimation}
            onRestoreBuiltinIdleAttack={handleRestoreBuiltinIdleAttack}
            onUpdateFrameAnimationMeta={handleUpdateFrameAnimationMeta}
            onToggleFrameGrid={() => setFrameShowGrid((v) => !v)}
            onToggleFrameSnap={() => setFrameSnapEnabled((v) => !v)}
            onUpdateFrameKeyframeTransition={(trackId, kfId, transition) =>
              handleUpdateFrameKeyframe(trackId, kfId, { transition })
            }
            onApplyEasingToFrameTrack={handleApplyEasingToFrameTrack}
            onUpdateFrameKeyframe={handleUpdateFrameKeyframe}
            onInsertFrameSpriteSequence={handleInsertFrameSpriteSequence}
            onDuplicateFrameKeyframe={handleDuplicateFrameKeyframe}
            onDeleteFrameKeyframe={handleDeleteFrameKeyframe}
            onAuditionFrameAudioEvent={triggerFrameAudioKey}
          />
        </div>

        <EditorPanelModal
          editorPanel={editorPanel}
          currentMapId={baseMap.id}
          inGameMaps={inGameMaps}
          saveMapName={saveMapName}
          saveMapError={saveMapError}
          onClose={() => setEditorPanel(null)}
          onLoadInGameMap={persistence.handleLoadInGameMap}
          onDeleteInGameMap={persistence.handleDeleteInGameCustomMap}
          onSaveMapNameChange={(name) => {
            setSaveMapName(name);
            if (saveMapError) setSaveMapError('');
          }}
          onConfirmSaveInGame={persistence.handleConfirmSaveInGame}
        />

        {pendingImportFile && (
          <GameImportPickerModal
            candidates={pendingImportFile.candidates}
            fileName={pendingImportFile.fileName}
            onPickCandidate={(candidate) => {
              const name = pendingImportFile.fileName;
              setPendingImportFile(null);
              persistence.loadImportedCandidateIntoEditor(candidate, name);
            }}
            onCancel={() => setPendingImportFile(null)}
          />
        )}

        {editorPanel === 'mapSettings' && (
          <GameSettingsModal
            open
            baseMap={baseMap}
            sprites={editGame ? combinedAtlasSprites : mapAtlasManifest.sprites}
            customSprites={customSprites}
            onClose={() => setEditorPanel(null)}
            onApplySettings={(updated) => {
              const hydratedUpdated = hydrateEditorGameData(updated);
              const nextEditGame = Boolean(getGameSettings(hydratedUpdated).editGame);
              setBaseMap(hydratedUpdated);
              if (hydratedUpdated.customSprites) {
                const mergedSprites = {
                  ...latestCustomSpritesRef.current,
                  ...hydratedUpdated.customSprites,
                };
                latestCustomSpritesRef.current = mergedSprites;
                setCustomSprites(mergedSprites);
              }
              if (!nextEditGame && editGame) {
                if (activeSpriteCollectionRef.current === 'game') {
                  const firstMapKey = mapAtlasManifest.sprites[0]?.key ?? '';
                  activeSpriteCollectionRef.current = 'map';
                  setActiveSpriteCollection('map');
                  setSelectedImageSpriteKey(firstMapKey);
                  setSelectedImageSpriteKeys(firstMapKey ? [firstMapKey] : []);
                  setImageWorkspaceKey(firstMapKey);
                  setSelectedPixelArea(null);
                  setImageSelectionBox(null);
                }
                setOpenScriptTabs((prev) => {
                  const filtered = prev.filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX));
                  return filtered.length > 0 ? filtered : getDefaultOpenScriptPaths(scriptStore);
                });
                setActiveScriptPath((curr) =>
                  curr.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)
                    ? curr
                    : getDefaultOpenScriptPaths(scriptStore)[0] ?? ''
                );
                const nextVisibleUi = filterUiFlowGraphForEditor(uiFlow, false);
                setSelectedUiScreenId((cur) =>
                  cur && nextVisibleUi.screens.some((s) => s.id === cur)
                    ? cur
                    : nextVisibleUi.screens[0]?.id ?? null
                );
                setEditingUiScreenId((cur) =>
                  cur && nextVisibleUi.screens.some((s) => s.id === cur) ? cur : null
                );
                setSelectedUiConnectionId((cur) =>
                  cur && nextVisibleUi.connections.some((c) => c.id === cur) ? cur : null
                );
                setPendingConnectSourceId((cur) =>
                  cur && nextVisibleUi.screens.some((s) => s.id === cur) ? cur : null
                );
              }
              setLayerSettings((curr) => ({
                ...curr,
                path: {
                  ...curr.path,
                  width: hydratedUpdated.lane.halfWidth * 2,
                },
              }));
              setSnapshot((curr) => {
                const maxX = hydratedUpdated.world.tilesX;
                const maxY = hydratedUpdated.world.tilesY;
                const next = cloneSnapshot(curr);
                for (const key of Object.keys(next.paintedTiles)) {
                  const [c, r] = key.split(',').map(Number);
                  if (c < 0 || r < 0 || c >= maxX || r >= maxY) delete next.paintedTiles[key];
                }
                for (const key of Object.keys(next.paintedDebris)) {
                  const [c, r] = key.split(',').map(Number);
                  if (c < 0 || r < 0 || c >= maxX || r >= maxY) delete next.paintedDebris[key];
                }
                for (const [layerId, tiles] of Object.entries(next.customLayerTiles)) {
                  next.customLayerTiles[layerId] = tiles.filter((key) => {
                    const [c, r] = key.split(',').map(Number);
                    return c >= 0 && r >= 0 && c < maxX && r < maxY;
                  });
                }
                return next;
              });
              setStatusMessage(
                `Applied settings for "${hydratedUpdated.name}" (${hydratedUpdated.world.tilesX}×${hydratedUpdated.world.tilesY} tiles · ${hydratedUpdated.world.cellSize}px cell · Edit Game ${nextEditGame ? 'ON' : 'OFF'}).`
              );
            }}
          />
        )}

        <footer className="rpg-well px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#d4c3a2] shrink-0">
          <span className="truncate text-[#ffe9b3]">{statusMessage}</span>
          <span className="font-rpg-num text-[9px] text-[#b7ab9a] whitespace-nowrap">
            {editorMode === 'image'
              ? `TOOL: ${
                  activeTool === 'brush'
                    ? 'DRAW'
                    : activeTool === 'fill'
                      ? 'FILL'
                      : activeTool === 'eyedropper'
                        ? 'PICK'
                        : activeTool === 'eraser'
                          ? 'ERASE'
                          : 'SELECT'
                } · SPRITE: ${(selectedImageSprite?.key ?? 'NONE').toUpperCase()} · EDITED: ${
                  Object.keys(customSprites).length
                }`
              : editorMode === 'atlas'
                ? `ATLAS · SPRITES: ${atlasManifest.sprites.length} · GRID: ${atlasManifest.grid.cols} COLS (${atlasManifest.grid.cellW}×${atlasManifest.grid.cellH})`
                : editorMode === 'frame'
                  ? `FRAME · ANIMS: ${frameAnimations.animations.length} · ACTIVE: ${
                      activeFrameAnimation?.name?.toUpperCase() ?? 'NONE'
                    } · ${(activeFrameAnimation?.duration ?? 0).toFixed(2)}S`
                : editorMode === 'actions'
                  ? `ACTIONS · RULES: ${mapActions.length} (${
                      mapActions.filter((r) => r.enabled).length
                    } ACTIVE)`
                  : editorMode === 'sample'
                    ? `SAMPLE · SAMPLES: ${audioSamples.length} · ACTIVE: ${
                        selectedSample?.name ?? 'NONE'
                      } · WEBM: ${formatBytesCompact(selectedSample?.audioWebmBase64)}`
                    : editorMode === 'midi'
                      ? `MIDI · SONG: ${activeMidiSong.name.toUpperCase()} · ${activeMidiSong.bpm} BPM · NOTES: ${
                          activeMidiSong.notes.length
                        } · Q ${activeMidiSong.quantize}`
                      : editorMode === 'ui'
                      ? `UI · SCREENS: ${displayUiFlow.screens.length} · LINKS: ${
                          displayUiFlow.connections.filter((c) => c.enabled).length
                        }/${displayUiFlow.connections.length}`
                      : editorMode === 'script'
                        ? `SCRIPT · FILES: ${
                            editGame
                              ? scriptStore.getEditablePaths().length
                              : scriptStore
                                  .getEditablePaths()
                                  .filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)).length
                          } · TABS: ${openScriptTabs.length} · MODIFIED: ${
                            editGame
                              ? scriptStore.getModifiedPaths().length
                              : scriptStore
                                  .getModifiedPaths()
                                  .filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)).length
                          }`
                        : `TOOL: ${activeTool.toUpperCase()} · ACTIVE: ${activeBrush.label.toUpperCase()} · TILES: ${
                            paintedTileEntries.length
                          } · OBJECTS: ${snapshot.placedItems.length}`}
          </span>
        </footer>
      </section>
    </div>
  );
};
