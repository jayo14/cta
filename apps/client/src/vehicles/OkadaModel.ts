import * as THREE from 'three';
import { loadGLTF } from '../core/Assets';
import { InstancedProp } from '../render/Instancing';

/** The commercial motorcycle, measured off photos by Luigi (.claude/skills/luigi/cars/okada-hlx), on its centre stand: ground at 0, forward +Z. `far` is the same bike with a fifth of the triangles. */
const FILES = { full: 'assets/vehicles/okada.glb', far: 'assets/vehicles/okada_far.glb' } as const;
const COLOURS = [0x8a0d13, 0x0f2f73, 0x151515, 0x8a0d13, 0x5e0d10, 0x0f2f73, 0x111f16];
const loaded: Partial<Record<keyof typeof FILES, THREE.Object3D>> = {};
/** Beyond this many metres nobody sees the difference. */
const FAR = 24;

export async function loadOkada() { await Promise.all((Object.keys(FILES) as (keyof typeof FILES)[]).map(async (k) => { const g = await loadGLTF(`${import.meta.env?.BASE_URL ?? '/'}${FILES[k]}`); if (g) loaded[k] = g.scene; })); }

/** A rank of them, one at each place, in the colours they come in. Null if the files are not there. */
export function okadaRank(places: THREE.Matrix4[]): THREE.Object3D | null {
  if (!loaded.full || !loaded.far || !places.length) return null; const mid = new THREE.Vector3(); for (const m of places) mid.add(new THREE.Vector3().setFromMatrixPosition(m).divideScalar(places.length));
  const at = places.map((m) => new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z).multiply(m)), lod = new THREE.LOD(); lod.position.copy(mid); lod.name = 'okadas';
  for (const [k, from] of [['full', 0], ['far', FAR]] as const) { let paint: THREE.Material | undefined; loaded[k]!.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m?.name === 'paint') paint = m; }); lod.addLevel(new InstancedProp(loaded[k]!, at, { paint, colors: COLOURS, collapse: true }).root, from); }
  return lod;
}
