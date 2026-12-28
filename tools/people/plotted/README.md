# Women's heads plotted from pictures

Heads built from nothing but reference pictures; no base mesh is used. The way of working was approved on 28 December 2026. The game's women wear light versions of them (see below).

| Step | What it does |
|---|---|
| `lm.py`, `lm4.py` | Plot 478 points on each picture: the first woman from the front and three-quarter, the four of the line-up (Oval Classic, Heart-Shaped, Sleek Almond, Soft Round) from the front |
| `solve.py` | Where those points are in 3D |
| `head.py` | The skin as one surface through the points, with skull and neck |
| `skin.py` | The skin picture; what no picture shows is worked out from the front of the face |
| `parts.py` | Eyes, lashes, ears, head wrap; puts hair and tee on |
| `hair.py` | One hairstyle for one face: `box_braids`, `cornrows`, `ponytail`, `afro`, `low_cut`. The scalp is painted first (parting, combed hair, her own hairline), then the hair grows from it; hanging braids fall by gravity and lie on shoulders and back |
| `strands.py`, `body.py` | Tubes, plaits, curls; the tee, and how far a point is from head, ears and body |
| `shot.py` | A studio picture with Blender |
| `match.py` | Compares the render with the picture and corrects the skin; run twice |
| `check.py` | Plots the points again on the render and gives the difference in millimetres |

`PLOT=folder ./run.sh shape FACE…`, then `skin FACE…`, `hair FACE:STYLE…`, then `shots WIDTH SAMPLES FACE:VIEW:tex:LOOK:LENS:STYLE…`. Do `reference` first: the others take their depth and ears from it.

- The pictures stay out of the repository.
- No picture shows a true side view. The profiles, and the depth of the four line-up faces, are worked out from the one woman seen from two sides.

## The light version for the game

| Step | What it does |
|---|---|
| `light.py` | One shared head of 5,804 triangles for all five faces, with real lid rims, split lips, teeth and ears; every face blinks its own way and they share one jaw. Writes `light.npz` and the shared pictures (`her_0…4`: how much lighter or darker than her own skin each place is; `her_form`: relief, lips, baby hairs; `her_age`; `her_makeup`) |
| `tiles.py` | Pictures of a plait, a twist and ringlets, taken from full models of them |
| `hair.py` with `LIGHT=1` | The lines each braid follows, for the hairstyles in `guides/` |
| `try.py` | A studio picture of the light heads |
| `mean.py` | The average face, for what lies between the five |

`../hers.py` sets the heads on the game's body and mixes them into 12 young faces, four older ones and Favour's; `../styles.py` turns the lines into light hair; `../pack.py body:female pictures hair:f_` writes the files. Hats, glasses, earrings and scarves are fitted to the new heads by `hers.refit`.

- The skin tone is separate from the face: any face can have any tone.
- The bodies below the neck are still the older ones.
