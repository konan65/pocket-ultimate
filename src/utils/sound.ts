/** Under the other sounds of the game */
const SONG_VOLUME = 0.3;
const SONG_FADE = 1.2;

class SoundManager {
  private song: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private readonly songs = new Map<string, Promise<AudioBuffer>>();
  private ctx: AudioContext | null = null;
  private _muted = false;
  /** Notes of the celebration on screen, to cut them if it is skipped */
  private goalNotes: OscillatorNode[] | null = null;

  get muted(): boolean {
    return this._muted;
  }

  setMuted(value: boolean): void {
    this._muted = value;
    if (this.song) this.song.gain.gain.value = value ? 0 : SONG_VOLUME;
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
      this.goalNotes?.push(osc);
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

  /** The disc of a pull: a long whoosh, then it touches the ground. */
  pullFlight(ms: number): void {
    const end = ms / 1000;
    this.tone(260, end * 0.5, 'sine', 0.07, 0, 620);
    this.tone(620, end * 0.5, 'sine', 0.07, end * 0.5, 240);
    this.tone(120, 0.14, 'triangle', 0.11, end, 60);
  }

  success(): void {
    this.tone(523.25, 0.12, 'triangle', 0.08, 0);
    this.tone(659.25, 0.16, 'triangle', 0.09, 0.08);
  }

  turnover(): void {
    this.tone(360, 0.14, 'sawtooth', 0.05, 0, 180);
    this.tone(220, 0.2, 'triangle', 0.07, 0.1, 130);
  }

  /** Arcade soundtrack of a celebration, `from` milliseconds into it. Returns how to stop it. */
  goal(scene: 'tuffo' | 'faccia' | 'tabellone' | 'spike' | 'sapuc', from = 0): () => void {
    const notes: OscillatorNode[] = [];
    this.goalNotes = notes;
    const beep = (f: number, at: number, len: number, type: OscillatorType = 'square', volume = 0.05, to?: number) => {
      const delay = at - from / 1000;
      if (delay >= 0) this.tone(f, len, type, volume, delay, to);
    };
    const tune = (list: number[], at: number, step: number) =>
      list.forEach((f, i) => f && beep(f, at + i * step, step * 1.5));
    if (scene === 'tuffo') {
      for (let i = 0; i < 11; i += 1) beep(i % 2 ? 140 : 180, i * 0.09, 0.04);
      beep(300, 1, 0.4, 'square', 0.05, 900);
      beep(120, 1.55, 0.3, 'sawtooth', 0.07, 40);
      tune([523, 659, 784, 1047, 784, 1047], from ? from / 1000 : 1.65, 0.1);
    } else if (scene === 'sapuc') {
      for (let i = 0; i < 14; i += 1) beep(300 + i * 70, i * 0.08, 0.06, 'triangle', 0.06);
      beep(110, 1.15, 0.5, 'sawtooth', 0.1, 40);
      for (let i = 0; i < 8; i += 1) beep([1568, 2093, 2637, 3136][i % 4], 1.25 + i * 0.06, 0.12, 'sine', 0.035);
      tune([523, 659, 784, 1047, 0, 784, 1047, 1319], from ? from / 1000 : 1.75, 0.11);
    } else if (scene === 'faccia') {
      beep(200, 0.1, 0.95, 'square', 0.04, 1200);
      beep(90, 1.05, 0.3, 'sawtooth', 0.05, 50);
      for (let i = 0; i < 18; i += 1) beep(880, 1.6 + i * 0.04, 0.03, 'square', 0.02);
      tune([784, 988, 1175], 2.4, 0.12);
    } else if (scene === 'tabellone') {
      for (let i = 0; i < 11; i += 1) beep(420, i * 0.08, 0.03, 'square', 0.025);
      for (let i = 0; i < 3; i += 1) beep(220, 0.95 + i * 0.33, 0.2, 'sawtooth', 0.06);
      for (let i = 0; i < 6; i += 1) beep(700, 2.1 + i * 0.06, 0.03);
      beep(1047, 2.5, 0.35);
    } else {
      beep(200, 0.2, 0.5, 'square', 0.05, 700);
      beep(160, 0.93, 0.5, 'sawtooth', 0.11, 35);
      tune([392, 523, 659, 784, 0, 659, 784], from ? from / 1000 : 1.2, 0.1);
    }
    this.goalNotes = null;
    return () => {
      for (const note of notes) {
        try {
          note.stop();
        } catch {
          // Already over
        }
      }
    };
  }

  /**
   * Plays a song from its first note, over and over. Returns how to end it: it goes on for
   * `tail` seconds and then fades out.
   */
  playSong(url: string): (tail: number) => void {
    let ended = false;
    let started: typeof this.song = null;
    const start = async () => {
      const ctx = this.getContext();
      if (!ctx) return;
      let loading = this.songs.get(url);
      if (!loading) {
        loading = fetch(url)
          .then((res) => res.arrayBuffer())
          .then((data) => ctx.decodeAudioData(data));
        loading.catch(() => this.songs.delete(url));
        this.songs.set(url, loading);
      }
      const buffer = await loading;
      if (ended) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = this._muted ? 0 : SONG_VOLUME;
      source.connect(gain).connect(ctx.destination);
      source.start();
      started = { source, gain };
      this.song = started;
    };
    start().catch(() => {
      // No music: the match goes on
    });
    return (tail) => {
      ended = true;
      if (!started || !this.ctx) return;
      const { source, gain } = started;
      const from = this.ctx.currentTime + tail;
      gain.gain.setValueAtTime(gain.gain.value, from);
      gain.gain.linearRampToValueAtTime(0, from + SONG_FADE);
      source.stop(from + SONG_FADE);
      source.onended = () => {
        if (this.song?.source === source) this.song = null;
      };
    };
  }

  score(): void {
    this.tone(523.25, 0.11, 'triangle', 0.09, 0);
    this.tone(659.25, 0.11, 'triangle', 0.09, 0.09);
    this.tone(783.99, 0.14, 'triangle', 0.1, 0.18);
    this.tone(1046.5, 0.28, 'triangle', 0.11, 0.28);
  }
}

export const soundEffects = new SoundManager();
