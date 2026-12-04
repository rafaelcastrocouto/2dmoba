import React from 'react';
import { HERO_CONFIGS } from '../game/constants';
import { formatKeyLabel, formatKeyShort } from '../game/keybindings';
import { getSpriteDataUrl } from '../game/sprites';
import { AbilityKey, Difficulty, HeroId, KeyBindings } from '../game/types';

interface HeroSelectMenuProps {
  selectedHero: HeroId;
  selectedDifficulty: Difficulty;
  keyBindings: KeyBindings;
  onSelectHero: (heroId: HeroId) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onOpenOptions: () => void;
  onBackToStart: () => void;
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
  onSelectHero,
  onSelectDifficulty,
  onOpenOptions,
  onBackToStart,
  onStartMatch,
}) => {
  const heroes = Object.values(HERO_CONFIGS);
  const optionsIconSrc = getSpriteDataUrl('ui_icon_controls');

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/75 p-4 overflow-y-auto">
      <div className="rpg-window w-[960px] max-w-[96vw] max-h-[94vh] p-5 flex flex-col">
        {/* Sticky Top Header & All Action Buttons */}
        <div className="shrink-0 sticky top-0 z-10 border-b-2 border-[#4d3c2b] pb-3.5">
          <div>
            <h1
              className="font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0"
              style={{ textShadow: '3px 3px 0 #120d16' }}
            >
              CHOOSE YOUR CHAMPION
            </h1>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onBackToStart}
                className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
              >
                Back
              </button>
              <button
                type="button"
                onClick={onOpenOptions}
                className="rpg-btn inline-flex items-center gap-1.5 px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
              >
                {optionsIconSrc && (
                  <img src={optionsIconSrc} alt="" className="pixel-img w-3.5 h-3.5" />
                )}
                <span>Options</span>
              </button>

              <div className="flex items-center gap-1.5 flex-wrap pl-1 border-l border-[#4d3c2b]">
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

            <button
              type="button"
              onClick={onStartMatch}
              className="rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] whitespace-nowrap shrink-0"
            >
              Start Match
            </button>
          </div>
        </div>

        {/* Scrollable Hero Grid (1 hero per row on narrow screens) */}
        <div className="flex-1 min-h-0 overflow-y-auto pt-4 pr-1">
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

          <div className="mt-4 pt-3 border-t border-[#4d3c2b] text-center text-[11px] text-[#b5a996]">
            Move: {formatKeyLabel(keyBindings.moveUp)}/{formatKeyLabel(keyBindings.moveLeft)}/
            {formatKeyLabel(keyBindings.moveDown)}/{formatKeyLabel(keyBindings.moveRight)} · Stop:{' '}
            {formatKeyShort(keyBindings.stop)} · Skills:{' '}
            {formatKeyShort(keyBindings.abilityQ)} {formatKeyShort(keyBindings.abilityW)}{' '}
            {formatKeyShort(keyBindings.abilityE)} {formatKeyShort(keyBindings.abilityR)} · Attack:{' '}
            {formatKeyLabel(keyBindings.attackMove)} · Recall: {formatKeyShort(keyBindings.recall)} · Shop:{' '}
            {formatKeyShort(keyBindings.shop)}
          </div>
        </div>
      </div>
    </div>
  );
};
