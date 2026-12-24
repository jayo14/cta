import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Made-up number plates, 128 to a sheet, so any number of cars share one texture. */
const COLS = 8, ROWS = 16, W = 192, H = 62;
export const PLATES = COLS * ROWS;
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

/** Plate n reads CTA-<three figures><two letters>: the campus's own series, never a real registration. */
export function plateText(n: number) {
  const k = ((n % PLATES) + PLATES) % PLATES, a = (k * 7919 + 101) % 900;
  return `CTA-${100 + a}${LETTERS[(k * 5) % 23]}${LETTERS[(k * 11 + 3) % 23]}`;
}

let mat: THREE.MeshStandardMaterial | null = null;
function material() {
  if (mat || typeof document === 'undefined') return mat;
  const c = document.createElement('canvas'); c.width = COLS * W; c.height = ROWS * H;
  const g = c.getContext('2d'); if (!g) return null;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 0; n < PLATES; n++) {
    const x = (n % COLS) * W, y = Math.floor(n / COLS) * H;
    g.fillStyle = '#e9e8e0'; g.fillRect(x, y, W, H);
    g.strokeStyle = '#1b2f6e'; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, W - 6, H - 6);
    g.fillStyle = '#1b2f6e';
    g.font = '600 11px "Barlow Condensed", Arial, sans-serif'; g.fillText('LASUSTECH', x + W / 2, y + 12);
    g.font = '700 38px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; g.fillText(plateText(n), x + W / 2, y + 38, W - 18);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return mat;
}

/** Where a car wears its plates, from the blank plates in its model: [front, rear], each centre and size, facing ±z. */
export interface PlateSpot { x: number; y: number; z: number; w: number; h: number; face: 1 | -1 }
export function plateSpots(blank: THREE.BufferGeometry): PlateSpot[] {
  const p = blank.attributes.position, out: PlateSpot[] = [];
  for (const face of [1, -1] as const) {
    const b = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.z * face > 0) b.expandByPoint(v); }
    if (b.isEmpty()) continue;
    out.push({ x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (face > 0 ? b.max.z : b.min.z) + face * 0.003, w: b.max.x - b.min.x - 0.008, h: b.max.y - b.min.y - 0.008, face });
  }
  return out;
}

/** Both plates of car `n` as one geometry in the car's space. */
export function plateGeometry(spots: PlateSpot[], n: number) {
  const k = ((n % PLATES) + PLATES) % PLATES, u = k % COLS, v = Math.floor(k / COLS);
  return mergeGeometries(spots.map((s) => {
    const g = new THREE.PlaneGeometry(s.w, s.h); if (s.face < 0) g.rotateY(Math.PI);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i)) / COLS, 1 - (v + 1 - uv.getY(i)) / ROWS);
    return g.translate(s.x, s.y, s.z);
  }))!;
}

/** The plates of one car, or null where there is nothing to draw with (tests) or on. */
export function makePlates(spots: PlateSpot[], n: number) {
  const m = material(); if (!m || !spots.length) return null;
  const o = new THREE.Mesh(plateGeometry(spots, n), m); o.receiveShadow = true; return o;
}

/** The plates of many standing cars in one draw, numbered by `ids`. Call `remove(i)` when copy i drives off. */
export function parkedPlates(spots: PlateSpot[], poses: THREE.Matrix4[], ids = poses.map((_, i) => i)) {
  const m = material(); if (!m || !spots.length || !poses.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(poses.map((t, i) => plateGeometry(spots, ids[i]).applyMatrix4(t)))!, m), per = spots.length * 4;
  mesh.receiveShadow = true;
  const remove = (i: number) => { const p = mesh.geometry.attributes.position; for (let k = i * per; k < (i + 1) * per; k++) p.setXYZ(k, 0, -50, 0); p.needsUpdate = true; };
  return { mesh, remove };
}
