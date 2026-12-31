import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { almondTree, ballTree, hedge, mastTree, palmTree, pineTree, shadeTree, shrub, type Plant } from '../world/Trees';

const KINDS: [string, (seed: number) => Plant, tall: [number, number], wide: [number, number]][] = [ // metres, from the sources in docs/ASSET_RESEARCH.md and the drone video
  ['shade', shadeTree, [5, 11], [7, 14]], ['almond', almondTree, [7.5, 11.5], [6, 11]], ['pine', pineTree, [12.5, 20], [4, 11]], ['mast', mastTree, [10, 16], [1.8, 5.5]], ['palm', palmTree, [7, 14.5], [5, 9.5]], ['ball', ballTree, [2.6, 3.8], [1.8, 3.4]], ['hedge', hedge, [0.6, 1.4], [1.9, 3]], ['shrub', shrub, [0.6, 1.7], [1, 2.4]],
];
const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3()); return { tall: g.boundingBox!.max.y, wide: Math.max(s.x, s.z) }; }, tris = (g: THREE.BufferGeometry) => (g.index?.count ?? g.attributes.position.count) / 3;

describe('plants', () => {
  it('grow to the size of the real ones', () => {
    for (const [name, grow, tall, wide] of KINDS) for (const seed of [2, 5, 12, 25]) { const s = size(grow(seed).leaves), on = `${name} ${seed}: ${s.tall.toFixed(1)} high, ${s.wide.toFixed(1)} wide`; expect(s.tall, on).toBeGreaterThan(tall[0]); expect(s.tall, on).toBeLessThan(tall[1]); expect(s.wide, on).toBeGreaterThan(wide[0]); expect(s.wide, on).toBeLessThan(wide[1]); }
  });
  it('are the same every time, and sound: no point lost, lit from nowhere or outside the leaf sheet', () => {
    for (const [name, grow] of KINDS) {
      const a = grow(7), b = grow(7); expect([...a.leaves.attributes.position.array.slice(0, 60)], name).toEqual([...b.leaves.attributes.position.array.slice(0, 60)]);
      for (const g of [a.leaves, a.lite, a.proxy, a.wood]) { if (!g) continue; const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { if (!Number.isFinite(P.getX(i) + P.getY(i) + P.getZ(i)) || Math.abs(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) - 1) > 0.02) throw new Error(`${name}: point ${i}`); if (g !== a.wood && U && (U.getX(i) < 0 || U.getX(i) > 1 || U.getY(i) < 0 || U.getY(i) > 1)) throw new Error(`${name}: picture of point ${i}`); } }
    }
  });
  it('stay cheap: under 1500 triangles close by, fewer leaves in the middle distance, a few hundred in the far one', () => {
    for (const [name, grow] of KINDS) { const p = grow(4), all = tris(p.leaves) + (p.wood ? tris(p.wood) : 0); expect(all, name).toBeLessThan(1500); if (p.lite) expect(tris(p.lite), name).toBeLessThan(tris(p.leaves) * 0.7); expect(tris(p.proxy), name).toBeLessThan(420); }
  });
});
