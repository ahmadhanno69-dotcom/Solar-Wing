import {
  DEFAULT_AUDIO_PREFS,
  getMusicTrackForState,
  type AudioPrefs,
  type ConcreteTrackId,
  type MusicIntensity,
} from './musicCatalog';

interface TrackPattern {
  bpm: number;
  bassNotes: number[]; // 16-step MIDI notes
  arpNotes: number[]; // 16-step MIDI notes
  padChords: number[][]; // 4 bars of MIDI notes
  bassWave: OscillatorType;
  arpWave: OscillatorType;
  hasSnare: boolean;
  hatDensity: number; // 1 = 8ths, 2 = 16ths
}

const TRACK_PATTERNS: Record<ConcreteTrackId, TrackPattern> = {
  solar_horizon: {
    bpm: 118,
    bassNotes: [45, 45, 57, 45, 41, 41, 53, 41, 48, 48, 60, 48, 43, 43, 55, 43],
    arpNotes: [69, 72, 76, 81, 65, 69, 72, 77, 60, 64, 67, 72, 67, 71, 74, 79],
    padChords: [
      [57, 60, 64],
      [53, 57, 60],
      [60, 64, 67],
      [55, 59, 62],
    ],
    bassWave: 'sawtooth',
    arpWave: 'triangle',
    hasSnare: true,
    hatDensity: 1,
  },
  void_pulse: {
    bpm: 128,
    bassNotes: [40, 40, 40, 52, 36, 36, 36, 48, 38, 38, 38, 50, 35, 35, 47, 35],
    arpNotes: [64, 67, 71, 76, 60, 64, 67, 72, 62, 66, 69, 74, 59, 62, 66, 71],
    padChords: [
      [52, 55, 59],
      [48, 52, 55],
      [50, 54, 57],
      [47, 50, 54],
    ],
    bassWave: 'sawtooth',
    arpWave: 'square',
    hasSnare: true,
    hatDensity: 2,
  },
  celestial_drift: {
    bpm: 98,
    bassNotes: [38, 0, 50, 0, 34, 0, 46, 0, 41, 0, 53, 0, 36, 0, 48, 0],
    arpNotes: [62, 65, 69, 74, 58, 62, 65, 70, 65, 69, 72, 77, 60, 64, 67, 72],
    padChords: [
      [50, 57, 62],
      [46, 53, 58],
      [53, 57, 60],
      [48, 55, 60],
    ],
    bassWave: 'triangle',
    arpWave: 'sine',
    hasSnare: false,
    hatDensity: 1,
  },
  apex_overdrive: {
    bpm: 138,
    bassNotes: [41, 53, 41, 53, 37, 49, 37, 49, 39, 51, 39, 51, 36, 48, 55, 48],
    arpNotes: [65, 68, 72, 77, 61, 65, 68, 73, 63, 67, 70, 75, 60, 64, 67, 72],
    padChords: [
      [53, 56, 60],
      [49, 53, 56],
      [51, 55, 58],
      [48, 52, 55],
    ],
    bassWave: 'sawtooth',
    arpWave: 'sawtooth',
    hasSnare: true,
    hatDensity: 2,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundSynth {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private externalMusicPlaying = false;
  private prefs: AudioPrefs = { ...DEFAULT_AUDIO_PREFS };
  private musicIntensity: MusicIntensity = 'title';
  private levelId = 1;

  private lastShotTime = 0;
  private lastHitTime = 0;
  private lastPickupTime = 0;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  isMuted(): boolean {
    return this.muted;
  }

  getAudioPrefs(): AudioPrefs {
    return this.prefs;
  }

  setAudioPrefs(prefs: AudioPrefs): void {
    this.prefs = { ...prefs };
    this.syncBusGains();
    this.ensureMusicScheduler();
  }

  setMusicIntensity(intensity: MusicIntensity, levelId = this.levelId): void {
    this.musicIntensity = intensity;
    this.levelId = levelId;
  }

  setExternalMusicPlaying(playing: boolean): void {
    if (this.externalMusicPlaying === playing) return;
    this.externalMusicPlaying = playing;
    this.syncBusGains();
  }

  setMuted(value: boolean): void {
    this.muted = value;
    this.syncBusGains();
    if (this.ctx) {
      if (value) {
        this.ctx.suspend().catch(() => {});
      } else {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const activation = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (activation && !activation.hasBeenActive) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
      this.syncBusGains();
      this.ensureMusicScheduler();
    }
    if (!this.muted && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.ensureMusicScheduler();
  }

  destroy(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.sfxGain = null;
    this.musicGain = null;
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const sfxTarget = !this.muted && this.prefs.sfxEnabled ? this.prefs.sfxVolume : 0;
    const shouldPlayBuiltinMusic =
      !this.muted &&
      this.prefs.musicEnabled &&
      this.prefs.activeSource === 'builtin' &&
      !this.externalMusicPlaying;
    const musicTarget = shouldPlayBuiltinMusic ? this.prefs.musicVolume * 0.28 : 0;

    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.025);
    this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.08);
  }

  private ensureMusicScheduler(): void {
    if (typeof window === 'undefined' || !this.ctx) return;
    if (this.schedulerTimer !== null) return;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    this.schedulerTimer = window.setInterval(() => {
      this.scheduleMusicAhead();
    }, 60);
  }

  private scheduleMusicAhead(): void {
    if (!this.ctx || !this.musicGain || this.muted) return;
    if (this.ctx.state !== 'running') return;
    if (!this.prefs.musicEnabled || this.prefs.activeSource !== 'builtin' || this.externalMusicPlaying) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
      return;
    }

    const trackDef = getMusicTrackForState(this.prefs.builtInTrack, this.musicIntensity, this.levelId);
    const pattern = TRACK_PATTERNS[trackDef.id];
    const stepDuration = 60 / pattern.bpm / 4; // 16th note

    if (this.nextStepTime < this.ctx.currentTime - 0.12) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + 0.16) {
      this.triggerMusicStep(this.ctx, this.musicGain, pattern, this.stepIndex, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private triggerMusicStep(
    ctx: AudioContext,
    dest: AudioNode,
    pattern: TrackPattern,
    step64: number,
    time: number,
    stepDur: number
  ): void {
    const step16 = step64 % 16;
    const barIdx = Math.floor(step64 / 16) % pattern.padChords.length;

    // 1. Warm atmospheric pad on beat 1 of each bar
    if (step16 === 0) {
      const chord = pattern.padChords[barIdx];
      for (const midi of chord) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(midi), time);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(this.musicIntensity === 'boss' ? 1150 : 820, time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(0.085, time + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 15.2);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(time);
        osc.stop(time + stepDur * 15.5);
      }
    }

    // 2. Driving synth bassline
    const bassMidi = pattern.bassNotes[step16];
    if (bassMidi > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = pattern.bassWave;
      osc.frequency.setValueAtTime(midiToFreq(bassMidi), time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.musicIntensity === 'title' ? 420 : 680, time);
      filter.frequency.exponentialRampToValueAtTime(210, time + stepDur * 0.85);
      gain.gain.setValueAtTime(0.24, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.9);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + stepDur * 0.95);
    }

    // 3. Arpeggiated lead shimmer (accented during combat/boss)
    const arpMidi = pattern.arpNotes[step16];
    if (arpMidi > 0 && (this.musicIntensity !== 'title' || step16 % 2 === 0)) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = pattern.arpWave;
      const octaveBump = this.musicIntensity === 'boss' && step16 % 4 === 2 ? 12 : 0;
      osc.frequency.setValueAtTime(midiToFreq(arpMidi + octaveBump), time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.musicIntensity === 'boss' ? 2800 : 1850, time);
      const level = this.musicIntensity === 'title' ? 0.08 : 0.14;
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.15);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + stepDur * 1.2);
    }

    // 4. Tight synth drums (kick on 4-on-floor, crisp snare & hi-hat)
    if (step16 % 4 === 0 && this.musicIntensity !== 'title') {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(128, time);
      kick.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      kGain.gain.setValueAtTime(0.32, time);
      kGain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
      kick.connect(kGain);
      kGain.connect(dest);
      kick.start(time);
      kick.stop(time + 0.14);
    }

    if (pattern.hasSnare && this.musicIntensity !== 'title' && (step16 === 4 || step16 === 12) && this.noiseBuffer) {
      const snare = ctx.createBufferSource();
      snare.buffer = this.noiseBuffer;
      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.setValueAtTime(1900, time);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.12, time);
      sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
      snare.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(dest);
      snare.start(time);
      snare.stop(time + 0.12);
    }

    const playHat =
      this.noiseBuffer &&
      this.musicIntensity !== 'title' &&
      (pattern.hatDensity >= 2 ? step16 % 2 === 1 : step16 % 4 === 2);
    if (playHat && this.noiseBuffer) {
      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'highpass';
      hFilter.frequency.setValueAtTime(6500, time);
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.045, time);
      hGain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      hat.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(dest);
      hat.start(time);
      hat.stop(time + 0.05);
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted || !this.prefs.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.sfxGain || this.ctx.destination };
  }

  playShot(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastShotTime < 0.045) return;
    this.lastShotTime = now;

    const pitch = 0.92 + Math.random() * 0.16;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(195 * pitch, now + 0.068);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.076);
  }

  playDash(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.Q.setValueAtTime(1.8, now);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.2);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'highpass';
      nFilter.frequency.setValueAtTime(900, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.085, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.15);
    }
  }

  playReflect(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.1);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playHit(heavy = false): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (!heavy && now - this.lastHitTime < 0.04) return;
    this.lastHitTime = now;

    const pitch = 0.92 + Math.random() * 0.16;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'square' : 'triangle';
    osc.frequency.setValueAtTime((heavy ? 210 : 330) * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + (heavy ? 0.11 : 0.06));
    gain.gain.setValueAtTime(heavy ? 0.1 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.12 : 0.065));
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.13 : 0.07));
  }

  playKill(isBoss = false): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isBoss ? 190 : 290, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (isBoss ? 0.45 : 0.18));
    gain.gain.setValueAtTime(isBoss ? 0.18 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.48 : 0.19));
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + (isBoss ? 0.5 : 0.2));

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isBoss ? 1500 : 1850, now);
      filter.frequency.exponentialRampToValueAtTime(200, now + (isBoss ? 0.42 : 0.16));
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isBoss ? 0.15 : 0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.44 : 0.17));
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + (isBoss ? 0.45 : 0.18));
    }
  }

  playPlayerHurt(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.linearRampToValueAtTime(80, now + 0.24);
    gain.gain.setValueAtTime(0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playTelegraph(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.22);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playPickup(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (now - this.lastPickupTime < 0.045) return;
    this.lastPickupTime = now;

    const pitch = 0.94 + Math.random() * 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(1160 * pitch, now + 0.075);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playNova(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const freqs = [220, 440, 660];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 2.2, now + 0.28);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.33);
    }
  }

  playAegisShockwave(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    [330, 523.25, 783.99].forEach((freq, idx) => {
      const start = now + idx * 0.03;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.45, start + 0.22);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  playWaveStart(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    [392, 523.25, 659.25].forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.065, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  playUpgradeSelect(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const start = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  playBossSpawn(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    [130.81, 164.81, 196].forEach((freq, i) => {
      const start = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, start + 0.34);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(580, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  playDynamicEscalate(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    [440, 587.33, 880].forEach((freq, i) => {
      const start = now + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, start);
      gain.gain.setValueAtTime(0.055, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.16);
    });
  }

  playUiClick(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(960, now + 0.035);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playFanfare(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const start = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }

  playDefeat(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const notes = [392, 349.23, 293.66, 220];
    notes.forEach((freq, i) => {
      const start = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  playCloseCall(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const notes = [987.77, 1479.98];
    notes.forEach((freq, i) => {
      const start = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, start + 0.09);
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }
}
