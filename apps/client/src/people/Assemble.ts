import { DELTA, FINE, MM, TINY, type Box, type Item } from './Library';
import type { Spec, Wear } from './Spec';
import { cutAtKnee } from './Skirt';

/** What kind of surface a vertex belongs to (the shader's branches). */
export const KIND = { cloth: 0, face: 1, limb: 2, eye: 3, lash: 4, hair: 5, plain: 6, mouth: 7, her: 8 } as const;
/** Colours and picture numbers ride in the unused end of the skeleton's texture, after room for 30 bones: the person first, then a record per thing worn. */
export const PERSON = 120, RECORDS = 136, CLOTH_TEXELS = 8, TEXELS = 256;

export interface Piece { wear: Wear; item: Item; box: Box; /** where its record starts */ at: number }
export interface Parts { body: Box; hair: Box | null; pieces: Piece[] }
export interface Mesh { position: Float32Array; normal: Int8Array; uv: Int16Array; cloth: Int16Array; info: Uint8Array; aux: Uint8Array; joints: Uint8Array; weights: Uint8Array; blink: Int16Array; talk: Int16Array; index: Uint32Array; count: number }

/** Gives every worn thing its place in the texture. Returns null for things that would not fit. */
export function records(list: { wear: Wear; item: Item; box: Box }[]): Piece[] {
  let at = RECORDS; const out: Piece[] = [];
  for (const p of list) { const n = p.item.slots ?? CLOTH_TEXELS; if (at + n > TEXELS) continue; out.push({ ...p, at }); at += n; }
  return out;
}

const OUTER = new Set(['jacket', 'over', 'rain']);

/** Puts a person's skin, hair, clothes and accessories into one mesh. `lod`: 0 near, 1 middle, 2 far. */
export function assemble(spec: Spec, { body, hair, pieces }: Parts, lod: 0 | 1 | 2): Mesh {
  const B = body.a, nb = body.head.count[lod] as number, small = lod === 2 ? ['eyes'] : lod === 1 ? ['eyes', 'mouth'] : ['eye', 'lash', 'mouth', 'teeth'], P = body.head.parts as Record<string, [number, number]>;
  let nv = nb, ni = B[`t${lod}`].length;
  for (const k of small) { nv += P[k][0]; ni += P[k][1] * 3; }
  if (hair) { nv += hair.head.count[lod]; ni += hair.a[`t${lod}`].length; }
  for (const p of pieces) { nv += p.box.head.count[lod]; ni += p.box.a[`t${lod}`].length; }
  const m: Mesh = { position: new Float32Array(nv * 3), normal: new Int8Array(nv * 4), uv: new Int16Array(nv * 2), cloth: new Int16Array(nv * 2), info: new Uint8Array(nv * 4), aux: new Uint8Array(nv * 4), joints: new Uint8Array(nv * 4), weights: new Uint8Array(nv * 4), blink: new Int16Array(nv * 4), talk: new Int16Array(nv * 4), index: new Uint32Array(ni), count: 0 };
  let v = 0, t = 0;

  // the face: what the head's vertices add to the plain one
  const fine = !!body.head.fine, FACE = fine ? FINE : DELTA, MOVE = 20, org = body.head.joints.head as number[]; // movements go to the shader in 50000ths of a metre; the men's are kept in 2500ths
  const headed = B.headed, nh = headed.length, F = B.faces, [fa, fb, fm] = spec.face, face = new Float32Array(nh * 3);
  for (let i = 0; i < nh * 3; i++) face[i] = (F[fa * nh * 3 + i] * (1 - fm) + F[fb * nh * 3 + i] * fm) * FACE;
  const moves = body.head.moves as string[], blinkAt = moves.indexOf('blink') * nh * 3, talkAt = moves.indexOf('talk') * nh * 3;

  const lower = (list: Piece[], f: (p: Piece) => boolean) => list.filter(f).reduce((lo, p) => Math.min(lo, p.item.low ?? 9), 9);
  const tops = lower(pieces, (p) => p.item.slot === 'top' && !p.item.tuck), coat = pieces.find((p) => p.item.slot === 'jacket'), rain = pieces.find((p) => p.item.slot === 'rain'), wrap = pieces.some((p) => p.item.slot === 'over');

  /** Copies `n` points with the changes the person's build makes. */
  const points = (a: Record<string, any>, n: number, axes: string[] | undefined, at: number) => {
    const X = m.position, p = a.p; for (let i = 0; i < n * 3; i++) X[at * 3 + i] = p[i] * MM;
    axes?.forEach((name, k) => { const w = spec.build[k]; if (!w) return; const d = a[`d_${name}`], s = w * DELTA; for (let i = 0; i < n * 3; i++) X[at * 3 + i] += d[i] * s; });
    const N = m.normal, q = a.n; for (let i = 0; i < n; i++) { N[(at + i) * 4] = q[i * 3]; N[(at + i) * 4 + 1] = q[i * 3 + 1]; N[(at + i) * 4 + 2] = q[i * 3 + 2]; }
    if (a.j) { m.joints.set(a.j.subarray(0, n * 4), at * 4); m.weights.set(a.w.subarray(0, n * 4), at * 4); }
  };
  /** How far out the clothes on the chest and back reach, in 2 cm squares, for what hangs over them. */
  const NX = 40, NY = 40, front = new Float32Array(NX * NY).fill(-9), back = new Float32Array(NX * NY).fill(9), cell = (x: number, y: number) => { const i = Math.floor(x / 0.02) + NX / 2, j = Math.floor((y - 0.9) / 0.02); return i < 0 || j < 0 || i >= NX || j >= NY ? -1 : j * NX + i; };
  /** and how high the shoulders of the clothes are, in squares of 1.5 cm seen from above */
  const CX = 40, CZ = 16, crest = new Float32Array(CX * CZ).fill(-9), spot = (x: number, z: number) => { const i = Math.floor(x / 0.015) + CX / 2, j = Math.floor(z / 0.015) + CZ / 2; return i < 0 || j < 0 || i >= CX || j >= CZ ? -1 : j * CX + i; };
  const reach = (at: number, n: number) => { const X = m.position; for (let i = at; i < at + n; i++) { const z = X[i * 3 + 2]; if (X[i * 3 + 1] > 1.32) for (const dx of [-0.01, 0, 0.01]) for (const dz of [-0.01, 0, 0.01]) { const k = spot(X[i * 3] + dx, z + dz); if (k >= 0 && X[i * 3 + 1] > crest[k]) crest[k] = X[i * 3 + 1]; } for (const dx of [-0.02, 0, 0.02]) for (const dy of [-0.02, 0, 0.02]) { const k = cell(X[i * 3] + dx, X[i * 3 + 1] + dy); if (k < 0) continue; if (z > front[k]) front[k] = z; if (z < back[k]) back[k] = z; } } };
  /** the same with every square as far out as its neighbours, for cloth with few points */
  const spread = (a: Float32Array, w: number, f: (a: number, b: number) => number) => { const o = a.slice(); for (let j = w; j < NY - w; j++) for (let i = w; i < NX - w; i++) for (let y = -w; y <= w; y++) for (let x = -w; x <= w; x++) o[j * NX + i] = f(o[j * NX + i], a[(j + y) * NX + i + x]); return o; };
  /** Chains, lanyards and towels lie on what is worn; a card moves as one piece. */
  const over = (a: Record<string, any>, at: number, n: number, gap = 0.008, top = 9, wide = 0, ease = 0) => {
    const X = m.position; let card = 0; const F = wide ? spread(front, wide, Math.max) : front, K = wide ? spread(back, wide, Math.min) : back;
    for (let i = 0; i < n; i++) { const x = (at + i) * 3, k = X[x + 1] > top ? -1 : cell(X[x], X[x + 1]); if (k < 0) continue; const z = X[x + 2], t = ease ? Math.min(1, (top - X[x + 1]) / ease) : 1; if (z > 0.03 && F[k] > -9) { const d = F[k] + (a.lanyard && a.slot[i] ? 0.016 : gap) - z; if (d > 0) { if (a.lanyard && a.slot[i]) card = Math.max(card, d); else X[x + 2] += d * t; } } else if (z < -0.03 && K[k] < 9) { const d = z - K[k] + gap * 0.75; if (d > 0) X[x + 2] -= d * t; } }
    if (card) for (let i = 0; i < n; i++) if (a.slot[i]) X[(at + i) * 3 + 2] += card;
  };
  /** Things on the head go along with its shape. */
  const along = (a: Record<string, any>, n: number, at: number) => { if (!a.at) return; for (let i = 0; i < n; i++) { const w = a.hold[i] / 255, k = a.at[i] * 3, x = (at + i) * 3; if (w) { m.position[x] += face[k] * w; m.position[x + 1] += face[k + 1] * w; m.position[x + 2] += face[k + 2] * w; } } };
  const info = (at: number, n: number, record: number, kind: number) => { for (let i = 0; i < n; i++) { m.info[(at + i) * 4] = record; m.info[(at + i) * 4 + 1] = kind; } };
  const triangles = (T: ArrayLike<number>, at: number, keep?: (a: number, b: number, c: number) => boolean) => { for (let i = 0; i < T.length; i += 3) if (!keep || keep(T[i], T[i + 1], T[i + 2])) { m.index[t++] = at + T[i]; m.index[t++] = at + T[i + 1]; m.index[t++] = at + T[i + 2]; } };

  // skin, but only where it can be seen
  points(B, nb, body.head.axes, v); m.uv.set(B.uv.subarray(0, nb * 2) as Int16Array, v * 2); m.cloth.set(B.scalp.subarray(0, nb * 2) as Int16Array, v * 2);
  const src = B.src, chart = B.chart, nrm = B.n, skin = new Uint8Array(nb); for (let i = 0; i < nb; i++) { m.info[i * 4] = PERSON; m.info[i * 4 + 1] = chart[i] === 2 ? KIND.her : chart[i] ? KIND.limb : KIND.face; }
  for (const p of pieces) { const h = p.box.a.hides; if (!h) continue; for (let i = 0; i < nb; i++) if (h[src[i] >> 3] & (1 << (src[i] & 7))) skin[i] = 1; }
  if (fine && pieces.some((p) => p.item.slot === 'veil')) for (let i = 0; i < nb; i++) if (B.scalp[i * 2] > 16000) skin[i] = 1; // ears are under the scarf
  // the rim of skin that goes on under an edge dips away from the cloth
  { const T = B[`t${lod}`], sink = new Uint8Array(nb); for (let i = 0; i < T.length; i += 3) { const k = skin[T[i]] + skin[T[i + 1]] + skin[T[i + 2]]; if (k && k < 3) for (let c = 0; c < 3; c++) { const j = T[i + c]; sink[j] = skin[j] ? 6 : 3; } } for (let i = 0; i < nb; i++) if (sink[i]) for (let c = 0; c < 3; c++) m.position[i * 3 + c] -= (nrm[i * 3 + c] / 127) * 0.001 * sink[i]; }
  for (let i = 0; i < nh; i++) { const k = headed[i]; if (k >= nb) continue; for (let c = 0; c < 3; c++) { m.position[k * 3 + c] += face[i * 3 + c]; if (fine) { const q = i * 3 + c; m.normal[k * 4 + c] = B.normals[fa * nh * 3 + q] * (1 - fm) + B.normals[fb * nh * 3 + q] * fm; m.talk[k * 4 + c] = B.talk[q]; } else { m.blink[k * 4 + c] = B.moves[blinkAt + i * 3 + c] * MOVE; m.talk[k * 4 + c] = B.moves[talkAt + i * 3 + c] * MOVE; } } }
  if (fine) { const L = B.lids, D = B.blinks, nl = L.length; for (let i = 0; i < nl; i++) { const k = headed[L[i]]; if (k < nb) for (let c = 0; c < 3; c++) m.blink[k * 4 + c] = D[(fa * nl + i) * 3 + c] * (1 - fm) + D[(fb * nl + i) * 3 + c] * fm; } } // every face shuts its own eyes
  triangles(B[`t${lod}`], v, (a, b, c) => !(skin[a] && skin[b] && skin[c])); v += nb;

  for (const k of small) {
    const [n] = P[k], q = B[`${k}_p`], uv = B[`${k}_uv`], nn = B[`${k}_n`], f = B[`${k}_faces`], mv = B[`${k}_moves`], kind = k.startsWith('eye') ? KIND.eye : k === 'lash' ? KIND.lash : k === 'teeth' && !fine ? KIND.plain : KIND.mouth, head = body.head.head as number;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) { const j = i * 3 + c; m.position[(v + i) * 3 + c] = (fine ? org[c] + q[j] * TINY : q[j] * MM) + (f[fa * n * 3 + j] * (1 - fm) + f[fb * n * 3 + j] * fm) * FACE; m.normal[(v + i) * 4 + c] = nn[j]; if (kind !== KIND.eye) { m.blink[(v + i) * 4 + c] = mv[moves.indexOf('blink') * n * 3 + j] * (fine ? 1 : MOVE); m.talk[(v + i) * 4 + c] = mv[moves.indexOf('talk') * n * 3 + j] * (fine ? 1 : MOVE); } }
      m.uv[(v + i) * 2] = uv[i * 2]; m.uv[(v + i) * 2 + 1] = uv[i * 2 + 1]; m.joints[(v + i) * 4] = head; m.weights[(v + i) * 4] = 255; m.aux[(v + i) * 4] = fine ? 255 : 0; m.aux[(v + i) * 4 + 1] = 200;
    }
    info(v, n, k === 'teeth' ? PERSON + 15 : PERSON, kind); triangles(B[`${k}_t`], v); v += n;
  }

  let locks: [number, number] | null = null;
  if (hair) {
    const a = hair.a, n = hair.head.count[lod]; points(a, n, undefined, v); along(a, n, v); m.uv.set(a.uv.subarray(0, n * 2) as Int16Array, v * 2); info(v, n, PERSON, KIND.hair);
    for (let i = 0; i < n; i++) { m.info[(v + i) * 4 + 3] = a.tile[i]; m.aux[(v + i) * 4] = a.tip[i]; m.aux[(v + i) * 4 + 1] = a.shade[i]; m.aux[(v + i) * 4 + 2] = a.second[i]; }
    triangles(a[`t${lod}`], v); locks = [v, n]; v += n;
  }

  /** Where a scarf lies, in 1.5 cm cubes: the shirt and jacket close under or over it are not drawn, so nothing comes through its folds. */
  const scarf = pieces.find((p) => p.item.slot === 'veil'), veiled = new Set<number>(), cube = (x: number, y: number, z: number) => (Math.floor(x / 0.015) + 64) * 65536 + (Math.floor(y / 0.015) & 255) * 256 + Math.floor(z / 0.015) + 128;
  if (scarf) {
    const q = scarf.box.a.p, T = scarf.box.a[`t${lod}`], at = (i: number, u: number, w: number, c: number) => ((q[T[i] * 3 + c] * u + q[T[i + 1] * 3 + c] * w + q[T[i + 2] * 3 + c] * (5 - u - w)) / 5) * MM;
    const same = new Map<string, number>(), id = (i: number) => { const k = `${q[i * 3]},${q[i * 3 + 1]},${q[i * 3 + 2]}`, o = same.get(k); if (o !== undefined) return o; same.set(k, i); return i; }, W = Array.from(T as ArrayLike<number>, id), sides = new Map<number, number>(), rim = new Set<number>(), key = (a: number, b: number) => Math.min(a, b) * 65536 + Math.max(a, b);
    for (let i = 0; i < W.length; i += 3) for (let c = 0; c < 3; c++) { const k = key(W[i + c], W[i + ((c + 1) % 3)]); sides.set(k, (sides.get(k) ?? 0) + 1); }
    for (const [k, n] of sides) if (n === 1) { rim.add(Math.floor(k / 65536)); rim.add(k % 65536); }
    // its own edge covers nothing for certain
    for (let i = 0; i < T.length; i += 3) if (!rim.has(W[i]) && !rim.has(W[i + 1]) && !rim.has(W[i + 2])) for (let u = 0; u <= 5; u++) for (let w = 0; w <= 5 - u; w++) veiled.add(cube(at(i, u, w, 0), at(i, u, w, 1), at(i, u, w, 2)));
  }
  const last = (p: Piece) => (p.item.slot === 'neck' ? 3 : p.item.slot === 'over' ? 2 : OUTER.has(p.item.slot) ? 1 : 0); for (const p of [...pieces].sort((x, y) => last(x) - last(y))) {
    const { item, box } = p, a = box.a as Record<string, any>, n = box.head.count[lod] as number, at = v; points(a, n, box.head.axes, v); along(a, n, v); if (a.j) cutAtKnee(m.joints, m.weights, v, n, a.p, MM, body.head.joints['shin.L'][1]);
    if (item.slots) { // shoes and accessories
      for (let i = 0; i < n; i++) { m.info[(v + i) * 4] = p.at + a.slot[i]; m.info[(v + i) * 4 + 1] = KIND.plain; m.aux[(v + i) * 4 + 1] = a.shade[i]; }
      if (item.slot === 'neck') over(p.wear.id === 'lanyard' ? { slot: a.slot, lanyard: true } : a, v, n);
      triangles(a[`t${lod}`], v); v += n; continue;
    }
    m.uv.set(a.uv.subarray(0, n * 2), v * 2); m.cloth.set(a.cloth.subarray(0, n * 2), v * 2); info(v, n, p.at, KIND.cloth);
    const inner = !OUTER.has(item.slot) && item.slot !== 'veil', under = item.slot === 'top' && (coat || wrap || rain);
    if (under) { const s = DELTA * (coat || rain ? 0.8 : 0.5); for (let i = 0; i < n * 3; i++) m.position[v * 3 + i] += a.tight[i] * s; }
    if (item.slot === 'over' || item.slot === 'neck') over({}, v, n, 0.008, 9, item.slot === 'over' ? 2 : 0); else if (OUTER.has(item.slot)) over({}, v, n, 0.004, (item.high ?? 9) - 0.1, 1); // aprons and ties hang in front of the shirt, and no shirt comes through a jacket
    if (item.slot === 'bottom' && tops < 9) for (let i = 0; i < n; i++) { const s = Math.min(1, Math.max(0, (a.p[i * 3 + 1] * MM - tops + 0.11) / 0.08)) * DELTA, in_ = Math.min(1, Math.max(0, (a.p[i * 3 + 1] * MM - tops) / 0.05)) * 0.006; if (s) for (let c = 0; c < 3; c++) m.position[(v + i) * 3 + c] += a.tight[i * 3 + c] * s - (a.n[i * 3 + c] / 127) * in_; } // they go on up under the top, close to the body, so that nothing is missing when it lifts
    if (rain && inner && item.slot !== 'neck') { const low = rain.item.low ?? 9; for (let i = 0; i < n; i++) { const s = Math.min(1, Math.max(0, (a.p[i * 3 + 1] * MM - low + 0.16) / 0.12)) * DELTA * 1.15; if (s) for (let c = 0; c < 3; c++) m.position[(v + i) * 3 + c] += a.tight[i * 3 + c] * s; }
      if (/skirt|gown|wrapper|abaya|dress/.test(p.wear.id)) { // and a wide one is gathered in
        const q = rain.box.a.p, mean = (P: ArrayLike<number>, k: number) => { let s = 0, w = 0; for (let i = 0; i < k; i++) { const y = P[i * 3 + 1] * MM; if (y > low && y < low + 0.06) { s += Math.abs(P[i * 3] * MM); w++; } } return w ? s / w : 0; }, f = Math.min(1, (0.88 * mean(q, rain.box.head.count[lod] as number)) / (mean(a.p, n) || 1));
        if (f < 1) for (let i = 0; i < n; i++) { const s = Math.min(1, Math.max(0, (a.p[i * 3 + 1] * MM - low + 0.3) / 0.28)), k = 1 + (f - 1) * s; m.position[(v + i) * 3] *= k; m.position[(v + i) * 3 + 2] = (m.position[(v + i) * 3 + 2] + 0.01) * k - 0.01; }
      } } // a skirt goes in under a raincoat
    if (item.slot === 'top' || item.slot === 'jacket' || item.slot === 'dress') reach(v, n);
    const drop = new Uint8Array(n); let any = false;
    for (let i = 0; i < n; i++) {
      const area = a.part[i], y = a.p[i * 3 + 1] * MM; m.info[(v + i) * 4 + 2] = area & 3;
      if (item.slot === 'bottom') { if (y > tops + 0.16) drop[i] = 1; } else if (item.slot === 'top' && coat && !rain) { if ((area & 4 && coat.item.sleeve) || (a.n[i * 3 + 2] < -20 && y < (item.high ?? 9) - 0.10) || (Math.abs(a.p[i * 3] * MM) > 0.125 && y > (coat.item.low ?? 9) + 0.04)) drop[i] = 1; }
      if (rain && !rain.item.thin && inner && item.slot !== 'neck' && y > (rain.item.low ?? 9) + 0.05) drop[i] = 1;
      if (scarf && y > 1.2 && item.slot !== 'veil' && item.slot !== 'bottom') { const X = m.position, N = m.normal, o = (v + i) * 3, e = (v + i) * 4; for (let d = -0.024; d < 0.045 && !drop[i]; d += 0.008) if (veiled.has(cube(X[o] + (N[e] / 127) * d, X[o + 1] + (N[e + 1] / 127) * d, X[o + 2] + (N[e + 2] / 127) * d))) drop[i] = 1; }
      any ||= !!drop[i];
    }
    triangles(a[`t${lod}`], at, any ? (x, y, z) => !(drop[x] && drop[y] && drop[z]) : undefined); v += n;
  }
  if (locks && fine) { const X = m.position; for (let i = locks[0]; i < locks[0] + locks[1]; i++) { const z = X[i * 3 + 2], k = Math.abs(z) < 0.075 && Math.abs(X[i * 3]) > 0.05 ? spot(X[i * 3], z) : -1; if (k >= 0) { const d = crest[k] + 0.006 - X[i * 3 + 1]; if (d > 0 && d < 0.05) X[i * 3 + 1] += d; } } } // over the shoulder, not through it
  if (locks) over({}, ...locks, fine ? 0.018 : 0.003, spec.sex === 'male' ? 1.49 : 1.47, fine ? 1 : 0, fine ? 0.09 : 0); // long hair falls outside the clothes
  m.count = v; m.index = m.index.subarray(0, t); return m;
}
