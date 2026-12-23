import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merge every plain (non-skinned, single-material) mesh under `root` into one mesh per material,
 * parented to `root` with the same overall look. Procedural vehicles are built from ~20 boxes each;
 * merged they cost one draw per material instead of one per box. Original meshes are detached
 * (so code holding them as material handles, e.g. headlights, keeps working).
 */
/** A key that is equal for materials that would render identically. */
function matKey(m: THREE.Material) {
  const s = m as THREE.MeshStandardMaterial & { clearcoat?: number; transmission?: number };
  return [m.type, s.color?.getHex(), s.emissive?.getHex(), s.emissiveIntensity, s.roughness, s.metalness, s.map?.uuid, s.normalMap?.uuid,
    s.emissiveMap?.uuid, m.transparent, m.opacity, m.side, m.alphaTest, s.flatShading, s.clearcoat, s.transmission, s.envMapIntensity].join('|');
}

/**
 * `keep`: materials that must stay their own object (e.g. lights whose emissive is animated); every
 * other material is deduplicated by appearance before merging.
 */
export function mergeByMaterial(root: THREE.Object3D, keep: Set<THREE.Material> = new Set()) {
  root.updateMatrixWorld(true);
  const canon = new Map<string, THREE.Material>();
  const canonical = (m: THREE.Material) => {
    if (keep.has(m)) return m;
    const k = matKey(m); const c = canon.get(k); if (c) return c; canon.set(k, m); return m;
  };
  /**
   * Plain, untextured, opaque, non-glowing standard materials differ only by colour: fold them into one
   * vertex-coloured material per (roughness, metalness) bucket, so a keke's dozen paint-and-plastic
   * parts become a couple of draws.
   */
  const vc = new Map<string, THREE.MeshStandardMaterial>();
  const plain = (m: THREE.Material): m is THREE.MeshStandardMaterial => {
    const s = m as THREE.MeshStandardMaterial;
    return m.type === 'MeshStandardMaterial' && !keep.has(m) && !s.map && !s.normalMap && !s.emissiveMap && !m.transparent && s.alphaTest === 0
      && (s.emissive.getHex() === 0 || s.emissiveIntensity === 0) && m.side === THREE.FrontSide;
  };
  const vcFor = (m: THREE.MeshStandardMaterial) => {
    const k = `${Math.round(m.roughness * 4)}|${Math.round(m.metalness * 4)}|${m.flatShading}`;
    let v = vc.get(k);
    if (!v) { v = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: Math.round(m.roughness * 4) / 4, metalness: Math.round(m.metalness * 4) / 4, flatShading: m.flatShading }); vc.set(k, v); }
    return v;
  };
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMat = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const merged: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || !m.visible) return;
    // anything animated (flags, clock hands) is tagged userData.noMerge on itself or an ancestor
    for (let a: THREE.Object3D | null = m; a && a !== root; a = a.parent) if (a.userData.noMerge) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    // every merged geometry gets a colour attribute (white unless baked below) so the sets stay compatible
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    g = g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    let mat = canonical(m.material);
    if (plain(mat)) {
      const n = g.attributes.position.count, cols = new Float32Array(n * 3), c = mat.color;
      for (let i = 0; i < n; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      mat = vcFor(mat);
    }
    let e = byMat.get(mat); if (!e) { e = { geos: [], cast: false, receive: false }; byMat.set(mat, e); }
    e.geos.push(g); e.cast ||= m.castShadow; e.receive ||= m.receiveShadow;
    merged.push(m);
  });
  if (merged.length < 2) return 0;
  for (const m of merged) m.removeFromParent();
  // drop now-empty groups so traversal stays cheap
  const empty: THREE.Object3D[] = [];
  root.traverse((o) => { if (o !== root && !(o as THREE.Mesh).isMesh && o.children.length === 0) empty.push(o); });
  for (const o of empty) o.removeFromParent();
  for (const [mat, e] of byMat) {
    const geo = mergeGeometries(e.geos, false);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = e.cast; mesh.receiveShadow = e.receive;
    root.add(mesh);
  }
  return merged.length - byMat.size;
}

/**
 * Skinned meshes are drawn even off-screen by default (their bind-pose bounds lie). Give each a
 * generous fixed bounding sphere around the character instead, so frustum culling can skip it.
 */
export function enableSkinnedCulling(model: THREE.Object3D, height: number) {
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    // centre at the character's middle in model space, expressed in the mesh's local space
    const inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
    const modelToMesh = new THREE.Matrix4().multiplyMatrices(inv, model.matrixWorld);
    const s = new THREE.Sphere(new THREE.Vector3(0, height * 0.5, 0), height * 1.6).applyMatrix4(modelToMesh);
    m.boundingSphere = s;
    m.frustumCulled = true;
  });
}

/** Turn shadow casting for an actor's meshes on/off (meshes cached on first use). */
export function setCastShadow(root: THREE.Object3D, on: boolean) {
  if (root.userData.castOn === on) return;
  let list = root.userData.casters as THREE.Mesh[] | undefined;
  if (!list) { list = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.castShadow) list!.push(o as THREE.Mesh); }); root.userData.casters = list; }
  for (const m of list) m.castShadow = on;
  root.userData.castOn = on;
}
