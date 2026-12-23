import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import type { Physics } from '../physics/Physics';
import type { RoadGraph } from './RoadGraph';
import { plasterTexture } from './Textures';
import { materials } from '../render/MaterialLibrary';
import { mergeByMaterial } from '../render/Batching';

type V2 = [number, number];

export interface LibraryContext {
  physics: Physics; group: THREE.Group; roads: RoadGraph;
  reserve: (x: number, z: number, r: number) => void;
  isRoad?: (x: number, z: number) => boolean;
  /** true where a building footprint lies (the entrance must face open ground) */
  isBuilding?: (x: number, z: number) => boolean;
}

export interface Landmark {
  root: THREE.Group;
  glowMats: THREE.MeshStandardMaterial[];
  /** Extra palm positions for the vegetation pass. */
  palms: V2[];
  update(hour: number): void;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function clockFaceTexture() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#1f3f7a'; g.stroke();
    g.fillStyle = '#1b1b1b';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
      g.save(); g.translate(128, 128); g.rotate(a);
      g.fillRect(-(big ? 4 : 1.5), -112, big ? 8 : 3, big ? 22 : 9);
      g.restore();
    }
  });
}

function libSignTexture() {
  return canvasTex(1024, 128, (g) => {
    g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, 1024, 128);
    g.fillStyle = '#1f4f9a'; g.fillRect(0, 112, 1024, 16);
    g.fillStyle = '#123b7c'; g.font = '800 78px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('LIBRARY COMPLEX', 512, 58);
  });
}

/**
 * The Library Complex, from the reference photo: a central clock tower projecting from the main facade,
 * a canopy with the "LIBRARY COMPLEX" fascia over the entrance steps, a bronze reading figure on a plinth
 * in the forecourt, clipped hedges along the facade and palms. The block itself (grey render with blue
 * vertical louvres) is drawn by the building pass with the `libraryGrey` wall style.
 */
export function buildLibrary(ctx: LibraryContext, pts: V2[], height: number): Landmark {
  // front = a long wall whose outside faces the nearest road
  let longest = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; longest = Math.max(longest, Math.hypot(q[0] - p[0], q[1] - p[1])); }
  let best = -Infinity, fi = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < longest * 0.4) continue;
    const nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len; // outward for a CCW ring in (x, z)
    const mx = (p[0] + q[0]) / 2 + nx * 6, mz = (p[1] + q[1]) / 2 + nz * 6;
    const np = ctx.roads.nearestPoint(mx, mz);
    const d = np ? np.d : 100;
    // the forecourt needs ~30 m of open ground in front of the wall
    let blocked = 0;
    if (ctx.isBuilding) for (let t = 4; t <= 32; t += 2) for (const o of [-6, 0, 6]) {
      const tx = (q[0] - p[0]) / len, tz = (q[1] - p[1]) / len;
      const x = (p[0] + q[0]) / 2 + nx * t + tx * o, z = (p[1] + q[1]) / 2 + nz * t + tz * o;
      if (ctx.isBuilding(x, z)) blocked++;
    }
    const score = len / longest - d / 60 - blocked * 0.5;
    if (score > best) { best = score; fi = i; }
  }
  const p = pts[fi], q = pts[(fi + 1) % pts.length], flen = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const nx = (q[1] - p[1]) / flen, nz = -(q[0] - p[0]) / flen;

  const root = new THREE.Group(); root.name = 'library-complex';
  root.position.set((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2);
  root.rotation.y = Math.atan2(nx, nz); // local +Z = out of the facade, +X along it
  ctx.group.add(root);

  const grey = new THREE.MeshStandardMaterial({ map: plasterTexture('#aeb1b2', 71), roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ map: plasterTexture('#eeeeea', 72), roughness: 0.85 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2559a8, roughness: 0.45, metalness: 0.4 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x1d2a35, roughness: 0.12, metalness: 0.5, emissive: 0xffdcaa, emissiveIntensity: 0 });
  darkGlass.userData.nightGlow = 0.9;
  const hedge = new THREE.MeshStandardMaterial({ color: 0x3f6a2a, roughness: 1 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x6f4c2a, roughness: 0.35, metalness: 0.85 });
  const stone = new THREE.MeshStandardMaterial({ map: plasterTexture('#c9c3b5', 73), roughness: 0.9 });
  const glowMats = [darkGlass];

  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const cols: { hx: number; hy: number; hz: number; x: number; y: number; z: number }[] = [];

  // ---- clock tower
  const TW = 5.6, TD = 4.4, TH = height + 8.5, tz = TD / 2 - 1.2;
  add(new THREE.BoxGeometry(TW, TH, TD), grey, 0, TH / 2, tz);
  cols.push({ hx: TW / 2, hy: TH / 2, hz: TD / 2, x: 0, y: TH / 2, z: tz });
  const front = tz + TD / 2;
  // tall glazed slot with blue vertical louvres up the tower front
  add(new THREE.BoxGeometry(2.4, height - 1.2, 0.1), darkGlass, 0, 4.4 + (height - 5.6) / 2, front + 0.02);
  for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.12, height - 1.2, 0.45), blue, -1.2 + i * 0.4, 4.4 + (height - 5.6) / 2, front + 0.25).castShadow = false;
  // white bands and the clock stage
  add(new THREE.BoxGeometry(TW + 0.3, 0.35, TD + 0.3), white, 0, height + 0.2, tz);
  const clockY = TH - 2.6;
  add(new THREE.BoxGeometry(TW + 0.5, 0.4, TD + 0.5), white, 0, TH - 0.2, tz);
  add(new THREE.BoxGeometry(TW + 0.2, 0.3, TD + 0.2), blue, 0, TH + 0.15, tz);
  const roofG = new THREE.ConeGeometry((Math.max(TW, TD) / 2) * 1.2, 2.4, 4, 1); roofG.rotateY(Math.PI / 4); roofG.scale(1, 1, TD / TW);
  add(roofG, blue, 0, TH + 1.5, tz);
  // clocks on the front and both sides; hands are meshes so they keep game time
  const faceMat = new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.5, emissive: 0xfff2d0, emissiveIntensity: 0 });
  faceMat.userData.nightGlow = 0.5; glowMats.push(faceMat);
  const handMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
  const hands: { hour: THREE.Object3D; min: THREE.Object3D }[] = [];
  const faces: [number, number, number, number][] = [[0, front + 0.03, 0, 0], [TW / 2 + 0.03, tz, Math.PI / 2, 1], [-TW / 2 - 0.03, tz, -Math.PI / 2, 1]];
  for (const [x, z, ry] of faces) {
    const holder = new THREE.Group(); holder.position.set(x, clockY, z); holder.rotation.y = ry; root.add(holder);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.35, 40), faceMat); holder.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.08, 6, 40), blue); holder.add(rim);
    const hour = new THREE.Group(), min = new THREE.Group();
    const hm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.75, 0.03), handMat); hm.position.set(0, 0.3, 0.04); hour.add(hm);
    const mm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.1, 0.03), handMat); mm.position.set(0, 0.47, 0.07); min.add(mm);
    hour.userData.noMerge = min.userData.noMerge = true;
    holder.add(hour, min);
    hands.push({ hour, min });
  }

  // ---- entrance canopy with the fascia sign, on two columns, over three steps
  const CW = 10, CD = 4.6, CY = 4.3;
  const cz = front + CD / 2;
  add(new THREE.BoxGeometry(CW, 0.35, CD), white, 0, CY, cz);
  const sign = new THREE.MeshStandardMaterial({ map: libSignTexture(), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.05 });
  add(new THREE.BoxGeometry(CW, 0.95, 0.18), white, 0, CY + 0.6, front + CD);
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.3, 0.86), sign); sp.position.set(0, CY + 0.6, front + CD + 0.1); root.add(sp);
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.25, 0.25, CY, 14), white, sx * (CW / 2 - 0.6), CY / 2, front + CD - 0.5);
    cols.push({ hx: 0.25, hy: CY / 2, hz: 0.25, x: sx * (CW / 2 - 0.6), y: CY / 2, z: front + CD - 0.5 });
  }
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(CW - 1.5 - i * 0.6, 0.16, CD + 1.2 - i * 0.7), stone, 0, 0.08 + i * 0.16, front + (CD + 1.2) / 2 - i * 0.35 + 0.2).castShadow = false;
  // entrance doors
  add(new THREE.BoxGeometry(3.2, 2.7, 0.08), darkGlass, 0, 1.85, front + 0.02);

  // ---- clipped hedges along the facade either side of the tower
  const hl = Math.max(0, flen / 2 - TW / 2 - 3);
  if (hl > 2) for (const sx of [-1, 1]) {
    const x = sx * (TW / 2 + 1.5 + hl / 2);
    add(new THREE.BoxGeometry(hl, 0.9, 1.0), hedge, x, 0.45, 1.6);
    cols.push({ hx: hl / 2, hy: 0.45, hz: 0.5, x, y: 0.45, z: 1.6 });
  }

  // ---- forecourt: statue of a seated reader on a plinth, ringed by a low hedge
  const SZ = front + CD + 9;
  add(new THREE.BoxGeometry(2.6, 0.5, 2.6), stone, 0, 0.25, SZ);
  add(new THREE.BoxGeometry(1.9, 1.3, 1.9), white, 0, 1.15, SZ);
  add(new THREE.BoxGeometry(2.1, 0.14, 2.1), blue, 0, 1.87, SZ);
  const ring = new THREE.TorusGeometry(3.1, 0.38, 6, 28); ring.rotateX(Math.PI / 2);
  add(ring, hedge, 0, 0.38, SZ).castShadow = false;
  cols.push({ hx: 1.3, hy: 1, hz: 1.3, x: 0, y: 1, z: SZ });
  const fig = new THREE.Group(); fig.position.set(0, 1.94, SZ); fig.scale.setScalar(1.35); root.add(fig);
  const cap = (len: number, r: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const m = add(new THREE.CapsuleGeometry(r, len, 4, 8), bronze, x, y, z, fig); m.rotation.set(rx, 0, rz); return m;
  };
  add(new THREE.BoxGeometry(0.9, 0.42, 0.55), bronze, 0, 0.21, -0.1, fig);                  // bench block
  cap(0.42, 0.22, 0, 0.82, -0.12, -0.12);                                                   // torso, leaning to the book
  add(new THREE.SphereGeometry(0.14, 12, 10), bronze, 0, 1.25, -0.02, fig);                 // head, bowed
  for (const sx of [-1, 1]) {
    cap(0.38, 0.1, sx * 0.13, 0.48, 0.15, Math.PI / 2);                                     // thighs
    cap(0.38, 0.09, sx * 0.13, 0.2, 0.38);                                                   // shins
    cap(0.32, 0.065, sx * 0.2, 0.78, 0.12, -1.0, sx * -0.25);                                // forearms to the book
  }
  const book = add(new THREE.BoxGeometry(0.36, 0.04, 0.26), bronze, 0, 0.72, 0.36, fig); book.rotation.x = -0.6;

  // interlocking-paver forecourt, and a paved walk out to the nearest road
  root.updateMatrixWorld(true);
  const pavMat = materials.get('paversGrey', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'decal');
  const slab = (w: number, z0: number, z1: number) => {
    const g = new THREE.PlaneGeometry(w, z1 - z0); g.rotateX(-Math.PI / 2); g.translate(0, 0.03, (z0 + z1) / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * w, uv.getY(i) * (z1 - z0)); // metres
    const m = add(g, pavMat, 0, 0, 0); m.castShadow = false;
  };
  slab(Math.max(CW + 10, 18), 0.2, SZ + 5);
  // paved walk from the forecourt to the nearest road, laid straight to the kerb
  const endW = new THREE.Vector3(0, 0, SZ + 4).applyMatrix4(root.matrixWorld);
  const np = ctx.roads.nearestPoint(endW.x, endW.z, 8);
  if (np && np.d > 3 && np.d < 140) {
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const a = new THREE.Vector3(0, 0, SZ + 4), b = new THREE.Vector3(np.p[0], 0, np.p[1]).applyMatrix4(inv);
    const dir = b.clone().sub(a); const L = dir.length() - np.width / 2;
    if (L > 2) {
      const g = new THREE.PlaneGeometry(3.5, L); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * 3.5, uv.getY(i) * L); // metres
      g.translate(0, 0.035, L / 2);
      const m = add(g, pavMat, a.x, 0, a.z); m.castShadow = false;
      m.rotation.y = Math.atan2(dir.x, dir.z);
      for (let t = 0; t <= L; t += 4) { const w = a.clone().addScaledVector(dir.clone().normalize(), t).applyMatrix4(root.matrixWorld); ctx.reserve(w.x, w.z, 2.5); }
    }
  }

  // palms flanking the forecourt
  const palmsLocal: V2[] = [[-7, SZ - 2], [7, SZ - 2], [-CW / 2 - 2.5, front + 2], [CW / 2 + 2.5, front + 2]];
  root.updateMatrixWorld(true);
  const toW = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(root.matrixWorld);
  const palms = palmsLocal.map(([x, z]) => { const w = toW(x, z); return [w.x, w.z] as V2; });

  // keep trees and parked cars out of the forecourt
  for (let z = front; z <= SZ + 4; z += 3) { const w = toW(0, z); ctx.reserve(w.x, w.z, 6); }

  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const qr = new THREE.Quaternion().setFromEuler(root.rotation);
  for (const c of cols) {
    const w = toW(c.x, c.z);
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(w.x, c.y, w.z)
      .setRotation({ x: qr.x, y: qr.y, z: qr.z, w: qr.w }).setCollisionGroups(groups(L.WORLD, ALL)), body);
  }

  mergeByMaterial(root, new Set(glowMats));

  return {
    root, glowMats, palms,
    update(hour: number) {
      const h = hour % 12, m = (hour * 60) % 60;
      for (const hd of hands) { hd.hour.rotation.z = -(h / 12) * Math.PI * 2; hd.min.rotation.z = -(m / 60) * Math.PI * 2; }
    },
  };
}
