import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ALL, L, Physics, RAPIER, groups } from '../physics/Physics';
import { CharacterBody } from '../actors/CharacterBody';
import { AIDriver, inTheWay, type Walker } from '../vehicles/Traffic';
import { SPECS, Vehicle, type VehicleKind } from '../vehicles/Vehicle';
import { RoadGraph } from '../world/RoadGraph';

const DT = 1 / 60, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), ph = new Physics();
beforeAll(async () => { await ph.init(); ph.world.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, ALL))); });
beforeEach(() => { AIDriver.walkers = []; });
const stand = (v: Vehicle) => { v.input = { throttle: 0, brake: 0, steer: 0, handbrake: true }; v.fixedUpdate(DT); };

describe('people and vehicles', () => {
  it('nobody walks through a vehicle', () => {
    for (const [i, kind] of (Object.keys(SPECS) as VehicleKind[]).entries()) {
      const z = i * 20, v = new Vehicle(ph, kind, V(0, 0.75, z), 0), b = new CharacterBody(ph, V(-4, 0, z)); let far = -9, moved = 0;
      for (let t = 0; t < 3; t += DT) { stand(v); b.move(3, 0, DT); ph.world.step(ph.eventQueue); far = Math.max(far, b.feet.x); moved = Math.max(moved, Math.abs(v.position.x)); }
      expect(far, kind).toBeGreaterThan(-v.spec.half[0] - 0.75); expect(far, kind).toBeLessThan(-v.spec.half[0] - 0.15 + moved); expect(moved, kind).toBeLessThan(0.3); // it does not slide away from a person either
      v.dispose(); ph.world.removeRigidBody(b.body);
    }
  });
  it('a shot meets the vehicle, and somebody caught inside one can get out again', () => {
    const v = new Vehicle(ph, 'saloon', V(0, 0.75, 200), 0), b = new CharacterBody(ph, V(-0.7, 0, 200)); for (let i = 0; i < 20; i++) { stand(v); ph.world.step(ph.eventQueue); }
    const hit = ph.raycast(V(-5, 0.8, 200), V(1, 0, 0), 20, groups(L.CHARACTER | L.SENSE, L.WORLD | L.VEHICLE), b.body); expect(hit!.toi).toBeGreaterThan(3.8); expect(hit!.toi).toBeLessThan(4.4); expect(hit!.collider.parent()!.handle).toBe(v.body.handle);
    for (let t = 0; t < 1.5; t += DT) { stand(v); b.move(-1.5, 0, DT); ph.world.step(ph.eventQueue); } expect(b.feet.x).toBeLessThan(-2); v.dispose(); ph.world.removeRigidBody(b.body);
  });
  it('a nudge moves them once, and not through a wall', () => {
    const wall = ph.world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 2, 3).setTranslation(1, 1, 300).setCollisionGroups(groups(L.WORLD, ALL))), b = new CharacterBody(ph, V(0, 0, 300)); ph.world.step(ph.eventQueue);
    b.nudge(0.1, 0); b.move(0, 0, DT); ph.world.step(ph.eventQueue); expect(b.feet.x).toBeCloseTo(0.1, 2); b.move(0, 0, DT); ph.world.step(ph.eventQueue); expect(b.feet.x).toBeCloseTo(0.1, 2);
    for (let i = 0; i < 30; i++) { b.nudge(0.1, 0); b.move(0, 0, DT); ph.world.step(ph.eventQueue); } expect(b.feet.x).toBeLessThan(0.65); ph.world.removeCollider(wall, false); ph.world.removeRigidBody(b.body);
  });
});

describe('what a driver sees', () => {
  const car = { at: { x: 0, z: 0 }, yaw: 0, speed: 8, half: [0.9, 0.3, 2.2] as const, turn: 0 }, person = (x: number, z: number, vx = 0, vz = 0): Walker => ({ at: V(x, 0, z), vel: V(vx, 0, vz) });
  it('people ahead, not those beside or behind', () => {
    expect(inTheWay(car, [person(0.5, 12)], 25)).toBeCloseTo(9.8); expect(inTheWay(car, [person(3, 12)], 25)).toBe(Infinity); expect(inTheWay(car, [person(0, -8)], 25)).toBe(Infinity); expect(inTheWay(car, [person(0, 40)], 25)).toBe(Infinity);
    expect(inTheWay({ ...car, yaw: Math.PI / 2 }, [person(12, 0.5)], 25)).toBeCloseTo(9.8);
  });
  it('people who are about to step out, but not those who will be across by then', () => {
    expect(inTheWay(car, [person(3.5, 12, -1.4)], 25)).toBeCloseTo(9.8); expect(inTheWay(car, [person(3.5, 12, 1.4)], 25)).toBe(Infinity); expect(inTheWay(car, [person(-2.4, 12, -1.4)], 25)).toBe(Infinity);
  });
  it('along the bend it is driving, not straight on', () => { const bend = { ...car, turn: 0.05 }; expect(inTheWay(bend, [person(0, 14)], 25)).toBe(Infinity); expect(inTheWay(bend, [person(4.9, 14)], 25)).toBeCloseTo(11.8); });
  it('stops for a person, waits, goes on when they leave, and creeps after a long wait', () => {
    const roads = new RoadGraph(); roads.addPolyline([[-150, -100], [150, -100]], 8, 'residential', false); roads.finalize();
    const run = (leave: number, secs: number) => {
      const v = new Vehicle(ph, 'saloon', V(0, 0.75, -100), 0), d = new AIDriver(v, ph, roads); d.place(0, 0.4, true); v.driver = 'ai'; const start = v.position.clone(), who = { at: v.position.clone().addScaledVector(v.forward, 32).setY(0), vel: V(0, 0, 0) };
      const seen: { t: number; gap: number; speed: number; honk: boolean }[] = [];
      for (let t = 0; t < secs; t += DT) { AIDriver.walkers = t < leave ? [who] : []; d.update(DT); v.fixedUpdate(DT); ph.world.step(ph.eventQueue); seen.push({ t, gap: 32 - v.position.distanceTo(start) - v.spec.half[2], speed: v.speed, honk: d.honk }); }
      v.dispose(); return seen;
    };
    const wait = run(9, 14), still = wait.filter((s) => s.t > 6.5 && s.t < 9); expect(Math.max(...wait.map((s) => s.speed))).toBeGreaterThan(5);
    for (const s of still) { expect(s.gap).toBeGreaterThan(0.8); expect(s.gap).toBeLessThan(3.5); expect(Math.abs(s.speed)).toBeLessThan(0.3); } expect(wait.some((s) => s.honk)).toBe(true); expect(wait.at(-1)!.speed).toBeGreaterThan(4);
    const long = run(99, 22); expect(Math.min(...long.filter((s) => s.t < 9).map((s) => s.gap))).toBeGreaterThan(0.8); const end = long.at(-1)!; expect(end.gap).toBeLessThan(0.8); expect(Math.max(...long.filter((s) => s.t > 6 && s.gap > 0).map((s) => s.speed))).toBeLessThan(1.6);
  });
  it('backs away from a wall and goes round a wreck', () => {
    const roads = new RoadGraph(); roads.addPolyline([[-150, -200], [150, -200]], 8, 'residential', false); roads.finalize();
    const v = new Vehicle(ph, 'saloon', V(0, 0.75, -200), 0), d = new AIDriver(v, ph, roads); d.place(0, 0.4, true); v.driver = 'ai'; const p = v.position, lane = p.z;
    const wreck = new Vehicle(ph, 'suv', V(p.x + 45, 0.75, lane), Math.PI / 2 + 0.3); wreck.blowUp();
    let hits = 0; for (let t = 0; t < 40; t += DT) { const was = v.health; d.update(DT); v.fixedUpdate(DT); wreck.fixedUpdate(DT); ph.world.step(ph.eventQueue); if (v.health < was - 2) hits++; if (v.position.x > p.x + 80) break; }
    expect(v.position.x).toBeGreaterThan(p.x + 80); expect(hits).toBe(0); wreck.dispose();
    // nose against a wall, with the road behind it
    const wall = ph.world.createCollider(RAPIER.ColliderDesc.cuboid(6, 2, 0.2).setTranslation(-60, 2, -190).setCollisionGroups(groups(L.WORLD, ALL))); ph.world.step(ph.eventQueue);
    v.body.setTranslation({ x: -60, y: 0.7, z: -193.2 }, true); v.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true); const from = v.position.x;
    let gone = 99; for (let t = 0; t < 40; t += DT) { d.update(DT); v.fixedUpdate(DT); ph.world.step(ph.eventQueue); if (Math.abs(v.position.x - from) > 25) { gone = t; break; } } expect(gone).toBeLessThan(30);
    ph.world.removeCollider(wall, false); v.dispose();
  });
});
