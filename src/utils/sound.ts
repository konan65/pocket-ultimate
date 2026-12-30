class SoundManager {
  private ctx: AudioContext | null = null;
  private _muted = false;

  get muted(): boolean {
    return this._muted;
  }

  setMuted(value: boolean): void {
    this._muted = value;
  }

  private getContext(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    freqEnd?: number,
  ): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore Web Audio errors when blocked
    }
  }

  cardPlay(): void {
    this.tone(240, 0.07, 'triangle', 0.09, 0, 140);
    this.tone(520, 0.04, 'sine', 0.04, 0.01, 320);
  }

  /** Bounces that get further apart until the die stops; a rising note when a goal is at stake. */
  diceRoll(ms = 1200, goal = false): void {
    const end = ms / 1000;
    let gap = 0.07;
    for (let t = 0, i = 0; t < end - 0.12; t += gap, gap *= 1.16, i += 1) {
      this.tone(290 + ((i * 97) % 180), 0.05, 'square', 0.035, t, 210 + ((i * 53) % 90));
    }
    this.tone(170, 0.12, 'triangle', 0.1, end - 0.06, 80);
    if (goal) this.tone(130, end - 0.1, 'triangle', 0.05, 0, 420);
  }

  success(): void {
    this.tone(523.25, 0.12, 'triangle', 0.08, 0);
    this.tone(659.25, 0.16, 'triangle', 0.09, 0.08);
  }

  turnover(): void {
    this.tone(360, 0.14, 'sawtooth', 0.05, 0, 180);
    this.tone(220, 0.2, 'triangle', 0.07, 0.1, 130);
  }

  score(): void {
    this.tone(523.25, 0.11, 'triangle', 0.09, 0);
    this.tone(659.25, 0.11, 'triangle', 0.09, 0.09);
    this.tone(783.99, 0.14, 'triangle', 0.1, 0.18);
    this.tone(1046.5, 0.28, 'triangle', 0.11, 0.28);
  }
}

export const soundEffects = new SoundManager();
