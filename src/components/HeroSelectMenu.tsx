import React from 'react';
import { HERO_CONFIGS } from '../game/constants';
import { formatKeyShort } from '../game/keybindings';
import { getSpriteDataUrl } from '../game/sprites';
import { AbilityKey, Difficulty, HeroId, KeyBindings } from '../game/types';

interface HeroSelectMenuProps {
  selectedHero: HeroId;
  selectedDifficulty: Difficulty;
  keyBindings: KeyBindings;
  isFullscreen: boolean;
  fullscreenError: string;
  onSelectHero: (heroId: HeroId) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onToggleFullscreen: () => void;
  onBackToMapSelect: () => void;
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
  selectedHero,
  selectedDifficulty,
  keyBindings,
  isFullscreen,
  fullscreenError,
  onSelectHero,
  onSelectDifficulty,
  onToggleFullscreen,
  onBackToMapSelect,
  onStartMatch,
}) => {
  const heroes = Object.values(HERO_CONFIGS);
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-4 overflow-y-auto">
      <div
        data-gamepad-scope="screen"
        className="rpg-window hero-select-window p-5 flex flex-col overflow-hidden"
      >
        {/* Sticky Top Header & All Action Buttons */}
        <div className="menu-sticky-header shrink-0 sticky top-0 z-10 border-b-2 border-[#4d3c2b] pb-3.5">
          <div>
            <h1
              className="font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0"
            >
              CHOOSE YOUR CHAMPION
            </h1>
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
              <button
                type="button"
                onClick={onBackToMapSelect}
                data-gamepad-back="true"
                className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
              >
                Back
              </button>
              <button
                type="button"
                onClick={onStartMatch}
                data-gamepad-default="true"
                data-gamepad-start="true"
                className="rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] whitespace-nowrap shrink-0"
              >
                Start Match
              </button>
            </div>
          </div>
          {fullscreenError && (
            <p role="alert" className="m-0 mt-2 text-[9px] text-[#ef9a9a]">
              {fullscreenError}
            </p>
          )}
        </div>

        {/* Scrollable Hero Grid (1 hero per row on narrow screens) */}
        <div className="flex-1 min-h-0 overflow-y-auto pt-4 pr-1">
          <div className="grid grid-cols-4 gap-2 mb-3">
            {heroes.map((cfg) => {
              const portraitSrc = getSpriteDataUrl(cfg.portrait);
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
                    <img
                      src={portraitSrc}
                      alt=""
                      className="pixel-img h-8 w-8"
                    />
                  )}
                  <span className="w-full truncate">{cfg.name}</span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {heroes.map((cfg) => {
              const isSelected = cfg.id === selectedHero;
              const portraitSrc = getSpriteDataUrl(cfg.portrait);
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
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-baseline gap-2">
                        <h3 className="text-[16px] text-[#ffe9b3] m-0">{cfg.name}</h3>
                        <span className="text-[11px] text-[#e4ba67]">{cfg.rangeType}</span>
                      </div>
                      <p className="text-[11px] text-[#b7ab9a] my-1">{cfg.role}</p>
                      <p className="text-[11px] text-[#e4ba67] m-0 font-rpg-num">
                        HP {cfg.baseHp} · AD {cfg.baseAd} · SPD {cfg.moveSpeed} · TRN {cfg.turnRate.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  <div className="rpg-well mt-3 px-2.5 py-2 text-[11px] leading-snug text-[#d6cab7]">
                    <strong className="text-[#fde08a]">{cfg.passiveName}</strong> — {cfg.passiveDescription}
                  </div>

                  <div className="hero-skill-container mt-2.5">
                    <div className="hero-skill-grid">
                      {(['Q', 'W', 'E', 'R'] as AbilityKey[]).map((key) => {
                        const ab = cfg.abilities[key];
                        const iconSrc = getSpriteDataUrl(ab.icon);
                        const keyHint = formatKeyShort(keyBindings[ABILITY_BIND_MAP[key]]);
                        return (
                          <div
                            key={key}
                            className="rpg-well flex gap-2 items-center p-1.5 text-[10px] leading-tight w-full"
                          >
                            {iconSrc && (
                              <img src={iconSrc} alt={ab.name} className="pixel-img w-7 h-7 shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[#fae39c] font-bold mb-0.5 truncate">
                                [{keyHint}] {ab.name}
                              </div>
                              <div className="text-[#c6b99c] hero-skill-desc">{ab.description}</div>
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
