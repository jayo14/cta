/** Engine and gearbox: torque from a real curve, through real ratios, with shifts that cost time. */

export interface Engine {
  /** rev/min at rest and where the fuel is cut */
  idle: number; limit: number;
  /** full-throttle torque: [rev/min, N m] */
  curve: [number, number][];
  /** torque it holds back with at the limit, throttle shut (N m), and its flywheel (kg m²) */
  drag: number; inertia: number;
}
export interface Gearbox {
  /** automatic: a torque converter pulls away and shifts keep some drive; otherwise a clutch, and shifts cut it */
  auto: boolean;
  gears: number[]; reverse: number; final: number;
  /** seconds a shift takes, and what reaches the wheels */
  shift: number; efficiency: number;
  /** rev/min to change up at: gentle driving, and flat out */
  up: [number, number];
  /** rev/min the engine jumps to when pulling away flat out */
  launch: number;
}

const RPM = 60 / (2 * Math.PI);

export function torqueAt(e: Engine, rpm: number) {
  const c = e.curve;
  if (rpm <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) { const [a, ta] = c[i - 1], [b, tb] = c[i]; return ta + ((tb - ta) * (rpm - a)) / (b - a); }
  return c[c.length - 1][1];
}
/** Best power in kW, for checking a curve against the maker's figure. */
export const peakPower = (e: Engine) => { let best = 0; for (let n = e.idle; n <= e.limit; n += 25) best = Math.max(best, (torqueAt(e, n) * n) / RPM / 1000); return best; };

/** A converter doubles torque at a standstill, about 1.9 times on road cars. */
const CONVERTER = 1.9;

export class Powertrain {
  /** 1 upwards, -1 reverse */
  gear = 1;
  rpm: number;
  /** seconds left of a shift */
  shifting = 0;
  /** how hard the engine is working, 0 to 1 */
  load = 0;

  constructor(readonly engine: Engine, readonly box: Gearbox) { this.rpm = engine.idle; }

  ratio(gear = this.gear) { return (gear < 0 ? this.box.reverse : this.box.gears[gear - 1]) * this.box.final; }
  /** Inertia of the engine as the driven wheels feel it. */
  get inertia() { const g = this.ratio(); return this.engine.inertia * g * g; }

  /**
   * Torque for all driven wheels together (N m, forward positive). `wheel` is how fast they turn on average and `road` how fast
   * they would without slipping (rad/s): the box shifts on road speed, so wheelspin does not make it hunt. `hold` keeps the
   * gear it is in, as a driver would through a slide.
   */
  step(dt: number, throttle: number, wheel: number, road: number, reverse: boolean, hold = false) {
    const { engine: e, box: b } = this;
    if (reverse !== this.gear < 0) { this.gear = reverse ? -1 : 1; this.shifting = 0; }
    if (this.shifting > 0) this.shifting = Math.max(0, this.shifting - dt);
    else if (!reverse && !hold) {
      const n = (g: number) => Math.abs(road) * this.ratio(g) * RPM;
      const up = b.up[0] + (b.up[1] - b.up[0]) * throttle ** 1.5;
      if (this.gear < b.gears.length && n(this.gear) > up) { this.gear++; this.shifting = b.shift; }
      else if (this.gear > 1 && n(this.gear - 1) < up * 0.8) {
        while (this.gear > 1 && n(this.gear - 1) < up * 0.8) this.gear--; // kick down as far as it helps
        this.shifting = b.shift;
      }
    }
    const G = this.ratio(), dir = reverse ? -1 : 1, geared = Math.max(0, wheel * dir) * G * RPM;
    // below this the converter or clutch slips and the engine runs ahead of the wheels
    const away = e.idle + (b.launch - e.idle) * throttle, target = Math.max(geared, away);
    this.rpm += (Math.min(target, e.limit * 1.02) - this.rpm) * Math.min(1, dt * (this.shifting > 0 ? 9 : 25));
    const gain = b.auto && geared < away ? 1 + (CONVERTER - 1) * (1 - geared / away) : 1;
    const pull = geared >= e.limit ? 0 : torqueAt(e, Math.max(geared, away)) * throttle * gain;
    const drag = geared > e.idle ? e.drag * (geared / e.limit) * (1 - throttle) : 0;
    const share = this.shifting > 0 ? (b.auto ? 0.4 : 0) : 1;
    this.load = throttle * share;
    return dir * (pull * b.efficiency - (geared >= e.limit ? e.drag : drag)) * share * G;
  }
}
