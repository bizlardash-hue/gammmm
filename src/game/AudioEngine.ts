import { AudioSettings } from './types';

/**
 * 100% Procedural Web Audio Engine for Hearthplow:
 * - Relaxing generative winter ambient music (warm Rhodes/felt piano chords + soft chimes)
 * - Cozy crackling fireplace (brown/pink noise bed + randomized micro-ember pops, proximity-scaled)
 * - Real-time snowplow sound physics (snow scrape bandpass noise + gentle diesel purr + boost whoosh)
 * - Harmonic combo chimes, zone clear swells, and garage clinks
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private fireGain: GainNode | null = null;

  // Continuous synthesis nodes
  private scrapeSource: AudioBufferSourceNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private fireBedFilter: BiquadFilterNode | null = null;
  private fireBedGain: GainNode | null = null;

  private settings: AudioSettings;
  private started = false;
  private musicTimer: number | null = null;
  private firePopTimer: number | null = null;
  private chordIndex = 0;

  // Warm Fmaj9 -> Dm9 -> Bbmaj7 -> Gm9 winter progression (Hz)
  private readonly chords: number[][] = [
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
    [116.54, 174.61, 220.0, 293.66, 349.23], // Bbmaj7
    [196.0, 233.08, 293.66, 349.23, 440.0], // Gm9
  ];

  // Pentatonic celesta/chime notes (F major pentatonic)
  private readonly melodyNotes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
  }

  public unlockAndStart(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.fireGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.fireGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applySettings();
      this.initContinuousLoops();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.started) {
      this.started = true;
      this.scheduleNextChord();
      this.scheduleNextFirePop();
    }
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applySettings();
  }

  private applySettings(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.fireGain) {
      return;
    }
    const t = this.ctx.currentTime;
    const masterTarget = this.settings.muted ? 0 : 0.85;
    this.masterGain.gain.setTargetAtTime(masterTarget, t, 0.06);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.42, t, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.65, t, 0.05);
    this.fireGain.gain.setTargetAtTime(this.settings.fireplaceVolume * 0.55, t, 0.08);
  }

  private createNoiseBuffer(seconds: number, brownian = false): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (brownian) {
        lastOut = (lastOut + 0.03 * white) / 1.03;
        data[i] = lastOut * 3.2;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  private initContinuousLoops(): void {
    if (!this.ctx || !this.sfxGain || !this.fireGain) return;

    // 1. Snow scrape continuous filtered noise
    const scrapeNoise = this.ctx.createBufferSource();
    scrapeNoise.buffer = this.createNoiseBuffer(3.0, false);
    scrapeNoise.loop = true;

    this.scrapeFilter = this.ctx.createBiquadFilter();
    this.scrapeFilter.type = 'bandpass';
    this.scrapeFilter.frequency.value = 650;
    this.scrapeFilter.Q.value = 1.1;

    this.scrapeGain = this.ctx.createGain();
    this.scrapeGain.gain.value = 0;

    scrapeNoise.connect(this.scrapeFilter);
    this.scrapeFilter.connect(this.scrapeGain);
    this.scrapeGain.connect(this.sfxGain);
    scrapeNoise.start();
    this.scrapeSource = scrapeNoise;

    // 2. Gentle warm diesel/electric-hybrid engine hum
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'triangle';
    this.engineOsc.frequency.value = 54;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'sine';
    this.engineSubOsc.frequency.value = 27;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // 3. Cozy fireplace rumble & soft roar bed
    const fireNoise = this.ctx.createBufferSource();
    fireNoise.buffer = this.createNoiseBuffer(4.0, true);
    fireNoise.loop = true;

    this.fireBedFilter = this.ctx.createBiquadFilter();
    this.fireBedFilter.type = 'lowpass';
    this.fireBedFilter.frequency.value = 420;

    this.fireBedGain = this.ctx.createGain();
    this.fireBedGain.gain.value = 0.22;

    fireNoise.connect(this.fireBedFilter);
    this.fireBedFilter.connect(this.fireBedGain);
    this.fireBedGain.connect(this.fireGain);
    fireNoise.start();
  }

  /**
   * Called each frame during gameplay to smoothly modulate scrape, engine, and fireplace proximity.
   */
  public updateMotion(
    activePlaying: boolean,
    speedNorm: number,
    snowPushIntensity: number,
    fireplaceProximity: number,
  ): void {
    if (!this.ctx || !this.scrapeGain || !this.scrapeFilter || !this.engineGain || !this.engineOsc || !this.engineSubOsc) {
      return;
    }
    const t = this.ctx.currentTime;

    if (!activePlaying || this.settings.muted) {
      this.scrapeGain.gain.setTargetAtTime(0, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
      if (this.fireBedGain) {
        this.fireBedGain.gain.setTargetAtTime(0.18, t, 0.2);
      }
      return;
    }

    // Snow scrape noise scales with speed + snow depth being displaced
    const targetScrape = Math.min(0.45, snowPushIntensity * (0.14 + speedNorm * 0.28));
    this.scrapeGain.gain.setTargetAtTime(targetScrape, t, 0.04);
    this.scrapeFilter.frequency.setTargetAtTime(480 + speedNorm * 900 + snowPushIntensity * 350, t, 0.06);

    // Subtle warm engine purr
    const targetEngine = 0.04 + speedNorm * 0.075;
    this.engineGain.gain.setTargetAtTime(targetEngine, t, 0.08);
    const baseFreq = 46 + speedNorm * 38;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, t, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.08);

    // Fireplace swells slightly when plowing near the hearth or cabins
    if (this.fireBedGain && this.fireBedFilter) {
      const fireWarmth = 0.18 + fireplaceProximity * 0.26;
      this.fireBedGain.gain.setTargetAtTime(fireWarmth, t, 0.18);
      this.fireBedFilter.frequency.setTargetAtTime(360 + fireplaceProximity * 320, t, 0.18);
    }
  }

  private scheduleNextChord(): void {
    if (!this.started) return;
    if (this.ctx && this.musicGain && !this.settings.muted && this.ctx.state === 'running') {
      const chord = this.chords[this.chordIndex % this.chords.length];
      this.chordIndex++;
      this.playWarmChord(chord, 4.4);

      // Gentle falling celesta/chime notes over the chord
      const noteCount = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < noteCount; i++) {
        const delayMs = 650 + i * 1150 + Math.random() * 550;
        window.setTimeout(() => {
          if (this.ctx && this.musicGain && !this.settings.muted && this.ctx.state === 'running') {
            const note = this.melodyNotes[Math.floor(Math.random() * this.melodyNotes.length)];
            this.playSoftChime(note, 0.085);
          }
        }, delayMs);
      }
    }

    this.musicTimer = window.setTimeout(() => this.scheduleNextChord(), 4500);
  }

  private playWarmChord(freqs: number[], duration: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const filter = this.ctx!.createBiquadFilter();

      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + duration);

      const peak = idx === 0 ? 0.12 : 0.055;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain!);

      osc.start(now);
      osc.stop(now + duration + 0.1);
    });
  }

  private playSoftChime(freq: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  private scheduleNextFirePop(): void {
    if (!this.started) return;
    if (this.ctx && this.fireGain && !this.settings.muted && this.ctx.state === 'running') {
      this.playFireCrackle();
    }
    const nextMs = 110 + Math.random() * 480;
    this.firePopTimer = window.setTimeout(() => this.scheduleNextFirePop(), nextMs);
  }

  private playFireCrackle(): void {
    if (!this.ctx || !this.fireGain) return;
    const now = this.ctx.currentTime;
    const buffer = this.createNoiseBuffer(0.045, false);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + Math.random() * 2600;
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    const amp = 0.05 + Math.random() * 0.14;
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035 + Math.random() * 0.02);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.fireGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  public playComboTick(comboLevel: number): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const idx = Math.min(this.melodyNotes.length - 1, Math.max(0, comboLevel - 1));
    const freq = this.melodyNotes[idx] * (comboLevel > 6 ? 1.25 : 1);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playZoneCleared(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const now = this.ctx!.currentTime + i * 0.075;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.8);
    });
  }

  public playBoost(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.42);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playUiClick(positive = true): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(positive ? 580 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(positive ? 760 : 320, now + 0.07);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public dispose(): void {
    this.started = false;
    if (this.musicTimer !== null) clearTimeout(this.musicTimer);
    if (this.firePopTimer !== null) clearTimeout(this.firePopTimer);
    try {
      this.scrapeSource?.stop();
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore audio cleanup errors
    }
    this.ctx = null;
  }
}
