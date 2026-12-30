import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { level } from '../anim/Pose';
import type { Humanoid } from '../actors/Humanoid';

describe('level head', () => {
  it('tips neck and head back against a sideways lean', () => {
    const root = new THREE.Group(), model = new THREE.Group(), neck = new THREE.Bone(), head = new THREE.Bone();
    root.add(model); model.add(neck); neck.add(head); model.rotation.z = 0.2; root.updateMatrixWorld(true);
    level({ root, map: { neck, head } } as unknown as Humanoid, 0, 0.2);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
    expect(Math.asin(-up.x)).toBeCloseTo(0.2 * 0.35, 2);
  });
});
