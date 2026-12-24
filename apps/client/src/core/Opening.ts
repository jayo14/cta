import { LOGO } from '../ui/logo';
import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import type { Player } from '../actors/Player';
import type { FollowCamera } from '../render/FollowCamera';
import type { Environment } from '../render/Environment';
import type { Physics } from '../physics/Physics';
import type { Audio } from './Audio';
import { makeSaloon } from '../vehicles/VehicleModels';
import { SPECS } from '../vehicles/Vehicle';
import { OPENINGS, PEOPLE, sceneAt, type P3, type Scene, type Who } from '../gameplay/Openings';

/** What a scene needs from the game. `gate` is the gate's root (its +z points into the campus); `mirror` is -1 when its local x runs right to left. */
export interface Stage {
  physics: Physics; scene: THREE.Scene; gate: THREE.Object3D; mirror: number; player: Player; cam: FollowCamera; env: Environment; audio: Audio; gender: 'male' | 'female';
}

/** The game lifts exposure at night so you can find your way; the scene wants faces in shadow. */
const NIGHT_EXPOSURE = 0.42;

/** Red-and-blue plaid "Ghana-must-go" bag with its handles; the origin is the grip. */
function makeBag() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  g.fillStyle = '#efebe0'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 32) { g.fillStyle = 'rgba(200,30,40,.6)'; g.fillRect(i, 0, 12, 128); g.fillRect(0, i, 128, 12); g.fillStyle = 'rgba(30,60,160,.55)'; g.fillRect(i + 18, 0, 6, 128); g.fillRect(0, i + 18, 128, 6); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const bag = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ map, roughness: 0.7 }), strap = new THREE.MeshStandardMaterial({ color: 0x9c1f28, roughness: 0.8 });
  // a stuffed box: sides bellied out, top pulled in to the zip
  const box = new THREE.BoxGeometry(0.24, 0.36, 0.52, 5, 6, 8), p = box.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.18, z = p.getZ(i) / 0.26; p.setX(i, p.getX(i) * (1.12 - 0.2 * y * y - 0.2 * z * z - Math.max(0, y) * 0.24)); p.setZ(i, p.getZ(i) * (1.03 - 0.07 * y * y)); }
  box.computeVertexNormals();
  const body = new THREE.Mesh(box, cloth); body.position.y = -0.33; body.castShadow = true; bag.add(body);
  for (const x of [-0.045, 0.045]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.011, 5, 14, Math.PI), strap); h.rotation.y = Math.PI / 2; h.position.set(x, -0.155, 0); h.scale.y = 1.2; bag.add(h); }
  return bag;
}

/** Plays an opening scene in the live world: camera, people, the car and lights of the night part, cards, captions and sounds. */
export class Opening {
  private t = 0;
  private shot = -1;
  private shotT = 0;
  private part = -1;
  private script: Scene;
  private people = new Map<Who, Humanoid>();
  private alive = true;
  private el = document.createElement('div');
  private line: unknown = undefined;
  private yaw: number;
  private night?: { root: THREE.Group; car: THREE.Group; bag: THREE.Group; tail: THREE.PointLight; side: THREE.SpotLight; torch: THREE.SpotLight; bulb: THREE.Mesh };
  private startHour: number;
  private exposure: number;

  constructor(private s: Stage) {
    this.script = OPENINGS[s.gender]; this.startHour = s.env.time; this.exposure = s.env.tune.exp;
    const f = new THREE.Vector3(0, 0, 1).transformDirection(s.gate.matrixWorld); this.yaw = Math.atan2(f.x, f.z);
    const used = new Set(this.script.shots.flatMap((x) => Object.keys(x.cast ?? {})) as Who[]);
    for (const who of used) {
      const o = PEOPLE[who], h = new Humanoid(s.physics); h.root.visible = false; this.people.set(who, h);
      void h.init(`/assets/characters/npc/${o.model}.glb`, o.height, o.shirt === null ? undefined : new THREE.Color(o.shirt), new THREE.Color(0x4a2c1a)).then((ok) => { if (ok && this.alive) s.scene.add(h.root); else h.dispose(); });
    }
    this.buildNight();
    s.player.scripted = true;
    this.el.id = 'scene';
    this.el.innerHTML = `<div class="card"><div><b></b><span></span></div></div><div class="bar top"></div><div class="bar bottom"><div class="cap"></div><div class="skip"><kbd>Enter</kbd> Skip</div></div><div class="title">${LOGO}</div>`;
    document.body.append(this.el); document.body.classList.add('in-scene');
    requestAnimationFrame(() => this.el.classList.add('on'));
  }

  /** The car, bag and lights exist from the first frame, so their shaders compile behind the first card. */
  private buildNight() {
    const root = new THREE.Group(), car = new THREE.Group(), m = makeSaloon(0x15171b, 'full', 40), spec = SPECS.saloon;
    car.add(m.body); m.wheels.forEach((w, i) => { w.position.set(spec.wheels[i].x, -0.335, spec.wheels[i].z); car.add(w); });
    for (const l of m.taillights) (l.material as THREE.MeshStandardMaterial).emissiveIntensity = 7;
    for (const l of m.headlights) (l.material as THREE.MeshStandardMaterial).emissiveIntensity = 3;
    const tail = new THREE.PointLight(0xff4a30, 0, 11, 1.4); tail.position.set(0, 0.35, -2.75); car.add(tail); // behind the lamps; the car faces +z
    const side = new THREE.SpotLight(0x86b4e0, 0, 24, 0.6, 0.7, 1.6); side.position.copy(this.world([11, 3.4, -6.5])); side.target.position.copy(this.world([4.9, 1, -11.2]));
    const torch = new THREE.SpotLight(0xe6efff, 0, 40, 0.2, 0.55, 1.3);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 18, 21) }));
    const bag = makeBag();
    root.add(car, side, side.target, torch, torch.target, bulb, bag); this.s.scene.add(root);
    this.night = { root, car, bag, tail, side, torch, bulb };
  }
  private endNight() { if (this.night) { this.s.scene.remove(this.night.root); this.night = undefined; } }

  private world(p: P3) { return new THREE.Vector3(p[0] * this.s.mirror, p[1], p[2]).applyMatrix4(this.s.gate.matrixWorld); }

  /** The night part has the forecourt to itself. */
  get empty() { return !!this.night; }

  /** Returns false when the scene has finished. */
  update(dt: number) {
    this.t += dt;
    const now = sceneAt(this.script, this.t); if (!now) return false;
    const { shot } = now, s = this.s;
    const cut = now.i !== this.shot; this.shot = now.i; if (cut) this.shotT = -1;
    if (cut) { // the clock belongs to the part of the scene, so a long stall can't carry night into day
      let part = now.i; while (this.script.shots[part].hour === undefined) part--; // the first shot always sets it
      if (part !== this.part) { this.part = part; s.env.time = this.script.shots[part].hour!; }
    }
    if (cut && s.env.time < 20 && s.env.time > 5) this.endNight();
    s.env.tune.exp = this.night ? NIGHT_EXPOSURE : this.exposure;
    for (const q of shot.sounds ?? []) if (q.t > this.shotT && q.t <= now.t && dt > 0) s.audio.play(q.name, q.volume, q.rate ?? 1);
    if (dt > 0) this.shotT = now.t;
    s.cam.photo = { pos: this.world(now.cam.at), look: this.world(now.cam.look), fov: now.cam.fov };

    const place = (h: Humanoid, a: NonNullable<typeof now.lead>) => {
      h.root.position.copy(this.world([a.x, 0, a.z])).y = 0.02; h.yaw = this.yaw + (a.face * Math.PI / 180) * s.mirror;
      if (cut || !h.current) h.play(a.clip as Parameters<Humanoid['play']>[0], 0, { speed: a.speed > 0.1 ? Math.min(a.speed / (a.clip === 'Sprint_Loop' ? 6 : h.pace?.walk ?? 1.1), 1.7) : 1, once: a.clip.startsWith('Fidget'), restart: true });
    };
    s.player.humanoid.root.visible = !!now.lead;
    if (now.lead) place(s.player.humanoid, now.lead);
    let holder: Humanoid | null = null;
    for (const [who, h] of this.people) {
      const a = now.cast[who]; h.root.visible = !!a && h.ready;
      if (!a || !h.ready) continue;
      place(h, a); h.update(dt); if (a.bag) holder = h;
    }

    const n = this.night;
    if (n) {
      n.car.visible = !!now.car; const L = shot.light ?? { tail: 0, side: 0, torch: 0 };
      if (now.car) { n.car.position.copy(this.world([now.car[0], 0.665, now.car[1]])); n.car.rotation.y = this.yaw + Math.PI; }
      n.tail.intensity = L.tail; n.side.intensity = L.side;
      const g = now.cast.guard, on = !!g && L.torch > 0;
      n.torch.intensity = on ? L.torch : 0; n.bulb.visible = on;
      if (g) { // the torch swings a little with each step
        const sway = Math.sin(this.t * 7) * 0.12; n.torch.position.copy(this.world([g.x + 0.28, 1.25 + sway * 0.2, g.z - 0.42])); n.bulb.position.copy(n.torch.position);
        n.torch.target.position.copy(this.world(now.car && now.car[1] < -15 ? [now.car[0], 0.9, now.car[1]] : [5.2 + sway, 1.25 + sway * 0.4, -11.6]));
      }
      n.bag.visible = !!holder;
      const hand = holder?.map.handR; if (hand && holder) { holder.root.updateMatrixWorld(true); hand.getWorldPosition(n.bag.position); n.bag.position.y -= 0.05; n.bag.rotation.set(0, holder.yaw, Math.sin(this.t * 5) * 0.03); }
    }

    if (now.line !== this.line) {
      this.line = now.line; const c = this.el.querySelector('.cap') as HTMLElement; c.replaceChildren();
      if (now.line) { if (now.line.who) { const b = document.createElement('b'); b.textContent = now.line.who; c.append(b); } c.append(now.line.text); }
      c.classList.toggle('on', !!now.line);
    }
    const card = this.el.querySelector('.card') as HTMLElement;
    if (cut) {
      card.classList.toggle('on', !!shot.card); card.classList.toggle('glow', !!shot.card?.glow);
      if (shot.card) { card.querySelector('b')!.textContent = shot.card.big; card.querySelector('span')!.textContent = shot.card.small ?? ''; }
    }
    if (shot.card) { // the words fade in, drift closer, and fade out before the cut
      const w = card.firstElementChild as HTMLElement, u = now.t / shot.secs;
      w.style.opacity = String(THREE.MathUtils.clamp(Math.min(now.t / 0.45, (shot.secs - 0.15 - now.t) / 0.45), 0, 1)); w.style.transform = `scale(${0.985 + 0.04 * u})`;
    }
    this.el.querySelector('.title')!.classList.toggle('on', !!shot.title && now.t > 3.6);
    return true;
  }

  /** nothing to do: the scene runs on the game's clock and stops with it */
  hold(_on: boolean) {}

  end() {
    this.alive = false; this.endNight(); this.s.env.tune.exp = this.exposure;
    if (this.s.env.time > 20 || this.s.env.time < 5) this.s.env.time = this.startHour; // skipped at night
    for (const h of this.people.values()) if (h.ready) { this.s.scene.remove(h.root); h.dispose(); }
    this.s.player.scripted = false; this.s.player.humanoid.root.visible = true; this.s.cam.photo = null;
    document.body.classList.remove('in-scene'); this.el.classList.remove('on'); this.el.querySelector('.card')!.classList.remove('on'); setTimeout(() => this.el.remove(), 700);
  }
}

/** Plays a finished film (FILMS in gameplay/Openings) full screen in place of a scene. `failed` means: play the scene after all. */
export class Film {
  readonly empty = false;
  failed = false;
  private over = false;
  private el = document.createElement('div');
  private video = document.createElement('video');

  constructor(src: string, volume: number) {
    this.el.id = 'scene'; this.el.className = 'on film';
    const v = this.video; v.src = src; v.playsInline = true; v.volume = Math.min(Math.max(volume, 0), 1);
    v.onended = () => { this.over = true; }; v.onerror = () => { this.failed = true; };
    this.el.innerHTML = '<div class="skip"><kbd>Enter</kbd> Skip</div>'; this.el.prepend(v);
    document.body.append(this.el); document.body.classList.add('in-scene');
    v.play().catch((e: Error) => { if (e.name === 'NotAllowedError') { v.muted = true; void v.play().catch(() => { this.failed = true; }); } }); // no sound allowed before a click
  }
  update(_dt: number) { return !this.over && !this.failed; }
  hold(on: boolean) { if (on) this.video.pause(); else if (!this.over) void this.video.play().catch(() => {}); }
  end() { this.video.pause(); this.el.classList.remove('on'); document.body.classList.remove('in-scene'); setTimeout(() => { this.el.remove(); this.video.removeAttribute('src'); this.video.load(); }, 700); }
}
