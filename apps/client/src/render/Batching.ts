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
   * Finish is rounded to quarters on the way; tag a material `userData.exact` to keep it as authored.
   */
  const vc = new Map<string, THREE.MeshStandardMaterial>();
  const plain = (m: THREE.Material): m is THREE.MeshStandardMaterial => {
    const s = m as THREE.MeshStandardMaterial;
    const p = m as THREE.MeshPhysicalMaterial;
    const okType = m.type === 'MeshStandardMaterial' || (m.type === 'MeshPhysicalMaterial' && !p.transmission && !p.sheen && !p.iridescence && !p.clearcoatMap);
    return okType && !keep.has(m) && !m.userData.exact && !s.map && !s.normalMap && !s.emissiveMap && !m.transparent && s.alphaTest === 0
      && (s.emissive.getHex() === 0 || s.emissiveIntensity === 0) && m.side === THREE.FrontSide;
  };
  const vcFor = (m: THREE.MeshStandardMaterial) => {
    // clear-coated paint folds with other paint of the same finish, into a physical vertex-colour material
    const cc = (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial ? Math.round(((m as THREE.MeshPhysicalMaterial).clearcoat ?? 0) * 4) : -1;
    const k = `${Math.round(m.roughness * 4)}|${Math.round(m.metalness * 4)}|${m.flatShading}|${cc}`;
    let v = vc.get(k);
    if (!v) {
      const params = { vertexColors: true, roughness: Math.round(m.roughness * 4) / 4, metalness: Math.round(m.metalness * 4) / 4, flatShading: m.flatShading };
      v = cc >= 0 ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: cc / 4, clearcoatRoughness: (m as THREE.MeshPhysicalMaterial).clearcoatRoughness }) : new THREE.MeshStandardMaterial(params);
      vc.set(k, v);
    }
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
    // vertex colours a vertex-coloured material already uses are kept (as RGB); anything else is dropped
    const own = (m.material as THREE.MeshStandardMaterial).vertexColors ? g.attributes.color : undefined;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    // every merged geometry gets a colour attribute (white unless baked below) so the sets stay compatible
    const base = new Float32Array(g.attributes.position.count * 3).fill(1);
    if (own) for (let i = 0; i < own.count; i++) { base[i * 3] = own.getX(i); base[i * 3 + 1] = own.getY(i); base[i * 3 + 2] = own.getZ(i); }
    g.setAttribute('color', new THREE.BufferAttribute(base, 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    g = g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    let mat = canonical(m.material);
    if (plain(mat)) {
      const cols = g.attributes.color.array as Float32Array, c = mat.color;
      for (let i = 0; i < cols.length; i += 3) { cols[i] *= c.r; cols[i + 1] *= c.g; cols[i + 2] *= c.b; }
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
    geo.userData.merged = true; // belongs to this one object: whoever throws it away frees it
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = e.cast; mesh.receiveShadow = e.receive;
    root.add(mesh);
  }
  return merged.length - byMat.size;
}

/** Free the meshes that were merged for `root` alone. */
export function freeMerged(root: THREE.Object3D) { root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.userData.merged) g.dispose(); }); }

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

/**
 * Merge a character's skinned parts (body, shirt, shoes, hair...) into one vertex-coloured SkinnedMesh,
 * so a pedestrian is one draw (plus one for its shadow) instead of ten. Only for untextured parts that
 * share bones; their material colour is baked per vertex. Returns the number of meshes removed, or 0
 * if the model can't be merged (then it is left untouched).
 */
export function mergeSkinned(model: THREE.Object3D) {
  const parts: THREE.SkinnedMesh[] = [];
  model.traverse((o) => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh && s.visible) parts.push(s); });
  if (parts.length < 2) return 0;
  for (const s of parts) {
    const mats = Array.isArray(s.material) ? s.material : [s.material];
    if (mats.some((m) => !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshStandardMaterial).map || m.transparent)) return 0;
    if (!s.bindMatrix.equals(parts[0].bindMatrix)) return 0;
  }
  const bones: THREE.Bone[] = [], inverses: THREE.Matrix4[] = [], index = new Map<THREE.Bone, number>();
  for (const s of parts) s.skeleton.bones.forEach((b, i) => {
    if (!index.has(b)) { index.set(b, bones.length); bones.push(b); inverses.push(s.skeleton.boneInverses[i].clone()); }
  });
  let rough = 0;
  const geos = parts.map((s) => {
    const g = (s.geometry.index ? s.geometry.toNonIndexed() : s.geometry.clone());
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(name)) g.deleteAttribute(name);
    g.morphAttributes = {};
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    const mats = (Array.isArray(s.material) ? s.material : [s.material]) as THREE.MeshStandardMaterial[];
    const groups = s.geometry.groups.length ? s.geometry.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (const gr of groups) {
      const c = mats[gr.materialIndex ?? 0]?.color ?? new THREE.Color(1, 1, 1);
      // toNonIndexed keeps group ranges in index units, which are vertex units after expansion
      for (let v = gr.start; v < Math.min(n, gr.start + gr.count); v++) { col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.clearGroups();
    // remap this part's bone indices into the shared bone list
    const si = g.attributes.skinIndex as THREE.BufferAttribute;
    const out = new Uint16Array(si.count * 4);
    for (let v = 0; v < si.count; v++) for (let k = 0; k < 4; k++) out[v * 4 + k] = index.get(s.skeleton.bones[si.getComponent(v, k)]) ?? 0;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out, 4));
    rough += mats[0]?.roughness ?? 0.8;
    return g;
  });
  const merged = mergeGeometries(geos, false);
  if (!merged) return 0;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough / parts.length, metalness: 0.05 });
  const mesh = new THREE.SkinnedMesh(merged, mat);
  mesh.name = 'merged-skin';
  mesh.castShadow = parts.some((p) => p.castShadow); mesh.receiveShadow = parts.some((p) => p.receiveShadow);
  const host = parts[0].parent!;
  host.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, inverses), parts[0].bindMatrix.clone());
  for (const p of parts) p.removeFromParent();
  return parts.length - 1;
}
