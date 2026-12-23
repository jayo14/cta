import * as THREE from 'three';
import { Effect } from 'postprocessing';

/**
 * Scene exposure, applied to linear HDR before bloom and tone mapping. The sun, sky and lamps are all
 * HDR, so exposure decides how much of the range survives the ACES shoulder: lower it at midday so
 * white walls and the sky keep their detail, raise it at night so the roads and cars can be read.
 */
export class ExposureEffect extends Effect {
  constructor() {
    super('ExposureEffect', /* glsl */ `
      uniform float exposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        outputColor = vec4(inputColor.rgb * exposure, inputColor.a);
      }`, { uniforms: new Map<string, THREE.Uniform>([['exposure', new THREE.Uniform(1)]]) });
  }

  set exposure(v: number) { this.uniforms.get('exposure')!.value = v; }
  get exposure(): number { return this.uniforms.get('exposure')!.value as number; }
}
