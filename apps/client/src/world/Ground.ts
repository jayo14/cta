import * as THREE from 'three';
import { noiseTexture } from '../render/SkyDome';
import { groundTexture } from './Textures';

/**
 * The open ground: photographed grass that wears through to laterite around roads, paths and buildings,
 * the way it does everywhere on the real campus, plus a patch of real grass tufts that follows the camera.
 */
export interface WearSource { half: { x: number; z: number }; at: (x: number, z: number) => number }

const CELL = 3;

/** How trodden each 3 m cell is, 0 (lawn) to 1 (bare earth): occupied cells spread outward and blurred. */
export function wearField(src: WearSource) {
  const w = Math.ceil((src.half.x * 2) / CELL), h = Math.ceil((src.half.z * 2) / CELL);
  let a = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = src.at(-src.half.x + (i + 0.5) * CELL, -src.half.z + (j + 0.5) * CELL);
  // grow by one cell, so paving next to a road never has grass poking through it
  const grown = a.slice();
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i; grown[k] = Math.max(a[k], a[k - 1], a[k + 1], a[k - w], a[k + w]);
  }
  a = grown;
  for (let pass = 0; pass < 2; pass++) {
    const b = a.slice();
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const k = j * w + i, m = (a[k] * 2 + a[k - 1] + a[k + 1] + a[k - w] + a[k + w]) / 6;
      b[k] = Math.max(grown[k] >= 1 ? 1 : 0, m);
    }
    a = b;
  }
  const data = new Uint8Array(w * h); for (let k = 0; k < data.length; k++) data[k] = Math.min(255, a[k] * 255);
  return { data, w, h };
}

/** Shared by the ground and the tufts, so tufts stand exactly where the ground shows grass. */
const BARE = /* glsl */`
  uniform sampler2D wearMap, groundNoise; uniform vec2 wearHalf;
  float bareness(vec2 p) {
    float wear = texture2D(wearMap, (p + wearHalf) / (2.0 * wearHalf)).r;
    float n = texture2D(groundNoise, p / 61.0).r, f = texture2D(groundNoise, p / 9.0).r;
    return wear * 0.95 + (n - 0.5) * 0.95 + (f - 0.5) * 0.5;
  }`;

export class Ground {
  readonly mesh: THREE.Mesh;
  tufts?: THREE.Mesh;
  private uniforms = {
    wearMap: { value: null as THREE.Texture | null }, groundNoise: { value: noiseTexture() }, wearHalf: { value: new THREE.Vector2() },
    soilMap: { value: null as THREE.Texture | null }, soilReady: { value: 0 },
    focus: { value: new THREE.Vector2() }, reach: { value: 30 }, time: { value: 0 },
  };

  private worn?: { data: Uint8Array; w: number; h: number };
  private material: THREE.MeshStandardMaterial;
  private relief: THREE.Texture | null = null;
  private simple = false;

  constructor(private half: { x: number; z: number }) {
    this.uniforms.wearHalf.value.set(half.x, half.z);
    const blank = new THREE.DataTexture(new Uint8Array([90, 0]), 1, 1, THREE.RGFormat); blank.needsUpdate = true;
    this.uniforms.wearMap.value = blank; this.uniforms.soilMap.value = blank;
    const L = new THREE.TextureLoader();
    const tile = (t: THREE.Texture, metres: number, srgb: boolean) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / metres); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const fallback = tile(groundTexture(), 45, true);
    const mat = new THREE.MeshStandardMaterial({ map: fallback, roughness: 1 }); mat.name = 'ground';
    L.load('/assets/textures/grass/color.jpg', (t) => { mat.map = tile(t, 2.4, true); mat.needsUpdate = true; fallback.dispose(); });
    L.load('/assets/textures/grass/normal.jpg', (t) => { this.relief = tile(t, 2.4, false); mat.normalScale.setScalar(0.8); this.setSimple(this.simple); });
    L.load('/assets/textures/soil/color.jpg', (t) => { this.uniforms.soilMap.value = tile(t, 1, true); this.uniforms.soilReady.value = 1; });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vGround; uniform sampler2D soilMap; uniform float soilReady;${BARE}`)
        .replace('#include <map_fragment>', /* glsl */`
          #ifdef SIMPLE
            vec3 grass = texture2D(map, vMapUv * 0.7).rgb;
          #else
            vec3 grass = mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv * 0.23 + 0.31).rgb, 0.45);
          #endif
          float broad = texture2D(groundNoise, vGround / 173.0).r, mid = texture2D(groundNoise, vGround / 23.0 + 0.4).r;
          // lawns are never one green: dry yellow patches, lush hollows
          grass *= mix(vec3(0.95, 0.98, 0.78), vec3(1.62, 1.22, 0.85), smoothstep(0.35, 0.68, broad * 0.6 + mid * 0.4));
          grass *= 0.82 + 0.36 * mid;
          float wood = smoothstep(0.35, 0.75, texture2D(wearMap, (vGround + wearHalf) / (2.0 * wearHalf)).g * (0.6 + 0.8 * mid));
          grass *= mix(vec3(1.0), vec3(0.34, 0.5, 0.42), wood);
          vec3 soil = mix(vec3(0.36, 0.17, 0.08), texture2D(soilMap, vGround / 3.1).rgb, soilReady);
          soil = mix(soil, vec3(dot(soil, vec3(0.33))), 0.18) * (0.55 + 0.45 * mid + 0.4 * texture2D(groundNoise, vGround / 9.0).r);
          float bare = smoothstep(0.5, 0.72, bareness(vGround));
          diffuseColor.rgb *= mix(grass, soil, bare);`);
    };
    const geo = new THREE.PlaneGeometry(half.x * 2 + 2000, half.z * 2 + 2000).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), -pos.getZ(i));
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.receiveShadow = true; this.mesh.name = 'ground';
    this.mesh.renderOrder = 4; // after everything standing or lying on it, so hidden ground is never shaded
    this.material = mat;
  }

  /** Low graphics: no relief map and fewer texture reads per pixel (the ground fills half the screen). */
  setSimple(on: boolean) {
    this.simple = on; const m = this.material;
    m.normalMap = on ? null : this.relief; m.defines = { ...m.defines }; if (on) m.defines.SIMPLE = m.defines.W_PLAIN = 1; else { delete m.defines.SIMPLE; delete m.defines.W_PLAIN; }
    m.needsUpdate = true;
  }

  /** Call once the map's occupancy is final. */
  setWear(at: WearSource['at'], /** under trees: dark leaf litter and weeds instead of lawn */ shady: (x: number, z: number) => boolean = () => false) {
    const { data, w, h } = (this.worn = wearField({ half: this.half, at })), both = new Uint8Array(data.length * 2);
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { both[k * 2] = data[k]; both[k * 2 + 1] = shady(-this.half.x + (i + 0.5) * CELL, -this.half.z + (j + 0.5) * CELL) ? 255 : 0; }
    const t = new THREE.DataTexture(both, w, h, THREE.RGFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
    this.uniforms.wearMap.value = t;
  }

  /** How bare the ground is at a point, 0 (lawn) to 1 (earth). */
  bare(x: number, z: number) {
    const f = this.worn, i = Math.floor((x + this.half.x) / CELL), j = Math.floor((z + this.half.z) / CELL);
    return !f || i < 0 || j < 0 || i >= f.w || j >= f.h ? 0 : f.data[j * f.w + i] / 255;
  }

  /** One draw call of grass tufts on a wrapping grid around the camera. `count` 0 removes them. */
  setTufts(count: number, reach: number) {
    this.tufts?.removeFromParent(); this.tufts?.geometry.dispose(); this.tufts = undefined;
    if (!count) return;
    this.uniforms.reach.value = reach;
    const g = new THREE.InstancedBufferGeometry(), P: number[] = [], U: number[] = [], I: number[] = [];
    for (const a of [0, Math.PI / 2]) {
      const c = Math.cos(a) / 2, s = Math.sin(a) / 2, b = P.length / 3;
      P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    const off = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { off[i * 4] = Math.random(); off[i * 4 + 1] = Math.random(); off[i * 4 + 2] = Math.random(); off[i * 4 + 3] = Math.random(); }
    g.setAttribute('aTuft', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
    const map = new THREE.TextureLoader().load('/assets/textures/foliage/grass.webp'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aTuft; uniform vec2 focus; uniform float reach, time; varying float vDry;${BARE}`)
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + floor(aTuft.z * 4.0)) * 0.25, vMapUv.y);')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', /* glsl */`
          vec2 at = focus - reach + mod(aTuft.xy * 2.0 * reach - focus + reach, 2.0 * reach);
          float d = length(at - focus) / reach, b = bareness(at);
          float grow = (1.0 - smoothstep(0.62, 1.0, d)) * (1.0 - smoothstep(0.36, 0.54, b));
          float size = mix(0.55, 1.15, aTuft.w) * grow, a = aTuft.z * 40.0;
          vec3 transformed = vec3(position.x * cos(a) - position.z * sin(a), position.y, position.x * sin(a) + position.z * cos(a)) * vec3(0.62, 0.34, 0.62) * size;
          transformed.xz += position.y * position.y * 0.05 * sin(time * 1.7 + at.x * 0.6 + at.y * 0.8 + aTuft.w * 3.0);
          transformed += vec3(at.x, -0.07, at.y);
          vDry = texture2D(groundNoise, at / 173.0).r * 0.6 + texture2D(groundNoise, at / 23.0 + 0.4).r * 0.4;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDry;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(0.62, 0.8, 0.6), vec3(1.2, 1.02, 0.72), smoothstep(0.35, 0.68, vDry)) * mix(0.55, 1.15, vMapUv.y);')
        // both sides of a blade are lit alike
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    this.tufts = new THREE.Mesh(g, mat); this.tufts.frustumCulled = false; this.tufts.receiveShadow = true; this.tufts.name = 'grass-tufts';
    this.mesh.parent?.add(this.tufts);
  }

  update(dt: number, focus: THREE.Vector3) { this.uniforms.focus.value.set(focus.x, focus.z); this.uniforms.time.value += dt; }
}
