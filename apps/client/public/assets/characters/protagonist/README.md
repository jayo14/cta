# Protagonist models

Drop the two player models here:

- `male.glb`
- `female.glb`

Requirements:

- **glTF binary (.glb), rigged with a humanoid skeleton.** STL files cannot be used: they have no skeleton, materials or UVs.
- No animations are needed. The game retargets its own 46 clips onto your skeleton at load. Standard bone names (Mixamo `mixamorig:*`, Blender `.L/.R` or `_l/_r`, `DEF-*`) are recognised.
- Any scale. The model is normalised to 1.78 m tall.
- To rig a static mesh for free: upload it to Mixamo (auto-rigger), download it as FBX, then convert it to GLB in Blender (File → Export → glTF 2.0).

Until these files exist, the game falls back to the Quaternius `man_Casual2` and `woman_Casual` characters.
