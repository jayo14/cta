import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { portrait, TalkShots, type Talk } from '../render/PeopleCamera';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), open = () => 1;
/** which side of the line between them a point is on */
const side = (k: Talk, p: THREE.Vector3) => Math.sign(k.them.clone().sub(k.me).cross(p.clone().sub(k.me)).y);
describe('the camera on people', () => {
  it('shows the speaker over the listener\'s shoulder, and never crosses the line', () => {
    const k: Talk = { me: V(0, 1.6, 0), them: V(0.4, 1.55, 1.6), who: 1 }, t = new TalkShots(); t.start(k, open, V(-1, 1.6, -3)); const seen: number[] = [];
    for (let i = 0; i < 40; i++) { k.who = i < 20 ? 1 : 0; const s = t.update(0.2, k, open), to = i < 21 ? k.them : k.me, from = i < 21 ? k.me : k.them; if (i === 20) continue; expect(s.pos.distanceTo(to)).toBeGreaterThan(s.pos.distanceTo(from)); expect(s.look.distanceTo(to)).toBeLessThan(0.2); seen.push(side(k, s.pos)); expect(s.fov).toBeGreaterThan(12); expect(s.fov).toBeLessThan(41); }
    expect(new Set(seen).size).toBe(1);
  });
  it('waits before it cuts, and comes in front of a wall', () => {
    const k: Talk = { me: V(0, 1.6, 0), them: V(0, 1.6, 1.5), who: 1 }, t = new TalkShots(); t.start(k, open, V(0, 1.6, -3)); t.update(0.1, k, open); k.who = 0; expect(t.update(0.1, k, open).look.z).toBeGreaterThan(1); expect(t.update(2, k, open).look.z).toBeLessThan(0.5);
    const free = t.update(0, k, open).pos.distanceTo(k.me), tight = t.update(0, k, () => 0.6).pos.distanceTo(k.me); expect(tight).toBeLessThan(free * 0.7);
  });
  it('a portrait lens gets longer with distance and stays within reason', () => {
    let last = 99; for (const d of [1, 3, 6, 12, 25]) { const f = portrait(d); expect(f).toBeLessThanOrEqual(last); expect(f).toBeGreaterThan(3); last = f; } expect(portrait(60)).toBeCloseTo(3.2);
  });
});
