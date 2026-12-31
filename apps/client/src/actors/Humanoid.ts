import * as THREE from 'three';
import { enableSkinnedCulling } from '../render/Batching';
import { loadGLTF, cloneScene } from '../core/Assets';
import { crowdClips, leadClips, type ClipName, type Travel } from '../anim/AnimLibrary';
import { Gait, type GaitSet, type GaitWish, type Step } from '../anim/Gait';
import { sprintBend, Stance } from '../anim/Stance';
import { CROWD, type MoveSet } from '../anim/MoveSets';
import { mapSkeleton, type SlotMap } from '../anim/Retarget';
import { holdPose, measureBuild, type Build } from './Seating';
import { solveLimb } from '../anim/Restyle';
import { makeShelter, type Shelter } from './Umbrella';
import { SWAY, Sway, drapeSkirt, lift } from '../anim/Sway';
import { clamp } from '../core/math';
import { addKnees, LOWER } from '../people/Skirt';
import { ANIM } from '../anim/Flags';
import { counterRotation } from '../anim/Counter';
import { bend, level, twist } from '../anim/Pose';
import { Inertia } from '../anim/Inertia';
import type { BagKind, LaptopKind } from '../gameplay/Wardrobe';
import { loadBag, putOn, type Worn } from './Bags';
import { inTote, loadLaptop } from './Laptops';
import { Gaze } from './Gaze';
import { Ragdoll } from './Ragdoll';
import { dress, PersonMesh, undress } from '../people/People';
import type { Spec } from '../people/Spec';
import type { Sex } from '../people/Library';
import type { Physics } from '../physics/Physics';

interface Template { scene: THREE.Object3D; clips: THREE.AnimationClip[]; height: number; map: SlotMap; steps: Map<string, Step>; travel: Map<string, Travel> }
const rigs = new Map<string, Promise<Template | null>>();
/** The skeleton everybody of one sex shares, with its clips. `height` is how tall it stands unscaled. */
export function loadRig(sex: Sex, moves?: MoveSet): Promise<Template | null> {
  const key = `${sex}|${moves?.id ?? ''}`; let p = rigs.get(key);
  if (!p) rigs.set(key, (p = (async () => {
    const gltf = await loadGLTF(`/assets/people/rig_${sex}.glb`); if (!gltf) return null; const scene = gltf.scene, map = mapSkeleton(scene, gltf);
    addKnees(scene); const { clips, steps, travel } = moves ? await leadClips(scene, gltf, map, moves) : await crowdClips(scene, gltf, map, CROWD[sex]);
    return { scene, clips: [...clips, ...splitBody(clips, map)], height: sex === 'male' ? 1.76 : 1.66, map, steps, travel };
  })()));
  return p;
}

const WALKS: GaitSet = { idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', back: 'Walk_Back', left: 'Strafe_L', right: 'Strafe_R', crouch: 'Crouch_Idle_Loop', crouchWalk: 'Crouch_Fwd_Loop' };

const LEAN = new THREE.Euler(), TURN = new THREE.Quaternion(), AHEAD = new THREE.Vector3(0, 0, 1);

/** A skinned, animated, ragdoll-capable person. Gameplay (player / NPC) drives it. */
export class Humanoid {
  root = new THREE.Group();
  model!: THREE.Object3D;
  mixer!: THREE.AnimationMixer;
  map: SlotMap = {};
  /** correction for a vehicle seat, run after the animation while `clip` plays (see Vehicle.sit) */
  /** standing measurements, for fitting seats */
  build?: Build;
  seated?: { clip: string; fit: () => void; undo?: () => void };
  ragdoll!: Ragdoll;
  private actions = new Map<string, THREE.AnimationAction>();
  current?: THREE.AnimationAction;
  currentName = '';
  /** yaw in radians; model faces +Z at 0 */
  yaw = 0;
  ready = false;
  /** the legs: gaits that follow the speed over the ground; and what the body does about the ground */
  gait!: Gait; stance!: Stance;
  /** feet planted, knees giving, leaning into turns. Off for people too far away to tell */
  grounded = false;
  /** 1 while the feet are on the ground, 0 in the air or in a tumble */
  planted = 1;
  /** how climbing clips spread their journey over their time */
  travel = new Map<string, Travel>();
  private want: GaitWish = { ahead: 0, left: 0 }; private lift = 0;

  constructor(private physics: Physics) {}

  /** Everybody who has a name, so that a line on the screen moves the right mouth. */
  static readonly named = new Set<Humanoid>(); private name_ = '';
  get called() { return this.name_; }
  set called(v: string) { this.name_ = v; if (v) Humanoid.named.add(this); else Humanoid.named.delete(this); }
  /** where they look and whether they talk */
  readonly gaze = new Gaze();
  person: PersonMesh | null = null; private wish = 0;
  /** Become somebody made from parts: body, face, hair and clothes (src/people). */
  async dress(spec: Spec, moves?: MoveSet) {
    const [t, d] = await Promise.all([loadRig(spec.sex, moves), dress(spec)]); if (!t || !d) return false;
    const lift = d.pieces.reduce((h, p) => Math.max(h, p.item.lift ?? 0), 0), k = spec.height / t.height; this.body = `${spec.sex}|${moves?.id ?? ''}|${spec.wear.map((w) => w.id).join()}`;
    this.model = cloneScene(t.scene); this.model.scale.setScalar(k); this.lift = this.model.position.y = lift * k; this.root.add(this.model);
    const hands = this.model.getObjectByName('hands') as THREE.SkinnedMesh; this.rigUp(t, spec.height + lift * k, !!moves);
    this.person = new PersonMesh(d, hands.skeleton.bones, hands.skeleton.boneInverses); hands.parent!.add(this.person); hands.removeFromParent(); enableSkinnedCulling(this.model, spec.height);
    return true;
  }
  /** Other clothes on the same person. */
  async redress(spec: Spec) { const n = ++this.wish, d = await dress(spec); if (!d || !this.person) return false; if (n !== this.wish) { undress(d); return false; }  this.person.redress(d); this.body = `${spec.sex}||${spec.wear.map((w) => w.id).join()}`; const k = this.model.scale.x; this.lift = this.model.position.y = d.pieces.reduce((h, p) => Math.max(h, p.item.lift ?? 0), 0) * k; return true; }

  private lead = false; private counterK = 0; private tip = 0;
  /** where in the step a passer-by begins, so that a crowd does not march in time */
  private gaitStart = 0;
  private inertia: Inertia | null = null; private prevRaw: THREE.Quaternion[] = []; private prevDt = 0;
  /** Carry the pose's velocity into whatever plays next (inertialization), instead of a plain crossfade. */
  private carryPose(fade: number) { if (!ANIM.inertialization || fade <= 0 || !this.raw.length || !this.prevRaw.length) return; this.inertia = new Inertia(this.raw.map(([b], i) => [b, this.prevRaw[i]] as [THREE.Object3D, THREE.Quaternion]), this.raw, this.prevDt, Math.min(0.5, Math.max(0.18, fade * 1.8))); }
  private rigUp(t: Template, height: number, lead = false) { this.lead = lead;
    enableSkinnedCulling(this.model, height);
    // map the clone through the template's slots (it was mapped with the original glTF bone names, which three sanitises)
    const byName = new Map<string, THREE.Bone>();
    this.model.traverse((o) => { if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone); });
    this.map = {};
    for (const [slot, bone] of Object.entries(t.map)) { const b = byName.get(bone!.name); if (b) (this.map as any)[slot] = b; }
    if (!this.map.hips) this.map = mapSkeleton(this.model);
    this.raw = Object.values(this.map).filter(Boolean).map((b) => [b!, b!.quaternion.clone()]);
    this.build = measureBuild(this.root, this.map, height);
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of t.clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
    if (!lead) this.gaitStart = Math.random() * Math.PI * 2; const k = this.model.scale.x, steps = new Map([...t.steps].map(([n, s]) => [n, { ...s, v: [s.v[0] * k, s.v[1] * k] as [number, number] }])); this.gait = new Gait(this.actions, steps, { ...WALKS }); this.gait.phase = this.gaitStart; this.stance = new Stance(this.root, this.model, this.map); this.travel = t.travel;
    this.ragdoll = new Ragdoll(this.physics, this.map);
    for (const [name, tuning] of Object.entries(SWAY)) { const b = byName.get(name); if (b) this.sways.push(new Sway(b, tuning)); }
    const panel = (n: string) => this.sways.find((s) => s.bone.name === n), front = panel('skirt_front'), back = panel('skirt_back'), low = LOWER.map(([n]) => panel(n)!);
    const { thighL, shinL, footL, thighR, shinR, footR } = this.map;
    if (front && back && thighL && shinL && footL && thighR && shinR && footR) this.skirt = [front, back, [[thighL, shinL, footL], [thighR, shinR, footR]], low.every(Boolean) ? low : undefined];
    this.play('Idle_Loop', 0);
    this.ready = true;
  }

  /** loose cloth, braids and bag, swung after the animation each frame */
  private sways: Sway[] = [];
  private skirt?: Parameters<typeof drapeSkirt>;
  private worn: (Worn & { kind: BagKind; sway?: Sway }) | null = null;
  private bagWish = '';
  private body = '';

  /**
   * Put a bag on, change it, or take it off (null). It is fitted to the standing figure once per kind of body.
   * `lite`: the light version for passers-by.
   */
  async carry(kind: BagKind | null, color = 0, lite = false, laptop: LaptopKind | null = null) {
    const wish = (this.bagWish = `${kind}|${laptop}`);
    const [model, pc] = await Promise.all([kind ? loadBag(kind) : null, kind === 'tote' && laptop ? loadLaptop(laptop) : null]); // only an open bag shows what is in it
    if (!this.ready || this.bagWish !== wish) return;
    if (this.worn) { this.worn.mesh.removeFromParent(); this.worn.pivot.removeFromParent(); this.sways = this.sways.filter((s) => s !== this.worn!.sway); this.worn = null; }
    if (!kind || !model) return;
    const bones: THREE.Object3D[] = []; this.model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o); });
    const pose = bones.map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()] as const), yaw = this.root.rotation.y, was = this.root.position.clone();
    this.model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.pose(); });
    this.root.rotation.y = 0; this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true);
    const w = putOn(kind, model, this.root, this.model, this.map, color, this.body, lite, pc ? { name: laptop!, geo: inTote(pc) } : undefined);
    for (const [b, p, q, s] of pose) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); }
    this.root.rotation.y = yaw; this.root.position.copy(was); this.root.updateMatrixWorld(true);
    if (!w) return;
    const sway = w.settle ? undefined : new Sway(w.pivot, SWAY.bag); if (sway) this.sways.push(sway);
    this.worn = { ...w, kind, sway };
  }

  has(name: ClipName) { return this.actions.has(name); }
  clip(name: ClipName) { return this.actions.get(name)?.getClip(); }

  /** Upper-body layer (e.g. pistol aim) playing over the legs' locomotion; null returns to full-body clips. */
  upper?: THREE.AnimationAction;
  upperName = '';
  setUpper(name: ClipName | null, fade = 0.15, opts: { once?: boolean; restart?: boolean; speed?: number } = {}) {
    if (!this.ready || this.ragdoll.active) return;
    if (!name) {
      if (!this.upper) return;
      this.upper.fadeOut(fade); this.upper = undefined; this.upperName = ''; this.gait.layer(false, fade);
      if (this.currentName && !this.gait.on) this.play(this.currentName as ClipName, fade, { restart: true, speed: this.current?.timeScale });
      return;
    }
    const a = this.actions.get(name + '__U');
    if (!a) return;
    if (this.upper === a && !opts.restart) return;
    const wasLayered = !!this.upper;
    a.reset(); a.enabled = true; a.timeScale = opts.speed ?? 1;
    a.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!opts.once;
    a.setEffectiveWeight(1);
    if (this.upper && this.upper !== a) a.crossFadeFrom(this.upper, fade, true); else a.fadeIn(fade);
    a.play();
    this.upper = a; this.upperName = name;
    if (!wasLayered) this.gait.layer(true, fade); if (!wasLayered && this.currentName && !this.gait.on) this.play(this.currentName as ClipName, fade, { restart: true, speed: this.current?.timeScale });
  }
  get upperProgress() { const a = this.upper; return a ? a.time / a.getClip().duration : 1; }

  /** Stand, walk or run: the legs follow this velocity (m/s, in the person's own frame) from now on. */
  move(w: GaitWish, fade = 0.18) {
    if (!this.ready || this.ragdoll.active) return; this.want = w;
    if (this.gait.on) return; if (this.current && this.currentName === this.gait.set.idle) { this.current.stopFading().stopWarping(); this.current.setEffectiveTimeScale(1); this.current = undefined; } // it is standing already: the same clip cannot fade out and in at once
    if (this.current) this.carryPose(fade); this.gait.start(this.current ? fade : 0); if (this.current) { if (fade > 0) this.current.fadeOut(fade); else this.current.stop(); } this.current = undefined; this.currentName = this.gait.set.idle;
  }
  /** Ground speeds (m/s) at which the clips do not slide at their own rate. */
  get pace() { const v = (n: string) => { const s = this.gait?.steps.get(n); return s ? Math.hypot(...s.v) : 1; }; return { walk: v('Walk_Loop'), jog: v('Jog_Fwd_Loop'), sprint: v('Sprint_Loop') }; }

  play(name: ClipName, fade = 0.2, opts: { once?: boolean; speed?: number; restart?: boolean } = {}) {
    const a = (this.upper && this.actions.get(name + '__L')) || this.actions.get(name);
    if (!a) return undefined;
    if (this.current === a && !opts.restart) { if (opts.speed) a.timeScale = opts.speed; return a; }
    if (this.current || this.gait.on) this.carryPose(fade);
    a.reset();
    a.enabled = true;
    a.timeScale = opts.speed ?? 1;
    a.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = !!opts.once;
    a.setEffectiveWeight(1);
    if (this.gait.on) { this.gait.stop(fade); if (fade > 0) a.fadeIn(fade); }
    if (this.current && fade > 0) a.crossFadeFrom(this.current, fade, true);
    else if (this.current) this.current.stop();
    a.play();
    this.current = a; this.currentName = name;
    return a;
  }

  private frozen: { bones: [THREE.Object3D, THREE.Quaternion][]; hips: THREE.Vector3; t: number; dur: number } | null = null;
  /** Whatever pose the body is in now melts into the clips over `dur` seconds (out of a fall, or a seat). Call after the root has its new place. */
  melt(dur: number) {
    const bones: [THREE.Object3D, THREE.Quaternion][] = []; for (const b of Object.values(this.map)) if (b) bones.push([b, b.quaternion.clone()]);
    this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.frozen = { bones, hips: this.map.hips!.getWorldPosition(new THREE.Vector3()), t: 0, dur };
  }
  private thaw(dt: number) {
    const f = this.frozen!; f.t += dt; const u = Math.min(1, f.t / f.dur), k = u * u * (3 - 2 * u); if (u >= 1) { this.frozen = null; return; }
    for (const [b, q] of f.bones) b.quaternion.copy(q.clone().slerp(b.quaternion, k));
    const h = this.map.hips!; h.parent!.updateWorldMatrix(true, false); h.position.lerpVectors(h.parent!.worldToLocal(f.hips.clone()), h.position, k);
  }

  /** Normalised progress of the current one-shot action, 0..1 */
  get progress() {
    const a = this.current; if (!a) return 1;
    return a.time / a.getClip().duration;
  }

  /** Shows the clips as they are `t` seconds in. (Never set the mixer's time directly: `update` would not know what it had written.) */
  seek(t: number) { for (const [b, q] of this.raw) b.quaternion.copy(q); this.mixer.setTime(t); for (const [b, q] of this.raw) q.copy(b.quaternion); }

  setSpeed(s: number) { if (this.current) this.current.timeScale = s; }

  private held: THREE.Object3D | null = null;
  /** Something small in the right hand (a phone), lying in the palm with its back to it; null puts it away. */
  holds(thing: THREE.Object3D | null) {
    this.held?.removeFromParent(); this.held = thing; const b = this.map.handR, m = this.build?.handR; if (!thing || !b || !m) return;
    const k = b.getWorldScale(new THREE.Vector3()).x || 1, y = m.finger.clone().normalize(), z = m.palm.clone().addScaledVector(y, -m.palm.dot(y)).normalize(); thing.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); thing.position.copy(y).multiplyScalar((m.length * 0.62) / k).addScaledVector(z, 0.022 / k); thing.scale.setScalar(1 / k); b.add(thing);
  }

  /** Out of a vehicle: give the bones back to the clip. */
  unseat() { this.seated?.undo?.(); this.seated = undefined; }

  update(dt: number) {
    if (!this.ready) return;
    this.root.rotation.y = this.yaw;
    if (this.ragdoll.active) {
      this.ragdoll.sync();
    } else {
      const seat = this.seated; seat?.undo?.(); for (const [b, q] of this.raw) b.quaternion.copy(q); // the mixer leaves joints alone that do not move: what was added on top of them last time comes off first
      this.gait.update(dt, this.want); if (this.gait.on) this.currentName = this.gait.main;
      if (ANIM.inertialization) { this.prevRaw = this.raw.map(([, q], i) => (this.prevRaw[i] ?? new THREE.Quaternion()).copy(q)); this.prevDt = dt; }
      this.mixer.update(dt); for (const [b, q] of this.raw) q.copy(b.quaternion);
      // counter-rotation on top of the gait; an aiming chest stays where it aims, a seat keeps its own pose
      const twisting = ANIM.counterRotation && this.gait.on && this.planted > 0 && !this.seated;
      this.counterK += ((twisting ? 1 : 0) - this.counterK) * Math.min(1, dt * 6);
      if (this.counterK > 0.01) { const c = counterRotation(Math.hypot(this.want.ahead, this.want.left), this.gait.phase, this.lead); twist(this, c.hips * this.counterK, this.upper ? 0 : c.chest * this.counterK); }
      // into a sprint the back goes forward, and the head comes back up to see the way
      const tip = this.gait.on && !this.upper && !this.seated ? sprintBend(Math.hypot(this.want.ahead, this.want.left)) * (this.want.ahead > 0 ? 1 : 0) : 0;
      this.tip += (tip - this.tip) * Math.min(1, dt * 6); if (this.tip > 0.005) { bend(this, this.tip); level(this, this.tip, 0); }
      if (seat) { if (this.currentName === seat.clip) { seat.undo = holdPose(this.map); seat.fit(); } else this.seated = undefined; }
      if (this.frozen) this.thaw(dt); else if (this.inertia && this.inertia.apply(dt)) this.inertia = null;
      if (this.grounded && !this.seated) { this.stance.update(dt, this.planted, this.yaw, this.lift); if (ANIM.additiveLean) { const e = LEAN.setFromQuaternion(this.model.quaternion); level(this, e.x, e.z); } } else if (this.stood) { this.stance.release(); this.model.quaternion.identity(); this.model.position.y = this.lift; } this.stood = this.grounded && !this.seated;
    }
    this.gaze.update(this, dt, !this.ragdoll.active && !this.upper && !/^(Punch|Hit|Melee|Signature|Death|Jump|Roll)/.test(this.currentName));
    if (this.worn) this.holdBag(dt);
    if (this.over) this.holdOver(dt);
    if (this.skirt) drapeSkirt(...this.skirt);
    if (ANIM.overlapping) for (const s of this.sways) s.update(dt);
  }

  private raw: [THREE.Object3D, THREE.Quaternion][] = [];
  private stood = false;
  private armOut = 0; private bagOut = 0;
  /** After the pose: rest a backpack on the back; hang a shoulder bag upright and keep that arm outside it. */
  private holdBag(dt: number) {
    const w = this.worn!, { spine3, upperarmL, forearmL, handL } = this.map; w.mesh.visible = !this.seated; // it comes off to sit in a vehicle
    if (!w.mesh.visible) return;
    if (w.settle) { w.settle(); return; }
    this.root.updateWorldMatrix(true, false); spine3!.updateWorldMatrix(true, false);
    const root = this.root.getWorldQuaternion(new THREE.Quaternion()); if (w.sway) { // a knee that lifts the skirt lifts the bag off the hip with it
      const t = this.map.thighL, up = this.skirt && t && this.map.shinL ? clamp(lift(t, this.map.shinL), 0, 1.1) : 0; this.bagOut += (up * 0.27 - this.bagOut) * Math.min(1, dt * 12);
      w.sway.hang.copy(spine3!.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(root).multiply(TURN.setFromAxisAngle(AHEAD, this.bagOut));
    }
    // punches, aiming, falls and the like keep their own arms
    const free = !this.ragdoll.active && !this.upper && /^(Idle|Walk|Jog|Sprint|Turn)/.test(this.currentName);
    this.armOut += ((free ? 1 : 0) - this.armOut) * Math.min(1, dt * 7);
    if (this.armOut < 0.01 || !upperarmL || !forearmL || !handL) return;
    const was = [upperarmL, forearmL].map((b) => b.quaternion.clone()); upperarmL.updateWorldMatrix(true, true);
    const at = (b: THREE.Object3D) => this.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())), s = at(upperarmL), e = at(forearmL), h = at(handL), reach = s.distanceTo(e) + e.distanceTo(h);
    const x = w.outside! + this.bagOut * 0.5, dz = THREE.MathUtils.clamp((h.z - s.z) * 0.35, -0.10, 0.12), to = new THREE.Vector3(x + 0.045, 0, s.z + 0.05 + dz); to.y = s.y - Math.sqrt(Math.max(0.01, (reach * 0.985) ** 2 - (to.x - s.x) ** 2 - (to.z - s.z) ** 2));
    solveLimb(upperarmL, forearmL, handL, this.root.localToWorld(to), new THREE.Vector3(0.6, 0, -1).applyQuaternion(root));
    [upperarmL, forearmL].forEach((b, i) => { b.quaternion.copy(was[i].slerp(b.quaternion, this.armOut)); });
  }

  private over: { kind: Shelter; thing: THREE.Group; up: number; on: boolean } | null = null;
  /** Hold something over the head against the rain, or put it away again (null). `seed` picks its colours. */
  shelter(kind: Shelter | null, seed = 0) {
    if (!this.ready) return;
    if (this.over) { this.over.on = !!kind; return; }
    if (!kind) return;
    const thing = makeShelter(kind, seed); thing.visible = false; this.root.add(thing); this.over = { kind, thing, up: 0, on: true };
  }
  /** After the pose: bring the right fist up and set what it holds in it. */
  private holdOver(dt: number) {
    const o = this.over!, { upperarmR, forearmR, handR, head } = this.map;
    const free = !this.ragdoll.active && !this.upper && !this.seated && /^(Idle|Walk|Jog|Sprint|Turn)/.test(this.currentName);
    o.up = THREE.MathUtils.clamp(o.up + (o.on && free ? dt : -dt) * 2.4, 0, 1); o.thing.visible = o.up > 0.05;
    if (!o.on && !o.up) { o.thing.removeFromParent(); this.over = null; return; }
    if (!o.thing.visible || !upperarmR || !forearmR || !handR || !head) return;
    const was = [upperarmR, forearmR].map((b) => b.quaternion.clone()), turn = this.root.getWorldQuaternion(new THREE.Quaternion());
    this.root.updateWorldMatrix(true, true);
    const at = (b: THREE.Object3D) => this.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())), s = at(upperarmR), h = at(head), top = h.y + (this.build?.crown ?? 0.22);
    const rain = o.kind === 'umbrella', to = rain ? new THREE.Vector3(s.x * 0.62, s.y - 0.16, s.z + 0.27) : new THREE.Vector3(h.x - 0.115, top + 0.01, h.z + 0.11);
    solveLimb(upperarmR, forearmR, handR, this.root.localToWorld(to.clone()), (rain ? new THREE.Vector3(-0.55, -1, -0.15) : new THREE.Vector3(-1, -0.1, 0.45)).applyQuaternion(turn));
    const k = o.up * o.up * (3 - 2 * o.up); [upperarmR, forearmR].forEach((b, i) => { b.quaternion.copy(was[i].slerp(b.quaternion, k)); });
    const fist = at(handR), open = 0.1 + 0.9 * k;
    // the umbrella leans back over the head from the fist in front of it; the book lies on top
    if (rain) { o.thing.position.copy(fist); o.thing.rotation.set(Math.atan2(h.z + 0.02 - fist.z, 0.95), 0, Math.atan2(fist.x - h.x * 0.5, 1.5)); o.thing.children[0].scale.set(open, 1, open); }
    else { o.thing.position.set(THREE.MathUtils.lerp(fist.x, h.x + 0.005, k), Math.max(fist.y, top + 0.035 * k), THREE.MathUtils.lerp(fist.z, h.z + 0.04, k)); o.thing.rotation.set(0.14, Math.PI / 2, 0); }
  }

  /** Switch to physics. velocity = current movement, impulse = the hit. */
  goRagdoll(velocity: THREE.Vector3, impulse?: THREE.Vector3, at?: THREE.Vector3) {
    if (!this.ready || this.ragdoll.active) return;
    const now = this.raw.map(([b]) => b.quaternion.clone()), hips = this.map.hips?.position.clone(); this.mixer.stopAllAction(); // this puts everything back as it was before the first clip: arms out, legs straight
    this.raw.forEach(([b, q], i) => { b.quaternion.copy(now[i]); q.copy(now[i]); }); if (hips) this.map.hips!.position.copy(hips);
    this.model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; }); // it may tumble far from where it stood
    this.gait.stop(0); this.gait.layer(false, 0); this.model.quaternion.identity(); this.model.position.y = this.lift; this.stance.release(); this.stood = false;
    this.current = undefined; this.currentName = ''; this.inertia = null; this.upper = undefined; this.upperName = '';
    this.ragdoll.activate(this.model, velocity, impulse, at);
  }

  /**
   * Out of the ragdoll and up from the ground where it came to rest, whichever way up that is: the limp pose melts into
   * the clip of somebody getting to their feet. Returns where the hips lie.
   */
  recover(): THREE.Vector3 {
    const { hips, spine3, head } = this.map, h = hips!.getWorldPosition(new THREE.Vector3()), top = (spine3 ?? head)!.getWorldPosition(new THREE.Vector3());
    for (const [b, q] of this.raw) q.copy(b.quaternion); this.ragdoll.dispose(); this.model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = true; }); this.yaw = Math.atan2(h.x - top.x, h.z - top.z); // feet first: the clip lies with its head behind it
    this.play('Get_Up', 0, { restart: true, once: true, speed: 1.15 }); this.root.position.set(h.x, 0, h.z); this.melt(0.5); this.frozen!.hips.copy(h); return h; // from where they lie, not from where that would be under the new root
  }

  dispose() {
    Humanoid.named.delete(this);
    if (this.ragdoll?.active) this.ragdoll.dispose();
    this.root.removeFromParent();
    this.mixer?.stopAllAction(); this.person?.gone(); this.person = null;
  }
}

/** Upper/lower body variants of clips, so an aim pose can layer over walking. */
const UPPER_CLIPS = ['Idle_Arms', 'Idle_Phone', 'Walk_Text', 'Guard', 'Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Reload'];
const LOWER_CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Jump_Land', 'Jump_Start', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Walk_Back', 'Strafe_L', 'Strafe_R', 'Fight_Idle'];
function splitBody(clips: THREE.AnimationClip[], map: SlotMap) {
  const top = map.spine2 ?? map.spine3 ?? map.spine1;
  if (!top) return [];
  const upper = new Set<string>();
  top.traverse((o) => upper.add(o.name));
  const isUpper = (t: THREE.KeyframeTrack) => upper.has(t.name.slice(0, t.name.lastIndexOf('.')));
  const out: THREE.AnimationClip[] = [];
  for (const c of clips) {
    if (UPPER_CLIPS.includes(c.name)) out.push(new THREE.AnimationClip(c.name + '__U', c.duration, c.tracks.filter(isUpper)));
    if (LOWER_CLIPS.includes(c.name)) out.push(new THREE.AnimationClip(c.name + '__L', c.duration, c.tracks.filter((t) => !isUpper(t))));
  }
  return out;
}
