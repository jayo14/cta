# Women's heads plotted from pictures

Heads built from nothing but reference pictures; no base mesh is used. The way of working was approved on 28 December 2026. The game does not use these heads yet.

| Step | What it does |
|---|---|
| `lm.py`, `lm4.py` | Plot 478 points on each picture: the first woman from the front and three-quarter, the four of the line-up (Oval Classic, Heart-Shaped, Sleek Almond, Soft Round) from the front |
| `solve.py` | Where those points are in 3D |
| `head.py` | The skin as one surface through the points, with skull and neck |
| `skin.py` | The skin picture; what no picture shows is worked out from the front of the face |
| `parts.py` | Eyes, lashes, ears, braids, head wrap, tee |
| `shot.py` | A studio picture with Blender |
| `match.py` | Compares the render with the picture and corrects the skin; run twice |
| `check.py` | Plots the points again on the render and gives the difference in millimetres |

`PLOT=folder ./run.sh shape FACE…`, then `skin FACE…`, then `shots WIDTH SAMPLES FACE:VIEW:tex…`. Do `reference` first: the others take their depth and ears from it.

- The pictures stay out of the repository.
- No picture shows a true side view. The profiles, and the depth of the four line-up faces, are worked out from the one woman seen from two sides.
- Still to do for the game: far fewer triangles (the braids alone are hundreds of thousands), one shared set of face shapes, blinking and talking.
