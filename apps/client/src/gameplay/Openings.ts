/**
 * The opening scene of each lead, as data. Places are metres in the gate's frame: x to the right and z away
 * from you as you look into the campus from the road, the gate on z = 0. Everyone here is fictional.
 */
export type P3 = [x: number, y: number, z: number];
export interface Cam { at: P3; look: P3; fov: number }
export interface Line { t: number; who: string | null; text: string; secs: number }
/** Someone on stage: what they play, and where they stand or walk (from, to) and face (degrees, 0 = into the campus). */
export interface Act { clip: string; at: [number, number]; to?: [number, number]; face: number }
/** The people in these scenes who are not the lead. */
export const PEOPLE = {
  guard: { model: 'man_Swat', height: 1.8, shirt: 0x24324a },
  agent: { model: 'man_Casual', height: 1.75, shirt: 0xd9a420 },
} as const;
export type Who = keyof typeof PEOPLE;
export interface Shot {
  secs: number; from: Cam; to?: Cam; lead?: Act; cast?: Partial<Record<Who, Act>>; lines: Line[]; title?: boolean;
  /** words on a dark screen in place of a picture; lines and sounds carry on over it */
  card?: { big: string; small?: string; glow?: boolean };
  /** the clock, from this shot on */
  hour?: number;
  sounds?: { t: number; name: string; volume: number; rate?: number }[];
}
export interface Scene { shots: Shot[] }

/** The name on the "presents" card. */
export const STUDIO = 'CodeGallantX';
/** A finished film to play in place of a lead's scene, e.g. '/assets/video/opening-tobi.mp4'. Null: play the scene below. */
export const FILMS: Record<'male' | 'female', string | null> = { male: null, female: null };

/** Where play begins: the last shot ends behind the lead's shoulder here. */
export const MARK: [number, number] = [2.2, -21];
const END: Shot['to'] = { at: [2.9, 1.75, -25.2], look: [1.9, 1.75, -18], fov: 54 };

const thump = (t: number) => ({ t, name: 'impact', volume: 0.5, rate: 0.35 });
const PRESENTS: Shot = { secs: 3.6, from: { at: [2, 1.4, -24], look: [3, 1.6, -8], fov: 40 }, hour: 17.3, card: { big: STUDIO, small: 'presents', glow: true }, lines: [], sounds: [thump(0.2)] };

export const OPENINGS: Record<'male' | 'female', Scene> = {
  male: {
    shots: [
      PRESENTS,
      { secs: 8.6, from: { at: [-30, 24, -62], look: [0, 5, 12], fov: 50 }, to: { at: [-15, 15, -50], look: [1, 4, 6], fov: 46 }, lead: { clip: 'Walk_Loop', at: [9.5, -40], to: [7.6, -34], face: 0 },
        lines: [{ t: 0.8, who: null, text: 'Ikorodu, Lagos. Clearance week.', secs: 2.6 }, { t: 3.9, who: null, text: 'Thousands of freshers. No hostel. And, in the whole queue, one photocopier.', secs: 4.4 }] },
      { secs: 6.8, from: { at: [2.6, 1.2, -24.5], look: [7, 1.3, -31.5], fov: 40 }, to: { at: [1.2, 1.35, -23.5], look: [3.6, 1.35, -25], fov: 40 }, lead: { clip: 'Walk_Loop', at: [7.4, -31.4], to: [3.4, -23.6], face: 0 },
        lines: [{ t: 0.4, who: 'Okada rider', text: 'My friend! You said you would fix my headlamp!', secs: 2.4 }, { t: 3, who: 'Dare', text: 'For three hundred naira? ...All right. This evening.', secs: 3.4 }] },
      { secs: 8.2, from: { at: [3.4, 1.62, -18.6], look: [2.2, 1.5, -21], fov: 34 }, to: { at: [3.1, 1.62, -18.9], look: [2.2, 1.52, -21], fov: 32 }, lead: { clip: 'Idle_Loop', at: MARK, face: 15 },
        lines: [{ t: 0.4, who: 'Mummy (phone)', text: 'Dare, have you arrived? Don\'t let anybody turn you into an errand boy.', secs: 3.6 }, { t: 4.4, who: 'Dare', text: 'Mummy, I\'m not an errand boy. I\'m a university student.', secs: 3.4 }] },
      { secs: 10.6, from: { at: [5.4, 1.5, -20.2], look: [2.1, 1.35, -20.1], fov: 40 }, to: { at: [5, 1.5, -19.6], look: [2.1, 1.4, -20.1], fov: 38 }, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, cast: { guard: { clip: 'Idle_Talking_Loop', at: [2.1, -19.2], face: 180 } },
        lines: [{ t: 0.4, who: 'Security', text: 'Fresher! Take this carton of files to Admin for me.', secs: 3.2 }, { t: 3.9, who: 'Dare', text: 'Sir, I haven\'t even done my own clearance...', secs: 2.8 }, { t: 7, who: 'Security', text: 'Good. Now you will know the way.', secs: 2.4 }] },
      { secs: 6, from: { at: [3.6, 1.2, -27.5], look: [1.6, 3, -10], fov: 50 }, to: END, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, title: true,
        lines: [{ t: 0.9, who: 'Dare', text: '...No problem, sir. No problem at all.', secs: 2.8 }] },
    ],
  },
  female: {
    shots: [
      PRESENTS,
      { secs: 8.8, from: { at: [32, 20, -58], look: [-1, 5, 10], fov: 48 }, to: { at: [19, 11, -47], look: [0, 4, 4], fov: 46 }, lead: { clip: 'Walk_Loop', at: [9.5, -40], to: [7.6, -34], face: 0 },
        lines: [{ t: 0.8, who: null, text: 'Ikorodu, Lagos. Clearance week.', secs: 2.6 }, { t: 3.9, who: null, text: 'Favour has three copies of every document, and no patience for anybody.', secs: 4.3 }] },
      { secs: 6.6, from: { at: [2.4, 1.15, -24.5], look: [7, 1.2, -31.5], fov: 40 }, to: { at: [1.2, 1.3, -23.5], look: [3.6, 1.25, -25], fov: 40 }, lead: { clip: 'Walk_Loop', at: [7.4, -31.4], to: [3.4, -23.6], face: 0 },
        lines: [{ t: 0.4, who: 'Mummy (phone)', text: 'Favour, have you eaten?', secs: 2.2 }, { t: 2.9, who: 'Favour', text: 'Mummy, I came here to be somebody. Not to eat.', secs: 3.1 }] },
      { secs: 9.4, from: { at: [5.4, 1.45, -20.2], look: [2.1, 1.3, -20.1], fov: 40 }, to: { at: [5, 1.45, -19.6], look: [2.1, 1.34, -20.1], fov: 38 }, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, cast: { agent: { clip: 'Idle_Talking_Loop', at: [2.1, -19.2], face: 180 } },
        lines: [{ t: 0.3, who: 'Agent', text: 'Good afternoon! Clearance takes two days. For a small fee, I can do it in one hour.', secs: 4.5 }, { t: 5.2, who: 'Favour', text: 'Will you write your name under that offer?', secs: 3.4 }] },
      { secs: 8.2, from: { at: [1.55, 1.6, -18.7], look: [2.2, 1.46, -21], fov: 36 }, to: { at: [1.65, 1.58, -19], look: [2.2, 1.48, -21], fov: 32 }, lead: { clip: 'Fidget_B', at: MARK, face: -8 }, cast: { agent: { clip: 'Idle_Loop', at: [2.45, -19.1], face: 180 } },
        lines: [{ t: 0.4, who: 'Agent', text: 'My name? What do you need that for?', secs: 2.4 }, { t: 3.1, who: 'Favour', text: 'For my records. And for Security.', secs: 2.6 }, { t: 6, who: 'Agent', text: 'Security? You never saw me.', secs: 2 }] },
      { secs: 6.2, from: { at: [3.6, 1.2, -27.5], look: [1.6, 3, -10], fov: 50 }, to: END, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, title: true,
        lines: [{ t: 0.8, who: 'Favour', text: 'Nobody is wasting my morning. Where is this queue?', secs: 3.4 }] },
    ],
  },
};

const ease = (u: number) => u * u * (3 - 2 * u);
const mix = (a: P3, b: P3, u: number) => a.map((v, i) => v + (b[i] - v) * u) as P3;

/** What is on screen `t` seconds in; null once the scene is over. */
export function sceneAt(s: Scene, t: number) {
  let i = 0; while (i < s.shots.length && t >= s.shots[i].secs) t -= s.shots[i++].secs;
  const shot = s.shots[i]; if (!shot) return null;
  const u = t / shot.secs, to = shot.to ?? shot.from, k = ease(u);
  const cam: Cam = { at: mix(shot.from.at, to.at, k), look: mix(shot.from.look, to.look, k), fov: shot.from.fov + (to.fov - shot.from.fov) * k };
  const put = (a: Act) => {
    const b = a.to ?? a.at, x = a.at[0] + (b[0] - a.at[0]) * u, z = a.at[1] + (b[1] - a.at[1]) * u;
    return { clip: a.clip, x, z, face: a.to ? (Math.atan2(b[0] - a.at[0], b[1] - a.at[1]) * 180) / Math.PI : a.face, speed: Math.hypot(b[0] - a.at[0], b[1] - a.at[1]) / shot.secs };
  };
  return { i, t, shot, cam, lead: shot.lead ? put(shot.lead) : null, cast: Object.fromEntries(Object.entries(shot.cast ?? {}).map(([k, a]) => [k, put(a)])) as Partial<Record<Who, ReturnType<typeof put>>>,
    line: shot.lines.find((l) => t >= l.t && t < l.t + l.secs) ?? null };
}
