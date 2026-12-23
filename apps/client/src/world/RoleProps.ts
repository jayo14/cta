import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import type { Physics } from '../physics/Physics';
import type { RoadGraph } from './RoadGraph';
import { mergeByMaterial } from '../render/Batching';

type V2 = [number, number];

/**
 * Props that tell a building's use at a glance. These are features common to Nigerian campuses
 * (rooftop polytanks, laundry lines at hostels, an awning with plastic chairs and food kiosks at the
 * cafeteria, scaffolding on unfinished blocks). They are not copied from the real LASUSTECH buildings.
 */
export interface PropContext {
  physics: Physics; group: THREE.Group; roads: RoadGraph;
  /** true where nothing is built or planted */
  isFree: (x: number, z: number) => boolean;
  claim: (x: number, z: number, r: number) => void;
}
export interface PropBuilding { id: number | string; pts: V2[]; center: V2; height: number; role?: string }

/** A wall seen from outside: its midpoint, length, along-wall unit vector and outward normal. */
export interface Wall { i: number; mid: V2; len: number; t: V2; n: V2 }

export function walls(pts: V2[], center: V2): Wall[] {
  const out: Wall[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.5) continue;
    const t: V2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const mid: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let n: V2 = [t[1], -t[0]];
    if (n[0] * (mid[0] - center[0]) + n[1] * (mid[1] - center[1]) < 0) n = [-n[0], -n[1]];
    out.push({ i, mid, len, t, n });
  }
  return out;
}

/** The longest wall whose outside looks towards a road, preferring ones within ~40 m of it. */
export function frontWall(pts: V2[], center: V2, roads: RoadGraph): Wall {
  const ws = walls(pts, center);
  const longest = Math.max(...ws.map((w) => w.len));
  let best = ws[0], bs = -Infinity;
  for (const w of ws) {
    const np = roads.nearestPoint(w.mid[0] + w.n[0] * 4, w.mid[1] + w.n[1] * 4, 8);
    let s = w.len / longest;
    if (np) {
      const dx = np.p[0] - w.mid[0], dz = np.p[1] - w.mid[1], d = Math.hypot(dx, dz) || 1;
      s += Math.max(0, (dx * w.n[0] + dz * w.n[1]) / d) * 0.8 - Math.min(d, 80) / 80;
    }
    if (s > bs) { bs = s; best = w; }
  }
  return best;
}

const mats = () => ({
  tankBlack: new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.55 }),
  tankBlue: new THREE.MeshStandardMaterial({ color: 0x2a5d9e, roughness: 0.5 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x6d7175, roughness: 0.5, metalness: 0.6 }),
  rust: new THREE.MeshStandardMaterial({ color: 0x7c5a3c, roughness: 0.8, metalness: 0.3 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
  awning: new THREE.MeshStandardMaterial({ color: 0xb23a2e, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }),
  chair: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a6a46, roughness: 0.85 }),
  kiosk: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  genset: new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.6, metalness: 0.3 }),
  block: new THREE.MeshStandardMaterial({ color: 0x9d9a93, roughness: 0.95 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xc9a46b, roughness: 1 }),
  board: new THREE.MeshStandardMaterial({ color: 0xd9c9a0, roughness: 0.9 }),
});

/** Geometry with one flat vertex colour, so differently coloured parts can share a material. */
function tint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hashId(id: number | string) { let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

export function buildRoleProps(ctx: PropContext, buildings: PropBuilding[]) {
  const root = new THREE.Group(); root.name = 'role-props'; ctx.group.add(root);
  const M = mats();
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const counts: Record<string, number> = {};
  /** world positions of generator houses (the soundscape hums near them) */
  const gensets: V2[] = [];
  /** where kiosk vendors stand (world x, z and facing yaw) */
  const posts: { x: number; z: number; yaw: number; kind: 'food' }[] = [];

  for (const b of buildings) {
    const role = b.role ?? '';
    const r = rng(hashId(b.id));
    const fw = frontWall(b.pts, b.center, ctx.roads);
    // a local frame on the front wall: +X along it, +Z out of the building, y up
    const g = new THREE.Group();
    g.position.set(fw.mid[0], 0, fw.mid[1]);
    g.rotation.y = Math.atan2(fw.n[0], fw.n[1]);
    root.add(g);
    const local = (x: number, z: number): V2 => { g.updateMatrixWorld(); const v = new THREE.Vector3(x, 0, z).applyMatrix4(g.matrixWorld); return [v.x, v.z]; };
    const free = (x: number, z: number) => { const [wx, wz] = local(x, z); return ctx.isFree(wx, wz); };
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
      const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    };
    const collide = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
      const [wx, wz] = local(x, z), q = new THREE.Quaternion().setFromEuler(g.rotation);
      ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(wx, y, wz)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)), body);
      ctx.claim(wx, wz, Math.max(hx, hz) + 0.5);
    };
    const half = fw.len / 2;

    // ---------------------------------------------------------------- polytanks on a steel tower beside the building
    if (role === 'hostel' || role === 'cafeteria' || role === 'staff' || role === 'health') {
      const n = role === 'hostel' ? 3 : 2, H = Math.min(Math.max(b.height * 0.75, 3.5), 8);
      const side = r() < 0.5 ? -1 : 1;
      let tx = 0, tz = -3, ok = false;
      for (const s2 of [side, -side]) { tx = s2 * (half + 3.4); if (free(tx, tz) && free(tx, tz - n * 1.8 + 1)) { ok = true; break; } }
      if (ok) {
        const depth = n * 1.8;
        for (const [sx, sz] of [[-0.9, 0.9], [0.9, 0.9], [0.9, 0.9 - depth], [-0.9, 0.9 - depth]]) add(new THREE.BoxGeometry(0.12, H, 0.12), M.steel, tx + sx, H / 2, tz + sz);
        for (let y = 1.2; y < H - 0.3; y += 1.6) for (const sz of [0.9, 0.9 - depth]) add(new THREE.BoxGeometry(1.8, 0.06, 0.06), M.steel, tx, y, tz + sz);
        add(new THREE.BoxGeometry(2.1, 0.12, depth + 0.3), M.steel, tx, H, tz + 0.9 - depth / 2);
        for (let i = 0; i < n; i++) {
          const z = tz + 0.9 - 0.9 - i * 1.8;
          add(new THREE.CylinderGeometry(0.75, 0.8, 1.6, 16), r() < 0.7 ? M.tankBlack : M.tankBlue, tx, H + 0.86, z);
          add(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), M.tankBlack, tx, H + 1.72, z);
        }
        add(new THREE.CylinderGeometry(0.05, 0.05, H, 6), M.tankBlack, tx + (side > 0 ? -1.1 : 1.1), H / 2, tz + 0.6); // down pipe
        collide(tx, H / 2, tz + 0.9 - depth / 2, 1, H / 2, depth / 2);
        counts.tanks = (counts.tanks ?? 0) + n;
      }
    }

    // ---------------------------------------------------------------- hostel laundry lines beside the building
    if (role === 'hostel') {
      const cloth = new THREE.Group(); g.add(cloth);
      const palette = [0xd8432f, 0x2f6fd8, 0xf2f2ee, 0xe8c341, 0x3a9a55, 0x7a3fa6, 0x111111, 0xf08a3c];
      let lines = 0;
      for (const side of [-1, 1]) {
        const x0 = side * (half * 0.55);
        for (let k = 0; k < 2; k++) {
          const z = 3.2 + k * 1.6, len = Math.min(8, half * 0.7);
          if (!free(x0 - len / 2, z) || !free(x0 + len / 2, z)) continue;
          for (const ex of [x0 - len / 2, x0 + len / 2]) add(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 6), M.steel, ex, 0.95, z);
          add(new THREE.CylinderGeometry(0.008, 0.008, len, 4).rotateZ(Math.PI / 2), M.steel, x0, 1.85, z);
          for (let x = x0 - len / 2 + 0.4; x < x0 + len / 2 - 0.4; x += 0.55 + r() * 0.35) {
            if (r() < 0.25) continue;
            const w = 0.35 + r() * 0.35, h = 0.45 + r() * 0.5;
            const geo = tint(new THREE.PlaneGeometry(w, h), palette[Math.floor(r() * palette.length)]);
            const m = add(geo, M.cloth, x, 1.83 - h / 2, z, cloth); m.rotation.y = (r() - 0.5) * 0.2; m.castShadow = true;
          }
          lines++;
        }
      }
      counts.laundry = (counts.laundry ?? 0) + lines;
    }

    // ---------------------------------------------------------------- cafeteria: awning, tables, kiosks, generator
    if (role === 'cafeteria') {
      const aw = Math.min(fw.len * 0.7, 22), ad = 4.5;
      if (free(0, ad - 0.5)) {
        // corrugated awning on steel posts
        const sheet = new THREE.PlaneGeometry(aw, ad + 0.4, 1, 1).rotateX(-Math.PI / 2 + 0.08);
        add(sheet, M.awning, 0, 3.05, ad / 2);
        for (let x = -aw / 2 + 0.3; x <= aw / 2 - 0.3 + 1e-6; x += aw / Math.max(2, Math.round(aw / 4))) {
          add(new THREE.CylinderGeometry(0.06, 0.06, 2.95, 8), M.steel, x, 1.47, ad);
          collide(x, 1.47, ad, 0.08, 1.47, 0.08);
        }
        // plastic tables and chairs under it
        const chairs = new THREE.Group(); g.add(chairs);
        const chairCols = [0xf4f4f0, 0xc8302a, 0x2a5fb4];
        const tables = Math.max(2, Math.floor(aw / 3.2));
        for (let i = 0; i < tables; i++) {
          const tx = -aw / 2 + 1.8 + i * ((aw - 3.6) / Math.max(1, tables - 1)), tz = ad / 2 + (i % 2 ? 0.4 : -0.3);
          const col = chairCols[Math.floor(r() * 3)];
          add(tint(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 14), col), M.chair, tx, 0.74, tz, chairs);
          add(tint(new THREE.CylinderGeometry(0.05, 0.12, 0.72, 8), col), M.chair, tx, 0.36, tz, chairs);
          for (let c = 0; c < 4; c++) {
            if (r() < 0.2) continue;
            const a = c * Math.PI / 2 + (r() - 0.5) * 0.5, cx = tx + Math.cos(a) * 0.8, cz = tz + Math.sin(a) * 0.8;
            const ch = new THREE.Group(); ch.position.set(cx, 0, cz); ch.rotation.y = -a + Math.PI / 2; chairs.add(ch);
            add(tint(new THREE.BoxGeometry(0.44, 0.04, 0.42), col), M.chair, 0, 0.44, 0, ch);
            add(tint(new THREE.BoxGeometry(0.44, 0.42, 0.04).rotateX(-0.12), col), M.chair, 0, 0.68, -0.22, ch);
            for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [0.19, 0.18], [-0.19, 0.18]]) add(tint(new THREE.BoxGeometry(0.04, 0.44, 0.04), col), M.chair, lx, 0.22, lz, ch);
          }
        }
        counts.tables = (counts.tables ?? 0) + tables;
      }
      // food kiosks (wooden booths with a coloured board and counter) at the awning ends
      const kioskCols = [0x2b7a3d, 0xd2a12b, 0x1f4f9a];
      let k = 0;
      for (const x of [-aw / 2 - 2.2, aw / 2 + 2.2]) {
        if (!free(x, 2)) continue;
        const kc = kioskCols[k++ % 3];
        add(tint(new THREE.BoxGeometry(2.2, 2.2, 1.6), 0x8a6a46), M.kiosk, x, 1.1, 2);
        add(tint(new THREE.BoxGeometry(2.4, 0.1, 2.0), kc), M.kiosk, x, 2.28, 2.1);
        add(tint(new THREE.BoxGeometry(2.0, 0.5, 0.06), kc), M.kiosk, x, 2.6, 2.95);
        add(tint(new THREE.BoxGeometry(2.0, 0.08, 0.5), 0xd9d3c4), M.kiosk, x, 1.05, 2.95);
        add(tint(new THREE.BoxGeometry(1.9, 1.0, 0.04), 0x1c1c1c), M.kiosk, x, 1.6, 2.81);
        collide(x, 1.1, 2, 1.1, 1.1, 0.8);
        // the seller stands at the counter, facing out
        const [px, pz] = local(x, 3.25);
        posts.push({ x: px, z: pz, yaw: g.rotation.y, kind: 'food' });
      }
      counts.kiosks = (counts.kiosks ?? 0) + k;
    }

    // ---------------------------------------------------------------- generator house (hostels, cafeteria, admin, health)
    if (['hostel', 'cafeteria', 'admin', 'health', 'senate'].includes(role)) {
      const x = half + 2.6, z = -2.5;
      if (free(x, z)) {
        add(new THREE.BoxGeometry(2.6, 1.6, 1.3), M.genset, x, 0.8, z);
        add(new THREE.BoxGeometry(2.8, 0.12, 1.5), M.steel, x, 1.66, z);
        add(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 8), M.rust, x + 0.9, 2.2, z - 0.3);
        add(new THREE.BoxGeometry(2.9, 0.14, 1.6), M.block, x, 0.07, z);
        collide(x, 0.8, z, 1.3, 0.8, 0.65);
        counts.gensets = (counts.gensets ?? 0) + 1;
        gensets.push(local(x, z));
      }
    }

    // ---------------------------------------------------------------- construction site: scaffolding, blocks, sand
    if (role === 'construction') {
      const ws = walls(b.pts, b.center);
      const sc = new THREE.Group(); root.add(sc);
      const lifts = Math.max(1, Math.round(b.height / 2));
      let poles = 0;
      for (const w of ws) {
        if (w.len < 3) continue;
        const n = Math.max(2, Math.round(w.len / 2.4));
        for (let i = 0; i <= n; i++) {
          const f = i / n - 0.5;
          for (const off of [0.9, 1.9]) {
            const x = w.mid[0] + w.t[0] * f * w.len + w.n[0] * off, z = w.mid[1] + w.t[1] * f * w.len + w.n[1] * off;
            add(new THREE.CylinderGeometry(0.04, 0.04, b.height + 1, 6), M.rust, x, (b.height + 1) / 2, z, sc);
            poles++;
          }
        }
        for (let l = 1; l <= lifts; l++) for (const off of [0.9, 1.9]) {
          const y = l * 2, ang = Math.atan2(w.t[0], w.t[1]);
          const rail = add(new THREE.CylinderGeometry(0.035, 0.035, w.len, 6).rotateX(Math.PI / 2), M.rust, w.mid[0] + w.n[0] * off, y, w.mid[1] + w.n[1] * off, sc);
          rail.rotation.y = ang;
          if (off === 0.9) {
            const plank = add(new THREE.BoxGeometry(1.1, 0.05, w.len), M.wood, w.mid[0] + w.n[0] * 1.4, y - 0.05, w.mid[1] + w.n[1] * 1.4, sc);
            plank.rotation.y = ang;
          }
        }
      }
      // sandcrete block stacks and a sand heap out front
      for (let i = 0; i < 4; i++) {
        const x = -half * 0.5 + i * 2.2, z = 5 + (i % 2) * 1.6;
        if (!free(x, z)) continue;
        const h = 0.6 + r() * 0.6;
        add(new THREE.BoxGeometry(1.2, h, 0.9), M.block, x, h / 2, z);
        collide(x, h / 2, z, 0.6, h / 2, 0.45);
      }
      if (free(half * 0.4, 6)) { const heap = add(new THREE.ConeGeometry(2.2, 1.4, 14), M.sand, half * 0.4, 0.7, 6); heap.castShadow = false; }
      counts.scaffoldPoles = (counts.scaffoldPoles ?? 0) + poles;
    }

    // ---------------------------------------------------------------- ICT centre: lattice telecom mast behind the building
    // (Commons photo "ICT center of LASPOTECH": a tall galvanised lattice tower rises behind the roof)
    if (role === 'ict') {
      const H = 32, x = (r() - 0.5) * half * 0.6, z = -Math.min(8, 3 + b.height * 0.3);
      const mast = new THREE.Group(); mast.position.set(x, 0, z); g.add(mast);
      // three legs tapering from a 2.4 m base to 0.9 m at the top, zig-zag bracing between them
      const R0 = 1.4, R1 = 0.5, rad = (y: number) => R0 + (R1 - R0) * (y / H);
      const at = (i: number, y: number) => new THREE.Vector3(Math.cos(i * 2.094) * rad(y), y, Math.sin(i * 2.094) * rad(y));
      const strut = (p0: THREE.Vector3, p1: THREE.Vector3, r0: number) => {
        const m = add(new THREE.CylinderGeometry(r0, r0, p0.distanceTo(p1), 5), M.steel, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2, mast);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
      };
      for (let i = 0; i < 3; i++) strut(at(i, 0), at(i, H), 0.09);
      for (let y = 0; y < H - 0.5; y += 2) for (let i = 0; i < 3; i++) {
        strut(at(i, y), at((i + 1) % 3, y + 2), 0.035);
        strut(at(i, y + 2), at((i + 1) % 3, y + 2), 0.03);
      }
      // panel antennas and a microwave dish near the top, aviation light
      for (let i = 0; i < 3; i++) { const a = i * 2.094; add(new THREE.BoxGeometry(0.3, 1.3, 0.12), M.block, Math.cos(a) * 0.75, H - 1.5, Math.sin(a) * 0.75, mast).rotation.y = -a; }
      const dish = add(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 14), M.block, 0.6, H - 4, 0.3, mast); dish.rotation.z = Math.PI / 2;
      add(new THREE.SphereGeometry(0.14, 8, 6), M.awning, 0, H + 0.2, 0, mast);
      collide(x, H / 2, z, 1.4, H / 2, 1.4);
      counts.masts = (counts.masts ?? 0) + 1;
    }

    // ---------------------------------------------------------------- notice board and benches at faculties and lecture halls
    if (['faculty', 'lecture', 'senate', 'admin', 'hall', 'ict'].includes(role)) {
      const x = Math.min(half - 3, 6) * (r() < 0.5 ? -1 : 1), z = 3.5;
      if (free(x, z)) {
        add(new THREE.BoxGeometry(2.4, 1.3, 0.08), M.board, x, 1.55, z);
        add(new THREE.BoxGeometry(2.6, 0.1, 0.4), M.wood, x, 2.27, z + 0.1);
        for (const sx of [-1.15, 1.15]) add(new THREE.BoxGeometry(0.1, 2.3, 0.1), M.wood, x + sx, 1.15, z);
        collide(x, 1.15, z, 1.25, 1.15, 0.1);
        // pinned papers
        for (let i = 0; i < 6; i++) add(tint(new THREE.PlaneGeometry(0.3, 0.4), [0xffffff, 0xf3eec4, 0xcfe3f5][i % 3]), M.chair, x - 0.9 + (i % 3) * 0.9 + (r() - 0.5) * 0.2, 1.75 - Math.floor(i / 3) * 0.5, z + 0.05);
        counts.boards = (counts.boards ?? 0) + 1;
      }
      for (const sx of [-1, 1]) {
        const bx = x + sx * 3.4, bz = 3.2;
        if (!free(bx, bz)) continue;
        add(new THREE.BoxGeometry(1.8, 0.08, 0.45), M.wood, bx, 0.46, bz);
        for (const lx of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.08, 0.46, 0.4), M.block, bx + lx, 0.23, bz);
        collide(bx, 0.25, bz, 0.9, 0.25, 0.22);
      }
    }
  }
  mergeByMaterial(root);
  return { root, counts, gensets, posts };
}
