import { describe, expect, it } from 'vitest';
import { PACE, Stride } from '../actors/Stride';
import { Gait, gaitWeights, type GaitSet, type Step } from '../anim/Gait';

const dt = 1 / 60, go = (s: Stride, secs: number, x: number, z: number, speed: number, more = {}) => { let far = 0; for (let t = 0; t < secs; t += dt) { s.update(dt, { x, z, speed, grounded: true, ...more }); far += s.speed * dt; } return far; };
describe('changing speed and direction on foot', () => {
  it('jogs within half a second, sprints within a second and a half, and needs a few steps to stop', () => {
    const s = new Stride(); go(s, 0.45, 0, 1, PACE.jog); expect(s.speed).toBeCloseTo(PACE.jog, 1); go(s, 0.8, 0, 1, PACE.sprint); expect(s.speed).toBeGreaterThan(6.8);
    const far = go(s, 1.2, 0, 0, 0); expect(s.speed).toBe(0); expect(far).toBeGreaterThan(1.2); expect(far).toBeLessThan(3);
    go(s, 0.6, 0, 1, PACE.jog); const short = go(s, 1, 0, 0, 0); expect(short).toBeLessThan(0.8);
  });
  it('turns wider the faster it goes', () => {
    const wide = (v: number) => { const s = new Stride(); go(s, 2.5, 0, 1, v); let x = 0; for (let t = 0; t < 0.7; t += dt) { s.update(dt, { x: 1, z: 0, speed: v, grounded: true }); if (Math.abs(s.yaw - Math.PI / 2) < 0.05) break; x += s.vel.z * dt; } return x; };
    expect(wide(PACE.sprint)).toBeGreaterThan(wide(PACE.jog) * 1.5); expect(wide(PACE.walk)).toBeLessThan(0.3);
  });
  it('swings round on the heel when sent straight back at speed, without running a circle', () => {
    const s = new Stride(); go(s, 2, 0, 1, PACE.sprint); let side = 0, turned = false; for (let t = 0; t < 1.6; t += dt) { s.update(dt, { x: 0, z: -1, speed: PACE.sprint, grounded: true }); turned ||= s.pivot; side = Math.max(side, Math.abs(s.vel.x)); } expect(turned).toBe(true); expect(side).toBeLessThan(1.2); expect(s.vel.z).toBeLessThan(-3); expect(Math.abs(Math.abs(s.yaw) - Math.PI)).toBeLessThan(0.1);
  });
  it('from a stand it faces the way before it goes', () => {
    const s = new Stride(); s.update(dt, { x: 0, z: -1, speed: PACE.jog, grounded: true }); go(s, 0.1, 0, -1, PACE.jog); expect(s.speed).toBeLessThan(0.8); go(s, 0.5, 0, -1, PACE.jog); expect(s.vel.z).toBeLessThan(-3); expect(Math.abs(s.vel.x)).toBeLessThan(0.2);
  });
  it('keeps its speed in the air, and can go sideways while it faces somebody', () => {
    const s = new Stride(); go(s, 2, 0, 1, PACE.sprint); go(s, 0.5, 0, -1, PACE.sprint, { grounded: false }); expect(s.vel.z).toBeGreaterThan(3.5);
    const t = new Stride(); go(t, 1, 1, 0, 2, { face: 0 }); expect(t.yaw).toBeCloseTo(0); expect(t.left).toBeCloseTo(2, 1); expect(t.ahead).toBeCloseTo(0, 1);
  });
});

const set: GaitSet = { idle: 'i', walk: 'w', jog: 'j', sprint: 's', back: 'b', left: 'l', right: 'r', crouch: 'c', crouchWalk: 'd' };
const steps = new Map<string, Step>(([['i', 0, 0, 2], ['w', 0, 1.2, 1.3], ['j', 0, 3.6, 0.9], ['s', 0, 6.6, 0.67], ['b', 0, -1.2, 1], ['l', 1, 0, 1], ['r', -1, 0, 1], ['c', 0, 0, 2], ['d', 0, 0.9, 1.6]] as [string, number, number, number][]).map(([name, a, b, dur]) => [name, { name, dur, v: [a, b], phase: 0 }]));
describe('which clips the legs show', () => {
  it('always add up to one whole person', () => { for (let v = 0; v < 8; v += 0.13) for (const w of [{ ahead: v, left: 0 }, { ahead: -v, left: v / 2, strafe: true }, { ahead: v, left: 0, crouch: 0.4 }, { ahead: 0, left: -v, strafe: true, crouch: 1 }]) { let sum = 0; for (const k of gaitWeights(set, steps, w).weights.values()) sum += k; expect(sum).toBeCloseTo(1, 2); } });
  it('the cadence stays human at every speed', () => { for (let v = 0.4; v <= 7; v += 0.2) { const { cycle } = gaitWeights(set, steps, { ahead: v, left: 0 }), per = v / cycle; expect(per, `${v}`).toBeGreaterThan(v < 1 ? 0.2 : 0.5); expect(per, `${v}`).toBeLessThan(1.75); } });
  it('faster shows faster clips', () => { const w = (v: number) => gaitWeights(set, steps, { ahead: v, left: 0 }).weights; expect(w(0).get('i')).toBeCloseTo(1); expect(w(1.2).get('w')).toBeCloseTo(1); expect(w(3.6).get('j')).toBeCloseTo(1); expect(w(7).get('s')).toBeCloseTo(1); expect(gaitWeights(set, steps, { ahead: 0, left: 1, strafe: true }).weights.get('l')).toBeGreaterThan(0.9); });
  it('exists without any clips', () => { const g = new Gait(new Map(), steps, set); g.start(0); g.update(dt, { ahead: 3, left: 0 }); expect(g.main).toBe('j'); expect(g.phase).toBeGreaterThan(0); });
});

describe('the stride is driven by ground distance', () => {
  it('one cycle covers exactly the ground the body does, at every pace and direction', () => {
    for (const wish of [{ ahead: 1.2, left: 0 }, { ahead: 3.6, left: 0 }, { ahead: 7, left: 0 }, { ahead: -1.2, left: 0, strafe: true }, { ahead: 0, left: 1, strafe: true }, { ahead: 0.9, left: 0, crouch: 1 }]) {
      const g = new Gait(new Map(), steps, set); g.start(0);
      const v = Math.hypot(wish.ahead, wish.left), { cycle } = gaitWeights(set, steps, wish);
      let turned = 0, last = g.phase;
      for (let t = 0; t < 20; t += dt) { g.update(dt, wish); let d = g.phase - last; if (d < -Math.PI) d += Math.PI * 2; turned += d; last = g.phase; }
      const covered = (turned / (Math.PI * 2)) * cycle;
      expect(Math.abs(covered - v * 20), JSON.stringify(wish)).toBeLessThan(0.02);
    }
  });
  it('creeping does not spin the phase, and the switch brings the old behaviour back', async () => {
    const { ANIM, setAnimFlag } = await import('../anim/Flags');
    const creep = () => { const g = new Gait(new Map(), steps, set); g.start(0); g.update(dt, { ahead: 0.2, left: 0 }); return g.cadence; };
    expect(creep()).toBeLessThan(0.2);
    setAnimFlag('gait', false); expect(creep()).toBeGreaterThan(1); setAnimFlag('gait', true);
    expect(ANIM.gait).toBe(true);
  });
});
