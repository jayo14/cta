import { gapFill } from './Footprints';

type V2 = [number, number];

/** One thing on the downloaded map (public/data/campus-osm.json). */
export interface MapFeature { id: number | string; t: string; tags: Record<string, string>; pts?: V2[]; p?: V2 }

/** How a building looks: floors, wall style from Textures.WALL_STYLES and roof colour, or 'flat'. 'own': its landmark module draws the roof, or (as a style) all of it. `ribs`: upright piers between the bays of the long sides. */
export interface Look { floors?: number; roof?: string; style?: string; ribs?: boolean; /** metres from floor to floor, where it was measured */ storey?: number }

type Rect = [cx: number, cz: number, w: number, d: number, angle: number];

/** public/data/campus-2026.json: what has changed on campus since the map was drawn. Its `_note` says where everything was read. */
export interface CampusUpdate {
  outline: V2[];
  /** buildings that are gone (OpenStreetMap ids, or 'ob:…' for Google Open Buildings) */
  remove: string[];
  buildings: ({ id: string; rect?: Rect; pts?: V2[]; since?: string; /** a roof on posts, without walls */ open?: boolean } & Look)[];
  roads: { id: string; kind: string; width?: number; surface?: string; pts: V2[]; join?: boolean }[];
  /** roads that run somewhere else than the map says, and buildings with another outline */
  reshape: Record<string, V2[]>;
  /** roads that are red earth, not tar */
  laterite: string[];
  /** roads and car parks laid with interlocking blocks, and their colour */
  paving: Record<string, 'red' | 'grey'>;
  /** which way the front of a hand-built place looks */
  fronts: Record<string, V2>;
  width: Record<string, number>;
  areas: { id: string; kind: 'laterite' | 'pitch' | 'parking' | 'paved' | 'basketball' | 'earthpark'; pts: V2[] }[];
  /** what is played on the pitches the map has */
  courts: Record<string, string>;
  /** the landing circle painted on the big car park: its middle, and which way the H stands */
  helipad: { at: V2; up: V2 };
  /** ground where nothing is planted by chance, and the single trees that stand there */
  open: V2[][];
  /** woods: trees about `gap` metres apart, thinner inside where nobody sees them; none within r of the points in `clear` */
  woods: { pts: V2[]; gap: number; clear: [x: number, z: number, r: number][] }[];
  trees: [kind: 'shade' | 'palm' | 'mast' | 'ball' | 'pine', x: number, z: number, size: number][];
  looks: ({ ids: string[] } & Look)[];
}

/** The four corners of a rectangle given by its centre, size and the angle of its width axis from +x towards +z. */
export function rectRing([cx, cz, w, d, a]: Rect): V2[] {
  const c = Math.cos(a), s = Math.sin(a);
  return ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as V2[]).map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
}

const AREA: Record<CampusUpdate['areas'][number]['kind'], Record<string, string>> = {
  laterite: { landuse: 'brownfield' }, pitch: { leisure: 'pitch', sport: 'soccer' }, parking: { amenity: 'parking' }, earthpark: { amenity: 'parking', surface: 'ground' }, paved: { amenity: 'parking', surface: 'paving_stones', colour: 'red' },
  basketball: { leisure: 'pitch', sport: 'basketball' },
};

/** Ends a new road on the nearest road within `reach`, giving that road a point there so that vehicles can turn off. */
function join(end: V2, roads: MapFeature[], reach = 16): V2 {
  let best = reach, road: MapFeature | null = null, at = 0, spot: V2 = end;
  for (const r of roads) for (let i = 0; i < r.pts!.length - 1; i++) {
    const [ax, az] = r.pts![i], [bx, bz] = r.pts![i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((end[0] - ax) * dx + (end[1] - az) * dz) / l2));
    const q: V2 = [ax + dx * t, az + dz * t], away = Math.hypot(q[0] - end[0], q[1] - end[1]);
    if (away < best) { best = away; road = r; at = i; spot = q; }
  }
  if (!road) return end;
  const near = [road.pts![at], road.pts![at + 1]].find((p) => Math.hypot(p[0] - spot[0], p[1] - spot[1]) < 1);
  if (near) return near;
  road.pts!.splice(at + 1, 0, spot);
  return spot;
}

/** Lays the update over the downloaded map. The features are changed in place; the looks come back by building id. */
export function applyUpdate(features: MapFeature[], up: CampusUpdate): { features: MapFeature[]; looks: Map<string, Look> } {
  const gone = new Set(up.remove), earth = new Set(up.laterite);
  const out = features.filter((f) => !gone.has(String(f.id)));
  for (const f of out) {
    const id = String(f.id);
    if (f.t === 'campus') f.pts = up.outline.map((p) => [...p] as V2);
    if (up.reshape[id]) f.pts = up.reshape[id].map((p) => [...p] as V2);
    if (earth.has(id)) f.tags.surface = 'unpaved';
    if (up.paving[id]) { f.tags.surface = 'paving_stones'; f.tags.colour = up.paving[id]; }
    if (up.width[id]) f.tags.width = String(up.width[id]);
    if (up.courts[id]) f.tags.sport = up.courts[id];
  }
  const roads = out.filter((f) => f.t === 'road' && f.pts && f.tags.highway && f.tags.highway !== 'footway' && f.tags.highway !== 'path');
  for (const r of up.roads) {
    const pts = r.pts.map((p) => [...p] as V2);
    if (r.join) { pts[0] = join(pts[0], roads); pts[pts.length - 1] = join(pts[pts.length - 1], roads); }
    const tags: Record<string, string> = { highway: r.kind };
    if (r.surface) tags.surface = r.surface;
    if (r.width) tags.width = String(r.width);
    const f: MapFeature = { id: r.id, t: 'road', tags, pts };
    out.push(f); roads.push(f);
  }
  for (const a of up.areas) out.push({ id: a.id, t: 'area', tags: { ...AREA[a.kind] }, pts: a.pts });
  const looks = new Map<string, Look>();
  for (const { ids, ...look } of up.looks) for (const id of ids) looks.set(id, look);
  for (const b of up.buildings) {
    out.push({ id: b.id, t: 'building', tags: { building: b.open ? 'roof' : 'yes' }, pts: b.pts ?? rectRing(b.rect!) });
    looks.set(b.id, { floors: b.floors, roof: b.roof, style: b.style });
  }
  return { features: out, looks };
}

/** Everything there is today: OpenStreetMap, what has changed since, and Google Open Buildings wherever the two show no building. */
export function campusToday(osm: MapFeature[], now: CampusUpdate, open: { id: string; pts: V2[] }[] = []) {
  const { features, looks } = applyUpdate(osm, now);
  const known = features.filter((f) => f.t === 'building' && f.pts && f.pts.length >= 3).map((f) => ({ id: f.id, pts: f.pts! }));
  const added = gapFill(known, open.map((f) => ({ id: `ob:${f.id}`, pts: f.pts })).filter((f) => !now.remove.includes(f.id)));
  for (const f of added) features.push({ id: f.id, t: 'building', tags: { building: 'yes', source: 'open-buildings' }, pts: f.pts });
  return { features, looks, added: added.length };
}
