import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import { pointInPolygon } from '../core/math';
import { mergeByMaterial } from '../render/Batching';
import { materials } from '../render/MaterialLibrary';
import { drawCrest, type GateContext } from './CampusGate';
import type { VehicleKind } from '../vehicles/Vehicle';

/**
 * West Gate 1, the first gate off Sagamu Road, modelled from the owner's photograph: a wide blue fascia over pink granite columns, a painted soffit, a row of
 * blue ribs that rise and roll back over the gatehouse, and a pair of arched steel trusses above it all.
 *
 * Local frame: the gate stands on z = 0, +Z points into the campus. The photo is taken from outside, so
 * its right-hand side is -X here; `S(s)` converts "metres to the right in the photo" to local x.
 */
type V2 = [number, number];
const S = (s: number) => -s;
const BLUE = 0x1c5a96, NAVY = 0x173f6b, SLATE = 0x4a5666, STEEL = 0x1a5a9c;

export interface GateModel {
  root: THREE.Group; glowMats: THREE.MeshStandardMaterial[]; update(dt: number): void;
  /** world positions kept for planting around the gate */
  palms: V2[]; trees: V2[];
  /** light positions after dark (local) */
  lamps: [number, number, number][];
  /** where a new game begins and what it looks at (local) */
  parking: { kind: VehicleKind; x: number; z: number; yaw: number }[];
  start: [number, number, number]; startLook: [number, number, number];
}

const tex = (c: HTMLCanvasElement, wrap = false) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** The fascia lettering as one alpha layer: white capitals with a soft drop shadow, so they read as raised. */
function lettering() {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 420;
  const g = c.getContext('2d')!; g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (text: string, font: string, y: number, fill: string, width?: number) => {
    g.font = font;
    for (const [dx, dy, col] of [[7, 8, 'rgba(4,16,38,0.55)'], [3, 4, '#9fb0c4'], [0, 0, fill]] as const) { g.fillStyle = col; if (width) g.fillText(text, 2048 + dx, y + dy, width); else g.fillText(text, 2048 + dx, y + dy); }
  };
  put('LAGOS STATE UNIVERSITY OF SCIENCE AND TECHNOLOGY', '700 158px Arial, "Liberation Sans", sans-serif', 104, '#f7f7f4', 3960);
  put('IKORODU', '700 128px Georgia, "Liberation Serif", serif', 246, '#f1f1ee');
  g.fillStyle = '#e8ebf0'; g.fillRect(1738, 322, 620, 92); g.fillStyle = '#1b3f8f'; g.fillRect(1746, 330, 516, 76); g.fillStyle = '#c4252b'; g.fillRect(2262, 330, 88, 76);
  g.fillStyle = '#ffffff'; g.font = '700 62px Georgia, "Liberation Serif", serif'; g.fillText('WEST GATE', 2004, 371); g.fillText('1', 2306, 371);
  return tex(c);
}

/** The hand-painted ceiling: interlocking red, blue and pale shapes. */
function soffitArt() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!; g.fillStyle = '#1f5f96'; g.fillRect(0, 0, N, N);
  let k = 7; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  const cols = ['#c63a2a', '#2f7fb5', '#e7ddc8', '#c63a2a', '#143a66', '#d9633a', '#7fb4cf'];
  for (let i = 0; i < 46; i++) {
    const x = r() * N, y = r() * N, R = 26 + r() * 62, pts: V2[] = [];
    for (let a = 0; a < 7; a++) { const w = (a / 7) * 6.283; pts.push([x + Math.cos(w) * R * (0.45 + r() * 0.8), y + Math.sin(w) * R * (0.35 + r() * 0.5)]); }
    // drawn at the wrapped positions too, so the picture tiles
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      g.beginPath(); pts.forEach((p, j) => { const q = pts[(j + 1) % 7], mx = (p[0] + q[0]) / 2 + ox, my = (p[1] + q[1]) / 2 + oy; if (!j) g.moveTo(mx, my); else g.quadraticCurveTo(p[0] + ox, p[1] + oy, mx, my); });
      g.closePath(); g.fillStyle = cols[i % cols.length]; g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(240,235,220,0.6)'; g.stroke();
    }
  }
  return tex(c, true);
}

/** A wrought-iron leaf with a swept top, scrolls at mid height. */
function ironLeaf() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!; g.strokeStyle = '#ffffff'; g.lineCap = 'round';
  const top = (x: number) => 150 - 120 * Math.pow(Math.sin((x / 512) * Math.PI * 0.5), 1.6);
  g.lineWidth = 15; g.strokeRect(8, 60, 496, 444); g.clearRect(16, 0, 480, 150);
  g.lineWidth = 12; g.beginPath(); for (let x = 8; x <= 504; x += 8) (x === 8 ? g.moveTo(x, top(x)) : g.lineTo(x, top(x))); g.stroke();
  g.beginPath(); for (let x = 8; x <= 504; x += 8) (x === 8 ? g.moveTo(x, top(x) + 46) : g.lineTo(x, top(x) + 46)); g.stroke();
  g.lineWidth = 7; for (let x = 38; x < 500; x += 31) { g.beginPath(); g.moveTo(x, top(x)); g.lineTo(x, 500); g.stroke(); }
  g.lineWidth = 11; for (const y of [286, 356]) { g.beginPath(); g.moveTo(8, y); g.lineTo(504, y); g.stroke(); }
  g.lineWidth = 6; for (let x = 54; x < 500; x += 62) { g.beginPath(); g.arc(x, 321, 23, 0, 6.3); g.stroke(); g.beginPath(); g.arc(x + 31, 321, 9, 0, 6.3); g.stroke(); }
  g.lineWidth = 14; g.beginPath(); g.moveTo(8, 494); g.lineTo(504, 494); g.stroke();
  return tex(c);
}

function crestTexture() { const c = document.createElement('canvas'); c.width = c.height = 256; drawCrest(c.getContext('2d')!, 128, 118, 225); return tex(c); }

/** Box with UVs in metres, so photographed surfaces keep their real size on every face. */
export function metreBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims: V2[] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const [a, b] = dims[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); }
  return g;
}

/** Black-and-white painted kerb stones along a polyline; `side` leans the top outward. */
export function paintedKerb(pts: V2[], h = 0.2, w = 0.28) {
  const parts: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []]; let k = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.9));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, g = new THREE.BoxGeometry(len / n - 0.025, h, w);
      g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate(ax + (bx - ax) * t, h / 2, az + (bz - az) * t); parts[k++ % 2].push(g);
    }
  }
  return parts;
}

export function buildWestGate(ctx: GateContext): GateModel {
  const near = ctx.roads.nearestPoint(...ctx.mainGate), [cx, cz] = near ? near.p : ctx.mainGate;
  let dir: V2 = near ? [near.dir[0], near.dir[1]] : [1, 0];
  if (ctx.campus.length && !pointInPolygon(cx + dir[0] * 25, cz + dir[1] * 25, ctx.campus)) dir = [-dir[0], -dir[1]];
  const root = new THREE.Group(); root.name = 'west-gate';
  root.position.set(cx, 0, cz); root.rotation.y = Math.atan2(dir[0], dir[1]); root.updateMatrixWorld(true);

  const paint = (color: number, id: string, roughness = 0.7) => materials.get('paint', { color, roughness }, `west-${id}`);
  const blue = paint(BLUE, 'blue', 0.55), navy = paint(NAVY, 'navy', 0.6), slate = paint(SLATE, 'slate', 0.85), pale = paint(0xe9e6de, 'pale', 0.85);
  const granite = materials.get('granite');
  const steel = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.42, metalness: 0.25 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x8a4a24, roughness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.75 }), whiteP = new THREE.MeshStandardMaterial({ color: 0xe8e6de, roughness: 0.75 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2830, roughness: 0.08, metalness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0 }); glass.userData.nightGlow = 1.2;
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xfff1cf, emissiveIntensity: 0 }); lamp.userData.nightGlow = 3;
  const glowMats = [glass, lamp];
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, s: number, y: number, z: number, cast = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(S(s), y, z); m.castShadow = cast; m.receiveShadow = true; root.add(m); return m;
  };
  const solid: { s: number; z: number; hx: number; hy: number; hz: number }[] = [];
  const block = (s0: number, s1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material, hit = false) => {
    const m = put(metreBox(s1 - s0, y1 - y0, z1 - z0), mat, (s0 + s1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (hit) solid.push({ s: (s0 + s1) / 2, z: (z0 + z1) / 2, hx: (s1 - s0) / 2, hy: y1 / 2, hz: (z1 - z0) / 2 });
    return m;
  };
  // the photo's horizontal order, left to right
  const TOWER = [-19.6, -14.9], RIBS = [-14.9, -9.4], OFFICE = [-9.4, -5.5], COLS = [-4.9, 0, 4.9, 8.5], END = 9.4, SOFFIT = 4.9, TOP = 6.9, Z0 = -1.5, Z1 = 7.2;

  // ---- slate block at the left end, with its projecting roof slab and the crest
  block(TOWER[0], TOWER[1], 0, 6.5, 0, 7, slate, true);
  block(TOWER[0] - 0.7, TOWER[1] + 0.1, 5.15, 5.55, -0.7, 7.6, slate);
  block(TOWER[0] - 0.12, TOWER[1], 0, 0.45, -0.12, 7.1, navy);
  put(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshStandardMaterial({ map: crestTexture(), alphaTest: 0.5, roughness: 0.5 }), -16.3, 5.98, -0.02, false).rotation.y = Math.PI;

  // ---- the ribs: up from the ground, over the edge and back across the roof
  block(RIBS[0], RIBS[1], 0, 5.0, 0.9, 7, navy, true); block(RIBS[0], RIBS[1], 5.0, 6.4, 1.6, 7, navy);
  const rib = new THREE.Shape(); const inner = 0.52, H = 4.3, back = 5.2, rise = 2.9;
  rib.moveTo(0, 0); rib.lineTo(0, H); rib.absellipse(back, H, back, rise, Math.PI, Math.PI / 2, true); rib.lineTo(back, H + rise - inner);
  rib.absellipse(back, H, back - inner, rise - inner, Math.PI / 2, Math.PI, false); rib.lineTo(inner, 0); rib.closePath();
  const ribGeo = new THREE.ExtrudeGeometry(rib, { depth: 0.44, bevelEnabled: false, curveSegments: 14 });
  ribGeo.rotateY(-Math.PI / 2); // shape x -> +z, extrusion -> -x
  for (let i = 0; i < 6; i++) { const m = put(ribGeo, blue, RIBS[0] + 0.05 + i * 0.99, 0, -1.55); solid.push({ s: m.position.x * -1 + 0.22, z: -1.29, hx: 0.22, hy: 2.2, hz: 0.27 }); }
  for (const y of [2.55, 4.05]) block(RIBS[0], RIBS[1] - 0.1, y, y + 0.16, -1.1, -0.86, navy);
  block(RIBS[0], RIBS[1], 0, 0.32, -1.62, 0.9, pale);

  // ---- gatehouse office under the canopy: granite dado, slate wall, louvred windows, lattice vents
  const oz = 1.0;
  block(OFFICE[0], OFFICE[1], 0, 2.6, oz, Z1, granite, true); block(OFFICE[0], OFFICE[1], 2.6, SOFFIT, oz, Z1, slate);
  block(OFFICE[0] - 0.05, OFFICE[1] + 0.05, 2.56, 2.72, oz - 0.05, Z1 + 0.05, frame);
  const window_ = (s: number, z: number, faceRoad: boolean) => {
    const g = new THREE.Group(); g.position.set(S(s), 1.72, z); g.rotation.y = faceRoad ? -Math.PI / 2 : Math.PI; root.add(g);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, zz: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, zz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(new THREE.PlaneGeometry(0.74, 1.2), glass, 0, 0, 0.012);
    for (const x of [-0.42, 0.42]) add(new THREE.BoxGeometry(0.1, 1.4, 0.12), frame, x, 0, 0.04);
    for (const y of [-0.65, 0.65]) add(new THREE.BoxGeometry(0.94, 0.1, 0.12), frame, 0, y, 0.04);
    // the top-hung panes stand open, as in the photo
    for (const y of [0.18, -0.4]) { const p = add(new THREE.BoxGeometry(0.72, 0.5, 0.025), whiteGlass, 0, y, 0.16); p.rotation.x = -0.55; }
  };
  const whiteGlass = new THREE.MeshStandardMaterial({ color: 0xaebcc4, roughness: 0.12, metalness: 0.3 });
  for (const s of [-8.6, -7.45, -6.3]) window_(s, oz, false);
  for (const z of [3.0, 5.0]) window_(OFFICE[1], z, true);
  for (const s of [-8.3, -6.9]) for (let i = 0; i < 9; i++) block(s + (i % 3) * 0.2, s + (i % 3) * 0.2 + 0.15, 3.35 + Math.floor(i / 3) * 0.28, 3.35 + Math.floor(i / 3) * 0.28 + 0.22, oz - 0.03, oz, pale);

  // ---- granite columns in two rows, on a small plinth
  for (const s of COLS) for (const z of [-0.7, 6.4]) {
    block(s - 0.41, s + 0.41, 0, SOFFIT, z - 0.41, z + 0.41, granite, true); block(s - 0.5, s + 0.5, 0, 0.18, z - 0.5, z + 0.5, pale);
  }
  for (const z of [2.8]) block(COLS[0] - 0.35, COLS[0] + 0.35, 0, SOFFIT, z - 0.35, z + 0.35, granite, true);

  // ---- canopy: blue fascia, painted soffit, lettering
  block(OFFICE[0], END + 0.7, SOFFIT + 0.02, TOP, Z0, Z1 + 0.6, blue);
  block(OFFICE[0] - 0.02, END + 0.95, TOP, TOP + 0.16, Z0 - 0.22, Z1 + 0.8, navy); block(OFFICE[0], END + 0.82, SOFFIT - 0.02, SOFFIT + 0.3, Z0 - 0.12, Z0, navy);
  const art = soffitArt(); art.repeat.set(1 / 3.4, 1 / 3.4);
  const ceiling = metreBox(END - OFFICE[1], 0.04, Z1 - Z0); put(ceiling, new THREE.MeshStandardMaterial({ map: art, roughness: 0.75 }), (END + OFFICE[1]) / 2, SOFFIT, (Z0 + Z1) / 2, false);
  for (const s of [-2.4, 2.4, 6.7]) for (const z of [1, 4.6]) put(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), lamp, s, SOFFIT - 0.04, z, false);
  const W = END - OFFICE[0] - 0.2, sign = new THREE.MeshStandardMaterial({ map: lettering(), alphaTest: 0.3, roughness: 0.45, emissive: 0xffffff, emissiveIntensity: 0 });
  sign.emissiveMap = sign.map; sign.userData.nightGlow = 0.55; glowMats.push(sign);
  const face = put(new THREE.PlaneGeometry(W, W * (420 / 4096)), sign, (END + OFFICE[0]) / 2 + 0.15, (SOFFIT + TOP) / 2 + 0.12, Z0 - 0.03, false); face.rotation.y = Math.PI;
  put(new THREE.PlaneGeometry(W, W * (420 / 4096)), sign, (END + OFFICE[0]) / 2 + 0.15, (SOFFIT + TOP) / 2 + 0.12, Z1 + 0.63, false);

  // ---- end wall and the boundary wall running on to the right
  block(END, END + 0.7, 0, SOFFIT + 0.1, -0.9, Z1, blue, true); block(END + 0.7, 21, 0, 2.5, 0.3, 0.6, blue, true); block(END + 0.7, 21, 2.5, 2.66, 0.2, 0.7, navy);
  block(-27, TOWER[0], 0, 2.5, 2.3, 2.6, blue, true); block(-27, TOWER[0], 2.5, 2.66, 2.2, 2.7, navy);
  for (let s = END + 3; s < 21; s += 3) block(s, s + 0.3, 0, 2.5, 0.2, 0.7, navy);

  // ---- iron gates: swung in over the two carriageways, the footway leaf closed
  const leaf = new THREE.MeshStandardMaterial({ map: ironLeaf(), color: 0x163e6e, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.5 });
  const hang = (hinge: number, sign_: number, swing: number, w = 2.15) => {
    const g = new THREE.PlaneGeometry(w, 3.1), uv = g.attributes.uv; g.translate((-sign_ * w) / 2, 1.6, 0);
    if (sign_ < 0) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // tall side at the hinge
    const m = put(g, leaf, hinge, 0, 2.6); m.rotation.y = -sign_ * swing; return m;
  };
  hang(COLS[0] + 0.45, 1, -1.35); hang(-0.45, -1, -1.35); hang(0.45, 1, -1.35); hang(COLS[2] - 0.45, -1, -1.35);
  hang(COLS[2] + 0.4, 1, 0, 1.6); hang(COLS[3] - 0.4, -1, -1.2, 1.4);

  // ---- arched steel trusses: two big bows with a lower one between, laced together
  const bow = (z: number, s0: number, s1: number, base: number, high: number) => {
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 28; i++) { const t = i / 28; pts.push(new THREE.Vector3(S(s0 + (s1 - s0) * t), base + high * Math.sin(Math.PI * t) ** 0.8, z)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.13, 8), steel); m.castShadow = true; root.add(m); return pts;
  };
  const A = bow(-0.4, -17.6, 8.6, 6.4, 6.6), B = bow(6.2, -17.6, 8.6, 6.4, 6.6), C = bow(2.9, -10.6, 8.2, 6.9, 3.6);
  const strut = (a: THREE.Vector3, b: THREE.Vector3, r = 0.055) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), steel); m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = true; root.add(m);
  };
  for (const [i, j] of [[4, 4], [4, 9], [9, 9], [9, 14], [14, 14], [14, 19], [19, 19], [19, 24], [24, 24]]) strut(A[i], B[j]);
  for (const [i, j] of [[7, 2], [11, 7], [14, 14], [18, 20], [22, 25]]) { strut(A[i], C[j]); strut(B[i], C[j]); }

  // ---- lane divider with striped bollards, service pole, litter bin
  const stripe = (s: number, z: number) => { for (let k = 0; k < 5; k++) put(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 10), k % 2 ? whiteP : black, s, 0.13 + k * 0.22, z); solid.push({ s, z, hx: 0.09, hy: 0.6, hz: 0.09 }); };
  for (const z of [-3.0, -4.4, -5.8]) stripe(0, z);
  block(-0.32, 0.32, 0, 0.16, -6.6, -1.2, pale); solid.push({ s: 0, z: -3.9, hx: 0.32, hy: 0.08, hz: 2.7 });
  put(new THREE.CylinderGeometry(0.1, 0.15, 9.5, 10), new THREE.MeshStandardMaterial({ color: 0x77726a, roughness: 0.9 }), 10.6, 4.75, -4.2); solid.push({ s: 10.6, z: -4.2, hx: 0.13, hy: 3, hz: 0.13 });
  put(new THREE.CylinderGeometry(0.27, 0.22, 0.85, 12), black, -9.0, 0.43, 0.3);

  // ---- forecourt: tarmac apron, painted kerbs, planting beds in front of the ribs
  const flat = (pts: V2[], y: number, mat: THREE.Material, name: string) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([s, z]) => new THREE.Vector2(S(s), -z)))).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i), p.getZ(i));
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; m.name = name; m.userData.noMerge = true; m.renderOrder = 2; root.add(m); return m;
  };
  flat([[-9.4, -1.2], [-9.4, -4.2], [-20, -6.5], [-24, -17], [-13.5, -30], [14, -30], [9.5, -8], [4.6, -4], [4.6, 11], [-4.6, 11], [-4.6, -1.2]], 0.028,
    materials.get('asphalt', { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 'junction'), 'gate-apron');
  flat([[4.75, 11], [4.75, -4], [9.7, -8], [11.5, -14], [15, -14], [15, 0.2], [9.3, 0.2], [9.3, 11]], 0.13, materials.get('paversGrey'), 'gate-footway');
  const [kb, kw] = paintedKerb([[S(-9.4), -1.7], [S(-9.4), -4.2], [S(-14), -5.0], [S(-20), -6.5], [S(-24.5), -10]]), [kb2, kw2] = paintedKerb([[S(4.75), 8], [S(4.75), -4], [S(9.7), -8], [S(11.5), -14]]);
  for (const g of [...kb, ...kb2]) put(g, black, 0, 0, 0); for (const g of [...kw, ...kw2]) put(g, whiteP, 0, 0, 0);

  ctx.group.add(root);
  const world = (s: number, z: number): V2 => { const v = new THREE.Vector3(S(s), 0, z).applyMatrix4(root.matrixWorld); return [v.x, v.z]; };
  for (const [s, z, r] of [[-17, 3.5, 6], [-9, 3, 6], [0, 3, 8], [7, 3, 5], [-9, -14, 11], [4, -16, 11], [-17, -11, 5], [12, -7, 5]]) ctx.reserve?.(...world(s, z), r);

  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), q = new THREE.Quaternion().setFromEuler(root.rotation);
  for (const c of solid) {
    const [x, z] = world(c.s, c.z);
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(x, c.hy, z).setRotation(q).setCollisionGroups(groups(L.WORLD, ALL)), body);
  }
  mergeByMaterial(root, new Set(glowMats));
  return {
    root, glowMats, update() {},
    palms: [world(-22, -3), world(-25, 9), world(13.5, -4), world(18, -9)], trees: [world(-23, 14), world(16, 9), world(24, -4)],
    parking: ([['keke', -15.5, -9.5, 0.5], ['keke', -18, -11, 0.5], ['keke', -20.3, -13, 0.5], ['korope', -22.8, -15.2, 0.5], ['saloon', 8.6, -13, 0.1], ['korope', -17.5, -21, 1.2], ['suv', 11.5, -22, 0.15], ['suv08', 8.4, -22.4, 0.12]] as const).map(([kind, s, z, yaw]) => { const [x, wz] = world(s, z); return { kind, x, z: wz, yaw: root.rotation.y + yaw }; }),
    lamps: [[S(-2.4), 4.9, 1], [S(2.4), 4.9, 1], [S(-3), 5.2, -9], [S(7), 5.2, -9]],
    start: [S(2.2), 0, -21], startLook: [S(-1.5), 0, 0],
  };
}
