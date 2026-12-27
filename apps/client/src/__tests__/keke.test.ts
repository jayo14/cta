import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLEET, makeTvsKing, registerKeke, stickerGeometry } from '../vehicles/KekeModel';
import { makeKeke } from '../vehicles/VehicleModels';
import { KEKE_BENCH, SPECS, trafficKind } from '../vehicles/Vehicle';
import { fitSeat, holdPose, measureBuild, reach, UPRIGHT } from '../actors/Seating';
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
    expect(n.keke).toBe(600); expect(n.korope).toBe(50); expect(n.danfo).toBeUndefined();
  });
});

describe('seating', () => {
  it('reaches a point in range and stretches towards one that is not', () => {
    const r = new THREE.Group(), up = bone(r, 0, 1, 0), low = bone(up, 0, -0.3, 0), end = bone(low, 0, -0.25, 0); r.updateMatrixWorld(true);
    const t = new THREE.Vector3(0.1, 0.8, 0.3); reach(up, low, end, t, new THREE.Vector3(0, -1, 0));
    expect(at(end).distanceTo(t)).toBeLessThan(1e-3); expect(at(low).distanceTo(at(up))).toBeCloseTo(0.3);
    reach(up, low, end, new THREE.Vector3(0, 1, 5), new THREE.Vector3(0, -1, 0)); expect(at(end).z).toBeGreaterThan(0.5);
  });
  /** a stick figure with real joints, sitting any way the clip left it */
  const person = (fold = 0) => {
    const car = new THREE.Group(), root = new THREE.Group(); car.position.set(5, 1, -3); car.rotation.y = 1; car.add(root);
    const hips = bone(root, 0, 0.95, -0.08), spine1 = bone(hips, 0, 0.12, 0), neck = bone(spine1, 0, 0.42, 0.02), head = bone(neck, 0, 0.09, 0);
    const map = { hips, spine1, neck, head } as SlotMap;
    for (const [s, k] of [['L', 1], ['R', -1]] as const) {
      const th = bone(hips, k * 0.11, -0.02, 0.08), sh = bone(th, 0, -0.43, 0), ft = bone(sh, 0, -0.39, 0), ua = bone(spine1, k * 0.17, 0.36, 0), fa = bone(ua, 0, -0.24, 0), hd = bone(fa, 0, -0.23, 0);
      Object.assign(map, { [`thigh${s}`]: th, [`shin${s}`]: sh, [`foot${s}`]: ft, [`upperarm${s}`]: ua, [`forearm${s}`]: fa, [`hand${s}`]: hd });
    }
    car.updateMatrixWorld(true); const build = measureBuild(root, map, 1.75); hips.rotation.x = fold;
    const p = (o: THREE.Object3D) => car.worldToLocal(at(o)), mid = () => p(map.thighL!).add(p(map.thighR!)).multiplyScalar(0.5);
    return { car, root, map, build, p, mid, pitch: () => { const d = p(neck).sub(mid()); return Math.atan2(d.z, d.y); } };
  };
  const driver = SPECS.keke.driverFit!, rider = (n: number) => ({ hips: SPECS.keke.passengerSeats[n], ...SPECS.keke.passengerFit!(n) });

  it('sits the driver upright however the clip left the spine, and stays put frame after frame', () => {
    for (const fold of [0, 1.4, -1, 2.4]) {
      const h = person(fold);
      for (let i = 0; i < 40; i++) { const undo = holdPose(h.map); fitSeat(h.root, h.map, h.car, driver, 0, 0, h.build); if (i % 2) undo(); } // even when the last fit was never taken off
      expect(h.mid().distanceTo(driver.hips)).toBeLessThan(1e-3);
      expect(THREE.MathUtils.radToDeg(h.pitch())).toBeGreaterThan(5); expect(THREE.MathUtils.radToDeg(h.pitch())).toBeLessThan(10);
      expect(h.p(h.map.footL!).y).toBeCloseTo(driver.feet.y + h.build.ankle);
    }
  });
  it('never folds anyone over, whatever angle is asked for', () => {
    for (const ask of [1.5, 0.6, -2]) { const h = person(); fitSeat(h.root, h.map, h.car, { ...driver, pitch: ask }, 0, 0, h.build); expect(h.pitch()).toBeLessThanOrEqual(UPRIGHT[1] + 1e-3); expect(h.pitch()).toBeGreaterThanOrEqual(UPRIGHT[0] - 1e-3); }
  });
  it('fits three on the bench: evenly spaced, the middle one forward, knees short of the partition, hands on the lap', () => {
    const { rear_left: l, rear_center: c, rear_right: r } = KEKE_BENCH;
    expect(l.x - c.x).toBeCloseTo(c.x - r.x); expect(c.z).toBeGreaterThan(l.z); expect(l.z).toBe(r.z);
    const three = [0, 1, 2].map((n) => { const h = person(), f = rider(n); fitSeat(h.root, h.map, h.car, f, 0, f.hips.x, h.build); return h; });
    for (const h of three) {
      expect(Math.max(h.p(h.map.shinL!).z, h.p(h.map.shinR!).z)).toBeLessThan(0.02); // the partition starts at .05
      for (const s of ['L', 'R'] as const) {
        const hand = h.p(h.map[`hand${s}`]!), elbow = h.p(h.map[`forearm${s}`]!), thigh = h.p(h.map[`thigh${s}`]!);
        expect(Math.abs(elbow.x)).toBeLessThan(0.56); expect(hand.y - thigh.y).toBeGreaterThan(0.05); expect(hand.y - thigh.y).toBeLessThan(0.16); expect(hand.z).toBeGreaterThan(thigh.z);
      }
    }
    // shoulders of neighbours pass one behind the other
    expect(three[1].p(three[1].map.upperarmL!).z - three[0].p(three[0].map.upperarmR!).z).toBeGreaterThan(0.1);
  });
});
