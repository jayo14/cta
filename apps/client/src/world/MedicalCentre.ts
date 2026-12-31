import * as THREE from 'three';
import { rng } from '../core/math';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, type SiteContext } from './Site';
import { paneMaterial, roofSheet, stainedConcrete } from './Masonry';
import { raiseBlock } from './Block';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];
const box = (x0: number, x1: number, z0: number, z1: number): V2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Doctors, a heart, a cross and a wave of blue: our own drawing, in the manner of the strip painted on the annexe. */
const strip = () => new THREE.MeshStandardMaterial({ roughness: 0.8, map: canvasTex(1024, 150, (g) => {
  const r = rng(77); g.fillStyle = '#2f7fa8'; g.fillRect(0, 0, 1024, 150);
  for (let i = 0; i < 26; i++) { g.fillStyle = ['#1c4f74', '#5fb3cf', '#e9eef0', '#3f9bb8', '#123a55'][(r() * 5) | 0]; g.beginPath(); const x = r() * 1024, y = r() * 150, s = 40 + r() * 90; g.moveTo(x, y); g.bezierCurveTo(x + s, y - s * 0.7, x + s * 1.6, y + s * 0.5, x + s * 2.4, y - s * 0.2); g.bezierCurveTo(x + s * 1.6, y + s * 0.8, x + s * 0.8, y - s * 0.2, x, y + 18); g.fill(); }
  for (const x of [250, 560, 830]) { g.fillStyle = '#f3f5f4'; g.beginPath(); g.ellipse(x, 135, 42, 62, 0, Math.PI, 0); g.fill(); g.fillStyle = '#5b3826'; g.beginPath(); g.arc(x, 56, 22, 0, 7); g.fill(); g.fillStyle = '#e9eef0'; g.fillRect(x - 22, 32, 44, 14); }
  g.fillStyle = '#c8323a'; g.fillRect(396, 44, 22, 66); g.fillRect(374, 66, 66, 22); g.beginPath(); g.moveTo(700, 116); g.bezierCurveTo(640, 70, 668, 34, 700, 62); g.bezierCurveTo(732, 34, 760, 70, 700, 116); g.fill();
}) });
const board = (text: string[], bg: string, fg: string) => new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(384, 192, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 384, 192); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, 364, 172); g.fillStyle = fg; g.font = '800 46px Arial, sans-serif'; g.textAlign = 'center'; text.forEach((t, i) => g.fillText(t, 192, 112 + (i - (text.length - 1) / 2) * 56, 340)); }) });

/**
 * The Medical Centre on the Link Road, from the owner's drone video (6 to 8 s): a cream gable with white uprights under a green roof, a flat-topped porch
 * with a balcony over it, on the right a low annexe with a blue painted strip along it, a small tower, and behind them white wings with narrow windows
 * between piers. It stands on bare earth. `back` is the footprint of the long wing behind.
 */
export function buildMedicalCentre(ctx: SiteContext, pts: V2[], back: V2[] | null): Landmark {
  const { front, face, w: W, d: D } = footing(pts, [0.93, 0.37]), site = new Site(ctx, 'medical-centre', front, face), h = W / 2, plaster = (c: string, k: number) => new THREE.MeshStandardMaterial({ map: plasterTexture(c, k), roughness: 0.9 });
  const cream = plaster('#d8ccae', 211), white = plaster('#e6e7e0', 212), ice = plaster('#cfdcdc', 213), green = roofSheet('#3f9a80', 61), dull = roofSheet('#6d857a', 62), flat = new THREE.MeshStandardMaterial({ map: stainedConcrete('#8d7d6a', 214, 1.4), roughness: 0.95 }), edge = new THREE.MeshStandardMaterial({ color: 0x35796a, roughness: 0.6 }), concrete = plaster('#b3ab9a', 215);
  const win = paneMaterial({ cols: 3, rows: 3, frame: '#d9ddd6', seed: 61, open: 1 }), slit = paneMaterial({ cols: 1, rows: 5, frame: '#cfd6d2', seed: 62 }), dark = new THREE.MeshStandardMaterial({ color: 0x1a1f21, roughness: 0.6 });
  const X = 5.2, B = -24, cx = (X - h) / 2, C = (X + h) / 2, S = 3.5, H = 2 * S + 0.3, RISE = 3.3;

  // ---- the main block, its gable to the road
  raiseBlock(site, box(-h, X, B, 0), { floors: 2, storey: S, wall: cream, trim: white, base: concrete, roof: { kind: 'gable', sheet: green, rise: RISE, edge }, side: (out) => (out[1] > 0.5 ? { kind: 'windows', pane: win, w: 1.05, h: 1.45, every: 2.9, frame: white } : { kind: 'windows', pane: win, w: 1.5, h: 1.25, every: 2.6, sill: 1.5 }) });
  for (const x of [-h + 0.2, cx - 6.9, cx - 3.9, cx + 3.9, cx + 6.9, X - 0.2]) { const t = H + RISE * (1 - Math.abs(x - cx) / C) - 0.25; site.box(0.36, t, 0.3, white, x, t / 2, 0.13); }
  site.box(1.3, 1.2, 0.08, win, cx - 1.5, H + 0.9, 0.03).castShadow = false; site.box(1.3, 1.2, 0.08, win, cx + 1.5, H + 0.9, 0.03).castShadow = false;
  // the porch, a balcony on it, and a second little roof over that
  site.box(6.6, 0.4, 3.9, concrete, cx, 3.3, 1.95); site.box(6.9, 0.22, 4.1, white, cx, 3.58, 1.95); for (const x of [-2.9, 2.9]) for (const z of [0.5, 3.5]) site.box(0.42, 3.2, 0.42, cream, cx + x, 1.6, z, true);
  site.box(2.6, 2.6, 0.1, dark, cx, 1.55, 0.05); for (let i = 0; i < 4; i++) site.box(6.4 + i * 0.5, 0.14, 0.4, concrete, cx, 0.42 - i * 0.13, 3.9 + i * 0.38); site.box(6.4, 0.44, 3.8, concrete, cx, 0.22, 1.9);
  for (let i = 0; i <= 16; i++) site.box(0.09, 0.85, 0.09, white, cx - 2.6 + i * 0.325, 4.15, 1.5).castShadow = false; site.box(5.4, 0.12, 0.18, white, cx, 4.62, 1.5); for (const s of [-1, 1]) site.box(0.14, 1.0, 1.5, white, cx + s * 2.65, 4.15, 0.75); site.box(1.5, 2.1, 0.08, dark, cx, 4.8, 0.05).castShadow = false; site.box(4.6, 0.5, 1.7, white, cx, 6.35, 0.85);
  site.box(4.6, 0.62, 0.06, board(['MEDICAL CENTRE'], '#e6e7e0', '#1f3b3a'), cx, 6.35, 1.74).castShadow = false;

  // ---- the annexe: one floor, a flat stained roof inside a white rim, the painted strip along its side
  const a = raiseBlock(site, box(X, h, -13.4, -0.4), { floors: 1, storey: 3.9, wall: cream, trim: white, base: concrete, roof: { kind: 'parapet', sheet: flat, up: 0.35 }, side: () => ({ kind: 'plain' }) });
  const art = site.box(0.06, 1.35, 11.6, strip(), h + 0.05, 3.1, -6.9); art.castShadow = false; for (const z of [-3.2, -10.4]) site.box(0.08, 1.15, 1.5, win, h + 0.03, 1.55, z).castShadow = false;
  site.box(3.2, 0.3, 1.8, concrete, X + 3.6, 2.9, 0.5); for (const x of [-1.35, 1.35]) site.box(0.24, 2.8, 0.24, cream, X + 3.6 + x, 1.4, 1.15, true); site.box(1.5, 2.3, 0.08, dark, X + 3.6, 1.2, -0.34).castShadow = false; site.box(1.1, 1.0, 0.08, win, X + 7.6, 1.9, -0.34).castShadow = false; void a;

  // ---- tower and wings behind it
  raiseBlock(site, box(X - 0.1, X + 5, B - 1, -18.4), { floors: 3, storey: 3.1, wall: ice, trim: white, roof: { kind: 'gable', sheet: green, rise: 0.7, edge }, side: (out) => (out[0] > 0.5 ? { kind: 'windows', pane: slit, w: 0.8, h: 1.9, every: 2.4, sill: 0.8 } : { kind: 'plain' }) });
  const wing = (x0: number, x1: number, z0: number, z1: number, up: number, across: boolean) => raiseBlock(site, box(x0, x1, z0, z1), { floors: 1, storey: 3.6, wall: white, trim: white, base: concrete, roof: { kind: 'gable', sheet: dull, rise: up, edge, across }, side: () => ({ kind: 'windows', pane: slit, w: 0.8, h: 2.3, every: 2.0, sill: 0.7, piers: 0.35, pierWidth: 0.5 }) });
  wing(X - 6, h - 1.5, -D, B - 1.1, 1.3, false);
  if (back) { const q = back.map((p) => site.local(p)), xs = q.map((p) => p[0]), zs = q.map((p) => p[1]); wing(Math.min(...xs) + 0.5, Math.max(...xs) - 0.5, Math.min(...zs) + 0.5, Math.max(...zs) - 0.5, 2.6, false); }
  for (const [x, y] of [[-h + 2, 2.6], [cx + 5.4, 5.9]]) unit(site, x, y, 0.2, false);

  // ---- a paved edge, bare earth all round where people park, a board by the drive, a heap of gravel
  site.pave(concrete, W + 3, 0.3, 2.6, 0, 0.04); site.pave(concrete, 5, 2.6, 17, cx, 0.045); site.pave(concrete, 2.4, -26, 1, h + 1.5, 0.04);
  for (let x = -h - 4; x <= h + 26; x += 3.5) for (let z = -26; z <= 14; z += 3.5) if (x > h + 1 || z > 1) site.keepClear(x, z, 2.4);
  const heap = site.add(new THREE.ConeGeometry(1.9, 0.95, 14), concrete, h + 7, 0.42, 3.5); heap.scale.z = 0.8;
  const p = [cx + 5.6, 16] as const; site.box(2.4, 1.2, 0.08, board(['MEDICAL', 'CENTRE'], '#2f8f8a', '#ffffff'), p[0], 1.9, p[1]); for (const s of [-1, 1]) site.box(0.08, 2.4, 0.08, dark, p[0] + s * 0.95, 1.2, p[1] - 0.08);
  const w = (x: number, z: number): V2 => site.world(x, z);
  return { door: site.stand(cx, 6.6), root: site.finish([win, slit]), glowMats: [win, slit], palms: [w(cx - 5, 17), w(cx + 8.5, 17), w(h + 4, 15), w(h + 12, 14)], hedges: [], balls: [w(X + 1.2, 3.4), w(-h + 2, 3.4)], masts: [] };
}
