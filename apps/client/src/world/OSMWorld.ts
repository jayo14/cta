import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Physics, RAPIER, L, groups, ALL } from '../physics/Physics';
import { loadGLTF, loadJSON } from '../core/Assets';
import { pointInPolygon, rng } from '../core/math';
import {
  WALL_STYLES, asphaltTexture, concreteTexture, groundTexture, roadTexture, signTexture, wallTexture, zincTexture,
} from './Textures';
import { RoadGraph } from './RoadGraph';

type V2 = [number, number];
interface Feature { id: number; t: string; tags: Record<string, string>; pts?: V2[]; p?: V2 }
interface OSMData { features: Feature[]; origin: { lat: number; lon: number } }
interface PlaceInfo { name: string; role: string; floors?: number; style?: string }
interface Places { buildings: Record<string, PlaceInfo>; spawn: { near: string }; mainGate: V2 }

export interface Building {
  id: number; pts: V2[]; center: V2; height: number; area: number; inCampus: boolean;
  name?: string; role?: string;
}

/** Half-extent of the playable world, in metres (x, z). Matches the fetched OSM bbox. */
export const WORLD_HALF = { x: 1450, z: 1200 };

const ROAD_WIDTH: Record<string, number> = {
  trunk: 11, primary: 10, primary_link: 6, secondary: 8, tertiary: 7, unclassified: 6, residential: 6,
  service: 4.5, track: 3.5, path: 1.8, footway: 1.8,
};

const FLOOR_H = 3.3;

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
const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
/** True when triangle a,b,c (counter-clockwise = front in three.js) faces the same way as n. */
function faces(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3) {
  _e1.subVectors(b, a); _e2.subVectors(c, a);
  return _e1.cross(_e2).dot(n) >= 0;
}

class GeoBuf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = [];
  /** Winding is fixed up to face along n, so callers only have to get the normal right. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, uv: number[]) {
    const base = this.pos.length / 3;
    for (const p of [a, b, c, d]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); }
    this.uv.push(...uv);
    if (faces(a, b, c, n)) this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3, uvs: number[]) {
    const base = this.pos.length / 3;
    for (const p of [a, b, c]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); }
    this.uv.push(...uvs);
    if (faces(a, b, c, n)) this.idx.push(base, base + 1, base + 2);
    else this.idx.push(base, base + 2, base + 1);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.idx.length === 0; }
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
  roads = new RoadGraph();
  grid = new Grid(3);
  spawn = new THREE.Vector3();
  places!: Places;
  streetLamps: THREE.Vector3[] = [];
  private lampMat!: THREE.MeshStandardMaterial;
  private lampLights: THREE.PointLight[] = [];
  /** Named, role-tagged buildings (gameplay uses these). */
  named: Building[] = [];

  constructor(private physics: Physics, private scene: THREE.Scene) {
    scene.add(this.group);
  }

  async load(onProgress: (t: string) => void) {
    onProgress('Downloading LASUSTECH map…');
    const [data, places] = await Promise.all([
      loadJSON<OSMData>('/data/campus-osm.json'),
      loadJSON<Places>('/data/campus-places.json'),
    ]);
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
    onProgress('Planting trees…'); await this.buildVegetation();
    onProgress('Street lights…'); await this.buildStreetLights();
    this.pickSpawn();
  }

  isInCampus(x: number, z: number) { return this.campus.length > 0 && pointInPolygon(x, z, this.campus); }

  // ---------------------------------------------------------------- ground
  private buildGround() {
    const tex = groundTexture();
    tex.repeat.set((WORLD_HALF.x * 2) / 45, (WORLD_HALF.z * 2) / 45);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
    const geo = new THREE.PlaneGeometry(WORLD_HALF.x * 2 + 2000, WORLD_HALF.z * 2 + 2000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    tex.repeat.set((WORLD_HALF.x * 2 + 2000) / 45, (WORLD_HALF.z * 2 + 2000) / 45);
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.group.add(ground);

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
    const tex = roadTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0x9b6b47, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      map: groundTexture(),
    });
    const junctionMat = new THREE.MeshStandardMaterial({
      map: asphaltTexture(), color: 0xd8d4cf, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    (junctionMat.map as THREE.Texture).repeat.set(1 / 8, 1 / 8);

    const asphalt = new GeoBuf(), dirt = new GeoBuf();
    const nodeUse = new Map<string, { p: V2; w: number; n: number }>();
    const key = (p: V2) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
    const up = new THREE.Vector3(0, 1, 0);

    for (const f of features) {
      const hw = f.tags.highway;
      if (!hw || hw === 'construction' || hw === 'proposed') continue;
      const width = ROAD_WIDTH[hw] ?? 5;
      const unpaved = hw === 'track' || hw === 'path' || hw === 'footway' || f.tags.surface === 'unpaved' || f.tags.surface === 'dirt';
      for (const line of this.clipPolyline(f.pts!)) {
        // graph (vehicles don't use footpaths)
        if (hw !== 'path' && hw !== 'footway') this.roads.addPolyline(line, width, hw, f.tags.oneway === 'yes');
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
          const v0 = vAcc / 10, v1 = (vAcc + len) / 10;
          buf.quad(A2, B2, B1, A1, up, [1, v0, 1, v1, 0, v1, 0, v0]);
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
    (concrete.map as THREE.Texture).repeat.set(1 / 6, 1 / 6);
    const laterite = new THREE.MeshStandardMaterial({ color: 0xa8714a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    const farm = new THREE.MeshStandardMaterial({ color: 0x5c6e2a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    for (const f of features) {
      const kind = f.tags.leisure || f.tags.amenity || f.tags.landuse;
      let mat: THREE.Material | null = null;
      if (kind === 'pitch') mat = pitchMat;
      else if (kind === 'parking' || kind === 'fuel') mat = concrete;
      else if (kind === 'marketplace' || kind === 'retail' || kind === 'brownfield') mat = laterite;
      else if (kind === 'farmland') mat = farm;
      if (!mat) continue;
      const ring = cleanRing(f.pts!);
      if (ring.length < 3) continue;
      const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2); g.translate(0, 0.012, 0);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m);
      if (kind === 'pitch') this.addGoalposts(ring);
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
      wallMats[k] = new THREE.MeshStandardMaterial({ map: wallTexture(WALL_STYLES[k], 100 + i), roughness: 0.88 });
    });
    const roofFlat = new THREE.MeshStandardMaterial({ map: concreteTexture('#9a958c'), roughness: 0.95 });
    (roofFlat.map as THREE.Texture).repeat.set(1 / 5, 1 / 5);
    const zincMats = [0.2, 0.6, 1].map((rust, i) => new THREE.MeshStandardMaterial({ map: zincTexture(rust, 300 + i), roughness: 0.55, metalness: 0.45 }));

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
        if (inCampus && btype !== 'house') floors = area > 1500 ? 3 : area > 500 ? 2 : 1;
        else floors = area > 400 ? 2 : r() < 0.25 ? 2 : 1;
      }
      if (info?.floors) floors = info.floors;
      if (btype === 'roof') floors = 1;
      const h = floors * FLOOR_H + (btype === 'roof' ? 1 : 0.4);

      // style
      let style = info?.style;
      if (!style) {
        if (inCampus && btype !== 'house') style = r() < 0.55 ? 'campusCream' : 'campusWhite';
        else if (btype === 'construction' || info?.role === 'construction') style = 'houseBlock';
        else { const opts = ['housePeach', 'houseBlue', 'houseCream', 'houseBlock', 'houseCream', 'shopYellow']; style = opts[Math.floor(r() * opts.length)]; }
      }
      if (info?.role === 'construction') style = 'houseBlock';

      const b: Building = { id: f.id, pts: ring, center: c, height: h, area, inCampus, name: info?.name, role: info?.role };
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
      if (pitched) {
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

    for (const [, { buf, mat }] of bufs) {
      const m = new THREE.Mesh(buf.build(), mat);
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
    }

    // One static trimesh collider for every wall and roof (exact shapes, cheap for Rapier's BVH).
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(colliderVerts), new Uint32Array(colliderIdx))
        .setFriction(0.6).setCollisionGroups(groups(L.WORLD, ALL)),
      body,
    );

    for (const { b } of signs) this.addSign(b);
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
    if (!b.name) return;
    // Put the sign on the longest wall, just above the top floor
    let best = 0, bi = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const p = b.pts[i], q = b.pts[(i + 1) % b.pts.length];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; bi = i; }
    }
    const p = b.pts[bi], q = b.pts[(bi + 1) % b.pts.length];
    const len = best; const width = Math.min(len * 0.8, 18);
    const tex = signTexture(b.name);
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
    if (this.campus.length < 3) return;
    const mat = new THREE.MeshStandardMaterial({ map: concreteTexture('#d9d2c3'), roughness: 0.9 });
    (mat.map as THREE.Texture).repeat.set(0.25, 0.25);
    const buf = new GeoBuf();
    const H = 2.4, T = 0.25;
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const nearGate = (x: number, z: number) => this.gates.some((g) => Math.hypot(g[0] - x, g[1] - z) < 7);
    const ring = this.campus;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.5) continue;
      const dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len;
      // split into 4m panels so gates (and road crossings) get openings
      const n = Math.ceil(len / 4);
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * len, t1 = ((k + 1) / n) * len;
        const ax = p[0] + dx * t0, az = p[1] + dz * t0, bx = p[0] + dx * t1, bz = p[1] + dz * t1;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (nearGate(mx, mz) || this.grid.get(mx, mz) === 2) continue; // leave openings at gates and roads
        const nrm = new THREE.Vector3(dz, 0, -dx);
        for (const side of [1, -1]) {
          const off = (T / 2) * side;
          const A = new THREE.Vector3(ax + nrm.x * off, 0, az + nrm.z * off), B = new THREE.Vector3(bx + nrm.x * off, 0, bz + nrm.z * off);
          const nn = nrm.clone().multiplyScalar(side);
          if (side === 1) buf.quad(A, B, new THREE.Vector3(B.x, H, B.z), new THREE.Vector3(A.x, H, A.z), nn, [t0 / 4, 0, t1 / 4, 0, t1 / 4, H / 4, t0 / 4, H / 4]);
          else buf.quad(B, A, new THREE.Vector3(A.x, H, A.z), new THREE.Vector3(B.x, H, B.z), nn, [t1 / 4, 0, t0 / 4, 0, t0 / 4, H / 4, t1 / 4, H / 4]);
        }
        // coping on top
        const up = new THREE.Vector3(0, 1, 0);
        const o1 = (T / 2 + 0.05);
        buf.quad(new THREE.Vector3(ax - nrm.x * o1, H, az - nrm.z * o1), new THREE.Vector3(bx - nrm.x * o1, H, bz - nrm.z * o1),
          new THREE.Vector3(bx + nrm.x * o1, H, bz + nrm.z * o1), new THREE.Vector3(ax + nrm.x * o1, H, az + nrm.z * o1), up, [0, 0, 1, 0, 1, 0.1, 0, 0.1]);
        const ang = Math.atan2(dz, dx);
        this.physics.world.createCollider(
          RAPIER.ColliderDesc.cuboid((t1 - t0) / 2, H / 2, T / 2).setTranslation(mx, H / 2, mz)
            .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang))
            .setCollisionGroups(groups(L.WORLD, ALL)),
          body,
        );
      }
    }
    const m = new THREE.Mesh(buf.build(), mat); m.castShadow = true; m.receiveShadow = true; this.group.add(m);

    // Main gate arch
    const [gx, gz] = this.mainGate;
    const arch = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3f, roughness: 0.7 });
    const pg = new THREE.BoxGeometry(1.2, 6, 1.2);
    const p1 = new THREE.Mesh(pg, pillarMat); p1.position.set(-7, 3, 0);
    const p2 = new THREE.Mesh(pg, pillarMat); p2.position.set(7, 3, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.6, 1.0), pillarMat); beam.position.set(0, 6.4, 0);
    const tex = signTexture('LAGOS STATE UNIVERSITY OF SCIENCE & TECHNOLOGY', '#1d5e33');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 1.4), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 }));
    sign.position.set(0, 6.4, 0.51);
    const sign2 = sign.clone(); sign2.position.z = -0.51; sign2.rotation.y = Math.PI;
    arch.add(p1, p2, beam, sign, sign2);
    arch.traverse((c) => { c.castShadow = true; c.receiveShadow = true; });
    // orient the arch across the road nearest the gate
    const near = this.roads.nearestPoint(gx, gz);
    if (near) arch.rotation.y = -Math.atan2(near.dir[1], near.dir[0]);
    arch.position.set(near ? near.p[0] : gx, 0, near ? near.p[1] : gz);
    this.group.add(arch);
    for (const px of [-7, 7]) {
      const wp = new THREE.Vector3(px, 3, 0).applyEuler(arch.rotation).add(arch.position);
      this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.6, 3, 0.6).setTranslation(wp.x, 3, wp.z).setCollisionGroups(groups(L.WORLD, ALL)), body);
    }
  }

  // ---------------------------------------------------------------- vegetation
  private async instancedModel(url: string, transforms: THREE.Matrix4[], targetHeight: number, cast = true) {
    const gltf = await loadGLTF(url);
    if (!gltf || !transforms.length) return;
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const s = targetHeight / Math.max(box.max.y - box.min.y, 1e-3);
    const norm = new THREE.Matrix4().makeScale(s, s, s).premultiply(new THREE.Matrix4().makeTranslation(0, -box.min.y * s, 0));
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, transforms.length);
      const local = new THREE.Matrix4().multiplyMatrices(norm, mesh.matrixWorld);
      const m = new THREE.Matrix4();
      transforms.forEach((t, i) => inst.setMatrixAt(i, m.multiplyMatrices(t, local)));
      inst.castShadow = cast; inst.receiveShadow = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = false;
      this.group.add(inst);
    });
  }

  private async buildVegetation() {
    const r = rng(777);
    const palms: THREE.Matrix4[] = [], trees: THREE.Matrix4[][] = [[], [], []], bushes: THREE.Matrix4[] = [];
    const trunkBody = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const tr = (x: number, z: number, s: number) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2), new THREE.Vector3(s, s, s));
    const addTrunk = (x: number, z: number, rad: number) =>
      this.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(2, rad).setTranslation(x, 2, z).setCollisionGroups(groups(L.WORLD, ALL)), trunkBody);

    // Palms lining campus roads
    for (const e of this.roads.edges) {
      const a = this.roads.nodes[e.a], b = this.roads.nodes[e.b];
      const mid: V2 = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      if (!this.isInCampus(mid[0], mid[1])) continue;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 8) continue;
      const nx = -dz / len, nz = dx / len;
      for (let t = 6; t < len - 4; t += 16 + r() * 6) {
        for (const side of [1, -1]) {
          if (r() < 0.35) continue;
          const off = e.width / 2 + 3.2;
          const x = a.x + (dx * t) / len + nx * off * side, z = a.z + (dz * t) / len + nz * off * side;
          if (this.grid.get(x, z) !== 0) continue;
          palms.push(tr(x, z, 0.85 + r() * 0.35)); addTrunk(x, z, 0.25); this.grid.mark(x, z, 4);
        }
      }
    }
    // Scattered shade trees & bushes in open ground
    for (let i = 0; i < 9000; i++) {
      const x = (r() * 2 - 1) * (WORLD_HALF.x - 20), z = (r() * 2 - 1) * (WORLD_HALF.z - 20);
      if (this.grid.get(x, z) !== 0) continue;
      const campus = this.isInCampus(x, z);
      const roll = r();
      if (roll < (campus ? 0.16 : 0.1)) { const k = Math.floor(r() * 3); trees[k].push(tr(x, z, 0.8 + r() * 0.6)); addTrunk(x, z, 0.35); this.grid.mark(x, z, 4); }
      else if (roll < 0.22) { palms.push(tr(x, z, 0.8 + r() * 0.4)); addTrunk(x, z, 0.25); this.grid.mark(x, z, 4); }
      else if (roll < 0.5) bushes.push(tr(x, z, 0.6 + r() * 0.8));
    }
    await Promise.all([
      this.instancedModel('/assets/nature/PalmTree_1.glb', palms.filter((_, i) => i % 2 === 0), 9),
      this.instancedModel('/assets/nature/PalmTree_3.glb', palms.filter((_, i) => i % 2 === 1), 8),
      this.instancedModel('/assets/nature/CommonTree_1.glb', trees[0], 9),
      this.instancedModel('/assets/nature/CommonTree_2.glb', trees[1], 8),
      this.instancedModel('/assets/nature/CommonTree_3.glb', trees[2], 10),
      this.instancedModel('/assets/nature/Bush_1.glb', bushes, 1.2, false),
    ]);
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
      const l = new THREE.PointLight(0xffc27a, 0, 28, 1.6);
      this.lampLights.push(l); this.scene.add(l);
    }
  }

  /** Light up lamps at night; real point lights follow the nearest lamps to the camera. */
  updateLights(daylight: number, focus: THREE.Vector3) {
    const night = 1 - Math.min(1, daylight * 2.5);
    if (this.lampMat) this.lampMat.emissiveIntensity = night * 6;
    if (night <= 0.01) { for (const l of this.lampLights) l.intensity = 0; return; }
    const near = this.streetLamps
      .map((p) => ({ p, d: p.distanceToSquared(focus) }))
      .sort((a, b) => a.d - b.d).slice(0, this.lampLights.length);
    this.lampLights.forEach((l, i) => {
      const n = near[i]; if (!n) { l.intensity = 0; return; }
      l.position.copy(n.p).y -= 0.3; l.intensity = night * 40;
    });
  }

  private pickSpawn() {
    const near = this.places.spawn?.near;
    const b = this.buildings.find((x) => String(x.id) === near) ?? this.named[0];
    if (b) {
      const rp = this.roads.nearestPoint(b.center[0], b.center[1]);
      const p = rp ? rp.p : b.center;
      // step off the road toward the building
      const dx = b.center[0] - p[0], dz = b.center[1] - p[1], d = Math.hypot(dx, dz) || 1;
      const off = rp ? rp.width / 2 + 2 : 0;
      this.spawn.set(p[0] + (dx / d) * off, 1, p[1] + (dz / d) * off);
    }
  }
}
