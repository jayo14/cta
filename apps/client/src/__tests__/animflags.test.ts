import { describe, expect, it } from 'vitest';
import { ANIM_DEFAULTS, parseAnimFlags } from '../anim/Flags';

describe('animation switches', () => {
  it('ship the finished words on and the deferred words off', () => {
    expect(parseAnimFlags('', null)).toEqual(ANIM_DEFAULTS);
    expect(ANIM_DEFAULTS.gait && ANIM_DEFAULTS.footLock && ANIM_DEFAULTS.counterRotation && ANIM_DEFAULTS.inertialization).toBe(true);
    expect(ANIM_DEFAULTS.strideWarp || ANIM_DEFAULTS.activeRagdoll).toBe(false);
  });
  it('storage overrides defaults, the address bar overrides storage, junk is ignored', () => {
    const f = parseAnimFlags('?anim=footLock:1,counterRotation:0,nope:0', '{"footLock":false,"gait":false,"bogus":true,"hangTime":"yes"}');
    expect(f.footLock).toBe(true); expect(f.counterRotation).toBe(false); expect(f.gait).toBe(false); expect(f.hangTime).toBe(true);
    expect(parseAnimFlags('', 'not json')).toEqual(ANIM_DEFAULTS);
    expect(parseAnimFlags('?anim=anticipation:off', null).anticipation).toBe(false);
  });
});
