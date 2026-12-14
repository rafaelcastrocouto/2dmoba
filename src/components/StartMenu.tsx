import React from 'react';
import { getSpriteDataUrl } from '../game/sprites';

interface StartMenuProps {
  showTitleBanner?: boolean;
  onNewGame: () => void;
  onLoadGame: () => void;
  onOpenMapEditor: () => void;
  onOpenOptions: () => void;
  onQuickPlay: () => void;
}

export const StartMenu: React.FC<StartMenuProps> = ({
  showTitleBanner = true,
  onNewGame,
  onLoadGame,
  onOpenMapEditor,
  onOpenOptions,
  onQuickPlay,
}) => {
  const githubIconUrl = getSpriteDataUrl('ui_icon_github');
  const discordIconUrl = getSpriteDataUrl('ui_icon_discord');

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(12,9,16,0.58)_0%,rgba(12,9,16,0.18)_70%)] p-4 overflow-y-auto">
      <section
        data-gamepad-scope="screen"
        className="start-menu-window relative flex flex-col items-center justify-center gap-6 text-center overflow-hidden"
      >
        <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-10 flex items-center gap-2">
          <a
            href="https://github.com/rafaelcastrocouto/2dmoba"
            target="_blank"
            rel="noopener noreferrer"
            data-gamepad-focusable="true"
            aria-label="GitHub repository"
            title="GitHub"
            className="rpg-btn p-1.5 inline-flex items-center justify-center"
          >
            {githubIconUrl ? (
              <img
                src={githubIconUrl}
                alt="GitHub"
                className="pixel-img w-4 h-4 sm:w-5 sm:h-5"
              />
            ) : (
              <span className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            )}
          </a>
          <a
            href="https://discord.gg/a4TwjAR"
            target="_blank"
            rel="noopener noreferrer"
            data-gamepad-focusable="true"
            aria-label="Discord community"
            title="Discord"
            className="rpg-btn p-1.5 inline-flex items-center justify-center"
          >
            {discordIconUrl ? (
              <img
                src={discordIconUrl}
                alt="Discord"
                className="pixel-img w-4 h-4 sm:w-5 sm:h-5"
              />
            ) : (
              <span className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            )}
          </a>
        </div>

        <div className="start-menu-brand">
          {showTitleBanner && (
            <div className="start-menu-logo-banner animate-logo-float">
              <h1 className="start-menu-title font-rpg-title m-0 tracking-[3px]" aria-label="2DMOBA">
                <span className="start-menu-title-shadow" aria-hidden="true">
                  2DMOBA
                </span>
                <span className="start-menu-title-gradient" aria-hidden="true">
                  <span className="start-menu-logo-2d">2D</span>
                  <span className="start-menu-logo-moba">MOBA</span>
                </span>
                <span className="start-menu-title-shine" data-text="2DMOBA" aria-hidden="true">
                  2DMOBA
                </span>
              </h1>
            </div>
          )}
          <p className="start-menu-tagline text-[11px] tracking-wider text-[#efe2c6] mt-3 mb-0 drop-shadow-[0_2px_2px_rgba(12,9,16,0.95)]">
            Build you own 2D browser game.
          </p>
        </div>

        {/* Vertical start menu actions */}
        <div className="start-menu-actions flex flex-col items-center justify-center gap-2.5 w-full max-w-[260px]">
          <button
            type="button"
            onClick={onNewGame}
            data-gamepad-default="true"
            data-gamepad-start="true"
            className="start-menu-action rpg-btn rpg-btn-gold w-full px-6 py-3 text-[13px] whitespace-nowrap"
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
