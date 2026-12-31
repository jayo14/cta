import * as THREE from 'three';
import { Physics, L, groups } from '../physics/Physics';
import { clamp, damp, lerp, Spring, wrapAngle } from '../core/math';
import type { Input } from '../core/Input';
import { PACE } from '../actors/Stride';
import { DriveCamera, type Ride } from './DriveCamera';
import { portrait, TalkShots, type Talk } from './PeopleCamera';

/** How far behind on foot: near, middle, far (m). V goes round them. */
export const DISTANCES = [2.3, 3.4, 5.6];
/**
 * The body leads and the camera is pulled along: seconds for it to cover half of what separates them, over the ground and up or
 * down. At a steady speed it trails by speed x TRAIL / ln 2, which is 0.45 m at a jog and 0.8 m in a sprint.
 */
const TRAIL = 0.08, RISE = 0.06, TIGHT = 0.02;
/** Feet this far (m) over the ground they left lift the camera with them; less is a jump, which only shows if the camera stays down. */
const JUMP_ROOM = 0.9;
/** Joystick: how fast (rad/s) the camera comes round behind somebody running square across it, and how long it waits after a turn by hand (s). */
const SWING = 1.7, HANDS_OFF = 0.6;
/** Joystick, by hand: full speed of turning and tilting (rad/s). A tap nudges at NUDGE of it; held for RAMP seconds it reaches all of it. */
const TURN = 3, TILT = 1.7, NUDGE = 0.4, RAMP = 0.25;
/** The usual tilt, and how long (s) one chosen by hand is left alone before a run brings that back. */
const LEVEL = -0.18, KEEP_TILT = 3;

/** The camera on foot: third person, orbiting, with collision. In a vehicle it hands over to `drive`. */
export class FollowCamera {
  yaw = Math.PI;
  pitch = LEVEL;
  distance = DISTANCES[1];
  private curDist = DISTANCES[1];
  private target = new THREE.Vector3(); private trail = [new Spring(), new Spring(), new Spring()]; private floor = 0; private was = new THREE.Vector3();
  private turning = 0; private tilting = 0; private turnHeld = 0; private tiltHeld = 0; private handsOff = HANDS_OFF; private tiltOff = KEEP_TILT; private swinging = 0;
  /** joystick: how fast the camera keys turn it (settings), and whether it comes round by itself */
  keySpeed = 1; follow = true;
  fovKick = 0;
  /** true while the player aims a weapon: tight over-the-shoulder view */
  aim = false;
  private aimBlend = 0; private rest = 54; private seen = new THREE.Vector3();
  private jolt = 0; private low = 0; private fight = 0; private apart = 2; private still = 0;
  get shake() { return this.jolt; }
  set shake(v: number) { this.jolt = v; this.drive.shake = v; }
  /** Cap on the follow distance (tight rooms) */
  maxDist = Infinity;
  /** Lowest the camera may go (ground level, or an interior floor) */
  floorY = 0;
  /** the views to drive with, and whether one of them has the picture */
  readonly drive: DriveCamera;
  driving = false;
  sensitivity = 0.0022;
  /** field of view at rest (settings); kicks and aiming are added on top */
  baseFov = 54;
  invertY = false;
  /** two people talking, to be framed in turns; and somebody's face to zoom in on. Both given every picture, or null. */
  talk: Talk | null = null; focus: THREE.Vector3 | null = null;
  private shots = new TalkShots(); private talkBlend = 0; private zoom = 0;
  /** Photo mode for scripted visual QA: when set, the camera sits at `pos` looking at `look`. */
  photo: { pos: THREE.Vector3; look: THREE.Vector3; fov?: number } | null = null;

  constructor(public camera: THREE.PerspectiveCamera, private physics: Physics) { this.drive = new DriveCamera(camera, physics); }

  private posed() {
    if (!this.photo) return false;
    this.camera.position.copy(this.photo.pos);
    this.camera.lookAt(this.photo.look);
    const f = this.photo.fov ?? 60;
    if (this.camera.fov !== f) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
    return true;
  }

  /** On foot: the next distance of three. */
  next() { const i = DISTANCES.findIndex((d) => this.distance < d - 0.05); this.distance = i < 0 ? DISTANCES[0] : DISTANCES[i]; return this.distance; }
  /** how far zoomed in on somebody, 0..1 */
  get zoomed() { return this.zoom; }

  /** One frame in a vehicle. `quiet`: E is wanted for something else, so it does not look right. */
  ride(dt: number, input: Input, r: Ride, quiet = false) {
    if (this.posed()) return;
    const d = this.drive; d.sensitivity = this.sensitivity; d.baseFov = this.baseFov; d.invertY = this.invertY;
    if (!this.driving) { this.driving = true; d.start(r); }
    d.update(dt, input, r, quiet);
    this.yaw = d.yaw + Math.PI; this.jolt = d.shake;
  }

  /** Where the camera looks from now on, with no way to travel there. */
  private settle(x: number, y: number, z: number) { this.target.set(x, y, z); this.was.set(x, y, z); this.trail[0].set(x); this.trail[1].set(y); this.trail[2].set(z); }

  /** Back on foot: carry on from the picture there is, or stand behind the person if that was from inside. */
  private alight(focus: THREE.Vector3) {
    this.driving = false; this.pitch = LEVEL;
    const p = this.camera.position, d = p.distanceTo(focus);
    if (this.drive.view === 'driver' || this.drive.view === 'bonnet' || this.drive.view === 'film') { this.curDist = this.distance; this.settle(focus.x, focus.y + 1.55, focus.z); }
    else { this.curDist = d; const at = this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(d).add(p); this.settle(at.x, at.y, at.z); }
    this.floor = focus.y;
    this.camera.near = 0.2; this.camera.updateProjectionMatrix();
  }

  update(dt: number, input: Input, focus: THREE.Vector3, opts: { moveVel?: THREE.Vector3; /** which way the lead looks: 0 is +z */ facing?: number; /** feet off the ground, in a jump or a fall */ air?: boolean; /** how far down in a crouch, 0 to 1 */ low?: number; /** squared up to somebody: keep both in the picture */ foe?: THREE.Vector3 | null } = {}) {
    if (this.posed()) return;
    if (this.driving) this.alight(focus);
    this.zoom += ((this.focus ? 1 : 0) - this.zoom) * damp(this.focus ? 7 : 9, dt); if (this.zoom < 0.002) this.zoom = 0;
    const slow = lerp(1, Math.min(1, this.camera.fov / 60), this.zoom); // a long lens needs a steady hand
    this.yaw -= input.mouseDX * this.sensitivity * slow;
    this.pitch = clamp(this.pitch - input.mouseDY * this.sensitivity * slow * (this.invertY ? -1 : 1), -1.2, 0.6);
    if (input.wheel) this.distance = clamp(this.distance + input.wheel * 0.6, 2.2, 12);
    // joystick: , . turn the camera, ; / tilt it, both turn keys put it behind the lead, numpad +/- move it in and out
    const turn = input.cameraTurn(), tilt = input.cameraTilt();
    this.turnHeld = turn ? this.turnHeld + dt : 0; this.tiltHeld = tilt ? this.tiltHeld + dt : 0;
    const push = (held: number) => lerp(NUDGE, 1, Math.min(1, held / RAMP)) * this.keySpeed * (this.aim ? 0.45 : 1); // finer while aiming
    this.turning += (turn * TURN * push(this.turnHeld) - this.turning) * damp(16, dt); if (!turn && Math.abs(this.turning) < 0.01) this.turning = 0;
    this.tilting += (tilt * TILT * push(this.tiltHeld) * (this.invertY ? -1 : 1) - this.tilting) * damp(16, dt); if (!tilt && Math.abs(this.tilting) < 0.01) this.tilting = 0;
    this.yaw -= this.turning * dt * slow; this.handsOff = turn || input.mouseDX ? 0 : this.handsOff + dt;
    if (this.tilting) this.pitch = clamp(this.pitch + this.tilting * dt * slow, -1.2, 0.6);
    this.tiltOff = tilt || input.mouseDY ? 0 : this.tiltOff + dt;
    const own = input.arrows && !this.aim && !opts.foe && !this.focus && !this.talk; // nothing else has a claim on the camera
    if (own && input.cameraBehind()) { this.handsOff = 0; this.tiltOff = KEEP_TILT; this.swinging = 0; const k = damp(9, dt); if (opts.facing !== undefined) this.yaw += wrapAngle(opts.facing + Math.PI - this.yaw) * k; this.pitch += (LEVEL - this.pitch) * k; }
    else if (own && this.follow && opts.moveVel) this.swing(dt, opts.moveVel); else this.swinging = 0;
    if (input.arrows) this.distance = clamp(this.distance + ((input.isDown('NumpadAdd') ? 1 : 0) - (input.isDown('NumpadSubtract') ? 1 : 0)) * 4 * dt, 2.2, 12);

    if (this.focus && Math.abs(input.mouseDX) + Math.abs(input.mouseDY) < 6) { // the picture settles on the face
      const e = this.camera.position, dx = this.focus.x - e.x, dy = this.focus.y - e.y, dz = this.focus.z - e.z, k = damp(6, dt); this.yaw += wrapAngle(Math.atan2(-dx, -dz) - this.yaw) * k; this.pitch += (clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.2, 0.6) - this.pitch) * k;
    }
    let height = 1.55, wantDist = this.distance, shoulder = 0.35;
    wantDist = Math.min(wantDist, this.maxDist);
    this.aimBlend += ((this.aim ? 1 : 0) - this.aimBlend) * damp(10, dt);
    wantDist = lerp(wantDist, 1.7, this.aimBlend); shoulder = lerp(shoulder, 0.62, this.aimBlend); height = lerp(height, 1.5, this.aimBlend);
    this.low += ((opts.low ?? 0) - this.low) * damp(8, dt); height -= 0.5 * this.low; this.fight += ((opts.foe ? 1 : 0) - this.fight) * damp(5, dt);
    if (opts.foe) { // from behind the lead's shoulder with the other one beyond it; the mouse still has the last word
      this.apart = lerp(this.apart, Math.hypot(opts.foe.x - focus.x, opts.foe.z - focus.z), damp(6, dt)); this.still = Math.abs(input.mouseDX) + Math.abs(input.mouseDY) > 1 ? 0 : this.still + dt; if (this.still > 0.35) this.yaw += wrapAngle(Math.atan2(focus.x - opts.foe.x, focus.z - opts.foe.z) + 0.42 - this.yaw) * damp(2.6, dt);
    }
    shoulder = lerp(shoulder, 0.5, this.fight); wantDist = lerp(wantDist, Math.min(this.maxDist, 2.5 + this.apart * 0.28), this.fight);
    // The body moves first and the camera follows on a spring: it eases off when they start and settles when they stop. In a jump it
    // keeps the height of the ground they left, and it goes down with a fall. A teleport snaps instead of gliding across the map.
    this.floor = opts.air ? clamp(this.floor, focus.y - JUMP_ROOM, focus.y) : focus.y;
    const [x, y, z] = this.trail, half = lerp(TRAIL, TIGHT, this.aimBlend), up = this.floor + height;
    const now = new THREE.Vector3(focus.x, up, focus.z), mid = this.was.lerp(now, 0.5); // halfway through the frame, so that it trails as far at 30 frames a second as at 144
    if (this.target.distanceTo(now) > 6) this.settle(now.x, now.y, now.z); else this.target.set(x.to(mid.x, half, dt), y.to(mid.y, RISE, dt), z.to(mid.z, half, dt));
    this.was.copy(now);

    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = this.target.clone().addScaledVector(right, shoulder); // over-the-right-shoulder

    // collision: pull in when something is between pivot and camera
    const hit = this.physics.raycast(pivot, dir, wantDist + 0.3, groups(L.CHARACTER, L.WORLD));
    const allowed = hit ? Math.max(0.6, hit.toi - 0.3) : wantDist;
    this.curDist = allowed < this.curDist ? allowed : lerp(this.curDist, allowed, damp(4, dt));

    const pos = pivot.clone().addScaledVector(dir, this.curDist);
    if (this.zoom) pos.lerp(pivot.clone().addScaledVector(right, 0.12).addScaledVector(dir, -0.35), this.zoom); // past the lead's own shoulder
    if (pos.y < this.floorY + 0.3) pos.y = this.floorY + 0.3;
    if (this.jolt > 0) {
      pos.x += (Math.random() - 0.5) * this.jolt; pos.y += (Math.random() - 0.5) * this.jolt;
      this.jolt = Math.max(0, this.jolt - dt * 2);
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(this.zoom ? pos.clone().sub(dir) : pivot);
    let fov = this.baseFov + this.fovKick - 14 * this.aimBlend, quick = 4;
    if (this.zoom) { fov = lerp(fov, this.focus ? portrait(this.focus.distanceTo(pos)) : fov, this.zoom); quick = 8; }
    // a conversation: over the shoulder, unless the player starts to move or look about
    const clear = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), l = d.length(), h = this.physics.raycast(a, d.divideScalar(l || 1), l, groups(L.CHARACTER, L.WORLD | L.VEHICLE)); return h ? h.toi / l : 1; };
    if (this.talk) this.shots.start(this.talk, clear, pos);
    this.talkBlend = clamp(this.talkBlend + (this.talk ? 1.6 : -2.4) * dt, 0, 1);
    if (this.talkBlend > 0) {
      if (this.talk) this.shots.update(dt, this.talk, clear); const k = this.talkBlend * this.talkBlend * (3 - 2 * this.talkBlend), s = this.shots.shot;
      this.camera.position.lerpVectors(pos, s.pos, k); this.camera.lookAt(this.seen.lerpVectors(pivot, s.look, k)); this.camera.fov = lerp(this.rest, s.fov, k); this.camera.updateProjectionMatrix();
      if (this.talk && k > 0.9) { this.yaw = Math.atan2(this.camera.position.x - s.look.x, this.camera.position.z - s.look.z); this.pitch = lerp(this.pitch, -0.1, damp(2, dt)); } // walking off starts from this direction
      return;
    }
    this.shots.stop(); this.rest = this.camera.fov;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = lerp(this.camera.fov, fov, damp(quick, dt)); this.camera.updateProjectionMatrix(); this.rest = this.camera.fov; }
  }

  /** No mouse to look round with: come round behind whoever is running. Nothing pulls when they run straight at the camera, so it stays in front of them. */
  private swing(dt: number, vel: THREE.Vector3) {
    const speed = Math.hypot(vel.x, vel.z), ease = clamp((this.handsOff - HANDS_OFF) / 0.5, 0, 1), on = speed >= 0.4 && ease > 0, off = on ? wrapAngle(Math.atan2(-vel.x, -vel.z) - this.yaw) : 0;
    this.swinging += (Math.sin(off) * SWING * clamp(speed / PACE.jog, 0.35, 1.3) * ease - this.swinging) * damp(on ? 7 : 10, dt); // it gathers speed and eases off, so a change of direction does not jerk the picture
    if (!on && Math.abs(this.swinging) < 0.005) this.swinging = 0; if (!this.handsOff) this.swinging = 0;
    this.yaw += this.swinging * dt;
    if (on && this.tiltOff >= KEEP_TILT) this.pitch += (LEVEL - this.pitch) * damp(0.9, dt);
  }

  /** Horizontal forward/right vectors for camera-relative movement. */
  basis() {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); // forward x up
    return { forward, right };
  }
}
