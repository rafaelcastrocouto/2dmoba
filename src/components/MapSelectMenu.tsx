import React from 'react';
import { Trash2 } from 'lucide-react';
import { InGameMapEntry } from '../game/mapStorage';
import { MapPreviewSvg } from './MapPreviewSvg';

interface MapSelectMenuProps {
  maps: InGameMapEntry[];
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onDeleteCustomMap?: (mapId: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

export const MapSelectMenu: React.FC<MapSelectMenuProps> = ({
  maps,
  selectedMapId,
  onSelectMap,
  onDeleteCustomMap,
  onBack,
  onContinue,
}) => {
  const hasSelectedMap = maps.some((entry) => entry.mapData.id === selectedMapId);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-4 overflow-y-auto">
      <section data-gamepad-scope="screen" className="rpg-window w-[820px] max-w-[96vw] max-h-[94vh] p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3 shrink-0">
          <div>
            <h1 className="font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0">CHOOSE A MAP</h1>
            <p className="text-[11px] text-[#c7baaa] mt-1 mb-0">Select a battlefield before choosing your champion.</p>
          </div>
          <button type="button" onClick={onBack} data-gamepad-back="true" className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap">
            Back
          </button>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1 min-h-0">
          {maps.map(({ mapData, builtIn }) => {
            const isSelected = selectedMapId === mapData.id;

            return (
              <div key={mapData.id} className="relative flex flex-col">
                <button
                  type="button"
                  onClick={() => onSelectMap(mapData.id)}
                  aria-pressed={isSelected}
                  className={`rpg-btn flex flex-col gap-2.5 p-3 text-left w-full h-full ${
                    isSelected ? 'rpg-btn-active' : ''
                  }`}
                >
                  <MapPreviewSvg
                    mapData={mapData}
                    className="rpg-well h-36 sm:h-44 w-full bg-[#4f7328]"
                  />
                  <span className="flex w-full items-baseline justify-between gap-2">
                    <span className="text-[14px] text-[#ffe9b3] truncate">{mapData.name}</span>
                    <span className="text-[9px] text-[#c7baaa] whitespace-nowrap">
                      {builtIn ? `${mapData.world.tilesX} × ${mapData.world.tilesY}` : 'Custom'}
                    </span>
                  </span>
                  <span className="text-[10px] text-[#c7baaa] line-clamp-2">{mapData.description}</span>
                </button>
                {!builtIn && onDeleteCustomMap && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomMap(mapData.id);
                    }}
                    title={`Delete ${mapData.name}`}
                    aria-label={`Delete ${mapData.name}`}
                    className="rpg-btn absolute top-4 right-4 w-7 h-7 flex items-center justify-center"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <footer className="flex justify-end shrink-0">
          <button
            type="button"
            onClick={onContinue}
            disabled={!hasSelectedMap}
            data-gamepad-default="true"
            data-gamepad-start="true"
            className="rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] disabled:opacity-50"
          >
            Choose Champion
          </button>
        </footer>
      </section>
    </div>
  );
};
