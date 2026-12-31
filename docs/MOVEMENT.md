# How people move

Everything here works the same for the two leads and, where it makes sense, for the crowd.

## Walking and running (`anim/Gait.ts`, `actors/Stride.ts`, `anim/Stance.ts`)
- Speeds: walk 1.4 m/s (people walk at about 1.3), jog 4, sprint 7, crouched 1.5, crouched in a hurry 2.6. A change of speed takes time; so does a turn, the more the faster you go. Turning right round in a run plants the feet first.
- Every walking and running clip is measured on the body that uses it, and played at the rate at which its feet do not slide. Walk, jog and sprint melt into each other with their steps in time.
- Feet that stand are held where they stand and follow kerbs and slopes; the body leans into a start, a stop and a bend.
- Hips and shoulders counter-rotate as people walk, a pose keeps its velocity when the clip changes, jumps crouch into takeoff and hang a beat at the top, and landings give at the knees and recover. Each of these has a switch: see `docs/character-animation.md`.
- The crowd: elders walk slowly (0.8 to 1.05 m/s), lecturers and staff formally, students in four styles. Some read or talk on the phone on the way, or fold their arms while they wait.
- The crowd has the leads' weight (`actors/Stride.ts`, taken gently at a walk): speed is built up and turns are swung through. They ease into a stop, step round people ahead (passing on the right when head on), look for a moment before they flee, and do not walk in step with each other (`actors/Steer.ts`).
- The camera is pulled along by the lead, not the other way round (`render/FollowCamera.ts`): it sets off a moment later and trails by 0.45 m at a jog and 0.8 m in a sprint. It keeps the height of the ground they left while they are in the air, so that a jump shows, and goes down with a fall. With arrow keys it swings round behind whoever is running; a turn by hand has the last word. Why: [Itay Keren on platform snapping](https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers), [damped springs](https://www.ryanjuckett.com/damped-springs/), [recentring in Cinemachine](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineOrbitalFollow.html). The distances were chosen by trial.
- Skirts, dresses and robes have a hinge above each knee (`people/Skirt.ts`, `anim/Sway.ts`): the front hangs from a lifted knee, the back lies along the calf when a heel comes up.
- Space is forgiven: a press up to 0.14 s before landing, or 0.12 s after running off an edge, still jumps (`actors/JumpWindow.ts`).

## Over, under and down (`actors/Obstacle.ts`, `actors/Player.ts`)
| What | When |
|---|---|
| Vault, a hand on it | Space at something up to 1.25 m high and narrow |
| Slide across | Space at something up to 1.25 m high and up to about 2 m deep (a bonnet, a table) |
| Climb up | Space at anything up to 2.15 m with room on top |
| Crouch | C. You stay down while there is no room to stand up |
| Roll | C in a sprint, or landing at a run from more than 1.7 m |
| Falls | over 3.4 m hurts; over 6.5 m you go down |

Nobody walks over or through anybody: people push past each other, the lighter one gives way more. Running into somebody makes them stagger; sprinting into them puts them on the ground.

## Fighting
Hold the right mouse button to square up; the camera keeps both in the picture. Left button: quick blows in threes. Q: a kick. Space tapped: dodge; held: arms up. A blow that is dodged or blocked just in time makes the next one of yours count for more. The others pull the shoulder back before they hit, so it can be seen coming.

Whoever is hit answers in their own way (`actors/Temper.ts`): some hit back, some back off facing you with their palms up, some run. Hit by Dare, about two men in three and one woman in four fight; hit by Favour,
about three women in five fight, and men do not: most step out of her way and a few leave. Elders never fight, lecturers and staff seldom, nobody takes on a pistol. Fighters block now and then, circle, take turns, stop when you are
down, and have had enough after going down twice. Friends may join in; most others stop at a distance and watch, and with a weapon out they run. The owner asked for this on 31 December; the shares are ours.

## Vehicles (`actors/Boarding.ts`, `vehicles/Door.ts`)
- F: the lead walks round to the driver's door, opens it, gets in and pulls it shut. Any key of movement calls it off on the way.
- Somebody at the wheel is taken by the shoulders and pulled out first. With the pistol (aim, then E) they get out by themselves, hands up.
- F again: faster than 2.5 m/s (9 km/h) you jump, and the vehicle rolls on with nobody at the wheel. The door flies open, and stays open; you go over the sill at the car's speed: up to 6 m/s (22 km/h) you land
  running, up to 14.5 m/s (52 km/h) you roll and get a few scrapes, and faster than that you tumble and it hurts. With the brake or handbrake held it is brought to a halt first and you step out;
  F once more on the way jumps after all. A car left to itself more or less keeps its line; a keke's one front wheel wavers and pulls it off to one side (`adrift` in `vehicles/Vehicle.ts`). The player keeps the vehicle's own speed, as in GTA IV and V ([GTA Wiki](https://gta.wiki/w/Bail_Out)); pushing out just enough to clear the car and rolling the way
  it goes are from people who do it ([Mr Porter](https://www.mrporter.com/en-my/journal/lifestyle/how-to-escape-from-a-moving-car-707094), [Alfred Hsing](https://alfredrocks.com/blog/how-to-jump-out-of-a-moving-car-and-survive/)). The speeds and the damage are ours. The vehicle rolls on by itself.
- The door of each closed car is cut out of its bodywork along the model's own shut lines the first time it moves, a little at a time while you walk up, and put back when it shuts. Behind it is the same cabin you see from the driver's seat. Kekes have none: you step in from the nearer side.

- A keke can be ridden as well as driven (`core/KekeRide.ts`). E calls one that is coming; it pulls in to the kerb if there is a seat. E again: say where to, and sit in the back. Space skips the ride, E gets down on the way for the fare so far. You pay when you get down. Drivers do not stop with security behind you. F still throws the driver out. Fares are the owner's: ₦200 from First or Third Gate as far as ICT or the Activities Centre, ₦300 beyond, gate to gate included.

### Driving into somebody (`core/RoadRage.ts`)
The driver sits stunned for a moment, longer after a hard crash. Then, by their own nerve, who you are and how hard it was: a light tap gets a shout from the window; otherwise they get out and come to your door to shout and ask for money,
drag you out and fight, telephone security, or let it go and drive on. You can pay, say sorry (it may not be enough) or refuse. Somebody bold gives you about five seconds before the door opens. If it was not your fault they apologise, or blame you all the same.
Leave more than 24 m behind with nothing settled and it is a hit and run: a bold driver still at the wheel comes after you with the horn going, one who is out already runs back to the car if bold enough, and the rest report you. They lose you at 90 m or after 40 s, and report that too.
When it is over they get back in and drive on. No man drags Favour out; elders and lecturers drag nobody. At most two quarrels at a time. `tools/qa/rage.cjs` plays each case. All shares, sums and distances are ours.

## Greeting (`actors/Greeting.ts`, `core/Greetings.ts`)
G greets whoever is in front of you. Dare daps other men: the hands swing, slap and clasp, a short half hug with a pat on the back, and a snap of the fingers on the way out. Favour hugs other women: arms open, one over and one under, hands on the upper back, a pat, and a step back. Men and women wave to each other. Lecturers, elders and people at work get a nod and a good morning, sir or ma. Students who meet on the way sometimes greet each other in the same ways.

How it is done: [the art of dap](https://www.ssesgauntlet.org/features/2023/03/21/the-art-of-dap/), [dap him up](https://folklore.usc.edu/dap-him-up/), [the finger snap of West Africa](https://en.wikipedia.org/wiki/Liberian_snap_handshake), [four rules of hugging (Guardian Nigeria)](https://guardian.ng/life/the-four-ultimate-rules-of-hugging/).

## For whoever changes this
- `Humanoid.update` first takes off everything that was added to the pose last time, then lets the clips write, then adds feet, arms and leaning again (`anim/Pose.ts`). Never set the mixer's time directly: use `seek`.
- Walking speed is from published measurements; the other figures were chosen by eye and trial, not measured on students.
