import * as THREE from 'three';
import { GeoBuf, quadNormal } from './GeoBuf';
import { buildStreetDressing, type Street } from './StreetDressing';
import { buildCampusFence } from './CampusGate';
import { BuildingLOD } from './BuildingLOD';
import { gapFill } from './Footprints';
import { buildSignage } from './Signage';
import { ParkedCars } from './ParkedCars';
import { buildGateLife, type Post } from './GateLife';
import { buildRoleProps } from './RoleProps';
import { buildSchoolOfTech } from './SchoolOfTech';
import { applyOverrides, loadOverrides } from '../ui/PlaceEditor';
import { buildLibrary, type Landmark } from './Library';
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

type V2 = [number, number];
interface Feature { id: number | string; t: string; tags: Record<string, string>; pts?: V2[]; p?: V2 }
interface OSMData { features: Feature[]; origin: { lat: number; lon: number } }
interface PlaceInfo { name: string; role: string; floors?: number; style?: string }
interface Places { buildings: Record<string, PlaceInfo>; spawn: { near: string }; mainGate: V2; eastGate: V2 }

export interface Building {
  id: number | string; pts: V2[]; center: V2; height: number; area: number; inCampus: boolean;
  /** 'osm' (mapped by people) or 'ob' (Google Open Buildings, machine-detected from 2023 imagery) */
  source?: 'osm' | 'ob';
  name?: string; role?: string;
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

export class OSMWorld {
  group = new THREE.Group();
  buildings: Building[] = [];
  campus: V2[] = [];
  gates: V2[] = [];
  mainGate: V2 = [0, 0];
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
  library?: Landmark;
  signage?: { monuments: number; posts: number; arms: number; spots: { kind: string; x: number; z: number; yaw: number; name: string }[] };
  private buildSignageLater?: () => void;
  roleProps?: Record<string, number>;
  /** generator house positions, for the soundscape */
  gensets: [number, number][] = [];
  buildingLOD?: BuildingLOD;
  /** car-park polygons from OSM (amenity=parking) */
  parkingLots: V2[][] = [];
  parked?: ParkedCars;
  /** where vendors and okada riders wait (kiosks, gate stalls, the okada park) */
  posts: Post[] = [];
  /** distance-LODed vegetation (see Foliage.ts) */
  foliage = new Foliage();
  ground!: Ground;
  private wornAreas: { ring: V2[]; wear: number }[] = [];
  private gateLamps: THREE.Vector3[] = [];
  /** what the plants feel of the wind (see Weather.windTo); the clock runs faster the harder it blows */
  readonly breeze: Breeze = { clock: { value: 0 }, blow: { value: new THREE.Vector3(0.8, -0.6, 0.15) } };

  constructor(private physics: Physics, private scene: THREE.Scene, public profile: GraphicsProfile = PROFILES.medium) {
    scene.add(this.group);
    this.group.add(this.foliage.group);
  }

  async load(onProgress: (t: string) => void) {
    onProgress('Downloading LASUSTECH map…');
    const [data, places, ob] = await Promise.all([
      loadJSON<OSMData>('/data/campus-osm.json'),
      loadJSON<Places>('/data/campus-places.json'),
      loadJSON<{ features: { id: string; conf: number; pts: V2[] }[] }>('/data/campus-openbuildings.json').catch(() => null),
    ]);
    // OSM's building layer here is years old; fill its gaps with Google Open Buildings (newer imagery).
    const osmBuildings = data.features.filter((f) => f.t === 'building' && f.pts && f.pts.length >= 3);
    if (ob) {
      const added = gapFill(osmBuildings.map((f) => ({ id: f.id, pts: f.pts! })), ob.features.map((f) => ({ id: `ob:${f.id}`, pts: f.pts })));
      for (const f of added) data.features.push({ id: f.id, t: 'building', tags: { building: 'yes', source: 'open-buildings' }, pts: f.pts });
      this.obAdded = added.length;
    }
    // label edits made in-game with ?placeedit (kept in this browser until exported)
    places.buildings = applyOverrides(places.buildings, loadOverrides());
    this.places = places;
    this.mainGate = places.mainGate;
    const campusF = data.features.find((f) => f.t === 'campus');
    this.campus = campusF ? cleanRing(campusF.pts!) : [];
    this.gates = data.features.filter((f) => f.t === 'node' && f.tags.barrier === 'gate').map((f) => f.p!);

    onProgress('Laying ground…'); this.buildGround();
    onProgress('Building roads…'); this.buildRoads(data.features.filter((f) => f.t === 'road'));
    onProgress('Zoning areas…'); this.buildAreas(data.features.filter((f) => f.t === 'area'));
    onProgress('Raising buildings…'); this.buildBuildings(data.features.filter((f) => f.t === 'building'));
    onProgress('Building campus fence…'); this.buildFence();
    onProgress('Putting up signs…'); this.buildSignageLater?.();
    onProgress('Parking cars…');
    this.parked = new ParkedCars(this.physics, this.parkingLots, (x, z) => { const v = this.grid.get(x, z); return v === 0 || v === 1; });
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
    const dirtMat = materials.get('laterite', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 'road');
    this.roadMats.push(mat);
    const junctionMat = materials.get('asphalt', { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 'junction');
    this.roadMats.push(junctionMat);

    const asphalt = new GeoBuf(), dirt = new GeoBuf();
    const streets: Street[] = [];
    const nodeUse = new Map<string, { p: V2; w: number; n: number }>();
    const key = (p: V2) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
    const up = new THREE.Vector3(0, 1, 0);

    for (const f of features) {
      const hw = f.tags.highway;
      if (!hw || hw === 'construction' || hw === 'proposed') continue;
      const unpaved = hw === 'track' || hw === 'path' || hw === 'footway' || f.tags.surface === 'unpaved' || f.tags.surface === 'dirt';
      const midPt = f.pts![Math.floor(f.pts!.length / 2)];
      const campusRoad = this.isInCampus(midPt[0], midPt[1]);
      // campus roads are proper two-lane carriageways, wider than the estate streets outside
      const width = campusRoad && f.tags.oneway === 'yes' ? 6.4 : campusRoad && (hw === 'residential' || hw === 'unclassified') ? 8 : ROAD_WIDTH[hw] ?? 5;
      const dressed = !unpaved && (MAIN_ROADS.has(hw) || (campusRoad && width >= 6));
      for (const line of this.clipPolyline(f.pts!)) {
        // graph (vehicles don't use footpaths)
        if (hw !== 'path' && hw !== 'footway') this.roads.addPolyline(line, width, hw, f.tags.oneway === 'yes');
        if (dressed) streets.push({ pts: line, width, oneway: f.tags.oneway === 'yes' });
        if (f.tags.oneway === 'yes') this.onewayLines.push(line);
        const buf = unpaved ? dirt : asphalt;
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
          if (e) { e.n++; e.w = Math.max(e.w, width); } else nodeUse.set(k, { p, w: width, n: 1 });
        }
      }
    }
    this.roads.finalize();
    buildStreetDressing(streets, this.roads, this.physics, this.group);
    if (!asphalt.empty) { const m = new THREE.Mesh(asphalt.build(), mat); m.receiveShadow = true; m.renderOrder = 1; this.group.add(m); }
    if (!dirt.empty) { const m = new THREE.Mesh(dirt.build(), dirtMat); m.receiveShadow = true; this.group.add(m); }

    // Junction patches cover the overlaps where road ribbons meet
    const discs: THREE.BufferGeometry[] = [];
    for (const { p, w, n } of nodeUse.values()) {
      if (n < 2) continue;
      const g = new THREE.CircleGeometry(w * 0.62, 16);
      g.rotateX(-Math.PI / 2); g.translate(p[0], 0.025, p[1]);
      // world-space UVs
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
      discs.push(g);
    }
    if (discs.length) {
      const m = new THREE.Mesh(mergeGeometries(discs), junctionMat);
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
    for (const f of features) {
      const kind = f.tags.leisure || f.tags.amenity || f.tags.landuse;
      let mat: THREE.Material | null = null;
      if (kind === 'pitch') mat = pitchMat;
      else if (kind === 'parking' || kind === 'fuel') mat = concrete;
      const trodden = kind === 'marketplace' || kind === 'retail' || kind === 'brownfield' ? 0.85 : kind === 'farmland' ? 0.45 : 0;
      if (!mat && !trodden) continue;
      const ring = cleanRing(f.pts!);
      if (ring.length < 3) continue;
      if (!mat) { this.wornAreas.push({ ring, wear: trodden }); continue; } // drawn by the ground itself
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
        emissive: 0xffffff, emissiveMap: windowGlowTexture(200 + i, k.startsWith('campus') ? 0.6 : 0.45), emissiveIntensity: 0,
      });
      m.userData.nightGlow = 1.6;
      this.glowMats.push(m);
      wallMats[k] = m;
    });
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
    for (const k of styleKeys) plainMats[k] = new THREE.MeshStandardMaterial({ color: WALL_STYLES[k].brick ? '#93472f' : WALL_STYLES[k].wall, roughness: 0.9 });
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
      const btype = f.tags.building;

      // floors
      let floors = f.tags['building:levels'] ? parseInt(f.tags['building:levels']) : 0;
      if (!floors) {
        if (inCampus && btype !== 'house') floors = area > 1500 ? 4 : area > 500 ? 3 : area > 150 ? 2 : 1;
        else floors = area > 400 ? 2 : r() < 0.25 ? 2 : 1;
      }
      if (info?.floors) floors = info.floors;
      if (btype === 'roof') floors = 1;
      const h = floors * FLOOR_H + (btype === 'roof' ? 1 : 0.4);

      // style
      let style = info?.style;
      if (!style) {
        // the aerial photo's mix: mostly red-brick blocks, then cream/brown, then white/blue
        if (inCampus && btype !== 'house') { const v = hash01(f.id); style = v < 0.55 ? 'brickBlock' : v < 0.8 ? 'campusCream' : 'campusWhite'; }
        else if (btype === 'construction' || info?.role === 'construction') style = 'houseBlock';
        else { const opts = ['housePeach', 'houseBlue', 'houseCream', 'houseBlock', 'houseCream', 'shopYellow']; style = opts[Math.floor(r() * opts.length)]; }
      }
      if (info?.role === 'construction') style = 'houseBlock';

      const isOB = f.tags.source === 'open-buildings';
      // a detected footprint on top of a mapped road is a misdetection or a roadside stall; skip it
      if (isOB && this.grid.get(c[0], c[1]) === 2) continue;
      const b: Building = { source: isOB ? 'ob' : 'osm', id: f.id, pts: ring, center: c, height: h, area, inCampus, name: info?.name, role: info?.role };
      this.buildings.push(b);
      if (info) { this.named.push(b); signs.push({ b }); }

      // occupancy
      const o = obb(ring);
      const rad = Math.hypot(o.w, o.d) / 2 + 2;
      for (let x = c[0] - rad; x <= c[0] + rad; x += 2) for (let z = c[1] - rad; z <= c[1] + rad; z += 2) {
        if (pointInPolygon(x, z, ring)) { this.grid.mark(x, z, 3); this.grid.mark(x + 2, z, 1); this.grid.mark(x - 2, z, 1); this.grid.mark(x, z + 2, 1); this.grid.mark(x, z - 2, 1); }
      }

      const tileKey = `${Math.floor(c[0] / 500)},${Math.floor(c[1] / 500)}`;
      const isCanopy = btype === 'roof';

      // walls
      if (!isCanopy) {
        const wb = get(`w:${style}:${tileKey}`, wallMats[style]);
        let u = 0;
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i], q = ring[(i + 1) % ring.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.05) continue;
          // CCW in x,z with z pointing south => outward normal is (dz, -dx)
          const n = new THREE.Vector3((q[1] - p[1]) / len, 0, -(q[0] - p[0]) / len);
          const A = new THREE.Vector3(p[0], 0, p[1]), B = new THREE.Vector3(q[0], 0, q[1]);
          const Bt = new THREE.Vector3(q[0], h, q[1]), At = new THREE.Vector3(p[0], h, p[1]);
          const u0 = u / 4, u1 = (u + len) / 4, vt = h / FLOOR_H;
          wb.quad(A, B, Bt, At, n, [u0, 0, u1, 0, u1, vt, u0, vt]);
          pushTri(A, B, Bt); pushTri(A, Bt, At);
          u += len;
          // concrete slab edges / sun-shade ledges at each floor on campus blocks
          if (inCampus && floors >= 2) {
            const lb = get(`ledge:${tileKey}`, ledgeMat);
            const o = 0.35, upN = new THREE.Vector3(0, 1, 0), dn = new THREE.Vector3(0, -1, 0);
            for (let fl = 1; fl <= floors; fl++) {
              const y = fl * FLOOR_H - 0.05;
              const P = (q2: V2, off: number, yy: number) => new THREE.Vector3(q2[0] + n.x * off, yy, q2[1] + n.z * off);
              lb.quad(P(p, o, y - 0.18), P(q, o, y - 0.18), P(q, o, y + 0.1), P(p, o, y + 0.1), n, [0, 0, len / 3, 0, len / 3, 0.1, 0, 0.1]);
              lb.quad(P(p, 0, y + 0.1), P(q, 0, y + 0.1), P(q, o, y + 0.1), P(p, o, y + 0.1), upN, [0, 0, len / 3, 0, len / 3, 0.1, 0, 0.1]);
              lb.quad(P(p, 0, y - 0.18), P(q, 0, y - 0.18), P(q, o, y - 0.18), P(p, o, y - 0.18), dn, [0, 0, len / 3, 0, len / 3, 0.1, 0, 0.1]);
            }
          }
        }
      } else {
        // open canopy: pillars at the corners of the OBB
        const pb = get(`w:houseBlock:${tileKey}`, wallMats.houseBlock);
        const ca = Math.cos(o.angle), sa = Math.sin(o.angle);
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const lx = (sx * (o.w / 2 - 0.5)), lz = (sz * (o.d / 2 - 0.5));
          const px = o.cx + lx * ca - lz * sa, pz = o.cz + lx * sa + lz * ca;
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
      const rectangular = area / (o.w * o.d) > 0.82 && ring.length <= 8;
      const pitched = (btype === 'house' || (!inCampus && r() < 0.7) || isCanopy) && rectangular && o.w < 40 && o.d < 40;
      const longSpan = !pitched && inCampus && btype !== 'house' && !isCanopy && rectangular && Math.min(o.w, o.d) < 34 && Math.max(o.w, o.d) < 120 && !!WALL_STYLES[style].roof;
      if (longSpan) {
        this.longSpanRoof(get(`r:ls:${WALL_STYLES[style].roof}:${tileKey}`, roofMat(WALL_STYLES[style].roof!)), get(`clere:${tileKey}`, clereGlass),
          get(`gable:${style}:${tileKey}`, plainMats[style]), o, h, pushTri);
      } else if (!pitched && inCampus && btype !== 'house' && !isCanopy && WALL_STYLES[style].roof && area < 6000) {
        // irregular academic blocks (L, T, Z plans) get hipped metal roofs that follow the footprint
        skeletonRoof(get(`r:ls:${WALL_STYLES[style].roof}:${tileKey}`, roofMat(WALL_STYLES[style].roof!)), ring, h, 0.2, 2.8, pushTri);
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
    pushTri: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void) {
    const ov = 0.7, pitch = 0.2;
    const alongX = o.w >= o.d;
    const Lw = (alongX ? o.w : o.d) / 2, Sw = (alongX ? o.d : o.w) / 2;  // wall half-length / half-span
    const L = Lw + ov, S = Sw + ov;
    const clere = Sw > 6.5 && Lw > 8;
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
    if (!b.name || b.role === 'library') return; // the library carries its own canopy sign
    // Put the sign on the longest wall, just above the top floor
    let best = 0, bi = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const p = b.pts[i], q = b.pts[(i + 1) % b.pts.length];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; bi = i; }
    }
    const p = b.pts[bi], q = b.pts[(bi + 1) % b.pts.length];
    const len = best; const width = Math.min(len * 0.8, 18);
    const tex = signTexture(b.name, '#1f4f9a');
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
      reserve: (x: number, z: number, r: number) => {
        for (let dx = -r; dx <= r; dx += 1.5) for (let dz = -r; dz <= r; dz += 1.5) if (dx * dx + dz * dz <= r * r) this.grid.mark(x + dx, z + dz, 4);
      },
    };
    buildCampusFence(ctx);
    this.gate = buildWestGate(ctx);
    this.eastGate = buildEastGate({ ...ctx, mainGate: this.places.eastGate });
    this.glowMats.push(...this.gate.glowMats, ...this.eastGate.glowMats);
    this.gateLamps = this.gate.lamps.map((l) => new THREE.Vector3(...l).applyMatrix4(this.gate!.root.matrixWorld));
    const lib = this.named.find((b) => b.role === 'library');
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
      }, this.named.filter((b) => b.role && b.inCampus && b.role !== 'library'));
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
    const sot = this.named.find((b) => b.name === 'SCHOOL OF TECHNOLOGY');
    if (sot) buildSchoolOfTech(ctx, sot.pts, sot.center, sot.height);
    if (lib) {
      this.library = buildLibrary(ctx, lib.pts, lib.height);
      this.glowMats.push(...this.library.glowMats);
    }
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
    const shade: THREE.Matrix4[] = [], mast: THREE.Matrix4[] = [], palms: THREE.Matrix4[] = [], shrubs: THREE.Matrix4[] = [], hedges: THREE.Matrix4[] = [];
    const trunkBody = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const tr = (x: number, z: number, s: number, yaw = r() * Math.PI * 2) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
    const trunk = (x: number, z: number, rad: number) => {
      this.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(2, rad).setTranslation(x, 2, z).setCollisionGroups(groups(L.WORLD, ALL)), trunkBody);
      this.grid.mark(x, z, 5);
    };
    const [gx, gz] = this.mainGate;

    // Along campus roads. The drive in from the main gate is formal: clipped hedge behind the pavement,
    // mast trees and palms in step. Other roads get looser shade trees.
    for (const e of this.roads.edges) {
      const a = this.roads.nodes[e.a], b = this.roads.nodes[e.b], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      if (!this.isInCampus(mx, mz)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 6) continue;
      const nx = -dz / len, nz = dx / len, yaw = Math.atan2(-dz, dx), avenue = e.width >= 6 && Math.hypot(mx - gx, mz - gz) < 420;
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
          if (avenue ? k % 3 === 2 : r() < 0.25) { palms.push(tr(x, z, 0.9 + r() * 0.3)); trunk(x, z, 0.25); }
          else if (avenue) { mast.push(tr(x, z, 0.85 + r() * 0.3)); trunk(x, z, 0.25); }
          else { shade.push(tr(x, z, 0.85 + r() * 0.4)); trunk(x, z, 0.35); }
        }
      }
    }
    // Open ground: scattered shade trees and palms standing in clumps of shrubs
    for (let i = 0; i < 9000; i++) {
      const x = (r() * 2 - 1) * (WORLD_HALF.x - 20), z = (r() * 2 - 1) * (WORLD_HALF.z - 20);
      if (this.grid.get(x, z) !== 0) continue;
      const roll = r(), campus = this.isInCampus(x, z);
      if (roll < (campus ? 0.24 : 0.12)) { shade.push(tr(x, z, 0.8 + r() * 0.6)); trunk(x, z, 0.35); }
      else if (roll < 0.3) { palms.push(tr(x, z, 0.8 + r() * 0.45)); trunk(x, z, 0.25); }
      else if (roll < 0.55) { for (let k = 0; k < 3; k++) { const sx = x + (r() - 0.5) * 5, sz = z + (r() - 0.5) * 5; if (this.grid.get(sx, sz) === 0) shrubs.push(tr(sx, sz, 0.8 + r() * 0.9)); } }
    }
    for (const [x, z] of [...(this.library?.palms ?? []), ...(this.gate?.palms ?? [])]) { palms.push(tr(x, z, 1)); trunk(x, z, 0.25); }
    for (const [x, z] of this.gate?.trees ?? []) { shade.push(tr(x, z, 1.1)); trunk(x, z, 0.35); }

    const P = this.profile, tree = { near: P.foliageNear, far: P.foliageFar, shadow: P.foliageShadow }, low = { near: P.groundCover, far: P.groundCover, shadow: 0 };
    const leaf = leafMaterial(this.breeze), bark = barkMaterial(this.breeze);
    plant('shade', shade, this.foliage, leaf, bark, tree); plant('mast', mast, this.foliage, leaf, bark, tree); plant('palm', palms, this.foliage, leaf, bark, tree);
    plant('shrub', shrubs, this.foliage, leaf, bark, low); plant('hedge', hedges, this.foliage, leaf, bark, tree);
    this.foliage.finalize();
    const areas = this.wornAreas.map((a) => ({ ...a, x0: Math.min(...a.ring.map((p) => p[0])), x1: Math.max(...a.ring.map((p) => p[0])), z0: Math.min(...a.ring.map((p) => p[1])), z1: Math.max(...a.ring.map((p) => p[1])) }));
    this.ground.setWear((x, z) => {
      const v = this.grid.get(x, z); if (v === 2 || v === 3 || v === 4) return 1;
      for (const a of areas) if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1 && pointInPolygon(x, z, a.ring)) return a.wear;
      return this.isInCampus(x, z) ? 0 : 0.3;
    });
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
  updateLights(daylight: number, focus: THREE.Vector3, dt = 0, hour = 12) {
    this.library?.update(hour);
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
