import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import now from '../../public/data/campus-2026.json';
import places from '../../public/data/campus-places.json';
import osmWorld from '../world/OSMWorld.ts?raw';
import { footing, metric } from '../world/Site';

type V2 = [number, number];
const turned = (w: number, d: number, a: number, x = 100, z = -40): V2[] => ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as V2[]).map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), z + p * Math.sin(a) + q * Math.cos(a)]);

describe('hand-built places', () => {
  it('stand on their footprint with the right side to the front, however it is turned', () => {
    for (const a of [0, 0.3, 1.2, 2.6, -0.9]) { const out: V2 = [-Math.sin(a), Math.cos(a)], f = footing(turned(15, 25, a), [out[0] + 0.3, out[1] - 0.2]); // out of its narrow far side, looked for only roughly
      expect(f.w).toBeCloseTo(15); expect(f.d).toBeCloseTo(25); expect(f.face[0]).toBeCloseTo(out[0]); expect(f.face[1]).toBeCloseTo(out[1]); expect(f.front[0]).toBeCloseTo(100 + out[0] * 12.5); expect(f.front[1]).toBeCloseTo(-40 + out[1] * 12.5); }
  });
  it('take the smallest rectangle round a footprint with a piece sticking out', () => { const f = footing([[0, 0], [40, 0], [40, 12], [24, 12], [20, 18], [16, 12], [0, 12]], [0, 1]); expect(f.w).toBeCloseTo(40); expect(f.d).toBeCloseTo(18); expect(f.front).toEqual([20, 18]); });
  it('run their bricks on from one piece to the next', () => {
    const uv = (x: number) => { const g = metric(new THREE.BoxGeometry(2, 3, 0.3), x, 1.5, 0), n = g.attributes.normal, p = g.attributes.position, u = g.attributes.uv, out: Record<string, number> = {}; for (let i = 0; i < p.count; i++) if (n.getZ(i) > 0.9) out[(p.getX(i) + x).toFixed(1)] = u.getX(i); return out; };
    expect(uv(1)['2.0']).toBeCloseTo(uv(3)['2.0']); expect(uv(1)['2.0'] - uv(1)['0.0']).toBeCloseTo(0.5); // 4 m to a picture
  });
  it('nothing is taken off the map without somebody to draw it', () => {
    const own = (now as unknown as { looks: { ids: string[]; style?: string }[] }).looks.filter((l) => l.style === 'own').flatMap((l) => l.ids), names = places.buildings as Record<string, { name: string; role: string }>;
    const drawn = (id: string) => osmWorld.includes(`'${id}'`) || (names[id] && (osmWorld.includes(`'${names[id].name}'`) || osmWorld.includes(`b.role === '${names[id].role}'`)));
    expect(own.length).toBeGreaterThan(9); expect(own.filter((id) => !drawn(id))).toEqual([]);
  });
});
