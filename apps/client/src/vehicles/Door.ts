import * as THREE from 'three';
import type { Vehicle, VehicleKind } from './Vehicle';

type P2 = [z: number, y: number];
/** The driver's door as the shut lines on each model draw it, seen from the side; the hinge at its front edge, and how far in from the skin it reaches. */
interface Cut { line: P2[]; hinge: [x: number, z: number]; /** widest it opens, radians */ wide: number; /** window line, and how much the glass leans in above it */ belt: number; skin: number; lean: number; handle: P2 }
export const DOORS: Partial<Record<VehicleKind, Cut>> = {
  saloon: { line: [[0.924, -0.262], [0.944, -0.09], [0.951, 0], [0.961, 0.15], [0.956, 0.24], [0.935, 0.3], [0.93, 0.36], [0.9, 0.44], [0.82, 0.49], [0.74, 0.535], [0.58, 0.62], [0.42, 0.672], [0.26, 0.7], [0.1, 0.734], [-0.06, 0.75], [-0.162, 0.756], [-0.156, 0.3], [-0.156, 0.18], [-0.158, 0.06], [-0.162, -0.06], [-0.171, -0.18], [-0.178, -0.262]], hinge: [0.86, 0.92], wide: 1.08, belt: 0.37, skin: 0.8, lean: 0.62, handle: [-0.06, 0.245] },
  suv: { line: [[0.795, -0.262], [0.818, -0.12], [0.83, 0], [0.835, 0.12], [0.823, 0.24], [0.809, 0.3], [0.8, 0.4], [0.77, 0.56], [0.69, 0.622], [0.61, 0.68], [0.45, 0.752], [0.29, 0.804], [0.13, 0.846], [-0.03, 0.866], [-0.215, 0.874], [-0.214, 0.42], [-0.203, 0.3], [-0.195, 0.18], [-0.192, 0.03], [-0.202, -0.12], [-0.217, -0.24], [-0.22, -0.262]], hinge: [0.82, 0.79], wide: 1.08, belt: 0.42, skin: 0.78, lean: 0.45, handle: [-0.1, 0.3] },
  suv08: { line: [[0.84, -0.262], [0.869, -0.12], [0.886, 0], [0.894, 0.15], [0.893, 0.24], [0.885, 0.4], [0.88, 0.505], [0.77, 0.592], [0.61, 0.71], [0.5, 0.77], [0.37, 0.818], [0.21, 0.845], [0.05, 0.86], [-0.11, 0.88], [-0.212, 0.885], [-0.21, 0.36], [-0.199, 0.24], [-0.201, 0.06], [-0.209, -0.06], [-0.218, -0.18], [-0.223, -0.262]], hinge: [0.86, 0.84], wide: 1.08, belt: 0.42, skin: 0.81, lean: 0.45, handle: [-0.1, 0.3] },
  korope: { line: [[0.832, -0.212], [0.888, -0.12], [0.927, -0.06], [0.997, 0], [1.075, 0.035], [1.09, 0.12], [1.097, 0.3], [1.11, 0.42], [1.097, 0.6], [1.085, 0.66], [1.032, 0.72], [0.965, 0.78], [0.885, 0.84], [0.834, 0.9], [0.75, 1.0], [0.655, 1.046], [0.4, 1.06], [0.135, 1.068], [0.147, 0.96], [0.149, 0.84], [0.128, 0.66], [0.124, 0.54], [0.154, 0.36], [0.141, 0.18], [0.141, 0.035], [0.225, 0.02], [0.26, -0.03], [0.262, -0.212]], hinge: [0.66, 1.05], wide: 1.12, belt: 0.56, skin: 0.68, lean: 0.24, handle: [0.24, 0.4] },
};

const inside = (L: P2[], z: number, y: number) => { let on = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if (a[1] > y !== b[1] > y && z < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
/** Does the stretch from p to q touch the triangle (all seen from the side)? */
const touches = (p: P2, q: P2, t: P2[]) => {
  let lo = 0, hi = 1; const dz = q[0] - p[0], dy = q[1] - p[1], s = Math.sign((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) || 1;
  for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], ez = (b[0] - a[0]) * s, ey = (b[1] - a[1]) * s, n = ez * (p[1] - a[1]) - ey * (p[0] - a[0]), d = ez * dy - ey * dz; if (Math.abs(d) < 1e-12) { if (n < 0) return false; } else { const u = -n / d; if (d > 0) lo = Math.max(lo, u); else hi = Math.min(hi, u); } }
  return hi - lo > 1e-6;
};

export interface Piece { door: Record<string, number[]>; stay: Record<string, number[]>; keep: number[] }
/** Parts a sheet along a door's outline: `door` and `stay` are new triangles (the ones the line runs through are cut), `keep` the corners of those that are left alone. */
export function part(g: THREE.BufferGeometry, L: P2[], deep: (y: number, z: number) => number, index = g.index): Piece {
  const A = Object.entries(g.attributes) as [string, THREE.BufferAttribute][], P = g.attributes.position, idx = index, n = idx ? idx.count : P.count, at = (i: number) => (idx ? idx.getX(i) : i), out: Piece = { door: {}, stay: {}, keep: [] }; for (const [k] of A) { out.door[k] = []; out.stay[k] = []; }
  const z0 = Math.min(...L.map((p) => p[0])), z1 = Math.max(...L.map((p) => p[0])), y0 = Math.min(...L.map((p) => p[1])), y1 = Math.max(...L.map((p) => p[1]));
  const S = A.reduce((s, [, a]) => s + a.itemSize, 0), read = (v: number) => { const r = new Array<number>(S); let k = 0; for (const [, a] of A) for (let c = 0; c < a.itemSize; c++) r[k++] = a.getComponent(v, c); return r; }; let po = 0; for (const [k, a] of A) { if (k === 'position') break; po += a.itemSize; }
  const put = (to: Record<string, number[]>, t: number[][]) => { for (const c of t) { let k = 0; for (const [name, a] of A) for (let i = 0; i < a.itemSize; i++) to[name].push(c[k++]); } };
  for (let i = 0; i < n; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2), za = P.getZ(a), zb = P.getZ(b), zc = P.getZ(c), ya = P.getY(a), yb = P.getY(b), yc = P.getY(c);
    if (Math.max(za, zb, zc) < z0 || Math.min(za, zb, zc) > z1 || Math.max(ya, yb, yc) < y0 || Math.min(ya, yb, yc) > y1 || (P.getX(a) + P.getX(b) + P.getX(c)) / 3 < deep((ya + yb + yc) / 3, (za + zb + zc) / 3)) { out.keep.push(a, b, c); continue; }
    const flat: P2[] = [[za, ya], [zb, yb], [zc, yc]], cuts: [P2, P2][] = []; for (let k = 0; k < L.length; k++) { const p = L[k], q = L[(k + 1) % L.length]; if (touches(p, q, flat)) cuts.push([p, q]); }
    if (!cuts.length) { if (inside(L, (za + zb + zc) / 3, (ya + yb + yc) / 3)) put(out.door, [read(a), read(b), read(c)]); else out.keep.push(a, b, c); continue; }
    let bits = [[read(a), read(b), read(c)]];
    for (const [p, q] of cuts) {
      const side = (v: number[]) => (q[0] - p[0]) * (v[po + 1] - p[1]) - (q[1] - p[1]) * (v[po + 2] - p[0]), next: number[][][] = [];
      for (const t of bits) {
        const d = t.map(side), e = 1e-7; if (d.every((x) => x > -e) || d.every((x) => x < e)) { next.push(t); continue; }
        for (const s of [1, -1]) { const poly: number[][] = []; for (let k = 0; k < 3; k++) { const u = t[k], v = t[(k + 1) % 3], du = d[k] * s, dv = d[(k + 1) % 3] * s; if (du >= 0) poly.push(u); if ((du > 0 && dv < 0) || (du < 0 && dv > 0)) { const f = du / (du - dv); poly.push(u.map((x, m) => x + (v[m] - x) * f)); } } for (let k = 2; k < poly.length; k++) next.push([poly[0], poly[k - 1], poly[k]]); }
      }
      bits = next;
    }
    for (const t of bits) put(inside(L, (t[0][po + 2] + t[1][po + 2] + t[2][po + 2]) / 3, (t[0][po + 1] + t[1][po + 1] + t[2][po + 1]) / 3) ? out.door : out.stay, t);
  }
  return out;
}

interface Ready { parts: { m: THREE.Mesh; p: Piece }[]; rim: { door: THREE.BufferGeometry; jamb: THREE.BufferGeometry } | null; paint: THREE.Mesh | null }
const sheet = (d: Record<string, number[]>, like: THREE.BufferGeometry) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(d)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), (like.attributes[k] as THREE.BufferAttribute).itemSize)); return g; };

/** The driver's door of a car while it is not shut: cut out of the bodywork and the lining when it first moves, and put back when it closes. */
export class Door {
  /** 0 shut, 1 wide open */
  open = 0;
  private cut: Cut; private leaf: THREE.Group | null = null; private frame: THREE.Group | null = null; private was: { g: THREE.BufferGeometry; index: THREE.BufferAttribute | null }[] = [];
  constructor(private v: Vehicle) { this.cut = DOORS[v.spec.kind]!; }

  /** The handle on the outside (or the pull on the inside), in the vehicle's own frame, wherever the door is now. */
  handle(within = false, out = new THREE.Vector3()) {
    const [z, y] = this.cut.handle, [hx, hz] = this.cut.hinge, a = this.open * this.cut.wide, x = this.v.spec.half[0] - (within ? 0.13 : -0.01) - hx, dz = z + (within ? 0.12 : 0) - hz; return out.set(hx + x * Math.cos(a) - dz * Math.sin(a), y - (within ? 0.05 : 0), hz + x * Math.sin(a) + dz * Math.cos(a));
  }
  /** Swing it (0 to 1). */
  swing(to: number) {
    to = Math.max(0, Math.min(1, to)); if (to > 0.002 && !this.leaf) { while (!this.prepare()); this.apart(); } this.open = to; if (this.leaf) this.leaf.rotation.y = -to * this.cut.wide; if (to <= 0.002 && this.leaf) this.whole();
  }
  private work: Generator<void, Ready> | null = null; private ready: Ready | null = null;
  /** Gets the cutting done beforehand, a piece at each call, while somebody walks up to it. True when there is nothing left to do. */
  prepare() { if (this.leaf || this.ready) return true; const r = (this.work ??= this.cutting()).next(); if (r.done) { this.ready = r.value; this.work = null; } return !!r.done; }
  /** Nobody is going to open it after all. */
  forget() { if (!this.leaf) { this.ready = null; this.work = null; } }
  private *cutting(): Generator<void, Ready> {
    const v = this.v, c = this.cut, body = v.mesh.body, out: Ready = { parts: [], rim: null, paint: null }, skins: { g: THREE.BufferGeometry; d: Piece['door'] }[] = []; let most = 0;
    v.lookInside(true, 'door'); const cabin = v.cabin!, meshes: THREE.Mesh[] = [...cabin.shells]; body.updateMatrixWorld(true); const own = body.matrixWorld.clone().invert(), index = new Map<THREE.BufferGeometry, THREE.BufferAttribute | null>();
    const seen = (o: THREE.Object3D) => { if (o === cabin.group || !o.visible) return; const m = o as THREE.Mesh; if (m.isMesh && m.geometry.attributes.normal && !(m as THREE.InstancedMesh).isInstancedMesh) { const e = own.clone().multiply(m.matrixWorld).elements; if (Math.abs(e[0] - 1) + Math.abs(e[5] - 1) + Math.abs(e[10] - 1) + Math.abs(e[12]) + Math.abs(e[13]) + Math.abs(e[14]) < 1e-3) meshes.push(m); } for (const k of o.children) seen(k); }; seen(body);
    for (const m of meshes) index.set(m.geometry, m.geometry.index); v.lookInside(false, 'door'); yield; // as it looks with the door open; from here on in small steps
    const deep = (y: number) => c.skin - 0.1 - Math.max(0, y - c.belt) * c.lean;
    for (const m of meshes) {
      const p = part(m.geometry, c.line, deep, index.get(m.geometry)); if (!p.door.position.length) continue; const outside = !cabin.shells.includes(m); out.parts.push({ m, p });
      if (outside && !(m.material as THREE.Material).name?.startsWith('lens')) skins.push({ g: m.geometry, d: p.door }); const size = p.door.position.length * ((m.material as THREE.Material).name === 'paint' ? 1000 : 1); if (outside && !(m.material as THREE.Material).transparent && size > most) { most = size; out.paint = m; } if (m.geometry.attributes.position.count > 9000) yield;
    }
    yield; if (out.paint) out.rim = this.rim(skins, out.paint.geometry); return out;
  }
  private apart() {
    const v = this.v, body = v.mesh.body, leaf = new THREE.Group(), frame = new THREE.Group(), [hx, hz] = this.cut.hinge, hang = new THREE.Group(), r = this.ready!; this.ready = null; v.lookInside(true, 'door'); // what is behind the door: the cabin
    leaf.position.set(hx, 0, hz); hang.position.set(-hx, 0, -hz); leaf.add(hang);
    for (const { m, p } of r.parts) {
      this.was.push({ g: m.geometry, index: m.geometry.index }); m.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(p.keep), 1));
      for (const [d, to] of [[p.door, hang], [p.stay, frame]] as const) if (d.position.length) { const o = new THREE.Mesh(sheet(d, m.geometry), m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; to.add(o); }
    }
    if (r.rim && r.paint) for (const [g, to] of [[r.rim.door, hang], [r.rim.jamb, frame]] as const) { const o = new THREE.Mesh(g, r.paint.material); o.receiveShadow = true; to.add(o); } // the thickness of the door, and the frame it shuts against
    for (const o of v.cabin!.leaf.children as THREE.Mesh[]) { // the padding round its window goes no further than the door does
      const g = o.geometry, P = g.attributes.position, keep: number[] = [], within = (i: number) => inside(this.cut.line, P.getZ(i), P.getY(i)); this.was.push({ g, index: g.index }); for (let i = 0; i < P.count; i += 3) if (P.getY(i) < this.cut.belt - 0.06 || (within(i) && within(i + 1) && within(i + 2))) keep.push(i, i + 1, i + 2); g.setIndex(keep);
    }
    hang.add(v.cabin!.leaf); body.add(leaf, frame); this.leaf = leaf; this.frame = frame;
  }
  /** Strips along the outline, from the skin inwards. */
  private rim(skins: { g: THREE.BufferGeometry; d: Piece['door'] }[], like: THREE.BufferGeometry) {
    if (!skins.length) return null; const L = this.cut.line, path: P2[] = []; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)); for (let k = 0; k < n; k++) path.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    const most = this.v.spec.half[0] + 0.01, cz = path.reduce((s, p) => s + p[0], 0) / path.length, cy = path.reduce((s, p) => s + p[1], 0) / path.length;
    const skin = ([z0, y0]: P2) => { // how far out the skin is here
      const z = z0 + (cz - z0) * 0.02, y = y0 + (cy - y0) * 0.02; let best = -1;
      for (const { d } of skins) { const P = d.position; for (let i = 0; i < P.length; i += 9) {
        const az = P[i + 2], ay = P[i + 1], bz = P[i + 5] - az, by = P[i + 4] - ay, dz = P[i + 8] - az, dy = P[i + 7] - ay, D = bz * dy - by * dz; if (Math.abs(D) < 1e-10) continue; const u = ((z - az) * dy - (y - ay) * dz) / D, w = (bz * (y - ay) - by * (z - az)) / D; if (u < -0.02 || w < -0.02 || u + w > 1.02) continue;
        const x = P[i] + u * (P[i + 3] - P[i]) + w * (P[i + 6] - P[i]); if (x > best && x < most) best = x;
      } } return best;
    };
    const X = path.map(skin); for (let i = 0; i < X.length; i++) if (X[i] < 0) { let k = 1; while (k < X.length && X[(i + k) % X.length] < 0) k++; X[i] = X[(i + k) % X.length]; }
    const make = (thick: number, sign: number, off: number) => {
      const d: Record<string, number[]> = {}; for (const k of Object.keys(like.attributes)) d[k] = []; const n = path.length, mean = [0, 0];
      let turn = 0; for (let i = 0; i < n; i++) { const a = path[i], b = path[(i + 1) % n]; turn += a[0] * b[1] - b[0] * a[1]; } const w = Math.sign(turn);
      for (let i = 0; i < n; i++) {
        const a = path[i], b = path[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nz = ((b[1] - a[1]) / l) * w * sign, ny = (-(b[0] - a[0]) / l) * w * sign, q = (p: P2, x: number): [number, number, number] => [x, p[1] + ny * off, p[0] + nz * off], A = q(a, X[i] - 0.004), B = q(b, X[(i + 1) % n] - 0.004), C = q(b, X[(i + 1) % n] - thick), D = q(a, X[i] - thick);
        const face = new THREE.Vector3(...B).sub(new THREE.Vector3(...A)).cross(new THREE.Vector3(...C).sub(new THREE.Vector3(...A))), good = face.y * ny + face.z * nz > 0, tri = good ? [A, B, C, A, C, D] : [A, C, B, A, D, C];
        for (const p of tri) { d.position.push(...p); d.normal.push(0, ny, nz); if (d.color) d.color.push(...new Array(like.attributes.color.itemSize).fill(1)); if (d.uv) d.uv.push(...mean); }
      }
      for (const k of Object.keys(d)) if (!d[k].length) d[k] = new Array((d.position.length / 3) * like.attributes[k].itemSize).fill(0); return sheet(d, like);
    };
    return { door: make(0.075, 1, 0), jamb: make(0.13, -1, 0.004) };
  }
  private whole() {
    for (const { g, index } of this.was) g.setIndex(index); this.was = []; const c = this.v.cabin; if (c) c.group.add(c.leaf); for (const g of [this.leaf, this.frame]) { g?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.geometry.userData.kept) m.geometry.dispose(); }); g?.removeFromParent(); } this.leaf = this.frame = null; this.v.lookInside(false, 'door');
  }
  /** Put everything back at once (it is being wrecked, or taken away). */
  shut() { this.open = 0; this.forget(); if (this.leaf) this.whole(); }
}
