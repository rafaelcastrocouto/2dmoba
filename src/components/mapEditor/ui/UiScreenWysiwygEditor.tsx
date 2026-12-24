import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import type { MapControlBindings } from '../../../game/constants/types';
import { getSpriteDataUrl } from '../../../game/sprites';
import {
  deleteDomElementById,
  insertDomElement,
  isUiDomElementLocked,
  moveDomElementOrder,
  UiDomElementDef,
  UiDomTag,
  UiScreenNodeDef,
  updateDomElementById,
} from '../../../game/uiFlow';
import { CATEGORY_THEME } from './UiFlowViewport';
import {
  countMissingDefaultDomElements,
  getEffectiveScreenDomElements,
  type MapHudContext,
  mergeMissingDefaultDomElements,
} from './uiDefaultDom';

interface UiScreenWysiwygEditorProps {
  screen: UiScreenNodeDef;
  editGame?: boolean;
  controlBindings?: MapControlBindings;
  mapHudContext?: MapHudContext;
  customSprites?: Record<string, string>;
  zoom?: number;
  canZoomOut?: boolean;
  canZoomIn?: boolean;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onZoomReset?: () => void;
  selectedElementId: string | null;
  onSelectElement: (elementId: string | null) => void;
  onUpdateScreenElements: (nextElements: UiDomElementDef[], logMsg?: string) => void;
  onResetDefaultElements: () => void;
  onTestEmitSignal: (sourceId: string, signal: string) => void;
  onBackToFlowchart: () => void;
  onOpenScreenFile?: (screen: UiScreenNodeDef) => void;
  onStartMiddlePan?: (
    clientX: number,
    clientY: number,
    targetEl?: HTMLElement | null
  ) => void;
  onStartTouchPan?: (
    clientX: number,
    clientY: number,
    pointerId: number,
    targetEl?: HTMLElement | null,
    onTapWithoutPan?: () => void
  ) => void;
}

const CONTAINER_TAGS = new Set<UiDomTag>(['div', 'section', 'header']);
const TEXT_EDITABLE_TAGS = new Set<UiDomTag>(['h1', 'h2', 'p', 'span', 'button', 'a']);

function createNewCustomElement(tag: UiDomTag, screen: UiScreenNodeDef): UiDomElementDef {
  const id = `custom_el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  if (tag === 'button') {
    return {
      id,
      tag: 'button',
      label: 'Custom Button',
      text: 'New Button',
      className: 'rpg-btn rpg-btn-gold px-4 py-2 text-[12px] whitespace-nowrap',
      onClickSignal: screen.signals[0] ?? 'action_triggered',
      visible: true,
    };
  }
  if (tag === 'h1' || tag === 'h2') {
    return {
      id,
      tag,
      label: 'Custom Heading',
      text: 'HEADING TEXT',
      className: 'font-rpg-title text-[18px] text-[#ffe9b3] m-0',
      visible: true,
    };
  }
  if (tag === 'p' || tag === 'span') {
    return {
      id,
      tag,
      label: 'Custom Text',
      text: 'Double-click to edit text',
      className: 'text-[11px] text-[#e6dccb] m-0',
      visible: true,
    };
  }
  if (tag === 'img') {
    return {
      id,
      tag: 'img',
      label: 'Custom Sprite',
      className: 'pixel-img w-8 h-8 object-contain',
      spriteKey: 'goldcoin',
      visible: true,
    };
  }
  if (tag === 'input') {
    return {
      id,
      tag: 'input',
      label: 'Custom Input',
      text: 'Enter text...',
      className: 'rpg-well px-2.5 py-1.5 text-[11px] text-[#ffe9b3] w-full',
      visible: true,
    };
  }
  return {
    id,
    tag,
    label: 'Custom Container',
    className: 'rpg-well p-3 flex flex-col gap-2 items-center justify-center',
    visible: true,
    children: [],
  };
}

function cloneWithFreshIds(el: UiDomElementDef): UiDomElementDef {
  const suffix = Math.random().toString(36).slice(2, 6);
  return {
    ...el,
    id: `custom_el_${Date.now().toString(36)}_${suffix}`,
    label: el.label ? `${el.label} Copy` : undefined,
    children: el.children ? el.children.map((c) => cloneWithFreshIds(c)) : undefined,
  };
}

export const UiScreenWysiwygEditor: React.FC<UiScreenWysiwygEditorProps> = ({
  screen,
  editGame = false,
  controlBindings,
  mapHudContext,
  customSprites,
  zoom = 1,
  canZoomOut = true,
  canZoomIn = true,
  onZoomOut,
  onZoomIn,
  onZoomReset,
  selectedElementId,
  onSelectElement,
  onUpdateScreenElements,
  onResetDefaultElements,
  onTestEmitSignal,
  onBackToFlowchart,
  onOpenScreenFile,
  onStartMiddlePan,
  onStartTouchPan,
}) => {
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 760, h: 520 });
  const [previewMode, setPreviewMode] = useState(false);
  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');

  const theme = CATEGORY_THEME[screen.category] ?? CATEGORY_THEME.panel;
  const elements = getEffectiveScreenDomElements(screen, controlBindings, mapHudContext);
  const safeZoom = Math.max(0.25, Math.min(5, zoom || 1));

  useEffect(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const measure = () => {
      const nextW = Math.max(760, Math.floor(el.clientWidth - 24));
      const nextH = Math.max(520, Math.floor(el.clientHeight - 24));
      setStageSize((prev) =>
        prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setInlineEditingId(null);
  }, [screen.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inlineEditingId) {
          e.preventDefault();
          e.stopPropagation();
          setInlineEditingId(null);
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [inlineEditingId]);

  const handleAddElement = (tag: UiDomTag) => {
    const newEl = createNewCustomElement(tag, screen);
    const findContainerId = (list: UiDomElementDef[], id: string | null): string | null => {
      if (!id) return list[0] && CONTAINER_TAGS.has(list[0].tag) ? list[0].id : null;
      for (const item of list) {
        if (item.id === id) {
          return CONTAINER_TAGS.has(item.tag) ? item.id : null;
        }
        if (item.children) {
          const found = findContainerId(item.children, id);
          if (found) return found;
        }
      }
      return list[0] && CONTAINER_TAGS.has(list[0].tag) ? list[0].id : null;
    };

    const parentId = findContainerId(elements, selectedElementId);
    const next = insertDomElement(elements, parentId, newEl);
    onUpdateScreenElements(next, `Added <${tag}> element to "${screen.label}".`);
    onSelectElement(newEl.id);
  };

  const commitInlineText = (elementId: string) => {
    setInlineEditingId(null);
    if (isUiDomElementLocked(screen.id, elementId, editGame)) return;
    const next = updateDomElementById(elements, elementId, (el) => ({
      ...el,
      text: inlineDraft,
    }));
    onUpdateScreenElements(next, 'Edited element text.');
  };

  const handleDuplicate = (el: UiDomElementDef) => {
    if (isUiDomElementLocked(screen.id, el.id, editGame)) return;
    const copy = cloneWithFreshIds(el);
    const insertAfterSibling = (list: UiDomElementDef[]): UiDomElementDef[] => {
      const idx = list.findIndex((item) => item.id === el.id);
      if (idx >= 0) {
        const next = [...list];
        next.splice(idx + 1, 0, copy);
        return next;
      }
      return list.map((item) =>
        item.children
          ? { ...item, children: insertAfterSibling(item.children) }
          : item
      );
    };
    onUpdateScreenElements(insertAfterSibling(elements), `Duplicated <${el.tag}> element.`);
    onSelectElement(copy.id);
  };

  const handleDelete = (el: UiDomElementDef) => {
    if (isUiDomElementLocked(screen.id, el.id, editGame)) return;
    if (elements.length === 1 && elements[0].id === el.id) return;
    onUpdateScreenElements(deleteDomElementById(elements, el.id), `Removed <${el.tag}> element.`);
    if (selectedElementId === el.id) {
      onSelectElement(null);
    }
  };

  const renderDomElement = (el: UiDomElementDef): React.ReactNode => {
    const isHidden = el.visible === false;
    if (previewMode && isHidden) return null;

    const isLocked = isUiDomElementLocked(screen.id, el.id, editGame);
    const isSelected = !previewMode && selectedElementId === el.id;
    const isInlineEditing = !previewMode && !isLocked && inlineEditingId === el.id;
    const isInteractiveButton = el.tag === 'button' || el.tag === 'a';

    const hasExplicitPosition = /\b(fixed|absolute|sticky|relative)\b/.test(el.className);
    const positionFallback = hasExplicitPosition ? '' : 'relative';

    const selectOutlineClass = isSelected
      ? `outline outline-2 outline-[#38bdf8] outline-offset-2 ${positionFallback}`.trim()
      : !previewMode
        ? `hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#fde08a]/70 ${positionFallback}`.trim()
        : '';

    const hiddenClass = isHidden ? 'opacity-35 outline outline-1 outline-dashed outline-[#ef4444]' : '';
    const mergedClassName = [el.className, selectOutlineClass, hiddenClass]
      .filter(Boolean)
      .join(' ');

    const handleClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (previewMode) {
        if (el.tag === 'a' && el.href) {
          e.preventDefault();
        }
        if (el.onClickSignal) {
          onTestEmitSignal(screen.id, el.onClickSignal);
        }
        return;
      }
      if (el.tag === 'a') e.preventDefault();
      onSelectElement(el.id);
    };

    const handleDoubleClick = (e: React.MouseEvent) => {
      if (previewMode || isLocked) return;
      e.stopPropagation();
      if (!TEXT_EDITABLE_TAGS.has(el.tag) && el.tag !== 'input') return;
      setInlineEditingId(el.id);
      setInlineDraft(el.text ?? '');
    };

    const spriteUrl = el.spriteKey
      ? customSprites?.[el.spriteKey] ?? getSpriteDataUrl(el.spriteKey)
      : '';

    const overlayControls =
      isSelected && !isInlineEditing ? (
        <span
          contentEditable={false}
          data-dark-surface="true"
          onClick={(e) => e.stopPropagation()}
          className={`absolute -top-6 left-0 z-30 inline-flex items-center gap-0.5 rounded bg-[#140e1c]/95 border px-1 py-0.5 text-[8.5px] font-mono text-[#e0f2fe] shadow-md whitespace-nowrap pointer-events-auto ${
            isLocked ? 'border-[#f59e0b]' : 'border-[#38bdf8]'
          }`}
        >
          <span className={`${isLocked ? 'text-[#fbbf24]' : 'text-[#7dd3fc]'} font-bold px-0.5`}>
            &lt;{el.tag}&gt;
          </span>
          {el.onClickSignal && (
            <span className="inline-flex items-center gap-0.5 px-1 text-[#fde68a] border-l border-[#334155]">
              <Zap size={8} />
              {el.onClickSignal}
            </span>
          )}
          {isLocked ? (
            <span
              title="Locked while Edit Game is off"
              className="inline-flex items-center gap-0.5 px-1 text-[#f59e0b] border-l border-[#334155]"
            >
              <Lock size={9} />
              Locked
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateScreenElements(moveDomElementOrder(elements, el.id, -1));
                }}
                title="Move up"
                className="p-0.5 hover:text-[#fde68a]"
              >
                <ArrowUp size={9} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateScreenElements(moveDomElementOrder(elements, el.id, 1));
                }}
                title="Move down"
                className="p-0.5 hover:text-[#fde68a]"
              >
                <ArrowDown size={9} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateScreenElements(
                    updateDomElementById(elements, el.id, (cur) => ({
                      ...cur,
                      visible: cur.visible === false,
                    }))
                  );
                }}
                title={isHidden ? 'Show element' : 'Hide element'}
                className="p-0.5 hover:text-[#fde68a]"
              >
                {isHidden ? <Eye size={9} /> : <EyeOff size={9} />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDuplicate(el);
                }}
                title="Duplicate element"
                className="p-0.5 hover:text-[#bbf7d0]"
              >
                <Copy size={9} />
              </button>
              {!(elements.length === 1 && elements[0].id === el.id) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(el);
                  }}
                  title="Delete element"
                  className="p-0.5 text-[#fca5a5] hover:text-white"
                >
                  <Trash2 size={9} />
                </button>
              )}
            </>
          )}
        </span>
      ) : null;

    if (el.tag === 'img') {
      if (!spriteUrl) {
        return (
          <span
            key={el.id}
            onClick={handleClick}
            className={`${mergedClassName} inline-flex items-center justify-center cursor-pointer bg-[#23192e] border border-[#6d4d38] text-[9px] text-[#c7baaa] px-1`}
          >
            {overlayControls}
            {el.spriteKey ?? 'img'}
          </span>
        );
      }
      if (isSelected) {
        return (
          <span
            key={el.id}
            onClick={handleClick}
            className="inline-flex items-center justify-center relative cursor-pointer"
          >
            {overlayControls}
            <img src={spriteUrl} alt={el.label ?? el.id} className={mergedClassName} />
          </span>
        );
      }
      return (
        <img
          key={el.id}
          src={spriteUrl}
          alt={el.label ?? el.id}
          onClick={handleClick}
          className={`${mergedClassName} cursor-pointer`}
        />
      );
    }

    if (el.tag === 'input') {
      return (
        <div
          key={el.id}
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
          className={`inline-block w-full ${selectOutlineClass} ${hiddenClass}`}
        >
          {overlayControls}
          <input
            type="text"
            readOnly={!previewMode && !isInlineEditing}
            value={isInlineEditing ? inlineDraft : previewMode ? undefined : el.text ?? ''}
            defaultValue={previewMode && !isInlineEditing ? el.text ?? '' : undefined}
            autoFocus={isInlineEditing}
            onChange={(e) => {
              if (isInlineEditing) {
                setInlineDraft(e.target.value);
              }
            }}
            onBlur={() => {
              if (isInlineEditing) commitInlineText(el.id);
            }}
            onKeyDown={(e) => {
              if (!isInlineEditing) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                commitInlineText(el.id);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setInlineEditingId(null);
              }
            }}
            placeholder={el.label ?? 'Input'}
            className={el.className}
          />
        </div>
      );
    }

    const childNodes = (el.children ?? []).map((child) => renderDomElement(child));

    const innerContent = isInlineEditing ? (
      <input
        type="text"
        value={inlineDraft}
        autoFocus
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setInlineDraft(e.target.value)}
        onBlur={() => commitInlineText(el.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitInlineText(el.id);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setInlineEditingId(null);
          }
        }}
        className="bg-[#0e0a15] text-[#fff5db] border border-[#38bdf8] px-1.5 py-0.5 rounded outline-none w-full min-w-[90px] font-inherit text-inherit text-center"
      />
    ) : (
      <>
        {!isInteractiveButton && overlayControls}
        {spriteUrl && (
          <img
            src={spriteUrl}
            alt=""
            className="pixel-img w-5 h-5 shrink-0 object-contain"
          />
        )}
        {el.text !== undefined && <span>{el.text}</span>}
        {isInteractiveButton && !previewMode && isLocked && !isSelected && (
          <span
            title="Locked while Edit Game is off"
            className="pointer-events-none absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-[#140e1c] border border-[#f59e0b] text-[#f59e0b] inline-flex items-center justify-center"
          >
            <Lock size={8} />
          </span>
        )}
        {isInteractiveButton && !previewMode && !isLocked && el.onClickSignal && !isSelected && (
          <span
            title={`Signal: ${el.onClickSignal}`}
            className="pointer-events-none absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#fbbf24] border border-[#140e1c]"
          />
        )}
        {childNodes}
      </>
    );

    switch (el.tag) {
      case 'section':
        return (
          <section
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </section>
        );
      case 'header':
        return (
          <header
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </header>
        );
      case 'h1':
        return (
          <h1
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </h1>
        );
      case 'h2':
        return (
          <h2
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </h2>
        );
      case 'p':
        return (
          <p
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </p>
        );
      case 'span':
        return (
          <span
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </span>
        );
      case 'button': {
        const buttonEl = (
          <button
            key={el.id}
            type="button"
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </button>
        );
        if (overlayControls) {
          return (
            <span key={el.id} className="relative inline-flex items-center shrink-0">
              {overlayControls}
              {buttonEl}
            </span>
          );
        }
        return buttonEl;
      }
      case 'a': {
        const linkEl = (
          <a
            key={el.id}
            href={el.href ?? '#'}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </a>
        );
        if (overlayControls) {
          return (
            <span key={el.id} className="relative inline-flex items-center shrink-0">
              {overlayControls}
              {linkEl}
            </span>
          );
        }
        return linkEl;
      }
      default:
        return (
          <div
            key={el.id}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            className={mergedClassName}
          >
            {innerContent}
          </div>
        );
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#120f1a] overflow-hidden select-none">
      {/* Maximized Screen Header Bar with Back button at top right */}
      <div className="shrink-0 flex flex-col gap-1.5 px-2.5 sm:px-3 py-2 bg-[#1c1524] border-b-2 border-[#4d3c2b]">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 flex-wrap sm:flex-nowrap">
            <span
              className="px-1.5 py-0.5 rounded text-[8.5px] font-bold tracking-wider shrink-0"
              style={{
                backgroundColor: theme.badgeBg,
                color: theme.badgeText,
                border: `1px solid ${theme.border}`,
              }}
            >
              {theme.label}
            </span>
            <span className="text-[11px] sm:text-[12px] font-bold text-[#fff5db] truncate min-w-0">
              {screen.label}
            </span>
            <button
              type="button"
              onClick={() => onOpenScreenFile?.(screen)}
              disabled={!onOpenScreenFile}
              title={`Open ${screen.componentName} in Script Mode`}
              className={`min-w-0 max-w-full truncate font-mono text-[9.5px] text-left ${
                onOpenScreenFile
                  ? 'text-[#93c5fd] hover:text-[#ffe9b3] underline decoration-[#4d3c2b] hover:decoration-[#e4ba67] underline-offset-2 cursor-pointer'
                  : 'text-[#94a3b8]'
              }`}
            >
              {screen.componentName}
            </button>
            <span className="text-[9.5px] font-mono text-[#94a3b8] hidden md:inline shrink-0">
              · id: {screen.id}
            </span>
          </div>

          <button
            type="button"
            onClick={onBackToFlowchart}
            data-gamepad-back="true"
            className="rpg-btn rpg-btn-gold px-2.5 sm:px-3 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ArrowLeft size={12} />
            <span>Back</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-w-0 w-full pt-1.5 border-t border-[#4d3c2b]/60">
          <div className="flex flex-wrap items-center gap-1 sm:pr-1.5 sm:border-r sm:border-[#4d3c2b]">
            <button
              type="button"
              onClick={() => handleAddElement('div')}
              title="Add container <div>"
              className="rpg-btn px-1.5 py-1 text-[9px] inline-flex items-center gap-0.5 text-[#bfdbfe] shrink-0"
            >
              <Plus size={10} />
              Div
            </button>
            <button
              type="button"
              onClick={() => handleAddElement('h2')}
              title="Add heading <h2>"
              className="rpg-btn px-1.5 py-1 text-[9px] inline-flex items-center gap-0.5 text-[#ffe9b3] shrink-0"
            >
              <Plus size={10} />
              H2
            </button>
            <button
              type="button"
              onClick={() => handleAddElement('p')}
              title="Add text <p>"
              className="rpg-btn px-1.5 py-1 text-[9px] inline-flex items-center gap-0.5 text-[#e6dccb] shrink-0"
            >
              <Plus size={10} />
              Text
            </button>
            <button
              type="button"
              onClick={() => handleAddElement('button')}
              title="Add <button> with signal event"
              className="rpg-btn px-1.5 py-1 text-[9px] inline-flex items-center gap-0.5 text-[#fde68a] shrink-0"
            >
              <Plus size={10} />
              Button
            </button>
            <button
              type="button"
              onClick={() => handleAddElement('img')}
              title="Add sprite <img>"
              className="rpg-btn px-1.5 py-1 text-[9px] inline-flex items-center gap-0.5 text-[#bbf7d0] shrink-0"
            >
              <Plus size={10} />
              Img
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPreviewMode((p) => !p);
                setInlineEditingId(null);
              }}
              title={
                previewMode
                  ? 'Switch to WYSIWYG Design Mode'
                  : 'Preview mode — click buttons to test emitted signal events'
              }
              className={`rpg-btn px-2 py-1 text-[9.5px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                previewMode ? 'rpg-btn-active text-[#bbf7d0]' : ''
              }`}
            >
              <Play size={11} />
              {previewMode ? 'Live Test On' : 'Test Events'}
            </button>

            {(() => {
              const missingCount = countMissingDefaultDomElements(
                screen,
                controlBindings,
                mapHudContext
              );
              if (missingCount <= 0) return null;
              return (
                <button
                  type="button"
                  onClick={() => {
                    const { elements: merged, addedCount } = mergeMissingDefaultDomElements(
                      screen,
                      controlBindings,
                      mapHudContext
                    );
                    if (addedCount > 0) {
                      onUpdateScreenElements(
                        merged,
                        `Synced ${addedCount} missing DOM element${addedCount === 1 ? '' : 's'} into "${screen.label}".`
                      );
                    }
                  }}
                  title="Append newly available runtime/dynamic DOM elements without overwriting your edits"
                  className="rpg-btn rpg-btn-gold px-2 py-1 text-[9.5px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RefreshCw size={11} />
                  Sync +{missingCount}
                </button>
              );
            })()}

            <button
              type="button"
              onClick={onResetDefaultElements}
              title="Restore default DOM elements for this screen"
              className="rpg-btn px-2 py-1 text-[9.5px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RotateCcw size={11} />
              Reset DOM
            </button>

            {(onZoomOut || onZoomIn || onZoomReset) && (
              <div className="flex items-center gap-1 pl-1.5 border-l border-[#4d3c2b]/70 shrink-0">
                <button
                  type="button"
                  onClick={onZoomOut}
                  disabled={!canZoomOut}
                  title="Zoom out this screen (Ctrl+Wheel)"
                  aria-label="Zoom out screen"
                  className="rpg-btn px-1.5 py-1 disabled:opacity-45 shrink-0"
                >
                  <Minus size={11} />
                </button>
                <button
                  type="button"
                  onClick={onZoomReset}
                  title={`Reset zoom for "${screen.label}" to 100%`}
                  className="rpg-well px-2 py-0.5 font-rpg-num text-[9.5px] text-[#ffe9b3] min-w-[46px] text-center hover:text-white shrink-0"
                >
                  {Math.round(safeZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={onZoomIn}
                  disabled={!canZoomIn}
                  title="Zoom in this screen (Ctrl+Wheel)"
                  aria-label="Zoom in screen"
                  className="rpg-btn px-1.5 py-1 disabled:opacity-45 shrink-0"
                >
                  <Plus size={11} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Maximized Rendered Screen WYSIWYG Viewport */}
      <div
        ref={stageScrollRef}
        onClick={() => {
          if (!previewMode) onSelectElement(null);
        }}
        onMouseDownCapture={(e) => {
          if (e.button !== 1 || !onStartMiddlePan) return;
          const el = stageScrollRef.current;
          if (!el) return;
          e.preventDefault();
          e.stopPropagation();
          onStartMiddlePan(e.clientX, e.clientY, el);
        }}
        onAuxClick={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch' || !onStartTouchPan) return;
          if (e.target !== e.currentTarget && (e.target as HTMLElement).dataset.stageInner !== 'true') {
            return;
          }
          const el = stageScrollRef.current;
          if (!el) return;
          onStartTouchPan(e.clientX, e.clientY, e.pointerId, el, () => {
            if (!previewMode) onSelectElement(null);
          });
        }}
        className="flex-1 min-h-0 relative overflow-auto p-3 flex items-start justify-center"
        style={{
          backgroundColor: 'var(--ui-stage-bg)',
        }}
      >
        <div
          style={{
            width: Math.round(stageSize.w * safeZoom),
            height: Math.round(stageSize.h * safeZoom),
            flexShrink: 0,
            position: 'relative',
          }}
        >
          <div
            data-stage-inner="true"
            className="relative flex items-center justify-center overflow-hidden rounded border border-[#4d3c2b]/70 shadow-2xl"
            style={{
              width: stageSize.w,
              height: stageSize.h,
              transform: `scale(${safeZoom}) translateZ(0)`,
              transformOrigin: 'top left',
              backgroundImage:
                screen.category === 'menu' || screen.id === 'choose_hero'
                  ? (() => {
                      const bgUrl = getSpriteDataUrl('background');
                      return bgUrl
                        ? `radial-gradient(circle at center, rgba(12,9,16,0.45) 0%, rgba(12,9,16,0.78) 100%), url(${bgUrl})`
                        : 'radial-gradient(circle at center, rgba(12,9,16,0.45) 0%, rgba(12,9,16,0.78) 100%)';
                    })()
                  : screen.category === 'gameplay' ||
                      screen.id === 'shop_drawer' ||
                      screen.id === 'buyback_banner'
                    ? mapHudContext?.backdropColor
                      ? 'radial-gradient(circle at center, rgba(255,255,255,0.03) 0%, rgba(0,0,0,0.35) 100%)'
                      : mapHudContext?.layout === 'hero' || mapHudContext?.layout === 'command'
                        ? 'radial-gradient(circle at center, #3b5e22 0%, #243b16 70%, #15210e 100%)'
                        : undefined
                    : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundColor:
                (screen.category === 'gameplay' ||
                  screen.id === 'shop_drawer' ||
                  screen.id === 'buyback_banner') &&
                mapHudContext?.backdropColor
                  ? mapHudContext.backdropColor
                  : '#13171d',
            }}
          >
            {elements.map((el) => renderDomElement(el))}
          </div>
        </div>

        {/* Subtle bottom-left WYSIWYG hint */}
        <div className="absolute pointer-events-none bottom-2.5 left-3 z-10 hidden sm:block">
          <div
            data-dark-surface="true"
            className="rounded bg-[#140e1c]/85 border border-[#4d3c2b] px-2 py-0.5 text-[9px] text-[#c7baaa]"
          >
            {previewMode
              ? 'Live Event Preview — click any button to emit its bound UI signal.'
              : 'Click an element to inspect CSS classes & events · Double-click text to edit inline · Ctrl+Wheel to zoom.'}
          </div>
        </div>
      </div>
    </div>
  );
};
