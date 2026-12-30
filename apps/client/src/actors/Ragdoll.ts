import * as THREE from 'three';
import { Physics, RAPIER, L, groups } from '../physics/Physics';
import type { SlotMap, Slot } from '../anim/Retarget';
import { ANIM } from '../anim/Flags';

interface Part {
  slot: Slot; bone: THREE.Bone; body: RAPIER.RigidBody;
  /** bone world rotation = body rotation * offset */
  offset: THREE.Quaternion;
  /** hips only: bone world position relative to body, in body space */
  posOffset?: THREE.Vector3;
  parent?: Part;
  /** how this part lay against its parent when the blow came: what the muscles pull back to */
  rest?: THREE.Quaternion;
}

// [slot, end slot (defines length & direction), radius, parent slot]
const SEGMENTS: [Slot, Slot | null, number, Slot | null][] = [
  ['hips', 'spine2', 0.13, null],
  ['spine3', 'neck', 0.15, 'hips'],
  ['head', null, 0.12, 'spine3'],
  ['upperarmL', 'forearmL', 0.055, 'spine3'],
  ['forearmL', 'handL', 0.05, 'upperarmL'],
  ['upperarmR', 'forearmR', 0.055, 'spine3'],
  ['forearmR', 'handR', 0.05, 'upperarmR'],
  ['thighL', 'shinL', 0.08, 'hips'],
  ['shinL', 'footL', 0.065, 'thighL'],
  ['thighR', 'shinR', 0.08, 'hips'],
  ['shinR', 'footR', 0.065, 'thighR'],
];

/** Muscle: how hard a joint may pull (rad/s²), and how long (s) before it lets go and how long the letting go takes. */
const MOST = 260, HOLD = 0.9, SLACK = 0.6;
const turnOf = (b: RAPIER.RigidBody) => { const r = b.rotation(); return new THREE.Quaternion(r.x, r.y, r.z, r.w); };

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const bonePos = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
const boneQuat = (b: THREE.Object3D) => { b.matrixWorld.decompose(_v, _q, _s); return _q.clone(); };

/** Physics ragdoll built on the fly from a skinned character's current pose. */
export class Ragdoll {
  parts: Part[] = [];
  joints: RAPIER.ImpulseJoint[] = [];
  active = false;

  constructor(private physics: Physics, private map: SlotMap) {}

  private since = 0;
  private drive = (dt: number) => {
    this.since += dt; const t = this.since, fade = Math.min(1, 1 - (t - HOLD) / SLACK); if (fade <= 0 || !ANIM.activeRagdoll) return;
    const omega = 4 + 8 * Math.min(1, t / 0.3); // stunned at first, then they catch themselves
    for (const part of this.parts) {
      if (!part.parent || !part.rest) continue;
      const k = /arm/.test(part.slot) ? omega * 0.7 : omega, q = turnOf(part.body), off = turnOf(part.parent.body).multiply(part.rest).multiply(q.clone().invert()); if (off.w < 0) off.set(-off.x, -off.y, -off.z, -off.w);
      const s = Math.hypot(off.x, off.y, off.z), angle = 2 * Math.atan2(s, off.w), a = part.body.angvel(), b = part.parent.body.angvel();
      const pull = new THREE.Vector3(off.x, off.y, off.z).multiplyScalar(s > 1e-5 ? (angle / s) * k * k : 0).sub(new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z).multiplyScalar(2 * k)).clampLength(0, MOST);
      // a capsule turns far more easily about its own length than end over end: give each way its own weight
      const I = part.body.principalInertia(), least = Math.min(I.x, I.y, I.z), most = Math.max(I.x, I.y, I.z), along = new THREE.Vector3(0, 1, 0).applyQuaternion(q), spin = along.clone().multiplyScalar(pull.dot(along));
      const push = pull.sub(spin).multiplyScalar(most).addScaledVector(spin, least).multiplyScalar(fade * dt);
      // equal and opposite: muscles bend a body, they never carry it anywhere
      part.body.applyTorqueImpulse(push, true); part.parent.body.applyTorqueImpulse(push.negate(), true);
    }
  };

  get hips() { return this.parts[0]?.body; }

  activate(root: THREE.Object3D, velocity: THREE.Vector3, impulse?: THREE.Vector3, at?: THREE.Vector3) {
    if (this.active) return;
    root.updateMatrixWorld(true);
    const w = this.physics.world;
    const bySlot = new Map<Slot, Part>();
    const up = new THREE.Vector3(0, 1, 0);
    const scale = new THREE.Vector3(); root.matrixWorld.decompose(_v, _q, scale);
    for (const [slot, endSlot, radius0, parentSlot] of SEGMENTS) {
      const bone = this.map[slot]; if (!bone) continue;
      const p0 = bonePos(bone);
      const endBone = endSlot ? this.map[endSlot] : undefined;
      let p1: THREE.Vector3;
      if (endBone) p1 = bonePos(endBone);
      else p1 = p0.clone().add(new THREE.Vector3(0, 0.22, 0).applyQuaternion(boneQuat(bone)));
      if (slot === 'head') p1 = p0.clone().add(new THREE.Vector3(0, 0.24, 0));
      const dir = new THREE.Vector3().subVectors(p1, p0);
      let len = dir.length(); if (len < 0.05) { len = 0.1; dir.set(0, 1, 0); }
      dir.normalize();
      const radius = radius0;
      const halfH = Math.max(0.01, len / 2 - radius * 0.6);
      const mid = p0.clone().addScaledVector(dir, len / 2);
      const rot = new THREE.Quaternion().setFromUnitVectors(up, dir);
      const body = w.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(mid.x, mid.y, mid.z).setRotation(rot)
          .setLinvel(velocity.x, velocity.y, velocity.z).setLinearDamping(0.15).setAngularDamping(0.8).setCcdEnabled(true),
      );
      w.createCollider(
        RAPIER.ColliderDesc.capsule(halfH, radius).setDensity(slot === 'hips' || slot === 'spine3' ? 1100 : 900)
          .setFriction(0.9).setRestitution(0.05).setCollisionGroups(groups(L.RAGDOLL, L.WORLD | L.VEHICLE | L.PROP)),
        body,
      );
      const part: Part = { slot, bone, body, offset: rot.clone().invert().multiply(boneQuat(bone)) };
      if (slot === 'hips') part.posOffset = p0.clone().sub(mid).applyQuaternion(rot.clone().invert());
      if (parentSlot) part.parent = bySlot.get(parentSlot);
      bySlot.set(slot, part);
      this.parts.push(part);
    }
    // Joints: spherical at the child's bone origin
    for (const part of this.parts) {
      if (!part.parent) continue;
      const anchorW = bonePos(part.bone);
      const local = (b: RAPIER.RigidBody) => {
        const t = b.translation(), r = b.rotation();
        return anchorW.clone().sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).invert());
      };
      const a1 = local(part.parent.body), a2 = local(part.body);
      const j = w.createImpulseJoint(RAPIER.JointData.spherical(a1, a2), part.parent.body, part.body, true);
      j.setContactsEnabled(false);
      part.rest = turnOf(part.parent.body).invert().multiply(turnOf(part.body));
      this.joints.push(j);
    }
    if (impulse && this.hips) {
      const target = at ? this.parts.reduce((best, p) => {
        const t = p.body.translation(); const d = Math.hypot(t.x - at.x, t.y - at.y, t.z - at.z);
        return d < best.d ? { p, d } : best;
      }, { p: this.parts[0], d: Infinity }).p.body : this.hips;
      target.applyImpulse(impulse, true);
      // spread some of the impulse so the whole body flies, not just one limb
      for (const p of this.parts) if (p.body !== target) p.body.applyImpulse({ x: impulse.x * 0.06, y: impulse.y * 0.06, z: impulse.z * 0.06 }, true);
    }
    this.active = true; this.since = 0; this.physics.onFixed.push(this.drive);
  }

  /** Copies ragdoll body transforms onto the skeleton. Call after the physics step. */
  sync() {
    if (!this.active) return;
    for (const part of this.parts) {
      const r = part.body.rotation();
      const worldQ = new THREE.Quaternion(r.x, r.y, r.z, r.w).multiply(part.offset);
      const parent = part.bone.parent!;
      parent.updateMatrixWorld(true);
      parent.matrixWorld.decompose(_v, _q, _s);
      part.bone.quaternion.copy(_q.invert().multiply(worldQ));
      if (part.posOffset) {
        const t = part.body.translation();
        const wp = part.posOffset.clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).add(new THREE.Vector3(t.x, t.y, t.z));
        part.bone.position.copy(parent.worldToLocal(wp));
      }
      part.bone.updateMatrixWorld(true);
    }
  }

  /** World position of the pelvis. */
  pelvisPosition(out = new THREE.Vector3()) {
    const t = this.hips?.translation(); if (t) out.set(t.x, t.y, t.z); return out;
  }

  speed() { const v = this.hips?.linvel(); return v ? Math.hypot(v.x, v.y, v.z) : 0; }

  /** Facing direction of the torso (for getting up). Returns true if lying face down. */
  faceDown() {
    const r = this.hips?.rotation(); if (!r) return false;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).multiply(this.parts[0].offset));
    return fwd.y < 0;
  }

  dispose() {
    const w = this.physics.world, k = this.physics.onFixed.indexOf(this.drive); if (k >= 0) this.physics.onFixed.splice(k, 1);
    for (const j of this.joints) w.removeImpulseJoint(j, true);
    for (const p of this.parts) w.removeRigidBody(p.body);
    this.parts = []; this.joints = []; this.active = false;
  }
}
