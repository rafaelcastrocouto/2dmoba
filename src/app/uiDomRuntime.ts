import {
  findDomElementById,
  UiDomElementDef,
  UiScreenNodeDef,
  uiSignalBus,
} from './uiFlow';

export interface ResolvedUiDomControl {
  visible: boolean;
  className: string;
  text: string;
  spriteKey?: string;
  onClickSignal?: string;
  onClick: () => void;
}

export function resolveUiElementOverride(
  screen: UiScreenNodeDef | undefined,
  elementId: string,
  defaults: {
    className: string;
    text?: string;
    spriteKey?: string;
    signal?: string;
    defaultAction?: () => void;
  }
): ResolvedUiDomControl {
  const el = screen?.elements ? findDomElementById(screen.elements, elementId) : null;
  const visible = el ? el.visible !== false : true;
  const className = el ? el.className : defaults.className;
  const text = el && el.text !== undefined ? el.text : defaults.text ?? '';
  const spriteKey = el?.spriteKey ?? defaults.spriteKey;
  const customSignal = el?.onClickSignal;

  const onClick = () => {
    if (el && customSignal !== undefined) {
      if (!customSignal.trim()) return;
      if (customSignal !== defaults.signal || !defaults.defaultAction) {
        if (screen) {
          uiSignalBus.emit(screen.id, customSignal);
        }
        return;
      }
    }
    defaults.defaultAction?.();
  };

  return {
    visible,
    className,
    text,
    spriteKey,
    onClickSignal: customSignal ?? defaults.signal,
    onClick,
  };
}

function collectCustomRoots(
  list: UiDomElementDef[],
  out: UiDomElementDef[]
): void {
  for (const el of list) {
    if (el.visible === false) continue;
    if (el.id.startsWith('custom_el_')) {
      out.push(el);
      continue;
    }
    if (el.children && el.children.length > 0) {
      collectCustomRoots(el.children, out);
    }
  }
}

export function getCustomAddedUiElements(
  screen: UiScreenNodeDef | undefined
): UiDomElementDef[] {
  if (!screen?.elements) return [];
  const roots: UiDomElementDef[] = [];
  collectCustomRoots(screen.elements, roots);
  return roots;
}
