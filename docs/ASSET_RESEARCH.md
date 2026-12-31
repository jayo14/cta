# CTA — Asset Research

Every licence line below was checked against the source's own licence page on 23 Dec 2026. If a source isn't listed, it wasn't checked; don't assume its licence.

## 1. Verified sources

| Source | What it offers | Licence (verified) | Licence page | Reachable from build container? |
|---|---|---|---|---|
| **Poly Haven** | HDRIs, PBR textures (up to 8k), some models | CC0, attribution not required | https://polyhaven.com/license | No: proxy blocks `polyhaven.com` / `dl.polyhaven.org` |
| **ambientCG** | PBR materials (bricks, pavers, metal sheet, plaster, dirt) | CC0 1.0 | https://docs.ambientcg.com/license/ | No: proxy blocks `ambientcg.com` |
| **Kenney** | Props, vehicles, UI, audio | CC0 ("public domain licensed") | https://kenney.nl/support | No (already vendored assets are in repo) |
| **Quaternius** | Characters, animation library, nature, vehicles, buildings | CC0 (stated per pack; existing vendored packs credited in `CREDITS.md`) | https://quaternius.com | No |
| **Wikimedia Commons: LASUSTECH category** | 15 photos of campus buildings, including Main Gate, Library Complex, School of Technology, ICT Centre | **CC BY-SA 4.0** (checked per file for Main Gate, Library, School of Technology, ICT Centre) | file pages linked in `WORLD_DESIGN.md` | Reference only |
| **OpenStreetMap** | Footprints, roads, landuse | ODbL 1.0 (already credited) | https://www.openstreetmap.org/copyright | Yes, via the GitHub Action |

### Not yet verified (check the licence on the asset page before downloading)
- **Sketchfab** sets the licence per model, from CC0 to CC-BY to "Standard". Filter by "Downloadable" plus licence, and record the exact licence of each model.
- **Freesound** sets the licence per sound (CC0, CC-BY, CC-BY-NC). CC-BY-NC is **not** acceptable if the game is ever monetised.
- **Mixamo**: Adobe's terms allow use of its characters and animations in projects, but not redistribution of the raw files. Read the current FAQ before relying on it.

## 2. Material shopping list (M1)

Download each at 2k and convert to 1k KTX2 for the web build. Use the search terms below on ambientCG or Poly Haven.

| Need | Search term | Target slot | Notes |
|---|---|---|---|
| Red face brick | "Bricks" (red, stretcher bond) | `brickBlock` walls | Matches the aerial photo's academic blocks |
| Interlocking pavers | "PavingStones" (zig-zag or "uni" pavers) | car parks, forecourts | |
| Corrugated / long-span metal | "CorrugatedSteel", "Metal sheet" | roofs (tint khaki, brown, blue) | One greyscale set, tinted per style |
| Painted plaster | "Plaster" | cream, white and grey walls | Tint per style |
| Laterite / red dirt | "Ground" (red soil) | road shoulders | |
| Asphalt | "Asphalt" | roads | Replace the procedural asphalt |
| Grass | "Grass" | landuse | |
| Concrete | "Concrete" | slab bands, kerbs | |
| HDRI | Poly Haven, "partly cloudy" midday + sunset | sky lighting and reflections | Use one 2k HDR for the env map |

**Until those hosts are reachable**, M1 uses improved procedural canvas textures (brick courses with mortar, pavers, ribbed metal) **with matching procedural normal maps**. They are tagged `placeholder:procedural` in `ASSET_MANIFEST.md` so they can be swapped later without code changes. The material slots are keyed by style.

## 3. Models shopping list

| Need | Candidate | Status |
|---|---|---|
| Male and female protagonists | **The user's own sculpts** | In use for the leads' faces. Delivered as STL; cleaned by `tools/characters/build_protagonists.py`, fitted by `tools/people/leads.py` |
| Danfo (yellow minibus) | Custom (Blender) or Sketchfab CC0/CC-BY | Procedural placeholder in use |
| Keke Napep | Custom (Blender) | Procedural placeholder in use |
| Statues (gate, library) | Photogrammetry on site, or Blender sculpt | Procedural placeholder |
| Polytank on a stand, generator, market umbrella, kiosk | Kenney/Quaternius or custom | To do |

## 4. Photogrammetry guide (for the user on campus)

1. Use a phone with a fixed exposure, an overcast day and no harsh shadows.
2. Walk around the object in 2–3 rings (low, mid, high), taking 60–150 photos with about 70 % overlap.
3. Process the photos in RealityScan (free) or Meshroom (free, open source).
4. Retopologise or decimate in Blender to ≤10k tris, and bake 2k albedo and normal maps.
5. Export a GLB (Y-up, metres) and send it, with a note of where it stands.

Photos of campus buildings taken by the user are **the user's own copyright**, so they can be used directly as textures for facades and signs.

## 5. Audio shopping list

| Need | Where | Licence to require |
|---|---|---|
| Campus ambience (crowd murmur, birds, distant traffic) | Freesound CC0 filter, or a field recording on campus | CC0 / own |
| Okada and keke engine loops | Freesound CC0, or record locally | CC0 / own |
| Danfo conductor calls, generator hum | Record locally (best authenticity) | own |
| Music (afrobeats/amapiano-style instrumental) | Commission, or a CC0 / royalty-free library with written terms | must allow game use |
| Footsteps (concrete, laterite, grass) | Kenney "Impact sounds" / Freesound CC0 | CC0 |

## Trees and hedges (31 December 2026)

What grows at the school was read off the owner's drone video: weeping mast trees and clipped yellow-green hedges along the roads at First Gate and ICT, a grove
of whistling pine left of the library walk and more round the art lawn, big dark round shade trees, tiered almond trees behind the workshops, palms, and bushes
clipped to balls. Size and habit of each kind:

| Kind | Used | Source |
|---|---|---|
| Whistling pine, *Casuarina equisetifolia* | 13 to 17.5 m; hanging green twigs 23 to 38 cm; open, feathery crown | [Agroforestree](https://apps.worldagroforestry.org/treedb2/speciesprofile.php?Spid=477), [FAO](https://www.fao.org/4/ai387e/AI387E09.htm), [NParks](https://nparks.gov.sg/florafaunaweb/flora/2/7/2793) |
| Weeping mast tree, *Polyalthia longifolia* 'Pendula' | 10.5 to 14.5 m, a narrow column; wavy leaves 11 to 31 cm | [NParks](https://www.nparks.gov.sg/florafaunaweb/flora/3/0/3079) |
| Tropical almond, *Terminalia catappa* | 8 to 10 m, branches in level tiers, a few red leaves | [University of Florida](https://ask.ifas.ufl.edu/publication/ST626) |
| Mango, ficus | crowns 8 to 12 m wide, leaves 12 to 20 cm | the video, by eye |

Which kind stands on which spot is ours, except for the groves and avenues named above. Leaves keep their share of gaps with distance by a grain fixed to the
picture; [GPU Gems 3, chapter 4](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch04.html) describes the problem.
