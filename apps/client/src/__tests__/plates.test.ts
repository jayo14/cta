import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATES, plateGeometry, plateSpots, plateText } from '../vehicles/Plates';

const blank = () => mergeGeometries([new THREE.BoxGeometry(0.4, 0.13, 0.012).translate(0, -0.15, 2.4), new THREE.BoxGeometry(0.4, 0.13, 0.012).translate(0, 0.16, -2.35)])!;

describe('number plates', () => {
  it('gives every plate on the sheet its own number', () => {
    const all = Array.from({ length: PLATES }, (_, n) => plateText(n));
    expect(new Set(all).size).toBe(PLATES);
    for (const t of all) expect(t).toMatch(/^CTA-\d{3}[A-Z]{2}$/);
    expect(plateText(PLATES + 3)).toBe(plateText(3));
  });
  it('finds the front and rear blanks and sits just proud of them, facing out', () => {
    const [f, r] = plateSpots(blank());
    expect(f.face).toBe(1); expect(f.z).toBeCloseTo(2.409, 3); expect(f.y).toBeCloseTo(-0.15, 3);
    expect(r.face).toBe(-1); expect(r.z).toBeCloseTo(-2.359, 3);
    const n = plateGeometry([f, r], 5).attributes.normal;
    expect(n.getZ(0)).toBeCloseTo(1); expect(n.getZ(4)).toBeCloseTo(-1);
  });
  it('keeps each number inside its own cell of the sheet', () => {
    const cells = [0, 9, PLATES - 1].map((n) => { const uv = plateGeometry(plateSpots(blank()), n).attributes.uv, b = new THREE.Box2(); for (let i = 0; i < uv.count; i++) b.expandByPoint(new THREE.Vector2(uv.getX(i), uv.getY(i))); return b; });
    for (const b of cells) { expect(b.max.x - b.min.x).toBeCloseTo(1 / 8); expect(b.max.y - b.min.y).toBeCloseTo(1 / 16); expect(b.min.y).toBeGreaterThanOrEqual(-1e-6); expect(b.max.y).toBeLessThanOrEqual(1 + 1e-6); }
    expect(cells[0].min.x).toBeCloseTo(0); expect(cells[0].max.y).toBeCloseTo(1); expect(cells[2].max.x).toBeCloseTo(1); expect(cells[2].min.y).toBeCloseTo(0);
  });
});
