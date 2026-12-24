import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * A strap that lies on the shirt: the outline of the body where a plane cuts it, offset outwards and bound to
 * the same bones as the cloth beneath, so it follows every pose. `keep` picks the part of the loop to draw.
 */
export function strap(cloth: THREE.SkinnedMesh, through: THREE.Vector3, normal: THREE.Vector3, width: number, mat: THREE.Material, keep: (p: THREE.Vector3) => boolean = () => true) {
  const pos = cloth.geometry.attributes.position, si = cloth.geometry.attributes.skinIndex, sw = cloth.geometry.attributes.skinWeight;
  const armBones = new Set(cloth.skeleton.bones.map((b, i) => (/upperarm|forearm|hand/.test(b.name) ? i : -1)));
  const N = 48, n = normal.clone().normalize(), z = new THREE.Vector3(0, 0, 1), u = new THREE.Vector3().crossVectors(n, z).normalize(), v = new THREE.Vector3().crossVectors(u, n);
  const near: { p: THREE.Vector3; i: number }[] = [], p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); if (Math.abs(p.clone().sub(through).dot(n)) > 0.05) continue;
    let arm = 0; for (let k = 0; k < 4; k++) if (armBones.has(si.getComponent(i, k))) arm += sw.getComponent(i, k);
    if (arm < 0.35) near.push({ p: p.clone(), i });
  }
  if (near.length < 40) return null;
  // the furthest cloth in each direction round the middle of the slice, for the strap's two edges and centre
  const mid = near.reduce((a, b) => a.add(b.p), new THREE.Vector3()).divideScalar(near.length), rows = [-1, 0, 1].map((s) => {
    const r = new Float32Array(N);
    for (const { p: q } of near) {
      const d = q.clone().sub(mid); if (Math.abs(q.clone().sub(through).dot(n) - s * width * 0.5) > 0.014) continue;
      const x = d.dot(u), y = d.dot(v), a = Math.floor(((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * N), l = Math.hypot(x, y); if (l > r[a]) r[a] = l;
    }
    for (let k = 0; k < N; k++) if (!r[k]) { let a = 1, b = 1; while (!r[(k - a + N) % N] && a < N) a++; while (!r[(k + b) % N] && b < N) b++; r[k] = -(r[(k - a + N) % N] * b + r[(k + b) % N] * a) / (a + b); }
    const f = r.map(Math.abs); for (let it = 0; it < 8; it++) { const c = f.slice(); for (let k = 0; k < N; k++) f[k] = Math.max(c[k] * 0.999, (c[(k + N - 1) % N] + 2 * c[k] + c[(k + 1) % N]) / 4); }
    return f;
  });
  const P: number[] = [], S: number[] = [], W: number[] = [], I: number[] = [], on: boolean[] = [];
  const rings: Map<number, number>[] = [];
  const base = through.clone().sub(mid).dot(n);
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) / N) * Math.PI * 2, r = Math.max(rows[0][k], rows[1][k], rows[2][k]), centre = mid.clone().addScaledVector(n, base).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
    on.push(keep(centre));
    let best = near[0], bd = Infinity; for (const q of near) { const d = q.p.distanceToSquared(centre); if (d < bd) { bd = d; best = q; } }
    for (const [s, lift] of [[-1, 0.002], [-0.8, 0.009], [0.8, 0.009], [1, 0.002]] as const) {
      const rr = r + lift, q = mid.clone().addScaledVector(n, base + s * width * 0.5).addScaledVector(u, Math.cos(a) * rr).addScaledVector(v, Math.sin(a) * rr);
      P.push(q.x, q.y, q.z);
    }
    const w = new Map<number, number>(); for (let j = 0; j < 4; j++) { const b = si.getComponent(best.i, j); w.set(b, (w.get(b) ?? 0) + sw.getComponent(best.i, j)); }
    rings.push(w);
  }
  // one weighting per ring, averaged with its neighbours: a strap bends in a curve, it does not crease like the cloth
  for (let k = 0; k < N; k++) {
    const sum = new Map<number, number>();
    for (let o = -4; o <= 4; o++) for (const [b, w] of rings[(k + o + N) % N]) sum.set(b, (sum.get(b) ?? 0) + w * (5 - Math.abs(o)));
    const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4), t = top.reduce((x, y) => x + y[1], 0); while (top.length < 4) top.push([0, 0]);
    for (let s = 0; s < 4; s++) for (const [b, w] of top) { S.push(b); W.push(w / t); }
  }
  for (let k = 0; k < N; k++) { const m = (k + 1) % N; if (!on[k] || !on[m]) continue; for (let s = 0; s < 3; s++) { const a = k * 4 + s, b = m * 4 + s; I.push(a, a + 1, b, b, a + 1, b + 1); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
  g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.SkinnedMesh(g, mat); m.bind(cloth.skeleton, cloth.bindMatrix); m.castShadow = m.receiveShadow = true;
  m.boundingSphere = cloth.boundingSphere?.clone() ?? null as any; m.frustumCulled = !!cloth.boundingSphere; m.name = 'strap';
  cloth.parent!.add(m);
  return m;
}

/** A small flap bag; hangs from its top edge at the origin, long side along Z. */
export function crossbodyMesh(color: number) {
  const g = new THREE.Group(), leather = new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), brass = new THREE.MeshStandardMaterial({ color: 0xb89150, roughness: 0.35, metalness: 0.8 });
  const flap = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.8), roughness: 0.55 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; g.add(m); };
  add(new RoundedBoxGeometry(0.065, 0.16, 0.22, 3, 0.02), leather, 0, -0.1);
  add(new RoundedBoxGeometry(0.072, 0.095, 0.226, 3, 0.02), flap, 0.002, -0.065);
  add(new RoundedBoxGeometry(0.008, 0.018, 0.03, 1, 0.003), brass, 0.039, -0.1);
  return g;
}
export const strapMaterial = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide });
