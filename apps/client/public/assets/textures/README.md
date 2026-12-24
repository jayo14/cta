# PBR texture sets (optional)

The game draws every surface with a procedural texture (`src/render/MaterialLibrary.ts`). Put a real
texture set in a folder here and list it in `index.json`, and it replaces the procedural one at load time.

```
textures/
  index.json            {"pavers": ["color", "normal", "roughness"]}
  pavers/color.jpg      sRGB albedo
  pavers/normal.jpg     OpenGL-convention normal map (ambientCG "_NormalGL")
  pavers/roughness.jpg
```

Surfaces: `pavers`, `laterite`, `plaster`, `asphalt`, `paint`, `granite`, `bark`. `grass` and `soil` are read by
`src/world/Ground.ts` and `foliage/` by `src/world/Trees.ts` and `Ground.ts`; `tools/textures/build_textures.py` builds all but the first three. Suggested CC0 sources and search terms are in
`docs/ASSET_RESEARCH.md`; record whatever you add in `ASSET_MANIFEST.md`. Use 1k JPGs to keep the build small.
