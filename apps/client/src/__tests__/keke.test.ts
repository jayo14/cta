import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLEET, makeTvsKing, registerKeke, stickerGeometry } from '../vehicles/KekeModel';
import { makeKeke } from '../vehicles/VehicleModels';
import { SPECS, trafficKind } from '../vehicles/Vehicle';
import { fitSeat, holdPose, reach } from '../actors/Seating';
import type { SlotMap } from '../anim/Retarget';

function file() {
  const scene = new THREE.Group();
  for (const [name, mats] of Object.entries({ body: ['paint', 'canvas', 'seat', 'glass', 'bowl', 'tail', 'num', 'sug'], bar: ['trim'], fork: ['paint', 'trim'], wheel: ['rubber', 'alloy'] })) {
    const g = new THREE.Group(); g.name = name; scene.add(g);
    for (const m of mats) g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: m })));
  }
  return scene;
}
const bone = (parent: THREE.Object3D, x: number, y: number, z: number) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe('campus keke', () => {
  it('has a hand-built stand-in until its file is loaded', () => {
    expect(makeTvsKing(0)).toBeNull(); expect(makeKeke().wheels).toHaveLength(3);
  });
  it('comes with three wheels, a fork and a handlebar that turn, and its own lamps', () => {
    registerKeke(file());
    const a = makeTvsKing(1)!, b = makeTvsKing(2)!;
    expect(a.wheels).toHaveLength(3); expect(a.fork).toBeDefined(); expect(a.bar).toBeDefined();
    expect(a.wheels.map((w) => Math.round(w.children[0].rotation.y))).toEqual([0, 0, 3]);
    expect(a.taillights[0].material).not.toBe(b.taillights[0].material);
    const shell = (k: typeof a) => (k.body.children[0].children[0] as THREE.Mesh).geometry; expect(shell(a)).toBeInstanceOf(THREE.BufferGeometry); expect(shell(a)).toBe(shell(b));
    registerKeke(file(), true); expect(makeTvsKing(3)!.body.children[0]).toBeInstanceOf(THREE.LOD);
  });
  it('gives each keke its own round number, cut from inside the sheet', () => {
    for (const n of [106, 23, 72, 112]) expect(FLEET).toContain(n);
    expect(new Set(FLEET).size).toBe(FLEET.length);
    const g = new THREE.PlaneGeometry(), u = [0, 31, 77].map((n) => { const v = stickerGeometry(g, g.clone(), n).attributes.uv; return Array.from(v.array as Float32Array); });
    expect(u[0].slice(0, 8)).not.toEqual(u[1].slice(0, 8));
    for (const l of u) for (const x of l) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); }
  });
  it('is the default way round campus: most traffic is kekes', () => {
    const n: Record<string, number> = {}; for (let i = 0; i < 1000; i++) { const k = trafficKind((i + 0.5) / 1000); n[k] = (n[k] ?? 0) + 1; }
    expect(n.keke).toBe(600); expect(n.danfo).toBe(80);
  });
});

describe('seating', () => {
  it('reaches a point in range and stretches towards one that is not', () => {
    const r = new THREE.Group(), up = bone(r, 0, 1, 0), low = bone(up, 0, -0.3, 0), end = bone(low, 0, -0.25, 0); r.updateMatrixWorld(true);
    const t = new THREE.Vector3(0.1, 0.8, 0.3); reach(up, low, end, t, new THREE.Vector3(0, -1, 0));
    expect(at(end).distanceTo(t)).toBeLessThan(1e-3); expect(at(low).distanceTo(at(up))).toBeCloseTo(0.3);
    reach(up, low, end, new THREE.Vector3(0, 1, 5), new THREE.Vector3(0, -1, 0)); expect(at(end).z).toBeGreaterThan(0.5);
  });
  it('puts hips on the seat, and does not drift when the clip holds still', () => {
    const car = new THREE.Group(), root = new THREE.Group(); car.position.set(5, 1, -3); car.rotation.y = 1; car.add(root);
    const hips = bone(root, 0, 0.6, 0), spine1 = bone(hips, 0, 0.1, 0), neck = bone(spine1, 0, 0.4, 0), map = { hips, spine1, neck } as SlotMap, fit = SPECS.keke.driverFit!;
    for (let i = 0; i < 50; i++) { const undo = holdPose(map); fitSeat(root, map, car, fit); if (i < 49) undo(); }
    expect(car.worldToLocal(at(hips)).distanceTo(fit.hips)).toBeLessThan(1e-6);
    expect(new THREE.Euler().setFromQuaternion(spine1.quaternion).x).toBeCloseTo(fit.lean!);
  });
});
