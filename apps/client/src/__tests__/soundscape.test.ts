import { describe, it, expect } from 'vitest';
import { applause, dayAmount, soundscapeMix } from '../core/Soundscape';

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

  it('hears only the hall while inside it', () => {
    const m = soundscapeMix({ hour: 12, crowd: 12, genDist: 5, inside: { claps: 1, murmur: 1 } });
    expect(m.birds + m.bed + m.crickets + m.generator).toBe(0); expect(m.claps).toBeGreaterThan(0.5);
    expect(soundscapeMix({ hour: 12, crowd: 0, genDist: Infinity }).claps).toBe(0);
  });

  it('claps evenly, from end to start', () => {
    let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    const [L, R] = applause(16000, 3, 60, rnd), loud = (d: Float32Array, a: number, b: number) => Math.sqrt(d.slice(a, b).reduce((s, x) => s + x * x, 0) / (b - a));
    for (const d of [L, R]) {
      expect(d.every(Number.isFinite)).toBe(true); expect(Math.max(...d)).toBeLessThanOrEqual(1);
      const whole = loud(d, 0, d.length); expect(whole).toBeGreaterThan(0.03);
      for (let i = 0; i < 6; i++) expect(loud(d, i * 8000, (i + 1) * 8000) / whole, `half second ${i}`).toBeGreaterThan(0.7);
      expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThan(0.5);
    }
  });
});
