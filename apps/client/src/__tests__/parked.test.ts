import { describe, it, expect } from 'vitest';
import { layoutBays, parkedTier } from '../world/ParkedCars';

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
  it('steps down from the detailed car to the shell to the box', () => {
    expect([10, 60, 400].map((d) => parkedTier(d, true))).toEqual([0, 1, 2]);
    expect([10, 60, 400].map((d) => parkedTier(d, false))).toEqual([0, 2, 2]);
    expect(parkedTier(Infinity, true)).toBe(2);
  });
});
