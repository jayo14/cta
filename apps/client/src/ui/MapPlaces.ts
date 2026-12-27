import type { Building, OSMWorld } from '../world/OSMWorld';
import type { Kind } from './MapIcons';
import { title } from '../core/names';

type V2 = [number, number];
export interface MapPlace {
  kind: Kind; name: string; x: number; z: number;
  /** where one stands there: the target is set on it, not on the middle of the building */
  to: { x: number; z: number };
  about?: string; ring?: V2[];
  /** its sign is shown from this many pixels a metre on; 0: always */
  from: number;
  /** on a round sign */
  letter?: string;
}

/** The sign of a building, by what it is used for, and from which scale on it shows. */
const ROLES: Record<string, [Kind, number]> = {
  senate: ['office', 0], library: ['library', 0], cafeteria: ['food', 0], union: ['union', 0], ict: ['computers', 0], health: ['health', 0],
  admin: ['office', 0.55], staff: ['office', 0.55], security: ['security', 0.55], farm: ['farm', 0.4], faculty: ['lectures', 0.55], lecture: ['lectures', 0.55], hall: ['lectures', 0.55],
};
const PITCHES: Record<string, string> = { soccer: 'Football pitch', laterite: 'Practice pitch', basketball: 'Basketball court', volleyball: 'Volleyball court', tennis: 'Tennis court', oldTennis: 'Old tennis court' };
const GATES: [string, string][] = [['First Gate', 'The way in from Sagamu Road. Kekes, okadas and something to eat.'], ['Second Gate', 'The quiet way in, by the staff schools.'], ['Third Gate', 'The way in from the east, for people coming from Itoikin and Epe.']];

const middle = (r: V2[]): V2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

/** Everything that always stands in the same place. `door`: where one stands in front of a building. */
export function fixedPlaces(world: Pick<OSMWorld, 'named' | 'courts' | 'fields' | 'posts' | 'gate' | 'gatePoints' | 'isInCampus'>, door: (b: Building) => { x: number; z: number }): MapPlace[] {
  const out: MapPlace[] = [], at = (kind: Kind, name: string, [x, z]: V2, from: number, more: Partial<MapPlace> = {}) => out.push({ kind, name, x, z, to: { x, z }, from, ...more });
  world.gatePoints.forEach((p, i) => at('gate', GATES[i][0], p, 0, { about: GATES[i][1] }));
  for (const b of world.named) {
    if (b.role === 'hostel') continue; // a rented house: only your own is on the map, once you live there
    const [kind, from] = ROLES[b.role ?? ''] ?? ['building', 0.8]; at(kind, title(b.name!), b.center, from, { to: door(b), about: b.about, ring: b.pts });
  }
  for (const p of [...world.fields, ...world.courts]) if (world.isInCampus(...middle(p.ring))) at('sport', PITCHES[p.sport] ?? 'Pitch', middle(p.ring), p.sport === 'soccer' ? 0 : 0.8, { ring: p.ring });
  // traders and riders stand together: one sign for each group
  const groups: { kind: 'okada' | 'food'; pts: V2[] }[] = [];
  for (const p of world.posts) {
    const kind = p.kind === 'okada' ? 'okada' : 'food', g = groups.find((q) => q.kind === kind && q.pts.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 35));
    if (g) g.pts.push([p.x, p.z]); else groups.push({ kind, pts: [[p.x, p.z]] });
  }
  for (const g of groups) if (!world.named.some((b) => b.role === 'cafeteria' && Math.hypot(b.center[0] - g.pts[0][0], b.center[1] - g.pts[0][1]) < 60)) {
    if (g.kind === 'okada') at('okada', 'Okada park', middle(g.pts), 0.55, { about: 'They take you to your target, for a fare.' }); else at('food', 'Food stalls', middle(g.pts), 0.8, { about: 'Meat pies, snacks and cold water.' });
  }
  const kekes = (world.gate?.parking ?? []).filter((p) => p.kind === 'keke').map((p): V2 => [p.x, p.z]);
  if (kekes.length) at('keke', 'Keke park', middle(kekes), 0.55, { about: 'There is nearly always one waiting.' });
  return out;
}
