import * as THREE from 'three';
import { InstancedProp, poseMatrix } from '../render/Instancing';
import { mergeByMaterial } from '../render/Batching';
import { RAPIER, groups, L, ALL } from '../physics/Physics';
import type { Physics } from '../physics/Physics';

type V2 = [number, number];
export type PostKind = 'food' | 'water' | 'snacks' | 'okada';
/** A spot where a vendor or rider waits. `pose: 'sit'` uses the seated idle. */
export interface Post { x: number; z: number; yaw: number; kind: PostKind; pose?: 'sit' | 'stand' }

export interface GateFrame {
  /** gate centre on the road and the gate's yaw (local +Z points into campus) */
  x: number; z: number; yaw: number;
  /** half the carriageway width at the gate */
  halfRoad: number;
}

const OKADA_COLOURS = [0xb3121b, 0x0f3d8a, 0x151515, 0xb3121b, 0x6b0f12, 0x0f3d8a, 0x9a9da3];

/** A Bajaj-Boxer-style commuter motorcycle on its side stand. Forward +Z, ground y = 0. */
export function makeOkada(): { group: THREE.Group; paint: THREE.Material } {
  const g = new THREE.Group(), bike = new THREE.Group();
  bike.rotation.z = 0.13; // leaning on the side stand
  g.add(bike);
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.35, metalness: 0.8 });
  const engine = new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.6, metalness: 0.5 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xfff2c8, emissiveIntensity: 0.3 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); bike.add(o); return o;
  };
  for (const z of [0.66, -0.62]) {
    add(new THREE.TorusGeometry(0.29, 0.065, 6, 16), black, 0, 0.33, z, 0, 0).rotation.y = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 8), steel, 0, 0.33, z, 0, Math.PI / 2);
  }
  add(new THREE.BoxGeometry(0.26, 0.28, 0.42), engine, 0, 0.42, 0.02);          // engine
  add(new THREE.BoxGeometry(0.08, 0.08, 1.0), steel, 0, 0.62, 0.02, -0.18);      // frame spine
  add(new THREE.BoxGeometry(0.3, 0.2, 0.44), paint, 0, 0.8, 0.2);               // tank
  add(new THREE.BoxGeometry(0.26, 0.1, 0.72), black, 0, 0.82, -0.32);            // long seat (rider + passengers)
  add(new THREE.BoxGeometry(0.24, 0.16, 0.5), paint, 0, 0.68, -0.4);             // side panels
  add(new THREE.BoxGeometry(0.16, 0.04, 0.5), paint, 0, 0.66, -0.62, 0.25);      // rear mudguard
  add(new THREE.BoxGeometry(0.12, 0.04, 0.36), paint, 0, 0.66, 0.68, -0.4);      // front mudguard
  for (const x of [-0.08, 0.08]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), steel, x, 0.66, 0.6, 0.38); // fork
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), steel, 0, 1.02, 0.47, 0, Math.PI / 2);  // handlebar
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), lamp, 0, 0.9, 0.62, Math.PI / 2);        // headlamp
  add(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 8), steel, 0.14, 0.36, -0.3, Math.PI / 2 + 0.12); // exhaust
  return { group: g, paint };
}

/**
 * Life at the main gate, outside the arch: an okada park (a row of bikes under a shade, riders on a
 * bench), and two roadside stalls selling pure water and snacks. Placed in the gate's frame on
 * whichever shoulder is free; returns the posts the game fills with people.
 */
export function buildGateLife(physics: Physics, frame: GateFrame, isFree: (x: number, z: number) => boolean) {
  const root = new THREE.Group(); root.name = 'gate-life';
  const posts: Post[] = [];
  const toWorld = (lx: number, lz: number): V2 => {
    const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw);
    return [frame.x + lx * c + lz * s, frame.z - lx * s + lz * c];
  };
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const box = (lx: number, lz: number, hx: number, hy: number, hz: number, yaw = 0) => {
    const [x, z] = toWorld(lx, lz), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), frame.yaw + yaw);
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, hy, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)), body);
  };
  const local = new THREE.Group(); local.position.set(frame.x, 0, frame.z); local.rotation.y = frame.yaw; root.add(local);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; local.add(o); return o; };

  // pick the free shoulder outside the gate (local z < 0 is outside)
  // (the road splits around an island further out, so everything sits 3-12 m outside the wall)
  // the forecourt may be wide: walk outward until there is a clear shoulder
  const shoulder = (sx: number, zs: number[], dxs: number[]) => {
    for (let o = frame.halfRoad + 4.6; o < frame.halfRoad + 26; o += 0.8) if (zs.every((z) => dxs.every((dx) => { const [x, wz] = toWorld(sx * (o + dx), z); return isFree(x, wz); }))) return o;
    return null;
  };
  const park = [1, -1].map((s) => ({ s, o: shoulder(s, [-3.5, -7, -10.5], [0.6, 3.4]) })).filter((q) => q.o !== null).sort((a, b) => a.o! - b.o!)[0];
  const side = park?.s ?? 0, off = park?.o ?? 0;
  let bikes = 0;
  if (side) {
    // seven bikes nose-in to the kerb, angled like a real rank
    const transforms: THREE.Matrix4[] = [];
    for (let i = 0; i < 7; i++) {
      const lz = -3.5 - i * 1.15, lx = side * (off + 0.6);
      const [x, z] = toWorld(lx, lz);
      transforms.push(poseMatrix(x, z, frame.yaw + side * (Math.PI / 2 + 0.5)));
    }
    const { group, paint } = makeOkada();
    const prop = new InstancedProp(group, transforms, { paint, colors: OKADA_COLOURS, collapse: true });
    root.add(prop.root);
    bikes = transforms.length;
    box(side * (off + 0.6), -3.5 - 3 * 1.15, 0.9, 0.5, 4.2);
    // shade: a tarpaulin on four poles behind the bikes, with a bench under it
    const tarp = new THREE.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.8, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
    const pole = new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.5, metalness: 0.6 });
    const sx = side * (off + 3.4), sz = -7;
    add(new THREE.PlaneGeometry(3.2, 5).rotateX(-Math.PI / 2 + 0.06), tarp, sx, 2.4, sz);
    for (const [px, pz] of [[-1.5, -2.4], [1.5, -2.4], [-1.5, 2.4], [1.5, 2.4]]) add(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), pole, sx + px, 1.2, sz + pz);
    add(new THREE.BoxGeometry(0.4, 0.06, 3.0), wood, sx + side * 0.6, 0.45, sz);
    for (const pz of [-1.3, 1.3]) add(new THREE.BoxGeometry(0.36, 0.45, 0.06), wood, sx + side * 0.6, 0.22, sz + pz);
    // two riders sit on the bench facing the road, two stand by the bikes
    for (const pz of [-0.7, 0.8]) { const [x, z] = toWorld(sx + side * 0.25, sz + pz); posts.push({ x, z, yaw: frame.yaw - side * Math.PI / 2, kind: 'okada', pose: 'sit' }); }
    for (const i of [1, 5]) { const [x, z] = toWorld(side * (off - 0.4), -3.5 - i * 1.15); posts.push({ x, z, yaw: frame.yaw + side * Math.PI / 2 + Math.PI, kind: 'okada' }); }
  }

  // roadside stalls on the other shoulder: a table under a big umbrella
  const stallSide = side ? -side : 1;
  const umbrella = new THREE.MeshStandardMaterial({ color: 0xe8b21c, roughness: 0.7, side: THREE.DoubleSide });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1e7a46, roughness: 0.9 });
  const goods = new THREE.MeshStandardMaterial({ color: 0xdfe9f2, roughness: 0.3, transparent: true, opacity: 0.85 });
  const snack = new THREE.MeshStandardMaterial({ color: 0xd8562a, roughness: 0.6 });
  let stalls = 0;
  for (const [lz, kind] of [[-4.5, 'water'], [-10, 'snacks']] as const) {
    const so = shoulder(stallSide, [lz], [0.4, 1.2, 2.2]); if (so === null) continue;
    const lx = stallSide * (so + 1.2);
    add(new THREE.BoxGeometry(1.4, 0.06, 0.8), cloth, lx, 0.8, lz);
    for (const [dx, dz] of [[-0.62, -0.34], [0.62, -0.34], [-0.62, 0.34], [0.62, 0.34]]) add(new THREE.BoxGeometry(0.05, 0.8, 0.05), cloth, lx + dx, 0.4, lz + dz);
    // sachets of pure water in a bowl / packs of snacks
    if (kind === 'water') add(new THREE.CylinderGeometry(0.35, 0.25, 0.22, 12), goods, lx, 0.94, lz);
    else for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.14, 0.06, 0.24), snack, lx - 0.4 + (k % 3) * 0.4, 0.86, lz - 0.15 + Math.floor(k / 3) * 0.3);
    add(new THREE.ConeGeometry(1.5, 0.5, 10, 1, true), umbrella, lx, 2.3, lz);
    add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), cloth, lx + 0.5, 1.1, lz);
    box(lx, lz, 0.72, 0.45, 0.42);
    // the trader stands behind the table, facing the road
    const [px, pz] = toWorld(lx + stallSide * 0.85, lz);
    posts.push({ x: px, z: pz, yaw: frame.yaw - stallSide * Math.PI / 2, kind });
    stalls++;
  }
  // the stalls and shade are a few dozen small parts: one draw per material instead
  mergeByMaterial(local);
  return { root, posts, bikes, stalls };
}
