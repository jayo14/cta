import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Procedurally built, stylised vehicle meshes. Forward is +Z, left is +X. Origin = chassis centre. */
export interface VehicleMesh {
  body: THREE.Group;
  wheels: THREE.Object3D[];
  headlights: THREE.Mesh[];
  taillights: THREE.Mesh[];
}

const paint = (color: number, rough = 0.35) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 });
const matte = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 });
const glass = () => new THREE.MeshPhysicalMaterial({ color: 0x1b2430, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.72, clearcoat: 1 });
const chrome = () => new THREE.MeshStandardMaterial({ color: 0xd0d0d0, roughness: 0.2, metalness: 1 });
const lightMat = (color: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.3 });

function roundedBox(w: number, h: number, d: number, r: number, seg = 3) {
  // Rounded box from an extruded rounded rectangle (profile in X/Y, extruded along Z) with bevel.
  const shape = new THREE.Shape();
  const x = -w / 2 + r, y = -h / 2 + r, ww = w - 2 * r, hh = h - 2 * r;
  shape.moveTo(x, y - r + r);
  shape.absarc(x, y, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(x + ww, y, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(x + ww, y + hh, r, 0, Math.PI * 0.5, false);
  shape.absarc(x, y + hh, r, Math.PI * 0.5, Math.PI, false);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: seg, curveSegments: seg });
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeVertexNormals();
  return g;
}

/** Side-profile extrusion: profile points in (z, y), extruded across width (x). */
function profileBody(profile: [number, number][], width: number, bevel = 0.06) {
  const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2); // profile z -> world z, extrude -> world x
  g.computeVertexNormals();
  return g;
}

export function makeWheel(radius: number, width: number, rimColor = 0xb8b8b8) {
  const g = new THREE.Group();
  // one finish for every wheel part (satin rubber, dull alloy) so a wheel merges into a single draw
  const wm = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.25 });
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20, 1), wm(0x151515));
  tyre.rotation.z = Math.PI / 2;
  const tread = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, radius * 0.12, 6, 20), wm(0x1d1d1d));
  tread.rotation.y = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 1.04, 10), wm(rimColor));
  rim.rotation.z = Math.PI / 2;
  // spokes make rotation visible
  const spokes = new THREE.Mesh(new THREE.BoxGeometry(width * 1.08, radius * 1.1, radius * 0.12), wm(0x777777));
  const spokes2 = spokes.clone(); spokes2.rotation.x = Math.PI / 2;
  g.add(tyre, tread, rim, spokes, spokes2);
  // wheels sit inside the body's shadow; letting them cast too costs a shadow draw each for nothing visible
  g.traverse((o) => { o.castShadow = false; });
  return g;
}

export function makeSaloon(color: number): VehicleMesh {
  const body = new THREE.Group();
  const p = paint(color);
  // lower body side profile (z forward, y up), Camry-ish
  const lower: [number, number][] = [
    [-2.25, -0.25], [2.25, -0.25], [2.32, 0.05], [2.25, 0.28], [1.2, 0.38], [-1.6, 0.4], [-2.2, 0.32], [-2.3, 0.05],
  ];
  const lowerMesh = new THREE.Mesh(profileBody(lower, 1.78), p);
  // cabin
  const cabin: [number, number][] = [[1.25, 0.36], [0.35, 0.92], [-0.95, 0.94], [-1.7, 0.4]];
  const cabinGeo = profileBody(cabin, 1.56, 0.08);
  const cabinMesh = new THREE.Mesh(cabinGeo, glass());
  // roof panel over the glasshouse
  const roof = new THREE.Mesh(roundedBox(1.5, 0.06, 1.25, 0.03), p);
  roof.position.set(0, 0.96, -0.3);
  // pillars
  const pillarGeo = new THREE.BoxGeometry(0.08, 0.6, 0.08);
  for (const sx of [-0.74, 0.74]) {
    const b = new THREE.Mesh(pillarGeo, p); b.position.set(sx, 0.66, -0.3); body.add(b);
  }
  // bumpers, grille, lights
  const bumperMat = matte(0x1c1c1c, 0.6);
  const fb = new THREE.Mesh(roundedBox(1.8, 0.22, 0.2, 0.05), bumperMat); fb.position.set(0, -0.12, 2.28);
  const rb = fb.clone(); rb.position.z = -2.3;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.05), matte(0x0e0e0e, 0.4)); grille.position.set(0, 0.12, 2.3);
  const hlGeo = new THREE.BoxGeometry(0.38, 0.12, 0.06);
  const hl1 = new THREE.Mesh(hlGeo, lightMat(0xfff4d6)); hl1.position.set(0.62, 0.15, 2.27);
  const hl2 = hl1.clone(); hl2.position.x = -0.62; hl2.material = hl1.material;
  const tl1 = new THREE.Mesh(hlGeo, lightMat(0xc1121f)); tl1.position.set(0.66, 0.2, -2.29);
  const tl2 = tl1.clone(); tl2.position.x = -0.66;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.02), matte(0xf0f0e0, 0.5)); plate.position.set(0, -0.05, -2.41);
  // mirrors
  const mirGeo = new THREE.BoxGeometry(0.16, 0.1, 0.1);
  for (const sx of [-0.95, 0.95]) { const m = new THREE.Mesh(mirGeo, p); m.position.set(sx, 0.48, 0.95); body.add(m); }
  // wheel arches (dark)
  const archGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.8, 16, 1, true, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2); archGeo.rotateX(Math.PI / 2);
  for (const z of [1.35, -1.35]) { const a = new THREE.Mesh(archGeo, matte(0x0a0a0a, 1)); a.position.set(0, -0.2, z); a.rotation.x = -Math.PI / 2; body.add(a); }
  body.add(lowerMesh, cabinMesh, roof, fb, rb, grille, hl1, hl2, tl1, tl2, plate);
  body.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  const wheels = [[0.78, 1.35], [-0.78, 1.35], [0.78, -1.35], [-0.78, -1.35]].map(() => makeWheel(0.33, 0.24));
  return { body, wheels, headlights: [hl1, hl2], taillights: [tl1, tl2] };
}

/** Lagos danfo: yellow minibus with black stripes. */
export function makeDanfo(): VehicleMesh {
  const body = new THREE.Group();
  const yellow = paint(0xf2b705, 0.5);
  const box = new THREE.Mesh(roundedBox(2.0, 1.75, 4.9, 0.18), yellow); box.position.set(0, 0.62, 0);
  const nose = new THREE.Mesh(roundedBox(1.95, 0.7, 0.6, 0.15), yellow); nose.position.set(0, 0.0, 2.55);
  const stripeMat = matte(0x111111, 0.6);
  for (const y of [0.1, 0.45]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.03, 0.08, 4.6), stripeMat); s.position.set(0, y, 0); body.add(s);
  }
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.6, 4.2), glass()); win.position.set(0, 1.05, -0.15);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 0.05), glass()); ws.position.set(0, 1.0, 2.46); ws.rotation.x = -0.25;
  const hlGeo = new THREE.BoxGeometry(0.3, 0.2, 0.05);
  const hl1 = new THREE.Mesh(hlGeo, lightMat(0xfff4d6)); hl1.position.set(0.7, 0.1, 2.86);
  const hl2 = hl1.clone(); hl2.position.x = -0.7;
  const tl1 = new THREE.Mesh(hlGeo, lightMat(0xc1121f)); tl1.position.set(0.8, 0.3, -2.46);
  const tl2 = tl1.clone(); tl2.position.x = -0.8;
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 3.6), chrome()); rack.position.set(0, 1.55, -0.2);
  body.add(box, nose, win, ws, hl1, hl2, tl1, tl2, rack);
  body.position.y = 0.1;
  body.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  const wheels = [0, 1, 2, 3].map(() => makeWheel(0.38, 0.28));
  return { body, wheels, headlights: [hl1, hl2], taillights: [tl1, tl2] };
}

/** Keke NAPEP (auto-rickshaw): yellow body, green trim, canvas roof, single front wheel. */
export function makeKeke(color = 0xf2c200): VehicleMesh {
  const body = new THREE.Group();
  const shell = paint(color, 0.45);
  const trim = paint(0x1f7a3a, 0.5);
  // floor pan + rear tub
  const tubProfile: [number, number][] = [[-1.25, -0.2], [0.45, -0.2], [0.45, 0.35], [-0.2, 0.45], [-1.25, 0.45]];
  const tub = new THREE.Mesh(profileBody(tubProfile, 1.28, 0.05), shell);
  // front cowl (narrow) around the driver
  const cowlProfile: [number, number][] = [[0.45, -0.2], [1.25, -0.1], [1.35, 0.35], [1.15, 0.75], [0.6, 0.85], [0.45, 0.5]];
  const cowl = new THREE.Mesh(profileBody(cowlProfile, 1.1, 0.06), shell);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 2.3), trim); stripe.position.set(0, 0.22, -0.1);
  // windscreen
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.65), glass()); ws.position.set(0, 1.12, 1.02); ws.rotation.x = -0.25;
  // canopy: posts + roof
  const postMat = matte(0x222222, 0.5);
  const postGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6);
  for (const [x, z] of [[0.6, 0.95], [-0.6, 0.95], [0.62, -1.15], [-0.62, -1.15], [0.62, -0.2], [-0.62, -0.2]]) {
    const p = new THREE.Mesh(postGeo, postMat); p.position.set(x, 0.95, z); body.add(p);
  }
  const roofMat = matte(0x1b3d26, 0.95);
  const roof = new THREE.Mesh(roundedBox(1.34, 0.08, 2.35, 0.04), roofMat); roof.position.set(0, 1.52, -0.1);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.04), roofMat); back.position.set(0, 1.05, -1.2);
  // seats
  const seatMat = matte(0x3a1f14, 0.7);
  const bench = new THREE.Mesh(roundedBox(1.15, 0.14, 0.5, 0.04), seatMat); bench.position.set(0, 0.55, -0.85);
  const benchBack = new THREE.Mesh(roundedBox(1.15, 0.5, 0.1, 0.04), seatMat); benchBack.position.set(0, 0.8, -1.12);
  const dSeat = new THREE.Mesh(roundedBox(0.4, 0.12, 0.4, 0.04), seatMat); dSeat.position.set(0, 0.62, 0.35);
  // handlebar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), chrome()); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.95, 0.85);
  const hl = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), lightMat(0xfff4d6)); hl.position.set(0, 0.55, 1.36);
  const tl1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.03), lightMat(0xc1121f)); tl1.position.set(0.55, 0.3, -1.27);
  const tl2 = tl1.clone(); tl2.position.x = -0.55;
  // "plate"
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.02), matte(0xf0f0e0, 0.5)); plate.position.set(0, 0.1, -1.28);
  body.add(tub, cowl, stripe, ws, roof, back, bench, benchBack, dSeat, bar, hl, tl1, tl2, plate);
  body.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  const wheels = [0, 1, 2].map(() => makeWheel(0.22, 0.13, 0x333333));
  return { body, wheels, headlights: [hl], taillights: [tl1, tl2] };
}

/** Merged, static, low-detail copy for far LODs (not used yet). */
export function mergeVisual(group: THREE.Group) {
  const geos: THREE.BufferGeometry[] = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld)); });
  return mergeGeometries(geos);
}
