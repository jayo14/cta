import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeCar, registerCar } from '../vehicles/CarModels';
import { makeSaloon } from '../vehicles/VehicleModels';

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
});
