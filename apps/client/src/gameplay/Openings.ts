/**
 * The opening scene of each lead, as data. Places are metres in the gate's frame: x to the right and z away
 * from you as you look into the campus from the road, the gate on z = 0. Everyone here is fictional.
 */
export type P3 = [x: number, y: number, z: number];
export interface Cam { at: P3; look: P3; fov: number }
export interface Line { t: number; who: string | null; text: string; secs: number }
/** Someone on stage: what they play, and where they stand or walk (from, to) and face (degrees, 0 = into the campus). */
export interface Act { clip: string; at: [number, number]; to?: [number, number]; face: number }
export interface Shot { secs: number; from: Cam; to?: Cam; lead: Act; other?: Act; lines: Line[]; title?: boolean }
export interface Scene { shots: Shot[]; other: { model: string; height: number; shirt: number } }

/** Where play begins: the last shot ends behind the lead's shoulder here. */
export const MARK: [number, number] = [2.2, -21];
const END: Shot['to'] = { at: [2.9, 1.75, -25.2], look: [1.9, 1.75, -18], fov: 54 };

export const OPENINGS: Record<'male' | 'female', Scene> = {
  male: {
    other: { model: 'man_Swat', height: 1.8, shirt: 0x24324a },
    shots: [
      { secs: 8.6, from: { at: [-30, 24, -62], look: [0, 5, 12], fov: 50 }, to: { at: [-15, 15, -50], look: [1, 4, 6], fov: 46 }, lead: { clip: 'Walk_Loop', at: [9.5, -40], to: [7.6, -34], face: 0 },
        lines: [{ t: 0.8, who: null, text: 'Ikorodu, Lagos. First week of a new session.', secs: 2.8 }, { t: 3.9, who: null, text: 'Last year the signboard said Polytechnic. Now it says University. New name, new forms, new fees.', secs: 4.6 }] },
      { secs: 6.6, from: { at: [2.6, 1.2, -24.5], look: [7, 1.3, -31.5], fov: 40 }, to: { at: [1.2, 1.35, -23.5], look: [3.6, 1.35, -25], fov: 40 }, lead: { clip: 'Walk_Loop', at: [7.4, -31.4], to: [3.4, -23.6], face: 0 },
        lines: [{ t: 0.4, who: 'Okada rider', text: 'Oga mi! Your change!', secs: 2 }, { t: 2.6, who: 'Tobi', text: 'Hold am. The day I buy my own bike, na you go service am.', secs: 3.7 }] },
      { secs: 8.2, from: { at: [3.4, 1.62, -18.6], look: [2.2, 1.5, -21], fov: 34 }, to: { at: [3.1, 1.62, -18.9], look: [2.2, 1.52, -21], fov: 32 }, lead: { clip: 'Idle_Loop', at: MARK, face: 15 },
        lines: [{ t: 0.4, who: 'Mummy (phone)', text: 'Tobi, you don reach? Face your book o. No go near those okada boys.', secs: 3.8 }, { t: 4.4, who: 'Tobi', text: 'Mummy, na Mechanical Engineering. I dey go study engine, no be to ride am.', secs: 3.7 }] },
      { secs: 11, from: { at: [5.4, 1.5, -20.2], look: [2.1, 1.35, -20.1], fov: 40 }, to: { at: [5, 1.5, -19.6], look: [2.1, 1.4, -20.1], fov: 38 }, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, other: { clip: 'Idle_Talking_Loop', at: [2.1, -19.2], face: 180 },
        lines: [{ t: 0.4, who: 'Security', text: 'Stop there. Jambite? School fees receipt.', secs: 2.8 }, { t: 3.5, who: 'Tobi', text: 'I pay since August, sir. Portal just dey show "no record".', secs: 3.2 }, { t: 7, who: 'Security', text: 'You and two hundred others. Bursary talk say dem no see any money.', secs: 3.8 }] },
      { secs: 7.6, from: { at: [1.55, 1.72, -18.7], look: [2.2, 1.58, -21], fov: 36 }, to: { at: [1.65, 1.7, -19], look: [2.2, 1.6, -21], fov: 32 }, lead: { clip: 'Idle_Loop', at: MARK, face: -8 }, other: { clip: 'Idle_Loop', at: [2.45, -19.1], face: 180 },
        lines: [{ t: 0.5, who: 'Tobi', text: 'Two hundred people pay, and nobody see the money?', secs: 3 }, { t: 3.9, who: 'Security', text: 'Go check your name for Library list first. After that, pray.', secs: 3.4 }] },
      { secs: 6, from: { at: [3.6, 1.2, -27.5], look: [1.6, 3, -10], fov: 50 }, to: END, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, title: true,
        lines: [{ t: 0.9, who: 'Tobi', text: 'Day one. Sapa never even greet me finish.', secs: 2.8 }] },
    ],
  },
  female: {
    other: { model: 'man_Casual', height: 1.75, shirt: 0xd9a420 },
    shots: [
      { secs: 8.8, from: { at: [32, 20, -58], look: [-1, 5, 10], fov: 48 }, to: { at: [19, 11, -47], look: [0, 4, 4], fov: 46 }, lead: { clip: 'Walk_Loop', at: [9.5, -40], to: [7.6, -34], face: 0 },
        lines: [{ t: 0.8, who: null, text: 'Enugu to Ikorodu. Eleven hours by night bus.', secs: 2.9 }, { t: 4, who: null, text: 'She carries three copies of every document. The portal says she does not exist.', secs: 4.3 }] },
      { secs: 6.6, from: { at: [2.4, 1.15, -24.5], look: [7, 1.2, -31.5], fov: 40 }, to: { at: [1.2, 1.3, -23.5], look: [3.6, 1.25, -25], fov: 40 }, lead: { clip: 'Walk_Loop', at: [7.4, -31.4], to: [3.4, -23.6], face: 0 },
        lines: [{ t: 0.4, who: 'Mummy (phone)', text: 'Amaka nne, have you eaten?', secs: 2.2 }, { t: 2.9, who: 'Amaka', text: 'Mummy, I have not even entered the gate.', secs: 3 }] },
      { secs: 5.6, from: { at: [3.3, 1.5, -18.9], look: [2.2, 1.33, -21], fov: 36 }, to: { at: [3, 1.52, -19.2], look: [2.2, 1.36, -21], fov: 32 }, lead: { clip: 'Fidget_A', at: MARK, face: 15 },
        lines: [{ t: 0.6, who: 'Amaka', text: '"Payment not found." I have the teller, the receipt, and a photocopy of both.', secs: 4.2 }] },
      { secs: 9.4, from: { at: [5.4, 1.45, -20.2], look: [2.1, 1.3, -20.1], fov: 40 }, to: { at: [5, 1.45, -19.6], look: [2.1, 1.34, -20.1], fov: 38 }, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, other: { clip: 'Idle_Talking_Loop', at: [2.1, -19.2], face: 180 },
        lines: [{ t: 0.3, who: 'Agent', text: 'Fine girl! Portal no show your fees? My guy dey ICT. Five K, e go show sharp sharp.', secs: 4.5 }, { t: 5.2, who: 'Amaka', text: 'So somebody in there decides whose money shows.', secs: 3.4 }] },
      { secs: 9, from: { at: [1.55, 1.6, -18.7], look: [2.2, 1.46, -21], fov: 36 }, to: { at: [1.65, 1.58, -19], look: [2.2, 1.48, -21], fov: 32 }, lead: { clip: 'Fidget_B', at: MARK, face: -8 }, other: { clip: 'Idle_Loop', at: [2.45, -19.1], face: 180 },
        lines: [{ t: 0.4, who: 'Agent', text: 'Ehn... I no talk am like that o.', secs: 2.4 }, { t: 3.1, who: 'Amaka', text: 'You did. Thank you. What is your name, for my records?', secs: 3 }, { t: 6.5, who: 'Agent', text: 'Me? I be ghost.', secs: 2 }] },
      { secs: 6.2, from: { at: [3.6, 1.2, -27.5], look: [1.6, 3, -10], fov: 50 }, to: END, lead: { clip: 'Idle_Loop', at: MARK, face: 0 }, title: true,
        lines: [{ t: 0.8, who: 'Amaka', text: 'Somebody is eating people\'s school fees. Fine. I have a plan B.', secs: 3.6 }] },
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
  return { i, t, shot, cam, lead: put(shot.lead), other: shot.other ? put(shot.other) : null, line: shot.lines.find((l) => t >= l.t && t < l.t + l.secs) ?? null };
}
