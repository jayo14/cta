import * as THREE from 'three';
import { solveLimb } from './Restyle';
import { ANIM } from './Flags';
import type { Humanoid } from '../actors/Humanoid';

/** Changes made to a body after its clips have posed it for this frame. They come off again before the next one (Humanoid.raw). */

const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
/** Bends the back forward by `lean` and turns the chest to the left by `turn` (radians), about the person's own axes. */
export function bend(h: Humanoid, lean: number, turn = 0) {
  if (!lean && !turn) return; const q = new THREE.Quaternion(), root = h.root.getWorldQuaternion(new THREE.Quaternion());
  for (const [s, k] of [['spine1', 0.6], ['spine2', 0.3], ['spine3', 0.1]] as const) { const b = h.map[s]; if (!b) continue; b.updateWorldMatrix(true, false); const p = b.parent!.getWorldQuaternion(q).invert().multiply(root); b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(X.clone().applyQuaternion(p), lean * k)).premultiply(new THREE.Quaternion().setFromAxisAngle(UP.clone().applyQuaternion(p), turn * k)); }
  h.root.updateMatrixWorld(true);
}
/** Brings a wrist to a place in the world, the elbow towards `elbow`; `k` 0 to 1: how much of the way. */
export function armTo(h: Humanoid, s: 'L' | 'R', to: THREE.Vector3, elbow: THREE.Vector3, k = 1) {
  if (!ANIM.handIk) return;
  const up = h.map[`upperarm${s}`], fore = h.map[`forearm${s}`], hand = h.map[`hand${s}`]; if (!up || !fore || !hand || k < 0.01) return; const was = [up.quaternion.clone(), fore.quaternion.clone()]; up.updateWorldMatrix(true, true); solveLimb(up, fore, hand, to, elbow);
  up.quaternion.copy(was[0].slerp(up.quaternion, k)); fore.quaternion.copy(was[1].slerp(fore.quaternion, k)); up.updateMatrixWorld(true);
}
/** Turns a hand so that its fingers and its palm point the ways given. */
export function handTo(h: Humanoid, s: 'L' | 'R', finger: THREE.Vector3, palm: THREE.Vector3, k = 1) {
  if (!ANIM.handIk) return;
  const b = h.map[`hand${s}`], m = h.build?.[`hand${s}`]; if (!b || !m || k < 0.01) return; const basis = (f: THREE.Vector3, p: THREE.Vector3) => { const z = f.clone().normalize(), y = p.clone().addScaledVector(z, -p.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); };
  const want = basis(finger, palm).multiply(basis(m.finger, m.palm).invert()), own = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want); b.quaternion.slerp(own, k); b.updateMatrixWorld(true);
}

/** Turns the pelvis by `hips` and the chest by `chest` (radians, about the person's own up axis): counter-rotation. */
export function twist(h: Humanoid, hips: number, chest: number) {
  if (!hips && !chest) return; const root = h.root.getWorldQuaternion(new THREE.Quaternion());
  const turn = (b: THREE.Object3D | undefined, a: number) => { if (!b || !a) return; b.updateWorldMatrix(true, false); const p = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(root); b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP.clone().applyQuaternion(p), a)); };
  turn(h.map.hips, hips);
  for (const [s, k] of [['spine1', 0.5], ['spine2', 0.3], ['spine3', 0.2]] as const) turn(h.map[s], chest * k);
  h.root.updateMatrixWorld(true);
}

/** Eyes level: when the whole body leans, neck and head tip part of the way back (30% and 35% of the lean). */
export function level(h: Humanoid, pitch: number, roll: number) {
  if (Math.abs(pitch) < 0.005 && Math.abs(roll) < 0.005) return; const root = h.root.getWorldQuaternion(new THREE.Quaternion());
  for (const [s, k] of [['neck', 0.3], ['head', 0.35]] as const) {
    const b = h.map[s]; if (!b) continue; b.updateWorldMatrix(true, false); const p = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(root);
    b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(X.clone().applyQuaternion(p), -pitch * k)).premultiply(new THREE.Quaternion().setFromAxisAngle(Z.clone().applyQuaternion(p), -roll * k));
  }
  h.root.updateMatrixWorld(true);
}
