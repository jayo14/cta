import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GREETING_LINES, partOfDay, way } from '../core/Greetings';
import { Greeting, line } from '../actors/Greeting';
import { hands } from '../core/Noises';

const figure = (x: number, yaw: number) => { const root = new THREE.Group(), model = new THREE.Group(); root.position.set(x, 0, 0); root.add(model); return { root, model, map: {}, yaw, gaze: { to: null }, build: undefined, move() {} } as never; };

describe('greetings', () => {
  it('men dap men, women hug women, others get a wave, and elders respect', () => {
    expect(way('male', { female: false, role: 'student' })).toBe('dap'); expect(way('female', { female: true, role: 'student' })).toBe('hug');
    expect(way('male', { female: true, role: 'student' })).toBe('wave'); expect(way('female', { female: false, role: 'student' })).toBe('wave');
    for (const role of ['lecturer', 'elder', 'trader', 'guard', 'cleaner', 'driver', 'staff'] as const) for (const g of ['male', 'female'] as const) expect(way(g, { female: g === 'female', role })).toBe('respect');
    expect(way('male', { female: false, role: 'student' }, false)).toBe('wave'); // under an umbrella
  });
  it('has lines for both, with nobody else\'s words', () => { for (const [w, l] of Object.entries(GREETING_LINES)) { expect(l.them.length).toBeGreaterThan(2); if (w !== 'hug') expect(l.Dare.length).toBeGreaterThan(0); if (w !== 'dap') expect(l.Favour.length).toBeGreaterThan(0); for (const s of l.Favour) expect(s).not.toMatch(/'(m|s|re|ll|ve|t)\b/); } });
  it('knows the time of day', () => { expect([6, 11.9, 12, 15.9, 16, 22, 2].map(partOfDay)).toEqual(['morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening', 'evening']); });
  it('brings two people together and apart again, facing each other, in time', () => {
    for (const kind of ['dap', 'hug'] as const) for (const far of [0.8, 1.2, 2.6]) {
      const g = new Greeting(figure(0, 1), figure(far, 2), kind); let t = 0, near = 9, was = far; const heard: string[] = []; (g as unknown as { sound: (s: string) => void }).sound = (s) => heard.push(s);
      while (g.step(1 / 60) && t < 9) { t += 1 / 60; const d = g.spot(0).distanceTo(g.spot(1)); near = Math.min(near, d); expect(Math.abs(d - was)).toBeLessThan(0.07); was = d; }
      expect(t).toBeLessThan(4); expect(near).toBeGreaterThan(0.33); expect(near).toBeLessThan(0.62); expect(was).toBeGreaterThan(0.9); expect(heard).toEqual(kind === 'dap' ? ['slap', 'pat', 'pat', 'snap'] : ['pat', 'pat']);
      expect(g.yaw(0)).toBeCloseTo(Math.PI / 2, 1); expect(Math.cos(g.yaw(0) - g.yaw(1))).toBeCloseTo(-1, 2);
    }
  });
  it('eases along a line of points', () => { const k: [number, number][] = [[0, 0], [1, 2], [3, 1]]; expect(line(k, -1)).toBe(0); expect(line(k, 0.5)).toBeCloseTo(1); expect(line(k, 9)).toBe(1); });
  it('makes hands that sound: short, clean, a snap higher than a pat', () => {
    let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, cross = (a: Float32Array) => { let n = 0; for (let i = 1; i < 1500; i++) if (a[i] * a[i - 1] < 0) n++; return n; };
    const [slap, pat, snap] = (['slap', 'pat', 'snap'] as const).map((k) => hands(32000, k, rnd)); for (const a of [slap, pat, snap]) { expect(a.every(Number.isFinite)).toBe(true); expect(Math.abs(a[a.length - 1])).toBeLessThan(0.05); } expect(cross(snap)).toBeGreaterThan(cross(slap)); expect(cross(slap)).toBeGreaterThan(cross(pat));
  });
});
