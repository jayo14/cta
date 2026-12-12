/** Small Web Audio wrapper: one-shots, an engine loop with pitch, a synthesized horn, and ambience. */
export class Audio {
  ctx: AudioContext;
  master: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private engine?: { src: AudioBufferSourceNode; gain: GainNode; name: string };
  private hornOsc?: { o1: OscillatorNode; o2: OscillatorNode; g: GainNode };
  private ambience?: AudioBufferSourceNode;

  constructor() {
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(this.ctx.destination);
    const resume = () => this.ctx.state !== 'running' && this.ctx.resume();
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
  }

  async load(names: string[]) {
    await Promise.all(names.map(async (n) => {
      try {
        const r = await fetch(`/assets/audio/${n}.ogg`);
        const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
        this.buffers.set(n, buf);
      } catch { /* missing or unsupported codec: stay silent */ }
    }));
  }

  play(name: string, volume = 1, rate = 1) {
    const b = this.buffers.get(name); if (!b || this.ctx.state !== 'running') return;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = volume;
    s.connect(g).connect(this.master); s.start();
  }

  /** Start/stop/update the player's engine sound. rpm01 in [0,1]. */
  setEngine(name: string | null, rpm01 = 0, load = 0) {
    if (!name) { if (this.engine) { this.engine.src.stop(); this.engine = undefined; } return; }
    if (this.engine && this.engine.name !== name) { this.engine.src.stop(); this.engine = undefined; }
    if (!this.engine) {
      const b = this.buffers.get(name); if (!b) return;
      const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true;
      const gain = this.ctx.createGain(); gain.gain.value = 0;
      src.connect(gain).connect(this.master); src.start();
      this.engine = { src, gain, name };
    }
    this.engine.src.playbackRate.setTargetAtTime(0.7 + rpm01 * 1.4, this.ctx.currentTime, 0.05);
    this.engine.gain.gain.setTargetAtTime(0.25 + load * 0.25, this.ctx.currentTime, 0.1);
  }

  horn(on: boolean, high = false) {
    if (on && !this.hornOsc) {
      const g = this.ctx.createGain(); g.gain.value = 0.12;
      const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
      o1.type = o2.type = 'square';
      o1.frequency.value = high ? 520 : 400; o2.frequency.value = high ? 650 : 500;
      o1.connect(g); o2.connect(g); g.connect(this.master); o1.start(); o2.start();
      this.hornOsc = { o1, o2, g };
    } else if (!on && this.hornOsc) {
      this.hornOsc.o1.stop(); this.hornOsc.o2.stop(); this.hornOsc = undefined;
    }
  }

  startAmbience() {
    const b = this.buffers.get('ambience'); if (!b || this.ambience) return;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0.25;
    s.connect(g).connect(this.master); s.start();
    this.ambience = s;
  }
}
