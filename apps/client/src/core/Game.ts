import * as THREE from 'three';
import { Story, type Place, type StoryHost, type StorySave } from '../gameplay/Story';
import { NAMES, story as chapters } from '../gameplay/Chapters';
import { people, waiting, type Person, unseen } from '../gameplay/People';
import { Academics, clockText, DAYS, EXAM_HALL, NEEDED, weekday, type AcademicsSave, type Door } from '../gameplay/Academics';
import { Hold } from './Controls';
import { RoadRage } from './RoadRage';
import { NOT_HER, SAYS } from '../actors/Temper';
import type { Pad } from './Gamepad';
import { StoryStage } from './StoryStage';
import { ExamScene, LectureScene, type HallStage } from './HallScenes';
import { LectureHall } from '../world/LectureHall';
import { ConvocationHall } from '../world/ConvocationHall';
import { Queue } from '../world/Queue';
import { Convocation } from './Convocation';
import { SchoolUI } from '../ui/School';
import { ShotFX } from '../render/ShotFX';
import { TyreFX } from '../render/TyreFX';
import { BLAST, force, Havoc, type BlowKind } from './Havoc';
import { Lightning } from '../render/Lightning';
import { Rain } from '../render/Rain';
import { water, wetWorld } from '../render/Water';
import { PlaceEditor } from '../ui/PlaceEditor';
import { PerfOverlay, FrameStats } from '../ui/PerfOverlay';
import { PROFILES } from '../render/Profiles';
import { setCastShadow } from '../render/Batching';
import { HostelRoom } from '../world/HostelRoom';
import { Film, Opening } from './Opening';
import { FILMS } from '../gameplay/Openings';
import { MOVE_SETS } from '../anim/MoveSets';
import { BAGS, CARRIES, FIRST_LAPTOP, LAPTOPS, PACKED, WARDROBE, begChance, look, status, statusName, type BagKind, type LaptopKind } from '../gameplay/Wardrobe';
import { ROOMMATES, sleepUntil, sapaAfterSleep, deposit, withdraw, canTakeAmmo } from '../gameplay/Hostel';
import type { Building } from '../world/OSMWorld';
import { Inventory, ORDER, WEAPONS, type WeaponId, type WeaponSpec } from '../gameplay/Inventory';
import { Renderer, type Quality } from '../render/Renderer';
import { Environment } from '../render/Environment';
import { FollowCamera } from '../render/FollowCamera';
import { Physics, L, groups } from '../physics/Physics';
import { OSMWorld } from '../world/OSMWorld';
import { CHASSIS_Y } from '../world/ParkedCars';
import { Input } from './Input';
import { HUD } from '../ui/HUD';
import { Audio } from './Audio';
import { Soundtrack } from './Soundtrack';
import { Soundscape } from './Soundscape';
import { CampusCrowd } from '../gameplay/CampusCrowd';
import { Vendors, WARES, kekeFare, okadaFare, OKADA_LINES } from '../gameplay/Vendors';
import type { Post } from '../world/GateLife';
import { Settings, type SettingsData } from './Settings';
import { SettingsPanel } from '../ui/SettingsPanel';
import { Humanoid, loadRig } from '../actors/Humanoid';
import { PACE } from '../actors/Stride';
import { Player } from '../actors/Player';
import { Crew } from '../actors/Crew';
import { Radio, slotAt } from './Radio';
import { myStation } from './MyMusic';
import { Greetings, WAY_LABEL } from './Greetings';
import { braking, Boarding } from '../actors/Boarding';
import { KekeRide } from './KekeRide';
import { NPC, LINES_BEG_NO, LINES_BUMP, LINES_BEG_RICH, LINES_BEG_YES, LINES_FLEE, LINES_HAIL } from '../actors/NPC';
import { loadCars } from '../vehicles/CarModels';
import { loadOkada } from '../vehicles/OkadaModel';
import { loadKeke } from '../vehicles/KekeModel';
import { loadWreck } from '../vehicles/Wreck';
import { Vehicle, passengerCar, type Knock, type VehicleKind } from '../vehicles/Vehicle';
import { TrafficManager, AIDriver, whoDrove } from '../vehicles/Traffic';
import { dress, startPeople, undress, updatePeople } from '../people/People';
import { leadSpec, START, styleOf, type Worn } from '../gameplay/Closet';
import { DressingRoom, putOn, type DressingHost, type Outfit, type Section } from './DressingRoom';
import { DressingPanel } from '../ui/DressingPanel';
import type { Role } from '../people/Looks';
import type { CharacterBody } from '../actors/CharacterBody';
import { road } from '../vehicles/Drive';
import { Wanted, type Crime } from '../gameplay/Wanted';
import { loadAnimSource } from '../anim/AnimLibrary';
import { writeSave, type SaveData } from '../gameplay/Save';
import { dayOf, FIRST_DAY, later, longDate, shortDate } from './Calendar';
import { describe, driverSpeed, hold, outdoors, SKIES, windTo } from '../gameplay/Weather';
import { title } from './names';
import { Guide, type Target } from './Guide';
import { MapSheet } from '../ui/MapSheet';
import { BigMap, type MapState } from '../ui/BigMap';
import { Radar } from '../ui/Radar';
import { fixedPlaces, type MapPlace } from '../ui/MapPlaces';
import { edgeDistance, type Region } from '../world/Regions';
import { clamp, pick, pointInPolygon, rand } from './math';

interface Pickup { mesh: THREE.Object3D; value: number; t: number }
type Flow = 'scene' | 'play' | 'hall' | 'set' | 'busted' | 'wasted';

/** pedestrians around the player at the busiest moment (a class change); the schedule scales this down */
const NPC_TARGET: Record<Quality, number> = { low: 18, medium: 32, high: 44 };
const TRAFFIC_TARGET: Record<Quality, number> = { low: 7, medium: 12, high: 16 };
/** how much of the back of the convocation hall is taken */
const HALL_FULL: Record<Quality, number> = { low: 0.35, medium: 0.6, high: 1 };
/** how many people stand in a queue */
const QUEUE: Record<Quality, number> = { low: 40, medium: 70, high: 110 };
/** and how many different ones there are among them, each in many colours */
const KINDS: Record<Quality, number> = { low: 6, medium: 9, high: 12 };


/** how many of the puffs of a fire or a blast are drawn */
const PLENTY: Record<Quality, number> = { low: 0.55, medium: 0.85, high: 1 };

/** no mission target at the moment */
const NOWHERE = new Guide({ route: () => null });

/** Who walks by: mostly students on campus, everybody in the town. */
function passerBy(campus: boolean): Role { const r = Math.random(); return campus ? (r < 0.8 ? 'student' : r < 0.87 ? 'lecturer' : r < 0.92 ? 'staff' : r < 0.94 ? 'cleaner' : r < 0.97 ? 'trader' : 'elder') : r < 0.5 ? 'student' : r < 0.66 ? 'trader' : r < 0.76 ? 'driver' : r < 0.86 ? 'elder' : r < 0.95 ? 'staff' : 'rider'; }

export class Game {
  r: Renderer;
  physics = new Physics();
  input: Input;
  env!: Environment;
  world!: OSMWorld;
  cam!: FollowCamera;
  hud = new HUD();
  audio = new Audio();
  soundtrack: Soundtrack;
  soundscape = new Soundscape(this.audio);
  private ssTimer = 0;
  player!: Player;
  vehicles: Vehicle[] = [];
  traffic!: TrafficManager;
  npcs: NPC[] = [];
  guards: NPC[] = [];
  securityDrivers: AIDriver[] = [];
  pickups: Pickup[] = [];
  wanted = new Wanted();
  money = 2500;
  sapa = 0.85;
  flow: Flow = 'play';
  private flowTimer = 0;
  private bustT = 0;
  private spawnT = 0;
  crowd!: CampusCrowd;
  vendors!: Vendors;
  private locT = 0;
  /** where the player is: the area, and the building or street in it */
  private location = { area: '', spot: '' };
  private area: Region | null = null;
  private spot = '';
  private clock = new THREE.Clock();
  private rain!: Rain;
  private lightning!: Lightning;
  private headlight!: THREE.SpotLight;
  private cashGeo = new THREE.BoxGeometry(0.16, 0.05, 0.08);
  private cashMat = new THREE.MeshStandardMaterial({ color: 0x7ac47a, emissive: 0x2a7a2a, emissiveIntensity: 0.6 });
  private sapaWarned = false;
  private saveT = 30;
  stats = { hustles: 0, earned: 0 };
  gender: 'male' | 'female' = 'male';

  constructor(container: HTMLElement, public quality: Quality, readonly settings = new Settings()) {
    this.soundtrack = new Soundtrack(settings);
    this.r = new Renderer(container, quality);
    this.r.setQuality(quality, settings.get('renderScale'));
    this.input = new Input(this.r.renderer.domElement);
  }

  get scene() { return this.r.scene; }

  /** Everything that does not depend on who is played. Follow with `loadLead`. */
  async loadWorld(progress: (t: string) => void) {
    progress('Starting physics…');
    await this.physics.init();
    this.env = new Environment(this.scene, this.r.renderer, this.quality === 'high' ? 4096 : this.quality === 'medium' ? 2048 : 1024);
    await Promise.all([loadCars(), loadKeke(), loadOkada(), loadWreck(), startPeople(this.quality, this.r.renderer)]);
    this.world = new OSMWorld(this.physics, this.scene, PROFILES[this.quality]);
    await this.world.load(progress); wetWorld(this.world.group); this.rain = new Rain(this.scene, this.world.group, this.quality); this.lightning = new Lightning(this.scene);
    this.lightning.onStrike = (channels) => { const e = this.r.camera.position; this.soundscape.thunder(channels.map(({ points, power }) => ({ power, at: points.flatMap((p) => [p.x - e.x, p.y - e.y, p.z - e.z]) }))); };
    this.crowd = new CampusCrowd(this.world.roads, this.world.named);
    this.vendors = new Vendors(this.world.posts, (post) => this.spawnVendor(post));
    if (new URLSearchParams(location.search).has('placeedit')) {
      const { buildings, ...extras } = this.world.places;
      this.placeEditor = new PlaceEditor(this.scene, this.r.camera, this.world.group, this.world.buildings, buildings, extras, this.world.regions.data, () => this.world.regions.at(this.player.position.x, this.player.position.z));
    }
    this.cam = new FollowCamera(this.r.camera, this.physics);
    this.cam.yaw = this.world.spawnYaw; this.cam.pitch = -0.04; // level enough to take in the whole gate
    this.traffic = new TrafficManager(this.physics, this.world.roads, this.scene, this.vehicles);

    progress('Loading animations…');
    await loadAnimSource();
    this.player = new Player(this.physics, this.world.spawn);
    progress('Parking kekes…');
    this.spawnParked();
    progress('Students resuming…');
    await this.spawnStartingCrowd();
    progress('Sounds…');
    this.radio = new Radio(this.audio, import.meta.env?.BASE_URL ?? '/'); this.radio.onChange = (st, it, tuned) => this.onRadio(st, it, tuned); await this.radio.load(); this.radio.put(await myStation()); SettingsPanel.onMusic = (st) => this.radio.put(st);
    await this.audio.load(['engine', 'engine-motorcycle', 'skid', 'impact', 'walking', 'jump', 'land', 'ambience']);

    this.headlight = new THREE.SpotLight(0xfff1d0, 0, 45, 0.55, 0.5, 1.2);
    this.scene.add(this.headlight, this.headlight.target);

    const sheet = new MapSheet(this.world), hud = this.hud.root;
    this.own = new Guide(this.world.roads, true); this.job = new Guide(this.world.roads);
    this.radar = new Radar(hud.querySelector('#minimap')!, hud.querySelector('.ways')!, sheet); this.map = new BigMap(hud, sheet);
    this.map.onTarget = (t) => { this.own.set(t); this.audio.uiTick(!!t); };
    this.physics.onFixed.push((dt) => this.fixed(dt));
    this.wanted.onChange = (lvl, prev) => this.onWantedChange(lvl, prev);
  }

  /** Fetch both leads and bake their moves, so that either is ready the moment it is chosen. */
  async preloadLeads() { for (const g of ['male', 'female'] as const) { await loadRig(g, MOVE_SETS[g]); await dress(leadSpec(g)).then((d) => d && undress(d)); } }

  async loadLead(gender: 'male' | 'female') {
    this.gender = gender;
    this.worn = { ...START[gender] }; this.closet = []; this.outfits = [];
    await this.player.init(leadSpec(gender, this.worn), MOVE_SETS[gender]);
    this.bags = [...CARRIES[gender].owned]; this.bag = CARRIES[gender].worn; this.laptop = FIRST_LAPTOP[gender]; this.laptops = [this.laptop]; this.packed = PACKED[gender];
    this.applyOutfit(); this.player.humanoid.called = gender === 'male' ? 'Dare' : 'Favour';
    this.scene.add(this.player.humanoid.root);
    this.player.humanoid.root.position.copy(this.world.spawn);
    this.player.humanoid.yaw = this.world.spawnYaw + Math.PI;
    this.player.onPunch = (o, d, m) => this.playerPunch(o, d, m);
    this.player.onUse = () => this.tryEnterVehicle();
    this.player.onSignature = () => this.audio.play('jump', 0.4, 0.8);
    this.player.findFoe = () => this.foeAhead(); this.player.onBump = (who, speed) => this.bumped(who, speed);
    this.player.onBody = (what, force) => { if (what === 'grab') this.audio.play('impact', 0.22, 1.9); else this.audio.play(what === 'jump' ? 'jump' : 'land', 0.25 + 0.5 * force, what === 'roll' ? 0.8 : 1.1 - 0.25 * force); };
    this.player.onShoot = () => this.playerShoot();
    this.scene.add(this.player.gun);
    this.fx = new ShotFX(this.scene);
    this.tyres = new TyreFX(this.scene);
    this.havoc = new Havoc(this.scene, this.audio, this.fx, { knocked: (k) => this.onKnock(k), caught: (v) => this.onFire(v), soon: (at) => { for (const i of (this.world.parked?.within(at.x, at.z, 6.5) ?? []).slice(0, 4)) this.wakeParked(i); }, blew: (v, at) => this.onBlast(v, at) });
    this.havoc.prepare(); this.havoc.plenty = PLENTY[this.quality]; this.havoc.soft = !this.settings.get('flashes');
    road.at = (x, z) => this.world.surfaces.at(x, z); await this.prepareCabins();
  }
  /** The inside of each kind of car, made once while the game loads, so that opening the first door does not hold everything up. */
  private cabinsReady = false;
  private async prepareCabins() {
    if (this.cabinsReady) return; this.cabinsReady = true;
    for (const [i, k] of (['saloon', 'suv', 'suv08', 'korope'] as const).entries()) { const v = new Vehicle(this.physics, k, new THREE.Vector3(i * 9, -60, 0), 0, 0xffffff, 0); while (v.door && !v.door.prepare()); v.dispose(); await new Promise((r) => setTimeout(r, 0)); }
  }

  /** Restore a saved game (called after loading, before start). */
  applySave(d: SaveData) {
    this.money = d.money; this.sapa = d.sapa; this.env.time = d.time; this.stats = { ...d.stats }; this.doneMissions = d.missions ?? []; this.savedStory = d.story; this.savedSchool = d.school;
    this.player.health = d.health;
    const at = new THREE.Vector3(...d.pos);
    this.player.respawn(at, this.scene);
    this.player.health = Math.max(30, d.health);
    this.lastHour = d.time; this.worn = d.worn ? { ...START[this.gender], ...d.worn } : putOn(look(this.gender, d.outfit ?? 0).worn, START[this.gender]); this.closet = d.closet ?? []; this.outfits = d.outfits ?? []; { const c = CARRIES[this.gender], mine = (d.bags ?? c.owned).filter((b): b is BagKind => c.all.includes(b as BagKind)); this.bags = mine; this.bag = d.bag === undefined ? c.worn : mine.find((b) => b === d.bag) ?? null; if (d.laptops) { this.laptops = d.laptops.filter((l): l is LaptopKind => l in LAPTOPS); this.laptop = this.laptops.find((l) => l === d.laptop) ?? null; } this.packed = d.packed ?? true; } this.stash = d.stash ?? 0; this.day = d.day ?? FIRST_DAY; this.ammoDay = d.ammoDay;
    this.applyOutfit();
    if (d.weapons) { const inv = new Inventory(d.weapons.owned as WeaponId[], d.weapons.current as WeaponId); this.player.inv.owned = inv.owned; this.player.equip(inv.current); }
    if (d.ammo) { this.player.pistol.mag = d.ammo[0]; this.player.pistol.reserve = d.ammo[1]; }
    this.resumed = true;
  }
  private resumed = false;
  // hostel
  private room: HostelRoom | null = null;
  /** daps, hugs, waves and a respectful good morning */
  readonly greetings = new Greetings({ player: () => this.player, npcs: () => this.npcs, gender: () => this.gender, hour: () => this.env.time, sound: (k, at) => this.havoc?.noises.play(k, at, k === 'slap' ? 0.9 : 0.6), say: (w, t, ms) => this.hud.subtitle(w, t, ms), later: (t, fn) => this.later(t, fn), looser: () => !!this.story?.done.includes('sit-down') });
  inRoom = false;
  private roomDoor = new THREE.Vector3();
  private roomDoorYaw = 0;
  /** `story`: may be used outside the room. `keep`: a choice that has to be made. */
  private roomMenu: { title: string; sub: string; items: { label: string; desc?: string; right?: string; fn: () => void }[]; sel: number; back?: () => void; story?: boolean; keep?: boolean } | null = null;
  private roomBusy = false;
  private roomTalkT = 20;
  private hailT = 40;
  /** what the lead has on, has bought, and has put together as outfits */
  worn: Worn = {}; closet: string[] = []; outfits: Outfit[] = [];
  private dressing: DressingRoom | null = null;
  /** bags this lead owns, and the one on them now */
  bags: BagKind[] = [];
  bag: BagKind | null = null;
  laptops: LaptopKind[] = [];
  laptop: LaptopKind | null = null;
  /** the laptop goes in the bag; otherwise it stays open on the desk */
  packed = true;
  stash = 0;
  /** the clock and the calendar are the sky's (render/Environment.ts) */
  private get day() { return this.env.day; }
  private set day(d: number) { this.env.day = d; }
  private ammoDay: number | undefined;
  private doneMissions: string[] = [];
  private savedStory?: StorySave;
  private savedSchool?: AcademicsSave;
  /** the story, the school record behind it, and its people in the world */
  story!: Story;
  school!: Academics;
  stage!: StoryStage;
  private schoolUI = new SchoolUI(this.hud.root);
  private hall: LectureHall | null = null;
  private inHall: LectureScene | ExamScene | null = null;
  private storyMenu: Parameters<StoryHost['menu']>[0] = null;
  /** the player's own target, set on the map, and the one of the mission: each with its own way there */
  own!: Guide;
  job!: Guide;
  map!: BigMap;
  private radar!: Radar;
  private places: MapPlace[] = [];
  /** the signs on the map that come and go: the next class, people to meet, your room */
  private signs: MapPlace[] = [];
  private fx!: ShotFX;
  private tyres!: TyreFX;
  /** crashes, fires, explosions and wrecks */
  havoc!: Havoc;
  private timers: { t: number; fn: () => void }[] = [];
  private stealTarget: Vehicle | null = null;
  /** developer overlay (F3 / ?dev) and the stats behind it */
  private placeEditor?: PlaceEditor;
  private perf = new PerfOverlay(new URLSearchParams(location.search).has('dev'));
  frameStats = new FrameStats(1200);
  simStats = new FrameStats(120);
  private bench: { stops: { x: number; z: number; label: string }[]; i: number; t: number; out: Record<string, unknown>[] } | null = null;
  /** weapon wheel (hold Tab) */
  /** E was last pressed to answer the phone, so it is not a look to the right */
  private eBusy = false;
  private wheelOpen = false;
  private wheelVec = new THREE.Vector2();
  private wheelPick: WeaponId = 'fist';
  private weaponShowT = 0;
  /** what the centre dot is over: a person, for the red reticle */
  private aimOnPerson = false;
  private shotKick = 0;
  /** run fn after `sec` seconds of simulated time */
  private later(sec: number, fn: () => void) { this.timers.push({ t: this.simTime + sec, fn }); }
  /** Feed the soundscape: people within 25 m, the nearest generator, and which way the camera faces. */
  private updateSoundscape(dt: number) {
    this.ssTimer -= dt;
    if (this.ssTimer > 0) return;
    const step = 0.25; this.ssTimer = step;
    const cam = this.r.camera.position;
    let crowd = 0;
    if (!this.inRoom) for (const n of this.npcs) { const q = n.position; if ((q.x - cam.x) ** 2 + (q.z - cam.z) ** 2 < 625) crowd++; }
    let gen: [number, number] | null = null, best = Infinity;
    if (!this.inRoom) for (const [x, z] of this.world.gensets) { const d = (x - cam.x) ** 2 + (z - cam.z) ** 2; if (d < best) { best = d; gen = [x - cam.x, z - cam.z]; } }
    const fwd = this.r.camera.getWorldDirection(new THREE.Vector3());
    this.soundscape.update(step, this.env.time, crowd, gen, Math.atan2(-fwd.x, -fwd.z));
  }

  paused = false;
  private wasLocked = false;

  private settingsBound = false;
  /** Apply settings live. Called once the world exists; then on every change. */
  bindSettings() {
    if (this.settingsBound) return;
    this.settingsBound = true;
    let first = true;
    this.settings.subscribe((s: SettingsData, changed) => {
      const has = (k: keyof SettingsData) => changed.includes(k);
      if (!first && has('quality')) this.urlQuality = null; // the player picked a quality: the URL override ends
      first = false;
      if (has('quality') || has('renderScale')) {
        const q = this.urlQuality ?? s.quality;
        if (q !== this.quality || has('renderScale')) {
          this.quality = q;
          this.r.setQuality(q, s.renderScale); this.rain.setQuality(q); if (this.havoc) this.havoc.plenty = PLENTY[q];
          this.env.setShadowRes(q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024);
          this.world.setProfile(PROFILES[q]);
          this.world.foliage.update(0, this.r.camera.position, true);
        }
      }
      if (has('fov')) this.cam.baseFov = s.fov;
      if (has('keySpeed')) this.cam.keySpeed = s.keySpeed;
      if (has('follow')) this.cam.follow = s.follow;
      if (has('mouse')) this.cam.sensitivity = 0.0022 * s.mouse;
      if (has('invertY')) this.cam.invertY = s.invertY;
      if (has('view')) this.cam.drive.set(s.view);
      if (has('sway')) this.cam.drive.sway = s.sway;
      if (has('volMaster')) this.audio.setVolume('master', s.volMaster);
      if (has('volSfx')) this.audio.setVolume('sfx', s.volSfx);
      if (has('volVehicles')) this.audio.setVolume('vehicles', s.volVehicles);
      if (has('volAmbience')) this.audio.setVolume('ambience', s.volAmbience);
      if (has('volRadio')) this.audio.setVolume('radio', s.volRadio);
      if (has('volUI')) this.audio.setVolume('ui', s.volUI);
      if (has('subtitles')) this.hud.subtitlesOn = s.subtitles;
      if (has('flashes')) { this.lightning.soft = !s.flashes; if (this.havoc) this.havoc.soft = !s.flashes; }
      if (has('showFps')) this.hud.showFps(s.showFps);
      if (has('padNames')) this.pad?.rename();
      if (has('arrows') || has('padNames')) this.setDevice();
    });
  }
  /** The gamepad, if the page has one (main.ts). It plays by the Joystick scheme's rules, so that is on while the pad is in use. */
  private pad?: Pad;
  usePad(pad: Pad) {
    this.pad = pad;
    pad.host = {
      input: this.input, sensitivity: () => this.cam.sensitivity, onUse: () => this.setDevice(), onLost: () => { if (this.flow === 'play' && !this.paused && !this.map?.open) this.pause(true); },
      where: () => this.map?.open ? 'map' : this.roomMenu || this.dressing?.open ? 'menu' : this.tale?.ringing ? 'ring' : this.flow === 'hall' ? 'hall' : this.flow === 'scene' || this.flow === 'set' ? 'scene' : this.player?.state === 'driving' && !this.player.riding ? 'drive' : 'foot',
    };
    this.setDevice();
  }
  private setDevice() {
    const pad = !!this.pad?.on, keys = pad || this.settings.get('arrows'); this.input.arrows = keys; this.hud.setScheme(keys, pad ? this.pad!.names : undefined);
    if (keys && document.pointerLockElement) document.exitPointerLock?.();
  }
  /** a ?q= URL override wins over the saved quality (for testing), without being saved */
  urlQuality: Quality | null = null;

  private settingsPanel?: SettingsPanel;
  openSettings() {
    if (this.settingsPanel) return;
    this.settingsPanel = new SettingsPanel(this.settings, () => { this.settingsPanel = undefined; }, (h) => this.audio.uiTick(h));
    this.settingsPanel.open(this.hud.root);
  }

  pause(on: boolean) {
    if (on === this.paused) return;
    if (!on) this.settingsPanel?.close();
    this.paused = on;
    this.opening?.hold(on);
    this.audio.setPaused(on || this.opening instanceof Film);
    if (on) { this.audio.setEngine(null); this.audio.horn(false); }
    this.hud.showPause(on, (a) => {
      if (a === 'resume') { if (!this.input.arrows) this.r.renderer.domElement.requestPointerLock?.(); this.pause(false); }
      if (a === 'save') this.hud.pauseNote(this.wanted.level > 0 ? 'You can\'t save while security is looking for you.' : this.save() ? 'Game saved.' : 'Could not save.');
      if (a === 'help') this.hud.helpVisible = !this.hud.helpVisible;
      if (a === 'settings') this.openSettings();
      if (a) this.audio.uiTick(a === 'resume');
      if (a === 'quit') { if (this.wanted.level === 0) this.save(); location.href = location.pathname; }
    });
  }

  save() {
    if (this.flow !== 'play' || !this.player) return false;
    const p = this.inRoom ? this.roomDoor : this.player.position;
    return writeSave({
      gender: this.gender, money: this.money, sapa: this.sapa, health: this.player.health, time: this.env.time,
      pos: [p.x, Math.max(p.y, 0) + 0.3, p.z], stats: this.stats,
      worn: this.worn, closet: this.closet, outfits: this.outfits, bags: this.bags, bag: this.bag, laptops: this.laptops, laptop: this.laptop, packed: this.packed, stash: this.stash, day: this.day, ammoDay: this.ammoDay,
      weapons: this.player.inv.toJSON(), ammo: [this.player.pistol.mag, this.player.pistol.reserve],
      missions: this.story?.done ?? this.doneMissions, story: this.story?.toJSON(), school: this.school?.toJSON(),
    });
  }

  start() {
    this.input.endFrame(); // forget keys pressed on the title page: Enter there must not skip the opening
    this.bindSettings();
    this.hud.show();
    window.addEventListener('beforeunload', () => { if (this.wanted.level === 0) this.save(); });
    // Esc releases the mouse: treat that as "pause"
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.r.renderer.domElement;
      if (locked) { this.wasLocked = true; this.pause(false); } else if (this.wasLocked && !this.map.open && !this.input.arrows) this.pause(true);
    });
    window.addEventListener('blur', () => { if (this.wasLocked) this.pause(true); });
    this.setupStory(); this.preset(new URLSearchParams(location.search));
    if (this.resumed) { this.hud.notify(`Welcome back. You get ₦${this.money.toLocaleString()}.`, 5000); this.audio.startAmbience(); this.soundscape.start(); this.loop(); return; }
    this.audio.startAmbience();
    this.soundscape.start();
    if (this.playOpening && this.world.gate) {
      const film = FILMS[this.gender];
      this.flow = 'scene';
      if (film) { this.opening = new Film(film, this.audio.master.gain.value / 0.75); this.audio.setPaused(true); } // the film brings its own sound
      else this.opening = this.newOpening();
    } else this.welcome();
    this.loop();
  }
  private newOpening() {
    const g = this.world.gate!; this.tryWeather('clear'); // the scenes are lit for a fair sky; the day's own weather comes with the game
    return new Opening({ physics: this.physics, scene: this.scene, gate: g.root, mirror: Math.sign(g.start[0]) || 1, player: this.player, cam: this.cam, env: this.env, audio: this.audio, gender: this.gender });
  }

  /** play the lead's opening scene on a new game (scripted test runs turn it off) */
  playOpening = true;
  private opening: Opening | Film | null = null;
  private updateOpening(dt: number) {
    const o = this.opening; if (!o) return;
    const skip = ['Enter', 'NumpadEnter', 'Space'].some((k) => this.input.wasPressed(k));
    // the first frames are slow while the graphics card gets everything ready: hold the scene until that is over
    if (!skip && o.update(this.frames > 24 ? dt : 0)) return;
    if (o instanceof Film) {
      this.audio.setPaused(false);
      if (o.failed && !skip) { o.end(); this.opening = this.newOpening(); return; } // missing or unplayable file: play the scene
    }
    o.end(); this.offTheRoad(); this.opening = null; this.flow = 'play'; this.tryWeather(SKIES[this.trying - 1] ?? null);
    this.player.teleport(this.world.spawn, this.world.spawnYaw + Math.PI);
    this.cam.yaw = this.world.spawnYaw; this.cam.pitch = -0.04; this.day = this.lastDay = FIRST_DAY; this.lastHour = this.env.time;
    this.welcome();
  }

  private welcome() {
    this.hud.notify(`<b>Welcome to LASUSTECH.</b> You are a 100-level fresher with ₦${this.money.toLocaleString()} to your name. Make it last.`, 7000);
    this.hud.notify('Find a <b>keke</b> and press <kbd>F</kbd> to drive. Press <kbd>F1</kbd> for the controls.', 9000);
  }

  // ------------------------------------------------------------------ story and school
  private findPlace(ref: string): Building | undefined {
    if (ref === 'room') return this.myHostel();
    if (ref === 'exam') ref = EXAM_HALL;
    return this.world.named.find((b) => b.role === ref) ?? this.world.named.find((b) => b.name === ref);
  }
  place(ref: string): Place | null {
    if (ref === 'keke') { // the nearest free keke to the gate
      const g = this.stage.place('gate', () => undefined), v = this.freeKeke(); if (!g) return null;
      const at = v ? { x: v.position.x, z: v.position.z } : { x: g.x, z: g.z }; return { ...g, ...at, spot: { ...at, yaw: 0 }, road: at };
    }
    const [name, n] = ref.split('#'), at = this.stage.place(name, (r) => this.findPlace(r));
    if (!at || !n) return at;
    // another person at the same building stands a few steps along the wall, on alternate sides
    const k = (+n % 2 ? 1 : -1) * Math.ceil(+n / 2) * 3.2, t = { x: Math.cos(at.spot.yaw), z: -Math.sin(at.spot.yaw) };
    const clear = (d: number) => this.world.grid.get(at.spot.x + t.x * d, at.spot.z + t.z * d) < 2;
    const d = [k, -k, k * 2, -k * 2].find(clear) ?? k;
    return { ...at, spot: { ...at.spot, x: at.spot.x + t.x * d, z: at.spot.z + t.z * d } };
  }
  private freeKeke() {
    const g = this.stage.place('gate', () => undefined); if (!g) return undefined;
    const near = (v: Vehicle) => Math.hypot(v.position.x - g.x, v.position.z - g.z);
    return this.vehicles.filter((v) => v.spec.kind === 'keke' && !v.wrecked && !v.driver && near(v) < 90).sort((a, b) => near(a) - near(b))[0];
  }

  private setupStory() {
    const hud = this.hud;
    this.stage = new StoryStage(this.physics, this.scene, this.world);
    this.places = fixedPlaces(this.world, (b) => this.place(b.name!)?.spot ?? { x: b.center[0], z: b.center[1] });
    // a save from the older story keeps its money and clock, and begins this story (and its classes) from the start
    const ids = new Set(chapters(this.gender).map((m) => m.id)), at = this.savedStory?.mission;
    if (this.doneMissions.some((id) => !ids.has(id)) || (at && !ids.has(at))) { this.doneMissions = []; this.savedStory = this.savedSchool = undefined; }
    this.school = new Academics(this.gender, this.savedSchool);
    const host: StoryHost = {
      subtitle: (w, t, ms) => { hud.subtitle(w, t, ms); this.speaking = w; this.speakT = this.simTime + (ms ?? 3500) / 1000; },
      objective: (o) => hud.objective(o),
      card: (k, t, sub) => { hud.missionCard(k, t, sub); if (k === 'MISSION PASSED') this.soundtrack.missionPassed(); },
      phone: (c) => hud.phone(c, this.env.hourString),
      waypoint: (w, name) => { const o = this.job.to; if (!w || !o || o.x !== w.x || o.z !== w.z) this.job.set(w && { x: w.x, z: w.z, name: name && title(name) }); },
      pay: (n) => { this.money = Math.max(0, this.money + n); if (n > 0) this.stats.earned += n; },
      money: () => this.money,
      notify: (t) => hud.notify(t),
      place: (ref) => this.place(ref),
      cast: (who, ref, kerb) => { const p = ref && this.place(ref); if (p) void this.stage.stand(who, p, ref!, kerb); else this.stage.dismiss(who); },
      board: (who) => { if (who) { const v = this.player.vehicle; if (v && !this.player.riding) void this.stage.board(who, v); } else { const w = this.stage.passenger(); if (w) this.stage.dismiss(w); } },
      menu: (m) => { this.storyMenu = m; if (!m && this.roomMenu?.story) this.closeRoomMenu(); },
      now: () => ({ day: this.day, hour: this.env.time }),
      pass: (h) => this.passTime(h),
      date: (day, hour) => this.goToDate(day, hour),
      ride: () => {
        const v = this.player.vehicle, b = this.stage.boarded; if (!v || this.player.riding) return null; // a passenger drives nobody anywhere
        if (this.stage.stranded && !v.burning) void this.stage.board(this.stage.stranded, v); // had to jump out of the last one
        if (b && b !== v) { if (b.wrecked || !this.vehicles.includes(b)) { const w = this.stage.passenger(); if (w) void this.stage.board(w, v); } else return null; }
        return { kind: v.spec.kind, speed: v.speed };
      },
      inRoom: () => this.inRoom && !this.roomBusy,
      lecture: () => {
        if (this.school.since === null) return null;
        const { slot, day } = this.school.next(this.day, this.env.time), when = day === this.day ? 'today' : day === this.day + 1 ? 'tomorrow' : DAYS[weekday(day)];
        return { text: `Attend <b>${slot.code}</b>, ${when} at <b>${slot.hour}:00</b>, ${title(slot.at)}.`, ref: slot.at };
      },
      attended: () => this.school.total,
      exam: () => void this.enterHall(null),
      flag: (f) => this.onStoryFlag(f),
      walk: (who, from, to) => { const a = this.place(from), b = this.place(to); if (a && b) void this.stage.walk(who, a, b); else this.stage.stopWalk(); },
      set: (scene, at, when) => { this.wantSet = { scene, at, when }; },
      staged: () => (this.convocation ? 'convocation' : null),
      cue: (id) => this.convocation?.cut(id),
      tail: () => this.stage.tailState(this.player.position, this.player.onFoot ? this.player.speed > 4.6 : true),
    };
    this.host = host; this.people = people(this.gender);
    this.story = new Story(host, chapters(this.gender), { done: this.doneMissions, at: this.savedStory });
    this.fogMap();
    this.lastHour = this.env.time;
  }
  private speaking: string | null = null;
  private speakT = 0;

  private onStoryFlag(f: string) {
    if (f === 'student' && this.school.since === null) this.school.since = this.day;
    if (f.startsWith('ally-')) { this.fogMap(); this.save(); }
  }

  // ------------------------------------------------------------------ the people of the departments
  private host!: StoryHost;
  private people: Person[] = [];
  /** a person's own job, played over the main story, which waits */
  private side: Story | null = null;
  private sidePerson: Person | null = null;
  private peopleT = 0;
  /** whichever story has the screen */
  private get tale() { return this.side ?? this.story; }
  /** the areas nobody has shown you yet: on the map without the names of their buildings */
  private closed = new Set<string>();
  /** Parts of the school that nobody has shown you yet stay dark on the map. */
  private fogMap() { this.closed = unseen(this.people, this.story?.flags); }
  /** someone with a job for you who is waiting now, and not wanted by the main story at this moment */
  private waiting() {
    if (this.side) return [];
    const s = this.story.step, busy = s && 'who' in s ? s.who : null;
    return waiting(this.people, this.story.flags, busy);
  }
  private personHere(): Person | undefined {
    if (!this.story.free || !this.player.onFoot || this.inRoom) return undefined;
    const q = this.player.position;
    return this.waiting().find((p) => { const at = this.place(p.at); return at && Math.hypot(at.spot.x - q.x, at.spot.z - q.z) < 2.6; });
  }
  private startSide(p: Person) {
    this.sidePerson = p; const s = this.side = new Story(this.host, [p.mission]), q = this.player.position;
    s.update(0, q.x, q.z); s.interact();
  }
  private updatePeople(dt: number) {
    const side = this.side, p = this.sidePerson;
    if (side && p && side.finished && !side.talking) {
      this.side = null; this.sidePerson = null;
      this.story.raise(`ally-${p.id}`); this.story.resume();
      this.later(4, () => this.hud.missionCard('NEW AREA', p.opens.label.toUpperCase(), `${p.name}, ${p.dept}`, 5000));
    }
    if ((this.peopleT -= dt) > 0) return; this.peopleT = 1;
    const q = this.player.position;
    for (const w of this.waiting()) {
      const at = this.place(w.at);
      if (at && !this.stage.actor(w.name) && Math.hypot(at.spot.x - q.x, at.spot.z - q.z) < 60) void this.stage.stand(w.name, at, w.at);
    }
  }

  /** Black out while `hours` go by. */
  private passTime(hours: number) {
    if (this.passing) return;
    this.passing = true; this.hud.fade(true);
    this.later(0.7, () => { this.env.time = (this.env.time + hours) % 24; });
    this.later(1.3, () => { this.hud.fade(false); this.passing = false; });
  }
  private passing = false;
  private skipHour = new Hold(1);
  private parkT = 0;
  /** Hold the sky to one kind of weather, or (null) let the day have its own. */
  tryWeather(kind: string | null) { this.env.held = kind ? hold(kind) : null; }
  private trying = 0;
  /** ?weather=storm&hour=20&date=2030-04-26 opens the game at any hour of any day, or under one kind of weather. */
  private preset(q: URLSearchParams) {
    const hour = parseFloat(q.get('hour') ?? ''), day = dayOf(q.get('date') ?? '');
    if (Number.isFinite(day)) this.day = this.lastDay = day;
    if (Number.isFinite(hour)) this.env.time = this.lastHour = clamp(hour, 0, 23.99);
    this.trying = SKIES.indexOf(q.get('weather') ?? '') + 1; this.tryWeather(SKIES[this.trying - 1] ?? null);
  }

  /** The clock turns the day over at midnight by itself; this does it when the hour was moved on past midnight: by sleep, a job, a ride. */
  private lastHour = 0;
  private lastDay = FIRST_DAY;
  private countDays() { if (this.env.time < this.lastHour - 1e-4 && this.day === this.lastDay) this.day++; this.lastHour = this.env.time; this.lastDay = this.day; }

  /** The story goes on at a later date: black out, say what day it is, and begin it at the lead's own door. */
  private goToDate(day: number, hour: number): boolean {
    const p = this.player;
    if (this.passing || this.roomBusy || this.hallBusy || this.setBusy || this.flow !== 'play' || this.wanted.level > 0 || p.state === 'ragdoll' || p.health <= 0) return false;
    this.passing = true; this.rides.end(); this.closeRoomMenu(); this.toggleBook(0); this.toggleMap(false);
    const gone = day - this.day; this.hud.fade(true, [later(gone), longDate(day)]);
    this.later(0.9, () => {
      this.offTheRoad(); const v = p.vehicle; if (v) { v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.exitVehicle(this.scene); this.audio.setEngine(null); }
      this.setDate(day, hour); p.health = 100; p.stamina = 1; this.sapa = Math.max(this.sapa, 0.7);
      if (!this.inRoom) { const at = this.stage.place('room', (r) => this.findPlace(r))?.spot; if (at) { p.teleport(new THREE.Vector3(at.x, 0.2, at.z), at.yaw); this.cam.yaw = at.yaw + Math.PI; this.cam.pitch = -0.08; } }
    });
    this.later(gone > 1 ? 3.4 : 2.2, () => { this.hud.fade(false); this.passing = false; this.save(); });
    return true;
  }
  private setDate(day: number, hour: number) {
    this.school.skip({ day: this.day, hour: this.env.time }, { day, hour });
    this.day = this.lastDay = day; this.env.time = this.lastHour = hour;
  }

  /** A lecture building within reach: what its door offers. */
  private classDoor(): Door | null {
    const p = this.player.position; if (this.inRoom || !this.player.onFoot) return null;
    for (const ref of new Set(this.school.slots.map((s) => s.at))) {
      const at = this.place(ref); if (at && Math.hypot(at.spot.x - p.x, at.spot.z - p.z) < 4) return this.school.door(ref, this.day, this.env.time);
    }
    return null;
  }
  private useClassDoor(d: Door) {
    const c = this.school.course(d.slot.code);
    if (this.wanted.level > 0) { this.hud.subtitle(c.lecturer, 'You have brought security to my class? Out!'); return; }
    if (d.phase === 'soon') { this.passTime(d.wait + 0.05); this.hud.notify(`You waited for <b>${c.code}</b>.`, 2500); return; }
    if (d.phase === 'open') { void this.enterHall(d); return; }
    this.roomMenu = { title: c.code, sub: 'The door is locked', sel: 0, story: true, items: [
      { label: 'Ask Jide to sign for you', right: '₦500', desc: 'You will be marked present. You will learn nothing, and somebody may notice the handwriting.', fn: () => {
        if (this.money < 500) { this.hud.notify('Jide: "I don\'t give credit, my friend."'); return; }
        this.money -= 500; this.closeRoomMenu(); this.school.signIn(d.slot, d.day); this.hud.subtitle('Jide (Head of Class)', '(whispers) Signed. Your signature is one straight line. Never change it.');
      } },
      { label: 'Leave it', desc: `${c.lecturer} locks the door 30 minutes in. Come earlier next time.`, fn: () => { this.closeRoomMenu(); this.hud.subtitle(c.lecturer, '(through the door) Late is late.'); } },
    ] };
    this.menuAt = this.player.position.clone();
  }

  /** Go in for a class (`d`) or the exam (null). */
  private async enterHall(d: Door | null) {
    if (this.inHall || this.hallBusy || this.flow !== 'play') return;
    if (this.wanted.level > 0) { this.hud.notify('Lose the security first.'); return; }
    this.offTheRoad(); this.hallBusy = true; this.player.scripted = true; this.hud.fade(true);
    const b = this.findPlace('exam') ?? this.world.named[0];
    this.hall ??= new LectureHall(this.physics, new THREE.Vector3(b.center[0], -40, b.center[1]));
    await Promise.all([this.hall.build(this.scene), new Promise((r) => setTimeout(r, 600))]);
    const stage: HallStage = { hall: this.hall, physics: this.physics, player: this.player, cam: this.cam, hud: this.hud, ui: this.schoolUI, school: this.school,
      name: NAMES[this.gender], play: (n, v, r) => this.audio.play(n, v, r) };
    this.flow = 'hall'; this.world.group.visible = false; this.hud.prompt(null);
    this.inHall = d ? new LectureScene(stage, d.slot) : new ExamScene(stage, this.school.proxy > 0, this.gender === 'male' ? 'PHY/100L/0117' : 'MKT/100L/0042');
    this.hallSlot = d; this.hallBusy = false; this.hud.fade(false);
  }
  private hallBusy = false;
  private hallSlot: Door | null = null;
  private updateHall(dt: number) {
    const s = this.inHall; if (!s || this.hallBusy) return;
    if (s.update(dt, this.input)) return;
    this.hallBusy = true; this.hud.fade(true);
    this.later(0.7, () => {
      s.end(); this.inHall = null; this.world.group.visible = true; this.flow = 'play'; this.hallBusy = false;
      const d = this.hallSlot, p = this.player, feet = p.body.feet.clone(); p.teleport(feet, p.humanoid.yaw);
      if (s instanceof LectureScene && d) {
        this.school.attend(d.slot, d.day, s.facts, s.answered); this.env.time = Math.max(this.env.time, Math.min(23.9, d.slot.hour + 1));
        this.hud.notify(`<b>${d.slot.code}</b> attended (${this.school.total} so far). ${s.answered ? '+5 marks for your answer. ' : ''}Notes saved: <kbd>J</kbd>.`, 5000);
      } else if (s instanceof ExamScene) { this.env.time = Math.min(23.9, this.env.time + 2); this.story.examDone(s.passed, s.exam.caught); }
      this.sapa = Math.max(0.05, this.sapa - 0.06); this.hud.fade(false); this.save();
    });
  }

  // ------------------------------------------------------------------ the convocation
  /** where the story wants to be: inside a built scene, or out of it again at a place */
  private wantSet: { scene: string | null; at?: string; when?: { day: number; hour: number } } | null = null;
  private convocation: Convocation | null = null;
  private setBusy = false;
  private updateSet() {
    const w = this.wantSet; if (!w || this.setBusy) return;
    if (!!w.scene === !!this.convocation) { this.wantSet = null; return; }
    if (!w.scene) this.leaveSet(w.at, w.when);
    else if (this.flow === 'play' && !this.inRoom && !this.hallBusy && (this.player.onFoot || this.player.vehicle)) void this.enterSet();
  }
  private async enterSet() {
    this.offTheRoad(); const p = this.player, v = p.vehicle; this.setBusy = true;
    if (v) { v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.exitVehicle(this.scene); this.audio.setEngine(null); }
    this.wanted.clear(); for (const g of this.guards) g.dispose(); this.guards = [];
    this.closeRoomMenu(); this.toggleBook(0); this.save(); // quit in there and the story comes back to this door
    p.scripted = true; this.hud.fade(true); this.hud.prompt(null);
    const b = this.findPlace('exam') ?? this.world.named[0], hall = new ConvocationHall(this.physics, new THREE.Vector3(b.center[0], -80, b.center[1]));
    const c = new Convocation(hall, this.physics, this.cam, this.gender, this.worn);
    await Promise.all([c.build(this.scene, HALL_FULL[this.quality]), new Promise((r) => setTimeout(r, 700))]);
    this.flow = 'set'; this.showOutside(false); hall.group.visible = true;
    this.env.time = 10; this.lit = { ...this.env.tune }; Object.assign(this.env.tune, { sun: 0, hemi: 0, ibl: 0.3 });
    this.convocation = c; c.cut('wide'); this.soundscape.inside = { claps: 0, murmur: 1 };
    this.later(0.8, () => { this.setBusy = false; this.hud.fade(false); }); // its first frames build every shader: let them pass in the dark
  }
  private lit: Environment['tune'] | null = null;
  /** Everything of the campus, drawn or put away. Its people stop where they are. */
  private showOutside(on: boolean) {
    this.world.group.visible = on; this.env.sun.castShadow = on; this.player.humanoid.root.visible = on;
    for (const a of [...this.npcs, ...this.guards]) a.humanoid.root.visible = on; for (const v of this.vehicles) v.root.visible = on;
    document.body.classList.toggle('in-hall', !on);
  }
  private leaveSet(at?: string, when?: { day: number; hour: number }) {
    const ahead = !!when && when.day > this.day;
    this.setBusy = true; this.hud.fade(true, ahead ? [later(when!.day - this.day), longDate(when!.day)] : undefined);
    this.later(1.2, () => {
      const p = this.player, c = this.convocation!, to = at ? this.place(at) : null;
      c.dispose(); this.convocation = null; this.soundscape.inside = null;
      this.showOutside(true); if (this.lit) Object.assign(this.env.tune, this.lit); this.lit = null;
      p.scripted = false; p.humanoid.play('Idle_Loop', 0);
      if (to) { // a few steps out from the wall, looking along it at whoever is waiting there
        const n = { x: Math.sin(to.spot.yaw), z: Math.cos(to.spot.yaw) }, out = [6, 5, 4, 3, 0].find((d) => this.world.grid.get(to.spot.x + n.x * d, to.spot.z + n.z * d) < 2) ?? 0;
        const x = to.spot.x + n.x * out, z = to.spot.z + n.z * out, look = this.place(`${at}#1`)?.spot ?? to.spot, yaw = Math.atan2(look.x - x, look.z - z);
        p.teleport(new THREE.Vector3(x, 0.2, z), yaw); this.cam.yaw = yaw + Math.PI; this.cam.pitch = -0.06;
      } else p.teleport(p.body.feet.clone(), p.humanoid.yaw);
      if (ahead) this.setDate(when!.day, when!.hour); else this.env.time = 9; // another morning
      this.flow = 'play';
      this.later(ahead ? 2.4 : 0.8, () => { this.setBusy = false; this.hud.fade(false); this.save(); });
    });
  }

  // ------------------------------------------------------------------ the queue
  /** the line of people the story has standing at a building; it is only there while the lead is near enough to see it */
  private queue: { ref: string; line: Queue } | null = null;
  private updateQueue(dt: number) {
    const h = this.env.time, open = h > 5 && h < 21 && this.env.air.rain < 0.4; // they go home for the night, and when it pours
    const ref = open ? this.story.queue : undefined, p = this.player.position, q = this.queue, far = (x: number, z: number, d: number) => Math.hypot(x - p.x, z - p.z) > d;
    if (q) { q.line.update(dt, p); if (far(q.line.at.x, q.line.at.z, q.ref === ref ? 260 : 80)) { q.line.dispose(); this.queue = null; } return; } // nobody vanishes in front of you
    const b = ref && this.findPlace(ref), at = ref && this.place(ref); if (!b || !at || far(b.center[0], b.center[1], 200)) return;
    this.queue = { ref, line: new Queue(this.physics, this.scene, b, at.spot, QUEUE[this.quality], KINDS[this.quality], this.r.camera) };
  }

  private toggleBook(page = (this.schoolUI.page + 1) % 3) {
    this.schoolUI.book(page, { school: this.school, day: this.day, hour: this.env.time, name: NAMES[this.gender], dept: this.gender === 'male' ? 'Physics with Electronics' : 'Marketing' });
  }

  private toggleMap(on = !this.map.open) {
    if (on === this.map.open || this.paused) return;
    this.map.show(on, this.player.position);
    if (on) { this.audio.setEngine(null); document.exitPointerLock?.(); }
    else if (!this.input.arrows) this.r.renderer.domElement.requestPointerLock?.();
  }

  private loop() {
    this.clock.start();
    const loop = () => {
      requestAnimationFrame(loop);
      this.frame(Math.min(this.clock.getDelta(), 0.1));
    };
    loop();
  }

  // ------------------------------------------------------------------ spawning
  /** Vehicles waiting by the gate. Empty bays fill again while you are too far away to see it happen. */
  private fillPark(kekeOnly = false) {
    for (const s of this.world.gate?.parking ?? []) {
      if (kekeOnly && s.kind !== 'keke') continue;
      if (this.vehicles.some((v) => Math.hypot(v.position.x - s.x, v.position.z - s.z) < 3)) continue;
      this.spawnVehicle(s.kind, s.x, s.z, s.yaw); if (kekeOnly) return;
    }
  }
  private spawnVehicle(kind: VehicleKind, x: number, z: number, yaw: number, color?: number) {
    const sp = this.world.spawn;
    if (Math.hypot(x - sp.x, z - sp.z) < 5) return;
    const v = new Vehicle(this.physics, kind, new THREE.Vector3(x, 0.9, z), yaw, color);
    this.scene.add(v.root);
    this.vehicles.push(v);
    return v;
  }

  private spawnParked() {
    const roads = this.world.roads;
    // the forecourt outside West Gate 1: a keke rank along one side, two koropes loading, a few cars.
    // Positions come from the gate, so nothing is left standing in the lanes through it.
    this.fillPark();
    // a few parked cars by named campus buildings
    for (const b of this.world.named.slice(0, 10)) {
      const rp = roads.nearestPoint(b.center[0], b.center[1]); if (!rp) continue;
      const [dx, dz] = rp.dir, rx = -dz, rz = dx;
      this.spawnVehicle(Math.random() < 0.4 ? passengerCar() : 'keke', rp.p[0] + rx * (rp.width / 2 + 2.2), rp.p[1] + rz * (rp.width / 2 + 2.2), Math.atan2(dx, dz));
    }
  }

  private async spawnNPC(minR: number, maxR: number, center: THREE.Vector3, security = false) {
    const roads = this.world.roads;
    const inCampus = this.world.isInCampus(center.x, center.z);
    const hour = this.env.time;
    for (let i = 0; i < 6; i++) {
      // most students come out of a building the timetable is emptying; the rest are already about
      // (they step out of a doorway, so they may appear close by, as long as the camera can't see the spot)
      const origin = !security && inCampus && i < 2 && Math.random() < 0.6 ? this.crowd.spawnOrigin(hour, center.x, center.z, Math.min(minR, 4), maxR) : null;
      const rp = origin ? { edge: origin.edge, t: origin.t } : roads.randomPointNear(center.x, center.z, minR, maxR, (e) => e.hw !== 'trunk');
      if (!rp) continue;
      const { edge: ei, t } = rp;
      const ea = roads.nodes[roads.edges[ei].a], eb = roads.nodes[roads.edges[ei].b];
      const x = ea.x + (eb.x - ea.x) * t, z = ea.z + (eb.z - ea.z) * t;
      if (inCampus && !this.world.isInCampus(x, z) && Math.random() < 0.7) continue;
      if (Math.hypot(x - center.x, z - center.z) < 45 && this.frustum.containsPoint(new THREE.Vector3(x, 1, z)) && this.frames > 30) continue; // no popping in view
      const npc = new NPC(this.physics, new THREE.Vector3(x, 0, z), undefined, security);
      npc.placeOnRoad(roads, ei, t);
      if (!security && inCampus) {
        if (origin) npc.toNode = roads.other(ei, origin.from.node); // walk away from the door
        this.crowd.assignGoal(npc, hour);
        npc.onArrive = (n) => this.crowd.arrived(n, this.env.time, this.pedestrians, NPC_TARGET[this.quality] * outdoors(this.env.air));
      }
      npc.onPunchPlayer = (n) => this.npcPunchPlayer(n);
      (security ? this.guards : this.npcs).push(npc);
      const role: Role = security ? 'guard' : inCampus && this.pressDay(center) ? 'press' : passerBy(inCampus), ok = await npc.init(role);
      if (!ok || npc.state === 'gone') { npc.dispose(); const l = security ? this.guards : this.npcs; const k = l.indexOf(npc); if (k >= 0) l.splice(k, 1); return null; }
      this.scene.add(npc.humanoid.root);
      if (role === 'press') void this.friends(npc, 3 + Math.floor(Math.random() * 3)); else if (role === 'student' && Math.random() < 0.3) void this.friends(npc, Math.random() < 0.65 ? 1 : 2);
      return npc;
    }
    return null;
  }

  /** Mass Communication in its shirts: on weekdays, one group at a time, mostly near its own building. */
  private pressDay(near: THREE.Vector3) {
    const h = this.env.time, d = this.day % 7; if (h < 8 || h > 17 || d === 0 || d === 6 || this.npcs.some((n) => n.role === 'press')) return false;
    const b = this.world.named.find((x) => x.name === 'MASS COMMUNICATION DEPARTMENT'); return Math.random() < (b && Math.hypot(b.center[0] - near.x, b.center[1] - near.z) < 180 ? 0.3 : 0.02);
  }
  /** Some more people who came with this one. */
  private async friends(lead: NPC, n: number) {
    const all = [lead];
    for (let i = 0; i < n && lead.upright; i++) {
      const female = Math.random() < (lead.role === 'press' ? 0.5 : 0.7) ? lead.female : !lead.female, at = lead.position, npc = new NPC(this.physics, new THREE.Vector3(at.x + (i % 2 ? -0.8 : 0.8), 0.2, at.z - 0.9 - (i >> 1)), female);
      if (!(await npc.init(lead.role)) || !lead.upright) { npc.dispose(); continue; } npc.joins(lead); npc.onPunchPlayer = (x) => this.npcPunchPlayer(x); npc.onArrive = lead.onArrive; this.npcs.push(npc); this.scene.add(npc.humanoid.root); all.push(npc);
    }
    if (all.length > 1) new Crew(all);
  }

  /** A trader or okada rider at a fixed post (kiosks, gate stalls, the okada park). */
  private async spawnVendor(post: Post) {
    const female = post.kind === 'okada' ? false : Math.random() < 0.75; // most food and water sellers are women
    const npc = new NPC(this.physics, new THREE.Vector3(post.x, 0, post.z), female);
    npc.placeAtPost(post.x, post.z, post.yaw, post.pose);
    npc.onPunchPlayer = (n) => this.npcPunchPlayer(n);
    this.npcs.push(npc);
    const ok = await npc.init(post.kind === 'okada' ? 'rider' : 'trader');
    if (!ok || npc.state === 'gone') { npc.dispose(); const k = this.npcs.indexOf(npc); if (k >= 0) this.npcs.splice(k, 1); return null; }
    this.scene.add(npc.humanoid.root);
    return npc;
  }

  /** Where an okada would take you: your own target, else the mission's. */
  private get fareTo(): Target | null { return this.own.to ?? (this.stage.walking ? null : this.job.to); }
  /** Buy from a trader, or pay an okada rider to take you to your target. */
  private serveAtPost(post: Post, npc: NPC) {
    npc.humanoid.play('Idle_Talking_Loop', 0.2); npc.says(2.6);
    if (post.kind === 'okada') {
      const pp = this.player.position, to = this.fareTo;
      if (!to) { this.hud.subtitle('Okada rider', pick(OKADA_LINES)); this.hud.notify('Set a target on the map (<b>M</b>) and an okada will take you there.', 3500); return; }
      const dist = Math.hypot(to.x - pp.x, to.z - pp.z), fare = okadaFare(dist);
      if (this.money < fare) { this.hud.subtitle('Okada rider', `It is ₦${fare}. Come back when you have it.`); return; }
      const rp = this.world.roads.nearestPoint(to.x, to.z, 8);
      if (!rp) return;
      this.money -= fare;
      this.hud.subtitle('Okada rider', pick(['Hold on tightly!', 'Here we go.', 'Relax. I know the road.']));
      const me = this.player; me.riding = me.scripted = this.passing = true; this.hud.fade(true); // on the back seat: no walking off, no aiming, no paying twice
      this.later(0.65, () => {
        const side = rp.width / 2 + 1.4;
        this.player.teleport(new THREE.Vector3(rp.p[0] - rp.dir[1] * side, 0.4, rp.p[1] + rp.dir[0] * side), this.cam.yaw);
        // the ride at ~9 m/s; a quarter of that on the compressed game clock, so a cross-campus trip costs ~20 min
        this.env.time = (this.env.time + dist / 9 / this.env.secondsPerHour / 4) % 24;
        if (this.own.to === to) this.own.set(null);
        me.riding = me.scripted = this.passing = false; this.hud.fade(false);
        this.hud.notify(`The okada dropped you off. Fare: <b>₦${fare}</b>.`, 3000);
      });
      return;
    }
    const w = WARES[post.kind];
    const can = w.items.filter((it) => it.price <= this.money);
    if (!can.length) { this.hud.subtitle(w.seller, pick(['Sorry, I don\'t sell on credit.', 'That is not enough money.', 'Come back when you have the money.'])); return; }
    const it = pick(can);
    this.money -= it.price; this.sapa = Math.min(1, this.sapa + it.sapa); if (this.sapa > 0.3) this.sapaWarned = false;
    this.hud.notify(`You bought <b>${it.name}</b> for ₦${it.price}.`);
    this.audio.uiTick(true);
  }

  private async spawnStartingCrowd() {
    const s = this.world.spawn;
    const jobs: Promise<unknown>[] = [];
    const n = Math.min(Math.round(this.crowd.target(NPC_TARGET[this.quality], this.env.time) * outdoors(this.env.air)), 20);
    for (let i = 0; i < n; i++) jobs.push(this.spawnNPC(8, i < 8 ? 40 : 90, s));
    await Promise.all(jobs);
    // a gist group standing near the spawn
    this.npcs.slice(0, 3).forEach((n, i) => {
      n.body.teleport(new THREE.Vector3(s.x + 4 + Math.cos(i * 2.1) * 1.3, 0.05, s.z + 3 + Math.sin(i * 2.1) * 1.3));
      n.humanoid.yaw = i * 2.1 + Math.PI;
      n.state = 'idle'; (n as any).timer = 25;
    });
  }

  /** pedestrians that count toward the schedule's crowd (vendors and riders at posts don't) */
  get pedestrians() { let n = 0; for (const x of this.npcs) if (!x.post && !x.leaving) n++; return n; }

  private frustum = new THREE.Frustum();
  private manageSpawns() {
    const p = this.player.position;
    this.world.parked?.updateLOD(p.x, p.z);
    this.vendors.update(p.x, p.z);
    // pedestrians: the campus timetable sets how many are about (see CampusSchedule)
    const cam = this.r.camera;
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const unseen = (n: NPC) => { const q = n.position; q.y += 1; return !this.frustum.containsPoint(q); };
    for (const n of [...this.npcs]) {
      const d = n.position.distanceTo(p);
      // people heading home slip away once nobody is watching
      const gone = n.leaving && n.upright && n.state !== 'fight' && n.state !== 'chase' && (d > 90 || (d > 30 && unseen(n)));
      if (d > 160 || (n.state === 'down' && d > 70) || gone) { n.dispose(); this.npcs.splice(this.npcs.indexOf(n), 1); }
    }
    const peak = NPC_TARGET[this.quality];
    const out = outdoors(this.env.air), want = Math.round(out * (this.world.isInCampus(p.x, p.z) ? this.crowd.target(peak, this.env.time) : peak * (this.env.isNight ? 0.3 : 0.6)));
    const have = this.pedestrians;
    this.crowd.refreshPlans(this.npcs, this.env.time);
    // a class change empties the halls fast: catch up several at a time
    const ring: [number, number] = this.world.isInCampus(p.x, p.z) ? [30, 100] : [45, 130];
    for (let k = 0; k < Math.min(3, Math.ceil((want - have) / 4)); k++) this.spawnNPC(ring[0], ring[1], p);
    if (have > want + 2) {
      // too many for the hour: send the farthest wanderers home
      const extra = this.npcs.filter((n) => !n.post && !n.leaving && n.upright).sort((a, b) => b.position.distanceTo(p) - a.position.distanceTo(p));
      for (const n of extra.slice(0, Math.min(2, have - want))) n.leaving = true;
    }
    // traffic
    const aiCount = this.traffic.drivers.filter((d) => d.mode === 'cruise').length;
    if (aiCount < TRAFFIC_TARGET[this.quality] * (this.env.isNight ? 0.6 : 1)) this.traffic.spawnNear(p, 90, 260);
    // abandoned vehicles far away
    for (const v of [...this.vehicles]) {
      if (v.driver || v === this.player.vehicle) continue;
      if (v.position.distanceTo(p) > 450 && !this.traffic.driverOf(v)) this.removeVehicle(v);
    }
    // burnt-out wrecks are towed away while nobody looks, sooner when there are many
    const burnt = this.havoc.wrecks; for (const { v, age } of [...burnt]) {
      const at = v.position; if ((age > 80 || burnt.length > 6) && at.distanceTo(p) > 45 && !this.frustum.intersectsSphere(new THREE.Sphere(at, 3))) this.removeVehicle(v);
    }
  }

  private removeVehicle(v: Vehicle) {
    this.stage?.jumpOut(v); // somebody from the story may still sit in it, far from the lead: they wait for the next one
    const d = this.traffic.driverOf(v);
    if (d?.humanoid) d.humanoid.dispose();
    v.dispose();
    this.vehicles.splice(this.vehicles.indexOf(v), 1);
  }

  // ------------------------------------------------------------------ fixed-step game logic
  simTime = 0;
  frames = 0;
  private fixed(dt: number) {
    if (!this.player) return;
    this.simTime += dt; NPC.now = this.simTime;
    const input = this.input;
    if (this.flow === 'play' && !this.inRoom) { if (input.wasPressed('KeyG') && !this.roomMenu && !this.tale?.talking && this.wanted.level === 0) this.greetings.start(); this.greetings.before(dt); }
    if (this.flow === 'scene') input.endFrame(); // a scene takes no orders but Skip
    const p = this.player;

    if (this.flow === 'play') {
      if (this.boarding.stopping && input.usePressed() && p.vehicle) { input.consume('KeyF'); input.consume('Enter'); this.boarding.leave(p.vehicle); }
      this.boarding.update(dt, (v) => { v.input = { throttle: 0, brake: v.speed > 0.4 ? 1 : 0, steer: 0, handbrake: v.speed < 1.5 }; });
      this.rides.update(); if (this.rides.seated && input.cameraPressed()) { this.cam.drive.next(); this.settings.set({ view: this.cam.drive.view }); }
      if (p.state === 'driving' && p.vehicle && !this.boarding.busy && !p.riding) this.driveInput(p.vehicle);
      p.update(dt, input, this.cam);
    } else {
      p.update(dt, input, this.cam);
    }
    if (this.placeEditor) this.placeEditor.update(input.wasPressed('KeyB'));
    if (input.wasPressed('KeyP') || input.wasPressed('F1')) { input.consume('F1'); this.hud.helpVisible = !this.hud.helpVisible; }
    if (this.flow !== 'set') {
      const tap = input.wasPressed('KeyT'), shift = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
      if (tap && shift) { this.trying = (this.trying + 1) % (SKIES.length + 1); this.tryWeather(SKIES[this.trying - 1] ?? null); this.hud.notify(this.trying ? `Weather held: ${SKIES[this.trying - 1]}` : 'Weather of the day', 1500); }
      else if (tap) this.hud.notify('Hold <kbd>T</kbd> to skip an hour', 1000);
      if (this.skipHour.update(dt, tap && !shift, input.isDown('KeyT') && !shift)) { this.env.time = (this.env.time + 1) % 24; this.hud.notify(`Time skipped to ${this.env.hourString}`, 1500); }
    }
    if (this.flow === 'play') {
      this.countDays();
      if (this.world.gate && (this.parkT -= dt) <= 0) {
        this.parkT = 2; const g = this.world.gate.root.position, d = Math.hypot(g.x - p.position.x, g.z - p.position.z);
        if (d > 170 && d < 400) this.fillPark();
        else if (d <= 170 && this.story?.step?.do === 'drive' && !this.freeKeke()) this.fillPark(true);
      }
      if (input.wasPressed('KeyJ') && !this.dressing?.open) this.toggleBook();
      if (this.story && !this.hallBusy) this.updatePeople(dt);
      const story = this.story && this.tale;
      if (story?.ringing) {
        if (input.interactPressed()) { input.consume('KeyE'); input.consume('Enter'); story.answer(); }
        else if (input.wasPressed('Backspace')) { input.consume('Backspace'); story.decline(); }
      }
      if (story && !this.hallBusy) {
        story.update(dt, p.position.x, p.position.z);
        const s = story.step, kerb = s?.do === 'drop' || s?.do === 'drive', who = s && 'who' in s && s.do !== 'call' ? s.who : null;
        this.stage.update(dt, p.position, { at: this.stage.walking ? null : this.job.to, wide: kerb, keep: who, speaking: this.simTime < this.speakT ? this.speaking : null, hidden: this.inRoom });
      }
      if (this.storyMenu && !this.roomMenu && !this.roomBusy) { const m = this.storyMenu; this.roomMenu = { ...m, sel: 0, story: true, keep: true }; this.menuAt = p.position.clone(); }
    } else if (this.flow === 'hall') this.updateHall(dt);
    else if (this.flow === 'set') {
      if (!this.roomMenu && !this.setBusy && ['KeyE', 'Enter', 'Space'].some((k) => input.wasPressed(k))) this.tale.hurry();
      if (!this.setBusy) this.tale.update(dt, p.position.x, p.position.z);
      if (this.storyMenu && !this.roomMenu) { this.roomMenu = { ...this.storyMenu, sel: 0, story: true, keep: true }; this.menuAt = p.position.clone(); }
    }
    this.updateSet();
    for (const t of this.timers.filter((x) => x.t <= this.simTime)) { this.timers.splice(this.timers.indexOf(t), 1); t.fn(); }
    if (p.onFoot && this.flow === 'play' && !this.inRoom && input.cameraPressed()) this.cam.next();
    if (!this.roomMenu && p.onFoot && this.flow === 'play') {
      for (let k = 0; k < ORDER.length; k++) if (input.wasPressed('Digit' + (k + 1))) this.equip(ORDER[k]);
      if (input.weaponSwapPressed()) { const owned = ORDER.filter((w) => p.inv.has(w)), at = owned.indexOf(p.inv.current); if (owned.length > 1) this.equip(owned[(at + 1) % owned.length]); }
    }
    this.cam.aim = p.aiming && p.aimHeld;
    this.stealTarget = p.aiming ? this.aimedVehicle() : null;
    if (this.stealTarget && input.interactPressed()) { input.consume('KeyE'); input.consume('Enter'); this.gunpointJack(this.stealTarget); }
    if (this.dressing?.open) { this.dressing.keys(); input.consume('KeyE'); }
    { const who = this.hud.speaker, me = p.humanoid; p.facing = null;
      for (const h of Humanoid.named) { h.gaze.talking = h.called === who; if (h !== me && who && (who === h.called || who === me.called) && h.root.visible && h.root.position.distanceTo(p.position) < 6) p.facing = h.root.position.clone().setY(h.root.position.y + 1.5); } }
    if (this.roomMenu) this.roomMenuInput();
    if (input.interactPressed() && p.onFoot && !this.roomBusy && this.flow === 'play' && !this.hallBusy) this.interact();

    const pp = p.position;
    if (this.flow !== 'set') for (const n of this.npcs) n.update(dt, this.world.roads, pp, p.onFoot);
    for (const g of this.guards) {
      if (this.wanted.level > 0 && g.upright && g.state !== 'chase' && g.state !== 'hit') g.state = 'chase';
      g.update(dt, this.world.roads, pp, p.onFoot);
    }
    this.greetings.after();
    for (const d of this.securityDrivers) d.chaseTarget.copy(pp);
    this.walkers();
    this.traffic.update(dt, pp, (v) => this.removeVehicle(v));
    for (const v of this.vehicles) v.fixedUpdate(dt);
    this.havoc?.fixed(dt, this.vehicles); if (this.flow === 'play') this.rage.update(dt); this.wakeAhead(dt);
    this.vehiclePedestrianHits();
    this.pickupCash(pp);
    this.updateWanted(dt);
    this.updateFlow(dt);
    if (this.flow !== 'set' && this.flow !== 'scene') this.updateSapa(dt); // nobody faints of hunger in a cutscene

    // autosave while things are calm
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 30; if (this.wanted.level === 0 && this.player.onFoot) this.save(); }

    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 0.5; if (this.flow !== 'set') this.manageSpawns(); }
    input.endFrame();
  }

  private driveInput(v: Vehicle) {
    const i = this.input;
    v.input = {
      throttle: i.isDown('KeyW') || i.isDown('ArrowUp') ? 1 : i.pedals.gas,
      brake: i.isDown('KeyS') || i.isDown('ArrowDown') ? 1 : i.pedals.brake,
      steer: (i.isDown('KeyA') || i.isDown('ArrowLeft') ? 1 : 0) - (i.isDown('KeyD') || i.isDown('ArrowRight') ? 1 : 0) + i.pedals.steer,
      handbrake: i.isDown('Space') || (i.arrows && (i.isDown('ControlLeft') || i.isDown('ControlRight'))),
    };
    v.horn = i.isDown('KeyH') || (i.arrows && i.isDown('Insert'));
    if (i.cameraPressed()) { this.cam.drive.next(); this.settings.set({ view: this.cam.drive.view }); }
    if (i.wasPressed('KeyR') && (v.upsideDownTime > 1 || Math.abs(v.speed) < 1)) {
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion);
      if (up.y < 0.6) v.rightSelf();
    }
    if (v.horn) for (const n of this.npcs) if (n.upright && n.position.distanceTo(v.position) < 8 && Math.random() < 0.02) n.panic(v.position);
    if (i.usePressed()) { i.consume('KeyF'); i.consume('Enter'); this.boarding.leave(v, braking(v.input, v.speed)); }
  }

  /** A car in a car park is scenery until it is driven, hit or blown up: put a real one in its place, same colour, same plate. */
  private wakeParked(i: number) {
    const parked = this.world.parked!, b = parked.occupied[i], kind = parked.kinds[i]; parked.take(i);
    const v = new Vehicle(this.physics, kind, new THREE.Vector3(b.x, CHASSIS_Y[kind] + 0.02, b.z), b.yaw, b.color, i);
    this.scene.add(v.root); this.vehicles.push(v); return v;
  }
  private lookAhead = 0;
  /** Whatever the player is about to drive into in a car park had better be real by the time they get there. */
  private wakeAhead(dt: number) {
    const v = this.player.vehicle; if ((this.lookAhead -= dt) > 0 || !v || !this.world.parked) return; this.lookAhead = 0.1;
    const s = v.speed; if (Math.abs(s) < 2.5) return;
    const at = v.position.addScaledVector(v.forward, Math.sign(s) * v.spec.half[2]).addScaledVector(v.velocity, 0.35), i = this.world.parked.nearest(at.x, at.z, 3); if (i >= 0) this.wakeParked(i);
  }

  private tryEnterVehicle(): boolean {
    if (!this.input.wasPressed('KeyF') && (this.roomMenu || this.tale?.talking || this.tale?.ringing)) return false; // Enter is answering somebody
    const pp = this.player.position;
    let best: Vehicle | null = null, bd = Infinity;
    for (const v of this.vehicles) {
      if (v.wrecked) continue;
      const d = v.position.distanceTo(pp) - v.spec.half[2] * 0.6;
      if (d < 3.2 && d < bd) { bd = d; best = v; }
    }
    // a car in a car park is a static copy until someone tries its door: swap in a real vehicle
    const parked = this.world.parked;
    const pi = parked ? parked.nearest(pp.x, pp.z, 3.6) : -1;
    if (parked && pi >= 0) {
      const b = parked.occupied[pi];
      if (Math.hypot(b.x - pp.x, b.z - pp.z) - 1.35 < bd) {
        best = this.wakeParked(pi); this.lifted.add(best);
      }
    }
    if (best?.driver === 'ai' && best.spec.kind === 'keke' && !this.input.wasPressed('KeyF')) return false; // Enter asks the driver of a keke for a ride; only F throws them out
    if (best) this.boarding.enter(best); return !!best;
  }
  /** Getting in and out of vehicles, for the lead and for whoever sat there before. */
  readonly boarding = new Boarding({
    player: () => this.player, scene: () => this.scene, sound: (k, at) => this.havoc?.noises.play(k, at, k === 'thud' ? 0.8 : 0.5),
    blocked: (a, b, v) => { const d = b.clone().sub(a), l = d.length(); return !!this.physics.raycast(a, d.divideScalar(l), l, groups(L.CHARACTER | L.SENSE, L.WORLD | L.VEHICLE), v.body); },
    halt: (v, on) => { const d = this.traffic.driverOf(v); if (!d) return; if (on) d.mode = 'parked'; else if (d.mode === 'parked') { d.mode = 'cruise'; d.fright = 6; } },
    taking: (v, driven) => { if (driven) { this.crime('carjack', v.position); this.hud.subtitle('You', pick(['Out! I need this!', 'Get down, please! Now!', 'I\'m sorry, it\'s an emergency!']), 2500, '#7ee081'); } else if (this.lifted.delete(v)) this.crime('theft', v.position); },
    driverOf: (v) => this.unseat(v),
    seated: () => {}, left: () => this.audio.setEngine(null), landed: (v) => { this.cam.shake = Math.max(this.cam.shake, Math.min(0.35, v * 0.016)); },
  });
  /** Rides in the back of a keke. */
  readonly rides = new KekeRide({
    player: () => this.player, boarding: this.boarding, input: () => this.input, drivers: () => this.traffic.drivers, wanted: () => this.wanted.level > 0,
    money: () => this.money, pay: (n) => { this.money = Math.max(0, this.money - n); },
    fare: (from, to) => { const [f, , t] = this.world.gatePoints, at = (role: string) => { const b = this.world.named.find((q) => q.role === role); return b ? [{ x: b.center[0], z: b.center[1] }] : []; }; return kekeFare(from, to, { first: { x: f[0], z: f[1] }, third: { x: t[0], z: t[1] }, middle: [...at('ict'), ...at('cafeteria')] }); }, // the Activities Centre is the cafeteria
    stops: () => {
      const { x, z } = this.player.position, out: Target[] = [], add = (t: Target | null) => { if (t && !out.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 40)) out.push(t); }; add(this.own.to); if (!this.stage.walking) add(this.job.to);
      for (const s of this.signs) if (s.kind === 'home') add({ ...s.to, name: s.name });
      for (const s of this.places.filter((q) => q.from === 0 && q.kind !== 'sport').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))) add({ ...s.to, name: s.name }); return out;
    },
    ask: (m) => { if (m) { this.roomMenu = { ...m, sel: 0, story: true }; this.menuAt = this.player.position.clone(); } else this.closeRoomMenu(); },
    says: (who, what) => this.hud.subtitle(who, what, 2400), notify: (t, ms) => this.hud.notify(t, ms), fade: (on) => this.hud.fade(on), later: (s, fn) => this.later(s, fn),
    skipped: (m) => { this.env.time = (this.env.time + m / 9 / this.env.secondsPerHour / 4) % 24; this.cam.driving = false; },
    reached: (to) => { if (this.own.to === to) this.own.set(null); },
  });
  /** The story or the game takes the lead somewhere else: nobody is half way into a vehicle any more, and no ride goes on. */
  private offTheRoad() { this.rides.end(); this.rage.clear(); this.boarding.clear(); }
  /** cars taken from a car park and not reported yet */
  private lifted = new Set<Vehicle>();
  /** Takes the driver away from the wheel, as one of the people on foot; the riders on the back bench get off and run. */
  private unseat(v: Vehicle): NPC | null {
    const drv = this.traffic.driverOf(v) ?? this.securityDrivers.find((d) => d.vehicle === v); if (!drv) { v.driver = null; return null; }
    const old = drv.eject(); for (const l of [this.traffic.drivers, this.securityDrivers]) { const i = l.indexOf(drv); if (i >= 0) l.splice(i, 1); }
    const n = drv.clear(); void this.ridersRun(v, n); if (!old) return null;
    const npc = new NPC(this.physics, v.position, whoDrove.get(v)?.sex === 'female'); npc.takeOver(old, 'driver'); npc.onPunchPlayer = (m) => this.npcPunchPlayer(m); this.npcs.push(npc); return npc;
  }

  /** The people on the back bench jump out on both sides and run. */
  private async ridersRun(v: Vehicle, n: number) {
    for (let i = 0; i < n; i++) {
      const at = v.seatWorld(new THREE.Vector3((i % 2 ? 1 : -1) * (v.spec.half[0] + 0.7), 0, -0.4 - i * 0.35));
      const npc = new NPC(this.physics, new THREE.Vector3(at.x, 0.05, at.z));
      npc.onPunchPlayer = (m) => this.npcPunchPlayer(m);
      if (!(await npc.init())) { npc.dispose(); continue; }
      this.npcs.push(npc); this.scene.add(npc.humanoid.root); npc.panic(v.position);
    }
  }

  // ------------------------------------------------------------------ crashes, fire and explosions
  private onKnock(k: Knock) {
    const mine = k.vehicle === this.player.vehicle, d = k.at.distanceTo(this.player.position);
    if (mine) this.cam.shake = Math.max(this.cam.shake, Math.min(0.6, k.hard * 0.045));
    this.collided(k, mine);
    if (k.hard > 5 && d < 60) for (const n of this.npcs) if (n.upright && n.position.distanceTo(k.at) < 5 + k.hard * 0.8) n.panic(k.at); // people jump at the bang
  }

  /** Two vehicles have met, and the player drives one of them: the other driver will have a view on it. */
  private collided(k: Knock, mine: boolean) {
    const v = this.player.vehicle; if (!v || this.player.riding || this.flow !== 'play' || !(mine || k.met === v)) return;
    const o = mine ? k.met ?? this.vehicles.find((x) => x !== v && x.driver === 'ai' && x.position.distanceTo(k.at) < x.spec.half[2] + 0.7) : k.vehicle, d = o && this.traffic.driverOf(o); if (!o || !d || o.driver !== 'ai' || this.securityDrivers.includes(d)) return;
    const was = (x: Vehicle) => (x === k.vehicle && k.before ? k.before : x.lastVelocity); this.rage.met(d, k.hard, v.position, was(v), was(o));
  }
  /** What comes of driving into people (core/RoadRage.ts). */
  readonly rage = new RoadRage({
    lead: () => { const p = this.player, v = p.vehicle; return { at: p.position, vel: v ? v.velocity : p.velocity, vehicle: p.riding ? null : v, female: this.gender === 'female', money: this.money, fit: p.health > 0 && !p.scripted && !this.boarding.moving && (p.onFoot || p.state === 'driving') }; },
    stands: (d) => this.traffic.drivers.includes(d) && this.vehicles.includes(d.vehicle),
    stepOut: (d, then) => {
      const h = d.humanoid && d.getDown(); if (!h) return null; const n = new NPC(this.physics, d.vehicle.position, d.female); n.takeOver(h, d.role); n.nerve = d.nerve * 0.8; n.onPunchPlayer = (m) => this.npcPunchPlayer(m); this.npcs.push(n);
      this.boarding.alights(n, d.vehicle, then); return n;
    },
    stepIn: (d, n, then) => this.boarding.alights(n, d.vehicle, () => { const i = this.npcs.indexOf(n); if (i >= 0) this.npcs.splice(i, 1); if (d.vehicle.driver || !this.traffic.drivers.includes(d)) { n.dispose(); return; } d.getBack(n.yields()); then(); }, true),
    haul: () => !!this.player.vehicle && this.boarding.hauled(this.player.vehicle),
    says: (who, what) => this.hud.subtitle(who, what, 2600, '#ff8a6b'), notify: (t) => this.hud.notify(t, 3000),
    ask: (m) => { if (m) { this.roomMenu = { ...m, sel: 0, story: true }; this.menuAt = this.player.position.clone(); } else if (this.roomMenu?.story) this.closeRoomMenu(); },
    pay: (n) => { this.money = Math.max(0, this.money - n); this.hud.notify(`You paid <b>₦${n.toLocaleString()}</b> for the damage.`, 3000); },
    report: (at) => this.wanted.report('hitAndRun', at.distanceTo(this.player.position) < 400),
    free: () => !this.roomMenu && !this.tale?.talking && !this.tale?.ringing && !this.passing && !this.boarding.busy && this.flow === 'play',
  });

  /** It is on fire: everybody in it gets out, while there is time. */
  private onFire(v: Vehicle) {
    if (v === this.player.vehicle) this.hud.notify('<b>The engine is on fire.</b> Get out! Press <kbd>F</kbd>.', 2600);
    this.emptied(v); for (const n of this.npcs) if (n.upright && n.position.distanceTo(v.position) < 15) n.panic(v.position);
  }
  /** Everybody but the player leaves `v` and runs. */
  private emptied(v: Vehicle) {
    this.stage?.jumpOut(v);
    const drv = this.traffic.driverOf(v) ?? this.securityDrivers.find((d) => d.vehicle === v); if (!drv || v.driver !== 'ai') return;
    const seen = v.position.distanceTo(this.player.position) < 110;
    drv.eject()?.dispose(); const n = drv.clear(); for (const l of [this.traffic.drivers, this.securityDrivers]) { const i = l.indexOf(drv); if (i >= 0) l.splice(i, 1); }
    if (seen) { void this.surrenderedDriver(v, v.position); void this.ridersRun(v, n); }
  }

  /** It has blown up: what stood near is thrown over, and everybody else runs. */
  private onBlast(v: Vehicle, at: THREE.Vector3) {
    const p = this.player, away = p.position.distanceTo(at); this.cam.shake = Math.max(this.cam.shake, 0.95 / (1 + (away / 11) ** 1.5));
    if (p.vehicle === v) { p.takeDamage(999); p.exitVehicle(this.scene); this.audio.setEngine(null); }
    this.emptied(v);
    const toss = (pos: THREE.Vector3, hurt: (f: number) => void, throwIt: (vel: THREE.Vector3, imp: THREE.Vector3, at: THREE.Vector3) => void) => {
      const d = pos.distanceTo(at), f = force(Math.max(0, d - 1.6), BLAST.people); if (f <= 0.03) return false;
      const way = pos.clone().sub(at).setY(0).normalize(); hurt(f); throwIt(way.clone().multiplyScalar(8.5 * f + 1).setY(5 * f), way.multiplyScalar(160 * f).setY(120 * f), pos.clone().setY(pos.y + 0.9)); return true;
    };
    let killed = false;
    for (const n of [...this.npcs, ...this.guards]) {
      if (!n.upright) continue;
      if (!toss(n.body.feet, (f) => { n.health -= 135 * f; }, (vel, imp, q) => n.ragdoll(vel, imp, q))) { if (n.position.distanceTo(at) < BLAST.fled) n.panic(at); } else if (n.health <= 0) killed = true;
    }
    if (p.state === 'foot') toss(p.position, (f) => p.takeDamage(125 * f), (vel, imp, q) => p.ragdoll(vel, imp, q));
    for (const d of this.traffic.drivers) if (d.vehicle.position.distanceTo(at) < BLAST.fled) d.fright = 10;
    if (v.blame) { this.wanted.report('explosion', this.witnesses(at) || this.npcs.some((n) => n.upright && n.position.distanceTo(at) < 90)); // everybody hears it
      if (killed) this.crime('killPedestrian', at); }
  }

  // ------------------------------------------------------------------ guns
  /** Nobody there to hit: is there a vehicle? The arm comes down, so look level and lower. */
  private hitVehicle(origin: THREE.Vector3, dir: THREE.Vector3, reach: number, how: BlowKind) {
    let toi = Infinity, at: THREE.Vector3 | null = null, way = dir;
    for (const down of [0, 0.35, 0.7]) {
      const d = dir.clone().setY(dir.y - down).normalize(), h = this.physics.raycast(origin, d, reach / Math.max(0.6, 1 - down * 0.4), groups(L.CHARACTER | L.SENSE, L.VEHICLE | L.WORLD), this.player.body.body);
      if (h && h.toi < toi && this.vehicleAt(h.collider, origin.clone().addScaledVector(d, h.toi))) { toi = h.toi; at = origin.clone().addScaledVector(d, h.toi); way = d; }
    }
    if (!at) return false;
    this.strikeVehicle(at, way, how); this.cam.shake = Math.max(this.cam.shake, how === 'club' ? 0.05 : 0.02); return true;
  }
  /** The vehicle a ray has hit, or the car in a car park, if it is one. */
  private vehicleAt(c: { parent(): { handle: number } | null }, at: THREE.Vector3): Vehicle | number | null {
    const body = c.parent()?.handle, v = this.vehicles.find((x) => x.body.handle === body); if (v) return v;
    const i = this.world.parked?.nearest(at.x, at.z, 2.7) ?? -1; return i >= 0 && at.y < 1.9 ? i : null;
  }
  private vandalT = 0;
  private strikeVehicle(at: THREE.Vector3, dir: THREE.Vector3, how: BlowKind) {
    const h = this.physics.raycast(at.clone().addScaledVector(dir, -0.15), dir, 0.4, groups(L.CHARACTER | L.SENSE, L.VEHICLE | L.WORLD), this.player.body.body), hit = h && this.vehicleAt(h.collider, at); if (hit === null) return false;
    const v = typeof hit === 'number' ? this.wakeParked(hit) : hit; this.havoc.strike(v, at, dir, how, true); if (v.wrecked) return true;
    const drv = this.traffic.driverOf(v); if (drv) drv.fright = 9; // whoever is at the wheel gets away from here
    // people report the attack, not every single blow of it
    if (this.simTime > this.vandalT) { this.vandalT = this.simTime + 5; this.crime('vandalism', at); if (this.securityDrivers.some((d) => d.vehicle === v)) this.crime('resist', at); }
    return true;
  }
  private playerShoot() {
    const cam = this.r.camera, p = this.player;
    const origin = cam.position.clone(), dir = cam.getWorldDirection(new THREE.Vector3());
    // hip fire is loose; aimed fire tightens after a moment on target
    const spread = p.aimHeld ? 0.004 : 0.035;
    dir.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize();
    this.shotKick = 1;
    // skip the stretch between camera and player
    const start = origin.clone().addScaledVector(dir, Math.max(0, p.position.clone().setY(origin.y).distanceTo(origin) - 0.2));
    const range = 120;
    const wh = this.physics.raycast(start, dir, range, groups(L.CHARACTER | L.SENSE, L.WORLD | L.VEHICLE), p.body.body);
    let toi = wh ? wh.toi : range;
    // people: ray vs a vertical capsule around each body
    let hit: NPC | null = null;
    for (const n of [...this.npcs, ...this.guards]) {
      if (!n.upright) continue;
      const f = n.position;
      const t = (f.x - start.x) * dir.x + (f.y + 1.1 - start.y) * dir.y + (f.z - start.z) * dir.z;
      if (t < 0 || t > toi) continue;
      const q = start.clone().addScaledVector(dir, t);
      if (Math.hypot(q.x - f.x, q.z - f.z) < 0.38 && q.y > f.y + 0.1 && q.y < f.y + 1.85) { toi = t; hit = n; }
    }
    const at = start.clone().addScaledVector(dir, toi);
    this.fx.shot(p.muzzle(), at, !!wh || !!hit);
    this.audio.play('impact', 1, 0.55);
    this.cam.shake = 0.08;
    // everyone nearby hears it
    for (const n of this.npcs) if (n !== hit && n.position.distanceTo(p.position) < 45) n.panic(p.position);
    this.crime('shooting', p.position);
    if (hit) {
      hit.health -= rand(45, 70);
      hit.ragdoll(dir.clone().multiplyScalar(3), dir.clone().multiplyScalar(140).setY(30), at);
      if (hit.security) this.crime('resist', hit.position);
      if (!hit.upright) this.dropCash(hit);
      if (Math.random() < 0.5) this.later(0.4, () => this.hud.subtitle('Student', pick(['Somebody has been shot!', 'Run! There is a gun!', 'Who brings a gun to school?!']), 2400, '#ff8a6b'));
    } else if (wh) {
      this.strikeVehicle(at, dir, 'shot');
    }
  }

  /** While aiming: an AI-driven vehicle close in front of the crosshair, slow enough to stop. */
  private aimedVehicle(): Vehicle | null {
    const cam = this.r.camera, dir = cam.getWorldDirection(new THREE.Vector3()), o = cam.position;
    let best: Vehicle | null = null, bt = Infinity;
    for (const v of this.vehicles) {
      if (v.driver !== 'ai' || v.wrecked || Math.abs(v.speed) > 9) continue;
      const c = v.position, t = (c.x - o.x) * dir.x + (c.y - o.y) * dir.y + (c.z - o.z) * dir.z;
      if (t < 0 || t > 18 || t > bt) continue;
      const q = o.clone().addScaledVector(dir, t);
      if (q.distanceTo(c) < v.spec.half[0] + 1.2) { best = v; bt = t; }
    }
    return best;
  }

  /** Hold someone up: they stop, raise their hands, get out and run. The vehicle is left for you. */
  private gunpointJack(v: Vehicle) {
    const drv = this.traffic.driverOf(v) ?? this.securityDrivers.find((d) => d.vehicle === v);
    if (!drv) return;
    drv.mode = 'parked';
    this.hud.subtitle('You', 'Get out of the car, now!', 2200, '#7ee081');
    this.crime('carjack', v.position);
    this.later(1.1, () => {
      if (!this.vehicles.includes(v) || v.driver !== 'ai') return;
      const n = this.unseat(v);
      this.hud.subtitle(v.spec.kind === 'keke' ? 'Keke driver' : 'Driver', pick(['Please, don\'t shoot! Take it!', 'It\'s yours! I saw nothing!', 'Okay, okay! Take the key!']), 2600, '#ff8a6b');
      if (n) { n.brave = false; this.boarding.surrender(n, v, () => n.panic(this.player.position)); }
    });
  }

  private async surrenderedDriver(v: Vehicle, from = this.player.position) {
    const exit = v.exitWorld();
    const was = whoDrove.get(v), npc = new NPC(this.physics, new THREE.Vector3(exit.x, 0.05, exit.z), was ? was.sex === 'female' : undefined);
    npc.onPunchPlayer = (n) => this.npcPunchPlayer(n);
    if (!(await npc.init('driver', was))) { npc.dispose(); return; }
    this.npcs.push(npc); this.scene.add(npc.humanoid.root);
    npc.body.teleport(new THREE.Vector3(exit.x, 0.05, exit.z));
    npc.humanoid.root.position.copy(npc.body.feet);
    npc.brave = false;
    npc.panic(from);
  }

  private interact() {
    const pp = this.player.position;
    if (this.roomMenu || this.tale.talking || this.passing) return;
    if (this.tale.interact()) return;
    const who = this.personHere(); if (who) { this.startSide(who); return; }
    if (this.dressing?.open) return;
    if (this.inRoom) { if (this.byWardrobe()) this.openDressing(); else this.openRoomMenu(); return; }
    if (this.rides.use(true)) return;
    const cd = this.classDoor(); if (cd) { this.useClassDoor(cd); return; }
    const h = this.hostelDoor();
    if (h) {
      if (!this.housed) this.hud.subtitle('Caretaker', 'Who are you looking for? I only keep the keys.');
      else this.enterRoom(h.at);
      return;
    }
    // traders and okada riders at their posts
    const vp = this.vendors.nearby(pp.x, pp.z);
    if (vp) { this.serveAtPost(vp.post, vp.npc); return; }
    // cafeteria / buka
    const caf = this.world.named.find((b) => b.role === 'cafeteria' && Math.hypot(b.center[0] - pp.x, b.center[1] - pp.z) < Math.sqrt(b.area) * 0.75 + 6);
    if (caf) {
      if (this.money < 500) { this.hud.notify('A plate of food costs <b>₦500</b>.'); return; }
      this.money -= 500; this.sapa = Math.min(1, this.sapa + 0.6); this.sapaWarned = false;
      this.hud.notify(`You bought <b>${pick(['jollof rice and turkey', 'amala and ewedu', 'eba and egusi', 'bread and beans', 'noodles and egg'])}</b> for ₦500.`);
      this.tale.ate();
      return;
    }
    if (this.rides.use(false)) return;
    // ask the nearest pedestrian for change
    const n = this.npcs.find((x) => x.upright && !x.post && x.state !== 'fight' && x.state !== 'back' && x.position.distanceTo(pp) < 2.2);
    if (n) {
      n.state = 'idle'; (n as any).timer = 3;
      n.humanoid.play('Idle_Talking_Loop', 0.2); n.says(2.4);
      if (Math.random() < begChance(this.status)) {
        const amt = Math.round(rand(1, 5)) * 100;
        this.money += amt;
        this.hud.subtitle('Student', pick(LINES_BEG_YES).replace('{n}', String(amt)));
      } else this.hud.subtitle('Student', pick(this.status >= 0.55 ? LINES_BEG_RICH : LINES_BEG_NO));
    }
  }

  private shadowT = 0;
  /** Only actors near the camera cast shadows; the shadow map can't resolve distant ones anyway. */
  private updateActorShadows(dt: number) {
    this.shadowT -= dt; if (this.shadowT > 0) return; this.shadowT = 0.25;
    const cam = this.r.camera.position, max = PROFILES[this.quality].actorShadow ** 2;
    for (const n of [...this.npcs, ...this.guards]) setCastShadow(n.humanoid.root, n.humanoid.root.position.distanceToSquared(cam) < max);
    for (const v of this.vehicles) setCastShadow(v.root, v.root.position.distanceToSquared(cam) < max);
  }

  // ------------------------------------------------------------------ benchmark
  /**
   * ?bench: stand at fixed campus spots and turn the camera a full circle at each, recording frame times
   * and render counters. The result lands in window.benchResult (and the console) as JSON.
   */
  startBenchmark() {
    const named = (role: string) => this.world.named.find((b) => b.role === role);
    const stops = [{ x: this.world.spawn.x, z: this.world.spawn.z, label: 'main gate' }];
    for (const [role, label] of [['library', 'library'], ['hostel', 'hostel'], ['cafeteria', 'cafeteria']] as const) {
      const b = named(role); if (!b) continue;
      const rp = this.world.roads.nearestPoint(b.center[0], b.center[1]);
      if (rp) stops.push({ x: rp.p[0], z: rp.p[1], label });
    }
    this.bench = { stops, i: -1, t: 0, out: [] };
    this.hud.helpVisible = false;
    // ?bench&hour=11 holds the clock at that hour (11:00 is a class change: the crowd peak)
    const hour = parseFloat(new URLSearchParams(location.search).get('hour') ?? '');
    if (Number.isFinite(hour)) { this.env.time = hour; this.benchHour = hour; }
    this.nextBenchStop();
  }

  private benchHour: number | null = null;
  private nextBenchStop() {
    const b = this.bench!;
    b.i++; b.t = 0;
    const s = b.stops[b.i];
    if (!s) {
      const result = { quality: this.quality, hour: this.benchHour, ua: navigator.userAgent, stops: b.out };
      this.benchHour = null;
      (window as any).benchResult = result;
      console.log('[bench] ' + JSON.stringify(result));
      this.bench = null;
      return;
    }
    this.player.teleport(new THREE.Vector3(s.x, 0.1, s.z), 0);
    this.cam.pitch = -0.08;
  }

  private updateBench(dt: number) {
    const b = this.bench!;
    b.t += dt;
    if (this.benchHour !== null) this.env.time = this.benchHour;
    // let streaming, shadows and spawns settle (a full class-change crowd takes a few seconds to arrive)
    const settle = this.benchHour !== null ? 8 : 2;
    if (b.t < settle) { this.frameStats.reset(); return; }
    this.cam.yaw += dt * ((Math.PI * 2) / 8); // one full turn in 8 s
    if (b.t >= settle + 8) {
      const c = this.r.counters;
      b.out.push({ stop: b.stops[b.i].label, fps: +this.frameStats.fps.toFixed(1), avgMs: +this.frameStats.avg.toFixed(2),
        p95Ms: +this.frameStats.pct(0.95).toFixed(2), p99Ms: +this.frameStats.pct(0.99).toFixed(2), simMs: +this.simStats.avg.toFixed(2),
        draws: c.calls, tris: c.triangles, npcs: this.npcs.length, pedestrians: this.pedestrians, wanted: this.crowd.target(NPC_TARGET[this.quality], this.env.time), vehicles: this.vehicles.length });
      this.nextBenchStop();
    }
  }

  // ------------------------------------------------------------------ weapons
  private equip(id: WeaponId) {
    if (!this.player.equip(id)) return;
    this.weaponShowT = 2.5;
    this.audio.play('impact', 0.15, 2.6);
  }

  radio!: Radio;
  private dial = { t: 0, open: false, pick: 0, x: 0, y: 0 };
  private slots() { return [{ id: 'off', name: 'Radio off' }, ...this.radio.stations.map((s) => ({ id: s.id, name: s.freq ? `${s.name} ${s.freq}` : s.name }))]; }
  private songOf(id: string) { const s = this.radio.stations.find((x) => x.id === id); if (!s) return ''; const it = this.radio.on === s && this.radio.playing ? this.radio.playing : this.radio.now(s).item; return !it || it === s.ident ? s.about : it.artist ? `${it.title}, ${it.artist}` : it.title; }
  private onRadio(s: { id: string; name: string; freq: string; ident?: unknown } | null, item: unknown, tuned: boolean) {
    const v = this.player?.vehicle; if (!s) { if (v?.cabin) v.cabin.caption = ''; this.hud.radio(tuned && v ? { id: 'off', name: 'Radio off', song: '' } : null); return; }
    if (!tuned && item === s.ident) return; this.hud.radio({ id: s.id, name: s.freq ? `${s.name} ${s.freq}` : s.name, song: this.songOf(s.id) });
  }
  /** At the wheel: R goes to the next station, held it opens the wheel of stations; the mouse wheel turns the dial. */
  private updateRadio(dt: number) {
    const i = this.input, p = this.player, v = p.state === 'driving' && !this.boarding.moving && this.flow === 'play' ? p.vehicle : null, d = this.dial, on = !!v && !v.wrecked && v.upsideDownTime < 1 && !this.roomMenu;
    if (on && i.isDown('KeyR')) {
      d.t += dt; if (!d.open && d.t > 0.24) { d.open = true; d.x = d.y = 0; d.pick = Math.max(0, this.slots().findIndex((s) => s.id === (this.radio.on?.id ?? 'off'))); }
      if (d.open) { d.x += i.mouseDX; d.y += i.mouseDY; const l = Math.hypot(d.x, d.y); if (l > 130) { d.x *= 130 / l; d.y *= 130 / l; } i.mouseDX = i.mouseDY = 0; if (l > 28) d.pick = slotAt(d.x, d.y, this.slots().length); }
    } else { if (on && d.t > 0) { if (d.open) { const id = this.slots()[d.pick].id; this.radio.tune(id === 'off' ? null : id); } else this.radio.next(); } d.t = 0; d.open = false; }
    if (on && i.wheel) { this.radio.next(i.wheel > 0 ? 1 : -1); i.wheel = 0; }
    if (on && i.arrows && i.wasPressed('Home')) this.radio.next(); // arrow scheme: Home tunes on, no wheel to turn
    this.hud.radioWheel(d.open ? { slots: this.slots(), pick: d.pick, song: this.songOf(this.slots()[d.pick].id) } : null);
    const talk = this.tale?.talking || this.tale?.ringing || this.simTime < this.speakT; this.radio.update(dt, v, (talk ? 0.3 : 1) * (this.cam.drive.inside ? 1 : 0.78)); if (v?.cabin && this.radio.on) v.cabin.caption = `${this.radio.on.freq || ''} ${this.radio.on.name}`.trim().toUpperCase();
  }

  /** Hold Tab: time slows, move the mouse toward a weapon, let go to equip. */
  private updateWheel(dt: number) {
    const i = this.input, p = this.player;
    const want = i.isDown('Tab') && p.onFoot && this.flow === 'play' && !this.roomMenu;
    if (want) {
      if (!this.wheelOpen) { this.wheelOpen = true; this.wheelVec.set(0, 0); this.wheelPick = p.inv.current; }
      this.wheelVec.x += i.mouseDX; this.wheelVec.y += i.mouseDY;
      if (this.wheelVec.length() > 140) this.wheelVec.setLength(140);
      i.mouseDX = i.mouseDY = 0;
      if (this.wheelVec.length() > 25) {
        const pick = Inventory.wheelPick(Math.atan2(this.wheelVec.x, -this.wheelVec.y));
        if (p.inv.has(pick)) this.wheelPick = pick;
      }
    } else if (this.wheelOpen) {
      this.wheelOpen = false;
      this.equip(this.wheelPick);
    }
    this.hud.weaponWheel(this.wheelOpen ? { current: this.wheelPick, owned: ORDER.filter((w) => p.inv.has(w)), ammo: `${p.pistol.mag} / ${p.pistol.reserve}` } : null);
    this.weaponShowT = Math.max(0, this.weaponShowT - dt);
    this.shotKick = Math.max(0, this.shotKick - dt * 5);
  }

  /** Is there a person under the centre dot (within reach of the weapon in hand)? */
  /** whose face the camera is on while Z is held, and for how much longer the talking picture waits after the player moved */
  private faceOf: Humanoid | null = null; private stirred = 0;
  /** The camera on people: hold Z to bring a face up close; while two of them talk, it looks over their shoulders. */
  private frameFaces(dt: number) {
    const p = this.player, i = this.input, cam = this.cam, free = p.onFoot && !p.scripted && this.flow === 'play' && !p.aiming && !this.dressing?.open;
    // ---- a face to zoom in on: the one nearest to the middle of the picture that nothing hides
    if (!(free && i.isDown('KeyZ'))) this.faceOf = null;
    else if (!this.faceOf || Math.abs(i.mouseDX) > 14) this.faceOf = this.faceAhead() ?? this.faceOf;
    const f = this.faceOf?.map.head; cam.focus = f && this.faceOf!.root.parent ? f.getWorldPosition(cam.focus ?? new THREE.Vector3()).add(new THREE.Vector3(0, 0.03, 0)) : null;
    // ---- a conversation
    const moved = i.stick.x || i.stick.z || i.axis('KeyA', 'KeyD') || i.axis('KeyS', 'KeyW') || i.isDown('Space') || Math.abs(i.mouseDX) + Math.abs(i.mouseDY) > 3; this.stirred = moved ? 2.5 : this.stirred - dt;
    const who = free && !cam.focus && this.stirred <= 0 ? this.hud.speaker : null, me = p.humanoid, other = who ? [...Humanoid.named].filter((h) => h !== me && h.root.visible && !h.seated && (who === me.called || who === h.called) && h.root.position.distanceTo(p.position) < 3.4).sort((a, b) => a.root.position.distanceTo(p.position) - b.root.position.distanceTo(p.position))[0] : null;
    const eyes = (h: Humanoid) => h.map.head!.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.07, 0)); this.quiet = who && other ? 0.7 : this.quiet - dt;
    cam.talk = other ? { me: eyes(me), them: eyes(other), who: who === me.called ? 0 : 1 } : free && this.stirred <= 0 && this.quiet > 0 ? cam.talk : null;
  }
  private quiet = 0;
  private faceAhead(): Humanoid | null {
    const c = this.r.camera, eye = c.position, look = c.getWorldDirection(new THREE.Vector3()), at = new THREE.Vector3(); let best: Humanoid | null = null, s0 = 0.955;
    for (const h of [...this.npcs.filter((n) => n.ready && n.upright).map((n) => n.humanoid), ...Humanoid.named]) {
      if (h === this.player.humanoid || !h.root.visible || !h.map.head) continue; h.map.head.getWorldPosition(at); const d = at.distanceTo(eye); if (d > 60) continue; const s = at.sub(eye).dot(look) / d; if (s <= s0) continue;
      const hit = this.physics.raycast(eye, at.divideScalar(d), d - 0.4, groups(L.CHARACTER, L.WORLD | L.VEHICLE)); if (hit) continue; s0 = s; best = h;
    }
    return best;
  }
  private personUnderDot() {
    const cam = this.r.camera, p = this.player;
    const spec = p.inv.spec;
    const reach = spec.gun ? 80 : spec.melee!.reach + 0.6;
    const start = cam.position.clone(), dir = cam.getWorldDirection(new THREE.Vector3());
    const skip = Math.max(0, p.position.clone().setY(start.y).distanceTo(start) - 0.2);
    for (const n of [...this.npcs, ...this.guards]) {
      if (!n.upright) continue;
      const f = n.position;
      const t = (f.x - start.x) * dir.x + (f.y + 1.1 - start.y) * dir.y + (f.z - start.z) * dir.z;
      if (t < skip || t > skip + reach) continue;
      const q = start.clone().addScaledVector(dir, t);
      if (Math.hypot(q.x - f.x, q.z - f.z) < 0.4 && q.y > f.y + 0.1 && q.y < f.y + 1.85) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ hostel room
  /** a bed of your own: from the second mission on */
  private get housed() { return this.story.flags.has('housed') || this.story.done.includes('first-gate'); }
  /** God's Time Lodge, the rented house outside First Gate */
  private myHostel(): Building | undefined { return this.world.named.find((b) => b.role === 'hostel'); }

  /** The lodge wall, within reach of the player on foot: where its door is. */
  private hostelDoor(): { at: THREE.Vector3 } | null {
    const pp = this.player.position;
    if (!this.player.onFoot) return null;
    for (const b of this.world.named) {
      if (b.role !== 'hostel') continue;
      if (Math.hypot(b.center[0] - pp.x, b.center[1] - pp.z) > Math.sqrt(b.area) + 20) continue;
      let best = Infinity, bx = 0, bz = 0;
      const pts = b.pts;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [cx, cz] = pts[(i + 1) % pts.length];
        const dx = cx - ax, dz = cz - az, l2 = dx * dx + dz * dz || 1;
        const t = clamp(((pp.x - ax) * dx + (pp.z - az) * dz) / l2, 0, 1);
        const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(pp.x - qx, pp.z - qz);
        if (d < best) { best = d; bx = qx; bz = qz; }
      }
      if (best < 2.6) return { at: new THREE.Vector3(bx, 0, bz),  };
    }
    return null;
  }

  private async enterRoom(wall: THREE.Vector3) {
    if (this.wanted.level > 0 || this.roomBusy) return;
    const hostel = this.myHostel();
    if (!hostel) return;
    this.roomBusy = true;
    const pp = this.player.position;
    // stand just outside the wall, facing away from it, when we come back out
    const out = new THREE.Vector3(pp.x - wall.x, 0, pp.z - wall.z);
    if (out.lengthSq() < 0.01) out.set(pp.x - hostel.center[0], 0, pp.z - hostel.center[1]);
    out.normalize();
    this.roomDoor.set(wall.x + out.x * 1.6, 0.1, wall.z + out.z * 1.6);
    this.roomDoorYaw = Math.atan2(out.x, out.z);
    this.hud.fade(true);
    if (!this.room) this.room = new HostelRoom(this.physics, new THREE.Vector3(hostel.center[0], -40, hostel.center[1]), this.gender === 'male' ? 'ROOM 4' : 'ROOM 6');
    await Promise.all([this.room.build(this.scene, this.gender === 'female'), new Promise((r) => setTimeout(r, 450))]);
    this.tidyRoom();
    this.player.teleport(this.room.entry, this.room.entryYaw);
    this.cam.yaw = 0; this.cam.pitch = -0.12;
    this.inRoom = true; this.roomBusy = false; this.roomTalkT = rand(18, 30);
    this.player.noWeapons = true; this.cam.maxDist = 2.6; this.world.group.visible = false; this.room.setActive(true); this.cam.floorY = this.room.origin.y;
    this.hud.fade(false);
    this.later(1.2, () => this.inRoom && this.hud.subtitle(ROOMMATES[this.gender].who, pick(ROOMMATES[this.gender].hello)));
  }

  private leaveRoom() {
    if (!this.inRoom || this.roomBusy) return;
    this.closeRoomMenu();
    this.roomBusy = true;
    this.hud.fade(true);
    this.later(0.5, () => {
      this.player.teleport(this.roomDoor, this.roomDoorYaw);
      this.cam.yaw = this.roomDoorYaw + Math.PI; this.cam.pitch = -0.1;
      this.inRoom = false; this.roomBusy = false;
      this.player.noWeapons = false; this.cam.maxDist = Infinity; this.world.group.visible = true; this.room?.setActive(false); this.cam.floorY = 0;
      this.hud.fade(false);
    });
  }

  private byWardrobe() { return !!this.room && this.player.position.distanceTo(this.room.mirror.at) < 1.3; }
  private openRoomMenu() {
    this.roomMenu = { title: this.gender === 'male' ? 'Room 4' : 'Room 6', sub: 'Options', sel: 0, items: [
      { label: 'Sleep', desc: 'Sleep until morning (or nap 4 hours). Restores health and saves your game.', fn: () => this.sleep() },
      { label: 'Get Dressed', desc: 'Outfits, tops, bottoms, shoes, hair, face and everything small.', right: '›', fn: () => this.openDressing() },
      { label: 'Bags', desc: 'Carry one, drop it, or order another from the boys who sell them on campus.', right: '›', fn: () => this.openDressing('bags') },
      { label: 'Laptop', desc: 'Pack it, leave it on the desk, or save up for a better one.', right: '›', fn: () => this.laptopMenu() },
      { label: 'Hide Money', desc: 'Hide money where security and thieves can\'t reach it. Spare ammo is in here too.', right: '›', fn: () => this.wardrobeMenu() },
      { label: 'Leave Room', desc: 'Go back outside.', fn: () => this.leaveRoom() },
    ] };
    this.menuAt = this.player.position.clone();
  }
  private menuAt = new THREE.Vector3();

  /** To the wardrobe: the lead stands in front of it and the clothes, hair and the rest are tried on (core/DressingRoom.ts). */
  private openDressing(section?: Section) {
    if (!this.room || !this.inRoom) return; this.closeRoomMenu(); const p = this.player, stand = this.room.mirror;
    this.dressing ??= new DressingRoom(this.dressingHost(), new DressingPanel(this.hud.root));
    p.teleport(stand.at, stand.yaw); p.scripted = true; p.humanoid.play('Idle_Loop', 0.2); this.dressing.start(stand.at, stand.yaw, section);
  }
  private dressingHost(): DressingHost {
    const g = this, own = <K extends 'gender' | 'money' | 'worn' | 'closet' | 'outfits' | 'bag' | 'bags' | 'cam' | 'input'>(k: K) => ({ enumerable: true, get: () => g[k], set: (v: Game[K]) => { (g as Game)[k] = v; } });
    return Object.defineProperties({ person: g.player.humanoid, tick: (loud: boolean) => g.audio.uiTick(loud), say: (html: string) => g.hud.notify(html, 2500), carry: () => g.takeBag(), done: () => { g.player.scripted = false; g.cam.yaw = g.player.humanoid.yaw + Math.PI; g.applyOutfit(); } } as unknown as DressingHost,
      { gender: own('gender'), money: own('money'), worn: own('worn'), closet: own('closet'), outfits: own('outfits'), bag: own('bag'), bags: own('bags'), cam: own('cam'), input: own('input') });
  }

  private applyOutfit() {
    void this.player.humanoid.redress(leadSpec(this.gender, this.worn)).then(() => this.takeBag());
  }
  private takeBag() {
    void this.player.humanoid.carry(this.bag, this.bag ? BAGS[this.bag].color : 0, false, this.packed ? this.laptop : null);
    this.tidyRoom();
  }
  /** What is not on you is lying in the room: bags by the wall, the laptop on the desk or sticking out of the tote. */
  private tidyRoom() {
    const rest = this.bags.filter((b) => b !== this.bag);
    void this.room?.arrange(rest.map((b) => ({ kind: b, color: BAGS[b].color, laptop: this.packed && !this.bag ? this.laptop : null })), this.packed ? null : this.laptop);
  }
  private laptopMenu(sel = 0) {
    const put = (l: LaptopKind | null, packed: boolean, at: number) => { this.laptop = l; this.packed = packed; this.applyOutfit(); this.laptopMenu(at); };
    this.roomMenu = { title: 'Laptop', sub: `Your look: ${statusName(this.status)}`, sel, back: () => { this.openRoomMenu(); this.roomMenu!.sel = 3; }, items: [
      { label: 'Keep it', desc: 'In a leather tote, everybody can see it. In any other bag, nobody can.', right: this.packed ? 'In the bag' : 'On the desk', fn: () => put(this.laptop, !this.packed, 0) },
      ...(Object.keys(LAPTOPS) as LaptopKind[]).map((l, i) => {
        const own = this.laptops.includes(l), it = LAPTOPS[l];
        return { label: it.name, desc: it.desc, right: this.laptop === l ? '✓' : own ? 'Yours' : '₦' + it.price.toLocaleString(), fn: () => {
          if (!own) {
            if (this.money < it.price) { this.hud.notify(`You need <b>₦${(it.price - this.money).toLocaleString()}</b> more for the ${it.name}.`, 3000); return; }
            this.money -= it.price; this.laptops.push(l); this.hud.notify(`You bought the <b>${it.name}</b>.`, 3000);
          }
          put(l, this.packed, i + 1);
        } };
      }),
    ] };
  }
  /** 0..1: how the campus reads your clothes and bag */
  get status() { return status({ style: styleOf(this.gender, this.worn) }, this.bag, this.packed ? this.laptop : null); }

  private wardrobeMenu(sel = 0) {
    const fmt = (n: number) => '₦' + n.toLocaleString();
    this.roomMenu = { title: 'Behind the clothes', sub: `Stash ${fmt(this.stash)}`, sel, back: () => { this.openRoomMenu(); this.roomMenu!.sel = 4; }, items: [
      { label: 'Hide your money', right: fmt(this.money), desc: 'Money in the wardrobe is safe if you faint or security catch you.',
        fn: () => { const r = deposit(this.money, this.stash); this.money = r.money; this.stash = r.stash; this.wardrobeMenu(0); } },
      { label: 'Take your money', right: fmt(this.stash), desc: 'Collect everything you hid.',
        fn: () => { const r = withdraw(this.money, this.stash); this.money = r.money; this.stash = r.stash; this.wardrobeMenu(1); } },
      { label: 'Take spare ammo', right: canTakeAmmo(this.day, this.ammoDay) ? '+24' : 'Empty', desc: 'A box of rounds under your clothes. Refills after a night\'s sleep.',
        fn: () => {
          if (!canTakeAmmo(this.day, this.ammoDay)) { this.hud.notify('The box is empty. Sleep and check tomorrow.', 2500); return; }
          this.ammoDay = this.day; this.player.pistol.addAmmo(24); this.hud.notify('You took <b>24 rounds</b>.', 2500); this.wardrobeMenu(2);
        } },
    ] };
  }

  private sleep() {
    this.closeRoomMenu();
    this.roomBusy = true;
    this.hud.fade(true);
    this.later(1.6, () => {
      const { wake, slept } = sleepUntil(this.env.time, this.tale?.alarm);
      this.env.time = wake; this.countDays(); // a night's sleep ends on the next day, and the save has to know it
      this.player.health = 100; this.player.stamina = 1;
      this.sapa = sapaAfterSleep(this.sapa, slept);
      const saved = this.save();
      this.roomBusy = false;
      this.hud.fade(false);
      this.hud.notify(`You slept ${slept < 0.5 ? 'a little while' : slept < 1.5 ? 'an hour' : `${Math.round(slept)} hours`}. It is ${this.env.hourString}, ${shortDate(this.day)}.${saved ? ' Game saved.' : ''}`, 4000);
      this.later(1.5, () => this.inRoom && this.hud.subtitle(ROOMMATES[this.gender].who, pick(ROOMMATES[this.gender].wake)));
    });
  }

  private closeRoomMenu() { this.roomMenu = null; this.hud.menu(null); }

  private roomMenuInput() {
    const m = this.roomMenu!, i = this.input;
    if (!m.keep && (m.story ? this.player.position.distanceTo(this.menuAt) > 3 : !this.inRoom || this.player.position.distanceTo(this.menuAt) > 1.5)) { this.closeRoomMenu(); return; }
    if (i.wasPressed('ArrowUp')) m.sel = (m.sel + m.items.length - 1) % m.items.length;
    if (i.wasPressed('ArrowDown')) m.sel = (m.sel + 1) % m.items.length;
    for (let k = 1; k <= m.items.length; k++) if (i.wasPressed('Digit' + k)) { m.sel = k - 1; i.consume('KeyE'); m.items[k - 1].fn(); return; }
    if (i.wasPressed('KeyE') || i.wasPressed('Enter')) { i.consume('KeyE'); i.consume('Enter'); m.items[m.sel].fn(); return; }
    if (i.wasPressed('Backspace')) { if (m.back) m.back(); else if (!m.keep) this.closeRoomMenu(); }
  }

  /** Dress well and somebody will say so, now and then, as they walk past. */
  private updateHail(dt: number) {
    if ((this.hailT -= dt) > 0) return;
    this.hailT = 3;
    if (this.flow !== 'play' || this.status < 0.55 || this.inRoom || this.player.state === 'driving' || this.roomMenu || this.passing || this.tale.talking || this.tale.ringing || this.wanted.level > 0) return;
    const pp = this.player.position, fan = this.npcs.find((n) => n.upright && !n.post && n.state === 'walk' && n.position.distanceTo(pp) < 4); if (!fan) return; fan.says(2);
    this.hud.subtitle('Student', pick(LINES_HAIL), 2200); this.hailT = rand(60, 120);
  }

  private updateRoom(dt: number) {
    if (this.roomMenu) this.hud.menu(this.roomMenu);
    if (!this.room) return;
    if (this.inRoom) {
      this.room.update(dt, this.env.time, this.env.air.gloom, this.lightning.glow);
      this.roomTalkT -= dt;
      if (this.roomTalkT <= 0) { this.roomTalkT = rand(25, 45); this.hud.subtitle(ROOMMATES[this.gender].who, pick(ROOMMATES[this.gender].chat)); }
    }
  }

  private playerPunch(origin: THREE.Vector3, dir: THREE.Vector3, melee: NonNullable<WeaponSpec['melee']> = WEAPONS.fist.melee!) {
    let hit: NPC | null = null, hd = Infinity;
    for (const n of [...this.npcs, ...this.guards]) {
      if (!n.upright) continue;
      const to = n.position.add(new THREE.Vector3(0, 1.2, 0)).sub(origin);
      const d = to.length();
      if (d > melee.reach) continue;
      if (to.normalize().dot(dir) < 0.35) continue;
      if (d < hd) { hd = d; hit = n; }
    }
    if (!hit) return this.hitVehicle(origin, dir, melee.reach, this.player.inv.current === 'club' ? 'club' : 'fist');
    this.audio.play('impact', melee.force > 1 ? 0.8 : 0.5, melee.force > 1 ? 1.0 : 1.6);
    if (melee.force > 1) this.cam.shake = Math.max(this.cam.shake, 0.06);
    const down = hit.punched(dir.clone().multiplyScalar(melee.force), rand(...melee.damage), melee.knock);
    const r = hit.reply; if (Math.random() < 0.5 && hit.upright && !hit.security) { hit.says(1.8); this.hud.subtitle('Student', pick(r === 'back' && !hit.female && this.gender === 'female' ? NOT_HER : SAYS[r]), 2200, '#ff8a6b'); }
    this.crime(down ? 'knockout' : 'assault', hit.position);
    if (hit.security) this.crime('resist', hit.position);
    if (down) this.dropCash(hit);
    const friends = hit.crew?.members ?? []; for (const n of this.npcs.filter((n) => n !== hit && n.position.distanceTo(hit.position) < 14)) n.sees(hit.position, this.player.position, friends.includes(n));
    return true;
  }

  /** Who the lead squares up to: whoever is nearest to the middle of the picture within a few steps, fighters first. */
  private foeAhead(): NPC | null {
    const p = this.player.position, f = this.cam.basis().forward; let best: NPC | null = null, s0 = 0.15;
    for (const n of [...this.npcs, ...this.guards]) { if (!n.upright || !n.ready) continue; const d = n.body.feet.distanceTo(p); if (d > 7 || d < 0.05) continue; const s = ((n.body.feet.x - p.x) * f.x + (n.body.feet.z - p.z) * f.z) / d - d * 0.06 + (n.state === 'fight' || n.state === 'chase' ? 0.5 : 0); if (s > s0) { s0 = s; best = n; } }
    return best;
  }
  /** The lead walked, or ran, into somebody. */
  private bumped(who: CharacterBody, speed: number) {
    const n = [...this.npcs, ...this.guards].find((x) => x.body === who); if (!n || !n.upright || n.bumpT > 0) return; const p = this.player, dir = n.position.sub(p.position).setY(0).normalize(); n.bumpT = 2.5;
    if (speed > 5.4) { n.ragdoll(dir.clone().multiplyScalar(speed * 0.55), dir.clone().multiplyScalar(45).setY(12)); p.hurt(n.position, 0.6); this.audio.play('impact', 0.5, 1.1); if (n.security) this.crime('assault', n.position); }
    else if (speed > 1.8) { n.stagger(dir, speed); this.audio.play('impact', 0.2, 1.7); } else return;
    if (Math.random() < 0.6) { n.says(1.8); this.hud.subtitle(n.security ? 'Security' : 'Student', pick(LINES_BUMP), 2000); }
  }

  private npcPunchPlayer(n: NPC) {
    const p = this.player;
    if (!p.onFoot) return; if (p.dodging) { p.counter = 0.9; return; } // slipped it: the answer hits harder
    const front = Math.cos(Math.atan2(n.position.x - p.position.x, n.position.z - p.position.z) - p.humanoid.yaw) > 0.2, held = p.guarding && front && p.stamina > 0.05;
    if (held) p.stamina = Math.max(0, p.stamina - 0.14); p.takeDamage((n.security ? 9 : 7) * (held ? 0.15 : 1));
    this.audio.play('impact', held ? 0.22 : 0.4, held ? 1.8 : 1.4);
    this.cam.shake = held ? 0.05 : 0.15; if (held) return;
    if (p.health <= 0) {
      const dir = p.position.sub(n.position).setY(0).normalize();
      p.ragdoll(dir.clone().multiplyScalar(2), dir.multiplyScalar(80).setY(30));
    } else p.hurt(n.position, 1);
  }

  private dropCash(n: NPC) {
    if (n.money <= 0) return;
    const m = new THREE.Group();
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(this.cashGeo, this.cashMat); b.position.y = i * 0.05; b.rotation.y = i; m.add(b); }
    m.position.copy(n.body.feet).add(new THREE.Vector3(rand(-0.6, 0.6), 0.1, rand(-0.6, 0.6)));
    this.scene.add(m);
    this.pickups.push({ mesh: m, value: n.money, t: 0 });
    n.money = 0;
  }

  private pickupCash(pp: THREE.Vector3) {
    for (const k of [...this.pickups]) {
      k.t += 1 / 60;
      k.mesh.rotation.y += 0.05;
      k.mesh.position.y = 0.15 + Math.sin(k.t * 4) * 0.05;
      if (this.player.onFoot && k.mesh.position.distanceTo(pp) < 1.3) {
        this.money += k.value;
        this.hud.notify(`+₦${k.value.toLocaleString()}`, 1500);
        this.audio.play('jump', 0.4, 1.8);
        this.scene.remove(k.mesh); this.pickups.splice(this.pickups.indexOf(k), 1);
      } else if (k.t > 90) { this.scene.remove(k.mesh); this.pickups.splice(this.pickups.indexOf(k), 1); }
    }
  }

  /** Vehicles vs people: oriented-box test in vehicle space, then ragdoll with the car's momentum. */
  /** Everybody on foot, for the drivers to look out for. */
  private walkers() {
    const w = AIDriver.walkers; w.length = 0;
    for (const n of this.npcs) if (n.upright) w.push({ at: n.body.feet, vel: n.pace });
    for (const n of this.guards) if (n.upright) w.push({ at: n.body.feet, vel: n.pace });
    if (this.player.onFoot && this.player.state === 'foot') w.push({ at: this.player.body.feet, vel: this.player.pace, you: true });
  }

  private vehiclePedestrianHits() {
    const people: { pos: THREE.Vector3; body: CharacterBody; hit: (vel: THREE.Vector3, imp: THREE.Vector3, at: THREE.Vector3) => void; isPlayer: boolean; npc?: NPC }[] = [];
    for (const n of [...this.npcs, ...this.guards]) if (n.upright) people.push({
      pos: n.body.feet, body: n.body, isPlayer: false, npc: n,
      hit: (vel, imp, at) => { n.health -= vel.length() * 7; n.ragdoll(vel, imp, at); },
    });
    if (this.player.onFoot) people.push({
      pos: this.player.body.feet, body: this.player.body, isPlayer: true,
      hit: (vel, imp, at) => { this.player.takeDamage(vel.length() * 4); this.player.ragdoll(vel, imp, at); },
    });
    for (const v of this.vehicles) {
      const vel = v.velocity; const speed = vel.length();
      if (speed < 0.05 || v.body.isSleeping()) continue;
      const vp = v.position, inv = v.quaternion.invert(), [hx, hy, hz] = v.spec.half, spin = v.body.angvel().y;
      for (const person of people) {
        if (person.isPlayer && v === this.player.vehicle) continue;
        const dx = person.pos.x - vp.x, dz = person.pos.z - vp.z; if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
        const local = person.pos.clone().setY(person.pos.y + 0.9).sub(vp).applyQuaternion(inv), fast = speed > 2.2 ? 0.06 : 0, inX = hx + 0.31 + fast - Math.abs(local.x), inZ = hz + 0.31 + fast * 1.5 - Math.abs(local.z);
        if (inX <= 0 || inZ <= 0 || local.y < -hy - 1.2 || local.y > hy + 1.5) continue;
        // which face of it they are at, and how fast that face is coming at them
        const side = inX < inZ, face = side ? new THREE.Vector3(Math.sign(local.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(local.z)); face.applyQuaternion(v.quaternion).setY(0).normalize();
        const into = (vel.x + spin * dz) * face.x + (vel.z - spin * dx) * face.z;
        if (into < 2.2) { // it leans on them, or brushes past: out of the way they go, to the side if they stand in front of it
          if (local.y > hy + 0.9) continue;
          const out = face.multiplyScalar(side ? inX : inZ); if (!side) out.addScaledVector(new THREE.Vector3(local.x < 0 ? -1 : 1, 0, 0).applyQuaternion(v.quaternion).setY(0), 0.8 * inZ);
          out.clampLength(0, 0.12); person.body.nudge(out.x, out.z); person.npc?.moveAlong(); continue;
        }
        const at = person.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
        const throwVel = vel.clone().multiplyScalar(1.05).add(new THREE.Vector3(0, Math.min(speed * 0.35, 5), 0));
        person.hit(throwVel, vel.clone().multiplyScalar(25).setY(speed * 10), at);
        v.damage(speed * 3);
        this.audio.play('impact', clamp(speed / 15, 0.3, 1), 0.9);
        if (v === this.player.vehicle && !this.player.riding) {
          this.cam.shake = 0.2;
          const killed = person.npc ? person.npc.health <= 0 : false;
          this.crime(killed ? 'killPedestrian' : 'hitPedestrian', person.pos);
          if (person.npc) this.dropCash(person.npc);
          if (Math.random() < 0.5) this.hud.subtitle('Student', pick(LINES_FLEE), 2200, '#ff8a6b');
        }
        for (const n of this.npcs) if (n.upright && n.position.distanceTo(person.pos) < 18) n.panic(person.pos);
      }
    }
  }

  private witnesses(at: THREE.Vector3) {
    return this.npcs.some((n) => n.upright && n.position.distanceTo(at) < 30) || this.guards.some((g) => g.upright && g.position.distanceTo(at) < 45);
  }

  private crime(c: Crime, at: THREE.Vector3) { this.wanted.report(c, this.witnesses(at)); }

  // ------------------------------------------------------------------ wanted / security
  private onWantedChange(level: number, prev: number) {
    if (level > prev) this.hud.notify(level === 1 ? '🚨 <b>Security</b> has heard about you.' : `🚨 Alert level <b>${level}</b>. Campus security is on the way!`, 3000);
    if (level === 0 && prev > 0) {
      this.hud.notify('You lost them. Things have calmed down.', 3000);
      for (const g of this.guards) if (g.upright) g.resumeWalking(this.world.roads);
      for (const d of this.securityDrivers) d.mode = 'cruise';
      this.securityDrivers = [];
    }
  }

  private updateWanted(dt: number) {
    const lvl = this.wanted.level;
    const pp = this.player.position;
    // keep guards / patrol cars topped up
    if (lvl > 0) {
      const wantGuards = Math.min(2 + lvl, 7);
      const alive = this.guards.filter((g) => g.upright && g.position.distanceTo(pp) < 200);
      if (alive.length < wantGuards && Math.random() < dt * 0.8) this.spawnNPC(35, 70, pp, true);
      const wantCars = lvl >= 2 ? Math.min(lvl - 1, 3) : 0;
      this.securityDrivers = this.securityDrivers.filter((d) => this.vehicles.includes(d.vehicle) && !d.vehicle.wrecked && d.vehicle.driver === 'ai');
      if (this.securityDrivers.length < wantCars && Math.random() < dt * 0.3) {
        this.traffic.spawnNear(pp, 70, 160, 'saloon', true).then((d) => { if (d) this.securityDrivers.push(d); });
      }
    }
    // remove far guards
    for (const g of [...this.guards]) {
      if (g.position.distanceTo(pp) > 220 || (g.state === 'down' && g.position.distanceTo(pp) > 60)) { g.dispose(); this.guards.splice(this.guards.indexOf(g), 1); }
    }
    // line of sight
    let seen = false;
    for (const g of this.guards) {
      if (!g.upright) continue;
      const d = g.position.distanceTo(pp);
      if (d < 40) {
        const o = g.position.add(new THREE.Vector3(0, 1.6, 0));
        const dir = pp.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(o);
        const hit = this.physics.raycast(o, dir.clone().normalize(), dir.length(), undefined, undefined);
        if (!hit || hit.toi > dir.length() - 1.5) seen = true;
      }
    }
    for (const d of this.securityDrivers) if (d.vehicle.position.distanceTo(pp) < 55) seen = true;
    this.wanted.update(dt, seen);

    // getting caught
    if (lvl > 0 && this.flow === 'play') {
      const p = this.player;
      const close = this.guards.some((g) => g.upright && g.position.distanceTo(pp) < (p.onFoot ? 1.6 : 3.5));
      const boxedIn = p.state === 'driving' && p.vehicle && Math.abs(p.vehicle.speed) < 1.5 &&
        (close || this.securityDrivers.some((d) => d.vehicle.position.distanceTo(pp) < 6));
      const caught = (p.onFoot && close) || boxedIn || ((p.state === 'ragdoll' || p.state === 'down') && close);
      this.bustT = caught ? this.bustT + dt : Math.max(0, this.bustT - dt * 2);
      if (this.bustT > (p.onFoot ? 1.2 : 2.5)) this.startFlow('busted');
    }
  }

  // ------------------------------------------------------------------ busted / wasted
  private startFlow(f: Flow) {
    this.closeRoomMenu(); this.toggleBook(0);
    this.flow = f; this.flowTimer = 0; this.bustT = 0;
    if (f === 'busted') this.hud.banner('CAUGHT BY SECURITY', 'You were taken to the Security Post. Fine: half your money.', '#7fb2ff');
    if (f === 'wasted') this.hud.banner('YOU FAINTED', 'You were rushed to the Medical Centre. Bill: ₦1,000.', '#ff6b6b');
    if (this.player.state === 'driving' && !this.player.riding) this.player.vehicle!.input = { throttle: 0, brake: 1, steer: 0, handbrake: true };
  }

  private updateFlow(dt: number) {
    const p = this.player;
    if (this.flow === 'scene' || this.flow === 'hall' || this.flow === 'set') return;
    if (this.flow === 'play' && p.state === 'down') this.startFlow('wasted');
    if (this.flow === 'play' && p.health <= 0 && p.state === 'foot') { p.ragdoll(new THREE.Vector3(), new THREE.Vector3(0, 20, 0)); }
    if (this.flow === 'play') return;
    this.flowTimer += dt;
    if (this.flowTimer > 3) this.hud.fade(true);
    if (this.flowTimer > 4) {
      const busted = this.flow === 'busted';
      if (busted) this.money = Math.floor(this.money / 2);
      else this.money = Math.max(0, this.money - 1000);
      const role = busted ? null : 'health';
      const b = role ? this.world.named.find((x) => x.role === role) : null;
      let at = this.world.spawn.clone();
      if (b) { const rp = this.world.roads.nearestPoint(b.center[0], b.center[1]); if (rp) at = new THREE.Vector3(rp.p[0] + 3, 0.1, rp.p[1] + 3); }
      else if (busted) { const g = this.world.roads.nearestPoint(this.world.mainGate[0], this.world.mainGate[1]); if (g) at = new THREE.Vector3(g.p[0] + 6, 0.1, g.p[1] + 6); }
      this.audio.setEngine(null);
      this.offTheRoad(); p.respawn(at, this.scene);
      this.wanted.clear();
      for (const g of this.guards) g.dispose(); this.guards = [];
      this.flow = 'play';
      this.hud.banner(null); this.hud.fade(false);
      this.env.time = (this.env.time + 4) % 24;
      this.tale.setback();
    }
  }

  private updateSapa(dt: number) {
    this.sapa = Math.max(0, this.sapa - (dt / 720) * (1 + 0.35 * this.env.air.heat * this.env.daylight)); // a hot day takes it out of you
    if (this.sapa <= 0) {
      this.player.takeDamage(dt * 0.6);
      if (!this.sapaWarned) { this.sapaWarned = true; this.hud.notify('😩 <b>You are starving.</b> Buy food at the cafeteria (press <kbd>E</kbd> there).', 6000); }
    }
  }

  /** Debug/test hook: run the simulation for `seconds` without rendering. Returns ms per fixed step. */
  advance(seconds: number) {
    const n = Math.round(seconds * 60), t0 = performance.now();
    for (let i = 0; i < n; i++) this.physics.step(1 / 60);
    for (const v of this.vehicles) v.render();
    return (performance.now() - t0) / Math.max(n, 1);
  }

  // ------------------------------------------------------------------ per-frame
  private frame(dt: number) {
    this.frames++;
    this.frameStats.push(dt * 1000);
    if (this.input.wasPressed('F3') || this.input.wasPressed('Backquote')) { this.input.consume('F3'); this.input.consume('Backquote'); this.perf.toggle(); }
    if (this.input.wasPressed('KeyM') && this.flow === 'play') { this.input.consume('KeyM'); this.toggleMap(); }
    if (this.map.open && this.input.wasPressed('Escape')) { this.input.consume('Escape'); this.toggleMap(false); }
    // no pointer lock to lose in arrow mode: Esc itself pauses and resumes
    if (this.input.arrows && this.input.wasPressed('Escape') && !this.map.open && this.flow !== 'scene') { this.input.consume('Escape'); this.pause(!this.paused); }
    if (this.map.open) {
      this.map.frame(dt, this.input, this.mapState(dt));
      this.input.endRender();
      return;
    }
    if (this.paused) { this.draw(0); this.input.endRender(); return; }
    this.updateOpening(dt);
    this.updateWheel(dt); this.updateRadio(dt);
    const simT0 = performance.now();
    this.physics.step(this.wheelOpen ? dt * 0.25 : this.dial.open ? dt * 0.35 : dt);
    this.simStats.push(performance.now() - simT0);
    if (this.bench) this.updateBench(dt);
    Vehicle.watcher.copy(this.cam.camera.position);
    const p = this.player;
    const lamps = this.env.daylight < 0.45 || this.env.murk > 0.45; // after dark, and in rain or haze
    for (const v of this.vehicles) { v.lightsOn = lamps && !!v.driver; v.render(this.physics.alpha); }
    this.tyres.update(dt, this.vehicles, this.cam.camera.position, 0.05 + 0.95 * this.env.daylight, road.wet);
    this.audio.skid(this.tyres.squeal, this.tyres.rumble);

    const veh = p.state === 'driving' && !this.boarding.moving ? p.vehicle : null; // the camera stays outside until they sit
    if (veh) {
      const at = veh.root.position, nose = new THREE.Vector3(0, 0, 1).applyQuaternion(veh.root.quaternion), train = veh.drive.train;
      this.eBusy = this.tale.ringing || (this.eBusy && this.input.isDown('KeyE')); // E answers a ringing phone, and does not also look right
      const r = veh.ride(); if (p.riding) r.eye = r.eye.clone().sub(veh.spec.seat).add(veh.spec.passengerSeats[2] ?? veh.spec.seat); // from where they sit
      this.cam.ride(dt, this.input, r, this.eBusy || p.riding);
      this.audio.setEngine(veh.spec.kind === 'keke' ? 'engine-motorcycle' : 'engine', clamp((train.rpm - train.engine.idle) / (train.engine.limit - train.engine.idle), 0, 1), train.load);
      this.audio.horn(veh.horn, veh.spec.kind === 'keke');
      // headlight
      const [left, right] = veh.lamps, on = lamps && !veh.wrecked ? (+left + +right) / 2 : 0;
      this.headlight.intensity = 60 * on;
      if (on) {
        this.headlight.position.copy(at).addScaledVector(nose, veh.spec.half[2]).add(new THREE.Vector3(0, 0.6, 0));
        if (left !== right) this.headlight.position.add(new THREE.Vector3((left ? 0.7 : -0.7) * veh.spec.half[0], 0, 0).applyQuaternion(veh.root.quaternion)); // from the one that still works
        this.headlight.target.position.copy(this.headlight.position).addScaledVector(nose, 10).add(new THREE.Vector3(0, -1.5, 0));
      }
    } else {
      this.cam.fovKick = p.onFoot ? 4 * clamp((p.speed - PACE.jog) / (PACE.sprint - PACE.jog), 0, 1) : 0; this.frameFaces(dt);
      this.cam.update(dt, this.input, this.boarding.moving ? p.humanoid.root.getWorldPosition(new THREE.Vector3()) : p.position, { moveVel: p.velocity, facing: p.humanoid.yaw, air: p.onFoot && !p.body.grounded && !p.busy, low: p.lowered, foe: p.foe?.upright ? p.foe.position : null });
      this.audio.horn(false);
      this.headlight.intensity = 0;
    }
    // AI horns
    for (const d of this.traffic.drivers) if (d.honk && d.vehicle.position.distanceTo(p.position) < 25 && Math.random() < 0.02) this.audio.play('skid', 0.05, 2.5, 'vehicles');

    if (this.convocation) { this.convocation.update(dt); this.soundscape.inside!.claps = this.convocation.claps; }
    else this.updateQueue(dt);
    this.updateSoundscape(dt);
    this.fx.update(dt);
    this.dressing?.update(dt); this.updateRoom(dt); this.updateHail(dt);
    this.env.update(this.flow === 'set' ? 0 : dt, p.position); // the clock waits for a scene
    this.r.exposure = this.env.exposure; this.pad?.feel(this.cam.shake);
    this.updateWeather(dt);
    const out = this.inRoom || this.flow === 'hall' || this.flow === 'set', ear = this.havoc.noises.ear, eye = this.r.camera, m = eye.matrixWorld.elements;
    ear.x = eye.position.x; ear.y = eye.position.y; ear.z = eye.position.z; ear.rx = m[0]; ear.rz = m[2]; ear.shut = this.soundscape.weather.roof;
    { const a = this.env.air, [tx, tz] = windTo(a), push = 0.4 + 5 * a.wind; this.havoc.update(dt, this.vehicles, eye, { sun: this.env.sun, hemi: this.env.hemi, horizon: this.env.sky.horizon, daylight: this.env.daylight }, [tx * push, tz * push], a.rain, out); }
    NPC.lead.female = this.gender === 'female'; NPC.lead.arm = p.inv.spec.gun ? 'gun' : p.inv.current === 'club' ? 'club' : 'none';
    NPC.setting.day = this.day % 7; NPC.setting.hour = this.env.time; NPC.setting.strict = this.world.isInCampus(p.position.x, p.position.z) && this.env.time > 7 && this.env.time < 17;
    updatePeople(dt, this.r.camera, this.env.daylight);
    this.world.updateLights(this.env.daylight, this.r.camera.position, dt);
    this.updateActorShadows(dt);
    this.updateHUD(dt);
    this.draw(dt);
    this.hud.updateFps(dt, this.frameStats.fps);
    this.perf.update(dt, { frame: this.frameStats, sim: this.simStats, render: this.r.counters, quality: this.quality,
      pixelRatio: this.r.renderer.getPixelRatio(), npcs: this.npcs.length, vehicles: this.vehicles.length,
      extra: `foliage  ${this.world.foliage.stats.cellsNear} near / ${this.world.foliage.stats.cellsFar} far cells` + (this.bench ? `\nbench    ${this.bench.stops[this.bench.i]?.label ?? 'done'}` : '') });
    this.input.endRender();
  }

  /** Draw the frame. From the driver's own eyes the driver's head is left out, or the picture would be from inside it. */
  private draw(dt: number) {
    const p = this.player, head = p?.state === 'driving' && this.cam.driving && !this.cam.photo && this.cam.drive.inside ? p.humanoid.map.head : undefined;
    const v = head ? p.vehicle : null; if (this.seenInside && this.seenInside !== v) this.seenInside.lookInside(false);
    this.seenInside = v ?? null; this.r.closeUp = !!v; if (v) { v.lookInside(true); v.cabin!.update(dt, v, this.env.time); }
    head?.scale.setScalar(1e-3); this.r.render(dt); head?.scale.setScalar(1);
  }
  /** the vehicle whose inside is on show */
  private seenInside: Vehicle | null = null;

  /** The air of this moment, handed to the ground, the tyres and the wind. */
  private updateWeather(dt: number) {
    const a = this.env.air;
    water.wet.value = road.wet = a.wet; water.pools.value = a.pools; water.rain.value = a.rain; water.heat.value = a.heat; water.time.value = (water.time.value + dt) % 3600;
    const inside = this.inRoom || this.flow === 'hall' || this.flow === 'set';
    this.rain.update(dt, this.r.renderer, this.r.camera, a, this.env.sky.horizon, 1 - this.env.daylight, this.world.lampsNow, inside);
    const dry = this.player.vehicle; if (dry && dry.spec.kind !== 'keke') { const [w, , l] = dry.spec.half; this.rain.shelter(dry.root, new THREE.Vector3(-w, -0.6, -l), new THREE.Vector3(w, dry.spec.roof, dry.spec.hood.z)); } else this.rain.shelter(dry?.root ?? null, new THREE.Vector3(-0.55, -0.3, -1.2), new THREE.Vector3(0.55, 1.3, 0.9));
    this.lightning.update(dt, this.r.camera, this.env, a, inside);
    this.r.heat = inside ? 0 : a.heat * this.env.daylight;
    const [bx, bz] = windTo(a); this.world.breeze.blow.value.set(bx, bz, a.wind);
    AIDriver.care = driverSpeed(a); NPC.rain = a.rain; this.player.heat = inside ? 0 : a.heat * this.env.daylight;
    // a room has a zinc roof; a car's drums more quietly, a keke's canvas less still
    const w = this.soundscape.weather, v = this.player.vehicle; w.rain = a.rain; w.wind = a.wind; w.wet = a.wet; w.roof = this.inRoom || this.flow === 'hall' ? 1 : v ? (v.spec.kind === 'keke' ? 0.35 : 0.6) : 0;
  }

  /** What the map and the radar show at this moment. */
  private mapState(dt: number): MapState {
    const p = this.player, { x, z } = p.position, { own, job } = this, at = this.stage.walking ? null : job.to, m = this.tale.mission;
    if (own.update(dt, x, z)) this.audio.uiTick(true); if (at) job.update(dt, x, z);
    const signs: MapPlace[] = [], sign = (kind: 'mission' | 'target', t: Target, about?: string) => signs.push({ kind, name: t.name ?? 'Your target', x: t.x, z: t.z, to: t, from: 0, about });
    if (at) sign('mission', at, m && `${m.title.slice(0, 1)}${m.title.slice(1).toLowerCase()}. ${m.brief}`); if (own.to) sign('target', own.to);
    const dots = this.guards.filter((g) => g.upright).map((g) => ({ x: g.position.x, z: g.position.z, color: '#4ea3ff' }));
    for (const d of this.securityDrivers) dots.push({ x: d.vehicle.position.x, z: d.vehicle.position.z, color: Date.now() % 600 < 300 ? '#ff4040' : '#4ea3ff' });
    for (const k of this.pickups) dots.push({ x: k.mesh.position.x, z: k.mesh.position.z, color: '#7ee081' });
    return { me: { x, z, yaw: p.state === 'driving' && p.vehicle ? p.vehicle.yaw : p.humanoid.yaw }, places: [...this.places, ...this.signs, ...signs], own, job: at ? job : NOWHERE, closed: this.closed, dots };
  }
  /** Your room, the next class if it is today, and whoever is waiting for you. */
  private findSigns() {
    const out: MapPlace[] = [], put = (kind: 'home' | 'class' | 'person', name: string, ref: string, about: string, letter?: string) => { const at = this.place(ref); if (at) out.push({ kind, name, x: at.spot.x, z: at.spot.z, to: at.spot, from: 0, about: about.replace('{place}', title(at.name)), letter }); };
    if (this.housed) put('home', 'Your room', 'room', '{place}. Sleep, change your clothes, save the game.');
    if (this.school.since !== null) { const { slot, day } = this.school.next(this.day, this.env.time); if (day === this.day) put('class', `${slot.code}, ${slot.hour}:00`, slot.at, '{place}'); }
    for (const w of this.waiting()) put('person', w.name, w.at, `${w.dept}. Waiting at the {place}.`, w.name[0]);
    this.signs = out;
  }

  /** The building you stand by, else the street you are on. */
  private spotAt(x: number, z: number) {
    const b = this.world.named.find((q) => Math.hypot(q.center[0] - x, q.center[1] - z) < Math.sqrt(q.area) + 25 && (pointInPolygon(x, z, q.pts) || edgeDistance(q.pts, x, z) < 10));
    return b ? title(b.name!) : this.world.roads.nameAt(x, z) ?? '';
  }

  private updateHUD(dt: number) {
    const p = this.player, pp = p.position;
    this.locT -= dt;
    if (this.locT <= 0) {
      this.locT = 0.5;
      this.findSigns();
      const area = this.area = this.world.regions.follow(this.area, pp.x, pp.z), spot = this.spotAt(pp.x, pp.z);
      if (this.inRoom && this.room) this.location = { area: this.room.label, spot: title(this.myHostel()?.name ?? 'Hostel') };
      else { this.location = { area: area.name, spot: spot && spot === this.spot && spot !== area.name ? spot : area.name === this.location.area ? this.location.spot : '' }; this.spot = spot; } // half a second on a street is only a crossing
    }
    const veh = p.state === 'driving' ? p.vehicle : null;
    // prompts
    let prompt: string | null = null;
    if (p.onFoot && this.flow === 'play') {
      const v = this.vehicles.find((x) => !x.wrecked && x.position.distanceTo(pp) - x.spec.half[2] * 0.6 < 3.2);
      if (v) prompt = v.driver === 'ai' ? `${v.spec.kind === 'keke' ? '<kbd class="own">F</kbd>' : '<kbd>F</kbd>'} Drag the driver out of the ${v.spec.label}` : `<kbd>F</kbd> Enter ${v.spec.label}`;
      else if (this.world.parked && this.world.parked.nearest(pp.x, pp.z, 3.6) >= 0) prompt = '<kbd>F</kbd> Break into the car';
      else if (!this.inRoom && this.vendors.nearby(pp.x, pp.z)) {
        const vp = this.vendors.nearby(pp.x, pp.z)!, to = this.fareTo;
        prompt = vp.post.kind === 'okada'
          ? (to ? `<kbd>E</kbd> Okada to ${to.name ?? 'your target'} (₦${okadaFare(Math.hypot(to.x - pp.x, to.z - pp.z))})` : '<kbd>E</kbd> Talk to the okada rider')
          : `<kbd>E</kbd> Buy from the ${WARES[vp.post.kind].seller.toLowerCase()}`;
      } else {
        const caf = this.world.named.find((b) => b.role === 'cafeteria' && Math.hypot(b.center[0] - pp.x, b.center[1] - pp.z) < Math.sqrt(b.area) * 0.75 + 6);
        const hd = this.inRoom ? null : this.hostelDoor();
        if (this.inRoom) prompt = this.roomMenu || this.roomBusy || this.dressing?.open ? null : this.byWardrobe() ? '<kbd>E</kbd> Open the wardrobe' : '<kbd>E</kbd> Room options';
        else if (hd) prompt = this.housed ? (this.wanted.level > 0 ? 'Lose the security first: the caretaker won\'t let you in.' : '<kbd>E</kbd> Enter your room') : '<kbd>E</kbd> Knock';
        else if (caf) prompt = '<kbd>E</kbd> Buy food (₦500)';
        else if (this.npcs.some((n) => n.upright && !n.post && n.state !== 'fight' && n.state !== 'back' && n.position.distanceTo(pp) < 2.2)) prompt = '<kbd>E</kbd> Ask for some change';
      }
    }
    if (p.onFoot && this.flow === 'play') {
      const cd = this.classDoor(), who = this.personHere(), tell = this.tale.prompt() ?? (who ? `<kbd>E</kbd> Talk to ${who.name}` : null);
      if (cd) prompt = cd.phase === 'open' ? `<kbd>E</kbd> Go in for ${cd.slot.code}` : cd.phase === 'late' ? `<kbd>E</kbd> ${cd.slot.code} has started: try the door` : `<kbd>E</kbd> Wait for ${cd.slot.code} (${cd.slot.hour}:00)`;
      if (tell) prompt = tell;
      if (this.tale.ringing || this.tale.talking || this.roomMenu || this.passing) prompt = null;
    }
    if (p.onFoot && this.flow === 'play' && !this.inRoom && !this.roomMenu && !this.tale.talking && !this.tale.ringing && this.wanted.level === 0 && !p.aiming) { const g = this.greetings.near(); if (g) prompt = `<kbd>G</kbd> ${WAY_LABEL[g.way]}${prompt ? ` &nbsp; ${prompt}` : ''}`; }
    if (this.flow === 'play' && !this.roomMenu && !this.tale.talking && !this.tale.ringing && !this.passing) { const r = this.rides.prompt(this.input.arrows); if (r && (this.rides.on || this.rides.near()?.here || !prompt || prompt.includes('Ask for some change'))) prompt = r; }
    if (veh && veh.upsideDownTime > 1.5 && !p.riding) prompt = '<kbd>R</kbd> Flip vehicle';
    if (p.aiming) prompt = this.stealTarget ? `<kbd>E</kbd> Steal the ${this.stealTarget.spec.label}` : null;
    else if (!prompt && p.onFoot && this.flow === 'play' && !this.tale.talking && !this.roomMenu && this.vehicles.some((v) => v.driver === 'ai' && v.position.distanceTo(pp) < 12 && Math.abs(v.speed) < 9))
      prompt = 'Hold <kbd>RMB</kbd> or <kbd>R</kbd> to aim, then press <kbd>E</kbd> to steal.';
    if (prompt && this.input.arrows) prompt = prompt.replaceAll('<kbd>E</kbd>', '<kbd>Enter</kbd>').replaceAll('<kbd>F</kbd>', '<kbd>Enter</kbd>')
      .replace('Hold <kbd>RMB</kbd> or <kbd>R</kbd> to aim, then press <kbd>Enter</kbd> to steal.', 'Hold <kbd>Del</kbd> to aim, then press <kbd>Enter</kbd> to steal.');
    this.hud.prompt(prompt);

    if (this.flow === 'play') this.radar.draw(dt, this.mapState(dt), this.cam.yaw, veh ? Math.abs(veh.speed) : p.speed);

    this.hud.update({
      money: this.money, stars: this.wanted.level, flashing: this.wanted.evading, time: this.env.hourString, date: shortDate(this.day), sky: { ...describe(this.env.air, this.env.isNight), temp: this.env.air.temp },
      location: this.location, health: clamp(p.health, 0, 100), sapa: this.sapa, stamina: p.stamina, locked: this.input.locked || this.input.arrows,
      weapon: p.onFoot ? { id: p.inv.current, name: p.inv.spec.name, mag: p.pistol.mag, reserve: p.pistol.reserve, aiming: p.aiming, reloading: p.pistol.reloading,
        show: p.aiming || this.weaponShowT > 0 || this.wheelOpen } : undefined,
      reticle: p.takesAim && this.flow === 'play' && !this.roomMenu && !this.wheelOpen
        ? { gun: p.aiming, onPerson: (this.frames & 3) === 0 ? (this.aimOnPerson = this.personUnderDot()) : this.aimOnPerson, kick: this.shotKick } : undefined,
      vehicle: veh && { id: veh.id, name: veh.spec.name, type: veh.spec.type },
    });
  }
}

