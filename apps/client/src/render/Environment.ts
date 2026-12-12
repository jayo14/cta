import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { clamp, lerp } from '../core/math';

/**
 * Time of day: sun/moon lighting, physical sky, image-based lighting, fog.
 * Lagos is ~6.6°N, so the sun rises ~6:45 and sets ~18:45 and passes almost overhead.
 */
export class Environment {
  sky = new Sky();
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a45, 0.6);
  /** Hours, 0–24 */
  time = 16.6;
  /** Real seconds per in-game hour */
  secondsPerHour = 60;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envSky = new Sky();
  private envRT?: THREE.WebGLRenderTarget;
  private lastEnvTime = -99;
  private sunDir = new THREE.Vector3();
  /** 0 at night, 1 at full day */
  daylight = 1;
  fog: THREE.Fog;
  shadowTarget = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, shadowRes: number) {
    this.sky.scale.setScalar(4000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6; // dusty harmattan-ish haze
    u.rayleigh.value = 1.6;
    u.mieCoefficient.value = 0.006;
    u.mieDirectionalG.value = 0.85;
    scene.add(this.sky);

    this.envSky.scale.setScalar(100);
    Object.assign(this.envSky.material.uniforms, {});
    this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowRes, shadowRes);
    const s = 70;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target, this.hemi);

    this.fog = new THREE.Fog(0xcfc3a8, 150, 1400);
    scene.fog = this.fog;
  }

  get hourString() {
    const h = Math.floor(this.time), m = Math.floor((this.time - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt: number, focus: THREE.Vector3) {
    this.time = (this.time + dt / this.secondsPerHour) % 24;

    // Sun path: rises in the east (+x), sets in the west (-x), tilted slightly south (+z) at 6.6°N.
    const dayT = (this.time - 6.75) / 12; // 0 at sunrise, 1 at sunset
    const ang = dayT * Math.PI;
    const elev = Math.sin(ang);
    this.sunDir.set(Math.cos(ang), elev, 0.25).normalize();
    const isDay = elev > -0.05;
    // When night, light comes from the moon on the opposite arc.
    const lightDir = isDay ? this.sunDir.clone() : new THREE.Vector3(-Math.cos(ang), Math.max(0.35, -elev), -0.2).normalize();

    this.daylight = clamp((elev + 0.08) / 0.35, 0, 1);
    const golden = clamp(1 - Math.abs(elev) / 0.35, 0, 1) * (isDay ? 1 : 0);

    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir).multiplyScalar(1000);
    const ue = this.envSky.material.uniforms;
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) ue[k].value = u[k].value;
    ue.sunPosition.value.copy(u.sunPosition.value);

    // Sun light
    const sunColor = new THREE.Color().setRGB(1, lerp(0.95, 0.62, golden), lerp(0.88, 0.38, golden));
    const moonColor = new THREE.Color(0x8fa6d8);
    this.sun.color.copy(isDay ? sunColor : moonColor);
    this.sun.intensity = isDay ? lerp(0.2, 2.6, clamp(elev / 0.4, 0, 1)) : 1.1;
    this.sun.position.copy(focus).addScaledVector(lightDir, 250);
    // Snap the shadow camera to texels to reduce shimmering
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();

    this.hemi.intensity = lerp(0.75, 0.6, this.daylight);
    this.hemi.color.setHSL(0.61, 0.55, lerp(0.5, 0.75, this.daylight));
    this.hemi.groundColor.setHSL(0.08, 0.3, lerp(0.12, 0.3, this.daylight));

    // Fog tint follows the sky
    const fogDay = new THREE.Color(0xd8cdb2), fogGold = new THREE.Color(0xe0a878), fogNight = new THREE.Color(0x0d1220);
    const fc = fogNight.clone().lerp(fogDay, this.daylight).lerp(fogGold, golden * 0.6);
    this.fog.color.copy(fc);
    this.fog.near = lerp(60, 150, this.daylight);
    this.fog.far = lerp(500, 1400, this.daylight);
    this.renderer.setClearColor(fc);

    // Night sky: darken the dome
    (this.sky.material as THREE.ShaderMaterial).uniforms.rayleigh.value = lerp(0.3, 1.6, this.daylight);

    // Refresh image-based lighting every ~10 in-game minutes
    if (Math.abs(this.time - this.lastEnvTime) > 0.16) {
      this.lastEnvTime = this.time;
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene as any, 0, 0.1, 1000);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = lerp(0.4, 0.55, this.daylight);
    }
  }

  get isNight() { return this.daylight < 0.25; }
}
