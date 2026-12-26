import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { skinTone } from '../actors/NPC';
import { dressForConvocation, GRADUAND } from '../actors/Gown';
import { solveLimb } from '../anim/Restyle';
import type { Physics } from '../physics/Physics';

/** What the audience is doing. `film`: phones up. `rise`: getting to their feet, one after another. */
export type Mood = 'sit' | 'clap' | 'film' | 'rise' | 'stand';
export interface Seat { x: number; y: number; z: number; yaw: number }

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** model, height, shirt (guests only), gown? */
const KINDS: [string, number, number | null, boolean][] = [
  ['man_Casual2', 1.75, null, true], ['woman_Casual', 1.64, null, true], ['man_Punk', 1.78, null, true], ['woman_Punk', 1.67, null, true],
  ['man_Casual', 1.72, null, true], ['woman_Adventurer', 1.66, null, true], ['woman_Formal', 1.65, 0xb3202a, false], ['man_Suit', 1.77, 0x2f4d7a, false], ['woman_Worker', 1.63, 0xd9a420, false],
];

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

const X = v3(1, 0, 0), Y = v3(0, 1, 0);
/** Tip the head by `down` and turn it by `left` radians, on top of the clip. */
export function nod(h: Humanoid, down: number, left = 0) {
  const { head, neck } = h.map; if (!head) return; const root = h.root.getWorldQuaternion(new THREE.Quaternion());
  for (const [b, k] of [[neck, 0.4], [head, 0.6]] as const) {
    if (!b) continue; b.updateWorldMatrix(true, false); const p = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(root); // the body's axes, seen from the bone's parent
    b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(X.clone().applyQuaternion(p), down * k)).premultiply(new THREE.Quaternion().setFromAxisAngle(Y.clone().applyQuaternion(p), left * k));
  }
}

/** Two frozen poses of one dressed figure, blended on the graphics card. */
interface Baked { index: THREE.BufferAttribute; still: Record<string, THREE.BufferAttribute>; pos: Float32Array[]; nor: Float32Array[] }

function bake(mesh: THREE.Mesh, root: THREE.Object3D, poses: number, pose: (i: number) => void): Baked {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, skin = mesh as THREE.SkinnedMesh, src = g.index!, map = new Map<number, number>(), idx: number[] = [];
  for (let i = 0; i < src.count; i++) { const k = src.getX(i); let n = map.get(k); if (n === undefined) { n = map.size; map.set(k, n); } idx.push(n); }
  const n = map.size, still: Baked['still'] = {}; // only the points still in use are kept
  for (const k of ['uv', 'color']) { const a = g.attributes[k] as THREE.BufferAttribute | undefined; if (!a) continue; const o = new Float32Array(n * a.itemSize); for (const [from, to] of map) for (let c = 0; c < a.itemSize; c++) o[to * a.itemSize + c] = a.getComponent(from, c); still[k] = new THREE.BufferAttribute(o, a.itemSize); }
  const pos: Float32Array[] = [], nor: Float32Array[] = [], inv = new THREE.Matrix4(), M = new THREE.Matrix4(), v = v3(0, 0, 0), w = v3(0, 0, 0);
  for (let p = 0; p < poses; p++) {
    pose(p); root.updateMatrixWorld(true); if (skin.isSkinnedMesh) skin.skeleton.update(); M.multiplyMatrices(inv.copy(root.matrixWorld).invert(), mesh.matrixWorld);
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3);
    for (const [from, to] of map) {
      v.fromBufferAttribute(P, from); w.fromBufferAttribute(N, from).multiplyScalar(0.01).add(v);
      if (skin.isSkinnedMesh) { skin.applyBoneTransform(from, v); skin.applyBoneTransform(from, w); }
      v.applyMatrix4(M); w.applyMatrix4(M).sub(v).normalize(); a.set([v.x, v.y, v.z], to * 3); b.set([w.x, w.y, w.z], to * 3);
    }
    pos.push(a); nor.push(b);
  }
  return { index: new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1), still, pos, nor };
}

/** pose pairs: seated, clapping seated, phone up, rising, clapping on their feet */
const PAIR: Record<Mood, [number, number]> = { sit: [0, 1], clap: [2, 3], film: [4, 5], rise: [0, 6], stand: [6, 7] };
const POSES = 8;
const clock = { value: 0 };

function crowdMaterial(m: THREE.MeshStandardMaterial, mode: { value: number }) {
  const c = m.clone(); c.name = 'audience'; c.side = m.side;
  c.onBeforeCompile = (s) => {
    s.uniforms.uT = clock; s.uniforms.uMode = mode;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 posB, norB; attribute vec3 aBeat; uniform float uT; uniform int uMode; varying float vLow;
      float beat() { if (uMode == 0) return 0.5 + 0.5 * sin(uT * 0.7 * aBeat.y + aBeat.x); if (uMode == 2) return smoothstep(0.0, 0.85, uT - aBeat.z); return smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(uT * 21.0 * aBeat.y + aBeat.x)); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, norB, beat()));')
      .replace('#include <begin_vertex>', 'vec3 transformed = mix(position, posB, beat()); vLow = transformed.y;');
    // rows shade each other: laps and feet sit in the dark between the chairs
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.3, 1.0, smoothstep(0.1, 0.95, vLow));');
  };
  c.customProgramCacheKey = () => 'audience'; return c;
}

interface Kind { parts: Baked[]; mats: THREE.MeshStandardMaterial[]; meshes: Map<Mood, THREE.InstancedMesh[]>; mode: Map<Mood, { value: number }>; phone: THREE.Matrix4 }

/** A hall full of people. Each kind of person is posed once and drawn many times, so three hundred of them cost about as much as three. */
export class Audience {
  group = new THREE.Group();
  /** where the front rows' own actors sit instead */
  private people: { m: THREE.Matrix4; kind: number; mood: Mood; delay: number; beat: number; pace: number; shade: number; out: boolean; seat: Seat }[] = [];
  private kinds: Kind[] = [];
  private phones!: THREE.InstancedMesh;

  async build(physics: Physics, seats: Seat[], guest: (s: Seat) => boolean) {
    this.kinds = await Promise.all(KINDS.map(([model, height, shirt, gown]) => this.kind(physics, model, height, shirt, gown)));
    const gowned = KINDS.flatMap((k, i) => (k[3] ? [i] : [])), plain = KINDS.flatMap((k, i) => (k[3] ? [] : [i])); let last = -1;
    seats.forEach((s, i) => {
      const from = guest(s) ? plain : gowned; let kind = from[(i * 7 + Math.floor(Math.random() * from.length)) % from.length]; if (kind === last) kind = from[(from.indexOf(kind) + 1) % from.length]; last = kind; // no twins side by side
      const k = 0.96 + Math.random() * 0.07, m = new THREE.Matrix4().compose(v3(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.yaw + (Math.random() - 0.5) * 0.28, 0)), v3(k, k, k));
      this.people.push({ m, kind, mood: 'sit', delay: 0, beat: Math.random() * 6.28, pace: 0.8 + Math.random() * 0.4, shade: 0.82 + Math.random() * 0.18, out: false, seat: s });
    });
    this.phones = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.12).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0xbfd6ea, toneMapped: false, side: THREE.DoubleSide }), seats.length); this.phones.count = 0; this.phones.frustumCulled = false; this.group.add(this.phones);
    this.lay();
  }

  private async kind(physics: Physics, model: string, height: number, shirt: number | null, gown: boolean): Promise<Kind> {
    const h = new Humanoid(physics); await h.init(`/assets/characters/npc/${model}.glb`, height, shirt === null ? undefined : new THREE.Color(shirt), skinTone(), true);
    if (gown) dressForConvocation(h, GRADUAND, true);
    // everybody looks up at the stage, and whoever stands does it in front of the chair, not in it
    const at = (clip: 'Sitting_Idle_Loop' | 'Idle_Loop', t: number) => { h.play(clip, 0, { restart: true }); h.mixer.setTime(t); h.update(0); h.model.position.z = clip === 'Idle_Loop' ? 0.4 : 0; nod(h, -0.2); };
    const poses = [() => at('Sitting_Idle_Loop', 0.2), () => { at('Sitting_Idle_Loop', 1.6); nod(h, 0.03, 0.24); }, () => { at('Sitting_Idle_Loop', 0.2); clapHands(h, 0.2); }, () => { at('Sitting_Idle_Loop', 0.2); clapHands(h, 0.015); },
      () => { at('Sitting_Idle_Loop', 0.2); holdPhone(h); }, () => { at('Sitting_Idle_Loop', 1); holdPhone(h); }, () => { at('Idle_Loop', 0.3); clapHands(h, 0.22); }, () => { at('Idle_Loop', 0.3); clapHands(h, 0.015); }];
    const meshes: THREE.Mesh[] = []; h.model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) meshes.push(m); });
    for (const m of meshes) if (!m.geometry.index) { const g = m.geometry.clone(); g.setIndex([...Array(g.attributes.position.count).keys()]); m.geometry = g; }
    const parts = meshes.map((m) => bake(m, h.root, POSES, (i) => poses[i]())); poses[4](); h.root.updateMatrixWorld(true);
    const hand = h.map.handR!.getWorldPosition(v3(0, 0, 0)), phone = new THREE.Matrix4().makeRotationX(-0.12).setPosition(hand.x, hand.y + 0.075, hand.z + 0.06), mats = meshes.map((m) => (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial);
    h.dispose(); return { parts, mats, meshes: new Map(), mode: new Map(), phone };
  }

  private meshes(k: Kind, mood: Mood) {
    let l = k.meshes.get(mood); if (l) return l;
    const mode = { value: mood === 'sit' || mood === 'film' ? 0 : mood === 'rise' ? 2 : 1 }, [a, b] = PAIR[mood], n = this.people.filter((p) => this.kinds[p.kind] === k).length;
    l = k.parts.map((p, i) => {
      const g = new THREE.InstancedBufferGeometry(); g.setIndex(p.index); for (const [name, at] of Object.entries(p.still)) g.setAttribute(name, at);
      g.setAttribute('position', new THREE.BufferAttribute(p.pos[a], 3)); g.setAttribute('posB', new THREE.BufferAttribute(p.pos[b], 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor[a], 3)); g.setAttribute('norB', new THREE.BufferAttribute(p.nor[b], 3));
      g.setAttribute('aBeat', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
      const m = new THREE.InstancedMesh(g, crowdMaterial(k.mats[i], mode), n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); return m;
    });
    k.meshes.set(mood, l); return l;
  }

  /** Hand every person to the mesh of their kind and mood. */
  private lay() {
    const c = new THREE.Color(); let ph = 0;
    for (const [ki, k] of this.kinds.entries()) for (const mood of ['sit', 'clap', 'film', 'rise', 'stand'] as Mood[]) {
      const who = this.people.filter((p) => p.kind === ki && p.mood === mood && !p.out); if (!who.length && !k.meshes.has(mood)) continue;
      for (const m of this.meshes(k, mood)) {
        const beat = m.geometry.attributes.aBeat as THREE.InstancedBufferAttribute; m.count = who.length; m.visible = who.length > 0;
        who.forEach((p, i) => { m.setMatrixAt(i, p.m); m.setColorAt(i, c.setScalar(p.shade)); beat.setXYZ(i, p.beat, p.pace, p.delay); });
        m.instanceMatrix.needsUpdate = beat.needsUpdate = true; m.instanceColor!.needsUpdate = true;
      }
      if (mood === 'film') for (const p of who) this.phones.setMatrixAt(ph++, new THREE.Matrix4().multiplyMatrices(p.m, k.phone));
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
  update(dt: number) {
    clock.value += dt;
    if (this.risen && clock.value > this.risen) { this.risen = 0; for (const p of this.people) if (p.mood === 'rise') p.mood = 'stand'; this.lay(); }
  }
}
