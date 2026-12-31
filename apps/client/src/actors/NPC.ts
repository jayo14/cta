import * as THREE from 'three';
import { SIDEWALK_OFFSET } from '../world/StreetDressing';
import { Humanoid } from './Humanoid';
import { CharacterBody } from './CharacterBody';
import { BAGS, type BagKind } from '../gameplay/Wardrobe';
import { Crew } from './Crew';
import { phoneMesh } from '../gameplay/WeaponMeshes';
import type { Shelter } from './Umbrella';
import { cast, type Role, type Setting } from '../people/Looks';
import { atHand, roomLeft } from '../people/People';
import type { Spec } from '../people/Spec';
import type { Physics } from '../physics/Physics';
import type { RoadGraph } from '../world/RoadGraph';
import { clamp, damp, pick, rand, wrapAngle } from '../core/math';
import { leanFor } from '../anim/Stance';
import { Stride } from './Stride';
import { arriveSpeed, sidestep } from './Steer';
import { armTo, handTo } from '../anim/Pose';
import { reply, saw, type Reply, type Sight } from './Temper';

export type NPCState = 'walk' | 'idle' | 'flee' | 'back' | 'angry' | 'fight' | 'chase' | 'hit' | 'ragdoll' | 'getup' | 'greet' | 'held' | 'down' | 'gone';


export const LINES_BEG_YES = ['Here, take ₦{n}.', 'I can spare ₦{n}. That is all I have.', '₦{n}. You owe me, and I will remember.', 'Take ₦{n}. Eat something.'];
export const LINES_BEG_NO = ['Sorry, I don\'t have any change.', 'Not today, please.', 'I am as broke as you are.', 'Excuse me, I have a class.', 'Ask your course rep.'];
export const LINES_BEG_RICH = ['With a bag like that? Are you serious?', 'You should be lending me money.', 'Dressed like that, and you need change?', 'Sell the bag first, then ask me.'];
export const LINES_HAIL = ['I love that outfit!', 'Look at you!', 'Where did you buy that?', 'Very sharp!'];
export const LINES_BUMP = ['Watch where you are going!', 'Easy!', 'Are you blind?', 'Sorry... wait, that was you.', 'Say excuse me next time.', 'My shoulder!'];
export const LINES_FLEE = ['Look out!', 'Run!', 'Somebody call security!', 'Who drives like that?!'];

/** A campus pedestrian (students, staff, traders) or security guard. */
const UP = new THREE.Vector3(0, 1, 0);
/** what students carry: the slim one is everywhere, the hand-sewn one is rare */
const CROWD_BAGS: Record<'male' | 'female', BagKind[]> = { male: ['slim', 'slim', 'slim', 'slim', 'campus', 'campus', 'cargo', 'leather'], female: ['tote', 'tote', 'canvas', 'canvas', 'slim', 'slim', 'campus'] };

/** People lean towards clothes that are in memory already, and take nothing else once there is no room for more pictures. */
export const ease = (id: string, sex: 'male' | 'female') => (atHand(`${sex[0]}_${id}`) ? 1.6 : roomLeft() > 14 ? 1 : 0);

const AT = new THREE.Vector3();
const ROUND: THREE.Vector3[] = [];
let phone: THREE.Object3D | null = null; const crowdPhone = () => { const p = (phone ??= phoneMesh()).clone(); p.visible = true; return p; };
export class NPC {
  /** how hard it rains on everybody who is outside, 0 to 1 (the game sets it) */
  static rain = 0;
  /** has a raincoat on, and lets it rain */
  private coat = false;
  /** What this one does about the rain. Umbrellas are fewer than they were (most now carry a thin nylon coat, or nothing). */
  private readonly caught = { by: rand(0.08, 0.3), has: (Math.random() < 0.34 ? 'umbrella' : Math.random() < 0.4 ? 'book' : null) as Shelter | null, run: rand(2.8, 3.5), seed: Math.random() };
  private wet = false;
  humanoid: Humanoid;
  body: CharacterBody;
  state: NPCState = 'walk';
  health = 100;
  money = Math.floor(rand(50, 900));
  /** true: always hits back (security); false: never again; null: it depends (see Temper.ts) */
  brave: boolean | null = null;
  /** their own share of courage, low is bold */
  nerve = Math.random();
  /** the lead as they see them (the game keeps it up to date), the time, and when the next blow may fall: they come one at a time */
  static lead: Sight = { female: false, arm: 'none' };
  static now = 0; private static turn = 0;
  /** how often they have been put on the floor */
  private falls = 0;
  /** how much room they want when they back off (m) */
  private room = 3.2;
  /** arms up in front of them, for this long */
  private guardT = 0; private dodge = Math.random() < 0.5 ? 1 : -1;
  female: boolean;
  security = false;
  edge = 0; toNode = 0; side = 1;
  private target = new THREE.Vector3();
  private vel = new THREE.Vector3();
  /** the same weight the leads have: speed is built up, and turns are swung through */
  private readonly stride = new Stride();
  /** a push from outside, dying away */
  private shove = new THREE.Vector3();
  /** seconds until another bump counts */
  bumpT = 0;
  /** how fast and which way they are walking (read only) */
  get pace(): Readonly<THREE.Vector3> { return this.vel; }
  /** a vehicle leans on them: enough standing about */
  moveAlong() { if (this.state === 'idle' && !this.post) this.timer = 0; }
  private stuck = 0;
  private timer = 0;
  private punchCd = 0;
  private punchLand = 0;
  private detour = 0;
  private detourT = 0;
  threat = new THREE.Vector3();
  /** the moment it takes to understand what that noise was */
  private startle = 0;
  walkSpeed = rand(1.1, 1.6);
  ready = false;
  /** walking directions to a destination (RoadGraph.towards); null = wander */
  goal: Int32Array | null = null;
  goalNode = -1;
  goalLabel = '';
  /** game hour when the current goal was chosen (plans go stale as the day moves on) */
  goalHour = 0;
  /** called on reaching goalNode; the game gives a new goal or sends them off */
  onArrive?: (npc: NPC) => void;
  /** heading out of the simulation: the game removes them once out of sight */
  leaving = false;
  /** vendors and okada riders keep to a fixed spot and return to it after any fuss */
  post: { x: number; z: number; yaw: number; pose?: 'sit' | 'stand' } | null = null;
  /** Set by game: callback when this NPC lands a punch on the player */
  onPunchPlayer?: (npc: NPC) => void;

  constructor(private physics: Physics, pos: THREE.Vector3, female = Math.random() < 0.45, security = false) {
    this.female = female;
    this.security = security;
    if (security) { this.brave = true; this.walkSpeed = 1.3; }
    this.humanoid = new Humanoid(physics);
    this.body = new CharacterBody(physics, pos);
  }

  /** under an umbrella or a book: no hands free */
  get sheltering() { return this.wet && !!this.caught.has; }
  /** Stands still for a moment. */
  waits(t: number) { this.state = 'idle'; this.timer = t; }
  /** Somebody who is there already, at a wheel or on a bench, becomes one of the people on foot. */
  takeOver(h: Humanoid, role: Role) { this.humanoid.dispose(); this.humanoid = h; this.role = role; this.ready = true; this.carries(); if (h.person?.dressed.spec.wear.some((w) => w.id.startsWith('raincoat'))) { this.caught.has = null; this.coat = true; } }
  /** friends they walk with */
  crew: Crew | null = null;
  /** day, hour and place that people dress for (the game keeps it up to date) */
  static setting: Setting = {};
  role: Role = 'student';

  /** how they carry themselves */
  private carries() {
    const g = this.humanoid.gait.set, r = Math.random(), old = this.role === 'elder', work = this.role === 'lecturer' || this.role === 'staff'; if (this.security) return;
    g.walk = old ? 'Walk_Formal_Loop' : this.female ? (r < 0.62 ? 'Walk_F' : r < 0.8 ? 'Walk_Happy' : 'Walk_Loop') : work ? (r < 0.5 ? 'Walk_Formal_Loop' : 'Walk_Loop') : r < 0.45 ? 'Walk_Loop' : r < 0.85 ? 'Walk_Easy' : 'Walk_Happy';
    this.walkSpeed = old ? rand(0.8, 1.05) : work ? rand(1.1, 1.35) : rand(1.1, 1.6); this.habit = this.role === 'student' || work ? (Math.random() < 0.16 ? 'text' : Math.random() < 0.08 ? 'call' : null) : null; this.habitT = rand(2, 30);
  }
  /** Reads or talks on the phone for a while, on the way or standing about; folds their arms while waiting. */
  private habit: 'text' | 'call' | null = null; private habitT = 0; private doing: 'text' | 'call' | 'arms' | null = null;
  private habits(dt: number, near: boolean) {
    const h = this.humanoid, calm = (this.state === 'walk' || this.state === 'idle') && !this.wet && this.sayT <= 0 && this.crew?.speaker !== this && !(this.post?.pose === 'sit') && this.vel.length() < 2.2; this.habitT -= dt;
    let want = this.doing; if (!calm || !near) want = null; else if (this.habitT <= 0) { this.habitT = rand(9, 26); want = this.doing ? null : this.state === 'idle' && !this.habit && Math.random() < 0.4 ? 'arms' : this.habit; } if (want === 'arms' && this.state !== 'idle') want = null; if (want === this.doing) return;
    this.doing = want; h.setUpper(want ? ({ text: 'Walk_Text', call: 'Idle_Phone', arms: 'Idle_Arms' } as const)[want] : null, 0.35); h.holds(want === 'text' || want === 'call' ? crowdPhone() : null);
  }

  /** `as`: be exactly this person instead of a new one. */
  async init(role: Role = this.security ? 'guard' : 'student', as?: Spec) {
    this.role = role;
    const ok = await this.humanoid.dress(as ?? cast(role, this.female ? 'female' : 'male', Math.floor(Math.random() * 1e9), { ...NPC.setting, rain: NPC.rain, ease }));
    this.ready = ok; if (ok) this.carries(); if (this.humanoid.person?.dressed.spec.wear.some((w) => w.id.startsWith('raincoat'))) { this.caught.has = null; this.coat = true; }
    // about half the students carry a bag; traders and riders at a post do not
    if (ok && role === 'student' && !this.post && Math.random() < 0.55) { const b = pick(CROWD_BAGS[this.female ? 'female' : 'male']); const pc = b === 'tote' && Math.random() < 0.6 ? pick(['elite', 'elite', 'tinka', 'mango'] as const) : null; void this.humanoid.carry(b, pick(BAGS[b].crowd), true, pc); }
    return ok;
  }

  get position() {
    if (this.state === 'ragdoll' || this.state === 'down') return this.humanoid.ragdoll.pelvisPosition();
    return this.body.feet.clone();
  }
  get alive() { return this.state !== 'down' && this.state !== 'gone'; }
  get upright() { return this.state !== 'ragdoll' && this.state !== 'down' && this.state !== 'gone'; }

  setGoal(field: Int32Array | null, node = -1, label = '') { this.goal = field; this.goalNode = node; this.goalLabel = label; }

  /** Stand at a fixed post (vendor, okada rider). */
  placeAtPost(x: number, z: number, yaw: number, pose: 'sit' | 'stand' = 'stand') {
    this.post = { x, z, yaw, pose };
    this.body.teleport(new THREE.Vector3(x, 0.25, z));
    this.humanoid.root.position.copy(this.body.feet);
    this.humanoid.yaw = yaw;
    this.state = 'idle'; this.timer = Infinity;
  }

  placeOnRoad(roads: RoadGraph, edge: number, t: number) {
    const e = roads.edges[edge];
    this.edge = edge;
    this.toNode = Math.random() < 0.5 ? e.a : e.b;
    this.side = Math.random() < 0.5 ? 1 : -1;
    const a = roads.nodes[e.a], b = roads.nodes[e.b];
    const p = this.sidewalkPoint(roads, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    this.body.teleport(new THREE.Vector3(p.x, 0.25, p.z));
    this.humanoid.root.position.copy(this.body.feet);
    this.humanoid.yaw = Math.random() * Math.PI * 2;
  }

  private sidewalkPoint(roads: RoadGraph, x: number, z: number) {
    const e = roads.edges[this.edge], a = roads.nodes[e.a], b = roads.nodes[e.b];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const rx = -dz / l, rz = dx / l;
    const off = (e.width / 2 + SIDEWALK_OFFSET) * this.side;
    return new THREE.Vector3(x + rx * off, 0, z + rz * off);
  }

  update(dt: number, roads: RoadGraph, playerPos: THREE.Vector3, playerOnFoot: boolean) {
    if (!this.ready) return;
    const h = this.humanoid;
    if (this.state === 'gone' || this.state === 'held') return; // held: something else moves them (getting out of a vehicle)
    if (this.state === 'ragdoll' || this.state === 'down') {
      h.update(dt);
      this.timer += dt;
      if (this.state === 'ragdoll' && this.timer > 2.6 && h.ragdoll.speed() < 0.5) this.getUp();
      return;
    }
    this.punchCd -= dt; this.bumpT -= dt;
    if (this.state === 'getup') { this.timer -= dt; h.root.position.copy(this.body.feet); h.update(dt); if (this.timer <= 0) { this.answers(this.after, playerPos); h.move({ ahead: 0, left: 0 }, 0.25); } return; }
    if (this.state === 'greet') { this.vel.set(0, 0, 0); h.grounded = playerPos.distanceToSquared(this.body.feet) < 14 * 14; h.planted = 1; h.update(dt); return; } // core/Greetings.ts places them
    if (this.punchLand > 0) {
      this.punchLand -= dt;
      if (this.punchLand <= 0 && this.body.feet.distanceTo(playerPos) < 1.8) this.onPunchPlayer?.(this);
    }
    let speed = 0; this.squared = undefined; if (this.guardT > 0 && (this.guardT -= dt) <= 0) h.setUpper(null, 0.15);
    let anim: 'walk' | 'run' | 'idle' | 'talk' = 'idle';
    const pos = this.body.feet;
    // rain: up go the umbrellas and the books; whoever has no umbrella runs once it falls in earnest
    const c = this.caught, wet = !this.post && NPC.rain > c.by * (this.wet ? 0.6 : 1), dry = c.has === 'umbrella' || this.coat || this.security;
    if (wet !== this.wet) { this.wet = wet; if (!this.security) h.shelter(wet ? c.has : null, c.seed); if (wet && this.state === 'idle') this.timer = Math.min(this.timer, rand(0.3, 2)); }
    const hurry = wet && !dry && NPC.rain > 0.3;

    switch (this.state) {
      case 'walk': {
        if (this.post) {
          this.target.set(this.post.x, 0, this.post.z);
          if (this.target.distanceTo(pos) < 0.6) { this.state = 'idle'; this.timer = Infinity; }
          speed = this.walkSpeed; anim = 'walk';
          break;
        }
        const lead = this.crew && this.crew.lead !== this ? this.crew.lead : null;
        if (lead) { // with friends: keep your place beside them, and stand in the ring when they stop
          this.crew!.slot(this, this.target); const d = this.target.distanceTo(pos); this.edge = lead.edge; this.toNode = lead.toNode; this.side = lead.side; this.goal = lead.goal; this.goalNode = lead.goalNode; this.leaving = lead.leaving;
          if (d > 16 || !lead.upright || !['walk', 'idle', 'greet'].includes(lead.state)) { this.crew!.drop(this); break; }
          if (lead.state === 'greet') { speed = 0; this.face(lead.position, dt); break; }
          if (lead.state === 'idle') { if (d < 0.35) { speed = 0; this.face(this.crew!.middle(new THREE.Vector3()), dt); anim = this.crew!.speaker === this ? 'talk' : 'idle'; } else { speed = Math.min(1.5, 0.4 + d); anim = 'walk'; } }
          else { this.target.addScaledVector(lead.vel, 0.7); speed = clamp(lead.vel.length() + (d - 0.2) * 0.9, 0, lead.vel.length() + 2.2); anim = speed > 2.4 ? 'run' : 'walk'; }
          break;
        }
        const node = roads.nodes[this.toNode];
        this.target.copy(this.sidewalkPoint(roads, node.x, node.z));
        if (this.target.distanceTo(pos) < 1.4) {
          const from = this.toNode;
          if (this.goal && from === this.goalNode) {
            this.goal = null; this.goalLabel = ''; this.state = 'idle'; this.timer = rand(3, 8);
            this.onArrive?.(this);
            break;
          }
          const toward = this.goal ? this.goal[from] : -1;
          // mostly the shortest way; now and then a different turn, as people do
          const ne = toward >= 0 && Math.random() > 0.06 ? toward : roads.nextEdge(from, this.edge, Math.random, false);
          this.edge = ne; this.toNode = roads.other(ne, from);
          if (!this.goal && !hurry && Math.random() < 0.04) { this.state = 'idle'; this.timer = rand(3, 9); }
        }
        // Hong Kong street counts: 1.22 m/s on dry days, 0.85 in the rain under umbrellas; the rest get out of it
        if (hurry) { speed = c.run; anim = 'run'; } else { speed = this.walkSpeed * (wet && dry ? 0.8 : 1); anim = 'walk'; }
        break;
      }
      case 'idle':
        this.timer -= dt; anim = this.crew ? (this.crew.speaker === this ? 'talk' : 'idle') : this.timer > 2 && Math.random() < 0.002 ? 'talk' : 'idle';
        if (this.post) { anim = Math.random() < 0.004 ? 'talk' : anim; this.face(new THREE.Vector3(pos.x + Math.sin(this.post.yaw), 0, pos.z + Math.cos(this.post.yaw)), dt); }
        if (this.timer <= 0) { if (this.edge < 0) this.resumeWalking(roads); this.state = 'walk'; }
        break;
      case 'flee': {
        if (this.startle > 0) { this.startle -= dt; this.face(this.threat, dt); break; } // look first, then run
        const away = pos.clone().sub(this.threat).setY(0);
        if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
        this.target.copy(pos).add(away.normalize().multiplyScalar(5));
        speed = 5.6; anim = 'run';
        this.timer -= dt;
        if (this.timer <= 0) this.resumeWalking(roads);
        break;
      }
      case 'angry': { // on their way to have a word with somebody (core/RoadRage.ts says where), or having it
        this.target.copy(this.aim).setY(0); const d = Math.hypot(this.aim.x - pos.x, this.aim.z - pos.z);
        if (d < 0.4) { speed = 0; anim = 'talk'; this.face(this.look, dt); } else { speed = this.haste ? 3.4 : Math.min(1.9, 0.6 + d); anim = this.haste ? 'run' : 'walk'; }
        break;
      }
      case 'back': { // out of the way, not away: a few steps backwards with an eye on them, and then on with the day
        const away = pos.clone().sub(playerPos).setY(0), d = away.length() || 1; this.timer -= dt; if (d < this.room * 0.8) this.timer = Math.max(this.timer, 1.6);
        if (this.timer <= 0) { this.resumeWalking(roads); break; }
        this.squared = Math.atan2(-away.x, -away.z); if (d < this.room) { away.multiplyScalar(1 / d); const slip = this.detourT > 0 ? 0 : this.dodge * 1.6; this.target.set(pos.x + away.x * 4 + away.z * slip, 0, pos.z + away.z * 4 - away.x * slip); speed = clamp(0.7 + (this.room - d) * 1.3, 0.7, 2.6); anim = 'walk'; }
        break;
      }
      case 'fight':
      case 'chase': {
        this.target.copy(playerPos);
        const d = playerPos.distanceTo(pos);
        this.timer -= dt;
        if (this.state === 'fight' && (this.timer <= 0 || d > 30)) { this.resumeWalking(roads); break; }
        if (this.state === 'fight' && !playerOnFoot && d < 3) { this.timer = Math.min(this.timer, 2.5); this.squared = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z); break; } // nobody hits who is down already
        if (d < 1.3 && playerOnFoot) {
          speed = 0; anim = 'idle';
          this.face(playerPos, dt);
          if (this.punchCd <= 0 && NPC.now >= NPC.turn && this.guardT <= 0) {
            this.punchCd = this.security ? 1.0 : 1.15 + this.nerve * 0.5; NPC.turn = NPC.now + 0.5; if (Math.random() < 0.4) this.dodge *= -1;
            const c = pick(['Fight_JabL', 'Fight_JabR', 'Fight_Hook', 'Punch_Cross'] as const), slow = c === 'Fight_Hook' ? 0.8 : 1.05; // the shoulder goes back first: time enough to see it coming
            h.play(c, 0.12, { once: true, restart: true, speed: slow }); this.punchLand = 0.36;
          }
          else if (!this.security && this.punchCd > 0.25 && this.punchLand <= 0) { // between blows they go round, a step at a time
            const x = playerPos.x - pos.x, z = playerPos.z - pos.z; this.squared = Math.atan2(x, z); this.target.set(pos.x + z * this.dodge * 3 - x * (d < 0.95 ? 2 : 0), 0, pos.z - x * this.dodge * 3 - z * (d < 0.95 ? 2 : 0)); speed = 0.9; anim = 'walk';
          }
        } else if (this.state === 'fight' && d < 3.4 && playerOnFoot) { this.squared = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z); speed = 2.5; anim = 'walk'; } // the last steps with the fists up
        else { speed = this.security ? 5.4 : 4.6; anim = 'run'; }
        break;
      }
      case 'hit':
        this.timer -= dt;
        if (this.timer <= 0) this.answers(this.reply, playerPos);
        break;
    }

    // steer toward target (with a temporary detour when something is in the way)
    const to = this.target.clone().sub(pos).setY(0);
    if (this.detourT > 0) { this.detourT -= dt; to.applyAxisAngle(UP, this.detour); }
    const dist = to.length();
    // round people, not through them; friends walk beside each other, and a fighter goes straight at the lead
    if (speed > 0 && dist > 0.6 && (this.state === 'walk' || this.state === 'flee' || this.state === 'back')) {
      ROUND.length = 0; for (const o of CharacterBody.all) if (o !== this.body && o.on && Math.abs(o.feet.y - pos.y) < 1.3 && !this.crew?.members.some((m) => m.body === o)) ROUND.push(o.feet);
      const turn = sidestep(pos.x, pos.z, to.x / dist, to.z / dist, ROUND); if (turn) to.applyAxisAngle(UP, turn);
    }
    const stopping = this.state === 'walk' && !!(this.post || (this.goal && this.toNode === this.goalNode && !this.crew));
    if (stopping) speed = arriveSpeed(dist, speed);
    if (this.state === 'hit') this.vel.multiplyScalar(1 - damp(8, dt));
    else if (dt > 0) { const st = this.stride, going = dist > 0.2 && speed > 0; st.vel.copy(this.vel); st.yaw = h.yaw; st.update(dt, { x: going ? to.x / dist : 0, z: going ? to.z / dist : 0, speed, face: this.squared, grounded: true, ease: anim === 'run' ? 1 : 0.4 }); this.vel.copy(st.vel); h.yaw = st.yaw; }
    const before = pos.clone();
    this.body.move(this.vel.x + this.shove.x, this.vel.z + this.shove.z, dt); this.shove.multiplyScalar(1 - damp(8, dt));
    h.root.position.copy(this.body.feet);
    const moved = this.body.feet.distanceTo(before) / Math.max(dt, 1e-3);
    if (speed > 0.5 && moved < speed * 0.25) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if ((this.state === 'chase' || this.state === 'flee' || this.state === 'fight' || this.state === 'back' || this.state === 'angry') && this.stuck > 0.5) {
      this.stuck = 0; this.detour = (Math.random() < 0.5 ? 1 : -1) * rand(0.9, 1.5); this.detourT = rand(1.2, 2.2); if (this.state === 'back') { this.detour = Math.sign(this.detour) * 1.15; this.detourT = 0.8; } // along what is behind them, never round towards whoever they back away from
    }
    if (this.stuck > 1.5 && !(this.crew && this.crew.lead !== this)) { this.stuck = 0; if (this.state === 'walk') { this.side *= -1; this.toNode = roads.other(this.edge, this.toNode); } }

    const busy = /^(Punch|Fight_|Kick)/.test(h.currentName) && h.currentName !== 'Fight_Idle' && h.progress < 0.95 || /^(Hit_|Dodge)/.test(h.currentName) && h.progress < 0.9;
    const near = playerPos.distanceToSquared(this.body.feet) < 14 * 14; h.grounded = near && this.state !== 'hit'; h.planted = 1;
    if (!busy) {
      const v = this.vel.length(), f = this.vel.x * Math.sin(h.yaw) + this.vel.z * Math.cos(h.yaw); h.gait.set.idle = this.state === 'fight' || this.state === 'chase' ? 'Fight_Idle' : 'Idle_Loop';
      if (v < 0.15 && this.post?.pose === 'sit' && this.state === 'idle') h.play('Sitting_Idle_Loop', 0.4);
      else if (v < 0.15 && anim === 'talk') h.play('Idle_Talking_Loop', 0.3); else if (this.squared !== undefined) h.move({ ahead: this.stride.ahead, left: this.stride.left, strafe: true }, 0.2); else h.move({ ahead: Math.max(0, f), left: 0 }, 0.25);
      if (near) { const spin = wrapAngle(h.yaw - this.yaw0) / Math.max(dt, 1e-3), push = (v - this.v0) / Math.max(dt, 1e-3), lean = leanFor(push, spin * v, v, 0.65, { pitch: clamp(push * 0.008, -0.08, 0.08), roll: clamp(-spin * v * 0.008, -0.14, 0.14) }); const calm = this.squared === undefined ? 1 : 0.15; h.stance.pitch = lean.pitch * calm; h.stance.roll = lean.roll * calm; } this.v0 = v;
    }
    this.yaw0 = h.yaw; this.habits(dt, near);
    if (this.crew?.lead === this) this.crew.update(dt); this.watch(dt, playerPos);
    h.update(dt); if (this.state === 'back' && near && !busy && playerPos.distanceTo(this.body.feet) < this.room + 0.4) this.palms();
    if (this.grab) { const w = this.grab.clone().sub(this.body.feet).setY(0).normalize(); for (const [side, q] of [['L', 1], ['R', -1]] as const) armTo(this.humanoid, side, this.grab.clone().add(new THREE.Vector3(w.z * q * 0.16, 0, -w.x * q * 0.16)), new THREE.Vector3(0, -1, 0), 0.9); if ((this.grabT += dt) > 0.7) { this.grab = null; this.grabT = 0; } }
  }
  /** which way they face while they step another way */
  private squared: number | undefined; private grabT = 0;
  /** Both hands up in front, open: no trouble. */
  private palms() {
    const y = this.humanoid.yaw, s = Math.sin(y), c = Math.cos(y), p = this.humanoid.root.position; this.humanoid.root.updateMatrixWorld(true);
    for (const [side, q] of [['L', 1], ['R', -1]] as const) armTo(this.humanoid, side, AT.set(p.x + s * 0.27 + c * q * 0.27, p.y + 1.24, p.z + c * 0.27 - s * q * 0.27).clone(), new THREE.Vector3(c * q * 0.7 - s * 0.3, -1, -s * q * 0.7 - c * 0.3), 0.9), handTo(this.humanoid, side, new THREE.Vector3(0, 1, 0), new THREE.Vector3(s, 0, c), 0.9);
  }

  /** What this one does about being hit by the lead. */
  get reply(): Reply { return this.brave === true ? 'fight' : this.brave === false || this.falls > 1 ? 'flee' : reply(this, NPC.lead); }
  private aim = new THREE.Vector3(); private look = new THREE.Vector3(); private haste = false;
  /** hands on somebody, at this place in the world, until they are somewhere else */
  grab: THREE.Vector3 | null = null;
  /** Goes to `at`, in a hurry or not, and stands there talking to whoever is at `to`. */
  storms(at: THREE.Vector3, to: THREE.Vector3, haste: boolean) { this.aim.copy(at); this.look.copy(to); this.haste = haste; if (this.state !== 'angry') { this.crew?.drop(this); this.state = 'angry'; this.goal = null; } }
  /** Has said it all: off down the road like anybody else. */
  resumes() { this.state = 'idle'; this.timer = 0.5; this.edge = -1; }
  /** Leaves its figure to somebody else (a driver's seat) and is gone. */
  yields(): Humanoid { const h = this.humanoid; this.crew?.drop(this); this.state = 'gone'; this.body.dispose(); return h; }
  answers(r: Reply, from: THREE.Vector3) {
    this.threat.copy(from); if (this.security) { this.state = 'chase'; return; }
    if (r !== 'flee') this.crew?.drop(this); this.state = r; this.startle = 0; this.room = 3.2; this.timer = r === 'fight' ? 22 : r === 'back' ? rand(4, 7) : 10;
  }
  /** Saw the lead hit somebody. Friends of whoever it was may join in; others watch from further off, or leave. Traders stay with their goods. */
  sees(at: THREE.Vector3, lead: THREE.Vector3, friend: boolean) {
    if (!this.upright || !['walk', 'idle', 'flee'].includes(this.state) || this.security) return; const r = friend ? this.reply : saw(this, NPC.lead);
    if (r === 'flee') { this.panic(at); return; } if (this.post && !friend) { this.seen = 4; this.looks = true; return; }
    this.answers(r, lead); if (!friend) { this.room = rand(4.6, 7); this.timer = rand(5, 11); }
  }

  private sayT = 0;
  /** has something to say to the lead for this many seconds */
  says(t: number) { this.sayT = t; this.seen = Math.max(this.seen, t); this.looks = true; }
  private yaw0 = 0; private v0 = 0; private after: Reply = 'flee';
  private seen = rand(0, 4); private looks = false;
  /** Eyes: on whoever is talking among friends, now and then on somebody passing close, and on the lead who stands in front of them. */
  private watch(dt: number, player: THREE.Vector3) {
    const g = this.humanoid.gaze, p = this.body.feet, dx = player.x - p.x, dz = player.z - p.z, d = Math.hypot(dx, dz); g.talking = false; if (d > 26) { g.to = null; return; }
    if ((this.seen -= dt) <= 0) { this.looks = !this.looks && Math.random() < (d < 4 ? 0.85 : 0.5); this.seen = this.looks ? rand(1.2, 3.4) : rand(1.5, 7); }
    const ahead = (Math.sin(this.humanoid.yaw) * dx + Math.cos(this.humanoid.yaw) * dz) / (d || 1), say = this.crew?.speaker; this.sayT -= dt; g.talking = this.upright && (say === this || this.sayT > 0);
    if (this.state === 'fight' || this.state === 'back' || this.state === 'angry' || this.state === 'chase' || this.sayT > 0 || (this.state === 'idle' && d < 2.6) || (this.looks && d < 11 && ahead > 0.1)) g.to = AT.clone().set(player.x, player.y + 1.52, player.z);
    else if (say && say !== this) g.to = say.position.setY(p.y + 1.5); else if (say === this) { const o = this.crew!.members.find((m) => m !== this)!; g.to = o.position.setY(p.y + 1.5); } else g.to = null;
  }

  private face(p: THREE.Vector3, dt: number) {
    const d = p.clone().sub(this.body.feet);
    this.humanoid.yaw += wrapAngle(Math.atan2(d.x, d.z) - this.humanoid.yaw) * damp(10, dt);
  }

  /** Goes the way somebody else is going. */
  joins(o: NPC) { this.edge = o.edge; this.toNode = o.toNode; this.side = o.side; this.goal = o.goal; this.goalNode = o.goalNode; this.goalLabel = o.goalLabel; this.goalHour = o.goalHour; this.walkSpeed = o.walkSpeed; this.state = 'walk'; this.humanoid.yaw = o.humanoid.yaw; this.humanoid.root.position.copy(this.body.feet); }

  resumeWalking(roads: RoadGraph) {
    if (this.post) { this.state = 'walk'; return; }
    const near = roads.nearestPoint(this.body.feet.x, this.body.feet.z);
    if (near) {
      this.edge = near.edge;
      const e = roads.edges[near.edge];
      this.toNode = Math.random() < 0.5 ? e.a : e.b;
      this.side = Math.random() < 0.5 ? 1 : -1;
    }
    this.state = 'walk';
  }

  panic(from: THREE.Vector3) {
    if (!this.upright || this.state === 'fight' || this.state === 'chase' || this.state === 'getup' || this.state === 'angry') return;
    this.threat.copy(from);
    if (this.state !== 'flee') this.startle = rand(0.08, 0.5);
    this.state = 'flee'; this.timer = rand(6, 11);
  }

  /** Punched by the player; `knock` puts them down whatever their health. Returns true if knocked down. */
  punched(dir: THREE.Vector3, dmg: number, knock = false) {
    if (!this.upright) return false;
    if (this.state === 'fight' && !knock && this.punchLand <= 0 && this.guardT <= 0 && Math.random() < 0.3 - 0.15 * this.nerve) { // saw it coming
      this.health -= dmg * 0.2; this.guardT = 0.5; this.humanoid.setUpper('Guard', 0.07); this.shove.addScaledVector(dir, 0.8); return false;
    }
    this.health -= dmg;
    if (knock || this.health <= 35) {
      this.ragdoll(dir.clone().multiplyScalar(2.5), dir.clone().multiplyScalar(110).setY(40));
      return true;
    }
    const hard = dir.length() > 1.3; this.humanoid.play(hard ? 'Hit_Back' : Math.random() < 0.5 ? 'Hit_Head' : 'Hit_Chest', 0.05, { once: true, restart: true, speed: hard ? 1.25 : 1.2 }); this.humanoid.gait.set.idle = 'Fight_Idle';
    this.vel.copy(dir).setY(0).multiplyScalar(hard ? 2.6 : 1.9); this.humanoid.yaw = Math.atan2(-dir.x, -dir.z); // back a step, facing whoever did it
    this.punchLand = 0; this.state = 'hit'; this.timer = hard ? 0.62 : 0.45;
    return false;
  }

  ragdoll(velocity: THREE.Vector3, impulse?: THREE.Vector3, at?: THREE.Vector3) {
    if (!this.upright) return; this.doing = null; this.humanoid.holds(null);
    this.humanoid.update(0);
    this.body.setEnabled(false);
    this.humanoid.goRagdoll(velocity, impulse, at);
    this.state = this.health <= 0 ? 'down' : 'ragdoll';
    this.timer = 0;
  }

  private getUp() {
    const p = this.humanoid.recover(); this.body.setEnabled(true); this.body.teleport(new THREE.Vector3(p.x, 0.1, p.z)); this.humanoid.root.position.copy(this.body.feet); this.humanoid.grounded = false; this.vel.set(0, 0, 0);
    this.health = Math.max(this.health, 40); this.falls++; this.after = this.reply; this.state = 'getup'; this.timer = (this.humanoid.clip('Get_Up')?.duration ?? 1.2) / 1.15; this.humanoid.update(0);
  }
  /** Knocked off their stride, not off their feet. */
  stagger(dir: THREE.Vector3, hard: number) {
    if (!this.upright || this.state === 'getup') return; this.humanoid.play('Hit_Chest', 0.06, { once: true, restart: true, speed: 1.2 }); this.shove.addScaledVector(dir, Math.min(3, hard * 0.6)); if (this.state === 'walk' || this.state === 'idle') { this.seen = 2; this.looks = true; }
  }

  dispose() {
    this.crew?.drop(this); this.state = 'gone';
    this.humanoid.dispose();
    this.body.dispose();
  }
}
