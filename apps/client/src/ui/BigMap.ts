import type { Input } from '../core/Input';
import type { Guide, Target } from '../core/Guide';
import { metres } from '../core/names';
import { clamp, damp, pointInPolygon } from '../core/math';
import { drawIcon, iconSvg, KINDS, TINT, type Kind } from './MapIcons';
import type { MapPlace } from './MapPlaces';
import { fit, hold, INK, MapSheet, Room, toScreen, toWorld, wrap, type View } from './MapSheet';

export interface MapState {
  /** the player, and which way they are facing */
  me: { x: number; z: number; yaw: number };
  /** what always stands there, and what is there just now: missions, people to meet, the next class, your room */
  places: MapPlace[];
  own: Guide; job: Guide;
  /** the areas nobody has shown you yet */
  closed: Set<string>;
  dots: { x: number; z: number; color: string }[];
}

/** Closest the map goes (pixels a metre). */
const CLOSEST = 4;
/** Names of buildings, of smaller areas and of roads come in at these scales. */
const NAMES = 1.05, SMALL = 0.6, STREETS = 0.8;
/** These are never left out, however full or dark the map is there. */
const ALWAYS: Kind[] = ['mission', 'person', 'class', 'target', 'home'];
/** What the parts of the school are, on the card. */
const LAND: Record<string, string> = { gate: 'Gate', school: 'School', homes: 'Homes', green: 'Open field', sport: 'Sport', works: 'Building site', student: 'Student life', college: 'College', farm: 'Farm land', office: 'Offices', health: 'Health' };
const FONT = (weight: number, px: number, face = 'Inter') => `${weight} ${px}px "${face}", Arial, sans-serif`;

/**
 * The map (M). As in the games it learns from: dark, plain, only the school and the streets where students live, white signs,
 * and colour for nothing but you, your target and your mission. A click sets the target; a legend explains the signs that are there.
 */
export class BigMap {
  open = false;
  /** the player set a target, or took it away */
  onTarget: (t: Target | null) => void = () => {};
  private el = document.createElement('div');
  private canvas: HTMLCanvasElement;
  private view: View = { x: 0, z: 0, s: 0, w: 1, h: 1 };
  private goal: View = { ...this.view };
  /** the scale that shows everything */
  private all = 0.3;
  private pointer = { x: -1, y: -1, drag: null as { x: number; y: number; far: boolean } | null };
  private legend = localStorage.getItem('cta.map.legend') !== 'off';
  private rows = ''; private cardKey = ''; private keysKey = '';
  /** the place picked in the legend, until the pointer moves */
  private picked: MapPlace | null = null;
  private pickN: Partial<Record<Kind, number>> = {};
  private since = 0;
  private state!: MapState;
  /** where the legend, the card, the keys and the status panel are: no names go there */
  private over: DOMRect[] | null = null;

  constructor(private root: HTMLElement, private sheet: MapSheet) {
    this.el.id = 'bigmap';
    this.el.innerHTML = `<canvas></canvas>
      <div class="map-side"><h2>LASUSTECH</h2><p>Ikorodu campus</p><div class="map-legend"></div></div>
      <div class="map-cross"></div><div class="map-card" aria-live="polite"></div><div class="map-keys"></div>`;
    root.appendChild(this.el);
    const c = this.canvas = this.el.querySelector('canvas')!;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { if (e.button) return; c.setPointerCapture(e.pointerId); this.move(e); this.pointer.drag = { x: e.clientX, y: e.clientY, far: false }; });
    c.addEventListener('pointermove', (e) => {
      const d = this.pointer.drag;
      if (d) {
        if (!d.far && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
        d.far = true; this.el.classList.add('drag');
        for (const v of [this.view, this.goal]) { v.x -= (e.clientX - d.x) / v.s; v.z -= (e.clientY - d.y) / v.s; hold(v, this.sheet.box, 0, 99); }
        d.x = e.clientX; d.y = e.clientY;
      } else this.picked = null;
      this.move(e);
    });
    c.addEventListener('pointerup', (e) => {
      if (e.button === 2) { this.set(null); return; }
      const d = this.pointer.drag; this.pointer.drag = null; this.el.classList.remove('drag');
      if (d && !d.far) this.choose();
    });
    c.addEventListener('pointercancel', () => { this.pointer.drag = null; this.el.classList.remove('drag'); });
    c.addEventListener('pointerleave', () => { if (!this.pointer.drag) this.pointer.x = -1; });
    this.el.querySelector('.map-legend')!.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) { this.jump(b.dataset.k as Kind); b.blur(); } });
  }
  private move(e: PointerEvent) { this.pointer.x = e.clientX; this.pointer.y = e.clientY; }

  show(on: boolean, me = { x: 0, z: 0 }) {
    this.open = on; this.el.style.display = on ? 'block' : 'none'; document.body.classList.toggle('map-open', on);
    if (!on) return;
    this.since = 0; this.over = null; this.picked = null; this.pointer.x = -1; this.pointer.drag = null; this.size();
    if (this.goal.s > this.all * 1.3) { this.goal.x = me.x; this.goal.z = me.z; hold(this.goal, this.sheet.box, this.all, CLOSEST); this.view = { ...this.goal }; }
  }
  /** Fits the picture to the window, and the school to the picture the first time. */
  private size() {
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2), whole = fit(this.sheet.box, w, h, [w > 900 ? 215 : 20, 34, 34, 56]);
    if (this.canvas.width !== Math.round(w * r) || this.canvas.height !== Math.round(h * r)) { this.canvas.width = Math.round(w * r); this.canvas.height = Math.round(h * r); this.over = null; }
    const seen = !this.goal.s || this.goal.s <= this.all * 1.001; this.all = whole.s;
    if (seen) this.goal = whole; else { this.goal.w = w; this.goal.h = h; }
    if (!this.view.s) this.view = { ...this.goal }; this.view.w = w; this.view.h = h;
  }

  /** The nearest sign of a kind, and with every further click the next one. */
  private jump(k: Kind) {
    const { me } = this.state, all = this.shown(this.state).filter((p) => p.kind === k).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)); if (!all.length) return;
    const n = this.pickN[k] = ((this.pickN[k] ?? -1) + 1) % all.length, p = this.picked = all[n];
    this.goal.x = p.x; this.goal.z = p.z; this.goal.s = Math.max(this.goal.s, Math.min(1.5, CLOSEST)); this.pointer.x = -1;
  }
  private zoom(f: number, sx: number, sy: number) {
    const g = this.goal, at = toWorld(g, sx, sy); g.s = clamp(g.s * f, this.all, CLOSEST);
    if (g.s <= this.all * 1.001) { this.goal = fit(this.sheet.box, g.w, g.h, [g.w > 900 ? 215 : 20, 34, 34, 56]); return; } // all the way out: the whole school again
    g.x = at.x - (sx - g.w / 2) / g.s; g.z = at.z - (sy - g.h / 2) / g.s; hold(g, this.sheet.box, this.all, CLOSEST);
  }

  /** What the game knows about, less what nobody has shown the player yet. */
  private shown(s: MapState) { return s.places.filter((p) => p.kind === 'gate' || ALWAYS.includes(p.kind) || !s.closed.has(this.sheet.world.regions.at(p.x, p.z).id)); }

  /** What is under the pointer: a sign, a building, a street or a part of the school. */
  private under(x: number, y: number): { place?: MapPlace; name: string; line: string; about?: string; kind?: Kind; to: Target; area: string } | null {
    const v = this.view, s = this.state, w = toWorld(v, x, y), { world } = this.sheet;
    let best: MapPlace | undefined, bd = 17;
    for (const p of this.shown(s)) if (v.s >= p.from || p === this.picked) { const [a, b] = toScreen(v, p.x, p.z), d = Math.hypot(a - x, b - y - (p.kind === 'target' ? -10 : 0)); if (d < bd) { bd = d; best = p; } }
    const area = world.regions.at(best?.x ?? w.x, best?.z ?? w.z), shut = s.closed.has(area.id);
    best ??= shut ? undefined : this.shown(s).find((p) => p.ring && pointInPolygon(w.x, w.z, p.ring));
    if (best) return { place: best, name: best.name, line: [KINDS[best.kind], area.name].find((l) => l !== best!.name && l !== KINDS.building) ?? '', about: best.about, kind: best.kind, to: { ...best.to, name: best.name }, area: area.id };
    if (!this.sheet.holds(w.x, w.z)) return null;
    const about = shut ? 'You don\'t know your way around here yet. Meet somebody from this part of the school.' : undefined;
    const b = world.buildings.find((q) => Math.abs(q.center[0] - w.x) < 90 && Math.abs(q.center[1] - w.z) < 90 && pointInPolygon(w.x, w.z, q.pts));
    if (b) return { name: 'Building', line: area.name, about, to: { ...w, name: area.name, r: 12 + Math.sqrt(b.area) / 2 }, area: area.id };
    const street = world.roads.nameAt(w.x, w.z);
    return { name: street ?? area.name, line: street ? area.name : LAND[area.kind ?? ''] ?? '', about, to: { ...w, name: street ?? area.name }, area: area.id };
  }

  /** A click: sets the target there, or takes it away again. */
  private choose() {
    const u = this.under(this.pointer.x, this.pointer.y); if (!u) return;
    this.picked = null; this.set(u.kind === 'target' ? null : u.to);
  }
  private set(t: Target | null) { if (t || this.state.own.to) this.onTarget(t); }

  frame(dt: number, input: Input, s: MapState) {
    this.state = s; this.since += dt; this.size();
    if (document.body.classList.contains('pad')) { if (input.stick.x || input.stick.z) this.picked = null; this.pointer.x = this.goal.w / 2; this.pointer.y = this.goal.h / 2; } // a pad points with the middle of the picture
    const v = this.view, g = this.goal, mid = { x: this.pointer.x < 0 ? g.w / 2 : this.pointer.x, y: this.pointer.x < 0 ? g.h / 2 : this.pointer.y };
    if (input.wheel) this.zoom(1.28 ** -input.wheel, mid.x, mid.y);
    const more = (input.isDown('Equal') || input.isDown('NumpadAdd') ? 1 : 0) - (input.isDown('Minus') || input.isDown('NumpadSubtract') ? 1 : 0); if (more) this.zoom(1 + more * dt * 1.8, g.w / 2, g.h / 2);
    const px = input.axis('KeyA', 'KeyD') + input.axis('ArrowLeft', 'ArrowRight') + input.stick.x, pz = input.axis('KeyW', 'KeyS') + input.axis('ArrowUp', 'ArrowDown') - input.stick.z;
    if (px || pz) { g.x += (px * dt * 620) / g.s; g.z += (pz * dt * 620) / g.s; hold(g, this.sheet.box, this.all, CLOSEST); }
    if (input.wasPressed('KeyL')) { this.legend = !this.legend; this.rows = ''; localStorage.setItem('cta.map.legend', this.legend ? 'on' : 'off'); }
    if (input.wasPressed('Space')) { this.picked = null; g.x = s.me.x; g.z = s.me.z; g.s = Math.max(g.s, 1.2); hold(g, this.sheet.box, this.all, CLOSEST); this.since = 0; }
    if (input.wasPressed('Enter') || input.wasPressed('KeyE')) { if (this.picked) this.set({ ...this.picked.to, name: this.picked.name }); else if (this.pointer.x >= 0) this.choose(); }
    if (input.wasPressed('Backspace') || input.wasPressed('Delete')) this.set(null);
    input.endFrame();
    // the point a zoom turns about stays put while metres a pixel, and not pixels a metre, go evenly from one to the other
    const k = damp(13, dt); v.x += (g.x - v.x) * k; v.z += (g.z - v.z) * k; v.s = 1 / (1 / v.s + (1 / g.s - 1 / v.s) * k);
    this.paint(s);
  }

  private paint(s: MapState) {
    const { sheet, view: v } = this, c = this.canvas.getContext('2d')!, r = this.canvas.width / v.w, out = !sheet.holds(s.me.x, s.me.z);
    const u = this.pointer.drag?.far ? null : this.picked ? { name: this.picked.name, line: KINDS[this.picked.kind] === this.picked.name ? '' : KINDS[this.picked.kind], about: this.picked.about, kind: this.picked.kind, place: this.picked, to: this.picked.to, area: '' } : this.pointer.x >= 0 ? this.under(this.pointer.x, this.pointer.y) : null;
    this.el.classList.toggle('over', !!u?.place);
    c.setTransform(r, 0, 0, r, 0, 0);
    sheet.paint(c, v, { town: out, closed: s.closed, hot: u && !u.place ? u.area : '' });
    sheet.way(c, v, s.job.path, INK.job, 5); sheet.way(c, v, s.own.path, INK.own, 3.5);
    for (const d of s.dots) { const [x, y] = toScreen(v, d.x, d.z); c.fillStyle = INK.rim; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.fillStyle = d.color; c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill(); }

    // signs first; then names, each only where there is room for it
    const room = new Room(), size = clamp(15 + v.s * 5, 16, 24), here = this.shown(s).filter((p) => v.s >= p.from || p === this.picked), rank = Object.keys(KINDS);
    this.over ??= [...this.root.querySelectorAll('.map-side h2, .map-legend, .map-card.on, .map-keys, .status, #objective')].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
    for (const b of this.over) room.take(b.x + b.width / 2, b.y + b.height / 2, b.width + 10, b.height + 10, true);
    const [mx, my] = toScreen(v, s.me.x, s.me.z); room.take(mx, my, 24, 24, true);
    // where signs crowd, the important ones stay
    const signs = here.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind)).filter((p) => {
      const [x, y] = toScreen(v, p.x, p.z), box = size * (p.kind === 'building' ? 0.5 : 0.85); if (x < -30 || y < -30 || x > v.w + 30 || y > v.h + 30) return false;
      return room.take(x, y - (p.kind === 'target' ? size * 0.5 : 0), box, box, p === u?.place || ALWAYS.includes(p.kind));
    });
    for (const p of [...signs].reverse()) {
      const [x, y] = toScreen(v, p.x, p.z), big = p === u?.place ? 1.25 : 1;
      if (p.kind === 'mission') { const t = (this.since * 0.7) % 1; c.strokeStyle = `rgba(242, 194, 0, ${(1 - t) * 0.7})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, size * 0.4 + t * 16, 0, 7); c.stroke(); }
      drawIcon(c, p.kind, x, y, size * big * (p.kind === 'building' ? 0.7 : p.kind === 'mission' ? 0.75 : p.kind === 'target' ? 1.3 : 1), p.letter);
    }
    const t = 1 - Math.exp(-this.since * 3); if (t < 0.98) { c.strokeStyle = `rgba(255, 255, 255, ${1 - t})`; c.lineWidth = 2; c.beginPath(); c.arc(mx, my, 12 + t * 60, 0, 7); c.stroke(); } // here you are
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const said = new Set<string>();
    for (const p of signs) {
      const always = p === u?.place || p.kind === 'mission' || p.kind === 'target' || p.kind === 'person'; if (!always && v.s < NAMES || said.has(p.name)) continue;
      const [x, y] = toScreen(v, p.x, p.z), tint = always && p !== u?.place ? TINT[p.kind] : undefined;
      if (this.word(c, room, wrap(p.name, 20), x, y, 12.5, FONT(600, 12.5), tint ?? INK.text, 0, p.kind === 'target' ? [[0, 12], [0, -size * 1.4 - 10]] : [[0, size * 0.5 + 11], [0, -size * 0.5 - 11]], always)) said.add(p.name);
    }
    for (const { region, at, size: area } of sheet.names) {
      if (!region.big && v.s < SMALL || said.has(region.name)) continue;
      const [x, y] = toScreen(v, ...at), shut = s.closed.has(region.id); if (x < -80 || y < -30 || x > v.w + 80 || y > v.h + 30) continue;
      const px = clamp(Math.sqrt(area) * v.s * 0.115, 12, 21); c.letterSpacing = '1.4px';
      this.word(c, room, wrap(region.name.toUpperCase(), 14), x, y, px, FONT(700, px, 'Barlow Condensed'), shut ? 'rgba(244, 241, 232, .4)' : 'rgba(244, 241, 232, .74)', 0, [[0, 0], [0, 20], [0, -20], [0, 36], [0, -36]]);
    }
    c.letterSpacing = '0.4px';
    if (v.s >= STREETS) for (const q of sheet.roads) {
      const [a, b] = q.line!, [x0, y0] = toScreen(v, ...a), [x1, y1] = toScreen(v, ...b), way = x1 < x0 ? -1 : 1, turn = Math.atan2((y1 - y0) * way, (x1 - x0) * way);
      c.font = FONT(500, 11); if (Math.hypot(x1 - x0, y1 - y0) < c.measureText(q.name).width + 14) continue;
      this.word(c, room, [q.name], (x0 + x1) / 2, (y0 + y1) / 2, 11, FONT(500, 11), 'rgba(244, 241, 232, .82)', turn, [[0, 0]]);
    }
    c.letterSpacing = '0px';
    sheet.arrow(c, mx, my, Math.PI - s.me.yaw, 21);
    this.words(s, u);
  }

  /** Writes a name in the first of `spots` that is free. */
  private word(c: CanvasRenderingContext2D, room: Room, lines: string[], x: number, y: number, px: number, font: string, colour: string, turn: number, spots: [number, number][], force = false) {
    c.font = font; const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 6, h = lines.length * px * 1.12 + 3, a = Math.abs(Math.cos(turn)), b = Math.abs(Math.sin(turn));
    const grow = (dy: number) => (lines.length > 1 && dy ? Math.sign(dy) * px * 0.56 : 0), at = spots.find(([dx, dy]) => room.take(x + dx, y + dy + grow(dy), w * a + h * b, w * b + h * a)) ?? (force ? spots[0] : null); if (!at) return false;
    if (force) room.take(x + at[0], y + at[1] + grow(at[1]), w, h, true);
    c.save(); c.translate(x + at[0], y + at[1] + grow(at[1])); c.rotate(turn); c.lineWidth = 3.2; c.strokeStyle = INK.rim; c.fillStyle = colour;
    lines.forEach((l, i) => { const dy = (i - (lines.length - 1) / 2) * px * 1.12; c.strokeText(l, 0, dy); c.fillText(l, 0, dy); }); c.restore();
    return true;
  }

  /** The legend, the card and the keys: only touched when they change. */
  private words(s: MapState, u: ReturnType<BigMap['under']>) {
    const kinds = new Set(this.shown(s).map((p) => p.kind)), rows = this.legend ? (Object.keys(KINDS) as Kind[]).filter((k) => kinds.has(k) && k !== 'building') : [];
    if (this.rows !== `${this.legend}${rows}`) { this.rows = `${this.legend}${rows}`; this.over = null; this.el.querySelector('.map-legend')!.innerHTML = rows.map((k) => `<button data-k="${k}" title="Show the nearest">${iconSvg(k, 17)}${KINDS[k]}</button>`).join(''); }
    const far = (p: { x: number; z: number }) => metres(Math.hypot(p.x - s.me.x, p.z - s.me.z));
    const card = u ? [u.kind ? iconSvg(u.kind, 20) : '', u.name, [u.line, far(u.to)].filter(Boolean).join(' · '), u.about ?? '']
      : s.own.to ? [iconSvg('target', 20), s.own.to.name ?? 'Your target', `Your target · ${metres(s.own.left(s.me.x, s.me.z))} to go`, ''] : null;
    const key = card?.join('|') ?? '';
    if (key !== this.cardKey) { this.cardKey = key; this.over = null; const e = this.el.querySelector('.map-card')!; e.classList.toggle('on', !!card); if (card) e.innerHTML = `<h3>${card[0]}<span>${card[1]}</span></h3><div>${card[2]}</div>${card[3] ? `<p>${card[3]}</p>` : ''}`; }
    const keys = `${this.picked ? '<span><kbd>E</kbd> Set target</span>' : `<span><kbd>Click</kbd> ${u?.kind === 'target' ? 'Remove target' : 'Set target'}</span>`}${s.own.to && u?.kind !== 'target' ? '<span><kbd>Right click</kbd> Remove target</span>' : ''}<span><kbd>Wheel</kbd> Zoom</span><span><kbd>Space</kbd> Where am I?</span><span><kbd>L</kbd> Legend</span><span><kbd>M</kbd> Close</span>`;
    if (keys !== this.keysKey) { this.keysKey = keys; this.over = null; this.el.querySelector('.map-keys')!.innerHTML = keys; }
  }
}
