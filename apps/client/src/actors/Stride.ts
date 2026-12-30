import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/math';

/** Metres a second on foot. */
export const PACE = { walk: 1.4, jog: 4.0, sprint: 7.0, crouch: 1.5, sneak: 2.6 };

export interface StrideWish {
  /** where to: a unit vector over the ground, or nothing */
  x: number; z: number;
  /** how fast (m/s) */
  speed: number;
  /** face this way whatever the direction (aiming, squaring up to somebody) */
  face?: number;
  /** feet on the ground */
  grounded: boolean;
  /** how briskly they pick up and lose speed, 1 = the leads; strollers take less */
  ease?: number;
}

/**
 * How a body with weight changes speed and direction: it needs a few steps to reach a sprint and to stop from one,
 * turns tighter the slower it goes, and swings round on its heel when sent straight back. No graphics, no physics engine.
 */
export class Stride {
  readonly vel = new THREE.Vector3(); yaw = 0;
  /** forward acceleration and turning (m/s², rad/s) in the last step, for the lean */
  push = 0; spin = 0;
  /** turning on the heel */
  pivot = false;
  private heading = 0;

  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  /** In the person's own frame. */
  get ahead() { return this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw); }
  get left() { return this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw); }
  stop(yaw = this.yaw) { this.vel.set(0, 0, 0); this.yaw = this.heading = yaw; this.push = this.spin = 0; this.pivot = false; }
  /** Carry on with this speed and direction (out of a roll, a vault, a vehicle). */
  carry(x: number, z: number) { this.vel.set(x, 0, z); if (x || z) this.heading = this.yaw = Math.atan2(x, z); this.pivot = false; }

  update(dt: number, w: StrideWish) {
    const v0 = this.speed, y0 = this.yaw, want = Math.hypot(w.x, w.z) > 0.01 ? w.speed : 0, aim = Math.atan2(w.x, w.z);
    if (!w.grounded) this.fly(dt, w, want); else if (w.face !== undefined) this.square(dt, w, want, w.face); else this.run(dt, want, aim, w.ease ?? 1);
    this.push = (this.speed - v0) / dt; this.spin = wrapAngle(this.yaw - y0) / dt;
  }

  private run(dt: number, want: number, aim: number, ease = 1) {
    let v = this.speed; if (v < 0.25) this.heading = this.yaw; const off = want ? wrapAngle(aim - this.heading) : 0, far = Math.abs(off);
    if (this.pivot) { if (!want || far < 0.5 || v < 0.2 && far < 1.1) this.pivot = false; } else if (want && v > 2.6 && far > 2.1) this.pivot = true;
    if (this.pivot) { // brake with the body already coming round, then drive off the other way
      v = Math.max(0, v - 26 * dt); this.vel.set(Math.sin(this.heading) * v, 0, Math.cos(this.heading) * v);
      const turn = wrapAngle(aim - this.yaw), k = 11 * dt; this.yaw += clamp(turn, -k, k); if (v < 0.6) { this.heading = this.yaw; this.vel.set(Math.sin(this.yaw) * v, 0, Math.cos(this.yaw) * v); if (Math.abs(turn) < 0.9) this.pivot = false; } return;
    }
    if (want) { const k = (13.5 - 8.2 * clamp(v / PACE.sprint, 0, 1) ** 0.7) * dt; this.heading += clamp(off, -k, k); }
    const left = want ? Math.abs(wrapAngle(aim - this.heading)) : 0, goal = want * (left > 1.4 && v < 1.6 ? 0.12 : 1 - 0.32 * clamp(left / 1.5, 0, 1)); // from a stand the body turns before it goes
    const rate = ease * (v < goal ? (v < PACE.jog ? 13 : 4.6) : want ? 9 : v > 4.6 ? 10.5 : 15); v = v < goal ? Math.min(goal, v + rate * dt) : Math.max(goal, v - rate * dt);
    this.vel.set(Math.sin(this.heading) * v, 0, Math.cos(this.heading) * v); const k = 15 * dt; this.yaw += clamp(wrapAngle(this.heading - this.yaw), -k, k);
  }
  /** Facing one way, going any way. */
  private square(dt: number, w: StrideWish, want: number, face: number) {
    const n = Math.hypot(w.x, w.z) || 1, dx = (w.x / n) * want - this.vel.x, dz = (w.z / n) * want - this.vel.z, d = Math.hypot(dx, dz), k = Math.min(1, (18 * dt) / (d || 1)); this.vel.x += dx * k; this.vel.z += dz * k;
    const turn = wrapAngle(face - this.yaw); this.yaw += clamp(turn, -13 * dt, 13 * dt) * Math.min(1, Math.abs(turn) * 6 + 0.1); this.heading = this.speed > 0.3 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw; this.pivot = false;
  }
  /** In the air the speed is kept, and can be bent a little. */
  private fly(dt: number, w: StrideWish, want: number) {
    const top = Math.max(this.speed, 2.2); if (want) { this.vel.x += w.x * 5.5 * dt; this.vel.z += w.z * 5.5 * dt; const v = this.speed; if (v > top) this.vel.multiplyScalar(top / v); if (w.face === undefined && v > 1) { const t = wrapAngle(Math.atan2(this.vel.x, this.vel.z) - this.yaw); this.yaw += clamp(t, -3 * dt, 3 * dt); } }
    if (this.speed > 0.3) this.heading = Math.atan2(this.vel.x, this.vel.z); this.pivot = false;
  }
}
