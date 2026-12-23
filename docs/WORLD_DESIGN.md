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

`public/data/campus-places.json` assigns names to large footprints (Senate, University Library, Multipurpose Hall, hostels, colleges and so on). **These are guesses based on size and position, not facts.** Before Milestone 1 can claim authenticity, someone who knows the campus should mark the real buildings on the map.

**Labelling tool (built):** open the game with `?placeedit`, walk or drive to a building, aim the centre dot at it and press **B**. A form sets the name, role, floors and facade style. Edits are saved in the browser and applied on reload. **Export JSON** downloads a complete `campus-places.json` to copy into `apps/client/public/data/` and commit. Open Buildings footprints have ids like `ob:6FR4…` and can be labelled the same way.
**Campus life (M4) assumptions, not verified:**
- Lectures change on the hour from 08:00 to 17:00. The real LASUSTECH timetable is not known; adjust `src/gameplay/CampusSchedule.ts` if a student says otherwise.
- The okada park sits just outside the main gate. Its position, and whether okadas still operate there under Lagos State's commercial motorcycle restrictions, needs a local's confirmation.
- The cafeteria kiosks, gate traders (pure water, snacks) and prices (₦50 sachet water up to ₦500 suya) are typical of Lagos campuses, not observed at LASUSTECH.
- Car-park contents are generated: the three OSM `amenity=parking` areas are filled to about half with bays laid along each lot's longest edge.
- Until then, the in-game signage for unverified buildings is kept generic ("COLLEGE OF …" fascia only where confirmed).

### Building footprints: OSM + Google Open Buildings

OSM's building layer for LASUSTECH is years out of date. `tools/fetch-open-buildings.py` streams Google Open Buildings v3 (model-detected from satellite imagery up to 2023; licensed ODbL or CC BY 4.0) for the same bounding box. At load, `world/Footprints.ts:gapFill` adds every detected footprint that OSM lacks; OSM wins wherever the two overlap by more than 30%. Measured on this area:
- The two datasets agree to within ~0.1 m (median centroid offset over 3,078 matched pairs), so no re-alignment is needed.
- In the campus, OSM has 215 buildings and Open Buildings 454. **213 detected footprints were added on campus** and 2,743 in total (after dropping any on a mapped road).
- Only 12 OSM campus buildings have no detected match. They may be demolished, or simply missed by the model; they are kept.
- Open Buildings has no names, heights or types. Floors stay estimated from footprint area until labelled.

**Not usable: Google Maps / Google Earth.** The Google Maps Platform Terms (§3.2.3) forbid exporting or caching Maps content and "creat[ing] content based on Google Maps Content", for example tracing building outlines from satellite imagery or building 3D models from its imagery. Google Maps can be used as a personal *visual reference* while labelling, but nothing may be copied or traced from it into the game.

## 3. Architectural language, from the photos

| Style ID | Where seen | Walls | Roof | Openings | Notes |
|---|---|---|---|---|---|
| `brickBlock` | Aerial: the majority of academic blocks | Red face-brick, with exposed concrete slab bands at each floor | Long-span khaki/beige metal sheet, low pitch, with a **raised clerestory ridge** | Ribbon windows with aluminium frames, horizontal | 2–3 storeys; long, rectangular plans |
| `creamBlock` | Aerial | Cream/yellow render | Brown long-span sheet, hip or gable | Louvre windows with burglar bars | Older 1–2 storey blocks |
| `whiteBlue` | Aerial | White render | **Blue** long-span sheet | Aluminium sliding windows | Newer blocks |
| `redRoof` | Aerial: a single building | – | Red tile or sheet | – | Use once, as a landmark |
| `libraryComplex` | Library photo | Grey render | Flat with parapet | **Blue vertical louvre fins** in bays | Central tower with a clock; "LIBRARY COMPLEX" lettering over the canopy; a bronze reading-figure on a plinth in front; hedges, palms and a pine |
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
| 2 | **Library Complex**: blue louvres, clock tower, sign and canopy, statue | User photo + Commons "LASPOTECH LIBRARY COMPLEX" | Procedural kit in code (`Library.ts`), then a Blender pass later | **Built (M1)**, on the footprint `campus-places.json` labels as the library. **That location is a guess**: if the real Library Complex is a different footprint, change the label and the landmark moves with it |
| 3 | School of Technology admin block | Commons photo "School of technology, Laspotech" (CC BY-SA 4.0, reference only) | `SchoolOfTech.ts` + wall style `techGrey` | **Built (M2)** on OSM way 778598780, which OSM names "School of Technology": gabled admin front with the blue sign and crest, louvre panels, a deep "ADMIN. BLOCK" canopy on pale-blue columns, a red-brown paver forecourt with black-and-white kerbs, and a long grey block with pale-blue piers. Which wall it fronts is inferred from the nearest road |
| 4 | ICT Centre (Huawei Centre) | Commons photo "ICT center of LASPOTECH" | Role `ict` in `RoleProps.ts` | **Kit ready, not placed**: a 32 m lattice telecom mast with panel antennas, as in the photo. No footprint is labelled `ict` because its location is unknown; label it with `?placeedit` |
| 5 | Hostels (exteriors) | Needs reference | Modular + `RoleProps.ts` | **Generic (M2)**: polytanks on a steel tower, laundry lines, generator house. These are common Nigerian campus features, not copied from the real hostels |
| 6 | Cafeteria / student union | Needs reference | Modular + `RoleProps.ts` | **Generic (M2)**: red awning on posts, plastic tables and chairs, two food kiosks, generator. Same caveat |
| 7 | Signage | Generic | `Signage.ts` | **Built (M2)**: a blue monument sign (crest + name) at the road side of each labelled building, and fingerposts at the 10 busiest junctions. Arms point along the road that actually leads there, with walking distance. Text is drawn into one atlas, so all signs cost about 4 draws. Signs follow the names in `campus-places.json`, so corrections made with `?placeedit` update them |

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
