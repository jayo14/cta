# Original character models

The project owner's own models, exactly as uploaded (made with [Meshy](https://www.meshy.ai) from their own images; CC BY 4.0, see `CREDITS.md`). The game does not load these; it loads the versions built from them.

| File | What it is | Game version |
|---|---|---|
| `male.stl` | Male sculpt, 500,000 triangles | `apps/client/public/assets/characters/protagonist/male.glb` |
| `female.stl` | Female sculpt, 500,000 triangles | `apps/client/public/assets/characters/protagonist/female.glb` |
| `male-rigged.zip` | `male-rigged.glb` (247 MB, zipped because GitHub refuses files over 100 MB) | not used: see below |

`male-rigged.glb` has no rig: no skeleton, skin weights, textures or animations. It holds the same 500,000 triangles as `male.stl`.

An STL is a bare grey surface, so the game versions are these sculpts cut down to 26,000 triangles, with a skeleton, colours, eyes and a normal map of the full detail added:

    pip install numpy scipy pillow meshoptimizer xatlas
    python3 tools/characters/build_protagonists.py male originals/characters/male.stl apps/client/public/assets/characters/protagonist/male.glb
    python3 tools/characters/build_protagonists.py female originals/characters/female.stl apps/client/public/assets/characters/protagonist/female.glb

Check the files with `sha256sum -c SHA256SUMS` (unzip `male-rigged.zip` first).
