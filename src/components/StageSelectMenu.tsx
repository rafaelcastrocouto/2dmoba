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
  onSelectStage: (stageId: number) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onBack: () => void;
  onStartStage: () => void;
}

const DEFAULT_GATE_LANDMARK = { x: 604, y: 74 };

function resolveStageSelectConfig(mapData: MapData): {
  bgSpriteKey: string;
  gateLandmark: { x: number; y: number };
  difficulties: Array<{ id: Difficulty; label: string; mult: string }>;
  stages: StageDefinitionMeta[];
  diffHpMult: Record<Difficulty, number>;
  diffGoldBonus: Record<Difficulty, number>;
} {
  const data = (mapData.data ?? {}) as Record<string, unknown>;
  const ss = (data.STAGE_SELECT ?? {}) as Record<string, unknown>;
  const creeps = (data.CREEPS ?? {}) as Record<
    string,
    { sprite?: string; name?: string; hp?: number; armor?: number; isBoss?: boolean }
  >;
  const rawHpMult = (data.DIFF_HP_MULT ?? {}) as Record<string, number>;
  const rawGoldBonus = (data.DIFF_GOLD_BONUS ?? {}) as Record<string, number>;

  const difficulties =
    Array.isArray(ss.difficulties) && ss.difficulties.length > 0
      ? (ss.difficulties as Array<{ id: Difficulty; label: string; mult: string }>)
      : DIFFICULTIES;

  const rawStages = Array.isArray(ss.stages) ? (ss.stages as Array<Record<string, unknown>>) : [];
  const stages: StageDefinitionMeta[] =
    rawStages.length > 0
      ? rawStages.map((s, idx) => {
          const fallback = TD_STAGES[idx] ?? TD_STAGES[0];
          const creepKeys = Array.isArray(s.creepKeys)
            ? (s.creepKeys as Array<{ key: string; isNew?: boolean; isBoss?: boolean }>)
            : [];
          const creepIcons =
            creepKeys.length > 0
              ? creepKeys.map((ck) => {
                  const spec = creeps[ck.key];
                  return {
                    key: spec?.sprite ?? `td_creep_${ck.key}`,
                    name: spec?.name ?? ck.key,
                    hp: typeof spec?.hp === 'number' ? spec.hp : 0,
                    armor: typeof spec?.armor === 'number' ? spec.armor : 0,
                    ...(ck.isNew ? { isNew: true } : {}),
                    ...(ck.isBoss || spec?.isBoss ? { isBoss: true } : {}),
                  };
                })
              : fallback.creepIcons;
          return {
            id: typeof s.id === 'number' ? s.id : fallback.id,
            name: typeof s.name === 'string' ? s.name : fallback.name,
            lanesLabel: typeof s.lanesLabel === 'string' ? s.lanesLabel : fallback.lanesLabel,
            laneCount: typeof s.laneCount === 'number' ? s.laneCount : fallback.laneCount,
            waves: typeof s.waves === 'number' ? s.waves : fallback.waves,
            startingGold: typeof s.startingGold === 'number' ? s.startingGold : fallback.startingGold,
            summary: typeof s.summary === 'string' ? s.summary : fallback.summary,
            creepIcons,
            ...(s.isBoss ? { isBoss: true } : {}),
            x: typeof s.x === 'number' ? s.x : fallback.x,
            y: typeof s.y === 'number' ? s.y : fallback.y,
          };
        })
      : TD_STAGES;

  const rawGate = ss.gateLandmark as { x?: number; y?: number } | undefined;
  return {
    bgSpriteKey: typeof ss.bgSpriteKey === 'string' && ss.bgSpriteKey ? ss.bgSpriteKey : 'td_stage_bg',
    gateLandmark: {
      x: typeof rawGate?.x === 'number' ? rawGate.x : DEFAULT_GATE_LANDMARK.x,
      y: typeof rawGate?.y === 'number' ? rawGate.y : DEFAULT_GATE_LANDMARK.y,
    },
    difficulties,
    stages,
    diffHpMult: {
      acolyte: typeof rawHpMult.acolyte === 'number' ? rawHpMult.acolyte : 0.8,
      champion: typeof rawHpMult.champion === 'number' ? rawHpMult.champion : 1.0,
      titan: typeof rawHpMult.titan === 'number' ? rawHpMult.titan : 1.35,
    },
    diffGoldBonus: {
      acolyte: typeof rawGoldBonus.acolyte === 'number' ? rawGoldBonus.acolyte : 40,
      champion: typeof rawGoldBonus.champion === 'number' ? rawGoldBonus.champion : 0,
      titan: typeof rawGoldBonus.titan === 'number' ? rawGoldBonus.titan : 0,
    },
  };
}

export const StageSelectMenu: React.FC<StageSelectMenuProps> = ({
  screenNode,
  mapData,
  isEditorTest = false,
  selectedStage,
  selectedDifficulty,
  onSelectStage,
  onSelectDifficulty,
  onBack,
  onStartStage,
}) => {
  const [progress, setProgress] = useState<StageProgressMap>(() => loadStageProgress(mapData.id));
  const [confirmReset, setConfirmReset] = useState(false);

  const stageCfg = resolveStageSelectConfig(mapData);
  const stagesList = stageCfg.stages;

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
      if (ev.key >= '1' && ev.key <= String(Math.min(9, stagesList.length))) {
        ev.preventDefault();
        onSelectStage(Number(ev.key));
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        onSelectStage(selectedStage >= stagesList.length ? 1 : selectedStage + 1);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        onSelectStage(selectedStage <= 1 ? stagesList.length : selectedStage - 1);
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
  }, [selectedStage, stagesList.length, confirmReset, onSelectStage, onStartStage, onBack]);

  const activeStage = stagesList.find((s) => s.id === selectedStage) ?? stagesList[0];
  const activeProgress = progress[String(activeStage.id)];
  const totalStars = stagesList.reduce((acc, s) => acc + (progress[String(s.id)]?.bestStars ?? 0), 0);
  const maxStars = stagesList.length * 3;
  const diffHpMult = stageCfg.diffHpMult[selectedDifficulty] ?? 1.0;
  const diffGoldBonus = stageCfg.diffGoldBonus[selectedDifficulty] ?? 0;
  const stageBgUrl = getSpriteDataUrl(stageCfg.bgSpriteKey);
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
    className: 'rpg-btn rpg-btn-gold px-3.5 sm:px-5 py-1.5 text-[11px] whitespace-nowrap shrink-0',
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
              <span className="text-[#fde08a]">Stars {totalStars}/{maxStars}</span>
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
              {stageCfg.difficulties.map((diff) => {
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
              {startBtnCtrl.visible && (
                <button
                  type="button"
                  data-gamepad-default="true"
                  data-gamepad-start="true"
                  onClick={startBtnCtrl.onClick}
                  className={startBtnCtrl.className}
                >
                  {startBtnCtrl.text}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main 2-Column Content: stacked cleanly on mobile so briefing never squishes */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] gap-3 sm:gap-4 overflow-y-auto pr-0.5">
          {/* Pixel-Art Stage-Node Overland Map */}
          <div className="relative shrink-0 rounded-sm border border-[#4d3c2b] bg-[#365f29] overflow-hidden aspect-[330/186] min-h-[210px] sm:min-h-[280px] lg:min-h-[340px] lg:aspect-auto">
            {stageBgUrl && (
              <img
                src={stageBgUrl}
                alt={`${mapData.name} stage map`}
                referrerPolicy="no-referrer"
                className="pixel-img w-full h-full object-cover select-none block"
              />
            )}

            {/* Kingdom Gate Landmark at East End */}
            {gateIconUrl && (
              <img
                src={gateIconUrl}
                alt="Kingdom Gate"
                referrerPolicy="no-referrer"
                className="pixel-img absolute w-12 h-14 pointer-events-none drop-shadow-[0_2px_2px_rgba(12,9,16,0.75)]"
                style={{
                  left: `${(stageCfg.gateLandmark.x / 640) * 100}%`,
                  top: `${(stageCfg.gateLandmark.y / 380) * 100}%`,
                  transform: 'translate(-50%, -60%)',
                }}
              />
            )}

            {/* Clickable Stage Nodes */}
            {stagesList.map((stage) => {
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
                  Stage {activeStage.id} of {stagesList.length}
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
                    {activeStage.startingGold + diffGoldBonus}g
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

            <div className="flex items-center justify-between border-t border-[#4d3c2b] pt-2.5 text-[11px] font-rpg-num tabular-nums">
              <span className="text-[#cbbda4]">Best Record</span>
              <span className="text-[#fde08a]">
                {activeProgress?.cleared
                  ? `${activeProgress.bestStars}/3 Stars${activeProgress.bestDifficulty ? ` · ${activeProgress.bestDifficulty}` : ''}`
                  : 'Not cleared'}
              </span>
            </div>
          </aside>
        </div>
        <CustomUiElements screen={screenNode} />
      </section>
    </div>
  );
};
