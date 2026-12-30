import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Physics } from '../physics/Physics';
import { Ragdoll } from '../actors/Ragdoll';
import { setAnimFlag } from '../anim/Flags';
import type { SlotMap, Slot } from '../anim/Retarget';

const ph = new Physics();
beforeAll(async () => { await ph.init(); });

/** A standing figure, just the bones the ragdoll reads. */
function figure() {
  const root = new THREE.Group(), map: SlotMap = {};
  const at: [Slot, number, number, Slot | null][] = [
    ['hips', 0, 1, null], ['spine2', 0, 1.25, 'hips'], ['spine3', 0, 1.35, 'spine2'], ['neck', 0, 1.55, 'spine3'], ['head', 0, 1.62, 'neck'],
    ['upperarmL', 0.2, 1.45, 'spine3'], ['forearmL', 0.45, 1.45, 'upperarmL'], ['handL', 0.7, 1.45, 'forearmL'],
    ['upperarmR', -0.2, 1.45, 'spine3'], ['forearmR', -0.45, 1.45, 'upperarmR'], ['handR', -0.7, 1.45, 'forearmR'],
    ['thighL', 0.1, 0.95, 'hips'], ['shinL', 0.1, 0.52, 'thighL'], ['footL', 0.1, 0.1, 'shinL'],
    ['thighR', -0.1, 0.95, 'hips'], ['shinR', -0.1, 0.52, 'thighR'], ['footR', -0.1, 0.1, 'shinR'],
  ];
  for (const [slot, x, y, up] of at) { const b = new THREE.Bone(), p = up ? map[up]! : root; p.updateMatrixWorld(true); b.position.copy(p.worldToLocal(new THREE.Vector3(x, y, 0))); p.add(b); map[slot] = b; }
  return { root, map };
}

/** Knocked in the air: how far the joints have folded from the pose, and where the hips are, after `seconds`. */
function knock(muscle: boolean, seconds: number) {
  setAnimFlag('activeRagdoll', muscle);
  const { root, map } = figure(), r = new Ragdoll(ph, map);
  r.activate(root, new THREE.Vector3(), new THREE.Vector3(30, 0, -60), new THREE.Vector3(0, 1.5, 0));
  for (let i = 0; i < seconds * 60; i++) ph.step(1 / 60);
  const q = (i: number) => { const x = r.parts[i].body.rotation(); return new THREE.Quaternion(x.x, x.y, x.z, x.w); };
  const fold = r.parts.reduce((sum, p) => sum + (p.parent ? q(r.parts.indexOf(p.parent)).multiply(p.rest!).angleTo(q(r.parts.indexOf(p))) : 0), 0);
  const hips = r.pelvisPosition(); r.dispose(); setAnimFlag('activeRagdoll', true);
  return { fold, hips };
}

describe('active ragdoll', () => {
  it('braces against folding without carrying the body anywhere', () => {
    const limp = knock(false, 0.7), held = knock(true, 0.7);
    expect(held.fold).toBeLessThan(limp.fold * 0.6);
    expect(Math.abs(held.hips.y - limp.hips.y)).toBeLessThan(0.3);
    expect(Math.hypot(held.hips.x - limp.hips.x, held.hips.z - limp.hips.z)).toBeLessThan(0.3);
  });
  it('takes its pull off the physics step when it gets up', () => {
    const n = ph.onFixed.length; knock(true, 0.1); expect(ph.onFixed.length).toBe(n);
  });
});
