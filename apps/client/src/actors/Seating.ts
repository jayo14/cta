import * as THREE from 'three';
import type { SlotMap } from '../anim/Retarget';

/**
 * Puts a seated figure where a measured vehicle needs them: hips on the cushion, feet on the floor, hands on the bars.
 * The clip supplies the pose; this corrects it afterwards, so people of any height fit. All points are in the vehicle's frame.
 */
export interface SeatFit {
  /** the point midway between the two hip joints. Not the hips bone: rigs put that up to 9 cm behind the joints */
  hips: THREE.Vector3;
  /** left ankle's x and z, and the height of the FLOOR under it; the right foot mirrors it */
  feet: THREE.Vector3;
  /** angle of the line from hip joints to neck, radians from vertical, forward positive. It replaces the clip's own angle, and is held inside UPRIGHT whatever is asked */
  pitch?: number;
  /** underside of the roof over this seat: tall people sink into the cushion, then bow their head, to stay below it */
  roof?: number;
  /** how far the knees part */
  splay?: number;
  /** left palm on the handlebar (the right one mirrors it) and the column the bar turns about */
  grip?: THREE.Vector3; pivot?: THREE.Vector3; axis?: THREE.Vector3;
  /** it is a steering wheel, held at the sides with the palms facing each other, not a handlebar held from above */
  rim?: boolean;
  /** hands rest on the knees, elbows at the ribs */
  onKnees?: boolean;
}
/** Nobody in a seat may lean further back or forward than this, radians. */
export const UPRIGHT = [-0.4, 0.21] as const;
/** What a figure measures standing in its rest pose: head joint to the top of the hair, ankle to the ground, and how the feet lie when flat. */
export interface Build { crown: number; ankle: number; footL?: THREE.Quaternion; footR?: THREE.Quaternion; handL?: Hand; handR?: Hand }
/** In the hand bone's own space: where the fingers point and which way the palm faces. The models have no finger bones, so it is read from the mesh. */
interface Hand { finger: THREE.Vector3; palm: THREE.Vector3; length: number }
/** Measure a figure that has not been animated yet. */
export function measureBuild(root: THREE.Object3D, map: SlotMap, height: number): Build {
  root.updateMatrixWorld(true);
  const up = root.getWorldQuaternion(new THREE.Quaternion()).invert(), y = (o?: THREE.Object3D) => (o ? root.worldToLocal(o.getWorldPosition(new THREE.Vector3())).y : undefined);
  const flat = (o?: THREE.Object3D) => (o ? up.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion())) : undefined);
  return { crown: height - (y(map.head) ?? height - 0.22), ankle: y(map.footL) ?? 0.09, footL: flat(map.footL), footR: flat(map.footR), handL: measureHand(root, map.handL), handR: measureHand(root, map.handR) };
}

function measureHand(root: THREE.Object3D, bone?: THREE.Object3D): Hand | undefined {
  if (!bone) return;
  const pts: THREE.Vector3[] = [];
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
    const i = m.skeleton.bones.indexOf(bone as THREE.Bone), P = m.geometry.getAttribute('position'), J = m.geometry.getAttribute('skinIndex'), W = m.geometry.getAttribute('skinWeight');
    if (i < 0 || !J || !W) return;
    for (let v = 0; v < P.count; v++) for (let k = 0; k < 4; k++) if (J.getComponent(v, k) === i && W.getComponent(v, k) > 0.6) { pts.push(new THREE.Vector3().fromBufferAttribute(P, v).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[i])); break; }
  });
  if (pts.length < 8) return;
  const finger = pts.reduce((n, p) => n.add(p), new THREE.Vector3()).normalize();
  // a hand is flat: the palm looks along the direction in which it is thinnest
  const side = new THREE.Vector3(Math.abs(finger.x) < 0.8 ? 1 : 0, Math.abs(finger.x) < 0.8 ? 0 : 1, 0).cross(finger).normalize(), across = finger.clone().cross(side), palm = new THREE.Vector3();
  let thin = Infinity;
  for (let k = 0; k < 24; k++) {
    const n = side.clone().multiplyScalar(Math.cos(k * Math.PI / 24)).addScaledVector(across, Math.sin(k * Math.PI / 24)); let m = 0, v = 0;
    for (const p of pts) m += p.dot(n) / pts.length; for (const p of pts) v += (p.dot(n) - m) ** 2;
    if (v < thin) { thin = v; palm.copy(n); }
  }
  // standing in the rest pose the palms look down or at the thighs, never up
  const w = palm.clone().transformDirection(bone.matrixWorld), out = Math.sign(root.worldToLocal(bone.getWorldPosition(new THREE.Vector3())).x);
  if (-w.y - 0.6 * out * w.applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()).invert()).x < 0) palm.negate();
  const scale = bone.getWorldScale(new THREE.Vector3()).x;
  return { finger, palm, length: Math.max(...pts.map((p) => p.dot(finger))) * scale };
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

const FITTED = ['hips', 'spine1', 'neck', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'upperarmL', 'forearmL', 'handL', 'upperarmR', 'forearmR', 'handR'] as const;
/** Remembers the bones the fit turns. Call the result before the next animation step: the mixer skips joints that do not move, so the fit would pile up on them. */
export function holdPose(map: SlotMap): () => void {
  const was = FITTED.flatMap((s) => (map[s] ? [[map[s]!, map[s]!.quaternion.clone()] as const] : []));
  return () => { for (const [b, r] of was) b.quaternion.copy(r); };
}

const t = new THREE.Vector3(), u = new THREE.Vector3(), pole = new THREE.Vector3(), vq = new THREE.Quaternion(), vi = new THREE.Quaternion(), by = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const LEGS = [[1, 'thighL', 'shinL', 'footL'], [-1, 'thighR', 'shinR', 'footR']] as const, ARMS = [[1, 'upperarmL', 'forearmL', 'handL'], [-1, 'upperarmR', 'forearmR', 'handR']] as const;
/** Call after the animation has been applied. `root` is a child of `vehicle`; `steer` is the front wheel's angle, `x` the middle of the seat. */
export function fitSeat(root: THREE.Object3D, map: SlotMap, vehicle: THREE.Object3D, fit: SeatFit, steer = 0, x = 0, build?: Build) {
  const hips = map.hips; if (!hips) return;
  vehicle.updateMatrixWorld(true); vehicle.getWorldQuaternion(vq); vi.copy(vq).invert();
  const local = (o: THREE.Object3D, out: THREE.Vector3) => vehicle.worldToLocal(o.getWorldPosition(out));
  /** turn a bone about one of the vehicle's own axes */
  const about = (o: THREE.Object3D, axis: THREE.Vector3, angle: number) => turn(o, by.setFromAxisAngle(pole.copy(axis).applyQuaternion(vq), angle));
  const seat = (out: THREE.Vector3) => (map.thighL && map.thighR ? local(map.thighL, out).add(local(map.thighR, new THREE.Vector3())).multiplyScalar(0.5) : local(hips, out));
  const place = () => { seat(t); root.position.add(u.copy(fit.hips).sub(t)); root.updateMatrixWorld(true); };
  place();
  if (fit.pitch !== undefined && map.spine1 && map.neck) {
    const want = THREE.MathUtils.clamp(fit.pitch, UPRIGHT[0], UPRIGHT[1]); let turned = 0;
    for (let i = 0; i < 5; i++) {
      local(map.neck, t).sub(seat(u));
      const roll = Math.atan2(t.x, t.y), d = want - Math.atan2(t.z, t.y);
      if (Math.abs(d) + Math.abs(roll) < 1e-3) break;
      about(hips, Z, roll); if (!i) square(map, about, local); about(hips, X, i ? d : d * 0.6); if (!i) about(map.spine1, X, d * 0.4); turned += d; // mostly the pelvis, so the waist does not crease
    }
    about(map.neck, X, -turned); place(); // the head keeps the clip's level gaze
    if (fit.roof !== undefined && map.head && build) {
      const over = local(map.head, t).y + build.crown + 0.02 - fit.roof;
      if (over > 0) { root.position.y -= Math.min(over, 0.045); root.updateMatrixWorld(true); if (over > 0.045) about(map.neck, X, Math.min(0.4, (over - 0.045) * 3)); }
    }
  }
  for (const [s, up, low, end] of LEGS) {
    const th = map[up], l = map[low], g = map[end]; if (!th || !l || !g) continue;
    vehicle.localToWorld(t.set(x + s * fit.feet.x, fit.feet.y + (build?.ankle ?? 0.09), fit.feet.z));
    g.getWorldQuaternion(wq); const flat = build?.[end as 'footL' | 'footR'], sole = flat ? vq.clone().multiply(flat) : wq.clone();
    reach(th, l, g, t, pole.set(s * (fit.splay ?? 0.25), 1, 0.5).applyQuaternion(vq));
    g.parent!.getWorldQuaternion(pq); g.quaternion.copy(pq.invert().multiply(sole)); g.updateMatrixWorld(true); // soles flat on the floor
  }
  if (!fit.grip && !fit.onKnees) return;
  for (const [s, up, low, end] of ARMS) {
    const arm = map[up], l = map[low], g = map[end]; if (!arm || !l || !g) continue;
    const hand = build?.[end as 'handL' | 'handR'], palm = u, finger = new THREE.Vector3(), down = new THREE.Vector3();
    if (fit.grip) {
      palm.set((fit.pivot?.x ?? 0) + s * fit.grip.x, fit.grip.y, fit.grip.z);
      if (fit.rim) { finger.set(-s * 0.42, 0.42, 1); down.set(-s * 0.9, -0.3, 0.3); } else { finger.set(-s * 0.25, -0.35, 1); down.set(0, -1, 0.1); } // laid over the grip from behind
      if (fit.pivot && fit.axis) { palm.sub(fit.pivot).applyAxisAngle(fit.axis, steer).add(fit.pivot); if (fit.rim) { finger.applyAxisAngle(fit.axis, steer); down.applyAxisAngle(fit.axis, steer); } }
      t.copy(palm).addScaledVector(finger.normalize(), -(hand?.length ?? 0.17) * 0.55).addScaledVector(down, -0.035);
      pole.set(s * 0.45, -1, -0.45);
    } else {
      const thigh = map[s > 0 ? 'thighL' : 'thighR'], knee = map[s > 0 ? 'shinL' : 'shinR']; if (!thigh || !knee) continue;
      const from = local(thigh, new THREE.Vector3()), to = local(knee, new THREE.Vector3()), shoulder = local(arm, new THREE.Vector3());
      const long = arm.getWorldPosition(a).distanceTo(l.getWorldPosition(b)) + b.distanceTo(g.getWorldPosition(c));
      finger.copy(to).sub(from).normalize(); down.set(0, -1, 0).addScaledVector(finger, finger.y).normalize(); finger.x -= s * 0.12;
      // the wrist goes as far towards the knee as the arm allows with the elbow still bent
      for (let f = 0.75; f >= 0.2; f -= 0.05) { t.lerpVectors(from, to, f).addScaledVector(down, -0.088); if (t.distanceTo(shoulder) < long * 0.94) break; }
      pole.set(s * 0.12, -0.8, -1);
    }
    reach(arm, l, g, vehicle.localToWorld(t), pole.applyQuaternion(vq));
    if (!hand) continue;
    g.getWorldQuaternion(wq);
    turn(g, q.setFromUnitVectors(a.copy(hand.finger).applyQuaternion(wq), finger.normalize().applyQuaternion(vq)));
    g.getWorldQuaternion(wq); a.copy(hand.palm).applyQuaternion(wq).projectOnPlane(finger).normalize(); b.copy(down).applyQuaternion(vq).projectOnPlane(finger).normalize();
    turn(g, q.setFromAxisAngle(finger, Math.atan2(c.crossVectors(a, b).dot(finger), a.dot(b))));
  }
}

/** Shoulders level with the seat, not twisted as the clip has them. */
function square(map: SlotMap, about: (o: THREE.Object3D, axis: THREE.Vector3, angle: number) => void, local: (o: THREE.Object3D, out: THREE.Vector3) => THREE.Vector3) {
  if (!map.upperarmL || !map.upperarmR || !map.spine1) return;
  const d = local(map.upperarmL, new THREE.Vector3()).sub(local(map.upperarmR, new THREE.Vector3()));
  about(map.spine1, new THREE.Vector3(0, 1, 0), Math.atan2(d.z, d.x));
}
