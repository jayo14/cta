import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadGLTF } from '../core/Assets';
import type { VehicleMesh } from './VehicleModels';
import { makePlates, plateSpots, type PlateSpot } from './Plates';

/**
 * The campus shuttle: a TVS King keke in the student union's blue and grey, built by Luigi from measured photos
 * (.claude/skills/luigi/cars/keke-tvs-king). Nodes: `body`, `bar` (handlebar), `fork` (mudguard and strut), `wheel`.
 * All its plain parts share one vertex-coloured material and every keke shares the geometry, so one costs a handful of draws.
 */
export const KEKE_FILE = 'assets/vehicles/keke.glb', KEKE_FAR = 'assets/vehicles/keke_far.glb';
/** metres from the camera at which the light copy takes over */
const FAR = 24;
export const UNION_BLUE = 0x1c5a96; // the campus blue, as on West Gate 1
const LIT: Record<string, string> = { paint: 'paint', glass: 'glass', clear: 'glass', lens: 'glass', bowl: 'bowl', tail: 'tail', num: 'num', sug: 'sug' };
type Parts = Partial<Record<'paint' | 'plain' | 'glass' | 'bowl' | 'tail' | 'num' | 'sug', THREE.BufferGeometry>>;
/** Steering column in the game's frame: a point on it and its direction, from build.py. */
export const COLUMN = { at: new THREE.Vector3(0, 0.486, 0.765), axis: new THREE.Vector3(0, 0.58, -0.175).normalize() };
type Model = { body: Parts; bar: Parts; fork: Parts; wheel: Parts; plates: PlateSpot[] };
let src: Model | null = null, light: Model | null = null;

export function registerKeke(scene: THREE.Object3D, far = false) {
  scene.updateMatrixWorld(true);
  let plates: PlateSpot[] = [];
  const node = (name: string): Parts => {
    const sets: Record<string, THREE.BufferGeometry[]> = {};
    scene.getObjectByName(name)?.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial, kind = LIT[mat.name] ?? 'plain', g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal' && !(a === 'uv' && (kind === 'num' || kind === 'sug'))) g.deleteAttribute(a);
      if (kind === 'plain' || kind === 'paint') { // paint is white here: it takes its blue from the material, and dents scrape it
        const c = new Float32Array(g.attributes.position.count * 3).fill(1); if (kind === 'plain') for (let i = 0; i < c.length; i += 3) mat.color.toArray(c, i);
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      }
      if (mat.name === 'plate') plates = plateSpots(m.geometry);
      (sets[kind] ??= []).push(g);
    });
    return Object.fromEntries(Object.entries(sets).map(([k, g]) => [k, mergeGeometries(g)]));
  };
  const body = node('body'), bar = node('bar'), fork = node('fork'), wheel = node('wheel');
  if (body.paint && wheel.plain) { const m = { body, bar, fork, wheel, plates }; if (far) light = m; else src = m; }
}

export async function loadKeke() {
  await Promise.all([KEKE_FILE, KEKE_FAR].map(async (f) => { const g = await loadGLTF(`${import.meta.env?.BASE_URL ?? '/'}${f}`); if (g) registerKeke(g.scene, f === KEKE_FAR); }));
}

/** Fleet numbers on the round stickers: a sheet of 32, shared by every keke. */
const COLS = 8, ROWS = 4, CELL = 128, SHEET_H = 704;
export const FLEET = [106, 23, 72, 112, 8, 41, 87, 130, 15, 64, 99, 121, 34, 56, 3, 78, 117, 29, 90, 49, 11, 68, 103, 37, 82, 126, 19, 60, 95, 45, 114, 26];
let stickers: THREE.MeshStandardMaterial | null = null;
function stickerMaterial() {
  if (stickers || typeof document === 'undefined') return stickers;
  const c = document.createElement('canvas'); c.width = COLS * CELL; c.height = SHEET_H;
  const g = c.getContext('2d'); if (!g) return null;
  g.fillStyle = '#f1f0ea'; g.fillRect(0, 0, c.width, ROWS * CELL); g.textAlign = 'center'; g.textBaseline = 'middle';
  FLEET.forEach((n, i) => {
    const x = (i % COLS + 0.5) * CELL, y = (Math.floor(i / COLS) + 0.5) * CELL;
    g.strokeStyle = g.fillStyle = '#16356f'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, CELL / 2 - 8, 0, 7); g.stroke();
    g.font = `700 ${n > 99 ? 58 : 70}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.fillText(String(n), x, y + 4);
  });
  g.fillStyle = '#f1f0ea'; g.font = '700 200px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; g.setTransform(480 / g.measureText('SUG').width, 0, 0, 1, 256, ROWS * CELL + 100); g.fillText('SUG', 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return stickers = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
/** Numbers and lettering of keke `n`, cut from the sheet. */
export function stickerGeometry(num: THREE.BufferGeometry, sug: THREE.BufferGeometry | undefined, n: number) {
  const k = ((n % FLEET.length) + FLEET.length) % FLEET.length, a = num.clone(), u = a.attributes.uv;
  for (let i = 0; i < u.count; i++) u.setXY(i, (k % COLS + u.getX(i)) / COLS, (Math.floor(k / COLS) + u.getY(i)) * CELL / SHEET_H);
  if (!sug) return a;
  const b = sug.clone(), w = b.attributes.uv; for (let i = 0; i < w.count; i++) w.setXY(i, w.getX(i) / 2, (ROWS * CELL + w.getY(i) * 176) / SHEET_H);
  return mergeGeometries([a, b])!;
}

let shared: { paint: THREE.Material; plain: THREE.Material; glass: THREE.Material } | null = null;
/** A keke from its file, or null until that is loaded. `n` picks its fleet number and plate. */
export function makeTvsKing(n: number): VehicleMesh | null {
  if (!src) return null;
  const mats = shared ??= {
    paint: new THREE.MeshPhysicalMaterial({ color: UNION_BLUE, vertexColors: true, roughness: 0.5, metalness: 0.05, specularIntensity: 0.7, clearcoat: 0.4, clearcoatRoughness: 0.28 }),
    plain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.03 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x5a6a6c, roughness: 0.06, transparent: true, opacity: 0.2, depthWrite: false }),
  };
  const lamp = (c: number, rough: number, glow = c) => new THREE.MeshStandardMaterial({ color: c, emissive: glow, emissiveIntensity: 0.2, roughness: rough, metalness: 0.2 });
  const bowl = lamp(0xd3dae0, 0.28, 0xfff4d6), tail = lamp(0xc1121f, 0.2), headlights: THREE.Mesh[] = [], taillights: THREE.Mesh[] = [];
  bowl.metalness = 0.5; bowl.userData.off = 0.02; // a reflector by day: any glow would wash its rings out
  const one = (p: Parts) => {
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry | undefined, m: THREE.Material, cast = true) => { if (!geo) return; const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = true; o.userData.noMerge = true; g.add(o); return o; };
    add(p.paint, mats.paint); add(p.plain, mats.plain); add(p.glass, mats.glass, false);
    const h = add(p.bowl, bowl, false), t = add(p.tail, tail, false); if (h) headlights.push(h); if (t) taillights.push(t);
    return g;
  };
  const build = (k: 'body' | 'bar' | 'fork' | 'wheel') => {
    if (!light) return one(src![k]);
    const l = new THREE.LOD(); l.addLevel(one(src![k]), 0); l.addLevel(one(light[k]), FAR, 0.08); return l;
  };
  const body = new THREE.Group(), m = stickerMaterial();
  body.add(build('body'));
  if (m && src.body.num) { const o = new THREE.Mesh(stickerGeometry(src.body.num, src.body.sug, n), m); o.receiveShadow = true; o.userData.noMerge = true; body.add(o); }
  const plate = makePlates(src.plates, n); if (plate) { plate.userData.noMerge = true; body.add(plate); }
  // front wheel, rear left, rear right; the dished side of the rim faces outward
  const wheels = [1, 1, -1].map((s) => { const w = new THREE.Group(), f = build('wheel'); if (s < 0) f.rotation.y = Math.PI; w.add(f); return w; });
  const bar = new THREE.Group(), held = build('bar'); held.position.copy(COLUMN.at).negate(); bar.add(held); bar.position.copy(COLUMN.at);
  return { body, wheels, fork: build('fork'), bar, headlights, taillights };
}
