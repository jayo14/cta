# How each vehicle drives

The numbers below come from makers' sheets and road tests. The game does not copy the results in: it copies the engine, gears,
weight, tyres and brakes, and the results come out of the physics. "In game" is measured by driving the finished vehicle on a flat road.

## Real against in game

| | Camry 2002-06 (2.4) | Highlander 2004-07 (3.3 V6) | Highlander 2008-10 (3.5 V6) | Korope (Suzuki Every) | Keke (TVS King) | Danfo (VW bus 2.0) |
|---|---|---|---|---|---|---|
| Power | 157 hp | 230 hp | 270 hp | 49 hp | 10 hp | 84 hp |
| Pulling force (torque) | 220 Nm | 328 Nm | 336 Nm | 62 Nm | 15 Nm | 159 Nm |
| Weight with a driver | 1,495 kg | 1,755 kg | 1,993 kg | 910 kg | 417 kg | 2,300 kg (est.) |
| Driven wheels | front | front | all four | rear | rear | rear |
| Gears | 4, automatic | 5, automatic | 5, automatic | 5, manual | 4, manual | 5, manual |
| **Top speed, real** | 200 km/h | not found | 182 km/h, limited | not found | 60 km/h, give or take 2 | 137 to 144 km/h |
| **Top speed, in game** | 200 | 181 (est.) | 181 | 127 (est.) | 61 | 132 |
| **0 to 100 km/h, real** | 10.5 s | 8.0 to 8.5 s to 60 mph | 7.0 s to 60 mph | not found | does not reach it | not found |
| **0 to 100 km/h, in game** | 10.8 s | 8.9 s (8.1 to 60 mph) | 7.4 s (7.0 to 60 mph) | 22.6 s | does not reach it | 30.7 s |
| Quarter mile, real / in game | not found / 17.8 s | not found / 16.6 s | 15.5 s / 15.6 s | not found / 22.1 s | - | not found / 24.5 s |
| Cornering, real / in game | not found / 0.76 g | not found / 0.72 g | 0.74 g / 0.72 g | not found / 0.62 g | 0.5 g / 0.52 g | not found / 0.59 g |
| Stop from 50 km/h, in game | 11.5 m | 10.8 m | 11.2 m | 14.1 m | 19.8 m | 14.1 m |
| Drift, held on the gas | 31 to 44 degrees | 32 to 40 | 39 | 40 | none: it lifts a wheel | 31 to 33 |

So: both Highlanders pull away faster than the Camry, and the Camry has the higher top speed because the Highlander is held at 182 km/h.

## Cameras

**V** steps through six views, in the order the GTA games use: near, middle, far, on the bonnet, in the driver's seat, and a film
camera by the roadside. The choice is remembered, and it is also in Settings, Driving.

| Key | What it does |
|---|---|
| Q, E (hold) | look left, look right. In the driver's seat the head turns to the side window |
| C, or Q and E together | look behind |
| Mouse | look anywhere; once you are moving and leave the mouse alone for a second, the view drifts back to the road |

- The outside views fall back a little and widen with speed, close up under braking, and look along the road in a slide.
- The driver's head moves slightly with braking, bends and bumps. Settings can switch that off.
- There is no dot in the middle of the screen in any vehicle view. `Player.leaning` is the one switch that brings it back, kept for
  a later mission with shooting or throwing from a window.
- Code: `render/DriveCamera.ts`; each vehicle's eye point and bonnet point are in `vehicles/Vehicle.ts`.

## Cabins

The driver's-seat view shows a proper interior: dashboard, working dials, a steering wheel with the driver's hands on it, doors,
pillars, roof, seats, belts and mirror. The dials read speed, engine revs, fuel and engine heat (heat climbs as the vehicle is
damaged), and light up with the headlamps. The clock on the dashboard shows the game's time.

- It is built the first time you look from a vehicle's own seat (about 0.1 to 0.3 s on a slow machine) and drawn only then. From
  outside, the simple interior in the car's file is enough behind tinted glass.
- Shapes follow photographs of each interior: the 2002-06 Camry, both Highlanders, the Suzuki Every and the VW T4. They are drawn
  by eye, not measured. There are no makers' badges. The keke is open, so it only gets its speedometer.
- Rain does not fall inside, and contact shadows are drawn smaller in there.
- Code: `vehicles/Cabin.ts` (layouts and parts), `vehicles/CabinKit.ts` (the building kit), `vehicles/CabinArt.ts` (dials and
  displays), `vehicles/Steering.ts` (wheels and hands).
- The rear-view mirrors show a plain sky colour, not a true reflection.

## Damage

Built after looking at how the GTA games do it: the older ones swap parts and use the engine's smoke as the gauge (white, then
grey, then black, then fire); GTA IV bends any panel by the force and direction of the blow; GTA V adds parts that fall off.

| Health | What you see |
|---|---|
| 1000 to 651 | dents, cracks, missing lamps and mirrors only |
| 650 to 391 | light smoke from the engine |
| 390 to 250 | dark smoke |
| below 250 | fire, and a warning to get out; it explodes 2.2 to 3 seconds later |
| 0 | the burnt wreck |

- **Dents** follow the crash: where it hit, which way and how fast the vehicle's speed changed. Files: `vehicles/Damage.ts`.
- **What breaks:** the four lamps, both mirrors and every window (cracked first, then gone). A broken lamp gives no light, the mirror and
  the glass fall on the road.
- **What does it:** crashes, a fist (a little), a club, bullets (three times as much near the engine), and another vehicle blowing up
  within 9 m. Attacking a vehicle in front of people is a crime; blowing one up is a big one.
- **Fire and explosion:** the driver, riders and passers-by run. Vehicles close by catch fire in turn. If you stay inside you faint and wake
  up at the Health Centre. File: `core/Havoc.ts`; smoke and flames in `render/Fumes.ts`, flying pieces in `render/Debris.ts`,
  burnt ground in `render/Scorches.ts`, sounds (made in code) in `core/Noises.ts`.
- **The wreck** is one burnt shell for every vehicle, stretched and turned a little each time, so nobody can tell what it was. It burns out
  in about half a minute and is towed away once nobody is looking. To use it anywhere else: `loadWreck()` once, then
  `makeWreck(half)` from `vehicles/Wreck.ts`. The model is built by `.claude/skills/luigi/wreck/build.py`.
- **Cars in car parks** are scenery until you drive, hit or shoot them, or something explodes nearby. Then a real one takes their place.

My own numbers, not measured: how deep metal goes in, how much a crash costs, the blast's reach and strength.

## Drivers and people on foot

Vehicles are solid to people. A slow one leans on them and they step aside; one that really drives into them throws them. Drivers see
people ahead along the bend they are taking, stop short, sound the horn, and creep on after a long wait. They back away from walls and go
round a wreck. File: `vehicles/Traffic.ts`; tests in `src/__tests__/onfoot.test.ts`.

## How it works

- **Engine and gears.** Each engine has a torque curve. The box picks a gear by speed and pedal, drops a gear when you floor it, and
  loses drive for a moment while it changes. Files: `vehicles/Powertrain.ts`, `vehicles/Handling.ts`.
- **Tyres.** Every wheel has its own grip. Grip rises with slip, peaks at about 7 degrees, then falls to about 80%: that fall is
  what a skid is. Braking, pulling and cornering share the same grip. File: `vehicles/Tyre.ts`.
- **Weight.** Braking loads the front, speeding up loads the rear, turning loads the outside. A loaded tyre grips more, but not
  in proportion, so a vehicle thrown about has less grip in all.
- **Ground.** Tarmac, paving, laterite and grass each grip differently, and all are worse wet. A Camry needs 12 m to stop from
  50 km/h on dry tarmac, 16 m on wet tarmac, 17 m on wet laterite and 26 m on wet grass.
- **Dry road: no skidding you did not ask for.** A key is all or nothing, but a driver is not. In the dry the hands stop turning where
  the front tyres hold best, and the feet give the wheels no more than cornering leaves them, so nothing squeals until the handbrake
  is pulled. A car turns harder this way, not softer: a sliding tyre holds less. The keke does not skid in the dry at all.
- **Rain: that is when it skids.** The same hands and feet misjudge a wet road. Bends run wide, the Camry spins its wheels pulling away,
  and the korope, keke and danfo lock their wheels under full brakes.
- **Safety systems.** The Camry and both Highlanders have ABS; the Highlanders have stability and traction control too, which were an
  option on the Camry that this one was bought without. Pulling the handbrake switches them off, or nobody could drift.

## Drifting

1. Turn in and pull the handbrake (Space) for about half a second. The rear tyres lock, lose side grip, and the tail swings out.
2. Let go of Space, keep steering into the bend and stay on the gas. The car settles at its own angle and slides round for as long as
   you hold both. A front-wheel-drive car can only do this if the front tyres keep most of their grip for steering, so the gas is feathered.
3. Let go of the steering, or steer the other way, and it straightens.

The front wheels follow the way the front axle is really travelling, and lead that by up to one tyre's grip to turn the nose
faster or slower. That is what a drifting driver's hands do, and it is why the car does not spin. The keke has no drift: with
one wheel in front it leans up to about 20 degrees and lifts a wheel instead.

## What is estimated

Highlander 2004-07 top speed (given the later one's limiter); korope top speed and tyre grip; keke gear ratios (chosen to give its
rated speed); danfo gear ratios, top speed target and laden weight; every drag area; grip on grass; engine curves between
the published power and torque points.

## Checked by

`src/__tests__/drive.test.ts` drives every vehicle and fails if power, top speed, sprint, stopping distance, drifting, recovery or
staying upright move away from the figures above. `damage.test.ts`, `havoc.test.ts` and `onfoot.test.ts` do the same for damage, fire and people.

## Sources

- Damage: [Grand Theft Wiki](https://www.grandtheftwiki.com/Vehicle_Damage), [GTA Wiki](https://gta.fandom.com/wiki/Vehicle_Damage), [open.mp on San Andreas' health and smoke levels](https://open.mp/docs/scripting/resources/vehiclehealth), [fire and explosion guide](https://particlefx.studio/guides/fire-spritesheet), [explosion sound from noise](https://audiodev.blog/explosions/), [a burnt car photographed](https://www.thedrive.com/news/heres-whats-left-of-the-only-ford-ghia-probe-i-concept-after-its-trailer-fire)
- Camry: [Cars.com](https://www.cars.com/research/toyota-camry-2002/specs/102924/), [auto-data](https://auto-data.net/en/toyota-camry-v-xv30-2.4-16v-152hp-automatic-28636), [gear ratios](https://en.wikipedia.org/wiki/Toyota_U_transmission), [MotorWeek test](https://motorweek.org/road_tests/2002_toyota_camry_program_2104), [Auto123](https://auto123.com/en/new-cars/technical-specs/toyota/camry/2002/base/le)
- Highlander 2004-07: [Motor Matchup 2004](https://www.motormatchup.com/catalog/Toyota/Highlander/2004/V6-FWD), [Motor Matchup 2007](https://www.motormatchup.com/catalog/Toyota/Highlander/2007/V6-4DR-AWD), [Auto123 2005 test](https://www.auto123.com/en/news/2005-toyota-highlander-test-drive/53772/?page=2), [Auto123 2002 test](https://www.auto123.com/en/news/2002-toyota-highlander-road-test/43211/?page=2)
- Highlander 2008-10: [Car and Driver test, copied on a forum](https://www.cheersandgears.com/forums/topic/19184-cd-2008-highlander-review), [Cars.com](https://www.cars.com/reviews/our-view-2008-toyota-highlander-1420689264613)
- Korope: [Gulliver, Every DA62V](https://221616.com/catalog/suzuki/every/199901_200508/10019810/), [carfromjapan](https://carfromjapan.com/specifications/suzuki/every/581783582afaa2c4b2874b9f)
- Keke: [TVS Nigeria](https://www.tvsmotor.com/en/ng/our-products/tvs-king-deluxe), [TVS India](https://www.tvsmotor.com/three-wheelers/king-deluxe), [three-wheeler rollover study, IIT Delhi](https://web.iitd.ac.in/~achawla/PDF%20Files/ROLLOVER%20STABILITY%20OF%20THREE%20WHEELED%20VEHICLES.pdf)
- Danfo: [auto-data, VW T4 2.0](https://www.auto-data.net/en/volkswagen-transporter-t4-panel-van-2.0-84hp-l2h1-50401)
- Tyres and road: [friction table](https://hpwizard.com/tire-friction-coefficient.html), [combined slip](https://www.mathworks.com/help//vdynblks/ref/combinedslipwheel2dof.html), [Lund University](https://lup.lub.lu.se/search/files/4729887/8627779.pdf), [Car Physics for Games](https://rsms.me/etc/car-physics/), [VDrift on drifting](https://raw.githubusercontent.com/VDrift/vdrift/master/docs/Drifting_techniques.md)

# The radio (`core/Radio.ts`)

Every vehicle has one, and it comes on with its driver: kekes on street pop and juju, buses on highlife and gospel, cars on anything, or off. Each vehicle remembers its station.

| Key | What it does |
|---|---|
| R | next station |
| R held | the wheel of stations, in slow motion: move the mouse, let go |
| Mouse wheel | one station on or back |

| Station | |
|---|---|
| High Tide FM 100.1 | Afrobeats |
| Last Bus Stop 107.1 | street pop and amapiano |
| Veranda Radio 91.9 | highlife |
| Party Rice FM 104.9 | juju and fuji |
| Long Song Radio 88.1 | Afrobeat |
| Sunday Best 95.3 | gospel |
| Night Class 101.1 | slow songs |
| Link Road FM 106.1 | the campus station: reading music, and whatever people bring |
| My Music | the player's own files, added in the settings; they stay in the browser |

All stations, artists and songs are invented; the frequencies are none that a real station near Lagos uses. The stations go on whether anybody listens or not, so you come back to a song further on. Small speakers sound small: a keke's has no bass and a hard middle. The radio goes down while somebody talks and dies with the vehicle.

**The school's own station.** In 2018 the papers reported that the polytechnic's FM station on the Ikorodu campus was ready and licensed (101.9). No live stream of it was found on the internet. If it has one, and the school agrees, `python tools/radio/add.py linkroad --stream https://…` puts it on Link Road FM.
