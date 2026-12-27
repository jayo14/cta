import * as THREE from 'three';
import type { Audio } from './Audio';
import { Noises } from './Noises';
import { clamp, lerp } from './math';
import { Debris } from '../render/Debris';
import { Fumes, type Lit } from '../render/Fumes';
import { Scorches } from '../render/Scorches';
import type { ShotFX } from '../render/ShotFX';
import { brokenMaterials, STAGE, stageOf } from '../vehicles/Damage';
import { Vehicle, type Knock } from '../vehicles/Vehicle';
import { burntMaterial } from '../vehicles/Wreck';

/** What the rest of the game does about it. */
export interface HavocHost {
  /** something hit a vehicle */
  knocked(k: Knock): void;
  /** it caught fire a moment ago: whoever is in it had better get out */
  caught(v: Vehicle): void;
  /** it is about to blow up here: anything near that is only scenery should become real, and join `vehicles` */
  soon(at: THREE.Vector3): void;
  /** it blew up here */
  blew(v: Vehicle, at: THREE.Vector3): void;
}

/** How far a blast reaches (m): it shoves and hurts vehicles, throws people over, and is heard and run from. */
export const BLAST = { vehicles: 9, people: 7.5, fled: 60 };
/** What is left of a blast `d` metres from its middle, 1 to 0. */
export const force = (d: number, reach: number) => (d >= reach ? 0 : (1 - Math.max(0, d) / reach) ** 1.2);
/**
 * A blow with a fist, a club or a bullet: how deep it goes in and how wide (m), what it takes off the vehicle's 1000,
 * how hard it sounds (m/s of a crash), and how much it rocks it. A pistol's bullet near the engine counts three times.
 */
export const BLOWS = {
  fist: { depth: 0.012, wide: 0.15, toll: 4, hard: 2.6, rock: 40 },
  club: { depth: 0.05, wide: 0.17, toll: 18, hard: 5, rock: 90 },
  shot: { depth: 0.014, wide: 0.06, toll: 32, hard: 3.2, rock: 12 },
} as const;
export type BlowKind = keyof typeof BLOWS;

/** How fiercely a wreck burns `t` seconds after it blew up, and how much it still smokes. */
export const embers = (t: number, rain = 0) => { const k = 1 + rain; return { fire: clamp(1.15 - (t * k) / 26, 0, 1), smoke: clamp(1.6 - (t * k) / 42, 0, 1), haze: clamp(2.6 - (t * k) / 45, 0, 1) }; };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Color(), HOT = new THREE.Color(1, 0.46, 0.14);

/**
 * Everything a vehicle does as it is wrecked: bits fly off it when it is knocked, its engine smokes, light and then dark,
 * it burns, and a few seconds later it blows up, takes what stands near with it, and goes on burning as a wreck. What the
 * vehicle itself looks like is Damage's business; what people do about it is the host's.
 */
export class Havoc {
  readonly fumes: Fumes; readonly debris: Debris; readonly noises: Noises; readonly scorches: Scorches;
  /** wrecks that are still hot, and for how long they have been */
  readonly wrecks: { v: Vehicle; age: number }[] = [];
  /** 1 while everything is drawn; fewer puffs on a weak machine */
  plenty = 1;
  /** the player has turned flashing lights off: a blast swells up instead of flashing */
  soft = false;
  private known = new WeakSet<Vehicle>();
  private flare = { at: new THREE.Vector3(), t: 9 };
  private lit: Lit = { toSun: new THREE.Vector3(0, 1, 0), sun: new THREE.Color(), sky: new THREE.Color() };
  private charT = 0;

  constructor(private scene: THREE.Object3D, audio: Audio, private shots: ShotFX, private host: HavocHost, private rnd: () => number = Math.random) {
    this.fumes = new Fumes(scene); this.debris = new Debris(scene); this.noises = new Noises(audio); this.scorches = new Scorches(scene);
    Vehicle.onKnock = (k) => this.knocked(k);
  }

  private warm: THREE.Group | null = null; private warmed = 0;
  /** While the game is loading: make the noises, and draw everything once, too small to see. Otherwise the first crash would hold the picture up. */
  prepare() {
    this.noises.prepare(); const g = (this.warm = new THREE.Group()), dot = new THREE.PlaneGeometry(1e-4, 1e-4); dot.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    for (const m of [...brokenMaterials(), ...this.scorches.materials(), burntMaterial()]) { const d = new THREE.Mesh(dot, m); d.frustumCulled = false; d.receiveShadow = true; g.add(d); } this.scene.add(g);
  }

  // ------------------------------------------------------------------ a knock
  private knocked(k: Knock) {
    const { vehicle: v, at, hard, broken } = k, q = v.quaternion, vel = v.velocity, near = at.distanceToSquared(Vehicle.watcher) < 90 * 90;
    this.noises.play(hard > 4.5 ? 'crunch' : 'tap', at, clamp(hard / 13, 0.25, 1), hard > 9 ? 0.85 : 1);
    if (broken.some((b) => b.what !== 'mirror')) this.noises.play('glass', at, broken.some((b) => b.what === 'window') ? 0.8 : 0.45, broken.some((b) => b.what === 'window') ? 1 : 1.2);
    if (near) {
      const back = _a.copy(v.position).sub(at).setY(0).normalize().multiplyScalar(2 + hard * 0.3).addScaledVector(vel, 0.4); back.y = 1.2;
      this.fumes.give('spark', at, Math.min(34, hard * 2.2) * this.plenty, { along: back, about: 0.12 }); if (hard > 6) this.fumes.give('dust', at, hard * 0.4 * this.plenty, { along: back, about: 0.3, dim: 0.55, grow: 0.6 });
      if (hard > 7) this.debris.scatter('scrap', at, Math.round(hard * 0.4), back, 1.8);
      for (const b of broken) {
        const p = b.at.clone().applyQuaternion(q).add(v.position), out = b.at.clone().setY(0).normalize().applyQuaternion(q);
        if (b.piece) this.debris.drop(b.piece, p, q, out.multiplyScalar(1.6).addScaledVector(vel, 0.8).setY(1), new THREE.Vector3(this.rnd() - 0.5, this.rnd() - 0.5, this.rnd() - 0.5).multiplyScalar(14));
        else if (b.what !== 'screen') this.debris.scatter(b.what === 'window' ? 'glass' : b.at.z > 0 ? 'lamp' : 'tail', p, b.what === 'window' ? 38 : 13, out.multiplyScalar(0.8).addScaledVector(vel, 0.7), b.what === 'window' ? 1.1 : 1.5, b.what === 'window' ? 0.3 : 0.08);
      }
    }
    this.host.knocked(k);
  }

  /** Somebody hits it, or shoots at it, at a place in the world. */
  strike(v: Vehicle, at: THREE.Vector3, dir: THREE.Vector3, how: BlowKind, byPlayer = false) {
    const b = BLOWS[how], back = v.quaternion.invert(), p = at.clone().sub(v.position).applyQuaternion(back), push = dir.clone().normalize().applyQuaternion(back);
    v.body.applyImpulseAtPoint({ x: dir.x * b.rock, y: 0, z: dir.z * b.rock }, at, true);
    if (v.wrecked) { this.noises.play('tap', at, 0.5, 0.8); if (how === 'shot') this.fumes.give('spark', at, 6, { along: dir.clone().multiplyScalar(-3), about: 0.03 }); return; }
    const [y, z] = v.spec.engineAt, engine = how === 'shot' && Math.hypot(p.y - y, p.z - z) < 0.8;
    v.damage(b.toll * (engine ? 3 : 1), byPlayer); this.knocked({ vehicle: v, at: at.clone(), hard: b.hard, broken: v.knock({ at: p, push, depth: b.depth, wide: b.wide, fold: 0.4 }) });
  }

  // ------------------------------------------------------------------ every step
  fixed(dt: number, vehicles: Vehicle[]) {
    for (const v of vehicles) {
      if (v.wrecked || v.burning <= 0) continue;
      if (!this.known.has(v)) { this.known.add(v); this.host.caught(v); }
      if (v.burning > v.fuse) this.explode(v, vehicles);
    }
    for (let i = this.wrecks.length - 1; i >= 0; i--) { const w = this.wrecks[i]; w.age += dt; if (!vehicles.includes(w.v)) this.wrecks.splice(i, 1); }
  }

  /** Blow it up, whatever state it is in. */
  explode(v: Vehicle, vehicles: Vehicle[]) {
    if (v.wrecked) return; const at = v.position, r = this.rnd; this.host.soon(at);
    v.blowUp(); this.known.add(v); this.wrecks.push({ v, age: 0 });
    this.flare.at.copy(at); this.flare.t = 0; this.scorches.add(at.x, at.z, 2.6 + v.spec.half[2] * 0.7); this.noises.play('blast', at, 1, v.spec.kind === 'keke' ? 1.12 : 1);
    this.boom(at, v.velocity, v.spec.kind === 'keke' ? 0.8 : 1);
    for (const o of vehicles) {
      if (o === v) continue; const to = o.position.sub(at), far = to.length() - o.spec.half[2] * 0.7, f = force(far, BLAST.vehicles); if (f <= 0.02) continue;
      to.setY(0).normalize(); const light = Math.sqrt(1300 / o.spec.handling.mass), push = to.clone().applyQuaternion(o.quaternion.invert());
      o.shove(to.clone().multiplyScalar(6.5 * f * light).setY(3.4 * f * light), new THREE.Vector3(to.z, 0, -to.x).multiplyScalar(1.3 * f * light)); if (o.wrecked) continue;
      const h = o.spec.half, side = push.clone().multiplyScalar(-Math.min(h[0] / Math.max(1e-3, Math.abs(push.x)), h[2] / Math.max(1e-3, Math.abs(push.z)))).setY(0.15);
      const broken = o.knock({ at: side, push, depth: 0.22 * f, wide: 0.7, fold: 0.5 }); this.knocked({ vehicle: o, at: side.applyQuaternion(o.quaternion).add(o.position), hard: 9 * f, broken });
      o.damage(950 * f, v.blame); if (o.health < STAGE.fire) o.fuse = Math.min(o.fuse, 0.9 + r() * 1.1); // the next one follows shortly
    }
    this.host.blew(v, at);
  }

  /** The look of it: a white instant, a ball of fire that turns to black smoke, sparks in sheaves, dust driven along the ground, and torn metal. */
  boom(at: THREE.Vector3, along: THREE.Vector3, big = 1) {
    const F = this.fumes, r = this.rnd, c = { x: at.x, y: at.y + 0.5, z: at.z }, way = (a: number, up: number, s: number) => ({ x: Math.cos(a) * Math.cos(up) * s + along.x * 0.4, y: Math.sin(up) * s, z: Math.sin(a) * Math.cos(up) * s + along.z * 0.4 }), k = big * this.plenty;
    if (!this.soft) F.give('burst', { x: c.x, y: c.y + 0.4, z: c.z }, 3, { about: 0.3, grow: big });
    for (let i = 0; i < 40 * k; i++) F.give('ball', c, 1, { about: 0.8 * big, along: way(r() * 6.28, 0.1 + r() * 1.35, ((i < 14 ? 1.5 : 4) + r() * 8) * big), grow: (0.7 + r() * 0.5) * big });
    for (let i = 0; i < 26 * k; i++) { const a = r() * 6.28, s = 10 + r() * 9; F.give('dust', { x: at.x + Math.cos(a) * 1.2, y: 0.25, z: at.z + Math.sin(a) * 1.2 }, 1, { along: { x: Math.cos(a) * s, y: 0.4, z: Math.sin(a) * s } }); }
    for (let j = 0; j < 9; j++) { const a = r() * 6.28, up = 0.35 + r(); for (let i = 0; i < 13 * k; i++) F.give('spark', c, 1, { along: way(a + (r() - 0.5) * 0.35, up + (r() - 0.5) * 0.3, 9 + r() * 15) }); }
    if (at.distanceToSquared(Vehicle.watcher) > 130 * 130) return;
    for (let j = 0; j < 5; j++) { const w = way(r() * 6.28, 0.4 + r() * 0.9, 5 + r() * 8); this.debris.scatter('scrap', at, 12, _a.set(w.x, w.y, w.z), 2.4, 0.6); }
    this.debris.scatter('glass', _a.copy(at).setY(at.y + 0.6), 40, _b.set(0, 3, 0), 7, 0.7); this.scorches.panels(this.debris, at, big, r);
  }

  // ------------------------------------------------------------------ every frame
  /** `hidden`: the player is indoors, or a scene is on. */
  update(dt: number, vehicles: Vehicle[], camera: THREE.PerspectiveCamera, light: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; horizon: THREE.Color; daylight: number }, wind: [number, number], rain: number, hidden: boolean) {
    const F = this.fumes, eye = camera.position, P = this.plenty; let near = 1e9, glow = 0, loud = 0; const at = _b;
    F.wind.set(wind[0], wind[1]); this.charT -= dt; const char = this.charT <= 0; if (char) this.charT = 0.2;
    for (const w of this.wrecks) if (w.v.wreck) w.v.wreck.heat = clamp((1.1 - w.age / 30) * (1 - 0.4 * rain), 0, 1);
    if (!hidden && dt > 0) for (const v of vehicles) {
      if (v.health >= STAGE.light) continue; const p = v.root.position, d = p.distanceTo(eye); if (d > 190) continue;
      const [y, z] = v.spec.engineAt, seen = dt * P * (d > 90 ? 0.6 : 1), vel = v.velocity, along = { x: vel.x * 0.3, y: vel.y * 0.3, z: vel.z * 0.3 };
      let fire = 0, where = v.root.localToWorld(_a.set(0, y + 0.22, z)).clone();
      if (v.wrecked) {
        const w = this.wrecks.find((x) => x.v === v); if (!w) continue; const e = embers(w.age, rain), l = v.spec.half[2];
        const [front, top, back] = (v.wreck?.fires ?? [_a.set(0, 0.4, 0.62 * l).clone(), _a.set(0, 0.55, -0.1 * l).clone(), _a.set(0, 0.3, -0.7 * l).clone()]).map((p) => v.root.localToWorld(p.clone())); where = top; fire = e.fire;
        F.give('flame', top, seen * 34 * fire, { about: 0.65, grow: 0.8 + 0.7 * fire }); F.give('flame', front, seen * 18 * fire, { about: 0.45, grow: 0.5 + 0.6 * fire }); F.give('flame', back, seen * 14 * fire * fire, { about: 0.4, grow: 0.5 + 0.5 * fire });
        if (e.smoke > 0) F.give('column', _a.copy(top).setY(top.y + 0.9 * fire), seen * (3 + 7 * fire) * e.smoke, { about: 0.5, grow: 0.45 + 0.55 * e.smoke, dim: 0.45 + 0.5 * e.smoke });
        else if (e.haze > 0) F.give('haze', top, seen * 5 * e.haze, { about: 0.5, dim: e.haze });
        F.give('ember', top, seen * 9 * fire, { about: 0.6 });
      } else {
        const s = stageOf(v.health), k = clamp((STAGE.light - v.health) / (STAGE.light - STAGE.dark), 0, 1);
        if (s === 'light') { const c = lerp(0.62, 0.3, k); F.give('haze', where, seen * (9 + 6 * k), { along, about: 0.24, tint: [c, c, c * 1.02], dim: 0.8 + 0.5 * k }); }
        else {
          const b = clamp((STAGE.dark - v.health) / (STAGE.dark - STAGE.fire), 0, 1), c = lerp(0.17, 0.05, b); F.give('soot', s === 'fire' ? _a.copy(where).setY(where.y + 0.75) : where, seen * (13 + 9 * b), { along, about: 0.3, tint: [c, c * 0.97, c * 0.94], dim: 0.75 + 0.25 * b });
          if (s === 'fire') { // it spreads from the engine over the whole vehicle in the few seconds it has
            fire = clamp(v.burning / v.fuse, 0, 1); const l = v.spec.half[2], w = v.spec.half[0]; F.give('flame', where, seen * (30 + 26 * fire), { along, about: 0.4 + 0.2 * fire, grow: 0.7 + 0.5 * fire }); fire = 0.45 + 0.55 * fire;
            F.give('flame', v.root.localToWorld(_a.set(0, 0.62, lerp(z, 0, fire) * 0.8)), seen * 34 * fire, { along, about: w * 0.8, grow: 0.7 + 0.6 * fire }); F.give('flame', v.root.localToWorld(_a.set(w * (this.rnd() < 0.5 ? 1 : -1), -0.05, z + (this.rnd() - 0.5) * 0.35 * l)), seen * 18, { along, about: 0.2, grow: 0.55 });
            F.give('ember', where, seen * 12, { along, about: 0.4 }); if (char && d < 90) v.dents.char(_a.set(0, y + 0.2, z), 0.7 + 1.5 * fire, 0.16);
          }
        }
      }
      if (fire > 0) { F.fire(where, fire * 2); loud = Math.max(loud, fire); if (d < near) { near = d; glow = fire; at.copy(where); at.y += 0.5; } }
    }
    if (this.warm && ++this.warmed > 4) { this.warm.removeFromParent(); this.warm = null; }
    this.noises.burn(near < 1e9 && !hidden ? at : null, loud); this.debris.update(dt); this.scorches.update(dt);

    // one lamp does for all of it: the blast while it lasts, otherwise the nearest fire
    const lamp = this.shots.light, fl = this.flare; fl.t += dt; const flash = fl.t > 1.1 ? 0 : this.soft ? 0.12 * Math.sin((Math.PI * fl.t) / 1.1) : Math.exp(-fl.t / 0.2) * Math.min(1, fl.t / 0.02 + 0.4);
    if (flash > 0.01 && !hidden) { lamp.position.copy(fl.at).setY(fl.at.y + 1.6 + fl.t * 3); lamp.color.copy(HOT); lamp.distance = 55; lamp.intensity = 1500 * flash; F.fire(lamp.position, 16 * flash); }
    else if (!this.shots.busy) { lamp.distance = 22; lamp.color.copy(HOT); if (near < 1e9) lamp.position.copy(at); lamp.intensity = near < 1e9 && !hidden ? 46 * glow * (0.8 + 0.2 * Math.sin(performance.now() / 47) * Math.sin(performance.now() / 81)) : 0; }

    const s = light.sun; this.lit.toSun.copy(s.position).sub(s.target.position).normalize(); this.lit.sun.copy(s.color).multiplyScalar(s.intensity / Math.PI);
    this.lit.sky.copy(light.horizon).multiplyScalar(0.42 * light.daylight).add(_w.copy(light.hemi.color).multiplyScalar(light.hemi.intensity / Math.PI));
    camera.updateMatrixWorld(); F.update(dt, camera, this.lit); F.mesh.visible = !hidden;
  }
}
