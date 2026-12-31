import { longDate } from '../core/Calendar';
import { clockText, DAYS, EARLY, GRACE, LENGTH, NEEDED, weekday, type Academics, type Results } from '../gameplay/Academics';
import type { Exam } from '../gameplay/Exam';
import { title } from '../core/names';

/** Everything the school puts on screen: the handbook (J), notes and questions in class, the exam portal, the result slip. */
export class SchoolUI {
  private el: Record<'book' | 'notes' | 'ask' | 'cbt' | 'slip', HTMLElement>;
  /** 0 closed, 1 timetable and results, 2 notes */
  page = 0;

  constructor(root: HTMLElement) {
    const add = (id: string) => { const d = document.createElement('div'); d.id = id; root.append(d); return d; };
    this.el = { book: add('handbook'), notes: add('cnotes'), ask: add('ask'), cbt: add('cbt'), slip: add('slip') };
  }

  // ---------------------------------------------------------------- handbook
  book(page: number, s?: { school: Academics; day: number; hour: number; name: string; dept: string }) {
    this.page = page; this.el.book.classList.toggle('on', page > 0);
    if (!page || !s) return;
    const { school: a, day, hour } = s, today = weekday(day), hours = [...new Set(a.slots.map((x) => x.hour))].sort((x, y) => x - y);
    const next = a.since === null ? null : a.next(day, hour);
    const cell = (d: number, h: number) => {
      const x = a.slots.find((q) => q.day === d && q.hour === h); if (!x) return '<td></td>';
      const is = next && next.slot === x, past = d === today && hour >= h + GRACE;
      return `<td class="${is ? 'next' : past ? 'past' : ''}"><b>${x.code}</b>${HALLS[x.at] ?? title(x.at)}</td>`;
    };
    const held = a.held(day, hour);
    this.el.book.innerHTML = `<div class="hb"><header><span>Handbook</span><i>${s.name} · ${s.dept}</i><em><kbd>J</kbd> ${page === 1 ? 'your notes' : 'close'}</em></header>
      ${page === 1 ? `<div class="hb-cols"><section><h4>Timetable · ${longDate(day)}, ${clockText(hour)}</h4>
        <table><tr><th></th>${[1, 2, 3, 4, 5].map((d) => `<th class="${d === today ? 'now' : ''}">${DAYS[d].slice(0, 3)}</th>`).join('')}</tr>${hours.map((h) => `<tr><th>${h}:00</th>${[1, 2, 3, 4, 5].map((d) => cell(d, h)).join('')}</tr>`).join('')}</table>
        <p>${next ? `Next: <b>${next.slot.code}</b>, ${next.day === day ? 'today' : DAYS[weekday(next.day)]} at ${next.slot.hour}:00, ${title(next.slot.at)}.` : 'Classes start on Monday.'} Doors open ${EARLY * 60} minutes early and lock ${GRACE * 60} minutes in. A class takes ${LENGTH} hour.</p>
        </section><section class="hb-side"><h4>Attendance</h4><p>${a.total} ${a.total === 1 ? 'class' : 'classes'} attended. ${a.total >= NEEDED ? 'Enough to write the exam.' : `You need ${NEEDED} to write the exam.`}</p>
        <table class="att"><tr><th>Course</th><th>Units</th><th>Classes</th><th>CA</th><th>Notes</th></tr>${a.courses.map((c) => `<tr><td><b>${c.code}</b> ${c.title}</td><td>${c.units}</td><td>${a.attended[c.code] ?? 0}</td><td>${a.ca(c.code)}/30</td><td>${(a.notes[c.code] ?? []).length}/${c.facts.length}</td></tr>`).join('')}</table>
        ${held > a.total && !a.results ? `<p>You have missed ${held - a.total} of ${held} classes so far.</p>` : ''}${a.results ? `<h4>First semester result</h4>${slip(a.results)}` : ''}</section></div>` : `<div class="hb-notes">${a.courses.map((c) => { const n = a.notes[c.code] ?? []; return n.length ? `<section><h4>${c.code}: ${c.title}</h4><ul>${n.map((i) => `<li>${c.facts[i].teach}</li>`).join('')}</ul></section>` : ''; }).join('') || '<p>Nothing yet. Notes come from sitting in class, or from the handout. In the exam they cross out wrong answers for you.</p>'}</div>`}</div>`;
  }

  // ---------------------------------------------------------------- class
  notes(head: string | null, items: string[] = []) {
    this.el.notes.classList.toggle('on', !!head);
    if (head) this.el.notes.innerHTML = `<h4>${head}</h4>${items.map((t) => `<p>${t}</p>`).join('')}`;
  }
  ask(q: { from: string; q: string; options: string[]; left: number; picked?: number; right?: number } | null) {
    this.el.ask.classList.toggle('on', !!q); if (!q) return;
    const html = `<h4>${q.from} is pointing at you</h4><b>${q.q}</b>${options(q.options, (i) => (q.picked === undefined ? '' : i === q.right ? 'right' : i === q.picked ? 'wrong' : ''))}<u style="width:${Math.round(q.left * 100)}%"></u>`;
    if (this.el.ask.innerHTML !== html) this.el.ask.innerHTML = html;
  }

  // ---------------------------------------------------------------- exam
  exam(e: Exam | null, s?: { matric: string; intro: boolean; note: string }) {
    this.el.cbt.classList.toggle('on', !!e); if (!e || !s) { this.key = ''; return; }
    const q = e.question, key = `${e.i}|${s.intro}|${e.gaze}|${e.warnings}|${e.seen}|${s.note}`;
    if (key !== this.key) {
      this.key = key; const n = e.paper.length;
      const eye = { away: ['Not looking', 'Peek now'], turning: ['Turning round', 'Face your screen'], looking: ['Watching you', 'Do not peek'] }[e.gaze];
      this.el.cbt.innerHTML = `<header><b>LASUSTECH CBT</b><span>${s.matric}</span><time></time></header>` + (s.intro
        ? `<div class="cbt-in"><h3>First Semester Examination</h3><p>${n} questions, ${PER(e)} from each course. ${Math.round(e.time)} seconds for everything.</p><p>Press <kbd>1</kbd> to <kbd>4</kbd> to answer. An answer cannot be changed.</p><p>Your notes cross out wrong options. Hold <kbd>Q</kbd> to look at your neighbour's screen, but only while the invigilator looks away. Two warnings and every paper is cancelled.</p><p class="go"><kbd>E</kbd> Start</p></div>`
        : `<div class="cbt-in"><h5>Question ${e.i + 1} of ${n} · ${q.code}</h5><h3>${q.q}</h3>${options(q.options, (i) => (q.out.includes(i) ? 'out' : '') + (e.seen === i ? ' seen' : ''))}
          <div class="dots">${e.paper.map((_, i) => `<i class="${i < e.i ? 'done' : i === e.i ? 'cur' : ''}"></i>`).join('')}</div></div>`)
        + (s.intro ? '' : `<footer class="${e.gaze}"><b>Invigilator: ${eye[0]}</b><span>${s.note || (e.seen !== null ? 'Your neighbour chose the marked one. They may be wrong.' : `<kbd>Q</kbd> ${eye[1]}`)}</span><u></u>${e.warnings ? '<em>1 warning</em>' : ''}</footer>`);
    }
    const t = this.el.cbt.querySelector('time')!; t.textContent = `${Math.floor(e.time / 60)}:${String(Math.floor(e.time % 60)).padStart(2, '0')}`; t.classList.toggle('low', e.time < 25);
    const bar = this.el.cbt.querySelector('footer u') as HTMLElement | null; if (bar) bar.style.width = `${(e.seen !== null ? 0 : e.peek) * 100}%`;
  }
  private key = '';

  slip(r: Results | null, s?: { name: string; caught: boolean; passed: boolean }) {
    this.el.slip.classList.toggle('on', !!r); if (!r || !s) return;
    this.el.slip.innerHTML = `<div class="slip"><header><b>Statement of Result</b><span>${s.name} · 100 level, first semester</span></header>${slip(r)}
      <p>${s.caught ? 'All papers cancelled: examination malpractice.' : s.passed ? r.gpa >= 4.5 ? 'First class standing. Your mother will frame this.' : r.gpa >= 3.5 ? 'Second class upper. Solid.' : r.gpa >= 2.4 ? 'Second class lower. You are doing well, little by little.' : 'You passed. Nobody needs to know how.' : 'Average below 40. You will have to write it again.'}</p><p class="go"><kbd>E</kbd> Continue</p></div>`;
  }
}

/** short names that fit a timetable cell */
const HALLS: Record<string, string> = { 'COLLEGE OF ENGINEERING & TECHNOLOGY': 'Engineering', 'DEPARTMENT OF MATHEMATICAL SCIENCES': 'Maths Sciences', '500-SEATER LECTURE THEATRE': '500-Seater' };

const PER = (e: Exam) => e.paper.filter((q) => q.code === e.paper[0].code).length;
const options = (o: string[], cls: (i: number) => string) => `<ol>${o.map((t, i) => `<li class="${cls(i)}"><kbd>${i + 1}</kbd>${t}</li>`).join('')}</ol>`;
const slip = (r: Results) => `<table class="res"><tr><th>Course</th><th>Units</th><th>CA</th><th>Exam</th><th>Total</th><th>Grade</th></tr>${r.rows.map((x) => `<tr><td>${x.code}</td><td>${x.units}</td><td>${x.ca}</td><td>${x.exam}</td><td>${x.total}</td><td><b>${x.grade}</b></td></tr>`).join('')}<tr class="gpa"><td colspan="5">Grade point average (out of 5.00)</td><td><b>${r.gpa.toFixed(2)}</b></td></tr></table>`;
