# CTA — Game Design Document

## 1. Pitch
**Campus Theft Auto** is a comedic, grounded third-person open-world game set on the real LASUSTECH campus in Ikorodu, Lagos. You play one of two students surviving an empty pocket, strict lecturers, clearance bureaucracy, campus politics and the hustle economy, from your first day as a fresher to graduation.

**Pillars**
1. **"I know this place."** The geography is authentic: real roads, real buildings, the real gate.
2. **Small and polished.** One campus plus its edge of town, every corner dressed. Depth over breadth.
3. **Funny, not cruel.** Satire of Nigerian campus life, in good English; Pidgin only where the author asks for it. Crime exists, but the comedy comes from consequences.
4. **Runs on a student's laptop.** The Low profile holds 30 FPS on integrated graphics.

**Non-goals:** a GTA-scale map, a branded licensed soundtrack, photoreal humans, or online play before M8.

## 2. Player characters (dual protagonists)

| | **Tobi** (male) | **Amaka** (female) |
|---|---|---|
| Background | From Ikorodu; first in his family at university; runs errands for everyone | From Enugu; moved to Lagos for Computer Science; sharp, ambitious, no patience for nonsense |
| Department | Mechanical Engineering | Computer Science |
| Hustle | Okada and keke runs, fixing generators | Phone repairs, typing and printing business, "data plug" |
| Silhouette (as built) | Tall; white tee, dark jeans, clogs; backpack | Braids; cream tee, denim skirt, pale clogs; crossbody bag |
| Movement | Rolling walk with loose arms, long strides | Upright, narrower walk with a light sway; short, quick running steps, elbows in |
| Fists | Heavy cross and hook: slower, more damage | Open-hand strikes from a guard: faster, less damage |
| Signature move | Shoulder barge: Shift + attack while sprinting; knocks people down | Sidestep and shove: Shift + attack while sprinting; punches miss her while she slips aside |
| Room | B12: a generator in pieces, tools, okada tyre and helmet, football | F07: laptop, printer, paper, phone-repair bench, string lights |
| Tone | Laid-back, talks his way out | Fast-talking, plans ahead |

The two share the world and the main story, but each has **3 exclusive side chains** and their own hostel room. Names are **working names**; the owner can rename them. The protagonist GLBs come from the owner (see `ASSET_MANIFEST.md`).

## 3. Core loop
**Wake in the hostel** → check phone (tasks, messages) → **attend, hustle or cause trouble** on campus → manage **money, hunger, energy and wanted level** → return to the hostel to **sleep and save**.

Every in-game day has a timetable: lectures at fixed hours in real buildings, during which campus density rises. Skipping lectures costs attendance, which gates the exams.

## 4. Systems

| System | Status | Design |
|---|---|---|
| Movement | done | Walk, jog, sprint (stamina), jump, ragdoll on hits |
| Driving | done | Keke, okada, danfo, saloon; carjacking; AI traffic |
| Combat | done | Fist, club, Glock; hip-fire and aimed shots; weapon wheel |
| Wanted (alert level) | done | 1–5 stars; campus security first, then police at 3+ |
| Survival | done | Money (₦), hunger, energy; food from the cafeteria and vendors |
| Hostel | done | Sleep (saves and advances time), wardrobe outfits, stash |
| Missions | Act 1 done | Six story missions per lead with choices, checkpoints and saves; repeatable hustles still to come |
| Academics | done | Weekly timetable, lectures with notes and a question, attendance, CBT exam (peeking is possible, and risky), grades and GPA, handbook on **J** |
| NPC routines | M4 | Students follow schedules (hostel → lecture → cafeteria → hostel); vendors and staff work fixed posts |
| Phone | partial | Calls and notifications; add contacts, a bank app (₦ balance), map and camera |
| Audio | M3 | Mixer with master/music/effects/ambient/voice; campus soundscape; radio in the danfo |
| Settings | M3 | Graphics profile, render scale, volumes, mouse, FOV, key help |

## 5. Economy (starting values; tune through play)
- Start: ₦3,500. Food ₦500–₦1,500. Okada ride earns ₦300–₦800. Printing job ₦1,000. Daily lecture attendance gives no money but avoids exam penalties.
- Sleeping restores energy; hunger drops faster when sprinting or fighting.
- Fines when caught: ₦2,000 × stars.

## 6. Difficulty and accessibility
Aim-assist toggle, subtitles always on, colour-blind-safe minimap blips, rebindable keys (M3), and the option to hold or toggle sprint and aim.

## 7. UX flow
Loading screen (moving banners, tips, progress; **Start** when ready) → title page (Continue / New game / Settings) → choice of student with credits → opening scene (Enter skips) → in-game. The campus loads first, so nothing has to load after the choice. To use your own art or film, see `docs/art/README.md`. **Esc** opens the pause menu (Resume, Map, Settings, Save, Quit). **F3** shows the developer overlay.
