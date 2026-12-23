import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { BuildingLOD } from '../world/BuildingLOD';

describe('BuildingLOD', () => {
  it('swaps a distant tile to one coloured mesh and back', () => {
    const lod = new BuildingLOD(300);
    const a = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
    const b = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshStandardMaterial({ color: 0x0000ff }));
    b.position.x = 20; a.updateMatrixWorld(); b.updateMatrixWorld();
    lod.add('0,0', a); lod.add('0,0', b);
    lod.finalize();
    const far = lod.group.children[0] as THREE.Mesh;
    expect(lod.group.children.length).toBe(1);
    expect(far.geometry.attributes.color).toBeTruthy();
    lod.update(1, new THREE.Vector3(1000, 0, 0), true);
    expect(far.visible).toBe(true); expect(a.visible).toBe(false); expect(b.visible).toBe(false);
    lod.update(1, new THREE.Vector3(30, 0, 0));
    expect(far.visible).toBe(false); expect(a.visible).toBe(true);
    // the far mesh sits where the originals were
    far.geometry.computeBoundingBox();
    expect(far.geometry.boundingBox!.max.x).toBeCloseTo(25);
  });
});
