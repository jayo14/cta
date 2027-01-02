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

export interface WallStyle { wall: string; trim: string; window: string; frame: string; bars: boolean; dirt: number; louvre: boolean; brick?: boolean; /** brick without windows */ blank?: boolean; /** brick: windows from end to end */ ribbon?: boolean; /** brick: the grille of a staircase */ slit?: boolean; roof?: string; /** a wide and a narrow window in every bay */ pair?: boolean; /** walls of pierced concrete blocks with a slit of windows under them */ screen?: boolean }

export const WALL_STYLES: Record<string, WallStyle> = {
  // LASUSTECH academic blocks, from the aerial reference photo (docs/WORLD_DESIGN.md §3)
  brickBlock: { wall: '#8a4f3b', trim: '#d2c3a4', window: '#2c3d4c', frame: '#c4c9ce', bars: false, dirt: 0.3, louvre: false, brick: true, roof: '#b8a67c' },
  campusCream: { wall: '#e8d7a8', trim: '#7a5a3a', window: '#2f4f6a', frame: '#f2efe8', bars: false, dirt: 0.35, louvre: true, roof: '#7b4a2c' },
  // Library Complex (drone video and Commons photo): pale grey render, the upper floors behind pierced screen blocks
  libraryGrey: { wall: '#bfc3c0', trim: '#d5d8d3', window: '#1f2a31', frame: '#dfe1dc', bars: false, dirt: 0.5, louvre: false, screen: true, roof: '#c6bfac' },
  // School of Technology wings (drone video): grey-white render, in every bay a wide and a narrow window with slits over them (piers: look `ribs`)
  techGrey: { wall: '#cdd0cb', trim: '#cdd0cb', window: '#2a3540', frame: '#e6e9e7', bars: false, dirt: 0.6, louvre: false, pair: true, roof: '#7fa9c4' },
  campusWhite: { wall: '#efede6', trim: '#2a64ad', window: '#33485a', frame: '#2a64ad', bars: false, dirt: 0.3, louvre: true, roof: '#2f62a3' },
  // Estate Management, from the Commons photo and the drone video: yellow render, brown bands, white-barred windows
  campusYellow: { wall: '#e2bb66', trim: '#7a4f34', window: '#2b3742', frame: '#efece2', bars: true, dirt: 0.35, louvre: false, roof: '#b7a98c' },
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
  const [c, g] = canvas(style.pair ? W * 2 : W, H);
  if (style.brick) return toTexture(brickFacade(c, g, style, seed));
  if (style.screen) return toTexture(screenFacade(c, g, style, seed));
  if (style.pair) { const t = toTexture(pairFacade(c, g, style, seed)); t.repeat.set(0.5, 1); return t; } // two bays wide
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
 * The windows of a `pair` wall in pixels (256 to a bay of 4.5 m), read off the drone video (60 s): four panes against one pier and two against the next, and the
 * bay beside it the other way round. A slit runs over each of them.
 */
const PAIR = [[{ x: 15, w: 138 }, { x: 196, w: 46 }], [{ x: 14, w: 46 }, { x: 103, w: 138 }]], PAIR_Y = 66, PAIR_H = 62, SLIT_Y = 24, SLIT_H = 18, BAYS = PAIR.flatMap((b, i) => b.map((p) => ({ x: p.x + i * 256, w: p.w })));
function pairFacade(c: HTMLCanvasElement, g: CanvasRenderingContext2D, style: WallStyle, seed: number) {
  const W = c.width, H = c.height, r = rng(seed);
  g.fillStyle = style.wall; g.fillRect(0, 0, W, H); blotches(g, W, H, '#000', 14, 34, seed, 0.05);
  for (const { x, w } of BAYS) for (const [y, h] of [[SLIT_Y, SLIT_H], [PAIR_Y, PAIR_H]]) {
    g.fillStyle = 'rgba(20,24,26,0.35)'; g.fillRect(x - 3, y - 5, w + 6, 5); // shadow of the reveal
    g.fillStyle = style.window; g.fillRect(x, y, w, h);
    const q = g.createLinearGradient(x, y, x + 24, y + h); q.addColorStop(0, 'rgba(190,208,216,0.42)'); q.addColorStop(0.6, 'rgba(120,140,150,0.16)'); q.addColorStop(1, 'rgba(0,0,0,0.1)'); g.fillStyle = q; g.fillRect(x, y, w, h);
    const cols = Math.round(w / 34) * (w > 60 ? 1 : 2) || 2, rows = h > 30 ? 2 : 1; g.fillStyle = style.frame;
    for (let i = 0; i <= cols; i++) g.fillRect(Math.min(x + w - 3, x + i * w / cols - 1), y, 3, h); for (let j = 0; j <= rows; j++) g.fillRect(x, Math.min(y + h - 3, y + j * h / rows - 1), w, 3);
    if (h > 30) {
      if (r() < 0.8) { const i = Math.floor(r() * cols), a = x + i * w / cols; g.fillStyle = 'rgba(12,16,19,0.75)'; g.fillRect(a + 2, y + h / 2, w / cols - 3, h / 2 - 3); g.fillStyle = 'rgba(178,198,204,0.8)'; g.fillRect(a + 4, y + h / 2, w / cols - 2, h * 0.3); }
      g.fillStyle = 'rgba(150,152,146,0.9)'; g.fillRect(x - 4, y + h, w + 8, 5); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x - 4, y + h + 5, w + 8, 2);
      for (let i = 0; i < 7; i++) { const a = x + r() * w, q2 = g.createLinearGradient(0, y + h + 6, 0, H); q2.addColorStop(0, `rgba(48,46,38,${0.3 * style.dirt})`); q2.addColorStop(1, 'rgba(48,46,38,0)'); g.fillStyle = q2; g.fillRect(a, y + h + 6, 2 + r() * 4, H); }
    }
  }
  const sp = g.createLinearGradient(0, H, 0, H - 34); sp.addColorStop(0, `rgba(130,78,46,${style.dirt * 0.4})`); sp.addColorStop(1, 'rgba(130,78,46,0)'); g.fillStyle = sp; g.fillRect(0, H - 34, W, 34);
  noise(g, W, H, 12, seed + 2); return c;
}

/** The two windows of a brick bay, in pixels of its picture. */
const BRICK_PANES = [[40, 78], [138, 78]] as const, BRICK_TOP = 62, BRICK_HIGH = 92, RIBBON_TOP = 48, RIBBON_HIGH = 96;
/**
 * A storey of the brick quarter (Environmental Design, Art, Engineering), from the owner's drone video: dull red stretcher bond, two dark barred windows side
 * by side under one pale lintel, a thin pale line at each floor. `blank`: the same without windows. Same 4 m × 3.3 m module.
 */
function brickFacade(c: HTMLCanvasElement, g: CanvasRenderingContext2D, style: WallStyle, seed: number) {
  const W = c.width, H = c.height, r = rng(seed);
  g.fillStyle = '#b39a84'; g.fillRect(0, 0, W, H); // mortar, then bricks (~0.23 m × 0.075 m: 15 × 5 px at 64 px/m)
  for (let row = 0, y = 0; y < H; row++, y += 6) for (let x = (row % 2) * -7.5; x < W; x += 16) { const v = r(), base = v < 0.15 ? [142, 88, 68] : v < 0.3 ? [190, 130, 103] : [168, 108, 83], j = (r() - 0.5) * 16; g.fillStyle = `rgb(${base[0] + j},${base[1] + j * 0.7},${base[2] + j * 0.6})`; g.fillRect(x, y, 15, 5); }
  blotches(g, W, H, '#2a1a14', 8, 46, seed + 9, 0.09);
  g.fillStyle = style.trim; g.fillRect(0, 0, W, 8); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, 8, W, 2);
  if (style.ribbon) { // one long window from end to end, between a pale lintel and a pale sill
    g.fillStyle = style.trim; g.fillRect(0, RIBBON_TOP - 12, W, 12); g.fillRect(0, RIBBON_TOP + RIBBON_HIGH, W, 9); g.fillStyle = '#1a1f22'; g.fillRect(0, RIBBON_TOP, W, RIBBON_HIGH);
    for (let i = 0; i < 4; i++) { const x = i * 64, q = g.createLinearGradient(x, RIBBON_TOP, x + 64, RIBBON_TOP + RIBBON_HIGH); q.addColorStop(0, `rgba(130,150,158,${0.15 + r() * 0.3})`); q.addColorStop(1, 'rgba(40,50,56,0.05)'); g.fillStyle = q; g.fillRect(x + 4, RIBBON_TOP, 58, RIBBON_HIGH); }
    g.fillStyle = '#2b3134'; for (let x = 0; x < W; x += 16) g.fillRect(x, RIBBON_TOP, 2, RIBBON_HIGH); g.fillRect(0, RIBBON_TOP + 30, W, 3); g.fillStyle = '#8f6a55'; for (let i = 0; i < 2; i++) g.fillRect(i * 128, RIBBON_TOP, 9, RIBBON_HIGH);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, RIBBON_TOP, W, 5);
  } else if (style.slit) { // a stair behind: a tall narrow grille with a pale panel under it
    g.fillStyle = '#4a3a30'; g.fillRect(104, 26, 48, 120); g.fillStyle = '#1c1a18'; for (let y = 30; y < 142; y += 12) for (let x = 108; x < 148; x += 10) g.fillRect(x, y, 6, 8); g.fillStyle = style.trim; g.fillRect(104, 146, 48, 40); g.fillRect(98, 18, 60, 8);
  } else if (!style.blank) {
    g.fillStyle = style.trim; g.fillRect(32, BRICK_TOP - 13, W - 64, 13); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(32, BRICK_TOP, W - 64, 3);
    for (const [x, w] of BRICK_PANES) {
      g.fillStyle = '#1b2023'; g.fillRect(x, BRICK_TOP, w, BRICK_HIGH); const q = g.createLinearGradient(x, BRICK_TOP, x + w, BRICK_TOP + BRICK_HIGH); q.addColorStop(0, 'rgba(120,140,148,0.4)'); q.addColorStop(0.5, 'rgba(60,74,80,0.25)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x + 4, BRICK_TOP + 4, w - 8, BRICK_HIGH - 8);
      if (r() < 0.4) { g.fillStyle = 'rgba(170,150,120,0.35)'; g.fillRect(x + 5, BRICK_TOP + 5, w * 0.4, BRICK_HIGH - 10); }
      g.fillStyle = '#2b3134'; for (let k = 1; k < 7; k++) g.fillRect(x + (k * w) / 7, BRICK_TOP, 2, BRICK_HIGH); for (let k = 1; k < 4; k++) g.fillRect(x, BRICK_TOP + (k * BRICK_HIGH) / 4, w, 2); // burglar bars
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, BRICK_TOP, 4, BRICK_HIGH);
    }
    g.fillStyle = 'rgba(214,204,188,0.5)'; g.fillRect(36, BRICK_TOP + BRICK_HIGH, W - 72, 4);
    for (let i = 0; i < 8; i++) { const x = 36 + r() * (W - 76), q = g.createLinearGradient(0, BRICK_TOP + BRICK_HIGH + 4, 0, H); q.addColorStop(0, `rgba(30,22,18,${0.35 * style.dirt})`); q.addColorStop(1, 'rgba(30,22,18,0)'); g.fillStyle = q; g.fillRect(x, BRICK_TOP + BRICK_HIGH + 4, 2 + r() * 4, H); }
  }
  noise(g, W, H, 10, seed + 2);
  return c;
}

/** The openings of a screen-block module in pixels: 13 across and 6 up between two ribs. */
function screenHoles(each: (x: number, y: number, w: number, h: number) => void) {
  for (let i = 0; i < 13; i++) for (let j = 0; j < 6; j++) each(14 + i * 18, 34 + j * 18, 12, 12);
}

/** A storey behind pierced concrete blocks, with a slit of dark windows below them (the library's upper floors). Same 4 m × 3.3 m module. */
function screenFacade(c: HTMLCanvasElement, g: CanvasRenderingContext2D, style: WallStyle, seed: number) {
  const W = c.width, H = c.height, r = rng(seed);
  g.fillStyle = style.wall; g.fillRect(0, 0, W, H);
  blotches(g, W, H, '#6f756f', 16, 34, seed, 0.09);
  // blocks a shade lighter than the render, their holes deep and lit from above
  g.fillStyle = style.trim; g.fillRect(9, 29, W - 18, 112);
  screenHoles((x, y, w, h) => {
    const k = 34 + r() * 16;
    g.fillStyle = `rgb(${k + 12},${k + 22},${k + 26})`; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, y, w, 4); g.fillRect(x, y, 3, h);
    g.fillStyle = 'rgba(235,240,236,0.55)'; g.fillRect(x, y + h - 2, w, 2);
  });
  // the slit of windows under the screen, and the ledge below it
  g.fillStyle = style.frame; g.fillRect(8, 152, W - 16, 26);
  g.fillStyle = style.window; g.fillRect(11, 155, W - 22, 20);
  g.fillStyle = style.frame; for (let x = 11 + 39; x < W - 20; x += 39) g.fillRect(x, 155, 3, 20);
  g.fillStyle = style.trim; g.fillRect(0, 184, W, 9); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 193, W, 4);
  // ribs between the bays
  for (const x of [0, W - 8]) { g.fillStyle = style.trim; g.fillRect(x, 0, 8, H); }
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(8, 0, 2, H);
  // years of rain: black-green streaks down from every ledge
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() < 0.6 ? 193 : 141, l = 14 + r() * 30, q = g.createLinearGradient(0, y, 0, y + l);
    q.addColorStop(0, `rgba(48,52,44,${0.4 * style.dirt})`); q.addColorStop(1, 'rgba(48,52,44,0)');
    g.fillStyle = q; g.fillRect(x, y, 2 + r() * 5, l);
  }
  noise(g, W, H, 10, seed + 2);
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
export function windowGlowTexture(seed: number, litShare = 0.55, style?: WallStyle) {
  const W = 256, H = 212, N = 4;
  const [c, g] = canvas(W * N, H * N);
  g.fillStyle = '#000'; g.fillRect(0, 0, W * N, H * N);
  const r = rng(seed);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (r() > litShare) continue;
    const warm = r() < 0.6;
    const b = 0.55 + r() * 0.45;
    g.fillStyle = warm ? `rgba(255,${190 + r() * 40},${120 + r() * 40},${b})` : `rgba(215,235,255,${b})`;
    if (style?.pair) for (const { x, w } of PAIR[i % 2]) { g.fillRect(i * W + x, j * H + PAIR_Y, w, PAIR_H); g.fillRect(i * W + x, j * H + SLIT_Y, w, SLIT_H); }
    else if (style?.screen) { screenHoles((x, y, w, h) => g.fillRect(i * W + x, j * H + y, w, h)); g.fillRect(i * W + 11, j * H + 155, W - 22, 20); }
    else if (style?.ribbon) g.fillRect(i * W, j * H + RIBBON_TOP, W, RIBBON_HIGH);
    else if (style?.brick) for (const [x, w] of BRICK_PANES) g.fillRect(i * W + x + 3, j * H + BRICK_TOP + 3, w - 6, BRICK_HIGH - 6);
    else g.fillRect(i * W + 70, j * H + 55, 116, 92);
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
  const S = 512, N = 20, u = S / N, [c, g] = canvas(S, S), r = rng(seed); // 10 cm units: blocks of 20 x 10 cm in herringbone
  g.fillStyle = '#7c766b'; g.fillRect(0, 0, S, S); // sand in the joints
  const block = (x: number, y: number, w: number, h: number) => {
    const v = 158 + r() * 22 - (r() < 0.06 ? 26 : 0);
    for (const ox of [0, -S]) for (const oy of [0, -S]) {
      g.fillStyle = `rgb(${v | 0},${(v * 0.985) | 0},${(v * 0.94) | 0})`; g.fillRect(x * u + ox + 1.2, y * u + oy + 1.2, w * u - 2.4, h * u - 2.4);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x * u + ox + 1.2, y * u + oy + 1.2, w * u - 2.4, 2);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x * u + ox + 1.2, (y + h) * u + oy - 3, w * u - 2.4, 1.8);
    }
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (((x - y) % 4) + 4) % 4; if (k === 0) block(x, y, 2, 1); else if (k === 3) block(x, y, 1, 2); }
  blotches(g, S, S, '#3a3228', 12, 60, seed + 1, 0.07);
  noise(g, S, S, 9, seed + 2);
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
