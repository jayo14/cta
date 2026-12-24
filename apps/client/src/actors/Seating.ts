import * as THREE from 'three';
import type { SlotMap } from '../anim/Retarget';

/**
 * Puts a seated figure where a measured vehicle needs them: hips on the cushion, feet on the floor, hands on the bars.
 * The clip supplies the pose; this corrects it afterwards, so people of any height fit. All points are in the vehicle's frame.
 */
export interface SeatFit {
  hips: THREE.Vector3;
  /** ankles; the right foot mirrors the left */
  feet: THREE.Vector3;
  /** forward lean of the upper body, radians */
  lean?: number;
  /** left hand on the handlebar (the right one mirrors it) and the column the bar turns about */
  grip?: THREE.Vector3; pivot?: THREE.Vector3; axis?: THREE.Vector3;
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion();

/** Turn a bone by a rotation given in world space. */
function turn(bone: THREE.Object3D, by: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(pq); bone.getWorldQuaternion(wq);
  bone.quaternion.copy(pq.invert().multiply(by).multiply(wq)); bone.updateMatrixWorld(true);
}

/** Two-bone reach: `end` arrives at `target` (or as near as the limb allows), the joint bending towards `pole`. World space. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3) {
  upper.getWorldPosition(a); lower.getWorldPosition(b); end.getWorldPosition(c);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  n.copy(target).sub(a); const d = THREE.MathUtils.clamp(n.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.995); n.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(l1 * l1 - along * along, 0));
  e.copy(pole).addScaledVector(n, -pole.dot(n)).normalize();
  e.multiplyScalar(out).addScaledVector(n, along); // new joint, from the root of the limb
  turn(upper, q.setFromUnitVectors(f.copy(b).sub(a).normalize(), e.clone().normalize()));
  lower.getWorldPosition(b); end.getWorldPosition(c);
  turn(lower, q.setFromUnitVectors(f.copy(c).sub(b).normalize(), e.copy(a).addScaledVector(n, d).sub(b).normalize()));
}

const FITTED = ['spine1', 'neck', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'upperarmL', 'forearmL', 'upperarmR', 'forearmR'] as const;
/** Remembers the bones the fit turns. Call the result before the next animation step: the mixer skips joints that do not move, so the fit would pile up on them. */
export function holdPose(map: SlotMap): () => void {
  const was = FITTED.flatMap((s) => (map[s] ? [[map[s]!, map[s]!.quaternion.clone()] as const] : []));
  return () => { for (const [b, r] of was) b.quaternion.copy(r); };
}

const t = new THREE.Vector3(), pole = new THREE.Vector3(), vq = new THREE.Quaternion();
/** Call after the animation has been applied. `root` is a child of `vehicle`; `steer` is the front wheel's angle, `x` the middle of the seat. */
export function fitSeat(root: THREE.Object3D, map: SlotMap, vehicle: THREE.Object3D, fit: SeatFit, steer = 0, x = 0) {
  if (!map.hips) return;
  vehicle.updateMatrixWorld(true);
  vehicle.worldToLocal(map.hips.getWorldPosition(t));
  root.position.add(fit.hips).sub(t); root.updateMatrixWorld(true);
  vehicle.getWorldQuaternion(vq);
  if (fit.lean && map.spine1) {
    pole.set(1, 0, 0).applyQuaternion(vq);
    turn(map.spine1, new THREE.Quaternion().setFromAxisAngle(pole, fit.lean));
    if (map.neck) turn(map.neck, new THREE.Quaternion().setFromAxisAngle(pole, -fit.lean));
  }
  for (const [s, up, low, end] of [[1, 'thighL', 'shinL', 'footL'], [-1, 'thighR', 'shinR', 'footR']] as const) {
    const u = map[up], l = map[low], g = map[end]; if (!u || !l || !g) continue;
    g.getWorldQuaternion(wq); const flat = wq.clone();
    vehicle.localToWorld(t.set(x + s * fit.feet.x, fit.feet.y, fit.feet.z));
    reach(u, l, g, t, pole.set(s * 0.25, 1, 0.5).applyQuaternion(vq));
    g.parent!.getWorldQuaternion(pq); g.quaternion.copy(pq.invert().multiply(flat)); g.updateMatrixWorld(true); // the sole stays as the clip had it
  }
  if (!fit.grip) return;
  for (const [s, up, low, end] of [[1, 'upperarmL', 'forearmL', 'handL'], [-1, 'upperarmR', 'forearmR', 'handR']] as const) {
    const u = map[up], l = map[low], g = map[end]; if (!u || !l || !g) continue;
    t.set(s * fit.grip.x, fit.grip.y, fit.grip.z);
    if (fit.pivot && fit.axis) t.sub(fit.pivot).applyAxisAngle(fit.axis, steer).add(fit.pivot);
    reach(u, l, g, vehicle.localToWorld(t), pole.set(s * 0.8, -1, -0.3).applyQuaternion(vq));
  }
}
