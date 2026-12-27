import { describe, expect, it } from 'vitest';
import osm from '../../public/data/campus-osm.json';
import now from '../../public/data/campus-2026.json';
import open from '../../public/data/campus-openbuildings.json';
import places from '../../public/data/campus-places.json';
import { campusToday, rectRing, type CampusUpdate, type MapFeature } from '../world/CampusUpdate';
import { story } from '../gameplay/Chapters';
import { people } from '../gameplay/People';
import { RoadGraph } from '../world/RoadGraph';
import { WALL_STYLES } from '../world/Textures';
import { pointInPolygon } from '../core/math';

type V2 = [number, number];
const up = now as unknown as CampusUpdate, footprints = (open as unknown as { features: { id: string; pts: V2[] }[] }).features;
const today = campusToday(structuredClone((osm as unknown as { features: MapFeature[] }).features), up, footprints);
const byId = new Map(today.features.map((f) => [String(f.id), f])), old = new Set((osm as unknown as { features: MapFeature[] }).features.map((f) => String(f.id)));
const all = new Set([...old, ...footprints.map((f) => `ob:${f.id}`), ...up.buildings.map((b) => b.id), ...up.roads.map((r) => r.id), ...up.areas.map((a) => a.id)]);
const labels = places.buildings as Record<string, { name: string; role: string; sure: string; about?: string }>;
const mid = (r: V2[]): V2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
/** share of a that lies in b, from a 12 x 12 sprinkling of points */
function overlap(a: V2[], b: V2[]) {
  const xs = a.map((p) => p[0]), zs = a.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); let n = 0, m = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const x = x0 + (i + 0.5) / 12 * (x1 - x0), z = z0 + (j + 0.5) / 12 * (z1 - z0); if (pointInPolygon(x, z, a)) { n++; if (pointInPolygon(x, z, b)) m++; } }
  return n ? m / n : 0;
}

describe('the campus as it is now', () => {
  it('only speaks of things that are on the map', () => {
    for (const id of [...up.remove, ...Object.keys(up.reshape), ...up.laterite, ...Object.keys(up.paving), ...Object.keys(up.width), ...Object.keys(up.courts), ...Object.keys(up.fronts), ...up.looks.flatMap((l) => l.ids)]) expect(all.has(id), id).toBe(true);
    for (const id of up.remove) expect(byId.has(id), id).toBe(false);
    for (const l of [...up.looks, ...up.buildings]) if (l.style && l.style !== 'own') expect(WALL_STYLES[l.style], l.style).toBeDefined();
  });

  it('puts every new building inside the school, clear of roads, of older buildings and of each other', () => {
    const others = today.features.filter((f) => f.t === 'building' && f.pts).map((f) => ({ id: String(f.id), pts: f.pts!, c: mid(f.pts!) }));
    const tar = today.features.filter((f) => f.t === 'road' && f.pts && f.tags.highway).flatMap((f) => f.pts!.slice(1).flatMap((q, i) => { const p = f.pts![i], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2) || 1; return Array.from({ length: n + 1 }, (_, k) => ({ id: f.id, x: p[0] + (q[0] - p[0]) * k / n, z: p[1] + (q[1] - p[1]) * k / n })); }));
    const faults: string[] = [];
    for (const b of up.buildings) {
      const ring = b.pts ?? rectRing(b.rect!), c = mid(ring), r = Math.max(...ring.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
      if (!pointInPolygon(c[0], c[1], up.outline)) faults.push(`${b.id} outside the school`);
      for (const o of others) if (o.id !== b.id && Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) < 80 && overlap(ring, o.pts) > 0.12) faults.push(`${b.id} on ${o.id}`);
      for (const p of tar) if (Math.hypot(p.x - c[0], p.z - c[1]) < r && pointInPolygon(p.x, p.z, ring)) faults.push(`${b.id} on road ${p.id}`);
    }
    expect([...new Set(faults)]).toEqual([]);
  });

  it('joins the new roads to the old ones', () => {
    const g = new RoadGraph(); for (const f of today.features) if (f.t === 'road' && f.pts && f.tags.highway && !/path|footway/.test(f.tags.highway)) g.addPolyline(f.pts, 6, f.tags.highway, false);
    g.finalize();
    const cut = up.roads.flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]].filter((p) => !g.route(...(places.mainGate as V2), p[0], p[1])).map((p) => `${r.id} at ${p}`));
    expect(cut).toEqual([]);
  });

  it('keeps the gates at the fence and the courts apart', () => {
    const edge = ([x, z]: V2) => Math.min(...up.outline.map((a, i) => { const b = up.outline[(i + 1) % up.outline.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); }));
    expect(edge(places.mainGate as V2)).toBeLessThan(25); expect(edge(places.eastGate as V2)).toBeLessThan(25);
    const courts = today.features.filter((f) => f.t === 'area' && /basketball|tennis|volleyball/i.test(f.tags.sport ?? '')); expect(courts.length).toBe(4);
    for (const a of courts) for (const b of courts) if (a !== b) expect(overlap(a.pts!, b.pts!), `${a.id} ${b.id}`).toBe(0);
    expect(pointInPolygon(...up.helipad.at, byId.get('778598787')!.pts!)).toBe(true);
  });

  it('has every name on a building that stands, and says how sure it is', () => {
    const names = Object.values(labels).map((l) => l.name); expect(new Set(names).size).toBe(names.length);
    for (const [id, l] of Object.entries(labels)) { expect(byId.get(id)?.t, `${id} ${l.name}`).toBe('building'); expect(['known', 'likely', 'guess', 'invented']).toContain(l.sure); const c = mid(byId.get(id)!.pts!); if (l.role !== 'hostel') expect(pointInPolygon(c[0], c[1], up.outline), l.name).toBe(true); }
    for (const role of ['library', 'senate', 'cafeteria', 'health', 'union']) expect(Object.values(labels).filter((l) => l.role === role).length, role).toBe(1);
  });

  it('knows every place the story sends you to', () => {
    const fixed = new Set(['room', 'gate', 'keke', 'exam', 'lecture', 'here']), roles = new Set(Object.values(labels).map((l) => l.role)), names = new Set(Object.values(labels).map((l) => l.name)), seen = new Set<string>();
    const look = (v: unknown): void => { if (Array.isArray(v)) v.forEach(look); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === 'at' || k === 'to' || k === 'queue') && typeof x === 'string') seen.add(x.replace(/#\d+$/, '')); else look(x); } };
    for (const lead of ['male', 'female'] as const) { look(story(lead)); look(people(lead)); }
    const halls = [...seen].filter((s) => /^[A-Z0-9'&\- ]+$/.test(s)); expect(halls.length).toBeGreaterThan(5);
    for (const s of halls) expect(names.has(s), s).toBe(true);
    for (const s of seen) expect(fixed.has(s) || roles.has(s) || names.has(s), s).toBe(true);
  });
});
