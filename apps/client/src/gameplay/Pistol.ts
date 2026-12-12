import * as THREE from 'three';

/** Ammo, fire rate and reload timing for the player's pistol. No rendering in here except the gun model. */
export class Pistol {
  readonly magSize = 12;
  readonly fireDelay = 0.26;
  readonly reloadTime = 1.6;
  mag = 12;
  reserve = 36;
  private cooldown = 0;
  reloadT = 0;

  get reloading() { return this.reloadT > 0; }
  get empty() { return this.mag === 0 && this.reserve === 0; }

  /** Try to fire. Returns true if a round left the barrel. Starts a reload when the magazine runs dry. */
  fire() {
    if (this.cooldown > 0 || this.reloading) return false;
    if (this.mag === 0) { this.startReload(); return false; }
    this.mag--; this.cooldown = this.fireDelay;
    if (this.mag === 0) this.startReload();
    return true;
  }

  startReload() {
    if (this.reloading || this.mag === this.magSize || this.reserve === 0) return false;
    this.reloadT = this.reloadTime;
    return true;
  }

  /** Advance timers. Returns true on the step the reload completes. */
  update(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        this.reloadT = 0;
        const take = Math.min(this.magSize - this.mag, this.reserve);
        this.mag += take; this.reserve -= take;
        return true;
      }
    }
    return false;
  }

  addAmmo(n: number) { this.reserve = Math.min(120, this.reserve + n); }
}

/** A small low-poly handgun, muzzle along +Z, grip at the origin. */
export function pistolMesh() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45, metalness: 0.6 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x3a2f26, roughness: 0.8 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.035, 0.19), metal); slide.position.set(0, 0.035, 0.06);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.15), metal); frame.position.set(0, 0.008, 0.05);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), grip); handle.position.set(0, -0.035, -0.005); handle.rotation.x = -0.25;
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 4, 8, Math.PI), metal); guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -0.005, 0.04);
  for (const m of [slide, frame, handle, guard]) { m.castShadow = true; g.add(m); }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.035, 0.16); muzzle.name = 'muzzle'; g.add(muzzle);
  g.scale.setScalar(1.3); // a touch larger than life so it reads at third-person distance
  return g;
}
