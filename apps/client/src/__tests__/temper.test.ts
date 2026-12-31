import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIXED_DT as DT, L, Physics, RAPIER, groups } from '../physics/Physics';
import { NPC } from '../actors/NPC';
import { reply, saw, type Reply, type Sight } from '../actors/Temper';
import { RoadGraph } from '../world/RoadGraph';

const N = 400, share = (female: boolean, lead: Sight, role: any = 'student') => { const n: Record<Reply, number> = { fight: 0, back: 0, flee: 0 }; for (let i = 0; i < N; i++) n[reply({ female, role, nerve: (i + 0.5) / N }, lead)] += 1 / N; return n; };
const dare: Sight = { female: false, arm: 'none' }, favour: Sight = { female: true, arm: 'none' };

describe('what people do who have been hit', () => {
  it('most men fight a man; not one hits a woman, and most get out of her way without running', () => {
    const a = share(false, dare), b = share(false, favour); expect(a.fight).toBeGreaterThan(0.5); expect(a.flee).toBeGreaterThan(0.1); expect(b.fight).toBe(0); expect(b.back).toBeGreaterThan(0.75);
  });
  it('some women fight a man, and more of them a woman', () => { const a = share(true, dare).fight, b = share(true, favour).fight; expect(a).toBeGreaterThan(0.15); expect(a).toBeLessThan(0.45); expect(b).toBeGreaterThan(a + 0.2); });
  it('nobody takes on a pistol, fewer a club, and the old do not brawl', () => {
    for (const f of [true, false]) expect(share(f, { female: false, arm: 'gun' }).flee).toBeCloseTo(1); expect(share(false, { female: false, arm: 'club' }).fight).toBeLessThan(share(false, dare).fight * 0.6);
    expect(share(false, dare, 'elder').fight).toBe(0); expect(share(false, dare, 'elder').back).toBeGreaterThan(share(false, dare).back);
  });
  it('most who only see a fist fight stop and watch; with a weapon about they go', () => { let w = 0; for (let i = 0; i < 100; i++) if (saw({ female: false, nerve: i / 100 }, dare) === 'back') w++; expect(w).toBeGreaterThan(55); expect(w).toBeLessThan(90); expect(saw({ female: false, nerve: 0 }, { female: false, arm: 'gun' })).toBe('flee'); });
});

let ph: Physics; const all: NPC[] = []; let spot = 0;
beforeAll(async () => { ph = new Physics(); await ph.init(); ph.world.createCollider(RAPIER.ColliderDesc.cuboid(2000, 1, 2000).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, 0xffff))); });
afterEach(() => { for (const n of all.splice(0)) n.body.dispose(); });
const roads = new RoadGraph(); roads.addPolyline([[-900, 40], [900, 40]], 6, 'service', false); roads.finalize();
/** Somebody in front of the lead. Only the figure is a stand-in. */
function meet(o: { female?: boolean; nerve?: number; lead?: Sight; n?: number } = {}) {
  NPC.lead = o.lead ?? dare; const me = new THREE.Vector3(spot += 60, 0, 0), nothing = () => {}, blows: NPC[] = [], when: number[] = [];
  const make = (i: number) => {
    const n = new NPC(ph, new THREE.Vector3(me.x + i * 0.7, 0.05, 1.1), !!o.female), h: any = { gaze: { to: null }, root: new THREE.Group(), map: {}, yaw: Math.PI, currentName: '', upperName: '', progress: 1, ragdoll: { pelvisPosition: () => n.body.feet.clone(), speed: () => 0, active: false }, gait: { set: {} }, stance: {}, update: nothing, move: nothing, holds: nothing, shelter: nothing, setUpper: nothing, clip: () => undefined, play(c: string) { this.currentName = c; }, goRagdoll: nothing, recover: () => n.body.feet.clone() };
    (n as any).humanoid = h; n.ready = true; n.nerve = o.nerve ?? 0; n.state = 'idle'; (n as any).timer = 99; n.onPunchPlayer = (x) => { blows.push(x); when.push(NPC.now); }; all.push(n); return n;
  };
  const people = Array.from({ length: o.n ?? 1 }, (_, i) => make(i)), step = (s: number, foot = true) => { for (let t = 0; t < s; t += DT) { NPC.now += DT; for (const n of people) n.update(DT, roads, me, foot); ph.world.step(ph.eventQueue); } };
  const hit = (n = people[0], dmg = 20) => n.punched(new THREE.Vector3(0, 0, 1), dmg); step(DT); return { me, n: people[0], people, step, hit, blows, when, far: () => people[0].body.feet.distanceTo(me) };
}

describe('and how they do it', () => {
  it('a bold man hits back until he is put down twice, and then has had enough', () => {
    const s = meet(); s.hit(); s.step(1); expect(s.n.state).toBe('fight'); s.step(5); expect(s.blows.length).toBeGreaterThan(1); expect(s.far()).toBeLessThan(2.2);
    for (let k = 0; k < 2; k++) { s.n.punched(new THREE.Vector3(0, 0, 1), 200, true); (s.n as any).health = 50; (s.n as any).state = 'ragdoll'; s.step(5); } expect(s.n.reply).toBe('flee'); expect(s.n.state).not.toBe('fight');
  });
  it('a man hit by Favour backs off facing her, slowly, and never touches her', () => {
    const s = meet({ lead: favour, nerve: 0.1 }); s.hit(); s.step(1.2); expect(s.n.state).toBe('back'); let quick = 0; for (let i = 0; i < 24; i++) { s.step(0.1); quick = Math.max(quick, s.n.pace.length()); }
    expect(s.far()).toBeGreaterThan(2.6); expect(s.far()).toBeLessThan(6); expect(quick).toBeLessThan(2.8); const q = s.n.body.feet; expect(Math.sin(s.n.humanoid.yaw) * (s.me.x - q.x) + Math.cos(s.n.humanoid.yaw) * (s.me.z - q.z)).toBeGreaterThan(0.9 * s.far());
    s.step(12); expect(s.n.state).toBe('walk'); expect(s.blows.length).toBe(0);
  });
  it('gives way again when she follows', () => { const s = meet({ lead: favour, nerve: 0.1 }); s.hit(); s.step(3); s.me.z = s.n.body.feet.z - 1.2; expect(s.n.state).toBe('back'); let low = 9; for (let i = 0; i < 26; i++) { s.step(0.1); low = Math.min(low, s.far()); } expect(low).toBeGreaterThan(1.1); expect(s.far()).toBeGreaterThan(2.2); });
  it('several take turns: no two blows at once', () => { const s = meet({ n: 3 }); for (const n of s.people) s.hit(n); s.step(9); expect(new Set(s.blows).size).toBeGreaterThan(1); for (let i = 1; i < s.when.length; i++) expect(s.when[i] - s.when[i - 1]).toBeGreaterThan(0.3); });
  it('nobody goes on hitting somebody who is down', () => { const s = meet(); s.hit(); s.step(1.5); const b = s.blows.length; s.step(6, false); expect(s.blows.length - b).toBeLessThanOrEqual(1); expect(s.n.state).toBe('walk'); });
  it('friends stand by a friend; others watch from further off; a trader stays with the goods', () => {
    const s = meet({ n: 3 }), at = s.n.position; s.people[1].sees(at, s.me, true); expect(s.people[1].state).toBe('fight'); s.people[2].sees(at, s.me, false); expect(s.people[2].state).toBe('back'); s.step(4); expect(s.people[2].body.feet.distanceTo(s.me)).toBeGreaterThan(3.8);
    const t = meet(); t.n.placeAtPost(t.me.x, 2, 0); t.n.sees(at, t.me, false); expect(t.n.state).toBe('idle');
  });
  it('security is security, whoever it is', () => { const n = new NPC(ph, new THREE.Vector3(-80, 0, 0), false, true); all.push(n); NPC.lead = favour; expect(n.reply).toBe('fight'); });
});
