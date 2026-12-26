import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../core/math';
import { materials } from '../render/MaterialLibrary';
import type { Foliage, FoliageRanges } from './Foliage';

/**
 * Campus planting, grown from cards of photographed leaves (textures/foliage/leaves.webp, built by
 * tools/textures): broad shade trees, the columnar mast trees (Polyalthia) that line Nigerian drives,
 * coconut palms, shrubs and clipped hedges. All leaves share one texture and one material.
 *
 * Two things keep cards from looking like cards: normals that point out of the crown, so a tree takes
 * light as one soft volume, and a vertex-colour occlusion term that darkens the inside and underside.
 */
type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** quarters of the leaf sheet: [u, v] of the lower-left corner */
const SHEET = { broad: [0, 0.5], fine: [0.5, 0.5], hanging: [0, 0], frond: [0.5, 0] } as const;
export type PlantKind = 'shade' | 'mast' | 'palm' | 'shrub' | 'hedge';
export interface Plant { wood: THREE.BufferGeometry | null; leaves: THREE.BufferGeometry; proxy: THREE.BufferGeometry }

class LeafBuf {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  /** corners a,b,c,d anticlockwise from the lower left of the picture */
  quad(q: V3[], sheet: readonly [number, number], normalAt: (p: V3) => V3, shadeAt: (p: V3) => number, tint: [number, number, number] = [1, 1, 1], uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const b = this.p.length / 3;
    q.forEach((v, k) => {
      const n = normalAt(v), s = shadeAt(v);
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z);
      this.u.push(sheet[0] + 0.004 + uv[k * 2] * 0.492, sheet[1] + 0.004 + uv[k * 2 + 1] * 0.492);
      this.c.push(tint[0] * s, tint[1] * s, tint[2] * s);
    });
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** a square card centred on p, facing `dir` with some roll */
  card(p: V3, dir: V3, size: number, roll: number, sheet: readonly [number, number], normalAt: (p: V3) => V3, shadeAt: (p: V3) => number, tint?: [number, number, number], aspect = 1) {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), roll));
    const h = size / 2;
    this.quad([V(-h, -h * aspect, 0), V(h, -h * aspect, 0), V(h, h * aspect, 0), V(-h, h * aspect, 0)].map((v) => v.applyQuaternion(q).add(p)), sheet, normalAt, shadeAt, tint);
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

export function shadeTree(seed: number, sheet: readonly [number, number] = SHEET.broad): Plant {
  const r = rng(seed), fork = 2.3 + r() * 0.7, R = 3.9 + r() * 1.2, H = fork + 3.2 + r() * 1.2, lean = V((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7);
  const wood = [tube([V(0, -0.1, 0), V(lean.x * 0.2, fork * 0.5, lean.z * 0.2), V(lean.x, fork, lean.z)], 0.3, 0.2, 8)];
  const leaves = new LeafBuf(), mid = V(lean.x, H - 0.6, lean.z);
  const normalAt = (p: V3) => V(p.x - mid.x, (p.y - mid.y) * 1.5 + 1.2, p.z - mid.z).normalize();
  const shadeAt = (p: V3) => {
    const out = Math.min(1, Math.hypot((p.x - mid.x) / R, ((p.y - mid.y) / 2) * 1.1, (p.z - mid.z) / R)), up = THREE.MathUtils.smoothstep(p.y, mid.y - 2, mid.y + 1.6);
    return 0.3 + 0.75 * out * (0.45 + 0.55 * up);
  };
  const tufts: { c: V3; s: number }[] = [{ c: V(lean.x, H + 0.35, lean.z), s: 1.25 }];
  const arms = 6 + Math.floor(r() * 2);
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + r() * 0.5, reach = R * (0.62 + r() * 0.2), y = H - 0.9 + r() * 1.1;
    const tip = V(lean.x + Math.cos(a) * reach, y, lean.z + Math.sin(a) * reach), knee = V(lean.x + Math.cos(a) * reach * 0.4, fork + (y - fork) * 0.6, lean.z + Math.sin(a) * reach * 0.4);
    wood.push(tube([V(lean.x, fork - 0.25, lean.z), knee, tip], 0.13, 0.035, 5));
    tufts.push({ c: tip, s: 1.05 + r() * 0.35 }, { c: V(lean.x + Math.cos(a + 0.45) * reach * 0.52, H + 0.1 + r() * 0.5, lean.z + Math.sin(a + 0.45) * reach * 0.52), s: 1.1 });
  }
  for (const t of tufts) for (let k = 0; k < 7; k++) {
    const d = V(r() - 0.5, r() * 0.75 - 0.18, r() - 0.5).normalize();
    leaves.card(t.c.clone().addScaledVector(d, 0.55 * t.s), d.clone().add(V((r() - 0.5) * 0.9, 0.5, (r() - 0.5) * 0.9)), (1.9 + r() * 0.7) * t.s, r() * 6.28, sheet, normalAt, shadeAt, [0.9 + r() * 0.25, 0.92 + r() * 0.16, 0.85 + r() * 0.2]);
  }
  return { wood: mergeGeometries(wood), leaves: leaves.build(), proxy: mergeGeometries([blob(mid.clone().setY(H - 0.2), R * 1.02, 1.75, R * 1.02, LEAF, r), stem(H - 0.8, 0.5)]) };
}

export function mastTree(seed: number): Plant {
  const r = rng(seed), H = 8.5 + r() * 2.5, leaves = new LeafBuf();
  const wide = (y: number) => (1.05 - 0.7 * Math.pow(y / H, 1.6)) * (0.55 + 0.45 * THREE.MathUtils.smoothstep(y, 0.6, 2.4));
  const normalAt = (p: V3) => V(p.x, 0.35, p.z).normalize(), shadeAt = (p: V3) => 0.32 + 0.72 * Math.min(1, Math.hypot(p.x, p.z) / (wide(Math.max(0.6, Math.min(H, p.y))) + 0.25));
  for (let y = 1.1, a = r() * 6; y < H; y += 0.17, a += 2.4) {
    const w = wide(y), d = V(Math.cos(a), 0, Math.sin(a)), s = 1.25 * (0.7 + 0.5 * (w / 1.05));
    // sprays hang: the top of each card is tied to the trunk and the foot swings out
    leaves.card(V(d.x * w * 0.62, y, d.z * w * 0.62), d.clone().add(V((r() - 0.5) * 0.5, 0.32, (r() - 0.5) * 0.5)), s, (r() - 0.5) * 0.35, SHEET.hanging, normalAt, shadeAt, [0.85 + r() * 0.25, 0.92 + r() * 0.14, 0.9], 1.35);
  }
  leaves.card(V(0, H + 0.1, 0), V(0.5, 0.2, 0.5), 0.9, 0, SHEET.hanging, normalAt, () => 1, undefined, 1.4); leaves.card(V(0, H + 0.1, 0), V(-0.5, 0.2, 0.5), 0.9, 0, SHEET.hanging, normalAt, () => 1, undefined, 1.4);
  const cone = blob(V(0, H * 0.52, 0), 1.05, H * 0.5, 1.05, DEEP, r);
  return { wood: tube([V(0, -0.1, 0), V(0, H * 0.5, 0), V(0, H * 0.96, 0)], 0.17, 0.04, 6), leaves: leaves.build(), proxy: cone };
}

export function palmTree(seed: number): Plant {
  const r = rng(seed), H = 6.5 + r() * 2.8, bend = r() * 1.3, a0 = r() * 6.28, leaves = new LeafBuf(), pts: V3[] = [];
  for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(V(Math.cos(a0) * bend * t * t, H * t - (k ? 0 : 0.1), Math.sin(a0) * bend * t * t)); }
  const top = pts[6], n = 17;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.3, rise = 1.15 - (i / n) * 1.55 + r() * 0.15, L = 2.9 + r() * 0.7, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x);
    // the rib arches out and falls; leaflets droop either side of it in a shallow V
    const rib = (t: number) => top.clone().addScaledVector(dir, L * Math.sin(Math.min(1.5, t * 1.35)) * 0.86).add(V(0, rise * L * 0.62 * t - 1.9 * t * t * (1.05 - rise * 0.22), 0));
    const segs = 4;
    for (let k = 0; k < segs; k++) for (const s of [-1, 1]) {
      const t0 = k / segs, t1 = (k + 1) / segs, w = 0.92, e0 = rib(t0).addScaledVector(side, s * w).add(V(0, -0.4, 0)), e1 = rib(t1).addScaledVector(side, s * w).add(V(0, -0.45, 0));
      const uv = [t0, 0.5, t1, 0.5, t1, 0.5 + s * 0.5, t0, 0.5 + s * 0.5];
      leaves.quad([rib(t0), rib(t1), e1, e0], SHEET.frond, (p) => V(p.x - top.x, 1.6, p.z - top.z).normalize(), (p) => 0.55 + 0.5 * Math.min(1, p.distanceTo(top) / 2) * (i < 11 ? 1 : 0.75), i > 14 ? [1.35, 1.05, 0.7] : [1, 1, 1], uv);
    }
  }
  const crown = blob(top.clone().add(V(0, -0.1, 0)), 2.5, 1.0, 2.5, LEAF, r), g = tube(pts, 0.2, 0.13, 7);
  return { wood: g, leaves: leaves.build(), proxy: mergeGeometries([crown, stem(H, 0.2)]) };
}

export function shrub(seed: number): Plant {
  const r = rng(seed), leaves = new LeafBuf(), c = V(0, 0.55, 0);
  for (let i = 0; i < 16; i++) {
    const d = V(r() - 0.5, r() * 0.7, r() - 0.5).normalize();
    leaves.card(V(d.x * 0.45, 0.45 + d.y * 0.4, d.z * 0.45), d, 0.95 + r() * 0.3, r() * 6.28, i % 3 ? SHEET.fine : SHEET.broad, (p) => V(p.x, p.y - 0.1, p.z).normalize(), (p) => 0.35 + 0.7 * Math.min(1, p.distanceTo(c) / 0.75) * THREE.MathUtils.smoothstep(p.y, -0.3, 1));
  }
  return { wood: null, leaves: leaves.build(), proxy: blob(c, 0.8, 0.6, 0.8, LEAF, r, 0) };
}

/** Two metres of clipped hedge along local X; the yellow-green Duranta that edges the campus drive. */
export function hedge(seed: number): Plant {
  const r = rng(seed), leaves = new LeafBuf(), H = 0.72, D = 0.34, tint = (): [number, number, number] => [1.55 + r() * 0.35, 1.4 + r() * 0.2, 0.85];
  const shadeAt = (p: V3) => 0.35 + 0.65 * THREE.MathUtils.smoothstep(p.y, -0.1, H);
  for (const [n, count] of [[V(0, 0.25, 1), 6], [V(0, 0.25, -1), 6], [V(0, 1, 0), 5]] as const) for (let i = 0; i < count; i++) {
    const x = -1 + ((i + 0.5) / count) * 2, top = n.y > 0.9;
    leaves.card(V(x + (r() - 0.5) * 0.15, top ? H - 0.04 : 0.3 + (i % 2) * 0.14, n.z * D * 0.85 + (r() - 0.5) * 0.06), n.clone().add(V((r() - 0.5) * 0.45, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3)), 0.82 + r() * 0.14, r() * 6.28, SHEET.fine, (p) => V(p.x * 0.1, 0.5 + p.y * 0.4, n.z + p.z * 0.5).normalize(), shadeAt, tint());
  }
  // solid middle, sampled from the dense centre of the leaf picture
  const core = new THREE.BoxGeometry(2.02, H - 0.1, D * 1.5); core.translate(0, H / 2 - 0.05, 0);
  const p = core.attributes.position, uv = core.attributes.uv, col: number[] = [];
  for (let i = 0; i < p.count; i++) { uv.setXY(i, 0.66 + uv.getX(i) * 0.16, 0.7 + uv.getY(i) * 0.08); const s = shadeAt(V(0, p.getY(i), 0)) * 0.55; col.push(1.6 * s, 1.4 * s, 0.8 * s); }
  core.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const box = core.clone().toNonIndexed(); box.deleteAttribute('uv');
  box.setAttribute('color', new THREE.Float32BufferAttribute(new Array(box.attributes.position.count).fill([0.12, 0.15, 0.03]).flat(), 3));
  return { wood: null, leaves: mergeGeometries([leaves.build(), core]), proxy: box };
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
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, vertexColors: true });
  m.envMapIntensity = 0.75;
  m.onBeforeCompile = (s) => {
    bends(s, breeze, /* glsl */`
        transformed.xz += sin(wind * 4.1 + position.x * 3.0 + position.z * 2.3 + stands.x) * (0.006 + 0.012 * blow.z) * high;`);
    // three flips the normal on back faces; these normals describe the crown, not the card, so keep them,
    // and let some light through leaves that have the sun behind them
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float through = pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.0), 3.0);
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(0.10, 0.12, 0.03) * through;
      #endif`);
  };
  return m;
}

const BUILD: Record<PlantKind, (seed: number) => Plant> = {
  shade: (s) => shadeTree(s, s % 3 === 1 ? SHEET.fine : SHEET.broad), mast: mastTree, palm: palmTree, shrub, hedge,
};
const SEEDS: Record<PlantKind, number[]> = { shade: [11, 22, 37], mast: [5, 8], palm: [3, 14, 25], shrub: [2, 7], hedge: [4] };

/** Trunks and branches, bending with their leaves. */
export function barkMaterial(breeze: Breeze) {
  const m = materials.get('bark') as THREE.MeshStandardMaterial; m.onBeforeCompile = (s) => bends(s, breeze); m.customProgramCacheKey = () => 'bark in the wind';
  return m;
}

export function plant(kind: PlantKind, at: THREE.Matrix4[], foliage: Foliage, leaf: THREE.Material, bark: THREE.Material, ranges: FoliageRanges) {
  const seeds = SEEDS[kind], flat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  seeds.forEach((seed, k) => {
    const mine = at.filter((_, i) => i % seeds.length === k); if (!mine.length) return;
    const p = BUILD[kind](seed), parts = [{ geo: p.leaves, mat: leaf }];
    if (p.wood) parts.push({ geo: p.wood, mat: bark });
    foliage.add(parts, ranges.near === ranges.far ? null : [{ geo: p.proxy, mat: flat }], mine, ranges, kind !== 'shrub');
  });
}
