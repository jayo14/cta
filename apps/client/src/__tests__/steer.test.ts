import { describe, expect, it } from 'vitest';
import { arriveSpeed, sidestep } from '../actors/Steer';

describe('steering', () => {
  it('eases off into a stop, never below a shuffle', () => {
    expect(arriveSpeed(5, 1.4)).toBe(1.4);
    expect(arriveSpeed(0.5, 1.4)).toBeCloseTo(0.8);
    expect(arriveSpeed(0.05, 1.4)).toBe(0.35);
  });
  it('goes round whoever is ahead, away from their side', () => {
    const go = (x: number, z: number) => sidestep(0, 0, 0, 1, [{ x, z }]); // walking +Z, whose left is +X
    expect(go(0.3, 1)).toBeLessThan(0);
    expect(go(-0.3, 1)).toBeGreaterThan(0);
    expect(go(0, 1)).toBeLessThan(0);
    expect(go(0, -1)).toBe(0);
    expect(go(2, 1)).toBe(0);
    expect(go(0, 5)).toBe(0);
  });
});
