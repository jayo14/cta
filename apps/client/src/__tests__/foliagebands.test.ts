import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Foliage } from '../world/Foliage';

describe('plants far off', () => {
  it('are drawn in one form or the other at every distance, never in both and never in none', () => {
    const f = new Foliage(), mat = new THREE.MeshStandardMaterial(), box = () => new THREE.BoxGeometry(1, 4, 1), at = (x: number, z: number) => new THREE.Matrix4().makeTranslation(x, 0, z), ranges = { near: 110, far: 550, shadow: 60 };
    f.add([{ geo: box(), mat }], [{ geo: box(), mat }], [at(10, 10), at(150, 150)], ranges); f.add([{ geo: box(), mat }], [{ geo: box(), mat }], [at(140, 20)], ranges); f.finalize(); // two kinds that stand in different corners of one cell
    const real = f.group.children.filter((m) => (m as THREE.InstancedMesh).isInstancedMesh), stand = f.group.children.filter((m) => !(m as THREE.InstancedMesh).isInstancedMesh); expect([real.length, stand.length]).toEqual([2, 1]);
    for (let x = -500; x < 600; x += 7) for (const z of [0, 90, 200]) { f.update(1, new THREE.Vector3(x, 2, z), true); for (const m of real) expect(m.visible, `from ${x}, ${z}`).toBe(!stand[0].visible); }
  });
});
