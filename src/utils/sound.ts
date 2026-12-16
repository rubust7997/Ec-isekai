class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;
  public musicEnabled = true;

  // Medieval dark-fantasy title music state
  private musicMaster: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private musicTimer: number | null = null;
  private stopTimeout: number | null = null;
  private musicRunning = false;
  private nextStepTime = 0;
  private stepIdx = 0;

  private ensureContext(ignoreMute = false): AudioContext | null {
    if (!ignoreMute && this.muted) return null;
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

  private getReverb(ctx: AudioContext): ConvolverNode {
    if (this.reverbNode) return this.reverbNode;
    const duration = 3.4;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.6);
        const white = Math.random() * 2 - 1;
        // Dark stone cathedral damping
        lp = lp * 0.78 + white * 0.22;
        data[i] = lp * decay * 0.6;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    this.reverbNode = convolver;
    return convolver;
  }

  /**
   * Starts a procedural medieval dark-fantasy ambient soundtrack (D minor / Dorian cathedral pads,
   * bowed low fifths, plucked lute arpeggios, and distant wooden flute motifs).
   * Returns true if AudioContext is actively running, or false if awaiting a user gesture or muted.
   */
  startTitleMusic(): boolean {
    if (this.muted || !this.musicEnabled) {
      this.stopTitleMusic();
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (this.stopTimeout !== null) {
      window.clearTimeout(this.stopTimeout);
      this.stopTimeout = null;
    }

    if (this.musicRunning && this.musicMaster) {
      const now = ctx.currentTime;
      this.musicMaster.gain.cancelScheduledValues(now);
      this.musicMaster.gain.setValueAtTime(this.musicMaster.gain.value, now);
      this.musicMaster.gain.linearRampToValueAtTime(0.42, now + 1.2);
      return ctx.state === 'running';
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.42, ctx.currentTime + 1.8);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.62;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.52;

    const reverb = this.getReverb(ctx);
    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 1850;

    dryGain.connect(master);
    wetGain.connect(reverb);
    reverb.connect(wetFilter);
    wetFilter.connect(master);
    master.connect(ctx.destination);

    this.musicMaster = master;
    this.musicRunning = true;
    this.stepIdx = 0;
    this.nextStepTime = ctx.currentTime + 0.08;

    // 8-bar progression in D minor / Dorian (each bar = 6 eighth-note steps of 0.58s => 3.48s/bar)
    // Frequencies in Hz
    const PROGRESSION = [
      { bass: 73.42, pad: [146.83, 220.0, 349.23], arp: [293.66, 440.0, 349.23, 329.63, 293.66, 440.0], flute: [587.33, 0, 523.25, 0, 440.0, 0] }, // Dm
      { bass: 116.54, pad: [116.54, 174.61, 293.66], arp: [233.08, 349.23, 293.66, 261.63, 233.08, 349.23], flute: [0, 0, 0, 466.16, 440.0, 0] }, // Bb
      { bass: 98.0, pad: [196.0, 293.66, 466.16], arp: [293.66, 392.0, 466.16, 440.0, 392.0, 293.66], flute: [392.0, 0, 440.0, 0, 0, 0] }, // Gm
      { bass: 110.0, pad: [110.0, 164.81, 277.18], arp: [220.0, 329.63, 293.66, 277.18, 220.0, 329.63], flute: [0, 0, 329.63, 0, 277.18, 0] }, // A (Picardy tension)
      { bass: 73.42, pad: [146.83, 220.0, 329.63], arp: [293.66, 329.63, 349.23, 440.0, 349.23, 329.63], flute: [440.0, 0, 0, 523.25, 0, 440.0] }, // Dm9
      { bass: 130.81, pad: [130.81, 196.0, 329.63], arp: [261.63, 392.0, 329.63, 293.66, 261.63, 392.0], flute: [0, 0, 392.0, 0, 349.23, 0] }, // C
      { bass: 116.54, pad: [116.54, 174.61, 261.63], arp: [233.08, 293.66, 349.23, 440.0, 349.23, 293.66], flute: [349.23, 0, 0, 329.63, 0, 0] }, // Bbmaj9
      { bass: 110.0, pad: [110.0, 164.81, 220.0], arp: [220.0, 293.66, 329.63, 277.18, 220.0, 0], flute: [293.66, 0, 277.18, 0, 0, 0] }, // Asus4 -> A
    ];

    const STEP_DUR = 0.58;

    const scheduleLute = (time: number, freq: number) => {
      if (!freq) return;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, time);
      filter.frequency.exponentialRampToValueAtTime(380, time + 1.35);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.11, time + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, time + 1.65);

      const g2 = ctx.createGain();
      g2.gain.value = 0.22;

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(dryGain);
      gain.connect(wetGain);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + 1.7);
      osc2.stop(time + 1.7);
    };

    const scheduleDroneAndPad = (time: number, bassFreq: number, padFreqs: number[]) => {
      const barDur = STEP_DUR * 6;

      // Deep bowed cello/bass fifth drone
      for (const ratio of [1, 1.498]) {
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassFreq * ratio, time);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(240, time);
        filt.frequency.linearRampToValueAtTime(340, time + barDur * 0.5);
        filt.frequency.linearRampToValueAtTime(210, time + barDur);

        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(ratio === 1 ? 0.085 : 0.038, time + 0.9);
        g.gain.setValueAtTime(ratio === 1 ? 0.085 : 0.038, time + barDur - 0.9);
        g.gain.linearRampToValueAtTime(0.0001, time + barDur + 0.15);

        osc.connect(filt);
        filt.connect(g);
        g.connect(dryGain);
        g.connect(wetGain);
        osc.start(time);
        osc.stop(time + barDur + 0.2);
      }

      // Warm dark cathedral string choir pad
      padFreqs.forEach((f, idx) => {
        for (const detune of [-4, 4]) {
          const osc = ctx.createOscillator();
          const filt = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(f, time);
          osc.detune.setValueAtTime(detune, time);

          filt.type = 'lowpass';
          filt.frequency.setValueAtTime(520, time);
          filt.frequency.linearRampToValueAtTime(780, time + barDur * 0.5);
          filt.frequency.linearRampToValueAtTime(480, time + barDur);

          const peak = idx === 0 ? 0.032 : 0.018;
          g.gain.setValueAtTime(0.0001, time);
          g.gain.linearRampToValueAtTime(peak, time + 1.2);
          g.gain.setValueAtTime(peak, time + barDur - 1.1);
          g.gain.linearRampToValueAtTime(0.0001, time + barDur + 0.25);

          osc.connect(filt);
          filt.connect(g);
          g.connect(dryGain);
          g.connect(wetGain);
          osc.start(time);
          osc.stop(time + barDur + 0.3);
        }
      });
    };

    const scheduleFlute = (time: number, freq: number) => {
      if (!freq) return;
      const dur = STEP_DUR * 2.2;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      lfo.type = 'sine';
      lfo.frequency.value = 4.6;
      lfoGain.gain.value = 3.2;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filt.type = 'lowpass';
      filt.frequency.value = 1400;

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.055, time + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0008, time + dur);

      osc.connect(filt);
      filt.connect(g);
      g.connect(dryGain);
      g.connect(wetGain);

      osc.start(time);
      lfo.start(time);
      osc.stop(time + dur + 0.05);
      lfo.stop(time + dur + 0.05);
    };

    const tick = () => {
      if (!this.musicRunning || !this.ctx || this.muted || !this.musicEnabled) return;
      if (this.ctx.state !== 'running') return;

      while (this.nextStepTime < this.ctx.currentTime + 0.35) {
        const barIdx = Math.floor(this.stepIdx / 6) % PROGRESSION.length;
        const beat = this.stepIdx % 6;
        const bar = PROGRESSION[barIdx];

        if (beat === 0) {
          scheduleDroneAndPad(this.nextStepTime, bar.bass, bar.pad);
        }
        scheduleLute(this.nextStepTime, bar.arp[beat]);
        if (bar.flute[beat]) {
          scheduleFlute(this.nextStepTime, bar.flute[beat]);
        }

        this.nextStepTime += STEP_DUR;
        this.stepIdx = (this.stepIdx + 1) % (PROGRESSION.length * 6);
      }
    };

    this.musicTimer = window.setInterval(tick, 180);
    tick();

    return ctx.state === 'running';
  }

  stopTitleMusic(immediate = false) {
    this.musicRunning = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.stopTimeout !== null) {
      window.clearTimeout(this.stopTimeout);
      this.stopTimeout = null;
    }

    const master = this.musicMaster;
    const ctx = this.ctx;
    if (!master || !ctx) {
      this.musicMaster = null;
      return;
    }

    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      if (immediate) {
        master.gain.setValueAtTime(0, now);
        master.disconnect();
        this.musicMaster = null;
      } else {
        master.gain.linearRampToValueAtTime(0.0001, now + 0.75);
        this.stopTimeout = window.setTimeout(() => {
          try {
            master.disconnect();
          } catch {
            // ignore
          }
          if (this.musicMaster === master) {
            this.musicMaster = null;
          }
        }, 820);
      }
    } catch {
      this.musicMaster = null;
    }
  }

  isTitleMusicPlaying(): boolean {
    return this.musicRunning && Boolean(this.ctx && this.ctx.state === 'running') && !this.muted && this.musicEnabled;
  }

  private playTone(freq: number, endFreq: number, duration: number, type: OscillatorType, volume = 0.08) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore audio context errors
    }
  }

  playSlash() {
    this.playTone(340, 110, 0.11, 'sawtooth', 0.06);
  }

  playSpell() {
    this.playTone(520, 880, 0.22, 'sine', 0.07);
    setTimeout(() => this.playTone(760, 420, 0.18, 'triangle', 0.05), 50);
  }

  playHit() {
    this.playTone(160, 55, 0.09, 'square', 0.06);
  }

  playCrit() {
    this.playTone(440, 920, 0.14, 'triangle', 0.09);
  }

  playLoot(isRare = false) {
    if (isRare) {
      this.playTone(587, 880, 0.16, 'sine', 0.09);
      setTimeout(() => this.playTone(880, 1174, 0.28, 'sine', 0.09), 110);
    } else {
      this.playTone(620, 900, 0.1, 'sine', 0.05);
    }
  }

  playLevelUp() {
    const notes = [440, 554, 659, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.22, 'triangle', 0.08), idx * 90);
    });
  }

  playCoin() {
    this.playTone(1200, 1650, 0.08, 'sine', 0.05);
  }

  playClick() {
    this.playTone(480, 320, 0.04, 'sine', 0.04);
  }

  playWarHorn() {
    this.playTone(130, 196, 0.55, 'sawtooth', 0.08);
  }
}

export const soundFX = new SoundManager();
