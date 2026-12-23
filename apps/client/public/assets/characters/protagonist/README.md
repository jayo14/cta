# Protagonist models

`male.glb` and `female.glb` are built from the project owner's own sculpts (one binary STL each, 500,000 triangles):

    pip install numpy scipy pillow meshoptimizer xatlas
    python3 tools/characters/build_protagonists.py male path/to/male.stl <out>/male.glb
    python3 tools/characters/build_protagonists.py female path/to/female.stl <out>/female.glb

An STL holds only a surface, so everything else is made by that script: the skeleton and skin weights, the split into skin, hair,
shirt, lower garment and shoes, the colours, the eyes, brows and lips, the UVs, and a normal map baked from the full sculpt.
Each result is 26,000 triangles with two 2048 px textures. The STLs are not in the repository (25 MB each).

Known limits: no finger bones, no blinking or facial movement, and the skirt follows the thighs rather than moving as cloth.

To use another model, replace either file:

- **glTF binary (.glb), rigged with a humanoid skeleton.** A GLB with no `skins` entry has no rig, whatever its file name says.
- No animations are needed. The game retargets its own clips onto your skeleton at load. Standard bone names (Mixamo `mixamorig:*`, Blender `.L/.R` or `_l/_r`, `DEF-*`) are recognised.
- Any scale. The game sets the height: 1.78 m for the male, 1.68 m for the female.
- For outfit colours, name the clothes mesh `cloth` and give it a `_MASK` attribute (x = dyeable). Put `skin` in the name of meshes that must keep their colour.
