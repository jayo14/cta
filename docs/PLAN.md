# CTA — Campus Theft Auto: Build Plan

> A gritty, browser-native 3D open-world game. You start as a 100-level fresher with very little money and make your way — on foot and by keke — through clearance bureaucracy and strict lecturers, all the way to a signed-out graduate. Shared, multiplayer campus.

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

## 2. The world: LASUSTECH, Ikorodu (real map)

The campus is the real **Lagos State University of Science and Technology** (formerly LASPOTECH), Ikorodu, built from **OpenStreetMap** data (© OpenStreetMap contributors, ODbL):

- `tools/fetch-osm.mjs` pulls a 2.9 × 2.4 km box around the campus (roads, 3,700 building footprints, pitches, parking, the campus boundary). A GitHub Action runs it, because Overpass is not reachable from every machine, and commits `apps/client/public/data/campus-osm.json`.
- At load, `OSMWorld` turns that into geometry:
  - Extruded buildings with procedural Nigerian facades (louvres, burglar-proof bars, rain streaks) and zinc hip roofs or flat roofs with parapets.
  - Asphalt and laterite road ribbons that also feed the traffic road graph.
  - The campus perimeter wall and the main gate arch.
  - Palms, trees and street lamps.
- OSM has footprints but few names. `apps/client/public/data/campus-places.json` maps building ids to names and roles (Senate, Library, faculties, SUB/cafeteria, Health Centre, hostels…). **These are best guesses: correct them from real knowledge of the campus.**
- Outside the wall is real Ikorodu: the surrounding streets and houses come from the same data.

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

### 3.3 Money and food
- **Food meter**: money, hunger and energy. Hunger drains; eat at the buka; noodles are cheap but weaker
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
- 1–5 stars: the **alert level**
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
| 100L fresher | Orientation, getting lost, first empty pocket | Quad, hostels, buka; on foot only |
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
| **M5** | Core loop | Food meter, money, buka, 3 repeatable jobs, alert level with security chases, saves |
| **M6** | Academics and story | Timetable, lecturers, an exam minigame, clearance quest chain, 100L–200L story missions |
| **M7** | Phone, UI, audio polish | Phone apps, Campus Gist feed, radio, spatial audio, menus, settings, quality presets |
| **M8** | Multiplayer | Colyseus server, shared quad, see and ride with other players, co-op hustle |
| **M9** | Content and polish | 300L–graduation, weather, more vehicles, mobile touch controls, performance pass |

**Vertical-slice target (M0–M5):** a good-looking campus at golden hour. You spawn broke, walk to the keke park, take a keke, run a delivery hustle, buy food, cause trouble, and escape security. That slice proves the game is fun before we widen it.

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

## 8. Decisions (signed off)

1. **Art**: stylised realism, everything free (CC0 + procedural), achievable in a browser.
2. **Assets**: the owner supplies male/female protagonist models. Everything else is CC0: Quaternius characters and nature, Kenney props and sounds, and the Universal Animation Library. Vehicles (keke, saloon, danfo) are procedural.
3. **Campus**: the real LASUSTECH, from OpenStreetMap (see §2).
4. **Platform**: desktop first.
5. **Multiplayer**: at M8.
6. **Tone**: comedic and satirical, but with GTA-style physics and core player actions.
7. **Hosting**: Vercel (client) plus Fly.io or Render (server, M8).

## 9. Status

**Vertical slice built** (M0 to most of M5). It is playable in the browser:

| Area | What works |
|---|---|
| World | Real LASUSTECH and Ikorodu from OSM. Main gate with arch, crest, railings and banners. Sidewalks, painted kerbs and lane markings. Shade trees, lit windows, street lamps that switch on at dusk. Golden-hour lighting, night sky and wet night roads, physical sky, shadows and post-FX (ACES, bloom, AO with automatic fallback). |
| Hostel room | Enter your own hostel (E at its wall). Furnished room with bunks, louvre window, fan, wardrobe and two chatty roommates. Menu: Sleep (skip to morning, heal, save), Change Clothes (7 outfits), Use Wardrobe (hide money from busts and faints; daily spare ammo), Leave Room. |
| Player | Third-person controller with walk, jog, sprint (stamina), jump and punch combos. Retargeted animation clips with upper/lower-body layering. Ragdoll on hits and bail-outs, then getting back up. |
| Weapons | Fist, club and Glock. Switch with 1/2/3 or hold Tab for a slow-motion weapon wheel. Over-the-shoulder aim, hip fire, reload, muzzle flash and tracers. Gunpoint carjacking. Centre dot that becomes a crosshair when aiming a gun and turns red over a person. |
| Vehicles | Rapier raycast-vehicle physics for keke (3 wheels), saloon and danfo. Grip-limited steering, handbrake slides, drag, anti-roll, air control, crash damage, flip upright, headlights, engine audio and horn. |
| Interactions | Enter and exit vehicles. Drag drivers out (carjack). Run people over (ragdoll). Punch, knock out and loot cash. Beg for money. Buy food at the SUB. |
| Living campus | Pedestrians on sidewalks who walk, idle, flee, fight back and call security. AI traffic that keeps lanes, slows for corners, honks and reverses when stuck. |
| Alert level | 5-level heat from witnessed crimes. Security guards on foot and in patrol cars, line-of-sight evasion, busted and fainted flows with fines and respawn. |
| Survival | Food meter (hunger) drains and then hurts. |
| HUD and story | GTA-style HUD: money, alert stars, minimap with GPS route, full map with waypoints, phone calls, subtitles, mission cards. First story mission: "Campus Life". Autosave and save slot. |

**Next:** okadas (motorbikes), more hustle missions, then M6 (academics and clearance story). Photoreal characters need the protagonist GLBs (see `apps/client/public/assets/characters/protagonist/README.md`).

Run it: `pnpm install && pnpm dev`, then open http://localhost:5173.
