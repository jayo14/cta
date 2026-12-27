import * as THREE from 'three';
import { billows } from './Fumes';
import type { Debris } from './Debris';

/** Burnt ground where something blew up, and the torn sheets of metal it threw out. */
export class Scorches {
  private marks: { m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; age: number }[] = [];
  private readonly flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private sheets: THREE.BufferGeometry[] = [];
  private readonly metal = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.85, metalness: 0.35, side: THREE.DoubleSide, vertexColors: true });
  constructor(private scene: THREE.Object3D, private most = 8) {}

  /** What it draws with, so it can be made ready before it is needed. */
  materials(): THREE.Material[] { return [this.burnt(), this.metal]; }

  add(x: number, z: number, r: number) {
    const m = new THREE.Mesh(this.flat, this.burnt());
    m.position.set(x, 0.05, z); m.scale.set(r, 1, r); m.renderOrder = 4; m.name = 'scorch'; this.scene.add(m); this.marks.push({ m, age: 0 }); if (this.marks.length > this.most) this.lose(0);
  }
  private burnt() {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), noise: { value: billows() }, turn: { value: Math.random() }, k: { value: 1 } },
      vertexShader: 'varying vec2 vAt;\n#include <fog_pars_vertex>\nvoid main() { vAt = position.xz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `uniform sampler2D noise; uniform float turn, k; varying vec2 vAt;
#include <fog_pars_fragment>
void main() { // black in the middle, thrown outwards in rays
  float r = length(vAt), a = atan(vAt.y, vAt.x) / 6.2832, ray = texture2D(noise, vec2(a * 2.0 + turn, turn)).g * 0.6 + texture2D(noise, vec2(a * 5.0 + turn, 0.4)).g * 0.4, n = texture2D(noise, vAt * 0.8 + turn).r;
  float s = smoothstep(0.42 + ray * 0.62, 0.1 + ray * 0.3, r + (0.6 - n) * 0.3) * smoothstep(1.0, 0.8, r); gl_FragColor = vec4(vec3(0.012, 0.011, 0.01), s * 0.86 * k);
  #ifdef USE_FOG
    gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
}`,
    });
  }
  private lose(i: number) { const [k] = this.marks.splice(i, 1); k.m.removeFromParent(); k.m.material.dispose(); }
  update(dt: number) { for (let i = this.marks.length - 1; i >= 0; i--) { const k = this.marks[i]; k.age += dt; k.m.material.uniforms.k.value = Math.min(1, Math.max(0, (240 - k.age) / 30)); if (k.age > 240) this.lose(i); } }

  /** Doors, a bonnet and strips of trim, buckled and burnt, blown off in all directions. */
  panels(to: Debris, at: THREE.Vector3, big: number, rnd: () => number) {
    if (!this.sheets.length) for (const [w, h, k] of [[0.95, 0.9, 1], [1.25, 0.85, 2], [0.55, 0.7, 3], [1.4, 0.16, 4]]) {
      const g = new THREE.BoxGeometry(w, 0.02, h, 8, 1, 6), p = g.attributes.position, c = new Float32Array(p.count * 3), wave = (x: number, z: number) => Math.sin(x * 5 + k * 9) * Math.cos(z * 4.3 + k * 5) * 0.045 + Math.sin(x * 11 + z * 7 + k) * 0.018;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = wave(x, z); p.setY(i, p.getY(i) + y + x * x * 0.12); const ash = 0.5 + 0.5 * Math.sin(x * 7 + z * 9 + k * 3); c.set([0.7 + 1.9 * ash, 0.6 + 1.1 * ash, 0.55 + 0.8 * ash], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); this.sheets.push(g);
    }
    const s = () => rnd() - 0.5, n = big < 0.9 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.sheets[i % this.sheets.length], this.metal), a = (i / n) * 6.28 + s(), out = 3.5 + rnd() * 5.5; m.castShadow = m.receiveShadow = true; m.scale.setScalar(big);
      const g = new THREE.Group(); g.add(m); to.drop(g, new THREE.Vector3(at.x + Math.cos(a), at.y + 0.4, at.z + Math.sin(a)), new THREE.Quaternion().setFromEuler(new THREE.Euler(s() * 3, s() * 6, s() * 3)), new THREE.Vector3(Math.cos(a) * out, 5 + rnd() * 6, Math.sin(a) * out), new THREE.Vector3(s(), s(), s()).multiplyScalar(16), false, 70);
    }
  }
}
