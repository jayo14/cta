/** What each lead owns. Pure data, no rendering. */
export interface Look {
  name: string;
  desc: string;
  /** sRGB colours */
  top: number; bottom: number; shoes: number;
  /** colours: ground, main, accent */
  print?: { kind: 'wax' | 'lace' | 'check'; colors: [number, number, number]; on: 'top' | 'bottom' | 'both' };
  badge?: { text: string; color: number };
  bag?: { kind: 'backpack' | 'crossbody'; color: number };
}

/** Keep seven each: saves made before M5 store an index into a list of seven. The first is worn at the start. */
export const WARDROBE: Record<'male' | 'female', Look[]> = {
  male: [
    { name: 'Campus Casual', desc: 'White tee, dark jeans, backpack.', top: 0xe6e3dc, bottom: 0x272a31, shoes: 0x1d1e20, bag: { kind: 'backpack', color: 0x23262b } },
    { name: 'Department Tee', desc: 'Mechanical Engineering, 100 level.', top: 0x1c2f52, bottom: 0x6b6250, shoes: 0x1d1e20, badge: { text: 'MECH\nENGINEERING', color: 0xf2c14e } },
    { name: 'Ankara Friday', desc: 'Native top, plain trousers.', top: 0x1f5fa8, bottom: 0x1b1e2b, shoes: 0x3a2a1e, print: { kind: 'wax', colors: [0x12305c, 0xe08a1e, 0xf0e2c0], on: 'top' } },
    { name: 'Five-a-Side', desc: 'Green jersey for the evening ball.', top: 0x0b7a3e, bottom: 0x101513, shoes: 0xe4e2dc, badge: { text: '10', color: 0xf4f4ee } },
    { name: 'Generator Repairs', desc: 'Old grey tee and work trousers. Smells of petrol.', top: 0x74777a, bottom: 0x4a4a33, shoes: 0x2a2521, bag: { kind: 'backpack', color: 0x6b5a2c } },
    { name: 'Owambe Gold', desc: 'Lace for somebody\'s uncle\'s 60th.', top: 0xd4a017, bottom: 0xe9dfc6, shoes: 0x4b2e1a, print: { kind: 'lace', colors: [0xc9971a, 0xe8c766, 0xfff3cf], on: 'top' } },
    { name: 'All Black Everything', desc: 'Nobody go see you for night.', top: 0x18181b, bottom: 0x141416, shoes: 0x0f0f11 },
  ],
  female: [
    { name: 'Campus Casual', desc: 'Cream tee, denim skirt, crossbody bag.', top: 0xe8e2d6, bottom: 0x46566f, shoes: 0xd9d2c4, bag: { kind: 'crossbody', color: 0x8a5a36 } },
    { name: 'Department Tee', desc: 'Computer Science, 100 level.', top: 0x4b2a63, bottom: 0x23262e, shoes: 0xd9d2c4, badge: { text: 'COMPUTER\nSCIENCE', color: 0x7fe0c8 } },
    { name: 'Ankara Two-Piece', desc: 'Matching top and skirt, sewn at home in Enugu.', top: 0xb3202a, bottom: 0xb3202a, shoes: 0xe9e1cf, print: { kind: 'wax', colors: [0x7a1430, 0xf0a51e, 0xf6ead0], on: 'both' } },
    { name: 'Business Centre', desc: 'Teal top and checked skirt for a day of printing.', top: 0x1f7f7a, bottom: 0xcbb48a, shoes: 0x2b2420, print: { kind: 'check', colors: [0xcbb48a, 0x6d4a2f, 0x1f5f5c], on: 'bottom' }, bag: { kind: 'crossbody', color: 0x2b2420 } },
    { name: 'Lagos Red', desc: 'Red top, black skirt.', top: 0xb3202a, bottom: 0x1a1a1e, shoes: 0xb3202a },
    { name: 'Owambe Lilac', desc: 'Lace set for weddings and free jollof.', top: 0x9a7fc0, bottom: 0x9a7fc0, shoes: 0xd8c48a, print: { kind: 'lace', colors: [0x8a6cb4, 0xc9b3e6, 0xf6ecff], on: 'both' } },
    { name: 'All Black Everything', desc: 'Serious face, serious business.', top: 0x18181b, bottom: 0x141416, shoes: 0x0f0f11, bag: { kind: 'crossbody', color: 0x3a1520 } },
  ],
};

/** The look a saved outfit number means; anything unknown falls back to the first. */
export function look(gender: 'male' | 'female', i: number): Look { return WARDROBE[gender][i] ?? WARDROBE[gender][0]; }
