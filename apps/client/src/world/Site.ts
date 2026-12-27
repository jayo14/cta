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
 * What every hand-built landmark needs: a group standing at a point and facing a way, parts placed in its own metres
 * (+Z out of the front, +X along it, Y up), solid boxes where people must not walk, and one merge at the end.
 */
export class Site {
  readonly root = new THREE.Group();
  private solids: [hx: number, hy: number, hz: number, x: number, y: number, z: number][] = [];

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
  solid(hx: number, hy: number, hz: number, x: number, y: number, z: number) { this.solids.push([hx, hy, hz, x, y, z]); }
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
    for (const [hx, hy, hz, x, y, z] of this.solids) {
      const w = this.world(x, z);
      this.ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(w[0], y, w[1])
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)), body);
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
