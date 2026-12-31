import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { materials } from '../render/MaterialLibrary';
import { Site, canvasTex, footing, latticeMast, type SiteContext } from './Site';
import { brickwork, paneMaterial, roofSheet, sheets } from './Masonry';
import type { Landmark } from './Library';

type V2 = [number, number];

/**
 * The ICT Centre, from the owner's drone video (50 to 56 s, seen square on from the road): two floors, red tiles below and cream above,
 * a red parapet with two white lines, a strip of glass up either side of the front, a barred window with a red panel under it over a white
 * porch on two round-shouldered posts, a taller block for the stairs and tanks at the back with a dish on it, a car park under white
 * sails on the left, and a planted island between the door and the road. Sizes are scaled from the footprint, 15.4 m across.
 */
export function buildIct(ctx: SiteContext, pts: V2[], road: V2): Landmark {
  const { front, face, w: W, d: D } = footing(pts, road), site = new Site(ctx, 'ict-centre', front, face), h = W / 2, H = 7.4, RED = 3.1;
  const cream = new THREE.MeshStandardMaterial({ map: plasterTexture('#e9dfc6', 161), roughness: 0.88 }), white = new THREE.MeshStandardMaterial({ map: plasterTexture('#eeece2', 162), roughness: 0.82 });
  const red = brickwork('#8c5340', '#86604f', 16, 0.8), top = brickwork('#75453a', '#724c42', 17, 1), dark = new THREE.MeshStandardMaterial({ color: 0x20262a, roughness: 0.35, metalness: 0.2 }), steel = new THREE.MeshStandardMaterial({ color: 0xc9cdcb, roughness: 0.5, metalness: 0.5 }), shade = new THREE.MeshStandardMaterial({ color: 0x9a8b74, roughness: 0.7 });
  const strip = paneMaterial({ cols: 3, rows: 12, frame: '#eef0ea', seed: 5, open: 3 }), wide = paneMaterial({ cols: 9, rows: 4, frame: '#e4e6e0', seed: 6 }), small = paneMaterial({ cols: 4, rows: 3, frame: '#e6e7e1', seed: 7, open: 2 });

  // ---- the front, put together round its openings: strips of glass at 4.7 m either side, the barred window and the door in the middle
  const T = 0.32, piece = (x0: number, x1: number, y0: number, y1: number, m: THREE.Material, out = 0) => site.block(x0, x1, y0, y1, -T, out, m);
  for (const s of [-1, 1]) {
    const lo = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    for (const [y0, y1, m, o] of [[0, RED, red, 0.05], [RED, H, cream, 0]] as const) { piece(...lo(5.3, h), y0, y1, m, o); piece(...lo(y0 ? 2.25 : 1.15, 4.1), y0, y1, m, o); }
    piece(...lo(4.1, 5.3), 0, 0.85, red, 0.05); piece(...lo(4.1, 5.3), 6.35, H, cream);
    site.box(1.2, 5.5, 0.06, strip, s * 4.7, 3.6, -0.16).castShadow = false; site.box(1.4, 0.1, 0.24, white, s * 4.7, 0.86, 0.08);
  }
  piece(-1.15, 1.15, 2.75, RED, red, 0.05); piece(-2.25, 2.25, RED, 4.3, red, 0.1); piece(-2.25, 2.25, 6.1, H, cream);
  site.box(4.5, 1.8, 0.06, wide, 0, 5.2, -0.16).castShadow = false;
  for (let i = 0; i <= 14; i++) site.box(0.035, 1.8, 0.035, steel, -2.2 + i * (4.4 / 14), 5.2, 0.04).castShadow = false; for (const y of [4.6, 5.2, 5.8]) site.box(4.5, 0.035, 0.03, steel, 0, y, 0.05).castShadow = false; // burglar bars
  const hood = site.box(5.4, 0.07, 1.0, shade, 0, 6.32, 0.45); hood.rotation.x = 0.28;
  site.block(-1.15, 1.15, 0.3, 2.75, -0.5, -0.4, dark); // the door, open into a dark hall, papers stuck up beside it
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTex(128, 96, (g) => { g.fillStyle = '#cfcab8'; g.fillRect(0, 0, 128, 96); for (let i = 0; i < 12; i++) { g.fillStyle = ['#fff', '#f4efd6', '#dfe8f0'][i % 3]; g.fillRect(5 + (i % 4) * 31, 5 + Math.floor(i / 4) * 30, 24, 26); g.fillStyle = '#667'; for (let k = 0; k < 4; k++) g.fillRect(8 + (i % 4) * 31, 10 + Math.floor(i / 4) * 30 + k * 5, 17, 1.5); } }) });
  site.box(1.5, 1.1, 0.03, paper, 2.0, 1.6, 0.07).castShadow = false;

  // ---- porch
  site.box(7.2, 0.4, 3.3, white, 0, 3.12, 1.7); for (const s of [-1, 1]) { site.box(0.42, 2.9, 0.42, cream, s * 1.75, 1.45, 2.7, true); }
  for (let i = 0; i < 2; i++) site.box(5.4 + i * 0.7, 0.15, 2.9 + i * 0.6, white, 0, 0.225 - i * 0.15, 1.5 + i * 0.3); site.solid(2.7, 0.15, 1.45, 0, 0.15, 1.5);

  // ---- body, sides and back
  site.block(-h, h, 0, H, -D, -0.5, cream, true); site.block(-h - 0.05, -h, 0, RED, -D + 6.4, -0.3, red); site.solid(h, H / 2, 0.25, 0, H / 2, -0.25);
  const bays = 5, step = (D - 7) / bays;
  for (const s of [-1, 1]) for (let i = 0; i <= bays; i++) {
    const z = -0.4 - i * step; site.block(s > 0 ? h : -h - 0.2, s > 0 ? h + 0.2 : -h, 0, H, z - 0.2, z + 0.2, cream); if (i === bays) continue;
    for (const y of [1.95, 5.25]) { const p = site.box(0.06, 1.55, 1.9, small, s * (h + 0.06), y, z - step / 2); p.castShadow = false; site.box(0.3, 0.09, 2.2, white, s * (h + 0.1), y + 0.85, z - step / 2); }
    if (i % 2 === 0) unit(site, s * (h + 0.32), 3.75, z - step / 2, true);
  }
  unit(site, 3.6, 1.05, 0.28, false);

  // ---- parapet: red with two white lines round the front, plain along the sides; a low brown roof behind it
  const P = 9.25; site.block(-h - 0.3, h + 0.3, H - 0.15, P, -0.55, 0.3, top); for (const s of [-1, 1]) { site.block(s > 0 ? h - 0.05 : -h - 0.3, s > 0 ? h + 0.3 : -h + 0.05, H - 0.15, P, -5.2, -0.55, top); site.block(s > 0 ? h - 0.2 : -h - 0.1, s > 0 ? h + 0.1 : -h + 0.2, H, 8.35, -D + 6.4, -5.2, cream); }
  for (const y of [8.0, 8.62]) { site.box(W + 0.66, 0.07, 0.05, white, 0, y, 0.32).castShadow = false; for (const s of [-1, 1]) site.box(0.05, 0.07, 5.5, white, s * (h + 0.32), y, -2.45).castShadow = false; }
  site.box(W + 0.7, 0.12, 0.95, white, 0, P + 0.05, -0.12);
  site.add(sheets([[[-h + 0.1, 7.5, -0.6], [-h + 0.1, 7.5, -D + 6.4], [0, 8.35, -D + 6.4], [0, 8.35, -0.6]], [[h - 0.1, 7.5, -D + 6.4], [h - 0.1, 7.5, -0.6], [0, 8.35, -0.6], [0, 8.35, -D + 6.4]]]), roofSheet('#8b7768', 16));

  // ---- the taller block behind: stairs, tanks, and a dish
  const B = 10.9; site.block(-h, h, H, B, -D, -D + 6.4, cream, true); site.box(W + 0.4, 0.22, 6.8, white, 0, B + 0.1, -D + 3.2); for (const x of [-4, 0, 4]) site.box(1.5, 1.1, 0.06, small, x, 9.3, -D + 6.44).castShadow = false;
  const tank = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.6 }); for (const x of [-5.2, -3.4]) site.add(new THREE.CylinderGeometry(0.72, 0.76, 1.6, 14), tank, x, B + 1.0, -D + 2.6);
  const dish = site.add(new THREE.SphereGeometry(1.15, 18, 8, 0, Math.PI * 2, 0, 0.95), new THREE.MeshStandardMaterial({ color: 0xe8eae8, roughness: 0.5, side: THREE.DoubleSide }), 3.6, B + 1.5, -D + 3.2); dish.rotation.set(-0.9, 0.5, 0); site.add(new THREE.CylinderGeometry(0.06, 0.08, 1.4, 8), steel, 3.6, B + 0.7, -D + 3.2);

  // ---- the tall mast stands clear behind the left corner
  const mast = latticeMast(32, () => steel); mast.position.set(-h + 1.2, 0, -D - 4.2); site.root.add(mast); site.solid(1.2, 8, 1.2, -h + 1.2, 8, -D - 4.2);

  // ---- outside: concrete up to the road, a kerbed island with the round trees, sails over the cars
  const slab = materials.get('paint', { color: 0xbfb5a2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'ict'); site.pave(slab, 23, 0, 17.4, -1.6); site.pave(slab, 8.4, -14, 0, -h - 4.4);
  const cx = -3.4, cz = 12.4, rx = 5.3, rz = 2.5, kerb = [new THREE.MeshStandardMaterial({ color: 0xe9e8e2, roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.8 })], N = 26, edge = (k: number): V2 => { const a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [cx + rx * Math.sign(c) * Math.abs(c) ** 0.8, cz + rz * Math.sign(s) * Math.abs(s) ** 0.8]; };
  for (let k = 0; k < N; k++) { const a = edge(k), b = edge(k + 1), m = site.box(Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.03, 0.2, 0.18, kerb[k % 2], (a[0] + b[0]) / 2, 0.1, (a[1] + b[1]) / 2); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); }
  const bed = new THREE.Shape(); for (let k = 0; k <= N; k++) { const [x, z] = edge(k); if (k) bed.lineTo(x, -z); else bed.moveTo(x, -z); } site.add(metric2(new THREE.ShapeGeometry(bed).rotateX(-Math.PI / 2)), new THREE.MeshStandardMaterial({ map: plasterTexture('#6f8f35', 163), roughness: 1 }), 0, 0.13, 0).castShadow = false; site.solid(rx * 0.8, 0.2, rz * 0.6, cx, 0.2, cz);
  for (let i = 0; i < 3; i++) { // white sails over the car park
    const x = -h - 4.4, z = -2.2 - i * 4.6, y = 2.7, g = new THREE.BufferGeometry(), c = [x, y + 1.0, z], q = [[x - 3.1, y, z - 2.2], [x + 3.1, y, z - 2.2], [x + 3.1, y, z + 2.2], [x - 3.1, y, z + 2.2]], v: number[] = []; for (let k = 0; k < 4; k++) v.push(...q[(k + 1) % 4], ...q[k], ...c); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2)); g.computeVertexNormals(); site.add(g, sail());
    for (const p of [q[0], q[1]]) site.box(0.1, y, 0.1, steel, p[0], y / 2, p[2], true);
  }
  const at = (x: number, z: number) => site.world(x, z), hedges: Landmark['hedges'] = [], turn = site.root.rotation.y; for (let z = 3; z <= 17; z += 2) { const w = at(h + 2.6, z); hedges.push([w[0], w[1], turn + Math.PI / 2]); } for (const [x, z] of [[-4.6, 12.2], [-1.6, 12.8]]) { const w = at(x, z); hedges.push([w[0], w[1], turn + 0.5]); }
  return { door: site.stand(0.6, 5.2), root: site.finish([strip, wide, small]), glowMats: [strip, wide, small], palms: [], hedges, masts: [at(h + 5.2, 10.5), at(h + 8.6, 11.5)], balls: [at(-7.9, 12.4), at(1.2, 12.6)] };
}
let cloth: THREE.MeshStandardMaterial | null = null; const sail = () => (cloth ??= new THREE.MeshStandardMaterial({ color: 0xe6e8e4, roughness: 0.8, side: THREE.DoubleSide }));
function metric2(g: THREE.BufferGeometry) { const p = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3, p.getZ(i) / 3); return g; }

/** The outside half of an air conditioner; `side`: on a side wall. */
export function unit(site: Site, x: number, y: number, z: number, side: boolean) {
  const g = new THREE.Group(); g.position.set(x, y, z); if (side) g.rotation.y = Math.PI / 2 * Math.sign(x); site.root.add(g); const box = (AC.box ??= new THREE.MeshStandardMaterial({ color: 0xe4e4dd, roughness: 0.6 })), fan = (AC.fan ??= new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.6 }));
  site.add(new THREE.BoxGeometry(0.85, 0.6, 0.32), box, 0, 0, 0, g); site.add(new THREE.CircleGeometry(0.23, 16), fan, -0.14, 0, 0.17, g).castShadow = false;
}
const AC: { box?: THREE.MeshStandardMaterial; fan?: THREE.MeshStandardMaterial } = {};
