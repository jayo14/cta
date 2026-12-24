import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import { pointInPolygon } from '../core/math';
import { drawCrest, type GateContext } from './CampusGate';
import { materials } from '../render/MaterialLibrary';
import { mergeByMaterial } from '../render/Batching';
import { metreBox, paintedKerb, type GateModel } from './WestGate';

/**
 * The east gate, as filmed in the owner's drone video: a light-blue two-storey gatehouse standing between
 * the two carriageways with a slab canopy over each, a white tower with a blue spire in front of it, a
 * raised kiosk, blue boundary walls, and a statue with flags on the strip between the approach lanes.
 */

type V2 = [number, number];
const canvasTex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function wordsTex(text: string, w: number, h: number, font: string, fill: string, vertical = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.fillStyle = fill; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vertical) [...text].forEach((ch, i) => g.fillText(ch, w / 2, ((i + 0.5) * h) / text.length)); else g.fillText(text, w / 2, h / 2, w * 0.98);
  return canvasTex(c);
}

function flagTex(kind: 'nigeria' | 'uni') {
  const c = document.createElement('canvas'); c.width = 240; c.height = 140;
  const g = c.getContext('2d')!;
  if (kind === 'nigeria') {
    g.fillStyle = '#008751'; g.fillRect(0, 0, 80, 140); g.fillRect(160, 0, 80, 140);
    g.fillStyle = '#ffffff'; g.fillRect(80, 0, 80, 140);
  } else {
    // university colours (red and blue) with the game's original crest
    g.fillStyle = '#1f4f9a'; g.fillRect(0, 0, 240, 140);
    g.fillStyle = '#c62828'; g.fillRect(0, 100, 240, 40);
    drawCrest(g, 120, 52, 80);
  }
  return canvasTex(c);
}

export function buildEastGate(ctx: GateContext): GateModel {
  const [cx, cz] = ctx.mainGate, near = ctx.roads.nearestPoint(cx, cz);
  let dir: V2 = near ? [near.dir[0], near.dir[1]] : [1, 0];
  if (ctx.campus.length && !pointInPolygon(cx + dir[0] * 25, cz + dir[1] * 25, ctx.campus)) dir = [-dir[0], -dir[1]];
  const root = new THREE.Group(); root.name = 'east-gate'; // local +Z points into the campus
  root.position.set(cx, 0, cz); root.rotation.y = Math.atan2(dir[0], dir[1]); root.updateMatrixWorld(true);

  const paint = (color: number, id: string) => materials.get('paint', { color }, `east-${id}`);
  const white = paint(0xf0efe9, 'white'), lightBlue = paint(0x7fb2d8, 'light'), deepBlue = paint(0x1f63ab, 'deep'), brick = paint(0x9a4a35, 'brick');
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2830, roughness: 0.1, metalness: 0.4, emissive: 0xffd9a0, emissiveIntensity: 0 }); glass.userData.nightGlow = 1.3;
  const glowMats = [glass];
  const solid: { x: number; z: number; hx: number; hy: number; hz: number }[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y0: number, z: number, hit = false) => {
    if (hit) solid.push({ x, z, hx: w / 2, hy: (y0 + h) / 2, hz: d / 2 });
    return add(metreBox(w, h, d), mat, x, y0 + h / 2, z);
  };

  // gatehouse: a narrow ground floor between the lanes, the office oversailing them
  box(2.3, 3.5, 7, lightBlue, 0, 0, 1, true); box(2.4, 0.9, 7.1, brick, 0, 0, 1);
  box(7.4, 3.4, 7.4, lightBlue, 0, 3.7, 1); box(7.7, 0.28, 7.7, white, 0, 3.5, 1); box(8, 0.3, 8, deepBlue, 0, 7.1, 1);
  for (const s of [-1, 1]) {
    box(4.6, 0.26, 5.2, white, s * 5.9, 5.3, 1); box(0.32, 5.3, 0.32, white, s * 8, 0, -1, true); box(0.32, 5.3, 0.32, white, s * 8, 0, 3, true);
    for (const z of [-2.72, 4.72]) for (const x of [1.3, 2.7]) { const w = add(new THREE.PlaneGeometry(1.0, 1.3), glass, s * x, 5.25, z); if (z < 0) w.rotation.y = Math.PI; for (const k of [-0.55, 0.55]) box(0.1, 1.5, 0.1, white, s * x + k, 4.5, z); }
  }
  const sign = add(new THREE.PlaneGeometry(7, 0.42), new THREE.MeshStandardMaterial({ map: wordsTex('LAGOS STATE UNIVERSITY OF SCIENCE AND TECHNOLOGY', 2048, 122, '700 92px Arial', '#ffffff'), alphaTest: 0.35 }), 0, 6.75, -2.74); sign.rotation.y = Math.PI;

  // tower and spire
  box(1.3, 12, 1.0, white, 0, 0, -3.6, true); box(1.6, 0.5, 1.3, deepBlue, 0, 12, -3.6);
  const spire = add(new THREE.CylinderGeometry(0.34, 0.85, 3.2, 4), deepBlue, 0, 14.1, -3.6); spire.rotation.y = Math.PI / 4;
  box(1.0, 0.75, 0.8, deepBlue, 0, 15.7, -3.6);
  const name = add(new THREE.PlaneGeometry(0.62, 4.6), new THREE.MeshStandardMaterial({ map: wordsTex('LASUSTECH', 128, 1024, '700 100px Arial', '#1d2b45', true), alphaTest: 0.35 }), 0, 8.2, -4.12); name.rotation.y = Math.PI;

  // kiosk on legs with a pyramid roof
  const kx = 10.6, kz = 3;
  for (const ex of [-0.8, 0.8]) for (const ez of [-0.8, 0.8]) box(0.16, 4.2, 0.16, deepBlue, kx + ex, 0, kz + ez);
  box(2, 1.1, 2, deepBlue, kx, 1.7, kz); box(2.2, 0.12, 2.2, white, kx, 4.1, kz);
  const roof = add(new THREE.ConeGeometry(1.75, 1.2, 4), deepBlue, kx, 4.8, kz); roof.rotation.y = Math.PI / 4; solid.push({ x: kx, z: kz, hx: 1, hy: 2, hz: 1 });

  // boundary walls flaring away on both sides, with dark panels
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = s * (13.5 + i * 3.4); box(3.4, 2.3, 0.25, lightBlue, x, 0, 0, true); box(2.4, 0.95, 0.3, dark, x, 0.75, 0); box(0.45, 2.6, 0.45, deepBlue, x - s * 1.7, 0, 0);
  }

  // the strip between the approach lanes: kerb, planting, statue, flags
  const [kb, kw] = paintedKerb([[-1.05, -6], [-1.05, -21], [1.05, -21], [1.05, -6], [-1.05, -6]]);
  const black = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.8 }), whiteP = new THREE.MeshStandardMaterial({ color: 0xe8e6de, roughness: 0.8 });
  for (const g of kb) add(g, black, 0, 0, 0); for (const g of kw) add(g, whiteP, 0, 0, 0);
  box(1.9, 0.18, 14.8, new THREE.MeshStandardMaterial({ color: 0x56702f, roughness: 1 }), 0, 0, -13.5);
  box(1.8, 1.5, 1.8, white, 0, 0.15, -14, true);
  // the seated figure, dark cast stone, facing people arriving
  const stone = new THREE.MeshStandardMaterial({ color: 0x2f3133, roughness: 0.62, metalness: 0.15 });
  const fig = new THREE.Group(); fig.position.set(0, 1.65, -14); fig.rotation.y = Math.PI; fig.scale.setScalar(1.5); root.add(fig);
  const limb = (a: [number, number, number], b: [number, number, number], r: number) => {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), m = add(new THREE.CapsuleGeometry(r, p.distanceTo(q), 4, 10), stone, 0, 0, 0, fig);
    m.position.copy(p).add(q).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
  };
  add(new THREE.BoxGeometry(0.62, 0.48, 0.5), stone, 0, 0.24, -0.12, fig); // the block they sit on
  limb([0, 0.62, -0.08], [0, 1.0, -0.06], 0.19); limb([-0.15, 1.08, -0.06], [0.15, 1.08, -0.06], 0.1); limb([0, 1.15, -0.05], [0, 1.24, -0.04], 0.06);
  add(new THREE.SphereGeometry(0.125, 16, 12), stone, 0, 1.38, -0.02, fig);
  for (const s of [1, -1]) { limb([s * 0.12, 0.55, 0], [s * 0.14, 0.55, 0.38], 0.085); limb([s * 0.14, 0.52, 0.4], [s * 0.14, 0.08, 0.4], 0.06); limb([s * 0.14, 0.04, 0.42], [s * 0.15, 0.04, 0.56], 0.05); limb([s * 0.27, 1.05, -0.05], [s * 0.3, 0.76, 0.06], 0.06); limb([s * 0.3, 0.74, 0.08], [s * 0.1, 0.68, 0.32], 0.05); }
  add(new THREE.BoxGeometry(0.34, 0.03, 0.26), stone, 0, 0.68, 0.34, fig); // open book on their lap

  const flags: { geo: THREE.PlaneGeometry; base: Float32Array; phase: number }[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x8fb7d6, roughness: 0.4, metalness: 0.5 });
  (['uni', 'nigeria', 'uni'] as const).forEach((k, i) => {
    const z = -16.6 - i * 1.6;
    add(new THREE.CylinderGeometry(0.04, 0.07, 7.5, 8), poleMat, 0, 3.75, z);
    const geo = new THREE.PlaneGeometry(1.9, 1.1, 10, 4); geo.translate(0.95, 0, 0);
    const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTex(k), side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(0, 6.8, z); flag.castShadow = true; flag.userData.noMerge = true; root.add(flag);
    flags.push({ geo, base: Float32Array.from(geo.attributes.position.array as Float32Array), phase: i * 1.7 });
  });

  ctx.group.add(root);
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), q = new THREE.Quaternion().setFromEuler(root.rotation);
  for (const c of solid) {
    const w = new THREE.Vector3(c.x, 0, c.z).applyMatrix4(root.matrixWorld);
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(w.x, c.hy, w.z).setRotation(q).setCollisionGroups(groups(L.WORLD, ALL)), body);
  }
  for (const [x, z, r] of [[0, 1, 12], [0, -13, 8], [-20, 0, 6], [20, 0, 6]]) { const w = new THREE.Vector3(x, 0, z).applyMatrix4(root.matrixWorld); ctx.reserve?.(w.x, w.z, r); }
  let t = 0;
  mergeByMaterial(root, new Set(glowMats));
  return {
    root, glowMats, palms: [], trees: [], parking: [], lamps: [], start: [0, 0, -20], startLook: [0, 0, 0],
    update(dt: number) {
      t += dt;
      for (const f of flags) {
        const pos = f.geo.attributes.position as THREE.BufferAttribute, arr = pos.array as Float32Array;
        for (let i = 0; i < pos.count; i++) {
          const x = f.base[i * 3], y = f.base[i * 3 + 1], amp = (x / 1.9) * 0.3;
          arr[i * 3 + 2] = Math.sin(x * 2.6 - t * 5 + f.phase) * amp + Math.sin(y * 3 + t * 3) * amp * 0.25;
          arr[i * 3 + 1] = y - amp * 0.15 * (1 + Math.sin(t * 2 + f.phase));
        }
        pos.needsUpdate = true;
      }
    },
  };
}
