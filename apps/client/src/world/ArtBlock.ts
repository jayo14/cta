import * as THREE from 'three';
import { rng } from '../core/math';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, metric, type SiteContext } from './Site';
import { brickwork, roofSheet, sheets } from './Masonry';
import type { Landmark } from './Library';

type V2 = [number, number];
const NORTH: V2 = [0.39, -0.92];

/** A tall relief in pale green and grey, people and tools folded into each other. Our own drawing, in the manner of the one on the tower. */
function relief(w: number, h: number, seed: number, tones: string[]) {
  const map = canvasTex(w, h, (g) => { const r = rng(seed); g.fillStyle = tones[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, s = (0.08 + r() * 0.2) * w; g.fillStyle = tones[1 + ((r() * (tones.length - 1)) | 0)]; g.beginPath(); const k = r(); if (k < 0.4) g.arc(x, y, s * 0.7, r() * 6, r() * 6 + 3); else if (k < 0.75) { g.moveTo(x, y - s * 1.6); g.quadraticCurveTo(x + s, y, x + s * 0.3, y + s * 1.7); g.quadraticCurveTo(x - s * 0.4, y + s * 0.2, x, y - s * 1.6); } else { g.moveTo(x - s, y); g.lineTo(x + s * 0.8, y - s * 0.5); g.lineTo(x + s * 0.4, y + s * 0.9); } g.fill(); g.strokeStyle = 'rgba(30,48,46,0.55)'; g.lineWidth = w / 120; g.stroke(); }
    g.strokeStyle = 'rgba(40,52,50,0.8)'; g.lineWidth = w / 50; g.strokeRect(0, 0, w, h); });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
}

/**
 * The Art and Industrial Design block, from the owner's drone video (25 to 34 s): a three-floor brick tower with a tall pale mural on its north side and four
 * reliefs along the east one, an open stair at its south end, the department's gable beside it with its name in an arch, small white pyramids over the brick
 * lanterns, and a lawn full of students' statues. `tower` and `hall` are the two footprints; the hall itself is an ordinary building of the brick quarter.
 */
export function buildArtBlock(ctx: SiteContext, tower: V2[], hall: V2[], lanterns: V2[]): Landmark {
  const { front, face, w: W, d: D } = footing(tower, NORTH), site = new Site(ctx, 'art-block', front, face), h = W / 2, TOP = 11.2, LOW = 9.7, at = (z: number) => TOP + ((LOW - TOP) * -z) / D;
  const brick = brickwork('#aa6e55', '#b09682', 51, 0.7), pale = new THREE.MeshStandardMaterial({ map: plasterTexture('#d3c19c', 201), roughness: 0.9 }), concrete = new THREE.MeshStandardMaterial({ map: plasterTexture('#b9b2a4', 202), roughness: 0.92 }), dark = new THREE.MeshStandardMaterial({ color: 0x171c1f, roughness: 0.35, metalness: 0.25 }), iron = new THREE.MeshStandardMaterial({ color: 0x33393c, roughness: 0.6, metalness: 0.4 }), white = new THREE.MeshStandardMaterial({ map: plasterTexture('#e9e8e0', 203), roughness: 0.8 });
  const STAIR = 3.9, zs = -D + STAIR; // the south end is open: slabs, a stair, a pier

  // ---- walls under one sloping roof
  const wall = (z0: number, z1: number, x: number) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(z0 - z1, 0); s.lineTo(z0 - z1, at(z1)); s.lineTo(0, at(z0)); s.closePath(); const m = site.add(metric(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false })), brick, x, 0, z0); m.rotation.y = Math.PI / 2; };
  wall(0, zs, -h); wall(0, -D, h - 0.3); site.block(-h, h, 0, TOP, -0.3, 0, brick); site.block(-h, h, 0, at(zs) - 0.05, zs, zs + 0.3, brick); site.solid(h, LOW / 2, (D - STAIR) / 2, 0, LOW / 2, -(D - STAIR) / 2); site.solid(0.15, LOW / 2, D / 2, h - 0.15, LOW / 2, -D / 2);
  for (const y of [3.2, 6.45]) site.block(-h - 0.04, h + 0.04, y, y + 0.16, zs, 0.04, pale);

  // ---- north: the mural and a notice
  site.box(5.4, 7.0, 0.1, relief(600, 780, 5, ['#8ea99b', '#a9c0b0', '#6f8d82', '#c3cfc0', '#5d766d', '#b7c7b4']), 0.35, 6.9, 0.06); site.box(5.7, 0.14, 0.2, pale, 0.35, 10.45, 0.08); site.box(2.0, 1.5, 0.06, notice('SCULPTURE GARDEN'), 1.6, 1.9, 0.05).castShadow = false;
  // ---- east: windows below and above, four reliefs between them
  const window = (z: number, y: number, w: number, hh: number) => { site.box(0.08, hh, w, dark, -h - 0.01, y, z).castShadow = false; for (let i = 1; i < 6; i++) site.box(0.04, hh, 0.035, iron, -h - 0.06, y, z - w / 2 + (i * w) / 6).castShadow = false; for (let i = 1; i < 4; i++) site.box(0.04, 0.035, w, iron, -h - 0.06, y - hh / 2 + (i * hh) / 4, z).castShadow = false; };
  for (const z of [-2.9, -5.5]) { window(z, 1.75, 2.35, 1.9); window(z, 8.35, 2.35, 1.8); } site.box(0.16, 0.26, 5.6, pale, -h - 0.04, 9.4, -4.2); site.box(0.16, 0.2, 5.4, pale, -h - 0.04, 2.8, -4.2);
  ['#2a2e30,#4b5154,#17191b', '#9aa2a4,#c9cfce,#6f777a', '#232628,#3e4447,#121415', '#a3aaab,#d3d7d5,#767d80'].forEach((t, i) => { const m = site.box(1.65, 1.7, 0.08, relief(200, 206, 60 + i, t.split(',')), -h - 0.05, 5.2, -1.4 - i * 1.78); m.rotation.y = -Math.PI / 2; });
  // ---- west: small windows
  for (const y of [1.9, 5.0, 8.2]) for (const z of [-3.2, -8.0]) site.box(0.08, 1.3, 1.7, dark, h + 0.01, y, z).castShadow = false;
  // ---- south: the open stair
  for (const y of [3.2, 6.45]) { site.block(-h, h - 0.3, y - 0.2, y, -D, zs, concrete); site.block(-h, -h + 0.14, y, y + 1.0, -D + 0.3, zs, y > 5 ? white : concrete); site.block(-h, h - 0.3, y, y + 1.0, -D, -D + 0.14, concrete); }
  site.block(-h, -h + 0.45, 0, at(-D) - 0.05, -D, -D + 0.45, brick, true); for (let f = 0; f < 2; f++) for (let i = 0; i < 10; i++) site.box(1.5, 0.16, 0.32, concrete, f ? 1.9 : 0.2, f * 3.25 + (i + 0.5) * 0.32, zs - 0.4 - (f ? 9 - i : i) * 0.3);
  site.box(0.06, 0.9, 2.6, notice('ART & INDUSTRIAL DESIGN'), -h - 0.04, 3.85, zs - 1.9).castShadow = false; site.box(0.05, 0.9, 3.2, relief(400, 120, 9, ['#e9e8e0', '#17191b', '#3a3e40', '#c9c9c2']), -h - 0.03, 6.95, zs - 1.9).castShadow = false;
  const o = 0.5; site.add(sheets([[[-h - o, TOP + 0.12, o], [h + o, TOP + 0.12, o], [h + o, LOW - 0.02, -D - o], [-h - o, LOW - 0.02, -D - o]]]), roofSheet('#c9bc9c', 51)); for (const x of [-h - o, h + o]) { const m = site.box(0.1, 0.28, Math.hypot(D + 2 * o, TOP - LOW), pale, x, (TOP + LOW) / 2, -D / 2); m.rotation.x = -Math.atan2(TOP - LOW, D + 2 * o); } site.box(W + 2 * o, 0.28, 0.1, pale, 0, TOP + 0.02, o);

  // ---- the department's gable, with its name in an arch
  const H = footing(hall, NORTH), p = site.local(H.front), sign = site.add(new THREE.PlaneGeometry(6.4, 3.0), arch(), p[0], 6.35, p[1] + 0.06); sign.castShadow = false;
  site.box(1.7, 2.5, 0.1, dark, p[0] + 1.6, 1.25, p[1] + 0.03); site.box(2.1, 0.22, 0.4, pale, p[0] + 1.6, 2.6, p[1] + 0.1);
  for (const l of lanterns) { const q = site.local(l), y = 7.2; site.block(q[0] - 1.7, q[0] + 1.7, y, y + 3.1, q[1] - 1.7, q[1] + 1.7, brick); for (const s of [-1, 1]) site.box(2.2, 0.8, 0.06, dark, q[0], y + 2.4, q[1] + s * 1.71).castShadow = false; const c = site.add(new THREE.ConeGeometry(2.75, 1.5, 4, 1, false, Math.PI / 4), white, q[0], y + 3.85, q[1]); c.castShadow = true; }

  // ---- the statue lawn: north and east of the tower, wherever nothing else stands
  const r = rng(515), bronze = new THREE.MeshStandardMaterial({ color: 0x4a4c47, roughness: 0.5, metalness: 0.45 }), green = new THREE.MeshStandardMaterial({ color: 0x5f8f7d, roughness: 0.6, metalness: 0.35 }), clay = new THREE.MeshStandardMaterial({ color: 0x7d4a38, roughness: 0.9 });
  const spots: V2[] = [[-9, -3], [-12, 3], [-8, 8], [-3, 7], [3, 5.5], [8, 8], [-15, -8], [-18, -2], [-14, 11], [-6, 14], [1, 13], [7, 15], [13, 11], [-20, 6], [-11, 18], [-2, 20], [6, 22], [-17, 16], [-22, -9], [13, 19]];
  spots.forEach(([x, z], i) => { const w = site.world(x, z); if (ctx.isBuilding?.(...w) || ctx.isRoad?.(...w)) return; statue(site, x + r() * 1.2, z + r() * 1.2, i, r() * 6.28, i % 7 === 3 ? green : i % 5 === 4 ? clay : bronze, i % 3 ? concrete : brick); site.keepClear(x, z, 2.2, true); });
  for (let x = -24; x <= 14; x += 4) for (let z = -10; z <= 22; z += 4) site.keepClear(x, z, 2.4, true);
  const w = (x: number, z: number) => site.world(x, z), turn = site.root.rotation.y, hedges: Landmark['hedges'] = [[-7, 1.5], [-9, 1.5], [7.5, 2.5], [9.5, 2.5], [11.5, 2.5]].map(([x, z]) => { const q = w(x, z); return [q[0], q[1], turn]; });
  return { door: site.stand(-h - 3.5, zs - 1.9), root: site.finish(), glowMats: [], palms: [w(p[0] - 1.8, p[1] + 3), w(p[0] + 4.4, p[1] + 3.2)], hedges, masts: [], pines: [w(-28, 14), w(-32, 9), w(-30, 20), w(-34, 16), w(-27, 26), w(-36, 24)] };
}

const notices = new Map<string, THREE.MeshStandardMaterial>();
function notice(text: string) { let m = notices.get(text); if (!m) notices.set(text, (m = new THREE.MeshStandardMaterial({ roughness: 0.7, map: canvasTex(256, 160, (g) => { g.fillStyle = '#eef0ec'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#1f2a2c'; g.font = '800 34px Arial, sans-serif'; g.textAlign = 'center'; const w = text.split(' '), L: string[] = []; for (const t of w) { if (L.length && (L[L.length - 1] + ' ' + t).length < 13) L[L.length - 1] += ' ' + t; else L.push(t); } L.forEach((t, i) => g.fillText(t, 128, 88 + (i - (L.length - 1) / 2) * 40, 236)); }) }))); return m; }
let named: THREE.MeshStandardMaterial | null = null;
const arch = () => (named ??= new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.6, map: canvasTex(768, 360, (g) => {
  g.clearRect(0, 0, 768, 360); g.fillStyle = '#efe9d6'; g.textAlign = 'center'; g.font = '800 62px Georgia, serif'; const s = 'ARTS DESIGN', R = 420; [...s].forEach((c, i) => { const a = (i - (s.length - 1) / 2) * 0.118; g.save(); g.translate(384 + Math.sin(a) * R, 520 - Math.cos(a) * R); g.rotate(a); g.fillText(c, 0, 0); g.restore(); }); g.font = '800 50px Georgia, serif'; g.fillText('DEPARTMENT', 384, 230);
}) }));

/** A student's figure on a block: somebody throwing, dancing, drumming, carrying, sitting; or a shape with a hole in it. */
export function statue(site: Site, x: number, z: number, pose: number, turn: number, m: THREE.Material, base: THREE.Material) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn; site.root.add(g); const B = 0.55, V = (a: number[]) => new THREE.Vector3(a[0], a[1] + B, a[2]);
  site.add(new THREE.BoxGeometry(1.0, B, 1.0), base, 0, B / 2, 0, g); site.solid(0.5, 0.9, 0.5, x, 0.9, z);
  const limb = (a: number[], b: number[], r0: number, r1: number) => { const p = V(a), q = V(b), o = site.add(new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), 7), m, 0, 0, 0, g); o.position.copy(p).add(q).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); site.add(new THREE.SphereGeometry(r1, 7, 5), m, b[0], b[1] + B, b[2], g); };
  const body = (hip: number[], neck: number[], w = 0.17) => { limb(hip, neck, w * 0.85, w); site.add(new THREE.SphereGeometry(0.135, 9, 7), m, neck[0] * 1.04, neck[1] + B + 0.2, neck[2] * 1.04, g); };
  if (pose % 6 === 0) { body([0, 0.95, 0], [0.16, 1.5, 0]); limb([0, 0.9, 0], [0.5, 0.5, 0.05], 0.1, 0.08); limb([0.5, 0.5, 0.05], [0.45, 0.02, 0], 0.08, 0.06); limb([0, 0.9, 0], [-0.4, 0.5, 0], 0.1, 0.08); limb([-0.4, 0.5, 0], [-0.72, 0.02, 0], 0.08, 0.06); limb([0.16, 1.45, 0.12], [0.85, 1.42, 0.1], 0.07, 0.05); limb([0.12, 1.45, -0.12], [-0.4, 1.62, -0.2], 0.07, 0.06); limb([-0.4, 1.62, -0.2], [-0.35, 1.95, -0.25], 0.06, 0.05); }
  else if (pose % 6 === 1) { body([0, 1.0, 0], [0, 1.52, 0]); site.add(new THREE.CylinderGeometry(0.17, 0.36, 1.0, 10), m, 0, B + 0.5, 0, g); limb([0.16, 1.46, 0], [0.42, 1.75, 0.1], 0.06, 0.05); limb([0.42, 1.75, 0.1], [0.18, 1.98, 0.02], 0.05, 0.045); limb([-0.16, 1.46, 0], [-0.4, 1.12, 0.12], 0.06, 0.05); site.add(new THREE.SphereGeometry(0.22, 9, 7), m, 0.04, B + 2.05, 0, g); }
  else if (pose % 6 === 2) { body([0, 0.52, -0.1], [0.04, 1.06, 0]); for (const s of [-1, 1]) { limb([s * 0.1, 0.5, -0.05], [s * 0.3, 0.55, 0.42], 0.1, 0.08); limb([s * 0.3, 0.55, 0.42], [s * 0.26, 0.04, 0.46], 0.08, 0.06); limb([s * 0.17, 1.0, 0], [s * 0.2, 0.86, 0.4], 0.06, 0.05); } site.add(new THREE.CylinderGeometry(0.19, 0.14, 0.62, 10), m, 0, B + 0.52, 0.5, g); site.add(new THREE.BoxGeometry(0.4, 0.45, 0.36), m, 0, B + 0.24, -0.12, g); }
  else if (pose % 6 === 3) { body([0, 0.95, 0], [0, 1.5, 0]); for (const s of [-1, 1]) { limb([s * 0.08, 0.95, 0], [s * 0.13, 0.02, s * 0.1], 0.1, 0.07); limb([s * 0.17, 1.45, 0], [s * 0.42, 1.72, 0.05], 0.065, 0.055); limb([s * 0.42, 1.72, 0.05], [s * 0.16, 2.02, 0.05], 0.055, 0.045); } site.add(new THREE.CylinderGeometry(0.3, 0.2, 0.26, 10), m, 0, B + 2.1, 0.02, g); }
  else if (pose % 6 === 4) { site.add(new THREE.TorusGeometry(0.48, 0.15, 8, 18), m, 0, B + 0.72, 0, g); const t = site.add(new THREE.TorusGeometry(0.27, 0.1, 7, 14), m, 0.16, B + 1.35, 0.02, g); t.rotation.y = 0.9; }
  else { limb([0, 0, 0], [0.1, 0.8, 0], 0.26, 0.17); limb([0.1, 0.8, 0], [-0.06, 1.35, 0.06], 0.17, 0.09); limb([-0.06, 1.35, 0.06], [0.2, 1.62, 0.06], 0.09, 0.06); limb([0, 0.45, 0], [0.5, 0.95, -0.1], 0.12, 0.04); limb([0, 0.45, 0], [-0.5, 0.88, 0.1], 0.12, 0.04); }
}
