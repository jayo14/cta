import { describe, it, expect } from 'vitest';
import { dayAmount, soundscapeMix } from '../core/Soundscape';

describe('soundscape mix', () => {
  it('swaps birds for crickets at night', () => {
    const noon = soundscapeMix({ hour: 12, crowd: 0, genDist: Infinity });
    const night = soundscapeMix({ hour: 23, crowd: 0, genDist: Infinity });
    expect(noon.birds).toBeGreaterThan(0); expect(noon.crickets).toBe(0);
    expect(night.birds).toBe(0); expect(night.crickets).toBeGreaterThan(0);
    expect(dayAmount(6)).toBeCloseTo(0.5); expect(dayAmount(18.5)).toBeCloseTo(0.5);
  });
  it('crowd grows with nearby people and saturates', () => {
    const g = (n: number) => soundscapeMix({ hour: 12, crowd: n, genDist: Infinity }).crowd;
    expect(g(0)).toBe(0); expect(g(6)).toBeGreaterThan(0); expect(g(12)).toBe(g(40));
  });
  it('generator fades with distance and is silent far away', () => {
    const g = (d: number) => soundscapeMix({ hour: 12, crowd: 0, genDist: d }).generator;
    expect(g(3)).toBeGreaterThan(g(15)); expect(g(15)).toBeGreaterThan(g(40)); expect(g(50)).toBe(0);
  });
});
