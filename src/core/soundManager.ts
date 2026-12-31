import type { RoomId } from './types.ts';

export type SfxKind =
  | 'click'
  | 'spawn'
  | 'pour'
  | 'dropper'
  | 'bubble'
  | 'ignite'
  | 'spill'
  | 'warning'
  | 'success'
  | 'switch'
  | 'step'
  | 'zoom'
  | 'pause'
  | 'resume'
  | 'delete';

interface RoomBgmPattern {
  tempoMs: number;
  notesHz: number[];
  bassHz: number[];
  wave: OscillatorType;
}

// Gentle elementary-friendly pentatonic classroom melodies per lab room
const ROOM_BGM_PATTERNS: Record<RoomId, RoomBgmPattern> = {
  A: {
    // Bright marimba/celesta major pentatonic (C5 D5 E5 G5 A5)
    tempoMs: 520,
    notesHz: [523.25, 659.25, 587.33, 783.99, 659.25, 523.25, 440.0, 587.33, 523.25, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 0],
    bassHz: [261.63, 0, 261.63, 0, 220.0, 0, 220.0, 0, 174.61, 0, 196.0, 0, 261.63, 0, 196.0, 0],
    wave: 'triangle'
  },
  C: {
    // Dreamy astronomy space-chime pentatonic
    tempoMs: 680,
    notesHz: [392.0, 493.88, 587.33, 739.99, 587.33, 0, 440.0, 587.33, 659.25, 0, 493.88, 392.0, 329.63, 0, 392.0, 0],
    bassHz: [146.83, 0, 0, 0, 164.81, 0, 0, 0, 130.81, 0, 0, 0, 146.83, 0, 0, 0],
    wave: 'sine'
  },
  B: {
    // Warm earthy nature breeze melody
    tempoMs: 580,
    notesHz: [440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 392.0, 0, 440.0, 587.33, 659.25, 783.99, 659.25, 523.25, 440.0, 0],
    bassHz: [220.0, 0, 196.0, 0, 174.61, 0, 196.0, 0, 220.0, 0, 174.61, 0, 196.0, 0, 220.0, 0],
    wave: 'triangle'
  },
  D: {
    // Light cheerful botanical & life science lullaby
    tempoMs: 540,
    notesHz: [587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 493.88, 587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 587.33, 0],
    bassHz: [293.66, 0, 246.94, 0, 196.0, 0, 220.0, 0, 293.66, 0, 246.94, 0, 220.0, 0, 293.66, 0],
    wave: 'sine'
  }
};

/**
 * Pure Web Audio API procedural SFX & gentle ambient BGM engine.
 * Zero external audio assets needed, safe in headless/SSR/Node tests,
 * respects browser autoplay unlock and tab visibility / pause state.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxEnabled = true;
  private sfxVolume = 0.7;
  private bgmEnabled = true;
  private bgmVolume = 0.25;
  private paused = false;
  private tabHidden = false;
  private roomId: RoomId = 'A';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private unlocked = false;
  private lastStepSoundMs = 0;

  constructor() {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const unlockOnce = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', unlockOnce, { passive: true });
      window.addEventListener('keydown', unlockOnce, { passive: true });
      document.addEventListener('visibilitychange', () => {
        this.tabHidden = document.hidden;
        this.syncBgmLoop();
      });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.sfxGain = this.ctx.createGain();
        this.bgmGain = this.ctx.createGain();
        this.sfxGain.connect(this.ctx.destination);
        this.bgmGain.connect(this.ctx.destination);
        this.applyGains();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      this.syncBgmLoop();
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.02);
    const activeBgm = this.bgmEnabled && !this.paused && !this.tabHidden ? this.bgmVolume * 0.42 : 0;
    this.bgmGain.gain.setTargetAtTime(activeBgm, now, 0.08);
  }

  configure(opts: { sfxEnabled?: boolean; sfxVolume?: number; bgmEnabled?: boolean; bgmVolume?: number }): void {
    if (typeof opts.sfxEnabled === 'boolean') this.sfxEnabled = opts.sfxEnabled;
    if (typeof opts.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, opts.sfxVolume));
    if (typeof opts.bgmEnabled === 'boolean') this.bgmEnabled = opts.bgmEnabled;
    if (typeof opts.bgmVolume === 'number') this.bgmVolume = Math.max(0, Math.min(1, opts.bgmVolume));
    this.applyGains();
    this.syncBgmLoop();
  }

  setRoom(roomId: RoomId): void {
    if (this.roomId === roomId) return;
    this.roomId = roomId;
    this.bgmStep = 0;
    this.syncBgmLoop();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyGains();
    this.syncBgmLoop();
  }

  private syncBgmLoop(): void {
    if (typeof window === 'undefined') return;
    const shouldPlay = this.unlocked && this.bgmEnabled && !this.paused && !this.tabHidden && this.bgmVolume > 0.01;
    if (!shouldPlay) {
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    const pattern = ROOM_BGM_PATTERNS[this.roomId] ?? ROOM_BGM_PATTERNS.A;
    this.bgmTimer = window.setInterval(() => this.tickBgmNote(), pattern.tempoMs);
  }

  private tickBgmNote(): void {
    if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
    if (!this.bgmEnabled || this.paused || this.tabHidden) return;

    const pattern = ROOM_BGM_PATTERNS[this.roomId] ?? ROOM_BGM_PATTERNS.A;
    const idx = this.bgmStep % pattern.notesHz.length;
    this.bgmStep += 1;

    const now = this.ctx.currentTime;
    const melodyHz = pattern.notesHz[idx];
    const bassHz = pattern.bassHz[idx];

    if (melodyHz > 0) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1700;

      osc.type = pattern.wave;
      osc.frequency.setValueAtTime(melodyHz, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.24, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.46);
    }

    if (bassHz > 0) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bassHz, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

      osc.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.58);
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationS: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.25,
    delayS = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.sfxVolume <= 0.01) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const t0 = ctx.currentTime + delayS;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationS);
    }
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.018, durationS * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + durationS);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + durationS + 0.02);
  }

  private playNoise(durationS: number, filterFreqHz: number, gainPeak = 0.18, q = 2.0, delayS = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationS));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const t0 = ctx.currentTime + delayS;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreqHz, t0);
    filter.Q.value = q;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gainPeak, t0 + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + durationS);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + durationS + 0.02);
  }

  play(kind: SfxKind): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    if (typeof window === 'undefined') return;

    switch (kind) {
      case 'click':
        this.playTone(620, 420, 0.065, 'triangle', 0.18);
        break;
      case 'switch':
        this.playTone(460, 740, 0.07, 'square', 0.1);
        break;
      case 'spawn':
        this.playTone(392, 587, 0.09, 'triangle', 0.22);
        this.playTone(587, 784, 0.11, 'sine', 0.2, 0.055);
        break;
      case 'delete':
        this.playTone(480, 220, 0.12, 'triangle', 0.18);
        break;
      case 'dropper':
        this.playTone(980, 560, 0.06, 'sine', 0.2);
        this.playTone(620, 1180, 0.09, 'sine', 0.18, 0.05);
        break;
      case 'pour':
        this.playNoise(0.32, 950, 0.16, 2.8);
        this.playTone(380, 540, 0.14, 'sine', 0.12, 0.04);
        this.playTone(460, 680, 0.16, 'sine', 0.11, 0.14);
        break;
      case 'bubble':
        this.playTone(480, 960, 0.07, 'sine', 0.16);
        this.playTone(560, 1120, 0.07, 'sine', 0.14, 0.07);
        this.playTone(640, 1280, 0.08, 'sine', 0.12, 0.14);
        break;
      case 'ignite':
        this.playNoise(0.24, 1600, 0.22, 1.2);
        this.playTone(220, 110, 0.2, 'sawtooth', 0.1, 0.03);
        break;
      case 'spill':
        this.playNoise(0.35, 650, 0.24, 1.6);
        this.playTone(320, 150, 0.18, 'triangle', 0.22);
        break;
      case 'warning':
        this.playTone(660, 520, 0.14, 'triangle', 0.24);
        this.playTone(520, 390, 0.18, 'triangle', 0.24, 0.14);
        break;
      case 'success':
        this.playTone(523.25, 523.25, 0.1, 'triangle', 0.22, 0);
        this.playTone(659.25, 659.25, 0.1, 'triangle', 0.22, 0.08);
        this.playTone(783.99, 783.99, 0.11, 'triangle', 0.22, 0.16);
        this.playTone(1046.5, 1046.5, 0.22, 'sine', 0.24, 0.24);
        break;
      case 'zoom':
        this.playTone(340, 620, 0.14, 'sine', 0.14);
        break;
      case 'pause':
        this.playTone(540, 380, 0.11, 'triangle', 0.18);
        break;
      case 'resume':
        this.playTone(380, 560, 0.11, 'triangle', 0.18);
        break;
      case 'step': {
        const nowMs = performance.now();
        if (nowMs - this.lastStepSoundMs < 260) return;
        this.lastStepSoundMs = nowMs;
        this.playTone(135, 85, 0.055, 'triangle', 0.11);
        break;
      }
    }
  }

  dispose(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const soundManager = new SoundManager();
