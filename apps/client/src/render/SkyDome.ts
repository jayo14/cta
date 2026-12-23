import * as THREE from 'three';

/** Tileable cloud noise: five octaves of value noise, one byte per texel. */
let shared: THREE.DataTexture | undefined;
export function noiseTexture() { return (shared ??= makeNoise(256)); }
function makeNoise(size: number) {
  const data = new Uint8Array(size * size);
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
  const t = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Colours are linear and relative to the renderer's exposure: a sunlit white wall at noon is about 1. */
interface SkyKey { zenith: number[]; horizon: number[]; glow: number[]; cloudLit: number[]; cloudShade: number[] }
const KEYS: [elevation: number, key: SkyKey][] = [
  [-0.1, { zenith: [0.012, 0.02, 0.05], horizon: [0.1, 0.07, 0.08], glow: [0.1, 0.05, 0.03], cloudLit: [0.08, 0.06, 0.07], cloudShade: [0.03, 0.035, 0.05] }],
  [0.0, { zenith: [0.07, 0.11, 0.24], horizon: [0.5, 0.27, 0.19], glow: [0.95, 0.34, 0.08], cloudLit: [1.05, 0.4, 0.16], cloudShade: [0.2, 0.15, 0.2] }],
  [0.14, { zenith: [0.13, 0.23, 0.42], horizon: [0.8, 0.5, 0.29], glow: [0.95, 0.46, 0.13], cloudLit: [1.35, 0.64, 0.24], cloudShade: [0.33, 0.25, 0.29] }],
  [0.4, { zenith: [0.13, 0.29, 0.6], horizon: [0.58, 0.66, 0.72], glow: [0.35, 0.28, 0.18], cloudLit: [1.0, 0.94, 0.84], cloudShade: [0.5, 0.54, 0.6] }],
  [0.8, { zenith: [0.1, 0.27, 0.62], horizon: [0.5, 0.66, 0.8], glow: [0.2, 0.2, 0.18], cloudLit: [1.0, 1.0, 1.0], cloudShade: [0.55, 0.61, 0.69] }],
];

/**
 * The sky as an art-directed gradient with lit clouds. A physical sky's brightness near the sun is
 * hundreds of times the rest of the dome; scaling that down to stop it clipping also removed the
 * light it gives to shaded surfaces. Here every colour is bounded, so the same dome can be looked at
 * and used, at full strength, as the light source for shadows.
 */
export class SkyDome {
  readonly mesh: THREE.Mesh;
  /** the same sky for lighting only: no sun disc, and a lit ground below the horizon */
  readonly envMesh: THREE.Mesh;
  readonly horizon = new THREE.Color();
  private uniforms = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
    cloudLit: { value: new THREE.Color() }, cloudShade: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunDisc: { value: new THREE.Color() },
    noise: { value: noiseTexture() }, drift: { value: 0 }, coverage: { value: 0.5 }, scale: { value: 1 },
  };

  constructor() {
    const make = (env: boolean) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms, defines: env ? { ENV: 1 } : {},
      vertexShader: `varying vec3 vDir; void main() { vDir = position; 
        // centred on whichever camera is drawing, and always at the far plane
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }`,
      fragmentShader: `
        uniform vec3 zenith, horizon, glow, cloudLit, cloudShade, ground, sunDir, sunDisc;
        uniform sampler2D noise; uniform float drift, coverage, scale;
        varying vec3 vDir;
        float density(vec2 p) { return texture2D(noise, p).r * 0.68 + texture2D(noise, p * 3.1 + 0.37).r * 0.32; }
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0), toSun = max(dot(d, sunDir), 0.0);
          vec3 c = mix(horizon, zenith, 1.0 - pow(1.0 - h, 3.2));
          // the warm side of the sky: wide and low around the sun, not a white-out
          c += glow * (pow(toSun, 5.0) * 0.45 + pow(toSun, 48.0) * 0.55) * (1.0 - 0.5 * h);
          if (d.y > 0.005) {
            vec2 p = d.xz / (d.y + 0.2) * 0.26 + vec2(drift, drift * 0.35);
            p += (texture2D(noise, p * 0.7 + 0.19).rg - 0.5).rr * 0.12; // break up the lattice
            // large banks with ragged edges, and clear sky between them
            float n = density(p), bank = texture2D(noise, p * 0.37 + 0.61).r;
            float cover = smoothstep(1.0 - coverage, 1.3 - coverage, 0.5 + (n * 0.62 + bank * 0.38 - 0.47) * 2.6);
            // denser toward the sun = that side is in the cloud's own shade
            float lit = clamp(0.6 + (n - density(p + sunDir.xz * 0.03)) * 4.5 + toSun * 0.3 - (cover - 0.6) * 0.35, 0.0, 1.0);
            cover *= smoothstep(0.02, 0.14, d.y);
            c = mix(c, mix(cloudShade, cloudLit, lit), cover * 0.9);
            #ifndef ENV
              c += sunDisc * smoothstep(0.99985, 0.99995, toSun) * (1.0 - cover * 0.9);
            #endif
          }
          #ifdef ENV
            c = mix(c, ground, smoothstep(0.02, -0.06, d.y));
          #endif
          gl_FragColor = vec4(c * scale, 1.0);
        }`,
    });
    const geo = new THREE.SphereGeometry(1, 48, 24);
    this.mesh = new THREE.Mesh(geo, make(false)); this.envMesh = new THREE.Mesh(geo, make(true));
    this.mesh.renderOrder = 6; // after all solid geometry: only visible sky is shaded
    this.mesh.frustumCulled = this.envMesh.frustumCulled = false;
  }

  /** `ground`: light coming back off the ground, for the lower half of the environment map. */
  update(sunDir: THREE.Vector3, hour: number, ground: THREE.Color, scale = 1) {
    const u = this.uniforms, e = sunDir.y;
    let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1][0]) i++;
    const [e0, a] = KEYS[i], [e1, b] = KEYS[i + 1], t = THREE.MathUtils.smoothstep(e, e0, e1);
    for (const k of ['zenith', 'horizon', 'glow', 'cloudLit', 'cloudShade'] as const)
      u[k].value.setRGB(...(a[k].map((v, j) => v + (b[k][j] - v) * t) as [number, number, number]));
    u.sunDir.value.copy(sunDir); u.ground.value.copy(ground); u.scale.value = scale;
    const disc = THREE.MathUtils.smoothstep(e, -0.04, 0.02) * 7;
    u.sunDisc.value.setRGB(disc, disc * THREE.MathUtils.lerp(0.55, 0.95, THREE.MathUtils.smoothstep(e, 0.05, 0.4)), disc * THREE.MathUtils.lerp(0.2, 0.85, THREE.MathUtils.smoothstep(e, 0.05, 0.4)));
    u.drift.value = hour * 0.02; u.coverage.value = 0.56 + 0.06 * Math.sin(hour * 0.7);
    this.horizon.copy(u.horizon.value).lerp(u.cloudShade.value, 0.15).multiplyScalar(scale);
  }
}
