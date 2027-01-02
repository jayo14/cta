import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Physics } from '../physics/Physics';
import { Vehicle } from '../vehicles/Vehicle';
import { StoryStage } from '../core/StoryStage';

/** Clothes that arrive when the test says so, and how many figures are about. */
const load = vi.hoisted(() => ({ waiting: [] as ((ok: boolean) => void)[], alive: 0 }));
vi.mock('../actors/Humanoid', async () => {
  const T = await import('three');
  return { Humanoid: class {
    root = new T.Group(); yaw = 0; called = '';
    constructor() { load.alive++; }
    dress() { return new Promise<boolean>((done) => load.waiting.push(done)); }
    play() {} unseat() {} update() {} dispose() { load.alive--; this.root.removeFromParent(); }
  } };
});

let ph: Physics, scene: THREE.Scene, stage: StoryStage;
beforeAll(async () => { ph = new Physics(); await ph.init(); });
beforeEach(() => {
  load.waiting.length = 0; load.alive = 0; scene = new THREE.Scene(); stage = Object.create(StoryStage.prototype); // the marker needs a canvas; the people do not
  const s = stage as any; s.physics = ph; s.scene = scene; s.world = { grid: { get: () => 0 } }; s.actors = new Map(); s.loading = new Map(); s.wish = new Map(); s.tail = s.stranded = null;
});
const WHO = 'Dr. Cole', place: any = { x: 5, z: 5, name: 'gate', r: 1, spot: { x: 5, z: 5, yaw: 0 }, road: { x: 5, z: 9 } };
const keke = () => { const v = new Vehicle(ph, 'keke', new THREE.Vector3(0, 0.75, 0), 0); v.sit = () => {}; scene.add(v.root); return v; };
const arrive = async () => { for (const f of load.waiting.splice(0)) f(true); await new Promise((r) => setTimeout(r)); };

describe('somebody who rides along in the story', () => {
  it('sits in the vehicle once they are there', async () => { const v = keke(); void stage.board(WHO, v); await arrive(); expect(stage.boarded).toBe(v); expect(stage.passenger()).toBe(WHO); });
  it('gets out at the end of a ride that was over before they had loaded', async () => {
    const v = keke(); void stage.board(WHO, v); void stage.stand(WHO, place, 'gate'); await arrive();
    expect(stage.boarded).toBeNull(); expect(stage.actor(WHO)!.h.root.parent).toBe(scene); expect(stage.actor(WHO)!.at.x).toBe(5);
  });
  it('is one person, even when sent away and called back while loading', async () => {
    const v = keke(); void stage.stand(WHO, place, 'gate'); stage.dismiss(WHO); void stage.board(WHO, v); await arrive(); expect(load.alive).toBe(1); expect(stage.boarded).toBe(v);
  });
  it('stays away when sent away while loading', async () => { void stage.stand(WHO, place, 'gate'); stage.dismiss(WHO); await arrive(); expect(load.alive).toBe(0); expect(stage.actor(WHO)).toBeNull(); });
  it('waits for the next vehicle when this one is taken away', async () => {
    const v = keke(), next = keke(); void stage.board(WHO, v); await arrive(); stage.jumpOut(v); v.dispose();
    expect(stage.boarded).toBeNull(); expect(stage.stranded).toBe(WHO); void stage.board(WHO, next); expect(stage.boarded).toBe(next); expect(stage.stranded).toBeNull();
  });
  it('waits for the next vehicle when this one went while they loaded', async () => { const v = keke(); void stage.board(WHO, v); v.dispose(); await arrive(); expect(stage.boarded).toBeNull(); expect(stage.stranded).toBe(WHO); });
});
