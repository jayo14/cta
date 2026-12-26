import * as THREE from 'three';
import type { Surface } from '../vehicles/Tyre';

/** Better surfaces cover worse ones where they overlap, as tarmac laid over a track does. */
const RANK: Surface[] = ['grass', 'earth', 'paving', 'asphalt'];
const KIND: Record<string, Surface> = { asphalt: 'asphalt', laterite: 'earth', pavers: 'paving', paversGrey: 'paving', concrete: 'paving' };
/** Faces higher than this are walls, roofs and steps, not somewhere a wheel rolls. */
const TOP = 0.3;

/** What is underfoot, square metre by square metre, read off the ground the world was laid with. */
export class Surfaces {
  private readonly nx: number; private readonly nz: number; private readonly cells: Uint8Array;
  /** how bare the open ground is, 0 lawn to 1 earth */
  bare: (x: number, z: number) => number = () => 0;

  constructor(private half: { x: number; z: number }) {
    this.nx = Math.ceil(half.x * 2); this.nz = Math.ceil(half.z * 2); this.cells = new Uint8Array(this.nx * this.nz);
  }

  at(x: number, z: number): Surface {
    const i = Math.floor(x + this.half.x), j = Math.floor(z + this.half.z);
    const k = i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 0 : this.cells[j * this.nx + i];
    return k ? RANK[k] : this.bare(x, z) > 0.62 ? 'earth' : 'grass';
  }

  /** Marks every cell whose middle lies under the triangle (world x, z). */
  triangle(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, kind: Surface) {
    const rank = RANK.indexOf(kind), hx = this.half.x, hz = this.half.z;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(area) < 1e-6) return;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) + hx)), i1 = Math.min(this.nx - 1, Math.floor(Math.max(ax, bx, cx) + hx));
    const j0 = Math.max(0, Math.floor(Math.min(az, bz, cz) + hz)), j1 = Math.min(this.nz - 1, Math.floor(Math.max(az, bz, cz) + hz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i + 0.5 - hx, z = j + 0.5 - hz;
      const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area, v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const k = j * this.nx + i; if (this.cells[k] < rank) this.cells[k] = rank;
    }
  }

  /** Finds everything laid flat on the ground in a paving material, however it was built. */
  read(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3();
    root.traverse((o) => {
      const m = o as THREE.Mesh, name = ((m.material as THREE.Material)?.name ?? '').split(':'); if (!m.isMesh || name[0] !== 'surface' || !KIND[name[1]]) return;
      const p = m.geometry.attributes.position, idx = m.geometry.index, count = idx ? idx.count : p.count;
      for (let t = 0; t < count; t += 3) {
        for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(p, idx ? idx.getX(t + c) : t + c).applyMatrix4(m.matrixWorld);
        if (v[0].y > TOP || v[1].y > TOP || v[2].y > TOP) continue;
        n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])); if (Math.abs(n.y) < n.length() * 0.9) continue;
        this.triangle(v[0].x, v[0].z, v[1].x, v[1].z, v[2].x, v[2].z, KIND[name[1]]);
      }
    });
  }
}
