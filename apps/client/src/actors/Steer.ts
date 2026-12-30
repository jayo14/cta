import { clamp } from '../core/math';

/** Speed on the way to a place to stop at: they ease off over the last metre instead of halting mid-stride. */
export function arriveSpeed(dist: number, speed: number) { return Math.min(speed, Math.max(0.35, dist * 1.6)); }

/**
 * How far to turn (radians, positive to the left) to get round whoever is in the way. `dx`,`dz` is the unit way
 * being walked. Somebody dead ahead is passed on the right, so that two who meet head on do not mirror each other.
 */
export function sidestep(x: number, z: number, dx: number, dz: number, others: Iterable<{ x: number; z: number }>, look = 2.4): number {
  let turn = 0;
  for (const o of others) {
    const ox = o.x - x, oz = o.z - z, ahead = ox * dx + oz * dz; if (ahead <= 0.05 || ahead > look) continue;
    const left = ox * dz - oz * dx; if (Math.abs(left) > 0.7) continue;
    const k = (1 - ahead / look) * (1 - Math.abs(left) / 0.9);
    turn += (left < -0.05 ? 1 : -1) * k * 1.3;
  }
  return clamp(turn, -1, 1);
}
