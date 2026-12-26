import type { Audio } from './Audio';

/**
 * Campus soundscape, synthesized with Web Audio (no extra assets): the looped ambience bed by day,
 * birdsong by day, crickets at night, a crowd murmur that follows how many people are near, and the
 * hum of diesel generators near generator houses, panned by direction. Everything goes to the
 * ambience bus, so its volume slider and the pause duck apply.
 */

/** 0 at night, 1 in full day, with ~1 h ramps around 6:00 and 18:30. */
export function dayAmount(hour: number) {
  const up = Math.min(1, Math.max(0, hour - 5.5)), down = Math.min(1, Math.max(0, 19 - hour));
  return Math.min(up, down);
}

export interface MixInput { hour: number; crowd: number; genDist: number; /** in a hall full of people, 0..1 each; nothing of the outside is heard */ inside?: { claps: number; murmur: number } | null }
export interface Mix { bed: number; birds: number; crickets: number; crowd: number; generator: number; claps: number }

/** Target gains for each layer (pure, so it can be tested). */
export function soundscapeMix({ hour, crowd, genDist, inside }: MixInput): Mix {
  if (inside) return { bed: 0, birds: 0, crickets: 0, generator: 0, crowd: inside.murmur * 0.3 * (1 - 0.7 * inside.claps), claps: inside.claps * 0.8 };
  const day = dayAmount(hour);
  return {
    bed: 0.12 + 0.18 * day,
    birds: day * (hour < 9.5 ? 1 : 0.45), // dawn chorus, quieter later
    crickets: (1 - day) * 0.55,
    crowd: Math.min(1, crowd / 12) * 0.5,
    // inverse-distance falloff, inaudible beyond ~45 m
    generator: genDist > 45 ? 0 : Math.min(1, 4 / Math.max(genDist, 4)) * (1 - genDist / 45) * 0.6,
    claps: 0,
  };
}

/**
 * A hall clapping, as a loop whose end runs into its start. Every pair of hands is a burst of noise through one resonance,
 * the hollow between the palms, and keeps a pace of its own (Peltola, Erkut, Cook and Välimäki, "Synthesis of Hand Clapping Sounds", 2007).
 */
export function applause(rate: number, seconds: number, hands: number, rnd: () => number = Math.random): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.floor(rate * seconds), L = new Float32Array(n), R = new Float32Array(n), len = Math.floor(rate * 0.03), clap = new Float32Array(len);
  for (let h = 0; h < hands; h++) {
    const near = rnd() ** 3, f = 650 + 1900 * rnd(), q = 1.2 + 1.6 * rnd(), pole = Math.exp((-Math.PI * f) / (q * rate)), a = 2 * pole * Math.cos((2 * Math.PI * f) / rate), b = pole * pole;
    const beats = Math.round(seconds * (3 + 1.8 * rnd())), from = rnd(), pan = rnd(), gl = Math.cos((pan * Math.PI) / 2), gr = Math.sin((pan * Math.PI) / 2);
    for (let k = 0; k < beats; k++) {
      let y1 = 0, y2 = 0, peak = 1e-6; const loud = (0.1 + 0.9 * near) * (0.6 + 0.4 * rnd());
      for (let i = 0; i < len; i++) { const y = (rnd() * 2 - 1) * Math.exp(-i / (rate * 0.0025)) + a * y1 - b * y2; y2 = y1; y1 = y; clap[i] = y; peak = Math.max(peak, Math.abs(y)); }
      const at = Math.floor((((from + k + (rnd() - 0.5) * 0.22) / beats) * n + n) % n), g = loud / peak;
      for (let i = 0; i < len; i++) { const j = (at + i) % n; L[j] += clap[i] * g * gl; R[j] += clap[i] * g * gr; }
    }
  }
  let top = 1e-6; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < n; i++) { L[i] /= top; R[i] /= top; }
  return [L, R];
}

function noiseBuffer(ctx: AudioContext, seconds: number, brown = false) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}

export class Soundscape {
  private ctx: AudioContext;
  private out: GainNode;
  private crickets: GainNode;
  private crowd: GainNode;
  private claps: GainNode;
  private clapping = false;
  /** set while the player is in the convocation hall */
  inside: { claps: number; murmur: number } | null = null;
  private gen: GainNode;
  private genPan: StereoPannerNode;
  private nextBird = 0;
  private birdLevel = 0;
  started = false;
  /** last applied mix, for the dev overlay and tests */
  mix: Mix = { bed: 0, birds: 0, crickets: 0, crowd: 0, generator: 0, claps: 0 };

  constructor(private audio: Audio) {
    this.ctx = audio.ctx;
    this.out = this.ctx.createGain();
    this.out.connect(audio.bus.ambience);
    this.crickets = this.ctx.createGain(); this.crickets.gain.value = 0;
    this.crowd = this.ctx.createGain(); this.crowd.gain.value = 0;
    this.gen = this.ctx.createGain(); this.gen.gain.value = 0;
    this.genPan = this.ctx.createStereoPanner();
    this.claps = this.ctx.createGain(); this.claps.gain.value = 0; this.claps.connect(this.out);
    this.crickets.connect(this.out); this.crowd.connect(this.out); this.gen.connect(this.genPan).connect(this.out);
  }

  start() {
    if (this.started) return;
    this.started = true;
    const c = this.ctx;
    // crickets: a 4.6 kHz tone gated by a fast square pulse, with a slow swell
    const tone = c.createOscillator(); tone.frequency.value = 4600;
    const gate = c.createGain(); gate.gain.value = 0;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 28;
    const lfoAmt = c.createGain(); lfoAmt.gain.value = 0.5;
    lfo.connect(lfoAmt).connect(gate.gain);
    const swell = c.createOscillator(); swell.frequency.value = 0.7;
    const swellAmt = c.createGain(); swellAmt.gain.value = 0.25;
    const g2 = c.createGain(); g2.gain.value = 0.06;
    swell.connect(swellAmt).connect(g2.gain);
    tone.connect(gate).connect(g2).connect(this.crickets);
    tone.start(); lfo.start(); swell.start();
    // crowd: pink-ish noise through a voice-band filter, slowly modulated so it breathes
    const cn = c.createBufferSource(); cn.buffer = noiseBuffer(c, 4); cn.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.9;
    const bp2 = c.createBiquadFilter(); bp2.type = 'lowpass'; bp2.frequency.value = 1400;
    const cg = c.createGain(); cg.gain.value = 0.22;
    const wob = c.createOscillator(); wob.frequency.value = 0.31; const wobAmt = c.createGain(); wobAmt.gain.value = 0.08;
    wob.connect(wobAmt).connect(cg.gain);
    cn.connect(bp).connect(bp2).connect(cg).connect(this.crowd); cn.start(); wob.start();
    // generator: 100 Hz sawtooth (a diesel at 3000 rpm), low-passed, plus rumble noise
    const saw = c.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 100;
    const saw2 = c.createOscillator(); saw2.type = 'square'; saw2.frequency.value = 50.4;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const sg = c.createGain(); sg.gain.value = 0.12;
    const rn = c.createBufferSource(); rn.buffer = noiseBuffer(c, 3, true); rn.loop = true;
    const rg = c.createGain(); rg.gain.value = 0.25;
    saw.connect(lp); saw2.connect(lp); lp.connect(sg).connect(this.gen); rn.connect(rg).connect(this.gen);
    saw.start(); saw2.start(); rn.start();
  }

  /** The applause loop is made the first time somebody needs it, with a hall's echo on it. */
  private startClaps() {
    this.clapping = true; const c = this.ctx, [l, r] = applause(c.sampleRate, 4.5, 170), buf = c.createBuffer(2, l.length, c.sampleRate); buf.copyToChannel(l, 0); buf.copyToChannel(r, 1);
    const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
    const n = Math.floor(c.sampleRate * 1.1), ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / n); }
    const room = c.createConvolver(); room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.5; const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200;
    s.connect(soft); soft.connect(this.claps); soft.connect(room).connect(wet).connect(this.claps); s.start();
  }

  private chirp(pan: number, level: number) {
    const c = this.ctx, t = c.currentTime;
    const notes = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800;
    const p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.out);
    for (let i = 0; i < notes; i++) {
      const t0 = t + i * (0.09 + Math.random() * 0.05);
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.25), t0);
      o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.4), t0 + 0.06);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.05 * level, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      o.connect(g).connect(p); o.start(t0); o.stop(t0 + 0.1);
    }
  }

  /**
   * @param camYaw camera heading (radians, three.js Y rotation) so the generator pans the right way
   * @param nearestGen relative position (dx, dz) of the nearest generator, or null
   */
  update(dt: number, hour: number, crowd: number, nearestGen: [number, number] | null, camYaw: number) {
    if (!this.started || this.ctx.state !== 'running') return;
    const genDist = nearestGen ? Math.hypot(nearestGen[0], nearestGen[1]) : Infinity;
    const m = soundscapeMix({ hour, crowd, genDist, inside: this.inside });
    if (this.inside && !this.clapping) this.startClaps();
    this.mix = m;
    const t = this.ctx.currentTime;
    this.audio.ambienceGain?.gain.setTargetAtTime(m.bed, t, 1.5);
    this.crickets.gain.setTargetAtTime(m.crickets, t, 1.5);
    this.crowd.gain.setTargetAtTime(m.crowd, t, 0.6);
    this.claps.gain.setTargetAtTime(m.claps, t, m.claps > this.claps.gain.value ? 0.3 : 0.9); // it swells quickly and dies away slowly
    this.gen.gain.setTargetAtTime(m.generator, t, 0.3);
    if (nearestGen) {
      // camera looks down -Z rotated by yaw; right vector = (cos yaw, -sin yaw)
      const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      this.genPan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, (nearestGen[0] * rx + nearestGen[1] * rz) / Math.max(genDist, 1))), t, 0.1);
    }
    this.birdLevel = m.birds;
    this.nextBird -= dt;
    if (this.nextBird <= 0) {
      this.nextBird = 0.6 + Math.random() * 3.5;
      if (Math.random() < this.birdLevel) this.chirp(Math.random() * 1.6 - 0.8, 0.5 + Math.random() * 0.5);
    }
  }
}
