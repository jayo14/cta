import * as THREE from 'three';
import { enableSkinnedCulling, mergeSkinned } from '../render/Batching';
import { loadGLTF, cloneScene, normalizeHeight } from '../core/Assets';
import { clipsFor, crowdClips, leadClips, type ClipName, type Pace } from '../anim/AnimLibrary';
import { CROWD, type MoveSet } from '../anim/MoveSets';
import { mapSkeleton, type SlotMap } from '../anim/Retarget';
import { holdPose, measureBuild, type Build } from './Seating';
import { solveLimb } from '../anim/Restyle';
import { makeShelter, type Shelter } from './Umbrella';
import { SWAY, Sway, drapeSkirt } from '../anim/Sway';
import type { BagKind, LaptopKind, Look } from '../gameplay/Wardrobe';
import { loadBag, putOn, type Worn } from './Bags';
import { inTote, loadLaptop } from './Laptops';
import { Dye } from './Dye';
import { Gaze } from './Gaze';
import { Ragdoll } from './Ragdoll';
import { dress, PersonMesh, undress } from '../people/People';
import type { Spec } from '../people/Spec';
import type { Sex } from '../people/Library';
import type { Physics } from '../physics/Physics';

interface Template { scene: THREE.Object3D; clips: THREE.AnimationClip[]; height: number; map: SlotMap; pace?: Pace }
const templates = new Map<string, Promise<Template | null>>();

/** Loads a character model once, normalises its size and bakes animation clips for its skeleton. */
export function loadTemplate(url: string, height = 1.75, moves?: MoveSet): Promise<Template | null> {
  const key = moves ? `${url}|${moves.id}` : url;
  let p = templates.get(key);
  if (!p) {
    p = (async () => {
      const gltf = await loadGLTF(url);
      if (!gltf) return null;
      const scene = gltf.scene;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true; m.receiveShadow = true;
          // skinned meshes move far from their bind-pose bounds; avoid incorrect culling
          m.frustumCulled = false;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat && 'roughness' in mat) { mat.roughness = Math.max(mat.roughness, 0.55); mat.metalness = Math.min(mat.metalness, 0.1); }
        }
      });
      const map = mapSkeleton(scene, gltf);
      const { clips, pace } = moves ? await leadClips(scene, gltf, map, moves) : { ...(await clipsFor(scene, gltf, map)), pace: undefined };
      normalizeHeight(scene, height);
      return { scene, clips: [...clips, ...splitBody(clips, map)], height, map, pace };
    })();
    templates.set(key, p);
  }
  return p;
}

const rigs = new Map<string, Promise<Template | null>>();
/** The skeleton everybody of one sex shares, with its clips. `height` is how tall it stands unscaled. */
export function loadRig(sex: Sex, moves?: MoveSet): Promise<Template | null> {
  const key = `${sex}|${moves?.id ?? ''}`; let p = rigs.get(key);
  if (!p) rigs.set(key, (p = (async () => {
    const gltf = await loadGLTF(`/assets/people/rig_${sex}.glb`); if (!gltf) return null; const scene = gltf.scene, map = mapSkeleton(scene, gltf);
    const { clips, pace } = moves ? await leadClips(scene, gltf, map, moves) : { clips: await crowdClips(scene, gltf, map, CROWD[sex]), pace: undefined };
    return { scene, clips: [...clips, ...splitBody(clips, map)], height: sex === 'male' ? 1.76 : 1.66, map, pace };
  })()));
  return p;
}

/** Geometry already copied for one person, so a second dye reuses the copy. */
const dyed = new WeakSet<THREE.BufferGeometry>();

/**
 * Per-person colours for our MakeHuman-based models: their `_mask` attribute says how much of each
 * vertex is dyeable shirt (x) and skin (y). Only a small vertex-colour buffer is unique to each
 * person; positions, skinning, texture and material stay shared by everyone using the model.
 * Returns false for models without a mask.
 */
function dye(m: THREE.Mesh, shirt: THREE.Color | null, skin: THREE.Color | null) {
  const mask = m.geometry.getAttribute('_mask'); if (!mask) return false;
  if (!dyed.has(m.geometry)) {
    const own = new THREE.BufferGeometry();
    own.index = m.geometry.index;
    for (const k of Object.keys(m.geometry.attributes)) own.setAttribute(k, m.geometry.attributes[k]);
    own.boundingBox = m.geometry.boundingBox; own.boundingSphere = m.geometry.boundingSphere;
    m.geometry = own; dyed.add(own);
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.vertexColors) { mat.vertexColors = true; mat.needsUpdate = true; }
  }
  const n = mask.count, col = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = shirt ? mask.getX(i) : 0, k = skin ? mask.getY(i) : 0;
    col[i * 3] = 255 * (1 + s * ((shirt?.r ?? 1) - 1)) * (1 + k * ((skin?.r ?? 1) - 1));
    col[i * 3 + 1] = 255 * (1 + s * ((shirt?.g ?? 1) - 1)) * (1 + k * ((skin?.g ?? 1) - 1));
    col[i * 3 + 2] = 255 * (1 + s * ((shirt?.b ?? 1) - 1)) * (1 + k * ((skin?.b ?? 1) - 1));
  }
  m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  return true;
}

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
  /** speeds at which this lead's walk, jog and sprint clips do not slide (leads only) */
  pace?: Pace;

  constructor(private physics: Physics) {}

  /** `moves`: a lead's own body language. `merge`: fold the body parts into one skinned mesh (NPCs; the player keeps parts for outfits). */
  async init(url: string, height = 1.75, tint?: THREE.Color, skin?: THREE.Color, merge = false, moves?: MoveSet) {
    const t = await loadTemplate(url, height, moves);
    if (!t) return false;
    this.pace = t.pace; this.body = `${url}|${moves?.id ?? ''}`;
    this.model = cloneScene(t.scene);
    if (tint || skin || this.model.getObjectByName('person')) {
      // Per-clone variation: skin tone on the skin material, a new colour on the clothes.
      this.model.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        if (dye(m, tint ?? null, skin ?? null)) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        m.material = mats.map((mm) => {
          const c = (mm as THREE.MeshStandardMaterial).clone();
          const n = mm.name.toLowerCase();
          if (/skin/.test(n)) { if (skin) c.color.copy(skin); }
          else if (tint && !/eye|hair|brow|black|grey|white|beard|mouth|teeth|shoe/.test(n)) c.color.lerp(tint, 0.7);
          return c;
        }) as any;
        if ((m.material as THREE.Material[]).length === 1) m.material = (m.material as THREE.Material[])[0];
      });
    }
    this.root.add(this.model);
    if (moves) this.dye = Dye.of(this.model, height);
    if (merge) mergeSkinned(this.model);
    this.rigUp(t, height);
    return true;
  }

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
    const lift = d.pieces.reduce((h, p) => Math.max(h, p.item.lift ?? 0), 0), k = spec.height / t.height; this.pace = t.pace; this.body = `${spec.sex}|${moves?.id ?? ''}|${spec.wear.map((w) => w.id).join()}`;
    this.model = cloneScene(t.scene); this.model.scale.setScalar(k); this.model.position.y = lift * k; this.root.add(this.model);
    const hands = this.model.getObjectByName('hands') as THREE.SkinnedMesh; this.rigUp(t, spec.height + lift * k);
    this.person = new PersonMesh(d, hands.skeleton.bones, hands.skeleton.boneInverses); hands.parent!.add(this.person); hands.removeFromParent(); enableSkinnedCulling(this.model, spec.height);
    return true;
  }
  /** Other clothes on the same person. */
  async redress(spec: Spec) { const n = ++this.wish, d = await dress(spec); if (!d || !this.person) return false; if (n !== this.wish) { undress(d); return false; }  this.person.redress(d); this.body = `${spec.sex}||${spec.wear.map((w) => w.id).join()}`; const k = this.model.scale.x; this.model.position.y = d.pieces.reduce((h, p) => Math.max(h, p.item.lift ?? 0), 0) * k; return true; }

  private rigUp(t: Template, height: number) {
    enableSkinnedCulling(this.model, height);
    // map the clone through the template's slots (it was mapped with the original glTF bone names, which three sanitises)
    const byName = new Map<string, THREE.Bone>();
    this.model.traverse((o) => { if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone); });
    this.map = {};
    for (const [slot, bone] of Object.entries(t.map)) { const b = byName.get(bone!.name); if (b) (this.map as any)[slot] = b; }
    if (!this.map.hips) this.map = mapSkeleton(this.model);
    this.build = measureBuild(this.root, this.map, height);
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of t.clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.ragdoll = new Ragdoll(this.physics, this.map);
    for (const [name, tuning] of Object.entries(SWAY)) { const b = byName.get(name); if (b) this.sways.push(new Sway(b, tuning)); }
    const panel = (n: string) => this.sways.find((s) => s.bone.name === n), front = panel('skirt_front'), back = panel('skirt_back');
    const { thighL, shinL, thighR, shinR } = this.map;
    if (front && back && thighL && shinL && thighR && shinR) this.skirt = [front, back, [[thighL, shinL], [thighR, shinR]]];
    this.play('Idle_Loop', 0);
    this.ready = true;
  }

  private dye: Dye | null = null;
  /** loose cloth, braids and bag, swung after the animation each frame */
  private sways: Sway[] = [];
  private skirt?: Parameters<typeof drapeSkirt>;
  private worn: (Worn & { kind: BagKind; sway?: Sway }) | null = null;
  private bagWish = '';
  private body = '';

  /** Dress a lead in one of their own outfits. The stand-in bodies only take the shirt colour. */
  wear(l: Look) {
    if (!this.ready) return;
    if (this.dye) this.dye.wear(l); else this.setOutfit(new THREE.Color(l.top));
  }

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

  /** Recolour the clothes (everything but skin, hair, eyes); null restores the original outfit. */
  setOutfit(tint: THREE.Color | null) {
    if (!this.ready) return;
    this.model.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      if (dye(m, tint, null)) return;
      const list = Array.isArray(m.material) ? m.material : [m.material];
      const fresh = list.map((mm) => {
        const own = mm.userData.ownedBy === this ? mm : (mm as THREE.MeshStandardMaterial).clone();
        own.userData.ownedBy = this;
        own.userData.base ??= (own as THREE.MeshStandardMaterial).color.clone();
        return own;
      });
      for (const mm of fresh) {
        const c = mm as THREE.MeshStandardMaterial;
        if (/skin|eye|hair|brow|beard|mouth|teeth|shoe/i.test(mm.name)) continue;
        c.color.copy(mm.userData.base);
        if (tint) c.color.lerp(tint, 0.75);
      }
      m.material = (fresh.length === 1 ? fresh[0] : fresh) as any;
    });
  }

  has(name: ClipName) { return this.actions.has(name); }

  /** Upper-body layer (e.g. pistol aim) playing over the legs' locomotion; null returns to full-body clips. */
  upper?: THREE.AnimationAction;
  upperName = '';
  setUpper(name: ClipName | null, fade = 0.15, opts: { once?: boolean; restart?: boolean; speed?: number } = {}) {
    if (!this.ready || this.ragdoll.active) return;
    if (!name) {
      if (!this.upper) return;
      this.upper.fadeOut(fade); this.upper = undefined; this.upperName = '';
      if (this.currentName) this.play(this.currentName as ClipName, fade, { restart: true, speed: this.current?.timeScale });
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
    if (!wasLayered && this.currentName) this.play(this.currentName as ClipName, fade, { restart: true, speed: this.current?.timeScale });
  }
  get upperProgress() { const a = this.upper; return a ? a.time / a.getClip().duration : 1; }

  play(name: ClipName, fade = 0.2, opts: { once?: boolean; speed?: number; restart?: boolean } = {}) {
    const a = (this.upper && this.actions.get(name + '__L')) || this.actions.get(name);
    if (!a) return undefined;
    if (this.current === a && !opts.restart) { if (opts.speed) a.timeScale = opts.speed; return a; }
    a.reset();
    a.enabled = true;
    a.timeScale = opts.speed ?? 1;
    a.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = !!opts.once;
    a.setEffectiveWeight(1);
    if (this.current && fade > 0) a.crossFadeFrom(this.current, fade, true);
    else if (this.current) this.current.stop();
    a.play();
    this.current = a; this.currentName = name;
    return a;
  }

  /** Normalised progress of the current one-shot action, 0..1 */
  get progress() {
    const a = this.current; if (!a) return 1;
    return a.time / a.getClip().duration;
  }

  setSpeed(s: number) { if (this.current) this.current.timeScale = s; }

  /** Out of a vehicle: give the bones back to the clip. */
  unseat() { this.seated?.undo?.(); this.seated = undefined; }

  update(dt: number) {
    if (!this.ready) return;
    this.root.rotation.y = this.yaw;
    if (this.ragdoll.active) {
      this.ragdoll.sync();
    } else {
      const seat = this.seated; seat?.undo?.();
      this.mixer.update(dt);
      if (seat) { if (this.currentName === seat.clip) { seat.undo = holdPose(this.map); seat.fit(); } else this.seated = undefined; }
    }
    this.gaze.update(this, dt, !this.ragdoll.active && !this.upper && !/^(Punch|Hit|Melee|Signature|Death|Jump|Roll)/.test(this.currentName));
    if (this.worn) this.holdBag(dt);
    if (this.over) this.holdOver(dt);
    if (this.skirt) drapeSkirt(...this.skirt);
    for (const s of this.sways) s.update(dt);
  }

  private armOut = 0;
  /** After the pose: rest a backpack on the back; hang a shoulder bag upright and keep that arm outside it. */
  private holdBag(dt: number) {
    const w = this.worn!, { spine3, upperarmL, forearmL, handL } = this.map; w.mesh.visible = !this.seated; // it comes off to sit in a vehicle
    if (!w.mesh.visible) return;
    if (w.settle) { w.settle(); return; }
    this.root.updateWorldMatrix(true, false); spine3!.updateWorldMatrix(true, false);
    const root = this.root.getWorldQuaternion(new THREE.Quaternion()); w.sway?.hang.copy(spine3!.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(root);
    // punches, aiming, falls and the like keep their own arms
    const free = !this.ragdoll.active && !this.upper && /^(Idle|Walk|Jog|Sprint|Turn)/.test(this.currentName);
    this.armOut += ((free ? 1 : 0) - this.armOut) * Math.min(1, dt * 7);
    if (this.armOut < 0.01 || !upperarmL || !forearmL || !handL) return;
    const was = [upperarmL, forearmL].map((b) => b.quaternion.clone()); upperarmL.updateWorldMatrix(true, true);
    const at = (b: THREE.Object3D) => this.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())), s = at(upperarmL), e = at(forearmL), h = at(handL), reach = s.distanceTo(e) + e.distanceTo(h);
    const x = w.outside!, dz = THREE.MathUtils.clamp((h.z - s.z) * 0.35, -0.10, 0.12), to = new THREE.Vector3(x + 0.045, 0, s.z + 0.05 + dz); to.y = s.y - Math.sqrt(Math.max(0.01, (reach * 0.985) ** 2 - (to.x - s.x) ** 2 - (to.z - s.z) ** 2));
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
    this.mixer.stopAllAction();
    this.current = undefined; this.currentName = ''; this.upper = undefined; this.upperName = '';
    this.ragdoll.activate(this.model, velocity, impulse, at);
  }

  /** Back to animation at the ragdoll's resting position. Returns the new feet position. */
  recover(): THREE.Vector3 {
    const p = this.ragdoll.pelvisPosition();
    this.ragdoll.dispose();
    // reset bones to bind pose then let the animation take over
    this.model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.pose(); });
    this.play('Idle_Loop', 0, { restart: true });
    return new THREE.Vector3(p.x, 0, p.z);
  }

  dispose() {
    Humanoid.named.delete(this);
    if (this.ragdoll?.active) this.ragdoll.dispose();
    this.root.removeFromParent();
    this.mixer?.stopAllAction(); this.person?.gone(); this.person = null;
  }
}

/** Upper/lower body variants of clips, so an aim pose can layer over walking. */
const UPPER_CLIPS = ['Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Reload'];
const LOWER_CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Loop', 'Jump_Land', 'Jump_Start', 'Crouch_Idle_Loop'];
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
