import * as THREE from 'three';
import { Vehicle, trafficKind, type VehicleKind } from './Vehicle';
import { Humanoid } from '../actors/Humanoid';
import { Physics, L, groups, RAPIER } from '../physics/Physics';
import type { RoadGraph } from '../world/RoadGraph';
import { clamp, pick } from '../core/math';
import { MALE_MODELS, FEMALE_MODELS, SHIRTS, skinTone } from '../actors/NPC';

export type DriverMode = 'cruise' | 'chase' | 'parked';

/** How many ride in the back of a keke met on the road. Drivers wait until they are nearly full. */
const RIDERS = [0, 1, 2, 2, 3, 3];

/** An AI driver controlling a vehicle along the road graph. */
export class AIDriver {
  /** the share of their usual speed everybody keeps today (see Weather.driverSpeed) */
  static care = 1;
  humanoid: Humanoid | null = null;
  riders: Humanoid[] = [];
  private gone = false; private watched = true;
  edge = 0; toNode = 0; nextE = -1;
  mode: DriverMode = 'cruise';
  private stuckT = 0; private reverseT = 0; private blockedT = 0;
  honk = false;
  limit = 9;
  chaseTarget = new THREE.Vector3();
  female = Math.random() < 0.25;

  constructor(public vehicle: Vehicle, private physics: Physics, private roads: RoadGraph) {}

  async seat(scene: THREE.Scene, security = false) {
    const h = new Humanoid(this.physics);
    const model = security ? 'man_Swat' : pick(this.female ? FEMALE_MODELS : MALE_MODELS);
    if (!(await h.init(`/assets/characters/npc/${model}.glb`, 1.75, new THREE.Color(security ? 0x232a33 : pick(SHIRTS)), skinTone()))) return;
    this.humanoid = h;
    this.vehicle.sit(h);
    void scene;
    if (this.vehicle.spec.kind === 'keke' && !security) await this.fill(RIDERS[Math.floor(Math.random() * RIDERS.length)]);
  }

  /** People on a keke's back bench: one sits by a side, two take both sides, the third squeezes between them. */
  async fill(n: number) {
    for (const seat of n === 3 ? [0, 2, 1] : n === 2 ? [0, 2] : n === 1 ? [pick([0, 2])] : []) {
      const h = new Humanoid(this.physics), female = Math.random() < 0.5;
      if (!(await h.init(`/assets/characters/npc/${pick(female ? FEMALE_MODELS : MALE_MODELS)}.glb`, female ? 1.66 : 1.74, new THREE.Color(pick(SHIRTS)), skinTone()))) continue;
      if (this.gone) { h.dispose(); return; } // driven off or thrown out while loading
      this.riders.push(h); this.vehicle.sit(h, seat);
    }
  }
  /** Riders only move while someone can see them do it. */
  watch(distance: number) { this.watched = distance < 60; for (const h of this.riders) h.root.visible = distance < 160; }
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

  private lanePoint(edge: number, toward: number, dist: number) {
    const e = this.roads.edges[edge];
    const fromN = this.roads.nodes[this.roads.other(edge, toward)], toN = this.roads.nodes[toward];
    const dx = toN.x - fromN.x, dz = toN.z - fromN.z, l = Math.hypot(dx, dz) || 1;
    const lane = e.oneway ? 0 : e.width * 0.25;
    const t = clamp(dist / l, 0, 1);
    return new THREE.Vector3(fromN.x + dx * t + (-dz / l) * lane, 0, fromN.z + dz * t + (dx / l) * lane);
  }

  update(dt: number) {
    const v = this.vehicle;
    this.humanoid?.update(dt);
    if (this.watched) for (const h of this.riders) h.update(dt);
    if (v.wrecked || this.mode === 'parked') { v.input = { throttle: 0, brake: 0, steer: 0, handbrake: true }; return; }
    const pos = v.position, fwd = v.forward, speed = v.speed;
    let target: THREE.Vector3;
    let desired = this.limit;

    if (this.mode === 'chase') {
      target = this.chaseTarget.clone();
      desired = 22;
    } else {
      // progress along the current edge
      const e = this.roads.edges[this.edge];
      const fromN = this.roads.nodes[this.roads.other(this.edge, this.toNode)], toN = this.roads.nodes[this.toNode];
      const dx = toN.x - fromN.x, dz = toN.z - fromN.z, len = Math.hypot(dx, dz) || 1;
      const along = ((pos.x - fromN.x) * dx + (pos.z - fromN.z) * dz) / len;
      const look = 5 + Math.abs(speed) * 0.55;
      if (len - along < 2.5) this.advance();
      const remaining = len - along;
      if (remaining > look) target = this.lanePoint(this.edge, this.toNode, along + look);
      else target = this.lanePoint(this.nextE, this.roads.other(this.nextE, this.toNode), look - remaining);
      // slow down for the corner ahead
      const nN = this.roads.nodes[this.roads.other(this.nextE, this.toNode)];
      const ndx = nN.x - toN.x, ndz = nN.z - toN.z, nl = Math.hypot(ndx, ndz) || 1;
      const turn = 1 - (dx * ndx + dz * ndz) / (len * nl); // 0 straight .. 2 U-turn
      if (remaining < 25) desired = Math.min(desired, clamp(this.limit * (1 - turn * 0.55), 3.5, this.limit));
      this.limit = (e.width >= 8 ? 14 : e.width >= 6 ? 11 : 8) * AIDriver.care;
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
    const hit = this.physics.raycast(origin, fwd, ahead, groups(L.VEHICLE, L.VEHICLE | L.CHARACTER | L.WORLD), v.body);
    let brake = 0, throttle = 0;
    if (hit && this.mode !== 'chase') {
      const k = 1 - hit.toi / ahead;
      desired = Math.min(desired, Math.max(0, (hit.toi - 3) * 0.8));
      if (k > 0.5) brake = 1;
      this.blockedT += dt;
    } else this.blockedT = 0;
    this.honk = this.blockedT > 1.5 && this.blockedT % 2 < 0.4;

    if (this.reverseT > 0) {
      this.reverseT -= dt;
      v.input = { throttle: 0, brake: 1, steer: -steer, handbrake: false };
      return;
    }
    if (speed < desired - 0.5) throttle = clamp((desired - speed) * 0.35, 0.2, 1);
    else if (speed > desired + 1.5) brake = Math.max(brake, clamp((speed - desired) * 0.25, 0.2, 1));

    // stuck against something: back up
    if (throttle > 0.3 && Math.abs(speed) < 0.4) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 3 && this.blockedT < 1) { this.stuckT = 0; this.reverseT = 1.6; }
    if (v.upsideDownTime > 4) v.rightSelf();

    v.input = { throttle, brake, steer, handbrake: false };
  }

  private advance() {
    const from = this.toNode;
    this.edge = this.nextE;
    this.toNode = this.roads.other(this.edge, from);
    this.nextE = this.roads.nextEdge(this.toNode, this.edge);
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
