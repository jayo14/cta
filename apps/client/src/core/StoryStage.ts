import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { looksOf } from '../people/Cast';
import { MOVE_SETS } from '../anim/MoveSets';
import { RAPIER, L, ALL, groups, type Physics } from '../physics/Physics';
import type { Place } from '../gameplay/Story';
import type { Building, OSMWorld } from '../world/OSMWorld';
import type { Vehicle } from '../vehicles/Vehicle';
import { frontWall } from '../world/RoleProps';
import { clamp, wrapAngle } from './math';

interface Actor { h: Humanoid; ref: string; at: THREE.Vector3; yaw: number; body?: RAPIER.RigidBody; vehicle?: Vehicle }

/** Metres a second the followed character walks, how long he walks between looks back, and how long he looks. */
const STROLL = 1.9, WALK_FOR: [number, number] = [9, 17], LOOK_FOR = 2.4;

/** The story's people and markers in the world: who stands where, who rides along, who is being followed. */
export class StoryStage {
  private actors = new Map<string, Actor | null>(); // null: still loading
  private marker = new THREE.Group();
  private ring: THREE.Mesh;
  private column: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private t = 0;
  private tail: { who: string; path: THREE.Vector3[]; i: number; pause: number; walk: number; started: boolean; done: boolean } | null = null;

  constructor(private physics: Physics, private scene: THREE.Scene, private world: OSMWorld) {
    // a gold ring on the ground with a soft column of light: where the story wants you
    const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 64); grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(1, 'rgba(255,255,255,.75)');
    g.fillStyle = grad; g.fillRect(0, 0, 4, 64);
    const mat = (map: THREE.Texture | null, opacity: number) => new THREE.MeshBasicMaterial({ color: 0xf2c200, map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const column = this.column = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.5, 28, 1, true), mat(new THREE.CanvasTexture(c), 0.4)); column.position.y = 0.75;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), mat(null, 0.9)); this.ring.position.y = 0.06;
    this.marker.add(column, this.ring); this.marker.visible = false; scene.add(this.marker);
  }

  // ---------------------------------------------------------------- places
  private places = new Map<string, Place | null>();
  /** `find` picks the building for a reference; 'gate' is the okada park. */
  place(ref: string, find: (ref: string) => Building | undefined): Place | null {
    if (this.places.has(ref)) return this.places.get(ref)!;
    const p = this.locate(ref, find); this.places.set(ref, p); return p;
  }
  private locate(ref: string, find: (ref: string) => Building | undefined): Place | null {
    const { roads, posts, gate, grid } = this.world;
    const open = (x: number, z: number) => { const v = grid.get(x, z); return v === 0 || v === 1; };
    const kerb = (x: number, z: number) => {
      const r = roads.nearestPoint(x, z, 8); if (!r) return { x, z };
      const dx = x - r.p[0], dz = z - r.p[1], d = Math.hypot(dx, dz) || 1, w = r.width / 2 - 1.2; return { x: r.p[0] + (dx / d) * Math.min(d, w), z: r.p[1] + (dz / d) * Math.min(d, w) };
    };
    if (ref === 'gate') {
      if (!gate) return null;
      const riders = posts.filter((p) => p.kind === 'okada'), g = gate.root.position, a = riders.at(-1) ?? { x: g.x, z: g.z, yaw: 0 };
      // a clear patch a few steps from the riders, facing them
      let best = { x: a.x, z: a.z }, bs = Infinity;
      for (let r = 2.5; r < 9; r += 1.5) for (let k = 0; k < 12; k++) {
        const x = a.x + Math.cos(k * 0.5236) * r, z = a.z + Math.sin(k * 0.5236) * r;
        if (!open(x, z) || posts.some((p) => Math.hypot(p.x - x, p.z - z) < 2.4)) continue;
        const s = r + Math.hypot(x - g.x, z - g.z) * 0.1; if (s < bs) { bs = s; best = { x, z }; }
      }
      // the park is off the tarmac: vehicles stop a few steps towards the arch
      const d = Math.hypot(g.x - best.x, g.z - best.z) || 1, road = { x: best.x + ((g.x - best.x) / d) * 6, z: best.z + ((g.z - best.z) / d) * 6 };
      return { x: best.x, z: best.z, r: 10, name: 'FIRST GATE', spot: { ...best, yaw: Math.atan2(road.x - best.x, road.z - best.z) }, road };
    }
    const b = find(ref); if (!b) return null;
    const near = { x: b.center[0], z: b.center[1], name: b.name ?? ref, r: Math.sqrt(b.area) * 0.75 + 8 };
    if (b.door) return { ...near, spot: b.door, road: kerb(b.door.x, b.door.z) };
    // in front of the wall that faces the road, wherever nothing is in the way
    const w = frontWall(b.pts, b.center, roads); let spot = { x: w.mid[0] + w.n[0] * 3, z: w.mid[1] + w.n[1] * 3 };
    search: for (let out = 2.4; out < 12; out += 1.2) for (const side of [0, 2.5, -2.5, 5, -5, 8, -8]) {
      if (Math.abs(side) > w.len / 2) continue;
      const x = w.mid[0] + w.n[0] * out + w.t[0] * side, z = w.mid[1] + w.n[1] * out + w.t[1] * side;
      if (open(x, z)) { spot = { x, z }; break search; }
    }
    return { ...near, spot: { ...spot, yaw: Math.atan2(w.n[0], w.n[1]) }, road: kerb(spot.x, spot.z) };
  }

  // ---------------------------------------------------------------- people
  /** whose clothes are on the way, and what they are to do when they are here: whatever was asked last */
  private loading = new Map<string, object>();
  private wish = new Map<string, (a: Actor) => void>();
  /** Has `who` do something, now or as soon as they have loaded. */
  private async want(who: string, then: (a: Actor) => void) {
    const have = this.actors.get(who); if (have) { then(have); return; }
    this.wish.set(who, then); if (have === null) return; // on the way
    const a = await this.make(who); if (!a) return;
    const last = this.wish.get(who); this.wish.delete(who); last?.(a);
  }
  private async make(who: string): Promise<Actor | null> {
    const looks = looksOf(who); if (!looks) { this.wish.delete(who); return null; }
    const mine = {}; this.actors.set(who, null); this.loading.set(who, mine);
    const h = new Humanoid(this.physics);
    if (!(await h.dress(looks, who === 'Dare' ? MOVE_SETS.male : who === 'Favour' ? MOVE_SETS.female : undefined))) { if (this.loading.get(who) === mine) this.forget(who); return null; }
    if (this.loading.get(who) !== mine) { h.dispose(); return null; } // sent away while loading
    this.loading.delete(who);
    const a: Actor = { h, ref: '', at: new THREE.Vector3(), yaw: 0 };
    this.actors.set(who, a); h.called = who;
    return a;
  }
  private forget(who: string) { this.actors.delete(who); this.loading.delete(who); this.wish.delete(who); }
  /** stand `who` in front of a place (or on the verge beside its kerb) */
  stand(who: string, p: Place, ref: string, kerb = false) { return this.want(who, (a) => this.standing(a, p, ref, kerb)); }
  private standing(a: Actor, p: Place, ref: string, kerb: boolean) {
    a.ref = ref; this.unseat(a);
    if (kerb) {
      const r = this.world.roads.nearestPoint(p.road.x, p.road.z, 8), dx = p.spot.x - p.road.x, dz = p.spot.z - p.road.z, d = Math.hypot(dx, dz) || 1, off = Math.min(d, 2.6);
      a.at.set(p.road.x + (dx / d) * off, 0, p.road.z + (dz / d) * off); a.yaw = r ? Math.atan2(-dx, -dz) : p.spot.yaw;
    } else { a.at.set(p.spot.x, 0, p.spot.z); a.yaw = p.spot.yaw; }
    this.put(a);
  }
  private put(a: Actor) {
    this.scene.add(a.h.root); a.h.root.position.copy(a.at).y = 0.05; a.h.yaw = a.yaw; a.h.root.rotation.set(0, a.yaw, 0);
    a.h.play('Idle_Loop', 0); this.solid(a, true);
  }
  private solid(a: Actor, on: boolean) {
    const w = this.physics.world;
    if (a.body) { w.removeRigidBody(a.body); a.body = undefined; }
    if (!on) return;
    a.body = w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(a.at.x, 0.9, a.at.z));
    w.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.28).setCollisionGroups(groups(L.PROP, ALL)), a.body);
  }
  private unseat(a: Actor) { if (a.vehicle) { a.vehicle = undefined; a.h.unseat(); a.h.root.removeFromParent(); } }
  dismiss(who: string) {
    const a = this.actors.get(who); this.forget(who);
    if (a) { this.solid(a, false); this.unseat(a); a.h.dispose(); }
    if (this.tail?.who === who) this.tail = null;
    if (this.stranded === who) this.stranded = null;
  }
  /** seat `who` behind the driver */
  board(who: string, v: Vehicle) { return this.want(who, (a) => this.seat(who, a, v)); }
  private seat(who: string, a: Actor, v: Vehicle) {
    this.unseat(a); this.solid(a, false); if (!v.root.parent) { a.ref = ''; this.stranded = who; return; } // it was taken away while they loaded
    a.vehicle = v; a.ref = ''; if (this.stranded === who) this.stranded = null;
    v.sit(a.h, 0);
  }
  /** the vehicle a passenger is waiting in */
  get boarded(): Vehicle | null { for (const a of this.actors.values()) if (a?.vehicle) return a.vehicle; return null; }
  passenger(): string | null { for (const [w, a] of this.actors) if (a?.vehicle) return w; return null; }
  /** a passenger who had to jump out, and will get into the next vehicle */
  stranded: string | null = null;
  /** Whoever rides in `v` gets out and stands well clear of it. */
  jumpOut(v: Vehicle) {
    for (const [who, a] of this.actors) if (a?.vehicle === v) {
      this.unseat(a); const s = v.spec, side = new THREE.Vector3(-s.exitSide * (s.half[0] + 8), 0, -4), at = side.applyQuaternion(v.quaternion).add(v.position); if (this.world.grid.get(at.x, at.z) > 2) at.sub(v.position).multiplyScalar(-1).add(v.position);
      a.at.set(at.x, 0, at.z); a.yaw = Math.atan2(v.position.x - at.x, v.position.z - at.z); this.put(a); this.stranded = who;
    }
  }
  actor(who: string) { return this.actors.get(who) ?? null; }

  // ---------------------------------------------------------------- the tail
  walk(who: string, from: Place, to: Place) { return this.want(who, (a) => this.follow(who, a, from, to)); }
  private follow(who: string, a: Actor, from: Place, to: Place) {
    const r = this.world.roads.route(from.spot.x, from.spot.z, to.spot.x, to.spot.z) ?? [];
    const raw = [[from.spot.x, from.spot.z], ...r, [to.spot.x, to.spot.z]] as [number, number][];
    // keep to the pavement: every road point moves off the right-hand edge of the road he is on
    const path = raw.map(([x, z], i) => {
      if (i === 0 || i === raw.length - 1) return new THREE.Vector3(x, 0, z);
      const [nx, nz] = raw[i + 1], [bx, bz] = raw[i - 1], dx = nx - bx, dz = nz - bz, d = Math.hypot(dx, dz) || 1, edge = (this.world.roads.nearestPoint(x, z, 8)?.width ?? 6) / 2;
      const at = (off: number) => new THREE.Vector3(x - (dz / d) * off, 0, z + (dx / d) * off);
      // round a signboard or a tree by stepping along the kerb instead
      return [1.3, 0.4, -0.8].map((k) => at(edge + k)).find((p) => this.world.grid.get(p.x, p.z) < 3) ?? at(edge - 1.5);
    }).filter((p, i, l) => i === 0 || i === l.length - 1 || p.distanceTo(l[i - 1]) > 1.5);
    this.unseat(a); a.ref = 'walk'; a.at.copy(path[0]); a.yaw = from.spot.yaw; this.put(a); this.solid(a, false);
    this.tail = { who, path, i: 1, pause: 0, walk: WALK_FOR[1], started: false, done: false };
  }
  /** the followed character has set off: nothing to mark on the ground any more */
  get walking() { return !!this.tail?.started; }
  stopWalk() { if (this.tail) { const a = this.actors.get(this.tail.who); if (a) { a.at.copy(a.h.root.position).y = 0; a.h.play('Idle_Loop', 0.2); } this.tail = null; } }

  tailState(player: THREE.Vector3, running: boolean) {
    const T = this.tail, a = T && this.actors.get(T.who); if (!T || !a) return null;
    const p = a.h.root.position, dx = player.x - p.x, dz = player.z - p.z, dist = Math.hypot(dx, dz);
    if (!T.started) return { dist: 25, seen: false, running: false, done: false }; // he waits for you to turn up
    let seen = false;
    if (dist < 26 && (Math.sin(a.h.yaw) * dx + Math.cos(a.h.yaw) * dz) / (dist || 1) > 0.45) {
      const o = new THREE.Vector3(p.x, 1.6, p.z), d = new THREE.Vector3(player.x, player.y + 1.2, player.z).sub(o), len = d.length();
      const hit = this.physics.raycast(o, d.normalize(), len, groups(L.CHARACTER | L.SENSE, L.WORLD | L.VEHICLE | L.PROP)); seen = !hit || hit.toi > len - 1.2;
    }
    return { dist, seen, running, done: T.done };
  }

  private stroll(dt: number, player: THREE.Vector3) {
    const T = this.tail, a = T && this.actors.get(T.who); if (!T || !a || T.done) return;
    const p = a.h.root.position;
    if (!T.started) { if (Math.hypot(player.x - p.x, player.z - p.z) < 45) T.started = true; else return; }
    const go = T.path[T.i], dx = go.x - p.x, dz = go.z - p.z, d = Math.hypot(dx, dz), ahead = Math.atan2(dx, dz);
    if (T.pause > 0) { // he stops and turns right round
      T.pause -= dt; const want = T.pause > 0.4 ? ahead + Math.PI : ahead;
      a.h.yaw += wrapAngle(want - a.h.yaw) * Math.min(1, dt * 6);
      if (T.pause <= 0) T.walk = WALK_FOR[0] + Math.random() * (WALK_FOR[1] - WALK_FOR[0]);
      a.h.play('Idle_Loop', 0.25); return;
    }
    T.walk -= dt; if (T.walk <= 0 && T.i < T.path.length - 1) { T.pause = LOOK_FOR; return; }
    a.h.yaw += wrapAngle(ahead - a.h.yaw) * Math.min(1, dt * 7);
    const s = Math.min(d, STROLL * dt); p.x += (dx / (d || 1)) * s; p.z += (dz / (d || 1)) * s;
    a.h.play('Walk_Loop', 0.25, { speed: 1.3 });
    if (d < 0.4 && ++T.i >= T.path.length) { T.done = true; T.i = T.path.length - 1; a.h.play('Idle_Loop', 0.3); }
  }

  // ---------------------------------------------------------------- every step
  private sweep = 1;
  /** `at`: where the marker goes; `wide`: a vehicle marker; `keep`: who the current step needs; `speaking`: whose line it is. */
  update(dt: number, player: THREE.Vector3, o: { at: { x: number; z: number } | null; wide: boolean; keep: string | null; speaking: string | null; hidden: boolean }) {
    this.t += dt;
    this.marker.visible = !!o.at && !o.hidden && Math.hypot(o.at.x - player.x, o.at.z - player.z) < 170;
    if (o.at) { const k = (o.wide ? 2.6 : 0.85) * (1 + Math.sin(this.t * 3) * 0.04); this.marker.position.set(o.at.x, 0.05, o.at.z); this.marker.scale.set(k, 1, k);
      // the light thins out as you arrive, so it never stands between you and whoever is there
      this.column.material.opacity = 0.4 * clamp((Math.hypot(o.at.x - player.x, o.at.z - player.z) - 4) / 8, 0, 1); this.column.visible = this.column.material.opacity > 0.01; }
    this.stroll(dt, player);
    for (const [who, a] of this.actors) {
      if (!a) continue;
      const p = a.vehicle ? a.vehicle.position : a.h.root.position, near = Math.hypot(p.x - player.x, p.z - player.z);
      a.h.root.visible = !o.hidden && near < 180;
      if (near > 120) continue;
      if (!a.vehicle && this.tail?.who !== who) { // look at whoever comes close, and talk with the hands
        const dx = player.x - p.x, dz = player.z - p.z, want = near < 6 ? Math.atan2(dx, dz) : a.yaw;
        a.h.yaw += wrapAngle(want - a.h.yaw) * clamp(dt * 4, 0, 1);
        a.h.play(o.speaking === who ? 'Idle_Talking_Loop' : 'Idle_Loop', 0.3); a.h.gaze.to = near < 9 ? (a.h.gaze.to ?? new THREE.Vector3()).set(player.x, player.y + 1.52, player.z) : null;
      }
      a.h.update(dt);
    }
    // people whose part is over leave once you are well away
    if ((this.sweep -= dt) > 0) return; this.sweep = 1;
    for (const [who, a] of [...this.actors]) if (a && who !== o.keep && who !== this.stranded && !a.vehicle && this.tail?.who !== who && a.h.root.position.distanceTo(player) > 70) this.dismiss(who);
  }
}
