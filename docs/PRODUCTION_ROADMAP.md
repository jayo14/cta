# CTA — Production Roadmap

Each milestone ends with a **visual QA pass**: scripted screenshots from fixed viewpoints, compared against the reference photos, plus a `?bench` run. A milestone is not done until its definition of done holds **and** the benchmark stays within the budgets in `TECHNICAL_ARCHITECTURE.md` §4.

| # | Milestone | Scope | Definition of done |
|---|---|---|---|
| **M0** | Audit and instrumentation | Docs; F3 overlay; `?bench` route; counters fixed | ✅ Docs committed. The overlay shows FPS, frame time p95/p99, draws, tris, heap. `?bench` emits JSON |
| **M1** | **Campus reconstruction vertical slice** (status: built except the Low gate draw budget, 543/500; see `docs/qa/m1/`) | (1) A performance pass bringing Low to ≤1.5M tris. (2) A `BuildingKit` with LASUSTECH styles (red brick + long-span clerestory roof, cream + brown, white + blue). (3) The main gate rebuilt from the photo. (4) The Library Complex landmark. (5) Interlocking pavers and laterite shoulders. (6) A material library with procedural fallbacks | Screenshots of the gate and library viewed from the reference-photo angles show every element listed in `WORLD_DESIGN.md` §3. The aerial view shows the red/khaki, cream/brown and white/blue mix. Low ≤1.5M tris, ≤500 draws |
| **M2** | Campus identity (status: signage, role props, School of Technology and CC0 paver/laterite sets built; waiting on the owner's name corrections and the ICT Centre location) | The owner corrects the building names (via `?placeedit`). School of Technology, ICT Centre, hostels and cafeteria exteriors. Signage. CC0 PBR sets swapped in. Photogrammetry statues, if supplied | A student can name 5 buildings from screenshots alone |
| **M3** | Settings, audio, UX (status: ✅ done; see `docs/qa/m3/`) | Pause menu; settings (profile, render scale, volumes, mouse, FOV); audio mixer with buses; campus soundscape; loading tips | Volumes persist; every setting applies live; no console errors |
| **M4** | Living campus (status: ✅ done; see `docs/qa/m4/`) | NPC schedules (hostel → lecture → cafeteria); vendors at posts; class-change crowd surges; parked cars; okada park at the gate | Crowd density follows the clock; the benchmark stays within budget at peak |
| **QR** | Critical quality remediation (status: partly done; see `docs/qa/remediation/`) | Lighting and exposure; sky and fog; HUD redesign; on-foot camera; road material; shared PBR sets; measured before/after | Done: midday clipping removed (white and hot 0.00% at 10:30 and 13:00); dawn restored; HUD and camera redesigned; benchmarks and screenshots recorded. Open: golden-hour shadows darker than the original; afternoon glare (player white 3.9–6.0% at 16:30–18:00); AO and bloom unverified; no hardware GPU timings |
| **M5** | Protagonists (status: done; see `docs/qa/protagonists/`) | The owner's models; own idle, walk, run, melee, signature and idle-time moves per character; hostel rooms and wardrobes per character; an opening scene each | Met: both leads are playable with their own models and animation sets. Open: no finger or face animation; performance not measured on real graphics hardware |
| **M6** | Academics and Act 1 (status: done; see `docs/qa/m6/`) | Weekly timetable, lectures you sit through, attendance, notes, a CBT exam with grades and GPA, the handbook (**J**); six Act 1 missions per lead with checkpoints and saves | Met: Act 1 plays from the first call to the result slip on both leads in the real game. Open: no recorded voices; not timed with a human player |
| **M7** | Acts 2–3 | Story chain, set pieces, hustle jobs | Playable to the end of Act 3 |
| **M8** | Multiplayer prototype | Colyseus room; shared campus; 8 players | 8 clients for 30 minutes without desync |
| **M9** | Acts 4–5, polish, launch | Ending, credits, optimisation, Vercel deploy | Full playthrough; Low holds 30 FPS on integrated GPU |

## Process
- **Loop:** Research → Build → Render → Evaluate → Improve. Never build more than one landmark before rendering it.
- **Commits:** one feature or fix per commit, short messages, authored by the project owner.
- **Risk register:**

| Risk | Mitigation |
|---|---|
| Building names wrong | Owner correction tool (M2), generic signage until verified |
| CC0 asset hosts blocked in the build container | Procedural fallbacks behind material slots; manual download list in `ASSET_MANIFEST.md` |
| Performance on integrated GPUs | Budgets enforced via the benchmark; profiles as data |
| Protagonist models late | Quaternius placeholders, retargeting already works for any humanoid |
| "GTA" name and IP | Original assets and UI only; legal check before monetising |
