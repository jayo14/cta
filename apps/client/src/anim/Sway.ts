import * as THREE from 'three';

/** How a hanging thing swings. */
export interface SwayTuning {
  /** metres from the pivot to the end that swings */
  length: number;
  /** swings per second, and how quickly they die away (1 = no overshoot) */
  hz: number; damping: number;
  /** furthest it may swing, degrees */
  max: number;
  /** how strongly it feels the body speeding up, slowing down and bouncing */
  pull: number;
}

/** Loose cloth, braids and bags on the leads. Kept small and quick to settle: it is cloth following a walk. */
export const SWAY: Record<string, SwayTuning> = {
  hem: { length: 0.14, hz: 3.2, damping: 0.4, max: 9, pull: 0.5 },
  skirt_front: { length: 0.34, hz: 2.2, damping: 0.4, max: 10, pull: 0.5 },
  skirt_back: { length: 0.34, hz: 2, damping: 0.35, max: 14, pull: 0.55 },
  skirt_front_L: { length: 0.3, hz: 2.6, damping: 0.5, max: 7, pull: 0.4 },
  skirt_front_R: { length: 0.3, hz: 2.6, damping: 0.5, max: 7, pull: 0.4 },
  skirt_back_L: { length: 0.3, hz: 3.4, damping: 0.6, max: 5, pull: 0.3 },
  skirt_back_R: { length: 0.3, hz: 3.4, damping: 0.6, max: 5, pull: 0.3 },
  braids: { length: 0.09, hz: 2.8, damping: 0.25, max: 28, pull: 0.6 },
  bag: { length: 0.55, hz: 1.1, damping: 0.45, max: 5, pull: 0.3 },
};

const STEP = 1 / 120;

/** A damped pendulum on one bone, driven by how the bone it hangs from moves and turns. */
export class Sway {
  /** where the free end is, relative to where it would hang at rest (metres, world axes) */
  readonly off = new THREE.Vector3();
  private vel = new THREE.Vector3();
  /** how it hangs when still; a skirt panel's is moved by the legs */
  readonly hang = new THREE.Quaternion();
  private rest: THREE.Quaternion;
  private last: { at: THREE.Vector3; hang: THREE.Vector3; v: THREE.Vector3 } | null = null;

  constructor(readonly bone: THREE.Object3D, private t: SwayTuning) { this.rest = bone.quaternion.clone(); this.hang.copy(this.rest); }

  reset() { this.off.set(0, 0, 0); this.vel.set(0, 0, 0); this.last = null; }

  update(dt: number) {
    const { bone, t } = this, parent = bone.parent!; if (dt <= 0) return;
    parent.updateWorldMatrix(true, false);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(parent.matrixWorld)).multiply(this.hang);
    const at = bone.position.clone().applyMatrix4(parent.matrixWorld), hang = new THREE.Vector3(0, -t.length, 0).applyQuaternion(q);
    // a teleport or a change of parent is not a movement
    if (this.last && this.last.at.distanceTo(at) > 1.2) this.reset();
    const acc = new THREE.Vector3();
    if (this.last) {
      const v = at.clone().sub(this.last.at).divideScalar(dt).lerp(this.last.v, 0.4);
      acc.copy(v).sub(this.last.v).divideScalar(dt).clampLength(0, 25).multiplyScalar(-t.pull);
      this.off.add(this.last.hang).sub(hang); // the free end lags when the body turns
      this.last = { at, hang, v };
    } else this.last = { at, hang, v: new THREE.Vector3() };
    const w = 2 * Math.PI * t.hz, dir = hang.clone().normalize(), n = Math.max(1, Math.min(12, Math.ceil(dt / STEP))), h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i++) {
      this.vel.addScaledVector(acc, h).addScaledVector(this.off, -w * w * h).multiplyScalar(Math.exp(-2 * t.damping * w * h));
      this.off.addScaledVector(this.vel, h);
    }
    this.off.addScaledVector(dir, -this.off.dot(dir)); // it swings, it does not stretch
    const most = Math.tan((t.max * Math.PI) / 180) * t.length;
    if (this.off.length() > most) { this.off.setLength(most); const out = this.off.clone().normalize(), o = this.vel.dot(out); if (o > 0) this.vel.addScaledVector(out, -o); }
    const swing = new THREE.Quaternion().setFromUnitVectors(dir, hang.clone().add(this.off).normalize());
    const p = q.multiply(this.hang.clone().invert()); // the parent's rotation
    bone.quaternion.copy(this.hang).premultiply(p.clone().invert().multiply(swing).multiply(p));
  }
}

const DOWN = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
/** How far forward of straight down a thigh points, seen from the hips (radians). */
export function lift(thigh: THREE.Object3D, shin: THREE.Object3D) {
  DOWN.copy(shin.position).applyQuaternion(thigh.quaternion);
  return Math.atan2(DOWN.z, -DOWN.y);
}
/** However high a knee comes, in a climb, a kick or a tumble, the cloth goes no further than this from the hips (radians): it always covers the lap. */
const COVER = 1.2;
/** The same for the shin: straight down is 0, a heel coming up behind is negative. */
function calf(thigh: THREE.Object3D, shin: THREE.Object3D, foot: THREE.Object3D) {
  DOWN.copy(foot.position).applyQuaternion(shin.quaternion).applyQuaternion(thigh.quaternion);
  const a = Math.atan2(DOWN.z, -DOWN.y); return a > 2.2 ? a - 2 * Math.PI : a; // a heel right up against the seat is still behind
}
/** Cloth between two legs is one piece: when one half is lifted, the other goes this much of the way with it. */
const TOGETHER = 0.3;
/** How far (radians) a calf comes up before it meets the back of a skirt, which stands away from it. */
const ROOM = 0.24;
/**
 * A skirt's front panel rides on whichever leg is further forward, its back panel on the one further back. Below the knee (`low`:
 * front left and right, back left and right) the front hangs from the knee, unless a shin is further forward still, and the back
 * lies along the calf when a heel comes up.
 */
export function drapeSkirt(front: Sway, back: Sway, legs: [thigh: THREE.Object3D, shin: THREE.Object3D, foot?: THREE.Object3D][], low?: Sway[]) {
  const a = legs.map(([thigh, shin]) => Math.min(COVER, Math.max(-COVER, lift(thigh, shin)))), f = Math.max(0, ...a), b = 1.15 * Math.min(0, ...a) + Math.max(0, Math.min(...a));
  front.hang.setFromAxisAngle(X, -f); back.hang.setFromAxisAngle(X, -b); if (!low) return;
  const s = legs.map(([thigh, shin, foot]) => calf(thigh, shin, foot!)), fore = s.map((q) => Math.min(COVER, Math.max(f * 0.2, q))), aft = s.map((q) => Math.max(-1.95, Math.min(b, q + ROOM))), most = Math.max(...fore), least = Math.min(...aft);
  legs.forEach((_, i) => { low[i].hang.setFromAxisAngle(X, f - (fore[i] + (most - fore[i]) * TOGETHER)); low[2 + i].hang.setFromAxisAngle(X, b - (aft[i] + (least - aft[i]) * TOGETHER)); });
}
