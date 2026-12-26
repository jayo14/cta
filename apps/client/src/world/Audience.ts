import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { SHIRTS, skinTone } from '../actors/NPC';
import { dressForConvocation, GRADUAND } from '../actors/Gown';
import { solveLimb } from '../anim/Restyle';
import type { Physics } from '../physics/Physics';

/** What the crowd is doing. `film`: phones up. `rise`: getting to their feet, one after another. `wait`, `chat`, `read` are for a line of people. */
export type Mood = 'sit' | 'clap' | 'film' | 'rise' | 'stand' | 'wait' | 'chat' | 'read';
export interface Seat { x: number; y: number; z: number; yaw: number }

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** model, height, gown? */
type Kind0 = [string, number, boolean];
const HALL: Kind0[] = [
  ['man_Casual2', 1.75, true], ['woman_Casual', 1.64, true], ['man_Punk', 1.78, true], ['woman_Punk', 1.67, true], ['man_Casual', 1.72, true], ['woman_Adventurer', 1.66, true],
  ['woman_Formal', 1.65, false], ['man_Suit', 1.77, false], ['woman_Worker', 1.63, false],
];
const STREET: Kind0[] = [
  ['man_Casual2', 1.75, false], ['woman_Casual', 1.64, false], ['man_Punk', 1.78, false], ['woman_Punk', 1.67, false], ['man_Casual', 1.72, false], ['woman_Adventurer', 1.66, false], ['man_Beach', 1.74, false], ['woman_Worker', 1.63, false],
];
/** parents dress up */
const BEST = [0xb3202a, 0x2f4d7a, 0xd9a420, 0x6b4a78, 0x1d6b5a, 0xc8553d];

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

const pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];

/** Two frozen poses of one dressed figure, blended on the graphics card. */
interface Baked { index: THREE.BufferAttribute; still: Record<string, THREE.BufferAttribute>; pos: Float32Array[]; nor: Float32Array[] }

function bake(mesh: THREE.Mesh, root: THREE.Object3D, poses: Map<number, () => void>): Baked {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, skin = mesh as THREE.SkinnedMesh, src = g.index!, map = new Map<number, number>(), idx: number[] = [];
  for (let i = 0; i < src.count; i++) { const k = src.getX(i); let n = map.get(k); if (n === undefined) { n = map.size; map.set(k, n); } idx.push(n); }
  const n = map.size, still: Baked['still'] = {}; // only the points still in use are kept
  for (const [k, name] of [['uv', 'uv'], ['color', 'color'], ['_mask', 'aMask']]) { const a = g.attributes[k] as THREE.BufferAttribute | undefined; if (!a) continue; const o = new Float32Array(n * a.itemSize); for (const [from, to] of map) for (let c = 0; c < a.itemSize; c++) o[to * a.itemSize + c] = a.getComponent(from, c); still[name] = new THREE.BufferAttribute(o, a.itemSize); }
  const pos: Float32Array[] = [], nor: Float32Array[] = [], inv = new THREE.Matrix4(), M = new THREE.Matrix4(), v = v3(0, 0, 0), w = v3(0, 0, 0);
  for (const [i, pose] of poses) {
    pose(); root.updateMatrixWorld(true); if (skin.isSkinnedMesh) skin.skeleton.update(); M.multiplyMatrices(inv.copy(root.matrixWorld).invert(), mesh.matrixWorld);
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3);
    for (const [from, to] of map) {
      v.fromBufferAttribute(P, from); w.fromBufferAttribute(N, from).multiplyScalar(0.01).add(v);
      if (skin.isSkinnedMesh) { skin.applyBoneTransform(from, v); skin.applyBoneTransform(from, w); }
      v.applyMatrix4(M); w.applyMatrix4(M).sub(v).normalize(); a.set([v.x, v.y, v.z], to * 3); b.set([w.x, w.y, w.z], to * 3);
    }
    pos[i] = a; nor[i] = b;
  }
  return { index: new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1), still, pos, nor };
}

/** pose pairs: seated, clapping seated, phone up, rising, clapping on their feet, then standing in a line: waiting, talking, on the phone */
const PAIR: Record<Mood, [number, number]> = { sit: [0, 1], clap: [2, 3], film: [4, 5], rise: [0, 6], stand: [6, 7], wait: [8, 9], chat: [10, 11], read: [12, 13] };
const IN_HALL: Mood[] = ['sit', 'clap', 'film', 'rise', 'stand'], IN_LINE: Mood[] = ['wait', 'chat', 'read'];
/** how the two poses are mixed: 0 slowly, 1 as fast as clapping, 2 once from the first to the second, 3 as fast as hands move in talk */
const PACE: Record<Mood, number> = { sit: 0, clap: 1, film: 0, rise: 2, stand: 1, wait: 0, chat: 3, read: 0 };
const clock = { value: 0 };

/** `deep`: how much daylight reaches laps and feet between the rows */
function crowdMaterial(m: THREE.MeshStandardMaterial, mode: { value: number }, deep: number) {
  const c = m.clone(); c.name = 'audience'; c.side = m.side;
  c.onBeforeCompile = (s) => {
    s.uniforms.uT = clock; s.uniforms.uMode = mode; s.uniforms.uDeep = { value: deep };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 posB, norB, aBeat, aShirt, aSkin; attribute vec2 aMask; uniform float uT; uniform int uMode; varying float vLow;
      float beat() { if (uMode == 0) return 0.5 + 0.5 * sin(uT * 0.7 * aBeat.y + aBeat.x); if (uMode == 2) return smoothstep(0.0, 0.85, uT - aBeat.z); if (uMode == 3) return 0.5 + 0.5 * sin(uT * 2.6 * aBeat.y + aBeat.x) * sin(uT * 1.1 + aBeat.x * 2.0); return smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(uT * 21.0 * aBeat.y + aBeat.x)); }`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), aShirt, aMask.x) * mix(vec3(1.0), aSkin, aMask.y);') // a shirt and a skin of one's own
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, norB, beat()));')
      .replace('#include <begin_vertex>', 'vec3 transformed = mix(position, posB, beat()); vLow = transformed.y;');
    // rows shade each other: laps and feet sit in the dark between the chairs
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow; uniform float uDeep;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(uDeep, 1.0, smoothstep(0.1, 0.95, vLow));');
  };
  c.customProgramCacheKey = () => 'audience'; return c;
}

interface Kind { parts: Baked[]; mats: THREE.MeshStandardMaterial[]; meshes: Map<Mood, THREE.InstancedMesh[]>; mode: Map<Mood, { value: number }>; phone: THREE.Matrix4 }

/** A hall full of people, or a long line of them. Each kind of person is posed once and drawn many times, so three hundred of them cost about as much as three. */
export class Audience {
  group = new THREE.Group();
  private people: { m: THREE.Matrix4; kind: number; mood: Mood; delay: number; beat: number; pace: number; shade: number; shirt: THREE.Color; skin: THREE.Color; out: boolean; seat: Seat }[] = [];
  private kinds: Kind[] = [];
  private phones!: THREE.InstancedMesh;

  /** `line`: out in the daylight, in everyday clothes, on their feet */
  constructor(private line = false) {}

  async build(physics: Physics, seats: Seat[], guest: (s: Seat) => boolean) {
    const kinds = this.line ? STREET : HALL; this.kinds = await Promise.all(kinds.map(([model, height, gown]) => this.kind(physics, model, height, gown)));
    const gowned = kinds.flatMap((k, i) => (k[2] ? [i] : [])), plain = kinds.flatMap((k, i) => (k[2] ? [] : [i])); let last = -1;
    seats.forEach((s, i) => {
      const from = guest(s) ? plain : gowned; let kind = from[(i * 7 + Math.floor(Math.random() * from.length)) % from.length]; if (kind === last) kind = from[(from.indexOf(kind) + 1) % from.length]; last = kind; // no twins side by side
      const k = 0.96 + Math.random() * 0.07, what = Math.random(), mood: Mood = !this.line ? 'sit' : what < 0.2 ? 'chat' : what < 0.42 ? 'read' : 'wait';
      const yaw = s.yaw + (mood === 'chat' ? Math.PI * 0.86 * (what < 0.1 ? 1 : -1) : 0) + (Math.random() - 0.5) * (this.line ? 0.6 : 0.28); // whoever talks has turned round to the person behind
      const m = new THREE.Matrix4().compose(v3(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), v3(k, k, k));
      this.people.push({ m, kind, mood, delay: 0, shirt: new THREE.Color(pick(this.line ? SHIRTS : BEST)), skin: skinTone(), beat: Math.random() * 6.28, pace: 0.8 + Math.random() * 0.4, shade: 0.82 + Math.random() * 0.18, out: false, seat: s });
    });
    this.phones = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.12).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: this.line ? 0x16181c : 0xbfd6ea, toneMapped: false, side: THREE.DoubleSide }), seats.length); this.phones.count = 0; this.phones.frustumCulled = false; this.group.add(this.phones);
    this.lay();
  }

  private async kind(physics: Physics, model: string, height: number, gown: boolean): Promise<Kind> {
    const h = new Humanoid(physics); await h.init(`/assets/characters/npc/${model}.glb`, height, undefined, undefined, true);
    if (gown) dressForConvocation(h, GRADUAND, true);
    // everybody looks up at the stage, and whoever stands does it in front of the chair, not in it
    const at = (clip: 'Sitting_Idle_Loop' | 'Idle_Loop', t: number) => { h.play(clip, 0, { restart: true }); h.mixer.setTime(t); h.update(0); h.model.position.z = clip === 'Idle_Loop' ? 0.4 : 0; nod(h, -0.2); };
    const on = (clip: 'Idle_Loop' | 'Idle_Talking_Loop', t: number) => { h.play(clip, 0, { restart: true }); h.mixer.setTime(t); h.update(0); };
    const poses = [() => at('Sitting_Idle_Loop', 0.2), () => { at('Sitting_Idle_Loop', 1.6); nod(h, 0.03, 0.24); }, () => { at('Sitting_Idle_Loop', 0.2); clapHands(h, 0.2); }, () => { at('Sitting_Idle_Loop', 0.2); clapHands(h, 0.015); },
      () => { at('Sitting_Idle_Loop', 0.2); holdPhone(h); }, () => { at('Sitting_Idle_Loop', 1); holdPhone(h); }, () => { at('Idle_Loop', 0.3); clapHands(h, 0.22); }, () => { at('Idle_Loop', 0.3); clapHands(h, 0.015); },
      () => { on('Idle_Loop', 0.2); nod(h, 0.02, -0.15); }, () => { on('Idle_Loop', 1.4); nod(h, 0.06, 0.3); }, () => on('Idle_Talking_Loop', 0.5), () => on('Idle_Talking_Loop', 1.5), () => { on('Idle_Loop', 0.2); readPhone(h); }, () => { on('Idle_Loop', 1.4); readPhone(h); }];
    const used = new Map((this.line ? IN_LINE : IN_HALL).flatMap((m) => PAIR[m].map((i) => [i, poses[i]] as const)));
    const meshes: THREE.Mesh[] = []; h.model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) meshes.push(m); });
    for (const m of meshes) if (!m.geometry.index) { const g = m.geometry.clone(); g.setIndex([...Array(g.attributes.position.count).keys()]); m.geometry = g; }
    const parts = meshes.map((m) => bake(m, h.root, used)); poses[this.line ? 12 : 4](); h.root.updateMatrixWorld(true);
    const hand = h.map.handR!.getWorldPosition(v3(0, 0, 0)), phone = new THREE.Matrix4().makeRotationX(this.line ? 0.75 : -0.12).setPosition(hand.x, hand.y + (this.line ? 0.05 : 0.075), hand.z + 0.06), mats = meshes.map((m) => (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial);
    h.dispose(); return { parts, mats, meshes: new Map(), mode: new Map(), phone };
  }

  private meshes(k: Kind, mood: Mood) {
    let l = k.meshes.get(mood); if (l) return l;
    const mode = { value: PACE[mood] }, [a, b] = PAIR[mood], n = this.people.filter((p) => this.kinds[p.kind] === k).length;
    l = k.parts.map((p, i) => {
      const g = new THREE.InstancedBufferGeometry(); g.setIndex(p.index); for (const [name, at] of Object.entries(p.still)) g.setAttribute(name, at);
      g.setAttribute('position', new THREE.BufferAttribute(p.pos[a], 3)); g.setAttribute('posB', new THREE.BufferAttribute(p.pos[b], 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor[a], 3)); g.setAttribute('norB', new THREE.BufferAttribute(p.nor[b], 3));
      for (const name of ['aBeat', 'aShirt', 'aSkin']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
      const m = new THREE.InstancedMesh(g, crowdMaterial(k.mats[i], mode, this.line ? 0.8 : 0.3), n); m.castShadow = this.line; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); return m;
    });
    k.meshes.set(mood, l); return l;
  }

  /** Hand every person to the mesh of their kind and mood. */
  private lay() {
    const c = new THREE.Color(); let ph = 0;
    for (const [ki, k] of this.kinds.entries()) for (const mood of this.line ? IN_LINE : IN_HALL) {
      const who = this.people.filter((p) => p.kind === ki && p.mood === mood && !p.out); if (!who.length && !k.meshes.has(mood)) continue;
      for (const m of this.meshes(k, mood)) {
        const [beat, shirt, skin] = ['aBeat', 'aShirt', 'aSkin'].map((n) => m.geometry.attributes[n] as THREE.InstancedBufferAttribute); m.count = who.length; m.visible = who.length > 0;
        who.forEach((p, i) => { m.setMatrixAt(i, p.m); m.setColorAt(i, c.setScalar(p.shade)); beat.setXYZ(i, p.beat, p.pace, p.delay); shirt.setXYZ(i, p.shirt.r, p.shirt.g, p.shirt.b); skin.setXYZ(i, p.skin.r, p.skin.g, p.skin.b); });
        m.instanceMatrix.needsUpdate = beat.needsUpdate = shirt.needsUpdate = skin.needsUpdate = true; m.instanceColor!.needsUpdate = true;
      }
      if (mood === 'film' || mood === 'read') for (const p of who) this.phones.setMatrixAt(ph++, new THREE.Matrix4().multiplyMatrices(p.m, k.phone));
    }
    this.phones.count = ph; this.phones.instanceMatrix.needsUpdate = true;
  }

  private risen = 0;
  /** `share` of them do this and the rest just sit. `leave`: seats kept empty for the actors. */
  set(mood: Mood, share = 1, leave: (s: Seat) => boolean = () => false) {
    this.risen = 0;
    for (const p of this.people) { p.mood = p.beat / 6.29 < share ? mood : 'sit'; p.out = leave(p.seat); if (mood === 'rise') { p.delay = clock.value + 0.2 + Math.random() * 2.6; this.risen = Math.max(this.risen, p.delay + 0.9); } }
    this.lay();
  }
  /** nobody left in the hall */
  clear() { this.group.visible = false; }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }); // the pictures on them belong to the walking students too
  }
  update(dt: number) {
    clock.value += dt;
    if (this.risen && clock.value > this.risen) { this.risen = 0; for (const p of this.people) if (p.mood === 'rise') p.mood = 'stand'; this.lay(); }
  }
}
