# QA harness: driving the real game headlessly

These scripts open the actual game in headless Chromium, drive it with real key presses or by
calling into `window.game`, and save pictures to `tools/qa/shots/` (not committed). They are how
every visual and gameplay claim in this project has been checked. **Look at the pictures. A number
that passes is not proof that something looks or feels right.**

The scripts need Playwright, which is pinned in this folder's own `package.json` so that the game never
installs it. Once per checkout: `cd tools/qa && npm install`, then `npx playwright install chromium` if
that browser is not on the machine yet.

If Playwright then complains that the browser is not installed even though it is, the pinned version
wants a browser revision the machine does not have. Check which copy is being used
(`node -e "console.log(require.resolve('playwright'))"`); a working global install, if there is one,
is used instead by moving this folder's `node_modules` aside for the run.

## Running

Everything goes through `with.sh`, which starts the dev server, runs your command in this folder
and stops the server afterwards:

```bash
cd tools/qa
./with.sh 'W=1280 H=720 node spot.cjs $PORT shot high "[[-160,2,232, -150,1.5,235, 50, 10]]"'
```

`$CTA` is worked out from this file's location; set it if your checkout is elsewhere.

**Never put `wait` inside the quoted command** — it waits for the dev server too and hangs.
To run two things at once use `./both.sh 'cmd1' 'cmd2'`, or chain with `;`.

The whole game takes about 1 GB of memory in the headless browser. On a machine with 4 GB run one script
at a time and nothing beside it: when memory runs out the system kills programs, and not only this one.
`systemd-run --user --scope -p MemoryMax=1500M -p MemorySwapMax=700M ./with.sh '…'` keeps it to its own share.

`GPU=1` before `node story.cjs` or `flow.cjs` uses the machine's own graphics chip instead of drawing on the processor. On the owner's laptop the whole game has
not yet finished loading that way (one try, 80 s, with memory nearly full); the campus alone does, see `speed.cjs`.

The first frame at `q=high` can take over 30 s, so screenshots need a long timeout
(`p.screenshot({..., timeout: 150000})`).

## The ones you will want

| Script | What it does |
|---|---|
| `flow.cjs` | **The whole game from the loading screen**: title, pick-your-student, opening scene, then plays missions. `node flow.cjs male 1 first-gate` |
| `story.cjs` | Plays the story from any mission with real key presses (`START=` to jump in) |
| `walkcam.cjs` | The camera on foot: how far it trails, whether it lifts in a jump, and arrow keys alone |
| `move.cjs` | Walk, run, sprint, crouch, jump; prints foot slide and hip acceleration |
| `keke.cjs` | Call a keke, ride in the back, skip, pay; `arrows` as the last word uses the arrow keys |
| `seat.cjs` | Both leads on the back bench of a keke, on the plain ground |
| `drift.cjs` | A handbrake drift with real keys, dry and in rain: tail angle, speed, pictures |
| `drive.cjs`, `crash.cjs`, `jam.cjs` | Driving, damage and traffic |
| `cab.cjs`, `board.cjs`, `bail.cjs` | Getting in and out of vehicles, boarding, jumping out |
| `attack.cjs`, `greet.cjs`, `getup.cjs` | Fighting, greetings, standing up |
| `plants.cjs`, `trees.cjs` | Trees and hedges: on a plain ground, and on the campus alone (`zz-campus.html`: no people or vehicles, loads in 12 s, fits a small machine) |
| `look.cjs` | The campus alone from places of your own, to compare a building with a photo of it |
| `speed.cjs` | Frame times, draw calls and triangles on the machine's own graphics chip, from six places |
| `spot.cjs` | Stills from given camera positions, any hour and weather |
| `crowd.cjs` | The real crowd where the game puts it, with frame times |
| `five.cjs` | Chosen people posed anywhere on campus (`site:` places them relative to a landmark) |
| `skirts.cjs` | Skirts and dresses on the move, with or without a bag: one strip per outfit |
| `lab.cjs` + `mk.cjs`, `trio.sh`, `heads.sh`, `duo.sh` | People on a plain ground: line-ups, turnarounds, close-ups |
| `dress.cjs` | The hostel wardrobe |
| `hall.cjs`, `convo.cjs` | Lecture hall, exam, convocation |
| `radio.cjs`, `sound.cjs` | Radio stations and sound |
| `map.cjs`, `mapst.cjs`, `icons.cjs` | The map screen and its icons |

`chrono` (inside the people lab page) measures gait: foot slide, share of time a foot is planted,
hip acceleration. Use it when changing movement — it is the only objective read on "does it glide".

## The people lab page

`lab.cjs` loads `/zz-people.html`, a dev-only page that dresses people on a plain ground with no
world loaded, so it starts in seconds. `apps/client/zz-people.{html,ts}` are committed for this
purpose and a copy is kept in `people-lab/`. Vite does not include them in a production build
(it builds `index.html` only) — check with `ls dist | grep zz` after a build if you touch it.
