import * as THREE from 'three';
import type { Spec } from '../people/Spec';
import { Humanoid } from './Humanoid';
import { CharacterBody } from './CharacterBody';
import type { Physics } from '../physics/Physics';
import type { Input } from '../core/Input';
import type { FollowCamera } from '../render/FollowCamera';
import type { Vehicle } from '../vehicles/Vehicle';
import { clamp, damp, wrapAngle } from '../core/math';
import { Pistol, pistolMesh } from '../gameplay/Pistol';
import { Inventory, WEAPONS, type WeaponId, type WeaponSpec } from '../gameplay/Inventory';
import { clubMesh, attachToHand, phoneMesh } from '../gameplay/WeaponMeshes';
import type { LeadClip, MoveSet } from '../anim/MoveSets';

export type PlayerState = 'foot' | 'driving' | 'ragdoll' | 'down';

const WALK = 1.4, JOG = 4.0, SPRINT = 7.0;

/** Hold the phone in the fingers with its screen to the face, in the pose the hand is in now. */
function attachPhone(phone: THREE.Object3D, hand: THREE.Bone, head: THREE.Object3D) {
  const wrist = hand.getWorldPosition(new THREE.Vector3()), elbow = hand.parent!.getWorldPosition(new THREE.Vector3());
  const eyes = head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.07, 0.08));
  phone.position.copy(wrist).addScaledVector(wrist.clone().sub(elbow).normalize(), 0.1).add(new THREE.Vector3(0, 0.02, 0));
  phone.lookAt(eyes); phone.updateMatrixWorld(true);
  hand.attach(phone);
}

/** The protagonist: on-foot movement, melee, entering/leaving vehicles, ragdoll. */
export class Player {
  humanoid: Humanoid;
  body: CharacterBody;
  state: PlayerState = 'foot';
  vehicle: Vehicle | null = null;
  health = 100;
  stamina = 1;
  /** how hard the sun beats down, 0 to 1: running tires you sooner and you get your breath back later */
  heat = 0;
  private moveVel = new THREE.Vector3();
  /** how fast and which way they are walking (read only) */
  get pace(): Readonly<THREE.Vector3> { return this.moveVel; }
  private punchSide = 0;
  private punchTimer = 0;
  private punchHitDone = true;
  private landTimer = 0;
  private wasGrounded = true;
  private ragdollTimer = 0;
  /** Set by Game: called when a punch connects window opens */
  onPunch?: (origin: THREE.Vector3, dir: THREE.Vector3, melee: NonNullable<WeaponSpec['melee']>) => boolean;
  /** Ask the game for a vehicle to enter */
  onUse?: () => void;
  walkToggle = false;
  pistol = new Pistol();
  gun = pistolMesh();
  aiming = false;
  /** carried by somebody else: on the back of an okada, or in a passenger seat */
  riding = false;
  /** Aim button held (as opposed to the brief raise when hip-firing) */
  aimHeld = false;
  private hipT = 0;
  inv = new Inventory(['fist', 'club', 'glock'], 'fist');
  /** Weapons carried in the hand when not aiming */
  club = clubMesh();
  heldGun = pistolMesh();
  private attached = false;
  private swingWith: WeaponSpec = WEAPONS.fist;
  private moves?: MoveSet;
  /** the signature move under way: seconds in, which side it slips to, and whether it has connected */
  private sig: { t: number; side: number; hit: boolean } | null = null;
  private stillT = 0;
  private phone = phoneMesh();
  /** Set by Game: a signature move began */
  onSignature?: () => void;
  /** somebody's face to look at while talking */
  facing: THREE.Vector3 | null = null; private ahead_?: THREE.Vector3;
  /** Cutscenes pose the lead themselves */
  scripted = false;
  /** Indoors: no drawing the pistol */
  noWeapons = false;
  /** Set by Game: a round was fired */
  onShoot?: () => void;

  constructor(private physics: Physics, spawn: THREE.Vector3) {
    this.humanoid = new Humanoid(physics);
    this.body = new CharacterBody(physics, spawn);
    this.gun.visible = false;
  }

  async init(looks: Spec, moves?: MoveSet) {
    this.moves = moves;
    if (!(await this.humanoid.dress(looks, moves))) throw new Error('the lead could not be loaded');
    this.attachWeapons();
  }

  get position() {
    if (this.state === 'driving' && this.vehicle) return this.vehicle.position;
    if (this.state === 'ragdoll' || this.state === 'down') return this.humanoid.ragdoll.pelvisPosition();
    return this.body.feet.clone();
  }
  get onFoot() { return this.state === 'foot'; }
  /** in or on a vehicle, at the wheel or not */
  get aboard() { return this.state === 'driving' || !!this.vehicle || this.riding; }
  /** leaning out of a window to shoot, or about to throw something from a vehicle (nothing does either yet) */
  leaning = false;
  /** Is there a dot in the middle of the screen? On foot, yes. In or on a vehicle never, whatever the camera, unless leaning out of it. */
  get takesAim() { return this.aboard ? this.leaning : this.onFoot; }
  /** Mid-sidestep: punches miss. */
  get dodging() { return !!this.sig && this.sig.t < this.moves!.signature.dodge; }
  get speed() { return this.moveVel.length(); }
  /** on-foot velocity (m/s) for the camera's look-ahead */
  get velocity() { return this.moveVel; }

  /** Per-frame on-foot control. */
  update(dt: number, input: Input, cam: FollowCamera) {
    const h = this.humanoid;
    if (this.state !== 'foot') { this.setAim(false); this.syncWeapons(); }
    this.pistol.update(dt);
    if (this.scripted) { h.update(dt); this.showPhone(); return; }
    if (this.state !== 'foot') { this.sig = null; this.phone.visible = false; }
    if (this.state === 'driving') { h.update(dt); return; }
    if (this.state === 'ragdoll' || this.state === 'down') {
      h.update(dt);
      this.ragdollTimer += dt;
      if (this.state === 'ragdoll' && this.ragdollTimer > 2.5 && h.ragdoll.speed() < 0.6) this.getUp();
      return;
    }

    { // the head goes where the camera looks, as far as a neck allows, or to whoever the lead is talking with
      const f = cam.basis().forward, p = this.body.feet; h.gaze.to = this.facing ?? (this.aiming ? null : (this.ahead_ ??= new THREE.Vector3()).set(p.x + f.x * 9, p.y + 1.55 + Math.sin(cam.pitch + 0.1) * 5, p.z + f.z * 9)); }
    if (this.sig) { this.signature(dt, cam); return; }

    if (input.wasPressed('CapsLock') || input.wasPressed('KeyX')) this.walkToggle = !this.walkToggle;
    const { forward, right } = cam.basis();
    const mx = input.axis('KeyA', 'KeyD'), mz = input.axis('KeyS', 'KeyW');
    const wish = new THREE.Vector3().addScaledVector(forward, mz).addScaledVector(right, mx);
    const moving = wish.lengthSq() > 0.01;
    if (moving) wish.normalize();

    const sprinting = input.isDown('ShiftLeft') && moving && this.stamina > 0.05 && !this.walkToggle;
    this.stamina = clamp(this.stamina + (sprinting ? -0.12 * (1 + 0.6 * this.heat) : 0.18 * (1 - 0.4 * this.heat)) * dt, 0, 1);
    const punching = this.punchTimer > 0;
    const spec = this.inv.spec;
    const canGun = !!spec.gun && this.body.grounded && !punching && !this.noWeapons;
    this.aimHeld = canGun && (input.mouseDown[2] || input.isDown('KeyR'));
    if (canGun && input.mousePressed[0] && !this.aiming) this.hipT = 0.9; // hip fire: raise the gun briefly
    this.hipT = Math.max(0, this.hipT - dt);
    this.setAim(canGun && (this.aimHeld || this.hipT > 0));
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
    } else if (this.facing) h.yaw += wrapAngle(Math.atan2(this.facing.x - this.body.feet.x, this.facing.z - this.body.feet.z) - h.yaw) * damp(5, dt); // turn to whoever you are talking with

    // jump
    if (input.wasPressed('Space') && this.body.grounded && !punching) {
      this.body.vy = 6.2;
      h.play('Jump_Start', 0.08, { once: true, speed: 1.4 });
    }

    // punch (left mouse or Q)
    if (this.aiming) {
      if (input.mousePressed[0] && this.pistol.fire()) { this.hipT = Math.max(this.hipT, 0.6); this.onShoot?.(); cam.shake = Math.max(cam.shake, 0.05); }
      if (input.wasPressed('KeyQ')) this.pistol.startReload();
      h.setUpper(this.pistol.reloading ? 'Pistol_Reload' : 'Pistol_Aim_Neutral', 0.12);
    } else if (spec.gun) {
      if (input.wasPressed('KeyQ')) this.pistol.startReload();
    } else if ((input.mousePressed[0] || input.wasPressed('KeyQ')) && this.body.grounded && this.punchTimer <= 0.15 && sprinting && spec.id === 'fist' && this.moves && this.stamina > this.moves.signature.cost && this.moveVel.length() > 3) {
      // the lead's own move, out of a sprint
      this.stamina -= this.moves.signature.cost;
      this.sig = { t: 0, side: mx || (this.punchSide ? 1 : -1), hit: false };
      h.yaw = Math.atan2(this.moveVel.x, this.moveVel.z);
      h.play('Signature', 0.08, { once: true, restart: true });
      this.onSignature?.();
      this.signature(dt, cam);
      return;
    } else if ((input.mousePressed[0] || input.wasPressed('KeyQ')) && this.body.grounded && this.punchTimer <= 0.15) {
      const own = spec.id === 'fist' ? this.moves?.melee : undefined, m = own ? { ...spec.melee!, ...own } : spec.melee!;
      this.punchSide ^= 1;
      const club = spec.id === 'club';
      if (own) h.play(this.punchSide ? 'Melee_A' : 'Melee_B', 0.08, { once: true, restart: true, speed: own.speed });
      else h.play(club || this.punchSide ? 'Punch_Cross' : 'Punch_Jab', 0.08, { once: true, restart: true, speed: club ? 1.15 : 1.5 });
      this.punchTimer = m.swing; this.punchHitDone = false; this.swingWith = { ...spec, melee: m };
    }
    if (this.punchTimer > 0) {
      this.punchTimer -= dt;
      if (!this.punchHitDone && this.punchTimer < this.swingWith.melee!.swing * 0.62) {
        this.punchHitDone = true;
        const dir = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
        this.onPunch?.(this.body.feet.clone().add(new THREE.Vector3(0, 1.3, 0)), dir, this.swingWith.melee!);
      }
    }

    if (input.wasPressed('KeyF')) this.onUse?.();
    if (!this.onFoot) return; // sitting in a vehicle now: leave the seat and the pose alone

    this.body.move(this.moveVel.x, this.moveVel.z, dt);
    h.root.position.copy(this.body.feet);

    // animation state
    const grounded = this.body.grounded;
    if (!grounded && this.wasGrounded && this.body.vy < -1) h.play('Jump_Loop', 0.2);
    if (grounded && !this.wasGrounded) { this.landTimer = 0.18; h.play('Jump_Land', 0.05, { once: true, speed: 1.6 }); }
    this.wasGrounded = grounded;
    if (this.landTimer > 0) this.landTimer -= dt;
    const busy = this.punchTimer > 0 || this.landTimer > 0 || (h.currentName === 'Jump_Start' && h.progress < 0.9);
    if (busy || !grounded) this.stillT = 0;
    if (!busy) {
      if (!grounded) h.play('Jump_Loop', 0.25);
      else {
        const v = this.moveVel.length();
        // each lead's clips cover their own ground: play them at the rate that keeps the feet from sliding
        const pace = h.pace ?? { walk: 1.6, jog: 3.9, sprint: 6.8 }, rate = (at: number) => ({ speed: clamp(v / (at || 1), 0.6, 1.7) });
        if (v < 0.3) this.idle(dt);
        else if (v < 2.6) h.play('Walk_Loop', 0.25, rate(pace.walk));
        else if (v < 5.2) h.play('Jog_Fwd_Loop', 0.25, rate(pace.jog));
        else h.play('Sprint_Loop', 0.25, rate(pace.sprint));
        if (v >= 0.3) this.stillT = 0;
      }
    }
    h.update(dt);
    this.showPhone();
    this.syncWeapons();
    this.placeGun(cam);
  }

  /** Standing about: every so often the lead does something of their own (not with a weapon in hand). */
  private idle(dt: number) {
    const h = this.humanoid;
    if (h.currentName.startsWith('Fidget') && h.progress < 0.98) return;
    h.play('Idle_Loop', 0.25);
    this.stillT += dt;
    if (!this.moves || this.aiming || this.inv.current !== 'fist' || this.stillT < 7) return;
    this.stillT = -Math.random() * 5;
    const f: LeadClip = Math.random() < 0.5 ? 'Fidget_A' : 'Fidget_B';
    h.play(f, 0.2, { once: true, restart: true });
  }

  private showPhone() {
    const p = this.moves?.phone, h = this.humanoid, t = h.current?.time ?? 0;
    this.phone.visible = !!p && h.currentName === p.clip && t > p.from && t < p.to;
  }

  private signature(dt: number, cam: FollowCamera) {
    const h = this.humanoid, s = this.sig!, m = this.moves!.signature;
    s.t += dt;
    const leg = m.path.find((p) => s.t < p.t) ?? m.path[m.path.length - 1], ahead = s.hit ? Math.min(leg.ahead, 1.2) : leg.ahead;
    const f = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw)), right = new THREE.Vector3(-f.z, 0, f.x);
    this.moveVel.lerp(f.clone().multiplyScalar(ahead).addScaledVector(right, leg.aside * s.side), damp(22, dt));
    if (!s.hit && s.t > m.hit[0] && s.t < m.hit[1] && this.onPunch?.(this.body.feet.clone().add(new THREE.Vector3(0, 1.2, 0)), f, { reach: m.reach, damage: m.damage, force: m.force, swing: m.duration, knock: true })) {
      s.hit = true; cam.shake = Math.max(cam.shake, 0.08);
    }
    this.body.move(this.moveVel.x, this.moveVel.z, dt);
    h.root.position.copy(this.body.feet);
    this.wasGrounded = this.body.grounded;
    h.update(dt);
    this.syncWeapons();
    if (s.t >= m.duration) this.sig = null;
  }

  /** Glue the club and holstered pistol to the right hand in the idle pose, so they swing with the animation. */
  private attachWeapons() {
    const h = this.humanoid, hand = h.map.handR;
    if (!h.ready || !hand || this.attached) return;
    this.attached = true;
    h.root.rotation.y = 0; h.yaw = 0;
    h.play('Idle_Loop', 0, { restart: true }); h.mixer.update(0);
    h.root.updateMatrixWorld(true);
    attachToHand(this.club, hand, new THREE.Vector3(0, -0.9, 0.45), new THREE.Vector3(0, -0.04, 0.02));
    attachToHand(this.heldGun, hand, new THREE.Vector3(0, -0.75, 0.66), new THREE.Vector3(0, -0.03, 0.03));
    this.phone.visible = false;
    if (this.moves?.phone) {
      const p = this.moves.phone;
      h.play(p.clip, 0, { restart: true }); h.mixer.setTime((p.from + p.to) / 2); h.root.updateMatrixWorld(true);
      attachPhone(this.phone, hand, h.map.head!);
      h.mixer.setTime(0); h.play('Idle_Loop', 0, { restart: true });
    }
    this.syncWeapons();
  }

  /** Switch weapon; returns true if the weapon in hand changed. */
  equip(id: WeaponId) {
    if (!this.inv.select(id)) return false;
    if (!this.inv.spec.gun) { this.setAim(false); this.hipT = 0; }
    this.syncWeapons();
    return true;
  }

  private syncWeapons() {
    const foot = this.state === 'foot', w = this.inv.current;
    this.club.visible = foot && w === 'club';
    this.heldGun.visible = foot && w === 'glock' && !this.aiming;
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
    this.setAim(false);
    v.sit(h, -1, 0.2);
  }

  exitVehicle(scene: THREE.Scene) {
    const v = this.vehicle; if (!v) return;
    const speed = Math.abs(v.speed);
    const exitPos = v.exitWorld();
    v.driver = null;
    v.input = { throttle: 0, brake: 0, steer: 0, handbrake: true };
    this.humanoid.unseat(); scene.add(this.humanoid.root);
    this.vehicle = null; this.leaning = false;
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
