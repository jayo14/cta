import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT as DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { Vehicle, type VehicleInput, type VehicleKind } from '../vehicles/Vehicle';
import { Player } from '../actors/Player';
import { Boarding, braking, JUMP, ROLL, RUN } from '../actors/Boarding';

let ph: Physics; const left: { dispose: () => void }[] = [];
beforeAll(async () => { ph = new Physics(); await ph.init(); ph.world.createCollider(RAPIER.ColliderDesc.cuboid(2000, 1, 2000).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff))); });
afterEach(() => { for (const o of left.splice(0)) o.dispose(); });

const none: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
let lane = 0;
/** Somebody at the wheel of something that is already moving. Only the figure is a stand-in. */
function road(kind: VehicleKind, speed: number) {
  const nothing = () => {}, seen: string[] = [], scene = new THREE.Scene(), v = new Vehicle(ph, kind, new THREE.Vector3(lane += 30, 0.75, 0), 0), p = new Player(ph, new THREE.Vector3(lane + 14, 0, 0)); // each on a road of its own
  const h: any = { gaze: { to: null }, root: new THREE.Group(), map: {}, yaw: 0, currentName: '', upperName: '', progress: 1, ragdoll: { pelvisPosition: () => new THREE.Vector3(), speed: () => 5 }, gait: { set: {} }, stance: { anticipate: nothing, land: nothing, release: nothing }, update: nothing, unseat: nothing, melt: nothing, move: nothing, setUpper: nothing, play(n: string) { this.currentName = n; seen.push(n); }, clip: () => undefined, goRagdoll(q: THREE.Vector3) { seen.push('ragdoll'); this.thrown = q.clone(); } };
  (p as any).humanoid = h; left.push(v, { dispose: () => p.body.dispose() }); for (let i = 0; i < 60; i++) { v.fixedUpdate(DT); ph.world.step(ph.eventQueue); }
  p.boards(v); v.driver = 'player'; v.root.add(h.root); v.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  const landed: number[] = [], boarding = new Boarding({ player: () => p, scene: () => scene, sound: nothing, blocked: () => false, halt: nothing, taking: nothing, driverOf: () => null, seated: nothing, left: nothing, landed: (s) => landed.push(s) });
  const input: any = { arrows: false, isDown: () => false, wasPressed: () => false, consume: nothing, moveX: () => 0, moveZ: () => 0 }; for (const k of ['attackPressed', 'aimDown', 'guardDown', 'qPressed', 'jumpPressed', 'jumpDown', 'crouchPressed', 'sprintDown', 'usePressed', 'interactPressed']) input[k] = () => false;
  const cam: any = { basis: () => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0) }), yaw: 0, pitch: 0 };
  const step = (s: number, until?: () => boolean) => { let t = 0; for (; t < s; t += DT) { boarding.update(DT, (c) => { c.input = { ...none, brake: 1 }; }); p.update(DT, input, cam); v.fixedUpdate(DT); v.render(1); ph.world.step(ph.eventQueue); if (until?.()) break; } return t; };
  v.input = { ...none }; step(DT * 2); return { v, p, h, seen, landed, boarding, step };
}

describe('getting out of something that moves', () => {
  it('knows a foot on the brake, forwards and backwards', () => {
    expect(braking({ ...none, throttle: 1 }, 12)).toBe(false); expect(braking({ ...none, brake: 1 }, 12)).toBe(true); expect(braking({ ...none, handbrake: true }, 12)).toBe(true);
    expect(braking({ ...none, brake: 1 }, -5)).toBe(false); expect(braking({ ...none, throttle: 1 }, -5)).toBe(true); expect(braking(none, 20)).toBe(false);
  });
  it('is a jump at once, and the vehicle rolls on without a driver', () => {
    for (const [kind, speed] of [['saloon', 24], ['saloon', 5], ['keke', 9], ['korope', 12]] as [VehicleKind, number][]) {
      const s = road(kind, speed), z = s.v.position.z; s.boarding.leave(s.v); expect(s.boarding.stage, kind).toBe('leap'); expect(s.v.driver).toBeNull(); const t = s.step(1, () => !s.boarding.busy); expect(t, kind).toBeLessThan(0.55);
      expect(s.v.velocity.z, `${kind} at ${speed}`).toBeGreaterThan(speed * 0.85); expect(s.v.position.z - z).toBeGreaterThan(speed * t * 0.8); expect(s.p.vehicle).toBeNull(); s.step(1.5); expect(s.v.velocity.length(), `${kind} later`).toBeGreaterThan(speed * 0.6);
    }
  });
  it('leaves a car on its line and its door open, and lets a keke wander off to one side', () => {
    const off = (kind: VehicleKind) => { const s = road(kind, 9); s.boarding.leave(s.v); s.step(3.5); return Math.abs(s.v.yaw); };
    expect(off('saloon')).toBeLessThan(0.3); expect(off('keke')).toBeGreaterThan(0.5);
    const s = road('saloon', 15), door: any = { open: 0, prepare: () => true, handle: () => new THREE.Vector3(0.9, 0, 0), swing(x: number) { this.open = x; } }; Object.defineProperty(s.v, 'door', { value: door, configurable: true }); s.boarding.leave(s.v); s.step(4); expect(door.open).toBeGreaterThan(0.8); Object.defineProperty(s.v, 'door', { value: null });
  });
  it('goes through the side, not the roof: near the vehicle all the way, and clear of it at the end', () => {
    const s = road('saloon', 12), y: number[] = []; s.boarding.leave(s.v); s.step(1, () => { if (s.boarding.stage) { y.push(s.h.root.position.y); expect(Math.abs(s.h.root.position.x)).toBeLessThan(s.v.spec.half[0] + 0.9); } return !s.boarding.busy; });
    expect(Math.max(...y)).toBeLessThan(0.5); expect(Math.abs(s.p.body.feet.x - s.v.position.x)).toBeGreaterThan(s.v.spec.half[0] + 0.5);
  });
  it('lands running, in a roll or in a heap, by how fast it was', () => {
    const run = road('saloon', RUN - 1); run.boarding.leave(run.v); run.step(1, () => !run.boarding.busy); expect(run.p.state).toBe('foot'); expect(run.seen).not.toContain('Roll'); expect(run.p.stride.vel.z).toBeGreaterThan(3); expect(run.p.health).toBe(100);
    const roll = road('saloon', ROLL - 2); roll.boarding.leave(roll.v); roll.step(1, () => !roll.boarding.busy); expect(roll.seen).toContain('Roll'); expect(roll.p.health).toBeGreaterThan(85); expect(roll.p.health).toBeLessThan(100); const z = roll.p.body.feet.z; roll.step(0.6); expect(roll.p.body.feet.z - z).toBeGreaterThan(3);
    const fall = road('saloon', ROLL + 10); fall.boarding.leave(fall.v); fall.step(1, () => !fall.boarding.busy); expect(fall.p.state).toBe('ragdoll'); expect(fall.h.thrown.z).toBeGreaterThan(ROLL); expect(fall.p.health).toBeLessThan(75); expect(fall.landed[0]).toBeGreaterThan(ROLL);
  });
  it('waits for a halt with the brake held, however fast it was, and then steps out', () => {
    const s = road('saloon', 22); s.boarding.leave(s.v, true); expect(s.boarding.stopping).toBe(true); s.step(8, () => !s.boarding.stopping); expect(Math.abs(s.v.speed)).toBeLessThan(1.2); expect(s.boarding.stage).toBe('out'); s.step(2, () => !s.boarding.busy); expect(s.p.onFoot).toBe(true); expect(s.p.health).toBe(100);
  });
  it('jumps after all when asked again on the way', () => { const s = road('saloon', 20); s.boarding.leave(s.v, true); s.step(0.4); s.boarding.leave(s.v); expect(s.boarding.stage).toBe('leap'); expect(s.v.speed).toBeGreaterThan(JUMP); });
  it('is stepping out as ever when it hardly moves', () => { const s = road('keke', 0.4); s.boarding.leave(s.v); expect(s.boarding.stage).toBe('out'); });
});
