import React from 'react';
import { getSpriteDataUrl } from '../game/sprites';
import { getCustomAddedUiElements } from '../game/uiDomRuntime';
import { UiDomElementDef, UiScreenNodeDef, uiSignalBus } from '../game/uiFlow';

interface CustomUiElementsProps {
  screen?: UiScreenNodeDef;
}

const renderCustomNode = (el: UiDomElementDef, screenId: string): React.ReactNode => {
  if (el.visible === false) return null;
  const spriteUrl = el.spriteKey ? getSpriteDataUrl(el.spriteKey) : '';
  const handleTrigger = el.onClickSignal
    ? () => {
        uiSignalBus.emit(screenId, el.onClickSignal!);
      }
    : undefined;

  const children = el.children?.map((child) => renderCustomNode(child, screenId));

  switch (el.tag) {
    case 'button':
      return (
        <button
          key={el.id}
          type="button"
          onClick={handleTrigger}
          className={el.className}
        >
          {spriteUrl && <img src={spriteUrl} alt="" className="pixel-img w-4 h-4 inline-block mr-1.5" />}
          {el.text ?? 'Button'}
          {children}
        </button>
      );
    case 'h1':
      return (
        <h1 key={el.id} className={el.className}>
          {el.text}
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2 key={el.id} className={el.className}>
          {el.text}
          {children}
        </h2>
      );
    case 'p':
      return (
        <p key={el.id} className={el.className}>
          {el.text}
          {children}
        </p>
      );
    case 'span':
      return (
        <span key={el.id} className={el.className}>
          {el.text}
          {children}
        </span>
      );
    case 'a':
      return (
        <a
          key={el.id}
          href={el.href || '#'}
          target={el.href ? '_blank' : undefined}
          rel={el.href ? 'noopener noreferrer' : undefined}
          onClick={(e) => {
            if (!el.href) e.preventDefault();
            handleTrigger?.();
          }}
          className={el.className}
        >
          {spriteUrl && <img src={spriteUrl} alt="" className="pixel-img w-4 h-4 inline-block mr-1" />}
          {el.text}
          {children}
        </a>
      );
    case 'img':
      return spriteUrl ? (
        <img
          key={el.id}
          src={spriteUrl}
          alt={el.label ?? ''}
          className={el.className}
          onClick={handleTrigger}
        />
      ) : null;
    case 'input':
      return (
        <input
          key={el.id}
          type="text"
          readOnly
          value={el.text ?? ''}
          className={el.className}
        />
      );
    case 'section':
      return (
        <section key={el.id} className={el.className}>
          {el.text}
          {children}
        </section>
      );
    case 'header':
      return (
        <header key={el.id} className={el.className}>
          {el.text}
          {children}
        </header>
      );
    default:
      return (
        <div key={el.id} className={el.className}>
          {el.text}
          {children}
        </div>
      );
  }
};

export const CustomUiElements: React.FC<CustomUiElementsProps> = ({ screen }) => {
  if (!screen) return null;
  const roots = getCustomAddedUiElements(screen);
  if (roots.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
      {roots.map((el) => renderCustomNode(el, screen.id))}
    </div>
  );
};
