import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Settings } from '../core/Settings';
import { Soundtrack, LOADING_SRC, STING_SRC, type MusicEl } from '../core/Soundtrack';

class FakeEl implements MusicEl {
  loop = false; volume = 1; currentTime = 0; preload = '';
  plays = 0; pauses = 0; fail = false;
  private err: (() => void)[] = [];
  constructor(readonly src: string) {}
  play() { this.plays++; return this.fail ? Promise.reject(new Error('blocked')) : Promise.resolve(); }
  pause() { this.pauses++; }
  addEventListener(_t: 'error', fn: () => void) { this.err.push(fn); }
  fireError() { for (const f of this.err) f(); }
}

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

function rig() {
  const els: FakeEl[] = [];
  const listeners = new Map<string, Set<() => void>>();
  const gestures = {
    addEventListener: (t: string, fn: () => void) => { (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(fn); },
    removeEventListener: (t: string, fn: () => void) => { listeners.get(t)?.delete(fn); },
  };
  const settings = new Settings(mem());
  const st = new Soundtrack(settings, { make: (src) => { const e = new FakeEl(src); els.push(e); return e; }, gestures });
  const gesture = (t = 'pointerdown') => { for (const f of [...(listeners.get(t) ?? [])]) f(); };
  const armed = () => [...listeners.values()].reduce((n, s) => n + s.size, 0);
  return { els, settings, st, gesture, armed };
}
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

describe('Soundtrack', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('plays the loading loop, fading in to master × UI', async () => {
    const { els, st } = rig();
    st.startLoading(1000); await tick();
    expect(els).toHaveLength(1); expect(els[0].src).toBe(LOADING_SRC); expect(els[0].loop).toBe(true); expect(els[0].plays).toBe(1);
    vi.advanceTimersByTime(1100);
    expect(els[0].volume).toBeCloseTo(0.8 * 0.8);
  });

  it('never double-starts on re-entry', async () => {
    const { els, st } = rig();
    st.startLoading(0); await tick();
    st.startLoading(0); st.startLoading(500); await tick();
    expect(els).toHaveLength(1); expect(els[0].plays).toBe(1);
  });

  it('retries on the first gesture when autoplay is blocked', async () => {
    const { els, st, gesture, armed } = rig();
    st.startLoading(0);
    els[0].fail = true; // the attempt already made will still resolve; block the next one instead
    await tick();
    st.stopLoading(0); vi.advanceTimersByTime(10);
    st.startLoading(0); await tick(); // this play() rejects
    expect(armed()).toBeGreaterThan(0);
    els[0].fail = false;
    gesture('keydown'); await tick();
    expect(els[0].plays).toBe(3);
    expect(armed()).toBe(0);
  });

  it('fades out and stops, rewound, on leaving', async () => {
    const { els, st } = rig();
    st.startLoading(0); await tick();
    els[0].currentTime = 9;
    st.stopLoading(500);
    vi.advanceTimersByTime(250);
    expect(els[0].volume).toBeGreaterThan(0); expect(els[0].volume).toBeLessThan(0.64);
    vi.advanceTimersByTime(300);
    expect(els[0].pauses).toBe(1); expect(els[0].currentTime).toBe(0); expect(els[0].volume).toBe(0);
  });

  it('follows live volume changes', async () => {
    const { els, settings, st } = rig();
    st.startLoading(0); await tick();
    settings.set({ volUI: 0.5 });
    expect(els[0].volume).toBeCloseTo(0.8 * 0.5);
    settings.set({ volMaster: 0 });
    expect(els[0].volume).toBe(0);
  });

  it('stays silent and stops trying when the file is missing', async () => {
    const { els, st, armed } = rig();
    st.startLoading(0); await tick();
    els[0].fireError();
    st.startLoading(0); await tick();
    expect(els[0].plays).toBe(1); expect(armed()).toBe(0);
  });

  it('waits out the ident delay, and a stop cancels it', async () => {
    const { els, st } = rig();
    st.startLoading(0, 3600);
    vi.advanceTimersByTime(3500); await tick();
    expect(els).toHaveLength(0);
    vi.advanceTimersByTime(200); await tick();
    expect(els[0].plays).toBe(1);
    const again = rig();
    again.st.startLoading(0, 3600);
    again.st.stopLoading(0);
    vi.advanceTimersByTime(4000); await tick();
    expect(again.els).toHaveLength(0);
  });

  it('plays the sting once, restarting rather than overlapping', async () => {
    const { els, st } = rig();
    st.missionPassed(); await tick();
    const sting = els.find((e) => e.src === STING_SRC)!;
    expect(sting.loop).toBe(false); expect(sting.plays).toBe(1); expect(sting.volume).toBeCloseTo(0.64);
    sting.currentTime = 3;
    st.missionPassed(); await tick();
    expect(els.filter((e) => e.src === STING_SRC)).toHaveLength(1);
    expect(sting.plays).toBe(2); expect(sting.currentTime).toBe(0);
  });

  it('a missing sting never throws and is not retried', async () => {
    const { els, st } = rig();
    st.missionPassed(); await tick();
    els[0].fireError();
    expect(() => st.missionPassed()).not.toThrow();
    expect(els[0].plays).toBe(1);
  });
});
