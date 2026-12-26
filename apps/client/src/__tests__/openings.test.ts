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
  it('opens on the studio card, and every other shot has the lead in it', () => {
    for (const { shots } of Object.values(OPENINGS)) {
      expect(shots[0].card?.big).toBe('CodeGallantX');
      for (const x of shots.slice(1)) expect(x.lead).toBeDefined();
    }
  });
});
