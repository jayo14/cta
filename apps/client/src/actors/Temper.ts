import type { Role } from '../people/Looks';

/** What somebody does who has been hit: hits back, runs, or backs out of the way with their eyes on whoever did it. */
export type Reply = 'fight' | 'back' | 'flee';
/** The lead as others see them. */
export interface Sight { female: boolean; arm: 'none' | 'club' | 'gun' }

/**
 * Out of a hundred: how many hit back, and how many of the rest back off instead of running. The owner's brief (31 December 2026): most men fight another man; some
 * women fight, and more of them if it is a woman who starts it; men do not fight a woman, they get out of her way. The numbers themselves are ours.
 */
const ODDS: Record<'man' | 'woman', Record<'man' | 'woman', { fight: number; back: number }>> = {
  man: { man: { fight: 0.66, back: 0.12 }, woman: { fight: 0, back: 0.86 } }, // a man hit by a man, by a woman
  woman: { man: { fight: 0.28, back: 0.17 }, woman: { fight: 0.62, back: 0.13 } },
};
/** Not everybody is of an age or in a job for a brawl. */
const READY: Partial<Record<Role, number>> = { elder: 0, lecturer: 0.3, staff: 0.5, trader: 0.8 };

export const kind = (female: boolean) => (female ? 'woman' : 'man');

/** `nerve`, 0 to 1, is the person's own and stays with them, so that the same one does not run today and fight tomorrow. Low is bold. */
export function reply(me: { female: boolean; role: Role; nerve: number }, lead: Sight): Reply {
  const o = ODDS[kind(me.female)][kind(lead.female)], fight = lead.arm === 'gun' ? 0 : o.fight * (READY[me.role] ?? 1) * (lead.arm === 'club' ? 0.5 : 1);
  if (me.nerve < fight) return 'fight';
  if (lead.arm === 'gun') return 'flee'; // nobody walks backwards from a pistol
  return (me.nerve - fight) / (1 - fight) < (o.back + (o.fight - fight) * 0.6) / (1 - fight) ? 'back' : 'flee'; // who would have fought, but for age or the club, mostly backs off
}
/** Whoever only saw it: a few leave in a hurry, most stop at a distance and watch. */
export const saw = (me: { female: boolean; nerve: number }, lead: Sight): Reply => (lead.arm !== 'none' || me.nerve > (me.female ? 0.6 : 0.72) ? 'flee' : 'back');

export const SAYS: Record<Reply, string[]> = {
  fight: ['You want a fight? Come on, then!', 'You will regret that!', 'Try that again. I dare you.', 'You picked the wrong person!'],
  back: ['Easy! I don\'t want any trouble.', 'Okay, okay. I am leaving.', 'Calm down. Please.', 'Whatever it is, it was not me.'],
  flee: ['Security! Security!', 'What did I do to you?!', 'Somebody help me!', 'Leave me alone!'],
};
/** A man to a woman who has just hit him. */
export const NOT_HER = ['I am not going to fight you.', 'Take it easy. I am moving.', 'I don\'t hit women. Calm down.', 'Okay! Whatever I did, I am sorry.'];
