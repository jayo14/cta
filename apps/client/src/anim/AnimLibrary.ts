import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadGLTF } from '../core/Assets';
import { makeSource, mapSkeleton, retargetClips, type AnimSource, type SlotMap } from './Retarget';

/** Clips the game uses from the CC0 Universal Animation Library (Quaternius). */
export const CLIPS = [
  'Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land',
  'Punch_Jab', 'Punch_Cross', 'Hit_Chest', 'Hit_Head', 'Death01', 'Driving_Loop', 'Idle_Talking_Loop',
  'Interact', 'PickUp_Table', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Sitting_Idle_Loop', 'Dance_Loop',
  'Push_Loop', 'Roll', 'Walk_Formal_Loop', 'A_TPose',
  'Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Reload',
] as const;
export type ClipName = (typeof CLIPS)[number];

let source: Promise<AnimSource | null> | null = null;
const cache = new Map<string, THREE.AnimationClip[]>();

export function loadAnimSource() {
  if (!source) {
    source = loadGLTF('/assets/anim/AnimationLibrary_Godot_Standard.gltf').then((g) => (g ? makeSource(g, 'A_TPose') : null));
  }
  return source;
}

/** Returns retargeted clips for a model, cached by skeleton signature so identical rigs bake only once. */
export async function clipsFor(model: THREE.Object3D, gltf?: GLTF, map?: SlotMap): Promise<{ clips: THREE.AnimationClip[]; map: SlotMap }> {
  const src = await loadAnimSource();
  const m = map ?? mapSkeleton(model, gltf);
  if (!src || !m.hips) return { clips: [], map: m };
  // clips carry the hips' height, so two bodies only share them if their legs are the same length (to 1 cm)
  model.updateMatrixWorld(true);
  const hipY = Math.round(m.hips.getWorldPosition(new THREE.Vector3()).y * 100);
  const sig = `${hipY}|` + (Object.keys(m) as (keyof SlotMap)[]).sort().map((k) => `${k}:${m[k]!.name}`).join('|');
  let clips = cache.get(sig);
  if (!clips) {
    clips = retargetClips(src, model, m, 30, CLIPS as unknown as string[]);
    cache.set(sig, clips);
  }
  return { clips, map: m };
}
