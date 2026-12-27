import * as THREE from 'three';
import { Physics, RAPIER, L, groups } from '../physics/Physics';

export const CAPSULE_HALF = 0.55;
export const CAPSULE_R = 0.3;
const CENTER_Y = CAPSULE_HALF + CAPSULE_R; // capsule centre above the feet

/**
 * Kinematic capsule moved with Rapier's character controller (slopes, steps, sliding along walls).
 * Solver contacts only with world/props; movement queries also treat vehicles and other people as obstacles.
 */
export class CharacterBody {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  kcc: RAPIER.KinematicCharacterController;
  vy = 0;
  grounded = false;
  readonly feet = new THREE.Vector3();
  private queryGroups = groups(L.CHARACTER | L.SENSE, L.WORLD | L.VEHICLE | L.PROP | L.CHARACTER);
  private push = new THREE.Vector2();

  constructor(private physics: Physics, pos: THREE.Vector3) {
    const w = physics.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y + CENTER_Y, pos.z));
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_R).setCollisionGroups(groups(L.CHARACTER, L.WORLD | L.PROP | L.CHARACTER | L.SENSE)),
      this.body,
    );
    this.kcc = w.createCharacterController(0.03);
    this.kcc.enableAutostep(0.45, 0.2, false);
    this.kcc.enableSnapToGround(0.35);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    this.kcc.setApplyImpulsesToDynamicBodies(true);
    this.kcc.setCharacterMass(2.5); // all it does is push things: a person may rock a parked keke, not walk off with it
    this.feet.copy(pos);
  }

  /** Something leans on them (a slowly moving vehicle): this many metres are added to their next step. */
  nudge(x: number, z: number) { this.push.set(x, z); }

  /** Move by a horizontal velocity (m/s) for dt seconds, applying gravity. */
  move(vx: number, vz: number, dt: number) {
    this.vy -= 22 * dt; // a little heavier than real gravity feels better in third person
    if (this.grounded && this.vy < 0) this.vy = -2;
    const desired = { x: vx * dt + this.push.x, y: this.vy * dt, z: vz * dt + this.push.y }; this.push.set(0, 0);
    this.kcc.computeColliderMovement(this.collider, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.queryGroups);
    const m = this.kcc.computedMovement();
    const t = this.body.translation();
    const next = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
    this.body.setNextKinematicTranslation(next);
    this.grounded = this.kcc.computedGrounded();
    if (this.grounded && this.vy < 0) this.vy = 0;
    // hit head on ceiling
    if (!this.grounded && this.vy > 0 && m.y < desired.y * 0.5) this.vy = 0;
    this.feet.set(next.x, next.y - CENTER_Y, next.z);
  }

  teleport(p: THREE.Vector3) {
    this.body.setTranslation({ x: p.x, y: p.y + CENTER_Y, z: p.z }, true);
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y + CENTER_Y, z: p.z });
    this.feet.copy(p); this.vy = 0;
  }

  setEnabled(on: boolean) { this.collider.setEnabled(on); }

  private gone = false;
  /** Safe to call twice: someone swept away while their model loads is disposed again when it arrives, and Rapier panics on a second removal. */
  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.physics.world.removeCharacterController(this.kcc);
    this.physics.world.removeRigidBody(this.body);
  }
}
