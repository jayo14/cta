import { describe, expect, it } from 'vitest';
import { Pistol } from '../gameplay/Pistol';

const tick = (p: Pistol, secs: number) => { for (let t = 0; t < secs; t += 0.05) p.update(0.05); };

describe('Pistol', () => {
  it('respects the fire rate', () => {
    const p = new Pistol();
    expect(p.fire()).toBe(true);
    expect(p.fire()).toBe(false);
    tick(p, 0.3);
    expect(p.fire()).toBe(true);
    expect(p.mag).toBe(10);
  });

  it('reloads automatically when the magazine empties', () => {
    const p = new Pistol();
    for (let i = 0; i < 12; i++) { expect(p.fire()).toBe(true); tick(p, 0.3); }
    expect(p.reloading).toBe(true);
    expect(p.fire()).toBe(false);
    tick(p, 1.7);
    expect(p.mag).toBe(12);
    expect(p.reserve).toBe(24);
  });

  it('runs dry when out of reserve', () => {
    const p = new Pistol(); p.reserve = 0;
    for (let i = 0; i < 12; i++) { p.fire(); tick(p, 0.3); }
    expect(p.mag).toBe(0);
    expect(p.empty).toBe(true);
    expect(p.fire()).toBe(false);
    expect(p.reloading).toBe(false);
  });

  it('partial reload takes only what is needed', () => {
    const p = new Pistol(); p.reserve = 5;
    for (let i = 0; i < 3; i++) { p.fire(); tick(p, 0.3); }
    expect(p.startReload()).toBe(true);
    tick(p, 1.7);
    expect(p.mag).toBe(12);
    expect(p.reserve).toBe(2);
  });
});
