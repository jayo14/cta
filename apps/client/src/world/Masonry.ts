import * as THREE from 'three';
import { rng } from '../core/math';
import { canvasTex } from './Site';

export interface Opening { x: number; y: number; w: number; h: number; arch?: boolean }

/**
 * A wall with real holes for its windows and doors, so that the reveals catch the light and throw a shadow.
 * Centred on x, standing on y = 0, its face at z = 0 and `t` thick behind it. `gable`: how much higher the middle of its top is.
 */
export function wallGeometry(w: number, h: number, t: number, openings: Opening[] = [], gable = 0) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); if (gable) s.lineTo(0, h + gable); s.lineTo(-w / 2, h); s.closePath();
  for (const o of openings) {
    const p = new THREE.Path(), a = o.x - o.w / 2, b = o.x + o.w / 2, y0 = Math.max(0.02, o.y), y1 = o.y + o.h - (o.arch ? o.w / 2 : 0);
    p.moveTo(a, y0); p.lineTo(a, y1); if (o.arch) p.absarc(o.x, y1, o.w / 2, Math.PI, 0, true); else p.lineTo(b, y1); p.lineTo(b, y0); p.closePath(); s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -t);
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); // the plaster repeats every 4 m
  return g;
}

export interface PaneStyle { cols: number; rows: number; frame?: string; /** how many panes are pushed open */ open?: number; /** slats, not glass */ louvre?: boolean; seed?: number; /** share of panes with light behind them at night */ lit?: number }
const panes = new Map<string, THREE.MeshStandardMaterial>();
/** A window as one picture: frame, glass that holds some sky, a curtain here and there, and its own light at night. Shared by everything that asks for the same one. */
export function paneMaterial(o: PaneStyle) {
  const key = JSON.stringify(o), had = panes.get(key); if (had) return had;
  const { cols, rows, frame = '#e6e9e7', open = 0, louvre, seed = 1, lit = 1 } = o, S = 48, W = cols * S, H = rows * S;
  const paint = (night: boolean) => canvasTex(W, H, (g) => {
    const r = rng(seed * 97 + 5);
    g.fillStyle = night ? '#000' : '#1e282e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = i * S, y = j * S, sky = r(), cloth = r() < 0.22, on = r() < lit;
      if (night) { g.fillStyle = !on ? '#0a0806' : cloth ? '#b98c55' : '#ffe2b0'; g.fillRect(x, y, S, S); continue; }
      const q = g.createLinearGradient(x, y, x + 20, y + S);
      q.addColorStop(0, `rgba(158,178,188,${0.45 + sky * 0.3})`); q.addColorStop(0.55, `rgba(88,106,116,${0.3 + sky * 0.3})`); q.addColorStop(1, 'rgba(24,32,38,0.2)');
      g.fillStyle = q; g.fillRect(x, y, S, S);
      if (cloth) { g.fillStyle = `rgba(${150 + r() * 60},${130 + r() * 50},${100 + r() * 60},0.55)`; g.fillRect(x, y, S * (0.4 + r() * 0.6), S); }
    }
    if (louvre) for (let y = 3; y < H; y += 8) { g.fillStyle = night ? 'rgba(0,0,0,0.55)' : 'rgba(196,208,212,0.55)'; g.fillRect(0, y, W, 3); }
    g.fillStyle = night ? '#000' : frame;
    for (let i = 0; i <= cols; i++) g.fillRect(Math.min(W - 5, Math.max(0, i * S - 2)), 0, 5, H);
    for (let j = 0; j <= rows; j++) g.fillRect(0, Math.min(H - 5, Math.max(0, j * S - 2)), W, 5);
    for (let k = 0; k < open; k++) { // top-hung panes pushed out: a paler tilted sheet with its shadow under it
      const i = Math.floor(r() * cols), j = Math.floor(r() * rows), x = i * S, y = j * S; if (night) continue;
      g.fillStyle = 'rgba(10,14,17,0.8)'; g.fillRect(x + 4, y + 4, S - 7, S - 7);
      g.fillStyle = 'rgba(176,196,202,0.8)'; g.beginPath(); g.moveTo(x + 4, y + 4); g.lineTo(x + S - 3, y + 4); g.lineTo(x + S + 1, y + S * 0.62); g.lineTo(x + 8, y + S * 0.62); g.fill();
      g.strokeStyle = frame; g.lineWidth = 3; g.stroke();
    }
  });
  const m = new THREE.MeshStandardMaterial({ map: paint(false), emissiveMap: paint(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.22, metalness: 0.2 });
  m.userData.nightGlow = 0.75; panes.set(key, m); return m;
}

const bricks = new Map<string, THREE.MeshStandardMaterial>();
/** Brickwork in stretcher bond with weathered patches, 4 m to a repeat: bricks of 23 by 7.5 cm. `mortar` nearly the colour of the brick makes it painted or tiled. */
export function brickwork(colour = '#96462f', mortar = '#8f7a66', seed = 1, grime = 0.5) {
  const key = `${colour}${mortar}${seed}${grime}`, had = bricks.get(key); if (had) return had; const [R, G, B] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  const map = canvasTex(1024, 1024, (g) => {
    const r = rng(seed * 31 + 3), bw = 1024 / 17, bh = 1024 / 50; g.fillStyle = mortar; g.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 50; j++) for (let i = -1; i < 17; i++) { const v = r(), k = v < 0.12 ? 0.8 : v > 0.9 ? 1.14 : 0.94 + r() * 0.12; g.fillStyle = `rgb(${R * k},${G * k * (0.97 + r() * 0.06)},${B * k})`; g.fillRect((i + (j % 2) / 2) * bw + 1.5, j * bh + 1.5, bw - 3, bh - 3); if (i === -1) g.fillRect((i + 17 + (j % 2) / 2) * bw + 1.5, j * bh + 1.5, bw - 3, bh - 3); }
    for (let i = 0; i < 34; i++) { const x = r() * 1024, y = r() * 1024, k = 50 + r() * 190, dark = r() < 0.6; for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, k); q.addColorStop(0, dark ? `rgba(46,26,20,${0.16 * grime})` : `rgba(226,196,170,${0.12 * grime})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x + dx - k, y + dy - k, k * 2, k * 2); } }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9 }); bricks.set(key, m); return m;
}

/** Bare concrete that rain has run down for years: for parapets, bands and flat roofs. u in units of 4 m, v from bottom to top. */
export function stainedConcrete(colour: string, seed: number, grime = 0.5) {
  const t = canvasTex(256, 128, (g) => {
    const r = rng(seed); g.fillStyle = colour; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 60; i++) { const x = r() * 256, y = r() * 128, k = 6 + r() * 34, q = g.createRadialGradient(x, y, 0, x, y, k), c = r() < 0.5 ? '40,42,40' : '235,235,228'; q.addColorStop(0, `rgba(${c},${0.1 * grime})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; for (const dx of [-256, 0, 256]) { g.save(); g.translate(dx, 0); g.fillRect(x - k, y - k, k * 2, k * 2); g.restore(); } }
    for (let i = 0; i < 46; i++) { const x = r() * 252, l = 30 + r() * 98, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(38,38,34,${(0.12 + r() * 0.3) * grime})`); q.addColorStop(1, 'rgba(38,38,34,0)'); g.fillStyle = q; g.fillRect(x, 0, 1.5 + r() * 6, l); }
    const q = g.createLinearGradient(0, 0, 0, 14); q.addColorStop(0, `rgba(30,32,28,${0.55 * grime})`); q.addColorStop(1, 'rgba(30,32,28,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 14);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** A box whose texture runs in metres along its length (4 m to a repeat) and once up its height. */
export function band(len: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(len, h, d), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4); uv.setX(i, uv.getX(i) * (f < 2 ? d : len) / 4); if (f === 2 || f === 3) uv.setY(i, uv.getY(i) * d / 4); }
  return g;
}

/** Long-span roofing sheet: ribs every 25 cm; u in metres along the eave. */
export function roofSheet(colour: string, seed = 1) {
  const base = new THREE.Color(colour), css = (k: number) => `#${base.clone().multiplyScalar(k).getHexString()}`;
  const t = canvasTex(256, 256, (g) => {
    const r = rng(seed); g.fillStyle = css(1); g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,50,40' : '235,240,242'},${0.03 + r() * 0.05})`; g.fillRect(r() * 256, 0, 6 + r() * 30, 256); }
    for (let x = 0; x < 256; x += 16) { g.fillStyle = css(0.72); g.fillRect(x, 0, 3, 256); g.fillStyle = css(1.16); g.fillRect(x + 3, 0, 2, 256); }
    g.fillStyle = css(0.8); g.fillRect(0, 0, 256, 2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 4, 1 / 6);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide });
}

/** Four-cornered sheets of roofing. Each is given eave first: two points along the eave, then the two above them. */
export function sheets(quads: [THREE.Vector3Tuple, THREE.Vector3Tuple, THREE.Vector3Tuple, THREE.Vector3Tuple][]) {
  const pos: number[] = [], uv: number[] = [], v = quads.flat().length ? new THREE.Vector3() : new THREE.Vector3();
  for (const [a, b, c, d] of quads) {
    const e = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = e.length() || 1; e.divideScalar(len);
    const up = new THREE.Vector3(...d).sub(new THREE.Vector3(...a)); up.addScaledVector(e, -up.dot(e)).normalize();
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); v.set(p[0] - a[0], p[1] - a[1], p[2] - a[2]); uv.push(v.dot(e), v.dot(up)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
