import * as THREE from 'three';

/** A rough wooden club: a planed hardwood stick, tape on the grip and a few nails at the head. Grip at the origin, head along +Z. */
export function clubMesh() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.85 });
  const tape = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6 });
  const nail = new THREE.MeshStandardMaterial({ color: 0x9a9ea3, roughness: 0.35, metalness: 0.9 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.022, 0.72, 8), wood);
  shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.26;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 8), tape);
  grip.rotation.x = Math.PI / 2; grip.position.z = -0.02;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), wood); knob.position.z = -0.12;
  for (const m of [shaft, grip, knob]) { m.castShadow = true; g.add(m); }
  for (let i = 0; i < 5; i++) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.002, 0.07, 4), nail);
    const a = (i / 5) * Math.PI * 2;
    n.position.set(Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.5 + (i % 2) * 0.06);
    n.rotation.z = a - Math.PI / 2; n.rotation.order = 'ZXY';
    g.add(n);
  }
  return g;
}

/** Fix a held item to a hand bone so it follows the animation. `dir` is the item's +Z in world space for the current pose. */
export function attachToHand(item: THREE.Object3D, hand: THREE.Bone, dir: THREE.Vector3, offset = new THREE.Vector3()) {
  hand.updateWorldMatrix(true, false);
  const p = hand.getWorldPosition(new THREE.Vector3()).add(offset);
  item.position.copy(p);
  item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
  item.updateMatrixWorld(true);
  hand.attach(item);
}
