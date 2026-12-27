import * as THREE from 'three';
import { loadGLTF } from '../core/Assets';
import { clamp } from '../core/math';
import { billows } from '../render/Fumes';

/**
 * What every exploded vehicle turns into: one burnt shell, no make or type in particular (built by
 * .claude/skills/luigi/wreck). It is stretched to about the size of what blew up, turned round and mirrored at random,
 * and glows for a while. Use `makeWreck` for a burnt-out car anywhere else, a mission scene for instance.
 */
const FILE = 'assets/vehicles/wreck.glb';
/** half the width of the shell's body and half its length (m), and how thick the block is that it rests on */
const SHELL = { x: 0.87, z: 2.14, y: 0.3 };
/** How far it stretches. A burnt keke stays a bit larger than the keke was, and a bus smaller: size would give them away. */
const STRETCH = { x: [0.82, 1.12], z: [0.78, 1.16] } as const;
let shell: { geometry: THREE.BufferGeometry; map: THREE.Texture | null; normalMap: THREE.Texture | null } | null = null;

export function registerWreck(scene: THREE.Object3D) {
  scene.traverse((o) => { const m = o as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial; if (m.isMesh && !shell) shell = { geometry: m.geometry, map: mat.map ?? null, normalMap: mat.normalMap ?? null }; });
}
export async function loadWreck() { const g = await loadGLTF(`${import.meta.env?.BASE_URL ?? '/'}${FILE}`); if (g) registerWreck(g.scene); }
/** forget the shell (tests) */
export const forgetWreck = () => { shell = null; };

/** Burnt steel, with embers that crawl over its blackest places while `heat` is above 0. */
export function burntMaterial(heat = { value: 0 }) {
  const m = new THREE.MeshStandardMaterial({ map: shell?.map ?? null, normalMap: shell?.normalMap ?? null, color: shell?.map ? 0xffffff : 0x14110f, roughness: 0.94, metalness: 0, side: THREE.DoubleSide }), coals = { value: billows() }; m.name = 'burnt';
  if (!m.map) return m;
  m.onBeforeCompile = (s) => {
    s.uniforms.heat = heat; s.uniforms.coals = coals;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float heat; uniform sampler2D coals;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (heat > 0.001) {
        float black = 1.0 - smoothstep(0.015, 0.12, dot(diffuseColor.rgb, vec3(0.333))), a = texture2D(coals, vMapUv * 6.0 + vec2(0.0, heat * 0.35)).g, b = texture2D(coals, vMapUv * 17.0 - vec2(heat * 0.2, 0.0)).r;
        float hot = black * smoothstep(1.3 - heat * 0.36, 1.5 - heat * 0.36, a * 0.75 + b * 0.6); // a tenth of it at the hottest
        totalEmissiveRadiance += mix(vec3(0.7, 0.06, 0.008), vec3(2.2, 0.62, 0.12), hot) * hot;
      }`);
  };
  m.customProgramCacheKey = () => 'burnt'; return m;
}

export interface Wreck {
  root: THREE.Group;
  /** half its width, the thickness of the block it rests on, and half its length (m); the middle of that block is its origin */
  half: [number, number, number];
  /** where it goes on burning: the engine, the cabin and the back */
  fires: THREE.Vector3[];
  /** 1 straight from the fire, 0 cold */
  heat: number;
  dispose(): void;
}

/** A burnt shell for a vehicle with these half sizes, or null if its file is missing. */
export function makeWreck(half: readonly number[], rnd: () => number = Math.random): Wreck | null {
  if (!shell) return null;
  const x = clamp(half[0] / SHELL.x, ...STRETCH.x), z = clamp(half[2] / SHELL.z, ...STRETCH.z), y = 0.94 + 0.12 * rnd(), heat = { value: 0 }, mat = burntMaterial(heat);
  const m = new THREE.Mesh(shell.geometry, mat), root = new THREE.Group(), round = rnd() < 0.5 ? 1 : -1; root.name = 'wreck'; m.castShadow = m.receiveShadow = true;
  m.scale.set(x * (rnd() < 0.5 ? 1 : -1), y, z); m.position.y = -SHELL.y; if (round < 0) m.rotation.y = Math.PI; root.add(m);
  return {
    root, half: [SHELL.x * x, SHELL.y, SHELL.z * z], fires: [new THREE.Vector3(0, 0.4, 1.4 * z * round), new THREE.Vector3(0, 0.35, -0.15 * z * round), new THREE.Vector3(0, 0.2, -1.5 * z * round)],
    get heat() { return heat.value; }, set heat(k) { heat.value = k; }, dispose() { root.removeFromParent(); mat.dispose(); },
  };
}
