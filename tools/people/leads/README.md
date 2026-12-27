# The leads' own faces

`male.glb` and `female.glb` hold the project owner's sculpts, made from images with Meshy (originals and terms in
`originals/characters/` and `CREDITS.md`), cleaned, rigged and coloured by `tools/characters/build_protagonists.py`:

    pip install numpy scipy pillow meshoptimizer xatlas
    python3 tools/characters/build_protagonists.py male originals/characters/male.stl tools/people/leads/male.glb
    python3 tools/characters/build_protagonists.py female originals/characters/female.stl tools/people/leads/female.glb

They are not loaded by the game. `tools/people/leads.py` wraps the game's own head onto each sculpt (0.3 mm away on
average over the face) and `pack.py` stores the result as one more face, so Dare and Favour look like the sculpts and still
blink, talk, change their hair and wear everything the campus wears.

To change a lead: replace the sculpt, run the lines above (`FIGURES` in that script holds positions measured on each
sculpt), measure the corners of the eyes and the mouth again (`MARKS` in `leads.py`), then `pack.py body:`.
