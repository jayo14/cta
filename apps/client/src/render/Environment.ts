import * as THREE from 'three';
import { SkyDome } from './SkyDome';
import { clamp, lerp } from '../core/math';

/**
 * Time of day: sun/moon lighting, physical sky, image-based lighting, fog.
 * Lagos is ~6.6°N, so the sun rises ~6:45 and sets ~18:45. Its noon altitude follows the season:
 * 90° − |6.6° − declination| gives about 60° in December and 73° in June, so the sun is modelled at
 * 65°, a season-averaged value. A sun nearly overhead flattens every surface and kills shadows.
 */
export class Environment {
  sky = new SkyDome();
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a45, 0.6);
  /** Hours, 0–24 */
  time = 17.3; // late afternoon: the sun is behind the player and full on West Gate 1
  /** QA multipliers on the lighting terms (1 = as designed). Used for controlled lighting experiments. */
  tune = { sun: 1, hemi: 1, ibl: 1, sky: 1, exp: 1 };
  /** Scene exposure for the renderer's ExposureEffect (1 = midday). Rises at dusk and at night. */
  exposure = 1;
  /** Real seconds per in-game hour */
  secondsPerHour = 60;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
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
    scene.add(this.sky.mesh);
    this.nightDome = this.makeNightDome();
    scene.add(this.nightDome);

    this.envScene.add(this.sky.envMesh);
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowRes, shadowRes);
    const s = 70;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.00008; // of a 600 m range: 5 cm. More than that and shadows come loose from people's feet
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

    // Sun light. A Lambert surface returns albedo × intensity / π, so π is a "white = 1" noon sun.
    const sunUp = THREE.MathUtils.smoothstep(elev, -0.04, 0.3);
    const sunColor = new THREE.Color().setRGB(1, lerp(0.95, 0.6, golden), lerp(0.86, 0.3, golden));
    this.sun.color.copy(isDay ? sunColor : new THREE.Color(0x8fa6d8));
    this.sun.intensity = (isDay ? Math.PI * 0.98 * sunUp : 0.9 * clamp((-0.05 - elev) / 0.12, 0, 1)) * this.tune.sun;
    this.sun.position.copy(focus).addScaledVector(lightDir, 250);
    // Snap the shadow camera to texels to reduce shimmering
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();

    // Daytime fill comes from the sky itself (image-based light below). The hemisphere light only
    // stands in for street glow at night, when the dome is nearly black.
    this.hemi.intensity = lerp(0.6, 0.06, this.daylight) * this.tune.hemi;
    this.hemi.color.setHSL(0.61, 0.55, lerp(0.5, 0.75, this.daylight));
    this.hemi.groundColor.setHSL(0.07, 0.35, lerp(0.12, 0.3, this.daylight));

    // Light bounced off laterite, grass and tarmac: what fills the undersides of things
    const bounce = new THREE.Color(0.2, 0.165, 0.11).multiply(sunColor).multiplyScalar(sunUp * (0.35 + 0.65 * clamp(elev / 0.6, 0, 1)));
    bounce.r += 0.07 * this.daylight; bounce.g += 0.065 * this.daylight; bounce.b += 0.055 * this.daylight;
    this.sky.update(this.sunDir, this.time, bounce, this.tune.sky);

    // Fog is the sky's own horizon colour, so distance melts into the sky instead of greying out
    this.fog.color.copy(new THREE.Color(0x0b0f18)).lerp(this.sky.horizon, clamp(this.daylight * 1.4, 0, 1));
    this.fog.near = lerp(80, 160, this.daylight);
    this.fog.far = lerp(700, 1900, this.daylight);
    this.renderer.setClearColor(this.fog.color);
    (this.nightDome.material as THREE.ShaderMaterial).uniforms.opacity.value = clamp(1 - this.daylight * 2.2, 0, 1);
    this.nightDome.position.copy(focus);

    // Eyes and cameras adapt to the dark: exposure lifts smoothly from dusk into night
    const dark = clamp((0.5 - this.daylight) / 0.45, 0, 1);
    // and a little when the sun is low, as a camera set for the scene and not for the sky would
    const low = isDay ? 1 - THREE.MathUtils.smoothstep(elev, 0.12, 0.45) : 0;
    this.exposure = Math.max(1 + 0.45 * low, lerp(1, 2.1, dark * dark * (3 - 2 * dark))) * this.tune.exp;

    // Refresh image-based lighting every ~10 in-game minutes
    if (Math.abs(this.time - this.lastEnvTime) > 0.16) {
      this.lastEnvTime = this.time;
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene as any, 0, 0.1, 1000);
      this.scene.environment = this.envRT.texture;
    }
    this.scene.environmentIntensity = this.tune.ibl;
  }

  get isNight() { return this.daylight < 0.25; }
}
