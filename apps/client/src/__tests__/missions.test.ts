import { describe, expect, it } from 'vitest';
import { CampusLife, type MissionHost } from '../gameplay/Missions';

function host(places: Record<string, { x: number; z: number; name: string; r: number }> = {}) {
  const log: string[] = [];
  let waypoint: { x: number; z: number } | null = null;
  let money = 0;
  const h: MissionHost = {
    subtitle: (_w, t) => log.push('sub:' + t),
    objective: (o) => log.push('obj:' + o),
    card: (k, t) => log.push(`card:${k}:${t}`),
    phone: (c) => log.push('phone:' + (c ? c.status : 'off')),
    waypoint: (w) => { waypoint = w; },
    reward: (n) => { money += n; },
    notify: (t) => log.push('note:' + t),
    place: (role) => places[role] ?? null,
  };
  return { h, log, get waypoint() { return waypoint; }, get money() { return money; } };
}

const run = (m: CampusLife, secs: number, x = 0, z = 0) => { for (let t = 0; t < secs; t += 0.1) m.update(0.1, x, z); };

describe('Campus Life mission', () => {
  const places = { library: { x: 100, z: 0, name: 'UNIVERSITY LIBRARY', r: 20 }, cafeteria: { x: 0, z: 200, name: 'CAFETERIA', r: 20 } };

  it('rings, plays the call and points at the library', () => {
    const t = host(places); const m = new CampusLife(t.h);
    run(m, 15);
    expect(m.ringing).toBe(true);
    m.event('answer');
    run(m, 16);
    expect(m.state).toBe('library');
    expect(t.log).toContain('card:NEW MISSION:CAMPUS LIFE');
    expect(t.waypoint).toEqual({ x: 100, z: 0 });
  });

  it('walks through library then food, and pays out once', () => {
    const t = host(places); const m = new CampusLife(t.h);
    run(m, 15); m.event('answer'); run(m, 16);
    run(m, 1, 95, 2);
    run(m, 7, 95, 2);
    expect(m.state).toBe('eat');
    expect(t.waypoint).toEqual({ x: 0, z: 200 });
    m.event('boughtFood'); m.event('boughtFood');
    expect(m.state).toBe('done');
    expect(t.money).toBe(2000);
  });

  it('calls back after a decline', () => {
    const t = host(places); const m = new CampusLife(t.h);
    run(m, 15); m.event('decline');
    expect(m.state).toBe('wait');
    run(m, 46);
    expect(m.ringing).toBe(true);
  });

  it('stays finished when loaded as done', () => {
    const t = host(places); const m = new CampusLife(t.h, true);
    run(m, 60);
    expect(m.state).toBe('done');
    expect(t.log).toEqual([]);
  });
});
