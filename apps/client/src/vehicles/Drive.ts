import * as THREE from 'three';
import type { RAPIER } from '../physics/Physics';
import { clamp, lerp } from '../core/math';
import type { VehicleInput, VehicleSpec } from './Vehicle';
import { Powertrain } from './Powertrain';
import { footing, turnWheel, wheelOut, type Surface, type WheelIn } from './Tyre';

const G = 9.81, AIR = 1.2;
/** Tyre steps inside one physics step: tyres are stiff, the body is not. */
const SUB = 4;
/** Share of side grip a rear tyre has lost once it has let go, and how much of its grip the front may spend on pulling in a drift: more, and it cannot hold the tail out. */
const LOOSE = 0.3, FEATHER = 0.3;

const Q = new THREE.Quaternion(), QI = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3();
const F = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), push = new THREE.Vector3(), twist = new THREE.Vector3();
const foot = { peak: 1, slide: 1, roll: 0 };
const wheel: WheelIn = { omega: 0, radius: 1, inertia: 1, along: 0, across: 0, load: 0, muX: 1, muY: 1, slide: 0.8, peak: 0.12, drive: 0, brake: 0, abs: false };

/** What stands under a point of the map, and how wet it is. The game sets both; on a bare test plane it is dry asphalt. */
export const road = { at: (_x: number, _z: number): Surface => 'asphalt', wet: 0 };

/**
 * Everything between the pedals and the road. Suspension comes from the physics engine's wheel rays; this adds steering, engine,
 * brakes and one tyre force per wheel at the point it touches, so weight shifts, wheels spin, lock and slide by themselves.
 * Works in the vehicle's own axes: forward +Z, up +Y, left +X.
 */
export class Drive {
  readonly train: Powertrain;
  /** per wheel: speed (rad/s), angle turned, weight (N), slip (1 = best grip), rubbing speed (m/s), and how hard it skids (0 to 1) */
  readonly omega: Float64Array; readonly spin: Float64Array; readonly load: Float64Array; readonly slip: Float64Array; readonly rub: Float64Array; readonly skid: Float64Array;
  /** per wheel: where it touches (world) and on what */
  readonly patch: THREE.Vector3[]; readonly ground: Surface[];
  steer = 0;
  /** the most the front wheels will turn at this speed (rad), which is what full steering asks for */
  limit = 0.5;
  /** how far the tail points away from where it is going (rad, left positive); past about .2 it is a slide */
  tail = 0;
  /** centre of mass in the body's frame, and inertia about its axes */
  readonly com = new THREE.Vector3(); readonly inertia = new THREE.Vector3();
  private helm = 0; private gas = 0; private stop = 0; private hand = 0;
  /** rear tyres that let go bite again only after a moment; stability control stays off that long too */
  private loose = 0; private free = 0;
  /** how fast the path itself is bending (rad/s), from last step's tyre forces */
  private course = 0;
  private readonly base: number; private readonly rearZ: number; private readonly frontZ: number; private readonly still: number[]; private readonly own: boolean[]; private readonly drivenCount: number;
  private readonly dir: THREE.Vector3[]; private readonly side: THREE.Vector3[]; private readonly arm: THREE.Vector3[];
  private readonly drive: Float64Array; private readonly brakes: Float64Array; private readonly touch: boolean[];
  /** per wheel: how much of its grip sideways is used up (1 = all of it) */
  private readonly lean: Float64Array;
  private readonly muX: Float64Array; private readonly muY: Float64Array; private readonly slide: Float64Array;

  constructor(private spec: VehicleSpec) {
    const h = spec.handling, w = spec.wheels, n = w.length, zs = w.map((x) => x.z), f = () => new Float64Array(n), v = () => w.map(() => new THREE.Vector3());
    this.train = new Powertrain(h.engine, h.box);
    this.omega = f(); this.spin = f(); this.load = f(); this.slip = f(); this.rub = f(); this.skid = f(); this.drive = f(); this.brakes = f(); this.lean = f(); this.muX = f(); this.muY = f(); this.slide = f();
    this.patch = v(); this.dir = v(); this.side = v(); this.arm = v(); this.ground = w.map(() => 'asphalt' as Surface); this.touch = w.map(() => false);
    const front = Math.max(...zs), rear = Math.min(...zs); this.base = front - rear;
    // the centre sits where the axle loads balance, at its real height over the road
    this.com.z = rear + this.base * h.front; this.rearZ = rear - this.com.z; this.frontZ = front - this.com.z;
    // road vehicles resist turning about as much as if half their weight sat over each axle; rolling, like a box their size
    const [hx, hy] = spec.half, turn = h.mass * (front - this.com.z) * (this.com.z - rear);
    this.inertia.set(turn * 0.95, turn, (h.mass / 3) * (hy * hy + hx * hx) * 1.2);
    // each wheel's share of the weight at rest
    const count = (r: boolean) => w.filter((x) => x.rear === r).length;
    this.still = w.map((x) => (h.mass * G * (x.rear ? 1 - h.front : h.front)) / count(x.rear));
    this.own = w.map((x) => h.driven === 'all' || (h.driven === 'rear') === x.rear);
    this.drivenCount = this.own.filter(Boolean).length;
  }

  /** Weight on wheel `i` at rest (N). */
  resting(i: number) { return this.still[i]; }

  /** One physics step: reads the body, works out every tyre, and writes the new velocities back. */
  step(dt: number, body: RAPIER.RigidBody, ctrl: RAPIER.DynamicRayCastVehicleController, inp: VehicleInput, manned: boolean) {
    const s = this.spec, h = s.handling, m = h.mass, I = this.inertia, n = s.wheels.length;
    const t = body.translation(), r = body.rotation(), lv = body.linvel(), av = body.angvel();
    Q.set(r.x, r.y, r.z, r.w); QI.copy(Q).invert();
    V.set(lv.x, lv.y, lv.z).applyQuaternion(QI); W.set(av.x, av.y, av.z).applyQuaternion(QI); UP.set(0, 1, 0).applyQuaternion(QI);
    const along = V.z, speed = Math.hypot(V.x, V.z);

    // ---- pedals: feet take a moment; pressing the brake at a standstill reverses, as in most driving games
    let gas = 0, stop = 0, back = this.train.gear < 0;
    if (inp.throttle > 0) { back = false; if (along < -0.6) stop = inp.throttle; else gas = inp.throttle; }
    else if (inp.brake > 0) { if (along > 0.6) stop = inp.brake; else { gas = inp.brake; back = true; } }
    if (!inp.throttle && !inp.brake && speed < 0.6) stop = 0.4;
    const top = back ? h.backing : h.governor, cut = top ? clamp((top - Math.abs(along)) / 0.6, 0, 1) : 1;
    this.gas += clamp(gas - this.gas, -8 * dt, 6 * dt); this.stop += clamp(stop - this.stop, -10 * dt, 7 * dt);
    this.hand += clamp((inp.handbrake ? 1 : 0) - this.hand, -9 * dt, 9 * dt);

    // ---- what each wheel stands on
    let touching = 0, grip = 0;
    for (let i = 0; i < n; i++) {
      const wd = s.wheels[i], c = ctrl.wheelIsInContact(i) ? ctrl.wheelContactPoint(i) : null; this.touch[i] = !!c; this.load[i] = this.brakes[i] = 0;
      if (!c) continue;
      const g = (this.ground[i] = road.at(c.x, c.z)), still = this.still[i];
      const fz = (this.load[i] = Math.min(ctrl.wheelSuspensionForce(i) ?? 0, still * 3.5));
      this.patch[i].set(c.x, c.y, c.z); touching++;
      footing(g, road.wet, speed, foot);
      // a tyre carrying more grips more, but not in proportion: this is why weight shift costs grip
      const share = foot.peak * clamp(1.1 - 0.1 * (fz / (m * G / n)), 0.72, 1.08), tail = wd.rear ? h.tyre.rear * (1 - LOOSE * h.drift * this.loose) : 1;
      this.muX[i] = h.tyre.pull * share * (wd.rear ? 1 - LOOSE * h.drift * this.loose : 1); this.muY[i] = h.tyre.side * share * tail;
      this.slide[i] = Math.min(h.tyre.slide * (foot.slide / 0.88), 0.97); grip += foot.peak;
      this.arm[i].set(c.x - t.x, c.y - t.y, c.z - t.z).applyQuaternion(QI).sub(this.com);
      this.brakes[i] = foot.roll * fz * wd.radius;
    }
    grip = touching ? grip / touching : 1;

    // ---- steering: as much as the front tyres can use at this speed, and hands that follow a slide
    const hold = Math.atan(h.tyre.peak), most = h.tyre.side * grip * G;
    this.tail = speed > 1.5 ? Math.atan2(V.x + W.y * this.rearZ, Math.max(Math.abs(along), 1.5)) : 0;
    const bend = Math.atan((most * this.base) / Math.max(speed * speed, 0.01)) + hold * lerp(1, 0.7, clamp((speed - 14) / 30, 0, 1));
    const tilt = clamp((Math.abs(UP.x) - 0.13) / 0.1, 0, 0.85); // three wheels: ease off when the inside one lifts
    const limit = this.limit = Math.min(h.lock, bend * (1 + 0.35 * this.hand)) * (h.drift ? 1 : 1 - tilt);
    this.helm += clamp(inp.steer - this.helm, -dt * (inp.steer === 0 ? 7 : 5), dt * (inp.steer === 0 ? 7 : 5));
    // In a slide the hands steer by where the front axle is heading, and lead or lag that by up to one tyre's worth of grip to
    // bring the nose round at the rate that suits the angle wanted: steering into the slide holds it, letting go straightens up,
    // steering the other way catches it. The handbrake asks for a wider angle, which is what makes a handbrake turn.
    const out = Math.abs(this.tail) - hold * 1.15, into = inp.steer * this.tail < 0, widest = h.drift ? 0.45 + (0.5 + 0.6 * this.hand) * h.drift : 0;
    let aim = this.helm * limit; const heading = Math.atan2(V.x + W.y * this.frontZ, Math.max(along, 1.5));
    // A key is all or nothing, and a driver is not: in the dry the hands stop where the front tyres hold best. In the rain they misjudge it.
    if (along > 3) { const most = hold * (lerp(0.86, 1.8, road.wet) + (h.drift ? 3 * this.hand : 0)); aim = clamp(aim, heading - most, heading + most); }
    if (along > 3 && out > 0) {
      const want = this.course + 3.4 * (this.tail + this.helm * widest);
      aim += (heading + clamp((want - W.y) * 0.3, -hold * 1.3, hold * 1.3) - aim) * Math.min(1, out / 0.12);
    }
    aim = clamp(aim, -h.lock, h.lock); const swing = 5.5 * dt;
    this.steer += clamp(aim - this.steer, -swing, swing);

    // ---- a tail that lets go, and stays out for as long as the driver steers into it on the gas
    let rear = 0; for (let i = 0; i < n; i++) if (s.wheels[i].rear) rear = Math.max(rear, this.slip[i]);
    const held = into || this.hand > 0.3;
    const drifting = h.drift > 0 && into && inp.throttle > 0 && speed > 5 && Math.abs(this.tail) > hold * 1.3; // steering in and on the gas: they mean it, and it lasts
    if (drifting) this.free = Math.max(this.free, 0.5);
    this.loose = clamp(this.loose + (held && rear > 1.7 && speed > 4 && Math.abs(this.tail) > hold ? 9 : drifting ? 0 : held ? -1 : -4) * dt, 0, 1);
    this.free = inp.handbrake ? 2.5 : Math.abs(this.tail) > 0.2 ? this.free : Math.max(0, this.free - dt);
    const guard = h.stability && manned && !this.free;

    // ---- engine to the driven wheels
    let turning = 0; for (let i = 0; i < n; i++) if (this.own[i]) turning += this.omega[i] / this.drivenCount;
    const radius = s.wheels[n - 1].radius, declutch = this.stop > 0.3 || (this.hand > 0.5 && !gas && h.driven !== 'front');
    let torque = this.train.step(dt, declutch ? 0 : this.gas, turning, along / radius, back, this.hand > 0.2 || Math.abs(this.tail) > 0.3);
    if (declutch) torque = 0; else if (torque > 0 !== back) torque *= cut;
    // with the engine at the back, a driver feathers the gas as the tail goes wide: full power there only spins it round
    if (h.driven !== 'front' && along > 3) torque *= 1 - 0.85 * clamp((Math.abs(this.tail) - widest * 0.8) / 0.3, 0, 1);
    const flywheel = (this.train.inertia / this.drivenCount) * (declutch || this.train.shifting > 0 || turning * radius < 3 ? 0.12 : 1);
    const want = (along * Math.tan(this.steer)) / this.base, spinning = W.y - clamp(want, -most / Math.max(speed, 1), most / Math.max(speed, 1));
    // stability control: turning faster than the wheels ask, or the tail stepping out
    const excess = guard && along > 6 ? Math.max(Math.sign(W.y) * spinning - 0.1, (Math.abs(this.tail) - hold * 1.1) * 2, 0) : 0;
    if (excess > 0) torque *= 1 - Math.min(1, excess * 3);

    for (let i = 0; i < n; i++) {
      const wd = s.wheels[i], axle = s.wheels.filter((x) => x.rear === wd.rear).length, cap = this.muX[i] * this.load[i] * wd.radius;
      this.drive[i] = this.own[i] ? torque / this.drivenCount : 0;
      // traction control; or, in the dry, a right foot that gives the wheels no more than cornering leaves them. In the rain that foot is too heavy
      const spare = Math.sqrt(Math.max(0.03, 1 - Math.min(1, this.lean[i] ** 2))), foot = guard ? 0.95 * lerp(spare, 1, road.wet) : drifting ? FEATHER : this.free || !manned ? Infinity : lerp(0.95 * spare, 2, road.wet);
      if (this.own[i]) this.drive[i] = clamp(this.drive[i], -cap * foot, cap * foot);
      this.brakes[i] += (this.stop * h.brake.force * m * G * (wd.rear ? 1 - h.brake.front : h.brake.front) * wd.radius) / axle;
      if (wd.rear) this.brakes[i] += this.hand * h.brake.hand * h.tyre.pull * this.still[i] * wd.radius;
      else if (excess > 0 && W.y * wd.x < 0) this.brakes[i] += Math.min(1, excess * 4) * cap * 0.8; // the outer front wheel pulls it straight
      if (!this.touch[i]) continue;
      // each front wheel turns to its own circle
      const a = wd.steer ? Math.atan2(this.base * Math.tan(this.steer), this.base - wd.x * Math.tan(this.steer)) : 0;
      const nm = ctrl.wheelContactNormal(i); if (nm) N.set(nm.x, nm.y, nm.z).applyQuaternion(QI); else N.copy(UP);
      F.set(Math.sin(a), 0, Math.cos(a)); F.addScaledVector(N, -F.dot(N)).normalize();
      this.dir[i].copy(F); this.side[i].crossVectors(N, F);
    }

    // ---- tyres, in small steps so grip answers to the slip it causes
    const dh = dt / SUB; let bent = 0;
    for (let k = 0; k < SUB; k++) {
      push.set(0, 0, 0); twist.set(0, 0, 0);
      for (let i = 0; i < n; i++) {
        const wd = s.wheels[i]; wheel.omega = this.omega[i]; wheel.radius = wd.radius; wheel.inertia = 11 * wd.radius * wd.radius + (this.own[i] ? flywheel : 0);
        wheel.drive = this.drive[i]; wheel.brake = this.brakes[i]; wheel.load = this.load[i]; wheel.muX = this.muX[i]; wheel.muY = this.muY[i]; wheel.slide = this.slide[i];
        wheel.peak = h.tyre.peak; wheel.abs = (h.brake.abs || (manned && road.wet < 0.25)) && this.touch[i] && !(wd.rear && h.drift && this.hand > 0.1);
        if (!this.touch[i]) { wheel.along = this.omega[i] * wd.radius; wheel.across = 0; this.omega[i] = turnWheel(wheel, dh).omega; this.slip[i] = this.rub[i] = 0; continue; }
        const p = this.arm[i], f = this.dir[i], l = this.side[i];
        P.set(V.x + W.y * p.z - W.z * p.y, V.y + W.z * p.x - W.x * p.z, V.z + W.x * p.y - W.y * p.x);
        wheel.along = P.dot(f); wheel.across = P.dot(l); this.lean[i] = Math.abs(wheel.across) / (Math.max(Math.abs(wheel.along), 2) * h.tyre.peak);
        turnWheel(wheel, dh);
        this.omega[i] = wheelOut.omega; this.slip[i] = wheelOut.slip; this.rub[i] = Math.hypot(wheelOut.omega * wd.radius - wheel.along, wheel.across);
        F.copy(f).multiplyScalar(wheelOut.fx).addScaledVector(l, wheelOut.fy); push.add(F); twist.add(S.crossVectors(p, F));
      }
      bent += (V.z * push.x - V.x * push.z) / (m * SUB * Math.max(V.x * V.x + V.z * V.z, 4));
      V.addScaledVector(push, dh / m);
      W.x += (twist.x / I.x) * dh; W.y += (twist.y / I.y) * dh; W.z += (twist.z / I.z) * dh;
    }

    this.course = bent;

    // ---- air, a hand to stay level, and some say in the air after a jump
    const v = V.length(); V.multiplyScalar(1 - Math.min(1, ((0.5 * AIR * h.cda * v) / m) * dt));
    if (touching) W.z -= ((UP.x * h.level * 8 * m) / I.z) * dt;
    else if (manned) { W.x += ((inp.throttle - inp.brake) * 0.6 * m * dt) / I.x; W.z -= (inp.steer * 0.6 * m * dt) / I.z; }

    for (let i = 0; i < n; i++) {
      this.spin[i] = (this.spin[i] + this.omega[i] * dt) % (Math.PI * 2);
      const hard = this.touch[i] ? clamp((this.slip[i] - 1.15) / 1.6, 0, 1) * clamp((this.rub[i] - 0.8) / 3, 0, 1) * clamp((this.load[i] / this.still[i]) * 1.6, 0, 1) : 0;
      this.skid[i] += (hard - this.skid[i]) * Math.min(1, dt * 18);
    }
    V.applyQuaternion(Q); W.applyQuaternion(Q);
    body.setLinvel({ x: V.x, y: V.y, z: V.z }, manned); body.setAngvel({ x: W.x, y: W.y, z: W.z }, manned);
  }

  /** After being picked up and set down: wheels stopped, straight ahead. */
  settle() { this.omega.fill(0); this.slip.fill(0); this.rub.fill(0); this.skid.fill(0); this.steer = this.helm = this.gas = this.stop = this.loose = this.free = this.tail = this.course = 0; }
  /** Rolling along already, as traffic placed on the road is. */
  roll(speed: number) { this.spec.wheels.forEach((w, i) => (this.omega[i] = speed / w.radius)); }
}
