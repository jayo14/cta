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

export interface MixInput {
  hour: number; crowd: number; genDist: number;
  /** in a hall full of people, 0..1 each; nothing of the outside is heard */
  inside?: { claps: number; murmur: number } | null;
  /** the weather, 0..1 each (gameplay/Weather.ts) */
  rain?: number; wind?: number; wet?: number;
  /** how much of a roof is overhead: 1 in a room, less in a vehicle */
  roof?: number;
}
export interface Mix { bed: number; birds: number; crickets: number; crowd: number; generator: number; claps: number; /** rain: the hiss of all of it, single drops near by, and drumming on the roof */ wash: number; drops: number; zinc: number; wind: number; frogs: number }

/** Target gains for each layer (pure, so it can be tested). */
export function soundscapeMix({ hour, crowd, genDist, inside, rain = 0, wind = 0, wet = 0, roof = 0 }: MixInput): Mix {
  const none = { wash: 0, drops: 0, zinc: 0, wind: 0, frogs: 0 };
  if (inside) return { ...none, bed: 0, birds: 0, crickets: 0, generator: 0, crowd: inside.murmur * 0.3 * (1 - 0.7 * inside.claps), claps: inside.claps * 0.8 };
  const day = dayAmount(hour), dry = Math.max(0, 1 - rain * 3);
  return {
    wash: rain ** 0.75 * (1 - 0.55 * roof), drops: Math.min(1, rain * 2.2) * (1 - roof) * 0.8, zinc: rain ** 0.7 * roof, wind: Math.max(0, wind - 0.25) ** 1.4 * (1 - 0.5 * roof),
    frogs: (1 - day) * Math.max(0, wet - rain * 2.5) * (1 - 0.6 * roof), // the first dry hour after rain at night belongs to them
    bed: (0.12 + 0.18 * day) * (0.35 + 0.65 * dry),
    birds: day * (hour < 9.5 ? 1 : 0.45) * dry, // dawn chorus, quieter later
    crickets: (1 - day) * 0.55 * dry,
    crowd: Math.min(1, crowd / 12) * 0.5 * (0.4 + 0.6 * dry),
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

/**
 * Rain as a loop whose end runs into its start, made of single drops: on the ground each is a short falling
 * blip, on a zinc roof each makes the sheet ring for a moment.
 */
export function patter(rate: number, seconds: number, perSecond: number, zinc: boolean, rnd: () => number = Math.random): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.floor(rate * seconds), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < perSecond * seconds; k++) {
    const at = Math.floor(rnd() * n), loud = 0.05 + 0.95 * rnd() ** (zinc ? 3 : 5), pan = rnd(), gl = loud * Math.cos((pan * Math.PI) / 2), gr = loud * Math.sin((pan * Math.PI) / 2);
    const f = zinc ? 420 + 3300 * rnd() ** 1.7 : 1700 + 4600 * rnd(), ring = zinc ? 0.007 + 0.02 * rnd() : 0.0022 + 0.003 * rnd(), len = Math.floor(rate * ring * 5); let phase = rnd() * 6.28;
    for (let i = 0; i < len; i++) {
      const t = i / rate, bend = zinc ? 1 : 1 - 0.45 * (i / len); phase += (2 * Math.PI * f * bend) / rate;
      const y = (Math.sin(phase) + (zinc ? 0.6 * Math.sin(phase * 2.76) + (i < rate * 0.0015 ? (rnd() * 2 - 1) * 1.6 : 0) : 0)) * Math.exp(-t / ring) * Math.min(1, i / (rate * 0.0004)), j = (at + i) % n;
      L[j] += y * gl; R[j] += y * gr;
    }
  }
  let top = 1e-6; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < n; i++) { L[i] /= top; R[i] /= top; }
  return [L, R];
}

const SOUND = 343;
/**
 * Thunder as the lightning itself makes it: every piece of the channel cracks at the same moment with a short
 * N-shaped wave, and each crack arrives when its own distance lets it. Pieces that lie equally far away come in
 * together as a clap; a channel that leads away rolls on for as long as it is deep. (The model is Ribner and
 * Roy's of 1982, as J. Dunkin sets it out in "Digital Simulation of Thunder from Three-Dimensional Lightning".)
 * Air swallows the high notes on the way, so far thunder only rumbles.
 *
 * `at` holds x, y, z of the channel's points in turn, in metres from the listener. `wait` is seconds from flash to sound.
 */
export function thunder(rate: number, channels: { at: ArrayLike<number>; power: number }[], rnd: () => number = Math.random): { wait: number; near: number; sound: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] } {
  let near = Infinity, deep = 0;
  for (const { at } of channels) for (let i = 0; i < at.length; i += 3) { const d = Math.hypot(at[i], at[i + 1], at[i + 2]); near = Math.min(near, d); deep = Math.max(deep, d); }
  const n = Math.floor(rate * Math.min(16, (deep - near) / SOUND + 3)), out: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)];
  for (const { at, power } of channels) for (let i = 3; i < at.length; i += 3) {
    const dx = at[i] - at[i - 3], dy = at[i + 1] - at[i - 2], dz = at[i + 2] - at[i - 1], len = Math.hypot(dx, dy, dz) || 1, x = at[i] - dx / 2, y = at[i + 1] - dy / 2, z = at[i + 2] - dz / 2, d = Math.hypot(x, y, z) || 1;
    // a piece seen from its side is heard whole; one that points at the listener smears out and fades
    const along = Math.abs(dx * x + dy * y + dz * z) / (len * d), amp = (power * len * (1 - 0.85 * along) * (0.5 + rnd())) / d, T = Math.floor(rate * (0.003 + 0.004 * power + 0.0025 * rnd()) * (1 + d / 4000));
    const from = Math.floor(((d - near) / SOUND + 0.02) * rate), pan = 0.5 + 0.42 * (x / d), gl = amp * Math.cos((pan * Math.PI) / 2), gr = amp * Math.sin((pan * Math.PI) / 2);
    for (let k = 0; k < T && from + k < n; k++) { const p = 1 - (2 * k) / T; out[0][from + k] += p * gl; out[1][from + k] += p * gr; }
  }
  const a = Math.exp((-2 * Math.PI * (380 + 9000 * Math.exp(-near / 750))) / rate), b = Math.exp((-2 * Math.PI * 150) / rate), c = Math.exp((-2 * Math.PI * 42) / rate), e = Math.exp((-2 * Math.PI * 420) / rate); let top = 1e-9;
  // hills and houses send it back a few times, duller every time
  const echo = [0.31, 0.57, 0.94, 1.42].map((s, i) => [Math.floor(s * (0.85 + 0.3 * rnd()) * rate), 0.34 * 0.72 ** i] as const);
  for (const ch of out) {
    let l1 = 0, l2 = 0, low = 0, e1 = 0, sub = 0, sub2 = 0; const dry = ch.slice();
    for (let i = 0; i < n; i++) {
      let back = 0; for (const [s, g] of echo) if (i >= s) back += dry[i - s] * g;
      l1 += (1 - a) * (dry[i] - l1); l2 += (1 - a) * (l1 - l2); e1 += (1 - e) * (back - e1); low += (1 - b) * (dry[i] + back - low);
      // what no loudspeaker can play is taken out, or it would push the rest down
      let y = l2 + e1 + low * 1.5; sub += (1 - c) * (y - sub); y -= sub; sub2 += (1 - c) * (y - sub2); y -= sub2;
      ch[i] = y * Math.min(1, (n - i) / (rate * 1.2)); top = Math.max(top, Math.abs(ch[i]));
    }
  }
  // the claps stand far above the rolling in the raw sum; ears and loudspeakers hear them closer together
  for (const ch of out) for (let i = 0; i < n; i++) { const v = ch[i] / top; ch[i] = Math.sign(v) * Math.abs(v) ** 0.72; }
  return { wait: Math.max(0, near / SOUND - 0.02), near, sound: out };
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number, brown = false) {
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
  mix: Mix = { bed: 0, birds: 0, crickets: 0, crowd: 0, generator: 0, claps: 0, wash: 0, drops: 0, zinc: 0, wind: 0, frogs: 0 };
  /** what the weather is doing and how much roof is overhead; the game keeps it up to date */
  weather = { rain: 0, wind: 0, wet: 0, roof: 0 };
  private rain: { wash: GainNode; tone: BiquadFilterNode; drops: GainNode; zinc: GainNode; dull: BiquadFilterNode; wind: GainNode; howl: BiquadFilterNode } | null = null;
  private gust = 0.5;
  private nextFrog = 0;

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

  /** Rain and wind, made the first time either is heard. All loops, all run all the time after that; only their loudness moves. */
  private startWeather() {
    const c = this.ctx, gain = (to: AudioNode) => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
    const loop = (l: Float32Array<ArrayBuffer>, r: Float32Array<ArrayBuffer>, rate: number, to: AudioNode) => { const b = c.createBuffer(2, l.length, rate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(); };
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    // the hiss: noise that falls off towards the top, a little different in each ear, duller when it is far off or behind a wall
    const wash = gain(this.out), tone = filter('lowpass', 5000, 0.4), body = filter('highshelf', 1500); body.gain.value = -7; tone.connect(body).connect(wash);
    const hiss = [0, 1].map(() => { const d = new Float32Array(c.sampleRate * 5); let p = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = p * 0.86 + w * 0.14; d[i] = p * 0.75 + w * 0.12; } return d; }); loop(hiss[0], hiss[1], c.sampleRate, tone);
    const drops = gain(this.out), dull = filter('lowpass', 7000), zinc = gain(dull); dull.connect(this.out);
    loop(...patter(22050, 6.3, 190, false), 22050, drops); loop(...patter(22050, 5.7, 420, true), 22050, zinc);
    // wind: a band of noise that wanders up and down with the gusts
    const wind = gain(this.out), howl = filter('bandpass', 420, 0.8), air = c.createBufferSource(); air.buffer = noiseBuffer(c, 7, true); air.loop = true; air.connect(howl).connect(wind); air.start();
    this.rain = { wash, tone, drops, zinc, dull, wind, howl };
  }

  /** The thunder of one strike: the channel's points as seen from the listener. It comes when sound has had time to arrive. */
  thunder(channels: { at: ArrayLike<number>; power: number }[]) {
    if (!this.started || this.ctx.state !== 'running' || this.inside) return;
    const c = this.ctx, { wait, near, sound } = thunder(22050, channels), b = c.createBuffer(2, sound[0].length, 22050); b.copyToChannel(sound[0], 0); b.copyToChannel(sound[1], 1);
    const s = c.createBufferSource(), g = c.createGain(), wall = c.createBiquadFilter(); s.buffer = b; wall.type = 'lowpass'; wall.frequency.value = 7000 - 6300 * this.weather.roof;
    g.gain.value = Math.min(1, 620 / near) ** 0.8 * (1 - 0.4 * this.weather.roof); s.connect(wall).connect(g).connect(this.out); s.start(c.currentTime + wait);
  }

  /** A toad in the wet grass: a short run of pulses through one low note. */
  private croak(pan: number, level: number) {
    const c = this.ctx, t = c.currentTime + Math.random() * 0.3, f = 420 + Math.random() * 900, pulses = 5 + Math.floor(Math.random() * 14), rate = 16 + Math.random() * 26, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = 'triangle'; o.frequency.value = f; p.pan.value = pan; g.gain.value = 0; o.connect(g).connect(p).connect(this.out);
    for (let i = 0; i < pulses; i++) { const at = t + i / rate; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.045 * level * Math.sin(((i + 0.7) / (pulses + 0.4)) * Math.PI), at + 0.35 / rate); g.gain.linearRampToValueAtTime(0, at + 0.9 / rate); }
    o.start(t); o.stop(t + pulses / rate + 0.1);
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
    const w = this.weather, m = soundscapeMix({ hour, crowd, genDist, inside: this.inside, ...w });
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
    if (!this.rain && m.wash + m.wind > 0.01) this.startWeather();
    if (this.rain) {
      const r = this.rain, go = (p: AudioParam, v: number, slow = 0.5) => p.setTargetAtTime(v, t, slow);
      this.gust += (Math.random() - this.gust) * Math.min(1, dt * 0.9); // comes and goes over a second or two
      go(r.wash.gain, m.wash * 0.62); go(r.tone.frequency, (1600 + 6400 * w.rain) * (1 - 0.82 * w.roof)); go(r.drops.gain, m.drops * 0.34); go(r.zinc.gain, m.zinc * 0.55); go(r.dull.frequency, 2600 + 3800 * (1 - w.roof));
      go(r.wind.gain, m.wind * (0.45 + 1.1 * this.gust) * 0.8, 0.9); go(r.howl.frequency, 260 + 520 * this.gust * (0.4 + w.wind), 0.9);
    }
    this.nextFrog -= dt; if (m.frogs > 0.05 && this.nextFrog <= 0) { this.nextFrog = 0.15 + (Math.random() * 1.6) / (0.3 + m.frogs); this.croak(Math.random() * 1.8 - 0.9, m.frogs * (0.25 + 0.75 * Math.random() ** 2)); }
    this.birdLevel = m.birds;
    this.nextBird -= dt;
    if (this.nextBird <= 0) {
      this.nextBird = 0.6 + Math.random() * 3.5;
      if (Math.random() < this.birdLevel) this.chirp(Math.random() * 1.6 - 0.8, 0.5 + Math.random() * 0.5);
    }
  }
}
