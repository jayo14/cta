# CTA — Asset Manifest

**Status legend**
- **integrated**: in the repo and used by the game
- **researched**: source and licence verified, not downloaded yet
- **manual-download**: needs a person to download it (the build container cannot reach the host)
- **placeholder**: a stand-in in use; to be replaced
- **custom**: made for this project (procedural code or owner-supplied)

Triangle counts were measured from the GLB files in this repo. Texture "—" means the asset has vertex or flat material colours and no image texture.

## Integrated

| Asset | Purpose | Source | Licence | Format | Location | Texture | Tris | Modifications | Status |
|---|---|---|---|---|---|---|---|---|---|
| Campus OSM extract | Roads, footprints, landuse, campus outline | OpenStreetMap via Overpass (`tools/fetch-osm.mjs`, `.github/workflows/fetch-osm.yml`) | ODbL 1.0, credited on the start menu | JSON (local metres) | `apps/client/public/data/campus-osm.json` | — | — | Projected to local metres around lat 6.6406, lon 3.5275 | integrated |
| Open Buildings extract | Building footprints missing from OSM (2,743 added, 213 on campus) | Google Open Buildings v3, https://sites.research.google/open-buildings/ (`tools/fetch-open-buildings.py`) | ODbL 1.0 (or CC BY 4.0), credited on the start menu | JSON (local metres), 0.97 MB | `apps/client/public/data/campus-openbuildings.json` | — | — | Confidence ≥0.7; gap-filled against OSM at load | integrated |
| PavingStones152 (1K JPG) | Red/buff brick pavers, School of Technology forecourt | ambientCG, https://ambientcg.com/a/PavingStones152 | CC0 1.0 | color, normal (GL), roughness JPG, 564 KB | `apps/client/public/assets/textures/pavers/` | — | 1 surface material | Warmed with `upgradeTint`; procedural fallback if removed | integrated |
| Ground109 (1K JPG) | Laterite shoulders at the main gate | ambientCG, https://ambientcg.com/a/Ground109 | CC0 1.0 | color, normal (GL), roughness JPG, 660 KB | `apps/client/public/assets/textures/laterite/` | — | 1 surface material | Tinted towards laterite red; procedural fallback if removed | integrated |
| Asphalt031 (1K JPG) | Carriageway and junctions (replaces Asphalt 033) | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/asphalt/` | — | shared surface material | procedural fallback if removed | integrated |
| Grass004 (1K JPG) | Open ground | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/grass/` | — | shared surface material | procedural fallback if removed | integrated |
| Ground103 (1K JPG) | Bare laterite where the ground is worn | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/soil/` | — | shared surface material | required: no procedural fallback | integrated |
| Granite002A (1K JPG) | West Gate 1 columns (cut into 60 x 30 cm panels) | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/granite/` | — | shared surface material | procedural fallback if removed | integrated |
| PaintedPlaster017 (1K JPG) | Painted walls and gate structures | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/paint/` | — | shared surface material | procedural fallback if removed | integrated |
| Bark012 (1K JPG) | Tree trunks | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/bark/` | — | shared surface material | procedural fallback if removed | integrated |
| LeafSet005, LeafSet023, Foliage001 (1K JPG) | Leaf, frond and grass cards | ambientCG, https://ambientcg.com | CC0 1.0 | built by `tools/textures/build_textures.py` | `apps/client/public/assets/textures/foliage/` | — | shared surface material | required: no procedural fallback | integrated |
| Building labels | Names and roles for footprints | Hand-authored | own | JSON | `apps/client/public/data/campus-places.json` | — | — | **Mostly unverified guesses**; see `docs/WORLD_DESIGN.md` §2 | placeholder |
| People: 2 bodies, 35 faces, 88 garments, 41 hairstyles, 13 kinds of shoes, headwear, jewellery, 41 patterns and prints | Everybody in the game, the two leads included | Bodies and the men's face shapes from MakeHuman (CC0); the women's heads plotted from the owner's reference pictures (kept out of the repository); the rest made by `tools/people` | CC0 / own | packed arrays (`.bin`, gzip), WebP | `public/assets/people/` | 512 px per garment, 1024 px per face | full, middle and far version of each; a person is about 1.1k triangles far away | Put together at run time (`src/people/`) | integrated |
| Universal Animation Library | Every humanoid animation | Quaternius (glTF conversion by J-Ponzo) | CC0 | glTF + bin (3.9 MB) | `public/assets/anim/` | — | — | Retargeted at runtime (`anim/Retarget.ts`) | integrated |
| Mesh2Motion library, 53 clips | Climbing, vaulting, sidesteps, fighting, dodging, getting up, phone calls, waving | Mesh2Motion (github.com/Mesh2Motion/mesh2motion-app) | CC0 | glb (0.8 MB) | `public/assets/anim/moves.glb` | — | — | — | Picked and trimmed by `tools/motion/pack.mjs` from `tools/motion/list.json`; retargeted like the others |
| Radio: 24 songs, 8 idents | The stations of the car radio | Own, by `tools/radio` | own (instruments MIT and CC0, see CREDITS.md) | Ogg Opus 48 kbit/s (21 MB, loaded one song at a time) | `public/assets/radio/` | — | — | — | `core/Radio.ts`; list in `public/data/radio.json`; more with `tools/radio/add.py` |
| Trees: CommonTree 1–3, PalmTree 1–4 | Shade trees, palms | Quaternius | CC0 | GLB | `public/assets/nature/` | — | 1.0k–2.95k each | Instanced | integrated (**over the triangle budget at scale; LOD needed**) |
| Bushes, flowers, grass, plants, rocks | Ground cover | Quaternius | CC0 | GLB | `public/assets/nature/` | — | 70–600 | Instanced | integrated |
| Street props: streetlights, signs, bins, crate, chair, table, fence, traffic light | Street dressing | Kenney, https://kenney.nl | CC0 | GLB | `public/assets/props/` | — | 216–2,486 | Instanced | integrated |
| 8 sound effects | Engines, footsteps, impacts, ambience | Kenney | CC0 | OGG | `public/assets/audio/` | — | — | None | integrated |
| `loading.ogg`, `mission-passed.ogg` | Loading theme (18.5 s seamless loop, −18 LUFS) and mission-passed sting (7 s), both cut from “Golden Hour in the Courtyard” | Supplied by the project owner, theirs to use | own | OGG (416 KB + 129 KB) | `public/assets/audio/` | — | — | None | `core/Soundtrack.ts`; silent if the files are missing |
| `ident.ogg` | Sound of the studio logo | Synthesised in code for this project, no samples | own | OGG | `public/assets/audio/` | — | — | None | integrated |
| Camry 2002-06 "Big Daddy" | Vehicles | Luigi (`.claude/skills/luigi/cars/camry-2002`), from a public domain photo by IFCAR | own | GLB, full + parked + far | `public/assets/vehicles/` | none | 45,234 / 9,273 / 1,148 | Metres, chassis origin | integrated; rear guessed, needs a photo |
| Toyota Highlander 2004-07 | Vehicles | Luigi (`.claude/skills/luigi/cars/highlander-2004`), from the photographs and tape measurements in a US government crash-test report (NHTSA test 4957, report TR-P24003-04-NC) | own | GLB, full + parked + far | `public/assets/vehicles/highlander{,_parked,_far}.glb` | none | 57,870 / 10,460 / 1,154 | Metres, chassis origin | integrated |
| Toyota Highlander 2008-10 | Vehicles | Luigi (`.claude/skills/luigi/cars/highlander-2008`), from the photographs and tape measurements in a US government crash-test report (NHTSA test 6192, report NCAPSIDE-MGA-2008-005) | own | GLB, full + parked + far | `public/assets/vehicles/highlander08*.glb` | none | 55,196 / 10,487 / 1,246 | Metres, chassis origin | integrated |
| The owner's original sculpts: `male.stl`, `female.stl`, `male-rigged.zip` | Source of both leads | Made by the project owner with Meshy | CC BY 4.0 | STL, zipped GLB | `originals/characters/` | none | 500,000 each | None, as uploaded | source files, not loaded by the game |
| `keke.glb`, `keke_far.glb` | Vehicles | Built by Luigi (`.claude/skills/luigi/cars/keke-tvs-king/`) from measurements of factory pictures (pictures not included) | own | code | — | — | 44,658 / 7,910 | — | TVS King in campus livery; numbers and plates are made up |
| `okada.glb`, `okada_far.glb` | Vehicles | Built by Luigi (`.claude/skills/luigi/cars/okada-hlx/`) from measurements of factory pictures (pictures not included) | own | code | — | — | 25,234 / 4,520 | full within 24 m | TVS HLX 125; no maker's mark, blank plates |
| `korope.glb` | Vehicles | Built by Luigi (`.claude/skills/luigi/cars/every-1999/`) from measurements of a dealer's photos (photos not included) and factory dimensions | own | GLB, full only | `public/assets/vehicles/korope.glb` | none | 44,048 | Metres, chassis origin | Suzuki Every van in campus blue and grey; plates are made up, badge is plain |
| `wreck.glb` | Vehicles | Built by Luigi (`.claude/skills/luigi/wreck/`) after looking at photographs of burnt-out cars (none included) | own | GLB, full only | `public/assets/vehicles/wreck.glb` | 1K colour, 1K normal | 14,990 | Metres, ground at y 0 | The one burnt shell every exploded vehicle turns into; no make or type in particular |
| Bags: PONESU Slim, Campus and Cargo, IKO handmade leather, leather tote | Props | Luigi (`.claude/skills/luigi/bags`), modelled by eye after bags on sale in Lagos (shop photos not included); own marks and own print | own | GLB, full + lite; straps are fitted in the game (`actors/Bags.ts`) | `public/assets/bags/` | none | 2,380–24,540 / 116–600 | Metres | integrated |
| Laptops: MangoBook Pro 14, EX EliteBuk 840, TinkaPad T14 | Props | Luigi (`.claude/skills/luigi/laptops`), from the makers' published sizes of the MacBook Pro 14 (2021), EliteBook 840 G8 and ThinkPad T14 Gen 2; own marks | own | GLB: base, lid, closed | `public/assets/laptops/` | none | 3,800–6,028 open / 1,218–1,632 closed | Metres | integrated |
| Danfo mesh; fallback keke and saloon | Vehicles | Procedural (`vehicles/VehicleModels.ts`) | own | code | — | — | <2k | — | custom, placeholder |
| Facade, asphalt, road, ground, zinc, concrete and sign textures | Buildings and roads | Procedural canvas (`world/Textures.ts`) | own | runtime canvas | — | 256–1024 px | — | — | custom, placeholder (to be replaced by PBR sets) |
| Main gate complex: piers and fascia, gatehouse, tower with spire and mast, kiosk, statue-and-flags island, laterite shoulders | Landmark | Procedural, modelled from the user's gate photo (`world/MainGate.ts`) | own | code | — | canvas (fascia, flags, plaster, laterite) | ~6k | Merged by material at load | custom (M1) |
| Perimeter wall, white posts and blue coping | Campus edge | Procedural (`world/CampusGate.ts`) | own | code | — | canvas | per segment | — | custom (M1) |
| Library Complex: clock tower with live hands, canopy sign, seated-reader statue, hedges, palms | Landmark | Procedural, modelled from the user's library photo (`world/Library.ts`) | own | code | — | canvas (clock face, sign, plaster) | ~4k | Merged by material; the clock hands are kept separate | custom (M1) |
| LASUSTECH facade and roof set: red face-brick with ribbon windows, grey with blue fins, long-span roofing | Academic blocks | Procedural canvas (`world/Textures.ts`: `brickFacade`, `longSpanTexture`, `libraryGrey`) | own | runtime canvas | — | 256 px | — | Roof sheet tinted per style | custom (M1) |
| Hostel room | Interior | Procedural (`world/HostelRoom.ts`) | own | code | — | canvas | ~3k | — | custom |
| Club and pistol meshes | Weapons | Procedural (`gameplay/WeaponMeshes.ts`, `actors/Player.ts`) | own | code | — | — | <500 | — | custom |

## Researched, waiting for download

The build container's network proxy blocks these hosts. A person can download them, or the hosts can be allowed for this environment.

| Asset | Purpose | Source | Licence | Download instructions | Target format and location | Texture budget | Status |
|---|---|---|---|---|---|---|---|
| Red brick PBR set | `brickBlock` walls | ambientCG (search "Bricks", red stretcher bond) | CC0 1.0 | Download the 2K-JPG zip; keep Color, NormalGL and Roughness | KTX2 1k → `public/assets/materials/brick_red/` | 1k | researched, manual-download |
| Interlocking pavers PBR | Car parks, forecourts | ambientCG ("PavingStones") | CC0 1.0 | 2K-JPG; Color, NormalGL, Roughness | `public/assets/materials/pavers/` | 1k | researched, manual-download |
| Corrugated metal PBR | Long-span roofs | ambientCG ("CorrugatedSteel") | CC0 1.0 | 2K-JPG; greyscale albedo tinted per style | `public/assets/materials/metal_sheet/` | 1k | researched, manual-download |
| Plaster PBR | Rendered walls | ambientCG ("Plaster") | CC0 1.0 | 2K-JPG | `public/assets/materials/plaster/` | 1k | researched, manual-download |
| Red soil / laterite | Road shoulders | ambientCG / Poly Haven ("red soil", "dirt") | CC0 | 2K | `public/assets/materials/laterite/` | 1k | researched, manual-download |
| Sky HDRI (midday and sunset) | Environment lighting | Poly Haven | CC0 | 2k `.hdr` | `public/assets/hdri/` | 2k equirect | researched, manual-download |

## Reference only (not shipped)

| Asset | Use | Source | Licence |
|---|---|---|---|
| User photos: aerial view, main gate, library (supplied in chat) | Visual reference for modelling | Project owner | Owner's |
| Commons: Main Gate (2 Jun 2023, by Ei'eke) | Reference | https://commons.wikimedia.org/wiki/File:Lagos_State_University_of_Science_and_Technology_Main_Gate.jpg | CC BY-SA 4.0 |
| Commons: Library Complex (21 Dec 2021, by Abiolakintrunde) | Reference | https://commons.wikimedia.org/wiki/File:LASPOTECH_LIBRARY_COMPLEX.jpg | CC BY-SA 4.0 |
| Commons: School of Technology admin block (22 Dec 2021, by Abiolakintrunde) | Reference | https://commons.wikimedia.org/wiki/File:School_of_technology,_Laspotech.jpg | CC BY-SA 4.0 |
| Commons: ICT Centre (Nov 2021, by Official alade) | Reference | https://commons.wikimedia.org/wiki/File:ICT_center_of_LASPOTECH.jpg | CC BY-SA 4.0 |

## Waiting on the project owner

| Asset | Purpose | Requirements | Status |
|---|---|---|---|
| Dare | Player character | `tools/people/leads/male.glb` (from the owner's STL, by `tools/characters/build_protagonists.py`) gives the face; body and clothes are the same as everybody's | done |
| Favour | Player character | head plotted from the owner's close-up reference picture (`tools/people/plotted`); body and clothes are the same as everybody's | done |
| On-site photos for photogrammetry: gate statue, library statue | Landmark props | 60–150 photos each; see `docs/ASSET_RESEARCH.md` §4 | not started |
| Building identification | Correct names for footprints | Mark them on the map, or use `?placeedit` once built | not started |
