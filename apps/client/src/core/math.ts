export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent exponential smoothing factor. */
export const damp = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);
export const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
/**
 * A critically damped spring, exact for any frame time: it eases out of rest, never overshoots, and `half` is the
 * time in seconds to cover half the way. `goal` is where it should be at the end of the step; `pace` is how fast the goal
 * itself is moving, so a steady one is followed without lag.
 */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  to(goal: number, half: number, dt: number, pace = 0) {
    const y = (2 * Math.LN2) / half, u = this.v - pace, a = this.x - (goal - pace * dt), b = u + a * y, e = Math.exp(-y * dt); // how far behind the goal, and how fast that changes
    this.x = goal + e * (a + b * dt); this.v = pace + e * (u - b * y * dt);
    return this.x;
  }
  set(x: number) { this.x = x; this.v = 0; return x; }
}
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(arr: T[]) => arr[(Math.random() * arr.length) | 0];

/** Deterministic PRNG (mulberry32) so procedural world details are stable between loads. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pointInPolygon(x: number, z: number, poly: [number, number][]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
