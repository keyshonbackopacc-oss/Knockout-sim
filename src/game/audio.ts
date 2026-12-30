import { PunchType } from '../shared/fighters';

class BoxingAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private crowdGain: GainNode | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customTrackName: string | null = null;
  private beatTimer: number | null = null;
  private beatStep = 0;
  private musicActive = false;
  private musicVolume = 0.45;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('ringside_muted') === '1';
      const savedVol = Number(localStorage.getItem('ringside_music_vol'));
      if (!Number.isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) {
        this.musicVolume = savedVol;
      }
      this.customTrackName = localStorage.getItem('ringside_custom_track_name') || null;
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    try {
      localStorage.setItem('ringside_music_vol', String(this.musicVolume));
    } catch {
      // ignore
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = this.muted ? 0 : this.musicVolume;
    }
  }

  public getCustomTrackName(): string | null {
    return this.customTrackName;
  }

  public hasCustomTrack(): boolean {
    return Boolean(this.customAudioEl && this.customAudioEl.src);
  }

  public loadCustomTrackFile(file: File): string {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      if (this.customAudioEl.src.startsWith('blob:')) {
        URL.revokeObjectURL(this.customAudioEl.src);
      }
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = this.muted ? 0 : this.musicVolume;
    this.customAudioEl = audio;
    this.customTrackName = file.name.replace(/\.[^/.]+$/, '');
    try {
      localStorage.setItem('ringside_custom_track_name', this.customTrackName);
    } catch {
      // ignore
    }
    if (this.musicActive && !this.muted) {
      this.stopBuiltInBeat();
      audio.play().catch(() => {});
    }
    return this.customTrackName;
  }

  public clearCustomTrack(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      if (this.customAudioEl.src.startsWith('blob:')) {
        URL.revokeObjectURL(this.customAudioEl.src);
      }
      this.customAudioEl = null;
    }
    this.customTrackName = null;
    try {
      localStorage.removeItem('ringside_custom_track_name');
    } catch {
      // ignore
    }
    if (this.musicActive && !this.muted) {
      this.startBuiltInBeat();
    }
  }

  public startFightMusic(): void {
    this.musicActive = true;
    if (this.muted) return;
    if (this.customAudioEl && this.customAudioEl.src) {
      this.stopBuiltInBeat();
      this.customAudioEl.volume = this.musicVolume;
      this.customAudioEl.play().catch(() => {});
    } else {
      this.startBuiltInBeat();
    }
  }

  public stopFightMusic(): void {
    this.musicActive = false;
    if (this.customAudioEl) {
      this.customAudioEl.pause();
    }
    this.stopBuiltInBeat();
  }

  private startBuiltInBeat(): void {
    if (this.beatTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Original dark arena hype beat (128 BPM eighth-note pattern, 0 external files)
    const stepMs = 234;
    this.beatStep = 0;
    const pianoNotes = [196, 233.08, 261.63, 293.66, 261.63, 233.08, 196, 174.61];

    this.beatTimer = window.setInterval(() => {
      if (this.muted || !this.musicActive || !this.ctx) return;
      const now = this.ctx.currentTime;
      const step = this.beatStep % 16;
      const vol = this.musicVolume;
      if (vol <= 0.01) {
        this.beatStep++;
        return;
      }

      // 808 Sub Kick on heavy steps
      if (step === 0 || step === 6 || step === 10 || step === 14) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.24 * vol, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      }

      // Crisp Snare / Clap on 4 & 12
      if ((step === 4 || step === 12) && this.noiseBuffer) {
        const src = this.createOneShotNoise(this.ctx);
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 1600;
        filt.Q.value = 0.8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.16 * vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.13);
      }

      // Driving Hi-Hat tick
      if (this.noiseBuffer && (step % 2 === 0 || step === 11 || step === 15)) {
        const src = this.createOneShotNoise(this.ctx);
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 6500;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.045 * vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.045);
      }

      // Moody minor key melody pulse
      if (step % 2 === 0) {
        const note = pianoNotes[(step / 2) % pianoNotes.length];
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, now);
        filt.type = 'lowpass';
        filt.frequency.value = 950;
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.065 * vol, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      }

      this.beatStep++;
    }, stepMs);
  }

  private stopBuiltInBeat(): void {
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('ringside_muted', this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(this.muted ? 0 : 0.032, this.ctx.currentTime, 0.12);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = this.muted ? 0 : this.musicVolume;
      if (this.muted) this.customAudioEl.pause();
      else if (this.musicActive) this.customAudioEl.play().catch(() => {});
    }
    if (this.muted) {
      this.stopBuiltInBeat();
    } else if (this.musicActive && !this.hasCustomTrack()) {
      this.startBuiltInBeat();
    }
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
      this.startCrowdAmbience();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.8;
    }
    this.noiseBuffer = buffer;
  }

  private startCrowdAmbience(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.028;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.crowdGain = gain;
  }

  public playBell(rings = 1): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let r = 0; r < rings; r++) {
      const t = now + r * 0.28;
      [685, 1372, 2085, 2940].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.18 : 0.07 / idx, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 1.25);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 1.3);
      });
    }
  }

  public playWhoosh(isHeavy = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isHeavy ? 520 : 880, now);
    filter.frequency.exponentialRampToValueAtTime(isHeavy ? 180 : 320, now + (isHeavy ? 0.18 : 0.1));
    filter.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(isHeavy ? 0.16 : 0.09, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.2 : 0.11));

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playHit(punch: PunchType, isCounter = false, isPlayerReceiving = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const heavy = punch !== 'jab' || isCounter;

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    const startFreq = isCounter ? 175 : heavy ? 138 : 165;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isPlayerReceiving ? 32 : 42, now + (heavy ? 0.18 : 0.1));
    og.gain.setValueAtTime(0.001, now);
    og.gain.exponentialRampToValueAtTime(isCounter ? 0.44 : heavy ? 0.34 : 0.22, now + 0.005);
    og.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.22 : 0.12));
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);

    const src = this.createOneShotNoise(ctx);
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = heavy ? 550 : 950;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isCounter ? 0.3 : heavy ? 0.22 : 0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.11 : 0.06));
    src.connect(filt);
    filt.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.12);

    if (isCounter) this.swellCrowd(0.14, 0.9);
  }

  public playBlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playSlip(): void {
    if (this.muted) return;
    this.playWhoosh(false);
  }

  public playSpecial(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.24);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.44);
    this.swellCrowd(0.16, 1.1);
  }

  public playCount(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playKnockdown(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.44);
    g.gain.setValueAtTime(0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
    this.swellCrowd(0.24, 2.0);
  }

  public playCashChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1175, 1568].forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  public swellCrowd(peak = 0.12, durationSec = 1.1): void {
    if (this.muted || !this.crowdGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setValueAtTime(Math.max(0.028, this.crowdGain.gain.value), now);
    this.crowdGain.gain.linearRampToValueAtTime(peak, now + 0.18);
    this.crowdGain.gain.exponentialRampToValueAtTime(0.028, now + durationSec);
  }

  private createOneShotNoise(ctx: AudioContext): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;
    return src;
  }
}

export const boxingAudio = new BoxingAudioEngine();
