import { MUTED_STORAGE_KEY } from './constants';
import type { AttackStyle } from './types';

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

  /**
   * Plays a biome-tailored procedural weapon fire cue matching the active hero's attack style.
   */
  public playBiomeShoot(style: AttackStyle, boosted = false): void {
    const boost = boosted ? 1.16 : 1.0;

    switch (style) {
      case 'frostLances':
        // Crisp crystalline ice chime + high glass harmonic
        this.tone({
          type: 'sine',
          freqStart: 1040 * boost,
          freqEnd: 740 * boost,
          duration: 0.085,
          gain: 0.05,
        });
        this.tone({
          type: 'sine',
          freqStart: 1560 * boost,
          freqEnd: 1180 * boost,
          duration: 0.06,
          gain: 0.026,
          delay: 0.012,
        });
        return;

      case 'ricochetChakrams':
        // Airy emerald spinning blade whirr (680 -> 440 -> 720 Hz)
        this.tone({
          type: 'triangle',
          freqStart: 680 * boost,
          freqMid: 440 * boost,
          freqEnd: 720 * boost,
          duration: 0.095,
          gain: 0.054,
        });
        this.tone({
          type: 'sine',
          freqStart: 1020 * boost,
          freqEnd: 1280 * boost,
          duration: 0.06,
          gain: 0.018,
          delay: 0.024,
        });
        return;

      case 'chainLightning':
        // Sharp electric zing at light gain + crisp spark snap
        this.tone({
          type: 'sawtooth',
          freqStart: 1180 * boost,
          freqEnd: 380 * boost,
          duration: 0.075,
          gain: 0.036,
        });
        this.tone({
          type: 'triangle',
          freqStart: 1760 * boost,
          freqEnd: 820 * boost,
          duration: 0.042,
          gain: 0.022,
          delay: 0.014,
        });
        return;

      case 'magmaSplash':
        // Deep molten whoosh-thump + low volcanic sub-pop
        this.tone({
          type: 'sawtooth',
          freqStart: 240 * boost,
          freqEnd: 95 * boost,
          duration: 0.125,
          gain: 0.055,
        });
        this.tone({
          type: 'sine',
          freqStart: 125 * boost,
          freqEnd: 58,
          duration: 0.11,
          gain: 0.052,
        });
        return;

      case 'shipBroadsides':
        // Punchy low naval cannon boom + quick snap overtone
        this.tone({
          type: 'triangle',
          freqStart: 145 * boost,
          freqEnd: 42,
          duration: 0.19,
          gain: 0.095,
        });
        this.tone({
          type: 'sawtooth',
          freqStart: 540 * boost,
          freqEnd: 160,
          duration: 0.048,
          gain: 0.04,
        });
        return;

      case 'sunArrows':
      default:
        // Warm golden bow twang (510 -> 280 Hz)
        this.tone({
          type: 'triangle',
          freqStart: 510 * boost,
          freqEnd: 280 * boost,
          duration: 0.068,
          gain: 0.055,
        });
        return;
    }
  }

  /**
   * Plays defensive block feedback: crystal shatter chime (Frost Aegis) vs metallic clang (Hull Plating).
   */
  public playAegisBlock(kind: 'frost' | 'hull'): void {
    if (kind === 'frost') {
      const shards = [1174.66, 1567.98, 2093.0];
      shards.forEach((freq, i) => {
        this.tone({
          type: 'sine',
          freqStart: freq,
          freqEnd: freq * 1.08,
          duration: 0.14,
          gain: 0.052,
          delay: i * 0.026,
        });
      });
      this.tone({
        type: 'triangle',
        freqStart: 920,
        freqEnd: 360,
        duration: 0.12,
        gain: 0.045,
      });
      return;
    }

    // Heavy metallic ironclad hull clang
    this.tone({
      type: 'triangle',
      freqStart: 175,
      freqEnd: 88,
      duration: 0.22,
      gain: 0.095,
    });
    this.tone({
      type: 'square',
      freqStart: 465,
      freqEnd: 420,
      duration: 0.16,
      gain: 0.03,
    });
    this.tone({
      type: 'triangle',
      freqStart: 712,
      freqEnd: 640,
      duration: 0.17,
      gain: 0.042,
      delay: 0.01,
    });
  }

  /**
   * Plays an ascending pentatonic bell chime for Alpine Resonant Wind Shrines (steps 1, 2, 3).
   */
  public playWindChime(step: number): void {
    const clamped = Math.max(1, Math.min(3, Math.round(step)));
    const notes =
      clamped === 1
        ? [587.33, 880.0]
        : clamped === 2
          ? [783.99, 1174.66]
          : [587.33, 783.99, 987.77, 1174.66, 1567.98];

    notes.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.01,
        duration: clamped === 3 ? 0.34 : 0.24,
        gain: 0.06,
        delay: i * 0.048,
      });
      this.tone({
        type: 'triangle',
        freqStart: freq * 2,
        freqEnd: freq * 2.01,
        duration: 0.14,
        gain: 0.02,
        delay: i * 0.048,
      });
    });
  }

  /**
   * Plays a mythic resonant chord swell when a Wave 10 Realm Transition Portal opens.
   */
  public playPortalOpen(): void {
    const chord = [220.0, 329.63, 440.0, 554.37, 659.25];
    chord.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.02,
        duration: 0.68,
        gain: 0.055,
        delay: i * 0.065,
        attack: 0.09,
      });
      this.tone({
        type: 'triangle',
        freqStart: freq * 1.5,
        freqEnd: freq * 1.52,
        duration: 0.48,
        gain: 0.022,
        delay: i * 0.065 + 0.03,
        attack: 0.07,
      });
    });
  }

  /**
   * Plays a luminous ascending warp chord swell when stepping through a Realm Portal.
   */
  public playPortalEnter(): void {
    const chord = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.24,
        duration: 0.54,
        gain: 0.056,
        delay: i * 0.048,
        attack: 0.06,
      });
      this.tone({
        type: 'triangle',
        freqStart: freq * 0.5,
        freqEnd: freq * 0.62,
        duration: 0.45,
        gain: 0.028,
        delay: i * 0.048,
        attack: 0.06,
      });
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
    freqMid?: number;
    freqEnd: number;
    duration: number;
    gain: number;
    delay?: number;
    attack?: number;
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
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), now);
    if (opts.freqMid !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqMid),
        now + opts.duration * 0.48,
      );
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        now + opts.duration,
      );
    } else if (opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        now + opts.duration,
      );
    }

    const attackTime = Math.min(opts.attack ?? 0.012, opts.duration * 0.45);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(opts.gain, now + attackTime);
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
