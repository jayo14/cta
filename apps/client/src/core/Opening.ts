import * as THREE from 'three';
import { Humanoid } from '../actors/Humanoid';
import type { Player } from '../actors/Player';
import type { FollowCamera } from '../render/FollowCamera';
import type { Physics } from '../physics/Physics';
import { OPENINGS, sceneAt, type P3, type Scene } from '../gameplay/Openings';

/** Plays a lead's opening scene in the live world: moves the camera, the lead and one other person, and shows the lines. */
export class Opening {
  private t = 0;
  private shot = -1;
  private script: Scene;
  private other: Humanoid;
  private alive = true;
  private el = document.createElement('div');
  private line: unknown = undefined;
  private yaw: number;
  private mirror: number;

  /** `gate` is the gate's root (its +z points into the campus); `mirror` is -1 when its local x runs right to left. */
  constructor(physics: Physics, private scene: THREE.Scene, private gate: THREE.Object3D, mirror: number, private player: Player, private cam: FollowCamera, gender: 'male' | 'female') {
    this.script = OPENINGS[gender]; this.mirror = mirror;
    const f = new THREE.Vector3(0, 0, 1).transformDirection(gate.matrixWorld); this.yaw = Math.atan2(f.x, f.z);
    const o = this.script.other; this.other = new Humanoid(physics); this.other.root.visible = false;
    void this.other.init(`/assets/characters/npc/${o.model}.glb`, o.height, new THREE.Color(o.shirt)).then((ok) => { if (ok && this.alive) scene.add(this.other.root); else this.other.dispose(); });
    player.scripted = true;
    this.el.id = 'scene';
    this.el.innerHTML = '<div class="bar top"></div><div class="bar bottom"><div class="cap"></div><div class="skip"><kbd>Enter</kbd> Skip</div></div><div class="title"><b>CTA</b><span>Campus Theft Auto</span></div>';
    document.body.append(this.el); document.body.classList.add('in-scene');
    requestAnimationFrame(() => this.el.classList.add('on'));
  }

  private world(p: P3) { return new THREE.Vector3(p[0] * this.mirror, p[1], p[2]).applyMatrix4(this.gate.matrixWorld); }

  /** Returns false when the scene has finished. */
  update(dt: number) {
    this.t += dt;
    const now = sceneAt(this.script, this.t); if (!now) return false;
    const cut = now.i !== this.shot; this.shot = now.i;
    this.cam.photo = { pos: this.world(now.cam.at), look: this.world(now.cam.look), fov: now.cam.fov };
    const place = (h: Humanoid, a: NonNullable<typeof now.other>) => {
      h.root.position.copy(this.world([a.x, 0, a.z])).y = 0.02; h.yaw = this.yaw + (a.face * Math.PI / 180) * this.mirror;
      if (cut) h.play(a.clip as Parameters<Humanoid['play']>[0], 0, { speed: a.speed > 0.1 ? a.speed / (h.pace?.walk ?? 1.1) : 1, once: a.clip.startsWith('Fidget'), restart: true });
    };
    place(this.player.humanoid, now.lead);
    const o = this.other; o.root.visible = !!now.other;
    if (now.other && o.ready) { if (!o.current) this.shot = -1; place(o, now.other); o.update(dt); }
    if (now.line !== this.line) {
      this.line = now.line; const c = this.el.querySelector('.cap') as HTMLElement; c.replaceChildren();
      if (now.line) { if (now.line.who) { const b = document.createElement('b'); b.textContent = now.line.who; c.append(b); } c.append(now.line.text); }
      c.classList.toggle('on', !!now.line);
    }
    this.el.querySelector('.title')!.classList.toggle('on', !!now.shot.title && now.t > 3.6);
    return true;
  }

  end() {
    this.alive = false;
    if (this.other.ready) { this.scene.remove(this.other.root); this.other.dispose(); }
    this.player.scripted = false; this.cam.photo = null;
    document.body.classList.remove('in-scene'); this.el.classList.remove('on'); setTimeout(() => this.el.remove(), 700);
  }
}
