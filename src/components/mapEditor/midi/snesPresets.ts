import type {
  MapAudioSample,
  MapMidiInstrument,
  MapMidiNote,
  MapMidiSong,
  MapSoundtrack,
} from '../../../game/constants';
import { createDefaultOscillator, createDefaultSynthParams } from '../sample/audioEngine';

export const SNES_85_STARTER_SAMPLES: MapAudioSample[] = [
  {
    id: 'snes_pulse_lead',
    name: '85 Pulse Lead',
    source: 'synth',
    durationSec: 0.42,
    iconSpriteKey: 'icon_lyre',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.42,
      masterGain: 0.72,
      attack: 0.008,
      decay: 0.12,
      sustain: 0.56,
      release: 0.1,
      filterType: 'lowpass',
      filterFreq: 5600,
      filterQ: 1.2,
      noiseMix: 0,
      fadeOut: 0.02,
      oscillators: [
        createDefaultOscillator({
          id: 'snes_lead_1',
          waveform: 'square',
          frequency: 261.63,
          detune: -5,
          gain: 0.52,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'snes_lead_2',
          waveform: 'square',
          frequency: 523.25,
          detune: 7,
          gain: 0.22,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'snes_lead_3',
          enabled: true,
          waveform: 'triangle',
          frequency: 261.63,
          detune: 0,
          gain: 0.28,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'snes_tri_bass',
    name: '85 Triangle Bass',
    source: 'synth',
    durationSec: 0.36,
    iconSpriteKey: 'icon_boots',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.36,
      masterGain: 0.85,
      attack: 0.005,
      decay: 0.14,
      sustain: 0.42,
      release: 0.09,
      filterType: 'lowpass',
      filterFreq: 1650,
      filterQ: 1.4,
      noiseMix: 0,
      fadeOut: 0.015,
      oscillators: [
        createDefaultOscillator({
          id: 'snes_bass_1',
          waveform: 'triangle',
          frequency: 261.63,
          detune: 0,
          gain: 0.78,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'snes_bass_2',
          waveform: 'sine',
          frequency: 130.81,
          detune: 0,
          gain: 0.45,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'snes_coin_bell',
    name: '85 Coin Chime',
    source: 'synth',
    durationSec: 0.38,
    iconSpriteKey: 'goldCoin',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.38,
      masterGain: 0.68,
      attack: 0.003,
      decay: 0.16,
      sustain: 0.22,
      release: 0.16,
      filterType: 'lowpass',
      filterFreq: 8200,
      filterQ: 0.9,
      noiseMix: 0,
      fadeOut: 0.02,
      oscillators: [
        createDefaultOscillator({
          id: 'snes_bell_1',
          waveform: 'sine',
          frequency: 523.25,
          detune: 0,
          gain: 0.6,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'snes_bell_2',
          waveform: 'triangle',
          frequency: 1046.5,
          detune: 5,
          gain: 0.32,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'snes_brass_horn',
    name: '85 Brass Harmony',
    source: 'synth',
    durationSec: 0.45,
    iconSpriteKey: 'icon_thunderbolt',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.45,
      masterGain: 0.65,
      attack: 0.018,
      decay: 0.15,
      sustain: 0.58,
      release: 0.12,
      filterType: 'lowpass',
      filterFreq: 2600,
      filterQ: 2.2,
      noiseMix: 0,
      fadeOut: 0.02,
      oscillators: [
        createDefaultOscillator({
          id: 'snes_brass_1',
          waveform: 'sawtooth',
          frequency: 261.63,
          detune: -9,
          gain: 0.44,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'snes_brass_2',
          waveform: 'sawtooth',
          frequency: 261.63,
          detune: 9,
          gain: 0.42,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'snes_brass_3',
          enabled: true,
          waveform: 'square',
          frequency: 130.81,
          detune: 0,
          gain: 0.24,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'snes_perc_pop',
    name: '85 Retro Drum',
    source: 'synth',
    durationSec: 0.18,
    iconSpriteKey: 'debrisStones',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.18,
      masterGain: 0.8,
      attack: 0.002,
      decay: 0.08,
      sustain: 0.1,
      release: 0.08,
      filterType: 'lowpass',
      filterFreq: 2900,
      filterQ: 1.5,
      noiseMix: 0.55,
      fadeOut: 0.01,
      oscillators: [
        createDefaultOscillator({
          id: 'snes_drum_1',
          waveform: 'triangle',
          frequency: 196,
          detune: 0,
          gain: 0.72,
          pitchEndRatio: 0.34,
        }),
        createDefaultOscillator({
          id: 'snes_drum_2',
          waveform: 'square',
          frequency: 320,
          detune: 12,
          gain: 0.2,
          pitchEndRatio: 0.25,
        }),
      ],
    }),
  },
];

export const SNES_85_STARTER_INSTRUMENTS: MapMidiInstrument[] = [
  {
    id: 'inst_lead',
    name: 'Pulse Lead',
    sampleId: 'snes_pulse_lead',
    spriteKey: 'icon_lyre',
    baseMidiNote: 60,
    volume: 0.82,
    transpose: 0,
  },
  {
    id: 'inst_bass',
    name: 'Triangle Bass',
    sampleId: 'snes_tri_bass',
    spriteKey: 'icon_boots',
    baseMidiNote: 60,
    volume: 0.9,
    transpose: 0,
  },
  {
    id: 'inst_bell',
    name: 'Coin Chime',
    sampleId: 'snes_coin_bell',
    spriteKey: 'goldCoin',
    baseMidiNote: 60,
    volume: 0.72,
    transpose: 0,
  },
  {
    id: 'inst_brass',
    name: 'Brass Stab',
    sampleId: 'snes_brass_horn',
    spriteKey: 'icon_thunderbolt',
    baseMidiNote: 60,
    volume: 0.65,
    transpose: 0,
  },
  {
    id: 'inst_drum',
    name: 'Retro Kit',
    sampleId: 'snes_perc_pop',
    spriteKey: 'debrisStones',
    baseMidiNote: 60,
    volume: 0.72,
    transpose: 0,
  },
];

function buildKondoInspiredMarchNotes(): MapMidiNote[] {
  const notes: MapMidiNote[] = [];
  let seq = 1;
  const push = (
    instrumentId: string,
    step: number,
    midi: number,
    durationSteps = 2,
    velocity = 0.88
  ) => {
    notes.push({
      id: `n_starter_${seq++}`,
      instrumentId,
      step,
      midi,
      durationSteps,
      velocity,
    });
  };

  // Original joyful Koji Kondo-inspired 8-bar overworld march (C Major / Mixolydian turnarounds)
  // Melody: buoyant syncopated call-and-response in treble register
  const leadPattern: Array<[number, number, number]> = [
    // Bar 1 (C major bounce)
    [0, 76, 2], // E5
    [2, 76, 2], // E5
    [5, 76, 2], // E5
    [8, 72, 2], // C5
    [10, 76, 2], // E5
    [12, 79, 4], // G5
    // Bar 2 (G turnaround + drop)
    [16, 67, 4], // G4
    [20, 72, 2], // C5
    [23, 67, 2], // G4
    [26, 64, 3], // E4
    [30, 69, 2], // A4
    // Bar 3 (F -> Dm7 -> G syncopation)
    [32, 71, 2], // B4
    [35, 70, 2], // Bb4 chromatic Mario-esque wink
    [37, 69, 3], // A4
    [40, 67, 2], // G4
    [42, 76, 2], // E5
    [44, 79, 2], // G5
    [46, 81, 2], // A5
    // Bar 4 (joyful cadence F-G-E-C-D-B)
    [48, 77, 2], // F5
    [50, 79, 2], // G5
    [53, 76, 2], // E5
    [56, 72, 2], // C5
    [58, 74, 2], // D5
    [60, 71, 4], // B4
    // Bar 5 (B section sunny lift)
    [64, 72, 3], // C5
    [67, 79, 2], // G5
    [70, 78, 2], // F#5
    [72, 77, 2], // F5
    [74, 75, 2], // D#5
    [76, 76, 4], // E5
    // Bar 6 (playful climb)
    [80, 68, 2], // G#4
    [82, 69, 2], // A4
    [84, 72, 2], // C5
    [88, 69, 2], // A4
    [90, 72, 2], // C5
    [92, 74, 4], // D5
    // Bar 7 (repeat lift into climax)
    [96, 72, 3], // C5
    [99, 79, 2], // G5
    [102, 78, 2], // F#5
    [104, 77, 2], // F5
    [106, 75, 2], // D#5
    [108, 76, 4], // E5
    // Bar 8 (fanfare turnaround back to loop)
    [112, 84, 2], // C6
    [115, 84, 2], // C6
    [117, 84, 3], // C6
    [120, 79, 2], // G5
    [122, 76, 2], // E5
    [124, 74, 2], // D5
    [126, 72, 2], // C5
  ];
  for (const [step, midi, dur] of leadPattern) {
    push('inst_lead', step, midi, dur, 0.9);
  }

  // Walking Triangle Bassline across all 8 bars (step every beat/offbeat)
  const barRoots = [
    [48, 52, 55, 52], // Bar 1: C3 E3 G3 E3
    [55, 50, 47, 50], // Bar 2: G3 D3 B2->G2(clamped C3=48) -> use 55,50,48,53
    [53, 57, 60, 55], // Bar 3: F3 A3 C4 G3
    [53, 55, 52, 48], // Bar 4: F3 G3 E3 C3
    [48, 55, 52, 55], // Bar 5: C3 G3 E3 G3
    [53, 60, 57, 55], // Bar 6: F3 C4 A3 G3
    [48, 55, 52, 55], // Bar 7: C3 G3 E3 G3
    [53, 55, 57, 59], // Bar 8: F3 G3 A3 B3
  ];
  barRoots[1] = [55, 50, 48, 53];
  barRoots.forEach((chord, barIdx) => {
    const base = barIdx * 16;
    push('inst_bass', base + 0, chord[0], 3, 0.92);
    push('inst_bass', base + 4, chord[1], 3, 0.85);
    push('inst_bass', base + 8, chord[2], 3, 0.9);
    push('inst_bass', base + 12, chord[3], 2, 0.85);
    push('inst_bass', base + 14, chord[3] + 2, 2, 0.78);
  });

  // Coin Chime sparkles on upbeat chord extensions
  const sparkleSteps: Array<[number, number]> = [
    [12, 84],
    [14, 79],
    [30, 81],
    [44, 84],
    [60, 79],
    [62, 83],
    [76, 84],
    [92, 81],
    [108, 84],
    [112, 84],
    [115, 84],
    [117, 84],
  ];
  for (const [step, midi] of sparkleSteps) {
    push('inst_bell', step, midi, 2, 0.75);
  }

  // Brass warm off-beat harmony accents
  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;
    const root = bar % 2 === 0 ? 60 : 62;
    push('inst_brass', base + 4, root + 4, 2, 0.62);
    push('inst_brass', base + 12, root + 7, 2, 0.64);
  }

  // Retro Drum Groove: low pop (48 = Kick) on 0, 8, and snare pop (67 = Snare/Hat) on 4, 12, 14
  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;
    push('inst_drum', base + 0, 48, 1, 0.92);
    push('inst_drum', base + 4, 67, 1, 0.82);
    push('inst_drum', base + 8, 48, 1, 0.88);
    if (bar % 2 === 1) {
      push('inst_drum', base + 10, 48, 1, 0.72);
    }
    push('inst_drum', base + 12, 67, 1, 0.88);
    push('inst_drum', base + 14, 72, 1, 0.68);
  }

  return notes;
}

export function createStarterKondoSong(): MapMidiSong {
  return {
    id: 'song_kingdom_march_85',
    name: 'Sunlight Kingdom March (85)',
    bpm: 138,
    stepsPerBar: 16,
    totalBars: 8,
    quantize: '1/16',
    loop: true,
    instruments: SNES_85_STARTER_INSTRUMENTS.map((inst) => ({ ...inst })),
    notes: buildKondoInspiredMarchNotes(),
  };
}

export function createStarterSoundtrack(): MapSoundtrack {
  const starterSong = createStarterKondoSong();
  return {
    activeSongId: starterSong.id,
    autoPlayInGame: true,
    songs: [starterSong],
  };
}

export function cloneSoundtrack(soundtrack?: MapSoundtrack): MapSoundtrack | undefined {
  if (!soundtrack) return undefined;
  return JSON.parse(JSON.stringify(soundtrack)) as MapSoundtrack;
}

export function cloneMidiSong(song: MapMidiSong): MapMidiSong {
  return JSON.parse(JSON.stringify(song)) as MapMidiSong;
}

export function createEmptyMidiSong(
  index = 1,
  samples: MapAudioSample[] = SNES_85_STARTER_SAMPLES
): MapMidiSong {
  const firstSample = samples[0] ?? SNES_85_STARTER_SAMPLES[0];
  const secondSample = samples[1] ?? firstSample;
  const thirdSample = samples[2] ?? firstSample;
  return {
    id: `song_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: `Map Theme ${index}`,
    bpm: 128,
    stepsPerBar: 16,
    totalBars: 8,
    quantize: '1/16',
    loop: true,
    instruments: [
      {
        id: `inst_1_${Date.now().toString(36)}`,
        name: firstSample.name,
        sampleId: firstSample.id,
        spriteKey: firstSample.iconSpriteKey ?? 'icon_lyre',
        baseMidiNote: firstSample.baseMidiNote ?? 60,
        volume: 0.85,
        transpose: 0,
      },
      {
        id: `inst_2_${Date.now().toString(36)}`,
        name: secondSample.name,
        sampleId: secondSample.id,
        spriteKey: secondSample.iconSpriteKey ?? 'icon_boots',
        baseMidiNote: secondSample.baseMidiNote ?? 60,
        volume: 0.85,
        transpose: 0,
      },
      {
        id: `inst_3_${Date.now().toString(36)}`,
        name: thirdSample.name,
        sampleId: thirdSample.id,
        spriteKey: thirdSample.iconSpriteKey ?? 'goldCoin',
        baseMidiNote: thirdSample.baseMidiNote ?? 60,
        volume: 0.72,
        transpose: 0,
      },
    ],
    notes: [],
  };
}

export type ProceduralSongStyle = 'overworld' | 'adventure' | 'dungeon' | 'fanfare';

export function generateProceduralMidiSong(
  style: ProceduralSongStyle,
  baseSong: MapMidiSong
): MapMidiSong {
  const next = cloneMidiSong(baseSong);
  const totalBars = Math.max(4, Math.min(16, next.totalBars || 8));
  const stepsPerBar = next.stepsPerBar || 16;

  const scales: Record<ProceduralSongStyle, { root: number; intervals: number[]; bpm: number }> = {
    overworld: { root: 60, intervals: [0, 2, 4, 5, 7, 9, 11], bpm: 136 }, // C Major
    adventure: { root: 62, intervals: [0, 2, 4, 5, 7, 9, 10], bpm: 126 }, // D Mixolydian
    dungeon: { root: 57, intervals: [0, 2, 3, 5, 7, 8, 10], bpm: 112 }, // A Minor
    fanfare: { root: 65, intervals: [0, 2, 4, 7, 9, 11], bpm: 146 }, // F Lydian/Major
  };
  const cfg = scales[style];
  next.bpm = cfg.bpm;
  next.totalBars = totalBars;

  const instLead = next.instruments[0]?.id;
  const instBass = next.instruments[1]?.id ?? instLead;
  const instChime = next.instruments[2]?.id ?? instLead;
  const instDrum = next.instruments[4]?.id ?? next.instruments[3]?.id;

  const notes: MapMidiNote[] = [];
  let nid = 1;
  const add = (instrumentId: string | undefined, step: number, midi: number, dur = 2, vel = 0.86) => {
    if (!instrumentId) return;
    notes.push({
      id: `gen_${Date.now().toString(36)}_${nid++}`,
      instrumentId,
      step,
      midi: Math.max(48, Math.min(84, midi)),
      durationSteps: dur,
      velocity: vel,
    });
  };

  // Chord progression degrees (scale steps)
  const prog = style === 'dungeon' ? [0, 5, 3, 4] : [0, 3, 4, 0];
  let motifA: Array<[number, number, number]> = [];

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * stepsPerBar;
    const deg = prog[bar % prog.length];
    const scaleNote = (degreeOffset: number, octaveShift = 0) => {
      const len = cfg.intervals.length;
      const raw = deg + degreeOffset;
      const oct = Math.floor(raw / len) + octaveShift;
      const idx = ((raw % len) + len) % len;
      return cfg.root + cfg.intervals[idx] + oct * 12;
    };

    // Bass groove
    add(instBass, barStart + 0, scaleNote(0, -1), 3, 0.9);
    add(instBass, barStart + 4, scaleNote(2, -1), 2, 0.82);
    add(instBass, barStart + 8, scaleNote(4, -1), 3, 0.88);
    add(instBass, barStart + 12, scaleNote(2, -1), 2, 0.8);

    // Build memorable call-and-response phrase (bars 0..1 echoed in 4..5)
    if (bar % 4 === 0 || bar % 4 === 1) {
      if (bar < 2) {
        const phrase: Array<[number, number, number]> = [
          [0, scaleNote(2, 1), 2],
          [2, scaleNote(4, 1), 2],
          [5, scaleNote(2, 1), 2],
          [8, scaleNote(0, 1), 3],
          [12, scaleNote(4, 1), 3],
        ];
        if (bar === 0) motifA = phrase;
        for (const [off, midi, dur] of phrase) {
          add(instLead, barStart + off, midi, dur, 0.9);
        }
      } else {
        for (const [off, midi, dur] of motifA) {
          add(instLead, barStart + off, midi + (bar % 4 === 1 ? 2 : 0), dur, 0.88);
        }
      }
    } else {
      const steps = [0, 3, 6, 8, 12];
      steps.forEach((off, idx) => {
        const offsetDeg = (idx * 2 + (bar % 3)) % 6;
        add(instLead, barStart + off, scaleNote(offsetDeg, 1), idx === 4 ? 3 : 2, 0.84);
      });
    }

    // Chime counter-sparkles
    if (instChime && instChime !== instLead) {
      add(instChime, barStart + 4, scaleNote(4, 1), 2, 0.72);
      add(instChime, barStart + 12, scaleNote(2, 2), 2, 0.74);
    }

    // Percussion
    if (instDrum) {
      add(instDrum, barStart + 0, 48, 1, 0.9);
      add(instDrum, barStart + 4, 67, 1, 0.8);
      add(instDrum, barStart + 8, 48, 1, 0.86);
      add(instDrum, barStart + 12, 67, 1, 0.84);
    }
  }

  next.notes = notes;
  return next;
}

/**
 * Ensures the SNES '85 sample patches exist in a map's audioSamples array without overwriting user edits.
 */
export function mergeSnesStarterSamples(existing: MapAudioSample[]): MapAudioSample[] {
  const byId = new Set(existing.map((s) => s.id));
  const additions = SNES_85_STARTER_SAMPLES.filter((s) => !byId.has(s.id)).map(
    (s) => JSON.parse(JSON.stringify(s)) as MapAudioSample
  );
  return [...existing, ...additions];
}

export const DUNGEON_SYNTH_SAMPLES: MapAudioSample[] = [
  {
    id: 'dungeon_pipe_organ',
    name: 'Crypt Pipe Organ',
    source: 'synth',
    durationSec: 1.15,
    iconSpriteKey: 'icon_hades_R',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 1.15,
      masterGain: 0.68,
      attack: 0.025,
      decay: 0.18,
      sustain: 0.7,
      release: 0.22,
      filterType: 'lowpass',
      filterFreq: 2150,
      filterQ: 1.35,
      noiseMix: 0,
      fadeOut: 0.03,
      oscillators: [
        createDefaultOscillator({
          id: 'dng_organ_1',
          waveform: 'sawtooth',
          frequency: 261.63,
          detune: -6,
          gain: 0.44,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_organ_2',
          waveform: 'sawtooth',
          frequency: 261.63,
          detune: 6,
          gain: 0.42,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_organ_3',
          enabled: true,
          waveform: 'triangle',
          frequency: 130.81,
          detune: 0,
          gain: 0.36,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_organ_4',
          enabled: true,
          waveform: 'sine',
          frequency: 392.0,
          detune: 0,
          gain: 0.14,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'dungeon_harpsichord',
    name: 'Gothic Harpsichord',
    source: 'synth',
    durationSec: 0.56,
    iconSpriteKey: 'icon_hades_Q',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.56,
      masterGain: 0.64,
      attack: 0.004,
      decay: 0.22,
      sustain: 0.2,
      release: 0.14,
      filterType: 'lowpass',
      filterFreq: 3300,
      filterQ: 1.75,
      noiseMix: 0,
      fadeOut: 0.02,
      oscillators: [
        createDefaultOscillator({
          id: 'dng_harp_1',
          waveform: 'sawtooth',
          frequency: 261.63,
          detune: -3,
          gain: 0.48,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_harp_2',
          waveform: 'square',
          frequency: 523.25,
          detune: 4,
          gain: 0.22,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_harp_3',
          enabled: true,
          waveform: 'triangle',
          frequency: 261.63,
          detune: 0,
          gain: 0.28,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'dungeon_catacomb_bass',
    name: 'Catacomb Bass',
    source: 'synth',
    durationSec: 0.72,
    iconSpriteKey: 'icon_hades_E',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.72,
      masterGain: 0.84,
      attack: 0.012,
      decay: 0.2,
      sustain: 0.58,
      release: 0.16,
      filterType: 'lowpass',
      filterFreq: 980,
      filterQ: 1.6,
      noiseMix: 0,
      fadeOut: 0.02,
      oscillators: [
        createDefaultOscillator({
          id: 'dng_bass_1',
          waveform: 'triangle',
          frequency: 261.63,
          detune: 0,
          gain: 0.76,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_bass_2',
          waveform: 'sawtooth',
          frequency: 130.81,
          detune: -4,
          gain: 0.34,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_bass_3',
          enabled: true,
          waveform: 'sine',
          frequency: 130.81,
          detune: 0,
          gain: 0.52,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'dungeon_abbey_bell',
    name: 'Iron Abbey Bell',
    source: 'synth',
    durationSec: 1.25,
    iconSpriteKey: 'goldMine',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 1.25,
      masterGain: 0.58,
      attack: 0.004,
      decay: 0.44,
      sustain: 0.18,
      release: 0.36,
      filterType: 'lowpass',
      filterFreq: 4200,
      filterQ: 1.1,
      noiseMix: 0,
      fadeOut: 0.03,
      oscillators: [
        createDefaultOscillator({
          id: 'dng_bell_1',
          waveform: 'sine',
          frequency: 261.63,
          detune: 0,
          gain: 0.62,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_bell_2',
          waveform: 'triangle',
          frequency: 523.25,
          detune: 8,
          gain: 0.28,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'dng_bell_3',
          enabled: true,
          waveform: 'sine',
          frequency: 783.99,
          detune: -7,
          gain: 0.16,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
  {
    id: 'dungeon_timpani',
    name: 'Dungeon Timpani',
    source: 'synth',
    durationSec: 0.24,
    iconSpriteKey: 'debrisStones',
    baseMidiNote: 60,
    synth: createDefaultSynthParams({
      duration: 0.24,
      masterGain: 0.78,
      attack: 0.003,
      decay: 0.11,
      sustain: 0.08,
      release: 0.09,
      filterType: 'lowpass',
      filterFreq: 1650,
      filterQ: 1.5,
      noiseMix: 0.46,
      fadeOut: 0.015,
      oscillators: [
        createDefaultOscillator({
          id: 'dng_drum_1',
          waveform: 'triangle',
          frequency: 146.83,
          detune: 0,
          gain: 0.78,
          pitchEndRatio: 0.38,
        }),
        createDefaultOscillator({
          id: 'dng_drum_2',
          waveform: 'square',
          frequency: 220.0,
          detune: 11,
          gain: 0.22,
          pitchEndRatio: 0.28,
        }),
      ],
    }),
  },
];

export const DUNGEON_SYNTH_INSTRUMENTS: MapMidiInstrument[] = [
  {
    id: 'inst_dng_organ',
    name: 'Crypt Pipe Organ',
    sampleId: 'dungeon_pipe_organ',
    spriteKey: 'icon_hades_R',
    baseMidiNote: 60,
    volume: 0.78,
    transpose: 0,
  },
  {
    id: 'inst_dng_harpsi',
    name: 'Gothic Harpsichord',
    sampleId: 'dungeon_harpsichord',
    spriteKey: 'icon_hades_Q',
    baseMidiNote: 60,
    volume: 0.74,
    transpose: 0,
  },
  {
    id: 'inst_dng_bass',
    name: 'Catacomb Bass',
    sampleId: 'dungeon_catacomb_bass',
    spriteKey: 'icon_hades_E',
    baseMidiNote: 60,
    volume: 0.88,
    transpose: -12,
  },
  {
    id: 'inst_dng_bell',
    name: 'Iron Abbey Bell',
    sampleId: 'dungeon_abbey_bell',
    spriteKey: 'goldMine',
    baseMidiNote: 60,
    volume: 0.64,
    transpose: 0,
  },
  {
    id: 'inst_dng_drum',
    name: 'Dungeon Timpani',
    sampleId: 'dungeon_timpani',
    spriteKey: 'debrisStones',
    baseMidiNote: 60,
    volume: 0.74,
    transpose: 0,
  },
];

function buildDungeonCatacombsNotes(): MapMidiNote[] {
  const notes: MapMidiNote[] = [];
  let seq = 1;
  const push = (
    instrumentId: string,
    step: number,
    midi: number,
    durationSteps = 2,
    velocity = 0.85
  ) => {
    notes.push({
      id: `n_catacomb_${seq++}`,
      instrumentId,
      step,
      midi,
      durationSteps,
      velocity,
    });
  };

  // Mournful D Harmonic Minor catacomb organ lead (D4=62, E4=64, F4=65, G4=67, A4=69, Bb4=70, C#5=73, D5=74)
  const organLead: Array<[number, number, number, number]> = [
    // Bar 1 (Dm brooding statement)
    [0, 62, 4, 0.88], // D4
    [4, 69, 4, 0.92], // A4
    [8, 70, 3, 0.88], // Bb4
    [11, 69, 2, 0.84], // A4
    [13, 65, 3, 0.82], // F4
    // Bar 2 (Bb -> F descent)
    [16, 67, 4, 0.86], // G4
    [20, 65, 2, 0.84], // F4
    [22, 64, 2, 0.82], // E4
    [24, 65, 4, 0.86], // F4
    [28, 62, 4, 0.8], // D4
    // Bar 3 (Gm -> A7 leading tone)
    [32, 67, 4, 0.88], // G4
    [36, 70, 4, 0.9], // Bb4
    [40, 69, 4, 0.88], // A4
    [44, 73, 4, 0.92], // C#5
    // Bar 4 (Dm sigh into A turnaround)
    [48, 74, 6, 0.94], // D5
    [54, 70, 2, 0.84], // Bb4
    [56, 69, 4, 0.86], // A4
    [60, 64, 4, 0.8], // E4
    // Bar 5 (B section soaring lament Bb -> C)
    [64, 70, 4, 0.9], // Bb4
    [68, 74, 4, 0.92], // D5
    [72, 72, 4, 0.9], // C5
    [76, 67, 4, 0.84], // G4
    // Bar 6 (Dm -> Bb dark echo)
    [80, 69, 4, 0.9], // A4
    [84, 77, 4, 0.94], // F5
    [88, 76, 2, 0.88], // E5
    [90, 74, 2, 0.86], // D5
    [92, 70, 4, 0.86], // Bb4
    // Bar 7 (Gm -> A7 harmonic minor tension)
    [96, 67, 3, 0.86], // G4
    [99, 69, 2, 0.84], // A4
    [101, 70, 3, 0.88], // Bb4
    [104, 69, 4, 0.88], // A4
    [108, 73, 4, 0.92], // C#5
    // Bar 8 (Dm final cadence)
    [112, 74, 6, 0.94], // D5
    [118, 73, 2, 0.86], // C#5
    [120, 69, 4, 0.86], // A4
    [124, 62, 4, 0.84], // D4
  ];
  for (const [step, midi, dur, vel] of organLead) {
    push('inst_dng_organ', step, midi, dur, vel);
  }

  // Driving baroque harpsichord broken-chord patterns (on 8th-note grid)
  const barChords: Array<[number, number, number]> = [
    [62, 65, 69], // Bar 1: Dm
    [58, 62, 65], // Bar 2: Bb
    [55, 58, 62], // Bar 3: Gm (first half)
    [62, 65, 69], // Bar 4: Dm
    [58, 62, 65], // Bar 5: Bb -> C handled below
    [62, 65, 69], // Bar 6: Dm
    [55, 58, 62], // Bar 7: Gm -> A7
    [62, 65, 69], // Bar 8: Dm -> A7
  ];
  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;
    const triad = barChords[bar];
    const secondHalf =
      bar === 2 || bar === 6 || bar === 7
        ? [57, 61, 64] // A major (A3, C#4, E4)
        : bar === 4
          ? [60, 64, 67] // C major
          : triad;
    const patternFirst = [triad[0], triad[2], triad[1], triad[2]];
    const patternSecond = [secondHalf[0], secondHalf[2], secondHalf[1], secondHalf[2]];
    patternFirst.forEach((midi, idx) => {
      push('inst_dng_harpsi', base + idx * 2, midi, 2, idx === 0 ? 0.78 : 0.66);
    });
    patternSecond.forEach((midi, idx) => {
      push('inst_dng_harpsi', base + 8 + idx * 2, midi, 2, idx === 0 ? 0.78 : 0.68);
    });
  }

  // Deep pedal Catacomb Bass (shown in C3..C4 range, sounded 1 octave lower via transpose: -12)
  const bassBars: Array<[number, number, number, number]> = [
    [50, 50, 57, 50], // Bar 1: D -> D -> A -> D
    [58, 58, 53, 58], // Bar 2: Bb -> Bb -> F -> Bb
    [55, 55, 57, 49], // Bar 3: G -> G -> A -> C#
    [50, 57, 50, 52], // Bar 4: D -> A -> D -> E
    [58, 58, 60, 55], // Bar 5: Bb -> Bb -> C -> G
    [50, 50, 58, 58], // Bar 6: D -> D -> Bb -> Bb
    [55, 58, 57, 52], // Bar 7: G -> Bb -> A -> E
    [50, 53, 57, 49], // Bar 8: D -> F -> A -> C#
  ];
  bassBars.forEach(([b0, b1, b2, b3], barIdx) => {
    const base = barIdx * 16;
    push('inst_dng_bass', base + 0, b0, 4, 0.92);
    push('inst_dng_bass', base + 4, b1, 3, 0.8);
    push('inst_dng_bass', base + 8, b2, 4, 0.9);
    push('inst_dng_bass', base + 12, b3, 4, 0.84);
  });

  // Tolling Iron Abbey Bell on somber phrase anchors
  const bellHits: Array<[number, number, number]> = [
    [0, 74, 8],
    [24, 69, 6],
    [32, 79, 8],
    [48, 74, 8],
    [64, 82, 8],
    [80, 77, 8],
    [96, 79, 6],
    [108, 73, 4],
    [112, 74, 10],
  ];
  for (const [step, midi, dur] of bellHits) {
    push('inst_dng_bell', step, midi, dur, 0.72);
  }

  // Slow gothic dungeon timpani & muted iron snare
  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;
    push('inst_dng_drum', base + 0, 48, 2, 0.9);
    push('inst_dng_drum', base + 6, 48, 2, 0.68);
    push('inst_dng_drum', base + 8, 67, 1, 0.76);
    push('inst_dng_drum', base + 12, 48, 2, 0.72);
    if (bar === 3 || bar === 7) {
      push('inst_dng_drum', base + 14, 67, 1, 0.8);
      push('inst_dng_drum', base + 15, 72, 1, 0.72);
    } else if (bar % 2 === 1) {
      push('inst_dng_drum', base + 14, 72, 1, 0.56);
    }
  }

  return notes;
}

function buildDungeonNecropolisNotes(): MapMidiNote[] {
  const notes: MapMidiNote[] = [];
  let seq = 1;
  const push = (
    instrumentId: string,
    step: number,
    midi: number,
    durationSteps = 2,
    velocity = 0.85
  ) => {
    notes.push({
      id: `n_necro_${seq++}`,
      instrumentId,
      step,
      midi,
      durationSteps,
      velocity,
    });
  };

  // HOMM-style A Harmonic Minor Necropolis theme (A, B, C, D, E, F, G#)
  // Gothic Harpsichord plays an intricate 16th/8th baroque counterpoint Ostinato
  const harpsiBars: Array<number[]> = [
    // Am (A3=57, C4=60, E4=64, A4=69)
    [57, 64, 60, 64, 69, 64, 60, 64],
    // Fmaj7 (F3=53, A3=57, C4=60, E4=64)
    [53, 60, 57, 60, 64, 60, 57, 60],
    // Dm (D3=50, F3=53, A3=57, D4=62)
    [50, 57, 53, 57, 62, 57, 53, 57],
    // E7 (E3=52, G#3=56, B3=59, E4=64)
    [52, 59, 56, 59, 64, 59, 56, 59],
    // Am -> G (A3=57, C4=60, E4=64 | G3=55, B3=59, D4=62)
    [57, 64, 60, 64, 55, 62, 59, 62],
    // F -> Dm (F3=53, A3=57, C4=60 | D3=50, F3=53, A3=57)
    [53, 60, 57, 60, 50, 57, 53, 57],
    // Dm6 -> E7 (D3=50, F3=53, B3=59 | E3=52, G#3=56, B3=59)
    [50, 59, 53, 59, 52, 59, 56, 59],
    // Am cadence -> E7 turnaround (A3=57, C4=60, E4=64 | E4=64, D4=62, B3=59, G#3=56)
    [57, 64, 60, 64, 64, 62, 59, 56],
  ];
  harpsiBars.forEach((seq8, barIdx) => {
    const base = barIdx * 16;
    seq8.forEach((midi, i) => {
      push('inst_dng_harpsi', base + i * 2, midi, 2, i % 4 === 0 ? 0.86 : 0.72);
    });
  });

  // Soaring Crypt Pipe Organ baroque melody
  const organLead: Array<[number, number, number, number]> = [
    // Bar 1 (Am royal crypt motif)
    [0, 69, 4, 0.9], // A4
    [4, 72, 4, 0.92], // C5
    [8, 71, 2, 0.86], // B4
    [10, 69, 2, 0.84], // A4
    [12, 76, 4, 0.92], // E5
    // Bar 2 (F brooding answer)
    [16, 77, 4, 0.92], // F5
    [20, 76, 2, 0.86], // E5
    [22, 74, 2, 0.84], // D5
    [24, 72, 4, 0.88], // C5
    [28, 69, 4, 0.84], // A4
    // Bar 3 (Dm rise)
    [32, 74, 4, 0.9], // D5
    [36, 77, 4, 0.92], // F5
    [40, 76, 4, 0.88], // E5
    [44, 74, 4, 0.86], // D5
    // Bar 4 (E7 Phrygian/harmonic cadence)
    [48, 76, 6, 0.92], // E5
    [54, 74, 2, 0.84], // D5
    [56, 71, 4, 0.88], // B4
    [60, 68, 4, 0.86], // G#4
    // Bar 5 (Am -> G heroic dark march)
    [64, 69, 4, 0.9], // A4
    [68, 76, 4, 0.92], // E5
    [72, 74, 4, 0.9], // D5
    [76, 71, 4, 0.86], // B4
    // Bar 6 (F -> Dm descent)
    [80, 72, 4, 0.9], // C5
    [84, 77, 4, 0.94], // F5
    [88, 74, 4, 0.88], // D5
    [92, 69, 4, 0.84], // A4
    // Bar 7 (Bdim -> E7 climax)
    [96, 71, 3, 0.88], // B4
    [99, 72, 2, 0.86], // C5
    [101, 74, 3, 0.9], // D5
    [104, 76, 4, 0.92], // E5
    [108, 80, 4, 0.94], // G#5
    // Bar 8 (Am tragic crown)
    [112, 81, 6, 0.95], // A5
    [118, 76, 2, 0.86], // E5
    [120, 72, 4, 0.86], // C5
    [124, 71, 4, 0.84], // B4
  ];
  for (const [step, midi, dur, vel] of organLead) {
    push('inst_dng_organ', step, midi, dur, vel);
  }

  // Marching Catacomb Bass (sounded 1 octave lower via transpose: -12)
  const bassBars: Array<[number, number, number, number]> = [
    [57, 57, 52, 57], // Bar 1: A - A - E - A
    [53, 53, 60, 53], // Bar 2: F - F - C - F
    [50, 50, 57, 50], // Bar 3: D - D - A - D
    [52, 56, 59, 52], // Bar 4: E - G# - B - E
    [57, 52, 55, 50], // Bar 5: A - E - G - D
    [53, 60, 50, 57], // Bar 6: F - C - D - A
    [50, 53, 52, 56], // Bar 7: D - F - E - G#
    [57, 60, 52, 56], // Bar 8: A - C - E - G#
  ];
  bassBars.forEach(([b0, b1, b2, b3], barIdx) => {
    const base = barIdx * 16;
    push('inst_dng_bass', base + 0, b0, 4, 0.92);
    push('inst_dng_bass', base + 4, b1, 3, 0.82);
    push('inst_dng_bass', base + 8, b2, 4, 0.9);
    push('inst_dng_bass', base + 12, b3, 4, 0.85);
  });

  // Iron Abbey Bell baroque accents
  const bellHits: Array<[number, number, number]> = [
    [0, 81, 6],
    [12, 76, 4],
    [16, 77, 6],
    [32, 74, 6],
    [48, 76, 6],
    [60, 80, 4],
    [64, 81, 6],
    [84, 77, 6],
    [108, 80, 4],
    [112, 81, 10],
  ];
  for (const [step, midi, dur] of bellHits) {
    push('inst_dng_bell', step, midi, dur, 0.68);
  }

  // Steadfast tactical dungeon war-march drums
  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;
    push('inst_dng_drum', base + 0, 48, 2, 0.92);
    push('inst_dng_drum', base + 4, 67, 1, 0.78);
    push('inst_dng_drum', base + 8, 48, 2, 0.88);
    push('inst_dng_drum', base + 10, 48, 1, 0.68);
    push('inst_dng_drum', base + 12, 67, 1, 0.82);
    if (bar === 3 || bar === 7) {
      push('inst_dng_drum', base + 14, 67, 1, 0.82);
      push('inst_dng_drum', base + 15, 72, 1, 0.74);
    }
  }

  return notes;
}

export function createDungeonCatacombsSong(): MapMidiSong {
  return {
    id: 'song_catacombs_of_ash',
    name: 'Catacombs of Ash (Dungeon)',
    bpm: 104,
    stepsPerBar: 16,
    totalBars: 8,
    quantize: '1/16',
    loop: true,
    instruments: DUNGEON_SYNTH_INSTRUMENTS.map((inst) => ({ ...inst })),
    notes: buildDungeonCatacombsNotes(),
  };
}

export function createDungeonNecropolisSong(): MapMidiSong {
  return {
    id: 'song_necropolis_citadel',
    name: 'Necropolis Citadel (Dungeon)',
    bpm: 112,
    stepsPerBar: 16,
    totalBars: 8,
    quantize: '1/16',
    loop: true,
    instruments: DUNGEON_SYNTH_INSTRUMENTS.map((inst) => ({ ...inst })),
    notes: buildDungeonNecropolisNotes(),
  };
}

export function mergeDungeonSynthSamples(existing: MapAudioSample[]): MapAudioSample[] {
  const byId = new Set(existing.map((s) => s.id));
  const additions = DUNGEON_SYNTH_SAMPLES.filter((s) => !byId.has(s.id)).map(
    (s) => JSON.parse(JSON.stringify(s)) as MapAudioSample
  );
  return [...existing, ...additions];
}

