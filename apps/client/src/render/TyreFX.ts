import * as THREE from 'three';
import type { Vehicle } from '../vehicles/Vehicle';
import type { Surface } from '../vehicles/Tyre';
import { clamp } from '../core/math';

/** Metres between the points of a skid mark, and how far from the camera anything is drawn. */
const STEP = 0.22, REACH = 110;
const LOOSE: Record<Surface, boolean> = { asphalt: false, paving: false, earth: true, grass: true };

interface Trail { on: boolean; begun: boolean; at: THREE.Vector3; left: THREE.Vector3; right: THREE.Vector3; dark: number }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; from: number; to: number; r: number; g: number; b: number; a: number }

/** What a wheel throws up: rubber smoke, laterite dust, spray off a wet road, or mud. Colours are what they look like in full daylight. */
const SMOKE = { r: 0.82, g: 0.82, b: 0.84, a: 0.22, life: 1.8, from: 0.45, to: 2.7, rise: 0.55, carry: 0.1 };
const DUST = { r: 0.66, g: 0.4, b: 0.25, a: 0.17, life: 2.1, from: 0.5, to: 3.2, rise: 0.45, carry: 0.16 };
const SPRAY = { r: 0.8, g: 0.84, b: 0.88, a: 0.085, life: 0.6, from: 0.2, to: 1.35, rise: 1.15, carry: 0.5 };
/** a hurt engine: first it steams, then it burns oil */
const STEAM = { r: 0.86, g: 0.87, b: 0.88, a: 0.24, life: 1.6, from: 0.3, to: 1.9, rise: 1.5, carry: 0.3 };
const BURNT = { r: 0.07, g: 0.066, b: 0.062, a: 0.5, life: 2.5, from: 0.4, to: 2.7, rise: 1.7, carry: 0.25 };
const MUD = { r: 0.36, g: 0.21, b: 0.13, a: 0.4, life: 0.4, from: 0.1, to: 0.32, rise: 1.7, carry: 0.3 };

/**
 * Skid marks, tyre smoke, dust, spray and engine smoke for every vehicle near the camera. Marks are one mesh of quads used in rotation, so the
 * oldest are painted over first; puffs are one set of points. Both only read what the tyres are already doing (Drive).
 */
export class TyreFX {
  readonly marks: THREE.Mesh; readonly puffs: THREE.Points;
  /** loudest skid this frame, 0 to 1: on hard road (squeals) and on loose ground (rumbles) */
  squeal = 0; rumble = 0;
  private trails = new WeakMap<Vehicle, Trail[]>();
  private next = 0; private pool: Puff[] = []; private tick = 0; private readonly at = new THREE.Vector3();
  private readonly pos: THREE.BufferAttribute; private readonly col: THREE.BufferAttribute;
  private readonly pPos: THREE.BufferAttribute; private readonly pCol: THREE.BufferAttribute; private readonly pSize: THREE.BufferAttribute;

  constructor(scene: THREE.Object3D, private quads = 1600, private most = 320) {
    const g = new THREE.BufferGeometry(), index = new Uint32Array(quads * 6);
    for (let i = 0; i < quads; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    this.pos = new THREE.BufferAttribute(new Float32Array(quads * 12), 3).setUsage(THREE.DynamicDrawUsage); this.col = new THREE.BufferAttribute(new Float32Array(quads * 16), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos).setAttribute('color', this.col).setIndex(new THREE.BufferAttribute(index, 1));
    // black over whatever is there darkens it, by day and by night
    this.marks = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.marks.frustumCulled = false; this.marks.renderOrder = 5; this.marks.name = 'skid-marks';

    const p = new THREE.BufferGeometry();
    this.pPos = new THREE.BufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage); this.pCol = new THREE.BufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); this.pSize = new THREE.BufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage);
    p.setAttribute('position', this.pPos).setAttribute('color', this.pCol).setAttribute('puff', this.pSize);
    const m = new THREE.PointsMaterial({ map: cloud(), size: 1, vertexColors: true, transparent: true, depthWrite: false });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('uniform float size;', 'uniform float size; attribute float puff;').replace('gl_PointSize = size;', 'gl_PointSize = size * puff;'); };
    this.puffs = new THREE.Points(p, m); this.puffs.frustumCulled = false; this.puffs.renderOrder = 20; this.puffs.name = 'tyre-smoke';
    scene.add(this.marks, this.puffs);
  }

  /** `light` is how bright the scene is (0 to 1), `wet` how much water lies on the road. */
  update(dt: number, vehicles: Vehicle[], eye: THREE.Vector3, light: number, wet: number) {
    this.squeal = this.rumble = 0; this.tick += dt;
    for (const v of vehicles) {
      const away = v.root.position.distanceTo(eye); if (away > REACH) { this.trails.delete(v); continue; }
      if (v.health < 400) this.throw(v.health < 180 ? BURNT : STEAM, v.root.localToWorld(this.at.set(0, v.spec.engineAt[0], v.spec.engineAt[1])), v.velocity, dt * (v.health < 180 ? 26 : 14 + (400 - v.health) / 16), dt);
      if (v.body.isSleeping()) continue;
      this.wheels(v, dt, wet, 1 - away / REACH);
    }
    this.fly(dt, light);
  }

  private wheels(v: Vehicle, dt: number, wet: number, near: number) {
    const d = v.drive, wheels = v.spec.wheels, vel = v.velocity, speed = vel.length();
    let trails = this.trails.get(v); if (!trails) this.trails.set(v, (trails = wheels.map(() => ({ on: false, begun: false, at: new THREE.Vector3(), left: new THREE.Vector3(), right: new THREE.Vector3(), dark: 0 }))));
    for (let i = 0; i < wheels.length; i++) {
      const t = trails[i], skid = d.load[i] > 0 ? d.skid[i] : 0, at = d.patch[i], ground = d.ground[i], loose = LOOSE[ground];
      if (loose) this.rumble = Math.max(this.rumble, Math.max(skid, clamp((speed - 3) / 25, 0, 0.35)) * near); else this.squeal = Math.max(this.squeal, skid * near * (1 - wet * 0.75));

      // marks: water lifts the rubber, so a wet road hardly keeps any
      const dark = skid * (loose ? 0.42 : 0.62 * (1 - wet * 0.8));
      if (dark < 0.05) t.on = false;
      else if (!t.on) { t.on = true; t.begun = false; t.at.copy(at); t.dark = dark * 0.3; }
      else if (t.at.distanceToSquared(at) > STEP * STEP) {
        const nx = -(at.z - t.at.z), nz = at.x - t.at.x, l = (wheels[i].radius * 0.31) / Math.hypot(nx, nz);
        if (t.at.distanceToSquared(at) > 9) t.on = false; // carried or put somewhere else
        else {
          if (!t.begun) { t.left.set(t.at.x + nx * l, t.at.y, t.at.z + nz * l); t.right.set(t.at.x - nx * l, t.at.y, t.at.z - nz * l); t.begun = true; }
          this.quad(t.left, t.right, t.dark, at.x + nx * l, at.x - nx * l, at.y, at.z + nz * l, at.z - nz * l, dark);
          t.left.set(at.x + nx * l, at.y, at.z + nz * l); t.right.set(at.x - nx * l, at.y, at.z - nz * l); t.at.copy(at); t.dark = dark;
        }
      }

      // what flies off it
      if (loose && wet < 0.4) this.throw(DUST, at, vel, dt * 20 * Math.max(skid, wheels[i].rear ? clamp((speed - 4) / 16, 0, 0.55) : 0) * (ground === 'grass' ? 0.4 : 1), dt);
      else if (!loose && wet < 0.4) this.throw(SMOKE, at, vel, dt * 30 * clamp((skid - 0.3) / 0.7, 0, 1) * clamp(d.rub[i] / 6, 0, 1), dt);
      else if (loose) this.throw(MUD, at, vel, dt * 22 * wet * Math.max(skid, wheels[i].rear ? clamp((speed - 4) / 16, 0, 0.6) : 0), dt);
      else this.throw(SPRAY, at, vel, dt * 62 * wet * clamp((speed - 5) / 15, 0, 1) ** 1.3 * (wheels[i].rear ? 1.3 : 0.7), dt);
    }
  }

  private quad(l: THREE.Vector3, r: THREE.Vector3, before: number, lx: number, rx: number, y: number, lz: number, rz: number, now: number) {
    const k = this.next, p = this.pos.array as Float32Array, c = this.col.array as Float32Array, up = 0.045;
    p.set([l.x, l.y + up, l.z, r.x, r.y + up, r.z, lx, y + up, lz, rx, y + up, rz], k * 12);
    for (let i = 0; i < 4; i++) c[k * 16 + i * 4 + 3] = i < 2 ? before : now;
    this.pos.addUpdateRange(k * 12, 12); this.col.addUpdateRange(k * 16, 16); this.pos.needsUpdate = this.col.needsUpdate = true;
    this.next = (k + 1) % this.quads;
  }

  /** Lets go `many` puffs on average (a fraction is a chance). */
  private throw(k: typeof SMOKE, at: THREE.Vector3, vel: THREE.Vector3, many: number, dt: number) {
    for (let n = Math.floor(many + Math.random()); n > 0; n--) {
      if (this.pool.length >= this.most) this.pool.shift();
      const s = () => Math.random() - 0.5, size = 0.75 + Math.random() * 0.5, back = Math.random() * dt; // spread along the way it came
      this.pool.push({ x: at.x - vel.x * back + s() * 0.3, y: at.y + 0.12, z: at.z - vel.z * back + s() * 0.3, vx: vel.x * k.carry + s() * 0.9, vy: k.rise * (0.6 + Math.random() * 0.8), vz: vel.z * k.carry + s() * 0.9,
        age: 0, life: k.life * (0.7 + Math.random() * 0.6), from: k.from * size, to: k.to * size, r: k.r, g: k.g, b: k.b, a: k.a });
    }
  }

  private fly(dt: number, light: number) {
    const p = this.pPos.array as Float32Array, c = this.pCol.array as Float32Array, z = this.pSize.array as Float32Array;
    this.pool = this.pool.filter((q) => (q.age += dt) < q.life);
    const slow = Math.exp(-1.6 * dt);
    this.pool.forEach((q, i) => {
      q.vx *= slow; q.vz *= slow; q.vy *= Math.exp(-0.7 * dt); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const t = q.age / q.life, size = q.from + (q.to - q.from) * Math.sqrt(t);
      p[i * 3] = q.x; p[i * 3 + 1] = q.y + size * 0.3; p[i * 3 + 2] = q.z; z[i] = size;
      c[i * 4] = q.r * light; c[i * 4 + 1] = q.g * light; c[i * 4 + 2] = q.b * light; c[i * 4 + 3] = q.a * Math.min(1, t * 9) * (1 - t);
    });
    this.puffs.geometry.setDrawRange(0, this.pool.length); this.puffs.visible = this.pool.length > 0;
    if (this.pool.length) this.pPos.needsUpdate = this.pCol.needsUpdate = this.pSize.needsUpdate = true;
  }

  get count() { return { puffs: this.pool.length, marks: this.next }; }
}

/** A soft, uneven blob, drawn once. */
function cloud() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * S * 0.2, r = S * (0.12 + Math.random() * 0.16), x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, 'rgba(255,255,255,.22)'); b.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = b; g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
