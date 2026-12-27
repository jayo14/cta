import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ALL, groups, L, Physics, RAPIER } from '../physics/Physics';
import { feel } from '../actors/Obstacle';
import { CharacterBody } from '../actors/CharacterBody';

describe('CharacterBody', () => {
  it('survives being disposed twice, and the world goes on', async () => {
    const p = new Physics(); await p.init();
    const a = new CharacterBody(p, new THREE.Vector3()), b = new CharacterBody(p, new THREE.Vector3(3, 0, 0));
    p.world.step(); a.dispose(); a.dispose();
    expect(p.world.bodies.len()).toBe(1);
    expect(() => { b.move(1, 0, 1 / 60); p.world.step(); }).not.toThrow();
  });

  const DT = 1 / 60, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const place = async (boxes: [number, number, number, number, number, number][] = []) => { const p = new Physics(); await p.init(); const b = p.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => p.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setCollisionGroups(groups(L.WORLD, ALL)), b); box(0, -1, 0, 50, 1, 50); for (const q of boxes) box(...q); return p; };
  const run = (p: Physics, n: number, f: () => void) => { for (let i = 0; i < n; i++) { f(); p.world.step(p.eventQueue); } };
  it('stands on the ground for as long as it likes, even if it starts a little way into it', async () => {
    const p = await place(), b = new CharacterBody(p, V(0, -0.1, 0)); run(p, 400, () => b.move(0, 0, DT)); expect(b.feet.y).toBeGreaterThan(-0.03); expect(b.feet.y).toBeLessThan(0.05); expect(b.grounded).toBe(true); b.dispose();
  });
  it('nobody climbs onto anybody: people go round, and give way by their weight', async () => {
    const p = await place(), a = new CharacterBody(p, V(0, 0, 0)), o = new CharacterBody(p, V(0.05, 0, 1.2)); o.weight = 3; let high = 0; run(p, 90, () => { a.move(0, 4, DT); o.move(0, 0, DT); high = Math.max(high, a.feet.y); expect(Math.hypot(a.feet.x - o.feet.x, a.feet.z - o.feet.z)).toBeGreaterThan(0.36); });
    expect(high).toBeLessThan(0.06); expect(a.bump!.who).toBe(o); expect(a.bump!.speed).toBeGreaterThan(2); expect(o.feet.z).toBeGreaterThan(1.25); a.dispose(); o.dispose();
  });
  it('crouches under what it cannot stand up under', async () => {
    const p = await place([[0, 1.6, 3, 2, 0.3, 1]]), b = new CharacterBody(p, V(0, 0, 0)); run(p, 60, () => b.move(0, 3, DT)); expect(b.feet.z).toBeLessThan(1.8); b.crouch(true); expect(b.feet.y).toBeCloseTo(0, 1); run(p, 40, () => b.move(0, 3, DT)); expect(b.feet.z).toBeGreaterThan(2.4); expect(b.crouch(false)).toBe(false); run(p, 60, () => b.move(0, 3, DT)); expect(b.crouch(false)).toBe(true); expect(b.feet.y).toBeCloseTo(0, 1); b.dispose();
  });
  it('tells what can be vaulted, slid over, climbed, and what cannot', async () => {
    const p = await place([[0, 0.45, 5, 2, 0.45, 0.12], [10, 0.5, 5, 2, 0.5, 0.9], [20, 0.55, 7, 2, 0.55, 2.2], [30, 0.95, 7, 2, 0.95, 2.2], [40, 2, 7, 2, 2, 2.2], [-10, 0.1, 5, 2, 0.1, 0.5]]); p.world.step(); const at = (x: number) => feel(p, V(x, 0, 4.2), V(0, 0, 1), 1);
    expect(at(0)!.kind).toBe('over'); expect(at(0)!.high).toBeCloseTo(0.9, 1); expect(at(0)!.land.y).toBeCloseTo(0, 1); expect(at(0)!.land.z).toBeGreaterThan(5.3); expect(at(10)!.kind).toBe('slide'); expect(at(20)!.kind).toBe('up'); expect(at(20)!.land.y).toBeCloseTo(1.1, 1); expect(at(30)!.kind).toBe('up'); expect(at(30)!.high).toBeCloseTo(1.9, 1);
    expect(at(40)).toBeNull(); expect(at(-10)).toBeNull(); expect(feel(p, V(0, 0, 0), V(0, 0, 1), 1)).toBeNull(); expect(feel(p, V(0, 0, 4.7), V(1, 0, 0.1).normalize(), 3)).toBeNull();
  });
});
