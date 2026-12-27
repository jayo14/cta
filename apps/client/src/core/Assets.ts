import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF | null>>();

/** Loads (and caches) a glTF. Resolves null if the file is missing, so optional assets don't crash the game. */
export function loadGLTF(url: string): Promise<GLTF | null> {
  let p = cache.get(url);
  if (!p) {
    // on a poor line one file in many may drop out: ask for it once more before doing without
    p = loader.loadAsync(url).catch(() => new Promise((r) => setTimeout(r, 400)).then(() => loader.loadAsync(url))).catch((e) => {
      console.warn('[assets] could not load', url, e?.message ?? e);
      return null;
    });
    cache.set(url, p);
  }
  return p;
}

/** Deep clone that keeps skinned meshes bound to their own skeleton copy. */
export function cloneScene(src: THREE.Object3D): THREE.Object3D {
  return skeletonClone(src);
}

/** Scales an object uniformly so its bounding-box height equals `height`, and puts its feet at y=0. */
export function normalizeHeight(obj: THREE.Object3D, height: number) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const h = box.max.y - box.min.y;
  if (h > 0) obj.scale.multiplyScalar(height / h);
  obj.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(obj, true);
  obj.position.y -= box2.min.y;
}

/** Scales so the largest horizontal dimension equals `size` and centres on x/z with base at y=0. */
export function normalizeFootprint(obj: THREE.Object3D, size: number) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const s = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  if (s > 0) obj.scale.multiplyScalar(size / s);
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj, true);
  const c = b.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b.min.y;
}

export async function loadJSON<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} loading ${url}`);
  return r.json();
}
