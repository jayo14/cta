/**
 * Switches for the fifteen character-animation words (see docs/character-animation.md).
 * Every improvement lands behind its switch so it can be turned off on its own and the
 * behaviour before it comes back. Overrides, for trying things in the browser:
 *   ?anim=footLock:0,counterRotation:0     in the address bar, or
 *   localStorage 'cta.animFlags' = '{"footLock":false}'
 * The address bar wins over storage. Deferred words default off and do nothing yet.
 */
export interface AnimFlags {
  /** 1: stride phase driven by ground distance */
  gait: boolean;
  /** 2: planted feet locked to the ground */
  footLock: boolean;
  /** 3: hips and shoulders counter-rotate */
  counterRotation: boolean;
  /** 4: hair, braids, cloth and bags follow through */
  overlapping: boolean;
  /** 5: body leans into starts, stops and turns */
  additiveLean: boolean;
  /** 6: stride length warps at sprint (deferred) */
  strideWarp: boolean;
  /** 7: crouch before a jump */
  anticipation: boolean;
  /** 8: gravity eases near the top of a jump */
  hangTime: boolean;
  /** 9: knees give and recover on landing */
  landingRecovery: boolean;
  /** 10: moves warp onto rails and ledges (deferred as a switch; climbs already path) */
  motionWarping: boolean;
  /** 11: feet align to the ground's normal */
  surfaceNormal: boolean;
  /** 12: hands reach for handles and walls */
  handIk: boolean;
  /** 13: pose velocity carries across clip changes */
  inertialization: boolean;
  /** 14: blows travel hips to fist (deferred as a switch; baked into the lead moves) */
  kineticChain: boolean;
  /** 15: a ragdoll with muscle: it braces towards the pose it was hit in, then goes slack */
  activeRagdoll: boolean;
}

export const ANIM_DEFAULTS: AnimFlags = {
  gait: true, footLock: true, counterRotation: true, overlapping: true, additiveLean: true,
  strideWarp: false, anticipation: true, hangTime: true, landingRecovery: true,
  motionWarping: false, surfaceNormal: true, handIk: true, inertialization: true,
  kineticChain: false, activeRagdoll: true,
};

export const ANIM_FLAGS_KEY = 'cta.animFlags';

/** Pure parsing, so it can be tested: storage JSON first, then `?anim=name:0,name:1`. */
export function parseAnimFlags(search: string, stored: string | null): AnimFlags {
  const out: AnimFlags = { ...ANIM_DEFAULTS };
  const known = (k: string): k is keyof AnimFlags => k in ANIM_DEFAULTS;
  try {
    const raw = JSON.parse(stored ?? 'null') as Record<string, unknown> | null;
    if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (known(k) && typeof v === 'boolean') out[k] = v;
  } catch { /* corrupt storage: defaults stand */ }
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('anim');
  if (q) for (const part of q.split(',')) {
    const [k, v] = part.split(':');
    if (k && known(k.trim())) out[k.trim() as keyof AnimFlags] = !(v === '0' || v === 'false' || v === 'off');
  }
  return out;
}

function load(): AnimFlags {
  if (typeof location === 'undefined') return { ...ANIM_DEFAULTS };
  let stored: string | null = null;
  try { stored = localStorage.getItem(ANIM_FLAGS_KEY); } catch { /* private mode */ }
  return parseAnimFlags(location.search, stored);
}

/** The live switches. Read them where the work happens; flipping one takes effect next frame. */
export const ANIM: AnimFlags = load();

export function setAnimFlag<K extends keyof AnimFlags>(k: K, on: boolean) { ANIM[k] = on; }
