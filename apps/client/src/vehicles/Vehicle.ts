import * as THREE from 'three';
import { COLUMN } from './KekeModel';
import { fitSeat, type SeatFit } from '../actors/Seating';
import type { Humanoid } from '../actors/Humanoid';
import { mergeByMaterial } from '../render/Batching';
import { Physics, RAPIER, L, groups } from '../physics/Physics';
import { PLATES } from './Plates';
import { clamp } from '../core/math';

const _v = new THREE.Vector3();
import type { CarId } from './CarModels';
import { makeDanfo, makeKeke, makePrivateCar, type VehicleMesh } from './VehicleModels';

export type VehicleKind = 'keke' | CarId | 'danfo';

interface WheelDef { x: number; z: number; radius: number; steer: boolean; drive: boolean; rear: boolean }
export interface VehicleSpec {
  kind: VehicleKind; label: string;
  half: [number, number, number];       // chassis collider half-extents
  /** upper body collider: half-extents, then its centre's height and z; by default a saloon's cabin */
  cabin?: [number, number, number, number, number];
  mass: number; comY: number;           // centre of mass height offset
  wheels: WheelDef[]; wheelY: number; suspRest: number;
  stiffness: number; damping: number; compression: number;
  engine: number; reverse: number; brake: number; drag: number; rolling: number;
  maxSteer: number; steerAtSpeed: number; latAccel: number; grip: number; rearGrip: number; handbrakeGrip: number;
  antiRoll: number; topSpeed: number;
  seat: THREE.Vector3; exitSide: number; passengerSeats: THREE.Vector3[];
  /** exact seating, where the cabin is open enough to see it */
  driverFit?: SeatFit; passengerFit?: (n: number) => Omit<SeatFit, 'hips'>;
}

/** Where the hips of three riders go on the keke's rear bench. */
export const KEKE_BENCH = { rear_left: new THREE.Vector3(0.325, 0.33, -0.45), rear_center: new THREE.Vector3(0, 0.33, -0.425), rear_right: new THREE.Vector3(-0.325, 0.33, -0.45) };

export const SPECS: Record<VehicleKind, VehicleSpec> = {
  // TVS King: 1.990 m wheelbase, 1.150 m rear track, 4.00-8 tyres, 347 kg empty; the weight sits towards the engine at the back
  keke: {
    kind: 'keke', label: 'Keke', half: [0.62, 0.32, 1.28], mass: 380, comY: -0.05,
    wheels: [
      { x: 0, z: 1.195, radius: 0.205, steer: true, drive: false, rear: false },
      { x: 0.575, z: -0.795, radius: 0.205, steer: false, drive: true, rear: true },
      { x: -0.575, z: -0.795, radius: 0.205, steer: false, drive: true, rear: true },
    ],
    wheelY: -0.18, suspRest: 0.22, stiffness: 30, damping: 3.2, compression: 2.2,
    engine: 1100, reverse: 500, brake: 6, drag: 1.4, rolling: 25,
    maxSteer: 0.62, steerAtSpeed: 0.07, latAccel: 7, grip: 2.2, rearGrip: 2.0, handbrakeGrip: 1.1,
    antiRoll: 0.25, topSpeed: 19,
    seat: new THREE.Vector3(0, 0.335, 0.235), exitSide: 1,
    passengerSeats: [KEKE_BENCH.rear_left, KEKE_BENCH.rear_center, KEKE_BENCH.rear_right],
    // measured in the model: backrest at z .095, cushion .278 high, floor -.12, underside of the roof 1.21 here and 1.24 over the bench
    driverFit: { hips: new THREE.Vector3(0, 0.335, 0.235), feet: new THREE.Vector3(0.17, -0.12, 0.57), pitch: 0.12, roof: 1.205, grip: new THREE.Vector3(0.375, 0.45, 0.588), pivot: COLUMN.at, axis: COLUMN.axis },
    // the outer two lie back against the bench, the middle one sits up, so three pairs of shoulders pass each other
    passengerFit: (n) => ({ feet: new THREE.Vector3(0.085, -0.128, -0.13), pitch: n === 1 ? 0.03 : -0.21, roof: 1.21, splay: 0.03, onKnees: true }),
  },
  saloon: {
    kind: 'saloon', label: 'Saloon car', half: [0.88, 0.32, 2.25], mass: 1250, comY: -0.28,
    wheels: [
      { x: 0.78, z: 1.36, radius: 0.325, steer: true, drive: false, rear: false },
      { x: -0.78, z: 1.36, radius: 0.325, steer: true, drive: false, rear: false },
      { x: 0.78, z: -1.36, radius: 0.325, steer: false, drive: true, rear: true },
      { x: -0.78, z: -1.36, radius: 0.325, steer: false, drive: true, rear: true },
    ],
    wheelY: -0.087, suspRest: 0.32, stiffness: 32, damping: 3.6, compression: 2.6,
    engine: 6200, reverse: 2500, brake: 22, drag: 0.42, rolling: 60,
    maxSteer: 0.6, steerAtSpeed: 0.05, latAccel: 11, grip: 2.6, rearGrip: 2.4, handbrakeGrip: 0.9,
    antiRoll: 1.0, topSpeed: 48,
    seat: new THREE.Vector3(0.38, 0.0, -0.25), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.38, 0.0, -0.25), new THREE.Vector3(0.38, 0.0, -1.15), new THREE.Vector3(-0.38, 0.0, -1.15)],
  },
  // Highlander 2004-07: 2.715 m wheelbase, 225/70R16 tyres, about 1,700 kg; taller and softer than the saloon, so it leans more
  suv: {
    kind: 'suv', label: 'SUV', half: [0.9, 0.36, 2.28], mass: 1700, comY: -0.24,
    wheels: [
      { x: 0.785, z: 1.3575, radius: 0.361, steer: true, drive: false, rear: false },
      { x: -0.785, z: 1.3575, radius: 0.361, steer: true, drive: false, rear: false },
      { x: 0.785, z: -1.3575, radius: 0.361, steer: false, drive: true, rear: true },
      { x: -0.785, z: -1.3575, radius: 0.361, steer: false, drive: true, rear: true },
    ],
    wheelY: -0.121, suspRest: 0.34, stiffness: 30, damping: 3.5, compression: 2.5,
    engine: 8000, reverse: 3300, brake: 30, drag: 0.55, rolling: 85,
    maxSteer: 0.58, steerAtSpeed: 0.05, latAccel: 9.5, grip: 2.5, rearGrip: 2.35, handbrakeGrip: 0.95,
    antiRoll: 0.85, topSpeed: 46,
    seat: new THREE.Vector3(0.38, 0.08, -0.1), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.38, 0.08, -0.1), new THREE.Vector3(0.38, 0.08, -1.0), new THREE.Vector3(-0.38, 0.08, -1.0)],
  },
  // Highlander 2008-10: 2.790 m wheelbase, wider track, 245/65R17 tyres, about 1,800 kg
  suv08: {
    kind: 'suv08', label: 'SUV', half: [0.93, 0.37, 2.36], mass: 1800, comY: -0.24,
    wheels: [
      { x: 0.814, z: 1.395, radius: 0.362, steer: true, drive: false, rear: false },
      { x: -0.814, z: 1.395, radius: 0.362, steer: true, drive: false, rear: false },
      { x: 0.814, z: -1.395, radius: 0.362, steer: false, drive: true, rear: true },
      { x: -0.814, z: -1.395, radius: 0.362, steer: false, drive: true, rear: true },
    ],
    wheelY: -0.121, suspRest: 0.34, stiffness: 30, damping: 3.5, compression: 2.5,
    engine: 8600, reverse: 3300, brake: 32, drag: 0.55, rolling: 85,
    maxSteer: 0.58, steerAtSpeed: 0.05, latAccel: 9.5, grip: 2.5, rearGrip: 2.35, handbrakeGrip: 0.95,
    antiRoll: 0.85, topSpeed: 46,
    seat: new THREE.Vector3(0.38, 0.08, -0.1), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.38, 0.08, -0.1), new THREE.Vector3(0.38, 0.08, -1.0), new THREE.Vector3(-0.38, 0.08, -1.0)],
  },
  // Korope: a Suzuki Every van, 2.350 m wheelbase, 1.290 m track, 145R12 tyres, 660 cc and about 830 kg: light, narrow and tall
  korope: {
    kind: 'korope', label: 'Korope', half: [0.7, 0.34, 1.7], mass: 830, comY: -0.16, cabin: [0.62, 0.48, 1.3, 0.76, -0.4],
    wheels: [
      { x: 0.645, z: 1.175, radius: 0.262, steer: true, drive: false, rear: false },
      { x: -0.645, z: 1.175, radius: 0.262, steer: true, drive: false, rear: false },
      { x: 0.645, z: -1.175, radius: 0.262, steer: false, drive: true, rear: true },
      { x: -0.645, z: -1.175, radius: 0.262, steer: false, drive: true, rear: true },
    ],
    wheelY: -0.1, suspRest: 0.3, stiffness: 30, damping: 3.4, compression: 2.4,
    engine: 2500, reverse: 1300, brake: 14, drag: 0.6, rolling: 40,
    maxSteer: 0.62, steerAtSpeed: 0.055, latAccel: 7, grip: 2.2, rearGrip: 2.05, handbrakeGrip: 1.0,
    antiRoll: 0.7, topSpeed: 30,
    seat: new THREE.Vector3(0.33, 0.22, 0.47), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.33, 0.22, 0.47), new THREE.Vector3(0.33, 0.35, -0.68), new THREE.Vector3(-0.33, 0.35, -0.68)],
  },
  danfo: {
    kind: 'danfo', label: 'Danfo', half: [1.0, 0.55, 2.6], mass: 2300, comY: -0.15,
    wheels: [
      { x: 0.86, z: 1.75, radius: 0.38, steer: true, drive: false, rear: false },
      { x: -0.86, z: 1.75, radius: 0.38, steer: true, drive: false, rear: false },
      { x: 0.86, z: -1.6, radius: 0.38, steer: false, drive: true, rear: true },
      { x: -0.86, z: -1.6, radius: 0.38, steer: false, drive: true, rear: true },
    ],
    wheelY: -0.3, suspRest: 0.35, stiffness: 26, damping: 3.2, compression: 2.4,
    engine: 8500, reverse: 3500, brake: 40, drag: 0.9, rolling: 120,
    maxSteer: 0.55, steerAtSpeed: 0.06, latAccel: 7.5, grip: 2.2, rearGrip: 2.0, handbrakeGrip: 1.0,
    antiRoll: 0.6, topSpeed: 33,
    seat: new THREE.Vector3(0.5, 0.25, 1.6), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.5, 0.25, 0.5), new THREE.Vector3(0.5, 0.25, -0.5)],
  },
};

const CAR_COLOURS = [0xc0c4c8, 0x111111, 0xf2f2f2, 0x8a1c1c, 0x1d3f6e, 0x5e6a71, 0x2c4a2e, 0xb08d57];

/** A private car for traffic, car parks and the roadside: three in ten are Highlanders, the 2004-07 twice as common as the 2008-10. */
export const passengerCar = (r = Math.random()): CarId => (r < 0.2 ? 'suv' : r < 0.3 ? 'suv08' : 'saloon');

/** What drives by: on campus the union's kekes outnumber everything else, and very few of its shuttles are koropes. */
export const trafficKind = (r = Math.random()): VehicleKind => (r < 0.6 ? 'keke' : r < 0.63 ? 'korope' : r < 0.71 ? 'danfo' : passengerCar());

export interface VehicleInput { throttle: number; brake: number; steer: number; handbrake: boolean }


export class Vehicle {
  spec: VehicleSpec;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  ctrl: RAPIER.DynamicRayCastVehicleController;
  root = new THREE.Group();
  mesh: VehicleMesh;
  input: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  steer = 0;
  health = 1000;
  /** who is driving: 'player' | 'ai' | null */
  driver: 'player' | 'ai' | null = null;
  occupants = 0;
  lightsOn = false;
  horn = false;
  private lastVel = new THREE.Vector3();
  /** Largest change of velocity in the last step (m/s), for crash detection */
  impact = 0;
  upsideDownTime = 0;
  id: number;
  static nextId = 1;
  wheelbase: number;
  smoke?: THREE.Points;

  constructor(private physics: Physics, kind: VehicleKind, pos: THREE.Vector3, yaw: number, color?: number, plate = Math.floor(Math.random() * PLATES)) {
    this.id = Vehicle.nextId++;
    const s = (this.spec = SPECS[kind]);
    const zs = s.wheels.map((w) => w.z);
    this.wheelbase = Math.max(...zs) - Math.min(...zs);
    const w = physics.world;
    const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(rot)
        .setLinearDamping(0.05).setAngularDamping(0.6).setCcdEnabled(true).setCanSleep(true),
    );
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.cuboid(...s.half).setDensity(0).setFriction(0.4).setRestitution(0.1)
        .setCollisionGroups(groups(L.VEHICLE, L.WORLD | L.VEHICLE | L.RAGDOLL | L.PROP))
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS),
      this.body,
    );
    // Upper body volume (cabin) so cars stack and roll over believably
    const cab = s.cabin ?? [s.half[0] * 0.85, s.half[1] * 0.9, s.half[2] * 0.55, s.half[1] * 1.6, -s.half[2] * 0.1];
    w.createCollider(
      RAPIER.ColliderDesc.cuboid(cab[0], cab[1], cab[2]).setTranslation(0, cab[3], cab[4])
        .setDensity(0).setFriction(0.3).setCollisionGroups(groups(L.VEHICLE, L.WORLD | L.VEHICLE | L.RAGDOLL | L.PROP)),
      this.body,
    );
    const [hx, hy, hz] = s.half;
    const m = s.mass;
    this.body.setAdditionalMassProperties(m, { x: 0, y: s.comY, z: 0 },
      { x: (m / 12) * (4 * hy * hy + 4 * hz * hz), y: (m / 12) * (4 * hx * hx + 4 * hz * hz), z: (m / 12) * (4 * hx * hx + 4 * hy * hy) },
      { x: 0, y: 0, z: 0, w: 1 }, true);

    this.ctrl = w.createVehicleController(this.body);
    this.ctrl.indexUpAxis = 1;
    this.ctrl.setIndexForwardAxis = 2;
    s.wheels.forEach((wd, i) => {
      this.ctrl.addWheel({ x: wd.x, y: s.wheelY, z: wd.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, s.suspRest, wd.radius);
      this.ctrl.setWheelSuspensionStiffness(i, s.stiffness);
      this.ctrl.setWheelSuspensionCompression(i, s.compression);
      this.ctrl.setWheelSuspensionRelaxation(i, s.damping);
      this.ctrl.setWheelMaxSuspensionTravel(i, s.suspRest * 1.2);
      this.ctrl.setWheelMaxSuspensionForce(i, m * 40);
      this.ctrl.setWheelFrictionSlip(i, wd.rear ? s.rearGrip : s.grip);
      this.ctrl.setWheelSideFrictionStiffness(i, 1);
    });

    this.mesh = kind === 'keke' ? makeKeke(plate) : kind === 'danfo' ? makeDanfo() : makePrivateCar(kind, color ?? CAR_COLOURS[(Math.random() * CAR_COLOURS.length) | 0], 'full', plate);
    const lights = new Set([...this.mesh.headlights, ...this.mesh.taillights].map((m) => m.material as THREE.Material));
    mergeByMaterial(this.mesh.body, lights);
    for (const wm of this.mesh.wheels) mergeByMaterial(wm);
    this.root.add(this.mesh.body);
    for (const wm of this.mesh.wheels) this.root.add(wm);
    if (this.mesh.fork) this.root.add(this.mesh.fork);
    if (this.mesh.bar) this.root.add(this.mesh.bar);
  }

  get position() { const t = this.body.translation(); return _v.set(t.x, t.y, t.z).clone(); }
  get quaternion() { const r = this.body.rotation(); return new THREE.Quaternion(r.x, r.y, r.z, r.w); }
  get forward() { return new THREE.Vector3(0, 0, 1).applyQuaternion(this.quaternion); }
  get velocity() { const v = this.body.linvel(); return new THREE.Vector3(v.x, v.y, v.z); }
  /** Signed forward speed in m/s */
  get speed() { return this.velocity.dot(this.forward); }
  get yaw() { const f = this.forward; return Math.atan2(f.x, f.z); }
  get wrecked() { return this.health <= 0; }

  /** World-space seat position for the driver */
  /** Sit a person in: the driver, or passenger `n`. Lasts while their seated clip plays. */
  sit(h: Humanoid, passenger = -1, fade = 0) {
    const s = this.spec, at = passenger < 0 ? s.seat : s.passengerSeats[passenger], fit = passenger < 0 ? s.driverFit : s.passengerFit && { hips: at, ...s.passengerFit(passenger) };
    this.root.add(h.root);
    h.root.position.copy(at); h.root.position.y -= 0.55; // seated hips height
    h.yaw = 0; h.root.rotation.set(0, 0, 0);
    const clip = passenger < 0 ? 'Driving_Loop' : 'Sitting_Idle_Loop';
    h.play(clip, fade);
    if (!fit) return;
    h.seated?.undo?.(); // seated again before the last fit was taken off: start from the clip, not from the old fit
    h.seated = { clip, fit: () => fitSeat(h.root, h.map, this.root, fit, this.steer, at.x * (passenger < 0 ? 0 : 1), h.build) };
    if (!fade) h.update(0); // sitting properly from the first frame, not from the next one
  }
  seatWorld(seat = this.spec.seat) { return seat.clone().applyQuaternion(this.quaternion).add(this.position); }
  exitWorld() {
    const s = this.spec;
    return new THREE.Vector3(s.exitSide * (s.half[0] + 0.7), 0, s.seat.z).applyQuaternion(this.quaternion).add(this.position);
  }

  /** Physics step (fixed dt) */
  fixedUpdate(dt: number) {
    const s = this.spec;
    if (this.body.isSleeping() && !this.driver) return;
    const inp = this.wrecked ? { throttle: 0, brake: 0.3, steer: 0, handbrake: true } : this.input;
    const speed = this.speed, aspeed = Math.abs(speed);

    // speed-sensitive steering with smoothing (GTA-like: sharp at low speed, stable at high speed)
    // Cap the wheel angle by the sideways grip the vehicle can hold: tan(δ) = a_lat · wheelbase / v².
    // Sharp at parking speed, progressively calmer as speed builds (handbrake lets you exceed it).
    const gripLimit = Math.atan((s.latAccel * (inp.handbrake ? 1.6 : 1) * this.wheelbase) / Math.max(aspeed * aspeed, 0.01));
    const steerLimit = clamp(gripLimit, s.steerAtSpeed, s.maxSteer);
    const targetSteer = inp.steer * steerLimit;
    this.steer += (targetSteer - this.steer) * clamp(dt * (inp.steer === 0 ? 8 : 5), 0, 1);

    let engine = 0, brake = 0;
    if (inp.throttle > 0) {
      if (speed < -0.5) brake = s.brake; else engine = s.engine * inp.throttle * (aspeed < s.topSpeed ? 1 : 0);
    }
    if (inp.brake > 0) {
      if (speed > 0.5) brake = s.brake * inp.brake; else engine = -s.reverse * inp.brake;
    }
    if (inp.throttle === 0 && inp.brake === 0) brake = s.brake * 0.04; // engine braking

    s.wheels.forEach((wd, i) => {
      this.ctrl.setWheelSteering(i, wd.steer ? this.steer : 0);
      this.ctrl.setWheelEngineForce(i, wd.drive ? engine / s.wheels.filter((x) => x.drive).length : 0);
      this.ctrl.setWheelBrake(i, wd.rear && inp.handbrake ? Math.max(brake, s.brake * 0.6) : brake);
      this.ctrl.setWheelFrictionSlip(i, wd.rear ? (inp.handbrake ? s.handbrakeGrip : s.rearGrip) : s.grip);
    });
    this.ctrl.updateVehicle(dt, undefined, groups(L.VEHICLE, L.WORLD | L.VEHICLE | L.PROP), (c) => c.parent() !== this.body);

    // aerodynamic drag + rolling resistance
    const v = this.body.linvel();
    const vv = Math.hypot(v.x, v.y, v.z);
    if (vv > 0.01) {
      const f = (s.drag * vv * vv + s.rolling * (this.grounded ? 1 : 0)) * dt;
      const k = Math.min(f / (s.mass * vv), 1);
      this.body.setLinvel({ x: v.x * (1 - k), y: v.y * (1 - k * 0.2), z: v.z * (1 - k) }, true);
    }

    // anti-roll + air control
    const q = this.quaternion;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const right = new THREE.Vector3().crossVectors(fwd, up);
    const contacts = s.wheels.reduce((n, _, i) => n + (this.ctrl.wheelIsInContact(i) ? 1 : 0), 0);
    if (contacts > 0) {
      const roll = right.y; // >0 when rolled
      const torque = fwd.clone().multiplyScalar(roll * s.antiRoll * s.mass * 12 * dt);
      this.body.applyTorqueImpulse(torque, true);
    } else if (this.driver) {
      // GTA-style mid-air pitch/roll control
      const t = right.clone().multiplyScalar(-inp.throttle + inp.brake).add(fwd.clone().multiplyScalar(-inp.steer));
      this.body.applyTorqueImpulse(t.multiplyScalar(s.mass * 0.6 * dt), true);
    }

    // crash detection via sudden velocity change
    const nv = new THREE.Vector3(v.x, v.y, v.z);
    this.impact = nv.distanceTo(this.lastVel);
    this.lastVel.copy(nv);
    if (this.impact > 4) this.damage((this.impact - 4) * 25);

    this.upsideDownTime = up.y < 0.2 ? this.upsideDownTime + dt : 0;
  }

  get grounded() { return this.spec.wheels.some((_, i) => this.ctrl.wheelIsInContact(i)); }

  damage(amount: number) {
    this.health = Math.max(0, this.health - amount);
  }

  /** Sync meshes from physics (render rate) */
  render() {
    const t = this.body.translation(), r = this.body.rotation();
    this.root.position.set(t.x, t.y, t.z);
    this.root.quaternion.set(r.x, r.y, r.z, r.w);
    const s = this.spec;
    s.wheels.forEach((wd, i) => {
      const wm = this.mesh.wheels[i];
      const len = this.ctrl.wheelSuspensionLength(i) ?? s.suspRest;
      wm.position.set(wd.x, s.wheelY - len, wd.z);
      const spin = this.ctrl.wheelRotation(i) ?? 0;
      wm.rotation.set(0, 0, 0);
      wm.rotateY(wd.steer ? this.steer : 0);
      wm.rotateX(spin);
    });
    if (this.mesh.fork) { this.mesh.fork.position.copy(this.mesh.wheels[0].position); this.mesh.fork.rotation.y = this.steer; }
    if (this.mesh.bar) this.mesh.bar.quaternion.setFromAxisAngle(COLUMN.axis, this.steer);
    const braking = this.input.brake > 0 && this.speed > 0.5;
    for (const tl of this.mesh.taillights) (tl.material as THREE.MeshStandardMaterial).emissiveIntensity = braking ? 4 : this.lightsOn ? 1.5 : 0.2;
    for (const hl of this.mesh.headlights) (hl.material as THREE.MeshStandardMaterial).emissiveIntensity = this.lightsOn ? 5 : (hl.material as THREE.Material).userData.off ?? 0.2;
  }

  /** Flip back onto wheels (used when stuck upside-down) */
  rightSelf() {
    const p = this.position;
    this.body.setTranslation({ x: p.x, y: p.y + 1.2, z: p.z }, true);
    this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  dispose() {
    this.physics.world.removeVehicleController(this.ctrl);
    this.physics.world.removeRigidBody(this.body);
    this.root.removeFromParent();
  }
}
