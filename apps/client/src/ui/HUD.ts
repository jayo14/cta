import type { OSMWorld } from '../world/OSMWorld';
import { WORLD_HALF } from '../world/OSMWorld';

/**
 * DOM heads-up display. Hierarchy, most important first: the road and the player, then the radar, then the
 * status panel (money, wanted level, clock). A vehicle's name comes up for a moment on getting in; its speed is
 * on its own dashboard, never on the screen. Prompts appear only when they apply;
 * the full control list lives on a screen (F1), not on the play field.
 */
type Blip = { x: number; z: number; color: string; size?: number };

/** Controls, grouped for the F1 screen and the pause menu. */
export const CONTROL_GROUPS: { title: string; rows: [string, string][] }[] = [
  { title: 'On foot', rows: [
    ['W A S D', 'Move'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['X', 'Walk'],
    ['LMB', 'Attack or shoot'], ['RMB  /  R', 'Aim'], ['Q', 'Reload pistol, or strike with fist or club'],
    ['Shift + LMB', 'Bare hands, sprinting: your own move (Dare barges, Favour sidesteps and shoves)'],
    ['1  2  3', 'Fist, club, Glock'], ['Tab (hold)', 'Weapon wheel'],
    ['F', 'Enter a vehicle'], ['E', 'Talk, buy, go to class'],
    ['RMB or R, then E', 'Carjack at gunpoint'],
  ] },
  { title: 'Driving', rows: [
    ['W  /  S', 'Accelerate, brake'], ['A  D', 'Steer'], ['Space', 'Handbrake: pull it and steer to slide the tail out, then steer the other way to catch it'],
    ['V', 'Change the camera: near, middle, far, bonnet, driver\'s seat, film'], ['Q  /  E', 'Look left, look right'], ['C', 'Look behind'], ['Mouse', 'Look around'],
    ['H', 'Horn'], ['F', 'Get out (bail out at speed)'], ['R', 'Flip upright'],
  ] },
  { title: 'Everywhere', rows: [
    ['M', 'Map (click to set a waypoint)'], ['J', 'Handbook: timetable, attendance, notes, results'], ['T', 'Skip one hour'], ['Shift + T', 'Try another kind of weather'],
    ['F1', 'This screen'], ['Esc', 'Pause menu'], ['F3', 'Performance readout'],
  ] },
];

/** How long the "F1 · Controls" reminder stays on screen after a game starts (ms). */
const HINT_MS = 9000;
/** How long the area name stays on screen after entering an area (ms). */
const ZONE_MS = 3800;
/** How long a vehicle's name stays on screen after getting in (ms). */
export const RIDE_MS = 3000;

/** the weather in the status panel, drawn like the weapon icons */
const CLOUD = '<path d="M5.2 12.6h7.4a2.7 2.7 0 0 0 .4-5.4A4 4 0 0 0 5.3 6.3a3.2 3.2 0 0 0-.1 6.3z" fill="currentColor"/>', RAYS = '<path d="M9 1.6v1.9M9 14.5v1.9M1.6 9h1.9M14.5 9h1.9M3.8 3.8l1.3 1.3M12.9 12.9l1.3 1.3M3.8 14.2l1.3-1.3M12.9 5.1l1.3-1.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>';
const LOW = '<g transform="translate(0 -2.6)">' + CLOUD + '</g>', sky = (body: string, tint = '') => `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"${tint ? ` style="color:${tint}"` : ''} aria-hidden="true">${body}</svg>`;
const SKY_ICONS: Record<string, string> = {
  sun: sky(RAYS + '<circle cx="9" cy="9" r="3.4" fill="currentColor"/>', '#ffd45e'),
  moon: sky('<path d="M14.6 11.2A6.4 6.4 0 0 1 6.8 3.4a6.4 6.4 0 1 0 7.8 7.8z" fill="currentColor"/>', '#cfd8ea'),
  cloud: sky(CLOUD, '#cfd4da'),
  rain: sky(LOW + '<path d="M6 12.6l-.9 2.6M9.4 12.6l-.9 2.6M12.8 12.6l-.9 2.6" stroke="#7cc0ff" stroke-width="1.5" stroke-linecap="round"/>', '#cfd4da'),
  storm: sky(LOW + '<path d="M9.9 11.2 7.4 14h2.2l-1 2.8 3-3.6H9.4l1.3-2z" fill="#ffd45e"/>', '#aab1ba'),
  haze: sky('<circle cx="9" cy="5.6" r="2.7" fill="currentColor"/><path d="M2.4 10.2h13.2M4.2 13h9.6M6 15.8h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>', '#d9b98a'),
  heat: sky(RAYS + '<circle cx="9" cy="9" r="3.4" fill="currentColor"/>', '#ff8a3c'),
};

export class HUD {
  root: HTMLDivElement;
  private el: Record<string, HTMLElement> = {};
  private map!: HTMLCanvasElement;
  private mapCtx!: CanvasRenderingContext2D;
  private base!: HTMLCanvasElement;
  /** base map pixels per metre */
  private readonly PX = 0.6;
  private shownMoney = 0;
  /** F1 controls screen; closed by default so the view is clean */
  helpVisible = false;
  paused = false;

  /** Show or hide the pause menu; onAction receives resume | save | settings | help | quit. */
  showPause(on: boolean, onAction?: (a: string) => void) {
    this.paused = on;
    this.el.pause.style.display = on ? 'flex' : 'none';
    this.el.pnote.textContent = '';
    if (onAction) this.el.pause.querySelectorAll('button').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); onAction((b as HTMLElement).dataset.a!); };
    });
  }
  pauseNote(t: string) { this.el.pnote.textContent = t; }

  /** subtitles setting: when off, subtitle() does nothing */
  subtitlesOn = true;
  private fpsEl?: HTMLDivElement;
  private fpsT = 0;
  showFps(on: boolean) {
    if (on && !this.fpsEl) {
      this.fpsEl = document.createElement('div'); this.fpsEl.id = 'fps';
      this.root.appendChild(this.fpsEl);
    }
    if (this.fpsEl) this.fpsEl.style.display = on ? 'block' : 'none';
  }
  /** call every frame with the rolling average fps; the readout refreshes twice a second */
  updateFps(dt: number, fps: number) {
    if (!this.fpsEl || this.fpsEl.style.display === 'none') return;
    this.fpsT -= dt; if (this.fpsT > 0) return; this.fpsT = 0.5;
    this.fpsEl.textContent = `${Math.round(fps)} FPS`;
  }

  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div id="feed"></div>
      <div id="objective"></div>
      <div class="status">
        <div class="cash" id="money">₦0</div>
        <div class="srow"><span class="stars" id="stars" title="Alert level"><span>★</span><span>★</span><span>★</span><span>★</span><span>★</span></span></div>
        <div class="srow"><span class="date" id="date"></span><span class="clock" id="time">00:00</span></div>
        <div class="srow sky" id="sky"><span class="word" id="skyword"></span><i id="skyicon"></i><b id="skytemp"></b></div>
        <div class="weapon" id="weapon"><span id="wicon"></span><span id="ammo"></span></div>
      </div>
      <div id="hint"><kbd>F1</kbd> Controls</div>
      <div id="crosshair"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><b></b></div>
      <div id="wwheel"><div class="wring" id="wring"></div><div class="wname" id="wname"></div></div>
      <div class="radar">
        <canvas id="minimap" width="440" height="440"></canvas>
        <div class="bars"><div id="hp"><i></i></div><div id="sapa"><i></i></div><div id="stam"><i></i></div></div>
      </div>
      <div id="corner"><div id="ride"><b></b><span></span></div><div id="loc"><b></b><span></span></div></div>
      <div id="prompt"></div>
      <div id="subtitle"></div>
      <div id="mcard"></div>
      <div id="phone"><div class="pscreen"><div class="pbar"><span id="pclock">18:00</span><span>4G</span></div>
        <div class="pavatar" id="pavatar">CR</div><div class="pname" id="pname"></div><div class="pstatus" id="pstatus"></div>
        <div class="pbtns" id="pbtns"><span class="ans"><kbd>E</kbd> Answer</span><span class="dec"><kbd>⌫</kbd> Decline</span></div></div></div>
      <div id="bigmap"><canvas id="bigcanvas"></canvas><div class="mhint"><b>LASUSTECH · IKORODU</b> &nbsp; <kbd>LMB</kbd> set waypoint · <kbd>RMB</kbd> clear · <kbd>M</kbd> close</div></div>
      <div id="rmenu"><div class="rhead" id="rhead"></div><div class="rsub"><span id="rsub"></span><span id="rcount"></span></div><div id="ritems"></div><div class="rdesc" id="rdesc"></div>
        <div class="rkeys"><kbd>↑</kbd><kbd>↓</kbd> select · <kbd>E</kbd> choose · <kbd>⌫</kbd> back</div></div>
      <div id="banner"></div>
      <div id="controls" role="dialog" aria-label="Controls">
        <div class="ctl-card"><div class="ctl-head"><span>Controls</span><kbd>F1</kbd> close</div>
          <div class="ctl-groups">${CONTROL_GROUPS.map((g) => `<section><h4>${g.title}</h4>${g.rows.map(([k, v]) => `<div class="ctl-row"><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</section>`).join('')}</div>
        </div></div>
      <div id="clicktoplay">Click to play</div>
      <div id="pause"><div class="ptitle">Paused</div>
        <button data-a="resume" class="primary">Resume</button>
        <button data-a="save">Save game</button>
        <button data-a="settings">Settings</button>
        <button data-a="help">Controls</button>
        <button data-a="quit">Quit to menu</button>
        <div class="pnote" id="pnote"></div></div>`;
    document.body.appendChild(this.root);
    const fade = document.createElement('div'); fade.id = 'fade'; document.body.appendChild(fade);
    for (const id of ['money', 'stars', 'time', 'date', 'sky', 'skyword', 'skyicon', 'skytemp', 'loc', 'ride', 'prompt', 'banner', 'feed', 'controls', 'hint', 'hp', 'sapa', 'stam', 'clicktoplay', 'pause', 'pnote',
      'weapon', 'ammo', 'crosshair', 'objective', 'subtitle', 'mcard', 'phone', 'pname', 'pstatus', 'pavatar', 'pbtns', 'pclock', 'bigmap', 'rmenu', 'rhead', 'rsub', 'rcount', 'ritems', 'rdesc', 'wicon', 'wwheel', 'wring', 'wname'])
      this.el[id] = this.root.querySelector('#' + id)!;
    this.el.fade = fade;
    this.map = this.root.querySelector('#minimap')!;
    this.mapCtx = this.map.getContext('2d')!;
    this.big = this.root.querySelector('#bigcanvas')!;
    this.big.addEventListener('mousedown', (e) => {
      if (!this.mapOpen) return;
      e.preventDefault();
      const w = this.bigToWorld(e.clientX, e.clientY);
      this.onMapClick?.(e.button === 2 ? null : w);
    });
    this.big.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Reminder for new players: shown for a few seconds, then gone for good. */
  private hintT?: ReturnType<typeof setTimeout>;
  show() {
    this.root.style.display = 'block';
    clearTimeout(this.hintT);
    this.el.hint.classList.add('on');
    this.hintT = setTimeout(() => this.el.hint.classList.remove('on'), HINT_MS);
  }

  // ---------------------------------------------------------------- story UI
  private subT?: ReturnType<typeof setTimeout>;
  /** GTA-style subtitle at the bottom of the screen. */
  subtitle(speaker: string | null, text: string, ms = 3500, color = '#ffd34d') {
    if (!this.subtitlesOn) return;
    clearTimeout(this.subT);
    this.el.subtitle.innerHTML = speaker ? `<b style="color:${color}">${speaker}:</b> ${text}` : text;
    this.el.subtitle.style.opacity = '1';
    this.subT = setTimeout(() => (this.el.subtitle.style.opacity = '0'), ms);
  }
  objective(html: string | null) {
    this.el.objective.style.display = html ? 'block' : 'none';
    if (html) this.el.objective.innerHTML = html;
  }
  private cardT?: ReturnType<typeof setTimeout>;
  missionCard(kicker: string, title: string, sub = '', ms = 5000) {
    clearTimeout(this.cardT);
    this.el.mcard.innerHTML = `<div class="k">${kicker}</div><div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ''}`;
    this.el.mcard.classList.add('on');
    this.cardT = setTimeout(() => this.el.mcard.classList.remove('on'), ms);
  }
  /** null hides the phone; otherwise show the call screen. */
  phone(call: { caller: string; initials: string; status: string; ringing: boolean } | null, clock = '') {
    this.el.phone.classList.toggle('on', !!call);
    if (!call) return;
    this.el.pname.textContent = call.caller; this.el.pavatar.textContent = call.initials;
    this.el.pstatus.textContent = call.status; this.el.pclock.textContent = clock;
    this.el.pbtns.style.display = call.ringing ? 'flex' : 'none';
    this.el.phone.classList.toggle('ringing', call.ringing);
  }

  // ---------------------------------------------------------------- full map
  private big!: HTMLCanvasElement;
  private labels: { x: number; z: number; name: string }[] = [];
  mapOpen = false;
  onMapClick?: (w: { x: number; z: number } | null) => void;
  private bigView = { s: 1, ox: 0, oy: 0 };
  /** parts of the campus nobody has opened yet: fogged, and their buildings unnamed */
  fog: { x: number; z: number; r: number }[] = [];
  openMap(on: boolean) {
    this.mapOpen = on;
    this.el.bigmap.style.display = on ? 'block' : 'none';
    if (on) { this.big.width = window.innerWidth; this.big.height = window.innerHeight; }
  }
  private bigToWorld(cx: number, cy: number) {
    const v = this.bigView;
    return { x: (cx - v.ox) / v.s / this.PX - WORLD_HALF.x, z: (cy - v.oy) / v.s / this.PX - WORLD_HALF.z };
  }
  drawBigMap(px: number, pz: number, heading: number, blips: Blip[], waypoint: { x: number; z: number } | null, route: [number, number][] | null) {
    if (!this.mapOpen || !this.base) return;
    const c = this.big, g = c.getContext('2d')!, W = c.width, H = c.height;
    // centred on the player, ~1.2 km across the short side
    const s = Math.min(W, H) / (1200 * this.PX);
    const v = this.bigView; v.s = s;
    v.ox = W / 2 - (px + WORLD_HALF.x) * this.PX * s;
    v.oy = H / 2 - (pz + WORLD_HALF.z) * this.PX * s;
    g.fillStyle = '#1b2418'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(v.ox, v.oy); g.scale(s, s);
    g.drawImage(this.base, 0, 0);
    const T = (x: number, z: number): [number, number] => [(x + WORLD_HALF.x) * this.PX, (z + WORLD_HALF.z) * this.PX];
    g.fillStyle = 'rgba(8,10,14,.72)';
    for (const f of this.fog) { const [a, b] = T(f.x, f.z); g.beginPath(); g.arc(a, b, f.r * this.PX, 0, Math.PI * 2); g.fill(); }
    if (route && route.length > 1) {
      g.strokeStyle = '#c45cf0'; g.lineWidth = 5 / s; g.lineJoin = 'round'; g.beginPath();
      route.forEach(([x, z], i) => { const [a, b] = T(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke();
    }
    for (const b of blips) { const [a, bb] = T(b.x, b.z); g.fillStyle = b.color; g.beginPath(); g.arc(a, bb, (b.size ?? 3) * 1.6 / s, 0, Math.PI * 2); g.fill(); }
    g.save(); g.scale(1 / s, 1 / s);
    g.font = '600 12px Inter, Arial'; g.textAlign = 'center'; g.fillStyle = '#f3ead2'; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 3;
    for (const l of this.labels) { if (this.fog.some((f) => Math.hypot(f.x - l.x, f.z - l.z) < f.r * 0.6)) continue; const [a, b] = T(l.x, l.z); g.strokeText(l.name, a * s, b * s - 10); g.fillText(l.name, a * s, b * s - 10); }
    for (const f of this.fog) { const [a, b] = T(f.x, f.z); g.strokeText('?', a * s, b * s + 4); g.fillText('?', a * s, b * s + 4); }
    g.restore();
    if (waypoint) { const [a, b] = T(waypoint.x, waypoint.z); this.pin(g, a, b, 1 / s, '#f5d742'); }
    const [ax, az] = T(px, pz);
    g.translate(ax, az); g.rotate(-heading + Math.PI); g.scale(1.6 / s, 1.6 / s);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  private pin(g: CanvasRenderingContext2D, x: number, y: number, k: number, color: string) {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = color; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, -14, 8, Math.PI, 0); g.lineTo(0, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#000'; g.beginPath(); g.arc(0, -14, 3, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  /** Pre-render the whole campus map once. */
  buildMap(world: OSMWorld) {
    const W = Math.ceil(WORLD_HALF.x * 2 * this.PX), H = Math.ceil(WORLD_HALF.z * 2 * this.PX);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const tx = (x: number) => (x + WORLD_HALF.x) * this.PX, tz = (z: number) => (z + WORLD_HALF.z) * this.PX;
    g.fillStyle = '#2f4a2d'; g.fillRect(0, 0, W, H);
    if (world.campus.length) {
      g.fillStyle = '#3b5a36'; g.strokeStyle = '#d8c28a'; g.lineWidth = 2;
      g.beginPath(); world.campus.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z)))); g.closePath(); g.fill(); g.stroke();
    }
    for (const b of world.buildings) {
      g.fillStyle = b.name ? '#e0cc95' : b.inCampus ? '#9b9a8e' : '#6b6e66';
      g.beginPath(); b.pts.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z)))); g.closePath(); g.fill();
    }
    g.lineCap = 'round';
    for (const e of world.roads.edges) {
      const a = world.roads.nodes[e.a], b = world.roads.nodes[e.b];
      g.strokeStyle = e.width >= 8 ? '#f0e2b0' : '#8d9096'; g.lineWidth = Math.max(2, e.width * this.PX);
      g.beginPath(); g.moveTo(tx(a.x), tz(a.z)); g.lineTo(tx(b.x), tz(b.z)); g.stroke();
    }
    this.base = c;
    this.labels = world.named.map((b) => ({ x: b.center[0], z: b.center[1], name: b.name!.replace(/\s*\(.*\)/, '') }));
  }

  /**
   * Round radar, centred on the player and turned so the camera's forward is up. Off-map waypoints
   * are pinned to the rim, so the player always knows which way to go.
   */
  drawMap(px: number, pz: number, heading: number, camYaw: number, blips: Blip[], waypoint: { x: number; z: number } | null = null, route: [number, number][] | null = null) {
    const g = this.mapCtx, W = this.map.width, H = this.map.height;
    const zoom = (W / 300) * 2.2; // screen px per base px
    const cx = W / 2, cy = H / 2, R = W / 2 - 18;
    g.save();
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#2f4a2d'; g.fillRect(0, 0, W, H);
    g.translate(cx, cy);
    g.rotate(camYaw);
    g.scale(zoom, zoom);
    const bx = (px + WORLD_HALF.x) * this.PX, bz = (pz + WORLD_HALF.z) * this.PX;
    g.drawImage(this.base, -bx, -bz);
    const L = (x: number, z: number): [number, number] => [(x - px) * this.PX, (z - pz) * this.PX];
    if (route && route.length > 1) {
      g.strokeStyle = '#c45cf0'; g.lineWidth = 6 / zoom; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath();
      route.forEach(([x, z], i) => { const [a, b] = L(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke();
    }
    for (const b of blips) {
      g.fillStyle = b.color;
      const [a, bb] = L(b.x, b.z);
      g.beginPath(); g.arc(a, bb, (b.size ?? 3) / zoom * 1.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // waypoint: in screen space, pinned to the rim when it is off the radar
    if (waypoint) {
      const dx = (waypoint.x - px) * this.PX * zoom, dz = (waypoint.z - pz) * this.PX * zoom;
      const c = Math.cos(camYaw), sn = Math.sin(camYaw);
      let sx = dx * c - dz * sn, sy = dx * sn + dz * c;
      const d = Math.hypot(sx, sy);
      if (d > R) { sx = (sx / d) * R; sy = (sy / d) * R; }
      this.pin(g, cx + sx, cy + sy + 7, 0.8, '#f5d742');
    }
    // player arrow
    g.save(); g.translate(cx, cy); g.rotate(-(heading - camYaw) + Math.PI);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker on the rim
    const ndx = Math.sin(camYaw), ndy = -Math.cos(camYaw);
    const nx = cx + ndx * R, ny = cy + ndy * R;
    g.fillStyle = 'rgba(0,0,0,.7)'; g.beginPath(); g.arc(nx, ny, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = '700 13px Inter, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', nx, ny + 0.5);
  }

  update(s: {
    money: number; stars: number; flashing: boolean; time: string; date: string; sky: { icon: string; word: string; temp: number }; location: { area: string; spot: string }; health: number; sapa: number; stamina: number;
    /** what the player is driving; null on foot */
    vehicle: { id: number; name: string; type: string } | null; locked: boolean;
    weapon?: { id: string; name: string; mag: number; reserve: number; aiming: boolean; reloading: boolean; show: boolean };
    reticle?: { gun: boolean; onPerson: boolean; kick: number };
  }) {
    this.el.weapon.style.display = s.weapon?.show ? 'flex' : 'none';
    if (s.weapon) {
      if (this.el.wicon.dataset.id !== s.weapon.id) { this.el.wicon.dataset.id = s.weapon.id; this.el.wicon.innerHTML = WEAPON_ICONS[s.weapon.id] ?? ''; }
      this.el.ammo.textContent = s.weapon.id !== 'glock' ? '' : s.weapon.reloading ? 'Reloading' : `${s.weapon.mag} / ${s.weapon.reserve}`;
    }
    const r = s.reticle, ch = this.el.crosshair;
    ch.style.display = r ? 'block' : 'none';
    if (r) {
      ch.classList.toggle('gun', r.gun);
      ch.classList.toggle('person', r.onPerson);
      ch.style.setProperty('--gap', (5 + r.kick * 7).toFixed(1) + 'px');
    }
    this.shownMoney += (s.money - this.shownMoney) * 0.2;
    if (Math.abs(this.shownMoney - s.money) < 1) this.shownMoney = s.money;
    this.el.money.textContent = '₦' + Math.max(0, Math.round(this.shownMoney)).toLocaleString('en-US');
    const stars = this.el.stars.children;
    for (let i = 0; i < 5; i++) stars[i].className = i < s.stars ? 'on' : '';
    this.el.stars.classList.toggle('flash', s.flashing);
    this.el.time.textContent = s.time; if (this.el.date.textContent !== s.date) this.el.date.textContent = s.date;
    this.updateZone(s.location); this.updateSky(s.sky);
    (this.el.hp.firstElementChild as HTMLElement).style.width = s.health + '%';
    (this.el.sapa.firstElementChild as HTMLElement).style.width = s.sapa * 100 + '%';
    (this.el.stam.firstElementChild as HTMLElement).style.width = s.stamina * 100 + '%';
    this.updateRide(s.vehicle);
    this.el.clicktoplay.style.display = s.locked || this.paused ? 'none' : 'block';
    this.el.controls.style.display = this.helpVisible ? 'flex' : 'none';
  }

  /** Area, and the building or street in it: shown on getting there, then gone. */
  private lastZone = '';
  private zoneT?: ReturnType<typeof setTimeout>;
  private skyShown = ''; private skyT: ReturnType<typeof setTimeout> | undefined;
  /** Icon and temperature all the time; the word for it only for a while after it changes. */
  private updateSky(s: { icon: string; word: string; temp: number }) {
    const t = `${Math.round(s.temp)}°`; if (this.el.skytemp.textContent !== t) this.el.skytemp.textContent = t;
    if (this.skyShown === s.word) return;
    const first = !this.skyShown; this.skyShown = s.word; this.el.skyicon.innerHTML = SKY_ICONS[s.icon] ?? ''; this.el.skyword.textContent = s.word; this.el.sky.title = s.word;
    if (first) return;
    this.el.sky.classList.add('on'); clearTimeout(this.skyT); this.skyT = setTimeout(() => this.el.sky.classList.remove('on'), 7000);
  }

  private updateZone({ area, spot }: { area: string; spot: string }) {
    if (area + spot === this.lastZone) return;
    this.lastZone = area + spot;
    clearTimeout(this.zoneT);
    this.el.loc.firstElementChild!.textContent = area; this.el.loc.lastElementChild!.textContent = spot;
    this.el.loc.classList.add('on');
    this.zoneT = setTimeout(() => this.el.loc.classList.remove('on'), ZONE_MS);
  }

  /** The name of the vehicle just entered, for three seconds. */
  private lastRide = 0;
  private rideT?: ReturnType<typeof setTimeout>;
  private updateRide(v: { id: number; name: string; type: string } | null) {
    if ((v?.id ?? 0) === this.lastRide) return;
    this.lastRide = v?.id ?? 0; clearTimeout(this.rideT);
    this.el.ride.classList.toggle('on', !!v); if (!v) return;
    this.el.ride.firstElementChild!.textContent = v.name; this.el.ride.lastElementChild!.textContent = v.type === v.name ? '' : v.type;
    this.rideT = setTimeout(() => this.el.ride.classList.remove('on'), RIDE_MS);
  }

  /** Weapon wheel (hold Tab); null hides it. */
  weaponWheel(w: { current: string; owned: string[]; ammo: string } | null) {
    this.el.wwheel.style.display = w ? 'block' : 'none';
    if (!w) { this.el.wring.dataset.k = ''; return; }
    const key = w.current + w.owned.join() + w.ammo;
    if (this.el.wring.dataset.k === key) return;
    this.el.wring.dataset.k = key;
    const slots = ['fist', 'club', 'glock'];
    this.el.wring.innerHTML = slots.map((id, i) => {
      const a = (i / slots.length) * Math.PI * 2, x = Math.sin(a) * 105, y = -Math.cos(a) * 105;
      const own = w.owned.includes(id);
      return `<div class="wslot${id === w.current ? ' on' : ''}${own ? '' : ' none'}" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px)">${own ? WEAPON_ICONS[id] : ''}<small>${i + 1}</small></div>`;
    }).join('');
    this.el.wname.innerHTML = `${WEAPON_NAMES[w.current] ?? ''}${w.current === 'glock' ? `<small>${w.ammo}</small>` : ''}`;
  }

  /** GTA-style interaction menu (hostel room etc.); null hides it. */
  menu(m: { title: string; sub: string; items: { label: string; desc?: string; right?: string }[]; sel: number } | null) {
    this.el.rmenu.style.display = m ? 'block' : 'none';
    if (!m) return;
    this.el.rhead.textContent = m.title;
    this.el.rsub.textContent = m.sub;
    this.el.rcount.textContent = `${m.sel + 1} / ${m.items.length}`;
    this.el.ritems.innerHTML = m.items.map((it, i) => `<div class="ritem${i === m.sel ? ' on' : ''}"><span>${it.label}</span><span>${it.right ?? ''}</span></div>`).join('');
    const d = m.items[m.sel]?.desc;
    this.el.rdesc.style.display = d ? 'block' : 'none';
    this.el.rdesc.textContent = d ?? '';
  }

  /** Contextual prompt: shown only when the player can act on something. */
  prompt(html: string | null) {
    this.el.prompt.style.display = html ? 'block' : 'none';
    if (html) this.el.prompt.innerHTML = html;
  }

  notify(html: string, ms = 4500) {
    const d = document.createElement('div'); d.className = 'msg'; d.innerHTML = html;
    this.el.feed.appendChild(d);
    while (this.el.feed.children.length > 3) this.el.feed.firstChild!.remove();
    setTimeout(() => d.remove(), ms);
  }

  banner(title: string | null, sub = '', color = '#fff') {
    this.el.banner.style.display = title ? 'block' : 'none';
    if (title) { this.el.banner.innerHTML = `${title}<small>${sub}</small>`; this.el.banner.style.color = color; }
  }

  /** Black out, or come back. `words` stand on the black: how long has gone by, and the day it is now. */
  fade(on: boolean, words?: [string, string]) {
    if (on) this.el.fade.innerHTML = words ? `<div><i>${words[0]}</i><b>${words[1]}</b></div>` : '';
    this.el.fade.style.opacity = on ? '1' : '0';
  }
}

const WEAPON_NAMES: Record<string, string> = { fist: 'Fist', club: 'Club', glock: 'Glock 17' };
const WEAPON_ICONS: Record<string, string> = {
  fist: '<svg viewBox="0 0 64 40" width="54" height="34"><path d="M18 14c0-4 3-6 6-6h20c4 0 6 3 6 6v4c3 0 5 2 5 5v4c0 6-5 11-11 11H28c-6 0-10-4-10-10zM24 8v8M32 8v8M40 8v8M18 20h14" fill="#fff" stroke="#000" stroke-width="2" stroke-linejoin="round"/></svg>',
  club: '<svg viewBox="0 0 64 40" width="54" height="34"><path d="M6 30l34-20c4-3 10-3 13 0s2 8-2 10L12 36c-3 1-5 1-6-1s-1-4 0-5z" fill="#c8915a" stroke="#000" stroke-width="2" stroke-linejoin="round"/><path d="M5 31l9-5 3 5-9 5z" fill="#222"/><path d="M44 9l3-4M50 9l4-3M53 15l5-1" stroke="#000" stroke-width="2"/></svg>',
  glock: '<svg viewBox="0 0 64 40" width="54" height="34"><path d="M4 8h50l4 4v6H30l-3 4h-6l2 14H11L13 18H4z" fill="#fff" stroke="#000" stroke-width="2"/></svg>',
};
