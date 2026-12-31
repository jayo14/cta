import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, type SiteContext } from './Site';
import { paneMaterial, roofSheet } from './Masonry';
import { raiseBlock } from './Block';
import { board } from './GalleryBlock';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];
const WEST: V2 = [-0.91, -0.41];
const text = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, clear = false) => new THREE.MeshStandardMaterial({ roughness: 0.65, transparent: clear, alphaTest: clear ? 0.35 : 0, map: canvasTex(w, h, (g) => { g.clearRect(0, 0, w, h); g.textAlign = 'center'; draw(g); }) });

/**
 * Estate Management, the yellow blocks at the end of the brick quarter, from the owner's drone video (32 to 34 s): two floors in warm yellow with lines of
 * ochre round them, dark windows of eight panes, a blank yellow band above under a pale sheet roof, a pink board and a white one side by side. The two
 * signs further along the same side are here too, since they are how a student knows those walls: Urban and Regional Planning (`urban`) and the letters
 * by the entrance to the School of Environmental Studies (`school`).
 */
export function buildEstateManagement(ctx: SiteContext, back: V2[], front: V2[] | null, north: V2[] | null, urban: V2[] | null, school: V2[] | null): Landmark {
  const lead = footing(front ?? back, WEST), site = new Site(ctx, 'estate-management', lead.front, lead.face), plaster = (c: string, k: number) => new THREE.MeshStandardMaterial({ map: plasterTexture(c, k), roughness: 0.9 });
  const yellow = plaster('#dfc083', 241), ochre = plaster('#a97f45', 242), sheet = roofSheet('#cfc7b0', 91), win = paneMaterial({ cols: 4, rows: 2, frame: '#cfc9b8', seed: 91 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b2023, roughness: 0.6 });
  const S = 3.0; for (const p of [front, north, back]) if (p) raiseBlock(site, p.map((q) => site.local(q)), { floors: 2, storey: S, wall: yellow, trim: ochre, base: yellow, lines: true, roof: { kind: 'parapet', sheet, up: 1.0 }, side: (_, __, len) => ({ kind: 'windows', pane: win, w: 1.7, h: 1.35, every: len > 10 ? 3.4 : 3.0, sill: 1.05 }) });
  const h = lead.w / 2; site.box(2.4, 1.0, 0.06, board('ESTATE MANAGEMENT'), -h * 0.3, S - 0.05, 0.14).castShadow = false;
  site.box(1.2, 0.85, 0.06, text(160, 112, (g) => { g.fillStyle = '#eef0ea'; g.fillRect(0, 0, 160, 112); g.fillStyle = '#9aa6a4'; for (let i = 0; i < 4; i++) g.fillRect(26, 28 + i * 18, 108 - (i % 2) * 30, 5); }), h * 0.55, S - 0.05, 0.12).castShadow = false;
  unit(site, h * 0.75, S + 0.7, 0.2, false); site.box(1.4, 2.2, 0.1, dark, 0, 1.12, 0.03).castShadow = false; site.box(1.9, 0.14, 0.9, ochre, 0, 2.35, 0.4);

  const on = (pts: V2[], m: THREE.Material, w: number, hh: number, x: number, y: number) => { const f = footing(pts, WEST), p = site.local(f.front), q = site.add(new THREE.PlaneGeometry(w, hh), m, p[0] + x * f.w, y, p[1] + 0.1); const a = site.local([f.front[0] + f.face[0], f.front[1] + f.face[1]]); q.rotation.y = Math.atan2(a[0] - p[0], a[1] - p[1]); q.castShadow = false; };
  if (urban) on(urban, text(384, 230, (g) => { g.fillStyle = '#eef1ee'; g.fillRect(0, 0, 384, 230); g.fillStyle = '#4f9c97'; for (const s of [0, 384]) { g.beginPath(); g.moveTo(s, 0); g.lineTo(192, 0); g.lineTo(s, 74); g.fill(); } g.strokeStyle = '#23282a'; g.lineWidth = 9; g.strokeRect(4, 4, 376, 222); g.fillStyle = '#2b3336'; g.font = '700 22px Arial, sans-serif'; g.fillText('Department of', 192, 104); g.font = '800 34px Arial, sans-serif'; g.fillText('URBAN AND', 192, 146); g.fillText('REGIONAL PLANNING', 192, 188, 340); }), 2.6, 1.56, 0, 3.35);
  if (school) on(school, text(640, 300, (g) => { g.font = '900 76px Arial, sans-serif'; g.lineWidth = 10; g.strokeStyle = 'rgba(35,25,20,0.75)'; (['SCHOOL OF', 'ENVIRONMENTAL', 'STUDIES'] as const).forEach((t, i) => { g.fillStyle = i ? '#4fa9cf' : '#f3f1ea'; g.strokeText(t, 320, 84 + i * 88, 620); g.fillText(t, 320, 84 + i * 88, 620); }); }, true), 4.6, 2.16, 0.24, 4.75);
  for (let x = -14; x <= 24; x += 4) for (let z = 3; z <= 15; z += 4) site.keepClear(x, z, 2.6, true); // the open grass in front, crossed by a path
  return { door: site.stand(0, 2.2), root: site.finish([win]), glowMats: [win], palms: [], hedges: [], masts: [] };
}
