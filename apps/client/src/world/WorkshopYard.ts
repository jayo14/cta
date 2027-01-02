import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { Site, footing, type SiteContext } from './Site';
import { brickwork, paneMaterial, roofSheet, sheets } from './Masonry';
import type { Landmark } from './Library';

type V2 = [number, number];
const plaster = (c: string, k: number) => new THREE.MeshStandardMaterial({ map: plasterTexture(c, k), roughness: 0.9 });

/**
 * The small cream house with a teal roof between the workshops and the cream hall, and the two black water tanks on their steel tower beside it
 * (owner's drone video, 48 to 51 s). Where the tower stands was measured on the video; how high its deck is, only roughly.
 */
export function buildPumpHouse(ctx: SiteContext, pts: V2[]): Landmark {
  const { front, face, w: W, d: D } = footing(pts, [0.41, -0.91]), site = new Site(ctx, 'pump-house', front, face), h = W / 2, H = 3.1;
  const cream = plaster('#dccfa6', 271), teal = roofSheet('#6fa3a0', 121), edge = new THREE.MeshStandardMaterial({ color: 0x5f8c8a, roughness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: 0x23282a, roughness: 0.6 }), win = paneMaterial({ cols: 2, rows: 2, frame: '#cfcab8', seed: 121 });
  site.block(-h, h, 0, H, -D, 0, cream, true); site.box(0.9, 0.9, 0.06, win, 0.6, 1.9, 0.02).castShadow = false; site.box(0.9, 2.1, 0.06, dark, -h - 0.02, 1.05, -D / 2).rotation.y = Math.PI / 2;
  const v = 0.55, y = (z: number) => H + 0.15 + (-z / D) * 0.9; // one slope, rising away from the front
  site.add(sheets([[[-h - v, y(v), v], [h + v, y(v), v], [h + v, y(-D - v), -D - v], [-h - v, y(-D - v), -D - v]]]), teal); site.box(W + 2 * v, 0.2, 0.06, edge, 0, y(v) - 0.06, v); site.block(-h, h, H, H + 0.95, -D, -D + 0.15, cream);
  // ---- the tower
  const steel = new THREE.MeshStandardMaterial({ color: 0x6d7274, roughness: 0.55, metalness: 0.5 }), black = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.5 }), [tx, tz] = site.local([-461.8, 189.7]), T = 7.2, r = 1.15;
  for (const a of [-1, 1]) for (const b of [-1, 1]) site.box(0.14, T, 0.14, steel, tx + a * r, T / 2, tz + b * r, true);
  for (let k = 1; k <= 3; k++) for (const a of [-1, 1]) { site.box(2 * r, 0.1, 0.1, steel, tx, (k * T) / 3 - 0.1, tz + a * r); site.box(0.1, 0.1, 2 * r, steel, tx + a * r, (k * T) / 3 - 0.1, tz); }
  for (let k = 0; k < 3; k++) for (const a of [-1, 1]) { const long = Math.hypot(2 * r, T / 3), up = Math.atan2(T / 3, 2 * r), m = site.box(long, 0.06, 0.06, steel, tx, (k + 0.5) * (T / 3), tz + a * r), q = site.box(0.06, 0.06, long, steel, tx + a * r, (k + 0.5) * (T / 3), tz); m.rotation.z = (k % 2 ? 1 : -1) * up; q.rotation.x = (k % 2 ? 1 : -1) * up; }
  site.box(2 * r + 0.5, 0.12, 2 * r + 1.4, steel, tx, T + 0.06, tz); for (const s of [-1, 1]) { site.add(new THREE.CylinderGeometry(0.82, 0.86, 1.75, 14), black, tx, T + 1.0, tz + s * 0.9); site.add(new THREE.CylinderGeometry(0.34, 0.8, 0.3, 14), black, tx, T + 2.0, tz + s * 0.9); }
  site.keepClear(0, 1.5, 2); site.keepClear(tx, tz, 3);
  return { door: site.stand(0, 2), root: site.finish([win]), glowMats: [win], palms: [], hedges: [], masts: [] };
}

/** The open shed against the west end of the workshops: a brick wall to the waist, posts, wire between them, and one long sheet of roof. */
export function buildYardShed(ctx: SiteContext, pts: V2[]): Landmark {
  const { front, face, w: W, d: D } = footing(pts, [0.41, -0.91]), site = new Site(ctx, 'yard-shed', front, face), h = W / 2, H = 3.7;
  const brick = brickwork('#b0745a', '#b39a86', 41, 0.6), sheet = roofSheet('#c6c3b6', 131), post = plaster('#b9ab8c', 281), bar = new THREE.MeshStandardMaterial({ color: 0x4a4f50, roughness: 0.6, metalness: 0.4 }), floor = plaster('#8f887a', 282);
  site.block(-h, h, 0, 1.0, -0.2, 0, brick); site.block(-h, -h + 0.2, 0, 1.0, -D, 0, brick); site.block(h - 0.2, h, 0, 1.0, -D, 0, brick); site.block(-h, h, 0, H, -D, -D + 0.2, brick); site.solid(h, H / 2, D / 2, 0, H / 2, -D / 2); site.box(W, 0.06, D, floor, 0, 0.05, -D / 2).castShadow = false;
  const n = 4; for (let i = 0; i <= n; i++) { const x = -h + 0.1 + (i * (W - 0.2)) / n; site.box(0.2, H, 0.2, post, x, H / 2, -0.1); if (i < n) for (let k = 1; k < 6; k++) site.box(0.03, H - 1.1, 0.03, bar, x + (k * (W - 0.2)) / n / 6, 1 + (H - 1.1) / 2, -0.1).castShadow = false; } for (const y of [1.9, 2.8]) site.box(W, 0.04, 0.04, bar, 0, y, -0.1).castShadow = false;
  const v = 0.6; site.add(sheets([[[-h - v, H, v], [h + v, H, v], [h + v, H + 0.75, -D - v], [-h - v, H + 0.75, -D - v]]]), sheet); site.box(W + 2 * v, 0.16, 0.06, post, 0, H - 0.05, v);
  for (let x = -h; x <= h; x += 3) site.keepClear(x, 1.5, 1.8);
  return { door: site.stand(0, 2), root: site.finish(), glowMats: [], palms: [], hedges: [], masts: [] };
}
