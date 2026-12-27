/** Tips shown on the loading screen, one at a time. Keep them short, true to the game, and in its voice. */
export const TIPS = [
  'Hold <b>Tab</b> to open the weapon wheel. Time slows down while you choose.',
  'Press <b>M</b> for the campus map. Click a place to set your target.',
  'The orange bar is <b>food</b>. It drops over time. Press <b>E</b> at the cafeteria to buy a plate before it runs out.',
  'Driving? Press <b>V</b> to change the camera, all the way to the driver\'s seat. Hold <b>Q</b> or <b>E</b> to look left or right.',
  'The stars fade if you stay out of sight. Security cannot chase you forever.',
  'Keke drivers rarely stop for anybody. Press <b>F</b> beside one to take the wheel.',
  'Sleep in your room at the lodge to skip the night and save your game.',
  'Press <b>T</b> to skip an hour. Campus feels different at golden hour.',
  'Fingerposts at junctions point down the road that actually leads there.',
  'You can\'t save while security is looking for you. Lose them first.',
  'Hear generators humming? There\'s a building with a gen house nearby.',
  'Press <b>Esc</b> for the pause menu: settings, volume and controls live there.',
  'Know the real campus? Open the game with <b>?placeedit</b> and fix the building names.',
];

/** Rotates tips in `el` every `ms` until stop() is called; order is shuffled per session. */
export function startTips(el: HTMLElement, ms = 4500, rand = Math.random) {
  const order = TIPS.map((t) => [rand(), t] as const).sort((a, b) => a[0] - b[0]).map(([, t]) => t);
  let i = 0;
  const show = () => {
    el.style.opacity = '0';
    setTimeout(() => { el.innerHTML = `<span class="tip-label">TIP</span> ${order[i++ % order.length]}`; el.style.opacity = '1'; }, 250);
  };
  show();
  const id = setInterval(show, ms);
  return { stop: () => clearInterval(id), order };
}
