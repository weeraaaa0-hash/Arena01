import { ElementStanceId, ElementType } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    delay = 0,
  ) {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    const t0 = ctx.currentTime + delay;
    filter.frequency.setValueAtTime(freqStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  public playElementSwitch(element: ElementStanceId) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchMap: Record<ElementStanceId, number> = {
      earth: 196,
      water: 392,
      wind: 587.33,
      fire: 440,
      lightning: 783.99,
    };
    const base = pitchMap[element];

    [base, base * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.045 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.26);
    });
  }

  public playCast(element: ElementType) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (element === 'fire') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.35);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      this.playNoiseBurst(ctx, 0.42, 'lowpass', 900, 260, 0.16);
    } else if (element === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.42);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      this.playNoiseBurst(ctx, 0.48, 'bandpass', 620, 180, 0.18);
    } else if (element === 'lightning') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.22);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      this.playNoiseBurst(ctx, 0.22, 'bandpass', 1800, 4200, 0.14);
    } else if (element === 'earth') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.42);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      this.playNoiseBurst(ctx, 0.36, 'lowpass', 380, 90, 0.18);
    } else if (element === 'wind') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(960, now + 0.22);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      this.playNoiseBurst(ctx, 0.35, 'bandpass', 900, 3200, 0.16);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.42);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      this.playNoiseBurst(ctx, 0.45, 'bandpass', 320, 1400, 0.16);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playImpact(element: ElementType, isCrit: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (element === 'fire') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.45);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      this.playNoiseBurst(ctx, 0.5, 'lowpass', 1200, 180, 0.24);
    } else if (element === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.42);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      this.playNoiseBurst(ctx, 0.42, 'lowpass', 850, 160, 0.2);
    } else if (element === 'lightning') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.3);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      this.playNoiseBurst(ctx, 0.32, 'highpass', 1400, 480, 0.22);
    } else if (element === 'earth') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.48);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      this.playNoiseBurst(ctx, 0.4, 'lowpass', 480, 100, 0.22);
    } else if (element === 'wind') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.16);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      this.playNoiseBurst(ctx, 0.18, 'highpass', 1800, 700, 0.14);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      this.playNoiseBurst(ctx, 0.22, 'bandpass', 2200, 450, 0.16);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);

    if (isCrit) {
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(1180, now);
      bell.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
      bellGain.gain.setValueAtTime(0.11, now);
      bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      bell.connect(bellGain);
      bellGain.connect(ctx.destination);
      bell.start(now);
      bell.stop(now + 0.26);
    }
  }

  public playAscension() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;

    const beat1 = ctx.createOscillator();
    const beat1Gain = ctx.createGain();
    beat1.type = 'sine';
    beat1.frequency.setValueAtTime(110, now);
    beat1.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    beat1Gain.gain.setValueAtTime(0.28, now);
    beat1Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    beat1.connect(beat1Gain);
    beat1Gain.connect(ctx.destination);
    beat1.start(now);
    beat1.stop(now + 0.4);

    const glint = ctx.createOscillator();
    const glintGain = ctx.createGain();
    glint.type = 'sine';
    glint.frequency.setValueAtTime(1320, now + 0.14);
    glint.frequency.exponentialRampToValueAtTime(880, now + 0.55);
    glintGain.gain.setValueAtTime(0.001, now + 0.14);
    glintGain.gain.linearRampToValueAtTime(0.09, now + 0.2);
    glintGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    glint.connect(glintGain);
    glintGain.connect(ctx.destination);
    glint.start(now + 0.14);
    glint.stop(now + 0.62);

    const freqs = [110.0, 164.81, 196.0, 246.94, 329.63];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.72, now + 0.6);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 1.68);

      gain.gain.setValueAtTime(0.001, now + 0.6);
      gain.gain.linearRampToValueAtTime(0.045, now + 1.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.75);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + 0.6 + idx * 0.03);
      osc.stop(now + 2.8);
    });

    const tDrop = now + 1.66;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, tDrop);
    sub.frequency.exponentialRampToValueAtTime(30, tDrop + 0.95);
    subGain.gain.setValueAtTime(0.001, tDrop);
    subGain.gain.linearRampToValueAtTime(0.32, tDrop + 0.05);
    subGain.gain.exponentialRampToValueAtTime(0.001, tDrop + 1.05);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(tDrop);
    sub.stop(tDrop + 1.1);

    this.playNoiseBurst(ctx, 1.05, 'lowpass', 1800, 220, 0.24, 1.66);
  }

  public playPlayerDamaged() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.22);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
    this.playNoiseBurst(ctx, 0.2, 'lowpass', 900, 180, 0.18);
  }
}

export const soundEngine = new SoundEngine();
