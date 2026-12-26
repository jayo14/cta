import * as THREE from 'three';

const SIZE = 256;
/** Tileable cloud noise: five octaves of value noise, one byte per texel. */
let shared: THREE.DataTexture | undefined, bytes: Uint8Array;
export function noiseTexture() { return (shared ??= makeNoise(SIZE)); }
function makeNoise(size: number) {
  const data = (bytes = new Uint8Array(size * size));
  const lattice = (seed: number) => (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5, sum = 0;
    for (let o = 0; o < 5; o++) {
      const cells = 4 << o, h = lattice(o + 1);
      const fx = (x / size) * cells, fy = (y / size) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      const u = smooth(fx - ix), w = smooth(fy - iy), at = (a: number, b: number) => h(a % cells, b % cells);
      v += amp * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - w) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * w);
      sum += amp; amp *= 0.5;
    }
    data[y * size + x] = (v / sum) * 255;
  }
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** What the shaders read from the noise at (u, v), for the few things the game itself has to know. */
export function noiseAt(u: number, v: number) {
  noiseTexture();
  const x = u * SIZE - 0.5, y = v * SIZE - 0.5, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const at = (a: number, b: number) => bytes[(b & (SIZE - 1)) * SIZE + (a & (SIZE - 1))];
  return ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy) / 255;
}

/** Colours are linear and relative to the renderer's exposure: a sunlit white wall at noon is about 1. */
interface SkyKey { zenith: number[]; horizon: number[]; glow: number[]; cloudLit: number[]; cloudShade: number[] }
const KEYS: [elevation: number, key: SkyKey][] = [
  [-0.3, { zenith: [0.01, 0.018, 0.045], horizon: [0.05, 0.04, 0.06], glow: [0.0, 0.0, 0.0], cloudLit: [0.05, 0.045, 0.055], cloudShade: [0.02, 0.022, 0.033] }],
  [-0.1, { zenith: [0.018, 0.03, 0.08], horizon: [0.15, 0.1, 0.12], glow: [0.24, 0.1, 0.05], cloudLit: [0.1, 0.07, 0.085], cloudShade: [0.04, 0.045, 0.065] }],
  [0.0, { zenith: [0.07, 0.11, 0.24], horizon: [0.5, 0.27, 0.19], glow: [0.95, 0.34, 0.08], cloudLit: [1.05, 0.4, 0.16], cloudShade: [0.2, 0.15, 0.2] }],
  [0.14, { zenith: [0.13, 0.23, 0.42], horizon: [0.8, 0.5, 0.29], glow: [0.95, 0.46, 0.13], cloudLit: [1.35, 0.64, 0.24], cloudShade: [0.33, 0.25, 0.29] }],
  [0.4, { zenith: [0.13, 0.29, 0.6], horizon: [0.58, 0.66, 0.72], glow: [0.35, 0.28, 0.18], cloudLit: [1.0, 0.94, 0.84], cloudShade: [0.5, 0.54, 0.6] }],
  [0.8, { zenith: [0.1, 0.27, 0.62], horizon: [0.5, 0.66, 0.8], glow: [0.2, 0.2, 0.18], cloudLit: [1.0, 1.0, 1.0], cloudShade: [0.55, 0.61, 0.69] }],
];
const luma = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** The four reads of the noise a cloud is made of: how fine each is, how fast it slides against the rest, where it starts. Because no two slide alike, clouds change shape as they go. */
const READS: [freq: number, rate: number, start: number][] = [[0.7, 0.8, 0.19], [1, 1, 0], [3.1, 1.12, 0.37], [0.37, 0.86, 0.61]];
/** How far the pattern moves in an hour of game time: overhead that is a cloud crossing a hand's width in about ten seconds. */
const DRIFT = 0.055;

/** What stands in the sky at one moment. Directions are unit vectors, +x east, +y up, +z south. */
export interface SkyState {
  sun: THREE.Vector3; moon: THREE.Vector3;
  /** how much moonlight falls: its lit share, less near the horizon */
  moonShine: number;
  /** rows that turn a direction into the star sphere's own axes (core/Calendar.ts) */
  stars: number[];
  /** game hours gone by since the last call: the clouds move by it */
  hours: number;
  /** how much of the sky has clouds in it, 0..1 */
  coverage: number;
  /** light coming back off the ground, for the lower half of the environment map */
  ground: THREE.Color;
  scale: number;
  /** the camera's exposure: a sky looked at with eyes opened for the dusk must not wash out */
  exposure: number;
  /** the weather, 0..1 each: the rain deck, how much of a thunderstorm it is, desert dust, the white glare of great heat */
  gloom: number; storm: number; dust: number; heat: number;
  /** lightning: how bright just now, and where it is */
  flash: number; bolt: THREE.Vector3;
}

/**
 * The sky as an art-directed gradient with lit clouds. A physical sky's brightness near the sun is
 * hundreds of times the rest of the dome; scaling that down to stop it clipping also removed the
 * light it gives to shaded surfaces. Here every colour is bounded, so the same dome can be looked at
 * and used, at full strength, as the light source for shadows.
 *
 * At night the dome is deep blue over the orange glow of the town (Lagos never gets truly dark), with
 * stars that turn round the pole and a moon lit from where the sun really is, so it has the right phase.
 */
export class SkyDome {
  readonly mesh: THREE.Mesh;
  /** the same sky for lighting only: no sun disc, moon or stars, and a lit ground below the horizon */
  readonly envMesh: THREE.Mesh;
  readonly horizon = new THREE.Color();
  /** average brightness of the dome now: how much light it gives next to another moment */
  level = 1;
  private at = new THREE.Vector2(0.31, 0.78);
  private uniforms = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
    cloudLit: { value: new THREE.Color() }, cloudShade: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunDisc: { value: new THREE.Color() }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, moonShine: { value: 0 },
    starFrame: { value: new THREE.Matrix3() }, night: { value: 0 }, twinkle: { value: 0 },
    veil: { value: 0 }, dust: { value: 0 }, storm: { value: 0 }, flash: { value: 0 }, bolt: { value: new THREE.Vector3(0, 1, 0) },
    noise: { value: noiseTexture() }, slide: { value: READS.map(() => new THREE.Vector2()) }, coverage: { value: 0.5 }, scale: { value: 1 }, seen: { value: 1 },
  };

  constructor() {
    const make = (env: boolean) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms, defines: env ? { ENV: 1 } : {},
      vertexShader: `varying vec3 vDir; void main() { vDir = position; 
        // centred on whichever camera is drawing, and always at the far plane
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }`,
      fragmentShader: /* glsl */`
        uniform vec3 zenith, horizon, glow, cloudLit, cloudShade, ground, sunDir, sunDisc, moonDir;
        uniform sampler2D noise; uniform vec2 slide[4]; uniform float coverage, scale, seen, night, moonShine, twinkle, veil, dust, storm, flash; uniform vec3 bolt; uniform mat3 starFrame;
        varying vec3 vDir;
        float density(vec2 p) { return texture2D(noise, p + slide[1]).r * 0.68 + texture2D(noise, p * 3.1 + slide[2]).r * 0.32; }
        #ifndef ENV
        vec3 hash(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        /** one star at most in each cell of a grid over the six faces of a cube round the star sphere */
        vec3 stars(vec3 s) {
          vec3 a = abs(s); vec2 uv; float face;
          if (a.z >= a.x && a.z >= a.y) { uv = s.xy / a.z; face = s.z > 0.0 ? 1.0 : 2.0; }
          else if (a.x >= a.y) { uv = s.yz / a.x; face = s.x > 0.0 ? 3.0 : 4.0; }
          else { uv = s.xz / a.y; face = s.y > 0.0 ? 5.0 : 6.0; }
          vec2 g = (uv + 1.0) * 52.0, cell = floor(g); vec3 r = hash(vec3(cell, face * 17.0));
          float m = max(0.0, r.z - 0.965) / 0.035, wide = max(0.05 + 0.05 * m, 0.9 * length(fwidth(vDir)) * 52.0);
          float dot_ = 1.0 - smoothstep(0.35 * wide, wide, length(g - cell - 0.2 - 0.6 * r.xy));
          float wink = 0.82 + 0.18 * sin(twinkle * (3.0 + 5.0 * r.x) + r.y * 40.0);
          return dot_ * wink * (0.12 + 1.5 * m * m * m) * step(0.965, r.z) * mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.7), r.x);
        }
        #endif
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0), toSun = max(dot(d, sunDir), 0.0), toMoon = max(dot(d, moonDir), 0.0);
          vec3 c = mix(horizon, zenith, 1.0 - pow(1.0 - h, 3.2));
          // the warm side of the sky: wide and low around the sun, not a white-out
          c += glow * (pow(toSun, 5.0) * 0.45 + pow(toSun, 48.0) * 0.55) * (1.0 - 0.5 * h);
          if (night > 0.0) {
            vec3 dark = mix(vec3(0.03, 0.05, 0.11), vec3(0.012, 0.022, 0.06), smoothstep(0.05, 0.6, h)) + vec3(0.22, 0.12, 0.06) * exp(-h * 9.0);
            dark += vec3(0.05, 0.065, 0.1) * moonShine * (0.18 + pow(toMoon, 24.0) * 0.6 + pow(toMoon, 600.0) * 1.8) * (1.0 - 0.7 * veil);
            // dust and low cloud send the town's light back down
            dark = mix(dark, vec3(0.085, 0.062, 0.042) * (0.7 + 0.9 * exp(-h * 3.0)), 0.75 * veil);
            c = mix(c, dark, night);
          }
          #ifndef ENV
            // the moon, a ball lit from where the sun is; bigger than life, as skies in pictures have it
            vec3 off = d - moonDir * toMoon; float r = length(off) / 0.0165, face = toMoon > 0.9 ? 1.0 - smoothstep(0.94, 1.0, r) : 0.0;
            if (night > 0.02 && face < 1.0) c += stars(starFrame * d) * night * night * smoothstep(0.06, 0.5, h) * (1.0 - face) * (1.0 - 0.55 * moonShine) * (1.0 - veil) * (1.0 - veil);
            if (face > 0.0) {
              vec3 ball = off / 0.0165 - moonDir * sqrt(max(0.0, 1.0 - r * r)), side = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
              float lit = smoothstep(-0.04, 0.22, dot(ball, sunDir)), sea = texture2D(noise, vec2(dot(off, side), dot(off, cross(moonDir, side))) * 7.0 + 0.23).r;
              c += vec3(1.0, 0.95, 0.86) * (0.62 + 0.5 * smoothstep(0.62, 0.36, sea)) * face * mix(0.3, 0.95, night) * lit * (1.0 - 0.72 * veil);
            }
          #endif
          if (d.y > 0.005) {
            vec2 p = d.xz / (d.y + 0.2) * 0.26;
            p += (texture2D(noise, p * 0.7 + slide[0]).r - 0.5) * 0.12; // break up the lattice
            // large banks with ragged edges, and clear sky between them
            float n = density(p), bank = texture2D(noise, p * 0.37 + slide[3]).r;
            float cover = smoothstep(1.0 - coverage, 1.3 - coverage, 0.5 + (n * 0.62 + bank * 0.38 - 0.47) * 2.6);
            // denser toward the sun = that side is in the cloud's own shade
            float lit = clamp(0.6 + (n - density(p + sunDir.xz * 0.03)) * 4.5 + toSun * 0.3 - (cover - 0.6) * 0.35, 0.0, 1.0);
            cover *= smoothstep(0.02, 0.14, d.y) * (1.0 - 0.88 * dust);
            vec3 cloud = mix(cloudShade, cloudLit, lit);
            // at night: lit by the moon from above and the town from below
            cloud += night * (vec3(0.042, 0.052, 0.07) * moonShine * (0.35 + 0.65 * lit) * (1.0 + 2.0 * pow(toMoon, 12.0)) + vec3(0.07, 0.042, 0.024) * exp(-h * 2.5));
            // under a thunderstorm the deck hangs in dark and light folds
            cloud *= 1.0 - storm * smoothstep(0.62, 0.36, bank * 0.7 + n * 0.3) * 0.5;
            cloud += flash * vec3(0.8, 0.9, 1.18) * mix(1.0, 0.5, night) * (0.1 + 1.5 * pow(max(dot(d, bolt), 0.0), 9.0)) * (0.3 + 1.2 * n);
            c = mix(c, cloud, cover * 0.9);
            #ifndef ENV
              c += sunDisc * smoothstep(0.99985 - 0.0001 * dust, 0.99995, toSun) * (1.0 - cover * 0.9);
            #endif
          }
          #ifdef ENV
            c = mix(c, ground, smoothstep(0.02, -0.06, d.y));
          #endif
          #ifdef ENV
            gl_FragColor = vec4(c * scale, 1.0);
          #else
            gl_FragColor = vec4(c * scale * seen, 1.0);
          #endif
        }`,
    });
    const geo = new THREE.SphereGeometry(1, 48, 24);
    this.mesh = new THREE.Mesh(geo, make(false)); this.envMesh = new THREE.Mesh(geo, make(true));
    this.mesh.renderOrder = 6; // after all solid geometry: only visible sky is shaded
    this.mesh.frustumCulled = this.envMesh.frustumCulled = false;
    this.slide(0);
  }

  /** Move the clouds by some hours of wind: from the south-west, as it blows here most of the year. */
  private slide(hours: number) {
    this.at.x -= 0.82 * DRIFT * hours; this.at.y += 0.57 * DRIFT * hours;
    READS.forEach(([freq, rate, start], i) => this.uniforms.slide.value[i].set((this.at.x * freq * rate + start) % 1, (this.at.y * freq * rate + start) % 1));
  }

  /** How much cloud stands in a direction, 0..1: the same sum as the shader's. */
  cloudAt(d: { x: number; y: number; z: number }) {
    if (d.y <= 0.02) return 0;
    const u = this.uniforms, s = u.slide.value, k = 0.26 / (d.y + 0.2), read = (i: number, x: number, y: number) => noiseAt(x * READS[i][0] + s[i].x, y * READS[i][0] + s[i].y);
    const w = (read(0, d.x * k, d.z * k) - 0.5) * 0.12, x = d.x * k + w, y = d.z * k + w;
    const n = read(1, x, y) * 0.68 + read(2, x, y) * 0.32, c = u.coverage.value;
    return THREE.MathUtils.smoothstep(0.5 + (n * 0.62 + read(3, x, y) * 0.38 - 0.47) * 2.6, 1 - c, 1.3 - c) * THREE.MathUtils.smoothstep(d.y, 0.02, 0.14) * 0.9;
  }

  private tint = new THREE.Color();
  update(s: SkyState) {
    const u = this.uniforms, e = s.sun.y;
    let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1][0]) i++;
    const [e0, a] = KEYS[i], [e1, b] = KEYS[i + 1], t = THREE.MathUtils.smoothstep(e, e0, e1);
    for (const k of ['zenith', 'horizon', 'glow', 'cloudLit', 'cloudShade'] as const)
      u[k].value.setRGB(...(a[k].map((v, j) => v + (b[k][j] - v) * t) as [number, number, number]));
    // the weather repaints the dome: flat grey under rain, straw-coloured with dust, bleached in the heat
    const day = THREE.MathUtils.smoothstep(e, -0.14, 0.24), to = (c: THREE.Color, r: number, g: number, b: number, k: number) => c.lerp(this.tint.setRGB(r * day, g * day, b * day), k);
    if (s.heat > 0) { to(u.zenith.value, 0.3, 0.45, 0.66, s.heat * 0.55); to(u.horizon.value, 0.9, 0.87, 0.78, s.heat * 0.7); to(u.cloudLit.value, 1.08, 1.05, 1, s.heat * 0.5); u.glow.value.lerp(this.tint.setRGB(0.5, 0.47, 0.38), s.heat * 0.5 * day); }
    if (s.dust > 0) { const k = s.dust * 0.94; to(u.zenith.value, 0.46, 0.42, 0.36, k); to(u.horizon.value, 0.7, 0.61, 0.48, k); to(u.cloudLit.value, 0.66, 0.6, 0.5, k); to(u.cloudShade.value, 0.5, 0.45, 0.38, k); u.glow.value.lerp(this.tint.setRGB(0.42, 0.33, 0.2).multiplyScalar(day), k); }
    if (s.gloom > 0) {
      const g = s.gloom, d = 1 - 0.46 * s.storm; u.glow.value.multiplyScalar(1 - 0.97 * g);
      to(u.zenith.value, 0.33 * d, 0.36 * d, 0.4 * d, g); to(u.horizon.value, 0.5 - 0.1 * s.storm, 0.53 - 0.09 * s.storm, 0.56 - 0.09 * s.storm, g); to(u.cloudLit.value, 0.53 * d, 0.56 * d, 0.6 * d, g); to(u.cloudShade.value, 0.27 * d, 0.3 * d, 0.34 * d, g);
    }
    u.veil.value = Math.max(s.gloom, s.dust * 0.92); u.dust.value = s.dust; u.storm.value = s.storm; u.flash.value = s.flash; u.bolt.value.copy(s.bolt);
    u.sunDir.value.copy(s.sun); u.moonDir.value.copy(s.moon); u.moonShine.value = s.moonShine; u.ground.value.copy(s.ground); u.scale.value = s.scale; u.seen.value = 1 / (1 + 0.7 * Math.max(0, s.exposure - 1) * (1 - THREE.MathUtils.smoothstep(-e, 0.02, 0.2)));
    u.starFrame.value.set(...(s.stars as [number, number, number, number, number, number, number, number, number]));
    u.night.value = THREE.MathUtils.smoothstep(-e, 0.0, 0.17);
    const disc = THREE.MathUtils.smoothstep(e, -0.04, 0.02) * 7 * (1 - 0.86 * s.dust) * (1 - s.gloom); // through dust it is a pale coin you can look at
    u.sunDisc.value.setRGB(disc, disc * THREE.MathUtils.lerp(0.55, 0.95, THREE.MathUtils.smoothstep(e, 0.05, 0.4)), disc * THREE.MathUtils.lerp(0.2, 0.85, THREE.MathUtils.smoothstep(e, 0.05, 0.4)));
    // clouds move with the clock
    if (s.hours > 0) { this.slide(Math.min(s.hours, 30)); u.twinkle.value = (u.twinkle.value + Math.min(s.hours, 0.01) * 60) % 1000; }
    this.horizon.copy(u.horizon.value).lerp(u.cloudShade.value, 0.15).multiplyScalar(s.scale * u.seen.value);
    const cover = (u.coverage.value = THREE.MathUtils.lerp(s.coverage, 1.45, s.gloom)); const share = THREE.MathUtils.clamp(cover * 1.3 - 0.35, 0, 1);
    this.level = (luma(u.zenith.value) * 0.45 + luma(u.horizon.value) * 0.55) * (1 - share) + (luma(u.cloudLit.value) + luma(u.cloudShade.value)) * 0.5 * share + 0.012;
  }
}
