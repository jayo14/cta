import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { InstancedProp, poseMatrix } from '../render/Instancing';

function template() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xff0000 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), paint));
  // two parts with different materials collapse into one vertex-coloured mesh
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x00ff00 })));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0000ff })));
  return { g, paint };
}

describe('InstancedProp', () => {
  it('collapses opaque materials and colours the paint per copy', () => {
    const { g, paint } = template();
    const p = new InstancedProp(g, [poseMatrix(0, 0, 0), poseMatrix(5, 0, 0)], { paint, colors: [0x112233, 0x445566], collapse: true });
    expect(p.meshes.length).toBe(2);
    const pm = p.meshes.find((m) => m.instanceColor)!;
    const c = new THREE.Color(); pm.getColorAt(1, c);
    expect(c.getHex()).toBe(0x445566);
  });
  it('packs visible copies first and draws only those', () => {
    const { g, paint } = template();
    const p = new InstancedProp(g, [0, 1, 2, 3].map((i) => poseMatrix(i * 10, 0, 0)), { paint, colors: [1, 2, 3, 4], collapse: true });
    p.setVisible(1, false); p.flush();
    p.hide(0);
    for (const m of p.meshes) expect(m.count).toBe(2);
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    p.meshes[0].getMatrixAt(0, m4); expect(v.setFromMatrixPosition(m4).x).toBe(20);
    const c = new THREE.Color(); p.meshes.find((m) => m.instanceColor)!.getColorAt(1, c); expect(c.getHex()).toBe(4);
    p.setVisible(1, true); p.flush();
    for (const m of p.meshes) expect(m.count).toBe(3); // copy 0 stays hidden
  });
});
