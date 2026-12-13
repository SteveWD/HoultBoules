/** Synthesised sound effects (no audio assets). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private rollGain!: GainNode;
  private noise!: AudioBuffer;
  private lastClack = 0;

  init(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1400;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    src.connect(bp).connect(lp).connect(this.rollGain).connect(this.master);
    src.start();
  }

  private env(g: GainNode, peak: number, decay: number): void {
    const t = this.ctx!.currentTime;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  }

  private tone(freq: number, peak: number, decay: number, type: OscillatorType = 'sine', delay = 0): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.connect(g).connect(this.master);
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  private burst(type: BiquadFilterType, freq: number, peak: number, decay: number): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    s.connect(f).connect(g).connect(this.master);
    this.env(g, peak, decay);
    s.start(ctx.currentTime, Math.random() * 0.5);
    s.stop(ctx.currentTime + decay + 0.05);
  }

  clack(impact: number, wooden: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastClack < 0.03) return;
    this.lastClack = now;
    const i = Math.min(1, Math.max(0.12, impact / 3));
    if (wooden) {
      this.tone(900 + Math.random() * 200, i * 0.4, 0.06, 'triangle');
    } else {
      this.tone(2500 + Math.random() * 500, i * 0.45, 0.12);
      this.tone(3900 + Math.random() * 400, i * 0.25, 0.07);
    }
    this.burst('highpass', 3000, i * 0.25, 0.03);
  }

  thud(i: number): void {
    if (!this.ctx) return;
    this.burst('lowpass', 380, Math.min(0.9, i), 0.18);
    this.tone(85, Math.min(0.5, i * 0.6), 0.15);
  }

  swoosh(): void {
    if (!this.ctx) return;
    this.burst('bandpass', 1200, 0.15, 0.25);
    // Sleigh-bell shimmer
    for (let k = 0; k < 5; k++) this.tone(5200 + Math.random() * 1800, 0.05, 0.12, 'triangle', k * 0.04);
  }

  setRoll(v: number): void {
    if (!this.ctx) return;
    this.rollGain.gain.setTargetAtTime(Math.min(0.4, v * 0.08), this.ctx.currentTime, 0.05);
  }

  chime(win: boolean): void {
    if (!this.ctx) return;
    // Win: "Jingle bells, jingle bells" motif (E E E, E E E, E G C D E)
    const E = 659, G = 784, C = 523, D = 587;
    const seq: [number, number][] = win
      ? [[E, 0], [E, 0.14], [E, 0.28], [E, 0.56], [E, 0.7], [E, 0.84], [E, 1.12], [G, 1.26], [C, 1.4], [D, 1.54], [E, 1.68]]
      : [[440, 0], [370, 0.15], [311, 0.3]];
    for (const [f, t] of seq) this.tone(f, 0.22, 0.35, 'triangle', t);
  }

  click(): void {
    if (!this.ctx) return;
    this.tone(1400, 0.1, 0.04, 'triangle');
  }
}

export function haptic(pattern: number | number[]): void {
  if ('vibrate' in navigator) navigator.vibrate(pattern);
}
