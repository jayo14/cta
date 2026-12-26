# Entrance slice: West Gate 1, entrance road, planting, vehicles, people

Captured headless (SwiftShader, 1280x720, Medium; the two "before" frames 960x540, Low, build b381804).
Ambient occlusion and bloom were switched off by the black-frame guard when these frames were taken, so they do not show them. (The black frames were a bug in our own chain, fixed in December 2026.)

| File | View |
|---|---|
| `start-1718.jpg` / `before-start-1718.jpg` | First frame of a new game |
| `entrance-road-1600.jpg` / `before-entrance-road-1100.jpg` | The drive in from the gate |
| `dawn-0721.jpg`, `night-2000.jpg` | Same start, other hours |

## Cost, before and after

960x540. Milliseconds are for a **software** renderer: they compare the two builds with each other and say nothing about
frame rate on a real GPU. Repeat runs of the same build varied by about 10%.

| | Draws | Triangles | ms/frame (software) |
|---|---|---|---|
| Start, 17:18, Low | 498 -> 501 | 881k -> 951k | 298 -> about 340 |
| Start, 17:18, Medium | 610 -> 608 | 1,024k -> 1,107k | 450 -> 567 |
| Entrance road, 11:00, Medium | 629 -> 448 | 1,062k -> 953k | 469 -> 484 |

The first version of the slice cost 430 ms at the start on Low. Switching parts off one at a time showed the ground
shader (60 ms) and forecourt tarmac (40 ms) on top; most of that was grass shaded and then painted over by road. The
ground and sky now draw after everything that covers them, and Low skips the ground's relief map.

## Walked and driven

From the start point the player walks through the gate into the campus; a danfo, saloon and keke pass through their
lanes, pushed along at 7 m/s, without being stopped by a column or tipping. Traffic AI through the gate was not timed separately.
