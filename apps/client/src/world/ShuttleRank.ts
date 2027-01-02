import * as THREE from 'three';
import { makeKeke } from '../vehicles/VehicleModels';
import { SPECS } from '../vehicles/Vehicle';
import { FLEET } from '../vehicles/KekeModel';
import { mergeByMaterial } from '../render/Batching';
import { RAPIER, groups, L, ALL } from '../physics/Physics';
import type { Physics } from '../physics/Physics';

type V2 = [number, number];

/**
 * The campus shuttle rank, as filmed at Third Gate on 2 January 2027: a row of kekes standing
 * nose-out on bare laterite, waiting for passengers, with the koropes parked behind them
 * (those come from ParkedCars, which fills a shuttle lot with koropes instead of private cars).
 */
export function kekeRank(physics: Physics, ring: V2[], count = 8, seed = 11): THREE.Group | null {
  if (ring.length < 3) return null;
  // the longest edge is the open side the kekes face
  let best = -1, a: V2 = ring[0], b: V2 = ring[1];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > best) { best = len; a = p; b = q; }
  }
  const dx = (b[0] - a[0]) / best, dz = (b[1] - a[1]) / best;      // along the edge
  const mid: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const centre = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length] as V2, [0, 0] as V2);
  // inward normal: the side the rank stands on, so the kekes face out of the lot
  let nx = -dz, nz = dx;
  if ((centre[0] - mid[0]) * nx + (centre[1] - mid[1]) * nz < 0) { nx = -nx; nz = -nz; }

  const s = SPECS.keke, rest = s.wheelY - s.suspRest;
  const group = new THREE.Group(); group.name = 'keke-rank';
  let r = seed; const rand = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gap = 2.0, span = Math.min(best - 4, (count - 1) * gap);
  const n = Math.max(1, Math.min(count, Math.floor(span / gap) + 1));
  const bodies: { x: number; z: number; yaw: number }[] = [];

  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * span;
    const jitter = (rand() - 0.5) * 0.35, back = 3.0 + (rand() - 0.5) * 0.5;
    const x = mid[0] + dx * (t + jitter) + nx * back;
    const z = mid[1] + dz * (t + jitter) + nz * back;
    const yaw = Math.atan2(-nx, -nz) + (rand() - 0.5) * 0.22;     // nose out of the lot
    const km = makeKeke(FLEET[(i * 5 + seed) % FLEET.length]);
    const one = new THREE.Group();
    one.add(km.body);
    s.wheels.forEach((wd, k) => { const wm = km.wheels[k]; wm.position.set(wd.x, rest, wd.z); one.add(wm); });
    if (km.fork) { km.fork.position.set(0, rest, s.wheels[0].z); one.add(km.fork); }
    if (km.bar) one.add(km.bar);
    one.position.set(x, 0, z); one.rotation.y = yaw;
    mergeByMaterial(one);
    group.add(one);
    bodies.push({ x, z, yaw });
  }

  // they are solid: you can walk into one, and a vehicle can shunt against it
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const [hx, hy, hz] = s.half;
  for (const p of bodies) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
    physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy + 0.3, hz).setTranslation(p.x, hy + 0.3, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)),
      body,
    );
  }
  return group;
}
