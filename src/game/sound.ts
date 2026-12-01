class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      const saved = localStorage.getItem('brick_breaker_muted');
      if (saved === 'true') {
        this.muted = true;
      }
    } catch {
      // Ignore storage access failures
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem('brick_breaker_muted', String(muted));
    } catch {
      // Ignore storage errors
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.08,
    endFreq?: number,
    delay: number = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFreq),
        startTime + duration,
      );
    }

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  public playPaddleHit(): void {
    this.playTone(320, 0.075, 'triangle', 0.09, 440);
  }

  public playWallHit(): void {
    this.playTone(220, 0.05, 'sine', 0.05, 190);
  }

  public playBrickHit(remainingHp: number): void {
    if (remainingHp <= 0) {
      this.playTone(520, 0.09, 'triangle', 0.09, 760);
    } else {
      // Armored metallic clink
      this.playTone(340, 0.07, 'square', 0.045, 260);
    }
  }

  public playPowerUp(): void {
    this.playTone(480, 0.09, 'sine', 0.08, 640, 0);
    this.playTone(680, 0.11, 'sine', 0.08, 920, 0.07);
  }

  public playBombExplode(): void {
    this.playTone(150, 0.14, 'sawtooth', 0.08, 48, 0);
    this.playTone(95, 0.22, 'square', 0.05, 36, 0.03);
  }

  public playConfetti(): void {
    this.playTone(587.33, 0.08, 'triangle', 0.07, 740, 0);
    this.playTone(880, 0.11, 'sine', 0.07, 1046.5, 0.06);
  }

  public playRainbow(): void {
    const notes = [523.25, 587.33, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.15, 'sine', 0.07, undefined, idx * 0.055);
    });
  }

  public playLifeLost(): void {
    this.playTone(300, 0.16, 'sawtooth', 0.06, 150, 0);
    this.playTone(180, 0.22, 'sawtooth', 0.06, 95, 0.14);
  }

  public playLevelWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.14, 'triangle', 0.08, undefined, idx * 0.085);
    });
  }

  public playGameWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.2, 'triangle', 0.09, undefined, idx * 0.09);
    });
  }

  public playGameOver(): void {
    const notes = [330, 293.66, 261.63, 196];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'triangle', 0.075, undefined, idx * 0.11);
    });
  }
}

export const sound = new SoundSynthesizer();
