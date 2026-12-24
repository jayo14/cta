import * as THREE from 'three';
import { makeSaloon } from '../vehicles/VehicleModels';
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

/** Chassis centre height of a saloon resting on its wheels (from Vehicle SPECS: wheelY and a settled suspension). */
const CHASSIS_Y = 0.66;

const LOW_PAINT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.3 });
/** A ~150-triangle saloon for parked cars beyond NEAR metres: body, glasshouse, four wheels. */
function lowCar() {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.BoxGeometry(1.78, 0.62, 4.6), LOW_PAINT, 0, 0.07, 0);
  add(new THREE.BoxGeometry(1.5, 0.52, 2.3), new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.2 }), 0, 0.64, -0.3);
  const tyre = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  for (const [x, z] of [[0.78, 1.35], [-0.78, 1.35], [0.78, -1.35], [-0.78, -1.35]]) add(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 8).rotateZ(Math.PI / 2), tyre, x, -0.33, z);
  return g;
}

/** Static parked cars for every car park: instanced, with a collider each, and painted bay lines. */
export class ParkedCars {
  readonly root = new THREE.Group();
  readonly bays: Bay[];
  readonly occupied: Bay[];
  /** full-detail copies (near the player) and box copies (everywhere else) */
  readonly prop?: InstancedProp;
  readonly far?: InstancedProp;
  private near: boolean[] = [];
  static NEAR = 45;
  private colliders: (RAPIER.Collider | null)[] = [];

  constructor(private physics: Physics, lots: V2[][], isFree: (x: number, z: number) => boolean, seed = 7) {
    let s = seed; const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.root.name = 'parked-cars';
    this.bays = lots.flatMap((ring) => layoutBays(ring, isFree, rand, 0.5));
    this.occupied = this.bays.filter((b) => b.occupied);
    this.paintLines();
    if (!this.occupied.length) return;
    const car = makeSaloon(0xffffff, true);
    const template = new THREE.Group();
    template.add(car.body);
    [[0.78, 1.36], [-0.78, 1.36], [0.78, -1.36], [-0.78, -1.36]].forEach(([x, z], i) => { const w = car.wheels[i]; w.position.set(x, -0.335, z); template.add(w); });
    const paint = (car.body.children.find((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.MeshPhysicalMaterial).clearcoat > 0 && !((o as THREE.Mesh).material as THREE.Material).transparent) as THREE.Mesh).material as THREE.Material;
    const poses = this.occupied.map((b) => poseMatrix(b.x, b.z, b.yaw, CHASSIS_Y)), colors = this.occupied.map((b) => b.color);
    this.prop = new InstancedProp(template, poses, { paint, colors, collapse: true });
    this.far = new InstancedProp(lowCar(), poses, { paint: LOW_PAINT, colors, collapse: true, castShadow: false });
    this.root.add(this.prop.root, this.far.root);
    this.near = this.occupied.map(() => true);
    this.updateLOD(Infinity, Infinity);
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (const b of this.occupied) {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
      this.colliders.push(physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.9, 0.6, 2.3).setTranslation(b.x, 0.7, b.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)), body));
    }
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

  /** Swap copies between the detailed and box sets by distance from (x, z). Cheap: call a few times a second. */
  updateLOD(x: number, z: number) {
    if (!this.prop || !this.far) return;
    const r2 = ParkedCars.NEAR ** 2;
    this.occupied.forEach((b, i) => {
      const near = (b.x - x) ** 2 + (b.z - z) ** 2 < r2;
      if (near === this.near[i]) return;
      this.near[i] = near;
      this.prop!.setVisible(i, near); this.far!.setVisible(i, !near);
    });
    this.prop.flush(); this.far.flush();
  }

  /** The nearest occupied bay within `r` of (x, z), as an index into `occupied`, or -1. */
  nearest(x: number, z: number, r = 3.2) {
    let best = -1, bd = r * r;
    this.occupied.forEach((b, i) => {
      if (this.prop?.isHidden(i)) return;
      const d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  /** Hand a parked car over to the game as a real vehicle: hide its copy and remove its collider. */
  take(i: number) {
    const b = this.occupied[i]; if (!b || !this.prop) return null;
    this.prop.hide(i); this.far?.hide(i);
    const c = this.colliders[i]; if (c) { this.physics.world.removeCollider(c, false); this.colliders[i] = null; }
    return b;
  }
}
