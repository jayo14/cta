# M3 QA (settings, audio, UX)

Captured headless (Chromium + SwiftShader). Scripts drove the real UI: they clicked the pause menu's Settings button, used the controls, then reloaded the page.

| File | Shows |
|---|---|
| `pause-settings.jpg` | Pause → Settings: quality, render scale, FOV, show FPS, mouse sensitivity, invert Y, five volume buses, subtitles |
| `main-menu-settings.jpg` | The same panel opened from the main menu, before the game loads |
| `loading-tip.jpg` | Rotating tip on the loading screen |
| `live-switch-back-to-low.jpg` | Game rendering after switching Low → High → Medium → Low at runtime with no reload |

## Definition of done

**Every setting applies live.** Before and after changing the controls in the pause menu, read from the running game:

| Setting | Before | After (live) | After reload |
|---|---|---|---|
| Quality | medium | high (renderer tier, 4096 shadow map, building LOD 550 → 800 m, foliage ranges) | high |
| Render scale | 1.0 → pixel ratio 1 | 0.7 → pixel ratio 0.7 | 0.7 |
| FOV | 60 | 75 | 75 |
| Mouse | 0.0022 | 0.0044 (2×) | 0.0044 |
| Ambience volume | bus gain 0.49 | 0.09 | 0.09 |
| Show FPS | hidden | visible | visible |
| Subtitles (main menu) | on | off; `hud.subtitle()` does nothing | off |

**Volumes persist.** Stored in `localStorage['cta.settings']` and reapplied at boot. A `?q=` URL parameter overrides the saved quality for testing, until the player picks a quality.

**No console errors.** None during any of the runs above. The only warnings are pre-existing: the deprecated THREE.Clock, a missing protagonist GLB (the procedural fallback is used), SwiftShader ReadPixels stalls, and the renderer's black-frame fallback below.

## Audio

- Mixer: the `sfx`, `vehicles` and `ambience` buses feed a pause-duck gain (15 % while paused), which feeds master. The `ui` bus goes straight to master, so menu ticks stay audible while paused. Faders use a squared curve.
- The campus soundscape is synthesized; no audio files were added. Measured mix levels:
  - Noon on the main road: birds 0.45, crowd 0.29 (from NPCs within 25 m), crickets 0, generator 0.
  - 22:30 next to a generator house: crickets 0.55, generator 0.17 (panned by camera yaw), birds 0, crowd 0.

## Bug found and fixed

Switching quality at runtime to Medium or High rendered black on SwiftShader. The cause was the **bloom** pass, not AO. The black-frame check now drops AO first and bloom second. It re-checks 3 frames after each rebuild rather than 20, which matters at 1–2 FPS in software rendering. Real GPUs are unaffected because the check only acts on an all-black frame.

**Correction, December 2026:** the real cause was a missing scene pass in front of ambient occlusion, on every machine. It is fixed; see `docs/GAME_AUDIT.md`.
