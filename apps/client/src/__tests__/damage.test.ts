import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { registerCar } from '../vehicles/CarModels';
import { crush, refine, stageOf, toll, weld } from '../vehicles/Damage';
import { Vehicle, type Knock } from '../vehicles/Vehicle';

/** A plain car in a file: a closed shell, glass, two lamps at each end and a mirror on each door. */
function plainCar() {
  const scene = new THREE.Group(), body = new THREE.Group(), wheel = new THREE.Group(); body.name = 'body'; wheel.name = 'wheel'; scene.add(body, wheel);
  const part = (to: THREE.Object3D, name: string, g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => to.add(new THREE.Mesh(g.translate(x, y, z), new THREE.MeshStandardMaterial({ name, metalness: name === 'chrome' ? 1 : 0 })));
  part(body, 'paint', new THREE.BoxGeometry(1.8, 0.8, 4.6), 0, 0, 0); part(body, 'chrome', new THREE.BoxGeometry(0.4, 0.05, 0.02), 0, 0.1, 2.31);
  part(body, 'glass', new THREE.PlaneGeometry(1.3, 0.5).rotateX(-0.9), 0, 0.62, 0.9); for (const s of [1, -1]) part(body, 'glass', new THREE.PlaneGeometry(0.8, 0.35).rotateY((s * Math.PI) / 2), s * 0.8, 0.6, 0.1);
  for (const s of [1, -1]) { part(body, 'bowl', new THREE.BoxGeometry(0.3, 0.14, 0.05), s * 0.68, 0.1, 2.3); part(body, 'tail', new THREE.BoxGeometry(0.3, 0.14, 0.05), s * 0.68, 0.1, -2.3); part(body, 'chrome', new THREE.BoxGeometry(0.15, 0.12, 0.12), s * 0.95, 0.43, 0.82); }
  part(wheel, 'rubber', new THREE.BoxGeometry(0.2, 0.6, 0.6)); return scene;
}
const physics = new Physics();
beforeAll(async () => { await physics.init(); physics.world.createCollider(RAPIER.ColliderDesc.cuboid(900, 1, 900).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff))); registerCar('saloon', plainCar()); });
let lane = 0;
const car = () => { const v = new Vehicle(physics, 'saloon', new THREE.Vector3((lane += 30), 0.7, 0), 0, 0x2040c0, 1); Vehicle.watcher.copy(v.position); v.fixedUpdate(FIXED_DT); return v; };
const nose = { at: new THREE.Vector3(0, 0, 2.25), push: new THREE.Vector3(0, 0, -1), depth: 0.3, wide: 0.88, fold: 1.05 };
const reach = (v: Vehicle) => { const b = new THREE.Box3(); v.mesh.body.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === 'paint') { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!); } }); return b; };
/** how far forward the middle of the nose still reaches (asking for the dents cuts the bodywork finer, so there are points there) */
const snout = (v: Vehicle) => { let z = -9; if (!v.dents) return z; v.mesh.body.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || (m.material as THREE.Material).name !== 'paint') return; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.35) z = Math.max(z, P.getZ(i)); }); return z; };
/** Run it into something fixed in front of it at `speed`, and keep what it reported. */
function smash(v: Vehicle, speed: number, wide = 3, off = 0, steps = 30) {
  const p = v.position, wall = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x + off, 1.5, p.z + 2.25 + 0.4 + 1)); physics.world.createCollider(RAPIER.ColliderDesc.cuboid(wide, 1.5, 1).setCollisionGroups(groups(L.WORLD, 0xffff)), wall);
  const heard: Knock[] = []; Vehicle.onKnock = (k) => heard.push(k); v.launch(speed); v.driver = 'ai';
  for (let i = 0; i < steps; i++) { v.fixedUpdate(FIXED_DT); physics.world.step(physics.eventQueue); } Vehicle.onKnock = null; v.driver = null; physics.world.removeRigidBody(wall); return heard;
}

describe('sheet metal', () => {
  it('is cut finer without opening a gap or losing any of it', () => {
    const g = refine(new THREE.BoxGeometry(1, 0.6, 2.4).toNonIndexed(), 0.15), P = g.attributes.position, edges = new Map<string, number>(), key = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)].map((x) => Math.round(x * 1e5)).join(); let area = 0;
    const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3());
    for (let i = 0; i < P.count; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); expect(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))).toBeLessThanOrEqual(0.1501);
      for (const [p, q] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]]) { const k = [key(p), key(q)].sort().join('|'); edges.set(k, (edges.get(k) ?? 0) + 1); } area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    }
    expect(area).toBeCloseTo(2 * (0.6 + 2.4 + 1.44), 3); expect([...edges.values()].every((n) => n === 2)).toBe(true); // a closed box: every edge has a triangle on both sides
    const w = weld(P.array as Float32Array, g.attributes.normal.array as Float32Array); expect(w.many).toBeLessThan(P.count / 3); expect(new Set(w.like).size).toBe(w.many);
  });
  it('gives way where it is hit, never more than it can, and leaves the other end alone', () => {
    const v = car(), before = reach(v), z = snout(v); v.dents.hit(nose); const after = reach(v);
    expect(z - snout(v)).toBeGreaterThan(0.2); expect(after.min.z).toBeCloseTo(before.min.z, 3); expect(after.max.x - before.max.x).toBeLessThan(0.12);
    for (let i = 0; i < 12; i++) v.dents.hit(nose); expect(z - snout(v)).toBeLessThan(0.5); expect(z - snout(v)).toBeGreaterThan(0.29);
    v.mesh.body.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) for (const x of [...(g.attributes.position.array as Float32Array), ...(g.attributes.normal.array as Float32Array)]) expect(Number.isFinite(x)).toBe(true); });
    v.dispose();
  });
  it('breaks the lamp, mirror and window next to the knock and no others', () => {
    const v = car(), d = v.dents; expect(d.lamps).toEqual([true, true, true, true]); expect(v.lamps).toEqual([true, true, true, true]);
    const small = (x: number, y: number, z: number, push: [number, number, number]) => d.hit({ at: new THREE.Vector3(x, y, z), push: new THREE.Vector3(...push), depth: 0.05, wide: 0.12, fold: 0.2 }).map((b) => b.what);
    expect(small(0.68, 0.1, 2.33, [0, 0, -1])).toEqual(['lamp']); expect(d.lamps).toEqual([false, true, true, true]);
    expect(small(-0.68, 0.1, -2.33, [0, 0, 1])).toEqual(['lamp']); expect(d.lamps).toEqual([false, true, true, false]);
    expect(small(-1.02, 0.43, 0.82, [1, 0, 0])).toContain('mirror'); expect(d.mirrors).toEqual([true, false]);
    expect(small(0.8, 0.6, 0.1, [-1, 0, 0])).toEqual(['window']); expect(d.glass.filter((p) => p.state === 'out')).toHaveLength(1);
    expect(small(0, 0.62, 0.9, [0, -0.6, -0.8])).toEqual(['screen']); expect(d.glass.find((p) => p.front)!.state).toBe('cracked');
    expect(small(0.68, 0.1, 2.33, [0, 0, -1])).toEqual([]); // what is broken cannot break again
    v.dispose();
  });
  it('can be made good again, and lends the cabin its shape from when it was new', () => {
    const v = car(), before = reach(v); v.dents.hit(nose); const dented = reach(v).max.z;
    expect(v.dents.asNew(() => reach(v).max.z)).toBeCloseTo(before.max.z, 4); expect(reach(v).max.z).toBeCloseTo(dented, 6);
    v.dents.repair(); expect(reach(v).max.z).toBeCloseTo(before.max.z, 4); expect(v.dents.lamps).toEqual([true, true, true, true]); expect(v.dents.glass.every((p) => p.state === 'whole')).toBe(true); v.dispose();
  });
});

describe('crashes', () => {
  it('cost nothing at walking pace and more and more after that', () => { expect(crush(2)).toBe(0); expect(toll(3)).toBe(0); expect(crush(14)).toBeGreaterThan(0.35); expect(toll(14)).toBeGreaterThan(toll(8) * 2); });
  it('dent the end that hit, in proportion to the speed', () => {
    const slow = car(), fast = car(), z = snout(slow); smash(slow, 5); smash(fast, 13);
    expect(slow.health).toBeGreaterThan(900); expect(fast.health).toBeLessThan(760); expect(fast.health).toBeGreaterThan(550);
    expect(z - snout(fast)).toBeGreaterThan((z - snout(slow)) * 2); expect(fast.lamps).toEqual([false, false, true, true]); slow.dispose(); fast.dispose();
  });
  it('are reported once, at the place, with what broke', () => {
    const v = car(), p = v.position, k = smash(v, 12); expect(k.length).toBeGreaterThan(0); expect(k.length).toBeLessThan(4); expect(k[0].at.z).toBeGreaterThan(p.z + 1.8); expect(k[0].hard).toBeGreaterThan(8); expect(k[0].broken.map((b) => b.what)).toContain('lamp'); v.dispose();
  });
  it('on one corner break the lamp on that corner', () => { const v = car(); smash(v, 6, 0.5, 0.95); expect(v.lamps[0]).toBe(false); expect(v.lamps[1]).toBe(true); v.dispose(); });
  it('are not worked out for vehicles nobody can see, but still count', () => { const v = car(); Vehicle.watcher.set(0, 0, 5000); const z = reach(v).max.z; smash(v, 13); expect(v.health).toBeLessThan(800); expect(reach(v).max.z).toBeCloseTo(z, 5); v.dispose(); });
});

describe('the state of a vehicle', () => {
  it('goes from light smoke to dark smoke to fire', () => { expect([1000, 640, 380, 240, 0].map(stageOf)).toEqual(['sound', 'light', 'dark', 'fire', 'wreck']); });
  it('never goes to pieces at once: it burns first, for two to three seconds', () => {
    const v = car(); v.damage(5000); expect(v.health).toBeGreaterThan(0); expect(v.wrecked).toBe(false); expect(v.fuse).toBeGreaterThanOrEqual(2); expect(v.fuse).toBeLessThanOrEqual(3.01);
    let t = 0; while (v.burning < v.fuse && t < 10) { v.fixedUpdate(FIXED_DT); t += FIXED_DT; } expect(t).toBeCloseTo(v.fuse, 1); v.dispose();
  });
});
