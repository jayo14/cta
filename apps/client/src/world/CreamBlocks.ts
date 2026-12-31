import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, type SiteContext } from './Site';
import { paneMaterial, roofSheet, sheets } from './Masonry';
import { raiseBlock, bargeboard } from './Block';
import { rooms } from './GalleryBlock';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];
const plaster = (c: string, k: number) => new THREE.MeshStandardMaterial({ map: plasterTexture(c, k), roughness: 0.9 });
const box = (x0: number, x1: number, z0: number, z1: number): V2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/**
 * The long cream block across the alley from the workshops, from the owner's drone video (48 to 50 s): two floors of open gallery under a pale sheet roof,
 * and standing out of it a stair tower in brown plaster with darker panels, "TETF PROJECT" painted on its side (the years after it cannot be read).
 * The map has a track right along its footprint, so it stands three metres back from that edge.
 */
export function buildCreamBlock(ctx: SiteContext, pts: V2[]): Landmark {
  let a = pts[0], b = pts[1]; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > Math.hypot(b[0] - a[0], b[1] - a[1])) { a = p; b = q; } }); // its one long straight side is the one on the alley
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n: V2 = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length] as V2, [0, 0] as V2), mid: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = (c[0] - mid[0]) * n[0] + (c[1] - mid[1]) * n[1] > 0 ? -1 : 1;
  const site = new Site(ctx, 'engineering-cream', mid, [n[0] * k, n[1] * k]), h = L / 2, Z = -3, D = 11.4, S = 3.3;
  const cream = plaster('#dcc9a0', 251), trim = plaster('#b9a988', 252), tan = plaster('#b58d78', 253), brown = plaster('#8c5a47', 254), sheet = roofSheet('#c9c4b2', 101), edge = new THREE.MeshStandardMaterial({ color: 0xb9b3a2, roughness: 0.6 }), win = paneMaterial({ cols: 4, rows: 3, frame: '#d8d5c8', seed: 101, open: 1 }), slate = new THREE.MeshStandardMaterial({ color: 0x55686e, roughness: 0.6 });
  raiseBlock(site, box(-h, h, Z - D, Z), { floors: 2, storey: S, wall: cream, trim, base: trim, roof: { kind: 'gable', sheet, rise: 2.1, edge }, side: (out) => (out[1] > 0.7 ? { kind: 'gallery', rooms: rooms(51, '#c9b48c'), bay: 3.6 } : { kind: 'windows', pane: win, w: 2.0, h: 1.3, every: 3.6 }) });

  // ---- the stair tower, a third of the way along from the north end, which is where x is least
  const x0 = -9.6, x1 = -5.2, zf = -0.35, T = 8.3; site.block(x0, x1, 0, T, Z - 1.9, zf, tan, true);
  for (const y of [1.9, 5.3]) for (const s of [x0 - 0.02, x1 + 0.02]) site.box(0.08, 2.1, 1.9, brown, s, y, (Z + zf) / 2 + 0.15).castShadow = false;
  const r = (x: number, y: number, z: number): THREE.Vector3Tuple => [x, y, z], top = [r(x0 - 0.3, T + 0.1, zf + 0.35), r(x1 + 0.3, T + 0.1, zf + 0.35), r(x1 + 0.3, T + 1.0, Z - 2.1), r(x0 - 0.3, T + 1.0, Z - 2.1)] as [THREE.Vector3Tuple, THREE.Vector3Tuple, THREE.Vector3Tuple, THREE.Vector3Tuple]; site.add(sheets([top]), slate); bargeboard(site, slate, top[0], top[1], 0.22); bargeboard(site, slate, top[0], top[3], 0.22); bargeboard(site, slate, top[1], top[2], 0.22); site.block(x0, x1, T, T + 0.75, Z - 1.9, Z - 1.7, tan);
  const words = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.8, map: canvasTex(384, 128, (g) => { g.clearRect(0, 0, 384, 128); g.fillStyle = '#f0eee6'; g.font = '800 54px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('TETF PROJECT', 192, 82, 370); }) }); site.add(new THREE.PlaneGeometry(3.5, 1.17), words, (x0 + x1) / 2, 2.5, zf + 0.03).castShadow = false;
  for (let x = -h; x <= h; x += 4) site.keepClear(x, -0.5, 2.2);
  return { door: site.stand(3.6, Z + 1.7), root: site.finish([win]), glowMats: [win], palms: [], hedges: [], masts: [] };
}

/**
 * The cream hall across the road from the workshops, from the same part of the video: a plain long roof, and its long sides cut into broad cream piers with
 * pinkish panels between them, each with one small dark window and a slit under the eave; two floors of windows and air conditioners on the short end.
 */
export function buildCreamHall(ctx: SiteContext, pts: V2[]): Landmark {
  const { front, face, w: W, d: D } = footing(pts, [0.41, -0.91]), site = new Site(ctx, 'cream-hall', front, face), h = W / 2, H = 6.5;
  const cream = plaster('#e0cb9a', 261), pink = plaster('#bf957b', 262), trim = plaster('#b9ab8c', 263), sheet = roofSheet('#cdc5ae', 111), edge = new THREE.MeshStandardMaterial({ color: 0x9fb4b8, roughness: 0.6 }), win = paneMaterial({ cols: 3, rows: 3, frame: '#d8d5c8', seed: 111 }), dark = new THREE.MeshStandardMaterial({ color: 0x1d2225, roughness: 0.5 });
  raiseBlock(site, box(-h, h, -D, 0), { floors: 2, storey: 3.1, wall: cream, trim, base: trim, roof: { kind: 'gable', sheet, rise: 2.3, edge }, side: (out) => (Math.abs(out[1]) > 0.7 ? { kind: 'plain' } : { kind: 'windows', pane: win, w: 1.7, h: 1.35, every: 3.5 }) });
  const n = 8, s = (W - 1) / n; for (const [z, o] of [[0, 1], [-D, -1]] as const) for (let i = 0; i < n; i++) { const x = -h + 0.5 + (i + 0.5) * s, last = i === n - 1; // the last bay has no panel, only two small windows one above the other
    if (!last) site.box(s * 0.46, H - 0.6, 0.06, pink, x, (H - 0.6) / 2 + 0.3, z + o * 0.01).castShadow = false; site.box(s * (last ? 0.98 : 0.52), H, 0.34, cream, x + (last ? 0 : s / 2), H / 2, z + o * 0.12);
    const f = z + o * (last ? 0.3 : 0.05); for (const y of last ? [2.0, 4.6] : [2.9]) site.box(last ? 0.95 : 1.35, 0.85, 0.06, dark, x, y, f).castShadow = false; if (!last) site.box(1.5, 0.35, 0.06, dark, x, H - 0.75, f).castShadow = false; }
  site.box(2.2, 2.5, 0.12, dark, -h + 0.5 + 1.5 * s, 1.3, 0.06).castShadow = false; site.box(3.0, 0.16, 1.4, trim, -h + 0.5 + 1.5 * s, 2.75, 0.7); for (const [y, z] of [[2.6, -3], [5.6, -6.5], [2.6, -10]]) unit(site, h + 0.2, y, z, true);
  for (let x = -h; x <= h; x += 4) site.keepClear(x, 2, 2.4);
  return { door: site.stand(-h + 0.5 + 1.5 * s, 2.4), root: site.finish([win]), glowMats: [win], palms: [], hedges: [], masts: [] };
}
