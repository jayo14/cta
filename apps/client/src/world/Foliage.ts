import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Chunked, distance-LODed instancing for vegetation.
 *
 * A single InstancedMesh spanning the whole 4 km map can't be frustum-culled and pushes every tree
 * through both the main and the shadow pass (the first benchmark measured ~8M triangles per frame on Low).
 * Here instances are bucketed into square cells; each cell is its own InstancedMesh with a tight
 * bounding sphere, so three's frustum culling works per cell, and update() switches each cell between
 * full detail, a low-poly proxy and hidden by distance, and only lets near cells cast shadows.
 */
export const CELL = 160;

interface Cell { center: THREE.Vector3; radius: number; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] }
/** Within this share of the near distance plants show every leaf card; from there on the lighter version, if they have one. */
const FULL = 0.24;
export interface FoliageRanges { near: number; far: number; shadow: number }

export class Foliage {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private layers: { cells: Cell[]; ranges: FoliageRanges; cast: boolean; proxied: boolean }[] = [];
  private t = 0;
  /** far proxies of every plant kind, baked per cell into one vertex-coloured mesh (one draw per cell) */
  private farBake = new Map<string, THREE.BufferGeometry[]>();
  private farCells: { center: THREE.Vector3; radius: number; mesh: THREE.Mesh; near: number; far: number }[] = [];
  private farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  private farRanges: FoliageRanges | null = null;
  stats = { cellsNear: 0, cellsFar: 0 };

  constructor() { this.group.name = 'foliage'; }

  /**
   * Add a kind of plant: `parts` are its meshes in model space (normalised already), `proxy` an optional
   * low-poly stand-in (same space) used between ranges.near and ranges.far.
   */
  add(parts: { geo: THREE.BufferGeometry; mat: THREE.Material; cast?: boolean; /** the same with fewer cards, for the middle distance */ lite?: THREE.BufferGeometry }[], proxy: { geo: THREE.BufferGeometry; mat: THREE.Material }[] | null,
    transforms: THREE.Matrix4[], ranges: FoliageRanges, cast = true) {
    const buckets = new Map<string, THREE.Matrix4[]>();
    const p = new THREE.Vector3();
    for (const t of transforms) {
      p.setFromMatrixPosition(t);
      const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
      let b = buckets.get(k); if (!b) { b = []; buckets.set(k, b); } b.push(t);
    }
    const layerCells: Cell[] = [];
    for (const [k, list] of buckets) {
      const make = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) => {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        im.userData.cast = shadow;
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = shadow; im.receiveShadow = true;
        im.computeBoundingSphere();
        im.frustumCulled = true;
        im.visible = false;
        this.group.add(im);
        return im;
      };
      const cell: Cell = { center: new THREE.Vector3(), radius: 0, near: [], far: [] };
      for (const part of parts) { const m = make(part.geo, part.mat, cast && part.cast !== false); m.userData.band = part.lite ? 'full' : ''; cell.near.push(m); if (part.lite) { const l = make(part.lite, part.mat, cast && part.cast !== false); l.userData.band = 'lite'; cell.near.push(l); } }
      if (proxy) {
        let bake = this.farBake.get(k); if (!bake) { bake = []; this.farBake.set(k, bake); }
        for (const part of proxy) {
          const col = ((part.mat as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x3a5a2a));
          const base = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
          for (const name of Object.keys(base.attributes)) if (!['position', 'normal', 'color'].includes(name)) base.deleteAttribute(name);
          const n = base.attributes.position.count, cols = new Float32Array(n * 3);
          const own = base.getAttribute('color');
          for (let i = 0; i < n; i++) { cols[i * 3] = col.r * (own ? own.getX(i) : 1); cols[i * 3 + 1] = col.g * (own ? own.getY(i) : 1); cols[i * 3 + 2] = col.b * (own ? own.getZ(i) : 1); }
          base.setAttribute('color', new THREE.BufferAttribute(cols, 3));
          for (const t of list) bake.push(base.clone().applyMatrix4(t));
        }
        this.farRanges = ranges;
      }
      const s = cell.near[0].boundingSphere!;
      cell.center.copy(s.center); cell.radius = s.radius;
      layerCells.push(cell);
      this.cells.set(`${this.layers.length}:${k}`, cell);
    }
    this.layers.push({ cells: layerCells, ranges, cast, proxied: !!proxy });
  }

  /**
   * Change draw distances after load (graphics settings). Layers added with near === far and no shadow
   * are ground cover; the rest are trees.
   */
  setRanges(trees: FoliageRanges, groundCover: number) {
    for (const L of this.layers) {
      const ground = L.ranges.near === L.ranges.far && L.ranges.shadow === 0;
      L.ranges = ground ? { near: groundCover, far: groundCover, shadow: 0 } : { ...trees };
    }
    for (const c of this.farCells) { c.near = trees.near; c.far = trees.far; }
    this.t = 0;
  }

  /** Build the baked far meshes; call once after every add(). */
  finalize() {
    const R = this.farRanges; if (!R) return;
    for (const [key, geos] of this.farBake) {
      const geo = mergeGeometries(geos, false); if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.farMat);
      mesh.receiveShadow = true; mesh.castShadow = false; mesh.visible = false;
      this.group.add(mesh);
      // the plants themselves go by the same measure as the mesh that stands in for them, or there are distances at which neither is drawn
      this.layers.forEach((L, i) => { const c = this.cells.get(`${i}:${key}`); if (c && L.proxied) { c.center.copy(geo.boundingSphere!.center); c.radius = geo.boundingSphere!.radius; } });
      this.farCells.push({ center: geo.boundingSphere!.center.clone(), radius: geo.boundingSphere!.radius, mesh, near: R.near, far: R.far });
    }
    this.farBake.clear();
  }

  /** Re-evaluate LOD per cell; cheap enough to run a few times a second. */
  update(dt: number, cam: THREE.Vector3, force = false) {
    this.t -= dt;
    if (this.t > 0 && !force) return;
    this.t = 0.2;
    let n = 0, f = 0;
    for (const L of this.layers) {
      for (const c of L.cells) {
        const d = Math.max(0, Math.hypot(c.center.x - cam.x, c.center.z - cam.z) - c.radius);
        const near = d < L.ranges.near, far = !near && d < L.ranges.far;
        const shadow = L.cast && d < L.ranges.shadow;
        const band = d < L.ranges.near * FULL ? 'full' : 'lite'; for (const m of c.near) { m.visible = near && (!m.userData.band || m.userData.band === band); m.castShadow = shadow && m.userData.cast; }
        for (const m of c.far) m.visible = far;
        if (near) n++;
      }
    }
    for (const c of this.farCells) {
      const d = Math.max(0, Math.hypot(c.center.x - cam.x, c.center.z - cam.z) - c.radius);
      c.mesh.visible = d >= c.near && d < c.far;
      if (c.mesh.visible) f++;
    }
    this.stats.cellsNear = n; this.stats.cellsFar = f;
  }
}
