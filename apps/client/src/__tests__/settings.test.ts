import { describe, it, expect } from 'vitest';
import { Settings, sanitize, DEFAULTS, SETTINGS_KEY } from '../core/Settings';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe('Settings', () => {
  it('clamps and drops bad values', () => {
    const s = sanitize({ fov: 400, volMaster: -1, quality: 'ultra', invertY: 'yes', mouse: NaN, junk: 1 });
    expect(s.fov).toBe(90); expect(s.volMaster).toBe(0);
    expect(s.quality).toBe(DEFAULTS.quality); expect(s.invertY).toBe(false); expect(s.mouse).toBe(DEFAULTS.mouse);
    expect((s as any).junk).toBeUndefined();
  });
  it('persists changes and reloads them', () => {
    const st = mem();
    const a = new Settings(st);
    a.set({ volAmbience: 0.25, quality: 'low' });
    expect(JSON.parse(st.m.get(SETTINGS_KEY)!).volAmbience).toBe(0.25);
    const b = new Settings(st);
    expect(b.get('volAmbience')).toBe(0.25); expect(b.get('quality')).toBe('low');
  });
  it('notifies only the keys that changed', () => {
    const s = new Settings(mem());
    const seen: string[][] = [];
    s.subscribe((_, c) => seen.push(c));
    expect(seen[0].length).toBe(Object.keys(DEFAULTS).length); // initial call carries every key
    s.set({ fov: 75, mouse: DEFAULTS.mouse });
    s.set({ fov: 75 });
    expect(seen.slice(1)).toEqual([['fov']]);
  });
  it('survives corrupt storage', () => {
    const st = mem(); st.m.set(SETTINGS_KEY, '{not json');
    expect(new Settings(st).values).toEqual(DEFAULTS);
  });
});
