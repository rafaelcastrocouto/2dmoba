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
