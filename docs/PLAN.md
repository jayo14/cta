# CTA — Campus Theft Auto: Build Plan (draft for review)

> A gritty, browser-native 3D open-world game. You start as a broke 100-level Jambite and hustle — on foot and by keke — through sapa, clearance bureaucracy and strict lecturers, all the way to a signed-out graduate. Shared, multiplayer campus.

---

## 0. Expectations up front

**"Close to GTA V" — what's realistic in a browser.** GTA V took ~1,000 people about five years. A browser game won't match its visual fidelity, but it can match the **feel**: a third-person open world, cars you can take, a wanted system, a living crowd, missions, a phone, radio and day/night. Visually we aim for **stylised realism**: PBR materials, physically based lighting, real shadows, ambient occlusion, bloom, colour grading and fog. Where it looks realistic, that comes from lighting and post-processing more than from polygon counts.

**Art is the biggest limit, not code.** I can write every system and build the campus geometry procedurally. I can't produce photoreal hand-sculpted characters or buildings. The plan uses free CC0 assets (Quaternius, Kenney, Poly Haven textures/HDRIs) and procedural geometry, so better models can be dropped in later without code changes.

**Name/IP note.** "Campus Theft Auto" is a parody of a trademarked title. Everything we build will be original (no GTA logos, fonts, UI, music or map), but if you ever monetise it, a lawyer should look at the name.

---

## 1. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language / build | **TypeScript + Vite** | Fast dev loop, typed codebase that scales |
| Rendering | **Three.js** (WebGL2 now, WebGPU renderer when stable on target devices) | Most mature web 3D engine, huge ecosystem |
| Physics | **Rapier 3D (WASM)** | Fast, deterministic; built-in character controller and raycast vehicles |
| Post-processing | `postprocessing` lib: SSAO/N8AO, bloom, SMAA, ACES/AgX tone mapping, LUT grading | This is most of the "realism" |
| Navigation | **recast-navigation-js** (navmesh + crowd) | NPC pathfinding and crowds |
| Audio | Web Audio + Three positional audio | Engine sounds, crowd ambience, radio |
| UI / HUD | Plain DOM + CSS overlay (Preact if it grows) | Cheap, accessible, easy to style |
| State | Lightweight ECS (bitecs or hand-rolled) | Thousands of entities without GC churn |
| Saves | IndexedDB (local), server profile later | Offline-first |
| Multiplayer | **Colyseus** (Node, authoritative rooms) | Rooms, state sync, matchmaking built in |
| Assets | glTF/GLB + Draco meshes + KTX2/Basis textures | Small downloads, GPU-compressed |
| Hosting | Static client on Vercel/GitHub Pages; game server on Fly.io/Render | Cheap; WebSocket-friendly |
| Tests / CI | Vitest (logic), Playwright smoke test (boots, renders, no console errors), GitHub Actions | Catch regressions early |

---

## 2. The world: "Federal University of [Fictional Name]"

A fictional Nigerian campus of about 1.5 × 1.5 km, inspired by real campuses but not copied from any one:

- **Main Gate**: security post, keke park, and hawkers outside
- **The Quad**: central open space, the multiplayer hub
- **Senate Building**: the final boss of bureaucracy (clearance, signatures)
- **Faculties**: Engineering, Sciences, Arts, Social Sciences, Law, each with lecture theatres
- **Hostels**: male/female halls, off-campus "lodges" (your safehouse and save point)
- **Library**, **Sports complex**, **Chapel/Mosque**, **Health centre**
- **Buka / cafeteria row**, **Photocopy & typing shops**, **POS stands**, **"Shoprite" stand-in**
- **Staff quarters**: lecturers' houses (high-risk area)
- **Ring road and back roads**: keke routes, speed bumps, potholes, a flooded dip in the rainy season

The layout is **procedurally assisted**: a hand-authored road graph and zone map (JSON) feed generators that place buildings, fences, trees, streetlights, gutters and props. That keeps it editable and lets us grow the map.

---

## 3. Core gameplay systems

### 3.1 Player
- Third-person controller: walk, jog, sprint (stamina), jump, crouch, vault low walls
- Over-the-shoulder camera with collision, look-ahead while driving
- Rigged humanoid with blended animations: idle, walk, run, jump, sit, enter/exit vehicle, phone, punch
- Customisation later: outfits (agbada, department T-shirt, "corper" khaki at graduation)

### 3.2 Vehicles
- **Keke Napep (tricycle)** is the hero vehicle: raycast-vehicle physics tuned for top-heavy three-wheel handling (it can tip over on sharp turns)
- Later: okada (motorbike), danfo bus, lecturer's Camry, security patrol van
- Enter, exit and "commandeer" (the theft part): drag-out animation, the driver chases or reports you
- Damage states, fuel, horn, headlights, radio

### 3.3 Sapa (survival economy)
- **Sapa meter**: money, hunger and energy. Hunger drains; eat at the buka; noodles are cheap but weaker
- Income: hustles, side jobs and allowance day (random "alert" from home)
- Expenses: food, keke fare, handouts, data, printing, departmental dues

### 3.4 Hustles (mission framework)
A data-driven mission system (objectives, triggers, timers, rewards) with repeatable side hustles:
- Keke driving shifts (taxi missions, GTA-taxi style)
- Food/package delivery against the clock
- Typing and printing assignments
- POS agent (cash runs; risk of being robbed)
- Selling data and recharge cards in the quad
- Story missions per level (see progression)

### 3.5 Heat (wanted system)
- 1–5 stars renamed as **"Wahala" levels**
- Triggers: taking kekes, fighting, trespassing in staff quarters, exam malpractice
- Responders scale up: hall porter → campus security on foot → security van → "Mopol" checkpoint at the gate
- Lose heat by breaking line of sight, hiding in hostels or changing clothes
- Getting caught: fine, confiscated phone, or a disciplinary-panel letter (a progression setback, not death)

### 3.6 Academic and bureaucracy layer (what makes CTA unique)
- **Timetable**: lectures happen at real in-game times; attendance affects grades
- **Strict lecturers**: NPCs with personalities. Lateness locks the door; some demand the handout; some patrol for noise
- **Exams**: timed minigames (quiz or timing based); CGPA tracked
- **Clearance**: collect stamps and signatures from offices with queues, opening hours, "come back tomorrow" and missing documents. A quest chain gates each level
- **Strikes (ASUU)**: random world events that freeze academics and open up hustle opportunities

### 3.7 Progression: 100L → graduate
| Level | Theme | Unlocks |
|---|---|---|
| 100L "Jambite" | Orientation, getting lost, first sapa | Quad, hostels, buka; on foot only |
| 200L | Learn to drive keke, first real hustle | Keke, delivery jobs |
| 300L | Department politics, SUG elections | More of the map, okada |
| 400L | SIWES / industrial training off campus | Town area beyond the gate |
| 500L / Final | Project supervisor, clearance boss fight | Senate, signing out, graduation cutscene |

### 3.8 Living campus
- **Day/night cycle** (about 24 real minutes per in-game day), with campus rhythm: morning rush, lectures, evening buka crowds, night owls
- **Weather**: harmattan haze (dry season), heavy rain with puddles and slowed traffic (rainy season)
- **Crowds**: pedestrian NPCs on a navmesh with schedules (class → buka → hostel); LOD'd and instanced
- **Traffic**: keke and car AI following the road graph with lanes, stops and speed bumps
- **Phone UI**: map, bank app (balance, alerts), contacts (missions), "Campus Gist" social feed (dynamic news about what you did)
- **Radio**: original stations; placeholder royalty-free Afrobeats-style loops plus talk-radio skits

### 3.9 Multiplayer
- Shared campus rooms (start with 16–32 players per instance)
- Server-authoritative positions, vehicles, money and heat; client-side prediction and interpolation
- Co-op hustles, keke ride-sharing (a player drives, others pay fare), proximity text chat, emotes
- Anti-cheat basics: server validates movement speed, money and transactions

---

## 4. Realism and graphics pipeline

1. **Lighting**: sun and moon directional light with cascaded shadow maps; HDRI sky blended with a physical sky model; image-based lighting from a PMREM environment
2. **Materials**: PBR (albedo, normal, roughness, AO) from Poly Haven: laterite soil, cracked asphalt, painted plaster, rusted roofing sheets
3. **Post**: N8AO (ambient occlusion), bloom, SMAA, AgX tone mapping, colour LUTs per time of day, light distance fog, harmattan haze
4. **Detail**: instanced grass and trees with wind shader, decals (stains, potholes, posters), puddles with screen-space reflections in rain
5. **Performance**: chunked world streaming, LOD meshes, frustum and occlusion culling, instancing, KTX2 textures, and a **Low/Med/High/Ultra quality preset**
6. **Budgets**: 60 fps on a mid-range laptop at Medium; 30 fps on a recent phone at Low; initial download under 25 MB, the rest streamed

---

## 5. Code architecture

```
cta/
├─ apps/
│  ├─ client/            # Vite + Three.js game
│  │  ├─ src/
│  │  │  ├─ core/        # loop, time, events, ECS, input, asset loader, settings
│  │  │  ├─ render/      # renderer, post-fx, sky, lighting, weather, LOD
│  │  │  ├─ physics/     # Rapier world, character controller, vehicles
│  │  │  ├─ world/       # campus generator, zones, road graph, streaming
│  │  │  ├─ actors/      # player, NPC, lecturer, security, traffic
│  │  │  ├─ ai/          # navmesh, schedules, behaviour trees
│  │  │  ├─ gameplay/    # sapa, heat, missions, academics, clearance, progression
│  │  │  ├─ ui/          # HUD, minimap, phone, menus
│  │  │  ├─ audio/
│  │  │  └─ net/         # Colyseus client, prediction, interpolation
│  │  └─ public/assets/
│  └─ server/            # Colyseus authoritative server
├─ packages/
│  └─ shared/            # types, constants, mission/item data, net schemas
├─ tools/                # asset compression scripts, map editor helpers
└─ docs/
```
A pnpm monorepo, so client and server share the same types and game data.

---

## 6. Milestones (each one ends in something you can play in the browser)

| # | Milestone | Playable result |
|---|---|---|
| **M0** | Foundation | Repo, monorepo, Vite + Three + Rapier boot, game loop, input, debug panel, CI, auto-deploy preview |
| **M1** | Campus greybox and lighting | Walk around a lit, shadowed campus with roads, buildings, trees, sky, day/night and post-FX |
| **M2** | Player | Animated third-person character, sprint and jump, proper camera, collisions |
| **M3** | Keke | Drive a keke with good physics, enter and exit, horn and radio stub, commandeer parked kekes |
| **M4** | Living campus | Pedestrian crowds with schedules, keke traffic AI, minimap |
| **M5** | Core loop | Sapa meter, money, buka, 3 repeatable hustles, Wahala/heat with security chases, saves |
| **M6** | Academics and story | Timetable, lecturers, an exam minigame, clearance quest chain, 100L–200L story missions |
| **M7** | Phone, UI, audio polish | Phone apps, Campus Gist feed, radio, spatial audio, menus, settings, quality presets |
| **M8** | Multiplayer | Colyseus server, shared quad, see and ride with other players, co-op hustle |
| **M9** | Content and polish | 300L–graduation, weather, more vehicles, mobile touch controls, performance pass |

**Vertical-slice target (M0–M5):** a good-looking campus at golden hour. You spawn broke, walk to the keke park, take a keke, run a delivery hustle, buy food, cause wahala, and escape security. That slice proves the game is fun before we widen it.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Art quality caps realism | CC0 assets now; a clean glTF pipeline so commissioned assets drop in |
| Browser performance on low-end phones | Quality presets, streaming, instancing; desktop first, mobile second |
| Multiplayer complexity | Single-player first with net-friendly architecture; MP at M8 |
| Scope creep (open worlds are huge) | Vertical slice first; each milestone is shippable |
| Name/IP | Original content only; review the name before any commercial launch |

---

## 8. Questions for you

1. **Art direction**: stylised realism (recommended, achievable) or pushing toward photoreal (needs bought or commissioned assets)?
2. **Assets**: do you have, or plan to buy, any 3D models (characters, keke, buildings)? Or should I go fully CC0 plus procedural?
3. **Campus**: fully fictional, or loosely inspired by a specific school (UNILAG, UI, OAU, UNN…)?
4. **Platform priority**: desktop browser first (recommended), or mobile from day one?
5. **Multiplayer timing**: fine to land it at M8 after the single-player slice, or do you need it earlier?
6. **Tone**: how far does "theft" go? I'd keep it comedic and satirical (commandeering kekes, scams, chases), with no gore.
7. **Hosting**: OK with Vercel (client) plus Fly.io or Render (server), or something else?

Once you sign off (or change any of this), I'll start with **M0 → M1** and push each milestone to the branch.
