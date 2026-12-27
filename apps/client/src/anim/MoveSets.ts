import type { ClipName } from './AnimLibrary';
import type { Move, Pose } from './Restyle';

/** Clips made for a lead rather than taken from the library. */
export type LeadClip = 'Melee_A' | 'Melee_B' | 'Signature' | 'Fidget_A' | 'Fidget_B' | 'Vault' | 'Bonnet';

export interface Signature {
  name: string;
  /** seconds: whole move, and the part of it that can hit */
  duration: number; hit: [number, number];
  /** movement during it: until `t`, `ahead` and `aside` in m/s (aside follows A/D, else the free side) */
  path: { t: number; ahead: number; aside: number }[];
  reach: number; damage: [number, number]; force: number;
  /** stamina used, 0..1 */
  cost: number;
  /** seconds from the start during which punches miss you */
  dodge: number;
}
export interface MoveSet {
  id: 'tobi' | 'amaka';
  style: Partial<Record<ClipName, Pose>>;
  moves: Omit<Record<LeadClip, Move>, 'Vault' | 'Bonnet'>;
  /** bare-hand blows: seconds each, damage, shove, and clip playback speed */
  melee: { swing: number; damage: [number, number]; force: number; speed: number };
  signature: Signature;
  /** fidget that has a phone in the right hand, and when it is out (seconds) */
  phone?: { clip: LeadClip; from: number; to: number };
}

/** Tobi: easy-going. Weight on one leg, loose rolling shoulders, heavy swings, and a shoulder barge. */
const TOBI: MoveSet = {
  id: 'tobi',
  style: {
    Idle_Loop: {
      from: 'Idle_Loop', shift: [-0.045, -0.006, 0], step: { L: [0.05, 0.05, 14], R: [0, 0, -4] },
      turn: { hips: [0, 4, -4], spine1: [1, 0, 3], spine2: [0, -2, 2], spine3: [0, -2, 1], neck: [-3, 0, -2], head: [-9, 3, -4], shoulderL: [0, 0, -3], shoulderR: [0, 0, 3], upperarmL: [4, 0, -8], upperarmR: [-3, 0, 8], forearmL: [6, 0, 0] },
    },
    Walk_Loop: {
      from: 'Walk_Loop', shift: [0, -0.012, 0], sway: { roll: 1.5, yaw: 3, side: 0.022 }, stride: 1.1, width: 1.15,
      turn: { spine1: [-3, 0, 0], spine2: [-2, 0, 0], spine3: [2, 0, 0], head: [2, 0, 3], upperarmL: [4, 0, 5], upperarmR: [4, 0, -5] },
      swing: { hips: 1.25, spine1: 1.5, spine3: 1.7, upperarmL: 1.15, upperarmR: 1.15, forearmL: 1.25, forearmR: 1.25 },
    },
    Jog_Fwd_Loop: { from: 'Jog_Fwd_Loop', turn: { spine1: [-5, 0, 0], spine2: [-3, 0, 0], upperarmL: [0, 0, 7], upperarmR: [0, 0, -7] }, swing: { spine3: 1.4 }, stride: 0.68 },
  },
  moves: {
    Melee_A: { keys: [ // big right cross
      { t: 0, from: 'Punch_Enter', at: 0.8 },
      { t: 0.16, from: 'Punch_Enter', at: 0.8, shift: [0, -0.03, -0.04], turn: { spine1: [0, -12, 0], spine2: [0, -14, 0], spine3: [4, -12, 0], head: [0, 26, 0], upperarmR: [28, 0, -14] } },
      { t: 0.3, from: 'Punch_Cross', at: 0.32, shift: [0, -0.03, 0.08], turn: { spine2: [6, 8, 0], spine3: [4, 8, 0], head: [0, -10, 0] } },
      { t: 0.4, from: 'Punch_Cross', at: 0.36, shift: [0, -0.03, 0.09], turn: { spine2: [6, 12, 0], spine3: [4, 10, 0], head: [0, -14, 0] } },
      { t: 0.62, from: 'Punch_Enter', at: 0.8 },
    ] },
    Melee_B: { keys: [ // left hook
      { t: 0, from: 'Punch_Enter', at: 0.8 },
      { t: 0.16, from: 'Punch_Enter', at: 0.8, shift: [0.03, -0.05, -0.02], turn: { spine1: [2, 14, 4], spine2: [2, 12, 4], spine3: [2, 10, 2], head: [0, -28, 0] }, reach: { L: { from: 'spine3', to: [0.42, -0.1, 0.12], elbow: [0.6, -0.4, -1] } } },
      { t: 0.3, from: 'Punch_Enter', at: 0.8, shift: [-0.03, -0.04, 0.06], turn: { spine1: [3, -14, 0], spine2: [3, -14, 0], spine3: [3, -10, 0], head: [0, 28, 0] }, reach: { L: { from: 'spine3', ahead: true, to: [0.16, 0.06, 0.42], elbow: [1, 0.1, 0] } } },
      { t: 0.4, from: 'Punch_Enter', at: 0.8, shift: [-0.03, -0.04, 0.06], turn: { spine1: [3, -20, 0], spine2: [3, -18, 0], spine3: [3, -12, 0], head: [0, 34, 0] }, reach: { L: { from: 'spine3', ahead: true, to: [-0.02, 0.05, 0.42], elbow: [1, 0.1, 0] } } },
      { t: 0.62, from: 'Punch_Enter', at: 0.8 },
    ] },
    Signature: { keys: [ // shoulder barge: run in behind the left shoulder
      { t: 0, from: 'Sprint_Loop', run: true },
      { t: 0.14, from: 'Sprint_Loop', at: 0.14, run: true, turn: { spine1: [8, -20, 0], spine2: [8, -22, 0], spine3: [6, -16, 0], neck: [-6, 22, 0], head: [-10, 30, 0] }, reach: { L: { from: 'spine3', to: [0.02, -0.24, 0.24], elbow: [1, -0.5, 0.3] } } },
      { t: 0.46, from: 'Sprint_Loop', at: 0.46, run: true, turn: { spine1: [8, -22, 4], spine2: [8, -24, 4], spine3: [6, -18, 2], neck: [-6, 22, 0], head: [-10, 32, 0] }, reach: { L: { from: 'spine3', to: [0.02, -0.24, 0.24], elbow: [1, -0.4, 0.3] } } },
      { t: 0.62, from: 'Punch_Enter', at: 0.8, shift: [0, -0.1, 0.05], turn: { spine1: [10, -10, 0], spine2: [6, -8, 0], head: [-10, 16, 0] } },
      { t: 0.85, from: 'Idle_Loop' },
    ] },
    Fidget_A: { keys: [ // rubs the back of his neck and looks about
      { t: 0, from: 'Idle_Loop', run: true },
      { t: 0.7, from: 'Idle_Loop', at: 0.7, run: true, turn: { neck: [6, 0, 0], head: [10, 8, 4], shoulderR: [0, 0, -8] }, reach: { R: { from: 'head', to: [-0.09, -0.02, -0.13], elbow: [-1, 0.35, 0.35] } } },
      { t: 1.3, from: 'Idle_Loop', at: 1.3, run: true, turn: { neck: [6, 10, 0], head: [6, 22, 4], shoulderR: [0, 0, -8] }, reach: { R: { from: 'head', to: [-0.075, -0.05, -0.135], elbow: [-1, 0.3, 0.35] } } },
      { t: 2.1, from: 'Idle_Loop', at: 2.1, run: true, turn: { neck: [4, -10, 0], head: [4, -20, 0], shoulderR: [0, 0, -8] }, reach: { R: { from: 'head', to: [-0.095, -0.03, -0.125], elbow: [-1, 0.3, 0.35] } } },
      { t: 3, from: 'Idle_Loop', at: 3, run: true },
    ] },
    Fidget_B: { keys: [ // rolls his shoulders and stretches his arms across
      { t: 0, from: 'Idle_Loop', run: true },
      { t: 0.6, from: 'Idle_Loop', at: 0.6, run: true, turn: { spine2: [-6, 0, 0], spine3: [-8, 0, 0], head: [-6, 0, 0], shoulderL: [0, 0, 9], shoulderR: [0, 0, -9], upperarmL: [22, 0, 10], upperarmR: [22, 0, -10] } },
      { t: 1.2, from: 'Idle_Loop', at: 1.2, run: true, turn: { spine2: [4, -8, 0], spine3: [4, -8, 0], head: [4, 6, 0] }, reach: { L: { from: 'spine3', to: [-0.2, 0.08, 0.3], elbow: [1, -0.1, 0.5] }, R: { from: 'spine3', to: [0.02, -0.04, 0.32], elbow: [-0.6, -1, 0] } } },
      { t: 1.9, from: 'Idle_Loop', at: 1.9, run: true, turn: { spine2: [2, 12, 0], spine3: [2, 10, 0], head: [2, 0, 0] }, reach: { L: { from: 'spine3', to: [-0.24, 0.08, 0.27], elbow: [1, -0.1, 0.5] }, R: { from: 'spine3', to: [-0.01, -0.04, 0.3], elbow: [-0.6, -1, 0] } } },
      { t: 2.8, from: 'Idle_Loop', at: 2.8, run: true },
    ] },
  },
  melee: { swing: 0.6, damage: [22, 34], force: 1.15, speed: 1 },
  signature: { name: 'Shoulder barge', duration: 0.85, hit: [0.1, 0.52], path: [{ t: 0.5, ahead: 8, aside: 0 }, { t: 0.85, ahead: 1, aside: 0 }], reach: 1.05, damage: [24, 34], force: 1.9, cost: 0.3, dodge: 0 },
};

const NARROW: Pose['step'] = { L: [-0.07, -0.06, -6], R: [0.07, 0.07, 8] };
/** Amaka's guard: feet close, back straight, open hands up in front of her. */
const GUARD = {
  from: 'Punch_Enter', at: 0.8, step: NARROW, shift: [0, 0.03, 0.02] as [number, number, number], turn: { spine1: [-5, 0, 0], spine2: [-5, 0, 0], head: [4, 0, 0] } as Pose['turn'],
  reach: { L: { from: 'spine3', ahead: true, to: [0.12, 0.05, 0.3], elbow: [0.5, -1, 0], hand: [0, 0, 25] }, R: { from: 'spine3', ahead: true, to: [-0.13, 0.0, 0.2], elbow: [-0.5, -1, 0], hand: [0, 0, -25] } } as Pose['reach'],
};

/** Amaka: upright and brisk. Hand on hip, checks her phone, quick open-hand strikes, and slips aside to shove. */
const AMAKA: MoveSet = {
  id: 'amaka',
  style: {
    Idle_Loop: {
      from: 'Idle_Loop', shift: [0.04, -0.004, 0], step: { R: [-0.02, 0.06, -16], L: [-0.01, 0, 4] },
      turn: { hips: [0, -5, 5], spine1: [-2, 2, -4], spine2: [-2, 2, -2], spine3: [-1, 1, -1], head: [3, 6, 4], shoulderL: [0, 0, 3] },
      reach: { L: { from: 'hips', to: [0.185, 0.1, 0.0], elbow: [1, 0, -0.55], hand: [0, 0, 0] } },
    },
    // small steps on one line, hips over the standing leg, elbows in and wrists loose
    Walk_Loop: {
      from: 'Walk_Formal_Loop', shift: [0, -0.008, 0], sway: { roll: 5.5, yaw: 6, side: 0.02 }, width: 0.35,
      turn: { spine1: [-2, 0, 0], spine3: [-3, 0, 0], head: [2, 0, 0], upperarmL: [6, 0, -9], upperarmR: [6, 0, 9], forearmL: [0, -12, 0], forearmR: [0, 12, 0], handL: [0, 0, 16], handR: [0, 0, -16] },
      swing: { spine3: 0.7, upperarmL: 1.05, upperarmR: 1.05 },
    },
    // light, upright run: short quick steps, forearms up and swinging across
    Jog_Fwd_Loop: {
      from: 'Jog_Fwd_Loop', stride: 0.6, width: 0.45, sway: { roll: 4, yaw: 5, side: 0.012 },
      turn: { spine1: [-5, 0, 0], spine2: [-4, 0, 0], head: [3, 0, 0], upperarmL: [6, 0, -30], upperarmR: [6, 0, 30], forearmL: [0, -26, 0], forearmR: [0, 26, 0], handL: [0, 0, 14], handR: [0, 0, -14] },
      swing: { upperarmL: 0.6, upperarmR: 0.6, spine3: 0.7 },
    },
    Sprint_Loop: {
      from: 'Sprint_Loop', stride: 0.86, width: 0.5, sway: { roll: 3, yaw: 5, side: 0.01 },
      turn: { spine1: [-6, 0, 0], spine2: [-5, 0, 0], head: [6, 0, 0], upperarmL: [4, 0, -24], upperarmR: [4, 0, 24], forearmL: [0, -20, 0], forearmR: [0, 20, 0], handL: [0, 0, 12], handR: [0, 0, -12] },
      swing: { upperarmL: 0.75, upperarmR: 0.75 },
    },
  },
  moves: {
    Melee_A: { keys: [ // straight palm strike
      { t: 0, ...GUARD },
      { t: 0.1, from: 'Punch_Enter', at: 0.8, step: NARROW, turn: { spine2: [0, 10, 0], spine3: [0, 8, 0], head: [0, -16, 0] } },
      { t: 0.2, from: 'Punch_Jab', at: 0.28, step: NARROW, turn: { handL: [0, 0, 60] } },
      { t: 0.26, from: 'Punch_Jab', at: 0.3, step: NARROW, turn: { handL: [0, 0, 60] } },
      { t: 0.42, ...GUARD },
    ] },
    Melee_B: { keys: [ // open-hand slap
      { t: 0, ...GUARD },
      { t: 0.12, from: 'Punch_Enter', at: 0.8, step: NARROW, turn: { spine1: [0, -10, 0], spine2: [0, -14, 0], spine3: [0, -12, 0], head: [0, 28, 0] }, reach: { R: { from: 'spine3', to: [-0.46, 0.16, 0.0], elbow: [-0.4, -1, -0.5] } } },
      { t: 0.22, from: 'Punch_Enter', at: 0.8, step: NARROW, shift: [0, 0, 0.05], turn: { spine1: [2, 10, 0], spine2: [2, 12, 0], spine3: [2, 10, 0], head: [0, -20, 0] }, reach: { R: { from: 'spine3', ahead: true, to: [-0.1, 0.16, 0.5], elbow: [-1, -0.5, 0] } } },
      { t: 0.3, from: 'Punch_Enter', at: 0.8, step: NARROW, shift: [0, 0, 0.05], turn: { spine1: [2, 16, 0], spine2: [2, 18, 0], spine3: [2, 14, 0], head: [0, -30, 0] }, reach: { R: { from: 'spine3', ahead: true, to: [0.12, 0.08, 0.46], elbow: [-1, -0.5, 0] } } },
      { t: 0.46, ...GUARD },
    ] },
    Signature: { keys: [ // slip aside, then shove with both hands
      { t: 0, from: 'Sprint_Loop', run: true },
      { t: 0.18, from: 'Punch_Enter', at: 0.8, step: NARROW, shift: [0, -0.13, -0.04], turn: { spine1: [12, 0, 0], spine2: [8, 0, 0], head: [-16, 0, 0] }, reach: { L: { from: 'spine3', to: [0.17, -0.1, 0.2], elbow: [0.7, -1, -0.5], hand: [0, 0, 50] }, R: { from: 'spine3', to: [-0.17, -0.1, 0.2], elbow: [-0.7, -1, -0.5], hand: [0, 0, -50] } } },
      { t: 0.34, from: 'Punch_Enter', at: 0.8, step: NARROW, shift: [0, -0.06, 0.14], turn: { spine1: [10, 8, 0], spine2: [4, 8, 0], spine3: [2, 8, 0], head: [-10, -14, 0] }, reach: { L: { from: 'spine3', ahead: true, to: [0.13, 0.06, 0.5], elbow: [0.7, -1, 0], hand: [0, 0, 65] }, R: { from: 'spine3', ahead: true, to: [-0.13, 0.06, 0.5], elbow: [-0.7, -1, 0], hand: [0, 0, -65] } } },
      { t: 0.46, from: 'Punch_Enter', at: 0.8, step: NARROW, shift: [0, -0.06, 0.16], turn: { spine1: [12, 8, 0], spine2: [4, 8, 0], spine3: [2, 8, 0], head: [-12, -14, 0] }, reach: { L: { from: 'spine3', ahead: true, to: [0.13, 0.06, 0.52], elbow: [0.7, -1, 0], hand: [0, 0, 65] }, R: { from: 'spine3', ahead: true, to: [-0.13, 0.06, 0.52], elbow: [-0.7, -1, 0], hand: [0, 0, -65] } } },
      { t: 0.8, from: 'Idle_Loop' },
    ] },
    Fidget_A: { keys: [ // checks her phone
      { t: 0, from: 'Idle_Loop', run: true },
      { t: 0.6, from: 'Idle_Loop', at: 0.6, run: true, turn: { neck: [8, 0, 0], head: [16, -8, 0] }, reach: { R: { from: 'spine3', to: [-0.07, -0.07, 0.3], elbow: [-0.7, -1, -0.2], hand: [0, 0, 0] } } },
      { t: 2.2, from: 'Idle_Loop', at: 2.2, run: true, turn: { neck: [9, 0, 0], head: [18, -6, 0] }, reach: { R: { from: 'spine3', to: [-0.065, -0.06, 0.3], elbow: [-0.7, -1, -0.2], hand: [0, 0, 0] } } },
      { t: 2.9, from: 'Idle_Loop', at: 2.9, run: true, turn: { head: [-4, 14, 4] }, reach: { R: { from: 'spine3', to: [-0.09, -0.12, 0.29], elbow: [-0.7, -1, -0.2], hand: [0, 0, 0] } } },
      { t: 3.6, from: 'Idle_Loop', at: 3.6, run: true },
    ] },
    Fidget_B: { keys: [ // folds her arms and looks round, unimpressed
      { t: 0, from: 'Idle_Loop', run: true },
      { t: 0.6, from: 'Idle_Loop', at: 0.6, run: true, turn: { spine3: [-2, 0, 0], head: [0, 10, 6] }, reach: { L: { from: 'spine3', to: [-0.05, -0.17, 0.2], elbow: [1, -1, 0] }, R: { from: 'spine3', to: [0.04, -0.13, 0.25], elbow: [-1, -1, 0] } } },
      { t: 1.6, from: 'Idle_Loop', at: 1.6, run: true, turn: { spine3: [-2, 4, 0], head: [-2, 26, 6] }, reach: { L: { from: 'spine3', to: [-0.05, -0.17, 0.2], elbow: [1, -1, 0] }, R: { from: 'spine3', to: [0.04, -0.13, 0.25], elbow: [-1, -1, 0] } } },
      { t: 2.6, from: 'Idle_Loop', at: 2.6, run: true, turn: { spine3: [-2, -4, 0], head: [-2, -22, -3] }, reach: { L: { from: 'spine3', to: [-0.05, -0.17, 0.2], elbow: [1, -1, 0] }, R: { from: 'spine3', to: [0.04, -0.13, 0.25], elbow: [-1, -1, 0] } } },
      { t: 3.4, from: 'Idle_Loop', at: 3.4, run: true },
    ] },
  },
  melee: { swing: 0.44, damage: [15, 24], force: 0.85, speed: 1 },
  signature: { name: 'Sidestep and shove', duration: 0.8, hit: [0.28, 0.5], path: [{ t: 0.2, ahead: 1.5, aside: 4.5 }, { t: 0.5, ahead: 5.5, aside: -2.6 }, { t: 0.8, ahead: 0.6, aside: 0 }], reach: 1.9, damage: [8, 14], force: 1.4, cost: 0.25, dodge: 0.4 },
  phone: { clip: 'Fidget_A', from: 0.35, to: 3.1 },
};

/** What both leads do the same way: one hand on the wall and the legs past it on the right; and across a bonnet sitting down. */
export const SHARED: Record<'Vault' | 'Bonnet', Move> = {
  Vault: { keys: [
    { t: 0, from: 'Sprint_Loop', at: 0.1 },
    { t: 0.12, from: 'Jump_Run', at: 0.1, turn: { spine1: [10, 0, -8], spine2: [6, 0, -6], head: [-14, 0, 6] }, reach: { L: { from: 'spine3', to: [0.3, -0.34, 0.34], elbow: [1, 0.2, -0.6], hand: [0, 0, 0] } } },
    { t: 0.26, from: 'Jump_Run', at: 0.3, turn: { hips: [16, 6, -46], spine1: [6, 0, 16], spine2: [4, 0, 12], head: [-16, 0, 18], thighL: [-46, 0, 10], shinL: [40, 0, 0], thighR: [-34, 0, 0], shinR: [26, 0, 0], upperarmR: [0, 0, -30] }, reach: { L: { from: 'spine3', to: [0.24, -0.5, 0.06], elbow: [1, 0, -0.5] } } },
    { t: 0.42, from: 'Jump_Run', at: 0.5, turn: { hips: [8, 4, -34], spine1: [6, 0, 12], spine2: [4, 0, 8], head: [-12, 0, 12], thighL: [-50, 0, 6], shinL: [36, 0, 0], upperarmR: [0, 0, -24] }, reach: { L: { from: 'spine3', to: [0.3, -0.42, -0.22], elbow: [1, 0, -0.5] } } },
    { t: 0.6, from: 'Jump_Land', at: 0.04, turn: { spine1: [8, 0, 0] } },
  ] },
  Bonnet: { keys: [
    { t: 0, from: 'Sprint_Loop', at: 0.1 },
    { t: 0.16, from: 'Slide', at: 0.1, shift: [0, 0.3, 0], turn: { hips: [0, 10, -8], spine1: [10, 0, 0] }, reach: { R: { from: 'hips', to: [-0.34, 0.02, -0.22], elbow: [-1, 0, -1] } } },
    { t: 0.6, from: 'Slide', at: 0.6, shift: [0, 0.3, 0], turn: { hips: [0, 10, -8], spine1: [10, 0, 0] }, reach: { R: { from: 'hips', to: [-0.34, 0.02, -0.22], elbow: [-1, 0, -1] } } },
    { t: 0.85, from: 'Jump_Land', at: 0.04 },
  ] },
};

export const MOVE_SETS = { male: TOBI, female: AMAKA };

/** How everybody else carries themselves: the library's fighters let their arms hang, look up and stand with their feet together. */
export const CROWD: Record<'male' | 'female', Partial<Record<ClipName, Pose>>> = {
  male: {
    Idle_Loop: { from: 'Idle_Loop', shift: [0, 0.004, 0], step: { L: [-0.035, 0.01, -2], R: [0.035, -0.02, 4] }, turn: { spine1: [-2, 0, 0], spine3: [-3, 0, 0], neck: [-5, 0, 0], head: [-6, 0, 0], shoulderL: [0, 0, -3], shoulderR: [0, 0, 3], upperarmL: [0, 0, -9], upperarmR: [0, 0, 9], forearmL: [-4, 0, 0], forearmR: [-4, 0, 0] } },
    Idle_Talking_Loop: { from: 'Idle_Talking_Loop', step: { L: [-0.035, 0.01, -2], R: [0.035, -0.02, 4] }, turn: { spine3: [-3, 0, 0], neck: [-5, 0, 0], head: [-5, 0, 0], shoulderL: [0, 0, -3], shoulderR: [0, 0, 3], upperarmL: [0, 0, -8], upperarmR: [0, 0, 8] } },
    Walk_Loop: { from: 'Walk_Loop', turn: { spine1: [-2, 0, 0], neck: [-3, 0, 0], head: [-3, 0, 0], shoulderL: [0, 0, -2], shoulderR: [0, 0, 2], upperarmL: [0, 0, -6], upperarmR: [0, 0, 6] } },
  },
  female: {
    Idle_Loop: { from: 'Idle_Loop', shift: [0.018, 0.004, 0], step: { L: [-0.055, 0.02, -4], R: [0.05, -0.02, 8] }, turn: { hips: [0, 0, 3], spine1: [-3, 0, -2], spine3: [-4, 0, -1], neck: [-5, 0, 0], head: [-6, 0, 2], shoulderL: [0, 0, -4], shoulderR: [0, 0, 4], upperarmL: [-6, 0, -4], upperarmR: [-6, 0, 4], forearmL: [-8, 0, 0], forearmR: [-8, 0, 0] } },
    Idle_Talking_Loop: { from: 'Idle_Talking_Loop', step: { L: [-0.05, 0.02, -4], R: [0.05, -0.02, 8] }, turn: { spine3: [-3, 0, 0], neck: [-5, 0, 0], head: [-5, 0, 2], shoulderL: [0, 0, -4], shoulderR: [0, 0, 4], upperarmL: [0, 0, -10], upperarmR: [0, 0, 10] } },
    Walk_Loop: { from: 'Walk_Loop', width: 0.6, sway: { roll: 2.5, yaw: 2, side: 0.01 }, turn: { spine1: [-2, 0, 0], neck: [-3, 0, 0], head: [-3, 0, 0], shoulderL: [0, 0, -3], shoulderR: [0, 0, 3], upperarmL: [0, 0, -9], upperarmR: [0, 0, 9] } },
    Walk_Formal_Loop: { from: 'Walk_Formal_Loop', width: 0.55, sway: { roll: 3.5, yaw: 3, side: 0.014 }, turn: { spine1: [-2, 0, 0], shoulderL: [0, 0, -3], shoulderR: [0, 0, 3], upperarmL: [0, 0, -7], upperarmR: [0, 0, 7] } },
  },
};
