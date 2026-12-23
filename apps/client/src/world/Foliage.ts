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
export interface FoliageRanges { near: number; far: number; shadow: number }

export class Foliage {
  readonly group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private layers: { cells: Cell[]; ranges: FoliageRanges; cast: boolean }[] = [];
  private t = 0;
  /** far proxies of every plant kind, baked per cell into one vertex-coloured mesh (one draw per cell) */
  private farBake = new Map<string, THREE.BufferGeometry[]>();
  private farCells: { center: THREE.Vector3; radius: number; mesh: THREE.Mesh; near: number; far: number }[] = [];
  private farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  private farRanges: FoliageRanges | null = null;
  stats = { cellsNear: 0, cellsFar: 0 };

  constructor() { this.group.name = 'foliage'; }

  /**
   * Add a kind of plant: `parts` are its meshes in model space (normalised already), `proxy` an optional
   * low-poly stand-in (same space) used between ranges.near and ranges.far.
   */
  add(parts: { geo: THREE.BufferGeometry; mat: THREE.Material; cast?: boolean }[], proxy: { geo: THREE.BufferGeometry; mat: THREE.Material }[] | null,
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
      for (const part of parts) cell.near.push(make(part.geo, part.mat, cast && part.cast !== false));
      if (proxy) {
        let bake = this.farBake.get(k); if (!bake) { bake = []; this.farBake.set(k, bake); }
        for (const part of proxy) {
          const col = ((part.mat as THREE.MeshStandardMaterial).color ?? new THREE.Color(0x3a5a2a));
          const base = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
          for (const name of Object.keys(base.attributes)) if (name !== 'position' && name !== 'normal') base.deleteAttribute(name);
          const n = base.attributes.position.count, cols = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) { cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b; }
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
    this.layers.push({ cells: layerCells, ranges, cast });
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
    for (const [, geos] of this.farBake) {
      const geo = mergeGeometries(geos, false); if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.farMat);
      mesh.receiveShadow = true; mesh.castShadow = false; mesh.visible = false;
      this.group.add(mesh);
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
        for (const m of c.near) { m.visible = near; m.castShadow = shadow && m.userData.cast; }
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

/**
 * Build a low-poly stand-in for a plant model: one 20-triangle ellipsoid per mesh part, fitted to the
 * part's bounds and given a flat material in the part's colour. Reads well beyond ~150 m.
 */
export function proxyFor(parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]) {
  const out: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  for (const p of parts) {
    p.geo.computeBoundingBox();
    const b = p.geo.boundingBox!, size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const src = p.mat as THREE.MeshStandardMaterial;
    // wood (brown: red channel above green) becomes a slim trunk even when its bounds include branches
    const woody = !!src.color && src.color.r > src.color.g * 1.05 && !src.map;
    const trunk = woody || size.y > 2.5 * Math.max(size.x, size.z);
    let g: THREE.BufferGeometry;
    if (trunk) {
      const rad = Math.min(0.35, Math.min(size.x, size.z) * 0.2) + 0.08, tall = woody ? size.y * 0.65 : size.y;
      g = new THREE.CylinderGeometry(rad * 0.8, rad, tall, 5, 1, true);
      g.translate(c.x, b.min.y + tall / 2, c.z);
    } else {
      g = new THREE.IcosahedronGeometry(0.5, 0);
      g.scale(size.x * 0.95, size.y * 0.9, size.z * 0.95);
      g.translate(c.x, c.y, c.z);
    }
    const colour = src.color ? src.color.clone() : new THREE.Color(0x3a5a2a);
    if (src.map) colour.multiplyScalar(0.55); // textured leaf cards average darker than their tint
    out.push({ geo: g, mat: new THREE.MeshStandardMaterial({ color: colour, roughness: 1, flatShading: true }) });
  }
  return out;
}
