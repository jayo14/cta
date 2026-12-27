import type { Sex } from './Library';

/** One thing worn: which, in what colours (sRGB), and what is printed on it. */
export interface Wear {
  id: string;
  /** cloth; what is printed on it (two colours); buttons, stitching and trims. For shoes and accessories: the four parts */
  a: number; b?: number; c?: number; t?: number;
  /** a repeating pattern, and pictures on chest and back, by name (tools/people/prints.py) */
  print?: string; chest?: string; back?: string; ink?: [number, number];
  /** 0 dull … 1 mirror; metal */
  gloss?: number; metal?: boolean;
}
export interface Makeup { liner?: number; shadow?: [number, number]; blush?: [number, number]; light?: number }
/** Everything about how one person looks. Plain data: the same description always makes the same person. */
export interface Spec {
  sex: Sex; height: number;
  /** how far towards each build (thin, heavy, strong | curvy), 0 to 1 */
  build: number[];
  /** two faces and how much of the second */
  face: [number, number, number];
  old?: boolean;
  skin: number;
  lips: number; liner?: number; shine?: number;
  brow: number; browColor?: number;
  beard?: [style: number, strength: number];
  makeup?: Makeup; nails?: number;
  hair: { id: string; color: number; tip?: number; second?: number };
  wear: Wear[];
}
