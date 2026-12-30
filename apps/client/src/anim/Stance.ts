import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import { solveLimb } from './Restyle';
import { ANIM } from './Flags';
import type { SlotMap } from './Retarget';

/** Height of the ground under a point and the way it faces, or null where there is none within reach. */
export type Ground = (x: number, y: number, z: number) => { y: number; n?: THREE.Vector3 } | null;

interface Foot { side: 'L' | 'R'; held: THREE.Vector3; down: boolean; yaw: number; off: THREE.Vector3; lift: number; step: number; ground: number; rest: number }
const Y = new THREE.Vector3(0, 1, 0), REACH = 0.17, TWIST = 0.6;
/** With foot locking on, a planted foot may be held this far from where the clip wants it before the leg itself gives up. */
const STRETCH = 0.34;

/**
 * What the body does about the ground and its own weight, on top of the clips: a planted foot stays where it was put,
 * knees give when somebody lands or stands on uneven ground, and the whole body leans into turns, starts and stops.
 */
export class Stance {
  /** lean asked for: forward and to the left (radians), and how far the hips sink (m) */
  pitch = 0; roll = 0; sink = 0;
  ground: Ground | null = null;
  private feet: Foot[]; private was: THREE.Vector3 | null = null; private p = 0; private r = 0; private drop = 0; private give = 0; private giveV = 0; private weight = 0;
  constructor(private root: THREE.Object3D, private model: THREE.Object3D, private map: SlotMap) {
    root.updateMatrixWorld(true); const up = root.getWorldPosition(new THREE.Vector3()).y;
    this.feet = (['L', 'R'] as const).map((side) => ({ side, held: new THREE.Vector3(), down: false, yaw: 0, off: new THREE.Vector3(), lift: 0, step: 1, ground: 0, rest: (map[`toe${side}`] ?? map[`foot${side}`]!).getWorldPosition(new THREE.Vector3()).y - up }));
  }
  /** A landing or a blow: the knees give by about this much (m) and push back up. */
  dip(d: number) { this.giveV -= d * 22; }
  /** Landing from `drop` metres: the knees give in proportion and spring back (the recovery). */
  land(drop: number) { this.dip(ANIM.landingRecovery ? clamp(0.04 + drop * 0.14, 0, 0.3) : clamp(0.05 + drop * 0.12, 0, 0.26)); }
  /** The crouch before a jump, overlapping the takeoff so the jump never waits for it. */
  anticipate(leap: boolean) { if (ANIM.anticipation) this.dip(leap ? 0.05 : 0.09); }
  /** Lets go of the ground at once (a teleport, a fall, a seat). */
  release() { for (const f of this.feet) { f.down = false; f.off.set(0, 0, 0); f.step = 1; } }

  /** After the pose. `hold`: 0 lets the clips do as they like (in the air, in a roll). `yaw`: the way the person faces. */
  update(dt: number, hold: number, yaw: number, lift = 0) {
    this.p += (this.pitch - this.p) * damp(9, dt); this.r += (this.roll - this.r) * damp(7, dt); this.weight += (hold - this.weight) * damp(16, dt);
    this.giveV += (-this.give * 190 - this.giveV * 21) * dt; this.give = clamp(this.give + this.giveV * dt, -0.34, 0.05);
    this.model.quaternion.setFromEuler(new THREE.Euler(this.p, 0, this.r)); this.model.position.y = lift;
    if (this.weight < 0.02) { this.release(); if (this.drop) { this.drop = 0; } return; }
    const { root, map } = this; root.updateMatrixWorld(true); const base = root.getWorldPosition(new THREE.Vector3());
    const pace = this.was && dt > 0 ? Math.hypot(base.x - this.was.x, base.z - this.was.z) / dt : 0; this.was = base.clone();
    const pose = this.feet.map((f) => { const foot = map[`foot${f.side}`]!, toe = map[`toe${f.side}`] ?? foot; return { foot, ankle: foot.getWorldPosition(new THREE.Vector3()), ball: toe.getWorldPosition(new THREE.Vector3()), turn: foot.getWorldQuaternion(new THREE.Quaternion()) }; });
    let low = 0; const both = this.feet.every((f, i) => pose[i].ball.y - base.y - f.rest < 0.03);
    this.feet.forEach((f, i) => {
      const { ball } = pose[i], h = ball.y - base.y - f.rest, g = this.ground?.(ball.x, base.y, ball.z), want = g ? clamp(g.y - base.y, -0.45, 0.45) : 0; f.ground += (want - f.ground) * damp(18, dt); low = Math.min(low, f.ground);
      if (f.down) {
        f.off.set(f.held.x - ball.x, 0, f.held.z - ball.z); const far = f.off.length(), twist = Math.abs(wrapAngle(yaw - f.yaw)), other = this.feet[1 - i];
        if (h > 0.045) f.down = false; // lifted
        else if (far > REACH || twist > TWIST) {
          // On the move the lock stretches rather than letting go: releasing mid-stance is what
          // reads as sliding. Standing still, a foot still steps after the body, one at a time.
          if (ANIM.footLock && twist <= TWIST && !(both && pace < 0.35)) f.off.setLength(Math.min(far, STRETCH));
          else if (both && other.step < 0.6 && far < REACH * 1.6) f.off.setLength(Math.min(far, REACH * 1.6));
          else { f.down = false; if (both) f.step = 0; }
        }
      } else {
        f.off.multiplyScalar(1 - damp(f.step < 1 ? 13 : 16, dt));
        if (h < (ANIM.footLock ? 0.03 : 0.022) && f.step >= 0.95 && f.off.length() < (ANIM.footLock ? 0.08 : 0.05)) { f.down = true; f.held.copy(ball).add(f.off); f.yaw = yaw; }
      }
      f.step = Math.min(1, f.step + dt / 0.24); f.lift = f.step < 1 ? Math.sin(f.step * Math.PI) * 0.055 : 0;
    });
    this.drop += (low + this.give * 1 - this.sink - this.drop) * damp(this.give < -0.01 ? 40 : 15, dt); this.model.position.y = lift + this.drop * this.weight; this.model.updateMatrixWorld(true);
    this.feet.forEach((f, i) => {
      const { foot, ankle, turn } = pose[i], thigh = map[`thigh${f.side}`], shin = map[`shin${f.side}`]; if (!thigh || !shin) return;
      const to = ankle.clone().addScaledVector(f.off, this.weight); to.y += (f.ground + f.lift) * this.weight; if (to.distanceToSquared(foot.getWorldPosition(new THREE.Vector3())) < 4e-6) return;
      const hip = thigh.getWorldPosition(new THREE.Vector3()), knee = shin.getWorldPosition(new THREE.Vector3()), mid = hip.clone().add(ankle).multiplyScalar(0.5), pole = knee.sub(mid).add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(0.12));
      const reach = hip.distanceTo(shin.getWorldPosition(new THREE.Vector3())) + shin.getWorldPosition(new THREE.Vector3()).distanceTo(foot.getWorldPosition(new THREE.Vector3())); const d = to.distanceTo(hip); if (d > reach * 0.995) to.sub(hip).multiplyScalar((reach * 0.995) / d).add(hip);
      solveLimb(thigh, shin, foot, to, pole); if (f.down && this.ground && ANIM.surfaceNormal) { const n = this.ground(to.x, base.y, to.z)?.n; if (n && n.y > 0.85) turn.premultiply(new THREE.Quaternion().setFromUnitVectors(Y, n)); }
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn)); foot.updateMatrixWorld(true);
    });
  }
}

/**
 * Additive lean: forward with speed and with starting or stopping, sideways into a turn.
 * `push` is forward acceleration (m/s²), `lateral` is spin × speed, `scale` softens it for
 * the crowd. With the switch off, the caller's old figures stand.
 */
export function leanFor(push: number, lateral: number, speed: number, scale: number, legacy: { pitch: number; roll: number }): { pitch: number; roll: number } {
  if (!ANIM.additiveLean) return legacy;
  const run = clamp((speed - 2) / 5, 0, 1);
  return {
    pitch: clamp(0.055 * run + push * 0.009, -0.13, 0.14) * scale,
    roll: clamp(-lateral * 0.012, -0.24, 0.24) * scale,
  };
}

/** How far the back tips forward out of a jog (radians): a sprinter is long and low, on top of the lean of the whole body. */
export function sprintBend(speed: number) { return ANIM.additiveLean ? clamp((speed - 4) / 3, 0, 1) * 0.24 : 0; }
