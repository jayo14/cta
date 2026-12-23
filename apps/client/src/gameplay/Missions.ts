/**
 * Story missions as small state machines. The game feeds them time, the player's position and events;
 * they answer through a narrow host interface (HUD calls, waypoint, reward), so they can be tested headless.
 */
export interface MissionHost {
  subtitle(speaker: string | null, text: string, ms?: number): void;
  objective(html: string | null): void;
  card(kicker: string, title: string, sub?: string): void;
  phone(call: { caller: string; initials: string; status: string; ringing: boolean } | null): void;
  waypoint(w: { x: number; z: number } | null): void;
  reward(naira: number): void;
  notify(html: string): void;
  /** where a named building of this role is, if the map has one */
  place(role: string): { x: number; z: number; name: string; r: number } | null;
}

export type MissionEvent = 'answer' | 'decline' | 'boughtFood';

type Line = [speaker: string | null, text: string, ms: number];

/** What each lead answers on the phone, and what the notice board says about them. */
const LEADS = {
  male: { answer: 'I dey gate now. Wetin dey happen?', entry: 'MEE 100L · Group B' },
  female: { answer: 'I am at the gate. What is it?', entry: 'CSC 100L · Group A' },
};

const CALL: Line[] = [
  ['Tunde (Course Rep)', 'Jambite! Na Tunde, your course rep. You don land for school abi?', 3400],
  ['You', '', 2600],
  ['Tunde (Course Rep)', 'Orientation list dey for Library notice board. If your name no dey there, you no be student o.', 4200],
  ['Tunde (Course Rep)', 'Go check am sharp sharp, then go chop. Campus life no easy on empty belle.', 3800],
];
const AT_LIBRARY: Line[] = [
  [null, 'You find your name on the orientation list: <b>{entry}</b>.', 3400],
  ['Librarian', 'No noise for here. Next person!', 2600],
];

export class CampusLife {
  readonly id = 'campus-life';
  state: 'wait' | 'ringing' | 'call' | 'library' | 'libraryTalk' | 'eat' | 'done' = 'wait';
  private t = 14; // seconds until the phone rings
  private line = 0;
  private rings = 0;

  constructor(private host: MissionHost, done = false, private lead: keyof typeof LEADS = 'male') {
    if (done) this.state = 'done';
  }

  get active() { return this.state !== 'wait' && this.state !== 'done'; }
  get ringing() { return this.state === 'ringing'; }

  event(e: MissionEvent) {
    const h = this.host;
    if (this.state === 'ringing' && e === 'answer') {
      this.state = 'call'; this.line = 0; this.t = 0.6;
      h.phone({ caller: 'Tunde (Course Rep)', initials: 'TR', status: 'Connected · 00:01', ringing: false });
    } else if (this.state === 'ringing' && e === 'decline') {
      this.state = 'wait'; this.t = 45; h.phone(null);
      h.notify('Missed call: <b>Tunde (Course Rep)</b>. He go call back.');
    } else if (this.state === 'eat' && e === 'boughtFood') {
      this.finish();
    }
  }

  update(dt: number, px: number, pz: number) {
    const h = this.host;
    this.t -= dt;
    switch (this.state) {
      case 'wait':
        if (this.t <= 0) {
          this.state = 'ringing'; this.t = 16; this.rings++;
          h.phone({ caller: 'Tunde (Course Rep)', initials: 'TR', status: 'Incoming call…', ringing: true });
        }
        break;
      case 'ringing':
        if (this.t <= 0) this.event('decline');
        break;
      case 'call':
        if (this.t <= 0) {
          if (this.line < CALL.length) {
            const [who, text, ms] = CALL[this.line++];
            h.subtitle(who, text || LEADS[this.lead].answer, ms);
            h.phone({ caller: 'Tunde (Course Rep)', initials: 'TR', status: `Connected · 00:${String(this.line * 4).padStart(2, '0')}`, ringing: false });
            this.t = ms / 1000;
          } else {
            h.phone(null);
            h.card('NEW MISSION', 'CAMPUS LIFE', 'Get registered, then get fed.');
            this.toLibrary();
          }
        }
        break;
      case 'library': {
        const lib = h.place('library');
        if (!lib) { this.toEat(); break; }
        if (Math.hypot(px - lib.x, pz - lib.z) < lib.r) {
          this.state = 'libraryTalk'; this.line = 0; this.t = 0; h.waypoint(null); h.objective(null);
        }
        break;
      }
      case 'libraryTalk':
        if (this.t <= 0) {
          if (this.line < AT_LIBRARY.length) { const [w, x, ms] = AT_LIBRARY[this.line++]; h.subtitle(w, x.replace('{entry}', LEADS[this.lead].entry), ms); this.t = ms / 1000; }
          else this.toEat();
        }
        break;
    }
  }

  private toLibrary() {
    const h = this.host, lib = h.place('library');
    if (!lib) return this.toEat();
    this.state = 'library';
    h.objective(`Go to the <b>${title(lib.name)}</b>.`);
    h.waypoint({ x: lib.x, z: lib.z });
  }

  private toEat() {
    const h = this.host, caf = h.place('cafeteria');
    this.state = 'eat';
    if (caf) { h.objective(`Buy food at the <b>${title(caf.name)}</b>.`); h.waypoint({ x: caf.x, z: caf.z }); }
    else h.objective('Buy some <b>food</b>.');
  }

  private finish() {
    const h = this.host;
    this.state = 'done';
    h.objective(null); h.waypoint(null);
    h.card('MISSION PASSED', 'CAMPUS LIFE', '+₦2,000 · Respect +');
    h.reward(2000);
    h.subtitle('Tunde (Course Rep)', '(text) Welcome to LASUSTECH. Orientation na Monday, 8am. No late!', 4200);
  }
}

function title(s: string) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bOf\b/g, 'of').replace(/\bAnd\b/g, 'and');
}
