class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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
