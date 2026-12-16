import React from 'react';
import {
  getMapObstacles,
  MapData,
  resolveHeroConfigsFromMapData,
  WORLD_TILES_X,
  WORLD_TILES_Y,
} from '../game/constants';
import { formatKeyShort } from '../game/keybindings';
import { getSpriteDataUrl } from '../game/sprites';
import { AbilityKey, Difficulty, HeroId, KeyBindings } from '../game/types';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { UiScreenNodeDef } from '../game/uiFlow';
import { CustomUiElements } from './CustomUiElements';
import { isBuiltInMapId, MapPreviewSvg } from './MapPreviewSvg';

interface HeroSelectMenuProps {
  screenNode?: UiScreenNodeDef;
  mapData: MapData;
  isEditorTest?: boolean;
  selectedHero: HeroId;
  selectedDifficulty: Difficulty;
  keyBindings: KeyBindings;
  isFullscreen: boolean;
  fullscreenError: string;
  onSelectHero: (heroId: HeroId) => void;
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

const ABILITY_BIND_MAP: Record<AbilityKey, keyof KeyBindings> = {
  Q: 'abilityQ',
  W: 'abilityW',
  E: 'abilityE',
  R: 'abilityR',
};

export const HeroSelectMenu: React.FC<HeroSelectMenuProps> = ({
  screenNode,
  mapData,
  isEditorTest = false,
  selectedHero,
  selectedDifficulty,
  keyBindings,
  isFullscreen,
  fullscreenError,
  onSelectHero,
  onSelectDifficulty,
  onToggleFullscreen,
  onBack,
  onStartMatch,
}) => {
  const windowCtrl = resolveUiElementOverride(screenNode, 'el_hero_window', {
    className: 'rpg-window hero-select-window p-5 flex flex-col overflow-hidden',
  });
  const titleCtrl = resolveUiElementOverride(screenNode, 'el_hero_title', {
    className: 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0',
    text: 'CHOOSE YOUR CHAMPION',
  });
  const backBtnCtrl = resolveUiElementOverride(screenNode, 'el_hero_btn_back', {
    className: 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0',
    text: isEditorTest ? 'Back to Editor' : 'Back',
    signal: 'back_pressed',
    defaultAction: onBack,
  });
  const startBtnCtrl = resolveUiElementOverride(screenNode, 'el_hero_btn_start', {
    className: 'rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] whitespace-nowrap shrink-0',
    text: 'Start Match',
    signal: 'start_match_pressed',
    defaultAction: onStartMatch,
  });
  const heroes = Object.values(resolveHeroConfigsFromMapData(mapData));
  const customSprites = mapData.customSprites ?? {};
  const resolveSpriteUrl = (key: string): string => customSprites[key] ?? getSpriteDataUrl(key);

  const tilesX = mapData.world?.tilesX || mapData.terrain[0]?.length || WORLD_TILES_X;
  const tilesY = mapData.world?.tilesY || mapData.terrain.length || WORLD_TILES_Y;
  const proceduralObjects = mapData.proceduralObjects ?? [];
  const towerCount = Object.values(mapData.buildings.towers).filter((t) => !t.deleted).length;
  const proceduralCampCount = proceduralObjects.filter((obj) =>
    /^creep_(wolf|snake|lion)$/.test(obj.itemId)
  ).length;
  const campCount = mapData.camps.length + proceduralCampCount;
  const goldMineCount =
    mapData.buildings.landmarks.filter((lm) => lm.kind === 'goldMine').length +
    getMapObstacles(mapData).filter((obs) => obs.kind === 'goldMine').length;
  const customSpriteCount = Object.keys(customSprites).length;

  const mapHeroCounts: Record<HeroId, { blue: number; red: number }> = {
    heracles: { blue: 0, red: 0 },
    artemis: { blue: 0, red: 0 },
    hades: { blue: 0, red: 0 },
    dionysus: { blue: 0, red: 0 },
  };
  let totalMapHeroes = 0;
  for (const obj of proceduralObjects) {
    const match = /^hero_(heracles|artemis|hades|dionysus)_(blue|red)_1$/.exec(obj.itemId);
    if (match) {
      mapHeroCounts[match[1] as HeroId][match[2] as 'blue' | 'red']++;
      totalMapHeroes++;
    }
  }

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

        {/* Scrollable Active Map Summary + Hero Grid */}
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
                <span>{towerCount} Towers</span>
                <span>{campCount} Camps</span>
                {goldMineCount > 0 && <span>{goldMineCount} Gold Mines</span>}
                {totalMapHeroes > 0 && (
                  <span className="text-[#93c5fd]">{totalMapHeroes} Map Heroes</span>
                )}
                {customSpriteCount > 0 && (
                  <span className="text-[#fde08a]">{customSpriteCount} Custom Sprites</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 mb-3">
            {heroes.map((cfg) => {
              const portraitSrc = resolveSpriteUrl(cfg.portrait);
              const isSelected = cfg.id === selectedHero;
              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => onSelectHero(cfg.id)}
                  aria-label={`Select ${cfg.name}`}
                  aria-pressed={isSelected}
                  title={cfg.name}
                  className={`rpg-btn flex min-w-0 flex-col items-center gap-1 px-1.5 py-1.5 text-[9px] ${
                    isSelected ? 'rpg-btn-active' : ''
                  }`}
                >
                  {portraitSrc && (
                    <img src={portraitSrc} alt="" className="pixel-img h-8 w-8" />
                  )}
                  <span className="w-full truncate">{cfg.name}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {heroes.map((cfg) => {
              const isSelected = cfg.id === selectedHero;
              const portraitSrc = resolveSpriteUrl(cfg.portrait);
              const customUnitKey = `hero_${cfg.id}_blue_1`;
              const customUnitSrc = customSprites[customUnitKey];
              const placedCounts = mapHeroCounts[cfg.id];
              const hasPlacedOnMap = placedCounts.blue > 0 || placedCounts.red > 0;
              const hasHeroCustomArt =
                Boolean(customSprites[cfg.portrait]) ||
                Boolean(customUnitSrc) ||
                (['Q', 'W', 'E', 'R'] as AbilityKey[]).some((k) =>
                  Boolean(customSprites[cfg.abilities[k].icon])
                );

              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => onSelectHero(cfg.id)}
                  className={`hero-card ${isSelected ? 'selected' : ''}`}
                >
                  <div className="flex gap-3.5 items-center">
                    <div className="rpg-well w-[68px] h-[68px] shrink-0 flex items-center justify-center bg-[#17121d]">
                      {portraitSrc && (
                        <img
                          src={portraitSrc}
                          alt={cfg.name}
                          className="pixel-img w-[60px] h-[60px]"
                        />
                      )}
                    </div>
                    {customUnitSrc && (
                      <div
                        title="Custom hero unit sprite on this map"
                        className="rpg-well w-[46px] h-[52px] shrink-0 flex items-center justify-center bg-[#17121d]"
                      >
                        <img
                          src={customUnitSrc}
                          alt={`${cfg.name} unit sprite`}
                          className="pixel-img max-w-[40px] max-h-[46px] object-contain"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-baseline gap-2">
                        <h3 className="text-[16px] text-[#ffe9b3] m-0 truncate">{cfg.name}</h3>
                        <span className="text-[11px] text-[#e4ba67] shrink-0">
                          {cfg.rangeType}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 my-1">
                        <p className="text-[11px] text-[#b7ab9a] m-0">{cfg.role}</p>
                        {hasHeroCustomArt && (
                          <span className="text-[8px] text-[#fde08a] border border-[#6d4d38] bg-[#17121d] px-1 py-0.5">
                            Custom Art
                          </span>
                        )}
                        {hasPlacedOnMap && (
                          <span className="font-rpg-num text-[8px] text-[#93c5fd] border border-[#4b88c9] bg-[#17121d] px-1 py-0.5">
                            On Map:{' '}
                            {[
                              placedCounts.blue > 0 ? `${placedCounts.blue}B` : '',
                              placedCounts.red > 0 ? `${placedCounts.red}R` : '',
                            ]
                              .filter(Boolean)
                              .join('/')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#e4ba67] m-0 font-rpg-num">
                        HP {cfg.baseHp} · AD {cfg.baseAd} · SPD {cfg.moveSpeed} · TRN{' '}
                        {cfg.turnRate.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  <div className="rpg-well mt-3 px-2.5 py-2 text-[11px] leading-snug text-[#d6cab7]">
                    <strong className="text-[#fde08a]">{cfg.passiveName}</strong> —{' '}
                    {cfg.passiveDescription}
                  </div>

                  <div className="hero-skill-container mt-2.5">
                    <div className="hero-skill-grid">
                      {(['Q', 'W', 'E', 'R'] as AbilityKey[]).map((key) => {
                        const ab = cfg.abilities[key];
                        const iconSrc = resolveSpriteUrl(ab.icon);
                        const keyHint = formatKeyShort(keyBindings[ABILITY_BIND_MAP[key]]);
                        return (
                          <div
                            key={key}
                            className="rpg-well flex gap-2 items-center p-1.5 text-[10px] leading-tight w-full"
                          >
                            {iconSrc && (
                              <img
                                src={iconSrc}
                                alt={ab.name}
                                className="pixel-img w-7 h-7 shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[#fae39c] font-bold mb-0.5 truncate">
                                [{keyHint}] {ab.name}
                              </div>
                              <div className="text-[#c6b99c] hero-skill-desc">
                                {ab.description}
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
