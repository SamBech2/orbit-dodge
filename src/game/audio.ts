import { MUTED_STORAGE_KEY } from './constants';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    this.muted = this.loadMuted();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.saveMuted(this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public playShoot(boosted = false): void {
    this.tone({
      type: 'triangle',
      freqStart: boosted ? 620 : 510,
      freqEnd: boosted ? 340 : 280,
      duration: 0.065,
      gain: 0.055,
    });
  }

  public playHit(): void {
    this.tone({
      type: 'sine',
      freqStart: 220,
      freqEnd: 115,
      duration: 0.06,
      gain: 0.06,
    });
  }

  public playKill(heavy = false): void {
    this.tone({
      type: 'triangle',
      freqStart: heavy ? 190 : 320,
      freqEnd: heavy ? 70 : 150,
      duration: heavy ? 0.19 : 0.1,
      gain: heavy ? 0.11 : 0.075,
    });
  }

  public playPickup(isGold = false): void {
    const notes = isGold ? [659.25, 880, 1046.5] : [587.33, 783.99];
    notes.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.04,
        duration: 0.09,
        gain: 0.055,
        delay: i * 0.04,
      });
    });
  }

  public playPlayerHit(): void {
    this.tone({
      type: 'sawtooth',
      freqStart: 165,
      freqEnd: 58,
      duration: 0.22,
      gain: 0.09,
    });
  }

  public playSniperFire(): void {
    this.tone({
      type: 'triangle',
      freqStart: 880,
      freqEnd: 310,
      duration: 0.14,
      gain: 0.065,
    });
  }

  public playLevelUp(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.tone({
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq,
        duration: 0.22,
        gain: 0.07,
        delay: i * 0.055,
      });
    });
  }

  public playBeaconBurst(): void {
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.06,
        duration: 0.34,
        gain: 0.08,
        delay: i * 0.035,
      });
    });
  }

  public playWave(isBoss = false): void {
    const notes = isBoss ? [261.63, 233.08, 196] : [440, 554.37];
    notes.forEach((freq, i) => {
      this.tone({
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq,
        duration: isBoss ? 0.26 : 0.16,
        gain: 0.075,
        delay: i * 0.09,
      });
    });
  }

  private tone(opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd: number;
    duration: number;
    gain: number;
    delay?: number;
  }): void {
    if (this.muted) return;
    if (!this.ctx) {
      this.unlock();
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, now);
    if (opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        now + opts.duration,
      );
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(opts.gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  }

  private loadMuted(): boolean {
    try {
      return window.localStorage.getItem(MUTED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private saveMuted(value: boolean): void {
    try {
      window.localStorage.setItem(MUTED_STORAGE_KEY, value ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }
}
