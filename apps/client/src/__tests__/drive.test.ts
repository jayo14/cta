import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { SPECS, Vehicle, type VehicleInput, type VehicleKind } from '../vehicles/Vehicle';

/** Drives a real vehicle on a flat plane and reports what happened. */
class Track {
  physics = new Physics();
  async init() {
    await this.physics.init();
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff)));
    return this;
  }
  spawn(kind: VehicleKind) { const v = new Vehicle(this.physics, kind, new THREE.Vector3(0, 1, 0), 0, 0xffffff, 1); v.driver = 'ai'; this.run(v, {}, 1.5); return v; }
  /** Lowest the roof side has leaned: 1 upright, 0 on its side. */
  run(v: Vehicle, input: Partial<VehicleInput>, seconds: number) {
    v.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, ...input }; let up = 1;
    for (let t = 0; t < seconds; t += FIXED_DT) { v.fixedUpdate(FIXED_DT); this.physics.world.step(this.physics.eventQueue); up = Math.min(up, new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion).y); }
    return up;
  }
}

describe('driving the korope', () => {
  let track: Track;
  beforeAll(async () => { track = await new Track().init(); });
  it('rests on its wheels at the height its model was cut for', () => {
    expect(track.spawn('korope').position.y).toBeCloseTo(0.58, 1);
  });
  it('is slower off the line than a saloon, as 660 cc should be, but keeps up with campus traffic', () => {
    const reach = (k: VehicleKind) => { const v = track.spawn(k); track.run(v, { throttle: 1 }, 6); const s = v.speed; v.body.setEnabled(false); return s; };
    const van = reach('korope'), car = reach('saloon');
    expect(van).toBeGreaterThan(11); expect(van).toBeLessThan(car);
  });
  it('stops from 50 km/h within 30 m', () => {
    const v = track.spawn('korope'); while (v.speed < 13.9) track.run(v, { throttle: 1 }, 0.2);
    const from = v.position; track.run(v, { brake: 1 }, 5); expect(from.distanceTo(v.position)).toBeLessThan(30);
  });
  it('stays on its wheels with the wheel thrown over at any speed', () => {
    for (const seconds of [3, 6, 12]) for (const handbrake of [false, true]) {
      const v = track.spawn('korope'); track.run(v, { throttle: 1 }, seconds);
      const up = Math.min(track.run(v, { throttle: 0.5, steer: 1, handbrake }, 2), track.run(v, { throttle: 0.5, steer: -1, handbrake }, 2));
      expect(up, `${seconds} s, handbrake ${handbrake}`).toBeGreaterThan(0.85); v.body.setEnabled(false);
    }
    expect(SPECS.korope.topSpeed).toBeLessThan(SPECS.saloon.topSpeed);
  });
});
