import React from 'react';
import { Archive, Disc3, FileCode2, FilePlus2, FlipHorizontal2, Grid3X3, Mic, Play, Square, Upload, X } from 'lucide-react';
import { AutotileSetDef, SpriteCollectionManifest, SpriteSheetEntry } from '../../../game/atlas';
import {
  CustomTileLayerDef,
  FrameKeyframe,
  FrameTrackProperty,
  MapAudioSample,
  MapAudioSampleSynthParams,
  MapControlBindings,
  MapData,
  MapEditorLayerSettings,
  MapFrameAnimation,
  MapMidiSong,
  MapMirrorAxis,
  MapPath,
  MidiQuantizeGrid,
  ProceduralMapObject,
} from '../../../game/constants';
import { MapActionRule } from '../../../game/mapActions';
import { UiDomElementDef, UiFlowGraph, UiScreenNodeDef } from '../../../game/uiFlow';
import { ActionsSvgLayer } from '../actions';
import { AtlasViewport } from '../atlas';
import { FrameTimelineViewport } from '../frame';
import {
  MidiInputDeviceInfo,
  MidiSheetViewport,
  ProceduralSongStyle,
} from '../midi';
import { ObjectsSvgLayer } from '../object';
import { ImageBox, PaintViewport } from '../paint';
import { FlowFieldPreviewData, PathSvgLayer } from '../path';
import {
  AudioInputDeviceOption,
  AudioInputSourceKind,
  formatBytesCompact,
  SampleSpectrogramViewport,
  SpectrogramData,
} from '../sample';
import { CodeMirrorHandle, ProjectZipStore, ScriptEditorViewport } from '../script';
import { TileArea, TilesSvgLayer } from '../tiles';
import { type MapHudContext, UiFlowViewport, UiScreenWysiwygEditor } from '../ui';
import {
  ActionPickTarget,
  EditorLayerMode,
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  getMirrorAxisLabel,
  getMirrorGuideLines,
  ImageSpriteLayer,
  LayerKey,
  ObjectLayerKey,
  PaletteItem,
  SelectedMapEntity,
  SelectionDrag,
} from '../types';
import { ObjectDragState } from './types';

export interface ToolPaletteButton {
  id: EditorToolId;
  label: string;
  icon: React.ReactNode;
}

interface EditorViewportProps {
  toolItems: ToolPaletteButton[];
  activeTool: EditorToolId;
  editorMode: EditorMode;
  editGame?: boolean;
  selectedLayerMode: EditorLayerMode;
  selectedPathObj: MapPath | null;
  pickTarget: ActionPickTarget;
  activeBrush: PaletteItem;
  selectedImageSprite: SpriteSheetEntry | undefined;
  selectedImageSpriteKey: string;
  selectedImageSpriteKeys: string[];
  selectedImageSprites: SpriteSheetEntry[];
  currentImageLayers: ImageSpriteLayer[];
  activeImageLayerId: string;
  customSprites: Record<string, string>;
  spriteRevision?: number;
  imageColor: string;
  hoverImagePixel: { x: number; y: number } | null;
  selectedPixelArea: ImageBox | null;
  imageSelectionBox: ImageBox | null;
  imageDisplayW: number;
  imageDisplayH: number;
  atlasManifest: SpriteCollectionManifest;
  zoom: number;
  viewportSize: { w: number; h: number };
  displayW: number;
  displayH: number;
  worldCellSize: number;
  worldTilesX: number;
  worldTilesY: number;
  worldWidth: number;
  worldHeight: number;
  hoverCoords: { x: number; y: number; col: number; row: number } | null;
  selectedTileArea: TileArea | null;
  selectionBox: { x1: number; y1: number; x2: number; y2: number } | null;
  showGrid: boolean;
  mirrorSymmetry: boolean;
  mirrorAxis: MapMirrorAxis;
  gridIcon?: string;
  mirrorIcon?: string;
  showPathRegions: boolean;
  showLanePath: boolean;
  hidePathLines: boolean;
  showFlowArrows: boolean;
  flowFieldPreview: FlowFieldPreviewData | null;
  availableTileIds: string[];
  customTileLayers: CustomTileLayerDef[];
  layerSettings: MapEditorLayerSettings;
  layersVisible: Record<LayerKey, boolean>;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  tileSpriteUrls: Record<string, string>;
  grassPreviewId: string;
  stonePreviewId: string;
  grassAutoCenterId: string;
  pathPreviewId: string | undefined;
  baseMap: MapData;
  autotileSets: AutotileSetDef[];
  baseStoneCells: Array<{ col: number; row: number }>;
  snapshot: EditorSnapshot;
  paintedTileEntries: [string, string][];
  paintedDebrisEntries: [string, string][];
  mapPaths: MapPath[];
  selectedPathId: string | null;
  hoveredPathTarget: { pathId: string | null; pointId: string | null };
  hoveredObject: SelectedMapEntity | null;
  selectedEntity: SelectedMapEntity;
  boxSelectedEntities: SelectedMapEntity[];
  proceduralObjects: ProceduralMapObject[];
  activeUnitItems: PaletteItem[];
  selectedRule: MapActionRule | null;
  viewportMainRef: React.MutableRefObject<HTMLElement | null>;
  viewportBoundsRef: React.MutableRefObject<HTMLDivElement | null>;
  viewportScrollRef: React.MutableRefObject<HTMLDivElement | null>;
  imageCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onStartMiddlePan: (
    clientX: number,
    clientY: number,
    targetEl?: HTMLElement | null
  ) => void;
  onStartTouchPan: (
    clientX: number,
    clientY: number,
    pointerId: number,
    targetEl?: HTMLElement | null,
    onTapWithoutPan?: () => void
  ) => void;
  imageSelectionDragRef: React.MutableRefObject<{ x: number; y: number } | null>;
  imageStrokeDirtyRef: React.MutableRefObject<boolean>;
  selectionDragRef: React.MutableRefObject<SelectionDrag | null>;
  objectDragRef: React.MutableRefObject<ObjectDragState | null>;
  onSelectTool: (toolId: EditorToolId) => void;
  onToggleGrid: () => void;
  onToggleMirror: () => void;
  onApplyPixelArea: (clear: boolean) => void;
  onClearSelectedPixelArea: () => void;
  onApplyTileArea: (clear: boolean) => void;
  onClearSelectedTileArea: () => void;
  onSaveCurrentModeScroll: () => void;
  onImagePointerDown: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onImagePointerMove: (event: React.PointerEvent<HTMLCanvasElement>) => void;
  onImagePointerUp: (event?: React.PointerEvent<HTMLCanvasElement>) => void;
  onCommitImageEdit: () => void;
  onSetHoverImagePixel: (px: { x: number; y: number } | null) => void;
  onSetImageSelectionBox: (box: ImageBox | null) => void;
  onFocusImageSpriteKey: (key: string) => void;
  onSelectAtlasSprite: (
    key: string,
    opts?: { toggle?: boolean; range?: boolean; orderedKeys?: string[] }
  ) => void;
  onSetSelectedSpriteKeys: (keys: string[], activeKey?: string) => void;
  onDeleteAtlasSprites: (keys: string[]) => void;
  onMoveAtlasSpritesBatch: (moves: Array<{ key: string; col: number; row: number }>) => void;
  onCanvasPointerDown: (e: React.PointerEvent<SVGSVGElement>) => void;
  onCanvasPointerMove: (e: React.PointerEvent<SVGSVGElement>) => void;
  onCanvasPointerUp: (e: React.PointerEvent<SVGSVGElement>) => void;
  onCanvasPointerLeave: () => void;
  onCanvasPointerCancel: () => void;
  getEditorSpriteDimensions: (
    spriteKey: string,
    fallback?: { width: number; height: number }
  ) => { width: number; height: number };
  renderMapSprite: (
    spriteKey: string,
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    pointerEvents?: React.SVGProps<SVGImageElement>['pointerEvents']
  ) => React.ReactNode;
  isBoxSelected: (source: SelectedMapEntity['source'], id: string | undefined) => boolean;
  onSelectMapObject: (e: React.MouseEvent, entity: SelectedMapEntity) => void;
  scriptStore: ProjectZipStore;
  openScriptTabs: string[];
  activeScriptPath: string;
  scriptRevision: number;
  scriptCacheResetNonce: number;
  scriptWordWrap: boolean;
  scriptCursor: { line: number; col: number };
  codeMirrorRef: React.MutableRefObject<CodeMirrorHandle | null>;
  onSelectScriptTab: (path: string) => void;
  onCloseScriptTab: (path: string) => void;
  onCloseOtherScriptTabs: (keepPath: string) => void;
  onScriptContentChange: (path: string, nextContent: string) => void;
  onRevertScriptFile: (path: string) => void;
  onPromptCreateScriptFile: () => void;
  onScriptCursorChange: (pos: { line: number; col: number }) => void;
  onScriptHistoryChange: (status: { canUndo: boolean; canRedo: boolean }) => void;
  onExportProjectZip: () => void;
  onExportStandaloneIndex: () => void;
  onTriggerImportZip: () => void;
  uiFlow: UiFlowGraph;
  allUiScreens?: UiScreenNodeDef[];
  controlBindings?: MapControlBindings;
  mapHudContext?: MapHudContext;
  uiDomZoom?: number;
  uiDomCanZoomOut?: boolean;
  uiDomCanZoomIn?: boolean;
  onUiDomZoomOut?: () => void;
  onUiDomZoomIn?: () => void;
  onUiDomZoomReset?: () => void;
  uiDisplayW: number;
  uiDisplayH: number;
  snapUiToGrid: boolean;
  showUiArrowLabels: boolean;
  selectedUiScreenId: string | null;
  editingUiScreenId: string | null;
  selectedUiDomElementId: string | null;
  selectedUiConnectionId: string | null;
  pendingConnectSourceId: string | null;
  onSelectUiScreen: (screenId: string | null) => void;
  onEditUiScreen: (screenId: string) => void;
  onOpenUiScreenFile?: (screen: UiScreenNodeDef) => void;
  onExitEditUiScreen: () => void;
  onSelectUiDomElement: (elementId: string | null) => void;
  onUpdateEditingScreenElements: (nextElements: UiDomElementDef[], logMsg?: string) => void;
  onResetDefaultScreenElements: () => void;
  onTestUiEmitSignal: (sourceId: string, signal: string, payloadJson?: string) => void;
  onSelectUiConnection: (connectionId: string | null) => void;
  onMoveUiScreen: (screenId: string, x: number, y: number, commit: boolean) => void;
  onBeginDragUiScreen: () => void;
  onDeleteUiScreen: (screenId: string) => void;
  onDeleteUiConnection: (connectionId: string) => void;
  onSetPendingConnectSource: (screenId: string | null) => void;
  onCreateUiConnection: (sourceId: string, targetId: string) => void;
  onReconnectUiConnection?: (
    connectionId: string,
    endpoint: 'origin' | 'destination',
    nextScreenId: string
  ) => void;
  onBlockedUiInteraction?: (reason: string) => void;
  selectedSample: MapAudioSample | null;
  sampleSynth: MapAudioSampleSynthParams;
  sampleSpectrogram: SpectrogramData | null;
  sampleActiveBuffer: AudioBuffer | null;
  isPlayingSample: boolean;
  loopSamplePreview: boolean;
  samplePlaybackProgress: number;
  isRecordingAudio: boolean;
  recordingSeconds: number;
  liveInputLevel: number;
  liveFftBins: Uint8Array | null;
  isBakingSample: boolean;
  sampleInputSourceKind: AudioInputSourceKind;
  sampleSelectedDeviceId: string;
  sampleAudioDevices: AudioInputDeviceOption[];
  sampleHoverInfo: { timeSec: number; freqHz: number; db: number } | null;
  onTogglePlaySample: () => void;
  onToggleLoopSample: () => void;
  onStartAudioRecording: () => void;
  onStopAudioRecording: () => void;
  onSelectSampleInputSource: (kind: AudioInputSourceKind, deviceId?: string) => void;
  onRefreshAudioDevices: () => void;
  onTriggerImportAudioFile: () => void;
  onUpdateSampleTrim: (trimStart: number, trimEnd: number) => void;
  onHoverSampleSpectrogram: (info: { timeSec: number; freqHz: number; db: number } | null) => void;
  onBakeSelectedSampleToWebm: () => void;
  midiSong: MapMidiSong;
  audioSamples: MapAudioSample[];
  midiActiveInstrumentId: string;
  isMidiPlaying: boolean;
  midiPlayheadStep: number;
  midiCursorStep: number;
  midiMetronomeEnabled: boolean;
  isMidiRecording: boolean;
  midiSupported: boolean;
  midiAccessGranted: boolean;
  midiDevices: MidiInputDeviceInfo[];
  selectedMidiDeviceId: string;
  midiAuditionEnabled: boolean;
  lastMidiEventLabel: string;
  activePressedMidis: number[];
  selectedMidiNoteId: string | null;
  onSelectMidiInstrument: (instrumentId: string) => void;
  onToggleMidiPlay: () => void;
  onStopMidi: () => void;
  onToggleMidiLoop: () => void;
  onChangeMidiBpm: (bpm: number) => void;
  onChangeMidiTotalBars: (bars: number) => void;
  onChangeMidiQuantize: (grid: MidiQuantizeGrid) => void;
  onToggleMidiMetronome: () => void;
  onToggleMidiRecording: () => void;
  onConnectMidi: () => void;
  onSelectMidiDevice: (deviceId: string) => void;
  onToggleMidiAudition: () => void;
  onSetMidiCursorStep: (step: number) => void;
  onSelectMidiNote: (noteId: string | null) => void;
  onAddMidiNote: (midi: number, step: number, durationSteps?: number) => string;
  onMoveMidiNote: (noteId: string, midi: number, step: number) => void;
  onDeleteMidiNote: (noteId: string) => void;
  onAuditionMidiNote: (midi: number, instrumentId?: string, velocity?: number) => void;
  onGenerateMidiSong: (style: ProceduralSongStyle) => void;
  onQuantizeAllMidiNotes: () => void;
  frameAnimationsList: MapFrameAnimation[];
  activeFrameAnimation: MapFrameAnimation | null;
  selectedFrameTrackId: string | null;
  selectedFrameKeyframeId: string | null;
  isFramePlaying: boolean;
  framePlayDirection: 1 | -1;
  framePlayheadSec: number;
  framePlaybackSpeed: number;
  frameShowGrid: boolean;
  frameSnapEnabled: boolean;
  frameOnionSkinEnabled: boolean;
  onSelectFrameAnimation: (animId: string) => void;
  onCreateFrameAnimation: () => void;
  onDuplicateFrameAnimation: (animId: string) => void;
  onDeleteFrameAnimation: (animId: string) => void;
  onUpdateFrameAnimationMeta: (
    animId: string,
    patch: Partial<Pick<MapFrameAnimation, 'name' | 'unitId' | 'duration' | 'step' | 'fps' | 'loopMode' | 'autoplay'>>
  ) => void;
  onToggleFramePlay: (direction?: 1 | -1) => void;
  onStopFrame: () => void;
  onScrubFrameTime: (timeSec: number) => void;
  onChangeFramePlaybackSpeed: (speed: number) => void;
  onToggleFrameGrid: () => void;
  onToggleFrameSnap: () => void;
  onToggleFrameOnionSkin: () => void;
  onSelectFrameTrack: (trackId: string | null) => void;
  onAddFrameTrack: (property: FrameTrackProperty) => void;
  onDeleteFrameTrack: (trackId: string) => void;
  onToggleFrameTrackMute: (trackId: string) => void;
  onToggleFrameTrackUpdateMode: (trackId: string) => void;
  onSelectFrameKeyframe: (trackId: string, keyframeId: string | null) => void;
  onInsertFrameKeyframeAt: (trackId: string, timeSec: number, explicitValue?: number | string) => string | null;
  onMoveFrameKeyframe: (trackId: string, keyframeId: string, nextTimeSec: number, commitUndo?: boolean) => void;
  onDeleteFrameKeyframe: (trackId: string, keyframeId: string) => void;
  onCommitFrameStageOffset: (offsetX: number, offsetY: number, commitUndo?: boolean) => void;
  onPushFrameUndoSnapshot: () => void;
}

export const EditorViewport: React.FC<EditorViewportProps> = ({
  toolItems,
  activeTool,
  editorMode,
  editGame = false,
  selectedLayerMode,
  selectedPathObj,
  pickTarget,
  activeBrush,
  selectedImageSprite,
  selectedImageSpriteKey,
  selectedImageSpriteKeys,
  selectedImageSprites,
  currentImageLayers,
  activeImageLayerId,
  customSprites,
  spriteRevision,
  imageColor,
  hoverImagePixel,
  selectedPixelArea,
  imageSelectionBox,
  imageDisplayW,
  imageDisplayH,
  atlasManifest,
  zoom,
  viewportSize,
  displayW,
  displayH,
  worldCellSize,
  worldTilesX,
  worldTilesY,
  worldWidth,
  worldHeight,
  hoverCoords,
  selectedTileArea,
  selectionBox,
  showGrid,
  mirrorSymmetry,
  mirrorAxis,
  gridIcon,
  mirrorIcon,
  showPathRegions,
  showLanePath,
  hidePathLines,
  showFlowArrows,
  flowFieldPreview,
  availableTileIds,
  customTileLayers,
  layerSettings,
  layersVisible,
  objectLayersVisible,
  tileSpriteUrls,
  grassPreviewId,
  stonePreviewId,
  grassAutoCenterId,
  pathPreviewId,
  baseMap,
  autotileSets,
  baseStoneCells,
  snapshot,
  paintedTileEntries,
  paintedDebrisEntries,
  mapPaths,
  selectedPathId,
  hoveredPathTarget,
  hoveredObject,
  selectedEntity,
  boxSelectedEntities,
  proceduralObjects,
  activeUnitItems,
  selectedRule,
  viewportMainRef,
  viewportBoundsRef,
  viewportScrollRef,
  imageCanvasRef,
  onStartMiddlePan,
  onStartTouchPan,
  imageSelectionDragRef,
  imageStrokeDirtyRef,
  objectDragRef,
  onSelectTool,
  onToggleGrid,
  onToggleMirror,
  onApplyPixelArea,
  onClearSelectedPixelArea,
  onApplyTileArea,
  onClearSelectedTileArea,
  onSaveCurrentModeScroll,
  onImagePointerDown,
  onImagePointerMove,
  onImagePointerUp,
  onCommitImageEdit,
  onSetHoverImagePixel,
  onSetImageSelectionBox,
  onFocusImageSpriteKey,
  onSelectAtlasSprite,
  onSetSelectedSpriteKeys,
  onDeleteAtlasSprites,
  onMoveAtlasSpritesBatch,
  onCanvasPointerDown,
  onCanvasPointerMove,
  onCanvasPointerUp,
  onCanvasPointerLeave,
  onCanvasPointerCancel,
  getEditorSpriteDimensions,
  renderMapSprite,
  isBoxSelected,
  onSelectMapObject,
  scriptStore,
  openScriptTabs,
  activeScriptPath,
  scriptRevision,
  scriptCacheResetNonce,
  scriptWordWrap,
  scriptCursor,
  codeMirrorRef,
  onSelectScriptTab,
  onCloseScriptTab,
  onCloseOtherScriptTabs,
  onScriptContentChange,
  onRevertScriptFile,
  onPromptCreateScriptFile,
  onScriptCursorChange,
  onScriptHistoryChange,
  onExportProjectZip,
  onExportStandaloneIndex,
  onTriggerImportZip,
  uiFlow,
  allUiScreens,
  controlBindings,
  mapHudContext,
  uiDomZoom,
  uiDomCanZoomOut,
  uiDomCanZoomIn,
  onUiDomZoomOut,
  onUiDomZoomIn,
  onUiDomZoomReset,
  uiDisplayW,
  uiDisplayH,
  snapUiToGrid,
  showUiArrowLabels,
  selectedUiScreenId,
  editingUiScreenId,
  selectedUiDomElementId,
  selectedUiConnectionId,
  pendingConnectSourceId,
  onSelectUiScreen,
  onEditUiScreen,
  onOpenUiScreenFile,
  onExitEditUiScreen,
  onSelectUiDomElement,
  onUpdateEditingScreenElements,
  onResetDefaultScreenElements,
  onTestUiEmitSignal,
  onSelectUiConnection,
  onMoveUiScreen,
  onBeginDragUiScreen,
  onDeleteUiScreen,
  onDeleteUiConnection,
  onSetPendingConnectSource,
  onCreateUiConnection,
  onReconnectUiConnection,
  onBlockedUiInteraction,
  selectedSample,
  sampleSynth,
  sampleSpectrogram,
  sampleActiveBuffer,
  isPlayingSample,
  loopSamplePreview,
  samplePlaybackProgress,
  isRecordingAudio,
  recordingSeconds,
  liveInputLevel,
  liveFftBins,
  isBakingSample,
  sampleInputSourceKind,
  sampleSelectedDeviceId,
  sampleAudioDevices,
  sampleHoverInfo,
  onTogglePlaySample,
  onToggleLoopSample,
  onStartAudioRecording,
  onStopAudioRecording,
  onSelectSampleInputSource,
  onRefreshAudioDevices,
  onTriggerImportAudioFile,
  onUpdateSampleTrim,
  onHoverSampleSpectrogram,
  onBakeSelectedSampleToWebm,
  midiSong,
  audioSamples,
  midiActiveInstrumentId,
  isMidiPlaying,
  midiPlayheadStep,
  midiCursorStep,
  midiMetronomeEnabled,
  isMidiRecording,
  midiSupported,
  midiAccessGranted,
  midiDevices,
  selectedMidiDeviceId,
  midiAuditionEnabled,
  lastMidiEventLabel,
  activePressedMidis,
  selectedMidiNoteId,
  onSelectMidiInstrument,
  onToggleMidiPlay,
  onStopMidi,
  onToggleMidiLoop,
  onChangeMidiBpm,
  onChangeMidiTotalBars,
  onChangeMidiQuantize,
  onToggleMidiMetronome,
  onToggleMidiRecording,
  onConnectMidi,
  onSelectMidiDevice,
  onToggleMidiAudition,
  onSetMidiCursorStep,
  onSelectMidiNote,
  onAddMidiNote,
  onMoveMidiNote,
  onDeleteMidiNote,
  onAuditionMidiNote,
  onGenerateMidiSong,
  onQuantizeAllMidiNotes,
  frameAnimationsList,
  activeFrameAnimation,
  selectedFrameTrackId,
  selectedFrameKeyframeId,
  isFramePlaying,
  framePlayDirection,
  framePlayheadSec,
  framePlaybackSpeed,
  frameShowGrid,
  frameSnapEnabled,
  frameOnionSkinEnabled,
  onSelectFrameAnimation,
  onCreateFrameAnimation,
  onDuplicateFrameAnimation,
  onDeleteFrameAnimation,
  onUpdateFrameAnimationMeta,
  onToggleFramePlay,
  onStopFrame,
  onScrubFrameTime,
  onChangeFramePlaybackSpeed,
  onToggleFrameGrid,
  onToggleFrameSnap,
  onToggleFrameOnionSkin,
  onSelectFrameTrack,
  onAddFrameTrack,
  onDeleteFrameTrack,
  onToggleFrameTrackMute,
  onToggleFrameTrackUpdateMode,
  onSelectFrameKeyframe,
  onInsertFrameKeyframeAt,
  onMoveFrameKeyframe,
  onDeleteFrameKeyframe,
  onCommitFrameStageOffset,
  onPushFrameUndoSnapshot,
}) => {
  const helperText =
    editorMode === 'script'
      ? activeScriptPath
        ? `Editing ${activeScriptPath} · manage files, tabs, Project ZIP, or Standalone index.html`
        : 'Select or create a file in Project Files to edit with CodeMirror'
      : editorMode === 'sample'
        ? isRecordingAudio
          ? `Recording audio from ${sampleInputSourceKind === 'system' ? 'System / Tab' : 'Microphone'} (${recordingSeconds.toFixed(1)}s)...`
          : sampleHoverInfo
            ? `Spectrogram ${sampleHoverInfo.timeSec.toFixed(2)}s · ${sampleHoverInfo.freqHz} Hz · ${sampleHoverInfo.db} dB`
            : 'Compose multi-oscillator audio, shape ADSR & filter, record Microphone / Custom Input, and save WebM base64 to map JSON'
      : editorMode === 'midi'
        ? isMidiRecording
          ? `MIDI Recording (${midiSong.quantize}) — play MIDI controller, piano keys, or QWERTY to stamp notes`
          : 'Stamp sprite notes onto the musical sheet, pick audio samples, record MIDI devices with quantization, and score the map soundtrack'
      : editorMode === 'ui'
        ? editingUiScreenId
          ? `WYSIWYG Screen Editor — click elements to change CSS classes & button events · double-click text to edit`
          : activeTool === 'add'
            ? pendingConnectSourceId
              ? `Connecting from "${
                  uiFlow.screens.find((s) => s.id === pendingConnectSourceId)?.label ??
                  pendingConnectSourceId
                }" — click target screen (Esc to cancel)`
              : 'New Connection tool: click source screen, then click target screen to connect signal'
            : activeTool === 'eraser'
              ? 'Delete tool: click a signal arrow or custom screen node to remove it'
              : 'Drag UI screen boxes to arrange the flowchart, or click Edit to customize DOM elements'
        : editorMode === 'image'
      ? activeTool === 'select'
        ? `Drag a rectangle to select pixels for fill; click a pixel to pick color (${
            selectedImageSprite?.key ?? 'sprite'
          })`
        : activeTool === 'eyedropper'
          ? `Click any pixel to pick its color (${selectedImageSprite?.key ?? 'sprite'})`
          : activeTool === 'fill'
            ? `Click a pixel to flood fill connected area (${imageColor})`
            : activeTool === 'eraser'
              ? 'Click or drag pixels to erase · auto-saved to map'
              : `Click or drag pixels to draw (${imageColor}) · right-click to pick color`
      : editorMode === 'atlas'
        ? activeTool === 'eraser'
          ? 'Click or tap a sprite cell in the atlas to remove it from the collection'
          : 'Drag sprites to reposition on the grid, use arrow keys to move, or click to inspect'
        : editorMode === 'frame'
          ? activeTool === 'add'
            ? 'Add Key tool: click or double-click any track lane to insert a keyframe, or drag sprite on stage'
            : activeTool === 'eraser'
              ? 'Eraser tool: click any diamond keyframe to delete it'
              : 'Scrub timeline ruler, drag keyframes with snap, drag sprite on stage, or shape Godot easing curves'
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
              ? 'Click or drag paths, regions, or points (touch & arrow keys supported), or box-select points'
              : editorMode === 'paths' && activeTool === 'addPoint'
                ? selectedPathObj
                  ? `Click map to add a point to ${selectedPathObj.name}`
                  : 'Click map to start a new path'
                : editorMode === 'paths' && activeTool === 'erasePath'
                  ? 'Click a path line or point to erase that path'
                  : editorMode === 'paths' && activeTool === 'erasePoint'
                    ? 'Click a path point to remove it'
                    : editorMode === 'objects' && activeTool === 'select'
                      ? 'Drag objects & debris (touch & arrow keys supported), or drag empty space to box-select'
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
                                : `Click map to place ${activeBrush.label}`;

  return (
    <>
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
              onClick={() => onSelectTool(tool.id)}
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

        {editorMode !== 'script' &&
          editorMode !== 'sample' &&
          editorMode !== 'midi' &&
          editorMode !== 'frame' &&
          !(editorMode === 'ui' && Boolean(editingUiScreenId)) && (
          <>
            <div className="w-6 border-t border-[#4d3c2b] my-0.5" />
            <button
              type="button"
              onClick={onToggleGrid}
              title={
                editorMode === 'atlas'
                  ? 'Toggle atlas grid'
                  : editorMode === 'image'
                    ? 'Toggle pixel grid'
                    : editorMode === 'ui'
                      ? 'Toggle UI grid'
                      : 'Toggle tile grid'
              }
              aria-label="Toggle Grid"
              aria-pressed={showGrid}
              className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                showGrid ? 'rpg-btn-active' : ''
              }`}
            >
              {gridIcon ? (
                <img src={gridIcon} alt="" className="pixel-img w-4 h-4 object-contain" />
              ) : (
                <Grid3X3 size={15} />
              )}
            </button>
            {editorMode !== 'actions' && editorMode !== 'ui' && (
              <button
                type="button"
                onClick={onToggleMirror}
                title={`Mirror symmetry (${getMirrorAxisLabel(mirrorAxis)})`}
                aria-label="Toggle Mirror Symmetry"
                aria-pressed={mirrorSymmetry}
                className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                  mirrorSymmetry ? 'rpg-btn-active' : ''
                }`}
              >
                {mirrorIcon ? (
                  <img src={mirrorIcon} alt="" className="pixel-img w-4 h-4 object-contain" />
                ) : (
                  <FlipHorizontal2 size={15} />
                )}
              </button>
            )}
          </>
        )}

        {editorMode === 'sample' && (
          <>
            <div className="w-6 border-t border-[#4d3c2b] my-0.5" />
            <button
              type="button"
              disabled={!selectedSample || isRecordingAudio}
              onClick={onTogglePlaySample}
              title={isPlayingSample ? 'Stop audio playback' : 'Play active sample'}
              aria-label={isPlayingSample ? 'Stop audio playback' : 'Play active sample'}
              className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 disabled:opacity-45 ${
                isPlayingSample ? 'rpg-btn-active' : 'rpg-btn-gold'
              }`}
            >
              {isPlayingSample ? <Square size={15} /> : <Play size={15} />}
            </button>
            <button
              type="button"
              onClick={isRecordingAudio ? onStopAudioRecording : onStartAudioRecording}
              disabled={isBakingSample}
              title={isRecordingAudio ? 'Stop recording' : 'Record Microphone / Custom Input'}
              aria-label={isRecordingAudio ? 'Stop recording' : 'Record audio'}
              className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 text-[#fca5a5] ${
                isRecordingAudio ? 'rpg-btn-active' : ''
              }`}
            >
              {isRecordingAudio ? <Square size={15} /> : <Mic size={15} />}
            </button>
            <button
              type="button"
              onClick={onTriggerImportAudioFile}
              title="Import custom audio input file"
              aria-label="Import audio file"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0"
            >
              <Upload size={15} />
            </button>
            <button
              type="button"
              disabled={!selectedSample || isBakingSample}
              onClick={onBakeSelectedSampleToWebm}
              title="Bake sample as WebM base64 into game JSON"
              aria-label="Bake WebM to Game JSON"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 text-[#86efac] disabled:opacity-45"
            >
              <Disc3 size={15} />
            </button>
          </>
        )}

        {editorMode === 'midi' && (
          <>
            <div className="w-6 border-t border-[#4d3c2b] my-0.5" />
            <button
              type="button"
              onClick={onToggleMidiPlay}
              title={isMidiPlaying ? 'Pause song playback' : 'Play song on sheet'}
              aria-label={isMidiPlaying ? 'Pause song' : 'Play song'}
              className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                isMidiPlaying ? 'rpg-btn-active' : 'rpg-btn-gold'
              }`}
            >
              {isMidiPlaying ? <Square size={15} /> : <Play size={15} />}
            </button>
            <button
              type="button"
              onClick={onStopMidi}
              title="Stop & rewind song"
              aria-label="Stop song"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0"
            >
              <Square size={14} />
            </button>
          </>
        )}

        {editorMode === 'frame' && (
          <>
            <div className="w-6 border-t border-[#4d3c2b] my-0.5" />
            <button
              type="button"
              onClick={() => onToggleFramePlay(1)}
              title={isFramePlaying ? 'Pause animation' : 'Play animation'}
              aria-label={isFramePlaying ? 'Pause animation' : 'Play animation'}
              className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                isFramePlaying ? 'rpg-btn-active' : 'rpg-btn-gold'
              }`}
            >
              <Play size={15} />
            </button>
            <button
              type="button"
              onClick={onStopFrame}
              title="Stop & rewind animation"
              aria-label="Stop animation"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0"
            >
              <Square size={14} />
            </button>
            <button
              type="button"
              onClick={onToggleFrameGrid}
              title="Toggle timeline grid"
              aria-label="Toggle timeline grid"
              aria-pressed={frameShowGrid}
              className={`rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 ${
                frameShowGrid ? 'rpg-btn-active' : ''
              }`}
            >
              {gridIcon ? (
                <img src={gridIcon} alt="" className="pixel-img w-4 h-4 object-contain" />
              ) : (
                <Grid3X3 size={15} />
              )}
            </button>
          </>
        )}

        {editorMode === 'script' && (
          <>
            <div className="w-6 border-t border-[#4d3c2b] my-0.5" />
            <button
              type="button"
              onClick={onPromptCreateScriptFile}
              title="New file"
              aria-label="New file"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0"
            >
              <FilePlus2 size={15} />
            </button>
            <button
              type="button"
              onClick={onTriggerImportZip}
              title="Import Project .zip"
              aria-label="Import Project ZIP"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0"
            >
              <Upload size={15} />
            </button>
            <button
              type="button"
              onClick={onExportProjectZip}
              title="Export Project (.zip)"
              aria-label="Export Project ZIP"
              className="rpg-btn rpg-btn-gold w-9 h-9 p-0 flex items-center justify-center shrink-0"
            >
              <Archive size={15} />
            </button>
            <button
              type="button"
              onClick={onExportStandaloneIndex}
              title="Export Standalone index.html"
              aria-label="Export Standalone index.html"
              className="rpg-btn w-9 h-9 p-0 flex items-center justify-center shrink-0 text-[#7dd3fc]"
            >
              <FileCode2 size={15} />
            </button>
          </>
        )}
      </aside>

      <main
        ref={viewportMainRef}
        className="rpg-well relative min-h-[300px] sm:min-h-[380px] lg:min-h-0 lg:h-full flex flex-col overflow-hidden bg-[#151c10]"
      >
        <div className="h-9 min-h-9 max-h-9 flex items-center justify-between gap-2 px-2.5 bg-[#1b1420]/90 border-b border-[#4d3c2b] text-[10px] text-[#d4c3a2] shrink-0 overflow-hidden">
          <span className="flex-1 min-w-0 truncate">{helperText}</span>
          <span className="font-rpg-num text-[#ffe9b3] whitespace-nowrap shrink-0">
            {editorMode === 'script'
              ? activeScriptPath
                ? `Ln ${scriptCursor.line}, Col ${scriptCursor.col}`
                : 'No file'
              : editorMode === 'sample'
                ? selectedSample
                  ? `${(selectedSample.durationSec ?? sampleActiveBuffer?.duration ?? 0).toFixed(2)}s · WebM ${formatBytesCompact(selectedSample.audioWebmBase64)}`
                  : 'No sample'
                : editorMode === 'midi'
                  ? `${midiSong.bpm} BPM · ${midiSong.totalBars} bars · Q ${midiSong.quantize}`
                : editorMode === 'ui'
                  ? editingUiScreenId
                    ? `Editing: ${uiFlow.screens.find((s) => s.id === editingUiScreenId)?.label ?? editingUiScreenId}`
                    : `${uiFlow.screens.length} screens · ${uiFlow.connections.length} links`
                : editorMode === 'image'
                  ? selectedImageSprite
                    ? selectedImageSprites.length > 1
                      ? `${selectedImageSprites.length} sprites · ${selectedImageSprite.key} (${selectedImageSprite.w} × ${selectedImageSprite.h})`
                      : hoverImagePixel
                        ? `Pixel (${hoverImagePixel.x}, ${hoverImagePixel.y}) · ${selectedImageSprite.w} × ${selectedImageSprite.h}`
                        : `${selectedImageSprite.w} × ${selectedImageSprite.h} px`
                    : 'No sprite'
                  : editorMode === 'atlas'
                    ? `${
                        selectedImageSprites.length > 1
                          ? `${selectedImageSprites.length} selected · `
                          : ''
                      }${atlasManifest.grid.cols} cols · ${atlasManifest.sheetWidth} × ${atlasManifest.sheetHeight} px`
                    : editorMode === 'frame'
                      ? activeFrameAnimation
                        ? `${activeFrameAnimation.name} · ${framePlayheadSec.toFixed(2)}s / ${activeFrameAnimation.duration.toFixed(2)}s · ${activeFrameAnimation.tracks.length} tracks`
                        : 'No animation'
                    : hoverCoords
                      ? `Tile (${hoverCoords.col}, ${hoverCoords.row}) · ${hoverCoords.x}, ${hoverCoords.y}`
                      : `${worldWidth} × ${worldHeight}`}
          </span>
          {editorMode === 'image' && selectedPixelArea && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onApplyPixelArea(false)}
                title={`Fill selected pixels with ${imageColor}`}
                className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
              >
                Fill area
              </button>
              <button
                type="button"
                onClick={() => onApplyPixelArea(true)}
                title="Clear selected pixels"
                className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
              >
                Clear area
              </button>
              <button
                type="button"
                onClick={onClearSelectedPixelArea}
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
                onClick={() => onApplyTileArea(false)}
                title={`Fill selected tiles with ${activeBrush.label}`}
                className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
              >
                Fill area
              </button>
              <button
                type="button"
                onClick={() => onApplyTileArea(true)}
                title="Clear selected tile overrides"
                className="rpg-btn h-6 px-1.5 text-[8px] whitespace-nowrap inline-flex items-center"
              >
                Clear area
              </button>
              <button
                type="button"
                onClick={onClearSelectedTileArea}
                aria-label="Clear tile selection"
                className="rpg-btn w-6 h-6 flex items-center justify-center"
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>

        <div ref={viewportBoundsRef} className="flex-1 min-h-0 relative overflow-hidden">
          {editorMode === 'script' ? (
            <div className="absolute inset-0 flex flex-col overflow-hidden">
              <ScriptEditorViewport
                store={scriptStore}
                openTabs={openScriptTabs}
                activeFilePath={activeScriptPath}
                scriptRevision={scriptRevision}
                cacheResetNonce={scriptCacheResetNonce}
                zoom={zoom}
                wordWrap={scriptWordWrap}
                codeMirrorRef={codeMirrorRef}
                onSelectTab={onSelectScriptTab}
                onCloseTab={onCloseScriptTab}
                onCloseOtherTabs={onCloseOtherScriptTabs}
                onContentChange={onScriptContentChange}
                onRevertFile={onRevertScriptFile}
                onPromptCreateFile={onPromptCreateScriptFile}
                onCursorChange={onScriptCursorChange}
                onHistoryChange={onScriptHistoryChange}
              />
            </div>
          ) : editorMode === 'sample' ? (
            <div className="absolute inset-0 flex flex-col overflow-hidden">
              <SampleSpectrogramViewport
                sample={selectedSample}
                synth={sampleSynth}
                spectrogram={sampleSpectrogram}
                activeBuffer={sampleActiveBuffer}
                isPlaying={isPlayingSample}
                loopPreview={loopSamplePreview}
                playbackProgress={samplePlaybackProgress}
                isRecording={isRecordingAudio}
                recordingSeconds={recordingSeconds}
                liveInputLevel={liveInputLevel}
                liveFftBins={liveFftBins}
                isBaking={isBakingSample}
                inputSourceKind={sampleInputSourceKind}
                selectedDeviceId={sampleSelectedDeviceId}
                audioDevices={sampleAudioDevices}
                onTogglePlay={onTogglePlaySample}
                onToggleLoop={onToggleLoopSample}
                onStartRecording={onStartAudioRecording}
                onStopRecording={onStopAudioRecording}
                onSelectInputSource={onSelectSampleInputSource}
                onRefreshDevices={onRefreshAudioDevices}
                onTriggerImportAudioFile={onTriggerImportAudioFile}
                onUpdateTrim={onUpdateSampleTrim}
                onHoverSpectrogram={onHoverSampleSpectrogram}
              />
            </div>
          ) : editorMode === 'midi' ? (
            <div className="absolute inset-0 flex flex-col overflow-hidden">
              <MidiSheetViewport
                song={midiSong}
                audioSamples={audioSamples}
                activeInstrumentId={midiActiveInstrumentId}
                activeTool={activeTool}
                zoom={zoom}
                isPlaying={isMidiPlaying}
                playheadStep={midiPlayheadStep}
                cursorStep={midiCursorStep}
                metronomeEnabled={midiMetronomeEnabled}
                isMidiRecording={isMidiRecording}
                midiSupported={midiSupported}
                midiAccessGranted={midiAccessGranted}
                midiDevices={midiDevices}
                selectedMidiDeviceId={selectedMidiDeviceId}
                midiAuditionEnabled={midiAuditionEnabled}
                lastMidiEventLabel={lastMidiEventLabel}
                activePressedMidis={activePressedMidis}
                selectedNoteId={selectedMidiNoteId}
                onSelectInstrument={onSelectMidiInstrument}
                onTogglePlay={onToggleMidiPlay}
                onStop={onStopMidi}
                onToggleLoop={onToggleMidiLoop}
                onChangeBpm={onChangeMidiBpm}
                onChangeTotalBars={onChangeMidiTotalBars}
                onChangeQuantize={onChangeMidiQuantize}
                onToggleMetronome={onToggleMidiMetronome}
                onToggleMidiRecording={onToggleMidiRecording}
                onConnectMidi={onConnectMidi}
                onSelectMidiDevice={onSelectMidiDevice}
                onToggleMidiAudition={onToggleMidiAudition}
                onSetCursorStep={onSetMidiCursorStep}
                onSelectNote={onSelectMidiNote}
                onAddNote={onAddMidiNote}
                onMoveNote={onMoveMidiNote}
                onDeleteNote={onDeleteMidiNote}
                onAuditionMidi={onAuditionMidiNote}
                onGenerateSong={onGenerateMidiSong}
                onQuantizeAllNotes={onQuantizeAllMidiNotes}
                onStartMiddlePan={onStartMiddlePan}
                onStartTouchPan={onStartTouchPan}
              />
            </div>
          ) : editorMode === 'frame' ? (
            <div className="absolute inset-0 flex flex-col overflow-hidden">
              <FrameTimelineViewport
                animations={frameAnimationsList}
                activeAnimation={activeFrameAnimation}
                selectedTrackId={selectedFrameTrackId}
                selectedKeyframeId={selectedFrameKeyframeId}
                activeTool={activeTool}
                zoom={zoom}
                isPlaying={isFramePlaying}
                playDirection={framePlayDirection}
                playheadSec={framePlayheadSec}
                playbackSpeed={framePlaybackSpeed}
                showGrid={frameShowGrid}
                snapEnabled={frameSnapEnabled}
                onionSkinEnabled={frameOnionSkinEnabled}
                customSprites={customSprites}
                spriteRevision={spriteRevision}
                onSelectAnimation={onSelectFrameAnimation}
                onCreateAnimation={onCreateFrameAnimation}
                onDuplicateAnimation={onDuplicateFrameAnimation}
                onDeleteAnimation={onDeleteFrameAnimation}
                onUpdateAnimationMeta={onUpdateFrameAnimationMeta}
                onTogglePlay={onToggleFramePlay}
                onStop={onStopFrame}
                onScrubTime={onScrubFrameTime}
                onChangePlaybackSpeed={onChangeFramePlaybackSpeed}
                onToggleGrid={onToggleFrameGrid}
                onToggleSnap={onToggleFrameSnap}
                onToggleOnionSkin={onToggleFrameOnionSkin}
                onSelectTrack={onSelectFrameTrack}
                onAddTrack={onAddFrameTrack}
                onDeleteTrack={onDeleteFrameTrack}
                onToggleTrackMute={onToggleFrameTrackMute}
                onToggleTrackUpdateMode={onToggleFrameTrackUpdateMode}
                onSelectKeyframe={onSelectFrameKeyframe}
                onInsertKeyframeAt={onInsertFrameKeyframeAt}
                onMoveKeyframe={onMoveFrameKeyframe}
                onDeleteKeyframe={onDeleteFrameKeyframe}
                onCommitStageOffset={onCommitFrameStageOffset}
                onPushUndoSnapshot={onPushFrameUndoSnapshot}
                onStartMiddlePan={onStartMiddlePan}
                onStartTouchPan={onStartTouchPan}
              />
            </div>
          ) : editorMode === 'ui' && editingUiScreenId ? (
            <div className="absolute inset-0 flex flex-col overflow-hidden">
              {(() => {
                const editingScreen = uiFlow.screens.find(
                  (s) => s.id === editingUiScreenId
                );
                if (!editingScreen) return null;
                return (
                  <UiScreenWysiwygEditor
                    screen={editingScreen}
                    customSprites={customSprites}
                    selectedElementId={selectedUiDomElementId}
                    editGame={editGame}
                    controlBindings={controlBindings}
                    mapHudContext={mapHudContext}
                    zoom={uiDomZoom}
                    canZoomOut={uiDomCanZoomOut}
                    canZoomIn={uiDomCanZoomIn}
                    onZoomOut={onUiDomZoomOut}
                    onZoomIn={onUiDomZoomIn}
                    onZoomReset={onUiDomZoomReset}
                    onSelectElement={onSelectUiDomElement}
                    onUpdateScreenElements={onUpdateEditingScreenElements}
                    onResetDefaultElements={onResetDefaultScreenElements}
                    onTestEmitSignal={(sourceId, signal) =>
                      onTestUiEmitSignal(sourceId, signal)
                    }
                    onBackToFlowchart={onExitEditUiScreen}
                    onOpenScreenFile={onOpenUiScreenFile}
                    onStartMiddlePan={onStartMiddlePan}
                    onStartTouchPan={onStartTouchPan}
                  />
                );
              })()}
            </div>
          ) : (
            <div
              ref={viewportScrollRef}
              onScroll={onSaveCurrentModeScroll}
              onMouseDownCapture={(event) => {
                if (event.button !== 1) return;
                const el = viewportScrollRef.current;
                if (!el) return;
                event.preventDefault();
                event.stopPropagation();
                onStartMiddlePan(event.clientX, event.clientY, el);
              }}
              onPointerDown={(event) => {
                if (event.pointerType !== 'touch') return;
                if (event.target !== event.currentTarget) return;
                const el = viewportScrollRef.current;
                if (!el) return;
                onStartTouchPan(event.clientX, event.clientY, event.pointerId, el);
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                }
              }}
              className="absolute inset-0 overflow-auto p-2.5 flex touch-none"
            >
              {editorMode === 'image' ? (
                <PaintViewport
                  imageDisplayW={imageDisplayW}
                  imageDisplayH={imageDisplayH}
                  selectedImageSprite={selectedImageSprite}
                  selectedSprites={selectedImageSprites}
                  onFocusSpriteKey={onFocusImageSpriteKey}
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
                  onPointerDown={onImagePointerDown}
                  onPointerMove={onImagePointerMove}
                  onPointerUp={(e) => onImagePointerUp(e)}
                  onPointerCancel={() => {
                    imageSelectionDragRef.current = null;
                    onSetImageSelectionBox(null);
                    if (imageStrokeDirtyRef.current) {
                      onCommitImageEdit();
                    }
                  }}
                  onPointerLeave={() => {
                    onSetHoverImagePixel(null);
                    if (imageStrokeDirtyRef.current) {
                      onCommitImageEdit();
                    }
                  }}
                />
              ) : editorMode === 'atlas' ? (
                <AtlasViewport
                  manifest={atlasManifest}
                  customSprites={customSprites}
                  selectedSpriteKey={selectedImageSpriteKey}
                  selectedSpriteKeys={selectedImageSpriteKeys}
                  showGrid={showGrid}
                  activeTool={activeTool}
                  zoom={zoom}
                  viewportSize={viewportSize}
                  onSelectSprite={onSelectAtlasSprite}
                  onSetSelectedSpriteKeys={onSetSelectedSpriteKeys}
                  onDeleteSprites={onDeleteAtlasSprites}
                  onMoveSpritesBatch={onMoveAtlasSpritesBatch}
                  onStartTouchPan={(clientX, clientY, pointerId) =>
                    onStartTouchPan(clientX, clientY, pointerId, viewportScrollRef.current)
                  }
                />
              ) : editorMode === 'ui' ? (
                <div
                  style={{
                    width: `${uiDisplayW}px`,
                    height: `${uiDisplayH}px`,
                  }}
                  className="flex-none shrink-0 m-auto relative shadow-[0_0_0_2px_#6d4d38]"
                >
                  <UiFlowViewport
                    graph={uiFlow}
                    allScreens={allUiScreens}
                    editGame={editGame}
                    activeTool={activeTool}
                    showGrid={showGrid}
                    snapToGrid={snapUiToGrid}
                    showArrowLabels={showUiArrowLabels}
                    selectedScreenId={selectedUiScreenId}
                    selectedConnectionId={selectedUiConnectionId}
                    pendingConnectSourceId={pendingConnectSourceId}
                    onSelectScreen={onSelectUiScreen}
                    onSelectConnection={onSelectUiConnection}
                    onMoveScreen={onMoveUiScreen}
                    onBeginDragScreen={onBeginDragUiScreen}
                    onDeleteScreen={onDeleteUiScreen}
                    onDeleteConnection={onDeleteUiConnection}
                    onSetPendingConnectSource={onSetPendingConnectSource}
                    onCreateConnection={onCreateUiConnection}
                    onReconnectConnection={onReconnectUiConnection}
                    onBlockedInteraction={onBlockedUiInteraction}
                    onEditScreen={onEditUiScreen}
                    onOpenScreenFile={onOpenUiScreenFile}
                    onStartTouchPan={(clientX, clientY, pointerId, onTap) =>
                      onStartTouchPan(clientX, clientY, pointerId, viewportScrollRef.current, onTap)
                    }
                  />
                </div>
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
                  aria-label="2DMOBA editor canvas"
                  onPointerDown={onCanvasPointerDown}
                  onPointerMove={onCanvasPointerMove}
                  onPointerLeave={onCanvasPointerLeave}
                  onPointerCancel={onCanvasPointerCancel}
                  onPointerUp={onCanvasPointerUp}
                  className={`map-editor-svg w-full h-full block touch-none ${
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
                    worldUnitsPerScreenPx={worldWidth / Math.max(1, displayW)}
                    isBoxSelected={isBoxSelected}
                    onSelectMapObject={onSelectMapObject}
                  />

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
                    onSelectMapObject={onSelectMapObject}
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
          )}
        </div>
      </main>
    </>
  );
};
