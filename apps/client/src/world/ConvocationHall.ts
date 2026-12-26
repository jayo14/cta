import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Physics } from '../physics/Physics';
import { mergeByMaterial } from '../render/Batching';
import { Audience, type Seat } from './Audience';

/** The hall inside, in metres. The stage is at -z and everyone in the seats faces it. */
export const HALL = { w: 26, back: 14, stage: -9.2, wall: -16.4, h: 8.4, up: 1.1, row: -6.2, pitch: 1.04 };
export const rowZ = (r: number) => HALL.row + r * HALL.pitch;
export const seatX = (k: number) => 1.5 + k * 0.61;

/** What the big screen shows. */
export type Screen = 'title' | 'name' | 'messages' | 'paper' | 'three' | 'welcome' | 'off';

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type N3 = [number, number, number];

/** Hanging cloth: real folds, deeper lower down, gathered at the top. */
function drape(w: number, h: number, folds: number, deep: number, gather = 0) {
  const nx = folds * 8, ny = 10, g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w + 0.5, v = 0.5 - p.getY(i) / h, a = u * folds * Math.PI * 2 + Math.sin(u * 17) * 0.8 + v * Math.sin(u * 31) * 0.7;
    p.setZ(i, (Math.sin(a) + 0.35 * Math.sin(a * 2 + 1)) * deep * (0.55 + 0.45 * v)); if (gather) p.setX(i, p.getX(i) * (1 - gather * Math.sin(Math.min(1, v * 1.5) * Math.PI) * 0.5));
  }
  g.computeVertexNormals(); return g;
}
/** A swag of cloth hung between two points of a rail. */
function swag(w: number, drop: number) {
  const nx = 26, ny = 9, g = new THREE.PlaneGeometry(w, 1, nx, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, v = 0.5 - p.getY(i), sag = 4 * u * (1 - u); p.setY(i, -v * 0.12 - sag * drop * (0.25 + 0.75 * v)); p.setZ(i, 0.06 + 0.05 * Math.sin(v * 21) * (0.4 + sag) + sag * 0.12 * v); }
  g.computeVertexNormals(); return g;
}
/** A chair in a white event cover with a green sash. Seat at 0.46 m, facing +z. */
function coveredChair() {
  const ring = (y: number, hx: number, z0: number, z1: number, wave: number) => Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.35, f = 1 + wave * Math.sin(a * 11); return v3(Math.sign(c) * Math.abs(c) ** e * hx * f, y, (z0 + z1) / 2 + Math.sign(s) * Math.abs(s) ** e * ((z1 - z0) / 2) * f); });
  const skin = (rows: THREE.Vector3[][], color: THREE.Color, cap = false) => {
    const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], n = 33;
    for (const r of rows) for (const p of r) pos.push(p.x, p.y, p.z);
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    if (cap) { const k = (rows.length - 1) * n, c = pos.length / 3, last = rows.at(-1)!; pos.push(0, last[0].y + 0.004, (last[8].z + last[24].z) / 2); for (let i = 0; i < n - 1; i++) idx.push(k + i, c, k + i + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = mergeVertices(g, 1e-4); f.computeVertexNormals();
    f.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: f.attributes.position.count }, (_, i) => { const y = f.attributes.position.getY(i), k = 0.45 + 0.55 * Math.min(1, y / 0.5); return [color.r * k, color.g * k, color.b * k]; }).flat(), 3)); return f.toNonIndexed();
  };
  const white = new THREE.Color(0xdcd6c8), green = new THREE.Color(0x1c6b45);
  return mergeGeometries([
    skin([ring(0.01, 0.245, -0.25, 0.25, 0.035), ring(0.3, 0.228, -0.235, 0.235, 0.012), ring(0.45, 0.222, -0.23, 0.23, 0), ring(0.475, 0.2, -0.2, 0.205, 0)], white, true),
    skin([ring(0.3, 0.222, -0.27, -0.2, 0), ring(0.7, 0.218, -0.29, -0.225, 0), ring(0.95, 0.205, -0.315, -0.255, 0), ring(0.985, 0.17, -0.3, -0.27, 0)], white, true),
    skin([ring(0.66, 0.23, -0.302, -0.21, 0.01), ring(0.75, 0.228, -0.312, -0.216, 0.02)], green),
    skin([ring(0.52, 0.045, -0.34, -0.3, 0.1), ring(0.7, 0.075, -0.36, -0.3, 0.12), ring(0.78, 0.06, -0.35, -0.3, 0.1)], green, true),
  ])!;
}
/** A potted palm. */
function palm(h: number, seed: number) {
  const leaf: number[] = [], idx: number[] = [], col: number[] = [];
  for (let k = 0; k < 15; k++) {
    const a = k * 2.4 + seed, up = 0.55 + 0.45 * Math.abs(Math.sin(k * 1.7 + seed)), len = h * (0.55 + 0.25 * Math.sin(k * 3.1)), c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i <= 7; i++) {
      const t = i / 7, out = len * t * (1.1 - up * 0.5), y = 0.42 + len * (up * 1.5 * t - 1.05 * t * t), w = 0.075 * h * Math.sin(Math.min(1, t * 1.12) * Math.PI) ** 0.7 + 0.004, n = leaf.length / 3;
      leaf.push(c * out - s * w, y, s * out + c * w, c * out, y + w * 0.35, s * out, c * out + s * w, y, s * out - c * w); const g = 0.55 + 0.45 * t; for (let q = 0; q < 3; q++) col.push(0.05 * g, 0.17 * g, 0.045 * g);
      if (i) idx.push(n - 3, n, n - 2, n - 2, n, n + 1, n - 2, n + 1, n - 1, n - 1, n + 1, n + 2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(leaf, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t;
}
const terrazzo = () => canvas(512, 512, (g) => {
  g.fillStyle = '#a99c88'; g.fillRect(0, 0, 512, 512); const chips = ['#6d6256', '#cfc5b2', '#8b7a63', '#e6dfd0', '#574f47', '#9c6f52'];
  for (let i = 0; i < 5200; i++) { g.fillStyle = chips[i % 6]; g.globalAlpha = 0.35 + Math.random() * 0.45; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 0.8 + Math.random() * 2.4, 0.6 + Math.random() * 1.6, Math.random() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 0.55; g.fillStyle = '#6b5a3c'; g.fillRect(0, 0, 512, 2.5); g.fillRect(0, 0, 2.5, 512);
}, [13, 15.5]);
const planks = (a: string, b: string, rep: [number, number]) => canvas(512, 256, (g) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, i * 32, 512, 32); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${k % 2 ? '20,8,0' : '255,220,170'},${0.03 + Math.random() * 0.07})`; g.fillRect(0, i * 32 + Math.random() * 32, 512, 0.6 + Math.random() * 2); } g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, i * 32, 512, 1.4); g.fillRect(((i * 197) % 500) + 4, i * 32, 1.6, 32); }
}, rep);

/** The convocation hall: stage, screen, drapes, seats and everybody in them. Built once, out of sight below the building. */
export class ConvocationHall {
  group = new THREE.Group();
  audience = new Audience();
  ready = false;
  /** the panel's table and chairs, the lectern, the small table by the door */
  private set1 = new THREE.Group();
  private screenCanvas = document.createElement('canvas');
  private screenTex!: THREE.CanvasTexture;
  private screenLight = new THREE.PointLight(0xcfe0ff, 0, 11, 1.6);
  private lights: [THREE.Light, number][] = [];
  private fans!: THREE.InstancedMesh;
  private door = new THREE.Group();

  constructor(private physics: Physics, readonly origin: THREE.Vector3) { this.group.position.copy(origin); this.group.visible = false; }
  at(x: number, y: number, z: number) { return v3(x, y, z).add(this.origin); }

  async build(scene: THREE.Scene, full: number) {
    if (this.ready) return;
    const g = this.group, solid = new THREE.Group(), { w: W, back: Z1, stage: ZS, wall: Z0, h: H, up: UP } = HALL, D = Z1 - Z0, mid = (Z0 + Z1) / 2; scene.add(g); g.add(solid, this.set1, this.door, this.audience.group);
    const std = (color: number, roughness = 0.85, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
    const box = (s: N3, p: N3, m: THREE.Material, to: THREE.Object3D = solid, shadow = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(...s), m); b.position.set(...p); b.castShadow = shadow; b.receiveShadow = true; to.add(b); return b; };
    const put = (geo: THREE.BufferGeometry, p: N3, m: THREE.Material, ry = 0, to: THREE.Object3D = solid) => { const b = new THREE.Mesh(geo, m); b.position.set(...p); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; to.add(b); return b; };
    const wall = std(0xd9ccb0, 0.94), trim = std(0xefe7d6, 0.7), wood = std(0x5a3620, 0.5), dark = std(0x2f1d12, 0.55), gold = std(0xc79a35, 0.42, { metalness: 0.55 }), metal = std(0x8a8d90, 0.4, { metalness: 0.7 }), black = std(0x17181a, 0.55), white = std(0xe9e4d8, 0.85);
    const cloth = (c: number) => std(c, 0.88, { side: THREE.DoubleSide }), green = cloth(0x11573a), cream = cloth(0xe4d8bb), gilt = cloth(0xc4932c), red = std(0x7d1420, 0.95);

    // ---- shell: floor, walls with a wood dado, pilasters, a stepped cornice and a coffered ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: terrazzo(), roughness: 0.34 })); floor.position.z = mid; floor.receiveShadow = true; g.add(floor);
    for (const s of [-1, 1]) {
      box([0.3, H, D], [s * (W / 2 + 0.15), H / 2, mid], wall); box([0.06, 1.15, D], [s * (W / 2 - 0.03), 0.575, mid], wood); box([0.1, 0.07, D], [s * (W / 2 - 0.05), 1.18, mid], dark); box([0.09, 0.16, D], [s * (W / 2 - 0.045), 0.08, mid], dark);
      box([0.5, 0.22, D], [s * (W / 2 - 0.25), H - 0.45, mid], trim); box([0.32, 0.2, D], [s * (W / 2 - 0.16), H - 0.66, mid], trim); box([0.16, 0.12, D], [s * (W / 2 - 0.08), H - 0.82, mid], gold);
      for (let i = 0; i < 6; i++) {
        const z = -8.2 + i * 4.3, x = s * (W / 2 - 0.13); // pilaster: base, shaft, capital
        box([0.26, H - 0.9, 0.62], [x, (H - 0.9) / 2, z], trim); box([0.36, 0.42, 0.78], [x, 0.21, z], trim); box([0.38, 0.26, 0.8], [x, H - 1.08, z], trim); box([0.34, 0.06, 0.72], [x, H - 1.32, z], gold);
        if (i === 5) continue; const zc = z + 2.15, xw = s * (W / 2);
        // a tall window set into the wall, with its frame, a glowing pane behind thin cloth, and curtains to either side
        box([0.05, 4.3, 2.3], [xw - s * 0.01, 3.75, zc], dark, solid, false);
        put(new THREE.PlaneGeometry(2.0, 4.0), [xw - s * 0.05, 3.75, zc], new THREE.MeshBasicMaterial({ color: 0xb9c6cf, toneMapped: false }), -s * Math.PI / 2).castShadow = false;
        for (const [sy, sz, y, dz] of [[0.09, 2.3, 5.9, 0], [0.12, 2.46, 1.62, 0], [4.3, 0.09, 3.75, -1.1], [4.3, 0.09, 3.75, 1.1], [4.1, 0.05, 3.75, 0], [0.05, 2.1, 4.7, 0]]) box([0.16, sy, sz], [xw - s * 0.08, y, zc + dz], trim, solid, false);
        for (const d of [-1, 1]) put(drape(0.95, 5.2, 5, 0.055, 0.35), [xw - s * 0.3, 3.4, zc + d * 1.18], green, -s * Math.PI / 2);
        put(swag(2.9, 0.75), [xw - s * 0.36, 6.12, zc], gilt, -s * Math.PI / 2); const rod = new THREE.CylinderGeometry(0.03, 0.03, 3.3, 8).rotateX(Math.PI / 2); put(rod, [xw - s * 0.3, 6.12, zc], gold);
      }
    }
    box([W, H, 0.3], [0, H / 2, Z0 - 0.15], wall);
    // the back wall has a wide double door in it
    for (const s of [-1, 1]) { box([W / 2 - 1.7, H, 0.3], [s * (W / 4 + 0.85), H / 2, Z1 + 0.15], wall); box([W / 2 - 1.95, 1.15, 0.06], [s * (W / 4 + 0.97), 0.575, Z1 - 0.03], wood); box([0.26, 3.3, 0.5], [s * 1.83, 1.65, Z1], trim); }
    box([3.4, H - 3.1, 0.3], [0, (H + 3.1) / 2, Z1 + 0.15], wall); box([4.2, 0.32, 0.5], [0, 3.28, Z1], trim); box([4.4, 0.1, 0.6], [0, 3.48, Z1], gold);
    for (const s of [-1, 1]) { const leaf = new THREE.Group(); leaf.position.set(s * 1.69, 0, Z1 + 0.05); const p = box([1.68, 3.08, 0.07], [-s * 0.84, 1.54, 0], wood, leaf); p.castShadow = true; for (const [y, h] of [[0.75, 1.0], [2.15, 1.4]] as const) for (const f of [-1, 1]) box([1.2, h, 0.03], [-s * 0.84, y, f * 0.045], dark, leaf); box([0.05, 0.5, 0.08], [-s * 1.55, 1.15, -0.07], gold, leaf); leaf.userData.turn = s; this.door.add(leaf); }
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.4), new THREE.MeshBasicMaterial({ color: 0xfff6e4, toneMapped: false })); outside.position.set(0, 1.9, Z1 + 2.2); outside.rotation.y = Math.PI; g.add(outside);
    // ceiling: beams one way and the other, with a lit panel in each coffer
    box([W + 0.6, 0.2, D + 0.6], [0, H + 0.1, mid], std(0xd5cab4, 0.95)); const beam = std(0xe8dfcc, 0.85), glow = std(0xfff3dc, 0.6, { emissive: 0xffe9c4, emissiveIntensity: 1.15 });
    for (let i = 0; i <= 7; i++) box([W, 0.42, 0.34], [0, H - 0.21, Z0 + (i * D) / 7], beam, solid, false); for (let i = 0; i <= 5; i++) box([0.34, 0.42, D], [-W / 2 + (i * W) / 5, H - 0.21, mid], beam, solid, false);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const x = -W / 2 + (j + 0.5) * (W / 5), z = Z0 + (i + 0.5) * (D / 7); box([2.2, 0.05, 1.3], [x, H - 0.03, z], (i + j) % 2 ? glow : trim, solid, false); if ((i + j) % 2) for (const [sx, sz, dx, dz] of [[2.36, 0.08, 0, 0.69], [2.36, 0.08, 0, -0.69], [0.08, 1.3, 1.14, 0], [0.08, 1.3, -1.14, 0]]) box([sx, 0.08, sz], [x + dx, H - 0.05, z + dz], trim, solid, false); }
    const blade = mergeGeometries(([0, 1, 2].map((k) => new THREE.BoxGeometry(0.85, 0.012, 0.17).translate(0.55, 0, 0).rotateX(0.16).rotateY((k * Math.PI * 2) / 3)) as THREE.BufferGeometry[]).concat(new THREE.CylinderGeometry(0.12, 0.09, 0.16, 12), new THREE.CylinderGeometry(0.018, 0.018, 1.3, 6).translate(0, 0.7, 0)))!;
    this.fans = new THREE.InstancedMesh(blade, trim, 8); this.fans.frustumCulled = false; g.add(this.fans);

    // ---- the stage
    const boards = new THREE.MeshStandardMaterial({ map: planks('#7a4e2c', '#6a4124', [3, 3.4]), roughness: 0.42 }); boards.userData.exact = true;
    box([W, UP, ZS - Z0], [0, UP / 2, (ZS + Z0) / 2], boards); box([W, 0.1, 0.1], [0, UP - 0.03, ZS + 0.03], gold); box([W, UP - 0.1, 0.06], [0, (UP - 0.1) / 2, ZS + 0.02], green); for (let i = 0; i < 13; i++) put(swag(2, 0.42), [-12 + i * 2, UP - 0.1, ZS + 0.05], i % 2 ? cream : gilt);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) box([2.2, (UP * (5 - k)) / 5.5, 0.3], [s * 8.9, (UP * (5 - k)) / 11, ZS + 0.17 + k * 0.3], boards);
    box([2.3, 0.02, Z1 - ZS - 0.4], [0, 0.011, (Z1 + ZS) / 2], red); for (const s of [-1, 1]) box([0.09, 0.024, Z1 - ZS - 0.4], [s * 1.06, 0.012, (Z1 + ZS) / 2], gilt); box([W * 0.62, 0.02, 3.2], [0, UP + 0.011, ZS - 2.6], red);
    // drapes behind the stage: green, with cream and gold either side of the screen, and a run of swags on top
    put(drape(20, H - UP - 0.3, 46, 0.09), [0, (H + UP) / 2, Z0 + 0.3], green); for (const s of [-1, 1]) { put(drape(2.4, H - UP - 0.3, 9, 0.1, 0.25), [s * 5.6, (H + UP) / 2, Z0 + 0.5], cream); put(drape(1.1, H - UP - 0.3, 5, 0.09, 0.3), [s * 7.5, (H + UP) / 2, Z0 + 0.55], gilt); put(drape(3, H - UP - 0.2, 10, 0.12), [s * 11.4, (H + UP) / 2, Z0 + 1.6], green); }
    for (let i = 0; i < 8; i++) put(swag(2.7, 0.9), [-9.45 + i * 2.7, H - 0.55, Z0 + 0.75], i % 2 ? cream : gilt);
    // the big screen
    this.screenCanvas.width = 1280; this.screenCanvas.height = 640; this.screenTex = new THREE.CanvasTexture(this.screenCanvas); this.screenTex.colorSpace = THREE.SRGBColorSpace; this.screenTex.anisotropy = 8;
    box([7.7, 3.95, 0.16], [0, 5.05, Z0 + 0.72], black); const face = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.7), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false })); face.position.set(0, 5.05, Z0 + 0.81); g.add(face); for (const s of [-1, 1]) box([0.12, 2.1, 0.12], [s * 3.2, UP + 1.02, Z0 + 0.72], metal);
    // the panel's table, their chairs and what stands on it
    const T = this.set1; const top = box([5.6, 0.05, 0.95], [0, UP + 0.77, -12.3], cream, T); top.castShadow = true; put(drape(5.6, 0.76, 26, 0.022), [0, UP + 0.385, -11.81], cream, 0, T); for (const s of [-1, 1]) put(drape(0.95, 0.76, 6, 0.022), [s * 2.8, UP + 0.385, -12.3], cream, s * Math.PI / 2, T); for (let i = 0; i < 4; i++) put(swag(1.4, 0.3), [-2.1 + i * 1.4, UP + 0.79, -11.79], green, 0, T);
    for (const x of [-1.75, 0, 1.75]) {
      box([0.62, 0.09, 0.58], [x, UP + 0.43, -13.12], red, T); box([0.62, 0.95, 0.1], [x, UP + 0.93, -13.43], red, T); for (const s of [-1, 1]) { box([0.06, 0.06, 0.52], [x + s * 0.34, UP + 0.68, -13.12], dark, T); box([0.06, 0.68, 0.06], [x + s * 0.34, UP + 0.34, -12.9], dark, T); box([0.06, 1.42, 0.07], [x + s * 0.32, UP + 0.71, -13.44], dark, T); }
      const bottle = std(0xa9cfe0, 0.15, { transparent: true, opacity: 0.55 }); put(new THREE.CylinderGeometry(0.03, 0.032, 0.19, 12), [x + 0.55, UP + 0.89, -12.2], bottle, 0, T); put(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8), [x + 0.55, UP + 1.0, -12.2], std(0x2b62b8, 0.5), 0, T);
      box([0.26, 0.09, 0.005], [x, UP + 0.84, -11.9], white, T).rotation.x = -0.25; put(new THREE.CylinderGeometry(0.05, 0.06, 0.025, 14), [x - 0.42, UP + 0.81, -12.18], black, 0, T); const stem = put(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 6), [x - 0.42, UP + 0.95, -12.23], black, 0, T); stem.rotation.x = -0.35; put(new THREE.SphereGeometry(0.018, 8, 6), [x - 0.42, UP + 1.09, -12.285], black, 0, T);
    }
    // lectern, flags, palms and speakers
    box([0.72, 1.05, 0.5], [5.1, UP + 0.525, -10.9], wood); box([0.82, 0.05, 0.62], [5.1, UP + 1.1, -10.92], dark).rotation.x = -0.22; box([0.5, 0.6, 0.02], [5.1, UP + 0.58, -10.64], gold); box([0.44, 0.54, 0.02], [5.1, UP + 0.58, -10.63], green); const mic = put(new THREE.CylinderGeometry(0.007, 0.007, 0.36, 6), [5.1, UP + 1.28, -10.72], black); mic.rotation.x = -0.5; put(new THREE.SphereGeometry(0.024, 10, 8), [5.1, UP + 1.44, -10.81], black);
    const flag = (x: number, stripes: number[]) => { put(new THREE.CylinderGeometry(0.02, 0.02, 2.7, 8), [x, UP + 1.35, -14.2], gold); put(new THREE.CylinderGeometry(0.16, 0.2, 0.07, 16), [x, UP + 0.035, -14.2], dark); stripes.forEach((c, i) => put(drape(0.2, 1.5, 2, 0.045), [x + 0.1 + i * 0.17, UP + 1.85, -14.18 + i * 0.01], cloth(c))); };
    flag(-4.9, [0x0b7a3e, 0xeeeeea, 0x0b7a3e]); flag(4.4, [0x11573a, 0xc79a35, 0x11573a]);
    const pot = std(0x8c4a2c, 0.75), leaves = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }); const palms: [number, number, number, number][] = [[-7, UP, -9.9, 1], [7.1, UP, -9.9, 1.05], [-3.5, UP, -9.65, 0.62], [3.5, UP, -9.65, 0.62], [-11.6, 0, 12.6, 1.2], [11.6, 0, 12.6, 1.2], [-2.7, 0, 13.2, 1.1], [2.7, 0, 13.2, 1.1], [-10.6, UP, -10.6, 1.25], [10.7, UP, -10.6, 1.2]];
    palms.forEach(([x, y, z, k], i) => { put(new THREE.CylinderGeometry(0.24 * k, 0.17 * k, 0.42 * k, 16), [x, y + 0.21 * k, z], pot); put(palm(1.7 * k, i * 1.3), [x, y - 0.05, z], leaves); });
    for (const s of [-1, 1]) { box([0.62, 1.15, 0.5], [s * 11.3, UP + 2.2, ZS - 0.5], black).rotation.y = -s * 0.35; box([0.1, 1.7, 0.1], [s * 11.3, UP + 0.85, ZS - 0.5], metal); }
    // two banners on the side walls
    const banner = canvas(256, 640, (c) => { c.fillStyle = '#11573a'; c.fillRect(0, 0, 256, 640); c.strokeStyle = '#d9a92b'; c.lineWidth = 8; c.strokeRect(14, 14, 228, 612); c.fillStyle = '#f3ead2'; c.textAlign = 'center'; c.font = '700 46px "Barlow Condensed", Arial, sans-serif'; ['CONVO', 'CATION'].forEach((t, i) => c.fillText(t, 128, 330 + i * 52)); c.fillStyle = '#d9a92b'; c.beginPath(); c.moveTo(128, 120); c.lineTo(214, 162); c.lineTo(128, 204); c.lineTo(42, 162); c.fill(); c.fillRect(84, 178, 88, 44); c.fillRect(206, 162, 5, 60); });
    for (const s of [-1, 1]) for (const z of [-3.9, 4.7]) { const b = put(new THREE.PlaneGeometry(0.78, 1.95), [s * (W / 2 - 0.34), 4.2, z], new THREE.MeshStandardMaterial({ map: banner, roughness: 0.9 }), -s * Math.PI / 2); b.castShadow = false; }
    // a small table by the door, laid for two
    box([1.0, 0.04, 0.7], [-9.6, 0.74, 10.2], cream); put(drape(1.0, 0.6, 5, 0.02), [-9.6, 0.43, 9.86], cream, Math.PI); put(drape(1.0, 0.6, 5, 0.02), [-9.6, 0.43, 10.54], cream); for (const s of [-1, 1]) { put(drape(0.7, 0.6, 4, 0.02), [-9.6 + s * 0.5, 0.43, 10.2], cream, s * Math.PI / 2); put(new THREE.CylinderGeometry(0.13, 0.09, 0.03, 20), [-9.6 + s * 0.27, 0.775, 10.2], white); put(new THREE.SphereGeometry(0.095, 14, 8).scale(1, 0.45, 1), [-9.6 + s * 0.27, 0.785, 10.2], std(0xc8571f, 0.7)); put(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12), [-9.6 + s * 0.1, 0.82, 10.02], std(s > 0 ? 0xb3202a : 0x2f8f3a, 0.35)); }
    for (const o of [solid, this.set1]) mergeByMaterial(o);

    // ---- seats, and the people in them
    const chair = coveredChair(), all: Seat[] = []; for (let r = 0; r < 14; r++) for (const s of [-1, 1]) for (let k = 0; k < 11; k++) all.push({ x: s * seatX(k), y: 0, z: rowZ(r), yaw: Math.PI });
    const more: Seat[] = [{ x: -10.25, y: 0, z: 10.2, yaw: Math.PI / 2 }, { x: -8.95, y: 0, z: 10.2, yaw: -Math.PI / 2 }, { x: -0.72, y: UP, z: -10.45, yaw: Math.PI }, { x: 0.72, y: UP, z: -10.45, yaw: Math.PI }];
    const chairs = new THREE.InstancedMesh(chair, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), all.length + more.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = v3(0, 1, 0), one = v3(1, 1, 1);
    [...all, ...more].forEach((s, i) => chairs.setMatrixAt(i, M.compose(v3(s.x, s.y, s.z), Q.setFromAxisAngle(up, s.yaw), one))); chairs.receiveShadow = true; chairs.frustumCulled = false; g.add(chairs);
    const taken = all.filter((s) => (s.z < rowZ(3) ? 1 : full) > (Math.abs(Math.sin(s.x * 12.9898 + s.z * 78.233)) * 43758.5) % 1); // the back rows thin out on slower machines
    await this.audience.build(this.physics, taken, (s) => s.z > rowZ(9.5));

    // ---- light: warm on the stage, daylight from the windows, the ceiling on everyone's shoulders
    const light = <T extends THREE.Light>(l: T, p: N3) => { l.position.set(...p); g.add(l); this.lights.push([l, l.intensity]); return l; };
    const key = light(new THREE.SpotLight(0xffe7c2, 330, 30, 0.62, 0.75, 1.7), [-6.5, 7.9, 0.5]); key.target.position.set(0.5, 1.6, -11.6); g.add(key.target); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 3; key.shadow.camera.far = 26; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    const house = light(new THREE.SpotLight(0xfff0da, 175, 24, 1.05, 1, 1.6), [3.5, 8.0, -6.5]); house.target.position.set(0, 0, 3.4); g.add(house.target);
    light(new THREE.PointLight(0xfff1dc, 34, 20, 1.6), [0, 6.6, 7.5]); light(new THREE.HemisphereLight(0xfff0d8, 0x7a5f48, 1), [0, 8, 0]);
    this.screenLight.position.set(0, 4.6, Z0 + 2.4); g.add(this.screenLight);
    this.show('title'); this.doors(false); this.ready = true;
  }

  /** Open or shut the double door at the back. */
  doors(open: boolean) { for (const l of this.door.children) l.rotation.y = open ? l.userData.turn * 1.75 : 0; }
  /** The hall lights: 1 for the ceremony, lower when everybody has gone. */
  dim(k: number) { for (const [l, i] of this.lights) l.intensity = i * k; }

  /** Put something on the big screen. */
  show(what: Screen, lead: 'male' | 'female' = 'male') {
    const c = this.screenCanvas, g = c.getContext('2d')!, W = c.width, H = c.height, font = (px: number, w = 700) => { g.font = `${w} ${px}px "Barlow Condensed", Arial, sans-serif`; };
    const back = (a: string, b: string) => { const k = g.createLinearGradient(0, 0, W, H); k.addColorStop(0, a); k.addColorStop(1, b); g.fillStyle = k; g.fillRect(0, 0, W, H); };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 1;
    const cap = (x: number, y: number, s: number) => { g.fillStyle = '#d9a92b'; g.beginPath(); g.moveTo(x, y - 0.5 * s); g.lineTo(x + s, y); g.lineTo(x, y + 0.5 * s); g.lineTo(x - s, y); g.fill(); g.fillRect(x - 0.52 * s, y + 0.2 * s, 1.04 * s, 0.5 * s); g.fillRect(x + 0.9 * s, y, 0.06 * s, 0.7 * s); };
    const bands = () => { back('#0c3a28', '#17694a'); g.fillStyle = '#d9a92b'; g.fillRect(0, H - 44, W, 8); g.fillStyle = '#5b1526'; g.fillRect(0, H - 36, W, 36); };
    if (what === 'title' || what === 'welcome') { bands(); cap(W / 2, 150, 92); g.fillStyle = '#f7efda'; font(96); g.fillText(what === 'title' ? 'CONVOCATION CEREMONY' : 'WELCOME, NEW STUDENTS', W / 2, 350, W - 100); font(46, 500); g.fillStyle = '#e8c766'; g.fillText(what === 'title' ? 'LASUSTECH, IKORODU' : 'A new session begins', W / 2, 440); }
    if (what === 'name') { bands(); cap(W / 2, 130, 70); g.fillStyle = '#e8c766'; font(44, 500); g.fillText('Congratulations', W / 2, 250); g.fillStyle = '#ffffff'; font(120); g.fillText(lead === 'male' ? 'DARE ADEYEMI' : 'FAVOUR OKAFOR', W / 2, 350, W - 100); font(46, 500); g.fillStyle = '#f7efda'; g.fillText(lead === 'male' ? 'Physics with Electronics' : 'Marketing', W / 2, 450); }
    if (what === 'three') { bands(); cap(W / 2, 96, 56); g.fillStyle = '#e8c766'; font(40, 500); g.fillText('One invention. Three names.', W / 2, 190); g.fillStyle = '#ffffff'; font(98); ['DARE ADEYEMI', 'FAVOUR OKAFOR', 'BRIGHT'].forEach((t, i) => g.fillText(t, W / 2, 290 + i * 106, W - 120)); }
    if (what === 'messages') {
      back('#0b141a', '#0f1d24'); g.fillStyle = '#1f2c34'; g.fillRect(0, 0, W, 104); g.fillStyle = '#5b6b75'; g.beginPath(); g.arc(80, 52, 32, 0, 7); g.fill(); g.textAlign = 'left'; g.fillStyle = '#ffffff'; font(48); g.fillText('Dr. Cole', 136, 40); font(28, 500); g.fillStyle = '#9fb2bd'; g.fillText('to 14 students', 136, 80);
      const msg = (y: number, text: string, t: string) => { font(50, 600); const w = g.measureText(text).width + 170; g.fillStyle = '#233138'; g.beginPath(); g.roundRect(60, y, w, 96, 18); g.fill(); g.fillStyle = '#f2f6f8'; g.fillText(text, 88, y + 48); font(26, 500); g.fillStyle = '#8fa3ad'; g.fillText(t, 60 + w - 92, y + 72); };
      msg(136, 'Come to my office. Alone.', '19:42'); msg(254, 'Do not tell anybody.', '19:43'); msg(372, 'You want to pass, or you don\'t?', '19:51'); msg(490, 'I am only trying to help you.', '20:06');
    }
    if (what === 'paper') {
      back('#20262b', '#12161a'); g.save(); g.translate(W / 2, H / 2); g.rotate(-0.025); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40; g.fillStyle = '#f3efe2'; g.fillRect(-430, -300, 860, 600); g.shadowBlur = 0; g.fillStyle = '#26282a'; font(54); g.fillText('STATEMENT', 0, -236); g.textAlign = 'left'; font(40, 500);
      ['I, Dare Adeyemi, 100 level, admit that the', 'paper found with me during the examination', 'was mine. I sign this of my own free will.'].forEach((t, i) => g.fillText(t, -360, -140 + i * 56, 720)); g.fillRect(-360, 150, 330, 2); g.fillRect(70, 150, 290, 2); font(28, 500); g.fillStyle = '#5c5f62'; g.fillText('Signature', -360, 178); g.fillText('Witness: Dr. Cole', 70, 178);
      g.strokeStyle = '#1c3f9b'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-340, 128); g.bezierCurveTo(-300, 40, -290, 170, -250, 100); g.bezierCurveTo(-230, 60, -215, 160, -180, 112); g.bezierCurveTo(-150, 70, -140, 150, -90, 98); g.stroke(); g.beginPath(); g.moveTo(90, 122); g.bezierCurveTo(130, 60, 150, 160, 190, 90); g.bezierCurveTo(230, 70, 240, 130, 320, 86); g.stroke(); g.restore();
    }
    if (what === 'off') { g.fillStyle = '#050607'; g.fillRect(0, 0, W, H); }
    this.screenLight.color.set(what === 'paper' || what === 'messages' ? 0xcfe0ff : 0x9fd8b8); this.screenLight.intensity = what === 'off' ? 0 : what === 'title' || what === 'name' ? 9 : 16;
    this.screenTex.needsUpdate = true;
  }

  private turn = 0;
  /** Give everything back: the hall is built for one ceremony. */
  dispose() {
    this.group.removeFromParent(); const mats = new Set<THREE.Material>();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); for (const x of [m.material].flat()) mats.add(x); if (o instanceof THREE.InstancedMesh) o.dispose(); } if (o instanceof THREE.Light) o.dispose(); });
    for (const m of mats) { const map = (m as THREE.MeshStandardMaterial).map; if (map instanceof THREE.CanvasTexture) map.dispose(); m.dispose(); }
    this.ready = false;
  }
  update(dt: number) {
    if (!this.group.visible) return;
    this.audience.update(dt); this.turn += dt * 7; const M = new THREE.Matrix4(); for (let i = 0; i < 8; i++) this.fans.setMatrixAt(i, M.makeRotationY(this.turn + i).setPosition((i % 2 ? 1 : -1) * 5.2, HALL.h - 1.7, -5.2 + Math.floor(i / 2) * 4.6)); this.fans.instanceMatrix.needsUpdate = true;
  }
}
