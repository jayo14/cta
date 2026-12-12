import type { OSMWorld } from '../world/OSMWorld';
import { WORLD_HALF } from '../world/OSMWorld';

/** DOM heads-up display: money, wahala stars, clock, minimap, bars, prompts, notifications. */
export class HUD {
  root: HTMLDivElement;
  private el: Record<string, HTMLElement> = {};
  private map!: HTMLCanvasElement;
  private mapCtx!: CanvasRenderingContext2D;
  private base!: HTMLCanvasElement;
  private readonly PX = 0.6; // base map pixels per metre
  private shownMoney = 0;
  helpVisible = true;
  paused = false;

  /** Show or hide the pause menu; onAction receives resume | save | help | quit. */
  showPause(on: boolean, onAction?: (a: string) => void) {
    this.paused = on;
    this.el.pause.style.display = on ? 'flex' : 'none';
    this.el.pnote.textContent = '';
    if (onAction) this.el.pause.querySelectorAll('button').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); onAction((b as HTMLElement).dataset.a!); };
    });
  }
  pauseNote(t: string) { this.el.pnote.textContent = t; }

  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div id="feed"></div>
      <div class="tr">
        <div class="money" id="money">₦0</div>
        <div class="stars" id="stars"><span>★</span><span>★</span><span>★</span><span>★</span><span>★</span></div>
        <div class="wahala">WAHALA LEVEL</div>
        <div class="time" id="time">00:00</div>
      </div>
      <div class="help" id="help">
        <b>ON FOOT</b><br/><kbd>W A S D</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Space</kbd> jump · <kbd>X</kbd> walk<br/>
        <kbd>LMB</kbd>/<kbd>Q</kbd> punch · <kbd>F</kbd> enter / jack vehicle · <kbd>E</kbd> talk / buy<br/>
        <b>DRIVING</b><br/><kbd>W</kbd>/<kbd>S</kbd> gas / brake · <kbd>A D</kbd> steer · <kbd>Space</kbd> handbrake<br/>
        <kbd>H</kbd> horn · <kbd>F</kbd> exit (bail out at speed) · <kbd>R</kbd> flip upright<br/>
        <kbd>T</kbd> time skip · <kbd>P</kbd> hide help
      </div>
      <div class="loc" id="loc"></div>
      <div class="bl">
        <canvas id="minimap" width="220" height="220"></canvas>
        <div class="bars"><div id="hp"><i></i></div><div id="sapa"><i></i></div><div id="stam"><i></i></div></div>
      </div>
      <div class="br"><div id="speedo"></div><div id="vname"></div><div id="vhealth"><i></i></div></div>
      <div id="prompt"></div>
      <div id="banner"></div>
      <div id="clicktoplay">Click to play</div>
      <div id="pause"><div class="ptitle">PAUSED</div>
        <button data-a="resume" class="primary">Resume</button>
        <button data-a="save">Save game</button>
        <button data-a="help">Show / hide controls</button>
        <button data-a="quit">Quit to menu</button>
        <div class="pnote" id="pnote"></div></div>`;
    document.body.appendChild(this.root);
    const fade = document.createElement('div'); fade.id = 'fade'; document.body.appendChild(fade);
    for (const id of ['money', 'stars', 'time', 'loc', 'speedo', 'vname', 'vhealth', 'prompt', 'banner', 'feed', 'help', 'hp', 'sapa', 'stam', 'clicktoplay', 'pause', 'pnote'])
      this.el[id] = this.root.querySelector('#' + id)!;
    this.el.fade = fade;
    this.map = this.root.querySelector('#minimap')!;
    this.mapCtx = this.map.getContext('2d')!;
  }

  show() { this.root.style.display = 'block'; }

  /** Pre-render the whole campus map once. */
  buildMap(world: OSMWorld) {
    const W = Math.ceil(WORLD_HALF.x * 2 * this.PX), H = Math.ceil(WORLD_HALF.z * 2 * this.PX);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    const tx = (x: number) => (x + WORLD_HALF.x) * this.PX, tz = (z: number) => (z + WORLD_HALF.z) * this.PX;
    g.fillStyle = '#2c3a26'; g.fillRect(0, 0, W, H);
    if (world.campus.length) {
      g.fillStyle = '#34462c'; g.strokeStyle = '#c9b27a'; g.lineWidth = 2;
      g.beginPath(); world.campus.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z)))); g.closePath(); g.fill(); g.stroke();
    }
    for (const b of world.buildings) {
      g.fillStyle = b.name ? '#d9c38a' : b.inCampus ? '#8a8676' : '#5b5d55';
      g.beginPath(); b.pts.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z)))); g.closePath(); g.fill();
    }
    g.lineCap = 'round';
    for (const e of world.roads.edges) {
      const a = world.roads.nodes[e.a], b = world.roads.nodes[e.b];
      g.strokeStyle = e.width >= 8 ? '#e8d9a0' : '#c8c4b8'; g.lineWidth = Math.max(2, e.width * this.PX);
      g.beginPath(); g.moveTo(tx(a.x), tz(a.z)); g.lineTo(tx(b.x), tz(b.z)); g.stroke();
    }
    this.base = c;
  }

  drawMap(px: number, pz: number, heading: number, camYaw: number, blips: { x: number; z: number; color: string; size?: number }[]) {
    const g = this.mapCtx, S = 220, zoom = 2.2; // screen px per base px
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#23301f'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2);
    g.rotate(camYaw); // map rotates so the camera's forward is up
    g.scale(zoom, zoom);
    const bx = (px + WORLD_HALF.x) * this.PX, bz = (pz + WORLD_HALF.z) * this.PX;
    g.drawImage(this.base, -bx, -bz);
    for (const b of blips) {
      g.fillStyle = b.color;
      g.beginPath(); g.arc((b.x - px) * this.PX, (b.z - pz) * this.PX, (b.size ?? 3) / zoom * 1.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // player arrow (always centre)
    g.save(); g.translate(S / 2, S / 2); g.rotate(-(heading - camYaw) + Math.PI);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker (world north = -z = canvas up before rotation)
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.font = 'bold 14px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const nx = S / 2 + 94 * Math.sin(camYaw), ny = S / 2 - 94 * Math.cos(camYaw);
    g.strokeText('N', nx, ny); g.fillText('N', nx, ny);
  }

  update(s: {
    money: number; stars: number; flashing: boolean; time: string; location: string; health: number; sapa: number; stamina: number;
    vehicle?: { name: string; kmh: number; health: number }; locked: boolean;
  }) {
    this.shownMoney += (s.money - this.shownMoney) * 0.2;
    if (Math.abs(this.shownMoney - s.money) < 1) this.shownMoney = s.money;
    this.el.money.textContent = '₦' + Math.round(this.shownMoney).toLocaleString('en-NG');
    const stars = this.el.stars.children;
    for (let i = 0; i < 5; i++) stars[i].className = i < s.stars ? 'on' : '';
    this.el.stars.classList.toggle('flash', s.flashing);
    this.el.time.textContent = s.time;
    this.el.loc.textContent = s.location;
    (this.el.hp.firstElementChild as HTMLElement).style.width = s.health + '%';
    (this.el.sapa.firstElementChild as HTMLElement).style.width = s.sapa * 100 + '%';
    (this.el.stam.firstElementChild as HTMLElement).style.width = s.stamina * 100 + '%';
    if (s.vehicle) {
      this.el.speedo.innerHTML = `${Math.round(s.vehicle.kmh)}<small>km/h</small>`;
      this.el.vname.textContent = s.vehicle.name;
      this.el.vhealth.style.display = 'block';
      (this.el.vhealth.firstElementChild as HTMLElement).style.width = s.vehicle.health * 100 + '%';
    } else { this.el.speedo.innerHTML = ''; this.el.vname.textContent = ''; this.el.vhealth.style.display = 'none'; }
    this.el.clicktoplay.style.display = s.locked || this.paused ? 'none' : 'block';
    this.el.help.style.display = this.helpVisible ? 'block' : 'none';
  }

  prompt(html: string | null) {
    this.el.prompt.style.display = html ? 'block' : 'none';
    if (html) this.el.prompt.innerHTML = html;
  }

  notify(html: string, ms = 4500) {
    const d = document.createElement('div'); d.className = 'msg'; d.innerHTML = html;
    this.el.feed.appendChild(d);
    while (this.el.feed.children.length > 4) this.el.feed.firstChild!.remove();
    setTimeout(() => d.remove(), ms);
  }

  banner(title: string | null, sub = '', color = '#fff') {
    this.el.banner.style.display = title ? 'block' : 'none';
    if (title) { this.el.banner.innerHTML = `${title}<small>${sub}</small>`; this.el.banner.style.color = color; }
  }

  fade(on: boolean) { this.el.fade.style.opacity = on ? '1' : '0'; }
}
