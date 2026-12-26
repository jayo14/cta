import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** What people hold over themselves when it rains: an umbrella, or a hardcover notebook out of the bag. */
export type Shelter = 'umbrella' | 'book';

const RIBS = 8, REACH = 0.52, RISE = 0.21, STICK = 0.76; // metres; the origin is the fist round the handle
/** cloth of each panel in turn: mostly black, some in the school's blue, now and then a big coloured one */
const CLOTHS = [[0x15161a], [0x15161a], [0x1b2b52], [0x5b1622], [0x1d4fa0, 0xe9e9e4], [0x17683a, 0xe9e9e4], [0xc22a2a, 0xe0b21e, 0x1f6fb8, 0x2f8a45]];
const COVERS = [0x1f3f7a, 0x7a1d24, 0x1f5a38, 0x2a2a2e, 0xb98a2a];

const paint = (g: THREE.BufferGeometry, hex: number) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const bare = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color'].includes(k)) o.deleteAttribute(k); return o; };

/** Cloth stretched over eight ribs: it sinks a little between them, so each panel catches the light by itself. */
function canopy(cloth: number[]) {
  const pos: number[] = [], col: number[] = [], RINGS = 4, SPLIT = 4, c = new THREE.Color();
  const at = (ring: number, a: number) => {
    const r = ring / RINGS, rib = Math.abs(Math.cos((a * RIBS) / 2)), between = 1 - rib ** 0.7, out = REACH * r * (1 - 0.055 * between * r);
    return [Math.sin(a) * out, STICK - RISE * r ** 1.9 - 0.022 * between * r, Math.cos(a) * out];
  };
  for (let k = 0; k < RIBS; k++) {
    c.set(cloth[k % cloth.length]);
    for (let s = 0; s < SPLIT; s++) for (let r = 0; r < RINGS; r++) {
      const a0 = ((k + s / SPLIT) / RIBS) * Math.PI * 2, a1 = ((k + (s + 1) / SPLIT) / RIBS) * Math.PI * 2;
      const q = [at(r, a0), at(r + 1, a0), at(r + 1, a1), at(r, a1)];
      for (const i of r === 0 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

const geometries = new Map<string, THREE.BufferGeometry>();
let cloth: THREE.MeshStandardMaterial | undefined;
/** `seed` picks the colours. Everything shares one material; the canopy is the first child, so it can be folded by scaling it. */
export function makeShelter(kind: Shelter, seed: number): THREE.Group {
  cloth ??= new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 });
  const g = new THREE.Group(); g.name = kind;
  const once = (key: string, make: () => THREE.BufferGeometry) => { let x = geometries.get(key); if (!x) geometries.set(key, (x = make())); return x; };
  const add = (geo: THREE.BufferGeometry) => { const m = new THREE.Mesh(geo, cloth); m.castShadow = true; g.add(m); };
  if (kind === 'umbrella') {
    const k = Math.floor(seed * CLOTHS.length) % CLOTHS.length;
    add(once(`canopy${k}`, () => canopy(CLOTHS[k])));
    add(once('stick', () => {
      const rod = new THREE.CylinderGeometry(0.0055, 0.0055, STICK + 0.13, 6); rod.translate(0, (STICK + 0.13) / 2 - 0.08, 0);
      const hook = new THREE.TorusGeometry(0.036, 0.011, 5, 8, Math.PI); hook.rotateZ(Math.PI); hook.translate(0.036, -0.09, 0);
      const grip = new THREE.CylinderGeometry(0.011, 0.011, 0.13, 6); grip.translate(0, -0.03, 0);
      return mergeGeometries([paint(bare(rod), 0xb9bcc0), paint(bare(hook), 0x2b1d14), paint(bare(grip), 0x2b1d14)])!;
    }));
  } else {
    const k = Math.floor(seed * COVERS.length) % COVERS.length;
    add(once(`book${k}`, () => {
      const pages = new THREE.BoxGeometry(0.205, 0.022, 0.285), top = new THREE.BoxGeometry(0.215, 0.004, 0.3), under = top.clone(), spine = new THREE.BoxGeometry(0.004, 0.03, 0.3);
      top.translate(0, 0.013, 0); under.translate(0, -0.013, 0); spine.translate(-0.107, 0, 0);
      return mergeGeometries([paint(bare(pages), 0xe8e4d6), ...[top, under, spine].map((x) => paint(bare(x), COVERS[k]))])!;
    }));
  }
  return g;
}
