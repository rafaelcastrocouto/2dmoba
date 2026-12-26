import React from 'react';
import {
  AutotileSetDef,
  AutotileSlot,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteSheetEntry,
  SpriteGridConfig,
} from '../../../app/atlas';
import {
  CustomTileLayerDef,
  FrameKeyframe,
  MapAudioSample,
  MapAudioSampleSynthParams,
  MapControlBindings,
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
  ProceduralMapObject,
} from '../../../app/constants';
import {
  FrameAnimationsBox,
  FrameEasingPanel,
  FrameKeyframeInspector,
  FramePropertiesSection,
} from '../frame';
import { MapActionRule } from '../../../app/gameActions';
import type { ParticleEmitterConfig } from '../../../app/particles';
import {
  UiDomElementDef,
  UiFlowGraph,
  UiScreenCategory,
  UiScreenNodeDef,
  UiSignalConnection,
  UiSignalEmissionRecord,
} from '../../../app/uiFlow';
import { ParticleEmitterInspector } from '../shared/ParticleEmitterInspector';
import {
  ActionLayerOptions,
  ActionLayersBox,
  ActionPropertiesSection,
  ActionRuleEditorBox,
} from '../actions';
import {
  AtlasAutotileSection,
  AtlasGridOptions,
  AtlasPropertiesSection,
  AtlasSpriteCollection,
} from '../atlas';
import {
  ObjectEditorPanel,
  ObjectLayerOptions,
  ObjectLayersBox,
  ObjectPaletteControls,
} from '../object';
import {
  ImageBox,
  InspectedPixel,
  PaintColorPalette,
  PaintLayerOptions,
  PaintLayersBox,
  PaintPropertiesSection,
  PaintSpriteCollection,
} from '../paint';
import {
  PathLayerOptions,
  PathLayersBox,
  PathPaintPanel,
  PathPropertiesSection,
  UnitsScatterControls,
} from '../path';
import {
  MidiInstrumentsPanel,
  MidiLayerOptions,
  MidiPropertiesSection,
  MidiSongsBox,
  ProceduralSongStyle,
} from '../midi';
import {
  SampleLayerOptions,
  SampleLayersBox,
  SamplePropertiesSection,
  SampleSynthControlsPanel,
} from '../sample';
import {
  MAP_SCRIPTS_FOLDER_PREFIX,
  ProjectZipStore,
  ScriptFileTreeBox,
  ScriptLayerOptions,
  ScriptOpenTabsPanel,
  ScriptPropertiesSection,
} from '../script';
import {
  getDefaultTileKindFromGame,
  TilesLayerOptions,
  TilesLayersBox,
  TilesPalettePanel,
} from '../tiles';
import {
  type MapHudContext,
  UiConnectionsPanel,
  UiDomTreePanel,
  UiLayerOptions,
  UiLayersBox,
  UiPropertiesSection,
} from '../ui';
import {
  ActionPickTarget,
  DEBRIS_ITEMS,
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  ImageSpriteLayer,
  LayerKey,
  ObjectLayerKey,
  ObjectOverride,
  PaletteItem,
  PROP_ITEMS,
  SelectedMapEntity,
  TILE_MODE_ITEMS,
  UnitTab,
} from '../types';

export interface EditorSidebarIcons {
  settings: string;
  trash: string;
  layers: string;
  eye: string;
}

interface EditorSidebarProps {
  icons: EditorSidebarIcons;
  editorMode: EditorMode;
  editGame?: boolean;
  activeTool: EditorToolId;
  baseMap: MapData;
  snapshot: EditorSnapshot;
  worldCellSize: number;
  worldWidth: number;
  worldHeight: number;
  canDeleteSelected: boolean;
  selectedIconUrl: string;
  selectedEntity: SelectedMapEntity;
  boxSelectedEntities: SelectedMapEntity[];
  activeSpriteCollection: 'map' | 'game';
  mapSpriteCount: number;
  gameSpriteCount: number;
  selectedImageSprite: SpriteSheetEntry | undefined;
  selectedImageSpriteKey: string;
  selectedImageSpriteKeys: string[];
  selectedImageSprites: SpriteSheetEntry[];
  combinedSprites: SpriteSheetEntry[];
  atlasManifest: SpriteCollectionManifest;
  autotileSets: AutotileSetDef[];
  customSprites: Record<string, string>;
  imageReady: boolean;
  canRevertSelectedSprites: boolean;
  imageColor: string;
  imageColorInput: string;
  imagePaletteColors: string[];
  hoverImagePixel: { x: number; y: number } | null;
  inspectedPixel: InspectedPixel | null;
  selectedPixelArea: ImageBox | null;
  currentImageLayers: ImageSpriteLayer[];
  activeImageLayerId: string;
  imageSpriteSearch: string;
  selectedRule: MapActionRule | null;
  selectedRuleId: string | null;
  mapActions: MapActionRule[];
  pickTarget: ActionPickTarget;
  selectedPathId: string | null;
  selectedPathObj: MapPath | null;
  mapPaths: MapPath[];
  snapPathsToGrid: boolean;
  showLanePath: boolean;
  hidePathLines: boolean;
  showPathRegions: boolean;
  showFlowArrows: boolean;
  snapObjectsToGrid: boolean;
  layerSettings: MapEditorLayerSettings;
  layersVisible: Record<LayerKey, boolean>;
  selectedTileLayerId: string;
  customTileLayers: CustomTileLayerDef[];
  baseStoneCells: Array<{ col: number; row: number }>;
  activeTileLayerName: string;
  activeTileLayerSettings: MapTerrainTileLayerSettings;
  availableTileIds: string[];
  allTileItems: PaletteItem[];
  grassTerrainItems: PaletteItem[];
  stoneTerrainItems: PaletteItem[];
  autotileSpriteKeys: Array<{ key: string; label: string }>;
  tileSpriteUrls: Record<string, string>;
  activePathScatter: MapPathScatterSettings;
  selectedPathScatteredObjects: ProceduralMapObject[];
  unitTab: UnitTab;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  objectLayerCounts: Record<ObjectLayerKey, number>;
  objectEditorItem: PaletteItem;
  objectEditorItemId: string;
  activeUnitItems: PaletteItem[];
  visibleUnitItems: PaletteItem[];
  objectOverrides: Record<string, ObjectOverride>;
  canRemoveSelectedUnit: boolean;
  hasRemovedBuiltInUnits: boolean;
  onDeleteSelected: () => void;
  onSelectEditorMode: (mode: EditorMode) => void;
  onSelectSpriteCollection: (collection: 'map' | 'game') => void;
  onFocusImageSpriteKey: (key: string) => void;
  onSelectCollectionSprite: (
    key: string,
    opts?: { toggle?: boolean; range?: boolean; orderedKeys?: string[] }
  ) => void;
  onSetSelectedSpriteKeys: (keys: string[], activeKey?: string) => void;
  onCreateCollectionSprite: (spec: {
    key: string;
    category: SpriteCategory | string;
    w: number;
    h: number;
  }) => { ok: boolean; error?: string };
  onDeleteCollectionSprites: (keys: string[]) => void;
  onCopyGameSpritesToMap: (keys: string[]) => void;
  onRenameAtlasSprite: (oldKey: string, rawNewKey: string) => { ok: boolean; error?: string };
  onChangeAtlasSpritesCategory: (keys: string[], category: SpriteCategory) => void;
  onFlipBatchHorizontal: () => void;
  onExportSelectedSheet: () => void;
  onUpdateAtlasGrid: (nextGrid: SpriteGridConfig) => void;
  onOptimizeAtlasGrid: (draftGrid: SpriteGridConfig) => void;
  onAssignAutotileSlot: (setId: string, slot: AutotileSlot, spriteKey: string) => void;
  onCreateAutotileSet: (spec: {
    name: string;
    tileSize: number;
    fillColor: string;
    rimColor: string;
  }) => { ok: boolean; error?: string; setId?: string };
  onSelectImageSpriteKey: (key: string, msg?: string) => void;
  onUpdateActionRule: (ruleId: string, updater: (rule: MapActionRule) => MapActionRule) => void;
  onDuplicateActionRule: (ruleId: string) => void;
  onCancelPick: () => void;
  onUpdateSelectedTile: (itemId: string) => void;
  onTogglePathClosed: (pathId: string, closed: boolean) => void;
  onUpdatePathParticleEmitter?: (
    pathId: string,
    config: ParticleEmitterConfig | undefined,
    pointIndex?: number
  ) => void;
  onUpdatePlacedObjectParticleEmitter?: (
    placedId: string,
    config: ParticleEmitterConfig | undefined
  ) => void;
  onSelectPathLine: (path: MapPath) => void;
  onSelectPathPoint: (path: MapPath, pointIndex: number) => void;
  onUpdateSelectedProperty: (
    property: 'x' | 'y' | 'blocksPathfinding',
    value: number | boolean
  ) => void;
  onSelectObjectEditorItemId: (itemId: string) => void;
  onUpdateObjectOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
  onResetItemOverride: (itemId: string) => void;
  onSelectPaletteColor: (hex: string) => void;
  onAddPaletteColor: (rawHex: string) => void;
  onRemovePaletteColor: (hex: string) => void;
  onToggleEyedropper: () => void;
  onChangeColorInput: (val: string) => void;
  onApplyParsedColor: (hex: string) => void;
  onResetColorInput: () => void;
  onSelectImageLayer: (layerId: string) => void;
  onToggleImageLayerVisibility: (layerId: string) => void;
  onRenameImageLayer: (layerId: string, name: string) => void;
  onChangeImageLayerOpacity: (layerId: string, opacity: number) => void;
  onMoveImageLayer: (layerId: string, direction: 'up' | 'down') => void;
  onAddImageLayer: () => void;
  onDeleteImageLayer: (layerId: string) => void;
  onMergeVisibleImageLayers: () => void;
  onSelectTileLayer: (layerId: string) => void;
  onToggleTileLayerVisibility: (layerId: string) => void;
  onCreateTileLayer: (name: string) => void;
  onRenameTileLayer: (layerId: string, name: string) => void;
  onDeleteCustomTileLayer: (layerId: string) => void;
  onTogglePathVisibility: (pathId: string) => void;
  onRenamePath: (pathId: string, name: string) => void;
  onCreatePath: () => void;
  onDeletePath: (pathId: string) => void;
  onSelectObjectLayer: (key: ObjectLayerKey) => void;
  onToggleObjectLayer: (key: ObjectLayerKey) => void;
  onRenameObjectLayer: (key: ObjectLayerKey, name: string) => void;
  onSelectRule: (ruleId: string) => void;
  onToggleRuleEnabled: (ruleId: string) => void;
  onRenameRule: (ruleId: string, name: string) => void;
  onCreateRule: () => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (ruleId: string, delta: -1 | 1) => void;
  onClearSprite: () => void;
  onRevertSprite: () => void;
  onExportPng: () => void;
  onExportSheet: () => void;
  onExportAtlasJson: () => void;
  onUpdateTerrainSettings: (
    layerId: string,
    updater: (cur: MapTerrainTileLayerSettings) => MapTerrainTileLayerSettings
  ) => void;
  onSnapPathsToGridChange: (value: boolean) => void;
  onShowLanePathChange: (value: boolean) => void;
  onHidePathLinesChange: (value: boolean) => void;
  onShowPathRegionsChange: (value: boolean) => void;
  onShowFlowArrowsChange: (value: boolean) => void;
  onSnapObjectsToGridChange: (value: boolean) => void;
  onResetDefaultActionRules: () => void;
  onImageSpriteSearchChange: (search: string) => void;
  onStartPick: (target: NonNullable<ActionPickTarget>) => void;
  onAddLayerSprite: (layerId: string, spriteId: string) => void;
  onAddLayerSpritesBatch: (layerId: string, spriteIds: string[]) => void;
  onRemoveLayerSprite: (layerId: string, spriteId: string) => void;
  onSelectAutotileSet: (layerId: string, setId: string) => void;
  onUpdatePathSettings: (
    updater: (cur: MapEditorLayerSettings['path']) => MapEditorLayerSettings['path']
  ) => void;
  onApplyPathPaint: () => void;
  onUpdateSelectedPathScatter: (
    updater: (cur: MapPathScatterSettings) => MapPathScatterSettings
  ) => void;
  onReseedScatter: () => void;
  onStampScatteredUnits: () => void;
  onSelectUnitTab: (tab: UnitTab) => void;
  onAddPaletteUnit: () => void;
  onRemovePaletteUnit: () => void;
  onRestoreDefaultUnits: () => void;
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
  scriptStore: ProjectZipStore;
  openScriptTabs: string[];
  activeScriptPath: string;
  scriptRevision: number;
  scriptCursor: { line: number; col: number };
  scriptWordWrap: boolean;
  scriptBusyLabel: string | null;
  creatingNewScriptFile: boolean;
  onSetCreatingNewScriptFile: (open: boolean) => void;
  onOpenScriptFile: (path: string) => void;
  onSelectScriptTab: (path: string) => void;
  onCloseScriptTab: (path: string) => void;
  onCreateScriptFile: (rawPath: string) => { ok: boolean; error?: string };
  onRenameScriptFile: (oldPath: string, newPath: string) => { ok: boolean; error?: string };
  onDeleteScriptFile: (path: string) => void;
  onRevertScriptFile: (path: string) => void;
  onResetAllScriptFiles: () => void;
  onToggleScriptWordWrap: (next: boolean) => void;
  onExportProjectZip: () => void;
  onExportStandaloneIndex: () => void;
  onTriggerImportZip: () => void;
  onSyncActiveMapJson: () => void;
  onSyncUiJson: () => void;
  onCreateStarterMapScript: () => void;
  uiFlow: UiFlowGraph;
  allUiScreens?: UiScreenNodeDef[];
  controlBindings?: MapControlBindings;
  mapHudContext?: MapHudContext;
  onUpdateControlBindings?: (next: MapControlBindings) => void;
  selectedUiScreenId: string | null;
  editingUiScreenId: string | null;
  selectedUiDomElementId: string | null;
  selectedUiConnectionId: string | null;
  pendingConnectSourceId: string | null;
  snapUiToGrid: boolean;
  showUiArrowLabels: boolean;
  uiSignalLog: UiSignalEmissionRecord[];
  onSelectUiScreen: (screenId: string | null) => void;
  onEditUiScreen: (screenId: string) => void;
  onOpenUiScreenFile?: (screen: UiScreenNodeDef) => void;
  onSelectUiDomElement: (elementId: string | null) => void;
  onUpdateEditingScreenElements: (nextElements: UiDomElementDef[], logMsg?: string) => void;
  onCreateUiConnectionQuick: (
    sourceId: string,
    signal: string,
    targetId: string,
    method: string
  ) => void;
  onSelectUiConnection: (connId: string | null) => void;
  onToggleUiScreenVisible: (screenId: string) => void;
  onCreateUiScreen: (label: string, category: UiScreenCategory) => void;
  onDeleteUiScreen: (screenId: string) => void;
  onUpdateUiScreen: (screenId: string, updater: (cur: UiScreenNodeDef) => UiScreenNodeDef) => void;
  onUpdateUiConnection: (
    connId: string,
    updater: (cur: UiSignalConnection) => UiSignalConnection
  ) => void;
  onToggleUiConnectionEnabled: (connId: string) => void;
  onDeleteUiConnection: (connId: string) => void;
  onStartUiConnectFrom: (screenId: string) => void;
  onTestUiEmitSignal: (sourceId: string, signal: string, payloadJson?: string) => void;
  onSnapUiToGridChange: (next: boolean) => void;
  onShowUiArrowLabelsChange: (next: boolean) => void;
  onToggleUiAddConnectionTool: () => void;
  onAutoLayoutUiFlow: () => void;
  onResetDefaultUiFlow: () => void;
  onClearUiSignalLog: () => void;
  audioSamples: MapAudioSample[];
  selectedSample: MapAudioSample | null;
  selectedSampleId: string | null;
  sampleSynth: MapAudioSampleSynthParams;
  isBakingSample: boolean;
  onSelectSample: (sampleId: string) => void;
  onCreateSynthSample: () => void;
  onCreateRecordedSample: () => void;
  onDuplicateSample: (sampleId: string) => void;
  onDeleteSample: (sampleId: string) => void;
  onRenameSample: (sampleId: string, name: string) => void;
  onPlaySampleById: (sampleId: string) => void;
  onUpdateSampleMeta: (sampleId: string, patch: Partial<Pick<MapAudioSample, 'id' | 'name'>>) => void;
  onChangeSampleSynth: (next: MapAudioSampleSynthParams) => void;
  onApplySamplePreset: (presetId: string, synth: MapAudioSampleSynthParams) => void;
  onBakeSelectedSampleToWebm: () => void;
  onDownloadSelectedSampleWebm: () => void;
  onTriggerImportAudioFile: () => void;
  soundtrack: MapSoundtrack;
  midiSong: MapMidiSong;
  midiActiveInstrumentId: string;
  onUpdateMidiSong: (updater: (cur: MapMidiSong) => MapMidiSong) => void;
  onToggleSoundtrackAutoPlay: (autoPlay: boolean) => void;
  onClearMidiSongNotes: () => void;
  onSelectMidiSong: (songId: string) => void;
  onSetMapSoundtrackSong: (songId: string) => void;
  onCreateMidiSong: () => void;
  onDuplicateMidiSong: (songId: string) => void;
  onDeleteMidiSong: (songId: string) => void;
  onLoadStarterKondoSong: () => void;
  onChangeMidiQuantize: (grid: MidiQuantizeGrid) => void;
  onQuantizeAllMidiNotes: () => void;
  onTransposeMidiSong: (semitones: number) => void;
  onGenerateMidiSong: (style: ProceduralSongStyle) => void;
  onLoadSnesSamplePack: () => void;
  onSelectMidiInstrument: (instrumentId: string) => void;
  onAddMidiInstrument: () => void;
  onDeleteMidiInstrument: (instrumentId: string) => void;
  onUpdateMidiInstrument: (
    instrumentId: string,
    patch: Partial<MapMidiInstrument>
  ) => void;
  onAuditionMidiInstrument: (instrumentId: string) => void;
  frameAnimationsLibrary: MapFrameAnimationLibrary;
  activeFrameAnimation: MapFrameAnimation | null;
  selectedFrameTrackId: string | null;
  selectedFrameKeyframeId: string | null;
  frameShowGrid: boolean;
  frameSnapEnabled: boolean;
  onSelectFrameAnimation: (animId: string) => void;
  onCreateFrameAnimation: () => void;
  onDuplicateFrameAnimation: (animId: string) => void;
  onDeleteFrameAnimation: (animId: string) => void;
  onRestoreBuiltinIdleAttack: () => void;
  onUpdateFrameAnimationMeta: (
    animId: string,
    patch: Partial<Pick<MapFrameAnimation, 'name' | 'unitId' | 'duration' | 'step' | 'fps' | 'loopMode' | 'autoplay'>>
  ) => void;
  onToggleFrameGrid: () => void;
  onToggleFrameSnap: () => void;
  onUpdateFrameKeyframeTransition: (trackId: string, keyframeId: string, transition: number) => void;
  onApplyEasingToFrameTrack: (trackId: string, transition: number) => void;
  onUpdateFrameKeyframe: (
    trackId: string,
    keyframeId: string,
    patch: Partial<Pick<FrameKeyframe, 'time' | 'value' | 'transition'>>
  ) => void;
  onInsertFrameSpriteSequence: (
    trackId: string,
    startTimeSec: number,
    spriteKeys: string[]
  ) => void;
  onDuplicateFrameKeyframe: (trackId: string, keyframeId: string) => void;
  onDeleteFrameKeyframe: (trackId: string, keyframeId: string) => void;
  onAuditionFrameAudioEvent: (audioKey: string) => void;
}

export const EditorSidebar: React.FC<EditorSidebarProps> = ({
  icons,
  editorMode,
  editGame = false,
  activeTool,
  baseMap,
  snapshot,
  worldCellSize,
  worldWidth,
  worldHeight,
  canDeleteSelected,
  selectedIconUrl,
  selectedEntity,
  boxSelectedEntities,
  activeSpriteCollection,
  mapSpriteCount,
  gameSpriteCount,
  selectedImageSprite,
  selectedImageSpriteKey,
  selectedImageSpriteKeys,
  selectedImageSprites,
  combinedSprites,
  atlasManifest,
  autotileSets,
  customSprites,
  imageReady,
  canRevertSelectedSprites,
  imageColor,
  imageColorInput,
  imagePaletteColors,
  hoverImagePixel,
  inspectedPixel,
  selectedPixelArea,
  currentImageLayers,
  activeImageLayerId,
  imageSpriteSearch,
  selectedRule,
  selectedRuleId,
  mapActions,
  pickTarget,
  selectedPathId,
  selectedPathObj,
  mapPaths,
  snapPathsToGrid,
  showLanePath,
  hidePathLines,
  showPathRegions,
  showFlowArrows,
  snapObjectsToGrid,
  layerSettings,
  layersVisible,
  selectedTileLayerId,
  customTileLayers,
  baseStoneCells,
  activeTileLayerName,
  activeTileLayerSettings,
  availableTileIds,
  allTileItems,
  grassTerrainItems,
  stoneTerrainItems,
  autotileSpriteKeys,
  tileSpriteUrls,
  activePathScatter,
  selectedPathScatteredObjects,
  unitTab,
  objectLayersVisible,
  objectLayerCounts,
  objectEditorItem,
  objectEditorItemId,
  activeUnitItems,
  visibleUnitItems,
  objectOverrides,
  canRemoveSelectedUnit,
  hasRemovedBuiltInUnits,
  onDeleteSelected,
  onSelectEditorMode,
  onSelectSpriteCollection,
  onFocusImageSpriteKey,
  onSelectCollectionSprite,
  onSetSelectedSpriteKeys,
  onCreateCollectionSprite,
  onDeleteCollectionSprites,
  onCopyGameSpritesToMap,
  onRenameAtlasSprite,
  onChangeAtlasSpritesCategory,
  onFlipBatchHorizontal,
  onExportSelectedSheet,
  onUpdateAtlasGrid,
  onOptimizeAtlasGrid,
  onAssignAutotileSlot,
  onCreateAutotileSet,
  onSelectImageSpriteKey,
  onUpdateActionRule,
  onDuplicateActionRule,
  onCancelPick,
  onUpdateSelectedTile,
  onTogglePathClosed,
  onUpdatePathParticleEmitter,
  onUpdatePlacedObjectParticleEmitter,
  onSelectPathLine,
  onSelectPathPoint,
  onUpdateSelectedProperty,
  onSelectObjectEditorItemId,
  onUpdateObjectOverrides,
  onResetItemOverride,
  onSelectPaletteColor,
  onAddPaletteColor,
  onRemovePaletteColor,
  onToggleEyedropper,
  onChangeColorInput,
  onApplyParsedColor,
  onResetColorInput,
  onSelectImageLayer,
  onToggleImageLayerVisibility,
  onRenameImageLayer,
  onChangeImageLayerOpacity,
  onMoveImageLayer,
  onAddImageLayer,
  onDeleteImageLayer,
  onMergeVisibleImageLayers,
  onSelectTileLayer,
  onToggleTileLayerVisibility,
  onCreateTileLayer,
  onRenameTileLayer,
  onDeleteCustomTileLayer,
  onTogglePathVisibility,
  onRenamePath,
  onCreatePath,
  onDeletePath,
  onSelectObjectLayer,
  onToggleObjectLayer,
  onRenameObjectLayer,
  onSelectRule,
  onToggleRuleEnabled,
  onRenameRule,
  onCreateRule,
  onDeleteRule,
  onMoveRule,
  onClearSprite,
  onRevertSprite,
  onExportPng,
  onExportSheet,
  onExportAtlasJson,
  onUpdateTerrainSettings,
  onSnapPathsToGridChange,
  onShowLanePathChange,
  onHidePathLinesChange,
  onShowPathRegionsChange,
  onShowFlowArrowsChange,
  onSnapObjectsToGridChange,
  onResetDefaultActionRules,
  onImageSpriteSearchChange,
  onStartPick,
  onAddLayerSprite,
  onAddLayerSpritesBatch,
  onRemoveLayerSprite,
  onSelectAutotileSet,
  onUpdatePathSettings,
  onApplyPathPaint,
  onUpdateSelectedPathScatter,
  onReseedScatter,
  onStampScatteredUnits,
  onSelectUnitTab,
  onAddPaletteUnit,
  onRemovePaletteUnit,
  onRestoreDefaultUnits,
  renderPaletteButton,
  scriptStore,
  openScriptTabs,
  activeScriptPath,
  scriptRevision,
  scriptCursor,
  scriptWordWrap,
  scriptBusyLabel,
  creatingNewScriptFile,
  onSetCreatingNewScriptFile,
  onOpenScriptFile,
  onSelectScriptTab,
  onCloseScriptTab,
  onCreateScriptFile,
  onRenameScriptFile,
  onDeleteScriptFile,
  onRevertScriptFile,
  onResetAllScriptFiles,
  onToggleScriptWordWrap,
  onExportProjectZip,
  onExportStandaloneIndex,
  onTriggerImportZip,
  onSyncActiveMapJson,
  onSyncUiJson,
  onCreateStarterMapScript,
  uiFlow,
  allUiScreens,
  controlBindings,
  mapHudContext,
  onUpdateControlBindings,
  selectedUiScreenId,
  editingUiScreenId,
  selectedUiDomElementId,
  selectedUiConnectionId,
  pendingConnectSourceId,
  snapUiToGrid,
  showUiArrowLabels,
  uiSignalLog,
  onSelectUiScreen,
  onEditUiScreen,
  onOpenUiScreenFile,
  onSelectUiDomElement,
  onUpdateEditingScreenElements,
  onCreateUiConnectionQuick,
  onSelectUiConnection,
  onToggleUiScreenVisible,
  onCreateUiScreen,
  onDeleteUiScreen,
  onUpdateUiScreen,
  onUpdateUiConnection,
  onToggleUiConnectionEnabled,
  onDeleteUiConnection,
  onStartUiConnectFrom,
  onTestUiEmitSignal,
  onSnapUiToGridChange,
  onShowUiArrowLabelsChange,
  onToggleUiAddConnectionTool,
  onAutoLayoutUiFlow,
  onResetDefaultUiFlow,
  onClearUiSignalLog,
  audioSamples,
  selectedSample,
  selectedSampleId,
  sampleSynth,
  isBakingSample,
  onSelectSample,
  onCreateSynthSample,
  onCreateRecordedSample,
  onDuplicateSample,
  onDeleteSample,
  onRenameSample,
  onPlaySampleById,
  onUpdateSampleMeta,
  onChangeSampleSynth,
  onApplySamplePreset,
  onBakeSelectedSampleToWebm,
  onDownloadSelectedSampleWebm,
  onTriggerImportAudioFile,
  soundtrack,
  midiSong,
  midiActiveInstrumentId,
  onUpdateMidiSong,
  onToggleSoundtrackAutoPlay,
  onClearMidiSongNotes,
  onSelectMidiSong,
  onSetMapSoundtrackSong,
  onCreateMidiSong,
  onDuplicateMidiSong,
  onDeleteMidiSong,
  onLoadStarterKondoSong,
  onChangeMidiQuantize,
  onQuantizeAllMidiNotes,
  onTransposeMidiSong,
  onGenerateMidiSong,
  onLoadSnesSamplePack,
  onSelectMidiInstrument,
  onAddMidiInstrument,
  onDeleteMidiInstrument,
  onUpdateMidiInstrument,
  onAuditionMidiInstrument,
  frameAnimationsLibrary,
  activeFrameAnimation,
  selectedFrameTrackId,
  selectedFrameKeyframeId,
  frameShowGrid,
  frameSnapEnabled,
  onSelectFrameAnimation,
  onCreateFrameAnimation,
  onDuplicateFrameAnimation,
  onDeleteFrameAnimation,
  onRestoreBuiltinIdleAttack,
  onUpdateFrameAnimationMeta,
  onToggleFrameGrid,
  onToggleFrameSnap,
  onUpdateFrameKeyframeTransition,
  onApplyEasingToFrameTrack,
  onUpdateFrameKeyframe,
  onInsertFrameSpriteSequence,
  onDuplicateFrameKeyframe,
  onDeleteFrameKeyframe,
  onAuditionFrameAudioEvent,
}) => {
  const selectedUiScreen =
    uiFlow.screens.find((s) => s.id === selectedUiScreenId) ?? null;
  const editingUiScreen =
    editingUiScreenId
      ? uiFlow.screens.find((s) => s.id === editingUiScreenId) ?? null
      : null;
  const selectedUiConnection =
    uiFlow.connections.find((c) => c.id === selectedUiConnectionId) ?? null;
  const selectedFrameTrack =
    activeFrameAnimation?.tracks.find((t) => t.id === selectedFrameTrackId) ?? null;
  const selectedFrameKeyframe =
    selectedFrameTrack?.keyframes.find((k) => k.id === selectedFrameKeyframeId) ?? null;
  const scopedAtlasSprites = editGame ? combinedSprites : atlasManifest.sprites;
  const scopedScriptModifiedCount = editGame
    ? scriptStore.getModifiedPaths().length
    : scriptStore.getModifiedPaths().filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)).length;

  return (
  <aside className="rpg-panel p-2.5 col-span-2 lg:col-span-1 flex flex-col sm:grid sm:grid-cols-2 lg:flex lg:flex-col gap-3 min-h-[540px] lg:min-h-0 lg:h-full overflow-y-auto overflow-x-hidden">
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
            {icons.settings && <img src={icons.settings} alt="" className="pixel-img w-3.5 h-3.5" />}
            <span>PROPERTIES</span>
          </div>
          {editorMode !== 'image' &&
            editorMode !== 'atlas' &&
            editorMode !== 'frame' &&
            editorMode !== 'actions' &&
            editorMode !== 'sample' &&
            editorMode !== 'midi' &&
            editorMode !== 'ui' &&
            editorMode !== 'script' &&
            canDeleteSelected && (
              <button
                type="button"
                onClick={onDeleteSelected}
                title="Delete selected item"
                className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-1"
              >
                {icons.trash && <img src={icons.trash} alt="" className="pixel-img w-3 h-3" />}
                <span>Delete</span>
              </button>
            )}
        </div>

        {editorMode === 'script' ? (
          <ScriptPropertiesSection
            store={scriptStore}
            activeFilePath={activeScriptPath}
            scriptRevision={scriptRevision}
            editGame={editGame}
            cursorPos={scriptCursor}
            onRenameFile={onRenameScriptFile}
            onRevertFile={onRevertScriptFile}
            onCloseTab={onCloseScriptTab}
          />
        ) : editorMode === 'sample' ? (
          <SamplePropertiesSection
            selectedSample={selectedSample}
            onUpdateSampleMeta={onUpdateSampleMeta}
          />
        ) : editorMode === 'midi' ? (
          <MidiPropertiesSection
            song={midiSong}
            soundtrack={soundtrack}
            onUpdateSong={onUpdateMidiSong}
            onToggleAutoPlayInGame={onToggleSoundtrackAutoPlay}
            onClearSongNotes={onClearMidiSongNotes}
          />
        ) : editorMode === 'ui' ? (
          <UiPropertiesSection
            graph={uiFlow}
            allScreens={allUiScreens}
            selectedScreen={selectedUiScreen}
            selectedConnection={selectedUiConnection}
            editingScreen={editingUiScreen}
            selectedDomElementId={selectedUiDomElementId}
            atlasSprites={scopedAtlasSprites}
            editGame={editGame}
            controlBindings={controlBindings}
            mapHudContext={mapHudContext}
            onUpdateControlBindings={onUpdateControlBindings}
            onUpdateScreen={onUpdateUiScreen}
            onEditScreen={onEditUiScreen}
            onOpenScreenFile={onOpenUiScreenFile}
            onSelectDomElement={onSelectUiDomElement}
            onUpdateEditingScreenElements={onUpdateEditingScreenElements}
            onCreateConnectionQuick={onCreateUiConnectionQuick}
            onDeleteScreen={onDeleteUiScreen}
            onUpdateConnection={onUpdateUiConnection}
            onDeleteConnection={onDeleteUiConnection}
            onSelectConnection={onSelectUiConnection}
            onSelectScreen={onSelectUiScreen}
            onStartConnectFrom={onStartUiConnectFrom}
            onTestEmitSignal={onTestUiEmitSignal}
          />
        ) : editorMode === 'image' ? (
          <PaintPropertiesSection
            selectedImageSprite={selectedImageSprite}
            selectedSprites={selectedImageSprites}
            customSprites={customSprites}
            imageColor={imageColor}
            hoverImagePixel={hoverImagePixel}
            inspectedPixel={inspectedPixel}
            selectedPixelArea={selectedPixelArea}
            onFocusSprite={onFocusImageSpriteKey}
          />
        ) : editorMode === 'atlas' ? (
          <AtlasPropertiesSection
            activeCollection={activeSpriteCollection}
            selectedSprite={selectedImageSprite}
            selectedSprites={selectedImageSprites}
            customSprites={customSprites}
            autotileSets={autotileSets}
            canDelete={atlasManifest.sprites.length > 1}
            onFocusSprite={onFocusImageSpriteKey}
            onRenameSprite={onRenameAtlasSprite}
            onChangeCategoriesBatch={onChangeAtlasSpritesCategory}
            onEditPixels={(keys) => {
              if (keys.length > 0) {
                onSetSelectedSpriteKeys(keys, keys[0]);
              }
              onSelectEditorMode('image');
            }}
            onDeleteSprites={onDeleteCollectionSprites}
            onCopyGameSpritesToMap={
              editGame && activeSpriteCollection === 'game' ? onCopyGameSpritesToMap : undefined
            }
          />
        ) : editorMode === 'frame' ? (
          <FramePropertiesSection
            animation={activeFrameAnimation}
            onUpdateAnimationMeta={onUpdateFrameAnimationMeta}
          />
        ) : editorMode === 'actions' ? (
          <ActionPropertiesSection
            selectedRule={selectedRule}
            pickTarget={pickTarget}
            onUpdateRule={onUpdateActionRule}
            onDuplicateRule={onDuplicateActionRule}
            onCancelPick={onCancelPick}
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
                <div className="text-[9px] text-[#c7baaa] truncate">{selectedEntity.kind}</div>
                <div className="text-[8px] text-[#e6b85f] truncate">{selectedEntity.behavior}</div>
              </div>
            </div>

            {selectedEntity.source === 'tile' && (
              <label className="text-[9px] text-[#d4c3a2] flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
                Terrain tile
                <select
                  value={
                    (selectedEntity.id && snapshot.paintedTiles[selectedEntity.id]) ??
                    getDefaultTileKindFromGame(
                      baseMap,
                      Number(selectedEntity.id?.split(',')[0] ?? 0),
                      Number(selectedEntity.id?.split(',')[1] ?? 0)
                    )
                  }
                  onChange={(event) => onUpdateSelectedTile(event.target.value)}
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
                  sprites={scopedAtlasSprites}
                  tileSpriteUrls={tileSpriteUrls}
                  editGame={editGame}
                  onTogglePathClosed={onTogglePathClosed}
                  onSelectPathLine={onSelectPathLine}
                  onSelectPathPoint={onSelectPathPoint}
                  onUpdatePathParticleEmitter={onUpdatePathParticleEmitter}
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
                onChange={(event) => onUpdateSelectedProperty('x', Number(event.target.value))}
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
                onChange={(event) => onUpdateSelectedProperty('y', Number(event.target.value))}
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
                      onUpdateSelectedProperty('blocksPathfinding', event.target.checked)
                    }
                    aria-label="Blocks pathfinding"
                    className="justify-self-end accent-[#e6b85f]"
                  />
                </>
              )}
            </div>

            {editorMode === 'objects' &&
              selectedEntity.source === 'placed' &&
              selectedEntity.id &&
              onUpdatePlacedObjectParticleEmitter && (() => {
                const placedObj = snapshot.placedItems.find((p) => p.id === selectedEntity.id);
                if (!placedObj) return null;
                return (
                  <ParticleEmitterInspector
                    title="INSTANCE PARTICLES"
                    value={placedObj.particleEmitter}
                    allowedModes={['point', 'area', 'burst']}
                    defaultMode="point"
                    sprites={scopedAtlasSprites}
                    tileSpriteUrls={tileSpriteUrls}
                    editGame={editGame}
                    clearLabel="Use Template"
                    onChange={(next) => onUpdatePlacedObjectParticleEmitter(placedObj.id, next)}
                  />
                );
              })()}

            {editorMode === 'objects' && (
              <ObjectEditorPanel
                embedded
                objectEditorItem={objectEditorItem}
                objectEditorItemId={objectEditorItemId}
                propItems={PROP_ITEMS}
                debrisItems={DEBRIS_ITEMS}
                unitItems={activeUnitItems}
                spriteEntries={scopedAtlasSprites}
                objectOverrides={objectOverrides}
                tileSpriteUrls={tileSpriteUrls}
                onSelectItemId={onSelectObjectEditorItemId}
                onUpdateOverrides={onUpdateObjectOverrides}
                onResetItemOverride={onResetItemOverride}
                editGame={editGame}
              />
            )}
          </div>
        )}
      </section>

      {editorMode === 'image' && (
        <PaintColorPalette
          paletteColors={imagePaletteColors}
          imageColor={imageColor}
          imageColorInput={imageColorInput}
          activeTool={activeTool}
          onSelectPaletteColor={onSelectPaletteColor}
          onAddPaletteColor={onAddPaletteColor}
          onRemovePaletteColor={onRemovePaletteColor}
          onToggleEyedropper={onToggleEyedropper}
          onChangeColorInput={onChangeColorInput}
          onApplyParsedColor={onApplyParsedColor}
          onResetColorInput={onResetColorInput}
        />
      )}

      {editorMode === 'image' && (
        <PaintLayersBox
          layers={currentImageLayers}
          activeLayerId={activeImageLayerId}
          customSprites={customSprites}
          eyeIconUrl={icons.eye}
          layersIconUrl={icons.layers}
          onSelectLayer={onSelectImageLayer}
          onToggleLayerVisibility={onToggleImageLayerVisibility}
          onRenameLayer={onRenameImageLayer}
          onChangeLayerOpacity={onChangeImageLayerOpacity}
          onMoveLayer={onMoveImageLayer}
          onAddLayer={onAddImageLayer}
          onDeleteLayer={onDeleteImageLayer}
          onMergeVisible={onMergeVisibleImageLayers}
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
          onSelectTileLayer={onSelectTileLayer}
          onToggleTileLayerVisibility={onToggleTileLayerVisibility}
          onCreateTileLayer={onCreateTileLayer}
          onRenameTileLayer={onRenameTileLayer}
          onDeleteCustomTileLayer={onDeleteCustomTileLayer}
        />
      )}

      {editorMode === 'paths' && (
        <PathLayersBox
          paths={mapPaths}
          selectedPathId={selectedPathId}
          eyeIconUrl={icons.eye}
          layersIconUrl={icons.layers}
          onSelectPath={onSelectPathLine}
          onTogglePathVisibility={onTogglePathVisibility}
          onRenamePath={onRenamePath}
          onCreatePath={onCreatePath}
          onDeletePath={onDeletePath}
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
          onSelectObjectLayer={onSelectObjectLayer}
          onToggleObjectLayer={onToggleObjectLayer}
          onRenameObjectLayer={onRenameObjectLayer}
        />
      )}

      {editorMode === 'actions' && (
        <ActionLayersBox
          rules={mapActions}
          selectedRuleId={selectedRuleId}
          eyeIconUrl={icons.eye}
          layersIconUrl={icons.layers}
          onSelectRule={onSelectRule}
          onToggleRuleEnabled={onToggleRuleEnabled}
          onRenameRule={onRenameRule}
          onCreateRule={onCreateRule}
          onDeleteRule={onDeleteRule}
          onMoveRule={onMoveRule}
        />
      )}

      {editorMode === 'ui' && (
        <UiLayersBox
          screens={uiFlow.screens}
          connections={uiFlow.connections}
          selectedScreenId={selectedUiScreenId}
          editingScreenId={editingUiScreenId}
          layersIconUrl={icons.layers}
          onSelectScreen={onSelectUiScreen}
          onEditScreen={onEditUiScreen}
          onToggleScreenVisible={onToggleUiScreenVisible}
          onCreateScreen={onCreateUiScreen}
          onDeleteScreen={onDeleteUiScreen}
        />
      )}

      {editorMode === 'sample' && (
        <SampleLayersBox
          samples={audioSamples}
          selectedSampleId={selectedSampleId}
          layersIconUrl={icons.layers}
          onSelectSample={onSelectSample}
          onCreateSynthSample={onCreateSynthSample}
          onCreateRecordedSample={onCreateRecordedSample}
          onDuplicateSample={onDuplicateSample}
          onDeleteSample={onDeleteSample}
          onRenameSample={onRenameSample}
          onPlaySample={onPlaySampleById}
        />
      )}

      {editorMode === 'midi' && (
        <MidiSongsBox
          songs={soundtrack.songs}
          activeSongId={midiSong.id}
          soundtrackActiveSongId={soundtrack.activeSongId}
          layersIconUrl={icons.layers}
          onSelectSong={onSelectMidiSong}
          onSetMapSoundtrackSong={onSetMapSoundtrackSong}
          onCreateSong={onCreateMidiSong}
          onDuplicateSong={onDuplicateMidiSong}
          onDeleteSong={onDeleteMidiSong}
          onLoadStarterKondoSong={onLoadStarterKondoSong}
        />
      )}

      {editorMode === 'frame' && (
        <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
              {icons.layers && <img src={icons.layers} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>ANIMATIONS</span>
            </div>
            <span className="text-[8px] text-[#7dd3fc]">
              {frameAnimationsLibrary.animations.length}
            </span>
          </div>
          <FrameAnimationsBox
            animations={frameAnimationsLibrary.animations}
            activeAnimationId={activeFrameAnimation?.id ?? ''}
            customSprites={customSprites}
            onSelectAnimation={onSelectFrameAnimation}
            onCreateAnimation={onCreateFrameAnimation}
            onDuplicateAnimation={onDuplicateFrameAnimation}
            onDeleteAnimation={onDeleteFrameAnimation}
            onRestoreBuiltinIdleAttack={onRestoreBuiltinIdleAttack}
          />
        </section>
      )}

      {editorMode === 'script' && (
        <ScriptFileTreeBox
          store={scriptStore}
          activeFilePath={activeScriptPath}
          scriptRevision={scriptRevision}
          editGame={editGame}
          layersIconUrl={icons.layers}
          creatingNewFile={creatingNewScriptFile}
          onSetCreatingNewFile={onSetCreatingNewScriptFile}
          onOpenFile={onOpenScriptFile}
          onCreateFile={onCreateScriptFile}
          onDeleteFile={onDeleteScriptFile}
          onTriggerImportZip={onTriggerImportZip}
        />
      )}

      <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
            {icons.layers && <img src={icons.layers} alt="" className="pixel-img w-3.5 h-3.5" />}
            <span>
              {editorMode === 'script'
                ? 'ARCHIVE & EXPORT'
                : editorMode === 'sample'
                  ? 'SAMPLE OPTIONS'
                  : editorMode === 'midi'
                    ? 'QUANTIZE & GENERATOR'
                    : editorMode === 'frame'
                      ? 'EASING & SNAP TOOLS'
                      : editorMode === 'ui'
                        ? 'UI FLOW OPTIONS'
                        : 'LAYER OPTIONS'}
            </span>
          </div>
          <span className="text-[8px] uppercase text-[#7dd3fc]">{editorMode}</span>
        </div>

        {editorMode === 'image' && (
          <PaintLayerOptions
            imageReady={imageReady}
            canRevert={canRevertSelectedSprites}
            selectedCount={selectedImageSprites.length}
            onClearSprite={onClearSprite}
            onRevertSprite={onRevertSprite}
            onExportPng={onExportPng}
            onExportSheet={onExportSheet}
            onFlipBatchHorizontal={onFlipBatchHorizontal}
            onExportSelectedSheet={onExportSelectedSheet}
          />
        )}

        {editorMode === 'atlas' && (
          <AtlasGridOptions
            manifest={atlasManifest}
            onUpdateGrid={onUpdateAtlasGrid}
            onOptimizeGrid={onOptimizeAtlasGrid}
            onExportPng={onExportSheet}
            onExportJson={onExportAtlasJson}
          />
        )}

        {editorMode === 'frame' && (
          <FrameEasingPanel
            selectedTrack={selectedFrameTrack}
            selectedKeyframe={selectedFrameKeyframe}
            showGrid={frameShowGrid}
            snapEnabled={frameSnapEnabled}
            onToggleGrid={onToggleFrameGrid}
            onToggleSnap={onToggleFrameSnap}
            onUpdateKeyframeTransition={onUpdateFrameKeyframeTransition}
            onApplyEasingToTrack={onApplyEasingToFrameTrack}
          />
        )}

        {editorMode === 'tiles' && (
          <TilesLayerOptions
            activeTileLayerId={selectedTileLayerId}
            activeLayerName={activeTileLayerName}
            activeTerrainSettings={activeTileLayerSettings}
            autotileSets={autotileSets}
            onRenameLayer={onRenameTileLayer}
            onUpdateTerrainSettings={onUpdateTerrainSettings}
          />
        )}

        {editorMode === 'paths' && (
          <PathLayerOptions
            snapPathsToGrid={snapPathsToGrid}
            showLanePath={showLanePath}
            hidePathLines={hidePathLines}
            showPathRegions={showPathRegions}
            showFlowArrows={showFlowArrows}
            onSnapPathsToGridChange={onSnapPathsToGridChange}
            onShowLanePathChange={onShowLanePathChange}
            onHidePathLinesChange={onHidePathLinesChange}
            onShowPathRegionsChange={onShowPathRegionsChange}
            onShowFlowArrowsChange={onShowFlowArrowsChange}
          />
        )}

        {editorMode === 'objects' && (
          <ObjectLayerOptions
            snapObjectsToGrid={snapObjectsToGrid}
            onSnapObjectsToGridChange={onSnapObjectsToGridChange}
            showFlowArrows={showFlowArrows}
            onShowFlowArrowsChange={onShowFlowArrowsChange}
          />
        )}

        {editorMode === 'actions' && <ActionLayerOptions onResetDefaults={onResetDefaultActionRules} />}

        {editorMode === 'ui' && (
          <UiLayerOptions
            snapToGrid={snapUiToGrid}
            showArrowLabels={showUiArrowLabels}
            isAddingConnection={activeTool === 'add'}
            pendingConnectSourceId={pendingConnectSourceId}
            onSnapToGridChange={onSnapUiToGridChange}
            onShowArrowLabelsChange={onShowUiArrowLabelsChange}
            onToggleAddConnectionTool={onToggleUiAddConnectionTool}
            onAutoLayout={onAutoLayoutUiFlow}
            onResetDefaults={onResetDefaultUiFlow}
          />
        )}

        {editorMode === 'sample' && (
          <SampleLayerOptions
            hasSelectedSample={Boolean(selectedSample)}
            hasWebmPayload={Boolean(selectedSample?.audioWebmBase64)}
            isBaking={isBakingSample}
            onApplyPreset={onApplySamplePreset}
            onBakeSelectedToWebm={onBakeSelectedSampleToWebm}
            onDownloadSelectedWebm={onDownloadSelectedSampleWebm}
            onTriggerImportAudioFile={onTriggerImportAudioFile}
          />
        )}

        {editorMode === 'midi' && (
          <MidiLayerOptions
            quantize={midiSong.quantize}
            onChangeQuantize={onChangeMidiQuantize}
            onQuantizeAllNotes={onQuantizeAllMidiNotes}
            onTransposeSong={onTransposeMidiSong}
            onGenerateSong={onGenerateMidiSong}
            onLoadSnesSamplePack={onLoadSnesSamplePack}
          />
        )}

        {editorMode === 'script' && (
          <ScriptLayerOptions
            wordWrap={scriptWordWrap}
            modifiedCount={scopedScriptModifiedCount}
            busyLabel={scriptBusyLabel}
            editGame={editGame}
            onToggleWordWrap={onToggleScriptWordWrap}
            onExportProjectZip={onExportProjectZip}
            onExportStandaloneIndex={onExportStandaloneIndex}
            onTriggerImportZip={onTriggerImportZip}
            onSyncActiveMapJson={onSyncActiveMapJson}
            onSyncUiJson={onSyncUiJson}
            onCreateStarterMapScript={onCreateStarterMapScript}
            onResetAllFiles={onResetAllScriptFiles}
          />
        )}
      </section>

      {editorMode === 'atlas' && (
        <AtlasAutotileSection
          autotileSets={autotileSets}
          selectedSpriteKey={selectedImageSpriteKey}
          customSprites={customSprites}
          onAssignSlot={onAssignAutotileSlot}
          onCreateAutotileSet={onCreateAutotileSet}
          onSelectSprite={(key) => onSelectImageSpriteKey(key, `Selected 3×3 slot sprite "${key}".`)}
        />
      )}
    </div>

    <div className="border-t border-[#4d3c2b] pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-2.5 flex flex-col gap-3">
      {editorMode === 'script' ? (
        <ScriptOpenTabsPanel
          store={scriptStore}
          openTabs={openScriptTabs}
          activeFilePath={activeScriptPath}
          scriptRevision={scriptRevision}
          editGame={editGame}
          onSelectTab={onSelectScriptTab}
          onCloseTab={onCloseScriptTab}
          onRevertFile={onRevertScriptFile}
        />
      ) : editorMode === 'sample' ? (
        <SampleSynthControlsPanel
          sample={selectedSample}
          synth={sampleSynth}
          isBaking={isBakingSample}
          onChangeSynth={onChangeSampleSynth}
          onApplyAudioEdits={onBakeSelectedSampleToWebm}
        />
      ) : editorMode === 'midi' ? (
        <MidiInstrumentsPanel
          song={midiSong}
          audioSamples={audioSamples}
          atlasSprites={scopedAtlasSprites}
          activeInstrumentId={midiActiveInstrumentId}
          onSelectInstrument={onSelectMidiInstrument}
          onAddInstrument={onAddMidiInstrument}
          onDeleteInstrument={onDeleteMidiInstrument}
          onUpdateInstrument={onUpdateMidiInstrument}
          onAuditionInstrument={onAuditionMidiInstrument}
          editGame={editGame}
        />
      ) : editorMode === 'ui' ? (
        <div className="flex flex-col gap-3">
          {editingUiScreen && (
            <UiDomTreePanel
              screen={editingUiScreen}
              selectedElementId={selectedUiDomElementId}
              editGame={editGame}
              controlBindings={controlBindings}
              mapHudContext={mapHudContext}
              onSelectElement={onSelectUiDomElement}
              onUpdateScreenElements={onUpdateEditingScreenElements}
            />
          )}
          <UiConnectionsPanel
            connections={uiFlow.connections}
            allScreens={allUiScreens}
            editGame={editGame}
            selectedConnectionId={selectedUiConnectionId}
            selectedScreenId={selectedUiScreenId}
            signalLog={uiSignalLog}
            onSelectConnection={onSelectUiConnection}
            onToggleConnectionEnabled={onToggleUiConnectionEnabled}
            onDeleteConnection={onDeleteUiConnection}
            onClearLog={onClearUiSignalLog}
          />
        </div>
      ) : editorMode === 'image' ? (
        <PaintSpriteCollection
          editGame={editGame}
          activeCollection={activeSpriteCollection}
          mapSpriteCount={mapSpriteCount}
          gameSpriteCount={gameSpriteCount}
          onSelectCollection={onSelectSpriteCollection}
          sprites={atlasManifest.sprites}
          search={imageSpriteSearch}
          onSearchChange={onImageSpriteSearchChange}
          selectedSpriteKey={selectedImageSpriteKey}
          selectedSpriteKeys={selectedImageSpriteKeys}
          customSprites={customSprites}
          onSelectSprite={onSelectCollectionSprite}
          onSetSelectedSpriteKeys={onSetSelectedSpriteKeys}
          onCreateSprite={onCreateCollectionSprite}
          onDeleteSprites={onDeleteCollectionSprites}
          onCopyGameSpritesToMap={
            editGame && activeSpriteCollection === 'game' ? onCopyGameSpritesToMap : undefined
          }
        />
      ) : editorMode === 'atlas' ? (
        <AtlasSpriteCollection
          editGame={editGame}
          activeCollection={activeSpriteCollection}
          mapSpriteCount={mapSpriteCount}
          gameSpriteCount={gameSpriteCount}
          onSelectCollection={onSelectSpriteCollection}
          sprites={atlasManifest.sprites}
          search={imageSpriteSearch}
          onSearchChange={onImageSpriteSearchChange}
          selectedSpriteKey={selectedImageSpriteKey}
          selectedSpriteKeys={selectedImageSpriteKeys}
          customSprites={customSprites}
          onSelectSprite={onSelectCollectionSprite}
          onSetSelectedSpriteKeys={onSetSelectedSpriteKeys}
          onCreateSprite={onCreateCollectionSprite}
          onDeleteSprites={onDeleteCollectionSprites}
          onCopyGameSpritesToMap={
            editGame && activeSpriteCollection === 'game' ? onCopyGameSpritesToMap : undefined
          }
        />
      ) : editorMode === 'frame' ? (
        <section className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#ffe9b3] tracking-wider">
            <span>KEYFRAME INSPECTOR</span>
          </div>
          <FrameKeyframeInspector
            animation={activeFrameAnimation}
            selectedTrack={selectedFrameTrack}
            selectedKeyframe={selectedFrameKeyframe}
            atlasManifest={atlasManifest}
            combinedSprites={scopedAtlasSprites}
            customSprites={customSprites}
            audioSamples={audioSamples}
            onUpdateKeyframe={onUpdateFrameKeyframe}
            onInsertSpriteSequence={onInsertFrameSpriteSequence}
            onDuplicateKeyframe={onDuplicateFrameKeyframe}
            onDeleteKeyframe={onDeleteFrameKeyframe}
            onAuditionAudioEvent={onAuditionFrameAudioEvent}
            editGame={editGame}
          />
        </section>
      ) : editorMode === 'actions' ? (
        <ActionRuleEditorBox
          rule={selectedRule}
          mapPaths={mapPaths}
          availableTileIds={availableTileIds}
          placedObjectIds={snapshot.placedItems.map((p) => ({ id: p.id, label: p.label }))}
          uiScreens={allUiScreens ?? uiFlow.screens}
          pickTarget={pickTarget}
          onStartPick={onStartPick}
          onCancelPick={onCancelPick}
          onUpdateRule={onUpdateActionRule}
        />
      ) : (
        <>
          {(editorMode === 'tiles' || (editorMode === 'paths' && Boolean(selectedPathObj))) && (
            <section className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#ffe9b3] tracking-wider">
                  {editorMode === 'tiles' ? 'TERRAIN PALETTE' : 'PATH PAINT'}
                </span>
                <span className="text-[8px] text-[#c7baaa]">
                  {editorMode === 'tiles'
                    ? `${activeTileLayerName} · ${
                        activeTileLayerSettings.pattern === 'autotile' ? 'auto-tiles' : 'tiles'
                      }`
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
                    allSprites={scopedAtlasSprites}
                    customSprites={customSprites}
                    autotileSets={autotileSets}
                    autotileSpriteKeys={autotileSpriteKeys}
                    tileSpriteUrls={tileSpriteUrls}
                    onAddLayerSprite={onAddLayerSprite}
                    onAddLayerSpritesBatch={onAddLayerSpritesBatch}
                    onRemoveLayerSprite={onRemoveLayerSprite}
                    onSelectAutotileSet={onSelectAutotileSet}
                    editGame={editGame}
                  />
                ) : (
                  <PathPaintPanel
                    layerSettings={layerSettings}
                    grassTerrainItems={grassTerrainItems}
                    stoneTerrainItems={stoneTerrainItems}
                    renderPaletteButton={renderPaletteButton}
                    onUpdatePathSettings={onUpdatePathSettings}
                    onPaint={onApplyPathPaint}
                  />
                )}
              </div>
            </section>
          )}

          {(editorMode === 'objects' || (editorMode === 'paths' && Boolean(selectedPathObj))) && (
            <section
              className={`${
                editorMode === 'paths' ? 'border-t border-[#4d3c2b] pt-2.5' : ''
              } flex flex-col gap-1.5`}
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
                  onUpdateSelectedPathScatter={onUpdateSelectedPathScatter}
                  onReseedScatter={onReseedScatter}
                  onStampScatteredUnits={onStampScatteredUnits}
                  unitTab={unitTab}
                  onSelectUnitTab={onSelectUnitTab}
                  visibleUnitItems={visibleUnitItems}
                  renderPaletteButton={renderPaletteButton}
                />
              ) : (
                <ObjectPaletteControls
                  unitTab={unitTab}
                  onSelectObjectTab={onSelectUnitTab}
                  visibleUnitItems={visibleUnitItems}
                  canRemoveSelectedUnit={canRemoveSelectedUnit}
                  hasRemovedBuiltInUnits={hasRemovedBuiltInUnits}
                  onAddPaletteUnit={onAddPaletteUnit}
                  onRemovePaletteUnit={onRemovePaletteUnit}
                  onRestoreDefaultUnits={onRestoreDefaultUnits}
                  renderPaletteButton={renderPaletteButton}
                />
              )}
            </section>
          )}
        </>
      )}
    </div>
  </aside>
  );
};
