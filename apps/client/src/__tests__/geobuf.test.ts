import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuf, quadNormal } from '../world/GeoBuf';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

describe('building faces', () => {
  it('a quad that narrows to a triangle at either end still gets a unit normal', () => {
    for (const q of [[V(0, 0, 0), V(2, 0, 0), V(2, 0, 0), V(0, 1, 0)], [V(0, 0, 0), V(2, 0, 0), V(2, 1, 0), V(0, 0, 0)], [V(0, 0, 0), V(2, 0, 0), V(2, 1, 0), V(0, 1, 0)]])
      expect(quadNormal(q).distanceTo(V(0, 0, 1))).toBeLessThan(1e-9);
  });
  it('faces without area are left out: they would light up as NaN and black out the bloom', () => {
    const b = new GeoBuf(), o = V(0, 0, 0);
    b.tri(o, o, V(1, 0, 0), V(0, 0, 0), [0, 0, 0, 0, 0, 0]); b.quad(o, o, o, o, V(NaN, 0, 0), [0, 0, 0, 0, 0, 0, 0, 0]);
    expect(b.empty).toBe(true);
    b.tri(o, V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), [0, 0, 1, 0, 0, 1]);
    expect(b.idx.length).toBe(3);
  });
});
