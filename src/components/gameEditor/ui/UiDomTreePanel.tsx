import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { MapControlBindings } from '../../../app/constants/types';
import {
  deleteDomElementById,
  isUiDomElementLocked,
  moveDomElementOrder,
  UiDomElementDef,
  UiScreenNodeDef,
  updateDomElementById,
} from '../../../app/uiFlow';
import {
  countMissingDefaultDomElements,
  getEffectiveScreenDomElements,
  type MapHudContext,
  mergeMissingDefaultDomElements,
} from './uiDefaultDom';

interface UiDomTreePanelProps {
  screen: UiScreenNodeDef;
  editGame?: boolean;
  controlBindings?: MapControlBindings;
  mapHudContext?: MapHudContext;
  selectedElementId: string | null;
  onSelectElement: (elementId: string | null) => void;
  onUpdateScreenElements: (nextElements: UiDomElementDef[], logMsg?: string) => void;
}

export const UiDomTreePanel: React.FC<UiDomTreePanelProps> = ({
  screen,
  editGame = false,
  controlBindings,
  mapHudContext,
  selectedElementId,
  onSelectElement,
  onUpdateScreenElements,
}) => {
  const elements = getEffectiveScreenDomElements(screen, controlBindings, mapHudContext);

  const renderTree = (list: UiDomElementDef[], depth: number): React.ReactNode =>
    list.map((el) => {
      const isSelected = selectedElementId === el.id;
      const isHidden = el.visible === false;
      const isLocked = isUiDomElementLocked(screen.id, el.id, editGame);
      const canDelete = !isLocked && !(elements.length === 1 && elements[0].id === el.id);

      return (
        <React.Fragment key={el.id}>
          <div
            onClick={() => onSelectElement(el.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectElement(el.id);
              }
            }}
            style={{ paddingLeft: `${6 + depth * 12}px` }}
            className={`rpg-btn pr-1 py-0.5 flex items-center justify-between gap-1 text-left ${
              isSelected ? 'rpg-btn-active' : ''
            } ${isHidden ? 'opacity-50' : ''}`}
          >
            <div className="flex items-center gap-1 min-w-0">
              {isLocked ? (
                <span
                  title="Locked while Edit Game is off"
                  className="p-0.5 text-[#f59e0b] shrink-0"
                >
                  <Lock size={10} />
                </span>
              ) : (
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
                  className="p-0.5 text-[#d4c3a2] hover:text-[#ffe9b3] shrink-0"
                >
                  {isHidden ? <EyeOff size={10} /> : <Eye size={10} />}
                </button>
              )}
              <span className="font-mono text-[8px] text-[#7dd3fc] shrink-0">
                &lt;{el.tag}&gt;
              </span>
              <span className="text-[8.5px] text-[#fff5db] truncate">
                {el.text || el.label || el.id}
              </span>
              {el.onClickSignal && (
                <span title={el.onClickSignal} className="inline-flex items-center shrink-0">
                  <Zap size={8} className="text-[#fde68a]" />
                </span>
              )}
              {el.particleEmitter?.enabled && (
                <span title="Emits particles" className="inline-flex items-center shrink-0">
                  <Sparkles size={8} className="text-[#fde047]" />
                </span>
              )}
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {!isLocked && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateScreenElements(moveDomElementOrder(elements, el.id, -1));
                    }}
                    title="Move up"
                    className="p-0.5 text-[#c7baaa] hover:text-white"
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
                    className="p-0.5 text-[#c7baaa] hover:text-white"
                  >
                    <ArrowDown size={9} />
                  </button>
                </>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateScreenElements(
                      deleteDomElementById(elements, el.id),
                      `Removed <${el.tag}> element.`
                    );
                    if (isSelected) onSelectElement(null);
                  }}
                  title="Delete element"
                  className="p-0.5 text-[#9ca3af] hover:text-[#fca5a5]"
                >
                  <Trash2 size={9} />
                </button>
              )}
            </div>
          </div>
          {el.children && el.children.length > 0 && renderTree(el.children, depth + 1)}
        </React.Fragment>
      );
    });

  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider inline-flex items-center gap-1 truncate">
          <Code2 size={11} className="text-[#7dd3fc] shrink-0" />
          DOM ELEMENTS ({screen.label})
        </span>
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
              title="Merge missing default/dynamic elements into this screen"
              className="rpg-btn rpg-btn-gold px-1.5 py-0.5 text-[8.5px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw size={9} />
              Sync +{missingCount}
            </button>
          );
        })()}
      </div>
      <div className="rpg-well p-1 flex flex-col gap-0.5 max-h-60 overflow-y-auto">
        {renderTree(elements, 0)}
      </div>
    </section>
  );
};
