import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CARS, makeCar, registerCar, type CarId } from '../vehicles/CarModels';
import { SPECS, passengerCar, trafficKind } from '../vehicles/Vehicle';
import { UNION_BLUE } from '../vehicles/KekeModel';
import { makePrivateCar, makeSaloon } from '../vehicles/VehicleModels';

function file() {
  const scene = new THREE.Group(), part = (parent: THREE.Object3D, name: string) => parent.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name })));
  const body = new THREE.Group(), wheel = new THREE.Group(); body.name = 'body'; wheel.name = 'wheel';
  for (const n of ['chrome', 'glass', 'paint', 'bowl', 'tail', 'lens']) part(body, n);
  part(wheel, 'rubber'); scene.add(body, wheel); return scene;
}

describe('car models', () => {
  it('falls back to the hand-built saloon until a file is loaded', () => {
    expect(makeCar('saloon', 0xff0000)).toBeNull();
    expect(makeSaloon(0xff0000).wheels).toHaveLength(4);
  });
  it('paints each copy on its own and exposes the lamps the game switches', () => {
    registerCar('saloon', file());
    const a = makeCar('saloon', 0xff0000)!, b = makeCar('saloon', 0x0000ff)!;
    const paint = (c: typeof a) => (c.body.children.find((o) => ((o as THREE.Mesh).material as THREE.MeshPhysicalMaterial).clearcoat > 0 && !((o as THREE.Mesh).material as THREE.Material).transparent) as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
    expect(paint(a).color.getHex()).toBe(0xff0000); expect(paint(b).color.getHex()).toBe(0x0000ff);
    expect(a.headlights).toHaveLength(1); expect(a.taillights).toHaveLength(1);
    expect(a.taillights[0].material).not.toBe(b.taillights[0].material);
  });
  it('turns the right-hand wheels round so covers face outward', () => {
    registerCar('saloon', file());
    expect(makeCar('saloon', 0)!.wheels.map((w) => Math.round(w.children[0].rotation.y))).toEqual([0, 3, 0, 3]);
  });
  it('puts two 2004-07 Highlanders on the road for every 2008-10', () => {
    const n: Record<CarId, number> = { saloon: 0, suv: 0, suv08: 0, korope: 0 };
    for (let i = 0; i < 1000; i++) n[passengerCar((i + 0.5) / 1000)]++;
    expect(n).toEqual({ saloon: 700, suv: 200, suv08: 100, korope: 0 });
  });
  it('paints every korope campus blue, whatever colour it is asked for', () => {
    registerCar('korope', file());
    const coats = makePrivateCar('korope', 0xff0000).body.children.map((o) => ((o as THREE.Mesh).material as THREE.MeshPhysicalMaterial)).filter((m) => m.clearcoat > 0 && !m.transparent);
    expect(coats.map((m) => m.color.getHex())).toEqual([UNION_BLUE]);
  });
  it('keeps koropes few: one shuttle in about twenty', () => {
    const n = { keke: 0, korope: 0 };
    for (let i = 0; i < 1000; i++) { const k = trafficKind((i + 0.5) / 1000); if (k === 'keke' || k === 'korope') n[k]++; }
    expect(n.korope).toBe(30); expect(n.korope / n.keke).toBeLessThan(0.06);
  });
  it('gives every car file its own handling numbers', () => {
    for (const id of Object.keys(CARS) as CarId[]) { expect(SPECS[id].kind).toBe(id); expect(SPECS[id].wheels).toHaveLength(4); }
  });
});
