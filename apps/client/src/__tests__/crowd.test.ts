import { describe, it, expect } from 'vitest';
import { RoadGraph } from '../world/RoadGraph';
import { CampusCrowd } from '../gameplay/CampusCrowd';
import type { NPC } from '../actors/NPC';

function campus() {
  const g = new RoadGraph();
  // a street from the hostel (0,0) to the faculty (300,0) with the cafeteria at (150,100)
  g.addPolyline([[0, 0], [150, 0], [300, 0]], 6, 'service', false);
  g.addPolyline([[150, 0], [150, 100]], 6, 'service', false);
  g.finalize();
  const crowd = new CampusCrowd(g, [
    { name: 'Hostel A', role: 'hostel', center: [0, 8], inCampus: true },
    { name: 'Engineering', role: 'faculty', center: [300, 8], inCampus: true },
    { name: 'Cafeteria', role: 'cafeteria', center: [158, 100], inCampus: true },
    { name: 'Off-campus shop', role: 'cafeteria', center: [150, 50], inCampus: false },
  ]);
  return { g, crowd };
}

const fakeNpc = (x: number, z: number) => {
  const n = { position: { x, y: 0, z }, goal: null as Int32Array | null, goalNode: -1, goalLabel: '', goalHour: 0, leaving: false, post: null,
    setGoal(f: Int32Array | null, node = -1, label = '') { n.goal = f; n.goalNode = node; n.goalLabel = label; } };
  return n as unknown as NPC & typeof n;
};

describe('CampusCrowd', () => {
  it('maps campus buildings to destinations at their nearest road node', () => {
    const { crowd } = campus();
    expect(crowd.destinations.map((d) => d.label).sort()).toEqual(['Cafeteria', 'Engineering', 'Hostel A']);
  });
  it('sends people to lectures in the morning and home at night', () => {
    const { crowd } = campus();
    const count = (hour: number, label: string) => { let k = 0; for (let i = 0; i < 200; i++) { const n = fakeNpc(150, 0); crowd.assignGoal(n, hour); if (n.goalLabel === label) k++; } return k; };
    expect(count(8, 'Engineering')).toBeGreaterThan(count(8, 'Hostel A'));
    expect(count(23, 'Hostel A')).toBeGreaterThan(150);
  });
  it('spawns at a class change from the lecture building, inside the ring', () => {
    const { g, crowd } = campus();
    let fromFaculty = 0;
    for (let i = 0; i < 100; i++) {
      const o = crowd.spawnOrigin(10, 150, 0, 50, 200)!;
      if (o.from.label === 'Engineering') fromFaculty++;
      const e = g.edges[o.edge];
      expect([e.a, e.b]).toContain(o.from.node);
    }
    expect(fromFaculty).toBeGreaterThan(60);
    expect(crowd.spawnOrigin(10, 150, 0, 400, 500)).toBeNull();
  });
  it('arrivals leave when the campus is busier than the hour wants', () => {
    const { crowd } = campus();
    const n = fakeNpc(300, 0);
    crowd.arrived(n, 2, 30, 30); // 2 am: target ≈ 6 of 30
    expect(n.leaving).toBe(true);
    const m = fakeNpc(300, 0);
    crowd.arrived(m, 11, 10, 30); // class change: wanted
    expect(m.leaving).toBe(false);
    expect(m.goal).not.toBeNull();
  });
  it('re-plans stale goals as the day moves on', () => {
    const { crowd } = campus();
    const people = Array.from({ length: 6 }, () => fakeNpc(150, 0));
    for (const n of people) crowd.assignGoal(n, 8);
    expect(crowd.refreshPlans(people, 8.5, 10)).toBe(0); // still fresh
    expect(crowd.refreshPlans(people, 23, 4)).toBe(4);   // capped per call
    expect(people.filter((n) => n.goalHour === 23).length).toBe(4);
  });
});
