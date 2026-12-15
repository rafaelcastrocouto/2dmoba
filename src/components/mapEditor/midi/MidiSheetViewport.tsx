import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  Circle,
  Grid,
  Play,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  MapAudioSample,
  MapMidiInstrument,
  MapMidiNote,
  MapMidiSong,
  MidiQuantizeGrid,
} from '../../../game/constants';
import { getSpriteDataUrl } from '../../../game/sprites';
import type { EditorToolId } from '../types';
import {
  BASS_LINE_MIDIS,
  formatStepBeatLabel,
  getQuantizeStepSize,
  isAccidentalMidi,
  MIDI_MAX_NOTE,
  MIDI_MIN_NOTE,
  MidiInputDeviceInfo,
  midiToNoteName,
  MIDDLE_C_MIDI,
  QUANTIZE_OPTIONS,
  quantizeStep,
  STAFF_TOTAL_SEMITONES,
  TREBLE_LINE_MIDIS,
} from './midiUtils';
import type { ProceduralSongStyle } from './snesPresets';

interface MidiSheetViewportProps {
  song: MapMidiSong;
  audioSamples: MapAudioSample[];
  activeInstrumentId: string;
  activeTool: EditorToolId;
  zoom: number;
  isPlaying: boolean;
  playheadStep: number;
  cursorStep: number;
  metronomeEnabled: boolean;
  isMidiRecording: boolean;
  midiSupported: boolean;
  midiAccessGranted: boolean;
  midiDevices: MidiInputDeviceInfo[];
  selectedMidiDeviceId: string;
  midiAuditionEnabled: boolean;
  lastMidiEventLabel: string;
  activePressedMidis: number[];
  selectedNoteId: string | null;
  onSelectInstrument: (instrumentId: string) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onChangeBpm: (bpm: number) => void;
  onChangeTotalBars: (bars: number) => void;
  onChangeQuantize: (grid: MidiQuantizeGrid) => void;
  onToggleMetronome: () => void;
  onToggleMidiRecording: () => void;
  onConnectMidi: () => void;
  onSelectMidiDevice: (deviceId: string) => void;
  onToggleMidiAudition: () => void;
  onSetCursorStep: (step: number) => void;
  onSelectNote: (noteId: string | null) => void;
  onAddNote: (midi: number, step: number, durationSteps?: number) => string;
  onMoveNote: (noteId: string, midi: number, step: number) => void;
  onDeleteNote: (noteId: string) => void;
  onAuditionMidi: (midi: number, instrumentId?: string, velocity?: number) => void;
  onGenerateSong: (style: ProceduralSongStyle) => void;
  onQuantizeAllNotes: () => void;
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

const ROW_HEIGHT_BASE = 18;
const STEP_WIDTH_BASE = 26;
const LEFT_GUTTER_PX = 58;
const RULER_HEIGHT_PX = 26;

const INSTRUMENT_ACCENTS = [
  '#d97706',
  '#2563eb',
  '#ca8a04',
  '#dc2626',
  '#059669',
  '#9333ea',
  '#0891b2',
];

const TREBLE_SET = new Set<number>(TREBLE_LINE_MIDIS);
const BASS_SET = new Set<number>(BASS_LINE_MIDIS);

type SheetZone = 'corner' | 'ruler' | 'gutter' | 'sheet';

interface ResolvedSheetPoint {
  zone: SheetZone;
  viewX: number;
  viewY: number;
  sheetX: number;
  sheetY: number;
  midi: number;
  rawStep: number;
  step: number;
  inSheetBounds: boolean;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export const MidiSheetViewport: React.FC<MidiSheetViewportProps> = ({
  song,
  activeInstrumentId,
  activeTool,
  zoom,
  isPlaying,
  playheadStep,
  cursorStep,
  metronomeEnabled,
  isMidiRecording,
  midiSupported,
  midiAccessGranted,
  midiDevices,
  selectedMidiDeviceId,
  midiAuditionEnabled,
  lastMidiEventLabel,
  activePressedMidis,
  selectedNoteId,
  onSelectInstrument,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onChangeBpm,
  onChangeTotalBars,
  onChangeQuantize,
  onToggleMetronome,
  onToggleMidiRecording,
  onConnectMidi,
  onSelectMidiDevice,
  onToggleMidiAudition,
  onSetCursorStep,
  onSelectNote,
  onAddNote,
  onMoveNote,
  onDeleteNote,
  onAuditionMidi,
  onGenerateSong,
  onQuantizeAllNotes,
  onStartMiddlePan,
  onStartTouchPan,
}) => {
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteImgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const localMiddlePanRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const [canvasViewport, setCanvasViewport] = useState<{ w: number; h: number }>({
    w: 640,
    h: 360,
  });
  const [spriteLoadTick, setSpriteLoadTick] = useState(0);
  const [hoverPos, setHoverPos] = useState<{ midi: number; step: number } | null>(null);
  const [hoveredNoteId, setHoveredNoteId] = useState<string | null>(null);
  const [hoverZone, setHoverZone] = useState<SheetZone>('sheet');
  const [generateStyle, setGenerateStyle] = useState<ProceduralSongStyle>('overworld');

  const dragNoteRef = useRef<{
    pointerId: number;
    noteId: string;
    instrumentId: string;
    origMidi: number;
    origStep: number;
    startRawStep: number;
    lastMidi: number;
    lastStep: number;
    mode: 'move' | 'draw' | 'erase' | 'ruler' | 'gutter';
  } | null>(null);
  const rafDrawIdRef = useRef<number | null>(null);

  const pressedSet = useMemo(() => new Set(activePressedMidis), [activePressedMidis]);

  const rowH = Math.max(13, Math.round(ROW_HEIGHT_BASE * Math.max(0.75, Math.min(1.6, zoom))));
  const stepW = Math.max(18, Math.round(STEP_WIDTH_BASE * Math.max(0.7, Math.min(2.1, zoom))));
  const totalSteps = Math.max(16, (song.totalBars || 8) * (song.stepsPerBar || 16));
  const sheetWidth = totalSteps * stepW;
  const sheetHeight = STAFF_TOTAL_SEMITONES * rowH;

  const instrumentMap = useMemo(() => {
    const map = new Map<string, { inst: MapMidiInstrument; index: number }>();
    song.instruments.forEach((inst, idx) => map.set(inst.id, { inst, index: idx }));
    return map;
  }, [song.instruments]);

  const activeMidiSet = useMemo(() => {
    const activeSet = new Set<number>(pressedSet);
    if (isPlaying) {
      for (const n of song.notes) {
        const dur = n.durationSteps ?? 1.5;
        if (playheadStep >= n.step && playheadStep < n.step + dur) {
          activeSet.add(n.midi);
        }
      }
    }
    return activeSet;
  }, [pressedSet, isPlaying, playheadStep, song.notes]);

  const pianoKeys = useMemo(() => {
    const list: number[] = [];
    for (let m = MIDI_MIN_NOTE; m <= MIDI_MAX_NOTE; m++) {
      list.push(m);
    }
    return list;
  }, []);

  const gridLines = useMemo(() => {
    const qStep = Math.max(0.5, getQuantizeStepSize(song.quantize));
    const subs: number[] = [];
    for (let s = 0; s < totalSteps; s += qStep) {
      subs.push(Number(s.toFixed(3)));
    }
    return subs;
  }, [song.quantize, totalSteps]);

  // Preload instrument sprite icons into Image cache for <canvas> note rendering
  useEffect(() => {
    const cache = spriteImgCacheRef.current;
    for (const inst of song.instruments) {
      const url = getSpriteDataUrl(inst.spriteKey);
      if (!url || cache.has(url)) continue;
      const img = new Image();
      img.onload = () => setSpriteLoadTick((t) => t + 1);
      img.onerror = () => {
        // fallback glyph will be drawn
      };
      img.src = url;
      cache.set(url, img);
    }
  }, [song.instruments]);

  // Measure sheet scroll viewport size for sticky <canvas>
  useLayoutEffect(() => {
    const el = sheetScrollRef.current;
    if (!el) return;
    const syncSize = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      setCanvasViewport((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  // Center around middle C / treble clef on first mount
  useEffect(() => {
    const el = sheetScrollRef.current;
    if (!el) return;
    const middleY = (MIDI_MAX_NOTE - 68) * rowH - el.clientHeight * 0.45;
    el.scrollTop = Math.max(0, middleY);
  }, []);

  // Keep playhead scrolled into view gently during playback
  useEffect(() => {
    if (!isPlaying) return;
    const el = sheetScrollRef.current;
    if (!el) return;
    const x = playheadStep * stepW;
    const visLeft = el.scrollLeft;
    const visRight = visLeft + el.clientWidth - LEFT_GUTTER_PX;
    if (x < visLeft + 24 || x > visRight - 48) {
      el.scrollLeft = Math.max(0, x - 80);
    }
  }, [isPlaying, Math.floor(playheadStep / 4), stepW]);

  // Local middle-pan fallback when onStartMiddlePan prop isn't provided
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const pan = localMiddlePanRef.current;
      const el = sheetScrollRef.current;
      if (!pan || !el) return;
      el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
      el.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
    };
    const onUp = () => {
      localMiddlePanRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const drawCanvas = useCallback(() => {
    const canvas = sheetCanvasRef.current;
    const scrollEl = sheetScrollRef.current;
    if (!canvas || !scrollEl) return;

    const viewW = Math.max(1, canvasViewport.w);
    const viewH = Math.max(1, canvasViewport.h);
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const pixelW = Math.max(1, Math.round(viewW * dpr));
    const pixelH = Math.max(1, Math.round(viewH * dpr));
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scrollLeft = scrollEl.scrollLeft;
    const scrollTop = scrollEl.scrollTop;
    const stepsPerBar = song.stepsPerBar || 16;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Outer background
    ctx.fillStyle = '#1e1824';
    ctx.fillRect(0, 0, viewW, viewH);

    // ------------------------------------------------------------------
    // 1. Main Scrollable Musical Score Sheet Area
    // ------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      LEFT_GUTTER_PX,
      RULER_HEIGHT_PX,
      Math.max(0, viewW - LEFT_GUTTER_PX),
      Math.max(0, viewH - RULER_HEIGHT_PX)
    );
    ctx.clip();

    const originX = LEFT_GUTTER_PX - scrollLeft;
    const originY = RULER_HEIGHT_PX - scrollTop;

    // Parchment sheet surface
    ctx.fillStyle = '#f7eed7';
    ctx.fillRect(originX, originY, sheetWidth, sheetHeight);

    const visibleMinRow = Math.max(
      0,
      Math.floor((scrollTop - rowH) / rowH)
    );
    const visibleMaxRow = Math.min(
      STAFF_TOTAL_SEMITONES - 1,
      Math.ceil((scrollTop + (viewH - RULER_HEIGHT_PX) + rowH) / rowH)
    );

    // Pitch row bands + 5-line Treble & Bass stave lines
    for (let rowIdx = visibleMinRow; rowIdx <= visibleMaxRow; rowIdx++) {
      const midi = MIDI_MAX_NOTE - rowIdx;
      const y = originY + rowIdx * rowH;
      const isAcc = isAccidentalMidi(midi);
      const isMiddleC = midi === MIDDLE_C_MIDI;
      const isStaffLine = TREBLE_SET.has(midi) || BASS_SET.has(midi);
      const isHoveredRow = hoverPos?.midi === midi;

      if (isHoveredRow) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.20)';
        ctx.fillRect(originX, y, sheetWidth, rowH);
      } else if (isAcc) {
        ctx.fillStyle = 'rgba(227, 212, 180, 0.55)';
        ctx.fillRect(originX, y, sheetWidth, rowH);
      } else if (isMiddleC) {
        ctx.fillStyle = 'rgba(243, 222, 174, 0.45)';
        ctx.fillRect(originX, y, sheetWidth, rowH);
      }

      if (isStaffLine) {
        ctx.fillStyle = 'rgba(46, 34, 23, 0.75)';
        ctx.fillRect(originX, y + rowH / 2 - 0.75, sheetWidth, 1.5);
      }
      if (isMiddleC) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(138, 106, 71, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(originX, y + rowH / 2);
        ctx.lineTo(originX + sheetWidth, y + rowH / 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Vertical quantized subdivisions, beats, & bar dividers
    const minVisibleSheetX = Math.max(0, scrollLeft - stepW);
    const maxVisibleSheetX = Math.min(sheetWidth, scrollLeft + (viewW - LEFT_GUTTER_PX) + stepW);

    for (const stepVal of gridLines) {
      const sx = stepVal * stepW;
      if (sx < minVisibleSheetX || sx > maxVisibleSheetX) continue;
      const x = originX + sx;
      const isBar = Math.abs(stepVal % stepsPerBar) < 0.01;
      const isBeat = Math.abs(stepVal % 4) < 0.01;
      ctx.strokeStyle = isBar
        ? 'rgba(63, 44, 29, 0.8)'
        : isBeat
          ? 'rgba(107, 82, 55, 0.45)'
          : 'rgba(163, 139, 109, 0.25)';
      ctx.lineWidth = isBar ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, originY);
      ctx.lineTo(x, originY + sheetHeight);
      ctx.stroke();
    }

    // Hover quantize ghost stamp
    if (hoverPos && activeTool !== 'eraser' && activeTool !== 'select' && !hoveredNoteId) {
      const gx = originX + hoverPos.step * stepW;
      const gy = originY + (MIDI_MAX_NOTE - hoverPos.midi) * rowH;
      ctx.save();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      drawRoundedRectPath(ctx, gx + 1, gy + 1, Math.max(8, stepW - 2), Math.max(10, rowH - 2), 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Placed Sprite Stamp Notes
    const spriteCache = spriteImgCacheRef.current;
    ctx.imageSmoothingEnabled = false;
    for (const note of song.notes) {
      if (note.midi < MIDI_MIN_NOTE || note.midi > MIDI_MAX_NOTE) continue;
      const leftPx = originX + note.step * stepW;
      const durPx = Math.max(stepW, (note.durationSteps ?? 1) * stepW);
      if (leftPx + durPx < LEFT_GUTTER_PX - 12 || leftPx > viewW + 12) continue;

      const topPx = originY + (MIDI_MAX_NOTE - note.midi) * rowH + 1;
      const boxH = Math.max(12, rowH - 2);
      if (topPx + boxH < RULER_HEIGHT_PX - 8 || topPx > viewH + 8) continue;

      const mapped = instrumentMap.get(note.instrumentId);
      const inst = mapped?.inst;
      const accent = INSTRUMENT_ACCENTS[(mapped?.index ?? 0) % INSTRUMENT_ACCENTS.length];
      const spriteUrl = inst ? getSpriteDataUrl(inst.spriteKey) : '';
      const isSelected = note.id === selectedNoteId;
      const isHovered = note.id === hoveredNoteId;
      const isNoteHit =
        isPlaying &&
        playheadStep >= note.step &&
        playheadStep < note.step + Math.max(0.75, note.durationSteps ?? 1);
      const accidental = isAccidentalMidi(note.midi);

      const expand = isNoteHit ? 1.5 : 0;
      const bx = leftPx - expand;
      const by = topPx - expand;
      const bw = Math.max(12, durPx - 2 + expand * 2);
      const bh = boxH + expand * 2;

      ctx.save();
      if (inst?.muted) ctx.globalAlpha = 0.35;

      // Note fill & border
      ctx.fillStyle = isNoteHit ? `${accent}7a` : `${accent}3d`;
      drawRoundedRectPath(ctx, bx, by, bw, bh, 3);
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#111827' : isHovered ? '#fde047' : accent;
      ctx.lineWidth = isSelected ? 2.2 : isHovered ? 1.8 : 1.1;
      ctx.stroke();

      // Sprite icon or fallback note glyph
      const iconSize = Math.max(11, rowH - 3);
      const iconX = bx + 2;
      const iconY = by + (bh - iconSize) / 2;
      const cachedImg = spriteUrl ? spriteCache.get(spriteUrl) : undefined;
      if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(cachedImg, iconX, iconY, iconSize, iconSize);
      } else {
        ctx.fillStyle = accent;
        ctx.font = `bold ${Math.max(10, Math.round(rowH * 0.7))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', iconX + iconSize / 2, by + bh / 2);
      }

      if (accidental) {
        const badgeW = 7;
        const badgeH = 8;
        const badgeX = iconX + iconSize - badgeW + 2;
        const badgeY = Math.max(by - 2, iconY - 1);
        ctx.fillStyle = '#1f1624';
        ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        ctx.fillStyle = '#fde08a';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('#', badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
      }

      ctx.restore();
    }

    // Step Record Cursor Line
    const cursorViewX = originX + cursorStep * stepW;
    if (cursorViewX >= LEFT_GUTTER_PX - 4 && cursorViewX <= viewW + 4) {
      ctx.fillStyle = 'rgba(2, 132, 199, 0.72)';
      ctx.fillRect(cursorViewX - 1, originY, 2, sheetHeight);
    }

    // Active Playback Sweep Playhead
    const playheadViewX = originX + playheadStep * stepW;
    if (playheadViewX >= LEFT_GUTTER_PX - 8 && playheadViewX <= viewW + 8) {
      ctx.save();
      ctx.shadowColor = 'rgba(220, 38, 38, 0.65)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(playheadViewX - 1.25, originY, 2.5, sheetHeight);
      ctx.restore();
    }

    ctx.restore(); // end main score clip

    // ------------------------------------------------------------------
    // 2. Sticky Top Measure / Step Ruler
    // ------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.rect(LEFT_GUTTER_PX, 0, Math.max(0, viewW - LEFT_GUTTER_PX), RULER_HEIGHT_PX);
    ctx.clip();

    ctx.fillStyle = '#2b1f33';
    ctx.fillRect(LEFT_GUTTER_PX, 0, Math.max(0, viewW - LEFT_GUTTER_PX), RULER_HEIGHT_PX);

    for (let barIdx = 0; barIdx < song.totalBars; barIdx++) {
      const barLeft = originX + barIdx * stepsPerBar * stepW;
      const barW = stepsPerBar * stepW;
      if (barLeft + barW < LEFT_GUTTER_PX || barLeft > viewW) continue;

      ctx.fillStyle = '#7b6149';
      ctx.fillRect(barLeft, 0, 2, RULER_HEIGHT_PX);

      ctx.fillStyle = '#ffe9b3';
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Bar ${barIdx + 1}`, barLeft + 6, RULER_HEIGHT_PX / 2);

      if (barW >= 82) {
        const beatStart = barIdx * 4 + 1;
        const beatEnd = barIdx * 4 + (stepsPerBar === 12 ? 3 : 4);
        ctx.fillStyle = '#b7ab9a';
        ctx.font = '8px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${beatStart}..${beatEnd}`, barLeft + barW - 6, RULER_HEIGHT_PX / 2);
      }
    }

    // Cursor marker on ruler
    if (cursorViewX >= LEFT_GUTTER_PX - 6 && cursorViewX <= viewW + 6) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cursorViewX - 1, 0, 2, RULER_HEIGHT_PX);
      ctx.beginPath();
      ctx.moveTo(cursorViewX - 4, RULER_HEIGHT_PX - 6);
      ctx.lineTo(cursorViewX + 4, RULER_HEIGHT_PX - 6);
      ctx.lineTo(cursorViewX, RULER_HEIGHT_PX);
      ctx.closePath();
      ctx.fill();
    }

    // Playhead marker on ruler
    if (playheadViewX >= LEFT_GUTTER_PX - 6 && playheadViewX <= viewW + 6) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(playheadViewX - 1, 0, 2, RULER_HEIGHT_PX);
      ctx.beginPath();
      ctx.moveTo(playheadViewX - 4, 0);
      ctx.lineTo(playheadViewX + 4, 0);
      ctx.lineTo(playheadViewX, 6);
      ctx.closePath();
      ctx.fill();
    }

    // Ruler bottom border
    ctx.fillStyle = '#5b4735';
    ctx.fillRect(LEFT_GUTTER_PX, RULER_HEIGHT_PX - 1, Math.max(0, viewW - LEFT_GUTTER_PX), 1);
    ctx.restore();

    // ------------------------------------------------------------------
    // 3. Sticky Left Pitch / Clef Staff Gutter
    // ------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, RULER_HEIGHT_PX, LEFT_GUTTER_PX, Math.max(0, viewH - RULER_HEIGHT_PX));
    ctx.clip();

    ctx.fillStyle = '#f0e4c6';
    ctx.fillRect(0, RULER_HEIGHT_PX, LEFT_GUTTER_PX, Math.max(0, viewH - RULER_HEIGHT_PX));

    for (let rowIdx = visibleMinRow; rowIdx <= visibleMaxRow; rowIdx++) {
      const midi = MIDI_MAX_NOTE - rowIdx;
      const y = originY + rowIdx * rowH;
      const isAcc = isAccidentalMidi(midi);
      const isC = midi % 12 === 0;
      const isTrebleLine = TREBLE_SET.has(midi);
      const isBassLine = BASS_SET.has(midi);
      const isActive = activeMidiSet.has(midi);

      ctx.fillStyle = isActive
        ? '#fde08a'
        : isAcc
          ? '#352a33'
          : isC
            ? '#e7d6af'
            : '#f4ebd3';
      ctx.fillRect(0, y, LEFT_GUTTER_PX - 2, rowH);

      ctx.fillStyle = 'rgba(217, 201, 166, 0.6)';
      ctx.fillRect(0, y + rowH - 1, LEFT_GUTTER_PX - 2, 1);

      ctx.fillStyle = isActive
        ? '#1f1610'
        : isAcc
          ? '#e5d8bf'
          : isC
            ? '#2b1d12'
            : '#4c3928';
      ctx.font = `${isActive || isC ? 'bold ' : ''}9px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(midiToNoteName(midi), 6, y + rowH / 2);

      if (isTrebleLine || isBassLine) {
        ctx.fillStyle = 'rgba(59, 45, 32, 0.7)';
        ctx.fillRect(LEFT_GUTTER_PX - 14, y + rowH / 2 - 0.75, 8, 1.5);
      }
    }

    // Treble & Bass clef watermarks
    ctx.fillStyle = 'rgba(44, 31, 20, 0.65)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `${Math.max(20, Math.round(rowH * 2.3))}px serif`;
    ctx.fillText('𝄞', 4, originY + (MIDI_MAX_NOTE - 76) * rowH);
    ctx.font = `${Math.max(18, Math.round(rowH * 1.9))}px serif`;
    ctx.fillText('𝄢', 4, originY + (MIDI_MAX_NOTE - 58) * rowH);

    // Gutter right border
    ctx.fillStyle = '#6b5237';
    ctx.fillRect(LEFT_GUTTER_PX - 2, RULER_HEIGHT_PX, 2, Math.max(0, viewH - RULER_HEIGHT_PX));
    ctx.restore();

    // ------------------------------------------------------------------
    // 4. Sticky Top-Left Corner Box
    // ------------------------------------------------------------------
    ctx.fillStyle = '#23192b';
    ctx.fillRect(0, 0, LEFT_GUTTER_PX, RULER_HEIGHT_PX);
    ctx.fillStyle = '#5b4735';
    ctx.fillRect(LEFT_GUTTER_PX - 2, 0, 2, RULER_HEIGHT_PX);
    ctx.fillRect(0, RULER_HEIGHT_PX - 1, LEFT_GUTTER_PX, 1);

    ctx.fillStyle = '#fde08a';
    ctx.font = '9px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cornerText = hoverPos
      ? midiToNoteName(hoverPos.midi)
      : stepsPerBar === 12
        ? '3/4'
        : '4/4';
    ctx.fillText(cornerText, (LEFT_GUTTER_PX - 2) / 2, RULER_HEIGHT_PX / 2);

    ctx.restore();
  }, [
    canvasViewport,
    song,
    rowH,
    stepW,
    sheetWidth,
    sheetHeight,
    gridLines,
    hoverPos,
    hoveredNoteId,
    activeTool,
    instrumentMap,
    selectedNoteId,
    isPlaying,
    playheadStep,
    cursorStep,
    activeMidiSet,
    spriteLoadTick,
  ]);

  const scheduleDraw = useCallback(() => {
    if (rafDrawIdRef.current !== null) return;
    rafDrawIdRef.current = window.requestAnimationFrame(() => {
      rafDrawIdRef.current = null;
      drawCanvas();
    });
  }, [drawCanvas]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  useEffect(() => {
    return () => {
      if (rafDrawIdRef.current !== null) {
        window.cancelAnimationFrame(rafDrawIdRef.current);
      }
    };
  }, []);

  const resolveSheetPoint = (clientX: number, clientY: number): ResolvedSheetPoint | null => {
    const el = sheetScrollRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const viewX = clientX - rect.left;
    const viewY = clientY - rect.top;

    const rawSheetX = viewX + el.scrollLeft - LEFT_GUTTER_PX;
    const rawSheetY = viewY + el.scrollTop - RULER_HEIGHT_PX;
    const sheetX = Math.max(0, Math.min(sheetWidth, rawSheetX));
    const sheetY = Math.max(0, Math.min(sheetHeight, rawSheetY));
    const rowIdx = Math.max(0, Math.min(STAFF_TOTAL_SEMITONES - 1, Math.floor(sheetY / rowH)));
    const midi = MIDI_MAX_NOTE - rowIdx;
    const rawStep = Math.max(0, Math.min(totalSteps - 0.125, sheetX / stepW));
    const step = quantizeStep(rawStep, song.quantize, totalSteps);
    const inSheetBounds =
      rawSheetX >= 0 && rawSheetY >= 0 && rawSheetX <= sheetWidth && rawSheetY <= sheetHeight;

    let zone: SheetZone = 'sheet';
    if (viewX < LEFT_GUTTER_PX && viewY < RULER_HEIGHT_PX) {
      zone = 'corner';
    } else if (viewX >= LEFT_GUTTER_PX && viewY < RULER_HEIGHT_PX) {
      zone = 'ruler';
    } else if (viewX < LEFT_GUTTER_PX && viewY >= RULER_HEIGHT_PX) {
      zone = 'gutter';
    }

    return {
      zone,
      viewX,
      viewY,
      sheetX: rawSheetX,
      sheetY: rawSheetY,
      midi,
      rawStep,
      step,
      inSheetBounds,
    };
  };

  const findNoteAtPoint = (
    sheetX: number,
    sheetY: number,
    isTouch: boolean
  ): MapMidiNote | null => {
    if (sheetX < -10 || sheetY < -10 || sheetX > sheetWidth + 10 || sheetY > sheetHeight + 10) {
      return null;
    }
    const padX = isTouch ? 7 : 2;
    const padY = isTouch ? Math.max(4, Math.round(rowH * 0.28)) : 1;

    let best: MapMidiNote | null = null;
    let bestScore = Infinity;

    for (const note of song.notes) {
      if (note.midi < MIDI_MIN_NOTE || note.midi > MIDI_MAX_NOTE) continue;
      const left = note.step * stepW;
      const top = (MIDI_MAX_NOTE - note.midi) * rowH + 1;
      const width = Math.max(stepW, (note.durationSteps ?? 1) * stepW) - 2;
      const height = Math.max(12, rowH - 2);
      if (
        sheetX < left - padX ||
        sheetX > left + width + padX ||
        sheetY < top - padY ||
        sheetY > top + height + padY
      ) {
        continue;
      }

      const exactRow = sheetY >= top - 1 && sheetY <= top + height + 1;
      const cx = left + width / 2;
      const cy = top + height / 2;
      const distSq = (sheetX - cx) * (sheetX - cx) + (sheetY - cy) * (sheetY - cy) * 3;
      let score = distSq;
      if (!exactRow) score += 10000;
      if (note.id === selectedNoteId) score -= 500;
      if (note.instrumentId === activeInstrumentId) score -= 250;

      if (score < bestScore) {
        bestScore = score;
        best = note;
      }
    }

    return best;
  };

  const beginMiddlePan = (clientX: number, clientY: number) => {
    const el = sheetScrollRef.current;
    if (!el) return;
    if (onStartMiddlePan) {
      onStartMiddlePan(clientX, clientY, el);
      return;
    }
    localMiddlePanRef.current = {
      startX: clientX,
      startY: clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      beginMiddlePan(e.clientX, e.clientY);
      return;
    }

    const pt = resolveSheetPoint(e.clientX, e.clientY);
    if (!pt) return;
    const isTouch = e.pointerType === 'touch';

    const captureCanvas = () => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
    };

    if (pt.zone === 'corner') {
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, sheetScrollRef.current);
      }
      return;
    }

    if (pt.zone === 'ruler') {
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, sheetScrollRef.current, () => {
          if (pt.sheetX >= 0 && pt.sheetX <= sheetWidth) {
            onSetCursorStep(pt.step);
          }
        });
        return;
      }
      if (e.button === 0 && pt.sheetX >= 0 && pt.sheetX <= sheetWidth) {
        onSetCursorStep(pt.step);
        captureCanvas();
        dragNoteRef.current = {
          pointerId: e.pointerId,
          noteId: '',
          instrumentId: activeInstrumentId,
          origMidi: pt.midi,
          origStep: pt.step,
          startRawStep: pt.rawStep,
          lastMidi: pt.midi,
          lastStep: pt.step,
          mode: 'ruler',
        };
      }
      return;
    }

    if (pt.zone === 'gutter') {
      if (isTouch && onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, sheetScrollRef.current, () => {
          if (pt.sheetY >= 0 && pt.sheetY <= sheetHeight) {
            onAuditionMidi(pt.midi, activeInstrumentId, 0.85);
          }
        });
        return;
      }
      if (e.button === 0 && pt.sheetY >= 0 && pt.sheetY <= sheetHeight) {
        onAuditionMidi(pt.midi, activeInstrumentId, 0.85);
        captureCanvas();
        dragNoteRef.current = {
          pointerId: e.pointerId,
          noteId: '',
          instrumentId: activeInstrumentId,
          origMidi: pt.midi,
          origStep: pt.step,
          startRawStep: pt.rawStep,
          lastMidi: pt.midi,
          lastStep: pt.step,
          mode: 'gutter',
        };
      }
      return;
    }

    // Main Note Sheet
    const hit = pt.inSheetBounds ? findNoteAtPoint(pt.sheetX, pt.sheetY, isTouch) : null;

    if (isTouch) {
      if (hit) {
        if (activeTool === 'eraser') {
          onDeleteNote(hit.id);
          return;
        }
        onSelectNote(hit.id);
        setHoveredNoteId(hit.id);
        onAuditionMidi(hit.midi, hit.instrumentId, hit.velocity);
        captureCanvas();
        dragNoteRef.current = {
          pointerId: e.pointerId,
          noteId: hit.id,
          instrumentId: hit.instrumentId,
          origMidi: hit.midi,
          origStep: hit.step,
          startRawStep: pt.rawStep,
          lastMidi: hit.midi,
          lastStep: hit.step,
          mode: 'move',
        };
        return;
      }

      if (onStartTouchPan) {
        onStartTouchPan(e.clientX, e.clientY, e.pointerId, sheetScrollRef.current, () => {
          if (!pt.inSheetBounds) return;
          if (activeTool === 'select') {
            onSelectNote(null);
            onSetCursorStep(pt.step);
          } else if (activeTool !== 'eraser') {
            const qStepSize = Math.max(1, Math.min(4, Math.round(getQuantizeStepSize(song.quantize))));
            onAddNote(pt.midi, pt.step, qStepSize);
            onSetCursorStep(pt.step);
            onAuditionMidi(pt.midi, activeInstrumentId, 0.9);
          }
        });
      }
      return;
    }

    if (!pt.inSheetBounds) return;

    // Right click always erases
    if (e.button === 2 || activeTool === 'eraser') {
      if (hit) {
        onDeleteNote(hit.id);
      }
      captureCanvas();
      dragNoteRef.current = {
        pointerId: e.pointerId,
        noteId: '',
        instrumentId: activeInstrumentId,
        origMidi: pt.midi,
        origStep: pt.step,
        startRawStep: pt.rawStep,
        lastMidi: pt.midi,
        lastStep: pt.step,
        mode: 'erase',
      };
      return;
    }

    if (e.button !== 0) return;

    if (activeTool === 'select') {
      if (hit) {
        onSelectNote(hit.id);
        onAuditionMidi(hit.midi, hit.instrumentId, hit.velocity);
        captureCanvas();
        dragNoteRef.current = {
          pointerId: e.pointerId,
          noteId: hit.id,
          instrumentId: hit.instrumentId,
          origMidi: hit.midi,
          origStep: hit.step,
          startRawStep: pt.rawStep,
          lastMidi: hit.midi,
          lastStep: hit.step,
          mode: 'move',
        };
      } else {
        onSelectNote(null);
        onSetCursorStep(pt.step);
      }
      return;
    }

    // Brush / Stamp tool on mouse: clicking existing note of active instrument toggles delete; dragging another note moves? Keep active toggle delete
    if (hit && hit.instrumentId === activeInstrumentId) {
      onDeleteNote(hit.id);
      return;
    }

    const qStepSize = Math.max(1, Math.min(4, Math.round(getQuantizeStepSize(song.quantize))));
    const newId = onAddNote(pt.midi, pt.step, qStepSize);
    onSetCursorStep(pt.step);
    onAuditionMidi(pt.midi, activeInstrumentId, 0.9);
    captureCanvas();
    dragNoteRef.current = {
      pointerId: e.pointerId,
      noteId: newId,
      instrumentId: activeInstrumentId,
      origMidi: pt.midi,
      origStep: pt.step,
      startRawStep: pt.rawStep,
      lastMidi: pt.midi,
      lastStep: pt.step,
      mode: 'draw',
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = resolveSheetPoint(e.clientX, e.clientY);
    if (!pt) {
      setHoverPos(null);
      setHoveredNoteId(null);
      return;
    }

    setHoverZone(pt.zone);

    if (pt.zone === 'sheet' && pt.inSheetBounds) {
      setHoverPos({ midi: pt.midi, step: pt.step });
      if (!dragNoteRef.current) {
        const hoverHit = findNoteAtPoint(pt.sheetX, pt.sheetY, e.pointerType === 'touch');
        setHoveredNoteId(hoverHit?.id ?? null);
      }
    } else if (pt.zone === 'gutter' && pt.sheetY >= 0 && pt.sheetY <= sheetHeight) {
      setHoverPos({ midi: pt.midi, step: cursorStep });
      setHoveredNoteId(null);
    } else {
      setHoverPos(null);
      setHoveredNoteId(null);
    }

    const drag = dragNoteRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;

    if (drag.mode === 'ruler') {
      if (pt.sheetX >= 0 && pt.sheetX <= sheetWidth) {
        onSetCursorStep(pt.step);
      }
      return;
    }

    if (drag.mode === 'gutter') {
      if (pt.sheetY >= 0 && pt.sheetY <= sheetHeight && pt.midi !== drag.lastMidi) {
        drag.lastMidi = pt.midi;
        onAuditionMidi(pt.midi, activeInstrumentId, 0.85);
      }
      return;
    }

    if (drag.mode === 'erase') {
      if (pt.inSheetBounds) {
        const hit = findNoteAtPoint(pt.sheetX, pt.sheetY, e.pointerType === 'touch');
        if (hit) onDeleteNote(hit.id);
      }
      return;
    }

    if (drag.mode === 'move' || drag.mode === 'draw') {
      const clampedMidi = pt.midi;
      const targetStep =
        drag.mode === 'move'
          ? quantizeStep(
              Math.max(0, Math.min(totalSteps - 0.125, drag.origStep + (pt.rawStep - drag.startRawStep))),
              song.quantize,
              totalSteps
            )
          : pt.step;

      if (clampedMidi !== drag.lastMidi || Math.abs(targetStep - drag.lastStep) > 0.01) {
        onMoveNote(drag.noteId, clampedMidi, targetStep);
        if (clampedMidi !== drag.lastMidi) {
          onAuditionMidi(clampedMidi, drag.instrumentId, 0.85);
        }
        drag.lastMidi = clampedMidi;
        drag.lastStep = targetStep;
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragNoteRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    dragNoteRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const hoveredNoteObj = useMemo(
    () => (hoveredNoteId ? song.notes.find((n) => n.id === hoveredNoteId) ?? null : null),
    [hoveredNoteId, song.notes]
  );

  const hoveredNoteTitle = hoveredNoteObj
    ? `${instrumentMap.get(hoveredNoteObj.instrumentId)?.inst.name ?? 'Note'} · ${midiToNoteName(
        hoveredNoteObj.midi
      )} · ${formatStepBeatLabel(hoveredNoteObj.step, song.stepsPerBar)}`
    : undefined;

  const canvasCursor =
    dragNoteRef.current?.mode === 'move'
      ? 'grabbing'
      : hoverZone === 'ruler' || hoverZone === 'gutter'
        ? 'pointer'
        : activeTool === 'eraser'
          ? 'not-allowed'
          : hoveredNoteId
            ? activeTool === 'select'
              ? 'grab'
              : 'pointer'
            : activeTool === 'select'
              ? 'default'
              : 'crosshair';

  return (
    <div className="h-full w-full flex flex-col bg-[#140f19] overflow-hidden select-none">
      {/* Row 1: Mario Paint Transport, Tempo, Quantize & Song Generator */}
      <div className="px-2.5 py-1.5 bg-[#1b1421] border-b border-[#4d3c2b] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`rpg-btn px-2.5 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              isPlaying ? 'rpg-btn-active' : 'rpg-btn-gold'
            }`}
          >
            {isPlaying ? <Square size={12} /> : <Play size={12} />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            title="Stop & rewind to start"
            className="rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Square size={11} />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-pressed={song.loop}
            title="Toggle loop playback"
            className={`rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              song.loop ? 'rpg-btn-active' : ''
            }`}
          >
            <Repeat size={12} />
            <span>Loop</span>
          </button>

          <button
            type="button"
            onClick={onToggleMetronome}
            aria-pressed={metronomeEnabled}
            title="Metronome beat click"
            className={`rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              metronomeEnabled ? 'rpg-btn-active' : ''
            }`}
          >
            <span>Click</span>
          </button>

          <label className="inline-flex items-center gap-1 text-[10px] text-[#e6dccb] ml-1 whitespace-nowrap shrink-0">
            <span className="text-[#c7a76b]">BPM</span>
            <input
              type="number"
              min={40}
              max={240}
              value={song.bpm}
              onChange={(e) => onChangeBpm(Number(e.target.value))}
              aria-label="Tempo BPM"
              className="rpg-well w-12 px-1 py-0.5 text-center font-rpg-num text-[#ffe9b3] text-[10px]"
            />
          </label>

          <label className="inline-flex items-center gap-1 text-[10px] text-[#e6dccb] whitespace-nowrap shrink-0">
            <span className="text-[#c7a76b]">Bars</span>
            <input
              type="number"
              min={2}
              max={32}
              value={song.totalBars}
              onChange={(e) => onChangeTotalBars(Number(e.target.value))}
              aria-label="Bars"
              className="rpg-well w-11 px-1 py-0.5 text-center font-rpg-num text-[#ffe9b3] text-[10px]"
            />
          </label>

          <label className="inline-flex items-center gap-1 text-[10px] text-[#e6dccb] whitespace-nowrap shrink-0">
            <Grid size={12} className="text-[#e6b85f]" />
            <select
              value={song.quantize}
              onChange={(e) => onChangeQuantize(e.target.value as MidiQuantizeGrid)}
              aria-label="Quantization grid"
              className="rpg-well px-1.5 py-0.5 text-[10px] text-[#ffe9b3]"
            >
              {QUANTIZE_OPTIONS.map((q) => (
                <option key={q.id} value={q.id}>
                  Q: {q.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onQuantizeAllNotes}
            title="Snap all existing notes to the selected Quantize grid"
            className="rpg-btn px-2 py-1 text-[10px] whitespace-nowrap shrink-0"
          >
            Snap All
          </button>
        </div>

        {/* Compose / Generate Motif */}
        <div className="flex items-center gap-1 shrink-0">
          <select
            value={generateStyle}
            onChange={(e) => setGenerateStyle(e.target.value as ProceduralSongStyle)}
            aria-label="Song generator style"
            className="rpg-well px-1.5 py-1 text-[10px] text-[#ffe9b3]"
          >
            <option value="overworld">Style: Overworld</option>
            <option value="adventure">Style: Adventure</option>
            <option value="dungeon">Style: Dungeon</option>
            <option value="fanfare">Style: Fanfare</option>
          </select>
          <button
            type="button"
            onClick={() => onGenerateSong(generateStyle)}
            title="Generate a fresh melody & rhythm arrangement onto the sheet"
            className="rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 text-[#fde08a] whitespace-nowrap shrink-0"
          >
            <Sparkles size={12} />
            <span>Generate</span>
          </button>
        </div>
      </div>

      {/* Row 2: Stamp Palette (Sprite Icons x Samples) + MIDI Device & Record Strip */}
      <div className="px-2.5 py-1.5 bg-[#17111c] border-b border-[#4d3c2b] flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Stamp Icons Palette (Mario Paint style) */}
        <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
          <span className="text-[9px] uppercase tracking-wider text-[#c7a76b] mr-1 shrink-0">
            Stamps:
          </span>
          {song.instruments.map((inst, idx) => {
            const active = inst.id === activeInstrumentId;
            const spriteUrl = getSpriteDataUrl(inst.spriteKey);
            const accent = INSTRUMENT_ACCENTS[idx % INSTRUMENT_ACCENTS.length];
            return (
              <button
                key={inst.id}
                type="button"
                onClick={() => {
                  onSelectInstrument(inst.id);
                  onAuditionMidi(60 + (inst.transpose ?? 0), inst.id, 0.85);
                }}
                title={`${inst.name} (Sample: ${inst.sampleId})`}
                className={`rpg-btn h-7 px-2 inline-flex items-center gap-1.5 text-[10px] whitespace-nowrap shrink-0 ${
                  active ? 'rpg-btn-active' : ''
                }`}
                style={{
                  borderColor: active ? accent : undefined,
                }}
              >
                <span
                  className="w-4 h-4 flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${accent}33` }}
                >
                  {spriteUrl ? (
                    <img
                      src={spriteUrl}
                      alt={inst.name}
                      className="pixel-img w-3.5 h-3.5 object-contain"
                    />
                  ) : (
                    <span className="text-[9px]">♪</span>
                  )}
                </span>
                <span className={inst.muted ? 'line-through opacity-55' : ''}>{inst.name}</span>
              </button>
            );
          })}
        </div>

        {/* Web MIDI Device, Audition & Quantized Record Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {!midiAccessGranted ? (
            <button
              type="button"
              disabled={!midiSupported}
              onClick={onConnectMidi}
              title={
                midiSupported
                  ? 'Connect hardware MIDI keyboard/controller'
                  : 'Web MIDI API is not supported in this browser (use piano or QWERTY)'
              }
              className="rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Cable size={12} />
              <span>{midiSupported ? 'Connect MIDI' : 'No WebMIDI'}</span>
            </button>
          ) : (
            <select
              value={selectedMidiDeviceId}
              onChange={(e) => onSelectMidiDevice(e.target.value)}
              aria-label="MIDI input device"
              className="rpg-well px-1.5 py-0.5 text-[10px] text-[#ffe9b3] max-w-[165px]"
            >
              {midiDevices.length === 0 ? (
                <option value="">No MIDI Device Found</option>
              ) : (
                <>
                  <option value="__all__">All MIDI Inputs ({midiDevices.length})</option>
                  {midiDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </>
              )}
            </select>
          )}

          <button
            type="button"
            onClick={onToggleMidiAudition}
            aria-pressed={midiAuditionEnabled}
            title="Monitor / audition incoming MIDI & keyboard notes"
            className={`rpg-btn px-2 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              midiAuditionEnabled ? 'rpg-btn-active' : ''
            }`}
          >
            {midiAuditionEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
            <span>Thru</span>
          </button>

          <button
            type="button"
            onClick={onToggleMidiRecording}
            aria-pressed={isMidiRecording}
            title="Record live MIDI / piano input quantized to the grid (plays & records, or step-records when paused)"
            className={`rpg-btn px-2.5 py-1 text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              isMidiRecording ? 'rpg-btn-active text-[#fca5a5]' : 'text-[#fca5a5]'
            }`}
          >
            <Circle size={10} fill={isMidiRecording ? '#ef4444' : 'none'} />
            <span>{isMidiRecording ? 'Recording' : 'Rec MIDI'}</span>
          </button>

          {lastMidiEventLabel && (
            <span className="font-rpg-num text-[9px] text-[#7dd3fc] whitespace-nowrap">
              {lastMidiEventLabel}
            </span>
          )}
        </div>
      </div>

      {/* Main Musical Sheet Canvas (Single High-DPI <canvas> Renderer) */}
      <div
        ref={sheetScrollRef}
        onScroll={scheduleDraw}
        onMouseDownCapture={(e) => {
          if (e.button !== 1) return;
          e.preventDefault();
          e.stopPropagation();
          beginMiddlePan(e.clientX, e.clientY);
        }}
        onAuxClick={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="flex-1 min-h-0 overflow-auto relative bg-[#1e1824] touch-none"
      >
        <div
          style={{
            width: LEFT_GUTTER_PX + sheetWidth,
            height: RULER_HEIGHT_PX + sheetHeight,
            minWidth: '100%',
            minHeight: '100%',
            position: 'relative',
          }}
        >
          <canvas
            ref={sheetCanvasRef}
            role="img"
            aria-label="MIDI musical sheet grid canvas"
            title={hoveredNoteTitle}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onPointerLeave={() => {
              setHoverPos(null);
              setHoveredNoteId(null);
            }}
            className="sticky top-0 left-0 block touch-none"
            style={{
              width: `${canvasViewport.w}px`,
              height: `${canvasViewport.h}px`,
              cursor: canvasCursor,
            }}
          />
        </div>
      </div>

      {/* Bottom Interactive Piano Keyboard & QWERTY/MIDI Visual Strip */}
      <div className="bg-[#18121e] border-t border-[#4d3c2b] px-2 py-1.5 flex items-center gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0 text-[9px] text-[#c7a76b]">
          <span>Keys</span>
          <span className="font-rpg-num text-[#ffe9b3]">C3–C6</span>
        </div>

        <div className="flex items-stretch h-10 shrink-0 border border-[#4d3c2b] bg-[#0e0b12]">
          {pianoKeys.map((midi) => {
            const acc = isAccidentalMidi(midi);
            const active = activeMidiSet.has(midi);
            const isC = midi % 12 === 0;
            return (
              <button
                key={midi}
                type="button"
                onPointerDown={() => {
                  onAuditionMidi(midi, activeInstrumentId, 0.92);
                  if (isMidiRecording) {
                    const qSize = Math.max(
                      1,
                      Math.round(getQuantizeStepSize(song.quantize))
                    );
                    const targetStep = isPlaying
                      ? quantizeStep(playheadStep, song.quantize, totalSteps)
                      : cursorStep;
                    onAddNote(midi, targetStep, qSize);
                    if (!isPlaying) {
                      onSetCursorStep((targetStep + qSize) % totalSteps);
                    }
                  }
                }}
                title={`${midiToNoteName(midi)}`}
                className={`relative flex items-end justify-center pb-0.5 text-[7px] font-rpg-num border-r border-[#33273a] transition-colors cursor-pointer ${
                  acc
                    ? `midi-piano-black-key ${active ? 'midi-piano-key-active w-3.5 bg-[#f59e0b] text-[#140e19]' : 'w-3.5 bg-[#22192b] text-[#b7ab9a] hover:bg-[#372947]'}`
                    : active
                      ? 'midi-piano-key-active w-5 bg-[#fde08a] text-[#140e19] font-bold'
                      : 'w-5 bg-[#f4ebd3] text-[#3a2a1d] hover:bg-[#fff6dc]'
                }`}
              >
                {isC ? midiToNoteName(midi) : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-[9px] text-[#b7ab9a] whitespace-nowrap shrink-0 ml-auto">
          <span>Notes:</span>
          <span className="font-rpg-num text-[#ffe9b3]">{song.notes.length}</span>
          {selectedNoteId && (
            <button
              type="button"
              onClick={() => onDeleteNote(selectedNoteId)}
              title="Delete selected note"
              className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-1 text-[#fca5a5]"
            >
              <Trash2 size={11} />
              <span>Del Note</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
