import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Foliage, CELL } from '../world/Foliage';

const at = (x: number, z: number) => new THREE.Matrix4().makeTranslation(x, 0, z);
const part = () => ({ geo: new THREE.BoxGeometry(1, 4, 1).translate(0, 2, 0), mat: new THREE.MeshBasicMaterial() });

describe('foliage LOD', () => {
  it('buckets instances into cells', () => {
    const f = new Foliage();
    f.add([part()], null, [at(1, 1), at(2, 2), at(CELL * 3 + 5, 0)], { near: 100, far: 500, shadow: 50 });
    expect(f.group.children.length).toBe(2);
  });
  it('shows full detail near, proxies far, nothing beyond', () => {
    const f = new Foliage();
    const xs = [10, 300, 2000];
    f.add([part()], [part()], xs.map((x) => at(x, 0)), { near: 100, far: 600, shadow: 50 });
    f.finalize();
    f.update(0, new THREE.Vector3(0, 0, 0), true);
    const near = f.group.children.filter((m) => (m as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[];
    const far = f.group.children.filter((m) => !(m as THREE.InstancedMesh).isInstancedMesh) as THREE.Mesh[];
    expect(near.map((m) => [Math.round(m.boundingSphere!.center.x), m.visible])).toEqual([[10, true], [300, false], [2000, false]]);
    expect(far.map((m) => [Math.round(m.geometry.boundingSphere!.center.x), m.visible])).toEqual([[10, false], [300, true], [2000, false]]);
  });
  it('only nearby cells cast shadows', () => {
    const f = new Foliage();
    f.add([part()], null, [at(5, 0), at(400, 0)], { near: 1000, far: 2000, shadow: 50 });
    f.update(0, new THREE.Vector3(), true);
    const casts = f.group.children.map((m) => m.castShadow);
    expect(casts).toEqual([true, false]);
  });
});
