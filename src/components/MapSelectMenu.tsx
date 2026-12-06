import React from 'react';
import { Trash2 } from 'lucide-react';
import { CELL_SIZE, getMapObstacles, WORLD_HEIGHT, WORLD_WIDTH } from '../game/constants';
import { InGameMapEntry } from '../game/mapStorage';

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
            const hasPath = (mapData.editorLayers?.path.sprites.length ?? 1) > 0;
            const mapProps = getMapObstacles(mapData);
            const cellSize = mapData.world?.cellSize || CELL_SIZE;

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
                  <svg
                    viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
                    role="img"
                    aria-label={`${mapData.name} map preview`}
                    className="rpg-well h-36 sm:h-44 w-full bg-[#4f7328]"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="#4f7328" />
                    {mapData.terrain.map((row, r) =>
                      Array.from(row).map((ch, c) =>
                        ch === 'l' ? (
                          <rect
                            key={`t-${r}-${c}`}
                            x={c * cellSize}
                            y={r * cellSize}
                            width={cellSize}
                            height={cellSize}
                            fill="#78694c"
                          />
                        ) : null
                      )
                    )}
                    {hasPath && (
                      <>
                        <path
                          d={`M ${mapData.lane.start.x} ${mapData.lane.start.y} L ${mapData.lane.end.x} ${mapData.lane.end.y}`}
                          fill="none"
                          stroke="#78694c"
                          strokeWidth={mapData.lane.halfWidth * 2}
                        />
                        <path
                          d={`M ${mapData.lane.start.x} ${mapData.lane.start.y} L ${mapData.lane.end.x} ${mapData.lane.end.y}`}
                          fill="none"
                          stroke="#b09a6b"
                          strokeWidth={8}
                          strokeDasharray="28 18"
                        />
                      </>
                    )}
                    {mapProps.map((prop, idx) => (
                      <circle
                        key={`p-${idx}`}
                        cx={prop.x}
                        cy={prop.y}
                        r={Math.max(18, prop.radius)}
                        fill="#2d4c1e"
                      />
                    ))}
                    {mapData.camps.map((camp) => (
                      <circle
                        key={camp.id}
                        cx={camp.x}
                        cy={camp.y}
                        r={camp.kind === 'lion' ? 32 : 22}
                        fill={camp.kind === 'lion' ? '#d97706' : '#a3b478'}
                        stroke="#f1d59a"
                        strokeWidth={5}
                      />
                    ))}
                    {Object.values(mapData.buildings.towers).map((tower, idx) => (
                      <rect
                        key={`tw-${idx}-${tower.x}-${tower.y}`}
                        x={tower.x - 34}
                        y={tower.y - 34}
                        width={68}
                        height={68}
                        fill="#a88c62"
                        stroke="#f7d889"
                        strokeWidth={6}
                      />
                    ))}
                    {Object.values(mapData.buildings.fountains).map((fountain, idx) => (
                      <circle
                        key={`fn-${idx}-${fountain.x}-${fountain.y}`}
                        cx={fountain.x}
                        cy={fountain.y}
                        r={fountain.radius}
                        fill="#4b88c9"
                        stroke="#d7ecff"
                        strokeWidth={8}
                      />
                    ))}
                  </svg>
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
