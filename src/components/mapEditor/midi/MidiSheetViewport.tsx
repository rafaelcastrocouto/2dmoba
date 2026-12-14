import React, { useEffect, useMemo, useRef, useState } from 'react';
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
}) => {
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const [hoverPos, setHoverPos] = useState<{ midi: number; step: number } | null>(null);
  const [generateStyle, setGenerateStyle] = useState<ProceduralSongStyle>('overworld');
  const dragNoteRef = useRef<{
    noteId: string;
    lastMidi: number;
    lastStep: number;
    mode: 'move' | 'draw' | 'erase';
  } | null>(null);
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

  const rowsDesc = useMemo(() => {
    const list: number[] = [];
    for (let m = MIDI_MAX_NOTE; m >= MIDI_MIN_NOTE; m--) {
      list.push(m);
    }
    return list;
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

  const pointToSheetCoords = (clientX: number, clientY: number) => {
    const el = sheetScrollRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left + el.scrollLeft - LEFT_GUTTER_PX;
    const relY = clientY - rect.top + el.scrollTop - RULER_HEIGHT_PX;
    if (relX < 0 || relY < 0 || relX > sheetWidth || relY > sheetHeight) return null;
    const rowIdx = Math.max(0, Math.min(STAFF_TOTAL_SEMITONES - 1, Math.floor(relY / rowH)));
    const midi = MIDI_MAX_NOTE - rowIdx;
    const rawStep = Math.max(0, Math.min(totalSteps - 0.125, relX / stepW));
    const snappedStep = quantizeStep(rawStep, song.quantize, totalSteps);
    return { midi, step: snappedStep, rawStep };
  };

  const findNoteAt = (midi: number, rawStep: number): MapMidiNote | null => {
    const tol = Math.max(0.45, getQuantizeStepSize(song.quantize) * 0.45);
    // Prefer active instrument or exact step hit first
    const hits = song.notes.filter(
      (n) =>
        n.midi === midi &&
        rawStep >= n.step - 0.35 &&
        rawStep <= n.step + Math.max(0.65, (n.durationSteps ?? 1) - 0.15 + tol * 0.15)
    );
    if (hits.length === 0) return null;
    return hits.find((n) => n.instrumentId === activeInstrumentId) ?? hits[0];
  };

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = pointToSheetCoords(e.clientX, e.clientY);
    if (!coords) return;

    // Right click always erases
    if (e.button === 2 || activeTool === 'eraser') {
      const hit = findNoteAt(coords.midi, coords.rawStep);
      if (hit) {
        onDeleteNote(hit.id);
      }
      dragNoteRef.current = {
        noteId: '',
        lastMidi: coords.midi,
        lastStep: coords.step,
        mode: 'erase',
      };
      return;
    }

    if (e.button !== 0) return;

    const hit = findNoteAt(coords.midi, coords.rawStep);
    if (activeTool === 'select') {
      if (hit) {
        onSelectNote(hit.id);
        onAuditionMidi(hit.midi, hit.instrumentId, hit.velocity);
        dragNoteRef.current = {
          noteId: hit.id,
          lastMidi: hit.midi,
          lastStep: hit.step,
          mode: 'move',
        };
      } else {
        onSelectNote(null);
        onSetCursorStep(coords.step);
      }
      return;
    }

    // Brush / Add / Stamp tool: clicking existing note of active instrument toggles/moves, or stamps new!
    if (hit && hit.instrumentId === activeInstrumentId) {
      onDeleteNote(hit.id);
      return;
    }

    const qStepSize = Math.max(1, Math.min(4, Math.round(getQuantizeStepSize(song.quantize))));
    const newId = onAddNote(coords.midi, coords.step, qStepSize);
    onSetCursorStep(coords.step);
    onAuditionMidi(coords.midi, activeInstrumentId, 0.9);
    dragNoteRef.current = {
      noteId: newId,
      lastMidi: coords.midi,
      lastStep: coords.step,
      mode: 'draw',
    };
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = pointToSheetCoords(e.clientX, e.clientY);
    if (!coords) {
      setHoverPos(null);
      return;
    }
    setHoverPos({ midi: coords.midi, step: coords.step });

    const drag = dragNoteRef.current;
    if (!drag) return;
    if (drag.mode === 'erase') {
      const hit = findNoteAt(coords.midi, coords.rawStep);
      if (hit) onDeleteNote(hit.id);
      return;
    }
    if (drag.mode === 'move' || drag.mode === 'draw') {
      if (coords.midi !== drag.lastMidi || Math.abs(coords.step - drag.lastStep) > 0.01) {
        onMoveNote(drag.noteId, coords.midi, coords.step);
        if (coords.midi !== drag.lastMidi) {
          onAuditionMidi(coords.midi, activeInstrumentId, 0.85);
        }
        drag.lastMidi = coords.midi;
        drag.lastStep = coords.step;
      }
    }
  };

  const handleSheetPointerUp = () => {
    dragNoteRef.current = null;
  };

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

      {/* Main Musical Sheet Canvas (Mario Paint inspired Parchment Staff) */}
      <div
        ref={sheetScrollRef}
        onContextMenu={(e) => e.preventDefault()}
        className="flex-1 min-h-0 overflow-auto relative bg-[#1e1824]"
      >
        <div
          className="relative"
          style={{
            width: LEFT_GUTTER_PX + sheetWidth,
            height: RULER_HEIGHT_PX + sheetHeight,
          }}
        >
          {/* Top-Left Corner Header */}
          <div
            className="sticky top-0 left-0 z-30 bg-[#23192b] border-r-2 border-b border-[#5b4735] flex items-center justify-center font-rpg-num text-[9px] text-[#fde08a]"
            style={{ width: LEFT_GUTTER_PX, height: RULER_HEIGHT_PX }}
          >
            {hoverPos ? midiToNoteName(hoverPos.midi) : `${song.stepsPerBar === 12 ? '3/4' : '4/4'}`}
          </div>

          {/* Sticky Measure / Step Ruler */}
          <div
            onPointerDown={(e) => {
              const el = sheetScrollRef.current;
              if (!el) return;
              const rect = el.getBoundingClientRect();
              const relX = e.clientX - rect.left + el.scrollLeft - LEFT_GUTTER_PX;
              if (relX >= 0 && relX <= sheetWidth) {
                const step = quantizeStep(relX / stepW, song.quantize, totalSteps);
                onSetCursorStep(step);
              }
            }}
            className="sticky top-0 z-20 bg-[#2b1f33] border-b border-[#5b4735] cursor-pointer"
            style={{
              marginLeft: LEFT_GUTTER_PX,
              marginTop: -RULER_HEIGHT_PX,
              width: sheetWidth,
              height: RULER_HEIGHT_PX,
            }}
          >
            {Array.from({ length: song.totalBars }, (_, barIdx) => {
              const barLeft = barIdx * song.stepsPerBar * stepW;
              const barW = song.stepsPerBar * stepW;
              return (
                <div
                  key={barIdx}
                  className="absolute top-0 bottom-0 border-l-2 border-[#7b6149] px-1.5 flex items-center justify-between text-[10px] font-rpg-num text-[#ffe9b3]"
                  style={{ left: barLeft, width: barW }}
                >
                  <span>Bar {barIdx + 1}</span>
                  <span className="text-[8px] text-[#b7ab9a]">
                    {barIdx * 4 + 1}..{barIdx * 4 + (song.stepsPerBar === 12 ? 3 : 4)}
                  </span>
                </div>
              );
            })}

            {/* Step-Record Cursor Triangle */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#38bdf8] pointer-events-none"
              style={{ left: cursorStep * stepW }}
            />
            {/* Playhead Marker on Ruler */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#ef4444] pointer-events-none"
              style={{ left: playheadStep * stepW }}
            />
          </div>

          {/* Left Sticky Pitch / Clef Staff Gutter */}
          <div
            className="sticky left-0 z-20 bg-[#f0e4c6] border-r-2 border-[#6b5237]"
            style={{ width: LEFT_GUTTER_PX, height: sheetHeight }}
          >
            {rowsDesc.map((midi, rowIdx) => {
              const isAcc = isAccidentalMidi(midi);
              const isC = midi % 12 === 0;
              const isTrebleLine = TREBLE_SET.has(midi);
              const isBassLine = BASS_SET.has(midi);
              const isActive = activeMidiSet.has(midi);
              return (
                <button
                  key={midi}
                  type="button"
                  onClick={() => onAuditionMidi(midi, activeInstrumentId, 0.85)}
                  style={{ height: rowH, top: rowIdx * rowH }}
                  className={`absolute left-0 right-0 flex items-center justify-between px-1.5 text-[9px] font-rpg-num border-b border-[#d9c9a6]/60 cursor-pointer ${
                    isActive
                      ? 'bg-[#fde08a] text-[#1f1610] font-bold'
                      : isAcc
                        ? 'bg-[#352a33] text-[#e5d8bf]'
                        : isC
                          ? 'bg-[#e7d6af] text-[#2b1d12] font-bold'
                          : 'bg-[#f4ebd3] text-[#4c3928]'
                  }`}
                >
                  <span>{midiToNoteName(midi)}</span>
                  {(isTrebleLine || isBassLine) && (
                    <span className="w-2 h-[1.5px] bg-[#3b2d20]/70 inline-block" />
                  )}
                </button>
              );
            })}

            {/* Treble & Bass Clef Watermarks */}
            <div
              className="pointer-events-none absolute left-1 text-[#2c1f14]/65 font-serif"
              style={{ top: (MIDI_MAX_NOTE - 76) * rowH, fontSize: Math.max(20, rowH * 2.4) }}
            >
              𝄞
            </div>
            <div
              className="pointer-events-none absolute left-1 text-[#2c1f14]/65 font-serif"
              style={{ top: (MIDI_MAX_NOTE - 58) * rowH, fontSize: Math.max(18, rowH * 2) }}
            >
              𝄢
            </div>
          </div>

          {/* Musical Score Sheet Area */}
          <div
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={handleSheetPointerUp}
            onPointerLeave={() => {
              setHoverPos(null);
              handleSheetPointerUp();
            }}
            className="relative cursor-crosshair"
            style={{
              marginLeft: LEFT_GUTTER_PX,
              marginTop: -sheetHeight,
              width: sheetWidth,
              height: sheetHeight,
              backgroundColor: '#f7eed7',
            }}
          >
            {/* Pitch Row Bands + Classic 5-Line Treble & Bass Stave Lines */}
            {rowsDesc.map((midi, rowIdx) => {
              const isAcc = isAccidentalMidi(midi);
              const isMiddleC = midi === MIDDLE_C_MIDI;
              const isStaffLine = TREBLE_SET.has(midi) || BASS_SET.has(midi);
              const isHovered = hoverPos?.midi === midi;
              return (
                <div
                  key={midi}
                  style={{ top: rowIdx * rowH, height: rowH }}
                  className={`absolute left-0 right-0 pointer-events-none ${
                    isHovered
                      ? 'bg-[#f59e0b]/20'
                      : isAcc
                        ? 'bg-[#e3d4b4]/55'
                        : isMiddleC
                          ? 'bg-[#f3deae]/45'
                          : ''
                  }`}
                >
                  {isStaffLine && (
                    <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#2e2217]/75" />
                  )}
                  {isMiddleC && (
                    <div
                      className="absolute left-0 right-0 top-1/2 -translate-y-1/2 border-t border-dashed border-[#8a6a47]/65"
                    />
                  )}
                </div>
              );
            })}

            {/* Quantized Subdivisions, Beats & Bar Dividers */}
            {gridLines.map((stepVal, idx) => {
              const isBar = Math.abs(stepVal % (song.stepsPerBar || 16)) < 0.01;
              const isBeat = Math.abs(stepVal % 4) < 0.01;
              return (
                <div
                  key={`${stepVal}_${idx}`}
                  style={{ left: stepVal * stepW }}
                  className={`absolute top-0 bottom-0 pointer-events-none ${
                    isBar
                      ? 'border-l-2 border-[#3f2c1d]/80'
                      : isBeat
                        ? 'border-l border-[#6b5237]/45'
                        : 'border-l border-[#a38b6d]/25'
                  }`}
                />
              );
            })}

            {/* Hover Quantize Preview Ghost Stamp */}
            {hoverPos && activeTool !== 'eraser' && activeTool !== 'select' && (
              <div
                className="absolute pointer-events-none rounded border border-dashed border-[#b45309] bg-[#f59e0b]/25 flex items-center justify-center"
                style={{
                  left: hoverPos.step * stepW,
                  top: (MIDI_MAX_NOTE - hoverPos.midi) * rowH,
                  width: stepW,
                  height: rowH,
                }}
              />
            )}

            {/* Placed Sprite Stamp Notes */}
            {song.notes.map((note) => {
              if (note.midi < MIDI_MIN_NOTE || note.midi > MIDI_MAX_NOTE) return null;
              const mapped = instrumentMap.get(note.instrumentId);
              const inst = mapped?.inst;
              const accent = INSTRUMENT_ACCENTS[(mapped?.index ?? 0) % INSTRUMENT_ACCENTS.length];
              const spriteUrl = inst ? getSpriteDataUrl(inst.spriteKey) : '';
              const topPx = (MIDI_MAX_NOTE - note.midi) * rowH;
              const leftPx = note.step * stepW;
              const durPx = Math.max(stepW, (note.durationSteps ?? 1) * stepW);
              const isSelected = note.id === selectedNoteId;
              const isNoteHit =
                isPlaying &&
                playheadStep >= note.step &&
                playheadStep < note.step + Math.max(0.75, note.durationSteps ?? 1);
              const accidental = isAccidentalMidi(note.midi);

              return (
                <div
                  key={note.id}
                  title={`${inst?.name ?? 'Note'} · ${midiToNoteName(note.midi)} · ${formatStepBeatLabel(
                    note.step,
                    song.stepsPerBar
                  )}`}
                  style={{
                    left: leftPx,
                    top: topPx + 1,
                    width: durPx - 2,
                    height: Math.max(12, rowH - 2),
                    backgroundColor: isNoteHit ? `${accent}66` : `${accent}2d`,
                    borderColor: isSelected ? '#111827' : accent,
                  }}
                  className={`absolute rounded-sm border flex items-center pl-0.5 pointer-events-none transition-transform ${
                    isNoteHit ? 'scale-110 z-10' : 'z-[5]'
                  } ${isSelected ? 'ring-2 ring-[#111827]' : ''} ${inst?.muted ? 'opacity-35' : ''}`}
                >
                  <div
                    className="relative flex items-center justify-center shrink-0"
                    style={{ width: Math.max(12, rowH - 3), height: Math.max(12, rowH - 3) }}
                  >
                    {spriteUrl ? (
                      <img
                        src={spriteUrl}
                        alt=""
                        className="pixel-img w-full h-full object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                      />
                    ) : (
                      <span className="text-[10px] font-bold" style={{ color: accent }}>
                        ♪
                      </span>
                    )}
                    {accidental && (
                      <span className="absolute -top-1 -right-1 text-[8px] font-bold leading-none px-0.5 bg-[#1f1624] text-[#fde08a] rounded-sm">
                        #
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Step Record Cursor Line */}
            <div
              className="absolute top-0 bottom-0 w-[2px] bg-[#0284c7]/70 pointer-events-none z-10"
              style={{ left: cursorStep * stepW }}
            />

            {/* Active Playback Sweep Playhead */}
            <div
              className="absolute top-0 bottom-0 w-[2.5px] bg-[#dc2626] pointer-events-none z-20 shadow-[0_0_8px_rgba(220,38,38,0.65)]"
              style={{ left: playheadStep * stepW }}
            />
          </div>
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
                    ? active
                      ? 'w-3.5 bg-[#f59e0b] text-[#140e19]'
                      : 'w-3.5 bg-[#22192b] text-[#b7ab9a] hover:bg-[#372947]'
                    : active
                      ? 'w-5 bg-[#fde08a] text-[#140e19] font-bold'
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
