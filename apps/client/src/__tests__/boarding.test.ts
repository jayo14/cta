import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { JUMP, ROLL, RUN, around, braking, scrape } from '../actors/Boarding';
import { DOORS, part } from '../vehicles/Door';
import { SPECS } from '../vehicles/Vehicle';
import { door } from '../core/Noises';

describe('getting in and out', () => {
  it('walks round the car, never through it, by the shorter way', () => {
    const half: [number, number] = [0.9, 2.3], goal: [number, number] = [1.35, -0.2]; let q: [number, number] = [-1.6, -1.4], way = 0; const near = around(q, goal, half).left; expect(near).toBeGreaterThan(3); expect(near).toBeLessThan(6.8);
    for (let i = 0; i < 800; i++) { const { next, left } = around(q, goal, half); if (left < 0.05) break; const d = Math.hypot(next[0] - q[0], next[1] - q[1]), s = Math.min(0.02, d); q = [q[0] + ((next[0] - q[0]) / d) * s, q[1] + ((next[1] - q[1]) / d) * s]; way += s; expect(Math.abs(q[0]) < half[0] + 0.15 && Math.abs(q[1]) < half[1] + 0.15, `${q}`).toBe(false); }
    expect(Math.hypot(q[0] - goal[0], q[1] - goal[1])).toBeLessThan(0.06); expect(way).toBeLessThan(near + 0.5); expect(around([1.6, -1.5], goal, half).next).toEqual(goal);
  });
  it('hurts more the faster it goes, and not at all when it stands', () => { expect(scrape(JUMP)).toBe(0); expect(scrape(RUN)).toBe(0); expect(scrape(RUN + 1)).toBeGreaterThan(0); expect(scrape(ROLL + 0.01) - scrape(ROLL)).toBeLessThan(0.2); expect(scrape(ROLL + 1)).toBeGreaterThan(scrape(ROLL)); expect(scrape(60)).toBeLessThanOrEqual(55); });
  it('every closed car has a driver\'s door, over the driver\'s seat, hinged at its front edge', () => {
    for (const k of ['saloon', 'suv', 'suv08', 'korope'] as const) { const d = DOORS[k]!, z = d.line.map((p) => p[0]), s = SPECS[k]; expect(Math.min(...z)).toBeLessThan(s.seat.z + 0.02); expect(Math.max(...z)).toBeGreaterThan(s.seat.z + 0.55); expect(d.hinge[1]).toBeGreaterThan(Math.max(...z) - 0.12); expect(d.hinge[0]).toBeLessThan(s.half[0] + 0.02); expect(d.handle[0] - Math.min(...z)).toBeLessThan(0.2); }
    expect(DOORS.keke).toBeUndefined();
  });
  it('cuts a sheet along the outline: nothing is lost, nothing is doubled', () => {
    const g = new THREE.PlaneGeometry(2, 2, 7, 5).rotateY(Math.PI / 2).translate(0.9, 0, 0).toNonIndexed(), L: [number, number][] = [[0.5, -0.5], [0.6, 0.2], [0.1, 0.55], [-0.45, 0.4], [-0.4, -0.5]], p = part(g, L, () => 0.5), P = g.attributes.position;
    const area = (a: number[]) => { let s = 0; for (let i = 0; i < a.length; i += 9) s += Math.abs((a[i + 5] - a[i + 2]) * (a[i + 7] - a[i + 1]) - (a[i + 4] - a[i + 1]) * (a[i + 8] - a[i + 2])) / 2; return s; }, shape = Math.abs(L.reduce((s, q, i) => { const r = L[(i + 1) % L.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2, kept = p.keep.flatMap((i) => [P.getX(i), P.getY(i), P.getZ(i)]);
    expect(area(p.door.position)).toBeCloseTo(shape, 4); expect(area(p.door.position) + area(p.stay.position) + area(kept)).toBeCloseTo(4, 4); expect(part(g, L, () => 1.5).door.position.length).toBe(0);
    for (const k of ['normal', 'uv'] as const) expect(p.door[k].length / g.attributes[k].itemSize).toBe(p.door.position.length / 3);
  });
  it('sounds like a door: the thud is longer and lower than the click', () => { const low = (a: Float32Array) => { let n = 0; for (let i = 1; i < 2000; i++) if (a[i] * a[i - 1] < 0) n++; return n; }, thud = door(32000, 'thud'), latch = door(32000, 'latch'); expect(thud.length).toBeGreaterThan(latch.length); expect(low(thud)).toBeLessThan(low(latch)); expect([...thud, ...latch].every(Number.isFinite)).toBe(true); });
});
