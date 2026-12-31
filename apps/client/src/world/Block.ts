import * as THREE from 'three';
import { Site, metric } from './Site';
import { sheets } from './Masonry';

type V2 = [number, number];
type P3 = THREE.Vector3Tuple;

/** What one side of a building is: rows of windows, open galleries before the rooms, or something its own module draws. */
export type Side =
  | { kind: 'windows'; pane: THREE.Material; w: number; h: number; every: number; sill?: number; /** pale surround */ frame?: THREE.Material; /** upright piers between the windows, this deep */ piers?: number; pierWidth?: number; pier?: THREE.Material }
  | { kind: 'gallery'; rooms: THREE.Material; bay: number }
  | { kind: 'plain' };
export interface BlockLook {
  floors: number; storey?: number; wall: THREE.Material; trim: THREE.Material; base?: THREE.Material;
  /** a sheet lying behind a parapet; or a gable, its ridge along the longer side of the rectangle, or across it */
  roof: { kind: 'parapet'; sheet: THREE.Material; up?: number } | { kind: 'gable'; sheet: THREE.Material; rise: number; across?: boolean; edge: THREE.Material } | { kind: 'none' };
  /** thin lines of trim at every floor */
  lines?: boolean;
  side: (out: V2, mid: V2, len: number) => Side;
}

/** A run between two points of the plan, with its way out. */
const run = (a: V2, b: V2, hand: number) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u: V2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; return { len, u, out: [u[1] * hand, -u[0] * hand] as V2, turn: -Math.atan2(u[1], u[0]) }; };

/**
 * Raises a building on any footprint (in the site's own metres): walls with what `side` says on each of them, a roof, and solid boxes to match.
 * Galleries are cut out of the footprint: the rooms stand back 1.7 m behind posts and deep balcony fronts.
 */
export function raiseBlock(site: Site, plan: V2[], o: BlockLook) {
  const S = o.storey ?? 3.3, H = o.floors * S + 0.3, area = plan.reduce((s, p, i) => { const q = plan[(i + 1) % plan.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), hand = area > 0 ? 1 : -1, n = plan.length, G = 1.7;
  const E = plan.map((p, i) => { const q = plan[(i + 1) % n], r = run(p, q, hand), mid: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return { a: p, b: q, ...r, mid, side: r.len < 1.2 ? ({ kind: 'plain' } as Side) : o.side(r.out, mid, r.len) }; });
  // the rooms: the plan with every gallery side pushed in
  const room = plan.map((p, i): V2 => { const f = E[(i + n - 1) % n], g = E[i], df = f.side.kind === 'gallery' ? G : 0, dg = g.side.kind === 'gallery' ? G : 0; if (!df && !dg) return p; const det = f.out[0] * g.out[1] - f.out[1] * g.out[0]; if (Math.abs(det) < 0.2) return [p[0] - g.out[0] * dg, p[1] - g.out[1] * dg]; const x = -(df * g.out[1] - dg * f.out[1]) / det, z = -(f.out[0] * dg - g.out[0] * df) / det; return [p[0] + x, p[1] + z]; });
  const shape = (P: V2[]) => new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))), lie = (P: V2[], h: number) => new THREE.ExtrudeGeometry(shape(P), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
  site.add(metric(lie(room, H)), o.wall);
  site.solid2(room, H);
  E.forEach((e, at) => {
    const A = room[at], B = room[(at + 1) % n], from = Math.max(0, (A[0] - e.a[0]) * e.u[0] + (A[1] - e.a[1]) * e.u[1]), to = Math.min(e.len, (B[0] - e.a[0]) * e.u[0] + (B[1] - e.a[1]) * e.u[1]), long = to - from; // less where a gallery is cut out of its end
    const put = (w: number, h: number, d: number, m: THREE.Material, along: number, y: number, off: number) => { const g = site.box(w, h, d, m, e.a[0] + e.u[0] * along + e.out[0] * off, y, e.a[1] + e.u[1] * along + e.out[1] * off); g.rotation.y = e.turn; return g; };
    if (o.base) put(e.len + 0.1, 0.55, 0.08, o.base, e.len / 2, 0.28, 0.03); if (o.lines) for (let f = 1; f <= o.floors; f++) for (const dy of [0, -0.32]) put(e.len + 0.06, 0.09, 0.05, o.trim, e.len / 2, f * S + 0.12 + dy, 0.025).castShadow = false;
    const s = e.side;
    if (s.kind !== 'gallery') for (const [a, b] of [[0, from], [to, e.len]]) if (b - a > 0.5) put(b - a, H, 0.2, o.wall, (a + b) / 2, H / 2, -0.1); // the gallery ends in a wall
    if (s.kind === 'windows') {
      const k = Math.max(1, Math.floor((long - 0.4) / s.every)), step = long / k; if (long < s.w + 0.6) return;
      for (let i = 0; i < k; i++) for (let f = 0; f < o.floors; f++) { const x = from + (i + 0.5) * step, y = f * S + (s.sill ?? 1.0) + s.h / 2; put(s.w, s.h, 0.08, s.pane, x, y, 0.02).castShadow = false; if (s.frame) { put(s.w + 0.3, 0.12, 0.2, s.frame, x, y + s.h / 2 + 0.06, 0.06); put(s.w + 0.3, 0.1, 0.24, s.frame, x, y - s.h / 2 - 0.05, 0.08); } }
      const pw = s.pierWidth ?? 0.42; if (s.piers) for (let i = 0; i <= k; i++) put(pw, H, s.piers, s.pier ?? o.wall, from + Math.min(long - pw / 2, Math.max(pw / 2, i * step)), H / 2, s.piers / 2);
    } else if (s.kind === 'gallery') {
      const k = Math.max(1, Math.round(e.len / s.bay)), step = e.len / k;
      for (let f = 0; f < o.floors; f++) { const g = new THREE.PlaneGeometry(e.len - 0.1, S - 0.35), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * k) / 4); const m = site.add(g, s.rooms, e.mid[0] - e.out[0] * (G - 0.03), f * S + 0.2 + (S - 0.35) / 2, e.mid[1] - e.out[1] * (G - 0.03)); m.rotation.y = Math.atan2(e.out[0], e.out[1]); m.castShadow = false; put(e.len, 0.24, G, o.trim, e.len / 2, f * S + 0.1, -G / 2); put(e.len, f ? 1.35 : 1.0, 0.16, o.wall, e.len / 2, f ? f * S + 0.38 : 0.5, -0.08); }
      put(e.len, 0.35, 0.2, o.wall, e.len / 2, H - 0.18, -0.1); for (let i = 0; i <= k; i++) put(0.3, H, 0.26, o.wall, Math.min(e.len - 0.15, Math.max(0.15, i * step)), H / 2, -0.13); site.solidBox(e.len / 2, 0.55, 0.12, e.mid[0], 0.55, e.mid[1], e.turn);
    }
  });
  const xs = plan.map((p) => p[0]), zs = plan.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  if (o.roof.kind === 'parapet') {
    const up = o.roof.up ?? 0.7; site.add(metric(lie(plan, 0.12)), o.roof.sheet, 0, H + 0.02, 0); // the parapet and its coping go round the edge, a little proud of the wall
    for (const e of E) { const put = (w: number, h: number, d: number, m: THREE.Material, y: number, off: number) => { const g = site.box(w, h, d, m, e.mid[0] + e.out[0] * off, y, e.mid[1] + e.out[1] * off); g.rotation.y = e.turn; }; put(e.len + 0.1, up + 0.35, 0.22, o.wall, H - 0.35 + (up + 0.35) / 2, 0); put(e.len + 0.36, 0.14, 0.42, o.trim, H + up + 0.04, 0); }
  } else if (o.roof.kind === 'gable') {
    const { sheet, rise, edge: m } = o.roof, w = x1 - x0, d = z1 - z0, long = o.roof.across ? w < d : w >= d, v = 0.75, L = (long ? w : d) / 2, C = (long ? d : w) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dy = (v * rise) / C, P = (a: number, y: number, c: number): P3 => (long ? [cx + a, y, cz + c] : [cx + c, y, cz + a]);
    for (const s of [-1, 1]) { const q: [P3, P3, P3, P3] = [P(-L - v, H - dy, s * (C + v)), P(L + v, H - dy, s * (C + v)), P(L + v, H + rise, 0), P(-L - v, H + rise, 0)]; site.add(sheets([q]), sheet); bargeboard(site, m, q[0], q[1]); for (const e of [-1, 1]) bargeboard(site, m, P(e * (L + v), H - dy, s * (C + v)), P(e * (L + v), H + rise, 0)); }
    for (const e of [-1, 1]) { const g = new THREE.Shape(); g.moveTo(-C, 0); g.lineTo(C, 0); g.lineTo(0, rise - 0.05); g.closePath(); const p = P(e * L, H, 0), t = site.add(metric(new THREE.ExtrudeGeometry(g, { depth: 0.2, bevelEnabled: false }).translate(0, 0, -0.1)), o.wall, p[0] - (long ? e * 0.1 : 0), H, p[2] - (long ? 0 : e * 0.1)); t.rotation.y = long ? Math.PI / 2 : 0; }
  }
  return { H, box: { x0, x1, z0, z1 } };
}

/** A board along the edge of a roof. */
export function bargeboard(site: Site, m: THREE.Material, a: P3, b: P3, h = 0.28) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), mesh = site.add(new THREE.BoxGeometry(0.08, h, p.distanceTo(q)), m); mesh.position.copy(p).add(q).multiplyScalar(0.5); mesh.lookAt(q.clone().applyMatrix4(site.root.matrixWorld)); return mesh;
}
