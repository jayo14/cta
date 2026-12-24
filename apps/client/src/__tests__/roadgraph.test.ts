import { describe, expect, it } from 'vitest';
import { RoadGraph } from '../world/RoadGraph';

function grid() {
  const g = new RoadGraph();
  g.addPolyline([[0, 0], [100, 0]], 8, 'residential', false);
  g.addPolyline([[100, 0], [100, 100]], 8, 'residential', false);
  g.addPolyline([[100, 0], [200, 0]], 6, 'residential', true);
  g.finalize();
  return g;
}

describe('RoadGraph', () => {
  it('merges shared nodes', () => {
    const g = grid();
    expect(g.nodes.length).toBe(4);
    expect(g.edges.length).toBe(3);
  });
  it('finds the nearest point on a road', () => {
    const np = grid().nearestPoint(50, 3)!;
    expect(np.d).toBeCloseTo(3);
    expect(np.p[0]).toBeCloseTo(50);
  });
  it('picks random road points inside the ring', () => {
    const g = grid();
    for (let i = 0; i < 20; i++) {
      const rp = g.randomPointNear(100, 0, 20, 60);
      if (!rp) continue;
      const d = Math.hypot(rp.x - 100, rp.z);
      expect(d).toBeGreaterThanOrEqual(20);
      expect(d).toBeLessThanOrEqual(60);
    }
  });
  it('never turns back at a junction and never enters a one-way backwards', () => {
    const g = grid();
    const j = g.nodes.findIndex((n) => n.x === 100 && n.z === 0);
    const west = g.edges.findIndex((e) => !e.oneway && (g.nodes[e.a].x === 0 || g.nodes[e.b].x === 0));
    for (let i = 0; i < 50; i++) expect(g.nextEdge(j, west)).not.toBe(west);
    // coming back from the far end of the one-way is a dead end: the only option is a U-turn
    const oneway = g.edges.findIndex((e) => e.oneway);
    const far = g.nodes.findIndex((n) => n.x === 200);
    expect(g.nextEdge(far, oneway)).toBe(oneway);
    // arriving from the north road: no U-turn, and the one-way is only usable in its own direction
    const north = g.edges.findIndex((e) => g.nodes[e.a].z === 100 || g.nodes[e.b].z === 100);
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) seen.add(g.nextEdge(j, north));
    expect(seen.has(north)).toBe(false);
    expect(seen.has(oneway)).toBe(g.edges[oneway].a === j);
  });
  it('routes along roads around a corner', () => {
    const r = grid().route(20, 2, 98, 80)!;
    expect(r).not.toBeNull();
    expect(r[0][0]).toBeCloseTo(20);
    expect(r.some(([x, z]) => x === 100 && z === 0)).toBe(true);
    expect(r[r.length - 1][1]).toBeCloseTo(80);
  });
  it('routes along a single edge directly', () => {
    expect(grid().route(10, 0, 60, 0)!.length).toBe(2);
  });
});

describe('RoadGraph.towards', () => {
  it('points every node down its shortest path to the goal, ignoring one-ways', () => {
    const g = new RoadGraph();
    // square 0-1-2-3 with a long way round, plus a one-way spur 2->4 walked against its direction
    g.addPolyline([[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]], 8, 'residential', false);
    g.addPolyline([[100, 100], [200, 100]], 6, 'residential', true);
    g.finalize();
    const goal = g.nearestNode(0, 0);
    const f = g.towards(goal);
    expect(f[goal]).toBe(-1);
    const walk = (from: number) => { let n = from, steps = 0; while (n !== goal && steps++ < 10) n = g.other(f[n], n); return n; };
    for (let i = 0; i < g.nodes.length; i++) expect(walk(i)).toBe(goal);
    // from (100,100) both ways round are equal; from the spur end it must come back through (100,100)
    const spur = g.nearestNode(200, 100);
    expect(g.other(f[spur], spur)).toBe(g.nearestNode(100, 100));
    expect(g.towards(goal)).toBe(f); // cached
  });
});
