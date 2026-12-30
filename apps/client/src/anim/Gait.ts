import * as THREE from 'three';
import { clamp } from '../core/math';
import { ANIM } from './Flags';

/** One walking, running or standing clip, measured on the body that uses it. */
export interface Step {
  name: string;
  /** seconds for one cycle (two steps) */
  dur: number;
  /** ground it covers without its feet sliding, m/s: to the person's left, and ahead */
  v: [number, number];
  /** where in the cycle the left foot is furthest along (radians) */
  phase: number;
}
/** The clips a person moves with. */
export interface GaitSet { idle: string; walk: string; jog: string; sprint: string; back?: string; left?: string; right?: string; crouch?: string; crouchWalk?: string }
/** What the legs are asked to do. `ahead` and `left` are the velocity in the person's own frame (m/s). */
export interface GaitWish { ahead: number; left: number; crouch?: number; strafe?: boolean }

const smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;

/**
 * How much of each clip to show for a velocity, and how much ground one whole cycle covers.
 * Pure arithmetic, so it can be tested without a body.
 */
export function gaitWeights(set: GaitSet, steps: Map<string, Step>, w: GaitWish): { weights: Map<string, number>; cycle: number } {
  const out = new Map<string, number>(), add = (n: string | undefined, k: number) => { if (n && k > 0.0005 && steps.has(n)) out.set(n, (out.get(n) ?? 0) + k); }, pace = (n: string) => { const s = steps.get(n); return s ? Math.hypot(...s.v) : 1; };
  const v = Math.hypot(w.ahead, w.left), low = set.crouch ? clamp(w.crouch ?? 0, 0, 1) : 0, up = 1 - low;
  if (up > 0) {
    if (w.strafe && set.back) { // facing one way and going another
      const go = smooth(v / 0.9), sum = Math.abs(w.ahead) + Math.abs(w.left) || 1, fwd = Math.max(0, w.ahead) / sum, fast = smooth((v - 2.2) / 1.4);
      add(set.idle, up * (1 - go)); add(set.walk, up * go * fwd * (1 - fast)); add(set.jog, up * go * fwd * fast); add(set.back, (up * go * Math.max(0, -w.ahead)) / sum); add(set.left, (up * go * Math.max(0, w.left)) / sum); add(set.right, (up * go * Math.max(0, -w.left)) / sum);
    } else {
      const W = pace(set.walk), J = pace(set.jog), S = pace(set.sprint);
      if (v < W) { const k = smooth(v / (W * 0.8)); add(set.idle, up * (1 - k)); add(set.walk, up * k); }
      else if (v < J) { const k = smooth((v - W * 1.15) / (J * 0.9 - W * 1.15)); add(set.walk, up * (1 - k)); add(set.jog, up * k); }
      else { const k = smooth((v - J) / (S - J)); add(set.jog, up * (1 - k)); add(set.sprint, up * k); }
    }
  }
  if (low > 0) { const k = smooth(v / 0.8); add(set.crouch, low * (1 - k)); add(set.crouchWalk, low * k); }
  // The cycle length is the moving clips' alone: a standing clip blended in covers no ground, and
  // counting it shrank the cycle until the phase spun at its cap while somebody was barely creeping.
  let cycle = 0, all = 0; for (const [n, k] of out) { const s = steps.get(n)!, pace = Math.hypot(...s.v); if (ANIM.gait && pace <= 0.05) continue; all += k; cycle += k * pace * s.dur; }
  return { weights: out, cycle: all ? cycle / all : 0 };
}

/**
 * Drives the legs from the speed over the ground: standing, walking, jogging and sprinting melt into each other with
 * their steps in time, and a cycle always covers exactly the ground the body does.
 */
export class Gait {
  on = false; phase = 0;
  /** the clip that shows most, and the present cadence (cycles a second) */
  main = ''; cadence = 0;
  private full = 0; private legs = 0; private fade = 0.2; private layered = false; private shown = new Map<string, number>();
  constructor(private actions: Map<string, THREE.AnimationAction>, readonly steps: Map<string, Step>, public set: GaitSet) {}

  /** Take over from whatever clip was playing. */
  start(fade: number) { if (this.on) return; this.on = true; this.fade = Math.max(0.001, fade); this.shown.clear(); if (fade <= 0) { this.full = this.layered ? 0 : 1; this.legs = this.layered ? 1 : 0; } }
  /** Give way to a clip that is fading in over the same time. */
  stop(fade: number) { this.on = false; this.fade = Math.max(0.001, fade); if (fade <= 0) { this.full = this.legs = 0; this.apply(new Map()); } }
  /** Legs only, while the arms do something else. */
  layer(on: boolean, fade: number) { this.layered = on; this.fade = Math.max(0.001, fade); }

  update(dt: number, w: GaitWish) {
    const step = dt / this.fade, to = (x: number, t: number) => (x < t ? Math.min(t, x + step) : Math.max(t, x - step)); this.full = to(this.full, this.on && !this.layered ? 1 : 0); this.legs = to(this.legs, this.on && this.layered ? 1 : 0);
    if (!this.on && !this.full && !this.legs) { if (this.shown.size) this.apply(new Map()); return; }
    const { weights, cycle } = gaitWeights(this.set, this.steps, w), v = Math.hypot(w.ahead, w.left);
    // clips come and go within a tenth of a second, so a quick stop or a turn on the heel does not jump
    const ease = 1 - Math.exp(-dt * 14); for (const n of new Set([...weights.keys(), ...this.shown.keys()])) { const a = this.shown.get(n) ?? (this.shown.size ? 0 : weights.get(n) ?? 0), k = a + ((weights.get(n) ?? 0) - a) * ease; if (k < 0.002) this.shown.delete(n); else this.shown.set(n, k); }
    this.cadence = cycle > 0.05 ? Math.min(3.2, v / cycle) : 0; this.phase = (this.phase + this.cadence * dt * TAU) % TAU;
    let most = 0; for (const [n, k] of this.shown) if (k > most) { most = k; this.main = n; } this.apply(this.shown);
  }

  private live = new Set<THREE.AnimationAction>();
  private apply(weights: Map<string, number>) {
    let sum = 0; for (const k of weights.values()) sum += k; const now = new Set<THREE.AnimationAction>();
    for (const [n, k] of weights) for (const [tail, m] of [['', this.full], ['__L', this.legs]] as const) {
      const a = this.actions.get(n + tail), s = this.steps.get(n); if (!a || !s || m <= 0) continue; const moving = Math.hypot(...s.v) > 0.05;
      if (!this.live.has(a)) { a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.play(); } a.enabled = true; a.paused = false; a.setEffectiveTimeScale(moving ? 0 : 1); if (moving) a.time = ((((this.phase + s.phase) / TAU) % 1) + 1) % 1 * a.getClip().duration; a.setEffectiveWeight((k / sum) * m); now.add(a);
    }
    for (const a of this.live) if (!now.has(a)) a.stop(); this.live = now;
  }
}
