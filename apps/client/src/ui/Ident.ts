import { LETTERS } from './identLetters';

/**
 * The studio logo that opens the game: <CodeGallant> is typed between code brackets, then the brackets fly through
 * each other like two swords and lock as the X on a knight's shield, and the screen splits open on the first banner.
 * main.ts holds the heavy loading back until `done`: building the campus blocks the page for seconds and would freeze the logo.
 */
export const IDENT = { hit: 1.45, open: 4.3, end: 5 }; // seconds; style.css and public/assets/audio/ident.ogg follow the same times

const word = (text: string, cls: string) => `<div class="${cls}">${[...text].map((c, i) => { const [w, d] = LETTERS[c]; return `<span style="--i:${i}"><svg viewBox="0 -860 ${w} 1080" style="width:${w / 1000}em"><path d="${d}"/></svg></span>`; }).join('')}</div>`;
const bracket = (cls: string, d: string) => `<svg class="id-br ${cls}" viewBox="0 0 74 140"><path d="${d}"/></svg>`;

const SCENE = `<div class="id-shake"><div class="id-flood"></div><div class="id-ghost"><svg viewBox="0 0 74 140"><path d="M0 0H36L74 70L36 140H0L38 70Z"/></svg><svg viewBox="0 0 74 140"><path d="M74 0H38L0 70L38 140H74L36 70Z"/></svg></div>
  <div class="id-push"><div class="id-lift"><svg class="id-shield" viewBox="0 0 180 214"><path d="M0 16Q52 22 90 0Q128 22 180 16V104C180 160 138 192 90 214C42 192 0 160 0 104Z"/></svg>
    ${bracket('id-gt', 'M0 0H36L74 70L36 140H0L38 70Z')}${bracket('id-lt', 'M74 0H38L0 70L38 140H74L36 70Z')}
    ${Array.from({ length: 10 }, (_, i) => `<i class="id-spark" style="--a:${i * 36 + (i % 3) * 7}deg;--r:${30 + (i * 13) % 17}"><b></b></i>`).join('')}</div>
    ${word('CodeGallant', 'id-type')}${word('CodeGallantX', 'id-name')}${word('PRESENTS', 'id-pres')}</div></div>`;

export class Ident {
  readonly el = document.createElement('div');
  readonly done: Promise<void>;
  private finish!: () => void;
  private sound?: HTMLAudioElement;

  /** `onSkip` gets the seconds that were left. */
  constructor(parent: HTMLElement, volume: number, onSkip: (left: number) => void) {
    this.el.className = 'ident'; this.el.setAttribute('role', 'img'); this.el.setAttribute('aria-label', 'CodeGallantX presents');
    this.el.innerHTML = `<div class="id-half left">${SCENE}</div><div class="id-half right" aria-hidden="true">${SCENE}</div>`;
    parent.append(this.el);
    if (volume > 0 && typeof Audio !== 'undefined') {
      this.sound = new Audio('/assets/audio/ident.ogg'); this.sound.volume = volume;
      this.sound.play().catch(() => { this.sound = undefined; }); // browsers stay silent until the first click or key on a page
    }
    const t0 = performance.now();
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent) { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); } // the same press must not also hit Start
      onSkip(Math.max(0, IDENT.open - (performance.now() - t0) / 1000));
      window.removeEventListener('keydown', skip);
      this.el.classList.add('skipped'); this.sound?.pause(); setTimeout(() => { this.finish(); this.el.remove(); }, 250);
    };
    this.done = new Promise((r) => { this.finish = () => { window.removeEventListener('keydown', skip); r(); }; });
    window.addEventListener('keydown', skip); this.el.addEventListener('pointerdown', skip, { once: true });
    setTimeout(() => { this.finish(); this.el.remove(); }, IDENT.end * 1000);
  }
}
