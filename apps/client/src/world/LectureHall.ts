import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { skinTone } from '../actors/NPC';
import type { Physics } from '../physics/Physics';
import { mergeByMaterial } from '../render/Batching';

/** Hall size (m). The board is on the -z wall; the rows climb towards +z. */
export const HALL = { w: 14, d: 16, h: 5.4, rows: 6, first: -2.6, pitch: 1.65, rise: 0.26 };
export const rowZ = (r: number) => HALL.first + r * HALL.pitch;
export const rowY = (r: number) => r * HALL.rise;
/** Where the player sits: row, and metres across. The neighbour is on their right (+x, facing the board). */
export const SEAT = { row: 2, x: -1.75, neighbour: -0.95 };
/** Bench seat height, and how far below it a sitting figure's origin goes. */
const BENCH = 0.46;

const FEMALE = ['woman_Casual', 'woman_Punk', 'woman_Adventurer'], MALE = ['man_Casual', 'man_Casual2', 'man_Punk'];
const SHIRTS = [0x2a9d8f, 0xe76f51, 0x3d5a80, 0xd9a420, 0x8d2b2b, 0xf1efe8, 0x4a3b6b, 0x2f6b3a, 0x1f7fa8, 0xc05c7e];
/** row, x of everyone else in the class; the first is the neighbour */
const CLASS: [number, number][] = [[2, -0.95], [0, -4.6], [0, -2.2], [0, 2.1], [0, 4.3], [1, -3.6], [1, -1.3], [1, 1.6], [1, 3.4], [2, -4.4], [2, 2.6], [3, -2.9], [3, 1.4], [3, 4.6]];

/**
 * The inside of the Lecture Theatre: stepped benches, a board, tall windows and a class of students.
 * Built once, far below the building it belongs to, and shown only while a class or an exam is on.
 */
export class LectureHall {
  group = new THREE.Group();
  students: Humanoid[] = [];
  ready = false;
  private boardCanvas = document.createElement('canvas');
  private boardTex!: THREE.CanvasTexture;
  private screens!: THREE.InstancedMesh;
  private cases!: THREE.InstancedMesh;

  constructor(private physics: Physics, readonly origin: THREE.Vector3) { this.group.position.copy(origin); this.group.visible = false; }

  at(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).add(this.origin); }

  async build(scene: THREE.Scene) {
    if (this.ready) return;
    const { w: W, d: D, h: H } = HALL, g = this.group, solid = new THREE.Group(); scene.add(g); g.add(solid);
    const std = (color: number, roughness = 0.85, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
    const box = (s: [number, number, number], p: [number, number, number], m: THREE.Material, shadow = true) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(...s), m); b.position.set(...p); b.castShadow = shadow; b.receiveShadow = true; solid.add(b); return b;
    };
    const wall = std(0xe9dfc8, 0.93), dado = std(0x3f6f5a, 0.55), floor = std(0xa79a86, 0.45), riser = std(0x8f8474, 0.8), wood = std(0x8a5f38, 0.55), dark = std(0x5b3d24, 0.65), frame = std(0xf2f0ea, 0.5), metal = std(0x7d8288, 0.45, { metalness: 0.6 });
    // shell; the wall above the dado stands back a little, as painted plaster does
    box([W + 0.6, 0.2, D + 0.6], [0, -0.1, 0], floor); box([W + 0.6, 0.2, D + 0.6], [0, H + 0.1, 0], std(0xefece4, 0.95));
    for (const s of [-1, 1]) { box([0.3, H, D], [s * (W / 2 + 0.15), H / 2, 0], wall); box([0.03, 1.5, D], [s * (W / 2 - 0.012), 0.75 + 0.5, 0], dado); }
    for (const s of [-1, 1]) { box([W, H, 0.3], [0, H / 2, s * (D / 2 + 0.15)], wall); box([W, 1.1, 0.03], [0, 0.55, s * (D / 2 - 0.012)], dado); }
    // platform, table and lectern
    box([W * 0.72, 0.22, 2.5], [0, 0.11, -D / 2 + 1.25], dark); box([1.9, 0.06, 0.75], [2.9, 1.0, -5.9], wood); for (const x of [2.05, 3.75]) box([0.06, 0.78, 0.7], [x, 0.61, -5.9], dark);
    box([0.6, 1.05, 0.45], [-3.1, 0.74, -5.9], wood); box([0.72, 0.05, 0.56], [-3.1, 1.3, -5.87], dark).rotation.x = 0.25;
    // the board
    this.boardCanvas.width = 1024; this.boardCanvas.height = 384; this.boardTex = new THREE.CanvasTexture(this.boardCanvas); this.boardTex.colorSpace = THREE.SRGBColorSpace; this.boardTex.anisotropy = 4;
    box([6.7, 2.55, 0.06], [0, 2.45, -D / 2 + 0.04], frame);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 2.4375), new THREE.MeshStandardMaterial({ map: this.boardTex, roughness: 0.7 })); board.position.set(0, 2.45, -D / 2 + 0.08); board.receiveShadow = true; g.add(board);
    box([6.5, 0.05, 0.12], [0, 1.2, -D / 2 + 0.12], metal);
    // tiers and benches, with an aisle up the middle
    for (let r = 0; r < HALL.rows; r++) {
      const z = rowZ(r), y = rowY(r), deep = D / 2 - (z - HALL.pitch / 2 - 0.35);
      if (r) box([W, HALL.rise, deep], [0, y - HALL.rise / 2, D / 2 - deep / 2], r % 2 ? riser : floor);
      for (const s of [-1, 1]) {
        const x = s * 3.35, len = 5.0;
        box([len, 0.05, 0.44], [x, y + BENCH - 0.025, z + 0.12], wood); box([len, 0.3, 0.035], [x, y + 0.78, z + 0.47], wood); // room for elbows
        box([len, 0.045, 0.42], [x, y + 0.77, z - 0.52], wood); box([len, 0.4, 0.03], [x, y + 0.52, z - 0.7], dark);
        for (const k of [-1, 0, 1]) { box([0.05, 0.75, 0.4], [x + k * (len / 2 - 0.1), y + 0.375, z - 0.52], dark); box([0.05, BENCH, 0.3], [x + k * (len / 2 - 0.1), y + BENCH / 2, z + 0.05], dark); }
      }
    }
    // tall windows with louvres: bright panes, real light from the left
    const pane = new THREE.MeshBasicMaterial({ color: 0xc4d6ea, toneMapped: false });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = -4.9 + i * 3.5, x = s * (W / 2 - 0.02), p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.2), pane); p.position.set(x, 3.45, z); p.rotation.y = -s * Math.PI / 2; solid.add(p);
      for (const [h2, d2, y, dz] of [[0.09, 1.9, 4.6, 0], [0.09, 1.9, 2.3, 0], [2.3, 0.09, 3.45, -0.9], [2.3, 0.09, 3.45, 0.9], [2.3, 0.05, 3.45, 0]]) box([0.12, h2, d2], [x - s * 0.04, y, z + dz], frame, false);
      for (let k = 0; k < 11; k++) box([0.1, 0.012, 1.7], [x - s * 0.07, 2.45 + k * 0.2, z], metal, false).rotation.z = s * 0.6;
    }
    // notices, clock, fans, tubes
    const paper = std(0xf7f3e6, 0.9); for (const [x, y, w, h] of [[-5.4, 2.4, 0.5, 0.7], [-4.7, 2.2, 0.4, 0.55], [5.2, 2.3, 0.6, 0.45]]) box([w, h, 0.01], [x, y, -D / 2 + 0.02], paper, false);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 24).rotateX(Math.PI / 2), frame); clock.position.set(4.6, 3.6, -D / 2 + 0.03); solid.add(clock);
    const tube = std(0xffffff, 0.5, { emissive: 0xf5fbff, emissiveIntensity: 0.8 });
    for (const z of [-4.5, 0, 4.5]) for (const x of [-3.6, 3.6]) { box([0.09, 0.05, 1.5], [x, H - 0.06, z], tube, false); box([0.03, 0.7, 0.03], [x * 0.35, H - 0.35, z], frame, false); for (let k = 0; k < 3; k++) { const b = box([0.75, 0.012, 0.14], [x * 0.35, H - 0.72, z], frame, false); b.rotation.y = (k * Math.PI * 2) / 3 + x; b.translateX(0.45); } }
    mergeByMaterial(solid);
    // the exam's computers: one per seat, put away for ordinary classes
    const seats: [number, number][] = []; for (let r = 0; r < HALL.rows; r++) for (const s of [-1, 1]) for (let k = 0; k < 6; k++) seats.push([r, s * (0.95 + k * 0.8 + 0)]);
    const caseGeo = new THREE.BoxGeometry(0.46, 0.3, 0.035), scrGeo = new THREE.PlaneGeometry(0.42, 0.26);
    this.cases = new THREE.InstancedMesh(caseGeo, std(0x1d2024, 0.5), seats.length); this.screens = new THREE.InstancedMesh(scrGeo, new THREE.MeshBasicMaterial({ map: portalTex(), color: 0xd4d8d6, toneMapped: false }), seats.length);
    const M = new THREE.Matrix4(), tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.16), one = new THREE.Vector3(1, 1, 1);
    seats.forEach(([r, x], i) => {
      const p = new THREE.Vector3(x, rowY(r) + 0.97, rowZ(r) - 0.56);
      this.cases.setMatrixAt(i, M.compose(p, tilt, one)); this.screens.setMatrixAt(i, M.compose(p.clone().add(new THREE.Vector3(0, 0.004, 0.02)), tilt, one));
    });
    this.cases.castShadow = true; this.cases.frustumCulled = this.screens.frustumCulled = false; g.add(this.cases, this.screens);
    // light: windows on the left, bounce for the faces, the tubes overhead
    const day = new THREE.SpotLight(0xfff0d6, 78, 26, 1.05, 0.9, 1.5); day.position.set(-W / 2 + 0.4, 4.8, 1); day.target.position.set(2.5, 0.8, -2); g.add(day, day.target);
    const front = new THREE.PointLight(0xf4f8ff, 9, 13, 1.5); front.position.set(0.5, H - 0.7, -4.6); g.add(front);
    const back = new THREE.PointLight(0xf4f8ff, 10, 14, 1.5); back.position.set(0.5, H - 0.5, 3); g.add(back);
    g.add(new THREE.HemisphereLight(0xfff4e0, 0xb8a588, 0.62));

    await Promise.all(CLASS.map(async ([r, x], i) => {
      const f = i % 2 === 0, h = new Humanoid(this.physics), m = f ? FEMALE : MALE;
      if (!(await h.init(`/assets/characters/npc/${m[i % m.length]}.glb`, f ? 1.62 + (i % 3) * 0.03 : 1.7 + (i % 4) * 0.03, new THREE.Color(SHIRTS[i % SHIRTS.length]), skinTone(), true))) return;
      this.sit(h, r, x); h.mixer.setTime(i * 0.37); g.add(h.root); this.students.push(h);
    }));
    this.ready = true;
  }

  /** Seat a figure in the hall's own space, facing the board. */
  sit(h: Humanoid, row: number, x: number) {
    h.root.position.set(x, rowY(row), rowZ(row) - 0.04); h.yaw = Math.PI; h.root.rotation.set(0, Math.PI, 0); h.play('Sitting_Idle_Loop', 0);
  }

  /** Write on the board: a heading and up to four lines. */
  write(head: string, lines: string[]) {
    const c = this.boardCanvas, g = c.getContext('2d')!;
    g.fillStyle = '#1f3d33'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(230,240,232,${0.015 + (i % 5) * 0.006})`; g.beginPath(); g.ellipse((i * 211) % 1024, (i * 97) % 384, 120, 22, (i % 7) * 0.2 - 0.5, 0, 7); g.fill(); }
    g.fillStyle = '#d2d0c2'; g.textBaseline = 'top'; g.font = '700 50px "Barlow Condensed", Arial, sans-serif'; g.fillText(head, 40, 26, 940);
    g.fillRect(40, 86, Math.min(940, g.measureText(head).width), 3);
    g.font = '500 40px "Barlow Condensed", Arial, sans-serif'; g.fillStyle = '#c3c7b8'; lines.slice(-4).forEach((l, i) => g.fillText('• ' + l, 40, 112 + i * 62, 940));
    this.boardTex.needsUpdate = true;
  }

  computers(on: boolean) { this.cases.visible = this.screens.visible = on; }
  show(on: boolean) { this.group.visible = on; }
  update(dt: number) { if (this.group.visible) for (const h of this.students) h.update(dt); }
}

/** What the exam computers show from a distance. */
function portalTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d')!;
  g.fillStyle = '#eef2f0'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#1d5b3a'; g.fillRect(0, 0, 256, 26); g.fillStyle = '#f2c200'; g.fillRect(0, 26, 256, 4);
  g.fillStyle = '#39444a'; g.fillRect(18, 44, 200, 8); g.fillRect(18, 58, 140, 8);
  for (let i = 0; i < 4; i++) { g.fillStyle = i === 1 ? '#2f8f5b' : '#c9d2ce'; g.fillRect(18, 80 + i * 18, 12, 12); g.fillStyle = '#7b868b'; g.fillRect(38, 83 + i * 18, 70 + ((i * 37) % 60), 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
