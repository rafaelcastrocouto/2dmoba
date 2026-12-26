import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { DEFAULT_MENU_PARTICLE_EMITTER, getParticleTargetKey } from '../app/particles';
import { ResolvedUiTheme } from '../app/keybindings';
import { getSpriteDataUrl } from '../app/sprites';
import { resolveUiElementOverride } from '../app/uiDomRuntime';
import { findDomElementById, UiScreenNodeDef } from '../app/uiFlow';
import { APP_VERSION } from '../app/version';
import { CustomUiElements } from './CustomUiElements';
import { ParticleCanvasOverlay } from './ParticleCanvasOverlay';

interface StartMenuProps {
  screenNode?: UiScreenNodeDef;
  showTitleBanner?: boolean;
  uiTheme?: ResolvedUiTheme;
  onToggleUiTheme?: () => void;
  onNewGame: () => void;
  onLoadGame: () => void;
  onOpenMapEditor: () => void;
  onOpenOptions: () => void;
  onQuickPlay: () => void;
}

const DEFAULT_WYSIWYG_TITLE_CLASS =
  'font-rpg-title text-[36px] tracking-[3px] text-[#ffe9b3] m-0 drop-shadow-[0_3px_2px_rgba(12,9,16,0.95)]';

export const StartMenu: React.FC<StartMenuProps> = ({
  screenNode,
  showTitleBanner = true,
  uiTheme = 'dark',
  onToggleUiTheme,
  onNewGame,
  onLoadGame,
  onOpenMapEditor,
  onOpenOptions,
  onQuickPlay,
}) => {
  const windowEl = resolveUiElementOverride(screenNode, 'el_start_window', {
    className:
      'start-menu-window relative flex flex-col items-center justify-center gap-6 text-center overflow-hidden',
  });
  const githubEl = resolveUiElementOverride(screenNode, 'el_start_github', {
    className: 'rpg-btn p-1.5 inline-flex items-center justify-center',
    spriteKey: 'ui_icon_github',
  });
  const discordEl = resolveUiElementOverride(screenNode, 'el_start_discord', {
    className: 'rpg-btn p-1.5 inline-flex items-center justify-center',
    spriteKey: 'ui_icon_discord',
  });
  const rawTitleDef = screenNode?.elements
    ? findDomElementById(screenNode.elements, 'el_start_title')
    : null;
  const titleEl = resolveUiElementOverride(screenNode, 'el_start_title', {
    className: DEFAULT_WYSIWYG_TITLE_CLASS,
    text: '2DMOBA',
  });
  const useCustomTitleRender =
    Boolean(rawTitleDef) &&
    (titleEl.text !== '2DMOBA' || titleEl.className !== DEFAULT_WYSIWYG_TITLE_CLASS);

  const taglineEl = resolveUiElementOverride(screenNode, 'el_start_tagline', {
    className:
      'start-menu-tagline text-[11px] tracking-wider text-[#efe2c6] mt-3 mb-0 drop-shadow-[0_2px_2px_rgba(12,9,16,0.95)]',
    text: 'Build you own 2D browser game.',
  });
  const newGameBtn = resolveUiElementOverride(screenNode, 'el_start_btn_new_game', {
    className: 'start-menu-action rpg-btn rpg-btn-gold w-full px-6 py-3 text-[13px] whitespace-nowrap',
    text: 'New Game',
    signal: 'new_game_pressed',
    defaultAction: onNewGame,
  });
  const quickPlayBtn = resolveUiElementOverride(screenNode, 'el_start_btn_quick_play', {
    className: 'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
    text: 'Random Game',
    signal: 'quick_play_pressed',
    defaultAction: onQuickPlay,
  });
  const loadGameBtn = resolveUiElementOverride(screenNode, 'el_start_btn_load_game', {
    className: 'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
    text: 'Load Game',
    signal: 'load_game_pressed',
    defaultAction: onLoadGame,
  });
  const mapEditorBtn = resolveUiElementOverride(screenNode, 'el_start_btn_map_editor', {
    className: 'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
    text: 'Editor',
    signal: 'map_editor_pressed',
    defaultAction: onOpenMapEditor,
  });
  const optionsBtn = resolveUiElementOverride(screenNode, 'el_start_btn_options', {
    className: 'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
    text: 'Options',
    signal: 'options_pressed',
    defaultAction: onOpenOptions,
  });

  const githubIconUrl = getSpriteDataUrl(githubEl.spriteKey ?? 'ui_icon_github');
  const discordIconUrl = getSpriteDataUrl(discordEl.spriteKey ?? 'ui_icon_discord');

  const screenEmitter = screenNode?.particleEmitter ?? DEFAULT_MENU_PARTICLE_EMITTER;
  const screenEmitterKey = getParticleTargetKey('uiScreen', screenNode?.id ?? 'start_menu');

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(12,9,16,0.58)_0%,rgba(12,9,16,0.18)_70%)] p-3 sm:p-4 overflow-y-auto">
      <ParticleCanvasOverlay
        config={screenEmitter}
        targetKey={screenEmitterKey}
        prewarm
        className="z-0"
      />
      <section
        data-gamepad-scope="screen"
        className={`${windowEl.className} relative z-10`}
      >
        <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-10 flex items-center gap-2">
          {onToggleUiTheme && (
            <button
              type="button"
              onClick={onToggleUiTheme}
              data-gamepad-focusable="true"
              aria-label={uiTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={uiTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="rpg-btn p-1.5 inline-flex items-center justify-center"
            >
              {uiTheme === 'dark' ? (
                <Sun className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <Moon className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </button>
          )}
          {githubEl.visible && (
            <a
              href="https://github.com/rafaelcastrocouto/2dmoba"
              target="_blank"
              rel="noopener noreferrer"
              data-gamepad-focusable="true"
              aria-label="GitHub repository"
              title="GitHub"
              className={githubEl.className}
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
          )}
          {discordEl.visible && (
            <a
              href="https://discord.gg/a4TwjAR"
              target="_blank"
              rel="noopener noreferrer"
              data-gamepad-focusable="true"
              aria-label="Discord community"
              title="Discord"
              className={discordEl.className}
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
          )}
        </div>

        <div className="start-menu-brand">
          {showTitleBanner && titleEl.visible && (
            <div className="start-menu-logo-banner animate-logo-float">
              {useCustomTitleRender ? (
                <h1 className={titleEl.className}>{titleEl.text}</h1>
              ) : (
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
              )}
            </div>
          )}
          {taglineEl.visible && (
            <p className={taglineEl.className}>
              {taglineEl.text}
            </p>
          )}
        </div>

        {/* Vertical start menu actions */}
        <div className="start-menu-actions flex flex-col items-center justify-center gap-2.5 w-full max-w-[260px]">
          {newGameBtn.visible && (
            <button
              type="button"
              onClick={newGameBtn.onClick}
              data-gamepad-default="true"
              data-gamepad-start="true"
              className={newGameBtn.className}
            >
              {newGameBtn.text}
            </button>
          )}
          {quickPlayBtn.visible && (
            <button
              type="button"
              onClick={quickPlayBtn.onClick}
              className={quickPlayBtn.className}
            >
              {quickPlayBtn.text}
            </button>
          )}
          {loadGameBtn.visible && (
            <button
              type="button"
              onClick={loadGameBtn.onClick}
              className={loadGameBtn.className}
            >
              {loadGameBtn.text}
            </button>
          )}
          {mapEditorBtn.visible && (
            <button
              type="button"
              onClick={mapEditorBtn.onClick}
              className={mapEditorBtn.className}
            >
              {mapEditorBtn.text}
            </button>
          )}
          {optionsBtn.visible && (
            <button
              type="button"
              onClick={optionsBtn.onClick}
              className={optionsBtn.className}
            >
              {optionsBtn.text}
            </button>
          )}
        </div>

        <CustomUiElements screen={screenNode} />
      </section>
      <span
        aria-label={`Version ${APP_VERSION}`}
        className="pointer-events-none select-none fixed bottom-2 right-3 z-10 text-[10px] tracking-wider text-[#efe2c6]/60 drop-shadow-[0_1px_2px_rgba(12,9,16,0.9)]"
      >
        v{APP_VERSION}
      </span>
    </div>
  );
};
