import * as THREE from 'three';
import { loadGLTF } from '../core/Assets';
import type { VehicleMesh } from './VehicleModels';
import { UNION_BLUE } from './KekeModel';
import { makePlates, plateSpots, type PlateSpot } from './Plates';

/**
 * Cars built by Luigi (.claude/skills/luigi): a `body` node and one `wheel` node, one material per part,
 * forward +Z, left +X, origin at chassis height. `parked` is the same car at about a quarter of the triangles,
 * `far` a shell of about a thousand for cars across the car park.
 */
export const CARS = { saloon: 'assets/vehicles/camry_big_daddy', suv: 'assets/vehicles/highlander', suv08: 'assets/vehicles/highlander08', korope: 'assets/vehicles/korope' } as const;
export type CarId = keyof typeof CARS;
export type Detail = 'full' | 'parked' | 'far';
export const FILE: Record<Detail, string> = { full: '', parked: '_parked', far: '_far' };
/** The files a car comes in. Koropes only ever drive or wait at a gate, never in a car-park bay, so they need no lighter copies. */
export const filesOf = (id: CarId): string[] => (id === 'korope' ? [FILE.full] : Object.values(FILE)).map((v) => `${CARS[id]}${v}.glb`);
/** Koropes, like kekes, wear one livery: the campus blue over mid grey. */
export const LIVERY: Partial<Record<CarId, number>> = { korope: UNION_BLUE };
const SKIRT_GREY = 0x868a8e;
const loaded = new Map<string, { body: THREE.Mesh[]; wheel: THREE.Mesh[]; plates: PlateSpot[] }>();

export function registerCar(key: string, scene: THREE.Object3D) {
  const pick = (name: string) => { const out: THREE.Mesh[] = []; scene.getObjectByName(name)?.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };
  const body = pick('body'), wheel = pick('wheel');
  const blank = body.find((m) => (m.material as THREE.Material).name === 'plate');
  if (body.length && wheel.length) loaded.set(key, { body, wheel, plates: blank ? plateSpots(blank.geometry) : [] });
}

/** Load every car file. A missing file is not an error: the hand-built saloon stands in for it. */
export async function loadCars() {
  await Promise.all((Object.keys(CARS) as CarId[]).flatMap((id) => filesOf(id).map(async (f) => {
    const g = await loadGLTF(`${import.meta.env?.BASE_URL ?? '/'}${f}`);
    if (g) registerCar(id + f.slice(CARS[id].length, -4), g.scene);
  })));
}

/** Where this car's plates go (empty until its file is loaded). */
export const carPlates = (id: CarId) => loaded.get(id)?.plates ?? [];

/** A fresh car in `color`, or null if its file is not loaded. `plate` picks its number; leave it out for a blank plate. Wheels come as front left, front right, rear left, rear right. */
export function makeCar(id: CarId, color: number, detail: Detail = 'full', plate?: number): VehicleMesh | null {
  const src = loaded.get(id + FILE[detail]);
  if (!src) return null;
  const lamp = (c: number, rough: number, metal = 0, glow = c) => new THREE.MeshStandardMaterial({ color: c, emissive: glow, emissiveIntensity: 0.2, roughness: rough, metalness: metal });
  const own: Record<string, THREE.Material> = {
    // a waxed but sun-worn finish: the coat is rough enough to spread the sun along a panel instead of a white spike
    paint: new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0.15, specularIntensity: 0.7, clearcoat: 0.45, clearcoatRoughness: 0.24 }),
    // tinted; darker on parked cars, which have no cabin behind it, and solid from far off
    glass: detail === 'far' ? new THREE.MeshStandardMaterial({ color: 0x11161b, roughness: 0.25 })
      : new THREE.MeshPhysicalMaterial({ color: 0x0d1216, roughness: 0.06, metalness: 0.1, transparent: true, opacity: detail === 'parked' ? 0.93 : 0.88 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xe8eef2, roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }),
    bowl: lamp(0xa9aeb2, 0.35, 0.9, 0xfff4d6), tail: lamp(0xc1121f, 0.15),
    // the second colour of a two-tone car: the grey skirts of the campus koropes
    grey: new THREE.MeshPhysicalMaterial({ color: SKIRT_GREY, roughness: 0.55, specularIntensity: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
  };
  for (const [name, m] of Object.entries(own)) m.name = name;
  own.paint.userData.exact = own.grey.userData.exact = true;
  const headlights: THREE.Mesh[] = [], taillights: THREE.Mesh[] = [];
  const copy = (m: THREE.Mesh) => {
    const name = (m.material as THREE.Material).name, o = new THREE.Mesh(m.geometry, own[name] ?? m.material);
    o.castShadow = name !== 'lens' && name !== 'glass'; o.receiveShadow = true;
    if (name === 'bowl') headlights.push(o); else if (name === 'tail') taillights.push(o);
    return o;
  };
  const body = new THREE.Group(); body.add(...src.body.map(copy));
  if (plate !== undefined) { const p = makePlates(src.plates, plate); if (p) body.add(p); }
  const wheels = [1, -1, 1, -1].map((side) => {
    const w = new THREE.Group(), face = new THREE.Group(); face.add(...src.wheel.map(copy));
    if (side < 0) face.rotation.y = Math.PI; // the cover faces outward on both sides
    w.add(face); return w;
  });
  return { body, wheels, headlights, taillights };
}
