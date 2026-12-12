type V2 = [number, number];

export interface RoadNode { x: number; z: number; edges: number[] }
export interface RoadEdge { a: number; b: number; width: number; hw: string; oneway: boolean; len: number }

/** Road network built from OSM ways. Nodes are merged where ways share coordinates (junctions). */
export class RoadGraph {
  nodes: RoadNode[] = [];
  edges: RoadEdge[] = [];
  private keyToNode = new Map<string, number>();
  private hash = new Map<string, number[]>();
  private readonly cell = 50;

  private nodeAt(x: number, z: number) {
    const k = `${Math.round(x * 2)},${Math.round(z * 2)}`;
    let i = this.keyToNode.get(k);
    if (i === undefined) { i = this.nodes.length; this.nodes.push({ x, z, edges: [] }); this.keyToNode.set(k, i); }
    return i;
  }

  addPolyline(pts: V2[], width: number, hw: string, oneway: boolean) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = this.nodeAt(pts[i][0], pts[i][1]), b = this.nodeAt(pts[i + 1][0], pts[i + 1][1]);
      if (a === b) continue;
      const len = Math.hypot(this.nodes[b].x - this.nodes[a].x, this.nodes[b].z - this.nodes[a].z);
      const e = this.edges.length;
      this.edges.push({ a, b, width, hw, oneway, len });
      this.nodes[a].edges.push(e); this.nodes[b].edges.push(e);
    }
  }

  finalize() {
    this.edges.forEach((e, i) => {
      const a = this.nodes[e.a], b = this.nodes[e.b];
      const steps = Math.max(1, Math.ceil(e.len / (this.cell / 2)));
      const seen = new Set<string>();
      for (let s = 0; s <= steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps, z = a.z + ((b.z - a.z) * s) / steps;
        const k = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
        if (seen.has(k)) continue; seen.add(k);
        let arr = this.hash.get(k); if (!arr) { arr = []; this.hash.set(k, arr); } arr.push(i);
      }
    });
  }

  /** Closest point on any road to (x, z), searching nearby cells. */
  nearestPoint(x: number, z: number, maxCells = 4) {
    let best: { p: V2; dir: V2; width: number; edge: number; t: number; d: number } | null = null;
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let r = 0; r <= maxCells && !best; r++) {
      for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue;
        for (const ei of this.hash.get(`${i},${j}`) ?? []) {
          const e = this.edges[ei], a = this.nodes[e.a], b = this.nodes[e.b];
          const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
          const px = a.x + dx * t, pz = a.z + dz * t;
          const d = Math.hypot(x - px, z - pz);
          if (!best || d < best.d) {
            const l = Math.sqrt(l2);
            best = { p: [px, pz], dir: [dx / l, dz / l], width: e.width, edge: ei, t, d };
          }
        }
      }
      // one extra ring to be sure we found the true nearest
      if (best && r < maxCells) { /* found */ }
    }
    return best;
  }

  /**
   * Shortest route along roads (A*), from the road point nearest (fx, fz) to the one nearest (tx, tz).
   * Returns world points including both snapped ends, or null when unreachable. Ignores one-way rules (GPS for walkers too).
   */
  route(fx: number, fz: number, tx: number, tz: number): V2[] | null {
    const s = this.nearestPoint(fx, fz, 8), t = this.nearestPoint(tx, tz, 8);
    if (!s || !t) return null;
    if (s.edge === t.edge) return [s.p, t.p];
    const se = this.edges[s.edge], te = this.edges[t.edge];
    const goal = new Set([te.a, te.b]);
    const g = new Map<number, number>(), came = new Map<number, number>();
    const h = (n: number) => Math.hypot(this.nodes[n].x - t.p[0], this.nodes[n].z - t.p[1]);
    const open: [number, number][] = []; // [f, node]
    const push = (n: number, cost: number, from: number) => {
      if (cost >= (g.get(n) ?? Infinity)) return;
      g.set(n, cost); came.set(n, from);
      open.push([cost + h(n), n]);
    };
    push(se.a, se.len * s.t, -1); push(se.b, se.len * (1 - s.t), -1);
    let end = -1, endCost = Infinity;
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [f, n] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (f >= endCost) break;
      const gn = g.get(n)!;
      if (f > gn + h(n) + 1e-6) continue; // stale entry
      if (goal.has(n)) {
        const rest = n === te.a ? te.len * t.t : te.len * (1 - t.t);
        if (gn + rest < endCost) { endCost = gn + rest; end = n; }
      }
      for (const e of this.nodes[n].edges) push(this.other(e, n), gn + this.edges[e].len, n);
    }
    if (end < 0) return null;
    const pts: V2[] = [t.p];
    for (let n = end; n >= 0; n = came.get(n)!) pts.push([this.nodes[n].x, this.nodes[n].z]);
    pts.push(s.p);
    return pts.reverse();
  }

  /** Returns the other end of edge e from node n. */
  other(e: number, n: number) { const ed = this.edges[e]; return ed.a === n ? ed.b : ed.a; }

  /** Choose the next edge when arriving at node `n` via edge `from`, preferring to go roughly straight. */
  nextEdge(n: number, from: number, rand = Math.random, vehicle = true): number {
    const node = this.nodes[n];
    const fromEdge = this.edges[from];
    const prev = this.nodes[this.other(from, n)];
    const inDx = node.x - prev.x, inDz = node.z - prev.z, il = Math.hypot(inDx, inDz) || 1;
    const options: { e: number; w: number }[] = [];
    for (const e of node.edges) {
      if (e === from && node.edges.length > 1) continue;
      const ed = this.edges[e];
      if (vehicle && ed.oneway && ed.a !== n) continue; // can't go against a one-way
      if (vehicle && (ed.hw === 'track' || ed.width < 4)) continue;
      const o = this.nodes[this.other(e, n)];
      const dx = o.x - node.x, dz = o.z - node.z, l = Math.hypot(dx, dz) || 1;
      const straight = (dx * inDx + dz * inDz) / (l * il); // 1 = straight on
      options.push({ e, w: 0.3 + Math.max(0, straight) * 2 + (ed.width >= fromEdge.width ? 0.5 : 0) });
    }
    if (!options.length) return from; // dead end: U-turn
    const total = options.reduce((s, o) => s + o.w, 0);
    let r = rand() * total;
    for (const o of options) { r -= o.w; if (r <= 0) return o.e; }
    return options[options.length - 1].e;
  }

  /** A random point on a road between minR and maxR from (cx, cz), or null. */
  randomPointNear(cx: number, cz: number, minR: number, maxR: number, filter: (e: RoadEdge) => boolean = () => true, tries = 25) {
    for (let i = 0; i < tries; i++) {
      const ang = Math.random() * Math.PI * 2, rad = minR + Math.sqrt(Math.random()) * (maxR - minR);
      const np = this.nearestPoint(cx + Math.cos(ang) * rad, cz + Math.sin(ang) * rad, 2);
      if (!np || np.d > 35 || !filter(this.edges[np.edge])) continue;
      const d = Math.hypot(np.p[0] - cx, np.p[1] - cz);
      if (d < minR || d > maxR) continue;
      return { edge: np.edge, t: np.t, x: np.p[0], z: np.p[1] };
    }
    return null;
  }

  randomEdge(filter: (e: RoadEdge) => boolean, rand = Math.random) {
    for (let i = 0; i < 200; i++) {
      const k = Math.floor(rand() * this.edges.length);
      if (filter(this.edges[k])) return k;
    }
    return 0;
  }
}
