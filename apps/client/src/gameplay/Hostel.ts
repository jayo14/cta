/** Hostel-room rules: sleeping and the wardrobe stash. Pure logic, no rendering. */

/**
 * Sleep until 7am if it is evening or night, otherwise nap for 4 hours.
 * Returns the hour you wake (0..24) and how long you slept.
 */
export function sleepUntil(hour: number): { wake: number; slept: number } {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19 || h < 5) {
    const slept = h >= 19 ? 24 - h + 7 : 7 - h;
    return { wake: 7, slept };
  }
  return { wake: (h + 4) % 24, slept: 4 };
}

/** Sleeping makes you hungrier: sapa (food) drops a little per hour slept, but never below a floor. */
export function sapaAfterSleep(sapa: number, slept: number) {
  return Math.max(0.1, sapa - slept * 0.02);
}

/** Wardrobe stash: money hidden in the wardrobe is safe when you get wasted or busted. */
export function deposit(money: number, stash: number) { return { money: 0, stash: stash + Math.max(0, money) }; }
export function withdraw(money: number, stash: number) { return { money: money + stash, stash: 0 }; }

/** The spare-ammo box in the wardrobe refills once per in-game day. */
export function canTakeAmmo(day: number, lastDay: number | undefined) { return lastDay === undefined || day > lastDay; }

/** What the people sharing each lead's room say: coming in, passing time, waking up. */
export const ROOMMATES = {
  male: {
    hello: ['Guy, close that door. Mosquito don dey enter.', 'Tobi! Shey you buy anything?', 'You see the course rep? Dem say test na tomorrow.', 'Welcome back. NEPA never bring light since morning o.'],
    chat: ['Tobi, carry your generator comot from road before I break leg.', 'Who take my bucket? I go curse am.', 'Sunday ball, we need striker. You dey come?', 'Baba Okada people ask of you for gate.', 'This fan no dey even do anything. Na hot air e dey blow.', 'Exam na next week and I never open book. God dey.'],
    wake: ['You snore like that generator, you know?', 'Good morning. You fit lend me ₦200 till my alert land?', 'Rise and shine. Sapa no dey sleep.'],
  },
  female: {
    hello: ['Babe, close that door abeg. Mosquito!', 'Amaka, three people come ask for printing. I tell them you dey come.', 'Welcome. I kept rice for you, no thank me.', 'Your customer dey vex. She say her passport no fine.'],
    chat: ['Amaka, your printer don wake me again.', 'Portal still dey show me "payment not found". You fit check am?', 'Who finish my relaxer? I just dey ask politely.', 'Porter talk say no cooker. So we go use iron fry egg?', 'My data don finish. Abeg share hotspot, I go pay in gist.', 'That boy from Engineering greet you. I tell am say you dey busy.'],
    wake: ['Good morning o. You type till 2am again?', 'Wake up, madam CEO. Bathroom queue don reach stairs.', 'You dey talk for sleep. Something about receipts.'],
  },
};
