import * as THREE from 'three';
import { rng } from '../core/math';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function toTexture(c: HTMLCanvasElement, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Speckle noise over a filled canvas. */
function noise(g: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number, dark = true) {
  const r = rng(seed);
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount * (dark ? 1 : -1);
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function blotches(g: CanvasRenderingContext2D, w: number, h: number, color: string, count: number, size: number, seed: number, alpha = 0.15) {
  const r = rng(seed);
  g.globalAlpha = alpha;
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    g.beginPath();
    g.ellipse(r() * w, r() * h, size * (0.3 + r()), size * (0.3 + r()), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function asphaltTexture() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#3d3b39'; g.fillRect(0, 0, 512, 512);
  blotches(g, 512, 512, '#2a2826', 40, 40, 11, 0.25);
  blotches(g, 512, 512, '#5a554e', 30, 30, 12, 0.15);
  // cracks
  const r = rng(13);
  g.strokeStyle = 'rgba(20,18,16,0.55)'; g.lineWidth = 1.2;
  for (let i = 0; i < 18; i++) {
    let x = r() * 512, y = r() * 512;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); }
    g.stroke();
  }
  noise(g, 512, 512, 28, 14);
  return toTexture(c);
}

/** Road edge mask in U (0..1 across width): dusty sand creeping onto the asphalt edges. */
export function roadTexture() {
  const [c, g] = canvas(256, 512);
  const grd = g.createLinearGradient(0, 0, 256, 0);
  grd.addColorStop(0, '#8a6a4a'); grd.addColorStop(0.08, '#4a4540');
  grd.addColorStop(0.15, '#3c3a38'); grd.addColorStop(0.85, '#3c3a38');
  grd.addColorStop(0.92, '#4a4540'); grd.addColorStop(1, '#8a6a4a');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 512);
  blotches(g, 256, 512, '#272524', 25, 25, 21, 0.3);
  blotches(g, 256, 512, '#6b5a48', 20, 18, 22, 0.15);
  const r = rng(23);
  g.strokeStyle = 'rgba(15,14,13,0.5)'; g.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    let x = 30 + r() * 196, y = r() * 512;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  // potholes
  for (let i = 0; i < 3; i++) {
    g.fillStyle = 'rgba(25,22,20,0.8)';
    g.beginPath(); g.ellipse(50 + r() * 156, r() * 512, 8 + r() * 10, 6 + r() * 8, r() * 3, 0, 7); g.fill();
  }
  noise(g, 256, 512, 24, 24);
  return toTexture(c);
}

/** Laterite soil + patchy grass, the colour of most Lagos campuses. */
export function groundTexture() {
  const [c, g] = canvas(1024, 1024);
  g.fillStyle = '#6f7b3a'; g.fillRect(0, 0, 1024, 1024);
  blotches(g, 1024, 1024, '#9a6a45', 90, 70, 31, 0.35); // laterite
  blotches(g, 1024, 1024, '#4f6a2a', 120, 50, 32, 0.25); // lush grass
  blotches(g, 1024, 1024, '#8f8a55', 80, 40, 33, 0.2); // dry grass
  const r = rng(34);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(60,80,30,0.35)' : 'rgba(140,120,70,0.25)';
    g.fillRect(r() * 1024, r() * 1024, 1 + r() * 2, 2 + r() * 4);
  }
  noise(g, 1024, 1024, 22, 35);
  return toTexture(c);
}

export function concreteTexture(base = '#a39e94') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  blotches(g, 256, 256, '#6d675f', 25, 20, 41, 0.18);
  g.strokeStyle = 'rgba(60,55,50,0.35)'; g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256); // slab joints
  noise(g, 256, 256, 20, 42);
  return toTexture(c);
}

export interface WallStyle { wall: string; trim: string; window: string; frame: string; bars: boolean; dirt: number; louvre: boolean; brick?: boolean; roof?: string; fins?: string; piers?: string }

export const WALL_STYLES: Record<string, WallStyle> = {
  // LASUSTECH academic blocks, from the aerial reference photo (docs/WORLD_DESIGN.md §3)
  brickBlock: { wall: '#9a4a33', trim: '#cfcbc2', window: '#2c3d4c', frame: '#c4c9ce', bars: false, dirt: 0.3, louvre: false, brick: true, roof: '#b8a67c' },
  campusCream: { wall: '#e8d7a8', trim: '#7a5a3a', window: '#2f4f6a', frame: '#f2efe8', bars: false, dirt: 0.35, louvre: true, roof: '#7b4a2c' },
  libraryGrey: { wall: '#b3b5b4', trim: '#e6e6e2', window: '#1f2b36', frame: '#e6e6e2', bars: false, dirt: 0.25, louvre: false, fins: '#2559a8', roof: '#2f62a3' },
  // School of Technology long block (Commons photo): weathered grey concrete, pale-blue piers between bays, louvred windows
  techGrey: { wall: '#a8a59d', trim: '#a7a49c', window: '#2a3540', frame: '#d6d6d0', bars: false, dirt: 0.6, louvre: true, piers: '#8fb5cf', roof: '#3f6fae' },
  campusWhite: { wall: '#efede6', trim: '#2a64ad', window: '#33485a', frame: '#2a64ad', bars: false, dirt: 0.3, louvre: true, roof: '#2f62a3' },
  housePeach: { wall: '#e9b896', trim: '#8c5b3b', window: '#26323c', frame: '#5b3d2b', bars: true, dirt: 0.45, louvre: false },
  houseBlue: { wall: '#a9c6d6', trim: '#3a5566', window: '#22303a', frame: '#e8e8e8', bars: true, dirt: 0.45, louvre: false },
  houseCream: { wall: '#ddd2a6', trim: '#6b5a2a', window: '#263038', frame: '#6b4b2b', bars: true, dirt: 0.5, louvre: false },
  houseBlock: { wall: '#9b9890', trim: '#7d7a73', window: '#1e2428', frame: '#5a5650', bars: false, dirt: 0.25, louvre: false },
  shopYellow: { wall: '#e8c547', trim: '#2a6a9a', window: '#1f2a33', frame: '#555', bars: true, dirt: 0.4, louvre: false },
};

/**
 * One facade module: 4m wide x 3.3m tall (one storey). Tiled along the wall (u = metres/4) and up (v = metres/3.3).
 */
export function wallTexture(style: WallStyle, seed: number) {
  const W = 256, H = 212;
  const [c, g] = canvas(W, H);
  if (style.brick) return toTexture(brickFacade(c, g, style, seed));
  g.fillStyle = style.wall; g.fillRect(0, 0, W, H);
  blotches(g, W, H, '#000', 12, 30, seed, 0.05);
  // floor band (slab edge)
  g.fillStyle = style.trim; g.fillRect(0, 0, W, 10);
  // window
  const wx = 70, wy = 55, ww = 116, wh = 92;
  g.fillStyle = style.frame; g.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
  g.fillStyle = style.window; g.fillRect(wx, wy, ww, wh);
  if (style.louvre) {
    g.strokeStyle = 'rgba(200,220,235,0.55)'; g.lineWidth = 3;
    for (let y = wy + 6; y < wy + wh; y += 9) { g.beginPath(); g.moveTo(wx, y); g.lineTo(wx + ww, y); g.stroke(); }
  } else {
    // glass reflection
    const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
    gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(255,255,255,0.12)');
    g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
    g.fillStyle = style.frame; g.fillRect(wx + ww / 2 - 2, wy, 4, wh);
  }
  if (style.fins) { // vertical sun-shading louvres across the glazing
    g.fillStyle = style.fins;
    for (let x = wx - 2; x < wx + ww; x += 13) { g.fillRect(x, wy - 8, 7, wh + 16); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 7, wy - 8, 3, wh + 16); g.fillStyle = style.fins; }
  }
  if (style.piers) { // full-height pilasters at the edges of every bay
    g.fillStyle = style.piers; g.fillRect(0, 0, 16, H); g.fillRect(W - 16, 0, 16, H);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(16, 0, 4, H);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(W - 16, 0, 3, H);
  }
  if (style.bars) { // burglary-proof bars
    g.strokeStyle = '#2b2b2b'; g.lineWidth = 3;
    for (let x = wx + 10; x < wx + ww; x += 14) { g.beginPath(); g.moveTo(x, wy); g.lineTo(x, wy + wh); g.stroke(); }
    g.beginPath(); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
  }
  // sill + rain streaks
  g.fillStyle = style.trim; g.fillRect(wx - 10, wy + wh + 6, ww + 20, 6);
  const r = rng(seed + 1);
  for (let i = 0; i < 8; i++) {
    const x = wx + r() * ww;
    const grd = g.createLinearGradient(0, wy + wh + 12, 0, H);
    grd.addColorStop(0, `rgba(40,35,25,${0.25 * style.dirt})`); grd.addColorStop(1, 'rgba(40,35,25,0)');
    g.fillStyle = grd; g.fillRect(x, wy + wh + 12, 2 + r() * 4, H);
  }
  // red-earth splash at the bottom (only visible on ground floor because v starts at 0 there)
  const sp = g.createLinearGradient(0, H, 0, H - 40);
  sp.addColorStop(0, `rgba(140,80,45,${style.dirt * 0.5})`); sp.addColorStop(1, 'rgba(140,80,45,0)');
  g.fillStyle = sp; g.fillRect(0, H - 40, W, 40);
  noise(g, W, H, 14, seed + 2);
  return toTexture(c); // flipY: v=0 is the bottom of the storey
}

/**
 * Red face-brick storey with a continuous aluminium ribbon window and an exposed concrete slab band,
 * the dominant LASUSTECH academic-block facade in the aerial photo. Same 4 m × 3.3 m module.
 */
function brickFacade(c: HTMLCanvasElement, g: CanvasRenderingContext2D, style: WallStyle, seed: number) {
  const W = c.width, H = c.height, r = rng(seed);
  // mortar, then stretcher-bond bricks (~0.23 m × 0.075 m → 15 px × 5 px at 64 px/m)
  g.fillStyle = '#9c8a74'; g.fillRect(0, 0, W, H);
  const bw = 15, bh = 5;
  for (let row = 0, y = 0; y < H; row++, y += bh + 1) {
    for (let x = (row % 2) * -bw / 2; x < W; x += bw + 1) {
      const v = r();
      const base = v < 0.15 ? [128, 56, 38] : v < 0.3 ? [168, 84, 56] : [150, 70, 48];
      const j = (r() - 0.5) * 18;
      g.fillStyle = `rgb(${base[0] + j},${base[1] + j * 0.6},${base[2] + j * 0.5})`;
      g.fillRect(x, y, bw, bh);
    }
  }
  // exposed concrete slab band at floor level (top of the module = slab above)
  g.fillStyle = style.trim; g.fillRect(0, 0, W, 16);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 16, W, 2);
  // ribbon window running the full module width (tiles into a continuous band)
  const wy = 62, wh = 82;
  g.fillStyle = style.frame; g.fillRect(0, wy - 5, W, wh + 10);
  g.fillStyle = style.window; g.fillRect(0, wy, W, wh);
  const gr = g.createLinearGradient(0, wy, 0, wy + wh);
  gr.addColorStop(0, 'rgba(210,225,240,0.35)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(120,140,160,0.15)');
  g.fillStyle = gr; g.fillRect(0, wy, W, wh);
  g.fillStyle = style.frame;
  for (let x = 0; x < W; x += 43) g.fillRect(x, wy, 4, wh);          // mullions
  g.fillRect(0, wy + wh * 0.38, W, 3);                                 // transom
  // some panes open (sliding sashes pushed aside) and some curtains drawn
  for (let x = 4; x < W - 40; x += 43) if (r() < 0.35) { g.fillStyle = `rgba(${200 + r() * 40},${170 + r() * 50},${120 + r() * 60},0.55)`; g.fillRect(x, wy + wh * 0.4, 39, wh * 0.6); }
  // concrete sill and rain stains under it
  g.fillStyle = style.trim; g.fillRect(0, wy + wh + 5, W, 7);
  for (let i = 0; i < 10; i++) {
    const x = r() * W;
    const grd = g.createLinearGradient(0, wy + wh + 12, 0, H);
    grd.addColorStop(0, `rgba(30,25,20,${0.3 * style.dirt})`); grd.addColorStop(1, 'rgba(30,25,20,0)');
    g.fillStyle = grd; g.fillRect(x, wy + wh + 12, 2 + r() * 3, H);
  }
  const sp = g.createLinearGradient(0, H, 0, H - 30);
  sp.addColorStop(0, `rgba(120,60,30,${style.dirt * 0.6})`); sp.addColorStop(1, 'rgba(120,60,30,0)');
  g.fillStyle = sp; g.fillRect(0, H - 30, W, 30);
  noise(g, W, H, 12, seed + 2);
  return c;
}

/** Trapezoidal-rib long-span roofing sheet in greyscale (tinted per building); ribs vary along u. */
export function longSpanTexture(seed: number) {
  const [c, g] = canvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const p = (x % 32) / 32;                       // one rib every 1/8 of the tile
    const rib = p < 0.18 ? 1 : p < 0.26 ? 0.55 : p > 0.92 ? 0.7 : 0.82;
    const v = Math.round(150 + rib * 95);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 256);
  }
  blotches(g, 256, 256, '#6a6a6a', 18, 30, seed, 0.12);       // weathering
  g.fillStyle = 'rgba(60,50,40,0.08)'; for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 2); // sheet laps
  noise(g, 256, 256, 10, seed + 1);
  return toTexture(c);
}

export function zincTexture(rusty: number, seed: number) {
  const [c, g] = canvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const s = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 16);
    const v = 120 + s * 70;
    g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
    g.fillRect(x, 0, 1, 256);
  }
  blotches(g, 256, 256, '#7a3e1c', 40 * rusty, 30, seed, 0.45 * rusty);
  blotches(g, 256, 256, '#4a2a18', 20 * rusty, 20, seed + 1, 0.4 * rusty);
  noise(g, 256, 256, 18, seed + 2);
  return toTexture(c);
}

export function signTexture(text: string, bg = '#1d5e33', fg = '#ffffff') {
  const [c, g] = canvas(1024, 160);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 160);
  g.strokeStyle = '#e9e2c9'; g.lineWidth = 8; g.strokeRect(6, 6, 1012, 148);
  g.fillStyle = fg;
  let size = 76;
  g.font = `bold ${size}px "Arial Black", Arial, sans-serif`;
  while (g.measureText(text).width > 960 && size > 20) { size -= 4; g.font = `bold ${size}px "Arial Black", Arial, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 84);
  return toTexture(c, false);
}

/**
 * Night-time window glow for the facade: a 4×4 block of storey modules (repeat 0.25) with a random mix of
 * lit (warm or fluorescent) and dark windows, laid out to match wallTexture's window.
 */
export function windowGlowTexture(seed: number, litShare = 0.55) {
  const W = 256, H = 212, N = 4;
  const [c, g] = canvas(W * N, H * N);
  g.fillStyle = '#000'; g.fillRect(0, 0, W * N, H * N);
  const r = rng(seed);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (r() > litShare) continue;
    const warm = r() < 0.6;
    const b = 0.55 + r() * 0.45;
    g.fillStyle = warm ? `rgba(255,${190 + r() * 40},${120 + r() * 40},${b})` : `rgba(215,235,255,${b})`;
    g.fillRect(i * W + 70, j * H + 55, 116, 92);
  }
  const t = toTexture(c);
  t.repeat.set(1 / N, 1 / N);
  return t;
}

/** Smooth painted render (no slab joints): faint mottling and a darker, rain-stained base. */
export function plasterTexture(base = '#f1efe9', seed = 61) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  blotches(g, 256, 256, '#8a8478', 18, 30, seed, 0.06);
  const grad = g.createLinearGradient(0, 200, 0, 256);
  grad.addColorStop(0, 'rgba(90,80,60,0)'); grad.addColorStop(1, 'rgba(90,80,60,0.18)');
  g.fillStyle = grad; g.fillRect(0, 200, 256, 56);
  noise(g, 256, 256, 10, seed + 1);
  return toTexture(c);
}

/** Laterite: the orange-red dirt of Lagos road shoulders, with tyre-packed darker streaks. */
/**
 * Interlocking concrete pavers (grey with charcoal accents), the forecourt and walkway paving in the
 * campus photos. One tile = 2 m × 2 m; repeat in metres / 2.
 */
export function paverTexture(seed = 83) {
  const S = 256, [c, g] = canvas(S, S), r = rng(seed);
  g.fillStyle = '#6f6a62'; g.fillRect(0, 0, S, S); // joints
  const u = S / 8; // 0.25 m units: bricks are 2u × 1u in herringbone
  const brick = (x: number, y: number, w: number, h: number) => {
    const v = r(), base = v < 0.12 ? [92, 90, 88] : v < 0.2 ? [150, 118, 96] : [168 + r() * 18, 164 + r() * 16, 156 + r() * 14];
    g.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`;
    g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x + 1.5, y + 1.5, w - 3, 2);
  };
  for (let i = -2; i < 10; i++) for (let j = -2; j < 10; j++) {
    const x = (i * 2 + j) * u, y = (j * 2 - i) * u;    // herringbone lattice
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      brick(((x % S) + S) % S + ox - S * 0, ((y % S) + S) % S + oy, 2 * u, u);
      brick(((x % S) + S) % S + ox + 2 * u - u, ((y % S) + S) % S + oy + u, u, 2 * u);
    }
  }
  blotches(g, S, S, '#3a3228', 10, 30, seed + 1, 0.1);
  noise(g, S, S, 10, seed + 2);
  return toTexture(c);
}

export function lateriteTexture() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#b5653a'; g.fillRect(0, 0, 512, 512);
  blotches(g, 512, 512, '#8f4a28', 60, 40, 71, 0.3);
  blotches(g, 512, 512, '#c9824f', 60, 30, 72, 0.25);
  const r = rng(73);
  for (let i = 0; i < 2500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(70,35,18,0.35)' : 'rgba(220,170,120,0.3)'; g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  noise(g, 512, 512, 20, 74);
  return toTexture(c);
}
