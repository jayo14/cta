import type { Engine, Gearbox } from './Powertrain';

/**
 * How each vehicle really goes, from the maker's figures and road tests (docs/VEHICLES.md lists every source).
 * Power, torque, ratios, weight and brakes are looked up; drag area, tyre feel and anything marked "estimate" is worked out
 * so that the finished vehicle reproduces its measured speed, acceleration and stopping distance.
 */
export interface Handling {
  /** kg with one person in it, share of that on the front axle, and height of its centre above the road (m) */
  mass: number; front: number; height: number;
  engine: Engine; box: Gearbox; driven: 'front' | 'rear' | 'all';
  /** drag area Cd x A (m²), the maker's speed limiter if it has one, and the fastest anyone should reverse (m/s) */
  cda: number; governor?: number; backing: number;
  tyre: {
    /** peak grip across and along on dry asphalt, share left when sliding, slip where it peaks (.12 is about 7 degrees) */
    side: number; pull: number; slide: number; peak: number;
    /** rear grip beside the front: under 1 the tail goes first */
    rear: number;
  };
  /** what a full pedal asks for in g, front share, and the handbrake's pull on the rear wheels beside their grip */
  brake: { force: number; front: number; abs: boolean; hand: number };
  /** stability control: brakes one wheel and eases the engine when the tail steps out. The handbrake switches it off */
  stability: boolean;
  /** 0 never holds a slide (three wheels), 1 slides long and is easy to hold */
  drift: number;
  /** furthest the front wheels turn (rad), and how much the body is helped to stay level */
  lock: number; level: number;
}

const kmh = (n: number) => n / 3.6;

/** Toyota Camry 2002-06, 2.4 automatic: 157 hp, front-wheel drive. 0-100 km/h in 10.5 s, 200 km/h. It had ABS; stability control was an option this one was bought without. */
const camry: Handling = {
  mass: 1495, front: 0.6, height: 0.55,
  engine: { idle: 700, limit: 6400, drag: 38, inertia: 0.14, curve: [[700, 120], [1500, 178], [2500, 203], [4000, 220], [4800, 214], [5600, 199.7], [6200, 176], [6500, 150]] },
  box: { auto: true, gears: [3.943, 2.197, 1.413, 1.02], reverse: 3.145, final: 2.74, shift: 0.4, efficiency: 0.83, up: [2200, 5900], launch: 2300 },
  driven: 'front', cda: 0.7, backing: kmh(45),
  tyre: { side: 0.86, pull: 1.0, slide: 0.8, peak: 0.12, rear: 1.03 },
  brake: { force: 1.25, front: 0.68, abs: true, hand: 1.6 }, stability: false, drift: 1, lock: 0.6, level: 0.5,
};

/** Highlander 2004-07, 3.3 V6: 230 hp, front-wheel drive, ABS and stability control. No measured top speed found: given the later one's limiter. */
const highlander04: Handling = {
  mass: 1755, front: 0.58, height: 0.66,
  engine: { idle: 650, limit: 6400, drag: 48, inertia: 0.17, curve: [[650, 190], [1500, 262], [2500, 306], [3600, 328], [4600, 318], [5600, 292.5], [6200, 258], [6500, 225]] },
  box: { auto: true, gears: [4.235, 2.36, 1.517, 1.047, 0.756], reverse: 3.378, final: 3.478, shift: 0.35, efficiency: 0.83, up: [2100, 5900], launch: 2200 },
  driven: 'front', cda: 0.98, governor: kmh(182), backing: kmh(45),
  tyre: { side: 0.82, pull: 1.1, slide: 0.8, peak: 0.13, rear: 1.05 },
  brake: { force: 1.2, front: 0.66, abs: true, hand: 1.6 }, stability: true, drift: 0.85, lock: 0.57, level: 0.8,
};

/** Highlander 2008-10, 3.5 V6: 270 hp, all four wheels driven. Tested at 0-60 mph in 7.0 s, 182 km/h (limited), .74 g, 70-0 mph in 179 ft. */
const highlander08: Handling = {
  mass: 1993, front: 0.56, height: 0.67,
  engine: { idle: 650, limit: 6600, drag: 50, inertia: 0.18, curve: [[650, 205], [1500, 275], [2500, 306], [3500, 322], [4700, 336], [5600, 324], [6200, 310], [6600, 275]] },
  box: { auto: true, gears: [4.235, 2.36, 1.517, 1.047, 0.756], reverse: 3.378, final: 3.478, shift: 0.3, efficiency: 0.9, up: [2100, 6200], launch: 2300 },
  driven: 'all', cda: 0.95, governor: kmh(182), backing: kmh(45),
  tyre: { side: 0.82, pull: 1.02, slide: 0.8, peak: 0.13, rear: 1.07 },
  brake: { force: 1.2, front: 0.64, abs: true, hand: 1.6 }, stability: true, drift: 0.8, lock: 0.57, level: 0.8,
};

/** Korope, Suzuki Every van: 660 cc, 49 hp, rear-wheel drive on narrow 145R12 van tyres. Top speed and tyre grip are estimates. */
const every: Handling = {
  mass: 910, front: 0.53, height: 0.62,
  engine: { idle: 900, limit: 7000, drag: 14, inertia: 0.05, curve: [[900, 38], [1500, 46], [2500, 56], [4000, 62], [5000, 61], [5800, 59.3], [6600, 51], [7200, 40]] },
  box: { auto: false, gears: [5.106, 3.017, 1.908, 1.264, 1], reverse: 5.151, final: 5.125, shift: 0.45, efficiency: 0.88, up: [2800, 6300], launch: 3000 },
  driven: 'rear', cda: 0.98, backing: kmh(25),
  tyre: { side: 0.72, pull: 0.82, slide: 0.8, peak: 0.15, rear: 1.1 },
  brake: { force: 1.0, front: 0.62, abs: false, hand: 1.5 }, stability: false, drift: 0.8, lock: 0.62, level: 1,
};

/** Keke, TVS King: 199 cc, 10 hp, two rear wheels driven, drum brakes, 347 kg. Rated 60 km/h (give or take 2); ratios are estimates that give it. */
const king: Handling = {
  mass: 417, front: 0.37, height: 0.52,
  engine: { idle: 1200, limit: 5450, drag: 3, inertia: 0.012, curve: [[1200, 10.5], [2000, 13.6], [3000, 15], [4000, 15.1], [4750, 15.08], [5450, 12.6]] },
  box: { auto: false, gears: [19.5, 13.2, 9.3, 6.83], reverse: 23, final: 1, shift: 0.45, efficiency: 0.85, up: [3000, 5000], launch: 2800 },
  driven: 'rear', cda: 1.15, backing: kmh(14),
  tyre: { side: 0.74, pull: 0.72, slide: 0.88, peak: 0.16, rear: 1.2 },
  brake: { force: 0.66, front: 0.3, abs: false, hand: 0.55 }, stability: false, drift: 0, lock: 0.66, level: 0.25,
};

/** Danfo, an old Volkswagen bus with the 2.0 petrol: 84 hp for over two tonnes with people in it. Ratios and weight laden are estimates. */
const bus: Handling = {
  mass: 2300, front: 0.49, height: 0.84,
  engine: { idle: 800, limit: 5200, drag: 26, inertia: 0.16, curve: [[800, 120], [1500, 148], [2200, 159], [3200, 153], [4300, 137.3], [5000, 115], [5400, 95]] },
  box: { auto: false, gears: [3.78, 2.12, 1.34, 0.97, 0.8], reverse: 3.67, final: 5.1, shift: 0.55, efficiency: 0.87, up: [2300, 4600], launch: 2100 },
  driven: 'rear', cda: 1.3, backing: kmh(25),
  tyre: { side: 0.68, pull: 0.78, slide: 0.82, peak: 0.16, rear: 1.12 },
  brake: { force: 0.95, front: 0.6, abs: false, hand: 1.3 }, stability: false, drift: 0.5, lock: 0.55, level: 1.2,
};

export const HANDLING = { keke: king, saloon: camry, suv: highlander04, suv08: highlander08, korope: every, danfo: bus } as const;
