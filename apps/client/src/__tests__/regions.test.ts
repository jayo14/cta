import { describe, expect, it } from 'vitest';
import osm from '../../public/data/campus-osm.json';
import now from '../../public/data/campus-2026.json';
import open from '../../public/data/campus-openbuildings.json';
import places from '../../public/data/campus-places.json';
import data from '../../public/data/campus-regions.json';
import { edgeDistance, heart, HOLD, Regions, type RegionData } from '../world/Regions';
import { campusToday, type CampusUpdate, type MapFeature } from '../world/CampusUpdate';
import { RoadGraph } from '../world/RoadGraph';
import { people } from '../gameplay/People';
import { renameRegions } from '../ui/PlaceEditor';
import { metres, title } from '../core/names';
import { pointInPolygon } from '../core/math';

type V2 = [number, number];
const named = data as unknown as RegionData, regions = new Regions(named), outline = (now as unknown as CampusUpdate).outline;
const today = campusToday(structuredClone((osm as unknown as { features: MapFeature[] }).features), now as unknown as CampusUpdate, (open as unknown as { features: { id: string; pts: V2[] }[] }).features).features;
const school = (x: number, z: number) => named.regions.filter((r) => pointInPolygon(x, z, r.poly));

describe('the names of the parts of the school', () => {
  it('gives every part of the school one name', () => {
    let points = 0, gaps = 0; const twice = new Set<string>();
    for (let x = -1190; x < 1190; x += 14) for (let z = -1170; z < 970; z += 14) if (pointInPolygon(x, z, outline)) {
      points++; const at = school(x, z); if (!at.length) { gaps++; expect(Math.min(...named.regions.map((r) => edgeDistance(r.poly, x, z))), `${x}, ${z}`).toBeLessThan(12); }
      if (at.length > 1) twice.add(at.map((r) => r.id).join(' + '));
    }
    expect(points).toBeGreaterThan(10000); expect(gaps / points).toBeLessThan(0.002); expect([...twice]).toEqual([]);
  });

  it('also names the student streets, and has a name for anywhere in the town', () => {
    for (let x = -1360; x < -1150; x += 20) for (let z = -980; z < -400; z += 20) if (pointInPolygon(x, z, named.streets)) expect(['first-gate', 'second-gate']).toContain(regions.at(x, z).id);
    for (let x = -1440; x < 1450; x += 90) for (let z = -1190; z < 1200; z += 90) expect(regions.at(x, z).name.length).toBeGreaterThan(3);
    // the piece of town on the map hangs together with the school
    expect(named.streets.filter(([x, z]) => pointInPolygon(x, z, outline)).length).toBeGreaterThanOrEqual(3);
  });

  it('uses each id and name once, and says how sure it is', () => {
    for (const list of [regions.all.map((r) => r.id), regions.all.map((r) => r.name)]) expect(new Set(list).size).toBe(list.length);
    for (const r of [...regions.all, ...named.roads]) expect(['known', 'likely', 'guess'], r.name).toContain(r.sure);
    expect(named.regions.filter((r) => r.big).length).toBeGreaterThan(10); expect(named.regions.filter((r) => r.big).length).toBeLessThan(20);
  });

  it('has the named buildings in the areas called after them', () => {
    const where = (name: string) => { const id = Object.entries(places.buildings).find(([, b]) => b.name === name)![0], pts = today.find((f) => String(f.id) === id)!.pts!; return regions.at(pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length).id; };
    const seen = new Set<string>();
    for (const [id, names] of Object.entries({
      'first-gate': ["GOD'S TIME LODGE"], 'sports-ground': ['SECURITY OFFICE', 'SPORTS PAVILION'], 'staff-school': ['STAFF PRIMARY SCHOOL', 'STAFF SECONDARY SCHOOL', 'PHYSICAL SCIENCES LAB', 'CHEMICAL SCIENCES LAB'], 'senior-quarters': ['COMPUTER SCIENCE DEPARTMENT', 'MASS COMMUNICATION DEPARTMENT', 'AJARA HALL'], 'works-yard': ['WORKS & SERVICES', "DIRECTORATE OF STUDENTS' AFFAIRS"],
      'activities-centre': ['ACTIVITIES CENTRE'], 'ict-centre': ['ICT CENTRE', 'HUAWEI ICT LAB', 'CATTLE SHED'], admin: ['BURSARY & ADMIN', '500-SEATER LECTURE THEATRE'], 'students-union': ["STUDENTS' UNION BUILDING"], senate: ['SENATE BUILDING'],
      'school-of-technology': ['SCHOOL OF TECHNOLOGY', 'DEPARTMENT OF MATHEMATICAL SCIENCES', 'DEPARTMENT OF HOSPITALITY AND TOURISM MANAGEMENT'], 'applied-social-sciences': ['COLLEGE OF APPLIED SOCIAL SCIENCES', 'BUSINESS ADMINISTRATION', '700-SEAT AUDITORIUM', 'DEPARTMENT OF MARKETING', 'DEPARTMENT OF MARKETING (SECOND BLOCK)', 'SMBS RELAXATION HUB'], library: ['LIBRARY COMPLEX'],
      engineering: ['COLLEGE OF ENGINEERING & TECHNOLOGY', 'ENGINEERING WORKSHOPS', 'ELECTRICAL & ELECTRONIC ENGINEERING', 'COMPUTER ENGINEERING', 'MECHANICAL ENGINEERING', 'SCIENCE LABORATORIES', 'FOOD SCIENCE & TECHNOLOGY'],
      'environmental-design': ['COLLEGE OF ENVIRONMENTAL DESIGN & TECH', 'ART & INDUSTRIAL DESIGN STUDIOS', 'ESTATE MANAGEMENT'], 'medical-centre': ['MEDICAL CENTRE'], agriculture: ['COLLEGE OF AGRICULTURE', 'AGRIC AUDITORIUM', 'AUTOMOTIVE TRAINING CENTRE'],
      'staff-centre': ['STAFF CENTRE'], 'central-auditorium': ['UNIVERSITY CENTRAL AUDITORIUM'], 'new-auditorium': ['750-SEAT AUDITORIUM'], 'utilex-farm': ['UTILEX FARM', 'POULTRY HOUSE'],
    })) for (const name of names) { seen.add(name); expect(where(name), name).toBe(id); }
    expect(Object.values(places.buildings).map((b) => b.name).filter((n) => !seen.has(n))).toEqual([]);
  });

  it('opens areas that exist, each by one person', () => {
    for (const lead of ['male', 'female'] as const) {
      const all = people(lead).flatMap((p) => p.opens.areas); expect(new Set(all).size).toBe(all.length);
      for (const id of all) expect(named.regions.some((r) => r.id === id), id).toBe(true);
    }
  });

  it('does not flicker along a border', () => {
    const a = named.regions.find((r) => r.id === 'staff-quarters')!, b = named.regions.find((r) => r.id === 'works-yard')!;
    const line = named.roads.find((r) => r.name === 'Link Road')!.path; // the middle of it is their border
    let area = regions.follow(null, -740, -520), changes = 0; const seen = new Set([area.id]);
    for (let i = 0; i < 40; i++) { const x = -740 + i * 2.5, z = -527 + i * 0.8 + (i % 2 ? 3 : -3), next = regions.follow(area, x, z); if (next !== area) changes++; area = next; seen.add(area.id); }
    expect(line.length).toBeGreaterThan(3); expect(changes).toBeLessThan(2); expect([a.id, b.id]).toContain([...seen][0]);
    const far = regions.follow(a, -195, 209); expect(far.id).toBe('library'); expect(HOLD).toBeLessThan(15);
  });

  it('puts the name of an area well inside it', () => {
    for (const r of named.regions) { const [x, z] = heart(r.poly); expect(pointInPolygon(x, z, r.poly), r.name).toBe(true); expect(edgeDistance(r.poly, x, z), r.name).toBeGreaterThan(30); }
  });
});

describe('the names of the roads', () => {
  it('finds each on the ground, and leaves the streets that have their own', () => {
    const g = new RoadGraph();
    for (const f of today) if (f.t === 'road' && f.pts && f.tags.highway && !/path|footway|construction|proposed/.test(f.tags.highway)) g.addPolyline(f.pts, 6, f.tags.highway, false, false, f.tags.name);
    for (const r of named.roads) g.christen(r.path, r.name);
    g.finalize();
    for (const r of named.roads) { const [a, b] = r.line ?? [r.path[0], r.path[1]], at: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const near = g.nearestPoint(...at, 1)!; expect(near.d, r.name).toBeLessThan(9); expect(g.edges[near.edge].name, r.name).toBe(r.name); }
    expect(g.nameAt(-1100, -704)).toBe('Sagamu Road'); expect(g.nameAt(-700, -650)).toBeUndefined();
  });
});

describe('writing names', () => {
  it('turns capitals into a name', () => {
    expect(title('COLLEGE OF ENGINEERING & TECHNOLOGY')).toBe('College of Engineering & Technology');
    expect(title("GOD'S TIME LODGE")).toBe("God's Time Lodge"); expect(title("STUDENTS' UNION BUILDING")).toBe("Students' Union Building");
    expect(title('700-SEAT AUDITORIUM')).toBe('700-Seat Auditorium'); expect(title('PTDF BUILDING')).toBe('PTDF Building'); expect(title('ICT CENTRE (OLD)')).toBe('ICT Centre');
  });
  it('rounds a distance as a person would', () => { expect([3, 87, 344, 1240].map(metres)).toEqual(['5 m', '85 m', '340 m', '1.2 km']); });
  it('takes corrections made in the game', () => {
    const out = renameRegions(named, { 'new-site': 'Bankers Hall' }); expect(out.regions.find((r) => r.id === 'new-site')).toMatchObject({ name: 'Bankers Hall', sure: 'known' });
    expect(named.regions.find((r) => r.id === 'new-site')!.name).toBe('New Site');
  });
});
