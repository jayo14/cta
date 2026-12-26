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
    who: 'Chef',
    hello: ['Shut that door. My stew.', 'You don come. No touch my pot.', 'I never cook finish. Sit down there.'],
    chat: ['Pepper don cost. Everything don cost.', 'Dare, your wire dey my onion again.', 'You dey go out? Buy me salt.', 'Who carry my big spoon?', 'Una get meeting again? Do am quiet.', 'This gas go finish today, I swear.'],
    wake: ['You talk for sleep. Something about wire.', 'I don boil yam. E no reach two.', 'Morning. Bucket dey outside, water no dey.'],
  },
  female: {
    who: 'Neighbour',
    hello: ['(through the wall) Favour, na you? I get order for you!', '(at the door) Please, small salt.', '(through the wall) Light don go again o!'],
    chat: ['(through the wall) How much be that bag again? Last price.', '(through the wall) Your customer come two times.', '(through the wall) Water dey run! Carry bucket now now!', '(through the wall) Caretaker say landlord dey abroad. Since when?', '(through the wall) You never sleep?', '(through the wall) That boy wey dey drive keke greet you.'],
    wake: ['(through the wall) Good morning, madam CEO!', '(through the wall) Bathroom queue don start.', '(through the wall) You dey count money for sleep?'],
  },
};
