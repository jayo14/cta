import * as THREE from 'three';
import type { Spec } from '../people/Spec';
import { Humanoid } from './Humanoid';
import { CharacterBody } from './CharacterBody';
import type { Physics } from '../physics/Physics';
import type { Input } from '../core/Input';
import type { FollowCamera } from '../render/FollowCamera';
import type { Vehicle } from '../vehicles/Vehicle';
import { clamp, damp, wrapAngle } from '../core/math';
import { L, groups } from '../physics/Physics';
import type { ClipName } from '../anim/AnimLibrary';
import { feel, type Obstacle } from './Obstacle';
import { PACE, Stride } from './Stride';
import { BUFFER, mayJump } from './JumpWindow';
import { leanFor } from '../anim/Stance';
import { Pistol, pistolMesh } from '../gameplay/Pistol';
import { Inventory, WEAPONS, type WeaponId, type WeaponSpec } from '../gameplay/Inventory';
import { clubMesh, attachToHand, phoneMesh } from '../gameplay/WeaponMeshes';
import type { LeadClip, MoveSet } from '../anim/MoveSets';

export type PlayerState = 'foot' | 'driving' | 'ragdoll' | 'down';

/** Take-off speeds of a standing and a running jump (m/s), and falls (m): from here on the knees give, it hurts, it knocks you flat. */
const HOP = 5.2, LEAP = 5.6, HEAVY = 1.7, HURTS = 3.4, FLAT = 6.5;
const GROUND = groups(L.CHARACTER, L.WORLD | L.VEHICLE | L.PROP);

const soft = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** Somebody to square up to. */
export interface Foe { position: THREE.Vector3; upright: boolean }
/** One thing the whole body does for a moment: a blow, a dodge, a roll, over a wall, up from the ground. */
interface Act {
  name: 'strike' | 'dodge' | 'roll' | 'climb' | 'getup' | 'hurt' | 'greet' | 'other';
  t: number; dur: number;
  /** from here on (s) the keys may cut it short */
  free: number;
  /** the way of the feet from 0 to 1; or a velocity (ahead, to the left; m/s) */
  path?: (u: number) => THREE.Vector3; drive?: (t: number) => [number, number];
  /** 1: feet planted */
  planted?: number;
  /** a blow: when it lands (s) and what it does */
  hitAt?: number; blow?: NonNullable<WeaponSpec['melee']>;
  /** nothing touches them until then (s) */
  safe?: number;
  each?: (t: number, dt: number) => void; end?: () => void;
}

/** Hold the phone in the fingers with its screen to the face, in the pose the hand is in now. */
function attachPhone(phone: THREE.Object3D, hand: THREE.Bone, head: THREE.Object3D) {
  const wrist = hand.getWorldPosition(new THREE.Vector3()), elbow = hand.parent!.getWorldPosition(new THREE.Vector3());
  const eyes = head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.07, 0.08));
  phone.position.copy(wrist).addScaledVector(wrist.clone().sub(elbow).normalize(), 0.1).add(new THREE.Vector3(0, 0.02, 0));
  phone.lookAt(eyes); phone.updateMatrixWorld(true);
  hand.attach(phone);
}
/** fastest roll out of a moving vehicle (m/s) */
const ROLL_MOST = 13;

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
  readonly stride = new Stride();
  /** how fast and which way they are moving on foot (read only) */
  get pace(): Readonly<THREE.Vector3> { return this.stride.vel; }
  private act: Act | null = null; private queued: 'light' | 'heavy' | null = null;
  private combo = 0; private comboT = 0; private spaceT = -1; private airT = 0; private top = 0; private viewY = 0;
  /** crouching, and how far down they are (0 to 1) */
  crouched = false; private low = 0;
  /** squared up to somebody, with the right mouse button held */
  foe: Foe | null = null;
  /** both arms up in front of the face */
  guarding = false;
  private wasGrounded = true;
  private ragdollTimer = 0;
  /** Set by Game: who is there to square up to in the middle of the picture */
  findFoe?: () => Foe | null;
  /** Set by Game: walked or ran into somebody */
  onBump?: (who: CharacterBody, speed: number) => void;
  /** Set by Game: a sound of the body: feet leaving or meeting the ground (how hard, 0 to 1), a roll, a hand on a wall */
  onBody?: (what: 'jump' | 'land' | 'roll' | 'grab', force: number) => void;
  /** Set by Game: called when a punch connects window opens */
  onPunch?: (origin: THREE.Vector3, dir: THREE.Vector3, melee: NonNullable<WeaponSpec['melee']>) => boolean;
  /** Ask the game for a vehicle to enter. False when there is none: the key is then free for something else, which matters where Enter does both (arrow keys) */
  onUse?: () => boolean | void;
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
  get dodging() { return (!!this.sig && this.sig.t < this.moves!.signature.dodge) || (!!this.act?.safe && this.act.t < this.act.safe); }
  get speed() { return this.stride.speed; }
  /** on-foot velocity (m/s) for the camera's look-ahead */
  get velocity() { return this.stride.vel; }
  /** how far down in a crouch, for the camera */
  get lowered() { return this.low; }
  /** what the body is busy with, if anything */
  get busy() { return this.act?.name ?? (this.sig ? 'strike' : null); }

  /** Somewhere the lead goes on their own feet (a car door): any key of movement calls it off. */
  errand: { to: () => { at: THREE.Vector3; yaw: number; left: number }; arrive: () => void; cancel: () => void; t: number } | null = null;
  /** last touches to the pose, after the clips */
  posed: ((dt: number) => void) | null = null;
  /** One step of life on foot. */
  update(dt: number, input: Input, cam: FollowCamera) {
    const h = this.humanoid, st = this.stride;
    if (this.state !== 'foot') { this.setAim(false); this.syncWeapons(); }
    this.pistol.update(dt);
    if (this.scripted) { this.act = null; h.grounded = false; h.update(dt); this.showPhone(); return; }
    if (this.state !== 'foot') { this.sig = null; this.act = null; this.foe = null; this.guarding = false; this.phone.visible = false; }
    if (this.state !== 'foot') this.errand = null;
    if (this.state === 'driving') { h.grounded = false; h.update(dt); this.posed?.(dt); return; }
    if (this.state === 'ragdoll' || this.state === 'down') {
      h.update(dt);
      this.ragdollTimer += dt;
      if (this.state === 'ragdoll' && this.ragdollTimer > 1.4 && (h.ragdoll.speed() < 0.6 || this.ragdollTimer > 5)) this.getUp();
      return;
    }
    if (Math.abs(wrapAngle(h.yaw - st.yaw)) > 0.001) st.stop(h.yaw); // somebody turned the lead from outside

    const { forward, right } = cam.basis(), mx = input.moveX(), mz = input.moveZ(), wish = new THREE.Vector3().addScaledVector(forward, mz).addScaledVector(right, mx); let moving = wish.lengthSq() > 0.01; if (moving) wish.normalize();
    let going = 0, facing: number | undefined; if (this.errand) { const e = this.errand; e.t += dt; if ((moving && e.t > 0.3) || e.t > 7 || input.jumpPressed()) { this.errand = null; e.cancel(); } else { const { at, yaw, left } = e.to(); wish.set(at.x - this.body.feet.x, 0, at.z - this.body.feet.z); const d = wish.length(); if (left < 0.12 || (left < 0.45 && this.stride.speed < 0.25 && e.t > 0.5)) { this.errand = null; this.stride.stop(this.stride.yaw); e.arrive(); if (this.act) { this.perform(dt, cam); return; } wish.set(0, 0, 0); moving = false; } else { wish.divideScalar(d || 1); moving = true; going = clamp(left * 3.2, 0.7, left > 2.6 ? 4 : 2.4); if (left < 0.5) facing = yaw; } } }
    { // the head goes where the camera looks, as far as a neck allows, or to whoever the lead is dealing with
      const p = this.body.feet; h.gaze.to = this.foe ? (this.ahead_ ??= new THREE.Vector3()).copy(this.foe.position).setY(this.foe.position.y + 1.5) : this.facing ?? (this.aiming ? null : (this.ahead_ ??= new THREE.Vector3()).set(p.x + forward.x * 9, p.y + 1.55 + Math.sin(cam.pitch + 0.1) * 5, p.z + forward.z * 9)); }
    if (this.sig) { this.signature(dt, cam); return; }
    if (input.wasPressed('CapsLock') || input.wasPressed('KeyX')) this.walkToggle = !this.walkToggle;

    const spec = this.inv.spec, blow = input.attackPressed() || (!spec.gun && input.qPressed()), heavy = !spec.gun && input.qPressed();
    if (this.act) {
      if (blow && !this.aiming && this.act.name === 'strike') this.queued = heavy ? 'heavy' : 'light'; // pressed a little early: it follows
      const cut = this.act.t >= this.act.free && (this.queued || (moving && this.act.name !== 'getup') || input.jumpPressed()); if (!cut) { this.perform(dt, cam); return; } this.finish();
    }

    // ---- squaring up, crouching, aiming
    const ground = this.body.grounded; this.counter = Math.max(0, this.counter - dt); const canGun = !!spec.gun && ground && !this.noWeapons; this.comboT -= dt;
    if (!spec.gun && input.guardDown() && ground && !this.crouched) { if (!this.foe?.upright || this.foe.position.distanceTo(this.body.feet) > 9) this.foe = this.findFoe?.() ?? null; } else this.foe = null;
    if (input.crouchPressed() && ground) { if (this.stride.speed > 5 && !this.foe) { this.roll(); this.perform(dt, cam); return; } if (this.crouched) this.crouched = !this.body.crouch(false); else this.crouched = this.body.crouch(true); }
    this.low += ((this.crouched ? 1 : 0) - this.low) * damp(11, dt);
    this.aimHeld = canGun && input.aimDown();
    if (canGun && input.attackPressed() && !this.aiming) this.hipT = 0.9; // hip fire: raise the gun briefly
    this.hipT = Math.max(0, this.hipT - dt);
    this.setAim(canGun && (this.aimHeld || this.hipT > 0));

    // ---- how fast, and which way
    const slow = this.walkToggle || input.strolling, run = input.sprintDown() && moving && this.stamina > 0.05 && !this.walkToggle, sprinting = run && !this.crouched && !this.aiming && !this.foe && !this.guarding;
    this.stamina = clamp(this.stamina + (sprinting ? -0.12 * (1 + 0.6 * this.heat) : 0.18 * (1 - 0.4 * this.heat)) * dt, 0, 1);
    let speed = this.crouched ? (run ? PACE.sneak : PACE.crouch) : slow && !sprinting ? PACE.walk : sprinting ? PACE.sprint : PACE.jog; if (going) speed = going; if (this.aiming || this.guarding) speed = Math.min(speed, 1.6); else if (this.foe) speed = run ? 3.2 : 2;
    const at = this.foe?.position, face = this.aiming ? Math.atan2(forward.x, forward.z) : at ? Math.atan2(at.x - this.body.feet.x, at.z - this.body.feet.z) : facing;
    st.update(dt, { x: wish.x, z: wish.z, speed, face, grounded: ground });
    if (!moving && face === undefined && this.facing && ground) { const turn = wrapAngle(Math.atan2(this.facing.x - this.body.feet.x, this.facing.z - this.body.feet.z) - st.yaw); st.stop(st.yaw + turn * damp(5, dt)); } // turn to whoever you are talking with
    h.yaw = st.yaw;

    // ---- hands
    if (this.aiming) {
      if (input.attackPressed() && this.pistol.fire()) { this.hipT = Math.max(this.hipT, 0.6); this.onShoot?.(); cam.shake = Math.max(cam.shake, 0.05); }
      if (input.qPressed()) this.pistol.startReload();
      h.setUpper(this.pistol.reloading ? 'Pistol_Reload' : 'Pistol_Aim_Neutral', 0.12);
    } else if (spec.gun) { if (input.qPressed()) this.pistol.startReload(); }
    else if ((blow || this.queued) && ground && !this.crouched && !this.guarding) {
      const kind = this.queued ?? (heavy ? 'heavy' : 'light'); this.queued = null;
      if (sprinting && spec.id === 'fist' && this.moves && this.stamina > this.moves.signature.cost && st.speed > 3) { // the lead's own move, out of a sprint
        this.stamina -= this.moves.signature.cost; this.sig = { t: 0, side: mx || (this.combo & 1 ? 1 : -1), hit: false }; st.stop(Math.atan2(st.vel.x, st.vel.z)); h.yaw = st.yaw;
        h.play('Signature', 0.08, { once: true, restart: true }); this.onSignature?.(); this.signature(dt, cam); return;
      }
      this.strike(kind, forward); this.perform(dt, cam); return;
    }

    // ---- Space: over what is in front, or up; with somebody squared up to, out of the way (tap) or behind the arms (hold)
    if (input.jumpPressed()) this.spaceT = 0; else if (this.spaceT >= 0) this.spaceT += dt; const held = this.spaceT >= 0 && input.jumpDown();
    if (this.foe) {
      this.guarding = held && this.spaceT > 0.17; if (this.guarding) h.setUpper('Guard', 0.1); else if (h.upperName === 'Guard') h.setUpper(null, 0.12);
      if (this.spaceT >= 0 && !held) { if (this.spaceT <= 0.17 && this.stamina > 0.12) { this.dodge(wish, moving); this.perform(dt, cam); this.spaceT = -1; return; } this.spaceT = -1; }
    } else {
      if (this.guarding || h.upperName === 'Guard') { this.guarding = false; h.setUpper(null, 0.12); }
      if (mayJump(this.spaceT, this.airT, this.body.vy) && !this.aiming) {
        this.spaceT = -1; const way = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw)), o = this.noWeapons ? null : feel(this.physics, this.body.feet, way, 0.75 + st.speed * 0.17);
        if (this.crouched) this.crouched = !this.body.crouch(false); else if (o) { this.over(o); this.perform(dt, cam); return; }
        else { const leap = st.speed > 2.2; h.stance.anticipate(leap); this.body.vy = leap ? LEAP : HOP; h.play(leap ? 'Jump_Run' : 'Jump_Start', 0.07, { once: true, restart: true, speed: leap ? 1.1 : 1.5 }); this.onBody?.('jump', 0.4); }
      } else if (this.spaceT > BUFFER) this.spaceT = -1;
    }

    if (input.usePressed() && this.onUse?.()) { input.consume('KeyF'); input.consume('Enter'); input.consume('NumpadEnter'); }
    if (!this.onFoot) return; // sitting in a vehicle now: leave the seat and the pose alone
    if (this.act) { this.perform(dt, cam); return; }

    this.body.move(st.vel.x, st.vel.z, dt); this.settle(dt);
    if (this.state !== 'foot' || this.act) { if (this.act) this.perform(0, cam); return; }
    this.legs(dt); h.update(dt); this.showPhone(); this.syncWeapons(); this.placeGun(cam);
  }

  /** After a move: bumps, falls and landings, and the smooth height of the figure on steps and kerbs. */
  private settle(dt: number) {
    const h = this.humanoid, b = this.body, on = b.grounded; if (b.bump) { this.onBump?.(b.bump.who, b.bump.speed); b.bump = null; }
    if (on && !this.wasGrounded) {
      const drop = this.top - b.feet.y, v = this.stride.speed; this.onBody?.('land', clamp(drop / 3, 0.15, 1));
      if (drop > HURTS) this.takeDamage((drop - HURTS) * 14); if (drop > FLAT || this.health <= 0) { this.ragdoll(this.stride.vel.clone(), new THREE.Vector3(0, -30, 0)); this.wasGrounded = true; return; }
      if (drop > HEAVY && v > 2) this.roll(); else if (drop > HEAVY) { h.play('Land_Hard', 0.07, { once: true, restart: true, speed: 1.7 }); this.begin({ name: 'other', dur: 0.46, free: 0.3, planted: 0 }); } else h.stance.land(drop);
    }
    if (on) { this.top = b.feet.y; this.airT = 0; } else { this.top = Math.max(this.top, b.feet.y); this.airT += dt; } this.wasGrounded = on;
    const y = b.feet.y; this.viewY = Math.abs(y - this.viewY) > 0.6 || !on ? y : this.viewY + (y - this.viewY) * damp(17, dt); h.root.position.set(b.feet.x, this.viewY, b.feet.z);
  }

  /** What the legs show: standing, any gait, or the air. */
  private legs(dt: number) {
    const h = this.humanoid, st = this.stride, on = this.body.grounded, v = st.speed; h.grounded = true; h.planted = on ? 1 : 0; h.stance.ground = this.groundAt;
    const lean = on ? leanFor(st.push, st.spin * v, v, 1, { pitch: clamp(st.push * 0.0105, -0.13, 0.12), roll: clamp(-st.spin * v * 0.0105, -0.21, 0.21) }) : { pitch: 0, roll: 0 }; h.stance.pitch = lean.pitch; h.stance.roll = lean.roll;
    if (!on) { this.stillT = 0; if (this.airT > 0.12 && !(/^Jump_(Start|Run)/.test(h.currentName) && h.progress < 0.85)) h.play('Jump_Loop', 0.25); return; }
    h.gait.set.idle = this.foe ? 'Fight_Idle' : 'Idle_Loop';
    if (v < 0.12 && !this.foe && !this.aiming && !this.crouched) { this.idle(dt); return; } this.stillT = 0;
    h.move({ ahead: st.ahead, left: st.left, crouch: this.low, strafe: this.aiming || !!this.foe || !!this.errand }, /^Jump/.test(h.currentName) ? 0.12 : 0.2);
  }
  private groundAt = (x: number, y: number, z: number) => { const g = this.physics.touch({ x, y: y + 0.55, z }, { x: 0, y: -1, z: 0 }, 1.1, GROUND); return g ? { y: y + 0.55 - g.toi, n: new THREE.Vector3(g.normal.x, g.normal.y, g.normal.z) } : null; };

  // ---------------------------------------------------------------- acts
  private begin(a: Omit<Act, 't'>) { if (this.guarding || this.humanoid.upperName === 'Guard') { this.guarding = false; this.humanoid.setUpper(null, 0.1); } this.act = { t: 0, ...a }; this.stillT = 0; }
  private finish() { const a = this.act; this.act = null; a?.end?.(); }
  private perform(dt: number, cam: FollowCamera) {
    const a = this.act!, h = this.humanoid, st = this.stride; a.t += dt; a.each?.(a.t, dt);
    if (a.path) { const p = a.path(clamp(a.t / a.dur, 0, 1)); this.body.teleport(p); this.top = this.viewY = p.y; this.wasGrounded = true; h.root.position.copy(p); }
    else { const [f, l] = a.drive?.(a.t) ?? [0, 0], s = Math.sin(st.yaw), c = Math.cos(st.yaw); st.vel.lerp(new THREE.Vector3(s * f + c * l, 0, c * f - s * l), dt ? damp(24, dt) : 0); if (dt) { this.body.move(st.vel.x, st.vel.z, dt); this.settle(dt); if (this.act !== a || this.state !== 'foot') return; } }
    if (a.blow && a.t >= a.hitAt!) { const b = a.blow; a.blow = undefined; const dir = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw)); if (this.onPunch?.(this.body.feet.clone().add(new THREE.Vector3(0, 1.3, 0)), dir, b)) cam.shake = Math.max(cam.shake, 0.045 * b.force); }
    h.yaw = st.yaw; h.grounded = true; h.planted = a.planted ?? 1; h.stance.ground = a.planted === 0 ? null : this.groundAt; h.stance.pitch = h.stance.roll = 0;
    h.update(dt); this.posed?.(dt); this.showPhone(); this.syncWeapons(); this.placeGun(cam); if (a.t >= a.dur) this.finish();
  }

  /** A blow. Quick ones follow each other in threes; a heavy one takes longer and hits harder. The lead steps in to whoever is within a stride. */
  private strike(kind: 'light' | 'heavy', ahead: THREE.Vector3) {
    const h = this.humanoid, st = this.stride, spec = this.inv.spec, club = spec.id === 'club', her = this.moves?.id === 'amaka'; if (this.comboT <= 0) this.combo = 0;
    const own = club ? undefined : this.moves?.melee, m = { ...spec.melee!, ...own }, third = this.combo % 3 === 2, foe = this.foe ?? this.findFoe?.() ?? null, near = foe && foe.position.distanceTo(this.body.feet) < 2.7 ? foe : null;
    const to = near ? Math.atan2(near.position.x - this.body.feet.x, near.position.z - this.body.feet.z) : Math.atan2(ahead.x, ahead.z); st.stop(to); h.yaw = to;
    let clip: ClipName, dur = m.swing, hit = 0.42, rate = own?.speed ?? 1, power = 1; const kick = kind === 'heavy';
    if (club) { clip = kick || this.combo & 1 ? 'Club_B' : 'Club_A'; dur = kick ? 0.85 : 0.62; rate = kick ? 1 : 1.25; hit = 0.45; power = kick ? 1.5 : 1; }
    else if (kick) { clip = her ? 'Kick_Side' : 'Kick_Front'; dur = 0.78; rate = 1.65; hit = 0.40; power = 1.7; }
    else if (third) { clip = 'Fight_Hook'; dur = 0.5; rate = 1; hit = 0.36; power = 1.35; }
    else clip = this.combo & 1 ? 'Melee_B' : 'Melee_A';
    h.play(clip, 0.07, { once: true, restart: true, speed: rate }); this.combo++; this.comboT = dur + 0.55; const reach = club ? 1.2 : 0.92;
    if (this.counter > 0) { power *= 1.6; this.counter = 0; }
    const gap = near ? Math.max(0, near.position.distanceTo(this.body.feet) - reach) : 0, step = near ? Math.min(5, gap / (dur * hit)) : kick ? 0.9 : 0.6; if (kick) this.stamina = Math.max(0, this.stamina - 0.08);
    this.begin({ name: 'strike', dur, free: dur * 0.74, hitAt: dur * hit, drive: (t) => [t < dur * hit ? step : 0, 0], blow: { ...m, reach: kick ? m.reach + 0.25 : m.reach, damage: [m.damage[0] * power, m.damage[1] * power], force: m.force * (kick ? 1.6 : third ? 1.25 : 1) } });
  }
  private dodge(wish: THREE.Vector3, moving: boolean) {
    const st = this.stride, f = moving ? wish.x * Math.sin(st.yaw) + wish.z * Math.cos(st.yaw) : -1, l = moving ? wish.x * Math.cos(st.yaw) - wish.z * Math.sin(st.yaw) : 0; this.stamina -= 0.1;
    this.humanoid.play(Math.abs(l) > Math.abs(f) ? (l > 0 ? 'Dodge_L' : 'Dodge_R') : 'Dodge_B', 0.06, { once: true, restart: true, speed: 1.75 }); const v = Math.abs(l) > Math.abs(f) || f < 0 ? 4.4 : 3.2;
    this.begin({ name: 'dodge', dur: 0.54, free: 0.4, safe: 0.36, planted: 0, drive: (t) => (t < 0.3 ? [f * v, l * v] : [0, 0]) });
  }
  /** Head over heels: out of a long fall, or low out of a sprint. */
  private roll(v = Math.max(4.2, Math.min(6.2, this.stride.speed)), /** how much of the speed it takes off */ slows = 0.45) {
    this.humanoid.play('Roll', 0.06, { once: true, restart: true, speed: 1.55 }); this.body.crouch(true); this.onBody?.('roll', 0.6); const dur = this.humanoid.current ? this.humanoid.current.getClip().duration / 1.55 : 0.7;
    this.begin({ name: 'roll', dur, free: dur * 0.8, planted: 0, safe: dur * 0.6, drive: (t) => [v * (1 - slows * (t / dur)), 0], end: () => { if (!this.crouched) this.crouched = !this.body.crouch(false); } });
  }
  /** Over a wall with a hand on it, across a bonnet, or up onto something. */
  private over(o: Obstacle) {
    const h = this.humanoid, st = this.stride, v = Math.max(st.speed, 2.4), from = this.body.feet.clone(), way = new THREE.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw)); st.stop(o.yaw); h.yaw = o.yaw; this.onBody?.('grab', 0.4);
    if (o.kind !== 'up') {
      const far = o.land.clone().sub(from).setY(0).length(), slide = o.kind === 'slide', dur = clamp(far / Math.max(v, 3.4), slide ? 0.62 : 0.5, slide ? 1.0 : 0.72), clip = slide ? 'Bonnet' : 'Vault', len = slide ? 0.85 : 0.6, top = slide ? o.high - 0.16 : o.high * 0.72, near = clamp((o.gap + 0.1) / far, 0.15, 0.6);
      h.play(clip, 0.08, { once: true, restart: true, speed: len / dur });
      this.begin({ name: 'climb', dur, free: 9, planted: 0, path: (u) => { const p = from.clone().lerp(o.land, u), rise = slide ? soft(u / near) * soft((1 - u) / 0.2) : Math.sin(Math.PI * clamp(u < near ? (u / near) * 0.5 : 0.5 + ((u - near) / (1 - near)) * 0.5, 0, 1)); p.y = from.y + (o.land.y - from.y) * u + rise * Math.max(0.12, top); return p; }, end: () => { st.carry(way.x * v * 0.85, way.z * v * 0.85); h.stance.dip(0.09); this.onBody?.('land', 0.25); } });
    } else {
      const ledge = o.high > 1.45, clip = ledge ? 'Climb_Ledge' : 'Climb_1m', rate = ledge ? 1.9 : 1.05, dur = (h.clip(clip)?.duration ?? 1) / rate * (ledge ? 0.78 : 1), way2 = h.travel.get(clip); h.play(clip, 0.1, { once: true, restart: true, speed: rate });
      const start = o.edge.clone().addScaledVector(way, -0.36).setY(from.y);
      this.begin({ name: 'climb', dur, free: 9, planted: 0, path: (u) => { const [up, on] = way2?.(u * (ledge ? 0.78 : 1)) ?? [u, u], p = start.clone().lerp(o.land, Math.min(1, on * 1.02)); p.y = from.y + o.high * Math.min(1, up * 1.02); if (u < 0.15) p.lerp(from.clone().setY(p.y), 1 - u / 0.15); return p; }, end: () => { this.body.teleport(o.land.clone().add(new THREE.Vector3(0, 0.02, 0))); st.stop(o.yaw); h.move({ ahead: 0, left: 0 }, 0.22); } });
    }
  }
  /** Slipped a blow just in time: the next one the lead lands is worth more. */
  counter = 0;
  /** A blow taken: a short stagger, away from it. */
  hurt(from: THREE.Vector3, hard: number) {
    if (this.state !== 'foot' || this.act?.path || this.act?.name === 'getup') return; const st = this.stride, dx = this.body.feet.x - from.x, dz = this.body.feet.z - from.z, d = Math.hypot(dx, dz) || 1, f = (dx * Math.sin(st.yaw) + dz * Math.cos(st.yaw)) / d, l = (dx * Math.cos(st.yaw) - dz * Math.sin(st.yaw)) / d;
    this.sig = null; this.humanoid.play(Math.random() < 0.5 ? 'Hit_Head' : 'Hit_Chest', 0.05, { once: true, restart: true, speed: 1.35 }); this.begin({ name: 'hurt', dur: 0.36, free: 0.24, drive: (t) => (t < 0.18 ? [f * 2.2 * hard, l * 2.2 * hard] : [0, 0]) });
  }
  /** Something the game started may be stopped by the game. */
  stop(name: string) { if (this.act?.name === name) this.finish(); }
  /** Lets the game run something the whole body does (a greeting, a door). */
  play(a: { name?: Act['name']; dur: number; free?: number; clip?: ClipName; rate?: number; planted?: number; path?: Act['path']; each?: Act['each']; end?: () => void }) { if (a.clip) this.humanoid.play(a.clip, 0.15, { once: true, restart: true, speed: a.rate ?? 1 }); this.begin({ name: 'greet', free: 99, ...a }); }

  /** Standing about: every so often the lead does something of their own (not with a weapon in hand). */
  private idle(dt: number) {
    const h = this.humanoid;
    if (h.currentName.startsWith('Fidget') && h.progress < 0.98) return;
    h.move({ ahead: 0, left: 0, crouch: this.low }, 0.25);
    if (this.facing) { this.stillT = 0; return; } this.stillT += dt;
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
    const h = this.humanoid, s = this.sig!, m = this.moves!.signature, st = this.stride;
    s.t += dt;
    const leg = m.path.find((p) => s.t < p.t) ?? m.path[m.path.length - 1], ahead = s.hit ? Math.min(leg.ahead, 1.2) : leg.ahead;
    const f = new THREE.Vector3(Math.sin(st.yaw), 0, Math.cos(st.yaw)), right = new THREE.Vector3(-f.z, 0, f.x);
    st.vel.lerp(f.clone().multiplyScalar(ahead).addScaledVector(right, leg.aside * s.side), damp(22, dt));
    if (!s.hit && s.t > m.hit[0] && s.t < m.hit[1] && this.onPunch?.(this.body.feet.clone().add(new THREE.Vector3(0, 1.2, 0)), f, { reach: m.reach, damage: m.damage, force: m.force, swing: m.duration, knock: true })) {
      s.hit = true; cam.shake = Math.max(cam.shake, 0.08);
    }
    this.body.move(st.vel.x, st.vel.z, dt); this.settle(dt); if (this.state !== 'foot') { this.sig = null; return; }
    h.yaw = st.yaw; h.planted = 0; h.update(dt);
    this.syncWeapons();
    if (s.t >= m.duration) this.sig = null;
  }

  /** Glue the club and holstered pistol to the right hand in the idle pose, so they swing with the animation. */
  private attachWeapons() {
    const h = this.humanoid, hand = h.map.handR;
    if (!h.ready || !hand || this.attached) return;
    this.attached = true;
    h.root.rotation.y = 0; h.yaw = 0;
    h.play('Idle_Loop', 0, { restart: true }); h.seek(0);
    h.root.updateMatrixWorld(true);
    attachToHand(this.club, hand, new THREE.Vector3(0, -0.9, 0.45), new THREE.Vector3(0, -0.04, 0.02));
    attachToHand(this.heldGun, hand, new THREE.Vector3(0, -0.75, 0.66), new THREE.Vector3(0, -0.03, 0.03));
    this.phone.visible = false;
    if (this.moves?.phone) {
      const p = this.moves.phone;
      h.play(p.clip, 0, { restart: true }); h.seek((p.from + p.to) / 2); h.root.updateMatrixWorld(true);
      attachPhone(this.phone, hand, h.map.head!);
      h.seek(0); h.play('Idle_Loop', 0, { restart: true });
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
    this.body.setEnabled(false); if (this.crouched) { this.crouched = false; this.body.crouch(false); } this.low = 0;
    this.stride.stop();
    const h = this.humanoid;
    this.setAim(false);
    v.sit(h, -1, 0.2);
  }

  /** On the way in or out: the figure belongs to the vehicle, and nobody drives it. */
  boards(v: Vehicle) { this.vehicle = v; this.state = 'driving'; this.act = null; this.errand = null; this.body.setEnabled(false); if (this.crouched) { this.crouched = false; this.body.crouch(false); } this.low = 0; this.stride.stop(); this.setAim(false); }
  /** Out of it and standing: at a place in the world, facing `yaw`. */
  alights(at: THREE.Vector3, yaw: number, scene: THREE.Scene, speed?: THREE.Vector3) {
    const h = this.humanoid; h.unseat(); scene.add(h.root); this.vehicle = null; this.leaning = this.riding = false; this.state = 'foot'; this.act = null; this.body.setEnabled(true); this.body.teleport(at); h.root.position.copy(at); h.root.rotation.set(0, yaw, 0); h.yaw = yaw; this.stride.stop(yaw); this.top = this.viewY = at.y; this.wasGrounded = true; if (speed) this.stride.carry(speed.x, speed.z);
  }
  /** Out of a moving vehicle in a roll. */
  dive(speed: THREE.Vector3) { this.stride.stop(Math.atan2(speed.x, speed.z)); this.humanoid.yaw = this.stride.yaw; this.stride.carry(speed.x, speed.z); this.roll(Math.min(ROLL_MOST, speed.length()), 0.68); }

  exitVehicle(scene: THREE.Scene) {
    const v = this.vehicle; if (!v) return;
    const speed = Math.abs(v.speed);
    const exitPos = v.exitWorld();
    if (!this.riding) { v.driver = null; v.input = { throttle: 0, brake: 0, steer: 0, handbrake: true }; } // a passenger leaves the driver where they are
    this.humanoid.unseat(); scene.add(this.humanoid.root);
    this.vehicle = null; this.leaning = this.riding = false;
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
    const h = this.humanoid, p = h.recover(), floor = this.physics.touch({ x: p.x, y: p.y + 0.5, z: p.z }, { x: 0, y: -1, z: 0 }, 4, GROUND), y = floor ? p.y + 0.5 - floor.toi : 0;
    this.body.setEnabled(true); this.body.teleport(new THREE.Vector3(p.x, y + 0.02, p.z)); this.top = this.viewY = y; this.wasGrounded = true;
    h.root.position.copy(this.body.feet); this.state = 'foot'; this.stride.stop(h.yaw); const dur = (h.clip('Get_Up')?.duration ?? 1.5) / 1.15;
    this.begin({ name: 'getup', dur, free: dur * 0.82, planted: 0, end: () => h.move({ ahead: 0, left: 0 }, 0.25) }); h.grounded = false; h.update(0);
  }

  respawn(at: THREE.Vector3, scene: THREE.Scene) {
    if (this.humanoid.ragdoll.active) this.humanoid.recover();
    if (this.vehicle) this.exitVehicle(scene);
    scene.add(this.humanoid.root);
    this.health = 100; this.stamina = 1;
    this.body.setEnabled(true);
    this.body.teleport(at);
    this.humanoid.root.position.copy(at);
    this.state = 'foot'; this.act = null; this.stride.stop(); this.top = this.viewY = at.y;
    this.humanoid.play('Idle_Loop', 0);
  }

  /** Move the player on foot to `at`, facing `yaw`, keeping health. */
  teleport(at: THREE.Vector3, yaw: number) {
    this.body.teleport(at);
    this.humanoid.root.position.copy(at);
    this.humanoid.yaw = yaw; this.stride.stop(yaw); this.act = null; this.top = this.viewY = at.y; this.humanoid.stance?.release();
  }

  takeDamage(n: number) {
    this.health = Math.max(0, this.health - n);
  }
}
