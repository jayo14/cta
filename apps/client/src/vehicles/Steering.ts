import * as THREE from 'three';

/** A car's steering wheel: its hub in the vehicle's frame, how far the column is tipped up from level (radians), and the radius of the rim. */
export interface SteeringWheel { at: [number, number, number]; lean: number; r: number }
export const STEERING = {
  saloon: { at: [0.375, 0.335, 0.5], lean: 0.4, r: 0.186 }, suv: { at: [0.37, 0.39, 0.46], lean: 0.42, r: 0.19 }, suv08: { at: [0.38, 0.41, 0.5], lean: 0.42, r: 0.19 },
  korope: { at: [0.33, 0.52, 0.86], lean: 0.72, r: 0.195 }, danfo: { at: [0.5, 0.665, 1.79], lean: 0.75, r: 0.215 },
} satisfies Record<string, SteeringWheel>;

/** How far the steering wheel is turned for an angle of the front wheels, both left positive. A real one goes round twice; this is what reads well. */
export const wheelTurn = (steer: number) => THREE.MathUtils.clamp(steer * 3.4, -2, 2);
/** How far the driver's hands follow it round before they would have to let go. */
export const handsTurn = (steer: number) => THREE.MathUtils.clamp(steer * 3.4, -0.8, 0.8);
/** Where the hands hold a wheel, a little above its middle (left palm; the right one mirrors it), and the column they turn about, pointing at the driver. */
export function held(w: SteeringWheel, clock = 1.25) {
  const up = w.r * Math.cos(clock);
  return { grip: new THREE.Vector3(w.r * Math.sin(clock), w.at[1] + up * Math.cos(w.lean), w.at[2] + up * Math.sin(w.lean)), pivot: new THREE.Vector3(...w.at), axis: new THREE.Vector3(0, Math.sin(w.lean), -Math.cos(w.lean)), rim: true };
}
