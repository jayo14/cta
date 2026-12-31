import type { Worn } from './Closet';

/** An outfit a lead owns from the start. Pure data, no rendering. */
export interface Look {
  name: string;
  desc: string;
  /** how it goes down on campus, 0..5 */
  style: number;
  /** the same outfit from the pieces in Closet.ts */
  worn: Worn;
}

export type BagKind = 'slim' | 'campus' | 'cargo' | 'leather' | 'tote' | 'canvas';
/** Hangs from one shoulder by two handles; the others go on the back. */
export const onShoulder = (k: BagKind) => k === 'tote' || k === 'canvas';
/** Bags are chosen apart from clothes, and most days a lead carries none. Prices in naira, near what they cost in Lagos in December 2026. */
export const BAGS: Record<BagKind, { name: string; desc: string; price: number; style: number; color: number; crowd: number[] }> = {
  slim: { name: 'PONESU Slim', desc: 'Flat black laptop bag. The one everybody is carrying.', price: 18000, style: 3, color: 0x202329, crowd: [0x202329, 0x202329, 0x1b2436, 0x3a3e45] },
  campus: { name: 'PONESU Campus', desc: 'Round top, plenty of pockets. Has survived secondary school.', price: 25000, style: 1, color: 0x24272c, crowd: [0x24272c, 0x1f2c4d, 0x7a1f24, 0x4a4f57] },
  cargo: { name: 'PONESU Cargo', desc: 'Box pockets and an orange tag. Swallows a whole hostel.', price: 28000, style: 2, color: 0x2a2c30, crowd: [0x2a2c30, 0x3c4a34, 0x24272c] },
  leather: { name: 'IKO Handmade', desc: 'Leather, clips and an all-over print. A student cuts and sews every one himself.', price: 45000, style: 5, color: 0x8a5a34, crowd: [0x8a5a34, 0x5c5f66, 0x3b3f4a] },
  tote: { name: 'Leather Tote', desc: 'Stands up straight on its own, like its owner.', price: 22000, style: 3, color: 0x643c24, crowd: [0x3b2118, 0x17181b, 0xa88a62, 0x5a2430] },
  canvas: { name: 'Plain Canvas Tote', desc: 'Cotton, no print, nothing in it yet. First semester has only just begun.', price: 6500, style: 1, color: 0xd9cdb4, crowd: [0xd9cdb4, 0xd9cdb4, 0xe6dfd0, 0x2a2b2e, 0x5b6b58] },
};
export type LaptopKind = 'elite' | 'tinka' | 'mango';
/** Second-hand prices. The EliteBuk is near what Jiji sellers asked for the real thing in December 2026; the other two are our estimate. */
export const LAPTOPS: Record<LaptopKind, { name: string; desc: string; price: number; style: number }> = {
  elite: { name: 'EX EliteBuk 840', desc: 'Silver, UK used, loud speakers. Half the class has one.', price: 490000, style: 1 },
  tinka: { name: 'TinkaPad T14', desc: 'Black with a red nub. Has fallen twice and does not care.', price: 400000, style: 1 },
  mango: { name: 'MangoBook Pro 14', desc: 'Heavy, quiet and very expensive. People will ask to hold it.', price: 1300000, style: 3 },
};
/** the laptop each lead arrives with */
export const FIRST_LAPTOP: Record<'male' | 'female', LaptopKind> = { male: 'tinka', female: 'elite' };

/** what each lead can carry, and what they already own on the first day */
export const CARRIES: Record<'male' | 'female', { all: BagKind[]; owned: BagKind[]; worn: BagKind | null }> = {
  male: { all: ['slim', 'campus', 'cargo', 'leather'], owned: ['campus'], worn: null },
  female: { all: ['canvas', 'tote', 'slim', 'campus', 'leather'], owned: ['canvas'], worn: 'canvas' },
};
/** Is the laptop in the bag on the first day? Hers stays on the desk in the hostel: a fresher comes in with an empty bag. */
export const PACKED: Record<'male' | 'female', boolean> = { male: true, female: false };

/** How the campus reads you, 0..1, from clothes and bag together, and the laptop if people can see it. */
export function status(l: { style: number }, bag: BagKind | null, laptop: LaptopKind | null = null) { return Math.min(1, (l.style + (bag ? BAGS[bag].style : 0) + (bag === 'tote' && laptop ? LAPTOPS[laptop].style : 0)) / 10); }
export function statusName(s: number) { return s >= 0.8 ? 'Stylish' : s >= 0.55 ? 'Sharp' : s >= 0.3 ? 'Neat' : 'Plain'; }
/** Looking expensive opens doors, but nobody gives change to a person carrying a ₦45,000 bag. */
export function begChance(s: number) { return 0.4 - 0.34 * s; }

/** Keep seven each: saves made before M5 store an index into a list of seven. The first is worn at the start. */
export const WARDROBE: Record<'male' | 'female', Look[]> = {
  male: [
    { name: 'Campus Casual', desc: 'White tee, dark jeans.', style: 2, worn: { top: 'white-tee', bottom: 'dark-jeans', shoes: 'old-sneakers' } },
    { name: 'Department Tee', desc: 'Physics with Electronics, 100 level.', style: 1, worn: { top: 'dept-tee', bottom: 'work-trousers', shoes: 'old-sneakers' } },
    { name: 'Ankara Friday', desc: 'Native top, plain trousers.', style: 3, worn: { top: 'ankara-top', bottom: 'plain-trousers', shoes: 'brown-loafers' } },
    { name: 'Five-a-Side', desc: 'Green jersey for the evening ball.', style: 2, worn: { top: 'jersey-ten', bottom: 'ball-shorts', shoes: 'white-boots' } },
    { name: 'Generator Repairs', desc: 'Old grey tee and work trousers. Smells of petrol.', style: 0, worn: { top: 'grey-tee', bottom: 'work-trousers', shoes: 'old-sneakers' } },
    { name: 'Party Gold', desc: 'Lace for somebody\'s uncle\'s 60th.', style: 5, worn: { top: 'gold-lace', bottom: 'white-trousers', shoes: 'brown-loafers' } },
    { name: 'All Black Everything', desc: 'Nobody will see you at night.', style: 4, worn: { top: 'black-tee', bottom: 'plain-trousers', shoes: 'old-sneakers' } },
  ],
  female: [
    { name: 'Campus Casual', desc: 'Cream tee, denim skirt.', style: 2, worn: { top: 'cream-tee', bottom: 'denim-skirt', shoes: 'cream-sneakers' } },
    { name: 'Department Tee', desc: 'Marketing, 100 level.', style: 1, worn: { top: 'dept-tee', bottom: 'dark-skirt', shoes: 'cream-sneakers' } },
    { name: 'Ankara Two-Piece', desc: 'Matching top and skirt, sewn at home in Enugu.', style: 4, worn: { top: 'ankara-top', bottom: 'ankara-skirt', shoes: 'gold-sandals' } },
    { name: 'Business Centre', desc: 'Teal top and checked skirt for a day of printing.', style: 3, worn: { top: 'teal-top', bottom: 'check-skirt', shoes: 'black-flats' } },
    { name: 'Lagos Red', desc: 'Red top, black skirt.', style: 3, worn: { top: 'red-top', bottom: 'black-skirt', shoes: 'red-flats' } },
    { name: 'Party Lilac', desc: 'Lace set for weddings and long photographs.', style: 5, worn: { top: 'lilac-lace', bottom: 'lilac-wrapper', shoes: 'gold-sandals' } },
    { name: 'All Black Everything', desc: 'Serious face, serious business.', style: 4, worn: { top: 'black-top', bottom: 'black-skirt', shoes: 'black-flats' } },
  ],
};

/** The look a saved outfit number means; anything unknown falls back to the first. */
export function look(gender: 'male' | 'female', i: number): Look { return WARDROBE[gender][i] ?? WARDROBE[gender][0]; }
