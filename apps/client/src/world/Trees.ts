import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../core/math';
import { materials } from '../render/MaterialLibrary';
import type { Foliage, FoliageRanges } from './Foliage';

/**
 * Campus planting, grown from cards of painted leaves at their real size (textures/foliage/leaves.webp, tools/textures/build_leaves.py).
 * The kinds are the ones in the owner's drone video of the school: dark round shade trees, weeping mast trees (Polyalthia) along the
 * drives, whistling pines (Casuarina) in groves by the library and the art lawn, tiered almond trees, coconut palms, clipped hedges
 * and round clipped bushes. All leaves share one picture and one material.
 *
 * What keeps cards from looking like cards: a crown is made of lobes, each lit as a soft volume of its own (normals point out of the
 * lobe and the crown, not out of the card), darker underneath and towards the middle; and sprigs hang the way they grow.
 */
type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** cells of the leaf sheet: [u, v] of the lower-left corner and the width of the cell */
const SHEET = { mango: [0, 0.5, 0.25], ficus: [0.25, 0.5, 0.25], almond: [0.5, 0.5, 0.25], fine: [0.75, 0.5, 0.25], mast: [0, 0, 0.25], pine: [0.25, 0, 0.25], frond: [0.5, 0, 0.5] } as const;
type Cell = readonly [number, number, number];
type Tint = [number, number, number];
export type PlantKind = 'shade' | 'almond' | 'mast' | 'pine' | 'palm' | 'shrub' | 'hedge' | 'ball';
/** `lite`: fewer and larger cards for the middle distance; `proxy`: a solid shape for the far one. */
export interface Plant { wood: THREE.BufferGeometry | null; leaves: THREE.BufferGeometry; lite?: THREE.BufferGeometry; proxy: THREE.BufferGeometry }
const smooth = THREE.MathUtils.smoothstep, UP = V(0, 1, 0);

class LeafBuf {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  /** corners a,b,c,d anticlockwise from the lower left of the picture */
  quad(q: V3[], [cu, cv, cw]: Cell, normalAt: (p: V3) => V3, shadeAt: (p: V3) => number, tint: Tint = [1, 1, 1], uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const b = this.p.length / 3;
    q.forEach((v, k) => {
      const n = normalAt(v), s = shadeAt(v);
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z);
      this.u.push(cu + 0.002 + uv[k * 2] * (cw - 0.004), cv + 0.004 + uv[k * 2 + 1] * 0.492);
      this.c.push(tint[0] * s, tint[1] * s, tint[2] * s);
    });
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** A card `size` wide centred on p and facing `dir`, its picture upright however it leans, then rolled by `roll`. */
  card(p: V3, dir: V3, size: number, roll: number, cell: Cell, normalAt: (p: V3) => V3, shadeAt: (p: V3) => number, tint?: Tint, aspect = 1) {
    const z = dir.clone().normalize(), x = UP.clone().cross(z); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x), c = Math.cos(roll), s = Math.sin(roll), X = x.clone().multiplyScalar(c).addScaledVector(y, s), Y = y.multiplyScalar(c).addScaledVector(x, -s), h = size / 2;
    this.quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => p.clone().addScaledVector(X, a * h).addScaledVector(Y, b * h * aspect)), cell, normalAt, shadeAt, tint);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}

/** A bark-textured tube through points, tapering from r0 to r1; UVs in metres. */
function tube(pts: V3[], r0: number, r1: number, sides = 7) {
  const p: number[] = [], n: number[] = [], u: number[] = [], idx: number[] = [];
  let len = 0;
  pts.forEach((c, k) => {
    const t = k / (pts.length - 1), dir = pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
    const x = Math.abs(dir.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), a = x.clone().cross(dir).normalize(), b = dir.clone().cross(a);
    if (k) len += c.distanceTo(pts[k - 1]);
    const r = r0 + (r1 - r0) * t;
    for (let s = 0; s <= sides; s++) {
      const w = (s / sides) * Math.PI * 2, d = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w));
      p.push(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); n.push(d.x, d.y, d.z); u.push((s / sides) * Math.max(1, Math.round(r0 * 6.3)) * 1.0, len);
      if (k && s) { const q = p.length / 3 - 1, l = sides + 1; idx.push(q - l - 1, q - 1, q, q - l - 1, q, q - l); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx);
  return g;
}

/** A lumpy, softly shaded blob for the far distance: dark below, leaf-coloured above. */
function blob(c: V3, sx: number, sy: number, sz: number, col: THREE.Color, r: () => number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), pos = g.attributes.position, cols: number[] = [], seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(2)).join(), f = seen.get(k) ?? 0.8 + r() * 0.35; seen.set(k, f);
    const y = pos.getY(i), s = 0.35 + 0.65 * THREE.MathUtils.smoothstep(y, -0.9, 0.8);
    cols.push(col.r * s, col.g * s, col.b * s);
    pos.setXYZ(i, c.x + pos.getX(i) * sx * f, c.y + y * sy * f, c.z + pos.getZ(i) * sz * f);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.deleteAttribute('uv');
  return g;
}
const stem = (h: number, r: number) => {
  const g = new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1, true).toNonIndexed(); g.translate(0, h / 2, 0); g.deleteAttribute('uv');
  const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill([0.14, 0.11, 0.08]).flat(), 3)); return g;
};
const LEAF = new THREE.Color(0.075, 0.12, 0.03), DEEP = new THREE.Color(0.05, 0.085, 0.025);

/** A lobe of a crown: a bunch of sprigs round `c`, `r` across its radius, on the side of the crown that `out` points to. */
interface Lobe { c: V3; r: number; out: V3 }
/** Clothes lobes in cards. Each lobe is lit as a ball of its own that leans towards the light of the whole crown, and is dark below and behind. */
function clothe(leaves: LeafBuf, lobes: Lobe[], mid: V3, high: number, cell: Cell, each: number, size: number, r: () => number, tone: Tint, deep = 0.58) {
  for (const l of lobes) {
    const own = 0.93 + r() * 0.16, normalAt = (p: V3) => p.clone().sub(l.c).divideScalar(l.r).multiplyScalar(0.42).add(p.clone().sub(mid).normalize().multiplyScalar(0.8)).add(V(0, 0.45, 0)).normalize();
    const shadeAt = (p: V3) => { const q = p.clone().sub(l.c).divideScalar(l.r), lit = smooth(q.dot(l.out) * 0.55 + q.y * 0.6, -0.75, 0.75), up = smooth(p.y, mid.y - high, mid.y + high * 0.7); return own * (deep + (1.1 - deep) * lit * (0.66 + 0.34 * up)); };
    for (let k = 0; k < each; k++) {
      const a = k * 2.39996 + r(), y = 0.98 - (k / each) * 1.62, w = Math.sqrt(Math.max(0, 1 - y * y)), d = V(Math.cos(a) * w, y, Math.sin(a) * w).addScaledVector(l.out, 0.45).normalize();
      leaves.card(l.c.clone().addScaledVector(d, l.r * (0.42 + r() * 0.62)), d.add(V((r() - 0.5) * 1.1, 0.12, (r() - 0.5) * 1.1)), size * (0.88 + r() * 0.3), (r() - 0.5) * 1.1, cell, normalAt, shadeAt, [tone[0] * (0.93 + r() * 0.16), tone[1] * (0.95 + r() * 0.1), tone[2] * (0.9 + r() * 0.2)]);
    }
  }
}

/** Mango, ficus and the like: a short trunk, a few heavy limbs, and a dense dark dome wider than it is high. */
export function shadeTree(seed: number, kind = seed % 3): Plant {
  const r = rng(seed), fork = 1.7 + r() * 0.7, R = [4.6, 5.4, 4.0][kind] * (0.94 + r() * 0.12), high = [2.9, 2.6, 3.4][kind], mid = V((r() - 0.5) * 0.8, fork + high * 1.02, (r() - 0.5) * 0.8), lobes: Lobe[] = [];
  const n = 30; for (let i = 0; i < n; i++) { // spread over the dome like seeds on a sunflower, none quite as far out as the next
    const y = 1 - (i / (n - 1)) * 1.36, w = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + r() * 0.5, far = i % 4 === 3 ? 0.36 + r() * 0.2 : 0.62 + r() * 0.26, out = V(Math.cos(a) * w, y, Math.sin(a) * w);
    lobes.push({ c: V(mid.x + out.x * R * far, mid.y + out.y * high * far - (w > 0.9 ? r() * 0.4 : 0), mid.z + out.z * R * far), r: (1.0 + r() * 0.65) * (R / 4.6), out: V(out.x, out.y * 0.8 + 0.2, out.z).normalize() });
  }
  const knee = V(mid.x * 0.35, fork, mid.z * 0.35), wood = [tube([V(0, -0.1, 0), V(mid.x * 0.1, 0.35, mid.z * 0.1), V(mid.x * 0.2, fork * 0.55, mid.z * 0.2), knee], 0.42, 0.27, 9)], limbs: V3[] = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + r() * 0.6, e = V(mid.x + Math.cos(a) * R * 0.42, mid.y - high * 0.12 + r() * 0.9, mid.z + Math.sin(a) * R * 0.42); limbs.push(e); wood.push(tube([knee.clone().add(V(0, -0.25, 0)), V((knee.x + e.x) / 2, fork + (e.y - fork) * 0.38, (knee.z + e.z) / 2), e], 0.17, 0.08, 6)); }
  for (const l of lobes) { const e = limbs.reduce((a, b) => (a.distanceTo(l.c) < b.distanceTo(l.c) ? a : b)); wood.push(tube([e, e.clone().lerp(l.c, 0.5).add(V(0, 0.15, 0)), l.c], 0.06, 0.02, 4)); }
  const cell = kind === 1 ? SHEET.ficus : SHEET.mango, tone: Tint = kind === 0 ? [0.92, 0.92, 0.86] : kind === 1 ? [1.06, 1.02, 0.9] : [1.12, 1.02, 0.8], full = new LeafBuf(), lite = new LeafBuf();
  clothe(full, lobes, mid, high, cell, 10, 1.6 * (R / 4.6), r, tone); clothe(lite, lobes, mid, high, cell, 4, 2.4 * (R / 4.6), r, tone);
  const col = LEAF.clone().multiplyScalar(kind ? 0.95 : 0.78), far = [blob(mid, R * 0.86, high * 0.88, R * 0.86, col, r), ...lobes.filter((_, i) => i % 6 === 1).map((l) => blob(l.c, l.r * 1.25, l.r * 1.1, l.r * 1.25, col, r, 0)), stem(fork + 0.6, 0.42)];
  return { wood: mergeGeometries(wood), leaves: full.build(), lite: lite.build(), proxy: mergeGeometries(far) };
}

/** Tropical almond: a straight stem with its branches in level tiers, like a pagoda, daylight between them; a few leaves always turning red. */
export function almondTree(seed: number): Plant {
  const r = rng(seed), tiers = 6, H = 8.2 + r() * 1.6, wood = [tube([V(0, -0.1, 0), V(0.05, H * 0.4, 0.04), V(0, H * 0.97, 0)], 0.24, 0.05, 8)], full = new LeafBuf(), lite = new LeafBuf(), far: THREE.BufferGeometry[] = [];
  for (let t = 0; t < tiers; t++) {
    const y = 2.5 + ((H - 2.6) * t) / (tiers - 0.6) + r() * 0.2, R = (4.1 - 3.0 * (t / tiers) ** 1.35) * (0.86 + r() * 0.24), arms = t < 4 ? 7 : 5, slant = V((r() - 0.5) * 0.16, 0, (r() - 0.5) * 0.16), a0 = r() * 6.28, normalAt = (p: V3) => V(p.x * 0.28, 1 + (p.y - y) * 0.5, p.z * 0.28).normalize();
    const shadeAt = (p: V3) => (0.55 + 0.5 * smooth(Math.hypot(p.x, p.z), 0.3, R)) * (0.66 + 0.4 * smooth(p.y - y, -0.6, 0.4)) * (0.8 + 0.2 * (t / tiers));
    for (let i = 0; i < arms; i++) {
      const a = a0 + (i / arms) * 6.283 + (r() - 0.5) * 0.35, d = V(Math.cos(a), 0, Math.sin(a)), L = R * (0.86 + r() * 0.2); wood.push(tube([V(0, y - 0.35, 0), d.clone().multiplyScalar(L * 0.5).setY(y - 0.08), d.clone().multiplyScalar(L * 0.92).setY(y + 0.05)], 0.07, 0.02, 4));
      for (const [b, steps, size] of [[full, 3, 1.65], [lite, 2, 2.4]] as const) for (let k = 0; k < steps; k++) {
        const f = (k + 0.85) / steps, tint: Tint = [0.95 + r() * 0.2, 0.95 + r() * 0.1, 0.9], at = d.clone().multiplyScalar(L * f).add(V((r() - 0.5) * 0.7, y + (r() - 0.5) * 0.5 + L * f * (d.dot(slant) + 0.05), (r() - 0.5) * 0.7));
        b.card(at, V(d.x * 0.35 + (r() - 0.5) * 0.5, 1, d.z * 0.35 + (r() - 0.5) * 0.5), size * (1 - 0.06 * t), r() * 6.28, SHEET.almond, normalAt, shadeAt, tint); // lying flat, seen from above and below
        b.card(at.clone().add(V(0, -0.06, 0)), V(d.x + (r() - 0.5), 0.35, d.z + (r() - 0.5)), size * 0.95, (r() - 0.5) * 1.1, SHEET.almond, normalAt, shadeAt, tint, 0.72); // its edge, seen from the side
      }
    }
    far.push(blob(V(0, y, 0), R * 0.95, 0.42, R * 0.95, LEAF, r, t < 2 ? 1 : 0));
  }
  return { wood: mergeGeometries(wood), leaves: full.build(), lite: lite.build(), proxy: mergeGeometries([...far, stem(H * 0.9, 0.3)]) };
}

/** Whistling pine: tall and thin-limbed, grey-green, with the sky showing through it; its green hangs like hair from rising branches. */
export function pineTree(seed: number): Plant {
  const r = rng(seed), H = 13 + r() * 4.5, bend = (r() - 0.5) * 1.6, axis = (y: number) => V(bend * (y / H) ** 2, y, bend * 0.4 * Math.sin((y / H) * 3)), wood = [tube([V(0, -0.1, 0), axis(H * 0.3), axis(H * 0.65), axis(H * 0.97)], 0.27, 0.03, 7)], full = new LeafBuf(), lite = new LeafBuf();
  const wide = (k: number) => 3.1 * Math.sin(Math.PI * Math.min(1, 0.16 + k * 0.8)) ** 0.8 * (1 - 0.35 * k), n = 30;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), y = H * (0.2 + 0.76 * k ** 0.92), a = i * 2.39996 + r() * 0.5, from = axis(y), d = V(Math.cos(a), 0, Math.sin(a)), L = wide(k) * (0.72 + r() * 0.5), tip = from.clone().addScaledVector(d, L).add(V(0, L * (0.5 + r() * 0.35), 0)), bow = from.clone().lerp(tip, 0.5).add(V(0, -L * 0.1, 0)); wood.push(tube([from, bow, tip], 0.055 * (1.2 - k * 0.7), 0.012, 4));
    const normalAt = (p: V3) => { const c = axis(p.y); return V(p.x - c.x, 0.75, p.z - c.z).normalize(); }, shadeAt = (p: V3) => { const c = axis(Math.min(H, Math.max(0, p.y))); return (0.5 + 0.55 * smooth(Math.hypot(p.x - c.x, p.z - c.z), 0.2, 2.2)) * (0.78 + 0.22 * k); };
    for (const [b, steps, size] of [[full, 6, 1.75], [lite, 3, 2.7]] as const) for (let q = 0; q < steps; q++) {
      const f = (q + 0.9) / steps, at = from.clone().lerp(tip, f).add(V((r() - 0.5) * 0.5, -0.28 * size * 0.5, (r() - 0.5) * 0.5)), turn = r() * 6.28, tone = 0.92 + r() * 0.2; b.card(at, V(Math.cos(turn), 0.1, Math.sin(turn)), size * (0.74 + 0.3 * (1 - k)) * (0.9 + r() * 0.2), (r() - 0.5) * 0.35, SHEET.pine, normalAt, shadeAt, [tone, tone, tone * 0.98], 1.1);
    }
  }
  const col = new THREE.Color(0.085, 0.115, 0.06), far = [0.36, 0.58, 0.8].map((k, i) => blob(axis(H * k).add(V((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8)), 1.75 - i * 0.4, H * 0.17, 1.75 - i * 0.4, col, r, 1));
  return { wood: mergeGeometries(wood), leaves: full.build(), lite: lite.build(), proxy: mergeGeometries([...far, stem(H * 0.5, 0.24)]) };
}

/** Weeping mast tree: a green column up to 15 m high, all its twigs hanging. Old ones are ragged, and throw out a few arms near the top. */
export function mastTree(seed: number): Plant {
  const r = rng(seed), H = 10.5 + r() * 4, p1 = r() * 6, p2 = r() * 6, full = new LeafBuf(), lite = new LeafBuf(), wood = [tube([V(0, -0.1, 0), V((r() - 0.5) * 0.2, H * 0.5, (r() - 0.5) * 0.2), V(0, H * 0.97, 0)], 0.2, 0.04, 7)];
  const wide = (y: number, a: number) => (0.62 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.1 + (y / H) * 0.95)) ** 0.7) * (1 + 0.2 * Math.sin(y * 1.7 + p1 + a) + 0.13 * Math.sin(y * 4.1 + p2 - a * 2)) * (0.7 + 0.3 * smooth(y, 0.8, 2.6));
  const normalAt = (p: V3) => V(p.x, 0.3, p.z).normalize(), shadeAt = (p: V3) => (0.46 + 0.62 * smooth(Math.hypot(p.x, p.z), 0.12, 0.95)) * (0.86 + 0.14 * (p.y / H));
  // a sprig is tied to the stem by its upper edge and its foot swings out
  const hang = (b: LeafBuf, at: V3, d: V3, out: number, size: number, tint: Tint) => { const side = V(-d.z, 0, d.x), t = at.clone().addScaledVector(d, out * 0.35), f = at.clone().addScaledVector(d, out).add(V(0, -size * 1.25, 0)), w = size / 2; b.quad([f.clone().addScaledVector(side, -w), f.clone().addScaledVector(side, w), t.clone().addScaledVector(side, w * 0.9), t.clone().addScaledVector(side, -w * 0.9)], SHEET.mast, normalAt, shadeAt, tint); };
  for (const [b, step, size] of [[full, 0.105, 1.05], [lite, 0.24, 1.6]] as const) for (let y = 1.3, a = r() * 6; y < H + 0.25; y += step, a += 2.4) { const k = 0.86 + r() * 0.26; hang(b, V(0, y, 0), V(Math.cos(a), 0, Math.sin(a)), wide(y, a), size * (0.85 + r() * 0.3) * (y > H - 1 ? 0.75 : 1), [k, k * (0.97 + r() * 0.08), k * 0.95]); }
  for (let i = 0; i < 5; i++) { // the arms
    const y = H * (0.5 + 0.42 * r()), a = r() * 6.28, d = V(Math.cos(a), 0, Math.sin(a)), L = 1.1 + r() * 0.9, e = d.clone().multiplyScalar(L).setY(y + 0.35); wood.push(tube([V(0, y - 0.3, 0), d.clone().multiplyScalar(L * 0.55).setY(y + 0.2), e], 0.05, 0.02, 4));
    for (const b of [full, lite]) for (let q = 0; q < (b === full ? 4 : 2); q++) { const u = a + (q - 1.5) * 1.7, k = 0.9 + r() * 0.2; hang(b, d.clone().multiplyScalar(L * (0.3 + q * 0.2)).setY(y + 0.12 + q * 0.08), V(Math.cos(u), 0, Math.sin(u)), 0.26, (b === full ? 0.62 : 0.9) + r() * 0.3, [k, k, k * 0.95]); }
  }
  return { wood: mergeGeometries(wood), leaves: full.build(), lite: lite.build(), proxy: mergeGeometries([blob(V(0, H * 0.36, 0), 0.92, H * 0.34, 0.92, DEEP, r), blob(V(0, H * 0.7, 0), 1.02, H * 0.31, 1.02, DEEP, r)]) };
}

/** Coconut palm: a leaning ringed stem and two dozen fronds, the young ones up, the old ones hanging. */
export function palmTree(seed: number): Plant {
  const r = rng(seed), H = 7.5 + r() * 3.5, bend = 0.4 + r() * 1.5, a0 = r() * 6.28, full = new LeafBuf(), lite = new LeafBuf(), pts: V3[] = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(V(Math.cos(a0) * bend * t ** 1.7, H * t - (k ? 0 : 0.1), Math.sin(a0) * bend * t ** 1.7)); }
  const top = pts[8], n = 24, normalAt = (p: V3) => V(p.x - top.x, 1.5, p.z - top.z).normalize();
  for (let i = 0; i < n; i++) {
    const age = i / (n - 1), a = i * 2.39996 + r() * 0.35, d = V(Math.cos(a), 0, Math.sin(a)), side = V(-d.z, 0, d.x), L = (3.2 + r() * 0.8) * (1 - 0.3 * (1 - age) ** 4), dry = age > 0.9 ? 1 : 0;
    // it leaves the crown at a pitch that falls with age, and its own weight bends it from there
    for (const [b, segs] of [[full, 5], [lite, 3]] as const) {
      if (b === lite && i % 2) continue; let at = top.clone().add(V(0, 0.1 - age * 0.35, 0)), pitch = 1.35 - age * 1.75, w0 = 0.02; const step = L / segs;
      for (let k = 0; k < segs; k++) {
        const next = at.clone().addScaledVector(d, Math.cos(pitch) * step).add(V(0, Math.sin(pitch) * step, 0)), w1 = (b === lite ? 1.0 : 0.72) * Math.sin(Math.PI * Math.min(1, 0.22 + ((k + 1) / segs) * 0.62)), drop = 0.55 + 0.25 * age, lay = V(-Math.sin(pitch) * d.x, Math.cos(pitch), -Math.sin(pitch) * d.z);
        for (const s of [-1, 1]) { const e0 = at.clone().addScaledVector(side, s * w0).addScaledVector(lay, -w0 * drop), e1 = next.clone().addScaledVector(side, s * w1).addScaledVector(lay, -w1 * drop), u0 = k / segs, u1 = (k + 1) / segs, half = 0.5; b.quad([at, next, e1, e0], SHEET.frond, normalAt, (p) => (0.5 + 0.56 * smooth(p.distanceTo(top), 0.2, 2.2)) * (1 - 0.28 * age), dry ? [1.5, 1.05, 0.62] : [1, 1, 1], [u0, 0.5, u1, 0.5, u1, 0.5 + s * half, u0, 0.5 + s * half]); }
        at = next; w0 = w1; pitch -= (0.95 + age * 0.35) / segs * (0.7 + k * 0.28);
      }
    }
  }
  const crown = [blob(top.clone().add(V(0, 0.2, 0)), 2.5, 0.75, 2.5, LEAF, r), blob(top.clone().add(V(0, -0.7, 0)), 1.9, 0.8, 1.9, LEAF, r, 0)], g = tube(pts, 0.19, 0.11, 8);
  return { wood: g, leaves: full.build(), lite: lite.build(), proxy: mergeGeometries([...crown, stem(H, 0.2)]) };
}

export function shrub(seed: number): Plant {
  const r = rng(seed), leaves = new LeafBuf(), lobes: Lobe[] = [V(0, 0.55, 0), V(0.42, 0.38, 0.2), V(-0.34, 0.4, 0.3), V(0.05, 0.36, -0.44)].map((c) => ({ c, r: 0.42, out: V(c.x, 0.7, c.z).normalize() }));
  clothe(leaves, lobes, V(0, 0.4, 0), 0.6, seed % 2 ? SHEET.ficus : SHEET.fine, 6, 0.74, r, [1, 1, 0.9], 0.4);
  return { wood: null, leaves: leaves.build(), proxy: blob(V(0, 0.55, 0), 0.8, 0.6, 0.8, LEAF, r, 0) };
}

/** A bush clipped to a ball on a bare stem, as they stand before the ICT Centre and on the library lawn. */
export function ballTree(seed: number): Plant {
  const r = rng(seed), c = V(0, 1.95, 0), R = 1.05, leaves = new LeafBuf(), normalAt = (p: V3) => p.clone().sub(c).normalize(), shadeAt = (p: V3) => 0.42 + 0.62 * smooth(p.y - c.y, -R, R * 0.8);
  for (let i = 0; i < 46; i++) { const y = 1 - (i / 45) * 1.9, w = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = V(Math.cos(a) * w, y, Math.sin(a) * w); leaves.card(c.clone().addScaledVector(d, R * (0.86 + r() * 0.08)), d.clone().add(V((r() - 0.5) * 0.3, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3)), 0.8, r() * 6.28, SHEET.fine, normalAt, shadeAt, [0.86 + r() * 0.14, 0.9 + r() * 0.1, 0.85]); }
  const forks = [0, 1, 2].map((i) => tube([V(0, 0.7, 0), V(Math.cos(i * 2.1) * 0.25, 1.1, Math.sin(i * 2.1) * 0.25), V(Math.cos(i * 2.1) * 0.55, 1.7, Math.sin(i * 2.1) * 0.55)], 0.06, 0.03, 5)), solid = blob(c, R * 0.9, R * 0.9, R * 0.9, DEEP, () => 0.57);
  return { wood: mergeGeometries([tube([V(0, -0.1, 0), V(0.02, 0.4, 0), V(0, 0.8, 0)], 0.1, 0.08, 7), ...forks]), leaves: mergeGeometries([leaves.build(), core(solid)]), proxy: mergeGeometries([solid, stem(1.2, 0.1)]) };
}
/** A solid middle, coloured point by point, that takes its picture from a spot that is all leaf. */
function core(g: THREE.BufferGeometry) { const n = g.attributes.position.count, uv = new Float32Array(n * 2), at = g.attributes.position, c = g.attributes.color as THREE.BufferAttribute; for (let i = 0; i < n; i++) { uv[i * 2] = 0.82 + ((((at.getX(i) + at.getZ(i) * 1.7) * 0.31) % 1 + 1) % 1) * 0.1; uv[i * 2 + 1] = 0.68 + ((((at.getY(i) + at.getZ(i) * 0.6) * 0.43) % 1 + 1) % 1) * 0.14; c.setXYZ(i, c.getX(i) * 6, c.getY(i) * 5.5, c.getZ(i) * 7); } const o = g.clone(); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.setIndex([...Array(n).keys()]); return o; }

/** Two metres of clipped hedge along local X; the yellow-green Duranta that edges the campus drive. */
export function hedge(seed: number): Plant {
  const r = rng(seed), leaves = new LeafBuf(), H = 0.72, D = 0.34, tint = (): Tint => [1.42 + r() * 0.3, 1.3 + r() * 0.16, 0.72];
  const shadeAt = (p: V3) => 0.38 + 0.66 * smooth(p.y, -0.1, H);
  for (const [n, count] of [[V(0, 0.22, 1), 7], [V(0, 0.22, -1), 7], [V(0, 1, 0), 7]] as const) for (let i = 0; i < count; i++) {
    const x = -1 + ((i + 0.5) / count) * 2, top = n.y > 0.9;
    leaves.card(V(x + (r() - 0.5) * 0.15, top ? H - 0.03 : 0.28 + (i % 2) * 0.17, n.z * D * 0.88 + (r() - 0.5) * 0.05), n.clone().add(V((r() - 0.5) * 0.35, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25)), 0.74 + r() * 0.12, r() * 6.28, SHEET.fine, (p) => V(p.x * 0.1, 0.5 + p.y, n.z * 0.8 + p.z).normalize(), shadeAt, tint());
  }
  for (const s of [-1, 1]) for (const y of [0.24, 0.46]) leaves.card(V(s * 1.0, y, (r() - 0.5) * 0.12), V(s, 0.2, (r() - 0.5) * 0.3), 0.78, r() * 6.28, SHEET.fine, (p) => V(s, 0.5 + p.y, p.z).normalize(), shadeAt, tint()); // its two ends
  const box = new THREE.BoxGeometry(2.02, H - 0.1, D * 1.55).toNonIndexed(); box.translate(0, H / 2 - 0.05, 0); box.deleteAttribute('uv'); const n = box.attributes.position.count, col: number[] = [];
  for (let i = 0; i < n; i++) { const k = shadeAt(V(0, box.attributes.position.getY(i), 0)); col.push(0.085 * k, 0.105 * k, 0.022 * k); } box.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const solid = box.clone(); solid.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill([0.13, 0.155, 0.03]).flat(), 3));
  return { wood: null, leaves: mergeGeometries([leaves.build(), core(box)]), proxy: solid };
}

/** The wind as plants feel it: where it blows to on the map (x, y) and how hard, 0 to 1 (z). */
export interface Breeze { clock: { value: number }; blow: { value: THREE.Vector3 } }

/**
 * A strong wind leans the whole plant over, in waves that travel with it, and flaps the ends of the branches.
 * Wood and leaves share this, so they stay together: the push depends only on where in the plant a point is.
 */
const BEND = /* glsl */`
        vec2 stands = instanceMatrix[3].xz;
        float high = max(position.y - 0.4, 0.0), arm = min(length(position.xz), 3.0), flap = blow.z * blow.z * arm * 0.05;
        float wave = 0.62 + 0.38 * sin(wind * 0.9 - dot(stands, blow.xy) * 0.11) + 0.16 * sin(wind * 2.3 + stands.x * 0.7);
        vec2 over = blow.xy * blow.z * blow.z * wave * min(high * high * 0.018, high * 0.11);
        over += flap * vec2(sin(wind * 3.1 + position.y * 0.9 + stands.y), sin(wind * 2.7 + position.x * 0.9 + stands.x));
        // the instance may be turned and scaled: bring the push into its own space
        mat3 turned = mat3(instanceMatrix); transformed.xz += (vec3(over.x, 0.0, over.y) * turned / dot(turned[1], turned[1])).xz;
        transformed.y -= dot(over, over) * 0.35 / max(high, 1.0) + flap * 0.5 * sin(wind * 3.7 + position.z * 0.9 + stands.x);
        transformed.xz += sin(wind * 1.3 + stands.x * 0.13 + stands.y * 0.17) * 0.0175 * high;`;
function bends(s: THREE.WebGLProgramParametersWithUniforms, { clock, blow }: Breeze, more = '') {
  s.uniforms.wind = clock; s.uniforms.blow = blow;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind; uniform vec3 blow;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n      #ifdef USE_INSTANCING\n${BEND}${more}\n      #endif`);
}

/** One leaf material for every plant; leaves stir in the wind. */
export function leafMaterial(breeze: Breeze) {
  const map = new THREE.TextureLoader().load('/assets/textures/foliage/leaves.webp'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, vertexColors: true });
  m.envMapIntensity = 0.75;
  m.onBeforeCompile = (s) => {
    bends(s, breeze, /* glsl */`
        transformed.xz += sin(wind * 4.1 + position.x * 3.0 + position.z * 2.3 + stands.x) * (0.006 + 0.012 * blow.z) * high;`);
    // three flips the normal on back faces; these normals describe the crown, not the card, so keep them,
    // and let some light through leaves that have the sun behind them
    // Smaller versions of the picture average leaves with the gaps between them, so with distance a card would turn into a sheet or
    // vanish. From there on each spot of it is there or not by a grain that is fixed to the picture, in proportion to how much leaf it holds.
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      vec2 across = vec2(textureSize(map, 0)), tx = dFdx(vMapUv) * across, ty = dFdy(vMapUv) * across;
      float small = clamp(0.5 * log2(max(dot(tx, tx), dot(ty, ty))), 0.0, 6.0); vec2 grain = floor(vMapUv * across / exp2(floor(small + 0.5)));
      float cut = mix(0.42, 0.10 + 0.62 * fract(sin(dot(grain, vec2(12.9898, 78.233))) * 43758.5453), smoothstep(0.7, 2.2, small));
      vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); cut += 0.9 * (1.0 - smoothstep(0.10, 0.38, abs(dot(flat_, normalize(vViewPosition))))); // a card seen on edge is a streak: let it go
      diffuseColor.a = diffuseColor.a > cut ? 1.0 : 0.0;`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float through = pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.0), 3.0);
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(0.10, 0.12, 0.03) * through;
      #endif`);
  };
  return m;
}

const BUILD: Record<PlantKind, (seed: number) => Plant> = { shade: shadeTree, almond: almondTree, mast: mastTree, pine: pineTree, palm: palmTree, shrub, hedge, ball: ballTree };
const SEEDS: Record<PlantKind, number[]> = { shade: [12, 22, 38, 25], almond: [6, 17], mast: [5, 8, 19], pine: [4, 9, 13], palm: [3, 14, 25], shrub: [2, 7], hedge: [4], ball: [1] };

/** Trunks and branches, bending with their leaves. */
export function barkMaterial(breeze: Breeze) {
  const m = materials.get('bark') as THREE.MeshStandardMaterial; m.onBeforeCompile = (s) => bends(s, breeze); m.customProgramCacheKey = () => 'bark in the wind';
  return m;
}

export function plant(kind: PlantKind, at: THREE.Matrix4[], foliage: Foliage, leaf: THREE.Material, bark: THREE.Material, ranges: FoliageRanges) {
  const seeds = SEEDS[kind], flat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  seeds.forEach((seed, k) => {
    const mine = at.filter((_, i) => i % seeds.length === k); if (!mine.length) return;
    const p = BUILD[kind](seed), parts: { geo: THREE.BufferGeometry; mat: THREE.Material; lite?: THREE.BufferGeometry }[] = [{ geo: p.leaves, mat: leaf, lite: p.lite }];
    if (p.wood) parts.push({ geo: p.wood, mat: bark });
    foliage.add(parts, ranges.near === ranges.far ? null : [{ geo: p.proxy, mat: flat }], mine, ranges, kind !== 'shrub');
  });
}
