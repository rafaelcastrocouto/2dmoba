import React from 'react';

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
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(12,9,16,0.58)_0%,rgba(12,9,16,0.18)_70%)] p-4 overflow-y-auto">
      <section
        data-gamepad-scope="screen"
        className="start-menu-window relative flex flex-col items-center justify-center gap-6 text-center overflow-hidden"
      >
        <div className="start-menu-brand">
          <h1
            className="start-menu-title font-rpg-title animate-logo-float m-0 text-[#fff0c9] tracking-[3px]"
          >
            OLYMPUS
            <br />
            <span className="text-[#e6b85f]">LANE</span>
          </h1>
          <p className="start-menu-tagline text-[11px] tracking-wider text-[#efe2c6] mt-3 mb-0 drop-shadow-[0_2px_2px_rgba(12,9,16,0.95)]">
            Four Champions · Conquer Gold Mines · Shatter the Rival Citadel
          </p>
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
            className="start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap"
          >
            Options
          </button>
        </div>
      </section>
    </div>
  );
};
