import * as THREE from 'three';
import { Vehicle, trafficKind, type VehicleKind } from './Vehicle';
import { Humanoid } from '../actors/Humanoid';
import { Physics, L, groups, RAPIER } from '../physics/Physics';
import { drivable, type RoadGraph } from '../world/RoadGraph';
import { clamp, pick } from '../core/math';
import { NPC, ease } from '../actors/NPC';
import { cast, type Role } from '../people/Looks';
import type { Spec } from '../people/Spec';

/** who sat at the wheel, so that the same person gets out of it */
export const whoDrove = new WeakMap<Vehicle, Spec>();

export type DriverMode = 'cruise' | 'chase' | 'parked';

/** Somebody on foot, as a driver sees them. */
export interface Walker { at: Readonly<THREE.Vector3>; vel: Readonly<THREE.Vector3>; /** the player */ you?: boolean }

/**
 * How far in front of its nose (m) the nearest person in a vehicle's way is, or Infinity. The way is the strip it will
 * cover on its present bend (`turn`, 1/m, left positive), and somebody walking counts for every spot between here and where they
 * will be once it has gone by.
 */
export function inTheWay(v: { at: { x: number; z: number }; yaw: number; speed: number; half: readonly number[]; turn: number }, people: readonly Walker[], reach: number) {
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), nose = v.half[2], wide = v.half[0] + 0.5; let near = Infinity;
  for (const p of people) {
    const dx = p.at.x - v.at.x, dz = p.at.z - v.at.z, z = dx * s + dz * c, gap = z - nose; if (gap < -0.6 || gap > reach || gap >= near) continue;
    const x = dx * c - dz * s, mid = (v.turn * z * z) / 2, soon = Math.min(2.6, (Math.max(0, gap) + nose * 2) / Math.max(v.speed, 2.5)), then = x + (p.vel.x * c - p.vel.z * s) * soon - mid;
    if (Math.abs(x - mid) < wide || Math.abs(then) < wide || (x - mid) * then < 0) near = Math.max(0, gap); // there now, there then, or crossing between
  }
  return near;
}

/** How many ride in the back of a keke met on the road. Drivers wait until they are nearly full; the seat by the kerb is the last to go. */
const RIDERS = [0, 1, 2, 2, 3, 3];
/** the back seat by the kerb, where one gets in and out */
export const KERB = 2;

/** An AI driver controlling a vehicle along the road graph. */
export class AIDriver {
  /** the share of their usual speed everybody keeps today (see Weather.driverSpeed) */
  static care = 1;
  /** everybody on foot, filled in by the game before every step */
  static walkers: Walker[] = [];
  humanoid: Humanoid | null = null;
  riders: Humanoid[] = [];
  private gone = false; private watched = true;
  /** how many are on the back bench, or on their way to it */
  private aboard = 0;
  get full() { return this.aboard > 2; }
  edge = 0; toNode = 0; nextE = -1;
  mode: DriverMode = 'cruise';
  private stuckT = 0; private reverseT = 0; private blockedT = 0; private waitT = 0; private steered = 0;
  /** going round something that is not going to move: seconds left, and on which side (left positive) */
  private around = 0; private side = 1; private patience = 6 + Math.random() * 5; private passing: RAPIER.Collider | null = null;
  honk = false;
  /** seconds for which something frightening makes them drive much faster than they should */
  fright = 0;
  limit = 9;
  chaseTarget = new THREE.Vector3();
  female = Math.random() < 0.25;
  /** their own share of courage (low is bold), and what they are */
  nerve = Math.random(); role: Role = 'driver';
  /** after somebody who hit them and drove off: how fast that one goes now (m/s), so that they stop behind and not in the boot. They mind people on foot, that one too. */
  rage = false; quarry = 0;
  /** leaning on the horn */
  blare = false;

  constructor(public vehicle: Vehicle, private physics: Physics, private roads: RoadGraph) {}

  private someone(role: Role, female: boolean) { return cast(role, female ? 'female' : 'male', Math.floor(Math.random() * 1e9), { ...NPC.setting, ease }); }

  async seat(scene: THREE.Scene, security = false) {
    const h = new Humanoid(this.physics), hired = ['keke', 'korope', 'danfo'].includes(this.vehicle.spec.kind); if (hired && !security) this.female = Math.random() < 0.02;
    this.role = security ? 'guard' : hired ? 'driver' : pick(['lecturer', 'lecturer', 'staff', 'elder', 'student'] as const); const who = this.someone(this.role, !security && this.female);
    if (!(await h.dress(who))) return; whoDrove.set(this.vehicle, who);
    this.humanoid = h;
    this.vehicle.sit(h);
    void scene;
    if (this.vehicle.spec.kind === 'keke' && !security) await this.fill(RIDERS[Math.floor(Math.random() * RIDERS.length)]);
  }

  /** People on a keke's back bench. They move up: whoever gets in next has the seat by the kerb. */
  async fill(n: number) {
    this.aboard = n;
    for (const seat of [0, 1, KERB].slice(0, n)) {
      const h = new Humanoid(this.physics), female = Math.random() < 0.5;
      if (!(await h.dress(this.someone(Math.random() < 0.85 ? 'student' : 'staff', female)))) continue;
      if (this.gone) { h.dispose(); return; } // driven off or thrown out while loading
      this.riders.push(h); this.vehicle.sit(h, seat);
    }
  }
  /** Riders only move while someone can see them do it. */
  watch(distance: number) { this.watched = distance < 60; for (const h of this.riders) h.root.visible = distance < 160; }
  // ---------------------------------------------------------------- stopping for somebody, and taking them where they want to go
  /** where to pull in, and how long to stand there (s) before driving on */
  private pull: { at: THREE.Vector3; wait: number } | null = null;
  /** where the one in the back wants to go: the road, how far along it (0 to 1) and the end of it to make for */
  private fare: { edge: number; t: number; node: number; at: THREE.Vector3; way: Int32Array } | null = null;
  /** Somebody at `at` wants to get in: pull in there, and give them `wait` seconds. */
  hail(at: THREE.Vector3, wait = 14) { this.pull = { at: at.clone(), wait }; }
  /** It is pulling in for somebody, or stands there. */
  get called() { return !!this.pull; }
  /** It has pulled in and stands. */
  get standing() { return !!this.pull && Math.abs(this.vehicle.speed) < 0.6; }
  /** The way to the road nearest to (x, z), or null if no road leads there. */
  private plan(x: number, z: number) {
    const R = this.roads, p = R.nearestPoint(x, z, 8, drivable); if (!p) return null; const e = R.edges[p.edge], here = this.vehicle.position, next = R.nodes[this.toNode], first = Math.hypot(next.x - here.x, next.z - here.z), at = new THREE.Vector3(p.p[0], 0, p.p[1]);
    let best: { node: number; far: number; way: Int32Array } | null = null;
    for (const node of e.oneway ? [e.a] : [e.a, e.b]) { // it can be reached from either end of its road
      const way = R.towards(node, true); let far = first + e.len * Math.abs((node === e.a ? 0 : 1) - p.t), n = this.toNode;
      for (let k = 0; n !== node && way[n] >= 0 && k < 4000; k++) { far += R.edges[way[n]].len; n = R.other(way[n], n); }
      if (n === node && (!best || far < best.far)) best = { node, far, way };
    }
    const on = this.edge === p.edge ? ((at.x - here.x) * (next.x - here.x) + (at.z - here.z) * (next.z - here.z)) / (first || 1) : -1; if (on > 8 && on < first + 1) best = { node: best?.node ?? e.a, far: on, way: best?.way ?? R.towards(e.a, true) }; // further along the road it is on
    return best && { edge: p.edge, t: p.t, at, ...best };
  }
  /** How far it is by road (m) to (x, z), or null. */
  quote(x: number, z: number) { return this.plan(x, z)?.far ?? null; }
  /** Drive there. Returns how far it is. */
  carry(x: number, z: number): number | null { const f = this.plan(x, z); if (!f) return null; this.fare = f; this.pull = null; this.nextE = this.choose(); return f.far; }
  /** Has it brought them there? */
  get arrived() { return !!this.fare && this.standing; }
  /** Nobody to wait for or to take anywhere any more. */
  release() { this.pull = this.fare = null; }
  /** Put it on the road just short of where it is going (the ride is skipped). */
  jumpAhead() { const f = this.fare; if (!f) return; const e = this.roads.edges[f.edge], on = f.node === e.a, back = Math.min(14, e.len * (on ? f.t : 1 - f.t)) / e.len; this.place(f.edge, on ? f.t - back : 1 - f.t - back, on); this.nextE = this.roads.nextEdge(this.toNode, this.edge); }
  /** The next road: the way to where somebody wants to go, or whichever they like. */
  private choose() {
    const f = this.fare; if (f && this.edge !== f.edge) { const n = this.toNode === f.node ? f.edge : f.way[this.toNode]; if (n >= 0) return n; }
    return this.roads.nextEdge(this.toNode, this.edge);
  }

  /** Take the riders off; returns how many there were. */
  clear() { const n = this.riders.length; this.gone = true; for (const h of this.riders) h.dispose(); this.riders = []; return n; }

  /** Put the vehicle on an edge heading toward one of its nodes. */
  place(edge: number, t: number, towardB = Math.random() < 0.5) {
    const e = this.roads.edges[edge];
    if (e.oneway) towardB = true;
    this.edge = edge; this.toNode = towardB ? e.b : e.a;
    const from = this.roads.nodes[towardB ? e.a : e.b], to = this.roads.nodes[this.toNode];
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    const lane = e.oneway ? 0 : e.width * 0.25;
    const x = from.x + dx * t + (-dz / l) * lane, z = from.z + dz * t + (dx / l) * lane;
    const yaw = Math.atan2(dx, dz);
    const b = this.vehicle.body;
    b.setTranslation({ x, y: 1.0, z }, true);
    b.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true);
    this.vehicle.launch(5);
    this.nextE = this.roads.nextEdge(this.toNode, this.edge);
    this.vehicle.driver = 'ai';
  }

  private lanePoint(edge: number, toward: number, dist: number, aside = 0) {
    const e = this.roads.edges[edge];
    const fromN = this.roads.nodes[this.roads.other(edge, toward)], toN = this.roads.nodes[toward];
    const dx = toN.x - fromN.x, dz = toN.z - fromN.z, l = Math.hypot(dx, dz) || 1;
    const lane = (e.oneway ? 0 : e.width * 0.25) - aside; // the lane is to the right of the middle, `aside` to the left of the lane
    const t = clamp(dist / l, 0, 1);
    return new THREE.Vector3(fromN.x + dx * t + (-dz / l) * lane, 0, fromN.z + dz * t + (dx / l) * lane);
  }

  update(dt: number) {
    const v = this.vehicle;
    this.humanoid?.update(dt);
    if (this.watched) for (const h of this.riders) h.update(dt);
    if (v.wrecked || this.mode === 'parked') { this.honk = this.blare; v.input = { throttle: 0, brake: 0, steer: 0, handbrake: true }; return; }
    const pos = v.position, fwd = v.forward, speed = v.speed;
    let target: THREE.Vector3;
    let desired = this.limit;

    if (this.mode === 'chase') {
      target = this.chaseTarget.clone();
      desired = 22; if (this.rage) { const gap = target.distanceTo(pos); desired = Math.min(17, Math.max(this.quarry * 0.9, Math.sqrt(2 * 3.2 * Math.max(0, gap - 7)))); }
    } else {
      // progress along the current edge
      const e = this.roads.edges[this.edge];
      const fromN = this.roads.nodes[this.roads.other(this.edge, this.toNode)], toN = this.roads.nodes[this.toNode];
      const dx = toN.x - fromN.x, dz = toN.z - fromN.z, len = Math.hypot(dx, dz) || 1;
      const along = ((pos.x - fromN.x) * dx + (pos.z - fromN.z) * dz) / len;
      const look = 5 + Math.abs(speed) * 0.55;
      if (len - along < 2.5) this.advance();
      const remaining = len - along;
      this.around = Math.max(0, this.around - dt);
      let aside = this.around > 0 ? this.side * (v.spec.half[0] * 2 + 1.1) : 0;
      if (this.passing?.isValid()) { // wide enough for the way it stands, and not back into the lane until the whole of it is behind
        const o = this.passing.translation(), ux = dx / len, uz = dz / len, gap = (o.x - pos.x) * ux + (o.z - pos.z) * uz, own = v.spec.half[0], lane = e.oneway ? 0 : e.width * 0.25;
        if (gap > -v.spec.half[2] - 4 && gap < 14) {
          const h = this.passing.halfExtents() ?? { x: 1, z: 2.3 }, r = new THREE.Quaternion().copy(this.passing.rotation() as THREE.Quaternion), over = (x: number, z: number) => { const a = new THREE.Vector3(x, 0, z).applyQuaternion(r); return Math.abs(a.x * uz - a.z * ux); };
          const wide = over(1, 0) * h.x + over(0, 1) * h.z + own + 0.75, off = (o.x - fromN.x) * uz - (o.z - fromN.z) * ux + lane;
          this.around = Math.max(this.around, 0.6); if (gap > -1) desired = Math.min(desired, 2.8); aside = clamp(off + this.side * wide, lane - e.width / 2 + own - 1, lane + e.width / 2 - own + 1);
        } else this.passing = null;
      }
      if (this.pull && !this.around) { const lane = e.oneway ? 0 : e.width * 0.25, gap = Math.hypot(this.pull.at.x - pos.x, this.pull.at.z - pos.z); aside = -Math.max(0, e.width / 2 - lane - v.spec.half[0] - 0.3) * clamp((22 - gap) / 12, 0, 1); }
      if (remaining > look) target = this.lanePoint(this.edge, this.toNode, along + look, aside);
      else target = this.lanePoint(this.nextE, this.roads.other(this.nextE, this.toNode), look - remaining, aside);
      // pulling in for somebody: over to the kerb, and to a stop
      if (this.fare && !this.pull && this.edge === this.fare.edge) { const gap = (this.toNode === e.b ? this.fare.t : 1 - this.fare.t) * len - along; if (gap < 45 && gap > -8) this.pull = { at: this.fare.at.clone(), wait: Infinity }; }
      // slow down for the corner ahead
      const nN = this.roads.nodes[this.roads.other(this.nextE, this.toNode)];
      const ndx = nN.x - toN.x, ndz = nN.z - toN.z, nl = Math.hypot(ndx, ndz) || 1;
      const turn = 1 - (dx * ndx + dz * ndz) / (len * nl); // 0 straight .. 2 U-turn
      if (remaining < 25) desired = Math.min(desired, clamp(this.limit * (1 - turn * 0.55), 3.5, this.limit));
      if (this.pull) { const gap = (this.pull.at.x - pos.x) * fwd.x + (this.pull.at.z - pos.z) * fwd.z - 1; desired = gap > 0.4 ? Math.min(desired, Math.sqrt(2 * 1.9 * gap)) : 0; if (this.standing && (this.pull.wait -= dt) <= 0) this.pull = null; }
      this.fright = Math.max(0, this.fright - dt); this.limit = (e.width >= 8 ? 14 : e.width >= 6 ? 11 : 8) * AIDriver.care * (this.fright > 0 ? 1.6 : 1);
    }

    // steering toward the target in local space (+x is left)
    const local = target.clone().sub(pos).applyQuaternion(v.quaternion.invert());
    const angle = Math.atan2(local.x, local.z);
    // the wheel angle whose circle passes through the target, as a share of what this vehicle can turn at this speed
    const reach = Math.max(3, Math.hypot(local.x, local.z));
    let steer = clamp(Math.atan((2 * v.wheelbase * Math.sin(angle)) / reach) / v.drive.limit, -1, 1);
    if (Math.abs(angle) > 1.4) steer = Math.sign(angle);
    if (Math.abs(angle) > 0.6) desired = Math.min(desired, 5);

    // obstacle check straight ahead
    const ahead = 3 + Math.abs(speed) * 1.3;
    const origin = pos.clone().addScaledVector(fwd, v.spec.half[2] + 0.3); origin.y += 0.3;
    const hit = this.physics.raycast(origin, fwd, ahead, groups(L.VEHICLE, L.VEHICLE | L.WORLD), v.body);
    let brake = 0, throttle = 0;
    if (hit && this.mode !== 'chase') {
      const body = hit.collider.parent(), vehicle = !!body?.isDynamic(), still = !vehicle || Math.hypot(body!.linvel().x, body!.linvel().z) < 0.5, room = hit.toi - (vehicle ? 2.4 : 1.1);
      if (this.around > 0 && still && room > -1.6) desired = Math.min(desired, 2.6); // squeezing past it
      else { desired = Math.min(desired, Math.max(0, room * 0.8)); if (speed > 1 && (speed * speed) / (2 * Math.max(0.3, room)) > 3.2) brake = 1; }
      if (Math.abs(speed) < 0.7) this.blockedT += dt;
      // nobody waits for a wall; for another vehicle they do, until they have had enough of it
      if (still && this.reverseT <= 0 && this.blockedT > (vehicle ? this.patience : 1.2)) {
        this.blockedT = 0; this.patience = 6 + Math.random() * 5; const back = this.physics.raycast(pos.clone().addScaledVector(fwd, -v.spec.half[2] - 0.2), fwd.clone().negate(), 3.2, groups(L.VEHICLE | L.SENSE, L.VEHICLE | L.CHARACTER | L.WORLD), v.body);
        if (hit.toi < 3.4 && !back) this.reverseT = vehicle ? 2.4 : 1.5 + Math.random() * 0.8;
        if (vehicle) { this.around = 7; this.passing = hit.collider; this.side = this.free(v, 1) || !this.free(v, -1) ? 1 : -1; }
      }
    } else this.blockedT = 0;
    // people: nobody drives into them, not even security on a chase (you, the one they are after, are another matter)
    const people = this.mode === 'chase' && !this.rage ? AIDriver.walkers.filter((w) => !w.you) : AIDriver.walkers, gap = inTheWay({ at: pos, yaw: v.yaw, speed, half: v.spec.half, turn: Math.tan(this.steered * v.drive.limit) / v.wheelbase }, people, 5 + Math.max(0, speed) * 2.4);
    this.steered = steer;
    if (gap < Infinity) {
      if (Math.abs(speed) < 0.6) { this.waitT += dt; this.blockedT = Math.max(this.blockedT, this.waitT); }
      // they stop short of them, and after a good while creep on so that people make room
      const room = gap - 1.7; desired = Math.min(desired, this.waitT > 7 ? 0.9 : Math.sqrt(2 * 3.2 * Math.max(0, room)));
      if (speed > desired + 0.8) brake = Math.max(brake, clamp((speed * speed) / (2 * Math.max(0.4, room)) / 6.5, 0.25, 1));
    } else this.waitT = Math.max(0, this.waitT - dt * 3);
    this.honk = this.blare || (this.blockedT > 1.5 && this.blockedT % 2 < 0.4);

    if (this.reverseT > 0) {
      this.reverseT -= dt;
      const behind = inTheWay({ at: pos, yaw: v.yaw + Math.PI, speed: -speed, half: v.spec.half, turn: 0 }, AIDriver.walkers, 2.5) < 2.5; if (behind) this.reverseT = 0;
      v.input = { throttle: behind ? 0.3 : 0, brake: behind || speed < -1.9 ? 0 : 0.6, steer: -steer, handbrake: behind };
      return;
    }
    if (speed < desired - (desired < 1.5 ? 0.15 : 0.5) && desired > 0.3) throttle = clamp((desired - speed) * 0.35, 0.2, 1);
    else if (desired <= 0.3) brake = Math.max(brake, 0.4);
    else if (speed > desired + 1.5) brake = Math.max(brake, clamp((speed - desired) * 0.25, 0.2, 1));

    // stuck against something: back up
    if (throttle > 0.3 && Math.abs(speed) < 0.4) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 3 && this.blockedT < 1) { this.stuckT = 0; this.reverseT = 1.6; }
    if (v.upsideDownTime > 4) v.rightSelf();
    if (speed < 0.65) brake = 0; // at a standstill the pedal would put it in reverse; with nothing pressed it stays where it is

    v.input = { throttle, brake, steer, handbrake: false };
  }

  /** Back to ordinary driving, from wherever they have ended up: along the nearest road, the way they face. */
  rejoin() {
    this.mode = 'cruise'; this.rage = this.blare = false; const v = this.vehicle, R = this.roads, p = R.nearestPoint(v.position.x, v.position.z, 8, drivable); if (!p) return; const e = R.edges[p.edge], a = R.nodes[e.a], b = R.nodes[e.b], f = v.forward;
    this.edge = p.edge; this.toNode = e.oneway || (b.x - a.x) * f.x + (b.z - a.z) * f.z >= 0 ? e.b : e.a; this.nextE = this.choose(); this.stuckT = this.reverseT = this.blockedT = 0; this.passing = null; this.around = 0;
  }
  /** Gets down for a while; the vehicle is still theirs. */
  getDown(): Humanoid | null { const h = this.humanoid; this.humanoid = null; this.mode = 'parked'; this.vehicle.driver = null; return h; }
  /** Behind the wheel again. */
  getBack(h: Humanoid) { this.humanoid = h; this.vehicle.sit(h); this.vehicle.driver = 'ai'; }

  /** Is the strip beside the vehicle, on its left (1) or right (-1), free for the next few metres? */
  private free(v: Vehicle, side: 1 | -1) {
    const fwd = v.forward, left = new THREE.Vector3(fwd.z, 0, -fwd.x), from = v.position.addScaledVector(left, side * (v.spec.half[0] * 2 + 0.9));
    return !this.physics.raycast(from, fwd, v.spec.half[2] + 11, groups(L.VEHICLE, L.VEHICLE | L.WORLD), v.body);
  }

  private advance() {
    const from = this.toNode;
    this.edge = this.nextE;
    this.toNode = this.roads.other(this.edge, from);
    this.nextE = this.choose();
  }

  /** Remove the driver humanoid (when the player jacks the car). Returns it for the NPC system. */
  eject(): Humanoid | null {
    const h = this.humanoid; this.humanoid = null;
    this.vehicle.driver = null;
    return h;
  }
}

/** Spawns and despawns AI traffic around the player. */
export class TrafficManager {
  drivers: AIDriver[] = [];
  target = 14;
  constructor(private physics: Physics, private roads: RoadGraph, private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  async spawnNear(center: THREE.Vector3, minR: number, maxR: number, kind?: VehicleKind, security = false) {
    const ok = (e: { width: number; hw: string }) => e.width >= 4.5 && e.hw !== 'track';
    for (let tries = 0; tries < 6; tries++) {
      const rp = this.roads.randomPointNear(center.x, center.z, minR, maxR, ok);
      if (!rp) continue;
      const { edge: ei, t, x, z } = rp;
      if (this.vehicles.some((v) => v.position.distanceTo(new THREE.Vector3(x, 0, z)) < 12)) continue;
      const k: VehicleKind = kind ?? trafficKind();
      const v = new Vehicle(this.physics, k, new THREE.Vector3(x, 1, z), 0, security ? 0xf4f4f4 : undefined);
      this.scene.add(v.root); this.vehicles.push(v);
      const drv = new AIDriver(v, this.physics, this.roads);
      drv.place(ei, t);
      if (security) drv.mode = 'chase';
      this.drivers.push(drv);
      drv.seat(this.scene, security);
      return drv;
    }
    return null;
  }

  update(dt: number, center: THREE.Vector3, removeVehicle: (v: Vehicle) => void) {
    for (const d of this.drivers) { d.watch(d.vehicle.position.distanceTo(center)); d.update(dt); }
    // despawn far cars that are still AI-driven
    for (const d of [...this.drivers]) {
      const far = d.vehicle.position.distanceTo(center) > 380;
      if ((far && d.vehicle.driver !== 'player') || d.vehicle.driver === 'player' && !d.humanoid) {
        d.clear();
        if (d.vehicle.driver !== 'player') removeVehicle(d.vehicle);
        this.drivers.splice(this.drivers.indexOf(d), 1);
      }
    }
  }

  driverOf(v: Vehicle) { return this.drivers.find((d) => d.vehicle === v); }
}

export { RAPIER };
