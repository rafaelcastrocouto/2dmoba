import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { MapPathScatterSettings } from '../../../game/constants';
import { PaletteItem, UnitTab } from '../types';

interface UnitsScatterControlsProps {
  activePathScatter: MapPathScatterSettings;
  isClosedRegion?: boolean;
  scatteredCount?: number;
  onUpdateSelectedPathScatter: (
    updater: (current: MapPathScatterSettings) => MapPathScatterSettings
  ) => void;
  onReseedScatter?: () => void;
  onStampScatteredUnits?: () => void;
  unitTab: UnitTab;
  onSelectUnitTab: (tab: UnitTab) => void;
  visibleUnitItems: PaletteItem[];
  renderPaletteButton: (item: PaletteItem) => React.ReactNode;
}

export const UnitsScatterControls: React.FC<UnitsScatterControlsProps> = ({
  activePathScatter,
  isClosedRegion = false,
  scatteredCount = 0,
  onUpdateSelectedPathScatter,
  onReseedScatter,
  onStampScatteredUnits,
  unitTab,
  onSelectUnitTab,
  visibleUnitItems,
  renderPaletteButton,
}) => {
  const effectiveAreaMode = activePathScatter.areaMode ?? 'region';
  return (
    <>
      <div className="rpg-well p-1.5 flex flex-col gap-1.5">
        <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3] cursor-pointer">
          <input
            type="checkbox"
            checked={activePathScatter.procedural}
            onChange={(event) =>
              onUpdateSelectedPathScatter((current) => ({
                ...current,
                procedural: event.target.checked,
              }))
            }
            className="rpg-checkbox"
          />
          {isClosedRegion ? 'Scatter objects in region' : 'Scatter objects along path'}
        </label>
        {isClosedRegion && (
          <div className="grid grid-cols-2 gap-1">
            {([
              ['region', 'Inside Region'],
              ['border', 'Along Border'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                disabled={!activePathScatter.procedural}
                onClick={() =>
                  onUpdateSelectedPathScatter((current) => ({
                    ...current,
                    areaMode: mode,
                  }))
                }
                aria-pressed={effectiveAreaMode === mode}
                className={`rpg-btn px-1.5 py-0.5 text-[8px] disabled:opacity-45 ${
                  effectiveAreaMode === mode ? 'rpg-btn-active' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
          <span>Objects to scatter</span>
          <input
            type="number"
            min="0"
            max="100"
            value={activePathScatter.spreadCount}
            disabled={!activePathScatter.procedural}
            onChange={(event) =>
              onUpdateSelectedPathScatter((current) => ({
                ...current,
                spreadCount: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
              }))
            }
            className="rpg-well w-14 px-1 py-0.5 text-right text-[9px] disabled:opacity-45"
          />
        </label>
        <div className="grid grid-cols-2 gap-1">
          {(['random', 'chess'] as const).map((pattern) => (
            <button
              key={pattern}
              type="button"
              disabled={!activePathScatter.procedural}
              onClick={() =>
                onUpdateSelectedPathScatter((current) => ({
                  ...current,
                  pattern,
                }))
              }
              aria-pressed={activePathScatter.pattern === pattern}
              className={`rpg-btn px-1.5 py-0.5 text-[8px] capitalize disabled:opacity-45 ${
                activePathScatter.pattern === pattern ? 'rpg-btn-active' : ''
              }`}
            >
              {pattern}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3] cursor-pointer">
          <input
            type="checkbox"
            checked={activePathScatter.alignToGrid !== false}
            disabled={!activePathScatter.procedural}
            onChange={(event) =>
              onUpdateSelectedPathScatter((current) => ({
                ...current,
                alignToGrid: event.target.checked,
              }))
            }
            className="rpg-checkbox"
          />
          Align to grid
        </label>
        {activePathScatter.procedural && (onReseedScatter || onStampScatteredUnits) && (
          <div className="grid grid-cols-2 gap-1 pt-0.5">
            {onReseedScatter && (
              <button
                type="button"
                onClick={onReseedScatter}
                disabled={activePathScatter.pattern === 'chess'}
                title="Generate a new random scatter layout"
                className="rpg-btn px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 disabled:opacity-45"
              >
                <RefreshCw size={10} />
                <span>Reseed</span>
              </button>
            )}
            {onStampScatteredUnits && (
              <button
                type="button"
                onClick={onStampScatteredUnits}
                disabled={scatteredCount === 0}
                title={
                  isClosedRegion
                    ? 'Stamp scattered objects inside this region as editable placed objects'
                    : 'Stamp scattered objects along this path as editable placed objects'
                }
                className="rpg-btn rpg-btn-gold px-1.5 py-1 text-[8px] inline-flex items-center justify-center gap-1 disabled:opacity-45"
              >
                <Sparkles size={10} />
                <span>Stamp ({scatteredCount})</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1">
        {(['props', 'debris', 'heroes', 'minions', 'neutrals', 'buildings'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onSelectUnitTab(tab)}
            aria-pressed={unitTab === tab}
            className={`rpg-btn px-1 py-1 text-[8px] capitalize truncate ${
              unitTab === tab ? 'rpg-btn-active' : ''
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="rpg-well p-1.5 grid grid-cols-3 gap-1">
        {visibleUnitItems.map(renderPaletteButton)}
      </div>
    </>
  );
};
