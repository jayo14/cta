import type { Makeup, Spec, Wear } from '../people/Spec';

/**
 * Everything the two leads can put on in the hostel room. The same garments the campus wears
 * (docs/reference/how-students-dress.md). Prices in naira, near what they cost in Lagos in December 2026.
 */
export type Lead = 'male' | 'female';
export const TABS = ['sets', 'top', 'bottom', 'jacket', 'shoes', 'hair', 'face', 'hat', 'eyes', 'jewellery'] as const;
export type Tab = (typeof TABS)[number];
export const TAB_NAMES: Record<Tab, string> = { sets: 'Outfits', top: 'Tops', bottom: 'Bottoms', jacket: 'Layers', shoes: 'Shoes', hair: 'Hair', face: 'Face', hat: 'Headwear', eyes: 'Glasses', jewellery: 'Extras' };
export interface Garment {
  id: string; tab: Exclude<Tab, 'sets'>; name: string; desc: string; price: number;
  /** how it goes down on campus, 0..5 */
  style: number;
  wear?: Wear[]; hair?: Spec['hair'];
  /** lips, make-up or beard */
  face?: Partial<Pick<Spec, 'lips' | 'liner' | 'shine' | 'makeup' | 'beard' | 'nails'>>;
  /** a dress or a robe: nothing else on top or below */
  whole?: boolean;
}
/** What somebody has on: one of each, by id. */
export type Worn = Partial<Record<Exclude<Tab, 'sets'>, string>>;

const WHITE = 0xf1efe9, CREAM = 0xe6dcc6, BLACK = 0x17181b, NAVY = 0x1b2742, DARK = 0x15100d, SILVER = 0xc9ccd2, GOLD = 0xd2a94a;
const denim = (id: string, a: number, b: number, t = 0xc79a5b): Wear => ({ id, a, b, t, print: 'denim', gloss: 0.05 });
const socks: Wear = { id: 'socks', a: WHITE, gloss: 0 };
const sneaker = (c: number): Wear => ({ id: 'sneaker_low', a: WHITE, b: 0xefece4, c, t: 0xd8d4ca, gloss: 0.25 });
const loafer: Wear = { id: 'loafer', a: 0x15110f, b: 0x100d0c, c: 0xc0a060, t: 0x4a3527, gloss: 0.75 };

const MEN: Garment[] = [
  { id: 'white-tee', tab: 'top', name: 'White Tee', desc: 'Plain, clean, goes with everything you own.', price: 0, style: 2, wear: [{ id: 'tee_fit', a: 0xe6e3dc }] },
  { id: 'dept-tee', tab: 'top', name: 'Department Tee', desc: 'Physics with Electronics, 100 level.', price: 0, style: 1, wear: [{ id: 'tee_over', a: 0x1c2f52, chest: 'dept_physics', ink: [0xf2c14e, WHITE] }] },
  { id: 'ankara-top', tab: 'top', name: 'Ankara Top', desc: 'For Fridays, and for aunties.', price: 0, style: 3, wear: [{ id: 'buba_short', a: 0x12305c, b: 0xe08a1e, c: 0xf0e2c0, t: 0xe08a1e, print: 'wax_discs' }] },
  { id: 'jersey-ten', tab: 'top', name: 'Green Ten', desc: 'The jersey for the evening ball.', price: 0, style: 2, wear: [{ id: 'jersey', a: 0x0b7a3e, t: WHITE, back: 'ten', chest: 'small_mark', ink: [0xf4f4ee, BLACK], gloss: 0.3 }] },
  { id: 'grey-tee', tab: 'top', name: 'Old Grey Tee', desc: 'Smells of petrol. For repairs.', price: 0, style: 0, wear: [{ id: 'tee_over', a: 0x74777a }] },
  { id: 'gold-lace', tab: 'top', name: 'Gold Lace Senator', desc: 'Lace for somebody\'s uncle\'s 60th.', price: 0, style: 5, wear: [{ id: 'senator', a: 0xc9971a, b: 0xe8c766, t: 0xfff3cf, print: 'lace' }] },
  { id: 'black-tee', tab: 'top', name: 'Black Oversized Tee', desc: 'Nobody will see you at night.', price: 0, style: 4, wear: [{ id: 'tee_over', a: BLACK }] },
  { id: 'crop-cream', tab: 'top', name: 'Crop Shirt, Cream', desc: 'As wide as it is long. The sleeves have their own weather.', price: 5000, style: 4, wear: [{ id: 'shirt_wide', a: CREAM, t: 0xe8e4da }] },
  { id: 'crop-check', tab: 'top', name: 'Crop Shirt, Checked', desc: 'The one everybody is ordering this semester.', price: 5000, style: 4, wear: [{ id: 'shirt_wide', a: WHITE, b: 0x3a4f78, c: 0xe0a03a, t: WHITE, print: 'plaid' }] },
  { id: 'crop-leaf', tab: 'top', name: 'Crop Shirt, Leaves', desc: 'Loud from the front, louder from the back.', price: 5500, style: 5, wear: [{ id: 'shirt_wide', a: 0xf0e8dc, b: 0x2f6b4a, c: 0xc65a5a, t: WHITE, print: 'leaves' }] },
  { id: 'open-shirt', tab: 'top', name: 'Open Shirt over White', desc: 'Buttons are for people in a hurry.', price: 6500, style: 4, wear: [{ id: 'tank', a: WHITE }, { id: 'shirt_open', a: 0xa9c4e0, t: WHITE }] },
  { id: 'loud-tee', tab: 'top', name: 'Loud Tee', desc: 'It says what you are thinking.', price: 6000, style: 3, wear: [{ id: 'tee_boxy', a: 0x8f2f3a, chest: 'loud', ink: [WHITE, 0xe0a03a] }] },
  { id: 'polo-navy', tab: 'top', name: 'Navy Polo', desc: 'Sensible. Lecturers like it.', price: 7000, style: 2, wear: [{ id: 'polo', a: NAVY, t: WHITE }] },
  { id: 'office-white', tab: 'top', name: 'White Office Shirt', desc: 'Tucked in, sleeves down. For days the department is looking.', price: 8000, style: 3, wear: [{ id: 'shirt_tuck', a: WHITE, t: 0xe8e6e0 }] },
  { id: 'office-blue', tab: 'top', name: 'Sky Blue Shirt and Tie', desc: 'You look like you have an interview.', price: 11000, style: 4, wear: [{ id: 'shirt_tuck', a: 0xa9c4e0, t: 0xe8e6e0 }, { id: 'necktie', a: NAVY, t: 0xb9bfc8 }] },
  { id: 'hoodie-black', tab: 'top', name: 'Black Hoodie', desc: 'For harmattan mornings and bad moods.', price: 14000, style: 3, wear: [{ id: 'hoodie', a: BLACK, t: 0xd8d4c8 }] },
  { id: 'singlet', tab: 'top', name: 'Black Singlet', desc: 'Off campus only. The gate has opinions.', price: 2500, style: 1, wear: [{ id: 'tank', a: BLACK }] },
  { id: 'kaftan-sky', tab: 'top', name: 'Sky Blue Kaftan', desc: 'Long, cool and very Friday.', price: 22000, style: 4, wear: [{ id: 'kaftan', a: 0x9fb4c4, t: 0xf1efe9 }] },

  { id: 'dark-jeans', tab: 'bottom', name: 'Dark Jeans', desc: 'Straight legs, no surprises.', price: 0, style: 2, wear: [denim('jeans_straight', 0x26334a, 0x5c7088)] },
  { id: 'work-trousers', tab: 'bottom', name: 'Work Trousers', desc: 'They have met every generator in the hostel.', price: 0, style: 0, wear: [{ id: 'cargos', a: 0x4a4a33, t: 0x2a2a20 }] },
  { id: 'plain-trousers', tab: 'bottom', name: 'Plain Black Trousers', desc: 'Pressed on Sunday night, if there is light.', price: 0, style: 3, wear: [{ id: 'trousers_office', a: BLACK, t: 0x17120f }] },
  { id: 'white-trousers', tab: 'bottom', name: 'Cream Trousers', desc: 'Keep away from the buka.', price: 0, style: 4, wear: [{ id: 'trousers_office', a: 0xe9dfc6, t: 0x4b2e1a }] },
  { id: 'ball-shorts', tab: 'bottom', name: 'Ball Shorts', desc: 'Black mesh, white edge.', price: 0, style: 1, wear: [{ id: 'shorts_mesh', a: 0x101513, t: WHITE, gloss: 0.3 }] },
  { id: 'baggy-blue', tab: 'bottom', name: 'Baggy Jeans, Light', desc: 'They pool on the shoe. That is the point.', price: 12000, style: 4, wear: [denim('jeans_baggy', 0x7f9bb8, 0xd5e0ea)] },
  { id: 'baggy-black', tab: 'bottom', name: 'Baggy Jeans, Washed Black', desc: 'Room for a phone, a charger and lunch.', price: 12000, style: 4, wear: [denim('jeans_baggy', 0x24262b, 0x5d6167, 0x5d6167)] },
  { id: 'wide-charcoal', tab: 'bottom', name: 'Wide Trousers, Charcoal', desc: 'Your grandfather\'s cut. Your semester\'s fashion.', price: 13000, style: 4, wear: [{ id: 'trousers_wide', a: 0x33353a, t: 0x17120f }] },
  { id: 'jorts', tab: 'bottom', name: 'Jorts', desc: 'Not through the First Gate before noon.', price: 8000, style: 3, wear: [denim('jorts', 0x7f9bb8, 0xd5e0ea)] },
  { id: 'cargo-olive', tab: 'bottom', name: 'Olive Cargos', desc: 'Pockets for every excuse.', price: 11000, style: 3, wear: [{ id: 'cargos', a: 0x55583f, t: 0x2a2a24 }] },
  { id: 'track', tab: 'bottom', name: 'Track Trousers', desc: 'Two stripes. Three would be a lawsuit.', price: 9000, style: 2, wear: [{ id: 'track_wide', a: BLACK, t: WHITE, gloss: 0.3 }] },

  { id: 'no-layer', tab: 'jacket', name: 'Nothing over it', desc: 'It is thirty-one degrees.', price: 0, style: 0 },
  { id: 'denim-jacket', tab: 'jacket', name: 'Denim Jacket', desc: 'Security may ask you to take it off.', price: 16000, style: 3, wear: [denim('jacket_denim', 0x3f5878, 0x9db4cc)] },
  { id: 'varsity', tab: 'jacket', name: 'Varsity Jacket', desc: 'Navy and cream. No sport was played.', price: 21000, style: 4, wear: [{ id: 'jacket_varsity', a: NAVY, t: CREAM }] },
  { id: 'blouson', tab: 'jacket', name: 'Olive Blouson', desc: 'Short, zipped, looks like a plan.', price: 18000, style: 3, wear: [{ id: 'jacket_blouson', a: 0x4d5b3a, t: 0x2a241e }] },
  { id: 'blazer', tab: 'jacket', name: 'Charcoal Blazer', desc: 'For presentations and for asking for extensions.', price: 32000, style: 5, wear: [{ id: 'blazer', a: 0x33353a, t: BLACK }] },

  { id: 'old-sneakers', tab: 'shoes', name: 'Black Canvas', desc: 'Two years old and still going to class.', price: 0, style: 2, wear: [socks, { id: 'canvas', a: BLACK, b: 0xefece3, c: 0xe9e6dd, t: 0xd8d4c8, gloss: 0.05 }] },
  { id: 'white-boots', tab: 'shoes', name: 'White Trainers', desc: 'Grass stains tell the story.', price: 0, style: 2, wear: [socks, sneaker(0x1f5a40)] },
  { id: 'brown-loafers', tab: 'shoes', name: 'Brown Loafers', desc: 'Borrowed from an uncle. Never returned.', price: 0, style: 4, wear: [{ ...loafer, a: 0x3b2115 }] },
  { id: 'pam', tab: 'shoes', name: 'Pam, Black', desc: 'Palm slippers. Dress up or down.', price: 9000, style: 4, wear: [{ id: 'pam', a: 0x17120f, b: 0x2a1c12, c: 0x8a6a3a, gloss: 0.6 }] },
  { id: 'pam-cross', tab: 'shoes', name: 'Pam, Crossed', desc: 'Two bands, hand-stitched in Mushin.', price: 10000, style: 4, wear: [{ id: 'pam_cross', a: 0x54321f, b: 0x2a1c12, gloss: 0.55 }] },
  { id: 'clogs-grey', tab: 'shoes', name: 'Closed Clogs', desc: 'What the school says you should wear.', price: 7000, style: 2, wear: [{ id: 'clogs', a: 0x8d8f93, b: 0x8d8f93, t: 0x202224 }] },
  { id: 'slides-socks', tab: 'shoes', name: 'Slides and White Socks', desc: 'The hostel\'s national dress.', price: 5000, style: 2, wear: [socks, { id: 'slides', a: BLACK, b: 0x232529, c: WHITE }] },
  { id: 'chunky', tab: 'shoes', name: 'Chunky Trainers', desc: 'Add three centimetres and some confidence.', price: 24000, style: 4, wear: [socks, { id: 'sneaker_chunky', a: WHITE, b: 0xeceae4, c: 0xb9bdc2, t: 0xd8d4ca }] },
  { id: 'black-loafers', tab: 'shoes', name: 'Thick-Soled Loafers', desc: 'They announce you in the corridor.', price: 26000, style: 5, wear: [loafer] },

  { id: 'taper', tab: 'hair', name: 'Rounded Afro, Taper', desc: 'Sharp line, soft top. Yours since secondary school.', price: 2000, style: 2, hair: { id: 'taper', color: DARK } },
  { id: 'low', tab: 'hair', name: 'Low Cut', desc: 'Ten minutes at the barber\'s.', price: 1500, style: 2, hair: { id: 'low_cut', color: DARK } },
  { id: 'fade', tab: 'hair', name: 'High Fade', desc: 'Skin at the sides, order on top.', price: 2500, style: 3, hair: { id: 'fade', color: DARK } },
  { id: 'waves', tab: 'hair', name: '360 Waves', desc: 'Brush, durag, brush, durag.', price: 3000, style: 4, hair: { id: 'waves', color: DARK } },
  { id: 'sponge', tab: 'hair', name: 'Sponge Twists', desc: 'Thirty circles with a sponge.', price: 3000, style: 4, hair: { id: 'sponge', color: DARK } },
  { id: 'sponge-blond', tab: 'hair', name: 'Sponge Twists, Blond Tips', desc: 'Your mother has seen the picture.', price: 7000, style: 4, hair: { id: 'sponge', color: DARK, tip: 0xc79a55 } },
  { id: 'afro', tab: 'hair', name: 'Full Afro', desc: 'Needs a comb and patience.', price: 1000, style: 3, hair: { id: 'afro_men', color: DARK } },
  { id: 'cornrows', tab: 'hair', name: 'Cornrows', desc: 'All back, eight rows, two hours of gossip.', price: 5000, style: 4, hair: { id: 'all_back', color: DARK } },
  { id: 'locs', tab: 'hair', name: 'Short Locs', desc: 'Some people will cross the road. Their loss.', price: 12000, style: 4, hair: { id: 'short_locs', color: DARK } },
  { id: 'curls', tab: 'hair', name: 'Curly Top', desc: 'Burst fade with loose curls.', price: 6000, style: 4, hair: { id: 'curls_top', color: DARK } },

  { id: 'clean', tab: 'face', name: 'Clean Shaven', desc: 'Nineteen, or about to be.', price: 0, style: 2, face: { beard: undefined } },
  { id: 'tache', tab: 'face', name: 'Thin Moustache', desc: 'It took all of first semester.', price: 500, style: 2, face: { beard: [0, 0.75] } },
  { id: 'goatee', tab: 'face', name: 'Chin Beard', desc: 'You look like you know a mechanic.', price: 500, style: 3, face: { beard: [1, 0.9] } },
  { id: 'strap', tab: 'face', name: 'Chin Strap', desc: 'One thin line, very straight.', price: 1000, style: 3, face: { beard: [2, 0.95] } },
  { id: 'full', tab: 'face', name: 'Short Full Beard', desc: 'People will start calling you sir.', price: 1000, style: 3, face: { beard: [3, 0.85] } },

  { id: 'no-hat', tab: 'hat', name: 'Nothing', desc: 'Let them see the haircut.', price: 0, style: 0 },
  { id: 'cap-black', tab: 'hat', name: 'Black Cap', desc: 'Forbidden at the gate since 2025. Keep it in the bag.', price: 5000, style: 2, wear: [{ id: 'cap', a: BLACK, b: BLACK, gloss: 0.05 }] },
  { id: 'cap-back', tab: 'hat', name: 'Cap, Backwards', desc: 'Same cap, more opinions.', price: 5000, style: 3, wear: [{ id: 'cap_back', a: 0x5a2430, b: 0x5a2430, gloss: 0.05 }] },
  { id: 'bucket', tab: 'hat', name: 'Bucket Hat', desc: 'Shade for you and one friend.', price: 4500, style: 3, wear: [{ id: 'bucket', a: 0xc9b48c, b: 0x6b5a3a, gloss: 0.05 }] },
  { id: 'beanie', tab: 'hat', name: 'Beanie', desc: 'In this heat. Respect.', price: 3500, style: 3, wear: [{ id: 'beanie', a: 0x2a2d31, b: 0x2a2d31, gloss: 0.05 }] },
  { id: 'fila', tab: 'hat', name: 'Fila', desc: 'The folded cap. Lean it to the right.', price: 9000, style: 4, wear: [{ id: 'fila', a: 0x5a1a26, b: 0xc9a25a, gloss: 0.1 }] },

  { id: 'no-glasses', tab: 'eyes', name: 'Nothing', desc: 'Perfect sight. Allegedly.', price: 0, style: 0 },
  { id: 'glasses', tab: 'eyes', name: 'Thick Black Frames', desc: 'Adds ten marks to any answer.', price: 6000, style: 3, wear: [{ id: 'glasses', a: BLACK, gloss: 0.8 }] },
  { id: 'round', tab: 'eyes', name: 'Round Gold Frames', desc: 'For reading, and for looking as if you read.', price: 7000, style: 3, wear: [{ id: 'glasses_round', a: 0xa8843a, gloss: 0.8 }] },
  { id: 'shades', tab: 'eyes', name: 'Dark Shades', desc: 'Not in the lecture theatre.', price: 5000, style: 4, wear: [{ id: 'shades', a: 0x111111, b: 0x0a0b0d, gloss: 0.9 }] },
  { id: 'slim-shades', tab: 'eyes', name: 'Slim Shades', desc: 'They hide very little.', price: 5500, style: 4, wear: [{ id: 'shades_slim', a: 0xc0c0c4, b: 0x15181d, gloss: 0.9 }] },

  { id: 'no-extras', tab: 'jewellery', name: 'Nothing', desc: 'You are the accessory.', price: 0, style: 0 },
  { id: 'watch', tab: 'jewellery', name: 'Silver Watch', desc: 'It is right twice a day, like the timetable.', price: 9000, style: 2, wear: [{ id: 'watch', a: 0x17120f, b: 0xe8e6e0, c: SILVER }] },
  { id: 'chain', tab: 'jewellery', name: 'Chain and Watch', desc: 'Thin silver, with a cross.', price: 12000, style: 4, wear: [{ id: 'chain_cross', a: 0, c: SILVER }, { id: 'watch', a: 0x17120f, b: 0x101216, c: SILVER }] },
  { id: 'beads', tab: 'jewellery', name: 'Beads', desc: 'Neck and wrist, brown and black.', price: 3500, style: 3, wear: [{ id: 'beads', a: 0x2a1a12, b: 0x8a5a34 }, { id: 'wrist_beads', a: 0x1a1410, b: 0xa0522d }] },
  { id: 'lanyard', tab: 'jewellery', name: 'ID Card', desc: 'On the blue lanyard. Security will greet you.', price: 0, style: 1, wear: [{ id: 'lanyard', a: 0x1f4a8a, b: 0xf2f0ea, c: 0xa8abb0, t: 0x4a4f58, metal: false }] },
  { id: 'headphones', tab: 'jewellery', name: 'Headphones', desc: 'Round the neck, like a warning.', price: 15000, style: 3, wear: [{ id: 'headphones', a: 0x1a1b1e, b: 0x3a3c42 }] },
];

const lips = (lips: number, liner: number, shine: number, makeup?: Makeup, nails?: number): Garment['face'] => ({ lips, liner, shine, makeup, nails });
const WOMEN: Garment[] = [
  { id: 'cream-tee', tab: 'top', name: 'Cream Tee', desc: 'Ironed. Obviously.', price: 0, style: 2, wear: [{ id: 'tee_fit', a: 0xe8e2d6 }] },
  { id: 'dept-tee', tab: 'top', name: 'Department Tee', desc: 'Marketing, 100 level.', price: 0, style: 1, wear: [{ id: 'tee_over', a: 0x4b2a63, chest: 'dept_marketing', ink: [0x7fe0c8, WHITE] }] },
  { id: 'ankara-top', tab: 'top', name: 'Ankara Peplum', desc: 'Sewn at home in Enugu, with the matching skirt.', price: 0, style: 4, wear: [{ id: 'blouse_peplum', a: 0x7a1430, b: 0xf0a51e, c: 0xf6ead0, t: 0xf0a51e, print: 'wax_fans' }] },
  { id: 'teal-top', tab: 'top', name: 'Teal Long Sleeve', desc: 'For a day of printing.', price: 0, style: 3, wear: [{ id: 'long_tee', a: 0x1f7f7a }] },
  { id: 'red-top', tab: 'top', name: 'Lagos Red', desc: 'Seen from the Second Gate.', price: 0, style: 3, wear: [{ id: 'tee_fit', a: 0xb3202a }] },
  { id: 'lilac-lace', tab: 'top', name: 'Lilac Lace Buba', desc: 'For weddings and long photographs.', price: 0, style: 5, wear: [{ id: 'buba', a: 0x8a6cb4, b: 0xc9b3e6, t: 0xf6ecff, print: 'lace' }] },
  { id: 'black-top', tab: 'top', name: 'Black Long Sleeve', desc: 'Serious face, serious business.', price: 0, style: 4, wear: [{ id: 'long_tee', a: BLACK }] },
  { id: 'office-white', tab: 'top', name: 'White Office Shirt', desc: 'Tucked in and buttoned. A receipt in human form.', price: 8000, style: 3, wear: [{ id: 'shirt_tuck', a: WHITE, t: 0xe8e6e0 }] },
  { id: 'office-pink', tab: 'top', name: 'Pink Office Shirt', desc: 'The department\'s colour on Wednesdays.', price: 8000, style: 3, wear: [{ id: 'shirt_tuck', a: 0xe3b4bd, t: 0xe8e6e0 }] },
  { id: 'baby-tee', tab: 'top', name: 'Baby Tee', desc: 'Small top, wide trousers. Those are the rules.', price: 4500, style: 4, wear: [{ id: 'tee_baby', a: WHITE, t: 0xb3202a, chest: 'flower', ink: [0xb3202a, 0xe0a03a] }] },
  { id: 'loud-tee', tab: 'top', name: 'Oversized Tee', desc: 'It says what you will not.', price: 6000, style: 3, wear: [{ id: 'tee_over', a: BLACK, chest: 'loud', ink: [WHITE, 0xe39ab4] }] },
  { id: 'open-shirt', tab: 'top', name: 'Open Shirt over Black', desc: 'A long evening shirt over a plain top.', price: 7500, style: 4, wear: [{ id: 'tank', a: BLACK }, { id: 'shirt_open', a: 0xe3b4bd, t: WHITE }] },
  { id: 'polo', tab: 'top', name: 'Striped Polo', desc: 'Neat enough for a tutorial.', price: 6500, style: 3, wear: [{ id: 'polo', a: WHITE, b: 0x23503c, t: 0x23503c, print: 'stripes' }] },
  { id: 'batwing', tab: 'top', name: 'Batwing Top', desc: 'Room to disagree with both arms.', price: 9000, style: 4, wear: [{ id: 'blouse_batwing', a: 0xb98d6a }] },
  { id: 'gown-floral', tab: 'top', name: 'Floral Midi Dress', desc: 'Church, brunch, and winning arguments.', price: 16000, style: 4, whole: true, wear: [{ id: 'gown_midi', a: 0x1c2238, b: 0xe7c7cf, c: 0x7fa08a, print: 'floral' }] },
  { id: 'gown-maxi', tab: 'top', name: 'Maxi Dress', desc: 'Sweeps the corridor better than the cleaner.', price: 18000, style: 4, whole: true, wear: [{ id: 'gown_maxi', a: 0xd9a7ad, b: WHITE, c: 0x8a3f50, print: 'floral_small' }] },
  { id: 'gown-office', tab: 'top', name: 'Fitted Office Dress', desc: 'Below the knee, above reproach.', price: 19000, style: 5, whole: true, wear: [{ id: 'gown_fitted', a: NAVY, t: NAVY }] },
  { id: 'adire', tab: 'top', name: 'Adire Boubou', desc: 'Indigo from Abeokuta. Everybody will ask.', price: 28000, style: 5, whole: true, wear: [{ id: 'boubou', a: 0x1a2f5e, b: 0xd7e2ee, t: 0xd7e2ee, print: 'adire_rings' }] },

  { id: 'denim-skirt', tab: 'bottom', name: 'Long Denim Skirt', desc: 'Pockets. Real ones.', price: 0, style: 2, wear: [denim('skirt_denim', 0x46566f, 0x9db4cc)] },
  { id: 'dark-skirt', tab: 'bottom', name: 'Dark Midi Skirt', desc: 'Pleated and patient.', price: 0, style: 1, wear: [{ id: 'skirt_midi', a: 0x23262e }] },
  { id: 'ankara-skirt', tab: 'bottom', name: 'Ankara Skirt', desc: 'The other half of the set.', price: 0, style: 4, wear: [{ id: 'skirt_maxi', a: 0x7a1430, b: 0xf0a51e, c: 0xf6ead0, print: 'wax_fans' }] },
  { id: 'check-skirt', tab: 'bottom', name: 'Checked Pencil Skirt', desc: 'Means business, at ₦30 a page.', price: 0, style: 3, wear: [{ id: 'skirt_pencil', a: 0xcbb48a, b: 0x6d4a2f, c: 0x1f5f5c, print: 'plaid' }] },
  { id: 'black-skirt', tab: 'bottom', name: 'Black Pencil Skirt', desc: 'Walk like the exam has already been marked.', price: 0, style: 3, wear: [{ id: 'skirt_pencil', a: BLACK, t: 0x17120f }] },
  { id: 'lilac-wrapper', tab: 'bottom', name: 'Lilac Lace Wrapper', desc: 'Tie it twice.', price: 0, style: 5, wear: [{ id: 'wrapper', a: 0x8a6cb4, b: 0xc9b3e6, t: 0xf6ecff, print: 'lace' }] },
  { id: 'baggy', tab: 'bottom', name: 'Baggy Jeans', desc: 'They belong to nobody\'s brother.', price: 12000, style: 4, wear: [denim('jeans_baggy', 0x7f9bb8, 0xd5e0ea)] },
  { id: 'flare', tab: 'bottom', name: 'Flared Jeans', desc: 'Your mother wore these. She will say so.', price: 13000, style: 4, wear: [denim('jeans_flare', 0x3f5878, 0x9db4cc)] },
  { id: 'straight', tab: 'bottom', name: 'Straight Jeans, Black', desc: 'For days with a lot of walking.', price: 10000, style: 3, wear: [denim('jeans_straight', 0x24262b, 0x5d6167, 0x5d6167)] },
  { id: 'wide-black', tab: 'bottom', name: 'Wide Black Trousers', desc: 'Move like a curtain, arrive like a judge.', price: 12000, style: 4, wear: [{ id: 'trousers_wide', a: BLACK, t: 0x17120f }] },
  { id: 'palazzo', tab: 'bottom', name: 'Printed Palazzo', desc: 'Two skirts pretending to be trousers.', price: 8000, style: 3, wear: [{ id: 'palazzo', a: 0xf0ead8, b: 0x2f6b4a, c: 0xc65a5a, print: 'leaves' }] },
  { id: 'cargos', tab: 'bottom', name: 'Cream Cargos', desc: 'Six pockets and no snacks.', price: 11000, style: 3, wear: [{ id: 'cargos', a: CREAM, t: 0x8a7a5a }] },

  { id: 'no-layer', tab: 'jacket', name: 'Nothing over it', desc: 'It is thirty-one degrees.', price: 0, style: 0 },
  { id: 'cardigan', tab: 'jacket', name: 'Camel Cardigan', desc: 'The library is always cold.', price: 9000, style: 3, wear: [{ id: 'cardigan', a: 0x9a7450, t: 0x2a241e }] },
  { id: 'denim-jacket', tab: 'jacket', name: 'Denim Jacket', desc: 'Security may ask you to take it off.', price: 16000, style: 3, wear: [denim('jacket_denim', 0x7f9bb8, 0xd5e0ea)] },
  { id: 'blazer', tab: 'jacket', name: 'Black Blazer', desc: 'Presentations, interviews, revenge.', price: 32000, style: 5, wear: [{ id: 'blazer', a: BLACK, t: BLACK }] },
  { id: 'waistcoat', tab: 'jacket', name: 'Waistcoat', desc: 'Over the white shirt. Trust it.', price: 11000, style: 4, wear: [{ id: 'waistcoat', a: 0x33353a, t: 0x17181b }] },

  { id: 'cream-sneakers', tab: 'shoes', name: 'Cream Trainers', desc: 'Wiped every evening.', price: 0, style: 2, wear: [socks, { id: 'sneaker_low', a: 0xe9e2d2, b: 0xefece4, c: 0xc9a36a, t: 0xd8d4ca }] },
  { id: 'black-flats', tab: 'shoes', name: 'Black Flats', desc: 'Quiet on tiles.', price: 0, style: 3, wear: [{ id: 'flats', a: BLACK, b: 0x1a1512, c: 0xc9a85a, t: 0x8a7060 }] },
  { id: 'red-flats', tab: 'shoes', name: 'Red Flats', desc: 'To match the top. On purpose.', price: 0, style: 3, wear: [{ id: 'flats', a: 0xb3202a, b: 0x1a1512, c: 0xc9a85a, t: 0x8a7060 }] },
  { id: 'gold-sandals', tab: 'shoes', name: 'Gold Sandals', desc: 'Thin straps, strong opinions.', price: 0, style: 4, wear: [{ id: 'sandals', a: GOLD, b: 0x2f2016, c: 0xc9a85a }] },
  { id: 'clogs-white', tab: 'shoes', name: 'White Clogs', desc: 'Allowed at the gate, and comfortable.', price: 7000, style: 3, wear: [{ id: 'clogs', a: WHITE, b: WHITE, t: 0x202224 }] },
  { id: 'slides', tab: 'shoes', name: 'Two-Strap Slides', desc: 'Black, with buckles. Half the campus has them.', price: 8000, style: 3, wear: [{ id: 'slides_buckle', a: BLACK, b: BLACK, c: 0xc9c4b8 }] },
  { id: 'loafers', tab: 'shoes', name: 'Chunky Loafers and Socks', desc: 'School shoes that grew up.', price: 26000, style: 5, wear: [socks, loafer] },
  { id: 'mary-janes', tab: 'shoes', name: 'Mary Janes', desc: 'One strap, small heel, no nonsense.', price: 17000, style: 4, wear: [{ id: 'mary_jane', a: BLACK, b: 0x120f0f, c: 0xc9c4b8, t: 0x6b5a4a, gloss: 0.75 }] },

  { id: 'all-back', tab: 'hair', name: 'All Back', desc: 'Nine straight rows. Tidy for two weeks.', price: 4000, style: 2, hair: { id: 'all_back', color: DARK } },
  { id: 'all-back-long', tab: 'hair', name: 'All Back, Long Braids', desc: 'Rows in front, thin braids over both shoulders.', price: 9000, style: 4, hair: { id: 'all_back_long', color: DARK } },
  { id: 'feed-in', tab: 'hair', name: 'Six Stitch Braids', desc: 'Big rows, long tails.', price: 10000, style: 4, hair: { id: 'feed_in', color: DARK } },
  { id: 'shuku', tab: 'hair', name: 'Shuku', desc: 'Everything up to the crown, and down again.', price: 7000, style: 4, hair: { id: 'shuku', color: DARK } },
  { id: 'braided-pony', tab: 'hair', name: 'High Braided Ponytail', desc: 'Neat rows up to one point. It swings when you leave.', price: 11000, style: 4, hair: { id: 'braided_pony', color: DARK } },
  { id: 'fulani', tab: 'hair', name: 'Fulani Braids', desc: 'Beads by the ears.', price: 12000, style: 5, hair: { id: 'fulani', color: DARK, second: 0xc9a25a } },
  { id: 'knotless', tab: 'hair', name: 'Knotless Braids', desc: 'Six hours. Take a book.', price: 18000, style: 4, hair: { id: 'knotless', color: DARK } },
  { id: 'knotless-wine', tab: 'hair', name: 'Knotless Braids, Wine', desc: 'The rules call it "tinted". You call it Thursday.', price: 20000, style: 5, hair: { id: 'knotless', color: 0x4a1622 } },
  { id: 'braided-bob', tab: 'hair', name: 'Braided Bob', desc: 'Jaw length. Moves when you shake your head at people.', price: 14000, style: 4, hair: { id: 'knotless_bob', color: DARK } },
  { id: 'boho', tab: 'hair', name: 'Boho Braids', desc: 'Curls let out on purpose.', price: 24000, style: 5, hair: { id: 'boho', color: DARK, tip: 0x8a4a22 } },
  { id: 'twists', tab: 'hair', name: 'Kinky Twists', desc: 'Long, soft and springy.', price: 15000, style: 4, hair: { id: 'twists_long', color: 0x1f1510 } },
  { id: 'mini-twists', tab: 'hair', name: 'Mini Twists', desc: 'Your own hair, minding its business.', price: 6000, style: 3, hair: { id: 'twists_mini', color: DARK } },
  { id: 'gel-pony', tab: 'hair', name: 'Packing Gel, Long Ponytail', desc: 'So sleek it reflects the lecturer.', price: 8000, style: 4, hair: { id: 'gel_pony', color: DARK } },
  { id: 'gel-curly', tab: 'hair', name: 'Packing Gel, Curly Ponytail', desc: 'Half discipline, half party.', price: 9000, style: 4, hair: { id: 'gel_curly', color: DARK } },
  { id: 'gel-bun', tab: 'hair', name: 'Packing Gel, Bun', desc: 'Nothing moves. Nothing.', price: 5000, style: 3, hair: { id: 'gel_bun', color: DARK } },
  { id: 'straight-wig', tab: 'hair', name: 'Bone Straight Wig', desc: 'Costs more than the hostel.', price: 85000, style: 5, hair: { id: 'bone_straight', color: DARK } },
  { id: 'bob-wig', tab: 'hair', name: 'Student Bob Wig', desc: 'Side part. Ready in four minutes.', price: 14000, style: 4, hair: { id: 'bob', color: DARK } },
  { id: 'fringe-wig', tab: 'hair', name: 'Fringe Bob Wig', desc: 'You will look like a woman with a newspaper column.', price: 16000, style: 4, hair: { id: 'fringe_bob', color: DARK } },
  { id: 'wave-wig', tab: 'hair', name: 'Body Wave Wig', desc: 'For graduations that are not yours yet.', price: 60000, style: 5, hair: { id: 'body_wave', color: 0x1f1510 } },
  { id: 'curly-wig', tab: 'hair', name: 'Curly Wig', desc: 'It enters the room first.', price: 45000, style: 4, hair: { id: 'curly_wig', color: 0x1f1510 } },
  { id: 'afro', tab: 'hair', name: 'Afro', desc: 'Free, round and yours.', price: 0, style: 3, hair: { id: 'afro', color: DARK } },
  { id: 'puff', tab: 'hair', name: 'High Puff', desc: 'Three minutes and a band.', price: 0, style: 3, hair: { id: 'high_puff', color: DARK, second: 0xb3202a } },
  { id: 'two-puffs', tab: 'hair', name: 'Two Puffs', desc: 'Nobody will expect the argument.', price: 0, style: 2, hair: { id: 'two_puffs', color: DARK, second: 0xc9a25a } },
  { id: 'low-cut', tab: 'hair', name: 'Low Cut', desc: 'All face. No excuses.', price: 1500, style: 4, hair: { id: 'low_cut', color: DARK } },
  { id: 'low-cut-gold', tab: 'hair', name: 'Low Cut, Blond', desc: 'You will be described by it for a whole session.', price: 6000, style: 5, hair: { id: 'low_cut', color: 0xb98a4e } },

  { id: 'bare', tab: 'face', name: 'Clear Gloss', desc: 'Nothing but gloss.', price: 0, style: 1, face: lips(0x9a5a50, 0x8a4a42, 0.6, { liner: 0.25, light: 0.2 }) },
  { id: 'brown-combo', tab: 'face', name: 'Brown Lip Combo', desc: 'Brown pencil, nude middle, gloss on top.', price: 3500, style: 3, face: lips(0xb87462, 0x3d1c16, 0.8, { liner: 0.7, shadow: [0x4a2a22, 0.25], blush: [0xa03c34, 0.2], light: 0.4 }) },
  { id: 'wine-combo', tab: 'face', name: 'Wine Lip Combo', desc: 'Dark edge, berry centre. Read from across the road.', price: 3500, style: 4, face: lips(0x7c2936, 0x2a0c12, 0.55, { liner: 0.9, shadow: [0x5a2a3a, 0.3], blush: [0xa03c34, 0.25], light: 0.5 }, 0x7a1626) },
  { id: 'pink-combo', tab: 'face', name: 'Pink Lip Combo', desc: 'Black pencil and pink. A famous mistake that works.', price: 3500, style: 4, face: lips(0xa84a60, 0x240a10, 0.7, { liner: 1, shadow: [0x6b3a4a, 0.25], blush: [0xb0405a, 0.3], light: 0.6 }, 0xc23a5a) },
  { id: 'soft-glam', tab: 'face', name: 'Soft Glam', desc: 'Brows, wing, light on the cheekbones. Forty minutes.', price: 9000, style: 5, face: lips(0xc98a76, 0x4a231b, 0.85, { liner: 1, shadow: [0x8a5a34, 0.5], blush: [0xa03c34, 0.4], light: 0.9 }, 0xe9c9c0) },

  { id: 'no-hat', tab: 'hat', name: 'Nothing', desc: 'After what the hair cost? Nothing.', price: 0, style: 0 },
  { id: 'scarf', tab: 'hat', name: 'Head Scarf', desc: 'Knotted in front. Saves a bad hair week.', price: 2500, style: 3, wear: [{ id: 'turban', a: 0xd08a2a }] },
  { id: 'headband', tab: 'hat', name: 'Ankara Headband', desc: 'Cut from the leftovers of the skirt.', price: 1500, style: 3, wear: [{ id: 'headband', a: 0xb3202a }] },
  { id: 'bucket', tab: 'hat', name: 'Bucket Hat', desc: 'Sun, and people you owe a reply.', price: 4500, style: 3, wear: [{ id: 'bucket', a: CREAM, b: 0x6b5a3a, gloss: 0.05 }] },
  { id: 'bonnet', tab: 'hat', name: 'Satin Bonnet', desc: 'Hostel only. You are not on campus with this.', price: 2000, style: 0, wear: [{ id: 'bonnet', a: 0xb06a86, b: 0x3a1f2a, gloss: 0.7 }] },
  { id: 'gele', tab: 'hat', name: 'Gele', desc: 'Needs an aunt with strong hands.', price: 12000, style: 5, wear: [{ id: 'gele', a: 0x9a7fc0, b: 0xf6ecff, gloss: 0.6 }] },
  { id: 'hijab', tab: 'hat', name: 'Hijab', desc: 'Soft jersey, pinned under the chin.', price: 4000, style: 3, wear: [{ id: 'hijab', a: 0x2a1a20 }] },

  { id: 'no-glasses', tab: 'eyes', name: 'Nothing', desc: 'You see them clearly already.', price: 0, style: 0 },
  { id: 'glasses', tab: 'eyes', name: 'Big Black Frames', desc: 'For looking over, slowly.', price: 6000, style: 3, wear: [{ id: 'glasses', a: BLACK, gloss: 0.8 }] },
  { id: 'round', tab: 'eyes', name: 'Round Gold Frames', desc: 'You were right before you put them on.', price: 7000, style: 3, wear: [{ id: 'glasses_round', a: 0xa8843a, gloss: 0.8 }] },
  { id: 'shades', tab: 'eyes', name: 'Dark Shades', desc: 'No further questions.', price: 5000, style: 4, wear: [{ id: 'shades', a: 0x2a1812, b: 0x15110f, gloss: 0.9 }] },
  { id: 'shades-up', tab: 'eyes', name: 'Shades on the Head', desc: 'Ready, but not needed.', price: 5000, style: 4, wear: [{ id: 'shades_up', a: 0x3a2416, b: 0x15110f, gloss: 0.9 }] },

  { id: 'studs', tab: 'jewellery', name: 'Gold Studs', desc: 'From your confirmation.', price: 0, style: 1, wear: [{ id: 'studs', a: 0, c: GOLD }] },
  { id: 'hoops', tab: 'jewellery', name: 'Gold Hoops', desc: 'Small enough for class.', price: 3000, style: 3, wear: [{ id: 'hoops', a: 0, c: GOLD }, { id: 'bracelet', a: 0, c: GOLD }] },
  { id: 'layered', tab: 'jewellery', name: 'Chain, Drops and Watch', desc: 'All gold, none of it loud.', price: 14000, style: 4, wear: [{ id: 'drops', a: 0, c: GOLD }, { id: 'chain_cross', a: 0, c: GOLD }, { id: 'watch', a: 0x3a2416, b: 0xf0ede4, c: GOLD }] },
  { id: 'coral', tab: 'jewellery', name: 'Coral Beads', desc: 'For native days. They are heavier than they look.', price: 18000, style: 5, wear: [{ id: 'beads_long', a: 0xb8402a }, { id: 'drops', a: 0, c: GOLD }] },
  { id: 'lanyard', tab: 'jewellery', name: 'ID Card', desc: 'On the blue lanyard. As the notice says.', price: 0, style: 1, wear: [{ id: 'lanyard', a: 0x1f4a8a, b: 0xf2f0ea, c: 0xa8abb0, t: 0x4a4f58, metal: false }, { id: 'studs', a: 0, c: GOLD }] },
];
export const CLOSET: Record<Lead, Garment[]> = { male: MEN, female: WOMEN };
export function garment(g: Lead, tab: Tab, id: string | undefined) { return CLOSET[g].find((x) => x.tab === tab && x.id === id); }

/** What each lead arrives with, by tab and id. Everything that costs nothing is theirs already. */
export const START: Record<Lead, Worn> = {
  male: { top: 'white-tee', bottom: 'dark-jeans', jacket: 'no-layer', shoes: 'old-sneakers', hair: 'taper', face: 'clean', hat: 'no-hat', eyes: 'no-glasses', jewellery: 'no-extras' },
  female: { top: 'cream-tee', bottom: 'denim-skirt', jacket: 'no-layer', shoes: 'cream-sneakers', hair: 'all-back', face: 'bare', hat: 'no-hat', eyes: 'no-glasses', jewellery: 'studs' },
};
export function owned(g: Lead, extra: readonly string[]) { const s = START[g], has = new Set(extra); return (x: Garment) => (x.tab !== 'hair' && x.tab !== 'face' && !x.price) || s[x.tab] === x.id || has.has(`${x.tab}:${x.id}`); }

const FACE: Record<Lead, { faces: number; skin: number; lips: number; height: number; build: number[]; brow: number }> = { male: { faces: 17, skin: 0x7a4e39, lips: 0x7f4a40, height: 1.78, build: [0.1, 0, 0.2], brow: 1 }, female: { faces: 16, skin: 0x855743, lips: 0x9a5a50, height: 1.68, build: [0, 0.1, 0.45], brow: 2 } };

/** The lead as a description the people system can dress. Dare's face is the owner's sculpt (tools/people/leads.py), Favour's is plotted from the owner's reference pictures (tools/people/plotted). */
export function leadSpec(g: Lead, worn: Worn = START[g]): Spec {
  const w = { ...START[g], ...worn }, f = FACE[g], top = garment(g, 'top', w.top) ?? CLOSET[g][0], bits = [top, ...(top.whole ? [] : [garment(g, 'bottom', w.bottom)]), garment(g, 'jacket', w.jacket), garment(g, 'shoes', w.shoes), garment(g, 'hat', w.hat), garment(g, 'eyes', w.eyes), garment(g, 'jewellery', w.jewellery)], hat = garment(g, 'hat', w.hat)?.wear?.[0].id, hair = garment(g, 'hair', w.hair)?.hair ?? { id: 'flat', color: DARK };
  let wear = bits.flatMap((b) => b?.wear ?? []); const has = (r: RegExp) => wear.some((x) => r.test(x.id));
  if (has(/^(shirt_tuck|shirt_wide|polo|hoodie|senator|kaftan|hijab)/)) wear = wear.filter((x) => !/^(chain|beads$)/.test(x.id)); if (has(/^hijab/)) wear = wear.filter((x) => !/^(studs|hoops|drops|shades_up)/.test(x.id)); if (has(/^shades_up/) && (hat && hat !== 'headband' || /afro|puff|bun|half/.test(hair.id))) wear = wear.filter((x) => x.id !== 'shades_up');
  return { sex: g, height: f.height, build: f.build, face: [f.faces, f.faces, 0], skin: f.skin, lips: f.lips, shine: 0.3, brow: f.brow, browColor: 0x17110d, ...garment(g, 'face', w.face)?.face, hair: hat && hat !== 'headband' ? { ...hair, id: 'flat' } : hair, wear };
}
/** 0..5: how it all goes down on campus. Clothes count most, then shoes and hair, and small things finish it. */
export function styleOf(g: Lead, worn: Worn) {
  const w = { ...START[g], ...worn }, s = (t: Tab) => garment(g, t, (w as Record<string, string>)[t])?.style ?? 0, top = garment(g, 'top', w.top), body = top?.whole ? s('top') : s('top') * 0.55 + s('bottom') * 0.45, layer = s('jacket');
  return Math.min(5, Math.max(0, (layer ? body * 0.7 + layer * 0.3 : body) * 0.62 + s('shoes') * 0.18 + s('hair') * 0.12 + s('face') * 0.08 + (s('hat') + s('eyes') + s('jewellery')) * 0.05));
}
