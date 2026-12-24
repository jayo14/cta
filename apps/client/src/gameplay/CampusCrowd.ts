import type { RoadGraph } from '../world/RoadGraph';
import type { NPC } from '../actors/NPC';
import { GOAL_ROLES, GOALS, crowdDensity, goalWeights, originWeights, pickWeighted, type Goal } from './CampusSchedule';

type V2 = [number, number];
export interface Destination { goal: Goal; node: number; label: string; x: number; z: number }
interface NamedBuilding { name?: string; role?: string; center: V2; inCampus: boolean }

/**
 * Turns the schedule into pedestrians: how many to keep alive, where new ones come out of, where each
 * is heading, and what they do on arrival.
 */
export class CampusCrowd {
  readonly destinations: Destination[] = [];
  readonly byGoal = new Map<Goal, Destination[]>();

  constructor(private roads: RoadGraph, buildings: NamedBuilding[]) {
    for (const b of buildings) {
      if (!b.inCampus || !b.role) continue;
      const goal = GOALS.find((g) => GOAL_ROLES[g].includes(b.role!));
      if (!goal) continue;
      const node = roads.nearestNode(b.center[0], b.center[1]);
      if (node < 0) continue;
      const d: Destination = { goal, node, label: b.name ?? b.role, x: roads.nodes[node].x, z: roads.nodes[node].z };
      this.destinations.push(d);
      let l = this.byGoal.get(goal); if (!l) this.byGoal.set(goal, (l = [])); l.push(d);
    }
  }

  /** How many pedestrians to keep around the player now, given the quality tier's peak. */
  target(peak: number, hour: number) { return Math.round(peak * crowdDensity(hour)); }

  /**
   * People change plans as the day moves on. Re-plan up to `max` NPCs whose goal is over 45 game
   * minutes old, so the evening crowd heads for the hostels rather than finishing the morning's errands.
   */
  refreshPlans(npcs: NPC[], hour: number, max = 2, rand = Math.random) {
    let k = 0;
    for (const n of npcs) {
      if (k >= max) break;
      if (n.post || n.leaving || !n.goal) continue;
      const age = ((hour - n.goalHour) % 24 + 24) % 24;
      if (age < 0.75) continue;
      this.assignGoal(n, hour, rand); k++;
    }
    return k;
  }

  /** Give an NPC somewhere to go that suits the hour; prefers destinations within ~450 m. */
  assignGoal(npc: NPC, hour: number, rand = Math.random) {
    const goal = pickWeighted(goalWeights(hour), rand, (g) => !!this.byGoal.get(g)?.length);
    if (!goal) { npc.setGoal(null); return null; }
    const p = npc.position;
    const all = this.byGoal.get(goal)!;
    const near = all.filter((d) => Math.hypot(d.x - p.x, d.z - p.z) < 450 && Math.hypot(d.x - p.x, d.z - p.z) > 25);
    const list = near.length ? near : all;
    const d = list[Math.floor(rand() * list.length)];
    npc.setGoal(this.roads.towards(d.node), d.node, d.label);
    npc.goalHour = hour;
    return d;
  }

  /**
   * Where a new pedestrian should appear: the door node of a building that people are leaving at this
   * hour, between minR and maxR from the player (so nobody pops into view). Null = use a random street.
   */
  spawnOrigin(hour: number, px: number, pz: number, minR: number, maxR: number, rand = Math.random) {
    const inRing = (d: Destination) => { const r = Math.hypot(d.x - px, d.z - pz); return r >= minR && r <= maxR; };
    const goal = pickWeighted(originWeights(hour), rand, (g) => !!this.byGoal.get(g)?.some(inRing));
    if (!goal) return null;
    const list = this.byGoal.get(goal)!.filter(inRing);
    const d = list[Math.floor(rand() * list.length)];
    // start a few metres down one of the node's roads, on the sidewalk the NPC code picks
    const node = this.roads.nodes[d.node];
    const edge = node.edges[Math.floor(rand() * node.edges.length)];
    const e = this.roads.edges[edge];
    const t = Math.min(0.5, 6 / Math.max(e.len, 1));
    return { edge, t: e.a === d.node ? t : 1 - t, from: d };
  }

  /**
   * An NPC reached its destination. If the campus is busier than the hour calls for, they head off
   * (the game removes them once out of sight); otherwise they linger, then get a new errand.
   */
  arrived(npc: NPC, hour: number, alive: number, peak: number, rand = Math.random) {
    if (alive > this.target(peak, hour)) { npc.leaving = true; return; }
    this.assignGoal(npc, hour, rand);
  }
}
