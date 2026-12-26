import * as THREE from 'three';
import { Effect, EffectAttribute } from 'postprocessing';
import { noiseTexture } from './SkyDome';

/**
 * Hot air over hot ground: everything far off, near the horizon, trembles as if seen through running water.
 * Two layers of noise rise at different speeds and push the picture aside by a few thousandths of its size;
 * the push grows with the depth of air in between and is nothing for whatever stands close by.
 */
export class HeatEffect extends Effect {
  constructor() {
    super('HeatEffect', /* glsl */ `
      uniform sampler2D ripple; uniform float heat, clock, level, tall;
      void mainUv(inout vec2 uv) {
        if (heat < 0.01) return;
        // how far above the horizon this ray points (roughly, in radians): the hot layer lies low
        float up = (uv.y - level) * tall, low = exp(-max(up, 0.0) * 26.0) * smoothstep(-0.5, -0.02, up);
        float push = heat * low * smoothstep(30.0, 280.0, -getViewZ(readDepth(uv)));
        if (push < 0.01) return;
        vec2 p = vec2(uv.x * aspect * 1.1, uv.y * 3.4);
        float a = texture2D(ripple, p + vec2(clock * 0.011, -clock * 0.21)).r - 0.5, b = texture2D(ripple, p * 1.7 + vec2(0.37 - clock * 0.017, -clock * 0.33)).r - 0.5;
        vec2 to = uv + vec2(a + b * 0.6, b + a * 0.4) * vec2(0.013, 0.0095) * push;
        // never smear somebody who stands in front into the distance behind them
        uv = mix(uv, to, smoothstep(22.0, 60.0, -getViewZ(readDepth(to))));
      }`, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([['ripple', new THREE.Uniform(noiseTexture())], ['heat', new THREE.Uniform(0)], ['clock', new THREE.Uniform(0)], ['level', new THREE.Uniform(0.5)], ['tall', new THREE.Uniform(1)]]),
    });
  }

  /** `heat` 0..1. Call it every frame, with the camera the picture is taken by. */
  set(heat: number, dt: number, camera: THREE.PerspectiveCamera) {
    const u = (k: string) => this.uniforms.get(k)!; u('heat').value = heat; if (heat < 0.01) return;
    const e = camera.matrixWorld.elements, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), pitch = Math.asin(THREE.MathUtils.clamp(-e[9], -1, 1));
    u('clock').value = (u('clock').value + dt) % 1000; u('tall').value = 2 * tan; u('level').value = 0.5 - Math.tan(THREE.MathUtils.clamp(pitch, -1.2, 1.2)) / (2 * tan);
  }
}
