import type { AudioSettings, Dimension } from './types';

interface ChordSpec {
  root: number;
  bass: number;
  pad: number[];
  lead: number[];
}

// Monumental D-minor cinematic progression (Dm -> Bb -> C -> A -> Dm -> Bb -> Gm -> A)
const CINEMATIC_CHORDS: ChordSpec[] = [
  { root: 73.42, bass: 36.71, pad: [146.83, 174.61, 220.0], lead: [587.33, 523.25, 440.0, 523.25] },   // Dm
  { root: 58.27, bass: 29.14, pad: [116.54, 174.61, 233.08], lead: [466.16, 440.0, 349.23, 440.0] },  // Bb
  { root: 65.41, bass: 32.70, pad: [130.81, 196.0, 261.63], lead: [523.25, 587.33, 659.25, 523.25] }, // C
  { root: 55.00, bass: 27.50, pad: [110.0, 164.81, 220.0], lead: [440.0, 493.88, 523.25, 440.0] },    // Am/A
  { root: 73.42, bass: 36.71, pad: [146.83, 220.0, 293.66], lead: [587.33, 698.46, 659.25, 587.33] }, // Dm high
  { root: 58.27, bass: 29.14, pad: [116.54, 174.61, 293.66], lead: [698.46, 659.25, 587.33, 466.16] },// Bb lift
  { root: 49.00, bass: 24.50, pad: [98.0, 146.83, 233.08], lead: [587.33, 523.25, 466.16, 392.0] },   // Gm
  { root: 55.00, bass: 27.50, pad: [110.0, 164.81, 277.18], lead: [440.0, 523.25, 587.33, 659.25] },  // A resolve
];

/**
 * Procedural Web Audio synthesizer for GLITCHBOUND.
 * Features continuous stereo rainfall + distant thunder + a multi-stem
 * evolving climax cinematic score (strings, ostinato bass, taiko drums, BRAAAM brass,
 * soaring lead, hall reverb) plus all gameplay SFX with zero external audio files.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;

  private rainSources: AudioBufferSourceNode[] = [];
  private windLfo: OscillatorNode | null = null;

  private seqTimer: number | null = null;
  private seqStep = 0;
  private lastThunderTime = 0;

  private noiseBuffer: AudioBuffer | null = null;
  private rainStereoBuffer: AudioBuffer | null = null;
  private settings: AudioSettings;

  private dimension: Dimension = 'A';
  private frozen = false;
  private rewinding = false;
  private paused = false;
  private inTitle = true;
  private bossActive = false;
  private bossPhase: 1 | 2 | 3 | 4 = 1;
  private progressRatio = 0;
  private alertActive = false;
  private unlocked = false;

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.rainGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      // Master dynamic gentle compressor so climax brass + taiko hits stay huge & crisp
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;

      this.musicGain.connect(comp);
      this.rainGain.connect(comp);
      this.sfxGain.connect(comp);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Synthetic dark concert-hall convolution reverb for cinematic depth
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.42;
      try {
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this.createHallImpulse(this.ctx, 2.8, 2.4);
        const revLp = this.ctx.createBiquadFilter();
        revLp.type = 'lowpass';
        revLp.frequency.value = 2600;
        this.reverbSend.connect(this.reverbNode);
        this.reverbNode.connect(revLp);
        revLp.connect(this.musicGain);
      } catch {
        this.reverbSend.connect(this.musicGain);
      }

      this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx, 0.75);
      this.rainStereoBuffer = this.createStereoPinkNoiseBuffer(this.ctx, 3.2);

      this.applyGains();
      this.startRainAtmosphere();
      this.startCinematicScore();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyGains();
  }

  public setBossMode(active: boolean, phase: 1 | 2 | 3 | 4 = 1): void {
    const entering = active && !this.bossActive;
    this.bossActive = active;
    this.bossPhase = phase;
    this.updateDroneTone();
    if (entering) this.triggerThunder(0.95);
  }

  public setWorldState(dimension: Dimension, frozen: boolean): void {
    const shiftingToNull = dimension === 'B' && this.dimension !== 'B';
    this.dimension = dimension;
    this.frozen = frozen;
    this.updateDroneTone();
    this.updateRainTone();
    if (shiftingToNull && !frozen) {
      this.triggerThunder(0.55);
    }
  }

  public setIntensity(
    progressRatio: number,
    alertActive: boolean,
    rewinding: boolean,
    paused: boolean,
    inTitle: boolean
  ): void {
    this.progressRatio = Math.max(0, Math.min(1, progressRatio));
    this.alertActive = alertActive;
    this.rewinding = rewinding;
    this.paused = paused;
    this.inTitle = inTitle;
    this.updateRainTone();
    this.updateDroneTone();
  }

  public triggerThunder(strength = 0.65): void {
    if (!this.ctx || !this.rainGain || !this.rainStereoBuffer || this.ctx.state !== 'running') return;
    if (this.settings.muted || this.settings.master <= 0.01) return;
    const now = this.ctx.currentTime;
    if (now - this.lastThunderTime < 2.2) return;
    this.lastThunderTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.rainStereoBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160 + strength * 120, now);
    lp.frequency.exponentialRampToValueAtTime(42, now + 3.2);
    lp.Q.value = 1.6;

    const gain = this.ctx.createGain();
    const peak = Math.min(0.62, 0.24 + strength * 0.34);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(peak * 0.45, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.rainGain);
    src.start(now, Math.random() * 1.5);
    src.stop(now + 3.7);
  }

  public dispose(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
    try {
      this.droneOscA?.stop();
      this.droneOscB?.stop();
      this.windLfo?.stop();
      for (const s of this.rainSources) s.stop();
      this.rainSources = [];
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.unlocked = false;
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.rainGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.music * 0.56, now, 0.06);
    const rainLevel = Math.max(this.settings.music, this.settings.sfx * 0.8) * 0.34;
    this.rainGain.gain.setTargetAtTime(rainLevel, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx * 0.68, now, 0.04);
  }

  private updateRainTone(): void {
    if (!this.ctx || !this.rainFilter) return;
    const now = this.ctx.currentTime;
    const cutoff = this.frozen
      ? 310
      : this.paused
        ? 460
        : this.rewinding
          ? 2400
          : this.bossActive
            ? 1450
            : this.dimension === 'B'
              ? 1300
              : 1020;
    this.rainFilter.frequency.setTargetAtTime(cutoff, now, 0.18);
  }

  private updateDroneTone(): void {
    if (!this.ctx || !this.droneFilter || !this.droneOscA || !this.droneOscB) return;
    const now = this.ctx.currentTime;
    const level = this.computeIntensity();
    const targetCutoff = this.frozen
      ? 140
      : this.paused
        ? 180
        : this.bossActive
          ? 440 + this.bossPhase * 150
          : 220 + level * 260;
    const chord = CINEMATIC_CHORDS[Math.floor(this.seqStep / 8) % CINEMATIC_CHORDS.length];
    this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.25);
    this.droneOscA.frequency.setTargetAtTime(chord.bass, now, 0.18);
    this.droneOscB.frequency.setTargetAtTime(chord.root, now, 0.18);
  }

  /** Computes continuous emotional climax intensity [0..1] across exploration -> alert -> climax -> boss */
  private computeIntensity(): number {
    if (this.inTitle) return 0.22;
    if (this.bossActive) {
      return this.bossPhase === 3 ? 1.0 : this.bossPhase === 2 ? 0.92 : 0.84;
    }
    let intensity = 0.22 + this.progressRatio * 0.42;
    if (this.dimension === 'B') intensity += 0.2;
    if (this.alertActive) intensity += 0.22;
    return Math.min(1, intensity);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Seamless stereo pink-noise generator (Paul Kellet filter) for rich cinematic rain */
  private createStereoPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const fade = Math.min(4096, Math.floor(length * 0.08));
    const total = length + fade;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const temp = new Float32Array(total);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < total; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        temp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = temp[i];
      }
      // Equal-power crossfade tail samples into the start so loop wrap is seamless
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const gIn = Math.sin(t * Math.PI * 0.5);
        const gOut = Math.cos(t * Math.PI * 0.5);
        data[i] = temp[i] * gIn + temp[length + i] * gOut;
      }
    }
    return buffer;
  }

  /** Synthetic concert-hall impulse response for lush dark orchestral reverb */
  private createHallImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.72;
      }
    }
    return impulse;
  }

  /** Continuous layered rain bed: heavy low rooftop patter + windswept misty shimmer */
  private startRainAtmosphere(): void {
    if (!this.ctx || !this.rainGain || !this.rainStereoBuffer) return;

    const masterRainFilter = this.ctx.createBiquadFilter();
    masterRainFilter.type = 'lowpass';
    masterRainFilter.frequency.value = 1020;
    masterRainFilter.Q.value = 0.55;
    masterRainFilter.connect(this.rainGain);
    this.rainFilter = masterRainFilter;

    // Layer 1: warm steady rainfall body
    const bodySrc = this.ctx.createBufferSource();
    bodySrc.buffer = this.rainStereoBuffer;
    bodySrc.loop = true;
    const bodyLp = this.ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.value = 680;
    const bodyGain = this.ctx.createGain();
    bodyGain.gain.value = 0.72;
    bodySrc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(masterRainFilter);
    bodySrc.start();

    // Layer 2: high windswept rain mist modulated by slow LFO
    const mistSrc = this.ctx.createBufferSource();
    mistSrc.buffer = this.rainStereoBuffer;
    mistSrc.loop = true;
    const mistBp = this.ctx.createBiquadFilter();
    mistBp.type = 'bandpass';
    mistBp.frequency.value = 2600;
    mistBp.Q.value = 0.65;
    const mistGain = this.ctx.createGain();
    mistGain.gain.value = 0.34;

    const windLfo = this.ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.11;
    const windDepth = this.ctx.createGain();
    windDepth.gain.value = 850;
    windLfo.connect(windDepth);
    windDepth.connect(mistBp.frequency);
    windLfo.start();
    this.windLfo = windLfo;

    mistSrc.connect(mistBp);
    mistBp.connect(mistGain);
    mistGain.connect(this.rainGain);
    mistSrc.start(0, 1.3);

    this.rainSources.push(bodySrc, mistSrc);
  }

  /** Subtle stereo water droplet plink layered over rainfall */
  private playRainDroplet(): void {
    if (!this.ctx || !this.rainGain || this.frozen || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1350 + Math.random() * 1400;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025 + Math.random() * 0.02, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(this.rainGain);
    } else {
      osc.connect(gain);
      gain.connect(this.rainGain);
    }
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Multi-stem procedural cinematic score (120 BPM feel, 250ms 8th-note steps, 8-bar climax arc) */
  private startCinematicScore(): void {
    if (!this.ctx || !this.musicGain) return;

    // Warm breathing low sub-drone glued to chord root
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 1.6;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.24;

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = CINEMATIC_CHORDS[0].bass;

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = CINEMATIC_CHORDS[0].root;
    oscB.detune.value = 7;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(this.musicGain);

    oscA.start();
    oscB.start();

    this.droneOscA = oscA;
    this.droneOscB = oscB;
    this.droneFilter = filter;

    this.seqTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.settings.muted || this.settings.master <= 0.01) return;

      const step = this.seqStep++;
      const bar = Math.floor(step / 8);
      const beat = step % 8; // 8 eighth-notes per 2-second bar
      const chord = CINEMATIC_CHORDS[bar % CINEMATIC_CHORDS.length];
      const now = this.ctx.currentTime;
      const intensity = this.computeIntensity();

      // Occasional distant storm thunder & rain droplets even during exploration
      if (!this.frozen && !this.paused && Math.random() < (this.dimension === 'B' ? 0.36 : 0.22)) {
        this.playRainDroplet();
      }
      if (!this.frozen && !this.paused && step % 56 === 24 && Math.random() < (this.dimension === 'B' ? 0.65 : 0.35)) {
        this.triggerThunder(this.dimension === 'B' ? 0.68 : 0.42);
      }

      if (this.frozen || this.paused) return;

      // Update deep drone pitch smoothly on each bar change
      if (beat === 0) {
        this.droneOscA?.frequency.setTargetAtTime(chord.bass, now, 0.25);
        this.droneOscB?.frequency.setTargetAtTime(chord.root, now, 0.25);
        this.playStringPad(chord.pad, 2.05, 0.095 + intensity * 0.085);
      }

      // 1) Epic BRAAAM Cinematic Horn/Brass stab on climax bars (boss, NULL tension, late level)
      const shouldBraaam =
        (this.bossActive && (beat === 0 || (this.bossPhase >= 2 && beat === 4))) ||
        (!this.inTitle && intensity >= 0.68 && bar % 2 === 0 && beat === 0);
      if (shouldBraaam) {
        this.playBrassBraaam(chord.bass, 1.45, 0.14 + intensity * 0.12);
      }

      // 2) Driving dark synth ostinato bass pulse (ramps up smoothly with intensity)
      if (!this.inTitle && (this.bossActive || intensity >= 0.38)) {
        const oscPulse = this.bossActive || intensity >= 0.56 || beat % 2 === 0;
        if (oscPulse) {
          const octaveLift = beat === 6 ? 2 : 1;
          const accent = beat === 0 || beat === 3 || beat === 6 ? 1.25 : 0.85;
          this.playOstinatoPulse(
            chord.root * octaveLift,
            0.22,
            (0.065 + intensity * 0.085) * accent,
            260 + intensity * 820
          );
        }
      }

      // 3) Thundering cinematic Taiko war drums & impact percussion
      if (!this.inTitle && (this.bossActive || intensity >= 0.48)) {
        const heavyHit =
          beat === 0 ||
          (intensity >= 0.62 && beat === 3) ||
          (this.bossActive && (beat === 4 || (this.bossPhase >= 2 && beat === 6)));
        if (heavyHit) {
          this.playTaikoHit(beat === 0 ? 1.0 : 0.72, 0.18 + intensity * 0.16);
        }
        if ((this.bossActive && this.bossPhase >= 2 && beat % 2 === 1) || (intensity >= 0.78 && beat === 4)) {
          this.playPercussionSnap(0.075 + intensity * 0.055);
        }
      }

      // 4) Melancholic Piano/Bell motif -> Soaring Climax Lead Melody
      if (beat % 2 === 0 || (this.bossActive && beat % 1 === 0)) {
        const idx = Math.floor(beat / 2) % chord.lead.length;
        const noteFreq = chord.lead[idx] * (this.bossPhase === 3 && beat % 2 === 1 ? 1.5 : 1);
        const leadVol = this.inTitle ? 0.045 : 0.04 + intensity * 0.055;
        this.playCinematicLead(noteFreq, this.bossActive ? 0.42 : 0.78, leadVol, intensity >= 0.72);
      }

      // 5) Dramatic rising shimmer chime on bar turnaround (beat 7)
      if (beat === 7 && intensity >= 0.5 && bar % 2 === 1) {
        this.playCinematicLead(chord.lead[3] * 1.5, 0.65, 0.055 + intensity * 0.04, true);
      }
    }, 250);
  }

  private playStringPad(freqs: number[], dur: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.linearRampToValueAtTime(1150, now + dur * 0.48);
    lp.frequency.exponentialRampToValueAtTime(420, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(volume, now + dur * 0.32);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.15);

    lp.connect(g);
    g.connect(this.musicGain);
    if (this.reverbSend) g.connect(this.reverbSend);

    freqs.forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.detune.value = (i - 1) * 9;
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + dur + 0.22);
    });
  }

  /** Massive cinema-trailer BRAAAM brass horn stab */
  private playBrassBraaam(freq: number, dur: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.09);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(volume * 0.58, now + 0.38);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    filter.connect(gain);
    gain.connect(this.musicGain);
    if (this.reverbSend) gain.connect(this.reverbSend);

    [-12, 0, 12].forEach((det, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 2 ? freq * 2 : freq, now);
      osc.detune.value = det;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.08);
    });
  }

  private playOstinatoPulse(freq: number, dur: number, volume: number, cutoff: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + dur);
    lp.Q.value = 2.0;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  private playTaikoHit(accent: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 * accent, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    gain.gain.setValueAtTime(volume * accent, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(gain);
    gain.connect(this.musicGain);
    if (this.reverbSend) gain.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.46);

    // Subtle skin/stick transient snap
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 380;
      bp.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(volume * 0.28 * accent, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.09);
    }
  }

  private playPercussionSnap(volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2400;
    hp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.11);
  }

  private playCinematicLead(freq: number, dur: number, volume: number, bright: boolean): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = bright ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright ? 2200 : 1100, now);
    lp.frequency.exponentialRampToValueAtTime(bright ? 640 : 420, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicGain);
    if (this.reverbSend) gain.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  private ready(): boolean {
    return this.unlocked && this.ctx !== null && this.sfxGain !== null && !this.settings.muted;
  }

  private jitter(base: number, pct = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  public playJump(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.jitter(190), now);
    osc.frequency.exponentialRampToValueAtTime(this.jitter(420), now + 0.13);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playLand(impactStrength = 0.6): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const vol = Math.min(0.22, 0.08 + impactStrength * 0.14);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.jitter(120, 0.1), now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playCollect(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playCheckpoint(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [392, 587.33].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playSwitch(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.setValueAtTime(420, now + 0.05);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playTerminal(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playDimensionShift(toDim: Dimension): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(toDim === 'B' ? 1200 : 420, now);
    filter.frequency.exponentialRampToValueAtTime(toDim === 'B' ? 320 : 1400, now + 0.2);
    filter.Q.value = 3;

    osc.frequency.setValueAtTime(toDim === 'B' ? 240 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(toDim === 'B' ? 110 : 340, now + 0.2);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);

    this.playNoiseBurst(0.11, 0.08, toDim === 'B' ? 900 : 1800);
  }

  public playGravityShift(dir: 1 | -1): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(dir === -1 ? 150 : 360, now);
    osc.frequency.exponentialRampToValueAtTime(dir === -1 ? 420 : 120, now + 0.26);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playFreeze(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [1320, 990, 660, 330].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.03;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.22);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playRewindTick(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.jitter(680, 0.14), now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playObserverDetect(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playObserverAttack(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.28);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
    this.playNoiseBurst(0.18, 0.14, 520);
  }

  public playDeath(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.linearRampToValueAtTime(72, now + 0.36);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.42);
    this.playNoiseBurst(0.28, 0.2, 850);
  }

  public playLevelComplete(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 493.88, 523.25];
    chord.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === chord.length - 1 ? 'triangle' : 'sine';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  public playUiClick(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.05);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playFootstep(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.jitter(145, 0.16), now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.04);
    gain.gain.setValueAtTime(0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  public playPhantomBlink(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    this.playNoiseBurst(0.14, 0.11, 1600);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.15);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playBossHit(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.46);
    this.playNoiseBurst(0.25, 0.18, 920);
    this.triggerThunder(0.85);
  }

  public playBossDefeat(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [160, 120, 80, 48].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.55);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.62);
    });
    this.playNoiseBurst(0.65, 0.24, 640);
    this.triggerThunder(1.0);
  }

  private playNoiseBurst(duration: number, volume: number, cutoff: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
