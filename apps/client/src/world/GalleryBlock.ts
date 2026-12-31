import * as THREE from 'three';
import { rng } from '../core/math';
import { plasterTexture } from './Textures';
import { Site, canvasTex, footing, metric, type SiteContext } from './Site';
import { paneMaterial, roofSheet, sheets } from './Masonry';
import type { Landmark } from './Library';

type V2 = [number, number];

/** The wall behind a gallery, four bays to a picture: red-brown doors between barred windows, on pale blue unless told otherwise. */
export function rooms(seed: number, colour = '#7fa9b4') {
  const map = canvasTex(1024, 256, (g) => {
    const r = rng(seed); g.fillStyle = colour; g.fillRect(0, 0, 1024, 256); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(30,50,60,${0.03 + r() * 0.05})`; g.fillRect(r() * 1024, 0, 4 + r() * 20, 256); }
    for (let k = 0; k < 4; k++) { const x = k * 256, door = k % 2 === 0; if (door) { g.fillStyle = '#d8d9d2'; g.fillRect(x + 16, 62, 66, 194); g.fillStyle = r() < 0.4 ? '#14181a' : '#5e2c25'; g.fillRect(x + 22, 68, 54, 188); }
      for (const [a, w] of door ? [[104, 132]] : [[18, 100], [138, 100]]) { g.fillStyle = '#e3e5de'; g.fillRect(x + a - 5, 62, w + 10, 108); g.fillStyle = '#1d282d'; g.fillRect(x + a, 67, w, 98); g.fillStyle = 'rgba(150,176,184,0.35)'; g.fillRect(x + a, 67, w * (0.3 + r() * 0.4), 98); g.fillStyle = 'rgba(214,218,212,0.9)'; for (let b = 0; b <= w; b += 11) g.fillRect(x + a + b, 67, 2, 98); for (const y of [95, 130]) g.fillRect(x + a, y, w, 2); } }
  });
  map.wrapS = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
}
/** Painted balcony fronts: students' work in yellow, green, blue, black and white, no two bays alike. Our own shapes, in the manner of the real ones. */
function mural(seed: number) {
  return new THREE.MeshStandardMaterial({ roughness: 0.8, map: canvasTex(2048, 160, (g) => {
    const r = rng(seed), P = ['#e2b62f', '#3f8f63', '#f1efe4', '#22262a', '#3f7fb0', '#c8542f', '#88b04b', '#efe0b0']; g.fillStyle = '#e8e4d2'; g.fillRect(0, 0, 2048, 160);
    for (let i = 0; i < 150; i++) { const x = r() * 2048, y = r() * 160, s = 18 + r() * 70; g.fillStyle = P[(r() * P.length) | 0]; g.beginPath(); const k = r(); if (k < 0.35) g.ellipse(x, y, s, s * (0.3 + r() * 0.5), r() * 3, 0, 7); else if (k < 0.7) { g.moveTo(x, y); g.bezierCurveTo(x + s, y - s, x + s * 1.8, y + s * 0.6, x + s * 2.2, y - s * 0.3); g.lineTo(x + s * 2.1, y + s * 0.35); g.bezierCurveTo(x + s * 1.5, y + s, x + s * 0.7, y - s * 0.3, x, y + s * 0.3); } else { g.moveTo(x, y - s); g.lineTo(x + s * 0.8, y + s * 0.5); g.lineTo(x - s * 0.7, y + s * 0.4); } g.fill(); if (r() < 0.45) { g.strokeStyle = '#1d2023'; g.lineWidth = 3; g.stroke(); } }
    for (let x = 0; x < 2048; x += 256) { g.fillStyle = '#d5d6cd'; g.fillRect(x - 4, 0, 8, 160); }
  }) });
}

/**
 * Business Administration and the block like it next door, from the owner's drone video (8 to 13 s): two floors of rooms behind open galleries
 * with white posts and deep white fronts, half of the upper one painted by students, under a pale blue roof; and out of the middle a wedge, pale
 * blue too, whose roof climbs to a point over the entrance. `mirror`: which wing is painted; `sign`: the pink board on the other.
 */
export function buildGalleryBlock(ctx: SiteContext, pts: V2[], o: { name: string; painted: 1 | -1; sign?: string }): Landmark {
  const { front, face, w: W, d: DEEP } = footing(pts, [-0.82, 0.57]), site = new Site(ctx, o.name, front, face), h = W / 2, L = pts.map((p) => site.local(p));
  const tipX = L.reduce((a, p) => (p[1] > a[1] ? p : a))[0], ends = L.filter((p) => Math.abs(p[0]) > h - 0.6), F = Math.max(...ends.map((p) => p[1])), D = DEEP + F, feet = L.filter((p) => Math.abs(p[1] - F) < 0.6 && Math.abs(p[0]) < h - 1).map((p) => p[0]).sort((a, b) => a - b), xl = feet[0], xr = feet[feet.length - 1]; // the wings stand at z = F, the wedge comes out to 0 at tipX
  const pale = new THREE.MeshStandardMaterial({ map: plasterTexture('#dcdcd3', 181), roughness: 0.88 }), blue = new THREE.MeshStandardMaterial({ map: plasterTexture('#92b8c0', 182), roughness: 0.86 }), roof = roofSheet('#7db4c9', 18), trim = new THREE.MeshStandardMaterial({ color: 0x3f7d9c, roughness: 0.6 }), wall = rooms(o.painted > 0 ? 31 : 32), art = mural(o.painted > 0 ? 7 : 19), win = paneMaterial({ cols: 4, rows: 3, frame: '#e6e8e2', seed: 23, open: 1 }), glass = paneMaterial({ cols: 3, rows: 4, frame: '#f0f1ec', seed: 24 });
  const UP = 3.35, EAVE = 6.75, G = 1.9, RIDGE = EAVE + 2.5, midZ = F - D / 2;

  // ---- the rooms, and on the front an open gallery on each floor
  site.block(-h, h, 0, EAVE, F - D, F - G, pale, true); site.solid(h, 0.55, G / 2, 0, 0.55, F - G / 2);
  site.block(-h, h, 0, 0.35, F - G, F, pale); site.block(-h, h, UP - 0.22, UP, F - G, F, pale); site.block(-h, h, EAVE - 0.25, EAVE, F - G, F + 0.15, pale);
  for (const [a, b] of [[-h, xl], [xr, h]] as const) {
    const n = Math.max(2, Math.round((b - a) / 4.2)), s = (b - a) / n, mine = (a < tipX ? -1 : 1) === o.painted;
    for (const y of [0.35, UP]) { const g = new THREE.PlaneGeometry(b - a, 2.95), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (n / 4)); site.add(g, wall, (a + b) / 2, y + 1.48, F - G + 0.02).castShadow = false; }
    site.block(a, b, 0, 1.15, F - 0.18, F, pale); site.block(a, b, UP - 0.35, UP + 1.0, F - 0.16, F + 0.04, pale); if (mine) site.box(b - a - 0.3, 1.0, 0.05, art, (a + b) / 2, UP + 0.42, F + 0.07).castShadow = false;
    for (let i = 0; i <= n; i++) { const x = Math.min(b - 0.14, Math.max(a + 0.14, a + i * s)); site.block(x - 0.14, x + 0.14, 0, EAVE - 0.2, F - 0.24, F + 0.02, pale); }
    if (!mine && o.sign) site.box(2.9, 0.85, 0.05, board(o.sign), a < tipX ? b - s * 1.2 : a + s * 1.2, UP + 0.42, F + 0.08).castShadow = false;
  }
  for (const s of [-1, 1]) site.block(s > 0 ? h - 0.25 : -h, s > 0 ? h : -h + 0.25, 0, EAVE, F - G, F, pale); // the galleries end in a wall
  for (let i = 0, n = Math.round(W / 4.2); i < n; i++) for (const y of [1.9, UP + 1.65]) { const m = site.box(2.3, 1.5, 0.05, win, -h + (i + 0.5) * (W / n), y, F - D - 0.02); m.castShadow = false; }

  // ---- the wedge: a wall up each side, cut off at the tip by a narrow blue front with a tall window
  const cut = 0.17, on = (x: number, k: number): V2 => [x + (tipX - x) * k, F + (0 - F) * k], A = on(xl, 1 - cut), B = on(xr, 1 - cut), rise = (k: number) => EAVE + (RIDGE - EAVE) * k;
  slab(site, [xl, F], A, [rise(0), rise(1 - cut)], o.painted > 0 ? pale : blue); slab(site, B, [xr, F], [rise(1 - cut), rise(0)], o.painted > 0 ? blue : pale); slab(site, A, B, [rise(1 - cut), rise(1 - cut)], blue);
  const mid: V2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], ang = -Math.atan2(B[1] - A[1], B[0] - A[0]), wide = Math.hypot(B[0] - A[0], B[1] - A[1]), put = (w: number, hh: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const c = Math.cos(ang), s = Math.sin(ang), q = site.box(w, hh, d, m, mid[0] + x * c + z * s, y, mid[1] - x * s + z * c); q.rotation.y = ang; return q; };
  put(Math.min(1.9, wide - 0.6), 2.5, 0.08, glass, 0, 5.3, 0.06).castShadow = false; for (const s of [-1, 1]) put(0.28, rise(1 - cut), 0.45, blue, s * (wide / 2 - 0.1), rise(1 - cut) / 2, 0.1); put(wide - 0.5, 2.35, 0.08, new THREE.MeshStandardMaterial({ color: 0x15191b, roughness: 0.8 }), 0, 1.3, 0.05).castShadow = false; put(wide + 0.8, 0.14, 1.5, pale, 0, 2.65, 0.7); put(wide + 0.6, 0.16, 1.5, pale, 0, 0.08, 0.75);
  if (o.sign) { const p = on(xl, 0.52), q = on(xr, 0.52), s = o.painted > 0 ? p : q, m = site.add(new THREE.PlaneGeometry(3.4, 1.5), paint(), s[0], 2.1, s[1]); const e: V2 = o.painted > 0 ? [A[0] - xl, A[1] - F] : [xr - B[0], F - B[1]]; m.rotation.y = -Math.atan2(e[1], e[0]); m.position.add(new THREE.Vector3(-e[1], 0, e[0]).normalize().multiplyScalar(0.06)); m.castShadow = false; } // the painted lettering beside the way in
  site.solid((xr - xl) / 4, 3.4, -F / 2.6, (xl + xr) / 2 + (tipX - (xl + xr) / 2) * 0.3, 3.4, F * 0.66); site.solid(wide / 2 + 0.5, 3.4, 0.9, mid[0], 3.4, mid[1] - 1);

  // ---- roofs: a long one with gables, and the wedge's running out to a point
  const out = 0.75, y = EAVE - 0.02, r = RIDGE, P = (x: number, yy: number, z: number): THREE.Vector3Tuple => [x, yy, z], dy = (out * (RIDGE - EAVE)) / (D / 2);
  site.add(sheets([[P(h + 0.5, y - dy, F - D - out), P(-h - 0.5, y - dy, F - D - out), P(-h - 0.5, r, midZ), P(h + 0.5, r, midZ)], [P(-h - 0.5, y - dy, F + out), P(xl, y - dy, F + out), P(xl, r, midZ), P(-h - 0.5, r, midZ)], [P(xr, y - dy, F + out), P(h + 0.5, y - dy, F + out), P(h + 0.5, r, midZ), P(xr, r, midZ)]]), roof);
  const tip = P(tipX, RIDGE + 0.12, 1.1), top = P(tipX, RIDGE + 0.02, midZ); site.add(sheets([[P(xl - 0.6, y - dy, F + out), tip, top, P(xl, r, midZ)], [tip, P(xr + 0.6, y - dy, F + out), P(xr, r, midZ), top]]), roof);
  for (const [a, b] of [[P(xl - 0.6, y - dy, F + out), tip], [P(xr + 0.6, y - dy, F + out), tip]] as const) edge(site, trim, a, b); edge(site, trim, P(-h - 0.5, y - dy, F + out), P(xl - 0.6, y - dy, F + out)); edge(site, trim, P(xr + 0.6, y - dy, F + out), P(h + 0.5, y - dy, F + out)); edge(site, trim, P(-h - 0.5, y - dy, F - D - out), P(h + 0.5, y - dy, F - D - out));
  for (const s of [-1, 1]) { const g = new THREE.Shape(); g.moveTo(-D / 2, 0); g.lineTo(D / 2, 0); g.lineTo(0, RIDGE - EAVE - 0.05); g.closePath(); const m = site.add(metric(new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false })), pale, s * (h - (s > 0 ? 0.2 : 0)), EAVE, midZ); m.rotation.y = Math.PI / 2; for (const z of [F + out, F - D - out]) edge(site, trim, P(s * (h + 0.5), y - dy, z), P(s * (h + 0.5), r, midZ)); }

  // ---- bare earth where the cars stand, and the walk along the lawn
  for (let x = xl - 6; x <= xr + 6; x += 3) for (let z = 2; z <= 12; z += 3) site.keepClear(x, z, 2);
  for (let x = -h; x <= h; x += 5) for (let z = 14; z <= 30; z += 4) site.keepClear(x, z, 3, true); // the open lawn between the blocks
  return { door: site.stand(tipX, 3.4), root: site.finish([win, glass]), glowMats: [win, glass], palms: [], hedges: [], masts: [] };
}

/** A wall from a to b whose top runs from one height to another. */
function slab(site: Site, a: V2, b: V2, [ha, hb]: [number, number], m: THREE.Material) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, hb); s.lineTo(0, ha); s.closePath();
  const q = site.add(metric(new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.25)), m, a[0], 0, a[1]); q.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); return q;
}
function edge(site: Site, m: THREE.Material, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), mesh = site.add(new THREE.BoxGeometry(0.08, 0.3, p.distanceTo(q)), m); mesh.position.copy(p).add(q).multiplyScalar(0.5); mesh.lookAt(q.clone().applyMatrix4(site.root.matrixWorld));
}
export const board = (text: string) => new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(512, 150, (g) => { g.fillStyle = '#c2255c'; g.fillRect(0, 0, 512, 150); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 26px Arial, sans-serif'; g.fillText('Welcome to', 256, 32); g.font = '800 42px Arial, sans-serif'; text.split(' ').forEach((t, i) => g.fillText(t, 256, 72 + i * 38, 480)); g.font = '700 24px Arial, sans-serif'; g.fillText('Department', 256, 140); }) });
let lettering: THREE.MeshStandardMaterial | null = null;
const paint = () => (lettering ??= new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.35, roughness: 0.8, map: canvasTex(512, 226, (g) => { g.clearRect(0, 0, 512, 226); g.fillStyle = '#23282b'; g.font = '800 64px Arial, sans-serif'; g.textAlign = 'center'; ['TETFUND', '2009/2010', 'PROJECT'].forEach((t, i) => g.fillText(t, 256, 66 + i * 70, 500)); }) }));
