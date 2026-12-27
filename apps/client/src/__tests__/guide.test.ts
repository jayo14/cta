import { describe, expect, it } from 'vitest';
import { Guide, THERE } from '../core/Guide';
import { RoadGraph } from '../world/RoadGraph';

const roads = () => { const g = new RoadGraph(); g.addPolyline([[0, 0], [100, 0], [100, 100]], 6, 'residential', false); g.finalize(); return g; };

describe('the way to a target', () => {
  it('goes along the roads and gets shorter as you walk it', () => {
    const g = new Guide(roads()); g.set({ x: 104, z: 96, name: 'Library' });
    expect(g.update(0.016, 0, 4)).toBe(false); expect(g.path!.length).toBeGreaterThan(3);
    const far = g.left(0, 4); expect(far).toBeGreaterThan(190); expect(far).toBeLessThan(215);
    g.update(0.016, 50, 2); expect(g.left(50, 2)).toBeLessThan(far - 40);
  });

  it('is planned again only after some steps or some time', () => {
    let plans = 0; const g = new Guide({ route: () => { plans++; return [[0, 0], [90, 0]]; } }); g.set({ x: 90, z: 3 });
    for (let i = 0; i < 60; i++) g.update(1 / 60, i * 0.05, 0);
    expect(plans).toBe(1); g.update(1 / 60, 14, 0); expect(plans).toBe(2);
    for (let i = 0; i < 100; i++) g.update(1 / 60, 14, 0); expect(plans).toBe(3);
  });

  it('forgets your own target on arrival, but never the one of a mission', () => {
    const own = new Guide(roads(), true), job = new Guide(roads()), at = { x: 100, z: 50 };
    own.set(at); job.set(at);
    expect(own.update(0.1, 100, 50 + THERE + 3)).toBe(false); expect(own.update(0.1, 100, 45)).toBe(true); expect(own.to).toBeNull(); expect(own.path).toBeNull();
    expect(job.update(0.1, 100, 45)).toBe(false); expect(job.to).toBe(at);
    own.set({ ...at, r: 40 }); expect(own.update(0.1, 100, 85)).toBe(true); // a big building: its wall is near enough
  });

  it('is a straight line where no road leads', () => {
    const g = new Guide({ route: () => null }); g.set({ x: 30, z: 40 }); g.update(0.1, 0, 0);
    expect(g.path).toBeNull(); expect(g.left(0, 0)).toBe(50);
  });
});
