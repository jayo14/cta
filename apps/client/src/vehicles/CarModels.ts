import * as THREE from 'three';
import { loadGLTF } from '../core/Assets';
import type { VehicleMesh } from './VehicleModels';

/**
 * Cars built by Luigi (.claude/skills/luigi): a `body` node and one `wheel` node, one material per part,
 * forward +Z, left +X, origin at chassis height. `parked` is the same car at about a fifth of the triangles.
 */
const CARS = { saloon: 'assets/vehicles/camry_big_daddy' } as const;
export type CarId = keyof typeof CARS;
const loaded = new Map<string, { body: THREE.Mesh[]; wheel: THREE.Mesh[] }>();

export function registerCar(key: string, scene: THREE.Object3D) {
  const pick = (name: string) => { const out: THREE.Mesh[] = []; scene.getObjectByName(name)?.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };
  const body = pick('body'), wheel = pick('wheel');
  if (body.length && wheel.length) loaded.set(key, { body, wheel });
}

/** Load every car file. A missing file is not an error: the hand-built saloon stands in for it. */
export async function loadCars() {
  await Promise.all((Object.keys(CARS) as CarId[]).flatMap((id) => ['', '_parked'].map(async (v) => {
    const g = await loadGLTF(`${import.meta.env?.BASE_URL ?? '/'}${CARS[id]}${v}.glb`);
    if (g) registerCar(id + v, g.scene);
  })));
}

/** A fresh car in `color`, or null if its file is not loaded. Wheels come as front left, front right, rear left, rear right. */
export function makeCar(id: CarId, color: number, parked = false): VehicleMesh | null {
  const src = loaded.get(id + (parked ? '_parked' : ''));
  if (!src) return null;
  const lamp = (c: number, rough: number, metal = 0) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.2, roughness: rough, metalness: metal });
  const own: Record<string, THREE.Material> = {
    paint: new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.12 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1b2430, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.62, clearcoat: 1 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xe8eef2, roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }),
    bowl: lamp(0xfff4d6, 0.15, 0.6), tail: lamp(0xc1121f, 0.15),
  };
  const headlights: THREE.Mesh[] = [], taillights: THREE.Mesh[] = [];
  const copy = (m: THREE.Mesh) => {
    const name = (m.material as THREE.Material).name, o = new THREE.Mesh(m.geometry, own[name] ?? m.material);
    o.castShadow = name !== 'lens' && name !== 'glass'; o.receiveShadow = true;
    if (name === 'bowl') headlights.push(o); else if (name === 'tail') taillights.push(o);
    return o;
  };
  const body = new THREE.Group(); body.add(...src.body.map(copy));
  const wheels = [1, -1, 1, -1].map((side) => {
    const w = new THREE.Group(), face = new THREE.Group(); face.add(...src.wheel.map(copy));
    if (side < 0) face.rotation.y = Math.PI; // the cover faces outward on both sides
    w.add(face); return w;
  });
  return { body, wheels, headlights, taillights };
}
