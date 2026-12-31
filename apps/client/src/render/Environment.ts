import * as THREE from 'three';
import { SkyDome } from './SkyDome';
import { DAY_MINUTES, FIRST_DAY, moonAt, moonLit, starFrame, sunAt } from '../core/Calendar';
import { airAt, type Air } from '../gameplay/Weather';
import { clamp, lerp } from '../core/math';

/** On a moonless night what little light there is comes down from the glow over the town. */
const TOWN = new THREE.Vector3(-0.42, 0.82, 0.38).normalize();

/**
 * The clock and everything it moves: the day and the hour, the sun and the moon where they really stand
 * over Ikorodu (core/Calendar.ts), the weather of that hour (gameplay/Weather.ts), the sky, image-based
 * lighting and fog. The clock never stops while the game is played, and nothing here is allowed to jump
 * with it: light, colour and clouds go little by little.
 */
export class Environment {
  sky = new SkyDome();
  /** the sun, and at night whatever lights the dark: the moon, or the glow of the town on moonless nights */
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a45, 0.6);
  /** Days since the game's calendar begins (core/Calendar.ts) */
  day = FIRST_DAY;
  /** Hours, 0–24 */
  time = 17.3; // late afternoon: the sun is behind the player and full on West Gate 1
  /** what the air is like now */
  air: Air = airAt(FIRST_DAY, 17.3);
  /** stands in for the weather of the day: in cutscenes, and for looking at one kind of it */
  held: ((a: Air) => Air) | null = null;
  /** lightning: how bright the sky is with it just now, and which way it struck (render/Lightning.ts) */
  flash = 0;
  readonly bolt = new THREE.Vector3(0, 1, 0);
  /** how much the weather darkens the day, 0..1: drivers put their lamps on by it */
  get murk() { const a = this.air; return Math.max(a.gloom * 0.5 + a.rain * 0.4, a.dust * 0.7); }
  /** QA multipliers on the lighting terms (1 = as designed). Used for controlled lighting experiments. */
  tune = { sun: 1, hemi: 1, ibl: 1, sky: 1, exp: 1 };
  /** Scene exposure for the renderer's ExposureEffect (1 = midday). Rises at dusk and at night. */
  exposure = 1;
  /** Real seconds per in-game hour */
  secondsPerHour = DAY_MINUTES * 60 / 24;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false });
  private eye = new THREE.CubeCamera(0.1, 10, this.cube);
  private envRT: THREE.WebGLCubeRenderTarget | null = null;
  /** the moment and the sky's brightness the image-based light was last made for */
  private baked = { at: -99, level: 1, ago: 0 };
  private sunDir = new THREE.Vector3();
  private moonDir = new THREE.Vector3();
  /** hours since the calendar began, last frame */
  private seen = NaN;
  /** how far a cloud has moved in front of the sun, 0..1, following slowly */
  private shade = 0;
  private lamp: 'sun' | 'moon' | 'town' = 'sun';
  private lampLevel = 1;
  /** 0 at night, 1 at full day */
  daylight = 1;
  fog: THREE.Fog;
  shadowTarget = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, shadowRes: number) {
    scene.add(this.sky.mesh);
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

  /** `dt` 0 holds the clock. */
  update(dt: number, focus: THREE.Vector3) {
    this.time += dt / this.secondsPerHour;
    if (this.time >= 24) { this.time -= 24; this.day++; }
    const now = this.day * 24 + this.time, moved = Number.isNaN(this.seen) ? 0 : now - this.seen, skipped = Math.abs(moved) > 0.1 || Number.isNaN(this.seen);
    this.seen = now;

    const a = airAt(this.day, this.time), air = (this.air = this.held ? this.held(a) : a);
    sunAt(this.day, this.time, this.sunDir); moonAt(this.day, this.time, this.moonDir);
    const elev = this.sunDir.y, isDay = elev > -0.045;
    const moonShine = moonLit(this.day, this.time) * THREE.MathUtils.smoothstep(this.moonDir.y, -0.02, 0.25), clear = (1 - THREE.MathUtils.smoothstep(air.gloom, 0.05, 0.92)) * (1 - 0.72 * air.dust);

    this.daylight = clamp((elev + 0.08) / 0.35, 0, 1);
    const golden = clamp(1 - Math.abs(elev) / 0.7, 0, 1) * (isDay ? 1 : 0);

    // One lamp stands for sun, moon and town glow. It changes hands only when it is dark, so its shadows never jump
    const night = clamp((-0.05 - elev) / 0.12, 0, 1), best = isDay ? 'sun' : moonShine * clear > 0.3 ? 'moon' : 'town';
    if (skipped) { this.lamp = best; this.lampLevel = 1; }
    else if (best !== this.lamp) { this.lampLevel -= dt / 2; if (this.lampLevel <= 0 || this.lamp === 'sun') { this.lamp = best; this.lampLevel = 0; } }
    else this.lampLevel = Math.min(1, this.lampLevel + dt / 2);

    // Sun light. A Lambert surface returns albedo × intensity / π, so π is a "white = 1" noon sun.
    const sunUp = THREE.MathUtils.smoothstep(elev, -0.04, 0.3);
    const sunColor = new THREE.Color().setRGB(1, lerp(0.95, 0.6, golden), lerp(0.86, 0.3, golden));
    const cloud = this.sky.cloudAt(this.sunDir) * 0.55 * (1 - 0.7 * air.heat); this.shade = skipped ? cloud : this.shade + (cloud - this.shade) * (1 - Math.exp(-dt * 0.9));
    if (air.dust > 0) sunColor.lerp(new THREE.Color(1, 0.84, 0.58), air.dust * 0.7);
    this.sun.color.copy(isDay ? sunColor : new THREE.Color(0x8fa6d8));
    this.sun.intensity = (this.lamp === 'sun' ? Math.PI * 0.98 * sunUp * (1 - this.shade) * clear * (1 + 0.05 * air.heat) : (this.lamp === 'moon' ? 0.95 * moonShine * clear : 0.32) * night) * this.lampLevel * this.tune.sun;
    this.sun.shadow.intensity = 1 - Math.max(air.dust * 0.5, air.gloom * 0.6); // light that comes from everywhere throws soft, pale shadows
    let from = this.lamp === 'sun' ? this.sunDir : this.lamp === 'moon' ? this.moonDir : TOWN;
    if (this.flash > 0.02 && !isDay) { from = this.bolt; this.sun.color.setRGB(0.7, 0.83, 1); this.sun.intensity = 2 * this.flash; this.sun.shadow.intensity = 1; }
    this.sun.position.copy(focus).addScaledVector(from, 250);
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();

    // Daytime fill comes from the sky itself (image-based light below). The hemisphere light only
    // stands in for street glow at night, when the dome is nearly black.
    this.hemi.intensity = (lerp(0.6, 0.06, this.daylight) + this.flash * lerp(0.4, 0.85, this.daylight)) * this.tune.hemi;
    this.hemi.color.setHSL(0.61, 0.55, lerp(0.5, 0.75, this.daylight));
    this.hemi.groundColor.setHSL(0.07, 0.35, lerp(0.12, 0.3, this.daylight));

    // Eyes and cameras adapt to the dark: exposure lifts smoothly from dusk into night
    const dark = clamp((0.5 - this.daylight) / 0.45, 0, 1);
    // and a little when the sun is low, as a camera set for the scene and not for the sky would
    const low = isDay ? 1 - THREE.MathUtils.smoothstep(elev, 0.12, 0.45) : 0;
    this.exposure = Math.max(1 + 0.45 * low, lerp(1, 2.1, dark * dark * (3 - 2 * dark))) * (1 + this.daylight * (0.3 * air.gloom + 0.1 * air.storm + 0.04 * air.dust + 0.06 * air.heat)) * this.tune.exp;

    // Light bounced off laterite, grass and tarmac: what fills the undersides of things
    const bounce = new THREE.Color(0.2, 0.165, 0.11).multiply(sunColor).multiplyScalar(sunUp * (0.35 + 0.65 * clamp(elev / 0.6, 0, 1)) * clear);
    bounce.r += 0.07 * this.daylight; bounce.g += 0.065 * this.daylight; bounce.b += 0.055 * this.daylight;
    this.sky.update({ sun: this.sunDir, moon: this.moonDir, moonShine, stars: starFrame(this.day, this.time), hours: moved * (0.7 + 2.6 * air.wind), coverage: air.cloud, ground: bounce, scale: this.tune.sky, exposure: this.exposure,
      gloom: air.gloom, storm: air.storm, dust: air.dust, heat: air.heat, flash: this.flash, bolt: this.bolt });

    // Fog is the sky's own horizon colour, so distance melts into the sky instead of greying out
    this.fog.color.copy(new THREE.Color(0x0b0f18)).lerp(this.sky.horizon, clamp(this.daylight * 1.4, 0, 1));
    // rain, dust and heat each close the distance in: a downpour to some 400 m, Harmattan to 500
    const close = (far: number, k: number) => lerp(1, far, k), veil = Math.min(close(0.24, air.rain ** 0.8), close(0.62, air.gloom), close(0.2, air.dust ** 0.8), close(0.72, air.heat));
    this.fog.near = lerp(80, 160, this.daylight) * (1 - Math.max(air.rain * 0.8, air.dust * 0.95, air.heat * 0.4));
    this.fog.far = lerp(700, 1900, this.daylight) * (isDay ? veil : Math.max(veil, 0.45));
    this.renderer.setClearColor(this.fog.color);

    // Image-based light is costly to make, so it is made anew only every few seconds (more often while the
    // sky changes fast) and its strength follows the sky's brightness in between
    const b = this.baked, ratio = this.sky.level / b.level; b.ago += dt;
    if (skipped || Math.abs(now - b.at) > (Math.abs(elev) < 0.35 ? 0.1 : 0.25) || (b.ago > 2 && Math.abs(ratio - 1) > 0.12)) { this.bake(); b.at = now; b.level = this.sky.level; b.ago = 0; }
    this.scene.environmentIntensity = this.tune.ibl * clamp(this.sky.level / b.level, 0.3, 3) * (1 + lerp(0.7, 1.1, this.daylight) * this.flash);
  }

  private bake() {
    this.eye.update(this.renderer, this.envScene);
    this.envRT = this.pmrem.fromCubemap(this.cube.texture, this.envRT) as THREE.WebGLCubeRenderTarget;
    this.scene.environment = this.envRT.texture;
  }

  get isNight() { return this.daylight < 0.25; }
}
