import { GamepadBindings } from './types';

export interface GamepadDpadState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface GamepadPollResult {
  connectedNames: string[];
  moveVec: { dx: number; dy: number } | null;
  stickVec: { dx: number; dy: number } | null;
  dpadVec: GamepadDpadState;
  aimVec: { dx: number; dy: number } | null;
  pressedButtons: Set<number>;
}

/**
 * Applies a circular deadzone and rescales the remaining magnitude to 0..1
 * so diagonal stick tilts stay smooth without sudden speed jumps at the threshold.
 */
function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone: number
): { dx: number; dy: number } | null {
  const mag = Math.hypot(rawX, rawY);
  if (mag <= deadzone) return null;
  const scaled = Math.min(1, (mag - deadzone) / Math.max(0.05, 1 - deadzone));
  return {
    dx: (rawX / mag) * scaled,
    dy: (rawY / mag) * scaled,
  };
}

export function getConnectedGamepadNames(): string[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return [];
  }
  const pads = navigator.getGamepads();
  const names: string[] = [];
  for (let i = 0; i < pads.length; i++) {
    const gp = pads[i];
    if (gp && gp.connected) {
      names.push(gp.id || `Controller ${i + 1}`);
    }
  }
  return names;
}

export function pollGamepads(
  deadzone: number,
  bindings?: GamepadBindings
): GamepadPollResult {
  const connectedNames: string[] = [];
  const pressedButtons = new Set<number>();
  const emptyDpad: GamepadDpadState = { up: false, down: false, left: false, right: false };

  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return {
      connectedNames,
      moveVec: null,
      stickVec: null,
      dpadVec: emptyDpad,
      aimVec: null,
      pressedButtons,
    };
  }

  const dpadUpBtn = bindings?.dpadUp ?? 12;
  const dpadDownBtn = bindings?.dpadDown ?? 13;
  const dpadLeftBtn = bindings?.dpadLeft ?? 14;
  const dpadRightBtn = bindings?.dpadRight ?? 15;

  // If a D-pad direction button (12..15) is remapped to a non-directional action,
  // suppress it from also driving directional movement.
  const dpadBoundToOtherAction = new Set<number>();
  if (bindings) {
    const entries = Object.entries(bindings) as Array<[string, number]>;
    for (let i = 0; i < entries.length; i++) {
      const [action, btnIdx] = entries[i];
      if (
        action === 'dpadUp' ||
        action === 'dpadDown' ||
        action === 'dpadLeft' ||
        action === 'dpadRight'
      ) {
        continue;
      }
      if (btnIdx >= 12 && btnIdx <= 15) {
        dpadBoundToOtherAction.add(btnIdx);
      }
    }
  }

  let stickDx = 0;
  let stickDy = 0;
  let moveDx = 0;
  let moveDy = 0;
  let aimDx = 0;
  let aimDy = 0;
  let dpadUp = false;
  let dpadDown = false;
  let dpadLeft = false;
  let dpadRight = false;

  const pads = navigator.getGamepads();
  for (let pIdx = 0; pIdx < pads.length; pIdx++) {
    const gp = pads[pIdx];
    if (!gp || !gp.connected) continue;
    connectedNames.push(gp.id || `Controller ${pIdx + 1}`);

    for (let b = 0; b < gp.buttons.length; b++) {
      const btn = gp.buttons[b];
      if (btn && (btn.pressed || btn.value > 0.5)) {
        pressedButtons.add(b);
      }
    }

    const ls = applyRadialDeadzone(gp.axes[0] ?? 0, gp.axes[1] ?? 0, deadzone);
    if (ls) {
      stickDx += ls.dx;
      stickDy += ls.dy;
      moveDx += ls.dx;
      moveDy += ls.dy;
    }

    // D-pad movement using mapped buttons (default 12=Up, 13=Down, 14=Left, 15=Right)
    const up =
      !dpadBoundToOtherAction.has(dpadUpBtn) &&
      Boolean(gp.buttons[dpadUpBtn]?.pressed || (gp.buttons[dpadUpBtn]?.value ?? 0) > 0.5);
    const down =
      !dpadBoundToOtherAction.has(dpadDownBtn) &&
      Boolean(gp.buttons[dpadDownBtn]?.pressed || (gp.buttons[dpadDownBtn]?.value ?? 0) > 0.5);
    const left =
      !dpadBoundToOtherAction.has(dpadLeftBtn) &&
      Boolean(gp.buttons[dpadLeftBtn]?.pressed || (gp.buttons[dpadLeftBtn]?.value ?? 0) > 0.5);
    const right =
      !dpadBoundToOtherAction.has(dpadRightBtn) &&
      Boolean(gp.buttons[dpadRightBtn]?.pressed || (gp.buttons[dpadRightBtn]?.value ?? 0) > 0.5);
    if (up) {
      dpadUp = true;
      moveDy -= 1;
    }
    if (down) {
      dpadDown = true;
      moveDy += 1;
    }
    if (left) {
      dpadLeft = true;
      moveDx -= 1;
    }
    if (right) {
      dpadRight = true;
      moveDx += 1;
    }

    const rs = applyRadialDeadzone(gp.axes[2] ?? 0, gp.axes[3] ?? 0, deadzone);
    if (rs) {
      aimDx += rs.dx;
      aimDy += rs.dy;
    }
  }

  let stickVec: { dx: number; dy: number } | null = null;
  const stickMag = Math.hypot(stickDx, stickDy);
  if (stickMag > 0.05) {
    const clamped = Math.min(1, stickMag);
    stickVec = {
      dx: (stickDx / stickMag) * clamped,
      dy: (stickDy / stickMag) * clamped,
    };
  }

  let moveVec: { dx: number; dy: number } | null = null;
  const moveMag = Math.hypot(moveDx, moveDy);
  if (moveMag > 0.05) {
    const clamped = Math.min(1, moveMag);
    moveVec = {
      dx: (moveDx / moveMag) * clamped,
      dy: (moveDy / moveMag) * clamped,
    };
  }

  let aimVec: { dx: number; dy: number } | null = null;
  const aimMag = Math.hypot(aimDx, aimDy);
  if (aimMag > 0.05) {
    const clamped = Math.min(1, aimMag);
    aimVec = {
      dx: (aimDx / aimMag) * clamped,
      dy: (aimDy / aimMag) * clamped,
    };
  }

  return {
    connectedNames,
    moveVec,
    stickVec,
    dpadVec: { up: dpadUp, down: dpadDown, left: dpadLeft, right: dpadRight },
    aimVec,
    pressedButtons,
  };
}

export type MenuNavDir = 'up' | 'down' | 'left' | 'right';

export interface GamepadMenuState {
  connectedNames: string[];
  dir: MenuNavDir | null;
  pressedButtons: Set<number>;
}

export function pollMenuGamepadState(deadzone: number): GamepadMenuState {
  const connectedNames: string[] = [];
  const pressedButtons = new Set<number>();

  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return { connectedNames, dir: null, pressedButtons };
  }

  // Use a higher threshold than gameplay deadzone so lightly brushed sticks don't skip menu rows
  const navThreshold = Math.max(deadzone, 0.36);
  let dx = 0;
  let dy = 0;

  const pads = navigator.getGamepads();
  for (let pIdx = 0; pIdx < pads.length; pIdx++) {
    const gp = pads[pIdx];
    if (!gp || !gp.connected) continue;
    connectedNames.push(gp.id || `Controller ${pIdx + 1}`);

    for (let b = 0; b < gp.buttons.length; b++) {
      const btn = gp.buttons[b];
      if (btn && (btn.pressed || btn.value > 0.5)) {
        pressedButtons.add(b);
      }
    }

    // Left stick navigation
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    if (Math.hypot(ax, ay) >= navThreshold) {
      dx += ax;
      dy += ay;
    }

    // D-Pad navigation (12=Up, 13=Down, 14=Left, 15=Right)
    if (gp.buttons[12]?.pressed) dy -= 1;
    if (gp.buttons[13]?.pressed) dy += 1;
    if (gp.buttons[14]?.pressed) dx -= 1;
    if (gp.buttons[15]?.pressed) dx += 1;
  }

  let dir: MenuNavDir | null = null;
  if (Math.hypot(dx, dy) >= 0.32) {
    dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  return {
    connectedNames,
    dir,
    pressedButtons,
  };
}

