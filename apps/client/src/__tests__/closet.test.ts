import { describe, expect, it } from 'vitest';
import people from '../../public/assets/people/people.json';
import { CLOSET, garment, leadSpec, owned, START, styleOf, TABS, type Lead } from '../gameplay/Closet';
import { WARDROBE } from '../gameplay/Wardrobe';
import { change, putOn } from '../core/DressingRoom';
import { decent } from '../people/People';

const items = people.items as unknown as Record<string, { slot: string; whole?: boolean }>, BOTH = ['male', 'female'] as Lead[];
describe('the hostel wardrobe', () => {
  it('only holds things that exist, with a name, a line and a price', () => {
    for (const g of BOTH) {
      expect(new Set(CLOSET[g].map((x) => `${x.tab}:${x.id}`)).size).toBe(CLOSET[g].length);
      for (const x of CLOSET[g]) {
        expect(x.name && x.desc, x.id).toBeTruthy(); expect(x.price).toBeGreaterThanOrEqual(0); expect(x.style).toBeLessThanOrEqual(5);
        for (const w of x.wear ?? []) { expect(items[`${g[0]}_${w.id}`], `${g} ${x.id}: ${w.id}`).toBeTruthy(); for (const p of [w.print, w.chest, w.back]) if (p) expect(people.prints.names, p).toContain(p); }
        if (x.hair) expect(items[`${g[0]}_${x.hair.id}`], `${g} ${x.hair.id}`).toBeTruthy();
      }
      for (const t of TABS) if (t !== 'sets') expect(CLOSET[g].filter((x) => x.tab === t).length, `${g} ${t}`).toBeGreaterThan(3);
    }
  });
  it('gives women braids, twists, wigs, gel and all back, and men more than one cut', () => {
    const hair = (g: Lead) => CLOSET[g].filter((x) => x.tab === 'hair'); expect(hair('female').length).toBeGreaterThanOrEqual(20); expect(hair('male').length).toBeGreaterThanOrEqual(8);
  });
  it('dresses both leads whatever is chosen, and nobody has to be covered up afterwards', () => {
    for (const g of BOTH) { for (const x of CLOSET[g]) { const s = leadSpec(g, change(g, START[g], x.tab, x.id)); expect(decent(s, items as never), `${g} ${x.id}`).toBe(s); expect(s.wear.length).toBeLessThanOrEqual(12); } for (const o of WARDROBE[g]) { const s = leadSpec(g, putOn(o.worn, START[g])); expect(decent(s, items as never), o.name).toBe(s); } }
  });
  it('the seven outfits are made of pieces the lead owns from the start', () => {
    for (const g of BOTH) { const mine = owned(g, []); for (const o of WARDROBE[g]) for (const [tab, id] of Object.entries(o.worn)) { const x = garment(g, tab as never, id); expect(x, `${o.name}: ${id}`).toBeTruthy(); expect(mine(x!), `${o.name}: ${id}`).toBe(true); } for (const [tab, id] of Object.entries(START[g])) expect(garment(g, tab as never, id), id).toBeTruthy(); }
  });
  it('a dress is worn alone, and choosing a bottom takes it off', () => {
    const dressed = change('female', START.female, 'top', 'gown-floral'); expect(leadSpec('female', dressed).wear.some((w) => /skirt|jeans|trousers/.test(w.id))).toBe(false);
    const again = change('female', dressed, 'bottom', 'baggy'); expect(garment('female', 'top', again.top)!.whole).toBeFalsy(); expect(leadSpec('female', again).wear.some((w) => w.id === 'jeans_baggy')).toBe(true);
  });
  it('unknown pieces from an old or broken save fall back to something wearable', () => {
    for (const g of BOTH) { const s = leadSpec(g, { top: 'nonsense', bottom: 'nothing', hair: 'gone' }); expect(decent(s, items as never).wear.length).toBeGreaterThanOrEqual(2); }
  });
  it('dressing up counts, and never leaves the scale', () => {
    for (const g of BOTH) { const plain = styleOf(g, START[g]); let best = 0; for (const x of CLOSET[g]) { const s = styleOf(g, change(g, START[g], x.tab, x.id)); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(5); best = Math.max(best, s); } expect(best).toBeGreaterThan(plain); }
  });
});
