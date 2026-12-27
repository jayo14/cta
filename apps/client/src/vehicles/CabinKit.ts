import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roundedBox } from './VehicleModels';

export type P3 = [number, number, number];
/** The finishes inside a vehicle. `pad` is the top of the dashboard, `card` its lower half and the doors. */
export type Finish = 'pad' | 'card' | 'insert' | 'seat' | 'felt' | 'shade' | 'carpet' | 'black' | 'gloss' | 'silver' | 'chrome' | 'red' | 'amber';

/** A smooth line through a few points (Catmull-Rom), `per` steps between each two. */
export function through(p: number[][], per = 4): number[][] {
  const out: number[][] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < per; k++) {
    const t = k / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push(b.map((_, n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)));
  }
  out.push([...p[p.length - 1]]); return out;
}
/** Read a table of [key, ...values] at `k`, eased between its rows. */
export function read(table: number[][], k: number): number[] {
  if (k <= table[0][0]) return table[0].slice(1);
  for (let i = 1; i < table.length; i++) if (k <= table[i][0]) { const [a, b] = [table[i - 1], table[i]], t = (k - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, n) => v + (b[n + 1] - v) * t); }
  return table[table.length - 1].slice(1);
}
/** 1 at the middle, 0 from `w` outwards, round in between */
export const swell = (d: number, w: number) => (Math.abs(d) >= w ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / w));

/**
 * A panel turned to the driver: x runs to the driver's right, y up the panel, z out of it. `tilt` leans its top
 * towards the windscreen, `yaw` turns its face to the left.
 */
export const facing = (at: P3, tilt = 0, yaw = 0) => new THREE.Matrix4().makeTranslation(...at)
  .multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(tilt)).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
/** a rounded rectangle as a ring of points, wider or narrower at the top by `flare` */
export function outline(w: number, h: number, r: number, flare = 0, n = 5): [number, number][] {
  const out: [number, number][] = [], c = Math.min(r, w / 2, h / 2);
  for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) {
    const t = (a + i / n) * Math.PI / 2; out.push([sx * (w / 2 - c + (sy * flare) / 2) + c * Math.cos(t), sy * (h / 2 - c) + c * Math.sin(t)]);
  }
  return out;
}

/** Collects parts by finish and turns each finish into one mesh. */
export class CabinKit {
  private bins = new Map<Finish, THREE.BufferGeometry[]>();
  private frame: THREE.Matrix4 | null = null;
  /** where the people are: surfaces laid with `skin` turn their front to it, or their own shadow offset would throw stripes on them */
  heart: THREE.Vector3 | null = null;

  /** everything added by `build` is placed in this frame */
  within(m: THREE.Matrix4, build: () => void) { const was = this.frame; this.frame = was ? was.clone().multiply(m) : m; build(); this.frame = was; return this; }
  add(g: THREE.BufferGeometry, f: Finish, at?: P3, turn?: P3) {
    if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')));
    if (at) g.translate(...at);
    if (this.frame) g.applyMatrix4(this.frame);
    const h = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(h.attributes)) if (a !== 'position' && a !== 'normal') h.deleteAttribute(a);
    (this.bins.get(f) ?? this.bins.set(f, []).get(f)!).push(h); return this;
  }
  box(w: number, h: number, d: number, f: Finish, at: P3, turn?: P3, r = Math.min(w, h, d) * 0.28) { return this.add(roundedBox(w, h, d, Math.max(0.0008, r), 2), f, at, turn); }
  /** a small plain block, for slats, keys and pointers nobody sees the edges of */
  slab(w: number, h: number, d: number, f: Finish, at: P3, turn?: P3) { return this.add(new THREE.BoxGeometry(w, h, d), f, at, turn); }
  /** a surface laid over rows of points, smooth both ways */
  skin(rows: number[][][], f: Finish, round = false) {
    const n = rows[0].length, P: number[] = [], I: number[] = []; for (const r of rows) for (const p of r) P.push(p[0], p[1], p[2]);
    for (let k = 0; k < rows.length - (round ? 0 : 1); k++) for (let i = 0; i < n - 1; i++) { const a = k * n + i, b = ((k + 1) % rows.length) * n + i; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    if (this.heart && !this.frame) {
      const N = g.attributes.normal; let s = 0; for (let i = 0; i < N.count; i++) s += N.getX(i) * (this.heart.x - P[i * 3]) + N.getY(i) * (this.heart.y - P[i * 3 + 1]) + N.getZ(i) * (this.heart.z - P[i * 3 + 2]);
      if (s < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
    }
    return this.add(g, f);
  }
  tube(p: P3[], r: number, f: Finish, sides = 8) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), Math.max(6, p.length * 6), r, sides), f); }
  /** a turned part: profile of [radius, height] standing on `at` along `axis` */
  turned(profile: [number, number][], f: Finish, at: P3, axis: P3 = [0, 0, -1], sides = 20) {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis).normalize())); return this.add(g, f, at);
  }
  /** a cushion: a box with every edge generously rounded, bent by `warp`. Its points are laid out on the box, so long and thin ones stay round at the ends. */
  cushion(hx: number, hy: number, hz: number, f: Finish, at: P3, turn?: P3, warp?: (p: THREE.Vector3) => void, n = 4.5) {
    const cuts = (h: number) => THREE.MathUtils.clamp(Math.round(h / 0.022), 5, 22), box = new THREE.BoxGeometry(2, 2, 2, cuts(hx), cuts(hy), cuts(hz)); box.deleteAttribute('uv'); box.deleteAttribute('normal');
    const g = mergeVertices(box, 1e-5), P = g.attributes.position, p = new THREE.Vector3(), bend = (v: number) => Math.sin((v * Math.PI) / 2); // points crowd towards the edges, where the surface turns
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); p.set(bend(p.x), bend(p.y), bend(p.z)); p.multiplyScalar((Math.abs(p.x) ** n + Math.abs(p.y) ** n + Math.abs(p.z) ** n) ** (-1 / n)); p.set(p.x * hx, p.y * hy, p.z * hz); warp?.(p); P.setXYZ(i, p.x, p.y, p.z); }
    g.computeVertexNormals(); return this.add(g, f, at, turn);
  }

  /** One mesh per finish. Grain and weave are laid on square to whichever way a face looks. `open`: how much daylight reaches a point that looks a certain way. */
  into(root: THREE.Object3D, mats: Record<Finish, THREE.Material>, open?: (p: THREE.Vector3, n: THREE.Vector3) => number) { fit(root, this.made(open), mats); }
  /** The same as geometry only, to be kept and used again. */
  made(open?: (p: THREE.Vector3, n: THREE.Vector3) => number): Made {
    const out: Made = []; for (const [f, list] of this.bins) {
      const g = mergeGeometries(list)!, P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
      for (let i = 0; i < P.count; i += 3) { // by whole triangles, or the pattern would shear across an edge
        const nx = Math.abs(N.getX(i) + N.getX(i + 1) + N.getX(i + 2)), ny = Math.abs(N.getY(i) + N.getY(i + 1) + N.getY(i + 2)), nz = Math.abs(N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2));
        for (let k = i; k < i + 3; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k); uv.set(ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y], k * 2); }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (open) shade(g, open);
      out.push([f, g]);
    }
    this.bins.clear(); return out;
  }
}

/** Parts of a cabin, one geometry for each finish. */
export type Made = [Finish, THREE.BufferGeometry][];
export function fit(root: THREE.Object3D, made: Made, mats: Record<Finish, THREE.Material>) { for (const [f, g] of made) { const m = new THREE.Mesh(g, mats[f]); m.receiveShadow = true; m.userData.noMerge = true; root.add(m); } }

/** Store on every point how much of the sky's light reaches it. */
export function shade(g: THREE.BufferGeometry, open: (p: THREE.Vector3, n: THREE.Vector3) => number, flip = 1) {
  const P = g.attributes.position, N = g.attributes.normal, o = new Float32Array(P.count), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) o[i] = open(p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i).multiplyScalar(flip));
  g.setAttribute('open', new THREE.BufferAttribute(o, 1)); return g;
}
/** Indoors the sky only comes in through the windows: takes the ambient light down by the `open` stored on each point. `sun` false: no direct light either, for thin things up under the roof. */
export function roofed<T extends THREE.Material>(m: T, sun = true): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float open; varying float vOpen;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpen = open;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOpen;')
.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #ifdef USE_ENVMAP // light that has bounced round a cabin comes from everywhere, and has lost most of the ground's colour
        iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(0.3, 0.55, 0.15))), 0.75) * 0.6 + getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * vec3(0.33, 0.31, 0.27);
      #endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vOpen; reflectedLight.indirectSpecular *= vOpen;${sun ? '' : ' reflectedLight.directDiffuse *= 0.0; reflectedLight.directSpecular *= 0.0;'}`);
  };
  m.customProgramCacheKey = () => `roofed ${sun}`; return m;
}

/** The same surface with every triangle a centimetre wider and a hair further out: put behind a body shell, it stops daylight coming in through the seams and pinholes of the model. */
export function backing(g: THREE.BufferGeometry, wants: (x: number, y: number, z: number) => boolean, by = 0.01): THREE.BufferGeometry {
  const P = g.attributes.position, out: number[] = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), count = g.index ? g.index.count : P.count;
  for (let i = 0; i < count; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, g.index ? g.index.getX(i + k) : i + k); if (!wants(v[0].x, v[0].y, v[0].z)) continue;
    n.copy(v[1]).sub(v[0]).cross(e[0].copy(v[2]).sub(v[0])); if (n.lengthSq() < 1e-14) continue; n.normalize();
    for (let k = 0; k < 3; k++) e[k].copy(v[(k + 1) % 3]).sub(v[k]).cross(n).normalize(); // the way out over each edge
    for (let k = 0; k < 3; k++) { const a = e[(k + 2) % 3], b = e[k], m = Math.min(2.5, 1 / Math.max(0.05, 1 + a.dot(b))) * by; out.push(v[k].x + (a.x + b.x) * m + n.x * 0.002, v[k].y + (a.y + b.y) * m + n.y * 0.002, v[k].z + (a.z + b.z) * m + n.z * 0.002); }
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return r;
}

/** Surface relief drawn as heights on a small canvas and turned into a normal map. `scale`: repeats per metre. */
function relief(size: number, scale: number, height: (x: number, y: number) => number, strength: number) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); if (!g) return null;
  const d = g.createImageData(size, size), h = (x: number, y: number) => height((x + size) % size, (y + size) % size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = new THREE.Vector3((h(x - 1, y) - h(x + 1, y)) * strength, (h(x, y - 1) - h(x, y + 1)) * strength, 1).normalize();
    d.data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], (y * size + x) * 4);
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(scale); t.anisotropy = 4; return t;
}
let reliefs: { grain: THREE.Texture | null; weave: THREE.Texture | null; felt: THREE.Texture | null } | null = null;
function textures() {
  if (reliefs) return reliefs;
  const noise = (seed: number, size: number) => { const v = new Float32Array(size * size); let s = seed; for (let i = 0; i < v.length; i++) { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9; v[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296; } return (x: number, y: number) => v[(y % size) * size + (x % size)]; };
  const a = noise(7, 64), b = noise(19, 64), soft = (n: (x: number, y: number) => number, x: number, y: number) => (n(x, y) * 2 + n(x + 1, y) + n(x, y + 1) + n(x + 63, y) + n(x, y + 63)) / 6;
  return reliefs = {
    grain: relief(64, 30, (x, y) => soft(a, x, y), 1.1), // moulded plastic, like fine leather
    weave: relief(32, 75, (x, y) => ((x >> 2) + (y >> 2)) & 1 ? Math.sin((x & 3) * 1.05) : Math.sin((y & 3) * 1.05), 0.5),
    felt: relief(64, 22, (x, y) => soft(b, x, y), 0.8),
  };
}

/** Colours of one interior. */
export interface Colours { pad: number; card: number; insert: number; seat: number; felt: number; silver?: number }
export function finishes(c: Colours): Record<Finish, THREE.Material> {
  const t = textures(), make = (color: number, roughness: number, metalness = 0, normalMap: THREE.Texture | null = null, bump = 1) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide }); if (normalMap) { m.normalMap = normalMap; m.normalScale.setScalar(bump); } return roofed(m); };
  return {
    pad: make(c.pad, 0.74, 0, t.grain, 0.4), card: make(c.card, 0.7, 0, t.grain, 0.35), insert: make(c.insert, 0.95, 0, t.weave, 0.4), seat: make(c.seat, 0.95, 0, t.weave, 0.55), felt: make(c.felt, 1, 0, t.felt, 0.3), shade: roofed(new THREE.MeshStandardMaterial({ color: c.felt, roughness: 1 }), false),
    carpet: make(0x1d1c1b, 1, 0, t.felt), black: make(0x161618, 0.58, 0, t.grain, 0.25), gloss: make(0x0b0b0d, 0.22), silver: make(c.silver ?? 0x9b9da0, 0.42, 0.55), chrome: make(0xd6d8da, 0.16, 1), red: make(0xb3161b, 0.45), amber: make(0xd8701c, 0.4),
  };
}
