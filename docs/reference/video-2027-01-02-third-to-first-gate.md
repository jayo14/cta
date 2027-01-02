# What the 2 January 2027 ride video shows

The owner's phone video, shot from inside a keke: Oluwaseun street → Third Gate → the campus shuttle
park at Third Gate → across campus → walking near First Gate (the end was cut off by mistake).
233 s, 30 fps, **636 × 358** — so it is good for layout, identification and colour, and **not** good
enough for façade textures or careful measurement. The video stays out of the repository; timestamps
below are so anyone can jump to the same moment.

Method: frames pulled with ffmpeg and read by eye. Nothing here is measured with `tools/measure`,
because at this resolution a corner cannot be marked to better than a few pixels, which at that
distance is metres. Treat everything below as *what it looks like*, not as dimensions.

## The good news: the east gate is close

`world/EastGate.ts` was built from the drone video and this ride confirms its shape. The real gate
at **0:42–0:56** has the white tower with a blue cap, the flagpoles, the statue on the island
between the approach lanes, the blue boundary walls and the raised kiosk — all already in the game.

## Where it is still wrong

| What | In the video | In the game |
|---|---|---|
| **The ground at the gate** | Bare compacted red laterite, rutted and dusty, running right up to the building | Neat block paving, painted kerbs and mown green lawn |
| **The gatehouse mass** | A chunky two-storey blue-grey plastered block with a **deep flat cantilever canopy** projecting over the lane, and a maroon/dark-red brick band along its base | Reads as a thin screen wall with a small block behind it; no canopy, no brick base |
| **Wear** | Walls are weathered blue-grey, stained and patched | Clean, saturated, new-looking |
| **Lettering** | "…STATE UNIVERSITY OF SCIENCE AND TECHNOLOGY / LASUSTECH" across the fascia | Crest only |

The ground is the biggest single tell. The approach in the game looks municipal and tidy; the real
one is open red earth. **Fixing the ground is probably worth more than any building.**

## Things in the video the game does not have

- **0:44, 0:54 — a bank branch built into the gatehouse**, with an ATM. The real one carries a
  bank's name and logo; under the project's rules (`docs/HANDOVER.md` §2) neither can be used.
  Build it as an unbranded campus bank and ATM with an invented name.
- **1:14 — a raised blue watchtower**: a square guard booth on legs with a pitched roof, next to a
  brick wall. Distinctive, cheap to build, and it says "Nigerian campus" immediately.
- **1:10 — a Security Patrol pickup**, dark, with a light bar and plain lettering on the door.
- **1:22–1:40 — the shuttle park**: rows of **blue kekes and blue korope minibuses** together on red
  laterite under big trees, with a driver in blue standing among them. The game has the kekes but
  this is a specific, busy place that should read as a park, not as parked vehicles.
- **3:40–3:52 — an open-sided waiting shed** near First Gate: long, pitched corrugated roof, open
  sides on posts, green railings, beside the walkway.

## The road cross-section — the most reusable finding

Consistent in almost every campus frame from **2:48 to 3:52**:

```
  red laterite shoulder │ open concrete drain │ raised concrete footway │ kerb │ tarred carriageway
```

with **palms and big spreading shade trees** set just behind the footway, and a painted edge line on
the tar. The footway is raised a clear step above the road and the drain runs open beside it. Seen at
2:48, 3:16, 3:28, 3:34, 3:40, 3:50.

If the campus roads in the game do not have the raised footway and the open drain, adding them would
change the feel of every street at once — more than any single building would.

## Smaller notes

- **3:34** — two women walking in matching deep-magenta outfits. Possibly departmental wear; worth
  asking the owner, since the Mass Communication colours question is still open.
- **3:28** — a white coaster-type bus parked on the verge, and a dark SUV.
- **3:22** — a low white utility building or container beside a clipped hedge and an open green field.
- **2:32** — a netted cage on red earth, probably a practice goal or court.
- Sky was flat white overcast and the light was soft; the laterite reads orange-brown, the tar
  mid-grey, the vegetation very saturated green.

## Third Gate has two gates, not one

The owner's correction after watching this back: the gate complex has **an entrance gate and an exit
gate**, both with the statue and the ornaments. On the day of filming the **entrance was locked**, so
the keke went in through the **exit** gate — which is why only one is seen here. The owner will film
the entrance separately.

`world/EastGate.ts` currently builds one gate. It needs the pair, with the island and the statue
between them, and a way to show one of them shut.

## What was done on 2 January from this video

- The forecourt and shuttle park outside the gate are now **bare red laterite**, not mown lawn
  (`areas` `n:third-gate-forecourt` and `n:shuttle-park` in `campus-2026.json`).
- Five buildings standing in the forecourt were removed: OSM `1100988990`, `1100988989`, `778598809`,
  `778598808`, `1132362064`. **If any of those is real, say so and it goes back.**
- Nine shade trees and four palms were placed round the park, as the video shows them.
- A new area kind **`earthpark`** parks vehicles on bare earth instead of concrete
  (`CampusUpdate.ts`, `OSMWorld.ts`), used for `n:shuttle-rank`.
- Every road with a footway now has the **open concrete drain** along its outer edge
  (`StreetDressing.ts`, `DRAIN_W`, `DRAIN_RIM`). It is shallow and has a rim you step over, so
  nothing can fall into it.

- The rank is now **kekes and koropes**, not private cars: a shuttle lot fills with koropes
  (`ParkedCars`), and `world/ShuttleRank.ts` stands a row of kekes nose-out in front of them, solid,
  with their own fleet numbers. Both models already existed (`makeKeke`, the `korope` car).

Still to do here: the bench and the open waiting shed.

## What is still missing

The walk from First Gate through the highway and the First Gate streets was cut off, and the owner
will send it separately. Nothing here covers the inside of any building.
