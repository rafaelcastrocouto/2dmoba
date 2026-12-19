import React from 'react';
import {
  getMapObstacles,
  MapData,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../game/constants';
import { getSpriteDataUrl } from '../game/sprites';
import { Difficulty, RtsFactionId } from '../game/types';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { UiScreenNodeDef } from '../game/uiFlow';
import { CustomUiElements } from './CustomUiElements';
import { isBuiltInMapId, MapPreviewSvg } from './MapPreviewSvg';

interface FactionSelectMenuProps {
  screenNode?: UiScreenNodeDef;
  mapData: MapData;
  isEditorTest?: boolean;
  selectedFaction: RtsFactionId;
  selectedDifficulty: Difficulty;
  isFullscreen: boolean;
  fullscreenError: string;
  onSelectFaction: (faction: RtsFactionId) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onToggleFullscreen: () => void;
  onBack: () => void;
  onStartMatch: () => void;
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string }> = [
  { id: 'acolyte', label: 'Acolyte' },
  { id: 'champion', label: 'Champion' },
  { id: 'titan', label: 'Titan' },
];

interface FactionEntryDef {
  id: RtsFactionId;
  name: string;
  role: string;
  styleTag: string;
  portrait: string;
  statsSummary: string;
  bonusName: string;
  bonusDescription: string;
  units: Array<{ key: string; name: string; icon: string; desc: string }>;
}

const FACTIONS: FactionEntryDef[] = [
  {
    id: 'human',
    name: 'Human City',
    role: 'Order & Steel Kingdom',
    styleTag: 'Balanced',
    portrait: 'bld_castle_hall',
    statsSummary: 'GOLD 500 · WOOD 200 · T1 Town Hall · 4 Peasants',
    bonusName: 'Royal Fortification',
    bonusDescription:
      'Lumber Mill upgrades boost wood harvesting and reinforce every friendly structure with Improved Masonry.',
    units: [
      {
        key: '1',
        name: 'Peasant',
        icon: 'unit_peasant',
        desc: 'Harvests gold & lumber, raises Town buildings.',
      },
      {
        key: '2',
        name: 'Pikeman',
        icon: 'unit_pikeman',
        desc: 'Armored front-line halberdier with steady durability.',
      },
      {
        key: '3',
        name: 'Marksman',
        icon: 'unit_marksman',
        desc: 'Long-range crossbowman excelling behind Pikemen.',
      },
      {
        key: '4',
        name: 'Crusader Knight',
        icon: 'unit_crusader',
        desc: 'Heavy mounted knight unlocked at Keep (Tier 2).',
      },
    ],
  },
  {
    id: 'undead',
    name: 'Undead Necropolis',
    role: 'Cursed Legion of Ash',
    styleTag: 'Aggressive',
    portrait: 'bld_necro_hall',
    statsSummary: 'GOLD 500 · WOOD 200 · T1 Necropolis · 4 Acolytes',
    bonusName: 'Dark Dominion',
    bonusDescription:
      'Begins with a Crypt ready to raise Skeletons immediately. Graveyard unlocks Bone Liches & Dread Knights.',
    units: [
      {
        key: '1',
        name: 'Acolyte',
        icon: 'unit_acolyte',
        desc: 'Gathers gold & lumber, raises Necropolis structures.',
      },
      {
        key: '2',
        name: 'Skeleton Warrior',
        icon: 'unit_skeleton',
        desc: 'Relentless undead infantry trained at the Crypt.',
      },
      {
        key: '3',
        name: 'Bone Lich',
        icon: 'unit_lich',
        desc: 'Necromantic caster hurling soul bolts. Needs Graveyard.',
      },
      {
        key: '4',
        name: 'Dread Knight',
        icon: 'unit_dreadknight',
        desc: 'Cursed armored cavalry unlocked at Halls of the Dead.',
      },
    ],
  },
];

export const FactionSelectMenu: React.FC<FactionSelectMenuProps> = ({
  screenNode,
  mapData,
  isEditorTest = false,
  selectedFaction,
  selectedDifficulty,
  isFullscreen,
  fullscreenError,
  onSelectFaction,
  onSelectDifficulty,
  onToggleFullscreen,
  onBack,
  onStartMatch,
}) => {
  const windowCtrl = resolveUiElementOverride(screenNode, 'el_faction_window', {
    className: 'rpg-window hero-select-window p-5 flex flex-col overflow-hidden',
  });
  const titleCtrl = resolveUiElementOverride(screenNode, 'el_faction_title', {
    className: 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0',
    text: 'CHOOSE YOUR FACTION',
  });
  const backBtnCtrl = resolveUiElementOverride(screenNode, 'el_faction_btn_back', {
    className: 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0',
    text: isEditorTest ? 'Back to Editor' : 'Back',
    signal: 'back_pressed',
    defaultAction: onBack,
  });
  const startBtnCtrl = resolveUiElementOverride(screenNode, 'el_faction_btn_start', {
    className: 'rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] whitespace-nowrap shrink-0',
    text: 'Start Match',
    signal: 'start_match_pressed',
    defaultAction: onStartMatch,
  });

  const customSprites = mapData.customSprites ?? {};
  const resolveSpriteUrl = (key: string): string => customSprites[key] ?? getSpriteDataUrl(key);

  const tilesX = mapData.world?.tilesX || mapData.terrain[0]?.length || WORLD_TILES_X;
  const tilesY = mapData.world?.tilesY || mapData.terrain.length || WORLD_TILES_Y;
  const obstacles = getMapObstacles(mapData);
  const goldMineCount =
    mapData.buildings.landmarks.filter((lm) => lm.kind === 'goldMine').length +
    obstacles.filter((obs) => obs.kind === 'goldMine').length;
  const treeCount = obstacles.filter((obs) =>
    /^(roTree|roPine|roCypress)$/.test(obs.kind)
  ).length;
  const mapStatusLabel = isEditorTest
    ? 'Edited Map'
    : isBuiltInMapId(mapData.id)
      ? 'Built-in'
      : 'Custom Map';

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-4 overflow-y-auto">
      <div
        data-gamepad-scope="screen"
        className={windowCtrl.className}
      >
        {/* Sticky Top Header & All Action Buttons */}
        <div className="menu-sticky-header shrink-0 sticky top-0 z-10 border-b-2 border-[#4d3c2b] pb-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            {titleCtrl.visible && <h1 className={titleCtrl.className}>{titleCtrl.text}</h1>}
            <span className="text-[10px] text-[#e4ba67] truncate max-w-full">
              Map: {mapData.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] text-[#c7baaa] mr-0.5">AI:</span>
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDifficulty(d.id)}
                    className={`rpg-btn px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0 ${
                      selectedDifficulty === d.id ? 'rpg-btn-active' : ''
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-pressed={isFullscreen}
                className="hero-select-fullscreen-toggle rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
              >
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              </button>
              {backBtnCtrl.visible && (
                <button
                  type="button"
                  onClick={backBtnCtrl.onClick}
                  data-gamepad-back="true"
                  className={backBtnCtrl.className}
                >
                  {isEditorTest && backBtnCtrl.text === 'Back' ? 'Back to Editor' : backBtnCtrl.text}
                </button>
              )}
              {startBtnCtrl.visible && (
                <button
                  type="button"
                  onClick={startBtnCtrl.onClick}
                  data-gamepad-default="true"
                  data-gamepad-start="true"
                  className={startBtnCtrl.className}
                >
                  {startBtnCtrl.text}
                </button>
              )}
            </div>
          </div>
          <CustomUiElements screen={screenNode} />
          {fullscreenError && (
            <p role="alert" className="m-0 mt-2 text-[9px] text-[#ef9a9a]">
              {fullscreenError}
            </p>
          )}
        </div>

        {/* Scrollable Active Map Summary + Faction Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto pt-4 pr-1">
          <div className="rpg-panel p-2.5 mb-3 flex items-center gap-3">
            <MapPreviewSvg
              mapData={mapData}
              className="rpg-well w-24 h-[72px] sm:w-32 sm:h-20 shrink-0 bg-[#4f7328]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] text-[#ffe9b3] m-0 truncate">{mapData.name}</h2>
                <span className="text-[9px] text-[#e4ba67] border border-[#6d4d38] bg-[#17121d] px-1.5 py-0.5 shrink-0">
                  {mapStatusLabel}
                </span>
              </div>
              <p className="text-[10px] text-[#c7baaa] my-1 line-clamp-2">
                {mapData.description}
              </p>
              <div className="font-rpg-num text-[9px] text-[#d6cab7] flex flex-wrap gap-x-3 gap-y-0.5">
                <span>
                  {tilesX}×{tilesY} Tiles
                </span>
                {goldMineCount > 0 && <span>{goldMineCount} Gold Mines</span>}
                {treeCount > 0 && <span>{treeCount} Trees</span>}
                {mapData.settings?.fogOfWar && (
                  <span className="text-[#93c5fd]">Fog of War</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3">
            {FACTIONS.map((faction) => {
              const portraitSrc = resolveSpriteUrl(faction.portrait);
              const isSelected = faction.id === selectedFaction;
              return (
                <button
                  key={faction.id}
                  type="button"
                  onClick={() => onSelectFaction(faction.id)}
                  aria-label={`Select ${faction.name}`}
                  aria-pressed={isSelected}
                  title={faction.name}
                  className={`rpg-btn flex min-w-0 flex-col items-center gap-1 px-1.5 py-1.5 text-[9px] ${
                    isSelected ? 'rpg-btn-active' : ''
                  }`}
                >
                  {portraitSrc && (
                    <img src={portraitSrc} alt="" className="pixel-img h-8 w-8 object-contain" />
                  )}
                  <span className="w-full truncate">{faction.name}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FACTIONS.map((faction) => {
              const isSelected = faction.id === selectedFaction;
              const portraitSrc = resolveSpriteUrl(faction.portrait);

              return (
                <button
                  key={faction.id}
                  type="button"
                  onClick={() => onSelectFaction(faction.id)}
                  className={`hero-card ${isSelected ? 'selected' : ''}`}
                >
                  <div className="flex gap-3.5 items-center">
                    <div className="rpg-well w-[68px] h-[68px] shrink-0 flex items-center justify-center bg-[#17121d]">
                      {portraitSrc && (
                        <img
                          src={portraitSrc}
                          alt={faction.name}
                          className="pixel-img w-[60px] h-[60px] object-contain"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-baseline gap-2">
                        <h3 className="text-[16px] text-[#ffe9b3] m-0 truncate">{faction.name}</h3>
                        <span className="text-[11px] text-[#e4ba67] shrink-0">
                          {faction.styleTag}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 my-1">
                        <p className="text-[11px] text-[#b7ab9a] m-0">{faction.role}</p>
                      </div>
                      <p className="text-[11px] text-[#e4ba67] m-0 font-rpg-num">
                        {faction.statsSummary}
                      </p>
                    </div>
                  </div>

                  <div className="rpg-well mt-3 px-2.5 py-2 text-[11px] leading-snug text-[#d6cab7]">
                    <strong className="text-[#fde08a]">{faction.bonusName}</strong> —{' '}
                    {faction.bonusDescription}
                  </div>

                  <div className="hero-skill-container mt-2.5">
                    <div className="hero-skill-grid">
                      {faction.units.map((unit) => {
                        const iconSrc = resolveSpriteUrl(unit.icon);
                        return (
                          <div
                            key={unit.key}
                            className="rpg-well flex gap-2 items-center p-1.5 text-[10px] leading-tight w-full"
                          >
                            {iconSrc && (
                              <img
                                src={iconSrc}
                                alt={unit.name}
                                className="pixel-img w-7 h-7 shrink-0 object-contain"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[#fae39c] font-bold mb-0.5 truncate">
                                [{unit.key}] {unit.name}
                              </div>
                              <div className="text-[#c6b99c] hero-skill-desc">
                                {unit.desc}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
