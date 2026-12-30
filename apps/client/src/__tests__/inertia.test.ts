import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Inertia } from '../anim/Inertia';

const about = (deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), deg * Math.PI / 180);
const angleOf = (q: THREE.Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180 / Math.PI;

describe('inertialization', () => {
  it('the carried pose keeps its velocity, then melts into the new clip', () => {
    const bone = new THREE.Object3D();
    // was turning at 90 degrees a second, captured at 10 degrees; the new clip holds it at 10
    const inertia = new Inertia([[bone, about(8.5)]], [[bone, about(10)]], 1 / 60, 0.36);
    bone.quaternion.copy(about(10));
    inertia.apply(1 / 60);
    expect(angleOf(bone.quaternion)).toBeGreaterThan(11); // still travelling, not frozen at the cut
    for (let t = 0; t < 0.36; t += 1 / 60) { bone.quaternion.copy(about(10)); inertia.apply(1 / 60); }
    expect(angleOf(bone.quaternion)).toBeCloseTo(10, 0); // and ends exactly on the new clip
  });
  it('a still pose decays without jumping', () => {
    const bone = new THREE.Object3D();
    const inertia = new Inertia([[bone, about(20)]], [[bone, about(20)]], 1 / 60, 0.3);
    let last = 20;
    for (let t = 0; t < 0.3; t += 1 / 60) { bone.quaternion.copy(about(0)); inertia.apply(1 / 60); const a = angleOf(bone.quaternion); expect(a).toBeLessThanOrEqual(last + 0.01); last = a; }
    expect(last).toBeLessThan(1);
  });
});
