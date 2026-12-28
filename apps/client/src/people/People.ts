import * as THREE from 'three';
import { item, loadItem, loadLayers, loadManifest, wardrobe, type Box, type Item, type Sex } from './Library';
import { assemble, CLOTH_TEXELS, PERSON, records, TEXELS, type Parts, type Piece } from './Assemble';
import { Layers } from './Layers';
import { people, personMaterial } from './Material';
import type { Spec } from './Spec';

type Quality = 'low' | 'medium' | 'high';
/** cloth pictures: size and how many different ones at once; faces: size; and how close somebody is drawn in full, and in the middle version (metres, at a 60 degree lens) */
const TIERS: Record<Quality, { cloth: number; count: number; face: number; near: number; middle: number }> = { high: { cloth: 512, count: 116, face: 1024, near: 13, middle: 44 }, medium: { cloth: 512, count: 84, face: 512, near: 9, middle: 34 }, low: { cloth: 256, count: 84, face: 512, near: 5.5, middle: 22 } };
/** the pictures all faces are made from */
export const FACES = ['skin_male', 'skin_male_old', 'brows_male', 'beards_0', 'beards_1', 'her_0', 'her_1', 'her_2', 'her_3', 'her_4', 'her_form', 'her_age', 'her_makeup'];
const lin = new THREE.Color(), rgb = (hex: number) => { lin.setHex(hex); return [lin.r, lin.g, lin.b] as const; };

/** What one person needs, loaded and in place. */
export interface Dressed { spec: Spec; parts: Parts; pieces: Piece[]; palette: Float32Array; layers: string[]; hair: string }

let cloth: Layers, face: Layers, print: Layers, tier = TIERS.medium, material: THREE.MeshStandardMaterial | null = null, begun: Promise<boolean> | null = null, renderer: THREE.WebGLRenderer | null = null;
const printAt = new Map<string, number>();

/** Loads what everybody shares: both bodies, skins, hair pictures and cloth patterns. Safe to call again. */
export function startPeople(quality: Quality, r?: THREE.WebGLRenderer): Promise<boolean> {
  if (r && !renderer) { renderer = r; if (cloth) for (const l of [cloth, face, print]) l.start(r); }
  return (begun ??= (async () => {
    tier = TIERS[quality]; cloth = new Layers(tier.cloth, tier.count, quality === 'low' ? 2 : 4); face = new Layers(tier.face, FACES.length, 4); print = new Layers(256, 48, 4);
    const plain = new Uint8Array(tier.cloth ** 2 * 4); for (let i = 0; i < plain.length; i += 4) { plain[i] = plain[i + 1] = 128; plain[i + 2] = 204; }
    cloth.add('plain', plain, true);
    const m = await loadManifest(); if (!m) return false;
    people.pCloth.value = cloth.texture; people.pFace.value = face.texture; people.pPrint.value = print.texture;
    const [sheet] = await Promise.all([loadLayers('prints', 256, 8, Math.ceil(m.prints.names.length / 8)), loadItem('body_male'), loadItem('body_female'), ...FACES.map(async (n) => { const a = await loadLayers(n, tier.face); if (a) face.add(n, a[0], true); })]);
    m.prints.names.forEach((n, i) => { if (sheet?.[i]) printAt.set(n, print.add(n, sheet[i], true)); });
    // the hair pictures must follow each other
    const hair = await Promise.all(m.prints.tiles.map((n) => loadLayers(`hair_${n}`, tier.cloth))); hair.forEach((a, i) => { const k = cloth.add(`hair_${m.prints.tiles[i]}`, a?.[0] ?? plain, true); if (!i) people.pHair.value = k; });
    for (const s of ['male', 'female']) { const a = await loadLayers(`limbs_${s}`, tier.cloth); cloth.add(`limbs_${s}`, a?.[0] ?? plain, true); }
    if (renderer) for (const l of [cloth, face, print]) l.start(renderer);
    return !!item('body_male') && !!item('body_female');
  })());
}

/** True when this garment or hairstyle is in memory already, so wearing it costs nothing. */
export function atHand(name: string) { return !!cloth && (cloth.has(name) || !!wardrobe()?.items[name]?.slots && !!item(name)); }
/** How many more different pictures there is room for. */
export function roomLeft() { return cloth ? cloth.free : 0; }

const pictures = new Map<string, Promise<boolean>>();
function picture(name: string) {
  if (cloth.has(name)) return Promise.resolve(true);
  let p = pictures.get(name);
  if (!p) { p = loadLayers(name, tier.cloth).then((a) => { pictures.delete(name); return !!a && cloth.add(name, a[0]) >= 0; }); pictures.set(name, p); }
  return p;
}

/** Nobody goes without a top and something below the waist, whatever a description leaves out or misspells. */
export function decent(spec: Spec, items: Record<string, Item>): Spec {
  const worn = spec.wear.map((w) => items[`${spec.sex[0]}_${w.id}`]).filter(Boolean), whole = worn.some((i) => i.slot === 'dress' || i.whole), wear = [...spec.wear];
  if (!whole && !worn.some((i) => i.slot === 'top')) wear.unshift({ id: 'tee_fit', a: 0xf1efe9 }); if (!whole && !worn.some((i) => i.slot === 'bottom')) wear.unshift({ id: 'jeans_straight', a: 0x26334a, b: 0x5c7088, t: 0x5c7088, print: 'denim' });
  return wear.length === spec.wear.length ? spec : { ...spec, wear };
}

/** Fetches everything a description names and writes its colours down. Things that are missing are left off. */
export async function dress(spec: Spec): Promise<Dressed | null> {
  const m = wardrobe(); if (!m || !(await begun)) return null;
  spec = decent(spec, m.items); const S = spec.sex[0] + '_', body = item(`body_${spec.sex}`)!, veiled = spec.wear.some((w) => m.items[S + w.id]?.hair === 'none'), hairName = veiled ? '' : S + spec.hair.id, hairItem = m.items[hairName], names = spec.wear.map((w) => S + w.id).filter((n) => m.items[n]);
  const boxes = await Promise.all([hairItem && !hairItem.empty ? loadItem(hairName) : null, ...names.map((n) => loadItem(n))]), pics = [...(hairItem ? [hairName] : []), ...names.filter((n) => !m.items[n].slots)];
  await Promise.all(pics.map(picture)); const layers = pics.filter((n) => cloth.has(n)); layers.forEach((n) => cloth.use(n)); if (names.some((n, i) => !boxes[i + 1] && /^(top|bottom|dress)$/.test(m.items[n].slot))) return null; // a garment that did not arrive: better nobody than somebody half dressed
  const worn = spec.wear.filter((w) => m.items[S + w.id]).map((wear, i) => ({ wear, item: m.items[S + wear.id], box: boxes[i + 1] })).filter((p): p is { wear: typeof p.wear; item: Item; box: Box } => !!p.box), pieces = records(worn);
  return { spec, parts: { body, hair: boxes[0], pieces }, pieces, palette: palette(spec, pieces, hairItem ? hairName : ''), layers, hair: hairItem ? hairName : '' };
}

/** Hands back what `dress` took, for somebody who will not be shown after all. */
export function undress(d: Dressed) { for (const n of d.layers) cloth.release(n); }

/** Every woman's face is a mix of the plotted ones: the two pictures there is most of, and how much of the second. */
export function herFaces([one, two, k]: Spec['face']): [number, number, number] {
  const M = wardrobe()?.body.female.mixes, w = [0, 0, 0, 0, 0]; if (!M) return [0, 0, 0];
  for (const [i, s] of [[one, 1 - k], [two, k]] as const) { const m = M[i] ?? M[0]; w[m[0]] += s * (1 - m[2]); w[m[1]] += s * m[2]; }
  const o = [0, 1, 2, 3, 4].sort((a, b) => w[b] - w[a]); return [o[0], o[1], w[o[1]] / (w[o[0]] + w[o[1]] || 1)];
}

/** The numbers the shader reads (see Assemble: PERSON and RECORDS). */
export function palette(spec: Spec, pieces: Piece[], hairName: string) {
  const P = new Float32Array((TEXELS - PERSON) * 4), set = (k: number, c: readonly [number, number, number] | readonly number[], w = 0) => { const i = (k - PERSON) * 4; P[i] = c[0]; P[i + 1] = c[1]; P[i + 2] = c[2]; P[i + 3] = w; };
  const s = spec.sex, her = s === 'female', mk = spec.makeup, brow = spec.browColor ?? 0x120d0a, skin = rgb(spec.skin), at = (l: Layers | undefined, n: string) => l?.index(n) ?? -1;
  if (her) {
    const [a, b, k] = herFaces(spec.face); set(PERSON, skin, at(face, `her_${a}`)); set(PERSON + 1, rgb(spec.lips), spec.shine ?? 0.3); set(PERSON + 2, [at(face, `her_${b}`), k, spec.old ? at(face, 'her_age') : -1], at(face, 'her_form'));
  } else {
    set(PERSON, skin, Math.max(0, at(face, `skin_${s}${spec.old ? '_old' : ''}`))); set(PERSON + 1, rgb(spec.lips), spec.shine ?? 0.3), set(PERSON + 2, rgb(spec.liner ?? spec.lips).map((c) => (spec.liner === undefined ? c * 0.72 : c)), spec.beard ? at(face, `beards_${spec.beard[0] >> 2}`) * 4 + (spec.beard[0] & 3) : -1);
  }
  const lift = (hex: number) => (her ? rgb(hex).map((c, i) => c + [0.030, 0.0175, 0.011][i]) : rgb(hex)); // black hair is a very dark brown: without it no plait would show
  set(PERSON + 3, lift(spec.hair.color), hairName ? at(cloth, hairName) : -1); set(PERSON + 4, lift(spec.hair.tip ?? spec.hair.color), spec.hair.tip === undefined ? 0 : 1); set(PERSON + 5, rgb(spec.hair.second ?? 0xc9a25a));
  set(PERSON + 6, spec.nails === undefined ? skin.map((c, i) => c * 1.15 + [0.10, 0.05, 0.04][i]) : rgb(spec.nails), Math.max(0, at(cloth, `limbs_${s}`))); set(PERSON + 7, rgb(brow), her ? (hairName ? 1 : 0) : Math.max(0, at(face, `brows_${s}`)) * 4 + spec.brow);
  set(PERSON + 8, rgb(mk?.shadow?.[0] ?? 0), mk?.shadow?.[1] ?? 0); set(PERSON + 9, rgb(mk?.blush?.[0] ?? 0), mk ? (her ? Math.max(0.01, mk.blush?.[1] ?? 0) : Math.max(0.5, (mk.blush?.[1] ?? 0) * 100)) : 0); set(PERSON + 10, [at(face, 'her_makeup'), mk?.light ?? 0, mk?.liner ?? 0], spec.beard?.[1] ?? 0);
  set(PERSON + 11, rgb(0x3a2013)); set(PERSON + 12, [her ? 0.02 : 0.06, 0, 0], ((spec.skin * 7919 + spec.face[0] * 104729 + spec.wear.length * 31 + spec.hair.color) % 997) / 997); set(PERSON + 15, [0.62, 0.58, 0.50], 0.3);
  const m = wardrobe();
  for (const { wear: w, item: it, at: k } of pieces) {
    if (it.slots) { const c = [w.a, w.b ?? w.a, w.c ?? 0xc9ccd2, w.t ?? w.b ?? w.a]; for (let i = 0; i < it.slots; i++) { const metal = i === 2 && (w.metal ?? (it.slot !== 'shoes' && it.slot !== 'hat')); set(k + i, rgb(c[i]), (metal ? 2.28 : 1 - (w.gloss ?? 0.25) * 0.8)); } continue; }
    const id = s[0] + '_' + w.id, area = (q: [number, number, number] | undefined, pic: string | undefined): [readonly number[], number] => (q && pic && printAt.has(pic) ? [[q[0], q[1], q[2]], printAt.get(pic)!] : [[0, 0, 1], -1]), ink = w.ink ?? [0xf0ece0, 0x15161a];
    set(k, rgb(w.a), Math.max(0, at(cloth, id))); set(k + 1, rgb(w.b ?? w.a), w.print ? printAt.get(w.print) ?? -1 : -1); set(k + 2, rgb(w.c ?? w.b ?? w.a), (w.print && m?.prints.size[m.prints.names.indexOf(w.print)]) || 1); set(k + 3, rgb(w.t ?? w.a), 1 - (w.gloss ?? (it.thin ? 0.7 : 0.12)) * 0.85);
    set(k + 4, rgb(ink[0]), it.thin ? 1 : 0); set(k + 5, rgb(ink[1])); set(k + 6, ...area(it.print?.print, w.chest)); set(k + 7, ...area(it.print?.back_print, w.back));
  }
  void CLOTH_TEXELS; return P;
}

/** The skeleton's own texture carries the colours in its unused end, so that one material serves everybody. */
class PersonSkeleton extends THREE.Skeleton {
  constructor(bones: THREE.Bone[], inverses: THREE.Matrix4[], readonly colours: Float32Array) { super(bones, inverses); }
  computeBoneTexture() {
    const all = new Float32Array(TEXELS * 4); all.set(this.boneMatrices!); all.set(this.colours, PERSON * 4); this.boneMatrices = all;
    this.boneTexture = new THREE.DataTexture(all, 16, 16, THREE.RGBAFormat, THREE.FloatType); this.boneTexture.needsUpdate = true; return this;
  }
  /** one number of the person's own record: blink floor, talk, –, seed, then the eyes to the side and down */
  life(k: number, v: number) { if (!this.boneTexture) this.computeBoneTexture(); this.boneMatrices![(PERSON + 12) * 4 + k] = v; }
}

const live = new Set<PersonMesh>(), empty = new THREE.BufferGeometry();
/** One person as one skinned mesh that swaps between three levels of detail. */
export class PersonMesh extends THREE.SkinnedMesh {
  private levels: (THREE.BufferGeometry | null)[] = [null, null, null]; private seen = [0, 0, 0]; level = -1; wish = 2;
  /** keep the full version whatever the distance (cutscenes, the wardrobe) */
  hold = false;
  /** the version there is stays, whatever the distance: something was cut to fit it (a gown) */
  pinned = false;
  constructor(public dressed: Dressed, bones: THREE.Bone[], inverses: THREE.Matrix4[]) {
    super(empty, (material ??= personMaterial())); this.name = 'person'; this.castShadow = this.receiveShadow = true; this.bind(new PersonSkeleton(bones, inverses, dressed.palette), new THREE.Matrix4()); live.add(this); this.build(2); this.show(2);
  }
  has(l: number) { return !!this.levels[l]; }
  build(l: 0 | 1 | 2) {
    if (this.levels[l]) return; const m = assemble(this.dressed.spec, this.dressed.parts, l), g = new THREE.BufferGeometry(), n = m.count;
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 4, true)); g.setAttribute('pUv', new THREE.BufferAttribute(m.uv, 2)); g.setAttribute('pMetre', new THREE.BufferAttribute(m.cloth, 2)); g.setAttribute('pInfo', new THREE.BufferAttribute(m.info, 4)); g.setAttribute('pAux', new THREE.BufferAttribute(m.aux, 4, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(m.joints, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(m.weights, 4, true)); g.setAttribute('pBlink', new THREE.BufferAttribute(m.blink, 4)); g.setAttribute('pTalk', new THREE.BufferAttribute(m.talk, 4)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(m.index) : m.index, 1)); this.levels[l] = g;
  }
  show(l: number) { if (this.levels[l] && this.level !== l) { this.geometry = this.levels[l]!; this.level = l; } }
  /** 0 to 1: how far the mouth is open */
  talk(v: number) { (this.skeleton as PersonSkeleton).life(1, v); }
  /** the eyes, turned in their sockets (radians, to the person's left and down) */
  look(side: number, down: number) { const s = this.skeleton as PersonSkeleton; s.life(4, side); s.life(5, down); }
  /** Change clothes: new description, same skeleton. */
  redress(d: Dressed) { this.pinned = false; this.release(); this.dressed = d; const old = this.skeleton, k = this.level < 0 ? 2 : this.level; this.skeleton = new PersonSkeleton(old.bones, old.boneInverses, d.palette); old.dispose(); this.levels = [null, null, null]; this.level = -1; this.build(k as 0 | 1 | 2); this.show(k); }
  private release() { undress(this.dressed); for (const g of this.levels) g?.dispose(); }
  /** lets go of one version, once something has been made from it */
  forget(l: 0 | 1 | 2) { this.levels[l]?.dispose(); this.levels[l] = null; if (this.level === l) this.level = -1; }
  /** drop a version nobody has looked at for a while */
  tidy(now: number) { if (this.level >= 0) this.seen[this.level] = now; for (let l = 0; l < 2; l++) if (this.levels[l] && l !== this.level && now - this.seen[l] > 20) { this.levels[l]!.dispose(); this.levels[l] = null; } }
  gone() { if (!live.delete(this)) return; this.release(); this.skeleton.dispose(); this.removeFromParent(); }
}

const at = new THREE.Vector3(); let clock = 0;
/** Every frame: who is drawn how finely, with a few milliseconds at most spent on building new versions. */
export function updatePeople(dt: number, camera: THREE.PerspectiveCamera, daylight: number, budget = 5) {
  clock += dt; people.pTime.value = clock; people.pDay.value = daylight; const lens = Math.tan((camera.fov * Math.PI) / 360) / 0.577, eye = camera.position, todo: [number, PersonMesh][] = [];
  for (const p of live) {
    let o: THREE.Object3D | null = p, shown = true, top: THREE.Object3D = p; while (o) { if (!o.visible) shown = false; top = o; o = o.parent; }
    if (!(top as THREE.Scene).isScene || !shown || p.pinned) continue;
    const d = at.setFromMatrixPosition(p.skeleton.bones[0].matrixWorld).distanceTo(eye) * lens, k = p.level === 0 ? 1.15 : 1, j = p.level <= 1 ? 1.12 : 1; p.wish = p.hold || d < tier.near * k ? 0 : d < tier.middle * j ? 1 : 2;
    if (p.has(p.wish)) p.show(p.wish); else todo.push([d, p]); p.tidy(clock);
  }
  if (!todo.length) return; todo.sort((a, b) => a[0] - b[0]); const t0 = performance.now();
  for (const [, p] of todo) { p.build(p.wish as 0 | 1 | 2); p.show(p.wish); if (performance.now() - t0 > budget) break; }
}
export function peopleCount() { return live.size; }
export type { Sex };
