import * as THREE from 'three';
import { rng } from '../core/math';
import { drawCrest } from './CampusGate';
import { Site, canvasTex, type SiteContext } from './Site';

type V2 = [number, number];
export type Sport = 'basketball' | 'tennis' | 'oldTennis' | 'volleyball';
export const COURT_SPORTS: string[] = ['basketball', 'tennis', 'oldTennis', 'volleyball'];
/** a slab on the ground: its middle, long side `len`, short side `wide`, and the way the long side runs */
interface Slab { at: V2; along: V2; len: number; wide: number }

/**
 * The sports ground as the drone video shows it, looking south from the basketball court: a pale-blue volleyball court on a red slab
 * in the grass, then the old red tennis court behind dark mesh and, to its right, white screens round the newer blue one.
 * Lines and colours in metres, x along the slab, (0, 0) in its middle.
 */
function tennis(g: CanvasRenderingContext2D, s: Slab, field: string, round: string) {
  g.fillStyle = round; g.fillRect(-s.len / 2, -s.wide / 2, s.len, s.wide);
  g.fillStyle = field; g.fillRect(-11.885, -5.485, 23.77, 10.97);
  g.strokeStyle = '#ece6e2'; g.lineWidth = 0.08; g.strokeRect(-11.885, -5.485, 23.77, 10.97);
  g.beginPath(); for (const y of [-4.115, 4.115]) { g.moveTo(-11.885, y); g.lineTo(11.885, y); }
  for (const x of [-6.4, 6.4]) { g.moveTo(x, -4.115); g.lineTo(x, 4.115); }
  g.moveTo(-6.4, 0); g.lineTo(6.4, 0); g.stroke();
}

const PAINT: Record<Sport, (g: CanvasRenderingContext2D, s: Slab) => void> = {
  basketball(g, s) {
    const outer = '#6fa9bf', inner = '#4a6680', line = '#dccfd4';
    g.fillStyle = inner; g.fillRect(-s.len / 2, -s.wide / 2, s.len, s.wide);
    g.fillStyle = outer; g.fillRect(-14, -7.5, 28, 15);
    g.strokeStyle = line; g.lineWidth = 0.07;
    for (const e of [-1, 1]) {
      const hoop = e * (14 - 1.575), a = Math.asin(6.6 / 6.75);
      g.beginPath(); g.moveTo(e * 14, -6.6); g.lineTo(hoop - e * 6.75 * Math.cos(a), -6.6);
      for (let k = -a; k <= a + 1e-6; k += a / 24) g.lineTo(hoop - e * 6.75 * Math.cos(k), 6.75 * Math.sin(k));
      g.lineTo(e * 14, 6.6); g.closePath(); g.fillStyle = inner; g.fill(); g.stroke();
      g.strokeRect(Math.min(e * 14, e * 8.2), -2.45, 5.8, 4.9);
      g.beginPath(); g.arc(e * 8.2, 0, 1.8, 0, 7); g.fillStyle = 'rgba(120,160,185,0.55)'; g.fill(); g.stroke();
      g.beginPath(); g.arc(hoop, 0, 1.25, e > 0 ? Math.PI / 2 : -Math.PI / 2, e > 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
    }
    g.strokeRect(-14, -7.5, 28, 15); g.beginPath(); g.moveTo(0, -7.5); g.lineTo(0, 7.5); g.stroke();
    g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.fillStyle = '#d9d6cc'; g.fill(); g.stroke();
    drawCrest(g, 0, -0.05, 2.9); // the school's own, where the real court has a sponsor
  },
  tennis: (g, s) => tennis(g, s, '#2468a0', '#a8435a'),
  oldTennis: (g, s) => tennis(g, s, '#a84263', '#5f8f8c'),
  volleyball(g, s) {
    g.fillStyle = '#a05248'; g.fillRect(-s.len / 2, -s.wide / 2, s.len, s.wide);
    g.fillStyle = '#7fb0c0'; g.fillRect(-9, -4.5, 18, 9);
    g.strokeStyle = '#ebe5e0'; g.lineWidth = 0.06; g.strokeRect(-9, -4.5, 18, 9);
    g.beginPath(); for (const x of [-3, 0, 3]) { g.moveTo(x, -4.5); g.lineTo(x, 4.5); } g.stroke();
  },
};

/** Sun, rain and shoes: faded patches, dust at the edges, the joints of the concrete under the paint. */
function wear(g: CanvasRenderingContext2D, s: Slab, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * s.len, y = (r() - 0.5) * s.wide, k = 0.5 + r() * 3.4, q = g.createRadialGradient(x, y, 0, x, y, k);
    const c = r() < 0.5 ? '205,205,200' : '70,72,72'; q.addColorStop(0, `rgba(${c},${0.05 + r() * 0.1})`); q.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = q; g.fillRect(x - k, y - k, k * 2, k * 2);
  }
  g.strokeStyle = 'rgba(35,38,42,0.35)'; g.lineWidth = 0.03;
  for (let x = -s.len / 2; x < s.len / 2; x += 4.6) { g.beginPath(); g.moveTo(x, -s.wide / 2); g.lineTo(x, s.wide / 2); g.stroke(); }
  g.beginPath(); g.moveTo(-s.len / 2, 0.4); g.lineTo(s.len / 2, 0.4); g.stroke();
  for (const [x, y, w, h] of [[-s.len / 2, -s.wide / 2, s.len, 0.7], [-s.len / 2, s.wide / 2 - 0.7, s.len, 0.7], [-s.len / 2, -s.wide / 2, 0.7, s.wide], [s.len / 2 - 0.7, -s.wide / 2, 0.7, s.wide]]) {
    g.fillStyle = 'rgba(150,95,60,0.22)'; g.fillRect(x, y, w, h);
  }
}

/** The slab a pitch outline describes. */
export function slabOf(ring: V2[]): Slab {
  let best = { area: Infinity } as { area: number; at: V2; along: V2; len: number; wide: number };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1) return;
    const u: V2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const a = ring.map((v) => v[0] * u[0] + v[1] * u[1]), b = ring.map((v) => -v[0] * u[1] + v[1] * u[0]);
    const a0 = Math.min(...a), a1 = Math.max(...a), b0 = Math.min(...b), b1 = Math.max(...b), w = a1 - a0, d = b1 - b0;
    if (w * d >= best.area) return;
    const ma = (a0 + a1) / 2, mb = (b0 + b1) / 2;
    best = { area: w * d, at: [ma * u[0] - mb * u[1], ma * u[1] + mb * u[0]], along: w >= d ? u : [-u[1], u[0]], len: Math.max(w, d), wide: Math.min(w, d) };
  });
  return best;
}

const netTexture = (cell: number, colour: string) => {
  const t = canvasTex(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = colour; g.lineWidth = cell; g.strokeRect(0, 0, 64, 64); g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 64); g.moveTo(0, 32); g.lineTo(64, 32); g.stroke(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};

/** The painted courts of the sports ground, with their hoops, nets and wire fences. */
export function buildCourts(ctx: SiteContext, pitches: { ring: V2[]; sport: Sport }[]) {
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a3, roughness: 0.5, metalness: 0.6 });
  const green = new THREE.MeshStandardMaterial({ color: 0x2b8a4b, roughness: 0.5, metalness: 0.2 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.55 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe6e6e2, roughness: 0.6 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xc4502a, roughness: 0.5 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.95 });
  const wire = new THREE.MeshStandardMaterial({ map: netTexture(5, 'rgba(150,156,158,1)'), transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 });
  const net = new THREE.MeshStandardMaterial({ map: netTexture(7, 'rgba(24,26,26,1)'), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23302c, roughness: 0.6, metalness: 0.3 });
  const mesh2 = new THREE.MeshStandardMaterial({ map: netTexture(4, 'rgba(38,58,50,1)'), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, roughness: 0.7 });
  const sheet = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, map: canvasTex(256, 128, (g) => { // white sheets tied to the posts, stained at the foot
    const r = rng(77); g.fillStyle = '#e4e5e2'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '120,125,128' : '255,255,255'},${0.04 + r() * 0.1})`; g.fillRect(r() * 256, 0, 2 + r() * 18, 128); }
    const q = g.createLinearGradient(0, 80, 0, 128); q.addColorStop(0, 'rgba(120,95,70,0)'); q.addColorStop(1, 'rgba(120,95,70,0.45)'); g.fillStyle = q; g.fillRect(0, 80, 256, 48);
    g.fillStyle = 'rgba(70,74,76,0.7)'; for (const x of [0, 128, 254]) g.fillRect(x, 0, 2, 128);
  }) });
  sheet.map!.wrapS = THREE.RepeatWrapping;
  const board = new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(180, 105, (g) => {
    g.fillStyle = '#eceae6'; g.fillRect(0, 0, 180, 105); g.strokeStyle = '#3b4148'; g.lineWidth = 5; g.strokeRect(3, 3, 174, 99); g.strokeRect(60, 42, 60, 45);
  }) });
  const mesh = (w: number, h: number, m: THREE.Material, per: number) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / per, uv.getY(i) * h / per);
    return [g, m] as const;
  };
  return pitches.map(({ ring, sport }, n) => {
    // the map's outline is the pen for the tennis courts, the painted slab for the others
    const pen = slabOf(ring), s: Slab = sport === 'tennis' ? { ...pen, len: 39.5, wide: 14.6 } : sport === 'oldTennis' ? { ...pen, len: 35, wide: 16.6 } : pen;
    // the site faces across the court, so local x runs along its long side
    const site = new Site(ctx, `court-${sport}`, s.at, [-s.along[1], s.along[0]]);
    const px = 22, top = new THREE.MeshStandardMaterial({ roughness: 0.82, map: canvasTex(Math.round(s.len * px), Math.round(s.wide * px), (g) => {
      g.setTransform(px, 0, 0, px, s.len * px / 2, s.wide * px / 2); PAINT[sport](g, s); wear(g, s, 40 + n);
    }) });
    site.box(s.len, 0.1, s.wide, concrete, 0, -0.012, 0).castShadow = false;
    site.add(new THREE.PlaneGeometry(s.len, s.wide).rotateX(-Math.PI / 2), top, 0, 0.045, 0).castShadow = false;
    for (let x = -s.len / 2 - 1; x <= s.len / 2 + 1; x += 2) for (let z = -s.wide / 2 - 1; z <= s.wide / 2 + 1; z += 2) site.keepClear(x, z, 1.4);

    if (sport === 'basketball') for (const e of [-1, 1]) {
      const x = e * (14 - 1.2); // the face of the board
      site.add(new THREE.BoxGeometry(0.04, 1.05, 1.8), white, x + e * 0.03, 3.42, 0);
      site.add(new THREE.PlaneGeometry(1.8, 1.05).rotateY(-e * Math.PI / 2), board, x - e * 0.001, 3.42, 0).castShadow = false;
      const rim = new THREE.TorusGeometry(0.225, 0.013, 6, 22).rotateX(Math.PI / 2); site.add(rim, orange, x - e * 0.375, 3.05, 0);
      site.add(new THREE.CylinderGeometry(0.225, 0.13, 0.42, 12, 1, true), net, x - e * 0.375, 2.84, 0);
      const arm = (x0: number, y0: number, x1: number, y1: number, r: number, z = 0) => {
        const len = Math.hypot(x1 - x0, y1 - y0), m = site.add(new THREE.BoxGeometry(r, len, r), green, (x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = -Math.atan2(x1 - x0, y1 - y0);
      };
      arm(x + e * 0.1, 3.45, x + e * 1.6, 3.2, 0.12); arm(x + e * 1.5, 3.25, x + e * 2.7, 0.4, 0.18);
      for (const z of [-0.6, 0.6]) arm(x + e * 0.1, 3.8, x + e * 1.5, 3.3, 0.05, z * 0.6);
      site.box(1.7, 0.36, 1, green, x + e * 2.9, 0.22, 0, true); site.solid(0.14, 1.5, 0.14, x + e * 2.2, 1.5, 0);
    }
    if (sport === 'tennis' || sport === 'oldTennis') {
      for (const z of [-6.4, 6.4]) { site.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), steel, 0, 0.55, z); }
      site.add(...mesh(12.7, 0.9, net, 0.09)).position.set(0, 0.5, 0); site.root.children.at(-1)!.rotation.y = Math.PI / 2;
      site.box(0.05, 0.07, 12.7, white, 0, 0.97, 0); site.solid(0.05, 0.5, 6.4, 0, 0.5, 0);
    }
    if (sport === 'volleyball') {
      for (const z of [-5, 5]) { site.add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), yellow, 0, 1.3, z); site.solid(0.07, 1.3, 0.07, 0, 1.3, z); }
      site.add(...mesh(9.8, 1, net, 0.2)).position.set(0, 1.93, 0); site.root.children.at(-1)!.rotation.y = Math.PI / 2;
      for (const y of [1.44, 2.42]) site.box(0.03, 0.06, 9.8, white, 0, y, 0);
    }
    // round the pens: a pipe rail on steel posts, dark mesh, or white sheets. Each leaves a way in on the long sides.
    if (sport !== 'volleyball') {
      const kind = sport, H = sport === 'basketball' ? 2.6 : 3.6, step = sport === 'basketball' ? 4 : 3.4, m = sport === 'basketball' ? 2.4 : 0;
      const side = (x0: number, z0: number, x1: number, z1: number) => {
        const len = Math.hypot(x1 - x0, z1 - z0), turn = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, k = Math.max(1, Math.round(len / step));
        const post = kind === 'basketball' ? steel : dark;
        for (let i = 0; i <= k; i++) site.add(new THREE.CylinderGeometry(0.04, 0.04, H, 6), post, x0 + (x1 - x0) * i / k, H / 2, z0 + (z1 - z0) * i / k);
        if (kind === 'basketball') { site.box(len, 0.05, 0.05, steel, mx, 1.55, mz).rotation.y = turn; site.add(...mesh(len, 1.5, wire, 0.16), mx, 0.8, mz).rotation.y = turn; }
        else {
          for (const y of [0.35, H - 0.04]) site.box(len, 0.05, 0.05, dark, mx, y, mz).rotation.y = turn;
          site.box(len, 0.3, 0.16, concrete, mx, 0.15, mz).rotation.y = turn;
          if (kind === 'tennis') site.add(...mesh(len, H - 0.5, sheet, 3.4), mx, H / 2 + 0.15, mz).rotation.y = turn; else site.add(...mesh(len, H - 0.4, mesh2, 0.14), mx, H / 2 + 0.15, mz).rotation.y = turn;
        }
        if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) site.solid(len / 2, H / 2, 0.05, mx, H / 2, mz); else site.solid(0.05, H / 2, len / 2, mx, H / 2, mz);
      };
      const a = pen.len / 2 + m, b = pen.wide / 2 + m, gap = 1.1;
      for (const e of [-1, 1]) {
        side(e * a, -b, e * a, b); side(-a, e * b, -gap, e * b); side(gap, e * b, a, e * b);
        // the gate leaves stand open
        for (const g of [-1, 1]) { for (const y of [0.15, 1.95]) site.box(0.05, 0.05, 1, kind === 'basketball' ? steel : dark, g * gap, y, e * (b + 0.5)); site.box(0.05, 1.85, 0.05, kind === 'basketball' ? steel : dark, g * gap, 1.05, e * (b + 1)); }
        for (let z = b - 1; z <= b + 5; z += 1.5) site.keepClear(0, e * z, 1.2);
      }
    }
    return site.finish();
  });
}

/** The landing circle painted on the big car park in front of the School of Technology. */
export function buildHelipad(ctx: SiteContext, at: V2, up: V2) {
  const site = new Site(ctx, 'helipad', at, up);
  const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, map: canvasTex(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512); g.setTransform(60, 0, 0, 60, 256, 256); const r = rng(9);
    g.strokeStyle = g.fillStyle = 'rgba(236,236,230,0.92)'; g.lineWidth = 0.34; g.beginPath(); g.arc(0, 0, 3.8, 0, 7); g.stroke();
    for (const x of [-1.75, 0.8]) g.fillRect(x, -2.8, 0.95, 5.6); g.fillRect(-0.9, -0.45, 1.8, 0.9);
    g.globalCompositeOperation = 'destination-out'; // paint worn off the blocks
    for (let i = 0; i < 420; i++) { g.globalAlpha = r() * 0.6; g.fillRect((r() - 0.5) * 8, (r() - 0.5) * 8, 0.1 + r() * 0.25, 0.05); }
  }) });
  site.add(new THREE.PlaneGeometry(8.53, 8.53).rotateX(-Math.PI / 2), m, 0, 0.05, 0).castShadow = false;
  site.keepClear(0, 0, 6);
  return site.finish();
}
