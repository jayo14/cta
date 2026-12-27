import * as THREE from 'three';
import { clamp } from '../core/math';

/** What a puff is made of and how it moves. */
export interface Puff {
  shape?: 'puff' | 'flame' | 'streak' | 'burst';
  /** colour of the smoke in full daylight, and how much of what is behind it a puff hides at its thickest */
  tint?: [number, number, number]; thick: number;
  /** 0 cold, 1 white hot, and the seconds in which it cools to a third */
  heat?: number; cool?: number;
  life: number; from: number; to: number;
  /** upward speed at first (m/s), and the speed hot air ends up rising at */
  up: number; rise?: number;
  /** how fast it is slowed down by the air, how far its own speed varies (m/s), how much of the wind it takes, and its weight (0 floats, 1 falls) */
  drag: number; stray: number; wind?: number; weight?: number;
}

/**
 * The puffs a fire is made of. Smoke is soot seen in daylight: a tenth of the light at most comes back from black
 * smoke, two thirds from steam. A flame gives light and hides nearly nothing.
 */
export const PUFFS = {
  /** a hurt engine: first thin and pale, then oily and black */
  haze: { tint: [0.6, 0.6, 0.61], thick: 0.5, life: 2.4, from: 0.28, to: 2, up: 1.1, rise: 1.25, drag: 1.3, stray: 0.35, wind: 0.75 },
  soot: { tint: [0.05, 0.048, 0.046], thick: 0.78, life: 3.1, from: 0.35, to: 2.7, up: 1.6, rise: 2.1, drag: 1.1, stray: 0.45, wind: 0.8 },
  flame: { shape: 'flame', thick: 0.1, heat: 1, cool: 0.42, life: 0.62, from: 0.55, to: 0.85, up: 1.6, rise: 3.4, drag: 1.6, stray: 0.4, wind: 0.35 },
  /** an explosion: the ball of fire, and the black column that follows it up */
  ball: { tint: [0.06, 0.055, 0.052], thick: 0.96, heat: 1.35, cool: 0.62, life: 3, from: 1.5, to: 5.2, up: 1.2, rise: 2.4, drag: 2.7, stray: 1.4, wind: 0.6 },
  column: { tint: [0.06, 0.056, 0.053], thick: 0.85, life: 5.2, from: 1.1, to: 5.6, up: 3, rise: 2.7, drag: 0.8, stray: 0.7, wind: 0.95 },
  burst: { shape: 'burst', thick: 0, heat: 1.7, cool: 0.05, life: 0.09, from: 7, to: 9.5, up: 0, drag: 0, stray: 0 },
  /** dust driven over the ground by the blast, or knocked up by something that lands */
  dust: { tint: [0.4, 0.31, 0.23], thick: 0.26, life: 2.3, from: 0.8, to: 4, up: 0.2, rise: 0.1, drag: 3, stray: 1.2, wind: 0.4 },
  spark: { shape: 'streak', thick: 0, heat: 1.15, cool: 0.8, life: 1, from: 0.03, to: 0.022, up: 0, drag: 0.5, stray: 0.6, weight: 1 },
  /** a glowing flake on its way up over a fire */
  ember: { shape: 'streak', thick: 0, heat: 0.75, cool: 1.6, life: 2, from: 0.022, to: 0.012, up: 2.2, rise: 2.4, drag: 0.8, stray: 1.4, wind: 0.9 },
} satisfies Record<string, Puff>;
export type PuffKind = keyof typeof PUFFS;

const SHAPE = { puff: 0, flame: 1, streak: 2, burst: 3 } as const;
interface Live { k: Puff; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; spin: number; turn: number; seed: number; dim: number; tint: readonly number[]; far: number }

/** Light in the air: what puffs are lit by. */
export interface Lit { toSun: THREE.Vector3; sun: THREE.Color; sky: THREE.Color }

/**
 * Smoke, fire and sparks for anything that burns. Every puff is one square that faces the camera, all are drawn in one
 * go from far to near, and one kind of blending does for both: what a puff gives off is added, what it is thick with
 * covers what is behind. The shape comes out of a noise picture that eats into the puff from the edge as it gets older.
 */
export class Fumes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private pool: Live[] = [];
  private readonly a: Record<'spot' | 'tint' | 'look' | 'axis', THREE.InstancedBufferAttribute>;
  /** where something burns, and how brightly: it lights the smoke round it */
  private fires: { x: number; y: number; z: number; glow: number }[] = [];
  /** the wind (m/s) */
  readonly wind = new THREE.Vector2();

  constructor(scene: THREE.Object3D, private most = 700, private rnd: () => number = Math.random) {
    const g = new THREE.InstancedBufferGeometry(), at = (n: string) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute(n, b); return b; };
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    this.a = { spot: at('spot'), tint: at('tint'), look: at('look'), axis: at('axis') }; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), noise: { value: billows() }, toSun: { value: new THREE.Vector3(0, 1, 0) }, sun: { value: new THREE.Color(1, 1, 1) }, sky: { value: new THREE.Color(0.5, 0.6, 0.7) }, pixel: { value: 0.0015 } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.name = 'fumes'; scene.add(this.mesh); // always in the scene, if only with nothing to draw: the first smoke must not hold the picture up
  }

  get count() { return this.pool.length; }

  /** Let go of `many` puffs on average (a fraction is a chance), within `about` metres of a place, moving along with `with`. `grow` makes them larger, `dim` fainter. */
  give(kind: PuffKind | Puff, at: { x: number; y: number; z: number }, many = 1, o: { along?: { x: number; y: number; z: number }; about?: number; grow?: number; dim?: number; tint?: readonly number[] } = {}) {
    const k: Puff = typeof kind === 'string' ? PUFFS[kind] : kind, r = this.rnd, s = () => r() + r() - 1, about = o.about ?? 0.15, v = o.along;
    for (let n = Math.floor(many + r()); n > 0; n--) {
      if (this.pool.length >= this.most) this.pool.shift();
      this.pool.push({ k, x: at.x + s() * about, y: at.y + s() * about * 0.6, z: at.z + s() * about, vx: (v?.x ?? 0) + s() * k.stray, vy: (v?.y ?? 0) + k.up * (0.7 + 0.6 * r()) + s() * k.stray * 0.5, vz: (v?.z ?? 0) + s() * k.stray,
        age: 0, life: k.life * (0.7 + 0.6 * r()), size: (0.75 + 0.5 * r()) * (o.grow ?? 1), spin: k.shape === 'flame' ? s() * 0.3 : r() * 6.28, turn: k.shape === 'flame' ? 0 : s() * 0.5, seed: r(), dim: o.dim ?? 1, tint: o.tint ?? k.tint ?? [0, 0, 0], far: 0 });
    }
  }

  /** Something burns here this frame: smoke near by is lit by it. */
  fire(at: { x: number; y: number; z: number }, glow: number) { this.fires.push({ x: at.x, y: at.y, z: at.z, glow }); }

  update(dt: number, camera: THREE.PerspectiveCamera, lit: Lit) {
    const p = this.pool, w = this.wind; let n = 0;
    for (const q of p) {
      if ((q.age += dt) >= q.life) continue; const k = q.k, slow = Math.exp(-k.drag * dt), warm = k.rise ?? 0, push = k.wind ?? 0;
      // the air brakes it towards the speed of the wind and of rising heat
      q.vx = w.x * push + (q.vx - w.x * push) * slow; q.vz = w.y * push + (q.vz - w.y * push) * slow;
      if (k.weight) q.vy -= 9.81 * k.weight * dt; else q.vy = warm + (q.vy - warm) * slow;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.spin += q.turn * dt;
      if (q.y < 0.03) { q.y = 0.03; if (k.weight) { q.vy = Math.abs(q.vy) * 0.35; q.vx *= 0.6; q.vz *= 0.6; } else q.vy = Math.max(0, q.vy); }
      p[n++] = q;
    }
    p.length = n; const g = this.mesh.geometry; g.instanceCount = n; if (!n) { this.fires.length = 0; return; }

    const e = camera.matrixWorld.elements, ex = e[12], ey = e[13], ez = e[14], fx = -e[8], fy = -e[9], fz = -e[10];
    for (const q of p) q.far = (q.x - ex) * fx + (q.y - ey) * fy + (q.z - ez) * fz;
    p.sort((a, b) => b.far - a.far); // each covers what is behind it, so the far ones go first
    const spot = this.a.spot.array as Float32Array, tint = this.a.tint.array as Float32Array, look = this.a.look.array as Float32Array, axis = this.a.axis.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const q = p[i], k = q.k, t = q.age / q.life, o = i * 4, shape = SHAPE[k.shape ?? 'puff'], grown = 1 - (1 - t) * (1 - t), size = (k.from + (k.to - k.from) * grown) * q.size;
      spot[o] = q.x; spot[o + 1] = q.y + (shape < 2 ? size * 0.18 : 0); spot[o + 2] = q.z; spot[o + 3] = size * (shape === 2 ? 1 : 0.5);
      let glow = 0; if (shape === 0) for (const f of this.fires) { const dx = q.x - f.x, dy = q.y - f.y, dz = q.z - f.z; glow += f.glow / (1 + (dx * dx + dy * dy + dz * dz) * 0.55); }
      tint[o] = q.tint[0]; tint[o + 1] = q.tint[1]; tint[o + 2] = q.tint[2]; tint[o + 3] = k.thick * q.dim;
      look[o] = (k.heat ?? 0) * Math.exp(-q.age / (k.cool ?? 1)) * (shape === 0 ? 1 : q.dim); look[o + 1] = t; look[o + 2] = q.spin; look[o + 3] = shape + 0.15 + q.seed * 0.7;
      if (shape === 2) { axis[o] = q.vx * 0.022; axis[o + 1] = q.vy * 0.022; axis[o + 2] = q.vz * 0.022; axis[o + 3] = 0; } else { axis[o] = axis[o + 1] = axis[o + 2] = 0; axis[o + 3] = glow; }
    }
    for (const b of Object.values(this.a)) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
    const u = this.mesh.material.uniforms; (u.toSun.value as THREE.Vector3).copy(lit.toSun).transformDirection(camera.matrixWorldInverse); (u.sun.value as THREE.Color).copy(lit.sun); (u.sky.value as THREE.Color).copy(lit.sky);
    u.pixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / 900; this.fires.length = 0;
  }

  clear() { this.pool.length = this.mesh.geometry.instanceCount = 0; }
}

const VERTEX = /* glsl */ `
attribute vec4 spot, tint, look, axis; uniform float pixel;
varying vec2 vAt; varying vec4 vTint, vLook; varying float vGlow, vHigh, vClose;
#include <fog_pars_vertex>
void main() {
  vAt = position.xy; vTint = tint; vLook = look; vGlow = axis.w;
  vec4 mvPosition = viewMatrix * vec4(spot.xyz, 1.0); float shape = floor(look.w), size = spot.w, away = -mvPosition.z; vec2 q;
  if (shape == 2.0) { // drawn out along the way it flies, never thinner than a pixel
    vec2 way = (mat3(viewMatrix) * axis.xyz).xy; float l = length(way); vec2 d = l > 1e-4 ? way / l : vec2(1.0, 0.0); float thin = max(size, pixel * away * 1.3);
    q = d * (l + thin) * position.y + vec2(d.y, -d.x) * thin * position.x; // (this way round, or its back would face the camera)
  } else {
    float s = sin(look.z), c = cos(look.z); q = mat2(c, s, -s, c) * position.xy * size;
    // drawn a little nearer than it is, so it does not cut into the thing it comes from
    mvPosition.xyz *= 1.0 - min(0.4, size * 0.55 / max(0.01, length(mvPosition.xyz)));
  }
  vHigh = spot.y + dot(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) , vec3(0.0, 1.0, 0.0)) * q.y; // metres over the ground
  mvPosition.xy += q; vClose = smoothstep(0.25, 0.9 + size * 0.7, away);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D noise; uniform vec3 toSun, sun, sky;
varying vec2 vAt; varying vec4 vTint, vLook; varying float vGlow, vHigh, vClose;
#include <common>
#include <fog_pars_fragment>
// what something this hot gives off: dull red, orange, yellow, nearly white
vec3 burn(float t) { t = max(t, 0.0); return vec3(1.0, 0.13 + 0.47 * smoothstep(0.2, 1.1, t), 0.012 + 0.3 * smoothstep(0.55, 1.35, t)) * t * t * t * 7.0; }
float lumps(vec2 p, vec2 o, float age) { return texture2D(noise, p * 0.2 + o + vec2(0.0, -age * 0.05)).r * 0.74 + texture2D(noise, p * 0.55 + o.yx * 1.7 + vec2(0.0, -age * 0.1)).g * 0.36; }
void main() {
  float heat = vLook.x, age = vLook.y, shape = floor(vLook.w), seed = (vLook.w - shape - 0.15) / 0.7; vec2 p = vAt, o = vec2(fract(seed * 7.13), fract(seed * 31.7)); vec4 c;
  if (shape == 2.0) { float x = 1.0 - abs(p.x), y = 1.0 - abs(p.y); c = vec4(burn(heat) * x * sqrt(max(y, 0.0)) * 3.0 * (1.0 - age * age), 0.0); }
  else if (shape == 3.0) { // the first instant: a star of white fire
    float r = length(p), a = atan(p.y, p.x) / 6.2832, s = texture2D(noise, vec2(a * 1.5 + seed, seed)).g; s = 0.22 + 0.78 * s * s; c = vec4(burn(heat) * smoothstep(s, 0.0, r) * 1.6, 0.0);
  }
  else if (shape == 1.0) { // a tongue of flame: narrow at the tip, its noise streaming upwards
    p.x *= 1.0 + 0.75 * max(p.y + 0.2, 0.0); float r = length(p * vec2(1.25, 1.0));
    float n = texture2D(noise, p * vec2(0.34, 0.2) + o + vec2(0.0, -age * 0.34)).r * 0.6 + texture2D(noise, p * vec2(0.8, 0.42) + o.yx + vec2(0.0, -age * 0.6)).g * 0.6;
    float d = (1.0 - r) * 1.15 + (n - 0.62) * 1.35 - 0.1 - age * 0.45, on = smoothstep(0.0, 0.42, d) * smoothstep(1.0, 0.7, r); on *= smoothstep(0.0, 0.12, age) * (1.0 - age * age);
    c = vec4(burn(heat * (0.42 + 0.75 * d)) * on * 0.62, on * vTint.a);
  } else {
    float r = length(p), n = lumps(p, o, age), eaten = 0.16 + age * 0.3, d = (1.0 - r) * 1.2 + (n - 0.6) * 1.35 - eaten;
    float a = smoothstep(0.0, mix(0.34, 0.95, age), d) * smoothstep(1.0, 0.72, r) * vTint.a * smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.45, age); if (a < 0.003) discard;
    // light from the sun finds its way in on one side; the difference in depth towards it says how much
    vec2 l = toSun.xy * 0.2; float dl = (1.0 - length(p + l)) * 1.2 + (lumps(p + l, o, age) - 0.6) * 1.35 - eaten, side = clamp(0.5 + (d - dl) * 1.5 + toSun.z * 0.18, 0.0, 1.0), up = 0.5 + 0.5 * p.y;
    vec3 light = sun * mix(0.42, side * 1.25, clamp(vTint.a * 1.2, 0.0, 1.0)) + sky * (0.45 + 0.55 * up) + vec3(1.0, 0.36, 0.07) * vGlow * (0.4 + 0.9 * (1.0 - up)) * (0.35 + d * 0.8);
    // and while it is hot it glows from inside, brightest in the thick of the lumps
    float hot = heat * clamp(n * 2.3 - 0.62 - r * 0.45, 0.0, 1.35);
    c = vec4(vTint.rgb * light * a + burn(hot) * a, a * (1.0 - 0.3 * clamp(hot, 0.0, 1.0)));
  }
  c *= vClose; if (shape < 2.0) c *= smoothstep(0.0, 0.28, vHigh);
  #ifdef USE_FOG
    float far = smoothstep(fogNear, fogFar, vFogDepth); c.rgb = mix(c.rgb, fogColor * c.a, far);
  #endif
  gl_FragColor = c;
}`;

let picture: THREE.DataTexture | null = null;
/** Noise that runs on over its edges: in red round lumps like a cauliflower's, in green fine wisps. Made once. */
export function billows(S = 256) {
  if (picture) return picture;
  const hash = (x: number, y: number, s: number) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mod = (a: number, n: number) => ((a % n) + n) % n, ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const cells = (u: number, v: number, n: number, s: number) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let best = 9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = mod(i + a, n), q = mod(j + b, n), dx = i + a + hash(p, q, s) - x, dy = j + b + hash(p, q, s + 9) - y; best = Math.min(best, dx * dx + dy * dy); } return 1 - Math.min(1, Math.sqrt(best)); };
  const value = (u: number, v: number, n: number, s: number) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), f = ease(x - i), g = ease(y - j), at = (a: number, b: number) => hash(mod(i + a, n), mod(j + b, n), s), t = at(0, 0) + (at(1, 0) - at(0, 0)) * f, w = at(0, 1) + (at(1, 1) - at(0, 1)) * f; return t + (w - t) * g; };
  const d = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, o = (j * S + i) * 4;
    d[o] = clamp(cells(u, v, 5, 1) * 0.55 + cells(u, v, 11, 2) * 0.3 + cells(u, v, 23, 3) * 0.15, 0, 1) * 255; d[o + 1] = clamp((value(u, v, 8, 4) * 0.5 + value(u, v, 17, 5) * 0.28 + value(u, v, 37, 6) * 0.22 - 0.5) * 1.6 + 0.5, 0, 1) * 255; d[o + 3] = 255;
  }
  picture = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); picture.wrapS = picture.wrapT = THREE.RepeatWrapping; picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true; picture.needsUpdate = true; return picture;
}
