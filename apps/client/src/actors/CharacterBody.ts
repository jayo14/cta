import * as THREE from 'three';
import { Physics, RAPIER, L, groups } from '../physics/Physics';
import { ANIM } from '../anim/Flags';

export const CAPSULE_HALF = 0.55;
/**
 * Gravity (m/s²): a little heavier than real feels better in third person, easing near the top
 * of a jump so there is a moment of hang. Only after a real rise (`hung`), never stepping off
 * a kerb. Pure, so the jump arc can be tested without the physics world.
 */
export function gravityFor(vy: number, hung: boolean): number {
  return ANIM.hangTime && hung && Math.abs(vy) < 1.6 ? 12 : 22;
}
export const CAPSULE_R = 0.3;
/** half the straight part of the capsule when somebody crouches */
const LOW_HALF = 0.2;
/** two people keep this far apart, middle to middle (m) */
export const ELBOW_ROOM = 0.56;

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
  /** Everybody on their feet, to keep them out of each other. People are not steps: nobody can climb onto anybody's head. */
  static readonly all = new Set<CharacterBody>();
  /** how hard it is to push this one aside, and whether anybody bumps into them at all */
  weight = 1; on = true;
  /** the last one bumped into, and how fast that went (m/s); the owner reads and clears it */
  bump: { who: CharacterBody; speed: number } | null = null;
  private hung = false;
  private half = CAPSULE_HALF; private get centre() { return this.half + CAPSULE_R; }
  private queryGroups = groups(L.CHARACTER | L.SENSE, L.WORLD | L.VEHICLE | L.PROP);
  private push = new THREE.Vector2();

  constructor(private physics: Physics, pos: THREE.Vector3) {
    const w = physics.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y + this.centre, pos.z));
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
    this.feet.copy(pos); CharacterBody.all.add(this);
  }

  get low() { return this.half < CAPSULE_HALF; }
  /** Crouch or stand up. Standing up fails where something is overhead. */
  crouch(on: boolean) {
    if (on === this.low) return true; const t = this.body.translation(), was = this.centre;
    if (!on && this.physics.world.intersectionWithShape({ x: t.x, y: t.y - was + CAPSULE_HALF + CAPSULE_R + 0.06, z: t.z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(CAPSULE_HALF, CAPSULE_R - 0.04), undefined, this.queryGroups, this.collider)) return false;
    this.half = on ? LOW_HALF : CAPSULE_HALF; this.collider.setHalfHeight(this.half); const y = t.y - was + this.centre; this.body.setTranslation({ x: t.x, y, z: t.z }, true); this.body.setNextKinematicTranslation({ x: t.x, y, z: t.z }); return true;
  }

  /** Shoulder to shoulder: the overlap with other people, shared by weight, comes off this step; walking into somebody is slowed. */
  private elbow(v: { x: number; z: number }, dt: number) {
    for (const o of CharacterBody.all) {
      if (o === this || !o.on || Math.abs(o.feet.y - this.feet.y) > 1.3) continue; const dx = this.feet.x - o.feet.x, dz = this.feet.z - o.feet.z, d2 = dx * dx + dz * dz; if (d2 > ELBOW_ROOM * ELBOW_ROOM) continue;
      const d = Math.sqrt(d2) || 0.01, nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0, share = o.weight / (o.weight + this.weight), into = -(v.x * nx + v.z * nz) / dt; if (into > 0.6 && (!this.bump || into > this.bump.speed)) this.bump = { who: o, speed: into };
      if (into > 0) { v.x += nx * into * dt * share * 0.9; v.z += nz * into * dt * share * 0.9; o.nudge(-nx * into * dt * (1 - share) * 0.9, -nz * into * dt * (1 - share) * 0.9); }
      const out = Math.min(ELBOW_ROOM - d, 1.6 * dt) * share; v.x += nx * out; v.z += nz * out;
    }
  }

  /** Something leans on them (a slowly moving vehicle): this many metres are added to their next step. */
  nudge(x: number, z: number) { this.push.x += x; this.push.y += z; }

  /** Move by a horizontal velocity (m/s) for dt seconds, applying gravity. */
  move(vx: number, vz: number, dt: number) {
    if (this.vy > 2) this.hung = true; if (this.grounded) this.hung = false;
    this.vy -= gravityFor(this.vy, this.hung) * dt;
    if (this.grounded && this.vy < 0) this.vy = -2;
    const desired = { x: vx * dt, y: this.vy * dt, z: vz * dt }; if (this.on) this.elbow(desired, dt); desired.x += this.push.x; desired.z += this.push.y; this.push.set(0, 0);
    this.kcc.computeColliderMovement(this.collider, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.queryGroups);
    const m = this.kcc.computedMovement();
    const t = this.body.translation();
    const next = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
    // once a capsule is a little way into the ground the controller lets it sink further: put the feet back on top
    if (this.vy <= 0) { const y = next.y - this.centre, g = this.physics.raycast({ x: next.x, y: y + 0.8, z: next.z }, { x: 0, y: -1, z: 0 }, 0.8, this.queryGroups); if (g && g.toi < 0.788 && g.toi > 0.05) next.y += 0.8 - g.toi; }
    this.body.setNextKinematicTranslation(next);
    this.grounded = this.kcc.computedGrounded();
    if (this.grounded && this.vy < 0) this.vy = 0;
    // hit head on ceiling
    if (!this.grounded && this.vy > 0 && m.y < desired.y * 0.5) this.vy = 0;
    this.feet.set(next.x, next.y - this.centre, next.z);
  }

  teleport(p: THREE.Vector3) {
    this.body.setTranslation({ x: p.x, y: p.y + this.centre, z: p.z }, true);
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y + this.centre, z: p.z });
    this.feet.copy(p); this.vy = 0;
  }

  setEnabled(on: boolean) { this.collider.setEnabled(on); this.on = on; }

  private gone = false;
  /** Safe to call twice: someone swept away while their model loads is disposed again when it arrives, and Rapier panics on a second removal. */
  dispose() {
    if (this.gone) return;
    this.gone = true; CharacterBody.all.delete(this);
    this.physics.world.removeCharacterController(this.kcc);
    this.physics.world.removeRigidBody(this.body);
  }
}
