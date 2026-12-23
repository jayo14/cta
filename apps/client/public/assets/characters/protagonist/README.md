# Protagonist models

`male.glb` and `female.glb` are built from CC0 MakeHuman data:

    pip install numpy pillow meshoptimizer
    python3 tools/characters/build_characters.py <ara3d-data assets dir> <out dir> protagonist/male protagonist/female

To use your own model, replace either file:

- **glTF binary (.glb), rigged with a humanoid skeleton.** STL files cannot be used: they have no skeleton, materials or UVs.
- No animations are needed. The game retargets its own clips onto your skeleton at load. Standard bone names (Mixamo `mixamorig:*`, Blender `.L/.R` or `_l/_r`, `DEF-*`) are recognised.
- Any scale. The model is normalised to 1.78 m tall.
- For outfit colours, name the clothes mesh `cloth` and give it a `_MASK` attribute (x = dyeable).
