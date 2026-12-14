import type { MidiQuantizeGrid } from '../../../game/constants';

export const MIDI_MIN_NOTE = 48; // C3
export const MIDI_MAX_NOTE = 84; // C6
export const STAFF_TOTAL_SEMITONES = MIDI_MAX_NOTE - MIDI_MIN_NOTE + 1;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const SHARP_SEMITONES = new Set([1, 3, 6, 8, 10]);

// Diatonic letter index (0=C, 1=D, 2=E, 3=F, 4=G, 5=A, 6=B) per chromatic pitch class
const DIATONIC_INDEX_BY_PC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] as const;

export function isAccidentalMidi(midi: number): boolean {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return SHARP_SEMITONES.has(pc);
}

export function midiToNoteName(midi: number): string {
  const safe = Math.max(0, Math.min(127, Math.round(midi)));
  const octave = Math.floor(safe / 12) - 1;
  const pc = safe % 12;
  return `${NOTE_NAMES[pc]}${octave}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Returns the diatonic staff step (0 = C0, 1 = D0, ... 28 = C4 middle C, 30 = E4 bottom treble line)
 */
export function midiToDiatonicStep(midi: number): number {
  const safe = Math.max(0, Math.min(127, Math.round(midi)));
  const octave = Math.floor(safe / 12) - 1;
  const pc = safe % 12;
  return (octave + 1) * 7 + DIATONIC_INDEX_BY_PC[pc];
}

// Standard 5 treble staff lines: E4(64)=32, G4(67)=34, B4(71)=36, D5(74)=38, F5(77)=40
// Standard 5 bass staff lines:   G2(43)=19? Wait: C3=48->step 28; G3=55->32? Wait:
// C4=60 -> octave=4 -> (4+1)*7 + 0 = 35!
// Let's double check:
// E4 = midi 64 -> octave 4 -> 35 + 2 = 37
// G4 = midi 67 -> 35 + 4 = 39
// B4 = midi 71 -> 35 + 6 = 41
// D5 = midi 74 -> octave 5 -> 42 + 1 = 43
// F5 = midi 77 -> 42 + 3 = 45
// Bass staff top to bottom: A3(57)=33, F3(53)=31, D3(50)=29, B2(47)=27, G2(43)=25
export const TREBLE_LINE_MIDIS = [77, 74, 71, 67, 64] as const; // F5, D5, B4, G4, E4
export const BASS_LINE_MIDIS = [57, 53, 50] as const; // A3, F3, D3 (within C3..C6 window)
export const MIDDLE_C_MIDI = 60;

export const QUANTIZE_OPTIONS: Array<{
  id: MidiQuantizeGrid;
  label: string;
  stepSize: number; // in 16th-note steps (1 beat = 4 steps)
}> = [
  { id: 'off', label: 'Off (Free)', stepSize: 0.125 },
  { id: '1/4', label: '1/4 Beat', stepSize: 4 },
  { id: '1/8', label: '1/8 Note', stepSize: 2 },
  { id: '1/16', label: '1/16 Grid', stepSize: 1 },
  { id: '1/32', label: '1/32 Fine', stepSize: 0.5 },
  { id: '1/8T', label: '1/8 Triplet', stepSize: 4 / 3 },
  { id: '1/16T', label: '1/16 Triplet', stepSize: 2 / 3 },
];

export function getQuantizeStepSize(grid: MidiQuantizeGrid): number {
  return QUANTIZE_OPTIONS.find((q) => q.id === grid)?.stepSize ?? 1;
}

export function quantizeStep(
  rawStep: number,
  grid: MidiQuantizeGrid,
  totalSteps: number
): number {
  const safeMax = Math.max(1, totalSteps);
  const clamped = Math.max(0, Math.min(safeMax - 0.125, rawStep));
  if (grid === 'off') {
    return Number(clamped.toFixed(3));
  }
  const qSize = getQuantizeStepSize(grid);
  const snapped = Math.round(clamped / qSize) * qSize;
  const wrapped = snapped >= safeMax ? safeMax - qSize : snapped;
  return Number(Math.max(0, wrapped).toFixed(4));
}

export function formatStepBeatLabel(step: number, stepsPerBar = 16): string {
  const safeBarSteps = Math.max(4, stepsPerBar);
  const bar = Math.floor(step / safeBarSteps) + 1;
  const inBar = step - (bar - 1) * safeBarSteps;
  const beat = Math.floor(inBar / 4) + 1;
  const sub = inBar % 4;
  return `${bar}.${beat}.${Math.round(sub * 10) / 10 + 1}`;
}

export interface MidiInputDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export interface ParsedMidiMessage {
  kind: 'noteon' | 'noteoff' | 'other';
  channel: number;
  note: number;
  velocity: number; // 0..1
}

export function parseMidiMessageData(data: Uint8Array): ParsedMidiMessage {
  if (!data || data.length < 2) {
    return { kind: 'other', channel: 0, note: 60, velocity: 0 };
  }
  const status = data[0] & 0xf0;
  const channel = data[0] & 0x0f;
  const note = data[1] & 0x7f;
  const rawVel = data.length >= 3 ? data[2] & 0x7f : 100;
  if (status === 0x90 && rawVel > 0) {
    return {
      kind: 'noteon',
      channel,
      note,
      velocity: Math.max(0.15, Math.min(1, rawVel / 127)),
    };
  }
  if (status === 0x80 || (status === 0x90 && rawVel === 0)) {
    return {
      kind: 'noteoff',
      channel,
      note,
      velocity: 0,
    };
  }
  return { kind: 'other', channel, note, velocity: 0 };
}

export async function requestWebMidiAccess(): Promise<MIDIAccess | null> {
  if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
    return null;
  }
  try {
    return await navigator.requestMIDIAccess({ sysex: false });
  } catch {
    return null;
  }
}

export function listMidiInputDevices(access: MIDIAccess | null): MidiInputDeviceInfo[] {
  if (!access) return [];
  const out: MidiInputDeviceInfo[] = [];
  access.inputs.forEach((input) => {
    out.push({
      id: input.id,
      name: input.name || `MIDI Input ${out.length + 1}`,
      manufacturer: input.manufacturer || '',
      state: input.state || 'connected',
    });
  });
  return out;
}

// QWERTY -> MIDI mapping (active when cursor not inside an input/textarea)
export const QWERTY_KEY_TO_MIDI: Record<string, number> = {
  z: 60, // C4
  s: 61, // C#4
  x: 62, // D4
  d: 63, // D#4
  c: 64, // E4
  v: 65, // F4
  g: 66, // F#4
  b: 67, // G4
  h: 68, // G#4
  n: 69, // A4
  j: 70, // A#4
  m: 71, // B4
  ',': 72, // C5
  q: 72, // C5
  '2': 73, // C#5
  w: 74, // D5
  '3': 75, // D#5
  e: 76, // E5
  r: 77, // F5
  '5': 78, // F#5
  t: 79, // G5
  '6': 80, // G#5
  y: 81, // A5
  '7': 82, // A#5
  u: 83, // B5
  i: 84, // C6
};
