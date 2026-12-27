import * as THREE from 'three';
import { drawCrest } from './CampusGate';
import { plasterTexture } from './Textures';
import { materials } from '../render/MaterialLibrary';
import { Site, canvasTex, type SiteContext } from './Site';
import { band, paneMaterial, roofSheet, sheets, stainedConcrete, wallGeometry, type Opening } from './Masonry';
import type { Landmark } from './Library';

type V2 = [number, number];

/** The middle of the wall that stands furthest forward, looking the way the front looks. */
function gableFront(pts: V2[], face: V2) {
  let best = -Infinity, at: V2 = pts[0], n = face;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 5) return;
    let m: V2 = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], d = m[0] * face[0] + m[1] * face[1]; if (d < 0) { m = [-m[0], -m[1]]; d = -d; }
    const mid: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], out = mid[0] * face[0] + mid[1] * face[1];
    if (d > 0.9 && out > best) { best = out; at = mid; n = m; }
  });
  return { at, face: n };
}

/**
 * The School of Technology's entrance block, as the drone video of the school shows it: two storeys whose ends stand open on
 * pale-blue columns with the stairs in them, stepped shoulders, a white gable with the blue board between two crests over two groups of
 * three arched louvres, and the deep flat porch lettered ADMIN BLOCK that cars drive under. East of it the ribbed three-storey wings (drawn
 * by the building pass, look `ribs`), tied together by open galleries on three floors. `lot`: the car park in front.
 */
export function buildSchoolOfTech(ctx: SiteContext, pts: V2[], facing: V2, wings: V2[][], lot: V2[] | null): Landmark {
  const f = gableFront(pts, facing), site = new Site(ctx, 'school-of-technology', f.at, f.face);
  const L = pts.map((p) => site.local(p));
  const C = 5.15, S = [Math.min(...L.filter((p) => p[1] > -6).map((p) => p[0])), Math.max(...L.filter((p) => p[1] > -6).map((p) => p[0]))]; // shoulders: left (east) and right as you face it
  const E = [Math.min(...L.map((p) => p[0])), Math.max(...L.map((p) => p[0]))], ZB = -16, ZR = Math.min(...L.map((p) => p[1]));
  const ZS = -4.35, ZE = -7.1, UP = 3.35, EAVE = 6.4, TOP = 7.45, APEX = 9.9, slope = (APEX - TOP) / 9.2;

  const white = new THREE.MeshStandardMaterial({ map: plasterTexture('#dcdfda', 141), roughness: 0.88 });
  const old = new THREE.MeshStandardMaterial({ map: stainedConcrete('#cfd1cb', 142, 0.8), roughness: 0.92 });
  const deck = new THREE.MeshStandardMaterial({ map: stainedConcrete('#8f948f', 143, 1), roughness: 0.95 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xa9c9d3, roughness: 0.72 }), ceiling = new THREE.MeshStandardMaterial({ color: 0xdfe3e2, roughness: 0.9 });
  const roof = roofSheet('#7fa9c4', 144);
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.8 });
  const brown = new THREE.MeshStandardMaterial({ color: 0x7a3526, roughness: 0.6 });
  const earth = new THREE.MeshStandardMaterial({ color: 0x9c4d2c, roughness: 0.95 });
  const stone = new THREE.MeshStandardMaterial({ map: stainedConcrete('#a9a69c', 145, 0.6), roughness: 0.95 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xa4a9ab, roughness: 0.5, metalness: 0.6 });
  const wide = paneMaterial({ cols: 3, rows: 2, open: 2, seed: 3, lit: 0.6 }), slim = paneMaterial({ cols: 2, rows: 2, open: 1, seed: 4, lit: 0.5 }), vent = paneMaterial({ cols: 4, rows: 1, seed: 5, lit: 0.6 });
  const louvre = paneMaterial({ cols: 1, rows: 3, louvre: true, frame: '#b9d3da', seed: 6 }), entry = paneMaterial({ cols: 6, rows: 3, seed: 7 });

  /** a wall with its windows, set in place; `turn` in quarter turns */
  const wall = (w: number, h: number, x: number, y: number, z: number, wins: (Opening & { m: THREE.Material })[], turn = 0, gable = 0, m: THREE.Material = white) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = turn * Math.PI / 2; site.root.add(g);
    site.add(wallGeometry(w, h, 0.24, wins, gable), m, 0, 0, 0, g);
    for (const o of wins) site.add(new THREE.PlaneGeometry(o.w, o.h), o.m, o.x, o.y + o.h / 2, -0.19, g).castShadow = false;
    for (const o of wins) if (o.m !== vent && o.m !== louvre && o.m !== dark && o.m !== entry && o.m !== brown) site.add(new THREE.BoxGeometry(o.w + 0.2, 0.08, 0.2), old, o.x, o.y - 0.05, 0.04, g).castShadow = false;
    return g;
  };
  const set = (x: number, y: number, m: THREE.Material, w: number): (Opening & { m: THREE.Material })[] => [{ x, y, w, h: 1.2, m }, { x, y: y + 1.45, w, h: 0.3, m: vent }];

  // ---- the two ends, open below
  for (const k of [0, 1]) {
    const s = k ? 1 : -1, x0 = Math.abs(S[k]), x1 = Math.abs(E[k]), w = x1 - x0, mx = s * (x0 + x1) / 2, d = ZE - ZB, mz = (ZE + ZB) / 2;
    site.box(w, 0.36, d, old, mx, UP - 0.18, mz);
    const wins = [...set(-w * 0.22, 0.9, wide, 2.3), ...set(w * 0.06, 0.9, slim, 1.1), ...set(w * 0.34, 0.9, slim, 1.1)];
    wall(w, EAVE - UP, mx, UP, ZE, wins); wall(w, EAVE - UP, mx, UP, ZB, wins, 2);
    wall(d, EAVE - UP, s * x1, UP, mz, set(1.6, 0.9, wide, 2.3), s);
    for (const z of [ZE + 0.2, ZB - 0.2]) site.add(band(w + 0.4, TOP - EAVE + 0.25, 0.5), old, mx + s * 0.2, (TOP + EAVE) / 2 - 0.05, z);
    site.add(band(d + 0.9, TOP - EAVE + 0.25, 0.5), old, s * (x1 + 0.2), (TOP + EAVE) / 2 - 0.05, mz).rotation.y = Math.PI / 2;
    site.solid(w / 2, (TOP - UP) / 2, d / 2, mx, (TOP + UP) / 2, mz);
    for (const x of [x1 - 0.25, (x0 + x1) / 2 + 0.3, x0 + 0.3]) for (const z of [ZE - 0.05, ZB + 0.05]) site.box(0.42, UP, 0.42, pale, s * x, UP / 2, z, true);
    site.box(w, 0.16, d + 0.6, stone, mx, 0.08, mz);
    // the stairs go up towards the back beside the shoulder
    const sx = s * (x0 + 1.25);
    for (let i = 0; i < 11; i++) site.box(1.7, 0.31, 0.32, stone, sx, 0.31 * i + 0.155, ZE - 1.2 - i * 0.3);
    for (const e of [-1, 1]) { const rail = site.box(0.06, 0.06, 4.6, steel, sx + e * 0.85, 2.55, ZE - 2.8); rail.rotation.x = Math.atan2(3.4, 3.3); }
    site.solid(0.9, 1.6, 1.7, sx, 1.6, ZE - 3); site.box(1.9, UP, 0.2, white, sx, UP / 2, ZE - 4.75, true);
  }
  // ---- shoulders and middle: solid down to the ground
  for (const k of [0, 1]) {
    const s = k ? 1 : -1, x1 = Math.abs(S[k]), w = x1 - C, mx = s * (C + x1) / 2, edge = APEX - x1 * slope - 0.12, inner = APEX - C * slope - 0.12;
    const door: Opening & { m: THREE.Material } = { x: -s * w * 0.18, y: 0, w: 1, h: 2.2, m: brown };
    wall(w, edge, mx, 0, ZS, [door, { x: s * w * 0.24, y: 1.2, w: 1.1, h: 1, m: slim }, ...set(0, UP + 0.75, wide, Math.min(2.2, w - 0.9))]);
    // the sloping piece on top, and the return beside the end
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(-s * w / 2, inner - edge)]);
    site.add(new THREE.ExtrudeGeometry(tri, { depth: 0.24, bevelEnabled: false }), white, mx, edge, ZS - 0.24);
    site.box(0.24, edge, ZS - ZB, white, s * (x1 - 0.12), edge / 2, (ZS + ZB) / 2); site.box(w, edge, 0.24, white, mx, edge / 2, ZB + 0.12);
    site.add(band(w + 0.3, 0.55, 0.34), old, mx, UP - 0.1, ZS + 0.08); site.box(w, 0.85, 0.5, earth, mx, 0.42, ZS + 0.25);
    site.solid(w / 2, edge / 2, (ZS - ZB) / 2, mx, edge / 2, (ZS + ZB) / 2);
  }
  const gableY = APEX - C * slope;
  const arches: (Opening & { m: THREE.Material })[] = [];
  for (const s of [-1, 1]) for (const i of [-1, 0, 1]) arches.push({ x: s * 2.08 + i * 0.68, y: 4.95, w: 0.48, h: 2.2, arch: true, m: louvre });
  wall(C * 2 + 0.3, gableY, 0, 0, 0.05, [{ x: 0, y: 0, w: 6.4, h: 2.75, m: entry }, ...arches], 0, C * slope);
  for (const s of [-1, 1]) for (const i of [-1.5, -0.5, 0.5, 1.5]) site.box(0.15, 3.6, 0.5, pale, s * 2.08 + i * 0.68, 5.2, 0.28);
  for (const s of [-1, 1]) site.box(0.24, gableY, -ZS, white, s * (C - 0.1), gableY / 2, ZS / 2);
  site.solid(C, gableY / 2, -ZR / 2, 0, gableY / 2, ZR / 2);
  const rw = Math.min(Math.abs(S[0]), Math.abs(S[1])) - 1; // the block goes on behind the ends
  wall(rw * 2, APEX - rw * slope - 0.1, 0, 0, ZR, [...set(-rw * 0.6, 0.9, wide, 2.3), ...set(rw * 0.6, 0.9, wide, 2.3), ...set(-rw * 0.6, UP + 0.75, wide, 2.3), ...set(0, UP + 0.75, wide, 2.3), ...set(rw * 0.6, UP + 0.75, wide, 2.3), { x: 0, y: 0, w: 1.8, h: 2.3, m: brown }], 2, rw * slope);
  for (const s of [-1, 1]) site.box(0.24, APEX - rw * slope - 0.1, ZB - ZR, white, s * (rw - 0.12), (APEX - rw * slope - 0.1) / 2, (ZB + ZR) / 2);
  site.solid(rw, 3.6, (ZB - ZR) / 2, 0, 3.6, (ZB + ZR) / 2);

  // ---- roofs: the long one with its ridge along the block, the low cross gable over the middle
  const y = (x: number) => APEX + 0.1 - Math.abs(x) * slope, mz = (ZE + ZB) / 2, ridge = TOP - 0.25 + (ZE - ZB) / 2 * slope;
  const long: Parameters<typeof sheets>[0] = [];
  long.push([[E[0], TOP - 0.25, ZE], [E[1], TOP - 0.25, ZE], [E[1], ridge, mz], [E[0], ridge, mz]], [[E[1], TOP - 0.25, ZB], [E[0], TOP - 0.25, ZB], [E[0], ridge, mz], [E[1], ridge, mz]]);
  for (const s of [-1, 1]) {
    const a = s < 0 ? S[0] : S[1], e = a + s * 0.35;
    long.push([[s * (C + 0.35), y(C + 0.35), 0.45], [s * (C + 0.35), y(C + 0.35), ZS + 0.4], [0, y(0), ZS + 0.4], [0, y(0), 0.45]]);
    long.push([[e, y(e), ZS + 0.4], [e, y(e), ZB], [0, y(0), ZB], [0, y(0), ZS + 0.4]]);
    long.push([[s * (rw + 0.35), y(rw + 0.35), ZB], [s * (rw + 0.35), y(rw + 0.35), ZR - 0.4], [0, y(0), ZR - 0.4], [0, y(0), ZB]]);
  }
  site.add(sheets(long), roof);
  // painted boards along the edges of the sheets
  const board2 = (x0: number, x1: number, z: number) => { const a = [x0, y(x0)], b = [x1, y(x1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]), m = site.box(len, 0.3, 0.06, pale, (x0 + x1) / 2, (a[1] + b[1]) / 2 - 0.1, z); m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); };
  for (const s of [-1, 1]) { board2(0, s * (C + 0.35), 0.47); board2(s * C, (s < 0 ? S[0] : S[1]) + s * 0.35, ZS + 0.42); board2(0, s * (rw + 0.35), ZR - 0.42); board2(s * rw, (s < 0 ? S[0] : S[1]) + s * 0.35, ZB - 0.02); }
  for (const s of [-1, 1]) { const g = new THREE.Shape([new THREE.Vector2(-(ZE - ZB) / 2, 0), new THREE.Vector2((ZE - ZB) / 2, 0), new THREE.Vector2(0, ridge - TOP + 0.2)]); site.add(new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }).rotateY(Math.PI / 2), white, s < 0 ? E[0] : E[1] - 0.2, TOP - 0.25, mz); }
  site.solid((E[1] - E[0]) / 2, 0.4, (ZE - ZB) / 2, (E[0] + E[1]) / 2, TOP + 0.2, mz);

  // ---- the board and the two crests
  const board = new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.04, map: canvasTex(512, 268, (g) => {
    g.fillStyle = '#eef0ee'; g.fillRect(0, 0, 512, 268); g.fillStyle = '#1d64ad'; g.fillRect(9, 9, 494, 250); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 74px Arial, sans-serif'; g.fillText('SCHOOL OF', 256, 82, 420); g.font = '900 84px Arial, sans-serif'; g.fillText('TECHNOLOGY', 256, 182, 470);
  }) });
  site.box(2.4, 1.26, 0.1, board, 0, 8.32, 0.12);
  const crest = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => drawCrest(g, 64, 60, 116)), transparent: true, alphaTest: 0.4, roughness: 0.6 });
  for (const x of [-2.2, 2.2]) site.add(new THREE.PlaneGeometry(0.95, 0.95), crest, x, 8.2, 0.09).castShadow = false;

  // ---- the porch cars drive under
  const PW = 11.8, PZ = 11.2, floor = 3.3;
  site.add(band(PW - 0.2, 0.2, PZ - 0.1), deck, 0, floor + 0.12, PZ / 2 + 0.05); site.box(PW - 0.3, 0.05, PZ - 0.2, ceiling, 0, floor, PZ / 2);
  for (const z of [PZ - 0.55, 7.3, 4]) site.box(PW - 0.4, 0.22, 0.3, ceiling, 0, floor - 0.1, z);
  const lettered = new THREE.MeshStandardMaterial({ roughness: 0.92, map: (() => { const base = stainedConcrete('#cfd1cb', 146, 0.9).image as HTMLCanvasElement; return canvasTex(1024, 96, (g) => {
    for (let x = 0; x < 1024; x += 348) g.drawImage(base, x, 0, 348, 96); g.fillStyle = '#8f9796'; g.font = '800 44px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A D M I N   B L O C K', 512, 52);
  }); })() });
  site.box(PW, 1.12, 0.2, lettered, 0, floor + 0.52, PZ);
  for (const s of [-1, 1]) site.add(band(PZ, 1.12, 0.2), old, s * (PW / 2 - 0.1), floor + 0.52, PZ / 2).rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) for (const z of [PZ - 0.55, 7.3, 4, 0.9]) site.box(0.44, floor, 0.44, pale, s * 5.2, floor / 2, z, true);
  site.solid(PW / 2, 0.55, PZ / 2, 0, floor + 0.55, PZ / 2);
  site.pave(materials.get('paversGrey', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'senate'), PW - 0.6, 0, PZ + 3); // the blocks of the car park run on under it
  for (let x = -7; x <= 7; x += 2) for (let z = 0; z <= PZ + 12; z += 2) site.keepClear(x, z, 1.6);
  for (const s of [-1, 1]) { // two fan-shaped beds at the doors
    const fan = new THREE.Shape(); fan.moveTo(0, 0); fan.absarc(0, 0, 1.9, 0, Math.PI / 2, false); fan.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(fan, { depth: 0.24, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2); if (s < 0) g.scale(-1, 1, 1).computeVertexNormals();
    site.add(g, earth, s * 2.9, 0.26, 0.35).material = new THREE.MeshStandardMaterial({ color: 0x6e4a33, roughness: 1, side: THREE.DoubleSide });
  }

  // ---- open galleries on three floors along the ends of the wings
  if (wings.length) galleries(ctx, site, wings, { old, pale, deck, under: ceiling, steel, stone });

  // ---- a lawn before the front wing: kerb, clipped yellow hedge, dancers in bronze
  const hedges: Landmark['hedges'] = [];
  if (lot) edgeOfTheLot(ctx, site, lot, hedges);
  dancers(site, -46, 2.5);
  const lit = [wide, slim, vent, louvre, entry];
  return { door: site.stand(2.4, 5.6), root: site.finish(lit), glowMats: lit, palms: [], hedges, masts: [] };
}

type Mats = Record<'old' | 'pale' | 'deck' | 'under' | 'steel' | 'stone', THREE.MeshStandardMaterial>;

function galleries(ctx: SiteContext, main: Site, wings: V2[][], m: Mats) {
  // the ends nearest the entrance block lie on one line; walk down it from the front
  const ends = wings.map((w) => { const l = w.map((p) => ({ p, x: main.local(p)[0], z: main.local(p)[1] })).sort((a, b) => b.x - a.x).slice(0, 2).sort((a, b) => b.z - a.z); return [l[0].p, l[1].p]; })
    .filter((e) => { const x = main.local(e[0])[0]; return x > -27 && x < -14; }).sort((a, b) => main.local(b[0])[1] - main.local(a[0])[1]);
  if (!ends.length) return;
  const a = ends[0][0], b = ends[ends.length - 1][1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u: V2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const side: V2 = [-u[1], u[0]], toMain = main.world(0, -10), out: V2 = (toMain[0] - a[0]) * side[0] + (toMain[1] - a[1]) * side[1] > 0 ? side : [-side[0], -side[1]];
  const g = new Site(ctx, 'tech-galleries', a, out), run = Math.sign(g.local(b)[0]), D = 3.4, H = 10.35, x0 = 1.4;
  const span = (p: number, q: number, y: number, z: number, h: number, d: number, mat: THREE.Material) => { if (q - p > 0.4) g.add(band(q - p, h, d), mat, run * (p + q) / 2, y, z); };
  for (const y of [3.3, 6.6]) span(x0, len, y - 0.12, D / 2, 0.26, D, m.stone);
  span(x0 - 0.3, len + 0.3, H, D / 2 + 0.1, 0.3, D + 0.6, m.deck); for (const y of [3.16, 6.46, 10.13]) span(x0, len, y, D / 2, 0.04, D - 0.1, m.under); span(x0 - 0.3, len + 0.3, H - 0.15, D + 0.3, 0.75, 0.2, m.old);
  for (const y of [3.3, 6.6]) { span(x0, len, y + 0.42, D - 0.05, 1.05, 0.14, m.old); span(x0, len, y + 1.1, D - 0.05, 0.05, 0.05, m.steel); g.add(band(D, 1.05, 0.14), m.old, run * x0, y + 0.42, D / 2).rotation.y = Math.PI / 2; }
  for (let x = x0 + 0.2; x < len + 0.2; x += (len - x0) / Math.round((len - x0) / 4.2)) g.box(0.34, H, 0.38, m.pale, run * x, H / 2, D - 0.1, true);
  span(x0, len, 0.07, D / 2, 0.14, D + 0.3, m.stone);
  // between the wings the inner side is open too
  for (let i = 0; i < ends.length - 1; i++) {
    const p = Math.abs(g.local(ends[i][1])[0]), q = Math.abs(g.local(ends[i + 1][0])[0]);
    for (const y of [3.3, 6.6]) { span(p, q, y + 0.42, 0.05, 1.05, 0.14, m.old); span(p, q, y + 1.1, 0.05, 0.05, 0.05, m.steel); }
  }
  // one flight showing on each floor at the front end
  for (const y of [0, 3.3, 6.6]) if (y < 6.6) for (let i = 0; i < 11; i++) g.box(0.32, 0.3, 1.5, m.stone, run * (x0 + 1 + i * 0.3), y + 0.3 * i + 0.15, 0.95);
  g.solid(1.8, 1.6, 0.8, run * (x0 + 2.6), 1.6, 0.95);
  for (let t = 0; t <= len; t += 2.5) g.keepClear(run * t, D / 2, 2.6);
  g.finish();
}

/** Black and white kerb round the front of the car park, with a clipped yellow hedge along the lawn. */
function edgeOfTheLot(ctx: SiteContext, site: Site, lot: V2[], hedges: Landmark['hedges']) {
  const black = new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.85 }), white = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.85 });
  const mid: V2 = [lot.reduce((s, p) => s + p[0], 0) / lot.length, lot.reduce((s, p) => s + p[1], 0) / lot.length];
  let n = 0;
  lot.forEach((p, i) => {
    const q = lot[(i + 1) % lot.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.5) return;
    const u: V2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]; let o: V2 = [-u[1], u[0]]; if (o[0] * (mid[0] - p[0]) + o[1] * (mid[1] - p[1]) > 0) o = [-o[0], -o[1]];
    for (let t = 0.5; t < len; t += 1) {
      const x = p[0] + u[0] * t, z = p[1] + u[1] * t, l = site.local([x, z]);
      if (Math.abs(l[0]) < 7 && l[1] < 16) continue; // the way in under the porch
      if (ctx.isRoad?.(x + o[0] * 1.2, z + o[1] * 1.2) || ctx.isBuilding?.(x + o[0], z + o[1])) continue;
      const a = site.local([x + u[0], z + u[1]]);
      site.box(0.98, 0.24, 0.18, n++ % 2 ? white : black, l[0], 0.1, l[1]).rotation.y = Math.atan2(-(a[1] - l[1]), a[0] - l[0]);
      const h: V2 = [x + o[0] * 1.3, z + o[1] * 1.3];
      if (l[0] < -6 && l[1] < 26 && Math.floor(t) % 2 === 0 && n % 22 > 1) { hedges.push([h[0], h[1], Math.atan2(-u[1], u[0])]); ctx.lawn(h[0], h[1], 1.5); }
    }
  });
  for (let x = -76; x < -8; x += 3) for (let z = -2; z < 14; z += 3) { const w = site.world(x, z); if (!ctx.isRoad?.(w[0], w[1])) ctx.lawn(w[0], w[1], 2.2); }
}

/** Three dancers in bronze on a white plinth. */
function dancers(site: Site, x: number, z: number) {
  const bronze = new THREE.MeshStandardMaterial({ color: 0x3a332b, roughness: 0.4, metalness: 0.7 }), stone = new THREE.MeshStandardMaterial({ map: plasterTexture('#d9dad4', 147), roughness: 0.9 });
  site.box(2.5, 1.3, 1.9, stone, x, 0.65, z); site.box(2.7, 0.12, 2.1, stone, x, 1.32, z); site.solid(1.35, 1.6, 1, x, 1.6, z); site.keepClear(x, z, 4, true);
  const bone = (g: THREE.Group, p: THREE.Vector3Tuple, q: THREE.Vector3Tuple, r: number, r2 = r * 0.8) => {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), len = a.distanceTo(b), m = site.add(new THREE.CylinderGeometry(r2, r, len, 9), bronze, 0, 0, 0, g);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    site.add(new THREE.SphereGeometry(r, 9, 7), bronze, ...p, g); site.add(new THREE.SphereGeometry(r2, 9, 7), bronze, ...q, g);
  };
  [[-0.85, 0.2, 0.5, 1], [0.05, -0.35, 0, -1], [0.9, 0.25, -0.5, 1]].forEach(([dx, dz, turn, s]) => {
    const g = new THREE.Group(); g.position.set(x + dx, 1.38, z + dz); g.rotation.y = turn; g.scale.setScalar(1.35); site.root.add(g);
    bone(g, [0.16 * s, 0.05, 0.1], [0.2 * s, 0.48, 0.26], 0.075); bone(g, [0.2 * s, 0.48, 0.26], [0.09 * s, 0.92, 0], 0.1); // bent knee, stepping
    bone(g, [-0.14 * s, 0.05, -0.12], [-0.1 * s, 0.5, -0.02], 0.075); bone(g, [-0.1 * s, 0.5, -0.02], [-0.08 * s, 0.92, 0], 0.1);
    bone(g, [0, 0.95, 0], [0.03 * s, 1.42, 0.12], 0.16, 0.18);
    bone(g, [0.2 * s, 1.42, 0.12], [0.44 * s, 1.62, 0.24], 0.06); bone(g, [0.44 * s, 1.62, 0.24], [0.36 * s, 1.95, 0.3], 0.05); // one arm up
    bone(g, [-0.17 * s, 1.4, 0.12], [-0.42 * s, 1.18, 0.2], 0.06); bone(g, [-0.42 * s, 1.18, 0.2], [-0.3 * s, 1.0, 0.44], 0.05); // the other on the hip
    site.add(new THREE.SphereGeometry(0.13, 12, 10), bronze, 0.05 * s, 1.68, 0.16, g);
    site.add(new THREE.CylinderGeometry(0.17, 0.27, 0.42, 10), bronze, 0, 0.82, 0.01, g); // wrapper
  });
}
