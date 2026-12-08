import { MUTED_STORAGE_KEY } from './constants';
import type { AttackStyle, BiomeId } from './types';

interface AmbienceNodes {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  lfo?: OscillatorNode;
  lfoGain?: GainNode;
}

/**
 * Layered procedural WebAudio sound engine with reliable gesture unlocking,
 * punchy compressed SFX (noise bursts + pitched sweeps), and subtle per-biome
 * procedural ambient soundscapes (wind, surf, rain, volcanic rumble).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private activeBiome: BiomeId = 'desert';
  private ambience: AmbienceNodes | null = null;
  private ambiencePlaying = false;

  constructor() {
    this.muted = this.loadMuted();
    // Auto-unlock on any first user gesture across mouse, touch, or keyboard
    window.addEventListener('pointerdown', this.handleGestureUnlock, { passive: true });
    window.addEventListener('touchstart', this.handleGestureUnlock, { passive: true });
    window.addEventListener('keydown', this.handleGestureUnlock, { passive: true });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.saveMuted(this.muted);
    if (this.muted) {
      this.stopAmbience();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
    } else {
      this.unlock();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.82, this.ctx.currentTime, 0.04);
      }
      if (this.ambiencePlaying) {
        this.startAmbience(this.activeBiome);
      }
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.82, this.ctx.currentTime);
      this.masterGain.connect(compressor);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.ambiencePlaying && !this.ambience && !this.muted) {
          this.startAmbience(this.activeBiome);
        }
      });
    } else if (this.ambiencePlaying && !this.ambience) {
      this.startAmbience(this.activeBiome);
    }
  }

  public setBiomeAmbience(biomeId: BiomeId, active: boolean): void {
    this.activeBiome = biomeId;
    this.ambiencePlaying = active;
    if (!active || this.muted) {
      this.stopAmbience();
      return;
    }
    this.startAmbience(biomeId);
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.handleGestureUnlock);
    window.removeEventListener('touchstart', this.handleGestureUnlock);
    window.removeEventListener('keydown', this.handleGestureUnlock);
    this.stopAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  public playShoot(boosted = false): void {
    this.playBiomeShoot('sunArrows', boosted);
  }

  public playBiomeShoot(style: AttackStyle, boosted = false): void {
    const b = boosted ? 1.15 : 1.0;

    switch (style) {
      case 'frostLances':
        // Crisp crystalline ice-lance chime + frost hiss
        this.tone({
          type: 'sine',
          freqStart: 1120 * b,
          freqEnd: 740 * b,
          duration: 0.11,
          gain: 0.14,
        });
        this.tone({
          type: 'triangle',
          freqStart: 1720 * b,
          freqEnd: 1240 * b,
          duration: 0.08,
          gain: 0.08,
          delay: 0.012,
        });
        this.noise({
          filterFreq: 3400,
          q: 2.2,
          duration: 0.07,
          gain: 0.07,
        });
        return;

      case 'ricochetChakrams':
        // Whistling spinning blade throw
        this.tone({
          type: 'triangle',
          freqStart: 690 * b,
          freqMid: 430 * b,
          freqEnd: 760 * b,
          duration: 0.12,
          gain: 0.14,
        });
        this.noise({
          filterFreq: 2100,
          q: 2.8,
          duration: 0.085,
          gain: 0.075,
        });
        return;

      case 'chainLightning':
        // Crackling storm-spear arc
        this.tone({
          type: 'sawtooth',
          freqStart: 1240 * b,
          freqEnd: 340 * b,
          duration: 0.095,
          gain: 0.1,
        });
        this.noise({
          filterFreq: 4200,
          q: 1.5,
          duration: 0.09,
          gain: 0.11,
        });
        return;

      case 'magmaSplash':
        // Heavy molten launch thump + hiss
        this.tone({
          type: 'sawtooth',
          freqStart: 250 * b,
          freqEnd: 82 * b,
          duration: 0.16,
          gain: 0.15,
        });
        this.tone({
          type: 'sine',
          freqStart: 145 * b,
          freqEnd: 52 * b,
          duration: 0.18,
          gain: 0.18,
        });
        this.noise({
          filterFreq: 680,
          q: 1.1,
          duration: 0.14,
          gain: 0.1,
        });
        return;

      case 'shipBroadsides':
        // Punchy naval cannon boom + gunpowder crack!
        this.tone({
          type: 'triangle',
          freqStart: 160 * b,
          freqEnd: 38 * b,
          duration: 0.24,
          gain: 0.24,
          attack: 0.005,
        });
        this.noise({
          filterFreq: 520,
          q: 0.8,
          duration: 0.22,
          gain: 0.22,
        });
        this.noise({
          filterFreq: 2400,
          q: 1.6,
          duration: 0.06,
          gain: 0.11,
        });
        return;

      case 'sunArrows':
      default:
        // Warm taut Sun-Bow twang + sunlit string whoosh
        this.tone({
          type: 'triangle',
          freqStart: 540 * b,
          freqEnd: 260 * b,
          duration: 0.095,
          gain: 0.14,
        });
        this.noise({
          filterFreq: 2600,
          q: 2.0,
          duration: 0.06,
          gain: 0.065,
        });
    }
  }

  public playHit(): void {
    this.tone({
      type: 'triangle',
      freqStart: 240,
      freqEnd: 110,
      duration: 0.075,
      gain: 0.14,
    });
    this.noise({
      filterFreq: 1400,
      q: 1.4,
      duration: 0.045,
      gain: 0.08,
    });
  }

  /** Airy rising whoosh for the dash / roll. */
  public playDash(): void {
    this.noise({
      filterFreq: 2600,
      q: 0.7,
      duration: 0.16,
      gain: 0.13,
    });
    this.tone({
      type: 'sine',
      freqStart: 320,
      freqEnd: 760,
      duration: 0.12,
      gain: 0.07,
    });
  }

  /** Deep sweeping horn + wind swell when a biome wave event telegraphs. */
  public playArenaEventWarning(): void {
    this.tone({
      type: 'triangle',
      freqStart: 165,
      freqMid: 220,
      freqEnd: 145,
      duration: 0.45,
      gain: 0.16,
    });
    this.noise({
      filterFreq: 750,
      q: 0.85,
      duration: 0.42,
      gain: 0.11,
    });
  }

  /** Heavy crater thud for volcanic meteors and avalanche impacts. */
  public playMeteorImpact(): void {
    this.tone({
      type: 'sawtooth',
      freqStart: 130,
      freqEnd: 42,
      duration: 0.3,
      gain: 0.2,
    });
    this.noise({
      filterFreq: 480,
      q: 0.9,
      duration: 0.26,
      gain: 0.18,
    });
  }

  public playKill(heavy = false): void {
    this.tone({
      type: 'triangle',
      freqStart: heavy ? 210 : 340,
      freqEnd: heavy ? 62 : 140,
      duration: heavy ? 0.24 : 0.13,
      gain: heavy ? 0.24 : 0.16,
    });
    this.noise({
      filterFreq: heavy ? 700 : 1800,
      q: 1.0,
      duration: heavy ? 0.2 : 0.09,
      gain: heavy ? 0.18 : 0.1,
    });
  }

  public playPickup(isGold = false): void {
    const notes = isGold ? [659.25, 880, 1174.66] : [587.33, 880];
    notes.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.04,
        duration: 0.12,
        gain: 0.14,
        delay: i * 0.045,
      });
    });
  }

  public playPlayerHit(): void {
    this.tone({
      type: 'sawtooth',
      freqStart: 180,
      freqEnd: 52,
      duration: 0.26,
      gain: 0.22,
    });
    this.noise({
      filterFreq: 620,
      q: 0.9,
      duration: 0.2,
      gain: 0.18,
    });
  }

  public playSniperFire(): void {
    this.tone({
      type: 'triangle',
      freqStart: 920,
      freqEnd: 310,
      duration: 0.16,
      gain: 0.15,
    });
  }

  public playLevelUp(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.tone({
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq,
        duration: 0.28,
        gain: 0.16,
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
        duration: 0.36,
        gain: 0.17,
        delay: i * 0.035,
      });
    });
    this.noise({
      filterFreq: 1100,
      q: 1.0,
      duration: 0.26,
      gain: 0.12,
    });
  }

  public playWave(isBoss = false): void {
    const notes = isBoss ? [261.63, 233.08, 174.61] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      this.tone({
        type: isBoss ? 'sawtooth' : 'triangle',
        freqStart: freq,
        freqEnd: freq,
        duration: isBoss ? 0.32 : 0.19,
        gain: isBoss ? 0.16 : 0.15,
        delay: i * 0.09,
      });
    });
  }

  public playAegisBlock(kind: 'frost' | 'hull'): void {
    if (kind === 'frost') {
      const notes = [1480, 1980, 1180];
      notes.forEach((freq, i) => {
        this.tone({
          type: 'sine',
          freqStart: freq,
          freqEnd: freq * 0.72,
          duration: 0.16,
          gain: 0.16,
          delay: i * 0.025,
          attack: 0.005,
        });
      });
      this.noise({ filterFreq: 3800, q: 2.0, duration: 0.14, gain: 0.14 });
      return;
    }

    this.tone({
      type: 'triangle',
      freqStart: 220,
      freqEnd: 74,
      duration: 0.22,
      gain: 0.22,
      attack: 0.004,
    });
    this.tone({
      type: 'sawtooth',
      freqStart: 540,
      freqEnd: 290,
      duration: 0.15,
      gain: 0.12,
      delay: 0.01,
    });
    this.noise({ filterFreq: 950, q: 1.4, duration: 0.14, gain: 0.14 });
  }

  public playWindChime(step: number): void {
    const scale = [587.33, 739.99, 1174.66];
    const idx = Math.max(0, Math.min(scale.length - 1, Math.round(step) - 1));
    const root = scale[idx];
    this.tone({
      type: 'sine',
      freqStart: root,
      freqEnd: root * 1.01,
      duration: 0.34,
      gain: 0.16,
    });
    this.tone({
      type: 'triangle',
      freqStart: root * 2,
      freqEnd: root * 1.98,
      duration: 0.24,
      gain: 0.09,
      delay: 0.02,
    });
  }

  public playPortalOpen(): void {
    const chord = [293.66, 440, 587.33, 880, 1174.66];
    chord.forEach((freq, i) => {
      this.tone({
        type: i % 2 === 0 ? 'sine' : 'triangle',
        freqStart: freq * 0.96,
        freqEnd: freq * 1.03,
        duration: 0.56,
        gain: 0.14,
        delay: i * 0.055,
        attack: 0.05,
      });
    });
  }

  public playPortalEnter(): void {
    const chord = [392, 493.88, 587.33, 783.99, 1174.66];
    chord.forEach((freq, i) => {
      this.tone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq * 1.12,
        duration: 0.44,
        gain: 0.15,
        delay: i * 0.04,
        attack: 0.03,
      });
    });
  }

  private readonly handleGestureUnlock = (): void => {
    this.unlock();
  };

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private startAmbience(biomeId: BiomeId): void {
    this.stopAmbience();
    if (this.muted) return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.ensureNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    let lfo: OscillatorNode | undefined;
    let lfoGain: GainNode | undefined;

    // Gentle biome-specific filtered ambient noise texture
    const presets: Record<
      BiomeId,
      { type: BiquadFilterType; freq: number; q: number; vol: number; lfoRate: number; lfoDepth: number }
    > = {
      desert: { type: 'bandpass', freq: 420, q: 1.4, vol: 0.032, lfoRate: 0.18, lfoDepth: 160 },
      tundra: { type: 'bandpass', freq: 720, q: 2.2, vol: 0.035, lfoRate: 0.25, lfoDepth: 260 },
      rainforest: { type: 'highpass', freq: 1400, q: 0.7, vol: 0.028, lfoRate: 0.12, lfoDepth: 220 },
      alpine: { type: 'bandpass', freq: 580, q: 1.8, vol: 0.028, lfoRate: 0.22, lfoDepth: 180 },
      volcanic: { type: 'lowpass', freq: 190, q: 1.2, vol: 0.055, lfoRate: 0.3, lfoDepth: 65 },
      waterworld: { type: 'lowpass', freq: 520, q: 0.9, vol: 0.048, lfoRate: 0.16, lfoDepth: 240 },
    };

    const p = presets[biomeId];
    filter.type = p.type;
    filter.frequency.setValueAtTime(p.freq, ctx.currentTime);
    filter.Q.setValueAtTime(p.q, ctx.currentTime);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(p.vol, ctx.currentTime + 0.6);

    lfo = ctx.createOscillator();
    lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(p.lfoRate, ctx.currentTime);
    lfoGain.gain.setValueAtTime(p.lfoDepth, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start();
    lfo.start();
    this.ambience = { source, filter, gain, lfo, lfoGain };
  }

  private stopAmbience(): void {
    if (!this.ambience) return;
    const amb = this.ambience;
    this.ambience = null;
    try {
      amb.source.stop();
      amb.lfo?.stop();
      amb.source.disconnect();
      amb.filter.disconnect();
      amb.gain.disconnect();
      amb.lfo?.disconnect();
      amb.lfoGain?.disconnect();
    } catch {
      // Ignore already-stopped AudioNode errors
    }
  }

  private noise(opts: {
    filterFreq: number;
    q: number;
    duration: number;
    gain: number;
    delay?: number;
  }): void {
    if (this.muted) return;
    if (!this.ctx || !this.masterGain) this.unlock();
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opts.filterFreq, now);
    filter.Q.setValueAtTime(opts.q, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(opts.gain, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(dest);
    src.start(now);
    src.stop(now + opts.duration + 0.02);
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
    if (!this.ctx || !this.masterGain) {
      this.unlock();
    }
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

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

    const attackTime = Math.min(opts.attack ?? 0.01, opts.duration * 0.45);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(opts.gain, now + attackTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(amp);
    amp.connect(dest);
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
