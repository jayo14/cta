import * as THREE from 'three';
import { Renderer } from './src/render/Renderer';
import { Environment } from './src/render/Environment';
import { Physics } from './src/physics/Physics';
import { Humanoid } from './src/actors/Humanoid';
import { startPeople, updatePeople } from './src/people/People';
import { cast } from './src/people/Looks';
import { LOOKS } from './src/people/Cast';
import { MOVE_SETS } from './src/anim/MoveSets';
import { leadSpec, START } from './src/gameplay/Closet';
import { BAGS } from './src/gameplay/Wardrobe';
import { Player } from './src/actors/Player';
import { NPC } from './src/actors/NPC';
import { FollowCamera } from './src/render/FollowCamera';
import { Input } from './src/core/Input';
import { Greeting } from './src/actors/Greeting';
import { RAPIER, L, ALL, groups } from './src/physics/Physics';
const q = new URLSearchParams(location.search), quality = (q.get('q') ?? 'high') as any;
const physics = new Physics(); await physics.init();
const r = new Renderer(document.body, quality), env = new Environment(r.scene, r.renderer, 2048); (r as any).nextCheck = 1e9;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d8578, roughness: 0.95 })); ground.receiveShadow = true; r.scene.add(ground);
await startPeople(quality, r.renderer);
let line: Humanoid[] = []; const leads: Humanoid[] = [];
(window as any).set = async (o: any) => {
  for (const h of line) h.dispose(); line = []; env.time = o.hour ?? 10; env.day = o.date ?? 1; for (let i = 0; i < 3; i++) env.update(0.01, new THREE.Vector3());
  const per = o.per ?? 99; const t0 = performance.now();
  for (const [i, x] of o.roles.entries()) {
    if (x[0] === 'lead') { const h = new Humanoid(physics); await h.dress(leadSpec(x[1] as 'male', { ...START[x[1] as 'male'], ...(x[2] ?? {}) }), MOVE_SETS[x[1] as 'male']); h.root.position.set((i - (o.roles.length - 1) / 2) * (o.gap ?? 0.75), 0, 0); h.yaw = o.turn ?? 0; h.person!.hold = !!o.hold; r.scene.add(h.root); if (o.bag) await h.carry(o.bag, BAGS[o.bag as 'tote'].color, false, null); h.play('Idle_Loop', 0); h.seek(0.5); h.update(0.016); leads.push(h); continue; }
    const s = x[0] === 'cast' ? { ...LOOKS[x[1]] } : x[0] === 'spec' ? x[1] : cast(x[0], x[1], x[2], { day: o.day ?? 2, strict: o.strict ?? true, rain: o.rain ?? 0 }); Object.assign(s, x[3] ?? {}); const h = new Humanoid(physics); if (!(await h.dress(s))) { console.warn('no', JSON.stringify(x)); continue; }
    const row = Math.floor(i / per), n = Math.min(per, o.roles.length - row * per); h.root.position.set((i % per - (n - 1) / 2) * (o.gap ?? 0.75), 0, -row * (o.back ?? 1.2)); h.yaw = o.turn ?? 0; h.person!.hold = o.hold ?? true; r.scene.add(h.root);
    if (x[4]) await h.carry(x[4], x[5] ?? 0x6b3f24, false, x[4] === 'tote' ? 'elite' : null); if (o.gaze) h.gaze.to = new THREE.Vector3(...(o.gaze as [number, number, number])); h.gaze.talking = !!o.talk;
    if (o.bind) { h.model.traverse((b) => { const m = b as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.skeleton.pose(); }); h.root.rotation.y = h.yaw; } else { h.play(o.pose ?? 'Idle_Loop', 0); h.seek((o.time ?? 0.4) + i * (o.step ?? 0.37)); h.update(0.016); } line.push(h);
  }
  if (o.gaze || o.talk) for (const h of line) for (let i = 0; i < (o.beats ?? 60); i++) h.update(1 / 60);
  return { ms: performance.now() - t0, tris: line.map((h) => h.person!.geometry.index!.count / 3), wear: o.say ? line.map((h) => h.person!.dressed.spec.wear.map((w) => w.id).join(' ') + ' | ' + h.person!.dressed.spec.hair.id) : 0 };
};
(window as any).shot = (c: number[], w: number, hgt: number) => {
  r.camera.position.set(c[0], c[1], c[2]); r.camera.lookAt(c[3], c[4], c[5]); r.camera.fov = c[6]; r.camera.aspect = w / hgt; r.camera.updateProjectionMatrix(); r.camera.updateMatrixWorld(true); r.scene.updateMatrixWorld(true);
  for (let i = 0; i < 40; i++) updatePeople(i ? 0 : 1, r.camera, env.daylight, 50); r.exposure = env.exposure; r.render(0.016); r.render(0.016); return r.counters;
};
// one person doing something over time: legs driven by a velocity profile; prints how far planted feet slide, and leaves a figure standing at each of the given times
const simulate = (h: Humanoid, prof: (t: number) => { v: number; yaw: number; crouch?: number; left?: number; strafe?: boolean }, until: number, watch?: (t: number, h: Humanoid) => void) => {
  let v0 = 0, y0 = prof(0).yaw; h.yaw = y0; h.grounded = true; const dt = 1 / 60; for (let t = 0; t < until; t += dt) { const p = prof(t), l = p.left ?? 0; const w = (p.yaw - y0) / dt, a = (p.v - v0) / dt; h.stance.pitch = Math.max(-0.13, Math.min(0.13, a * 0.012)); h.stance.roll = Math.max(-0.2, Math.min(0.2, -w * p.v * 0.012)); v0 = p.v; y0 = p.yaw; h.yaw = p.yaw; h.move({ ahead: p.v, left: l, crouch: p.crouch, strafe: p.strafe }); h.root.position.x += (Math.sin(p.yaw) * p.v + Math.cos(p.yaw) * l) * dt; h.root.position.z += (Math.cos(p.yaw) * p.v - Math.sin(p.yaw) * l) * dt; h.update(dt); watch?.(t, h); }
};
const PROFILES: Record<string, (t: number) => any> = {
  speed: (t) => ({ v: t < 1 ? 0 : t < 3 ? Math.min(1.4, (t - 1) * 4) : t < 5 ? Math.min(4, 1.4 + (t - 3) * 6) : t < 7.5 ? Math.min(7, 4 + (t - 5) * 4) : Math.max(0, 7 - (t - 7.5) * 11), yaw: Math.PI / 2 }),
  curve: (t) => ({ v: 5.5, yaw: t * 1.4 }), crouch: (t) => ({ v: t < 0.6 ? 0 : 1.2, yaw: Math.PI / 2, crouch: Math.min(1, t * 4) }), side: (t) => ({ v: 0, left: 1.6, yaw: 0, strafe: true }), back: (t) => ({ v: -1.4, yaw: Math.PI / 2, strafe: true }), turn: (t) => ({ v: 0, yaw: Math.min(2.4, Math.max(0, t - 0.5) * 2.2) }),
};
(window as any).chrono = async (o: any) => {
  for (const h of line) h.dispose(); line = []; env.time = 10; for (let i = 0; i < 3; i++) env.update(0.01, new THREE.Vector3()); const out: any = {}, sex = o.sex ?? 'male';
  for (const [row, name] of o.rows.entries()) {
    const make = async () => { const h = new Humanoid(physics); await h.dress(leadSpec(sex, { ...START[sex as 'male'], ...(o.worn ?? {}) }), MOVE_SETS[sex as 'male']); h.root.position.set(o.x ?? 0, 0, -row * (o.back ?? 3)); r.scene.add(h.root); if (o.bag) await h.carry(o.bag, BAGS[o.bag as 'tote'].color, false, null); line.push(h); return h; };
    const h = await make(), feet = [h.map.toeL!, h.map.toeR!], last = feet.map(() => new THREE.Vector3()), sl: number[] = [], jump: number[] = [], hips = new THREE.Vector3(), hl = new THREE.Vector3(); let n = 0, down = 0, first = true, hv = 0;
    out.steps ??= Object.fromEntries([...h.gait.steps].map(([k, s]) => [k, [+s.v[0].toFixed(2), +s.v[1].toFixed(2), +s.dur.toFixed(2), +s.phase.toFixed(2)]]));
    simulate(h, PROFILES[name], o.until ?? 9, () => { h.root.updateMatrixWorld(true); feet.forEach((f, i) => { const p = f.getWorldPosition(new THREE.Vector3()), s = (h.stance as any).feet[i]; if (!first) { n++; if (s.down) { down++; sl.push(Math.hypot(p.x - last[i].x, p.z - last[i].z) * 60); } } last[i].copy(p); }); h.map.hips!.getWorldPosition(hips); if (!first) { const y = (hips.y - hl.y) * 60; jump.push(Math.abs(y - hv) * 60); hv = y; } hl.copy(hips); first = false; });
    sl.sort((a, b) => a - b); jump.sort((a, b) => a - b); out[name] = { down: +(down / n).toFixed(2), slideMed: +sl[sl.length >> 1]?.toFixed(3), slide95: +sl[Math.floor(sl.length * 0.95)]?.toFixed(3), hipAcc95: +jump[Math.floor(jump.length * 0.95)].toFixed(1), hipAccMax: +jump.at(-1)!.toFixed(1) }; h.dispose(); line.pop();
    for (const t of o.times) { const g = await make(); simulate(g, PROFILES[name], t); if (o.shift) g.root.position.x = o.shift * (o.times.indexOf(t) - (o.times.length - 1) / 2); }
  }
  return out;
};
// a small course with walls of several heights, a player with real keys, and dummies to fight
let course: any = null;
(window as any).start = async (o: any) => {
  if (!course) {
    const w = physics.world, body = w.createRigidBody(RAPIER.RigidBodyDesc.fixed()), box = (x: number, z: number, hx: number, hy: number, hz: number, col = 0x9a7a5a) => { w.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, hy, z).setCollisionGroups(groups(L.WORLD, ALL)), body); const m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), new THREE.MeshStandardMaterial({ color: col })); m.position.set(x, hy, z); m.castShadow = m.receiveShadow = true; r.scene.add(m); };
    w.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setCollisionGroups(groups(L.WORLD, ALL)), body);
    box(10, 6, 2, 0.45, 0.12); box(20, 6, 2, 0.5, 1.0, 0x4a6a8a); box(30, 6, 2, 0.55, 2.5); box(40, 6, 2, 0.95, 2.5, 0x8a8a8a); box(50, 6, 2, 0.08, 6); for (let i = 0; i < 6; i++) box(60, 4 + i * 0.35, 2, 0.08 + i * 0.08, 0.18, 0xb0a080);
    box(70, 6, 2, 1.8, 3, 0x777777);
    course = { input: new Input(r.renderer.domElement), cam: new FollowCamera(r.camera, physics) };
  }
  for (const h of line) h.dispose(); line = []; course.p?.humanoid.dispose(); course.p?.body.dispose(); for (const n of course.npcs ?? []) n.dispose(); course.npcs = [];
  const p = (course.p = new Player(physics, new THREE.Vector3(o.x ?? 0, 0, 0))); await p.init(leadSpec(o.sex, { ...START[o.sex as 'male'], ...(o.worn ?? {}) }), MOVE_SETS[o.sex as 'male']); r.scene.add(p.humanoid.root); p.teleport(new THREE.Vector3(o.x ?? 0, o.y ?? 0.02, 0), 0); p.body.vy = 0; if (o.weapon) p.equip(o.weapon);
  course.cam.yaw = Math.PI; course.input.down.clear(); course.input.mouseDown = [false, false, false]; (course.input as any).pressed.clear(); course.t = 0; course.log = [];
  for (const [i, z] of (o.foes ?? []).entries()) { const n = new NPC(physics, new THREE.Vector3((o.x ?? 0) + (i ? 0.7 : 0), 0, z), false); await n.init('student'); n.brave = true; n.state = o.angry ? 'fight' : 'idle'; (n as any).timer = 99; n.humanoid.yaw = Math.PI; r.scene.add(n.humanoid.root); n.onPunchPlayer = (m: any) => { if (p.dodging) course.log.push([course.t.toFixed(2), 'dodged']); else { course.log.push([course.t.toFixed(2), p.guarding ? 'blocked' : 'hit']); if (!p.guarding) p.hurt(m.position, 1); } }; course.npcs.push(n); }
  p.findFoe = () => course.npcs.find((n: any) => n.upright && n.position.distanceTo(p.position) < 7) ?? null; p.onBump = (_w: any, s: number) => course.log.push([course.t.toFixed(2), 'bump', +s.toFixed(1)]);
  p.onPunch = (_o: any, d: any, m: any) => { const n = course.npcs.find((x: any) => x.upright && x.position.distanceTo(p.position) < m.reach); course.log.push([course.t.toFixed(2), n ? 'landed ' + Math.round(m.damage[0]) : 'missed']); n?.punched(d.clone().multiplyScalar(m.force), m.damage[0], m.knock); return !!n; };
};
(window as any).run = (keys: [number, string, boolean][], until: number) => {
  const { p, cam, input } = course, dt = 1 / 60; while (course.t < until) { for (const [t, k, on] of keys) if (t >= course.t && t < course.t + dt) { if (k.startsWith('M')) { input.mouseDown[+k[1]] = on; if (on) input.mousePressed[+k[1]] = true; } else if (on) { if (!input.down.has(k)) input.pressed.add(k); input.down.add(k); } else input.down.delete(k); }
    const was = p.humanoid.currentName; p.update(dt, input, cam); for (const n of course.npcs) n.update(dt, null, p.position, p.onFoot); physics.step(dt); cam.update(dt, input, p.position, { moveVel: p.velocity }); input.endFrame(); if (p.humanoid.currentName !== was) course.log.push([course.t.toFixed(2), p.humanoid.currentName]); course.t += dt; }
  const q = p.position; return { x: +q.x.toFixed(2), y: +q.y.toFixed(2), z: +q.z.toFixed(2), v: +p.speed.toFixed(1), state: p.state, busy: p.busy };
};
(window as any).courseLog = () => JSON.stringify(course.log);
(window as any).look = (c: number[], fov: number, W: number, H: number) => { const q = course.p.position, m = course.npcs[0]?.position; const x = q.x, z = m ? (q.z + m.z) / 2 : q.z; (window as any).shot([x + c[0], c[1], z + c[2], x, c[3], z, fov], W, H); return r.renderer.domElement.toDataURL('image/jpeg', 0.85); };
let car: any = null;
(window as any).car = async (o: any) => { const { Vehicle } = await import('./src/vehicles/Vehicle'); const { loadCars } = await import('./src/vehicles/CarModels'); const { loadKeke } = await import('./src/vehicles/KekeModel') as any; await loadCars(); await loadKeke?.(); for (const h of line) h.dispose(); line = []; env.time = 10; for (let i = 0; i < 3; i++) env.update(0.01, new THREE.Vector3());
  if (car) { car.dispose(); car = null; } car = new Vehicle(physics, o.kind, new THREE.Vector3(0, 0.9, 0), 0, o.color ?? 0x8a1c1c, 5); r.scene.add(car.root); car.render(1); const s_ = car.spec; car.root.position.set(0, -s_.wheelY + 0.12 + s_.wheels[0].radius, 0); s_.wheels.forEach((w: any, i: number) => car.mesh.wheels[i].position.y = s_.wheelY - 0.12); const steps: number[] = []; let t0 = performance.now(); while (!o.plain && car.door && !car.door.prepare()) { const t = performance.now(); steps.push(Math.round(t - t0)); t0 = t; } steps.push(Math.round(performance.now() - t0)); t0 = performance.now(); if (car.door && !o.plain) car.door.swing(o.open ?? 1); const t1 = 0, t2 = t0, t3 = performance.now(); (window as any).marks = steps.join(' ');  t0 = 0; car.root.updateMatrixWorld(true); return { cabin: Math.round(t1 - t0), door: Math.round(t3 - t2), y: car.root.position.y, marks: (window as any).marks, tris: (car.door as any)?.leaf?.children.length }; };
// plants on the plain ground: { row: [[kind, x, z, scale?, seed index?], …], hour, far } — `far` shows what stands for them in the distance
let garden: THREE.Group | null = null;
(window as any).plants = async (o: any) => {
  const T = await import('./src/world/Trees'), { Foliage } = await import('./src/world/Foliage'); for (const h of line) h.dispose(); line = []; garden?.removeFromParent(); env.time = o.hour ?? 10; for (let i = 0; i < 3; i++) env.update(0.01, new THREE.Vector3());
  const breeze = { clock: { value: 2 }, blow: { value: new THREE.Vector3(1, 0, o.wind ?? 0.1) } }, leaf = T.leafMaterial(breeze), bark = T.barkMaterial(breeze), f = new Foliage(), kinds = new Map<string, THREE.Matrix4[]>();
  for (const [k, x, z, s = 1, turn = 0] of o.row) { const m = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(s, s, s)).setPosition(x, 0, z); kinds.set(k, [...(kinds.get(k) ?? []), m]); }
  for (const [k, at] of kinds) T.plant(k as any, at, f, leaf, bark, { near: 200, far: 900, shadow: 200 }); f.finalize(); f.update(1, new THREE.Vector3(0, 0, o.far ? -2000 : 0), true); if (o.far) for (const m of f.group.children) m.visible = !(m as THREE.InstancedMesh).isInstancedMesh;
  garden = f.group; r.scene.add(garden); await new Promise((ok) => setTimeout(ok, 700)); let tris = 0; f.group.traverse((m) => { const q = m as THREE.InstancedMesh; if (q.isInstancedMesh && q.visible) tris += ((q.geometry.index?.count ?? q.geometry.attributes.position.count) / 3) * q.count; }); return { tris, per: Object.fromEntries([...kinds].map(([k, a]) => [k, a.length])) };
};
// a lead in one of the seats of the vehicle that `car` put down: { sex, worn, seat } (below 0: the driver's)
(window as any).seat = async (o: any) => { for (const h of line) h.dispose(); line = []; const h = new Humanoid(physics); await h.dress(leadSpec(o.sex, { ...START[o.sex as 'male'], ...(o.worn ?? {}) }), MOVE_SETS[o.sex as 'male']); h.person!.hold = true; car.sit(h, o.seat ?? -1, 0); for (let i = 0; i < 90; i++) h.update(1 / 60); line.push(h); };
(window as any).swing = (k: number) => { const t = performance.now(); car.door?.swing(k); return performance.now() - t; };
(window as any).greet = async (o: any) => {
  for (const h of line) h.dispose(); line = []; env.time = 10; for (let i = 0; i < 3; i++) env.update(0.01, new THREE.Vector3());
  const a = new Humanoid(physics), b = new Humanoid(physics); await a.dress(leadSpec(o.sex, { ...START[o.sex as 'male'], ...(o.worn ?? {}) }), MOVE_SETS[o.sex as 'male']); await b.dress(cast('student', o.sex, o.seed ?? 48, { day: 2 })); a.root.position.set(-(o.gap ?? 1.4) / 2, 0, 0); b.root.position.set((o.gap ?? 1.4) / 2, 0, 0); a.yaw = Math.PI / 2 - 0.5; b.yaw = -Math.PI / 2 + 0.3; r.scene.add(a.root, b.root); line.push(a, b); for (const h of line) { h.person!.hold = true; h.grounded = true; h.move({ ahead: 0, left: 0 }, 0); h.update(0.016); }
  (window as any).G2 = new Greeting(a, b, o.kind, o.share ?? 0.5);
};
(window as any).whoIs = () => JSON.stringify(line.map((h) => (h.person as any)?.spec?.clothes ?? (h.person as any)?.spec));
(window as any).greetTo = (t: number) => { const g = (window as any).G2 as Greeting; while (g.t < t && g.step(1 / 60)) { for (const [i, h] of line.entries()) { h.root.position.copy(g.spot(i as 0 | 1)); h.yaw = g.yaw(i as 0 | 1); h.update(1 / 60); } g.pose(); } const W = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()); for (const h of line) h.root.updateMatrixWorld(true); const hr = line.map((h) => { const m = h.build!.handR!; return h.map.handR!.localToWorld(m.finger.clone().multiplyScalar(m.length * 0.5 / h.model.scale.x)); });
  // how deep each arm is in the other's trunk: an ellipse round the line from hips to neck, in cm; and where the wrist is in the other's own directions
  const deep = (h: Humanoid, o: Humanoid, s: 'L' | 'R') => { const p = [W(h.map[`upperarm${s}`]!), W(h.map[`forearm${s}`]!), W(h.map[`hand${s}`]!)], fing = h.map[`hand${s}`]!.localToWorld(h.build![`hand${s}`]!.finger.clone().multiplyScalar(h.build![`hand${s}`]!.length * 0.9 / h.model.scale.x)); p.push(fing); const hip = W(o.map.hips!), neck = W(o.map.neck!), k = o.model.scale.y, c = Math.cos(o.yaw), n = Math.sin(o.yaw); let worst = 0, at = 0; const local = (q: THREE.Vector3) => { const u = Math.min(1, Math.max(0, (q.y - hip.y) / (neck.y - hip.y))), x = q.x - (hip.x + (neck.x - hip.x) * u), zz = q.z - (hip.z + (neck.z - hip.z) * u); return [c * x - n * zz, n * x + c * zz, u]; };
    for (let i = 0; i < 3; i++) for (let j = 0; j <= 12; j++) { const q = p[i].clone().lerp(p[i + 1], j / 12); if (q.y > neck.y - 0.02 * k) continue; const [x, zz] = local(q), a = 0.165 * k, d = 0.115 * k, e = Math.hypot(x / a, zz / d); if (e < 1) { const v = (1 - e) * Math.min(a, d); if (v > worst) { worst = v; at = i + j / 12; } } }
    const w = local(p[2]); return `${s}${(worst * 100).toFixed(1)}@${at.toFixed(1)} w(${w.slice(0, 2).map((v) => (v * 100).toFixed(0))},${((p[2].y - o.root.position.y) / k).toFixed(2)})`; };
  const chest = W(line[0].map.spine3!).distanceTo(W(line[1].map.spine3!)), hd = W(line[0].map.head!).distanceTo(W(line[1].map.head!)); return { t: +g.t.toFixed(2), palms: +hr[0].distanceTo(hr[1]).toFixed(3), gap: +line[0].root.position.distanceTo(line[1].root.position).toFixed(2), chest: +chest.toFixed(2), heads: +hd.toFixed(2), a: [deep(line[0], line[1], 'R'), deep(line[0], line[1], 'L')].join(' '), b: [deep(line[1], line[0], 'R'), deep(line[1], line[0], 'L')].join(' ') }; };
// one person through a clip: frames side by side
(window as any).strip = async (o: any) => {
  for (const h of line) h.dispose(); line = []; env.time = 10; for (let i = 0; i < 3; i++) env.update(0.01, new THREE.Vector3()); const n = o.n ?? 8, out = [];
  for (const [row, clip] of o.clips.entries()) for (let i = 0; i < n; i++) { const h = new Humanoid(physics); await h.dress(leadSpec(o.sex ?? 'male'), MOVE_SETS[(o.sex ?? 'male') as 'male']); h.root.position.set((i - (n - 1) / 2) * (o.gap ?? 1), 0, -row * (o.back ?? 3)); h.yaw = o.turn ?? 1.2; r.scene.add(h.root); line.push(h); const a = h.play(clip, 0, { restart: true }); if (!a) { out.push('no ' + clip); break; } h.seek((i / (n - 1)) * a.getClip().duration * 0.999); h.update(0); }
  return out;
};
Object.assign(window as any, { ready: true, line: () => line, THREE, env, r });
