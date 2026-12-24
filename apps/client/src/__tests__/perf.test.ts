import { describe, it, expect } from 'vitest';
import { FrameStats } from '../ui/PerfOverlay';

describe('frame stats', () => {
  it('averages frame times into fps', () => {
    const s = new FrameStats();
    for (let i = 0; i < 10; i++) s.push(16.67);
    expect(s.fps).toBeCloseTo(60, 0);
  });
  it('reports the slow tail as a percentile', () => {
    const s = new FrameStats();
    for (let i = 0; i < 99; i++) s.push(10);
    s.push(50);
    expect(s.pct(0.5)).toBe(10);
    expect(s.pct(0.99)).toBe(50);
  });
  it('keeps a rolling window', () => {
    const s = new FrameStats(3);
    [100, 10, 10, 10].forEach((t) => s.push(t));
    expect(s.count).toBe(3);
    expect(s.avg).toBe(10);
  });
});
