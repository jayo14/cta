import type { Lead } from './Academics';
import type { Mission, Step } from './Story';

/**
 * The people across the departments. Each waits on campus once something has happened, has one small story,
 * and opens a part of the map. What you do for them is remembered as `ally-<id>` and tells in the main story.
 */
export interface Person {
  id: string; name: string; dept: string;
  /** where they wait */
  at: string;
  /** all of these must have happened; flags of the story */
  after: string[];
  /** the part of campus they show you: what it is called, and its areas on the map (campus-regions.json) */
  opens: { label: string; areas: string[] };
  mission: Mission;
}

/** Who has a job waiting: everything that had to happen has, it isn't done, and the main story doesn't need them (`busy`) right now. */
export const waiting = (all: Person[], flags: ReadonlySet<string>, busy: string | null) =>
  all.filter((p) => p.name !== busy && !flags.has(`ally-${p.id}`) && p.after.every((f) => flags.has(f)));

/** The areas of the map that nobody has shown you yet. */
export const unseen = (all: Person[], flags: ReadonlySet<string> | undefined) => new Set(all.filter((p) => !flags?.has(`ally-${p.id}`)).flatMap((p) => p.opens.areas));

/** The people a lead can meet. Nobody has to show them their own college: that part of the map is open from the first day. */
export function people(lead: Lead): Person[] {
  const m = lead === 'male', L = <T>(dare: T, favour: T) => (m ? dare : favour), YOU = L('Dare', 'Favour');
  const person = (id: string, name: string, dept: string, at: string, after: string[], opens: Person['opens'], title: string, brief: string, pay: number, steps: Step[]): Person =>
    ({ id, name, dept, at, after, opens, mission: { id: `side-${id}`, title, brief, pay, outcome: `On your map: ${opens.label}`, steps: [{ do: 'title' }, ...steps] } });
  const ENG = 'COLLEGE OF ENGINEERING & TECHNOLOGY', ART = 'ART & INDUSTRIAL DESIGN STUDIOS', AGRIC = 'COLLEGE OF AGRICULTURE';
  const APP = 'COLLEGE OF APPLIED SOCIAL SCIENCES', PITCH = 'SPORTS PAVILION', HALL = '700-SEAT AUDITORIUM';

  return [
    person('chidi', 'Chidi', 'Mechatronics', ENG + '#1', ['housed'], { label: 'The workshops', areas: ['engineering'] }, 'PROVE IT', 'Chidi thinks your charger is a fire.', 1500, [
      { do: 'talk', who: 'Chidi', at: ENG + '#1', text: 'Talk to <b>Chidi</b> at the <b>{place}</b>.', lines: [['Chidi', 'You want me to respect this thing? Bring me a part from the workshop. Quickly, before they lock up.']] },
      { do: 'hand', who: 'Chidi', name: 'Chidi', at: 'ENGINEERING WORKSHOPS', item: 'voltage regulator', tip: 500,
        good: [['Chidi', '...This one will not burn anybody. Don\'t tell people I helped you.']], late: [['Chidi', 'They had locked the workshop. I climbed through a window for you. Don\'t tell people.']] },
    ]),
    person('halima', 'Halima', 'Mass Communication', APP, ['housed'], L({ label: 'The press room', areas: ['applied-social-sciences'] }, { label: 'Senate Building', areas: ['senate'] }), 'ON THE RECORD', 'Campus news needs a witness who will not exaggerate.', 1000, [
      { do: 'talk', who: 'Halima', at: APP, text: 'Talk to <b>Halima</b> at the <b>{place}</b>.', lines: [['Halima', 'Five hundred in one class. Go and count the people sitting on the floor, and don\'t invent.']] },
      { do: 'go', at: '500-SEATER LECTURE THEATRE', text: 'Count the class at the <b>{place}</b>.' },
      { do: 'talk', who: 'Halima', at: APP, text: 'Take the number back to <b>Halima</b> at the <b>{place}</b>.', lines: [[YOU, L('Eighty-six on the floor. One sitting in the window. I counted them twice.', 'Eighty-six on the floor. One in the window. I counted twice.')], ['Halima', 'A source who counts twice. I will remember you.']] },
    ]),
    person('tega', 'Tega', 'Art and Industrial Design', ART, ['student'], { label: 'Studios and sculpture garden', areas: ['environmental-design'] }, 'A MARK OF YOUR OWN', 'The bag needs a logo.', 1000, [
      { do: 'talk', who: 'Tega', at: ART, text: 'Talk to <b>Tega</b> at the <b>{place}</b>.', lines: [['Tega', 'A logo? I don\'t draw for "exposure". Bring me food and I draw, date and sign it.']] },
      { do: 'eat', text: 'Buy a plate at the <b>{place}</b>.' },
      { do: 'hand', who: 'Tega', name: 'Tega', at: ART, item: 'plate of rice', tip: 300, good: [['Tega', 'Still hot. Here: three threads, one knot. Dated.']], late: [['Tega', 'Cold rice, small logo. Dated all the same.']] },
    ]),
    person('muna', 'Muna', 'Business Administration', LIB_QUIET, [m ? 'saw-ch2' : 'saw-muna'], { label: 'The quiet floor of the library', areas: ['library'] }, 'COMPANY', 'She does not want questions.', 0, [
      { do: 'talk', who: 'Muna', at: LIB_QUIET, text: 'Sit with <b>Muna</b> at the <b>{place}</b>.', lines: [['Muna', L('Did Favour send you? I am fine.', 'Why are you following me? I am fine.')]] },
      { do: 'choose', title: 'Muna', sub: 'Her hands are folded tight', options: [
        { label: '"You don\'t have to say anything."', desc: 'Just stay.', lines: [[null, 'You sit until the library closes. She says goodnight.']] },
        { label: '"Tell me what happened."', desc: 'You want to help now.', set: 'pushed', lines: [['Muna', 'No.'], [null, 'She leaves. You should not have asked like that.']] },
      ] },
      { do: 'until', hour: 12, if: 'pushed', text: 'Give her until tomorrow.' },
      { do: 'talk', who: 'Muna', at: LIB_QUIET, text: 'Find <b>Muna</b> again at the <b>{place}</b>.', lines: [['Muna', 'You came back and you didn\'t ask. ...When it is time, I will stand up.']] },
    ]),
    person('ibk', 'Ibk', 'Computer Science', 'ICT CENTRE#1', ['ally-chidi'], { label: 'ICT Centre', areas: ['ict-centre'] }, 'BLUE SCREEN', 'His whole project is on a dead laptop.', 1500, [
      { do: 'talk', who: 'Ibk', at: 'ICT CENTRE#1', text: 'Talk to <b>Ibk</b> at the <b>{place}</b>.', lines: [['Ibk', 'Chidi says you can save my life. My project is due on Monday, and my laptop has said goodbye.']] },
      { do: 'use', at: 'room', text: 'Work on it in your room at <b>{place}</b>.', prompt: 'Recover the project', hours: 3, lines: [[YOU, L('The drive is alive. It was only the fan that died. Copy everything, quickly.', 'The drive is alive. You have one copy. From today you have three.')]] },
      { do: 'talk', who: 'Ibk', at: 'ICT CENTRE#1', text: 'Return it to <b>Ibk</b> at the <b>{place}</b>.', lines: [['Ibk', 'If you ever need anything from the school\'s records, call me. Anything.']] },
    ]),
    person('captain', 'Captain', 'Marketing', PITCH, ['saw-ch2'], { label: 'Sports Ground', areas: ['sports-ground'] }, 'ONE PLAYER SHORT', 'The Dean\'s Cup kicks off without a keeper for their kit.', 1500, [
      { do: 'talk', who: 'Captain', at: PITCH, text: 'Talk to <b>Captain</b> at the <b>{place}</b>.', lines: [['Captain', 'The kit is at the gate, the match is starting and my boys have disappeared. Please bring it!']] },
      { do: 'hand', who: 'Captain', name: 'Captain', at: PITCH, item: 'team jerseys', tip: 1000, good: [['Captain', 'Champion! If anybody touches your stall, they answer to my whole team.']], late: [['Captain', 'We played the first half in training bibs. You are still my friend.']] },
    ]),
    person('aisha', 'Aisha', 'Agriculture', AGRIC, ['saw-ch2'], { label: 'The farms', areas: ['agriculture', 'utilex-farm', 'school-farm'] }, 'WRONG ADDRESS', 'Your delivery went to the farm.', 1500, [
      { do: 'talk', who: 'Aisha', at: AGRIC, text: 'Talk to <b>Aisha</b> at the <b>{place}</b>.', lines: [['Aisha', 'Your bag landed in my feed store. I will release it when my own parcel reaches the gate.']] },
      { do: 'hand', who: 'Caretaker', name: 'Aisha\'s buyer at First Gate', at: 'gate', item: 'crate of eggs', tip: 700, good: [['Caretaker', 'Not one egg broken. Wonders.']], late: [['Caretaker', 'The buyer has gone. I will keep them. I only keep things.']] },
      { do: 'talk', who: 'Aisha', at: AGRIC, text: 'Go back to <b>Aisha</b> at the <b>{place}</b>.', lines: [['Aisha', 'Fair trade. My store has space, if you ever need to hide something.']] },
    ]),
    person('femi', 'Femi', 'Debate Society', HALL + '#2', ['ally-halima', 'saw-ch2'], { label: 'Students\' Union', areas: ['students-union'] }, 'HOLD THE FLOOR', 'Learn to speak before a panel.', 0, [
      { do: 'talk', who: 'Femi', at: HALL + '#2', text: 'Talk to <b>Femi</b> at the <b>{place}</b>.', lines: [['Femi', 'Halima says you will have something to say one day. Practise. Tell me how your morning went.']] },
      { do: 'choose', title: 'Femi', sub: 'He is timing you', options: [
        { label: 'One thing, then stop', desc: 'Short and true.', lines: [['Femi', 'Good. The panel believes people who can stop.']] },
        { label: 'Everything, from the beginning', desc: 'All of it.', lines: [['Femi', 'Nine minutes. Again, shorter.'], [YOU, 'I woke up late.'], ['Femi', 'Better.']] },
      ] },
    ]),
  ];
}
const LIB_QUIET = 'library#2';
