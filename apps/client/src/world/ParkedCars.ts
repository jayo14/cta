import * as THREE from 'three';
import { makePrivateCar, type VehicleMesh } from '../vehicles/VehicleModels';
import { SPECS, passengerCar } from '../vehicles/Vehicle';
import { carPlates, makeCar, type CarId } from '../vehicles/CarModels';
import { parkedPlates } from '../vehicles/Plates';
import { InstancedProp, poseMatrix } from '../render/Instancing';
import { RAPIER, groups, L, ALL } from '../physics/Physics';
import type { Physics } from '../physics/Physics';

type V2 = [number, number];
export interface Bay { x: number; z: number; yaw: number; occupied: boolean; color: number }

const BAY_W = 2.6, BAY_D = 5.2, AISLE = 6.5;
/** Paint colours of the parked fleet: mostly silver, white, black and grey, as Lagos car parks are. */
const FLEET = [0xc9ccd1, 0xeeeeee, 0x18191b, 0x6d7077, 0x8a1c1c, 0x1d3f74, 0xc9ccd1, 0xeeeeee, 0x2f4f3a, 0x9a8f7a];

function inside(x: number, z: number, ring: V2[]) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/**
 * Parking bays inside a car-park polygon. Rows run along the polygon's longest edge: two rows of bays
 * back to back, then an aisle, repeating. A bay is kept when all four corners are inside the polygon
 * and `isFree` says the spot is open ground. `fill` of them get a car.
 */
export function layoutBays(ring: V2[], isFree: (x: number, z: number) => boolean, rand = Math.random, fill = 0.7): Bay[] {
  if (ring.length < 3) return [];
  // row direction = longest edge
  let best = 0, ux = 1, uz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) { best = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; }
  }
  const vx = -uz, vz = ux;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * ux + z * uz, v = x * vx + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const bays: Bay[] = [];
  const period = BAY_D * 2 + AISLE;
  for (let base = v0 + 0.6; base + BAY_D <= v1; base += period) {
    for (const [off, facing] of [[BAY_D / 2, -1], [BAY_D * 1.5, 1]] as const) {
      const v = base + off;
      if (v + BAY_D / 2 > v1) continue;
      for (let u = u0 + BAY_W / 2 + 0.6; u + BAY_W / 2 <= u1 - 0.6; u += BAY_W) {
        const at = (du: number, dv: number): V2 => [ux * (u + du) + vx * (v + dv), uz * (u + du) + vz * (v + dv)];
        const corners = [at(-BAY_W / 2, -BAY_D / 2), at(BAY_W / 2, -BAY_D / 2), at(BAY_W / 2, BAY_D / 2), at(-BAY_W / 2, BAY_D / 2)];
        const [x, z] = at(0, 0);
        if (!corners.every(([cx, cz]) => inside(cx, cz, ring)) || !isFree(x, z)) continue;
        // nose toward the aisle side so cars can drive straight out
        const yaw = Math.atan2(vx * facing, vz * facing);
        bays.push({ x, z, yaw, occupied: rand() < fill, color: FLEET[Math.floor(rand() * FLEET.length)] });
      }
    }
  }
  return bays;
}

/** Chassis centre height of each car resting on its wheels (from Vehicle SPECS: wheelY and a settled suspension). */
export const CHASSIS_Y: Record<CarId, number> = { saloon: 0.66, suv: 0.74, suv08: 0.74, korope: 0.58 };

/** A car put together on its wheels, and the paint its copies recolour. */
function standing(kind: CarId, car: VehicleMesh) {
  const template = new THREE.Group(); template.add(car.body);
  SPECS[kind].wheels.forEach(({ x, z, radius }, i) => { const w = car.wheels[i]; w.position.set(x, radius - CHASSIS_Y[kind], z); template.add(w); });
  const coat = car.body.children.map((o) => (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial).find((m) => m?.clearcoat > 0 && !m.transparent);
  return { template, paint: coat as THREE.Material };
}

/** Which copy stands for a parked car `d` metres away: 0 detailed, 1 the thousand-triangle shell of the same car. Nothing plainer: a box shows as a box, however far off. */
export const parkedTier = (d: number, hasShell: boolean) => (hasShell && d >= ParkedCars.NEAR ? 1 : 0);

/** The two shapes a kind of car is parked in, built once and shared by every car park. */
type Shapes = { near: InstancedProp; shell?: InstancedProp };
function shapes(kind: CarId): Shapes {
  const near = standing(kind, makePrivateCar(kind, 0xffffff, 'parked')), far = makeCar(kind, 0xffffff, 'far'), shell = far && standing(kind, far);
  return { near: new InstancedProp(near.template, [], { paint: near.paint, colors: [], collapse: true }), shell: shell ? new InstancedProp(shell.template, [], { paint: shell.paint, colors: [], collapse: true, castShadow: false }) : undefined };
}

/** Every copy of one car in one car park, so a car park behind the camera costs nothing. */
class Fleet {
  readonly root = new THREE.Group();
  readonly sets: (InstancedProp | undefined)[];
  readonly plates: ReturnType<typeof parkedPlates>;
  constructor(kind: CarId, of: Shapes, bays: Bay[], ids: number[]) {
    const poses = bays.map((b) => poseMatrix(b.x, b.z, b.yaw, CHASSIS_Y[kind])), colors = bays.map((b) => b.color);
    this.sets = [of.near, of.shell].map((p) => p && new InstancedProp(p, poses, { colors })); for (const p of this.sets) if (p) this.root.add(p.root);
    this.plates = parkedPlates(carPlates(kind), poses, ids); if (this.plates) this.root.add(this.plates.mesh);
  }
}

/** Static parked cars for every car park: instanced, with a collider each, and painted bay lines. */
export class ParkedCars {
  readonly root = new THREE.Group();
  readonly bays: Bay[];
  readonly occupied: Bay[];
  /** what stands in each occupied bay */
  readonly kinds: CarId[] = [];
  private fleets: Fleet[] = [];
  /** bay -> its fleet and its place in it */
  private spot: [Fleet, number][] = [];
  private tier: number[] = [];
  private taken = new Set<number>();
  static NEAR = 32;
  private colliders: (RAPIER.Collider | null)[] = [];

  constructor(private physics: Physics, lots: V2[][], isFree: (x: number, z: number) => boolean, seed = 7, shuttle = new Set<number>()) {
    let s = seed; const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.root.name = 'parked-cars';
    const parks = lots.map((ring) => layoutBays(ring, isFree, rand, 0.5)); this.bays = parks.flat();
    const shuttleBay = new Set(parks.flatMap((park, i) => (shuttle.has(i) ? park : [])));
    this.occupied = this.bays.filter((b) => b.occupied);
    this.paintLines();
    if (!this.occupied.length) return;
    for (const b of this.occupied) this.kinds.push(shuttleBay.has(b) ? 'korope' : passengerCar(rand())); // a shuttle rank is koropes, not private cars
    for (const kind of Object.keys(CHASSIS_Y) as CarId[]) {
      if (!this.kinds.includes(kind)) continue;
      const of = shapes(kind);
      for (const park of parks) {
        const here = new Set(park), ids = this.kinds.flatMap((k, i) => (k === kind && here.has(this.occupied[i]) ? [i] : [])); if (!ids.length) continue;
        const f = new Fleet(kind, of, ids.map((i) => this.occupied[i]), ids);
        this.fleets.push(f); this.root.add(f.root); ids.forEach((i, j) => { this.spot[i] = [f, j]; });
      }
    }
    this.tier = this.occupied.map(() => -1);
    this.updateLOD(Infinity, Infinity);
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.occupied.forEach((b, i) => {
      const [hx, hy, hz] = SPECS[this.kinds[i]].half;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
      this.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy + 0.28, hz).setTranslation(b.x, CHASSIS_Y[this.kinds[i]] + 0.04, b.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)), body));
    });
  }

  /** White bay lines on the tarmac, one merged mesh. */
  private paintLines() {
    if (!this.bays.length) return;
    const geos: THREE.BufferGeometry[] = [];
    for (const b of this.bays) for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.1, BAY_D * 0.9).rotateX(-Math.PI / 2);
      g.translate(side * BAY_W / 2, 0, 0); g.rotateY(b.yaw); g.translate(b.x, 0.02, b.z);
      geos.push(g);
    }
    const merged = new THREE.BufferGeometry();
    const n = geos.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3);
    const idx: number[] = []; let o = 0;
    for (const g of geos) { pos.set(g.attributes.position.array as Float32Array, o * 3); for (const i of g.index!.array) idx.push(i + o); o += g.attributes.position.count; }
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3)); merged.setIndex(idx); merged.computeVertexNormals();
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true; this.root.add(m);
  }

  /** Swap copies between the two sets by distance from (x, z). Cheap: call a few times a second. */
  updateLOD(x: number, z: number) {
    this.occupied.forEach((b, i) => {
      const [f, j] = this.spot[i], t = parkedTier(Math.hypot(b.x - x, b.z - z), !!f.sets[1]);
      if (t === this.tier[i]) return;
      this.tier[i] = t; f.sets.forEach((p, k) => p?.setVisible(j, k === t));
    });
    for (const f of this.fleets) for (const p of f.sets) p?.flush();
  }

  /** The nearest occupied bay within `r` of (x, z), as an index into `occupied`, or -1. */
  nearest(x: number, z: number, r = 3.2) {
    let best = -1, bd = r * r;
    this.occupied.forEach((b, i) => {
      if (this.taken.has(i)) return;
      const d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  /** All that stand within `r` of a place, nearest first. */
  within(x: number, z: number, r: number) {
    const d = (i: number) => Math.hypot(this.occupied[i].x - x, this.occupied[i].z - z);
    return this.occupied.map((_, i) => i).filter((i) => !this.taken.has(i) && d(i) < r).sort((a, b) => d(a) - d(b));
  }

  /** Hand a parked car over to the game as a real vehicle: hide its copy and remove its collider. */
  take(i: number) {
    const b = this.occupied[i]; if (!b || this.taken.has(i)) return null;
    const [f, j] = this.spot[i]; this.taken.add(i);
    for (const p of f.sets) p?.hide(j); f.plates?.remove(j);
    const c = this.colliders[i]; if (c) { this.physics.world.removeCollider(c, false); this.colliders[i] = null; }
    return b;
  }
}
