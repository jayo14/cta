import * as THREE from 'three';
import { loadGLTF, cloneScene, normalizeHeight } from '../core/Assets';
import { clipsFor, type ClipName } from '../anim/AnimLibrary';
import { mapSkeleton, type SlotMap } from '../anim/Retarget';
import { Ragdoll } from './Ragdoll';
import type { Physics } from '../physics/Physics';

interface Template { scene: THREE.Object3D; clips: THREE.AnimationClip[]; height: number }
const templates = new Map<string, Promise<Template | null>>();

/** Loads a character model once, normalises its size and bakes animation clips for its skeleton. */
export function loadTemplate(url: string, height = 1.75): Promise<Template | null> {
  let p = templates.get(url);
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
          if (mat && 'roughness' in mat) { mat.roughness = Math.max(mat.roughness, 0.6); mat.metalness = Math.min(mat.metalness, 0.1); }
        }
      });
      const map = mapSkeleton(scene, gltf);
      const { clips } = await clipsFor(scene, gltf, map);
      normalizeHeight(scene, height);
      return { scene, clips, height };
    })();
    templates.set(url, p);
  }
  return p;
}

/** A skinned, animated, ragdoll-capable person. Gameplay (player / NPC) drives it. */
export class Humanoid {
  root = new THREE.Group();
  model!: THREE.Object3D;
  mixer!: THREE.AnimationMixer;
  map: SlotMap = {};
  ragdoll!: Ragdoll;
  private actions = new Map<string, THREE.AnimationAction>();
  current?: THREE.AnimationAction;
  currentName = '';
  /** yaw in radians; model faces +Z at 0 */
  yaw = 0;
  ready = false;

  constructor(private physics: Physics) {}

  async init(url: string, height = 1.75, tint?: THREE.Color, skin?: THREE.Color) {
    const t = await loadTemplate(url, height);
    if (!t) return false;
    this.model = cloneScene(t.scene);
    if (tint || skin) {
      // Per-clone variation: skin tone on the skin material, a new colour on the clothes.
      this.model.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        m.material = mats.map((mm) => {
          const c = (mm as THREE.MeshStandardMaterial).clone();
          const n = mm.name.toLowerCase();
          if (/skin/.test(n)) { if (skin) c.color.copy(skin); }
          else if (tint && !/eye|hair|brow|black|grey|white|beard|mouth|teeth/.test(n)) c.color.lerp(tint, 0.7);
          return c;
        }) as any;
        if ((m.material as THREE.Material[]).length === 1) m.material = (m.material as THREE.Material[])[0];
      });
    }
    this.root.add(this.model);
    this.map = mapSkeleton(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of t.clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.ragdoll = new Ragdoll(this.physics, this.map);
    this.play('Idle_Loop', 0);
    this.ready = true;
    return true;
  }

  has(name: ClipName) { return this.actions.has(name); }

  play(name: ClipName, fade = 0.2, opts: { once?: boolean; speed?: number; restart?: boolean } = {}) {
    const a = this.actions.get(name);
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

  update(dt: number) {
    if (!this.ready) return;
    this.root.rotation.y = this.yaw;
    if (this.ragdoll.active) {
      this.ragdoll.sync();
    } else {
      this.mixer.update(dt);
    }
  }

  /** Switch to physics. velocity = current movement, impulse = the hit. */
  goRagdoll(velocity: THREE.Vector3, impulse?: THREE.Vector3, at?: THREE.Vector3) {
    if (!this.ready || this.ragdoll.active) return;
    this.mixer.stopAllAction();
    this.current = undefined; this.currentName = '';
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
