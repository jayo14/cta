import * as THREE from 'three';
import { RAPIER, L, groups, ALL } from '../physics/Physics';
import { pointInPolygon } from '../core/math';
import { drawCrest, gateLeafTexture, type GateContext } from './CampusGate';
import { lateriteTexture, plasterTexture } from './Textures';
import { mergeByMaterial } from '../render/Batching';

/**
 * The LASUSTECH main gate, rebuilt from the reference photo (see docs/WORLD_DESIGN.md §4):
 * light-blue and white piers carrying a white fascia with the university's name, a light-blue
 * gatehouse office, a tall white tower with a blue spire and mast, a small blue kiosk with a pyramid
 * roof, the statue-and-flags traffic island in the fork outside the gate, and laterite shoulders.
 */

type V2 = [number, number];
const WHITE = 0xf2f1ec, LIGHT_BLUE = 0x86b9de, BLUE = 0x2a64ad, DEEP_BLUE = 0x1d4c8a;

const canvasTex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function fasciaTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, 2048, 300);
  g.fillStyle = '#1d4c8a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 104px "Arial Black", Arial, sans-serif';
  g.fillText('LAGOS STATE UNIVERSITY OF', 1024, 92);
  g.fillText('SCIENCE AND TECHNOLOGY', 1024, 212);
  drawCrest(g, 120, 150, 210); drawCrest(g, 1928, 150, 210);
  // weathering: faint streaks under the letters
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,90,80,0.05)'; g.fillRect(Math.random() * 2048, 250, 3, 50); }
  return canvasTex(c);
}

function signTex(text: string, bg: string, fg: string, w = 512, h = 96, font = '800 54px Arial') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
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

export interface MainGate { root: THREE.Group; glowMats: THREE.MeshStandardMaterial[]; update(dt: number): void; island: V2 | null }

export function buildMainGate(ctx: GateContext, features?: { oneway: V2[][] }): MainGate {
  const [gx, gz] = ctx.mainGate;
  const near = ctx.roads.nearestPoint(gx, gz);
  const cx = near ? near.p[0] : gx, cz = near ? near.p[1] : gz;
  let dir: V2 = near ? [near.dir[0], near.dir[1]] : [1, 0];
  // local +Z points into the campus
  if (ctx.campus.length && !pointInPolygon(cx + dir[0] * 25, cz + dir[1] * 25, ctx.campus)) dir = [-dir[0], -dir[1]];
  const root = new THREE.Group();
  root.name = 'main-gate';
  root.position.set(cx, 0, cz);
  root.rotation.y = Math.atan2(dir[0], dir[1]);
  const hw = (near ? near.width : 8) / 2;

  const plaster = plasterTexture('#f2f1ec');
  plaster.repeat.set(0.5, 0.5);
  const white = new THREE.MeshStandardMaterial({ color: WHITE, map: plaster, roughness: 0.85 });
  const lightBlue = new THREE.MeshStandardMaterial({ color: LIGHT_BLUE, map: plaster, roughness: 0.8 });
  const blue = new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.6 });
  const deepBlue = new THREE.MeshStandardMaterial({ color: DEEP_BLUE, roughness: 0.55, metalness: 0.2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x24323f, roughness: 0.12, metalness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 });
  glass.userData.nightGlow = 1.3;
  const glowMats = [glass];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const colliders: { x: number; z: number; hx: number; hy: number; hz: number }[] = [];

  // ---- piers + fascia
  const pierX = hw + 0.6 + 1.1, pierW = 2.2, pierD = 3.0, pierH = 6.6;
  for (const s of [-1, 1]) {
    const x = s * pierX;
    add(new THREE.BoxGeometry(pierW, pierH, pierD), lightBlue, x, pierH / 2, 0);
    // white corner pilasters
    for (const ex of [-1, 1]) for (const ez of [-1, 1]) add(new THREE.BoxGeometry(0.34, pierH, 0.34), white, x + ex * (pierW / 2 - 0.12), pierH / 2, ez * (pierD / 2 - 0.12));
    add(new THREE.BoxGeometry(pierW + 0.3, 0.45, pierD + 0.3), white, x, 0.22, 0); // plinth
    colliders.push({ x, z: 0, hx: pierW / 2, hy: pierH / 2, hz: pierD / 2 });
  }
  const W = 2 * (pierX + pierW / 2) + 0.8, fy = pierH, fh = 2.0, fd = 3.4;
  add(new THREE.BoxGeometry(W, fh, fd), white, 0, fy + fh / 2, 0);
  add(new THREE.BoxGeometry(W + 0.1, 0.24, fd + 0.1), deepBlue, 0, fy + 0.12, 0);          // blue band under the fascia
  add(new THREE.BoxGeometry(W + 0.3, 0.22, fd + 0.3), lightBlue, 0, fy + fh + 0.11, 0);    // coping
  const fasciaMat = new THREE.MeshStandardMaterial({ map: fasciaTexture(), roughness: 0.7 });
  for (const s of [1, -1]) {
    const f = add(new THREE.PlaneGeometry(W - 0.5, (W - 0.5) * (300 / 2048)), fasciaMat, 0, fy + fh / 2 + 0.08, s * (fd / 2 + 0.012));
    f.castShadow = false;
    if (s < 0) f.rotation.y = Math.PI;
  }
  // soffit downlights
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xfff1cf, emissiveIntensity: 0 });
  lampMat.userData.nightGlow = 3;
  glowMats.push(lampMat);
  for (let i = -2; i <= 2; i++) { const l = add(new THREE.BoxGeometry(0.5, 0.05, 0.5), lampMat, (i * (W - 2)) / 5, fy - 0.03, 0); l.castShadow = false; }

  // swing gates, opened inward against the piers
  const leafMat = new THREE.MeshStandardMaterial({ map: gateLeafTexture(), color: 0x6f8fb8, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 });
  const leafW = hw + 0.4;
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(leafW, 2.2), leafMat);
    leaf.geometry.translate(-s * leafW / 2, 1.2, 0);
    leaf.position.set(s * (hw + 0.55), 0, pierD / 2 + 0.1);
    leaf.rotation.y = s * 1.45; leaf.castShadow = true;
    root.add(leaf);
  }

  // ---- gatehouse office: inside, on the right, joined to the right pier
  const ghW = 6.4, ghD = 4.4, ghH = 3.4, ghX = pierX + pierW / 2 + ghW / 2 - 0.2, ghZ = pierD / 2 + ghD / 2 - 0.6;
  add(new THREE.BoxGeometry(ghW, ghH, ghD), lightBlue, ghX, ghH / 2, ghZ);
  add(new THREE.BoxGeometry(ghW + 0.1, 0.55, ghD + 0.1), white, ghX, 0.27, ghZ);
  add(new THREE.BoxGeometry(ghW + 0.9, 0.28, ghD + 0.9), white, ghX, ghH + 0.14, ghZ);  // roof slab, overhanging
  add(new THREE.BoxGeometry(ghW + 0.95, 0.1, ghD + 0.95), deepBlue, ghX, ghH + 0.02, ghZ);
  const winGeo = new THREE.PlaneGeometry(1.4, 1.1);
  for (const wx of [-1.8, 0, 1.8]) {              // road-facing side (local -X face)
    const w = add(winGeo, glass, ghX - ghW / 2 - 0.01, 1.85, ghZ + wx * 0.7, root); w.rotation.y = -Math.PI / 2; w.castShadow = false;
  }
  for (const wx of [-1.9, 1.9]) {                // front (outside-facing, local -Z) windows
    const w = add(winGeo, glass, ghX + wx, 1.85, ghZ - ghD / 2 - 0.01); w.rotation.y = Math.PI; w.castShadow = false;
  }
  const door = add(new THREE.PlaneGeometry(1.0, 2.2), new THREE.MeshStandardMaterial({ color: 0x3b4650, roughness: 0.5, metalness: 0.4 }), ghX + 1.4, 1.1, ghZ + ghD / 2 + 0.01);
  door.castShadow = false;
  const secSign = add(new THREE.PlaneGeometry(2.6, 0.48), new THREE.MeshStandardMaterial({ map: signTex('SECURITY', '#1d4c8a', '#ffffff') }), ghX, ghH - 0.45, ghZ - ghD / 2 - 0.02);
  secSign.rotation.y = Math.PI; secSign.castShadow = false;
  colliders.push({ x: ghX, z: ghZ, hx: ghW / 2, hy: ghH / 2, hz: ghD / 2 });

  // ---- tall white tower with blue spire and mast: outside, on the left
  const tX = -(pierX + pierW / 2 + 3.2), tZ = -3.5, tH = 13, tW = 1.8;
  add(new THREE.BoxGeometry(tW + 0.6, 0.6, tW + 0.6), white, tX, 0.3, tZ);
  add(new THREE.BoxGeometry(tW, tH, tW), white, tX, tH / 2, tZ);
  for (const [fx, fz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {
    const strip = add(new THREE.BoxGeometry(0.42, tH - 3.2, 0.05), lightBlue, tX + fx * (tW / 2 + 0.02), (tH - 3.2) / 2 + 1.4, tZ + fz * (tW / 2 + 0.02));
    strip.rotation.y = ry;
  }
  add(new THREE.BoxGeometry(tW + 0.35, 0.35, tW + 0.35), deepBlue, tX, tH + 0.17, tZ);
  const spire = add(new THREE.ConeGeometry(1.05, 2.8, 4), blue, tX, tH + 0.35 + 1.4, tZ); spire.rotation.y = Math.PI / 4;
  add(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 8), blue, tX, tH + 0.35 + 2.8 + 1.8, tZ);
  add(new THREE.SphereGeometry(0.14, 10, 8), blue, tX, tH + 0.35 + 2.8 + 3.65, tZ);
  colliders.push({ x: tX, z: tZ, hx: tW / 2 + 0.3, hy: tH / 2, hz: tW / 2 + 0.3 });

  // ---- blue kiosk with a pyramid roof: inside, at the kerb on the left
  const kX = -(hw + 1.7), kZ = pierD / 2 + 3.2, kS = 1.9, kH = 2.4;
  add(new THREE.BoxGeometry(kS + 0.2, 0.35, kS + 0.2), white, kX, 0.17, kZ);
  add(new THREE.BoxGeometry(kS, 0.95, kS), blue, kX, 0.35 + 0.47, kZ);           // solid lower half
  for (const [fx, fz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {
    const w = add(new THREE.PlaneGeometry(kS - 0.25, 0.95), glass, kX + fx * (kS / 2 + 0.005), 1.8, kZ + fz * (kS / 2 + 0.005));
    w.rotation.y = ry; w.castShadow = false;
  }
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) add(new THREE.BoxGeometry(0.12, kH - 1.3, 0.12), blue, kX + ex * (kS / 2 - 0.06), 1.3 + (kH - 1.3) / 2, kZ + ez * (kS / 2 - 0.06));
  add(new THREE.BoxGeometry(kS + 0.15, 0.14, kS + 0.15), white, kX, kH + 0.07, kZ);
  const roof = add(new THREE.ConeGeometry(kS * 0.86, 1.05, 4), deepBlue, kX, kH + 0.14 + 0.52, kZ); roof.rotation.y = Math.PI / 4;
  colliders.push({ x: kX, z: kZ, hx: kS / 2, hy: kH / 2, hz: kS / 2 });

  ctx.group.add(root);
  root.updateMatrixWorld(true);

  // ---- colliders
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const q = new THREE.Quaternion().setFromEuler(root.rotation);
  for (const c of colliders) {
    const w = new THREE.Vector3(c.x, 0, c.z).applyMatrix4(root.matrixWorld);
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(w.x, c.hy, w.z).setRotation(q).setCollisionGroups(groups(L.WORLD, ALL)), body);
  }

  // ---- statue-and-flags island in the fork outside the gate
  const flags: { geo: THREE.PlaneGeometry; base: Float32Array; phase: number }[] = [];
  let island: V2 | null = null;
  const pts = new Map<string, V2>();
  for (const line of features?.oneway ?? []) {
    if (!line.some((p) => Math.hypot(p[0] - gx, p[1] - gz) < 30)) continue;
    for (const p of [line[0], line[line.length - 1]]) pts.set(`${Math.round(p[0])},${Math.round(p[1])}`, p);
  }
  if (pts.size >= 3) {
    const arr = [...pts.values()];
    island = [arr.reduce((a, p) => a + p[0], 0) / arr.length, arr.reduce((a, p) => a + p[1], 0) / arr.length];
  }
  if (island) {
    const [ix, iz] = island;
    // largest radius (≤ 8 m) whose rim stays off the carriageway
    let R = 8;
    for (; R > 3; R -= 0.5) {
      let ok = true;
      for (let a = 0; a < 24 && ok; a++) { const t = (a / 24) * Math.PI * 2; if (ctx.isRoad(ix + Math.cos(t) * (R + 0.5), iz + Math.sin(t) * (R + 0.5))) ok = false; }
      if (ok) break;
    }
    ctx.reserve?.(ix, iz, R + 1);
    const isl = new THREE.Group(); isl.name = 'gate-island'; isl.position.set(ix, 0, iz); ctx.group.add(isl);
    // alternating black/white painted kerb
    const kerbB = new THREE.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.8 }), kerbW = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.8 });
    const segs = Math.max(16, Math.round((Math.PI * 2 * R) / 1.2));
    for (let i = 0; i < segs; i++) {
      const t0 = (i / segs) * Math.PI * 2, t1 = ((i + 1) / segs) * Math.PI * 2;
      const g = new THREE.RingGeometry(R - 0.3, R, 3, 1, t0, t1 - t0); g.rotateX(-Math.PI / 2);
      const m = add(g, i % 2 ? kerbB : kerbW, 0, 0.28, 0, isl); m.castShadow = false;
      const side = new THREE.CylinderGeometry(R, R, 0.28, 3, 1, true, t0 + Math.PI / 2, t1 - t0);
      add(side, i % 2 ? kerbB : kerbW, 0, 0.14, 0, isl).castShadow = false;
    }
    const grass = new THREE.MeshStandardMaterial({ color: 0x5f7f35, roughness: 1 });
    const disc = new THREE.CircleGeometry(R - 0.3, 32); disc.rotateX(-Math.PI / 2);
    add(disc, grass, 0, 0.27, 0, isl).castShadow = false;
    // tiered plinth
    add(new THREE.BoxGeometry(3.0, 0.5, 3.0), white, 0, 0.5, 0, isl);
    add(new THREE.BoxGeometry(2.2, 0.18, 2.2), deepBlue, 0, 0.84, 0, isl);
    add(new THREE.BoxGeometry(1.8, 1.7, 1.8), white, 0, 1.78, 0, isl);
    add(new THREE.BoxGeometry(2.0, 0.16, 2.0), lightBlue, 0, 2.71, 0, isl);
    // bronze figure: a student holding a torch aloft (stylised, original)
    const bronze = new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.38, metalness: 0.85 });
    const fig = new THREE.Group(); fig.position.y = 2.79; fig.scale.setScalar(1.55); isl.add(fig);
    const limb = (len: number, r: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const g = new THREE.CapsuleGeometry(r, len, 4, 8); const m = add(g, bronze, x, y, z, fig); m.rotation.set(rx, 0, rz); return m;
    };
    limb(0.85, 0.11, -0.13, 0.55, 0); limb(0.85, 0.11, 0.13, 0.55, 0.05, -0.08);   // legs
    limb(0.55, 0.24, 0, 1.33, 0);                                                     // torso
    add(new THREE.SphereGeometry(0.15, 12, 10), bronze, 0, 1.86, 0, fig);             // head
    limb(0.55, 0.075, 0.33, 1.92, 0, 0, -0.35);                                       // raised right arm
    limb(0.5, 0.075, -0.32, 1.32, 0.08, 0.3, 0.25);                                   // left arm holding a book
    add(new THREE.BoxGeometry(0.3, 0.38, 0.06), bronze, -0.43, 1.12, 0.2, fig);
    add(new THREE.CylinderGeometry(0.05, 0.035, 0.4, 8), bronze, 0.47, 2.38, 0, fig);  // torch
    add(new THREE.ConeGeometry(0.09, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0xd9a03a, roughness: 0.3, metalness: 0.9 }), 0.47, 2.68, 0, fig);
    fig.rotation.y = root.rotation.y + Math.PI; // faces travellers arriving at the gate
    // flagpoles with waving flags
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe9e9e9, roughness: 0.3, metalness: 0.6 });
    const kinds: ('nigeria' | 'uni')[] = ['uni', 'nigeria', 'uni'];
    kinds.forEach((k, i) => {
      const a = root.rotation.y + Math.PI + (i - 1) * 0.55;
      const px = Math.sin(a) * (R - 1.4), pz = Math.cos(a) * (R - 1.4);
      add(new THREE.CylinderGeometry(0.05, 0.08, 8.5, 8), poleMat, px, 0.27 + 4.25, pz, isl);
      add(new THREE.SphereGeometry(0.1, 8, 6), poleMat, px, 8.85, pz, isl);
      const geo = new THREE.PlaneGeometry(2.2, 1.3, 10, 4); geo.translate(1.1, 0, 0);
      const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTex(k), side: THREE.DoubleSide, roughness: 0.8 }));
      flag.position.set(px, 8.0, pz); flag.rotation.y = root.rotation.y + 0.6; flag.castShadow = true; flag.userData.noMerge = true;
      isl.add(flag);
      flags.push({ geo, base: Float32Array.from(geo.attributes.position.array as Float32Array), phase: i * 1.7 });
    });
    mergeByMaterial(isl, new Set(glowMats));
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(0.15, R).setTranslation(ix, 0.15, iz).setCollisionGroups(groups(L.WORLD, ALL)), body);
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 1.4, 1.5).setTranslation(ix, 1.4, iz).setCollisionGroups(groups(L.WORLD, ALL)), body);
  }

  // ---- laterite shoulders on the approach roads outside the campus
  const lat = lateriteTexture(); lat.repeat.set(1 / 4, 1 / 4);
  const latMat = new THREE.MeshStandardMaterial({ map: lat, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const sh: number[] = [], uv: number[] = [];
  for (const e of ctx.roads.edges) {
    const a = ctx.roads.nodes[e.a], b = ctx.roads.nodes[e.b];
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    if (Math.hypot(mx - gx, mz - gz) > 160) continue;
    if (ctx.campus.length && pointInPolygon(mx, mz, ctx.campus)) continue;
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 0.5) continue;
    const nx = -dz / len, nz = dx / len;
    for (const s of [1, -1]) {
      const o0 = e.width / 2 - 0.2, o1 = e.width / 2 + 2.6;
      const P = (p: { x: number; z: number }, o: number) => [p.x + nx * o * s, 0.012, p.z + nz * o * s];
      const A0 = P(a, o0), A1 = P(a, o1), B0 = P(b, o0), B1 = P(b, o1);
      const quad = s > 0 ? [A0, B1, B0, A0, A1, B1] : [A0, B0, B1, A0, B1, A1]; // wound to face up
      for (const v of quad) { sh.push(v[0], v[1], v[2]); uv.push(v[0], v[2]); }
    }
  }
  if (sh.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(sh, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, latMat); m.receiveShadow = true; m.name = 'laterite-shoulders';
    ctx.group.add(m);
  }

  let t = 0;
  mergeByMaterial(root, new Set(glowMats));
  return {
    root, glowMats, island,
    update(dt: number) {
      t += dt;
      for (const f of flags) {
        const pos = f.geo.attributes.position as THREE.BufferAttribute, arr = pos.array as Float32Array;
        for (let i = 0; i < pos.count; i++) {
          const x = f.base[i * 3], y = f.base[i * 3 + 1];
          const amp = (x / 2.2) * 0.32;
          arr[i * 3 + 2] = Math.sin(x * 2.6 - t * 5 + f.phase) * amp + Math.sin(y * 3 + t * 3) * amp * 0.25;
          arr[i * 3 + 1] = y - amp * 0.15 * (1 + Math.sin(t * 2 + f.phase));
        }
        pos.needsUpdate = true;
      }
    },
  };
}
