import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { SPECS, Vehicle, type VehicleInput, type VehicleKind } from '../vehicles/Vehicle';
import { road } from '../vehicles/Drive';
import { peakPower } from '../vehicles/Powertrain';
import { gripShare, turnWheel, type WheelIn } from '../vehicles/Tyre';

const KMH = 3.6, MPH = 2.23694, CARS: VehicleKind[] = ['saloon', 'suv', 'suv08', 'korope', 'danfo'], ALL_KINDS: VehicleKind[] = [...CARS, 'keke'];
const upright = (v: Vehicle) => new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion).y;

/** Drives a real vehicle on a flat plane and reports what happened. */
class Track {
  physics = new Physics();
  async init() {
    await this.physics.init();
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(9000, 1, 9000).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff)));
    return this;
  }
  spawn(kind: VehicleKind) { const v = new Vehicle(this.physics, kind, new THREE.Vector3(0, 1, 0), 0, 0xffffff, 1); v.driver = 'ai'; this.run(v, {}, 1.5); return v; }
  /** Lowest the roof side has leaned: 1 upright, 0 on its side. */
  run(v: Vehicle, input: Partial<VehicleInput>, seconds: number, each?: (t: number) => void) {
    v.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }; let up = 1;
    for (let t = 0; t < seconds; t += FIXED_DT) { v.fixedUpdate(FIXED_DT); this.physics.world.step(this.physics.eventQueue); up = Math.min(up, upright(v)); each?.(t); }
    return up;
  }
  /** Seconds to reach `speed` (m/s) flat out from a standstill. */
  sprint(kind: VehicleKind, speed: number) { const v = this.spawn(kind); let t = 0; while (v.speed < speed && t < 60) { this.run(v, { throttle: 1 }, FIXED_DT); t += FIXED_DT; } this.off(v); return t; }
  top(kind: VehicleKind) { const v = this.spawn(kind); this.run(v, { throttle: 1 }, 100); const s = v.speed; this.off(v); return s; }
  /** Metres to stop from `speed` with the brake held down. */
  stop(kind: VehicleKind, speed: number) { const v = this.spawn(kind); v.launch(speed); const from = v.position; this.run(v, { brake: 1 }, FIXED_DT); while (v.speed > 0.3) this.run(v, { brake: 1 }, FIXED_DT); const d = from.distanceTo(v.position); this.off(v); return d; }
  off(v: Vehicle) { v.body.setEnabled(false); }
}

let track: Track;
beforeAll(async () => { track = await new Track().init(); });

describe('against the maker\'s figures and road tests', () => {
  it('makes the engine power it was sold with (kW)', () => {
    for (const [kind, kw] of [['saloon', 117], ['suv', 172], ['suv08', 201], ['korope', 36], ['keke', 7.5], ['danfo', 62]] as const) expect(Math.abs(peakPower(SPECS[kind].handling.engine) / kw - 1), kind).toBeLessThan(0.03);
  });
  it('Camry: 200 km/h and 0-100 km/h in about 10.5 s', () => {
    expect(track.top('saloon') * KMH).toBeGreaterThan(195); expect(track.top('saloon') * KMH).toBeLessThan(206);
    expect(Math.abs(track.sprint('saloon', 100 / KMH) - 10.5)).toBeLessThan(0.8);
  });
  it('Highlander 2008: 0-60 mph in 7.0 s, 182 km/h, and 70 mph to nothing in 179 feet', () => {
    expect(Math.abs(track.sprint('suv08', 60 / MPH) - 7)).toBeLessThan(0.4);
    expect(Math.abs(track.top('suv08') * KMH - 182)).toBeLessThan(3);
    expect(Math.abs(track.stop('suv08', 70 / MPH) - 54.6)).toBeLessThan(4);
  });
  it('Highlander 2004: 0-60 mph in 8 to 8.5 s', () => { expect(Math.abs(track.sprint('suv', 60 / MPH) - 8.25)).toBeLessThan(0.5); });
  it('Keke: 60 km/h, give or take 2', () => { expect(Math.abs(track.top('keke') * KMH - 60)).toBeLessThan(2.2); });
  it('both Highlanders pull away from the Camry, which goes faster in the end', () => {
    expect(track.sprint('suv08', 25)).toBeLessThan(track.sprint('suv', 25)); expect(track.sprint('suv', 25)).toBeLessThan(track.sprint('saloon', 25));
    expect(track.top('saloon')).toBeGreaterThan(track.top('suv08') + 3);
  });
  it('the speed each is said to reach is the speed it reaches', () => { for (const k of ALL_KINDS) expect(Math.abs(track.top(k) / SPECS[k].topSpeed - 1), k).toBeLessThan(0.05); });
});

describe('tyres', () => {
  it('grip builds with slip, peaks, then falls to what rubber keeps when it slides', () => {
    expect(gripShare(0, 0.8)).toBe(0); expect(gripShare(1, 0.8)).toBeCloseTo(1); expect(gripShare(0.5, 0.8)).toBeLessThan(1); expect(gripShare(8, 0.8)).toBeLessThan(0.85); expect(gripShare(50, 0.8)).toBeGreaterThan(0.8);
  });
  it('a locked wheel cannot steer, a pumped one still does', () => {
    const w: WheelIn = { omega: 60, radius: 0.33, inertia: 1.2, along: 20, across: -1, load: 4000, muX: 1, muY: 1, slide: 0.8, peak: 0.12, drive: 0, brake: 3000, abs: false };
    const turn = (abs: boolean) => { const o = { omega: 60, fx: 0, fy: 0, slip: 0 }; for (let i = 0; i < 120; i++) turnWheel({ ...w, omega: o.omega, abs }, 1 / 240, o); return { ...o }; };
    const locked = turn(false), pumped = turn(true);
    expect(locked.omega).toBe(0); expect(pumped.omega).toBeGreaterThan(40); expect(pumped.fy).toBeGreaterThan(locked.fy * 4); expect(pumped.fx).toBeLessThan(locked.fx);
  });
  it('rain and laterite make every vehicle take longer to stop', () => {
    for (const k of ALL_KINDS) {
      const dry = track.stop(k, 13.9); road.wet = 1; const wet = track.stop(k, 13.9); road.at = () => 'earth'; const mud = track.stop(k, 13.9); road.wet = 0; road.at = () => 'asphalt';
      expect(wet, k).toBeGreaterThan(dry * 1.15); expect(mud, k).toBeGreaterThan(dry * 1.15);
    }
  });
});

describe('sliding', () => {
  /** Tail angle (degrees) at its widest, and once the wheel has been let go for a while. */
  const yank = (kind: VehicleKind) => {
    const v = track.spawn(kind); v.launch(Math.min(16.7, SPECS[kind].topSpeed * 0.9)); let wide = 0; const see = () => (wide = Math.max(wide, Math.abs(v.drive.tail) * 57.3));
    let up = track.run(v, { steer: 1, handbrake: true }, 0.6, see); up = Math.min(up, track.run(v, { throttle: 0.6 }, 3, see));
    const after = Math.abs(v.drive.tail) * 57.3, still = v.speed; track.off(v); return { wide, after, up, still };
  };
  it('a pull of the handbrake throws the tail of every car out, and letting go brings it back', () => {
    for (const k of CARS) { const r = yank(k); expect(r.wide, k).toBeGreaterThan(20); expect(r.wide, k).toBeLessThan(75); expect(r.after, k).toBeLessThan(4); expect(r.still, k).toBeGreaterThan(8); expect(r.up, k).toBeGreaterThan(0.95); }
  });
  it('holding the wheel in keeps the slide going round the bend, at an angle, without spinning', () => {
    for (const wet of [0, 1]) for (const k of CARS) {
      road.wet = wet; const v = track.spawn(k); v.launch(16.7); let sideways = 0, turned = 0, wide = 0;
      const see = () => { const a = Math.abs(v.drive.tail); wide = Math.max(wide, a); if (a > 0.25) sideways += FIXED_DT; turned += Math.abs(v.body.angvel().y) * FIXED_DT; };
      track.run(v, { steer: 1, handbrake: true }, 0.6, see); track.run(v, { steer: 1, throttle: 1 }, 2.5, see); road.wet = 0;
      expect(sideways, k).toBeGreaterThan(1.2); expect(turned, k).toBeGreaterThan(wet ? 0.75 : 1.1); expect(wide, k).toBeLessThan(0.95); track.off(v);
    }
  });
  it('a keke does not drift: it leans on two wheels and carries on', () => { const r = yank('keke'); expect(r.wide).toBeLessThan(14); expect(r.up).toBeGreaterThan(0.85); });
  it('nothing falls over with the wheel thrown about at any speed', () => {
    for (const k of ALL_KINDS) for (const seconds of [3, 6, 12]) for (const handbrake of [false, true]) {
      const v = track.spawn(k); track.run(v, { throttle: 1 }, seconds);
      const up = Math.min(track.run(v, { throttle: 0.5, steer: 1, handbrake }, 2), track.run(v, { throttle: 0.5, steer: -1, handbrake }, 2));
      expect(up, `${k}, ${seconds} s, handbrake ${handbrake}`).toBeGreaterThan(0.85); track.off(v);
    }
  });
});

describe('dry road and wet', () => {
  /** Seconds of tyre noise in `seconds` of driving like this, from `speed` (m/s). */
  const skids = (kind: VehicleKind, speed: number, input: Partial<VehicleInput>, seconds: number) => {
    const v = track.spawn(kind); if (speed) v.launch(Math.min(speed, SPECS[kind].topSpeed * 0.9)); let s = 0;
    track.run(v, input, seconds, () => { if (v.velocity.length() > 0.8 && Math.max(...v.drive.skid) > 0.2) s += FIXED_DT; }); track.off(v); return s;
  };
  const HABITS: [string, number, Partial<VehicleInput>, number][] = [['full brakes', 16.7, { brake: 1 }, 2], ['pulling away', 0, { throttle: 1 }, 3], ['a bend on the gas', 12.5, { steer: 1, throttle: 1 }, 3], ['a fast bend', 20, { steer: 1, throttle: 0.5 }, 3], ['a swerve', 14, { steer: -1 }, 1]];
  it('in the dry nothing skids, whatever keys are held, until the handbrake is pulled', () => {
    for (const k of ALL_KINDS) for (const [what, speed, input, seconds] of HABITS) expect(skids(k, speed, input, seconds), `${k}, ${what}`).toBeLessThan(0.15);
    for (const k of CARS) expect(skids(k, 16.7, { steer: 1, handbrake: true }, 1), k).toBeGreaterThan(0.5);
    expect(skids('keke', 12.5, { steer: 1, handbrake: true }, 1)).toBeLessThan(0.15);
  });
  it('in the rain bends are slippery, and wheels without ABS lock', () => {
    road.wet = 1; const bend = CARS.map((k) => skids(k, 16.7, { steer: 1, throttle: 1 }, 3)), lock = (['keke', 'korope', 'danfo'] as const).map((k) => skids(k, 14, { brake: 1 }, 1.5)), abs = skids('saloon', 16.7, { brake: 1 }, 2), spin = skids('saloon', 0, { throttle: 1 }, 3); road.wet = 0;
    for (const s of bend) expect(s).toBeGreaterThan(1); for (const s of lock) expect(s).toBeGreaterThan(0.7); expect(abs).toBeLessThan(0.15); expect(spin).toBeGreaterThan(0.7);
  });
  it('a car turns harder without the skid than it did with it', () => {
    const v = track.spawn('saloon'); v.launch(16.7); let turned = 0; track.run(v, { steer: 1, throttle: 1 }, 3, () => (turned += v.body.angvel().y * FIXED_DT)); track.off(v); expect(turned * 57.3).toBeGreaterThan(66);
  });
  it('a drift lasts for as long as you steer into it on the gas, and ends when you let go', () => {
    for (const wet of [0, 1]) for (const k of ['saloon', 'suv', 'suv08'] as const) {
      road.wet = wet; const v = track.spawn(k), at: number[] = []; v.launch(16.7); track.run(v, { steer: 1, handbrake: true }, 0.5); track.run(v, { steer: 1, throttle: 1 }, 1); track.run(v, { steer: 1, throttle: 1 }, 4, () => at.push(Math.abs(v.drive.tail) * 57.3));
      const on = `${k}, ${wet ? 'wet' : 'dry'}`; expect(Math.min(...at), on).toBeGreaterThan(16); expect(Math.max(...at), on).toBeLessThan(55); expect(v.velocity.length(), on).toBeGreaterThan(6);
      track.run(v, { throttle: 0.6 }, 2); road.wet = 0; expect(Math.abs(v.drive.tail) * 57.3, on).toBeLessThan(4); track.off(v);
    }
  });
});

describe('standing', () => {
  it('rests at the height each model was cut for, and stays put', () => {
    for (const [k, y] of [['korope', 0.58], ['saloon', 0.66], ['suv', 0.74], ['suv08', 0.74]] as const) { const v = track.spawn(k), p = v.position; expect(Math.abs(p.y - y), k).toBeLessThan(0.02); track.run(v, {}, 5); expect(v.position.distanceTo(p), k).toBeLessThan(0.02); track.off(v); }
  });
  it('is sound from its first step, even put down with its wheels already on the road', () => {
    const v = new Vehicle(track.physics, 'suv', new THREE.Vector3(0, 0.72, 0), 0, 0xffffff, 1); track.run(v, {}, 0.1); expect(Number.isFinite(v.velocity.length())).toBe(true); track.off(v);
  });
  it('backs up when the brake is held at a standstill, and no faster than anyone should', () => { for (const k of ALL_KINDS) { const v = track.spawn(k); track.run(v, { brake: 1 }, 8); expect(v.speed, k).toBeLessThan(-3); expect(v.speed, k).toBeGreaterThan(-13); track.off(v); } });
});
