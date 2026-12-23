import * as THREE from 'three';
import type { Look } from '../gameplay/Wardrobe';

/**
 * Clothes for the two leads. Their models paint shirt, lower garment and shoes one pale grey and carry a
 * mask of which is which (red, green, blue; white marks the eyes) in the glTF occlusion slot. This takes
 * the mask out of that slot and lets a Look colour each garment, print a cloth pattern and put words on the
 * chest, all in one material. Patterns are laid out on the standing figure, so they stay put on the cloth.
 */
const CLOTH = 1 / new THREE.Color().setRGB(0.85, 0.85, 0.85, THREE.SRGBColorSpace).r;

function blank() {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t;
}

export class Dye {
  private u = {
    dTop: { value: new THREE.Color(1, 1, 1) }, dBottom: { value: new THREE.Color(1, 1, 1) }, dShoe: { value: new THREE.Color(1, 1, 1) },
    dPrint: { value: blank() as THREE.Texture }, dPrintOn: { value: new THREE.Vector2() },
    dSkirt: { value: 0 },
    dBadge: { value: blank() as THREE.Texture }, dChest: { value: new THREE.Vector4(0, 1, 1, 0) },
  };

  /** Returns null when the model has no clothing mask (the stand-in bodies). */
  static of(model: THREE.Object3D, height: number) {
    const d = new Dye(); let found = false;
    model.traverse((o) => {
      const m = o as THREE.Mesh, src = m.material as THREE.MeshStandardMaterial;
      if (!m.isMesh || !src?.aoMap) return;
      found = true; m.material = d.material(src);
    });
    d.u.dSkirt.value = model.getObjectByName('skirt_front') ? 1 : 0;
    d.u.dChest.value.set(0.25, 0.125, height * 0.72, 0);
    return found ? d : null;
  }

  private material(src: THREE.MeshStandardMaterial) {
    const mat = src.clone(), mask = src.aoMap!; mat.aoMap = null;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, { dMask: { value: mask } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorn; varying vec3 vWornN; uniform sampler2D dMask; uniform float dSkirt;')
        // a leg inside a skirt sits a few centimetres deeper than it is, so the cloth wins where the two touch
        .replace('#include <project_vertex>', `#include <project_vertex>
        if (dSkirt > 0.5) {
          float inside = smoothstep(0.50, 0.56, position.y) * (1.0 - step(0.82, position.y)) * (1.0 - step(0.115, length(vec2(abs(position.x) - 0.09, position.z + 0.015))));
          vec3 cloth = textureLod(dMask, uv, 0.0).rgb; inside *= 1.0 - step(0.3, max(cloth.r, max(cloth.g, cloth.b)));
          vec4 deeper = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.07 * inside, 0.0));
          gl_Position.z = deeper.z / deeper.w * gl_Position.w;
        }`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorn = position; vWornN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWorn; varying vec3 vWornN;
        uniform sampler2D dMask, dPrint, dBadge; uniform vec3 dTop, dBottom, dShoe; uniform vec2 dPrintOn; uniform vec4 dChest;
        float dEye;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 own = texture2D(dMask, vMapUv).rgb; dEye = smoothstep(0.7, 0.95, min(own.r, min(own.g, own.b))); own *= 1.0 - dEye;
          // cloth pattern from the front and from the side, blended where the body turns
          float side = smoothstep(0.55, 0.8, abs(normalize(vWornN).x));
          vec3 print = mix(texture2D(dPrint, vWorn.xy * 5.0).rgb, texture2D(dPrint, vWorn.zy * 5.0).rgb, side);
          vec3 top = mix(dTop, print, dPrintOn.x), bottom = mix(dBottom, print, dPrintOn.y);
          vec2 b = vec2(vWorn.x / dChest.x, (vWorn.y - dChest.z) / dChest.y) + 0.5;
          if (dChest.w > 0.5 && vWorn.z > 0.0 && all(greaterThan(b, vec2(0.0))) && all(lessThan(b, vec2(1.0)))) { vec4 w = texture2D(dBadge, b); top = mix(top, w.rgb, w.a); }
          const float k = ${CLOTH.toFixed(4)};
          diffuseColor.rgb *= vec3(1.0) + own.r * (top * k - 1.0) + own.g * (bottom * k - 1.0) + own.b * (dShoe * k - 1.0);
        }`)
        // eyes are wet: a tight highlight, and a little light of their own so they do not sink into the sockets
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, dEye);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * dEye * 0.10;');
    };
    mat.customProgramCacheKey = () => 'lead-dye';
    return mat;
  }

  wear(l: Look) {
    const { u } = this;
    u.dTop.value.setHex(l.top); u.dBottom.value.setHex(l.bottom); u.dShoe.value.setHex(l.shoes);
    u.dPrintOn.value.set(l.print && l.print.on !== 'bottom' ? 1 : 0, l.print && l.print.on !== 'top' ? 1 : 0);
    if (l.print) { u.dPrint.value.dispose(); u.dPrint.value = printTexture(l.print.kind, l.print.colors); }
    u.dChest.value.w = l.badge ? 1 : 0;
    if (l.badge) { u.dBadge.value.dispose(); u.dBadge.value = badgeTexture(l.badge.text, l.badge.color); }
  }
}

const css = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** One 20 cm repeat of cloth. */
function printTexture(kind: 'wax' | 'lace' | 'check', [ground, main, accent]: [number, number, number]) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!; g.fillStyle = css(ground); g.fillRect(0, 0, 256, 256);
  const disc = (x: number, y: number, r: number, col: number) => { g.fillStyle = css(col); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  if (kind === 'wax') { // ringed discs with petals, set in a half-drop repeat with a dotted field between
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) disc(i * 16 + 8, j * 16 + 8, 2, accent);
    for (const [x, y] of [[64, 64], [192, 192], [64, 320], [192, -64], [-64, 192], [320, 64]]) {
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.save(); g.translate(x + Math.cos(a) * 46, y + Math.sin(a) * 46); g.rotate(a); g.fillStyle = css(k % 2 ? main : accent); g.beginPath(); g.ellipse(0, 0, 17, 8, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      disc(x, y, 31, main); disc(x, y, 23, ground); disc(x, y, 15, accent); disc(x, y, 6, main);
    }
  } else if (kind === 'lace') {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = i * 32 + (j % 2 ? 16 : 0), y = j * 32 + 16;
      for (let k = 0; k < 6; k++) disc(x + Math.cos((k / 6) * 6.283) * 8, y + Math.sin((k / 6) * 6.283) * 8, 4, main);
      disc(x, y, 3, accent);
    }
  } else {
    g.globalAlpha = 0.6;
    for (let i = 0; i < 4; i++) { g.fillStyle = css(main); g.fillRect(i * 64, 0, 26, 256); g.fillRect(0, i * 64, 256, 26); g.fillStyle = css(accent); g.fillRect(i * 64 + 42, 0, 5, 256); g.fillRect(0, i * 64 + 42, 256, 5); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function badgeTexture(text: string, color: number) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!, lines = text.split('\n');
  // clear pixels keep the ink's colour, so edges do not fringe
  g.fillStyle = css(color); g.globalAlpha = 0.004; g.fillRect(0, 0, 512, 256); g.globalAlpha = 1;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = lines.length > 1 ? 104 : 190;
  g.font = `800 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  lines.forEach((l, i) => g.fillText(l, 256, 128 + (i - (lines.length - 1) / 2) * size, 490));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
