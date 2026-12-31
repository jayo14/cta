import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { L, Physics, RAPIER, groups } from '../physics/Physics';
import { SPECS, Vehicle } from '../vehicles/Vehicle';
import { Player } from '../actors/Player';
import hud from '../ui/HUD.ts?raw';
import * as C from '../core/Controls';

/** somebody with no model: remembers where they were put and which clip they were given */
const dummy = () => ({ gaze: { to: null }, root: new THREE.Group(), map: {}, yaw: 0, currentName: '', progress: 1, seated: undefined, ragdoll: {}, update() {}, unseat() {}, play(name: string) { this.currentName = name; } });
const keys = (...down: string[]) => { const s = { isDown: (k: string) => down.includes(k), wasPressed: (k: string) => down.includes(k), axis: () => 0, mouseDown: [false, false, false], mousePressed: [false, false, false], consume() {} };
  return { ...s, arrows: false, moveX: () => C.moveX(s, false), moveZ: () => C.moveZ(s, false), attackPressed: () => C.attackPressed(s, false),
    aimDown: () => C.aimDown(s, false), guardDown: () => C.guardDown(s, false), qPressed: () => C.qPressed(s, false),
    jumpPressed: () => C.jumpPressed(s, false), jumpDown: () => C.jumpDown(s, false), crouchPressed: () => C.crouchPressed(s, false),
    sprintDown: () => C.sprintDown(s, false), usePressed: () => C.usePressed(s, false) }; };

describe('one key for two things', () => {
  it('Enter is left for talking when there is no vehicle to get into, and used up when there is', async () => {
    const physics = new Physics(); await physics.init(); const player = new Player(physics, new THREE.Vector3(0, 0, 0)); (player as any).humanoid = dummy();
    const cam = { basis: () => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0) }), yaw: 0, pitch: 0 } as any;
    for (const there of [false, true]) {
      const used: string[] = [], down = keys(), i = { ...down, arrows: true, usePressed: () => true, consume: (k: string) => used.push(k) }; let asked = 0; player.state = 'foot'; player.onUse = () => { asked++; player.state = 'driving'; return there; }; // (away from its feet, which this figure has not got)
      player.update(1 / 60, i as any, cam); expect(asked).toBe(1); expect(used.includes('Enter')).toBe(there);
    }
  });
});

describe('getting into a vehicle', () => {
  it('puts the driver on the seat, and leaves them there', async () => {
    const physics = new Physics(); await physics.init();
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff)));
    const player = new Player(physics, new THREE.Vector3(300, 0, 200)), who = dummy(); (player as any).humanoid = who;
    const cam = { basis: () => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0) }), yaw: 0, pitch: 0 } as any;
    for (const kind of ['saloon', 'korope', 'danfo'] as const) {
      const v = new Vehicle(physics, kind, new THREE.Vector3(302, 1, 200), 0, 0xffffff, 1); player.onUse = () => player.enterVehicle(v);
      player.update(1 / 60, keys('KeyF') as any, cam); // the same step that presses F
      player.update(1 / 60, keys() as any, cam);
      expect(player.state, kind).toBe('driving'); expect(who.root.parent, kind).toBe(v.root); expect(who.currentName, kind).toBe('Driving_Loop');
      expect(who.root.position.x, kind).toBeCloseTo(SPECS[kind].seat.x); expect(who.root.position.z, kind).toBeCloseTo(SPECS[kind].seat.z);
      player.exitVehicle(new THREE.Scene() as any); v.dispose();
    }
  });
  it('shows a name for every vehicle and no speed', () => {
    for (const s of Object.values(SPECS)) { expect(s.name.length, s.kind).toBeGreaterThan(2); expect(s.type.length, s.kind).toBeGreaterThan(2); }
    expect(new Set(Object.values(SPECS).map((s) => s.name)).size).toBe(Object.keys(SPECS).length);
    expect(hud).not.toMatch(/km\/h|kmh|speedo/i); expect(hud).toMatch(/RIDE_MS = 3000/);
  });
});
