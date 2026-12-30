import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { L, Physics, RAPIER, groups } from '../physics/Physics';
import { DriveCamera, VIEWS, type Ride, type View } from '../render/DriveCamera';
import { FollowCamera } from '../render/FollowCamera';
import { DEFAULTS, Settings, sanitize } from '../core/Settings';
import { Player } from '../actors/Player';
import { Spring } from '../core/math';

let physics: Physics;
beforeAll(async () => { physics = new Physics(); await physics.init(); });

const UP = new THREE.Vector3(0, 1, 0);
const ride = (over: Partial<Ride> = {}, yaw = 0): Ride => ({ at: new THREE.Vector3(0, 0.55, 0), turned: new THREE.Quaternion().setFromAxisAngle(UP, yaw), velocity: new THREE.Vector3(), speed: 0, steer: 0, half: 2.25, roof: 0.82, eye: new THREE.Vector3(0.38, 0.68, -0.46), hood: new THREE.Vector3(0, 0.6, 1.22), ...over });
const press = (keys: string[] = [], dx = 0, dy = 0) => ({ mouseDX: dx, mouseDY: dy, arrows: false, cameraTurn: () => 0, cameraTilt: () => 0, isDown: (k: string) => keys.includes(k) });
const make = (view: View, r = ride()) => { const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.2, 3500); camera.position.set(0, 2, -6); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(); const d = new DriveCamera(camera, physics); d.set(view); d.start(r); return { camera, d }; };
const run = (d: DriveCamera, r: Ride, input = press(), seconds = 1.5, fps = 60) => { for (let i = 0; i < seconds * fps; i++) { r.at.addScaledVector(r.velocity, 1 / fps); d.update(1 / fps, input, r); } };
const facing = (c: THREE.Camera) => c.getWorldDirection(new THREE.Vector3());

describe('driving cameras', () => {
  it('step through near, middle, far, bonnet, driver and film, and round again', () => {
    const { d } = make('near'), seen = VIEWS.map(() => { const v = d.view; d.next(); return v; });
    expect(seen).toEqual(['near', 'middle', 'far', 'bonnet', 'driver', 'film']); expect(d.view).toBe('near');
  });
  it('remember the chosen view, and ignore one that does not exist', () => {
    const store = new Map<string, string>(), st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    new Settings(st).set({ view: 'driver' }); expect(new Settings(st).get('view')).toBe('driver'); expect(sanitize({ view: 'moon' }).view).toBe(DEFAULTS.view);
  });
  it('stand further back from near to far, always behind and above', () => {
    const gaps = (['near', 'middle', 'far'] as const).map((v) => { const r = ride({ velocity: new THREE.Vector3(0, 0, 10), speed: 10 }), { camera, d } = make(v, r); run(d, r); const p = camera.position.clone().sub(r.at); expect(p.z, v).toBeLessThan(-2.25); expect(p.y, v).toBeGreaterThan(0.8); return p.length(); });
    expect(gaps[1]).toBeGreaterThan(gaps[0] + 1); expect(gaps[2]).toBeGreaterThan(gaps[1] + 2);
  });
  it('look to the left with Q, to the right with E, behind with C or both', () => {
    for (const v of ['middle', 'bonnet', 'driver'] as const) {
      const at = (keys: string[]) => { const r = ride({ velocity: new THREE.Vector3(0, 0, 8), speed: 8 }), { camera, d } = make(v, r); run(d, r, press(keys)); return facing(camera); };
      expect(at(['KeyQ']).x, v).toBeGreaterThan(0.9); expect(at(['KeyE']).x, v).toBeLessThan(-0.9); // the left side of a vehicle is +x
      expect(at(['KeyC']).z, v).toBeLessThan(-0.85); expect(at(['KeyQ', 'KeyE']).z, v).toBeLessThan(-0.85); expect(at([]).z, v).toBeGreaterThan(0.9);
    }
  });
  it('leave E alone while a phone is ringing', () => {
    const r = ride(), { camera, d } = make('driver', r); for (let i = 0; i < 60; i++) d.update(1 / 60, press(['KeyE']), r, true);
    expect(facing(camera).z).toBeGreaterThan(0.95);
  });
  it('sit at the driver\'s eyes and keep the horizon level when looking out of the side', () => {
    const r = ride({}, 0.7), { camera, d } = make('driver', r); run(d, r);
    const eye = r.eye.clone().applyQuaternion(r.turned).add(r.at); expect(camera.position.distanceTo(eye)).toBeLessThan(0.01); expect(camera.near).toBeLessThan(0.1);
    run(d, r, press(['KeyQ'])); expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y)).toBeLessThan(0.01);
    expect(camera.position.distanceTo(eye)).toBeLessThan(0.15); // leaning to the window, not climbing out of it
  });
  it('follow the mouse, and drift back to the road only once under way', () => {
    const still = ride(), a = make('middle', still); run(a.d, still); a.d.update(1 / 60, press([], 300), still); run(a.d, still, press(), 3);
    expect(facing(a.camera).x).toBeLessThan(-0.5); // parked: stays where it was put
    const going = ride({ velocity: new THREE.Vector3(0, 0, 12), speed: 12 }), b = make('middle', going); run(b.d, going); b.d.update(1 / 60, press([], 300), going); run(b.d, going, press(), 0.5);
    expect(facing(b.camera).x).toBeLessThan(-0.5); run(b.d, going, press(), 3); expect(Math.abs(facing(b.camera).x)).toBeLessThan(0.02);
  });
  it('keep the same distance at a steady speed, whatever the frame rate', () => {
    const at = (fps: number) => { const r = ride({ velocity: new THREE.Vector3(0, 0, 30), speed: 30 }), { camera, d } = make('middle', r); run(d, r, press(), 4, fps); return camera.position.clone().sub(r.at); };
    expect(at(24).distanceTo(at(144))).toBeLessThan(0.05);
  });
  it('come forward from a wall, but do not jump for a lamp post', () => {
    const r = ride({ at: new THREE.Vector3(100, 0.55, 100) }), { camera, d } = make('far', r), gap = () => camera.position.distanceTo(new THREE.Vector3(100, camera.position.y, 100)); run(d, r, press(), 3); const free = gap();
    const post = physics.world.createCollider(RAPIER.ColliderDesc.cylinder(3, 0.12).setTranslation(100, 3, 95).setCollisionGroups(groups(L.WORLD, 0xffff))); physics.world.step(); run(d, r, press(), 1); expect(gap()).toBeCloseTo(free, 1); physics.world.removeCollider(post, false);
    const wall = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(6, 4, 0.2).setTranslation(100, 4, 95).setCollisionGroups(groups(L.WORLD, 0xffff))); physics.world.step(); run(d, r, press(), 1); expect(gap()).toBeLessThan(4.8); physics.world.removeCollider(wall, false);
  });
  it('hand the picture back on foot without a leap across the map', () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.2, 3500), f = new FollowCamera(camera, physics), foot = new THREE.Vector3(300, 0, 300), none = { ...press(), wheel: 0 } as any;
    for (let i = 0; i < 60; i++) f.update(1 / 60, none, foot); f.drive.set('driver'); const r = ride({ at: new THREE.Vector3(302, 0.55, 300) });
    for (let i = 0; i < 60; i++) f.ride(1 / 60, none, r); expect(f.driving).toBe(true); expect(camera.near).toBeLessThan(0.1);
    f.update(1 / 60, none, foot); expect(f.driving).toBe(false); expect(camera.near).toBe(0.2); expect(camera.position.distanceTo(foot)).toBeLessThan(6);
  });
});

describe('the dot in the middle of the screen', () => {
  it('is for people on foot; in a vehicle only when leaning out of it', () => {
    const p = new Player(physics, new THREE.Vector3(400, 0, 400)); expect(p.takesAim).toBe(true);
    p.vehicle = {} as any; p.state = 'driving'; expect(p.takesAim).toBe(false); p.leaning = true; expect(p.takesAim).toBe(true);
    p.vehicle = null; p.state = 'foot'; p.leaning = false; p.riding = true; expect(p.takesAim).toBe(false); // on the back of an okada
  });
});

describe('Spring', () => {
  it('covers half the way in its half time from rest at full speed, and never overshoots', () => {
    const s = new Spring(0); let top = 0; for (let i = 0; i < 300; i++) top = Math.max(top, s.to(1, 0.2, 1 / 60)); expect(top).toBeLessThanOrEqual(1); expect(s.x).toBeCloseTo(1, 4);
    const a = new Spring(0), b = new Spring(0); a.to(1, 0.2, 0.1); for (let i = 0; i < 10; i++) b.to(1, 0.2, 0.01); expect(a.x).toBeCloseTo(b.x, 9);
  });
});
