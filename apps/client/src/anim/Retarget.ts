import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Retargets animation clips between humanoid skeletons with different bone names, proportions and rest poses.
 *
 * Method (world-space delta transfer):
 *   for each mapped bone, deltaWorld(t) = srcWorld(t) * srcRefWorld^-1
 *   tgtWorld(t) = F * deltaWorld(t) * F^-1 * tgtRestWorld        (F aligns the two characters' facing frames)
 *   tgtLocal(t) = tgtParentWorld(t)^-1 * tgtWorld(t)
 * This works as long as both reference poses are roughly the same pose (T-pose / A-pose).
 */

export type Slot =
  | 'hips' | 'spine1' | 'spine2' | 'spine3' | 'neck' | 'head'
  | 'shoulderL' | 'upperarmL' | 'forearmL' | 'handL' | 'shoulderR' | 'upperarmR' | 'forearmR' | 'handR'
  | 'thighL' | 'shinL' | 'footL' | 'toeL' | 'thighR' | 'shinR' | 'footR' | 'toeR';

export type SlotMap = Partial<Record<Slot, THREE.Bone>>;

function sideOf(n: string): 'L' | 'R' | '' {
  if (/left/.test(n) || /(^|[._\s-])l($|[._\s-]|\d)/.test(n) || /[._-]l$/.test(n)) return 'L';
  if (/right/.test(n) || /(^|[._\s-])r($|[._\s-]|\d)/.test(n) || /[._-]r$/.test(n)) return 'R';
  return '';
}

function baseOf(n: string) {
  return n
    .replace(/left|right/g, '')
    .replace(/(^|[._\s-])[lr](?=$|[._\s-]|\d)/g, '$1')
    .replace(/[._\s:-]/g, '');
}

const BASE_TO_SLOT: Record<string, string> = {
  hips: 'hips', pelvis: 'hips', hip: 'hips',
  neck: 'neck', neck01: 'neck', neck1: 'neck', head: 'head',
  shoulder: 'shoulder', clavicle: 'shoulder',
  upperarm: 'upperarm', arm: 'upperarm', upperarm01: 'upperarm',
  forearm: 'forearm', lowerarm: 'forearm', elbow: 'forearm',
  hand: 'hand', wrist: 'hand',
  thigh: 'thigh', upperleg: 'thigh', upleg: 'thigh',
  shin: 'shin', lowerleg: 'shin', leg: 'shin', calf: 'shin', knee: 'shin',
  foot: 'foot', ankle: 'foot',
  toe: 'toe', toes: 'toe', toebase: 'toe', ball: 'toe',
};

/** Raw (unsanitised) glTF node names, which keep the ".L"/".R" suffixes that three.js strips. */
function rawNames(gltf: GLTF): Map<THREE.Object3D, string> {
  const out = new Map<THREE.Object3D, string>();
  const json = (gltf.parser as any).json;
  for (const [obj, assoc] of (gltf.parser as any).associations as Map<THREE.Object3D, { nodes?: number }>) {
    if (assoc?.nodes !== undefined && json.nodes[assoc.nodes]?.name) out.set(obj, json.nodes[assoc.nodes].name);
  }
  return out;
}

/** Map a model's bones to humanoid slots using names, then fill the spine chain by hierarchy. */
export function mapSkeleton(root: THREE.Object3D, gltf?: GLTF): SlotMap {
  const raw = gltf ? rawNames(gltf) : new Map();
  const map: SlotMap = {};
  const bones: THREE.Bone[] = [];
  root.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });

  for (const b of bones) {
    const n0 = (raw.get(b) ?? b.name).toLowerCase().replace(/mixamorig\d*:?|^def[-_]|^bip\d*[_ ]?|^armature[_|]?/g, '');
    const side = sideOf(n0);
    const base = baseOf(n0);
    const s = BASE_TO_SLOT[base];
    if (!s) continue;
    const needsSide = !['hips', 'neck', 'head'].includes(s);
    if (needsSide && !side) continue;
    const slot = (needsSide ? s + side : s) as Slot;
    if (!map[slot]) map[slot] = b; // first (closest to root) wins
  }
  // Spine chain = bones strictly between hips and neck (or head)
  const top = map.neck ?? map.head;
  if (map.hips && top) {
    const chain: THREE.Bone[] = [];
    let p = top.parent;
    while (p && p !== map.hips) { if ((p as THREE.Bone).isBone) chain.unshift(p as THREE.Bone); p = p.parent; }
    if (p === map.hips && chain.length) {
      const slots: Slot[] = ['spine1', 'spine2', 'spine3'];
      if (chain.length === 1) map.spine1 = map.spine3 = chain[0];
      else if (chain.length === 2) { map.spine1 = chain[0]; map.spine3 = chain[1]; }
      else { map.spine1 = chain[0]; map.spine2 = chain[Math.floor(chain.length / 2)]; map.spine3 = chain[chain.length - 1]; }
      void slots;
    }
  }
  return map;
}

/** Orthonormal "body frame" (right, up, forward) from a skeleton's current pose. */
function bodyFrame(map: SlotMap): THREE.Quaternion {
  const p = (b?: THREE.Bone) => (b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld) : null);
  const l = p(map.thighL) ?? p(map.upperarmL), r = p(map.thighR) ?? p(map.upperarmR);
  const hips = p(map.hips), head = p(map.head) ?? p(map.neck);
  if (!l || !r || !hips || !head) return new THREE.Quaternion();
  const right = new THREE.Vector3().subVectors(r, l).normalize();
  const up = new THREE.Vector3().subVectors(head, hips).normalize();
  const fwd = new THREE.Vector3().crossVectors(right, up).normalize();
  up.crossVectors(fwd, right).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd));
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const worldQuat = (o: THREE.Object3D, out = new THREE.Quaternion()) => { o.matrixWorld.decompose(_v, out, _s); return out; };

export interface AnimSource { root: THREE.Object3D; map: SlotMap; clips: THREE.AnimationClip[]; refClip?: THREE.AnimationClip }

export function makeSource(gltf: GLTF, refClipName?: string): AnimSource {
  const root = gltf.scene;
  return {
    root, map: mapSkeleton(root, gltf), clips: gltf.animations,
    refClip: refClipName ? gltf.animations.find((c) => c.name === refClipName) : undefined,
  };
}

/** leg bones and the joint each one points at */
const NEXT: Partial<Record<Slot, Slot>> = { thighL: 'shinL', shinL: 'footL', thighR: 'shinR', shinR: 'footR' };
const ARMS: Partial<Record<Slot, Slot>> = { upperarmL: 'forearmL', forearmL: 'handL', upperarmR: 'forearmR', forearmR: 'handR' };

/**
 * Standing clips from the library are fighting stances, feet well apart. A student waiting for a keke
 * stands easy, so their legs are eased this far back toward straight and the hips raised to suit.
 */
const STAND_EASY: Record<string, number> = { Idle_Loop: 0.68, Idle_Talking_Loop: 0.68 };
const LEG = new Set<Slot>(['thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']);

/** Bakes all source clips onto `target` (a freshly loaded model in bind pose). fps controls sampling. `arms`: the two rest poses hold their arms differently. */
export function retargetClips(src: AnimSource, target: THREE.Object3D, tmap: SlotMap, fps = 30, only?: string[], arms = false): THREE.AnimationClip[] {
  const sRoot = src.root;
  const mixer = new THREE.AnimationMixer(sRoot);

  // --- reference poses
  sRoot.position.set(0, 0, 0); sRoot.quaternion.identity(); sRoot.updateMatrixWorld(true);
  if (src.refClip) { mixer.clipAction(src.refClip).play(); mixer.setTime(0); }
  sRoot.updateMatrixWorld(true);
  const slots = (Object.keys(tmap) as Slot[]).filter((s) => src.map[s]);
  const sRef = new Map<Slot, THREE.Quaternion>();
  for (const s of slots) sRef.set(s, worldQuat(src.map[s]!));
  const limbDir = (map: SlotMap, s: Slot) => {
    const next = NEXT[s] ?? (arms ? ARMS[s] : undefined), a = map[s], b = next && map[next]; if (!a || !b) return null;
    return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(a.matrixWorld)).normalize();
  };
  const sDir = new Map(slots.map((s) => [s, limbDir(src.map, s)] as const));
  const sFrame = bodyFrame(src.map);
  const sHipsRef = new THREE.Vector3().setFromMatrixPosition(src.map.hips!.matrixWorld);
  mixer.stopAllAction();

  const tPrevPos = target.position.clone(), tPrevQuat = target.quaternion.clone(), tPrevScale = target.scale.clone();
  target.position.set(0, 0, 0); target.quaternion.identity(); target.updateMatrixWorld(true);
  const tRest = new Map<Slot, THREE.Quaternion>();
  for (const s of slots) tRest.set(s, worldQuat(tmap[s]!));
  const tFrame = bodyFrame(tmap);
  const tHipsRest = new THREE.Vector3().setFromMatrixPosition(tmap.hips!.matrixWorld);
  const hipScale = tHipsRest.y / Math.max(sHipsRef.y, 1e-4);
  const F = tFrame.clone().multiply(sFrame.clone().invert());
  const Finv = F.clone().invert();

  // The two reference poses differ (one model stands with its feet apart): turn each target leg bone to
  // point the way the source's does, or that spread is added to every clip.
  for (const s of slots) {
    const from = limbDir(tmap, s), to = sDir.get(s); if (!from || !to) continue;
    tRest.get(s)!.premultiply(new THREE.Quaternion().setFromUnitVectors(from, to.clone().applyQuaternion(F)));
  }

  const ankleRest = tmap.footL ? new THREE.Vector3().setFromMatrixPosition(tmap.footL.matrixWorld).y : 0;
  // Target bones in hierarchy order (parents before children)
  const tBones: THREE.Bone[] = [];
  target.traverse((o) => { if ((o as THREE.Bone).isBone) tBones.push(o as THREE.Bone); });
  const slotOf = new Map<THREE.Bone, Slot>();
  for (const s of slots) slotOf.set(tmap[s]!, s);
  const restLocal = new Map<THREE.Bone, THREE.Quaternion>(tBones.map((b) => [b, b.quaternion.clone()]));
  const hipsParentWorldInv = new THREE.Matrix4().copy(tmap.hips!.parent!.matrixWorld).invert();
  const hipsRestLocalPos = tmap.hips!.position.clone();

  const out: THREE.AnimationClip[] = [];
  for (const clip of src.clips) {
    if (only && !only.includes(clip.name)) continue;
    const action = mixer.clipAction(clip); action.reset().play();
    const frames = Math.max(2, Math.round(clip.duration * fps) + 1);
    const times = new Float32Array(frames);
    const qData = new Map<THREE.Bone, Float32Array>();
    for (const b of tBones) if (slotOf.has(b)) qData.set(b, new Float32Array(frames * 4));
    const hipsPos = new Float32Array(frames * 3);
    const tWorld = new Map<THREE.Object3D, THREE.Quaternion>();
    const ease = STAND_EASY[clip.name] ?? 0, identity = new THREE.Quaternion();
    const parentWorldOfRoot = worldQuat(tmap.hips!.parent ?? target);

    for (let f = 0; f < frames; f++) {
      const t = Math.min((f / (frames - 1)) * clip.duration, clip.duration - 1e-4);
      times[f] = (f / (frames - 1)) * clip.duration;
      mixer.setTime(t);
      sRoot.updateMatrixWorld(true);
      tWorld.clear();
      for (const b of tBones) {
        const parent = b.parent!;
        const pw = tWorld.get(parent) ?? (parent === target ? new THREE.Quaternion() : worldQuat(parent));
        const s = slotOf.get(b);
        let w: THREE.Quaternion;
        if (s) {
          const delta = worldQuat(src.map[s]!, _q).multiply(sRef.get(s)!.clone().invert());
          const d = F.clone().multiply(delta).multiply(Finv);
          if (ease && LEG.has(s)) d.slerp(identity, ease);
          w = d.multiply(tRest.get(s)!);
          const local = pw.clone().invert().multiply(w);
          local.toArray(qData.get(b)!, f * 4);
        } else {
          w = pw.clone().multiply(restLocal.get(b)!);
        }
        tWorld.set(b, w);
      }
      // hips translation: rest position + scaled source displacement
      const sh = new THREE.Vector3().setFromMatrixPosition(src.map.hips!.matrixWorld).sub(sHipsRef).applyQuaternion(F).multiplyScalar(hipScale);
      if (ease) {
        // stand on the longer leg: hips sit as high above the ankle as that leg now reaches
        let reach = 0;
        for (const side of ['L', 'R'] as const) {
          const th = tmap[`thigh${side}`], shin = tmap[`shin${side}`], foot = tmap[`foot${side}`]; if (!th || !shin || !foot) continue;
          const seg = (child: THREE.Bone, w: THREE.Quaternion) => -child.position.clone().multiply(new THREE.Vector3().setFromMatrixScale(child.parent!.matrixWorld)).applyQuaternion(w).y;
          reach = Math.max(reach, seg(shin, tWorld.get(th)!) + seg(foot, tWorld.get(shin)!) + tHipsRest.y - new THREE.Vector3().setFromMatrixPosition(th.matrixWorld).y);
        }
        if (reach) sh.y = reach + ankleRest - tHipsRest.y;
      }
      const wp = tHipsRest.clone().add(sh).applyMatrix4(hipsParentWorldInv);
      void parentWorldOfRoot; void hipsRestLocalPos;
      wp.toArray(hipsPos, f * 3);
    }
    action.stop();
    const tracks: THREE.KeyframeTrack[] = [];
    for (const [b, data] of qData) tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, data));
    tracks.push(new THREE.VectorKeyframeTrack(`${tmap.hips!.name}.position`, times, hipsPos));
    out.push(new THREE.AnimationClip(clip.name, clip.duration, tracks));
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(sRoot);
  target.position.copy(tPrevPos); target.quaternion.copy(tPrevQuat); target.scale.copy(tPrevScale);
  target.updateMatrixWorld(true);
  return out;
}
