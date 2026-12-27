import { pointInPolygon } from '../core/math';

type V2 = [number, number];
/** how far a name can be trusted: seen on a map, a sign or a photograph; fits what is written about the school; or chosen for the game */
export type Sure = 'known' | 'likely' | 'guess';
export interface Region { id: string; name: string; sure: Sure; poly: V2[]; kind?: string; big?: boolean; why?: string }
export interface NamedRoad { name: string; sure: Sure; why: string; path: V2[]; /** where its name is lettered on the map */ line?: [V2, V2] }
/** campus-regions.json */
export interface RegionData { _note?: string; streets: V2[]; regions: Region[]; town: Region[]; roads: NamedRoad[] }

/** How far outside an area you have to be before the next one takes over (m). Many of them meet in the middle of a road. */
export const HOLD = 9;

/** Metres from a point to the edge of a ring. */
export function edgeDistance(ring: V2[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], dx = ring[i][0] - ax, dz = ring[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

/** The point of a ring that is furthest from its edges: where a name sits best. */
export function heart(ring: V2[]): V2 {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0;
  let at: V2 = ring[0], best = -1;
  const look = (cx: number, cz: number, rx: number, rz: number) => {
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const x = cx + (i / 5 - 1) * rx, z = cz + (j / 5 - 1) * rz; if (!pointInPolygon(x, z, ring)) continue;
      const d = edgeDistance(ring, x, z); if (d > best) { best = d; at = [x, z]; }
    }
  };
  look(x0 + w / 2, z0 + h / 2, w / 2, h / 2); look(...at, w / 10, h / 10);
  return at;
}

/** The names of every part of the school and of the town round it. */
export class Regions {
  readonly all: Region[];
  constructor(readonly data: RegionData) { this.all = [...data.regions, ...data.town]; }

  /** the first area that holds the point, else the nearest one */
  at(x: number, z: number): Region {
    return this.all.find((r) => pointInPolygon(x, z, r.poly)) ?? this.all.reduce((a, b) => (edgeDistance(b.poly, x, z) < edgeDistance(a.poly, x, z) ? b : a));
  }
  /** The area you are in, given the one you were in: that one holds on until you are well out of it. */
  follow(old: Region | null, x: number, z: number): Region {
    return old && (pointInPolygon(x, z, old.poly) || edgeDistance(old.poly, x, z) < HOLD) ? old : this.at(x, z);
  }
  isTown(r: Region) { return this.data.town.includes(r); }
}
