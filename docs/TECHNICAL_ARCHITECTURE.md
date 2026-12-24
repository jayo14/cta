# CTA — Technical Architecture

## 1. Current shape

```
apps/client/src
├── main.ts                 boot, front end, quality choice, ?autostart / ?bench / ?dev
├── core/      Game (loop + orchestration), Opening (scene and film player), Input, Audio, Assets
├── physics/   Rapier wrapper: fixed 60 Hz step, collision groups, raycasts
├── render/    Renderer (composer, AO, post FX), Environment (sky, sun, fog, day/night), FollowCamera, ShotFX
├── world/     OSMWorld (roads, footprints, landuse, lamps, vegetation), CampusGate, HostelRoom, StreetDressing, Trees, RoadGraph, Textures, GeoBuf
├── actors/    Humanoid (skinned + anim layers), Player, NPC, CharacterBody (Rapier KCC), Ragdoll
├── anim/      AnimLibrary, Retarget (runtime humanoid retarget)
├── vehicles/  Vehicle (raycast suspension), Traffic (AI drivers on road graph), VehicleModels
├── gameplay/  Openings (scene data), Story (mission engine), Act1 (mission data), Academics, Exam, Wanted, Inventory, Pistol, Hostel, Save, WeaponMeshes  ← pure logic, unit-tested
└── ui/        Front (loading, title, choice of lead), titleArt, HUD (DOM overlay), School (handbook, class, exam, results), PerfOverlay
```

**Frame order** (`Game.frame`):

1. Read input.
2. Step physics (fixed 60 Hz, accumulator).
3. Update player, NPCs, traffic and vehicles.
4. Run gameplay (missions, wanted level).
5. Update the camera.
6. Update FX and the environment.
7. Update the HUD.
8. Run the composer (AO → bloom/tone/grade → SMAA).
9. Update the performance overlay.

## 2. Decisions to keep

- **three.js + WebGL2.** WebGPU support in three is maturing, but WebGL2 still has the widest reach on modest hardware. Revisit when WebGPU ships everywhere.
- **Rapier.** It is deterministic, fast and already has a kinematic character controller, raycast vehicles and ragdolls. A fixed step keeps multiplayer (M8) possible.
- **Procedural geometry plus vendored CC0 assets**, with assets addressable by path so that better GLBs drop in without code changes.
- **Logic separated from presentation** in `gameplay/` (it is testable headlessly).

## 3. Recommended changes (incremental, no rewrites)

| # | Change | Why | Cost | Risk |
|---|---|---|---|---|
| A1 | Split `Game.ts` into systems: `HostelSystem`, `WeaponSystem`, `InteractionSystem`, `SpawnSystem`, `BenchmarkSystem`, each with `update(dt)` and a shared `GameContext` | 1,170 lines; every feature edits it | Medium; mechanical moves | Low with headless smoke tests |
| A2 | **`BuildingKit`**: a style-driven building generator (walls, slab bands, window strips, long-span and clerestory roofs) replacing the inline code in `OSMWorld.buildBuildings` | Required for an authentic campus; isolates architecture from map parsing | Medium | Low |
| A3 | **LOD tiers**: (a) trees as InstancedMesh with LOD0 within 120 m, a cross-quad impostor at 120–400 m, culled beyond; (b) buildings with detailed facades within 300 m and boxes beyond | Benchmark: **~8M triangles per frame** on Low | Medium | Low |
| A4 | **Graphics profiles** as data (`render/Profiles.ts`): pixel ratio, shadow map size and distance, AO on/off, bloom, draw distance, vegetation density, NPC and traffic caps | Today quality settings are scattered `quality === 'high' ? …` ternaries | Small | Low |
| A5 | **Audio mixer**: master, music, effects, ambient, voice buses (GainNodes); settings persisted; positional emitters | Required by the directive; there are no volume controls today | Small | Low |
| A6 | **Settings menu** (in-game, Esc): graphics profile, render scale, volumes, mouse sensitivity, invert Y, FOV | No in-game settings exist | Small | Low |
| A7 | **Material library** (`world/Materials.ts`): named PBR slots (`brick_red`, `pavers`, `metal_sheet`…) that load KTX2 sets when present and fall back to procedural canvas textures | Lets downloaded CC0 PBR sets replace placeholders without code changes | Small | Low |
| A8 | **Tile streaming** (500 m tiles; load/unload building and prop batches by distance) | Only needed if the map grows or LOD0 buildings get heavy | Large | Medium — **ask before starting** |
| A9 | KTX2 texture compression + Draco/meshopt for GLBs in a build step (`gltf-transform`) | Download size and GPU memory | Small | Low |

### Decisions that need the owner's go-ahead (expensive to reverse)

- **Moving to WebGPU** (three's `WebGPURenderer` and TSL): it would require rewriting every custom shader and post-processing step. Recommendation: **not now**.
- **ECS migration** (bitecs): it would touch every actor. Recommendation: **not now**. The current entity counts (fewer than 100 dynamic actors) do not need it.
- **Streaming (A8)**: recommended only after LOD (A3) has been measured.

## 4. Performance budgets (targets for a "modest" machine: integrated GPU, e.g. Intel Iris Xe or Radeon Vega 8, at 1080p)

| Metric | Low | Medium | High |
|---|---|---|---|
| Target FPS | 30 | 45–60 | 60 |
| Draw calls per frame (all passes) | ≤ 500 | ≤ 900 | ≤ 1,500 |
| Triangles per frame (all passes, including shadows) | ≤ 1.5M | ≤ 3M | ≤ 6M |
| Shadow map | 1024, 60 m | 2048, 120 m | 4096, 200 m |
| Pixel ratio | 0.75 | 1.0 | ≤ 1.5 |
| AO | off | half-res | full |
| JS heap | ≤ 200 MB | ≤ 300 MB | ≤ 400 MB |
| Load to playable (cached) | ≤ 8 s | ≤ 8 s | ≤ 10 s |

The overlay (`F3`) shows these live. `?bench` produces a repeatable JSON record per profile; check results into `docs/benchmarks/` when measured on real hardware.

## 5. Testing strategy

- **Unit (vitest):** every `gameplay/` module, `RoadGraph`, `FrameStats`, and building-kit geometry helpers.
- **Headless smoke (Playwright, SwiftShader):** boots, no page errors, a screenshot from fixed viewpoints (gate, library, hostel) for visual review. SwiftShader is too slow to give meaningful FPS, but **draw calls and triangle counts from it are exact**, so it can enforce budgets in CI.
- **Real-GPU benchmark:** `?bench` on target hardware, by a person.
