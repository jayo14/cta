import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, type SiteContext } from './Site';
import { paneMaterial, roofSheet, sheets } from './Masonry';
import { raiseBlock } from './Block';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];

/** A round device of our own: a sun of short strokes round a dark ring. It stands where the real building has its owner's emblem. */
const roundel = () => new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.4, roughness: 0.7, map: canvasTex(256, 256, (g) => {
  g.clearRect(0, 0, 256, 256); g.translate(128, 128); g.fillStyle = '#2a2f33'; for (let i = 0; i < 20; i++) { g.save(); g.rotate((i * Math.PI) / 10); g.beginPath(); g.moveTo(-11, -88); g.lineTo(0, -122); g.lineTo(11, -88); g.fill(); g.restore(); }
  g.beginPath(); g.arc(0, 0, 90, 0, 7); g.fill(); g.fillStyle = '#e9e6da'; g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill(); g.fillStyle = '#2a2f33'; for (let i = 0; i < 6; i++) { g.save(); g.rotate((i * Math.PI) / 3); g.beginPath(); g.ellipse(0, -36, 12, 26, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#7a4a3a'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
}) });

/**
 * The PTDF building beside the ICT Centre, home of the Huawei ICT Lab since 2025, from the owner's drone video (52 to 56 s): one tall floor of cream wall behind a parapet, a long strip window,
 * a dull purple frame round a cream panel with a round device on it, and the way in beside that under a purple beam. `shade`: where the cars stand
 * under four pale sails.
 */
export function buildPtdf(ctx: SiteContext, pts: V2[], shade: V2[] | null): Landmark {
  const { front, face, w: W, d: D } = footing(pts, [0.59, 0.81]), site = new Site(ctx, 'ptdf', front, face), h = W / 2, plaster = (c: string, k: number) => new THREE.MeshStandardMaterial({ map: plasterTexture(c, k), roughness: 0.9 });
  const cream = plaster('#d6c49a', 221), plum = plaster('#6b4a56', 222), pale = plaster('#e4d8b6', 223), slab = plaster('#aaa396', 224), roof = roofSheet('#a89c86', 71), win = paneMaterial({ cols: 5, rows: 2, frame: '#e8eae4', seed: 71 }), small = paneMaterial({ cols: 3, rows: 2, frame: '#e8eae4', seed: 72 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.5 }), steel = new THREE.MeshStandardMaterial({ color: 0xb9bdbd, roughness: 0.5, metalness: 0.4 });
  const H = 4.9, plan: V2[] = [[-h, -D], [h, -D], [h, -1.4], [3.2, -1.4], [3.2, 0], [-h, 0]]; // the way in stands back a little
  raiseBlock(site, plan, { floors: 1, storey: H - 0.3, wall: cream, trim: cream, base: plum, roof: { kind: 'parapet', sheet: roof, up: 0.75 }, side: (out, _, len) => (out[1] > 0.5 || len < 3 ? { kind: 'plain' } : { kind: 'windows', pane: small, w: 1.9, h: 1.1, every: 4.2, sill: 2.2, frame: pale }) });
  const P = (x: number, y: number, z: number): THREE.Vector3Tuple => [x, y, z], y = H + 0.12, r = H + 1.5, m = -D / 2; site.add(sheets([[P(-h + 0.3, y, -0.4), P(h - 0.3, y, -0.4), P(h - 0.3, r, m), P(-h + 0.3, r, m)], [P(h - 0.3, y, -D + 0.3), P(-h + 0.3, y, -D + 0.3), P(-h + 0.3, r, m), P(h - 0.3, r, m)]]), roof);
  for (const s of [-1, 1]) site.box(0.2, 1.2, 1.2, cream, s * (h - 0.35), H + 0.5, m); // what little gable shows over the parapet

  // ---- front: strip window, frame and device, porch
  site.box(7.4, 1.55, 0.1, win, -h + 4.9, 2.55, 0.03).castShadow = false; site.box(7.8, 0.14, 0.4, pale, -h + 4.9, 3.42, 0.16); site.box(7.8, 0.12, 0.34, pale, -h + 4.9, 1.7, 0.12); for (let i = 0; i < 4; i++) unit(site, -h + 2.4 + i * 1.7, 0.95, 0.24, false);
  const f0 = -h + 9.3, f1 = 3.35, fm = (f0 + f1) / 2, T = H + 0.85; site.block(f0, f0 + 0.95, 0, T, -0.1, 0.42, plum); site.block(f1 - 0.95, f1, 0, T, -0.1, 0.42, plum); site.block(f0, f1, T - 0.95, T, -0.1, 0.42, plum); site.block(f0 + 0.95, f1 - 0.95, 0, 1.0, -0.1, 0.34, plum); site.block(f0 + 0.95, f1 - 0.95, 1.0, T - 0.95, -0.1, 0.14, pale);
  const d = Math.min(2.7, f1 - f0 - 2.2); site.add(new THREE.PlaneGeometry(d, d), roundel(), fm, 2.95, 0.17).castShadow = false;
  site.block(f1, h, 3.0, 3.65, -1.5, 0.35, plum); site.block(h - 0.6, h, 0, 3.0, -0.3, 0.3, plum, true); site.box(3.4, 2.6, 0.1, dark, f1 + 2.5, 1.45, -1.34); for (const x of [0.85, 2.5, 4.15]) site.box(0.08, 2.6, 0.06, steel, f1 + x, 1.45, -1.27).castShadow = false; for (let i = 0; i < 3; i++) site.box(h - f1 + i * 0.3, 0.14, 0.5 + 1.4 * (i ? 0 : 1), slab, (f1 + h) / 2, 0.36 - i * 0.13, i ? 0.35 + i * 0.4 : -0.35);

  // ---- the sails over the cars
  if (shade) {
    const q = shade.map((p) => site.local(p)), c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]; let a = q[0], b = q[1]; q.forEach((p, i) => { const n = q[(i + 1) % q.length]; if (Math.hypot(n[0] - p[0], n[1] - p[1]) > Math.hypot(b[0] - a[0], b[1] - a[1])) { a = p; b = n; } });
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = -Math.atan2(b[1] - a[1], b[0] - a[0]), g = new THREE.Group(); g.position.set(c[0], 0, c[1]); g.rotation.y = t; site.root.add(g); const n = 4, s = L / n, cloth = new THREE.MeshStandardMaterial({ color: 0xe2ddcf, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * s, cone = site.add(new THREE.ConeGeometry(1, 1.15, 4, 1, true, Math.PI / 4), cloth, x, 3.05, 0, g); cone.scale.set((s / 2) * Math.SQRT2, 1, 2.4 * Math.SQRT2); }
    for (let i = 0; i <= n; i++) for (const z of [-2.2, 2.2]) site.add(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), steel, -L / 2 + i * s, 1.25, z, g);
    for (let i = 0; i < 6; i++) { const u = -L / 2 + (i + 0.5) * (L / 6); site.keepClear(c[0] + Math.cos(t) * u, c[1] - Math.sin(t) * u, 2.6); }
  }
  site.pave(slab, 4.2, 0.8, 9, (f1 + h) / 2, 0.035); for (let x = -h; x <= h; x += 4) for (let z = 3; z <= 15; z += 4) site.keepClear(x, z, 2.6, true);
  return { door: site.stand((f1 + h) / 2, 2.6), root: site.finish([win, small]), glowMats: [win, small], palms: [], hedges: [], masts: [] };
}
