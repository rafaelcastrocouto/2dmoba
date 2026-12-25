import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  Grid,
  Layers,
  Magnet,
  Move,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCw,
  SkipBack,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  FrameAnimationTrack,
  FrameKeyframe,
  FrameLoopMode,
  FrameTrackProperty,
  MapFrameAnimation,
} from '../../../game/constants';
import {
  evaluateFrameAnimationPose,
  FRAME_TRACK_PROPERTY_META,
  godotEase,
  normalizeFrameTime,
  snapFrameTime,
  sortTrackKeyframes,
} from '../../../game/frameAnimations';
import { getSpriteDataUrl } from '../../../game/sprites';
import type { EditorToolId } from '../types';

export interface FrameTimelineViewportProps {
  animations: MapFrameAnimation[];
  activeAnimation: MapFrameAnimation | null;
  selectedTrackId: string | null;
  selectedKeyframeId: string | null;
  activeTool: EditorToolId;
  zoom: number;
  isPlaying: boolean;
  playDirection: 1 | -1;
  playheadSec: number;
  playbackSpeed: number;
  showGrid: boolean;
  snapEnabled: boolean;
  onionSkinEnabled: boolean;
  customSprites: Record<string, string>;
  spriteRevision?: number;
  onSelectAnimation: (animId: string) => void;
  onCreateAnimation: () => void;
  onDuplicateAnimation: (animId: string) => void;
  onDeleteAnimation: (animId: string) => void;
  onUpdateAnimationMeta: (
    animId: string,
    patch: Partial<Pick<MapFrameAnimation, 'name' | 'duration' | 'step' | 'fps' | 'loopMode'>>
  ) => void;
  onTogglePlay: (direction?: 1 | -1) => void;
  onStop: () => void;
  onScrubTime: (timeSec: number) => void;
  onChangePlaybackSpeed: (speed: number) => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onToggleOnionSkin: () => void;
  onSelectTrack: (trackId: string | null) => void;
  onAddTrack: (property: FrameTrackProperty) => void;
  onDeleteTrack: (trackId: string) => void;
  onToggleTrackMute: (trackId: string) => void;
  onToggleTrackUpdateMode: (trackId: string) => void;
  onSelectKeyframe: (trackId: string, keyframeId: string | null) => void;
  onInsertKeyframeAt: (trackId: string, timeSec: number, explicitValue?: number | string) => string | null;
  onMoveKeyframe: (trackId: string, keyframeId: string, nextTimeSec: number, commitUndo?: boolean) => void;
  onDeleteKeyframe: (trackId: string, keyframeId: string) => void;
  onCommitStageOffset: (offsetX: number, offsetY: number, commitUndo?: boolean) => void;
  onPushUndoSnapshot: () => void;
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

const TRACK_LIST_WIDTH = 226;
const RULER_HEIGHT = 28;
const ROW_HEIGHT = 40;
const BASE_PX_PER_SEC = 340;
const TIMELINE_LEFT_PAD = 18;
const TIMELINE_RIGHT_PAD = 42;

const SNAP_PRESETS: Array<{ label: string; step: number; fps: number }> = [
  { label: '0.02s (50fps)', step: 0.02, fps: 50 },
  { label: '0.033s (30fps)', step: 1 / 30, fps: 30 },
  { label: '0.042s (24fps)', step: 1 / 24, fps: 24 },
  { label: '0.05s (20fps)', step: 0.05, fps: 20 },
  { label: '0.083s (12fps)', step: 1 / 12, fps: 12 },
  { label: '0.10s (10fps)', step: 0.1, fps: 10 },
  { label: '0.25s (4fps)', step: 0.25, fps: 4 },
];

const PROPERTY_ORDER: FrameTrackProperty[] = [
  'sprite',
  'offsetX',
  'offsetY',
  'scaleX',
  'scaleY',
  'rotation',
  'opacity',
  'audio',
];

function getTrackColor(property: FrameTrackProperty): string {
  switch (property) {
    case 'sprite':
      return '#f59e0b';
    case 'offsetX':
      return '#38bdf8';
    case 'offsetY':
      return '#4ade80';
    case 'scaleX':
      return '#c084fc';
    case 'scaleY':
      return '#e879f9';
    case 'rotation':
      return '#fb923c';
    case 'opacity':
      return '#94a3b8';
    case 'audio':
      return '#fb7185';
  }
}

function renderPropertyIcon(property: FrameTrackProperty) {
  switch (property) {
    case 'sprite':
      return <Film size={12} />;
    case 'offsetX':
    case 'offsetY':
      return <Move size={12} />;
    case 'scaleX':
    case 'scaleY':
      return <Layers size={12} />;
    case 'rotation':
      return <RotateCw size={12} />;
    case 'opacity':
      return <Eye size={12} />;
    case 'audio':
      return <Volume2 size={12} />;
  }
}

function formatShortKeyValue(track: FrameAnimationTrack, kf: FrameKeyframe): string {
  if (typeof kf.value === 'string') {
    const trimmed = kf.value;
    if (trimmed.includes('_')) {
      const suffix = trimmed.split('_').slice(-1)[0];
      return suffix.length <= 7 ? suffix : trimmed.slice(0, 8);
    }
    return trimmed.slice(0, 9);
  }
  const rounded = Math.round(kf.value * 100) / 100;
  const unit = FRAME_TRACK_PROPERTY_META[track.property]?.unit ?? '';
  return `${rounded}${unit}`;
}

export const FrameTimelineViewport: React.FC<FrameTimelineViewportProps> = ({
  animations,
  activeAnimation,
  selectedTrackId,
  selectedKeyframeId,
  activeTool,
  zoom,
  isPlaying,
  playDirection,
  playheadSec,
  playbackSpeed,
  showGrid,
  snapEnabled,
  onionSkinEnabled,
  customSprites,
  spriteRevision = 0,
  onSelectAnimation,
  onCreateAnimation,
  onDuplicateAnimation,
  onDeleteAnimation,
  onUpdateAnimationMeta,
  onTogglePlay,
  onStop,
  onScrubTime,
  onChangePlaybackSpeed,
  onToggleGrid,
  onToggleSnap,
  onToggleOnionSkin,
  onSelectTrack,
  onAddTrack,
  onDeleteTrack,
  onToggleTrackMute,
  onToggleTrackUpdateMode,
  onSelectKeyframe,
  onInsertKeyframeAt,
  onMoveKeyframe,
  onDeleteKeyframe,
  onCommitStageOffset,
  onPushUndoSnapshot,
  onStartMiddlePan,
  onStartTouchPan,
}) => {
  const [stageZoom, setStageZoom] = useState<number>(3);
  const [stagePan, setStagePan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showAddTrackMenu, setShowAddTrackMenu] = useState(false);
  const [hoveredTarget, setHoveredTarget] = useState<{ trackId: string; keyframeId: string } | null>(
    null
  );

  const trackListScrollRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const addTrackWrapRef = useRef<HTMLDivElement | null>(null);

  const scrubDragRef = useRef<{ pointerId: number } | null>(null);
  const keyDragRef = useRef<{
    pointerId: number;
    trackId: string;
    keyframeId: string;
    startX: number;
    origTime: number;
    pushedUndo: boolean;
  } | null>(null);

  const stageDragRef = useRef<{
    mode: 'pose' | 'pan';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origOffsetX: number;
    origOffsetY: number;
    origPanX: number;
    origPanY: number;
    pushedUndo: boolean;
  } | null>(null);

  const pxPerSec = Math.max(140, Math.round(BASE_PX_PER_SEC * Math.max(0.5, zoom * 0.75)));
  const duration = Math.max(0.1, activeAnimation?.duration ?? 1);
  const snapStep = Math.max(0.005, activeAnimation?.step ?? 0.05);
  const tracks = activeAnimation?.tracks ?? [];

  const timelineWidth = Math.max(
    560,
    Math.ceil(TIMELINE_LEFT_PAD + duration * pxPerSec + TIMELINE_RIGHT_PAD)
  );
  const timelineHeight = Math.max(220, RULER_HEIGHT + tracks.length * ROW_HEIGHT + 24);

  const fallbackSpriteKey = useMemo(() => {
    if (!activeAnimation) return 'hero_heracles_blue_1';
    const firstSpriteKf = activeAnimation.tracks
      .find((t) => t.property === 'sprite' && t.keyframes.length > 0)
      ?.keyframes.find((kf) => typeof kf.value === 'string' && kf.value.trim().length > 0)
      ?.value;
    if (typeof firstSpriteKf === 'string' && firstSpriteKf.trim().length > 0) {
      return firstSpriteKf;
    }
    return activeAnimation.unitId || 'hero_heracles_blue_1';
  }, [activeAnimation]);

  // Evaluate live animated pose & optional onion-skin ghost frames
  const livePose = useMemo(() => {
    if (!activeAnimation) return null;
    return evaluateFrameAnimationPose(activeAnimation, playheadSec, fallbackSpriteKey);
  }, [activeAnimation, playheadSec, fallbackSpriteKey]);

  const onionPrevPose = useMemo(() => {
    if (!activeAnimation || !onionSkinEnabled) return null;
    return evaluateFrameAnimationPose(
      activeAnimation,
      playheadSec - Math.max(0.06, snapStep * 2),
      fallbackSpriteKey
    );
  }, [activeAnimation, onionSkinEnabled, playheadSec, snapStep, fallbackSpriteKey]);

  const onionNextPose = useMemo(() => {
    if (!activeAnimation || !onionSkinEnabled) return null;
    return evaluateFrameAnimationPose(
      activeAnimation,
      playheadSec + Math.max(0.06, snapStep * 2),
      fallbackSpriteKey
    );
  }, [activeAnimation, onionSkinEnabled, playheadSec, snapStep, fallbackSpriteKey]);

  const resolveSpriteUrl = useCallback(
    (key: string | null | undefined) => {
      if (!key) return '';
      return customSprites[key] || getSpriteDataUrl(key);
    },
    [customSprites, spriteRevision]
  );

  // Close "+ Add Track" popover on outside pointerdown
  useEffect(() => {
    if (!showAddTrackMenu) return;
    const onDown = (e: PointerEvent) => {
      if (addTrackWrapRef.current && !addTrackWrapRef.current.contains(e.target as Node)) {
        setShowAddTrackMenu(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [showAddTrackMenu]);

  // Sync vertical scroll between left Track List and right Canvas viewport
  const syncingScrollRef = useRef<'tracks' | 'timeline' | null>(null);
  const handleTimelineScroll = () => {
    if (syncingScrollRef.current === 'tracks') return;
    syncingScrollRef.current = 'timeline';
    if (trackListScrollRef.current && timelineScrollRef.current) {
      trackListScrollRef.current.scrollTop = timelineScrollRef.current.scrollTop;
    }
    requestAnimationFrame(() => {
      syncingScrollRef.current = null;
    });
  };
  const handleTrackListScroll = () => {
    if (syncingScrollRef.current === 'timeline') return;
    syncingScrollRef.current = 'tracks';
    if (trackListScrollRef.current && timelineScrollRef.current) {
      timelineScrollRef.current.scrollTop = trackListScrollRef.current.scrollTop;
    }
    requestAnimationFrame(() => {
      syncingScrollRef.current = null;
    });
  };

  // Helper: map client coords into timeline canvas time & track row
  const resolveTimelineCoords = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const rawTime = (x - TIMELINE_LEFT_PAD) / pxPerSec;
      const clampedTime = normalizeFrameTime(rawTime, duration);
      const snappedTime = snapFrameTime(rawTime, snapStep, snapEnabled, duration);
      const inRuler = y >= 0 && y <= RULER_HEIGHT;
      const rowIdx = Math.floor((y - RULER_HEIGHT) / ROW_HEIGHT);
      const track = rowIdx >= 0 && rowIdx < tracks.length ? tracks[rowIdx] : null;
      return {
        x,
        y,
        rawTime: clampedTime,
        snappedTime,
        inRuler,
        rowIdx,
        track,
      };
    },
    [duration, pxPerSec, snapEnabled, snapStep, tracks]
  );

  // Hit-test diamond keyframe on canvas
  const hitTestKeyframe = useCallback(
    (canvasX: number, canvasY: number): { track: FrameAnimationTrack; kf: FrameKeyframe } | null => {
      const rowIdx = Math.floor((canvasY - RULER_HEIGHT) / ROW_HEIGHT);
      if (rowIdx < 0 || rowIdx >= tracks.length) return null;
      const track = tracks[rowIdx];
      const laneCenterY = RULER_HEIGHT + rowIdx * ROW_HEIGHT + ROW_HEIGHT * 0.56;
      if (Math.abs(canvasY - laneCenterY) > 16) return null;

      let best: { kf: FrameKeyframe; dist: number } | null = null;
      for (const kf of track.keyframes) {
        const kx = TIMELINE_LEFT_PAD + kf.time * pxPerSec;
        const dist = Math.abs(canvasX - kx);
        if (dist <= 11 && (!best || dist < best.dist)) {
          best = { kf, dist };
        }
      }
      return best ? { track, kf: best.kf } : null;
    },
    [pxPerSec, tracks]
  );

  // Draw Godot-inspired timeline canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(timelineWidth * dpr);
    canvas.height = Math.round(timelineHeight * dpr);
    canvas.style.width = `${timelineWidth}px`;
    canvas.style.height = `${timelineHeight}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rootStyles = getComputedStyle(document.documentElement);
    const themeMode = document.documentElement.getAttribute('data-ui-theme') === 'light' ? 'light' : 'dark';
    const bgCanvas = rootStyles.getPropertyValue('--ui-well-bg').trim() || (themeMode === 'light' ? '#e4d2ae' : '#18111d');
    const bgRuler = rootStyles.getPropertyValue('--ui-sticky-bg').trim() || (themeMode === 'light' ? '#f2e4c7' : '#241926');
    const bgRowAlt = themeMode === 'light' ? 'rgba(109, 76, 44, 0.06)' : 'rgba(255, 255, 255, 0.025)';
    const bgRowSelected = themeMode === 'light' ? 'rgba(217, 119, 6, 0.14)' : 'rgba(228, 186, 103, 0.12)';
    const textMain = rootStyles.getPropertyValue('--ui-root-text').trim() || (themeMode === 'light' ? '#2a1b10' : '#f5ebd1');
    const textMuted = themeMode === 'light' ? 'rgba(42, 27, 16, 0.6)' : 'rgba(245, 235, 209, 0.56)';
    const borderSubtle = themeMode === 'light' ? 'rgba(109, 76, 44, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    const snapLineColor = themeMode === 'light' ? 'rgba(109, 76, 44, 0.12)' : 'rgba(255, 255, 255, 0.05)';
    const majorLineColor = themeMode === 'light' ? 'rgba(109, 76, 44, 0.28)' : 'rgba(255, 255, 255, 0.14)';

    // Clear canvas
    ctx.fillStyle = bgCanvas;
    ctx.fillRect(0, 0, timelineWidth, timelineHeight);

    const durEndX = TIMELINE_LEFT_PAD + duration * pxPerSec;

    // Out-of-duration tail region tint
    ctx.fillStyle = themeMode === 'light' ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.34)';
    ctx.fillRect(durEndX, RULER_HEIGHT, Math.max(0, timelineWidth - durEndX), timelineHeight - RULER_HEIGHT);

    // Track row backgrounds
    for (let i = 0; i < tracks.length; i++) {
      const tr = tracks[i];
      const ry = RULER_HEIGHT + i * ROW_HEIGHT;
      if (tr.id === selectedTrackId) {
        ctx.fillStyle = bgRowSelected;
        ctx.fillRect(0, ry, timelineWidth, ROW_HEIGHT);
      } else if (i % 2 === 1) {
        ctx.fillStyle = bgRowAlt;
        ctx.fillRect(0, ry, timelineWidth, ROW_HEIGHT);
      }
      ctx.strokeStyle = borderSubtle;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ry + ROW_HEIGHT - 0.5);
      ctx.lineTo(timelineWidth, ry + ROW_HEIGHT - 0.5);
      ctx.stroke();
    }

    // Vertical Grid / Snap lines
    if (showGrid) {
      const drawStep = Math.max(0.01, snapStep);
      const maxSteps = Math.ceil((duration + 0.0001) / drawStep);
      if (maxSteps <= 400) {
        for (let s = 0; s <= maxSteps; s++) {
          const t = s * drawStep;
          if (t > duration + 0.001) break;
          const gx = Math.round(TIMELINE_LEFT_PAD + t * pxPerSec) + 0.5;
          ctx.strokeStyle = snapLineColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(gx, RULER_HEIGHT);
          ctx.lineTo(gx, timelineHeight);
          ctx.stroke();
        }
      }
      // Major 0.1s / 0.5s lines
      const majorInterval = pxPerSec >= 240 ? 0.1 : 0.25;
      for (let t = 0; t <= duration + 0.001; t += majorInterval) {
        const gx = Math.round(TIMELINE_LEFT_PAD + t * pxPerSec) + 0.5;
        ctx.strokeStyle = majorLineColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, RULER_HEIGHT);
        ctx.lineTo(gx, timelineHeight);
        ctx.stroke();
      }
    }

    // Duration end border line
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(durEndX, RULER_HEIGHT);
    ctx.lineTo(durEndX, timelineHeight);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw Tracks: continuous inline easing sparklines + Godot diamonds
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      const sorted = sortTrackKeyframes(track.keyframes);
      const color = getTrackColor(track.property);
      const ry = RULER_HEIGHT + i * ROW_HEIGHT;
      const laneMidY = ry + ROW_HEIGHT * 0.56;
      const isDiscrete =
        track.updateMode === 'discrete' ||
        track.property === 'sprite' ||
        track.property === 'audio';

      ctx.save();
      if (track.muted || !track.enabled) {
        ctx.globalAlpha = 0.38;
      }

      // Continuous Easing Sparklines between keyframes
      if (!isDiscrete && sorted.length >= 2) {
        const numVals = sorted.map((k) => (typeof k.value === 'number' ? k.value : 0));
        const minV = Math.min(...numVals);
        const maxV = Math.max(...numVals);
        const spanV = maxV - minV;

        for (let k = 0; k < sorted.length - 1; k++) {
          const a = sorted[k];
          const b = sorted[k + 1];
          const x1 = TIMELINE_LEFT_PAD + a.time * pxPerSec;
          const x2 = TIMELINE_LEFT_PAD + b.time * pxPerSec;
          if (x2 <= x1 + 1) continue;

          const va = typeof a.value === 'number' ? a.value : 0;
          const vb = typeof b.value === 'number' ? b.value : 0;
          const normY = (val: number) =>
            spanV < 1e-5 ? laneMidY : ry + ROW_HEIGHT - 8 - ((val - minV) / spanV) * (ROW_HEIGHT - 16);

          ctx.strokeStyle = color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const samples = Math.min(28, Math.max(8, Math.round((x2 - x1) / 5)));
          for (let s = 0; s <= samples; s++) {
            const u = s / samples;
            const eased = godotEase(u, a.transition);
            const val = va + (vb - va) * eased;
            const sx = x1 + (x2 - x1) * u;
            const sy = normY(val);
            if (s === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
      } else if (sorted.length >= 2) {
        // Subtle horizontal guide line for discrete tracks
        const x1 = TIMELINE_LEFT_PAD + sorted[0].time * pxPerSec;
        const x2 = TIMELINE_LEFT_PAD + sorted[sorted.length - 1].time * pxPerSec;
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x1, laneMidY);
        ctx.lineTo(x2, laneMidY);
        ctx.stroke();
      }

      // Draw keyframe diamonds + inline value badges
      for (const kf of sorted) {
        const kx = TIMELINE_LEFT_PAD + kf.time * pxPerSec;
        const isSelected = kf.id === selectedKeyframeId && track.id === selectedTrackId;
        const isHovered =
          hoveredTarget?.keyframeId === kf.id && hoveredTarget?.trackId === track.id;
        const size = isSelected ? 7.5 : isHovered ? 6.5 : 5.5;

        // Discrete label pill or continuous value hint
        const label = formatShortKeyValue(track, kf);
        ctx.font = '600 9px Silkscreen, monospace';
        ctx.fillStyle = isSelected ? '#fde047' : textMuted;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, kx + 9, ry + 11);

        // Diamond ◆
        ctx.beginPath();
        ctx.moveTo(kx, laneMidY - size);
        ctx.lineTo(kx + size, laneMidY);
        ctx.lineTo(kx, laneMidY + size);
        ctx.lineTo(kx - size, laneMidY);
        ctx.closePath();
        ctx.fillStyle = isSelected ? '#fde047' : color;
        ctx.fill();
        ctx.lineWidth = isSelected ? 2 : 1.2;
        ctx.strokeStyle = isSelected ? '#1a1218' : themeMode === 'light' ? '#2a1b10' : '#0f0a12';
        ctx.stroke();
      }

      ctx.restore();
    }

    // Top Ruler Scrubbing Bar
    ctx.fillStyle = bgRuler;
    ctx.fillRect(0, 0, timelineWidth, RULER_HEIGHT);
    ctx.strokeStyle = borderSubtle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_HEIGHT - 0.5);
    ctx.lineTo(timelineWidth, RULER_HEIGHT - 0.5);
    ctx.stroke();

    // Ruler Ticks & Seconds Labels
    const minorStep = snapEnabled ? snapStep : 0.05;
    const totalMinor = Math.ceil((duration + 0.001) / Math.max(0.01, minorStep));
    if (totalMinor <= 400) {
      for (let i = 0; i <= totalMinor; i++) {
        const t = i * minorStep;
        if (t > duration + 0.001) break;
        const tx = Math.round(TIMELINE_LEFT_PAD + t * pxPerSec) + 0.5;
        ctx.strokeStyle = textMuted;
        ctx.beginPath();
        ctx.moveTo(tx, RULER_HEIGHT - 5);
        ctx.lineTo(tx, RULER_HEIGHT);
        ctx.stroke();
      }
    }

    const labelInterval = pxPerSec >= 320 ? 0.1 : 0.2;
    ctx.font = '600 9px Silkscreen, monospace';
    ctx.fillStyle = textMain;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (let t = 0; t <= duration + 0.001; t += labelInterval) {
      const rounded = Math.round(t * 100) / 100;
      const tx = Math.round(TIMELINE_LEFT_PAD + rounded * pxPerSec) + 0.5;
      ctx.strokeStyle = textMain;
      ctx.beginPath();
      ctx.moveTo(tx, RULER_HEIGHT - 11);
      ctx.lineTo(tx, RULER_HEIGHT);
      ctx.stroke();
      ctx.fillText(`${rounded.toFixed(1)}s`, tx + 3, 4);
    }

    // Playhead Needle
    const playX = TIMELINE_LEFT_PAD + Math.max(0, Math.min(duration, playheadSec)) * pxPerSec;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, RULER_HEIGHT);
    ctx.lineTo(playX, timelineHeight);
    ctx.stroke();

    // Playhead Scrub Cap
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(playX - 6, 4);
    ctx.lineTo(playX + 6, 4);
    ctx.lineTo(playX + 6, 15);
    ctx.lineTo(playX, 24);
    ctx.lineTo(playX - 6, 15);
    ctx.closePath();
    ctx.fill();
  }, [
    duration,
    hoveredTarget,
    playheadSec,
    pxPerSec,
    selectedKeyframeId,
    selectedTrackId,
    showGrid,
    snapEnabled,
    snapStep,
    timelineHeight,
    timelineWidth,
    tracks,
  ]);

  // Canvas pointer handling (ruler scrub, keyframe drag, empty-touch pan, middle pan)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1) {
      e.preventDefault();
      onStartMiddlePan?.(e.clientX, e.clientY, timelineScrollRef.current);
      return;
    }

    const pos = resolveTimelineCoords(e.clientX, e.clientY);
    if (!pos) return;

    // 1. Clicking Ruler scrubs playhead directly
    if (pos.inRuler) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      scrubDragRef.current = { pointerId: e.pointerId };
      onScrubTime(snapEnabled ? pos.snappedTime : pos.rawTime);
      return;
    }

    // 2. Hit-testing a keyframe diamond
    const hit = hitTestKeyframe(pos.x, pos.y);
    if (hit) {
      e.preventDefault();
      onSelectTrack(hit.track.id);
      onSelectKeyframe(hit.track.id, hit.kf.id);
      if (activeTool === 'eraser') {
        onDeleteKeyframe(hit.track.id, hit.kf.id);
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      keyDragRef.current = {
        pointerId: e.pointerId,
        trackId: hit.track.id,
        keyframeId: hit.kf.id,
        startX: e.clientX,
        origTime: hit.kf.time,
        pushedUndo: false,
      };
      return;
    }

    // 3. Touch on empty timeline background pans smoothly (or selects track/adds on tap)
    if (e.pointerType === 'touch') {
      const targetTrack = pos.track;
      const tapTime = snapEnabled ? pos.snappedTime : pos.rawTime;
      onStartTouchPan?.(e.clientX, e.clientY, e.pointerId, timelineScrollRef.current, () => {
        if (targetTrack) {
          onSelectTrack(targetTrack.id);
          onSelectKeyframe(targetTrack.id, null);
          if (activeTool === 'add') {
            onInsertKeyframeAt(targetTrack.id, tapTime);
          } else {
            onScrubTime(tapTime);
          }
        }
      });
      return;
    }

    // 4. Desktop click on track lane
    if (pos.track) {
      onSelectTrack(pos.track.id);
      onSelectKeyframe(pos.track.id, null);
      if (activeTool === 'add') {
        onInsertKeyframeAt(pos.track.id, snapEnabled ? pos.snappedTime : pos.rawTime);
      } else {
        onScrubTime(snapEnabled ? pos.snappedTime : pos.rawTime);
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = resolveTimelineCoords(e.clientX, e.clientY);
    if (!pos) return;

    if (scrubDragRef.current && scrubDragRef.current.pointerId === e.pointerId) {
      onScrubTime(snapEnabled ? pos.snappedTime : pos.rawTime);
      return;
    }

    if (keyDragRef.current && keyDragRef.current.pointerId === e.pointerId) {
      const drag = keyDragRef.current;
      const dx = e.clientX - drag.startX;
      if (!drag.pushedUndo && Math.abs(dx) >= 3) {
        onPushUndoSnapshot();
        drag.pushedUndo = true;
      }
      if (drag.pushedUndo) {
        const nextRaw = drag.origTime + dx / pxPerSec;
        const nextTime = snapFrameTime(nextRaw, snapStep, snapEnabled, duration);
        onMoveKeyframe(drag.trackId, drag.keyframeId, nextTime, false);
        onScrubTime(nextTime);
      }
      return;
    }

    // Hover feedback
    if (!pos.inRuler) {
      const hit = hitTestKeyframe(pos.x, pos.y);
      setHoveredTarget(hit ? { trackId: hit.track.id, keyframeId: hit.kf.id } : null);
    } else if (hoveredTarget) {
      setHoveredTarget(null);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (scrubDragRef.current?.pointerId === e.pointerId) {
      scrubDragRef.current = null;
    }
    if (keyDragRef.current?.pointerId === e.pointerId) {
      keyDragRef.current = null;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = resolveTimelineCoords(e.clientX, e.clientY);
    if (!pos || pos.inRuler || !pos.track) return;
    const hit = hitTestKeyframe(pos.x, pos.y);
    if (hit) {
      onSelectTrack(hit.track.id);
      onSelectKeyframe(hit.track.id, hit.kf.id);
      return;
    }
    onSelectTrack(pos.track.id);
    onInsertKeyframeAt(pos.track.id, snapEnabled ? pos.snappedTime : pos.rawTime);
  };

  // Stage pointer interactions (drag sprite to pose offsetX/offsetY, middle click or empty touch pans)
  const handleStageSpritePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1) {
      e.preventDefault();
      stageDragRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origOffsetX: livePose?.offsetX ?? 0,
        origOffsetY: livePose?.offsetY ?? 0,
        origPanX: stagePan.x,
        origPanY: stagePan.y,
        pushedUndo: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    stageDragRef.current = {
      mode: 'pose',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origOffsetX: livePose?.offsetX ?? 0,
      origOffsetY: livePose?.offsetY ?? 0,
      origPanX: stagePan.x,
      origPanY: stagePan.y,
      pushedUndo: false,
    };
  };

  const handleStageBackdropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || e.pointerType === 'touch') {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      stageDragRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origOffsetX: 0,
        origOffsetY: 0,
        origPanX: stagePan.x,
        origPanY: stagePan.y,
        pushedUndo: false,
      };
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = stageDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (drag.mode === 'pan') {
      setStagePan({ x: drag.origPanX + dx, y: drag.origPanY + dy });
      return;
    }
    if (!drag.pushedUndo && (Math.abs(dx) >= 2 || Math.abs(dy) >= 2)) {
      onPushUndoSnapshot();
      drag.pushedUndo = true;
    }
    if (drag.pushedUndo) {
      const nextX = Math.round((drag.origOffsetX + dx / stageZoom) * 2) / 2;
      const nextY = Math.round((drag.origOffsetY + dy / stageZoom) * 2) / 2;
      onCommitStageOffset(nextX, nextY, false);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stageDragRef.current?.pointerId === e.pointerId) {
      stageDragRef.current = null;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const cycleLoopMode = () => {
    if (!activeAnimation) return;
    const order: FrameLoopMode[] = ['none', 'linear', 'pingpong'];
    const idx = order.indexOf(activeAnimation.loopMode);
    const next = order[(idx + 1) % order.length];
    onUpdateAnimationMeta(activeAnimation.id, { loopMode: next });
  };

  const loopLabel =
    activeAnimation?.loopMode === 'pingpong'
      ? 'Ping-Pong'
      : activeAnimation?.loopMode === 'linear'
        ? 'Loop'
        : 'Once';

  const activeSpriteUrl = resolveSpriteUrl(livePose?.spriteKey);
  const prevSpriteUrl = resolveSpriteUrl(onionPrevPose?.spriteKey);
  const nextSpriteUrl = resolveSpriteUrl(onionNextPose?.spriteKey);

  const selectedSnapPresetValue = useMemo(() => {
    const found = SNAP_PRESETS.find((p) => Math.abs(p.step - snapStep) < 0.002);
    return found ? String(found.step) : 'custom';
  }, [snapStep]);

  return (
    <div
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--ui-root-bg)]"
      data-gamepad-scope="frame-timeline-viewport"
    >
      {/* Top Preview Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleStageBackdropPointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        className="relative flex h-[40%] min-h-[168px] shrink-0 items-center justify-center overflow-hidden border-b-2 border-[#1a1218]"
        style={{
          colorScheme: 'only light',
          backgroundColor: 'var(--ui-checker-b)',
          backgroundImage:
            'linear-gradient(45deg, var(--ui-checker-a) 25%, transparent 25%), linear-gradient(-45deg, var(--ui-checker-a) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--ui-checker-a) 75%), linear-gradient(-45deg, transparent 75%, var(--ui-checker-a) 75%)',
          backgroundSize: '20px 20px',
          backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
        }}
      >
        {/* Origin Crosshair & Pan Anchor */}
        <div
          className="relative flex items-center justify-center"
          style={{ transform: `translate(${stagePan.x}px, ${stagePan.y}px)` }}
        >
          <div className="pointer-events-none absolute h-[180px] w-[1px] bg-sky-400/25" />
          <div className="pointer-events-none absolute h-[1px] w-[240px] bg-sky-400/25" />
          <div
            className="pointer-events-none absolute rounded-full bg-black/40"
            style={{
              width: `${28 * stageZoom}px`,
              height: `${9 * stageZoom}px`,
              transform: `translate(${(livePose?.offsetX ?? 0) * stageZoom}px, ${14 * stageZoom}px)`,
            }}
          />

          {/* Onion Skin Previous Ghost */}
          {onionSkinEnabled && onionPrevPose && prevSpriteUrl && (
            <img
              src={prevSpriteUrl}
              alt="Prev frame ghost"
              draggable={false}
              className="pixel-img pointer-events-none absolute select-none"
              style={{
                width: `${40 * stageZoom}px`,
                height: `${40 * stageZoom}px`,
                opacity: 0.28,
                filter: 'hue-rotate(-45deg) saturate(1.8)',
                transform: `translate(${onionPrevPose.offsetX * stageZoom}px, ${onionPrevPose.offsetY * stageZoom}px) rotate(${onionPrevPose.rotation}deg) scale(${onionPrevPose.scaleX}, ${onionPrevPose.scaleY})`,
              }}
            />
          )}

          {/* Onion Skin Next Ghost */}
          {onionSkinEnabled && onionNextPose && nextSpriteUrl && (
            <img
              src={nextSpriteUrl}
              alt="Next frame ghost"
              draggable={false}
              className="pixel-img pointer-events-none absolute select-none"
              style={{
                width: `${40 * stageZoom}px`,
                height: `${40 * stageZoom}px`,
                opacity: 0.28,
                filter: 'hue-rotate(155deg) saturate(1.8)',
                transform: `translate(${onionNextPose.offsetX * stageZoom}px, ${onionNextPose.offsetY * stageZoom}px) rotate(${onionNextPose.rotation}deg) scale(${onionNextPose.scaleX}, ${onionNextPose.scaleY})`,
              }}
            />
          )}

          {/* Live Interactive Unit Sprite */}
          {activeSpriteUrl ? (
            <div
              onPointerDown={handleStageSpritePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              title="Drag sprite to keyframe Position X / Y"
              className="relative flex cursor-grab items-center justify-center rounded border border-dashed border-amber-300/45 active:cursor-grabbing"
              style={{
                touchAction: 'none',
                transform: `translate(${(livePose?.offsetX ?? 0) * stageZoom}px, ${(livePose?.offsetY ?? 0) * stageZoom}px) rotate(${livePose?.rotation ?? 0}deg) scale(${livePose?.scaleX ?? 1}, ${livePose?.scaleY ?? 1})`,
                opacity: livePose?.opacity ?? 1,
              }}
            >
              <img
                src={activeSpriteUrl}
                alt={livePose?.spriteKey || 'Unit sprite'}
                draggable={false}
                className="pixel-img select-none"
                style={{
                  width: `${40 * stageZoom}px`,
                  height: `${40 * stageZoom}px`,
                }}
              />
            </div>
          ) : (
            <div className="rounded bg-black/50 px-3 py-1.5 text-[10px] text-[#f5ebd1]">
              Select or add a Sprite track to preview
            </div>
          )}
        </div>

        {/* Stage Top-Left Pose Info Badge */}
        <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap items-center gap-1.5 rounded border border-[#6e5638] bg-[#18111d]/85 px-2 py-1 text-[9px] text-[#f5ebd1]">
          <span className="font-bold text-[#fae39c]">
            {activeAnimation?.name ?? 'No Animation'}
          </span>
          <span className="text-[#c5b593]">·</span>
          <span>{livePose?.spriteKey ?? 'none'}</span>
          <span className="text-[#c5b593]">·</span>
          <span>
            pos({(livePose?.offsetX ?? 0).toFixed(1)}, {(livePose?.offsetY ?? 0).toFixed(1)})
          </span>
          <span>rot {(livePose?.rotation ?? 0).toFixed(0)}°</span>
          <span>
            scale({(livePose?.scaleX ?? 1).toFixed(2)}, {(livePose?.scaleY ?? 1).toFixed(2)})
          </span>
        </div>

        {/* Stage Top-Right Zoom & Onion Controls */}
        <div className="absolute right-2 top-2 flex items-center gap-1">
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={onToggleOnionSkin}
            className={`rpg-btn px-2 py-1 text-[9px] ${onionSkinEnabled ? 'rpg-btn-gold' : ''}`}
            title="Toggle Onion Skin ghosts (prev / next frame)"
          >
            Onion
          </button>
          <div className="flex items-center overflow-hidden rounded border border-[#1a1218] bg-[#241926]/90">
            {[2, 3, 4].map((z) => (
              <button
                key={z}
                type="button"
                data-gamepad-focusable="true"
                onClick={() => setStageZoom(z)}
                className={`px-1.5 py-1 text-[9px] ${
                  stageZoom === z ? 'bg-[#d29d3f] font-bold text-[#1a1218]' : 'text-[#f5ebd1]'
                }`}
              >
                {z}x
              </button>
            ))}
          </div>
          {(stagePan.x !== 0 || stagePan.y !== 0) && (
            <button
              type="button"
              data-gamepad-focusable="true"
              onClick={() => setStagePan({ x: 0, y: 0 })}
              className="rpg-btn px-1.5 py-1 text-[9px]"
              title="Recenter stage view"
            >
              <Crosshair size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Godot Animation Control Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b-2 border-[#1a1218] bg-[#241926] px-2 py-1.5 text-[10px]">
        {/* Playback Transport */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={() => onScrubTime(0)}
            className="rpg-btn p-1"
            title="Rewind to 0.00s"
          >
            <SkipBack size={13} />
          </button>
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={() => onTogglePlay(-1)}
            className={`rpg-btn px-1.5 py-1 text-[10px] ${
              isPlaying && playDirection === -1 ? 'rpg-btn-active' : ''
            }`}
            title="Play Backwards"
          >
            ◀
          </button>
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={() => onTogglePlay(1)}
            className={`rpg-btn flex items-center gap-1 px-2 py-1 text-[10px] ${
              isPlaying && playDirection === 1 ? 'rpg-btn-gold' : ''
            }`}
            title={isPlaying ? 'Pause' : 'Play Forward'}
          >
            {isPlaying ? <Pause size={12} /> : <Play size={12} />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={onStop}
            className="rpg-btn p-1"
            title="Stop and reset playhead"
          >
            <Square size={12} />
          </button>
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={cycleLoopMode}
            disabled={!activeAnimation}
            className={`rpg-btn flex items-center gap-1 px-1.5 py-1 text-[9px] ${
              activeAnimation && activeAnimation.loopMode !== 'none' ? 'rpg-btn-active' : ''
            }`}
            title="Cycle Loop Mode (Once / Loop / Ping-Pong)"
          >
            {activeAnimation?.loopMode === 'pingpong' ? (
              <ArrowLeftRight size={11} />
            ) : (
              <Repeat size={11} />
            )}
            <span>{loopLabel}</span>
          </button>
        </div>

        {/* Animation Selector + CRUD */}
        <div className="flex items-center gap-1 border-l border-[#403044] pl-1.5">
          <span className="text-[9px] text-[#c5b593]">Anim</span>
          <select
            value={activeAnimation?.id ?? ''}
            onChange={(e) => onSelectAnimation(e.target.value)}
            className="max-w-[165px] rounded border border-[#1a1218] bg-[#18111d] px-1.5 py-0.5 text-[10px] text-[#f5ebd1]"
            aria-label="Animation Selector"
          >
            {animations.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={onCreateAnimation}
            className="rpg-btn p-1"
            title="New Animation"
          >
            <Plus size={12} />
          </button>
          {activeAnimation && (
            <>
              <button
                type="button"
                data-gamepad-focusable="true"
                onClick={() => onDuplicateAnimation(activeAnimation.id)}
                className="rpg-btn p-1"
                title="Duplicate Animation"
              >
                <Copy size={12} />
              </button>
              <button
                type="button"
                data-gamepad-focusable="true"
                onClick={() => onDeleteAnimation(activeAnimation.id)}
                disabled={animations.length <= 1}
                className="rpg-btn p-1 text-red-300 disabled:opacity-40"
                title="Delete Animation"
              >
                <Trash2 size={12} />
              </button>
            </>
          )}
        </div>

        {/* Playhead & Duration */}
        {activeAnimation && (
          <div className="flex items-center gap-1 border-l border-[#403044] pl-1.5">
            <input
              type="number"
              step={snapStep}
              min={0}
              max={activeAnimation.duration}
              value={Number(playheadSec.toFixed(3))}
              onChange={(e) => onScrubTime(Number(e.target.value) || 0)}
              className="w-[56px] rounded border border-[#1a1218] bg-[#18111d] px-1 py-0.5 text-right text-[10px] text-[#fae39c]"
              title="Playhead time (seconds)"
            />
            <span className="text-[9px] text-[#c5b593]">/</span>
            <input
              type="number"
              step={0.05}
              min={0.1}
              max={15}
              value={Number(activeAnimation.duration.toFixed(2))}
              onChange={(e) =>
                onUpdateAnimationMeta(activeAnimation.id, {
                  duration: Math.max(0.1, Math.min(15, Number(e.target.value) || 0.5)),
                })
              }
              className="w-[52px] rounded border border-[#1a1218] bg-[#18111d] px-1 py-0.5 text-right text-[10px] text-[#f5ebd1]"
              title="Animation duration (seconds)"
            />
            <span className="text-[9px] text-[#c5b593]">s</span>
            <select
              value={playbackSpeed}
              onChange={(e) => onChangePlaybackSpeed(Number(e.target.value))}
              className="rounded border border-[#1a1218] bg-[#18111d] px-1 py-0.5 text-[10px] text-[#f5ebd1]"
              title="Playback speed"
            >
              <option value={0.25}>0.25x</option>
              <option value={0.5}>0.5x</option>
              <option value={1}>1x</option>
              <option value={1.5}>1.5x</option>
              <option value={2}>2x</option>
            </select>
          </div>
        )}

        {/* Grid, Snap, & Quick Keyframe Insert */}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={onToggleGrid}
            className={`rpg-btn flex items-center gap-1 px-1.5 py-1 text-[9px] ${
              showGrid ? 'rpg-btn-active' : ''
            }`}
            title="Toggle Timeline Grid"
          >
            <Grid size={11} />
            <span>Grid</span>
          </button>
          <button
            type="button"
            data-gamepad-focusable="true"
            onClick={onToggleSnap}
            className={`rpg-btn flex items-center gap-1 px-1.5 py-1 text-[9px] ${
              snapEnabled ? 'rpg-btn-gold' : ''
            }`}
            title="Toggle Keyframe & Scrubbing Snap"
          >
            <Magnet size={11} />
            <span>Snap</span>
          </button>
          {activeAnimation && (
            <select
              value={selectedSnapPresetValue}
              onChange={(e) => {
                const chosen = SNAP_PRESETS.find((p) => String(p.step) === e.target.value);
                if (chosen) {
                  onUpdateAnimationMeta(activeAnimation.id, {
                    step: chosen.step,
                    fps: chosen.fps,
                  });
                }
              }}
              className="rounded border border-[#1a1218] bg-[#18111d] px-1 py-0.5 text-[9px] text-[#f5ebd1]"
              title="Grid Snap Step / FPS"
            >
              {SNAP_PRESETS.map((p) => (
                <option key={p.label} value={String(p.step)}>
                  {p.label}
                </option>
              ))}
              {selectedSnapPresetValue === 'custom' && (
                <option value="custom">{snapStep.toFixed(3)}s</option>
              )}
            </select>
          )}
          <button
            type="button"
            data-gamepad-focusable="true"
            disabled={!selectedTrackId}
            onClick={() => {
              if (selectedTrackId) {
                onInsertKeyframeAt(
                  selectedTrackId,
                  snapFrameTime(playheadSec, snapStep, snapEnabled, duration)
                );
              }
            }}
            className="rpg-btn rpg-btn-gold flex items-center gap-1 px-2 py-1 text-[9px] disabled:opacity-40"
            title="Insert Keyframe at current Playhead on selected track"
          >
            <Plus size={11} />
            <span>◆ Key</span>
          </button>
        </div>
      </div>

      {/* Bottom Split: Track List + Single Canvas Keyframe Timeline & Scrubbing Bar */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Track List Column */}
        <div
          className="flex shrink-0 flex-col border-r-2 border-[#1a1218] bg-[#211723]"
          style={{ width: `${TRACK_LIST_WIDTH}px` }}
        >
          {/* Track List Header matching Ruler height */}
          <div
            className="relative flex shrink-0 items-center justify-between border-b border-[#403044] bg-[#241926] px-2"
            style={{ height: `${RULER_HEIGHT}px` }}
          >
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#fae39c]">
              Tracks ({tracks.length})
            </span>
            <div ref={addTrackWrapRef} className="relative">
              <button
                type="button"
                data-gamepad-focusable="true"
                disabled={!activeAnimation}
                onClick={() => setShowAddTrackMenu((v) => !v)}
                className="rpg-btn rpg-btn-gold flex items-center gap-0.5 px-1.5 py-0.5 text-[9px]"
                title="Add new animation track"
              >
                <Plus size={11} />
                <span>Add Track</span>
              </button>
              {showAddTrackMenu && (
                <div className="absolute left-0 top-full z-30 mt-1 w-[178px] rounded border-2 border-[#1a1218] bg-[#2b1f2e] p-1 shadow-xl">
                  <div className="px-1.5 py-0.5 text-[8px] uppercase text-[#c5b593]">
                    Select Property Track
                  </div>
                  {PROPERTY_ORDER.map((prop) => {
                    const meta = FRAME_TRACK_PROPERTY_META[prop];
                    return (
                      <button
                        key={prop}
                        type="button"
                        onClick={() => {
                          onAddTrack(prop);
                          setShowAddTrackMenu(false);
                        }}
                        className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[10px] text-[#f5ebd1] hover:bg-[#403044]"
                      >
                        <span style={{ color: getTrackColor(prop) }}>{renderPropertyIcon(prop)}</span>
                        <span className="truncate">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Track Rows */}
          <div
            ref={trackListScrollRef}
            onScroll={handleTrackListScroll}
            className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
          >
            {tracks.length === 0 ? (
              <div className="p-3 text-[10px] text-[#c5b593]">
                No tracks yet. Click &ldquo;+ Add Track&rdquo; above.
              </div>
            ) : (
              tracks.map((track) => {
                const isSelected = track.id === selectedTrackId;
                const color = getTrackColor(track.property);
                const isDiscrete =
                  track.updateMode === 'discrete' ||
                  track.property === 'sprite' ||
                  track.property === 'audio';
                return (
                  <div
                    key={track.id}
                    onClick={() => onSelectTrack(track.id)}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    className={`flex cursor-pointer items-center gap-1.5 border-b border-[#403044]/60 px-1.5 transition-colors ${
                      isSelected ? 'bg-[#34263a]' : 'hover:bg-[#2b1f2e]'
                    }`}
                  >
                    <span className="shrink-0" style={{ color }}>
                      {renderPropertyIcon(track.property)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10px] font-bold text-[#f5ebd1]">
                        {track.name}
                      </div>
                      <div className="text-[8px] text-[#c5b593]">
                        {track.keyframes.length} keys · {isDiscrete ? 'Discrete' : 'Interp'}
                      </div>
                    </div>
                    {track.property !== 'sprite' && track.property !== 'audio' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTrackUpdateMode(track.id);
                        }}
                        className="rounded border border-[#1a1218] bg-[#18111d] px-1 py-0.5 text-[8px] text-[#d5b268]"
                        title="Toggle Continuous vs Discrete interpolation"
                      >
                        {isDiscrete ? 'Step' : 'Cont'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTrackMute(track.id);
                      }}
                      className={`rounded p-1 ${
                        track.muted ? 'text-red-400' : 'text-[#c5b593] hover:text-[#f5ebd1]'
                      }`}
                      title={track.muted ? 'Unmute Track' : 'Mute Track'}
                    >
                      {track.muted ? <EyeOff size={12} /> : <Eye size={12} />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTrack(track.id);
                      }}
                      className="rounded p-1 text-[#c5b593] hover:text-red-400"
                      title="Delete Track"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Canvas Keyframe Timeline & Scrubbing Bar */}
        <div
          ref={timelineScrollRef}
          onScroll={handleTimelineScroll}
          className="relative min-h-0 flex-1 overflow-auto bg-[var(--ui-well-bg)]"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onDoubleClick={handleCanvasDoubleClick}
            className="block cursor-crosshair select-none"
            style={{ touchAction: 'none' }}
          />
        </div>
      </div>
    </div>
  );
};
