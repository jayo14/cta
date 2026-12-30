import * as THREE from 'three';
import { Physics, L, groups, type RAPIER } from '../physics/Physics';
import { Spring, clamp, damp, lerp, wrapAngle } from '../core/math';
import type { Input } from '../core/Input';

/**
 * The cameras for driving. V steps through them in the order the GTA games do: near, middle and far behind the vehicle,
 * then on the bonnet, in the driver's seat, and a film camera by the roadside. Q and E look left and right (both of them,
 * or C, look behind) as in the older PC games; the mouse looks anywhere and drifts back to the road by itself.
 */
export const VIEWS = ['near', 'middle', 'far', 'bonnet', 'driver', 'film'] as const;
export type View = (typeof VIEWS)[number];

/** What a camera needs to know about the vehicle, as it is drawn this frame. */
export interface Ride {
  at: THREE.Vector3; turned: THREE.Quaternion; velocity: THREE.Vector3;
  /** forward speed (m/s) and the angle of the front wheels (rad, left positive) */
  speed: number; steer: number;
  /** half its length, and the height of its roof above its origin */
  half: number; roof: number;
  /** the driver's eyes, and the camera's place on the bonnet, in the vehicle's own frame */
  eye: THREE.Vector3; hood: THREE.Vector3;
  /** how much lower than level the driver looks, to have the instruments in view (radians) */
  gaze?: number;
  body?: RAPIER.RigidBody;
}

/** gap: metres between the tail and the camera; up: how far over four fifths of the roof it aims; pitch: how steeply it looks down */
const CHASE = {
  near: { gap: 2.7, up: 0.34, pitch: -0.13 }, middle: { gap: 4.3, up: 0.46, pitch: -0.165 }, far: { gap: 7.2, up: 0.7, pitch: -0.21 },
} as const;
/** seconds without the mouse before the view drifts back to the road */
const LET_GO = 1.1;
/** how far a held key turns the view: square to the vehicle from outside; as far as a neck goes from the seat */
const SIDE = Math.PI / 2, GLANCE = 1.36, OVER_SHOULDER = 2.72;
/** share of a slide's angle the driver's head turns towards where the vehicle is really going */
const INTO_SLIDE = 0.38;
const PAD = 0.3, CLEAR = groups(L.CHARACTER, L.WORLD | L.VEHICLE), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), FORE = new THREE.Vector3(0, 0, 1);
const ahead = (yaw: number, pitch = 0, out = new THREE.Vector3()) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

export class DriveCamera {
  view: View = 'middle';
  /** which way the picture faces (world yaw), for the map */
  yaw = 0;
  /** the head moves with braking, bends and bumps (settings) */
  sway = true;
  sensitivity = 0.0022; baseFov = 60; invertY = false;
  /** jolt from a crash, 0–1, fading */
  shake = 0;

  private heading = new Spring(); private look = new Spring(); private tilt = new Spring();
  private held = 0; private heldTilt = 0; private idle = 9; private glancing = 0; private wasBehind = false;
  private px = new Spring(); private py = new Spring(); private pz = new Spring(); private out = new Spring(6); private pull = new Spring();
  private fov = new Spring(60); private bend = new Spring(); private lean = [new Spring(), new Spring(), new Spring()]; private lx = new Spring(); private lz = new Spring();
  private tilted = new THREE.Quaternion(); private last = new THREE.Vector3(); private room = Infinity; private fresh = 0; private back = 0; private clock = 0; private cut = true;
  /** the film camera's current place: by the road, or riding along (`on` the vehicle) */
  private shot: { at: THREE.Vector3; on: boolean; aim: THREE.Vector3; age: number; blocked: number } | null = null;

  constructor(private camera: THREE.PerspectiveCamera, private physics: Physics) {}

  /** from the driver's own eyes: the driver's head must not be drawn, and it is quieter in here */
  get inside() { return this.view === 'driver'; }
  next(step = 1) { this.set(VIEWS[(VIEWS.indexOf(this.view) + step + VIEWS.length) % VIEWS.length]); }
  set(v: View) {
    if (v === this.view) return;
    if (!(this.view in CHASE && v in CHASE)) { this.cut = true; this.held = this.heldTilt = 0; this.look.set(0); this.tilt.set(0); this.shot = null; } // between the three behind the vehicle it glides, anything else is a cut
    this.view = v;
  }

  /** Getting in: carry on from wherever the camera on foot was, and glide in behind. */
  start(r: Ride) {
    const nose = this.nose(r), f = this.camera.getWorldDirection(new THREE.Vector3()), p = this.camera.position;
    this.heading.set(nose); this.held = 0; this.look.set(wrapAngle(Math.atan2(f.x, f.z) - nose));
    const d = Math.min(8, p.distanceTo(r.at)), pivot = p.clone().addScaledVector(f, d);
    this.px.set(pivot.x); this.py.set(pivot.y); this.pz.set(pivot.z); this.out.set(d); this.room = d;
    this.heldTilt = 0; this.tilt.set(Math.asin(clamp(f.y, -1, 1)) - (this.view in CHASE ? CHASE[this.view as keyof typeof CHASE].pitch : 0)); this.fov.set(this.camera.fov);
    this.last.copy(r.velocity); this.pull.set(0); this.idle = LET_GO; this.fresh = 1; this.back = 0; this.shot = null; this.cut = !(this.view in CHASE);
    if (this.cut) { this.look.set(0); this.tilt.set(0); }
  }

  private nose(r: Ride) { const f = FORE.clone().applyQuaternion(r.turned); return Math.hypot(f.x, f.z) > 0.2 ? Math.atan2(f.x, f.z) : this.heading.x; }

  /** `quiet`: E is busy with something else (a phone is ringing). */
  update(dt: number, input: Pick<Input, 'mouseDX' | 'mouseDY' | 'isDown' | 'cameraTurn' | 'arrows'>, r: Ride, quiet = false) {
    this.clock += dt; this.fresh = Math.max(0, this.fresh - dt / 0.9);
    const nose = this.nose(r), fast = clamp(Math.abs(r.speed) / 45, 0, 1), v = r.velocity;
    const slip = Math.hypot(v.x, v.z) > 4 && r.speed > 0 ? clamp(wrapAngle(Math.atan2(v.x, v.z) - nose), -1.2, 1.2) : 0;
    // pushes on the driver, in the vehicle's own frame (m/s²)
    const push = dt > 0 ? v.clone().sub(this.last).divideScalar(dt).applyQuaternion(r.turned.clone().invert()).clampLength(0, 14) : new THREE.Vector3(); this.last.copy(v);

    // ---- where the player is looking: the mouse, a held key, or back to the road
    const glance = input.cameraTurn(), left = input.isDown('KeyQ') || glance < 0, right = (input.isDown('KeyE') && !quiet) || glance > 0,
      behind = input.isDown('KeyC') || (input.arrows && input.isDown('PageDown')) || (left && right), side = behind ? 0 : left ? 1 : right ? -1 : 0;
    const seated = this.view === 'driver' || this.view === 'bonnet', turned = input.mouseDX !== 0 || input.mouseDY !== 0;
    if (turned) {
      if (this.idle >= LET_GO) { this.held = this.look.x; this.heldTilt = this.tilt.x; }
      this.held = wrapAngle(this.held - input.mouseDX * this.sensitivity);
      this.heldTilt -= input.mouseDY * this.sensitivity * (this.invertY ? -1 : 1);
      this.idle = 0;
    } else this.idle += dt;
    if (seated) this.held = clamp(this.held, -2.4, 2.4);
    this.heldTilt = seated ? clamp(this.heldTilt, -0.85, 0.7) : clamp(this.heldTilt, -1, 0.5);
    const free = this.idle >= LET_GO && Math.abs(r.speed) > 2; // hands off the mouse and moving
    if (free) this.held = this.heldTilt = 0;
    this.glancing = side || behind ? 0.5 : Math.max(0, this.glancing - dt);
    const back = free || (this.fresh > 0 && this.idle >= LET_GO) ? 0.26 : 0.014, ease = this.glancing > 0 ? 0.075 : back;
    const want = behind ? (this.view === 'driver' ? -OVER_SHOULDER : Math.PI) : side ? side * (this.view === 'driver' ? GLANCE : SIDE) : this.held;
    if (behind !== this.wasBehind && !this.inside) { this.look.set(want); this.wasBehind = behind; } // the outside cameras cut to the back and to the front again
    else { this.wasBehind = behind; this.look.to(want, ease, dt); }
    this.tilt.to(side || behind ? 0 : this.heldTilt, ease, dt);

    if (this.view === 'film') this.film(dt, r, nose);
    else if (seated) this.seat(dt, r, nose, slip, fast, push, side, behind);
    else this.chase(dt, r, nose, slip, fast, push.z);
    this.shake = Math.max(0, this.shake - dt * 2); this.cut = false;

    const near = this.view === 'driver' ? 0.07 : this.view === 'bonnet' ? 0.1 : 0.2;
    if (Math.abs(this.camera.fov - this.fov.x) > 0.02 || this.camera.near !== near) { this.camera.fov = this.fov.x; this.camera.near = near; this.camera.updateProjectionMatrix(); }
    const f = this.camera.getWorldDirection(new THREE.Vector3()); this.yaw = Math.atan2(f.x, f.z);
  }

  /** a crash rattles the picture: quick, smooth and dying away, never a random jump */
  private rattle(k: number, size: number) { const t = this.clock; return size * this.shake * (Math.sin(t * 43 + k * 1.7) * 0.6 + Math.sin(t * 71 + k * 4.1) * 0.4); }

  // ------------------------------------------------------------------ behind the vehicle
  private chase(dt: number, r: Ride, nose: number, slip: number, fast: number, surge: number) {
    const c = CHASE[this.view as keyof typeof CHASE], h = this.heading;
    // reversing for a moment swings the camera round to where it is going
    this.back = r.speed < -1.5 ? this.back + dt : r.speed > 0.5 ? 0 : this.back;
    // in a slide, look more along the road than along the bonnet, so the angle shows
    const goal = h.x + wrapAngle(nose + (this.back > 0.7 ? Math.PI : slip * 0.55) - h.x);
    if (this.cut) h.set(goal); else h.to(goal, this.back > 0.7 ? 0.28 : 0.19, dt);

    const soft = lerp(0.045, 0.2, this.fresh), top = r.at.y + r.roof * 0.8 + c.up, far = Math.hypot(this.px.x - r.at.x, this.pz.x - r.at.z) > 12;
    if (this.cut || far) { this.px.set(r.at.x); this.py.set(top); this.pz.set(r.at.z); }
    else { this.px.to(r.at.x, soft, dt, r.velocity.x); this.pz.to(r.at.z, soft, dt, r.velocity.z); this.py.to(top, 0.13 + 0.1 * this.fresh, dt); }
    // it falls back as the vehicle pulls away and closes up as it brakes
    this.pull.to(clamp(surge * 0.1, -0.7, 0.8), 0.32, dt);
    const dist = r.half + c.gap + fast * 1.7;
    if (this.cut) this.out.set(dist); else this.out.to(dist, 0.17, dt);

    const pivot = new THREE.Vector3(this.px.x, this.py.x, this.pz.x), dir = ahead(h.x + this.look.x, clamp(c.pitch + this.tilt.x, -1.25, 0.3)).negate();
    const reach = this.out.x + this.pull.x, clear = this.clear(pivot, dir, reach, r.body);
    this.room = this.cut || clear < this.room ? clear : lerp(this.room, clear, damp(3.5, dt));
    const eye = pivot.clone().addScaledVector(dir, Math.min(this.room, reach));
    if (eye.y < 0.35) eye.y = 0.35;
    this.camera.position.set(eye.x + this.rattle(1, 0.3), eye.y + this.rattle(2, 0.3), eye.z + this.rattle(3, 0.3));
    this.camera.lookAt(pivot);
    this.fov.to(this.baseFov + 13 * fast ** 0.85, 0.2, dt); if (this.cut) this.fov.set(this.baseFov + 13 * fast ** 0.85);
  }

  /** How far back from `p` the camera may stand. A lamp post or a trunk slips by without jerking the view, unless the camera would be in it. */
  private clear(p: THREE.Vector3, dir: THREE.Vector3, dist: number, body?: RAPIER.RigidBody) {
    const hit = this.physics.raycast(p, dir, dist + PAD, CLEAR, body); if (!hit) return dist;
    const across = new THREE.Vector3(dir.z, 0, -dir.x).setLength(0.6), beside = [1, -1].some((s) => this.physics.raycast(p.clone().addScaledVector(across, s), dir, dist + PAD, CLEAR, body));
    return !beside && !this.physics.occupied(p.clone().addScaledVector(dir, dist), PAD, CLEAR, body) ? dist : Math.max(0.7, hit.toi - PAD);
  }

  // ------------------------------------------------------------------ in the seat, and on the bonnet
  private seat(dt: number, r: Ride, nose: number, slip: number, fast: number, push: THREE.Vector3, side: number, behind: boolean) {
    const driver = this.view === 'driver', level = new THREE.Quaternion().setFromAxisAngle(UP, nose), tip = level.clone().invert().multiply(r.turned);
    // neck and shoulders take the sharp jolts out of how the vehicle leans, not out of where it points
    if (this.cut) this.tilted.copy(tip); else this.tilted.slerp(tip, damp(16, dt));
    const frame = level.multiply(this.tilted), [x, y, z] = this.lean, give = driver && this.sway ? 1 : 0;
    x.to(clamp(-push.x * 0.0035, -0.035, 0.035) * give, 0.09, dt); y.to(clamp(-push.y * 0.0018, -0.018, 0.018) * give, 0.06, dt); z.to(clamp(-push.z * 0.004, -0.045, 0.045) * give, 0.1, dt);
    // looking out of the window: the body leans to it, and in towards the middle to see behind
    const out = Math.sign(r.eye.x) || 1;
    this.lx.to(driver ? (behind ? -0.12 * out : side * 0.05) : 0, 0.09, dt); this.lz.to(driver ? (behind ? 0.1 : side ? 0.07 : 0) : 0, 0.09, dt);
    const eye = (driver ? r.eye : r.hood).clone().add(new THREE.Vector3(x.x + this.lx.x + this.rattle(1, 0.05), y.x + this.rattle(2, 0.05), z.x + this.lz.x));
    this.camera.position.copy(eye.applyQuaternion(r.turned).add(r.at));
    // eyes go into the bend, and part of the way along a slide
    const bend = side || behind || !driver ? 0 : (clamp(r.steer * 0.32, -0.11, 0.11) + clamp(slip * INTO_SLIDE, -0.4, 0.4)) * clamp(Math.abs(r.speed) / 7, 0, 1);
    if (this.cut) this.bend.set(bend); else this.bend.to(bend, 0.12, dt);
    const q = new THREE.Quaternion();
    this.camera.quaternion.copy(frame)
      .multiply(q.setFromAxisAngle(UP, this.look.x + this.bend.x + Math.PI))
      .multiply(q.setFromAxisAngle(RIGHT, (driver ? -0.07 - (r.gaze ?? 0) : -0.05) + this.tilt.x + this.rattle(4, 0.02)))
      .multiply(q.setFromAxisAngle(FORE, x.x * 0.25));
    const fov = this.baseFov + (driver ? 4 + 3 * fast : 4 + 9 * fast);
    if (this.cut) this.fov.set(fov); else this.fov.to(fov, 0.2, dt);
    this.heading.set(nose + (this.back > 0.7 ? Math.PI : 0));
  }

  // ------------------------------------------------------------------ the film camera
  private film(dt: number, r: Ride, nose: number) {
    const mid = r.at.clone().setY(r.at.y + r.roof * 0.45), s = this.shot;
    if (s) {
      s.age += dt; const spot = s.on ? s.at.clone().applyAxisAngle(UP, nose).add(r.at) : s.at, d = spot.distanceTo(mid), dir = mid.clone().sub(spot).normalize();
      const wall = this.physics.raycast(spot, dir, d, groups(L.CHARACTER, L.WORLD), r.body); s.blocked = wall ? s.blocked + dt : 0;
      const gone = !s.on && s.age > 1.5 && ahead(nose).dot(dir) > 0.3 && d > 24; // driven past, and well away
      if (s.age > (s.on ? 5 : 8) || s.blocked > 0.35 || d > 60 || gone) this.shot = null;
    }
    const fresh = !this.shot; if (fresh) this.shot = this.stand(r, nose, mid);
    const t = this.shot!, spot = t.on ? t.at.clone().applyAxisAngle(UP, nose).add(r.at) : t.at.clone(); if (spot.y < 0.35) spot.y = 0.35;
    this.camera.position.set(spot.x + this.rattle(1, 0.15), spot.y + this.rattle(2, 0.15), spot.z);
    if (fresh || t.on) t.aim.copy(mid); else t.aim.lerp(mid, damp(9, dt)); // the operator is a touch late
    this.camera.lookAt(t.aim);
    const fill = clamp(THREE.MathUtils.radToDeg(2 * Math.atan((r.half * 1.5 + 0.9) / Math.max(2, spot.distanceTo(mid)))), 14, 58);
    if (fresh) this.fov.set(fill); else this.fov.to(fill, 0.25, dt);
    this.heading.set(nose);
  }

  /** Pick the next place to film from: beside the road ahead, high over it, or riding along by a wheel. */
  private stand(r: Ride, nose: number, mid: THREE.Vector3) {
    const f = ahead(nose), l = ahead(nose + Math.PI / 2), make = (at: THREE.Vector3, on: boolean) => ({ at, on, aim: mid.clone(), age: 0, blocked: 0 });
    for (let i = 0; i < 10; i++) {
      const side = Math.random() < 0.5 ? 1 : -1, kind = Math.random();
      if (kind < 0.25) return make(new THREE.Vector3(side * (r.half * 0.5 + 1.1), 0.1, -r.half * 1.25), true); // low behind a wheel
      if (kind < 0.4) return make(new THREE.Vector3(side * r.half * 0.9, r.roof * 0.7, r.half + 3), true); // running ahead, looking back
      const on = clamp(Math.abs(r.speed) * 1.5, 7, 34), at = r.at.clone().addScaledVector(f, on * Math.sign(r.speed || 1)).addScaledVector(l, side * (3.5 + Math.random() * 4));
      at.y = kind < 0.75 ? 0.5 + Math.random() * 1.2 : 5 + Math.random() * 3;
      const to = mid.clone().sub(at), d = to.length();
      if (!this.physics.occupied(at, 0.4, CLEAR, r.body) && !this.physics.raycast(at, to.normalize(), d, groups(L.CHARACTER, L.WORLD), r.body)) return make(at, false);
    }
    return make(new THREE.Vector3(r.half * 0.9, r.roof * 0.7, r.half + 3), true);
  }
}
