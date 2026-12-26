import { LOGO } from '../ui/logo';
import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import type { Player } from '../actors/Player';
import type { FollowCamera } from '../render/FollowCamera';
import type { Environment } from '../render/Environment';
import type { Physics } from '../physics/Physics';
import type { Audio } from './Audio';
import { OPENINGS, PEOPLE, sceneAt, type P3, type Scene, type Who } from '../gameplay/Openings';

/** What a scene needs from the game. `gate` is the gate's root (its +z points into the campus); `mirror` is -1 when its local x runs right to left. */
export interface Stage {
  physics: Physics; scene: THREE.Scene; gate: THREE.Object3D; mirror: number; player: Player; cam: FollowCamera; env: Environment; audio: Audio; gender: 'male' | 'female';
}

/** Plays an opening scene in the live world: camera, people, cards, captions and sounds. */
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

  constructor(private s: Stage) {
    this.script = OPENINGS[s.gender];
    const f = new THREE.Vector3(0, 0, 1).transformDirection(s.gate.matrixWorld); this.yaw = Math.atan2(f.x, f.z);
    const used = new Set(this.script.shots.flatMap((x) => Object.keys(x.cast ?? {})) as Who[]);
    for (const who of used) {
      const o = PEOPLE[who], h = new Humanoid(s.physics); h.root.visible = false; this.people.set(who, h);
      void h.init(`/assets/characters/npc/${o.model}.glb`, o.height, o.shirt === null ? undefined : new THREE.Color(o.shirt), new THREE.Color(0x4a2c1a)).then((ok) => { if (ok && this.alive) s.scene.add(h.root); else h.dispose(); });
    }
    s.player.scripted = true;
    this.el.id = 'scene';
    this.el.innerHTML = `<div class="card"><div><b></b><span></span></div></div><div class="bar top"></div><div class="bar bottom"><div class="cap"></div><div class="skip"><kbd>Enter</kbd> Skip</div></div><div class="title">${LOGO}</div>`;
    document.body.append(this.el); document.body.classList.add('in-scene');
    requestAnimationFrame(() => this.el.classList.add('on'));
  }

  private world(p: P3) { return new THREE.Vector3(p[0] * this.s.mirror, p[1], p[2]).applyMatrix4(this.s.gate.matrixWorld); }

  /** Returns false when the scene has finished. */
  update(dt: number) {
    this.t += dt;
    const now = sceneAt(this.script, this.t); if (!now) return false;
    const { shot } = now, s = this.s;
    const cut = now.i !== this.shot; this.shot = now.i; if (cut) this.shotT = -1;
    if (cut) { // the clock belongs to the part of the scene
      let part = now.i; while (this.script.shots[part].hour === undefined) part--; // the first shot always sets it
      if (part !== this.part) { this.part = part; s.env.time = this.script.shots[part].hour!; }
    }
    for (const q of shot.sounds ?? []) if (q.t > this.shotT && q.t <= now.t && dt > 0) s.audio.play(q.name, q.volume, q.rate ?? 1);
    if (dt > 0) this.shotT = now.t;
    s.cam.photo = { pos: this.world(now.cam.at), look: this.world(now.cam.look), fov: now.cam.fov };

    const place = (h: Humanoid, a: NonNullable<typeof now.lead>) => {
      h.root.position.copy(this.world([a.x, 0, a.z])).y = 0.02; h.yaw = this.yaw + (a.face * Math.PI / 180) * s.mirror;
      if (cut || !h.current) h.play(a.clip as Parameters<Humanoid['play']>[0], 0, { speed: a.speed > 0.1 ? Math.min(a.speed / (a.clip === 'Sprint_Loop' ? 6 : h.pace?.walk ?? 1.1), 1.7) : 1, once: a.clip.startsWith('Fidget'), restart: true });
    };
    s.player.humanoid.root.visible = !!now.lead;
    if (now.lead) place(s.player.humanoid, now.lead);
    for (const [who, h] of this.people) {
      const a = now.cast[who]; h.root.visible = !!a && h.ready;
      if (a && h.ready) { place(h, a); h.update(dt); }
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
    this.alive = false;
    for (const h of this.people.values()) if (h.ready) { this.s.scene.remove(h.root); h.dispose(); }
    this.s.player.scripted = false; this.s.player.humanoid.root.visible = true; this.s.cam.photo = null;
    document.body.classList.remove('in-scene'); this.el.classList.remove('on'); this.el.querySelector('.card')!.classList.remove('on'); setTimeout(() => this.el.remove(), 700);
  }
}

/** Plays a finished film (FILMS in gameplay/Openings) full screen in place of a scene. `failed` means: play the scene after all. */
export class Film {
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
