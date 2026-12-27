import * as THREE from 'three';
import { backing, CabinKit, facing, finishes, outline, fit, read, roofed, shade, swell, through, type Colours, type Finish, type Made, type P3 } from './CabinKit';
import { clusterFaces, Display, type Cluster, type Dial, type Reading } from './CabinArt';
import { STEERING, wheelTurn, type SteeringWheel } from './Steering';
import { STAGE } from './Damage';
import { DANFO_SIDES } from './VehicleModels';
import type { Vehicle, VehicleKind } from './Vehicle';

/**
 * The inside of a vehicle as its driver sees it: dashboard, instruments with working needles, a steering wheel that turns,
 * doors, pillars, roof, seats and mirror. It is built the first time the player looks out of a vehicle's own seat, and drawn
 * only then: from outside, the simple seats and dashboard in the car's file are enough behind tinted glass.
 * Shapes follow photographs of each model's interior (docs/VEHICLES.md); there are no makers' badges.
 */
interface Pane { ring: { p: THREE.Vector3; n: THREE.Vector3 }[]; n: THREE.Vector3; c: THREE.Vector3; area: number }
interface Layout {
  colours: Colours;
  /** foot of the windscreen: [|x|, y, z] rows */
  foot: number[][];
  /** half the width of the dashboard; height of its top and z of its rear edge; where its soft top ends and the lower half begins; z of the knee */
  half: number; top: number; brow: number; crease: number; knee: number;
  floor: number;
  /** steering wheel: angles of its spokes (0 = up, clockwise), size of the pad in the middle, finish of the rim */
  wheel: SteeringWheel & { spokes: number[]; pad: [number, number]; rim: Finish };
  /** hood over the instruments: width, height, corner, flare; its middle, and how far it stands out */
  hood: { w: number; h: number; r: number; flare: number; y: number; z: number; deep: number };
  cluster: Cluster & { at: P3; tilt: number };
  /** the seats: [x, top of the cushion, z of its middle] and the back's lean */
  seats: P3[]; lean: number; bench: { y: number; z: number; half: number }[];
  /** top edge of the doors under the windows: [z, |x|, y] rows, front to back in z */
  sill: number[][]; armrest: number; doors: [number, number][];
  /** windscreen's top edge at the middle: [y, z], and the roof lining's height over the front seats */
  header: [number, number]; roof: number;
}

const speed = (x: number, y: number, r: number, max: number, step: number, minor: number, label = 'km/h'): Dial => ({ read: 'speed', x, y, r, max, step, minor, a0: -2.2, a1: 2.2, label });
const revs = (x: number, y: number, r: number, max: number, red: number): Dial => ({ read: 'rpm', x, y, r, max, step: 1, minor: 2, a0: -2.2, a1: 2.0, red, label: 'x1000 r/min' });
const small = (read: Reading, x: number, y: number, r: number, a0 = -1.0, a1 = 1.0): Dial => ({ read, x, y, r, max: 1, step: 0.5, minor: 2, a0, a1, red: read === 'heat' ? 0.95 : undefined });

const LAYOUTS: Partial<Record<VehicleKind, Layout>> = {
  // Saloon: grey, lighter above than below; cream dials under one hood; silver radio between square vents, three knobs on a silver strip
  saloon: {
    colours: { pad: 0x5d5e5d, card: 0x47484a, insert: 0x55565a, seat: 0x3f4042, felt: 0x9b9a94, silver: 0xa9abad },
    foot: [[0, 0.427, 1.19], [0.3, 0.424, 1.155], [0.45, 0.419, 1.12], [0.55, 0.412, 1.085], [0.62, 0.407, 1.05], [0.68, 0.403, 1.01], [0.76, 0.4, 0.95]],
    half: 0.755, top: 0.432, brow: 0.8, crease: 0.235, knee: 0.8, floor: -0.3,
    wheel: { ...STEERING.saloon, spokes: [1.75, Math.PI, -1.75], pad: [0.088, 0.075], rim: 'black' },
    hood: { w: 0.35, h: 0.165, r: 0.07, flare: -0.05, y: 0.4, z: 0.735, deep: 0.16 },
    cluster: {
      at: [0.375, 0.402, 0.815], tilt: 0.28, w: 0.31, h: 0.125, back: '#17181a', face: '#e9e2c9', ink: '#1a1a1c', ring: '#b9b4a4', needle: 0xd8321e, glow: '#ffb45e',
      dials: [revs(-0.092, 0.002, 0.05, 8, 6.2), speed(0.02, 0, 0.056, 220, 20, 2), small('heat', 0.112, 0.024, 0.026), small('fuel', 0.112, -0.026, 0.026)],
    },
    seats: [[0.365, -0.055, 0.2], [-0.365, -0.055, 0.2]], lean: 0.24, bench: [{ y: -0.05, z: -0.68, half: 0.64 }],
    sill: [[-1.1, 0.785, 0.398], [-0.6, 0.807, 0.39], [0, 0.814, 0.374], [0.5, 0.812, 0.362], [0.85, 0.806, 0.36]], armrest: 0.12, doors: [[-0.2, 0.86], [-0.98, -0.24]],
    header: [0.757, 0.495], roof: 0.79,
  },
  // SUV 2004-07: ivory below, taupe above; three round dials in a silver surround, a raised centre panel with tall vents
  suv: {
    colours: { pad: 0x6f675c, card: 0xb3a78f, insert: 0x9d9279, seat: 0xa99d85, felt: 0xb9b3a4, silver: 0xb4b2ac },
    foot: [[0, 0.448, 1.11], [0.3, 0.442, 1.088], [0.45, 0.433, 1.058], [0.55, 0.424, 1.028], [0.62, 0.418, 0.998], [0.7, 0.416, 0.95], [0.78, 0.42, 0.9]],
    half: 0.745, top: 0.468, brow: 0.755, crease: 0.27, knee: 0.76, floor: -0.29,
    wheel: { ...STEERING.suv, spokes: [1.9, 2.75, -2.75, -1.9], pad: [0.09, 0.078], rim: 'pad' },
    hood: { w: 0.37, h: 0.175, r: 0.075, flare: -0.04, y: 0.44, z: 0.69, deep: 0.16 },
    cluster: {
      at: [0.37, 0.442, 0.77], tilt: 0.28, w: 0.33, h: 0.135, back: '#b7b8b9', face: '#141517', ink: '#f2f0ea', ring: '#8d8f91', needle: 0xe23b22, glow: '#ff9d4a',
      dials: [revs(-0.098, -0.004, 0.047, 8, 6), { ...small('fuel', 0.098, -0.004, 0.047), a0: 0.5, a1: 2.6 }, { ...small('heat', 0.098, -0.004, 0.047), a0: -0.5, a1: -2.6 }, speed(0, 0, 0.06, 220, 20, 2)],
    },
    seats: [[0.37, 0.005, 0.19], [-0.37, 0.005, 0.19]], lean: 0.22, bench: [{ y: 0.01, z: -0.68, half: 0.64 }],
    sill: [[-1.6, 0.77, 0.476], [-0.6, 0.782, 0.465], [0, 0.777, 0.452], [0.5, 0.769, 0.412], [0.85, 0.758, 0.4]], armrest: 0.19, doors: [[-0.24, 0.82], [-1.0, -0.28]],
    header: [0.845, 0.498], roof: 0.9,
  },
  // SUV 2008-10: black above, beige below; two deep dials with chrome rings and orange light, a wide silver-edged centre panel
  suv08: {
    colours: { pad: 0x232325, card: 0xa99c84, insert: 0x9b8f78, seat: 0xaa9e88, felt: 0xb5afa0, silver: 0xb7b8b9 },
    foot: [[0, 0.515, 1.13], [0.3, 0.51, 1.08], [0.45, 0.496, 1.03], [0.55, 0.48, 0.992], [0.62, 0.465, 0.96], [0.7, 0.448, 0.925], [0.8, 0.444, 0.91]],
    half: 0.775, top: 0.5, brow: 0.78, crease: 0.29, knee: 0.78, floor: -0.31,
    wheel: { ...STEERING.suv08, spokes: [1.8, 2.75, -2.75, -1.8], pad: [0.085, 0.072], rim: 'black' },
    hood: { w: 0.36, h: 0.17, r: 0.08, flare: -0.02, y: 0.462, z: 0.71, deep: 0.17 },
    cluster: {
      at: [0.38, 0.462, 0.805], tilt: 0.28, w: 0.32, h: 0.135, back: '#0f0f11', face: '#101113', ink: '#f4f1ea', ring: '#c9cacb', needle: 0xff5a22, glow: '#ff8a34',
      dials: [revs(-0.083, 0, 0.06, 8, 6.2), speed(0.083, 0, 0.06, 220, 20, 2), { ...small('heat', -0.083, -0.038, 0.018), a0: -0.9, a1: 0.9 }, { ...small('fuel', 0.083, -0.038, 0.018), a0: -0.9, a1: 0.9 }],
    },
    seats: [[0.37, 0.035, 0.19], [-0.37, 0.035, 0.19]], lean: 0.22, bench: [{ y: 0.04, z: -0.68, half: 0.66 }],
    sill: [[-1.7, 0.768, 0.495], [-0.6, 0.806, 0.452], [0, 0.812, 0.424], [0.5, 0.82, 0.4], [0.85, 0.815, 0.4]], armrest: 0.2, doors: [[-0.24, 0.84], [-1.02, -0.28]],
    header: [0.837, 0.511], roof: 0.92,
  },
  // Korope: a small grey van dashboard, flat on top, close to the windscreen; two round dials in a plain box, the gear lever beside the radio
  korope: {
    colours: { pad: 0x74736d, card: 0x8b8a83, insert: 0x6d6e72, seat: 0x5c5f66, felt: 0xa8a69c, silver: 0x8f9194 },
    foot: [[0, 0.58, 1.31], [0.3, 0.58, 1.3], [0.45, 0.58, 1.275], [0.55, 0.58, 1.26], [0.62, 0.581, 1.22], [0.68, 0.58, 1.16]],
    half: 0.655, top: 0.585, brow: 1.06, crease: 0.42, knee: 1.05, floor: 0.045,
    wheel: { ...STEERING.korope, spokes: [Math.PI, 1.15, -1.15], pad: [0.07, 0.06], rim: 'black' },
    hood: { w: 0.31, h: 0.14, r: 0.025, flare: -0.06, y: 0.59, z: 1.02, deep: 0.13 },
    cluster: {
      at: [0.33, 0.594, 1.075], tilt: 0.42, w: 0.275, h: 0.112, back: '#121315', face: '#17181a', ink: '#f1f0ec', ring: '#3a3b3d', needle: 0xe8452a, glow: '#7fd08a',
      dials: [speed(-0.06, 0, 0.05, 140, 20, 4), small('fuel', 0.066, 0.02, 0.028), small('heat', 0.066, -0.03, 0.022)],
    },
    seats: [[0.33, 0.205, 0.5], [-0.33, 0.205, 0.5]], lean: 0.18, bench: [{ y: 0.32, z: -0.62, half: 0.56 }, { y: 0.32, z: -1.24, half: 0.56 }],
    sill: [[-0.8, 0.674, 0.59], [0.25, 0.678, 0.585], [0.6, 0.684, 0.556], [0.95, 0.68, 0.548], [1.12, 0.665, 0.56]], armrest: 0.36, doors: [[0.2, 1.1]],
    header: [1.008, 0.86], roof: 1.2,
  },
  // Danfo: an old van's charcoal dashboard with a deep square hood, rubber floor, thin seats and welded benches behind
  danfo: {
    colours: { pad: 0x2f3134, card: 0x3a3c3f, insert: 0x6e6c66, seat: 0x55524c, felt: 0xa39c88, silver: 0x7e8082 },
    foot: [[0, 0.69, 2.35], [0.4, 0.69, 2.345], [0.6, 0.69, 2.34], [0.79, 0.69, 2.32], [0.9, 0.67, 2.16]],
    half: 0.87, top: 0.7, brow: 1.98, crease: 0.5, knee: 1.96, floor: -0.12,
    wheel: { ...STEERING.danfo, spokes: [1.25, 2.55, -2.55, -1.25], pad: [0.06, 0.055], rim: 'black' },
    hood: { w: 0.36, h: 0.17, r: 0.03, flare: -0.03, y: 0.7, z: 1.93, deep: 0.17 },
    cluster: {
      at: [0.5, 0.705, 2.0], tilt: 0.4, w: 0.32, h: 0.135, back: '#0f1012', face: '#131416', ink: '#f3f2ee', ring: '#2c2d2f', needle: 0xe8452a, glow: '#8fd39a',
      dials: [speed(-0.078, 0, 0.058, 160, 20, 2), small('fuel', 0.078, 0.026, 0.032), small('heat', 0.078, -0.034, 0.026)],
    },
    seats: [[0.5, 0.25, 1.42], [-0.45, 0.25, 1.42]], lean: 0.16, bench: [{ y: 0.24, z: 0.35, half: 0.78 }, { y: 0.24, z: -0.55, half: 0.78 }, { y: 0.24, z: -1.45, half: 0.78 }],
    sill: [[0.9, 0.935, 0.64], [1.7, 0.935, 0.64], [2.15, 0.925, 0.645]], armrest: 0.4, doors: [[1.02, 2.12]],
    header: [1.4, 1.875], roof: 1.5,
  },
};

const V = (p: P3) => new THREE.Vector3(...p);

/** Every window of a car's glass: its edge as an even ring of points, and which way it faces. */
function panes(g: THREE.BufferGeometry): Pane[] {
  const P = g.attributes.position, N = g.attributes.normal, id = new Map<string, number>(), at: number[] = [], pts: THREE.Vector3[] = [], nor: THREE.Vector3[] = [], count = g.index ? g.index.count : P.count;
  const vert = (i: number) => { const v = g.index ? g.index.getX(i) : i, k = `${Math.round(P.getX(v) * 1000)},${Math.round(P.getY(v) * 1000)},${Math.round(P.getZ(v) * 1000)}`; let n = id.get(k); if (n === undefined) { n = pts.length; id.set(k, n); pts.push(new THREE.Vector3().fromBufferAttribute(P, v)); nor.push(new THREE.Vector3()); } nor[n].add(new THREE.Vector3().fromBufferAttribute(N, v)); return n; };
  for (let i = 0; i < count; i++) at.push(vert(i));
  const up = pts.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]))), edges = new Set<string>(), tris: [number, number, number][] = [];
  for (let i = 0; i < at.length; i += 3) { const [a, b, c] = [at[i], at[i + 1], at[i + 2]]; if (a === b || b === c || c === a) continue; tris.push([a, b, c]); up[root(a)] = root(b); up[root(b)] = root(c); for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.add(`${p},${q}`); }
  const area = new Map<number, number>(), t = new THREE.Triangle(); for (const [a, b, c] of tris) { t.set(pts[a], pts[b], pts[c]); const r = root(a); area.set(r, (area.get(r) ?? 0) + t.getArea()); }
  const next = new Map<number, number[]>(); for (const e of edges) { const [a, b] = e.split(',').map(Number); if (!edges.has(`${b},${a}`)) (next.get(a) ?? next.set(a, []).get(a)!).push(b); } // an edge only one triangle has is the rim
  const best = new Map<number, { loop: number[]; long: number }>();
  for (const first of next.keys()) while (next.get(first)!.length) {
    const loop = [first]; for (let c = first; ;) { const n = next.get(c)?.pop(); if (n === undefined || n === first) break; loop.push(n); c = n; }
    let long = 0; loop.forEach((v, i) => (long += pts[v].distanceTo(pts[loop[(i + 1) % loop.length]])));
    const r = root(first), b = best.get(r); if (!b || b.long < long) best.set(r, { loop, long });
  }
  return [...best].map(([r, b]) => pane(b.loop.map((v) => ({ p: pts[v], n: nor[v].clone().normalize() })), area.get(r) ?? 0));
}
/** a window from its outline: evened out to a point every two centimetres, corners softened */
function pane(loop: { p: THREE.Vector3; n: THREE.Vector3 }[], area: number, step = 0.02): Pane {
  const n = loop.length, at = [0]; for (let i = 0; i < n; i++) at.push(at[i] + loop[i].p.distanceTo(loop[(i + 1) % n].p));
  const m = Math.max(12, Math.ceil(at[n] / step)); let ring: Pane['ring'] = [];
  for (let k = 0, i = 0; k < m; k++) { const s = (k / m) * at[n]; while (at[i + 1] < s) i++; const f = (s - at[i]) / Math.max(1e-6, at[i + 1] - at[i]), a = loop[i], b = loop[(i + 1) % n]; ring.push({ p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f).normalize() }); }
  for (let j = 0; j < 2; j++) ring = ring.map((r, i) => { const a = ring[(i + m - 1) % m], b = ring[(i + 1) % m]; return { p: r.p.clone().multiplyScalar(2).add(a.p).add(b.p).multiplyScalar(0.25), n: r.n.clone().multiplyScalar(2).add(a.n).add(b.n).normalize() }; });
  const c = ring.reduce((s, r) => s.add(r.p), new THREE.Vector3()).divideScalar(m), all = ring.reduce((s, r) => s.add(r.n), new THREE.Vector3()).normalize(); return { ring, n: all, c, area };
}

/** The danfo's windows are painted on its closed body, so they are given here by their corners. */
function danfoPanes(): Pane[] {
  const make = (c: P3[], n: P3, area: number) => pane(c.map((p) => ({ p: V(p), n: V(n).normalize() })), area), out: Pane[] = [make([[0.79, 0.72, 2.36], [-0.79, 0.72, 2.36], [-0.75, 1.38, 1.89], [0.75, 1.38, 1.89]], [0, 0.58, 0.81], 1.3), make([[0.7, 0.72, -2.49], [-0.7, 0.72, -2.49], [-0.66, 1.22, -2.49], [0.66, 1.22, -2.49]], [0, 0, -1], 0.68)];
  for (const s of [1, -1]) for (const [a, b, c = b] of DANFO_SIDES) out.push(make([[s * 0.947, 0.64, a], [s * 0.947, 0.64, c], [s * 0.89, 1.2, b], [s * 0.89, 1.2, a]], [s, 0.1, 0], ((b + c) / 2 - a) * 0.56));
  return out;
}

/** Ambient light at a point inside: what it sees of the sky through each window. */
const daylight = (windows: Pane[], least = 0.4) => (p: THREE.Vector3, n: THREE.Vector3) => {
  let s = 0; const d = new THREE.Vector3();
  for (const w of windows) { d.copy(w.c).sub(p); const r2 = d.lengthSq() + 1e-4, r = Math.sqrt(r2), a = (n.dot(d) / r) * 0.75 + 0.25, b = Math.abs(w.n.dot(d)) / r; if (a > 0) s += (w.area * a * b) / (Math.PI * r2 + w.area); }
  return Math.min(1, least + s * 1.9);
};

// ---------------------------------------------------------------- the pieces
const SLOPE: [number, number][] = [[-0.002, -0.008], [0, 0.012], [0.006, 0.02], [0.02, 0.026], [0.045, 0.026], [0.07, 0.018], [0.09, 0.002]];
/** Padded trim round a window, with the black rubber the glass sits in. */
function frame(k: CabinKit, w: Pane, wide = 1) {
  const lay = (prof: [number, number][], f: Finish) => k.skin(w.ring.map(({ p, n }, i) => {
    const a = w.ring[(i + w.ring.length - 1) % w.ring.length].p, b = w.ring[(i + 1) % w.ring.length].p, o = b.clone().sub(a).cross(n).normalize(); if (o.dot(p.clone().sub(w.c)) < 0) o.negate();
    return prof.map(([u, d]) => p.clone().addScaledVector(o, u * wide).addScaledVector(n, -d).toArray());
  }), f, true);
  lay(SLOPE, 'felt'); lay([[-0.012, -0.002], [-0.013, 0.006], [-0.004, 0.012], [0.004, 0.016]], 'black');
}

/** Trim over the pillars between the side windows, so that no seam of the body lets daylight in. */
function pillars(k: CabinKit, windows: Pane[]) {
  for (const s of [1, -1]) {
    const row = windows.filter((w) => w.n.x * s > 0.6).sort((a, b) => b.c.z - a.c.z), ys = (w: Pane) => w.ring.map((r) => r.p.y);
    for (let i = 0; i < row.length - 1; i++) {
      const [a, b] = [row[i], row[i + 1]], lo = Math.max(Math.min(...ys(a)), Math.min(...ys(b))) + 0.03, hi = Math.min(Math.max(...ys(a)), Math.max(...ys(b))) - 0.03, rows: number[][][] = [];
      const edge = (w: Pane, y: number, way: number) => w.ring.filter((r) => Math.abs(r.p.y - y) < 0.025).reduce((m, r) => ((r.p.z - m.p.z) * way > 0 ? r : m), w.ring[0]).p;
      for (let j = 0; j <= 8; j++) { const y = lo + ((hi - lo) * j) / 8, p = edge(a, y, -1), q = edge(b, y, 1); rows.push([p, q].map((v) => [v.x - s * 0.008, y, v.z])); }
      const past = (r: number[][], q: number[][], by: number) => r.map((v, n) => { const d = (v[0] - q[n][0]) / Math.max(1e-3, Math.abs(v[1] - q[n][1])); return [v[0] + d * Math.abs(by), v[1] + by, v[2]]; }); // carried on under the trim above and below
      k.skin([past(rows[0], rows[1], -0.09), ...rows, past(rows[8], rows[7], 0.1)], 'felt');
    }
  }
}

function vent(k: CabinKit, x: number, y: number, w: number, h: number, upright = false, bezel: Finish = 'black') {
  k.box(w, h, 0.014, bezel, [x, y, 0.001], undefined, 0.005); k.slab(w - 0.014, h - 0.014, 0.004, 'gloss', [x, y, 0.0072]);
  const n = Math.round((upright ? w : h) / 0.0125); for (let i = 1; i < n; i++) { const s = (i / n - 0.5) * ((upright ? w : h) - 0.012); if (upright) k.slab(0.0026, h - 0.016, 0.007, 'black', [x + s, y, 0.0085], [0, 0.45, 0]); else k.slab(w - 0.016, 0.0026, 0.007, 'black', [x, y + s, 0.0085], [0.45, 0, 0]); }
  k.slab(0.005, 0.014, 0.008, 'black', [x, y, 0.011]);
}
function roundVent(k: CabinKit, x: number, y: number, r: number) {
  k.turned([[r * 0.8, -0.004], [r * 0.86, 0.008], [r * 0.95, 0.009], [r, 0]], 'black', [x, y, 0], [0, 0, 1], 24); k.turned([[0, 0.001], [r * 0.84, 0.001]], 'gloss', [x, y, 0], [0, 0, 1], 20);
  for (const s of [-0.5, -0.17, 0.17, 0.5]) k.slab(2 * r * 0.8 * Math.sqrt(1 - s * s), 0.0028, 0.006, 'black', [x, y + s * r * 1.4, 0.004], [0.4, 0, 0]);
}
function knob(k: CabinKit, x: number, y: number, r: number, f: Finish = 'black', turn = 0) {
  k.turned([[0, 0.019], [r * 0.82, 0.019], [r * 0.93, 0.0165], [r * 0.99, 0.006], [r * 1.12, 0.004], [r * 1.16, 0]], f, [x, y, 0], [0, 0, 1], 22);
  k.slab(0.003, r * 0.62, 0.0014, f === 'black' ? 'silver' : 'black', [x - Math.sin(turn) * r * 0.45, y + Math.cos(turn) * r * 0.45, 0.0196], [0, 0, turn]);
}
/** A radio: face, two knobs, slot and keys. Returns where its display goes. */
function radio(k: CabinKit, x: number, y: number, w: number, h: number, face: Finish, knobs = true) {
  k.box(w, h, 0.016, face, [x, y, 0.002], undefined, 0.004);
  const r = Math.min(0.0125, h * 0.14), mid = w - (knobs ? r * 6.4 : 0.02); if (knobs) for (const s of [-1, 1]) knob(k, x + s * (w / 2 - r * 1.7), y - h * 0.22, r, face === 'silver' ? 'black' : 'silver');
  k.slab(mid * 0.72, h * 0.07, 0.003, 'gloss', [x, y + h * 0.36, 0.0095]);
  for (let i = 0; i < 6; i++) k.slab((mid / 6) * 0.82, h * 0.13, 0.004, face === 'silver' ? 'black' : 'pad', [x + ((i + 0.5) / 6 - 0.5) * mid, y - h * 0.28, 0.0095]);
  return { x, y: y + h * 0.07, w: mid * 0.94, h: h * 0.3, z: 0.0105 };
}
type Screen = ReturnType<typeof radio>;

function dash(k: CabinKit, d: Layout, stack = 0.17) {
  const h = d.hood, wx = d.wheel.at[0], edge = h.w / 2 - 0.012, hb = h.y - h.h / 2 + 0.006, zb = h.z + h.deep;
  const xs = [0, 0.05, 0.1, stack - 0.03, stack, stack + 0.02, stack + 0.045, 0.3, 0.4, 0.5, 0.58, 0.64, 0.68, d.half - 0.03, d.half].filter((x) => x <= d.half), near = [edge, edge - 0.004, edge - 0.012, edge + 0.006].flatMap((e) => [wx - e, wx + e]).filter((x) => Math.abs(x) < d.half);
  const all = [...new Set([...xs, ...xs.map((x) => -x), ...near].map((x) => +x.toFixed(4)))].sort((a, b) => a - b);
  const prof = (x: number) => {
    const [y0, z0] = read(d.foot, Math.abs(x)), end = THREE.MathUtils.smoothstep(Math.abs(x), d.half - 0.16, d.half), out = 1 - THREE.MathUtils.smoothstep(Math.abs(x), stack - 0.02, stack + 0.05), z = d.brow - 0.03 * end, t = d.top - 0.012 * end, c = d.crease, room = Math.max(0.05, z0 - z);
    const whole = [[y0 - 0.012, z0 - 0.004], [y0 + (t - y0) * 0.7 + 0.004, z + room * 0.6], [t, z + room * 0.22], [t - 0.006, z + 0.012], [t - 0.026, z - 0.008 - 0.02 * out], [t - 0.06, z - 0.002 - 0.028 * out], [c + (t - c) * 0.35, z + 0.018 - 0.04 * out], [c + 0.006, z + 0.03 - 0.045 * out]];
    const cut = [whole[0], whole[1], [t, Math.max(zb + 0.03, z + room * 0.3)], [t - 0.004, zb + 0.012], [hb + 0.02, zb + 0.004], [hb, zb - 0.02], [hb - 0.006, (zb + z) / 2], whole[7]], dip = Math.abs(x - wx) <= edge - 0.003 ? 1 : 0; // open behind the instruments
    return through(dip ? cut : whole, 3).map(([y, zz]) => [x, y, zz]);
  };
  k.skin(all.map(prof), 'pad');
  k.skin(all.map((x) => {
    const end = THREE.MathUtils.smoothstep(Math.abs(x), d.half - 0.16, d.half), out = 1 - THREE.MathUtils.smoothstep(Math.abs(x), stack - 0.02, stack + 0.05), z = d.brow - 0.03 * end, c = d.crease, low = Math.max(d.floor + 0.2, c - 0.3);
    return through([[c + 0.008, z + 0.032 - 0.045 * out], [c + 0.002, z + 0.004 - 0.025 * out], [c - 0.016, z - 0.004 - 0.02 * out], [(c + low) / 2 + 0.03, z + 0.012 - 0.02 * out], [low + 0.03, d.knee + 0.05 - 0.05 * out], [low, d.knee + 0.12 - 0.08 * out], [low + 0.02, d.knee + 0.3]], 3).map(([y, zz]) => [x, y, zz]);
  }), 'card');
  k.box(d.half * 2 - 0.02, 0.3, 0.01, 'carpet', [0, d.floor + 0.13, d.knee + 0.32], [0.35, 0, 0]); // the wall in front of the feet
}

/** The hood over the instruments: a rounded tunnel with a soft lip, and the panel at its end. */
function hood(k: CabinKit, d: Layout) {
  const h = d.hood, x = d.wheel.at[0], at = (inset: number, z: number, lift = 0) => outline(h.w - inset * 2, h.h - inset * 2, Math.max(0.006, h.r - inset * 0.7), h.flare, 6).map(([u, v]) => [x + u, h.y + v + lift, z + (h.y + h.h / 2 - v - h.y) * 0 + Math.max(0, -v) * 0.35]);
  const close = (r: number[][]) => [...r, r[0]];
  k.skin([close(at(-0.03, h.z + h.deep + 0.12, -0.05)), close(at(-0.012, h.z + h.deep, -0.012)), close(at(-0.002, h.z + 0.05)), close(at(0, h.z + 0.014)), close(at(0.003, h.z + 0.004)), close(at(0.009, h.z)), close(at(0.015, h.z + 0.004)), close(at(0.018, h.z + 0.014))], 'pad');
  k.skin([close(at(0.018, h.z + 0.012)), close(at(0.022, h.z + h.deep * 0.45)), close(at(0.02, h.z + h.deep * 0.75))], 'black');
}

/** Dials: printed face, rings that stand out, needles that move. */
class Instruments {
  readonly group = new THREE.Group();
  private hands: { o: THREE.Object3D; d: Dial; now: number }[] = []; private face: THREE.MeshStandardMaterial; private hand: THREE.MeshStandardMaterial;
  constructor(c: Cluster) {
    const art = clusterFaces(c); this.face = new THREE.MeshStandardMaterial({ map: art?.day ?? null, emissiveMap: art?.night ?? null, emissive: art ? 0xffffff : 0, emissiveIntensity: 0, roughness: 0.55 });
    this.hand = new THREE.MeshStandardMaterial({ color: c.needle, emissive: c.needle, emissiveIntensity: 0.25, roughness: 0.5 });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.h), this.face); panel.receiveShadow = true; this.group.add(panel);
    const black = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.4 });
    for (const d of c.dials) {
      const n = d.r * 0.84, g = new THREE.BufferGeometry(), w = Math.max(0.0011, d.r * 0.035); // a tapered needle with a short tail
      g.setAttribute('position', new THREE.Float32BufferAttribute([-w, -d.r * 0.2, 0, w, -d.r * 0.2, 0, w * 0.35, n, 0, -w, -d.r * 0.2, 0, w * 0.35, n, 0, -w * 0.35, n, 0], 3)); g.computeVertexNormals();
      const o = new THREE.Mesh(g, this.hand); o.position.set(d.x, d.y, 0.006); this.group.add(o); this.hands.push({ o, d, now: 0 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 0.13, d.r * 0.15, 0.007, 14).rotateX(Math.PI / 2), black); cap.position.set(d.x, d.y, 0.005); this.group.add(cap);
    }
  }
  update(dt: number, value: Record<Reading, number>, lit: number) {
    for (const h of this.hands) { const v = THREE.MathUtils.clamp(value[h.d.read] / h.d.max, 0, 1.02); h.now += (v - h.now) * Math.min(1, dt * (h.d.read === 'rpm' ? 14 : 9)); h.o.rotation.z = -(h.d.a0 + h.now * (h.d.a1 - h.d.a0)); }
    this.face.emissiveIntensity = lit * 0.9; this.hand.emissiveIntensity = 0.12 + lit * 0.9;
  }
  dispose() { this.face.map?.dispose(); this.face.emissiveMap?.dispose(); }
}

/** A steering wheel lying in its own plane, to be turned about z. */
function steering(k: CabinKit, w: Layout['wheel'], pad: Finish) {
  const T = 0.0145; k.add(new THREE.TorusGeometry(w.r, T, 14, 56), w.rim);
  for (const s of [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62]) k.add(new THREE.TorusGeometry(w.r, T * 1.1, 12, 10, 0.34), w.rim, undefined, [0, 0, Math.PI / 2 - s - 0.17]); // thumb rests
  for (const a of w.spokes) {
    const sx = Math.sin(a), sy = Math.cos(a), wide = Math.abs(sy) > 0.9 ? 0.021 : 0.016, rows: number[][][] = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6, r = 0.03 + (w.r - 0.034) * f, b = wide * (1.5 - 0.75 * f + 0.3 * f ** 4), dep = -0.012 - 0.018 * (1 - f) + 0.004; rows.push(outline(b * 2, 0.018, 0.007, 0, 3).map(([u, v]) => [sx * r + sy * u, sy * r - sx * u, dep + v]).concat([[sx * r + sy * b, sy * r, dep]]).slice(0, -1)); rows[i].push(rows[i][0]); }
    k.skin(rows, w.rim === 'black' ? 'black' : pad);
  }
  k.cushion(w.pad[0], w.pad[1], 0.024, pad, [0, -0.004, -0.006], undefined, (p) => { p.x *= 1 - 0.18 * Math.max(0, -p.y / w.pad[1]); p.z += 0.008 * (1 - (p.x / w.pad[0]) ** 2); }, 3.4);
  k.add(new THREE.TorusGeometry(0.0135, 0.0018, 8, 24).scale(1.35, 1, 1), 'chrome', [0, 0.004, 0.026]); k.box(0.02, 0.0042, 0.003, 'chrome', [0, 0.004, 0.026]); // a plain badge
  k.turned([[0.028, -0.17], [0.03, -0.05], [0.036, -0.03]], 'black', [0, 0, 0], [0, 0, 1], 16);
}
function stalks(k: CabinKit) { for (const s of [1, -1]) k.tube([[s * 0.03, 0.004, -0.05], [s * 0.09, 0.012, -0.046], [s * 0.15, 0.022, -0.036]], 0.0055, 'black').box(0.034, 0.017, 0.012, 'black', [s * 0.155, 0.023, -0.035]); }

function seat(k: CabinKit, [x, y, z]: P3, lean: number, wide = 0.255, tall = 0.33, head = true) {
  k.cushion(wide, 0.085, 0.265, 'seat', [x, y - 0.075, z], [-0.1, 0, 0], (p) => { p.y += 0.03 * (Math.abs(p.x) / wide) ** 5 + 0.012 * (p.z / 0.265) ** 3; });
  const back = z - 0.245, turn: P3 = [-lean, 0, 0], up = (h: number, f = 0): P3 => [x, y - 0.03 + h * Math.cos(lean) + f * Math.sin(lean), back - h * Math.sin(lean) + f * Math.cos(lean)];
  k.cushion(wide * 0.97, tall, 0.075, 'seat', up(tall - 0.03), turn, (p) => { p.x *= 1 - 0.13 * Math.max(0, p.y / tall) ** 2; p.z += 0.045 * (Math.abs(p.x) / wide) ** 5; });
  if (head) { k.cushion(0.135, 0.085, 0.048, 'seat', up(tall * 2 + 0.075, 0.005), turn, undefined, 3.4); for (const s of [-0.045, 0.045]) { const a = up(tall * 2 - 0.08), b = up(tall * 2 + 0.04); k.tube([[x + s, a[1], a[2]], [x + s, b[1], b[2]]], 0.0055, 'chrome', 6); } }
  k.box(wide * 1.7, 0.1, 0.42, 'black', [x, y - 0.185, z - 0.01]);
}
function bench(k: CabinKit, b: { y: number; z: number; half: number }, lean: number, heads = 3) {
  k.cushion(b.half, 0.08, 0.25, 'seat', [0, b.y - 0.07, b.z], [-0.09, 0, 0], undefined, 7);
  k.cushion(b.half, 0.3, 0.07, 'seat', [0, b.y + 0.26, b.z - 0.29], [-lean, 0, 0], undefined, 7); k.box(b.half * 1.9, 0.14, 0.4, 'black', [0, b.y - 0.2, b.z]);
  for (let i = 0; i < heads; i++) k.cushion(0.12, 0.07, 0.042, 'seat', [(i - (heads - 1) / 2) * b.half * 0.95, b.y + 0.61, b.z - 0.37], [-lean, 0, 0], undefined, 3.4);
}

/** Both doors of a row, from the window down: soft top, cloth panel, armrest with its switches, pocket. */
function doors(all: CabinKit, d: Layout, mine: CabinKit) {
  for (const s of [1, -1]) for (const [row, [z0, z1]] of d.doors.entries()) {
    const k = s > 0 && !row ? mine : all; // the driver's own swings with the door
    const zs = Array.from({ length: 13 }, (_, i) => z0 + ((z1 - z0) * i) / 12), y = (z: number) => read(d.sill, z), mid = (z0 + z1) / 2 - 0.03, half = (z1 - z0) * 0.42, a = d.armrest, f = d.floor;
    k.skin(zs.map((z) => { const [x, t] = y(z); return [[x + 0.004, t + 0.012], [x - 0.02, t + 0.012], [x - 0.042, t + 0.004], [x - 0.05, t - 0.014], [x - 0.048, t - 0.04]].map(([u, v]) => [s * u, v, z]); }), 'pad');
    k.skin(zs.map((z) => { // the card, swelling into an armrest and a pocket
      const [x, t] = y(z), arm = swell(z - mid, half) ** 0.35 || 0, bag = arm;
      return through([[x - 0.048, t - 0.038], [x - 0.04, (t + a) / 2 + 0.02], [x - 0.044 - 0.02 * arm, a + 0.045], [x - 0.05 - 0.07 * arm, a + 0.016], [x - 0.052 - 0.075 * arm, a - 0.012], [x - 0.046 - 0.035 * arm, a - 0.045], [x - 0.04, a - 0.09], [x - 0.04, (a + f) / 2 - 0.02], [x - 0.045 - 0.05 * bag, (a + f) / 2 - 0.05], [x - 0.045 - 0.045 * bag, f + 0.07], [x - 0.04, f + 0.005]], 3).map(([u, v]) => [s * u, v, z]);
    }), 'card');
    k.skin(zs.slice(1, -1).map((z) => { const [x, t] = y(z), hi = t - 0.05, lo = a + 0.06; return [[x - 0.05, hi], [x - 0.049, hi - 0.01], [x - 0.0475, (hi + lo) / 2], [x - 0.054, lo + 0.008], [x - 0.052, lo]].map(([u, v]) => [s * u, v, z]); }), 'insert');
    const [xm] = y(mid + half * 0.45), hz = z1 - (z1 - z0) * 0.2; // switches on the armrest, the handle ahead of it
    k.within(new THREE.Matrix4().makeTranslation(s * (xm - 0.092), a + 0.021, mid + half * 0.35).multiply(new THREE.Matrix4().makeRotationZ(-s * 0.12)), () => { k.box(0.05, 0.006, 0.17, 'gloss', [0, 0, 0]); for (let i = 0; i < 4; i++) k.box(0.016, 0.007, 0.026, 'black', [(i % 2 ? 1 : -1) * 0.011, 0.004, -0.045 + Math.floor(i / 2) * 0.045]); });
    k.within(new THREE.Matrix4().makeTranslation(s * (y(hz)[0] - 0.052), y(hz)[1] - 0.085, hz - 0.05), () => { k.box(0.008, 0.045, 0.12, 'gloss', [0, 0, 0]); k.box(0.011, 0.015, 0.085, 'silver', [-s * 0.008, 0.002, -0.008]); });
    k.turned([[0, 0.003], [0.055, 0.004], [0.066, 0.007], [0.074, 0]], 'black', [s * (y(z1 - 0.13)[0] - 0.045), f + 0.13, z1 - 0.13], [-s, 0, 0], 24);
  }
}

function roofParts(k: CabinKit, d: Layout) {
  const [y, z] = d.header; // sun visors folded up, mirror, reading lamp, handles over the doors
  for (const s of [1, -1]) {
    k.box(0.34, 0.125, 0.014, 'shade', [s * d.wheel.at[0], y - 0.004, z - 0.1], [Math.PI / 2 + 0.1, 0, 0], 0.006);
    const [x] = read(d.sill, z - 0.35), h = d.roof - 0.055, w = x - 0.2; if (s < 0 || d.sill.length > 3) k.tube([[s * (w + 0.012), h, z - 0.33], [s * (w - 0.02), h - 0.028, z - 0.36], [s * (w - 0.022), h - 0.03, z - 0.47], [s * (w + 0.012), h, z - 0.5]], 0.0085, 'shade', 8);
  }
  k.box(0.11, 0.018, 0.07, 'shade', [0, y - 0.004, z - 0.12]); k.box(0.07, 0.006, 0.03, 'silver', [0, y - 0.014, z - 0.12]);
  k.tube([[0, y - 0.005, z + 0.01], [0, y - 0.03, z - 0.005], [0, y - 0.055, z - 0.03]], 0.007, 'black');
  k.within(facing([0, y - 0.07, z - 0.045], -0.08, 0.32), () => { k.box(0.25, 0.066, 0.026, 'gloss', [0, 0, 0], undefined, 0.012); k.box(0.236, 0.053, 0.003, 'chrome', [0, 0, 0.0125], undefined, 0.001); });
}
function pedals(k: CabinKit, d: Layout) {
  const x = d.wheel.at[0], y = d.floor, z = d.knee + 0.2;
  for (const [u, w, h] of [[0.03, 0.1, 0.05], [-0.105, 0.045, 0.11]]) { k.box(w, h, 0.012, 'black', [x + u, y + 0.13, z - 0.02], [0.5, 0, 0]); k.tube([[x + u, y + 0.13, z - 0.01], [x + u, y + 0.24, z + 0.05], [x + u, y + 0.34, z + 0.04]], 0.007, 'silver', 6); }
}
function belts(k: CabinKit, d: Layout) {
  for (const s of [1, -1]) { const [x, y] = read(d.sill, d.seats[0][2] - 0.38), z = d.seats[0][2] - 0.4; k.box(0.004, d.roof - y - 0.02, 0.046, 'black', [s * (x - 0.1), (d.roof + y) / 2 - 0.07, z], [0, 0, s * 0.27]); k.box(0.02, 0.05, 0.05, 'felt', [s * (x - 0.145), d.roof - 0.115, z]); }
}

/** What each dashboard has in the middle. Returns the places for a clock and for the radio's display. */
const CENTRE: Partial<Record<VehicleKind, (k: CabinKit, d: Layout) => { at: THREE.Matrix4; radio: Screen; clock?: Screen }>> = {
  saloon(k, d) {
    const at = facing([0, 0.325, d.brow - 0.052], 0.12); let r!: Screen;
    k.within(at, () => {
      k.box(0.34, 0.185, 0.03, 'pad', [0, 0.012, -0.012], undefined, 0.014); k.cushion(0.15, 0.014, 0.034, 'pad', [0, 0.106, 0.004], [0.2, 0, 0]); k.slab(0.17, 0.02, 0.004, 'gloss', [0, 0.083, 0.004]);
      vent(k, -0.128, 0.026, 0.062, 0.088); vent(k, 0.128, 0.026, 0.062, 0.088); r = radio(k, 0, 0.024, 0.186, 0.092, 'silver');
    });
    k.within(facing([0, 0.205, d.brow - 0.057], 0.2), () => { k.add(slabOf(outline(0.36, 0.074, 0.036), 0.018), 'silver', [0, 0, 0]); for (const [i, t] of [[-1, -0.8], [0, 0], [1, 0.9]]) knob(k, i * 0.088, 0, 0.0235, 'black', t); for (const i of [-1, 1]) k.box(0.02, 0.012, 0.004, 'black', [i * 0.148, 0, 0.0185]); });
    return { at, radio: r, clock: { x: 0, y: 0.083, w: 0.075, h: 0.016, z: 0.0066 } };
  },
  suv(k, d) {
    const at = facing([0, 0.3, d.brow - 0.05], 0.16); let r!: Screen;
    k.within(at, () => {
      k.add(slabOf(outline(0.35, 0.335, 0.05, 0.03), 0.034), 'silver', [0, 0, -0.018]); k.add(slabOf(outline(0.328, 0.314, 0.044, 0.028), 0.038), 'pad', [0, 0, -0.018]);
      for (const s of [-1, 1]) vent(k, s * 0.128, 0.05, 0.052, 0.155, false, 'black'); k.within(new THREE.Matrix4().makeTranslation(0, 0, 0.0185), () => {
        k.box(0.17, 0.034, 0.004, 'gloss', [0, 0.118, 0]); for (const [i, t] of [[-1, -0.7], [0, 0.2], [1, 0.8]]) knob(k, i * 0.058, 0.066, 0.02, 'silver', t); r = radio(k, 0, -0.012, 0.182, 0.082, 'black');
        for (let i = 0; i < 5; i++) k.box(0.028, 0.013, 0.005, 'black', [(i - 2) * 0.034, -0.077, 0.001]); k.box(0.2, 0.045, 0.004, 'gloss', [0, -0.118, 0]);
      });
    });
    r.z += 0.0185; return { at, radio: r, clock: { x: 0, y: 0.118, w: 0.1, h: 0.024, z: 0.0208 } };
  },
  suv08(k, d) {
    const at = facing([0, 0.325, d.brow - 0.052], 0.2); let r!: Screen;
    k.within(at, () => {
      k.add(slabOf(outline(0.39, 0.33, 0.045, 0.05), 0.03), 'silver', [0, 0, -0.016]); k.add(slabOf(outline(0.372, 0.312, 0.04, 0.05), 0.034), 'black', [0, 0, -0.016]);
      k.within(new THREE.Matrix4().makeTranslation(0, 0, 0.0165), () => {
        for (const s of [-1, 1]) vent(k, s * 0.142, 0.108, 0.076, 0.07, false, 'silver'); k.box(0.17, 0.052, 0.005, 'gloss', [0, 0.116, 0]); k.box(0.17, 0.008, 0.006, 'silver', [0, 0.084, 0]);
        r = radio(k, 0, 0.024, 0.3, 0.09, 'black'); k.box(0.03, 0.016, 0.006, 'red', [0, -0.038, 0.001]);
        k.add(slabOf(outline(0.31, 0.074, 0.03), 0.01), 'silver', [0, -0.094, -0.002]); for (const [i, t] of [[-1, -0.7], [0, 0], [1, 0.7]]) knob(k, i * 0.098, -0.094, 0.026, 'black', t);
      });
    });
    r.z += 0.0165; return { at, radio: r, clock: { x: 0, y: 0.116, w: 0.13, h: 0.036, z: 0.0195 } };
  },
  korope(k, d) {
    const at = facing([0, 0.5, d.brow - 0.03], 0.24); let r!: Screen;
    k.within(at, () => {
      k.add(slabOf(outline(0.3, 0.2, 0.02), 0.03), 'card', [0, 0, -0.022]); r = radio(k, 0, 0.066, 0.18, 0.052, 'black'); for (const s of [-1, 1]) vent(k, s * 0.117, 0.05, 0.046, 0.075);
      k.box(0.18, 0.05, 0.006, 'black', [0, 0.004, 0.006]); for (const [i, t] of [[-1, -0.6], [0, 0.1], [1, 0.8]]) knob(k, i * 0.056, 0.004, 0.0165, 'black', t);
    });
    return { at, radio: r };
  },
  danfo(k, d) {
    const at = facing([0, 0.605, d.brow - 0.045], 0.12); let r!: Screen;
    k.within(at, () => {
      k.add(slabOf(outline(0.4, 0.21, 0.018), 0.03), 'black', [0, 0, -0.022]); vent(k, -0.095, 0.058, 0.15, 0.062); vent(k, 0.062, 0.058, 0.15, 0.062);
      k.add(slabOf([[0, 0.017], [-0.016, -0.012], [0.016, -0.012]], 0.006), 'red', [0.168, 0.058, 0.008]); r = radio(k, -0.055, -0.024, 0.19, 0.055, 'black'); for (let i = 0; i < 4; i++) k.box(0.026, 0.034, 0.006, 'gloss', [0.076 + i * 0.03, -0.024, 0.008]);
      for (const [i, t] of [[-1, -0.6], [0, 0.1], [1, 0.8]]) knob(k, i * 0.075 - 0.05, -0.074, 0.016, 'black', t);
    });
    return { at, radio: r };
  },
};
/** a flat plate with this outline, its face towards +z */
function slabOf(ring: [number, number][], thick: number) { const b = Math.min(0.0035, thick * 0.3), g = new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2 }); g.translate(0, 0, b); return g; }

/** Gear lever and what it stands on. */
function lever(k: CabinKit, kind: VehicleKind, d: Layout) {
  const stick = (from: P3, to: P3, knobR = 0.021) => { k.tube([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], 0.006, 'chrome'); k.cushion(knobR, knobR * 1.7, knobR * 1.05, 'black', to, [-0.25, 0, 0], undefined, 2.6); };
  if (kind === 'korope') { k.within(facing([-0.0, 0.415, d.brow - 0.055], 0.3), () => { k.box(0.09, 0.07, 0.012, 'black', [0.1, 0, 0]); }); stick([-0.1, 0.415, d.brow - 0.06], [-0.1, 0.44, d.brow - 0.2]); return; }
  if (kind === 'danfo') { k.turned([[0.075, 0], [0.05, 0.03], [0.022, 0.07], [0.012, 0.09]], 'black', [0.08, d.floor, 1.72], [0, 1, -0.2]); stick([0.08, d.floor + 0.07, 1.71], [0.1, d.floor + 0.42, 1.6], 0.02); return; }
  const z0 = d.brow - 0.1, top = d.floor + (kind === 'saloon' ? 0.27 : 0.33), f: Finish = 'card';
  k.skin(Array.from({ length: 12 }, (_, i) => { const t = i / 11, z = z0 + 0.12 - t * 0.98, y = top + 0.03 - 0.035 * THREE.MathUtils.smoothstep(t, 0.1, 0.4) + 0.05 * THREE.MathUtils.smoothstep(t, 0.62, 0.72), w = 0.115 - 0.012 * t; return [[w, d.floor], [w, y - 0.03], [w - 0.008, y - 0.008], [w - 0.026, y], [0, y + 0.003], [-(w - 0.026), y], [-(w - 0.008), y - 0.008], [-w, y - 0.03], [-w, d.floor]].map(([x, yy]) => [x, yy, z]); }), f);
  k.within(new THREE.Matrix4().makeTranslation(0, top + 0.012, z0 - 0.17).multiply(new THREE.Matrix4().makeRotationX(kind === 'saloon' ? -0.03 : 0.1)), () => { k.box(0.125, 0.012, 0.2, kind === 'saloon' ? 'gloss' : 'silver', [0, 0, 0]); k.box(0.022, 0.014, 0.13, 'black', [0.012, 0.002, 0]); k.box(0.02, 0.0135, 0.11, 'gloss', [-0.03, 0.002, 0]); });
  stick([0.012, top + 0.01, z0 - 0.17], [0.012, top + 0.105, z0 - 0.2]);
  for (const s of [0.042, -0.042]) { const at: P3 = [s, top + 0.004, z0 - 0.36]; k.turned([[0.03, -0.03], [0.033, 0.0], [0.037, 0.003], [0.039, -0.004]], 'silver', at, [0, 1, 0], 22); k.turned([[0, -0.028], [0.031, -0.028]], 'gloss', at, [0, 1, 0], 18); }
  if (kind === 'saloon') { k.cushion(0.014, 0.016, 0.1, 'black', [-0.075, top + 0.03, z0 - 0.42], [-0.28, 0, 0], undefined, 3); k.turned([[0, 0.006], [0.009, 0.004], [0.01, 0]], 'silver', [-0.075, top + 0.06, z0 - 0.325], [0, 0.28, 1], 12); }
}

/** Little things that make a dashboard read as this one's. */
function extras(k: CabinKit, kind: VehicleKind, d: Layout) {
  const face = d.brow - 0.004, y = (d.top + d.crease) / 2 + 0.03;
  for (const s of [1, -1]) k.within(facing([s * (d.half - 0.065), y, face - 0.016], 0.1, -s * 0.25), () => (kind === 'korope' ? roundVent(k, 0, 0, 0.036) : vent(k, 0, 0, kind === 'suv' ? 0.05 : 0.075, kind === 'suv' ? 0.12 : 0.07)));
  const lid = (d.crease + Math.max(d.floor + 0.2, d.crease - 0.3)) / 2 + 0.02, x = -d.half * 0.56; // glove box
  k.within(facing([x, lid, d.brow + 0.004], -0.1), () => { k.add(slabOf(outline(d.half * 0.62, 0.15, 0.022), 0.016), 'card', [0, 0, -0.003]); k.box(0.07, 0.018, 0.008, 'black', [0, 0.05, 0.013]); });
  if (kind !== 'korope' && kind !== 'danfo') k.within(new THREE.Matrix4().makeTranslation(x, d.top + 0.0035, d.brow + 0.1), () => { for (const [w, z] of [[0.3, 0.06], [0.3, -0.05]]) k.slab(w, 0.0016, 0.0022, 'black', [0, 0, z]); for (const u of [-0.15, 0.15]) k.slab(0.0022, 0.0016, 0.11, 'black', [u, 0, 0.005]); }); // air bag lid
  if (kind === 'suv') k.within(facing([d.half - 0.13, d.crease + 0.02, face - 0.02], 0.1), () => { for (let i = 0; i < 3; i++) k.box(0.022, 0.018, 0.007, 'black', [(i - 1) * 0.026, 0, 0.004]); });
  if (kind === 'danfo') { // what a danfo driver has on the dash: a folded cloth for the brow and a little fan
    k.cushion(0.09, 0.012, 0.05, 'insert', [-0.28, d.top + 0.012, d.brow + 0.16], [0, 0.4, 0], undefined, 5); k.turned([[0, 0.012], [0.02, 0.01], [0.022, -0.02]], 'black', [0.02, d.top + 0.1, d.brow + 0.12], [0.1, 0.15, -1], 16);
    k.add(new THREE.TorusGeometry(0.066, 0.0025, 6, 28), 'black', [0.02, d.top + 0.1, d.brow + 0.115]); for (let i = 0; i < 10; i++) k.slab(0.0018, 0.064, 0.0018, 'black', [0.02 + Math.sin(i * 0.628) * 0.033, d.top + 0.1 + Math.cos(i * 0.628) * 0.033, d.brow + 0.108], [0, 0, -i * 0.628]);
    k.tube([[0.02, d.top + 0.03, d.brow + 0.13], [0.02, d.top, d.brow + 0.135]], 0.01, 'black');
  }
}

/** Walls and roof of a danfo from inside; the cars use their own body shell, turned inwards. */
function danfoWalls(k: CabinKit) {
  const front = DANFO_SIDES[3], zs = [-2.44, ...DANFO_SIDES.flatMap(([a, b]) => [a, b])], ys: [number, number][] = [[-0.12, 0.925], [0.3, 0.922], [0.64, 0.918], [1.2, 0.862], [1.32, 0.84], [1.44, 0.74]]; // clear of the body outside, which would throw stripes of shadow on them
  const at = (i: number, y: number) => (zs[i] === front[1] ? THREE.MathUtils.lerp(front[2], front[1], THREE.MathUtils.clamp((y - 0.64) / 0.56, 0, 1)) : zs[i]);
  for (const s of [1, -1]) for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    if (j === 2 && DANFO_SIDES.some(([a, b]) => zs[i] === a && zs[i + 1] === b)) continue; const [y0, x0] = ys[j], [y1, x1] = ys[j + 1];
    k.skin([[[s * x0, y0, at(i, y0)], [s * x1, y1, at(i, y1)]], [[s * x0, y0, at(i + 1, y0)], [s * x1, y1, at(i + 1, y1)]]], j < 2 ? 'insert' : 'felt');
  }
  for (const s of [1, -1]) k.skin([[[s * 0.92, 0.62, front[2]], [s * 0.864, 1.2, front[1]], [s * 0.86, 1.32, 1.76], [s * 0.76, 1.44, 1.75]], [[s * 0.81, 0.7, 2.36], [s * 0.78, 1.25, 1.98], [s * 0.76, 1.4, 1.87], [s * 0.66, 1.45, 1.8]]], 'felt'); // beside the windscreen
  k.skin([-2.46, -1.5, -0.6, 0.3, 1.1, 1.6, 1.8].map((z) => [[0.82, 1.4], ...[0.76, 0.62, 0.4, 0.2, 0, -0.2, -0.4, -0.62, -0.76].map((x) => [x, 1.43 + 0.075 * Math.cos((x / 0.76) * 1.45)]), [-0.82, 1.4]].map(([x, y]) => [x, y, z])), 'felt');
  k.skin([[0.82, 0.62, 0.3, 0, -0.3, -0.62, -0.82].map((x) => [x, 1.43 + 0.075 * Math.cos((Math.min(0.8, Math.abs(x)) / 0.76) * 1.45), 1.79]), [0.8, 0.62, 0.3, 0, -0.3, -0.62, -0.8].map((x) => [x, 1.395, 1.89])], 'felt');
  k.skin([[-0.95, 0.95].map((x) => [x, -0.12, -2.46]), [-0.95, 0.95].map((x) => [x, 0.7, -2.46])], 'card'); k.skin([[-0.95, -0.62, -0.3, 0, 0.3, 0.62, 0.95].map((x) => [x, 1.2, -2.45]), [-0.82, -0.62, -0.3, 0, 0.3, 0.62, 0.82].map((x) => [x, 1.44 + 0.075 * Math.cos((Math.min(0.8, Math.abs(x)) / 0.76) * 1.45), -2.45])], 'felt'); for (const s of [1, -1]) k.skin([[[s * 0.68, 0.68, -2.45], [s * 0.64, 1.24, -2.45]], [[s * 0.95, 0.68, -2.45], [s * 0.9, 1.24, -2.45]]], 'felt');
  for (const z of [-2.0, -1.14, -0.04, 1.0]) k.tube([[0.89, 1.26, z], [0.72, 1.43, z], [0.3, 1.488, z], [-0.3, 1.488, z], [-0.72, 1.43, z], [-0.89, 1.26, z]], 0.012, 'silver', 6); // hoops of the roof
}


/** What every cabin of a kind has in common, made once. */
const SETS = new Map<VehicleKind, { cabin: Made; leaf: Made; wheel: Made; centre: { at: THREE.Matrix4; radio: Screen; clock?: Screen } }>();

export class Cabin {
  readonly group = new THREE.Group();
  /** the inside of the driver's door */
  readonly leaf = new THREE.Group();
  /** the body shell seen from within: a door is cut out of these too */
  readonly shells: THREE.Mesh[] = [];
  /** the radio's display shows this line in place of the clock */
  caption = '';
  private wheel: THREE.Group | null = null; private dials: Instruments | null = null; private clock: Display | null = null; private radio: Display | null = null; private lamps: THREE.MeshStandardMaterial[] = [];
  /** the car's own simple interior, left out while this one is shown */
  private outside: { g: THREE.BufferGeometry; all: THREE.BufferAttribute | null; bare: THREE.BufferAttribute; inner: number[]; ajar: THREE.BufferAttribute; lining?: { g: THREE.BufferGeometry; full: THREE.BufferAttribute; plain: THREE.BufferAttribute } }[] = [];
  private heat = 0.35; private fuel = 0.35 + Math.random() * 0.5;

  constructor(v: Vehicle) {
    const kind = v.spec.kind, d = LAYOUTS[kind], body = v.mesh.body; this.group.visible = false; if (!d) { this.pod(); body.add(this.group); return; }
    const parts: THREE.Mesh[] = []; body.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
    const glass = parts.filter((m) => (m.material as THREE.Material).name === 'glass'), windows = kind === 'danfo' ? danfoPanes() : glass.flatMap((m) => panes(m.geometry)).filter((w) => w.area > 0.02);
    const mats = finishes(d.colours), open = daylight(windows), w = d.wheel, col = new THREE.Matrix4().makeTranslation(...w.at).multiply(new THREE.Matrix4().makeRotationX(w.lean)).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
    let set = SETS.get(kind); if (!set) { // the first of its kind: everything that is the same in all of them
      const k = new CabinKit(), own = new CabinKit(); k.heart = own.heart = v.spec.eye.clone().setX(0);
      dash(k, d, kind === 'danfo' || kind === 'korope' ? 0.15 : 0.17); hood(k, d); doors(k, d, own); roofParts(k, d); pedals(k, d); belts(k, d); lever(k, kind, d); extras(k, kind, d);
      const z = d.doors[0]; for (const q of windows) frame(q.c.x > 0.3 && q.n.x > 0.5 && q.c.z > z[0] && q.c.z < z[1] ? own : k, q); if (kind !== 'danfo') pillars(k, windows);
      for (const q of d.seats) seat(k, q, d.lean, kind === 'korope' ? 0.215 : kind === 'danfo' ? 0.225 : 0.25, kind === 'korope' ? 0.26 : 0.3, kind !== 'danfo');
      for (const b of d.bench) bench(k, b, kind === 'danfo' ? 0.1 : d.lean, kind === 'danfo' ? 0 : kind === 'korope' ? 2 : 3);
      const back = kind === 'danfo' ? -2.44 : Math.min(...windows.map((q) => q.c.z)); k.box(d.half * 2 + 0.1, 0.012, d.knee + 0.3 - back, 'carpet', [0, d.floor - 0.004, (d.knee + 0.3 + back) / 2]);
      const centre = CENTRE[kind]!(k, d); if (kind === 'danfo') danfoWalls(k); if (kind === 'saloon') k.box(1.3, 0.02, 0.55, 'felt', [0, 0.375, -1.36]);
      k.within(col, () => stalks(k)); const wk = new CabinKit(); steering(wk, w, kind === 'saloon' || kind === 'suv' ? 'pad' : 'black');
      SETS.set(kind, (set = { cabin: k.made(open), leaf: own.made(open), wheel: wk.made((p, n) => open(p.clone().applyMatrix4(col), n.clone().transformDirection(col))), centre }));
      for (const [, g] of [...set.cabin, ...set.leaf, ...set.wheel]) g.userData.kept = true;
    }
    const c = set.centre; fit(this.group, set.cabin, mats); fit(this.leaf, set.leaf, mats); this.group.add(this.leaf); const g = (this.wheel = new THREE.Group()), worn = { ...mats };
    for (const f of ['pad', 'black'] as const) worn[f] = roofed(new THREE.MeshStandardMaterial({ color: (mats[f] as THREE.MeshStandardMaterial).color, roughness: 0.52 })); // worn smooth by hands
    g.applyMatrix4(col); g.updateMatrix(); fit(g, set.wheel, worn); g.userData.rest = g.quaternion.clone(); this.group.add(g);
    this.dials = new Instruments(d.cluster); this.dials.group.applyMatrix4(facing(d.cluster.at, d.cluster.tilt)); this.group.add(this.dials.group);

    const lit = kind === 'suv08' ? '#ffb163' : kind === 'suv' ? '#8fe3c0' : kind === 'saloon' ? '#9fe07a' : '#f0a04a', screen = (s: Screen, say: Display) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveMap: say.texture, emissiveIntensity: 0.6, roughness: 0.3 }), o = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), m); this.lamps.push(m); o.position.set(s.x, s.y, s.z); const h = new THREE.Group(); h.applyMatrix4(c.at); h.add(o); this.group.add(h);
    };
    screen(c.radio, (this.radio = new Display(lit))); if (c.clock) screen(c.clock, (this.clock = new Display(lit)));

    // the body shell seen from within, lined with roof cloth
    const felt = mats.felt as THREE.MeshStandardMaterial;
    for (const m of parts) { const mat = m.material as THREE.MeshStandardMaterial; const shell = mat.name === 'paint' || mat.name === 'grey'; if (kind !== 'danfo' && !mat.transparent && (mat.vertexColors || shell)) this.bare(m.geometry, d, shell); }
    if (kind !== 'danfo') for (const m of parts) if ((m.material as THREE.Material).name === 'paint' || (m.material as THREE.Material).name === 'grey') {
      const own = this.outside.find((o) => o.g === m.geometry), shell = new THREE.BufferGeometry(), N = m.geometry.attributes.normal.clone(); shell.setAttribute('position', m.geometry.attributes.position); shell.setAttribute('normal', N);
      const index = own ? [...(own.bare.array as Uint32Array)] : []; for (const i of own?.inner ?? []) { index.push(i, i + 2, i + 1); for (let k = i; k < i + 3; k++) N.setXYZ(k, -N.getX(k), -N.getY(k), -N.getZ(k)); } // door frames and gutters that face inwards
      shell.setIndex(own ? new THREE.BufferAttribute(new Uint32Array(index), 1) : m.geometry.index); shade(shell, open, -1);
      const lining = roofed(new THREE.MeshStandardMaterial({ color: felt.color, roughness: 1, side: THREE.BackSide })), o = new THREE.Mesh(shell, lining); o.receiveShadow = true; this.group.add(o); this.shells.push(o); if (own) own.lining = { g: shell, full: shell.index!, plain: own.bare };
      const low = d.sill[0][2] - 0.1, skin = new THREE.BufferGeometry(); skin.setAttribute('position', m.geometry.attributes.position); skin.setIndex(own?.bare ?? m.geometry.index); // the seams, seen from inside, are dark
      const dark = new THREE.Mesh(backing(skin, (x, y, z) => y > low && z > -2.4 && z < d.brow + 0.5 && Math.abs(x) < read(d.sill, z)[0] + 0.02), new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide })); this.group.add(dark); this.shells.push(dark);
    }
    body.add(this.group);
  }

  /** A keke is open and its bodywork is all there already: it only needs the clock behind the handlebar. */
  private pod() {
    const k = new CabinKit(), at = facing([0, 0.625, 1.0], 0.72);
    k.within(at, () => { k.add(slabOf(outline(0.2, 0.135, 0.045, 0.02), 0.07), 'black', [0, 0, -0.066]); k.skin([0.004, 0.012, 0.0125, 0.004].map((z, i) => { const o = outline(0.2 - [0, 0.004, 0.012, 0.018][i], 0.135 - [0, 0.004, 0.012, 0.018][i], 0.045, 0.02); return [...o, o[0]].map(([x, y]) => [x, y, z]); }), 'black');
      for (const [i, f] of (['amber', 'red', 'amber'] as const).entries()) k.turned([[0, 0.003], [0.004, 0.002], [0.0045, 0]], f, [(i - 1) * 0.02 + 0.052, -0.046, 0.005], [0, 0, 1], 10); k.turned([[0, 0.02], [0.009, 0.019], [0.011, 0]], 'silver', [-0.075, -0.045, 0.002], [0, 0, 1], 12); });
    k.into(this.group, finishes({ pad: 0x222325, card: 0x222325, insert: 0x222325, seat: 0x222325, felt: 0x222325 }), () => 0.8);
    this.dials = new Instruments({ w: 0.17, h: 0.108, back: '#141517', face: '#191a1c', ink: '#f3f2ee', ring: '#8d9092', needle: 0xe8452a, glow: '#9fe07a', dials: [speed(-0.028, 0.002, 0.049, 80, 10, 2), small('fuel', 0.056, 0.018, 0.025)] });
    this.dials.group.applyMatrix4(at.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0045))); this.group.add(this.dials.group);
  }

  /** Leave out of `g` whatever lies in the space the cabin fills: the simple seats and dashboard, and the hidden decks of the body shell. */
  private bare(g: THREE.BufferGeometry, d: Layout, shell: boolean) {
    if (g.index) return; const P = g.attributes.position, keep: number[] = [], base = Math.min(...d.foot.map((f) => f[1])) - 0.012, [hy, hz] = d.header;
    const within = (i: number) => {
      const x = Math.abs(P.getX(i)), y = P.getY(i), z = P.getZ(i), [sx, sy] = read(d.sill, z), [fy, fz] = read(d.foot, x);
      if (y < d.floor - 0.03 || z < -2.6) return false;
      if (!shell) return x < sx + 0.012 && (z < d.brow - 0.02 || (y < d.top - 0.02 && z < d.brow + 0.2) || (y < base && z < d.brow + 0.36));
      return x < sx - 0.045 - Math.max(0, y - sy) * 0.55 && y < d.roof - 0.07 && z > -1.7 && z < fz - 0.035 - Math.max(0, y - fy) * ((fz - hz) / (hy - fy));
    };
    const inner: number[] = [], N = g.attributes.normal, mean = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => new THREE.Vector3(a.getX(i) + a.getX(i + 1) + a.getX(i + 2), a.getY(i) + a.getY(i + 1) + a.getY(i + 2), a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)).divideScalar(3);
    const facesIn = (i: number) => { // part of the shell round the windows that looks at the people inside
      const p = mean(P, i), [sx, sy] = read(d.sill, p.z); if (p.y < sy - 0.03 || p.y > d.roof + 0.1 || Math.abs(p.x) > sx + 0.03 || p.z > hz + 0.55 || p.z < -2.4) return false;
      return mean(N, i).normalize().dot(new THREE.Vector3(0, sy + 0.12, THREE.MathUtils.clamp(p.z, -1.5, d.brow - 0.45)).sub(p).normalize()) > 0.15;
    };
    for (let i = 0; i < P.count; i += 3) { if (within(i) && within(i + 1) && within(i + 2)) continue; if (shell && facesIn(i)) inner.push(i); else keep.push(i, i + 1, i + 2); }
    // with a door open it is seen from outside as well: only what is deep inside goes, not the trim round the windows
    const deep = (i: number) => { const x = Math.abs(P.getX(i)), y = P.getY(i), z = P.getZ(i), [sx, sy] = read(d.sill, z); return within(i) && z > -1.3 && y < sy + 0.4 && x < sx - 0.045 - Math.max(0, y - sy) * 0.62 && y < d.roof - 0.05 && z < d.brow - 0.02; }, ajar: number[] = []; for (let i = 0; i < P.count; i += 3) if (!(shell ? within(i) && within(i + 1) && within(i + 2) : deep(i) && deep(i + 1) && deep(i + 2))) ajar.push(i, i + 1, i + 2);
    this.outside.push({ g, all: g.index, bare: new THREE.BufferAttribute(new Uint32Array(keep), 1), inner, ajar: new THREE.BufferAttribute(new Uint32Array(ajar), 1) });
  }

  private how: false | 'in' | 'ajar' = false;
  /** `in`: from the seats. `ajar`: from outside, through an open door. */
  show(how: false | 'in' | 'ajar') { if (how === this.how) return; this.how = how; this.group.visible = !!how; for (const o of this.outside) { o.g.setIndex(how === 'in' ? o.bare : how ? o.ajar : o.all); o.lining?.g.setIndex(how === 'ajar' ? o.lining.plain : o.lining.full); } }

  update(dt: number, v: Vehicle, hour: number) {
    if (!this.group.visible) return;
    this.wheel?.quaternion.copy(this.wheel.userData.rest).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), wheelTurn(v.steer)));
    // an engine at work warms to the middle of the scale; a damaged one boils
    const hot = v.health < STAGE.fire ? 1 : v.health < STAGE.light ? 0.86 : 0.52; this.heat += (hot - this.heat) * Math.min(1, dt / 9); this.fuel = Math.max(0.08, this.fuel - Math.abs(v.speed) * dt * 2e-6);
    this.dials!.update(dt, { speed: Math.abs(v.speed) * 3.6, rpm: v.wrecked ? 0 : v.drive.train.rpm / 1000, fuel: this.fuel, heat: this.heat }, v.lightsOn ? 1 : 0);
    const m = Math.floor(hour * 60) % 1440, time = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; this.clock?.say(time); this.radio?.say(this.caption || (this.clock ? 'OFF' : time));
    for (const l of this.lamps) l.emissiveIntensity = v.lightsOn ? 0.75 : 1.1;
  }

  dispose() { this.show(false); this.group.removeFromParent(); this.dials?.dispose(); this.clock?.texture?.dispose(); this.radio?.texture?.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (!m.geometry.userData.kept) m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
}
