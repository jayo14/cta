import * as THREE from 'three';
import { GeoBuf } from './GeoBuf';
import { RAPIER, L, groups, ALL, type Physics } from '../physics/Physics';
import type { RoadGraph } from './RoadGraph';

type V2 = [number, number];
export interface Street { pts: V2[]; width: number; oneway: boolean }

const KERB_W = 0.3, KERB_H = 0.16, WALK_W = 2.2, WALK_H = 0.15;
/** the open concrete storm drain outside the footway, as on the campus roads: a channel with a raised outer rim */
const DRAIN_W = 0.5, DRAIN_RIM = 0.14, RIM_W = 0.14;
/** Distance from the road centreline to the middle of the sidewalk (used by pedestrians). */
export const SIDEWALK_OFFSET = KERB_W + WALK_W / 2;

function stripeTexture() {
  // Lagos kerbs: alternating black and white blocks
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const g = c.getContext('2d')!;
  g.fillStyle = '#efefe8'; g.fillRect(0, 0, 32, 8);
  g.fillStyle = '#1b1b1b'; g.fillRect(32, 0, 32, 8);
  g.fillStyle = 'rgba(90,70,50,0.25)'; g.fillRect(0, 5, 64, 3); // road grime along the bottom
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.anisotropy = 4;
  return t;
}

function pavingTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#9d978c'; g.fillRect(0, 0, S, S);
  // interlocking paving stones, slightly varied
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = 140 + ((x * 37 + y * 91) % 30) - 15;
    g.fillStyle = `rgb(${v + 8},${v + 2},${v - 8})`;
    const ox = (y % 2) * 16;
    g.fillRect(x * 32 + ox + 1, y * 32 + 1, 30, 30);
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,35,30' : '220,210,195'},${Math.random() * 0.12})`;
    g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 5, 2 + Math.random() * 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Per-vertex miter normals (left side) for a polyline. */
function normals(pts: V2[]): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    out.push([-dz / l, dx / l]);
  }
  return out;
}

/**
 * Sidewalks with painted kerbs, plus lane markings, along paved streets.
 * Kept clear around junctions so side roads and driveways stay open.
 */
export function buildStreetDressing(streets: Street[], roads: RoadGraph, physics: Physics, group: THREE.Group) {
  // junction clearance
  const cell = 30, hash = new Map<string, { x: number; z: number; r: number }[]>();
  for (const n of roads.nodes) {
    if (n.edges.length < 3) continue;
    const w = Math.max(...n.edges.map((e) => roads.edges[e].width));
    const j = { x: n.x, z: n.z, r: w / 2 + KERB_W + WALK_W + 1.2 };
    const k = `${Math.floor(n.x / cell)},${Math.floor(n.z / cell)}`;
    (hash.get(k) ?? hash.set(k, []).get(k)!).push(j);
  }
  const nearJunction = (x: number, z: number, pad = 0) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++)
      for (const q of hash.get(`${i},${j}`) ?? []) if (Math.hypot(q.x - x, q.z - z) < q.r + pad) return true;
    return false;
  };

  const kerb = new GeoBuf(), walk = new GeoBuf(), paint = new GeoBuf();
  const cv: number[] = [], ci: number[] = [];
  const col = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const base = cv.length / 3;
    cv.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
    ci.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const up = new THREE.Vector3(0, 1, 0);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  for (const st of streets) {
    const ns = normals(st.pts), hw = st.width / 2;
    let dist = 0;
    for (let i = 0; i < st.pts.length - 1; i++) {
      const a = st.pts[i], b = st.pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
      const steps = Math.max(1, Math.ceil(len / 2));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps, t1 = (s + 1) / steps;
        const P = (t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const N = (t: number): V2 => {
          const x = ns[i][0] * (1 - t) + ns[i + 1][0] * t, z = ns[i][1] * (1 - t) + ns[i + 1][1] * t, l = Math.hypot(x, z) || 1;
          return [x / l, z / l];
        };
        const p0 = P(t0), p1 = P(t1), n0 = N(t0), n1 = N(t1);
        const d0 = dist + len * t0, d1 = dist + len * t1;
        const mid = P((t0 + t1) / 2);
        const clear = nearJunction(mid[0], mid[1]);

        for (const side of [1, -1]) {
          const off = (p: V2, n: V2, o: number, y: number) => V(p[0] + n[0] * o * side, y, p[1] + n[1] * o * side);
          const outward = new THREE.Vector3(n0[0] * side, 0, n0[1] * side);
          if (!clear) {
            // kerb: face toward the road, then the top
            const k0 = off(p0, n0, hw, 0), k1 = off(p1, n1, hw, 0);
            const k0t = off(p0, n0, hw, KERB_H), k1t = off(p1, n1, hw, KERB_H);
            const k0o = off(p0, n0, hw + KERB_W, KERB_H), k1o = off(p1, n1, hw + KERB_W, KERB_H);
            const u0 = d0 / 2.4, u1 = d1 / 2.4;
            kerb.quad(k0, k1, k1t, k0t, outward.clone().negate(), [u0, 0, u1, 0, u1, 0.5, u0, 0.5]);
            kerb.quad(k0t, k1t, k1o, k0o, up, [u0, 0.5, u1, 0.5, u1, 1, u0, 1]);
            col(k0, k1, k1t, k0t); col(k0t, k1t, k1o, k0o);
            // sidewalk top and its outer edge
            const w0 = off(p0, n0, hw + KERB_W, WALK_H), w1 = off(p1, n1, hw + KERB_W, WALK_H);
            const o0 = off(p0, n0, hw + KERB_W + WALK_W, WALK_H), o1 = off(p1, n1, hw + KERB_W + WALK_W, WALK_H);
            const uv = (v: THREE.Vector3) => [v.x / 1.6, v.z / 1.6];
            walk.quad(w0, w1, o1, o0, up, [...uv(w0), ...uv(w1), ...uv(o1), ...uv(o0)]);
            const B = hw + KERB_W + WALK_W;
            const g0 = off(p0, n0, B, 0), g1 = off(p1, n1, B, 0);
            walk.quad(o0, o1, g1, g0, outward, [0, 0, 1, 0, 1, 0.1, 0, 0.1]); // inner wall of the drain
            col(w0, w1, o1, o0);
            // the open drain: floor, outer wall, and the rim that stands a little above it
            const f0 = off(p0, n0, B + DRAIN_W, 0), f1 = off(p1, n1, B + DRAIN_W, 0);
            const r0 = off(p0, n0, B + DRAIN_W, DRAIN_RIM), r1 = off(p1, n1, B + DRAIN_W, DRAIN_RIM);
            const s0 = off(p0, n0, B + DRAIN_W + RIM_W, DRAIN_RIM), s1 = off(p1, n1, B + DRAIN_W + RIM_W, DRAIN_RIM);
            const e0 = off(p0, n0, B + DRAIN_W + RIM_W, 0), e1 = off(p1, n1, B + DRAIN_W + RIM_W, 0);
            const uvd = (v: THREE.Vector3) => [v.x / 1.6, v.z / 1.6];
            walk.quad(g0, g1, f1, f0, up, [...uvd(g0), ...uvd(g1), ...uvd(f1), ...uvd(f0)]);
            walk.quad(f0, f1, r1, r0, outward.clone().negate(), [0, 0, 1, 0, 1, 0.1, 0, 0.1]);
            walk.quad(r0, r1, s1, s0, up, [...uvd(r0), ...uvd(r1), ...uvd(s1), ...uvd(s0)]);
            walk.quad(s0, s1, e1, e0, outward, [0, 0, 1, 0, 1, 0.1, 0, 0.1]);
            col(r0, r1, s1, s0); // you can step over the rim, not fall in
          }
          // edge line on wide roads
          if (st.width >= 7 && !nearJunction(mid[0], mid[1], -2)) {
            const e0 = off(p0, n0, hw - 0.45, 0.035), e1 = off(p1, n1, hw - 0.45, 0.035);
            const f0 = off(p0, n0, hw - 0.3, 0.035), f1 = off(p1, n1, hw - 0.3, 0.035);
            paint.quad(e0, e1, f1, f0, up, [0, 0, 1, 0, 1, 1, 0, 1]);
          }
        }
        // dashed centre line on two-way roads: 3 m paint, 5 m gap
        if (!st.oneway && st.width >= 6 && !nearJunction(mid[0], mid[1], -2)) {
          const segStart = Math.max(d0, Math.floor(d0 / 8) * 8), dashEnd = Math.floor(d0 / 8) * 8 + 3;
          const from = Math.max(d0, segStart), to = Math.min(d1, dashEnd);
          if (to > from) {
            const ta = (from - dist) / len, tb = (to - dist) / len;
            const pa = P(ta), pb = P(tb), na = N(ta), nb = N(tb);
            const c = (p: V2, n: V2, o: number) => V(p[0] + n[0] * o, 0.035, p[1] + n[1] * o);
            paint.quad(c(pa, na, -0.08), c(pb, nb, -0.08), c(pb, nb, 0.08), c(pa, na, 0.08), up, [0, 0, 1, 0, 1, 1, 0, 1]);
          }
        }
      }
      dist += len;
    }
  }

  const kerbMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.85 });
  const walkMat = new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.9, name: 'surface:concrete' });
  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xe9e7df, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
  });
  for (const [buf, mat, shadow] of [[kerb, kerbMat, true], [walk, walkMat, true], [paint, paintMat, false]] as const) {
    if (buf.empty) continue;
    const m = new THREE.Mesh(buf.build(), mat);
    m.receiveShadow = true; m.castShadow = shadow && buf === kerb;
    group.add(m);
  }
  if (ci.length) {
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    physics.world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(cv), new Uint32Array(ci)).setFriction(0.8).setCollisionGroups(groups(L.WORLD, ALL)),
      body,
    );
  }
}
