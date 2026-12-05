import React, { useEffect, useRef, useState } from 'react';
import { gamepadSimulator } from '../game/gamepadSimulator';

interface GamepadSimulatorOverlayProps {
  onDisableSimulator: () => void;
}

interface AnalogStickPadProps {
  label: string;
  stick: 'left' | 'right';
  x: number;
  y: number;
  clickButtonIndex: number;
  clickLabel: string;
  clickPressed: boolean;
}

const AnalogStickPad: React.FC<AnalogStickPadProps> = ({
  label,
  stick,
  x,
  y,
  clickButtonIndex,
  clickLabel,
  clickPressed,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(12, rect.width / 2 - 10);
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const nx = dist > 0 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 0 ? (dy / dist) * (clamped / maxR) : 0;
    gamepadSimulator.setStick(stick, Number(nx.toFixed(3)), Number(ny.toFixed(3)));
  };

  const release = () => {
    pointerIdRef.current = null;
    gamepadSimulator.setStick(stick, 0, 0);
  };

  const knobLeft = `${50 + x * 32}%`;
  const knobTop = `${50 + y * 32}%`;

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          release();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          release();
        }}
        onLostPointerCapture={() => {
          if (pointerIdRef.current !== null) release();
        }}
        className="rpg-joystick-pad relative w-[64px] h-[64px] touch-none cursor-grab active:cursor-grabbing"
        title={`${label} (Axes ${stick === 'left' ? '0/1' : '2/3'})`}
      >
        <div className="pointer-events-none absolute inset-x-2 top-1/2 h-[1px] bg-[#3f3045]" />
        <div className="pointer-events-none absolute inset-y-2 left-1/2 w-[1px] bg-[#3f3045]" />
        <div
          style={{ left: knobLeft, top: knobTop }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[26px] h-[26px] rounded-full bg-[#e4ba67] border-2 border-[#1a1218]"
        />
      </div>
      <div className="flex items-center gap-1">
        <span className="text-[9px] font-rpg-num text-[#c7a76b]">{label}</span>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            gamepadSimulator.setButton(clickButtonIndex, true, 1);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            e.stopPropagation();
            gamepadSimulator.setButton(clickButtonIndex, false, 0);
          }}
          onPointerCancel={() => gamepadSimulator.setButton(clickButtonIndex, false, 0)}
          onLostPointerCapture={() => gamepadSimulator.setButton(clickButtonIndex, false, 0)}
          className={`rpg-btn px-1.5 py-0.5 text-[8px] font-rpg-num touch-none ${
            clickPressed ? 'rpg-btn-gold' : ''
          }`}
          title={`Stick Click (${clickLabel})`}
        >
          {clickLabel}
        </button>
      </div>
    </div>
  );
};

export const GamepadSimulatorOverlay: React.FC<GamepadSimulatorOverlayProps> = ({
  onDisableSimulator,
}) => {
  const [, setTick] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 900;
    const h = typeof window !== 'undefined' ? window.innerHeight : 700;
    return {
      x: Math.max(8, Math.round((w - 392) / 2)),
      y: Math.max(8, h - 224),
    };
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    return gamepadSimulator.subscribe(() => setTick((t) => t + 1));
  }, []);

  if (!gamepadSimulator.isConnected()) return null;

  const state = gamepadSimulator.getState();

  const holdButtonProps = (idx: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      gamepadSimulator.setButton(idx, true, 1);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      gamepadSimulator.setButton(idx, false, 0);
    },
    onPointerCancel: () => gamepadSimulator.setButton(idx, false, 0),
    onLostPointerCapture: () => gamepadSimulator.setButton(idx, false, 0),
  });

  const isPressed = (idx: number) => Boolean(state.buttons[idx]?.pressed);

  return (
    <div
      data-gamepad-ignore="true"
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="rpg-window fixed z-50 w-[388px] max-w-[96vw] p-2 select-none"
    >
      {/* Draggable header */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.preventDefault();
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          dragRef.current = {
            active: true,
            pointerId: e.pointerId,
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active || d.pointerId !== e.pointerId) return;
          e.preventDefault();
          const maxX = Math.max(8, window.innerWidth - 180);
          const maxY = Math.max(8, window.innerHeight - 44);
          setPos({
            x: Math.max(8, Math.min(maxX, d.origX + (e.clientX - d.startClientX))),
            y: Math.max(8, Math.min(maxY, d.origY + (e.clientY - d.startClientY))),
          });
        }}
        onPointerUp={(e) => {
          if (dragRef.current.pointerId === e.pointerId) {
            dragRef.current.active = false;
            dragRef.current.pointerId = null;
          }
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
          dragRef.current.pointerId = null;
        }}
        className="flex items-center justify-between gap-2 border-b border-[#4d3c2b] pb-1.5 mb-2 cursor-move touch-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-block w-2 h-2 bg-[#4ade80] shrink-0" />
          <span className="text-[10px] font-bold text-[#e4ba67] tracking-wider truncate">
            GAMEPAD SIMULATOR
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => gamepadSimulator.resetInputs()}
            className="rpg-btn px-1.5 py-0.5 text-[9px]"
            title="Center sticks and release all buttons"
          >
            Center
          </button>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="rpg-btn px-1.5 py-0.5 text-[9px]"
          >
            {minimized ? 'Expand' : 'Min'}
          </button>
          <button
            type="button"
            onClick={onDisableSimulator}
            className="rpg-btn px-1.5 py-0.5 text-[9px]"
            title="Disconnect Virtual Gamepad Simulator"
          >
            Off
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="flex flex-col gap-2">
          {/* Bumpers & Triggers */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                {...holdButtonProps(6)}
                className={`rpg-btn px-2 py-0.5 text-[9px] font-rpg-num touch-none ${
                  isPressed(6) ? 'rpg-btn-gold' : ''
                }`}
              >
                LT
              </button>
              <button
                type="button"
                {...holdButtonProps(4)}
                className={`rpg-btn px-2 py-0.5 text-[9px] font-rpg-num touch-none ${
                  isPressed(4) ? 'rpg-btn-gold' : ''
                }`}
              >
                LB
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                {...holdButtonProps(8)}
                className={`rpg-btn px-1.5 py-0.5 text-[8px] font-rpg-num touch-none ${
                  isPressed(8) ? 'rpg-btn-gold' : ''
                }`}
              >
                Back
              </button>
              <button
                type="button"
                {...holdButtonProps(16)}
                className={`rpg-btn px-1.5 py-0.5 text-[8px] font-rpg-num touch-none ${
                  isPressed(16) ? 'rpg-btn-gold' : ''
                }`}
              >
                Home
              </button>
              <button
                type="button"
                {...holdButtonProps(9)}
                className={`rpg-btn px-1.5 py-0.5 text-[8px] font-rpg-num touch-none ${
                  isPressed(9) ? 'rpg-btn-gold' : ''
                }`}
              >
                Start
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                {...holdButtonProps(5)}
                className={`rpg-btn px-2 py-0.5 text-[9px] font-rpg-num touch-none ${
                  isPressed(5) ? 'rpg-btn-gold' : ''
                }`}
              >
                RB
              </button>
              <button
                type="button"
                {...holdButtonProps(7)}
                className={`rpg-btn px-2 py-0.5 text-[9px] font-rpg-num touch-none ${
                  isPressed(7) ? 'rpg-btn-gold' : ''
                }`}
              >
                RT
              </button>
            </div>
          </div>

          {/* Main Deck: Left Stick, D-Pad, Right Stick, Face Buttons */}
          <div className="grid grid-cols-4 items-center gap-1.5 bg-[#18111d] border border-[#4d3c2b] p-2">
            {/* Left Analog Stick */}
            <AnalogStickPad
              label="LS"
              stick="left"
              x={state.axes[0]}
              y={state.axes[1]}
              clickButtonIndex={10}
              clickLabel="L3"
              clickPressed={isPressed(10)}
            />

            {/* D-Pad */}
            <div className="grid grid-cols-3 grid-rows-3 gap-0.5 w-[66px] h-[66px] mx-auto">
              <div />
              <button
                type="button"
                {...holdButtonProps(12)}
                className={`rpg-btn text-[9px] p-0 leading-none touch-none ${
                  isPressed(12) ? 'rpg-btn-gold' : ''
                }`}
              >
                ^
              </button>
              <div />
              <button
                type="button"
                {...holdButtonProps(14)}
                className={`rpg-btn text-[9px] p-0 leading-none touch-none ${
                  isPressed(14) ? 'rpg-btn-gold' : ''
                }`}
              >
                &lt;
              </button>
              <div className="bg-[#241926] border border-[#4d3c2b]" />
              <button
                type="button"
                {...holdButtonProps(15)}
                className={`rpg-btn text-[9px] p-0 leading-none touch-none ${
                  isPressed(15) ? 'rpg-btn-gold' : ''
                }`}
              >
                &gt;
              </button>
              <div />
              <button
                type="button"
                {...holdButtonProps(13)}
                className={`rpg-btn text-[9px] p-0 leading-none touch-none ${
                  isPressed(13) ? 'rpg-btn-gold' : ''
                }`}
              >
                v
              </button>
              <div />
            </div>

            {/* Right Analog Stick */}
            <AnalogStickPad
              label="RS"
              stick="right"
              x={state.axes[2]}
              y={state.axes[3]}
              clickButtonIndex={11}
              clickLabel="R3"
              clickPressed={isPressed(11)}
            />

            {/* Face Buttons Y/X/B/A */}
            <div className="grid grid-cols-3 grid-rows-3 gap-0.5 w-[72px] h-[72px] mx-auto">
              <div />
              <button
                type="button"
                {...holdButtonProps(3)}
                className={`rpg-btn text-[10px] font-bold p-0 leading-none touch-none ${
                  isPressed(3) ? 'rpg-btn-gold' : 'text-[#fde047]'
                }`}
              >
                Y
              </button>
              <div />
              <button
                type="button"
                {...holdButtonProps(2)}
                className={`rpg-btn text-[10px] font-bold p-0 leading-none touch-none ${
                  isPressed(2) ? 'rpg-btn-gold' : 'text-[#60a5fa]'
                }`}
              >
                X
              </button>
              <div />
              <button
                type="button"
                {...holdButtonProps(1)}
                className={`rpg-btn text-[10px] font-bold p-0 leading-none touch-none ${
                  isPressed(1) ? 'rpg-btn-gold' : 'text-[#f87171]'
                }`}
              >
                B
              </button>
              <div />
              <button
                type="button"
                {...holdButtonProps(0)}
                className={`rpg-btn text-[10px] font-bold p-0 leading-none touch-none ${
                  isPressed(0) ? 'rpg-btn-gold' : 'text-[#4ade80]'
                }`}
              >
                A
              </button>
              <div />
            </div>
          </div>

          <div className="flex items-center justify-between text-[9px] font-rpg-num text-[#b7ab9a] px-0.5">
            <span>
              LS: {state.axes[0].toFixed(2)}, {state.axes[1].toFixed(2)}
            </span>
            <span>
              RS: {state.axes[2].toFixed(2)}, {state.axes[3].toFixed(2)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
