import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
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
  Workflow,
  X,
  Trees,
} from 'lucide-react';
import SPRITE_COLLECTION from '../assets/sprite-collection.json';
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
} from '../game/atlas';
import { resolveAutotileSet } from '../game/autotile';
import {
  CELL_SIZE,
  cloneMapData,
  CustomTileLayerDef,
  DEFAULT_MAP_DATA,
  getMapPaths,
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
} from '../game/constants';
import {
  deleteCustomInGameMap,
  extractMapCandidatesFromJsonText,
  getInGameMaps,
  ImportedMapCandidate,
  InGameMapEntry,
  saveCustomInGameMap,
} from '../game/mapStorage';
import { buildNavigationGrid, VectorFlowField } from '../game/pathfinding';
import { getSpriteDataUrl } from '../game/sprites';
import { MapImportPickerModal } from './MapImportPickerModal';
import { DEFAULT_ACTION_ROWS, EditorPanelModal } from './mapEditor/actions';
import {
  AtlasAutotileSection,
  AtlasGridOptions,
  AtlasPropertiesSection,
  AtlasSpriteCollection,
  AtlasViewport,
  createStarterAutotileSlotDataUrl,
  normalizeSpriteCollectionManifest,
} from './mapEditor/atlas';
import {
  collectObjectsInSelection,
  eraseAtPointSnapshot,
  ObjectEditorPanel,
  ObjectLayerOptions,
  ObjectLayersBox,
  ObjectPaletteControls,
  ObjectsSvgLayer,
  placeObjectSnapshot,
} from './mapEditor/object';
import {
  createBlankSpriteDataUrl,
  exportSpriteCollectionSheet,
  getCanvasPixelCoords,
  ImageBox,
  InspectedPixel,
  normalizeHexColor,
  PaintColorPalette,
  PaintLayerOptions,
  PaintLayersBox,
  PaintPropertiesSection,
  PaintSpriteCollection,
  PaintViewport,
  rgbToHex,
} from './mapEditor/paint';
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
} from './mapEditor/path';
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
} from './mapEditor/tiles';
import {
  ActionRow,
  ALL_PALETTE_ITEMS,
  AssetTab,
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
  hydrateEditorMapData,
  hydrateObjectOverridesFromMap,
  ImageSpriteLayer,
  LayerKey,
  ObjectLayerKey,
  ObjectOverride,
  PaletteItem,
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
} from './mapEditor/types';

interface MapEditorMenuProps {
  onBack: () => void;
  onTestMap: (mapData: MapData) => void;
  onSavedMap?: (savedMap: MapData) => void;
  initialMap?: MapData | null;
}

export const MapEditorMenu: React.FC<MapEditorMenuProps> = ({
  onBack,
  onTestMap,
  onSavedMap,
  initialMap,
}) => {
  const [baseMap, setBaseMap] = useState<MapData>(() =>
    hydrateEditorMapData(initialMap ?? DEFAULT_MAP_DATA)
  );
  const [activeTool, setActiveTool] = useState<EditorToolId>('brush');
  const [, setAssetTab] = useState<AssetTab>('terrain');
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
  const [imageReady, setImageReady] = useState(false);
  const [imageReloadNonce, setImageReloadNonce] = useState(0);
  const [hoverImagePixel, setHoverImagePixel] = useState<{ x: number; y: number } | null>(null);
  const [inspectedPixel, setInspectedPixel] = useState<InspectedPixel | null>(null);
  const [actionRows, setActionRows] = useState<ActionRow[]>(DEFAULT_ACTION_ROWS);
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [selectedLayerKey, setSelectedLayerKey] = useState<LayerKey>('terrain');
  const [selectedTileLayerId, setSelectedTileLayerId] = useState<string>('grass');
  const [layerSettings, setLayerSettings] = useState<MapEditorLayerSettings>(() =>
    getLayerSettings(initialMap ?? DEFAULT_MAP_DATA)
  );
  const [zoomIndex, setZoomIndex] = useState(2); // 100%
  const [layersVisible, setLayersVisible] = useState<Record<LayerKey, boolean>>({
    terrain: true,
    terrainLane: true,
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
    x: Math.round(WORLD_WIDTH / 2),
    y: Math.round(WORLD_HEIGHT / 2),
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
      base.customLayerTiles[layer.id] = [...layer.tiles];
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
  const viewportScrollRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 720, h: 520 });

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
    const el = viewportScrollRef.current;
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

  useEffect(() => {
    const el = viewportMainRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1 : -1;
      setZoomIndex((current) => {
        const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, current + delta));
        if (next !== current) {
          setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
        }
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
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
    const fitScale = Math.min(availW / WORLD_WIDTH, availH / WORLD_HEIGHT);
    return {
      displayW: Math.max(160, Math.round(WORLD_WIDTH * fitScale * zoom)),
      displayH: Math.max(120, Math.round(WORLD_HEIGHT * fitScale * zoom)),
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
    return atlasManifest.sprites
      .filter(
        (s) =>
          s.category === 'Terrain & Forest' &&
          !TERRAIN_SPRITE_IDS.has(s.key) &&
          !s.key.startsWith('ro') &&
          !s.key.startsWith('debris') &&
          !s.autotileSlot
      )
      .map((s) => ({
        id: s.key,
        label: s.key,
        spriteKey: s.key,
        group: 'grass',
        paletteKind: 'terrain',
        assetTab: 'terrain',
        kindHint: 'Custom Tile Sprite',
        defaultRadius: 24,
        drawSize: CELL_SIZE,
        previewColor: '#618b33',
      }));
  }, [atlasManifest.sprites]);
  const visibleUnitItems = useMemo(() => {
    if (editorMode === 'objects') {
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
    () => getProceduralMapObjects(baseMap, layerSettings),
    [baseMap, layerSettings]
  );

  const baseStoneCells = useMemo(() => {
    const cells: Array<{ col: number; row: number }> = [];
    for (let r = 0; r < baseMap.terrain.length; r++) {
      const rowStr = baseMap.terrain[r];
      for (let c = 0; c < rowStr.length; c++) {
        if (rowStr[c] === 'l') cells.push({ col: c, row: r });
      }
    }
    return cells;
  }, [baseMap]);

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
      snapshot,
      getProceduralObjects: getProceduralMapObjects,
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
      snapshot,
      getProceduralObjects: getProceduralMapObjects,
    });
    const { jps } = buildNavigationGrid(editedMap);
    const field = new VectorFlowField(jps, targetPt.x, targetPt.y);
    return buildFlowFieldArrowPaths(field, jps);
  }, [
    showFlowArrows,
    baseMap,
    customSprites,
    layerSettings,
    objectOverrides,
    customUnits,
    removedPaletteUnitIds,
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
    setImageReloadNonce((n) => n + 1);
    const hydratedSnapshot = cloneSnapshot(EMPTY_SNAPSHOT);
    for (const layer of hydrated.editorLayers?.tiles?.customLayers ?? []) {
      hydratedSnapshot.customLayerTiles[layer.id] = [...layer.tiles];
    }
    setSnapshot(hydratedSnapshot);
    setUndoStack([]);
    setRedoStack([]);
    setImageUndoStack([]);
    setImageRedoStack([]);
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
    setSelectedEntity({
      source: 'none',
      title: hydrated.name,
      kind: 'Loaded Map',
      behavior: 'Map loaded',
      x: Math.round(((hydrated.world?.tilesX ?? WORLD_TILES_X) * CELL_SIZE) / 2),
      y: Math.round(((hydrated.world?.tilesY ?? WORLD_TILES_Y) * CELL_SIZE) / 2),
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
    link.download = `${edited.id || 'olympus-lane'}-map.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${edited.id || 'olympus-lane'}-map.json.`);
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

  const undoHandlerRef = useRef(handleUndo);
  undoHandlerRef.current = handleUndo;
  const redoHandlerRef = useRef(handleRedo);
  redoHandlerRef.current = handleRedo;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editorPanel !== null || pendingImportFile !== null) return;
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorPanel, pendingImportFile]);

  const handleZoomOut = () => {
    setZoomIndex((z) => {
      const next = Math.max(0, z - 1);
      setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
      return next;
    });
  };

  const handleZoomIn = () => {
    setZoomIndex((z) => {
      const next = Math.min(ZOOM_LEVELS.length - 1, z + 1);
      setStatusMessage(`Zoom: ${Math.round(ZOOM_LEVELS[next] * 100)}%`);
      return next;
    });
  };

  const customTileLayers = useMemo(
    () => layerSettings.tiles.customLayers ?? [],
    [layerSettings.tiles.customLayers]
  );

  const handleSelectTileLayer = (layerId: string) => {
    setSelectedTileLayerId(layerId);
    setEditorMode('tiles');
    setSelectedLayerMode('tiles');
    setSelectedLayerKey(layerId === 'lane' ? 'terrainLane' : 'terrain');
    setSelectedBrushId(layerId === 'lane' ? 'stone0' : 'grass0');
    setAssetTab('terrain');
    if (activeTool === 'select') setActiveTool('brush');
    const name =
      layerId === 'grass'
        ? 'Grass'
        : layerId === 'lane'
          ? 'Lane'
          : customTileLayers.find((l) => l.id === layerId)?.name ?? 'Custom Layer';
    setStatusMessage(`Selected ${name} tile layer.`);
  };

  const handleToggleTileLayerVisibility = (layerId: string) => {
    if (layerId === 'grass' || layerId === 'lane') {
      const key: LayerKey = layerId === 'lane' ? 'terrainLane' : 'terrain';
      setLayersVisible((prev) => {
        const next = !prev[key];
        setStatusMessage(`${next ? 'Shown' : 'Hidden'} ${layerId === 'lane' ? 'Lane' : 'Grass'} layer.`);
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
    }
    if (target) setStatusMessage(`Deleted tile layer "${target.name}".`);
  };

  const handleRenameCustomTileLayer = (layerId: string, name: string) => {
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

  const handleDeletePathLayer = (pathId: string) => {
    const currentPaths = getMapPaths(baseMap);
    const target = currentPaths.find((p) => p.id === pathId);
    const nextPaths = currentPaths.filter((p) => p.id !== pathId);
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
    if (selectedPathId === pathId) {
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
    setStatusMessage(`Selected ${key} object layer.`);
  };

  const handleToggleObjectLayer = (key: ObjectLayerKey) => {
    setObjectLayersVisible((prev) => {
      const next = !prev[key];
      setStatusMessage(`${next ? 'Shown' : 'Hidden'} ${key} layer.`);
      return { ...prev, [key]: next };
    });
  };

  const selectEditorMode = (mode: EditorMode) => {
    setEditorMode(mode);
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
    if (mode === 'tiles') {
      setSelectedLayerMode('tiles');
      setSelectedLayerKey(selectedTileLayerId === 'lane' ? 'terrainLane' : 'terrain');
      setSelectedBrushId(selectedTileLayerId === 'lane' ? 'stone0' : 'grass0');
      setAssetTab('terrain');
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
      Math.min(property === 'x' ? WORLD_WIDTH : WORLD_HEIGHT, value)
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
      const newCol = Math.max(0, Math.min(WORLD_TILES_X - 1, Math.floor(nextX / CELL_SIZE)));
      const newRow = Math.max(0, Math.min(WORLD_TILES_Y - 1, Math.floor(nextY / CELL_SIZE)));
      const oldKey = selectedEntity.id;
      const newKey = `${newCol},${newRow}`;
      const snappedX = Math.round(newCol * CELL_SIZE + CELL_SIZE / 2);
      const snappedY = Math.round(newRow * CELL_SIZE + CELL_SIZE / 2);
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
    const x = Math.round(nx * WORLD_WIDTH);
    const y = Math.round(ny * WORLD_HEIGHT);
    const col = Math.max(0, Math.min(WORLD_TILES_X - 1, Math.floor(x / CELL_SIZE)));
    const row = Math.max(0, Math.min(WORLD_TILES_Y - 1, Math.floor(y / CELL_SIZE)));
    return { x, y, col, row };
  };

  const baseDebrisByTile = useMemo(() => {
    const map = new Map<string, string>();
    for (const fd of baseMap.floorDebris ?? []) {
      const c = Math.max(0, Math.min(WORLD_TILES_X - 1, Math.floor(fd.x / CELL_SIZE)));
      const r = Math.max(0, Math.min(WORLD_TILES_Y - 1, Math.floor(fd.y / CELL_SIZE)));
      map.set(`${c},${r}`, fd.kind);
    }
    return map;
  }, [baseMap.floorDebris]);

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
    return { pathId: null, pointId: null };
  }, [
    activeTool,
    editorMode,
    hoverCoords,
    selectionBox,
    showLanePath,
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
    const item = TERRAIN_ITEMS.find((candidate) => candidate.id === itemId) ?? TERRAIN_ITEMS[0];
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
      item.paletteKind !== 'terrain' &&
      item.paletteKind !== 'debris'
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
    if (item.assetTab) setAssetTab(item.assetTab);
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
      clear,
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
      ? Math.round(Math.floor(x / CELL_SIZE) * CELL_SIZE + CELL_SIZE / 2)
      : x;
    const placeY = snapObjectsToGrid
      ? Math.round(Math.floor(y / CELL_SIZE) * CELL_SIZE + CELL_SIZE / 2)
      : y;
    const { next, entity } = placeObjectSnapshot({
      snapshot,
      item,
      x: placeX,
      y: placeY,
      mirrorSymmetry,
      objectOverrides,
      paletteItems: allEditorPaletteItems,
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
      const mirroredKey = `${WORLD_TILES_X - 1 - col},${WORLD_TILES_Y - 1 - row}`;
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
    const nextPaths = currentPaths.map((p) => (p.id === pathId ? { ...p, closed } : p));
    setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
    const updated = nextPaths.find((p) => p.id === pathId);
    if (updated && selectedEntity.source === 'path' && selectedEntity.id === pathId) {
      setSelectedEntity(buildPathEntity(updated, layerSettings.path.width));
    }
    setStatusMessage(`${updated?.name ?? 'Path'} set to ${closed ? 'closed' : 'open'}.`);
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
        setStatusMessage(`Deleted ${boxSelectedEntities.length} selected path point(s).`);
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
      const nextPaths = getMapPaths(baseMap).filter((p) => p.id !== selectedEntity.id);
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
      setSelectedPathId(null);
      setBoxSelectedEntities([]);
      setStatusMessage(`Deleted ${selectedEntity.title}.`);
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
        const nextPaths = currentPaths
          .map((p) =>
            p.id === pathId ? { ...p, points: p.points.filter((_, idx) => idx !== ptIdx) } : p
          )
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
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
      return;
    }

    const next = cloneSnapshot(snapshot);
    if (selectedEntity.source === 'placed') {
      next.placedItems = next.placedItems.filter((p) => p.id !== selectedEntity.id);
      commitSnapshot(next);
      setBoxSelectedEntities([]);
      setStatusMessage(`Deleted ${selectedEntity.title}.`);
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
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    } else if (selectedEntity.source === 'building') {
      const idx = Number(selectedEntity.id);
      if (!Number.isNaN(idx) && !next.removedBuildingIndices.includes(idx)) {
        next.removedBuildingIndices.push(idx);
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    } else if (selectedEntity.source === 'camp') {
      if (!next.removedCampIds.includes(selectedEntity.id)) {
        next.removedCampIds.push(selectedEntity.id);
        commitSnapshot(next);
        setBoxSelectedEntities([]);
        setStatusMessage(`Removed ${selectedEntity.title}.`);
      }
    } else if (selectedEntity.source === 'debris') {
      const key = selectedEntity.id;
      if (effectiveDebrisByTile.has(key)) {
        if (baseDebrisByTile.has(key)) next.paintedDebris[key] = '';
        else delete next.paintedDebris[key];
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
        setStatusMessage(`Removed ${selectedEntity.title} debris.`);
      }
    }
  };

  const handleCanvasPointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y, col, row } = toWorldCoords(e);
    strokePaintedKeysRef.current.clear();

    if (selectedLayerMode === 'path' && activeTool === 'erasePath') {
      const currentPaths = getMapPaths(baseMap);
      const closestPath = findPathLineHit(currentPaths, x, y, 36, true);
      if (!closestPath) {
        setStatusMessage('Click directly on a path line or point to erase it.');
        return;
      }
      const nextPaths = currentPaths.filter((p) => p.id !== closestPath.id);
      setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
      if (selectedPathId === closestPath.id) {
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
      setStatusMessage(`Erased ${closestPath.name}.`);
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
      const nextPaths = currentPaths
        .map((p) =>
          p.id === erasedPath.id
            ? { ...p, points: p.points.filter((_, idx) => idx !== hitPointIdx) }
            : p
        )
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
      setStatusMessage(`Removed point ${hitPointIdx + 1} from ${erasedPath.name}.`);
      return;
    }

    if (selectedLayerMode === 'path' && activeTool === 'addPoint') {
      const currentPaths = getMapPaths(baseMap);
      const targetIndex = selectedPathId
        ? currentPaths.findIndex((p) => p.id === selectedPathId)
        : -1;
      if (targetIndex >= 0) {
        const targetPath = currentPaths[targetIndex];
        const nextPoints = [...targetPath.points, { x, y }];
        const updatedPath: MapPath = { ...targetPath, points: nextPoints };
        const nextPaths = currentPaths.map((p, idx) => (idx === targetIndex ? updatedPath : p));
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
        const newPointIndex = nextPoints.length - 1;
        selectPathPointItem(updatedPath, newPointIndex);
        setStatusMessage(`Added point ${newPointIndex + 1} (${x}, ${y}) to ${updatedPath.name}.`);
      } else {
        const newPath: MapPath = {
          id: `path-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: `Path ${currentPaths.length + 1}`,
          points: [{ x, y }],
          closed: false,
        };
        const nextPaths = [...currentPaths, newPath];
        setBaseMap((current) => syncLaneFromPaths(cloneMapData(current), nextPaths));
        selectPathPointItem(newPath, 0);
        setStatusMessage(`Created ${newPath.name} with point 1 at (${x}, ${y}).`);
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

    for (const entity of drag.entities) {
      let nx = Math.max(0, Math.min(WORLD_WIDTH, Math.round(entity.x + dx)));
      let ny = Math.max(0, Math.min(WORLD_HEIGHT, Math.round(entity.y + dy)));
      const snapThis = snapObjectsToGrid || entity.source === 'debris';
      const nc = Math.max(0, Math.min(WORLD_TILES_X - 1, Math.floor(nx / CELL_SIZE)));
      const nr = Math.max(0, Math.min(WORLD_TILES_Y - 1, Math.floor(ny / CELL_SIZE)));
      if (snapThis) {
        nx = Math.round(nc * CELL_SIZE + CELL_SIZE / 2);
        ny = Math.round(nr * CELL_SIZE + CELL_SIZE / 2);
      }

      if (entity.source === 'placed' && entity.id) {
        nextSnapshot.placedItems = nextSnapshot.placedItems.map((item) =>
          item.id === entity.id ? { ...item, x: nx, y: ny } : item
        );
        touchedSnapshot = true;
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'debris' && entity.id) {
        const newKey = `${nc},${nr}`;
        debrisMoves.push({
          oldKey: entity.id,
          newKey,
          kind: entity.itemId ?? entity.spriteKey ?? 'debrisLeaves',
        });
        touchedSnapshot = true;
        updatedEntities.push({ ...entity, id: newKey, x: nx, y: ny });
      } else if (entity.source === 'obstacle' && entity.id) {
        const idx = Number(entity.id);
        if (nextBaseMap.obstacles?.[idx]) {
          nextBaseMap.obstacles[idx] = { ...nextBaseMap.obstacles[idx], x: nx, y: ny };
          touchedBaseMap = true;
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
        }
        updatedEntities.push({ ...entity, x: nx, y: ny });
      } else if (entity.source === 'camp' && entity.id) {
        nextBaseMap.camps = nextBaseMap.camps.map((camp) =>
          camp.id === entity.id ? { ...camp, x: nx, y: ny } : camp
        );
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
          touchedBaseMap = true;
        }
        updatedEntities.push({ ...entity, x: nx, y: ny });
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
    if (editorMode === 'image' || editorMode === 'atlas' || editorMode === 'tiles') return false;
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
    if (activeTool === 'eraser') {
      return;
    }
    if (activeTool !== 'select') return;
    if (editorMode === 'objects') return;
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
    TERRAIN_ITEMS.find(
      (item) => item.paletteKind === 'terrain' && layerSettings.tiles.grass.sprites.includes(item.id)
    )?.id ?? 'grass0';
  const stonePreviewId =
    TERRAIN_ITEMS.find(
      (item) => item.paletteKind === 'terrain' && layerSettings.tiles.lane.sprites.includes(item.id)
    )?.id ?? 'stone0';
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
          : item.paletteKind !== 'debris' && activePathScatter.unitTypes.includes(item.id)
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
    if (activeTool === 'select') return;
    const isPressed = isPointerDown || (event.buttons & 1) !== 0;
    if (!isPressed) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }

    if (activeTool === 'eraser') {
      context.clearRect(x, y, 1, 1);
    } else {
      context.fillStyle = imageColor;
      context.fillRect(x, y, 1, 1);
    }
    imageStrokeDirtyRef.current = true;
    event.preventDefault();
  };

  const handleImagePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedImageSprite || !imageReady) return;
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
    if (activeTool === 'select') {
      if (!selectedImageSprite || !imageReady) return;
      const { x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      const start = imageSelectionDragRef.current;
      if (start) {
        setImageSelectionBox({ x1: start.x, y1: start.y, x2: x, y2: y });
      }
      return;
    }
    applyImageToolAt(event, false);
  };

  const handleImagePointerUp = (event?: React.PointerEvent<HTMLCanvasElement>) => {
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
    commitImageEdit(
      `${clear ? 'Cleared' : `Filled with ${imageColor.toUpperCase()}`} ${w} × ${h} px in "${selectedImageSprite.key}" and saved to map.`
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
    setAtlasManifest((curr) => ({
      ...curr,
      sprites: curr.sprites.map((s) => (s.key === key ? { ...s, category } : s)),
    }));
    setStatusMessage(`Moved "${key}" to ${category}.`);
  };

  const handleUpdateAtlasGrid = (nextGrid: SpriteGridConfig) => {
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
        category: 'Terrain & Forest',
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
      }
    : selectedTileLayerId === 'lane'
      ? layerSettings.tiles.lane
      : layerSettings.tiles.grass;
  const activeTileLayerName = activeCustomTileLayer
    ? activeCustomTileLayer.name
    : selectedTileLayerId === 'lane'
      ? 'Lane'
      : 'Grass';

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
              <p className="text-[10px] text-[#c7baaa] m-0 truncate">
                {baseMap.name} · {WORLD_TILES_X}×{WORLD_TILES_Y} tiles ({WORLD_WIDTH}×{WORLD_HEIGHT}px)
              </p>
            </div>
          </div>

          <div
            role="toolbar"
            aria-label="Secondary bar"
            className="order-3 flex flex-wrap items-center gap-1"
          >
            {([
              ['image', 'Image', <ImageIcon size={15} />],
              ['tiles', 'Tiles', <Box size={15} />],
              ['atlas', 'Atlas', <Grid3X3 size={15} />],
              ['paths', 'Paths', <Route size={15} />],
              ['objects', 'Object', <Trees size={15} />],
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
                max="300"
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
                  setZoomIndex(closestIndex);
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
                setShowGrid((v) => !v);
                setStatusMessage(`Tile grid ${!showGrid ? 'enabled' : 'disabled'}.`);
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
                setStatusMessage(`Diagonal mirror ${!mirrorSymmetry ? 'enabled' : 'disabled'}.`);
              }}
              aria-pressed={mirrorSymmetry}
              className={`rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1 ${
                mirrorSymmetry ? 'rpg-btn-active' : ''
              }`}
            >
              {icons.mirror && <img src={icons.mirror} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>Mirror</span>
            </button>
            <div className="h-7 border-l border-[#6b5237] mx-1" />
            <button
              type="button"
              onClick={() => setEditorPanel('actions')}
              title="Open action editor"
              className="rpg-btn px-2 py-1.5 text-[9px] inline-flex items-center gap-1"
            >
              <Workflow size={15} />
              <span className="hidden xl:inline">Action editor</span>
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
              onClick={handleUndo}
              disabled={editorMode === 'image' ? imageUndoStack.length === 0 : undoStack.length === 0}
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
              disabled={editorMode === 'image' ? imageRedoStack.length === 0 : redoStack.length === 0}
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
                    : activeTool === 'eraser'
                      ? `Click or drag pixels to erase · auto-saved to map`
                      : `Click or drag pixels to draw (${imageColor}) · auto-saved to map`
                  : editorMode === 'atlas'
                    ? activeTool === 'eraser'
                      ? 'Click a sprite cell in the atlas to remove it from the collection'
                      : 'Click a sprite cell to inspect, rename, edit grid spacing, or bind 3×3 autotile slots'
                    : editorMode === 'tiles' && activeTool === 'select'
                      ? 'Drag a rectangle to select tiles; click a tile to inspect it'
                      : editorMode === 'paths' && activeTool === 'select'
                        ? 'Click a path line or point, or drag a box to select points'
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
                      : `${WORLD_WIDTH} × ${WORLD_HEIGHT}`}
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

            <div ref={viewportScrollRef} className="flex-1 min-h-0 overflow-auto p-2.5 flex">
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
                    viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
                    role="img"
                    aria-label="Olympus Lane map editor canvas"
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
                      {tileSpriteUrls[grassPreviewId] && (
                        <pattern
                          id="editor-pattern-grass0"
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          patternUnits="userSpaceOnUse"
                        >
                          <image
                            href={tileSpriteUrls[grassPreviewId]}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
                            preserveAspectRatio="none"
                          />
                        </pattern>
                      )}
                      {tileSpriteUrls[grassAutoCenterId] && (
                        <pattern
                          id="editor-pattern-grass-auto-c"
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          patternUnits="userSpaceOnUse"
                        >
                          <image
                            href={tileSpriteUrls[grassAutoCenterId]}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
                            preserveAspectRatio="none"
                          />
                        </pattern>
                      )}
                      {tileSpriteUrls[stonePreviewId] && (
                        <pattern
                          id="editor-pattern-stone0"
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          patternUnits="userSpaceOnUse"
                        >
                          <image
                            href={tileSpriteUrls[stonePreviewId]}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
                            preserveAspectRatio="none"
                          />
                        </pattern>
                      )}
                      {pathPreviewId && tileSpriteUrls[pathPreviewId] && (
                        <pattern
                          id="editor-path-pattern"
                          width={CELL_SIZE}
                          height={CELL_SIZE}
                          patternUnits="userSpaceOnUse"
                        >
                          <image
                            href={tileSpriteUrls[pathPreviewId]}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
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
                        {Array.from({ length: WORLD_TILES_X + 1 }, (_, i) => (
                          <line
                            key={`gx-${i}`}
                            x1={i * CELL_SIZE}
                            y1={0}
                            x2={i * CELL_SIZE}
                            y2={WORLD_HEIGHT}
                            stroke={i % 5 === 0 ? '#f6d887' : '#d4c3a2'}
                            strokeWidth={i % 5 === 0 ? 3 : 1}
                          />
                        ))}
                        {Array.from({ length: WORLD_TILES_Y + 1 }, (_, j) => (
                          <line
                            key={`gy-${j}`}
                            x1={0}
                            y1={j * CELL_SIZE}
                            x2={WORLD_WIDTH}
                            y2={j * CELL_SIZE}
                            stroke={j % 5 === 0 ? '#f6d887' : '#d4c3a2'}
                            strokeWidth={j % 5 === 0 ? 3 : 1}
                          />
                        ))}
                      </g>
                    )}

                    {/* Mirror Symmetry Axis */}
                    {mirrorSymmetry && (
                      <line
                        x1={0}
                        y1={0}
                        x2={WORLD_WIDTH}
                        y2={WORLD_HEIGHT}
                        stroke="#38bdf8"
                        strokeWidth={6}
                        strokeDasharray="24 16"
                        opacity={0.75}
                        pointerEvents="none"
                      />
                    )}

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
                        x={selectedTileArea.col1 * CELL_SIZE}
                        y={selectedTileArea.row1 * CELL_SIZE}
                        width={(selectedTileArea.col2 - selectedTileArea.col1 + 1) * CELL_SIZE}
                        height={(selectedTileArea.row2 - selectedTileArea.row1 + 1) * CELL_SIZE}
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
                        x={hoverCoords.col * CELL_SIZE}
                        y={hoverCoords.row * CELL_SIZE}
                        width={CELL_SIZE}
                        height={CELL_SIZE}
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
                  {editorMode !== 'image' && editorMode !== 'atlas' && canDeleteSelected && (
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
                        max={WORLD_WIDTH}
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
                        max={WORLD_HEIGHT}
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
                        {Math.floor(selectedEntity.x / CELL_SIZE)},{' '}
                        {Math.floor(selectedEntity.y / CELL_SIZE)}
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
                  </div>
                )}
              </section>

              {/* Color Palette (below Properties in Image mode) */}
              {editorMode === 'image' && (
                <PaintColorPalette
                  imageColor={imageColor}
                  imageColorInput={imageColorInput}
                  activeTool={activeTool}
                  onSelectPaletteColor={(hex) => selectPaletteColor(hex)}
                  onChangeColorInput={setImageColorInput}
                  onApplyParsedColor={setImageColor}
                  onResetColorInput={() => setImageColorInput(imageColor)}
                />
              )}

              {/* Object Editor (under Properties, shown only in Object mode) */}
              {editorMode === 'objects' && (
                <ObjectEditorPanel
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
                  grassVisible={layersVisible.terrain}
                  laneVisible={layersVisible.terrainLane}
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
                  onCreatePath={handleCreateNewPath}
                  onDeletePath={handleDeletePathLayer}
                />
              )}

              {editorMode === 'objects' && (
                <ObjectLayersBox
                  activeUnitTab={unitTab}
                  objectLayersVisible={objectLayersVisible}
                  counts={objectLayerCounts}
                  eyeIconUrl={icons.eye}
                  layersIconUrl={icons.layers}
                  onSelectObjectLayer={handleSelectObjectLayer}
                  onToggleObjectLayer={handleToggleObjectLayer}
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
                    isCustomLayer={Boolean(activeCustomTileLayer)}
                    activeTerrainSettings={activeTileLayerSettings}
                    autotileSets={autotileSets}
                    onRenameCustomLayer={
                      activeCustomTileLayer
                        ? (name) => handleRenameCustomTileLayer(activeCustomTileLayer.id, name)
                        : undefined
                    }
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
                              });
                              return {
                                ...layer,
                                procedural: nextSettings.procedural,
                                sprites: nextSettings.sprites,
                                pattern: nextSettings.pattern,
                                autotileSetId: nextSettings.autotileSetId,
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
                    showLanePath={showLanePath}
                    hidePathLines={hidePathLines}
                    showPathRegions={showPathRegions}
                    showFlowArrows={showFlowArrows}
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
                  />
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
                            ? `${activeTileLayerName} sprites`
                            : `${selectedPathObj?.name ?? 'Path'} · ${layerSettings.path.sprites.length} sprites`}
                        </span>
                      </div>
                      <div className="flex flex-col gap-2 rpg-well p-1.5">
                        {editorMode === 'tiles' ? (
                          <TilesPalettePanel
                            activeTileLayerId={selectedTileLayerId}
                            activeLayerName={activeTileLayerName}
                            enabledSprites={activeTileLayerSettings.sprites}
                            grassTerrainItems={grassTerrainItems}
                            stoneTerrainItems={stoneTerrainItems}
                            extraTerrainItems={extraTerrainItems}
                            tileSpriteUrls={tileSpriteUrls}
                            onToggleLayerSprite={(layerId, spriteId) =>
                              toggleLayerSprite(layerId, spriteId)
                            }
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
                          {editorMode === 'objects' ? 'OBJECTS PALETTE' : 'UNITS SCATTER'}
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
                          onUpdateSelectedPathScatter={updateSelectedPathScatter}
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
          actionRows={actionRows}
          onClose={() => setEditorPanel(null)}
          onLoadInGameMap={handleLoadInGameMap}
          onDeleteInGameMap={handleDeleteInGameCustomMap}
          onSaveMapNameChange={(name) => {
            setSaveMapName(name);
            if (saveMapError) setSaveMapError('');
          }}
          onConfirmSaveInGame={handleConfirmSaveInGame}
          onActionRowsChange={setActionRows}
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

        {/* Bottom Status Bar */}
        <footer className="rpg-well px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#d4c3a2] shrink-0">
          <span className="truncate text-[#ffe9b3]">{statusMessage}</span>
          <span className="font-rpg-num text-[9px] text-[#b7ab9a] whitespace-nowrap">
            {editorMode === 'image'
              ? `TOOL: ${activeTool === 'brush' ? 'DRAW' : activeTool === 'eraser' ? 'ERASE' : 'SELECT'} · SPRITE: ${(selectedImageSprite?.key ?? 'NONE').toUpperCase()} · EDITED: ${Object.keys(customSprites).length}`
              : editorMode === 'atlas'
                ? `ATLAS · SPRITES: ${atlasManifest.sprites.length} · GRID: ${atlasManifest.grid.cols} COLS (${atlasManifest.grid.cellW}×${atlasManifest.grid.cellH})`
                : `TOOL: ${activeTool.toUpperCase()} · ACTIVE: ${activeBrush.label.toUpperCase()} · TILES: ${paintedTileEntries.length} · OBJECTS: ${snapshot.placedItems.length}`}
          </span>
        </footer>
      </section>
    </div>
  );
};
