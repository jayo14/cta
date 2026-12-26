import { describe, it, expect } from 'vitest';
import { applause, dayAmount, patter, soundscapeMix, thunder } from '../core/Soundscape';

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

  it('gives way to the rain, and drums on whatever roof is overhead', () => {
    const at = (hour: number, w: object) => soundscapeMix({ hour, crowd: 12, genDist: Infinity, ...w }), dry = at(8, {}), wet = at(8, { rain: 0.8, wind: 0.6, wet: 1 }), room = at(8, { rain: 0.8, wind: 0.6, wet: 1, roof: 1 });
    expect(dry.wash + dry.drops + dry.zinc + dry.wind + dry.frogs).toBe(0);
    expect(wet.birds).toBe(0); expect(wet.crowd).toBeLessThan(dry.crowd); expect(wet.wash).toBeGreaterThan(0.5); expect(wet.zinc).toBe(0);
    expect(room.zinc).toBeGreaterThan(0.5); expect(room.drops).toBe(0); expect(room.wash).toBeLessThan(wet.wash);
    expect(at(22, { wet: 0.9 }).frogs).toBeGreaterThan(0.5); expect(at(22, { wet: 1, rain: 0.8 }).frogs).toBe(0); expect(at(12, { wet: 0.9 }).frogs).toBe(0);
  });

  const seeded = (k = 7) => () => (k = (k * 16807) % 2147483647) / 2147483647, rms = (d: Float32Array, a = 0, b = d.length) => Math.sqrt(d.slice(a, b).reduce((s, x) => s + x * x, 0) / (b - a));
  it('makes rain that loops without a gap', () => {
    for (const zinc of [false, true]) for (const d of patter(11025, 3, 200, zinc, seeded())) {
      expect(d.every(Number.isFinite)).toBe(true); expect(d.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(1);
      const whole = rms(d); for (let i = 0; i < 6; i++) expect(rms(d, i * 5512, (i + 1) * 5512) / whole).toBeGreaterThan(0.5);
    }
  });

  it('lets thunder arrive as late as it is far, roll as long as the channel is deep, and lose its edge on the way', () => {
    const channel = (from: number, to: number) => { const at: number[] = [], r = seeded(11); for (let i = 0; i <= 300; i++) at.push((r() - 0.5) * 30, 700 + (r() - 0.5) * 30, from + ((to - from) * i) / 300); return [{ at, power: 1 }]; };
    const near = thunder(11025, channel(400, 1800), seeded()), far = thunder(11025, channel(3600, 5000), seeded()), across = thunder(11025, channel(-300, 300), seeded());
    expect(near.wait).toBeCloseTo(Math.hypot(400, 700) / 343, 0); expect(far.wait).toBeGreaterThan(9.5);
    const length = (t: typeof near) => { const d = t.sound[0]; let i = d.length - 1; while (Math.abs(d[i]) < 0.02) i--; return i / 11025; };
    expect(length(near)).toBeGreaterThan(length(across)); // a channel that leads away takes longer to be heard than one overhead
    const edge = (t: typeof near) => { const d = t.sound[0]; let s = 0; for (let i = 1; i < d.length; i++) s += (d[i] - d[i - 1]) ** 2; return Math.sqrt(s / d.length) / rms(d); };
    expect(edge(near)).toBeGreaterThan(edge(far) * 1.5);
    for (const d of [...near.sound, ...far.sound]) { expect(d.every(Number.isFinite)).toBe(true); expect(d.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(1.0001); expect(Math.abs(d[d.length - 1])).toBeLessThan(0.01); }
  });
});
