import type { Lead } from './Academics';
import type { Mission, Step } from './Story';

/**
 * Act 1, "Jambite": 100 level, first semester. Six missions; the fourth is each lead's own trade.
 * Everyone here is fictional. Each mission has a comic beat, a consequence, and a way through without a fight.
 */
const TUNDE = { who: 'Tunde (Course Rep)', initials: 'TR' };
const BURSARY = 'BURSARY & ADMIN', LIBRARY = 'library', ENV = 'COLLEGE OF ENVIRONMENTAL DESIGN & TECH', LT = 'LECTURE THEATRE';

/** Who appears on campus for the story: body, height, shirt colour (null: as the model comes). */
export const CAST: Record<string, { model: string; height: number; shirt: number | null }> = {
  Porter: { model: 'man_Worker', height: 1.72, shirt: 0x5d6b3a },
  'Iya Basira': { model: 'woman_Worker', height: 1.63, shirt: 0xc8553d },
  'Baba Okada': { model: 'man_Farmer', height: 1.74, shirt: 0x8a5a2b },
  'Bursary clerk': { model: 'woman_Formal', height: 1.66, shirt: 0x6b4a78 },
  'The Plug': { model: 'man_Casual', height: 1.75, shirt: 0xd9a420 },
  'Chief Ojo': { model: 'man_Swat', height: 1.82, shirt: 0x24324a },
  'Student with a chicken': { model: 'man_Casual2', height: 1.7, shirt: 0x2f7fb0 },
  'Dr. Fashola': { model: 'man_Suit', height: 1.77, shirt: null },
  'Final year student': { model: 'woman_Casual', height: 1.67, shirt: 0x2a9d8f },
};

export function act1(lead: Lead): Mission[] {
  const m = lead === 'male', L = <T>(tobi: T, amaka: T) => (m ? tobi : amaka);
  const YOU = L('Tobi', 'Amaka'), ROOM = L('B12', 'F07');

  const campusLife: Mission = {
    id: 'campus-life', title: 'CAMPUS LIFE', brief: 'Get registered, then get fed.', pay: 2000, outcome: 'You exist, on paper',
    steps: [
      { do: 'call', ...TUNDE, after: 14, lines: [
        [TUNDE.who, 'Jambite! Na Tunde, your course rep. You don land for school abi?'],
        [YOU, L('I dey gate now. Wetin dey happen?', 'I am at the gate. What is it?')],
        [TUNDE.who, 'Orientation list dey for Library notice board. If your name no dey there, you no be student o.'],
        [TUNDE.who, 'Go check am sharp sharp, then go chop. Campus life no easy on empty belle.'],
      ] },
      { do: 'title' },
      { do: 'go', at: LIBRARY, text: 'Go to the <b>{place}</b>.' },
      { do: 'say', lines: [
        [null, `You find your name on the orientation list: <b>${L('MEE 100L · Group B', 'CSC 100L · Group A')}</b>.`],
        [null, 'Somebody has written "SEE BURSARY" beside it, and beside two hundred other names.'],
        ['Librarian', 'No noise for here. Next person!'],
      ] },
      { do: 'eat', text: 'Buy food at the <b>{place}</b>.' },
    ],
    end: [[TUNDE.who, '(text) You don chop? Good. Class na 8am sharp. But first, hostel list don drop. Run.']],
  };

  const squatter: Mission = {
    id: 'squatter', title: 'SQUATTER', brief: 'Four bunks, eleven students, one bucket.', pay: 0, outcome: `Room ${ROOM} is yours. Sort of.`,
    steps: [
      { do: 'say', after: 6, lines: [[YOU, L('Make I go collect my bed before somebody grandmother lie down for am.', 'I paid for a bed. Let us go and see if the bed knows.')]] },
      { do: 'title' },
      { do: 'talk', who: 'Porter', at: 'room', text: 'Find your bed: talk to the porter at the <b>{place}</b>.', lines: [
        ['Porter', 'Name?'],
        [YOU, L('Tobi Adeyemi. Mechanical.', 'Amaka Okafor. Computer Science. I have the receipt, and two photocopies.')],
        ['Porter', `${L('Adeyemi… Adeyemi…', 'Okafor… Okafor…')} E no dey. This bed na for one Mr. Vacant.`],
        [YOU, L('Oga, Vacant no be person. E mean say nobody dey there!', '"Vacant" is not a name, sir. It means the bed is empty.')],
        ['Porter', 'You wan teach me my list? Mr. Vacant don pay. You, portal say no record.'],
      ] },
      { do: 'choose', title: 'The Porter', sub: 'How will you get in?', set: 'housed', options: [
        { label: 'Settle him', cost: 1500, set: 'settledPorter', desc: 'Fast and quiet. He will remember that you pay.', lines: [
          ['Porter', 'Ah! My eye don clear. See your name here, under the oil stain.'],
        ] },
        { label: L('Fix his generator', 'Fix his phone'), hours: 1, set: 'helpedPorter', desc: L('Costs nothing but an hour and one clean shirt.', 'Costs nothing but an hour and your belief in people.'), lines: [
          [YOU, L('The plug just dirty. Clean am, small petrol… oya, pull am.', 'Your storage is full. You have nine thousand "good morning" pictures.')],
          ['Porter', L('E start! E START! Three weeks I dey kick this thing!', 'Those are from my sisters! …Delete the ones with candles.')],
          ['Porter', 'Oya enter. If anybody ask, you be Mr. Vacant.'],
        ] },
      ] },
      { do: 'enter', text: `Go in and find <b>Room ${ROOM}</b>: press <kbd>E</kbd> at the <b>{place}</b>.` },
      { do: 'say', lines: [['Roommate', L('Welcome, Mr. Vacant! You dey share that bunk with my rice cooker.', 'You are Mr. Vacant? Nice. Top bunk. Do not touch the hot plate, it does not exist.')]] },
      { do: 'until', hour: 6.5, text: 'Sleep till morning in your room at the <b>{place}</b>. Your first class is at <b>8:00</b>.' },
    ],
  };

  const eight: Mission = {
    id: 'eight-sharp', title: '8 O\'CLOCK SHARP', brief: 'Lateness locks the door.', pay: 1000, outcome: 'Your name is in the register',
    steps: [
      { do: 'say', after: 2, set: 'student', lines: [
        [TUNDE.who, '(text) Timetable don drop! Press <b>J</b> to see am. That lecturer dey lock door by 8:30. E no dey joke.'],
      ] },
      { do: 'title' },
      { do: 'lectures', count: 1 },
      { do: 'say', lines: [
        [TUNDE.who, 'Before una go! Handout na ₦1,000. No handout, no mark. I just dey deliver message o.'],
        [YOU, L('One thousand? E get gold inside?', 'It is six pages. I can print it for sixty naira.')],
      ] },
      { do: 'choose', title: 'The Handout', sub: 'Compulsory. Allegedly.', options: [
        { label: 'Buy it', cost: 1000, set: 'handout', desc: 'Complete notes for your main course, and the lecturer likes you.', lines: [[TUNDE.who, 'Correct student! Page four dey upside down, just turn your head.']] },
        { label: L('Copy Tunde\'s own', 'Copy it by hand'), hours: 2, set: 'handout', desc: 'Free. It will cost you two hours and one biro.', lines: [[YOU, L('My hand don turn akara. But I get am.', 'Two spelling mistakes and one wrong formula. I have corrected both. All three.')]] },
        { label: 'Refuse', desc: 'Keep your money and your pride. Learn it in class instead.', lines: [[TUNDE.who, 'Ehn! Rebel for 100 level. I no see you. I never see you.']] },
      ] },
      { do: 'say', lines: [[TUNDE.who, 'Anyway. Three attendance before exam, or you no go enter hall. I don talk my own.']] },
    ],
  };

  const keke: Mission = {
    id: 'keke-napep', title: 'KEKE NUMBER 7', brief: 'Three passengers, one keke, no brakes to speak of.', pay: 3500, outcome: 'Baba Okada knows your name',
    steps: [
      { do: 'call', who: 'Baba Okada', initials: 'BO', after: 14, lines: [
        ['Baba Okada', 'Na you be the engineer pikin wey dey repair generator?'],
        [YOU, 'Who give you my number, sir?'],
        ['Baba Okada', 'Everybody get everybody number. My rider get malaria. Come gate. Fifty-fifty.'],
      ] },
      { do: 'title' },
      { do: 'talk', who: 'Baba Okada', at: 'gate', text: 'Meet <b>Baba Okada</b> at the okada park by the <b>{place}</b>.', lines: [
        ['Baba Okada', 'Keke number 7. Three people dey wait. Quick quick, dem go dash you something.'],
        ['Baba Okada', 'The brake dey work, but you must believe am.'],
        [YOU, 'My mama talk say make I no follow okada people.'],
        ['Baba Okada', 'This one na keke. Greet your mama.'],
      ] },
      { do: 'drive', ride: 'keke', at: 'keke', text: 'Get into a <b>keke</b> by the gate (<kbd>F</kbd>).' },
      { do: 'drop', who: 'Student with a chicken', name: 'the student with a chicken', from: 'gate', to: LIBRARY, tip: 700,
        chat: [['Student with a chicken', 'Abeg drive softly. She never enter keke before.'], [YOU, 'Bros. Why you dey carry fowl go library?'], ['Student with a chicken', 'Na for practical. Agric. Her name na Patience.']],
        good: ['Student with a chicken', 'See speed! Patience even lay egg. Take, extra ₦700.'], late: ['Student with a chicken', 'Practical don finish. Now she be just… lunch.'] },
      { do: 'drop', who: 'Dr. Fashola', name: 'Dr. Fashola', from: LIBRARY, to: ENV, tip: 700,
        chat: [['Dr. Fashola', 'Slow down! I have a wife!'], ['Dr. Fashola', '…Why are we slow? I have a class!'], [YOU, 'Sir, which one make I do?'], ['Dr. Fashola', 'Both. This is university.']],
        good: ['Dr. Fashola', 'Prompt. You are in my MTH 101? Then I never saw you driving this.'], late: ['Dr. Fashola', 'I am late. A lecturer is never late. So you are late.'] },
      { do: 'drop', who: 'The Plug', name: 'the man in yellow', from: ENV, to: BURSARY, tip: 700,
        chat: [['The Plug', '(on phone) Two hundred names, I tell you. No, no. The portal no go talk anything.'], ['The Plug', '(on phone) Same place. Side window. As usual.'], ['The Plug', 'Small man, face your road. You no hear anything.']],
        good: ['The Plug', 'Sharp driver. Take. If your fees ever get "small issue", ask for me.'], late: ['The Plug', 'You dey drive like Bursary queue. No tip.'] },
      { do: 'talk', who: 'Baba Okada', at: 'gate', text: 'Go back to <b>Baba Okada</b> at the <b>{place}</b>.', lines: [
        ['Baba Okada', 'You bring am back complete! The last boy bring only the steering.'],
        [YOU, 'Baba, that man in yellow. Who be that?'],
        ['Baba Okada', 'The Plug. He dey "help" people with fees. Him money dey smell of other people money.'],
      ] },
    ],
  };

  const print: Mission = {
    id: 'print-and-bind', title: 'PRINT AND BIND', brief: 'Ten naira a page. Staples are extra.', pay: 3500, outcome: 'Amaka Prints: open for business',
    steps: [
      { do: 'call', who: 'Iya Basira', initials: 'IB', after: 14, lines: [
        ['Iya Basira', 'My daughter, na you get printer for that hostel?'],
        [YOU, 'Who gave you my number, ma?'],
        ['Iya Basira', 'You wrote it on my wall. Come cafeteria. I want menu. Fine one, with colour.'],
      ] },
      { do: 'title' },
      { do: 'talk', who: 'Iya Basira', at: 'cafeteria', text: 'Meet <b>Iya Basira</b> at the <b>{place}</b>.', lines: [
        ['Iya Basira', 'Write "Rice". Write "Beans". Write "Rice and Beans, special".'],
        [YOU, 'What makes it special, ma?'],
        ['Iya Basira', 'The price. And two other people drop work for you here. One of them no gree sit down.'],
      ] },
      { do: 'use', at: 'room', text: 'Print the three jobs in your room at the <b>{place}</b>.', prompt: 'Print the three jobs', lines: [
        [null, 'The printer warms up, clears its throat… and the light goes.'],
        ['Roommate', 'UP NEPA! …Oh. It is "down" today.'],
      ] },
      { do: 'choose', title: 'No Light', sub: 'Three jobs, half a page printed', options: [
        { label: 'Buy fuel for the generator', cost: 800, desc: 'Light in five minutes. The whole floor will charge their phones on you.', lines: [['Roommate', 'Amaka light! Everybody bring your charger!']] },
        { label: 'Wait for the light', hours: 2, desc: 'Free. Two hours of hot room and gist.', lines: [['Roommate', 'And that is why she blocked him. Ah, light! You see? Patience.']] },
      ] },
      { do: 'hand', who: 'Iya Basira', name: 'Iya Basira', at: 'cafeteria', item: 'menus', tip: 700,
        good: [['Iya Basira', 'E fine! But who tell you to write "small meat"? Remove "small". Let them find out.']], late: [['Iya Basira', 'Lunch don finish! I will use it for supper. You will use it for discount.']] },
      { do: 'hand', who: 'Final year student', name: 'the final year student', at: LIBRARY, item: 'project', tip: 700,
        good: [['Final year student', 'You are a life saver. Submission is in ten minutes.'], [YOU, 'You left "Certainly! Here is your project" on page one.'], ['Final year student', '…Print page one again. Please. I will pay double.']],
        late: [['Final year student', 'Submission has closed. I will tell him the printer was sick.'], [YOU, 'You also left "Certainly! Here is your project" on page one.']] },
      { do: 'hand', who: 'The Plug', name: 'the man in yellow', at: BURSARY, item: 'sealed job', tip: 700,
        good: [['The Plug', 'Two hundred blank receipts. Sharp girl. You no read am, abi?'], [YOU, 'I only count pages.'], ['The Plug', 'Good. If your own fees ever get "small issue", ask for me.']],
        late: [['The Plug', 'I say two hundred blank receipts, now now, not next semester.'], [YOU, 'Blank receipts. For what?'], ['The Plug', 'For blank people.']] },
      { do: 'say', lines: [[YOU, 'Who needs two hundred blank Bursary receipts? The Bursary has its own.']] },
    ],
  };

  const inside: Step[] = [
    { do: 'use', at: LT, text: 'He dropped something. Look at it before the wind does.', prompt: 'Photograph the paper', lines: [
      [null, 'A list. Two hundred matric numbers. Beside most of them: NO RECORD. Beside forty: SHOW, and ₦5,000.'],
      [null, `Your own number is there: <b>NO RECORD</b>. At the bottom, in neat office handwriting: "ext. 114".`],
      [YOU, L('So the money no loss. Somebody dey hold am.', 'So the money is not missing. It is being kept.')],
    ] },
  ];
  const noRecord: Mission = {
    id: 'no-record', title: 'NO RECORD', brief: 'Portal no dey lie. People dey.', pay: 0, outcome: 'You can write the exam',
    steps: [
      { do: 'call', ...TUNDE, after: 16, lines: [
        [TUNDE.who, 'Bad news. Exam list don drop. Your name no dey. "Fees: no record".'],
        [YOU, L('Which record? I get receipt!', 'I have the receipt, two photocopies and a scan.')],
        [TUNDE.who, 'Carry am go Bursary. And carry food. The queue get grandchildren.'],
      ] },
      { do: 'title' },
      { do: 'hours', from: 8, to: 17, text: 'The Bursary opens at <b>8:00</b>. Sleep, or find something to do.' },
      { do: 'talk', who: 'Bursary clerk', at: BURSARY, text: 'Ask about your fees at the <b>{place}</b>.', lines: [
        ['Bursary clerk', 'Come back tomorrow.'],
        [YOU, L('I never talk anything, ma.', 'I have not said anything yet.')],
        ['Bursary clerk', 'Then come back the day after. Only Mr. Bello can open that file, and Mr. Bello is not on seat.'],
        [YOU, L('When e go come back?', 'When will he be back?')],
        ['Bursary clerk', 'He just stepped out. On Tuesday.'],
      ] },
      { do: 'call', who: 'Unknown number', initials: '??', after: 3, lines: [
        ['The Plug', 'I hear say portal dey do you strong thing. Five thousand, and your payment go show.'],
        [YOU, L('How you take know? I just comot there now now!', 'I left that window one minute ago. Who told you?')],
        ['The Plug', 'My guy dey inside. Think am.'],
        [null, 'You look up. Yellow shirt, phone at his ear, walking away from the side window.'],
      ] },
      { do: 'tail', who: 'The Plug', from: BURSARY, to: LT, text: 'Follow <b>the Plug</b>. Don\'t let him see you.',
        caught: [['The Plug', 'Ah ah! My customer! You dey follow me? You want autograph?'], ['The Plug', 'Go house. Think about my five thousand.']],
        giveUp: [[TUNDE.who, '(text) That your Plug? I just see am for back of Lecture Theatre dey drop paper anyhow.']] },
      ...inside,
      { do: 'talk', who: 'Chief Ojo', at: BURSARY, text: 'Security don see you. Explain yourself to <b>Chief Ojo</b> outside <b>{place}</b>.', lines: [
        ['Chief Ojo', 'You. Snapping pictures behind the Lecture Theatre. Explain.'],
        [YOU, L('Sir, na… assignment.', 'Sir, I can explain it with documents.')],
        ['Chief Ojo', 'I have been here nineteen years. Everybody has an assignment.'],
      ] },
      { do: 'choose', title: 'Chief Ojo', sub: 'What do you tell him?', options: [
        { label: 'Show him the picture', set: 'toldOjo', desc: 'He is strict. He may also be honest. There is one way to know.', lines: [
          ['Chief Ojo', '…Forty of them. Send me that picture. Then delete it from your WhatsApp status.'],
          ['Chief Ojo', 'I cannot clear your fees. But I decide who enters that exam hall. Your name is on my list now.'],
        ] },
        { label: 'Say nothing, pay the Plug', cost: 5000, set: 'paidPlug', desc: 'Your fees "show" today. So does your name, on his list.', lines: [
          [YOU, L('Nothing sir. I just like that wall.', 'Architecture, sir. I admire walls.')],
          ['The Plug', '(text) Payment show ✅ Pleasure doing business. I go remember you.'],
        ] },
      ] },
      { do: 'say', lines: [[TUNDE.who, '(text) Your name don enter exam list! How you take do am? Forget it. Don\'t tell me.']] },
    ],
  };

  const exam: Mission = {
    id: 'first-semester', title: 'FIRST SEMESTER', brief: 'Everything they taught you. And a few things they did not.', pay: 5000, outcome: 'Act One complete',
    steps: [
      { do: 'say', after: 6, lines: [[TUNDE.who, '(text) Exam na CBT o. You need three attendance to enter hall. And read your notes: press <b>J</b>.']] },
      { do: 'title' },
      { do: 'lectures', count: 3 },
      { do: 'exam',
        fail: [[TUNDE.who, 'You see your score? Even the invigilator pity you. Resit na tomorrow. Read, abeg!']],
        caught: [['Invigilator', 'Pack your things. Your neighbour\'s answers were wrong too, by the way.'], [TUNDE.who, 'Malpractice for 100 level! I beg them. You fit resit tomorrow. Face your own screen.']] },
      { do: 'say', set: 'act1', lines: [
        [TUNDE.who, 'Result don drop! You no fail! Come, make we take picture with the board.'],
        ['Unknown number', L('You sabi drive, you sabi waka, and you no dey talk. I like that. — Chairman', 'You print, you count, and you ask the right questions. I like that. — Chairman')],
        [YOU, L('Who be Chairman?', 'Chairman of what?')],
        ['Unknown number', 'See you next semester.'],
      ] },
    ],
  };

  return [campusLife, squatter, eight, L(keke, print), noRecord, exam];
}
