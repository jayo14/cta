import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { registerCar } from '../vehicles/CarModels';
import { Vehicle } from '../vehicles/Vehicle';
import { STAGE } from '../vehicles/Damage';
import { BLAST, embers, force, Havoc, type HavocHost } from '../core/Havoc';
import { blast, blaze, crunch, shatter } from '../core/Noises';
import { Debris } from '../render/Debris';
import { SPECS } from '../vehicles/Vehicle';
import { forgetWreck, makeWreck, registerWreck } from '../vehicles/Wreck';
import { Fumes, PUFFS } from '../render/Fumes';

function plainCar() {
  const scene = new THREE.Group(), body = new THREE.Group(), wheel = new THREE.Group(); body.name = 'body'; wheel.name = 'wheel'; scene.add(body, wheel);
  body.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 4.6), new THREE.MeshStandardMaterial({ name: 'paint' }))); wheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.6), new THREE.MeshStandardMaterial({ name: 'rubber' }))); return scene;
}
const physics = new Physics();
beforeAll(async () => { await physics.init(); physics.world.createCollider(RAPIER.ColliderDesc.cuboid(900, 1, 900).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff))); registerCar('saloon', plainCar()); });
const audio = { ctx: { state: 'suspended', currentTime: 0 }, bus: {} } as never, shots = () => ({ light: new THREE.PointLight(), busy: false }) as never;
const car = (x: number, z = 0) => { const v = new Vehicle(physics, 'saloon', new THREE.Vector3(x, 0.7, z), 0, 0x2040c0, 1); v.fuse = 2.4; v.fixedUpdate(FIXED_DT); return v; };
/** Havoc, and everything it told the game. */
function setup(cars: Vehicle[]) {
  const told: { what: string; v?: Vehicle; t: number }[] = []; let t = 0;
  const host: HavocHost = { knocked: (k) => told.push({ what: 'knock', v: k.vehicle, t }), caught: (v) => told.push({ what: 'caught', v, t }), soon: () => {}, blew: (v) => told.push({ what: 'blew', v, t }) }, h = new Havoc(new THREE.Scene(), audio, shots(), host);
  return { h, told, run(sec: number) { for (let i = 0; i < Math.round(sec / FIXED_DT); i++) { t += FIXED_DT; for (const v of cars) v.fixedUpdate(FIXED_DT); h.fixed(FIXED_DT, cars); physics.world.step(physics.eventQueue); } } };
}

describe('a burning vehicle', () => {
  it('burns for two to three seconds, warns first, and blows up once', () => {
    const v = car(0), { told, run, h } = setup([v]); Vehicle.watcher.set(0, 2, 8); run(0.5); expect(told).toHaveLength(0);
    v.damage(800); run(6); const caught = told.filter((x) => x.what === 'caught'), blew = told.filter((x) => x.what === 'blew');
    expect(caught).toHaveLength(1); expect(blew).toHaveLength(1); expect(blew[0].t - caught[0].t).toBeGreaterThan(2); expect(blew[0].t - caught[0].t).toBeLessThan(3.1);
    expect(v.wrecked).toBe(true); expect(h.wrecks[0].v).toBe(v); v.dispose();
  });
  it('smokes and never blows up while its health stays above the point where it catches fire', () => {
    const v = car(60), { told, run } = setup([v]); v.damage(1000 - STAGE.fire - 5); run(6); expect(told).toHaveLength(0); expect(v.wrecked).toBe(false); v.dispose();
  });
  it('is thrown up, which is not a crash of its own', () => {
    const v = car(120), { h, told, run } = setup([v]); h.explode(v, [v]); run(0.4); expect(v.position.y).toBeGreaterThan(1.1); expect(told.filter((x) => x.what === 'blew')).toHaveLength(1); run(3); expect(v.position.y).toBeLessThan(1.2); v.dispose();
  });
});

describe('a blast', () => {
  it('gets weaker with distance and ends', () => { expect(force(0, 9)).toBe(1); expect(force(4, 9)).toBeGreaterThan(force(7, 9)); expect(force(9, 9)).toBe(0); expect(force(-2, 9)).toBe(1); });
  it('shoves and hurts what stands near, passes the blame on, and leaves the rest alone', () => {
    const a = car(200), b = car(203.4), c = car(224); Vehicle.watcher.set(200, 2, 8); const { h, run } = setup([a, b, c]); a.damage(1, true); h.explode(a, [a, b, c]);
    expect(b.health).toBeLessThan(700); expect(b.blame).toBe(true); expect(c.health).toBe(1000); const x = b.position.x; run(0.5); expect(b.position.x).toBeGreaterThan(x + 0.4); for (const v of [a, b, c]) v.dispose();
  });
  it('sets off a damaged neighbour shortly after, not at the same moment', () => {
    const a = car(300), b = car(302.6); b.damage(500); const { h, told, run } = setup([a, b]); h.explode(a, [a, b]); expect(b.wrecked).toBe(false); run(3);
    const t = told.filter((x) => x.what === 'blew').map((x) => x.t); expect(t).toHaveLength(2); expect(t[1] - t[0]).toBeGreaterThan(0.6); expect(t[1] - t[0]).toBeLessThan(2.6); a.dispose(); b.dispose();
  });
  it('reaches further for vehicles than for people, and leaves a wreck that burns out', () => { expect(BLAST.vehicles).toBeGreaterThan(BLAST.people); expect(embers(1).fire).toBe(1); expect(embers(40).fire).toBe(0); expect(embers(40).smoke).toBeGreaterThan(0); expect(embers(200)).toEqual({ fire: 0, smoke: 0, haze: 0 }); expect(embers(20, 1).fire).toBeLessThan(embers(20).fire); });
});

describe('an attack on a vehicle', () => {
  const near = (v: Vehicle, k: 'fist' | 'club' | 'shot', at: [number, number, number], dir: [number, number, number], h: Havoc) => h.strike(v, new THREE.Vector3(...at).add(v.position), new THREE.Vector3(...dir), k, true);
  it('hurts it by what it is hit with, and a bullet in the engine most', () => {
    const v = car(500), { h, told } = setup([v]); Vehicle.watcher.set(500, 2, 6); const lost = (f: () => void) => { const was = v.health; f(); return was - v.health; };
    const fist = lost(() => near(v, 'fist', [0.9, 0.1, 0], [-1, 0, 0], h)), club = lost(() => near(v, 'club', [0.9, 0.1, 0], [-1, 0, 0], h)), door = lost(() => near(v, 'shot', [0.9, 0.1, 0], [-1, 0, 0], h)), engine = lost(() => near(v, 'shot', [0, 0.1, 2.2], [0, 0, -1], h));
    expect(fist).toBeGreaterThan(0); expect(club).toBeGreaterThan(fist * 3); expect(door).toBeGreaterThan(club); expect(engine).toBeCloseTo(door * 3); expect(v.blame).toBe(true); expect(told.filter((x) => x.what === 'knock')).toHaveLength(4); v.dispose();
  });
  it('sets it on fire in the end: about a magazine and a half in the engine', () => { const v = car(530), { h, run, told } = setup([v]); Vehicle.watcher.set(530, 2, 6); let n = 0; while (v.health >= STAGE.fire && n < 99) { near(v, 'shot', [0.1, 0.1, 2.2], [0, 0, -1], h); n++; } expect(n).toBeGreaterThan(5); expect(n).toBeLessThan(16); run(4); expect(told.some((x) => x.what === 'blew')).toBe(true); near(v, 'club', [0.9, 0, 0], [-1, 0, 0], h); expect(v.health).toBe(0); v.dispose(); });
});

describe('what is left', () => {
  const shell = () => { const g = new THREE.BoxGeometry(1.74, 1.25, 4.28); g.translate(0, 0.625, 0); const s = new THREE.Group(); s.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial())); return s; };
  const size = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  it('is one burnt shell that does not say what it was', () => {
    registerWreck(shell()); const all = Object.values(SPECS).map((s) => ({ was: s.half, now: size(makeWreck(s.half)!.root) })); forgetWreck();
    for (const { was, now } of all) { expect(now.y).toBeGreaterThan(1.1); expect(now.y).toBeLessThan(1.35); expect(now.x).toBeLessThan(2.05); expect(now.z).toBeLessThan(5); expect(now.x).toBeGreaterThan(1.4); expect(now.z).toBeGreaterThan(Math.min(3.3, was[2] * 2 * 0.95)); }
    const long = all.map((a) => a.now.z); expect(Math.max(...long) / Math.min(...long)).toBeLessThan(1.55); // the danfo itself is twice as long as the keke
  });
  it('takes the place of the vehicle, falls on the ground and stays there, dead', () => {
    registerWreck(shell()); const v = car(400), { h, run } = setup([v]), body = v.mesh.body; h.explode(v, [v]); forgetWreck();
    expect(v.root.children).toEqual([v.wreck!.root]); expect(body.parent).toBeNull(); run(4); v.render(1); v.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(v.wreck!.root); expect(Math.abs(box.min.y)).toBeLessThan(0.12); expect(v.velocity.length()).toBeLessThan(0.1);
    v.driver = 'ai'; v.input = { throttle: 1, brake: 0, steer: 0, handbrake: false }; const x = v.position.clone(); run(1); expect(v.position.distanceTo(x)).toBeLessThan(0.05); expect(v.grounded).toBe(false);
    expect(v.knock({ at: new THREE.Vector3(), push: new THREE.Vector3(0, 0, 1), depth: 0.2, wide: 1, fold: 1 })).toEqual([]); v.damage(500); expect(v.health).toBe(0); v.dispose(); expect(v.root.children).toHaveLength(0);
  });
});

describe('smoke and fire', () => {
  const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500); cam.position.set(0, 2, 20); cam.updateMatrixWorld();
  const lit = { toSun: new THREE.Vector3(0, 1, 0), sun: new THREE.Color(1, 1, 1), sky: new THREE.Color(0.4, 0.4, 0.4) };
  it('draws the far puffs first, never more than it has room for, and is gone in the end', () => {
    const f = new Fumes(new THREE.Scene(), 50); for (const k of Object.keys(PUFFS) as (keyof typeof PUFFS)[]) f.give(k, { x: 0, y: 1, z: 0 }, 9, { about: 2 }); expect(f.count).toBe(50);
    f.update(1 / 60, cam, lit); const g = f.mesh.geometry, spot = g.attributes.spot.array as Float32Array; for (let i = 1; i < g.instanceCount; i++) expect(spot[i * 4 + 2]).toBeGreaterThanOrEqual(spot[i * 4 - 2] - 1e-4);
    for (const n of ['spot', 'tint', 'look', 'axis']) expect((g.attributes[n].array as Float32Array).every(Number.isFinite)).toBe(true);
    for (let i = 0; i < 60 * 9; i++) f.update(1 / 60, cam, lit); expect(f.count).toBe(0); expect(g.instanceCount).toBe(0);
  });
  it('rises and goes with the wind', () => { const f = new Fumes(new THREE.Scene(), 50, () => 0.5); f.wind.set(3, 0); f.give('soot', { x: 0, y: 1, z: 0 }, 1); for (let i = 0; i < 90; i++) f.update(1 / 60, cam, lit); const s = f.mesh.geometry.attributes.spot.array as Float32Array; expect(s[0]).toBeGreaterThan(1); expect(s[1]).toBeGreaterThan(3); });
});

describe('what falls off', () => {
  it('comes to rest on the ground on its broad side, and is cleared away', () => {
    const scene = new THREE.Scene(), d = new Debris(scene), door = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 0.9)); d.drop(door, new THREE.Vector3(0, 2, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(1, 0.3, 0.6)), new THREE.Vector3(2, 3, 0), new THREE.Vector3(3, 1, 4), true, 20);
    d.scatter('glass', new THREE.Vector3(0, 1, 0), 40, new THREE.Vector3(1, 0, 0)); for (let i = 0; i < 60 * 8; i++) d.update(1 / 60);
    expect(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(door.quaternion).y)).toBeGreaterThan(0.99); expect(door.position.y).toBeLessThan(0.05); expect(door.position.x).toBeGreaterThan(0.5);
    const m = new THREE.Matrix4(); for (let i = 0; i < 40; i++) { d.mesh.getMatrixAt(i, m); expect(m.elements[13]).toBeGreaterThan(0); expect(m.elements[13]).toBeLessThan(0.02); }
    for (let i = 0; i < 60 * 25; i++) d.update(1 / 60); expect(d.parts).toHaveLength(0); expect(door.parent).toBeNull(); expect(d.mesh.count).toBe(0);
  });
});

describe('the noise of it', () => {
  const turns = (s: Float32Array, a: number, b: number) => { let n = 0; for (let i = a + 1; i < b; i++) if (s[i] > 0 !== s[i - 1] > 0) n++; return n / (b - a); };
  it('is loud but never clipped, and starts at once', () => { for (const s of [crunch(32000, 1), crunch(32000, 0.1), shatter(32000), blast(22050), blaze(22050, 2)]) { let top = 0, first = 0; for (let i = 0; i < s.length; i++) { top = Math.max(top, Math.abs(s[i])); if (i < 400) first = Math.max(first, Math.abs(s[i])); } expect(s.every(Number.isFinite)).toBe(true); expect(top).toBeLessThanOrEqual(0.951); expect(top).toBeGreaterThan(0.9); expect(first).toBeGreaterThan(0.05); } });
  it('goes from a crack to a rumble', () => { const s = blast(22050); expect(turns(s, 0, 2000)).toBeGreaterThan(3 * turns(s, 20000, 40000)); });
  it('lets a fire be played round and round without a click', () => { const s = blaze(22050, 3); let step = 0; for (let i = 1; i < s.length; i++) step = Math.max(step, Math.abs(s[i] - s[i - 1])); expect(Math.abs(s[0] - s[s.length - 1])).toBeLessThan(step); });
});
