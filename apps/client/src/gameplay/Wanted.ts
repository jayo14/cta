/**
 * The alert level: the campus security wanted system (0–5 stars).
 * Crimes raise heat; staying out of security's sight for long enough clears it.
 */
export type Crime = 'assault' | 'knockout' | 'carjack' | 'hitPedestrian' | 'killPedestrian' | 'resist' | 'theft' | 'shooting' | 'vandalism' | 'explosion' | 'hitAndRun';

const HEAT: Record<Crime, number> = {
  assault: 0.6, knockout: 1, carjack: 1, hitPedestrian: 1, killPedestrian: 2, resist: 0.8, theft: 0.5, shooting: 1.6, vandalism: 0.35, explosion: 2.2, hitAndRun: 1,
};

export class Wanted {
  heat = 0;
  level = 0;
  /** seconds since security last had eyes on the player */
  unseen = 0;
  onChange?: (level: number, prev: number) => void;

  report(crime: Crime, witnessed: boolean) {
    if (!witnessed && this.level === 0) return;
    this.heat = Math.min(5.99, this.heat + HEAT[crime]);
    this.unseen = 0;
    this.sync();
  }

  get evading() { return this.level > 0 && this.unseen > 3; }
  get clearTime() { return 12 + this.level * 6; }

  update(dt: number, seenBySecurity: boolean) {
    if (this.level === 0) return;
    this.unseen = seenBySecurity ? 0 : this.unseen + dt;
    if (this.unseen > this.clearTime) { this.heat = 0; this.unseen = 0; this.sync(); }
  }

  clear() { this.heat = 0; this.unseen = 0; this.sync(); }

  private sync() {
    const prev = this.level;
    this.level = this.heat <= 0 ? 0 : Math.min(5, Math.max(1, Math.floor(this.heat)));
    if (prev !== this.level) this.onChange?.(this.level, prev);
  }
}
