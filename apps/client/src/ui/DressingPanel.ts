export interface Row { label: string; desc: string; right: string; on: boolean; chips: number[] }
export interface DressingView { tabs: string[]; tab: number; rows: Row[]; sel: number; money: string; style: number; word: string }
/** lines shown at once; longer lists scroll */
const LINES = 11;

/** The wardrobe's list, down the left of the screen, while the lead stands on the right. */
export class DressingPanel {
  private el: HTMLElement; private last = '';
  constructor(root: HTMLElement) { this.el = document.createElement('div'); this.el.id = 'dress'; root.appendChild(this.el); }
  hide() { this.el.classList.remove('on'); this.last = ''; document.body.classList.remove('dressing'); }
  draw(v: DressingView) {
    const key = JSON.stringify(v); if (key === this.last) return; this.last = key; this.el.classList.add('on'); document.body.classList.add('dressing');
    const from = Math.max(0, Math.min(v.sel - (LINES >> 1), v.rows.length - LINES)), row = v.rows[v.sel], n = v.tabs.length, near = [-1, 0, 1].map((d) => v.tabs[(v.tab + d + n) % n]);
    this.el.innerHTML = `<div class="dtabs"><span>‹ ${near[0]}</span><b>${near[1]}</b><span>${near[2]} ›</span></div><div class="dpips">${v.tabs.map((_, i) => `<i${i === v.tab ? ' class="on"' : ''}></i>`).join('')}</div>
      <div class="dtop"><span>${v.word} <em>${stars(v.style)}</em></span><span>${v.money}</span></div>
      <div class="dlist">${v.rows.slice(from, from + LINES).map((r, i) => `<div class="drow${from + i === v.sel ? ' on' : ''}"><span class="dchips">${r.chips.slice(0, 3).map((c) => `<i style="background:#${c.toString(16).padStart(6, '0')}"></i>`).join('')}</span><span class="dname">${r.label}</span><span class="dright">${r.on ? 'On' : r.right}</span></div>`).join('')}</div>
      <div class="dcount">${v.sel + 1} / ${v.rows.length}</div><div class="ddesc">${row.desc}</div>
      <div class="dkeys"><kbd>←</kbd><kbd>→</kbd> Section <kbd>↑</kbd><kbd>↓</kbd> Choose <kbd>E</kbd> ${row.right.startsWith('₦') ? 'Buy' : row.right === '+' ? 'Save' : 'Wear'} <kbd>Mouse</kbd> Turn, zoom <kbd>Q</kbd> Done</div>`;
  }
}
/** Five stars, in halves. */
export function stars(v: number) { const h = Math.round(v * 2) / 2; return Array.from({ length: 5 }, (_, i) => `<i class="${h >= i + 1 ? 'full' : h >= i + 0.5 ? 'half' : ''}"></i>`).join(''); }
