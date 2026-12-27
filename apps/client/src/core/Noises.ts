import type { Audio } from './Audio';

type Rnd = () => number;
type Sound = Float32Array<ArrayBuffer>;
const TAU = Math.PI * 2;

/** Bring it up to full level, squeezing the peaks so the quieter parts can be heard. */
function level(s: Sound, squeeze = 1) {
  let top = 1e-9; for (const v of s) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < s.length; i++) { const v = s[i] / top; s[i] = 0.95 * Math.sign(v) * Math.abs(v) ** squeeze; }
  return s;
}

/**
 * Metal giving way: one blow and then a scatter of smaller ones as the sheet folds, all of them ringing the same set of
 * short, unrelated notes, over a dull thump of the whole mass. `hard` 0 to 1: a tap has few folds and little thump.
 */
export function crunch(rate: number, hard = 1, rnd: Rnd = Math.random): Sound {
  const n = Math.floor(rate * (0.35 + 0.55 * hard)), hit = new Float32Array(n), out = new Float32Array(n), folds = 3 + Math.round(20 * hard);
  const burst = (at: number, power: number, long: number) => { const from = Math.floor(at * rate), len = Math.floor(long * rate); for (let i = 0; i < len && from + i < n; i++) hit[from + i] += (rnd() * 2 - 1) * power * (1 - i / len); };
  burst(0, 1, 0.006 + 0.012 * hard); for (let i = 0; i < folds; i++) { const t = 0.012 + (0.1 + 0.32 * hard) * rnd() ** 1.7; burst(t, (0.15 + 0.5 * rnd()) * Math.exp(-t * 5), 0.002 + 0.005 * rnd()); }
  for (let m = 0; m < 26; m++) { // two-pole resonators: a car's panels have no harmony
    const f = 170 * 24 ** rnd(), r = Math.exp(-1 / (rate * (0.012 + 0.09 * rnd() * (600 / (f + 600))))), a = 2 * r * Math.cos((TAU * f) / rate), b = -r * r, g = (1 - r) * (0.5 + rnd()) * (700 / (f + 700)) ** 0.35 * 3; let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const y = hit[i] * g + a * y1 + b * y2; y2 = y1; y1 = y; out[i] += y; }
  }
  let p = 0, low = 0; const k = 1 - Math.exp((-TAU * 1900) / rate);
  for (let i = 0; i < n; i++) { const t = i / rate; p += (TAU * (48 + 75 * Math.exp(-t / 0.03))) / rate; low += k * (hit[i] - low); out[i] += Math.sin(p) * Math.exp(-t / (0.05 + 0.07 * hard)) * (0.25 + 0.55 * hard) + low * 0.8; out[i] *= Math.min(1, (n - i) / (rate * 0.06)); }
  return level(out, 0.8);
}

/** A window going to pieces: the crack, then grains of it ringing high and falling to the ground. */
export function shatter(rate: number, rnd: Rnd = Math.random): Sound {
  const n = Math.floor(rate * 1.05), out = new Float32Array(n);
  for (let i = 0; i < rate * 0.016; i++) out[i] += (rnd() * 2 - 1) * Math.exp(-i / (rate * 0.004)) * 1.5;
  for (let k = 0; k < 90; k++) {
    const t = k < 26 ? 0.03 * rnd() : 0.05 + 0.75 * rnd() ** 1.3, f = Math.min(rate * 0.45, 2400 * 4.4 ** rnd()), d = 0.006 + 0.03 * rnd(), a = (0.12 + 0.4 * rnd()) * Math.exp(-t * 2.6), from = Math.floor(t * rate), len = Math.min(n - from, Math.floor(d * 5 * rate));
    const c = 2 * Math.cos((TAU * f) / rate), r = Math.exp(-1 / (d * rate)); let y1 = Math.sin((TAU * f) / rate) * a, y2 = 0;
    for (let i = 0; i < len; i++) { const y = c * r * y1 - r * r * y2; out[from + i] += y1; y2 = y1; y1 = y; }
  }
  return level(out, 0.85);
}

/**
 * An explosion. Three things at once: the crack of the pressure wave; the body, noise whose top sinks from some
 * 4,000 Hz to under 100 as the gas slows down; and a rumble that walls and ground keep going. After that, echoes.
 */
export function blast(rate: number, rnd: Rnd = Math.random): Sound {
  const n = Math.floor(rate * 4.6), out = new Float32Array(n); let l1 = 0, l2 = 0, b1 = 0, b2 = 0, b3 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, w = rnd() * 2 - 1, f = 85 + 4300 * Math.exp(-t / 0.15), k = 1 - Math.exp((-TAU * f) / rate); l1 += k * (w - l1); l2 += k * (l1 - l2);
    b1 = (b1 + 0.03 * w) / 1.012; b2 += 0.028 * (b1 - b2); b3 += 0.006 * (b2 - b3);
    const N = t < 0.0045 ? 1 - t / 0.00225 : 0;
    out[i] = N * 2.2 + l2 * (4300 / f) ** 0.62 * Math.min(1, t / 0.003) * (1.15 * Math.exp(-t / 0.42) + 0.2 * Math.exp(-t / 1.3)) + (b2 - b3) * 7 * Math.min(1, t / 0.07) * Math.exp(-t / 1.15);
  }
  const dry = out.slice(), e = 1 - Math.exp((-TAU * 520) / rate), echo = [0.19, 0.34, 0.55, 0.91, 1.4].map((s, i) => [Math.floor(s * (0.85 + 0.3 * rnd()) * rate), 0.36 * 0.7 ** i] as const); let e1 = 0, sub = 0; const s = 1 - Math.exp((-TAU * 34) / rate);
  for (let i = 0; i < n; i++) { let back = 0; for (const [d, g] of echo) if (i >= d) back += dry[i - d] * g; e1 += e * (back - e1); const y = dry[i] + e1; sub += s * (y - sub); out[i] = (y - sub) * Math.min(1, (n - i) / (rate * 1.2)); }
  // bits of it coming down again
  for (let k = 0; k < 16; k++) { const from = Math.floor((0.7 + 2 * rnd()) * rate), f = 500 * 7 ** rnd(), d = 0.01 + 0.05 * rnd(), a = 0.1 * (0.3 + rnd()); for (let i = 0; i < d * 5 * rate && from + i < n; i++) out[from + i] += Math.sin((TAU * f * i) / rate) * Math.exp(-i / (d * rate)) * a; }
  return level(out, 0.72);
}

/** Hands: two palms meeting in a dap, a pat on somebody's back, a snap of the fingers. */
export function hands(rate: number, what: 'slap' | 'pat' | 'snap', rnd: Rnd = Math.random): Sound {
  const n = Math.floor(rate * 0.16), out = new Float32Array(n), [f, q, long] = what === 'slap' ? [1150, 0.9, 0.016] : what === 'pat' ? [230, 0.8, 0.024] : [2300, 3.2, 0.009];
  const w = (TAU * f) / rate, a = Math.sin(w) / (2 * q); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; // noise through a band: flat palms are low and wide, a snap is high and narrow
  for (let i = 0; i < n; i++) { const t = i / rate, x = (rnd() * 2 - 1) * (Math.exp(-t / long) + (what === 'slap' ? 0.5 * Math.exp(-((t - 0.011) ** 2) / 2e-6) : 0)) * Math.min(1, t / 0.0006), y = (a * (x - x2) + 2 * Math.cos(w) * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
  return level(out, 0.9);
}

/** A car door: the click of its latch, or the thud of it shutting. */
export function door(rate: number, what: 'latch' | 'thud', rnd: Rnd = Math.random): Sound {
  const n = Math.floor(rate * (what === 'thud' ? 0.42 : 0.14)), out = new Float32Array(n); let p = 0, low = 0;
  const click = (at: number, f: number, long: number, loud: number) => { const from = Math.floor(at * rate); for (let i = 0; from + i < n && i < rate * long * 6; i++) out[from + i] += Math.sin((TAU * f * i) / rate) * Math.exp(-i / (rate * long)) * loud * (0.7 + 0.6 * rnd()); };
  if (what === 'latch') { click(0.002, 1900, 0.004, 0.7); click(0.034, 1250, 0.006, 1); click(0.037, 2900, 0.003, 0.5); return level(out, 0.9); }
  for (let i = 0; i < n; i++) { const t = i / rate; p += (TAU * (62 + 70 * Math.exp(-t / 0.018))) / rate; low += 0.06 * (rnd() * 2 - 1 - low); out[i] = Math.sin(p) * Math.exp(-t / 0.065) * Math.min(1, t / 0.002) + low * 2.4 * Math.exp(-t / 0.04); } click(0.004, 980, 0.005, 0.35); click(0.021, 1500, 0.003, 0.2); return level(out, 0.85);
}

/** Fire, to be played round and round: a low flutter, and the snapping of what burns. */
export function blaze(rate: number, seconds: number, rnd: Rnd = Math.random): Sound {
  const n = Math.floor(rate * seconds), out = new Float32Array(n), raw = Float32Array.from({ length: n }, () => rnd() * 2 - 1), beat = Array.from({ length: 7 }, () => [2 + Math.floor(rnd() * 40), rnd() * TAU, 0.4 + 0.6 * rnd()]); let a = 0, b = 0, c = 0;
  for (let i = -n; i < n; i++) { // once round first, so the end meets the beginning
    const w = raw[(i + n) % n]; a += 0.075 * (w - a); b += 0.075 * (a - b); c += 0.012 * (b - c); if (i < 0) continue;
    let g = 0.6; for (const [k, p, h] of beat) g += 0.13 * h * Math.sin((TAU * k * i) / n + p); out[i] = (b - c) * Math.max(0.1, g) * 2.4;
  }
  for (let k = 0; k < seconds * 11; k++) { const from = Math.floor(rnd() * n), len = Math.floor(rate * (0.001 + 0.006 * rnd() ** 2)), p = 0.12 + 0.6 * rnd() ** 4; let y = 0; for (let i = 0; i < len * 4; i++) { y += 0.55 * (rnd() * 2 - 1 - y); out[(from + i) % n] += y * p * Math.exp(-i / len); } }
  return level(out, 0.9);
}

export type NoiseKind = 'crunch' | 'tap' | 'glass' | 'blast' | 'slap' | 'pat' | 'snap' | 'latch' | 'thud';
interface Place { x: number; y: number; z: number }
/** metres at which each is half as loud as close by */
const HALF: Record<NoiseKind, number> = { crunch: 22, tap: 12, glass: 14, blast: 70, slap: 7, pat: 4, snap: 6, latch: 7, thud: 14 };

/** Plays the noises above where they happen: weaker, duller and later the further away, and from the right side. */
export class Noises {
  private made = new Map<string, AudioBuffer>();
  private fire?: { gain: GainNode; pan: StereoPannerNode };
  /** where the listener is and which way is their right; `shut` 0 to 1: how closed the car or room round them is */
  readonly ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0, shut: 0 };
  constructor(private audio: Audio) {}

  private buffer(kind: NoiseKind | 'blaze', turn: number) {
    const key = `${kind}${turn}`, have = this.made.get(key); if (have) return have;
    const rate = kind === 'blast' || kind === 'blaze' ? 22050 : 32000, d = kind === 'blast' ? blast(rate) : kind === 'glass' ? shatter(rate) : kind === 'blaze' ? blaze(rate, 5.3) : kind === 'slap' || kind === 'pat' || kind === 'snap' ? hands(rate, kind) : kind === 'latch' || kind === 'thud' ? door(rate, kind) : crunch(rate, kind === 'tap' ? 0.12 : 1);
    const b = this.audio.ctx.createBuffer(1, d.length, rate); b.copyToChannel(d, 0); this.made.set(key, b); return b;
  }
  private side(at: Place, far: number) { const e = this.ear; return Math.max(-0.85, Math.min(0.85, (((at.x - e.x) * e.rx + (at.z - e.z) * e.rz) / Math.max(4, far)) * 0.85)); }

  /** Make them all now, so the first bang does not hold the game up. */
  prepare() { for (let i = 0; i < 3; i++) for (const k of ['crunch', 'tap', 'glass', 'slap', 'pat', 'snap', 'latch', 'thud'] as const) this.buffer(k, i); this.buffer('blast', 0); this.buffer('blaze', 0); }

  play(kind: NoiseKind, at: Place, loud = 1, pitch = 1) {
    const c = this.audio.ctx, e = this.ear, far = Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z), g = loud / (1 + (far / HALF[kind]) ** 1.6); if (g < 0.012 || c.state !== 'running') return;
    const s = c.createBufferSource(), dull = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner();
    s.buffer = this.buffer(kind, kind === 'blast' ? 0 : Math.floor(Math.random() * 3)); s.playbackRate.value = pitch * (0.92 + 0.16 * Math.random());
    dull.type = 'lowpass'; dull.frequency.value = Math.max(320, 15000 * Math.exp(-far / 110) * (1 - 0.8 * e.shut)); gain.gain.value = g * (1 - 0.35 * e.shut); pan.pan.value = this.side(at, far);
    s.connect(dull).connect(gain).connect(pan).connect(this.audio.bus.vehicles); s.start(c.currentTime + far / 343);
  }

  /** The nearest fire, 0 to 1 loud; null when there is none. */
  burn(at: Place | null, loud = 0) {
    const c = this.audio.ctx; if (!this.fire) {
      if (!at || loud < 0.02 || c.state !== 'running') return; const s = c.createBufferSource(), gain = c.createGain(), pan = c.createStereoPanner(); s.buffer = this.buffer('blaze', 0); s.loop = true; gain.gain.value = 0;
      s.connect(gain).connect(pan).connect(this.audio.bus.vehicles); s.start(); this.fire = { gain, pan };
    }
    const e = this.ear, far = at ? Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z) : 0, t = c.currentTime; this.fire.gain.gain.setTargetAtTime(at ? (0.55 * loud * (1 - 0.4 * e.shut)) / (1 + (far / 9) ** 1.7) : 0, t, 0.12); if (at) this.fire.pan.pan.setTargetAtTime(this.side(at, far), t, 0.1);
  }
}
