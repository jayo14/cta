# CTA — Campus Theft Auto

A browser-native 3D open-world game set on the real LASUSTECH campus in Ikorodu, Lagos. You start as a 100-level fresher with very little money and make your way, on foot and by keke, through clearance, lectures and campus security.

**Continuing this project in a new session? Read [docs/HANDOVER.md](docs/HANDOVER.md) first** — it holds the
owner's rules, what is built, what was decided and why, and the current list of things to fix.

**Status:** playable vertical slice. See [docs/PLAN.md](docs/PLAN.md) for the plan and what's built.

## Run

Needs Node 22.12 or newer and pnpm (`npm install -g pnpm`). Every model, texture, sound and map file is in the repository; nothing else is downloaded.

```bash
git clone https://github.com/jayo14/cta.git && cd cta
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # production build in apps/client/dist, copied to dist/ at the root
pnpm verify:build # check both dist outputs are deployable
```

Add `?autostart&gender=female&q=low` to the URL to skip the menu.

## Deploy

The game deploys to Vercel from this repository. `vercel.json` at the root
and in `apps/client` both build with `pnpm build` and publish `dist`, so the
deployment works whether the project's Root Directory is the repository
root or `apps/client`. Do not set an Output Directory override in the
Vercel dashboard that disagrees with that: a build that succeeds but
publishes a folder that does not exist fails with
`No Output Directory named "dist" found`.

## Controls

| On foot | | Driving | |
|---|---|---|---|
| WASD | move | W / S | gas / brake-reverse |
| Shift | sprint | A / D | steer |
| Space | jump | Space | handbrake |
| LMB / Q | punch | H | horn |
| F | enter or carjack a vehicle | F | exit (bail out at speed) |
| E | talk / beg / buy food | R | flip upright |
| X | walk toggle | V | change the camera |
| Mouse | look around | Q / E, C | look left / right, behind |
| Shift + LMB, bare hands | your lead's own move: Dare barges, Favour sidesteps and shoves | | |

A new game opens with a short scene; Enter skips it. To swap in your own banners, title picture or opening film, see [docs/art](docs/art/README.md).

T skips an hour; P hides the controls. Keyboard-only players can switch to the arrow-key cluster (arrows move, Ctrl attacks, Del aims) in Settings → Controls; see [docs/controls.md](docs/controls.md).

## Stack

The owner's original character sculpts are in [originals/characters](originals/characters/README.md).

Three.js r187, Rapier 3D physics (raycast vehicles, character controllers, ragdolls), postprocessing + N8AO, Vite, TypeScript. Map from OpenStreetMap. All art and audio is CC0 or procedural; see [CREDITS.md](CREDITS.md).

## Map data

`pnpm fetch:osm` (or the "Fetch OSM" GitHub Action) regenerates `apps/client/public/data/campus-osm.json`. Building names and roles live in `apps/client/public/data/campus-places.json`.
