import * as THREE from 'three';
import { rng } from '../core/math';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, metric, type SiteContext } from './Site';
import { paneMaterial, sheets } from './Masonry';
import { unit } from './IctCentre';
import type { Landmark } from './Library';

type V2 = [number, number];

/** Broken stone facing in greys and pinks, 4 m to a repeat. */
function rubble() {
  const map = canvasTex(512, 512, (g) => {
    const r = rng(77); g.fillStyle = '#e2d5c4'; g.fillRect(0, 0, 512, 512);
    for (let y = 0, j = 0; y < 512; y += 16, j++) for (let x = -((j * 13) % 40); x < 512;) { const w = 18 + r() * 30, q = ['#cbb39c', '#bda48e', '#d6c1ab', '#ae9883', '#cfb89f', '#c0aa95'][(r() * 6) | 0]; g.fillStyle = q; const a = r() * 5, b = r() * 5, c = r() * 5; for (const dx of [0, -512, 512]) { g.beginPath(); g.moveTo(x + dx + 1 + a, y + 1); g.lineTo(x + dx + w - 2, y + 1 + b); g.lineTo(x + dx + w - 1 - c, y + 14); g.lineTo(x + dx + 1, y + 14 - a * 0.6); g.fill(); } x += w; }
    for (let i = 0; i < 40; i++) { const x = r() * 512, l = 80 + r() * 300, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(60,48,42,${0.05 + r() * 0.12})`); q.addColorStop(1, 'rgba(60,48,42,0)'); g.fillStyle = q; g.fillRect(x, 0, 3 + r() * 12, l); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({ map, roughness: 0.92 });
}
/** Roofing tiles in low rows: u along the eave, v up the slope, in metres. */
function tiles(colour: string) {
  const c = new THREE.Color(colour), css = (k: number) => `#${c.clone().multiplyScalar(k).getHexString()}`, map = canvasTex(256, 256, (g) => { const r = rng(12); g.fillStyle = css(1); g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 32) { for (let x = 0; x < 256; x += 32) { g.fillStyle = css(0.9 + r() * 0.2); g.fillRect(x, y, 32, 32); g.fillStyle = css(0.78); g.fillRect(x, y, 3, 32); } g.fillStyle = css(0.6); g.fillRect(0, y, 256, 4); g.fillStyle = css(1.14); g.fillRect(0, y + 4, 256, 3); } });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1 / 2.4, 1 / 2.8); return new THREE.MeshStandardMaterial({ map, roughness: 0.75, side: THREE.DoubleSide });
}

/**
 * The 700-seat auditorium, from the owner's drone video (14 to 19 s, seen from its north-west corner): a square hall faced in broken stone with a
 * rust band round the top, a row of tall windows and a flight of steps to dark doors on the north, five eight-sided panels between piers on the
 * west, and behind the parapet a low red roof with an eight-sided one standing over it, pale tiles along the hips.
 */
export function buildAuditorium(ctx: SiteContext, pts: V2[]): Landmark {
  const { front, face, w: W, d: D } = footing(pts, [0.17, -0.98]), site = new Site(ctx, 'auditorium', front, face), h = W / 2, H = 9.45; // heights and places measured on the video: docs/WORLD_DESIGN.md, "Measured from the video"
  const stone = rubble(), rust = new THREE.MeshStandardMaterial({ map: plasterTexture('#a8683f', 171), roughness: 0.85 }), cream = new THREE.MeshStandardMaterial({ map: plasterTexture('#d8cbb4', 172), roughness: 0.88 }), panel = new THREE.MeshStandardMaterial({ map: plasterTexture('#94614a', 173), roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.35, metalness: 0.4 }), rail = new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.5, metalness: 0.5 }), tall = paneMaterial({ cols: 3, rows: 5, frame: '#d5dbd4', seed: 21, open: 3 }), low = paneMaterial({ cols: 3, rows: 2, frame: '#d5dbd4', seed: 22, open: 1 });

  // ---- walls, and their bands
  const RIM = 8.8, t = 0.3; site.block(-h, h, 0, RIM, -D, 0, stone, true); for (const s of [-1, 1]) site.block(s > 0 ? h - t : -h, s > 0 ? h : -h + t, RIM, H, -D, 0, stone); site.block(-h + t, h - t, RIM, H, -t, 0, stone); site.block(-h + t, h - t, RIM, H, -D, -D + t, stone);
  site.block(-h - 0.06, h + 0.06, 6.45, 7.7, -D + 0.5, 0.06, rust); for (const s of [-1, 1]) site.block(s > 0 ? h - t : -h - 0.12, s > 0 ? h + 0.12 : -h + t, H - 0.12, H + 0.1, -D - 0.12, 0.12, cream); site.block(-h + t, h - t, H - 0.12, H + 0.1, -t, 0.12, cream); site.block(-h + t, h - t, H - 0.12, H + 0.1, -D - 0.12, -D + t, cream); site.block(-h - 0.08, h + 0.08, 0, 0.5, -D - 0.08, 0.08, cream);
  const words = (y: number, x: number, z: number, turn: number) => { const m = site.add(new THREE.PlaneGeometry(9.2, 0.62), letters(), x, y, z); m.rotation.y = turn; m.castShadow = false; };
  words(7.07, 1.2, 0.08, 0);

  // ---- north: small high windows, then six tall ones, then the doors up a flight of steps at the west end
  for (const x of [-15.4, -13.4, -10.7]) site.box(1.3, 0.75, 0.05, low, x, 3.6, 0.02).castShadow = false; site.box(0.7, 1.0, 0.05, low, -7.3, 3.5, 0.02).castShadow = false; site.box(3.0, 1.0, 0.05, dark, -14.6, 0.95, 0.09).castShadow = false;
  for (const x of [-3.95, -1.25, 1.35, 3.85, 7.05, 10.3]) { site.box(1.75, 2.5, 0.1, cream, x, 4.05, 0.0).castShadow = false; site.box(1.5, 2.25, 0.05, tall, x, 4.05, 0.05).castShadow = false; site.box(1.9, 0.1, 0.28, cream, x, 2.8, 0.12); }
  for (const x of [-10.1, -5.3, -0.6, 3.5, 8.6, 10.4]) unit(site, x, 1.35, 0.2, false);
  const DX = h - 2.7, F = 1.75; site.box(3.0, 3.3, 0.16, cream, DX, F + 1.62, 0.0); for (const s of [-1, 1]) { const leaf = site.box(1.25, 2.9, 0.07, dark, DX + s * 1.28, F + 1.45, 0.5); leaf.rotation.y = s * 1.1; } site.box(2.5, 2.9, 0.05, new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.9 }), DX, F + 1.45, 0.09).castShadow = false;
  const steps = 10, run = 0.42; site.block(DX - 1.7, DX + 1.7, 0, F, 0, 1.6, cream, true);
  for (let i = 0; i < steps; i++) { const y = F - ((i + 1) * F) / (steps + 1); site.block(DX - 1.6, DX + 1.6, 0, y, 1.6 + i * run, 1.6 + (i + 1) * run, cream, true); }
  for (const s of [-1, 1]) { const len = Math.hypot(steps * run, F), bar = site.box(0.06, 0.06, len, rail, DX + s * 1.6, F / 2 + 0.95, 1.6 + (steps * run) / 2); bar.rotation.x = Math.atan2(F, steps * run); for (let i = 0; i <= 4; i++) site.box(0.05, 0.95, 0.05, rail, DX + s * 1.6, F * (1 - i / 4.4) + 0.45, 1.7 + i * run * 2.4).castShadow = false; site.box(0.06, 0.06, 1.6, rail, DX + s * 1.6, F + 0.95, 0.8); }

  // ---- west: five eight-sided panels between piers, a door on a landing at the far end; the east side the same without the door
  const bay = (D - 5.4) / 5;
  for (const s of [1, -1]) {
    site.block(s > 0 ? h : -h - 0.1, s > 0 ? h + 0.1 : -h, 6.25, 7.65, -D, 0, cream);
    for (let i = 0; i < 5; i++) {
      const z = -0.5 - bay * (i + 0.5), p = new THREE.Shape(), a = bay * 0.43, b = 1.8, c = 1.15; [[-a, -b + c], [-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c]].forEach(([x, y], k) => (k ? p.lineTo(x, y) : p.moveTo(x, y))); const m = site.add(metric(new THREE.ExtrudeGeometry(p, { depth: 0.14, bevelEnabled: false })), panel, s * h, 4.0, z); m.rotation.y = s * Math.PI / 2;
      site.block(s > 0 ? h : -h - 0.22, s > 0 ? h + 0.22 : -h, 0, 7.65, z + bay / 2 - 0.22, z + bay / 2 + 0.22, cream); if (i % 2) unit(site, s * (h + 0.3), 1.1, z + 0.4, true);
    }
    site.block(s > 0 ? h : -h - 0.22, s > 0 ? h + 0.22 : -h, 0, 7.65, -0.5 - bay * 5 - 0.22, -0.5 - bay * 5 + 0.22, cream);
  }
  const back = -D + 2.2; site.block(h, h + 3.4, 0, 0.9, back - 2, back + 2, cream, true); for (let i = 0; i < 3; i++) site.block(h + 3.4 + i * 0.4, h + 3.8 + i * 0.4, 0, 0.67 - i * 0.22, back - 2, back + 2, cream, true); site.box(0.08, 2.6, 2.4, dark, h + 0.12, 2.2, back); { const m = site.add(new THREE.PlaneGeometry(9.2, 0.62), letters(), h + 0.13, 7.5, -D * 0.62); m.rotation.y = Math.PI / 2; m.castShadow = false; }

  // ---- roof: a low red skirt behind the parapet, and an eight-sided roof over the middle of it
  const red = tiles('#874a42'), pale = new THREE.MeshStandardMaterial({ color: 0xcfa983, roughness: 0.8 }), cz = -D / 2, y0 = RIM + 0.06, R = 15.7, y1 = H + 0.35, q = (x: number, z: number, y: number): THREE.Vector3Tuple => [x, y, z], i0 = 0.3, r1 = R * 0.62; // its corners stay under the upper roof
  const ring: THREE.Vector3Tuple[] = [q(-h + i0, -i0, y0), q(h - i0, -i0, y0), q(h - i0, -D + i0, y0), q(-h + i0, -D + i0, y0)], up: THREE.Vector3Tuple[] = [q(-r1, cz + r1, y1), q(r1, cz + r1, y1), q(r1, cz - r1, y1), q(-r1, cz - r1, y1)];
  site.add(sheets([0, 1, 2, 3].map((k) => [ring[k], ring[(k + 1) % 4], up[(k + 1) % 4], up[k]])), red); for (let k = 0; k < 4; k++) hip(site, pale, ring[k], up[k], 0.42);
  site.add(new THREE.CylinderGeometry(R * 0.9, R * 0.9, 1.3, 8, 1, true, Math.PI / 8), rust, 0, y1 + 0.1, cz); const eave = y1 + 0.7, tip: THREE.Vector3Tuple = [0, eave + 3.7, cz], corner = (k: number): THREE.Vector3Tuple => { const a = Math.PI / 8 + (k * Math.PI) / 4; return [Math.sin(a) * R, eave, cz + Math.cos(a) * R]; };
  for (let k = 0; k < 8; k++) { site.add(sheets([[corner(k), corner(k + 1), tip, tip]]), red); hip(site, pale, corner(k), tip, 0.4); const a = corner(k), b = corner(k + 1), m = site.box(Math.hypot(b[0] - a[0], b[2] - a[2]), 0.3, 0.12, rust, (a[0] + b[0]) / 2, eave - 0.12, (a[2] + b[2]) / 2); m.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]); }
  site.add(new THREE.ConeGeometry(0.4, 0.5, 8), pale, tip[0], tip[1] + 0.15, tip[2]);

  // ---- a covered drain along the west side, and a tank on its stand at the north-east corner
  for (let z = 3; z > -D - 2; z -= 1.25) site.box(1.1, 0.12, 1.1, cream, h + 6.2, 0.06, z).castShadow = false; for (let z = 3; z > -D - 2; z -= 3) site.keepClear(h + 6.2, z, 1.4);
  const tx = -h - 4.5, tz = -4; for (const a of [-1, 1]) for (const b of [-1, 1]) site.box(0.16, 6, 0.16, rail, tx + a * 1.3, 3, tz + b * 1.3, true); site.box(3.2, 0.2, 3.2, rail, tx, 6.05, tz); for (const x of [-0.8, 0.8]) site.add(new THREE.CylinderGeometry(0.74, 0.78, 1.7, 14), dark, tx + x, 7, tz);
  site.keepClear(DX, 5, 4); site.keepClear(DX, 9, 4); const at = (x: number, z: number) => site.world(x, z);
  return { door: site.stand(DX - 2.6, 7.2), root: site.finish([tall, low]), glowMats: [tall, low], palms: [at(h - 9, 9), at(h + 10, -3), at(h + 11, -14), at(h + 4, -D + 7)], hedges: [], masts: [] };
}
let lettering: THREE.MeshStandardMaterial | null = null;
const letters = () => (lettering ??= new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.7, map: canvasTex(1024, 70, (g) => { g.clearRect(0, 0, 1024, 70); g.fillStyle = '#2a2320'; g.font = '700 56px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TETF SPECIAL PROJECT 2012', 512, 37, 1000); }) }));
/** A run of pale tiles along the line where two slopes meet. */
function hip(site: Site, m: THREE.Material, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, w: number) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), mesh = site.add(new THREE.BoxGeometry(w, 0.14, p.distanceTo(q)), m); mesh.position.copy(p).add(q).multiplyScalar(0.5); mesh.position.y += 0.05; mesh.lookAt(mesh.position.clone().add(q.clone().sub(p)).applyMatrix4(site.root.matrixWorld));
}
