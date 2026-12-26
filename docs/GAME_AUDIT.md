# CTA — Game Audit

*Audit date: 23 Dec 2026, branch `claude/laughing-cray-c2ea1d`. Every number here was measured on this repository; where a number came from a headless software renderer it is labelled as such.*

## 1. What the game is today

CTA ("Campus Theft Auto") is a browser-based third-person open-world game set on the Ikorodu campus of Lagos State University of Science and Technology (LASUSTECH). The player chooses a male or a female student, leaves the hostel, and roams a campus and town laid out from OpenStreetMap data. They can walk, sprint, fight, drive kekes, okadas and danfos, carjack, and use a pistol. There are missions, a wanted level, money, hunger, energy ("sapa"), a day–night cycle and a save system.

| Area | State | Evidence |
|---|---|---|
| Stack | Vite 8, TypeScript (strict), three.js r187, Rapier 3D (WASM), `postprocessing` + N8AO, vitest | `apps/client/package.json` |
| Code size | ~7,000 lines of TS in 45 files | `wc -l` |
| Largest modules | `core/Game.ts` 1,172 lines · `world/OSMWorld.ts` 709 · `world/HostelRoom.ts` 406 · `ui/HUD.ts` 335 · `actors/Player.ts` 313 | |
| Tests | 41 unit tests (road graph, missions, pistol, inventory, hostel, frame stats), all passing | `npx vitest run` |
| Type check | clean | `npx tsc --noEmit` |
| Build | production build succeeds; one JS chunk | `npx vite build` |
| Shipped assets | 18 MB in `public/assets` | see `ASSET_MANIFEST.md` |

## 2. System-by-system findings

### World and map (`world/`)
- **Strong:** the road network, building footprints, campus boundary, sports pitches and landuse all come from real OSM data (`public/data/campus-osm.json`, fetched by `tools/fetch-osm.mjs` / the `fetch-osm.yml` workflow). The footprints and the road layout really are the campus's.
- **Weak, and the biggest authenticity gap:**
  - The OSM data names only **2 of the 230 campus buildings** ("School of Technology" and "Petroleum Technology Development Fund"), and no building on campus has `building:levels`. Every other label in `public/data/campus-places.json` (Senate, Library, the hostels, the colleges and so on) is **a placeholder guess** made from footprint size. Several are certainly wrong. Correcting them needs someone who knows the campus; see `WORLD_DESIGN.md` §4.
  - The architecture is generic. Campus buildings get one of two procedural wall textures ("cream" or "white") on extruded boxes with flat roofs. The real campus, as the reference photos show, is dominated by **red face-brick blocks under long-span khaki/beige metal roofs with clerestories**, cream blocks with brown roofs, and white blocks with blue roofs. None of those exist yet.
  - The main gate was built from imagination: an arch, a crest and railings. The real gate is a light-blue and white gatehouse with a fascia sign, a tall white tower with a blue mast, a blue kiosk with a pyramid roof, a roundabout with a statue and flags, and a blue-and-white perimeter wall.
  - There is no landmark-level detail: no Library Complex with its louvres and clock tower, no statues, and no interlocking paving.
- Buildings are merged per style and per 500 m tile into large meshes. That keeps draw calls low but means no per-building LOD and no culling finer than a tile.
- Colliders: a single static Rapier trimesh covers every wall and roof, which is exact and cheap.

### Rendering (`render/`)
- ACES tone mapping, bloom, SMAA, a colour grade, vignette, N8AO ambient occlusion on Medium/High, PCF shadows with a 1k/2k/4k map per tier, and a sky and sun cycle (`Environment.ts`).
- There is a fallback that disables AO if the AO pass outputs black.
- There was **no performance instrumentation** before this audit. Added now: `ui/PerfOverlay.ts` (F3 or `` ` ``, or `?dev`) and a `?bench` route.
- `renderer.info` was being reset by every composer pass, so draw-call counts from it were meaningless (it read "1 call, 1 triangle"). It is now summed per frame.
- Materials are mostly procedural canvas textures with no normal or roughness maps. Surfaces look flat at close range.

### Characters and animation (`actors/`, `anim/`)
- Quaternius CC0 characters, with animations retargeted at load time from one universal animation library (`Retarget.ts`). There is upper/lower body layering for aiming and punching, and Rapier ragdolls on knock-down.
- The protagonists are **not the user's own models yet**. `public/assets/characters/protagonist/` holds only a README, and both protagonists reuse Quaternius bodies with tints. The two leads have no distinct identities (face, outfit, silhouette).
- The NPCs are wanderers with simple reactions (flee, fight, call guards). They have no daily routines or schedules.

### Vehicles (`vehicles/`)
- Raycast-suspension vehicles (keke, okada, danfo, saloon, trucks) on Rapier, and AI traffic that follows the road graph (`Traffic.ts`).
- The keke, danfo and saloon are procedural box meshes; the okada and trucks are Kenney or Quaternius models.

### Gameplay (`gameplay/`)
- Missions, wanted level, an inventory (fist, club, Glock), pistol ballistics, save and load, and the hostel room (sleep, wardrobe, stash). These are logic-only modules with unit tests, which is good.

### UI (`ui/`)
- GTA-style HUD, minimap, full map, phone, interaction menu, subtitles and weapon wheel.
- The **settings screen is minimal**: only the quality dropdown at start. There is no in-game settings menu, no volume sliders and no key rebinding.

### Audio (`core/Audio.ts`)
- 8 Kenney CC0 clips through Web Audio with one-shot `play(name, vol, rate)`.
- There is **no mixer**: no master, music, effects or ambient buses and no volume settings. There is no music, no spatial audio and no campus soundscape (generators, okada horns, preaching, market noise).

### Architecture (`core/Game.ts`)
- `Game.ts` has grown into a 1,172-line god object. It owns the game flow, the HUD wiring, interactions, the hostel room, weapons, missions, saving, spawning and the benchmark. It works, but every feature now touches it. Splitting it is recommended in `TECHNICAL_ARCHITECTURE.md` (incrementally, not as a rewrite).

## 3. Measured performance (baseline)

The measurements came from headless Chromium using **SwiftShader, a CPU software rasteriser**. They are useful for counting draw calls and triangles and for relative comparisons, but **not** for real FPS. Real-GPU FPS must be measured on target hardware with `?bench`.

Baseline from the first session at the main-gate spawn, before the counter fix:

| Tier | Load to playable | Scene meshes | Instanced meshes | Geometries | Textures | NPCs | Sim step for 1 s of game time |
|---|---|---|---|---|---|---|---|
| Low | 7.4 s | 1,144 | 26 | 523 | 224 | 14 | 2.0 ms |
| High | 4.6 s | 1,241 | 26 | 18* | 37* | 21 | 3.6 ms |

\* The High run sampled `renderer.info.memory` before textures had uploaded, so treat it as unreliable. The draw-call and triangle figures per stop are in §3.1, captured with the fixed counters.

### 3.1 Draw calls and triangles per view (SwiftShader, 1280×720)

Each cell is the worst of four views, one per compass direction, with the camera 14 m from the spot at eye height. Counters are summed across every composer pass (shadow map included).

| Step | Low: gate | Low: library | High: gate | High: library |
|---|---|---|---|---|
| Baseline (first counter-fixed run) | 1,420 draws / ~8.0M tris | — | — | — |
| + chunked foliage LOD, far-proxy bake | 958 / 0.71M | — | 1,339 / 1.0M | — |
| + new gate and library (unbatched) | 1,199 / 0.84M | 598 / 0.79M | 1,709 / 1.18M | 762 / 0.97M |
| + gate and library batched | 982 / 0.81M | 470 / 0.80M | — | — |
| + distant building tiles as one mesh each | 736 / 0.79M | 398 / 0.80M | 1,436 / 1.19M | 514 / 0.99M |
| + Open Buildings infill (+2,743 footprints) | 751 / 0.83M | 400 / 0.82M | — | — |
| + NPC parts merged (1 skinned mesh each) | 642 / 0.85M | 345 / 0.80M | — | — |
| + vehicle paint and wheels folded | **543 / 0.86M** | **394 / 0.86M** | **936 / 1.16M** | **502 / 0.97M** |

Budgets (`TECHNICAL_ARCHITECTURE.md`): Low ≤500 draws and ≤1.5M tris; High ≤1500 and ≤6M. Triangles are within budget on every tier. Draws are within budget everywhere except one view: Low, looking out from the gate, at **543 vs 500** (9% over). The rest of that view is the parked keke rank and the near buildings. Next steps: instance the parked kekes, and a distance LOD for vehicles.

Notes:
- Medium and High used to start with black frames, after which the renderer's output check switched ambient occlusion off. This was put down to software rendering; it was a bug in our chain. N8AO's pass for this library darkens a picture that is already drawn, and nothing drew it. Fixed in December 2026: both tiers now render with ambient occlusion and bloom, in software too. Pictures and figures taken before that show the game without either.
- The `?bench` route stands at four campus spots, turns the camera 360° at each and writes `window.benchResult`. Real-GPU FPS still has to be measured on the target hardware.

## 4. Biggest weaknesses, ranked

1. **The campus does not yet look like LASUSTECH.** The layout is real but the architecture, the gate, the landmarks and the materials are generic. This is the non-negotiable that is furthest from being met.
2. **Building identities are guesses.** Only 2 names are verified. A student would notice wrong labels immediately.
3. **There are no performance budgets or instrumentation** (now partly fixed). Nothing stops regressions.
4. **Protagonists have no identity.** They use stock CC0 bodies, and the user's own GLBs have not been delivered or integrated.
5. **Audio is thin.** There is no mixer, music or ambience, and there are no settings.
6. **Materials are flat.** There are no PBR texture sets, and close-up surfaces read as untextured.
7. **`Game.ts` is a god object**, which raises the cost of every new feature.
8. **There is no LOD or streaming.** The whole 4.5 × 3.9 km map loads at once. That is acceptable today (load time under 8 s) but will not survive richer buildings.

## 5. What is good and should be kept

- Real OSM geography with a reproducible fetch pipeline.
- Rapier physics with collision groups, a fixed 60 Hz step, ragdolls and a raycast vehicle model. It is stable and tested.
- Animation retargeting, which lets any CC0 humanoid use one shared animation set.
- Logic modules (missions, inventory, pistol, hostel, save) that are separated and unit-tested.
- The headless test harness (`window.game`, `game.advance(sec)`, `?autostart`), which makes visual QA scriptable.
