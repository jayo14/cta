import type { SaveData } from '../gameplay/Save';
import type { Settings } from '../core/Settings';
import { SettingsPanel } from './SettingsPanel';
import { startTips } from './LoadingTips';
import { LOGO } from './logo';
import { Ident, IDENT } from './Ident';
import { Soundtrack } from '../core/Soundtrack';
import { BANNERS, COVER, TILES, art } from './titleArt';

export interface Choice { gender: 'male' | 'female'; save?: SaveData }

const LEADS = [
  { g: 'male', art: 'tobi', name: 'Dare Adeyemi', course: '100 level, Physics with Electronics', text: 'Fixes anything and cannot say no. Heavy punches, long strides, and a shoulder that opens doors.' },
  { g: 'female', art: 'amaka', name: 'Favour Okafor', course: '100 level, Marketing', text: 'Strict, sharp and in a hurry. Quick hands, a neat sidestep, and always a plan B.' },
] as const;

const FICTION = 'A work of fiction, not connected with the university or with Rockstar Games. Map data © OpenStreetMap contributors.';
const CREDITS = 'Map data © OpenStreetMap contributors (ODbL); extra buildings from Google Open Buildings (CC BY 4.0); contains modified Copernicus Sentinel data 2026. People: made for this game on MakeHuman bodies (CC0). Animations: Quaternius and Mesh2Motion (CC0). Props &amp; sounds: Kenney (CC0). Loading theme &amp; mission sting: “Golden Hour in the Courtyard”, supplied by the owner. Radio music: written for this game, played on MuseScore General (MIT, S. Christian Collins, Michael Cowgill, Frank Wen) and the Versilian Community Sample Library (CC0). Lead models: created with Meshy (CC BY 4.0), rigged, coloured and textured for this game.';
const logo = `<div class="f-logo">${LOGO}</div>`;
/** seconds each banner is on screen */
const HOLD = 11;

/**
 * Everything before play: banners while the campus is built, then the title page, then the choice of lead.
 * The banners move with CSS transforms alone, so they keep gliding while the page is busy building the world.
 */
export class Front {
  readonly el = document.createElement('div');
  private pct = 0;
  private tips?: { stop: () => void };
  private ident?: Ident;
  private music?: Soundtrack;

  constructor(private settings: Settings) {
    this.el.id = 'front';
    document.body.append(this.el);
  }

  /** `studio`: open with the studio logo, and hold the first banner back until it parts.
   * The loading theme plays under the banners, title and lead choice (not in autostart,
   * which passes studio=false); it starts on the first click or key if autoplay is blocked. */
  loading(studio = false) {
    if (studio) { this.music ??= new Soundtrack(this.settings); this.music.startLoading(2000, (IDENT.open - 0.7) * 1000); // in as the banners part, after the ident }
    const n = BANNERS.length, wait = studio ? IDENT.open - 0.7 : 0;
    this.el.innerHTML = `<div class="f-banners" style="--n:${n}">${BANNERS.map((b, i) => `
      <div class="f-banner${b.figure ? '' : ' whole'}" style="animation-duration:${n * HOLD}s;animation-delay:${wait + i * HOLD}s">
        <div class="f-frame"><img src="${art(b.back)}" alt=""></div>
        ${b.figure ? `<img class="f-fig" style="left:${b.x ?? 50}%" src="${art(b.figure)}" alt="">` : ''}
      </div>`).join('')}</div>${logo}
      <div class="f-status"><div class="f-load"><i class="f-spin"></i><span id="f-pct"></span></div><div id="f-step"></div></div>
      <div id="loading-tip"></div>
      <button class="f-start" hidden>Start <kbd>Enter</kbd></button>
      <div class="f-track" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100"><div></div></div>`;
    // each banner starts its cycle on its own delay; the keyframes share out one cycle between them
    const show = 100 / n, fade = (0.9 / (n * HOLD)) * 100;
    const css = document.createElement('style');
    css.textContent = `@keyframes f-turn { 0% { opacity: 0 } ${fade}% { opacity: 1 } ${show}% { opacity: 1 } ${show + fade}% { opacity: 0 } 100% { opacity: 0 } }`;
    this.el.append(css);
    this.tips = startTips(this.q('#loading-tip'), 7000);
    if (studio) this.ident = new Ident(this.el, this.settings.get('volMaster') * this.settings.get('volUI'),
      (left) => { for (const a of this.q('.f-banners').getAnimations({ subtree: true })) if (a instanceof CSSAnimation && a.animationName === 'f-turn') a.currentTime = Number(a.currentTime) + left * 1000; });
  }

  private q<T extends HTMLElement = HTMLElement>(s: string) { return this.el.querySelector(s) as T; }

  progress(step: string, pct = Math.min(95, this.pct + 8)) {
    this.pct = pct;
    this.q('#f-pct').textContent = pct < 100 ? `Loading (${Math.round(pct)}%)` : 'Ready'; this.q('#f-step').textContent = step;
    this.q('.f-track > div').style.transform = `scaleX(${pct / 100})`; this.q('.f-track').setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  fail(why: string) { this.music?.stopLoading(300); this.el.className = ''; if (!this.q('#f-step')) this.loading(); this.q('#f-step').textContent = 'Failed to load: ' + why; this.el.classList.add('failed'); }

  /** The world is built: offer START, and leave the banners turning until it is taken. */
  /** Resolves when the studio logo has cleared the screen. */
  opened() { return this.ident?.done ?? Promise.resolve(); }

  started(): Promise<void> {
    this.progress('Campus is open', 100); this.el.classList.add('ready');
    const b = this.q<HTMLButtonElement>('.f-start'); b.hidden = false; b.focus();
    return new Promise((done) => b.addEventListener('click', () => { this.tips?.stop(); done(); }, { once: true }));
  }

  /** Title page, then the choice of lead. */
  async choose(saved: SaveData | null): Promise<Choice> {
    for (;;) {
      if (await this.title(saved)) return { gender: saved!.gender, save: saved! };
      const g = await this.leads(!!saved);
      if (g) return { gender: g };
    }
  }

  /** Resolves true for Continue. */
  private title(saved: SaveData | null): Promise<boolean> {
    this.el.className = 'on-title';
    this.el.innerHTML = `${COVER ? `<img class="f-cover" src="${art(COVER)}" alt="">` : `<div class="f-tiles">${TILES.map((t, i) => `
      <div class="f-tile" style="grid-column:${t.area[0]}/span ${t.area[1]};grid-row:${t.area[2]}/span ${t.area[3]};--i:${i}"><div>
        <img class="f-back" style="object-position:${t.pos ?? 'center'}" src="${art(t.back)}" alt="">
        ${t.figure ? `<img class="f-man" style="height:${t.size}%;left:${t.x}%;bottom:${-t.drop!}%;--flip:${t.flip ? -1 : 1}" src="${art(t.figure)}" alt="">` : ''}</div></div>`).join('')}</div>`}${logo}
      <nav class="f-menu">${saved ? `<button data-go="1">Continue · ₦${saved.money.toLocaleString()} <kbd>Enter</kbd></button><button data-new="1" class="alt">New game</button>` : '<button data-new="1">Play CTA <kbd>Enter</kbd></button>'}<button data-set="1" class="alt">Settings</button></nav>
      <div class="f-note">${FICTION}</div>`;
    this.q('.f-menu button').focus();
    this.q('[data-set]').addEventListener('click', () => new SettingsPanel(this.settings, () => this.q('[data-set]').focus()).open(this.el));
    return new Promise((done) => {
      this.q('[data-go]')?.addEventListener('click', () => done(true));
      this.q('[data-new]').addEventListener('click', () => done(false));
    });
  }

  /** Resolves null when the player goes back. */
  private leads(overwrites: boolean): Promise<'male' | 'female' | null> {
    this.el.className = 'on-leads';
    this.el.innerHTML = `<h1>Who resumed this session?</h1><div class="f-leads">${LEADS.map((l) => `
      <button data-g="${l.g}"><img class="f-back" src="${art(l.art + '-back')}" alt=""><img class="f-man" src="${art(l.art)}" alt="">
        <span class="f-card"><b>${l.name}</b><i>${l.course}</i><span>${l.text}</span></span></button>`).join('')}</div>
      <div class="f-foot"><button class="f-text" data-back="1"><kbd>Esc</kbd> Back</button>${overwrites ? '<span>A new game replaces your save.</span>' : ''}</div><div class="f-credits">${CREDITS}</div>`;
    const cards = [...this.el.querySelectorAll<HTMLButtonElement>('[data-g]')]; cards[0].focus();
    return new Promise((done) => {
      const key = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft') cards[0].focus(); else if (e.key === 'ArrowRight') cards[1].focus(); else if (e.key === 'Escape') end(null);
      };
      const end = (g: 'male' | 'female' | null) => { window.removeEventListener('keydown', key); done(g); };
      window.addEventListener('keydown', key);
      for (const c of cards) { c.addEventListener('click', () => end(c.dataset.g as 'male' | 'female')); c.addEventListener('pointerenter', () => c.focus()); }
      this.q('[data-back]').addEventListener('click', () => end(null));
    });
  }

  /** Stop the loading theme now (autostart takes the page away without leave()). */
  stopMusic() { this.music?.stopLoading(300); }

  /** Fade to black, run `then` behind it, and lift the page away. */
  async leave(then: () => Promise<void> | void) {
    this.music?.stopLoading(1200);
    setTimeout(() => this.music?.dispose(), 1400); // unhook from settings once faded
    this.el.classList.add('out');
    await new Promise((r) => setTimeout(r, 450));
    await then();
    this.el.remove();
  }
}
