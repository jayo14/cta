import * as THREE from 'three';
import { mergeByMaterial, enableSkinnedCulling, mergeSkinned } from '../render/Batching';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { loadGLTF, cloneScene, normalizeHeight } from '../core/Assets';
import { clipsFor, leadClips, type ClipName, type Pace } from '../anim/AnimLibrary';
import type { MoveSet } from '../anim/MoveSets';
import { mapSkeleton, type SlotMap } from '../anim/Retarget';
import { holdPose, measureBuild, type Build } from './Seating';
import { SWAY, Sway, drapeSkirt } from '../anim/Sway';
import type { Look } from '../gameplay/Wardrobe';
import { crossbodyMesh, strap, strapMaterial } from './Bags';
import { Dye } from './Dye';
import { Ragdoll } from './Ragdoll';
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

/** One finished backpack per colour, its five parts baked together: one draw (and one shadow) per student, not eight. */
const PACKS = new Map<number, THREE.Object3D>();
function packFor(color: THREE.ColorRepresentation) {
  const key = new THREE.Color(color).getHex(); let p = PACKS.get(key);
  if (!p) { p = backpackMesh(color); mergeByMaterial(p); PACKS.set(key, p); }
  return p.clone();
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
    this.pace = t.pace;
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
    return true;
  }

  private dye: Dye | null = null;
  /** loose cloth, braids and bag, swung after the animation each frame */
  private sways: Sway[] = [];
  private skirt?: Parameters<typeof drapeSkirt>;
  private bag: { parts: THREE.Object3D[]; sway?: Sway } | null = null;

  /** Dress a lead in one of their own outfits. The stand-in bodies only take the shirt colour. */
  wear(l: Look) {
    if (!this.ready) return;
    if (this.dye) this.dye.wear(l); else this.setOutfit(new THREE.Color(l.top));
    if (this.bag) {
      for (const p of this.bag.parts) { p.removeFromParent(); p.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === 'strap') m.geometry.dispose(); }); }
      this.sways = this.sways.filter((s) => s !== this.bag!.sway); this.bag = null;
    }
    const cloth = this.model.getObjectByName('cloth') as THREE.SkinnedMesh | undefined, { hips, spine3 } = this.map;
    if (!l.bag || !cloth?.isSkinnedMesh || !hips || !spine3) return;
    // measure and hang everything on the standing figure
    const pose = cloth.skeleton.bones.map((b) => [b, b.position.clone(), b.quaternion.clone()] as const), yaw = this.root.rotation.y;
    cloth.skeleton.pose(); this.root.rotation.y = 0; this.root.updateMatrixWorld(true);
    const at = (b: THREE.Object3D) => this.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())), chest = at(spine3), hip = at(hips);
    const parts: THREE.Object3D[] = []; let sway: Sway | undefined;
    if (l.bag.kind === 'backpack') {
      const pack = backpackMesh(l.bag.color, false); pack.position.set(0, chest.y - 0.09, chest.z - 0.165); pack.rotation.x = 0.06;
      this.root.add(pack); this.root.updateMatrixWorld(true); spine3.attach(pack); parts.push(pack);
      for (const x of [-0.115, 0.115]) { const s = strap(cloth, new THREE.Vector3(x, chest.y, 0), new THREE.Vector3(1, 0.42 * Math.sign(x), 0), 0.042, strapMaterial(l.bag.color), (p) => p.y > chest.y - 0.4 && p.z > -0.15); if (s) parts.push(s); }
    } else {
      const from = new THREE.Vector3(-0.1, chest.y + 0.17, 0), to = new THREE.Vector3(0.2, hip.y - 0.02, 0), d = to.clone().sub(from);
      const s = strap(cloth, from, new THREE.Vector3(-d.y, d.x, 0), 0.026, strapMaterial(l.bag.color), (p) => p.y > hip.y - 0.02); if (s) parts.push(s);
      const bag = crossbodyMesh(l.bag.color), pivot = new THREE.Group(); pivot.add(bag); pivot.position.set(0.215, hip.y + 0.02, 0.02);
      this.root.add(pivot); this.root.updateMatrixWorld(true); hips.attach(pivot); parts.push(pivot);
      sway = new Sway(pivot, SWAY.bag); this.sways.push(sway);
    }
    for (const [b, p, q] of pose) { b.position.copy(p); b.quaternion.copy(q); }
    this.root.rotation.y = yaw; this.root.updateMatrixWorld(true);
    this.bag = { parts, sway };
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

  /** Strap a school backpack to the upper spine so it follows the animation. */
  addBackpack(color: THREE.ColorRepresentation) {
    const bone = this.map.spine3 ?? this.map.spine2 ?? this.map.spine1;
    if (!bone || !this.ready) return;
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
    const at = this.root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    const pack = packFor(color);
    // centre the pack slightly below the chest bone, against the back (model faces +Z)
    pack.position.set(at.x, at.y - 0.12, at.z - 0.17);
    this.root.add(pack);
    this.root.updateMatrixWorld(true);
    bone.attach(pack);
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
    if (this.skirt) drapeSkirt(...this.skirt);
    for (const s of this.sways) s.update(dt);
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
    if (this.ragdoll?.active) this.ragdoll.dispose();
    this.root.removeFromParent();
    this.mixer?.stopAllAction();
  }
}

const packGeo = (() => {
  const body = new RoundedBoxGeometry(0.32, 0.4, 0.15, 2, 0.05);
  const pocket = new RoundedBoxGeometry(0.24, 0.18, 0.06, 2, 0.025); pocket.translate(0, -0.08, -0.09);
  const flap = new RoundedBoxGeometry(0.3, 0.08, 0.17, 2, 0.03); flap.translate(0, 0.17, -0.005);
  return [body, pocket, flap];
})();
const strapGeo = new THREE.BoxGeometry(0.045, 0.42, 0.02);
const strapMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
const packMats = new Map<string, THREE.MeshStandardMaterial>();

function backpackMesh(color: THREE.ColorRepresentation, straps = true) {
  const key = new THREE.Color(color).getHexString();
  let mat = packMats.get(key);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 }); packMats.set(key, mat); }
  const g = new THREE.Group();
  packGeo.forEach((geo, i) => {
    const m = new THREE.Mesh(geo, i === 1 ? strapMat : mat);
    m.castShadow = true; g.add(m);
  });
  if (straps) for (const sx of [-0.09, 0.09]) {
    const s = new THREE.Mesh(strapGeo, strapMat); s.position.set(sx, 0.02, 0.085); g.add(s);
  }
  return g;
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
