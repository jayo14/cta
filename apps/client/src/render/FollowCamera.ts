import * as THREE from 'three';
import { Physics, L, groups } from '../physics/Physics';
import { clamp, damp, lerp } from '../core/math';
import type { Input } from '../core/Input';
import { DriveCamera, type Ride } from './DriveCamera';

/** The camera on foot: third person, orbiting, with collision. In a vehicle it hands over to `drive`. */
export class FollowCamera {
  yaw = Math.PI;
  pitch = -0.18;
  distance = 4.2;
  private curDist = 4.2;
  private target = new THREE.Vector3();
  fovKick = 0;
  /** true while the player aims a weapon: tight over-the-shoulder view */
  aim = false;
  private aimBlend = 0;
  private jolt = 0;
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

  /** One frame in a vehicle. `quiet`: E is wanted for something else, so it does not look right. */
  ride(dt: number, input: Input, r: Ride, quiet = false) {
    if (this.posed()) return;
    const d = this.drive; d.sensitivity = this.sensitivity; d.baseFov = this.baseFov; d.invertY = this.invertY;
    if (!this.driving) { this.driving = true; d.start(r); }
    d.update(dt, input, r, quiet);
    this.yaw = d.yaw + Math.PI; this.jolt = d.shake;
  }

  /** Back on foot: carry on from the picture there is, or stand behind the person if that was from inside. */
  private alight(focus: THREE.Vector3) {
    this.driving = false; this.pitch = -0.18;
    const p = this.camera.position, d = p.distanceTo(focus);
    if (this.drive.view === 'driver' || this.drive.view === 'bonnet' || this.drive.view === 'film') { this.curDist = this.distance; this.target.set(focus.x, focus.y + 1.55, focus.z); }
    else { this.curDist = d; this.target.copy(p).addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()), d); }
    this.camera.near = 0.2; this.camera.updateProjectionMatrix();
  }

  update(dt: number, input: Input, focus: THREE.Vector3, opts: { moveVel?: THREE.Vector3 } = {}) {
    if (this.posed()) return;
    if (this.driving) this.alight(focus);
    this.yaw -= input.mouseDX * this.sensitivity;
    this.pitch = clamp(this.pitch - input.mouseDY * this.sensitivity * (this.invertY ? -1 : 1), -1.2, 0.6);
    if (input.wheel) this.distance = clamp(this.distance + input.wheel * 0.6, 2.2, 12);

    let height = 1.55, wantDist = this.distance, shoulder = 0.35;
    wantDist = Math.min(wantDist, this.maxDist);
    this.aimBlend += ((this.aim ? 1 : 0) - this.aimBlend) * damp(10, dt);
    wantDist = lerp(wantDist, 1.7, this.aimBlend); shoulder = lerp(shoulder, 0.62, this.aimBlend); height = lerp(height, 1.5, this.aimBlend);
    // Look ahead: the pivot leads the player a little in the direction they are moving, so the road ahead
    // stays in view (capped at 1.6 m). On foot the pivot follows with light damping, which hides the
    // physics step's jitter; a teleport snaps instead of gliding across the map.
    const desired = new THREE.Vector3(focus.x, focus.y + height, focus.z);
    if (opts.moveVel) {
      const ahead = new THREE.Vector3(opts.moveVel.x, 0, opts.moveVel.z).multiplyScalar(0.22);
      if (ahead.length() > 1.6) ahead.setLength(1.6);
      desired.add(ahead);
    }
    if (this.target.distanceTo(desired) > 6) this.target.copy(desired);
    else this.target.lerp(desired, damp(22, dt));

    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = this.target.clone().addScaledVector(right, shoulder); // over-the-right-shoulder

    // collision: pull in when something is between pivot and camera
    const hit = this.physics.raycast(pivot, dir, wantDist + 0.3, groups(L.CHARACTER, L.WORLD | L.VEHICLE));
    const allowed = hit ? Math.max(0.6, hit.toi - 0.3) : wantDist;
    this.curDist = allowed < this.curDist ? allowed : lerp(this.curDist, allowed, damp(4, dt));

    const pos = pivot.clone().addScaledVector(dir, this.curDist);
    if (pos.y < this.floorY + 0.3) pos.y = this.floorY + 0.3;
    if (this.jolt > 0) {
      pos.x += (Math.random() - 0.5) * this.jolt; pos.y += (Math.random() - 0.5) * this.jolt;
      this.jolt = Math.max(0, this.jolt - dt * 2);
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(pivot);
    const fov = this.baseFov + this.fovKick - 14 * this.aimBlend;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = lerp(this.camera.fov, fov, damp(4, dt)); this.camera.updateProjectionMatrix(); }
  }

  /** Horizontal forward/right vectors for camera-relative movement. */
  basis() {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); // forward x up
    return { forward, right };
  }
}
