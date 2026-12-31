import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadGLTF } from '../core/Assets';
import type { SlotMap } from '../anim/Retarget';
import { onShoulder, type BagKind } from '../gameplay/Wardrobe';

/**
 * Bags people wear. The bodies are models (.claude/skills/luigi/bags); the straps are made here, because they have
 * to fit whoever wears them: each is laid on the standing body by casting rays at it, pulled taut, given real
 * thickness, and bound to the torso so it follows every pose. A bag and its straps are one skinned mesh.
 */
interface BagModel { full: THREE.BufferGeometry; lite: THREE.BufferGeometry; w: number; h: number; d: number }
const models = new Map<BagKind, Promise<BagModel | null>>();
/** how each part of a model is finished: 0 cloth, 1 leather, 2 metal, 3 printed */
const FINISH: Record<string, number> = { fabric: 0, trim: 0, inside: 0, tag: 0, leather: 1, hide: 1, metal: 2, strip: 2, teeth: 2, print: 3 };

export function loadBag(kind: BagKind) {
  let p = models.get(kind);
  if (!p && kind === 'canvas') { p = Promise.resolve({ full: softTote(26, 24), lite: softTote(6, 5), ...SIZE.canvas }); models.set(kind, p); }
  if (!p) { p = loadGLTF(`/assets/bags/${kind}.glb`).then((g) => {
    if (!g) return null;
    g.scene.updateMatrixWorld(true);
    const collect = (name: string) => gather(g.scene.getObjectByName(name)!, (part) => FINISH[part] ?? 0);
    return { full: collect('full'), lite: collect('lite'), ...SIZE[kind] };
  }); models.set(kind, p); }
  return p;
}
/** A part of a loaded model as one geometry with a group per finish. Colour alpha 1 marks what takes the bag's colour. */
export function gather(node: THREE.Object3D, finish: (part: string) => number) {
  const sets: THREE.BufferGeometry[][] = [[], [], [], []];
  node.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, n = src.attributes.position.count, out = new THREE.BufferGeometry(), c = src.attributes.color ?? src.attributes.color_1;
    out.setAttribute('position', src.attributes.position.clone()); out.setAttribute('normal', src.attributes.normal.clone()); out.setAttribute('uv', src.attributes.uv?.clone() ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) col[i * 4 + k] = k < 3 || c.itemSize > 3 ? c.getComponent(i, k) : 0;
    out.setAttribute('color', new THREE.BufferAttribute(col, 4)); out.applyMatrix4(m.matrixWorld);
    sets[finish((m.material as THREE.Material).name.split('.')[0])].push(out);
  });
  return join(sets);
}
const SIZE: Record<BagKind, { w: number; h: number; d: number }> = { slim: { w: 0.3, h: 0.45, d: 0.125 }, campus: { w: 0.32, h: 0.47, d: 0.2 }, cargo: { w: 0.31, h: 0.46, d: 0.19 }, leather: { w: 0.295, h: 0.42, d: 0.145 }, tote: { w: 0.38, h: 0.28, d: 0.05 }, canvas: { w: 0.37, h: 0.43, d: 0.03 } };

/** Two handles of a shoulder bag: how far each stands from the middle of the mouth, how wide and thick the strap is, how far the bag hangs below the shoulder (m), and how light the strap is beside the bag (0: near black whatever the bag's colour). */
const HANDLES = { tote: { gap: 0.0315, wide: 0.017, thick: 0.0042, drop: 0.27, dyed: 0 }, canvas: { gap: 0.011, wide: 0.025, thick: 0.0022, drop: 0.29, dyed: 0.93 } };
const handles = (kind: BagKind) => HANDLES[kind === 'canvas' ? 'canvas' : 'tote'];

/**
 * An empty cotton bag, 37 by 43 cm: two flat panels sewn together at the sides and the bottom. With nothing in it the panels nearly
 * touch, the mouth sags away from the handles that carry it, and folds run down from where they are sewn on. It hangs from the middle
 * of its mouth, long side along Z, like the leather one.
 */
function softTote(nz: number, ny: number) {
  const { w, h } = SIZE.canvas, P: number[] = [], C: number[] = [], U: number[] = [], I: number[] = [], AT = 0.095;
  for (const f of [1, -1]) {
    const base = P.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) {
      const u = (i / nz) * 2 - 1, v = j / ny, z = (u * w) / 2, seam = Math.sqrt(Math.max(0, 1 - u * u)), foot = Math.min(1, (1 - v) * 7), near = Math.min(Math.abs(z - AT), Math.abs(z + AT));
      const sag = -0.016 * Math.min(1, (near / 0.075) ** 2) * (1 - v) ** 3; // the mouth hangs between the handles and droops at its corners
      const fold = (0.0042 * Math.cos((Math.abs(z) - AT) * 62) * Math.exp(-2.2 * v) + 0.003 * Math.sin(z * 41 + f * 1.3 + v * 3.1) * v) * seam * foot; // folds from the handles, softer waves lower down
      const x = f * ((0.004 + 0.009 * seam * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v * 1.15)))) * foot + 0.0006) + fold, pull = 1 - 0.035 * Math.sin(Math.PI * v) * Math.abs(u); // the sides draw in a little
      P.push(x, sag - v * h * (1 - 0.012 * (1 - Math.abs(u))), z * pull); U.push(z, v * h);
      const hem = Math.abs(v * h - 0.026) < 0.6 * (h / ny) * (ny > 10 ? 0.5 : 0) ? 0.86 : 1, c = hem * (0.94 + f * fold * 11) * (0.86 + 0.14 * seam) * (v > 0.97 ? 0.85 : 1); C.push(c, c, c, 1);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { const a = base + j * (nz + 1) + i, b = a + 1, c = a + nz + 1, d = c + 1; f > 0 ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals();
  return join([[g.toNonIndexed()], [], [], []]);
}

/** one geometry, one group per finish that is used */
function join(sets: THREE.BufferGeometry[][]) {
  const used = sets.map((s, i) => ({ s, i })).filter((q) => q.s.length), parts = used.map((q) => (q.s.length > 1 ? mergeGeometries(q.s)! : q.s[0]));
  const g = parts.length > 1 ? mergeGeometries(parts)! : parts[0].clone(); g.clearGroups(); let at = 0;
  parts.forEach((p, k) => { const n = p.attributes.position.count; g.addGroup(at, n, used[k].i); at += n; });
  return g;
}

// ------------------------------------------------------------------ the body underneath
/** Where the hair lies in the one picture a passer-by wears (tools/characters: SLOTS): u and v of its near and far corner. */
const HAIR = [432 / 1024, 736 / 1024, 832 / 1024, 1];

/** The standing figure as triangles in the wearer's own space (metres, +Z forward), without the arms, the head or the hair: a bag hangs from shoulders, not from braids. */
interface Figure { host: THREE.SkinnedMesh; toLocal: THREE.Matrix4; tri: Float32Array; pos: Float32Array; weights: [number, number][][]; at: (b?: THREE.Object3D) => THREE.Vector3; }

function figure(root: THREE.Object3D, model: THREE.Object3D, map: SlotMap): Figure | null {
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && s.visible && s.name !== 'bag') meshes.push(s); });
  const host = meshes.sort((a, b) => b.skeleton.bones.length - a.skeleton.bones.length)[0]; if (!host) return null;
  const inv = root.matrixWorld.clone().invert(), index = new Map(host.skeleton.bones.map((b, i) => [b.name, i]));
  const arms = new Set<string>(); for (const k of ['upperarmL', 'upperarmR', 'head'] as const) map[k]?.traverse((o) => arms.add(o.name));
  const tri: number[] = [], pos: number[] = [], weights: [number, number][][] = []; let toLocal = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (const m of meshes) {
    // skinned vertices live in the space of whatever holds the skeleton
    const top = m.skeleton.bones.find((b) => !(b.parent as THREE.Bone)?.isBone)!, M = inv.clone().multiply(top.parent!.matrixWorld).multiply(m.bindMatrix);
    if (m === host) toLocal = M;
    const p = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, uv = m.geometry.attributes.uv, idx = m.geometry.index, base = pos.length / 3, arm: boolean[] = [];
    const allHair = /hair|braid/i.test(`${m.name} ${(m.material as THREE.Material).name ?? ''}`), someHair = m.name === 'person' && !!uv, info = m.geometry.attributes.pInfo;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
      const w: [number, number][] = []; let a = 0;
      for (let k = 0; k < 4; k++) { const q = sw.getComponent(i, k), b = m.skeleton.bones[si.getComponent(i, k)]?.name; if (q <= 0 || !b) continue; if (arms.has(b)) a += q; else w.push([index.get(b) ?? 0, q]); }
      const hair = allHair || (info ? info.getY(i) === 5 || info.getY(i) === 6 : false) || (someHair && uv.getX(i) > HAIR[0] && uv.getY(i) > HAIR[1] && uv.getX(i) < HAIR[2]);
      weights.push(hair ? [] : w); arm.push(hair || a > 0.55);
    }
    const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) { const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2; if (!arm[a] && !arm[b] && !arm[c]) tri.push(base + a, base + b, base + c); }
  }
  const P = new Float32Array(pos), T = new Float32Array(tri.length * 3); tri.forEach((q, i) => { T[i * 3] = P[q * 3]; T[i * 3 + 1] = P[q * 3 + 1]; T[i * 3 + 2] = P[q * 3 + 2]; });
  return { host, toLocal, tri: T, pos: P, weights, at: (b) => (b ? root.worldToLocal(b.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3()) };
}

/** Distance from `o` along unit `d` to the first surface, or null. */
function cast(T: Float32Array, o: THREE.Vector3, d: THREE.Vector3): number | null {
  let best = Infinity;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2], e1x = T[i + 3] - ax, e1y = T[i + 4] - ay, e1z = T[i + 5] - az, e2x = T[i + 6] - ax, e2y = T[i + 7] - ay, e2z = T[i + 8] - az;
    const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
    const f = 1 / det, tx = o.x - ax, ty = o.y - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) * f; if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (d.x * qx + d.y * qy + d.z * qz) * f; if (w < 0 || u + w > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * f; if (t > 1e-4 && t < best) best = t;
  }
  return best === Infinity ? null : best;
}

// ------------------------------------------------------------------ straps
/** One stop on a strap's way: look from `from` towards `to`; the strap lies on the first thing in between. `free`: a point in the air. */
type Stop = { from: THREE.Vector3; to: THREE.Vector3; free?: boolean };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The line a strap takes over the body, and which way is out, evenly spaced. */
export function layStrap(tri: Float32Array, stops: Stop[], lift: number, n: number) {
  const f = new THREE.CatmullRomCurve3(stops.map((s) => s.from), false, 'centripetal'), t = new THREE.CatmullRomCurve3(stops.map((s) => s.to), false, 'centripetal'), N = 44, P: THREE.Vector3[] = [], O: THREE.Vector3[] = [], pinned: boolean[] = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), k = u * (stops.length - 1), a = f.getPoint(u), b = t.getPoint(u), d = b.clone().sub(a), len = d.length(); d.normalize();
    const free = stops[Math.round(k)].free, hit = free ? null : cast(tri, a, d);
    P.push(hit !== null && hit < len ? a.clone().addScaledVector(d, hit - lift) : a.clone().lerp(b, 0.5)); O.push(d.clone().negate()); pinned.push(hit !== null && hit < len);
  }
  // points with nothing behind them (the reach from the shoulder to the bag) go straight between their neighbours
  for (let i = 1; i < N - 1; i++) if (!pinned[i] && !stops[Math.round((i / (N - 1)) * (stops.length - 1))].free) { let a = i, b = i; while (a > 0 && !pinned[a]) a--; while (b < N - 1 && !pinned[b]) b++; P[i].copy(P[a]).lerp(P[b], (i - a) / Math.max(1, b - a)); }
  // pulled taut: a strap bridges hollows and never sinks into the cloth
  for (let it = 0; it < 60; it++) for (let i = 1; i < N - 1; i++) {
    const want = P[i - 1].clone().add(P[i + 1]).multiplyScalar(0.5).sub(P[i]), out = want.dot(O[i]);
    P[i].addScaledVector(O[i], Math.max(out, 0) * 0.6).add(want.addScaledVector(O[i], -out).multiplyScalar(0.4));
  }
  const c = new THREE.CatmullRomCurve3(P), pts = c.getSpacedPoints(n - 1), out = pts.map((_, i) => { const k = (i / (n - 1)) * (N - 1), a = Math.floor(k), b = Math.min(N - 1, a + 1); return O[a].clone().lerp(O[b], k - a); });
  const tan = pts.map((p, i) => pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize().multiplyScalar(p ? 1 : 1));
  const norm = out.map((o, i) => o.addScaledVector(tan[i], -o.dot(tan[i])).normalize());
  for (let it = 0; it < 6; it++) { const was = norm.map((q) => q.clone()); for (let i = 1; i < n - 1; i++) norm[i].copy(was[i - 1]).add(was[i]).add(was[i + 1]).addScaledVector(tan[i], -(was[i - 1].dot(tan[i]) + was[i + 1].dot(tan[i]))).normalize(); }
  return { pts, tan, norm };
}

/** Turn a strap about its own length until it lies on what is under both its edges: shoulders slope, so a strap on them does too. */
function layFlat(line: ReturnType<typeof layStrap>, tri: Float32Array, width: number) {
  const { pts, tan, norm } = line, n = pts.length; let turn: number[] = pts.map((p, i) => {
    const b = tan[i].clone().cross(norm[i]).normalize(), at = (s: number) => { const h = cast(tri, p.clone().addScaledVector(b, s * width * 0.42).addScaledVector(norm[i], 0.06), norm[i].clone().negate()); return h !== null && h < 0.12 ? 0.06 - h : null; }, l = at(-1), r = at(1);
    return l === null || r === null ? 0 : Math.max(-0.7, Math.min(0.7, Math.atan2(r - l, width * 0.84)));
  });
  for (let it = 0; it < 10; it++) turn = turn.map((q, i) => (turn[Math.max(0, i - 1)] + 2 * q + turn[Math.min(n - 1, i + 1)]) / 4);
  pts.forEach((_, i) => norm[i].applyAxisAngle(tan[i], turn[i]).normalize());
  return line;
}

/** Give a line width and thickness. `shape(u)` returns [width, thickness] along it; padded where thick, webbing where thin. */
function ribbon(line: ReturnType<typeof layStrap>, tri: Float32Array | null, shape: (u: number) => [number, number], color: (u: number, edge: number) => number, lite: boolean) {
  const { pts, tan, norm } = line, n = pts.length, sec: [number, number, number][] = lite ? [[-1, 0, 1], [-0.8, 1, 0], [0.8, 1, 0], [1, 0, 1]] : [[-1, 0, 1], [-1, 0.55, 1], [-0.8, 0.95, 1], [-0.72, 0.86, 1], [0, 1.08, 0], [0.72, 0.86, 1], [0.8, 0.95, 1], [1, 0.55, 1], [1, 0, 1]];
  const m = sec.length, P: number[] = [], C: number[] = [], U: number[] = [], I: number[] = [];
  const raise: number[] = pts.map((p, i) => { // lift a whole ring clear of the cloth when a corner of it would dig in
    if (!tri) return 0; const b = tan[i].clone().cross(norm[i]), w = shape(i / (n - 1))[0] / 2; let up = 0;
    for (const s of [-1, 0, 1]) { const h = cast(tri, p.clone().addScaledVector(b, s * w).addScaledVector(norm[i], 0.05), norm[i].clone().negate()); if (h !== null && h < 0.05) up = Math.max(up, 0.05 - h); }
    return Math.min(up, 0.022);
  });
  for (let it = 0; it < 4; it++) { const w = raise.slice(); for (let i = 1; i < n - 1; i++) raise[i] = Math.max(w[i], (w[i - 1] + w[i + 1]) / 2 * 0.98); }
  let along = 0;
  pts.forEach((p, i) => {
    const u = i / (n - 1), [w, t] = shape(u), b = tan[i].clone().cross(norm[i]).normalize(); if (i) along += p.distanceTo(pts[i - 1]);
    for (const [x, y, e] of sec) { const q = p.clone().addScaledVector(b, x * w / 2).addScaledVector(norm[i], y * t + raise[i]); P.push(q.x, q.y, q.z); const c = color(u, e); C.push(c, c, c * 1.06, 0); U.push(x * w / 2, along); }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < m; k++) { const j = (k + 1) % m, a = i * m + k, b = i * m + j, c = a + m, d = b + m; I.push(a, b, c, b, d, c); }
  for (const e of [0, (n - 1) * m]) for (let k = 1; k < m - 1; k++) e ? I.push(e, e + k, e + k + 1) : I.push(e, e + k + 1, e + k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals();
  // which way round the ribbon came out depends on the side of the body: make sure it faces out
  const nn = g.attributes.normal, mid = Math.floor(n / 2) * m + (lite ? 1 : 4); if (V(nn.getX(mid), nn.getY(mid), nn.getZ(mid)).dot(norm[Math.floor(n / 2)]) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
  return g.toNonIndexed();
}

/** a small plastic buckle or slider lying on a strap */
function buckle(line: ReturnType<typeof layStrap>, u: number, w: number, h: number, up: number) {
  const i = Math.round(u * (line.pts.length - 1)), b = line.tan[i].clone().cross(line.norm[i]).normalize(), g = new THREE.BoxGeometry(w, h, 0.006, 1, 1, 1);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(b, line.norm[i].clone().cross(b), line.norm[i]).setPosition(line.pts[i].clone().addScaledVector(line.norm[i], up)));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 4 }, (_, k) => (k % 4 === 3 ? 0 : 0.03)), 4));
  return g.toNonIndexed();
}

// ------------------------------------------------------------------ materials
/** a fine weave as a normal map, 8 mm to the tile */
let weave: THREE.DataTexture | null = null, adire: THREE.DataTexture | null = null;
function weaveMap() {
  if (weave) return weave; const n = 32, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = ((x >> 3) + (y >> 3)) & 1, a = Math.sin(((x % 8) / 8) * Math.PI * 2), b = Math.sin(((y % 8) / 8) * Math.PI * 2), i = (y * n + x) * 4; d[i] = 128 + (c ? a : 0) * 46; d[i + 1] = 128 + (c ? 0 : b) * 46; d[i + 2] = 230; d[i + 3] = 255; }
  weave = new THREE.DataTexture(d, n, n); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(125, 125); weave.generateMipmaps = true; weave.minFilter = THREE.LinearMipmapLinearFilter; weave.magFilter = THREE.LinearFilter; weave.anisotropy = 4; weave.needsUpdate = true;
  return weave;
}
/** Our own all-over print for the hand-sewn bag: adire-style diamonds with a dotted ring and a small cross between. Nobody's monogram. */
function printMap() {
  if (adire) return adire; const n = 128, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (const [cx, cy] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]]) {
      const X = Math.abs(x - cx), Y = Math.abs(y - cy), q = X + Y, r = Math.hypot(X, Y);
      if (cx === 64) { if (Math.abs(q - 50) < 2.6) v = 1; if (Math.abs(r - 20) < 5 && Math.cos(Math.atan2(y - cy, x - cx) * 8) > 0.35) v = 1; if (r < 7) v = 1; }
      else if ((X < 3.2 && Y < 14) || (Y < 3.2 && X < 14)) v = 1;
    }
    const k = v ? 255 : 150, i = (y * n + x) * 4; d[i] = k; d[i + 1] = k * (v ? 0.94 : 1); d[i + 2] = k * (v ? 0.8 : 1); d[i + 3] = 255;
  }
  adire = new THREE.DataTexture(d, n, n); adire.colorSpace = THREE.SRGBColorSpace; adire.wrapS = adire.wrapT = THREE.RepeatWrapping; adire.repeat.set(1 / 0.034, 1 / 0.034); adire.generateMipmaps = true; adire.minFilter = THREE.LinearMipmapLinearFilter; adire.magFilter = THREE.LinearFilter; adire.anisotropy = 8; adire.needsUpdate = true;
  return adire;
}
const mats: THREE.MeshStandardMaterial[] = [];
let plain: THREE.MeshStandardMaterial | null = null;
export function finishes() {
  if (!mats.length) mats.push(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, normalMap: weaveMap(), normalScale: new THREE.Vector2(0.5, 0.5), side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, map: printMap(), side: THREE.DoubleSide }));
  return mats;
}
const crowd = () => (plain ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));

// ------------------------------------------------------------------ fitting
export interface Worn {
  mesh: THREE.SkinnedMesh;
  /** what the bag hangs from, on the upper back or the shoulder */
  pivot: THREE.Bone;
  /** a backpack rests on the back: call after each pose. Absent for a bag that hangs free */
  settle?: () => void;
  /** outer side of a shoulder bag, metres from the middle of the body: the arm stays outside it */
  outside?: number;
}
/** A fitted bag for one kind of body, in colours still to be dyed. The same for everyone built on that body. */
interface Fitted { geo: THREE.BufferGeometry; pivot: { at: THREE.Vector3; inverse: THREE.Matrix4 }; low?: THREE.Vector3; mid?: THREE.Vector3; outside?: number }
const fitted = new Map<string, Fitted>(), dyedGeo = new Map<string, THREE.BufferGeometry>();

/**
 * Put a bag on someone. Call with the body standing in its rest pose at yaw 0 and matrices up to date.
 * `body` names the kind of body, so a whole crowd shares a handful of fitted bags. `lite`: the version for passers-by.
 */
export function putOn(kind: BagKind, bag: BagModel, root: THREE.Object3D, model: THREE.Object3D, map: SlotMap, color: number, body: string, lite: boolean, inside?: { name: string; geo: THREE.BufferGeometry }): Worn | null {
  const key = `${body}|${kind}|${lite}|${inside?.name ?? ''}`; let fit = fitted.get(key), host: THREE.SkinnedMesh | null = null, fig: Figure | null = null;
  if (!fit) {
    fig = figure(root, model, map); if (!fig || !map.spine3) return null; host = fig.host;
    fit = (onShoulder(kind) ? fitTote(kind, bag, fig, map, lite, inside?.geo) : fitPack(bag, fig, map, lite)) ?? undefined; if (!fit) return null;
    fit.geo.applyMatrix4(fig.toLocal.clone().invert()); fit.geo.normalizeNormals(); fitted.set(key, fit);
  } else { let n = -1; model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && s.visible && s.name !== 'bag' && s.skeleton.bones.length > n) { n = s.skeleton.bones.length; host = s; } }); }
  if (!host) return null;
  const ck = `${key}|${color}`; let geo = dyedGeo.get(ck);
  if (!geo) {
    geo = dye(fit.geo, color); if (lite) geo.clearGroups(); dyedGeo.set(ck, geo);
  }
  const mesh = new THREE.SkinnedMesh(geo, lite ? crowd() : finishes()); mesh.name = 'bag'; mesh.castShadow = mesh.receiveShadow = true;
  const { spine3, spine2, spine1 } = map; if (!spine3) return null;
  const pivot = new THREE.Bone(); pivot.name = 'bag_pivot'; pivot.position.copy(fit.pivot.at); root.add(pivot); root.updateMatrixWorld(true); spine3.attach(pivot); root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([...host.skeleton.bones, pivot], [...host.skeleton.boneInverses, fit.pivot.inverse]);
  mesh.boundingSphere = host.boundingSphere?.clone() ?? null as any; if (mesh.boundingSphere) mesh.boundingSphere.radius += 0.3; mesh.frustumCulled = !!host.boundingSphere;
  host.parent!.add(mesh); mesh.position.copy(host.position); mesh.quaternion.copy(host.quaternion); mesh.scale.copy(host.scale); mesh.updateMatrixWorld(true); mesh.bind(skeleton, host.bindMatrix);
  const settle = fit.low && fit.mid && spine1 && spine2 ? rest(root, pivot, spine3, [spine1, fit.low], [spine2, fit.mid]) : undefined;
  return { mesh, pivot, settle, outside: fit.outside };
}

function dye(from: THREE.BufferGeometry, color: number) {
  const geo = from.clone(), src = from.attributes.color, col = new Uint8Array(src.count * 3), c = new THREE.Color(color), k = [c.r, c.g, c.b];
  for (let i = 0; i < src.count; i++) for (let j = 0; j < 3; j++) col[i * 3 + j] = Math.min(255, src.getComponent(i, j) * (1 + src.getW(i) * (k[j] - 1)) * 255 + 0.5);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); return geo;
}

/** One handle of a shoulder bag along a line: leather is near black, cotton is the colour of its bag. */
function strap(kind: BagKind, line: ReturnType<typeof layStrap>, lite: boolean) {
  const { wide, thick, dyed } = handles(kind), g = ribbon(line, null, () => [wide, thick], (_, e) => (dyed ? dyed * (e ? 0.88 : 1) : e ? 0.022 : 0.032), lite);
  if (dyed) { const c = g.attributes.color; for (let i = 0; i < c.count; i++) { c.setZ(i, c.getX(i)); c.setW(i, 1); } } return g;
}
/** A bag nobody is wearing, standing on the floor at y = 0 with its front towards +Z. A leather tote's handles stand up by themselves; a cotton one's fall down over it. */
export function setDown(kind: BagKind, bag: BagModel, color: number, inside?: THREE.BufferGeometry) {
  const body = filled(bag.full, inside), straps: THREE.BufferGeometry[] = [], hd = handles(kind);
  if (onShoulder(kind)) for (const f of [1, -1]) {
    const pts = new THREE.CatmullRomCurve3([[0.095, -0.03], [0.092, 0.06], [0.078, 0.13], [0.04, 0.172], [0, 0.182], [-0.04, 0.172], [-0.078, 0.13], [-0.092, 0.06], [-0.095, -0.03]].map(([z, y]) => (kind === 'tote' ? V(f * (hd.gap + Math.max(0, y) * 0.16), y * (f > 0 ? 1 : 0.94), z) : V(f * (0.02 + 0.004 * Math.min(1, Math.max(0, y) * 20)), 0.012 - Math.abs(y - 0.012) * (f > 0 ? 0.9 : 1), z)))).getSpacedPoints(47);
    const tan = pts.map((_, i) => pts[Math.min(47, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize()), norm = pts.map((p, i) => { const o = kind === 'tote' ? V(0, p.y - 0.06, p.z) : V(f, 0, 0); return o.addScaledVector(tan[i], -o.dot(tan[i])).normalize(); });
    straps.push(strap(kind, { pts, tan, norm }, false));
  }
  const mesh = new THREE.Mesh(dye(assemble(body, straps, kind === 'canvas' ? 0 : 1), color), finishes()); mesh.castShadow = mesh.receiveShadow = true; mesh.name = `bag_${kind}`;
  // a tote lies along Z when worn and a pack's front looks back: turn both to face the room
  const g = new THREE.Group(); mesh.rotation.y = onShoulder(kind) ? -Math.PI / 2 : Math.PI; mesh.position.y = bag.h; g.add(mesh); return g;
}

/** Backs bend, bags do not. Keep a pack flat along the line from the shoulders to the waist, and let a rounded back push it out. */
function rest(root: THREE.Object3D, pivot: THREE.Bone, top: THREE.Bone, low: [THREE.Bone, THREE.Vector3], mid: [THREE.Bone, THREE.Vector3]) {
  const inTop = (v: THREE.Vector3) => top.worldToLocal(v), P = pivot.position.clone(), Q0 = pivot.quaternion.clone();
  const own = ([b, v]: [THREE.Bone, THREE.Vector3]) => b.worldToLocal(root.localToWorld(v.clone())), l = own(low), m = own(mid);
  const line = inTop(low[0].localToWorld(l.clone())).sub(P).normalize(), away = V(0, 0, -1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(top.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  const depth = inTop(mid[0].localToWorld(m.clone())).sub(P).dot(away), scale = 1 / top.getWorldScale(new THREE.Vector3()).x, a = V(0, 0, 0), b = V(0, 0, 0), n = V(0, 0, 0), q = new THREE.Quaternion(), axis = V(0, 0, 0), lean = new THREE.Quaternion();
  return () => {
    low[0].updateWorldMatrix(true, false); mid[0].updateWorldMatrix(true, false); top.updateWorldMatrix(true, false);
    inTop(low[0].localToWorld(a.copy(l))).sub(P).normalize(); q.setFromUnitVectors(line, a); pivot.quaternion.copy(q).multiply(Q0);
    n.copy(away).applyQuaternion(q); const out = inTop(mid[0].localToWorld(b.copy(m))).sub(P).dot(n) - depth;
    if (out > 0) { // tip the lower end out until the bag just touches the roundest part of the back
      inTop(mid[0].localToWorld(b.copy(m))).sub(P); axis.crossVectors(a, n).normalize(); lean.setFromAxisAngle(axis, Math.min(Math.atan2(out, Math.max(b.dot(a), 0.05 * scale)), 0.6)); pivot.quaternion.premultiply(lean);
    }
  };
}

/** Bind strap vertices to the torso underneath them, smoothly, never to an arm. */
function bind(g: THREE.BufferGeometry, fig: Figure, tie: (p: THREE.Vector3) => [number, number], anchor: number) {
  const p = g.attributes.position, S = new Uint16Array(p.count * 4), W = new Float32Array(p.count * 4), memo = new Map<string, [number, number][]>(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; let top = memo.get(k);
    if (!top) {
      const sum = new Map<number, number>(), [hold, R] = tie(v), r2 = R * R;
      if (hold < 1) { let any = 0, near = -1, least = Infinity; for (let j = 0; j < fig.weights.length; j++) { const dx = fig.pos[j * 3] - v.x, dy = fig.pos[j * 3 + 1] - v.y, dz = fig.pos[j * 3 + 2] - v.z, d = dx * dx + dy * dy + dz * dz; if (d < least) { least = d; near = j; } if (d > r2) continue; const f = (1 - d / r2) ** 2; for (const [b, w] of fig.weights[j]) { sum.set(b, (sum.get(b) ?? 0) + w * f); any += w * f; } } if (any) for (const [b, w] of sum) sum.set(b, (w / any) * (1 - hold)); else for (const [b, w] of fig.weights[near]) sum.set(b, w * (1 - hold)); } // out of reach of the body: like the nearest of it, or the strap would jump there
      sum.set(anchor, (sum.get(anchor) ?? 0) + hold); top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4); memo.set(k, top);
    }
    const t = top.reduce((a, b) => a + b[1], 0) || 1; top.forEach(([b, w], q) => { S[i * 4 + q] = b; W[i * 4 + q] = w / t; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
}
function rigid(g: THREE.BufferGeometry, bone: number) {
  const n = g.attributes.position.count, S = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { S[i * 4] = bone; W[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return g;
}
/** the model's groups plus the straps, folded into its cloth (or leather) group */
function assemble(body: THREE.BufferGeometry, straps: THREE.BufferGeometry[], finish: number) {
  const sets = split(body, [[], [], [], []]);
  sets[finish].push(...straps); return join(sets);
}

const split = (g: THREE.BufferGeometry, sets: THREE.BufferGeometry[][]) => { for (const gr of g.groups) { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, new THREE.BufferAttribute((a.array as any).slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize)); sets[gr.materialIndex!].push(q); } return sets; };
/** a bag, and what sticks out of it */
function filled(bag: THREE.BufferGeometry, inside?: THREE.BufferGeometry) { if (!inside) return bag.clone(); return join(split(inside, split(bag, [[], [], [], []]))); }

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far the top of a backpack sits below the top of the shoulders, metres: level with the shoulder blades, where students wear it. */
export const PACK_DROP = 0.125;

function fitPack(bag: BagModel, fig: Figure, map: SlotMap, lite: boolean): Fitted | null {
  const { tri } = fig, chest = fig.at(map.spine3), hips = fig.at(map.hips), J = Math.abs(fig.at(map.upperarmL).x) || 0.17, zc = chest.z;
  const top = cast(tri, V(J * 0.55, chest.y + 0.6, zc), V(0, -1, 0)); if (top === null) return null;
  const shoulder = chest.y + 0.6 - top, y0 = shoulder - PACK_DROP;
  // rest it against the back: the tilt that leaves the least air, touching but never inside
  const back: [number, number][] = []; for (let y = y0 - 0.05; y > y0 - bag.h + 0.02; y -= 0.035) for (const x of [-0.08, 0, 0.08]) { const h = cast(tri, V(x, y, zc - 0.6), V(0, 0, 1)); if (h !== null) back.push([y - y0, zc - 0.6 + h]); }
  if (back.length < 6) return null;
  let tilt = 0, z0 = 0, least = Infinity; for (let a = -0.16; a <= 0.1; a += 0.01) { const z = Math.min(...back.map(([y, q]) => q - Math.tan(a) * -y)); const air = back.reduce((s, [y, q]) => s + (q - (z + Math.tan(a) * -y)), 0) + Math.abs(a) * 0.3; if (air < least) { least = air; tilt = a; z0 = z; } }
  const M = new THREE.Matrix4().makeRotationX(tilt).setPosition(0, y0, z0 + 0.012 /* the pads squash */), body = (lite ? bag.lite : bag.full).clone().applyMatrix4(M);
  const at = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M), straps: THREE.BufferGeometry[] = [], low = y0 - bag.h * Math.cos(tilt), n = fig.host.skeleton.bones.length;
  for (const s of [1, -1]) {
    const under = shoulder - (shoulder - hips.y) * 0.42, a0 = at(s * 0.052, -0.058, 0.002), end = at(s * (bag.w / 2 - 0.012), -bag.h + 0.052, -0.010);
    const pin = (p: THREE.Vector3, d: THREE.Vector3): Stop => ({ from: p.clone().addScaledVector(d, 0.001), to: p.clone().addScaledVector(d, -0.001), free: true });
    const line = layStrap(tri, [
      pin(a0, V(0, 0.3, -1)),
      { from: V(s * J * 0.42, shoulder + 0.05, zc - 0.30), to: V(s * J * 0.44, shoulder - 0.09, zc) },
      { from: V(s * J * 0.56, shoulder + 0.30, zc - 0.03), to: V(s * J * 0.54, shoulder - 0.15, zc - 0.01) },
      { from: V(s * J * 0.62, shoulder + 0.10, zc + 0.30), to: V(s * J * 0.56, shoulder - 0.10, zc) },
      { from: V(s * J * 0.68, shoulder - 0.11, zc + 0.40), to: V(s * J * 0.58, shoulder - 0.13, zc) },
      { from: V(s * J * 1.30, under + 0.045, zc + 0.36), to: V(s * J * 0.42, under + 0.03, zc) },
      { from: V(s * J * 2.6, under - 0.03, zc + 0.12), to: V(0, under - 0.03, zc) },
      { from: V(s * J * 2.4, (under + low) / 2 + 0.0, zc - 0.14), to: V(0, (under + low) / 2, zc) },
      pin(end, V(s, 0, 0.2)),
    ], 0.0015, lite ? 16 : 72);
    layFlat(line, tri, 0.06);
    // padded to the ribs, then webbing through a slider and back under the arm
    straps.push(ribbon(line, lite ? null : tri, (u) => { const k = smooth(0.60, 0.655, u); return [0.060 + 0.004 * smooth(0, 0.2, u) - k * 0.039, 0.0115 * smooth(-0.04, 0.05, u) - k * 0.0095]; }, (u, e) => (u > 0.64 ? 0.03 : e ? 0.026 : 0.05), lite));
    if (!lite) { straps.push(buckle(line, 0.652, 0.034, 0.024, 0.004), buckle(line, 0.40, 0.05, 0.010, 0.0135)); }
  }
  // the ends move with the bag, the middle with the cloth beneath it
  for (const g of straps) bind(g, fig, (p) => { const near = smooth(0.10, 0.0, p.z - (z0 + 0.012)) * (p.y > shoulder - 0.02 ? 0.6 : 1); return [near, 0.07]; }, n);
  const P = at(0, -0.05, 0), hit = (y: number) => { const h = cast(tri, V(0, y, zc - 0.6), V(0, 0, 1)); return V(0, y, h === null ? z0 : zc - 0.6 + h); };
  return { geo: assemble(rigid(body, n), straps, 0), pivot: { at: P, inverse: hung(fig, P) }, low: hit(low + 0.05), mid: hit((y0 + low) / 2) };
}

/** A string pulled tight over points in the plane of the shoulder (z, y), front end first; `across` gives x by height. */
export function handleOver(points: [number, number][], across: (y: number) => number, n: number) {
  const front = points[0], back = points[3], p = [...points].sort((a, b) => b[0] - a[0] || a[1] - b[1]), hull: [number, number][] = [];
  for (const q of p) { // upper hull, front to back
    while (hull.length > 1) { const [az, ay] = hull[hull.length - 2], [bz, by] = hull[hull.length - 1]; if ((bz - az) * (q[1] - ay) - (by - ay) * (q[0] - az) >= 0) break; hull.pop(); }
    hull.push(q);
  }
  // both ends are the tabs on the bag, whatever sticks out further
  const mid = hull.filter((q) => q !== front && q !== back), all = [front, ...mid, back], len = [0]; for (let i = 1; i < all.length; i++) len.push(len[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
  const total = len[len.length - 1], at = (s: number) => { let i = 1; while (i < all.length - 1 && len[i] < s) i++; const t = (s - len[i - 1]) / (len[i] - len[i - 1] || 1); return [all[i - 1][0] + (all[i][0] - all[i - 1][0]) * t, all[i - 1][1] + (all[i][1] - all[i - 1][1]) * t]; };
  let P = Array.from({ length: n }, (_, i) => at((i / (n - 1)) * total));
  for (let it = 0; it < Math.ceil(n / 8); it++) P = P.map((q, i) => (i && i < n - 1 ? [(P[i - 1][0] + 2 * q[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * q[1] + P[i + 1][1]) / 4] : q));
  const pts = P.map(([z, y]) => V(across(y), y + 0.003, z)), tan = pts.map((_, i) => pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize());
  return { pts, tan, norm: tan.map((t) => V(0, -t.z, t.y).multiplyScalar(-1).addScaledVector(t, 0).normalize()).map((v, i) => { const c = V(0, top(pts) - 0.12, (front[0] + back[0]) / 2); return v.dot(pts[i].clone().sub(c)) < 0 ? v.negate() : v; }) };
}
const top = (p: THREE.Vector3[]) => Math.max(...p.map((q) => q.y));

/** On the left shoulder: two handles over it, the bag hanging flat against the side, behind the elbow. */
function fitTote(kind: BagKind, bag: BagModel, fig: Figure, map: SlotMap, lite: boolean, inside?: THREE.BufferGeometry): Fitted | null {
  const hd = handles(kind), { tri } = fig, chest = fig.at(map.spine3), hips = fig.at(map.hips), J = Math.abs(fig.at(map.upperarmL).x) || 0.16, sx = 0.74 * J, zs = fig.at(map.upperarmL).z;
  const h = cast(tri, V(sx, chest.y + 0.6, zs), V(0, -1, 0)); if (h === null) return null;
  const top = V(sx, chest.y + 0.6 - h, zs), drop = hd.drop, y0 = top.y - drop, zb = zs - 0.012;
  // clear of the ribs, waist and hip on that side
  let side = 0; for (let y = y0 + 0.02; y > y0 - bag.h; y -= 0.03) for (const z of [-0.12, -0.05, 0.02, 0.09]) { const q = cast(tri, V(0.8, y, zb + z), V(-1, 0, 0)); if (q !== null) side = Math.max(side, 0.8 - q - 0.028 * Math.min(1, (y0 - y) / 0.2)); }
  const x0 = Math.max(side, hips.x) + 0.034, body = filled(lite ? bag.lite : bag.full, inside).applyMatrix4(new THREE.Matrix4().makeTranslation(x0, y0, zb)), n = fig.host.skeleton.bones.length, straps: THREE.BufferGeometry[] = [];
  for (const f of [1, -1]) {
    const x = x0 + f * hd.gap, up = sx + f * 0.013, base = y0 - 0.03;
    // the arm goes through the loop, so the handle has to clear the shoulder in front and behind: a string pulled over all of it
    const over: [number, number][] = [[0.095 + zb, base], [zs + 0.118, top.y - 0.09], [zs - 0.112, top.y - 0.10], [zb - 0.095, base], [zs + 0.126, top.y - 0.15], [zs + 0.075, top.y - 0.03], [zs + 0.12, top.y - 0.2], [zs - 0.08, top.y - 0.035]];
    for (let a = -65; a <= 65; a += 5) { const r = (a * Math.PI) / 180, d = V(0, -Math.cos(r), -Math.sin(r)), o = V(up, top.y - 0.07, zs).addScaledVector(d, -0.3), q = cast(tri, o, d); if (q !== null && q < 0.3) over.push([o.z + d.z * (q - 0.001), o.y + d.y * (q - 0.001)]); }
    const line = handleOver(over, (y) => up + (x - up) * Math.min(1, Math.max(0, (top.y - 0.025 - y) / (top.y - 0.025 - (f > 0 ? base + 0.03 : top.y - 0.19)))), lite ? 12 : 60);
    straps.push(strap(kind, line, lite));
  }
  // the handles hang from the shoulder and swing with the bag towards the bottom
  for (const g of straps) bind(g, fig, (p) => [smooth(top.y - 0.05, y0 + 0.06, p.y), 0.05], n);
  return { geo: assemble(rigid(body, n), straps, kind === 'canvas' ? 0 : 1), pivot: { at: top.clone(), inverse: hung(fig, top) }, outside: x0 + 0.055 };
}
/** a hanging bone's inverse, for geometry that putOn has moved back to bind space */
function hung(fig: Figure, at: THREE.Vector3) { return new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z).multiply(fig.toLocal).multiply(fig.host.bindMatrix.clone().invert()); }
