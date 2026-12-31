import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bill, GONE, LOST, planFor, playersFault, Quarrel, RoadRage, SMASH, TAP, type Lead, type Plan } from '../core/RoadRage';

const V = (x: number, z: number) => new THREE.Vector3(x, 0, z), N = 500;
const share = (female: boolean, lead: boolean, o: Partial<{ role: any; hired: boolean; hard: number }> = {}) => { const n: Record<Plan, number> = { window: 0, shout: 0, drag: 0, report: 0, leave: 0 }; for (let i = 0; i < N; i++) n[planFor({ female, nerve: (i + 0.5) / N, role: o.role ?? 'staff', hired: !!o.hired }, lead, o.hard ?? 7)] += 1 / N; return n; };

describe('what a driver does who has been hit', () => {
  it('depends on them, on who did it, and on how hard it was', () => {
    const him = share(false, false), her = share(false, true); expect(him.drag).toBeGreaterThan(0.2); expect(him.shout).toBeGreaterThan(him.drag); expect(him.leave).toBeGreaterThan(0.05); expect(him.report).toBeGreaterThan(0.05);
    expect(her.drag).toBe(0); expect(her.shout).toBeGreaterThan(0.5); expect(share(true, true).drag).toBeGreaterThan(share(true, false).drag); expect(share(false, false, { hard: TAP - 1 }).window).toBeCloseTo(1);
    expect(share(false, false, { hired: true }).drag).toBeGreaterThan(him.drag); expect(share(false, false, { role: 'elder' }).drag).toBe(0);
  });
  it('knows who drove into whom', () => {
    expect(playersFault(V(0, 0), V(0, 12), V(0, 4), V(0, 3))).toBe(true); expect(playersFault(V(0, 0), V(0, 0), V(0, -4), V(0, 9))).toBe(false); // run into from behind while standing
    expect(playersFault(V(0, 0), V(0, 9), V(0, 4), V(0, -5))).toBe(true); expect(playersFault(V(0, 0), V(0, 4), V(0, 4), V(0, -11))).toBe(false); expect(playersFault(V(0, 0), V(10, 0), V(4, 0), V(0, 8))).toBe(true);
  });
  it('asks for round sums that a keke or a car might cost', () => { expect(bill(4, 'keke')).toBe(1000); expect(bill(12, 'saloon')).toBeGreaterThan(bill(5, 'saloon')); expect(bill(99, 'suv')).toBe(10000); expect(bill(1, 'keke')).toBe(500); });
});

/** The player in a car just behind the one he hit. */
function street(o: { nerve?: number; hard?: number; mine?: boolean; female?: boolean; lead?: boolean; money?: number } = {}) {
  const car = (x: number, z: number): any => ({ position: V(x, z), quaternion: new THREE.Quaternion(), spec: { kind: 'saloon', half: [0.9, 0.3, 2.3], exitSide: 1, seat: V(0.4, 0.2) }, speed: 0, burning: 0, wrecked: false, driver: 'ai', seatWorld(p: THREE.Vector3) { return p.clone().add(this.position); } });
  const his = car(0, 0), log: string[] = [], said: string[] = [], lead: Lead = { at: his.position, vel: V(0, 0), vehicle: his, female: !!o.lead, money: o.money ?? 5000, fit: true }; let menu: any = null, stands = true, reports = 0, paid = 0;
  const d: any = { vehicle: car(0, 5), mode: 'cruise', nerve: o.nerve ?? 0.5, role: 'staff', female: !!o.female, rage: false, blare: false, quarry: 0, chaseTarget: V(0, 0), rejoin() { this.mode = 'cruise'; log.push('drives on'); } };
  const n: any = { state: 'held', body: { feet: V(1.6, 5) }, humanoid: { yaw: 0 }, grab: null, reply: 'fight', upright: true, alive: true, get position() { return this.body.feet.clone(); }, says() {}, storms(at: THREE.Vector3) { this.state = 'angry'; this.to = at; }, answers(r: string) { this.state = r; }, resumes() { this.state = 'idle'; } };
  const q = new Quarrel(d, o.hard ?? 7, o.mine ?? true, {
    lead: () => lead, stands: () => stands, stepOut: (_d, then) => { log.push('gets out'); d.vehicle.driver = null; n.body.feet.set(1.6, 0, 5); n.state = 'held'; setTimeout(() => {}, 0); later.push({ t: 1, fn: () => { n.state = 'idle'; then(); } }); return n; }, stepIn: (_d, _n, then) => { log.push('gets in'); later.push({ t: 1, fn: () => { d.vehicle.driver = 'ai'; then(); } }); },
    haul: () => { log.push('hauls'); lead.vehicle = null; return true; }, says: (_w, t) => said.push(t), ask: (m) => { menu = m; }, pay: (x) => { paid += x; }, report: () => { reports++; }, notify: () => {}, free: () => !menu,
  }); const later: { t: number; fn: () => void }[] = [];
  const step = (s: number, until?: () => boolean) => { for (let t = 0; t < s; t += 0.05) { for (const l of [...later]) if ((l.t -= 0.05) <= 0) { later.splice(later.indexOf(l), 1); l.fn(); } if (n.state === 'angry' && n.to) { const w = n.to.clone().sub(n.body.feet).setY(0); if (w.length() > 0.1) n.body.feet.addScaledVector(w.normalize(), Math.min(0.12, w.length() + 1)); } if (!q.done) q.update(0.05); if (until?.()) return true; } return false; };
  const drive = (to: number, speed = 12) => { his.position.z = to; lead.vel.set(0, 0, speed); };
  return { q, d, n, lead, his, log, said, step, drive, get menu() { return menu; }, get reports() { return reports; }, get paid() { return paid; }, vanish: () => { stands = false; } };
}

describe('a quarrel on the road', () => {
  it('is over in a moment when it was nothing, or not the player\'s doing', () => { for (const o of [{ hard: 2.6 }, { mine: false }]) { const s = street(o); s.step(4); expect(s.q.done).toBe(true); expect(s.log).toEqual(['drives on']); expect(s.said.length).toBe(1); expect(s.reports).toBe(0); } });
  it('is settled with money: out, to the window, paid, back in, and off', () => {
    const s = street({ nerve: 0.5 }); expect(s.step(14, () => !!s.menu)).toBe(true); expect(Math.hypot(s.n.body.feet.x - s.his.position.x, s.n.body.feet.z)).toBeLessThan(2.4); s.menu.items[0].fn(); expect(s.paid).toBe(bill(7, 'saloon')); expect(s.menu).toBeNull();
    s.step(25, () => s.q.done); expect(s.log).toEqual(['gets out', 'gets in', 'drives on']); expect(s.reports).toBe(0);
  });
  it('comes to blows with somebody bold: he is pulled out of the car', () => { const s = street({ nerve: 0.05 }); expect(s.step(18, () => s.log.includes('hauls'))).toBe(true); expect(s.n.state).toBe('fight'); s.n.state = 'walk'; s.lead.fit = false; s.step(25, () => s.q.done); expect(s.log.slice(-2)).toEqual(['gets in', 'drives on']); });
  it('never comes to that for Favour with a man, whatever she says to him', () => { const s = street({ nerve: 0.05, lead: true }); s.n.reply = 'back'; s.step(14, () => !!s.menu); s.menu.items[2].fn(); s.step(30, () => s.q.done); expect(s.log).not.toContain('hauls'); expect(s.reports).toBe(1); });
  it('turns into a chase when he drives off and the other is still at the wheel; caught, they have it out; lost, he is reported', () => {
    const s = street({ nerve: 0.4 }); s.step(0.5); s.drive(GONE + 10); s.step(0.2); expect(s.d.mode).toBe('chase'); expect(s.d.rage).toBe(true); s.d.vehicle.position.z = GONE + 3; s.lead.vel.set(0, 0, 0); expect(s.step(8, () => s.log.includes('gets out'))).toBe(true); expect(s.d.rage).toBe(false);
    const f = street({ nerve: 0.4 }); f.step(0.5); f.drive(GONE + 10); f.step(0.2); f.drive(LOST + 40); f.step(1); expect(f.q.done).toBe(true); expect(f.reports).toBe(1); expect(f.d.mode).toBe('cruise');
  });
  it('is reported when he drives off from somebody timid, or from somebody who is out already', () => {
    const t = street({ nerve: 0.8, hard: SMASH }); t.step(0.4); t.drive(GONE + 6); t.step(1); expect(t.reports).toBe(1); expect(t.d.mode).toBe('cruise');
    const o = street({ nerve: 0.6 }); o.step(14, () => !!o.menu); o.drive(GONE + 6); o.step(0.3); expect(o.menu).toBeNull(); expect(o.reports).toBe(1); o.step(25, () => o.q.done); expect(o.log).toEqual(['gets out', 'gets in', 'drives on']);
  });
  it('lets go when the car burns, is gone, or is driven away by the player', () => {
    const a = street(); a.d.vehicle.burning = 1; a.step(0.1); expect(a.q.done).toBe(true); const b = street(); b.vanish(); b.step(0.1); expect(b.q.done).toBe(true);
    const c = street(); c.step(14, () => !!c.menu); c.lead.vehicle = c.d.vehicle; c.step(0.1); expect(c.q.done).toBe(true); expect(c.n.state).toBe('fight');
  });
  it('fills no more of the road than two at a time, and lets one driver be for a while', () => {
    const r = new RoadRage({ lead: () => ({ at: V(0, 0), vel: V(0, 0), vehicle: null, female: false, money: 0, fit: true }), stands: () => true, says: () => {}, ask: () => {}, report: () => {} } as any), d = () => ({ ...street({ hard: 2 }).d, mode: 'cruise' }) as any, a = d(), from = V(0, 0);
    a.rejoin = () => { a.mode = 'cruise'; }; r.met(a, 2.5, from, V(0, 9), V(0, 0)); r.met(d(), 2.5, from, V(0, 9), V(0, 0)); r.met(d(), 2.5, from, V(0, 9), V(0, 0)); expect(r.all.length).toBe(2); for (let i = 0; i < 60; i++) r.update(0.05); expect(r.all.length).toBe(0); r.met(a, 2.5, from, V(0, 9), V(0, 0)); expect(r.all.length).toBe(0);
  });
});
