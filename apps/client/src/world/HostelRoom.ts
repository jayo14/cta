import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RAPIER, L, ALL, groups, type Physics } from '../physics/Physics';
import { Humanoid } from '../actors/Humanoid';
import { loadBag, setDown } from '../actors/Bags';
import { inTote, loadLaptop, openLaptop } from '../actors/Laptops';
import type { BagKind, LaptopKind } from '../gameplay/Wardrobe';
import { lerp, clamp } from '../core/math';

/** Room size (m): x across, z deep. The door is in the +z wall. */
const W = 6, D = 7, H = 3;

/**
 * The player's hostel room: a furnished, lit, physical interior with two roommates.
 * It sits sealed under the hostel building, so the minimap, location and spawns still
 * follow the hostel above it.
 */
export class HostelRoom {
  group = new THREE.Group();
  /** Inside the door, where the player appears; yaw faces into the room. */
  entry = new THREE.Vector3();
  entryYaw = Math.PI;
  roommates: Humanoid[] = [];
  built = false;
  private bodies: RAPIER.RigidBody[] = [];
  private fan!: THREE.Object3D;
  private tube!: THREE.MeshStandardMaterial;
  private light!: THREE.PointLight;
  private fill!: THREE.HemisphereLight;
  private sky!: THREE.MeshBasicMaterial;
  private flicker = 0;
  private t = 0;

  constructor(private physics: Physics, readonly origin: THREE.Vector3, readonly label: string) {
    this.group.position.copy(origin);
    this.entry.copy(origin).add(new THREE.Vector3(1.8, 0.05, D / 2 - 0.9));
  }

  /** Is a world point inside the room's walls? */
  contains(p: THREE.Vector3) {
    const o = this.origin;
    return Math.abs(p.x - o.x) < W / 2 + 0.5 && Math.abs(p.z - o.z) < D / 2 + 0.5 && p.y > o.y - 1 && p.y < o.y + H + 1;
  }

  async build(scene: THREE.Scene, female: boolean) {
    if (this.built) return;
    this.built = true;
    scene.add(this.group);
    const g = this.group;
    const m = mats(female);

    // shell: floor, ceiling, four walls (seen from inside)
    this.box(g, [W, 0.2, D], [0, -0.1, 0], m.floor, true);
    const ceil = this.box(g, [W, 0.2, D], [0, H + 0.1, 0], m.ceiling, true);
    ceil.castShadow = true;
    this.box(g, [W + 0.4, H, 0.2], [0, H / 2, -D / 2 - 0.1], m.wall, true);
    this.box(g, [W + 0.4, H, 0.2], [0, H / 2, D / 2 + 0.1], m.wall, true);
    this.box(g, [0.2, H, D], [-W / 2 - 0.1, H / 2, 0], m.wall, true);
    this.box(g, [0.2, H, D], [W / 2 + 0.1, H / 2, 0], m.wall, true);
    // skirting
    for (const [sx, sz, px, pz] of [[W, 0.02, 0, -D / 2], [W, 0.02, 0, D / 2], [0.02, D, -W / 2, 0], [0.02, D, W / 2, 0]])
      this.box(g, [sx, 0.12, sz], [px, 0.06, pz], m.skirt);

    // bunks: two along the left wall, one along the right
    const blankets = female ? [m.blanket(0x7a3b69, 0xf2c14e), m.blanket(0x1f7f7a, 0xf6ead0), m.blanket(0xc8553d, 0xf6ead0)] : [m.blanket(0x1f5fa8, 0xf2c14e), m.blanket(0x9b2226, 0x2a9d8f), m.blanket(0x3d5a3d, 0xe9d8a6)];
    this.bunk(g, m, -W / 2 + 0.55, -D / 2 + 1.15, blankets[0], blankets[1]);
    this.bunk(g, m, -W / 2 + 0.55, 0.85, blankets[2], blankets[0]);
    if (female) this.printShop(g, m); else { this.bunk(g, m, W / 2 - 0.55, -D / 2 + 1.15, blankets[1], blankets[2]); this.workshop(g, m); }

    // wardrobe on the right wall
    const wd = new THREE.Group(); wd.position.set(W / 2 - 0.33, 0, 0.75); g.add(wd);
    this.box(wd, [0.6, 2.0, 1.2], [0, 1.0, 0], m.wood);
    this.box(wd, [0.02, 1.9, 0.005], [-0.305, 1.0, 0], m.dark); // door seam
    for (const s of [-1, 1]) this.box(wd, [0.03, 0.14, 0.03], [-0.31, 1.05, s * 0.06], m.metal);
    this.box(wd, [0.62, 0.06, 1.22], [0, 2.03, 0], m.woodDark);
    this.box(wd, [0.4, 0.3, 0.5], [0, 2.21, 0.1], m.bag); // Ghana-must-go bag on top
    this.collider([0.3, 1.0, 0.6], wd.position.clone().add(new THREE.Vector3(0, 1.0, 0)));

    // study table + monobloc chair under the window
    const desk = new THREE.Group(); desk.position.set(0.9, 0, -D / 2 + 0.4); g.add(desk);
    this.box(desk, [1.3, 0.05, 0.6], [0, 0.75, 0], m.wood);
    for (const [x, z] of [[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]]) this.box(desk, [0.05, 0.75, 0.05], [x, 0.375, z], m.woodDark);
    this.books(desk, m);
    this.collider([0.65, 0.4, 0.3], desk.position.clone().add(new THREE.Vector3(0, 0.4, 0)));
    const chair = monobloc(m.plastic); chair.position.set(0.7, 0, -D / 2 + 1.05); chair.rotation.y = Math.PI + 0.25; g.add(chair);

    // louvre window with burglary bars and curtain on the back wall
    this.window(g, m, 0.9, -D / 2 + 0.005);

    // door (+z wall) with room number
    const door = new THREE.Group(); door.position.set(1.8, 0, D / 2 - 0.03); g.add(door);
    this.box(door, [1.0, 2.15, 0.05], [0, 1.075, 0], m.door);
    this.box(door, [1.1, 0.08, 0.07], [0, 2.18, 0], m.woodDark);
    this.box(door, [0.12, 0.04, 0.05], [-0.38, 1.0, -0.05], m.metal);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), new THREE.MeshStandardMaterial({ map: textTex(this.label, '#f2f2f2', '#1b1b1b', 256, 104, 44), roughness: 0.6 }));
    plate.position.set(0, 1.75, -0.03); plate.rotation.y = Math.PI; door.add(plate);

    // ceiling fan + fluorescent tube
    const fan = new THREE.Group(); fan.position.set(0, H - 0.45, -0.3); g.add(fan);
    this.box(fan, [0.03, 0.45, 0.03], [0, 0.22, 0], m.white);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.12, 16), m.white); fan.add(hub);
    const blades = new THREE.Group(); fan.add(blades);
    for (let i = 0; i < 3; i++) { const b = this.box(blades, [0.55, 0.012, 0.12], [0.36, -0.03, 0], m.white); b.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), (i * Math.PI * 2) / 3); b.rotation.y = (i * Math.PI * 2) / 3; }
    this.fan = blades;
    this.tube = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf3fbff, emissiveIntensity: 2.4 });
    this.box(g, [1.25, 0.05, 0.08], [-0.5, H - 0.04, 0.9], m.white);
    this.box(g, [1.2, 0.035, 0.035], [-0.5, H - 0.08, 0.9], this.tube);
    this.light = new THREE.PointLight(0xf1f6ff, 14, 14, 1.6);
    this.light.position.set(-0.5, H - 0.3, 0.9); g.add(this.light);
    // soft bounce light so faces turned away from the tube aren't black
    this.fill = new THREE.HemisphereLight(0xfff3dc, 0xc9b79c, 1.1);
    this.fill.position.set(0, H, 0); g.add(this.fill);
    const doorLight = new THREE.PointLight(0xffe6c4, 4, 6, 1.8); doorLight.position.set(1.6, 2.2, D / 2 - 1.2); g.add(doorLight);

    this.clutter(g, m, female);

    // roommates
    const models = female ? ['woman_Casual', 'woman_Punk'] : ['man_Casual', 'man_Punk'];
    const shirts = [0x2a9d8f, 0xe76f51];
    const spots: [number, number, number, string][] = [
      [-W / 2 + 1.05, -D / 2 + 1.25, Math.PI / 2, 'Sitting_Idle_Loop'],
      [W / 2 - 1.5, -0.6, -Math.PI / 2 - 0.4, 'Idle_Talking_Loop'],
    ];
    await Promise.all(spots.map(async ([x, z, yaw, clip], i) => {
      const h = new Humanoid(this.physics);
      if (!(await h.init(`/assets/characters/npc/${models[i]}.glb`, female ? 1.66 : 1.76, new THREE.Color(shirts[i]), new THREE.Color().setScalar(i ? 0.7 : 0.95)))) return;
      h.root.position.set(x, clip.startsWith('Sitting') ? 0.0 : 0, z);
      h.yaw = yaw;
      h.play(clip as any, 0, {});
      if (h.has('Dance_Loop' as any) && i === 1 && Math.random() < 0.35) h.play('Dance_Loop' as any, 0);
      g.add(h.root);
      this.roommates.push(h);
      this.collider([0.3, 0.9, 0.3], new THREE.Vector3(x, 0.9, z).add(this.origin), false);
    }));
  }

  private things = new THREE.Group();
  private arranged = 0;
  /** Put down what the player is not carrying: bags against the back wall, and a laptop open on the desk. */
  async arrange(bags: { kind: BagKind; color: number; laptop: LaptopKind | null }[], desk: LaptopKind | null) {
    const turn = ++this.arranged, next = new THREE.Group();
    await Promise.all([...bags.slice(0, 4).map(async (b, i) => {
      const [bag, pc] = await Promise.all([loadBag(b.kind), b.laptop && b.kind === 'tote' ? loadLaptop(b.laptop) : null]); if (!bag) return;
      const o = setDown(b.kind, bag, b.color, pc ? inTote(pc) : undefined); // packs lean on the wall; a tote stands by itself
      o.position.set(-0.55 - i * 0.44, 0, -D / 2 + (b.kind === 'tote' ? 0.17 : bag.d + 0.07)); o.rotation.set(b.kind === 'tote' ? 0 : -0.1, b.kind === 'tote' ? 0.18 : (i % 2 ? -0.08 : 0.06), 0); next.add(o);
    }), (async () => {
      const pc = desk && (await loadLaptop(desk)); if (!pc) return;
      const o = openLaptop(pc, desk!); o.position.set(0.98, 0.776, -D / 2 + 0.4); o.rotation.y = 0.12; next.add(o);
    })()]);
    if (turn !== this.arranged) return;
    this.things.removeFromParent(); this.things = next; this.group.add(next);
  }

  /** Lights only shine while the player is inside. */
  setActive(on: boolean) { this.group.visible = on; }

  update(dt: number, hour: number) {
    if (!this.built) return;
    this.t += dt;
    this.fan.rotation.y -= dt * 9;
    for (const h of this.roommates) h.update(dt);
    // daylight through the louvres
    const day = clamp((Math.sin(((hour - 6) / 12) * Math.PI) + 0.15) * 1.4, 0, 1);
    this.sky.color.setRGB(lerp(0.03, 0.85, day), lerp(0.05, 0.92, day), lerp(0.12, 1.0, day));
    // NEPA: the tube flickers now and then
    if (this.flicker <= 0 && Math.random() < dt * 0.04) this.flicker = 0.6;
    let on = 1;
    if (this.flicker > 0) { this.flicker -= dt; on = Math.sin(this.t * 60) > 0.2 ? 1 : 0.15; }
    this.tube.emissiveIntensity = 2.4 * on;
    this.light.intensity = 14 * on;
  }

  // --- builders -----------------------------------------------------------------------------

  private box(parent: THREE.Object3D, size: [number, number, number], at: [number, number, number], mat: THREE.Material, solid = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...at); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    if (solid) { parent.updateMatrixWorld(true); this.collider([size[0] / 2, size[1] / 2, size[2] / 2], mesh.getWorldPosition(new THREE.Vector3())); }
    return mesh;
  }

  private collider(half: [number, number, number], at: THREE.Vector3, world = true) {
    const w = this.physics.world;
    const body = w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z));
    w.createCollider(RAPIER.ColliderDesc.cuboid(...half).setFriction(0.8).setCollisionGroups(groups(world ? L.WORLD : L.PROP, ALL)), body);
    this.bodies.push(body);
  }

  private bunk(g: THREE.Object3D, m: Mats, x: number, z: number, low: THREE.Material, high: THREE.Material) {
    const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b);
    const L2 = 1.95, W2 = 0.95;
    for (const [px, pz] of [[-W2 / 2, -L2 / 2], [W2 / 2, -L2 / 2], [-W2 / 2, L2 / 2], [W2 / 2, L2 / 2]]) this.box(b, [0.045, 1.85, 0.045], [px, 0.925, pz], m.frame);
    for (const y of [0.38, 1.45]) {
      for (const s of [-1, 1]) this.box(b, [0.04, 0.06, L2], [s * W2 / 2, y, 0], m.frame);
      for (const s of [-1, 1]) this.box(b, [W2, 0.06, 0.04], [0, y, s * L2 / 2], m.frame);
      const mat = new THREE.Mesh(new RoundedBoxGeometry(W2 - 0.06, 0.15, L2 - 0.06, 2, 0.04), m.foam);
      mat.position.set(0, y + 0.1, 0); mat.castShadow = mat.receiveShadow = true; b.add(mat);
      const blanket = new THREE.Mesh(new RoundedBoxGeometry(W2 - 0.02, 0.05, L2 * 0.62, 2, 0.02), y < 1 ? low : high);
      blanket.position.set(0, y + 0.19, 0.3); blanket.rotation.z = 0.03; blanket.castShadow = blanket.receiveShadow = true; b.add(blanket);
      const pillow = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.1, 0.34, 3, 0.05), m.pillow);
      pillow.position.set(0, y + 0.22, -L2 / 2 + 0.25); pillow.castShadow = true; b.add(pillow);
    }
    // top guard rail + ladder
    this.box(b, [0.03, 0.03, L2 * 0.7], [W2 / 2 * Math.sign(-x), 1.78, -0.25], m.frame);
    for (let i = 0; i < 4; i++) this.box(b, [0.03, 0.03, 0.3], [W2 / 2 * Math.sign(-x), 0.6 + i * 0.3, L2 / 2 - 0.2], m.frame);
    this.collider([W2 / 2, 0.95, L2 / 2], new THREE.Vector3(x, 0.95, z).add(this.origin));
  }

  private window(g: THREE.Object3D, m: Mats, x: number, z: number) {
    const w = new THREE.Group(); w.position.set(x, 1.65, z); g.add(w);
    this.sky = new THREE.MeshBasicMaterial({ color: 0xbfd6ff, toneMapped: false });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), this.sky); pane.position.z = 0.01; w.add(pane);
    for (const [sx, sy, px, py] of [[1.34, 0.07, 0, 0.58], [1.34, 0.07, 0, -0.58], [0.07, 1.2, -0.64, 0], [0.07, 1.2, 0.64, 0], [0.05, 1.1, 0, 0]])
      this.box(w, [sx, sy, 0.08], [px, py, 0.04], m.frameWhite);
    // louvre blades
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const blade = this.box(w, [0.56, 0.11, 0.006], [s * 0.31, -0.48 + i * 0.12, 0.05], m.glass);
      blade.rotation.x = -0.6; blade.castShadow = false;
    }
    // burglary-proof bars
    for (let i = 0; i < 7; i++) this.box(w, [0.018, 1.1, 0.018], [-0.54 + i * 0.18, 0, 0.11], m.dark);
    for (const y of [-0.3, 0.3]) this.box(w, [1.2, 0.018, 0.018], [0, y, 0.11], m.dark);
    // curtain bunched to one side and rod
    this.box(w, [1.8, 0.025, 0.025], [0, 0.72, 0.16], m.metal);
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.45, 0.06, 6, 1, 1), m.curtain);
    const pos = curtain.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + Math.sin(pos.getX(i) * 40) * 0.035);
    curtain.geometry.computeVertexNormals();
    curtain.position.set(-0.78, 0.0, 0.16); curtain.castShadow = true; w.add(curtain);
  }

  private books(desk: THREE.Object3D, m: Mats) {
    const cols = [0x8d2b2b, 0x1f4e79, 0x2f6b3a, 0xd9b44a, 0x4a3b6b];
    for (let i = 0; i < 5; i++) {
      const bk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.17), new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.8 }));
      bk.position.set(-0.55 + i * 0.045, 0.9, -0.18); bk.rotation.z = i === 4 ? 0.25 : 0; bk.castShadow = true; desk.add(bk);
    }
    const open = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), m.paper); open.position.set(-0.38, 0.785, 0.12); open.rotation.y = 0.1; desk.add(open);
    const phone = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.01, 0.15, 2, 0.004), m.dark); phone.position.set(0.42, 0.785, 0.12); phone.rotation.y = -0.4; desk.add(phone);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.04, 12), m.dark); lamp.position.set(0.5, 0.795, -0.18); desk.add(lamp);
    const rech = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.09), m.plasticGrey); rech.position.set(0.48, 0.84, -0.18); desk.add(rech); // rechargeable lamp: NEPA insurance
  }

  private clutter(g: THREE.Object3D, m: Mats, female: boolean) {
    // bucket + cup, slippers, cooler, kettle
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.32, 20, 1, true), m.bucket);
    bucket.position.set(W / 2 - 0.35, 0.16, D / 2 - 0.45); bucket.castShadow = true; g.add(bucket);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: 0x5c7d8c, roughness: 0.1, metalness: 0.2 }));
    water.rotation.x = -Math.PI / 2; water.position.set(W / 2 - 0.35, 0.22, D / 2 - 0.45); g.add(water);
    for (const [px, pz, r] of [...(female ? [[1.05, 3.3, 0], [1.18, 3.3, 0], [0.75, 3.3, 0], [0.88, 3.3, 0]] : [[-0.6, 2.4, 0.3], [-0.45, 2.45, 0.1], [0.4, -0.6, 1.2], [0.52, -0.55, 1.4]])]) {
      const s = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.025, 0.27, 2, 0.01), m.slipper); s.position.set(px, 0.013, pz); s.rotation.y = r; g.add(s);
    }
    const cooler = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.32, 0.3, 3, 0.05), new THREE.MeshStandardMaterial({ color: female ? 0x2f6fb0 : 0xc0392b, roughness: 0.5 }));
    cooler.position.set(-W / 2 + 1.25, 0.16, D / 2 - 0.6); cooler.castShadow = true; g.add(cooler);
    const bag = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.38, 0.45, 2, 0.06), m.bag); bag.position.set(-W / 2 + 0.55, 0.19, 2.6); bag.castShadow = true; g.add(bag);
    this.collider([0.38, 0.2, 0.23], new THREE.Vector3(-W / 2 + 0.55, 0.2, 2.6).add(this.origin), false);
    // clothesline across the corner with hanging clothes
    const a = new THREE.Vector3(-W / 2 + 0.02, 2.35, 1.95), b = new THREE.Vector3(-0.6, 2.35, D / 2 - 0.02);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, a.distanceTo(b), 4), m.dark);
    line.position.copy(a).add(b).multiplyScalar(0.5); line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(line);
    const cloth = female ? [0xb3202a, 0xe8e2d6, 0x9a7fc0, 0x46566f] : [0xf1faee, 0x0b7a3e, 0x74777a, 0x1c2f52];
    for (let i = 0; i < 4; i++) {
      const t = 0.18 + i * 0.2, p = a.clone().lerp(b, t);
      const c = new THREE.Mesh(new THREE.PlaneGeometry(i % 2 ? 0.45 : 0.55, i % 2 ? 0.6 : 0.5), new THREE.MeshStandardMaterial({ color: cloth[i], side: THREE.DoubleSide, roughness: 0.95 }));
      c.position.copy(p).add(new THREE.Vector3(0, -0.28, 0)); c.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; c.castShadow = true; g.add(c);
    }
    // posters, calendar, mirror
    const posters: [string, string, string, number, number, number, number][] = [
      female ? ['PLAN B\nHAS A\nPLAN B', '#4a1942', '#f6d7c3', -W / 2 + 0.012, 2.0, -0.2, Math.PI / 2] : ['SUG WEEK\nAFROBEATS\nNIGHT', '#ffde59', '#2b0f54', -W / 2 + 0.012, 2.0, -0.2, Math.PI / 2],
      female ? ['TYPING 100\nPRINTING 50\nPHONE REPAIR\nNO CREDIT', '#ffffff', '#8c1c3a', W / 2 - 0.012, 1.95, -2.55, -Math.PI / 2] : ['FIVE-A-SIDE\nSUNDAY 4PM\nBRING BOOTS', '#ffffff', '#0c4a2f', W / 2 - 0.012, 1.98, 0.02, -Math.PI / 2],
      ['2026\nCALENDAR\nLASUSTECH', '#1b1b1b', '#f4f1e8', 0.12, 1.6, D / 2 - 0.012, Math.PI],
    ];
    for (const [txt, fg, bg, px, py, pz, ry] of posters) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshStandardMaterial({ map: textTex(txt, fg, bg, 300, 400, 52), roughness: 0.7 }));
      p.position.set(px, py, pz); p.rotation.y = ry; g.add(p);
    }
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.6), new THREE.MeshStandardMaterial({ color: 0xb9c6cc, metalness: 0.3, roughness: 0.12, emissive: 0x2a3236 }));
    mirror.position.set(W / 2 - 0.012, 1.55, 1.85); mirror.rotation.y = -Math.PI / 2; g.add(mirror);
    // wall socket with an overloaded extension box on the floor
    const ext = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.08), m.white); ext.position.set(-0.2, 0.025, -D / 2 + 0.3); g.add(ext);
  }

  private mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
    const o = new THREE.Mesh(geo, mat); o.position.set(...at); o.rotation.set(...rot); o.castShadow = o.receiveShadow = true; g.add(o); return o;
  }

  /** Tobi's corner: a small generator in pieces on old newspaper, tools, a tyre and helmet from the okada park, a ball. */
  private workshop(g: THREE.Object3D, m: Mats) {
    const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const steel = std(0x9aa0a6, 0.35, 0.85), rubber = std(0x18191b, 0.95), red = std(0xb3261e, 0.45), oil = std(0x0d0c0b, 0.15);
    const paper = new THREE.MeshStandardMaterial({ map: newsTex(), roughness: 0.95 });
    const s = new THREE.Group(); s.position.set(0.15, 0, -1.75); g.add(s);
    for (const [x, z, r] of [[0, 0, 0.15], [0.42, 0.12, -0.3], [0.1, 0.42, 0.9]]) this.mesh(s, new THREE.PlaneGeometry(0.62, 0.45), paper, [x, 0.004 + x * 0.004 + z * 0.002, z], [-Math.PI / 2, 0, r]);
    // generator: tank, engine block with fins, recoil starter taken off and lying beside it
    const gen = new THREE.Group(); gen.position.set(0, 0.01, 0.05); gen.rotation.y = 0.5; s.add(gen);
    for (const z of [-0.13, 0.13]) for (const y of [0.02, 0.3]) this.mesh(gen, new THREE.CylinderGeometry(0.011, 0.011, 0.4, 8), rubber, [0, y, z], [0, 0, Math.PI / 2]);
    for (const x of [-0.19, 0.19]) for (const z of [-0.13, 0.13]) this.mesh(gen, new THREE.CylinderGeometry(0.011, 0.011, 0.29, 8), rubber, [x, 0.16, z]);
    this.mesh(gen, new RoundedBoxGeometry(0.34, 0.09, 0.22, 3, 0.03), red, [0, 0.35, 0]);
    this.mesh(gen, new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), rubber, [0.08, 0.4, 0]);
    for (let i = 0; i < 6; i++) this.mesh(gen, new THREE.BoxGeometry(0.012, 0.13, 0.15), steel, [-0.13 + i * 0.022, 0.17, 0]);
    this.mesh(gen, new THREE.CylinderGeometry(0.075, 0.075, 0.14, 18), steel, [0.09, 0.15, 0], [0, 0, Math.PI / 2]);
    this.mesh(s, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 20), red, [0.45, 0.025, 0.1]);
    this.mesh(s, new THREE.CircleGeometry(0.09, 18), oil, [0.25, 0.012, 0.34], [-Math.PI / 2, 0, 0]);
    for (let i = 0; i < 4; i++) { // spanners, big to small
      const k = 1 - i * 0.13, w = new THREE.Group(); w.position.set(0.06 + i * 0.07, 0.016, 0.45); w.rotation.y = 0.12 * i; s.add(w);
      this.mesh(w, new THREE.BoxGeometry(0.016 * k, 0.006, 0.17 * k), steel, [0, 0, 0]); this.mesh(w, new THREE.TorusGeometry(0.014 * k, 0.005, 6, 12), steel, [0, 0, 0.09 * k], [Math.PI / 2, 0, 0]);
    }
    this.collider([0.2, 0.2, 0.16], new THREE.Vector3(0.15, 0.2, -1.7).add(this.origin), false);
    // toolbox and jerrycan
    this.mesh(g, new RoundedBoxGeometry(0.42, 0.18, 0.2, 2, 0.02), red, [-0.55, 0.09, -D / 2 + 0.3]); this.mesh(g, new THREE.TorusGeometry(0.07, 0.011, 6, 14, Math.PI), steel, [-0.55, 0.18, -D / 2 + 0.3]);
    this.mesh(g, new RoundedBoxGeometry(0.2, 0.32, 0.13, 3, 0.03), std(0xd9b63a, 0.55), [-1.0, 0.16, -D / 2 + 0.25], [0, 0.2, 0]); this.mesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10), rubber, [-1.06, 0.34, -D / 2 + 0.24]);
    // okada tyre against the wall by the door, helmet on the wardrobe, ball under the line
    this.mesh(g, new THREE.TorusGeometry(0.24, 0.05, 10, 30), rubber, [0.75, 0.29, D / 2 - 0.13], [0.16, 0, 0]);
    this.mesh(g, new THREE.SphereGeometry(0.14, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), std(0x1a4fa3, 0.25), [W / 2 - 0.34, 2.16, 0.42]);
    this.mesh(g, new THREE.SphereGeometry(0.11, 20, 14), new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.6 }), [-1.35, 0.11, 2.25]);
  }

  /** Amaka's corner: a one-woman business centre where the other bunk would be, tidy, wired and earning. */
  private printShop(g: THREE.Object3D, m: Mats) {
    const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const t = new THREE.Group(); t.position.set(W / 2 - 0.36, 0, -1.75); g.add(t);
    this.box(t, [0.66, 0.045, 2.1], [0, 0.76, 0], m.wood); for (const z of [-1, 1]) for (const x of [-0.28, 0.28]) this.box(t, [0.05, 0.76, 0.05], [x, 0.38, z], m.woodDark);
    this.box(t, [0.6, 0.03, 2.0], [0, 0.22, 0], m.woodDark); this.collider([0.33, 0.4, 1.05], new THREE.Vector3(W / 2 - 0.36, 0.4, -1.75).add(this.origin));
    const shell = std(0x3a3d42, 0.45, 0.3), light = std(0xd9dadb, 0.5), ink = std(0x222428, 0.5);
    // laptop, open, with code on it
    const lap = new THREE.Group(); lap.position.set(0, 0.79, -0.6); lap.rotation.y = -Math.PI / 2 - 0.15; t.add(lap);
    this.mesh(lap, new RoundedBoxGeometry(0.34, 0.018, 0.23, 2, 0.006), shell, [0, 0, 0]); this.mesh(lap, new THREE.PlaneGeometry(0.29, 0.1), ink, [0, 0.011, -0.03], [-Math.PI / 2, 0, 0]);
    this.mesh(lap, new RoundedBoxGeometry(0.34, 0.225, 0.01, 2, 0.004), shell, [0, 0.11, -0.145], [-0.25, 0, 0]);
    const scr = codeTex(); this.mesh(lap, new THREE.PlaneGeometry(0.315, 0.195), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: scr, emissiveIntensity: 0.9 }), [0, 0.112, -0.137], [-0.25, 0, 0]);
    // printer with a job half out, reams below, cut passports and price tags
    this.mesh(t, new RoundedBoxGeometry(0.42, 0.2, 0.46, 3, 0.025), light, [0.02, 0.885, 0.08]); this.mesh(t, new RoundedBoxGeometry(0.4, 0.05, 0.42, 2, 0.015), ink, [0.02, 1.0, 0.08]);
    this.mesh(t, new THREE.BoxGeometry(0.02, 0.05, 0.32), ink, [-0.19, 0.85, 0.08]); this.mesh(t, new THREE.PlaneGeometry(0.2, 0.22), m.paper, [-0.24, 0.84, 0.08], [-Math.PI / 2, -0.12, 0]);
    this.mesh(t, new THREE.BoxGeometry(0.004, 0.012, 0.02), std(0x2ee87a, 0.4), [-0.195, 0.95, 0.24]);
    const ream = std(0xf4f2ec, 0.9), wrap = std(0x2f6fb0, 0.6);
    for (let i = 0; i < 5; i++) this.mesh(t, new THREE.BoxGeometry(0.22, 0.05, 0.3), i % 2 ? ream : wrap, [0.05, 0.262 + i * 0.052, -0.55 + (i % 2) * 0.01]);
    for (let i = 0; i < 3; i++) this.mesh(t, new THREE.BoxGeometry(0.22, 0.05, 0.3), wrap, [0.05, 0.262 + i * 0.052, -0.15]);
    // phone bench: mat, four phones (one opened), iron on its stand, lamp
    this.mesh(t, new THREE.BoxGeometry(0.42, 0.006, 0.56), std(0x1f6f8b, 0.8), [-0.04, 0.787, 0.7]);
    for (let i = 0; i < 4; i++) this.mesh(t, new RoundedBoxGeometry(0.075, 0.01, 0.15, 2, 0.004), i === 2 ? std(0x2f7d4a, 0.6) : ink, [-0.14 + (i % 2) * 0.13, 0.796, 0.55 + Math.floor(i / 2) * 0.2], [0, i * 0.12, 0]);
    this.mesh(t, new THREE.CylinderGeometry(0.03, 0.04, 0.05, 14), ink, [0.17, 0.815, 0.62]); this.mesh(t, new THREE.CylinderGeometry(0.007, 0.012, 0.18, 10), std(0xe0a526, 0.5), [0.17, 0.88, 0.62], [0.5, 0, 0]);
    this.mesh(t, new THREE.CylinderGeometry(0.07, 0.07, 0.02, 18), ink, [0.2, 0.795, 0.92]); this.mesh(t, new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), m.metal, [0.2, 1.0, 0.92]);
    const lampOn = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2ae, emissiveIntensity: 2 }); this.mesh(t, new THREE.CylinderGeometry(0.03, 0.08, 0.1, 18, 1, true), std(0xc8553d, 0.5), [0.1, 1.2, 0.88], [0, 0, -0.5]); this.mesh(t, new THREE.SphereGeometry(0.028, 10, 8), lampOn, [0.085, 1.175, 0.88]);
    const glow = new THREE.PointLight(0xffdca0, 1.6, 2.2, 1.8); glow.position.set(-0.05, 1.1, 0.8); t.add(glow);
    const stool = new THREE.Group(); stool.position.set(W / 2 - 1.05, 0, -2.4); g.add(stool);
    this.mesh(stool, new THREE.CylinderGeometry(0.17, 0.17, 0.04, 20), std(0xf2c14e, 0.5), [0, 0.46, 0]); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; this.mesh(stool, new THREE.CylinderGeometry(0.014, 0.018, 0.46, 8), m.metal, [Math.cos(a) * 0.12, 0.23, Math.sin(a) * 0.12]); }
    // rug, and a string of small lights over the desk
    this.mesh(g, new THREE.CircleGeometry(0.95, 40), new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 }), [0.35, 0.006, 0.55], [-Math.PI / 2, 0, 0]);
    const bulb = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffc56b, emissiveIntensity: 2.4 }), pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) { const f = i / 14; pts.push(new THREE.Vector3(W / 2 - 0.04, 2.55 - Math.sin(((f * 2) % 1) * Math.PI) * 0.16, -D / 2 + 0.15 + f * 3.2)); }
    this.mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.004, 5), m.dark, [0, 0, 0]);
    for (const p of pts) { const b = this.mesh(g, new THREE.SphereGeometry(0.016, 8, 6), bulb, [p.x - 0.01, p.y - 0.02, p.z]); b.castShadow = false; }
  }

  dispose() {
    for (const b of this.bodies) this.physics.world.removeRigidBody(b);
    this.bodies = [];
    this.group.removeFromParent();
  }
}

// --- materials & textures ------------------------------------------------------------------------

type Mats = ReturnType<typeof mats>;
const cached: Record<string, any> = {};
/** Materials for one lead's room; each keeps its own paint, curtain and bed colours. */
function mats(female: boolean) {
  const key = female ? 'f' : 'm';
  if (cached[key]) return cached[key] as typeof m;
  const std = (color: number, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const m = {
    floor: new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.35 }),
    wall: new THREE.MeshStandardMaterial({ map: female ? wallTex('#efe3d3', '#5d8f93', '#3d6468', ['JESUS IS LORD', 'WiFi: ask Amaka']) : wallTex('#e6dcc3', '#5f7f6c', '#3f574a', ['0803 ••• 4417', 'Tobi was here']), roughness: 0.92 }),
    ceiling: new THREE.MeshStandardMaterial({ map: ceilingTex(), roughness: 0.95 }),
    skirt: std(female ? 0x3d6468 : 0x3c4a40, 0.7),
    frame: std(female ? 0xd8d4cc : 0x2e4a6b, 0.45, 0.6),
    frameWhite: std(0xe8e6df, 0.6),
    foam: std(0xd8c27a, 0.95),
    pillow: std(0xf3efe6, 0.95),
    wood: std(0x7a4b2a, 0.7),
    woodDark: std(0x4a2e1a, 0.75),
    door: new THREE.MeshStandardMaterial({ map: doorTex(), roughness: 0.65 }),
    metal: std(0xb8bcc2, 0.3, 0.9),
    dark: std(0x1b1d20, 0.6, 0.3),
    white: std(0xeeeeea, 0.6),
    plastic: std(0xf4f4f0, 0.4),
    plasticGrey: std(0x6b6f74, 0.5),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe3ea, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45 }),
    curtain: std(female ? 0xe0a030 : 0x7b2d26, 0.95),
    paper: std(0xf5f1e6, 0.9),
    bucket: new THREE.MeshStandardMaterial({ color: female ? 0xd96c8a : 0x2c7be5, roughness: 0.45, side: THREE.DoubleSide }),
    slipper: std(female ? 0xc8553d : 0x1d3557, 0.8),
    bag: new THREE.MeshStandardMaterial({ map: plaidTex(), roughness: 0.75 }),
    blanket: (a: number, b: number) => new THREE.MeshStandardMaterial({ map: blanketTex(a, b), roughness: 0.95 }),
  };
  cached[key] = m;
  return m;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, g: c.getContext('2d')! };
}
function tex(c: HTMLCanvasElement, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
}
function grime(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '60,45,30' : '255,255,255'},${Math.random() * alpha})`;
    const r = Math.random() * 18 + 2; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2); g.fill();
  }
}
function floorTex() {
  const { c, g } = canvas(512, 512);
  // terrazzo tiles, 4x4 per texture
  g.fillStyle = '#b9aa95'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const cols = ['#8c7b66', '#d8cbb6', '#6e6255', '#c7b49b', '#f0e7d8'];
    g.fillStyle = cols[i % cols.length]; g.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 4 + 1, Math.random() * 4 + 1);
  }
  grime(g, 512, 512, 60, 0.08);
  g.strokeStyle = 'rgba(60,50,40,0.55)'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  return tex(c, W / 2, D / 2);
}
function wallTex(paint: string, dado: string, line: string, writing: string[]) {
  const { c, g } = canvas(512, 512);
  g.fillStyle = paint; g.fillRect(0, 0, 512, 512);
  g.fillStyle = dado; g.fillRect(0, 512 * 0.62, 512, 512 * 0.38); // gloss-painted dado
  g.fillStyle = line; g.fillRect(0, 512 * 0.62 - 4, 512, 6);
  grime(g, 512, 512, 140, 0.07);
  // scuffs and the inevitable phone numbers in biro
  g.fillStyle = 'rgba(30,40,90,0.35)'; g.font = '16px sans-serif';
  g.fillText(writing[0], 300, 250); g.fillText(writing[1], 60, 210);
  return tex(c);
}
function ceilingTex() {
  const { c, g } = canvas(256, 256);
  g.fillStyle = '#ecebe6'; g.fillRect(0, 0, 256, 256);
  grime(g, 256, 256, 30, 0.06);
  g.strokeStyle = 'rgba(80,80,80,0.35)'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(140,110,60,0.18)'; g.beginPath(); g.ellipse(170, 90, 50, 30, 0.4, 0, Math.PI * 2); g.fill(); // leak stain
  return tex(c, W / 1.2, D / 1.2);
}
function doorTex() {
  const { c, g } = canvas(128, 256);
  g.fillStyle = '#6b3f22'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(40,20,10,${Math.random() * 0.25})`; g.beginPath(); const x = Math.random() * 128; g.moveTo(x, 0); g.lineTo(x + Math.random() * 6 - 3, 256); g.stroke(); }
  g.strokeStyle = 'rgba(30,15,5,0.6)'; g.lineWidth = 3; g.strokeRect(14, 16, 100, 100); g.strokeRect(14, 136, 100, 104);
  return tex(c);
}
function blanketTex(a: number, b: number) {
  const { c, g } = canvas(256, 256);
  const ca = '#' + new THREE.Color(a).getHexString(), cb = '#' + new THREE.Color(b).getHexString();
  g.fillStyle = ca; g.fillRect(0, 0, 256, 256);
  // Ankara-style wax print: circles and zigzags
  g.fillStyle = cb; g.strokeStyle = cb; g.lineWidth = 6;
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) {
    g.beginPath(); g.arc(x + 32, y + 32, 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = ca; g.beginPath(); g.arc(x + 32, y + 32, 9, 0, Math.PI * 2); g.fill(); g.fillStyle = cb;
  }
  for (let y = 0; y < 256; y += 64) { g.beginPath(); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + (x / 16) % 2 * 10); g.stroke(); }
  return tex(c, 2, 2);
}
function plaidTex() {
  const { c, g } = canvas(128, 128);
  g.fillStyle = '#f2efe8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 32) {
    g.fillStyle = 'rgba(200,30,40,0.55)'; g.fillRect(i, 0, 12, 128); g.fillRect(0, i, 128, 12);
    g.fillStyle = 'rgba(30,60,160,0.5)'; g.fillRect(i + 18, 0, 6, 128); g.fillRect(0, i + 18, 128, 6);
  }
  return tex(c, 2, 2);
}
function textTex(text: string, fg: string, bg: string, w: number, h: number, size: number) {
  const { c, g } = canvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `bold ${size}px "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = text.split('\n');
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.15, w - 16));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Newspaper columns: grey blocks, no readable words. */
function newsTex() {
  const { c, g } = canvas(256, 192); g.fillStyle = '#d9d3c2'; g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#2b2a28'; g.fillRect(12, 10, 232, 20); g.fillStyle = 'rgba(40,38,34,0.55)';
  for (let k = 0; k < 4; k++) for (let y = 40; y < 184; y += 6) g.fillRect(12 + k * 60, y, 40 + Math.random() * 12, 2.5);
  g.fillStyle = '#8a857a'; g.fillRect(72, 60, 112, 60); return tex(c);
}
function ballTex() {
  const { c, g } = canvas(256, 128); g.fillStyle = '#eeeeea'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1b1b1d';
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.lineTo(i * 51 + (j % 2) * 25 + 14 + Math.cos(a) * 11, 24 + j * 40 + Math.sin(a) * 11); } g.fill(); }
  return tex(c);
}
function codeTex() {
  const { c, g } = canvas(320, 200); g.fillStyle = '#10141d'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#1b2230'; g.fillRect(0, 0, 54, 200);
  const cols = ['#7fe0c8', '#f2c14e', '#d98cb3', '#8fa3bf'];
  for (let i = 0; i < 17; i++) { let x = 66 + [0, 12, 24, 24, 12][i % 5]; for (let k = 0; k < 3; k++) { const w = 14 + ((i * 37 + k * 53) % 46); g.fillStyle = cols[(i + k) % 4]; g.fillRect(x, 10 + i * 11, w, 5); x += w + 6; } }
  return tex(c);
}
function rugTex() {
  const { c, g } = canvas(256, 256); const cols = ['#a9698a', '#f6ead0', '#1f7f7a', '#f6ead0', '#e0a030', '#7c4766'];
  cols.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(128, 128, 128 - i * 20, 0, Math.PI * 2); g.fill(); });
  g.strokeStyle = 'rgba(0,0,0,0.10)'; for (let r = 4; r < 128; r += 4) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke(); }
  return tex(c);
}

/** The white monobloc plastic chair found in every Nigerian room, party and office. */
function monobloc(mat: THREE.Material) {
  const c = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; c.add(m);
  };
  add(new RoundedBoxGeometry(0.46, 0.04, 0.44, 2, 0.015), 0, 0.44, 0);
  add(new RoundedBoxGeometry(0.46, 0.42, 0.035, 2, 0.015), 0, 0.68, -0.23, -0.15);
  for (const [x, z] of [[-0.21, -0.19], [0.21, -0.19], [-0.21, 0.2], [0.21, 0.2]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.44, 8), mat);
    leg.position.set(x, 0.22, z); leg.rotation.x = z > 0 ? 0.08 : -0.08; leg.rotation.z = x > 0 ? -0.08 : 0.08; leg.castShadow = true; c.add(leg);
  }
  return c;
}
