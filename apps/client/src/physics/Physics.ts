import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };

/** Collision layers (bit flags). */
export const L = {
  WORLD: 1 << 0,
  VEHICLE: 1 << 1,
  CHARACTER: 1 << 2,
  RAGDOLL: 1 << 3,
  PROP: 1 << 4,
  /** rays and footsteps: vehicles and people answer to them, though their bodies never push each other about */
  SENSE: 1 << 5,
} as const;

/** Rapier InteractionGroups: membership in the high 16 bits, filter (what it collides with) in the low 16. */
export const groups = (member: number, filter: number) => ((member & 0xffff) << 16) | (filter & 0xffff);
export const ALL = 0xffff;

export const FIXED_DT = 1 / 60;

export class Physics {
  world!: RAPIER.World;
  eventQueue!: RAPIER.EventQueue;
  private acc = 0;
  /** Called once per fixed step, before world.step(). */
  onFixed: ((dt: number) => void)[] = [];
  /** Called once per fixed step, after world.step(). */
  onAfterFixed: ((dt: number) => void)[] = [];
  /** Interpolation alpha for rendering between the last two fixed steps. */
  alpha = 0;

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_DT;
    this.eventQueue = new RAPIER.EventQueue(true);
  }

  step(dt: number) {
    this.acc += Math.min(dt, 0.1);
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 5) {
      for (const f of this.onFixed) f(FIXED_DT);
      this.world.step(this.eventQueue);
      for (const f of this.onAfterFixed) f(FIXED_DT);
      this.acc -= FIXED_DT;
      steps++;
    }
    this.alpha = this.acc / FIXED_DT;
  }

  /** Cast a ray and return hit distance + collider, or null. */
  raycast(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, maxToi: number, filterGroups?: number, exclude?: RAPIER.RigidBody) {
    const ray = new RAPIER.Ray(o, d);
    const hit = this.world.castRay(ray, maxToi, true, undefined, filterGroups, undefined, exclude);
    return hit ? { toi: hit.timeOfImpact, collider: hit.collider } : null;
  }

  /** The same, with the way the surface faces. */
  touch(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, maxToi: number, filterGroups?: number) {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(o, d), maxToi, true, undefined, filterGroups); return hit ? { toi: hit.timeOfImpact, normal: hit.normal, collider: hit.collider } : null;
  }

  /** Is there anything within `radius` of this spot? */
  occupied(at: { x: number; y: number; z: number }, radius: number, filterGroups?: number, exclude?: RAPIER.RigidBody) {
    return !!this.world.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(radius), undefined, filterGroups, undefined, exclude);
  }
}
