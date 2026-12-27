import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { layoutBays, parkedTier } from '../world/ParkedCars';
import source from '../world/ParkedCars.ts?raw';
import { InstancedProp, poseMatrix } from '../render/Instancing';

describe('layoutBays', () => {
  const lot: [number, number][] = [[0, 0], [40, 0], [40, 30], [0, 30]];
  it('fits bays inside the lot in back-to-back rows', () => {
    const bays = layoutBays(lot, () => true, () => 0.5, 1);
    // 40 m rows of 2.6 m bays (≈14 per row), 30 m depth fits two double rows (17 m period) → 3 rows
    expect(bays.length).toBeGreaterThanOrEqual(14 * 3);
    for (const b of bays) { expect(b.x).toBeGreaterThan(0); expect(b.x).toBeLessThan(40); expect(b.z).toBeGreaterThan(0); expect(b.z).toBeLessThan(30); }
    // all bays face along ±z (rows along the 40 m edge)
    for (const b of bays) expect(Math.abs(Math.sin(b.yaw))).toBeLessThan(1e-6);
  });
  it('skips blocked ground and respects fill', () => {
    expect(layoutBays(lot, (x) => x > 20, () => 0.5, 1).every((b) => b.x > 20)).toBe(true);
    const none = layoutBays(lot, () => true, () => 0.9, 0.5);
    expect(none.length).toBeGreaterThan(0);
    expect(none.every((b) => !b.occupied)).toBe(true);
  });
  it('returns nothing for a lot smaller than one bay', () => {
    expect(layoutBays([[0, 0], [2, 0], [2, 2], [0, 2]], () => true)).toEqual([]);
  });
});

describe('parkedTier', () => {
  it('is always the car itself, never a box: detailed close by, its shell from there to the horizon', () => {
    expect([10, 60, 400, Infinity].map((d) => parkedTier(d, true))).toEqual([0, 1, 1, 1]);
    expect([10, 60, 400, Infinity].map((d) => parkedTier(d, false))).toEqual([0, 0, 0, 0]);
    expect(source).not.toMatch(/BoxGeometry/);
  });
});

describe('InstancedProp', () => {
  it('stands the same prop in other places without a second copy of its geometry', () => {
    const paint = new THREE.MeshPhysicalMaterial(), g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), paint), new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshStandardMaterial({ color: 0x222222 })));
    const one = new InstancedProp(g, [], { paint, collapse: true, castShadow: false }), two = new InstancedProp(one, [poseMatrix(5, 0, 0), poseMatrix(9, 0, 0)], { colors: [0xff0000, 0x0000ff] });
    expect(two.meshes.map((m) => m.geometry)).toEqual(one.meshes.map((m) => m.geometry)); expect(two.meshes.map((m) => m.count)).toEqual([2, 2]); expect(two.meshes.every((m) => !m.castShadow)).toBe(true);
    const c = new THREE.Color(), painted = two.meshes.find((m) => m.instanceColor)!; two.setVisible(0, false); two.flush(); painted.getColorAt(0, c);
    expect(painted.count).toBe(1); expect(c.getHex()).toBe(0x0000ff);
  });
});
