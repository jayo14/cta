# CTA — World Design: Recreating LASUSTECH Ikorodu

**Goal:** a student who has walked the campus should recognise where they are within seconds. Fidelity matters more than size.

## 1. Verified facts (with sources)

| Fact | Source |
|---|---|
| Official name: Lagos State University of Science and Technology (LASUSTECH). Formerly Lagos State College of Science and Technology (LACOSTECH), then Lagos State Polytechnic (LASPOTECH); it became a university in February 2022. | [Wikipedia](https://en.wikipedia.org/wiki/Lagos_State_University_of_Science_and_Technology) |
| Main campus at Ikorodu. Address on the official site: "Km 4, Itokin Road, Ikorodu"; on the library site: "KM 4, Ishagamu Road, Ikorodu". Other campuses at Isolo and Surulere. | [lasustech.edu.ng/academics.php](https://www.lasustech.edu.ng/academics.php), [library.lasustech.edu.ng](https://library.lasustech.edu.ng/) |
| School colours: **red and blue**. | Wikipedia infobox |
| Five colleges: Agriculture; Applied Social Sciences; Basic Sciences; Engineering and Technology; Environmental Design and Technology. | [lasustech.edu.ng/academics.php](https://www.lasustech.edu.ng/academics.php) |
| Named structures with Commons photos: Main Gate; Laspotech Library Complex; School of Technology (administrative block); Department of Computer Engineering; School of Environmental Studies; ICT Centre; Estate Management Department; Departments of Civil, Mechanical and Mechatronics Engineering; "Adminblocks". | [Commons category](https://commons.wikimedia.org/wiki/Category:Lagos_State_University_of_Science_and_Technology) |
| An "ICT Building, LASUSTECH Huawei Centre" exists. It is named as an event venue. | [lasustech.edu.ng](https://lasustech.edu.ng/) |
| The OSM campus outline (way 746264215) is still tagged "Lagos State Polytechnic". It covers about 2.3 × 1.9 km. | `public/data/campus-osm.json` |
| OSM building names on campus: only "School of Technology" (way 778598780) and "Petroleum Technology Development Fund" (way 778598791). | same |
| OSM campus content: 230 building footprints (53 tagged `house`), 51 road ways totalling 34 km (34 service, 8 residential, 5 unclassified), and 10 gate nodes in the area. | same |

### Primary visual references

Three photos supplied by the user in this session (aerial, main gate and library) are the primary references for the look of the campus. A photo carries more authority than any web text.

The Commons photos above are **CC BY-SA 4.0**. We may use them as *reference*, since looking at a photo while modelling is not redistribution. We must **not** ship them as textures unless we accept ShareAlike for the derived texture and credit the author.

## 2. Unverified, and needing a local's correction

**Style mix:** campus academic blocks are assigned red-brick (55%), cream/brown (25%) or white/blue (20%) by a stable hash of the OSM id. This mix comes from the one aerial photo. The style of any particular building is not known.

`public/data/campus-places.json` names 40 buildings. Each entry says how sure the name is (`sure`: known, likely, guess, or invented for the game) and why (`about`). The owner's drone video settled most of them, because it flies past the lettering on the buildings; a photograph or the school's press settled others. The rest are guesses from size, position and what is known to stand nearby, and are marked so.

**Labelling tool (built):** open the game with `?placeedit`, walk or drive to a building, aim the centre dot at it and press **B**. A form sets the name, role, floors and facade style. Edits are saved in the browser and applied on reload. **Export JSON** downloads a complete `campus-places.json` to copy into `apps/client/public/data/` and commit. Open Buildings footprints have ids like `ob:6FR4…` and can be labelled the same way.
**Campus life (M4) assumptions, not verified:**
- Lectures change on the hour from 08:00 to 17:00. The real LASUSTECH timetable is not known; adjust `src/gameplay/CampusSchedule.ts` if a student says otherwise.
- The okada park sits just outside the main gate. Its position, and whether okadas still operate there under Lagos State's commercial motorcycle restrictions, needs a local's confirmation.
- The cafeteria kiosks, gate traders (pure water, snacks) and prices (₦50 sachet water up to ₦500 suya) are typical of Lagos campuses, not observed at LASUSTECH.
- Car-park contents are generated: the three OSM `amenity=parking` areas are filled to about half with bays laid along each lot's longest edge.
- Until then, the in-game signage for unverified buildings is kept generic ("COLLEGE OF …" fascia only where confirmed).

### Building footprints: OSM + Google Open Buildings

OSM's buildings here were last drawn in 2022 and 2023, although the file itself was downloaded in December 2026. `tools/fetch-open-buildings.py` streams Google Open Buildings v3 (model-detected from satellite imagery up to 2023; licensed ODbL or CC BY 4.0) for the same bounding box. At load, `world/Footprints.ts:gapFill` adds every detected footprint that OSM lacks; OSM wins wherever the two overlap by more than 30%. Measured on this area:
- The two datasets agree to within ~0.1 m (median centroid offset over 3,078 matched pairs), so no re-alignment is needed.
- In the campus, OSM has 215 buildings and Open Buildings 454. **213 detected footprints were added on campus** and 2,743 in total (after dropping any on a mapped road).
- Only 12 OSM campus buildings have no detected match. They may be demolished, or simply missed by the model; they are kept.
- Open Buildings has no names, heights or types. Floors stay estimated from footprint area until labelled.

### What has changed since: `campus-2026.json`

Neither source shows the school as it stands now, so `public/data/campus-2026.json` is laid over them at load (`world/CampusUpdate.ts`). It moves the school's boundary, adds 32 buildings, 4 roads, yards, car parks and courts, removes 36 footprints that are gone or never were, says which roads are laterite and which are laid with blocks, and gives 566 buildings the roof colour seen from space and a number of floors. The in-game map is drawn from the same data. Where it comes from:

| Source | Used for | Terms |
|---|---|---|
| Copernicus Sentinel-2, mean of 10, 12, 15 and 20 December 2026, against 1 January 2018 and January 2019 | New buildings and roads, roof colours, road surfaces, the landing circle and the courts | Free; credit "Contains modified Copernicus Sentinel data 2026" |
| Google Open Buildings 2.5D Temporal, 2016 to 2023 | Heights, footprints that are gone, buildings younger than the map | CC BY 4.0 |
| The owner's drone video (about 2022) and outline (KML) | Names, walls, colours, floors, courts, the north side of the land | The owner's own |
| School press and newspapers, 2022 to 2026 | What has been opened and what is still being built | Read only |

How exact it is: a Sentinel-2 pixel is 10 m wide, so the walls of a building younger than mid-2023 may be 3 to 5 m out, and its floors are a guess. The boundary towards the factories in the east is a guess too. Corrections: change the JSON file; `__tests__/campusupdate.test.ts` then checks that no building stands on a road or on another, that new roads join the old ones, and that every place in the story exists.

**Checked again on 31 December 2026** against [Overture Maps](https://docs.overturemaps.org/guides/buildings), release 2026-12-16, which joins OpenStreetMap, Google, Microsoft and
Esri footprints. It has 464 buildings on campus; the game had 477. Of its buildings that the game lacked, 12 were 110 m² or larger. Three of those had been removed on purpose. Three were the
tennis, basketball and volleyball courts, which Microsoft's model takes for roofs. Two are trees on Sentinel-2 pictures of 12, 20 and 30 December, and two (180 and 113 m²) are too
faint there to be sure of. Two were real and are in now: `n:second-gate-hall` and `n:staff-annex`. So no open source shows the buildings the owner misses; only somebody who
knows the school can name them. `docs/reference/campus-check.html` is for that: open it in a browser, click, compare, note.

**Not usable: Google Maps / Google Earth.** The Google Maps Platform Terms (§3.2.3) forbid exporting or caching Maps content and "creat[ing] content based on Google Maps Content", for example tracing building outlines from satellite imagery or building 3D models from its imagery. Google Maps can be used as a personal *visual reference* while labelling, but nothing may be copied or traced from it into the game.

### The map on the screen

The map (M) and the corner map are drawn by the same code (`ui/MapSheet.ts`) from the data above, so they always agree with the world. They follow what the GTA games do: dark plain ground, grey roads whose thickness tells their class, white signs, and colour only for you, your own target (purple) and your mission (gold).

- It is **cut out** along the school's boundary, plus the student streets outside First Gate (`streets` in `campus-regions.json`). The town beyond is still there to walk and drive through; its roads show faintly on the corner map, and on the big one only while you are out there.
- **Names**: 34 areas and the streets, each marked `known`, `likely` or `guess` with the reason in `campus-regions.json`. Correct them in the game with `?placeedit` and the B key.
- **Two targets** at once: a click sets your own, which goes away when you get there; the mission's stays. Each has its own route (`core/Guide.ts`).
- **Legend** on the left: only the signs that are on the map now. A click on a row jumps to the nearest place of that kind.
- Areas stay **dark** until somebody from there shows you round (`unseen` in `gameplay/People.ts`). Your own college is open from the first day.
- No private business is named.

## 3. Architectural language, from the photos

| Style ID | Where seen | Walls | Roof | Openings | Notes |
|---|---|---|---|---|---|
| `brickBlock` | Aerial: the majority of academic blocks | Red face-brick, with exposed concrete slab bands at each floor | Long-span khaki/beige metal sheet, low pitch, with a **raised clerestory ridge** | Ribbon windows with aluminium frames, horizontal | 2–3 storeys; long, rectangular plans |
| `creamBlock` | Aerial | Cream/yellow render | Brown long-span sheet, hip or gable | Louvre windows with burglar bars | Older 1–2 storey blocks |
| `whiteBlue` | Aerial | White render | **Blue** long-span sheet | Aluminium sliding windows | Newer blocks |
| `redRoof` | Aerial: a single building | – | Red tile or sheet | – | Use once, as a landmark |
| `libraryGrey` | Drone video, library photo | Grey render | Long-span sheet, low hips | **Three floors of perforated screen blocks** between white bands, dark glazing below | Notched front with a folded canopy, planters, flags, lattice mast and a covered walk to the car park |
| `techGrey` | Drone video | Grey-white render, stained | Pale-blue long-span sheet | In every bay a wide and a narrow window with slits over them | Pale-blue piers between the bays, open galleries at the ends |
| `gateBlue` | Gate photo | Light blue and white | Flat | – | Fascia: "LAGOS STATE UNIVERSITY OF SCIENCE AND TECHNOLOGY" |

### Ground materials
- **Interlocking concrete pavers** (grey and red, herringbone or zig-zag) in car parks and forecourts.
- **Laterite**: orange-red dirt on road shoulders and unpaved paths.
- Asphalt with worn edges; no kerbs on many service roads.
- Mown grass, with bare patches along desire paths.

### Furniture
Concrete bollards, street lamps (single and double arm), a blue-and-white perimeter wall with dark infill panels, sign posts, overhead power lines, generator houses and water tanks (polytanks on steel stands).

## 4. Landmarks, in priority order

| # | Landmark | Reference | Build method | Status |
|---|---|---|---|---|
| 1a | **West Gate 1** ("first gate"): blue fascia with raised lettering, granite columns, painted soffit, six curved ribs, slate block with crest, arched steel trusses | Owner's photograph | `WestGate.ts` | **Built** at OSM gate node (-1063, -630), where the game starts. The owner confirms it is the southern of the two Sagamu Road gates. Dimensions are estimated from the photo |
| 1b | **Tower gate**: gatehouse between the carriageways, white tower with blue spire, kiosk, seated statue, flags, blue walls | Owner's drone video | `EastGate.ts` | **Built** at (1055.6, 611.4), the only gate where OSM maps two one-way carriageways side by side, as the video shows. The owner confirms the east entrance is the one with the tower and statue |
| 2 | **Library Complex**: perforated screens, folded canopy, planters, flags, mast, covered walk | Owner's drone video, Commons "LASPOTECH LIBRARY COMPLEX" | `Library.ts` on the `Site.ts` kit | **Built** on OSM way 746264218. The video shows it there; the earlier clock tower was invented and is gone |
| 3 | **School of Technology**: gabled front with the blue board and two crests, arched louvres, open stair ends, the porch lettered ADMIN BLOCK, ribbed three-storey wings with open galleries, dancers in bronze, the block-paved car park with the landing circle | Owner's drone video, Commons photo, newspaper drone photo of March 2024 | `SchoolOfTech.ts` on `Site.ts` and `Masonry.ts`, wall style `techGrey` | **Built** on OSM way 778598780 |
| 3b | **Senate Building**: eight-sided glass hall between two three-storey wings, deep canopy, forecourt with a round flower bed | Newspaper photos of the building site (2022), architect's picture, Sentinel-2 | `Senate.ts` | **Built** at (219, -430). The finished colours are partly a guess |
| 3c | **Courts**: basketball, volleyball, two tennis courts | Owner's drone video, Sentinel-2 | `Courts.ts` | **Built**. The basketball court is not on any map; its place is right to about 4 m |
| 4 | **ICT Centre**: red and cream, parapet with two white lines, strips of glass, barred window over a white porch, island, mast | Owner's drone video | `IctCentre.ts` | **Built** on OSM way 778598790 |
| 4b | **700-seat auditorium**: broken stone, rust band, steps to dark doors, eight-sided panels, red roof with pale hips | Owner's drone video | `Auditorium.ts` | **Built** on 746264217 |
| 4c | **Business Administration** and the block like it: open galleries, painted balconies, a wedge with a pointed roof | Owner's drone video | `GalleryBlock.ts` | **Built** on 793629096 and 793629095 |
| 4d | **Engineering workshops**: five gables with diamonds of black glass, folding doors | Owner's drone video | `Workshops.ts` | **Built** on 1057390596 and 1057390602 to …605 |
| 4e | **Art and Industrial Design**: mural tower, reliefs, open stair, department gable, some twenty statues | Owner's drone video | `ArtBlock.ts` | **Built** on 1088535238 and beside 1088535239 |
| 5 | Hostels (exteriors) | Needs reference | Modular + `RoleProps.ts` | **Generic (M2)**: polytanks on a steel tower, laundry lines, generator house. These are common Nigerian campus features, not copied from the real hostels |
| 6 | Cafeteria / student union | Needs reference | Modular + `RoleProps.ts` | **Generic (M2)**: red awning on posts, plastic tables and chairs, two food kiosks, generator. Same caveat |
| 7 | Signage | Generic | `Signage.ts` | **Built (M2)**: a blue monument sign (crest + name) at the road side of each labelled building, and fingerposts at the 10 busiest junctions. Arms point along the road that actually leads there, with walking distance. Text is drawn into one atlas, so all signs cost about 4 draws. Signs follow the names in `campus-places.json`, so corrections made with `?placeedit` update them |

### Measured from the video (2 January 2027)

The camera of a frame can be worked out from the outline of a building on the map (`tools/measure`). Three shots solved together gave one lens and these heights, in metres:

| Building | Was | Measured | Now |
|---|---|---|---|
| 700-seat auditorium, top of the wall | 8.2 | 9.43 ± 0.23 | 9.45; upper roof 15.7 from middle to corner, its eave at 10.5; **five** panels on a side, not six |
| Library, eave | 10.3 | 12.7 ± 0.45 | 12.7 (4.1 a storey), recess 10.4 wide, steeper roof |
| Engineering workshops, eave and peak | 5.75 and 8.0 | 7.1 to 8.4 and 10 to 11.4, depending on the solve | 7.5 and 10.2 |
| Cream hall, eave | 6.5 | 6.55 ± 0.86 | unchanged |
| Business Administration, eave | 6.75 | 5.6 ± 0.7 | unchanged: too loose to act on |
| School of Technology wings | 10.3 | 11.2 ± 0.5, with people a little tall | unchanged, for the same reason |
| Medical Centre, main block | 7.3 | 8.7 ± 0.95 | unchanged, for the same reason |

Drawing the whole map over the frames showed what the game lacked. Added: **the second row of workshops** (Mechanical Engineering, four gables, on 1057390618 to …621; its height is taken to be that of the
first row), the cream pump house, the water tower and the open shed (`WorkshopYard.ts`), and two tanks by Social Sciences. Left out: a small roofless store at about (221, 376), because nobody knows what became of it.
The three unfinished blocks beside the Medical Centre are `n:ward-1` to `n:ward-3`. The file's own date is 7 October 2022, so nothing newer can be seen in it. Every sign that can be read agrees with our names.

**Photogrammetry:** worthwhile only for the two statues and perhaps the gate tower. It needs ~60–150 overlapping phone photos per object, processed in RealityScan/Meshroom, retopologised to ≤10k tris, with 1–2k textures. This is a manual task for the user on site; see `ASSET_RESEARCH.md` §4.

## 5. Reconstruction pipeline (the hybrid approach)

1. **Geographic foundation (done):** OSM footprints, roads, landuse and the campus outline. Future: a DEM for terrain, from SRTM 30 m. Ikorodu is fairly flat, so this is low priority.
2. **Modular buildings (M1):**
   - Replace "extrude + flat roof + one texture" with a **style-driven building generator**: the wall material chosen by style, slab bands per floor, ribbon or louvre windows, and a **long-span roof with clerestory** fitted to the footprint's oriented bounding box.
   - Assign styles per building with a style map (`campus-places.json` → `style`), with a deterministic default drawn from the aerial-photo mix (≈55 % brick, 25 % cream/brown, 20 % white/blue).
3. **Landmarks (M1–M2):** hand-built procedural kits matched to the photos; later swapped for Blender GLBs where the code-built version falls short.
4. **Environmental detailing (M1–M3):** pavers, laterite, wall, lamps, hedges, palms, vendors, parked cars, generators.
5. **Optimisation (continuous):**
   - merged static batches per style and tile (existing)
   - instanced furniture
   - a per-building LOD0 (detailed) / LOD1 (box + roof) swap at 250 m
   - tile streaming if the build grows past budget
   - one trimesh collider for all buildings (existing)

## 6. Production loop

Each landmark goes through **Research → Build → Render → Evaluate → Improve**:
- **Render:** a scripted Playwright camera shot from the same viewpoint as the reference photo (`tools/shots/*.cjs`), saved side by side.
- **Evaluate:** list the visible mismatches (proportion, colour, missing elements).
- **Improve:** fix the top three mismatches, then re-render.
- Stop when the remaining mismatches are details that a student would not notice.
