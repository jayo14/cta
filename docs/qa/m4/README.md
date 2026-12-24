# M4 QA (living campus)

Captured headless (Chromium + SwiftShader). The scripts set the game clock and drove the real game.

## What was built

| System | Where | Notes |
|---|---|---|
| Campus timetable | `src/gameplay/CampusSchedule.ts` | Lectures change on the hour, 08:00–17:00, with a ±10 min surge. Hostels empty toward lectures in the morning, the cafeteria fills at lunch (12–14), everyone drifts home after 16:00. Pure functions with tests. |
| Scheduled pedestrians | `src/gameplay/CampusCrowd.ts`, `NPC.ts` | People walk to a destination building over the road graph (`RoadGraph.towards`, a cached shortest-path field per destination). At a class change, new people come out of lecture buildings. Plans older than 45 game minutes are redone. When the campus is busier than the hour wants, arrivals head off and are removed only out of sight. |
| Vendors at posts | `src/gameplay/Vendors.ts`, `RoleProps.ts`, `GateLife.ts` | Kiosk sellers at the cafeteria, plus pure-water and snack traders outside the gate. **E** buys (prices ₦50–₦500, each fills some Sapa). They flee from trouble and walk back to their post. |
| Okada park | `src/world/GateLife.ts` | Seven instanced motorcycles outside the main gate, a tarpaulin shade, two riders on a bench (seated idle) and two by the bikes. With a map waypoint set, **E** pays a distance fare (from ₦200) and rides there. |
| Parked cars | `src/world/ParkedCars.ts`, `src/render/Instancing.ts` | The three OSM `amenity=parking` areas get painted bays, about half of them filled. Cars within 70 m are full detail and the rest are 152-triangle boxes, 3 draws per detail level for the whole fleet. **F** at a parked car swaps in a real drivable car (reported as theft). |

## Definition of done

**Crowd density follows the clock.** Medium preset (peak 32), standing on a campus road. Each reading was taken 16 s after setting the clock:

| Game time | Wanted | Alive | Main destinations |
|---|---|---|---|
| 02:00 | 6 | 6 | all six heading for the two hostels |
| 10:28 (mid-lecture) | 22 | 21 | faculties and lecture theatre |
| 11:00 (class change) | 31 | 31 | faculties; spawns come out of lecture buildings |
| 12:52 (lunch) | 23 | 23 | cafeteria is the most common destination |
| 19:30 | 18 | 19 | 7 of 10 sampled heading for hostels after re-planning |

**The benchmark stays within budget at peak.** Clock held at 11:00 (class change, full crowd). Worst view of four directions at each stop:

| Preset | Main gate | Library | Hostel | Cafeteria | Budget (draws / tris) |
|---|---|---|---|---|---|
| Low (peak 18 people; `?bench&hour=11`) | 467 / 0.87M | 405 / 0.91M | 444 / 0.91M | 423 / 0.86M | 500 / 1.5M |
| Medium (peak 32) | 754 / 1.14M | 568 / 1.10M | 539 / 1.03M | 599 / 1.09M | 900 / 3M |
| High (peak 44) | 918 / 1.31M | 713 / 1.18M | 783 / 1.22M | 728 / 1.19M | 1,500 / 6M |

Every stop held the full crowd it wanted (18/18, 32/32 and 44/44). **The Low main gate is now under 500 draws for the first time since M1** (547 → 467), because the new gate stalls were merged by material. FPS on software rendering (about 10 on Low) does not reflect a real GPU and is not a pass/fail figure. Medium and High were measured with the same stops and directions by a lighter script: the `?bench` route needs 16 game-seconds per stop, which takes longer than the time limit at 1–2 FPS in software.

No console errors during any run.

## Bugs found while building

- **Trees grew through the car park:** vegetation didn't know about car parks. Car-park cells are now reserved before planting.
- **Parked cars cost 3,204 triangles each and 25 materials** (every wheel had its own copies). Opaque parts are now baked into vertex colours, with two LODs, and hidden copies are packed out of the instance buffer rather than zero-scaled, so they cost no vertex work.
- **The okada park landed on the road:** outside the gate the road splits around an island from about 18 m out, so the park and stalls moved to the open verge 3–12 m outside the wall.
- **The evening crowd finished its morning errands:** goals were kept until arrival, and a cross-campus walk is almost two game hours. Plans now go stale after 45 game minutes.
- **Hostels kept emptying until 11:00,** past the 08:00 lectures. The morning outflow now ends by 09:30.
- **The surge happened somewhere else:** new people only appeared 45–130 m away, so at a class change nobody was within 40 m of the player (0 of 18). Now people step out of a doorway as close as 4 m, as long as the camera can't see the spot, and the campus spawn ring is 30–100 m. The same test now gives 8 of 18 within 40 m.

## Open

- Once, in a lunch screenshot, one pedestrian appeared to stand about 2 m above another (possibly capsules stacking). It did not recur in six samples over 48 s at the same place and hour, with no NPC's feet above 0.6 m. Not confirmed, not fixed; worth watching in play.
- Low's peak of 18 pedestrians reads as sparse even at a class change (see `class-change.jpg`). That is the Low budget; Medium (32) and High (44) are visibly busier.

## Screenshots

| File | Shows |
|---|---|
| `okada-park.jpg` | Okada rank outside the main gate wall |
| `gate-stalls.jpg` | Pure-water and snack stalls under umbrellas on the verge |
| `car-park.jpg` | OSM car park with bays, near cars in full detail, far ones as LOD boxes |
| `class-change.jpg` | A faculty road at 11:00, Low preset (8 of 18 pedestrians within 40 m) |
| `lunch.jpg` | Cafeteria at 12:50 (12 wanted, 12 alive) |
| `night.jpg` | The same faculty road at 02:00 (4 wanted, 4 alive) |
