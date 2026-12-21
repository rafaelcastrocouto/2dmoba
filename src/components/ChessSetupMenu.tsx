import React from 'react';
import type { MapData } from '../game/constants';
import type { ChessColor, ChessDifficulty, ChessMode } from '../game/types';
import type { UiScreenNodeDef } from '../game/uiFlow';
import { CustomUiElements } from './CustomUiElements';

interface ChessSetupMenuProps {
  screenNode?: UiScreenNodeDef | null;
  mapData: MapData;
  isEditorTest: boolean;
  selectedMode: ChessMode;
  selectedDifficulty: ChessDifficulty;
  selectedColor: ChessColor;
  onSelectMode: (mode: ChessMode) => void;
  onSelectDifficulty: (diff: ChessDifficulty) => void;
  onSelectColor: (color: ChessColor) => void;
  onBack: () => void;
  onStartMatch: () => void;
}

const DIFFICULTIES: Array<{ id: ChessDifficulty; label: string; hint: string }> = [
  { id: 'novice', label: 'Novice', hint: 'Casual openings' },
  { id: 'club', label: 'Club', hint: 'Balanced tactics' },
  { id: 'master', label: 'Master', hint: 'Deep search' },
];

export const ChessSetupMenu: React.FC<ChessSetupMenuProps> = ({
  screenNode,
  mapData,
  isEditorTest,
  selectedMode,
  selectedDifficulty,
  selectedColor,
  onSelectMode,
  onSelectDifficulty,
  onSelectColor,
  onBack,
  onStartMatch,
}) => {
  const thumbKey = mapData.thumbSprite;
  const thumbSrc = thumbKey ? mapData.customSprites?.[thumbKey] : undefined;

  return (
    <div
      data-gamepad-scope="chess-setup"
      className="fixed inset-0 z-20 flex items-center justify-center bg-[#140c07]/75 p-3 sm:p-6 overflow-y-auto"
    >
      <section className="relative w-full max-w-[740px] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-lg border-2 border-[#b8893c] bg-[#2a1a11] shadow-[0_24px_64px_rgba(0,0,0,0.68)] p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
        <header className="flex items-start justify-between gap-3 border-b border-[#6e4c2e] pb-3">
          <div className="min-w-0">
            <h1 className="font-rpg-title text-[20px] sm:text-[26px] text-[#f5e7cb] leading-tight m-0">
              {mapData.name || 'Carved Oak Chess'}
            </h1>
            <p className="text-[12px] sm:text-[13px] text-[#cbb391] mt-1 m-0">
              Standard rules · Legal move highlights
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            data-gamepad-back="true"
            className="rpg-btn min-h-[40px] px-3.5 py-2 text-[11px] sm:text-[12px] whitespace-nowrap shrink-0"
          >
            {isEditorTest ? 'Editor' : 'Back'}
          </button>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-[1.05fr_1fr] gap-4 sm:gap-5 items-stretch">
          <div className="relative overflow-hidden rounded border border-[#8f6828]/80 bg-[#1a100a] aspect-[16/10] sm:aspect-auto min-h-[160px] flex items-center justify-center">
            {thumbSrc ? (
              <img
                src={thumbSrc}
                alt={mapData.name || 'Carved Oak Chess'}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="grid grid-cols-4 grid-rows-4 w-full h-full">
                {Array.from({ length: 16 }).map((_, i) => {
                  const r = Math.floor(i / 4);
                  const c = i % 4;
                  return (
                    <div
                      key={i}
                      className={(r + c) % 2 === 0 ? 'bg-[#eadcc2]' : 'bg-[#8c5e3c]'}
                    />
                  );
                })}
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_28px_rgba(20,10,5,0.65)]" />
          </div>

          <div className="flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] uppercase tracking-[0.14em] text-[#d4a44c]">
                  Opponent
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectMode('ai')}
                    data-gamepad-default={selectedMode === 'ai' ? 'true' : undefined}
                    className={`rpg-btn min-h-[44px] px-3 py-2 text-[12px] whitespace-nowrap ${
                      selectedMode === 'ai' ? 'rpg-btn-gold' : ''
                    }`}
                  >
                    vs AI
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectMode('local')}
                    data-gamepad-default={selectedMode === 'local' ? 'true' : undefined}
                    className={`rpg-btn min-h-[44px] px-3 py-2 text-[12px] whitespace-nowrap ${
                      selectedMode === 'local' ? 'rpg-btn-gold' : ''
                    }`}
                  >
                    Local 2-Player
                  </button>
                </div>
              </div>

              {selectedMode === 'ai' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[11px] uppercase tracking-[0.14em] text-[#d4a44c]">
                      Difficulty
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {DIFFICULTIES.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onSelectDifficulty(d.id)}
                          title={d.hint}
                          className={`rpg-btn min-h-[44px] px-2 py-2 text-[12px] whitespace-nowrap ${
                            selectedDifficulty === d.id ? 'rpg-btn-active' : ''
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="text-[11px] uppercase tracking-[0.14em] text-[#d4a44c]">
                      Play As
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectColor('w')}
                        className={`rpg-btn min-h-[44px] px-3 py-2 text-[12px] flex items-center justify-center gap-2 whitespace-nowrap ${
                          selectedColor === 'w' ? 'rpg-btn-active' : ''
                        }`}
                      >
                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-[#f5ebd6] border border-[#2d1c12] shrink-0" />
                        <span>White</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectColor('b')}
                        className={`rpg-btn min-h-[44px] px-3 py-2 text-[12px] flex items-center justify-center gap-2 whitespace-nowrap ${
                          selectedColor === 'b' ? 'rpg-btn-active' : ''
                        }`}
                      >
                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-[#3f2d22] border border-[#d4a44c] shrink-0" />
                        <span>Black</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onStartMatch}
              data-gamepad-start="true"
              className="rpg-btn rpg-btn-gold w-full min-h-[48px] py-3 text-[13px] tracking-wide whitespace-nowrap"
            >
              Start Match
            </button>
          </div>
        </div>

        <CustomUiElements screen={screenNode ?? undefined} />
      </section>
    </div>
  );
};
