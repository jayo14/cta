import * as THREE from 'three';
import { GeoBuf } from './GeoBuf';
import { RAPIER, L, groups, ALL, type Physics } from '../physics/Physics';
import type { RoadGraph } from './RoadGraph';
import { concreteTexture } from './Textures';

type V2 = [number, number];
export interface GateContext {
  physics: Physics; group: THREE.Group; roads: RoadGraph;
  campus: V2[]; gates: V2[]; mainGate: V2;
  isRoad: (x: number, z: number) => boolean;
}

const tex = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};

/** An original university crest: blue shield, gold border, open book and torch. */
export function drawCrest(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  const shield = () => { g.beginPath(); g.moveTo(-40, -45); g.lineTo(40, -45); g.lineTo(40, 5); g.quadraticCurveTo(40, 40, 0, 55); g.quadraticCurveTo(-40, 40, -40, 5); g.closePath(); };
  shield(); g.fillStyle = '#1f3f8f'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#d4a72c'; g.stroke();
  g.fillStyle = '#f4f1e8'; // open book
  g.beginPath(); g.moveTo(-28, 18); g.quadraticCurveTo(-14, 10, 0, 18); g.lineTo(0, 34); g.quadraticCurveTo(-14, 26, -28, 34); g.fill();
  g.beginPath(); g.moveTo(28, 18); g.quadraticCurveTo(14, 10, 0, 18); g.lineTo(0, 34); g.quadraticCurveTo(14, 26, 28, 34); g.fill();
  g.fillStyle = '#d4a72c'; g.fillRect(-3, -22, 6, 34); // torch
  g.fillStyle = '#e8562a'; g.beginPath(); g.moveTo(0, -42); g.quadraticCurveTo(12, -28, 0, -20); g.quadraticCurveTo(-12, -28, 0, -42); g.fill();
  g.restore();
}

function archTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6dcc2'; g.fillRect(0, 0, c.width, c.height);
  // weathering streaks
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(110,95,70,${Math.random() * 0.08})`;
    const x = Math.random() * c.width; g.fillRect(x, Math.random() * 60, 2 + Math.random() * 6, 80 + Math.random() * 200);
  }
  g.strokeStyle = '#b9ad8f'; g.lineWidth = 8; g.strokeRect(10, 10, c.width - 20, c.height - 20);
  drawCrest(g, 170, 165, 230);
  g.fillStyle = '#2a2622'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 86px Arial Black, Arial, sans-serif';
  g.fillText('LAGOS STATE UNIVERSITY', 1110, 78);
  g.fillText('OF SCIENCE AND TECHNOLOGY', 1110, 172);
  g.font = '800 70px Arial, sans-serif';
  g.fillText('(LASUSTECH)', 1110, 262);
  return tex(c);
}

function bannerTexture(lines: string[], foot: string) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 880;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, c.height); grd.addColorStop(0, '#1b2f6e'); grd.addColorStop(1, '#14245a');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#d4a72c'; g.lineWidth = 6; g.strokeRect(12, 12, c.width - 24, c.height - 24);
  drawCrest(g, 160, 170, 200);
  g.fillStyle = '#f4f1e8'; g.textAlign = 'center'; g.font = '600 64px Arial, sans-serif';
  lines.forEach((l, i) => g.fillText(l, 160, 400 + i * 92));
  g.font = '800 38px Arial, sans-serif'; g.fillText(foot, 160, 800);
  return tex(c);
}

function billboardTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 420;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, c.width, 0); grd.addColorStop(0, '#162a66'); grd.addColorStop(1, '#22408f');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  drawCrest(g, 200, 210, 300);
  g.fillStyle = '#fff'; g.font = '900 120px Arial, sans-serif'; g.textBaseline = 'middle';
  g.fillText('LASUSTECH', 380, 170);
  g.font = '500 54px Arial, sans-serif'; g.fillText('Build · Innovate · Excel', 384, 290);
  return tex(c);
}

function railingTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#16181a';
  g.fillRect(0, 6, 256, 14); g.fillRect(0, 226, 256, 14); // rails
  for (let x = 6; x < 256; x += 32) {
    g.fillRect(x, 0, 8, 256);
    g.beginPath(); g.moveTo(x - 4, 6); g.lineTo(x + 4, -8); g.lineTo(x + 12, 6); g.fill(); // spear tips
  }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t;
}

function gateLeafTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#141618'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246);
  g.fillStyle = '#141618';
  for (let x = 20; x < 250; x += 22) g.fillRect(x, 0, 6, 256);
  g.fillRect(0, 120, 256, 10);
  return tex(c);
}

/** Box helper appending to a GeoBuf (5 faces, no bottom). */
function box(buf: GeoBuf, cx: number, cz: number, w: number, d: number, y0: number, y1: number, ang: number, uvScale = 1) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const P = (lx: number, y: number, lz: number) => new THREE.Vector3(cx + lx * ca - lz * sa, y, cz + lx * sa + lz * ca);
  const hw = w / 2, hd = d / 2, h = y1 - y0;
  const faces: [number, number, number, number, THREE.Vector3, number][] = [
    [-hw, -hd, hw, -hd, new THREE.Vector3(sa, 0, -ca), w], [hw, -hd, hw, hd, new THREE.Vector3(ca, 0, sa), d],
    [hw, hd, -hw, hd, new THREE.Vector3(-sa, 0, ca), w], [-hw, hd, -hw, -hd, new THREE.Vector3(-ca, 0, -sa), d],
  ];
  for (const [ax, az, bx, bz, n, l] of faces)
    buf.quad(P(ax, y0, az), P(bx, y0, bz), P(bx, y1, bz), P(ax, y1, az), n, [0, 0, l * uvScale, 0, l * uvScale, h * uvScale, 0, h * uvScale]);
  buf.quad(P(-hw, y1, -hd), P(hw, y1, -hd), P(hw, y1, hd), P(-hw, y1, hd), new THREE.Vector3(0, 1, 0), [0, 0, w * uvScale, 0, w * uvScale, d * uvScale, 0, d * uvScale]);
}

/** Campus boundary: dwarf wall, cream pillars every 3 m, black spear-top railings between them. */
export function buildCampusFence(ctx: GateContext) {
  const { campus: ring, physics } = ctx;
  if (ring.length < 3) return;
  const masonry = new GeoBuf(), rail = new GeoBuf();
  const H = 2.4, PANEL = 3;
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const nearGate = (x: number, z: number) => ctx.gates.some((g) => Math.hypot(g[0] - x, g[1] - z) < 8) ||
    Math.hypot(ctx.mainGate[0] - x, ctx.mainGate[1] - z) < 13;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.5) continue;
    const dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len, ang = Math.atan2(dz, dx);
    const n = Math.max(1, Math.round(len / PANEL));
    const nrm = new THREE.Vector3(-dz, 0, dx);
    for (let k = 0; k < n; k++) {
      const t0 = (k / n) * len, t1 = ((k + 1) / n) * len, pl = t1 - t0;
      const ax = p[0] + dx * t0, az = p[1] + dz * t0;
      const mx = p[0] + dx * (t0 + t1) / 2, mz = p[1] + dz * (t0 + t1) / 2;
      if (nearGate(mx, mz) || ctx.isRoad(mx, mz)) continue;
      box(masonry, ax, az, 0.45, 0.45, 0, H, ang, 0.5);               // pillar
      box(masonry, ax, az, 0.6, 0.6, H, H + 0.12, ang, 0.5);          // pillar cap
      box(masonry, mx, mz, pl, 0.28, 0, 0.6, ang, 0.5);               // dwarf wall
      for (const side of [1, -1]) {                                    // railing (both faces, alpha-tested)
        const o = 0.02 * side;
        const A = new THREE.Vector3(ax + nrm.x * o, 0.6, az + nrm.z * o), B = new THREE.Vector3(ax + dx * pl + nrm.x * o, 0.6, az + dz * pl + nrm.z * o);
        rail.quad(A, B, B.clone().setY(H - 0.1), A.clone().setY(H - 0.1), nrm.clone().multiplyScalar(side), [0, 0, pl / 1.2, 0, pl / 1.2, 1, 0, 1]);
      }
      physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(pl / 2, H / 2, 0.2).setTranslation(mx, H / 2, mz)
          .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang)).setCollisionGroups(groups(L.WORLD, ALL)),
        body,
      );
    }
  }
  const stone = new THREE.MeshStandardMaterial({ map: concreteTexture('#ddd3bc'), roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ map: railingTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
  const m1 = new THREE.Mesh(masonry.build(), stone); m1.castShadow = m1.receiveShadow = true;
  const m2 = new THREE.Mesh(rail.build(), iron); m2.castShadow = true;
  ctx.group.add(m1, m2);
}

/** The main gate: arch with the university name, swing gates, gatehouse, banners and billboard. */
export function buildMainGate(ctx: GateContext) {
  const [gx, gz] = ctx.mainGate;
  const near = ctx.roads.nearestPoint(gx, gz);
  const root = new THREE.Group();
  const cx = near ? near.p[0] : gx, cz = near ? near.p[1] : gz;
  root.position.set(cx, 0, cz);
  // local +X runs across the road, local Z along it
  root.rotation.y = near ? -Math.atan2(near.dir[1], near.dir[0]) + Math.PI / 2 : 0;
  const roadW = near ? near.width : 8;
  const span = roadW + 6;

  const stone = new THREE.MeshStandardMaterial({ map: concreteTexture('#e3d9c1'), roughness: 0.85 });
  (stone.map as THREE.Texture).repeat.set(0.5, 0.5);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; root.add(m); return m;
  };
  // two big square pillars and the deep lintel
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(1.8, 7.2, 1.8), stone, (s * span) / 2, 3.6, 0);
    add(new THREE.BoxGeometry(2.1, 0.3, 2.1), stone, (s * span) / 2, 0.15, 0);
  }
  add(new THREE.BoxGeometry(span + 2.4, 2.8, 1.6), stone, 0, 8.4, 0);
  add(new THREE.BoxGeometry(span + 2.8, 0.25, 1.9), stone, 0, 9.9, 0);
  const archMat = new THREE.MeshStandardMaterial({ map: archTexture(), roughness: 0.8 });
  for (const s of [1, -1]) {
    const face = add(new THREE.PlaneGeometry(span + 2.2, 2.5), archMat, 0, 8.4, s * 0.81);
    if (s < 0) face.rotation.y = Math.PI;
  }
  // swing gates, opened inward
  const leafMat = new THREE.MeshStandardMaterial({ map: gateLeafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 });
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(span / 2 - 1, 2.4), leafMat);
    leaf.geometry.translate(-s * (span / 4 - 0.5), 1.3, 0);
    leaf.position.set((s * (span - 1.8)) / 2, 0, 1.2);
    leaf.rotation.y = s * 1.35; leaf.castShadow = true;
    root.add(leaf);
  }
  // gatehouse (security post) inside the gate, on the right
  const gh = new THREE.Group(); gh.position.set(span / 2 + 5, 0, 6); root.add(gh);
  const ghWall = new THREE.MeshStandardMaterial({ color: 0xe9e1cc, roughness: 0.85 });
  const ghTrim = new THREE.MeshStandardMaterial({ color: 0x1f3f8f, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2b3d4f, roughness: 0.15, metalness: 0.2, emissive: 0xffd9a0, emissiveIntensity: 0 });
  glass.userData.nightGlow = 1.2;
  const ghBody = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.8, 3.5), ghWall); ghBody.position.y = 1.4;
  const ghRoof = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.25, 4.3), ghTrim); ghRoof.position.y = 2.95;
  const ghWin = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.1), glass); ghWin.position.set(0, 1.7, -1.76); ghWin.rotation.y = Math.PI;
  const ghWin2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), glass); ghWin2.position.set(-2.26, 1.7, 0); ghWin2.rotation.y = -Math.PI / 2;
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 96;
  const sg = sc.getContext('2d')!; sg.fillStyle = '#1f3f8f'; sg.fillRect(0, 0, 512, 96);
  sg.fillStyle = '#fff'; sg.font = '800 56px Arial'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('SECURITY', 256, 50);
  const ghSign = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.55), new THREE.MeshStandardMaterial({ map: tex(sc) })); ghSign.position.set(0, 2.6, -1.77); ghSign.rotation.y = Math.PI;
  for (const m of [ghBody, ghRoof]) { m.castShadow = m.receiveShadow = true; }
  gh.add(ghBody, ghRoof, ghWin, ghWin2, ghSign);

  // vertical banners on poles + a billboard outside the gate
  const pole = new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.7, roughness: 0.4 });
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTexture(['Dream', 'Learn', 'Grow'], 'LASUSTECH'), side: THREE.DoubleSide, roughness: 0.7 });
  for (const [x, z] of [[span / 2 + 4, -9], [-(span / 2 + 4), 10], [span / 2 + 4, 22]] as V2[]) {
    add(new THREE.CylinderGeometry(0.08, 0.1, 6.5, 8), pole, x, 3.25, z);
    const b = add(new THREE.PlaneGeometry(1.6, 4.4), bannerMat, x + 0.85 * Math.sign(x), 4.0, z);
    b.rotation.y = Math.PI / 2;
  }
  const bb = new THREE.Group(); bb.position.set(-(span / 2 + 7), 0, -12); bb.rotation.y = 0.35; root.add(bb);
  const bbFace = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.3), new THREE.MeshStandardMaterial({ map: billboardTexture(), roughness: 0.6 }));
  bbFace.position.y = 2.6; bbFace.rotation.y = Math.PI;
  const bbBack = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.7, 0.3), stone); bbBack.position.set(0, 2.6, 0.2);
  const bbBase = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.8, 0.9), stone); bbBase.position.set(0, 0.4, 0.2);
  for (const m of [bbBack, bbBase]) { m.castShadow = m.receiveShadow = true; }
  bb.add(bbFace, bbBack, bbBase);

  ctx.group.add(root);
  root.updateMatrixWorld(true);
  // colliders: pillars, gatehouse, billboard
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const q = new THREE.Quaternion().setFromEuler(root.rotation);
  const coll = (local: THREE.Vector3, hx: number, hy: number, hz: number, extraYaw = 0) => {
    const w = local.clone().applyMatrix4(root.matrixWorld);
    const rot = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), extraYaw));
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(w.x, hy, w.z).setRotation(rot).setCollisionGroups(groups(L.WORLD, ALL)), body);
  };
  coll(new THREE.Vector3(-span / 2, 0, 0), 0.9, 3.6, 0.9);
  coll(new THREE.Vector3(span / 2, 0, 0), 0.9, 3.6, 0.9);
  coll(new THREE.Vector3(span / 2 + 5, 0, 6), 2.25, 1.4, 1.75);
  coll(new THREE.Vector3(-(span / 2 + 7), 0, -12), 4.4, 1.6, 0.45, 0.35);
  return { root, glowMats: [glass] };
}
