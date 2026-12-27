import * as THREE from 'three';

/** Short-lived gunfire visuals: muzzle flash, tracer streak and an impact puff. Pooled, no allocation per shot. */
export class ShotFX {
  private flash: THREE.Sprite;
  /** the one lamp for everything that flares up: a muzzle, a fire, a blast (see core/Havoc.ts); adding lights to the scene while playing would stop the picture */
  readonly light = new THREE.PointLight(0xffc070, 0, 12, 2);
  /** the muzzle flash has the lamp right now */
  get busy() { return this.t < 0.06; }
  private tracer: THREE.Line;
  private puff: THREE.Sprite;
  private t = 1;

  constructor(scene: THREE.Scene) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,230,1)'); grad.addColorStop(0.3, 'rgba(255,200,90,.9)'); grad.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.setScalar(0.45);
    this.puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xbfb6a8, depthWrite: false, transparent: true }));
    this.puff.scale.setScalar(0.3);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.tracer = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tracer.frustumCulled = false;
    for (const o of [this.flash, this.puff, this.tracer]) { o.visible = false; scene.add(o); }
    scene.add(this.light);
  }

  shot(from: THREE.Vector3, to: THREE.Vector3, impact: boolean) {
    this.t = 0;
    this.flash.position.copy(from); this.flash.material.rotation = Math.random() * Math.PI;
    this.light.position.copy(from); this.light.color.set(0xffc070); this.light.distance = 12;
    const pos = this.tracer.geometry.attributes.position as THREE.BufferAttribute;
    // the streak covers the middle of the path, like a fast bullet caught by the shutter
    const a = from.clone().lerp(to, 0.15), b = from.clone().lerp(to, 0.85);
    pos.setXYZ(0, a.x, a.y, a.z); pos.setXYZ(1, b.x, b.y, b.z); pos.needsUpdate = true;
    this.puff.position.copy(to); this.puff.visible = impact;
    this.flash.visible = this.tracer.visible = true;
  }

  update(dt: number) {
    if (this.t >= 1) return;
    this.t += dt;
    const k = this.t;
    this.flash.visible = k < 0.05;
    if (k < 0.06) this.light.intensity = 30; else if (k - dt < 0.06) this.light.intensity = 0;
    this.tracer.visible = k < 0.07;
    (this.tracer.material as THREE.LineBasicMaterial).opacity = 1 - k / 0.07;
    if (this.puff.visible) {
      this.puff.scale.setScalar(0.3 + k * 1.6);
      this.puff.material.opacity = Math.max(0, 0.8 - k * 1.6);
      if (k > 0.5) this.puff.visible = false;
    }
  }
}
