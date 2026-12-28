import type { Sex } from './Library';
import type { Makeup, Spec, Wear } from './Spec';

/**
 * Who somebody is decides what they wear. The shares come from docs/reference/how-students-dress.md.
 * All colours are sRGB. Every person is invented.
 */
export type Role = 'student' | 'lecturer' | 'staff' | 'driver' | 'rider' | 'trader' | 'guard' | 'cleaner' | 'elder' | 'press';
export interface Setting {
  /** 0 Sunday … 6 Saturday */
  day?: number; hour?: number;
  /** near gates, lecture halls and offices people dress by the rules; round First Gate and the hostels they do not */
  strict?: boolean;
  /** 0 dry … 1 pouring: some have a raincoat on */
  rain?: number;
  /** says how readily something is worn: more for what is in memory already, 0 when there is no room for it */
  ease?: (id: string, sex: Sex) => number;
}
type Dice = () => number;
type Odds<T> = [T, number][];

const SKIN: Odds<number> = [[0x5f3c2d, 1.2], [0x6a4432, 2], [0x764c37, 3], [0x82543c, 3.4], [0x8e5d43, 3], [0x9a674a, 2], [0xa57152, 1], [0xb07c5c, 0.4]];
const WHITE = 0xf1efe9, CREAM = 0xe6dcc6, BLACK = 0x17181b, CHARCOAL = 0x33353a, NAVY = 0x1b2742, GREY = 0x8b9095, STONE = 0xb9ab92;
const OFFICE: Odds<number> = [[WHITE, 5], [0xa9c4e0, 3], [0xe3b4bd, 1.6], [0xc5b5da, 1], [0xe9c6a5, 0.7], [0x9fc6b4, 0.4]];
const TEES: Odds<number> = [[WHITE, 4], [BLACK, 4], [CREAM, 2], [0x9aa0a4, 1.4], [0x5a2430, 1], [0x23503c, 1.2], [0x27406b, 1.2], [0xb88a4a, 0.7], [0xc56a3a, 0.7], [0x8f86b8, 0.6], [0x9db39a, 0.7], [0xd88fa2, 0.5], [0x6d4a35, 0.7], [0xa5282c, 0.8]];
const FITTED: Odds<number> = [[WHITE, 3], [BLACK, 4], [0xe7c3c7, 1.4], [0x7a2232, 1.2], [CREAM, 1.6], [0x9fc0dc, 1], [0x6b8f71, 0.8], [0x7b4a33, 1.2], [0xd9a63c, 0.6], [0x8c78b5, 0.7], [0xc7566f, 0.7]];
const BOXY: Odds<number> = [[WHITE, 3], [CREAM, 2.4], [0xa7abad, 1.4], [0xc3b5d8, 1], [0x7d8660, 1.2], [0xa9c4e0, 1.4], [BLACK, 1.6], [0xb98d6a, 1], [0x8f2f3a, 0.7]];
const DENIM: Odds<[number, number]> = [[[0x3f5878, 0x9db4cc], 3], [[0x7f9bb8, 0xd5e0ea], 2.4], [[0x26334a, 0x5c7088], 1.6], [[0x24262b, 0x5d6167], 2], [[0x7c8086, 0xc4c8cc], 1.2], [[0x5e6650, 0x9ba287], 0.7]];
const SLACKS: Odds<number> = [[BLACK, 5], [CHARCOAL, 2.4], [0x77797c, 1.2], [0x55402f, 1.4], [0xcfc3a9, 1.2], [NAVY, 1.2]];
const NATIVE: Odds<number> = [[WHITE, 2.4], [0x1f3558, 1.4], [BLACK, 1.6], [0x4d5b3a, 1], [0x6a4630, 1], [0x9fb4c4, 1.2], [0xb9a27a, 1.2], [0x5d2130, 0.8], [0x7a7f86, 1]];
/** ground, first and second colour of printed cloth */
const ANKARA: Odds<[number, number, number]> = [[[0x14305c, 0xe9a21f, 0xf3e6c6], 2], [[0x7a1430, 0xf0b02a, 0xf6ead0], 2], [[0xefe2c4, 0x1c4f86, 0xd9601f], 1.6], [[0x0f5a4a, 0xf2c230, 0x101418], 1.6], [[0x1a1a1f, 0xd8452b, 0xf0d9a8], 1.4], [[0xd8862a, 0x3a1a4a, 0xf4e7cf], 1.2], [[0x3b1b52, 0xe8b93c, 0x55b9b0], 1], [[0xf0ead8, 0xa3243a, 0x1f2a44], 1.2]];
const ADIRE: Odds<[number, number, number]> = [[[0x1a2f5e, 0xd7e2ee, 0xa9c0da], 3], [[0x3a2452, 0xe2d6ec, 0xb79ccf], 1], [[0x0f4d52, 0xd4ecea, 0x9accc9], 1], [[0x6a2a1f, 0xf0dcc8, 0xd9a98a], 0.8]];
const FLORAL: Odds<[number, number, number]> = [[[0xf0e8dc, 0xb8455a, 0x5f7d57], 2], [[0x1c2238, 0xe7c7cf, 0x7fa08a], 2], [[0x7f9f8a, 0xf5efe2, 0xe0a24a], 1], [[0xd9a7ad, 0xffffff, 0x8a3f50], 1.2], [[0x17181b, 0xd77a86, 0x8fae86], 1.4], [[0xa9c4dc, 0xffffff, 0x2f5a86], 1]];
const WAX = ['wax_discs', 'wax_fans', 'wax_zigzag', 'wax_diamonds', 'wax_shells', 'wax_eyes'], CHECKS = ['plaid', 'gingham', 'windowpane', 'shirt_stripe'], BIG = ['lagoon', 'seven', 'twenty_three', 'loud', 'no_light', 'letter', 'college', 'sunrise', 'flower', 'smile', 'final_year'];
const HAIR_DARK: Odds<number> = [[0x15100d, 9], [0x1f1510, 3]], BRAIDS: Odds<number> = [[0x15100d, 9], [0x2a1a12, 3], [0x4a1622, 1.6], [0x6d1a2c, 1], [0x8a4a22, 1.1], [0xb98a4e, 0.5]];
const LIPS: Odds<[number, number, number]> = [[[0xb5705f, 0x4a231b, 0.75], 3], [[0xc2606a, 0x471720, 0.8], 2.4], [[0x96323f, 0x350d15, 0.65], 1.6], [[0xd29482, 0x5a2c21, 0.9], 2], [[0xc84a68, 0x3a1019, 0.8], 1], [[0xa35f52, 0x6e392f, 0.4], 2]];

/** Mass Communication's shirts: white, pink and blue. Which day is which is a guess until the owner says. */
const PRESS: Record<number, number> = { 3: 0xe8b6c4, 5: 0xa9c6e6 };
const LAID = new Set(['gel_pony', 'gel_curly', 'gel_bun', 'low_bun', 'high_puff', 'two_puffs']);

/** `k` of the way from one colour to another. */
function tint(a: number, b: number, k: number) { let o = 0; for (const s of [16, 8, 0]) o |= Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s; return o; }

/** Repeatable chance: the same seed gives the same person. */
export function dice(seed: number): Dice { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** what women wear where a list names something only men have */
const HERS: Record<string, string> = { buba_short: 'buba', coverall_top: 'shirt_guard', jacket_blouson: 'jacket_denim', kufi: 'turban', fila: 'turban', kaftan: 'boubou', senator: 'boubou', agbada: 'boubou', jean_chain: 'bracelet' };

/** The same clothes, hair and face on somebody else: other cloth, other skin. For crowds that are drawn in bulk. */
export function recolour(s: Spec, seed: number): Spec {
  const c = new Casting(s.sex, dice(seed), {}), man = s.sex === 'male', three = (set: Odds<[number, number, number]>): Partial<Wear> => { const [a, b, d] = c.of(set); return { a, b, c: d, t: b }; };
  const wear = s.wear.map((w): Wear => {
    if (w.print === 'denim') { const [a, b] = c.of(DENIM); return { ...w, a, b, t: b }; }
    if (w.print?.startsWith('wax')) return { ...w, ...three(ANKARA), print: c.any(WAX) }; if (w.print?.startsWith('adire')) return { ...w, ...three(ADIRE) }; if (/^(floral|leaves)/.test(w.print ?? '')) return { ...w, ...three(FLORAL) };
    if (/^shirt_(tuck|short)/.test(w.id)) return { ...w, a: c.of(OFFICE) }; if (/^shirt|^polo|^blouse/.test(w.id)) return { ...w, a: c.of(BOXY) }; if (/^(tee|tank|long_tee|hoodie)/.test(w.id)) return { ...w, a: c.of(man ? TEES : FITTED) };
    if (/^(trousers|skirt|palazzo|track|cargos)/.test(w.id)) return { ...w, a: c.of(SLACKS) }; if (/^(senator|kaftan|buba|agbada|boubou|wrapper)/.test(w.id) && !w.print) return { ...w, a: c.of(NATIVE) };
    if (w.id === 'hijab') return { ...w, a: c.any([BLACK, 0x2a1a20, 0x5a2430, STONE, NAVY]) }; return w;
  });
  // trousers, wrapper and top of one set stay one set
  const top = wear.find((w) => /^(senator|kaftan|buba)/.test(w.id)), was = s.wear.find((w) => w.id === top?.id); if (top && was) for (const [i, w] of s.wear.entries()) if (/^(trousers|wrapper|skirt)/.test(w.id) && w.a === was.a) wear[i] = { ...wear[i], a: top.a, b: top.b, c: top.c, t: top.t, print: top.print };
  const lips = man ? { lips: c.any([0x6a4038, 0x74473c, 0x5c3630, 0x7d4d42]) } : (() => { const [a, liner, shine] = c.of(LIPS); return { lips: a, liner, shine }; })();
  return { ...s, ...lips, skin: c.of(SKIN), brow: Math.floor(c.r() * 4), hair: s.old ? s.hair : { ...s.hair, color: c.of(man ? HAIR_DARK : BRAIDS), tip: s.hair.tip === undefined ? undefined : c.any([0xb98a4e, 0x7a1f2c]) }, wear };
}

class Casting {
  wear: Wear[] = []; hair = 'low_cut'; hairColor = 0x15100d; tip?: number; second?: number; beard?: [number, number]; makeup?: Makeup; lips = 0x6a4038; liner?: number; shine = 0.25; nails?: number; old = false; grey = false;
  constructor(readonly sex: Sex, readonly r: Dice, readonly s: Setting) {}
  is(p: number) { return this.r() < p; }
  of<T>(o: Odds<T>): T { let sum = 0; for (const [, w] of o) sum += w; let x = this.r() * sum; for (const [v, w] of o) if ((x -= w) <= 0) return v; return o[o.length - 1][0]; }
  any<T>(a: readonly T[]): T { return a[Math.floor(this.r() * a.length) % a.length]; }
  between(a: number, b: number) { return a + (b - a) * this.r(); }
  /** One of several garments, leaning towards what is loaded already. */
  pick(o: Odds<string>) { const e = this.s.ease; return this.of(e ? o.map(([id, w]) => [id, w * Math.max(1e-4, e(id, this.sex))] as [string, number]) : o); }
  put(id: string, a: number, more: Partial<Wear> = {}) { this.wear.push({ id: this.sex === 'female' ? HERS[id] ?? id : id, a, ...more }); return this; }
  has(...ids: string[]) { return this.wear.some((w) => ids.some((i) => w.id.startsWith(i))); }

  // ---- everyday pieces
  jeans(ids: Odds<string>) { const [a, b] = this.of(DENIM); this.put(this.pick(ids), a, { b, t: this.is(0.5) ? 0xc79a5b : b, print: 'denim', gloss: 0.05 }); }
  slacks(ids: Odds<string>, colour = this.of(SLACKS)) { this.put(this.pick(ids), colour, { t: 0x17120f, ...(this.is(0.18) ? { print: 'pinstripe', b: 0xb8bcc2 } : {}) }); }
  shoes(o: Odds<string>) {
    const id = this.of(o), dark = this.is(0.6);
    const c: Record<string, () => Partial<Wear> & { a: number }> = {
      sneaker_chunky: () => ({ a: this.any([WHITE, WHITE, WHITE, 0xd9d6cf, BLACK]), b: 0xeceae4, c: this.any([0xb9bdc2, 0x9fb4c8, 0xd9d9d6]), t: 0xd8d4ca, gloss: 0.25 }),
      sneaker_low: () => ({ a: this.any([WHITE, WHITE, 0xe9e2d2, BLACK]), b: 0xefece4, c: this.any([0x1f5a40, BLACK, 0x7a2230, NAVY, 0xc9a36a]), t: 0xd8d4ca, gloss: 0.25 }),
      canvas: () => ({ a: this.any([BLACK, BLACK, WHITE, NAVY, 0x7a2430, 0x46543a]), b: 0xefece4, c: 0xf0ede4, t: 0xd8d4ca, gloss: 0.05 }),
      loafer: () => ({ a: dark ? 0x15110f : this.any([0x3b2115, 0x5b2f1b]), b: 0x100d0c, c: 0xc0a060, t: 0x4a3527, gloss: 0.75 }), derby: () => ({ a: dark ? 0x141110 : 0x3a2115, b: 0x0f0c0b, c: 0x191311, t: 0x4a3527, gloss: 0.8 }),
      slides: () => ({ a: this.any([BLACK, BLACK, WHITE, 0x27406b]), b: this.any([BLACK, 0x232529]), c: this.any([WHITE, WHITE, 0xa5282c]), gloss: 0.3 }), slides_buckle: () => ({ a: this.any([BLACK, BLACK, 0x5b3a26, 0xe4ded0]), b: this.any([BLACK, 0xa88a63]), c: 0xc9c4b8, gloss: 0.2 }),
      pam: () => ({ a: this.any([0x17120f, 0x17120f, 0x4a2c1a, 0x6a4024]), b: 0x2a1c12, c: this.any([0x2a201a, 0x8a6a3a]), gloss: 0.55 }), pam_cross: () => ({ a: this.any([0x17120f, 0x4a2c1a, 0x6a4024]), b: 0x2a1c12, gloss: 0.55 }),
      clogs: () => { const a = this.any([WHITE, 0xe3dac6, BLACK, 0x7f9a86, 0x8d8f93, 0x2f4a7a]); return { a, b: a, t: 0x202224, gloss: 0.15 }; }, sandals: () => ({ a: this.any([BLACK, 0x7a4a2a, 0xc9a25a]), b: 0x2f2016, c: 0xc9a85a, gloss: 0.4 }),
      mary_jane: () => ({ a: this.any([BLACK, BLACK, 0x5a1c28]), b: 0x120f0f, c: 0xc9c4b8, t: 0x6b5a4a, gloss: 0.75 }), flats: () => ({ a: this.any([BLACK, BLACK, 0x8f2f3a, 0xc8b08c, NAVY]), b: 0x1a1512, c: 0xc9a85a, t: 0x8a7060, gloss: 0.5 }),
    };
    if (/^(slides|clogs|sneaker|canvas)/.test(id) && this.is(id.startsWith('slides') ? 0.45 : id === 'clogs' ? 0.35 : 0.7) || id === 'loafer' && this.sex === 'female' && this.is(0.6)) this.put('socks', this.is(0.85) ? WHITE : BLACK, { gloss: 0 });
    const q = c[id](); this.put(id, q.a, q);
  }
  print(set: Odds<[number, number, number]>, names: readonly string[]): Partial<Wear> & { a: number } { const [a, b, c] = this.of(set); return { a, b, c, t: b, print: this.any(names) }; }
  lanyard() { this.put('lanyard', this.any([0x1f4a8a, 0x1f4a8a, 0x1f6a3a, 0x8a1f2a, BLACK]), { b: 0xf2f0ea, c: 0xa8abb0, t: 0x4a4f58, metal: false }); }

  // ---- hair and face
  mensHair() {
    this.hair = this.pick([['taper', 5], ['low_cut', 4], ['fade', 4], ['waves', 2.6], ['sponge', 2.2], ['curls_top', 1.2], ['afro_men', 1], ['short_locs', 0.8], ['all_back', 0.7], ['box_braids', 0.4]]);
    this.hairColor = this.of(HAIR_DARK); if (/sponge|curls|locs|taper/.test(this.hair) && this.is(0.16)) this.tip = this.any([0xc79a55, 0x7a1f2c, 0x9a5226]);
    const b = this.r(); this.beard = b < 0.34 ? undefined : b < 0.6 ? [0, this.between(0.5, 0.95)] : b < 0.78 ? [1, this.between(0.6, 1)] : b < 0.9 ? [2, this.between(0.6, 1)] : [5, 0.6]; this.lips = this.any([0x6a4038, 0x74473c, 0x5c3630, 0x7d4d42]);
  }
  womensHair() {
    this.hair = this.pick([['all_back', 2.4], ['all_back_long', 3.2], ['feed_in', 1.4], ['bald_braids', 0.7], ['shuku', 1.8], ['fulani', 1.6], ['knotless', 3], ['braided_pony', 1.6], ['knotless_bob', 1.4], ['twists_long', 1.8], ['twists_mini', 1.6], ['boho', 1.4], ['braided_bun', 0.9], ['gel_pony', 2.2], ['gel_curly', 1.5], ['gel_bun', 1], ['low_bun', 1.2], ['bone_straight', 2], ['body_wave', 1.6], ['bob', 1.6], ['fringe_bob', 1.4], ['waves_bob', 1], ['pixie', 1], ['curly_wig', 1.2], ['half_up', 0.8], ['afro', 1.2], ['high_puff', 1.4], ['two_puffs', 0.7], ['flat_twists', 0.6], ['low_cut', 1], ['locs_long', 0.7]]);
    const own = /all_back$|bald|shuku|gel|bun|puff|afro|low_cut|flat/.test(this.hair); this.hairColor = this.of(own ? HAIR_DARK : BRAIDS); if (this.hair === 'low_cut' && this.is(0.3)) this.hairColor = this.any([0xb98a4e, 0x9a5226]);
    if (/knotless|braided_pony|boho|twists|all_back_long|feed_in|wave|curly/.test(this.hair) && this.is(0.24)) this.tip = this.any([0xb98a4e, 0x8a4a22, 0x7a1f2c]); this.second = this.any([0xc9a25a, 0xf0ede4, 0xa5282c, 0xe0a03a, BLACK]);
    const [a, liner, shine] = this.of(LIPS); if (this.is(0.72)) { this.lips = a; this.liner = liner; this.shine = shine; } else { this.lips = this.any([0x8f564a, 0x985f54, 0x834f45]); this.shine = 0.6; }
    const done = this.is(0.6); this.makeup = done ? { liner: this.between(0.6, 1), shadow: [this.any([0x4a2a22, 0x6b3a2a, 0x5a2a3a, 0x8a5a34]), this.between(0.1, 0.45)], blush: [0xa03c34, this.between(0.1, 0.4)], light: this.between(0.3, 0.8) } : { liner: this.between(0, 0.35), light: 0.2 };
    if (this.is(0.5)) this.nails = this.any([0xd8a79a, 0xe9c9c0, 0xf0ece6, 0x7a1626, 0xc23a5a, 0x2a1a1c]);
  }
}

// ---------------------------------------------------------------- students
function manStudent(c: Casting) {
  const { s } = c, day = s.day ?? 2, friday = day === 5, off = day === 0 || day === 6 || !s.strict, x = c.r();
  if (friday ? x < 0.5 : x < 0.06) nativeMan(c, false);
  else if (day === 0 ? x < 0.35 : x < (s.strict ? 0.36 : 0.2)) { // dressed for the office, as many departments ask
    c.put(c.pick([['shirt_tuck', 3], ['shirt_short_tuck', 1.6]]), c.of(OFFICE), { t: 0xe8e6e0, ...(c.is(0.25) ? { print: c.any(['shirt_stripe', 'gingham', 'windowpane']), b: 0x5a7aa6 } : {}) }); c.slacks([['trousers_office', 3], ['trousers_wide', 1.4]]); c.shoes([['loafer', 3], ['derby', 3], ['clogs', 1], ['pam', 0.8]]); if (c.is(0.22)) c.put('necktie', c.any([NAVY, 0x5a1a26, BLACK]), { t: 0xb9bfc8 }); if (c.is(0.55)) c.lanyard();
  } else {
    const y = c.r();
    if (y < 0.27) { // the cropped shirt with the very wide sleeves, closed or open over something plain
      const open = c.is(0.3), look: Partial<Wear> = c.is(0.35) ? { print: c.any(CHECKS), b: c.any([0x3a4f78, 0x7a2a33, 0x2f5a44, 0x6d6f74]), c: 0xe0a03a } : c.is(0.2) ? { ...c.print(FLORAL, ['leaves', 'floral']) } : {}; if (open) c.put(c.pick([['tank', 2], ['tee_fit', 1]]), c.is(0.75) ? WHITE : BLACK); c.put(open ? 'shirt_open' : 'shirt_wide', c.of(BOXY), { t: 0xe8e4da, back: !look.print && c.is(0.3) ? c.any(BIG) : undefined, ...look });
    } else if (y < 0.55) { const a = c.of(TEES), light = [WHITE, CREAM].includes(a); c.put(c.pick([['tee_over', 3], ['tee_boxy', 2.4], ['tee_fit', 0.8], ['long_tee', 0.6]]), a, { ink: light ? [c.any([BLACK, 0x27406b, 0xa5282c, 0x1f5a40]), 0xd98a2a] : [WHITE, c.any([0xe0a03a, 0xd8452b, 0x9fc0dc])], chest: c.is(0.62) ? c.any(BIG) : undefined, back: c.is(0.2) ? c.any(BIG) : undefined }); }
    else if (y < 0.68) { const n = c.any(['seven', 'ten', 'twenty_three']); c.put(c.pick([['jersey', 2], ['polo', 1]]), c.any([0x0b7a3e, WHITE, 0x27406b, 0xa5282c, BLACK, 0x5a2a6b, 0xd9a63c]), { b: WHITE, t: WHITE, print: c.is(0.35) ? c.any(['rugby', 'stripes']) : undefined, back: n, chest: c.is(0.4) ? 'small_mark' : undefined, ink: [0xf3f1ea, BLACK], gloss: 0.3 }); }
    else if (y < 0.78) c.put('polo', c.any([NAVY, 0x5a2430, 0xd3909e, WHITE, 0x23503c, BLACK]), { t: WHITE, b: WHITE, print: c.is(0.4) ? c.any(['rugby', 'stripes']) : undefined });
    else if (y < 0.9) { c.put(c.pick([['tee_fit', 2], ['tank', 0.8]]), c.is(0.7) ? WHITE : BLACK); layer(c); } else c.put(off && c.is(0.4) ? 'tank' : 'hoodie', c.any([BLACK, 0x7d8286, CREAM, NAVY, 0x5a2430, 0x46543a]), { t: 0xd8d4c8, chest: c.is(0.4) ? c.any(BIG) : undefined });
    const z = c.r();
    if (off && z < 0.22) { if (c.is(0.65)) c.jeans([['jorts', 1]]); else c.put('shorts_mesh', c.any([BLACK, NAVY, 0x5a2430, GREY]), { t: WHITE, gloss: 0.3 }); c.shoes([['slides', 3], ['slides_buckle', 2], ['pam', 2.4], ['pam_cross', 1.4], ['clogs', 1.6], ['sneaker_low', 1], ['sneaker_chunky', 1]]); }
    else { if (z < 0.68) c.jeans([['jeans_baggy', 4], ['jeans_straight', 1.4]]); else if (z < 0.84) c.slacks([['trousers_wide', 1]]); else if (z < 0.93) c.put('cargos', c.any([0x55583f, BLACK, 0x9b8a66, GREY]), { t: 0x2a2a24, print: c.is(0.2) ? 'camouflage' : undefined, b: 0x3a4030, c: 0x1f221c }); else c.put(c.pick([['track_wide', 1], ['joggers', 1]]), c.any([BLACK, NAVY, 0x23503c]), { t: WHITE, gloss: 0.3 }); c.shoes([['sneaker_low', 3], ['sneaker_chunky', 2.4], ['canvas', 2], ['clogs', 2], ['pam', 2.2], ['pam_cross', 1.2], ['slides_buckle', 1.2], ['loafer', 1]]); }
    if (c.is(s.strict ? 0.05 : 0.24)) c.put(c.any(['cap', 'cap_back', 'bucket', 'beanie']), c.any([BLACK, NAVY, CREAM, 0x5a2430, 0x46543a]), { b: BLACK, gloss: 0.05 });
    if (c.is(0.3)) c.put(c.any(['chain', 'chain_cross', 'beads']), 0x2a1a12, { b: 0x8a5a34, c: c.any([0xc9ccd2, 0xc9ccd2, 0xd2a94a]) }); if (c.is(0.16) && !c.has('shorts')) c.put('jean_chain', 0, { c: 0xc9ccd2 }); if (c.is(0.1)) c.put('headphones', BLACK, { b: 0x3a3c42 });
  }
  if (c.is(0.2)) c.put(c.is(0.5) ? c.any(['glasses', 'glasses_round']) : c.any(['shades', 'shades_slim']), c.any([BLACK, BLACK, 0x9a7a3c, 0x4a2a1a]), { b: c.any([0x0b0c0f, 0x0b0c0f, 0x5a3a1a, 0x7a2a1a]), gloss: 0.8 }); if (c.is(0.34)) c.put(c.any(['watch', 'watch', 'wrist_beads']), 0x17120f, { b: c.any([0x101216, 0xe8e6e0]), c: 0xc9ccd2 }); if (c.is(0.12)) c.put('studs', 0, { c: 0xd8dade });
}

function layer(c: Casting) {
  const f = c.sex === 'female', id = c.pick(f ? [['cardigan', 3], ['jacket_denim', 1.6], ['jacket_varsity', 1], ['blazer', 0.8], ['waistcoat', 0.8]] : [['jacket_denim', 2], ['jacket_varsity', 1.8], ['jacket_blouson', 1.6], ['cardigan', 1.2], ['waistcoat', 0.3]]);
  if (id === 'jacket_denim') { const [a, b] = c.of(DENIM); c.put(id, a, { b, t: 0xc79a5b, print: 'denim' }); } else if (id === 'jacket_varsity') c.put(id, c.any([NAVY, 0x5a1c28, 0x23503c, BLACK]), { t: c.any([CREAM, WHITE, 0xd9a63c]) }); else c.put(id, c.any([BLACK, 0x6d4a35, CREAM, 0x7d8286, 0x4d5b3a, NAVY]), { t: 0x2a241e });
}

function nativeMan(c: Casting, grand: boolean) {
  const colour = c.of(NATIVE), dots = grand && c.is(0.4) ? { print: 'lace', b: 0xe9dfc6 } : {}, id = c.pick(grand ? [['agbada', 3], ['kaftan', 2], ['senator', 1]] : [['senator', 4], ['kaftan', 1.6], ['buba_short', 1.8]]);
  if (id === 'buba_short') { const p = c.is(0.75) ? c.print(c.is(0.7) ? ANKARA : ADIRE, c.is(0.7) ? WAX : ['adire_rings', 'adire_grid']) : { a: colour }; c.put(id, p.a, p); c.slacks([['trousers_office', 1]], c.any([BLACK, WHITE, 0x55402f])); }
  else { if (id === 'agbada') c.put('buba_short', colour, { t: colour }); c.put(id, colour, { t: c.any([0xc9a25a, 0xd8d4c8, colour, BLACK]), ...dots }); c.put('trousers_office', colour, { t: colour }); }
  c.shoes([['pam', 4], ['pam_cross', 2], ['loafer', 2.4], ['derby', grand ? 1.4 : 0.4]]); if (c.is(grand ? 0.8 : 0.22)) { const k = c.any(['fila', 'fila', 'kufi']); c.put(k, k === 'kufi' ? WHITE : c.any([0x5a1a26, 0x1f3558, 0xb58a3a, BLACK, colour]), { b: 0xc9a25a, gloss: 0.1 }); } if (c.is(0.5)) c.put('watch', 0x17120f, { b: 0xe8e6e0, c: 0xc9ccd2 });
}

function womanStudent(c: Casting) {
  const { s } = c, day = s.day ?? 2, friday = day === 5, off = day === 0 || day === 6 || !s.strict, x = c.r();
  if (x < 0.15) { // modest dress; nothing of the hair shows
    const a = c.any([BLACK, 0x8f9498, 0x9db4c6, 0x8a6a7a, 0x6a4a36, 0x2f4a42, 0x5a5f68]); if (c.is(0.7)) c.put('abaya', a, { t: c.any([a, 0xc9a25a, WHITE]) }); else { c.put('long_tee', c.any([BLACK, WHITE, a])); c.put('skirt_maxi', c.any([BLACK, 0x33353a, a])); } const v = c.any([BLACK, a, 0xe3d6c4, 0x5a2430, 0x9db4c6]); c.put(c.is(0.6) ? 'hijab' : 'khimar', v); c.shoes([['slides_buckle', 2], ['sneaker_low', 2], ['flats', 2], ['sandals', 1.4]]);
  } else if (friday ? x < 0.6 : x < 0.21) nativeWoman(c, false);
  else if (day === 0 ? x < 0.6 : x < (s.strict ? 0.46 : 0.32)) {
    const y = c.r(); if (y < 0.72) { c.put('shirt_tuck', c.of(OFFICE), { t: 0xe8e6e0, ...(c.is(0.2) ? { print: 'shirt_stripe', b: 0x5a7aa6 } : {}) }); if (c.is(0.5)) c.slacks([['trousers_wide', 2.4], ['trousers_office', 1]]); else c.put(c.pick([['skirt_pencil', 2.4], ['skirt_midi', 1.4]]), c.of(SLACKS), { t: 0x17120f }); if (c.is(0.12)) c.put('waistcoat', c.any([BLACK, CHARCOAL])); } else c.put(c.pick([['gown_fitted', 2], ['shirt_dress', 1.4]]), c.any([BLACK, NAVY, 0x5a1c28, 0x6a4a36, 0x2f4a42]), { t: 0xc9c4b8 }); c.shoes([['loafer', 2.4], ['flats', 2.4], ['mary_jane', 1.6], ['clogs', 0.8]]); if (c.is(0.5)) c.lanyard();
  } else {
    const y = c.r();
    if (y < 0.16) { const p = c.is(0.8) ? c.print(FLORAL, ['floral', 'floral_small', 'leaves']) : { a: c.of(FITTED) }; c.put(c.pick([['gown_midi', 2.4], ['gown_maxi', 1.8], ['shirt_dress', 0.8]]), p.a, p); c.shoes([['sneaker_low', 2.4], ['slides_buckle', 1.6], ['sandals', 2], ['flats', 1.2]]); }
    else {
      const small = c.is(0.55), a = small ? c.of(FITTED) : c.of(TEES), light = [WHITE, CREAM].includes(a), ink: [number, number] = light ? [c.any([BLACK, 0xa5282c, 0x27406b, 0xc7566f]), 0xd98a2a] : [WHITE, 0xe0a03a];
      c.put(small ? c.pick([['tee_baby', 2.6], ['tee_fit', 2.2], ['long_tee', 2], ['tank', off ? 1.2 : 0.4], ['polo', 0.9]]) : c.pick([['tee_over', 2.4], ['tee_boxy', 1.6], ['jersey', 1.2], ['blouse_batwing', 0.8], ['hoodie', 0.6], ['shirt_wide', 1]]), a, { t: c.is(0.3) ? WHITE : a, ink, chest: c.is(small ? 0.28 : 0.6) ? c.any(BIG) : undefined, ...(small && c.is(0.16) ? { print: 'stripes', b: light ? BLACK : WHITE } : {}) });
      if (small && c.is(0.26)) { if (c.is(0.5)) c.put('shirt_open', c.any([0xe3b4bd, WHITE, 0xa9c4e0]), { t: 0xe8e4da, ...(c.is(0.4) ? { print: 'plaid', b: c.any([0x7a2a33, 0x3a4f78]), c: 0xe0a03a } : {}) }); else layer(c); }
      const z = c.r(); if (z < 0.5) c.jeans([['jeans_baggy', 3], ['jeans_flare', 2.2], ['jeans_straight', 1.6]]); else if (z < 0.62) c.slacks([['trousers_wide', 2], ['palazzo', 1.2]]); else if (z < 0.76) { const [d, b] = c.of(DENIM); if (c.is(0.6)) c.put('skirt_denim', d, { b, t: 0xc79a5b, print: 'denim' }); else c.put(c.pick([['skirt_maxi', 1.4], ['skirt_midi', 1]]), c.any([WHITE, BLACK, CREAM, 0x6a4a36])); } else if (z < 0.84) { const p = c.print(FLORAL, ['leaves', 'floral', 'tie_dye']); c.put('palazzo', p.a, p); } else if (z < 0.93) c.put(c.pick([['cargos', 2], ['track_wide', 1]]), c.any([0x55583f, BLACK, 0x9b8a66, CREAM]), { t: 0xe8e4da }); else if (off) c.jeans([['jorts', 1]]); else c.put('joggers', c.any([BLACK, GREY]));
      c.shoes([['slides_buckle', 2.6], ['clogs', 2.4], ['sneaker_low', 2.6], ['sneaker_chunky', 1.4], ['loafer', 1.6], ['sandals', 1.4], ['mary_jane', 0.8], ['flats', 1], ['canvas', 1]]);
    }
    if (!c.has('hijab', 'khimar') && c.is(s.strict ? 0.04 : 0.1)) c.put(c.any(['bucket', 'cap', 'turban', 'headband']), c.any([BLACK, CREAM, 0xd08a2a, 0x5a2430, 0x2f6a6a]), { b: BLACK });
  }
  const veil = c.has('hijab', 'khimar'); if (!veil) { if (c.is(0.62)) c.put(c.any(['hoops', 'studs', 'studs', 'drops']), 0, { c: c.is(0.7) ? 0xd2a94a : 0xd8dade }); if (c.is(0.34)) c.put(c.any(['chain', 'chain_cross']), 0, { c: c.is(0.7) ? 0xd2a94a : 0xc9ccd2 }); }
  if (c.is(0.22)) c.put(c.any(['glasses', 'glasses', 'glasses_round', 'shades']), c.any([BLACK, 0x3a2416, 0x9a7a3c]), { b: 0x0d0b0c, gloss: 0.8 }); else if (!veil && c.is(0.08) && !c.has('bucket', 'cap', 'turban')) c.put('shades_up', 0x3a2416, { b: 0x15110f, gloss: 0.8 }); if (c.is(0.36)) c.put(c.any(['watch', 'bracelet', 'wrist_beads']), 0x3a2416, { b: 0xf0ede4, c: 0xd2a94a });
}

function nativeWoman(c: Casting, grand: boolean) {
  const adire = c.is(0.28), p = grand && c.is(0.5) ? { ...c.print(ANKARA, ['lace']), b: 0xf0e6d2 } : c.print(adire ? ADIRE : ANKARA, adire ? ['adire_rings', 'adire_grid', 'tie_dye'] : WAX), x = c.r();
  if (grand && x < 0.6) { c.put('buba', p.a, p); c.put('wrapper', p.a, p); c.put('gele', c.any([p.b!, 0xb58a3a, 0x1f6b6b, 0x8a2f4a]), { b: 0xd8b45a, gloss: 0.6 }); c.put('beads_long', c.any([0xb8402a, 0xb8402a, 0xe8e0d0])); }
  else if (x < 0.38) { c.put('blouse_peplum', p.a, p); c.put(c.pick([['skirt_maxi', 1.4], ['skirt_pencil', 1.4]]), p.a, p); } else if (x < 0.76) c.put(c.pick([['gown_midi', 1.6], ['gown_maxi', 1.4], ['gown_fitted', 1]]), p.a, p); else if (x < 0.9) c.put('boubou', p.a, p); else { c.put('buba', p.a, p); c.put('wrapper', p.a, p); }
  c.shoes([['sandals', 2.4], ['flats', 2.4], ['slides_buckle', 1.2], ['mary_jane', 0.6]]);
}

// ---------------------------------------------------------------- grown-ups
function grown(c: Casting, role: Role) {
  const f = c.sex === 'female', friday = c.s.day === 5;
  if (f) { c.hair = c.pick([['low_cut', 2], ['bob', 2], ['fringe_bob', 1.4], ['waves_bob', 1.6], ['low_bun', 2], ['all_back', 1.6], ['knotless_bob', 1.2], ['pixie', 1.2], ['twists_mini', 1]]); c.hairColor = c.of(HAIR_DARK); c.lips = c.any([0x7d4a40, 0x8a3a3f, 0x6f423a]); c.liner = undefined; c.makeup = { liner: 0.3, light: 0.2 }; } else { c.hair = c.pick([['low_cut', 5], ['fade', 1.6], ['receding', 2]]); c.beard = c.is(0.75) ? [c.any([0, 0, 1, 3, 4, 6]), c.between(0.6, 1)] : undefined; c.lips = 0x5f3a33; }
  switch (role) {
    case 'lecturer':
      if (friday && c.is(0.75)) f ? nativeWoman(c, false) : nativeMan(c, false);
      else if (f) { if (c.is(0.5)) c.put(c.pick([['gown_fitted', 2], ['shirt_dress', 1], ['gown_midi', 0.8]]), c.any([NAVY, 0x5a1c28, 0x2f4a42, 0x3a3248, 0x6a4a36]), { t: 0xc9c4b8 }); else { c.put('shirt_tuck', c.of(OFFICE), { t: 0xe8e6e0 }); c.put(c.pick([['skirt_pencil', 2], ['trousers_office', 1]]), c.of(SLACKS), { t: 0x17120f }); } if (c.is(0.4)) c.put('blazer', c.any([BLACK, NAVY, 0x6d6f74, 0x5a1c28]), { t: 0x17181b }); c.shoes([['flats', 3], ['loafer', 1], ['mary_jane', 1]]); if (c.is(0.7)) c.put(c.any(['studs', 'drops']), 0, { c: 0xd2a94a }); }
      else { c.put('shirt_tuck', c.of(OFFICE), { t: 0xe8e6e0, ...(c.is(0.45) ? { print: c.any(['shirt_stripe', 'windowpane', 'gingham']), b: 0x5a6f96 } : {}) }); c.slacks([['trousers_office', 1]]); if (c.is(0.45)) c.put('necktie', c.any([NAVY, 0x5a1a26, 0x2f4a42]), { t: 0xc9a25a }); if (c.is(0.35)) c.put('blazer', c.any([CHARCOAL, NAVY, 0x5a4a38, BLACK]), { t: BLACK }); c.shoes([['derby', 4], ['loafer', 2]]); c.put('watch', 0x17120f, { b: 0xe8e6e0, c: 0xc9ccd2 }); }
      if (c.is(0.65)) c.put(c.any(['glasses', 'glasses', 'glasses_round']), c.any([BLACK, 0x9a7a3c, 0x3a2416]), { gloss: 0.7 }); if (c.is(0.7)) c.lanyard(); break;
    case 'staff':
      if (friday && c.is(0.7)) f ? nativeWoman(c, false) : nativeMan(c, false); else if (f) { c.put('shirt_tuck', c.of(OFFICE), { t: 0xe8e6e0 }); c.put(c.pick([['skirt_pencil', 2], ['skirt_midi', 1]]), c.of(SLACKS), { t: 0x17120f }); c.shoes([['flats', 3], ['loafer', 1]]); } else { c.put('shirt_short_tuck', c.of(OFFICE), { t: 0xe8e6e0 }); c.slacks([['trousers_office', 1]]); if (c.is(0.6)) c.put('necktie', c.any([NAVY, 0x5a1a26, BLACK]), { t: 0xb9bfc8 }); c.shoes([['derby', 3], ['loafer', 1]]); } c.lanyard(); break;
    case 'driver': { // faded shirts, native tops, old trousers, slippers
      const y = c.r(); if (y < 0.36) c.put('polo', c.any([0x8a9aa8, 0x9a5a4a, 0x6f8a72, 0xb9a27a, 0x4a5a7a]), { t: 0xd8d4c8, b: 0xd8d4c8, print: c.is(0.6) ? c.any(['rugby', 'stripes']) : undefined }); else if (y < 0.62) { const p = c.print(ANKARA, WAX); c.put('buba_short', p.a, p); } else if (y < 0.8) c.put('jersey', c.any([0x7a8f7f, 0xa5282c, 0x27406b]), { t: 0xd8d4c8, back: 'ten' }); else c.put('shirt_out', c.any([0x9fb0bd, 0xc9b894, 0x9c8f86]), { t: 0xd8d4c8, print: c.any(CHECKS), b: 0x5a6a7a, c: 0xb98a4a });
      if (c.is(0.8)) c.put('trousers_office', c.any([0x3a3a38, 0x4a4234, 0x2a2f3a, 0x5a5040]), { t: 0x2a201a }); else c.put('shorts_mesh', c.any([0x3a3a38, NAVY]), { t: 0xb8b4a8 }); c.shoes([['pam', 3], ['slides', 2], ['pam_cross', 1.6]]); if (c.is(0.45)) c.put('towel', c.any([0x8fa6bd, 0xd9d4c6, 0xb5747c, 0x7a9a82]), { b: 0xe8e6e0, gloss: 0 }); if (c.is(0.4) && !c.has('towel')) c.put('cap', c.any([0x2a3a5a, 0x5a2a2a, 0x3a3a38]), { b: 0x2a2a2a, gloss: 0 }); else if (c.is(0.2)) c.put('kufi', WHITE, { b: 0x3a6b45 }); break;
    }
    case 'rider': if (c.is(0.7)) { const g = c.any([0x5a6066, 0x22304a, 0x5a6066]); c.put('coverall_top', g, { t: 0xd8f02a, gloss: 0.25 }); c.put('cargos', g, { t: 0xd8f02a }); } else { c.put('tee_fit', c.of(TEES)); c.put('jacket_blouson', c.any([0x3a3f46, 0x4d5b3a]), { t: BLACK }); c.jeans([['jeans_straight', 1]]); } c.shoes([['pam', 2], ['slides', 2], ['canvas', 1]]); if (c.is(0.35)) c.put('cap', c.any([BLACK, 0x5a2430]), { b: BLACK }); else if (c.is(0.25)) c.put('beanie', BLACK, { b: BLACK }); break;
    case 'trader':
      if (f) { const p = c.print(ANKARA, WAX), q = c.print(FLORAL, ['floral_small', 'floral']); c.put(c.pick([['tee_fit', 1.4], ['tee_over', 1], ['buba', 1.6]]), q.a, c.is(0.5) ? q : { a: c.of(TEES) }); c.put('wrapper', p.a, p); if (c.is(0.6)) c.put('apron', c.any([0x27406b, 0x5a2430, 0x2f5a44, 0x3a3a3a]), { t: 0xe8e4da }); const t = c.any([p.b!, 0xd08a2a, 0x8a2f4a, 0x1f6b6b, BLACK]); c.put('turban', t); c.shoes([['slides', 3], ['sandals', 1]]); if (c.is(0.6)) c.put('studs', 0, { c: 0xd2a94a }); }
      else { c.put(c.pick([['tee_over', 2], ['tank', 1], ['polo', 1], ['jersey', 1]]), c.of(TEES), { t: 0xd8d4c8 }); if (c.is(0.7)) c.jeans([['jeans_straight', 2], ['jorts', 1]]); else c.put('shorts_mesh', BLACK, { t: WHITE }); if (c.is(0.55)) c.put('apron', c.any([0x27406b, 0x5a2430, 0x3a3a3a]), { t: 0xe8e4da }); c.shoes([['slides', 3], ['pam', 2]]); if (c.is(0.35)) c.put('cap', c.any([0x5a2a2a, BLACK]), { b: BLACK }); } break;
    case 'guard': c.put('shirt_guard', 0x6f8fb0, { t: 0x1a2236 }); c.put('trousers_office', 0x1a2030, { t: 0x0f1013 }); c.shoes([['derby', 1]]); c.wear[c.wear.length - 1].a = 0x101012; c.put('cap', 0x1a2030, { b: 0x101420, gloss: 0.1 }); if (f) c.hair = 'flat'; break;
    case 'cleaner': c.put(f ? 'shirt_guard' : 'coverall_top', c.any([0x2f6a5a, 0xc56a2a, 0x3a5a8a]), { t: 0xd9dcd6 }); c.put(f ? 'skirt_midi' : 'trousers_office', 0x33383a, { t: 0x33383a }); c.shoes([['canvas', 1], ['slides', 1]]); if (f) c.put('turban', c.any([0x5a2430, 0x27406b, BLACK])); else if (c.is(0.5)) c.put('cap', 0x33383a, { b: 0x33383a }); break;
    case 'elder': if (f) { nativeWoman(c, true); c.hair = 'low_cut'; } else { nativeMan(c, true); c.hair = c.any(['receding', 'low_cut']); c.beard = c.is(0.6) ? [c.any([3, 4, 7]), 1] : undefined; } c.grey = true; if (c.is(0.6)) c.put('glasses', 0x9a7a3c, { gloss: 0.7 }); break;
    default:
  }
}

const RAINCOATS: Odds<[string, number, number]> = [[['raincoat_long', 0x3f4a34, 0xd4d8da], 2], [['raincoat_long', NAVY, 0xd4d8da], 1.2], [['raincoat_long', 0xd9b020, 0xd4d8da], 0.8], [['raincoat_nylon', 0xe8d45a, 0xf4efc8], 1.6], [['raincoat_nylon', 0xe39ab4, 0xf6dbe5], 1.4], [['raincoat_nylon', 0x8fc0dc, 0xdcedf6], 1.8]];

/** Makes up a person of this kind. The same seed and setting always give the same one. */
export function cast(role: Role, sex: Sex, seed: number, setting: Setting = {}): Spec {
  const r = dice(seed), c = new Casting(sex, r, setting), f = sex === 'female', young = role === 'student' || role === 'press'; for (let i = 0; i < 3; i++) r();
  if (young) { f ? c.womensHair() : c.mensHair(); if (role === 'press') { c.put('shirt_tuck', PRESS[setting.day ?? 2] ?? WHITE, { t: 0xe8e6e0 }); if (f && c.is(0.55)) c.put('skirt_pencil', BLACK, { t: BLACK }); else c.slacks([['trousers_office', 1]], BLACK); c.shoes([['loafer', 2], ['derby', f ? 0 : 2], ['flats', f ? 2 : 0]]); c.lanyard(); } else f ? womanStudent(c) : manStudent(c); } else grown(c, role);
  if ((setting.rain ?? 0) > 0.05 && role !== 'guard' && !c.has('agbada', 'boubou') && c.is(0.3)) { const [id, a, t] = c.of(RAINCOATS); c.wear = c.wear.filter((w) => !/^(hijab|khimar|cap|bucket|beanie|fila|kufi|turban|gele|headband|headphones|shades_up|lanyard)/.test(w.id)); c.put(id, a, { t, gloss: id === 'raincoat_nylon' ? 0.75 : 0.5 }); c.hair = 'flat'; }
  if (c.has('cap', 'bucket', 'beanie', 'fila', 'kufi', 'turban', 'gele', 'bonnet')) c.hair = 'flat'; if (c.has('headband') && !LAID.has(c.hair)) c.hair = 'high_puff'; if (c.has('shades_up') && /afro|puff|bun|half/.test(c.hair)) c.wear = c.wear.filter((w) => w.id !== 'shades_up');
  if (c.has('shirt_tuck', 'shirt_short', 'shirt_out', 'shirt_wide', 'shirt_dress', 'polo', 'hoodie', 'senator', 'kaftan', 'agbada', 'abaya', 'hijab', 'khimar')) c.wear = c.wear.filter((w) => !/^(chain|beads$)/.test(w.id)); // nothing round the neck over a collar
  // one body each: most near the middle, some thin, some heavy, some strong or curvy
  const b = r(), adult = !young, build = [0, 0, 0]; if (adult) { if (b < 0.55) build[1] = c.between(0.25, 0.95); else if (b < 0.7) build[0] = c.between(0.3, 0.8); else build[2] = c.between(0.2, 0.6); } else if (b < 0.26) build[0] = c.between(0.4, 1); else if (b < 0.42) build[1] = c.between(0.2, 0.75); else if (b < 0.72) build[2] = c.between(0.25, f ? 0.85 : 0.9); else { build[0] = c.between(0, 0.3); build[2] = c.between(0, 0.25); }
  const elder = role === 'elder', old = elder || (adult && c.is(0.35)), n = 12, g = f ? 4 : 5, senior = f ? 2 : 3, face = (): number => (young ? Math.floor(r() * n) : old ? n + senior + Math.floor(r() * (g - senior)) : c.is(0.55) ? n + Math.floor(r() * senior) : Math.floor(r() * n)), one = face(), two = face(), tall = f ? 1.645 : 1.745, height = Math.max(tall - 0.13, Math.min(tall + 0.15, tall + (r() + r() + r() - 1.5) * 0.13)) - (elder ? 0.03 : 0);
  if (c.grey || (adult && old && c.is(0.7))) c.hairColor = c.any([0x77736d, 0x9a958d, 0x5a5550]);
  const skin = c.of(SKIN), natural = f ? tint(c.lips, skin, 0.3) : tint(skin, 0x8a4038, 0.38);
  return { sex, height, build, face: [one, two, c.between(0, 0.5)], old, skin, lips: natural, liner: c.liner, shine: c.shine, brow: Math.floor(r() * 4), browColor: c.grey ? 0x4a4640 : 0x120d0a, beard: c.beard, makeup: f ? c.makeup : undefined, nails: c.nails, hair: { id: c.hair, color: c.hairColor, tip: c.tip, second: c.second }, wear: c.wear.filter((w) => w.id) };
}
