import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mergeByMaterial, setCastShadow } from '../render/Batching';

describe('mergeByMaterial', () => {
  it('collapses meshes sharing a material and keeps their world placement', () => {
    const root = new THREE.Group();
    const a = new THREE.MeshPhysicalMaterial(), b = new THREE.MeshPhysicalMaterial();
    const sub = new THREE.Group(); sub.position.set(5, 0, 0); root.add(sub);
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), a); m.position.y = i * 2; sub.add(m); }
    root.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1), b)); b.color.set(0x00ff00);
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), b));
    const saved = mergeByMaterial(root);
    const meshes = root.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh[];
    expect(meshes.length).toBe(2);
    expect(saved).toBe(3);
    const box = new THREE.Box3().setFromObject(meshes.find((m) => m.material === a)!);
    expect(box.min.x).toBeCloseTo(4.5); expect(box.max.y).toBeCloseTo(4.5);
  });
});

describe('material dedupe', () => {
  it('merges look-alike materials but keeps protected ones apart', () => {
    const root = new THREE.Group();
    const light = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xff0000 })));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xff0000 })));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), light));
    mergeByMaterial(root, new Set([light]));
    expect(root.children.length).toBe(2);
    expect(root.children.some((m) => (m as THREE.Mesh).material === light)).toBe(true);
  });
  it('folds plain colours into one vertex-coloured material', () => {
    const root = new THREE.Group();
    for (const c of [0xff0000, 0x00ff00, 0x0000ff]) root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })));
    mergeByMaterial(root);
    expect(root.children.length).toBe(1);
    const m = root.children[0] as THREE.Mesh;
    expect((m.material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
    expect(m.geometry.attributes.color.getX(0)).toBe(1);
  });
});

describe('setCastShadow', () => {
  it('toggles cached casters only', () => {
    const root = new THREE.Group();
    const c = new THREE.Mesh(new THREE.BoxGeometry()); c.castShadow = true;
    const n = new THREE.Mesh(new THREE.BoxGeometry()); n.castShadow = false;
    root.add(c, n);
    setCastShadow(root, false); expect(c.castShadow).toBe(false);
    setCastShadow(root, true); expect(c.castShadow).toBe(true); expect(n.castShadow).toBe(false);
  });
});

describe('mergeByMaterial noMerge', () => {
  it('leaves tagged (animated) meshes alone', async () => {
    const THREE = await import('three');
    const { mergeByMaterial } = await import('../render/Batching');
    const root = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); b.position.x = i * 2; root.add(b); }
    const hand = new THREE.Group(); hand.userData.noMerge = true;
    const hm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); hand.add(hm); root.add(hand);
    mergeByMaterial(root);
    expect(hm.parent).toBe(hand);
    expect(hand.parent).toBe(root);
    expect(root.children.filter((c) => (c as THREE.Mesh).isMesh).length).toBe(1);
  });
});
