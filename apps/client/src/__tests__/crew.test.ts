import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Crew } from '../actors/Crew';
import { cast } from '../people/Looks';

const somebody = (x = 0, z = 0) => ({ position: new THREE.Vector3(x, 0, z), humanoid: { yaw: 0 }, state: 'walk', crew: null }) as any;
describe('friends who walk together', () => {
  it('keep apart from each other, walking and standing', () => {
    for (const n of [2, 3, 5, 6]) for (const state of ['walk', 'idle']) {
      const all = Array.from({ length: n }, () => somebody(3, 4)), c = new Crew(all); all[0].state = state; all[0].humanoid.yaw = 0.7; const at = all.map((m) => c.slot(m, new THREE.Vector3()));
      expect(at[0].distanceTo(all[0].position)).toBeLessThan(0.01); for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(at[i].distanceTo(at[j]), `${n} ${state} ${i} ${j}`).toBeGreaterThan(0.6);
      if (state === 'idle') { const mid = c.middle(new THREE.Vector3()); for (const p of at) expect(p.distanceTo(mid)).toBeCloseTo(0.5 + n * 0.09, 2); }
    }
  });
  it('take turns talking, and break up when only one is left', () => {
    const all = [somebody(), somebody(), somebody()], c = new Crew(all), heard = new Set(); for (let i = 0; i < 3000; i++) { c.update(1 / 20); if (c.speaker) heard.add(c.speaker); } expect(heard.size).toBe(3);
    c.drop(all[0]); expect(c.lead).toBe(all[1]); expect(all[0].crew).toBeNull(); c.drop(all[1]); expect(all[2].crew).toBeNull(); expect(c.members.length).toBe(0);
  });
  it('the press group all wear the same colour on the same day', () => {
    for (const day of [1, 2, 3, 4, 5]) expect(new Set(Array.from({ length: 30 }, (_, i) => cast('press', i % 2 ? 'male' : 'female', i, { day }).wear.find((w) => w.id === 'shirt_tuck')!.a)).size).toBe(1);
    expect(cast('press', 'male', 1, { day: 2 }).wear.find((w) => w.id === 'shirt_tuck')!.a).toBe(0xf1efe9);
  });
});
