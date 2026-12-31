import * as THREE from 'three';

/**
 * Knees for skirts. The garment files hand a skirt, a dress or a robe to two stiff panels that hinge at the hips, one in front and
 * one behind (tools/people/pack.py). That is enough above the knee. Below it a heel that comes up behind would go straight through
 * the cloth, so each panel is cut into a left and a right half there, with a hinge of its own that anim/Sway.ts turns by the calf.
 */
const FRONT = 23, BACK = 24, FIRST = 26;
/** the four lower halves in the order of their bones, and the panel each hangs from */
export const LOWER = [['skirt_front_L', 'skirt_front'], ['skirt_front_R', 'skirt_front'], ['skirt_back_L', 'skirt_back'], ['skirt_back_R', 'skirt_back']] as const;
/** How far over the knee the hinge is and how far in front of or behind it (m); the cloth bends over this much height either side of it. */
const OVER = 0.05, OUT = 0.05, BEND = [0.07, -0.05] as const;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Gives a skeleton the four bones. Call once, on the rig everybody is copied from. */
export function addKnees(scene: THREE.Object3D) {
  const s = (scene.getObjectByName('hands') as THREE.SkinnedMesh).skeleton, bind = (name: string) => s.boneInverses[s.bones.findIndex((b) => b.name === name || b.name === THREE.PropertyBinding.sanitizeNodeName(name))]?.clone().invert(); if (s.bones.length !== FIRST) return;
  for (const [i, [name, from]] of LOWER.entries()) {
    const panel = s.bones.find((b) => b.name === from), top = bind(from), knee = bind(i % 2 ? 'shin.R' : 'shin.L'); if (!panel || !top || !knee) return;
    const at = new THREE.Vector3().setFromMatrixPosition(knee), bone = new THREE.Bone(); at.y += OVER; at.z += i < 2 ? OUT : -OUT; bone.name = name;
    bone.position.copy(at).applyMatrix4(top.clone().invert()); panel.add(bone); s.bones.push(bone); s.boneInverses.push(top.multiply(new THREE.Matrix4().makeTranslation(bone.position.x, bone.position.y, bone.position.z)).invert());
  }
}

/** Hands the part of a garment below the knee over to the lower halves. `p`: its places on the standing figure, `mm` of them to the metre; `knee`: how high that figure's knee is. */
export function cutAtKnee(joints: Uint8Array, weights: Uint8Array, at: number, n: number, p: ArrayLike<number>, mm: number, knee: number) {
  const best: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const o = (at + i) * 4, k = smooth(knee + OVER + BEND[0], knee + OVER + BEND[1], p[i * 3 + 1] * mm); if (!k) continue;
    let f = 0, b = 0; for (let c = 0; c < 4; c++) { if (joints[o + c] === FRONT) f += weights[o + c]; else if (joints[o + c] === BACK) b += weights[o + c]; } if (f + b < 1) continue;
    const left = smooth(-0.06, 0.06, p[i * 3] * mm), front = f / (f + b); best.length = 0;
    for (let c = 0; c < 4; c++) best.push([joints[o + c], weights[o + c] * (1 - k)]);
    for (const [c, w] of [front * left, front * (1 - left), (1 - front) * left, (1 - front) * (1 - left)].entries()) best.push([FIRST + c, w * 255 * k]);
    best.sort((x, y) => y[1] - x[1]); const sum = best[0][1] + best[1][1] + best[2][1] + best[3][1]; let rest = 255;
    for (let c = 3; c >= 0; c--) { const w = c ? Math.round((best[c][1] / sum) * 255) : rest; joints[o + c] = w ? best[c][0] : 0; weights[o + c] = w; rest -= w; }
  }
}
