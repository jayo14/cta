import * as THREE from 'three';
import { noiseTexture } from './SkyDome';
import { asphaltTexture, lateriteTexture, paverTexture, plasterTexture } from '../world/Textures';

/**
 * Named surface materials with procedural fallbacks.
 *
 * Every surface starts with a procedural canvas texture, so the game never waits on downloads or breaks
 * when a texture set is missing. If `public/assets/textures/index.json` lists a set for a surface, its
 * PBR maps are loaded in the background and swapped in:
 *
 *   public/assets/textures/index.json        { "pavers": ["color", "normal", "roughness"], ... }
 *   public/assets/textures/pavers/color.jpg  (sRGB)
 *   public/assets/textures/pavers/normal.jpg (OpenGL convention, as ambientCG "_NormalGL")
 *   public/assets/textures/pavers/roughness.jpg
 *
 * `metresPerTile` says how much ground one texture tile covers, so procedural and downloaded sets line
 * up with UVs given in metres. Sources and licences for the sets go in ASSET_MANIFEST.md.
 */
export interface SurfaceDef {
  /** procedural stand-in */
  fallback: () => THREE.Texture;
  /** metres covered by one tile of the procedural texture */
  fallbackMetres: number;
  /** metres covered by one tile of a downloaded set (most CC0 sets are photographed at ~2 m) */
  metresPerTile: number;
  roughness: number;
  metalness?: number;
  color?: THREE.ColorRepresentation;
  /** colour multiplied into a downloaded set (to shift its hue towards the local look) */
  upgradeTint?: THREE.ColorRepresentation;
  /** keep the caller's colour when the downloaded set arrives */
  keepColor?: boolean;
}

export const SURFACES: Record<string, SurfaceDef> = {
  /** red-and-buff brick pavers (School of Technology forecourt; ambientCG PavingStones152 when installed) */
  pavers: { fallback: () => paverTexture(), fallbackMetres: 2, metresPerTile: 2, roughness: 0.9, color: 0xb07a5e, upgradeTint: 0xffcfae },
  /** grey interlocking pavers (library forecourt); procedural only */
  paversGrey: { fallback: () => paverTexture(), fallbackMetres: 2, metresPerTile: 2, roughness: 0.9, color: 0xb9b3a8 },
  laterite: { fallback: () => lateriteTexture(), fallbackMetres: 4, metresPerTile: 3, roughness: 1, upgradeTint: 0xf0a078 },
  plaster: { fallback: () => plasterTexture('#eeeeea', 72), fallbackMetres: 4, metresPerTile: 2, roughness: 0.88 },
  asphalt: { fallback: () => asphaltTexture(), fallbackMetres: 8, metresPerTile: 3, roughness: 0.95, upgradeTint: 0xffe6c8 },
  /** painted render: tint with the material's own colour */
  paint: { fallback: () => plasterTexture('#eeeeea', 72), fallbackMetres: 4, metresPerTile: 2.5, roughness: 0.85, keepColor: true },
  /** polished pink granite cladding in 60 x 30 cm panels (West Gate columns) */
  granite: { fallback: () => plasterTexture('#b07a64', 31), fallbackMetres: 4, metresPerTile: 1.2, roughness: 0.4 },
  bark: { fallback: () => plasterTexture('#6e6052', 12), fallbackMetres: 2, metresPerTile: 1, roughness: 0.95 },
};

type MapKind = 'color' | 'normal' | 'roughness';

/** One downloaded PBR set, shared by every material that draws the surface. */
type PbrSet = { color: THREE.Texture; normal: THREE.Texture | null; rough: THREE.Texture | null };

export class MaterialLibrary {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  /** Sets are loaded once per surface, so the road and junction variants share one GPU copy of each map. */
  private sets = new Map<string, Promise<PbrSet | null>>();
  private index: Promise<Record<string, MapKind[]>>;
  private loader = new THREE.TextureLoader();
  /** surfaces now drawn with downloaded PBR sets */
  readonly upgraded = new Set<string>();

  constructor(base = '/assets/textures') {
    this.base = base;
    this.index = fetch(`${base}/index.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  }
  private base: string;

  /**
   * A shared material for `name`. UVs are expected in metres; the texture repeat is set so one tile
   * spans the surface's tile size. `extra` creates a separate variant (e.g. polygon offset for decals).
   */
  get(name: keyof typeof SURFACES | string, extra?: Partial<THREE.MeshStandardMaterialParameters>, variant = '') {
    const key = `${name}|${variant}`;
    let m = this.cache.get(key);
    if (m) return m;
    const def = SURFACES[name];
    if (!def) throw new Error(`unknown surface ${name}`);
    const tex = def.fallback();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / def.fallbackMetres, 1 / def.fallbackMetres);
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: def.roughness, metalness: def.metalness ?? 0, color: def.color ?? 0xffffff, ...extra });
    m.name = `surface:${name}`;
    if (name === 'asphalt') wearRoad(m);
    this.cache.set(key, m);
    void this.upgrade(name, m, def);
    return m;
  }

  private loadSet(name: string): Promise<PbrSet | null> {
    let p = this.sets.get(name);
    if (!p) {
      p = this.index.then(async (idx) => {
        const avail = idx[name];
        if (!avail?.includes('color')) return null;
        const load = (kind: MapKind) => new Promise<THREE.Texture | null>((res) =>
          this.loader.load(`${this.base}/${name}/${kind}.jpg`, res, undefined, () => res(null)));
        const [color, normal, rough] = await Promise.all([load('color'), avail.includes('normal') ? load('normal') : null, avail.includes('roughness') ? load('roughness') : null]);
        return color ? { color, normal, rough } : null;
      });
      this.sets.set(name, p);
    }
    return p;
  }

  private async upgrade(name: string, m: THREE.MeshStandardMaterial, def: SurfaceDef) {
    const set = await this.loadSet(name);
    if (!set) return;
    const { color, normal, rough } = set;
    const rep = 1 / def.metresPerTile;
    for (const t of [color, normal, rough]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; }
    color.colorSpace = THREE.SRGBColorSpace;
    m.map?.dispose();
    m.map = color; if (!def.keepColor) m.color.set(def.upgradeTint ?? 0xffffff);
    if (normal) m.normalMap = normal;
    if (rough) { m.roughnessMap = rough; m.roughness = 1; }
    m.needsUpdate = true;
    this.upgraded.add(name);
  }
}

/**
 * Campus roads are swept by rain and tyres, not laid yesterday: red dust drifts over the tarmac, old
 * patches show darker, and wheels polish it. World-space noise, so no tile ever repeats visibly.
 */
function wearRoad(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.uniforms.wearNoise = { value: noiseTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoad; uniform sampler2D wearNoise; float roadDust;')
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        float broad = texture2D(wearNoise, vRoad / 97.0).r, mid = texture2D(wearNoise, vRoad / 27.0 + 0.3).r, fine = texture2D(wearNoise, vRoad / 5.3).r;
        roadDust = smoothstep(0.46, 0.74, broad * 0.45 + mid * 0.35 + fine * 0.3);
        diffuseColor.rgb *= 0.72 + 0.6 * mid;
        diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.6, 0.64, texture2D(wearNoise, vRoad / 41.0 + 0.7).r * 0.8 + fine * 0.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.19, 0.11) * (0.7 + 0.6 * fine), roadDust * 0.55);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + roadDust * 0.25);');
  };
}

/** One library for the whole game. */
export const materials = new MaterialLibrary();
