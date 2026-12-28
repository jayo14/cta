# Women's heads plotted from pictures

A head built from nothing but reference pictures: no base mesh is used. This is a trial of one head, waiting for approval; the game does not use it yet.

Order: `lm.py` (plots 478 points on the front and three-quarter pictures) → `solve.py` (their places in 3D, from both pictures together) → `head.py` (the skin surface through those points, skull and neck) → `tex.py` (skin from the pictures) → `shot.py` (Blender render; `eyes.py` and `parts.py` make eyes, lashes, ears, braids and shirt) → `cal.py` (compares the render with the picture, in millimetres and in colour).

- The pictures stay out of the repository. `PLOT` names the working folder and `PICTURES` the folder with the pictures.
- No picture shows a true side view, so the profile and the back of the head are worked out, not measured.
- Still to do before the game can use it: fewer triangles (the braids alone are 370,000), and a rig for blinking and talking.
