import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { ease } from '../actors/NPC';
import { palette } from '../people/People';
import { PERSON, TEXELS } from '../people/Assemble';
import { personMaterial } from '../people/Material';
import { cast, dice, recolour, type Role } from '../people/Looks';
import type { Spec } from '../people/Spec';
import { dressForConvocation, GRADUAND } from '../actors/Gown';
import { solveLimb } from '../anim/Restyle';
import type { Physics } from '../physics/Physics';

/** What the crowd is doing. `film`: phones up. `rise`: getting to their feet, one after another. `wait`, `chat`, `read` are for a line of people. */
export type Mood = 'sit' | 'clap' | 'film' | 'rise' | 'stand' | 'wait' | 'chat' | 'read';
export interface Seat { x: number; y: number; z: number; yaw: number }

const rest = () => new Promise<void>((r) => setTimeout(r));
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Who can be in the crowd: how they are cast, and whether they wear the gown. */
type Kind0 = { role: Role; sex: 'male' | 'female'; gown?: boolean; day?: number };
const HALL = (n: number): Kind0[] => [...Array.from({ length: n }, (_, i): Kind0 => ({ role: 'student', sex: i % 2 ? 'female' : 'male', gown: true })), ...(['elder', 'elder', 'staff', 'elder'] as Role[]).map((role, i): Kind0 => ({ role, sex: i % 2 ? 'male' : 'female', day: 5 }))];
const LINE = (n: number): Kind0[] => Array.from({ length: n }, (_, i): Kind0 => ({ role: 'student', sex: i % 2 ? 'female' : 'male' }));
/** hair that a mortarboard sits on */
const UNDER_CAP = { male: ['low_cut', 'fade', 'waves', 'all_back'], female: ['all_back_long', 'all_back', 'bone_straight', 'low_bun', 'feed_in', 'bob'] };
/** What goes under a gown: a plain office shirt, dark trousers or a skirt, proper shoes. */
export function forGown(s: Spec): Spec {
  const f = s.sex === 'female', n = Math.abs(Math.round(s.height * 1000) + s.face[0]), hair = UNDER_CAP[s.sex].includes(s.hair.id) ? s.hair : { ...s.hair, id: UNDER_CAP[s.sex][n % UNDER_CAP[s.sex].length] };
  return { ...s, hair, wear: [{ id: 'shirt_tuck', a: 0xf1efe9, t: 0xe8e6e0 }, f && n % 2 ? { id: 'skirt_pencil', a: 0x17181b, t: 0x17120f } : { id: 'trousers_office', a: 0x17181b, t: 0x17120f }, f ? { id: 'flats', a: 0x17181b, b: 0x1a1512, c: 0xc9a85a, t: 0x8a7060, gloss: 0.5 } : { id: 'loafer', a: 0x15110f, b: 0x100d0c, c: 0xc0a060, t: 0x4a3527, gloss: 0.75 }, ...s.wear.filter((w) => /^(glasses|watch|studs|drops|hoops)/.test(w.id))] };
}

/** Put the hands where a clap needs them: `gap` metres between the palms, in front of the chest. */
export function clapHands(h: Humanoid, gap: number) {
  const { upperarmL, upperarmR, forearmL, forearmR, handL, handR, spine3 } = h.map; if (!upperarmL || !upperarmR || !forearmL || !forearmR || !handL || !handR || !spine3) return;
  h.root.updateMatrixWorld(true);
  const q = h.root.getWorldQuaternion(new THREE.Quaternion()), at = (b: THREE.Object3D) => b.getWorldPosition(v3(0, 0, 0)), a = at(upperarmL), b = at(upperarmR), mid = a.clone().add(b).multiplyScalar(0.5), k = a.distanceTo(b) / 0.36;
  const front = v3(0, -0.13 * k, 0.33 * k).applyQuaternion(q).add(mid), side = v3(1, 0, 0).applyQuaternion(q);
  solveLimb(upperarmL, forearmL, handL, front.clone().addScaledVector(side, gap / 2 + 0.03), v3(0.75, -1, -0.2).applyQuaternion(q));
  solveLimb(upperarmR, forearmR, handR, front.clone().addScaledVector(side, -gap / 2 - 0.03), v3(-0.75, -1, -0.2).applyQuaternion(q));
}
/** Right hand up in front of the face, holding a phone out. */
export function holdPhone(h: Humanoid) {
  const { upperarmR, forearmR, handR, head } = h.map; if (!upperarmR || !forearmR || !handR || !head) return;
  h.root.updateMatrixWorld(true); const q = h.root.getWorldQuaternion(new THREE.Quaternion()), p = head.getWorldPosition(v3(0, 0, 0));
  solveLimb(upperarmR, forearmR, handR, p.add(v3(-0.1, 0.1, 0.36).applyQuaternion(q)), v3(-0.8, -1, 0).applyQuaternion(q));
}

/** Right hand at the chest with a phone in it, and the eyes on the phone. */
export function readPhone(h: Humanoid) {
  const { upperarmR, forearmR, handR, spine3 } = h.map; if (!upperarmR || !forearmR || !handR || !spine3) return;
  h.root.updateMatrixWorld(true); const q = h.root.getWorldQuaternion(new THREE.Quaternion()), p = spine3.getWorldPosition(v3(0, 0, 0));
  solveLimb(upperarmR, forearmR, handR, p.add(v3(-0.06, 0.02, 0.3).applyQuaternion(q)), v3(-0.7, -1, -0.2).applyQuaternion(q)); nod(h, 0.42);
}

const X = v3(1, 0, 0), Y = v3(0, 1, 0);
/** Tip the head by `down` and turn it by `left` radians, on top of the clip. */
export function nod(h: Humanoid, down: number, left = 0) {
  const { head, neck } = h.map; if (!head) return; const root = h.root.getWorldQuaternion(new THREE.Quaternion());
  for (const [b, k] of [[neck, 0.4], [head, 0.6]] as const) {
    if (!b) continue; b.updateWorldMatrix(true, false); const p = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(root); // the body's axes, seen from the bone's parent
    b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(X.clone().applyQuaternion(p), down * k)).premultiply(new THREE.Quaternion().setFromAxisAngle(Y.clone().applyQuaternion(p), left * k));
  }
}

/** Frozen poses of one dressed figure, blended two at a time on the graphics card. */
interface Baked { index: THREE.BufferAttribute; still: Record<string, THREE.BufferAttribute>; pos: Float32Array[]; nor: Float32Array[]; mat: THREE.MeshStandardMaterial }
const STILL = ['uv', 'pUv', 'pMetre', 'pInfo', 'pAux'];

function bake(mesh: THREE.Mesh, root: THREE.Object3D, poses: Map<number, () => void>): Baked {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, skin = mesh as THREE.SkinnedMesh, src = g.index, total = src?.count ?? P.count, to = new Int32Array(P.count).fill(-1), from: number[] = [], idx = new Uint32Array(total);
  for (let i = 0; i < total; i++) { const k = src ? src.getX(i) : i; if (to[k] < 0) { to[k] = from.length; from.push(k); } idx[i] = to[k]; } // only the points still in use are kept
  const n = from.length, still: Baked['still'] = {};
  for (const name of STILL) { const a = g.attributes[name] as THREE.BufferAttribute | undefined; if (!a) continue; const w = a.itemSize, o = new (a.array.constructor as Float32ArrayConstructor)(n * w); for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) o[i * w + c] = a.array[from[i] * w + c]; still[name] = new THREE.BufferAttribute(o, w, a.normalized); }
  const pos: Float32Array[] = [], nor: Float32Array[] = [], inv = new THREE.Matrix4(), M = new THREE.Matrix4(), B = new THREE.Matrix4(), p = P.array, q = N.array, ps = P.itemSize, ns = N.itemSize, J = g.attributes.skinIndex?.array, W = g.attributes.skinWeight?.array;
  for (const [k, pose] of poses) {
    pose(); root.updateMatrixWorld(true); M.multiplyMatrices(inv.copy(root.matrixWorld).invert(), mesh.matrixWorld);
    let E: Float32Array; if (skin.isSkinnedMesh) { const s = skin.skeleton; s.update(); M.multiply(skin.bindMatrixInverse); E = new Float32Array(s.bones.length * 16); for (let b = 0; b < s.bones.length; b++) B.fromArray(s.boneMatrices as unknown as number[], b * 16).premultiply(M).multiply(skin.bindMatrix).toArray(E, b * 16); } else E = new Float32Array(M.elements);
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3), m = new Float32Array(16);
    for (let i = 0; i < n; i++) {
      const f = from[i]; let e = E, at = 0;
      if (skin.isSkinnedMesh) { m.fill(0); let sum = 0; for (let c = 0; c < 4; c++) sum += W[f * 4 + c]; for (let c = 0; c < 4; c++) { const w = W[f * 4 + c] / sum; if (!w) continue; const o = J[f * 4 + c] * 16; for (let x = 0; x < 16; x++) m[x] += E[o + x] * w; } e = m; at = 0; }
      const x = p[f * ps], y = p[f * ps + 1], z = p[f * ps + 2], u = q[f * ns], v = q[f * ns + 1], w = q[f * ns + 2];
      a[i * 3] = e[at] * x + e[at + 4] * y + e[at + 8] * z + e[at + 12]; a[i * 3 + 1] = e[at + 1] * x + e[at + 5] * y + e[at + 9] * z + e[at + 13]; a[i * 3 + 2] = e[at + 2] * x + e[at + 6] * y + e[at + 10] * z + e[at + 14];
      const nx = e[at] * u + e[at + 4] * v + e[at + 8] * w, ny = e[at + 1] * u + e[at + 5] * v + e[at + 9] * w, nz = e[at + 2] * u + e[at + 6] * v + e[at + 10] * w, l = 1 / (Math.hypot(nx, ny, nz) || 1); b[i * 3] = nx * l; b[i * 3 + 1] = ny * l; b[i * 3 + 2] = nz * l;
    }
    pos[k] = a; nor[k] = b;
  }
  return { index: new THREE.BufferAttribute(n > 65535 ? idx : new Uint16Array(idx), 1), still, pos, nor, mat: (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial };
}

/** pose pairs: seated, clapping seated, phone up, rising, clapping on their feet, then standing in a line: waiting, talking, on the phone */
const PAIR: Record<Mood, [number, number]> = { sit: [0, 1], clap: [2, 3], film: [4, 5], rise: [0, 6], stand: [6, 7], wait: [8, 9], chat: [10, 11], read: [12, 13] };
const IN_HALL: Mood[] = ['sit', 'clap', 'film', 'rise', 'stand'], IN_LINE: Mood[] = ['wait', 'chat', 'read'];
/** how the two poses are mixed: 0 slowly, 1 as fast as clapping, 2 once from the first to the second, 3 as fast as hands move in talk */
const PACE: Record<Mood, number> = { sit: 0, clap: 1, film: 0, rise: 2, stand: 1, wait: 0, chat: 3, read: 0 };
const clock = { value: 0 };

/** The blend between two poses, and the shade between rows. `deep`: how much daylight reaches laps and feet there. */
function blend(s: Parameters<THREE.Material['onBeforeCompile']>[0], mode: { value: number }, deep: number) {
  s.uniforms.uT = clock; s.uniforms.uMode = mode; s.uniforms.uDeep = { value: deep };
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 posB, norB, aBeat; uniform float uT; uniform int uMode; varying float vLow;
      float beat() { if (uMode == 0) return 0.5 + 0.5 * sin(uT * 0.7 * aBeat.y + aBeat.x); if (uMode == 2) return smoothstep(0.0, 0.85, uT - aBeat.z); if (uMode == 3) return 0.5 + 0.5 * sin(uT * 2.6 * aBeat.y + aBeat.x) * sin(uT * 1.1 + aBeat.x * 2.0); return smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(uT * 21.0 * aBeat.y + aBeat.x)); }`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, norB, beat()));')
    .replace('#include <begin_vertex>', 'vec3 transformed = mix(position, posB, beat()); vLow = transformed.y;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow; uniform float uDeep;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(uDeep, 1.0, smoothstep(0.1, 0.95, vLow));');
}
/** Gowns and caps. */
function crowdMaterial(m: THREE.MeshStandardMaterial, mode: { value: number }, deep: number) { const c = m.clone(); c.name = 'audience'; c.side = m.side; c.onBeforeCompile = (s) => blend(s, mode, deep); c.customProgramCacheKey = () => 'audience'; return c; }

type Lod = 0 | 1 | 2;
interface Kind { h: Humanoid; gown: boolean; parts: (Baked[] | null)[]; colours: THREE.DataTexture; people: Person[]; meshes: Map<string, THREE.InstancedMesh[]>; phone: THREE.Matrix4 }
interface Person { m: THREE.Matrix4; at: THREE.Vector3; kind: number; row: number; mood: Mood; delay: number; beat: number; pace: number; shade: number; out: boolean; seat: Seat; lod: Lod }
const ACROSS = TEXELS - PERSON;
/** Under a gown only the skin, the hair and the lips differ. */
function onlySkin(s: Spec, seed: number): Spec { const r = recolour(s, seed), d = dice(seed); d(); return { ...r, wear: s.wear }; }

/**
 * A hall full of people, or a long line of them. Each kind of person is dressed and posed once and drawn many times,
 * in three levels of detail, so three hundred of them cost about as much as a few. Everybody has their own skin and cloth colours.
 */
export class Audience {
  group = new THREE.Group();
  private people: Person[] = [];
  private kinds: Kind[] = [];
  private phones!: THREE.InstancedMesh; private physics!: Physics; private gone = false; private look = 0;
  /** the camera, for choosing how finely somebody is drawn */
  eye: THREE.PerspectiveCamera | null = null;
  /** how many may be drawn in full, and how many after them in the middle version */
  budget: [number, number] = [8, 46];

  /** `line`: out in the daylight, in everyday clothes, on their feet. `kinds`: how many different people to make */
  constructor(private line = false, private kindsWanted = 10) {}

  async build(physics: Physics, seats: Seat[], guest: (s: Seat) => boolean) {
    this.physics = physics; const kinds = (this.line ? LINE : HALL)(Math.min(this.kindsWanted, Math.max(4, seats.length))), seed = Math.floor(Math.random() * 1e6);
    for (const [i, k] of kinds.entries()) { // one after another, so that nothing stands still for long
      let s = cast(k.role, k.sex, seed + i * 97, { day: k.day ?? 2, strict: true, ease }); if (k.gown) s = forGown(s); const h = new Humanoid(physics); if (this.gone || !(await h.dress(s))) { if (this.gone) return; continue; }
      this.kinds.push({ h, gown: !!k.gown, parts: [null, null, null], colours: null as never, people: [], meshes: new Map(), phone: new THREE.Matrix4() });
    }
    const gowned = this.kinds.flatMap((k, i) => (k.gown ? [i] : [])), plain = this.kinds.flatMap((k, i) => (k.gown ? [] : [i])); let last = -1; if (!this.kinds.length) return;
    seats.forEach((s, i) => {
      const from = (guest(s) ? plain : gowned).length ? (guest(s) ? plain : gowned) : [...plain, ...gowned]; let kind = from[(i * 7 + Math.floor(Math.random() * from.length)) % from.length]; if (kind === last) kind = from[(from.indexOf(kind) + 1) % from.length]; last = kind; // no twins side by side
      const k = 0.97 + Math.random() * 0.06, what = Math.random(), mood: Mood = !this.line ? 'sit' : what < 0.2 ? 'chat' : what < 0.42 ? 'read' : 'wait';
      const yaw = s.yaw + (mood === 'chat' ? Math.PI * 0.86 * (what < 0.1 ? 1 : -1) : 0) + (Math.random() - 0.5) * (this.line ? 0.6 : 0.28); // whoever talks has turned round to the person behind
      const m = new THREE.Matrix4().compose(v3(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), v3(k, k, k));
      const p: Person = { m, at: v3(s.x, s.y + 1.2, s.z), kind, row: this.kinds[kind].people.length, mood, delay: 0, beat: Math.random() * 6.28, pace: 0.8 + Math.random() * 0.4, shade: 0.88 + Math.random() * 0.12, out: false, seat: s, lod: 2 }; this.people.push(p); this.kinds[kind].people.push(p);
    });
    for (const k of this.kinds) { // everybody's own colours, one row each
      const d = k.h.person!.dressed, rows = Math.max(1, k.people.length), sheet = new Float32Array(ACROSS * rows * 4); for (let r = 0; r < rows; r++) sheet.set(r ? palette(k.gown ? onlySkin(d.spec, seed + r) : recolour(d.spec, seed + r * 31 + k.people.length), d.pieces, d.hair) : d.palette, r * ACROSS * 4);
      k.colours = new THREE.DataTexture(sheet, ACROSS, rows, THREE.RGBAFormat, THREE.FloatType); k.colours.needsUpdate = true;
    }
    this.phones = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.12).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: this.line ? 0x16181c : 0xbfd6ea, toneMapped: false, side: THREE.DoubleSide }), seats.length); this.phones.count = 0; this.phones.frustumCulled = false; this.group.add(this.phones);
    for (const k of this.kinds) { this.bakeKind(k, 2); await rest(); if (this.gone) return; } this.lay();
  }

  /** Dresses the figure at one level of detail and freezes the poses it needs. */
  private bakeKind(k: Kind, lod: Lod) {
    const h = k.h, person = h.person!; h.root.position.set(0, 0, 0); h.yaw = 0; person.build(lod); person.show(lod); const cut = k.gown ? dressForConvocation(h, GRADUAND, true) : null;
    // everybody looks up at the stage, and whoever stands does it in front of the chair, not in it
    const at = (clip: 'Sitting_Idle_Loop' | 'Idle_Loop', t: number) => { h.play(clip, 0, { restart: true }); h.mixer.setTime(t); h.update(0); h.model.position.z = clip === 'Idle_Loop' ? 0.4 : 0; nod(h, -0.2); };
    const on = (clip: 'Idle_Loop' | 'Idle_Talking_Loop', t: number) => { h.play(clip, 0, { restart: true }); h.mixer.setTime(t); h.update(0); };
    const poses = [() => at('Sitting_Idle_Loop', 0.2), () => { at('Sitting_Idle_Loop', 1.6); nod(h, 0.03, 0.24); }, () => { at('Sitting_Idle_Loop', 0.2); clapHands(h, 0.2); }, () => { at('Sitting_Idle_Loop', 0.2); clapHands(h, 0.015); },
      () => { at('Sitting_Idle_Loop', 0.2); holdPhone(h); }, () => { at('Sitting_Idle_Loop', 1); holdPhone(h); }, () => { at('Idle_Loop', 0.3); clapHands(h, 0.22); }, () => { at('Idle_Loop', 0.3); clapHands(h, 0.015); },
      () => { on('Idle_Loop', 0.2); nod(h, 0.02, -0.15); }, () => { on('Idle_Loop', 1.4); nod(h, 0.06, 0.3); }, () => on('Idle_Talking_Loop', 0.5), () => on('Idle_Talking_Loop', 1.5), () => { on('Idle_Loop', 0.2); readPhone(h); }, () => { on('Idle_Loop', 1.4); readPhone(h); }];
    const used = new Map((this.line ? IN_LINE : IN_HALL).flatMap((m) => PAIR[m].map((i) => [i, poses[i]] as const)));
    const meshes: THREE.Mesh[] = []; h.model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) meshes.push(m); });
    k.parts[lod] = meshes.map((m) => bake(m, h.root, used)); poses[this.line ? 12 : 4](); h.root.updateMatrixWorld(true);
    const hand = h.map.handR!.getWorldPosition(v3(0, 0, 0)); k.phone.makeRotationX(this.line ? 0.75 : -0.12).setPosition(hand.x, hand.y + (this.line ? 0.05 : 0.075), hand.z + 0.06);
    if (cut) { cut.geometry.dispose(); cut.removeFromParent(); const cap = h.map.head?.getObjectByName('cap') as THREE.Mesh | undefined; cap?.geometry.dispose(); cap?.removeFromParent(); } person.forget(lod);
  }

  private meshes(k: Kind, mood: Mood, lod: Lod) {
    const key = `${mood}${lod}`; let l = k.meshes.get(key); if (l) return l;
    const mode = { value: PACE[mood] }, [a, b] = PAIR[mood], n = k.people.length, deep = this.line ? 0.8 : 0.3;
    l = k.parts[lod]!.map((p) => {
      const g = new THREE.InstancedBufferGeometry(); g.setIndex(p.index); for (const [name, at] of Object.entries(p.still)) g.setAttribute(name, at);
      g.setAttribute('position', new THREE.BufferAttribute(p.pos[a], 3)); g.setAttribute('posB', new THREE.BufferAttribute(p.pos[b], 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor[a], 3)); g.setAttribute('norB', new THREE.BufferAttribute(p.nor[b], 3));
      g.setAttribute('aBeat', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      const m = new THREE.InstancedMesh(g, p.still.pInfo ? personMaterial(k.colours, (s) => blend(s, mode, deep)) : crowdMaterial(p.mat, mode, deep), n); m.castShadow = this.line; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.receiveShadow = true; this.group.add(m); return m;
    });
    k.meshes.set(key, l); return l;
  }

  /** Hand every person to the mesh of their kind, mood and level of detail. */
  private lay() {
    const c = new THREE.Color(); let ph = 0;
    for (const k of this.kinds) {
      for (const mood of this.line ? IN_LINE : IN_HALL) for (const lod of [0, 1, 2] as Lod[]) {
        if (!k.parts[lod]) continue; const who = k.people.filter((p) => p.mood === mood && !p.out && p.lod === lod); if (!who.length && !k.meshes.has(`${mood}${lod}`)) continue;
        for (const m of this.meshes(k, mood, lod)) {
          const beat = m.geometry.attributes.aBeat as THREE.InstancedBufferAttribute, row = m.geometry.attributes.aRow as THREE.InstancedBufferAttribute; m.count = who.length; m.visible = who.length > 0; m.boundingSphere = null;
          who.forEach((p, i) => { m.setMatrixAt(i, p.m); m.setColorAt(i, c.setScalar(p.shade)); beat.setXYZ(i, p.beat, p.pace, p.delay); row.setX(i, p.row); });
          m.instanceMatrix.needsUpdate = beat.needsUpdate = row.needsUpdate = true; m.instanceColor!.needsUpdate = true;
        }
      }
      for (const p of k.people) if (!p.out && (p.mood === 'film' || p.mood === 'read')) this.phones.setMatrixAt(ph++, new THREE.Matrix4().multiplyMatrices(p.m, k.phone));
    }
    this.phones.count = ph; this.phones.instanceMatrix.needsUpdate = true;
  }

  /** Who is near enough for the finer versions. A version that does not exist yet is made, one per picture. */
  private sort() {
    const cam = this.eye; if (!cam || !this.group.visible) return; const lens = Math.tan((cam.fov * Math.PI) / 360) / 0.577, eye = this.group.worldToLocal(cam.position.clone()); let changed = false, made = false;
    const far = this.people.map((p) => p.at.distanceTo(eye) * lens), order = [...this.people.keys()].filter((i) => !this.people[i].out).sort((a, b) => far[a] - far[b]), [first, second] = this.budget;
    order.forEach((i, rank) => {
      const p = this.people[i], d = far[i], want: Lod = rank < first && d < (p.lod === 0 ? 6 : 5.2) ? 0 : rank < first + second && d < (p.lod < 2 ? 21 : 19) ? 1 : 2, k = this.kinds[p.kind]; let got = want;
      if (!k.parts[got]) { if (!made) { made = true; this.bakeKind(k, got); } else got = k.parts[1] ? 1 : 2; } if (got !== p.lod) { p.lod = got; changed = true; }
    });
    if (changed) this.lay(); this.look = made ? 0.02 : 0.3;
  }

  private risen = 0;
  /** `share` of them do this and the rest just sit. `leave`: seats kept empty for the actors. */
  set(mood: Mood, share = 1, leave: (s: Seat) => boolean = () => false) {
    this.risen = 0; if (!this.phones) return; this.look = 0;
    for (const p of this.people) { p.mood = p.beat / 6.29 < share ? mood : 'sit'; p.out = leave(p.seat); if (mood === 'rise') { p.delay = clock.value + 0.2 + Math.random() * 2.6; this.risen = Math.max(this.risen, p.delay + 0.9); } }
    this.lay();
  }
  /** nobody left in the hall */
  clear() { this.group.visible = false; }
  dispose() {
    this.gone = true; this.group.removeFromParent(); for (const k of this.kinds) { k.h.dispose(); k.colours?.dispose(); }
    this.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }); 
  }
  update(dt: number) {
    clock.value += dt; if (this.phones && (this.look -= dt) <= 0) this.sort();
    if (this.risen && clock.value > this.risen) { this.risen = 0; for (const p of this.people) if (p.mood === 'rise') p.mood = 'stand'; this.lay(); }
  }
}
