import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadGLTF } from '../core/Assets';
import { SHARED, type LeadClip, type MoveSet } from './MoveSets';
import { Restyler } from './Restyle';
import type { Step } from './Gait';
import { makeSource, mapSkeleton, retargetClips, type AnimSource, type SlotMap } from './Retarget';

/** Clips the game uses from the CC0 Universal Animation Library (Quaternius). */
export const CLIPS = [
  'Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land',
  'Punch_Jab', 'Punch_Cross', 'Hit_Chest', 'Hit_Head', 'Death01', 'Driving_Loop', 'Idle_Talking_Loop',
  'Interact', 'PickUp_Table', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Sitting_Idle_Loop', 'Dance_Loop',
  'Push_Loop', 'Roll', 'Walk_Formal_Loop', 'A_TPose',
  'Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Reload',
] as const;
/** Clips packed out of the CC0 Mesh2Motion library by tools/motion/pack.mjs (its list.json names them). */
export const MOVES = [
  'Walk_Back', 'Strafe_L', 'Strafe_R', 'Turn_L90', 'Turn_R90', 'Turn_L180', 'Turn_R180', 'Jump_Run', 'Jump_Air', 'Land_Hard',
  'Climb_1m', 'Climb_Ledge', 'Slide', 'Slide_Start', 'Slide_Exit', 'Fight_Idle', 'Fight_JabL', 'Fight_JabR', 'Fight_Hook', 'Kick_Front',
  'Kick_Side', 'Guard', 'Dodge_B', 'Dodge_L', 'Dodge_R', 'Hit_Back', 'Dizzy', 'Get_Up', 'Door_Open', 'Sit_Down',
  'Sit_Up', 'Idle_Arms', 'Idle_Phone', 'Idle_Listen', 'Idle_A', 'Idle_Subtle', 'Walk_Text', 'Walk_F', 'Walk_Happy', 'Walk_Easy',
  'Run_F', 'Wave', 'Nod', 'Refuse', 'Angry', 'Confused', 'Clap', 'Cheer', 'Sit_Talk',
  'Club_A', 'Club_B', 'Shove',
] as const;
/** those the crowd uses too; the rest are for the leads */
const CROWD_MOVES: string[] = ['Turn_L90', 'Turn_R90', 'Fight_Idle', 'Fight_JabL', 'Fight_JabR', 'Fight_Hook', 'Kick_Front', 'Guard', 'Dodge_B', 'Hit_Back', 'Dizzy', 'Get_Up', 'Idle_Arms', 'Idle_Phone', 'Idle_Listen', 'Idle_A', 'Idle_Subtle', 'Walk_Text', 'Walk_F', 'Walk_Happy', 'Walk_Easy', 'Run_F', 'Wave', 'Nod', 'Refuse', 'Angry', 'Confused', 'Clap', 'Sit_Down', 'Sit_Up', 'Sit_Talk'];
export type ClipName = (typeof CLIPS)[number] | (typeof MOVES)[number] | LeadClip;
/** Extra library clips that only the leads' own moves are built from. */
const LEAD_SOURCES = ['Punch_Enter'];

let source: Promise<AnimSource | null> | null = null;
const cache = new Map<string, THREE.AnimationClip[]>();

export function loadAnimSource() {
  if (!source) {
    source = loadGLTF('/assets/anim/AnimationLibrary_Godot_Standard.gltf').then((g) => (g ? makeSource(g, 'A_TPose') : null));
  }
  return source;
}

let moves: Promise<AnimSource | null> | null = null;
function loadMoves() { return (moves ??= loadGLTF('/assets/anim/moves.glb').then((g) => (g ? makeSource(g, 'Rest') : null))); }

/** Returns retargeted clips for a model, cached by skeleton signature so identical rigs bake only once. */
export async function clipsFor(model: THREE.Object3D, gltf?: GLTF, map?: SlotMap, lead = false): Promise<{ clips: THREE.AnimationClip[]; map: SlotMap }> {
  const [src, more] = await Promise.all([loadAnimSource(), loadMoves()]);
  const m = map ?? mapSkeleton(model, gltf);
  if (!src || !m.hips) return { clips: [], map: m };
  // clips carry the hips' height, so two bodies only share them if their legs are the same length (to 1 cm)
  model.updateMatrixWorld(true);
  const hipY = Math.round(m.hips.getWorldPosition(new THREE.Vector3()).y * 100);
  const sig = `${lead ? 'lead|' : ''}${hipY}|` + (Object.keys(m) as (keyof SlotMap)[]).sort().map((k) => `${k}:${m[k]!.name}`).join('|');
  let clips = cache.get(sig);
  if (!clips) {
    clips = retargetClips(src, model, m, 30, lead ? [...CLIPS, ...LEAD_SOURCES] : (CLIPS as unknown as string[]));
    if (more) clips.push(...retargetClips(more, model, m, 30, lead ? (MOVES as unknown as string[]) : CROWD_MOVES, true));
    cache.set(sig, clips);
  }
  return { clips, map: m };
}

/** How far through its rise and its way forward a climbing clip is at each moment, 0 to 1. */
export type Travel = (u: number) => [up: number, ahead: number];
/** Climbing clips move the hips over a wall of their own height. This takes the journey out of the clip, so that it can be made over any wall. */
function journey(c: THREE.AnimationClip, hips: string): Travel {
  const k = c.tracks.find((t) => t.name === `${hips}.position`)!, v = k.values, n = k.times.length, at = (i: number, a: number) => v[i * 3 + a], run = (a: number) => { const d = at(n - 1, a) - at(0, a), out: number[] = []; let top = 0; for (let i = 0; i < n; i++) { top = Math.max(top, Math.min(1, (at(i, a) - at(0, a)) / (d || 1))); out.push(top); } return { d, out }; }, y = run(1), z = run(2);
  for (let i = 0; i < n; i++) { v[i * 3 + 1] -= y.d * y.out[i]; v[i * 3 + 2] -= z.d * z.out[i]; }
  const pick = (o: number[], u: number) => { const x = Math.min(0.9999, Math.max(0, u)) * (n - 1), i = Math.floor(x); return o[i] + (o[i + 1] - o[i]) * (x - i); }; return (u) => [pick(y.out, u), pick(z.out, u)];
}
export const CLIMBS = ['Climb_1m', 'Climb_Ledge'] as const;

/** Clips that carry somebody over the ground, or stand between two that do. */
const STILL = ['Idle_Loop', 'Crouch_Idle_Loop', 'Fight_Idle'], GAITS = ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Fwd_Loop'], LEAD_GAITS = ['Walk_Back', 'Strafe_L', 'Strafe_R'], CROWD_GAITS = ['Walk_Formal_Loop', 'Walk_F', 'Walk_Happy', 'Walk_Easy', 'Walk_Text', 'Run_F'];
function measure(r: Restyler, clips: THREE.AnimationClip[], names: string[]) {
  const have = new Map(clips.map((c) => [c.name, c])), out = new Map<string, Step>(); for (const n of STILL) if (have.has(n)) out.set(n, { name: n, dur: have.get(n)!.duration, v: [0, 0], phase: 0 }); for (const n of names) if (have.has(n)) out.set(n, r.measure(n)); return out;
}

/** The library's clips with the crowd's own stance and walk in place of its fighters', and how each gait covers the ground. */
export async function crowdClips(model: THREE.Object3D, gltf: GLTF, map: SlotMap, style: MoveSet['style']) {
  const { clips } = await clipsFor(model, gltf, map); if (!clips.length) return { clips, steps: new Map<string, Step>(), travel: new Map<string, Travel>() }; const r = new Restyler(model, map, clips), own = new Map(Object.entries({ ...STRUCK, ...style }).filter(([n]) => clips.some((c) => c.name === n)).map(([n, p]) => [n, r.restyle(n, p)])), all = clips.map((c) => own.get(c.name) ?? c), steps = measure(r, all, [...GAITS, ...CROWD_GAITS]); r.done(); return { clips: all, steps, travel: new Map<string, Travel>() };
}

/** The library's people hardly notice a blow; ours do. */
const STRUCK: MoveSet['style'] = { Hit_Head: { from: 'Hit_Head', swing: { spine1: 1.9, spine2: 1.9, spine3: 1.9, neck: 1.7, head: 1.7, hips: 1.3 } }, Hit_Chest: { from: 'Hit_Chest', swing: { spine1: 2, spine2: 2, spine3: 2, head: 1.6, hips: 1.3 } } };
/** Sidesteps, backward steps and crouched steps in the library are tiny: longer ones, so that nobody has to patter. */
const LONGER: MoveSet['style'] = { ...STRUCK, Walk_Back: { from: 'Walk_Back', stride: 1.4 }, Strafe_L: { from: 'Strafe_L', width: 1.45 }, Strafe_R: { from: 'Strafe_R', width: 1.45 }, Crouch_Fwd_Loop: { from: 'Crouch_Fwd_Loop', stride: 1.5 } };

/** A lead's clips: the library's, with their own idle, gaits, blows and fidgets in place of the shared ones. */
export async function leadClips(model: THREE.Object3D, gltf: GLTF, map: SlotMap, set: MoveSet) {
  const { clips } = await clipsFor(model, gltf, map, true);
  if (!clips.length) return { clips, steps: new Map<string, Step>(), travel: new Map<string, Travel>() };
  const r = new Restyler(model, map, clips), own = new Map<string, THREE.AnimationClip>();
  for (const [name, pose] of Object.entries({ ...LONGER, ...set.style })) own.set(name, r.restyle(name, pose));
  for (const [name, move] of Object.entries({ ...SHARED, ...set.moves })) own.set(name, r.move(name, move));
  const all = [...clips.filter((c) => !own.has(c.name) && !LEAD_SOURCES.includes(c.name)), ...own.values()], steps = measure(r, all, [...GAITS, ...LEAD_GAITS]); r.done();
  const travel = new Map(all.filter((c) => (CLIMBS as readonly string[]).includes(c.name)).map((c) => [c.name, journey(c, map.hips!.name)]));
  return { clips: all, steps, travel };
}
