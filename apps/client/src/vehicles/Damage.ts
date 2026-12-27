import * as THREE from 'three';
import type { Vehicle, VehicleKind } from './Vehicle';

/**
 * What a knock does to a vehicle: the bodywork gives way where it was hit, the lamp, mirror or window nearest to it
 * breaks, and its health goes down. Health runs from 1000 to 0 and shows at the engine: nothing, light smoke, dark
 * smoke, fire, and a few seconds later it blows up (see docs/VEHICLES.md, "Damage").
 */
export const STAGE = { light: 650, dark: 390, fire: 250 } as const;
export type Stage = 'sound' | 'light' | 'dark' | 'fire' | 'wreck';
export const stageOf = (health: number): Stage => (health <= 0 ? 'wreck' : health < STAGE.fire ? 'fire' : health < STAGE.dark ? 'dark' : health < STAGE.light ? 'light' : 'sound');

/** Something that broke off or fell to pieces, for the effects and the sound: where (in the vehicle's own frame), and the piece itself if there is one. */
export interface Broken { what: 'lamp' | 'mirror' | 'window' | 'screen'; at: THREE.Vector3; piece?: THREE.Mesh }
export interface Blow {
  /** where it was hit and which way the metal is pushed, in the vehicle's own frame */
  at: THREE.Vector3; push: THREE.Vector3;
  /** how deep it goes in, how wide the thing was that hit it, and how far back the metal folds (m) */
  depth: number; wide: number; fold: number;
}

/** How far the metal may go in altogether: at either end, at the sides, and from above. */
const MOST = { end: 0.45, side: 0.17, top: 0.16 };
/** Triangles of the painted bodywork longer than this are cut up before the first dent, so it folds like sheet metal and not like cardboard. */
const FINE: Record<VehicleKind, number> = { danfo: 0.15, keke: 0.11, saloon: 0.1, suv: 0.1, suv08: 0.1, korope: 0.1 };
/** The tips of the door mirrors stick out further than this (m); `y`, `z`: where to look for them. */
const MIRROR: Record<VehicleKind, { out: number; y: [number, number]; z: [number, number] }> = {
  saloon: { out: 0.98, y: [0.3, 0.55], z: [0.7, 0.95] }, suv: { out: 0.96, y: [0.38, 0.64], z: [0.5, 0.8] }, suv08: { out: 0.97, y: [0.38, 0.62], z: [0.56, 0.85] },
  korope: { out: 0.8, y: [0.5, 0.8], z: [0.84, 1.02] }, danfo: { out: 1.12, y: [0.55, 1], z: [1.85, 2.05] }, keke: { out: 0.63, y: [0.83, 1.06], z: [0.68, 0.83] },
};

/** crush for a change of speed: bumpers take the first 2.2 m/s, after that about 3.6 cm for every m/s */
export const crush = (dv: number) => Math.max(0, (dv - 2.2) * 0.036);
/** health lost to a crash that changes the speed by `dv` in one go */
export const toll = (dv: number) => Math.max(0, (dv - 3.2) * 27);

// ---------------------------------------------------------------- noise that is the same for every triangle meeting at a point
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const TABLE = Float32Array.from({ length: 512 }, (_, i) => hash(i & 255, 3, 7)), ORDER = Uint8Array.from({ length: 512 }, (_, i) => ((i & 255) * 167 + 13) & 255);
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  const a = ORDER[i & 255] + j, b = ORDER[(i + 1) & 255] + j, aa = ORDER[a & 255] + k, ab = ORDER[(a + 1) & 255] + k, ba = ORDER[b & 255] + k, bb = ORDER[(b + 1) & 255] + k;
  const p = TABLE[aa & 255], q = TABLE[ab & 255], r = TABLE[(aa + 1) & 255], s = TABLE[(ab + 1) & 255], l = p + (TABLE[ba & 255] - p) * u, m = q + (TABLE[bb & 255] - q) * u, n = r + (TABLE[(ba + 1) & 255] - r) * u, o = s + (TABLE[(bb + 1) & 255] - s) * u;
  const c = l + (m - l) * v, d = n + (o - n) * v; return c + (d - c) * w;
}

/** One sheet of the body: what it was like new, and what it is like now. */
interface Sheet extends New { mesh: THREE.Mesh; name: string; pos: Float32Array; nor: Float32Array; col: Float32Array | null; bare: number[]; gone: Uint8Array; bent: Uint8Array }
/** A sheet as it left the factory: the same for every vehicle of its kind. */
interface New { rest: Float32Array; restN: Float32Array; restC: Float32Array | null; like: Uint32Array | null; many: number; cut: Record<string, THREE.BufferAttribute> | null }
interface Pane { web?: THREE.Object3D; sheet: Sheet; tris: number[]; at: THREE.Vector3; n: THREE.Vector3; area: number; state: 'whole' | 'cracked' | 'out'; front: boolean }

/** Cut every edge longer than `most` in half until none is left. Neighbours share their edges, so both sides are cut at the same points and no gap opens. */
export function refine(g: THREE.BufferGeometry, most: number) {
  const src = g.index ? g.toNonIndexed() : g, names = Object.keys(src.attributes), size = names.map((n) => src.attributes[n].itemSize), S = size.reduce((a, b) => a + b, 0), n = src.attributes.position.count, o = size.slice(0, names.indexOf('position')).reduce((a, b) => a + b, 0), m2 = most * most;
  let pool = new Float32Array(Math.max(1024, n * S * 3)), used = 0; const tris: number[] = [], put = () => { if ((used + 1) * S > pool.length) { const p = new Float32Array(pool.length * 2); p.set(pool); pool = p; } return used++; };
  for (let i = 0; i < n; i++) { let k = put() * S; for (let a = 0; a < names.length; a++) { const at = src.attributes[names[a]]; for (let c = 0; c < size[a]; c++) pool[k++] = at.getComponent(i, c); } }
  const far = (a: number, b: number) => { const p = a * S + o, q = b * S + o; return (pool[p] - pool[q]) ** 2 + (pool[p + 1] - pool[q + 1]) ** 2 + (pool[p + 2] - pool[q + 2]) ** 2; };
  const mid = (a: number, b: number) => { const m = put(); for (let c = 0; c < S; c++) pool[m * S + c] = (pool[a * S + c] + pool[b * S + c]) / 2; return m; };
  const todo: number[] = [];
  for (let i = 0; i < n; i += 3) {
    todo.push(i, i + 1, i + 2);
    while (todo.length) {
      const c = todo.pop()!, b = todo.pop()!, a = todo.pop()!, ab = far(a, b), bc = far(b, c), ca = far(c, a), l = Math.max(ab, bc, ca);
      if (l <= m2) tris.push(a, b, c); else if (l === ab) { const m = mid(a, b); todo.push(a, m, c, m, b, c); } else if (l === bc) { const m = mid(b, c); todo.push(a, b, m, a, m, c); } else { const m = mid(c, a); todo.push(a, b, m, m, b, c); }
    }
  }
  let from = 0; for (let a = 0; a < names.length; a++) { const s = size[a], d = new Float32Array(tris.length * s); for (let i = 0; i < tris.length; i++) for (let k = 0, p = tris[i] * S + from; k < s; k++) d[i * s + k] = pool[p + k]; g.setAttribute(names[a], new THREE.BufferAttribute(d, s)); from += s; }
  g.setIndex(null); return g;
}

/** Numbers the points of a sheet so that corners at the same place, shaded the same way, share a number: they stay smooth together when the metal bends. */
export function weld(P: Float32Array, N: Float32Array) {
  const n = P.length / 3; let bits = 4; while (1 << bits < n * 2) bits++; const mask = (1 << bits) - 1, slot = new Int32Array(mask + 1).fill(-1), like = new Uint32Array(n), r = (x: number, k: number) => Math.round(x * k); let many = 0;
  const same = (a: number, b: number) => { a *= 3; b *= 3; return Math.abs(P[a] - P[b]) < 4e-4 && Math.abs(P[a + 1] - P[b + 1]) < 4e-4 && Math.abs(P[a + 2] - P[b + 2]) < 4e-4 && N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2] > 0.9; };
  for (let i = 0; i < n; i++) {
    let h = (Math.imul(r(P[i * 3], 1000), 73856093) ^ Math.imul(r(P[i * 3 + 1], 1000), 19349663) ^ Math.imul(r(P[i * 3 + 2], 1000), 83492791)) & mask;
    while (slot[h] >= 0 && !same(slot[h], i)) h = (h + 1) & mask;
    if (slot[h] < 0) { slot[h] = i; like[i] = many++; } else like[i] = like[slot[h]];
  }
  return { like, many };
}

/** Groups of triangles of `s` that hang together, among those that `take` accepts. */
function pieces(s: Sheet, take: (i: number) => boolean) {
  const id = new Map<string, number>(), up: number[] = [], tris: number[] = [], own: number[] = [], root = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const point = (v: number) => { const k = `${Math.round(s.rest[v * 3] * 2000)},${Math.round(s.rest[v * 3 + 1] * 2000)},${Math.round(s.rest[v * 3 + 2] * 2000)}`; let n = id.get(k); if (n === undefined) { n = up.length; id.set(k, n); up.push(n); } return n; };
  for (let i = 0; i < s.rest.length / 3; i += 3) { if (!take(i)) continue; const a = point(i), b = point(i + 1), c = point(i + 2); up[root(a)] = root(b); up[root(b)] = root(c); tris.push(i); own.push(a); }
  const out = new Map<number, number[]>(); tris.forEach((t, k) => { const r = root(own[k]), l = out.get(r); if (l) l.push(t); else out.set(r, [t]); });
  return [...out.values()];
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Vector3();
const NEW = new Map<string, New>();
let sums = new Float32Array(0);
/** which triangles make up each door mirror, by kind of vehicle */
const MIRRORS = new Map<string, number[][]>();

export class Damage {
  /** lamps still working: front left, front right, rear left, rear right (a keke has one in front, which is both) */
  readonly lamps = [true, true, true, true];
  readonly mirrors = [true, true];
  private readonly sheets: Sheet[] = []; private readonly panes: Pane[] = [];
  private readonly bits: THREE.Object3D[] = [];
  /** only one headlamp, in the middle */
  private readonly single: boolean;
  /** the danfo's windows are laid on a closed body, not set in openings */
  private readonly solid: boolean;
  /** sheets that came with the vehicle; broken parts are added after them */
  private readonly made: number;

  constructor(private readonly v: Vehicle) {
    const kind = v.spec.kind;
    v.mesh.body.updateMatrixWorld(true);
    const lamps = new Set([...v.mesh.headlights, ...v.mesh.taillights].map((m) => (m.material as THREE.Material).uuid)), front = new Set(v.mesh.headlights.map((m) => (m.material as THREE.Material).uuid));
    let nth = 0;
    const take = (o: THREE.Object3D) => {
      if (o === v.cabin?.group) return; const m = o as THREE.Mesh;
      if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && m.geometry.attributes.normal) {
        const mat = m.material as THREE.MeshPhysicalMaterial, key = `${kind}|${nth++}|${m.geometry.attributes.position.count}`;
        const name = front.has(mat.uuid) ? 'bowl' : lamps.has(mat.uuid) ? 'tail' : mat.name === 'lens' ? 'lens' : mat.transparent ? 'glass' : mat.metalness < 0.1 && mat.roughness < 0.3 && mat.vertexColors ? 'cover' : 'body', shell = name === 'body' && (kind === 'danfo' || mat.isMeshPhysicalMaterial), lining = kind !== 'danfo' && name === 'body' && mat.roughness > 0.95; // the simple inside of a car: door panels must give way with the doors
        let as = NEW.get(key);
        if (!as) { // the first of its kind to be hit
          let cut: New['cut'] = null, g = m.geometry;
          if ((shell || lining) && !v.cabin) { g = refine(new THREE.BufferGeometry().copy(g), lining ? 0.2 : FINE[kind]); cut = { ...g.attributes } as Record<string, THREE.BufferAttribute>; } else if (g.index) { g = g.toNonIndexed(); cut = { ...g.attributes } as Record<string, THREE.BufferAttribute>; }
          const at = g.attributes, keep = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => (cut ? (a.array as Float32Array) : (a.array as Float32Array).slice()), rest = keep(at.position), restN = keep(at.normal), w = shell ? weld(rest, restN) : null;
          NEW.set(key, (as = { rest, restN, restC: shell && at.color ? keep(at.color) : null, like: w?.like ?? null, many: w?.many ?? 0, cut }));
        }
        if (m.userData.noMerge || as.cut) { // shared with others of its kind, or now in finer pieces
          const own = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(as.cut ?? m.geometry.attributes)) own.setAttribute(n, n === 'uv' ? (as.cut?.uv ?? a) as THREE.BufferAttribute : (a as THREE.BufferAttribute).clone());
          if (as.cut && !m.userData.noMerge) m.geometry.dispose(); m.geometry = own; own.userData.own = true;
        }
        const at = m.geometry.attributes, P = at.position as THREE.BufferAttribute, N = at.normal as THREE.BufferAttribute;
        this.sheets.push({ mesh: m, name, ...as, pos: P.array as Float32Array, nor: N.array as Float32Array, col: shell && at.color && mat.vertexColors ? (at.color.array as Float32Array) : null, bare: [mat.color.r, mat.color.g, mat.color.b].map((c) => Math.min(9, 0.34 / Math.max(0.02, c))), gone: new Uint8Array(P.count / 3), bent: new Uint8Array(P.count / 3) });
        P.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage);
      }
      for (const c of o.children) take(c);
    };
    take(v.mesh.body);
    this.made = this.sheets.length; this.solid = kind === 'danfo';
    this.single = this.sheets.filter((s) => s.name === 'bowl').every((s) => { for (let i = 0; i < s.rest.length; i += 3) if (Math.abs(s.rest[i]) > 0.2) return false; return true; });
    for (const s of this.sheets) if (s.name === 'glass') for (const tris of pieces(s, () => true)) {
      const at = new THREE.Vector3(), n = new THREE.Vector3(); let area = 0;
      for (const t of tris) { this.corners(s.rest, t); _n.crossVectors(_b.sub(_a), _c.sub(_a)); const w = _n.length() / 2; area += w; n.add(_n); this.corners(s.rest, t); at.addScaledVector(_a.add(_b).add(_c), w / 3); }
      if (area > 0.04) { at.divideScalar(area); n.normalize(); if (n.dot(_p.set(at.x, 0, at.z)) < 0) n.negate(); this.panes.push({ sheet: s, tris, at, n, area, state: 'whole', front: n.z > 0.35 && at.z > 0 }); }
    }
  }

  private corners(from: Float32Array, i: number) { _a.fromArray(from, i * 3); _b.fromArray(from, i * 3 + 3); _c.fromArray(from, i * 3 + 6); }
  /** Has the vehicle been changed at all? */
  get touched() { return this.sheets.some((s) => s.mesh.geometry.userData.hurt); }

  /** Push the metal in. Gives back what broke. */
  hit(b: Blow): Broken[] {
    const push = b.push.clone().normalize(), end = Math.abs(push.z) > Math.max(Math.abs(push.x), Math.abs(push.y)), top = !end && Math.abs(push.y) > Math.abs(push.x), most = end ? MOST.end : top ? MOST.top : MOST.side;
    const depth = Math.min(b.depth, most), back = Math.max(b.fold, depth * 2.2);
    if (depth > 0.004) for (const s of this.sheets) { if (s.name === 'glass' && !this.solid) continue; if (this.bend(s, b.at, push, depth, b.wide, back, most, end)) this.smooth(s); }
    return this.shatter(b, depth);
  }

  /** The dent itself: everything near the point goes the way it was pushed, less and less towards the back of the fold, and thin sheet buckles as it does. */
  private bend(s: Sheet, at: THREE.Vector3, push: THREE.Vector3, depth: number, wide: number, fold: number, most: number, end: boolean) {
    const { rest, pos, bent, col, bare } = s, bow = end ? 0.42 * Math.sqrt(Math.max(0, depth - 0.05) * fold) : 0, soft = 0.3 + depth * 0.4; let any = false;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i] - at.x, y = pos[i + 1] - at.y, z = pos[i + 2] - at.z, along = x * push.x + y * push.y + z * push.z;
      if (along > fold || along < -0.7) continue;
      const sx = x - along * push.x, sy = (y - along * push.y) * 0.8, sz = z - along * push.z, off = Math.max(0, Math.hypot(sx, sy, sz) - wide * 0.7) / soft; if (off > 1.6) continue;
      const w = Math.exp(-off * off * 1.8), t = Math.min(1, Math.max(0, along) / fold), go = depth * (1 - t) * (1 - t) * w; if (go < 0.0012) continue;
      any = true;
      // as new, measured from where it stands on every model: the same for all triangles that share the point
      const a = rest[i], h = rest[i + 1], c = rest[i + 2], rough = Math.min(0.055, go * 0.36), n1 = noise(a * 5 + 3, h * 5, c * 5), n2 = noise(a * 5, h * 5 + 9, c * 5), n3 = noise(a * 5, h * 5, c * 5 + 17), n4 = noise(a * 13, h * 13, c * 13 + 5) * 0.4;
      const up = bow * Math.sin(Math.PI * t) * w * Math.min(1, Math.max(0, (h - 0.05) / 0.3));
      let nx = pos[i] + push.x * go + (n1 + n4) * rough, ny = pos[i + 1] + push.y * go + (n2 + n4) * rough + up, nz = pos[i + 2] + push.z * go + (n3 - n4) * rough;
      // never further than it can go altogether, however often it is hit
      let dx = nx - a, dy = ny - h, dz = nz - c; const far = Math.hypot(dx, dy, dz), limit = Math.max(most, Math.hypot(pos[i] - a, pos[i + 1] - h, pos[i + 2] - c));
      if (far > limit) { const k = limit / far; dx *= k; dy *= k; dz *= k; }
      pos[i] = a + dx; pos[i + 1] = h + dy; pos[i + 2] = c + dz; bent[(i / 9) | 0] = 1;
      if (col && t < 0.25) { // scraped where it touched, down to primer and metal
        const k = Math.min(0.3, Math.max(0, w * (1 - t * 4) * (n4 * 1.5 + n2 * 0.5 - 0.12)) * Math.min(1, go * 12)); if (k > 0.02) for (let j = 0; j < 3; j++) col[i + j] += (bare[j] - col[i + j]) * k;
      }
    }
    if (any) { s.mesh.geometry.userData.hurt = true; s.mesh.geometry.attributes.position.needsUpdate = true; if (col) s.mesh.geometry.attributes.color.needsUpdate = true; }
    return any;
  }

  /** Turn the shading with the metal: each triangle's normals turn the way the triangle itself has turned since it was new, and corners that were smooth together are evened out, so gentle dents roll and hard ones still show their folds. */
  private smooth(s: Sheet) {
    const { rest, restN, pos, nor, bent, gone, like, many } = s; if (like) { if (sums.length < many * 3) sums = new Float32Array(many * 3); else sums.fill(0, 0, many * 3); }
    for (let t = 0; t < bent.length; t++) {
      if (!bent[t] || gone[t]) continue; const i = t * 3, o = t * 9;
      this.corners(rest, i); _n.crossVectors(_b.sub(_a), _c.sub(_a)); this.corners(pos, i); _m.crossVectors(_b.sub(_a), _c.sub(_a));
      const l = _n.length(), k = _m.length(); if (l < 1e-9 || k < 1e-9) continue; _q.setFromUnitVectors(_n.divideScalar(l), _m.divideScalar(k));
      for (let v = o; v < o + 9; v += 3) { _p.fromArray(restN, v).applyQuaternion(_q); nor[v] = _p.x; nor[v + 1] = _p.y; nor[v + 2] = _p.z; if (like) { const g = like[v / 3] * 3; sums[g] += _p.x * k; sums[g + 1] += _p.y * k; sums[g + 2] += _p.z * k; } }
    }
    for (let t = 0; t < bent.length; t++) {
      if (!bent[t]) continue; bent[t] = 0; if (!like || gone[t]) continue;
      for (let v = t * 9; v < t * 9 + 9; v += 3) { const g = like[v / 3] * 3; _p.fromArray(sums, g).normalize(); _n.fromArray(nor, v); if (_p.dot(_n) < 0.35) continue; _p.multiplyScalar(0.8).addScaledVector(_n, 0.2).normalize(); nor[v] = _p.x; nor[v + 1] = _p.y; nor[v + 2] = _p.z; }
    }
    s.mesh.geometry.attributes.normal.needsUpdate = true;
  }

  /** Lamps, mirrors and glass near the knock. */
  private shatter(b: Blow, depth: number): Broken[] {
    const out: Broken[] = [], sharp = b.wide < 0.2; if (depth < 0.03 && !sharp) return out;
    for (let k = 0; k < 4; k++) if (this.lamps[k]) { const at = this.lampAt(k); if (at && this.span(at, b, 0.55) < 0.24 + depth * 1.1) out.push(...this.breakLamp(k)); }
    for (let k = 0; k < 2; k++) if (this.mirrors[k]) { const at = this.mirrorAt(k); if (at && this.span(at, b, 0.5) < 0.2 + depth * 1.5) { const m = this.dropMirror(k); if (m) out.push(m); } }
    for (const p of this.panes) {
      if (p.state === 'out') continue; const d = this.span(p.at, b, 0.62) - Math.sqrt(p.area) * 0.42;
      if (p.front) {
        if (!sharp && this.moved(p, b, depth) > 0.07) { this.drop(p); out.push({ what: 'window', at: p.at.clone() }); } // its frame has gone from round it
        else if (p.state === 'whole' && (sharp ? d < 0.08 : depth > 0.09 && d < 0.3 + depth * 1.6)) { this.crack(p, b.at); out.push({ what: 'screen', at: p.at.clone() }); }
      }
      else if (sharp ? d < 0.06 : depth > 0.07 && d < depth * 1.7) { this.drop(p); out.push({ what: 'window', at: p.at.clone() }); }
    }
    return out;
  }
  /** How far the metal round a window has just been pushed, where it moved most. */
  private moved(p: Pane, b: Blow, depth: number) {
    const push = b.push.clone().normalize(), fold = Math.max(b.fold, depth * 2.2); let far = 0;
    for (const t of p.tris) { const o = t * 3; _p.fromArray(p.sheet.rest, o).sub(b.at); const along = _p.dot(push); if (along > fold) continue; const off = Math.max(0, _p.addScaledVector(push, -along).length() - b.wide * 0.7) / (0.3 + depth * 0.4), k = 1 - Math.max(0, along) / fold; far = Math.max(far, depth * k * k * Math.exp(-off * off * 1.8)); }
    return far;
  }
  /** How far a part is from the thing that hit the vehicle: beside it, and `k` times as far as it lies behind the face that was hit. */
  private span(at: THREE.Vector3, b: Blow, k: number) { _p.copy(at).sub(b.at); const along = _p.dot(b.push) / (b.push.length() || 1); return Math.hypot(Math.max(0, Math.sqrt(Math.max(0, _p.lengthSq() - along * along)) - (b.wide < 0.2 ? 0 : b.wide)), Math.max(0, along) * k); }

  /** Blacken the paint round a place, `k` of the way to soot each time. */
  char(at: THREE.Vector3, reach: number, k: number) {
    for (const s of this.sheets) {
      const { col, pos } = s; if (!col) continue; let any = false;
      for (let i = 0; i < col.length; i += 3) {
        const d = Math.hypot(pos[i] - at.x, pos[i + 1] - at.y, pos[i + 2] - at.z); if (d > reach) continue;
        const f = 1 - k * Math.min(1, (1 - d / reach) * 1.8) * (0.75 + 0.5 * noise(s.rest[i] * 6, s.rest[i + 1] * 6, s.rest[i + 2] * 6)); col[i] *= f; col[i + 1] *= f; col[i + 2] *= f; any = true;
      }
      if (any) { s.mesh.geometry.attributes.color.needsUpdate = true; s.mesh.geometry.userData.hurt = true; }
    }
  }

  // ---------------------------------------------------------------- the parts
  /** Middle of a lamp as new, or null if this vehicle has none there. */
  lampAt(k: number) { return this.lampPlace[k] === undefined ? (this.lampPlace[k] = this.findLamp(k)) : this.lampPlace[k]; }
  private lampPlace: (THREE.Vector3 | null)[] = [];
  private findLamp(k: number) {
    const s = this.sheets.filter((x) => x.name === (k < 2 ? 'bowl' : 'tail')), box = new THREE.Box3(), left = k % 2 === 0;
    for (const x of s) for (let i = 0; i < x.rest.length; i += 9) if (this.sideOf(x, i, k < 2) === (left ? 1 : -1) || this.sideOf(x, i, k < 2) === 0) box.expandByPoint(_a.fromArray(x.rest, i));
    return box.isEmpty() ? null : box.getCenter(new THREE.Vector3());
  }
  /** 1 left, -1 right, 0 in the middle: a single headlamp, which counts for both */
  private sideOf(s: Sheet, i: number, front: boolean) { return front && this.single ? 0 : s.rest[i] + s.rest[i + 3] + s.rest[i + 6] > 0 ? 1 : -1; }
  breakLamp(k: number): Broken[] {
    const at = this.lampAt(k); if (!at || !this.lamps[k]) return []; const front = k < 2, one = front && this.single, left = k % 2 === 0 ? 1 : -1;
    this.lamps[k] = false; if (one) this.lamps[0] = this.lamps[1] = false;
    const dead: number[] = [], box = new THREE.Box3();
    for (const s of this.sheets) if (s.name === (front ? 'bowl' : 'tail')) for (let i = 0; i < s.rest.length / 3; i += 3) if (!s.gone[i / 3] && (one || this.sideOf(s, i * 3, front) === left)) { for (let v = i * 3; v < i * 3 + 9; v++) dead.push(s.pos[v]); for (let v = i * 3; v < i * 3 + 9; v += 3) box.expandByPoint(_p.fromArray(s.rest, v)); this.hide(s, i); }
    // the clear cover in front of it is gone; what is left behind is dark
    box.expandByScalar(0.03); for (const s of this.sheets) if (s.name === 'lens' || s.name === 'cover') for (let i = 0; i < s.rest.length / 3; i += 3) { this.corners(s.rest, i); if (!s.gone[i / 3] && box.containsPoint(_a) && box.containsPoint(_b) && box.containsPoint(_c)) this.hide(s, i); }
    for (let i = 0; i < dead.length; i += 9) { const j = (hash(dead[i] * 91, dead[i + 1] * 91, dead[i + 2] * 91) + 1) * 0.012; for (let v = i + 2; v < i + 9; v += 3) dead[v] -= front ? j : -j; } // broken up, not a clean bowl
    this.part(dead, SMASHED()); this.sync();
    return [{ what: 'lamp', at }];
  }

  /** Something broken that stays on the vehicle, and is dented with it from now on. */
  private part(P: number[], mat: THREE.Material, off?: THREE.Vector3) {
    if (off) for (let i = 0; i < P.length; i += 3) { P[i] += off.x; P[i + 1] += off.y; P[i + 2] += off.z; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat), pos = g.attributes.position.array as Float32Array, nor = g.attributes.normal.array as Float32Array;
    m.receiveShadow = true; this.v.mesh.body.add(m); this.bits.push(m); this.sheets.push({ mesh: m, name: 'bit', rest: pos.slice(), restN: nor.slice(), restC: null, like: null, many: 0, cut: null, pos, nor, col: null, bare: [], gone: new Uint8Array(P.length / 9), bent: new Uint8Array(P.length / 9) });
  }

  private mirrorTris(k: number): { s: Sheet; tris: number[] }[] {
    const kind = this.v.spec.kind, own = this.sheets.slice(0, this.made), key = `${kind}|${k}|${own.map((s) => s.rest.length)}`, w = MIRROR[kind], left = k === 0 ? 1 : -1, inner = w.out - (kind === 'danfo' ? 0.24 : 0.13); let of = MIRRORS.get(key);
    if (!of) MIRRORS.set(key, (of = own.map((s) => {
      if (s.name !== 'body' && s.name !== 'cover') return []; const R = s.rest, in3 = (p: number) => R[p] * left > inner && R[p + 1] > w.y[0] && R[p + 1] < w.y[1] && R[p + 2] > w.z[0] && R[p + 2] < w.z[1];
      return pieces(s, (i) => in3(i * 3) && in3(i * 3 + 3) && in3(i * 3 + 6)).filter((t) => t.some((i) => Math.max(R[i * 3] * left, R[i * 3 + 3] * left, R[i * 3 + 6] * left) > w.out)).flat();
    })));
    return of.map((tris, i) => ({ s: this.sheets[i], tris })).filter((e) => e.tris.length);
  }
  private mirrorPlace: (THREE.Vector3 | null)[] = [];
  mirrorAt(k: number) {
    if (this.mirrorPlace[k] === undefined) { const box = new THREE.Box3(); for (const { s, tris } of this.mirrorTris(k)) for (const i of tris) box.expandByPoint(_a.fromArray(s.rest, i * 3)); this.mirrorPlace[k] = box.isEmpty() ? null : box.getCenter(new THREE.Vector3()); }
    return this.mirrorPlace[k];
  }
  /** The mirror comes off in one piece. */
  dropMirror(k: number): Broken | null {
    const at = this.mirrorAt(k); if (!at || !this.mirrors[k]) return null; this.mirrors[k] = false;
    const piece = new THREE.Group() as unknown as THREE.Mesh;
    for (const { s, tris } of this.mirrorTris(k)) {
      const p: number[] = [], n: number[] = [], c: number[] = [], C = s.mesh.geometry.attributes.color;
      for (const i of tris) { for (let v = i; v < i + 3; v++) { p.push(s.pos[v * 3] - at.x, s.pos[v * 3 + 1] - at.y, s.pos[v * 3 + 2] - at.z); n.push(s.nor[v * 3], s.nor[v * 3 + 1], s.nor[v * 3 + 2]); if (C) c.push(C.getX(v), C.getY(v), C.getZ(v)); } this.hide(s, i); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      const m = new THREE.Mesh(g, s.mesh.material); m.castShadow = m.receiveShadow = true; piece.add(m);
    }
    this.sync(); return { what: 'mirror', at: at.clone(), piece };
  }

  /** Side and rear windows are toughened glass: they go to pieces all at once and leave the frame empty. */
  private drop(p: Pane) {
    p.state = 'out'; p.web?.removeFromParent();
    if (this.solid) this.part(p.tris.flatMap((i) => Array.from(p.sheet.pos.subarray(i * 3, i * 3 + 9))), HOLE(), p.n.clone().multiplyScalar(0.003)); for (const i of p.tris) this.hide(p.sheet, i); this.sync();
  }
  /** A windscreen is two sheets with plastic between them: it stays in and turns into a web of cracks round the knock. */
  private crack(p: Pane, at: THREE.Vector3) {
    p.state = 'cracked'; const web = crackTexture(); if (!web) return;
    const a = new THREE.Vector3(1, 0, 0).addScaledVector(p.n, -p.n.x).normalize(), b = new THREE.Vector3().crossVectors(p.n, a), from = at.clone().sub(p.at), box = new THREE.Box2();
    for (const i of p.tris) for (let v = i; v < i + 3; v++) { _p.fromArray(p.sheet.rest, v * 3).sub(p.at); box.expandByPoint(new THREE.Vector2(_p.dot(a), _p.dot(b))); }
    const x = THREE.MathUtils.clamp(from.dot(a), box.min.x * 0.72, box.max.x * 0.72), y = THREE.MathUtils.clamp(from.dot(b), box.min.y * 0.5, box.max.y * 0.5), P: number[] = [], U: number[] = [], N: number[] = [];
    for (const i of p.tris) for (let v = i; v < i + 3; v++) { _p.fromArray(p.sheet.pos, v * 3); P.push(_p.x + p.n.x * 0.004, _p.y + p.n.y * 0.004, _p.z + p.n.z * 0.004); N.push(p.n.x, p.n.y, p.n.z); _p.fromArray(p.sheet.rest, v * 3).sub(p.at); U.push((_p.dot(a) - x) / 1.5 + 0.5, (_p.dot(b) - y) / 1.5 + 0.5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const m = new THREE.Mesh(g, cracked(web)); m.renderOrder = 3; p.web = m; this.v.mesh.body.add(m); this.bits.push(m);
  }
  get glass() { return this.panes.map((p) => ({ at: p.at, n: p.n, area: p.area, state: p.state, front: p.front })); }

  /** Shrink a triangle to a point: it is no longer drawn, whichever list of triangles is in use (the driver's seat view has its own). */
  private hide(s: Sheet, i: number) { s.gone[i / 3] = 1; for (let v = 1; v < 3; v++) for (let k = 0; k < 3; k++) s.pos[(i + v) * 3 + k] = s.pos[i * 3 + k]; s.mesh.geometry.userData.hurt = s.mesh.userData.moved = true; }
  private sync() { for (const s of this.sheets) if (s.mesh.userData.moved) { s.mesh.userData.moved = false; s.mesh.geometry.attributes.position.needsUpdate = true; } }

  /** Run `work` with the bodywork as it was when new: the cabin is fitted to the real windows and doors, not to dented ones. */
  asNew<T>(work: () => T): T {
    const now = this.sheets.map((s) => ({ p: s.pos.slice(), n: s.nor.slice() })); for (const s of this.sheets) { s.pos.set(s.rest); s.nor.set(s.restN); }
    const r = work(); this.sheets.forEach((s, i) => { s.pos.set(now[i].p); s.nor.set(now[i].n); }); return r;
  }

  /** Good as new. */
  repair() {
    this.sheets.length = this.made;
    for (const s of this.sheets) { s.pos.set(s.rest); s.nor.set(s.restN); if (s.col && s.restC) { s.col.set(s.restC); s.mesh.geometry.attributes.color.needsUpdate = true; } s.gone.fill(0); s.mesh.geometry.userData.hurt = false; s.mesh.geometry.attributes.position.needsUpdate = s.mesh.geometry.attributes.normal.needsUpdate = true; }
    for (const b of this.bits) { b.removeFromParent(); (b as THREE.Mesh).geometry.dispose(); } this.bits.length = 0;
    this.lamps.fill(true); this.mirrors.fill(true); for (const p of this.panes) p.state = 'whole';
  }
  dispose() { for (const b of this.bits) (b as THREE.Mesh).geometry.dispose(); for (const s of this.sheets) if (s.mesh.geometry.userData.own) s.mesh.geometry.dispose(); }
}

let smashed: THREE.MeshStandardMaterial | null = null;
let hole: THREE.MeshStandardMaterial | null = null;
/** an empty window in a side that has no opening behind it */
const HOLE = () => (hole ??= new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 1, side: THREE.DoubleSide }));
const SMASHED = () => (smashed ??= new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide, flatShading: true }));

/** What broken parts are drawn with, so it can be made ready before the first crash. */
export function brokenMaterials() { const t = crackTexture(); return [SMASHED(), HOLE(), ...(t ? [cracked(t)] : [])]; }
const cracked = (t: THREE.Texture): THREE.Material => (t.userData.on ??= new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.35 }));

let web: THREE.Texture | null = null;
/** A star of cracks with rings between its rays, drawn once. */
function crackTexture() {
  if (web || typeof document === 'undefined') return web;
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); if (!g) return null;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), mid = S / 2, rays: { a: number; bend: number[] }[] = [];
  const n = 23; for (let i = 0; i < n; i++) rays.push({ a: ((i + (rnd() - 0.5) * 0.7) / n) * Math.PI * 2, bend: Array.from({ length: 9 }, () => (rnd() - 0.5) * 0.14) });
  const at = (r: { a: number; bend: number[] }, d: number) => { const t = Math.min(7.99, (d / mid) * 8), k = Math.floor(t), a = r.a + r.bend[k] + (r.bend[k + 1] - r.bend[k]) * (t - k); return [mid + Math.cos(a) * d, mid + Math.sin(a) * d] as const; };
  g.lineCap = 'round';
  for (const r of rays) { const end = mid * (0.35 + rnd() * 0.65); for (let d = 6; d < end; d += 9) { const [x, y] = at(r, d), [u, v] = at(r, Math.min(end, d + 9)), f = 1 - d / end; g.strokeStyle = `rgba(236,244,246,${0.35 + f * 0.6})`; g.lineWidth = 0.7 + f * 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); } }
  for (let k = 0, d = 20; d < mid * 0.72; k++, d *= 1.24 + rnd() * 0.12) for (let i = 0; i < n; i++) { if (rnd() > 1.05 - k * 0.07) continue; const j = d * (0.93 + rnd() * 0.14), [x, y] = at(rays[i], j), [u, v] = at(rays[(i + 1) % n], j * (0.95 + rnd() * 0.1)); g.strokeStyle = `rgba(232,242,245,${0.75 - (d / mid) * 0.6})`; g.lineWidth = 0.7 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); }
  // crushed white where it was struck
  const w = g.createRadialGradient(mid, mid, 0, mid, mid, 62); w.addColorStop(0, 'rgba(240,246,247,.85)'); w.addColorStop(0.45, 'rgba(236,243,245,.42)'); w.addColorStop(1, 'rgba(236,243,245,0)'); g.fillStyle = w; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 420; i++) { const a = rnd() * 7, d = rnd() ** 2 * 120; g.fillStyle = `rgba(245,250,250,${0.3 + rnd() * 0.5})`; g.fillRect(mid + Math.cos(a) * d, mid + Math.sin(a) * d, 1 + rnd() * 3, 1 + rnd() * 2); }
  web = new THREE.CanvasTexture(c); web.colorSpace = THREE.SRGBColorSpace; web.anisotropy = 4; web.generateMipmaps = true; return web;
}
