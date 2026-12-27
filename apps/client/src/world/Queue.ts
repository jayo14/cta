import * as THREE from 'three';
import { RAPIER, L, ALL, groups, type Physics } from '../physics/Physics';
import { Audience, type Seat } from './Audience';
import { walls } from './RoleProps';
import type { Building } from './OSMWorld';

/** Metres from the wall, and from one person to the next. */
const OUT = 1.25, STEP = 0.66;

/**
 * One long line of people along a building's walls, one behind the other and round its corners.
 * `door` is where it leads to. Whatever stands in the way (a tree, a bench) is stepped round or left out.
 */
export class Queue {
  private crowd: Audience;
  private body: RAPIER.RigidBody;
  readonly at = new THREE.Vector3();
  ready = false;
  private gone = false;

  constructor(private physics: Physics, scene: THREE.Scene, b: Building, door: { x: number; z: number }, count: number, kinds: number, eye: THREE.PerspectiveCamera) {
    this.crowd = new Audience(true, kinds); this.crowd.eye = eye;
    this.at.set(b.center[0], 0, b.center[1]); this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.crowd.group.visible = false; scene.add(this.crowd.group);
    const line = this.line(b, door, count);
    for (const s of line) physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.22).setTranslation(s.x, 0.8, s.z).setCollisionGroups(groups(L.PROP, ALL)), this.body);
    void this.crowd.build(physics, line, () => true).then(() => { if (this.gone) this.crowd.dispose(); else { this.crowd.group.visible = this.ready = true; } });
  }

  /** The walls once round from the door, one way and the other; the way with more room wins. */
  private line(b: Building, door: { x: number; z: number }, count: number): Seat[] {
    const w = walls(b.pts, b.center), n = w.length, first = w.reduce((a, x, i) => { const d = Math.abs((door.x - x.mid[0]) * x.n[0] + (door.z - x.mid[1]) * x.n[1]) + Math.max(0, Math.abs((door.x - x.mid[0]) * x.t[0] + (door.z - x.mid[1]) * x.t[1]) - x.len / 2) * 2; return d < a.d ? { d, i } : a; }, { d: Infinity, i: 0 }).i;
    const ways = [1, -1].map((way) => {
      const pts: [number, number][] = [], end = (k: number, s: number): [number, number] => { const q = w[k]; return [q.mid[0] + q.t[0] * (q.len / 2) * s + q.n[0] * OUT, q.mid[1] + q.t[1] * (q.len / 2) * s + q.n[1] * OUT]; };
      const f = w[first], along = (door.x - f.mid[0]) * f.t[0] + (door.z - f.mid[1]) * f.t[1]; pts.push([f.mid[0] + f.t[0] * along + f.n[0] * OUT, f.mid[1] + f.t[1] * along + f.n[1] * OUT], end(first, way));
      for (let i = 1; i < n; i++) { const k = (first + way * i + n * 2) % n; pts.push(end(k, -way), end(k, way)); }
      return this.fill(pts, count);
    });
    return ways[0].length >= ways[1].length ? ways[0] : ways[1];
  }
  private fill(pts: [number, number][], count: number): Seat[] {
    const out: Seat[] = []; let need = 1.1; // the first one stands a step from the door
    for (let i = 0; i + 1 < pts.length && out.length < count; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue; const tx = (bx - ax) / len, tz = (bz - az) / len; let s = need;
      for (; s < len && out.length < count; s += STEP + Math.random() * 0.16) {
        const wob = (Math.random() - 0.5) * 0.24, side = [wob, 0.75, -0.55, 1.4].find((d) => this.clear(ax + tx * s + tz * d, az + tz * s - tx * d)); if (side === undefined) continue;
        out.push({ x: ax + tx * s + tz * side, y: 0, z: az + tz * s - tx * side, yaw: Math.atan2(-tx, -tz) }); // everybody faces the door
      }
      need = s - len;
    }
    return out;
  }
  private clear(x: number, z: number) {
    return !this.physics.world.intersectionWithShape({ x, y: 0.95, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(0.5, 0.26), undefined, groups(ALL, L.WORLD | L.PROP));
  }

  update(dt: number, eye: THREE.Vector3) {
    const near = eye.distanceToSquared(this.at) < 170 ** 2; this.crowd.group.visible = this.ready && near; if (near) this.crowd.update(dt);
  }
  dispose() { this.gone = true; this.physics.world.removeRigidBody(this.body); if (this.ready) this.crowd.dispose(); }
}
