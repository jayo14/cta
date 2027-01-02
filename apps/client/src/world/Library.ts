import * as THREE from 'three';
import { plasterTexture } from './Textures';
import { materials } from '../render/MaterialLibrary';
import { drawCrest } from './CampusGate';
import { Site, canvasTex, latticeMast, type SiteContext } from './Site';

type V2 = [number, number];
export type LibraryContext = SiteContext;

export interface Landmark {
  /** where somebody waits for you: at its real door, looking out */
  door: { x: number; z: number; yaw: number };
  root: THREE.Group;
  glowMats: THREE.MeshStandardMaterial[];
  /** Extra palm positions for the vegetation pass. */
  palms: V2[];
  /** and of clipped hedge, two metres a piece, with its turn */
  hedges: [x: number, z: number, yaw: number][];
  /** bushes clipped to balls, and low yellow ones */
  balls?: V2[];
  /** groves of whistling pine */
  pines?: V2[];
  /** and of tall narrow trees */
  masts: V2[];
}

/** The four sides of the smallest rectangle round a footprint: middle, outward normal, length. */
function sides(pts: V2[]) {
  let best = { area: Infinity, u: [1, 0] as V2, lo: [0, 0] as V2, hi: [0, 0] as V2 };
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.5) return;
    const u: V2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const a = pts.map((v) => v[0] * u[0] + v[1] * u[1]), b = pts.map((v) => -v[0] * u[1] + v[1] * u[0]);
    const lo: V2 = [Math.min(...a), Math.min(...b)], hi: V2 = [Math.max(...a), Math.max(...b)], area = (hi[0] - lo[0]) * (hi[1] - lo[1]);
    if (area < best.area) best = { area, u, lo, hi };
  });
  const { u, lo, hi } = best, n: V2 = [-u[1], u[0]];
  const at = (a: number, b: number): V2 => [a * u[0] + b * n[0], a * u[1] + b * n[1]];
  const ma = (lo[0] + hi[0]) / 2, mb = (lo[1] + hi[1]) / 2, w = hi[0] - lo[0], d = hi[1] - lo[1];
  return [
    { mid: at(ma, hi[1]), n, len: w, deep: d }, { mid: at(ma, lo[1]), n: [-n[0], -n[1]] as V2, len: w, deep: d },
    { mid: at(hi[0], mb), n: u, len: d, deep: w }, { mid: at(lo[0], mb), n: [-u[0], -u[1]] as V2, len: d, deep: w },
  ];
}

/** The side whose middle the walk leads up to, with open ground in front. */
function entrance(ctx: SiteContext, pts: V2[]) {
  let best = -Infinity, front = sides(pts)[0];
  for (const s of sides(pts)) {
    const np = ctx.roads.nearestPoint(s.mid[0] + s.n[0] * 3, s.mid[1] + s.n[1] * 3);
    let blocked = 0;
    if (ctx.isBuilding) for (let t = 4; t <= 32; t += 2) for (const o of [-6, 0, 6])
      if (ctx.isBuilding(s.mid[0] + s.n[0] * t - s.n[1] * o, s.mid[1] + s.n[1] * t + s.n[0] * o)) blocked++;
    const score = -(np ? np.d : 100) / 60 - blocked * 0.5;
    if (score > best) { best = score; front = s; }
  }
  return front;
}

/** Follows the road graph from the entrance to the first junction, or for `reach` metres. */
function walkFrom(ctx: SiteContext, p: V2, reach: number): V2[] {
  const { nodes, edges } = ctx.roads;
  let at = -1, d = 12;
  nodes.forEach((n, i) => { const k = Math.hypot(n.x - p[0], n.z - p[1]); if (k < d) { d = k; at = i; } });
  const line: V2[] = []; let last = -1, run = 0;
  while (at >= 0 && run < reach) {
    line.push([nodes[at].x, nodes[at].z]);
    const on: number[] = nodes[at].edges.filter((e) => e !== last);
    if (line.length > 1 && on.length !== 1) break;
    if (!on.length) break;
    last = on[0]; run += edges[last].len; at = ctx.roads.other(last, at);
  }
  return line;
}

/**
 * The Library Complex, from the drone video of the school and the Commons photo "LASPOTECH LIBRARY COMPLEX" (looked at, not copied):
 * three pale-grey storeys behind walls of pierced screen blocks, a wide low roof whose gable faces the front, a recessed centre with
 * tall panels and the crest over a scalloped canopy, a red-and-white mast at the corner, and a long paved walk between clipped hedges.
 * The walls themselves are drawn by the building pass (wall style `libraryGrey`; the recess is in the footprint, campus-2026.json).
 */
export function buildLibrary(ctx: SiteContext, pts: V2[], height: number): Landmark {
  const f = entrance(ctx, pts), W = f.len, D = f.deep, H = height;
  const site = new Site(ctx, 'library-complex', f.mid, f.n);
  const RW = 10.4, RD = 4.5; // the recess

  const pale = new THREE.MeshStandardMaterial({ map: plasterTexture('#c3c6c3', 71), roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ map: plasterTexture('#e2e3de', 72), roughness: 0.85 });
  const stone = new THREE.MeshStandardMaterial({ map: plasterTexture('#b5b0a4', 73), roughness: 0.92 });
  const pane = canvasTex(64, 64, (g) => { // sky at the top, the dark of the room below
    const q = g.createLinearGradient(0, 0, 14, 64); q.addColorStop(0, '#83959d'); q.addColorStop(0.4, '#4c5c64'); q.addColorStop(0.42, '#35434a'); q.addColorStop(1, '#1b2429');
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  });
  const glass = new THREE.MeshStandardMaterial({ map: pane, roughness: 0.18, metalness: 0.3, emissive: 0xffdcaa, emissiveIntensity: 0 });
  glass.userData.nightGlow = 0.42;
  const unlit = new THREE.MeshStandardMaterial({ map: pane, roughness: 0.18, metalness: 0.3 });
  const sheet = new THREE.MeshStandardMaterial({ map: canvasTex(128, 8, (g) => {
    g.fillStyle = '#a29a87'; g.fillRect(0, 0, 128, 8);
    for (let x = 0; x < 128; x += 16) { g.fillStyle = '#847d6c'; g.fillRect(x, 0, 3, 8); g.fillStyle = '#b5ae9c'; g.fillRect(x + 3, 0, 2, 8); }
  }), roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide });
  sheet.map!.wrapS = sheet.map!.wrapT = THREE.RepeatWrapping;
  const lime = new THREE.MeshStandardMaterial({ color: 0x8d9a2a, roughness: 1, flatShading: true });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x3f3a33, roughness: 0.42, metalness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9da2a5, roughness: 0.45, metalness: 0.7 });
  const mastRed = new THREE.MeshStandardMaterial({ color: 0xa8362a, roughness: 0.6 }), mastWhite = new THREE.MeshStandardMaterial({ color: 0xd9d6cd, roughness: 0.6 });

  // ---- ground floor: solid wall with a ribbon of dark windows, all the way round (the storeys above are screens)
  const ribbon = (len: number, x: number, z: number, turn: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn; site.root.add(g);
    site.add(new THREE.BoxGeometry(len, 3.05, 0.16), pale, 0, 1.52, 0.02, g);
    for (const [y, d] of [[3.5, 0.6], [7.25, 0.4], [H - 0.15, 0.3]]) site.add(new THREE.BoxGeometry(len + 0.02, 0.26, d), white, 0, y, d / 2 - 0.05, g);
    const n = Math.max(1, Math.round(len / 4)), w = len / n;
    for (let i = 0; i < n; i++) {
      const cx = -len / 2 + (i + 0.5) * w;
      site.add(new THREE.BoxGeometry(w - 0.5, 1.35, 0.1), (i * 7 + Math.round(x)) % 5 < 2 ? unlit : glass, cx, 1.95, 0.09, g).castShadow = false;
      for (const k of [-1 / 6, 1 / 6]) site.add(new THREE.BoxGeometry(0.05, 1.35, 0.06), white, cx + k * (w - 0.5) * 1, 1.95, 0.13, g).castShadow = false;
      site.add(new THREE.BoxGeometry(w - 0.3, 0.1, 0.24), white, cx, 1.22, 0.12, g).castShadow = false;
    }
  };
  const wing = (W - RW) / 2;
  for (const s of [-1, 1]) {
    ribbon(wing, s * (RW / 2 + wing / 2), 0, 0);
    ribbon(D, s * W / 2, -D / 2, s * Math.PI / 2);
  }
  ribbon(W, 0, -D, Math.PI);

  // ---- the roof: two wide slopes, ridge running back from the front, set back over the recess
  const eave = H + 0.15, pitch = 0.165, over = 0.7, rise = (x: number) => eave + (W / 2 - Math.abs(x)) * pitch;
  const tops = { pos: [] as number[], uv: [] as number[] }, ends = { pos: [] as number[], uv: [] as number[] }; // the sheets, and the pale boarding of the gables
  const quad = (a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, c: THREE.Vector3Tuple, d: THREE.Vector3Tuple, along: 0 | 2, to = tops) => {
    for (const p of [a, b, c, a, c, d]) { to.pos.push(...p); to.uv.push(p[along] / 2, p[1] / 4); }
  };
  for (const s of [-1, 1]) {
    const e = s * (W / 2 + over), r = s * RW / 2;
    quad([e, rise(e), over], [r, rise(r), over], [r, rise(r), -D - over], [e, rise(e), -D - over], 2);
    quad([r, rise(r) - 0.5, over - RD], [0, rise(0) - 0.5, over - RD], [0, rise(0) - 0.5, -D - over], [r, rise(r) - 0.5, -D - over], 2);
    // ribbed gable ends, front and back, and the cheeks where the roof steps back over the recess
    quad([e, eave - 0.25, over], [r, eave - 0.25, over], [r, rise(r), over], [e, rise(e), over], 0, ends);
    quad([r, eave - 0.25, over - RD], [0, eave - 0.25, over - RD], [0, rise(0) - 0.5, over - RD], [r, rise(r) - 0.5, over - RD], 0, ends);
    quad([r, eave - 0.25, over], [r, eave - 0.25, over - RD], [r, rise(r), over - RD], [r, rise(r), over], 2, ends);
    quad([e, eave - 0.25, -D - over], [0, eave - 0.25, -D - over], [0, rise(0), -D - over], [e, rise(e), -D - over], 0, ends);
  }
  const gable = new THREE.MeshStandardMaterial({ map: plasterTexture('#b9bdba', 74), roughness: 0.85, side: THREE.DoubleSide });
  for (const [o, m] of [[tops, sheet], [ends, gable]] as const) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.computeVertexNormals(); site.add(g, m);
  }
  site.solid(W / 2, 0.5, D / 2, 0, H + 0.4, -D / 2);
  // water tanks and dishes in the well behind the ridge
  for (const [x, z] of [[-1.6, -D * 0.62], [0.9, -D * 0.62]]) site.add(new THREE.CylinderGeometry(0.95, 1, 2, 14), bronze, x, rise(x) + 0.7, z);

  // ---- the recessed centre
  const back = -RD;
  site.box(RW - 0.02, H, 0.1, pale, 0, H / 2, back + 0.06);
  site.box(RW - 0.5, 0.85, 0.1, glass, 0, H - 0.75, back + 0.14);
  for (const x of [-2.75, 0, 2.75]) site.box(1.95, H - 6.9, 0.5, white, x, H - 1.35 - (H - 6.9) / 2, back + 0.36);
  for (const x of [-1.38, 1.38]) site.box(0.6, H - 6.9, 0.08, glass, x, H - 1.35 - (H - 6.9) / 2, back + 0.14);
  for (const x of [-2.7, 2.7]) { site.box(1.7, 1.5, 0.1, white, x, 4.75, back + 0.14); site.box(1.5, 1.3, 0.1, glass, x, 4.75, back + 0.18); }
  const crest = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => drawCrest(g, 64, 60, 116)), transparent: true, alphaTest: 0.4, roughness: 0.6 });
  site.add(new THREE.PlaneGeometry(1.25, 1.25), crest, 0, 4.8, back + 0.2).castShadow = false;
  // doors behind white grilles
  site.box(6.6, 2.7, 0.1, glass, 0, 1.75, back + 0.16);
  for (let x = -3.1; x <= 3.1; x += 0.62) site.box(0.06, 2.7, 0.06, white, x, 1.75, back + 0.26).castShadow = false;

  // the scalloped canopy, on white posts
  const CW = RW + 0.6, z1 = 1.5, folds = 5, fw = CW / folds, CY = 3.25;
  const shell = new THREE.Shape(); shell.moveTo(-CW / 2, 0);
  const arc = (y: number, back: boolean) => { for (let i = 0; i < folds * 6; i++) { const k = (i + 1) / (folds * 6), x = back ? CW / 2 - k * CW : -CW / 2 + k * CW; shell.lineTo(x, y + Math.abs(Math.sin((x + CW / 2) / fw * Math.PI)) * 0.5); } };
  arc(0, false); shell.lineTo(CW / 2, 0.16); arc(0.16, true); shell.closePath();
  site.add(new THREE.ExtrudeGeometry(shell, { depth: z1 - back, bevelEnabled: false, curveSegments: 1 }), white, 0, CY, back);
  for (const s of [-1, 1]) for (const z of [z1 - 0.3, -1.6]) site.box(0.26, CY, 0.26, white, s * (CW / 2 - 0.35), CY / 2, z, true);
  const board = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.05, map: canvasTex(1024, 200, (g) => {
    g.fillStyle = '#bcd6ea'; g.fillRect(0, 0, 1024, 200); g.strokeStyle = '#1f4f9a'; g.lineWidth = 12; g.strokeRect(6, 6, 1012, 188);
    g.fillStyle = '#12397a'; g.font = '800 104px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LIBRARY COMPLEX', 512, 104, 960);
  }) });
  site.box(4.6, 0.9, 0.08, board, 0, CY + 1.05, z1 - 0.5);
  for (const x of [-2.1, 2.1]) site.box(0.06, 0.7, 0.06, steel, x, CY + 0.4, z1 - 0.55).castShadow = false;

  // the front lawn has no trees but the palms
  for (let x = -24; x <= 26; x += 3) for (let z = 1; z <= 24; z += 3) site.keepClear(x, z, 2.2, true);

  // steps in the middle, a ramp either side between low walls, planters of clipped yellow shrub
  for (let i = 0; i < 3; i++) site.box(4.2, 0.14, z1 - back - i * 0.4, stone, 0, 0.07 + i * 0.14, (z1 + back) / 2 + (3 - i) * 0.2);
  for (const s of [-1, 1]) {
    for (const x of [2.5, 4.5]) site.box(0.22, 0.75, 7, white, s * x, 0.37, z1 + 3.3, true);
    site.box(0.9, 0.35, 5, stone, s * 3.1, 0.17, z1 + 3.8, true);
    for (let i = 0; i < 9; i++) { // clipped by hand: a row of uneven cushions
      const b = site.add(new THREE.IcosahedronGeometry(0.42 + 0.06 * Math.sin(i * 2.3), 1), lime, s * 3.1 + 0.05 * Math.sin(i * 5), 0.55, z1 + 1.6 + i * 0.55); b.scale.y = 0.85; b.rotation.y = i;
    }
  }

  // ---- forecourt, car shade, flags, dish, mast
  const brick = materials.get('pavers', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'library');
  site.pave(brick, 6, z1, 13.2);
  site.pave(brick, 8.4, 9.5, 20.5, 7.1, 0.026);
  const shade = new THREE.MeshStandardMaterial({ color: 0x747b80, roughness: 0.7, side: THREE.DoubleSide });
  for (const z of [12.6, 17.4]) {
    const g = new THREE.PlaneGeometry(5.6, 4.8, 6, 1).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, -0.09 * p.getX(i) ** 2 * 0.5);
    g.computeVertexNormals(); site.add(g, shade, 7.9, 3, z);
    for (const x of [5.7, 10.1]) site.box(0.1, 2.6, 0.1, steel, x, 1.3, z, true);
  }
  const flag = (l: string, m: string, r: string) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, map: canvasTex(96, 48, (g) => { [l, m, r].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 32, 0, 32, 48); }); }) });
  [flag('#1f4f9a', '#f0f0ec', '#1f4f9a'), flag('#0b7a3b', '#f4f4f0', '#0b7a3b'), flag('#1f4f9a', '#f0f0ec', '#1f4f9a')].forEach((m, i) => { // the country's between two of the school's
    const x = -10 - i * 2.2, z = 12;
    site.add(new THREE.CylinderGeometry(0.04, 0.06, 7.4, 8), white, x, 3.7, z); site.solid(0.08, 3, 0.08, x, 3, z);
    const g = new THREE.PlaneGeometry(1.5, 0.8, 8, 1), p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 3.4) * 0.1);
    g.computeVertexNormals(); site.add(g, m, x + 0.8, 6.8, z);
  });
  const dish = site.add(new THREE.SphereGeometry(1.5, 20, 8, 0, Math.PI * 2, 0, 0.72), new THREE.MeshStandardMaterial({ color: 0xdcdcd8, roughness: 0.6, side: THREE.DoubleSide }), W / 2 + 7, 2.9, 7); dish.rotation.set(0.9, 0.5, Math.PI);
  site.box(0.14, 2.2, 0.14, steel, W / 2 + 7, 1.1, 7, true);
  const mast = latticeMast(26, (y) => (Math.floor(y / 4) % 2 ? mastWhite : mastRed), 0.75, 0.35); mast.position.set(W / 2 - 0.6, 0, 2.4); site.root.add(mast);
  site.solid(0.8, 13, 0.8, W / 2 - 0.6, 13, 2.4);

  // ---- the walk: a stone kerb and a clipped hedge on both sides as far as the first junction, open where cars turn onto the parking blocks
  const line = walkFrom(ctx, site.world(0, z1), 150), hedges: Landmark['hedges'] = [];
  const path = [site.world(0, 13), ...line.filter((p) => site.local(p)[1] > 15)];
  const parking = (x: number, z: number) => (x < 0 ? z > 22.5 && z < 37 : z < 22);
  for (let i = 0, run = 0; i < path.length - 1; i++) {
    const a = site.local(path[i]), b = site.local(path[i + 1]), len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    for (const s of [-1, 1]) for (let t = 1; t < len; t += 2) {
      const x = a[0] + ux * t - uz * s * 2.62, z = a[1] + uz * t + ux * s * 2.62;
      if (parking(x, z)) continue;
      site.box(0.18, 0.3, Math.min(2, len - t + 1) - 0.03, stone, x, 0.09, z).rotation.y = Math.atan2(ux, uz);
      if (Math.floor((run + t) / 2) % 17 < 2) continue; // a way through to the lawn every 34 m
      const p = site.world(x - uz * s * 1.1, z + ux * s * 1.1); if (ctx.isBuilding?.(p[0], p[1])) continue;
      const q = site.world(x - uz * s * 1.1 + ux, z + ux * s * 1.1 + uz);
      hedges.push([p[0], p[1], Math.atan2(-(q[1] - p[1]), q[0] - p[0])]); ctx.lawn(p[0], p[1], 1.6);
    }
    run += len;
  }

  // ---- on the lawn: a seated reader in bronze inside a round stone kerb
  const fig = new THREE.Group(); fig.position.set(13, 0.7, 34); fig.rotation.y = -0.7; fig.scale.setScalar(1.35); site.root.add(fig);
  const rim = new THREE.TorusGeometry(2.6, 0.22, 6, 28).rotateX(Math.PI / 2); site.add(rim, stone, 13, 0.2, 34);
  site.box(1.7, 0.7, 1.5, stone, 13, 0.35, 34); site.solid(1, 1.2, 1, 13, 1.2, 34); site.keepClear(13, 34, 5, true);
  const limb = (len: number, r: number, x: number, y: number, z: number, rx = 0, rz = 0) => { site.add(new THREE.CapsuleGeometry(r, len, 4, 8), bronze, x, y, z, fig).rotation.set(rx, 0, rz); };
  site.add(new THREE.BoxGeometry(0.9, 0.42, 0.55), bronze, 0, 0.21, -0.1, fig);
  limb(0.42, 0.22, 0, 0.82, -0.12, -0.12);
  site.add(new THREE.SphereGeometry(0.14, 12, 10), bronze, 0, 1.25, -0.02, fig);
  for (const s of [-1, 1]) { limb(0.38, 0.1, s * 0.13, 0.48, 0.15, Math.PI / 2); limb(0.38, 0.09, s * 0.13, 0.2, 0.38); limb(0.32, 0.065, s * 0.2, 0.78, 0.12, -1, s * -0.25); }
  site.add(new THREE.BoxGeometry(0.36, 0.04, 0.26), bronze, 0, 0.72, 0.36, fig).rotation.x = -0.6;

  const at = (l: V2[]) => l.map(([x, z]) => site.world(x, z));
  return { door: site.stand(1.3, z1 + 8), root: site.finish([glass]), glowMats: [glass], palms: at([[-4.6, 7], [4.4, 7.5], [13, 11], [-5, 16]]), hedges, masts: at([[-9, 13]]), pines: at([[-24, 19], [-28, 26], [-31, 17], [-33, 32], [-37, 23], [-39, 38], [-42, 29], [-45, 19], [-47, 41], [-50, 33], [-54, 24], [-29, 41]]) };
}
