import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { Site, canvasTex, type SiteContext } from './Site';
import { paneMaterial, roofSheet } from './Masonry';
import { raiseBlock, type Side } from './Block';
import { board, rooms } from './GalleryBlock';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];
const NORTH: V2 = [0.17, -0.985];
const middle = (p: V2[]): V2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

/** Dark letters painted straight on the wall. */
const letters = (rows: string[]) => new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.8, map: canvasTex(768, 256, (g) => { g.clearRect(0, 0, 768, 256); g.fillStyle = '#30383c'; g.font = '800 62px Arial, sans-serif'; g.textAlign = 'center'; rows.forEach((t, i) => g.fillText(t, 384, 150 + (i - (rows.length - 1) / 2) * 76, 740)); }) });

/**
 * The College of Applied Social Sciences, from the owner's drone video (8 to 10 s): long white blocks of two floors with a pale blue foot, every roof a
 * sheet of pale blue lying behind a high white parapet; open galleries on both floors, a wing standing out with three windows on each floor and
 * air conditioners between them, and black tanks on the flat link between two blocks. `west`: the footprint with two wings on the road side; `long`: the one
 * towards the auditorium, which is the Department of Insurance; `mid`: the small one between them.
 */
export function buildSocialSciences(ctx: SiteContext, west: V2[], long: V2[] | null, mid: V2[] | null): Landmark {
  const all = [...west, ...(long ?? []), ...(mid ?? [])], site = new Site(ctx, 'social-sciences', middle(all), NORTH), plaster = (c: string, k: number) => new THREE.MeshStandardMaterial({ map: plasterTexture(c, k), roughness: 0.9 });
  const white = plaster('#e2e3dc', 231), rim = plaster('#c9cac3', 232), foot = plaster('#8fb3c4', 233), roof = roofSheet('#8cc3d6', 81), wall = rooms(41, '#cfd8d6'), win = paneMaterial({ cols: 5, rows: 3, frame: '#cfd4d0', seed: 81, open: 1 }), small = paneMaterial({ cols: 2, rows: 3, frame: '#cfd4d0', seed: 82 }), tank = new THREE.MeshStandardMaterial({ color: 0x20303f, roughness: 0.55 }), slab = plaster('#aaa79c', 234);
  const windows: Side = { kind: 'windows', pane: win, w: 2.3, h: 1.25, every: 3.1, sill: 1.15 }, few: Side = { kind: 'windows', pane: small, w: 0.95, h: 1.3, every: 6.2, sill: 1.1 }, gallery: Side = { kind: 'gallery', rooms: wall, bay: 3.9 };
  const S = 3.4, look = { floors: 2, storey: S, wall: white, trim: rim, base: foot, roof: { kind: 'parapet' as const, sheet: roof, up: 0.95 } }, H = 2 * S + 0.3;
  const reach = (P: V2[], s: 1 | -1) => Math.max(...P.map((p) => p[1] * s)); // how far its wings stand out on that side
  const block = (pts: V2[], open: 1 | -1) => { const P = pts.map((p) => site.local(p)), far = reach(P, open); raiseBlock(site, P, { ...look, side: (out, m, len) => (out[1] * open > 0.7 ? (m[1] * open > far - 0.8 ? few : len > 5 ? gallery : { kind: 'plain' }) : windows) }); return P; };
  let door = site.stand(0, 0); const sign = letters(['COLLEGE OF APPLIED', 'SOCIAL SCIENCES']), insurance = letters(['DEPARTMENT OF', 'INSURANCE']), pink = board('SOCIAL SCIENCES');

  if (long) { // open to the north, one wing standing out that way
    const P = block(long, 1), z = reach(P, 1), wing = P.filter((p) => p[1] > z - 0.8).map((p) => p[0]), a = Math.min(...wing), b = Math.max(...wing), F = z - 8;
    site.add(new THREE.PlaneGeometry(5.6, 1.85), insurance, (a + b) / 2, 3.95, z + 0.09).castShadow = false; site.box(3.0, 0.9, 0.05, pink, b + 6.6, S + 0.45, F + 0.1).castShadow = false;
    for (const [dz, y] of [[-2.2, 2.9], [-4.8, 2.9], [-2.2, 0.75], [-4.4, 0.75], [-6.4, 0.75], [-2.2, 3.55]] as const) unit(site, b + 0.2, y, z + dz, true);
    const w = Math.max(...P.map((p) => p[0])); site.block(w - 3.1, w + 2.6, H + 0.3, H + 0.55, F - 11, F - 1.5, slab); for (const dz of [-4.2, -6.2]) { site.add(new THREE.CylinderGeometry(0.78, 0.84, 1.7, 16), tank, w - 1.2, H + 1.4, F + dz); site.add(new THREE.CylinderGeometry(0.3, 0.78, 0.25, 16), tank, w - 1.2, H + 2.37, F + dz); }
    door = site.stand(b + 5, F + 2.4); for (let x = b; x <= b + 14; x += 3) site.keepClear(x, F + 2, 2);
  }
  if (mid) raiseBlock(site, mid.map((p) => site.local(p)), { ...look, side: () => windows });
  { // open to the road, between its two wings
    const P = block(west, -1), z = -reach(P, -1), ends = P.filter((p) => p[1] < z + 2.5).map((p) => p[0]), x = Math.max(...ends), n = Math.max(...P.map((p) => p[1]));
    const m = site.add(new THREE.PlaneGeometry(5.6, 1.85), sign, x - 8, 3.95, z - 0.09); m.rotation.y = Math.PI; m.castShadow = false; if (!long) door = site.stand(x, n + 2.4);
  }
  // ---- two black tanks on a concrete plinth in the grass behind the gallery; their place was measured on the video (9 s), to a few metres
  { const [x, z] = site.local([-64, 34]), black = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.5 }), slab = new THREE.MeshStandardMaterial({ map: plasterTexture('#a9a294', 311), roughness: 0.95 }); site.box(5.4, 0.7, 2.6, slab, x, 0.35, z, true); for (const s of [-1, 1]) { site.add(new THREE.CylinderGeometry(0.95, 1.0, 1.9, 16), black, x + s * 1.25, 1.65, z); site.add(new THREE.CylinderGeometry(0.4, 0.92, 0.32, 16), black, x + s * 1.25, 2.76, z); site.solid(1, 1, 1, x + s * 1.25, 1.6, z); } site.keepClear(x, z, 4); }
  return { door, root: site.finish([win, small]), glowMats: [win, small], palms: [], hedges: [], masts: [] };
}
