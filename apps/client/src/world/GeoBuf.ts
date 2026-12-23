import * as THREE from 'three';

const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
/** True when triangle a,b,c (counter-clockwise = front in three.js) faces the same way as n. */
function faces(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3) {
  _e1.subVectors(b, a); _e2.subVectors(c, a);
  return _e1.cross(_e2).dot(n) >= 0;
}

/** Unit normal of a quad from its diagonals, so it still holds when two neighbouring corners coincide (a gable's end piece). */
export function quadNormal(q: THREE.Vector3[]) {
  return new THREE.Vector3().subVectors(q[2], q[0]).cross(new THREE.Vector3().subVectors(q[3], q[1])).normalize();
}
/** A face without area has no normal. Lit, it gives NaN pixels, and bloom spreads one of those over the whole frame. */
const flat = (n: THREE.Vector3) => !(n.lengthSq() > 1e-6);

export class GeoBuf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = [];
  /** Winding is fixed up to face along n, so callers only have to get the normal right. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, uv: number[]) {
    if (flat(n)) return;
    const base = this.pos.length / 3;
    for (const p of [a, b, c, d]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); }
    this.uv.push(...uv);
    if (faces(a, b, c, n)) this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3, uvs: number[]) {
    if (flat(n)) return;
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

