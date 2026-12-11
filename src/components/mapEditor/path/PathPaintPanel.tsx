import React from 'react';
import { Paintbrush } from 'lucide-react';
import { MapEditorLayerSettings } from '../../../game/constants';
import { PaletteItem } from '../types';

interface PathPaintPanelProps {
  layerSettings: MapEditorLayerSettings;
  grassTerrainItems: PaletteItem[];
  stoneTerrainItems: PaletteItem[];
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
  onUpdatePathSettings: (
    updater: (current: MapEditorLayerSettings['path']) => MapEditorLayerSettings['path']
  ) => void;
  onPaint: () => void;
}

export const PathPaintPanel: React.FC<PathPaintPanelProps> = ({
  layerSettings,
  grassTerrainItems,
  stoneTerrainItems,
  renderPaletteButton,
  onUpdatePathSettings,
  onPaint,
}) => (
  <>
    <div className="flex flex-col gap-1.5 border-b border-[#3b2d22] pb-2">
      <label className="flex items-center justify-between gap-2 text-[9px] text-[#ffe9b3]">
        <span>Path width</span>
        <span className="font-rpg-num">{layerSettings.path.width}px</span>
      </label>
      <input
        type="range"
        min="48"
        max="900"
        step="12"
        value={layerSettings.path.width}
        onChange={(event) =>
          onUpdatePathSettings((current) => ({
            ...current,
            width: Number(event.target.value),
          }))
        }
        aria-label="Path width"
        className="w-full accent-[#e6b85f]"
      />
      <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
        <input
          type="checkbox"
          checked={layerSettings.path.procedural}
          onChange={(event) =>
            onUpdatePathSettings((current) => ({
              ...current,
              procedural: event.target.checked,
            }))
          }
          className="rpg-checkbox"
        />
        Procedural path sprites
      </label>
      <div className="grid grid-cols-2 gap-1">
        {(['random', 'chess'] as const).map((pattern) => (
          <button
            key={pattern}
            type="button"
            disabled={!layerSettings.path.procedural}
            onClick={() =>
              onUpdatePathSettings((current) => ({
                ...current,
                pattern,
              }))
            }
            aria-pressed={layerSettings.path.pattern === pattern}
            className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
              layerSettings.path.pattern === pattern ? 'rpg-btn-active' : ''
            }`}
          >
            {pattern}
          </button>
        ))}
      </div>
    </div>
    <div>
      <div className="text-[8px] text-[#b7d68b] tracking-wider mb-1">GRASS</div>
      <div className="grid grid-cols-3 gap-1">{grassTerrainItems.map(renderPaletteButton)}</div>
    </div>
    <div>
      <div className="text-[8px] text-[#d6c29f] tracking-wider mb-1">STONE</div>
      <div className="grid grid-cols-3 gap-1">{stoneTerrainItems.map(renderPaletteButton)}</div>
    </div>
    <button
      type="button"
      onClick={onPaint}
      title="Apply path width and procedural sprites to map tiles"
      className="rpg-btn rpg-btn-gold w-full py-1.5 text-[9px] inline-flex items-center justify-center gap-1.5"
    >
      <Paintbrush size={13} />
      <span>Paint</span>
    </button>
  </>
);
