import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Humanoid } from './Humanoid';

/** How far a head turns to look at something, and how far down and up it tips (radians). */
const SIDE = 1.15, DOWN = 0.55, UP = 0.45, EYES = 0.42;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

/**
 * Where somebody looks, and whether they are talking. The eyes go first and the head follows,
 * on top of whatever the body is doing; a talking mouth opens and closes in syllables with small pauses.
 */
export class Gaze {
  /** a point in the world, or null for straight ahead */
  to: THREE.Vector3 | null = null;
  talking = false;
  private yaw = 0; private pitch = 0; private mouth = 0; private t = Math.random() * 20; private still = true;
  private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private r = new THREE.Quaternion(); private root = new THREE.Quaternion(); private axis = new THREE.Vector3();

  /** After the pose. `free`: the clip leaves the head to us (no punches, falls or aiming). */
  update(h: Humanoid, dt: number, free: boolean) {
    const { head, neck } = h.map; if (!head) return; this.t += dt; let yaw = 0, pitch = 0;
    if (this.to && free) {
      head.getWorldPosition(this.p); const x = this.to.x - this.p.x, y = this.to.y - this.p.y, z = this.to.z - this.p.z, side = wrapAngle(Math.atan2(x, z) - h.yaw);
      if (Math.abs(side) < 2.2) { yaw = clamp(side, -SIDE, SIDE); pitch = clamp(-Math.atan2(y, Math.hypot(x, z)), -UP, DOWN); } // nobody looks over their own back
    }
    // syllables: about five a second, in phrases
    const phrase = Math.sin(this.t * 1.7) + Math.sin(this.t * 0.9 + 1.3) > -0.9 ? 1 : 0, open = this.talking ? phrase * clamp(0.45 + 0.55 * Math.sin(this.t * 31) * Math.sin(this.t * 11.3 + 0.7), 0, 1) : 0;
    if (this.still && !yaw && !pitch && !open && this.mouth < 0.004) return;
    this.mouth += (open - this.mouth) * damp(24, dt); h.person?.talk(this.mouth);
    this.yaw += (yaw - this.yaw) * damp(5.5, dt); this.pitch += (pitch - this.pitch) * damp(5.5, dt); h.person?.look(clamp(yaw - this.yaw, -EYES, EYES), clamp(pitch - this.pitch, -EYES / 2, EYES / 2));
    this.still = !this.to && Math.abs(this.yaw) + Math.abs(this.pitch) < 0.004 && !this.talking; if (this.still) { this.yaw = this.pitch = 0; h.person?.look(0, 0); h.person?.talk(0); return; }
    h.root.getWorldQuaternion(this.root);
    for (const [b, k] of [[neck, 0.38], [head, 0.62]] as const) {
      if (!b) continue; b.updateWorldMatrix(true, false); b.parent!.getWorldQuaternion(this.q).invert().multiply(this.root); // the body's axes, seen from the bone's parent
      b.quaternion.premultiply(this.r.setFromAxisAngle(this.axis.copy(X).applyQuaternion(this.q), this.pitch * k)).premultiply(this.r.setFromAxisAngle(this.axis.copy(Y).applyQuaternion(this.q), this.yaw * k));
    }
  }
}
