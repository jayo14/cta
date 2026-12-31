# People: bodies, clothes, hair and faces for everybody on campus

Everything is made here from numbers; nothing is copied from a photo. What people wear and where it was seen is in
[`docs/reference/how-students-dress.md`](../../docs/reference/how-students-dress.md).

| File | What it does |
|---|---|
| `mh.py` | Loads MakeHuman's body, shape targets, joints and weights (CC0) and folds them into the game's 22 bones |
| `body.py` | The man's and the woman's fitting form, the builds people are stretched to, and the distance field cloth lies on |
| `pattern.py` | Flat pattern pieces with named edges, meshed in metres |
| `../../apps/client/src/people/Skirt.ts` | Not here but part of it: the game splits skirts, dresses and robes at the knee when it assembles somebody, so the files need no change |
| `tailor.py` | Tops, trousers, skirts, collars, hoods, belts; sewing and hanging |
| `drape.py` | The cloth itself: small steps, stiff threads, gravity, friction, no passing through the body |
| `garments.py` | The wardrobe. One function per garment, for men, women or both |
| `bake.py` | Three levels of detail and one small texture (folds, seams, shade, second colour) per garment |
| `skin.py` | Unwraps the body and the head, and paints skin, palms and nails |
| `faces.py` | The men's faces: 12 young and 5 older ones to mix, blinking and talking, eyes, lashes, brows, beards |
| `plotted/`, `hers.py` | The women's heads and approved hairstyles, plotted from reference pictures without any base mesh, and how they sit on the game's body |
| `leads.py` | Dare's face, wrapped onto the owner's sculpt (Favour's comes from `plotted/`) |
| `scalp.py`, `hair.py`, `styles.py` | Hairlines and partings; plaits, twists, locs, coils and loose hair that hangs; the 40 styles |
| `extras.py` | Shoes, socks, headwear, glasses, jewellery, lanyards |
| `prints.py` | Ankara, adire, lace, checks, denim and what is printed on chests (invented words only) |
| `quick.py` | Instant pictures for checking |
| `build.py` | Makes garments and preview sheets |
| `pack.py` | Writes everything for the game into `apps/client/public/assets/people` |

## Setting up

MakeHuman's data comes from the CC0 npm package `ara3d-data`; the Python packages are those of the `luigi` skill
plus numba and meshoptimizer.

```bash
mkdir ara && cd ara && curl -s https://registry.npmjs.org/ara3d-data/-/ara3d-data-1.4.0.tgz | tar xz
export MH_DATA=$PWD/package/assets PEOPLE_CACHE=/somewhere/for/results
python tools/people/build.py jeans_baggy shirt_wide     # names or parts of names; none for all
```

Then `python tools/people/pack.py` for everything, or with names or parts of names (`body:`, `f_all_back`, `apron`).
In the game `src/people/` puts one person together from a description (`Spec.ts`): `Looks.ts` casts the crowd by role,
`Cast.ts` holds the story's people and `src/gameplay/Closet.ts` what the leads can wear.

MakeHuman stores the vertex numbers of a shape target as differences. Reading them as plain numbers silently
does nothing, which is how the first crowd ended up with one body and one face for everybody.
