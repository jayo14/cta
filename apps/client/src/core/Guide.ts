import type { RoadGraph } from '../world/RoadGraph';

type V2 = [number, number];
export interface Target { x: number; z: number; /** what is there, if it has a name */ name?: string; /** how close is close enough (m) */ r?: number }

/** How close to a target counts as having got there (m). */
export const THERE = 12;

/**
 * Shows the way to one place along the roads, planned again as the player moves. The game keeps two: the player's own
 * target, set on the map, and the mission's. Neither ever takes the place of the other.
 */
export class Guide {
  to: Target | null = null;
  /** from where the player was at the last planning, along the roads, to the target */
  path: V2[] | null = null;
  private t = 0;
  private from: V2 = [0, 0];

  constructor(private roads: Pick<RoadGraph, 'route'>, /** forgets the target on arrival */ private ends = false) {}

  set(to: Target | null) { this.to = to; this.path = null; this.t = 0; }

  /** True on arrival at a target that ends there. */
  update(dt: number, x: number, z: number): boolean {
    const to = this.to; if (!to) return false;
    if (this.ends && Math.hypot(to.x - x, to.z - z) < (to.r ?? THERE)) { this.set(null); return true; }
    this.t -= dt;
    if (this.path && this.t > 0 && Math.hypot(x - this.from[0], z - this.from[1]) < THERE) return false;
    this.t = 1.5; this.from = [x, z];
    const way = this.roads.route(x, z, to.x, to.z);
    this.path = way ? [[x, z], ...way, [to.x, to.z]] : null;
    return false;
  }

  /** Metres still to go: along the way, or straight there if no road leads to it. */
  left(x: number, z: number) {
    const to = this.to; if (!to) return 0;
    const p = this.path ?? [[x, z], [to.x, to.z]]; let sum = 0;
    for (let i = 1; i < p.length; i++) sum += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    return sum;
  }
}
