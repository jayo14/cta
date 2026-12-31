import type { Lead } from './Academics';
import type { Mission, Option, Step } from './Story';

/**
 * The story of docs/story/11-full-plot.md, level by level, for either lead. It runs from October 2026 to
 * October 2031, on the days the school's own calendar gives it (docs/reference/lasustech-today.md).
 * Everyone here is invented. Nothing sexual is ever shown or named, and nobody can fail for good.
 */
export const NAMES: Record<Lead, string> = { male: 'Dare Adeyemi', female: 'Favour Okafor' };

const SENATE = 'SENATE BUILDING', ADMIN = 'BURSARY & ADMIN', LT = '500-SEATER LECTURE THEATRE', TECH = 'SCHOOL OF TECHNOLOGY', HALL = '700-SEAT AUDITORIUM';
const ENG = 'COLLEGE OF ENGINEERING & TECHNOLOGY', CAF = 'cafeteria', LIB = 'library';

export function story(lead: Lead): Mission[] {
  const m = lead === 'male', L = <T>(dare: T, favour: T) => (m ? dare : favour);
  const YOU = L('Dare', 'Favour');

  // ------------------------------------------------------------------ 100 level: the trap
  const clearance: Mission = {
    id: 'clearance', title: 'CLEARANCE', brief: 'Hundreds in the queue. One photocopier.', pay: 2000, outcome: 'You are cleared. You also have friends.', queue: { at: ADMIN },
    steps: [
      { do: 'say', after: 6, lines: [[YOU, L('Clearance. Originals, photocopies, five passport photographs. I have definitely forgotten something.', 'Clearance. Originals, photocopies, and photocopies of the photocopies.')]] },
      { do: 'card', kicker: 'CHAPTER ONE', title: 'THE TRAP', sub: '100 level' },
      { do: 'title' },
      { do: 'go', at: ADMIN, text: 'Join the clearance queue at the <b>{place}</b>.' },
      { do: 'say', lines: [
        [null, 'The queue goes round the building twice. Then the only photocopier coughs, and dies.'],
        ['Student', 'It\'s dead! We\'ll be sleeping here tonight!'],
      ] },
      { do: 'talk', who: 'Old man', at: ADMIN + '#2', text: 'An old man is standing in your way at the <b>{place}</b>.', lines: [
        [null, 'In front of you stands an old man in a faded shirt, very still.'],
      ] },
      { do: 'choose', title: 'The Old Man', sub: 'He is in your way', options: [
        { label: L('"Old man, you\'re in the way."', '"Excuse me. Move."'), desc: 'You have a copier to reach.', set: 'rude-lucas', lines: [[null, 'He steps aside. He looks at you a little too long, and writes nothing down.']] },
        { label: '"Excuse me, sir."', desc: 'It costs two seconds.', lines: [['Old man', 'Go on. Somebody has to.']] },
      ] },
      { do: 'talk', who: 'Bright', at: ADMIN + '#1', text: L('You need something thin to open it. Ask the boy behind you at the <b>{place}</b>.', 'The boy at the back is offering a needle to anybody who can use it. Talk to him at the <b>{place}</b>.'), lines: L<[string, string][]>([
        ['Bright', 'A needle? Take it. I have two.'],
        ['Dare', 'You are a lifesaver. Who brings a needle to clearance?'],
        ['Bright', 'Somebody whose bag strap keeps breaking. I\'m Bright.'],
      ], [
        ['Bright', 'That boy in front says he can repair it, if the crowd will let him breathe.'],
        ['Favour', 'Give him your needle. I will handle the crowd.'],
        ['Bright', 'Take it. I have two. I\'m Bright.'],
      ]) },
      { do: 'use', at: ADMIN, with: [[L('Favour', 'Dare'), ADMIN + '#3']], text: L('Repair the photocopier at the <b>{place}</b>.', 'Take over the queue at the <b>{place}</b>.'), prompt: L('Open the copier', 'Shout "ONE LINE!"'), hours: 1, lines: L<[string | null, string][]>([
        [null, 'A crushed staple in the feeder. One twist of the needle, and the green light comes back.'],
        ['Favour', 'You. Keep your hand there. Next person, ONE line. I said one.'],
        ['Halima', 'Smile. No, don\'t smile. That is better. Campus news.'],
      ], [
        [null, 'You number two hundred people on the backs of old forms. Nobody argues twice.'],
        ['Dare', 'It works! Madam, you could control lions.'],
        ['Halima', 'Say that again, I\'m recording.'],
      ]) },
      { do: 'talk', who: 'Jide', at: CAF, text: 'The Head of Class wants to greet you at the <b>{place}</b>.', lines: [
        ['Jide', 'There you are! I saw what you two did for that queue. I\'m Jide, your Head of Class.'],
        ['Jide', 'Five hundred people in your class, and I have saved a bench for you. Have you eaten?'],
        [YOU, L('Who is paying?', 'I do not take food from strangers.')],
        ['Jide', L('I am. Who else?', 'Then let us stop being strangers. Sit down.')],
      ] },
    ],
  };

  const lodge: Mission = {
    id: 'first-gate', title: 'FIRST GATE', brief: 'No hostel on campus. Welcome to God\'s Time Lodge.', pay: 0, outcome: 'You have a key',
    steps: [
      { do: 'say', after: 5, lines: [[YOU, L('No hostel on campus. I had better see that lodge before they give my room to somebody else.', 'There is no hostel. I have paid for a room, and I want to see it.')]] },
      { do: 'title' },
      { do: 'talk', who: 'Caretaker', at: 'room', set: 'housed', text: 'Collect your key from the caretaker at <b>{place}</b>.', lines: [
        ['Caretaker', 'I only keep the keys. Light, water, roof: not me.'],
        [YOU, L('Which room is mine?', 'Is there water?')],
        ['Caretaker', L('The one that smells of stew.', 'Sometimes.')],
      ] },
      { do: 'enter', text: 'Go in: press <kbd>E</kbd> at <b>{place}</b>.' },
      { do: 'say', lines: L<[string, string][]>([
        ['Chef', 'Don\'t step near my pot.'],
        ['Dare', 'Good evening to you too. I\'m Dare.'],
        ['Chef', 'Chef. The pot is mine. The gas is mine. Remember that and we will be friends.'],
      ], [
        ['Favour', 'Four walls, one window, one socket. It will do.'],
        ['Neighbour', '(through the wall) Welcome! Do you have a charger?'],
      ]) },
      { do: 'until', hour: 6.5, text: 'Sleep till morning at <b>{place}</b>.' },
    ],
  };

  const bag: Mission = {
    id: 'first-bag', title: 'THE FIRST BAG', brief: 'A leather backpack that charges your phone.', pay: 3000, outcome: 'Three friends, one business',
    steps: [
      { do: 'date', on: '2026-11-02', hour: 7 }, // lectures begin
      { do: 'say', after: 3, set: 'student', lines: [['Jide', '(text) The timetable is out. Press J. Nobody misses Dr. Cole\'s class. You will enjoy him.']] },
      { do: 'title' },
      { do: 'talk', who: 'Bright', at: CAF + '#1', text: 'Bright wants to show you something at the <b>{place}</b>.', lines: [
        ['Bright', 'Look. Real leather. It took me two weeks.'],
        [YOU, L('Put a charger inside it. Phone and laptop. Nobody in this school would hunt for a socket again.', 'How much does it cost you, and how much are you selling it for?')],
        ['Bright', L('You can do that? Then there are two of us. Three, if Favour agrees to sell it.', 'Eight thousand. ...You want to sell it? Then there are three of us.')],
        [null, 'Under the lining, Bright makes one small crooked stitch.'],
        ['Bright', 'So I will always know it came from my hand.'],
      ] },
      { do: 'use', at: 'room', text: L('Build the charger in your room at <b>{place}</b>.', 'Write the price list in your room at <b>{place}</b>.'), prompt: L('Solder the charger', 'Cost it out'), hours: 2, lines: L<[string, string][]>([
        ['Dare', 'Power bank, two cables, one small switch... and we have light!'],
        ['Chef', 'Get your wires out of my pepper.'],
        ['Favour', '(text) You said two hours. It has been two hours and ten minutes.'],
      ], [
        ['Favour', 'Eight thousand is an insult. Twenty. And nobody pays "later".'],
        ['Neighbour', '(through the wall) Put me down for one! I will pay later! Come and eat with us!'],
        ['Favour', 'I have eaten. At one o\'clock. It is on the list.'],
      ]) },
      { do: 'talk', who: 'Chidi', at: ENG, text: L('Test the charger where the engineers sit, at the <b>{place}</b>.', 'Show the bag where the engineers sit, at the <b>{place}</b>.'), lines: [
        ['Chidi', 'Who soldered this? It is going to burn somebody.'],
        [YOU, L('It hasn\'t burned you yet.', 'Then do not buy it. Move.')],
        ['Chidi', 'Chidi. Mechatronics. When it catches fire, come and find me.'],
      ] },
      { do: 'hand', who: 'Halima', name: 'your first customer, Halima', at: LIB, item: 'bag', tip: 1500,
        good: [['Halima', 'On time! Twenty thousand is painful. Take it before I think.']], late: [['Halima', 'I almost bought a nylon bag from somebody. Almost.']] },
      { do: 'choose', title: 'The Money', sub: 'The first sale', options: m ? [
        { label: 'Split it three ways', desc: 'Nobody is the boss.', lines: [['Bright', 'Three ways. I have never seen money shared this fairly.']] },
        { label: 'Buy parts for the next one', desc: 'Nobody eats yet.', lines: [['Favour', 'Good. You can think. I was not sure.']] },
      ] : [
        { label: 'Share equally with Bright and Dare', desc: 'He sewed it. Dare wired it.', set: 'bright-trust', lines: [['Bright', 'Equal? ...Nobody has ever shared equally with me.']] },
        { label: 'Keep the bigger share', desc: 'You sold it.', lines: [['Bright', 'It is still good. It is still good.']] },
      ] },
    ],
  };

  const note: Mission = {
    id: 'the-note', title: 'THE NOTE', brief: 'First exams. Somebody is very kind to you.', pay: 1000, outcome: 'There is a paper in a drawer',
    steps: [
      { do: 'say', after: 5, lines: [['Jide', '(text) The exam list is out! Three classes signed, or they will not let you into the hall. Don\'t sleep on it.']] },
      { do: 'title' },
      { do: 'lectures', count: 3 },
      { do: 'date', on: '2027-02-15', hour: 7.5 }, // first-semester exams
      { do: 'exam',
        fail: [['Jide', 'My friend, you watched that screen like a film. The resit is tomorrow.']],
        caught: [['Invigilator', 'Pack your things.'], ['Jide', 'I have spoken to them. You can resit tomorrow. You owe me one.']] },
      ...(m ? [
        { do: 'say', lines: [
          [null, 'As you stand, a folded note lies under your desk. You have never seen it. Dr. Cole already has it in his hand.'],
          ['Dr. Cole', 'Come and see me. Don\'t look so frightened.'],
        ] },
        { do: 'talk', who: 'Dr. Cole', at: ADMIN + '#2', text: 'See <b>Dr. Cole</b> at the <b>{place}</b>.', lines: [
          ['Dr. Cole', 'Panel will send you home. Your mother will hear what for.'],
          ['Dare', 'Sir, that paper is not mine. I swear.'],
          ['Dr. Cole', 'I believe you. Will they? Sign this, and I keep it in my drawer. I\'m only trying to help you.'],
        ] },
        { do: 'choose', title: 'The Paper', sub: 'A statement, already typed', options: [
          { label: 'Ask to call your mother first', desc: 'He waits, and smiles.', set: 'hesitated', lines: [['Dr. Cole', 'Call her. And tell her what?'], [null, 'You look at her picture for a long time. Then you sign.'], ['Dr. Cole', 'Good boy. We\'re friends now.']] },
          { label: 'Sign it', desc: 'Make it stop.', lines: [['Dare', 'Where do I sign, sir?'], ['Dr. Cole', 'Good boy. We\'re friends now.']] },
        ] },
        { do: 'use', at: 'room', text: 'Tell Favour and Bright, in your room at <b>{place}</b>. Shut the door.', prompt: 'Tell them', lines: [
          ['Dare', 'He has a paper with my signature on it. It says I cheated.'],
          ['Favour', 'You signed it? Without reading it twice?'],
          ['Bright', 'Leave him. It is already signed.'],
          ['Chef', '(stirring) Are you finished? Move away from my pot.'],
        ] },
      ] as Step[] : [
        { do: 'call', who: 'Dare', initials: 'DA', after: 5, lines: [['Dare', 'Favour. Come to my room. I can\'t say it on the phone.']] },
        { do: 'use', at: 'room', text: 'Go to Dare\'s room at <b>{place}</b>.', prompt: 'Knock', lines: [
          ['Dare', 'Dr. Cole says I cheated. I didn\'t. But I have signed a paper that says I did.'],
          ['Chef', '(stirring) Are you finished? Move away from my pot.'],
        ] },
        { do: 'choose', title: 'Dare\'s Paper', sub: 'He is shaking', options: [
          { label: '"Report him today."', desc: 'Say it straight.', set: 'said-report', lines: [['Dare', 'Report it to whom? My signature is on it.']] },
          { label: '"Stay quiet and pass your courses."', desc: 'Keep your head down.', lines: [['Dare', 'Right. Then that is how it will be.']] },
        ] },
      ] as Step[]),
    ],
  };

  // ------------------------------------------------------------------ 200 level: the favours
  const favours: Mission = m ? {
    id: 'almost-even', title: 'ALMOST EVEN', brief: 'Dr. Cole only needs a small favour.', pay: 3000, outcome: 'You are never even',
    steps: [
      { do: 'date', on: '2027-12-06', hour: 7.2 },
      { do: 'card', kicker: 'CHAPTER TWO', title: 'THE FAVOURS', sub: '200 level', set: 'saw-ch2' },
      { do: 'call', who: 'Dr. Cole', initials: 'DC', after: 8, lines: [['Dr. Cole', 'My mechanic has failed me. Bring a keke to the gate. We\'re almost even, you and I.']] },
      { do: 'title' },
      { do: 'drive', ride: 'keke', at: 'keke', text: 'Get into a <b>keke</b> by First Gate (<kbd>F</kbd>).' },
      { do: 'drop', who: 'Dr. Cole', name: 'Dr. Cole', from: 'gate', to: LT, tip: 500,
        chat: [['Dr. Cole', 'How is that bag business? I hear good things.'], ['Dare', 'It is coming along, sir.'], ['Dr. Cole', 'Try harder. I like people who build things.']],
        good: ['Dr. Cole', 'On time. See how useful you are?'], late: ['Dr. Cole', 'Late. I will remember that I forgave it.'] },
      { do: 'hand', who: 'Caretaker', name: 'the caretaker', at: 'room', item: 'brown envelope', tip: 500,
        good: [['Caretaker', 'From Cole? Hm. I only keep the keys.']], late: [['Caretaker', 'He said morning. Which morning is this?']] },
      { do: 'choose', title: 'The Next Envelope', sub: 'It is not sealed well', options: [
        { label: 'Open it', desc: 'You want to know what you are carrying.', set: 'looked', lines: [['Dare', 'Handout money. A lot of it. With Jide\'s name on the front.']] },
        { label: 'Don\'t look', desc: 'What you don\'t know...', lines: [['Dare', 'It is none of my business.']] },
      ] },
      { do: 'use', at: ADMIN, text: 'Repair Dr. Cole\'s generator behind the <b>{place}</b>.', prompt: 'Fix the generator', hours: 1, lines: [['Dr. Cole', 'Wonderful. We\'re almost even.']] },
    ],
  } : {
    id: 'come-alone', title: 'SAY IT HERE', brief: 'Dr. Cole has noticed you.', pay: 3000, outcome: 'He will not forget that',
    steps: [
      { do: 'date', on: '2027-12-06', hour: 7.2 },
      { do: 'card', kicker: 'CHAPTER TWO', title: 'THE FAVOURS', sub: '200 level', set: 'saw-ch2' },
      { do: 'title' },
      { do: 'hand', who: 'Femi', name: 'your customer, Femi', at: HALL, item: 'bag order', tip: 700,
        good: [['Femi', 'Prompt. Put my friends on the list.']], late: [['Femi', 'I debate for this school. Do not give me reasons to talk.']] },
      { do: 'talk', who: 'Dr. Cole', at: ADMIN + '#2', text: 'Dr. Cole has your test script. See him at the <b>{place}</b>.', lines: [
        ['Dr. Cole', 'A sharp girl like you should not have this mark.'],
        ['Dr. Cole', 'Come and discuss it. Come alone. After six.'],
      ] },
      { do: 'choose', title: 'After Six', sub: 'He is waiting for your answer', options: [
        { label: '"Say it here, sir."', desc: 'Loud enough for the corridor.', lines: [[null, 'He smiles for a long time.'], ['Dr. Cole', 'As you like.']] },
        { label: '"I will come with my Head of Department."', desc: 'Polite. Final.', lines: [[null, 'He smiles for a long time.'], ['Dr. Cole', 'No need. No need at all.']] },
      ] },
      { do: 'say', set: 'saw-muna', lines: [
        [null, 'Later that week a girl comes out of his office and walks past everybody without seeing them.'],
        ['Favour', 'Muna. Business Administration. ...I will find her tomorrow.'],
      ] },
    ],
  };

  const library: Mission = {
    id: 'man-by-the-library', title: 'THE MAN BY THE LIBRARY', brief: 'Jide says the old man is writing names.', pay: 0, outcome: 'You may have made a mistake',
    steps: [
      { do: 'talk', who: 'Jide', at: LIB + '#1', text: 'Jide has news. Meet him at the <b>{place}</b>.', lines: [
        ['Jide', 'That old man who is here every day? He is giving your name to the panel.'],
        [YOU, L('My name? After everything I have done?', 'Then he can write it correctly.')],
        ['Jide', 'You did not hear it from me. Do what you like.'],
      ] },
      { do: 'title' },
      ...(m ? [
        { do: 'until', hour: 21, text: 'Wait for night. The light goes at nine.' },
        { do: 'choose', title: 'Blackout', sub: 'He is inside the store by the library', options: [
          { label: 'Let the air out of his tyres', desc: 'Let him walk home.', set: 'tyres', lines: [['Dare', 'Enjoy the walk home.']] },
          { label: 'Lock him in the store till morning', desc: 'Let him write names in the dark.', set: 'locked', lines: [['Dare', 'Write that down.']] },
        ] },
        { do: 'use', at: LIB, text: 'Do it. Go to the <b>{place}</b>.', prompt: 'Do it', lines: [[null, 'No light, no witnesses. You run all the way to First Gate.']] },
      ] as Step[] : [
        { do: 'talk', who: 'Old man', at: LIB, text: 'Face the old man at the <b>{place}</b>.', lines: [['Old man', 'Good afternoon.'], ['Favour', 'You have been writing my name.']] },
        { do: 'choose', title: 'The Old Man', sub: 'People are watching', options: [
          { label: 'Shout so everyone hears', desc: 'Shame him.', set: 'shamed', lines: [['Favour', 'A grown man, following students about! Everybody, look at him!'], [null, 'He picks up his papers and says nothing at all.']] },
          { label: 'Photograph him and his notes', desc: 'Keep your own file.', set: 'snapped', lines: [['Old man', 'Good picture?'], ['Favour', 'Good enough for a report.']] },
        ] },
      ] as Step[]),
    ],
  };

  const stage: Mission = {
    id: 'seven-hundred-seats', title: 'SEVEN HUNDRED SEATS', brief: 'The business contest. Do not mess this up.', pay: 0, outcome: 'Somebody cut a wire',
    steps: [
      { do: 'date', on: '2028-05-12', hour: 9 }, // Students' Union Week
      { do: 'call', who: L('Favour', 'Bright'), initials: L('FA', 'BR'), after: 10, lines: m
        ? [['Favour', 'The contest is today. The 700-seat auditorium. Wear something with buttons.'], ['Dare', 'Bright says Jide helped him to carry the bag. Is that...'], ['Favour', 'Tell me later. We are four minutes behind.']]
        : [['Bright', 'I have packed the bag. Jide helped me carry it to the hall. Favour, is that...'], ['Favour', 'Tell me later, Bright. We are four minutes behind.']] },
      { do: 'title' },
      { do: 'go', at: HALL, text: 'Get to the <b>{place}</b>.' },
      { do: 'say', with: L<[string, string][]>([['Favour', HALL + '#2'], ['Bright', HALL + '#1']], [['Bright', HALL + '#1']]), lines: [
        ['Favour', 'Charge your phone on your back. Never beg for a socket again. My name is Favour, and you will want two.'],
        [null, 'The judges are leaning in. Then smoke comes out of the bag, and seven hundred people laugh.'],
        ['Judge', 'Is it meant to do that?'],
        [null, 'Everyone looks at Bright, who sewed it closed.'],
      ] },
      { do: 'choose', title: 'Backstage', sub: 'Bright cannot raise his head', options: [
        { label: '"It was not his stitching."', desc: 'Stand by him.', set: 'bright-trust', lines: [[YOU, L('It was my wire, but I did not leave it like that. Somebody cut it.', 'The stitching held. Look at the wire. Somebody cut it.')], ['Bright', '...You checked before you blamed me.']] },
        { label: '"Bright, what did you do?"', desc: 'You are angry.', lines: [['Bright', 'I did nothing.'], [null, 'He goes home without his needles.']] },
      ] },
    ],
  };

  // ------------------------------------------------------------------ 300 level: the other man
  const owe: Mission = {
    id: 'you-owe-me', title: 'YOU OWE ME', brief: 'The old man knows your full name.', pay: 0, outcome: 'You work for him now',
    steps: [
      { do: 'date', on: '2029-03-26', hour: 8 },
      { do: 'card', kicker: 'CHAPTER THREE', title: 'THE OTHER MAN', sub: '300 level' },
      { do: 'call', who: 'Unknown number', initials: '??', after: 8, lines: [['Old man', `${NAMES[lead]}. Come to the library. Don't make me come to you.`]] },
      { do: 'title' },
      { do: 'talk', who: 'Mr. Lucas', at: LIB, text: 'Meet him at the <b>{place}</b>.', lines: [
        ['Mr. Lucas', 'Lucas. Internal Audit. Two years I have been building a file on Dr. Cole, and you nearly finished it.'],
        [null, L('He puts his phone on the table. It is you, at night, during the blackout.', 'He puts a letter on the table: your complaint against him, in your own handwriting.')],
        ['Mr. Lucas', 'You owe me. I don\'t want money. I want errands.'],
      ] },
      { do: 'say', if: 'tyres', lines: [['Mr. Lucas', 'Four flat tyres. I walked home, at my age.']] },
      { do: 'say', if: 'locked', lines: [['Mr. Lucas', 'I slept on old exam scripts. Lumpy.']] },
      { do: 'say', if: 'shamed', lines: [['Mr. Lucas', 'You were very loud that day. Half the library still calls me a spy.']] },
      { do: 'say', if: 'snapped', lines: [['Mr. Lucas', 'You photographed me. Keep the habit, change the target.']] },
      { do: 'say', if: 'looked', lines: [['Mr. Lucas', 'You opened his envelope. Good. So you already half know.']] },
      { do: 'choose', title: 'Mr. Lucas', sub: 'He waits for an explanation', options: [
        { label: 'Say sorry, and mean it', desc: 'You did it. Say so.', set: 'lucas-trust', lines: [[YOU, L('I did it. Jide put the idea in my head, but it was my hand. I am sorry, sir.', 'I was told something and I did not check it. That is my fault, sir.')], ['Mr. Lucas', 'Good. That is rare.']] },
        { label: '"Jide told me to."', desc: 'It is true.', lines: [['Mr. Lucas', 'And your hands? Did Jide borrow them?']] },
      ] },
      { do: 'say', lines: [['Mr. Lucas', 'Jide collects money for compulsory handouts. Find out where it goes. Don\'t let him see you.']] },
      { do: 'tail', who: 'Jide', from: TECH, to: ADMIN, text: 'Follow <b>Jide</b> with the handout money. Don\'t let him see you.',
        caught: [['Jide', 'Are you following me? If you need a loan, ask for it like a normal person.']],
        giveUp: [['Mr. Lucas', '(text) Never mind. I saw the window he went to.']] },
      { do: 'use', at: ADMIN, text: 'Photograph the list he left at the <b>{place}</b>.', prompt: 'Photograph the list', lines: [
        [null, 'Five hundred names. Beside each: the amount, and at the bottom, "To Dr. C." in Jide\'s handwriting.'],
      ] },
      { do: 'choose', title: 'Jide\'s Name', sub: 'His handwriting is all over it', options: [
        { label: 'Warn Jide there is a way out', desc: 'He was somebody\'s victim first.', set: 'jide-out', lines: [['Jide', '...He says that without him I would have failed out. Why are you telling me this?']] },
        { label: 'Hand it all to Lucas', desc: 'He made his choice.', lines: [['Mr. Lucas', 'Thorough. Good.']] },
      ] },
    ],
  };

  const forms: Mission = {
    id: 'old-forms', title: 'OLD FORMS', brief: 'Cole has done this before. The proof is in an old contest file.', pay: 2000, outcome: 'Lucas has another page',
    steps: [
      { do: 'say', after: 6, lines: [['Mr. Lucas', '(text) Every year Cole "supervises" a winner. Find me the old entry forms.']] },
      { do: 'title' },
      { do: 'go', at: 'ICT CENTRE', text: 'Search the records at the <b>{place}</b>.' },
      { do: 'say', if: 'ally-ibk', lines: [['Ibk', 'For you? Five minutes. ...Look at this. Three winners, three years, one owner: Cole.']] },
      { do: 'use', unless: 'ally-ibk', at: 'ICT CENTRE', text: 'Search the old files by hand at the <b>{place}</b>.', prompt: 'Search the files', hours: 5, lines: [[null, 'Five hours and a headache later: three winners, three years, one owner. Cole.']] },
    ],
  };

  // Favour loosens: here she sits down for the first time, and her first contraction slips out (docs/story/11-full-plot.md, "How Favour changes")
  const floor: Mission = {
    id: 'sit-down', title: 'SIT DOWN', brief: L('Friday. Even Favour is coming.', 'Friday. Nobody is selling anything.'), pay: 0, outcome: L('You heard Favour laugh', 'You sat down. Nothing fell apart.'),
    steps: [
      { do: 'date', on: '2029-04-13', hour: 17 }, // a Friday
      { do: 'say', after: 4, lines: L<[string, string][]>([
        ['Halima', '(text) Your room at six. I have told Favour it is a meeting.'],
        ['Dare', 'It is not a meeting.'],
        ['Halima', '(text) She must not know that.'],
      ], [
        ['Halima', '(text) Dare\'s room, six o\'clock. It is a meeting.'],
        ['Favour', 'What is on the agenda?'],
        ['Halima', '(text) Rice.'],
      ]) },
      { do: 'title' },
      { do: 'use', at: 'room', text: L('Get back to your room at <b>{place}</b> before the food is finished.', 'Go to Dare\'s room at <b>{place}</b>. Twenty minutes, no more.'), prompt: 'Go in', lines: [
        [null, 'Bright, Halima and Chef are on the floor round one tray. The fan is on. Somebody has made a space.'],
        ['Chef', 'Shoes off. Sit down before it gets cold.'],
        ['Favour', 'I can eat standing. I have orders to count.'],
        ['Bright', 'We know. We have watched you eat standing since 100 level.'],
      ] },
      { do: 'choose', title: 'One Space on the Floor', sub: L('She is still holding her bag', 'Twenty minutes'), options: m ? [
        { label: 'Move up, and say nothing', desc: 'She hates being told.', set: 'favour-sat', lines: [[null, 'You move up. Nobody looks at her. After a long minute she sits down, very straight, like somebody in an interview.'], ['Halima', 'She is SITTING. Nobody move.']] },
        { label: '"Relax, the orders are not going anywhere."', desc: 'Somebody has to say it.', lines: [['Favour', 'That is exactly the problem with orders.'], [null, 'She eats by the door. But she eats, and she stays longer than twenty minutes.']] },
      ] : [
        { label: 'Sit on the floor with them', desc: 'The skirt will survive.', set: 'favour-sat', lines: [[null, 'You sit. The rice is in the middle, and nobody counts who takes what.'], ['Halima', 'She is SITTING. Nobody move.']] },
        { label: 'Eat by the door', desc: 'It is closer to the orders.', lines: [[null, 'You eat by the door. After an hour you notice that you have put your bag down.'], ['Bright', 'The space is still here. Whenever you want it.']] },
      ] },
      { do: 'say', lines: [
        [null, 'Chef tells the one about the lecturer and the goat. Favour laughs before she can stop it. It is much louder than anybody expected.'],
        ['Favour', 'Bright tried to tell me about Jide and the bag, before the contest. I said, "later".'],
        [L('Dare', 'Bright'), L('You were busy.', 'You were busy.')],
        ['Favour', 'I was not busy. I was not listening. They are different things.'],
        [null, 'It is half past nine. The orders are still there. They have not run away.'],
        ['Favour', 'Good night. That was... it\'s good, that. Sitting down.'],
      ] },
    ],
  };

  const oneName: Mission = {
    id: 'one-name', title: 'ONE NAME', brief: 'This time you win.', pay: 8000, outcome: 'Winner: one founder',
    steps: [
      { do: 'date', on: '2029-05-11', hour: 9 },
      { do: 'say', after: 6, lines: [['Favour', m ? 'We are going back to that contest. With a wire nobody can cut.' : 'We are going back to that contest, and nobody touches that bag but us.']] },
      { do: 'title' },
      { do: 'go', at: HALL, text: 'Back to the <b>{place}</b>.' },
      { do: 'say', with: [[L('Favour', 'Dare'), HALL + '#2']], lines: [[null, 'The bag charges a phone, a laptop and a judge\'s tablet. They stand up to clap. You win.']] },
      ...(m ? [
        { do: 'say', lines: [['Judge', 'Congratulations to the founder of this company: Favour Okafor.'], ['Dare', '...The founder?']] },
        { do: 'choose', title: 'One Name', sub: 'She will not look at you', options: [
          { label: '"Why?"', desc: 'Give her room to answer.', set: 'friend-trust', lines: [['Favour', 'Ask me when I can answer.'], ['Dare', 'Okay. I will ask again.']] },
          { label: '"So this is who you are."', desc: 'Say what it looks like.', lines: [['Favour', 'Think what you like.']] },
        ] },
      ] as Step[] : [
        { do: 'talk', who: 'Dr. Cole', at: HALL + '#1', text: 'Dr. Cole wants a word at the <b>{place}</b>.', lines: [
          ['Dr. Cole', 'The form has room for one founder. Midnight is the deadline.'],
          ['Dr. Cole', 'Your name alone. Or your friend\'s little paper goes to the panel tonight.'],
          [null, 'Part of you is frightened for Dare. Part of you has always wanted your own name on something.'],
        ] },
        { do: 'choose', title: 'One Name', sub: '11:52 PM', options: [
          { label: 'Sign, and tell Dare why', desc: 'He will be angry. He will know.', set: 'friend-trust', lines: [['Favour', 'Cole had your paper on the table. I signed. I also wanted to. Both are true.'], ['Dare', '...At least you told me.']] },
          { label: 'Sign, and explain nothing', desc: 'You don\'t explain yourself.', lines: [[null, 'Dare reads the certificate twice, and walks out.']] },
        ] },
      ] as Step[]),
    ],
  };

  // ...and here she lets go of too much at once, and finds out who has been carrying it
  const slide: Mission = {
    id: 'let-it-slide', title: 'LET IT SLIDE', brief: L('Favour has taken a day off. Then another. Then another.', 'You have taken a day off. Then another. Then another.'), pay: 0, outcome: 'The list is for the work',
    steps: [
      { do: 'date', on: '2029-06-11', hour: 9 },
      { do: 'say', after: 5, lines: L<[string | null, string][]>([
        [null, 'Since the contest Favour sleeps until nine. She laughs at everything. She has not asked you for a number in three weeks.'],
        ['Halima', '(text) Beach again on Saturday! Favour is coming. Can you believe it?'],
        ['Femi', '(text) Where is Favour? Nine bags. Paid for in May. Where are they?'],
      ], [
        [null, 'Since the contest you sleep until nine. You let people pay later. You have stopped writing things down. It feels wonderful.'],
        ['Halima', '(text) Beach again on Saturday? You\'re fun now!'],
        ['Favour', 'Why not? The orders will keep. It\'ll be fine.'],
      ]) },
      { do: 'title' },
      { do: 'talk', who: 'Femi', at: CAF, text: 'Femi is waiting at the <b>{place}</b>, and he is not smiling.', lines: L<[string, string][]>([
        ['Femi', 'Nine bags. Paid for in May. My whole debate team is asking me where they are.'],
        ['Dare', 'Favour has it all written down. She writes down what time she eats.'],
        ['Femi', 'I asked her. She said, "It\'ll be fine." Favour said that. I was frightened.'],
      ], [
        ['Femi', 'Nine bags. Paid for in May. My whole debate team is asking me where they are.'],
        ['Favour', 'Nine? I... did not write it down.'],
        ['Femi', 'You did not write it down. YOU.'],
      ]) },
      { do: 'use', at: 'room', text: 'Open the order book in your room at <b>{place}</b>.', prompt: 'Open the order book', hours: 2, lines: [
        [null, 'Three weeks of blank pages. Money has come in, and nobody can say whose. And the bags that did go out?'],
        [null, 'Bright sewed them. At night, alone, from what people told him in the corridor. He has said nothing to anybody.'],
        ...L<[string, string][]>([['Dare', 'She let go of the whole rope at once.']], [['Favour', 'I wanted to put it down for a while. I didn\'t look where it fell.']]),
      ] },
      { do: 'choose', title: 'The Order Book', sub: L('Favour is sitting on the floor with it', 'Three blank weeks'), options: m ? [
        { label: 'Sit down and go through it with her', desc: 'Every name, until it is right.', set: 'came-clean', lines: [['Favour', 'You don\'t have to do this.'], ['Dare', 'You numbered two hundred people for me once.']] },
        { label: '"So the old Favour is back tomorrow?"', desc: 'You miss the list.', lines: [['Favour', 'No. She was tired, and she did not listen. I don\'t want her back.'], ['Favour', 'I just want her handwriting.']] },
      ] : [
        { label: 'Tell everybody, and pay it back from your share', desc: 'Nobody else did this.', set: 'came-clean', lines: [['Favour', 'I let it slide. Nobody else did. Some of you will wait, and I\'ll tell you how long.'], ['Femi', 'Put me last. I can wait. I cannot believe I am saying that.']] },
        { label: 'New rules for everybody, twice as strict', desc: 'Never again.', lines: [['Bright', 'You have made a timetable for breathing.'], ['Favour', '...Cross that one out.']] },
      ] },
      { do: 'say', lines: [
        ['Halima', 'So which one are you now? The one with the list, or the one at the beach?'],
        ['Favour', 'Both. The list is for the work. The beach is for me. I mixed them up.'],
        ['Favour', 'I\'m still finding out how much of each.'],
      ] },
    ],
  };

  const corners: Mission = {
    id: 'three-corners', title: 'THREE CORNERS', brief: 'The results are out. Bright\'s are bad.', pay: 0, outcome: 'Jide says it is a shame. Chef makes jollof.',
    steps: [
      { do: 'date', on: '2029-08-06', hour: 10 },
      { do: 'say', after: 5, lines: [['Jide', '(text) Have you seen Bright\'s result? Such a shame.']] },
      { do: 'title' },
      { do: 'talk', who: 'Bright', at: CAF + '#1', text: 'Find Bright at the <b>{place}</b>.', lines: [
        ['Bright', 'Two semesters below one point. I have failed out.'],
        ['Bright', L('Every night I was sewing your orders. Nobody noticed that I never opened a book.', 'When you were strict I sewed until twelve. When you were not, I sewed until three. Nobody noticed that I never opened a book.')],
        ['Bright', 'Dr. Cole says he can correct it, if I sew for him.'],
      ] },
      { do: 'choose', title: 'Bright', sub: 'He is packing his needles', options: [
        { label: '"I should have seen it. Don\'t go."', desc: 'It is late. Say it anyway.', set: 'bright-trust', lines: [['Bright', 'You see it now.'], [null, 'He still goes. But he takes your number out of his pocket, and puts it back.']] },
        { label: '"Do what you want."', desc: 'You are tired.', lines: [['Bright', 'I will.']] },
      ] },
    ],
  };

  // ------------------------------------------------------------------ 400 level: the drawer
  const drawer: Mission = {
    id: 'the-drawer', title: 'THE DRAWER', brief: 'Take back the paper and the forms.', pay: 0, outcome: 'It was never Bright',
    steps: [
      { do: 'date', on: '2030-04-26', hour: 15 }, // a Friday
      { do: 'card', kicker: 'CHAPTER FOUR', title: 'THE DRAWER', sub: '400 level' },
      { do: 'call', who: L('Favour', 'Dare'), initials: L('FA', 'DA'), after: 8, lines: m
        ? [['Favour', 'Cole is selling the bag as his own invention. I was wrong. Get your keke. We have work.']]
        : [['Dare', 'Have you heard? Cole is selling our bag as his own. ...Come over.']] },
      { do: 'title' },
      { do: 'use', at: 'room', text: 'Plan it in Dare\'s room at <b>{place}</b>.', prompt: 'Make the plan', lines: [
        ['Favour', 'His office is empty on Friday night. The paper, the forms, out. Ten minutes.'],
        ['Dare', 'Ten minutes. Nobody else hears about this.'],
        ['Chef', '(stirring) Are you finished?'],
      ] },
      { do: 'say', lines: [['Dare', 'No timetable?'], ['Favour', 'One line. "Get out alive." See? I\'m learning.']] },
      { do: 'say', if: 'said-report', lines: [['Dare', 'You told me to report him in 100 level. I should have listened.']] },
      { do: 'until', hour: 21, text: 'Wait for Friday night.' },
      { do: 'go', at: ADMIN, text: 'Go to Cole\'s office, at the <b>{place}</b>.' },
      { do: 'say', with: [['Dr. Cole', ADMIN + '#1']], lines: [
        [null, 'The lights are on. He is waiting inside, drinking tea.'],
        ['Dr. Cole', 'Friday, ten minutes. You\'re early. Sit down.'],
        [YOU, L('Bright is the only one who works for him. It was Bright.', 'Only Bright works for him. It has to be Bright.')],
      ] },
      { do: 'choose', with: [['Bright', ADMIN + '#2']], title: 'Bright', sub: 'He is at the door, holding leather', options: [
        { label: 'Say what you think of him', desc: 'It cannot be taken back.', lines: [[YOU, 'You sold us. For a result.'], ['Bright', '...So that is how you see me.']] },
        { label: 'Say nothing until you know', desc: 'Hold your mouth.', set: 'bright-trust', lines: [['Bright', 'Ask who else was in that room.']] },
      ] },
      { do: 'talk', who: 'Chidi', at: ENG, text: 'Chidi says he has something. Go to the <b>{place}</b>.', lines: [
        ['Chidi', 'I recorded this weeks ago. I did not know what it meant. Look.'],
        [null, 'Chef, coming out of Cole\'s office, counting money.'],
      ] },
      { do: 'talk', who: 'Chef', at: 'room#1', text: 'Find <b>Chef</b> outside <b>{place}</b>.', lines: [
        ['Chef', 'Did you think love was cooking that stew? Who did you think was buying the meat?'],
        [YOU, L('Since when?', 'How long?')],
        ['Chef', 'Since that night. I had three carryovers. Three. He cleared them all.'],
      ] },
    ],
  };

  const stitch: Mission = {
    id: 'the-stitch', title: 'THE STITCH', brief: 'Bright was true. He left proof.', pay: 0, outcome: 'You can prove who made it',
    steps: [
      { do: 'date', on: '2030-04-29', hour: 9 },
      { do: 'talk', who: 'Bright', at: CAF + '#1', text: 'Go and find Bright at the <b>{place}</b>.', lines: [
        ['Bright', 'I went over to his side to see what he had. Every bag I sewed for him has the stitch.'],
        ['Bright', 'Even the one he calls the "first prototype". My hand is inside it.'],
        [YOU, L('Bright... I don\'t deserve you.', 'I was frightened, and I went straight back to being sure. I\'m sorry. I\'m bad at this, but I\'m not in a hurry.')],
      ] },
      { do: 'title' },
      { do: 'use', at: ADMIN, with: [['Dr. Cole', ADMIN + '#1']], text: 'Cole is showing the prototype at the <b>{place}</b>. Photograph the lining.', prompt: 'Photograph the stitch', lines: [[null, 'One small crooked stitch. The same as the bag in Favour\'s room.']] },
      { do: 'say', if: 'ally-chidi', lines: [['Chidi', 'I rebuilt the one that died on stage. It works better than before. Take it.']] },
      { do: 'say', if: 'ally-halima', lines: [['Halima', 'The story is written. You say the word and it is on every phone on this campus.']] },
      { do: 'say', if: 'ally-tega', lines: [['Tega', 'I drew that logo two years before his "company" existed. It is dated.']] },
      { do: 'say', if: 'ally-captain', lines: [['Captain', 'Jide\'s boys came for your stall. They met my whole defence.']] },
      { do: 'say', unless: 'ally-captain', lines: [[null, 'At night Jide\'s boys turn your stall over. Nobody was watching it.']] },
      { do: 'say', if: 'ally-aisha', lines: [['Aisha', 'Your stock is behind the fish farm. Nobody searches behind fish.']] },
      { do: 'say', if: 'jide-out', with: [['Jide', ADMIN + '#2']], lines: [['Jide', 'I will talk. He has used me long enough. I will talk.']] },
    ],
  };

  const chef: Option[] = [
    { label: 'Eat one last plate with him', desc: 'He did it. He also cooked for you.', set: 'chef-plate', lines: [['Chef', 'It needs salt.', 3600, 'chef-plate'], [YOU, L('It doesn\'t need anything.', 'It is fine. Eat.'), 4200]] },
    { label: 'Let him sit alone', desc: 'Some things are finished.', lines: [[null, 'He stirs the pot long after the food is ready.', 6000, 'chef-alone']] },
  ];
  const last: Mission = {
    id: 'convocation', title: 'CONVOCATION', brief: 'Four years. One last choice.', pay: 10000, outcome: 'The story is told', queue: { at: ADMIN, after: 'new-session' },
    steps: [
      { do: 'date', on: '2031-01-30', hour: 8 }, // the week the school keeps for it
      { do: 'say', after: 6, lines: [['Mr. Lucas', '(text) The panel sits before convocation. After today I cannot help you. Choose.']] },
      { do: 'title' },
      { do: 'go', at: HALL, text: 'Go to the <b>{place}</b>.' },
      // ---- inside the hall: every line names its shot (core/Convocation.ts)
      { do: 'set', scene: 'convocation' },
      { do: 'say', cue: 'wide', lines: [
        [null, 'Convocation. Every seat is taken, and somebody\'s mother is already crying.', 6500, 'wide'],
        [YOU, L('Four years. And the first thing this school gave me was a queue.', 'Four years. It began with a queue, and I\'d numbered it by nine o\'clock.'), 5000, 'aisle'],
        ['Dr. Cole', 'Look at you. Didn\'t I say I would help you? Sit. Enjoy your day.', 5600, 'cole'],
        [null, 'On the stage Mr. Lucas opens a file. He is not looking at Dr. Cole. He is looking at you.', 5800, 'panel'],
      ] },
      { do: 'choose', cue: 'choice', title: 'What Do You Do?', sub: 'Dr. Cole is smiling in the front row', options: [
        { label: 'Take the deal', desc: 'His money, and your paper back.', set: 'end-deal', lines: [['Dr. Cole', 'Sensible. I always liked you.', 5000, 'deal-hand']] },
        { label: 'Put him on the big screen', desc: 'Everyone sees him. Everything comes out with him.', set: 'end-revenge', lines: [[null, 'One cable. One click.', 3800, 'rev-laptop'], [null, 'The hall goes quiet. Then every phone comes up at once.', 5200, 'rev-screen'], ['Dr. Cole', 'Switch that off. SWITCH IT OFF.', 4200, 'rev-cole']] },
        { label: 'Go to the panel together', desc: 'Say all of it, including your own part.', set: 'end-together', needs: ['lucas-trust', 'ally-muna', 'bright-trust', 'friend-trust'], locked: 'Mr. Lucas, Muna, Bright and your partner must all trust you.', lines: [['Mr. Lucas', 'Sit. Start from the photocopier.', 4600, 'tog-lucas']] },
      ] },
      { do: 'say', if: 'end-deal', lines: [
        [null, 'You graduate rich. Your name is on the programme, and his is on your bag.', 6500, 'deal-name'],
        [null, 'Next session, Jide is buying a fresher lunch.', 6000, 'deal-jide'],
      ] },
      { do: 'say', if: 'end-revenge', lines: [
        [null, 'Dr. Cole falls in front of the whole school.', 5600, 'rev-fall'],
        [null, 'Then Dare\'s signed paper comes up on the same screen.', 5600, 'rev-paper'],
        ['Dare', 'It hurts. And it still feels good.', 4600, 'rev-dare'],
        [null, 'Dare does not graduate.', 6400, 'rev-out'],
      ] },
      { do: 'say', if: 'end-together', lines: [
        ['Dare', 'I signed a paper I should have fought.', 4600, 'tog-dare'],
        ['Favour', 'I put one name where there were three.', 4600, 'tog-favour'],
        ['Muna', 'He told me to come alone too.', 4400, 'tog-muna'],
        [null, 'Another girl stands. Then another. Then another.', 5800, 'tog-girls'],
        [null, 'Each of you pays something. Dr. Cole loses everything.', 5400, 'tog-cole'],
        [null, 'Your three names are read together.', 7000, 'tog-names'],
      ] },
      { do: 'say', if: ['end-together', 'ally-femi'], lines: [['Femi', 'I taught you to stop when you finish. You stopped. Well done.', 5400, 'femi']] },
      // whichever way it went, Chef is still there when the hall is empty
      { do: 'say', cue: 'chef', lines: [[null, 'By evening the hall is empty. Almost.', 6500, 'chef']] },
      { do: 'choose', cue: 'chef-choice', title: 'Chef', sub: 'One pot, two spoons', options: chef },
      { do: 'set', scene: null, at: ADMIN, on: '2031-10-20', hour: 9, set: 'new-session' },
      { do: 'say', after: 2, with: [['Fresher', ADMIN + '#1']], lines: [
        [null, 'A new session. Hundreds in the queue. The photocopier dies.'],
        [null, 'A small fresher borrows a needle from the person behind.'],
        ['Fresher', 'Take it. I have two.'],
      ] },
      { do: 'card', kicker: 'THE END', title: 'CTA', sub: 'Every person in this story is invented.' },
    ],
  };

  return [clearance, lodge, bag, note, favours, library, stage, owe, forms, floor, oneName, slide, corners, drawer, stitch, last];
}

/** The level a lead is in, from the missions behind them. */
export const levelOf = (done: string[]) => (done.includes('three-corners') ? 400 : done.includes('seven-hundred-seats') ? 300 : done.includes('the-note') ? 200 : 100);
