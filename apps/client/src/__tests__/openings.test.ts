import { describe, expect, it } from 'vitest';
import { MARK, OPENINGS, sceneAt } from '../gameplay/Openings';

describe('opening scenes', () => {
  for (const [who, s] of Object.entries(OPENINGS)) {
    const total = s.shots.reduce((a, x) => a + x.secs, 0);
    it(`${who}: under a minute and a half, every line fits its shot, none overlap, all can be read`, () => {
      expect(total).toBeLessThan(90);
      for (const shot of s.shots) {
        let end = 0;
        for (const l of shot.lines) {
          expect(l.t, l.text).toBeGreaterThanOrEqual(end); end = l.t + l.secs;
          expect(end, l.text).toBeLessThanOrEqual(shot.secs);
          expect(l.text.length / l.secs, l.text).toBeLessThan(23); // characters a second
        }
      }
    });
    it(`${who}: ends with the lead where play begins, then stops`, () => {
      const last = sceneAt(s, total - 0.01)!;
      expect([last.lead!.x, last.lead!.z]).toEqual(MARK); expect(last.shot.title).toBe(true);
      expect(sceneAt(s, total + 0.01)).toBeNull();
    });
  }
  it('the night comes first, nobody meets the lead in it, and the day is back before the lead arrives', () => {
    for (const { shots } of Object.values(OPENINGS)) {
      const day = shots.findIndex((x) => x.hour !== undefined && x.hour < 20), lead = shots.findIndex((x) => x.lead);
      expect(shots[0].hour).toBeGreaterThan(20); expect(shots[0].card && shots[day].card).toBeTruthy(); // the clock only jumps behind a card
      expect(lead).toBe(day + 1);
      for (const x of shots) expect(!!x.card || !!x.lead || !!x.cast).toBe(true);
    }
  });
});
