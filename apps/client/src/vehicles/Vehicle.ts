import * as THREE from 'three';
import { COLUMN } from './KekeModel';
import { fitSeat, type SeatFit } from '../actors/Seating';
import type { Humanoid } from '../actors/Humanoid';
import { freeMerged, mergeByMaterial } from '../render/Batching';
import { Physics, RAPIER, L, groups } from '../physics/Physics';
import { PLATES } from './Plates';

const _v = new THREE.Vector3();
import type { CarId } from './CarModels';
import { makeDanfo, makeKeke, makePrivateCar, type VehicleMesh } from './VehicleModels';
import { HANDLING, type Handling } from './Handling';
import { Drive } from './Drive';
import type { Ride } from '../render/DriveCamera';
import { STEERING, handsTurn, held } from './Steering';
import { Door, DOORS } from './Door';
import { Cabin } from './Cabin';
import { Damage, STAGE, crush, toll, type Blow, type Broken } from './Damage';
import { makeWreck, type Wreck } from './Wreck';

export type VehicleKind = 'keke' | CarId | 'danfo';

interface WheelDef { x: number; z: number; radius: number; steer: boolean; rear: boolean }
export interface VehicleSpec {
  kind: VehicleKind; label: string;
  /** what comes up on the screen on getting in: its name, and what sort of vehicle it is */
  name: string; type: string;
  half: [number, number, number];       // chassis collider half-extents
  /** upper body collider: half-extents, then its centre's height and z; by default a saloon's cabin */
  cabin?: [number, number, number, number, number];
  wheels: WheelDef[]; wheelY: number; suspRest: number;
  stiffness: number; damping: number; compression: number;
  /** engine, gears, tyres, brakes: how it drives */
  handling: Handling;
  /** fastest it goes on a level road (m/s) */
  topSpeed: number;
  /** height and z of the engine (a hurt one smokes there) */
  engineAt: [number, number];
  seat: THREE.Vector3; exitSide: number; passengerSeats: THREE.Vector3[];
  /** for the cameras: the driver's eyes, a place on the bonnet, and the height of the roof above the origin */
  eye: THREE.Vector3; hood: THREE.Vector3; roof: number; gaze?: number;
  /** exact seating, where the cabin is open enough to see it */
  driverFit?: SeatFit; passengerFit?: (n: number) => Omit<SeatFit, 'hips'>;
}

/** Where the hips of three riders go on the keke's rear bench. */
export const KEKE_BENCH = { rear_left: new THREE.Vector3(0.325, 0.33, -0.45), rear_center: new THREE.Vector3(0, 0.33, -0.425), rear_right: new THREE.Vector3(-0.325, 0.33, -0.45) };

/** Passengers in a car: feet on the floor ahead of them, hands on their knees. `front`, `back`: z of their ankles; the floor may be higher behind. */
const riders = (floor: number, front: number, back: number, roof: number, behind = floor) => (n: number) => ({ feet: new THREE.Vector3(0.1, n ? behind : floor, n ? back : front), pitch: n ? -0.16 : -0.2, roof, splay: 0.12, onKnees: true });

export const SPECS: Record<VehicleKind, VehicleSpec> = {
  // TVS King: 1.990 m wheelbase, 1.150 m rear track, 4.00-8 tyres, 347 kg empty; the weight sits towards the engine at the back
  keke: {
    kind: 'keke', label: 'Keke', name: 'Keke Marwa', type: 'Tricycle', half: [0.62, 0.32, 1.28],
    wheels: [
      { x: 0, z: 1.195, radius: 0.205, steer: true, rear: false },
      { x: 0.575, z: -0.795, radius: 0.205, steer: false, rear: true },
      { x: -0.575, z: -0.795, radius: 0.205, steer: false, rear: true },
    ],
    wheelY: -0.18, suspRest: 0.22, stiffness: 30, damping: 3.2, compression: 2.2,
    handling: HANDLING.keke, topSpeed: 17, engineAt: [0.1, -1.15],
    seat: new THREE.Vector3(0, 0.335, 0.235), exitSide: 1,
    passengerSeats: [KEKE_BENCH.rear_left, KEKE_BENCH.rear_center, KEKE_BENCH.rear_right],
    eye: new THREE.Vector3(0, 1.043, 0.427), hood: new THREE.Vector3(0, 0.62, 1.12), roof: 1.3, gaze: 0.13,
    // measured in the model: backrest at z .095, cushion .278 high, floor -.12, underside of the roof 1.21 here and 1.24 over the bench
    driverFit: { hips: new THREE.Vector3(0, 0.335, 0.235), feet: new THREE.Vector3(0.17, -0.12, 0.57), pitch: 0.12, roof: 1.205, grip: new THREE.Vector3(0.375, 0.45, 0.588), pivot: COLUMN.at, axis: COLUMN.axis },
    // the outer two lie back against the bench, the middle one sits up, so three pairs of shoulders pass each other
    passengerFit: (n) => ({ feet: new THREE.Vector3(0.085, -0.128, -0.13), pitch: n === 1 ? 0.03 : -0.21, roof: 1.21, splay: 0.03, onKnees: true }),
  },
  saloon: {
    kind: 'saloon', label: 'Saloon car', name: 'Big Daddy', type: 'Saloon', half: [0.88, 0.32, 2.25],
    wheels: [
      { x: 0.78, z: 1.36, radius: 0.325, steer: true, rear: false },
      { x: -0.78, z: 1.36, radius: 0.325, steer: true, rear: false },
      { x: 0.78, z: -1.36, radius: 0.325, steer: false, rear: true },
      { x: -0.78, z: -1.36, radius: 0.325, steer: false, rear: true },
    ],
    wheelY: -0.087, suspRest: 0.32, stiffness: 32, damping: 3.6, compression: 2.6,
    handling: HANDLING.saloon, topSpeed: 55.5, engineAt: [0.12, 1.75],
    seat: new THREE.Vector3(0.365, 0.02, 0.14), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.365, 0.02, 0.12), new THREE.Vector3(0.365, 0.03, -0.72), new THREE.Vector3(-0.365, 0.03, -0.72)],
    eye: new THREE.Vector3(0.365, 0.655, 0.1), hood: new THREE.Vector3(0, 0.6, 1.22), roof: 0.82,
    driverFit: { hips: new THREE.Vector3(0.365, 0.02, 0.14), feet: new THREE.Vector3(0.09, -0.3, 0.8), pitch: -0.2, roof: 0.765, splay: 0.3, ...held(STEERING.saloon) }, passengerFit: riders(-0.3, 0.78, -0.2, 0.765),
  },
  // Highlander 2004-07: 2.715 m wheelbase, 225/70R16 tyres, about 1,700 kg
  suv: {
    kind: 'suv', label: 'SUV', name: 'Mainlander', type: 'SUV', half: [0.9, 0.36, 2.28],
    wheels: [
      { x: 0.785, z: 1.3575, radius: 0.361, steer: true, rear: false },
      { x: -0.785, z: 1.3575, radius: 0.361, steer: true, rear: false },
      { x: 0.785, z: -1.3575, radius: 0.361, steer: false, rear: true },
      { x: -0.785, z: -1.3575, radius: 0.361, steer: false, rear: true },
    ],
    wheelY: -0.121, suspRest: 0.34, stiffness: 30, damping: 3.5, compression: 2.5,
    handling: HANDLING.suv, topSpeed: 50.5, engineAt: [0.22, 1.7],
    seat: new THREE.Vector3(0.37, 0.08, 0.13), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.37, 0.08, 0.11), new THREE.Vector3(0.37, 0.09, -0.72), new THREE.Vector3(-0.37, 0.09, -0.72)],
    eye: new THREE.Vector3(0.37, 0.715, 0.09), hood: new THREE.Vector3(0, 0.72, 1.15), roof: 0.95,
    driverFit: { hips: new THREE.Vector3(0.37, 0.08, 0.13), feet: new THREE.Vector3(0.09, -0.29, 0.76), pitch: -0.18, roof: 0.885, splay: 0.3, ...held(STEERING.suv) }, passengerFit: riders(-0.29, 0.74, -0.2, 0.885),
  },
  // Highlander 2008-10: 2.790 m wheelbase, wider track, 245/65R17 tyres, about 1,800 kg
  suv08: {
    kind: 'suv08', label: 'SUV', name: 'Mainlander II', type: 'SUV', half: [0.93, 0.37, 2.36],
    wheels: [
      { x: 0.814, z: 1.395, radius: 0.362, steer: true, rear: false },
      { x: -0.814, z: 1.395, radius: 0.362, steer: true, rear: false },
      { x: 0.814, z: -1.395, radius: 0.362, steer: false, rear: true },
      { x: -0.814, z: -1.395, radius: 0.362, steer: false, rear: true },
    ],
    wheelY: -0.121, suspRest: 0.34, stiffness: 30, damping: 3.5, compression: 2.5,
    handling: HANDLING.suv08, topSpeed: 50.5, engineAt: [0.24, 1.75],
    seat: new THREE.Vector3(0.37, 0.11, 0.13), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.37, 0.11, 0.11), new THREE.Vector3(0.37, 0.12, -0.72), new THREE.Vector3(-0.37, 0.12, -0.72)],
    eye: new THREE.Vector3(0.37, 0.745, 0.09), hood: new THREE.Vector3(0, 0.72, 1.15), roof: 0.95,
    driverFit: { hips: new THREE.Vector3(0.37, 0.11, 0.13), feet: new THREE.Vector3(0.09, -0.31, 0.78), pitch: -0.18, roof: 0.9, splay: 0.3, ...held(STEERING.suv08) }, passengerFit: riders(-0.31, 0.76, -0.2, 0.9),
  },
  // Korope: a Suzuki Every van, 2.350 m wheelbase, 1.290 m track, 145R12 tyres, 660 cc and about 830 kg: light, narrow and tall
  korope: {
    kind: 'korope', label: 'Korope', name: 'Korope', type: 'Minibus shuttle', half: [0.7, 0.34, 1.7], cabin: [0.62, 0.48, 1.3, 0.76, -0.4],
    wheels: [
      { x: 0.645, z: 1.175, radius: 0.262, steer: true, rear: false },
      { x: -0.645, z: 1.175, radius: 0.262, steer: true, rear: false },
      { x: 0.645, z: -1.175, radius: 0.262, steer: false, rear: true },
      { x: -0.645, z: -1.175, radius: 0.262, steer: false, rear: true },
    ],
    wheelY: -0.1, suspRest: 0.3, stiffness: 30, damping: 3.4, compression: 2.4,
    handling: HANDLING.korope, topSpeed: 35, engineAt: [0, 1.5],
    seat: new THREE.Vector3(0.33, 0.28, 0.43), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.33, 0.28, 0.42), new THREE.Vector3(0.33, 0.395, -0.66), new THREE.Vector3(-0.33, 0.395, -0.66)],
    eye: new THREE.Vector3(0.33, 0.925, 0.41), hood: new THREE.Vector3(0, 0.82, 1.4), roof: 1.28,
    driverFit: { hips: new THREE.Vector3(0.33, 0.28, 0.43), feet: new THREE.Vector3(0.09, 0.045, 0.94), pitch: -0.12, roof: 1.19, splay: 0.35, ...held(STEERING.korope) }, passengerFit: riders(0.045, 0.92, -0.2, 1.19),
  },
  danfo: {
    kind: 'danfo', label: 'Danfo', name: 'Danfo', type: 'Commercial bus', half: [1.0, 0.55, 2.6],
    wheels: [
      { x: 0.86, z: 1.75, radius: 0.38, steer: true, rear: false },
      { x: -0.86, z: 1.75, radius: 0.38, steer: true, rear: false },
      { x: 0.86, z: -1.6, radius: 0.38, steer: false, rear: true },
      { x: -0.86, z: -1.6, radius: 0.38, steer: false, rear: true },
    ],
    wheelY: -0.3, suspRest: 0.35, stiffness: 26, damping: 3.2, compression: 2.4,
    handling: HANDLING.danfo, topSpeed: 36.5, engineAt: [0.2, 2.5],
    seat: new THREE.Vector3(0.5, 0.325, 1.35), exitSide: 1,
    passengerSeats: [new THREE.Vector3(-0.45, 0.325, 1.34), new THREE.Vector3(0.5, 0.315, 0.29)],
    eye: new THREE.Vector3(0.5, 0.97, 1.33), hood: new THREE.Vector3(0, 0.95, 2.45), roof: 1.54,
    driverFit: { hips: new THREE.Vector3(0.5, 0.325, 1.35), feet: new THREE.Vector3(0.1, -0.12, 1.9), pitch: -0.1, roof: 1.44, splay: 0.35, ...held(STEERING.danfo) }, passengerFit: riders(-0.12, 1.88, 0.75, 1.44),
  },
};

const CAR_COLOURS = [0xc0c4c8, 0x111111, 0xf2f2f2, 0x8a1c1c, 0x1d3f6e, 0x5e6a71, 0x2c4a2e, 0xb08d57];

/** A private car for traffic, car parks and the roadside: three in ten are Highlanders, the 2004-07 twice as common as the 2008-10. */
export const passengerCar = (r = Math.random()): CarId => (r < 0.2 ? 'suv' : r < 0.3 ? 'suv08' : 'saloon');

/** What drives by: on campus the union's kekes outnumber everything else, and few of its shuttles are koropes. No danfo until one has been built from photos like the rest. */
export const trafficKind = (r = Math.random()): VehicleKind => (r < 0.6 ? 'keke' : r < 0.65 ? 'korope' : passengerCar());

export interface VehicleInput { throttle: number; brake: number; steer: number; handbrake: boolean }
const WORKING = [true, true, true, true];
const LEFT_ALONE: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: true }, ROLLING: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), n0 = (b: RAPIER.RigidBody) => { const v = b.linvel(); return Math.hypot(v.x, v.z); };
/** Something hit a vehicle: where (in the world), how hard (m/s), and what broke. */
export interface Knock { vehicle: Vehicle; at: THREE.Vector3; hard: number; broken: Broken[]; /** the vehicle it met, if it was one, and how this one was moving before */ met?: Vehicle | null; before?: THREE.Vector3 }

export class Vehicle {
  spec: VehicleSpec;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  private upper: RAPIER.Collider;
  ctrl: RAPIER.DynamicRayCastVehicleController;
  root = new THREE.Group();
  mesh: VehicleMesh;
  input: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  /** engine, steering, brakes and tyres */
  drive: Drive;
  /** 1000 when new; it blows up a few seconds after catching fire (see Damage) */
  health = 1000;
  /** seconds since it caught fire, and how many it takes to blow up */
  burning = 0; fuse = 2.2 + Math.random() * 0.8;
  /** the player had a hand in this */
  blame = false;
  /** told of every knock, for the noise, the sparks and the pieces */
  /** every vehicle by the number of its body */
  static readonly at = new Map<number, Vehicle>();
  static onKnock: ((k: Knock) => void) | null = null;
  /** where people are watching from: nobody sees a dent from further away than 140 m */
  static readonly watcher = new THREE.Vector3();
  private bodywork: Damage | null = null;
  /** a car grinding along a wall is hit at every step: one dent in an eighth of a second is enough, unless the next is deeper */
  private dented = { ago: 1, deep: 0 };
  /** who is driving: 'player' | 'ai' | null */
  driver: 'player' | 'ai' | null = null;
  /** its driver has jumped out: it rolls on until it stops by itself */
  coasts = false;
  private driftT = 0; private driftTo = 1;
  /**
   * Rolling with nobody at the wheel. A car's front wheels straighten themselves, so it more or less keeps its line. A three-wheeler's single front wheel hangs on a
   * handlebar: let go, it wavers, falls to one side and takes the keke with it, sooner and harder the faster it goes.
   */
  private adrift(dt: number): VehicleInput {
    if (!this.driftT) this.driftTo = Math.random() < 0.5 ? -1 : 1; this.driftT += dt; const t = this.driftT;
    const steer = this.spec.kind === 'keke' ? this.driftTo * Math.min(0.85, 0.06 + 0.24 * t) + 0.16 * Math.sin(t * 7.5) * Math.min(1, t * 2) : this.driftTo * Math.min(0.05, 0.015 * t);
    return { ...ROLLING, steer };
  }
  occupants = 0;
  lightsOn = false;
  horn = false;
  private lastVel = new THREE.Vector3();
  /** how it was moving a step ago (m/s): before whatever has just happened to it */
  readonly lastVelocity = new THREE.Vector3();
  /** where it was one physics step ago, so it is drawn moving smoothly between steps */
  private was = new THREE.Vector3(); private wasTurned = new THREE.Quaternion(); private stepped = false;
  /** Largest change of velocity in the last step (m/s), for crash detection */
  impact = 0;
  upsideDownTime = 0;
  cabin: Cabin | null = null; private looking = { eyes: false, door: false };
  private hinged: Door | null = null;
  /** the driver's door, if it has one */
  get door() { return this.hinged ?? (DOORS[this.spec.kind] && !this.wrecked ? (this.hinged = new Door(this)) : null); }
  /** what is left of it once it has blown up */
  wreck: Wreck | null = null;
  private gone = false;
  id: number;
  static nextId = 1;
  wheelbase: number;

  constructor(private physics: Physics, kind: VehicleKind, pos: THREE.Vector3, yaw: number, color?: number, plate = Math.floor(Math.random() * PLATES)) {
    this.id = Vehicle.nextId++;
    const s = (this.spec = SPECS[kind]), h = s.handling, d = (this.drive = new Drive(s));
    const zs = s.wheels.map((w) => w.z), front = Math.max(...zs), rear = Math.min(...zs);
    this.wheelbase = front - rear;
    const w = physics.world;
    const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.body = w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(rot)
        .setLinearDamping(0).setAngularDamping(0.15).setCcdEnabled(true).setCanSleep(true),
    );
    Vehicle.at.set(this.body.handle, this);
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.cuboid(...s.half).setDensity(0).setFriction(0.4).setRestitution(0.1)
        .setCollisionGroups(groups(L.VEHICLE, L.WORLD | L.VEHICLE | L.RAGDOLL | L.PROP | L.SENSE))
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS),
      this.body,
    );
    // Upper body volume (cabin) so cars stack and roll over believably
    const cab = s.cabin ?? [s.half[0] * 0.85, s.half[1] * 0.9, s.half[2] * 0.55, s.half[1] * 1.6, -s.half[2] * 0.1];
    this.upper = w.createCollider(
      RAPIER.ColliderDesc.cuboid(cab[0], cab[1], cab[2]).setTranslation(0, cab[3], cab[4])
        .setDensity(0).setFriction(0.3).setCollisionGroups(groups(L.VEHICLE, L.WORLD | L.VEHICLE | L.RAGDOLL | L.PROP | L.SENSE)),
      this.body,
    );

    this.ctrl = w.createVehicleController(this.body);
    this.ctrl.indexUpAxis = 1;
    this.ctrl.setIndexForwardAxis = 2;
    // Springs are as stiff as the weight each carries asks for, so it stands level on them whatever the engine weighs.
    const level = (z: number) => (z - rear) / this.wheelbase, count = (r: boolean) => s.wheels.filter((x) => x.rear === r).length;
    s.wheels.forEach((wd, i) => {
      this.ctrl.addWheel({ x: wd.x, y: s.wheelY, z: wd.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, s.suspRest, wd.radius);
      const even = (wd.rear ? 1 - level(0) : level(0)) / count(wd.rear), k = d.resting(i) / (h.mass * 9.81) / even;
      this.ctrl.setWheelSuspensionStiffness(i, s.stiffness * k);
      this.ctrl.setWheelSuspensionCompression(i, s.compression * k);
      this.ctrl.setWheelSuspensionRelaxation(i, s.damping * k);
      this.ctrl.setWheelMaxSuspensionTravel(i, s.suspRest * 1.2);
      this.ctrl.setWheelMaxSuspensionForce(i, h.mass * 40);
      this.ctrl.setWheelFrictionSlip(i, 0); // the tyres are ours (Drive)
      if (i === 0) d.com.y = h.height - (-s.wheelY + s.suspRest - (9.81 * even) / s.stiffness + wd.radius);
    });
    this.body.setAdditionalMassProperties(h.mass, d.com, d.inertia, { x: 0, y: 0, z: 0, w: 1 }, true);
    // otherwise it weighs nothing until the first step, and wheels already on the road would throw it to infinity
    this.body.recomputeMassPropertiesFromColliders();

    this.mesh = kind === 'keke' ? makeKeke(plate) : kind === 'danfo' ? makeDanfo() : makePrivateCar(kind, color ?? CAR_COLOURS[(Math.random() * CAR_COLOURS.length) | 0], 'full', plate);
    const lights = new Set([...this.mesh.headlights, ...this.mesh.taillights].map((m) => m.material as THREE.Material));
    mergeByMaterial(this.mesh.body, lights);
    for (const wm of this.mesh.wheels) mergeByMaterial(wm);
    // paint can be scraped and blackened point by point; as new it is white, which changes nothing
    this.mesh.body.traverse((o) => { const m = o as THREE.Mesh, mat = m.material as THREE.MeshPhysicalMaterial; if (m.isMesh && mat.isMeshPhysicalMaterial && !mat.transparent && m.geometry.attributes.color) mat.vertexColors = true; });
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
  /** angle of the front wheels (rad, left positive) */
  get steer() { return this.drive.steer; }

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
    h.seated = { clip, fit: () => fitSeat(h.root, h.map, this.root, fit, fit.rim ? handsTurn(this.steer) : this.steer, at.x, h.build) };
    if (!fade) h.update(0); // sitting properly from the first frame, not from the next one
  }
  seatWorld(seat = this.spec.seat) { return seat.clone().applyQuaternion(this.quaternion).add(this.position); }
  exitWorld() {
    const s = this.spec;
    return new THREE.Vector3(s.exitSide * (s.half[0] + 0.7), 0, s.seat.z).applyQuaternion(this.quaternion).add(this.position);
  }

  /** Physics step (fixed dt) */
  fixedUpdate(dt: number) {
    const t = this.body.translation(), r = this.body.rotation(), v = this.body.linvel();
    this.lastVelocity.copy(this.lastVel); this.was.set(t.x, t.y, t.z); this.wasTurned.set(r.x, r.y, r.z, r.w); this.stepped = true;
    if (this.health > 0 && this.health < STAGE.fire) this.burning += dt;
    this.dented.ago += dt;
    if (this.body.isSleeping() && !this.driver) return;
    if (this.wrecked) { this.impact = _p.set(v.x, v.y, v.z).distanceTo(this.lastVel); this.lastVel.set(v.x, v.y, v.z); return; } // dead metal: nothing drives, steers or springs any more

    // what the last step did to its speed beyond its own tyres: a crash
    this.impact = _p.set(v.x, v.y, v.z).distanceTo(this.lastVel);
    if (this.impact > 2.4) this.crash(_p.sub(this.lastVel));

    this.ctrl.updateVehicle(dt, undefined, groups(L.VEHICLE, L.WORLD | L.VEHICLE | L.PROP), (c) => c.parent() !== this.body);
    this.drive.step(dt, this.body, this.ctrl, this.driver ? this.input : this.coasts ? this.adrift(dt) : LEFT_ALONE, !!this.driver); if (this.coasts && (this.driver || n0(this.body) < 0.6)) { this.coasts = false; this.driftT = 0; }
    const n = this.body.linvel(); this.lastVel.set(n.x, n.y, n.z);

    this.upsideDownTime = _p.set(0, 1, 0).applyQuaternion(this.wasTurned).y < 0.2 ? this.upsideDownTime + dt : 0;
  }

  /** Its bodywork, for dents. */
  get dents() { return (this.bodywork ??= new Damage(this)); }
  /** Lamps still working (front left, front right, rear left, rear right). */
  get lamps(): readonly boolean[] { return this.bodywork?.lamps ?? WORKING; }

  /** The last step changed its speed by `dv`: find what it ran into, and give way there. */
  private crash(dv: THREE.Vector3) {
    const hard = dv.length(), back = _q.copy(this.wasTurned).invert(), push = dv.clone().applyQuaternion(back).divideScalar(hard), up = dv.y / hard;
    const w = this.physics.world, at = new THREE.Vector3(), pts: THREE.Vector3[] = []; let met: Vehicle | null = null;
    for (const c of [this.collider, this.upper]) {
      const o = c === this.upper ? c.translationWrtParent() : null;
      w.contactPairsWith(c, (other) => { const b = other.parent(); if (b) met ??= Vehicle.at.get(b.handle) ?? null; w.contactPair(c, other, (m, flipped) => {
        for (let i = 0; i < m.numContacts(); i++) { const p = flipped ? m.localContactPoint2(i) : m.localContactPoint1(i); if (!p || m.contactDist(i) > 0.12) continue; const q = new THREE.Vector3(p.x + (o?.x ?? 0), p.y + (o?.y ?? 0), p.z + (o?.z ?? 0)); if (q.dot(push) < 0.1) pts.push(q); }
      }); });
    }
    const [hx, hy, hz] = this.spec.half;
    if (pts.length) for (const p of pts) at.addScaledVector(p, 1 / pts.length);
    else { const k = Math.min(...[hx / Math.abs(push.x), (hy * 2) / Math.abs(push.y), hz / Math.abs(push.z)].filter(Number.isFinite)); at.copy(push).multiplyScalar(-k); } // it came from the way it was pushed
    const side = new THREE.Vector3(push.z, 0, -push.x).normalize(), along = pts.map((p) => p.dot(side)), wide = Math.max(0.22, pts.length ? (Math.max(...along) - Math.min(...along)) / 2 : 0.4);
    if (up > 0.7 && push.y > 0.7) { this.damage(toll(hard) * 0.35); return; } // came down on its wheels
    this.damage(toll(hard));
    const depth = crush(hard) * (1 + 0.5 * Math.max(0, 1 - wide / hx)), d = this.dented; if (d.ago < 0.125 && depth < d.deep * 1.15) return; d.ago = 0; d.deep = depth;
    const broken = this.knock({ at, push, depth, wide, fold: Math.abs(push.z) > 0.7 ? 1.05 : 0.42 });
    Vehicle.onKnock?.({ vehicle: this, at: at.applyQuaternion(this.wasTurned).add(this.was), hard, broken, met, before: this.lastVel.clone() });
  }
  /** Something hit it at a place in its own frame. The dent shows if anybody is near enough to see it. */
  knock(b: Blow): Broken[] { return this.wrecked || this.was.distanceToSquared(Vehicle.watcher) > 140 * 140 ? [] : this.dents.hit(b); }

  /** From the driver's own eyes: show the inside of it. It is built the first time somebody looks. */
  lookInside(on: boolean, through: 'eyes' | 'door' = 'eyes') {
    this.looking[through] = on; const { eyes, door } = this.looking; on = eyes || door;
    if (on && !this.cabin) this.cabin = this.dents.asNew(() => new Cabin(this)); // the cabin is cut to the finer bodywork that dents need
    this.cabin?.show(door ? 'ajar' : eyes ? 'in' : false);
  }

  /** For the driving cameras: where it is drawn this frame, and how it is moving. */
  ride(): Ride {
    const s = this.spec; return { at: this.root.position, turned: this.root.quaternion, velocity: this.velocity, speed: this.speed, steer: this.steer, half: s.half[2], roof: s.roof, eye: s.eye, hood: s.hood, gaze: s.gaze, body: this.body };
  }

  get grounded() { return !this.gone && this.spec.wheels.some((_, i) => this.ctrl.wheelIsInContact(i)); }

  /** It never goes straight to pieces: with nothing left it burns first, and then blows up. `byPlayer` puts the blame on the player. */
  damage(amount: number, byPlayer = false) {
    if (this.wrecked || amount <= 0) return; if (byPlayer) this.blame = true;
    this.health = Math.max(1, this.health - amount);
  }

  /** Give it a push that is no crash: the change of speed (m/s) and of turning (rad/s). */
  shove(dv: THREE.Vector3, turn?: THREE.Vector3) {
    const v = this.body.linvel(), w = this.body.angvel(); this.body.setLinvel({ x: v.x + dv.x, y: v.y + dv.y, z: v.z + dv.z }, true); this.lastVel.add(dv);
    if (turn) this.body.setAngvel({ x: w.x + turn.x, y: w.y + turn.y, z: w.z + turn.z }, true);
  }
  /** The end of it: a burnt shell that could have been anything takes its place, and is thrown into the air. */
  blowUp() {
    if (this.wrecked) return; this.health = 0; this.horn = this.lightsOn = false; this.input = LEFT_ALONE;
    const w = (this.wreck = makeWreck(this.spec.half));
    if (w) {
      const [x, y, z] = w.half; this.strip(); this.root.add(w.root); this.body.setLinearDamping(0.15); this.body.setAngularDamping(0.8);
      this.collider.setHalfExtents({ x, y, z }); this.collider.setFriction(0.9); this.upper.setHalfExtents({ x: x * 0.66, y: 0.24, z: z * 0.4 }); this.upper.setTranslationWrtParent({ x: 0, y: y + 0.24, z: 0 });
    }
    const s = () => Math.random() - 0.5; this.shove(new THREE.Vector3(s(), 4.4 + s(), s()), new THREE.Vector3(s() * 2.4, s() * 1.6, s() * 2.4));
  }

  /** Sync meshes from physics (render rate). `alpha` is how far time has moved on towards the next physics step. */
  render(alpha = 1) {
    const t = this.body.translation(), r = this.body.rotation(), s = this.spec, d = this.drive;
    this.root.position.set(t.x, t.y, t.z);
    this.root.quaternion.set(r.x, r.y, r.z, r.w);
    if (this.stepped && alpha < 1 && this.was.distanceToSquared(this.root.position) < 9) {
      this.root.position.lerpVectors(this.was, _p.copy(this.root.position), alpha);
      this.root.quaternion.slerpQuaternions(this.wasTurned, _q.copy(this.root.quaternion), alpha);
    }
    if (this.gone) return;
    s.wheels.forEach((wd, i) => {
      const wm = this.mesh.wheels[i];
      const len = this.ctrl.wheelSuspensionLength(i) ?? s.suspRest;
      wm.position.set(wd.x, s.wheelY - len, wd.z);
      wm.rotation.set(0, 0, 0);
      wm.rotateY(wd.steer ? this.steer : 0);
      wm.rotateX(d.spin[i]);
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
    this.lastVel.set(0, 0, 0); this.drive.settle();
  }
  /** Set it moving along its nose, as traffic joining the road. */
  launch(speed: number) {
    const f = this.forward; this.body.setLinvel({ x: f.x * speed, y: 0, z: f.z * speed }, true);
    this.lastVel.set(f.x * speed, 0, f.z * speed); this.drive.settle(); this.drive.roll(speed);
  }

  /** Take off everything that made it this vehicle. */
  private strip() {
    this.hinged?.shut(); this.hinged = null;
    if (this.gone) return; this.gone = true;
    this.cabin?.dispose(); this.cabin = null; this.bodywork?.dispose(); this.bodywork = null; freeMerged(this.root);
    for (const o of [this.mesh.body, ...this.mesh.wheels, this.mesh.fork, this.mesh.bar]) o?.removeFromParent();
    this.physics.world.removeVehicleController(this.ctrl);
  }

  dispose() {
    if (Vehicle.at.get(this.body.handle) === this) Vehicle.at.delete(this.body.handle);
    this.strip(); this.wreck?.dispose();
    this.physics.world.removeRigidBody(this.body);
    this.root.removeFromParent();
  }
}
