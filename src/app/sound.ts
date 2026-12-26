import type {
  MapAudioSample,
  MapAudioSampleSynthParams,
  MapMidiInstrument,
  MapMidiSong,
  MapSoundtrack,
} from './constants';
import { AbilityKey } from './types';

export function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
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
  musicVolume = 0.65;
  private mapSamples = new Map<string, MapAudioSample>();
  private decodedBufferCache = new Map<string, AudioBuffer>();
  private decodingPending = new Map<string, Promise<AudioBuffer | null>>();
  private noiseBuffer: AudioBuffer | null = null;

  // Map soundtrack sequencer state
  private soundtrack: MapSoundtrack | null = null;
  private activeSongOverride: MapMidiSong | null = null;
  private musicTimerId: number | null = null;
  private musicRunning = false;
  private musicPaused = false;
  private musicStartTime = 0;
  private musicScheduledUntilStep = 0;
  private musicCurrentStep = 0;
  private musicStepOffset = 0;

  ensure(channel: 'sfx' | 'music' | 'any' = 'sfx'): AudioContext | null {
    if (this.muted || this.masterVolume <= 0.001) return null;
    if (channel === 'sfx' && this.sfxVolume <= 0.001) return null;
    if (channel === 'music' && this.musicVolume <= 0.001) return null;
    return this.ensureContext();
  }

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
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

  private getChannelGain(channel: 'sfx' | 'music', bypassMute = false): number {
    if (!bypassMute && this.muted) return 0;
    const master = bypassMute ? Math.max(0.2, this.masterVolume) : this.masterVolume;
    const chVol = channel === 'music' ? this.musicVolume : this.sfxVolume;
    return Math.max(0, Math.min(2, master * (bypassMute ? Math.max(0.2, chVol) : chVol)));
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.max(2048, Math.floor(ctx.sampleRate * 1.0));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  registerGameSamples(samples?: MapAudioSample[]): void {
    this.mapSamples.clear();
    if (!Array.isArray(samples)) return;
    for (const sample of samples) {
      if (sample?.id) {
        this.mapSamples.set(sample.id, sample);
      }
      if (sample?.name) {
        this.mapSamples.set(sample.name.toLowerCase(), sample);
      }
      if (sample?.audioWebmBase64 && this.ctx) {
        void this.decodeAudioDataUrl(sample.audioWebmBase64, this.ctx);
      }
    }
  }

  async preloadSample(sample: MapAudioSample): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || !sample.audioWebmBase64) return;
    await this.decodeAudioDataUrl(sample.audioWebmBase64, ctx);
  }

  private async decodeAudioDataUrl(
    dataUrl: string,
    ctx: AudioContext
  ): Promise<AudioBuffer | null> {
    if (!dataUrl) return null;
    const cached = this.decodedBufferCache.get(dataUrl);
    if (cached) return cached;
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
    return pending;
  }

  async playAudioDataUrl(
    dataUrl: string,
    vol = 1,
    playbackRate = 1,
    startTimeOffsetSec = 0,
    channel: 'sfx' | 'music' = 'sfx',
    bypassMute = false
  ): Promise<boolean> {
    const ctx = bypassMute ? this.ensureContext() : this.ensure(channel);
    if (!ctx || !dataUrl) return false;
    const buffer = await this.decodeAudioDataUrl(dataUrl, ctx);
    if (!buffer) return false;
    const gainScale = this.getChannelGain(channel, bypassMute);
    if (gainScale <= 0.001) return false;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(
      Math.max(0.125, Math.min(8, playbackRate)),
      ctx.currentTime + Math.max(0, startTimeOffsetSec)
    );
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.001, Math.min(2, vol * gainScale));
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime + Math.max(0, startTimeOffsetSec));
    return true;
  }

  async playSample(sampleIdOrName: string, vol = 1): Promise<boolean> {
    const sample =
      this.mapSamples.get(sampleIdOrName) ??
      this.mapSamples.get(sampleIdOrName.toLowerCase());
    if (!sample) return false;
    if (sample.audioWebmBase64) {
      return this.playAudioDataUrl(sample.audioWebmBase64, vol);
    }
    if (sample.synth) {
      return this.playSynthParams(sample.synth, 1, vol, sample.synth.duration, 0, 'sfx');
    }
    return false;
  }

  playSynthParams(
    rawSynth: MapAudioSampleSynthParams,
    pitchRatio = 1,
    vol = 1,
    overrideDurationSec?: number,
    startDelaySec = 0,
    channel: 'sfx' | 'music' = 'sfx',
    bypassMute = false
  ): boolean {
    const ctx = bypassMute ? this.ensureContext() : this.ensure(channel);
    if (!ctx) return false;
    const chGain = this.getChannelGain(channel, bypassMute);
    if (chGain <= 0.001) return false;

    const startTime = ctx.currentTime + Math.max(0, startDelaySec);
    const rate = Math.max(0.25, Math.min(2.5, rawSynth.playbackRate || 1));
    const baseDur = overrideDurationSec ?? rawSynth.duration ?? 0.35;
    const effectiveDuration = Math.max(0.06, Math.min(4, baseDur));
    const safePitchRatio = Math.max(0.125, Math.min(8, pitchRatio * rate));

    const envelopeGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = rawSynth.filterType || 'lowpass';
    const scaledFilterFreq = Math.max(
      40,
      Math.min(ctx.sampleRate * 0.45, (rawSynth.filterFreq || 4200) * Math.sqrt(safePitchRatio))
    );
    filter.frequency.setValueAtTime(scaledFilterFreq, startTime);
    filter.Q.setValueAtTime(Math.max(0.1, Math.min(18, rawSynth.filterQ || 1)), startTime);

    const attack = Math.max(0.002, Math.min(effectiveDuration * 0.45, rawSynth.attack || 0.008));
    const decay = Math.max(0.005, Math.min(effectiveDuration * 0.55, rawSynth.decay || 0.12));
    const release = Math.max(0.01, Math.min(effectiveDuration * 0.65, rawSynth.release || 0.1));
    const sustain = Math.max(0.001, Math.min(1, rawSynth.sustain ?? 0.45));
    const master = Math.max(
      0.001,
      Math.min(1.5, (rawSynth.masterGain ?? 0.8) * vol * chGain * 0.36)
    );

    const sustainStart = Math.min(effectiveDuration - release * 0.5, attack + decay);
    const releaseStart = Math.max(attack, effectiveDuration - release);

    envelopeGain.gain.setValueAtTime(0.0001, startTime);
    envelopeGain.gain.linearRampToValueAtTime(master, startTime + attack);
    envelopeGain.gain.linearRampToValueAtTime(
      Math.max(0.0005, master * sustain),
      startTime + sustainStart
    );
    envelopeGain.gain.setValueAtTime(
      Math.max(0.0005, master * sustain),
      startTime + releaseStart
    );
    envelopeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + effectiveDuration);

    envelopeGain.connect(filter);
    filter.connect(ctx.destination);

    const activeOscs = (rawSynth.oscillators ?? []).filter(
      (osc) => osc.enabled && osc.gain > 0.001
    );
    for (const oscDef of activeOscs) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = oscDef.waveform;
      const startFreq = Math.max(20, Math.min(16000, oscDef.frequency * safePitchRatio));
      const endFreq = Math.max(
        20,
        Math.min(16000, startFreq * Math.max(0.1, Math.min(4, oscDef.pitchEndRatio || 1)))
      );
      osc.frequency.setValueAtTime(startFreq, startTime);
      if (Math.abs(endFreq - startFreq) > 0.5) {
        osc.frequency.exponentialRampToValueAtTime(
          endFreq,
          startTime + Math.max(0.01, effectiveDuration * 0.9)
        );
      }
      osc.detune.setValueAtTime(oscDef.detune || 0, startTime);
      oscGain.gain.setValueAtTime(Math.max(0, Math.min(1, oscDef.gain)), startTime);
      osc.connect(oscGain);
      oscGain.connect(envelopeGain);
      osc.start(startTime);
      osc.stop(startTime + effectiveDuration + 0.02);
    }

    if ((rawSynth.noiseMix ?? 0) > 0.005) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.getNoiseBuffer(ctx);
      noiseSrc.playbackRate.setValueAtTime(
        Math.max(0.35, Math.min(3, Math.sqrt(safePitchRatio))),
        startTime
      );
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(Math.max(0, Math.min(1, rawSynth.noiseMix)), startTime);
      noiseSrc.connect(noiseGain);
      noiseGain.connect(envelopeGain);
      noiseSrc.start(startTime);
      noiseSrc.stop(startTime + effectiveDuration + 0.02);
    }

    return true;
  }

  playSampleNote(
    sampleIdOrName: string,
    midiNote = 60,
    vol = 1,
    durationSec = 0.32,
    channel: 'sfx' | 'music' = 'music',
    startDelaySec = 0,
    explicitSample?: MapAudioSample,
    baseMidiOverride?: number,
    bypassMute = false
  ): boolean {
    const sample =
      explicitSample ??
      this.mapSamples.get(sampleIdOrName) ??
      this.mapSamples.get(sampleIdOrName.toLowerCase());
    if (!sample) return false;

    const baseMidi = baseMidiOverride ?? sample.baseMidiNote ?? 60;
    const ratio = Math.pow(2, (midiNote - baseMidi) / 12);

    // Recorded samples (or synth samples without synth recipe) use pitch-shifted WebM AudioBuffer
    if ((sample.source === 'recorded' || !sample.synth) && sample.audioWebmBase64) {
      const ctx = bypassMute ? this.ensureContext() : this.ensure(channel);
      if (!ctx) return false;
      const decoded = this.decodedBufferCache.get(sample.audioWebmBase64);
      if (decoded) {
        const gainScale = this.getChannelGain(channel, bypassMute);
        if (gainScale <= 0.001) return false;
        const startTime = ctx.currentTime + Math.max(0, startDelaySec);
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.setValueAtTime(Math.max(0.125, Math.min(8, ratio)), startTime);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(
          Math.max(0.001, Math.min(2, vol * gainScale * 0.55)),
          startTime
        );
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(startTime);
        return true;
      }
      void this.playAudioDataUrl(
        sample.audioWebmBase64,
        vol * 0.55,
        ratio,
        startDelaySec,
        channel,
        bypassMute
      );
      return true;
    }

    if (sample.synth) {
      const desiredDur = Math.max(0.08, Math.min(sample.synth.duration * 1.4, durationSec));
      return this.playSynthParams(
        sample.synth,
        ratio,
        vol,
        desiredDur,
        startDelaySec,
        channel,
        bypassMute
      );
    }

    return false;
  }

  playMetronomeClick(accent = false, startDelaySec = 0, bypassMute = true): void {
    const ctx = bypassMute ? this.ensureContext() : this.ensure('music');
    if (!ctx) return;
    const startTime = ctx.currentTime + Math.max(0, startDelaySec);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, startTime);
    gain.gain.setValueAtTime(accent ? 0.14 : 0.08, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.06);
  }

  // ---- Map Soundtrack Sequencer ----

  setSoundtrack(soundtrack?: MapSoundtrack): void {
    this.soundtrack = soundtrack
      ? (JSON.parse(JSON.stringify(soundtrack)) as MapSoundtrack)
      : null;
    if (this.musicRunning && !this.activeSongOverride) {
      const nextSong = this.getActiveSoundtrackSong();
      if (!nextSong || nextSong.notes.length === 0) {
        this.stopMusic();
      }
    }
  }

  getActiveSoundtrackSong(): MapMidiSong | null {
    if (this.activeSongOverride) return this.activeSongOverride;
    const songs = this.soundtrack?.songs;
    if (!songs || songs.length === 0) return null;
    if (this.soundtrack?.activeSongId) {
      const matched = songs.find((s) => s.id === this.soundtrack?.activeSongId);
      if (matched) return matched;
    }
    return songs[0] ?? null;
  }

  shouldAutoPlayMapSoundtrack(): boolean {
    if (this.soundtrack?.autoPlayInGame === false) return false;
    const song = this.getActiveSoundtrackSong();
    return Boolean(song && song.notes.length > 0);
  }

  isMusicPlaying(): boolean {
    return this.musicRunning && !this.musicPaused;
  }

  startMusic(songOverride?: MapMidiSong, fromStep = 0): void {
    this.activeSongOverride = songOverride ?? null;
    const song = this.getActiveSoundtrackSong();
    if (!song || song.notes.length === 0) {
      this.stopMusic();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Preload any WebM-backed instruments ahead of playback
    for (const inst of song.instruments) {
      const smp = this.mapSamples.get(inst.sampleId);
      if (smp) void this.preloadSample(smp);
    }

    this.clearMusicTimer();
    this.musicRunning = true;
    this.musicPaused = false;
    this.musicStepOffset = Math.max(0, fromStep);
    this.musicCurrentStep = this.musicStepOffset;
    this.musicScheduledUntilStep = this.musicStepOffset - 0.0001;
    this.musicStartTime = ctx.currentTime;

    this.tickMusicScheduler();
    this.musicTimerId = window.setInterval(() => this.tickMusicScheduler(), 25);
  }

  pauseMusic(): void {
    if (!this.musicRunning || this.musicPaused) return;
    const ctx = this.ctx;
    const song = this.getActiveSoundtrackSong();
    if (ctx && song) {
      const stepDur = 60 / Math.max(40, song.bpm) / 4;
      const totalSteps = Math.max(16, song.totalBars * (song.stepsPerBar || 16));
      const elapsedSteps = (ctx.currentTime - this.musicStartTime) / stepDur;
      const rawStep = this.musicStepOffset + elapsedSteps;
      this.musicCurrentStep = song.loop ? rawStep % totalSteps : Math.min(totalSteps, rawStep);
    }
    this.musicPaused = true;
    this.clearMusicTimer();
  }

  resumeMusic(): void {
    if (!this.musicRunning) {
      this.startMusic(this.activeSongOverride ?? undefined, 0);
      return;
    }
    if (!this.musicPaused) return;
    const resumeStep = this.musicCurrentStep;
    this.startMusic(this.activeSongOverride ?? undefined, resumeStep);
  }

  stopMusic(): void {
    this.clearMusicTimer();
    this.musicRunning = false;
    this.musicPaused = false;
    this.activeSongOverride = null;
    this.musicCurrentStep = 0;
    this.musicStepOffset = 0;
    this.musicScheduledUntilStep = 0;
  }

  private clearMusicTimer(): void {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private tickMusicScheduler(): void {
    if (!this.musicRunning || this.musicPaused) return;
    const song = this.getActiveSoundtrackSong();
    const ctx = this.ctx;
    if (!song || !ctx) {
      this.stopMusic();
      return;
    }

    if (this.muted || this.masterVolume <= 0.001 || this.musicVolume <= 0.001) {
      // Keep virtual clock advancing cleanly without outputting notes while muted
      const stepDur = 60 / Math.max(40, song.bpm) / 4;
      const totalSteps = Math.max(16, song.totalBars * (song.stepsPerBar || 16));
      const nowStep = this.musicStepOffset + (ctx.currentTime - this.musicStartTime) / stepDur;
      this.musicCurrentStep = song.loop ? nowStep % totalSteps : Math.min(totalSteps, nowStep);
      this.musicScheduledUntilStep = nowStep;
      return;
    }

    const stepDur = 60 / Math.max(40, song.bpm) / 4;
    const totalSteps = Math.max(16, song.totalBars * (song.stepsPerBar || 16));
    const lookaheadSteps = 0.11 / stepDur;
    const rawCurrentStep =
      this.musicStepOffset + (ctx.currentTime - this.musicStartTime) / stepDur;
    const windowEndStep = rawCurrentStep + lookaheadSteps;
    this.musicCurrentStep = song.loop
      ? rawCurrentStep % totalSteps
      : Math.min(totalSteps, rawCurrentStep);

    const anySolo = song.instruments.some((inst) => inst.solo);
    const instById = new Map<string, MapMidiInstrument>();
    for (const inst of song.instruments) {
      instById.set(inst.id, inst);
    }

    const fromLinear = this.musicScheduledUntilStep;
    const toLinear = song.loop ? windowEndStep : Math.min(totalSteps, windowEndStep);

    if (toLinear > fromLinear) {
      const startCycle = Math.floor(Math.max(0, fromLinear) / totalSteps);
      const endCycle = Math.floor(Math.max(0, toLinear) / totalSteps);

      for (let cycle = startCycle; cycle <= endCycle; cycle++) {
        const cycleOffset = cycle * totalSteps;
        for (const note of song.notes) {
          const linearStep = cycleOffset + note.step;
          if (linearStep <= fromLinear || linearStep > toLinear) continue;
          const inst = instById.get(note.instrumentId);
          if (!inst || inst.muted || (anySolo && !inst.solo)) continue;
          const delaySec = Math.max(0, (linearStep - rawCurrentStep) * stepDur);
          const durSec = Math.max(0.08, (note.durationSteps ?? 2) * stepDur * 1.15);
          const finalMidi = note.midi + (inst.transpose ?? 0);
          const noteVol = (note.velocity ?? 0.85) * (inst.volume ?? 0.85);
          this.playSampleNote(
            inst.sampleId,
            finalMidi,
            noteVol,
            durSec,
            'music',
            delaySec,
            undefined,
            inst.baseMidiNote ?? 60
          );
        }
      }
      this.musicScheduledUntilStep = toLinear;
    }

    if (!song.loop && rawCurrentStep >= totalSteps) {
      this.stopMusic();
    }
  }

  tone(
    f1: number,
    f2: number,
    dur: number,
    type: OscillatorType,
    vol = 0.07,
    delay = 0
  ) {
    const ctx = this.ensure('sfx');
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
