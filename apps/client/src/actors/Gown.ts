import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Slot, SlotMap } from '../anim/Retarget';
import type { Humanoid } from './Humanoid';

/** Colours of a gown. They are made up for this game: LASUSTECH had not yet held a convocation when this was written. */
export interface GownLook { cloth: string; trim: string; lining: string; cap: boolean }
export const GRADUAND: GownLook = { cloth: '#12402d', trim: '#d9a92b', lining: '#e4d3a4', cap: true };
export const OFFICIAL: GownLook = { cloth: '#5b1526', trim: '#dcb24a', lining: '#1d2e55', cap: true };

const N = 36, M = 14, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The body in its bind pose, in the wearer's own space (metres, +Z forward). */
interface Body { mesh: THREE.SkinnedMesh; M: THREE.Matrix4; pos: Float32Array; slot: (Slot | null)[]; tri: Uint32Array }

function bodies(root: THREE.Object3D, model: THREE.Object3D, map: SlotMap): Body[] {
  const owner = new Map<string, Slot>(); for (const [s, b] of Object.entries(map) as [Slot, THREE.Bone][]) owner.set(b.name, s);
  // bones without a slot of their own (fingers, eyes) belong to the nearest one above them
  const find = (b: THREE.Object3D | null): Slot | null => { for (let o = b; o; o = o.parent) { const s = owner.get(o.name); if (s) return s; } return null; };
  const inv = root.matrixWorld.clone().invert(), out: Body[] = [];
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || !m.visible || m.name === 'bag' || m.name === 'gown') return;
    const top = m.skeleton.bones.find((b) => !(b.parent as THREE.Bone)?.isBone)!, T = inv.clone().multiply(top.parent!.matrixWorld).multiply(m.bindMatrix);
    const p = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, idx = m.geometry.index, v = V(0, 0, 0);
    const pos = new Float32Array(p.count * 3), slot: (Slot | null)[] = [], names = m.skeleton.bones.map(find);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(T); pos.set([v.x, v.y, v.z], i * 3);
      let best = -1, w = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); best = si.getComponent(i, k); }
      slot.push(best < 0 ? null : names[best]);
    }
    const n = idx ? idx.count : p.count, tri = new Uint32Array(n); for (let i = 0; i < n; i++) tri[i] = idx ? idx.getX(i) : i;
    out.push({ mesh: m, M: T, pos, slot, tri });
  });
  return out;
}

/** One measured slice through the standing body: half width, and how far it reaches forward and back. */
interface Slice { x: number; f: number; b: number }
const isArm = (s: Slot | null) => !!s && /^(upperarm|forearm|hand)/.test(s);

function slicer(all: Body[]) {
  const memo = new Map<number, Slice | null>();
  return (y: number) => { const k = Math.round(y * 200); let s = memo.get(k); if (s === undefined) memo.set(k, (s = slice(all, k / 200))); return s; };
}
function slice(all: Body[], y: number): Slice | null {
  let x = 0, f = -9, b = 9;
  for (const { pos, slot, tri } of all) for (let i = 0; i < tri.length; i += 3) {
    const t = [tri[i], tri[i + 1], tri[i + 2]]; if (t.some((k) => isArm(slot[k]))) continue;
    for (let e = 0; e < 3; e++) {
      const p = t[e] * 3, q = t[(e + 1) % 3] * 3, y0 = pos[p + 1], y1 = pos[q + 1]; if ((y0 < y) === (y1 < y)) continue;
      const k = (y - y0) / (y1 - y0), X = pos[p] + (pos[q] - pos[p]) * k, Z = pos[p + 2] + (pos[q + 2] - pos[p + 2]) * k;
      x = Math.max(x, Math.abs(X)); f = Math.max(f, Z); b = Math.min(b, Z);
    }
  }
  return f < b ? null : { x, f, b };
}

class Cloth {
  p: number[] = []; uv: number[] = []; idx: number[] = []; w: [Slot, number][][] = [];
  add(v: THREE.Vector3, u: number, t: number, w: [Slot, number][]) { this.p.push(v.x, v.y, v.z); this.uv.push(u, t); this.w.push(w); return this.p.length / 3 - 1; }
  /** joins two rows of `n + 1` points */
  strip(a: number, b: number, n: number, flip = false) { for (let i = 0; i < n; i++) this.idx.push(...(flip ? [a + i, a + i + 1, b + i, b + i, a + i + 1, b + i + 1] : [a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1])); }
}

/** How a gown is cut for one body. `seated`: the skirt follows the thighs completely, or a lap would poke through it. */
function cut(all: Body[], at: (s: Slot) => THREE.Vector3, seated: boolean) {
  const c = new Cloth(), neck = at('neck'), hips = at('hips'), arm = at('upperarmL'), knee = at('shinL'), tall = at('head').y / 0.905, hem = tall * 0.165;
  const top = neck.y + 0.012, spine: [Slot, number][] = [['hips', hips.y], ['spine1', at('spine1').y], ['spine2', at('spine2').y], ['spine3', at('spine3').y], ['neck', neck.y]];
  const mids = spine.slice(0, 4).map(([s, y], i) => [s, (y + spine[i + 1][1]) / 2] as [Slot, number]);
  const torso = (y: number): [Slot, number][] => {
    if (y <= mids[0][1]) return [['hips', 1]];
    for (let i = 0; i < 3; i++) if (y < mids[i + 1][1]) { const k = (y - mids[i][1]) / (mids[i + 1][1] - mids[i][1]); return [[mids[i][0], 1 - k], [mids[i + 1][0], k]]; }
    return [['spine3', 1]];
  };
  // ---- body of the gown, ring by ring from the neck to the hem
  const chest = arm.y - 0.1 * tall / 1.75, ys = [top, top - 0.022, top - 0.05, arm.y + 0.03, arm.y, arm.y - 0.05, chest, (chest + hips.y) / 2 + 0.08, (chest + hips.y) / 2 - 0.02, hips.y + 0.03, hips.y - 0.07, hips.y - 0.17, (hips.y + knee.y) / 2 - 0.06, knee.y + 0.05, knee.y - 0.05, (knee.y + hem) / 2, hem];
  let last: Slice = { x: 0, f: -9, b: 9 }; const rows: number[] = [], body = slicer(all);
  ys.forEach((y, j) => {
    const s = body(y) ?? last, low = smooth(hips.y + 0.05, hem, y), hang = y < chest + 0.02, ease = j < 2 ? 0.012 : j < 4 ? 0.016 : 0.03;
    // cloth falls straight from its widest point; it never goes back in
    const r: Slice = { x: s.x + ease + low * 0.055, f: s.f + ease + low * 0.06, b: s.b - ease - low * 0.085 };
    if (hang) { r.x = Math.max(r.x, last.x - 0.004); r.f = Math.max(r.f, last.f - 0.006); r.b = Math.min(r.b, last.b + 0.006); }
    if (y < arm.y + 0.02 && y > chest - 0.02) r.x = Math.max(r.x, arm.x - 0.01);
    last = r; const zc = (r.f + r.b) / 2, zr = (r.f - r.b) / 2, first = c.p.length / 3; rows.push(first);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a); // starts and ends at the back, so the seam is hidden
      const e = 2 / (j < 3 ? 2 : 2.5), bx = -Math.sign(sn) * Math.abs(sn) ** e, bz = -Math.sign(cs) * Math.abs(cs) ** e;
      // folds, deeper towards the hem and none across the shoulders
      const fold = 1 + (0.012 * smooth(arm.y, chest - 0.1, y) + 0.05 * low) * (Math.sin(a * 9 + 0.7) + 0.5 * Math.sin(a * 14 + 2.1));
      const front = Math.max(0, 1 - Math.abs(a - Math.PI) / 0.62), v = V(bx * r.x * fold, y, zc + bz * zr * fold);
      v.y = Math.min(y, top - front * 0.125 * (tall / 1.75) - j * 0.012); // the neck opens in a V, and its edge lies on the chest
      if (v.y < y - 0.004) { const c2 = body(v.y); if (c2) v.z = Math.max(v.z, (c2.f + c2.b) / 2 + bz * ((c2.f - c2.b) / 2 + 0.02 + 0.012 * front)); }
      const w: [Slot, number][] = [];
      if (y > hips.y - 0.02) {
        const side = smooth(arm.x * 0.55, arm.x * 0.95, Math.abs(v.x)) * smooth(chest - 0.02, arm.y, y) * 0.6, S = v.x > 0 ? 'shoulderL' : 'shoulderR';
        for (const [b, k] of torso(v.y)) w.push([b, k * (1 - side)]); if (side > 0.01) w.push([S, side]);
      } else {
        const leg = smooth(hips.y - 0.01, hips.y - (seated ? 0.09 : 0.2), y) * (seated ? 1 : 0.62), L = smooth(-0.11, 0.11, v.x), shin = smooth(knee.y + 0.07, knee.y - 0.07, y) * (seated ? 1 : 0.85);
        w.push(['hips', 1 - leg], ['thighL', leg * L * (1 - shin)], ['thighR', leg * (1 - L) * (1 - shin)], ['shinL', leg * shin * L], ['shinR', leg * shin * (1 - L)]);
      }
      c.add(v, (i / N) * 0.75, 1 - (top - v.y) / (top - hem), w);
    }
    if (j) c.strip(rows[j - 1], rows[j], N, true);
  });
  // ---- bell sleeves
  for (const k of ['L', 'R'] as const) {
    const s = at(`upperarm${k}`), e = at(`forearm${k}`), h = at(`hand${k}`), d1 = e.clone().sub(s).normalize(), d2 = h.clone().sub(e).normalize(), l1 = s.distanceTo(e), l2 = e.distanceTo(h), g = tall / 1.75;
    const rings: [number, number, number][] = [[-0.075, 0.04, 0.03], [-0.03, 0.066, 0.02], [0.03, 0.08, 0.012], [0.1, 0.085, 0.008], [0.19, 0.086, 0.01], [l1, 0.09, 0.014], [l1 + 0.07, 0.1, 0.02], [l1 + l2 * 0.55, 0.122, 0.034], [l1 + l2 * 0.8, 0.142, 0.046], [l1 + l2 * 0.97, 0.158, 0.056]];
    let prev = -1;
    rings.forEach(([t, r, drop], j) => {
      const bend = smooth(l1 - 0.07, l1 + 0.07, t), d = d1.clone().lerp(d2, bend).normalize(), o = t < l1 ? s.clone().addScaledVector(d1, t) : e.clone().addScaledVector(d2, t - l1);
      const down = V(0, -1, 0).addScaledVector(d, d.y).normalize(), side = d.clone().cross(down).normalize(), first = c.p.length / 3; o.addScaledVector(down, drop * g);
      const up = [0.15, 0.4, 0.75][j] ?? 1;
      for (let i = 0; i <= M; i++) {
        const a = (i / M) * Math.PI * 2, q = r * g * (1 + 0.05 * Math.sin(a * 4 + j) * smooth(0.1, l1, t)), v = o.clone().addScaledVector(down, Math.cos(a) * q).addScaledVector(side, Math.sin(a) * q * 0.9);
        const w: [Slot, number][] = bend > 0 ? [[`upperarm${k}`, 1 - bend], [`forearm${k}`, bend]] : [[`upperarm${k}`, up]]; if (up < 1) w.push([`shoulder${k}`, 1 - up]);
        c.add(v, 0.77 + (i / M) * 0.21, 1 - j / (rings.length - 1), w);
      }
      if (prev >= 0) c.strip(prev, first, M, k === 'R'); prev = first;
    });
  }
  return { cloth: c, top, hem, neck, arm };
}

const textures = new Map<string, THREE.MeshStandardMaterial>();
/** Cloth, hood and bands, drawn once per set of colours. Left three quarters: the body, back seam to back seam; right quarter: a sleeve. */
export function gownMaterial(l: GownLook) {
  let m = textures.get(l.cloth); if (m) return m;
  const W = 1024, H = 1024, B = W * 0.75, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = l.cloth; g.fillRect(0, 0, W, H);
  // soft vertical folds
  for (let i = 0; i < 70; i++) { const x = Math.random() * W, w = 6 + Math.random() * 26, k = g.createLinearGradient(x - w, 0, x + w, 0), d = Math.random() < 0.55; k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(0.5, d ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.055)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - w, H * (0.12 + Math.random() * 0.2), w * 2, H); }
  const mid = B / 2;
  // gold bands down the open front, and the hood: a wide V on the chest and a deep curve on the back
  const band = (x: number, w: number) => { g.fillStyle = l.trim; g.fillRect(x - w / 2, H * 0.12, w, H); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - w / 2 - 2, H * 0.12, 2, H); g.fillRect(x + w / 2, H * 0.12, 2, H); };
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(mid - 2, H * 0.1, 4, H); band(mid - 34, 26); band(mid + 34, 26);
  const vee = (out: number, low: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(mid - out, 0); g.lineTo(mid + out, 0); g.lineTo(mid + 10, low); g.lineTo(mid - 10, low); g.fill(); };
  vee(168, H * 0.34, l.trim); vee(148, H * 0.315, l.lining); vee(112, H * 0.265, l.trim); vee(100, H * 0.25, l.lining);
  for (const s of [0, B]) for (const [r, h, col] of [[176, 0.4, l.trim], [158, 0.38, l.lining], [92, 0.27, l.trim], [80, 0.255, l.cloth]] as const) { g.fillStyle = col; g.beginPath(); g.ellipse(s, 0, r, H * h, 0, 0, 7); g.fill(); }
  g.fillStyle = l.cloth; g.fillRect(B + 1, 0, W - B, H); for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`; g.fillRect(B + Math.random() * (W - B), 0, 3 + Math.random() * 10, H); }
  g.fillStyle = l.trim; g.fillRect(B + 1, H * 0.925, W - B, H * 0.05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.82, side: THREE.DoubleSide }); m.name = 'gown'; textures.set(l.cloth, m); return m;
}

/** A mortarboard for a head this wide, sitting with its lowest edge at y = 0. Uses the gown's own texture for its colours. */
function mortarboard(a: number, d: number, high: number) {
  const parts: THREE.BufferGeometry[] = [], flat = (g: THREE.BufferGeometry, u: number, v: number) => { const n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = u; uv[i * 2 + 1] = v; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); parts.push(g.index ? g.toNonIndexed() : g); };
  const plain: [number, number] = [0.8, 0.6], gold: [number, number] = [0.85, 0.05];
  const skull = new THREE.CylinderGeometry(0.93, 1, high, 24, 1, true); skull.scale(a, 1, d); skull.translate(0, high / 2, 0); flat(skull, ...plain);
  const w = 0.262, board = new THREE.BoxGeometry(w, 0.007, w); board.rotateY(Math.PI / 4); board.translate(0, high + 0.0035, 0.012); flat(board, ...plain);
  const knob = new THREE.SphereGeometry(0.0095, 8, 6); knob.scale(1, 0.6, 1); knob.translate(0, high + 0.011, 0.012); flat(knob, ...gold);
  // the tassel: a cord across the board to its left-hand edge, then a loose end
  const side = V(w * 0.5, high + 0.01, 0.075), cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, high + 0.012, 0.012), V(w * 0.27, high + 0.0115, 0.05), side, V(w * 0.52, high - 0.02, 0.077), V(w * 0.52, high - 0.075, 0.077)]), 14, 0.0026, 5); flat(cord, ...gold);
  const tuft = new THREE.CylinderGeometry(0.0055, 0.0125, 0.075, 8); tuft.translate(w * 0.52, high - 0.11, 0.077); flat(tuft, ...gold);
  for (const p of parts) for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k);
  return mergeGeometries(parts)!;
}

/** Leaves out the triangles the gown hides, keeping every group's own material. `covered`: 0 seen, 1 hidden if its neighbours are, 2 always hidden. */
function hide(b: Body, covered: (i: number) => 0 | 1 | 2) {
  const g = b.mesh.geometry, out = new THREE.BufferGeometry(), idx: number[] = [], groups = g.groups.length ? g.groups : [{ start: 0, count: b.tri.length, materialIndex: 0 }];
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, g.attributes[k]);
  for (const q of groups) { const start = idx.length; for (let i = q.start; i < Math.min(b.tri.length, q.start + q.count); i += 3) { const t = [b.tri[i], b.tri[i + 1], b.tri[i + 2]], n = t.map(covered); if (Math.max(...n) < 2 && Math.min(...n) < 1) idx.push(...t); } if (g.groups.length) out.addGroup(start, idx.length - start, q.materialIndex); }
  out.setIndex(idx); out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox; b.mesh.geometry = out;
}

/** Dresses a figure for convocation. It is cut on the standing body and bound to its bones, so it follows every pose. */
export function dressForConvocation(h: Humanoid, look: GownLook, seated = false) {
  const { root, model, map } = h, bones: THREE.Object3D[] = []; model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o); });
  const pose = bones.map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()] as const), turn = root.quaternion.clone(), was = root.position.clone();
  model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) s.skeleton.pose(); });
  root.quaternion.identity(); root.position.set(0, 0, 0); root.updateMatrixWorld(true);

  const all = bodies(root, model, map), host = [...all].sort((a, b) => b.mesh.skeleton.bones.length - a.mesh.skeleton.bones.length)[0];
  const at = (s: Slot) => root.worldToLocal((map[s] ?? map.spine2 ?? map.hips!).getWorldPosition(V(0, 0, 0)));
  const { cloth, top, hem, neck, arm } = cut(all, at, seated), index = new Map(host.mesh.skeleton.bones.map((b, i) => [b.name, i]));
  const n = cloth.w.length, S = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  cloth.w.forEach((w, i) => { const top4 = w.filter((q) => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), t = top4.reduce((a, q) => a + q[1], 0) || 1; top4.forEach(([s, k], j) => { S[i * 4 + j] = index.get((map[s] ?? map.spine2 ?? map.hips!).name) ?? 0; W[i * 4 + j] = k / t; }); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(cloth.p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(cloth.uv, 2)); geo.setIndex(cloth.idx); geo.computeVertexNormals();
  { const q = geo.attributes.normal; for (let r = 0; r * (N + 1) + N < 17 * (N + 1); r++) { const a = r * (N + 1), b = a + N, v = V(q.getX(a) + q.getX(b), q.getY(a) + q.getY(b), q.getZ(a) + q.getZ(b)).normalize(); q.setXYZ(a, v.x, v.y, v.z); q.setXYZ(b, v.x, v.y, v.z); } } // no seam up the back
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  geo.applyMatrix4(host.M.clone().invert()); geo.normalizeNormals();
  const gown = new THREE.SkinnedMesh(geo, gownMaterial(look)), m = host.mesh; gown.name = 'gown'; gown.castShadow = gown.receiveShadow = true;
  gown.boundingSphere = m.boundingSphere?.clone() ?? null as never; gown.frustumCulled = !!m.boundingSphere;
  m.parent!.add(gown); gown.position.copy(m.position); gown.quaternion.copy(m.quaternion); gown.scale.copy(m.scale); gown.updateMatrixWorld(true); gown.bind(m.skeleton, m.bindMatrix);

  // what is under it
  const elbow = { L: at('forearmL'), R: at('forearmR') }, hand = { L: at('handL'), R: at('handR') };
  for (const b of all) hide(b, (i) => {
    const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2], s = b.slot[i]; if (!s || /^(hand|head|foot|toe)/.test(s)) return 0;
    if (s === 'forearmL' || s === 'forearmR') { const k = s.endsWith('L') ? 'L' : 'R', d = hand[k].clone().sub(elbow[k]); return V(x, y, z).sub(elbow[k]).dot(d) / d.lengthSq() < 0.62 ? 1 : 0; }
    if (isArm(s)) return 2;
    if (y > top - 0.025 || y < hem + 0.05) return 0;
    if (z > neck.z && Math.abs(x) < 0.062 && y > arm.y - 0.1) return 0; // the shirt shows in the V
    return y > arm.y - 0.2 ? 2 : 1;
  });

  if (look.cap && map.head) {
    // measured from the head itself, hair and all
    let hi = -9; for (const b of all) for (let i = 0; i < b.slot.length; i++) if (b.slot[i] === 'head') hi = Math.max(hi, b.pos[i * 3 + 1]);
    const low = hi - 0.082, ring = { a: 0.07, f: -9, b: 9 };
    for (const b of all) for (let i = 0; i < b.slot.length; i++) if (b.slot[i] === 'head' && Math.abs(b.pos[i * 3 + 1] - low) < 0.018) { ring.a = Math.max(ring.a, Math.abs(b.pos[i * 3])); ring.f = Math.max(ring.f, b.pos[i * 3 + 2]); ring.b = Math.min(ring.b, b.pos[i * 3 + 2]); }
    if (ring.f < ring.b) { ring.f = 0.1; ring.b = -0.1; }
    const cap = new THREE.Mesh(mortarboard(ring.a + 0.006, (ring.f - ring.b) / 2 + 0.006, 0.074), gownMaterial(look)); cap.name = 'cap'; cap.castShadow = true;
    cap.position.set(0, low, (ring.f + ring.b) / 2); cap.rotation.x = 0.03; root.add(cap); root.updateMatrixWorld(true); map.head.attach(cap);
  }
  for (const [b, p, q, s] of pose) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); }
  root.quaternion.copy(turn); root.position.copy(was); root.updateMatrixWorld(true);
  return gown;
}
