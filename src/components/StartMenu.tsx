import React, { useEffect, useState } from 'react';
import { getSpriteDataUrl } from '../game/sprites';

interface StartMenuProps {
  onNewGame: () => void;
  onLoadGame: () => void;
  onOpenMapEditor: () => void;
  onOpenOptions: () => void;
  onQuickPlay: () => void;
}

export const StartMenu: React.FC<StartMenuProps> = ({
  onNewGame,
  onLoadGame,
  onOpenMapEditor,
  onOpenOptions,
  onQuickPlay,
}) => {
  const [idleFrame, setIdleFrame] = useState<'_1' | '_idle2'>('_1');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIdleFrame((prev) => (prev === '_1' ? '_idle2' : '_1'));
    }, 450);
    return () => window.clearInterval(timer);
  }, []);

  const heraclesSrc = getSpriteDataUrl(`hero_heracles_blue${idleFrame}`);
  const artemisSrc = getSpriteDataUrl(`hero_artemis_red${idleFrame}`);
  const treeSrc = getSpriteDataUrl('roCypress');
  const dioramaBgSrc = getSpriteDataUrl('ui_diorama_bg');
  const optionsIconSrc = getSpriteDataUrl('ui_icon_controls');

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/75 p-4 overflow-y-auto">
      <section
        data-gamepad-scope="screen"
        className="rpg-window start-menu-window relative flex flex-col items-center justify-center gap-5 text-center overflow-hidden"
      >
        <div className="start-menu-brand">
          <h1
            className="start-menu-title font-rpg-title animate-logo-float m-0 text-[#fff0c9] tracking-[3px]"
          >
            OLYMPUS
            <br />
            <span className="text-[#e6b85f]">LANE</span>
          </h1>
          <p className="start-menu-tagline text-[11px] tracking-wider text-[#d4c3a2] mt-3 mb-0">
            Four Champions · Conquer Gold Mines · Shatter the Rival Citadel
          </p>
        </div>

        {/* Pixel diorama backed by ui_diorama_bg sprite */}
        <div className="start-menu-diorama rpg-well relative w-full max-w-[540px] h-[160px] my-3 overflow-hidden">
          {dioramaBgSrc && (
            <img
              src={dioramaBgSrc}
              alt="Mount Olympus diorama backdrop"
              className="pixel-img absolute inset-0 w-full h-full object-fill"
            />
          )}
          {treeSrc && (
            <>
              <img
                src={treeSrc}
                alt="Olympian cypress"
                className="start-menu-tree pixel-img absolute bottom-9 left-8 h-16 w-auto"
              />
              <img
                src={treeSrc}
                alt="Olympian cypress"
                className="start-menu-tree pixel-img absolute bottom-9 right-8 h-16 w-auto"
              />
            </>
          )}
          {heraclesSrc && (
            <img
              src={heraclesSrc}
              alt="Heracles"
              className="start-menu-hero pixel-img animate-hero-idle absolute bottom-3 left-[22%] w-16 h-[72px]"
            />
          )}
          {artemisSrc && (
            <img
              src={artemisSrc}
              alt="Artemis"
              className="start-menu-hero pixel-img animate-hero-idle absolute bottom-3 right-[22%] w-16 h-[72px]"
              style={{ transform: 'scaleX(-1)', animationDelay: '0.5s' }}
            />
          )}
        </div>

        {/* Vertical start menu actions */}
        <div className="start-menu-actions flex flex-col items-center justify-center gap-2.5 w-full max-w-[260px]">
          <button
            type="button"
            onClick={onNewGame}
            data-gamepad-default="true"
            data-gamepad-start="true"
            className="start-menu-action rpg-btn rpg-btn-gold animate-start-pulse w-full px-6 py-3 text-[13px] whitespace-nowrap"
          >
            New Game
          </button>
          <button
            type="button"
            onClick={onQuickPlay}
            className="start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap"
          >
            Quick Play
          </button>
          <button
            type="button"
            onClick={onLoadGame}
            className="start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap"
          >
            Load Game
          </button>
          <button
            type="button"
            onClick={onOpenMapEditor}
            className="start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap"
          >
            Map Editor
          </button>
          <button
            type="button"
            onClick={onOpenOptions}
            className="start-menu-action rpg-btn inline-flex items-center justify-center gap-1.5 w-full px-5 py-3 text-[12px] whitespace-nowrap"
          >
            {optionsIconSrc && <img src={optionsIconSrc} alt="" className="pixel-img w-4 h-4" />}
            <span>Options</span>
          </button>
        </div>
      </section>
    </div>
  );
};
