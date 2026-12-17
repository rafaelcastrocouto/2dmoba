import React, { useEffect, useRef, useState } from 'react';
import {
  buildPreviewTargetCanvas,
  captureScreenSnapshot,
  createNoiseDissolveField,
  NoiseDissolveField,
  renderScreenTransitionFrame,
  screenTransitionBus,
  ScreenTransitionRequest,
  transitionNeedsToCapture,
  transitionNeedsTwoPhaseSwitch,
} from '../game/screenTransition';

interface ScreenTransitionOverlayProps {
  rootRef: React.RefObject<HTMLDivElement | null>;
}

export const ScreenTransitionOverlay: React.FC<ScreenTransitionOverlayProps> = ({ rootRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [active, setActive] = useState(false);
  const [blockingInput, setBlockingInput] = useState(false);

  const activeRunRef = useRef<{
    id: number;
    rafId: number;
    req: ScreenTransitionRequest;
    committed: boolean;
  } | null>(null);

  useEffect(() => {
    const cancelCurrentRun = (commitPending: boolean) => {
      const cur = activeRunRef.current;
      if (!cur) return;
      cancelAnimationFrame(cur.rafId);
      if (commitPending && !cur.committed) {
        cur.committed = true;
        cur.req.commit();
      }
      activeRunRef.current = null;
    };

    return screenTransitionBus.subscribe((req) => {
      // Cancel any prior transition cleanly, committing its pending state if needed
      cancelCurrentRun(!req.isPreview);

      const width = Math.max(
        1,
        Math.round(
          rootRef.current?.clientWidth ||
            document.documentElement.clientWidth ||
            window.innerWidth
        )
      );
      const height = Math.max(
        1,
        Math.round(
          rootRef.current?.clientHeight ||
            window.visualViewport?.height ||
            window.innerHeight
        )
      );

      const fromCanvas = captureScreenSnapshot(
        rootRef.current,
        width,
        height,
        canvasRef.current
      );

      const isPreview = Boolean(req.isPreview);
      const twoPhase = transitionNeedsTwoPhaseSwitch(req.config);
      const needsToCapture = transitionNeedsToCapture(req.config);

      let toCanvas: HTMLCanvasElement | null = isPreview
        ? buildPreviewTargetCanvas(
            width,
            height,
            req.config,
            req.sourceLabel,
            req.targetLabel
          )
        : null;

      // Single-phase transitions (except push/pixelation) reveal the live new screen immediately beneath the overlay
      let committed = false;
      if (!isPreview && !twoPhase && !needsToCapture) {
        committed = true;
        req.commit();
      } else if (!isPreview && req.config.type === 'diagonal_slide' && req.config.slideMode === 'push') {
        committed = true;
        req.commit();
      }

      const noiseField: NoiseDissolveField | null =
        req.config.type === 'noise_dissolve'
          ? createNoiseDissolveField(
              width,
              height,
              req.config.noiseScale ?? 16,
              req.config.seed ?? 1337
            )
          : null;

      const scratchCanvas = document.createElement('canvas');
      scratchCanvas.width = width;
      scratchCanvas.height = height;

      const mountCanvas = canvasRef.current;
      if (mountCanvas) {
        mountCanvas.width = width;
        mountCanvas.height = height;
        mountCanvas.classList.remove('hidden');
        const initCtx = mountCanvas.getContext('2d');
        if (initCtx) {
          renderScreenTransitionFrame({
            ctx: initCtx,
            width,
            height,
            rawProgress: 0,
            config: req.config,
            fromCanvas,
            toCanvas,
            isPreview,
            noiseField,
            scratchCanvas,
          });
        }
      }

      setActive(true);
      setBlockingInput(!isPreview);

      const runState = {
        id: req.id,
        rafId: 0,
        req,
        committed,
      };
      activeRunRef.current = runState;

      const durationMs = Math.max(60, req.config.durationMs || 450);
      const previewTailMs = isPreview ? 220 : 0;
      const startTime = performance.now();
      let waitingCaptureFrame = false;

      const step = (now: number) => {
        if (activeRunRef.current?.id !== req.id) return;
        const canvas = canvasRef.current;
        if (!canvas) {
          runState.rafId = requestAnimationFrame(step);
          return;
        }
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Capture live destination screen 1 rAF after commit when needed (push/pixelation)
        if (!isPreview && runState.committed && needsToCapture && !toCanvas) {
          if (waitingCaptureFrame) {
            toCanvas = captureScreenSnapshot(rootRef.current, width, height, canvasRef.current);
            waitingCaptureFrame = false;
          } else {
            waitingCaptureFrame = true;
          }
        }

        const elapsed = now - startTime;
        const rawProgress = Math.max(0, Math.min(1, elapsed / durationMs));

        // Execute midpoint screen switch under full cover for 2-phase transitions
        if (twoPhase && !runState.committed && rawProgress >= 0.5) {
          runState.committed = true;
          if (!isPreview) {
            req.commit();
            if (needsToCapture) {
              waitingCaptureFrame = true;
            }
          }
        }

        if (elapsed < durationMs) {
          renderScreenTransitionFrame({
            ctx,
            width,
            height,
            rawProgress,
            config: req.config,
            fromCanvas,
            toCanvas,
            isPreview,
            noiseField,
            scratchCanvas,
          });
          runState.rafId = requestAnimationFrame(step);
          return;
        }

        // Smooth fade-out tail after preview completes so destination preview doesn't vanish abruptly
        if (isPreview && elapsed < durationMs + previewTailMs) {
          const tailP = (elapsed - durationMs) / previewTailMs;
          ctx.clearRect(0, 0, width, height);
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - tailP);
          if (toCanvas) {
            ctx.drawImage(toCanvas, 0, 0, width, height);
          }
          ctx.restore();
          runState.rafId = requestAnimationFrame(step);
          return;
        }

        if (!runState.committed && !isPreview) {
          runState.committed = true;
          req.commit();
        }
        ctx.clearRect(0, 0, width, height);
        canvas.classList.add('hidden');
        activeRunRef.current = null;
        setActive(false);
        setBlockingInput(false);
      };

      runState.rafId = requestAnimationFrame(step);
    });
  }, [rootRef]);

  useEffect(() => {
    return () => {
      if (activeRunRef.current) {
        cancelAnimationFrame(activeRunRef.current.rafId);
        activeRunRef.current = null;
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 z-[200] w-full h-full ${
        active
          ? `block ${blockingInput ? 'pointer-events-auto' : 'pointer-events-none'}`
          : 'hidden pointer-events-none'
      }`}
    />
  );
};
