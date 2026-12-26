import * as THREE from 'three';
import { noiseTexture } from './SkyDome';

/**
 * What the weather does to everything built or laid on the ground, in one place: every solid material of the
 * world gets the same few lines of shader, driven by the values below.
 *
 * Wet, rough stone, earth and render go darker and richer, because water in the pores lets less light back
 * out; paint and metal only turn shinier (after Lagarde's "Observe rainy world" shader). Water runs down walls
 * in streaks, stands in the low places of flat ground, which fill first, and is ringed by the drops falling in
 * it. In great heat far tarmac mirrors the sky, as the hot air over it does.
 */
export const water = {
  wet: { value: 0 }, pools: { value: 0 }, rain: { value: 0 }, heat: { value: 0 }, time: { value: 0 },
  /** the view from above that says what stands where (render/Rain.ts): its middle, half its side and whether there is one yet; the height it looks from and how far down */
  cover: { value: null as THREE.Texture | null }, box: { value: new THREE.Vector4(0, 0, 1, 0) }, span: { value: new THREE.Vector2(1, 1) },
};
const noise = { value: null as THREE.Texture | null };

const HEAD = /* glsl */`
  uniform float wWet, wPools, wRain, wHeat, wTime; uniform sampler2D wNoise, wCover; uniform vec4 wBox; uniform vec2 wSpan;
  /** the top of whatever stands here; below everything outside the map */
  float wTop(vec2 p) { vec2 q = vec2(p.x - wBox.x, wBox.y - p.y) / (2.0 * wBox.z) + 0.5; return wBox.w < 0.5 || abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5 ? -9.0 : wSpan.x - texture2D(wCover, q).r * wSpan.y; }
  /** one ring in each square metre-ish cell, opening from a new spot every time */
  vec2 wRing(vec2 p, float t) {
    vec2 g = floor(p); float turn = t + fract(sin(dot(g, vec2(41.3, 289.1))) * 7919.7), age = fract(turn);
    vec2 h = fract(sin(vec2(dot(g, vec2(127.1, 311.7)), dot(g, vec2(269.5, 183.3))) + floor(turn) * 17.17) * 43758.5453), d = p - g - 0.3 - h * 0.4;
    float r = length(d), x = (r - age * 0.42) * 46.0;
    return d / max(r, 0.03) * sin(x) * exp(-x * x * 0.05) * (1.0 - age);
  }`;

/** `POOL` is how readily a surface holds standing water, `MUD` whether that water is brown. */
const BODY = /* glsl */`
  float wSheen = 1.0;
  if (wWet + wPools + wHeat > 0.004) {
    mat3 wView = mat3(viewMatrix); vec3 wAt = cameraPosition - vViewPosition * wView, wN = nonPerturbedNormal * wView;
    float far = length(vViewPosition), up = smoothstep(0.3, 0.85, wN.y), level = smoothstep(0.985, 0.998, wN.y) * step(wAt.y, 0.7);
    float fine = texture2D(wNoise, wAt.xz / 3.9).r, broad = texture2D(wNoise, wAt.xz / 24.0 + 0.17).r, open = 1.0;
    // nothing that has a roof over it gets rained on; the edge of the dry patch is ragged
    vec2 out_ = abs(wAt.xz - wBox.xy) / wBox.z; float rim = smoothstep(0.8, 1.0, max(out_.x, out_.y));
    if (wBox.w > 0.5 && rim < 1.0) open = mix(step(wTop(wAt.xz + wN.xz * 0.35 + (fine - 0.5) * 1.6), wAt.y + 0.45), 1.0, rim);
    // walls: water runs down them in streaks, and splashes up at their feet
    float along = dot(wAt.xz, normalize(vec2(-wN.z, wN.x) + 1e-4)), run = texture2D(wNoise, vec2(along / 5.0, wAt.y / 60.0)).r;
    float foot = 1.0 - smoothstep(0.0, 0.9, wAt.y), wall = clamp(smoothstep(0.42, 0.62, run) * 0.75 + foot, 0.0, 1.0);
    float w = wWet * mix(wall, 1.0, up) * mix(0.1, 1.0, open);
    float porous = clamp((roughnessFactor - 0.45) / 0.4, 0.0, 1.0) * (1.0 - metalnessFactor);
    diffuseColor.rgb *= mix(1.0, mix(0.92, 0.5, porous), w);
    diffuseColor.rgb = max(vec3(0.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 1.0 + 0.3 * w * porous));
    roughnessFactor *= mix(1.0, mix(0.8, 0.5, up), w);
    vec3 wUp = wView * vec3(0.0, 1.0, 0.0); vec2 stir = vec2(0.0);
    float low = broad * 0.62 + fine * 0.38, pool = level * open * (POOL) * smoothstep(0.0, 0.05, 0.27 + 0.19 * wPools - low) * min(1.0, wPools * 4.0);
    if (pool > 0.01) {
      // a little above the water line the ground is soaked dark; under it the bottom shows through brown water
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.62, vec3(0.13, 0.066, 0.034), MUD), pool * 0.7);
      roughnessFactor = mix(roughnessFactor, 0.045 + 0.1 * smoothstep(10.0, 60.0, far), pool);
      #ifndef W_PLAIN
      float close = 1.0 - smoothstep(0.012, 0.04, length(fwidth(wAt.xz)));
      if (wRain * close > 0.01) stir = (wRing(wAt.xz * 3.1, wTime * 1.6) + wRing(wAt.xz * 4.3 + 5.7, wTime * 1.85 + 0.4) + wRing(wAt.xz * 5.9 + 2.3, wTime * 1.45 + 0.7) * step(0.4, wRain)) * 0.32 * min(1.0, wRain * 2.0) * close;
      #endif
      stir += (vec2(texture2D(wNoise, wAt.xz / 2.1 + wTime * 0.09).r, texture2D(wNoise, wAt.zx / 1.9 - wTime * 0.07).r) - 0.5) * 0.05;
      roughnessFactor = mix(roughnessFactor, 0.2, pool * wRain * smoothstep(0.012, 0.04, length(fwidth(wAt.xz))) * 0.8);
      normal = normalize(mix(normal, wUp + wView * vec3(stir.x, 0.0, stir.y), pool));
    }
    // What is mirrored near the horizon is rarely the sky: houses, trees and walls stand there. Where the map reaches, the mirrored ray is followed over it
    if (up > 0.5 && max(pool, w) > 0.05) {
      vec3 ray = reflect(-normalize(vViewPosition), normal) * wView; float stop = 1.0 - smoothstep(0.03, 0.24, ray.y);
      #ifndef W_PLAIN
      if (pool > 0.05 && rim < 1.0) {
        float hit = 0.0, s_ = 0.7 + 0.5 * fine; for (int i = 0; i < 13; i++) { vec3 p = wAt + ray * s_; hit = max(hit, smoothstep(0.0, 0.5, wTop(p.xz) - p.y)); s_ *= 1.38; }
        stop = mix(max(hit, stop * 0.35), stop, rim);
      }
      #endif
      wSheen = 1.0 - 0.72 * stop * max(pool, w * 0.7);
    }
    #ifdef W_ROAD
    if (wHeat > 0.01) {
      float haze = texture2D(wNoise, vec2(wAt.x + wAt.z, wAt.z - wAt.x) / 90.0 + vec2(wTime * 0.012, wTime * 0.05)).r;
      float mirror = wHeat * level * smoothstep(55.0, 130.0, far) * smoothstep(0.4, 0.56, haze);
      roughnessFactor = mix(roughnessFactor, 0.05, mirror); diffuseColor.rgb *= 1.0 - 0.5 * mirror;
      normal = normalize(mix(normal, wUp + wView * vec3(0.0, 0.0, (haze - 0.5) * 0.02), mirror));
    }
    #endif
  }`;

const POOL: Record<string, [pool: string, mud: string]> = {
  'surface:asphalt': ['0.92', '0.12'], 'surface:laterite': ['1.0', '1.0'], 'surface:pavers': ['0.6', '0.1'], 'surface:paversGrey': ['0.6', '0.1'], 'surface:concrete': ['0.5', '0.1'],
  /** lawns drink it; only the worn earth between holds water (`bare` is the ground shader's own) */
  ground: ['bare', '1.0'],
};

const done = new WeakSet<THREE.Material>();
/** Let the weather at a material. It keeps whatever it already does. */
export function wettable(m: THREE.MeshStandardMaterial) {
  if (done.has(m)) return; done.add(m);
  noise.value ??= noiseTexture(); water.cover.value ??= noise.value;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(), [pool, mud] = POOL[m.name] ?? ['0.0', '0.0'];
  const defines = `#define POOL ${pool}\n#define MUD ${mud}\n${m.name === 'surface:asphalt' ? '#define W_ROAD\n' : ''}`;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { wWet: water.wet, wPools: water.pools, wRain: water.rain, wHeat: water.heat, wTime: water.time, wNoise: noise, wCover: water.cover, wBox: water.box, wSpan: water.span });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${defines}${HEAD}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BODY}`)
      .replace('#include <lights_fragment_end>', '#ifdef RE_IndirectSpecular\n  radiance *= wSheen;\n#endif\n#include <lights_fragment_end>');
  };
  m.customProgramCacheKey = () => `${key}|water ${pool} ${mud}`; m.needsUpdate = true;
}

/** Everything solid under `root`: not leaves, glass or people. */
export function wetWorld(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || o.name === 'grass-tufts') return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const s = m as THREE.MeshStandardMaterial; if (s.isMeshStandardMaterial && !s.transparent && !s.alphaTest) wettable(s);
    }
  });
}
