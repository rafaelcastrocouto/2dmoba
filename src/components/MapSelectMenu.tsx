import React from 'react';
import { MAP_DATA, WORLD_HEIGHT, WORLD_WIDTH } from '../game/constants';

interface MapSelectMenuProps {
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

export const MapSelectMenu: React.FC<MapSelectMenuProps> = ({
  selectedMapId,
  onSelectMap,
  onBack,
  onContinue,
}) => (
  <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/75 p-4 overflow-y-auto">
    <section data-gamepad-scope="screen" className="rpg-window w-[760px] max-w-[96vw] max-h-[94vh] p-5 flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3">
        <div>
          <h1 className="font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0">CHOOSE A MAP</h1>
          <p className="text-[11px] text-[#c7baaa] mt-1 mb-0">Select a battlefield before choosing your champion.</p>
        </div>
        <button type="button" onClick={onBack} data-gamepad-back="true" className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap">
          Back
        </button>
      </header>

      <button
        type="button"
        onClick={() => onSelectMap(MAP_DATA.id)}
        aria-pressed={selectedMapId === MAP_DATA.id}
        className={`rpg-btn flex flex-col gap-3 p-3 text-left ${selectedMapId === MAP_DATA.id ? 'rpg-btn-active' : ''}`}
      >
        <svg
          viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
          role="img"
          aria-label={`${MAP_DATA.name} map preview`}
          className="rpg-well h-40 sm:h-56 w-full bg-[#4f7328]"
          preserveAspectRatio="xMidYMid meet"
        >
          <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="#4f7328" />
          <path
            d={`M ${MAP_DATA.lane.start.x} ${MAP_DATA.lane.start.y} L ${MAP_DATA.lane.end.x} ${MAP_DATA.lane.end.y}`}
            fill="none"
            stroke="#78694c"
            strokeWidth={MAP_DATA.lane.halfWidth * 2}
          />
          <path
            d={`M ${MAP_DATA.lane.start.x} ${MAP_DATA.lane.start.y} L ${MAP_DATA.lane.end.x} ${MAP_DATA.lane.end.y}`}
            fill="none"
            stroke="#b09a6b"
            strokeWidth={8}
            strokeDasharray="28 18"
          />
          {MAP_DATA.camps.map((camp) => (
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
          {Object.values(MAP_DATA.structures.towers).map((tower) => (
            <rect
              key={`${tower.x}-${tower.y}`}
              x={tower.x - 34}
              y={tower.y - 34}
              width={68}
              height={68}
              fill="#a88c62"
              stroke="#f7d889"
              strokeWidth={6}
            />
          ))}
          {Object.values(MAP_DATA.structures.fountains).map((fountain) => (
            <circle
              key={`${fountain.x}-${fountain.y}`}
              cx={fountain.x}
              cy={fountain.y}
              r={fountain.radius}
              fill="#4b88c9"
              stroke="#d7ecff"
              strokeWidth={8}
            />
          ))}
        </svg>
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="text-[15px] text-[#ffe9b3]">{MAP_DATA.name}</span>
          <span className="text-[10px] text-[#c7baaa] whitespace-nowrap">
            {MAP_DATA.world.tilesX} × {MAP_DATA.world.tilesY}
          </span>
        </span>
        <span className="text-[11px] text-[#c7baaa]">{MAP_DATA.description}</span>
      </button>

      <footer className="flex justify-end">
        <button
          type="button"
          onClick={onContinue}
          disabled={selectedMapId !== MAP_DATA.id}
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
