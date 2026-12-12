import { describe, expect, it } from 'vitest';
import { clearSave, loadSave, writeSave } from '../gameplay/Save';

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
const data = { gender: 'female' as const, money: 4200, sapa: 0.5, health: 80, time: 9.5, pos: [1, 2, 3] as [number, number, number], stats: { hustles: 2, earned: 3000 } };

describe('Save', () => {
  it('round-trips', () => {
    const s = mem();
    writeSave(data, s);
    const d = loadSave(s)!;
    expect(d.money).toBe(4200);
    expect(d.pos).toEqual([1, 2, 3]);
    expect(d.savedAt).toBeGreaterThan(0);
  });
  it('rejects corrupt saves', () => {
    const s = mem();
    s.setItem('cta.save.v1', '{"v":1,"gender":"x"}');
    expect(loadSave(s)).toBeNull();
    s.setItem('cta.save.v1', 'not json');
    expect(loadSave(s)).toBeNull();
  });
  it('clears', () => {
    const s = mem();
    writeSave(data, s); clearSave(s);
    expect(loadSave(s)).toBeNull();
  });
});
