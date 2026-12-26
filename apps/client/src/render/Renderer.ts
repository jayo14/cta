import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode,
  VignetteEffect, BrightnessContrastEffect, HueSaturationEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { readCounters, type RenderCounters } from '../ui/PerfOverlay';
import { ExposureEffect } from './ExposureEffect';
import { HeatEffect } from './HeatEffect';

export type Quality = 'low' | 'medium' | 'high';

export class Renderer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  composer!: EffectComposer;
  quality: Quality;
  private ao?: N8AOPostPass;
  /** post-processing effects, kept so the grade can be tuned (and QA'd) at runtime */
  fx?: { exposure: ExposureEffect; bloom: BloomEffect; tone: ToneMappingEffect; grade: HueSaturationEffect; contrast: BrightnessContrastEffect; vignette: VignetteEffect };
  /** scene exposure (linear multiplier before tone mapping), set per frame by the time-of-day model */
  exposure = 1;
  /** shimmer over hot ground, 0..1; needs the depth of the picture, so not on low */
  heat = 0;
  private near = false;
  /** The camera is inside something small: contact shadows are drawn for dashboards and door cards, not for houses, or the whole picture goes black. */
  set closeUp(on: boolean) { if (on === this.near) return; this.near = on; this.sizeShadows(); }
  private sizeShadows() { const c = this.ao?.configuration; if (c) { c.aoRadius = this.near ? 0.28 : 2.5; c.intensity = this.near ? 1.5 : 2.2; } }
  private shimmer?: HeatEffect;
  private aoDisabled = false;
  private bloomDisabled = false;
  private hasBloom = false;
  private frameNo = 0;
  /** frame at which to sample for a black frame next (soon after a chain is (re)built) */
  private nextCheck = 20;
  /** totals for the last frame, summed over every post-processing pass */
  counters: RenderCounters = { calls: 0, triangles: 0, points: 0, lines: 0, geometries: 0, textures: 0, programs: 0 };

  constructor(container: HTMLElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    this.renderer.setPixelRatio(this.pixelRatioFor(quality));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // r18x: PCFSoftShadowMap is gone; PCF is now soft
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // done in post
    this.renderer.info.autoReset = false; // counters are summed across composer passes, reset per frame
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 3500);
    this.buildComposer();
    window.addEventListener('resize', () => this.resize());
  }

  /** multiplies the quality tier's pixel ratio (0.5–1); set from the render-scale setting */
  renderScale = 1;
  private pixelRatioFor(q: Quality) {
    return Math.min(window.devicePixelRatio, q === 'high' ? 1.5 : q === 'medium' ? 1 : 0.75) * this.renderScale;
  }

  /** Switch tier and/or render scale without a reload: new pixel ratio and post-processing chain. */
  setQuality(q: Quality, renderScale = this.renderScale) {
    const tierChanged = q !== this.quality;
    this.quality = q; this.renderScale = renderScale;
    this.renderer.setPixelRatio(this.pixelRatioFor(q));
    if (tierChanged) {
      this.composer.dispose();
      this.ao = undefined; this.aoDisabled = false; this.bloomDisabled = false; this.frameNo = 0; this.nextCheck = 20; // re-run the black-frame check for the new chain
      this.buildComposer();
    }
    this.resize();
  }

  private buildComposer() {
    const { renderer, scene, camera, quality } = this;
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(scene, camera)); // N8AOPostPass only darkens a picture that is already there
    if (quality !== 'low' && !this.aoDisabled) {
      this.ao = new N8AOPostPass(scene, camera, window.innerWidth, window.innerHeight);
      this.ao.configuration.transparencyAware = false; // it would walk the whole scene and draw all glass twice more, every frame
      this.ao.configuration.distanceFalloff = 1.0;
      this.sizeShadows();
      this.ao.configuration.halfRes = quality === 'medium';
      this.ao.configuration.gammaCorrection = false;
      this.ao.setQualityMode(quality === 'high' ? 'Medium' : 'Performance');
      this.composer.addPass(this.ao as any);
    }
    // Bloom is for real HDR light (lamps, glints), not for every white wall: the threshold sits above 1.
    const exposure = new ExposureEffect();
    const bloom = new BloomEffect({ intensity: 0.5, luminanceThreshold: 1.2, luminanceSmoothing: 0.12, mipmapBlur: true, radius: 0.6 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const grade = new HueSaturationEffect({ saturation: 0.18 });
    const contrast = new BrightnessContrastEffect({ contrast: 0.1 });
    const vignette = new VignetteEffect({ darkness: 0.45, offset: 0.3 });
    this.fx = { exposure, bloom, tone, grade, contrast, vignette };
    this.hasBloom = quality !== 'low' && !this.bloomDisabled;
    this.shimmer = quality === 'low' ? undefined : new HeatEffect();
    const effects: any[] = [...(this.shimmer ? [this.shimmer] : []), exposure, ...(this.hasBloom ? [bloom] : []), tone, grade, contrast, vignette];
    this.composer.addPass(new EffectPass(camera, ...effects));
    this.composer.addPass(new EffectPass(camera, new SMAAEffect()));
  }

  /**
   * Safety net: should some graphics card fail at an extra pass, a plain picture beats a black one. Sample
   * the canvas a few frames in; if it is black, drop AO, and if it is still black, bloom.
   */
  private checkOutput() {
    const gl = this.renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    let sum = 0;
    for (let i = 1; i <= 4; i++) for (let j = 1; j <= 3; j++) {
      gl.readPixels(Math.floor((w * i) / 5), Math.floor((h * j) / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      sum += px[0] + px[1] + px[2];
    }
    if (sum === 0) {
      if (this.ao) { console.warn('[renderer] post-processing produced a black frame; disabling ambient occlusion'); this.aoDisabled = true; this.ao = undefined; }
      else { console.warn('[renderer] still black without ambient occlusion; disabling bloom'); this.bloomDisabled = true; }
      this.composer.dispose();
      this.buildComposer();
      this.frameNo = 0; this.nextCheck = 3; // check the new chain again, soon
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  render(dt: number) {
    this.renderer.info.reset();
    if (this.fx) this.fx.exposure.exposure = this.exposure;
    this.shimmer?.set(this.heat, dt, this.camera);
    this.composer.render(dt);
    this.counters = readCounters(this.renderer);
    this.frameNo++;
    if ((this.ao || this.hasBloom) && this.frameNo >= this.nextCheck) {
      this.nextCheck = this.frameNo < 120 ? 120 : this.frameNo + 900;
      this.checkOutput();
    }
  }
}
