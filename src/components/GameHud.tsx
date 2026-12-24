import React, { useRef, useState } from 'react';
import { HERO_CONFIGS, MAX_HERO_ITEMS, SHOP_ITEMS } from '../game/constants';
import { formatKeyLabel, formatKeyShort } from '../game/keybindings';
import { getSpriteDataUrl } from '../game/sprites';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { UiScreenNodeDef } from '../game/uiFlow';
import {
  AbilityConfig,
  AbilityKey,
  GamePhase,
  HeroStatusBadge,
  KeyBindings,
  KillFeedItem,
  ScriptHudCommand,
  ScriptHudControlBox,
  ScriptHudCornerBox,
  ScriptHudMiniGrid,
  ScriptHudState,
} from '../game/types';
import { CustomUiElements } from './CustomUiElements';

export interface HudSnapshot {
  phase: GamePhase;
  matchTime: number;
  hasHero: boolean;
  heroId: keyof typeof HERO_CONFIGS;
  level: number;
  gold: number;
  totalGold: number;
  kills: number;
  deaths: number;
  cs: number;
  towerDamage: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  ad: number;
  armor: number;
  attackSpeed: number;
  items: string[];
  cooldowns: Record<AbilityKey, number>;
  passiveDisplay: string;
  jungleBuffTimer: number;
  recallTimer: number;
  respawnTimer: number;
  buybackCost: number;
  nearShop: boolean;
  canShop: boolean;
  statuses: HeroStatusBadge[];
  killFeed: KillFeedItem[];
  endTitle: string;
  endReason: string;
  scriptHud?: ScriptHudState;
}

interface GameHudProps {
  inGameNode?: UiScreenNodeDef;
  shopDrawerNode?: UiScreenNodeDef;
  buybackBannerNode?: UiScreenNodeDef;
  pauseModalNode?: UiScreenNodeDef;
  gameOverModalNode?: UiScreenNodeDef;
  hud: HudSnapshot;
  shopOpen: boolean;
  topSwapped: boolean;
  bottomSwapped: boolean;
  autoCastE: boolean;
  showFps: boolean;
  fps: number;
  keyBindings: KeyBindings;
  saveNotice: { text: string; isError?: boolean } | null;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onToggleShop: () => void;
  onOpenOptions: () => void;
  onSaveGame: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onChangeHero: () => void;
  onMainMenu: () => void;
  isEditorTest: boolean;
  onBackToEditor: () => void;
  onCastAbility: (key: AbilityKey) => void;
  onAttackCommand: () => void;
  onStopActions: () => void;
  onBuyback: () => void;
  onRecall: () => void;
  onBuyItem: (itemId: string) => void;
  onSellItem: (itemId: string) => void;
  onMinimapClick: (e: React.MouseEvent<HTMLCanvasElement>) => void;
  onMinimapMouseDown?: (e: React.MouseEvent<HTMLCanvasElement>) => void;
  onScriptHudAction?: (actionId: string, payload?: unknown) => void;
  onTouchMove: (vec: { dx: number; dy: number } | null) => void;
  onToggleAutoCastE: () => void;
}

const ABILITY_BIND_MAP: Record<AbilityKey, keyof KeyBindings> = {
  Q: 'abilityQ',
  W: 'abilityW',
  E: 'abilityE',
  R: 'abilityR',
};

export const GameHud: React.FC<GameHudProps> = ({
  inGameNode,
  shopDrawerNode,
  buybackBannerNode,
  pauseModalNode,
  gameOverModalNode,
  hud,
  shopOpen,
  topSwapped,
  bottomSwapped,
  autoCastE,
  showFps,
  fps,
  keyBindings,
  saveNotice,
  minimapRef,
  onToggleShop,
  onOpenOptions,
  onSaveGame,
  onPause,
  onResume,
  onRestart,
  onChangeHero,
  onMainMenu,
  isEditorTest,
  onBackToEditor,
  onCastAbility,
  onAttackCommand,
  onStopActions,
  onBuyback,
  onRecall,
  onBuyItem,
  onSellItem,
  onMinimapClick,
  onMinimapMouseDown,
  onScriptHudAction,
  onTouchMove,
  onToggleAutoCastE,
}) => {
  const [hoveredAbility, setHoveredAbility] = useState<{
    ability: AbilityConfig;
    bindKey: string;
  } | null>(null);
  const [hoveredScriptCmd, setHoveredScriptCmd] = useState<ScriptHudCommand | null>(null);

  const joystickRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const lastTouchActionRef = useRef<Record<string, number>>({});
  const heldControlPointersRef = useRef<Map<string, Set<number>>>(new Map());
  const [heldControlIds, setHeldControlIds] = useState<Record<string, boolean>>({});
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const cfg = HERO_CONFIGS[hud.heroId];
  const maxHeroItems = Math.max(0, Math.min(6, Math.round(cfg?.maxItems ?? MAX_HERO_ITEMS)));
  const portraitSrc = cfg?.portrait ? getSpriteDataUrl(cfg.portrait) : '';
  const heroLabel = cfg?.name ?? hud.scriptHud?.modeTitle ?? 'Commander';
  const goldCoinSrc = getSpriteDataUrl('goldCoin');
  const shopIconSrc = getSpriteDataUrl('ui_icon_shop');
  const pauseIconSrc = getSpriteDataUrl('ui_icon_pause');
  const recallIconSrc = getSpriteDataUrl('ui_icon_recall');
  const attackIconSrc = getSpriteDataUrl('ui_icon_attack');
  const stopIconSrc = getSpriteDataUrl('ui_icon_stop');
  const skillFrameSrc = getSpriteDataUrl('ui_skill_frame');
  const badgeHpSrc = getSpriteDataUrl('ui_badge_hp');
  const badgeMpSrc = getSpriteDataUrl('ui_badge_mp');
  const secondResourceIconKey = hud.scriptHud?.resourceLabels?.secondIcon || 'ico_lumber';
  const thirdResourceIconKey = hud.scriptHud?.resourceLabels?.thirdIcon || 'ico_supply';
  const lumberIconSrc = getSpriteDataUrl(secondResourceIconKey);
  const supplyIconSrc = getSpriteDataUrl(thirdResourceIconKey);
  const selectionIconSrc = hud.scriptHud?.selection?.icon
    ? getSpriteDataUrl(hud.scriptHud.selection.icon)
    : '';

  const recallKeyHint = formatKeyShort(keyBindings.recall);
  const attackKeyHint = formatKeyShort(keyBindings.attackMove);
  const stopKeyHint = formatKeyShort(keyBindings.stop);
  const shopKeyHint = formatKeyShort(keyBindings.shop);

  const mm = Math.floor(hud.matchTime / 60);
  const ss = Math.floor(hud.matchTime % 60);
  const clockStr = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;

  const handleTouchPointerDown = (
    actionId: string,
    action: () => void,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e.pointerType !== 'mouse') {
      e.preventDefault();
      e.stopPropagation();
      setHoveredAbility(null);
      lastTouchActionRef.current[actionId] = performance.now();
      action();
    }
  };

  const handleButtonClick = (actionId: string, action: () => void) => {
    const lastTouch = lastTouchActionRef.current[actionId] || 0;
    if (performance.now() - lastTouch < 500) {
      return;
    }
    action();
  };

  const handleControlPointerDown = (
    btnId: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    let set = heldControlPointersRef.current.get(btnId);
    if (!set) {
      set = new Set<number>();
      heldControlPointersRef.current.set(btnId, set);
    }
    const wasEmpty = set.size === 0;
    set.add(e.pointerId);
    try {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    } catch {
      // ignore synthetic events without active pointer
    }
    if (wasEmpty) {
      setHeldControlIds((prev) => ({ ...prev, [btnId]: true }));
      onScriptHudAction?.('control_down', btnId);
    }
  };

  const releaseControlPointer = (btnId: string, pointerId: number) => {
    const set = heldControlPointersRef.current.get(btnId);
    if (!set || !set.has(pointerId)) return;
    set.delete(pointerId);
    if (set.size === 0) {
      setHeldControlIds((prev) => {
        if (!prev[btnId]) return prev;
        const next = { ...prev };
        delete next[btnId];
        return next;
      });
      onScriptHudAction?.('control_up', btnId);
    }
  };

  const renderMiniGrid = (preview: ScriptHudMiniGrid, cellPx: number) => {
    const spriteSrc = preview.spriteKey ? getSpriteDataUrl(preview.spriteKey) : '';
    const occupied = new Set(preview.cells.map(([cx, cy]) => `${cx},${cy}`));
    return (
      <div
        key={preview.id}
        className={`grid shrink-0 ${preview.dimmed ? 'opacity-45' : ''}`}
        style={{
          gridTemplateColumns: `repeat(${preview.cols}, ${cellPx}px)`,
          gridTemplateRows: `repeat(${preview.rows}, ${cellPx}px)`,
        }}
      >
        {Array.from({ length: preview.rows * preview.cols }).map((_, idx) => {
          const cx = idx % preview.cols;
          const cy = Math.floor(idx / preview.cols);
          const filled = occupied.has(`${cx},${cy}`);
          if (!filled) {
            return <span key={idx} style={{ width: cellPx, height: cellPx }} />;
          }
          if (spriteSrc) {
            return (
              <img
                key={idx}
                src={spriteSrc}
                alt=""
                className="pixel-img block"
                style={{ width: cellPx, height: cellPx }}
              />
            );
          }
          return (
            <span
              key={idx}
              className="block border border-[#1a1218]/80"
              style={{
                width: cellPx,
                height: cellPx,
                backgroundColor: preview.color || '#e4ba67',
              }}
            />
          );
        })}
      </div>
    );
  };

  const activeHudTheme = !hud.hasHero ? hud.scriptHud?.hudTheme : undefined;
  const themedWindowStyle: React.CSSProperties | undefined = activeHudTheme
    ? {
        backgroundColor: activeHudTheme.windowBg,
        border: activeHudTheme.windowBorder
          ? `2px solid ${activeHudTheme.windowBorder}`
          : undefined,
        borderImageSource: 'none',
        borderRadius: activeHudTheme.windowRadius,
        boxShadow: activeHudTheme.windowShadow,
        color: activeHudTheme.textColor,
      }
    : undefined;
  const themedDividerStyle: React.CSSProperties | undefined = activeHudTheme?.dividerColor
    ? { borderColor: activeHudTheme.dividerColor }
    : undefined;
  const themedWellStyle: React.CSSProperties | undefined = activeHudTheme
    ? {
        backgroundColor: activeHudTheme.wellBg,
        border: activeHudTheme.wellBorder
          ? `2px solid ${activeHudTheme.wellBorder}`
          : undefined,
        borderImageSource: 'none',
        borderRadius: activeHudTheme.btnRadius ?? '4px',
      }
    : undefined;
  const getThemedBtnStyle = (
    active?: boolean,
    extra?: React.CSSProperties
  ): React.CSSProperties | undefined => {
    if (!activeHudTheme) return extra;
    return {
      backgroundColor: active
        ? activeHudTheme.btnActiveBg ?? activeHudTheme.btnBg
        : activeHudTheme.btnBg,
      border: active
        ? activeHudTheme.btnActiveBorder
          ? `2px solid ${activeHudTheme.btnActiveBorder}`
          : undefined
        : activeHudTheme.btnBorder
          ? `2px solid ${activeHudTheme.btnBorder}`
          : undefined,
      borderImageSource: 'none',
      borderRadius: activeHudTheme.btnRadius ?? '4px',
      color: active
        ? activeHudTheme.btnActiveText ?? activeHudTheme.textColor
        : activeHudTheme.btnText ?? activeHudTheme.textColor,
      boxShadow: 'none',
      ...extra,
    };
  };

  const renderCornerBox = (box: ScriptHudCornerBox, isPrimary: boolean) => {
    const hasStats = Boolean(box.stats && box.stats.length > 0);
    const hasPreviews = Boolean(box.previews && box.previews.length > 0);
    const hasButtons = Boolean(box.buttons && box.buttons.length > 0);
    const cellPx = hasPreviews && box.previews!.length > 1 ? 12 : 14;
    return (
      <div
        key={box.id}
        data-dark-surface={activeHudTheme ? 'true' : undefined}
        style={themedWindowStyle}
        className="rpg-window pointer-events-auto w-[142px] sm:w-[164px] p-2 flex flex-col gap-1.5 shrink-0"
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {isPrimary && box.headerActions && (
          <div
            style={themedDividerStyle}
            className="flex items-center gap-1 pb-1 border-b border-[#4d3c2b]"
          >
            {hudPauseBtn.visible && (
              <button
                type="button"
                onClick={hudPauseBtn.onClick}
                title="Pause Match (Esc)"
                style={getThemedBtnStyle(false)}
                className="rpg-btn inline-flex items-center justify-center gap-1 px-1.5 py-1 text-[9px] whitespace-nowrap flex-1 min-w-0"
              >
                {pauseIconSrc && <img src={pauseIconSrc} alt="Pause" className="pixel-img w-3 h-3 shrink-0" />}
                <span className="truncate">{hudPauseBtn.text}</span>
              </button>
            )}
            {hud.scriptHud?.topActions?.map((act) => (
              <button
                key={act.id}
                type="button"
                disabled={act.disabled}
                onClick={() => onScriptHudAction?.('top_action', act.id)}
                title={act.title || act.label}
                style={getThemedBtnStyle(Boolean(act.active))}
                className={`rpg-btn inline-flex items-center justify-center px-1.5 py-1 text-[9px] whitespace-nowrap flex-1 min-w-0 ${
                  act.active ? 'rpg-btn-gold' : ''
                }`}
              >
                <span className="truncate">{act.label}</span>
              </button>
            ))}
          </div>
        )}
        {box.title && (
          <div
            style={themedDividerStyle}
            className="flex items-center justify-between gap-1 border-b border-[#4d3c2b] pb-1"
          >
            <span
              style={activeHudTheme?.titleColor ? { color: activeHudTheme.titleColor } : undefined}
              className="font-rpg-title text-[9px] text-[#ffe9b3] truncate"
            >
              {box.title}
            </span>
          </div>
        )}
        {hasButtons && (
          <div className="grid grid-cols-2 gap-1.5">
            {box.buttons!.map((btn) => {
              const isGold = Boolean(btn.active || btn.tone === 'gold');
              return (
                <button
                  key={btn.id}
                  type="button"
                  disabled={btn.disabled}
                  title={btn.title || btn.label}
                  aria-label={btn.title || btn.label}
                  aria-pressed={btn.active || undefined}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') {
                      handleTouchPointerDown(
                        `ctrl_${btn.id}`,
                        () => onScriptHudAction?.('control_tap', btn.id),
                        e
                      );
                    }
                  }}
                  onClick={() =>
                    handleButtonClick(`ctrl_${btn.id}`, () =>
                      onScriptHudAction?.('control_tap', btn.id)
                    )
                  }
                  style={getThemedBtnStyle(
                    isGold,
                    btn.span && btn.span > 1
                      ? { gridColumn: `span ${btn.span} / span ${btn.span}` }
                      : undefined
                  )}
                  className={`rpg-btn touch-none min-h-[28px] px-1.5 py-1 text-[9px] font-rpg-num font-bold whitespace-nowrap flex items-center justify-center ${
                    isGold ? 'rpg-btn-gold' : ''
                  }`}
                >
                  <span className="truncate">{btn.label}</span>
                </button>
              );
            })}
          </div>
        )}
        {hasStats && (
          <div className="flex flex-col gap-1">
            {box.stats!.map((stat) => (
              <div
                key={stat.label}
                style={themedWellStyle}
                className="rpg-well px-1.5 py-0.5 flex items-center justify-between gap-1.5 leading-tight"
              >
                <span
                  style={activeHudTheme?.labelColor ? { color: activeHudTheme.labelColor } : undefined}
                  className="text-[8px] text-[#c7baaa] uppercase truncate"
                >
                  {stat.label}
                </span>
                <span
                  style={activeHudTheme?.valueColor ? { color: activeHudTheme.valueColor } : undefined}
                  className="font-rpg-num text-[10px] text-[#fde08a] font-bold shrink-0"
                >
                  {stat.value}
                </span>
              </div>
            ))}
          </div>
        )}
        {hasPreviews ? (
          <div
            style={themedWellStyle}
            className="rpg-well p-1.5 flex flex-col items-center justify-center gap-2 min-h-[48px]"
          >
            {box.previews!.map((p) => renderMiniGrid(p, cellPx))}
          </div>
        ) : !hasStats && !hasButtons && box.emptyText ? (
          <div
            style={{
              ...themedWellStyle,
              color: activeHudTheme?.labelColor,
            }}
            className="rpg-well p-2 flex items-center justify-center min-h-[48px] text-[9px] text-[#9b8b77]"
          >
            {box.emptyText}
          </div>
        ) : null}
      </div>
    );
  };

  const renderBottomControlBox = (
    box: ScriptHudControlBox,
    side: 'left' | 'right'
  ) => {
    const cornerClass =
      side === 'left'
        ? bottomSwapped
          ? 'hud-corner-bottom-right'
          : 'hud-corner-bottom-left'
        : bottomSwapped
          ? 'hud-corner-bottom-left'
          : 'hud-corner-bottom-right';
    return (
      <div
        data-gamepad-scope={side === 'left' ? 'hud-controls-left' : 'hud-controls-right'}
        data-dark-surface={activeHudTheme ? 'true' : undefined}
        style={themedWindowStyle}
        className={`rpg-window pointer-events-auto absolute p-2 flex flex-col gap-1.5 shrink-0 ${cornerClass}`}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {box.title && (
          <div
            style={{
              ...themedDividerStyle,
              color: activeHudTheme?.labelColor,
            }}
            className="font-rpg-title text-[8px] text-[#c7baaa] border-b border-[#4d3c2b] pb-1 leading-none"
          >
            {box.title}
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          {box.rows.map((row, rowIdx) => (
            <div
              key={`${side}-row-${rowIdx}`}
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${box.cols}, minmax(44px, 1fr))`,
              }}
            >
              {row.map((btn) => {
                const isHeld = Boolean(heldControlIds[btn.id]);
                const isGold = Boolean(btn.active || isHeld || btn.tone === 'gold');
                const toneClass = isGold ? 'rpg-btn-gold' : '';
                const isCompactUtil = row.length >= 2 && btn.label.length > 3;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={btn.disabled}
                    title={btn.title || btn.label}
                    aria-label={btn.title || btn.label}
                    aria-pressed={btn.active || isHeld || undefined}
                    onPointerDown={
                      btn.holdable
                        ? (e) => handleControlPointerDown(btn.id, e)
                        : (e) => {
                            if (e.pointerType !== 'mouse') {
                              handleTouchPointerDown(
                                `ctrl_${btn.id}`,
                                () => onScriptHudAction?.('control_tap', btn.id),
                                e
                              );
                            }
                          }
                    }
                    onPointerUp={
                      btn.holdable
                        ? (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            releaseControlPointer(btn.id, e.pointerId);
                          }
                        : undefined
                    }
                    onPointerCancel={
                      btn.holdable
                        ? (e) => releaseControlPointer(btn.id, e.pointerId)
                        : undefined
                    }
                    onLostPointerCapture={
                      btn.holdable
                        ? (e) => releaseControlPointer(btn.id, e.pointerId)
                        : undefined
                    }
                    onClick={
                      btn.holdable
                        ? undefined
                        : () =>
                            handleButtonClick(`ctrl_${btn.id}`, () =>
                              onScriptHudAction?.('control_tap', btn.id)
                            )
                    }
                    style={getThemedBtnStyle(
                      isGold,
                      btn.span && btn.span > 1
                        ? { gridColumn: `span ${btn.span} / span ${btn.span}` }
                        : undefined
                    )}
                    className={`rpg-btn touch-none relative flex items-center justify-center font-rpg-num font-bold whitespace-nowrap ${
                      isCompactUtil
                        ? 'h-[30px] px-1.5 text-[9px]'
                        : 'min-w-[46px] h-[46px] px-1.5 text-[14px]'
                    } ${toneClass}`}
                  >
                    {btn.hotkey && (
                      <span className="absolute top-0.5 left-1 text-[7px] leading-none opacity-80">
                        {btn.hotkey}
                      </span>
                    )}
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const el = joystickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const scale = el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const baseW = el.offsetWidth > 0 ? el.offsetWidth : rect.width;
    const maxDist = Math.max(18, baseW * 0.32);
    const dx = (clientX - cx) / scale;
    const dy = (clientY - cy) / scale;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxDist);
    const nx = dist > 0.001 ? dx / dist : 0;
    const ny = dist > 0.001 ? dy / dist : 0;
    const kx = nx * clamped;
    const ky = ny * clamped;
    setKnobPos({ x: kx, y: ky });

    const normMag = clamped / maxDist;
    if (normMag < 0.14) {
      onTouchMove(null);
    } else {
      onTouchMove({ dx: nx * normMag, dy: ny * normMag });
    }
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    setKnobPos({ x: 0, y: 0 });
    onTouchMove(null);
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyPointerIdRef.current !== null && joyPointerIdRef.current !== e.pointerId) {
      return;
    }
    joyPointerIdRef.current = e.pointerId;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    resetJoystick();
  };

  const handleJoyLostCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current === e.pointerId) {
      resetJoystick();
    }
  };

  const canBuyback = hud.respawnTimer > 0 && hud.gold >= hud.buybackCost;
  const canAffordShopItem =
    hud.items.length < maxHeroItems &&
    SHOP_ITEMS.some((item) => !hud.items.includes(item.id) && hud.gold >= item.cost);

  const hudPauseBtn = resolveUiElementOverride(inGameNode, 'el_hud_btn_pause', {
    className: 'rpg-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] whitespace-nowrap shrink-0',
    text: 'Pause',
    signal: 'pause_pressed',
    defaultAction: onPause,
  });
  const hudShopBtn = resolveUiElementOverride(inGameNode, 'el_hud_btn_shop', {
    className: `rpg-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] whitespace-nowrap shrink-0 ${
      shopOpen || canAffordShopItem ? 'rpg-btn-gold' : ''
    }`,
    text: `Shop (${shopKeyHint})`,
    signal: 'shop_toggled',
    defaultAction: onToggleShop,
  });

  const buybackTitleCtrl = resolveUiElementOverride(buybackBannerNode, 'el_buyback_title', {
    className: 'font-rpg-title text-[12px] text-[#fca5a5]',
    text: 'FALLEN IN BATTLE',
  });
  const buybackBtnCtrl = resolveUiElementOverride(buybackBannerNode, 'el_buyback_btn', {
    className: 'rpg-btn rpg-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-rpg-num whitespace-nowrap',
    text: `Buyback (${hud.buybackCost}g)`,
    signal: 'buyback_pressed',
    defaultAction: onBuyback,
  });

  const shopTitleCtrl = resolveUiElementOverride(shopDrawerNode, 'el_shop_title', {
    className: 'text-[12px] text-[#ffe9b3] font-bold',
    text: 'Olympian Forge',
  });
  const shopCloseCtrl = resolveUiElementOverride(shopDrawerNode, 'el_shop_btn_close', {
    className: 'rpg-btn px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0',
    text: 'Close',
    signal: 'close_pressed',
    defaultAction: onToggleShop,
  });

  const pauseWindowCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_window', {
    className:
      'rpg-window pause-menu-window w-[420px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] overflow-y-auto p-5 sm:p-6 text-center my-auto',
  });
  const pauseTitleCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_title', {
    className: 'font-rpg-title text-[16px] text-[#ffe9b3] m-0',
    text: 'MATCH PAUSED',
  });
  const pauseResumeCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_btn_resume', {
    className: 'rpg-btn rpg-btn-gold py-2.5 text-[12px]',
    text: 'Resume Match',
    signal: 'resume_pressed',
    defaultAction: onResume,
  });
  const pauseSaveCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_btn_save', {
    className: 'rpg-btn py-2.5 text-[12px]',
    text: 'Save Game',
    signal: 'save_pressed',
    defaultAction: onSaveGame,
  });
  const pauseOptionsCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_btn_options', {
    className: 'rpg-btn py-2.5 text-[12px]',
    text: 'Options',
    signal: 'options_pressed',
    defaultAction: onOpenOptions,
  });
  const pauseRestartCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_btn_restart', {
    className: 'rpg-btn py-2.5 text-[12px]',
    text: 'Restart Match',
    signal: 'restart_pressed',
    defaultAction: onRestart,
  });
  const pauseMenuCtrl = resolveUiElementOverride(pauseModalNode, 'el_pause_btn_menu', {
    className: 'rpg-btn py-2.5 text-[12px]',
    text: 'Main Menu',
    signal: 'main_menu_pressed',
    defaultAction: onMainMenu,
  });

  const gameOverWindowCtrl = resolveUiElementOverride(gameOverModalNode, 'el_gameover_window', {
    className:
      'rpg-window w-[440px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] overflow-y-auto p-5 sm:p-6 text-center my-auto',
  });
  const gameOverTitleCtrl = resolveUiElementOverride(gameOverModalNode, 'el_gameover_title', {
    className: 'font-rpg-title text-[22px] mt-2.5 mb-0 text-[#fff5db]',
    text: hud.endTitle,
  });
  const gameOverReasonCtrl = resolveUiElementOverride(gameOverModalNode, 'el_gameover_reason', {
    className: 'text-[11px] text-[#e4ba67] m-0',
    text: hud.endReason,
  });
  const gameOverAgainCtrl = resolveUiElementOverride(gameOverModalNode, 'el_gameover_btn_again', {
    className: 'rpg-btn rpg-btn-gold flex-1 py-2.5 text-[12px] whitespace-nowrap',
    text: 'Play Again',
    signal: 'play_again_pressed',
    defaultAction: onRestart,
  });
  const gameOverHeroCtrl = resolveUiElementOverride(gameOverModalNode, 'el_gameover_btn_hero', {
    className: 'rpg-btn flex-1 py-2.5 text-[12px] whitespace-nowrap',
    text: 'Change Hero',
    signal: 'change_hero_pressed',
    defaultAction: onChangeHero,
  });
  const gameOverMenuCtrl = resolveUiElementOverride(gameOverModalNode, 'el_gameover_btn_menu', {
    className: 'rpg-btn w-full py-2 text-[11px] whitespace-nowrap',
    text: 'Main Menu',
    signal: 'main_menu_pressed',
    defaultAction: onMainMenu,
  });

  return (
    <>
      {/* Top HUD boxes stay pinned to opposite corners at every viewport size. */}
      <div className="fixed top-0 left-0 right-0 z-10 pointer-events-none">
        {/* TOP STATUS BOX: cornerBoxes stack OR minimal strip OR RTS strip OR MOBA hero panel */}
        {!hud.hasHero && hud.scriptHud?.cornerBoxes?.topLeft && hud.scriptHud.cornerBoxes.topLeft.length > 0 ? (
          <div
            data-gamepad-scope="hud-top"
            className={`absolute flex flex-col gap-1.5 pointer-events-none ${
              topSwapped ? 'hud-corner-top-right' : 'hud-corner-top-left'
            }`}
          >
            {hud.scriptHud.cornerBoxes.topLeft.map((box, idx) =>
              renderCornerBox(box, idx === 0)
            )}
          </div>
        ) : !hud.hasHero && hud.scriptHud?.minimalHud ? (
          <div
            data-gamepad-scope="hud-top"
            className="pointer-events-auto absolute top-2.5 left-1/2 -translate-x-1/2 w-fit max-w-[calc(100vw-20px)] rounded border border-[#b8893c]/85 bg-[#261810]/94 shadow-[0_8px_24px_rgba(0,0,0,0.48)] px-2.5 sm:px-3.5 py-1.5 flex items-center gap-2.5 sm:gap-3.5 whitespace-nowrap overflow-x-auto"
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            {hudPauseBtn.visible && (
              <button
                type="button"
                onClick={hudPauseBtn.onClick}
                title="Pause Match (Esc)"
                className="rpg-btn min-h-[32px] px-2.5 py-1 text-[10px] inline-flex items-center gap-1 shrink-0"
              >
                {pauseIconSrc && <img src={pauseIconSrc} alt="Pause" className="pixel-img w-3 h-3" />}
                <span>{hudPauseBtn.text}</span>
              </button>
            )}
            <div className="flex items-center gap-2 text-[11px] sm:text-[12px] min-w-0">
              {hud.scriptHud.modeTitle && (
                <span className="font-rpg-title text-[11px] text-[#e8c882] shrink-0 hidden sm:inline">
                  {hud.scriptHud.modeTitle}
                </span>
              )}
              {hud.scriptHud.modeTitle && hud.scriptHud.statusText && (
                <span className="text-[#6e4c2e] hidden sm:inline">·</span>
              )}
              {hud.scriptHud.statusText && (
                <span
                  className={`font-rpg-num font-bold shrink-0 ${
                    hud.scriptHud.statusTone === 'warning'
                      ? 'text-[#fca5a5]'
                      : hud.scriptHud.statusTone === 'active'
                        ? 'text-[#fde68a]'
                        : 'text-[#f5ebd6]'
                  }`}
                >
                  {hud.scriptHud.statusText}
                </span>
              )}
            </div>
            {hud.scriptHud.topActions && hud.scriptHud.topActions.length > 0 && (
              <div className="flex items-center gap-1.5 pl-1 border-l border-[#6e4c2e]/70 shrink-0">
                {hud.scriptHud.topActions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={act.disabled}
                    onClick={() => onScriptHudAction?.('top_action', act.id)}
                    title={act.title || act.label}
                    className={`rpg-btn min-h-[32px] px-2.5 py-1 text-[10px] whitespace-nowrap shrink-0 ${
                      act.active ? 'rpg-btn-gold' : ''
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : !hud.hasHero && hud.scriptHud ? (
          <div
            data-gamepad-scope="hud-top"
            className={`rpg-window pointer-events-auto absolute px-3 py-2 flex flex-col gap-1.5 w-[348px] max-w-[calc(100vw-164px)] shrink-0 ${
              topSwapped ? 'hud-corner-top-right' : 'hud-corner-top-left'
            }`}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 whitespace-nowrap border-b border-[#4d3c2b] pb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                {hudPauseBtn.visible && (
                  <button
                    type="button"
                    onClick={hudPauseBtn.onClick}
                    title="Pause Match (Esc)"
                    className={hudPauseBtn.className}
                  >
                    {pauseIconSrc && <img src={pauseIconSrc} alt="Pause" className="pixel-img w-3 h-3" />}
                    <span>{hudPauseBtn.text}</span>
                  </button>
                )}
                {hud.scriptHud.modeTitle && (
                  <span className="font-rpg-title text-[10px] text-[#ffe9b3] truncate">
                    {hud.scriptHud.modeTitle}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {hud.scriptHud.resources?.tierLabel && (
                  <span className="rpg-well px-1.5 py-0.5 text-[9px] text-[#e4ba67] font-rpg-num">
                    {hud.scriptHud.resources.tierLabel}
                  </span>
                )}
                <span className="font-rpg-num text-[10px] text-[#fae39c] font-bold">
                  {clockStr}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-1.5 whitespace-nowrap">
              <div
                className="rpg-well flex-1 px-2 py-1 flex items-center gap-1.5 min-w-0"
                title={hud.scriptHud.resourceLabels?.gold || 'Gold'}
              >
                {goldCoinSrc && <img src={goldCoinSrc} alt={hud.scriptHud.resourceLabels?.gold || 'Gold'} className="pixel-img w-3.5 h-3.5 shrink-0" />}
                <span className="font-rpg-num text-[11px] text-[#fde08a] font-bold">
                  {Math.floor(hud.scriptHud.resources?.gold ?? hud.gold)}
                </span>
              </div>
              <div
                className="rpg-well flex-1 px-2 py-1 flex items-center gap-1.5 min-w-0"
                title={hud.scriptHud.resourceLabels?.second || 'Lumber'}
              >
                {lumberIconSrc ? (
                  <img src={lumberIconSrc} alt={hud.scriptHud.resourceLabels?.second || 'Lumber'} className="pixel-img w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span className="text-[10px] text-[#86efac] font-bold">
                    {(hud.scriptHud.resourceLabels?.second || 'L').slice(0, 1)}
                  </span>
                )}
                <span className="font-rpg-num text-[11px] text-[#86efac] font-bold">
                  {Math.floor(hud.scriptHud.resources?.lumber ?? 0)}
                </span>
              </div>
              <div
                className="rpg-well flex-1 px-2 py-1 flex items-center gap-1.5 min-w-0"
                title={hud.scriptHud.resourceLabels?.third || 'Supply'}
              >
                {supplyIconSrc ? (
                  <img src={supplyIconSrc} alt={hud.scriptHud.resourceLabels?.third || 'Supply'} className="pixel-img w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span className="text-[10px] text-[#93c5fd] font-bold">
                    {(hud.scriptHud.resourceLabels?.third || 'F').slice(0, 1)}
                  </span>
                )}
                <span className="font-rpg-num text-[11px] text-[#f5ebd1] font-bold">
                  {hud.scriptHud.resources?.supplyUsed ?? 0}/{hud.scriptHud.resources?.supplyMax ?? 0}
                </span>
              </div>
              {(hud.scriptHud.idleWorkers ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onScriptHudAction?.('select_idle_worker')}
                  title="Select Idle Worker (Tab)"
                  className="rpg-btn rpg-btn-gold px-2 py-1 text-[10px] font-rpg-num shrink-0"
                >
                  Idle {hud.scriptHud.idleWorkers}
                </button>
              )}
            </div>

            {hud.scriptHud.topActions && hud.scriptHud.topActions.length > 0 && (
              <div className="flex items-center gap-1.5 pt-0.5 border-t border-[#4d3c2b]/70">
                {hud.scriptHud.topActions.map((act) => {
                  const actIcon = act.icon ? getSpriteDataUrl(act.icon) : '';
                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={act.disabled}
                      onClick={() => onScriptHudAction?.('top_action', act.id)}
                      title={act.title || act.label}
                      className={`rpg-btn inline-flex items-center justify-center gap-1 px-2 py-1 text-[10px] font-rpg-num whitespace-nowrap flex-1 min-w-0 ${
                        act.active ? 'rpg-btn-gold' : ''
                      }`}
                    >
                      {actIcon && <img src={actIcon} alt="" className="pixel-img w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">
                        {act.hotkey ? `[${act.hotkey}] ` : ''}
                        {act.label}
                      </span>
                      {act.badge && (
                        <span className="text-[#86efac] font-bold shrink-0">{act.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        <div
          className={`rpg-window hud-status-box pointer-events-auto absolute h-[124px] px-2.5 py-2 flex items-center gap-2.5 shrink-0 ${
            topSwapped ? 'hud-corner-top-right' : 'hud-corner-top-left'
          }`}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          {/* Left Column: Larger Hero Portrait + Gold Count directly below it */}
          <div className="flex flex-col items-center justify-between h-full shrink-0">
            <div className="rpg-panel hud-portrait-box w-[72px] h-[72px] flex items-center justify-center relative">
              {portraitSrc && (
                <img
                  src={portraitSrc}
                  alt={heroLabel}
                  className="pixel-img hud-portrait-img w-[60px] h-[60px]"
                />
              )}
              <span className="font-rpg-num absolute -bottom-1 -right-1 bg-[#1a1218] border border-[#d5b470] text-[#fde08a] text-[9px] px-1 leading-tight">
                Lv{hud.level}
              </span>
            </div>
            <div className="hud-gold-count flex items-center gap-1 text-[9px] text-[#fde08a] font-rpg-num font-bold whitespace-nowrap leading-none">
              {goldCoinSrc && <img src={goldCoinSrc} alt="Gold" className="pixel-img w-3.5 h-3.5" />}
              <span className="hud-gold-value">{Math.floor(hud.gold)}g</span>
            </div>
          </div>

          {/* Right Column: Row 1 [Pause, Shop, Timer & KS] + Row 2 [HP & MP Bars] */}
          <div className="hud-status-right flex flex-col justify-between h-full min-w-[238px]">
            <div className="flex items-center justify-between gap-1.5 whitespace-nowrap">
              <div className="flex items-center gap-1.5">
                {hudPauseBtn.visible && (
                  <button
                    type="button"
                    onClick={hudPauseBtn.onClick}
                    title="Pause Match (Esc)"
                    className={hudPauseBtn.className}
                  >
                    {pauseIconSrc && <img src={pauseIconSrc} alt="Pause" className="pixel-img w-3 h-3" />}
                    <span className="hud-status-btn-label">{hudPauseBtn.text}</span>
                  </button>
                )}

                {hudShopBtn.visible && (
                  <button
                    type="button"
                    onClick={hudShopBtn.onClick}
                    title={`Open Shop (${formatKeyLabel(keyBindings.shop)})`}
                    className={hudShopBtn.className}
                  >
                    {shopIconSrc && <img src={shopIconSrc} alt="Shop" className="pixel-img w-3 h-3" />}
                    <span className="hud-status-btn-label">{hudShopBtn.text}</span>
                  </button>
                )}
              </div>

              <div className="hud-status-summary leading-tight pl-1.5 border-l border-[#5e3f2b] text-right shrink-0">
                <div className="hud-clock font-rpg-num text-[9px] text-[#fae39c] font-bold leading-none">
                  {clockStr}
                </div>
                <div className="hud-status-stats font-rpg-num text-[10px] text-[#d6cab7] whitespace-nowrap mt-0.5 leading-none">
                  {hud.kills}/{hud.deaths} · {hud.cs}CS
                </div>
              </div>
            </div>

            {/* HP & Mana Bars */}
            <div className="flex flex-col gap-1.5 pl-1">
              <div className="relative flex items-center">
                {badgeHpSrc && (
                  <img
                    src={badgeHpSrc}
                    alt="HP"
                    className="pixel-img hud-hp-badge w-5 h-5 relative z-10 -ml-1 -mr-1.5 shrink-0"
                  />
                )}
                <div className="rpg-bar-track hud-hp-track relative h-[22px] flex-1 pl-1.5">
                  <div
                    className="hud-bar-hp h-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%`,
                    }}
                  />
                  <div className="font-rpg-num hud-bar-text absolute inset-0 flex items-center justify-center text-[10px] text-[#f5ebd1]">
                    HP {Math.round(hud.hp)}/{Math.round(hud.maxHp)}
                  </div>
                </div>
              </div>

              <div className="relative flex items-center">
                {badgeMpSrc && (
                  <img
                    src={badgeMpSrc}
                    alt="MP"
                    className="pixel-img hud-hp-badge w-5 h-5 relative z-10 -ml-1 -mr-1.5 shrink-0"
                  />
                )}
                <div className="rpg-bar-track hud-mp-track relative h-[20px] flex-1 pl-1.5">
                  <div
                    className="hud-bar-mp h-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100))}%`,
                    }}
                  />
                  <div className="font-rpg-num hud-bar-text absolute inset-0 flex items-center justify-center text-[10px] text-[#f5ebd1]">
                    MP {Math.round(hud.mana)}/{Math.round(hud.maxMana)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* MINIMAP BOX OR SCRIPT TOP-RIGHT CORNER BOXES */}
        {!hud.hasHero && hud.scriptHud?.cornerBoxes?.topRight && hud.scriptHud.cornerBoxes.topRight.length > 0 ? (
          <div
            data-gamepad-scope="hud-top-right"
            className={`absolute flex flex-col items-end gap-1.5 pointer-events-none ${
              topSwapped ? 'hud-corner-top-left' : 'hud-corner-top-right'
            }`}
          >
            {hud.scriptHud.cornerBoxes.topRight.map((box, idx) =>
              renderCornerBox(box, idx === 0)
            )}
            {showFps && (
              <div className="hud-fps font-rpg-num text-[9px] text-[#fde08a] px-1">
                {fps} FPS
              </div>
            )}
          </div>
        ) : !hud.scriptHud?.hideMinimap && (
          <div
            className={`hud-minimap-wrapper absolute flex flex-col items-center ${
              topSwapped ? 'hud-corner-top-left' : 'hud-corner-top-right'
            }`}
          >
            <div
              className="rpg-window hud-minimap-box pointer-events-auto h-[124px] p-1 flex items-center justify-center shrink-0"
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <canvas
                ref={minimapRef}
                width={192}
                height={141}
                onMouseDown={onMinimapMouseDown}
                onClick={onMinimapMouseDown ? undefined : onMinimapClick}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                title={
                  hud.hasHero
                    ? 'Left-click or drag to move camera · Right-click to move hero'
                    : 'Left-click or drag to move camera · Right-click command'
                }
                className="hud-minimap-canvas block w-[136px] h-[100px] cursor-crosshair bg-[#2f5729]"
              />
            </div>
            {showFps && (
              <div className="hud-fps font-rpg-num text-[9px] text-[#fde08a]">
                {fps} FPS
              </div>
            )}
          </div>
        )}
      </div>

      {/* Independent Centered Top Logs Overlay */}
      {hud.killFeed.length > 0 && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-15 flex flex-col items-center gap-1 pointer-events-none max-w-[min(300px,calc(100vw-24px))]">
          {hud.killFeed.map((k) => (
            <div
              key={k.id}
              className="rpg-window match-log-entry px-2.5 py-1 text-[10px] text-[#fde08a] text-center"
            >
              {k.text}
            </div>
          ))}
        </div>
      )}

      {/* Fallen Respawn Banner with Buyback */}
      {hud.respawnTimer > 0 && buybackBannerNode?.visible !== false && (
        <div
          data-gamepad-scope="buyback"
          className="rpg-window fixed top-[138px] left-1/2 -translate-x-1/2 z-20 px-5 py-2.5 text-center flex flex-col items-center gap-2 min-w-[220px]"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {buybackTitleCtrl.visible && (
            <div className={buybackTitleCtrl.className}>{buybackTitleCtrl.text}</div>
          )}
          <div className="font-rpg-num text-[12px] text-[#f3ead3]">
            Respawning in {hud.respawnTimer.toFixed(1)}s
          </div>
          {buybackBtnCtrl.visible && (
            <button
              type="button"
              disabled={!canBuyback}
              onClick={buybackBtnCtrl.onClick}
              data-gamepad-default="true"
              className={buybackBtnCtrl.className}
            >
              {goldCoinSrc && <img src={goldCoinSrc} alt="" className="pixel-img w-3.5 h-3.5" />}
              <span>{buybackBtnCtrl.text}</span>
            </button>
          )}
          <CustomUiElements screen={buybackBannerNode} />
        </div>
      )}

      {/* Olympian Forge Shop Drawer */}
      {shopOpen && (
        <div
          data-gamepad-scope="shop"
          className={`rpg-window hud-shop-drawer fixed ${
            topSwapped ? 'right-2' : 'left-2'
          } z-30 w-[336px] max-w-[calc(100vw-16px)] max-h-[calc(100vh-150px)] flex flex-col p-3`}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center border-b-2 border-[#4c3d32] pb-2 shrink-0">
            <div>
              {shopTitleCtrl.visible && (
                <div className={shopTitleCtrl.className}>{shopTitleCtrl.text}</div>
              )}
              <div className={`text-[10px] ${hud.canShop ? 'text-[#86efac]' : 'text-[#fca5a5]'}`}>
                {hud.respawnTimer > 0
                  ? 'Fallen · Shop Ready'
                  : hud.nearShop
                  ? 'In Forge range · Ready'
                  : 'Return to Forge/Base to buy!'}
              </div>
            </div>
            {shopCloseCtrl.visible && (
              <button
                type="button"
                onClick={shopCloseCtrl.onClick}
                data-gamepad-back="true"
                className={shopCloseCtrl.className}
              >
                {shopCloseCtrl.text}
              </button>
            )}
          </div>
          <CustomUiElements screen={shopDrawerNode} />

          <div className="mt-1.5 shrink-0">
            <div className="text-[9px] text-[#c7baaa] mb-1">Quick Buy</div>
            <div className="hud-shop-quick-grid grid grid-cols-4 gap-1.5">
              {SHOP_ITEMS.map((item) => {
                const owned = hud.items.includes(item.id);
                const inventoryFull = hud.items.length >= maxHeroItems;
                const disabled = owned || inventoryFull || hud.gold < item.cost || !hud.canShop;
                const iconSrc = getSpriteDataUrl(item.icon);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onBuyItem(item.id)}
                    aria-label={`Buy ${item.name} for ${item.cost} gold`}
                    title={`${item.name} · ${item.cost}g`}
                    className="rpg-btn flex min-w-0 flex-col items-center justify-center gap-0.5 p-1"
                  >
                    {iconSrc && (
                      <img src={iconSrc} alt="" className="pixel-img h-6 w-6" />
                    )}
                    <span className="font-rpg-num text-[8px] text-[#fde08a]">{item.cost}g</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 max-h-[240px] overflow-y-auto pr-0.5 mt-1.5 flex flex-col gap-1.5">
            {SHOP_ITEMS.map((item) => {
              const owned = hud.items.includes(item.id);
              const inventoryFull = hud.items.length >= maxHeroItems;
              const disabled = owned || inventoryFull || hud.gold < item.cost || !hud.canShop;
              const iconSrc = getSpriteDataUrl(item.icon);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onBuyItem(item.id)}
                  className="rpg-btn w-full flex items-center gap-2 p-1.5 text-left"
                >
                  {iconSrc && (
                    <img
                      src={iconSrc}
                      alt={item.name}
                      className="pixel-img w-[26px] h-[26px] shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-[11px] font-bold truncate ${
                        owned ? 'text-[#8d7d6a]' : 'text-[#ffe9b3]'
                      }`}
                    >
                      {item.name}
                      {owned ? ' ✓' : ''}
                    </div>
                    <div className="text-[9px] text-[#b7ab9a] truncate">{item.summary}</div>
                  </div>
                  <div className="text-[11px] text-[#fde08a] font-rpg-num shrink-0">
                    {item.cost}g
                  </div>
                </button>
              );
            })}
          </div>

          {/* Player Inventory at Bottom of Shop (Max 4, Click to Sell for 50%) */}
          <div className="hud-shop-inventory border-t-2 border-[#4c3d32] pt-2 mt-2 shrink-0">
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="font-bold text-[#ffe9b3]">Your Inventory</span>
              <span className="font-rpg-num text-[9px] text-[#b7ab9a]">
                {hud.items.length}/{maxHeroItems} · Click to sell 50%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 mt-1.5">
              {Array.from({ length: maxHeroItems }).map((_, slotIdx) => {
                const itemId = hud.items[slotIdx];
                const item = itemId ? SHOP_ITEMS.find((x) => x.id === itemId) : undefined;
                if (!item) {
                  return (
                    <div
                      key={`empty-${slotIdx}`}
                      className="hud-shop-inventory-slot rpg-well h-[54px] flex items-center justify-center text-[9px] text-[#6f6153]"
                    >
                      Empty
                    </div>
                  );
                }
                const iconSrc = getSpriteDataUrl(item.icon);
                const sellPrice = Math.floor(item.cost * 0.5);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!hud.canShop}
                    onClick={() => onSellItem(item.id)}
                    title={
                      hud.canShop
                        ? `Sell ${item.name} for +${sellPrice}g`
                        : 'Return to Forge/Base to sell'
                    }
                    className="hud-shop-inventory-slot rpg-btn flex flex-col items-center justify-center p-1 h-[54px] text-center"
                  >
                    {iconSrc && (
                      <img src={iconSrc} alt={item.name} className="pixel-img w-5 h-5 shrink-0" />
                    )}
                    <span className="text-[8px] text-[#ffe9b3] truncate w-full leading-tight mt-0.5">
                      {item.name}
                    </span>
                    <span className="font-rpg-num text-[9px] text-[#fde08a] font-bold leading-none mt-0.5">
                      +{sellPrice}g
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom HUD boxes stay pinned to opposite corners at every viewport size. */}
      <div className="fixed bottom-0 left-0 right-0 z-10 pointer-events-none">
        {!hud.hasHero && hud.scriptHud?.bottomControls ? (
          <>
            {hud.scriptHud.bottomControls.left &&
              renderBottomControlBox(hud.scriptHud.bottomControls.left, 'left')}
            {hud.scriptHud.bottomControls.right &&
              renderBottomControlBox(hud.scriptHud.bottomControls.right, 'right')}
          </>
        ) : hud.scriptHud?.hideBottomHud ? null : !hud.hasHero && hud.scriptHud ? (
          <>
            {/* RTS Bottom-Left: Control Groups + Selected Unit/Building Inspector + Training Queue */}
            <div
              data-gamepad-scope="hud-selection"
              className={`rpg-window pointer-events-auto absolute w-[328px] max-w-[calc(100vw-256px)] h-[142px] p-2 flex flex-col justify-between gap-1.5 shrink-0 ${
                bottomSwapped ? 'hud-corner-bottom-right' : 'hud-corner-bottom-left'
              }`}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-1 border-b border-[#4d3c2b] pb-1 min-h-[24px]">
                <div className="flex items-center gap-1 overflow-hidden">
                  {(hud.scriptHud.controlGroups ?? []).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onScriptHudAction?.('select_group', g.id)}
                      title={`Group ${g.label} (${g.count}) · Ctrl+${g.label} to assign`}
                      className={`rpg-btn px-1.5 py-0.5 text-[9px] font-rpg-num shrink-0 ${
                        g.active ? 'rpg-btn-gold' : ''
                      }`}
                    >
                      {g.label}:{g.count}
                    </button>
                  ))}
                  {(!hud.scriptHud.controlGroups || hud.scriptHud.controlGroups.length === 0) && (
                    <span className="text-[9px] text-[#9b8b77] truncate">
                      Ctrl+1..4 Assign Group
                    </span>
                  )}
                </div>
                {hud.scriptHud.selection?.count !== undefined && hud.scriptHud.selection.count > 1 && (
                  <span className="font-rpg-num text-[9px] text-[#fde08a] shrink-0">
                    x{hud.scriptHud.selection.count}
                  </span>
                )}
              </div>

              {hud.scriptHud.selection ? (
                hud.scriptHud.selection.units && hud.scriptHud.selection.units.length > 1 ? (
                  <div className="flex-1 min-h-0 flex flex-col justify-between gap-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
                      <span className="text-[#ffe9b3] font-bold truncate">
                        {hud.scriptHud.selection.title}
                      </span>
                      {hud.scriptHud.selection.subtitle && (
                        <span className="text-[9px] text-[#c7baaa] truncate">
                          {hud.scriptHud.selection.subtitle}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-7 gap-1 overflow-y-auto pr-0.5 flex-1 content-start">
                      {hud.scriptHud.selection.units.slice(0, 21).map((u) => {
                        const uIcon = u.icon ? getSpriteDataUrl(u.icon) : '';
                        const hpPct =
                          typeof u.hp === 'number' && typeof u.maxHp === 'number' && u.maxHp > 0
                            ? Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100))
                            : 100;
                        const hpBarColor =
                          hpPct > 55 ? 'bg-[#4ade80]' : hpPct > 25 ? 'bg-[#facc15]' : 'bg-[#f87171]';
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => onScriptHudAction?.('select_entity', u.id)}
                            title={
                              typeof u.hp === 'number' && typeof u.maxHp === 'number'
                                ? `${u.label} (${Math.round(u.hp)}/${Math.round(u.maxHp)})`
                                : u.label
                            }
                            className={`rpg-well relative h-[34px] flex flex-col items-center justify-between p-0.5 hover:brightness-110 ${
                              u.active ? 'ring-1 ring-[#fbbf24]' : ''
                            }`}
                          >
                            <div className="flex-1 flex items-center justify-center min-h-0">
                              {uIcon ? (
                                <img src={uIcon} alt={u.label} className="pixel-img w-6 h-6" />
                              ) : (
                                <span className="text-[8px] text-[#ffe9b3] font-bold truncate max-w-full">
                                  {u.label.slice(0, 3)}
                                </span>
                              )}
                            </div>
                            <span className="w-full h-[3px] bg-[#1b1410] overflow-hidden block">
                              <span className={`block h-full ${hpBarColor}`} style={{ width: `${hpPct}%` }} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 flex-1 min-h-0">
                    <div className="rpg-panel w-[58px] h-[58px] flex items-center justify-center shrink-0">
                      {selectionIconSrc ? (
                        <img
                          src={selectionIconSrc}
                          alt={hud.scriptHud.selection.title}
                          className="pixel-img w-[48px] h-[48px]"
                        />
                      ) : (
                        <span className="font-rpg-title text-[12px] text-[#e4ba67]">RTS</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#ffe9b3] font-bold truncate">
                          {hud.scriptHud.selection.title}
                        </div>
                        {hud.scriptHud.selection.subtitle && (
                          <div className="text-[9px] text-[#c7baaa] truncate">
                            {hud.scriptHud.selection.subtitle}
                          </div>
                        )}
                      </div>
                      {typeof hud.scriptHud.selection.maxHp === 'number' && hud.scriptHud.selection.maxHp > 0 && (
                        <div className="rpg-bar-track relative h-[15px] w-full">
                          <div
                            className="hud-bar-hp h-full"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(
                                  100,
                                  ((hud.scriptHud.selection.hp ?? 0) / hud.scriptHud.selection.maxHp) * 100
                                )
                              )}%`,
                            }}
                          />
                          <div className="font-rpg-num hud-bar-text absolute inset-0 flex items-center justify-center text-[9px] text-[#f5ebd1]">
                            {Math.round(hud.scriptHud.selection.hp ?? 0)}/{Math.round(hud.scriptHud.selection.maxHp)}
                          </div>
                        </div>
                      )}
                      {hud.scriptHud.selection.queue && hud.scriptHud.selection.queue.length > 0 ? (
                        <div className="flex items-center gap-1 pt-0.5">
                          {hud.scriptHud.selection.queue.slice(0, 5).map((qItem, qIdx) => {
                            const qIcon = qItem.icon ? getSpriteDataUrl(qItem.icon) : '';
                            return (
                              <button
                                key={`${qItem.id}-${qIdx}`}
                                type="button"
                                onClick={() => onScriptHudAction?.('cancel_queue', qIdx)}
                                title={`Cancel ${qItem.label}`}
                                className="rpg-well relative w-[26px] h-[26px] flex items-center justify-center shrink-0 hover:brightness-110"
                              >
                                {qIcon && <img src={qIcon} alt={qItem.label} className="pixel-img w-5 h-5" />}
                                {qIdx === 0 && (
                                  <span
                                    className="absolute bottom-0 left-0 h-[3px] bg-[#fbbf24]"
                                    style={{ width: `${Math.max(6, Math.round(qItem.progress * 100))}%` }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        hud.scriptHud.selection.stats && hud.scriptHud.selection.stats.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {hud.scriptHud.selection.stats.slice(0, 4).map((st) => (
                              <span
                                key={st.label}
                                className="rpg-well px-1.5 py-0.5 text-[9px] font-rpg-num text-[#f3ead3] whitespace-nowrap"
                              >
                                {st.label} {st.value}
                              </span>
                            ))}
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )
              ) : (
                <div className="flex-1 flex items-center justify-center text-[10px] text-[#9b8b77] text-center px-2">
                  Drag box or click unit/building to command · Right-click to move/harvest/attack
                </div>
              )}
            </div>

            {/* RTS Bottom-Right: 4x3 Command & Build Card */}
            <div
              data-gamepad-scope="hud-commands"
              className={`rpg-window pointer-events-auto absolute w-[244px] h-[168px] p-2 flex flex-col justify-between shrink-0 ${
                bottomSwapped ? 'hud-corner-bottom-left' : 'hud-corner-bottom-right'
              }`}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              {hoveredScriptCmd && (
                <div className="rpg-window absolute bottom-[calc(100%+10px)] right-0 w-[256px] max-w-[calc(100vw-24px)] px-3 py-2 pointer-events-none text-[10px] leading-snug z-25">
                  <div className="text-[#fde08a] font-bold">
                    {hoveredScriptCmd.hotkey ? `[${hoveredScriptCmd.hotkey}] ` : ''}
                    {hoveredScriptCmd.label}
                  </div>
                  {(hoveredScriptCmd.costGold || hoveredScriptCmd.costLumber || hoveredScriptCmd.costSupply) && (
                    <div className="font-rpg-num text-[9px] text-[#86efac] mt-0.5 flex items-center gap-2">
                      {hoveredScriptCmd.costGold ? <span>{hoveredScriptCmd.costGold} Gold</span> : null}
                      {hoveredScriptCmd.costLumber ? <span>{hoveredScriptCmd.costLumber} Lumber</span> : null}
                      {hoveredScriptCmd.costSupply ? <span>{hoveredScriptCmd.costSupply} Supply</span> : null}
                    </div>
                  )}
                  {hoveredScriptCmd.description && (
                    <div className="text-[#beb2a2] mt-1">{hoveredScriptCmd.description}</div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-4 grid-rows-3 gap-1.5 flex-1">
                {Array.from({ length: 12 }).map((_, slotIdx) => {
                  const cmd = hud.scriptHud?.commands?.[slotIdx];
                  if (!cmd) {
                    return <div key={`empty-cmd-${slotIdx}`} className="rpg-well opacity-45" />;
                  }
                  const cmdIcon = cmd.icon ? getSpriteDataUrl(cmd.icon) : '';
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      disabled={cmd.disabled}
                      onClick={() => onScriptHudAction?.('command', cmd.id)}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse') setHoveredScriptCmd(cmd);
                      }}
                      onPointerLeave={() => setHoveredScriptCmd(null)}
                      title={cmd.label}
                      className={`rpg-btn relative flex flex-col items-center justify-center p-0.5 min-w-0 min-h-0 ${
                        cmd.active ? 'rpg-btn-gold' : ''
                      }`}
                    >
                      {cmd.hotkey && (
                        <span className="absolute top-0.5 left-1 font-rpg-num text-[7px] text-[#fde08a] leading-none">
                          {cmd.hotkey}
                        </span>
                      )}
                      {cmdIcon ? (
                        <img src={cmdIcon} alt={cmd.label} className="pixel-img w-6 h-6" />
                      ) : (
                        <span className="text-[8px] text-[#ffe9b3] font-bold truncate max-w-full px-0.5">
                          {cmd.label}
                        </span>
                      )}
                      {cmd.badge ? (
                        <span className="font-rpg-num text-[7px] text-[#86efac] leading-none mt-0.5 truncate max-w-full">
                          {cmd.badge}
                        </span>
                      ) : (cmd.costGold || cmd.costLumber) ? (
                        <span className="font-rpg-num text-[7px] text-[#fde08a] leading-none mt-0.5 truncate max-w-full">
                          {cmd.costGold ? `${cmd.costGold}g` : ''}
                          {cmd.costLumber ? ` ${cmd.costLumber}w` : ''}
                        </span>
                      ) : (
                        <span className="text-[7px] text-[#d6cab7] leading-none mt-0.5 truncate max-w-full px-0.5">
                          {cmd.label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
        <>
        {/* CHILD 1 (Stays anchored at bottom): Mobile Control Box — Buffs/Statuses above Base, Attack, Stop + Movement Paddle */}
        <div
          className={`rpg-window hud-mobile-box pointer-events-auto absolute h-[118px] p-2 flex flex-row items-end gap-2 shrink-0 ${
            bottomSwapped ? 'hud-corner-bottom-left' : 'hud-corner-bottom-right'
          }`}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          {/* Left Column: Hero Buff & Status Icons above Base, Attack, and Stop Buttons */}
          <div className="flex flex-col justify-between h-full gap-1.5 shrink-0">
            <div className="hud-mobile-statuses flex flex-wrap items-center gap-1 pb-1 border-b border-[#4d3c2b] min-h-[26px]">
              {hud.statuses.length > 0 ? (
                hud.statuses.map((st) => {
                  const iconSrc = getSpriteDataUrl(st.icon);
                  return (
                    <div
                      key={st.id}
                      title={`${st.label} · ${st.detail}`}
                      className={`rpg-well relative w-[22px] h-[22px] p-[1px] flex items-center justify-center shrink-0 ${
                        st.kind === 'debuff'
                          ? 'ring-1 ring-[#ef4444]'
                          : 'ring-1 ring-[#fbbf24]'
                      }`}
                    >
                      {iconSrc && (
                        <img src={iconSrc} alt={st.label} className="pixel-img w-4 h-4" />
                      )}
                      {st.badgeText && (
                        <span
                          data-dark-surface="true"
                          className="font-rpg-num absolute -bottom-0.5 -right-0.5 px-0.5 bg-[#120c16]/90 text-[7px] leading-none text-[#fff6dc]"
                        >
                          {st.badgeText}
                        </span>
                      )}
                    </div>
                  );
                })
              ) : (
                <span className="text-[9px] text-[#8d7d6a] whitespace-nowrap">No Buffs</span>
              )}
            </div>

            {/* Base, Attack, and Stop Buttons */}
            <div className="hud-mobile-actions flex flex-row items-center gap-1.5 shrink-0">
            <button
              type="button"
              onPointerDown={(e) => handleTouchPointerDown('recall', onRecall, e)}
              onClick={() => handleButtonClick('recall', onRecall)}
              title={`Base Teleport (${formatKeyLabel(keyBindings.recall)})`}
              className="rpg-btn hud-mobile-btn touch-none relative w-[46px] h-[46px] flex flex-col items-center justify-center shrink-0"
            >
              <span className="hud-mobile-btn-key absolute top-0.5 left-1 font-rpg-num text-[8px] text-[#fde08a] font-bold">
                {recallKeyHint}
              </span>
              {recallIconSrc && (
                <img src={recallIconSrc} alt="Base Teleport" className="pixel-img hud-mobile-btn-icon w-4 h-4 mt-1.5" />
              )}
              <span className="hud-mobile-btn-label text-[8px] leading-none mt-0.5">
                {hud.recallTimer > 0 ? 'Recall' : 'Base'}
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => handleTouchPointerDown('attack', onAttackCommand, e)}
              onClick={() => handleButtonClick('attack', onAttackCommand)}
              title={`Attack (${formatKeyLabel(keyBindings.attackMove)})`}
              className="rpg-btn hud-mobile-btn touch-none relative w-[46px] h-[46px] flex flex-col items-center justify-center shrink-0"
            >
              <span className="hud-mobile-btn-key absolute top-0.5 left-1 font-rpg-num text-[8px] text-[#fde08a] font-bold">
                {attackKeyHint}
              </span>
              {attackIconSrc && (
                <img src={attackIconSrc} alt="Attack" className="pixel-img hud-mobile-btn-icon w-4 h-4 mt-1.5" />
              )}
              <span className="hud-mobile-btn-label text-[8px] leading-none mt-0.5">Atk</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => handleTouchPointerDown('stop', onStopActions, e)}
              onClick={() => handleButtonClick('stop', onStopActions)}
              title={`Stop Actions (${formatKeyLabel(keyBindings.stop)})`}
              className="rpg-btn hud-mobile-btn touch-none relative w-[46px] h-[46px] flex flex-col items-center justify-center shrink-0"
            >
              <span className="hud-mobile-btn-key absolute top-0.5 left-1 font-rpg-num text-[8px] text-[#fde08a] font-bold">
                {stopKeyHint}
              </span>
              {stopIconSrc && (
                <img src={stopIconSrc} alt="Stop Actions" className="pixel-img hud-mobile-btn-icon w-4 h-4 mt-1.5" />
              )}
              <span className="hud-mobile-btn-label text-[8px] leading-none mt-0.5">Stop</span>
            </button>
            </div>
          </div>

          {/* Concentric Virtual Movement Paddle in Bottom-Right Corner */}
          <div
            ref={joystickRef}
            onPointerDown={handleJoyPointerDown}
            onPointerMove={handleJoyPointerMove}
            onPointerUp={handleJoyPointerUp}
            onPointerCancel={handleJoyPointerUp}
            onLostPointerCapture={handleJoyLostCapture}
            role="slider"
            aria-label="Movement Joystick"
            aria-valuenow={Math.round(Math.hypot(knobPos.x, knobPos.y))}
            className="rpg-joystick-pad w-[76px] h-[76px] touch-none cursor-grab active:cursor-grabbing shrink-0"
          >
            <div className="rpg-joystick-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[50px] h-[50px] rounded-full border border-[#e4ba67]/40 pointer-events-none" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[6px] h-[6px] rounded-full bg-[#e4ba67]/35 pointer-events-none" />
            <div
              className="rpg-joystick-knob absolute top-1/2 left-1/2 w-[28px] h-[28px] rounded-full border-2 border-[#1a1218] bg-[#d5b268] pointer-events-none"
              style={{
                transform: `translate(calc(-50% + ${knobPos.x}px), calc(-50% + ${knobPos.y}px))`,
              }}
            />
          </div>
        </div>

        {/* CHILD 2 (Aligned along bottom with Mobile Controls; wraps UP above on narrow screens): Item/Buff Icons on Top + Skills */}
        <div
          className={`rpg-window hud-skill-box pointer-events-auto absolute px-2 py-2 flex flex-col justify-between gap-1.5 h-[118px] shrink-0 ${
            bottomSwapped ? 'hud-corner-bottom-right' : 'hud-corner-bottom-left'
          }`}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          {hoveredAbility && (
            <div className="rpg-window absolute bottom-[calc(100%+10px)] left-0 w-[270px] max-w-[calc(100vw-24px)] px-3 py-2.5 pointer-events-none text-[11px] leading-snug z-25">
              <div className="text-[#fde08a] font-bold">
                [{hoveredAbility.bindKey}] {hoveredAbility.ability.name}
                {hoveredAbility.ability.key === 'E'
                  ? ` · Autocast ${autoCastE ? 'ON' : 'OFF'}`
                  : ''}
              </div>
              <div className="text-[#beb2a2] mt-1">{hoveredAbility.ability.description}</div>
              {hoveredAbility.ability.key === 'E' && (
                <div className="text-[9px] text-[#c7a76b] mt-1">
                  Right-click skill to toggle Autocast
                </div>
              )}
            </div>
          )}

          {/* Bought Items Row at Top of Skill Box */}
          <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-[#4d3c2b] min-h-[26px]">
            <div className="hud-skill-items flex flex-wrap items-center gap-1">
              {hud.items.length > 0 ? (
                hud.items.map((id) => {
                  const it = SHOP_ITEMS.find((x) => x.id === id);
                  if (!it) return null;
                  const iconSrc = getSpriteDataUrl(it.icon);
                  return (
                    <div
                      key={id}
                      title={`${it.name} (${it.summary})`}
                      className="rpg-well w-[22px] h-[22px] p-[1px] flex items-center justify-center"
                    >
                      {iconSrc && <img src={iconSrc} alt={it.name} className="pixel-img w-4 h-4" />}
                    </div>
                  );
                })
              ) : (
                <span className="text-[9px] text-[#8d7d6a]">No Items</span>
              )}
            </div>

            <span className="font-rpg-num text-[9px] text-[#9b8b77] shrink-0">
              {hud.items.length}/{maxHeroItems}
            </span>
          </div>

          <div className="hud-skill-grid flex items-center gap-1.5">
            {(['Q', 'W', 'E', 'R'] as AbilityKey[]).map((key) => {
              const ab = cfg?.abilities?.[key];
              if (!ab) return null;
              const cd = hud.cooldowns[key];
              const noMana = hud.mana < ab.manaCost;
              const iconSrc = getSpriteDataUrl(ab.icon);
              const rawKey = keyBindings[ABILITY_BIND_MAP[key]];
              const keyHint = formatKeyShort(rawKey);
              const isAutoCastHint = key === 'E' && autoCastE;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleButtonClick(`skill_${key}`, () => onCastAbility(key))}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (key === 'E') {
                      onToggleAutoCastE();
                    }
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') {
                      handleTouchPointerDown(`skill_${key}`, () => onCastAbility(key), e);
                    }
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') {
                      setHoveredAbility({ ability: ab, bindKey: formatKeyLabel(rawKey) });
                    } else {
                      setHoveredAbility(null);
                    }
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') {
                      setHoveredAbility(null);
                    }
                  }}
                  onTouchStart={() => setHoveredAbility(null)}
                  className={`skill-btn touch-none ${noMana ? 'no-mana' : ''}`}
                >
                  {iconSrc && (
                    <img
                      src={iconSrc}
                      alt={ab.name}
                      className="skill-icon pixel-img w-[40px] h-[40px]"
                    />
                  )}
                  {skillFrameSrc && (
                    <img
                      src={skillFrameSrc}
                      alt=""
                      className="pixel-img absolute inset-0 w-full h-full pointer-events-none"
                    />
                  )}
                  {isAutoCastHint && (
                    <div
                      aria-label="Autocast enabled"
                      className="absolute inset-0 border-2 border-dashed border-[#fde08a] pointer-events-none z-10"
                    />
                  )}
                  <span className="absolute top-0.5 left-1 z-10 text-[9px] text-[#fff6dc]">
                    {keyHint}
                  </span>
                  <span className="absolute bottom-0.5 right-1 z-10 text-[8px] text-[#7dd3fc]">
                    {ab.manaCost}
                  </span>
                  {cd > 0 && (
                    <div
                      data-dark-surface="true"
                      className="absolute inset-0 z-20 bg-[#08060c]/80 flex items-center justify-center text-[11px] text-[#fff6dc] font-bold font-rpg-num"
                    >
                      {cd.toFixed(1)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        </>
        )}
      </div>

      {/* Pause Modal */}
      {hud.phase === 'PAUSED' && pauseModalNode?.visible !== false && (
        <div data-gamepad-scope="modal" className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0910]/75 p-3 sm:p-4 overflow-y-auto">
          <div
            data-dark-surface={activeHudTheme ? 'true' : undefined}
            style={themedWindowStyle}
            className={pauseWindowCtrl.className}
          >
            {pauseTitleCtrl.visible && (
              <h2
                style={activeHudTheme?.titleColor ? { color: activeHudTheme.titleColor } : undefined}
                className={pauseTitleCtrl.className}
              >
                {pauseTitleCtrl.text}
              </h2>
            )}
            <p
              style={activeHudTheme?.labelColor ? { color: activeHudTheme.labelColor } : undefined}
              className="text-[11px] text-[#bdb1a0] mt-2.5 mb-0"
            >
              {hud.hasHero ? `${heroLabel} · Level ${hud.level} · ${clockStr}` : `${heroLabel} · ${clockStr}`}
            </p>
            <div className="flex flex-col gap-2.5 mt-5">
              {pauseResumeCtrl.visible && (
                <button
                  type="button"
                  onClick={pauseResumeCtrl.onClick}
                  data-gamepad-default="true"
                  data-gamepad-back="true"
                  style={getThemedBtnStyle(true)}
                  className={pauseResumeCtrl.className}
                >
                  {pauseResumeCtrl.text}
                </button>
              )}
              {pauseSaveCtrl.visible && (
                <button
                  type="button"
                  onClick={pauseSaveCtrl.onClick}
                  style={getThemedBtnStyle(false)}
                  className={pauseSaveCtrl.className}
                >
                  {pauseSaveCtrl.text}
                </button>
              )}
              {saveNotice && (
                <div
                  role="status"
                  style={themedWellStyle}
                  className={`rpg-well px-3 py-1.5 text-[10px] ${
                    saveNotice.isError ? 'text-[#fca5a5]' : 'text-[#86efac]'
                  }`}
                >
                  {saveNotice.text}
                </div>
              )}
              {pauseOptionsCtrl.visible && (
                <button
                  type="button"
                  onClick={pauseOptionsCtrl.onClick}
                  style={getThemedBtnStyle(false)}
                  className={pauseOptionsCtrl.className}
                >
                  {pauseOptionsCtrl.text}
                </button>
              )}
              {pauseRestartCtrl.visible && (
                <button
                  type="button"
                  onClick={pauseRestartCtrl.onClick}
                  style={getThemedBtnStyle(false)}
                  className={pauseRestartCtrl.className}
                >
                  {pauseRestartCtrl.text}
                </button>
              )}
              {hud.hasHero && (
                <button type="button" onClick={onChangeHero} className="rpg-btn py-2.5 text-[12px]">
                  Hero Selection
                </button>
              )}
              {isEditorTest && (
                <button
                  type="button"
                  onClick={onBackToEditor}
                  style={getThemedBtnStyle(false)}
                  className="rpg-btn py-2.5 text-[12px]"
                >
                  Back to Editor
                </button>
              )}
              {pauseMenuCtrl.visible && (
                <button
                  type="button"
                  onClick={pauseMenuCtrl.onClick}
                  style={getThemedBtnStyle(false)}
                  className={pauseMenuCtrl.className}
                >
                  {pauseMenuCtrl.text}
                </button>
              )}
              <CustomUiElements screen={pauseModalNode} />
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.phase === 'GAME_OVER' && gameOverModalNode?.visible !== false && (
        <div data-gamepad-scope="modal" className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0910]/75 p-3 sm:p-4 overflow-y-auto">
          <div
            data-dark-surface={activeHudTheme ? 'true' : undefined}
            style={themedWindowStyle}
            className={gameOverWindowCtrl.className}
          >
            {gameOverReasonCtrl.visible && (
              <p
                style={activeHudTheme?.accentColor ? { color: activeHudTheme.accentColor } : undefined}
                className={gameOverReasonCtrl.className}
              >
                {hud.endReason || gameOverReasonCtrl.text}
              </p>
            )}
            {gameOverTitleCtrl.visible && (
              <h2
                style={activeHudTheme?.titleColor ? { color: activeHudTheme.titleColor } : undefined}
                className={gameOverTitleCtrl.className}
              >
                {hud.endTitle || gameOverTitleCtrl.text}
              </h2>
            )}
            {typeof hud.scriptHud?.starsEarned === 'number' && hud.scriptHud.starsEarned > 0 && (
              <div
                className="flex items-center justify-center gap-2 mt-3"
                aria-label={`${hud.scriptHud.starsEarned} of 3 stars`}
              >
                {[1, 2, 3].map((idx) => {
                  const filled = idx <= (hud.scriptHud?.starsEarned ?? 0);
                  return (
                    <svg
                      key={idx}
                      viewBox="0 0 24 24"
                      className={`w-7 h-7 ${filled ? 'text-[#fbbf24]' : 'text-[#4d3c2b]'}`}
                      fill={filled ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="1.8"
                      aria-hidden="true"
                    >
                      <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5L2.6 9.3l6.5-.9L12 2.5z" />
                    </svg>
                  );
                })}
                <span className="font-rpg-num text-[12px] text-[#fde08a] font-bold">
                  {hud.scriptHud.starsEarned}/3 Stars
                </span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5 mt-4 text-left">
              {!hud.hasHero && hud.scriptHud?.summaryStats && hud.scriptHud.summaryStats.length > 0 ? (
                hud.scriptHud.summaryStats.slice(0, 4).map((stat) => (
                  <div key={stat.label} style={themedWellStyle} className="rpg-well p-2.5">
                    <div
                      style={activeHudTheme?.labelColor ? { color: activeHudTheme.labelColor } : undefined}
                      className="text-[10px] text-[#b7ab9a]"
                    >
                      {stat.label}
                    </div>
                    <div
                      style={activeHudTheme?.valueColor ? { color: activeHudTheme.valueColor } : undefined}
                      className="font-rpg-num text-[12px] text-[#fde08a] mt-1"
                    >
                      {stat.value}
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <div className="rpg-well p-2.5">
                    <div className="text-[10px] text-[#b7ab9a]">Combat Score</div>
                    <div className="font-rpg-num text-[12px] text-[#fff6dc] mt-1">
                      {hud.kills}K · {hud.deaths}D
                    </div>
                  </div>
                  <div className="rpg-well p-2.5">
                    <div className="text-[10px] text-[#b7ab9a]">Minions &amp; Gold</div>
                    <div className="font-rpg-num text-[12px] text-[#fde08a] mt-1">
                      {hud.cs} CS · {Math.round(hud.totalGold)}g
                    </div>
                  </div>
                  <div className="rpg-well p-2.5">
                    <div className="text-[10px] text-[#b7ab9a]">Tower Damage</div>
                    <div className="font-rpg-num text-[12px] text-[#fff6dc] mt-1">
                      {Math.round(hud.towerDamage)} DMG
                    </div>
                  </div>
                  <div className="rpg-well p-2.5">
                    <div className="text-[10px] text-[#b7ab9a]">Match Time</div>
                    <div className="font-rpg-num text-[12px] text-[#fff6dc] mt-1">{clockStr}</div>
                  </div>
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5 mt-5">
              {!hud.hasHero && hud.scriptHud?.gameOverActions && hud.scriptHud.gameOverActions.length > 0 ? (
                hud.scriptHud.gameOverActions.map((act, idx) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onScriptHudAction?.('game_over_action', act.id)}
                    data-gamepad-default={idx === 0 ? 'true' : undefined}
                    data-gamepad-start={idx === 0 ? 'true' : undefined}
                    style={getThemedBtnStyle(Boolean(act.gold))}
                    className={`rpg-btn flex-1 py-2.5 text-[12px] whitespace-nowrap ${
                      act.gold ? 'rpg-btn-gold' : ''
                    }`}
                  >
                    {act.label}
                  </button>
                ))
              ) : (
                <>
                  {gameOverAgainCtrl.visible && (
                    <button
                      type="button"
                      onClick={gameOverAgainCtrl.onClick}
                      data-gamepad-default="true"
                      data-gamepad-start="true"
                      style={getThemedBtnStyle(true)}
                      className={gameOverAgainCtrl.className}
                    >
                      {gameOverAgainCtrl.text}
                    </button>
                  )}
                  {hud.hasHero && gameOverHeroCtrl.visible && (
                    <button
                      type="button"
                      onClick={gameOverHeroCtrl.onClick}
                      className={gameOverHeroCtrl.className}
                    >
                      {gameOverHeroCtrl.text}
                    </button>
                  )}
                </>
              )}
              {gameOverMenuCtrl.visible && (
                <button
                  type="button"
                  onClick={gameOverMenuCtrl.onClick}
                  style={getThemedBtnStyle(false)}
                  className={gameOverMenuCtrl.className}
                >
                  {gameOverMenuCtrl.text}
                </button>
              )}
            </div>
            <CustomUiElements screen={gameOverModalNode} />
          </div>
        </div>
      )}
      {hud.phase === 'PLAYING' && hud.scriptHud?.modalPicker && (
        <div
          data-gamepad-scope="modal"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#140c07]/72 p-3 sm:p-4 overflow-y-auto"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div
            data-dark-surface={activeHudTheme ? 'true' : undefined}
            style={themedWindowStyle}
            className="w-full max-w-[380px] max-h-[calc(100dvh-24px)] overflow-y-auto my-auto rounded-lg border-2 border-[#b8893c] bg-[#2a1a11] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.72)] flex flex-col gap-3"
          >
            <div style={themedDividerStyle} className="text-center border-b border-[#6e4c2e] pb-2.5">
              <div
                style={activeHudTheme?.titleColor ? { color: activeHudTheme.titleColor } : undefined}
                className="font-rpg-title text-[18px] text-[#f5e7cb]"
              >
                {hud.scriptHud.modalPicker.title}
              </div>
              {hud.scriptHud.modalPicker.subtitle && (
                <div
                  style={activeHudTheme?.labelColor ? { color: activeHudTheme.labelColor } : undefined}
                  className="text-[12px] text-[#cbb391] mt-0.5"
                >
                  {hud.scriptHud.modalPicker.subtitle}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {hud.scriptHud.modalPicker.items.map((item, idx) => {
                const iconSrc = item.icon ? getSpriteDataUrl(item.icon) : '';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-gamepad-default={idx === 0 ? 'true' : undefined}
                    onClick={() =>
                      onScriptHudAction?.(hud.scriptHud!.modalPicker!.actionId, item.id)
                    }
                    style={getThemedBtnStyle(false)}
                    className="rpg-btn min-h-[64px] p-2 flex flex-col items-center justify-center gap-1"
                  >
                    {iconSrc && (
                      <img src={iconSrc} alt={item.label} className="pixel-img w-9 h-9" />
                    )}
                    <span
                      style={activeHudTheme?.btnText ? { color: activeHudTheme.btnText } : undefined}
                      className="text-[10px] font-rpg-title text-[#f5e7cb] leading-tight text-center"
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
