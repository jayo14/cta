import * as THREE from 'three';
import { GeoBuf } from './GeoBuf';
import { RAPIER, L, groups, ALL, type Physics } from '../physics/Physics';
import type { RoadGraph } from './RoadGraph';
import { plasterTexture } from './Textures';

type V2 = [number, number];
export interface GateContext {
  physics: Physics; group: THREE.Group; roads: RoadGraph;
  campus: V2[]; gates: V2[]; mainGate: V2;
  isRoad: (x: number, z: number) => boolean;
  /** keep trees and props out of a disc (e.g. the gate island) */
  reserve?: (x: number, z: number, r: number) => void;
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





export function gateLeafTexture() {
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

/**
 * Campus boundary, as in the gate photo: white posts with blue caps, a white dwarf wall, dark infill
 * panels and a blue top rail.
 */
export function buildCampusFence(ctx: GateContext) {
  const { campus: ring, physics } = ctx;
  if (ring.length < 3) return;
  const masonry = new GeoBuf(), trim = new GeoBuf(), panels = new GeoBuf();
  const H = 2.4, PANEL = 3, DWARF = 0.75;
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const nearGate = (x: number, z: number) => ctx.gates.some((g) => Math.hypot(g[0] - x, g[1] - z) < 8) ||
    Math.hypot(ctx.mainGate[0] - x, ctx.mainGate[1] - z) < 13;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.5) continue;
    const dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len, ang = Math.atan2(dz, dx);
    const n = Math.max(1, Math.round(len / PANEL));
    for (let k = 0; k < n; k++) {
      const t0 = (k / n) * len, t1 = ((k + 1) / n) * len, pl = t1 - t0;
      const ax = p[0] + dx * t0, az = p[1] + dz * t0;
      const mx = p[0] + dx * (t0 + t1) / 2, mz = p[1] + dz * (t0 + t1) / 2;
      if (nearGate(mx, mz) || ctx.isRoad(mx, mz)) continue;
      box(masonry, ax, az, 0.42, 0.42, 0, H, ang, 0.5);               // post
      box(trim, ax, az, 0.54, 0.54, H, H + 0.14, ang, 0.5);           // blue cap
      box(masonry, mx, mz, pl, 0.3, 0, DWARF, ang, 0.5);              // dwarf wall
      box(trim, mx, mz, pl, 0.34, DWARF, DWARF + 0.08, ang, 0.5);     // blue coping on the dwarf wall
      box(panels, mx, mz, pl - 0.42, 0.1, DWARF + 0.08, H - 0.22, ang, 0.5); // dark infill panel
      box(trim, mx, mz, pl, 0.16, H - 0.22, H - 0.08, ang, 0.5);      // blue top rail
      physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(pl / 2, H / 2, 0.2).setTranslation(mx, H / 2, mz)
          .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang)).setCollisionGroups(groups(L.WORLD, ALL)),
        body,
      );
    }
  }
  const white = new THREE.MeshStandardMaterial({ map: plasterTexture('#efeee8', 81), roughness: 0.9 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2a64ad, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ map: panelTexture(), roughness: 0.7, metalness: 0.3 });
  for (const [buf, mat] of [[masonry, white], [trim, blue], [panels, dark]] as const) {
    const m = new THREE.Mesh(buf.build(), mat); m.castShadow = m.receiveShadow = true; ctx.group.add(m);
  }
}

/** Dark painted-steel infill with vertical pressed ribs. */
function panelTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2b3036'; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x, 0, 3, 128); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 3, 0, 2, 128); }
  g.fillStyle = 'rgba(120,70,40,0.15)'; g.fillRect(0, 110, 128, 18); // rust and splash at the foot
  return tex(c);
}
