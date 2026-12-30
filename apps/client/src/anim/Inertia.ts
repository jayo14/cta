import * as THREE from 'three';

/**
 * Inertialization: when the clip changes, the pose the body was in does not crossfade away —
 * it keeps travelling with the velocity it had and melts into the new clip. Captured from the
 * last two poses the mixer wrote, applied after the mixer each frame until it has decayed.
 */
export class Inertia {
  private t = 0;
  private items: { bone: THREE.Object3D; q: THREE.Quaternion; w: THREE.Vector3 }[] = [];

  constructor(prev: [THREE.Object3D, THREE.Quaternion][], now: [THREE.Object3D, THREE.Quaternion][], dt: number, private dur: number) {
    const before = new Map(prev);
    for (const [bone, q] of now) {
      const p = before.get(bone); if (!p) continue;
      const d = p.clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
      const angle = 2 * Math.acos(Math.min(1, d.w)), sin = Math.sqrt(Math.max(0, 1 - d.w * d.w));
      const w = sin > 1e-4 && dt > 0
        ? new THREE.Vector3(d.x / sin, d.y / sin, d.z / sin).multiplyScalar(Math.min(12, angle / dt))
        : new THREE.Vector3();
      this.items.push({ bone, q: q.clone(), w });
    }
  }

  /** Blend the carried pose over whatever the clips wrote. True when it has fully decayed. */
  apply(dt: number): boolean {
    this.t += dt;
    const u = Math.min(1, this.t / this.dur), k = (1 - u) * (1 - u);
    if (u >= 1) return true;
    for (const { bone, q, w } of this.items) {
      const speed = w.length();
      const carried = q.clone();
      if (speed > 1e-4) carried.multiply(new THREE.Quaternion().setFromAxisAngle(w.clone().divideScalar(speed), speed * this.t * (1 - u)));
      bone.quaternion.copy(carried.slerp(bone.quaternion, 1 - k));
    }
    return false;
  }
}
