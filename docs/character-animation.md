# Character animation: the fifteen words

How the leads and the crowd move, word by word. Every word has a switch in
`apps/client/src/anim/Flags.ts`; turn one off in the address bar (`?anim=footLock:0`) or in
local storage (`cta.animFlags`) and the behaviour before it comes back. Deferred words default
off and do nothing yet.

Licensing, because CTA may be sold: no new animation data was added in this pass. The clips
already in the game are CC0 (Quaternius Universal Animation Library and Mesh2Motion — see
`CREDITS.md`). CMU mocap was deliberately not used: its terms do not allow selling it on.
Everything below is the game's own code on top of those clips.

| # | Word | Before | Now | Switch | Where |
|---|---|---|---|---|---|
| 1 | Gait | Distance-driven phase, but idle blended into the cycle length, so creeping spun the phase (1.14 cycles/s at 0.2 m/s) | Cycle length from the moving clips alone; one cycle covers exactly the ground the body does at walk, jog, sprint, back, strafe and crouch (tested to 2 cm over 20 s) | `gait` | `anim/Gait.ts` |
| 2 | Foot locking | Planted feet held, but the lock let go past 17 cm of disagreement and the foot slid (25 cm in the test rig at jog speed) | The lock stretches to 34 cm while moving instead of releasing; standing feet still step after the body. Test rig: 2.6 → 1.2 cm slide at walk, 25 → 2.4 cm at jog speed | `footLock` | `anim/Stance.ts` |
| 3 | Counter-rotation | Baked into the leads' walk sway only; the crowd and every jog/sprint had almost none | Additive hips-vs-shoulders twist through `Humanoid`, so leads and crowd both get it: ~14° apart at a walk, less at sprint, top-up only for leads, chest left alone while aiming | `counterRotation` | `anim/Counter.ts`, `anim/Pose.ts` |
| 4 | Overlapping action | Done: damped pendulums for braids, skirt, hem, bag | Unchanged, now switchable | `overlapping` | `anim/Sway.ts` |
| 5 | Additive lean | Lean from acceleration and turning, separately tuned for player and crowd | One `leanFor`: forward lean grows with speed as well as push, roll into turns, crowd softened; neck and head tip part of the way back (`Pose.level`), and from a jog into a sprint the back tips up to 14° further (`sprintBend`) | `additiveLean` | `anim/Stance.ts` |
| 6 | Stride warping | — | Deferred: the gait already matches cadence to ground speed; warping stride length needs pose scaling that would fight foot locking | `strideWarp` (off) | — |
| 7 | Anticipation | Jump clips only | A crouch dip overlapping takeoff (no input delay: the jump never waits for it) | `anticipation` | `anim/Stance.ts`, `actors/Player.ts` |
| 8 | Hang time | Flat 22 m/s² gravity | Gravity eases to 12 m/s² near the top of a real jump only: ~a beat longer in the air, under 6 cm higher (tested) | `hangTime` | `actors/CharacterBody.ts` |
| 9 | Landing recovery | Knee dip on landing, hard-landing clip and roll for big drops | Dip proportional to the drop through `Stance.land`, spring recovery tested back to level | `landingRecovery` | `anim/Stance.ts` |
| 10 | Motion warping | Partial: climbs and vaults path the body onto the ledge/rail | Unchanged; no switch yet — pathing is gameplay, not a pose layer | `motionWarping` (off) | `actors/Player.ts`, `actors/Obstacle.ts` |
| 11 | Surface normal | Planted feet align to the ground normal on gentle slopes | Unchanged, now switchable | `surfaceNormal` | `anim/Stance.ts` |
| 12 | Hand IK | Done: hands reach door handles, walls, bonnets | Unchanged, now switchable | `handIk` | `anim/Pose.ts` |
| 13 | Inertialization | Crossfades; a pose melt only out of ragdoll/seats | Pose velocity is captured from the last two mixer poses and carried across clip and gait changes, decaying into the new clip | `inertialization` | `anim/Inertia.ts`, `actors/Humanoid.ts` |
| 14 | Kinetic chain | Partial: lead blows are baked hip-to-fist in their move keys | Unchanged; no switch — it is baked into the clips, not a layer | `kineticChain` (off) | `anim/MoveSets.ts` |
| 15 | Active ragdoll | Purely limp: long wrappers splayed into flat sheets | Each joint pulls back to the pose the blow caught it in (soft while stunned, then firmer), slack after 1.5 s; equal and opposite, so it never pushes the body along. Not a recorded fall: the goal is that one pose | `activeRagdoll` | `actors/Ragdoll.ts` |

## Measuring

- Foot slide and hip height: `apps/client/src/__tests__/stance.test.ts` walks a bare leg rig
  whose clip disagrees with the ground and measures the planted ball's drift (numbers above).
  Hips held 0.950 m through the walk in the rig (the clip there has no bob of its own).
- Gait distance: `apps/client/src/__tests__/stride.test.ts`.
- Counter-rotation, inertialization, lean, hang time: `counter.test.ts`, `inertia.test.ts`,
  `stance.test.ts`, `hangtime.test.ts`.
- Ragdoll muscle, sidestep and arrival, sprint posture, jump grace: `ragdoll.test.ts`,
  `steer.test.ts`, `sprint.test.ts`, `jumpwindow.test.ts`.

## Recast Navigation (NPC pathfinding)

Assessed, not added. Findings (primary sources, checked 30 Dec 2026):

- The npm packages are `recast-navigation` + `@recast-navigation/three` (the GitHub project is
  recast-navigation-js), version 0.44.0. The JS wrapper is **MIT** (Isaac Mason); the
  Recast/Detour C++ inside is **zlib** (Mikko Mononen). Both allow commercial sale. Shipping
  would mean including both licence texts in the credits — the wasm package only carries the
  MIT file, so the zlib notice must be added by hand.
- Cost: about **231 kB gzip** extra download (Bundlephobia's measure for
  `@recast-navigation/three@0.44.0`), almost all of it an async WASM chunk loaded by
  `await init()`, so it can load during the loading screen. No separate `.wasm` file to serve
  by default. Tree-shaking is partial at best; the WASM is monolithic. Vite may need
  `optimizeDeps: { exclude: ['recast-navigation'] }`. It is a 0.x API: pin the exact version.
- Fit: today's crowd walks the road graph (`world/RoadGraph.ts`, A* over OSM roads) with
  steering, detours and stuck recovery in `actors/NPC.ts`. That already produces believable
  campus traffic. What Recast would buy is off-road movement — across quads, through building
  gaps, crowd avoidance — which the current design does not ask NPCs to do.
- Recommendation: **not yet**. Add it when a feature needs off-road NPC movement (a chase
  across the quad, crowds pouring out of a hall), lazy-loaded behind `init()`, pinned, with
  both licence texts in `CREDITS.md`. Until then it is 231 kB gzip for behaviour nobody sees.
