import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SWAY, Sway, drapeSkirt } from '../anim/Sway';
import { addKnees, cutAtKnee, LOWER } from '../people/Skirt';

const HIP = 0.86, KNEE = 0.48, ANKLE = 0.07, rad = (d: number) => (d * Math.PI) / 180;

/** Hips, two legs and the panels, with the four lower halves the game adds. */
function figure() {
  const scene = new THREE.Group(), hips = new THREE.Bone(), bones: THREE.Bone[] = [hips]; hips.name = 'hips'; hips.position.y = HIP; scene.add(hips);
  const add = (name: string, parent: THREE.Object3D, x: number, y: number, z = 0) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); parent.add(b); bones.push(b); return b; };
  const legs = ([['L', 1], ['R', -1]] as const).map(([s, k]) => { const t = add(`thigh.${s}`, hips, 0.1 * k, 0), n = add(`shin.${s}`, t, 0, KNEE - HIP), f = add(`foot.${s}`, n, 0, ANKLE - KNEE); return [t, n, f] as [THREE.Object3D, THREE.Object3D, THREE.Object3D]; });
  while (bones.length < 23) add(`spare${bones.length}`, hips, 0, 0); add('skirt_front', hips, 0, 0); add('skirt_back', hips, 0, 0); add('braids', hips, 0, 0.6);
  scene.updateMatrixWorld(true); const hands = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); hands.name = 'hands'; hands.bind(new THREE.Skeleton(bones)); scene.add(hands); addKnees(scene);
  const by = (n: string) => hands.skeleton.bones.find((b) => b.name === n)!, front = new Sway(by('skirt_front'), SWAY.skirt_front), back = new Sway(by('skirt_back'), SWAY.skirt_back), low = LOWER.map(([n]) => new Sway(by(n), SWAY[n]));
  /** thigh and knee of each leg in degrees: thigh forward, knee bent back */
  const pose = (l: [number, number], r: [number, number]) => { [l, r].forEach(([t, k], i) => { legs[i][0].rotation.x = -rad(t); legs[i][1].rotation.x = rad(k); }); drapeSkirt(front, back, legs, low); for (const s of [front, back, ...low]) s.bone.quaternion.copy(s.hang); scene.updateMatrixWorld(true); };
  /** where a point of the cloth on the standing figure goes with a bone */
  const cloth = (n: string, at: THREE.Vector3) => { const i = hands.skeleton.bones.findIndex((b) => b.name === n); return at.clone().applyMatrix4(hands.skeleton.boneInverses[i]).applyMatrix4(hands.skeleton.bones[i].matrixWorld); };
  return { hands, pose, cloth, legs };
}

describe('a skirt below the knee', () => {
  it('gets four bones of its own, and changes nothing while somebody stands', () => {
    const f = figure(); expect(f.hands.skeleton.bones.length).toBe(30); f.pose([0, 0], [0, 0]);
    for (const [n] of LOWER) { const at = new THREE.Vector3(0.1, 0.3, n.includes('back') ? -0.18 : 0.12); expect(f.cloth(n, at).distanceTo(at), n).toBeLessThan(1e-4); }
  });
  it('lies behind the calf, however high the heel comes up', () => {
    const f = figure();
    /** least distance of the cloth from the bone of the calf, towards its back (m), with the panel `n` */
    const clear = (n: string, thigh: number, knee: number) => {
      f.pose([thigh, knee], [20, 10]); const k = f.legs[0][1].getWorldPosition(new THREE.Vector3()), along = f.legs[0][2].getWorldPosition(new THREE.Vector3()).sub(k).normalize(), behind = new THREE.Vector3(0, -along.z, along.y);
      return Math.min(...[0.42, 0.34, 0.26, 0.18].map((y) => f.cloth(n, new THREE.Vector3(0.1, y, -0.12 - (0.5 - y) * 0.28)).sub(k).dot(behind)));
    };
    for (const [thigh, knee] of [[0, 20], [0, 50], [-10, 60], [0, 90], [25, 100], [-5, 110]] as const) expect(clear('skirt_back_L', thigh, knee), `thigh ${thigh}, knee ${knee}`).toBeGreaterThan(0.03);
    expect(clear('skirt_back', 0, 90)).toBeLessThan(-0.1); // what one stiff panel did
  });
  it('hangs down from a lifted knee instead of sticking out like a board', () => {
    const f = figure(); f.pose([70, 80], [0, 0]); const knee = f.cloth('skirt_front', new THREE.Vector3(0.1, KNEE + 0.05, 0.05)), hem = f.cloth('skirt_front_L', new THREE.Vector3(0.1, 0.15, 0.05));
    expect(knee.z).toBeGreaterThan(0.25); expect(hem.y).toBeLessThan(knee.y - 0.3); expect(hem.z - knee.z).toBeLessThan(0.16);
  });
  it('goes from the two panels to the four halves bit by bit, and every point still adds up', () => {
    const y = [0.7, 0.6, 0.55, 0.53, 0.5, 0.45, 0.2], n = y.length * 3, P = new Float32Array(n * 3), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
    y.forEach((h, i) => [-0.15, 0, 0.15].forEach((x, k) => { const o = i * 3 + k; P.set([x, h, -0.1], o * 3); J.set([24, 23, 10, 18], o * 4); W.set([180, 29, 23, 23], o * 4); })); const was = W.slice();
    cutAtKnee(J, W, 0, n, P, 1, KNEE); const share = (o: number, b: number) => [0, 1, 2, 3].reduce((s, c) => s + (J[o * 4 + c] === b ? W[o * 4 + c] : 0), 0);
    for (let o = 0; o < n; o++) expect(W[o * 4] + W[o * 4 + 1] + W[o * 4 + 2] + W[o * 4 + 3]).toBe(255);
    expect([...W.slice(0, 24)]).toEqual([...was.slice(0, 24)]); // above the knee as it was
    const hem = (y.length - 1) * 3; expect(share(hem, 29)).toBeGreaterThan(200); expect(share(hem + 2, 28)).toBeGreaterThan(200); expect(Math.abs(share(hem + 1, 28) - share(hem + 1, 29))).toBeLessThan(3); expect(share(hem, 24)).toBe(0);
  });
});
