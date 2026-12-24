# Protagonist models

`male.glb` and `female.glb` are built from the project owner's sculpts, made from images with Meshy (one binary STL each, 500,000 triangles; terms in `CREDITS.md`):

    pip install numpy scipy pillow meshoptimizer xatlas
    python3 tools/characters/build_protagonists.py male originals/characters/male.stl <out>/male.glb
    python3 tools/characters/build_protagonists.py female originals/characters/female.stl <out>/female.glb

An STL holds only a surface, so everything else is made by that script: the skeleton and skin weights, the split into skin, hair,
shirt, lower garment and shoes, the colours, the eyes, brows and lips, the UVs, and a normal map baked from the full sculpt.
Clothes are painted one pale grey, and a mask in the glTF occlusion slot says which texels are shirt (red), lower garment (green),
shoes (blue) and eyes (white); `src/actors/Dye.ts` turns that into the outfits in `src/gameplay/Wardrobe.ts`. Extra bones (`hem`,
`skirt_front`, `skirt_back`, `braids`) carry loose cloth and hair, swung by `src/anim/Sway.ts`.
Each result is 26,000 triangles with 2048 px textures. The original sculpts are in `originals/characters/`.

Known limits: no finger bones, no blinking or facial movement. The skirt is two swinging panels, not simulated cloth: dark slivers of its lining can show from low angles in a stride.

To use another model, replace either file:

- **glTF binary (.glb), rigged with a humanoid skeleton.** A GLB with no `skins` entry has no rig, whatever its file name says.
- No animations are needed. The game retargets its own clips onto your skeleton at load. Standard bone names (Mixamo `mixamorig:*`, Blender `.L/.R` or `_l/_r`, `DEF-*`) are recognised.
- Any scale. The game sets the height: 1.78 m for the male, 1.68 m for the female.
- For the full outfits, supply the mask described above. For a plain shirt recolour instead, name the clothes mesh `cloth` and give it a `_MASK` attribute (x = dyeable). Put `skin` in the name of meshes that must keep their colour.
