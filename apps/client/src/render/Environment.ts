import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { clamp, lerp } from '../core/math';

/**
 * Time of day: sun/moon lighting, physical sky, image-based lighting, fog.
 * Lagos is ~6.6°N, so the sun rises ~6:45 and sets ~18:45. Its noon altitude follows the season:
 * 90° − |6.6° − declination| gives about 60° in December and 73° in June, so the sun is modelled at
 * 65°, a season-averaged value. A sun nearly overhead flattens every surface and kills shadows.
 */
export class Environment {
  sky = new Sky();
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a45, 0.6);
  /** Hours, 0–24 */
  time = 18.05; // golden hour
  /** QA multipliers on the lighting terms (1 = as designed). Used for controlled lighting experiments. */
  tune = { sun: 1, hemi: 1, ibl: 1, sky: 1, exp: 1 };
  /** Scene exposure for the renderer's ExposureEffect (1 = midday). Rises at dusk and at night. */
  exposure = 1;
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
  private nightDome: THREE.Mesh;

  /** Night sky: deep blue zenith, sodium-orange light pollution on the horizon (Lagos never gets truly dark), stars. */
  private makeNightDome() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      uniforms: { opacity: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float opacity; varying vec3 vDir;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 zenith = vec3(0.012, 0.022, 0.06), mid = vec3(0.03, 0.05, 0.11), glow = vec3(0.22, 0.12, 0.06);
          vec3 c = mix(mid, zenith, smoothstep(0.05, 0.6, h));
          c += glow * exp(-h * 9.0);
          vec3 cell = floor(vDir * 380.0);
          float s = step(0.9975, hash(cell)) * smoothstep(0.15, 0.5, h);
          c += vec3(s) * 0.6;
          gl_FragColor = vec4(c, opacity);
        }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16), mat);
    m.renderOrder = -1; m.frustumCulled = false;
    return m;
  }

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, shadowRes: number) {
    this.sky.scale.setScalar(4000);
    // The physical sky is HDR, and at its original exposure (0.5) the horizon haze clipped to white (8% of a
    // midday frame, measured). The sky is scaled on its own; see the midday value in update().
    for (const sky of [this.sky, this.envSky]) {
      const m = sky.material as THREE.ShaderMaterial;
      m.uniforms.skyExposure = { value: 1 };
      m.fragmentShader = m.fragmentShader
        .replace('void main() {', 'uniform float skyExposure;\nvoid main() {')
        .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * skyExposure, 1.0 );');
    }
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4.5; // light dusty haze
    u.rayleigh.value = 1.6;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.85;
    scene.add(this.sky);
    this.nightDome = this.makeNightDome();
    scene.add(this.nightDome);

    this.envSky.scale.setScalar(100);
    Object.assign(this.envSky.material.uniforms, {});
    this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowRes, shadowRes);
    const s = 70;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    this.sun.shadow.camera.updateProjectionMatrix();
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

  /** Change the sun's shadow-map resolution at runtime (the map is recreated on the next render). */
  setShadowRes(res: number) {
    if (this.sun.shadow.mapSize.x === res) return;
    this.sun.shadow.mapSize.set(res, res);
    this.sun.shadow.map?.dispose();
    (this.sun.shadow as { map: unknown }).map = null;
  }

  update(dt: number, focus: THREE.Vector3) {
    this.time = (this.time + dt / this.secondsPerHour) % 24;

    // Sun path: rises in the east (+x), sets in the west (-x), tilted south (+z). The vertical term is
    // scaled so the noon altitude is 65° (tan 65° ≈ 2.14 = 0.858 / 0.4).
    const dayT = (this.time - 6.75) / 12; // 0 at sunrise, 1 at sunset
    const ang = dayT * Math.PI;
    this.sunDir.set(Math.cos(ang), Math.sin(ang) * 0.858, 0.4).normalize();
    const elev = this.sunDir.y;
    const isDay = elev > -0.05;
    // When night, light comes from the moon on the opposite arc.
    const lightDir = isDay ? this.sunDir.clone() : new THREE.Vector3(-Math.cos(ang), Math.max(0.35, -Math.sin(ang) * 0.858), -0.2).normalize();

    this.daylight = clamp((elev + 0.08) / 0.35, 0, 1);
    const golden = clamp(1 - Math.abs(elev) / 0.7, 0, 1) * (isDay ? 1 : 0);

    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir).multiplyScalar(1000);
    const ue = this.envSky.material.uniforms;
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) ue[k].value = u[k].value;
    ue.sunPosition.value.copy(u.sunPosition.value);

    // Sun light
    const sunColor = new THREE.Color().setRGB(1, lerp(0.95, 0.62, golden), lerp(0.88, 0.32, golden));
    const moonColor = new THREE.Color(0x8fa6d8);
    this.sun.color.copy(isDay ? sunColor : moonColor);
    // Peak 1.7 (was 2.1 at a 90° sun): with the lower sun, that is about the same ground irradiance as before
    this.sun.intensity = (isDay ? lerp(0.3, 1.7, clamp(elev / 0.3, 0, 1)) : 0.9) * this.tune.sun;
    this.sun.position.copy(focus).addScaledVector(lightDir, 250);
    // Snap the shadow camera to texels to reduce shimmering
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();

    // Low sun leaves asphalt in the dark, so the sky fill rises at golden hour (0.26 read as a black road)
    this.hemi.intensity = lerp(0.6, lerp(0.38, 0.5, golden), this.daylight) * this.tune.hemi;
    this.hemi.color.setHSL(0.61, 0.55, lerp(0.5, 0.75, this.daylight));
    this.hemi.groundColor.setHSL(0.07, lerp(0.3, 0.55, golden), lerp(0.12, 0.3, this.daylight));

    // Fog tint follows the sky
    // Day fog is the sky's horizon colour, so distant buildings melt into the sky instead of a grey veil
    const fogDay = new THREE.Color(0x7b9eb7), fogGold = new THREE.Color(0xe7b98a), fogNight = new THREE.Color(0x141a2a);
    const fc = fogNight.clone().lerp(fogDay, this.daylight).lerp(fogGold, golden * 0.75);
    this.fog.color.copy(fc);
    this.fog.near = lerp(80, 250, this.daylight);
    this.fog.far = lerp(700, 1900, this.daylight);
    (this.nightDome.material as THREE.ShaderMaterial).uniforms.opacity.value = 1 - this.daylight;
    this.nightDome.position.copy(focus);
    this.renderer.setClearColor(fc);

    // Night sky: darken the dome
    (this.sky.material as THREE.ShaderMaterial).uniforms.rayleigh.value = lerp(0.3, lerp(1.6, 3.2, golden), this.daylight);
    u.turbidity.value = lerp(3.2, 10, golden);
    // 0.12 at midday: the sun-side haze stays under the ACES shoulder (0.25 clipped 10% of a midday player frame).
    // Before noon, with the sun low, the dome has nothing to clip, so it gets its exposure back (a dawn dome at 0.26
    // read as dim; the original build used about 0.9 there). Afternoon and evening keep the glare cut.
    const morning = clamp((12 - this.time) / 4, 0, 1);
    u.skyExposure.value = (lerp(0.12, 0.3, golden) + 0.7 * morning * golden) * this.tune.sky;
    // Eyes and cameras adapt to the dark: exposure lifts smoothly from dusk into night
    const dark = clamp((0.5 - this.daylight) / 0.45, 0, 1);
    this.exposure = lerp(1, 2.1, dark * dark * (3 - 2 * dark)) * this.tune.exp;
    ue.skyExposure.value = u.skyExposure.value;
    u.mieDirectionalG.value = lerp(0.8, 0.93, golden);

    // Refresh image-based lighting every ~10 in-game minutes
    if (Math.abs(this.time - this.lastEnvTime) > 0.16) {
      this.lastEnvTime = this.time;
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene as any, 0, 0.1, 1000);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = lerp(0.4, lerp(0.22, 0.3, golden), this.daylight) * this.tune.ibl;
    }
  }

  get isNight() { return this.daylight < 0.25; }
}
