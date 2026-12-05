/**
 * Virtual HTML5 Gamepad API Simulator modeled after https://github.com/alvaromontoro/gamepad-simulator
 * Safely augments navigator.getGamepads() so both physical hardware gamepads and the virtual
 * simulator work seamlessly together with standard gamepadconnected/gamepaddisconnected events.
 */

export interface SimulatedGamepadButton {
  pressed: boolean;
  touched: boolean;
  value: number;
}

export interface SimulatedGamepadState {
  id: string;
  index: number;
  connected: boolean;
  mapping: GamepadMappingType;
  axes: [number, number, number, number];
  buttons: SimulatedGamepadButton[];
  timestamp: number;
  vibrationActuator: null;
  hapticActuators: readonly GamepadHapticActuator[];
}

type Listener = () => void;

const NUM_BUTTONS = 17;

function makeBlankButtons(): SimulatedGamepadButton[] {
  return Array.from({ length: NUM_BUTTONS }, () => ({
    pressed: false,
    touched: false,
    value: 0,
  }));
}

function dispatchGamepadEvent(type: 'gamepadconnected' | 'gamepaddisconnected', gp: SimulatedGamepadState) {
  if (typeof window === 'undefined') return;
  let ev: Event;
  try {
    ev = new GamepadEvent(type, { gamepad: gp as unknown as Gamepad });
  } catch {
    ev = new Event(type);
    Object.defineProperty(ev, 'gamepad', {
      value: gp,
      enumerable: true,
    });
  }
  window.dispatchEvent(ev);
}

class GamepadSimulatorController {
  private created = false;
  private nativeGetGamepads: (() => (Gamepad | null)[]) | null = null;
  private nativeDescriptor: PropertyDescriptor | undefined;
  private listeners = new Set<Listener>();

  private state: SimulatedGamepadState = {
    id: 'Gamepad Simulator (STANDARD GAMEPAD)',
    index: 0,
    connected: false,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: makeBlankButtons(),
    timestamp: 0,
    vibrationActuator: null,
    hapticActuators: [],
  };

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  isCreated(): boolean {
    return this.created;
  }

  isConnected(): boolean {
    return this.created && this.state.connected;
  }

  getState(): SimulatedGamepadState {
    return this.state;
  }

  create(): this {
    if (this.created || typeof navigator === 'undefined') return this;
    this.created = true;
    this.nativeDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'getGamepads');
    this.nativeGetGamepads =
      typeof navigator.getGamepads === 'function'
        ? navigator.getGamepads.bind(navigator)
        : () => [];

    const self = this;
    const patchedGetGamepads = function patchedGetGamepads(): (Gamepad | null)[] {
      const real = self.nativeGetGamepads ? Array.from(self.nativeGetGamepads()) : [];
      if (!self.created || !self.state.connected) {
        return real;
      }
      // Find a free slot or append after existing real pads
      let targetIdx = real.findIndex((g) => g === null);
      if (targetIdx === -1) {
        targetIdx = real.length;
      }
      self.state.index = targetIdx;
      const out = real.slice();
      out[targetIdx] = self.state as unknown as Gamepad;
      return out;
    };

    try {
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        writable: true,
        value: patchedGetGamepads,
      });
    } catch {
      // Fallback if navigator instance property is locked
      try {
        (navigator as unknown as { getGamepads: () => (Gamepad | null)[] }).getGamepads =
          patchedGetGamepads;
      } catch {
        // Ignore if environment prevents overriding getGamepads
      }
    }

    this.notify();
    return this;
  }

  connect(): this {
    if (!this.created) this.create();
    if (this.state.connected) return this;
    const real = this.nativeGetGamepads ? Array.from(this.nativeGetGamepads()) : [];
    const freeIdx = real.findIndex((g) => g === null);
    this.state.index = freeIdx === -1 ? real.length : freeIdx;
    this.state.connected = true;
    this.state.timestamp = performance.now();
    this.resetInputs();
    dispatchGamepadEvent('gamepadconnected', this.state);
    this.notify();
    return this;
  }

  disconnect(): this {
    if (!this.state.connected) return this;
    this.resetInputs();
    this.state.connected = false;
    this.state.timestamp = performance.now();
    dispatchGamepadEvent('gamepaddisconnected', this.state);
    this.notify();
    return this;
  }

  destroy(): this {
    if (!this.created) return this;
    if (this.state.connected) {
      this.disconnect();
    }
    this.created = false;
    if (typeof navigator !== 'undefined') {
      try {
        delete (navigator as unknown as { getGamepads?: unknown }).getGamepads;
      } catch {
        if (this.nativeGetGamepads && this.nativeDescriptor) {
          try {
            Object.defineProperty(Navigator.prototype, 'getGamepads', this.nativeDescriptor);
          } catch {
            // ignore
          }
        }
      }
    }
    this.nativeGetGamepads = null;
    this.notify();
    return this;
  }

  setButton(index: number, pressed: boolean, value?: number): void {
    if (index < 0 || index >= this.state.buttons.length) return;
    const btn = this.state.buttons[index];
    const nextVal = value !== undefined ? Math.max(0, Math.min(1, value)) : pressed ? 1 : 0;
    if (btn.pressed === pressed && btn.value === nextVal) return;
    btn.pressed = pressed;
    btn.touched = pressed;
    btn.value = nextVal;
    this.state.timestamp = performance.now();
    this.notify();
  }

  setAxis(axisIndex: number, value: number): void {
    if (axisIndex < 0 || axisIndex >= 4) return;
    const clamped = Math.max(-1, Math.min(1, value));
    if (this.state.axes[axisIndex] === clamped) return;
    this.state.axes[axisIndex] = clamped;
    this.state.timestamp = performance.now();
    this.notify();
  }

  setStick(stick: 'left' | 'right', x: number, y: number): void {
    const base = stick === 'left' ? 0 : 2;
    const cx = Math.max(-1, Math.min(1, x));
    const cy = Math.max(-1, Math.min(1, y));
    this.state.axes[base] = cx;
    this.state.axes[base + 1] = cy;
    this.state.timestamp = performance.now();
    this.notify();
  }

  resetInputs(): void {
    this.state.axes = [0, 0, 0, 0];
    for (let i = 0; i < this.state.buttons.length; i++) {
      this.state.buttons[i].pressed = false;
      this.state.buttons[i].touched = false;
      this.state.buttons[i].value = 0;
    }
    this.state.timestamp = performance.now();
    this.notify();
  }
}

export const gamepadSimulator = new GamepadSimulatorController();

if (typeof window !== 'undefined') {
  (window as unknown as { gamepadSimulator?: GamepadSimulatorController }).gamepadSimulator =
    gamepadSimulator;
}
