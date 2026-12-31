import * as THREE from 'three';
import type { RoadGraph } from './RoadGraph';
import { mergeByMaterial } from '../render/Batching';
import { drawCrest } from './CampusGate';

type V2 = [number, number];
export interface SignTarget { id: number | string; name: string; role?: string; center: V2; pts: V2[] }
export interface SignContext {
  group: THREE.Group; roads: RoadGraph;
  inCampus: (x: number, z: number) => boolean;
  isFree: (x: number, z: number) => boolean;
  /** keep trees and props off a sign's spot */
  claim?: (x: number, z: number) => void;
}

/** Short names for fingerpost arms (the text shrinks to fit, but stays legible up to ~30 characters). */
export function shortName(name: string) {
  let s = name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const subs: [RegExp, string][] = [[/COLLEGE OF /, 'COL. OF '], [/ENVIRONMENTAL/, 'ENV.'], [/TECHNOLOGY/, 'TECH.'], [/DEPARTMENT/, 'DEPT.'],
    [/ENGINEERING/, 'ENGR.'], [/SCIENCES?/, 'SCI.'], [/ ?& ?/, ' & '], [/BUILDING/, 'BLDG.'], [/STUDENTS'? UNION/, 'SU']];
  for (const [re, to] of subs) if (s.length > 22) s = s.replace(re, to);
  return s.length > 30 ? s.slice(0, 29) + '…' : s;
}

export interface Fingerpost { node: number; x: number; z: number; arms: { edge: number; dir: V2; targets: { name: string; dist: number }[] }[] }

/**
 * Pick junctions and work out what each arm points to: for every campus junction, a walking-distance
 * search over the road graph records which outgoing road each destination is reached by. Junctions
 * serving the most destinations are chosen, at least `spacing` metres apart.
 */
export function planFingerposts(roads: RoadGraph, targets: SignTarget[], inCampus: (x: number, z: number) => boolean,
  max = 10, spacing = 150, reach = 1200): Fingerpost[] {
  // destination node for each target: the nearer end of its nearest road edge
  const dest = new Map<number, SignTarget[]>();
  for (const t of targets) {
    const np = roads.nearestPoint(t.center[0], t.center[1], 10);
    if (!np) continue;
    const e = roads.edges[np.edge], a = roads.nodes[e.a], b = roads.nodes[e.b];
    const n = Math.hypot(a.x - np.p[0], a.z - np.p[1]) < Math.hypot(b.x - np.p[0], b.z - np.p[1]) ? e.a : e.b;
    let l = dest.get(n); if (!l) dest.set(n, (l = [])); l.push(t);
  }
  const cands: Fingerpost[] = [];
  roads.nodes.forEach((node, ni) => {
    if (node.edges.length < 3 || !inCampus(node.x, node.z)) return;
    // Dijkstra, remembering the first edge of each path
    const dist = new Map<number, number>([[ni, 0]]), first = new Map<number, number>();
    const open: number[] = [ni];
    while (open.length) {
      open.sort((p, q) => dist.get(p)! - dist.get(q)!);
      const u = open.shift()!, du = dist.get(u)!;
      if (du > reach) break;
      for (const ei of roads.nodes[u].edges) {
        const v = roads.other(ei, u), dv = du + roads.edges[ei].len;
        if (dv < (dist.get(v) ?? Infinity)) { dist.set(v, dv); first.set(v, u === ni ? ei : first.get(u)!); if (!open.includes(v)) open.push(v); }
      }
    }
    const byEdge = new Map<number, { name: string; dist: number }[]>();
    for (const [dn, ts] of dest) {
      const d = dist.get(dn); if (d === undefined || d < 40 || d > reach) continue;
      const fe = first.get(dn)!;
      let l = byEdge.get(fe); if (!l) byEdge.set(fe, (l = []));
      for (const t of ts) if (!l.some((x) => x.name === t.name)) l.push({ name: t.name, dist: d });
    }
    if (byEdge.size < 2) return;
    const arms = [...byEdge].map(([edge, ts]) => {
      const o = roads.nodes[roads.other(edge, ni)], len = Math.hypot(o.x - node.x, o.z - node.z) || 1;
      return { edge, dir: [(o.x - node.x) / len, (o.z - node.z) / len] as V2, targets: ts.sort((p, q) => p.dist - q.dist).slice(0, 2) };
    });
    cands.push({ node: ni, x: node.x, z: node.z, arms });
  });
  cands.sort((p, q) => q.arms.reduce((s, a) => s + a.targets.length, 0) - p.arms.reduce((s, a) => s + a.targets.length, 0));
  const out: Fingerpost[] = [];
  for (const c of cands) {
    if (out.length >= max) break;
    if (out.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < spacing)) continue;
    out.push(c);
  }
  return out;
}

/** All sign text drawn into one canvas, so every board shares one material. */
class SignAtlas {
  readonly cols = 4; readonly rows = 32; readonly cw = 512; readonly ch = 128;
  readonly canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private n = 0;
  readonly texture: THREE.CanvasTexture;
  constructor() {
    this.canvas.width = this.cols * this.cw; this.canvas.height = this.rows * this.ch;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
  }
  get full() { return this.n >= this.cols * this.rows; }
  /** Draws into the next cell and returns its UV rectangle [u0, v0, u1, v1]. */
  cell(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): [number, number, number, number] {
    const i = this.n++, cx = (i % this.cols) * this.cw, cy = Math.floor(i / this.cols) * this.ch;
    this.g.save(); this.g.translate(cx, cy); this.g.beginPath(); this.g.rect(0, 0, this.cw, this.ch); this.g.clip();
    draw(this.g, this.cw, this.ch); this.g.restore();
    const W = this.canvas.width, H = this.canvas.height;
    return [cx / W, 1 - (cy + this.ch) / H, (cx + this.cw) / W, 1 - cy / H];
  }
}

const BLUE = '#1f4f9a', WHITE = '#f6f6f2';
function fit(g: CanvasRenderingContext2D, text: string, max: number, size: number, weight = 800) {
  let s = size; g.font = `${weight} ${s}px Arial, sans-serif`;
  while (g.measureText(text).width > max && s > 14) { s -= 2; g.font = `${weight} ${s}px Arial, sans-serif`; }
}

/** A double-sided board: two quads back to back, both reading correctly. */
function board(w: number, h: number, uv: [number, number, number, number]) {
  const g = new THREE.PlaneGeometry(w, h);
  const a = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) ? uv[2] : uv[0], a.getY(i) ? uv[3] : uv[1]);
  const back = g.clone(); back.rotateY(Math.PI);
  g.translate(0, 0, 0.03); back.translate(0, 0, -0.03);
  return [g, back];
}

export function buildSignage(ctx: SignContext, targets: SignTarget[]) {
  const root = new THREE.Group(); root.name = 'signage';
  ctx.group.add(root);
  const atlas = new SignAtlas();
  const signMat = new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: 0.55, emissive: 0xffffff, emissiveMap: atlas.texture, emissiveIntensity: 0.04 });
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1f4f9a, roughness: 0.5, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.45, metalness: 0.7 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  let monuments = 0;
  const spots: { kind: 'monument' | 'post'; x: number; z: number; yaw: number; name: string }[] = [];

  // ---- monument signs at the road side of each labelled building
  for (const t of targets) {
    if (atlas.full || t.role === 'library') continue; // the library has its canopy sign
    const np = ctx.roads.nearestPoint(t.center[0], t.center[1], 6);
    if (!np) continue;
    const toB: V2 = [t.center[0] - np.p[0], t.center[1] - np.p[1]];
    const dl = Math.hypot(toB[0], toB[1]); if (dl < 1 || dl > 120) continue;
    const ux = toB[0] / dl, uz = toB[1] / dl;
    let pos: V2 | null = null;
    for (const off of [np.width / 2 + 2.6, np.width / 2 + 4, np.width / 2 + 6]) {
      const x = np.p[0] + ux * off, z = np.p[1] + uz * off;
      if (ctx.isFree(x, z)) { pos = [x, z]; break; }
    }
    if (!pos) continue;
    ctx.claim?.(pos[0], pos[1]);
    const uv = atlas.cell((g, w, h) => {
      g.fillStyle = BLUE; g.fillRect(0, 0, w, h);
      g.fillStyle = WHITE; g.fillRect(0, h - 10, w, 10);
      drawCrest(g, 52, 58, 88);
      g.fillStyle = WHITE; g.textAlign = 'left'; g.textBaseline = 'middle';
      const name = t.name.replace(/\s*\(.*\)/, ''); fit(g, name, w - 136, 40); g.fillText(name, 106, 50);
      const sub = 'LAGOS STATE UNIVERSITY OF SCIENCE AND TECHNOLOGY';
      g.fillStyle = '#cfe0ff'; fit(g, sub, w - 136, 20, 600); g.fillText(sub, 106, 92);
    });
    const s = new THREE.Group(); s.position.set(pos[0], 0, pos[1]);
    s.rotation.y = Math.atan2(-ux, -uz); // face the road
    root.add(s);
    for (const g of board(3.4, 0.85, uv)) { const m = add(g, signMat, s); m.position.y = 1.35; }
    const frame = new THREE.BoxGeometry(3.56, 1.0, 0.04); add(frame, white, s).position.y = 1.35;
    for (const sx of [-1.89, 1.89]) { const p = add(new THREE.BoxGeometry(0.22, 1.9, 0.22), white, s); p.position.set(sx, 0.95, 0); }
    add(new THREE.BoxGeometry(4.3, 0.3, 0.5), white, s).position.y = 0.15;
    add(new THREE.BoxGeometry(4.0, 0.1, 0.24), blue, s).position.y = 1.9;
    monuments++;
    spots.push({ kind: 'monument', x: pos[0], z: pos[1], yaw: s.rotation.y, name: t.name });
  }

  // ---- fingerposts at the busiest junctions
  const posts = planFingerposts(ctx.roads, targets, ctx.inCampus);
  let arms = 0;
  for (const fp of posts) {
    const node = ctx.roads.nodes[fp.node];
    const wmax = Math.max(...node.edges.map((e) => ctx.roads.edges[e].width));
    // stand on a corner: between two arms, off the carriageway
    let pos: V2 | null = null;
    for (let k = 0; k < 16 && !pos; k++) {
      const a = (k / 16) * Math.PI * 2, r = wmax / 2 + 2.2 + (k >= 8 ? 1.5 : 0);
      const x = fp.x + Math.cos(a) * r, z = fp.z + Math.sin(a) * r;
      if (ctx.isFree(x, z)) pos = [x, z];
    }
    if (!pos) continue;
    ctx.claim?.(pos[0], pos[1]);
    const post = new THREE.Group(); post.position.set(pos[0], 0, pos[1]); root.add(post);
    spots.push({ kind: 'post', x: pos[0], z: pos[1], yaw: 0, name: fp.arms.map((a) => a.targets[0].name).join(' / ') });
    const nArms = Math.min(4, fp.arms.length);
    add(new THREE.CylinderGeometry(0.07, 0.08, 2.4 + nArms * 0.42, 10), steel, post).position.y = (2.4 + nArms * 0.42) / 2;
    add(new THREE.SphereGeometry(0.1, 10, 8), blue, post).position.y = 2.45 + nArms * 0.42;
    fp.arms.slice(0, 4).forEach((arm, i) => {
      if (atlas.full) return;
      const uv = atlas.cell((g, w, h) => {
        g.fillStyle = BLUE; g.fillRect(0, 0, w, h);
        g.fillStyle = WHITE; g.textAlign = 'left'; g.textBaseline = 'middle';
        const lines = arm.targets.map((t) => [shortName(t.name), t.dist < 1000 ? `${Math.round(t.dist / 10) * 10} m` : `${(t.dist / 1000).toFixed(1)} km`]);
        const ys = lines.length === 1 ? [h / 2] : [h * 0.3, h * 0.72];
        lines.forEach(([name, d], li) => {
          fit(g, name, w - 130, lines.length === 1 ? 46 : 38); g.fillText(name, 18, ys[li]);
          g.font = '600 30px Arial, sans-serif'; g.textAlign = 'right'; g.fillText(d, w - 16, ys[li]); g.textAlign = 'left';
        });
      });
      const arm3 = new THREE.Group();
      arm3.position.y = 2.25 + i * 0.42;
      arm3.rotation.y = Math.atan2(arm.dir[0], arm.dir[1]) - Math.PI / 2; // local +X along the road
      post.add(arm3);
      const W = 2.4, H = 0.36;
      for (const g of board(W, H, uv)) { const m = add(g, signMat, arm3); m.position.x = 0.12 + W / 2; }
      // pointed tip in the direction of travel
      const tip = new THREE.Shape([new THREE.Vector2(0, -H / 2), new THREE.Vector2(0.28, 0), new THREE.Vector2(0, H / 2)]);
      const tg = new THREE.ExtrudeGeometry(tip, { depth: 0.06, bevelEnabled: false }); tg.translate(0.12 + W, 0, -0.03);
      add(tg, blue, arm3);
      arms++;
    });
  }

  atlas.texture.needsUpdate = true;
  mergeByMaterial(root);
  return { root, monuments, posts: posts.length, arms, spots };
}
