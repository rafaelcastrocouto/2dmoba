import type {
  MapAudioSample,
  MapAudioSampleOscillator,
  MapAudioSampleSynthParams,
} from '../../../game/constants';

export interface SpectrogramData {
  cols: number;
  bins: number;
  sampleRate: number;
  duration: number;
  magnitudes: Float32Array; // normalized 0..1 [col * bins + bin]
  waveformMin: Float32Array;
  waveformMax: Float32Array;
}

export function createOscillatorId(): string {
  return `osc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createSampleId(prefix = 'sample'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultOscillator(
  overrides: Partial<MapAudioSampleOscillator> = {}
): MapAudioSampleOscillator {
  return {
    id: createOscillatorId(),
    enabled: true,
    waveform: 'sawtooth',
    frequency: 220,
    detune: 0,
    gain: 0.45,
    pitchEndRatio: 1,
    ...overrides,
  };
}

export function createDefaultSynthParams(
  overrides: Partial<MapAudioSampleSynthParams> = {}
): MapAudioSampleSynthParams {
  return {
    duration: 0.55,
    masterGain: 0.85,
    attack: 0.015,
    decay: 0.14,
    sustain: 0.45,
    release: 0.18,
    filterType: 'lowpass',
    filterFreq: 3400,
    filterQ: 1.8,
    noiseMix: 0,
    playbackRate: 1,
    trimStart: 0,
    trimEnd: 1,
    fadeIn: 0,
    fadeOut: 0.02,
    normalize: true,
    reverse: false,
    oscillators: [
      createDefaultOscillator({
        id: 'osc_1',
        waveform: 'sawtooth',
        frequency: 220,
        detune: -8,
        gain: 0.55,
        pitchEndRatio: 1,
      }),
      createDefaultOscillator({
        id: 'osc_2',
        waveform: 'square',
        frequency: 440,
        detune: 9,
        gain: 0.35,
        pitchEndRatio: 1,
      }),
      createDefaultOscillator({
        id: 'osc_3',
        enabled: false,
        waveform: 'sine',
        frequency: 110,
        detune: 0,
        gain: 0.5,
        pitchEndRatio: 0.5,
      }),
    ],
    ...overrides,
  };
}

export const SAMPLE_SYNTH_PRESETS: Array<{
  id: string;
  label: string;
  synth: MapAudioSampleSynthParams;
}> = [
  {
    id: 'laser',
    label: 'Laser Zap',
    synth: createDefaultSynthParams({
      duration: 0.32,
      attack: 0.005,
      decay: 0.12,
      sustain: 0.2,
      release: 0.12,
      filterType: 'bandpass',
      filterFreq: 2100,
      filterQ: 2.5,
      oscillators: [
        createDefaultOscillator({
          id: 'osc_1',
          waveform: 'sawtooth',
          frequency: 980,
          detune: 0,
          gain: 0.65,
          pitchEndRatio: 0.22,
        }),
        createDefaultOscillator({
          id: 'osc_2',
          waveform: 'triangle',
          frequency: 660,
          detune: 12,
          gain: 0.45,
          pitchEndRatio: 0.3,
        }),
      ],
    }),
  },
  {
    id: 'sword',
    label: 'Sword Hit',
    synth: createDefaultSynthParams({
      duration: 0.28,
      attack: 0.003,
      decay: 0.09,
      sustain: 0.15,
      release: 0.14,
      filterType: 'highpass',
      filterFreq: 420,
      filterQ: 1.4,
      noiseMix: 0.42,
      oscillators: [
        createDefaultOscillator({
          id: 'osc_1',
          waveform: 'square',
          frequency: 310,
          detune: -25,
          gain: 0.55,
          pitchEndRatio: 0.45,
        }),
        createDefaultOscillator({
          id: 'osc_2',
          waveform: 'sawtooth',
          frequency: 520,
          detune: 35,
          gain: 0.4,
          pitchEndRatio: 0.6,
        }),
      ],
    }),
  },
  {
    id: 'chime',
    label: 'Gold Chime',
    synth: createDefaultSynthParams({
      duration: 0.48,
      attack: 0.006,
      decay: 0.18,
      sustain: 0.35,
      release: 0.22,
      filterType: 'lowpass',
      filterFreq: 6800,
      filterQ: 0.9,
      oscillators: [
        createDefaultOscillator({
          id: 'osc_1',
          waveform: 'sine',
          frequency: 880,
          detune: 0,
          gain: 0.6,
          pitchEndRatio: 1.5,
        }),
        createDefaultOscillator({
          id: 'osc_2',
          waveform: 'triangle',
          frequency: 1320,
          detune: 6,
          gain: 0.35,
          pitchEndRatio: 1.25,
        }),
      ],
    }),
  },
  {
    id: 'boom',
    label: 'Impact Boom',
    synth: createDefaultSynthParams({
      duration: 0.68,
      attack: 0.004,
      decay: 0.26,
      sustain: 0.12,
      release: 0.3,
      filterType: 'lowpass',
      filterFreq: 680,
      filterQ: 2.2,
      noiseMix: 0.55,
      oscillators: [
        createDefaultOscillator({
          id: 'osc_1',
          waveform: 'sine',
          frequency: 150,
          detune: 0,
          gain: 0.85,
          pitchEndRatio: 0.28,
        }),
        createDefaultOscillator({
          id: 'osc_2',
          waveform: 'triangle',
          frequency: 95,
          detune: -10,
          gain: 0.55,
          pitchEndRatio: 0.35,
        }),
      ],
    }),
  },
  {
    id: 'pad',
    label: 'Arcane Chord',
    synth: createDefaultSynthParams({
      duration: 1.25,
      attack: 0.18,
      decay: 0.32,
      sustain: 0.68,
      release: 0.45,
      filterType: 'lowpass',
      filterFreq: 2400,
      filterQ: 3.1,
      oscillators: [
        createDefaultOscillator({
          id: 'osc_1',
          waveform: 'sawtooth',
          frequency: 220,
          detune: -12,
          gain: 0.42,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'osc_2',
          waveform: 'sawtooth',
          frequency: 277.18,
          detune: 8,
          gain: 0.36,
          pitchEndRatio: 1,
        }),
        createDefaultOscillator({
          id: 'osc_3',
          enabled: true,
          waveform: 'triangle',
          frequency: 329.63,
          detune: 14,
          gain: 0.38,
          pitchEndRatio: 1,
        }),
      ],
    }),
  },
];

export function createDefaultAudioSample(index = 1): MapAudioSample {
  return {
    id: createSampleId('sfx'),
    name: `Synth Sample ${index}`,
    source: 'synth',
    durationSec: 0.55,
    synth: createDefaultSynthParams(),
  };
}

export function cloneAudioSamples(samples?: MapAudioSample[]): MapAudioSample[] {
  if (!samples || samples.length === 0) return [];
  return JSON.parse(JSON.stringify(samples)) as MapAudioSample[];
}

export function pickPreferredWebmMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

export function blobToWebmDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to encode audio blob.'));
        return;
      }
      // Normalize mime prefix to audio/webm;base64 so map JSON strictly carries WebM data URLs
      const commaIdx = reader.result.indexOf(',');
      const payload = commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : '';
      resolve(`data:audio/webm;base64,${payload}`);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Audio encoding failed.'));
    reader.readAsDataURL(blob);
  });
}

let sharedEditorAudioCtx: AudioContext | null = null;
export function getEditorAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedEditorAudioCtx || sharedEditorAudioCtx.state === 'closed') {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      sharedEditorAudioCtx = new AC();
    }
  }
  if (sharedEditorAudioCtx && sharedEditorAudioCtx.state === 'suspended') {
    sharedEditorAudioCtx.resume().catch(() => {});
  }
  return sharedEditorAudioCtx;
}

export async function decodeAudioDataUrl(dataUrl: string): Promise<AudioBuffer | null> {
  if (!dataUrl) return null;
  const ctx = getEditorAudioContext();
  if (!ctx) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const b64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!b64) return null;
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return await ctx.decodeAudioData(bytes.buffer.slice(0));
  } catch {
    return null;
  }
}

export async function renderSynthToAudioBuffer(
  rawSynth: MapAudioSampleSynthParams,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const duration = Math.max(0.08, Math.min(8, rawSynth.duration || 0.55));
  const rate = Math.max(0.25, Math.min(2.5, rawSynth.playbackRate || 1));
  const frameCount = Math.max(256, Math.round((duration / rate) * sampleRate));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const offline = new OfflineCtx(1, frameCount, sampleRate);
  const effectiveDuration = frameCount / sampleRate;

  const envelopeGain = offline.createGain();
  const filter = offline.createBiquadFilter();
  filter.type = rawSynth.filterType || 'lowpass';
  filter.frequency.setValueAtTime(
    Math.max(30, Math.min(sampleRate * 0.45, rawSynth.filterFreq || 3400)),
    0
  );
  filter.Q.setValueAtTime(Math.max(0.1, Math.min(20, rawSynth.filterQ || 1)), 0);

  const attack = Math.max(0.002, Math.min(effectiveDuration * 0.7, rawSynth.attack / rate));
  const decay = Math.max(0.005, Math.min(effectiveDuration * 0.7, rawSynth.decay / rate));
  const release = Math.max(0.01, Math.min(effectiveDuration * 0.85, rawSynth.release / rate));
  const sustain = Math.max(0.001, Math.min(1, rawSynth.sustain));
  const master = Math.max(0.01, Math.min(1.5, rawSynth.masterGain));

  const sustainStart = Math.min(effectiveDuration - release, attack + decay);
  const releaseStart = Math.max(attack, effectiveDuration - release);

  envelopeGain.gain.setValueAtTime(0.0001, 0);
  envelopeGain.gain.linearRampToValueAtTime(master, attack);
  envelopeGain.gain.linearRampToValueAtTime(Math.max(0.001, master * sustain), sustainStart);
  envelopeGain.gain.setValueAtTime(Math.max(0.001, master * sustain), releaseStart);
  envelopeGain.gain.exponentialRampToValueAtTime(0.0001, effectiveDuration);

  envelopeGain.connect(filter);
  filter.connect(offline.destination);

  const activeOscs = rawSynth.oscillators.filter((osc) => osc.enabled && osc.gain > 0.001);
  for (const oscDef of activeOscs) {
    const osc = offline.createOscillator();
    const oscGain = offline.createGain();
    osc.type = oscDef.waveform;
    const startFreq = Math.max(20, Math.min(18000, oscDef.frequency * rate));
    const endFreq = Math.max(
      20,
      Math.min(18000, startFreq * Math.max(0.1, Math.min(4, oscDef.pitchEndRatio || 1)))
    );
    osc.frequency.setValueAtTime(startFreq, 0);
    if (Math.abs(endFreq - startFreq) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, Math.max(0.01, effectiveDuration * 0.95));
    }
    osc.detune.setValueAtTime(oscDef.detune || 0, 0);
    oscGain.gain.setValueAtTime(Math.max(0, Math.min(1, oscDef.gain)), 0);
    osc.connect(oscGain);
    oscGain.connect(envelopeGain);
    osc.start(0);
    osc.stop(effectiveDuration);
  }

  if (rawSynth.noiseMix > 0.005) {
    const noiseBuf = offline.createBuffer(1, frameCount, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = offline.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const noiseGain = offline.createGain();
    noiseGain.gain.setValueAtTime(Math.max(0, Math.min(1, rawSynth.noiseMix)), 0);
    noiseSrc.connect(noiseGain);
    noiseGain.connect(envelopeGain);
    noiseSrc.start(0);
    noiseSrc.stop(effectiveDuration);
  }

  const rendered = await offline.startRendering();
  return applyAudioEditParams(rendered, rawSynth, false);
}

export async function applyAudioEditParams(
  source: AudioBuffer,
  edits: Pick<
    MapAudioSampleSynthParams,
    | 'trimStart'
    | 'trimEnd'
    | 'playbackRate'
    | 'fadeIn'
    | 'fadeOut'
    | 'normalize'
    | 'reverse'
    | 'filterType'
    | 'filterFreq'
    | 'filterQ'
    | 'masterGain'
  >,
  applyFilterAndRate = true
): Promise<AudioBuffer> {
  const sampleRate = source.sampleRate;
  const totalLen = source.length;
  const tStart = Math.max(0, Math.min(0.95, edits.trimStart ?? 0));
  const tEnd = Math.max(tStart + 0.02, Math.min(1, edits.trimEnd ?? 1));
  const startSample = Math.floor(tStart * totalLen);
  const endSample = Math.max(startSample + 64, Math.floor(tEnd * totalLen));
  const sliceLen = Math.max(64, endSample - startSample);

  const ctx = getEditorAudioContext();
  const mono = new Float32Array(sliceLen);
  const numChannels = Math.max(1, source.numberOfChannels);
  for (let ch = 0; ch < numChannels; ch++) {
    const chData = source.getChannelData(ch);
    for (let i = 0; i < sliceLen; i++) {
      mono[i] += (chData[startSample + i] ?? 0) / numChannels;
    }
  }

  if (edits.reverse) {
    mono.reverse();
  }

  let processedBuffer: AudioBuffer;
  if (applyFilterAndRate) {
    const rate = Math.max(0.25, Math.min(2.5, edits.playbackRate || 1));
    const outLen = Math.max(128, Math.round(sliceLen / rate));
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    const offline = new OfflineCtx(1, outLen, sampleRate);
    const inBuf = offline.createBuffer(1, sliceLen, sampleRate);
    inBuf.copyToChannel(mono, 0);

    const src = offline.createBufferSource();
    src.buffer = inBuf;
    src.playbackRate.setValueAtTime(rate, 0);

    const filter = offline.createBiquadFilter();
    filter.type = edits.filterType || 'lowpass';
    filter.frequency.setValueAtTime(
      Math.max(30, Math.min(sampleRate * 0.45, edits.filterFreq || 8000)),
      0
    );
    filter.Q.setValueAtTime(Math.max(0.1, Math.min(20, edits.filterQ || 1)), 0);

    const gain = offline.createGain();
    gain.gain.setValueAtTime(Math.max(0.05, Math.min(1.5, edits.masterGain ?? 0.85)), 0);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(offline.destination);
    src.start(0);
    processedBuffer = await offline.startRendering();
  } else if (ctx) {
    processedBuffer = ctx.createBuffer(1, sliceLen, sampleRate);
    processedBuffer.copyToChannel(mono, 0);
  } else {
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    const offline = new OfflineCtx(1, sliceLen, sampleRate);
    processedBuffer = offline.createBuffer(1, sliceLen, sampleRate);
    processedBuffer.copyToChannel(mono, 0);
  }

  const outData = processedBuffer.getChannelData(0);
  const fadeInSamples = Math.min(
    Math.floor(outData.length * 0.45),
    Math.max(0, Math.round((edits.fadeIn || 0) * sampleRate))
  );
  const fadeOutSamples = Math.min(
    Math.floor(outData.length * 0.45),
    Math.max(0, Math.round((edits.fadeOut || 0) * sampleRate))
  );
  for (let i = 0; i < fadeInSamples; i++) {
    outData[i] *= i / Math.max(1, fadeInSamples);
  }
  for (let i = 0; i < fadeOutSamples; i++) {
    const idx = outData.length - 1 - i;
    if (idx >= 0) outData[idx] *= i / Math.max(1, fadeOutSamples);
  }

  if (edits.normalize) {
    let peak = 0;
    for (let i = 0; i < outData.length; i++) {
      const a = Math.abs(outData[i]);
      if (a > peak) peak = a;
    }
    if (peak > 0.001 && peak !== 0.92) {
      const scale = Math.min(8, 0.92 / peak);
      for (let i = 0; i < outData.length; i++) {
        outData[i] = Math.max(-1, Math.min(1, outData[i] * scale));
      }
    }
  }

  return processedBuffer;
}

export async function encodeAudioBufferToWebmDataUrl(buffer: AudioBuffer): Promise<string> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is unavailable in this browser.');
  }
  const ctx = getEditorAudioContext();
  if (!ctx) {
    throw new Error('Web Audio AudioContext is unavailable.');
  }
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
  const dest = ctx.createMediaStreamDestination();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(dest);

  const mimeType = pickPreferredWebmMimeType();
  const recorder = mimeType
    ? new MediaRecorder(dest.stream, { mimeType })
    : new MediaRecorder(dest.stream);
  const chunks: BlobPart[] = [];

  return new Promise<string>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
    }, Math.max(1500, Math.round(buffer.duration * 1000) + 1200));

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => {
      window.clearTimeout(timeoutId);
      reject(new Error('Failed while encoding WebM audio.'));
    };
    recorder.onstop = async () => {
      window.clearTimeout(timeoutId);
      try {
        dest.stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      if (chunks.length === 0) {
        reject(new Error('Encoded WebM stream was empty.'));
        return;
      }
      try {
        const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
        const dataUrl = await blobToWebmDataUrl(blob);
        resolve(dataUrl);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to build WebM base64 string.'));
      }
    };

    src.onended = () => {
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, 60);
    };

    recorder.start(50);
    src.start(0);
  });
}

function fftInPlace(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; (j & bit) !== 0; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextRe;
      }
    }
  }
}

export function computeSpectrogramData(
  buffer: AudioBuffer,
  targetCols = 220,
  fftSize = 512
): SpectrogramData {
  const cols = Math.max(32, Math.min(360, targetCols));
  const bins = fftSize >> 1;
  const channel = buffer.getChannelData(0);
  const len = channel.length;
  const magnitudes = new Float32Array(cols * bins);
  const waveformMin = new Float32Array(cols);
  const waveformMax = new Float32Array(cols);

  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);

  for (let c = 0; c < cols; c++) {
    const center = Math.floor((c / Math.max(1, cols - 1)) * Math.max(0, len - 1));
    const halfWin = fftSize >> 1;
    const sliceStart = Math.floor((c / cols) * len);
    const sliceEnd = Math.max(sliceStart + 1, Math.floor(((c + 1) / cols) * len));
    let wMin = 1;
    let wMax = -1;
    for (let s = sliceStart; s < sliceEnd && s < len; s++) {
      const v = channel[s];
      if (v < wMin) wMin = v;
      if (v > wMax) wMax = v;
    }
    waveformMin[c] = wMin > wMax ? 0 : wMin;
    waveformMax[c] = wMin > wMax ? 0 : wMax;

    for (let i = 0; i < fftSize; i++) {
      const idx = center - halfWin + i;
      const sample = idx >= 0 && idx < len ? channel[idx] : 0;
      re[i] = sample * hann[i];
      im[i] = 0;
    }

    fftInPlace(re, im);

    for (let b = 0; b < bins; b++) {
      const mag = Math.hypot(re[b], im[b]) / (fftSize * 0.25);
      const db = 20 * Math.log10(Math.max(1e-5, mag));
      // Map [-72 dB .. 0 dB] -> [0 .. 1]
      const norm = Math.max(0, Math.min(1, (db + 72) / 72));
      magnitudes[c * bins + b] = norm;
    }
  }

  return {
    cols,
    bins,
    sampleRate: buffer.sampleRate,
    duration: buffer.duration,
    magnitudes,
    waveformMin,
    waveformMax,
  };
}

export function formatBytesCompact(b64DataUrl?: string): string {
  if (!b64DataUrl) return 'Not baked';
  const comma = b64DataUrl.indexOf(',');
  const b64Len = comma >= 0 ? b64DataUrl.length - comma - 1 : b64DataUrl.length;
  const approxBytes = Math.round((b64Len * 3) / 4);
  if (approxBytes < 1024) return `${approxBytes} B WebM`;
  return `${(approxBytes / 1024).toFixed(1)} KB WebM`;
}
