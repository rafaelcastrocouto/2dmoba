import React, { useEffect, useState } from 'react';
import { MapData } from '../game/constants';
import { getSpriteDataUrl } from '../game/sprites';
import { clearStageProgress, loadStageProgress, StageProgressMap } from '../game/tdStageStorage';
import { Difficulty } from '../game/types';
import { UiScreenNodeDef } from '../game/uiFlow';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { CustomUiElements } from './CustomUiElements';
import { MapPreviewSvg } from './MapPreviewSvg';

export interface StageDefinitionMeta {
  id: number;
  name: string;
  lanesLabel: string;
  laneCount: number;
  waves: number;
  startingGold: number;
  summary: string;
  creepIcons: Array<{
    key: string;
    name: string;
    hp: number;
    armor: number;
    isNew?: boolean;
    isBoss?: boolean;
  }>;
  isBoss?: boolean;
  /** Normalized SVG coordinates on the 640x380 winding valley map */
  x: number;
  y: number;
}

export const TD_STAGES: StageDefinitionMeta[] = [
  {
    id: 1,
    name: 'Outpost Road',
    lanesLabel: 'Center',
    laneCount: 1,
    waves: 5,
    startingGold: 240,
    summary: 'Hold the main limestone road against early Goblin scouts and Bandit raiders.',
    creepIcons: [
      { key: 'td_creep_goblin', name: 'Goblin Scout', hp: 60, armor: 0, isNew: true },
      { key: 'td_creep_bandit', name: 'Bandit Footman', hp: 125, armor: 2, isNew: true },
    ],
    x: 112,
    y: 286,
  },
  {
    id: 2,
    name: 'Timber Crossing',
    lanesLabel: 'Center, North',
    laneCount: 2,
    waves: 6,
    startingGold: 280,
    summary: 'The northern forest pass opens as heavy Orc Brutes join the column.',
    creepIcons: [
      { key: 'td_creep_goblin', name: 'Goblin Scout', hp: 60, armor: 0 },
      { key: 'td_creep_bandit', name: 'Bandit Footman', hp: 125, armor: 2 },
      { key: 'td_creep_orc', name: 'Orc Brute', hp: 280, armor: 4, isNew: true },
    ],
    x: 208,
    y: 132,
  },
  {
    id: 3,
    name: 'Twin Bridge',
    lanesLabel: 'Center, South',
    laneCount: 2,
    waves: 8,
    startingGold: 320,
    summary: 'Armored Ironclad Knights press from the south. Counter steel with Ice Mage or Cannon.',
    creepIcons: [
      { key: 'td_creep_goblin', name: 'Goblin Scout', hp: 60, armor: 0 },
      { key: 'td_creep_bandit', name: 'Bandit Footman', hp: 125, armor: 2 },
      { key: 'td_creep_orc', name: 'Orc Brute', hp: 280, armor: 4 },
      { key: 'td_creep_knight', name: 'Ironclad Knight', hp: 520, armor: 12, isNew: true },
    ],
    x: 344,
    y: 108,
  },
  {
    id: 4,
    name: 'Three-Way Siege',
    lanesLabel: 'North, Center, South',
    laneCount: 3,
    waves: 9,
    startingGold: 380,
    summary: 'All three valley passes strike together. Overlap ranges at the central bends.',
    creepIcons: [
      { key: 'td_creep_goblin', name: 'Goblin Scout', hp: 60, armor: 0 },
      { key: 'td_creep_bandit', name: 'Bandit Footman', hp: 125, armor: 2 },
      { key: 'td_creep_orc', name: 'Orc Brute', hp: 280, armor: 4 },
      { key: 'td_creep_knight', name: 'Ironclad Knight', hp: 520, armor: 12 },
    ],
    x: 454,
    y: 236,
  },
  {
    id: 5,
    name: "King's Last Stand",
    lanesLabel: 'North, Center, South',
    laneCount: 3,
    waves: 10,
    startingGold: 450,
    summary: 'Colossal Siege Golems march down every lane. Upgrade to Tier 4 specialties to hold the Gate.',
    creepIcons: [
      { key: 'td_creep_goblin', name: 'Goblin Scout', hp: 60, armor: 0 },
      { key: 'td_creep_bandit', name: 'Bandit Footman', hp: 125, armor: 2 },
      { key: 'td_creep_orc', name: 'Orc Brute', hp: 280, armor: 4 },
      { key: 'td_creep_knight', name: 'Ironclad Knight', hp: 520, armor: 12 },
      { key: 'td_creep_golem', name: 'Siege Golem', hp: 1450, armor: 14, isNew: true, isBoss: true },
    ],
    isBoss: true,
    x: 544,
    y: 152,
  },
];

const DIFFICULTIES: Array<{ id: Difficulty; label: string; mult: string }> = [
  { id: 'acolyte', label: 'Acolyte', mult: '0.8x HP' },
  { id: 'champion', label: 'Champion', mult: '1.0x HP' },
  { id: 'titan', label: 'Titan', mult: '1.35x HP' },
];

interface StageSelectMenuProps {
  screenNode?: UiScreenNodeDef;
  mapData: MapData;
  isEditorTest?: boolean;
  selectedStage: number;
  selectedDifficulty: Difficulty;
  isFullscreen: boolean;
  fullscreenError: string;
  onSelectStage: (stageId: number) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onToggleFullscreen: () => void;
  onBack: () => void;
  onStartStage: () => void;
}

const TRAIL_PATH =
  'M 64 316 C 92 310, 102 296, 112 286 C 148 250, 152 178, 208 132 C 254 94, 294 102, 344 108 C 402 116, 408 206, 454 236 C 492 260, 520 212, 544 152 C 562 108, 578 96, 594 92';

export const StageSelectMenu: React.FC<StageSelectMenuProps> = ({
  screenNode,
  mapData,
  isEditorTest = false,
  selectedStage,
  selectedDifficulty,
  isFullscreen,
  fullscreenError,
  onSelectStage,
  onSelectDifficulty,
  onToggleFullscreen,
  onBack,
  onStartStage,
}) => {
  const [progress, setProgress] = useState<StageProgressMap>(() => loadStageProgress(mapData.id));
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setProgress(loadStageProgress(mapData.id));
    setConfirmReset(false);
  }, [mapData.id]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (ev.key >= '1' && ev.key <= '5') {
        ev.preventDefault();
        onSelectStage(Number(ev.key));
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        onSelectStage(selectedStage >= TD_STAGES.length ? 1 : selectedStage + 1);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        onSelectStage(selectedStage <= 1 ? TD_STAGES.length : selectedStage - 1);
      } else if (ev.key === 'Enter' && tag !== 'button') {
        ev.preventDefault();
        onStartStage();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        if (confirmReset) {
          setConfirmReset(false);
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedStage, confirmReset, onSelectStage, onStartStage, onBack]);

  const activeStage = TD_STAGES.find((s) => s.id === selectedStage) ?? TD_STAGES[0];
  const activeProgress = progress[String(activeStage.id)];
  const totalStars = TD_STAGES.reduce((acc, s) => acc + (progress[String(s.id)]?.bestStars ?? 0), 0);
  const diffHpMult = selectedDifficulty === 'acolyte' ? 0.8 : selectedDifficulty === 'titan' ? 1.35 : 1.0;
  const gateIconUrl = getSpriteDataUrl('td_gate_kingdom');
  const goldIconUrl = getSpriteDataUrl('td_ico_gold');

  const handleResetProgress = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setProgress(clearStageProgress(mapData.id));
    setConfirmReset(false);
  };

  const windowCtrl = resolveUiElementOverride(screenNode, 'el_stage_window', {
    className:
      'rpg-window w-full max-w-[1060px] max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-32px)] p-3 sm:p-5 flex flex-col gap-3 sm:gap-4 overflow-hidden',
  });
  const titleCtrl = resolveUiElementOverride(screenNode, 'el_stage_title', {
    className: 'font-rpg-title text-[19px] sm:text-[24px] text-[#fff5db] m-0',
    text: 'Choose Stage',
  });
  const backBtnCtrl = resolveUiElementOverride(screenNode, 'el_stage_btn_back', {
    className: 'rpg-btn px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0',
    text: isEditorTest ? 'Editor' : 'Back',
    signal: 'back_pressed',
    defaultAction: onBack,
  });
  const startBtnCtrl = resolveUiElementOverride(screenNode, 'el_stage_btn_start', {
    className: 'rpg-btn rpg-btn-gold w-full py-2.5 px-4 text-[13px] whitespace-nowrap',
    text: `Start Stage ${activeStage.id}`,
    signal: 'start_match_pressed',
    defaultAction: onStartStage,
  });

  return (
    <div
      data-gamepad-scope="stage-select"
      className="fixed inset-0 z-20 flex items-start sm:items-center justify-center bg-[#0c0910]/45 p-2.5 sm:p-5 overflow-y-auto"
    >
      <section className={windowCtrl.className}>
        {/* Sticky Header */}
        <header className="shrink-0 border-b border-[#4d3c2b] pb-2.5 sm:pb-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            {titleCtrl.visible && <h1 className={titleCtrl.className}>{titleCtrl.text}</h1>}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#cbbda4] font-rpg-num tabular-nums">
              <span>{mapData.name}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#fde08a]">Stars {totalStars}/15</span>
              {totalStars > 0 && (
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className={`rpg-btn px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 ${
                    confirmReset ? 'text-[#fca5a5] border-[#ef4444]' : 'text-[#cbbda4]'
                  }`}
                >
                  {confirmReset ? 'Confirm Reset' : 'Reset Progress'}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[#cbbda4] mr-1">Difficulty:</span>
              {DIFFICULTIES.map((diff) => {
                const isActive = selectedDifficulty === diff.id;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => onSelectDifficulty(diff.id)}
                    title={diff.mult}
                    className={`rpg-btn px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0 ${
                      isActive ? 'rpg-btn-active' : ''
                    }`}
                  >
                    {diff.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="rpg-btn px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0"
                title={fullscreenError || undefined}
              >
                {isFullscreen ? 'Windowed' : 'Fullscreen'}
              </button>
              {backBtnCtrl.visible && (
                <button
                  type="button"
                  data-gamepad-back="true"
                  onClick={backBtnCtrl.onClick}
                  className={backBtnCtrl.className}
                >
                  {backBtnCtrl.text}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main 2-Column Content: stacked cleanly on mobile so briefing never squishes */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] gap-3 sm:gap-4 overflow-y-auto pr-0.5">
          {/* Winding Stage-Node Overland Map */}
          <div className="relative shrink-0 rounded-sm border border-[#4d3c2b] bg-[#365f29] overflow-hidden aspect-[640/380] min-h-[210px] sm:min-h-[280px] lg:min-h-[340px] lg:aspect-auto">
            <svg
              viewBox="0 0 640 380"
              className="w-full h-full block select-none"
              preserveAspectRatio="xMidYMid slice"
              aria-label="Sunlit Kingdom Pass stage map"
            >
              <defs>
                <linearGradient id="tdSkyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6ba3d4" />
                  <stop offset="55%" stopColor="#9ec8e6" />
                  <stop offset="100%" stopColor="#cbe1c8" />
                </linearGradient>
                <linearGradient id="tdValleyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#558d3b" />
                  <stop offset="100%" stopColor="#355c24" />
                </linearGradient>
              </defs>

              {/* Sky */}
              <rect x="0" y="0" width="640" height="84" fill="url(#tdSkyGrad)" />
              {/* Distant hills */}
              <path d="M0,92 Q120,38 250,74 T520,62 L640,80 L640,140 L0,140 Z" fill="#4f7c54" />
              <path d="M0,108 Q160,64 310,92 T640,78 L640,380 L0,380 Z" fill="url(#tdValleyGrad)" />

              {/* Rolling sunlit meadows */}
              <ellipse cx="145" cy="245" rx="140" ry="72" fill="#5e9b41" opacity="0.55" />
              <ellipse cx="420" cy="190" rx="150" ry="78" fill="#63a145" opacity="0.45" />
              <ellipse cx="290" cy="312" rx="170" ry="62" fill="#4a7d33" opacity="0.65" />

              {/* Winding stone valley road */}
              <path
                d={TRAIL_PATH}
                fill="none"
                stroke="#6b5a40"
                strokeWidth="22"
                strokeLinecap="round"
              />
              <path
                d={TRAIL_PATH}
                fill="none"
                stroke="#c9b896"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d={TRAIL_PATH}
                fill="none"
                stroke="#efe2c4"
                strokeWidth="2.5"
                strokeDasharray="10 10"
                strokeLinecap="round"
                opacity="0.7"
              />

              {/* Subtle pine silhouettes */}
              {[
                [46, 178], [76, 198], [164, 214], [258, 196], [288, 224],
                [382, 276], [420, 304], [528, 276], [584, 224], [608, 246],
              ].map(([tx, ty], i) => (
                <g key={i} transform={`translate(${tx},${ty})`}>
                  <rect x="-3" y="4" width="6" height="9" fill="#563820" />
                  <polygon points="0,-24 -14,6 14,6" fill="#274c23" />
                  <polygon points="0,-28 -11,-4 11,-4" fill="#35662d" />
                </g>
              ))}
            </svg>

            {/* Kingdom Gate Landmark at East End */}
            {gateIconUrl && (
              <img
                src={gateIconUrl}
                alt="Kingdom Gate"
                className="pixel-img absolute w-12 h-14 pointer-events-none"
                style={{ left: '91%', top: '12%', transform: 'translate(-50%, -25%)' }}
              />
            )}

            {/* Clickable Stage Nodes */}
            {TD_STAGES.map((stage) => {
              const isSelected = stage.id === selectedStage;
              const entry = progress[String(stage.id)];
              const stars = entry?.bestStars ?? 0;
              return (
                <button
                  key={stage.id}
                  type="button"
                  data-gamepad-default={stage.id === selectedStage ? 'true' : undefined}
                  onClick={() => onSelectStage(stage.id)}
                  className="absolute flex flex-col items-center gap-1 focus-visible:outline-2 focus-visible:outline-[#fde08a] transition-transform duration-150 hover:scale-105 cursor-pointer"
                  style={{
                    left: `${(stage.x / 640) * 100}%`,
                    top: `${(stage.y / 380) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  <span
                    className={`w-9 h-9 text-[13px] sm:w-11 sm:h-11 sm:text-[15px] rounded-full flex items-center justify-center font-rpg-title font-bold border-2 shadow-md transition-colors ${
                      isSelected
                        ? 'bg-[#e4ba67] text-[#1c140e] border-[#fff5db] scale-110'
                        : stage.isBoss
                          ? 'bg-[#8f2923] text-[#fff5db] border-[#e4ba67]'
                          : entry?.cleared
                            ? 'bg-[#2c5e3b] text-[#fff5db] border-[#e4ba67]'
                            : 'bg-[#2c221b] text-[#f5ebd1] border-[#a98b5b]'
                    }`}
                  >
                    {stage.id}
                  </span>
                  <span className="flex items-center gap-0.5 leading-none bg-[#1c140e]/85 px-1 sm:px-1.5 py-0.5 rounded-sm">
                    {[1, 2, 3].map((idx) => (
                      <span
                        key={idx}
                        className={`text-[8.5px] sm:text-[10px] ${
                          idx <= stars ? 'text-[#fde08a]' : 'text-[#5b4d3e]'
                        }`}
                        aria-hidden="true"
                      >
                        ★
                      </span>
                    ))}
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-bold text-[#fff8e6] bg-[#1c140e]/80 px-1 sm:px-1.5 py-0.5 rounded-sm whitespace-nowrap max-w-[92px] sm:max-w-none truncate">
                    {stage.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Stage Briefing Panel */}
          <aside className="rpg-panel shrink-0 lg:shrink lg:min-h-0 p-3.5 sm:p-4 flex flex-col justify-between gap-3 lg:overflow-y-auto">
            <div className="flex flex-col gap-2.5">
              <MapPreviewSvg
                mapData={mapData}
                className="w-full h-[96px] rounded-sm border border-[#4d3c2b] bg-[#1e1712] shrink-0"
              />
              <div>
                <div className="text-[11px] text-[#cbbda4] font-rpg-num tabular-nums">
                  Stage {activeStage.id} of 5
                  {activeStage.isBoss ? ' · Boss Assault' : ''}
                </div>
                <h2 className="font-rpg-title text-[19px] text-[#ffe9b3] m-0 mt-0.5">
                  {activeStage.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#d6c8b2] font-rpg-num tabular-nums mt-1">
                  <span>
                    {activeStage.laneCount} {activeStage.laneCount === 1 ? 'Lane' : 'Lanes'} ({activeStage.lanesLabel})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeStage.waves} Waves</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#fde08a]">
                    {goldIconUrl && (
                      <img src={goldIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />
                    )}
                    {activeStage.startingGold + (selectedDifficulty === 'acolyte' ? 40 : 0)}g
                  </span>
                </div>
              </div>

              <p className="text-[12px] leading-relaxed text-[#e3d7c3] m-0 border-t border-[#4d3c2b] pt-2.5">
                {activeStage.summary}
              </p>

              {/* Enemy Roster */}
              <div className="border-t border-[#4d3c2b] pt-2.5">
                <div className="text-[11px] font-semibold text-[#cbbda4] mb-1.5">
                  Invading Creeps
                </div>
                <div className="flex flex-col gap-1.5">
                  {activeStage.creepIcons.map((c) => {
                    const src = getSpriteDataUrl(c.key);
                    const scaledHp = Math.round(c.hp * diffHpMult);
                    return (
                      <div
                        key={c.key}
                        className="flex items-center justify-between gap-2 text-[11px] text-[#f5ebd1]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="rpg-well w-7 h-7 flex items-center justify-center shrink-0">
                            {src && (
                              <img
                                src={src}
                                alt={c.name}
                                className="pixel-img w-6 h-6 object-contain"
                              />
                            )}
                          </span>
                          <span className="truncate">
                            {c.name}
                            {c.isNew && (
                              <span className="text-[10px] text-[#fde08a] font-rpg-num ml-1.5">
                                New
                              </span>
                            )}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#cbbda4] font-rpg-num tabular-nums whitespace-nowrap shrink-0">
                          {scaledHp} HP{c.armor > 0 ? ` · ${c.armor} ARM` : ''}
                          {c.isBoss ? ' · Boss' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 border-t border-[#4d3c2b] pt-3">
              <div className="flex items-center justify-between text-[11px] font-rpg-num tabular-nums">
                <span className="text-[#cbbda4]">Best Record</span>
                <span className="text-[#fde08a]">
                  {activeProgress?.cleared
                    ? `${activeProgress.bestStars}/3 Stars${activeProgress.bestDifficulty ? ` · ${activeProgress.bestDifficulty}` : ''}`
                    : 'Not cleared'}
                </span>
              </div>
              {startBtnCtrl.visible && (
                <button
                  type="button"
                  onClick={startBtnCtrl.onClick}
                  className={startBtnCtrl.className}
                >
                  {startBtnCtrl.text}
                </button>
              )}
            </div>
          </aside>
        </div>
        <CustomUiElements screen={screenNode} />
      </section>
    </div>
  );
};
