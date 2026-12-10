import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ClipboardPaste,
  Copy,
  Download,
  Eraser,
  FolderOpen,
  Grid3X3,
  Image as ImageIcon,
  Minus,
  MousePointer2,
  Paintbrush,
  PaintBucket,
  Plus,
  Route,
  Save,
  Scissors,
  Sliders,
  Workflow,
  X,
  Trees,
} from 'lucide-react';
import SPRITE_COLLECTION from '../../../assets/sprite-collection.json';
import {
  AUTOTILE_SLOT_ORDER,
  AutotileSetDef,
  AutotileSlot,
  DEFAULT_AUTOTILE_SETS,
  optimizeSpriteGridLayout,
  packSpritesFixedGrid,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteGridConfig,
} from '../../game/atlas';
import { resolveAutotileSet } from '../../game/autotile';
import {
  CELL_SIZE,
  cloneMapData,
  CustomTileLayerDef,
  decodeCustomLayerTiles,
  DEFAULT_MAP_DATA,
  getMapPaths,
  getMapSettings,
  MapCustomUnitDef,
  MapData,
  MapEditorLayerSettings,
  MapPath,
  MapPathScatterSettings,
  MapTerrainTileLayerSettings,
  WORLD_HEIGHT,
  WORLD_TILES_X,
  WORLD_TILES_Y,
  WORLD_WIDTH,
} from '../../game/constants';
import {
  cloneMapActionRules,
  createDefaultMapActionRules,
  createEmptyMapActionRule,
  createRuleElementId,
  isPointInClosedPolygon,
  MapActionRule,
  RuleUnitKindFilter,
} from '../../game/mapActions';
import {
  deleteCustomInGameMap,
  extractMapCandidatesFromJsonText,
  getInGameMaps,
  ImportedMapCandidate,
  InGameMapEntry,
  saveCustomInGameMap,
} from '../../game/mapStorage';
import { buildNavigationGrid, VectorFlowField } from '../../game/pathfinding';
import { getSpriteDataUrl } from '../../game/sprites';
import { MapImportPickerModal } from '../MapImportPickerModal';
import {
  ActionLayerOptions,
  ActionLayersBox,
  ActionPropertiesSection,
  ActionRuleEditorBox,
  ActionsSvgLayer,
  EditorPanelModal,
} from './actions';
import {
  AtlasAutotileSection,
  AtlasGridOptions,
  AtlasPropertiesSection,
  AtlasSpriteCollection,
  AtlasViewport,
  createStarterAutotileSlotDataUrl,
  normalizeSpriteCollectionManifest,
} from './atlas';
import {
  applyCutPathFromBaseMap,
  cloneRuleForClipboard,
  collectAllEntitiesInObjectLayer,
  computeImageRegionFromBox,
  copyPathsFromSelection,
  copyTilesFromMap,
  cutTilesFromSnapshot,
  EditorClipboardData,
  isClipboardCompatibleWithMode,
  pastePathFromClipboard,
  pasteTilesToSnapshot,
  serializeEntitiesToClipboardItems,
  snapCoordToTileCenter,
} from './clipboard';
import {
  collectObjectsInSelection,
  eraseAtPointSnapshot,
  ObjectEditorPanel,
  ObjectLayerOptions,
  ObjectLayersBox,
  ObjectPaletteControls,
  ObjectsSvgLayer,
  placeObjectSnapshot,
} from './object';
import {
  createBlankSpriteDataUrl,
  exportSpriteCollectionSheet,
  getCanvasPixelCoords,
  ImageBox,
  InspectedPixel,
  normalizeHexColor,
  PAINT_PALETTE_COLORS,
  PaintColorPalette,
  PaintLayerOptions,
  PaintLayersBox,
  PaintPropertiesSection,
  PaintSpriteCollection,
  PaintViewport,
  rgbToHex,
} from './paint';
import {
  applyPathPaintSnapshot,
  buildFlowFieldArrowPaths,
  buildPathEntity,
  buildPathPointEntity,
  findPathLineHit,
  findPathPointHit,
  getProceduralMapObjects,
  PathLayerOptions,
  PathLayersBox,
  PathPaintPanel,
  PathPropertiesSection,
  PathSvgLayer,
  UnitsScatterControls,
} from './path';
import {
  applyTileAreaSnapshot,
  buildInspectedTileEntity,
  floodFillTileSnapshot,
  getDefaultTileKindFromMap,
  paintTileSnapshot,
  TileArea,
  TilesLayerOptions,
  TilesLayersBox,
  TilesPalettePanel,
  TilesSvgLayer,
} from './tiles';
import {
  ActionPickTarget,
  ALL_PALETTE_ITEMS,
  cloneSnapshot,
  customUnitDefToPaletteItem,
  DEBRIS_ITEMS,
  DEFAULT_OBJECT_LAYERS_VISIBLE,
  EDITOR_MAP_STORAGE_KEY,
  EditorLayerMode,
  EditorMode,
  EditorPanel,
  EditorSnapshot,
  EditorToolId,
  EMPTY_SNAPSHOT,
  getLayerSettings,
  getMirrorAxisLabel,
  getMirrorGuideLines,
  hydrateEditorMapData,
  hydrateObjectOverridesFromMap,
  ImageSpriteLayer,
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
  serializeEditedMapData,
  syncLaneFromPaths,
  TERRAIN_ITEMS,
  TERRAIN_SPRITE_IDS,
  TILE_MODE_ITEMS,
  UNIT_ITEMS,
  UnitTab,
  ZOOM_LEVELS,
} from './types';
import { MapSettingsModal } from './settingsModal';

function findClosedPathHit(paths: MapPath[], px: number, py: number): MapPath | null {
  let bestPath: MapPath | null = null;
  let bestArea = Infinity;
  for (const path of paths) {
    if (!path.closed || path.points.length < 3) continue;
    if (!isPointInClosedPolygon(px, py, path.points)) continue;
    let twiceArea = 0;
    for (let i = 0; i < path.points.length; i++) {
      const curr = path.points[i];
      const next = path.points[(i + 1) % path.points.length];
      twiceArea += curr.x * next.y - next.x * curr.y;
    }
    const area = Math.abs(twiceArea) / 2;
    if (area < bestArea) {
      bestArea = area;
      bestPath = path;
    }
  }
  return bestPath;
}

interface MapEditorMenuProps {
  onBack: () => void;
  onTestMap: (mapData: MapData) => void;
  onSavedMap?: (savedMap: MapData) => void;
  onMapNameChange?: (mapName: string) => void;
  initialMap?: MapData | null;
}

export const MapEditorMenu: React.FC<MapEditorMenuProps> = ({
  onBack,
  onTestMap,
  onSavedMap,
  onMapNameChange,
  initialMap,
}) => {
  const [baseMap, setBaseMap] = useState<MapData>(() =>
    hydrateEditorMapData(initialMap ?? DEFAULT_MAP_DATA)
  );
  const worldCellSize = baseMap.world?.cellSize || CELL_SIZE;
  const worldTilesX = baseMap.world?.tilesX || WORLD_TILES_X;
  const worldTilesY = baseMap.world?.tilesY || WORLD_TILES_Y;
  const worldWidth = worldTilesX * worldCellSize;
  const worldHeight = worldTilesY * worldCellSize;
  const mirrorAxis = getMapSettings(baseMap).mirrorAxis;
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
  const [editorMode, setEditorMode] = useState<EditorMode>('tiles');
  const [editorPanel, setEditorPanel] = useState<EditorPanel>(null);
  const [pendingImportFile, setPendingImportFile] = useState<{
    fileName: string;
    candidates: ImportedMapCandidate[];
  } | null>(null);
  const [inGameMaps, setInGameMaps] = useState<InGameMapEntry[]>(() => getInGameMaps());
  const [saveMapName, setSaveMapName] = useState('');
  const [saveMapError, setSaveMapError] = useState('');
  const [customUnits, setCustomUnits] = useState<MapCustomUnitDef[]>(
    () => initialMap?.customUnits?.map((unit) => ({ ...unit })) ?? []
  );
  const [removedPaletteUnitIds, setRemovedPaletteUnitIds] = useState<string[]>(
    () => (initialMap?.removedPaletteUnitIds ? [...initialMap.removedPaletteUnitIds] : [])
  );
  const [snapObjectsToGrid, setSnapObjectsToGrid] = useState(true);
  const [snapPathsToGrid, setSnapPathsToGrid] = useState(true);
  const [editorClipboard, setEditorClipboard] = useState<EditorClipboardData | null>(null);
  const [objectOverrides, setObjectOverrides] = useState<Record<string, ObjectOverride>>(() =>
    hydrateObjectOverridesFromMap(initialMap ?? DEFAULT_MAP_DATA, [
      ...ALL_PALETTE_ITEMS,
      ...(initialMap?.customUnits ?? []).map(customUnitDefToPaletteItem),
    ])
  );
  const [objectEditorItemId, setObjectEditorItemId] = useState('roTree');
  const [atlasManifest, setAtlasManifest] = useState<SpriteCollectionManifest>(() =>
    normalizeSpriteCollectionManifest(
      (initialMap?.atlasLayout ?? SPRITE_COLLECTION) as Partial<SpriteCollectionManifest>
    )
  );
  const [customSprites, setCustomSprites] = useState<Record<string, string>>(() => ({
    ...initialMap?.customSprites,
  }));
  const initialSpriteKey =
    atlasManifest.sprites[0]?.key ?? SPRITE_COLLECTION.sprites[0]?.key ?? 'roTree';
  const [selectedImageSpriteKey, setSelectedImageSpriteKey] = useState(initialSpriteKey);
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
    initialMap?.actions ? cloneMapActionRules(initialMap.actions) : createDefaultMapActionRules()
  );
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(() => {
    const initialRules = initialMap?.actions ?? createDefaultMapActionRules();
    return initialRules[0]?.id ?? null;
  });
  const [pickTarget, setPickTarget] = useState<ActionPickTarget>(null);
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [selectedLayerKey, setSelectedLayerKey] = useState<LayerKey>('terrain');
  const [selectedTileLayerId, setSelectedTileLayerId] = useState<string>('grass');
  const [layerSettings, setLayerSettings] = useState<MapEditorLayerSettings>(() =>
    getLayerSettings(initialMap ?? DEFAULT_MAP_DATA)
  );
  const [zoomIndexByMode, setZoomIndexByMode] = useState<Record<EditorMode, number>>({
    image: 2,
    atlas: 2,
    tiles: 2,
    paths: 2,
    objects: 2,
    actions: 2,
  }); // 100% per mode
  const zoomIndex = zoomIndexByMode[editorMode];
  const editorModeRef = useRef<EditorMode>(editorMode);
  editorModeRef.current = editorMode;
  const setZoomIndexForCurrentMode = (updater: number | ((current: number) => number)) => {
    const mode = editorModeRef.current;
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
    terrainLane: !(initialMap ?? DEFAULT_MAP_DATA)?.editorLayers?.tiles?.laneDeleted,
    lane: true,
    obstacles: true,
    buildings: true,
    camps: true,
  });
  const [objectLayersVisible, setObjectLayersVisible] = useState<Record<ObjectLayerKey, boolean>>(() => ({
    ...DEFAULT_OBJECT_LAYERS_VISIBLE,
  }));
  const [hoverCoords, setHoverCoords] = useState<{
    x: number;
    y: number;
    col: number;
    row: number;
  } | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<SelectedMapEntity>(() => ({
    source: 'none',
    title: initialMap?.name ?? DEFAULT_MAP_DATA.name,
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
    return base;
  });
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);
  const [imageUndoStack, setImageUndoStack] = useState<
    Array<{ spriteKey: string; customSprites: Record<string, string> }>
  >([]);
  const [imageRedoStack, setImageRedoStack] = useState<
    Array<{ spriteKey: string; customSprites: Record<string, string> }>
  >([]);
  const [atlasUndoStack, setAtlasUndoStack] = useState<
    Array<{
      manifest: SpriteCollectionManifest;
      customSprites: Record<string, string>;
      selectedSpriteKey: string;
    }>
  >([]);
  const [atlasRedoStack, setAtlasRedoStack] = useState<
    Array<{
      manifest: SpriteCollectionManifest;
      customSprites: Record<string, string>;
      selectedSpriteKey: string;
    }>
  >([]);
  const latestAtlasManifestRef = useRef(atlasManifest);
  latestAtlasManifestRef.current = atlasManifest;
  const latestSelectedSpriteKeyRef = useRef(selectedImageSpriteKey);
  latestSelectedSpriteKeyRef.current = selectedImageSpriteKey;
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
  const middlePanRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const isPaintingRef = useRef(false);
  const strokePaintedKeysRef = useRef<Set<string>>(new Set());
  const selectionDragRef = useRef<SelectionDrag | null>(null);
  const objectDragRef = useRef<{
    startX: number;
    startY: number;
    entities: SelectedMapEntity[];
    initialSnapshot: EditorSnapshot;
    initialBaseMap: MapData;
    moved: boolean;
  } | null>(null);
  const imageSelectionDragRef = useRef<{ x: number; y: number } | null>(null);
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
    tiles: { left: 0, top: 0 },
    paths: { left: 0, top: 0 },
    objects: { left: 0, top: 0 },
    actions: { left: 0, top: 0 },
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

  const [statusMessage, setStatusMessage] = useState<string>(
    'Paint Terrain tiles, place Props or Units, or Save / Load / Test your map.'
  );
  const selectedImageSprite = atlasManifest.sprites.find(
    (sprite) => sprite.key === selectedImageSpriteKey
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
      ? [{ id: `layer-base-${imageWorkspaceKey}`, spriteKey: imageWorkspaceKey, visible: true, opacity: 1 }]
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
      if (event.deltaY === 0) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1 : -1;
      setZoomIndexForCurrentMode((current) => current + delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onWindowMouseMove = (event: MouseEvent) => {
      const pan = middlePanRef.current;
      const el = viewportScrollRef.current;
      if (!pan || !el) return;
      el.scrollLeft = pan.scrollLeft - (event.clientX - pan.startX);
      el.scrollTop = pan.scrollTop - (event.clientY - pan.startY);
      scrollByModeRef.current[editorModeRef.current] = {
        left: el.scrollLeft,
        top: el.scrollTop,
      };
    };
    const onWindowMouseUp = (event: MouseEvent) => {
      if (event.button === 1 || middlePanRef.current) {
        middlePanRef.current = null;
      }
    };
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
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
    image.src =
      latestCustomSpritesRef.current[selectedImageSprite.key] ??
      getSpriteDataUrl(selectedImageSprite.key);

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [editorMode, selectedImageSprite, imageReloadNonce]);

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
    return atlasManifest.sprites
      .filter(
        (s) =>
          s.category === 'tiles' &&
          !TERRAIN_SPRITE_IDS.has(s.key) &&
          !s.autotileSlot
      )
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
  }, [atlasManifest.sprites, worldCellSize]);
  const allTileItems = useMemo<PaletteItem[]>(
    () => [...grassTerrainItems, ...stoneTerrainItems, ...extraTerrainItems],
    [grassTerrainItems, stoneTerrainItems, extraTerrainItems]
  );
  const autotileSpriteKeys = useMemo(
    () =>
      atlasManifest.sprites
        .filter((s) => s.category === 'auto-tiles')
        .map((s) => ({ key: s.key, label: s.key })),
    [atlasManifest.sprites]
  );
  const availableTileIds = useMemo(
    () => allTileItems.map((item) => item.id),
    [allTileItems]
  );
  const selectedRule = useMemo(
    () => mapActions.find((rule) => rule.id === selectedRuleId) ?? null,
    [mapActions, selectedRuleId]
  );
  const visibleUnitItems = useMemo(() => {
    if (editorMode === 'objects') {
      if (unitTab === 'props') return PROP_ITEMS;
      if (unitTab === 'debris') return DEBRIS_ITEMS;
      return activeUnitItems.filter((item) => item.unitTab === unitTab);
    }
    if (editorMode === 'paths') {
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
    () => getProceduralMapObjects(baseMap, layerSettings, mirrorSymmetry, mirrorAxis),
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

  const mapPaths = useMemo(() => getMapPaths(baseMap), [baseMap]);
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
    if (!hasPerPathScatter && mapPaths[0]?.id === selectedPathObj.id && layerSettings.objects.procedural) {
      return layerSettings.objects;
    }
    return {
      procedural: false,
      spreadCount: layerSettings.objects.spreadCount,
      unitTypes: [...layerSettings.objects.unitTypes],
      pattern: layerSettings.objects.pattern,
    };
  }, [selectedPathObj, mapPaths, layerSettings.objects]);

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
      const next = cloneMapData(current);
      const currentPaths = getMapPaths(next);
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

  const selectedPathScatteredObjects = useMemo(() => {
    if (!selectedPathObj) return [];
    const prefix = `procedural-${selectedPathObj.id}-`;
    return proceduralObjects.filter((obj) => obj.id.startsWith(prefix));
  }, [proceduralObjects, selectedPathObj]);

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
    const created = createEmptyMapActionRule(mapActions.length + 1);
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
    const defaults = createDefaultMapActionRules();
    setMapActions(defaults);
    setSelectedRuleId(defaults[0]?.id ?? null);
    setPickTarget(null);
    setStatusMessage('Restored default MOBA map action rules.');
  };


  const icons = useMemo(
    () => ({
      map: getSpriteDataUrl('ui_icon_map'),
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
    []
  );

  const tileSpriteUrls = useMemo(() => {
    const urls: Record<string, string> = {};
    for (const sprite of atlasManifest.sprites) {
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
  }, [atlasManifest.sprites, activeUnitItems, customSprites, objectOverrides]);

  const getEditorSpriteDimensions = (
    spriteKey: string,
    fallback?: { width: number; height: number }
  ) => {
    const item = allEditorPaletteItems.find((candidate) => candidate.spriteKey === spriteKey);
    const override = item ? objectOverrides[item.id] : objectOverrides[spriteKey];
    if (override?.drawSize) {
      return { width: override.drawSize, height: override.drawSize };
    }
    const dimensions =
      baseMap.propDrawSizes[spriteKey] ??
      fallback ?? {
        width: item?.drawSize ?? 48,
        height: item?.drawSize ?? 48,
      };
    return dimensions;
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

  const buildEditedMapData = (): MapData =>
    serializeEditedMapData({
      baseMap,
      customSprites,
      atlasManifest,
      layerSettings,
      objectOverrides,
      customUnits,
      removedPaletteUnitIds,
      actions: mapActions,
      colorPalette: imagePaletteColors,
      snapshot,
      getProceduralObjects: (m, s) => getProceduralMapObjects(m, s, mirrorSymmetry, mirrorAxis),
    });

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

    const editedMap = serializeEditedMapData({
      baseMap,
      customSprites,
      atlasManifest,
      layerSettings,
      objectOverrides,
      customUnits,
      removedPaletteUnitIds,
      actions: mapActions,
      colorPalette: imagePaletteColors,
      snapshot,
      getProceduralObjects: (m, s) => getProceduralMapObjects(m, s, mirrorSymmetry, mirrorAxis),
    });
    const { jps } = buildNavigationGrid(editedMap);
    const field = new VectorFlowField(jps, targetPt.x, targetPt.y);
    return buildFlowFieldArrowPaths(field, jps);
  }, [
    showFlowArrows,
    baseMap,
    customSprites,
    atlasManifest,
    layerSettings,
    objectOverrides,
    customUnits,
    removedPaletteUnitIds,
    mapActions,
    imagePaletteColors,
    mirrorSymmetry,
    mirrorAxis,
    snapshot,
    mapPaths,
    selectedPathId,
    selectedEntity,
  ]);

  const loadMapIntoEditor = (mapData: MapData, status: string) => {
    const hydrated = hydrateEditorMapData(mapData);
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
    setAtlasManifest(loadedManifest);
    latestCustomSpritesRef.current = { ...hydrated.customSprites };
    setCustomSprites({ ...hydrated.customSprites });
    const nextSpriteKey = loadedManifest.sprites.some((s) => s.key === selectedImageSpriteKey)
      ? selectedImageSpriteKey
      : loadedManifest.sprites[0]?.key ?? 'roTree';
    setSelectedImageSpriteKey(nextSpriteKey);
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
    setSelectedRuleId(loadedActions[0]?.id ?? null);
    setPickTarget(null);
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
        error instanceof Error ? `Could not load map JSON: ${error.message}` : 'Could not load map JSON.'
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

  const commitSnapshot = (next: EditorSnapshot) => {
    setUndoStack((prev) => [...prev.slice(-29), cloneSnapshot(snapshot)]);
    setRedoStack([]);
    setSnapshot(next);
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
        { spriteKey: previous.spriteKey, customSprites: currentCustomSprites },
      ]);
      setImageUndoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = previous.customSprites;
      setCustomSprites(previous.customSprites);
      setSelectedImageSpriteKey(previous.spriteKey);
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
        },
      ]);
      setAtlasUndoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = previous.customSprites;
      setCustomSprites(previous.customSprites);
      setAtlasManifest(previous.manifest);
      setSelectedImageSpriteKey(
        previous.manifest.sprites.some((s) => s.key === previous.selectedSpriteKey)
          ? previous.selectedSpriteKey
          : previous.manifest.sprites[0]?.key ?? ''
      );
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
        { spriteKey: restored.spriteKey, customSprites: currentCustomSprites },
      ]);
      setImageRedoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = restored.customSprites;
      setCustomSprites(restored.customSprites);
      setSelectedImageSpriteKey(restored.spriteKey);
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
        },
      ]);
      setAtlasRedoStack((prev) => prev.slice(0, -1));
      latestCustomSpritesRef.current = restored.customSprites;
      setCustomSprites(restored.customSprites);
      setAtlasManifest(restored.manifest);
      setSelectedImageSpriteKey(
        restored.manifest.sprites.some((s) => s.key === restored.selectedSpriteKey)
          ? restored.selectedSpriteKey
          : restored.manifest.sprites[0]?.key ?? ''
      );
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
      const copied = copyTilesFromMap({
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
        const { nextBaseMap } = applyCutPathFromBaseMap({
          baseMap,
          pointRefsToCut,
          wholePathIdToCut,
        });
        setBaseMap(nextBaseMap);
        const remainingPaths = getMapPaths(nextBaseMap);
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
          selectedObjects.length > 0 || isObjectSource(selectedEntity.source)
            ? 'selected'
            : unitTab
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
        commitImageEdit(`Pasted ${editorClipboard.w}×${editorClipboard.h} px into "${selectedImageSprite.key}".`);
      };
      img.src = editorClipboard.dataUrl;
      return;
    }

    if (editorClipboard.mode === 'atlas') {
      pushAtlasUndo();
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
          curr && curr.mode === 'tiles'
            ? { ...curr, pasteCount: curr.pasteCount + 1 }
            : curr
        );
      }
      setStatusMessage(
        `Pasted ${appliedCount} tile${appliedCount === 1 ? '' : 's'} to ${activeTileLayerName}.`
      );
      return;
    }

    if (editorClipboard.mode === 'paths') {
      const currentPaths = getMapPaths(baseMap);
      const newPath = pastePathFromClipboard({
        clipboard: editorClipboard,
        existingPaths: currentPaths,
        snapPathsToGrid,
        world: { cellSize: worldCellSize, tilesX: worldTilesX, tilesY: worldTilesY },
      });
      const nextPaths = [...currentPaths, newPath];
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
      setSelectedPathId(newPath.id);
      setBoxSelectedEntities(newPath.points.map((_, idx) => buildPathPointEntity(newPath, idx)));
      setSelectedEntity(buildPathEntity(newPath, layerSettings.path.width));
      setEditorClipboard((curr) =>
        curr && curr.mode === 'paths'
          ? { ...curr, pasteCount: curr.pasteCount + 1 }
          : curr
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
        curr && curr.mode === 'objects'
          ? { ...curr, pasteCount: curr.pasteCount + 1 }
          : curr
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

  const undoHandlerRef = useRef(handleUndo);
  undoHandlerRef.current = handleUndo;
  const redoHandlerRef = useRef(handleRedo);
  redoHandlerRef.current = handleRedo;
  const copyHandlerRef = useRef(() => handleCopyOrCutSelection(false));
  copyHandlerRef.current = () => handleCopyOrCutSelection(false);
  const cutHandlerRef = useRef(() => handleCopyOrCutSelection(true));
  cutHandlerRef.current = () => handleCopyOrCutSelection(true);
  const pasteHandlerRef = useRef(handlePasteSelection);
  pasteHandlerRef.current = handlePasteSelection;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editorPanel !== null || pendingImportFile !== null) return;
      if (event.key === 'Escape' && pickTarget !== null) {
        event.preventDefault();
        setPickTarget(null);
        setStatusMessage('Cancelled map target pick.');
        return;
      }
      if (!event.ctrlKey && !event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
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
  }, [editorPanel, pendingImportFile, pickTarget]);

  const handleZoomOut = () => {
    setZoomIndexForCurrentMode((z) => z - 1);
  };

  const handleZoomIn = () => {
    setZoomIndexForCurrentMode((z) => z + 1);
  };

  const customTileLayers = useMemo(
    () => layerSettings.tiles.customLayers ?? [],
    [layerSettings.tiles.customLayers]
  );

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
        const next = cloneMapData(current);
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
    const nextPaths = getMapPaths(baseMap).map((path) =>
      path.id === pathId ? { ...path, name } : path
    );
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
    const nextPaths = getMapPaths(baseMap).map((path) =>
      path.id === pathId ? { ...path, visible: path.visible === false ? true : false } : path
    );
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
    const toggled = nextPaths.find((p) => p.id === pathId);
    if (toggled) {
      setStatusMessage(`${toggled.visible === false ? 'Hidden' : 'Shown'} ${toggled.name}.`);
    }
  };

  const handleCreateNewPath = () => {
    const currentPaths = getMapPaths(baseMap);
    const newPath: MapPath = {
      id: `path-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `Path ${currentPaths.length + 1}`,
      points: [],
      closed: false,
      visible: true,
    };
    const nextPaths = [...currentPaths, newPath];
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
    setSelectedPathId(newPath.id);
    setBoxSelectedEntities([]);
    setSelectedEntity(buildPathEntity(newPath, layerSettings.path.width));
    setActiveTool('addPoint');
    setStatusMessage(`Created ${newPath.name}. Click map with Add point to place waypoints.`);
  };

  const findMirroredTwinPath = (paths: MapPath[], target: MapPath): MapPath | null => {
    const mirrorIdA = target.id.endsWith('-mirror')
      ? target.id.slice(0, -'-mirror'.length)
      : `${target.id}-mirror`;
    const byId = paths.find((p) => p.id !== target.id && p.id === mirrorIdA);
    if (byId) return byId;
    if (target.points.length === 0) return null;
    const tol = Math.max(32, worldCellSize * 0.75);
    for (const candidate of paths) {
      if (candidate.id === target.id || candidate.points.length !== target.points.length) continue;
      const allMatch = target.points.every((pt, idx) => {
        const m = mirrorWorldPoint(pt.x, pt.y, worldWidth, worldHeight, mirrorAxis);
        const cPt = candidate.points[idx];
        const revPt = candidate.points[candidate.points.length - 1 - idx];
        return (
          Math.hypot(cPt.x - m.x, cPt.y - m.y) <= tol ||
          Math.hypot(revPt.x - m.x, revPt.y - m.y) <= tol
        );
      });
      if (allMatch) return candidate;
    }
    return null;
  };

  const handleDeletePathLayer = (pathId: string) => {
    const currentPaths = getMapPaths(baseMap);
    const target = currentPaths.find((p) => p.id === pathId);
    const twin = mirrorSymmetry && target ? findMirroredTwinPath(currentPaths, target) : null;
    const idsToDelete = new Set<string>([pathId, ...(twin ? [twin.id] : [])]);
    const nextPaths = currentPaths.filter((p) => !idsToDelete.has(p.id));
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
    setActiveTool('select');
    if (mode === 'actions') {
      setSelectedRuleId((cur) =>
        cur && mapActions.some((r) => r.id === cur) ? cur : mapActions[0]?.id ?? null
      );
      setStatusMessage('Action mode selected. Edit triggers, conditions, and actions in the panel.');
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
          const next = cloneMapData(current);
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
          const next = cloneMapData(current);
          const nextPaths = getMapPaths(next).map((path) => {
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
      const next = cloneMapData(current);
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

  const toWorldCoords = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const x = Math.round(nx * worldWidth);
    const y = Math.round(ny * worldHeight);
    const col = Math.max(0, Math.min(worldTilesX - 1, Math.floor(x / worldCellSize)));
    const row = Math.max(0, Math.min(worldTilesY - 1, Math.floor(y / worldCellSize)));
    return { x, y, col, row };
  };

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

  const selectPaletteItem = (item: PaletteItem) => {
    if (selectedLayerKey === 'lane' && item.paletteKind === 'terrain') {
      const included = !layerSettings.path.sprites.includes(item.id);
      toggleLayerSprite('path', item.id);
      setStatusMessage(
        `${included ? 'Added' : 'Removed'} ${item.label} ${included ? 'to' : 'from'} path paint.`
      );
      return;
    }

    if (
      selectedLayerKey === 'lane' &&
      item.paletteKind !== 'terrain'
    ) {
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
        `${alreadyIncluded ? 'Removed' : 'Added'} ${
          item.label
        } ${alreadyIncluded ? 'from' : 'to'} ${selectedPathObj.name} scatter.`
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
    const currentPaths = getMapPaths(baseMap);
    const target = currentPaths.find((p) => p.id === pathId);
    const twin = mirrorSymmetry && target ? findMirroredTwinPath(currentPaths, target) : null;
    const idsToToggle = new Set<string>([pathId, ...(twin ? [twin.id] : [])]);
    const nextPaths = currentPaths.map((p) => (idsToToggle.has(p.id) ? { ...p, closed } : p));
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
    const updated = nextPaths.find((p) => p.id === pathId);
    if (updated && selectedEntity.source === 'path' && selectedEntity.id === pathId) {
      setSelectedEntity(buildPathEntity(updated, layerSettings.path.width));
    }
    setStatusMessage(
      `${updated?.name ?? 'Path'} set to ${closed ? 'closed' : 'open'}${twin ? ' + mirrored' : ''}.`
    );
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
        const currentPaths = getMapPaths(baseMap);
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
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
          `Deleted ${boxSelectedEntities.length} selected path point(s)${mirrorSymmetry ? ' + mirrored' : ''}.`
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
              if (!obstacleIndices.has(idx) && Math.hypot(obs.x - m.x, obs.y - m.y) <= Math.max(24, obs.radius)) {
                obstacleIndices.add(idx);
              }
            });
          } else if (entity.source === 'building') {
            baseMap.buildings.landmarks.forEach((b, idx) => {
              if (!buildingIndices.has(idx) && Math.hypot(b.x - m.x, b.y - m.y) <= Math.max(24, b.radius)) {
                buildingIndices.add(idx);
              }
            });
          } else if (entity.source === 'camp') {
            const mc = baseMap.camps.find(
              (c) => !campIds.has(c.id) && Math.hypot(c.x - m.x, c.y - m.y) <= 44
            );
            if (mc) campIds.add(mc.id);
          } else if (entity.source === 'debris' && entity.id) {
            const [cStr, rStr] = entity.id.split(',');
            const mc = mirrorGridCell(Number(cStr), Number(rStr), worldTilesX, worldTilesY, mirrorAxis);
            debrisKeys.add(`${mc.col},${mc.row}`);
          }
        }
      }
      const removedCount =
        next.placedItems.filter((item) => placedIds.has(item.id)).length +
        [...obstacleIndices].filter((index) => !next.removedObstacleIndices.includes(index)).length +
        [...buildingIndices].filter((index) => !next.removedBuildingIndices.includes(index)).length +
        [...campIds].filter((id) => !next.removedCampIds.includes(id)).length +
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
      const currentPaths = getMapPaths(baseMap);
      const target = currentPaths.find((p) => p.id === selectedEntity.id);
      const twin = mirrorSymmetry && target ? findMirroredTwinPath(currentPaths, target) : null;
      const idsToDelete = new Set<string>([selectedEntity.id, ...(twin ? [twin.id] : [])]);
      const nextPaths = currentPaths.filter((p) => !idsToDelete.has(p.id));
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
        const currentPaths = getMapPaths(baseMap);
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
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
        setStatusMessage(`Removed ${selectedEntity.title}${mirrorSymmetry ? ' + mirrored' : ''}.`);
      }
      return;
    }

    const next = cloneSnapshot(snapshot);
    const mirroredPt = mirrorSymmetry
      ? mirrorWorldPoint(selectedEntity.x, selectedEntity.y, worldWidth, worldHeight, mirrorAxis)
      : null;
    const hasDistinctMirror =
      Boolean(mirroredPt) &&
      Math.hypot((mirroredPt?.x ?? 0) - selectedEntity.x, (mirroredPt?.y ?? 0) - selectedEntity.y) > 12;

    if (selectedEntity.source === 'placed') {
      next.placedItems = next.placedItems.filter((p) => p.id !== selectedEntity.id);
      if (hasDistinctMirror && mirroredPt) {
        const mIdx = next.placedItems.findIndex(
          (p) => Math.hypot(p.x - mirroredPt.x, p.y - mirroredPt.y) <= Math.max(24, worldCellSize * 0.65)
        );
        if (mIdx >= 0) next.placedItems.splice(mIdx, 1);
      }
      commitSnapshot(next);
      setBoxSelectedEntities([]);
      setStatusMessage(`Deleted ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`);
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
        setStatusMessage(`Removed ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`);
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
        setStatusMessage(`Removed ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`);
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
        setStatusMessage(`Removed ${selectedEntity.title}${hasDistinctMirror ? ' + mirrored' : ''}.`);
      }
    } else if (selectedEntity.source === 'debris') {
      const key = selectedEntity.id;
      if (effectiveDebrisByTile.has(key)) {
        if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
        else delete next.paintedDebris[key];
        if (mirrorSymmetry) {
          const [cStr, rStr] = key.split(',');
          const mCell = mirrorGridCell(Number(cStr), Number(rStr), worldTilesX, worldTilesY, mirrorAxis);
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
        setStatusMessage(`Removed ${selectedEntity.title} debris${mirrorSymmetry ? ' + mirrored' : ''}.`);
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
        setStatusMessage(`Picked ${pickedPath.name} point #${pickedIdx + 1} (${Math.round(pt.x)}, ${Math.round(pt.y)}).`);
        return;
      }

      const currentAction =
        scope === 'action'
          ? mapActions.find((r) => r.id === ruleId)?.actions.find((a) => a.id === itemId)
          : undefined;
      if (currentAction && (currentAction.type === 'spawn_hero' || currentAction.type === 'spawn_minion_wave')) {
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

  const handleCanvasPointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const { x, y, col, row } = toWorldCoords(e);
    strokePaintedKeysRef.current.clear();

    if (editorMode === 'actions') {
      if (pickTarget) {
        applyActionPick(x, y);
      } else {
        setStatusMessage('Action mode: edit rules on the right, or click a Pick button first.');
      }
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'erasePath') {
      const currentPaths = getMapPaths(baseMap);
      const closestPath = findPathLineHit(currentPaths, x, y, 36, true);
      if (!closestPath) {
        setStatusMessage('Click directly on a path line or point to erase it.');
        return;
      }
      const twin = mirrorSymmetry ? findMirroredTwinPath(currentPaths, closestPath) : null;
      const idsToErase = new Set<string>([closestPath.id, ...(twin ? [twin.id] : [])]);
      const nextPaths = currentPaths.filter((p) => !idsToErase.has(p.id));
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
      const currentPaths = getMapPaths(baseMap);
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
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
        `Removed point ${hitPointIdx + 1} from ${erasedPath.name}${mirrorSymmetry ? ' + mirrored' : ''}.`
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
      const currentPaths = getMapPaths(baseMap);
      const targetIndex = selectedPathId
        ? currentPaths.findIndex((p) => p.id === selectedPathId)
        : -1;
      if (targetIndex >= 0) {
        const targetPath = currentPaths[targetIndex];
        const nextPoints = [...targetPath.points, { x: px, y: py }];
        const updatedPath: MapPath = { ...targetPath, points: nextPoints };
        let nextPaths = currentPaths.map((p, idx) => (idx === targetIndex ? updatedPath : p));
        if (hasDistinctMirror) {
          const twin = findMirroredTwinPath(currentPaths, targetPath);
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
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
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
      if (editorMode === 'paths') {
        const hitPt = findPathPointHit(visibleMapPaths, x, y, 30);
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
          objectDragRef.current = {
            startX: x,
            startY: y,
            entities: dragEntities.map((ent) => ({ ...ent })),
            initialSnapshot: cloneSnapshot(snapshot),
            initialBaseMap: cloneMapData(baseMap),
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
          objectDragRef.current = {
            startX: x,
            startY: y,
            entities: dragEntities.map((ent) => ({ ...ent })),
            initialSnapshot: cloneSnapshot(snapshot),
            initialBaseMap: cloneMapData(baseMap),
            moved: false,
          };
          return;
        }
      }
      selectionDragRef.current = { x, y, col, row };
      setSelectionBox({ x1: x, y1: y, x2: x, y2: y });
      if (editorMode === 'tiles') setSelectedTileArea(null);
      setBoxSelectedEntities([]);
      return;
    }

    if (activeTool === 'eraser') {
      eraseAtPoint(x, y, col, row);
      return;
    }

    if (activeTool === 'fill') {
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
      placeObjectAt(x, y, flagItem);
      return;
    }

    if (activeBrush.paletteKind === 'terrain' || activeBrush.paletteKind === 'debris') {
      isPaintingRef.current = true;
      paintTileAt(col, row, true);
    } else {
      placeObjectAt(x, y);
    }
  };

  const applyObjectDragDelta = (
    drag: NonNullable<typeof objectDragRef.current>,
    dx: number,
    dy: number
  ) => {
    const nextSnapshot = cloneSnapshot(drag.initialSnapshot);
    const nextBaseMap = cloneMapData(drag.initialBaseMap);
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
          if (origMKey !== entity.id && !draggedKeys.has(`debris:${origMKey}`) && effectiveDebrisByTile.has(origMKey)) {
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
                Math.hypot(obs.x - origMirror.x, obs.y - origMirror.y) <= Math.max(mirrorTol, obs.radius)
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
          const initialPaths = getMapPaths(drag.initialBaseMap);
          nextBaseMap.paths = getMapPaths(nextBaseMap).map((path) => {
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
      setBoxSelectedEntities(updatedEntities);
      setSelectedEntity(updatedEntities[0]);
    }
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

  const handleCanvasPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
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
      editorMode === 'tiles' ||
      editorMode === 'actions'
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

  const handleCanvasPointerUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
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
          `Selected tile area: ${Math.abs(end.col - start.col) + 1} × ${Math.abs(end.row - start.row) + 1}.`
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

  const stopPainting = () => {
    isPaintingRef.current = false;
    strokePaintedKeysRef.current.clear();
  };

  const handleSelectMapObject = (e: React.MouseEvent, entity: SelectedMapEntity) => {
    if (e.button !== 0) return;
    if (activeTool === 'eraser') {
      return;
    }
    if (activeTool !== 'select') return;
    if (editorMode === 'objects') return;
    if (editorMode === 'paths' && entity.source === 'pathPoint') return;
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

  const isBoxSelected = (source: SelectedMapEntity['source'], id: string | undefined) =>
    Boolean(id && boxSelectedEntities.some((entity) => entity.source === source && entity.id === id));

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
        entity.source === 'debris' ||
        entity.source === 'path' ||
        entity.source === 'pathPoint'
    ) ||
    selectedEntity.source === 'placed' ||
    selectedEntity.source === 'obstacle' ||
    selectedEntity.source === 'building' ||
    selectedEntity.source === 'camp' ||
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
        onClick={() => selectPaletteItem(item)}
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

  const selectPaletteColor = (hex: string, switchToBrush = true) => {
    const normalized = normalizeHexColor(hex) ?? hex.toLowerCase();
    setImageColor(normalized);
    setImageColorInput(normalized);
    if (switchToBrush && activeTool !== 'brush') {
      setActiveTool('brush');
    }
  };

  const handleAddPaletteColor = (rawHex: string) => {
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) return;
    setImagePaletteColors((curr) => (curr.includes(normalized) ? curr : [...curr, normalized]));
    selectPaletteColor(normalized, false);
    setStatusMessage(`Added ${normalized.toUpperCase()} to color palette.`);
  };

  const handleRemovePaletteColor = (hex: string) => {
    const normalized = (normalizeHexColor(hex) ?? hex).toLowerCase();
    setImagePaletteColors((curr) => curr.filter((c) => c.toLowerCase() !== normalized));
    setStatusMessage(`Removed ${normalized.toUpperCase()} from color palette.`);
  };

  const pickImageColorAt = (
    canvas: HTMLCanvasElement,
    x: number,
    y: number,
    switchToBrush: boolean
  ) => {
    const context = canvas.getContext('2d');
    if (!context) return;
    const [r, g, b, alpha] = context.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(r, g, b);
    setInspectedPixel({ x, y, color: hex, alpha });
    if (alpha > 0) {
      selectPaletteColor(hex, switchToBrush);
      setStatusMessage(`Picked ${hex.toUpperCase()} at pixel (${x}, ${y}).`);
    } else {
      setStatusMessage(`Transparent pixel at (${x}, ${y}) — nothing picked.`);
    }
  };

  const floodFillImageCanvasAt = (
    canvas: HTMLCanvasElement,
    startX: number,
    startY: number
  ) => {
    const context = canvas.getContext('2d');
    if (!context || !selectedImageSprite) return;
    const normalized = normalizeHexColor(imageColor) ?? '#ffffff';
    const fr = parseInt(normalized.slice(1, 3), 16);
    const fg = parseInt(normalized.slice(3, 5), 16);
    const fb = parseInt(normalized.slice(5, 7), 16);
    const fa = 255;

    const w = canvas.width;
    const h = canvas.height;
    const imgData = context.getImageData(0, 0, w, h);
    const data = imgData.data;

    const floodSeed = (sx: number, sy: number): number => {
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) return 0;
      const baseIdx = (sy * w + sx) * 4;
      const tr = data[baseIdx];
      const tg = data[baseIdx + 1];
      const tb = data[baseIdx + 2];
      const ta = data[baseIdx + 3];
      if (tr === fr && tg === fg && tb === fb && ta === fa) return 0;

      const visited = new Uint8Array(w * h);
      const queue = [sy * w + sx];
      visited[sy * w + sx] = 1;
      let head = 0;
      let filled = 0;

      while (head < queue.length) {
        const pos = queue[head++];
        const idx = pos * 4;
        if (
          data[idx] !== tr ||
          data[idx + 1] !== tg ||
          data[idx + 2] !== tb ||
          data[idx + 3] !== ta
        ) {
          continue;
        }
        data[idx] = fr;
        data[idx + 1] = fg;
        data[idx + 2] = fb;
        data[idx + 3] = fa;
        filled++;

        const px = pos % w;
        const py = (pos - px) / w;
        if (px > 0 && !visited[pos - 1]) {
          visited[pos - 1] = 1;
          queue.push(pos - 1);
        }
        if (px + 1 < w && !visited[pos + 1]) {
          visited[pos + 1] = 1;
          queue.push(pos + 1);
        }
        if (py > 0 && !visited[pos - w]) {
          visited[pos - w] = 1;
          queue.push(pos - w);
        }
        if (py + 1 < h && !visited[pos + w]) {
          visited[pos + w] = 1;
          queue.push(pos + w);
        }
      }
      return filled;
    };

    let filledCount = floodSeed(startX, startY);
    if (mirrorSymmetry) {
      const mirrored = mirrorGridCell(startX, startY, w, h, mirrorAxis);
      if (mirrored.col !== startX || mirrored.row !== startY) {
        filledCount += floodSeed(mirrored.col, mirrored.row);
      }
    }

    if (filledCount === 0) {
      setStatusMessage('Connected pixels already match selected color.');
      return;
    }

    context.putImageData(imgData, 0, 0);
    imageStrokeDirtyRef.current = true;
    commitImageEdit(
      `Filled ${filledCount} pixel${filledCount === 1 ? '' : 's'} with ${normalized.toUpperCase()}${
        mirrorSymmetry ? ' (+ mirrored)' : ''
      } in "${selectedImageSprite.key}".`
    );
  };

  const commitImageEdit = (statusText?: string) => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady) return null;
    try {
      const prevCustomSprites = { ...latestCustomSpritesRef.current };
      const dataUrl = canvas.toDataURL('image/png');
      imageStrokeDirtyRef.current = false;
      const nextCustomSprites = { ...prevCustomSprites, [selectedImageSprite.key]: dataUrl };
      if (prevCustomSprites[selectedImageSprite.key] !== dataUrl) {
        setImageUndoStack((prev) => [
          ...prev.slice(-29),
          { spriteKey: selectedImageSprite.key, customSprites: prevCustomSprites },
        ]);
        setImageRedoStack([]);
      }
      latestCustomSpritesRef.current = nextCustomSprites;
      setCustomSprites(nextCustomSprites);
      setStatusMessage(statusText ?? `Auto-saved "${selectedImageSprite.key}" to map.`);
      return dataUrl;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStatusMessage(`Could not save sprite "${selectedImageSprite.key}": ${reason}`);
      return null;
    }
  };

  const applyImageToolAt = (
    event: React.PointerEvent<HTMLCanvasElement>,
    isPointerDown: boolean
  ) => {
    if (!selectedImageSprite || !imageReady) return;
    const { canvas, x, y } = getCanvasPixelCoords(event);
    setHoverImagePixel({ x, y });
    if (activeTool === 'select' || activeTool === 'eyedropper' || activeTool === 'fill') return;
    const isPressed = isPointerDown || (event.buttons & 1) !== 0;
    if (!isPressed) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }

    if (activeTool === 'eraser') {
      context.clearRect(x, y, 1, 1);
      if (mirrorSymmetry) {
        const mirrored = mirrorGridCell(x, y, canvas.width, canvas.height, mirrorAxis);
        context.clearRect(mirrored.col, mirrored.row, 1, 1);
      }
    } else {
      context.fillStyle = imageColor;
      context.fillRect(x, y, 1, 1);
      if (mirrorSymmetry) {
        const mirrored = mirrorGridCell(x, y, canvas.width, canvas.height, mirrorAxis);
        context.fillRect(mirrored.col, mirrored.row, 1, 1);
      }
    }
    imageStrokeDirtyRef.current = true;
    event.preventDefault();
  };

  const handleImagePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedImageSprite || !imageReady) return;
    if (event.button === 2 && activeTool === 'brush') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      pickImageColorAt(canvas, x, y, false);
      event.preventDefault();
      return;
    }
    if (event.button !== 0) return;
    if (activeTool === 'eyedropper') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      pickImageColorAt(canvas, x, y, true);
      event.preventDefault();
      return;
    }
    if (activeTool === 'fill') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      floodFillImageCanvasAt(canvas, x, y);
      event.preventDefault();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (activeTool === 'select') {
      const { x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      imageSelectionDragRef.current = { x, y };
      setImageSelectionBox({ x1: x, y1: y, x2: x, y2: y });
      setSelectedPixelArea(null);
      event.preventDefault();
      return;
    }
    applyImageToolAt(event, true);
  };

  const handleImagePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'select' || activeTool === 'eyedropper' || activeTool === 'fill') {
      if (!selectedImageSprite || !imageReady) return;
      const { x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      const start = activeTool === 'select' ? imageSelectionDragRef.current : null;
      if (start) {
        setImageSelectionBox({ x1: start.x, y1: start.y, x2: x, y2: y });
      }
      return;
    }
    applyImageToolAt(event, false);
  };

  const handleImagePointerUp = (event?: React.PointerEvent<HTMLCanvasElement>) => {
    if (event && event.button !== 0) return;
    if (activeTool === 'select' && imageSelectionDragRef.current) {
      const start = imageSelectionDragRef.current;
      imageSelectionDragRef.current = null;
      const end =
        event && selectedImageSprite && imageReady
          ? getCanvasPixelCoords(event)
          : {
              x: imageSelectionBox?.x2 ?? start.x,
              y: imageSelectionBox?.y2 ?? start.y,
            };
      setImageSelectionBox(null);
      const x1 = Math.min(start.x, end.x);
      const x2 = Math.max(start.x, end.x);
      const y1 = Math.min(start.y, end.y);
      const y2 = Math.max(start.y, end.y);
      if (x1 === x2 && y1 === y2) {
        setSelectedPixelArea(null);
        const canvas = imageCanvasRef.current;
        const context = canvas?.getContext('2d');
        if (context) {
          const [r, g, b, alpha] = context.getImageData(x1, y1, 1, 1).data;
          const hex = rgbToHex(r, g, b);
          setInspectedPixel({ x: x1, y: y1, color: hex, alpha });
          if (alpha > 0) {
            selectPaletteColor(hex, false);
            setStatusMessage(`Picked ${hex} at pixel (${x1}, ${y1}).`);
          } else {
            setStatusMessage(`Selected transparent pixel (${x1}, ${y1}).`);
          }
        }
      } else {
        setSelectedPixelArea({ x1, y1, x2, y2 });
        setStatusMessage(`Selected pixel area: ${x2 - x1 + 1} × ${y2 - y1 + 1}.`);
      }
      return;
    }
    if (imageStrokeDirtyRef.current) {
      commitImageEdit();
    }
  };

  const applyPixelArea = (clear: boolean) => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady || !selectedPixelArea) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }
    const w = selectedPixelArea.x2 - selectedPixelArea.x1 + 1;
    const h = selectedPixelArea.y2 - selectedPixelArea.y1 + 1;
    if (clear) {
      context.clearRect(selectedPixelArea.x1, selectedPixelArea.y1, w, h);
    } else {
      context.fillStyle = imageColor;
      context.fillRect(selectedPixelArea.x1, selectedPixelArea.y1, w, h);
    }
    if (mirrorSymmetry) {
      if (!clear) context.fillStyle = imageColor;
      for (let py = selectedPixelArea.y1; py <= selectedPixelArea.y2; py++) {
        for (let px = selectedPixelArea.x1; px <= selectedPixelArea.x2; px++) {
          const mirrored = mirrorGridCell(px, py, canvas.width, canvas.height, mirrorAxis);
          if (clear) context.clearRect(mirrored.col, mirrored.row, 1, 1);
          else context.fillRect(mirrored.col, mirrored.row, 1, 1);
        }
      }
    }
    commitImageEdit(
      `${clear ? 'Cleared' : `Filled with ${imageColor.toUpperCase()}`} ${w} × ${h} px${
        mirrorSymmetry ? ' (+ mirrored)' : ''
      } in "${selectedImageSprite.key}" and saved to map.`
    );
  };

  const handleClearImageSprite = () => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not clear sprite: canvas rendering is unavailable.');
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    commitImageEdit(`Cleared "${selectedImageSprite.key}" and saved to map.`);
  };

  const handleRevertImageSprite = () => {
    if (!selectedImageSprite || !latestCustomSpritesRef.current[selectedImageSprite.key]) return;
    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites };
    delete nextCustomSprites[selectedImageSprite.key];
    setImageUndoStack((prev) => [
      ...prev.slice(-29),
      { spriteKey: selectedImageSprite.key, customSprites: prevCustomSprites },
    ]);
    setImageRedoStack([]);
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Reverted "${selectedImageSprite.key}" to default sprite.`);
  };

  const handleExportImage = () => {
    if (!selectedImageSprite || !imageReady) return;
    const dataUrl = imageStrokeDirtyRef.current
      ? commitImageEdit()
      : imageCanvasRef.current?.toDataURL('image/png') ??
        customSprites[selectedImageSprite.key] ??
        getSpriteDataUrl(selectedImageSprite.key);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${selectedImageSprite.key}.png`;
    link.click();
    setStatusMessage(`Exported ${selectedImageSprite.key}.png.`);
  };

  const handleExportSpriteCollection = async () => {
    const currentSprite = imageStrokeDirtyRef.current ? commitImageEdit() : null;
    const overrides =
      currentSprite && selectedImageSprite
        ? { ...customSprites, [selectedImageSprite.key]: currentSprite }
        : { ...customSprites };
    const result = await exportSpriteCollectionSheet({
      manifest: atlasManifest,
      overrides,
      drawGuides: true,
    });
    if (result.ok === false) {
      setStatusMessage(`Could not export the sprite collection: ${result.reason}`);
      return;
    }
    const link = document.createElement('a');
    link.href = result.dataUrl;
    link.download = 'sprite-collection.png';
    link.click();
    setStatusMessage('Exported sprite-collection.png with fixed-grid layout.');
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

  const handleSelectCollectionSprite = (key: string) => {
    const ownerEntry = Object.entries(imageLayerStacks).find(([, stack]) =>
      stack.some((layer) => layer.spriteKey === key)
    );
    if (ownerEntry) {
      const [rootKey, stack] = ownerEntry;
      const targetLayer = stack.find((layer) => layer.spriteKey === key);
      setImageWorkspaceKey(rootKey);
      if (targetLayer) {
        setActiveImageLayerIds((curr) => ({ ...curr, [rootKey]: targetLayer.id }));
      }
    } else {
      setImageWorkspaceKey(key);
    }
    setSelectedImageSpriteKey(key);
  };

  const handleSelectImageLayer = (layerId: string) => {
    if (imageStrokeDirtyRef.current) commitImageEdit();
    const layer = currentImageLayers.find((l) => l.id === layerId);
    if (!layer) return;
    setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: layerId }));
    setSelectedImageSpriteKey(layer.spriteKey);
    setStatusMessage(`Active layer: "${layer.spriteKey}".`);
  };

  const handleAddImageLayer = () => {
    if (imageStrokeDirtyRef.current) commitImageEdit();
    const rootSprite =
      atlasManifest.sprites.find((s) => s.key === imageWorkspaceKey) ?? selectedImageSprite;
    if (!rootSprite) return;
    let index = currentImageLayers.length;
    let candidate = `${imageWorkspaceKey}_layer_${index}`;
    while (atlasManifest.sprites.some((s) => s.key === candidate)) {
      index++;
      candidate = `${imageWorkspaceKey}_layer_${index}`;
    }
    const created = handleCreateCollectionSprite({
      key: candidate,
      category: rootSprite.category,
      w: rootSprite.w,
      h: rootSprite.h,
    });
    if (!created.ok) {
      setStatusMessage(created.error ?? 'Could not create layer sprite.');
      return;
    }
    const newLayer: ImageSpriteLayer = {
      id: `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      spriteKey: candidate,
      visible: true,
      opacity: 1,
    };
    const nextStack = [...currentImageLayers, newLayer];
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
    setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: newLayer.id }));
    setSelectedImageSpriteKey(candidate);
    setStatusMessage(`Added sprite layer "${candidate}".`);
  };

  const handleToggleImageLayerVisibility = (layerId: string) => {
    const nextStack = currentImageLayers.map((l) =>
      l.id === layerId ? { ...l, visible: !l.visible } : l
    );
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
  };

  const handleRenameImageLayer = (layerId: string, name: string) => {
    const nextStack = currentImageLayers.map((l) =>
      l.id === layerId ? { ...l, name } : l
    );
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
  };

  const handleChangeImageLayerOpacity = (layerId: string, opacity: number) => {
    const clamped = Math.max(0.1, Math.min(1, opacity));
    const nextStack = currentImageLayers.map((l) =>
      l.id === layerId ? { ...l, opacity: clamped } : l
    );
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
  };

  const handleMoveImageLayer = (layerId: string, direction: 'up' | 'down') => {
    const idx = currentImageLayers.findIndex((l) => l.id === layerId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
    if (swapIdx < 0 || swapIdx >= currentImageLayers.length) return;
    const nextStack = [...currentImageLayers];
    const [item] = nextStack.splice(idx, 1);
    nextStack.splice(swapIdx, 0, item);
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
    setStatusMessage(`Moved layer "${item.spriteKey}" ${direction}.`);
  };

  const handleDeleteImageLayer = (layerId: string) => {
    if (currentImageLayers.length <= 1) return;
    const target = currentImageLayers.find((l) => l.id === layerId);
    if (!target) return;
    const remaining = currentImageLayers.filter((l) => l.id !== layerId);
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: remaining }));
    const nextActive = remaining[remaining.length - 1];
    if (nextActive) {
      setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: nextActive.id }));
      setSelectedImageSpriteKey(nextActive.spriteKey);
    }
    if (target.spriteKey !== imageWorkspaceKey && atlasManifest.sprites.length > 1) {
      handleDeleteCollectionSprite(target.spriteKey);
    }
    setStatusMessage(`Deleted sprite layer "${target.spriteKey}".`);
  };

  const handleMergeVisibleImageLayers = async () => {
    if (currentImageLayers.length <= 1) return;
    if (imageStrokeDirtyRef.current) commitImageEdit();
    const rootSprite =
      atlasManifest.sprites.find((s) => s.key === imageWorkspaceKey) ?? selectedImageSprite;
    if (!rootSprite) return;
    const baseLayer = currentImageLayers[0];
    const canvas = document.createElement('canvas');
    canvas.width = rootSprite.w;
    canvas.height = rootSprite.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    for (const layer of currentImageLayers) {
      if (!layer.visible) continue;
      const src = latestCustomSpritesRef.current[layer.spriteKey] ?? getSpriteDataUrl(layer.spriteKey);
      if (!src) continue;
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = src;
      });
      if (!img) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(img, 0, 0, rootSprite.w, rootSprite.h);
      ctx.restore();
    }

    const mergedUrl = canvas.toDataURL('image/png');
    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites, [baseLayer.spriteKey]: mergedUrl };
    const mergedAwayKeys = new Set(
      currentImageLayers.slice(1).map((l) => l.spriteKey)
    );
    for (const k of mergedAwayKeys) {
      delete nextCustomSprites[k];
    }
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    const remainingSprites = atlasManifest.sprites.filter(
      (s) => s.key === baseLayer.spriteKey || !mergedAwayKeys.has(s.key)
    );
    setAtlasManifest(
      packSpritesFixedGrid(
        remainingSprites.map((s) => ({
          key: s.key,
          category: s.category,
          w: s.w,
          h: s.h,
          autotileGroup: s.autotileGroup,
          autotileSlot: s.autotileSlot,
        })),
        atlasManifest.grid,
        autotileSets
      )
    );
    setImageLayerStacks((curr) => ({
      ...curr,
      [imageWorkspaceKey]: [{ ...baseLayer, visible: true, opacity: 1 }],
    }));
    setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: baseLayer.id }));
    setSelectedImageSpriteKey(baseLayer.spriteKey);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Merged visible layers into "${baseLayer.spriteKey}".`);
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

    const nextManifest = packSpritesFixedGrid(
      atlasManifest.sprites.map((s) => ({
        key: s.key === oldKey ? newKey : s.key,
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

  const handleUpdateAtlasGrid = (nextGrid: SpriteGridConfig) => {
    pushAtlasUndo();
    const nextManifest = packSpritesFixedGrid(
      atlasManifest.sprites.map((s) => ({
        key: s.key,
        category: s.category,
        w: s.w,
        h: s.h,
        autotileGroup: s.autotileGroup,
        autotileSlot: s.autotileSlot,
      })),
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
      previousArea > 0 ? Math.max(0, Math.round(((previousArea - optimizedArea) / previousArea) * 100)) : 0;
    setStatusMessage(
      `Optimized atlas: ${optimized.grid.cols} cols · ${optimized.grid.cellW}×${optimized.grid.cellH}px cells (${optimized.sheetWidth}×${optimized.sheetHeight}px, ${savedPct}% area saved).`
    );
  };

  const handleAssignAutotileSlot = (setId: string, slot: AutotileSlot, spriteKey: string) => {
    pushAtlasUndo();
    const nextSets = autotileSets.map((set) =>
      set.id === setId
        ? { ...set, slots: { ...set.slots, [slot]: spriteKey } }
        : set
    );
    const nextManifest = packSpritesFixedGrid(
      atlasManifest.sprites.map((s) => ({
        key: s.key,
        category: s.category,
        w: s.w,
        h: s.h,
        autotileGroup: s.autotileGroup === setId && s.autotileSlot === slot ? undefined : s.autotileGroup,
        autotileSlot: s.autotileGroup === setId && s.autotileSlot === slot ? undefined : s.autotileSlot,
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
      if (atlasManifest.sprites.some((s) => s.key === spriteKey)) {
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

  const objectLayerCounts = useMemo<Record<ObjectLayerKey, number>>(() => {
    let propsCount = snapshot.placedItems.filter((p) => p.paletteKind === 'prop').length;
    let builtInBuildings =
      baseMap.buildings.landmarks.length - snapshot.removedBuildingIndices.length + 6;
    (baseMap.obstacles ?? []).forEach((obs, idx) => {
      if (snapshot.removedObstacleIndices.includes(idx)) return;
      if (obs.kind === 'goldMine' || obs.kind.startsWith('building') || obs.kind === 'forgeBuilding') {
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

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-2 sm:p-4 overflow-hidden"
      onMouseUp={stopPainting}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleLoadFile}
        className="hidden"
      />

      <section
        data-gamepad-scope="screen"
        className="rpg-window map-editor-window p-2.5 sm:p-3 flex flex-col gap-2 overflow-hidden"
      >
        {/* Top Editor Toolbar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#4d3c2b] pb-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {icons.map && <img src={icons.map} alt="" className="pixel-img w-5 h-5 shrink-0" />}
            <div className="min-w-0">
              <h1 className="font-rpg-title text-[13px] sm:text-[16px] text-[#fff5db] m-0 truncate">
                MAP EDITOR
              </h1>
              <button
                type="button"
                onClick={() => setEditorPanel('mapSettings')}
                title="Open Map & Gameplay Settings"
                className="text-[10px] text-[#c7baaa] hover:text-[#ffe9b3] m-0 truncate inline-flex items-center gap-1.5 text-left transition-colors"
              >
                <Sliders size={11} className="shrink-0 text-[#e6b85f]" />
                <span className="truncate underline decoration-[#6b5237] underline-offset-2">
                  {baseMap.name} · {worldTilesX}×{worldTilesY} tiles ({worldWidth}×{worldHeight}px)
                </span>
              </button>
            </div>
          </div>

          <div
            role="toolbar"
            aria-label="Secondary bar"
            className="order-3 flex flex-wrap items-center gap-1"
          >
            {([
              ['image', 'Image', <ImageIcon size={15} />],
              ['atlas', 'Atlas', <Grid3X3 size={15} />],
              ['tiles', 'Tiles', <Box size={15} />],
              ['paths', 'Path', <Route size={15} />],
              ['objects', 'Object', <Trees size={15} />],
              ['actions', 'Action', <Workflow size={15} />],
            ] as const).map(([mode, label, icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => selectEditorMode(mode)}
                aria-pressed={editorMode === mode}
                title={`${label} mode`}
                data-gamepad-default={mode === 'tiles' ? 'true' : undefined}
                className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
                  editorMode === mode ? 'rpg-btn-active' : ''
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}

            <div className="h-7 border-l border-[#6b5237] mx-1" />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomIndex === 0}
                aria-label="Zoom out"
                title="Zoom out"
                className="rpg-btn px-1.5 py-1.5 disabled:opacity-45"
              >
                <Minus size={14} />
              </button>
              <input
                type="number"
                min="50"
                max="500"
                step="25"
                value={Math.round(zoom * 100)}
                onChange={(event) => {
                  const percentage = Number(event.target.value);
                  if (!Number.isFinite(percentage)) return;
                  const closestIndex = ZOOM_LEVELS.reduce(
                    (closest, level, index) =>
                      Math.abs(level * 100 - percentage) <
                      Math.abs(ZOOM_LEVELS[closest] * 100 - percentage)
                        ? index
                        : closest,
                    0
                  );
                  setZoomIndexForCurrentMode(closestIndex);
                }}
                aria-label="Zoom percentage"
                title="Zoom percentage"
                className="rpg-well px-1 py-1 font-rpg-num text-[10px] text-[#ffe9b3] w-14 text-center"
              />
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomIndex === ZOOM_LEVELS.length - 1}
                aria-label="Zoom in"
                title="Zoom in"
                className="rpg-btn px-1.5 py-1.5 disabled:opacity-45"
              >
                <Plus size={14} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !showGrid;
                setShowGrid(next);
                setStatusMessage(
                  `${
                    editorMode === 'atlas'
                      ? 'Atlas grid'
                      : editorMode === 'image'
                        ? 'Pixel grid'
                        : 'Tile grid'
                  } ${next ? 'enabled' : 'disabled'}.`
                );
              }}
              aria-pressed={showGrid}
              className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
                showGrid ? 'rpg-btn-active' : ''
              }`}
            >
              {icons.grid && <img src={icons.grid} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Grid</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMirrorSymmetry((v) => !v);
                setStatusMessage(
                  `${getMirrorAxisLabel(mirrorAxis)} ${!mirrorSymmetry ? 'enabled' : 'disabled'}.`
                );
              }}
              title={`${getMirrorAxisLabel(mirrorAxis)} (change axis in Map Settings)`}
              aria-pressed={mirrorSymmetry}
              className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
                mirrorSymmetry ? 'rpg-btn-active' : ''
              }`}
            >
              {icons.mirror && <img src={icons.mirror} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Mirror</span>
            </button>
          </div>

          <div
            role="toolbar"
            aria-label="Topbar"
            className="order-2 flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={handleOpenInGameMapDialog}
              title="Open map from in-game list"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <FolderOpen size={13} />
              <span>Open map</span>
            </button>
            <button
              type="button"
              onClick={handleOpenSaveMapDialog}
              title="Save map to in-game list"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <Save size={13} />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyOrCutSelection(true)}
              title="Cut (Ctrl+X)"
              aria-label="Cut"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <Scissors size={13} />
              <span className="hidden xl:inline">Cut</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyOrCutSelection(false)}
              title="Copy (Ctrl+C)"
              aria-label="Copy"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <Copy size={13} />
              <span className="hidden xl:inline">Copy</span>
            </button>
            <button
              type="button"
              onClick={handlePasteSelection}
              disabled={!isClipboardCompatibleWithMode(editorClipboard, editorMode)}
              title="Paste (Ctrl+V)"
              aria-label="Paste"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
            >
              <ClipboardPaste size={13} />
              <span className="hidden xl:inline">Paste</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={
                editorMode === 'image'
                  ? imageUndoStack.length === 0
                  : editorMode === 'atlas'
                    ? atlasUndoStack.length === 0
                    : undoStack.length === 0
              }
              title="Undo"
              aria-label="Undo"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
            >
              {icons.undo && <img src={icons.undo} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={
                editorMode === 'image'
                  ? imageRedoStack.length === 0
                  : editorMode === 'atlas'
                    ? atlasRedoStack.length === 0
                    : redoStack.length === 0
              }
              title="Redo"
              aria-label="Redo"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
            >
              {icons.redo && <img src={icons.redo} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Redo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                commitSnapshot(EMPTY_SNAPSHOT);
                setStatusMessage('Reset edits back to current base map.');
              }}
              title="Reset map edits"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.trash && <img src={icons.trash} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden md:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerLoad}
              title="Load map from JSON map or saved game file"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.load && <img src={icons.load} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span className="hidden md:inline">Load</span>
            </button>

            <button
              type="button"
              onClick={handleExportMap}
              title="Export map JSON file"
              className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              <Download size={13} />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={handleTest}
              title="Playtest current map in match"
              className="rpg-btn rpg-btn-gold px-2.5 py-1.5 text-[10px] inline-flex items-center gap-1"
            >
              {icons.play && <img src={icons.play} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Test</span>
            </button>

            <button
              type="button"
              onClick={onBack}
              data-gamepad-back="true"
              className="rpg-btn px-3 py-1.5 text-[10px] whitespace-nowrap"
            >
              Back
            </button>
          </div>
        </header>

        {/* Responsive 3-Column Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-[48px_minmax(0,1fr)] lg:grid-cols-[48px_minmax(0,1fr)_312px] gap-2 overflow-y-auto lg:overflow-hidden content-start lg:content-stretch pr-0.5 lg:pr-0">
          {/* Box 1: Icon-only Vertical Toolbox (no horizontal scrollbar) */}
          <aside
            aria-label="Map editor tools"
            className="rpg-panel w-full p-1.5 flex flex-col items-center gap-1.5 min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden"
          >
            {toolItems.map((tool) => {
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.id);
                    if (
                      tool.id === 'addPoint' ||
                      tool.id === 'erasePath' ||
                      tool.id === 'erasePoint'
                    ) {
                      setSelectedLayerMode('path');
                      setSelectedLayerKey('lane');
                    }
                    setStatusMessage(`Tool: ${tool.label}`);
                  }}
                  title={tool.label}
                  aria-label={tool.label}
                  aria-pressed={active}
                  data-gamepad-default={
                    tool.id === (editorMode === 'tiles' || editorMode === 'image' ? 'brush' : 'select')
                      ? 'true'
                      : undefined
                  }
                  className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                    active ? 'rpg-btn-active' : ''
                  }`}
                >
                  {tool.icon}
                </button>
              );
            })}
          </aside>

          {/* Center: Interactive Battlefield Map / Sprite Viewport */}
          <main
            ref={viewportMainRef}
            className="rpg-well relative min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden bg-[#151c10]"
          >
            <div className="h-9 min-h-9 max-h-9 flex items-center justify-between gap-2 px-2.5 bg-[#1b1420]/90 border-b border-[#4d3c2b] text-[10px] text-[#d4c3a2] shrink-0 overflow-hidden">
              <span className="flex-1 min-w-0 truncate">
                {editorMode === 'image'
                  ? activeTool === 'select'
                    ? `Drag a rectangle to select pixels for fill; click a pixel to pick color (${selectedImageSprite?.key ?? 'sprite'})`
                    : activeTool === 'eyedropper'
                      ? `Click any pixel to pick its color (${selectedImageSprite?.key ?? 'sprite'})`
                      : activeTool === 'fill'
                        ? `Click a pixel to flood fill connected area (${imageColor})`
                        : activeTool === 'eraser'
                          ? `Click or drag pixels to erase · auto-saved to map`
                          : `Click or drag pixels to draw (${imageColor}) · right-click to pick color`
                  : editorMode === 'atlas'
                    ? activeTool === 'eraser'
                      ? 'Click a sprite cell in the atlas to remove it from the collection'
                      : 'Click a sprite cell to inspect, rename, edit grid spacing, or bind 3×3 autotile slots'
                    : editorMode === 'actions'
                      ? pickTarget
                        ? pickTarget.kind === 'pathPoint'
                          ? 'Pick mode: Click a lane path point on the map (Esc to cancel)'
                          : pickTarget.kind === 'unit'
                            ? 'Pick mode: Click a unit, camp, or building on the map (Esc to cancel)'
                            : 'Pick mode: Click inside a closed path polygon on the map (Esc to cancel)'
                        : 'Select an Action layer to edit triggers, conditions, and actions; use Pick buttons to target map objects'
                      : editorMode === 'tiles' && activeTool === 'select'
                      ? 'Drag a rectangle to select tiles; click a tile to inspect it'
                      : editorMode === 'paths' && activeTool === 'select'
                        ? 'Click a path, closed region, or point, or drag a box to select points'
                        : editorMode === 'paths' && activeTool === 'addPoint'
                          ? selectedPathObj
                            ? `Click map to add a point to ${selectedPathObj.name}`
                            : 'Click map to start a new path'
                          : editorMode === 'paths' && activeTool === 'erasePath'
                            ? 'Click a path line or point to erase that path'
                            : editorMode === 'paths' && activeTool === 'erasePoint'
                              ? 'Click a path point to remove it'
                              : editorMode === 'objects' && activeTool === 'select'
                                ? 'Click or drag objects & debris to move them, or drag empty space to box-select'
                                : activeTool === 'select'
                                  ? 'Click to inspect or drag to box-select objects'
                                  : activeTool === 'eraser'
                                    ? 'Click any tile, prop, debris, or unit to erase'
                                    : activeTool === 'fill'
                                      ? `Click terrain to flood fill (${activeBrush.label})`
                                      : activeTool === 'spawn'
                                        ? 'Click map to place spawn / objective marker'
                                        : activeBrush.paletteKind === 'terrain' ||
                                            activeBrush.paletteKind === 'debris'
                                          ? `Click or drag to place ${activeBrush.label}`
                                          : `Click map to place ${activeBrush.label}`}
              </span>
              <span className="font-rpg-num text-[#ffe9b3] whitespace-nowrap shrink-0">
                {editorMode === 'image'
                  ? selectedImageSprite
                    ? hoverImagePixel
                      ? `Pixel (${hoverImagePixel.x}, ${hoverImagePixel.y}) · ${selectedImageSprite.w} × ${selectedImageSprite.h}`
                      : `${selectedImageSprite.w} × ${selectedImageSprite.h} px`
                    : 'No sprite'
                  : editorMode === 'atlas'
                    ? `${atlasManifest.grid.cols} cols · ${atlasManifest.sheetWidth} × ${atlasManifest.sheetHeight} px`
                    : hoverCoords
                      ? `Tile (${hoverCoords.col}, ${hoverCoords.row}) · ${hoverCoords.x}, ${hoverCoords.y}`
                      : `${worldWidth} × ${worldHeight}`}
              </span>
              {editorMode === 'image' && selectedPixelArea && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => applyPixelArea(false)}
                    title={`Fill selected pixels with ${imageColor}`}
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Fill area
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPixelArea(true)}
                    title="Clear selected pixels"
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Clear area
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPixelArea(null)}
                    aria-label="Clear pixel selection"
                    className="rpg-btn w-6 h-6 flex items-center justify-center"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              {editorMode === 'tiles' && selectedTileArea && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => applyTileArea(false)}
                    title={`Fill selected tiles with ${activeBrush.label}`}
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Fill area
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTileArea(true)}
                    title="Clear selected tile overrides"
                    className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
                  >
                    Clear area
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTileArea(null)}
                    aria-label="Clear tile selection"
                    className="rpg-btn w-6 h-6 flex items-center justify-center"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>

            <div ref={viewportBoundsRef} className="flex-1 min-h-0 relative overflow-hidden">
              <div
                ref={viewportScrollRef}
                onScroll={saveCurrentModeScroll}
                onMouseDownCapture={(event) => {
                  if (event.button !== 1) return;
                  const el = viewportScrollRef.current;
                  if (!el) return;
                  event.preventDefault();
                  event.stopPropagation();
                  middlePanRef.current = {
                    startX: event.clientX,
                    startY: event.clientY,
                    scrollLeft: el.scrollLeft,
                    scrollTop: el.scrollTop,
                  };
                }}
                onAuxClick={(event) => {
                  if (event.button === 1) {
                    event.preventDefault();
                  }
                }}
                className="absolute inset-0 overflow-auto p-2.5 flex"
              >
              {editorMode === 'image' ? (
                <PaintViewport
                  imageDisplayW={imageDisplayW}
                  imageDisplayH={imageDisplayH}
                  selectedImageSprite={selectedImageSprite}
                  layers={currentImageLayers}
                  activeLayerId={activeImageLayerId}
                  customSprites={customSprites}
                  imageCanvasRef={imageCanvasRef}
                  showGrid={showGrid}
                  mirrorSymmetry={mirrorSymmetry}
                  mirrorAxis={mirrorAxis}
                  selectedPixelArea={selectedPixelArea}
                  imageSelectionBox={imageSelectionBox}
                  hoverImagePixel={hoverImagePixel}
                  activeTool={activeTool}
                  onPointerDown={handleImagePointerDown}
                  onPointerMove={handleImagePointerMove}
                  onPointerUp={(e) => handleImagePointerUp(e)}
                  onPointerCancel={() => {
                    imageSelectionDragRef.current = null;
                    setImageSelectionBox(null);
                    if (imageStrokeDirtyRef.current) {
                      commitImageEdit();
                    }
                  }}
                  onPointerLeave={() => {
                    setHoverImagePixel(null);
                    if (imageStrokeDirtyRef.current) {
                      commitImageEdit();
                    }
                  }}
                />
              ) : editorMode === 'atlas' ? (
                <AtlasViewport
                  manifest={atlasManifest}
                  customSprites={customSprites}
                  selectedSpriteKey={selectedImageSpriteKey}
                  showGrid={showGrid}
                  activeTool={activeTool}
                  zoom={zoom}
                  viewportSize={viewportSize}
                  onSelectSprite={(key) => {
                    setSelectedImageSpriteKey(key);
                    setStatusMessage(`Selected atlas sprite "${key}".`);
                  }}
                  onDeleteSprite={handleDeleteCollectionSprite}
                />
              ) : (
                <div
                  style={{
                    width: `${displayW}px`,
                    height: `${displayH}px`,
                  }}
                  className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38]"
                >
                  <svg
                    viewBox={`0 0 ${worldWidth} ${worldHeight}`}
                    role="img"
                    aria-label="2DMOBA map editor canvas"
                    onMouseDown={handleCanvasPointerDown}
                    onMouseMove={handleCanvasPointerMove}
                    onMouseLeave={() => {
                      setHoverCoords(null);
                      finishObjectDrag();
                      selectionDragRef.current = null;
                      setSelectionBox(null);
                      stopPainting();
                    }}
                    onMouseUp={handleCanvasPointerUp}
                    className={`w-full h-full block ${
                      (editorMode === 'objects' || editorMode === 'paths') && activeTool === 'select'
                        ? 'cursor-default'
                        : 'cursor-crosshair'
                    }`}
                  >
                    <defs>
                      {Array.from(
                        new Set([
                          'grass0',
                          'stone0',
                          ...availableTileIds,
                          ...layerSettings.tiles.grass.sprites,
                          ...layerSettings.tiles.lane.sprites,
                          ...customTileLayers.flatMap((l) => l.sprites),
                        ])
                      ).map((spriteId) => {
                        const resolvedId =
                          spriteId === 'grass0'
                            ? grassPreviewId
                            : spriteId === 'stone0'
                              ? stonePreviewId
                              : spriteId;
                        const href = tileSpriteUrls[resolvedId] ?? tileSpriteUrls[spriteId];
                        if (!href) return null;
                        return (
                          <pattern
                            key={`pat-${spriteId}`}
                            id={`editor-pattern-${spriteId}`}
                            width={worldCellSize}
                            height={worldCellSize}
                            patternUnits="userSpaceOnUse"
                          >
                            <image
                              href={href}
                              width={worldCellSize}
                              height={worldCellSize}
                              preserveAspectRatio="none"
                            />
                          </pattern>
                        );
                      })}
                      {tileSpriteUrls[grassAutoCenterId] && (
                        <pattern
                          id="editor-pattern-grass-auto-c"
                          width={worldCellSize}
                          height={worldCellSize}
                          patternUnits="userSpaceOnUse"
                        >
                          <image
                            href={tileSpriteUrls[grassAutoCenterId]}
                            width={worldCellSize}
                            height={worldCellSize}
                            preserveAspectRatio="none"
                          />
                        </pattern>
                      )}
                      {pathPreviewId && tileSpriteUrls[pathPreviewId] && (
                        <pattern
                          id="editor-path-pattern"
                          width={worldCellSize}
                          height={worldCellSize}
                          patternUnits="userSpaceOnUse"
                        >
                          <image
                            href={tileSpriteUrls[pathPreviewId]}
                            width={worldCellSize}
                            height={worldCellSize}
                            preserveAspectRatio="none"
                          />
                        </pattern>
                      )}
                    </defs>

                    <TilesSvgLayer
                      baseMap={baseMap}
                      autotileSets={autotileSets}
                      customSprites={customSprites}
                      layersVisible={layersVisible}
                      debrisVisible={objectLayersVisible.debris}
                      tileSpriteUrls={tileSpriteUrls}
                      grassPreviewId={grassPreviewId}
                      stonePreviewId={stonePreviewId}
                      layerSettings={layerSettings}
                      baseStoneCells={baseStoneCells}
                      snapshot={snapshot}
                      paintedTileEntries={paintedTileEntries}
                      paintedDebrisEntries={paintedDebrisEntries}
                    />

                    <PathSvgLayer
                        baseMap={baseMap}
                        mapPaths={mapPaths}
                        showPathRegions={showPathRegions}
                        showLanePath={showLanePath}
                        hidePathLines={hidePathLines}
                        showFlowArrows={showFlowArrows}
                        flowFieldPreview={flowFieldPreview}
                        layerSettings={layerSettings}
                        pathPreviewId={pathPreviewId}
                        tileSpriteUrls={tileSpriteUrls}
                        selectedPathId={selectedPathId}
                        hoveredPathId={hoveredPathTarget.pathId}
                        hoveredPathPointId={hoveredPathTarget.pointId}
                        selectedEntity={selectedEntity}
                        selectedLayerMode={selectedLayerMode}
                        editorMode={editorMode}
                        activeTool={activeTool}
                        isBoxSelected={isBoxSelected}
                        onSelectMapObject={handleSelectMapObject}
                      />

                    {/* Optional Terrain Grid */}
                    {showGrid && (layersVisible.terrain || layersVisible.terrainLane) && (
                      <g opacity={0.28} pointerEvents="none">
                        {Array.from({ length: worldTilesX + 1 }, (_, i) => (
                          <line
                            key={`gx-${i}`}
                            x1={i * worldCellSize}
                            y1={0}
                            x2={i * worldCellSize}
                            y2={worldHeight}
                            stroke={i % 5 === 0 ? '#f6d887' : '#d4c3a2'}
                            strokeWidth={i % 5 === 0 ? 3 : 1}
                          />
                        ))}
                        {Array.from({ length: worldTilesY + 1 }, (_, j) => (
                          <line
                            key={`gy-${j}`}
                            x1={0}
                            y1={j * worldCellSize}
                            x2={worldWidth}
                            y2={j * worldCellSize}
                            stroke={j % 5 === 0 ? '#f6d887' : '#d4c3a2'}
                            strokeWidth={j % 5 === 0 ? 3 : 1}
                          />
                        ))}
                      </g>
                    )}

                    {/* Mirror Symmetry Axis */}
                    {mirrorSymmetry &&
                      getMirrorGuideLines(worldWidth, worldHeight, mirrorAxis).map((line, idx) => (
                        <line
                          key={`mirror-guide-${idx}`}
                          x1={line.x1}
                          y1={line.y1}
                          x2={line.x2}
                          y2={line.y2}
                          stroke="#38bdf8"
                          strokeWidth={6}
                          strokeDasharray="24 16"
                          opacity={0.75}
                          pointerEvents="none"
                        />
                      ))}

                    <ObjectsSvgLayer
                      baseMap={baseMap}
                      snapshot={snapshot}
                      objectLayersVisible={objectLayersVisible}
                      activeTool={activeTool}
                      editorMode={editorMode}
                      selectedEntity={selectedEntity}
                      proceduralObjects={proceduralObjects}
                      allUnitItems={activeUnitItems}
                      tileSpriteUrls={tileSpriteUrls}
                      getEditorSpriteDimensions={getEditorSpriteDimensions}
                      renderMapSprite={renderMapSprite}
                      isBoxSelected={isBoxSelected}
                      onSelectMapObject={handleSelectMapObject}
                    />

                    {editorMode === 'actions' && (
                      <ActionsSvgLayer
                        baseMap={baseMap}
                        snapshot={snapshot}
                        mapPaths={mapPaths}
                        selectedRule={selectedRule}
                        pickTarget={pickTarget}
                      />
                    )}

                    {editorMode === 'objects' &&
                      activeTool === 'select' &&
                      hoveredObject &&
                      !selectionBox &&
                      !objectDragRef.current && (
                        <circle
                          cx={hoveredObject.x}
                          cy={hoveredObject.y}
                          r={Math.max(24, hoveredObject.radius + 6)}
                          fill="rgba(253, 224, 71, 0.14)"
                          stroke="#fde047"
                          strokeWidth={4}
                          strokeDasharray="8 5"
                          pointerEvents="none"
                        />
                      )}

                    {boxSelectedEntities.map((entity) => (
                      <circle
                        key={`${entity.source}-${entity.id}`}
                        cx={entity.x}
                        cy={entity.y}
                        r={Math.max(28, entity.radius + 10)}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={5}
                        strokeDasharray="10 7"
                        pointerEvents="none"
                      />
                    ))}

                    {editorMode === 'tiles' && selectedTileArea && (
                      <rect
                        x={selectedTileArea.col1 * worldCellSize}
                        y={selectedTileArea.row1 * worldCellSize}
                        width={(selectedTileArea.col2 - selectedTileArea.col1 + 1) * worldCellSize}
                        height={(selectedTileArea.row2 - selectedTileArea.row1 + 1) * worldCellSize}
                        fill="rgba(56, 189, 248, 0.18)"
                        stroke="#38bdf8"
                        strokeWidth={6}
                        strokeDasharray="18 10"
                        pointerEvents="none"
                      />
                    )}

                    {selectionBox && (
                      <rect
                        x={Math.min(selectionBox.x1, selectionBox.x2)}
                        y={Math.min(selectionBox.y1, selectionBox.y2)}
                        width={Math.abs(selectionBox.x2 - selectionBox.x1)}
                        height={Math.abs(selectionBox.y2 - selectionBox.y1)}
                        fill="rgba(56, 189, 248, 0.14)"
                        stroke="#38bdf8"
                        strokeWidth={3}
                        strokeDasharray="12 8"
                        pointerEvents="none"
                      />
                    )}

                    {/* Hover Tile Reticle */}
                    {hoverCoords && (activeTool !== 'select' || editorMode === 'tiles') && (
                      <rect
                        x={hoverCoords.col * worldCellSize}
                        y={hoverCoords.row * worldCellSize}
                        width={worldCellSize}
                        height={worldCellSize}
                        fill={
                          activeTool === 'eraser'
                            ? 'rgba(239, 68, 68, 0.25)'
                            : 'rgba(253, 224, 71, 0.22)'
                        }
                        stroke={activeTool === 'eraser' ? '#f87171' : '#fde047'}
                        strokeWidth={4}
                        pointerEvents="none"
                      />
                    )}
                  </svg>
                </div>
              )}
              </div>
            </div>
          </main>

          {/* Box 2: Properties -> (Color Palette / Object Editor) -> Layers -> Layer Options -> Palettes */}
          <aside className="rpg-panel p-2.5 col-span-2 lg:col-span-1 flex flex-col sm:grid sm:grid-cols-2 lg:flex lg:flex-col gap-3 min-h-[540px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden">
            {/* Sub-column A: Properties -> Color Palette / Object Editor -> Layers -> Layer Options */}
            <div className="flex flex-col gap-3">
              {/* 1. Properties */}
              <section className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                    {icons.settings && (
                      <img src={icons.settings} alt="" className="pixel-img w-3.5 h-3.5" />
                    )}
                    <span>PROPERTIES</span>
                  </div>
                  {editorMode !== 'image' &&
                    editorMode !== 'atlas' &&
                    editorMode !== 'actions' &&
                    canDeleteSelected && (
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      title="Delete selected item"
                      className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-1"
                    >
                      {icons.trash && <img src={icons.trash} alt="" className="pixel-img w-3 h-3" />}
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {editorMode === 'image' ? (
                  <PaintPropertiesSection
                    selectedImageSprite={selectedImageSprite}
                    customSprites={customSprites}
                    imageColor={imageColor}
                    hoverImagePixel={hoverImagePixel}
                    inspectedPixel={inspectedPixel}
                    selectedPixelArea={selectedPixelArea}
                  />
                ) : editorMode === 'atlas' ? (
                  <AtlasPropertiesSection
                    selectedSprite={selectedImageSprite}
                    customSprites={customSprites}
                    autotileSets={autotileSets}
                    canDelete={atlasManifest.sprites.length > 1}
                    onRenameSprite={handleRenameAtlasSprite}
                    onChangeCategory={handleChangeAtlasSpriteCategory}
                    onEditPixels={(key) => {
                      handleSelectCollectionSprite(key);
                      selectEditorMode('image');
                    }}
                    onDeleteSprite={handleDeleteCollectionSprite}
                  />
                ) : editorMode === 'actions' ? (
                  <ActionPropertiesSection
                    selectedRule={selectedRule}
                    pickTarget={pickTarget}
                    onUpdateRule={handleUpdateActionRule}
                    onDuplicateRule={handleDuplicateActionRule}
                    onCancelPick={() => setPickTarget(null)}
                  />
                ) : (
                  <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
                    <div className="flex items-center gap-2">
                      <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
                        {selectedIconUrl && (
                          <img
                            src={selectedIconUrl}
                            alt={selectedEntity.title}
                            className="pixel-img max-w-7 max-h-7 object-contain"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#fff5db] truncate">
                          {boxSelectedEntities.length > 1
                            ? `${boxSelectedEntities.length} objects selected`
                            : selectedEntity.title}
                        </div>
                        <div className="text-[9px] text-[#c7baaa] truncate">
                          {selectedEntity.kind}
                        </div>
                        <div className="text-[8px] text-[#e6b85f] truncate">
                          {selectedEntity.behavior}
                        </div>
                      </div>
                    </div>

                    {selectedEntity.source === 'tile' && (
                      <label className="text-[9px] text-[#d4c3a2] flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
                        Terrain tile
                        <select
                          value={
                            (selectedEntity.id && snapshot.paintedTiles[selectedEntity.id]) ??
                            getDefaultTileKindFromMap(
                              baseMap,
                              Number(selectedEntity.id?.split(',')[0] ?? 0),
                              Number(selectedEntity.id?.split(',')[1] ?? 0)
                            )
                          }
                          onChange={(event) => updateSelectedTile(event.target.value)}
                          className="rpg-well max-w-36 px-1 py-1 text-[9px]"
                        >
                          {TILE_MODE_ITEMS.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {(selectedEntity.source === 'path' || selectedEntity.source === 'pathPoint') &&
                      selectedPathObj && (
                        <PathPropertiesSection
                          selectedEntitySource={selectedEntity.source}
                          selectedEntityId={selectedEntity.id}
                          selectedPathObj={selectedPathObj}
                          onTogglePathClosed={togglePathClosed}
                          onSelectPathLine={selectPathLine}
                          onSelectPathPoint={selectPathPointItem}
                        />
                      )}

                    <div className="grid grid-cols-2 items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2] border-t border-[#3b2d22] pt-1.5">
                      <label htmlFor="selected-x">World X</label>
                      <input
                        id="selected-x"
                        type="number"
                        min="0"
                        max={worldWidth}
                        value={selectedEntity.x}
                        disabled={
                          boxSelectedEntities.length > 1 ||
                          selectedEntity.source === 'tile' ||
                          selectedEntity.source === 'path' ||
                          selectedEntity.source === 'none' ||
                          selectedEntity.source === 'palette'
                        }
                        onChange={(event) => updateSelectedProperty('x', Number(event.target.value))}
                        className="rpg-well w-full px-1 py-0.5 text-right font-rpg-num text-[#ffe9b3] disabled:opacity-50"
                      />
                      <label htmlFor="selected-y">World Y</label>
                      <input
                        id="selected-y"
                        type="number"
                        min="0"
                        max={worldHeight}
                        value={selectedEntity.y}
                        disabled={
                          boxSelectedEntities.length > 1 ||
                          selectedEntity.source === 'tile' ||
                          selectedEntity.source === 'path' ||
                          selectedEntity.source === 'none' ||
                          selectedEntity.source === 'palette'
                        }
                        onChange={(event) => updateSelectedProperty('y', Number(event.target.value))}
                        className="rpg-well w-full px-1 py-0.5 text-right font-rpg-num text-[#ffe9b3] disabled:opacity-50"
                      />
                      <span>Tile Col / Row</span>
                      <span className="font-rpg-num text-right text-[#ffe9b3]">
                        {Math.floor(selectedEntity.x / worldCellSize)},{' '}
                        {Math.floor(selectedEntity.y / worldCellSize)}
                      </span>
                      {selectedEntity.team && (
                        <>
                          <span>Team:</span>
                          <span className="text-right uppercase text-[#ffe9b3]">
                            {selectedEntity.team}
                          </span>
                        </>
                      )}
                      {selectedEntity.blocksPathfinding !== undefined && (
                        <>
                          <span>Blocks Path:</span>
                          <input
                            type="checkbox"
                            checked={selectedEntity.blocksPathfinding}
                            disabled={boxSelectedEntities.length > 1}
                            onChange={(event) =>
                              updateSelectedProperty('blocksPathfinding', event.target.checked)
                            }
                            aria-label="Blocks pathfinding"
                            className="justify-self-end accent-[#e6b85f]"
                          />
                        </>
                      )}
                    </div>

                    {editorMode === 'objects' && (
                      <ObjectEditorPanel
                        embedded
                        objectEditorItem={objectEditorItem}
                        objectEditorItemId={objectEditorItemId}
                        propItems={PROP_ITEMS}
                        debrisItems={DEBRIS_ITEMS}
                        unitItems={activeUnitItems}
                        spriteEntries={atlasManifest.sprites}
                        objectOverrides={objectOverrides}
                        tileSpriteUrls={tileSpriteUrls}
                        onSelectItemId={setObjectEditorItemId}
                        onUpdateOverrides={setObjectOverrides}
                        onResetItemOverride={(itemId) => {
                          setObjectOverrides((current) => {
                            const next = { ...current };
                            delete next[itemId];
                            return next;
                          });
                          setStatusMessage(`Reset ${objectEditorItem.label} properties to defaults.`);
                        }}
                      />
                    )}
                  </div>
                )}
              </section>

              {/* Color Palette (below Properties in Image mode) */}
              {editorMode === 'image' && (
                <PaintColorPalette
                  paletteColors={imagePaletteColors}
                  imageColor={imageColor}
                  imageColorInput={imageColorInput}
                  activeTool={activeTool}
                  onSelectPaletteColor={(hex) => selectPaletteColor(hex)}
                  onAddPaletteColor={handleAddPaletteColor}
                  onRemovePaletteColor={handleRemovePaletteColor}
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
                />
              )}

              {/* Layer visibility (Mode-specific) */}
              {editorMode === 'image' && (
                <PaintLayersBox
                  layers={currentImageLayers}
                  activeLayerId={activeImageLayerId}
                  customSprites={customSprites}
                  eyeIconUrl={icons.eye}
                  layersIconUrl={icons.layers}
                  onSelectLayer={handleSelectImageLayer}
                  onToggleLayerVisibility={handleToggleImageLayerVisibility}
                  onRenameLayer={handleRenameImageLayer}
                  onChangeLayerOpacity={handleChangeImageLayerOpacity}
                  onMoveLayer={handleMoveImageLayer}
                  onAddLayer={handleAddImageLayer}
                  onDeleteLayer={handleDeleteImageLayer}
                  onMergeVisible={() => void handleMergeVisibleImageLayers()}
                />
              )}

              {editorMode === 'tiles' && (
                <TilesLayersBox
                  selectedTileLayerId={selectedTileLayerId}
                  grassLabel={layerSettings.tiles.grass.label ?? 'Grass'}
                  laneLabel={layerSettings.tiles.lane.label ?? 'Lane'}
                  grassVisible={layersVisible.terrain}
                  laneVisible={layersVisible.terrainLane}
                  laneDeleted={Boolean(layerSettings.tiles.laneDeleted)}
                  grassBlocks={Boolean(layerSettings.tiles.grass.blocksPathfinding)}
                  laneBlocks={Boolean(layerSettings.tiles.lane.blocksPathfinding)}
                  grassPatternLabel={
                    layerSettings.tiles.grass.pattern === 'autotile'
                      ? '3×3'
                      : layerSettings.tiles.grass.procedural
                        ? layerSettings.tiles.grass.pattern
                        : 'fixed'
                  }
                  laneTileCount={baseStoneCells.length}
                  lanePatternLabel={
                    layerSettings.tiles.lane.pattern === 'autotile'
                      ? '3×3'
                      : layerSettings.tiles.lane.procedural
                        ? layerSettings.tiles.lane.pattern
                        : 'fixed'
                  }
                  customTileLayers={customTileLayers}
                  customLayerTiles={snapshot.customLayerTiles}
                  eyeIconUrl={icons.eye}
                  layersIconUrl={icons.layers}
                  onSelectTileLayer={handleSelectTileLayer}
                  onToggleTileLayerVisibility={handleToggleTileLayerVisibility}
                  onCreateTileLayer={handleCreateCustomTileLayer}
                  onRenameTileLayer={handleRenameTileLayer}
                  onDeleteCustomTileLayer={handleDeleteCustomTileLayer}
                />
              )}

              {editorMode === 'paths' && (
                <PathLayersBox
                  paths={mapPaths}
                  selectedPathId={selectedPathId}
                  eyeIconUrl={icons.eye}
                  layersIconUrl={icons.layers}
                  onSelectPath={selectPathLine}
                  onTogglePathVisibility={handleTogglePathVisibility}
                  onRenamePath={handleRenamePathLayer}
                  onCreatePath={handleCreateNewPath}
                  onDeletePath={handleDeletePathLayer}
                />
              )}

              {editorMode === 'objects' && (
                <ObjectLayersBox
                  activeUnitTab={unitTab}
                  objectLayersVisible={objectLayersVisible}
                  layerLabels={layerSettings.objects.layerLabels}
                  counts={objectLayerCounts}
                  eyeIconUrl={icons.eye}
                  layersIconUrl={icons.layers}
                  onSelectObjectLayer={handleSelectObjectLayer}
                  onToggleObjectLayer={handleToggleObjectLayer}
                  onRenameObjectLayer={handleRenameObjectLayer}
                />
              )}

              {editorMode === 'actions' && (
                <ActionLayersBox
                  rules={mapActions}
                  selectedRuleId={selectedRuleId}
                  eyeIconUrl={icons.eye}
                  layersIconUrl={icons.layers}
                  onSelectRule={(ruleId) => {
                    setSelectedRuleId(ruleId);
                    setPickTarget(null);
                  }}
                  onToggleRuleEnabled={handleToggleActionRuleEnabled}
                  onRenameRule={handleRenameActionRule}
                  onCreateRule={handleCreateActionRule}
                  onDeleteRule={handleDeleteActionRule}
                  onMoveRule={handleMoveActionRule}
                />
              )}

              <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
                    {icons.layers && <img src={icons.layers} alt="" className="pixel-img w-3.5 h-3.5" />}
                    <span>LAYER OPTIONS</span>
                  </div>
                  <span className="text-[8px] uppercase text-[#7dd3fc]">{editorMode}</span>
                </div>

                {editorMode === 'image' && (
                  <PaintLayerOptions
                    imageReady={imageReady}
                    canRevert={Boolean(
                      imageReady && selectedImageSprite && customSprites[selectedImageSprite.key]
                    )}
                    onClearSprite={handleClearImageSprite}
                    onRevertSprite={handleRevertImageSprite}
                    onExportPng={handleExportImage}
                    onExportSheet={() => void handleExportSpriteCollection()}
                  />
                )}

                {editorMode === 'atlas' && (
                  <AtlasGridOptions
                    manifest={atlasManifest}
                    onUpdateGrid={handleUpdateAtlasGrid}
                    onOptimizeGrid={handleOptimizeAtlasGrid}
                    onExportPng={() => void handleExportSpriteCollection()}
                    onExportJson={handleExportAtlasJson}
                  />
                )}

                {editorMode === 'tiles' && (
                  <TilesLayerOptions
                    activeTileLayerId={selectedTileLayerId}
                    activeLayerName={activeTileLayerName}
                    activeTerrainSettings={activeTileLayerSettings}
                    autotileSets={autotileSets}
                    onRenameLayer={handleRenameTileLayer}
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
                  />
                )}

                {editorMode === 'paths' && (
                  <PathLayerOptions
                    snapPathsToGrid={snapPathsToGrid}
                    showLanePath={showLanePath}
                    hidePathLines={hidePathLines}
                    showPathRegions={showPathRegions}
                    showFlowArrows={showFlowArrows}
                    onSnapPathsToGridChange={setSnapPathsToGrid}
                    onShowLanePathChange={setShowLanePath}
                    onHidePathLinesChange={setHidePathLines}
                    onShowPathRegionsChange={setShowPathRegions}
                    onShowFlowArrowsChange={setShowFlowArrows}
                  />
                )}

                {editorMode === 'objects' && (
                  <ObjectLayerOptions
                    snapObjectsToGrid={snapObjectsToGrid}
                    onSnapObjectsToGridChange={setSnapObjectsToGrid}
                    showFlowArrows={showFlowArrows}
                    onShowFlowArrowsChange={setShowFlowArrows}
                  />
                )}

                {editorMode === 'actions' && (
                  <ActionLayerOptions onResetDefaults={handleResetDefaultActionRules} />
                )}
              </section>

              {editorMode === 'atlas' && (
                <AtlasAutotileSection
                  autotileSets={autotileSets}
                  selectedSpriteKey={selectedImageSpriteKey}
                  customSprites={customSprites}
                  onAssignSlot={handleAssignAutotileSlot}
                  onCreateAutotileSet={handleCreateAutotileSet}
                  onSelectSprite={(key) => {
                    setSelectedImageSpriteKey(key);
                    setStatusMessage(`Selected 3×3 slot sprite "${key}".`);
                  }}
                />
              )}
            </div>

            {/* Sub-column B: Palette Box */}
            <div className="border-t border-[#4d3c2b] pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-2.5 flex flex-col gap-3">
              {editorMode === 'image' ? (
                <PaintSpriteCollection
                  sprites={atlasManifest.sprites}
                  search={imageSpriteSearch}
                  onSearchChange={setImageSpriteSearch}
                  selectedSpriteKey={selectedImageSpriteKey}
                  customSprites={customSprites}
                  onSelectSprite={handleSelectCollectionSprite}
                  onCreateSprite={handleCreateCollectionSprite}
                  onDeleteSprite={handleDeleteCollectionSprite}
                />
              ) : editorMode === 'atlas' ? (
                <AtlasSpriteCollection
                  sprites={atlasManifest.sprites}
                  search={imageSpriteSearch}
                  onSearchChange={setImageSpriteSearch}
                  selectedSpriteKey={selectedImageSpriteKey}
                  customSprites={customSprites}
                  onSelectSprite={handleSelectCollectionSprite}
                  onCreateSprite={handleCreateCollectionSprite}
                  onDeleteSprite={handleDeleteCollectionSprite}
                />
              ) : editorMode === 'actions' ? (
                <ActionRuleEditorBox
                  rule={selectedRule}
                  mapPaths={mapPaths}
                  availableTileIds={availableTileIds}
                  pickTarget={pickTarget}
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
                  onCancelPick={() => setPickTarget(null)}
                  onUpdateRule={handleUpdateActionRule}
                />
              ) : (
                <>
                  {/* 3. Tile palette */}
                  {(editorMode === 'tiles' ||
                    (editorMode === 'paths' && Boolean(selectedPathObj))) && (
                    <section className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#ffe9b3] tracking-wider">
                          {editorMode === 'tiles' ? 'TERRAIN PALETTE' : 'PATH PAINT'}
                        </span>
                        <span className="text-[8px] text-[#c7baaa]">
                          {editorMode === 'tiles'
                            ? `${activeTileLayerName} · ${activeTileLayerSettings.pattern === 'autotile' ? 'auto-tiles' : 'tiles'}`
                            : `${selectedPathObj?.name ?? 'Path'} · ${layerSettings.path.sprites.length} sprites`}
                        </span>
                      </div>
                      <div className="flex flex-col gap-2 rpg-well p-1.5">
                        {editorMode === 'tiles' ? (
                          <TilesPalettePanel
                            activeTileLayerId={selectedTileLayerId}
                            activeLayerName={activeTileLayerName}
                            activePattern={activeTileLayerSettings.pattern}
                            activeAutotileSetId={activeTileLayerSettings.autotileSetId}
                            enabledSprites={activeTileLayerSettings.sprites}
                            tileItems={allTileItems}
                            autotileSets={autotileSets}
                            autotileSpriteKeys={autotileSpriteKeys}
                            tileSpriteUrls={tileSpriteUrls}
                            onAddLayerSprite={handleAddLayerSprite}
                            onRemoveLayerSprite={handleRemoveLayerSprite}
                            onSelectAutotileSet={handleSelectAutotileSet}
                          />
                        ) : (
                          <PathPaintPanel
                            layerSettings={layerSettings}
                            grassTerrainItems={grassTerrainItems}
                            stoneTerrainItems={stoneTerrainItems}
                            renderPaletteButton={renderPaletteButton}
                            onUpdatePathSettings={(updater) =>
                              setLayerSettings((current) => ({
                                ...current,
                                path: updater(current.path),
                              }))
                            }
                            onPaint={applyPathPaintToTiles}
                          />
                        )}
                      </div>
                    </section>
                  )}

                  {/* 4. Object / Unit palette */}
                  {(editorMode === 'objects' ||
                    (editorMode === 'paths' && Boolean(selectedPathObj))) && (
                    <section
                      className={`${editorMode === 'paths' ? 'border-t border-[#4d3c2b] pt-2.5' : ''} flex flex-col gap-1.5`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#ffe9b3] tracking-wider">
                          {editorMode === 'objects' ? 'OBJECTS PALETTE' : 'OBJECT SCATTER'}
                        </span>
                        <span className="text-[8px] text-[#c7baaa]">
                          {editorMode === 'paths'
                            ? `${selectedPathObj?.name ?? 'Path'} · ${activePathScatter.unitTypes.length} selected`
                            : 'Place on Map'}
                        </span>
                      </div>

                      {editorMode === 'paths' ? (
                        <UnitsScatterControls
                          activePathScatter={activePathScatter}
                          isClosedRegion={Boolean(
                            selectedPathObj?.closed && selectedPathObj.points.length >= 3
                          )}
                          scatteredCount={selectedPathScatteredObjects.length}
                          onUpdateSelectedPathScatter={updateSelectedPathScatter}
                          onReseedScatter={handleReseedSelectedPathScatter}
                          onStampScatteredUnits={handleStampScatteredUnits}
                          unitTab={unitTab}
                          onSelectUnitTab={setUnitTab}
                          visibleUnitItems={visibleUnitItems}
                          renderPaletteButton={renderPaletteButton}
                        />
                      ) : (
                        <ObjectPaletteControls
                          unitTab={unitTab}
                          onSelectObjectTab={(tab) => {
                            setUnitTab(tab);
                          }}
                          visibleUnitItems={visibleUnitItems}
                          canRemoveSelectedUnit={canRemoveSelectedUnit}
                          hasRemovedBuiltInUnits={hasRemovedBuiltInUnits}
                          onAddPaletteUnit={handleAddPaletteUnit}
                          onRemovePaletteUnit={handleRemovePaletteUnit}
                          onRestoreDefaultUnits={handleRestoreDefaultUnits}
                          renderPaletteButton={renderPaletteButton}
                        />
                      )}
                    </section>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>

        <EditorPanelModal
          editorPanel={editorPanel}
          currentMapId={baseMap.id}
          inGameMaps={inGameMaps}
          saveMapName={saveMapName}
          saveMapError={saveMapError}
          onClose={() => setEditorPanel(null)}
          onLoadInGameMap={handleLoadInGameMap}
          onDeleteInGameMap={handleDeleteInGameCustomMap}
          onSaveMapNameChange={(name) => {
            setSaveMapName(name);
            if (saveMapError) setSaveMapError('');
          }}
          onConfirmSaveInGame={handleConfirmSaveInGame}
        />

        {pendingImportFile && (
          <MapImportPickerModal
            candidates={pendingImportFile.candidates}
            fileName={pendingImportFile.fileName}
            onPickCandidate={(candidate) => {
              const name = pendingImportFile.fileName;
              setPendingImportFile(null);
              loadImportedCandidateIntoEditor(candidate, name);
            }}
            onCancel={() => setPendingImportFile(null)}
          />
        )}

        {editorPanel === 'mapSettings' && (
          <MapSettingsModal
            open
            baseMap={baseMap}
            sprites={atlasManifest.sprites}
            customSprites={customSprites}
            onClose={() => setEditorPanel(null)}
            onApplySettings={(updated) => {
              const hydratedUpdated = hydrateEditorMapData(updated);
              setBaseMap(hydratedUpdated);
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
                `Applied settings for "${hydratedUpdated.name}" (${hydratedUpdated.world.tilesX}×${hydratedUpdated.world.tilesY} tiles · ${hydratedUpdated.world.cellSize}px cell).`
              );
            }}
          />
        )}

        {/* Bottom Status Bar */}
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
                } · SPRITE: ${(selectedImageSprite?.key ?? 'NONE').toUpperCase()} · EDITED: ${Object.keys(customSprites).length}`
              : editorMode === 'atlas'
                ? `ATLAS · SPRITES: ${atlasManifest.sprites.length} · GRID: ${atlasManifest.grid.cols} COLS (${atlasManifest.grid.cellW}×${atlasManifest.grid.cellH})`
                : editorMode === 'actions'
                  ? `ACTIONS · RULES: ${mapActions.length} (${mapActions.filter((r) => r.enabled).length} ACTIVE)`
                  : `TOOL: ${activeTool.toUpperCase()} · ACTIVE: ${activeBrush.label.toUpperCase()} · TILES: ${paintedTileEntries.length} · OBJECTS: ${snapshot.placedItems.length}`}
          </span>
        </footer>
      </section>
    </div>
  );
};
