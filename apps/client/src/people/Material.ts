import * as THREE from 'three';
import { HAIR_UV, UV } from './Library';
import { PERSON } from './Assemble';
import type { Layers } from './Layers';

/** Names of the uniforms everybody shares. */
export const people = {
  pCloth: { value: null as THREE.Texture | null }, pFace: { value: null as THREE.Texture | null }, pPrint: { value: null as THREE.Texture | null },
  /** seconds, for blinking; how much daylight there is; where the hair pictures start */
  pTime: { value: 0 }, pDay: { value: 1 }, pHair: { value: 0 },
};

const VERTEX = /* glsl */`
  attribute vec2 pUv, pMetre; attribute vec4 pInfo, pAux; attribute vec4 pBlink, pTalk;
  varying vec2 vPuv, vPm; varying vec3 vPaux;
  flat varying vec4 f0, f1, f2, f3, f4, f5, f6; flat varying ivec2 fKind;
  uniform float pTime;
  AT`;
const LIVE = 'vec4 pAt(int k) { return texelFetch(boneTexture, ivec2(k & 15, k >> 4), 0); }';
/** for people drawn in bulk: a sheet with one row of colours per person */
const FROZEN = `uniform highp sampler2D pSheet; attribute float aRow; vec4 pAt(int k) { return texelFetch(pSheet, ivec2(k - ${PERSON}, int(aRow)), 0); }`;

const FRAGMENT = /* glsl */`
  varying vec2 vPuv, vPm; varying vec3 vPaux;
  flat varying vec4 f0, f1, f2, f3, f4, f5, f6; flat varying ivec2 fKind;
  uniform highp sampler2DArray pCloth, pFace, pPrint; uniform float pDay, pHair;
  float pRough = 0.8, pMetal = 0.0, pGlow = 0.0, pHairy = 0.0; vec2 pBump = vec2(0.0), pS0, pS1;
  /** how the cloth, the skin or a lock lies: its picture's gradients along the screen */
  float pPick(vec4 t, float code) { int c = int(mod(code, 4.0)); return c == 0 ? t.r : c == 1 ? t.g : c == 2 ? t.b : t.a; }
  vec4 pTex(sampler2DArray s, vec2 uv, float layer, vec2 dx, vec2 dy) { return textureGrad(s, vec3(uv, layer), dx, dy); }`;

const COLOUR = /* glsl */`
  vec2 dx = dFdx(vPuv), dy = dFdy(vPuv), mx = dFdx(vPm), my = dFdy(vPm); vec3 c = vec3(0.0); pS0 = dx; pS1 = dy; int kind = fKind.x;
  if (kind == 0) { // cloth
    vec4 t = pTex(pCloth, vPuv, f0.w, dx, dy); pBump = t.xy * 2.0 - 1.0; c = f0.rgb; pRough = f3.w;
    if (f1.w > -0.5) { vec4 p = pTex(pPrint, vec2(vPm.x, -vPm.y) / f2.w, f1.w, mx / f2.w, my / f2.w); c = mix(mix(c, f1.rgb, p.r), f2.rgb, p.g) * (p.b * 2.0); }
    if (f5.w > -0.5) { vec2 q = vec2(0.5) + vec2(vPm.x - f5.x, f5.y - vPm.y) / f5.z; if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) { vec4 p = pTex(pPrint, q, f5.w, mx / f5.z, my / f5.z); c = mix(mix(c, f4.rgb, p.r), f6.rgb, p.g); } }
    c = mix(c, f3.rgb, t.w);
    if (f4.w > 0.5) { // market nylon: one sees half through it, and it shines
      ivec2 g = ivec2(gl_FragCoord.xy); if (((g.x + g.y) & 1) == 0 && t.w < 0.4) discard; pRough = 0.22;
    }
    if (!gl_FrontFacing) pGlow = 0.22; // some light comes through cloth: the inside of a collar is never black
    c *= pow(t.z * 1.25, 1.0 + 1.6 * dot(c, vec3(0.33))); // folds, collars and seams have to show on white cloth too
  } else if (kind == 1) { // face: skin, make-up, lips, brows, beard, and the scalp with its hairline
    vec4 t = pTex(pFace, vPuv, f0.w, dx, dy); float s = t.z * 1.25; pBump = t.xy * 2.0 - 1.0; pRough = 0.47; c = f0.rgb * pow(vec3(s), vec3(0.85, 1.05, 1.15)); pGlow = 0.15;
    if (f5.w > 0.001) { vec4 k = pTex(pFace, vPuv, f6.x, dx, dy); c = mix(c, f5.rgb * s, k.b * floor(f5.w) / 100.0); c *= 1.0 + 0.45 * k.a * f6.y; c = mix(c, f4.rgb * s, k.g * f4.w); c = mix(c, vec3(0.004, 0.003, 0.003), k.r * f6.z); pRough -= 0.12 * k.a * f6.y; }
    float lip = smoothstep(0.07, 0.16, t.w), middle = smoothstep(0.22, 0.46, t.w); if (lip > 0.0) { c = mix(c, mix(f2.rgb, f1.rgb, middle) * pow(s, 1.1), lip); pRough = mix(pRough, mix(0.50, 0.36, f1.w), lip); }
    float b = pPick(pTex(pFace, vPuv, floor(f3.w / 4.0), dx, dy), f3.w); c = mix(c, f3.rgb, b * 0.9);
    if (f2.w > -0.5) { float d = pPick(pTex(pFace, vPuv, floor(f2.w / 4.0), dx, dy), f2.w) * f6.w; c = mix(c, f3.rgb, d * 0.93); pRough = mix(pRough, 0.8, d); }
    if (fKind.y >= 0 && all(greaterThan(vPm, vec2(0.0))) && all(lessThan(vPm, vec2(1.0)))) {
      vec4 h = pTex(pCloth, vPm, float(fKind.y), mx, my); c = mix(c, vec3(vPaux) * h.z * 1.25, h.w); pRough = mix(pRough, 0.55, h.w); if (h.w > 0.5) { pBump = h.xy * 2.0 - 1.0; pS0 = mx; pS1 = my; }
    }
  } else if (kind == 8) { // the women's faces: pictures that say how much lighter or darker than her skin each place is (f0.w and f2.x, mixed by f2.y); what all share is in f2.w: relief, lips, baby hairs
    vec3 r = pTex(pFace, vPuv, f0.w, dx, dy).rgb; if (f2.y > 0.02) r = mix(r, pTex(pFace, vPuv, f2.x, dx, dy).rgb, f2.y); r *= r * 2.4; vec4 q = pTex(pFace, vPuv, f2.w, dx, dy); float l = dot(r, vec3(0.3, 0.59, 0.11));
    pBump = (q.xy * 2.0 - 1.0) * 0.8; c = f0.rgb * r; pRough = mix(0.50, 0.68, smoothstep(0.86, 0.91, vPuv.y)); pGlow = 0.07; // the face has a soft shine, the neck hardly any
    if (f2.z > -0.5) { vec4 g = pTex(pFace, vPuv, f2.z, dx, dy); pBump += (g.xy * 2.0 - 1.0) * 0.9; c *= g.z; pRough += 0.08; } // folds and lines that came with the years
    if (f5.w > 0.001) { vec4 k = pTex(pFace, vPuv, f6.x, dx, dy); c = mix(c, f5.rgb * l, k.b * f5.w * 0.7); c *= 1.0 + 0.35 * k.a * f6.y; c = mix(c, f4.rgb * l, k.g * f4.w); c = mix(c, vec3(0.004, 0.003, 0.003), k.r * f6.z); pRough -= 0.10 * k.a * f6.y; }
    if (q.z > 0.01) { c = mix(c, f1.rgb * min(1.9, l / 0.50), q.z * 0.6); pRough = mix(pRough, mix(0.46, 0.24, f1.w), q.z); }
    float a = q.w * f3.w; vec4 h = vec4(0.0); if (fKind.y >= 0 && all(greaterThan(vPm, vec2(0.0))) && all(lessThan(vPm, vec2(1.0)))) h = pTex(pCloth, vPm, float(fKind.y), mx, my);
    c = mix(c, vec3(vPaux) * 0.8, a); c = mix(c, vec3(vPaux) * h.z * 1.25, h.w); pHairy = max(a, h.w); pRough = mix(pRough, 0.55, pHairy); if (h.w > 0.5) { pBump = h.xy * 2.0 - 1.0; pS0 = mx; pS1 = my; }
  } else if (kind == 2) { // arms and legs: paler palms and soles, nails
    vec4 t = pTex(pCloth, vPuv, f1.w, dx, dy); float s = t.z * 1.25, pale = clamp(t.w * 2.0, 0.0, 1.0) * step(t.w, 0.8), nail = smoothstep(0.8, 0.95, t.w); pBump = t.xy * 2.0 - 1.0; pRough = mix(0.5, 0.22, nail); pGlow = 0.07;
    c = f0.rgb * pow(vec3(s), vec3(0.85, 1.05, 1.15)); c = mix(c, (f0.rgb * 1.25 + vec3(0.13, 0.065, 0.04)) * s, pale * 0.75); c = mix(c, f1.rgb * s, nail);
  } else if (kind == 3) { // eyeball: r runs outwards from the pupil, 1 = 60 degrees
    float r = length(vPuv - 0.5) * 2.0, w = max(fwidth(r), 0.012), lid = smoothstep(-0.10, 0.28, vPuv.y - 0.5); vec2 e = vPuv - 0.5; float t = r > 0.01 ? atan(e.y, e.x) : 0.0; bool hers = vPaux.x > 0.5;
    vec3 iris = f1.rgb * (0.55 + 1.15 * exp(-(r - 0.30) * (r - 0.30) * 100.0)) * (1.0 + 0.22 * sin(t * 47.0 + 2.0 * sin(t * 13.0)) * sin(t * 19.0)) * (1.0 - 0.8 * smoothstep(0.36, 0.49, r)) * (1.0 + 0.7 * smoothstep(0.05, -0.20, e.y)), ball = vec3(0.60, 0.55, 0.51) * (1.0 - 0.45 * smoothstep(0.5, 1.0, r)); ball = mix(ball, vec3(0.36, 0.17, 0.14), 0.35 * smoothstep(0.75, 1.1, r));
    c = mix(iris, ball, smoothstep(0.49 - w, 0.49 + w, r)); c = mix(vec3(0.003), c, smoothstep(0.18 - w, 0.18 + w, r)); c *= hers ? 1.0 - 0.72 * exp(-max(0.150 - 0.75 * e.x * e.x - e.y, 0.0) / 0.055) : 1.0 - 0.55 * lid; // the shade of the upper lid
    pRough = 0.08; pGlow = 0.16;
  } else if (kind == 4) { // lashes, drawn as hairs that thin out
    float f = abs(fract(vPuv.x + vPuv.y * 0.55) - 0.5), w = fwidth(vPuv.x); if (w < 0.6 && f > 0.36 * (1.0 - vPuv.y * 0.85)) discard; if (w >= 0.6 && vPuv.y > 0.6) discard; c = vec3(0.006, 0.004, 0.004); pRough = 0.6;
  } else if (kind == 5) { // hair
    vec4 t = pTex(pCloth, vPuv, pHair + float(fKind.y), dx, dy); float far = clamp(max(length(dx), length(dy)) * 40.0 - 0.4, 0.0, 1.0); bool fuzz = fKind.y == 6; if (t.w < (fuzz ? 0.06 + vPaux.x * mix(0.95, 0.62, far) : mix(0.45, 0.30, far))) discard;
    pBump = (t.xy * 2.0 - 1.0) * (1.0 - 0.6 * far); c = mix(f0.rgb, f1.rgb, smoothstep(0.30, 0.8, vPaux.x) * f1.w * float(!fuzz)); c = mix(c, f2.rgb, vPaux.z) * vPaux.y * t.z * 1.25; if (fuzz || fKind.y == 2) c *= 1.5; pRough = fuzz ? 0.85 : fKind.y == 2 ? 0.78 : 0.42; if (fKind.y == 2) pBump *= 0.55; // ringlets are dull next to a plait
  } else if (kind == 6) { c = f0.rgb * vPaux.y; pMetal = step(1.5, f0.w); pRough = f0.w - 2.0 * pMetal; }
  else if (vPaux.x > 0.5 && vPuv.y > 0.5) { // her teeth: x counts them from the middle, y runs from 1 at the gum to 2 at the edge
    float g = fract(vPuv.x), d = min(g, 1.0 - g), y = vPuv.y - 1.0, w = max(fwidth(vPuv.x), 0.02), n = abs(vPuv.x); c = vec3(0.60, 0.555, 0.47) * (1.0 - 0.62 * (1.0 - smoothstep(0.0, 0.05 + w, d))) * (1.0 - 0.8 * (1.0 - smoothstep(0.02, 0.16, d)) * smoothstep(0.80, 1.0, y));
    c *= mix(1.0, 0.22, smoothstep(0.7, 2.6, n)) * mix(0.45, 1.0, smoothstep(0.0, 0.75, y)); pRough = 0.28;
  } else { c = vec3(0.020, 0.006, 0.005) * (vPaux.x > 0.5 ? 1.0 : smoothstep(1.2, 0.2, length(vPuv))); pRough = 0.5; }
  diffuseColor.rgb = c;`;

// dark hair would show more of the blue sky than of its own colour: its shine is weaker and warmer than that of skin and cloth
const LIGHTS = /* glsl */`#include <lights_physical_fragment>
  if (kind == 5) pHairy = fKind.y == 2 || fKind.y == 6 ? 1.25 : 1.0;
  if (pHairy > 0.0) { vec3 warm = mix(vec3(1.0), vec3(0.50, 0.42, 0.36), min(pHairy, 1.0)) * (pHairy > 1.0 ? 0.45 : 1.0); material.specularColor *= warm; material.specularColorBlended *= warm; material.specularF90 *= warm.y; }`;

const NORMAL = /* glsl */`
  if (dot(pBump, pBump) > 1e-5) {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a = cross(q1, normal), b = cross(normal, q0), T = a * pS0.x + b * pS1.x, B = a * pS0.y + b * pS1.y; float d = max(dot(T, T), dot(B, B));
    if (d > 0.0) { float k = inversesqrt(d) * faceDirection; vec3 v = T * k * pBump.x + B * k * pBump.y + normal * sqrt(max(0.05, 1.0 - dot(pBump, pBump))); float m = dot(v, v); if (m > 1e-6 && m < 1e6) normal = v * inversesqrt(m); } // anything else is no direction at all, and one such pixel would black out the picture
  }`;

/**
 * One material for every person: cloth, skin, eyes, hair and metal, told apart by each vertex.
 * `sheet`: for people with frozen poses, drawn many at a time (world/Audience.ts); `more` then changes the shader further.
 */
export function personMaterial(sheet?: THREE.Texture, more?: (s: Parameters<THREE.Material['onBeforeCompile']>[0]) => void) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, people); if (sheet) s.uniforms.pSheet = { value: sheet };
    const head = sheet ? VERTEX.replace('AT', FROZEN).replace(' attribute vec4 pBlink, pTalk;', '') : VERTEX.replace('AT', LIVE);
    s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${head}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        int at = int(pInfo.x), kind = int(pInfo.y); fKind = ivec2(kind, -1); vPaux = pAux.xyz; vPm = pMetre; f0 = pAt(at); f1 = f2 = f3 = f4 = f5 = f6 = vec4(0.0);
        vPuv = pUv * ((kind == 5 || kind == 4) ? ${HAIR_UV.toFixed(9)} : ${UV.toFixed(9)});
        vec4 life = pAt(${PERSON} + 12);
        if (kind == 0) { f1 = pAt(at + 1); f2 = pAt(at + 2); f3 = pAt(at + 3); f4 = pAt(at + 4); vec4 e = pAt(at + 5); f6 = e; f5 = pInfo.z == 1.0 ? pAt(at + 6) : pInfo.z == 2.0 ? pAt(at + 7) : vec4(0.0, 0.0, 1.0, -1.0); vPm *= 0.001; }
        else if (kind == 1) { vPm *= ${UV.toFixed(9)}; f1 = pAt(at + 1); f2 = pAt(at + 2); f3 = pAt(at + 7); f4 = pAt(at + 8); f5 = pAt(at + 9); f6 = pAt(at + 10); vec4 h = pAt(at + 3); vPaux = h.rgb; fKind.y = int(h.w); }
        else if (kind == 8) { vPm *= ${UV.toFixed(9)}; f1 = pAt(at + 1); f2 = pAt(at + 2); f3 = pAt(at + 7); f4 = pAt(at + 8); f5 = pAt(at + 9); f6 = pAt(at + 10); vec4 h = pAt(at + 3); vPaux = h.rgb; fKind.y = int(h.w); }
        else if (kind == 2) f1 = pAt(at + 6);
        else if (kind == 3) { f1 = pAt(at + 11); vec4 e = pAt(${PERSON} + 13); vPuv -= vec2(e.x, -e.y) * 0.4775; }
        else if (kind == 5) { f0 = pAt(at + 3); f1 = pAt(at + 4); f2 = pAt(at + 5); fKind.y = int(pInfo.w); }
        // a blink every few seconds, each person at their own time
        float beat = fract(pTime / (3.1 + life.w * 2.3) + life.w * 7.0) * (3.1 + life.w * 2.3), shut = max(life.x, smoothstep(0.0, 0.07, beat) * (1.0 - smoothstep(0.10, 0.24, beat)));
        ${sheet ? '' : 'transformed += (pBlink.xyz * shut + pTalk.xyz * life.y) * 0.00002;'}
      }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT}`).replace('#include <map_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal;')
      .replace('#include <lights_physical_fragment>', LIGHTS).replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * pGlow * pDay;'); more?.(s);
  };
  m.customProgramCacheKey = () => (sheet ? 'people-frozen' : 'people'); return m;
}
export type { Layers };
