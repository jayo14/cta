import * as THREE from 'three';
import { GeoBuf, quadNormal } from './GeoBuf';
import { buildStreetDressing, type Street } from './StreetDressing';
import { buildCampusFence } from './CampusGate';
import { BuildingLOD } from './BuildingLOD';
import { campusToday, type CampusUpdate, type Look, type MapFeature as Feature } from './CampusUpdate';
import { buildSignage } from './Signage';
import { kekeRank } from './ShuttleRank';
import { ParkedCars } from './ParkedCars';
import { buildGateLife, type Post } from './GateLife';
import { buildRoleProps } from './RoleProps';
import { buildSchoolOfTech } from './SchoolOfTech';
import { applyOverrides, loadOverrides, loadRegionNames, renameRegions } from '../ui/PlaceEditor';
import { buildLibrary, type Landmark } from './Library';
import { buildSenate } from './Senate';
import { buildIct } from './IctCentre';
import { buildAuditorium } from './Auditorium';
import { buildGalleryBlock } from './GalleryBlock';
import { buildWorkshops } from './Workshops';
import { buildArtBlock } from './ArtBlock';
import { buildMedicalCentre } from './MedicalCentre';
import { buildPtdf } from './PtdfBuilding';
import { buildSocialSciences } from './SocialSciences';
import { buildEstateManagement } from './EstateManagement';
import { buildCreamBlock, buildCreamHall } from './CreamBlocks';
import { buildPumpHouse, buildYardShed } from './WorkshopYard';
import { stainedConcrete } from './Masonry';
import { COURT_SPORTS, buildCourts, buildHelipad, type Sport } from './Courts';
import { buildEastGate } from './EastGate';
import { buildWestGate, type GateModel } from './WestGate';
import { barkMaterial, leafMaterial, plant, type Breeze } from './Trees';
import { Ground } from './Ground';
import { Surfaces } from './Surfaces';
import { Foliage } from './Foliage';
import { PROFILES, type GraphicsProfile } from '../render/Profiles';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materials } from '../render/MaterialLibrary';
import { Physics, RAPIER, L, groups, ALL } from '../physics/Physics';
import { loadGLTF, loadJSON } from '../core/Assets';
import { pointInPolygon, rng } from '../core/math';
import {
  WALL_STYLES, windowGlowTexture, longSpanTexture, concreteTexture, signTexture, wallTexture, zincTexture,
} from './Textures';
import { RoadGraph } from './RoadGraph';
import { Regions, type RegionData } from './Regions';

type V2 = [number, number];
interface OSMData { features: Feature[]; origin: { lat: number; lon: number } }
/** `sure`: how certain the name is (known, likely, guess, or invented for the game); `about`: a line for the map and the notes. */
export interface PlaceInfo { name: string; role: string; floors?: number; style?: string; sure?: 'known' | 'likely' | 'guess' | 'invented'; about?: string }
interface Places { buildings: Record<string, PlaceInfo>; spawn: { near: string }; mainGate: V2; secondGate: V2; eastGate: V2 }

export interface Building {
  id: number | string; pts: V2[]; center: V2; height: number; area: number; inCampus: boolean;
  /** 'osm' (mapped by people) or 'ob' (Google Open Buildings, machine-detected from 2023 imagery) */
  source?: 'osm' | 'ob';
  name?: string; role?: string;
  /** a line about it, for the map */
  about?: string;
  /** its real entrance, where a landmark module has built one */
  door?: { x: number; z: number; yaw: number };
}

/** Half-extent of the playable world, in metres (x, z). Matches the fetched OSM bbox. */
export const WORLD_HALF = { x: 1450, z: 1200 };

const ROAD_WIDTH: Record<string, number> = {
  trunk: 11, primary: 10, primary_link: 6, secondary: 8, tertiary: 7, unclassified: 6, residential: 6,
  service: 4.5, track: 3.5, path: 1.8, footway: 1.8,
};

const FLOOR_H = 3.3;
const MAIN_ROADS = new Set(['trunk', 'primary', 'primary_link', 'secondary', 'tertiary', 'unclassified']);

/** Occupancy grid used to keep trees/props off roads and buildings. */
class Grid {
  cells: Uint8Array; nx: number; nz: number;
  constructor(public size: number) {
    this.nx = Math.ceil((WORLD_HALF.x * 2) / size); this.nz = Math.ceil((WORLD_HALF.z * 2) / size);
    this.cells = new Uint8Array(this.nx * this.nz);
  }
  idx(x: number, z: number) {
    const i = Math.floor((x + WORLD_HALF.x) / this.size), j = Math.floor((z + WORLD_HALF.z) / this.size);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    return j * this.nx + i;
  }
  mark(x: number, z: number, v = 1) { const k = this.idx(x, z); if (k >= 0) this.cells[k] = Math.max(this.cells[k], v); }
  get(x: number, z: number) { const k = this.idx(x, z); return k < 0 ? 255 : this.cells[k]; }
}

/** Arrays for building one merged mesh. */
/** Distance from a point to the polygon's boundary. */
export function distToRing(x: number, z: number, ring: V2[]) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/**
 * A hipped roof for any footprint: roof height rises with distance from the nearest wall (a sampled
 * straight skeleton), capped at `maxRise`. The footprint is triangulated, triangles are split until no
 * edge exceeds ~2.5 m, and every vertex is lifted, so ridges and hips form where wings meet.
 */
export function skeletonRoof(buf: GeoBuf, ring: V2[], h: number, pitch: number, maxRise: number,
  pushTri?: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void, maxEdge = 2.5) {
  const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const small: [V2, V2, V2][] = [];
  const split = (a: V2, b: V2, c: V2, depth: number) => {
    const ab = Math.hypot(a[0] - b[0], a[1] - b[1]), bc = Math.hypot(b[0] - c[0], b[1] - c[1]), ca = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const m = Math.max(ab, bc, ca);
    if (m <= maxEdge || depth > 12) { small.push([a, b, c]); return; }
    if (m === ab) { const p: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; split(a, p, c, depth + 1); split(p, b, c, depth + 1); }
    else if (m === bc) { const p: V2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]; split(a, b, p, depth + 1); split(a, p, c, depth + 1); }
    else { const p: V2 = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2]; split(a, b, p, depth + 1); split(p, b, c, depth + 1); }
  };
  for (const [i0, i1, i2] of tris) split(ring[i0], ring[i1], ring[i2], 0);
  const cache = new Map<string, number>();
  const lift = (p: V2) => {
    const k = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    let y = cache.get(k);
    if (y === undefined) { y = h + Math.min(maxRise, distToRing(p[0], p[1], ring) * pitch); cache.set(k, y); }
    return new THREE.Vector3(p[0], y, p[1]);
  };
  for (const [a, b, c] of small) {
    let A = lift(a), B = lift(b), C = lift(c);
    let n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    if (n.y < 0) { [B, C] = [C, B]; n.negate(); }
    n.normalize();
    buf.tri(A, B, C, n, [A.x / 3, A.z / 3, B.x / 3, B.z / 3, C.x / 3, C.z / 3]);
    pushTri?.(A, B, C);
  }
}

/** Stable 0..1 value per OSM id, so a building keeps its look across reloads and data refreshes. */
function hash01(id: number | string) {
  let h = 2166136261;
  for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

function polyArea(pts: V2[]) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
function centroid(pts: V2[]): V2 {
  let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return [x / pts.length, z / pts.length];
}
function cleanRing(pts: V2[]): V2[] {
  const r = pts.slice();
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  return r;
}

/** Minimum-area oriented rectangle (rotating calipers over hull edges; fine for small polygons). */
function obb(pts: V2[]) {
  let best = { area: Infinity, angle: 0, cx: 0, cz: 0, w: 0, d: 0 };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const c = Math.cos(-ang), s = Math.sin(-ang);
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const v of pts) {
      const x = v[0] * c - v[1] * s, z = v[0] * s + v[1] * c;
      minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z);
    }
    const area = (maxx - minx) * (maxz - minz);
    if (area < best.area) {
      const mx = (minx + maxx) / 2, mz = (minz + maxz) / 2;
      const ci = Math.cos(ang), si = Math.sin(ang);
      best = { area, angle: ang, cx: mx * ci - mz * si, cz: mx * si + mz * ci, w: maxx - minx, d: maxz - minz };
    }
  }
  return best;
}

/** A block standing `d` out of a wall from p to q (seen from outside: left to right), between two heights. Texture in units of 4 m along it. */
function standOut(buf: GeoBuf, p: V2, q: V2, n: THREE.Vector3, y0: number, y1: number, d: number, solid?: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void) {
  const at = (v: V2, out: number, y: number) => new THREE.Vector3(v[0] + n.x * out, y, v[1] + n.z * out), len = Math.hypot(q[0] - p[0], q[1] - p[1]) / 4;
  const along = new THREE.Vector3(q[0] - p[0], 0, q[1] - p[1]).normalize();
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, e: THREE.Vector3, m: THREE.Vector3, w: number, collide = true) => { buf.quad(a, b, c, e, m, [0, 0, w, 0, w, 1, 0, 1]); if (collide && solid) { solid(a, b, c); solid(a, c, e); } };
  face(at(p, d, y0), at(q, d, y0), at(q, d, y1), at(p, d, y1), n, len);
  face(at(q, d, y0), at(q, 0, y0), at(q, 0, y1), at(q, d, y1), along, d / 4);
  face(at(p, 0, y0), at(p, d, y0), at(p, d, y1), at(p, 0, y1), along.clone().negate(), d / 4);
  face(at(p, d, y1), at(q, d, y1), at(q, 0, y1), at(p, 0, y1), new THREE.Vector3(0, 1, 0), len, false);
  if (y0 > 0) face(at(p, 0, y0), at(q, 0, y0), at(q, d, y0), at(p, d, y0), new THREE.Vector3(0, -1, 0), len, false);
}

/** How a block of the brick quarter is roofed: two slopes, one slope, or two slopes with a slot where the ridge would be. */
type BrickKind = 'gable' | 'mono' | 'split';
/** Known from the drone video; for the others their shape and a fixed throw decide, in about the mixture the video shows. */
const BRICK_KNOWN: Record<string, BrickKind> = { '1088535243': 'split', '1088535622': 'split', '1088535621': 'mono', '1057390622': 'gable', '1057390623': 'gable', '1057390599': 'gable', '1057390601': 'gable', '1057390610': 'mono', '1057390607': 'gable', '1057390609': 'mono', '1057390633': 'gable' };
function brickKind(id: string, o: ReturnType<typeof obb>, floors: number): BrickKind { const short = Math.min(o.w, o.d), k = hash01(`${id}/roof`); return BRICK_KNOWN[id] ?? (floors >= 3 || short < 9 || k < 0.25 ? 'mono' : k < 0.5 ? 'split' : 'gable'); }
/** What bay `k` of a wall shows, by which way the wall looks (nx, nz): long windows under the eaves, ends nearly blank. */
function brickBay(kind: BrickKind, o: ReturnType<typeof obb>, nx: number, nz: number, k: number, bays: number): 'bare' | 'pair' | 'ribbon' | 'slit' {
  const ca = Math.cos(o.angle), sa = Math.sin(o.angle), across = o.w >= o.d ? -nx * sa + nz * ca : nx * ca + nz * sa, eaves = Math.abs(across) > 0.7, mid = Math.floor(bays / 2);
  if (kind === 'gable') return eaves ? 'ribbon' : k === mid || (bays % 2 === 0 && k === mid - 1) ? 'pair' : 'bare';
  if (kind === 'split') return eaves ? (k % 3 === 1 ? 'bare' : 'pair') : k === mid && bays > 1 ? 'slit' : 'bare';
  return across > 0.7 ? (k === 0 && bays > 2 ? 'slit' : 'bare') : eaves ? 'ribbon' : k === bays - 1 ? 'pair' : 'bare';
}

export class OSMWorld {
  group = new THREE.Group();
  buildings: Building[] = [];
  campus: V2[] = [];
  gates: V2[] = [];
  mainGate: V2 = [0, 0];
  /** First, Second and Third Gate */
  get gatePoints(): V2[] { return [this.places.mainGate, this.places.secondGate, this.places.eastGate]; }
  /** Materials that glow at night (windows); intensity in userData.nightGlow. */
  glowMats: THREE.MeshStandardMaterial[] = [];
  /** Asphalt materials: glossier at night so lamps streak across them like a damp Lagos road. */
  roadMats: THREE.MeshStandardMaterial[] = [];
  roads = new RoadGraph();
  grid = new Grid(3);
  /** what wheels and feet are on */
  surfaces = new Surfaces(WORLD_HALF);
  spawn = new THREE.Vector3();
  places!: Places;
  /** the names of the parts of the school and the town (campus-regions.json) */
  regions!: Regions;
  streetLamps: THREE.Vector3[] = [];
  private lampMat!: THREE.MeshStandardMaterial;
  private lampLights: THREE.PointLight[] = [];
  /** Named, role-tagged buildings (gameplay uses these). */
  named: Building[] = [];
  /** footprints added from Google Open Buildings */
  obAdded = 0;

  /** one-way carriageways (the slip roads around the gate island use these) */
  private onewayLines: V2[][] = [];
  gate?: GateModel;
  eastGate?: GateModel;
  /** hand-built places: the library and the Senate Building */
  landmarks: Landmark[] = [];
  /** painted courts of the sports ground */
  courts: { ring: V2[]; sport: Sport }[] = [];
  private helipad?: CampusUpdate['helipad'];
  /** among the trees of a wood, and not in one of its clearings */
  private inWood(x: number, z: number) { return this.woods.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && pointInPolygon(x, z, w.pts) && !w.clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)); }
  private openGround: { p: V2[]; x0: number; x1: number; z0: number; z1: number }[] = []; private singles: CampusUpdate['trees'] = []; private woods: (CampusUpdate['woods'][number] & { x0: number; x1: number; z0: number; z1: number })[] = [];
  /** grass that the drone video shows without trees */
  private isOpen(x: number, z: number) { return this.openGround.some((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && pointInPolygon(x, z, o.p)); }
  private fronts: CampusUpdate['fronts'] = {};
  signage?: { monuments: number; posts: number; arms: number; spots: { kind: string; x: number; z: number; yaw: number; name: string }[] };
  private buildSignageLater?: () => void;
  roleProps?: Record<string, number>;
  /** generator house positions, for the soundscape */
  gensets: [number, number][] = [];
  buildingLOD?: BuildingLOD;
  /** car-park polygons from OSM (amenity=parking) */
  parkingLots: V2[][] = [];
  /** lots that are a shuttle rank on bare earth: koropes and kekes wait there, not private cars */
  shuttleLots = new Set<number>();
  /** football pitches, for the map */
  fields: { ring: V2[]; sport: string }[] = [];
  parked?: ParkedCars;
  /** where vendors and okada riders wait (kiosks, gate stalls, the okada park) */
  posts: Post[] = [];
  /** distance-LODed vegetation (see Foliage.ts) */
  foliage = new Foliage();
  ground!: Ground;
  private wornAreas: { ring: V2[]; wear: number }[] = [];
  /** floors, roof colours and walls of the campus buildings (campus-2026.json) */
  private looks = new Map<string, Look>();
  private gateLamps: THREE.Vector3[] = [];
  /** what the plants feel of the wind (see Weather.windTo); the clock runs faster the harder it blows */
  readonly breeze: Breeze = { clock: { value: 0 }, blow: { value: new THREE.Vector3(0.8, -0.6, 0.15) } };

  constructor(private physics: Physics, private scene: THREE.Scene, public profile: GraphicsProfile = PROFILES.medium) {
    scene.add(this.group);
    this.group.add(this.foliage.group);
  }

  async load(onProgress: (t: string) => void) {
    onProgress('Downloading LASUSTECH map…');
    const [data, now, places, regions, ob] = await Promise.all([
      loadJSON<OSMData>('/data/campus-osm.json'),
      loadJSON<CampusUpdate>('/data/campus-2026.json'),
      loadJSON<Places>('/data/campus-places.json'),
      loadJSON<RegionData>('/data/campus-regions.json'),
      loadJSON<{ features: { id: string; conf: number; pts: V2[] }[] }>('/data/campus-openbuildings.json').catch(() => null),
    ]);
    // OSM's buildings here are from 2022-23: first what has changed since, then Google Open Buildings for the gaps
    const today = campusToday(data.features, now, ob?.features);
    data.features = today.features; this.looks = today.looks; this.obAdded = today.added; this.helipad = now.helipad; this.openGround = now.open.map((p) => ({ p, x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), z0: Math.min(...p.map((q) => q[1])), z1: Math.max(...p.map((q) => q[1])) })); this.singles = now.trees; this.woods = now.woods.map((w) => ({ ...w, x0: Math.min(...w.pts.map((q) => q[0])), x1: Math.max(...w.pts.map((q) => q[0])), z0: Math.min(...w.pts.map((q) => q[1])), z1: Math.max(...w.pts.map((q) => q[1])) })); this.fronts = now.fronts;
    // label edits made in-game with ?placeedit (kept in this browser until exported)
    places.buildings = applyOverrides(places.buildings, loadOverrides());
    this.places = places; this.regions = new Regions(renameRegions(regions, loadRegionNames()));
    this.mainGate = places.mainGate;
    const campusF = data.features.find((f) => f.t === 'campus');
    this.campus = campusF ? cleanRing(campusF.pts!) : [];
    this.gates = data.features.filter((f) => f.t === 'node' && f.tags.barrier === 'gate').map((f) => f.p!);

    onProgress('Laying ground…'); this.buildGround();
    onProgress('Building roads…'); this.buildRoads(data.features.filter((f) => f.t === 'road')); for (const r of regions.roads) this.roads.christen(r.path, r.name);
    onProgress('Zoning areas…'); this.buildAreas(data.features.filter((f) => f.t === 'area'));
    onProgress('Raising buildings…'); this.buildBuildings(data.features.filter((f) => f.t === 'building'));
    onProgress('Building campus fence…'); this.buildFence();
    onProgress('Putting up signs…'); this.buildSignageLater?.();
    onProgress('Parking cars…');
    this.parked = new ParkedCars(this.physics, this.parkingLots, (x, z) => { const v = this.grid.get(x, z); return v === 0 || v === 1; }, 7, this.shuttleLots);
    for (const i of this.shuttleLots) { const rank = kekeRank(this.physics, this.parkingLots[i]); if (rank) this.group.add(rank); }
    this.group.add(this.parked.root);
    // car parks are paved: keep trees and ground cover out of them
    for (const ring of this.parkingLots) {
      const xs = ring.map((q) => q[0]), zs = ring.map((q) => q[1]);
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1.5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 1.5)
        if (pointInPolygon(x, z, ring)) this.grid.mark(x, z, 4);
    }
    onProgress('Planting trees…'); await this.buildVegetation();
    onProgress('Street lights…'); await this.buildStreetLights();
    this.surfaces.read(this.group); this.surfaces.bare = (x, z) => this.ground.bare(x, z);
    this.pickSpawn();
  }

  isInCampus(x: number, z: number) { return this.campus.length > 0 && pointInPolygon(x, z, this.campus); }

  // ---------------------------------------------------------------- ground
  private buildGround() {
    this.ground = new Ground(WORLD_HALF);
    this.ground.mesh.position.y = -0.06; // sit clearly below road ribbons to avoid z-fighting at grazing angles
    this.group.add(this.ground.mesh);

    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(WORLD_HALF.x + 1000, 1, WORLD_HALF.z + 1000).setTranslation(0, -1, 0)
        .setFriction(0.9).setCollisionGroups(groups(L.WORLD, ALL)),
      body,
    );
    // Invisible world boundary walls
    const w = this.physics.world;
    const add = (x: number, z: number, hx: number, hz: number) =>
      w.createCollider(RAPIER.ColliderDesc.cuboid(hx, 20, hz).setTranslation(x, 20, z).setCollisionGroups(groups(L.WORLD, ALL)), body);
    add(WORLD_HALF.x + 1, 0, 1, WORLD_HALF.z); add(-WORLD_HALF.x - 1, 0, 1, WORLD_HALF.z);
    add(0, WORLD_HALF.z + 1, WORLD_HALF.x, 1); add(0, -WORLD_HALF.z - 1, WORLD_HALF.x, 1);
  }

  // ---------------------------------------------------------------- roads
  private clipPolyline(pts: V2[]): V2[][] {
    const out: V2[][] = []; let cur: V2[] = [];
    const inside = (p: V2) => Math.abs(p[0]) < WORLD_HALF.x - 5 && Math.abs(p[1]) < WORLD_HALF.z - 5;
    for (const p of pts) {
      if (inside(p)) cur.push(p);
      else if (cur.length) { out.push(cur); cur = []; }
    }
    if (cur.length > 1) out.push(cur);
    return out.filter((c) => c.length > 1);
  }

  private buildRoads(features: Feature[]) {
    // carriageway and junctions share the asphalt surface; their UVs are in metres (see the road quads below)
    const mat = materials.get('asphalt', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'road');
    const blockMat = materials.get('pavers', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'road');
    const greyBlockMat = materials.get('paversGrey', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'road');
    const dirtMat = materials.get('laterite', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 'road');
    this.roadMats.push(mat);
    const junctionMat = materials.get('asphalt', { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 'junction');
    this.roadMats.push(junctionMat);

    const asphalt = new GeoBuf(), dirt = new GeoBuf(), blocks = new GeoBuf(), greyBlocks = new GeoBuf();
    const streets: Street[] = [];
    const nodeUse = new Map<string, { p: V2; w: number; n: number; m: THREE.Material }>();
    const key = (p: V2) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
    const up = new THREE.Vector3(0, 1, 0);

    for (const f of features) {
      const hw = f.tags.highway;
      if (!hw || hw === 'construction' || hw === 'proposed') continue;
      const unpaved = hw === 'track' || hw === 'path' || hw === 'footway' || f.tags.surface === 'unpaved' || f.tags.surface === 'dirt';
      const midPt = f.pts![Math.floor(f.pts!.length / 2)];
      const campusRoad = this.isInCampus(midPt[0], midPt[1]);
      // campus roads are proper two-lane carriageways, wider than the estate streets outside
      const width = Number(f.tags.width) > 0 && campusRoad ? Number(f.tags.width) : campusRoad && f.tags.oneway === 'yes' ? 6.4 : campusRoad && (hw === 'residential' || hw === 'unclassified') ? 8 : ROAD_WIDTH[hw] ?? 5;
      const dressed = !unpaved && (MAIN_ROADS.has(hw) || (campusRoad && width >= 6));
      for (const line of this.clipPolyline(f.pts!)) {
        // graph (vehicles don't use footpaths)
        if (hw !== 'path' && hw !== 'footway') this.roads.addPolyline(line, width, hw, f.tags.oneway === 'yes', unpaved, f.tags.name);
        if (dressed) streets.push({ pts: line, width, oneway: f.tags.oneway === 'yes' });
        if (f.tags.oneway === 'yes') this.onewayLines.push(line);
        const buf = unpaved ? dirt : f.tags.surface === 'paving_stones' ? f.tags.colour === 'grey' ? greyBlocks : blocks : asphalt;
        let vAcc = 0;
        const y = 0.02;
        for (let i = 0; i < line.length - 1; i++) {
          const a = line[i], b = line[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const len = Math.hypot(dx, dz); if (len < 0.01) continue;
          const nx = -dz / len, nz = dx / len; // left normal
          // miter with neighbours for smooth joins
          const offA = this.miter(line, i, nx, nz), offB = this.miter(line, i + 1, nx, nz);
          const hwid = width / 2;
          const A1 = new THREE.Vector3(a[0] + offA[0] * hwid, y, a[1] + offA[1] * hwid);
          const A2 = new THREE.Vector3(a[0] - offA[0] * hwid, y, a[1] - offA[1] * hwid);
          const B1 = new THREE.Vector3(b[0] + offB[0] * hwid, y, b[1] + offB[1] * hwid);
          const B2 = new THREE.Vector3(b[0] - offB[0] * hwid, y, b[1] - offB[1] * hwid);
          const v0 = vAcc, v1 = vAcc + len;
          buf.quad(A2, B2, B1, A1, up, [width, v0, width, v1, 0, v1, 0, v0]);
          vAcc += len;
          // occupancy
          for (let t = 0; t <= len; t += 1.5) {
            const px = a[0] + (dx * t) / len, pz = a[1] + (dz * t) / len;
            for (let s = -hwid - 1; s <= hwid + 1; s += 1.5) this.grid.mark(px + nx * s, pz + nz * s, 2);
          }
        }
        if (!unpaved) for (const p of line) {
          const k = key(p); const e = nodeUse.get(k);
          const m = buf === blocks ? blockMat : buf === greyBlocks ? greyBlockMat : junctionMat;
          if (e) { e.n++; e.w = Math.max(e.w, width); if (m === junctionMat) e.m = m; } else nodeUse.set(k, { p, w: width, n: 1, m });
        }
      }
    }
    this.roads.finalize();
    buildStreetDressing(streets, this.roads, this.physics, this.group);
    if (!asphalt.empty) { const m = new THREE.Mesh(asphalt.build(), mat); m.receiveShadow = true; m.renderOrder = 1; this.group.add(m); }
    for (const [b, bm] of [[blocks, blockMat], [greyBlocks, greyBlockMat]] as const) if (!b.empty) { const m = new THREE.Mesh(b.build(), bm); m.receiveShadow = true; m.renderOrder = 1; this.group.add(m); }
    if (!dirt.empty) { const m = new THREE.Mesh(dirt.build(), dirtMat); m.receiveShadow = true; this.group.add(m); }

    // Junction patches cover the overlaps where road ribbons meet
    const discs = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const { p, w, n, m } of nodeUse.values()) {
      if (n < 2) continue;
      const g = new THREE.CircleGeometry(w * 0.62, 16);
      g.rotateX(-Math.PI / 2); g.translate(p[0], 0.025, p[1]);
      // world-space UVs
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
      const same = discs.get(m); if (same) same.push(g); else discs.set(m, [g]);
    }
    for (const [mat, all] of discs) {
      const m = new THREE.Mesh(mergeGeometries(all), mat);
      m.receiveShadow = true; m.renderOrder = 2; this.group.add(m);
    }
  }

  private miter(line: V2[], i: number, nx: number, nz: number): V2 {
    const prev = line[i - 1], cur = line[i], next = line[i + 1];
    if (!prev || !next) return [nx, nz];
    const d1x = cur[0] - prev[0], d1z = cur[1] - prev[1], l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = next[0] - cur[0], d2z = next[1] - cur[1], l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = -d1z / l1, n1z = d1x / l1, n2x = -d2z / l2, n2z = d2x / l2;
    let mx = n1x + n2x, mz = n1z + n2z; const ml = Math.hypot(mx, mz);
    if (ml < 1e-3) return [nx, nz];
    mx /= ml; mz /= ml;
    const dot = mx * n1x + mz * n1z;
    const scale = Math.min(1 / Math.max(dot, 0.3), 2.5);
    return [mx * scale, mz * scale];
  }

  // ---------------------------------------------------------------- areas
  private buildAreas(features: Feature[]) {
    const pitchMat = new THREE.MeshStandardMaterial({ color: 0x4f7d2e, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    const concrete = new THREE.MeshStandardMaterial({ map: concreteTexture('#8d8a84'), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
    (concrete.map as THREE.Texture).repeat.set(1 / 6, 1 / 6); concrete.name = 'surface:concrete';
    const redBlocks = materials.get('pavers', { polygonOffset: true, polygonOffsetFactor: -1 }, 'area'), greyBlocks = materials.get('paversGrey', { polygonOffset: true, polygonOffsetFactor: -1 }, 'area');
    for (const f of features) {
      const kind = f.tags.leisure || f.tags.amenity || f.tags.landuse;
      let mat: THREE.Material | null = null;
      const court = kind === 'pitch' && COURT_SPORTS.includes(f.tags.sport), earth = kind === 'pitch' && f.tags.sport === 'laterite';
      const earthPark = kind === 'parking' && f.tags.surface === 'ground'; // vehicles stand on bare laterite, as at the gates
      if (court) { this.courts.push({ ring: cleanRing(f.pts!), sport: f.tags.sport as Sport }); continue; } // slabs with lines and nets (Courts.ts)
      if (kind === 'pitch' && !earth) mat = pitchMat;
      else if ((kind === 'parking' && !earthPark) || kind === 'fuel') mat = f.tags.surface !== 'paving_stones' ? concrete : f.tags.colour === 'red' ? redBlocks : greyBlocks;
      const trodden = kind === 'marketplace' || kind === 'retail' || kind === 'brownfield' || earth || earthPark ? 0.85 : kind === 'farmland' ? 0.45 : 0;
      if (!mat && !trodden) continue;
      const ring = cleanRing(f.pts!);
      if (ring.length < 3) continue;
      if (kind === 'pitch') this.fields.push({ ring, sport: f.tags.sport ?? 'soccer' });
      if (earth) this.addGoalposts(ring);
      if (!mat) { this.wornAreas.push({ ring, wear: trodden }); if (earthPark) { this.shuttleLots.add(this.parkingLots.length); this.parkingLots.push(ring); } continue; } // drawn by the ground itself
      const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2); g.translate(0, 0.012, 0);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m);
      if (kind === 'pitch') this.addGoalposts(ring);
      if (kind === 'parking') this.parkingLots.push(ring);
    }
  }

  private addGoalposts(ring: V2[]) {
    const o = obb(ring); if (o.w < 20) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const post = new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6);
    const bar = new THREE.CylinderGeometry(0.06, 0.06, 7.3, 6); bar.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const gx = o.cx + Math.cos(o.angle) * side * (o.w / 2 - 1), gz = o.cz + Math.sin(o.angle) * side * (o.w / 2 - 1);
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(post, mat); p1.position.set(0, 1.2, -3.65);
      const p2 = new THREE.Mesh(post, mat); p2.position.set(0, 1.2, 3.65);
      const b = new THREE.Mesh(bar, mat); b.position.set(0, 2.4, 0);
      g.add(p1, p2, b); g.position.set(gx, 0, gz); g.rotation.y = -o.angle;
      g.traverse((c) => (c.castShadow = true));
      this.group.add(g);
    }
  }

  // ---------------------------------------------------------------- buildings
  private buildBuildings(features: Feature[]) {
    const r = rng(1234);
    const styleKeys = Object.keys(WALL_STYLES);
    const wallMats: Record<string, THREE.MeshStandardMaterial> = {};
    styleKeys.forEach((k, i) => {
      const m = new THREE.MeshStandardMaterial({
        map: wallTexture(WALL_STYLES[k], 100 + i), roughness: 0.88,
        emissive: 0xffffff, emissiveMap: windowGlowTexture(200 + i, k.startsWith('campus') ? 0.6 : 0.45, WALL_STYLES[k]), emissiveIntensity: 0,
      });
      m.userData.nightGlow = 1.6;
      this.glowMats.push(m);
      wallMats[k] = m;
    });
    const bareBrick = new THREE.MeshStandardMaterial({ map: wallTexture({ ...WALL_STYLES.brickBlock, blank: true }, 140), roughness: 0.92 });
    const slitBrick = new THREE.MeshStandardMaterial({ map: wallTexture({ ...WALL_STYLES.brickBlock, slit: true }, 141), roughness: 0.92 });
    const long = { ...WALL_STYLES.brickBlock, ribbon: true }, ribbonBrick = new THREE.MeshStandardMaterial({ map: wallTexture(long, 142), roughness: 0.88, emissive: 0xffffff, emissiveMap: windowGlowTexture(242, 0.5, long), emissiveIntensity: 0 });
    ribbonBrick.userData.nightGlow = 1.6; this.glowMats.push(ribbonBrick);
    const roofFlat = new THREE.MeshStandardMaterial({ map: concreteTexture('#9a958c'), roughness: 0.95 });
    const ledgeMat = new THREE.MeshStandardMaterial({ map: concreteTexture('#d8ceb4'), roughness: 0.9 });
    (roofFlat.map as THREE.Texture).repeat.set(1 / 5, 1 / 5);
    const zincMats = [0.2, 0.6, 1].map((rust, i) => new THREE.MeshStandardMaterial({ map: zincTexture(rust, 300 + i), roughness: 0.55, metalness: 0.45 }));
    // long-span roofing, one tinted material per roof colour; gable ends in plain wall colour
    const sheet = longSpanTexture(400);
    const roofMats = new Map<string, THREE.MeshStandardMaterial>();
    const roofMat = (hex: string) => {
      let m = roofMats.get(hex);
      if (!m) { m = new THREE.MeshStandardMaterial({ map: sheet, color: hex, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }); roofMats.set(hex, m); }
      return m;
    };
    const plainMats: Record<string, THREE.MeshStandardMaterial> = {};
    for (const k of styleKeys) plainMats[k] = new THREE.MeshStandardMaterial({ color: WALL_STYLES[k].brick ? '#a96d54' : WALL_STYLES[k].wall, roughness: 0.9 });
    const clereGlass = new THREE.MeshStandardMaterial({ color: 0x2b3946, roughness: 0.15, metalness: 0.3, emissive: 0xffe2b0, emissiveIntensity: 0 });
    clereGlass.userData.nightGlow = 0.8;
    this.glowMats.push(clereGlass);

    const bufs = new Map<string, { buf: GeoBuf; mat: THREE.Material }>();
    const get = (key: string, mat: THREE.Material) => {
      let e = bufs.get(key); if (!e) { e = { buf: new GeoBuf(), mat }; bufs.set(key, e); } return e.buf;
    };
    const colliderVerts: number[] = [], colliderIdx: number[] = [];
    const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      const base = colliderVerts.length / 3;
      colliderVerts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      colliderIdx.push(base, base + 1, base + 2);
    };

    const signs: { b: Building }[] = [];
    const pierMat = new THREE.MeshStandardMaterial({ color: 0xc2d2d3, roughness: 0.8 }), bandMat = new THREE.MeshStandardMaterial({ map: stainedConcrete('#c9ccc6', 151, 0.8), roughness: 0.92 });
    const blanks: Record<string, THREE.MeshStandardMaterial> = {};
    const blankMat = (style: string) => blanks[style] ??= new THREE.MeshStandardMaterial({ map: stainedConcrete(WALL_STYLES[style].wall, 152, 0.42), roughness: 0.92 });

    for (const f of features) {
      let ring = cleanRing(f.pts!);
      if (ring.length < 3) continue;
      const c = centroid(ring);
      if (Math.abs(c[0]) > WORLD_HALF.x - 10 || Math.abs(c[1]) > WORLD_HALF.z - 10) continue;
      let area = polyArea(ring);
      if (area < 0) { ring = ring.reverse(); area = -area; } // make CCW in (x,z)
      if (area < 6) continue;
      const inCampus = this.isInCampus(c[0], c[1]);
      const info = this.places.buildings[String(f.id)];
      const look = this.looks.get(String(f.id));
      const own = look?.roof === 'own', handBuilt = look?.style === 'own'; // its landmark module draws the roof and the bands, or all of it
      const house = look?.style ? look.style.startsWith('house') : f.tags.building === 'house';
      const btype = f.tags.building;

      // floors
      let floors = f.tags['building:levels'] ? parseInt(f.tags['building:levels']) : 0;
      if (!floors) {
        if (inCampus && !house) floors = area > 1500 ? 4 : area > 500 ? 3 : area > 150 ? 2 : 1;
        else floors = area > 400 ? 2 : r() < 0.25 ? 2 : 1;
      }
      if (info?.floors ?? look?.floors) floors = (info?.floors ?? look?.floors)!;
      if (btype === 'roof') floors = 1;
      const storey = look?.storey ?? FLOOR_H, h = floors * storey + (btype === 'roof' ? 1 : 0.4);

      // style
      let style = info?.style ?? look?.style;
      if (!style) {
        // the aerial photo's mix: mostly red-brick blocks, then cream/brown, then white/blue
        if (inCampus && !house) { const v = hash01(f.id); style = v < 0.55 ? 'brickBlock' : v < 0.8 ? 'campusCream' : 'campusWhite'; }
        else if (btype === 'construction' || info?.role === 'construction') style = 'houseBlock';
        else { const opts = ['housePeach', 'houseBlue', 'houseCream', 'houseBlock', 'houseCream', 'shopYellow']; style = opts[Math.floor(r() * opts.length)]; }
      }
      if (info?.role === 'construction') style = 'houseBlock';

      const isOB = f.tags.source === 'open-buildings';
      // a detected footprint on top of a mapped road is a misdetection or a roadside stall; skip it
      if (isOB && this.grid.get(c[0], c[1]) === 2) continue;
      const b: Building = { source: isOB ? 'ob' : 'osm', id: f.id, pts: ring, center: c, height: h, area, inCampus, name: info?.name, role: info?.role, about: info?.about };
      this.buildings.push(b);
      if (info) { this.named.push(b); if (!handBuilt) signs.push({ b }); }

      // occupancy
      const o = obb(ring);
      const rad = Math.hypot(o.w, o.d) / 2 + 2;
      for (let x = c[0] - rad; x <= c[0] + rad; x += 2) for (let z = c[1] - rad; z <= c[1] + rad; z += 2) {
        if (pointInPolygon(x, z, ring)) { this.grid.mark(x, z, 3); this.grid.mark(x + 2, z, 1); this.grid.mark(x - 2, z, 1); this.grid.mark(x, z + 2, 1); this.grid.mark(x, z - 2, 1); }
      }

      if (handBuilt) continue;
      const tileKey = `${Math.floor(c[0] / 500)},${Math.floor(c[1] / 500)}`;
      const isCanopy = btype === 'roof', shed = isCanopy && inCampus && area > 300;

      const brick = WALL_STYLES[style].brick && inCampus && !isCanopy && !own && area / (o.w * o.d) > 0.8 && ring.length <= 8 ? brickKind(String(f.id), o, floors) : null;
      // walls
      if (!isCanopy) {
        const walls = get(`w:${style}:${tileKey}`, wallMats[style]);
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i], q = ring[(i + 1) % ring.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.05) continue;
          // CCW in x,z with z pointing south => outward normal is (dz, -dx)
          const n = new THREE.Vector3((q[1] - p[1]) / len, 0, -(q[0] - p[0]) / len);
          const A = new THREE.Vector3(p[0], 0, p[1]), B = new THREE.Vector3(q[0], 0, q[1]);
          const Bt = new THREE.Vector3(q[0], h, q[1]), At = new THREE.Vector3(p[0], h, p[1]);
          // whole bays, so that no window is cut by a corner; short returns and the ends of ribbed wings have none
          const bays = Math.max(1, Math.round(len / (WALL_STYLES[style].pair ? 4.5 : 4))), u0 = WALL_STYLES[style].pair ? 1 : Math.floor(hash01(`${f.id}/${i}`) * 4), vt = h / storey;
          const ribbed = !!look?.ribs && len > 20;
          if (look?.ribs && !ribbed) get(`end:${style}:${tileKey}`, blankMat(style)).quad(A, B, Bt, At, n, [0, 0, len / 6, 0, len / 6, 1, 0, 1]);
          else if (len < 2.4) get(`gable:${style}:${tileKey}`, plainMats[style]).quad(A, B, Bt, At, n, [0, 0, 1, 0, 1, 1, 0, 1]);
          else if (WALL_STYLES[style].brick) for (let k = 0; k < bays; k++) { // bay by bay: about one in three is plain brick, more on the short sides
            const a = new THREE.Vector3().lerpVectors(A, B, k / bays), b = new THREE.Vector3().lerpVectors(A, B, (k + 1) / bays), bare = hash01(`${f.id}/${i}/${k}`) < (len < 13 ? 0.6 : 0.28);
            const how = brick ? brickBay(brick, o, n.x, n.z, k, bays) : bare ? 'bare' : 'pair';
            (how === 'bare' ? get(`bare:${tileKey}`, bareBrick) : how === 'ribbon' ? get(`ribbon:${tileKey}`, ribbonBrick) : how === 'slit' ? get(`slit:${tileKey}`, slitBrick) : walls).quad(a, b, b.clone().setY(h), a.clone().setY(h), n, [k, 0, k + 1, 0, k + 1, vt, k, vt]);
          }
          else walls.quad(A, B, Bt, At, n, [u0, 0, u0 + bays, 0, u0 + bays, vt, u0, vt]);
          pushTri(A, B, Bt); pushTri(A, Bt, At);
          if (ribbed) { // upright piers between the bays under a deep stained band
            const at = (t: number): V2 => [p[0] + (q[0] - p[0]) * t / len, p[1] + (q[1] - p[1]) * t / len];
            for (let k = 0; k <= bays; k++) { const t = Math.min(len - 0.23, Math.max(0.23, k * len / bays)); standOut(get(`pier:${tileKey}`, pierMat), at(t - 0.23), at(t + 0.23), n, 0, h - 0.9, 0.7, pushTri); }
            standOut(get(`band:${tileKey}`, bandMat), p, q, n, h - 0.95, h + 0.2, 0.78);
          }
          // concrete slab edges / sun-shade ledges at each floor on campus blocks
          if (inCampus && floors >= 2 && !own && !look?.ribs && !WALL_STYLES[style].brick) {
            const lb = get(`ledge:${tileKey}`, ledgeMat);
            const o = 0.35, upN = new THREE.Vector3(0, 1, 0), dn = new THREE.Vector3(0, -1, 0);
            for (let fl = 1; fl <= floors; fl++) {
              const y = fl * storey - 0.05;
              const P = (q2: V2, off: number, yy: number) => new THREE.Vector3(q2[0] + n.x * off, yy, q2[1] + n.z * off);
              lb.quad(P(p, o, y - 0.18), P(q, o, y - 0.18), P(q, o, y + 0.1), P(p, o, y + 0.1), n, [0, 0, len / 3, 0, len / 3, 0.1, 0, 0.1]);
              lb.quad(P(p, 0, y + 0.1), P(q, 0, y + 0.1), P(q, o, y + 0.1), P(p, o, y + 0.1), upN, [0, 0, len / 3, 0, len / 3, 0.1, 0, 0.1]);
              lb.quad(P(p, 0, y - 0.18), P(q, 0, y - 0.18), P(q, o, y - 0.18), P(p, o, y - 0.18), dn, [0, 0, len / 3, 0, len / 3, 0.1, 0, 0.1]);
            }
          }
        }
      } else {
        // open canopy: pillars at the corners of the OBB, or every few metres along the edge of a big shed
        const pb = get(`w:houseBlock:${tileKey}`, wallMats.houseBlock);
        const ca = Math.cos(o.angle), sa = Math.sin(o.angle);
        const feet: V2[] = shed ? ring.flatMap((p, i) => {
          const q = ring[(i + 1) % ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 5.5)); if (len < 0.05) return [];
          const inX = -(q[1] - p[1]) / len * 0.4, inZ = (q[0] - p[0]) / len * 0.4; // the ring runs so that the inside is on this hand
          return Array.from({ length: n }, (_, k): V2 => [p[0] + (q[0] - p[0]) * k / n + inX, p[1] + (q[1] - p[1]) * k / n + inZ]);
        }) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]): V2 => { const lx = sx * (o.w / 2 - 0.5), lz = sz * (o.d / 2 - 0.5); return [o.cx + lx * ca - lz * sa, o.cz + lx * sa + lz * ca]; });
        for (const [px, pz] of feet) {
          const s = 0.18;
          const pts: V2[] = [[px - s, pz - s], [px + s, pz - s], [px + s, pz + s], [px - s, pz + s]];
          for (let i = 0; i < 4; i++) {
            const p = pts[i], q = pts[(i + 1) % 4];
            const n = new THREE.Vector3(q[1] - p[1], 0, -(q[0] - p[0])).normalize();
            const A = new THREE.Vector3(p[0], 0, p[1]), B = new THREE.Vector3(q[0], 0, q[1]);
            const Bt = new THREE.Vector3(q[0], h, q[1]), At = new THREE.Vector3(p[0], h, p[1]);
            pb.quad(A, B, Bt, At, n, [0, 0, 0.1, 0, 0.1, 1, 0, 1]);
            pushTri(A, B, Bt); pushTri(A, Bt, At);
          }
        }
      }

      // roofs
      if (own) continue;
      const rectangular = area / (o.w * o.d) > 0.82 && ring.length <= 8;
      const roof = look?.roof ?? WALL_STYLES[style].roof;
      const pitched = (house || (!inCampus && r() < 0.7) || isCanopy) && rectangular && o.w < 40 && o.d < 40;
      const sheeted = !pitched && inCampus && !house && !isCanopy && !!roof && roof !== 'flat';
      const longSpan = sheeted && rectangular && Math.min(o.w, o.d) < 34 && Math.max(o.w, o.d) < 120;
      if (brick && sheeted) this.brickRoof(get(`r:ls:${roof}:${tileKey}`, roofMat(roof!)), get(`bare:${tileKey}`, bareBrick), get(`ledge:${tileKey}`, ledgeMat), o, h, brick, pushTri);
      else if (longSpan) {
        this.longSpanRoof(get(`r:ls:${roof}:${tileKey}`, roofMat(roof!)), get(`clere:${tileKey}`, clereGlass),
          get(`gable:${style}:${tileKey}`, plainMats[style]), o, h, pushTri, !WALL_STYLES[style].brick);
      } else if ((sheeted || (shed && !pitched && !!roof && roof !== 'flat')) && area < 6000) {
        // irregular academic blocks (L, T, Z plans) get hipped metal roofs that follow the footprint
        skeletonRoof(get(`r:ls:${roof}:${tileKey}`, roofMat(roof!)), ring, h, 0.2, 2.8, pushTri);
      } else if (pitched) {
        const zm = zincMats[Math.floor(r() * zincMats.length)];
        const rb = get(`r:zinc${zincMats.indexOf(zm)}:${tileKey}`, zm);
        this.hipRoof(rb, o, h, pushTri);
      } else {
        const rb = get(`r:flat:${tileKey}`, roofFlat);
        const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
        const tris = THREE.ShapeUtils.triangulateShape(contour, []);
        const upN = new THREE.Vector3(0, 1, 0);
        for (const [i0, i1, i2] of tris) {
          const a = new THREE.Vector3(ring[i0][0], h, ring[i0][1]);
          const bb = new THREE.Vector3(ring[i1][0], h, ring[i1][1]);
          const cc = new THREE.Vector3(ring[i2][0], h, ring[i2][1]);
          // ensure upward winding
          const n = new THREE.Vector3().subVectors(bb, a).cross(new THREE.Vector3().subVectors(cc, a));
          if (n.y >= 0) { rb.tri(a, bb, cc, upN, [a.x, a.z, bb.x, bb.z, cc.x, cc.z]); pushTri(a, bb, cc); }
          else { rb.tri(a, cc, bb, upN, [a.x, a.z, cc.x, cc.z, bb.x, bb.z]); pushTri(a, cc, bb); }
        }
        // parapet
        const pp = get(`w:${style}:${tileKey}`, wallMats[style]);
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i], q = ring[(i + 1) % ring.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.05) continue;
          const n = new THREE.Vector3((q[1] - p[1]) / len, 0, -(q[0] - p[0]) / len);
          const A = new THREE.Vector3(p[0], h, p[1]), B = new THREE.Vector3(q[0], h, q[1]);
          const Bt = new THREE.Vector3(q[0], h + 0.7, q[1]), At = new THREE.Vector3(p[0], h + 0.7, p[1]);
          pp.quad(A, B, Bt, At, n, [0, 0.9, len / 4, 0.9, len / 4, 1, 0, 1]);
        }
      }
    }

    this.buildingLOD = new BuildingLOD(this.profile.buildingFar);
    this.group.add(this.buildingLOD.group);
    for (const [key, { buf, mat }] of bufs) {
      const m = new THREE.Mesh(buf.build(), mat);
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
      m.updateMatrixWorld();
      this.buildingLOD.add(key.slice(key.lastIndexOf(':') + 1), m);
    }
    this.buildingLOD.finalize();

    // One static trimesh collider for every wall and roof (exact shapes, cheap for Rapier's BVH).
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(colliderVerts), new Uint32Array(colliderIdx))
        .setFriction(0.6).setCollisionGroups(groups(L.WORLD, ALL)),
      body,
    );

    for (const { b } of signs) this.addSign(b);
  }

  /**
   * Low-pitch long-span metal gable roof along the block's long axis, with a raised glazed clerestory
   * ridge on wide spans: the LASUSTECH academic-block roof in the aerial photo.
   */
  private longSpanRoof(roof: GeoBuf, glass: GeoBuf, gable: GeoBuf, o: ReturnType<typeof obb>, h: number,
    pushTri: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void, lit = true) {
    const ov = 0.7, pitch = 0.2;
    const alongX = o.w >= o.d;
    const Lw = (alongX ? o.w : o.d) / 2, Sw = (alongX ? o.d : o.w) / 2;  // wall half-length / half-span
    const L = Lw + ov, S = Sw + ov;
    const clere = lit && Sw > 6.5 && Lw > 8;
    const cw = clere ? Math.min(1.7, Sw * 0.16) : 0, cH = clere ? 0.95 : 0;
    const top = h + (Sw - cw) * pitch, capTop = top + cH + (cw + 0.3) * pitch;
    const ca = Math.cos(o.angle), sa = Math.sin(o.angle);
    // a: along the ridge, c: across it
    const P = (a: number, y: number, c: number) => {
      const lx = alongX ? a : c, lz = alongX ? c : a;
      return new THREE.Vector3(o.cx + lx * ca - lz * sa, y, o.cz + lx * sa + lz * ca);
    };
    const centre = new THREE.Vector3(o.cx, h, o.cz);
    const face = (buf: GeoBuf, q: THREE.Vector3[], uv: number[], collide = true, outward = false) => {
      // q: quad corners in order; fix winding so the normal faces up (roofs) or away from the centre (walls)
      let n = quadNormal(q);
      const mid = q.reduce((m, v) => m.add(v), new THREE.Vector3()).multiplyScalar(1 / q.length);
      const flip = outward ? n.dot(mid.clone().sub(centre).setY(0)) < 0 : n.y < 0;
      if (flip) { q = [q[0], q[3], q[2], q[1]]; uv = [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]]; n = n.negate(); }
      buf.quad(q[0], q[1], q[2], q[3], n, uv);
      if (collide) { pushTri(q[0], q[1], q[2]); pushTri(q[0], q[2], q[3]); }
    };
    const yAt = (c: number) => h + (Sw - Math.abs(c)) * pitch;
    for (const s of [-1, 1]) {
      // main slope: eave → clerestory (or ridge)
      const c0 = s * S, c1 = s * cw;
      face(roof, [P(-L, yAt(c0), c0), P(L, yAt(c0), c0), P(L, top, c1), P(-L, top, c1)],
        [-L / 3, 0, L / 3, 0, L / 3, (S - cw) / 3, -L / 3, (S - cw) / 3]);
      if (clere) {
        // glazed clerestory strip, then its little cap roof
        face(glass, [P(-Lw, top, c1), P(Lw, top, c1), P(Lw, top + cH, c1), P(-Lw, top + cH, c1)], [0, 0, Lw / 2, 0, Lw / 2, 1, 0, 1], true, true);
        face(roof, [P(-L, top + cH, s * (cw + 0.3)), P(L, top + cH, s * (cw + 0.3)), P(L, capTop, 0), P(-L, capTop, 0)],
          [-L / 3, 0, L / 3, 0, L / 3, (cw + 0.3) / 3, -L / 3, (cw + 0.3) / 3]);
      }
    }
    // gable ends: fill the triangle (and clerestory step) above the wall top
    for (const e of [-1, 1]) {
      const a = e * Lw;
      const prof: [number, number][] = clere
        ? [[-Sw, h], [-cw, top], [-cw, top + cH], [0, capTop], [cw, top + cH], [cw, top], [Sw, h]]
        : [[-Sw, h], [0, top], [Sw, h]];
      for (let i = 0; i < prof.length - 1; i++) {
        const [c0, y0] = prof[i], [c1, y1] = prof[i + 1];
        face(gable, [P(a, h, c0), P(a, h, c1), P(a, y1, c1), P(a, y0, c0)], [0, 0, 1, 0, 1, 1, 0, 1], true, true);
      }
    }
  }

  /** The roofs of the brick quarter, as the drone video shows them (26 to 48 s): flush with the walls, a pale board along every edge. */
  private brickRoof(roof: GeoBuf, wall: GeoBuf, trim: GeoBuf, o: ReturnType<typeof obb>, h: number, kind: BrickKind, pushTri: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void) {
    const alongX = o.w >= o.d, L = (alongX ? o.w : o.d) / 2, S = (alongX ? o.d : o.w) / 2, ca = Math.cos(o.angle), sa = Math.sin(o.angle), v = 0.22, slot = 0.7;
    const P = (a: number, y: number, c: number) => { const lx = alongX ? a : c, lz = alongX ? c : a; return new THREE.Vector3(o.cx + lx * ca - lz * sa, y, o.cz + lx * sa + lz * ca); };
    const top = h + (kind === 'mono' ? Math.min(1.9, S * 0.32) : S * 0.3);
    // the roof cut across: [how far from the middle, height]
    const line: [number, number][] = kind === 'mono' ? [[-S, h], [S, top]] : kind === 'split' ? [[-S, h], [-slot, top], [-slot, h + 0.1], [slot, h + 0.1], [slot, top], [S, h]] : [[-S, h], [0, top], [S, h]];
    const put = (b: GeoBuf, q: THREE.Vector3[], uv: number[], out: THREE.Vector3) => { let n = quadNormal(q); if (n.dot(out) < 0) { q = [q[0], q[3], q[2], q[1]]; uv = [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]]; n = n.negate(); } b.quad(q[0], q[1], q[2], q[3], n, uv); if (b !== trim) { pushTri(q[0], q[1], q[2]); pushTri(q[0], q[2], q[3]); } };
    const up = new THREE.Vector3(0, 1, 0), mid = P(0, 0, 0), ahead = P(1, 0, 0).sub(mid), across = P(0, 0, 1).sub(mid), ends = [-1, 1];
    for (let i = 0; i < line.length - 1; i++) {
      const [c0, y0] = line[i], [c1, y1] = line[i + 1];
      if (c0 === c1) { put(wall, [P(-L, y0, c0), P(L, y0, c0), P(L, y1, c0), P(-L, y1, c0)], [-L / 4, y0 / 3.3, L / 4, y0 / 3.3, L / 4, y1 / 3.3, -L / 4, y1 / 3.3], across.clone().multiplyScalar(c0 < 0 ? 1 : -1)); continue; } // the cheeks of the slot
      const a = i === 0 ? -v : 0, b = i === line.length - 2 ? v : 0, k = (y1 - y0) / (c1 - c0), A: [number, number] = [c0 + a, y0 + a * k + 0.06], B: [number, number] = [c1 + b, y1 + b * k + 0.06], w = Math.hypot(B[0] - A[0], B[1] - A[1]) / 3;
      put(roof, [P(-L - v, A[1], A[0]), P(L + v, A[1], A[0]), P(L + v, B[1], B[0]), P(-L - v, B[1], B[0])], [-L / 3, 0, L / 3, 0, L / 3, w, -L / 3, w], up);
      for (const e of ends) { const x = e * L, z = e * (L + v), out = ahead.clone().multiplyScalar(e); // brick up to the slope, and the board along it
        put(wall, [P(x, h - 0.02, c0), P(x, h - 0.02, c1), P(x, y1, c1), P(x, y0, c0)], [c0 / 4, h / 3.3, c1 / 4, h / 3.3, c1 / 4, y1 / 3.3, c0 / 4, y0 / 3.3], out); put(trim, [P(z, A[1] - 0.24, A[0]), P(z, B[1] - 0.24, B[0]), P(z, B[1] + 0.02, B[0]), P(z, A[1] + 0.02, A[0])], [0, 0, w, 0, w, 0.1, 0, 0.1], out); }
    }
    for (const e of ends) { const [c, y] = e < 0 ? line[0] : line[line.length - 1], out = across.clone().multiplyScalar(e), z = c + e * v; put(trim, [P(-L - v, y - 0.26, z), P(L + v, y - 0.26, z), P(L + v, y + 0.04, z), P(-L - v, y + 0.04, z)], [0, 0, L / 2, 0, L / 2, 0.1, 0, 0.1], out); }
    if (kind === 'mono') put(wall, [P(-L, h - 0.02, S), P(L, h - 0.02, S), P(L, top, S), P(-L, top, S)], [-L / 4, h / 3.3, L / 4, h / 3.3, L / 4, top / 3.3, -L / 4, top / 3.3], across);
  }

  private hipRoof(buf: GeoBuf, o: ReturnType<typeof obb>, h: number, pushTri: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void) {
    const ov = 0.45; // eaves overhang
    const w = o.w / 2 + ov, d = o.d / 2 + ov;
    const rise = Math.min(o.w, o.d) * 0.22 + 0.6;
    const ca = Math.cos(o.angle), sa = Math.sin(o.angle);
    const W = (lx: number, ly: number, lz: number) => new THREE.Vector3(o.cx + lx * ca - lz * sa, ly, o.cz + lx * sa + lz * ca);
    // ridge along the longer axis
    const alongX = w >= d;
    const ridge = alongX ? Math.max(w - d, 0) : Math.max(d - w, 0);
    const c0 = W(-w, h, -d), c1 = W(w, h, -d), c2 = W(w, h, d), c3 = W(-w, h, d);
    const r0 = alongX ? W(-ridge, h + rise, 0) : W(0, h + rise, -ridge);
    const r1 = alongX ? W(ridge, h + rise, 0) : W(0, h + rise, ridge);
    const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
      if (n.y < 0) { buf.tri(a, c, b, n.negate(), [a.x / 3, a.z / 3, c.x / 3, c.z / 3, b.x / 3, b.z / 3]); pushTri(a, c, b); }
      else { buf.tri(a, b, c, n, [a.x / 3, a.z / 3, b.x / 3, b.z / 3, c.x / 3, c.z / 3]); pushTri(a, b, c); }
    };
    if (alongX) {
      face(c0, c1, r1); face(c0, r1, r0); // north slope
      face(c2, c3, r0); face(c2, r0, r1); // south slope
      face(c1, c2, r1); face(c3, c0, r0); // hips
    } else {
      face(c1, c2, r1); face(c1, r1, r0);
      face(c3, c0, r0); face(c3, r0, r1);
      face(c0, c1, r0); face(c2, c3, r1);
    }
  }

  private addSign(b: Building) {
    if (!b.name || b.role === 'library' || b.role === 'senate') return; // these carry their own signs
    // Put the sign on the longest wall, just above the top floor
    let best = 0, bi = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const p = b.pts[i], q = b.pts[(i + 1) % b.pts.length];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; bi = i; }
    }
    const p = b.pts[bi], q = b.pts[(bi + 1) % b.pts.length];
    const len = best; const width = Math.min(len * 0.8, 18);
    const tex = signTexture(b.name.replace(/\s*\(.*\)/, ''), '#1f4f9a');
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15 });
    const g = new THREE.PlaneGeometry(width, width * (160 / 1024));
    const m = new THREE.Mesh(g, mat);
    const nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len;
    m.position.set((p[0] + q[0]) / 2 + nx * 0.08, b.height - 0.6, (p[1] + q[1]) / 2 + nz * 0.08);
    m.lookAt(m.position.x + nx, m.position.y, m.position.z + nz);
    this.group.add(m);
  }

  // ---------------------------------------------------------------- fence
  private buildFence() {
    const ctx = {
      physics: this.physics, group: this.group, roads: this.roads, campus: this.campus, gates: this.gates, mainGate: this.mainGate, eastGate: this.places.eastGate,
      isRoad: (x: number, z: number) => this.grid.get(x, z) === 2,
      isBuilding: (x: number, z: number) => this.grid.get(x, z) === 3,
      reserve: (x: number, z: number, r: number) => this.markDisc(x, z, r, 4),
      lawn: (x: number, z: number, r: number) => this.markDisc(x, z, r, 1),
    };
    buildCampusFence(ctx);
    this.gate = buildWestGate(ctx);
    this.eastGate = buildEastGate({ ...ctx, mainGate: this.places.eastGate });
    this.glowMats.push(...this.gate.glowMats, ...this.eastGate.glowMats);
    this.gateLamps = this.gate.lamps.map((l) => new THREE.Vector3(...l).applyMatrix4(this.gate!.root.matrixWorld));
    this.buildSignageLater = () => {
      const sig = buildSignage({
        group: this.group, roads: this.roads, inCampus: (x, z) => this.isInCampus(x, z),
        isFree: (x, z) => { const v = this.grid.get(x, z); return v === 0 || v === 1; },
        claim: (x, z) => { for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) this.grid.mark(x + dx, z + dz, 4); },
      }, this.named.filter((b) => b.name && b.inCampus).map((b) => ({ id: b.id, name: b.name!, role: b.role, center: b.center, pts: b.pts })));
      const props = buildRoleProps({
        physics: this.physics, group: this.group, roads: this.roads,
        isFree: (x, z) => { const v = this.grid.get(x, z); return v === 0 || v === 1; },
        claim: (x, z, r) => { for (let dx = -r; dx <= r; dx += 1.5) for (let dz = -r; dz <= r; dz += 1.5) this.grid.mark(x + dx, z + dz, 4); },
      }, this.named.filter((b) => b.role && b.inCampus && b.role !== 'library' && b.role !== 'senate'));
      this.roleProps = props.counts;
      this.gensets = props.gensets;
      this.posts.push(...props.posts);
      // okada park and roadside traders just outside the main gate
      if (this.gate) {
        const gp = this.gate.root.position, near = this.roads.nearestPoint(gp.x, gp.z);
        const life = buildGateLife(this.physics, { x: gp.x, z: gp.z, yaw: this.gate.root.rotation.y, halfRoad: (near?.width ?? 8) / 2 },
          (x, z) => { const v = this.grid.get(x, z); return v === 0 || v === 1; });
        this.group.add(life.root);
        this.posts.push(...life.posts);
        this.roleProps = { ...this.roleProps, okadas: life.bikes, stalls: life.stalls };
      }
      this.signage = { monuments: sig.monuments, posts: sig.posts, arms: sig.arms, spots: sig.spots };
    };
    const raise = (b: Building, l: Landmark) => { b.door = l.door; this.landmarks.push(l); };
    const sot = this.named.find((b) => b.name === 'SCHOOL OF TECHNOLOGY');
    if (sot) {
      const near = (p: V2, d: number) => Math.hypot(p[0] - sot.center[0], p[1] - sot.center[1]) < d;
      raise(sot, buildSchoolOfTech(ctx, sot.pts, this.fronts[String(sot.id)] ?? [0, -1], this.buildings.filter((b) => this.looks.get(String(b.id))?.ribs && near(b.center, 110)).map((b) => b.pts), this.parkingLots.find((l) => l.some((p) => near(p, 40))) ?? null));
    }
    const lib = this.named.find((b) => b.role === 'library'), senate = this.named.find((b) => b.role === 'senate');
    if (lib) raise(lib, buildLibrary(ctx, lib.pts, lib.height));
    if (senate) raise(senate, buildSenate(ctx, senate.pts, senate.height));
    const towards = (b: Building): V2 => { const r = this.roads.nearestPoint(b.center[0], b.center[1])!; return [r.p[0] - b.center[0], r.p[1] - b.center[1]]; };
    const ict = this.named.find((b) => b.role === 'ict'); if (ict) raise(ict, buildIct(ctx, ict.pts, towards(ict)));
    const known = (name: string, f: (b: Building) => Landmark) => { const b = this.named.find((q) => q.name === name); if (b) raise(b, f(b)); };
    known('700-SEAT AUDITORIUM', (b) => buildAuditorium(ctx, b.pts));
    known('BUSINESS ADMINISTRATION', (b) => buildGalleryBlock(ctx, b.pts, { name: 'business-administration', painted: 1, sign: 'BUSINESS ADMINISTRATION' }));
    const twin = this.buildings.find((q) => String(q.id) === '793629095'); if (twin) raise(twin, buildGalleryBlock(ctx, twin.pts, { name: 'business-twin', painted: -1 }));
    const byId = (id: string) => this.buildings.find((q) => String(q.id) === id), five = ['1057390596', '1057390602', '1057390603', '1057390604', '1057390605'].map(byId), shops = byId('1057390603');
    if (shops && five.every(Boolean)) raise(shops, buildWorkshops(ctx, five.map((b) => b!.pts), { name: 'workshops', blue: 2, mended: 1, hedges: true }));
    const four = ['1057390618', '1057390619', '1057390620', '1057390621'].map(byId), lathes = byId('1057390620'); if (lathes && four.every(Boolean)) raise(lathes, buildWorkshops(ctx, four.map((b) => b!.pts), { name: 'mechanical', blue: 0, mended: 1, hedges: false }));
    const mural = byId('1088535238'), arts = byId('1088535239'), link = byId('1088535240'), hall = byId('1088535241'); if (mural && arts) raise(arts, buildArtBlock(ctx, mural.pts, arts.pts, [link, hall].flatMap((b) => (b ? [b.center] : []))));
    const plan = (id: string) => byId(id)?.pts ?? null, put = (id: string, f: (pts: V2[]) => Landmark) => { const b = byId(id); if (b) raise(b, f(b.pts)); };
    put('778598797', (p) => buildMedicalCentre(ctx, p, plan('778598795')));
    put('778598791', (p) => buildPtdf(ctx, p, plan('ob:6FR5JGRF+R4WP')));
    put('793629092', (p) => buildSocialSciences(ctx, p, plan('793629093'), plan('793629094')));
    put('1088535626', (p) => buildEstateManagement(ctx, p, plan('1088535624'), plan('1088535625'), plan('1088535621'), plan('1088535243')));
    put('1057390597', (p) => buildCreamBlock(ctx, p));
    put('778598794', (p) => buildCreamHall(ctx, p));
    put('ob:6FR5JGQF+G8HV', (p) => buildPumpHouse(ctx, p)); put('ob:6FR5JGQF+F4X9', (p) => buildYardShed(ctx, p));
    this.glowMats.push(...this.landmarks.flatMap((l) => l.glowMats));
    buildCourts(ctx, this.courts);
    if (this.helipad) buildHelipad(ctx, this.helipad.at, this.helipad.up);
  }

  private markDisc(x: number, z: number, r: number, v: number) {
    for (let dx = -r; dx <= r; dx += 1.5) for (let dz = -r; dz <= r; dz += 1.5) if (dx * dx + dz * dz <= r * r) this.grid.mark(x + dx, z + dz, v);
  }


  /** Apply another graphics profile live (draw distances only; geometry is shared by every tier). */
  setProfile(P: GraphicsProfile) {
    this.profile = P;
    this.ground.setTufts(P.grassTufts, P.grassReach); this.ground.setSimple(P.simpleGround);
    this.foliage.setRanges({ near: P.foliageNear, far: P.foliageFar, shadow: P.foliageShadow }, P.groundCover);
    if (this.buildingLOD) this.buildingLOD.farDist = P.buildingFar;
  }

  // ---------------------------------------------------------------- vegetation
  private async buildVegetation() {
    const r = rng(777);
    const shade: THREE.Matrix4[] = [], almond: THREE.Matrix4[] = [], pines: THREE.Matrix4[] = [], balls: THREE.Matrix4[] = [], mast: THREE.Matrix4[] = [], palms: THREE.Matrix4[] = [], shrubs: THREE.Matrix4[] = [], hedges: THREE.Matrix4[] = [];
    const trunkBody = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const tr = (x: number, z: number, s: number, yaw = r() * Math.PI * 2) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
    const trunk = (x: number, z: number, rad: number) => {
      this.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(2, rad).setTranslation(x, 2, z).setCollisionGroups(groups(L.WORLD, ALL)), trunkBody);
      this.grid.mark(x, z, 5);
    };
    const [gx, gz] = this.mainGate, ict = this.named.find((b) => b.role === 'ict')?.center ?? this.mainGate;
    // what kind a tree is does not touch the dice that say where it stands
    const kin = rng(4242), leafy = (x: number, z: number, m: THREE.Matrix4, wild: boolean) => { const k = kin(); if (this.isOpen(x, z)) return; if (k < 0.24) almond.push(m); else if (wild && k > 0.95) { pines.push(m); } else shade.push(m); trunk(x, z, 0.35); };

    // Along campus roads. The drive in from the main gate and the road past the ICT Centre are formal: clipped hedge
    // behind the pavement, mast trees and palms in step. Other roads get looser shade trees.
    for (const e of this.roads.edges) {
      const a = this.roads.nodes[e.a], b = this.roads.nodes[e.b], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      if (!this.isInCampus(mx, mz)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 6) continue;
      const nx = -dz / len, nz = dx / len, yaw = Math.atan2(-dz, dx), avenue = e.width >= 6 && (Math.hypot(mx - gx, mz - gz) < 420 || Math.hypot(mx - ict[0], mz - ict[1]) < 170);
      const at = (t: number, off: number): V2 => [a.x + (dx * t) / len + nx * off, a.z + (dz * t) / len + nz * off];
      for (const side of [1, -1]) {
        if (avenue) for (let t = 1; t < len; t += 2) {
          const [x, z] = at(t, side * (e.width / 2 + 3.4)); const v = this.grid.get(x, z), junction = this.roads.nearestPoint(x, z);
          if ((v === 0 || v === 2) && Math.hypot(x - gx, z - gz) > 16 && (!junction || junction.d > junction.width / 2 + 3)) hedges.push(tr(x, z, 1, yaw));
        }
        for (let t = avenue ? 5 : 6 + r() * 4, k = 0; t < len - 3; t += avenue ? 9 : 12 + r() * 6, k++) {
          if (!avenue && r() < 0.2) continue;
          const [x, z] = at(t, side * (e.width / 2 + (avenue ? 5.2 : 5)));
          if (this.grid.get(x, z) !== 0 || Math.hypot(x - gx, z - gz) < 20) continue;
          const open = this.isOpen(x, z); // the dice are thrown all the same, so that the plants after this one stay where they are
          if (avenue ? k % 3 === 2 : r() < 0.25) { const m = tr(x, z, 0.9 + r() * 0.3); if (!open) { palms.push(m); trunk(x, z, 0.25); } }
          else if (avenue) { const m = tr(x, z, 0.85 + r() * 0.3); if (!open) { mast.push(m); trunk(x, z, 0.25); } }
          else leafy(x, z, tr(x, z, 0.85 + r() * 0.4), false);
        }
      }
    }
    // Open ground: scattered shade trees and palms standing in clumps of shrubs
    for (let i = 0; i < 9000; i++) {
      const x = (r() * 2 - 1) * (WORLD_HALF.x - 20), z = (r() * 2 - 1) * (WORLD_HALF.z - 20);
      if (this.grid.get(x, z) !== 0) continue;
      const roll = r(), campus = this.isInCampus(x, z);
      if (roll < (campus ? 0.24 : 0.12)) leafy(x, z, tr(x, z, 0.8 + r() * 0.6), campus);
      else if (roll < 0.3) { const m = tr(x, z, 0.8 + r() * 0.45); if (!this.isOpen(x, z)) { palms.push(m); trunk(x, z, 0.25); } }
      else if (roll < 0.55) { for (let k = 0; k < 3; k++) { const sx = x + (r() - 0.5) * 5, sz = z + (r() - 0.5) * 5; if (this.grid.get(sx, sz) === 0) shrubs.push(tr(sx, sz, 0.8 + r() * 0.9)); } }
    }
    // Woods, from dice of their own. The edge is what people see: inside it one in three is enough.
    const wood = rng(6161);
    for (const w of this.woods) {
      for (let gx = w.x0; gx < w.x1; gx += w.gap) for (let gz = w.z0; gz < w.z1; gz += w.gap) {
        const x = gx + (wood() - 0.5) * w.gap * 0.9, z = gz + (wood() - 0.5) * w.gap * 0.9, what = wood(), size = wood(), turn = wood() * Math.PI * 2;
        if (!pointInPolygon(x, z, w.pts) || !this.inWood(x, z) || this.grid.get(x, z) !== 0) continue;
        const edge = w.pts.reduce((d, p, i) => { const q = w.pts[(i + 1) % w.pts.length], ex = q[0] - p[0], ez = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez))); return Math.min(d, Math.hypot(x - p[0] - ex * t, z - p[1] - ez * t)); }, Infinity);
        if (edge > 35 && (what * 97) % 1 < 0.68) continue;
        if (what < 0.45) palms.push(tr(x, z, 0.9 + size * 0.5, turn)); else if (what < 0.85) shade.push(tr(x, z, 0.75 + size * 0.5, turn)); else almond.push(tr(x, z, 0.8 + size * 0.5, turn));
        trunk(x, z, 0.3); if (edge < 20) for (const k of [-1, 1]) { const sx = x + k * (1.5 + size * 3), sz = z + (what - 0.5) * 7; if (this.grid.get(sx, sz) === 0) shrubs.push(tr(sx, sz, 1.1 + size, turn)); }
      }
    }
    const kinds = { shade, palm: palms, mast, ball: balls, pine: pines };
    for (const [kind, x, z, size] of this.singles) if (this.grid.get(x, z) < 2) { kinds[kind].push(tr(x, z, size)); trunk(x, z, kind === 'ball' ? 0.15 : 0.3); } // the ones the video shows
    for (const l of this.landmarks) {
      for (const [x, z, yaw] of l.hedges) hedges.push(tr(x, z, 1, yaw));
      for (const [x, z] of l.masts) { mast.push(tr(x, z, 1.15)); trunk(x, z, 0.25); }
      for (const [x, z] of l.pines ?? []) if (this.grid.get(x, z) === 0) { pines.push(tr(x, z, 0.85 + kin() * 0.35)); trunk(x, z, 0.3); }
      for (const [x, z] of l.balls ?? []) { balls.push(tr(x, z, 1.05)); trunk(x, z, 0.15); }
    }
    for (const [x, z] of [...this.landmarks.flatMap((l) => l.palms), ...(this.gate?.palms ?? [])]) { palms.push(tr(x, z, 1)); trunk(x, z, 0.25); }
    // a loose stand of whistling pine round the art lawn, as in the owner's drone video
    const art = this.named.find((b) => /ART & INDUSTRIAL/.test(b.name ?? ''));
    if (art) for (let i = 0, n = 0; i < 80 && n < 13; i++) { const a = kin() * 6.283, d = 24 + kin() * 34, x = art.center[0] + Math.cos(a) * d, z = art.center[1] + Math.sin(a) * d; if (this.grid.get(x, z) !== 0 || this.isOpen(x, z) || pines.some((m) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < 5)) continue; pines.push(tr(x, z, 0.85 + kin() * 0.4)); trunk(x, z, 0.3); n++; }
    for (const [x, z] of this.gate?.trees ?? []) { shade.push(tr(x, z, 1.1)); trunk(x, z, 0.35); }

    const P = this.profile, tree = { near: P.foliageNear, far: P.foliageFar, shadow: P.foliageShadow }, low = { near: P.groundCover, far: P.groundCover, shadow: 0 };
    const leaf = leafMaterial(this.breeze), bark = barkMaterial(this.breeze);
    plant('shade', shade, this.foliage, leaf, bark, tree); plant('almond', almond, this.foliage, leaf, bark, tree); plant('pine', pines, this.foliage, leaf, bark, tree); plant('ball', balls, this.foliage, leaf, bark, tree); plant('mast', mast, this.foliage, leaf, bark, tree); plant('palm', palms, this.foliage, leaf, bark, tree);
    plant('shrub', shrubs, this.foliage, leaf, bark, low); plant('hedge', hedges, this.foliage, leaf, bark, tree);
    this.foliage.finalize();
    const areas = this.wornAreas.map((a) => ({ ...a, x0: Math.min(...a.ring.map((p) => p[0])), x1: Math.max(...a.ring.map((p) => p[0])), z0: Math.min(...a.ring.map((p) => p[1])), z1: Math.max(...a.ring.map((p) => p[1])) }));
    this.ground.setWear((x, z) => {
      const v = this.grid.get(x, z); if (v === 2 || v === 3 || v === 4) return 1;
      for (const a of areas) if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1 && pointInPolygon(x, z, a.ring)) return a.wear;
      return this.isInCampus(x, z) ? 0 : 0.3;
    }, (x, z) => this.inWood(x, z));
    this.ground.setTufts(P.grassTufts, P.grassReach); this.ground.setSimple(P.simpleGround);
  }

  // ---------------------------------------------------------------- street lights
  private async buildStreetLights() {
    const r = rng(99);
    const mats: THREE.Matrix4[] = [];
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (const e of this.roads.edges) {
      const a = this.roads.nodes[e.a], b = this.roads.nodes[e.b];
      if (!this.isInCampus((a.x + b.x) / 2, (a.z + b.z) / 2) || e.width < 4.5) continue;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 20) continue;
      const nx = -dz / len, nz = dx / len;
      for (let t = 10; t < len - 5; t += 40) {
        const off = e.width / 2 + 1.2;
        const x = a.x + (dx * t) / len + nx * off, z = a.z + (dz * t) / len + nz * off;
        if (this.grid.get(x, z) >= 3) continue;
        const yaw = Math.atan2(-nx, -nz); // arm faces the road
        mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)));
        this.streetLamps.push(new THREE.Vector3(x - nx * 1.4, 6.6, z - nz * 1.4));
        this.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(3, 0.12).setTranslation(x, 3, z).setCollisionGroups(groups(L.WORLD, ALL)), body);
        if (r() < 0) break;
      }
    }
    // Simple procedural lamp post (pole + arm + head); a CC0 model can replace it later.
    const pole = new THREE.CylinderGeometry(0.08, 0.12, 7, 8); pole.translate(0, 3.5, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6); arm.translate(0, 6.9, -0.75);
    const head = new THREE.BoxGeometry(0.35, 0.12, 0.6); head.translate(0, 6.85, -1.4);
    const postGeo = mergeGeometries([pole, arm, head]);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5a5d60, metalness: 0.6, roughness: 0.5 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, mats.length);
    mats.forEach((m, i) => posts.setMatrixAt(i, m)); posts.castShadow = true; posts.frustumCulled = false;
    const bulbGeo = new THREE.BoxGeometry(0.3, 0.05, 0.5); bulbGeo.translate(0, 6.78, -1.4);
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc77a, emissiveIntensity: 0 });
    const bulbs = new THREE.InstancedMesh(bulbGeo, this.lampMat, mats.length);
    mats.forEach((m, i) => bulbs.setMatrixAt(i, m)); bulbs.frustumCulled = false;
    this.group.add(posts, bulbs);
    for (let i = 0; i < 6; i++) {
      // softer, wider pools than before: a tight hot spot read as a glowing blob on the wet road
      const l = new THREE.PointLight(0xffc27a, 0, 24, 2);
      this.lampLights.push(l); this.scene.add(l);
    }
  }

  /** the street lights near the camera, for whatever falls through them */
  get lampsNow() { return this.lampLights; }
  /** Light up lamps at night; real point lights follow the nearest lamps to the camera. */
  updateLights(daylight: number, focus: THREE.Vector3, dt = 0) {
    this.foliage.update(dt, focus);
    this.ground.update(dt, focus); this.breeze.clock.value = (this.breeze.clock.value + dt * (0.75 + 1.5 * this.breeze.blow.value.z)) % 6283;
    this.buildingLOD?.update(dt, focus);
    this.eastGate?.update(dt);
    const night = 1 - Math.min(1, daylight * 2.5);
    if (this.lampMat) this.lampMat.emissiveIntensity = night * 6;
    for (const m of this.glowMats) m.emissiveIntensity = night * (m.userData.nightGlow ?? 1);
    for (const m of this.roadMats) { m.roughness = 1 - night * 0.3; }
    if (night <= 0.01) { for (const l of this.lampLights) l.intensity = 0; return; }
    const near = [...this.streetLamps, ...this.gateLamps]
      .map((p) => ({ p, d: p.distanceToSquared(focus) }))
      .sort((a, b) => a.d - b.d).slice(0, this.lampLights.length);
    this.lampLights.forEach((l, i) => {
      const n = near[i]; if (!n) { l.intensity = 0; return; }
      l.position.copy(n.p).y -= 0.3; l.intensity = night * 30;
    });
  }

  /** Yaw (camera convention) that looks from the spawn toward the main gate. */
  spawnYaw = 0;

  /** Start outside West Gate 1, on the forecourt, looking in: the owner's photograph. */
  private pickSpawn() {
    if (this.gate) {
      const at = new THREE.Vector3(...this.gate.start).applyMatrix4(this.gate.root.matrixWorld), look = new THREE.Vector3(...this.gate.startLook).applyMatrix4(this.gate.root.matrixWorld);
      this.spawn.set(at.x, 0.5, at.z);
      this.spawnYaw = Math.atan2(at.x - look.x, at.z - look.z); // camera forward = (-sin yaw, -cos yaw)
      return;
    }
    const b = this.named[0];
    if (b) this.spawn.set(b.center[0], 1, b.center[1]);
  }
}
