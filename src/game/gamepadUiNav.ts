import { MenuNavDir, pollMenuGamepadState } from './gamepadInput';

/**
 * Spatial Gamepad UI Navigation Contract:
 * Any interactive menu, modal, or drawer opts in via `data-gamepad-scope="<name>"`.
 * Only the highest-priority visible scope in `SCOPE_ORDER` owns focus at a time.
 * Optional element attributes:
 *  - `data-gamepad-default="true"`   Initial focus target when entering the scope
 *  - `data-gamepad-back="true"`      Triggered by Gamepad B (button 1)
 *  - `data-gamepad-start="true"`     Triggered by Gamepad Start (button 9)
 *  - `data-gamepad-listening="true"` Temporarily pauses nav while capturing a button rebind
 *  - `data-gamepad-ignore="true"`    Excludes floating overlays (e.g. simulator) from menu focus
 */
const FOCUSABLE_SELECTOR =
  'button:not(:disabled), input[type="range"]:not(:disabled), input[type="checkbox"]:not(:disabled), [data-gamepad-focusable="true"]';

const SCOPE_ORDER = ['options', 'shop', 'modal', 'screen', 'buyback'] as const;

function isElementVisible(el: HTMLElement): boolean {
  if (el.closest('[data-gamepad-ignore="true"]')) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findActiveScope(): HTMLElement | null {
  for (const name of SCOPE_ORDER) {
    const scopeEl = document.querySelector<HTMLElement>(`[data-gamepad-scope="${name}"]`);
    if (scopeEl && isElementVisible(scopeEl)) {
      return scopeEl;
    }
  }
  return null;
}

function getFocusableInScope(scopeEl: HTMLElement): HTMLElement[] {
  const nodes = Array.from(scopeEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter(isElementVisible);
}

function pickSpatialCandidate(
  dir: MenuNavDir,
  current: HTMLElement,
  candidates: HTMLElement[]
): HTMLElement | null {
  const cur = current.getBoundingClientRect();
  const curCx = cur.left + cur.width / 2;
  const curCy = cur.top + cur.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    if (cand === current) continue;
    const r = cand.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;

    let primary = 0;
    let secondary = 0;
    let overlap = false;

    if (dir === 'up') {
      if (cy >= curCy - 4) continue;
      primary = curCy - cy;
      secondary = Math.abs(cx - curCx);
      overlap = Math.min(r.right, cur.right) - Math.max(r.left, cur.left) > -4;
    } else if (dir === 'down') {
      if (cy <= curCy + 4) continue;
      primary = cy - curCy;
      secondary = Math.abs(cx - curCx);
      overlap = Math.min(r.right, cur.right) - Math.max(r.left, cur.left) > -4;
    } else if (dir === 'left') {
      if (cx >= curCx - 4) continue;
      primary = curCx - cx;
      secondary = Math.abs(cy - curCy);
      overlap = Math.min(r.bottom, cur.bottom) - Math.max(r.top, cur.top) > -4;
    } else {
      if (cx <= curCx + 4) continue;
      primary = cx - curCx;
      secondary = Math.abs(cy - curCy);
      overlap = Math.min(r.bottom, cur.bottom) - Math.max(r.top, cur.top) > -4;
    }

    const score = primary + secondary * (overlap ? 1.15 : 2.8);
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

// React overrides the instance `value` setter on controlled <input> elements; invoking the
// native HTMLInputElement prototype setter before dispatching `input`/`change` ensures React sees slider steps.
function stepRangeInput(input: HTMLInputElement, deltaSign: -1 | 1): boolean {
  const min = input.min !== '' ? Number(input.min) : 0;
  const max = input.max !== '' ? Number(input.max) : 100;
  const step = input.step !== '' && Number(input.step) > 0 ? Number(input.step) : 1;
  const current = Number(input.value);
  const next = Math.max(min, Math.min(max, Math.round((current + deltaSign * step) * 1000) / 1000));
  if (next === current) return false;

  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (valueSetter) {
    valueSetter.call(input, String(next));
  } else {
    input.value = String(next);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

class GamepadUiNavigator {
  private focusedEl: HTMLElement | null = null;
  private activeScopeEl: HTMLElement | null = null;
  private prevPressed = new Set<number>();
  private lastDir: MenuNavDir | null = null;
  private nextRepeatAt = 0;
  private wasListening = false;
  private suppressButtonsUntil = 0;

  clearFocus() {
    if (this.focusedEl) {
      this.focusedEl.classList.remove('gamepad-focus');
      this.focusedEl = null;
    }
    this.activeScopeEl = null;
  }

  private setFocused(el: HTMLElement | null) {
    if (this.focusedEl === el) return;
    if (this.focusedEl) {
      this.focusedEl.classList.remove('gamepad-focus');
    }
    this.focusedEl = el;
    if (el) {
      el.classList.add('gamepad-focus');
    }
  }

  update(now: number, enabled: boolean, deadzone: number): boolean {
    if (!enabled) {
      this.clearFocus();
      this.prevPressed = new Set();
      this.lastDir = null;
      return false;
    }

    const menuState = pollMenuGamepadState(deadzone);

    // Pause navigation cleanly while Options is waiting for a button/key rebind
    const listeningEl = document.querySelector('[data-gamepad-listening="true"]');
    if (listeningEl) {
      this.wasListening = true;
      this.prevPressed = menuState.pressedButtons;
      this.lastDir = null;
      return true;
    }

    if (this.wasListening) {
      this.wasListening = false;
      // Short debounce so the button just pressed to bind an action doesn't also click/close the modal
      this.suppressButtonsUntil = now + 220;
      this.prevPressed = menuState.pressedButtons;
      this.lastDir = null;
      return true;
    }

    const scopeEl = findActiveScope();
    if (!scopeEl) {
      this.clearFocus();
      this.prevPressed = menuState.pressedButtons;
      this.lastDir = null;
      return false;
    }

    if (menuState.connectedNames.length === 0) {
      this.clearFocus();
      this.prevPressed = menuState.pressedButtons;
      this.lastDir = null;
      return true;
    }

    const candidates = getFocusableInScope(scopeEl);
    if (candidates.length === 0) {
      this.clearFocus();
      this.prevPressed = menuState.pressedButtons;
      this.lastDir = null;
      return true;
    }

    // Reset focus to scope default when entering a new modal/menu/drawer
    if (
      scopeEl !== this.activeScopeEl ||
      !this.focusedEl ||
      !candidates.includes(this.focusedEl)
    ) {
      this.activeScopeEl = scopeEl;
      const preferred =
        scopeEl.querySelector<HTMLElement>('[data-gamepad-default="true"]') ?? null;
      const target =
        preferred && candidates.includes(preferred) ? preferred : candidates[0];
      this.setFocused(target);
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    // Directional navigation (Stick + D-Pad) with smooth auto-repeat
    const dir = menuState.dir;
    let shouldTriggerDir = false;
    if (dir !== this.lastDir) {
      this.lastDir = dir;
      if (dir !== null) {
        shouldTriggerDir = true;
        this.nextRepeatAt = now + 280;
      }
    } else if (dir !== null && now >= this.nextRepeatAt) {
      shouldTriggerDir = true;
      this.nextRepeatAt = now + 105;
    }

    if (shouldTriggerDir && dir && this.focusedEl) {
      const focused = this.focusedEl;
      if (focused instanceof HTMLInputElement && focused.type === 'range' && (dir === 'left' || dir === 'right')) {
        stepRangeInput(focused, dir === 'right' ? 1 : -1);
      } else {
        const nextEl = pickSpatialCandidate(dir, focused, candidates);
        if (nextEl) {
          this.setFocused(nextEl);
          nextEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
    }

    // Button edge actions (Confirm = A/0, Back = B/1, Start = Start/9)
    const buttonsReady = now >= this.suppressButtonsUntil;
    const justPressed = (btnIdx: number) =>
      buttonsReady && menuState.pressedButtons.has(btnIdx) && !this.prevPressed.has(btnIdx);

    if (justPressed(0) && this.focusedEl) {
      this.focusedEl.click();
    } else if (justPressed(1)) {
      const backBtn = scopeEl.querySelector<HTMLElement>('[data-gamepad-back="true"]');
      if (backBtn && isElementVisible(backBtn) && !(backBtn as HTMLButtonElement).disabled) {
        backBtn.click();
      }
    } else if (justPressed(9)) {
      const startBtn = scopeEl.querySelector<HTMLElement>('[data-gamepad-start="true"]');
      if (startBtn && isElementVisible(startBtn) && !(startBtn as HTMLButtonElement).disabled) {
        startBtn.click();
      }
    }

    this.prevPressed = menuState.pressedButtons;
    return true;
  }
}

export const gamepadUiNav = new GamepadUiNavigator();
