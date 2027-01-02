/** Hostel-room rules: sleeping and the wardrobe stash. Pure logic, no rendering. */

/**
 * Sleep until 7am if it is evening or night, otherwise nap for 4 hours.
 * `alarm`: in how many hours the story wants them up; whoever waits for night does not sleep through it.
 * Returns the hour you wake (0..24) and how long you slept.
 */
export function sleepUntil(hour: number, alarm = Infinity): { wake: number; slept: number } {
  const h = ((hour % 24) + 24) % 24, all = alarm === Infinity ? null : sleepUntil(h);
  if (all && alarm > 0 && alarm < all.slept) return { wake: (h + alarm) % 24, slept: alarm };
  if (h >= 19 || h < 5) {
    const slept = h >= 19 ? 24 - h + 7 : 7 - h;
    return { wake: 7, slept };
  }
  return { wake: (h + 4) % 24, slept: 4 };
}

/** Sleeping makes you hungrier: food drops a little per hour slept, but never below a floor. */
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
    who: 'Chef',
    hello: ['Shut that door. My stew.', 'You\'re back. Don\'t touch my pot.', 'I haven\'t finished cooking. Sit over there.'],
    chat: ['Pepper has gone up again. Everything has gone up.', 'Dare, your wires are in my onions again.', 'Are you going out? Buy me some salt.', 'Who took my big spoon?', 'Another meeting? Keep your voices down.', 'This gas will finish today. I can hear it.'],
    wake: ['You were talking in your sleep. Something about a wire.', 'I boiled some yam. There isn\'t enough for two.', 'Good morning. The bucket is outside. The water is not.'],
  },
  female: {
    who: 'Neighbour',
    hello: ['(through the wall) Favour, is that you? I have an order for you!', '(at the door) Sorry, could I borrow some salt?', '(through the wall) The light has gone again!'],
    chat: ['(through the wall) How much is that bag again? Your last price?', '(through the wall) Your customer came twice.', '(through the wall) The water is running! Bring a bucket, quickly!', '(through the wall) The caretaker says the landlord is abroad. Since when?', '(through the wall) Are you still awake?', '(through the wall) That boy with the keke asked after you.'],
    wake: ['(through the wall) Good morning, Madam CEO!', '(through the wall) There is already a queue for the bathroom.', '(through the wall) Do you count money in your sleep?'],
  },
};
