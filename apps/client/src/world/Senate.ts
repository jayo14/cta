import * as THREE from 'three';
import { plasterTexture, signTexture } from './Textures';
import { materials } from '../render/MaterialLibrary';
import { drawCrest } from './CampusGate';
import { Site, canvasTex, type SiteContext } from './Site';
import type { Landmark } from './Library';

type V2 = [number, number];

/**
 * The Senate Building's middle, from the design picture shown to the press and the aerial photos of August 2022 (looked at, not copied):
 * an eight-sided glazed hall standing where two long wings meet, white ribs from the ground to a wide eave, a glass pyramid on the
 * roof, and two flat canopies spreading from the doors. The wings and the block behind are ordinary buildings of the map.
 */
export function buildSenate(ctx: SiteContext, pts: V2[], height: number): Landmark {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const R = Math.max(...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz))), A = R * Math.cos(Math.PI / 8), F = 2 * R * Math.sin(Math.PI / 8);
  const site = new Site(ctx, 'senate-building', [cx, cz], [0, 1]);
  const H = height + 3.6; // above the ridges of the wings

  const white = new THREE.MeshStandardMaterial({ map: plasterTexture('#ecebe4', 131), roughness: 0.82 });
  const wall = new THREE.MeshStandardMaterial({ map: plasterTexture('#d9dcc6', 132), roughness: 0.88 });
  const slate = new THREE.MeshStandardMaterial({ color: 0x4a80b8, roughness: 0.5, metalness: 0.3 });
  const stone = new THREE.MeshStandardMaterial({ map: plasterTexture('#b5b0a4', 133), roughness: 0.92 });
  const frame = new THREE.MeshStandardMaterial({ color: 0xd9dcdc, roughness: 0.4, metalness: 0.5 });
  const pane = canvasTex(64, 256, (g) => {
    const q = g.createLinearGradient(0, 0, 40, 256); q.addColorStop(0, '#7d9aa6'); q.addColorStop(0.35, '#4a6673'); q.addColorStop(0.36, '#3b5560'); q.addColorStop(1, '#1d2e36');
    g.fillStyle = q; g.fillRect(0, 0, 64, 256); g.fillStyle = 'rgba(200,215,220,0.8)'; for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 64, 2); g.fillRect(31, 0, 2, 256);
  });
  const glass = new THREE.MeshStandardMaterial({ map: pane, roughness: 0.16, metalness: 0.35, emissive: 0xffdcaa, emissiveMap: pane, emissiveIntensity: 0 });
  glass.userData.nightGlow = 1.1;
  const doors = new THREE.MeshStandardMaterial({ color: 0x22313a, roughness: 0.15, metalness: 0.4, emissive: 0xffdcaa, emissiveIntensity: 0 });
  doors.userData.nightGlow = 0.45;

  // ---- eight sides: three tall panes between white ribs on each
  for (let k = 0; k < 8; k++) {
    const g = new THREE.Group(); g.rotation.y = k * Math.PI / 4; site.root.add(g);
    const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => site.add(new THREE.BoxGeometry(w, h, d), m, x, y, A + z, g);
    part(F, H, 0.3, wall, 0, H / 2, -0.05);
    const front = k === 0, w = F / 3;
    for (let i = -1; i <= 1; i++) {
      const y0 = front ? 4.6 : 1, y1 = H - 1.1;
      part(w - 0.75, y1 - y0, 0.08, glass, i * w, (y0 + y1) / 2, 0.14).castShadow = false;
    }
    for (let i = 0; i <= 3; i++) part(i % 3 ? 0.42 : 0.7, H, i % 3 ? 0.55 : 0.75, white, -F / 2 + i * w, H / 2, 0.2);
    for (const y of [4.1, H - 0.9]) part(F, 0.35, 0.45, white, 0, y, 0.18);
    if (!front) part(F, 0.9, 0.4, stone, 0, 0.45, 0.15);
  }
  // wide eave, low roof in the blue sheet of the wings, glass pyramid
  const ring = (r0: number, r1: number, h: number, m: THREE.Material, y: number, open = false) => site.add(new THREE.CylinderGeometry(r1, r0, h, 8, 1, open, Math.PI / 8), m, 0, y, 0);
  ring(R + 1.7, R + 1.7, 0.45, white, H + 0.1); ring(R + 0.9, R + 0.9, 0.5, white, H - 0.35);
  ring(R + 1.5, 5.2, 2, slate, H + 1.3); ring(5.4, 5.4, 0.5, white, H + 2.4);
  const pyramid = new THREE.ConeGeometry(5, 4.4, 8, 1, false, Math.PI / 8); site.add(pyramid, glass, 0, H + 4.8, 0);
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + k * Math.PI / 4, foot = new THREE.Vector3(Math.sin(a) * 5, H + 2.6, Math.cos(a) * 5), tip = new THREE.Vector3(0, H + 7.02, 0);
    const m = site.add(new THREE.CylinderGeometry(0.06, 0.06, foot.distanceTo(tip), 5), frame, 0, 0, 0); m.position.copy(foot).add(tip).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(foot).normalize());
  }
  site.add(new THREE.CylinderGeometry(0.03, 0.05, 1.6, 6), frame, 0, H + 7.7, 0);
  site.solid(R * 0.92, (H - height) / 2 + 0.3, R * 0.92, 0, height + (H - height) / 2 + 0.3, 0);

  // ---- doors under a deep canopy, with an arm to each side along the wings
  const z = A + 0.3;
  site.box(F - 1.2, 3.1, 0.1, doors, 0, 1.85, z);
  for (let i = 0; i <= 6; i++) site.box(0.09, 3.1, 0.12, frame, -(F - 1.2) / 2 + i * (F - 1.2) / 6, 1.85, z + 0.04).castShadow = false;
  site.box(F - 1.2, 0.1, 0.12, frame, 0, 2.6, z + 0.04).castShadow = false;
  const crest = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g) => drawCrest(g, 128, 122, 230)), transparent: true, alphaTest: 0.4, roughness: 0.6 });
  site.box(2.5, 2.8, 0.12, white, 0, H - 3.1, A + 0.6); site.add(new THREE.PlaneGeometry(2.1, 2.1), crest, 0, H - 3.05, A + 0.68).castShadow = false;
  site.box(F + 3.4, 0.32, 7.2, white, 0, 4.25, z + 3.4);
  site.box(F + 3.6, 0.95, 0.16, white, 0, 4.45, z + 7.05);
  const sign = new THREE.MeshStandardMaterial({ map: signTexture('SENATE BUILDING', '#ecebe4', '#1f3f7a'), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.04 });
  site.add(new THREE.PlaneGeometry(5.6, 0.875), sign, 0, 4.45, z + 7.14).castShadow = false;
  for (const s of [-1, 1]) {
    site.box(0.55, 4.1, 0.55, white, s * (F / 2 + 0.9), 2.05, z + 6.3, true);
    const arm = site.box(11, 0.24, 2.2, white, s * (F / 2 + 5), 3.75, z + 5.6); arm.rotation.y = -s * Math.PI / 4;
    const p = site.box(0.3, 3.7, 0.3, white, s * (F / 2 + 7.8), 1.85, z + 8.4, true); p.rotation.y = Math.PI / 4;
  }
  for (let i = 0; i < 3; i++) site.box(F + 2 + i * 0.9, 0.13, 6.4 + i * 0.45, stone, 0, 0.32 - i * 0.13, z + 3.1);

  // ---- the forecourt: blocks up to the doors, a round bed with the flag
  site.pave(materials.get('paversGrey', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'senate'), 24, z + 6.4, z + 21);
  const bed = new THREE.TorusGeometry(2.9, 0.24, 6, 32).rotateX(Math.PI / 2); site.add(bed, white, 0, 0.16, z + 15);
  site.add(new THREE.CylinderGeometry(2.8, 2.8, 0.16, 28), new THREE.MeshStandardMaterial({ color: 0x55402c, roughness: 1 }), 0, 0.1, z + 15); site.solid(2.4, 0.3, 2.4, 0, 0.3, z + 15);
  site.add(new THREE.CylinderGeometry(0.045, 0.07, 9.5, 8), white, 0, 4.75, z + 15); site.solid(0.1, 4, 0.1, 0, 4, z + 15);
  const flag = new THREE.PlaneGeometry(2.1, 1.05, 10, 1), p = flag.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.2) * 0.13);
  flag.computeVertexNormals();
  site.add(flag, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, map: canvasTex(96, 48, (g) => { ['#0b7a3b', '#f4f4f0', '#0b7a3b'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 32, 0, 32, 48); }); }) }), 1.1, 8.8, z + 15);
  const hedges: Landmark['hedges'] = [], at = (x: number, zz: number) => site.world(x, zz);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, w = at(Math.sin(a) * 1.7, z + 15 + Math.cos(a) * 1.7); hedges.push([w[0], w[1], a]); }
  return { door: site.stand(2.4, z + 9), root: site.finish([glass, doors]), glowMats: [glass, doors], palms: [at(-10, z + 19), at(10, z + 19)], hedges, masts: [] };
}
