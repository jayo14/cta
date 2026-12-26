import * as THREE from 'three';
import { Physics, L, groups } from '../physics/Physics';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { Input } from '../core/Input';

/** Third-person orbit camera with collision, vehicle chase mode and auto-recentre. */
export class FollowCamera {
  yaw = Math.PI;
  pitch = -0.18;
  distance = 4.2;
  private curDist = 4.2;
  private target = new THREE.Vector3();
  private idle = 0;
  fovKick = 0;
  /** true while the player aims a weapon: tight over-the-shoulder view */
  aim = false;
  private aimBlend = 0;
  shake = 0;
  /** Cap on the follow distance (tight rooms) */
  maxDist = Infinity;
  /** Lowest the camera may go (ground level, or an interior floor) */
  floorY = 0;
  mode: 'foot' | 'vehicle' = 'foot';
  sensitivity = 0.0022;
  /** field of view at rest (settings); kicks and aiming are added on top */
  baseFov = 54;
  invertY = false;
  /** Photo mode for scripted visual QA: when set, the camera sits at `pos` looking at `look`. */
  photo: { pos: THREE.Vector3; look: THREE.Vector3; fov?: number } | null = null;

  constructor(public camera: THREE.PerspectiveCamera, private physics: Physics) {}

  update(dt: number, input: Input, focus: THREE.Vector3, opts: { vehicleYaw?: number; vehicleSpeed?: number; vehicleSize?: number; /** which way it is travelling, when that differs from where it points */ vehicleCourse?: number; excludeBody?: any; moveVel?: THREE.Vector3 }) {
    if (this.photo) {
      this.camera.position.copy(this.photo.pos);
      this.camera.lookAt(this.photo.look);
      const f = this.photo.fov ?? 60;
      if (this.camera.fov !== f) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
      return;
    }
    const moved = Math.abs(input.mouseDX) + Math.abs(input.mouseDY) > 0;
    this.yaw -= input.mouseDX * this.sensitivity;
    this.pitch = clamp(this.pitch - input.mouseDY * this.sensitivity * (this.invertY ? -1 : 1), -1.2, 0.6);
    this.idle = moved ? 0 : this.idle + dt;
    if (input.wheel) this.distance = clamp(this.distance + input.wheel * 0.6, 2.2, 12);

    let height = 1.55, wantDist = this.distance, shoulder = 0.35;
    if (this.mode === 'vehicle' && opts.vehicleYaw !== undefined) {
      const size = opts.vehicleSize ?? 4.5;
      wantDist = Math.max(this.distance, size * 1.25 + 1.5);
      height = size * 0.35 + 0.8; shoulder = 0;
      // auto chase: swing behind the vehicle when the player isn't steering the camera
      if (this.idle > 1.0 && Math.abs(opts.vehicleSpeed ?? 0) > 2) {
        // in a slide, look more along the road than along the bonnet, so the angle shows
        const heading = opts.vehicleYaw + wrapAngle((opts.vehicleCourse ?? opts.vehicleYaw) - opts.vehicleYaw) * 0.6;
        const behind = (opts.vehicleSpeed ?? 0) >= 0 ? heading + Math.PI : opts.vehicleYaw;
        this.yaw += wrapAngle(behind - this.yaw) * damp(3, dt);
        this.pitch += (-0.2 - this.pitch) * damp(2, dt);
      }
      wantDist += clamp(Math.abs(opts.vehicleSpeed ?? 0) * 0.05, 0, 2.5);
    }

    wantDist = Math.min(wantDist, this.maxDist);
    this.aimBlend += ((this.aim && this.mode === 'foot' ? 1 : 0) - this.aimBlend) * damp(10, dt);
    wantDist = lerp(wantDist, 1.7, this.aimBlend); shoulder = lerp(shoulder, 0.62, this.aimBlend); height = lerp(height, 1.5, this.aimBlend);
    // Look ahead: the pivot leads the player a little in the direction they are moving, so the road ahead
    // stays in view (capped at 1.6 m). On foot the pivot follows with light damping, which hides the
    // physics step's jitter; a teleport snaps instead of gliding across the map.
    const desired = new THREE.Vector3(focus.x, focus.y + height, focus.z);
    if (this.mode === 'foot' && opts.moveVel) {
      const ahead = new THREE.Vector3(opts.moveVel.x, 0, opts.moveVel.z).multiplyScalar(0.22);
      if (ahead.length() > 1.6) ahead.setLength(1.6);
      desired.add(ahead);
    }
    if (this.mode === 'vehicle') this.target.lerp(desired, damp(14, dt));
    else if (this.target.distanceTo(desired) > 6) this.target.copy(desired);
    else this.target.lerp(desired, damp(22, dt));

    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = this.target.clone().addScaledVector(right, shoulder); // over-the-right-shoulder

    // collision: pull in when something is between pivot and camera
    const hit = this.physics.raycast(pivot, dir, wantDist + 0.3, groups(L.CHARACTER, L.WORLD | L.VEHICLE), opts.excludeBody);
    const allowed = hit ? Math.max(0.6, hit.toi - 0.3) : wantDist;
    this.curDist = allowed < this.curDist ? allowed : lerp(this.curDist, allowed, damp(4, dt));

    const pos = pivot.clone().addScaledVector(dir, this.curDist);
    if (pos.y < this.floorY + 0.3) pos.y = this.floorY + 0.3;
    if (this.shake > 0) {
      pos.x += (Math.random() - 0.5) * this.shake; pos.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 2);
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
