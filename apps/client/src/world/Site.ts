import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import type { Physics } from '../physics/Physics';
import type { RoadGraph } from './RoadGraph';
import { mergeByMaterial } from '../render/Batching';

type V2 = [number, number];

export interface SiteContext {
  physics: Physics; group: THREE.Group; roads: RoadGraph;
  /** bare or paved ground where nothing else may stand */
  reserve: (x: number, z: number, r: number) => void;
  /** grass where no tree may grow */
  lawn: (x: number, z: number, r: number) => void;
  isRoad?: (x: number, z: number) => boolean;
  /** true where a building footprint lies (the entrance must face open ground) */
  isBuilding?: (x: number, z: number) => boolean;
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/**
 * The smallest rectangle round a footprint, seen from its front, which is the side that looks most towards `look`:
 * the middle of that side, the way it faces, and how wide and how deep the building is from there.
 */
export function footing(pts: V2[], look: V2): { front: V2; face: V2; w: number; d: number } {
  let best: { area: number; u: V2; lo: V2; hi: V2 } | null = null;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.5) continue;
    const u: V2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], a = pts.map((v) => v[0] * u[0] + v[1] * u[1]), b = pts.map((v) => -v[0] * u[1] + v[1] * u[0]), lo: V2 = [Math.min(...a), Math.min(...b)], hi: V2 = [Math.max(...a), Math.max(...b)], area = (hi[0] - lo[0]) * (hi[1] - lo[1]);
    if (!best || area < best.area - 0.01) best = { area, u, lo, hi };
  }
  const { u, lo, hi } = best!, v: V2 = [-u[1], u[0]], at = (a: number, b: number): V2 => [u[0] * a + v[0] * b, u[1] * a + v[1] * b], m: V2 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], W = hi[0] - lo[0], D = hi[1] - lo[1];
  const sides: { front: V2; face: V2; w: number; d: number }[] = [{ front: at(hi[0], m[1]), face: u, w: D, d: W }, { front: at(lo[0], m[1]), face: [-u[0], -u[1]], w: D, d: W }, { front: at(m[0], hi[1]), face: v, w: W, d: D }, { front: at(m[0], lo[1]), face: [-v[0], -v[1]], w: W, d: D }];
  return sides.sort((a, b) => b.face[0] * look[0] + b.face[1] * look[1] - a.face[0] * look[0] - a.face[1] * look[1])[0];
}

/** Gives a piece a picture that runs in metres (4 m to a repeat) whatever its size, as if painted on where it stands. */
export function metric(g: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z, a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); uv[i * 2] = (b > 0.7 || c >= a ? X : Z) / 4; uv[i * 2 + 1] = (b > 0.7 ? Z : Y) / 4; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

/**
 * What every hand-built landmark needs: a group standing at a point and facing a way, parts placed in its own metres
 * (+Z out of the front, +X along it, Y up), solid boxes where people must not walk, and one merge at the end.
 */
export class Site {
  readonly root = new THREE.Group();
  private solids: [hx: number, hy: number, hz: number, x: number, y: number, z: number, turn?: number][] = [];
  private hulls: [V2[], number][] = [];

  constructor(private ctx: SiteContext, name: string, at: V2, facing: V2) {
    this.root.name = name;
    this.root.position.set(at[0], 0, at[1]);
    this.root.rotation.y = Math.atan2(facing[0], facing[1]);
    ctx.group.add(this.root);
    this.root.updateMatrixWorld(true);
  }
  add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.root) {
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  /** A box given by its middle; `solid` also stops people and vehicles. */
  box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, solid = false) {
    if (solid) this.solid(w / 2, h / 2, d / 2, x, y, z);
    return this.add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  }
  /** A piece of wall between two corners, its bricks or plaster running on from one piece to the next. */
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, solid = false) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2; if (solid) this.solid(w / 2, h / 2, d / 2, x, y, z);
    return this.add(metric(new THREE.BoxGeometry(w, h, d), x, y, z), m, x, y, z);
  }
  solid(hx: number, hy: number, hz: number, x: number, y: number, z: number) { this.solids.push([hx, hy, hz, x, y, z]); }
  /** The same, turned about its own middle. */
  solidBox(hx: number, hy: number, hz: number, x: number, y: number, z: number, turn: number) { this.solids.push([hx, hy, hz, x, y, z, turn]); }
  /** Everything over a plan of any shape, up to `h`. */
  solid2(plan: V2[], h: number) { this.hulls.push([plan, h]); }
  /** A point of the site on the map. */
  world(x: number, z: number): V2 { const v = new THREE.Vector3(x, 0, z).applyMatrix4(this.root.matrixWorld); return [v.x, v.z]; }
  local(p: V2): V2 { const v = this.root.worldToLocal(new THREE.Vector3(p[0], 0, p[1])); return [v.x, v.z]; }
  /** Paving on the ground from z0 to z1, its pattern in metres; trees and parked cars stay off it. */
  /** somewhere to stand in front of it, looking out */
  stand(x: number, z: number) { const p = this.world(x, z), q = this.world(x, z + 1); return { x: p[0], z: p[1], yaw: Math.atan2(q[0] - p[0], q[1] - p[1]) }; }
  pave(m: THREE.Material, w: number, z0: number, z1: number, x = 0, y = 0.03) {
    const g = new THREE.PlaneGeometry(w, z1 - z0).rotateX(-Math.PI / 2), uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * (z1 - z0));
    this.add(g, m, x, y, (z0 + z1) / 2).castShadow = false;
    for (let a = -w / 2; a <= w / 2; a += 3) for (let b = z0; b <= z1; b += 3) this.keepClear(x + a, b, 1.8);
  }
  keepClear(x: number, z: number, r: number, lawn = false) { const p = this.world(x, z); this.ctx[lawn ? 'lawn' : 'reserve'](p[0], p[1], r); }
  /** Puts up the solid boxes and draws everything with as few materials as possible (`keep`: materials that are animated). */
  finish(keep: THREE.Material[] = []) {
    const body = this.ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const q = new THREE.Quaternion().setFromEuler(this.root.rotation);
    for (const [plan, h] of this.hulls) { // walls all round as triangles, and a lid: nobody can get inside, so it need not be solid through
      const v: number[] = [], k: number[] = [], at = plan.map((p) => this.world(p[0], p[1])); at.forEach((p) => v.push(p[0], 0, p[1], p[0], h, p[1])); at.forEach((_, i) => { const a = i * 2, b = ((i + 1) % at.length) * 2; k.push(a, b, b + 1, a, b + 1, a + 1); }); for (const t of THREE.ShapeUtils.triangulateShape(at.map((p) => new THREE.Vector2(p[0], p[1])), [])) k.push(t[0] * 2 + 1, t[1] * 2 + 1, t[2] * 2 + 1);
      this.ctx.physics.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(k)).setCollisionGroups(groups(L.WORLD, ALL)), body);
    }
    for (const [hx, hy, hz, x, y, z, turn] of this.solids) {
      const w = this.world(x, z), r = turn ? q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)) : q;
      this.ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(w[0], y, w[1])
        .setRotation({ x: r.x, y: r.y, z: r.z, w: r.w }).setCollisionGroups(groups(L.WORLD, ALL)), body);
    }
    mergeByMaterial(this.root, new Set(keep));
    return this.root;
  }
}

/**
 * A guyed-looking lattice mast on three legs, zig-zag bracing between them, as stands behind the ICT Centre and beside the library.
 * `paint(y)` gives the material at a height (red and white bands, or plain steel).
 */
export function latticeMast(height: number, paint: (y: number) => THREE.Material, base = 1.4, top = 0.5) {
  const mast = new THREE.Group();
  const rad = (y: number) => base + (top - base) * (y / height);
  const at = (i: number, y: number) => new THREE.Vector3(Math.cos(i * 2.094) * rad(y), y, Math.sin(i * 2.094) * rad(y));
  const strut = (p: THREE.Vector3, q: THREE.Vector3, r: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 5), paint((p.y + q.y) / 2));
    m.position.copy(p).add(q).multiplyScalar(0.5); m.castShadow = true;
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
    mast.add(m);
  };
  for (let y = 0; y < height - 0.5; y += 2) for (let i = 0; i < 3; i++) {
    const n = Math.min(y + 2, height);
    strut(at(i, y), at(i, n), 0.08);
    strut(at(i, y), at((i + 1) % 3, n), 0.035);
    strut(at(i, n), at((i + 1) % 3, n), 0.03);
  }
  return mast;
}
