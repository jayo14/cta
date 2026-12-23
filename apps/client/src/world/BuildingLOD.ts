import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Distance LOD for the building pass. Buildings are batched per 500 m tile and per material, which is
 * ~20 draws a tile; from a street corner most of the map is in view, so distant tiles cost hundreds of
 * draws for a few pixels each. Beyond `farDist` a tile swaps to one untextured, vertex-coloured mesh
 * (each face tinted by its material's average colour), i.e. one draw.
 */
export class BuildingLOD {
  readonly group = new THREE.Group();
  private tiles = new Map<string, { near: THREE.Mesh[]; far?: THREE.Mesh; box: THREE.Box3; isFar: boolean }>();
  private t = 1;
  private farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  private avg = new Map<string, THREE.Color>();

  constructor(public farDist: number) { this.group.name = 'building-far'; }

  add(tile: string, mesh: THREE.Mesh) {
    let t = this.tiles.get(tile);
    if (!t) { t = { near: [], box: new THREE.Box3(), isFar: false }; this.tiles.set(tile, t); }
    t.near.push(mesh);
    mesh.geometry.computeBoundingBox();
    t.box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
  }

  /** Average colour of a material as seen from far away: texture mean × colour. */
  colorOf(mat: THREE.Material) {
    const m = mat as THREE.MeshStandardMaterial;
    const key = `${m.map?.uuid ?? ''}|${m.color?.getHexString() ?? 'fff'}`;
    let c = this.avg.get(key);
    if (c) return c;
    c = (m.color ?? new THREE.Color(1, 1, 1)).clone();
    const img = m.map?.image as CanvasImageSource & { width: number; height: number } | undefined;
    if (img && img.width && typeof document !== 'undefined') {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8;
      const g = cv.getContext('2d');
      if (g) {
        g.drawImage(img, 0, 0, 8, 8);
        const d = g.getImageData(0, 0, 8, 8).data;
        let r = 0, gg = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4;
        // canvas pixels are sRGB; the vertex colour is linear
        c.multiply(new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace));
      }
    }
    this.avg.set(key, c);
    return c;
  }

  finalize() {
    for (const t of this.tiles.values()) {
      const geos: THREE.BufferGeometry[] = [];
      for (const m of t.near) {
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        if (!g.attributes.normal) g.computeVertexNormals();
        g = g.applyMatrix4(m.matrixWorld);
        const c = this.colorOf(m.material as THREE.Material), n = g.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geos.push(g);
      }
      const merged = geos.length ? mergeGeometries(geos, false) : null;
      if (!merged) continue;
      t.far = new THREE.Mesh(merged, this.farMat);
      t.far.visible = false;
      t.far.receiveShadow = true;
      this.group.add(t.far);
    }
  }

  get tileCount() { return this.tiles.size; }

  update(dt: number, cam: THREE.Vector3, force = false) {
    this.t += dt;
    if (!force && this.t < 0.25) return;
    this.t = 0;
    for (const t of this.tiles.values()) {
      if (!t.far) continue;
      const far = t.box.distanceToPoint(cam) > this.farDist;
      if (far === t.isFar && !force) continue;
      t.isFar = far;
      t.far.visible = far;
      for (const m of t.near) m.visible = !far;
    }
  }
}
