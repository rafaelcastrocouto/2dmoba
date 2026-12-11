import React from 'react';
import { AutotileSetDef } from '../../../game/atlas';
import { MapTerrainTileLayerSettings } from '../../../game/constants';

interface TilesLayerOptionsProps {
  activeTileLayerId: string;
  activeLayerName: string;
  activeTerrainSettings: MapTerrainTileLayerSettings;
  autotileSets: AutotileSetDef[];
  onRenameLayer: (layerId: string, name: string) => void;
  onUpdateTerrainSettings: (
    layerId: string,
    updater: (current: MapTerrainTileLayerSettings) => MapTerrainTileLayerSettings
  ) => void;
}

export const TilesLayerOptions: React.FC<TilesLayerOptionsProps> = ({
  activeTileLayerId,
  activeLayerName,
  activeTerrainSettings,
  autotileSets,
  onRenameLayer,
  onUpdateTerrainSettings,
}) => (
  <div className="rpg-well p-1.5 flex flex-col gap-1.5">
    <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1.5">
      <span className="shrink-0">Layer name</span>
      <input
        type="text"
        value={activeLayerName}
        onChange={(e) => onRenameLayer(activeTileLayerId, e.target.value)}
        aria-label="Tile layer name"
        className="rpg-well min-w-0 flex-1 px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
      />
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={activeTerrainSettings.procedural}
        onChange={(event) =>
          onUpdateTerrainSettings(activeTileLayerId, (current) => ({
            ...current,
            procedural: event.target.checked,
          }))
        }
        className="rpg-checkbox"
      />
      Procedural {activeLayerName.toLowerCase()} tiles
    </label>
    <label className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3]">
      <input
        type="checkbox"
        checked={Boolean(activeTerrainSettings.blocksPathfinding)}
        onChange={(event) =>
          onUpdateTerrainSettings(activeTileLayerId, (current) => ({
            ...current,
            blocksPathfinding: event.target.checked,
          }))
        }
        className="rpg-checkbox"
      />
      Block movement &amp; pathfinding
    </label>
    <div className="grid grid-cols-3 gap-1">
      {([
        ['random', 'Random'],
        ['chess', 'Chess'],
        ['autotile', '3×3 Auto'],
      ] as const).map(([pattern, label]) => (
        <button
          key={pattern}
          type="button"
          disabled={!activeTerrainSettings.procedural && pattern !== 'autotile'}
          onClick={() =>
            onUpdateTerrainSettings(activeTileLayerId, (current) => ({
              ...current,
              procedural: pattern === 'autotile' ? true : current.procedural,
              pattern,
              autotileSetId:
                current.autotileSetId ??
                (activeTileLayerId === 'lane' ? 'stone_auto' : 'grass_auto'),
            }))
          }
          aria-pressed={activeTerrainSettings.pattern === pattern}
          className={`rpg-btn px-1 py-0.5 text-[8px] disabled:opacity-45 ${
            activeTerrainSettings.pattern === pattern ? 'rpg-btn-active' : ''
          }`}
        >
          {label}
        </button>
      ))}
    </div>
    {activeTerrainSettings.pattern === 'autotile' && autotileSets.length > 0 && (
      <label className="text-[8px] text-[#d4c3a2] flex items-center justify-between gap-1.5 border-t border-[#3b2d22] pt-1">
        <span className="shrink-0">3×3 Set</span>
        <select
          value={
            activeTerrainSettings.autotileSetId ??
            (activeTileLayerId === 'lane' ? 'stone_auto' : 'grass_auto')
          }
          onChange={(e) =>
            onUpdateTerrainSettings(activeTileLayerId, (current) => ({
              ...current,
              autotileSetId: e.target.value,
            }))
          }
          className="rpg-well min-w-0 flex-1 px-1 py-0.5 text-[8px] text-[#ffe9b3]"
        >
          {autotileSets.map((set) => (
            <option key={set.id} value={set.id}>
              {set.name}
            </option>
          ))}
        </select>
      </label>
    )}
  </div>
);
