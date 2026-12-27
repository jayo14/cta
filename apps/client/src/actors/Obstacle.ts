import * as THREE from 'three';
import { L, groups, type Physics } from '../physics/Physics';

/** Something in the way that can be got over. */
export interface Obstacle {
  /** over: a hand on it and across. slide: across on the seat of the trousers (a bonnet). up: climb onto it */
  kind: 'over' | 'slide' | 'up';
  /** how high its top is above the feet, and how far away its near face is (m) */
  high: number; gap: number;
  /** the point on its near edge, and where the feet come down */
  edge: THREE.Vector3; land: THREE.Vector3;
  /** horizontal direction straight at it */
  yaw: number;
}
const FILTER = groups(L.CHARACTER, L.WORLD | L.VEHICLE | L.PROP), DOWN = new THREE.Vector3(0, -1, 0);
/** Reach of an adult: what can be vaulted, and what can be climbed with a pull. */
export const VAULT = 1.25, CLIMB = 2.15;

/**
 * Feels for a wall, a hedge box, a bonnet or a ledge in front of the feet: how high, how thick, what is behind it and whether
 * there is room to stand. `dir` is a unit vector over the ground, `reach` how far ahead to look.
 */
export function feel(physics: Physics, feet: THREE.Vector3, dir: THREE.Vector3, reach: number): Obstacle | null {
  const ray = (o: THREE.Vector3, d: THREE.Vector3, len: number) => physics.touch(o, d, len, FILTER), at = (ahead: number, up: number) => new THREE.Vector3(feet.x + dir.x * ahead, feet.y + up, feet.z + dir.z * ahead);
  // the near face, felt at shin, thigh and chest height
  let gap = Infinity, face: { x: number; y: number; z: number } | null = null; for (const up of [0.35, 0.7, 1.1, 1.6]) { const h = ray(at(0, up), dir, reach); if (h && h.toi < gap) { gap = h.toi; face = h.normal; } } if (!Number.isFinite(gap)) return null;
  if (face && Math.abs(face.y) > 0.5) return null; // a slope, not a wall
  const into = face && Math.hypot(face.x, face.z) > 0.3 ? new THREE.Vector3(-face.x, 0, -face.z).normalize() : dir.clone(); if (into.dot(dir) < 0.5) return null; // brushing along it
  const over = (ahead: number) => { const h = ray(at(ahead, 2.9), DOWN, 3.6); return h ? 2.9 - h.toi : -0.7; }; // ground height above the feet, that far ahead
  const high = over(gap + 0.14); if (high < 0.42 || high > CLIMB) return null;
  // how thick it is, and the ground behind it
  let thick = 0.14, behind = high; for (; thick < 2.6; thick += 0.12) { behind = over(gap + thick); if (behind < high - 0.35) break; if (behind > high + 0.3) { behind = Infinity; break; } }
  const yaw = Math.atan2(into.x, into.z), edge = at(gap, high), far = thick < 2.6 && Number.isFinite(behind) && behind > -1.6;
  const clear = (ahead: number, up: number, tall: number) => !ray(at(ahead, up + 0.1), new THREE.Vector3(0, 1, 0), tall) && !ray(at(0, Math.max(up, 0) + 0.45), dir, ahead);
  if (high <= VAULT && far && thick < 0.95 && clear(gap + thick + 0.45, high, 0.9)) return { kind: 'over', high, gap, edge, yaw, land: at(gap + thick + 0.5, behind) };
  if (high <= 1.15 && far && thick >= 0.95 && thick < 2.3 && clear(gap + thick + 0.45, high, 0.9)) return { kind: 'slide', high, gap, edge, yaw, land: at(gap + thick + 0.55, behind) };
  if (thick > 0.4 && clear(gap + 0.4, high, 1.6)) return { kind: 'up', high, gap, edge, yaw, land: at(gap + 0.42, high) };
  return null;
}
