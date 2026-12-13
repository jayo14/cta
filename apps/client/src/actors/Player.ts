import * as THREE from 'three';
import { Humanoid } from './Humanoid';
import { CharacterBody } from './CharacterBody';
import type { Physics } from '../physics/Physics';
import type { Input } from '../core/Input';
import type { FollowCamera } from '../render/FollowCamera';
import type { Vehicle } from '../vehicles/Vehicle';
import { clamp, damp, wrapAngle } from '../core/math';
import { Pistol, pistolMesh } from '../gameplay/Pistol';

export type PlayerState = 'foot' | 'driving' | 'ragdoll' | 'down';

const WALK = 1.7, JOG = 4.0, SPRINT = 7.0;

/** The protagonist: on-foot movement, melee, entering/leaving vehicles, ragdoll. */
export class Player {
  humanoid: Humanoid;
  body: CharacterBody;
  state: PlayerState = 'foot';
  vehicle: Vehicle | null = null;
  health = 100;
  stamina = 1;
  private moveVel = new THREE.Vector3();
  private punchSide = 0;
  private punchTimer = 0;
  private punchHitDone = true;
  private landTimer = 0;
  private wasGrounded = true;
  private ragdollTimer = 0;
  /** Set by Game: called when a punch connects window opens */
  onPunch?: (origin: THREE.Vector3, dir: THREE.Vector3) => void;
  /** Ask the game for a vehicle to enter */
  onUse?: () => void;
  walkToggle = false;
  pistol = new Pistol();
  gun = pistolMesh();
  aiming = false;
  /** Indoors: no drawing the pistol */
  noWeapons = false;
  /** Set by Game: a round was fired */
  onShoot?: () => void;

  constructor(private physics: Physics, spawn: THREE.Vector3) {
    this.humanoid = new Humanoid(physics);
    this.body = new CharacterBody(physics, spawn);
    this.gun.visible = false;
  }

  async init(modelUrl: string, fallbackUrl: string) {
    const ok = await this.humanoid.init(modelUrl, 1.78);
    // The stand-in model gets a fixed skin tone; the user's own protagonist keeps its materials.
    if (!ok) await this.humanoid.init(fallbackUrl, 1.78, undefined, new THREE.Color(0x4a2c1a));
  }

  get position() {
    if (this.state === 'driving' && this.vehicle) return this.vehicle.position;
    if (this.state === 'ragdoll' || this.state === 'down') return this.humanoid.ragdoll.pelvisPosition();
    return this.body.feet.clone();
  }
  get onFoot() { return this.state === 'foot'; }
  get speed() { return this.moveVel.length(); }

  /** Per-frame on-foot control. */
  update(dt: number, input: Input, cam: FollowCamera) {
    const h = this.humanoid;
    if (this.state !== 'foot') this.setAim(false);
    this.pistol.update(dt);
    if (this.state === 'driving') { h.update(dt); return; }
    if (this.state === 'ragdoll' || this.state === 'down') {
      h.update(dt);
      this.ragdollTimer += dt;
      if (this.state === 'ragdoll' && this.ragdollTimer > 2.5 && h.ragdoll.speed() < 0.6) this.getUp();
      return;
    }

    if (input.wasPressed('CapsLock') || input.wasPressed('KeyX')) this.walkToggle = !this.walkToggle;
    const { forward, right } = cam.basis();
    const mx = input.axis('KeyA', 'KeyD'), mz = input.axis('KeyS', 'KeyW');
    const wish = new THREE.Vector3().addScaledVector(forward, mz).addScaledVector(right, mx);
    const moving = wish.lengthSq() > 0.01;
    if (moving) wish.normalize();

    const sprinting = input.isDown('ShiftLeft') && moving && this.stamina > 0.05 && !this.walkToggle;
    this.stamina = clamp(this.stamina + (sprinting ? -0.12 : 0.18) * dt, 0, 1);
    const punching = this.punchTimer > 0;
    this.setAim((input.mouseDown[2] || input.isDown('KeyR')) && this.body.grounded && !punching && !this.noWeapons);
    let speed = !moving ? 0 : this.walkToggle ? WALK : sprinting ? SPRINT : JOG;
    if (punching) speed *= 0.25;
    if (this.aiming) speed = Math.min(speed, WALK * 1.15);

    const target = wish.multiplyScalar(speed);
    const accel = this.body.grounded ? 14 : 2.5;
    this.moveVel.lerp(target, damp(accel, dt));

    // face movement direction (or camera direction while punching)
    if (this.aiming) {
      const want = Math.atan2(forward.x, forward.z);
      h.yaw += wrapAngle(want - h.yaw) * damp(20, dt);
    } else if (moving && !punching) {
      const want = Math.atan2(target.x, target.z);
      h.yaw += wrapAngle(want - h.yaw) * damp(sprinting ? 8 : 12, dt);
    } else if (punching) {
      const want = Math.atan2(forward.x, forward.z);
      h.yaw += wrapAngle(want - h.yaw) * damp(16, dt);
    }

    // jump
    if (input.wasPressed('Space') && this.body.grounded && !punching) {
      this.body.vy = 6.2;
      h.play('Jump_Start', 0.08, { once: true, speed: 1.4 });
    }

    // punch (left mouse or Q)
    if (this.aiming) {
      if (input.mousePressed[0] && this.pistol.fire()) { this.onShoot?.(); cam.shake = Math.max(cam.shake, 0.05); }
      if (input.wasPressed('KeyQ')) this.pistol.startReload();
      h.setUpper(this.pistol.reloading ? 'Pistol_Reload' : 'Pistol_Aim_Neutral', 0.12);
    } else if ((input.mousePressed[0] || input.wasPressed('KeyQ')) && this.body.grounded && this.punchTimer <= 0.15) {
      this.punchSide ^= 1;
      h.play(this.punchSide ? 'Punch_Cross' : 'Punch_Jab', 0.08, { once: true, restart: true, speed: 1.5 });
      this.punchTimer = 0.55; this.punchHitDone = false;
    }
    if (this.punchTimer > 0) {
      this.punchTimer -= dt;
      if (!this.punchHitDone && this.punchTimer < 0.35) {
        this.punchHitDone = true;
        const dir = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
        this.onPunch?.(this.body.feet.clone().add(new THREE.Vector3(0, 1.3, 0)), dir);
      }
    }

    if (input.wasPressed('KeyF')) this.onUse?.();

    this.body.move(this.moveVel.x, this.moveVel.z, dt);
    h.root.position.copy(this.body.feet);

    // animation state
    const grounded = this.body.grounded;
    if (!grounded && this.wasGrounded && this.body.vy < -1) h.play('Jump_Loop', 0.2);
    if (grounded && !this.wasGrounded) { this.landTimer = 0.18; h.play('Jump_Land', 0.05, { once: true, speed: 1.6 }); }
    this.wasGrounded = grounded;
    if (this.landTimer > 0) this.landTimer -= dt;
    const busy = this.punchTimer > 0 || this.landTimer > 0 || (h.currentName === 'Jump_Start' && h.progress < 0.9);
    if (!busy) {
      if (!grounded) h.play('Jump_Loop', 0.25);
      else {
        const v = this.moveVel.length();
        if (v < 0.3) h.play('Idle_Loop', 0.25);
        else if (v < 2.6) h.play('Walk_Loop', 0.25, { speed: v / 1.6 });
        else if (v < 5.2) h.play('Jog_Fwd_Loop', 0.25, { speed: v / 3.9 });
        else h.play('Sprint_Loop', 0.25, { speed: v / 6.8 });
      }
    }
    h.update(dt);
    this.placeGun(cam);
  }

  private setAim(on: boolean) {
    if (on === this.aiming) return;
    this.aiming = on;
    this.gun.visible = on;
    if (!on) this.humanoid.setUpper(null);
  }

  /** Put the gun in the right hand, pointing where the camera aims. */
  private placeGun(cam: FollowCamera) {
    const hand = this.humanoid.map.handR;
    if (!this.aiming || !hand) return;
    this.humanoid.root.updateMatrixWorld(true);
    hand.getWorldPosition(this.gun.position);
    const aim = cam.camera.getWorldDirection(new THREE.Vector3());
    this.gun.lookAt(this.gun.position.clone().add(aim));
  }

  /** World position of the muzzle (for flashes and tracers). */
  muzzle() {
    const m = this.gun.getObjectByName('muzzle')!;
    this.gun.updateMatrixWorld(true);
    return m.getWorldPosition(new THREE.Vector3());
  }

  enterVehicle(v: Vehicle) {
    this.vehicle = v;
    this.state = 'driving';
    v.driver = 'player';
    this.body.setEnabled(false);
    this.moveVel.set(0, 0, 0);
    const h = this.humanoid;
    v.root.add(h.root);
    h.root.position.copy(v.spec.seat);
    h.root.position.y -= 0.55; // seated hips height
    h.yaw = 0; h.root.rotation.set(0, 0, 0);
    this.setAim(false);
    h.play('Driving_Loop', 0.2);
  }

  exitVehicle(scene: THREE.Scene) {
    const v = this.vehicle; if (!v) return;
    const speed = Math.abs(v.speed);
    const exitPos = v.exitWorld();
    v.driver = null;
    v.input = { throttle: 0, brake: 0, steer: 0, handbrake: true };
    scene.add(this.humanoid.root);
    this.vehicle = null;
    this.body.setEnabled(true);
    this.body.teleport(new THREE.Vector3(exitPos.x, Math.max(exitPos.y - 0.4, 0.05), exitPos.z));
    this.humanoid.root.position.copy(this.body.feet);
    this.humanoid.yaw = v.yaw + Math.PI / 2;
    if (speed > 8) {
      // bail out of a moving vehicle: tumble along the road
      this.state = 'foot';
      this.humanoid.update(0);
      this.ragdoll(v.velocity.multiplyScalar(0.85), new THREE.Vector3(0, 120, 0));
      this.health -= Math.min(40, speed * 1.5);
    } else {
      this.state = 'foot';
      this.humanoid.play('Idle_Loop', 0.2);
    }
  }

  ragdoll(velocity: THREE.Vector3, impulse?: THREE.Vector3, at?: THREE.Vector3) {
    if (this.state === 'ragdoll' || this.state === 'down' || this.state === 'driving') return;
    this.humanoid.root.position.copy(this.body.feet);
    this.humanoid.update(0);
    this.body.setEnabled(false);
    this.humanoid.goRagdoll(velocity, impulse, at);
    this.state = this.health <= 0 ? 'down' : 'ragdoll';
    this.ragdollTimer = 0;
  }

  private getUp() {
    const p = this.humanoid.recover();
    this.humanoid.root.position.set(0, 0, 0);
    this.body.setEnabled(true);
    this.body.teleport(new THREE.Vector3(p.x, 0.1, p.z));
    this.humanoid.root.position.copy(this.body.feet);
    this.state = 'foot';
    this.humanoid.play('Crouch_Idle_Loop', 0, { restart: true });
    this.landTimer = 0.6;
  }

  respawn(at: THREE.Vector3, scene: THREE.Scene) {
    if (this.humanoid.ragdoll.active) this.humanoid.recover();
    if (this.vehicle) this.exitVehicle(scene);
    scene.add(this.humanoid.root);
    this.health = 100; this.stamina = 1;
    this.body.setEnabled(true);
    this.body.teleport(at);
    this.humanoid.root.position.copy(at);
    this.state = 'foot';
    this.humanoid.play('Idle_Loop', 0);
  }

  /** Move the player on foot to `at`, facing `yaw`, keeping health. */
  teleport(at: THREE.Vector3, yaw: number) {
    this.body.teleport(at);
    this.humanoid.root.position.copy(at);
    this.humanoid.yaw = yaw;
  }

  takeDamage(n: number) {
    this.health = Math.max(0, this.health - n);
  }
}
