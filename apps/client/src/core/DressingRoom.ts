import * as THREE from 'three';
import { CLOSET, garment, leadSpec, owned, START, styleOf, TAB_NAMES, TABS, type Lead, type Tab, type Worn } from '../gameplay/Closet';
import { BAGS, CARRIES, statusName, WARDROBE, type BagKind } from '../gameplay/Wardrobe';
import type { DressingPanel, Row } from '../ui/DressingPanel';
import { clamp, damp } from './math';
import type { FollowCamera } from '../render/FollowCamera';
import type { Humanoid } from '../actors/Humanoid';
import type { Input } from './Input';

export interface Outfit { name: string; worn: Worn }
/** how many of their own outfits a lead can keep */
export const MOST_OUTFITS = 10;
const ALL = [...TABS, 'bags'] as const; export type Section = (typeof ALL)[number];
/** What the camera shows for each section: the middle of the picture (share of the lead's height) and how much of them fits in it (m). */
const VIEW: Record<Section, [number, number]> = { sets: [0.5, 2.15], top: [0.72, 1.05], bottom: [0.33, 1.25], jacket: [0.7, 1.1], shoes: [0.06, 0.62], hair: [0.925, 0.5], face: [0.915, 0.34], hat: [0.94, 0.5], eyes: [0.92, 0.38], jewellery: [0.8, 0.7], bags: [0.6, 1.5] };

export interface DressingHost {
  gender: Lead; money: number;
  worn: Worn; closet: string[]; outfits: Outfit[];
  bag: BagKind | null; bags: BagKind[];
  person: Humanoid; cam: FollowCamera; input: Input;
  tick(loud: boolean): void; say(html: string): void;
  /** the bag in hand changed */
  carry(): void;
  /** the lead leaves the mirror */
  done(): void;
}

const same = (a: Worn, b: Worn) => Object.keys({ ...a, ...b }).every((k) => a[k as keyof Worn] === b[k as keyof Worn]);
/** Everything an outfit leaves open comes from what the lead arrived with, but hair, face and extras stay as they are. */
export function putOn(outfit: Worn, now: Worn): Worn { return { ...now, jacket: 'no-layer', ...outfit }; }
/** One piece on: a bottom takes a dress off, and a dress makes the bottom not matter. */
export function change(g: Lead, now: Worn, tab: Exclude<Tab, 'sets'>, id: string): Worn {
  const next = { ...now, [tab]: id }; if (tab === 'bottom' && garment(g, 'top', now.top)?.whole) next.top = START[g].top; return next;
}

/**
 * In front of the wardrobe: whatever the marker is on is tried on at once, and Enter keeps it (or buys it first).
 * The camera goes to the part that changes; the mouse turns the lead round.
 */
export class DressingRoom {
  open = false;
  private tab = 0; private sel = 0; private trying: Worn = {}; private turn = 0; private spin = 0; private zoom = 1; private wait = 0;
  private at = new THREE.Vector3(); private ahead = 0;
  private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private fov = 40;
  constructor(private host: DressingHost, private panel: DressingPanel) {}

  /** `at`: where the lead stands; `yaw`: the way they face, with the camera in front of them. */
  start(at: THREE.Vector3, yaw: number, section: Section = 'sets') {
    this.open = true; this.at.copy(at); this.ahead = yaw; this.spin = this.turn = 0; this.zoom = 1; this.trying = { ...this.host.worn }; this.go(section); this.aim(1);
    if (this.host.person.person) this.host.person.person.hold = true;
  }
  stop() {
    if (!this.open) return; this.open = false; this.show(this.host.worn); this.panel.hide(); this.host.cam.photo = null; if (this.host.person.person) this.host.person.person.hold = false; this.host.done();
  }

  get section() { return ALL[this.tab]; }
  private go(s: Section) { this.tab = ALL.indexOf(s); this.show(this.host.worn); const r = this.rows(); this.sel = Math.max(0, r.findIndex((x) => x.on)); this.zoom = 1; }

  /** What the panel lists in this section, and what choosing each line does. */
  private rows(): (Row & { worn?: Worn; bag?: BagKind | null; pick(): void })[] {
    const h = this.host, g = h.gender, s = this.section, wear = (w: Worn, name: string) => { h.worn = w; h.tick(true); h.say(`You are wearing <b>${name}</b>.`); };
    if (s === 'sets') return [
      ...WARDROBE[g].map((o) => { const w = putOn(o.worn, h.worn); return { label: o.name, desc: o.desc, right: '', on: same(w, h.worn), chips: this.chips(w), worn: w, pick: () => wear(w, o.name) }; }),
      ...h.outfits.map((o, i) => { const w = { ...START[g], ...o.worn }; return { label: o.name, desc: `${this.words(w)} Press X to throw it out of the list.`, right: 'Yours', on: same(w, { ...START[g], ...h.worn }), chips: this.chips(w), worn: w, mine: i, pick: () => wear(w, o.name) }; }),
      ...(h.outfits.length < MOST_OUTFITS ? [{ label: 'Save what you have on', desc: `${this.words(h.worn)} You can keep ${MOST_OUTFITS} outfits of your own.`, right: '+', on: false, chips: [], pick: () => this.keep() }] : []),
    ];
    if (s === 'bags') return [
      { label: 'No bag', desc: 'Hands free.', right: '', on: !h.bag, chips: [], bag: null, pick: () => { h.bag = null; h.tick(true); h.carry(); } },
      ...CARRIES[g].all.map((b) => { const it = BAGS[b], mine = h.bags.includes(b); return { label: it.name, desc: it.desc, right: h.bag === b ? '' : mine ? 'Yours' : this.naira(it.price), on: h.bag === b, chips: [it.color], bag: b, pick: () => { if (!mine && !this.pay(it.price, it.name)) return; if (!mine) h.bags.push(b); h.bag = b; h.tick(true); h.carry(); } }; }),
    ];
    const has = owned(g, h.closet), list = CLOSET[g].filter((x) => x.tab === s), cut = s === 'hair' || s === 'face';
    return list.map((x) => {
      const mine = has(x), w = change(g, h.worn, s, x.id), on = (h.worn[s] ?? START[g][s]) === x.id;
      return { label: x.name, desc: x.desc, right: on ? '' : mine ? (cut ? '' : 'Yours') : this.naira(x.price), on, chips: this.colours(x.wear?.[0], x.hair, x.face?.lips), worn: w, pick: () => {
        if (!mine) { if (!this.pay(x.price, x.name)) return; h.closet.push(`${x.tab}:${x.id}`); }
        wear(w, x.name);
      } };
    });
  }
  private naira(n: number) { return '₦' + n.toLocaleString(); }
  private pay(price: number, name: string) { const h = this.host; if (h.money < price) { h.tick(false); h.say(`You need <b>${this.naira(price - h.money)}</b> more for this: ${name}.`); return false; } h.money -= price; return true; }
  private colours(w?: { a: number; b?: number; print?: string }, hair?: { color: number; tip?: number }, lips?: number) { return w ? (w.print && w.b !== undefined ? [w.a, w.b] : [w.a]) : hair ? (hair.tip === undefined ? [hair.color] : [hair.color, hair.tip]) : lips !== undefined ? [lips] : []; }
  private chips(w: Worn) { const g = this.host.gender, top = garment(g, 'top', w.top); return [top, ...(top?.whole ? [] : [garment(g, 'bottom', w.bottom)]), garment(g, 'shoes', w.shoes)].map((x) => x?.wear?.at(-1)?.a).filter((c): c is number => c !== undefined); }
  private words(w: Worn) { const g = this.host.gender, n = (t: Exclude<Tab, 'sets'>) => garment(g, t, w[t] ?? START[g][t])?.name, top = garment(g, 'top', w.top ?? START[g].top); return `${[top?.name, ...(top?.whole ? [] : [n('bottom')]), n('shoes')].filter(Boolean).join(', ')}.`; }
  private keep() {
    const h = this.host; if (h.outfits.some((o) => same({ ...START[h.gender], ...o.worn }, { ...START[h.gender], ...h.worn }))) { h.say('You have saved this one already.'); return; }
    let n = 1; while (h.outfits.some((o) => o.name === `Your outfit ${n}`)) n++; h.outfits.push({ name: `Your outfit ${n}`, worn: { ...h.worn } }); h.tick(true); h.say(`Saved as <b>Your outfit ${n}</b>.`);
  }

  private show(w: Worn) { if (same(w, this.trying)) return; this.trying = { ...w }; this.wait = 0.06; }

  /** The keys, once per step of the simulation. */
  keys() {
    if (!this.open) return; const i = this.host.input, h = this.host;
    let rows = this.rows(); const n = rows.length, was = `${this.tab}|${this.sel}`;
    if (i.wasPressed('ArrowLeft')) this.go(ALL[(this.tab + ALL.length - 1) % ALL.length]); else if (i.wasPressed('ArrowRight') || i.wasPressed('Tab')) this.go(ALL[(this.tab + 1) % ALL.length]);
    else if (i.wasPressed('ArrowUp')) this.sel = (this.sel + n - 1) % n; else if (i.wasPressed('ArrowDown')) this.sel = (this.sel + 1) % n;
    else if (i.wasPressed('KeyE') || i.wasPressed('Enter')) { i.consume('KeyE'); i.consume('Enter'); rows[this.sel]?.pick(); }
    else if (i.wasPressed('KeyX') && this.section === 'sets') { const k = (rows[this.sel] as { mine?: number })?.mine; if (k !== undefined) { h.outfits.splice(k, 1); this.sel = Math.min(this.sel, n - 2); h.tick(false); } }
    else if (i.wasPressed('Backspace') || i.wasPressed('KeyQ')) { this.stop(); return; }
    if (`${this.tab}|${this.sel}` !== was) h.tick(false);
    rows = this.rows(); this.sel = clamp(this.sel, 0, rows.length - 1); this.show(rows[this.sel].worn ?? h.worn);
  }

  /** Clothes, mouse, camera and list, once per picture. */
  update(dt: number) {
    if (!this.open) return; const i = this.host.input, h = this.host, rows = this.rows();
    if (this.wait > 0 && (this.wait -= dt) <= 0) void h.person.redress(leadSpec(h.gender, this.trying)); // held-down arrows do not dress the lead twenty times
    this.spin -= i.mouseDX * 0.008; this.spin += ((i.isDown('KeyD') ? 1 : 0) - (i.isDown('KeyA') ? 1 : 0)) * dt * 2.4; this.turn += (this.spin - this.turn) * damp(10, dt); this.zoom = clamp(this.zoom * (1 + i.wheel * 0.08), 0.55, 1.5);
    h.person.yaw = this.ahead + 0.28 + this.turn; this.aim(damp(6, dt));
    this.panel.draw({ tabs: ALL.map((s) => (s === 'bags' ? 'Bags' : TAB_NAMES[s as Tab])), tab: this.tab, rows, sel: this.sel, money: this.naira(h.money), style: styleOf(h.gender, this.trying), word: statusName(styleOf(h.gender, this.trying) / 5.5) });
  }

  /** The camera in front of the lead, at the height of what is being changed, with them on the right of the picture beside the list. */
  private aim(k: number) {
    const [mid, tall] = VIEW[this.section], size = tall * this.zoom, far = clamp(size * 1.75, 0.95, 2.35), y = this.at.y + mid * (this.host.gender === 'male' ? 1.8 : 1.7), f = new THREE.Vector3(Math.sin(this.ahead), 0, Math.cos(this.ahead)), side = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(-size * 0.34);
    const eye = this.at.clone().addScaledVector(f, far).add(side).setY(y + far * 0.05), look = this.at.clone().add(side).setY(y), fov = THREE.MathUtils.radToDeg(2 * Math.atan(size / 2 / far));
    this.eye.lerp(eye, k); this.look.lerp(look, k); this.fov += (fov - this.fov) * k; this.host.cam.photo = { pos: this.eye.clone(), look: this.look.clone(), fov: this.fov };
  }
}
