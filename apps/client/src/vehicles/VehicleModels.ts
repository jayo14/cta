import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIVERY, makeCar, type CarId, type Detail } from './CarModels';
import { makeTvsKing, UNION_BLUE } from './KekeModel';

/** Procedurally built vehicle meshes. Forward is +Z, left is +X. Origin = chassis centre. */
export interface VehicleMesh {
  body: THREE.Group;
  wheels: THREE.Object3D[];
  /** parts that turn with the front wheel but do not roll (keke mudguard and strut) */
  fork?: THREE.Object3D;
  /** handlebar: its origin sits on the steering column, `userData.axis` is the column */
  bar?: THREE.Object3D;
  headlights: THREE.Mesh[];
  taillights: THREE.Mesh[];
}

const paint = (color: number, rough = 0.35) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 });
const matte = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 });
const glass = () => new THREE.MeshPhysicalMaterial({ color: 0x1b2430, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.72, clearcoat: 1 });
const chrome = () => new THREE.MeshStandardMaterial({ color: 0xd0d0d0, roughness: 0.2, metalness: 1 });
const lightMat = (color: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.3 });

export function roundedBox(w: number, h: number, d: number, r: number, seg = 3) {
  // Rounded box from an extruded rounded rectangle (profile in X/Y, extruded along Z) with bevel.
  const shape = new THREE.Shape();
  const x = -w / 2 + r, y = -h / 2 + r, ww = w - 2 * r, hh = h - 2 * r;
  shape.moveTo(x, y - r + r);
  shape.absarc(x, y, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(x + ww, y, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(x + ww, y + hh, r, 0, Math.PI * 0.5, false);
  shape.absarc(x, y + hh, r, Math.PI * 0.5, Math.PI, false);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: seg, curveSegments: seg });
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeVertexNormals();
  return g;
}

/**
 * A body skinned over cross-sections. At each station along z the section is a list of [half-width, height]
 * from the sill up and over to the centre line; heights are clamped between the sill line (which arches
 * over the wheels) and the deck line, so bonnet, screen and boot all come out of one smooth surface.
 */
interface LoftSpec { z: number[]; section: (z: number) => [number, number][]; bottom: (z: number) => number; top: (z: number) => number }
function loft(s: LoftSpec) {
  const P: number[] = [], I: number[] = []; let n = 0;
  for (const z of s.z) {
    const lo = s.bottom(z), hi = s.top(z), half = s.section(z).map(([x, y]) => [x, Math.min(hi, Math.max(lo, y))]);
    const ring = [...half.map(([x, y]) => [x, y]), ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    n = ring.length; for (const [x, y] of ring) P.push(x, y, z);
  }
  for (let k = 0; k < s.z.length - 1; k++) for (let i = 0; i < n - 1; i++) { const q = k * n + i; I.push(q, q + 1, q + n, q + 1, q + n + 1, q + n); }
  for (const [k, flip] of [[0, true], [s.z.length - 1, false]] as const) { // close the ends
    const b = P.length / 3, src = P.slice(k * n * 3, (k + 1) * n * 3); let y = 0; for (let i = 0; i < n; i++) y += src[i * 3 + 1] / n;
    P.push(...src, 0, y, s.z[k]); for (let i = 0; i < n - 1; i++) I.push(b + n, ...(flip ? [b + i + 1, b + i] : [b + i, b + i + 1]));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const f = g.toNonIndexed(); f.computeVertexNormals(); return smooth(f);
}
/** Smooth normals across faces that meet at less than ~35 degrees; keep creases sharp. */
function smooth(g: THREE.BufferGeometry, cos = 0.82) {
  const p = g.attributes.position, fn = g.attributes.normal.clone(), at = new Map<string, number[]>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); (at.get(k) ?? at.set(k, []).get(k)!).push(i); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), sum = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(fn, i); sum.set(0, 0, 0);
    for (const j of at.get(key(i))!) { b.fromBufferAttribute(fn, j); if (b.dot(a) > cos) sum.add(b); }
    if (sum.lengthSq() > 0) { sum.normalize(); g.attributes.normal.setXYZ(i, sum.x, sum.y, sum.z); }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  return g;
}
const range = (a: number, b: number, step: number) => { const n = Math.max(1, Math.round(Math.abs(b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
/** stations along the body, dense over the wheel arches */
function stations(z0: number, z1: number, arches: number[], r: number, extra: number[] = []) {
  const all = [...range(z0, z1, 0.35), ...extra]; for (const c of arches) all.push(...range(c - r, c + r, r / 5), c - r - 0.004, c + r + 0.004);
  return [...new Set(all.map((v) => +v.toFixed(3)))].filter((v) => v >= z0 && v <= z1).sort((x, y) => x - y);
}
const lerpKeys = (keys: [number, number][]) => (z: number) => {
  if (z <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (z <= keys[i][0]) { const [a, u] = keys[i - 1], [b, v] = keys[i], t = (z - a) / (b - a); return u + (v - u) * t * t * (3 - 2 * t); }
  return keys[keys.length - 1][1];
};
/** a flat panel through four corners (anticlockwise seen from outside) */
function panel(c: [number, number, number][]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => c[i]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); return g;
}
/** a square bar between two points (window pillars, rails) */
function bar(a: [number, number, number], b: [number, number, number], w: number, d = w) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), g = new THREE.BoxGeometry(w, p.distanceTo(q) + w * 0.6, d);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())); g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); return g;
}
class Shell {
  readonly group = new THREE.Group();
  add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; this.group.add(o); return o; }
  box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0) { return this.add(r ? roundedBox(w, h, d, r, 2) : new THREE.BoxGeometry(w, h, d), m, x, y, z); }
}

export function makeWheel(radius: number, width: number, rimColor = 0xa9adb0) {
  const g = new THREE.Group();
  // one finish for every wheel part (satin rubber, dull alloy) so a wheel merges into a single draw
  const wm = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.25 });
  const w = width / 2, rim = radius * 0.64;
  // tyre section with rounded shoulders, then a dished rim
  const tyre = new THREE.LatheGeometry([[rim, -w * 0.86], [radius * 0.9, -w], [radius * 0.985, -w * 0.8], [radius, -w * 0.4], [radius, w * 0.4], [radius * 0.985, w * 0.8], [radius * 0.9, w], [rim, w * 0.86]].map(([r, y]) => new THREE.Vector2(r, y)), 22);
  const dish = new THREE.LatheGeometry([[rim, -w * 0.86], [rim * 0.94, -w * 0.5], [rim * 0.9, w * 0.5], [rim, w * 0.86]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
  const disc = new THREE.CylinderGeometry(rim * 0.93, rim * 0.93, w * 0.7, 16), hub = new THREE.CylinderGeometry(rim * 0.26, rim * 0.26, w * 1.62, 10);
  const add = (geo: THREE.BufferGeometry, color: number) => { geo.rotateZ(Math.PI / 2); g.add(new THREE.Mesh(geo, wm(color))); };
  add(tyre, 0x17171a); add(dish, rimColor); add(disc, 0x2a2b2d); add(hub, rimColor);
  for (let i = 0; i < 5; i++) { const s = new THREE.BoxGeometry(w * 1.5, rim * 0.92, rim * 0.26); s.translate(0, rim * 0.46, 0); s.rotateX((i / 5) * Math.PI * 2); g.add(new THREE.Mesh(s, wm(rimColor))); }
  // wheels sit inside the body's shadow; letting them cast too costs a shadow draw each for nothing visible
  g.traverse((o) => { o.castShadow = false; });
  return g;
}

/** Any private car. Should its file be missing, another built car stands in; the hand-made saloon is only for when there is none at all. */
export function makePrivateCar(kind: CarId, color: number, detail: Detail = 'full', plate?: number): VehicleMesh {
  for (const id of [kind, 'saloon', 'suv', 'suv08'] as const) { const car = makeCar(id, LIVERY[kind] ?? color, detail, plate) ?? makeCar(id, LIVERY[kind] ?? color, 'full', plate); if (car) return car; }
  return makeSaloon(LIVERY[kind] ?? color, detail, plate);
}

/** Everyday three-box saloon, late-1990s proportions. */
export function makeSaloon(color: number, detail: Detail = 'full', plate?: number): VehicleMesh {
  const car = makeCar('saloon', color, detail, plate); if (car) return car;
  const b = new Shell(), p = paint(color, 0.3), dark = matte(0x131416, 0.75), g = glass();
  const plan = lerpKeys([[-2.3, 0.74], [-1.95, 0.84], [-1.2, 0.885], [1.1, 0.885], [1.85, 0.83], [2.18, 0.72], [2.32, 0.6]]);
  const deck = lerpKeys([[-2.3, 0.2], [-2.24, 0.42], [-1.6, 0.5], [1.05, 0.46], [1.9, 0.33], [2.2, 0.22], [2.32, 0.04]]);
  const arch = (z: number) => { let y = -0.27; for (const c of [1.35, -1.35]) { const d = 0.4 * 0.4 - (z - c) ** 2; if (d > 0) y = Math.max(y, -0.2 + Math.sqrt(d)); } return y; };
  const lower = loft({
    z: stations(-2.3, 2.32, [1.35, -1.35], 0.4, [2.2, 2.27, -2.24, -2.27]), bottom: arch, top: () => 9,
    section: (z) => { const w = plan(z), d = deck(z); return [[w * 0.95, -0.27], [w * 0.985, -0.12], [w, 0.06], [w * 0.99, Math.min(d - 0.05, 0.24)], [w * 0.955, d - 0.035], [w * 0.9, d], [w * 0.62, d + 0.028], [0, d + 0.04]]; },
  });
  b.add(lower, p);
  // glasshouse: tinted glass between painted pillars, crowned roof
  const B = { x: 0.775, y: 0.45, f: 1.12, r: -1.62 }, T = { x: 0.585, y: 0.95, f: 0.28, r: -0.92 };
  b.add(panel([[-B.x, B.y, B.f], [B.x, B.y, B.f], [T.x, T.y, T.f], [-T.x, T.y, T.f]]), g); b.add(panel([[B.x, B.y, B.r], [-B.x, B.y, B.r], [-T.x, T.y, T.r], [T.x, T.y, T.r]]), g);
  for (const s of [1, -1]) {
    const c: [number, number, number][] = [[s * B.x, B.y, B.f], [s * B.x, B.y, B.r], [s * T.x, T.y, T.r], [s * T.x, T.y, T.f]]; b.add(panel(s > 0 ? c : c.reverse()), g);
    b.add(bar([s * B.x, B.y, B.f], [s * T.x, T.y, T.f], 0.05), p); b.add(bar([s * B.x, B.y, B.r], [s * T.x, T.y, T.r], 0.07, 0.16), p);
    b.add(bar([s * (B.x + 0.004), B.y, -0.2], [s * (T.x + 0.004), T.y, -0.24], 0.035, 0.09), dark); b.add(bar([s * T.x, T.y, T.f], [s * T.x, T.y, T.r], 0.05), p);
    // shut lines, rubbing strip, handles, mirror
    for (const z of [0.93, -0.22, -1.0]) b.box(0.012, 0.52, 0.014, dark, s * 0.878, 0.13, z);
    b.box(0.02, 0.05, 1.9, dark, s * 0.888, 0.05, 0); b.box(0.02, 0.03, 0.15, p, s * 0.888, 0.3, -0.05); b.box(0.02, 0.03, 0.15, p, s * 0.888, 0.3, -0.85);
    b.box(0.17, 0.11, 0.1, p, s * 0.88, 0.52, 0.86, 0.03);
    b.box(0.34, 0.07, 0.7, dark, s * 0.36, 0.45, -0.1); b.box(0.42, 0.45, 0.12, dark, s * 0.36, 0.55, -0.42, 0.04); // seats behind the glass
  }
  const roof = loft({ z: [T.r - 0.02, -0.8, -0.35, 0.1, T.f + 0.02], bottom: () => -9, top: () => 9, section: (z) => { const e = z < -0.85 || z > 0.2 ? 0 : 0.03; return [[T.x + 0.02, T.y], [T.x - 0.04, T.y + 0.02 + e * 0.5], [0.3, T.y + 0.035 + e], [0, T.y + 0.04 + e]]; } });
  b.add(roof, p);
  // underside and inside of the arches
  b.box(1.3, 0.16, 4.2, dark, 0, -0.22, 0); for (const z of [1.35, -1.35]) b.box(1.5, 0.4, 0.78, dark, 0, -0.02, z);
  // bumpers, grille, lamps, plates
  b.box(1.5, 0.2, 0.16, dark, 0, -0.14, 2.3, 0.05); b.box(1.6, 0.2, 0.14, dark, 0, -0.1, -2.31, 0.05); b.box(0.62, 0.1, 0.05, dark, 0, 0.09, 2.3); b.box(0.62, 0.015, 0.06, chrome(), 0, 0.15, 2.29);
  const head = lightMat(0xfff4d6), tail = lightMat(0xc1121f), hl = roundedBox(0.34, 0.13, 0.12, 0.03, 2), tl = roundedBox(0.36, 0.15, 0.08, 0.03, 2);
  const hl1 = b.add(hl, head, 0.5, 0.12, 2.24), hl2 = b.add(hl, head, -0.5, 0.12, 2.24); hl1.rotation.y = 0.32; hl2.rotation.y = -0.32;
  const tl1 = b.add(tl, tail, 0.56, 0.24, -2.28), tl2 = b.add(tl, tail, -0.56, 0.24, -2.28);
  b.box(0.5, 0.13, 0.02, matte(0xf0f0e0, 0.5), 0, 0.2, -2.315); b.box(0.5, 0.12, 0.02, matte(0xf0f0e0, 0.5), 0, -0.14, 2.39);
  return { body: b.group, wheels: [0, 1, 2, 3].map(() => makeWheel(0.33, 0.21)), headlights: [hl1, hl2], taillights: [tl1, tl2] };
}

/** Side windows of a danfo, from the back: where each begins and ends along the bus; the front one runs forward to the pillar at its foot. */
export const DANFO_SIDES = [[-2.15, -1.2], [-1.08, -0.1], [0.02, 0.92], [1.06, 1.84, 2.14]];
/** Lagos danfo: yellow minibus with two black bands, roof rack and open side door. */
export function makeDanfo(): VehicleMesh {
  const b = new Shell(), yellow = paint(0xeab005, 0.42), black = matte(0x141414, 0.6), g = glass();
  const plan = lerpKeys([[-2.5, 0.88], [-2.3, 0.96], [2.0, 0.96], [2.55, 0.84]]), top = lerpKeys([[-2.5, 1.38], [-2.38, 1.52], [1.55, 1.54], [1.75, 1.48], [2.4, 0.62], [2.56, 0.5]]);
  const arch = (z: number) => { let y = -0.34; for (const c of [1.75, -1.6]) { const d = 0.46 * 0.46 - (z - c) ** 2; if (d > 0) y = Math.max(y, -0.3 + Math.sqrt(d)); } return y; };
  const widthAt = (z: number, y: number) => plan(z) * (y < 0.5 ? 1 : 1 - 0.1 * ((y - 0.5) / 0.9));
  b.add(loft({ z: stations(-2.5, 2.56, [1.75, -1.6], 0.46, [2.4, 2.48, -2.38, -2.44]), bottom: arch, top, section: (z) => { const w = plan(z), t = top(z); return [[w * 0.97, -0.34], [w, -0.1], [w, 0.3], [w * 0.995, 0.52], [w * 0.94, 1.06], [w * 0.9, 1.32], [w * 0.8, Math.min(t, 1.46)], [w * 0.5, t], [0, t + 0.03]]; } }), yellow);
  const strip = (s: number, z0: number, z1: number, y0: number, y1: number, m: THREE.Material, off = 0.008, foot = z1) => { const c: [number, number, number][] = [[s * (widthAt(foot, y0) + off), y0, foot], [s * (widthAt(z0, y0) + off), y0, z0], [s * (widthAt(z0, y1) + off), y1, z0], [s * (widthAt(z1, y1) + off), y1, z1]]; b.add(panel(s > 0 ? c : c.reverse()), m); };
  for (const s of [1, -1]) {
    for (const [y0, y1] of [[0.2, 0.28], [0.36, 0.44]]) strip(s, -2.3, 2.0, y0, y1, black);
    for (const [z0, z1, foot = z1] of DANFO_SIDES) { strip(s, z0 - 0.04, z1 + 0.03, 0.6, 1.24, black, 0.006, foot + 0.05); strip(s, z0, z1, 0.64, 1.2, g, 0.014, foot); }
    for (const z of [1.0, -0.04]) strip(s, z - 0.008, z + 0.008, -0.2, 1.3, black, 0.011);
    b.box(0.2, 0.26, 0.08, black, s * 1.06, 0.78, 1.95, 0.03); b.box(0.02, 0.03, 0.14, black, s * 0.97, 0.5, 0.82);
  }
  // windscreen lies on the sloping nose
  b.add(panel([[-0.81, 0.7, 2.375], [0.81, 0.7, 2.375], [0.77, 1.4, 1.875], [-0.77, 1.4, 1.875]]), g); b.add(panel([[0.72, 0.7, -2.512], [-0.72, 0.7, -2.512], [-0.68, 1.22, -2.512], [0.68, 1.22, -2.512]]), g);
  b.box(1.72, 0.2, 0.14, black, 0, -0.18, 2.58, 0.05); b.box(1.8, 0.2, 0.12, black, 0, -0.2, -2.54, 0.05); b.box(0.7, 0.16, 0.03, black, 0, 0.22, 2.565);
  b.box(1.5, 0.2, 4.7, black, 0, -0.26, 0); for (const z of [1.75, -1.6]) b.box(1.6, 0.46, 0.9, black, 0, -0.08, z);
  for (const x of [-0.62, 0.62]) b.box(0.04, 0.04, 2.9, black, x, 1.68, -0.6); for (let i = 0; i < 6; i++) b.box(1.28, 0.03, 0.04, black, 0, 1.68, -2 + i * 0.56); for (const x of [-0.62, 0.62]) for (const z of [-1.9, 0.7]) b.box(0.04, 0.16, 0.04, black, x, 1.6, z);
  const head = lightMat(0xfff4d6), tail = lightMat(0xc1121f), hl = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16).rotateX(Math.PI / 2), tl = roundedBox(0.14, 0.32, 0.05, 0.02, 2);
  const hl1 = b.add(hl, head, 0.58, 0.2, 2.565), hl2 = b.add(hl, head, -0.58, 0.2, 2.565), tl1 = b.add(tl, tail, 0.74, 0.3, -2.51), tl2 = b.add(tl, tail, -0.74, 0.3, -2.51);
  b.box(0.5, 0.13, 0.02, matte(0xf0f0e0, 0.5), 0, 0.3, -2.52);
  return { body: b.group, wheels: [0, 1, 2, 3].map(() => makeWheel(0.38, 0.24, 0x8d9092)), headlights: [hl1, hl2], taillights: [tl1, tl2] };
}

/** The campus keke. Without its file this hand-built one stands in: open sides, canvas hood, single front wheel. */
export function makeKeke(n = 0): VehicleMesh {
  const king = makeTvsKing(n); if (king) return king;
  const b = new Shell(), shell = paint(UNION_BLUE, 0.4), trim = matte(0x16181a, 0.7), canvas = matte(0x959799, 0.95), seat = matte(0x3a1f14, 0.7), g = glass();
  // rear tub with arched sills, and the narrow nose the driver sits behind
  const arch = (z: number) => { const d = 0.29 * 0.29 - (z + 0.8) ** 2; return d > 0 ? Math.max(-0.24, -0.2 + Math.sqrt(d)) : -0.24; };
  b.add(loft({ z: stations(-1.3, 0.12, [-0.8], 0.29, [-1.26]), bottom: arch, top: lerpKeys([[-1.3, 0.36], [-1.22, 0.46], [-0.3, 0.44], [0.12, 0.02]]), section: (z) => { const w = z < -1.25 ? 0.6 : 0.66; return [[w * 0.95, -0.24], [w, -0.1], [w, 0.28], [w * 0.95, 0.42], [w * 0.84, 0.46], [0, 0.46]]; } }), shell);
  b.box(1.2, 0.07, 1.15, trim, 0, -0.17, 0.5); // foot-well
  const nose = lerpKeys([[0.82, 0.58], [1.1, 0.5], [1.3, 0.34], [1.42, 0.16]]);
  b.add(loft({ z: [0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.37, 1.42], bottom: lerpKeys([[0.8, -0.2], [1.1, -0.04], [1.42, 0.1]]), top: lerpKeys([[0.8, 0.78], [1.02, 0.74], [1.25, 0.6], [1.42, 0.34]]), section: (z) => { const w = nose(z); return [[w * 0.9, -0.2], [w, 0.05], [w * 0.98, 0.35], [w * 0.85, 0.6], [w * 0.5, 0.76], [0, 0.8]]; } }), shell);
  b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14, 1, true, -1.2, 2.4).rotateZ(Math.PI / 2), trim, 0, -0.18, 1.05); // front mudguard
  // windscreen in its frame
  const F: [number, number, number][] = [[-0.54, 0.76, 1.0], [0.54, 0.76, 1.0], [0.52, 1.42, 0.72], [-0.52, 1.42, 0.72]]; b.add(panel(F), g); for (let i = 0; i < 4; i++) b.add(bar(F[i], F[(i + 1) % 4], 0.04), trim);
  for (const s of [1, -1]) { b.add(bar([s * 0.62, 0.44, -1.22], [s * 0.6, 1.42, -1.18], 0.035), trim); b.add(bar([s * 0.64, 0.42, -0.3], [s * 0.6, 1.42, -0.3], 0.03), trim); b.add(bar([s * 0.56, -0.1, 0.8], [s * 0.54, 0.78, 0.98], 0.04), trim); }
  // hood: crowned canvas roof, side skirts and a back with a clear window
  b.add(loft({ z: [-1.28, -1.24, -0.9, -0.3, 0.3, 0.72, 0.84], bottom: () => -9, top: () => 9, section: (z) => { const e = z < -1.26 || z > 0.8 ? 0.05 : 0, w = 0.64; return [[w, 1.3 + e * 0.4], [w, 1.42 - e], [w * 0.88, 1.53 - e], [w * 0.5, 1.59 - e], [0, 1.61 - e]]; } }), canvas);
  b.add(panel([[0.62, 0.44, -1.265], [-0.62, 0.44, -1.265], [-0.62, 1.45, -1.265], [0.62, 1.45, -1.265]]), canvas); b.add(panel([[-0.62, 0.44, -1.255], [0.62, 0.44, -1.255], [0.62, 1.45, -1.255], [-0.62, 1.45, -1.255]]), canvas);
  b.add(panel([[0.34, 0.95, -1.27], [-0.34, 0.95, -1.27], [-0.34, 1.25, -1.27], [0.34, 1.25, -1.27]]), g);
  b.box(1.334, 0.07, 1.0, matte(0x1f6a3a, 0.6), 0, 0.2, -0.72);
  b.box(1.15, 0.14, 0.5, seat, 0, 0.5, -0.85, 0.04); b.box(1.15, 0.5, 0.1, seat, 0, 0.8, -1.16, 0.04); b.box(0.42, 0.12, 0.38, seat, 0, 0.55, 0.3, 0.04); b.box(0.36, 0.62, 0.3, trim, 0, 0.18, 0.3);
  b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6).rotateZ(Math.PI / 2), trim, 0, 0.92, 0.8);
  const hl = b.add(new THREE.CylinderGeometry(0.095, 0.08, 0.07, 16).rotateX(Math.PI / 2), lightMat(0xfff4d6), 0, 0.3, 1.43);
  const tail = lightMat(0xc1121f), tg = new THREE.BoxGeometry(0.1, 0.12, 0.04), tl1 = b.add(tg, tail, 0.54, 0.3, -1.31), tl2 = b.add(tg, tail, -0.54, 0.3, -1.31);
  b.box(0.4, 0.13, 0.02, matte(0xf0f0e0, 0.5), 0, 0.06, -1.31);
  return { body: b.group, wheels: [0, 1, 2].map(() => makeWheel(0.22, 0.12, 0x3c3e40)), headlights: [hl], taillights: [tl1, tl2] };
}

/** Merged, static, low-detail copy for far LODs (not used yet). */
export function mergeVisual(group: THREE.Group) {
  const geos: THREE.BufferGeometry[] = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld)); });
  return mergeGeometries(geos);
}
