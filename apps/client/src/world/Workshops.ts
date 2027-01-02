import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { Site, footing, metric, type SiteContext } from './Site';
import { brickwork, roofSheet, sheets } from './Masonry';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];

/**
 * The engineering workshops, from the owner's drone video (48 to 51 s): five gabled bays in a row, brick between pale concrete posts and beams, and in
 * each gable a great diamond of black glass; a pair of tall folding doors to every bay, turquoise in the first two and brown in the rest; clipped
 * hedges in a U between them. `rows`: the footprints of the bays, which the map has one by one. Mechanical Engineering behind them is the same in four bays.
 */
export interface WorkshopLook { name: string; /** how many bays, from the left, have turquoise doors */ blue: number; /** the bay with new sheets in its roof */ mended: number; hedges: boolean }
export function buildWorkshops(ctx: SiteContext, rows: V2[][], o: WorkshopLook): Landmark {
  const { front, face, w: W, d: D } = footing(rows.flat(), [0.41, -0.91]), site = new Site(ctx, o.name, front, face), N = rows.length, b = W / N, EAVE = 7.5, PEAK = 10.2; // measured on the video: docs/WORLD_DESIGN.md
  const brick = brickwork('#b0745a', '#b39a86', 41, 0.6), pale = new THREE.MeshStandardMaterial({ map: plasterTexture('#d9c9a4', 191), roughness: 0.9 }), glass = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.25, metalness: 0.35, emissive: 0xffd9a0, emissiveIntensity: 0 }), bar = new THREE.MeshStandardMaterial({ color: 0x3a4043, roughness: 0.6 });
  glass.userData.nightGlow = 0.12; const roof = roofSheet('#cfc3a4', 41), patch = roofSheet('#4b93b5', 42), door = [0x2f8f95, 0x6b4433].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 })), hole = new THREE.MeshStandardMaterial({ color: 0x0f1112, roughness: 0.95 }), slab = new THREE.MeshStandardMaterial({ map: plasterTexture('#a9a294', 192), roughness: 0.95 });
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number, z = 0.1) => { const m = site.box(Math.hypot(x1 - x0, y1 - y0) + w * 0.5, w, 0.36, pale, (x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); };
  site.block(-W / 2, W / 2, 0, EAVE - 0.3, -D, -0.3, brick, true); site.block(-W / 2 - 0.05, W / 2 + 0.05, 3.3, 3.65, -D - 0.05, 0.08, pale);
  const hedges: Landmark['hedges'] = [], turn = site.root.rotation.y, bush = (x: number, z: number, a: number) => { const w = site.world(x, z); hedges.push([w[0], w[1], turn + a]); };
  for (let k = 0; k < N; k++) {
    const c = -W / 2 + b * (k + 0.5), s = b / 2, X = b * 0.34, lo = 4.35, hi = 8.85, side = 6.65;
    const g = new THREE.Shape(); g.moveTo(-s, 0); g.lineTo(s, 0); g.lineTo(s, EAVE); g.lineTo(0, PEAK - 0.15); g.lineTo(-s, EAVE); g.closePath(); const q = new THREE.Path(); q.moveTo(-X, side); q.lineTo(0, hi); q.lineTo(X, side); q.lineTo(0, lo); q.closePath(); g.holes.push(q);
    for (const [z, back] of [[0, false], [-D, true]] as const) { const m = site.add(metric(new THREE.ExtrudeGeometry(g, { depth: 0.3, bevelEnabled: false }).translate(0, 0, back ? 0 : -0.3)), brick, c, 0, z); m.castShadow = !back; }
    const pane = new THREE.Shape(); pane.moveTo(-X, side); pane.lineTo(0, hi); pane.lineTo(X, side); pane.lineTo(0, lo); site.add(new THREE.ShapeGeometry(pane), glass, c, 0, -0.18).castShadow = false; for (let i = 1; i < 7; i++) { const y = lo + (i * (hi - lo)) / 7, half = X * (y < side ? (y - lo) / (side - lo) : (hi - y) / (hi - side)); site.box(half * 2, 0.04, 0.04, bar, c, y, -0.14).castShadow = false; }
    beam(c - X - 0.2, side, c, hi + 0.15, 0.42); beam(c, hi + 0.15, c + X + 0.2, side, 0.42); beam(c - X - 0.2, side, c, lo - 0.15, 0.42); beam(c, lo - 0.15, c + X + 0.2, side, 0.42);
    const fascia = new THREE.Shape(); fascia.moveTo(-s, EAVE - 0.55); fascia.lineTo(-X, side); fascia.lineTo(0, hi); fascia.lineTo(X, side); fascia.lineTo(s, EAVE - 0.55); fascia.lineTo(s, EAVE); fascia.lineTo(0, PEAK - 0.1); fascia.lineTo(-s, EAVE); fascia.closePath(); site.add(metric(new THREE.ExtrudeGeometry(fascia, { depth: 0.12, bevelEnabled: false })), pale, c, 0, 0); // all pale above the glass
    beam(c - s, EAVE - 0.1, c - X, side, 0.4); beam(c + X, side, c + s, EAVE - 0.1, 0.4); site.block(c - 0.18, c + 0.18, 0, hi, -0.2, 0.2, pale); // the middle post goes up through the glass
    for (const e of k === N - 1 ? [-s, s] : [-s]) site.block(c + e - 0.2, c + e + 0.2, 0, EAVE - 0.1, -0.2, 0.2, pale);
    for (const e of [-1, 1]) { // folding doors, one of them standing open
      const x = c + e * 1.95, open = o.blue > 1 && k === 1 && e > 0; site.box(3.0, 3.1, 0.1, open ? hole : door[k < o.blue ? 0 : 1], x, 1.6, 0.04); if (open) for (const f of [-1, 1]) { const l = site.box(0.9, 3.0, 0.06, door[0], x + f * 1.5, 1.55, 0.42); l.rotation.y = f * 1.2; } else for (let i = 1; i < 6; i++) site.box(0.05, 3.0, 0.03, bar, x - 1.5 + i * 0.5, 1.6, 0.1).castShadow = false;
      site.box(3.4, 0.12, 2.4, slab, x, 0.04, 1.3).castShadow = false;
    }
    if (k !== N - 1) unit(site, c + s - 1.3, 1.5, 0.2, false);
    // roof: its ridge runs further out than its eaves
    const y = EAVE + 0.08, P = (x: number, yy: number, z: number): THREE.Vector3Tuple => [c + x, yy, z]; site.add(sheets([[P(-s, y, 0.35), P(-s, y, -D - 0.4), P(0, PEAK, -D - 0.4), P(0, PEAK, 1.5)], [P(s, y, -D - 0.4), P(s, y, 0.35), P(0, PEAK, 1.5), P(0, PEAK, -D - 0.4)]].map((r, i) => (i ? [r[1], r[0], r[3], r[2]] : r)) as Parameters<typeof sheets>[0]), roof);
    if (k === o.mended) site.add(sheets([[P(1.0, PEAK - 0.27, -3), P(s - 0.6, y + 0.2, -3), P(s - 0.6, y + 0.2, -6.2), P(1.0, PEAK - 0.27, -6.2)]]), patch); // the bay somebody mended with blue sheet
    site.box(0.3, 0.16, D + 0.6, bar, c - s, y + 0.03, -D / 2); if (k && o.hedges) { bush(c - s, 5.2, 0); bush(c - s - 1.5, 3.9, Math.PI / 2); bush(c - s + 1.5, 3.9, Math.PI / 2); }
  }
  for (let x = -W / 2; x <= W / 2; x += 3) for (let z = 1; z <= 4; z += 3) site.keepClear(x, z, 1.6);
  return { door: site.stand(-W / 2 + b * 1.5 + 2, 3.4), root: site.finish([glass]), glowMats: [glass], palms: o.hedges ? [site.world(-W / 2 + b * 2.75, 6.5)] : [], hedges, masts: [] };
}
