import { describe, expect, it } from 'vitest';
import { dayOf, monthOf, dateOf } from '../core/Calendar';
import { airAt, dayPlan, describe as say, hold, type Air } from '../gameplay/Weather';

const KEYS = ['cloud', 'gloom', 'rain', 'storm', 'dust', 'heat', 'wind', 'wet', 'pools'] as const;
const from = dayOf('2032-01-01'), YEARS = 20; // clear of the days the story sets

describe('the weather', () => {
  it('is the same every time it is asked', () => {
    for (const d of [3, 40, 977]) for (const h of [0, 7.3, 15.8]) expect(airAt(d, h)).toEqual(airAt(d, h));
  });

  it('rains as often in each month as it does in Lagos', () => {
    const rain = Array(12).fill(0), days = Array(12).fill(0), thunder = Array(12).fill(0);
    for (let d = from; d < from + 365.25 * YEARS; d++) { const m = monthOf(d), r = dayPlan(d).rain; days[m]++; if (r.length) rain[m]++; if (r.some((s) => s.thunder)) thunder[m]++; }
    const real = [1.5, 3, 6.4, 9, 12.4, 16.2, 13.2, 11.6, 12.7, 10.9, 4.9, 1.4], per = rain.map((n) => n / YEARS);
    per.forEach((n, m) => expect(Math.abs(n - real[m]), `month ${m + 1}: ${n}`).toBeLessThan(2));
    expect(thunder[4]).toBeGreaterThan(thunder[7] * 2); expect(thunder[8]).toBeGreaterThan(thunder[7]); // May and September storms, August drizzle
  });

  it('brings dust only from late November to February, worst at dawn, and never with rain', () => {
    let dusty = 0, noon = 0, dawn = 0;
    for (let d = from; d < from + 365 * 6; d++) {
      const p = dayPlan(d); if (!p.dust[0]) continue; dusty++;
      const m = monthOf(d); expect([10, 11, 0, 1]).toContain(m); if (m === 10) expect(dateOf(d).getUTCDate()).toBeGreaterThanOrEqual(20);
      expect(p.rain).toHaveLength(0); expect(p.heat).toBe(0); dawn += airAt(d, 6.5).dust; noon += airAt(d, 14.5).dust;
    }
    expect(dusty / 6).toBeGreaterThan(30); expect(dusty / 6).toBeLessThan(60); expect(dawn).toBeGreaterThan(noon * 1.5);
  });

  it('never jumps: not in a minute, not at midnight', () => {
    const steps: Partial<Record<(typeof KEYS)[number], number>> = {}; let last: Air | null = null, low = 1, high = 0, cold = 99, hot = 0;
    const days = [...Array(40).keys()].map((i) => from + i * 9), pinned = ['2026-10-19', '2026-11-02', '2027-12-05', '2027-12-06', '2030-04-26'].map(dayOf);
    for (const d of [...days, ...pinned]) { last = null; for (let h = -2; h < 27; h += 1 / 60) {
      const a = airAt(d + Math.floor(h / 24), ((h % 24) + 24) % 24);
      if (last) for (const k of KEYS) steps[k] = Math.max(steps[k] ?? 0, Math.abs(a[k] - last[k]));
      for (const k of KEYS) { low = Math.min(low, a[k]); high = Math.max(high, a[k]); }
      cold = Math.min(cold, a.temp); hot = Math.max(hot, a.temp); last = a;
    } }
    expect(low).toBeGreaterThanOrEqual(0); expect(high).toBeLessThanOrEqual(1); expect(cold).toBeGreaterThan(20); expect(hot).toBeLessThan(37);
    for (const k of KEYS) expect(steps[k], k).toBeLessThan(0.17); // a game minute is a second: a downpour still takes several to arrive
  });

  it('clouds over before it rains, and leaves the road wet after', () => {
    const d = dayOf('2026-11-02'), s = dayPlan(d).rain[0];
    expect(airAt(d, s.from).gloom).toBeGreaterThan(0.8); expect(airAt(d, s.from).rain).toBeLessThan(0.05);
    expect(airAt(d, s.from + 0.6).rain).toBeGreaterThan(0.55); expect(airAt(d, s.from + 0.5).wet).toBe(1);
    expect(airAt(d, s.to).rain).toBe(0); expect(airAt(d, s.to + 0.4).wet).toBeGreaterThan(0.6); expect(airAt(d, s.to + 3.2).wet).toBe(0);
  });

  it('gives the days of the story the weather they were written for', () => {
    const at = (iso: string, h: number) => airAt(dayOf(iso), h);
    expect(at('2026-10-19', 17.3)).toMatchObject({ gloom: 0, rain: 0, dust: 0, heat: 0, wet: 0 }); // the first look at the gate
    expect(at('2027-02-15', 13).heat).toBeGreaterThan(0.9);
    expect(at('2027-12-06', 7.2).dust).toBeGreaterThan(0.9);
    expect(at('2029-03-26', 8.2).rain).toBeGreaterThan(0.3);
    expect(at('2030-04-26', 21.5)).toMatchObject({ gloom: 1, storm: 1 }); expect(at('2030-04-27', 1).rain).toBeGreaterThan(0.4); // past midnight
  });

  it('has a name for each', () => {
    const kinds = ['clear', 'cloudy', 'rain', 'storm', 'heat', 'haze'].map((k) => say(hold(k)!(airAt(2, 12)), false).icon);
    expect(kinds).toEqual(['sun', 'cloud', 'rain', 'storm', 'heat', 'haze']); expect(hold('snow')).toBeNull();
    expect(say(hold('clear')!(airAt(2, 22)), true).icon).toBe('moon');
  });
});
