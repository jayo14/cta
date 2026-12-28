# Women's heads plotted from pictures

Heads built from nothing but reference pictures; no base mesh is used. The way of working was approved on 28 December 2026. The game does not use these heads yet.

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
- Still to do for the game: far fewer triangles (a head of box braids is 1.1 million, the afro 4 million), one shared set of face shapes, blinking and talking.
