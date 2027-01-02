import { describe, expect, it } from 'vitest';
import now from '../../public/data/campus-2026.json';
import osm from '../../public/data/campus-osm.json';
import { pointInPolygon } from '../core/math';

type V2 = [number, number];
const built = (osm.features as unknown as { t: string; id: number; pts?: V2[] }[]).filter((f) => f.t === 'building' && f.pts);
describe('what the drone video shows growing', () => {
  it('single trees stand outside every building', () => { for (const [kind, x, z] of now.trees as [string, number, number, number][]) expect(built.filter((b) => pointInPolygon(x, z, b.pts!)).map((b) => b.id), `${kind} at ${x}, ${z}`).toEqual([]); });
  it('the ground before the auditorium and the statue lawn stay open', () => { for (const [x, z] of [[20, 75], [-305, 350]]) expect(now.open.some((p) => pointInPolygon(x, z, p as V2[]))).toBe(true); });
});
