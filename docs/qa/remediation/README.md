# Critical quality remediation: QA record

This folder is the record for the "CTA — CRITICAL QUALITY REMEDIATION" pass: what changed, how it was measured, and what is still not met. The companion direction document is [`docs/VISUAL_DIRECTION.md`](../../VISUAL_DIRECTION.md).

**Status: partly done.** Midday clipping is gone and the dawn is restored. The HUD and the on-foot camera are redesigned. Not done: golden-hour shadows are darker than the original, afternoon sun glare remains in the player view, ambient occlusion (AO) and bloom are unverified, and there are no hardware GPU timings.

## What changed

| Commit | Change |
|---|---|
| `adab956` | Daylight exposure, sun, sky and fog rebalanced; exposure control added (`Environment.ts`, `ExposureEffect.ts`); night lamps retuned |
| `ac9ef9a` | Damped on-foot camera with look-ahead; field of view 60° → 54° |
| `58eabb3` | HUD redesigned: status panel, round radar, F1 controls screen; Barlow Condensed and Inter, self-hosted (SIL OFL 1.1) |
| `51b9e4a` | Road surface from the CC0 ambientCG Asphalt 033 set, UVs in metres |
| `62ea2bc` | On-foot control hints corrected to match the real bindings |
| `5ec73e9` | Dawn sky exposure restored; afternoon glare cut kept |
| `a166451` | Each downloaded PBR set is loaded once and shared by the road and junction materials |
| `13f58b8` | Credits for the fonts and the CC0 sets |
| `b4e2211` | QA capture, stats and benchmark scripts in `tools/qa/` |

Disclosed commit-message problems. The commits were not rewritten, and nothing was force-pushed.

- Five commits (`adab956`, `ac9ef9a`, `58eabb3`, `51b9e4a`, `62ea2bc`) have multi-line bodies. The project rule is one line.
- The body of `adab956` says the sun "follows Lagos latitude (65 degrees at noon)". That is wrong. 65° is a fixed, season-averaged value (`Environment.ts`, lines 7–9). Lagos's noon sun ranges from about 60° to 73° over the year, and the code does not model that.
- The body of `51b9e4a` says the old road was a "gradient strip". Checked against `c76fb74`: `roadTexture()` is a horizontal gradient (brown edges, dark centre) with blotches, so the description holds.

## Method

- **Base**: `c76fb74` (end of M4), built in a git worktree and served on port 4174.
- **Final**: this branch, served on port 4173.
- **Renderer**: headless Chromium on SwiftShader (software WebGL). No GPU was available, so frame times and GPU timings are not meaningful here.
- **Views**: `player` is the follow camera at the player. `lib` is a photo-mode camera 16 m from the library with a fixed framing and a 60° field of view.
- **Hours**: 07:30, 10:30, 13:00, 16:30, 18:00, 19:12 and 21:30, medium preset.
- **Statistics** (`tools/qa/qa-stats.py`, `tools/qa/make-tables.py`): luma is Rec. 709 on 0–1 values. Mean is percent of full scale. White is every channel ≥ 0.92. Hot is any channel ≥ 0.98. Crush is luma ≤ 0.04. "Bottom 40%" is crush in the lowest 40% of rows.
- **HUD**: hidden for every statistic. The HUD-visible frames are separate product shots.
- **Black-frame guard**: see its section below. It affects the frames in this record.

## Lighting: before and after

Mean, white, hot, crush and bottom-40% crush, in percent. Output of `tools/qa/make-tables.py qa/before-medium qa/final-after`.

| Hour | View | Before: mean / white% / hot% / crush% / crush% bottom 40% | After: same five numbers |
|---|---|---|---|
| 07:30 | lib (photo camera) | 36.6 / 0.81 / 3.75 / 9.7 / 10.5 | 42.5 / 1.32 / 7.28 / 3.5 / 3.8 |
| 07:30 | player (follow camera) | 40.3 / 1.71 / 3.71 / 3.9 / 6.5 | 40.5 / 3.31 / 4.52 / 1.9 / 2.8 |
| 10:30 | lib (photo camera) | 60.0 / 3.27 / 8.74 / 0.2 / 0.3 | 34.8 / 0.00 / 0.00 / 7.3 / 4.8 |
| 10:30 | player (follow camera) | 61.4 / 8.58 / 12.70 / 0.2 / 0.1 | 38.2 / 0.00 / 0.00 / 4.2 / 3.1 |
| 13:00 | lib (photo camera) | 66.5 / 8.50 / 11.41 / 0.0 / 0.0 | 43.0 / 0.00 / 0.00 / 4.4 / 2.6 |
| 13:00 | player (follow camera) | 61.8 / 15.83 / 15.29 / 0.1 / 0.0 | 42.9 / 0.00 / 0.00 / 3.9 / 1.7 |
| 16:30 | lib (photo camera) | 61.4 / 10.55 / 11.42 / 0.6 / 0.4 | 45.1 / 0.06 / 0.00 / 7.7 / 4.6 |
| 16:30 | player (follow camera) | 53.1 / 16.80 / 14.80 / 2.0 / 0.9 | 40.6 / 3.89 / 1.77 / 5.3 / 2.0 |
| 18:00 | lib (photo camera) | 51.0 / 5.73 / 8.87 / 6.8 / 4.4 | 32.5 / 0.00 / 0.00 / 10.1 / 6.8 |
| 18:00 | player (follow camera) | 41.2 / 12.18 / 9.02 / 6.9 / 7.9 | 27.5 / 6.04 / 4.05 / 13.4 / 18.3 |
| 19:12 | lib (photo camera) | 6.0 / 0.01 / 0.35 / 76.2 / 82.6 | 13.7 / 0.54 / 1.51 / 24.7 / 14.2 |
| 19:12 | player (follow camera) | 12.2 / 0.01 / 0.10 / 40.5 / 68.0 | 20.0 / 0.18 / 0.21 / 34.7 / 60.7 |
| 21:30 | lib (photo camera) | 6.3 / 0.01 / 0.35 / 62.1 / 48.2 | 14.2 / 0.54 / 1.50 / 24.8 / 14.0 |
| 21:30 | player (follow camera) | 12.8 / 0.01 / 0.10 / 34.6 / 59.5 | 21.4 / 0.18 / 0.21 / 33.3 / 58.2 |

What the table shows:

- **Midday clipping is gone** in both views at 10:30 and 13:00: white and hot are 0.00%.
- **Midday means fell** (player 61.8 → 42.9 at 13:00, photo view 66.5 → 43.0). That is the cost of removing the clipped white. Judge it by eye in the screenshots, not by the number alone.
- **Afternoon glare remains in the player view.** White is 3.89% at 16:30 and 6.04% at 18:00. The sky term sets it (see the tune table).
- **Golden-hour shadows are darker than the original.** At 18:00 the player's bottom-40% crush is 18.3%, against 7.9% originally. The lighting change lowered golden-hour light, and the asphalt recovered part of it.
- **Dawn is brighter again, but clips more.** The player mean at 07:30 is 40.5, against 40.3 originally. White rose from 1.71% to 3.31% and hot from 3.71% to 4.52%. In the photo view, hot rose from 3.75% to 7.28%. We have not investigated this.
- **Night is brighter, and less crushed in the photo view.** At 19:12 the photo-view crush falls from 76.2% to 24.7% and the mean rises from 6.0 to 13.7. In the player view, crush falls from 40.5% to 34.7%. Night is still dark.

### Run-to-run spread

The final build was captured at 13:00 twice:

| Run | Photo-view mean | Photo-view crush | Player mean | Player crush | White / hot, all four |
|---|---|---|---|---|---|
| 1 (`qa/final-after`) | 43.0 | 4.37 | 42.9 | 3.93 | 0.00 / 0.00 |
| 2 (`qa/recheck-13`) | 43.3 | 5.71 | 44.0 | 4.28 | 0.00 / 0.00 |

Crush moves by about 1.3 points between runs of the same build, so differences smaller than that are noise. Run 2 was captured after the texture-sharing change, which should not change pixels; its white and hot values match run 1.

## Black-frame guard

`Renderer.checkOutput()` reads back 12 sample points once, at frame 120. If they are all black, it disables ambient occlusion; if the frame is still black, it disables bloom. It is a workaround for software rendering. It is not expected to fire on a hardware GPU, but that has not been tested.

**Correction, December 2026:** the black frames came from our own chain, not from software rendering. The scene was never drawn before the ambient-occlusion pass. With that fixed the guard no longer fires on Medium or High.

Events in this record:

| Run | Events |
|---|---|
| Final QA run (7 hours, medium) | 1: AO disabled |
| Presets, low | 0 |
| Presets, high | 1: AO disabled |
| `perf-probe` runs | AO and bloom both disabled (`aoDisabled`, `bloomDisabled`) |

Consequence: once the guard fired, the frames were rendered without AO, and the performance probes measured without AO or bloom. The cost of AO and bloom in this pass has not been measured, and their output has not been checked.

The five peak-bench runs below produced no black-frame messages.

## Presets

The medium preset is the reference. Low and high were checked at 13:00 and 19:12 on the lighting build, before the dawn and texture changes. Neither change affects those two hours: the morning term is zero at 13:00, and at 19:12 the sun is below the horizon.

| Preset | Shot | Mean | White % | Hot % | Crush % |
|---|---|---|---|---|---|
| low | photo view, 13:00 | 43.2 | 0.00 | 0.00 | 4.98 |
| low | photo view, 19:12 | 13.6 | 0.49 | 1.39 | 23.93 |
| low | player, 13:00 | 43.2 | 0.00 | 0.00 | 2.99 |
| low | player, 19:12 | 20.7 | 0.13 | 0.15 | 33.98 |
| high | photo view, 13:00 | 43.3 | 0.00 | 0.00 | 5.69 |
| high | photo view, 19:12 | 13.7 | 0.54 | 1.51 | 24.73 |
| high | player, 13:00 | 43.1 | 0.00 | 0.00 | 3.68 |
| high | player, 19:12 | 20.7 | 0.18 | 0.21 | 34.55 |

Both presets give the same midday result: no clipping, and crush of 3–6%. The guard fired once on high.

## Tune probe

Runtime multipliers on `env.tune`, with no rebuild. HUD hidden; follow camera at the spawn point. These frames are not the QA framing, so read them for the direction of change, not for absolute values.

Cells show mean / white % / hot % / crush %.

| Config | 13:00 | 18:00 |
|---|---|---|
| c0, none | 44.0 / 0.00 / 0.00 / 4.65 | 26.8 / 6.04 / 4.05 / 16.03 |
| c1, sun ×1.25 | 46.0 / 0.00 / 0.00 / 4.62 | 27.5 / 6.04 / 4.05 / 14.15 |
| c2, IBL ×1.4 | 46.7 / 0.00 / 0.00 / 3.67 | 28.6 / 6.04 / 4.05 / 10.28 |
| c3, hemi ×1.25 | 44.5 / 0.00 / 0.00 / 4.62 | 27.8 / 6.04 / 4.05 / 12.73 |
| c4, sky ×1.6 | 50.1 / 1.31 / 6.99 / 3.23 | 31.5 / 7.04 / 4.64 / 9.06 |
| c5, sky ×0.75 | 41.0 / 0.00 / 0.00 / 5.12 | 25.9 / 5.55 / 3.82 / 21.60 |
| c6, combined (sun 1.2, IBL 1.3, hemi 1.15, sky 0.8) | 46.4 / 0.00 / 0.00 / 3.33 | 27.6 / 5.62 / 3.88 / 10.29 |

Reading the table:

- At 13:00 the sky term alone sets midday clipping. Raising it by 60% brings white back to 1.31% and hot to 6.99%.
- At 18:00 only the sky term moves white (6.04% → 7.04% at ×1.6, 5.55% at ×0.75). Sun, IBL and hemi leave it at 6.04%.
- At 18:00, crush responds to IBL (16.0 → 10.3 at ×1.4) and to the sky term (21.6 at ×0.75). That points at the golden-hour shadow gap. It has not been applied; it is the next step.

The 07:30 and 19:12 rows are in `tune/` but are not used. The 07:30 rows were captured before the dawn term; their c0 mean of 21.3 matches the pre-fix value, and they swing widely between configs. The 19:12 rows barely move (crush 31.7–34.7%).

## Performance

### Peak bench (medium, 11:00, maximum over four headings per stop)

Each run visits four stops and reports the highest draw count and triangle count over four headings. Base: three runs of `c76fb74`. Final: two runs of this branch. Values are per run, in run order.

| Stop | Base draws (3 runs) | Final draws (2 runs) | Base triangles, millions (3 runs) | Final triangles, millions (2 runs) |
|---|---|---|---|---|
| Main gate | 806 / 789 / 780 | 797 / 746 | 1.224 / 1.173 / 1.193 | 1.182 / 1.147 |
| Library | 672 / 637 / 711 | 735 / 673 | 1.273 / 1.267 / 1.332 | 1.296 / 1.254 |
| Hostel | 557 / 576 / 565 | 619 / 549 | 1.060 / 1.113 / 1.073 | 1.095 / 1.112 |
| Cafeteria | 667 / 645 / 648 | 636 / 732 | 1.194 / 1.184 / 1.120 | 1.175 / 1.199 |

Means of the runs, final against base: draws −2.5% at the main gate, +4.6% at the library, +3.2% at the hostel and +4.7% at the cafeteria. Triangles: −2.7%, −1.3%, +2.0% and +1.8%.

Within one build, the same stop moves by up to 74 draws between runs (library, base) and 96 (cafeteria, final). The differences between the means are smaller than that spread, so this bench does not separate the two builds. An earlier run of the lighting build, before the camera, HUD and asphalt commits, gave 833, 666, 605 and 661 draws at the four stops. It is not comparable with the final build and is superseded.

### Draw probe (main gate, 11:00, one run per build)

| Build | Shadows on (draws / triangles) | Shadows off (draws / triangles) | Shadow pass (draws / triangles) |
|---|---|---|---|
| Base `c76fb74` | 789 / 1,220,883 | 459 / 706,788 | 330 / 514,095 |
| Final | 755 / 1,209,425 | 447 / 681,496 | 308 / 527,929 |

Single runs. An earlier pair of builds gave 758 (base) and 796 (lighting build) with shadows on, so treat the draw counts as ±50.

### Memory probe (medium, 13:00, spawn view)

| | Base `c76fb74` | Lighting, camera, HUD, asphalt (before texture sharing) | Final |
|---|---|---|---|
| Draw calls | 534 | 580 | 542 |
| Triangles | 977,898 | 999,388 | 980,374 |
| Unique textures | 80 | 84 | 81 |
| Texture memory, estimate (MB) | 160.3 | 190.3 | 174.3 |
| Geometry CPU, estimate (MB) | 103.1 | 103.6 | 102.4 |
| Shadow casters | 769 | 742 | 755 |

Notes:

- Draw counts vary by 50 or more between runs of the same build (see the peak bench). The texture change should not change them, so the 580 → 542 difference is within that band.
- Texture memory is an estimate from texture dimensions, not a GPU measurement. The asphalt set is three 1024 px maps. One copy is about 17 MB with mipmaps (estimate), so two copies (road and junction) were about 33 MB. The measured rise over the base was about 30 MB, which fits. Sharing leaves one copy: the final rise is about 14 MB.
- The shadow pass adds about 300–330 draw calls in both builds (see the draw probe).

### Reading the performance numbers

- No regression that these runs can separate from noise. The run means differ by −2.5% to +4.7% in draws and −2.7% to +2.0% in triangles. A single stop moves by up to 96 draws between runs of the same build.
- The asphalt set adds about 14 MB of estimated texture memory on the final build, after sharing. Before sharing it added about 30 MB.
- The earlier M4 figures (754 draws, 1.14 M triangles) could not be reproduced. Across three runs, the base's worst stop measured 780–806 draws and 1.17–1.33 M triangles. The earlier figures are superseded.
- Frame time was not measured. The software renderer cannot give meaningful frame times.

## Known gaps

The full list, with reasons, is in [`docs/VISUAL_DIRECTION.md`](../../VISUAL_DIRECTION.md#known-gaps). In short:

1. Golden-hour shadows are darker than the original (18:00 player bottom-40% crush 18.3% vs 7.9%).
2. Afternoon sun glare in the player view (16:30 white 3.89%, 18:00 white 6.04%).
3. Dawn has more near-white and hot pixels than the original.
4. Night is dark (19:12 player crush 34.7%; photo view 24.7%).
5. AO and bloom are not verified. The black-frame guard disabled AO in the final QA run and in the high-preset run.
6. Hardware GPU timings are missing; everything was software-rendered.
7. Only ACES Filmic was tested. AGX and NEUTRAL were not.
8. The protagonist GLBs are missing. M5 is blocked on the owner's files, and the NPC stand-in is used.
9. The parked-car theft path from M4 has not been tested in a browser.
10. The two Wikimedia photographs were checked for metadata only (licence and date); their pixels were not reviewed, because the image downloads were rate-limited.
11. `THREE.Clock` is deprecated in three 0.187.0 and is still used at `apps/client/src/core/Game.ts:74`. The console warns about it. Not changed in this pass.

## Screenshots

Folder `docs/qa/remediation/`, 1280 × 720 JPEG at quality 82, converted from the PNG captures.

| File | View | Build | HUD |
|---|---|---|---|
| `before-0730-player.jpg`, `before-1300-player.jpg`, `before-1800-player.jpg`, `before-1912-player.jpg` | player | base `c76fb74` | hidden. In the base build's headless runs `#hud` is hidden by CSS, so these frames have no HUD. |
| `after-0730-player.jpg`, `after-1300-player.jpg`, `after-1800-player.jpg`, `after-1912-player.jpg` | player | final | hidden |
| `after-0730-hud.jpg`, `after-1300-hud.jpg`, `after-1800-hud.jpg`, `after-1912-hud.jpg` | player | final | visible. The headless browser shows a "Click to play" overlay because there is no pointer lock. |
| `before-0730-lib.jpg`, `before-1300-lib.jpg`, `before-1912-lib.jpg` | photo view | base | hidden |
| `after-0730-lib.jpg`, `after-1300-lib.jpg`, `after-1912-lib.jpg` | photo view | final | hidden |

## Reproduce

Requirements: Node with pnpm, Python 3 with Pillow and NumPy, Playwright with Chromium (the scripts use `--use-angle=swiftshader`).

```sh
pnpm install
pnpm -C apps/client build
pnpm -C apps/client preview --port 4173 --strictPort

# Captures: outDir (create it first), preset, hours (PORT selects the server; default 4173)
mkdir -p qa/final
node tools/qa/qa-shots.cjs qa/final medium 7.5,10.5,13,16.5,18,19.2,21.5

# Statistics tables: base directory, then final directory
python3 tools/qa/make-tables.py qa/before-medium qa/final

# Benchmarks
PORT=4173 node tools/qa/peak-bench.cjs medium 11
node tools/qa/draw-probe.cjs 4173 11
PORT=4173 node tools/qa/perf-probe.cjs medium 13

# Runtime tune: outDir, hours, JSON list of overrides, port
node tools/qa/tune-probe.cjs qa/tune 13,18 '[{},{"sun":1.25},{"sky":1.6}]' 4173

# Single-frame stats
python3 tools/qa/qa-stats.py qa/final/player-13.png
```

For the base, check out `c76fb74` into a worktree, symlink its `node_modules` to the repo's, build it, and serve it on port 4174. Pass `PORT=4174` to the scripts that take it.
