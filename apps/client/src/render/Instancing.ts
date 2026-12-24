import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Many static copies of one prop (parked cars, okada bikes) for one draw per material, whatever the
 * count. The template's meshes are merged by material; `paint` (if given) takes a per-copy colour.
 */
export class InstancedProp {
  readonly root = new THREE.Group();
  readonly meshes: THREE.InstancedMesh[] = [];
  private hidden = new Set<number>();

  /**
   * `collapse`: bake every opaque material except `paint` into vertex colours on one shared material,
   * so a prop built from many small parts still costs only paint + glass + body draws.
   */
  constructor(template: THREE.Object3D, readonly transforms: THREE.Matrix4[], opts: { paint?: THREE.Material; colors?: THREE.ColorRepresentation[]; castShadow?: boolean; collapse?: boolean } = {}) {
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
    template.updateMatrixWorld(true);
    template.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(m.matrixWorld);
      let mat = m.material;
      const std = mat as THREE.MeshStandardMaterial;
      if (opts.collapse && mat !== opts.paint && !mat.transparent && std.color) {
        // emissive lamps keep a hint of their glow colour
        const c = std.color.clone(); if (std.emissive && std.emissiveIntensity > 0) c.lerp(std.emissive, 0.5);
        const n = g.attributes.position.count, a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        mat = shared;
      }
      let list = byMat.get(mat); if (!list) byMat.set(mat, (list = [])); list.push(g);
    });
    for (const [mat, geos] of byMat) {
      const geo = mergeGeometries(geos)!;
      let material = mat;
      if (mat === opts.paint) { material = mat.clone(); (material as THREE.MeshStandardMaterial).color.set(0xffffff); }
      const im = new THREE.InstancedMesh(geo, material, transforms.length);
      transforms.forEach((t, i) => im.setMatrixAt(i, t));
      if (mat === opts.paint && opts.colors) {
        this.paintMesh = im;
        this.colors = transforms.map((_, i) => new THREE.Color(opts.colors![i % opts.colors!.length]));
        const c = new THREE.Color();
        transforms.forEach((_, i) => im.setColorAt(i, c.set(opts.colors![i % opts.colors!.length])));
      }
      im.castShadow = opts.castShadow ?? true; im.receiveShadow = true;
      im.computeBoundingSphere();
      im.userData.noMerge = true;
      this.meshes.push(im); this.root.add(im);
    }
  }

  get count() { return this.transforms.length; }
  isHidden(i: number) { return this.hidden.has(i); }

  /** copies switched off by distance LOD (unlike hidden ones, they come back) */
  private off = new Set<number>();
  private colors?: THREE.Color[];
  private paintMesh?: THREE.InstancedMesh;

  /** Show or hide copy i for distance LOD. Call flush() after a batch of changes. */
  setVisible(i: number, on: boolean) { if (on) this.off.delete(i); else this.off.add(i); this.dirty = true; }
  /** Remove copy i for good (it became a real vehicle, say). */
  hide(i: number) { this.hidden.add(i); this.dirty = true; this.flush(); }
  show(i: number) { this.hidden.delete(i); this.dirty = true; this.flush(); }

  private dirty = false;
  /**
   * Pack the visible copies at the front of the instance buffers and draw only those, so switched-off
   * copies cost nothing (zero-scaled ones would still run the vertex shader).
   */
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    let n = 0;
    for (let i = 0; i < this.transforms.length; i++) {
      if (this.hidden.has(i) || this.off.has(i)) continue;
      for (const m of this.meshes) m.setMatrixAt(n, this.transforms[i]);
      if (this.paintMesh && this.colors) this.paintMesh.setColorAt(n, this.colors[i]);
      n++;
    }
    for (const m of this.meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
  }
}

/** World matrix for a prop standing at (x, z) facing yaw (+Z forward), raised by y. */
export function poseMatrix(x: number, z: number, yaw: number, y = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
}
