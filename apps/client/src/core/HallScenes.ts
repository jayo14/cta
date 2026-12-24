import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { skinTone } from '../actors/NPC';
import type { Player } from '../actors/Player';
import type { FollowCamera } from '../render/FollowCamera';
import type { Physics } from '../physics/Physics';
import type { Input } from './Input';
import type { HUD } from '../ui/HUD';
import type { SchoolUI } from '../ui/School';
import { HALL, LectureHall, rowY, rowZ, SEAT } from '../world/LectureHall';
import type { Academics, Results, Slot } from '../gameplay/Academics';
import { Exam, setPaper } from '../gameplay/Exam';
import { wrapAngle } from './math';

export interface HallStage { hall: LectureHall; physics: Physics; player: Player; cam: FollowCamera; hud: HUD; ui: SchoolUI; school: Academics; name: string; play: (name: string, volume: number, rate?: number) => void }

/** Average mark needed to go on to second semester. */
export const PASS = 40;

const STAFF: Record<string, { model: string; height: number; shirt: number | null }> = {
  'Dr. Fashola': { model: 'man_Suit', height: 1.77, shirt: null }, 'Mr. Okon': { model: 'man_Casual2', height: 1.74, shirt: 0xe8e4d8 },
  'Mrs. Balogun': { model: 'woman_Formal', height: 1.66, shirt: 0x2f6f63 }, 'Engr. Bakare': { model: 'man_Suit', height: 1.8, shirt: 0x5a4632 },
  'Dr. Eze': { model: 'woman_Suit', height: 1.68, shirt: null }, Invigilator: { model: 'woman_Formal', height: 1.68, shirt: 0x3d3f63 },
};
const pressedDigit = (i: Input) => [0, 1, 2, 3].find((k) => i.wasPressed('Digit' + (k + 1)) || i.wasPressed('Numpad' + (k + 1)));
const goOn = (i: Input) => i.wasPressed('KeyE') || i.wasPressed('Enter') || i.wasPressed('Space');

/** Shared by classes and exams: seats the lead, brings in whoever stands at the front, and puts it all back. */
abstract class HallScene {
  protected staff: Humanoid;
  private gone = false;
  constructor(protected s: HallStage, who: string) {
    const { hall, player } = s, o = STAFF[who];
    this.staff = new Humanoid(s.physics);
    void this.staff.init(`/assets/characters/npc/${o.model}.glb`, o.height, o.shirt === null ? undefined : new THREE.Color(o.shirt), skinTone(), true).then((ok) => { if (ok && !this.gone) hall.group.add(this.staff.root); });
    player.scripted = true; hall.show(true);
    hall.sit(player.humanoid, SEAT.row, SEAT.x); player.humanoid.root.position.add(hall.origin);
    document.body.classList.add('in-hall');
  }
  protected look(at: [number, number, number], to: [number, number, number], fov: number) { this.s.cam.photo = { pos: this.s.hall.at(...at), look: this.s.hall.at(...to), fov }; }
  protected face(want: number, dt: number) { this.staff.yaw += wrapAngle(want - this.staff.yaw) * Math.min(1, dt * 6); }
  /** False when it is over. */
  abstract update(dt: number, input: Input): boolean;
  protected tick(dt: number) { this.s.hall.update(dt); if (this.staff.ready) this.staff.update(dt); }
  end() {
    this.gone = true; const { player, ui, cam, hall } = this.s;
    if (this.staff.ready) this.staff.dispose();
    ui.notes(null); ui.ask(null); ui.exam(null); ui.slip(null); cam.photo = null; hall.show(false);
    player.scripted = false; player.humanoid.root.visible = true; player.humanoid.play('Idle_Loop', 0);
    document.body.classList.remove('in-hall');
  }
}

type Shot = 'room' | 'board' | 'lecturer' | 'lead';
interface Beat { who: string; text: string; shot: Shot; note?: number; secs?: number }

/** An hour of class in under a minute: the lecturer teaches, you write, then somebody gets asked. It is you. */
export class LectureScene extends HallScene {
  facts: number[];
  answered = false;
  private beats: Beat[];
  private i = -1;
  private t = 0;
  private c = 0;
  private asking: { q: string; options: string[]; a: number; left: number; picked?: number } | null = null;
  private written: string[] = [];
  private course;

  constructor(s: HallStage, private slot: Slot) {
    super(s, s.school.course(slot.code).lecturer);
    const c = this.course = s.school.course(slot.code); this.facts = s.school.lesson(slot.code);
    this.beats = [{ who: c.lecturer, text: c.opener, shot: 'room' }, ...this.facts.map((k, n) => ({ who: c.lecturer, text: c.facts[k].teach, shot: (['lecturer', 'board', 'lead'] as Shot[])[n % 3], note: k }))];
    s.hall.computers(false); s.hall.write(`${c.code}: ${c.title}`, []);
    this.place(); this.next();
  }
  private place() { this.staff.root.position.set(-1.4, 0.22, -5.2); this.staff.yaw = 0.15; }
  private frame(shot: Shot) {
    const y = rowY(SEAT.row), z = rowZ(SEAT.row), d = this.c * 0.05;
    if (shot === 'room') this.look([4.6 - d * 2, rowY(5) + 2.3, 6.9], [-0.6, 1.1, -5], 50);
    if (shot === 'lecturer') this.look([0.9 + d, 1.72, -1.7], [-1.35, 1.6, -5.2], 34);
    if (shot === 'board') this.look([-0.2, y + 1.75, z + 1.2 - d], [-0.4, 1.95, -7.9], 46);
    if (shot === 'lead') this.look([SEAT.x - 1.25 + d, y + 1.35, z - 1.7], [SEAT.x + 0.1, y + 1.02, z], 38);
  }
  private next() {
    this.i++; this.c = 0; const b = this.beats[this.i]; if (!b) return;
    this.t = b.secs ?? Math.min(6.5, 1.4 + b.text.length * 0.05); this.s.hud.subtitle(b.who, b.text, this.t * 1000 + 200);
    if (b.note !== undefined) {
      const f = this.course.facts[b.note]; this.written.push(f.teach.split(/(?<=[.!?])\s/)[0]);
      this.s.hall.write(`${this.course.code}: ${this.course.title}`, this.written);
      this.s.ui.notes(`Notes · ${this.course.code}`, this.written); this.s.play('jump', 0.12, 2.2);
    }
  }
  private ask() {
    const f = this.course.facts[this.facts[Math.floor(Math.random() * this.facts.length)]], o = [f.right, ...f.wrong].sort(() => Math.random() - 0.5);
    this.asking = { q: f.q, options: o, a: o.indexOf(f.right), left: 1 }; this.s.ui.notes(null); this.c = 0;
  }
  update(dt: number, input: Input) {
    this.t -= dt; this.c += dt; this.tick(dt);
    if (this.staff.ready) { this.staff.play(this.asking && this.asking.picked === undefined ? 'Idle_Loop' : 'Idle_Talking_Loop', 0.3); this.face(this.asking ? Math.atan2(SEAT.x + 1.4, 5) : 0.15 + Math.sin(this.c * 0.5) * 0.35, dt); }
    const q = this.asking, L = this.course.lecturer;
    if (q && q.picked === undefined) {
      this.frame('lecturer'); q.left -= dt / 12; const k = pressedDigit(input);
      if (k !== undefined || q.left <= 0) {
        q.picked = k ?? -1; this.answered = k === q.a; this.s.play('impact', 0.15, this.answered ? 2.6 : 0.8);
        this.beats.push({ who: L, shot: 'lead', secs: 3.4, text: k === undefined ? 'Silence. The national answer.' : this.answered ? 'Correct. Five marks. The rest of you, copy this person. Not in the exam.' : `No. It is "${q.options[q.a]}". You were writing it two minutes ago.` },
          { who: L, shot: 'room', secs: 2.8, text: 'Class dismissed. Read ahead. I know you will not.' });
        this.next();
      }
      this.s.ui.ask({ from: L, q: q.q, options: q.options, left: Math.max(0, q.left), picked: q.picked, right: q.a });
      return true;
    }
    const b = this.beats[this.i]; if (b) this.frame(b.shot);
    if (goOn(input) && this.c > 0.4) this.t = 0;
    if (this.t > 0) return true;
    if (!q && this.i === this.beats.length - 1) { this.ask(); return true; }
    if (q && this.i === this.beats.length - 1) return false;
    if (q) this.s.ui.ask(null);
    this.next(); return true;
  }
}

/** The exam seen from your own seat: the portal in front of you, the invigilator pacing, the neighbour's screen on your right. */
export class ExamScene extends HallScene {
  exam: Exam;
  results: Results | null = null;
  passed = false;
  private intro = true;
  private note = '';
  private noteT = 0;
  private walk = 1;
  private lean = 0;

  constructor(s: HallStage, watched: boolean, private matric: string) {
    super(s, 'Invigilator');
    this.exam = new Exam(setPaper(s.school.courses, s.school.notes), watched);
    s.hall.computers(true); s.hall.write('CBT EXAMINATION: 100 LEVEL', ['Phones off. All of them. Yes, that one too.', 'No talking, no chewing, no "I dey come"', 'Your neighbour is also guessing']);
    this.staff.root.position.set(1.5, 0, -4.1); this.staff.yaw = -Math.PI / 2; s.player.humanoid.root.visible = false;
  }
  update(dt: number, input: Input) {
    this.tick(dt); const e = this.exam, ui = this.s.ui, st = this.staff;
    // the invigilator does what the exam says: paces, turns, stares
    const looking = !this.intro && e.gaze !== 'away', p = st.root.position;
    if (st.ready) {
      if (looking) { st.play('Idle_Loop', 0.25); this.face(Math.atan2(SEAT.x - p.x, rowZ(SEAT.row) - p.z), dt); }
      else { if (p.x > 3.6) this.walk = -1; if (p.x < -3.2) this.walk = 1; this.face(this.walk * Math.PI / 2, dt); p.x += this.walk * 0.85 * dt; st.play('Walk_Loop', 0.25, { speed: 0.75 }); }
    }
    const peeking = !this.intro && !e.over && input.isDown('KeyQ');
    this.lean += ((peeking ? 1 : 0) - this.lean) * Math.min(1, dt * 9);
    const y = rowY(SEAT.row), z = rowZ(SEAT.row), k = this.lean, x = SEAT.x + 0.22 * k;
    this.look([x, y + 1.27, z + 0.02], [SEAT.x + (SEAT.neighbour + 0.1 - SEAT.x) * k, y + 0.72 + 0.1 * k, z - 3 + 2.2 * k], 58 - 10 * k);
    if (this.results) { if (goOn(input)) return false; return true; }
    if (this.intro) { ui.exam(e, { matric: this.matric, intro: true, note: '' }); if (goOn(input)) this.intro = false; return true; }
    this.noteT -= dt; if (this.noteT <= 0) this.note = '';
    const r = e.update(dt, peeking);
    if (r === 'warned') { this.note = '"You! Face your screen!"'; this.noteT = 3; this.s.play('impact', 0.5, 0.9); this.s.hud.subtitle('Invigilator', 'You! In the middle! Face your own screen. That is one.', 2600); }
    const d = pressedDigit(input); if (d !== undefined && !peeking) { e.answer(d); this.s.play('jump', 0.12, 2.4); }
    ui.exam(e, { matric: this.matric, intro: false, note: this.note });
    if (e.over) {
      this.results = this.s.school.finish(e.score()); this.passed = !e.caught && this.results.average >= PASS;
      ui.exam(null); ui.slip(this.results, { name: this.s.name, caught: e.caught, passed: this.passed }); this.s.play('impact', 0.35, e.caught ? 0.5 : 1.6);
      this.s.hud.subtitle('Invigilator', e.caught ? 'Stand up. Leave the mouse. Leave the hall.' : r === 'timeup' ? 'Time! Hands off the keyboard!' : 'Finished already? Go outside and be confident there.', 3600);
    }
    return true;
  }
}
export { HALL };
