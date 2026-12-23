import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import type { LibraryContext } from './Library';
import { frontWall } from './RoleProps';
import { drawCrest } from './CampusGate';
import { plasterTexture } from './Textures';
import { materials } from '../render/MaterialLibrary';
import { mergeByMaterial } from '../render/Batching';

type V2 = [number, number];

/**
 * School of Technology admin front, from the Commons photo "School of technology, Laspotech"
 * (CC BY-SA 4.0, used as reference only). Its OSM footprint (way 778598780) carries that name.
 * In the photo: a gabled two-storey admin front with a blue "SCHOOL OF TECHNOLOGY" board and the crest,
 * louvred window panels, and a deep flat canopy lettered "ADMIN. BLOCK" on pale-blue columns, over a
 * red-brown interlocking-paver forecourt. The long grey block with pale-blue piers is the footprint itself
 * (wall style `techGrey`).
 */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildSchoolOfTech(ctx: LibraryContext, pts: V2[], center: V2, height: number) {
  const fw = frontWall(pts, center, ctx.roads);
  const root = new THREE.Group(); root.name = 'school-of-technology';
  root.position.set(fw.mid[0], 0, fw.mid[1]);
  root.rotation.y = Math.atan2(fw.n[0], fw.n[1]);
  ctx.group.add(root);
  root.updateMatrixWorld();
  const toW = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(root.matrixWorld);

  const cream = new THREE.MeshStandardMaterial({ map: plasterTexture('#e3ded2', 60), roughness: 0.9 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0xbdbab3, roughness: 0.92 });
  const paleBlue = new THREE.MeshStandardMaterial({ color: 0x9fc1d6, roughness: 0.7 });
  const roofBlue = new THREE.MeshStandardMaterial({ color: 0x3f6fae, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2329, roughness: 0.6 });
  const louvre = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.5, metalness: 0.4 });
  const kerbTex = canvasTex(64, 8, (g) => { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f2f2ee' : '#1b1b1b'; g.fillRect(i * 16, 0, 16, 8); } });
  kerbTex.wrapS = THREE.RepeatWrapping;
  const kerb = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.8 });
  const signTex = canvasTex(512, 256, (g) => {
    g.fillStyle = '#1f4f9a'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#f2f2ee'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 240);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 78; do { g.font = `900 ${fs}px Arial, sans-serif`; fs -= 2; } while (g.measureText('TECHNOLOGY').width > 450);
    g.fillText('SCHOOL OF', 256, 82); g.fillText('TECHNOLOGY', 256, 172);
  });
  const sign = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.05 });
  const crestTex = canvasTex(128, 128, (g) => drawCrest(g, 64, 60, 110));
  const crest = new THREE.MeshStandardMaterial({ map: crestTex, transparent: true, alphaTest: 0.4, roughness: 0.6 });
  const fasciaTex = canvasTex(1024, 64, (g) => {
    g.fillStyle = '#c9c6bf'; g.fillRect(0, 0, 1024, 64);
    g.fillStyle = '#3a3a3a'; g.font = '800 34px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ADMIN. BLOCK', 512, 34);
  });
  const fascia = new THREE.MeshStandardMaterial({ map: fasciaTex, roughness: 0.85 });

  const cols: { hx: number; hy: number; hz: number; x: number; y: number; z: number }[] = [];
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh;
  };

  // ---- admin block: stands forward of the long block, near one end of the front wall
  const half = fw.len / 2;
  const AW = THREE.MathUtils.clamp(fw.len * 0.45, 11, 14), AH = Math.max(height + 1.5, 8.5);
  const ax = Math.max(0, half - AW / 2 - 6), az0 = -2, az1 = 6, AD = az1 - az0;
  add(new THREE.BoxGeometry(AW, AH, AD), cream, ax, AH / 2, (az0 + az1) / 2);
  cols.push({ hx: AW / 2, hy: AH / 2, hz: AD / 2, x: ax, y: AH / 2, z: (az0 + az1) / 2 });
  // gable on top, ridge running back from the front (the gable end faces the forecourt)
  const rise = 2.6;
  const gable = new THREE.Shape([new THREE.Vector2(-AW / 2 - 0.4, 0), new THREE.Vector2(AW / 2 + 0.4, 0), new THREE.Vector2(0, rise)]);
  const gg = new THREE.ExtrudeGeometry(gable, { depth: AD, bevelEnabled: false }); gg.translate(0, 0, -AD / 2);
  add(gg, cream, ax, AH, (az0 + az1) / 2);
  // blue roof sheets over the gable
  const slope = Math.hypot(AW / 2 + 0.8, rise);
  const ang = Math.atan2(rise, AW / 2 + 0.4);
  for (const s of [-1, 1]) {
    // built flat out from the ridge, then tipped down to the eave
    const sg = new THREE.PlaneGeometry(slope, AD + 0.8).rotateX(-Math.PI / 2).translate(s * slope / 2, 0, 0).rotateZ(-s * ang);
    add(sg, roofBlue, ax, AH + rise + 0.08, (az0 + az1) / 2);
  }
  // sign board and crest high on the gable front
  add(new THREE.PlaneGeometry(4.6, 2.3), sign, ax - 0.8, AH - 0.4, az1 + 0.03);
  add(new THREE.PlaneGeometry(1.4, 1.4), crest, ax + 2.6, AH - 0.3, az1 + 0.03).castShadow = false;
  // two tall louvre panels on the upper storey, either side of the sign
  for (const sx of [-AW / 2 + 1.6, AW / 2 - 1.6]) {
    add(new THREE.BoxGeometry(2, 2.6, 0.12), dark, ax + sx, AH - 3.2, az1 + 0.02);
    for (let y = 0; y < 8; y++) add(new THREE.BoxGeometry(1.9, 0.06, 0.18), louvre, ax + sx, AH - 4.35 + y * 0.32, az1 + 0.1);
  }
  // dark, open ground floor behind the canopy
  add(new THREE.BoxGeometry(AW - 2, 3.2, 0.1), dark, ax, 1.6, az1 + 0.02);

  // ---- deep flat canopy on pale-blue columns ("ADMIN. BLOCK" on the fascia)
  const CW = AW + 6, CD = 11, CY = 4.3, cz0 = az1 - 1, cz1 = az1 + CD;
  add(new THREE.BoxGeometry(CW, 0.35, CD), concrete, ax, CY, (cz0 + cz1) / 2);
  add(new THREE.BoxGeometry(CW + 0.3, 0.95, 0.3), fascia, ax, CY + 0.25, cz1);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.3, 0.95, CD), concrete, ax + sx * (CW / 2 + 0.15), CY + 0.25, (cz0 + cz1) / 2);
  const ncol = 4;
  for (let i = 0; i < ncol; i++) {
    const x = ax - CW / 2 + 1 + i * ((CW - 2) / (ncol - 1));
    for (const z of [cz1 - 0.6, (cz0 + cz1) / 2 + 1]) {
      add(new THREE.BoxGeometry(0.42, CY, 0.42), paleBlue, x, CY / 2, z);
      cols.push({ hx: 0.21, hy: CY / 2, hz: 0.21, x, y: CY / 2, z });
    }
  }

  // ---- red-brown interlocking-paver forecourt across the front, with black-and-white kerbs
  const FW = THREE.MathUtils.clamp(fw.len + 6, 30, 70), FD = 26;
  const pav = materials.get('pavers', { color: 0xb07a5e, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'tech');
  const fg = new THREE.PlaneGeometry(FW, FD).rotateX(-Math.PI / 2);
  const uv = fg.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * FW, uv.getY(i) * FD); // metres
  const f = add(fg, pav, 0, 0.03, FD / 2 + 0.3); f.castShadow = false;
  for (const sx of [-1, 1]) {
    const kg = new THREE.BoxGeometry(0.25, 0.22, FD - 2);
    const ku = kg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < ku.count; i++) ku.setX(i, ku.getX(i) * (FD - 2) / 2);
    add(kg, kerb, sx * (FW / 2), 0.11, FD / 2 + 1).castShadow = false;
  }
  for (let z = 1; z <= FD; z += 3) for (let x = -FW / 2; x <= FW / 2; x += 3) { const w = toW(x, z); ctx.reserve(w.x, w.z, 1.6); }

  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const q = new THREE.Quaternion().setFromEuler(root.rotation);
  for (const c of cols) {
    const w = toW(c.x, c.z);
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(w.x, c.y, w.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(L.WORLD, ALL)), body);
  }
  mergeByMaterial(root);
  return { root };
}
