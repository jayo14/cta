import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import { skinTone } from '../actors/NPC';
import { dressForConvocation, GRADUAND, OFFICIAL, type GownLook } from '../actors/Gown';
import { loadLaptop, openLaptop } from '../actors/Laptops';
import { MOVE_SETS } from '../anim/MoveSets';
import { solveLimb } from '../anim/Restyle';
import type { ClipName } from '../anim/AnimLibrary';
import type { Physics } from '../physics/Physics';
import type { FollowCamera } from '../render/FollowCamera';
import { clapHands, nod, type Mood } from '../world/Audience';
import { ConvocationHall, HALL, rowZ, seatX, type Screen } from '../world/ConvocationHall';
import { clamp, wrapAngle } from './math';

type P3 = [number, number, number];
/** Where somebody is in a shot. `face`: degrees, 0 looks down the hall, 180 at the stage. */
interface Mark {
  at: P3; face?: number; clip?: ClipName; speed?: number;
  /** walks here at `pace` m/s, starting after `wait` s */
  to?: P3; pace?: number; wait?: number;
  /** gets up after this many seconds */
  rise?: number;
  hands?: 'clap' | 'shake' | 'point' | 'file' | 'type' | 'eat'; reach?: P3;
  /** turns the head to this point, or to this person */
  look?: P3 | string;
}
interface Cue { from: P3; to?: P3; look: P3; lookTo?: P3; fov: number; secs?: number; screen?: Screen; crowd?: [Mood, number?]; dim?: number; doors?: boolean; empty?: boolean; props?: string[]; claps?: number; /** light on the faces, from beside the camera (0 none, 1 usual) */ fill?: number; cast: Record<string, Mark> }

const UP = HALL.up, FRONT = seatX(0);
/** seated: the figure's origin goes below the cushion */
const sit = (x: number, y: number, z: number, face = 180, o: Partial<Mark> = {}): Mark => ({ at: [x, y, z], face, clip: 'Sitting_Idle_Loop', ...o });
const COLE = sit(FRONT, 0, rowZ(0)), CHAIRS = { left: sit(-1.75, UP, -12.93, 0), mid: sit(0, UP, -12.93, 0), right: sit(1.75, UP, -12.93, 0) };
const PANEL = { Chair: { ...CHAIRS.left, hands: 'file' as const, look: 'you' }, 'Mr. Lucas': { ...CHAIRS.mid, hands: 'file' as const, look: 'you' }, Registrar: { ...CHAIRS.right, hands: 'file' as const, look: 'you' } };

/** The shots, by name. `you` is the lead and `pal` the other one. Every shot stays on the same side of the aisle, so nobody seems to turn round between cuts. */
export const CUES: Record<string, Cue> = {
  wide: { from: [-9.6, 6.5, 12.2], to: [-8, 5.4, 9.4], look: [0.6, 2, -9], fov: 52, secs: 8, screen: 'title', crowd: ['clap', 0.55], claps: 0.5, cast: { Registrar: { at: [5.1, UP, -11.35], face: 0, clip: 'Idle_Talking_Loop' }, Chair: PANEL.Chair, 'Mr. Lucas': PANEL['Mr. Lucas'], 'Dr. Cole': COLE, you: { at: [-0.35, 0, 9], to: [-0.35, 0, 0], pace: 1.15, face: 180 }, pal: { at: [0.5, 0, 9.5], to: [0.5, 0, 0.5], pace: 1.15, face: 180 } } },
  aisle: { from: [0.55, 1.62, -4.2], to: [0.4, 1.58, -5.6], look: [-0.25, 1.42, 1], lookTo: [-0.2, 1.42, -1.4], fov: 32, secs: 5, crowd: ['sit'], cast: { you: { at: [-0.35, 0, 1.6], to: [-0.35, 0, -3.4], pace: 1.0, face: 180 }, pal: { at: [0.5, 0, 2.3], to: [0.5, 0, -2.7], pace: 1.0, face: 180, look: [-3, 1.4, -4] } } },
  cole: { from: [-0.75, 1.5, -8.1], to: [-0.45, 1.42, -7.95], look: [1.2, 1.12, -6.1], fov: 38, secs: 6, crowd: ['sit'], cast: { 'Dr. Cole': { ...COLE, look: 'you' }, you: { at: [0.35, 0, -5.75], face: 118, look: 'Dr. Cole' } } },
  panel: { from: [-3.0, 2.7, -9.3], to: [-2.5, 2.6, -9.7], look: [0.1, 1.98, -12.9], fov: 36, secs: 6, props: ['file'], cast: PANEL },
  choice: { from: [-1.5, 1.72, -8.2], to: [-1.25, 1.68, -8.0], look: [0.35, 1.38, -6], fov: 36, secs: 12, crowd: ['sit'], cast: { you: { at: [-0.1, 0, -6.35], face: 172, look: [-0.4, 2.2, -12.9] }, 'Dr. Cole': { ...COLE, look: 'you' }, pal: { at: [0.62, 0, -4.4], face: 180, look: 'you' } } },

  // his money
  'deal-hand': { from: [-0.9, 1.5, -8.5], to: [-0.6, 1.5, -8.3], look: [0.75, 1.32, -6.35], fov: 34, secs: 6, crowd: ['clap', 0.8], claps: 0.7, cast: { 'Dr. Cole': { at: [1.28, 0, -6.75], face: -82, hands: 'shake', reach: [0.62, 1.06, -6.72], look: 'you', clip: 'Idle_Loop' }, you: { at: [-0.02, 0, -6.6], face: 94, hands: 'shake', reach: [0.6, 1.06, -6.7], look: 'Dr. Cole' } } },
  'deal-name': { from: [4.2, 2.5, 0.4], to: [3.2, 2.4, -1.6], look: [-0.4, 3.1, -13], fov: 44, secs: 7, screen: 'name', crowd: ['clap', 0.95], claps: 1, cast: { you: { at: [-4.4, UP, -10.2], to: [-0.4, UP, -10.4], pace: 0.95, face: 90 }, Chair: { at: [0.7, UP, -10.6], face: -90, hands: 'shake', reach: [0.05, UP + 1.02, -10.5], clip: 'Idle_Loop' }, 'Mr. Lucas': PANEL['Mr. Lucas'], Registrar: { at: [5.1, UP, -11.35], face: 0, clip: 'Idle_Talking_Loop' } } },
  'deal-jide': { from: [-9.2, 1.35, 7.7], to: [-9.35, 1.3, 7.95], look: [-9.6, 1.0, 10.2], fov: 38, secs: 7, screen: 'welcome', crowd: ['sit'], fill: 1.7, cast: { Jide: sit(-10.25, 0, 10.2, 90, { look: 'Fresher', clip: 'Sitting_Idle_Loop', hands: 'point', reach: [-9.55, 0.98, 10.1] }), Fresher: sit(-8.95, 0, 10.2, -90, { hands: 'eat', look: 'Jide' }) } },

  // the big screen
  'rev-laptop': { from: [6.7, 2.95, -9.5], to: [6.45, 2.9, -9.7], look: [4.2, 2.5, -12], fov: 46, secs: 5, screen: 'title', crowd: ['sit'], props: ['laptop'], cast: { you: { at: [5.1, UP, -11.36], face: 0, hands: 'type' }, 'Mr. Lucas': PANEL['Mr. Lucas'], Chair: PANEL.Chair } },
  'rev-screen': { from: [0.4, 1.85, 1.6], to: [0.2, 1.8, 0.2], look: [0, 3.5, -15], fov: 46, secs: 6, screen: 'messages', crowd: ['film', 0.7], cast: { you: { at: [5.1, UP, -11.36], face: -15 }, 'Mr. Lucas': { ...CHAIRS.mid, look: [0, 5, -16] }, Chair: { ...CHAIRS.left, look: [0, 5, -16] } } },
  'rev-cole': { from: [3.3, 1.72, -8.85], to: [3.0, 1.68, -8.7], look: [1.25, 1.42, -6.75], fov: 34, secs: 5, screen: 'messages', crowd: ['film', 0.8], cast: { 'Dr. Cole': { at: [1.3, 0, -6.85], face: 142, clip: 'Idle_Loop', hands: 'point', reach: [2.3, 1.3, -7.25], look: [4.4, 2.6, -11] } } },
  'rev-fall': { from: [-0.9, 1.2, 7.4], to: [-0.8, 1.2, 8.3], look: [0.1, 1.35, 0], lookTo: [0.1, 1.35, 3], fov: 38, secs: 6, screen: 'messages', crowd: ['film', 0.85], doors: true, cast: { 'Dr. Cole': { at: [0, 0, -2], to: [0, 0, 5.6], pace: 1.05, face: 0, look: [0, 0.4, 9] }, Guard1: { at: [-0.62, 0, -2.3], to: [-0.62, 0, 5.3], pace: 1.05, face: 0 }, Guard2: { at: [0.62, 0, -2.3], to: [0.62, 0, 5.3], pace: 1.05, face: 0 } } },
  'rev-paper': { from: [2.5, 2.9, -7.3], to: [2.2, 2.8, -7.6], look: [-0.5, 3.9, -14.5], fov: 47, secs: 6, screen: 'paper', crowd: ['film', 0.6], cast: { Dare: { at: [1.1, UP, -9.75], face: 178, look: [0, 5, -16] }, 'Mr. Lucas': { ...CHAIRS.mid, look: 'Dare' }, Chair: { ...CHAIRS.left, look: 'Dare' }, Registrar: { ...CHAIRS.right, look: 'Dare' } } },
  'rev-dare': { from: [0.35, 2.68, -11.75], to: [0.5, 2.68, -11.55], look: [1.1, 2.56, -9.8], fov: 27, secs: 5, screen: 'paper', crowd: ['film', 0.6], cast: { Dare: { at: [1.1, UP, -9.8], face: 200, look: [0.35, 2.75, -11.75] } } },
  'rev-out': { from: [0, 1.75, 3.2], to: [0, 1.75, 4.4], look: [0, 1.4, 14], fov: 34, secs: 7, screen: 'off', crowd: ['sit'], doors: true, dim: 0.8, cast: { Dare: { at: [0, 0, 6.4], to: [0, 0, 13.4], pace: 1.0, face: 0 } } },

  // the panel, together
  'tog-lucas': { from: [-1.35, 2.42, -10.9], to: [-1.15, 2.4, -11.1], look: [0, 2.13, -12.95], fov: 31, secs: 5, props: ['file'], cast: { ...PANEL, 'Mr. Lucas': { ...CHAIRS.mid, look: [-0.95, 2.35, -10.4], hands: 'file' } } },
  'tog-dare': { from: [-1.5, 2.5, -12.05], to: [-1.36, 2.46, -11.95], look: [-0.66, 2.16, -10.45], fov: 34, secs: 5, crowd: ['sit'], cast: { Dare: sit(-0.72, UP, -10.45, 180, { look: [0, 2.35, -13] }), Favour: sit(0.72, UP, -10.45, 180, { look: 'Dare' }) } },
  'tog-favour': { from: [1.5, 2.5, -12.05], to: [1.36, 2.46, -11.95], look: [0.66, 2.1, -10.45], fov: 34, secs: 5, crowd: ['sit'], cast: { Dare: sit(-0.72, UP, -10.45, 180, { look: 'Favour' }), Favour: sit(0.72, UP, -10.45, 180, { look: [0, 2.35, -13] }) } },
  'tog-muna': { from: [-0.9, 1.6, -8.75], to: [-1.1, 1.66, -8.45], look: [-2.1, 1.22, -6.1], fov: 35, secs: 5, crowd: ['sit'], cast: { Muna: sit(-seatX(1), 0, rowZ(0), 180, { rise: 0.35, look: [-0.6, 2.2, -13] }) } },
  'tog-girls': { from: [0.1, 3.0, -9.9], to: [0.05, 2.85, -9.1], look: [-0.1, 1.2, -4.6], fov: 48, secs: 6, crowd: ['sit'], cast: { Muna: { at: [-seatX(1), 0, rowZ(0) - 0.4], face: 180, clip: 'Idle_Loop' }, Girl1: sit(seatX(0), 0, rowZ(0), 180, { rise: 0.5 }), Girl2: sit(-seatX(2), 0, rowZ(1), 180, { rise: 1.6 }), Girl3: sit(seatX(2), 0, rowZ(1), 180, { rise: 2.4 }), Girl4: sit(-seatX(0), 0, rowZ(2), 180, { rise: 3.1 }) } },
  'tog-cole': { from: [0.1, 1.35, -8.0], to: [0.35, 1.25, -7.7], look: [FRONT, 0.62, -6.2], fov: 34, secs: 6, crowd: ['sit'], doors: true, props: ['cap'], cast: { empty: { at: [FRONT, 0, rowZ(0)] } } },
  'tog-names': { from: [-2.6, 2.3, -4.0], to: [-1.8, 2.45, -5.7], look: [0.05, 3.25, -12.4], fov: 45, secs: 8, screen: 'three', crowd: ['rise'], claps: 1, fill: 1.6, cast: { Dare: { at: [-0.95, UP, -9.85], face: -6 }, Favour: { at: [0, UP, -9.75], face: -6 }, Bright: { at: [0.95, UP, -9.85], face: -6 }, 'Mr. Lucas': { at: [-2.4, UP, -10.5], face: 40, hands: 'clap', clip: 'Idle_Loop' }, Registrar: { at: [5.1, UP, -11.35], face: 0, clip: 'Idle_Talking_Loop' } } },
  femi: { from: [-2.0, 1.62, -8.85], to: [-2.15, 1.6, -8.6], look: [-2.72, 1.38, -6.5], fov: 33, secs: 6, crowd: ['stand'], claps: 0.6, cast: { Femi: { at: [-seatX(2), 0, rowZ(0) - 0.3], face: 172, hands: 'clap', clip: 'Idle_Loop', look: [-0.8, 2.3, -9.9] } } },

  // afterwards
  chef: { from: [1.6, 3.2, 5.2], to: [0.9, 2.7, 1.6], look: [-0.9, 1.5, -9.2], fov: 40, secs: 9, screen: 'off', empty: true, dim: 0.5, props: ['pot'], cast: { Chef: sit(-1.1, UP - 0.44, -9.05, 0, { look: [-0.45, 1.2, -9.2] }), you: { at: [0.6, 0, -3.6], to: [0.1, 0, -6.2], pace: 0.8, face: 185, look: 'Chef' } } },
  'chef-choice': { from: [1.5, 1.95, -6.5], to: [1.3, 1.92, -6.7], look: [-0.62, 1.52, -9.1], fov: 34, secs: 12, screen: 'off', empty: true, dim: 0.42, props: ['pot'], cast: { Chef: sit(-1.1, UP - 0.44, -9.05, 0, { look: [0.7, 1.7, -6.4] }) } },
  'chef-plate': { from: [1.7, 1.9, -6.3], to: [1.4, 1.9, -6.6], look: [-0.45, 1.5, -9.1], fov: 34, secs: 8, screen: 'off', empty: true, dim: 0.5, props: ['pot'], cast: { Chef: sit(-1.1, UP - 0.44, -9.05, 0, { hands: 'eat', look: [-0.4, 1.3, -8.9] }), you: sit(0.2, UP - 0.44, -9.05, 0, { hands: 'eat', look: 'Chef' }) } },
  'chef-alone': { from: [2.4, 2.4, 4.4], to: [2.8, 2.9, 7.4], look: [-0.7, 1.6, -9.2], fov: 38, secs: 8, screen: 'off', empty: true, dim: 0.36, props: ['pot'], cast: { Chef: sit(-1.1, UP - 0.44, -9.05, 0, { look: [-0.45, 1.1, -9.1] }), you: { at: [0.35, 0, 0.6], to: [0.35, 0, 6.8], pace: 1.0, face: 0 } } },
};

const NPC = '/assets/characters/npc/';
/** Everybody with a part in it: body, height, shirt and gown. */
const PARTS: Record<string, { model: string; height: number; shirt?: number; gown?: GownLook; bare?: boolean }> = {
  'Dr. Cole': { model: 'man_Suit', height: 1.81, gown: OFFICIAL }, Chair: { model: 'man_Suit', height: 1.76, gown: OFFICIAL }, Registrar: { model: 'woman_Suit', height: 1.68, gown: OFFICIAL },
  'Mr. Lucas': { model: 'man_Farmer', height: 1.73, shirt: 0x8d8a7d }, Bright: { model: 'man_Casual2', height: 1.74, gown: GRADUAND }, Muna: { model: 'woman_Formal', height: 1.64, gown: GRADUAND }, Jide: { model: 'man_Casual', height: 1.79, gown: GRADUAND, bare: true },
  Femi: { model: 'man_Suit', height: 1.75 }, Chef: { model: 'man_Worker', height: 1.72, shirt: 0x8a5a2b }, Fresher: { model: 'woman_Adventurer', height: 1.6, shirt: 0xd9a420 }, Guard1: { model: 'man_Swat', height: 1.82, shirt: 0x24324a }, Guard2: { model: 'man_Swat', height: 1.8, shirt: 0x24324a },
  Girl1: { model: 'woman_Casual', height: 1.65, gown: GRADUAND }, Girl2: { model: 'woman_Punk', height: 1.68, gown: GRADUAND }, Girl3: { model: 'woman_Adventurer', height: 1.63, gown: GRADUAND }, Girl4: { model: 'woman_Casual', height: 1.67, gown: GRADUAND },
};
const LEADS = { Dare: ['male', 1.78], Favour: ['female', 1.68] } as const;
const v3 = (p: P3) => new THREE.Vector3(...p);

/** Plays the convocation inside its hall, one named shot at a time. The story says which. */
export class Convocation {
  private people = new Map<string, Humanoid>();
  private props = new Map<string, THREE.Object3D>();
  private spoons: THREE.Object3D[] = [];
  /** one lamp that follows the camera from shot to shot, as a film crew's would */
  private fill = new THREE.SpotLight(0xffeedb, 0, 0, 0.75, 1, 0);
  private now: Cue = CUES.wide;
  private t = 0;
  /** how loud the applause should be, 0..1 */
  claps = 0;

  constructor(readonly hall: ConvocationHall, private physics: Physics, private cam: FollowCamera, private lead: 'male' | 'female') {}

  async build(scene: THREE.Scene, full: number) {
    await this.hall.build(scene, full);
    const add = async (name: string, url: string, height: number, shirt?: number, gown?: GownLook, moves?: 'male' | 'female') => {
      const h = new Humanoid(this.physics); if (!(await h.init(url, height, shirt === undefined ? undefined : new THREE.Color(shirt), moves ? undefined : skinTone(), !moves, moves ? MOVE_SETS[moves] : undefined))) return;
      h.root.visible = false; this.people.set(name, h); return gown ? () => dressForConvocation(h, gown, true) : undefined;
    };
    const dress = await Promise.all([...Object.entries(LEADS).map(([n, [g, h]]) => add(n, `/assets/characters/protagonist/${g}.glb`, h, undefined, GRADUAND, g)),
      ...Object.entries(PARTS).map(([n, p]) => add(n, `${NPC}${p.model}.glb`, p.height, p.shirt, p.gown && (p.bare ? { ...p.gown, cap: false } : p.gown)))]);
    for (const d of dress) d?.(); for (const h of this.people.values()) this.hall.group.add(h.root);
    // the few things people handle
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.85 }), black = new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 0.6 });
    const pot = new THREE.Group(), mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: P3, r: P3 = [0, 0, 0]) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; pot.add(o); return o; };
    mesh(new THREE.CylinderGeometry(0.16, 0.145, 0.19, 28, 1, true), Object.assign(steel.clone(), { side: THREE.DoubleSide }), [0, 0.095, 0]); mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.012, 28), new THREE.MeshStandardMaterial({ color: 0xb4471b, roughness: 0.6 }), [0, 0.13, 0]); mesh(new THREE.TorusGeometry(0.16, 0.006, 6, 28), steel, [0, 0.19, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) { mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 14), black, [s * 0.18, 0.15, 0], [Math.PI / 2, 0, 0]); mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.24, 6), steel, [s * 0.07, 0.24, 0.03], [0.3, 0, -s * 0.5]); }
    mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.02, 28), steel, [0.36, 0.012, -0.14]); pot.position.set(-0.45, UP, -9.42); this.props.set('pot', pot);
    const m = await loadLaptop('tinka').catch(() => null); if (m) { const l = openLaptop(m, 'tinka', 105); l.position.set(5.1, UP + 1.13, -11.0); l.rotation.set(0.22, Math.PI, 0); this.props.set('laptop', l); }
    const cole = this.people.get('Dr. Cole')?.map.head?.getObjectByName('cap') as THREE.Mesh | undefined; if (cole) { const c = new THREE.Mesh(cole.geometry, cole.material); c.position.set(FRONT, 0.49, rowZ(0) - 0.02); c.rotation.set(0.05, 0.5, 0.04); c.castShadow = true; this.props.set('cap', c); }
    const file = new THREE.Group(), manila = new THREE.MeshStandardMaterial({ color: 0xc9a56a, roughness: 0.9 }), sheet = new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.95 });
    for (const [w, h, d, x, y, m2, r] of [[0.47, 0.004, 0.32, 0, 0, manila, 0], [0.21, 0.012, 0.29, -0.115, 0.008, sheet, 0.02], [0.21, 0.006, 0.29, 0.115, 0.005, sheet, -0.03]] as const) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m2); o.position.set(x, y, 0); o.rotation.y = r; o.castShadow = o.receiveShadow = true; file.add(o); } file.position.set(0, UP + 0.8, -12.52); this.props.set('file', file);
    for (let i = 0; i < 2; i++) { const g = new THREE.Group(), bowl = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 6).scale(0.8, 0.35, 1.25), steel), stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.004, 0.13, 6).rotateX(Math.PI / 2), steel); stem.position.z = -0.08; g.add(bowl, stem); g.visible = false; this.hall.group.add(g); this.spoons.push(g); }
    for (const p of this.props.values()) { p.visible = false; this.hall.group.add(p); }
    this.hall.group.add(this.fill, this.fill.target);
  }

  /** the lead's own name, whichever part of a shot asks for `you` or `pal` */
  private who(k: string) { const me = this.lead === 'male' ? 'Dare' : 'Favour'; return k === 'you' ? me : k === 'pal' ? (me === 'Dare' ? 'Favour' : 'Dare') : k; }

  cut(id: string) {
    const c = CUES[id]; if (!c) return; this.now = c; this.t = 0; const cast = Object.entries(c.cast);
    this.hall.dim(c.dim ?? 1); this.hall.doors(!!c.doors); if (c.screen) this.hall.show(c.screen, this.lead);
    this.hall.audience.group.visible = !c.empty; this.claps = c.claps ?? 0;
    if (c.crowd) this.hall.audience.set(c.crowd[0], c.crowd[1] ?? 1, (s) => cast.some(([, m]) => Math.hypot(m.at[0] - s.x, m.at[2] - s.z) < 0.5 && m.at[1] < 0.3));
    for (const p of this.props) p[1].visible = !!c.props?.includes(p[0]);
    const a = v3(c.from), b = v3(c.look), side = b.clone().sub(a).cross(new THREE.Vector3(0, 1, 0)).normalize(); // up and to one side of the camera, so faces keep their shape
    this.fill.position.copy(a).addScaledVector(side, -1.1).add(new THREE.Vector3(0, 0.75, 0)); this.fill.target.position.copy(b); this.fill.intensity = 1.95 * (c.fill ?? (c.fov < 41 ? 1 : 0.35));
    for (const h of this.people.values()) h.root.visible = false;
    for (const [k, m] of cast) {
      const h = this.people.get(this.who(k)); if (!h) continue;
      h.root.visible = true; h.root.position.set(...m.at); h.yaw = ((m.face ?? 0) * Math.PI) / 180;
      h.play(m.to && !m.wait ? 'Walk_Loop' : m.clip ?? 'Idle_Loop', 0, { restart: true, speed: m.to ? (m.pace ?? 1) / (h.pace?.walk ?? 1.35) : m.speed ?? 1 }); h.mixer.setTime(Math.random() * 2);
    }
    this.pose(0);
  }

  private pose(dt: number) {
    let spoon = 0; for (const o of this.spoons) o.visible = false;
    this.t += dt; const c = this.now, t = this.t, k = clamp(t / (c.secs ?? 6), 0, 1), e = k * k * (3 - 2 * k) * 0.6 + k * 0.4;
    this.cam.photo = { pos: v3(c.from).lerp(v3(c.to ?? c.from), e).add(this.hall.origin), look: v3(c.look).lerp(v3(c.lookTo ?? c.look), e).add(this.hall.origin), fov: c.fov };
    const cast = Object.entries(c.cast);
    for (const [name, m] of cast) {
      const h = this.people.get(this.who(name)); if (!h?.ready) continue; const p = h.root.position;
      if (m.to) { // walk the line, then stand
        const a = v3(m.at), b = v3(m.to), gone = Math.max(0, t - (m.wait ?? 0)) * (m.pace ?? 1), far = a.distanceTo(b), f = Math.min(1, gone / far); p.lerpVectors(a, b, f);
        const d = Math.atan2(b.x - a.x, b.z - a.z); h.yaw = f < 1 ? d : h.yaw + wrapAngle(((m.face ?? 0) * Math.PI) / 180 - h.yaw) * Math.min(1, dt * 4);
        if (f >= 1) h.play(m.clip ?? 'Idle_Loop', 0.35);
      }
      if (m.rise !== undefined && t > m.rise) { const r = clamp((t - m.rise) / 0.9, 0, 1), back = ((m.face ?? 0) * Math.PI) / 180, s = r * r * (3 - 2 * r) * 0.4; h.play('Idle_Loop', 0.9); p.set(m.at[0] + Math.sin(back) * s, m.at[1], m.at[2] + Math.cos(back) * s); }
      h.update(dt);
      if (m.look) this.turnHead(h, m.look);
      if (m.hands) this.hands(h, m, t);
      if (m.hands === 'eat') { const o = this.spoons[spoon++], hand = h.map.handR!.getWorldPosition(new THREE.Vector3()), mouth = h.map.head!.getWorldPosition(new THREE.Vector3()); o.visible = true; hand.add(new THREE.Vector3(0.02, 0.03, 0.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw)); this.hall.group.worldToLocal(hand); this.hall.group.worldToLocal(mouth); o.position.copy(hand).lerp(mouth, 0.28); o.lookAt(this.hall.group.localToWorld(mouth.setY(mouth.y - 0.02))); }
    }
  }

  private turnHead(h: Humanoid, at: P3 | string) {
    let to: THREE.Vector3; if (typeof at === 'string') { const o = this.people.get(this.who(at)); if (!o?.map.head || !o.root.visible) return; to = o.map.head.getWorldPosition(new THREE.Vector3()); } else to = v3(at).add(this.hall.origin);
    const from = h.map.head!.getWorldPosition(new THREE.Vector3()), d = to.sub(from), flat = Math.hypot(d.x, d.z) || 1;
    nod(h, clamp(-Math.atan2(d.y, flat), -0.45, 0.45), clamp(wrapAngle(Math.atan2(d.x, d.z) - h.yaw), -1.1, 1.1));
  }

  private hands(h: Humanoid, m: Mark, t: number) {
    const { upperarmL, forearmL, handL, upperarmR, forearmR, handR, spine3, head } = h.map; if (!upperarmL || !forearmL || !handL || !upperarmR || !forearmR || !handR || !spine3 || !head) return;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw), own = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(q).add(h.root.getWorldPosition(new THREE.Vector3())), dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(q);
    const left = (to: THREE.Vector3) => solveLimb(upperarmL, forearmL, handL, to, dir(0.7, -1, -0.3)), right = (to: THREE.Vector3) => solveLimb(upperarmR, forearmR, handR, to, dir(-0.7, -1, -0.3)); h.root.updateMatrixWorld(true);
    if (m.hands === 'clap') clapHands(h, 0.02 + 0.17 * (0.5 + 0.5 * Math.sin(t * 19)));
    if (m.hands === 'shake' && m.reach) right(v3(m.reach).add(this.hall.origin).add(new THREE.Vector3(0, Math.sin(Math.min(t, 1.6) * 11) * 0.035 * (t < 1.6 ? 1 : 0), 0)));
    if (m.hands === 'point' && m.reach) right(v3(m.reach).add(this.hall.origin).add(new THREE.Vector3(0, Math.sin(t * 7) * 0.05, 0)));
    if (m.hands === 'file') { left(own(0.18, 0.83, 0.27)); right(own(-0.14, 0.83 + 0.012 * Math.max(0, Math.sin(t * 2.2)), 0.29)); }
    if (m.hands === 'type') { left(own(0.09, 1.17, 0.36 + 0.012 * Math.sin(t * 15))); right(own(-0.09, 1.17, 0.36 + 0.012 * Math.sin(t * 13 + 1))); }
    if (m.hands === 'eat') { const u = 0.5 - 0.5 * Math.cos(t * 1.9), mouth = head.getWorldPosition(new THREE.Vector3()).add(dir(-0.07, -0.02, 0.2)); right(own(-0.16, 0.74, 0.38).lerp(mouth, u)); left(own(0.17, 0.62, 0.3)); }
  }

  update(dt: number) { this.hall.update(dt); this.pose(dt); }
  dispose() { for (const h of this.people.values()) h.dispose(); for (const p of this.props.values()) p.removeFromParent(); this.people.clear(); this.props.clear(); this.hall.dispose(); this.cam.photo = null; }
}
