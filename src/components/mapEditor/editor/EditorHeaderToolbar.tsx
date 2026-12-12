import React from 'react';
import {
  Box,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  FolderOpen,
  Grid3X3,
  Image as ImageIcon,
  LayoutDashboard,
  Minus,
  Plus,
  Route,
  Save,
  Scissors,
  Sliders,
  Trees,
  Workflow,
} from 'lucide-react';
import { MapData, MapMirrorAxis } from '../../../game/constants';
import { EditorClipboardData, isClipboardCompatibleWithMode } from '../clipboard';
import { EditorMode, getMirrorAxisLabel, ZOOM_LEVELS } from '../types';

export interface EditorHeaderIcons {
  map: string;
  grid: string;
  mirror: string;
  undo: string;
  redo: string;
  trash: string;
  load: string;
  play: string;
}

interface EditorHeaderToolbarProps {
  icons: EditorHeaderIcons;
  baseMap: MapData;
  worldTilesX: number;
  worldTilesY: number;
  worldWidth: number;
  worldHeight: number;
  editorMode: EditorMode;
  zoomIndex: number;
  zoom: number;
  showGrid: boolean;
  mirrorSymmetry: boolean;
  mirrorAxis: MapMirrorAxis;
  editorClipboard: EditorClipboardData | null;
  canUndo: boolean;
  canRedo: boolean;
  onOpenSettings: () => void;
  onSelectMode: (mode: EditorMode) => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onZoomSelectIndex: (index: number) => void;
  onToggleGrid: () => void;
  onToggleMirror: () => void;
  onOpenInGameMapDialog: () => void;
  onOpenSaveMapDialog: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onTriggerLoad: () => void;
  onExportMap: () => void;
  onTest: () => void;
  onBack: () => void;
}

export const EditorHeaderToolbar: React.FC<EditorHeaderToolbarProps> = ({
  icons,
  baseMap,
  worldTilesX,
  worldTilesY,
  worldWidth,
  worldHeight,
  editorMode,
  zoomIndex,
  zoom,
  showGrid,
  mirrorSymmetry,
  mirrorAxis,
  editorClipboard,
  canUndo,
  canRedo,
  onOpenSettings,
  onSelectMode,
  onZoomOut,
  onZoomIn,
  onZoomSelectIndex,
  onToggleGrid,
  onToggleMirror,
  onOpenInGameMapDialog,
  onOpenSaveMapDialog,
  onCut,
  onCopy,
  onPaste,
  onUndo,
  onRedo,
  onReset,
  onTriggerLoad,
  onExportMap,
  onTest,
  onBack,
}) => (
  <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#4d3c2b] pb-2 shrink-0">
    <div className="flex items-center gap-2 min-w-0">
      {icons.map && <img src={icons.map} alt="" className="pixel-img w-5 h-5 shrink-0" />}
      <div className="min-w-0">
        <h1 className="font-rpg-title text-[13px] sm:text-[16px] text-[#fff5db] m-0 truncate">
          MAP EDITOR
        </h1>
        <button
          type="button"
          onClick={onOpenSettings}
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
      {(
        [
          ['image', 'Image', <ImageIcon size={15} />],
          ['atlas', 'Atlas', <Grid3X3 size={15} />],
          ['tiles', 'Tiles', <Box size={15} />],
          ['paths', 'Path', <Route size={15} />],
          ['objects', 'Object', <Trees size={15} />],
          ['actions', 'Action', <Workflow size={15} />],
          ['ui', 'UI', <LayoutDashboard size={15} />],
          ['script', 'Script', <Code2 size={15} />],
        ] as const
      ).map(([mode, label, icon]) => (
        <button
          key={mode}
          type="button"
          onClick={() => onSelectMode(mode)}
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
          onClick={onZoomOut}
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
            onZoomSelectIndex(closestIndex);
          }}
          aria-label="Zoom percentage"
          title="Zoom percentage"
          className="rpg-well px-1 py-1 font-rpg-num text-[10px] text-[#ffe9b3] w-14 text-center"
        />
        <button
          type="button"
          onClick={onZoomIn}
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
        onClick={onToggleGrid}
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
        onClick={onToggleMirror}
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

    <div role="toolbar" aria-label="Topbar" className="order-2 flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onOpenInGameMapDialog}
        title="Open map from in-game list"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        <FolderOpen size={13} />
        <span>Open map</span>
      </button>
      <button
        type="button"
        onClick={onOpenSaveMapDialog}
        title="Save map to in-game list"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        <Save size={13} />
        <span>Save</span>
      </button>
      <button
        type="button"
        onClick={onCut}
        title="Cut (Ctrl+X)"
        aria-label="Cut"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        <Scissors size={13} />
        <span className="hidden xl:inline">Cut</span>
      </button>
      <button
        type="button"
        onClick={onCopy}
        title="Copy (Ctrl+C)"
        aria-label="Copy"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        <Copy size={13} />
        <span className="hidden xl:inline">Copy</span>
      </button>
      <button
        type="button"
        onClick={onPaste}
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
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo"
        aria-label="Undo"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
      >
        {icons.undo && <img src={icons.undo} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span className="hidden sm:inline">Undo</span>
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        title="Redo"
        aria-label="Redo"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-45"
      >
        {icons.redo && <img src={icons.redo} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span className="hidden sm:inline">Redo</span>
      </button>

      <button
        type="button"
        onClick={onReset}
        title="Reset map edits"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        {icons.trash && <img src={icons.trash} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span className="hidden md:inline">Reset</span>
      </button>

      <button
        type="button"
        onClick={onTriggerLoad}
        title="Load map from JSON map or saved game file"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        {icons.load && <img src={icons.load} alt="" className="pixel-img w-3.5 h-3.5" />}
        <span className="hidden md:inline">Load</span>
      </button>

      <button
        type="button"
        onClick={onExportMap}
        title="Export map JSON file"
        className="rpg-btn px-2 py-1.5 text-[10px] inline-flex items-center gap-1"
      >
        <Download size={13} />
        <span>Export</span>
      </button>

      <button
        type="button"
        onClick={onTest}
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
);
