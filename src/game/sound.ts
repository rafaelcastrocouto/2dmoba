import type { MapAudioSample } from './constants';
import { AbilityKey } from './types';

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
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
    return bytes.buffer;
  } catch {
    return null;
  }
}

class SoundFX {
  ctx: AudioContext | null = null;
  muted = false;
  masterVolume = 0.85;
  sfxVolume = 0.85;
  private mapSamples = new Map<string, MapAudioSample>();
  private decodedBufferCache = new Map<string, AudioBuffer>();
  private decodingPending = new Map<string, Promise<AudioBuffer | null>>();

  ensure(): AudioContext | null {
    if (this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  registerMapSamples(samples?: MapAudioSample[]): void {
    this.mapSamples.clear();
    if (!samples) return;
    for (const sample of samples) {
      if (sample?.id) {
        this.mapSamples.set(sample.id, sample);
      }
      if (sample?.name) {
        this.mapSamples.set(sample.name.toLowerCase(), sample);
      }
    }
  }

  async playAudioDataUrl(dataUrl: string, vol = 1): Promise<boolean> {
    const ctx = this.ensure();
    if (!ctx || !dataUrl) return false;
    let buffer = this.decodedBufferCache.get(dataUrl) ?? null;
    if (!buffer) {
      let pending = this.decodingPending.get(dataUrl);
      if (!pending) {
        pending = (async () => {
          const ab = dataUrlToArrayBuffer(dataUrl);
          if (!ab) return null;
          try {
            const decoded = await ctx.decodeAudioData(ab.slice(0));
            if (this.decodedBufferCache.size > 64) {
              this.decodedBufferCache.clear();
            }
            this.decodedBufferCache.set(dataUrl, decoded);
            return decoded;
          } catch {
            return null;
          } finally {
            this.decodingPending.delete(dataUrl);
          }
        })();
        this.decodingPending.set(dataUrl, pending);
      }
      buffer = await pending;
    }
    if (!buffer) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.001, Math.min(2, vol * this.masterVolume * this.sfxVolume));
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    return true;
  }

  async playSample(sampleIdOrName: string, vol = 1): Promise<boolean> {
    const sample =
      this.mapSamples.get(sampleIdOrName) ??
      this.mapSamples.get(sampleIdOrName.toLowerCase());
    if (!sample?.audioWebmBase64) return false;
    return this.playAudioDataUrl(sample.audioWebmBase64, vol);
  }

  tone(
    f1: number,
    f2: number,
    dur: number,
    type: OscillatorType,
    vol = 0.07,
    delay = 0
  ) {
    const ctx = this.ensure();
    if (!ctx) return;
    const scaledVol = Math.max(0.001, vol * this.masterVolume * this.sfxVolume);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  melee() {
    this.tone(155, 65, 0.1, 'triangle', 0.09);
  }
  bow() {
    this.tone(640, 270, 0.08, 'sine', 0.05);
  }
  spellBolt() {
    this.tone(420, 190, 0.09, 'triangle', 0.045);
  }
  skill(k: AbilityKey) {
    if (k === 'Q') this.tone(330, 145, 0.15, 'sawtooth', 0.06);
    if (k === 'W') this.tone(290, 490, 0.17, 'sine', 0.06);
    if (k === 'E') this.tone(430, 210, 0.13, 'triangle', 0.07);
    if (k === 'R') {
      this.tone(240, 520, 0.2, 'sawtooth', 0.07);
      this.tone(480, 190, 0.22, 'triangle', 0.07, 0.07);
    }
  }
  impact() {
    this.tone(115, 42, 0.19, 'square', 0.08);
  }
  tower() {
    this.tone(360, 170, 0.13, 'square', 0.045);
  }
  gold() {
    this.tone(880, 1320, 0.09, 'sine', 0.055);
  }
  levelUp() {
    this.tone(440, 440, 0.09, 'triangle', 0.07, 0);
    this.tone(554, 554, 0.09, 'triangle', 0.07, 0.08);
    this.tone(659, 659, 0.15, 'triangle', 0.08, 0.16);
  }
  kill() {
    this.tone(523, 261, 0.2, 'sawtooth', 0.08);
  }
  victory() {
    [440, 554, 659, 880].forEach((f, i) => this.tone(f, f, 0.2, 'triangle', 0.08, i * 0.1));
  }
  defeat() {
    [392, 349, 311, 261].forEach((f, i) => this.tone(f, f, 0.22, 'sawtooth', 0.06, i * 0.12));
  }
  uiConfirm() {
    this.tone(620, 880, 0.07, 'sine', 0.045);
  }
}

export const sfx = new SoundFX();
