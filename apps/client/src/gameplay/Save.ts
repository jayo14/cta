import type { AcademicsSave } from './Academics';
import type { Worn } from './Closet';
import type { StorySave } from './Story';

/** Single-slot save game in localStorage. */
export interface SaveData {
  v: 1;
  gender: 'male' | 'female';
  money: number;
  sapa: number;
  health: number;
  time: number;
  pos: [number, number, number];
  stats: { hustles: number; earned: number };
  /** ids of finished story missions */
  missions?: string[];
  /** where the current mission has got to, and the school record */
  story?: StorySave;
  school?: AcademicsSave;
  /** hostel: outfit index, wardrobe stash, day counter, last day spare ammo was taken */
  outfit?: number;
  /** what the lead has on (one id per section of gameplay/Closet.ts), what they bought, and the outfits they put together. Older saves only have `outfit` */
  worn?: Worn; closet?: string[]; outfits?: { name: string; worn: Worn }[];
  /** bags owned, and the one being carried (null: none; absent in older saves) */
  bags?: string[];
  bag?: string | null;
  /** laptops owned, the one in use, and whether it goes in the bag */
  laptops?: string[]; laptop?: string | null; packed?: boolean;
  stash?: number;
  day?: number;
  ammoDay?: number;
  /** weapons carried / in hand, and pistol [mag, reserve] */
  weapons?: { owned: string[]; current: string };
  ammo?: [number, number];
  savedAt: number;
}

const KEY = 'cta.save.v1';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const store = (): Store | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

function valid(d: any): d is SaveData {
  return d && d.v === 1 && (d.gender === 'male' || d.gender === 'female') &&
    Number.isFinite(d.money) && Number.isFinite(d.sapa) && Number.isFinite(d.time) &&
    Array.isArray(d.pos) && d.pos.length === 3 && d.pos.every(Number.isFinite);
}

export function loadSave(s: Store | null = store()): SaveData | null {
  try {
    const raw = s?.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!valid(d)) return null;
    d.stats ??= { hustles: 0, earned: 0 };
    d.health = Number.isFinite(d.health) ? d.health : 100;
    return d;
  } catch { return null; }
}

export function writeSave(d: Omit<SaveData, 'v' | 'savedAt'>, s: Store | null = store()) {
  try { s?.setItem(KEY, JSON.stringify({ ...d, v: 1, savedAt: Date.now() })); return true; } catch { return false; }
}

export function clearSave(s: Store | null = store()) { try { s?.removeItem(KEY); } catch { /* ignore */ } }
