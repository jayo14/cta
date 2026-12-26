/**
 * What a tyre can hold. Force follows slip (how far the rubber is dragged compared with rolling): it builds up,
 * peaks at a small slip, then drops to a lower sliding grip. Braking, driving and cornering share one budget.
 */

/** Share of peak grip at slip `r`, where 1 is the slip that grips best and `slide` the share left when it only skids. */
export const gripShare = (r: number, slide: number) => (r < 1 ? r * (2 - r) : slide + (1 - slide) / (1 + 0.22 * (r - 1) * (r - 1)));

export type Surface = 'asphalt' | 'paving' | 'earth' | 'grass';

/**
 * [peak, sliding] grip beside dry asphalt's peak, and rolling drag as a share of the weight. Asphalt and earth come from the
 * usual traction table (dry asphalt .85/.75, wet .60/.53, dry earth .68/.65, wet earth .55/.45); grass is an estimate.
 */
export const SURFACES: Record<Surface, { dry: [number, number]; wet: [number, number]; roll: number; mud: number }> = {
  asphalt: { dry: [1, 0.88], wet: [0.71, 0.62], roll: 0.013, mud: 0 },
  paving: { dry: [0.95, 0.84], wet: [0.68, 0.58], roll: 0.016, mud: 0 },
  earth: { dry: [0.8, 0.76], wet: [0.65, 0.53], roll: 0.028, mud: 0.03 },
  grass: { dry: [0.6, 0.52], wet: [0.42, 0.33], roll: 0.055, mud: 0.04 },
};

/** Peak grip, sliding share of it, and rolling drag for a surface this wet (0 dry to 1 soaked) at `speed` m/s. */
export function footing(s: Surface, wet: number, speed: number, out = { peak: 1, slide: 1, roll: 0 }) {
  const f = SURFACES[s], peak = f.dry[0] + (f.wet[0] - f.dry[0]) * wet, slide = f.dry[1] + (f.wet[1] - f.dry[1]) * wet;
  // standing water lifts a fast tyre off the road
  const film = 1 - wet * 0.18 * Math.min(1, Math.max(0, (speed - 17) / 17));
  out.peak = peak * film; out.slide = slide / peak; out.roll = f.roll + f.mud * wet;
  return out;
}

/** Result of one wheel's step, reused to avoid garbage. */
export const wheelOut = { omega: 0, fx: 0, fy: 0, slip: 0 };

export interface WheelIn {
  /** wheel speed (rad/s), its radius (m) and the inertia turning with it (kg m²) */
  omega: number; radius: number; inertia: number;
  /** speed of the hub over the ground: along the wheel, and to its left (m/s) */
  along: number; across: number;
  /** weight on it (N), its grip along and across at best, sliding share, and the slip where it peaks */
  load: number; muX: number; muY: number; slide: number; peak: number;
  /** engine torque, and the most the brakes can hold back (N m) */
  drive: number; brake: number;
  /** ABS: never let the brakes lock it */
  abs: boolean;
}

/** Below this speed slip is measured against it instead, so a standing tyre holds like a stiff damper. */
const CRAWL = 2;

/**
 * Turns one wheel for `h` seconds and returns the force the road pushes back with. The wheel is light and the tyre stiff,
 * so its new speed is solved for (implicit step) instead of stepped forward, which would shake at 60 steps a second.
 */
export function turnWheel(w: WheelIn, h: number, out = wheelOut) {
  const k = 1 / (Math.max(Math.abs(w.along), CRAWL) * w.peak), sy = -w.across * k, r0 = w.radius, j = w.inertia / h;
  let fx = 0, fy = 0, slip = 0;
  const force = (om: number) => {
    const sx = (om * r0 - w.along) * k; slip = Math.hypot(sx, sy);
    const f = slip < 1e-9 ? 0 : (gripShare(slip, w.slide) * w.load) / slip;
    fx = f * sx * w.muX; fy = f * sy * w.muY;
    return fx;
  };
  let brake = w.brake;
  if (w.abs && brake > 0) {
    // the best a tyre can brake with whatever cornering has left over; a pump keeps the wheel just short of locking
    const spare = Math.sqrt(Math.max(0.04, 1 - Math.min(1, sy * sy)));
    brake = Math.min(brake, w.muX * w.load * spare * 0.96 * r0);
  }
  // balance of torques at a trial speed, without the brakes
  const rest = (om: number) => j * (om - w.omega) - w.drive + r0 * force(om);
  const still = rest(0);
  let om = 0;
  if (Math.abs(still) <= brake) force(0); // brakes hold it still
  else {
    const dir = still < 0 ? 1 : -1, g = (x: number) => dir * rest(dir * x) + brake; // turning speed x > 0 in direction `dir`
    let a = 0, ga = g(0), b = Math.max(Math.abs(w.omega), Math.abs(w.along) / r0, 1) * 1.05 + Math.abs(w.drive) / j, gb = g(b);
    for (let i = 0; gb < 0 && i < 8; i++) { a = b; ga = gb; b *= 2; gb = g(b); }
    let x = b, side = 0;
    for (let i = 0; i < 24; i++) { // false position; a side kept twice in a row is halved so it cannot stall
      x = gb === ga ? (a + b) / 2 : (a * gb - b * ga) / (gb - ga);
      const gx = g(x);
      if (Math.abs(gx) < 0.02 || b - a < 1e-5) break;
      if (gx < 0) { a = x; ga = gx; if (side < 0) gb *= 0.5; side = -1; } else { b = x; gb = gx; if (side > 0) ga *= 0.5; side = 1; }
    }
    om = dir * x;
  }
  out.omega = om; out.fx = fx; out.fy = fy; out.slip = slip;
  return out;
}
