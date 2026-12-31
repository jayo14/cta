import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT as DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { Vehicle } from '../vehicles/Vehicle';
import { AIDriver } from '../vehicles/Traffic';
import { RoadGraph } from '../world/RoadGraph';
import { kekeFare } from '../gameplay/Vendors';
import { Player } from '../actors/Player';
import { Boarding } from '../actors/Boarding';
import { KekeRide, type Stop } from '../core/KekeRide';

let ph: Physics;
beforeAll(async () => { ph = new Physics(); await ph.init(); ph.world.createCollider(RAPIER.ColliderDesc.cuboid(2000, 1, 2000).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff))); });
beforeEach(() => { AIDriver.walkers = []; });
/** what a test leaves on the road would be in the next one's way */
const left: Vehicle[] = [], bodies: Player[] = [];
afterEach(() => { for (const v of left.splice(0)) v.dispose(); for (const p of bodies.splice(0)) p.body.dispose(); });

/** A block of streets, 7 m wide: a square of 160 m with one side one-way (from north to south) and a footpath across the middle. */
function block() {
  const r = new RoadGraph(); r.addPolyline([[0, 0], [160, 0]], 7, 'residential', false); r.addPolyline([[160, 0], [160, 160]], 7, 'residential', false);
  r.addPolyline([[160, 160], [0, 160]], 7, 'residential', false); r.addPolyline([[0, 160], [0, 0]], 7, 'residential', true); r.addPolyline([[0, 0], [160, 160]], 2, 'track', false); r.finalize(); return r;
}
const keke = (roads: RoadGraph, edge: number, t: number, toB = true) => { const v = new Vehicle(ph, 'keke', new THREE.Vector3(0, 0.75, 0), 0), d = new AIDriver(v, ph, roads); d.place(edge, t, toB); v.driver = 'ai'; left.push(v); return { v, d }; };
const drive = (o: ReturnType<typeof keke>, seconds: number, until?: () => boolean) => { let t = 0; for (; t < seconds; t += DT) { o.d.update(DT); o.v.fixedUpdate(DT); ph.world.step(ph.eventQueue); if (until?.()) break; } return t; };

describe('a keke for hire', () => {
  it('pulls in to the kerb by whoever hails it, waits, and drives on when they do not come', () => {
    const roads = block(), k = keke(roads, 0, 0.1), at = new THREE.Vector3(70, 0, 5), before = k.v.position.z; k.d.hail(at, 5); drive(k, 25, () => k.d.standing);
    expect(k.d.standing).toBe(true); expect(Math.abs(k.v.position.x - at.x)).toBeLessThan(3.5); expect(k.v.position.z).toBeGreaterThan(before); expect(at.z - k.v.position.z).toBeLessThan(3.2); // nearer the kerb than its lane
    drive(k, 8); expect(k.d.standing).toBe(false); expect(k.v.speed).toBeGreaterThan(2);
  });
  it('takes somebody round the corners to where they want to go, and stops there', () => {
    const roads = block(), k = keke(roads, 0, 0.2), far = k.d.carry(80, 170)!; expect(far).toBeGreaterThan(330); expect(far).toBeLessThan(400);
    const t = drive(k, 120, () => k.d.arrived); expect(k.d.arrived).toBe(true); expect(t).toBeGreaterThan(20); expect(Math.hypot(k.v.position.x - 80, k.v.position.z - 160)).toBeLessThan(6);
  });
  it('keeps to one-way streets and off footpaths', () => {
    const roads = block(), home = roads.towards(0, true), n = (x: number, z: number) => roads.nodes.findIndex((q) => q.x === x && q.z === z);
    expect(roads.edges[home[n(160, 160)]].hw).not.toBe('track'); expect(roads.towards(n(0, 160), true)[n(0, 0)]).toBe(0); // the long way round, not up the one-way
    expect(roads.edges[roads.towards(n(0, 160))[n(0, 0)]].oneway).toBe(true); // people on foot may
  });
  it('a ride that is skipped ends just short of the place, and still pulls in there', () => {
    const roads = block(), k = keke(roads, 0, 0.2); k.d.carry(80, 170); k.d.jumpAhead(); drive(k, 15, () => k.d.arrived); expect(k.d.arrived).toBe(true); expect(Math.hypot(k.v.position.x - 80, k.v.position.z - 160)).toBeLessThan(6);
    k.d.release(); drive(k, 4); expect(k.v.speed).toBeGreaterThan(2);
  });
  it('costs what it costs on campus: N200 as far as ICT or the Activities Centre from either gate, N300 beyond', () => {
    const line = { first: { x: -1063, z: -630 }, third: { x: 1055.6, z: 611.4 }, middle: [{ x: -502, z: -176 }, { x: -307, z: -292 }] }, { first, third } = line, ict = line.middle[0], act = line.middle[1], library = { x: -195, z: 209 }, agric = { x: 795, z: 365 }, bursary = { x: -780, z: -420 };
    const pay = (a: typeof first, b: typeof first) => kekeFare(a, b, line);
    for (const to of [bursary, ict, act]) expect(pay(first, to)).toBe(200); for (const to of [library, agric, third]) expect(pay(first, to)).toBe(300);
    for (const to of [agric, library, act, ict]) expect(pay(third, to)).toBe(200); for (const to of [bursary, first]) expect(pay(third, to)).toBe(300);
    expect(pay(ict, first)).toBe(200); expect(pay(act, third)).toBe(200);
  });
});

/** The whole of it with a real player, on foot and in the seat; only the figure is a stand-in. */
function street(o: { money?: number; riders?: number } = {}) {
  const roads = block(), k = keke(roads, 0, 0.05), scene = new THREE.Scene() as any, feet = new THREE.Vector3(60, 0, 5); (k.d as any).aboard = o.riders ?? 0; let seen: string[] = [], said: string[] = [], money = o.money ?? 1000, menu: { items: { label: string; right?: string; fn: () => void }[] } | null = null, wanted = false, reached: Stop | null = null;
  const nothing = () => {}, h: any = { gaze: { to: null }, root: new THREE.Group(), map: {}, yaw: 0, currentName: '', upperName: '', progress: 1, ragdoll: {}, gait: { set: {} }, stance: { anticipate: nothing, land: nothing, release: nothing }, update: nothing, unseat: nothing, melt: nothing, move: nothing, setUpper: nothing, play(n: string) { this.currentName = n; seen.push(n); }, clip: () => undefined };
  const p = new Player(ph, feet); (p as any).humanoid = h; bodies.push(p); scene.add(h.root); const down = new Set<string>(), hit = new Set<string>();
  const input: any = { arrows: false, isDown: (c: string) => down.has(c), wasPressed: (c: string) => hit.has(c), consume: (c: string) => hit.delete(c), moveX: () => 0, moveZ: () => 0, attackPressed: () => false, aimDown: () => false, guardDown: () => false, qPressed: () => false, jumpPressed: () => hit.has('Space'), jumpDown: () => false, crouchPressed: () => false, sprintDown: () => false, usePressed: () => hit.has('KeyF'), interactPressed: () => hit.has('KeyE'), mouseDown: [], mousePressed: [] };
  const cam: any = { basis: () => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0) }), yaw: 0, pitch: 0 }, later: { t: number; fn: () => void }[] = []; let now = 0;
  const boarding = new Boarding({ player: () => p, scene: () => scene, sound: nothing, blocked: () => false, halt: () => { throw new Error('a passenger holds nobody up'); }, taking: () => { throw new Error('nothing is stolen'); }, driverOf: () => { throw new Error('nobody is thrown out'); }, seated: nothing, left: nothing });
  const ride = new KekeRide({ player: () => p, boarding, input: () => input, drivers: () => [k.d], wanted: () => wanted, money: () => money, pay: (n) => { money -= n; }, fare: (a, b) => kekeFare(a, b, { first: { x: 0, z: 0 }, third: { x: 160, z: 160 }, middle: [{ x: 110, z: 0 }] }), stops: () => [{ x: 80, z: 170, name: 'the far side' }, { x: 62, z: 4, name: 'here' }], ask: (m) => { menu = m; }, says: (_w, t) => said.push(t), notify: nothing, fade: nothing, later: (t, fn) => later.push({ t: now + t, fn }), skipped: nothing, reached: (to) => { reached = to; } });
  const step = (seconds: number, until?: () => boolean) => { for (let t = 0; t < seconds; t += DT) { now += DT; boarding.update(DT, nothing); ride.update(); p.update(DT, input, cam); if (hit.has('KeyE') && p.onFoot) ride.use(true) || ride.use(false); for (const q of later.filter((x) => x.t <= now)) { later.splice(later.indexOf(q), 1); q.fn(); } AIDriver.walkers = p.onFoot ? [{ at: p.body.feet, vel: p.stride.vel, you: true }] : []; k.d.update(DT); k.v.fixedUpdate(DT); ph.world.step(ph.eventQueue); hit.clear(); if (until?.()) return true; } return false; };
  const press = (c: string) => { hit.add(c); step(DT * 0.5); };
  /** call it, get in and set off */
  const off = () => { step(8, () => !!ride.near()); press('KeyE'); expect(step(15, () => !!ride.near()?.here), 'it stops for her').toBe(true); press('KeyE'); expect(menu, 'he asks where to').not.toBeNull(); const m = menu!; m.items[0].fn(); expect(step(9, () => ride.seated), 'she sits').toBe(true); return m; };
  return { k, p, ride, boarding, step, press, off, seen, said, get money() { return money; }, get reached() { return reached; }, trouble: () => { wanted = true; } };
}

describe('riding in one', () => {
  it('call, get in the back, ride there, pay and get out; the driver stays at the handlebars and drives on', () => {
    const s = street(), m = s.off(); expect(m.items.map((i) => i.label)).toEqual(['the far side']); // not to where she stands already
    expect(s.p.riding).toBe(true); expect(s.p.vehicle).toBe(s.k.v); expect(s.k.v.driver).toBe('ai'); expect(s.seen).toContain('Sitting_Idle_Loop'); expect(s.seen).not.toContain('Driving_Loop'); expect(s.p.humanoid.root.position.z).toBeLessThan(-0.3); expect(s.p.humanoid.root.position.x).toBeLessThan(-0.2); // on the back bench, by the kerb
    expect(s.step(100, () => !s.ride.on)).toBe(true); const at = s.p.position; expect(Math.hypot(at.x - 80, at.z - 160)).toBeLessThan(8); expect(at.z).toBeLessThan(157.5); // on the kerb, not in the road
     expect(s.p.onFoot).toBe(true); expect(s.p.riding).toBe(false);
    expect(s.money).toBe(1000 - Number(m.items[0].right!.slice(1))); expect(s.reached?.name).toBe('the far side'); expect(s.k.v.driver).toBe('ai'); s.step(5); expect(s.k.v.position.distanceTo(s.p.position)).toBeGreaterThan(8);
  });
  it('can be skipped, with the same ending', () => { const s = street(); s.off(); s.step(1); s.press('Space'); expect(s.step(20, () => !s.ride.on)).toBe(true); expect(Math.hypot(s.p.position.x - 80, s.p.position.z - 160)).toBeLessThan(8); expect(s.money).toBeLessThan(1000); });
  it('stops on the way when asked, for no more than the way so far', () => { const s = street(), m = s.off(); s.step(4); s.press('KeyE'); expect(s.step(12, () => !s.ride.on)).toBe(true); expect(s.p.onFoot).toBe(true); expect(s.p.position.x).toBeLessThan(170); expect(1000 - s.money).toBe(200); expect(200).toBeLessThanOrEqual(Number(m.items[0].right!.slice(1))); expect(s.reached).toBeNull(); });
  it('is not to be had without the fare, with the bench full, or with security behind you', () => {
    const poor = street({ money: 50 }); poor.step(8, () => !!poor.ride.near()); poor.press('KeyE'); poor.step(15, () => !!poor.ride.near()?.here); let asked = false; try { poor.off(); } catch { asked = true; } expect(asked).toBe(true); expect(poor.ride.on).toBe(false); expect(poor.said.some((t) => t.includes('Come back when you have it'))).toBe(true);
    const full = street({ riders: 3 }); expect(full.step(6, () => !!full.ride.near())).toBe(false); const run = street(); run.trouble(); expect(run.step(6, () => !!run.ride.near())).toBe(false);
  });
  it('ends when security comes: the driver wants no trouble, and no money', () => { const s = street(); s.off(); s.step(3); s.trouble(); expect(s.step(15, () => !s.ride.on)).toBe(true); expect(s.money).toBe(1000); expect(s.p.onFoot).toBe(true); });
  it('leaves nobody half way in when the story takes over', () => { const s = street(); s.off(); s.ride.end(); s.boarding.clear(); s.p.exitVehicle(new THREE.Scene() as any); expect(s.ride.on).toBe(false); expect(s.boarding.busy).toBe(false); expect(s.p.riding).toBe(false); expect(s.k.v.driver).toBe('ai'); s.step(4); expect(s.k.v.speed).toBeGreaterThan(1.5); });
});
