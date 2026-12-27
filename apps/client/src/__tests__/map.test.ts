import { describe, expect, it } from 'vitest';
import osm from '../../public/data/campus-osm.json';
import now from '../../public/data/campus-2026.json';
import open from '../../public/data/campus-openbuildings.json';
import places from '../../public/data/campus-places.json';
import data from '../../public/data/campus-regions.json';
import { campusToday, type CampusUpdate, type MapFeature } from '../world/CampusUpdate';
import { Regions, type RegionData } from '../world/Regions';
import { RoadGraph } from '../world/RoadGraph';
import type { Building } from '../world/OSMWorld';
import { people, unseen } from '../gameplay/People';
import { boxOf, fit, hold, MapSheet, Room, toScreen, toWorld, wrap } from '../ui/MapSheet';
import { fixedPlaces } from '../ui/MapPlaces';
import { pin } from '../ui/Radar';
import { ICONS, KINDS } from '../ui/MapIcons';
import { pointInPolygon } from '../core/math';

type V2 = [number, number];
const today = campusToday(structuredClone((osm as unknown as { features: MapFeature[] }).features), now as unknown as CampusUpdate, (open as unknown as { features: { id: string; pts: V2[] }[] }).features).features;
const info = (places as unknown as { buildings: Record<string, { name: string; role: string; about?: string }> }).buildings, gates = places as unknown as Record<'mainGate' | 'secondGate' | 'eastGate', V2>;
const mid = (r: V2[]): V2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
const pts = new Map(today.map((f) => [String(f.id), f.pts!])); for (const f of (open as unknown as { features: { id: string; pts: V2[] }[] }).features) if (!pts.has(f.id)) pts.set(f.id, f.pts);
const named = Object.entries(info).filter(([id]) => pts.has(id)).map(([id, p]) => ({ id, ...p, pts: pts.get(id)!, center: mid(pts.get(id)!), area: 100, height: 3, inCampus: true, source: 'osm' }) as unknown as Building);
const outline = (now as unknown as CampusUpdate).outline, regions = new Regions(data as unknown as RegionData);
const world = {
  campus: outline, buildings: named, named, regions, roads: new RoadGraph(), gatePoints: [gates.mainGate, gates.secondGate, gates.eastGate], isInCampus: (x: number, z: number) => pointInPolygon(x, z, outline), gate: undefined,
  fields: [{ ring: [[-950, -670], [-940, -670], [-940, -660], [-950, -660]] as V2[], sport: 'soccer' }, { ring: [[-1400, 300], [-1390, 300], [-1390, 310]] as V2[], sport: 'soccer' }],
  courts: [{ ring: [[-818, -663], [-810, -663], [-810, -655]] as V2[], sport: 'basketball' }],
  posts: [{ kind: 'okada', x: -1080, z: -600 }, { kind: 'okada', x: -1076, z: -604 }, { kind: 'food', x: -1085, z: -650 }, { kind: 'water', x: -1090, z: -655 }],
};
const sheet = new MapSheet(world as never), signs = fixedPlaces(world as never, (b) => ({ x: b.center[0] + 9, z: b.center[1] }));

describe('the map', () => {
  it('is cut to the school and the student streets, and shows all of it at first', () => {
    for (const [x, z] of [...world.gatePoints, [0, 0], [-1250, -700]] as V2[]) expect(sheet.holds(x, z), `${x}, ${z}`).toBe(true);
    for (const [x, z] of [[-1400, 0], [600, -900], [-1200, 200], [1300, 900]] as V2[]) expect(sheet.holds(x, z), `${x}, ${z}`).toBe(false);
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 1000]]) {
      const v = fit(sheet.box, w, h, [215, 34, 34, 56]);
      for (const p of sheet.land.flat()) { const [x, y] = toScreen(v, ...p); expect(x).toBeGreaterThan(214); expect(x).toBeLessThan(w - 33); expect(y).toBeGreaterThan(33); expect(y).toBeLessThan(h - 55); }
    }
  });

  it('knows which place in the world is under the pointer', () => {
    const v = { x: -300, z: 120, s: 1.7, w: 1280, h: 720 };
    for (const [x, y] of [[0, 0], [640, 360], [1200, 80]]) { const p = toWorld(v, x, y), back = toScreen(v, p.x, p.z); expect(back[0]).toBeCloseTo(x); expect(back[1]).toBeCloseTo(y); }
    expect(toWorld({ ...v, cy: 420 }, 640, 420)).toEqual({ x: -300, z: 120 });
    const far = hold({ x: 9000, z: -9000, s: 90, w: 1, h: 1 }, sheet.box, 0.3, 4); expect([far.x, far.z, far.s]).toEqual([sheet.box.x1, sheet.box.z0, 4]);
    expect(boxOf([[3, 4], [-1, 9]])).toEqual({ x0: -1, z0: 4, x1: 3, z1: 9 });
  });

  it('has a sign for every named building, each on the map and with a word in the legend', () => {
    expect(named.length).toBeGreaterThan(35);
    for (const b of named) if (b.role !== 'hostel') { const s = signs.filter((p) => p.ring === b.pts); expect(s.length, b.name).toBe(1); expect(s[0].name.toUpperCase()).toBe(b.name!.replace(/ \(.*/, '')); expect(sheet.holds(s[0].x, s[0].z), b.name).toBe(true); expect(s[0].to.x).toBe(b.center[0] + 9); }
    expect(signs.some((p) => named.some((b) => b.role === 'hostel' && b.pts === p.ring))).toBe(false); // a house you may rent is not given away
    for (const p of signs) { expect(KINDS[p.kind]).toBeTruthy(); expect(p.name.length).toBeGreaterThan(3); }
    for (const k of Object.keys(KINDS)) expect(ICONS[k as keyof typeof ICONS], k).toBeTruthy();
    expect(signs.filter((p) => p.kind === 'gate').map((p) => p.name)).toEqual(['First Gate', 'Second Gate', 'Third Gate']);
  });

  it('puts one sign where traders or riders stand together, and leaves the pitches of the town out', () => {
    expect(signs.filter((p) => p.kind === 'okada').length).toBe(1); expect(signs.filter((p) => p.name === 'Food stalls').length).toBe(1);
    expect(signs.filter((p) => p.kind === 'sport' && p.ring && !named.some((b) => b.pts === p.ring)).map((p) => p.name)).toEqual(['Football pitch', 'Basketball court']);
  });

  it('shows the great landmarks at once and the rest from closer by', () => {
    const first = signs.filter((p) => !p.from).map((p) => p.name);
    for (const n of ['Library Complex', 'Senate Building', 'Activities Centre', 'Medical Centre', 'ICT Centre', 'First Gate']) expect(first).toContain(n);
    expect(first.length).toBeLessThan(14); expect(Math.max(...signs.map((p) => p.from))).toBeLessThan(1);
  });

  it('keeps names off each other, and long names on two lines', () => {
    const r = new Room(); expect(r.take(100, 100, 40, 20)).toBe(true); expect(r.take(130, 100, 40, 20)).toBe(false); expect(r.take(130, 100, 40, 20, true)).toBe(true); expect(r.take(100, 121, 40, 20)).toBe(true); expect(r.take(160, 100, 10, 20)).toBe(true);
    expect(wrap('Library Complex')).toEqual(['Library Complex']); expect(wrap('College of Applied Social Sciences')).toEqual(['College of Applied', 'Social Sciences']); expect(wrap('Environmental Design', 14)).toEqual(['Environmental', 'Design']);
  });

  it('leaves dark what nobody has shown you, but never your own college', () => {
    for (const [lead, own] of [['male', 'school-of-technology'], ['female', 'applied-social-sciences']] as const) {
      const all = people(lead), first = unseen(all, undefined);
      expect(first.has(own), lead).toBe(false); expect(first.size).toBeGreaterThan(7); for (const id of first) expect(regions.all.some((r) => r.id === id), id).toBe(true);
      expect(unseen(all, new Set(['ally-ibk'])).has('ict-centre')).toBe(false); expect(unseen(all, new Set(all.map((p) => `ally-${p.id}`))).size).toBe(0);
    }
  });
});

describe('the radar', () => {
  it('keeps what is further away on its rim, in the right direction', () => {
    const at = pin(10, -20, 132, 96); expect([at.x, at.y, at.off]).toEqual([142, 76, false]);
    for (let a = 0; a < 6.3; a += 0.2) { const p = pin(Math.cos(a) * 900, Math.sin(a) * 900, 132, 96); expect(p.off).toBe(true); expect(p.x).toBeGreaterThanOrEqual(12.9); expect(p.x).toBeLessThanOrEqual(251.1); expect(p.y).toBeGreaterThanOrEqual(12.9); expect(p.y).toBeLessThanOrEqual(147.1); expect(Math.atan2(p.y - 96, p.x - 132)).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 5); }
  });
});
