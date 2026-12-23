# Art kit: your own banners, title picture and opening film

Everything here is rendered from the game, so art made from it matches what the player sees next.

- `people/`: one sheet per character (front, three-quarter, side, back, face) on plain grey.
- `frames/`: clean 16:9 stills of every shot in the opening, without captions or black bars.

## Loading banners and title page

Save over the file of the same name in `apps/client/public/assets/title/`. Names, captions and positions are in `apps/client/src/ui/titleArt.ts`.

| File | What | Size |
| --- | --- | --- |
| `tobi-back`, `amaka-back`, `agent-back`, `bello-back` | place behind each person, nobody in it | 1600×900 or larger, `.webp` |
| `tobi`, `amaka`, `agent`, `bello` | the person, cut out on transparency, cropped tight, legs running off the bottom edge | about 1100 px high, `.webp` |
| `air-back`, `gate-back`, `run` | extra title page tiles | as above |

Keep person and place as separate files: the loading screen moves them at different speeds. For one finished title picture in place of the tiles, save it as `cover.webp` (16:9, middle kept quiet for the logo) and set `COVER = 'cover'`.

Banner prompt, with the person's sheet attached as the reference:

> Illustrated poster of the person in the reference image, same face, hair, build and clothes. Bold ink outlines, hard-edged cel shading in three tones, warm key light from one side. Waist up, plain flat background. No text, no logo.

Say "in the style of a hand-inked crime comic", not the name of another game: copies of its artwork or logo are the one thing here that could get the page taken down.

## Opening film

1. Save the film as `apps/client/public/assets/video/opening-tobi.mp4` (and `opening-amaka.mp4`). Use H.264 video and AAC sound, 1920×1080, and keep it under about 40 MB.
2. In `apps/client/src/gameplay/Openings.ts`, set `FILMS = { male: '/assets/video/opening-tobi.mp4', female: '/assets/video/opening-amaka.mp4' }`.

Enter skips it and pausing the game pauses it. If the file is missing or won't play, the in-game scene plays instead. Burn the captions into the film. The studio name on the in-game "presents" card is `STUDIO` in the same file.

### Keeping it consistent

- Generate **image to video**, one shot at a time, starting from the still in `frames/`. Text alone gives a new face and a new gate each time.
- Where there is a `-start` and an `-end` still, give both if your tool takes a first and a last frame.
- Attach the sheets of the people in the shot as character references.
- To get a more realistic look, restyle the stills first, all with one prompt and one seed, and check them side by side. Animate only once they match.
- Paste the same style line at the end of every prompt.
- Keep shots to 4–6 seconds. Faces and signs drift in longer ones.
- Generated lettering goes wrong easily. Keep the camera still on shots that show the gate sign, or put the sign back in the edit.
- Record the voices separately and lay them over the edit. Most lines can play over a back, a wide shot or a card, so lips don't have to match.

**Style line, night:** *Cinematic night, 35 mm, shallow focus, wet tarmac, amber gate lamps, red tail-light glow, cold blue rim light, faces mostly in shadow, slight handheld movement, no text.*

**Style line, day:** *Cinematic late afternoon in Lagos, 35 mm, low warm sun, light haze, dusty road, natural skin tones, slight handheld movement, no text.*

### Shot list

The night part is the same for both leads. Times are those of the in-game scene.

| Shot | Secs | Stills | People | Prompt |
| --- | --- | --- | --- | --- |
| Card | 3.4 | make in the edit | | "West Gate 1 / One month ago, 11:48 PM" |
| The bag | 6 | `night-1-bag-*` | suit | Camera near the ground. A man in a black suit walks toward us out of the gate carrying a red and blue plaid woven bag. His head leaves the top of the frame as he nears. |
| The deal | 8 | `night-2-deal-*` | suit, plug-night | Over the shoulder of a young man in a grey T-shirt. The man in the suit faces him, bag in hand, and speaks quietly. Slow push in. |
| Card | 3.6 | make in the edit | | "CodeGallantX presents", talk carries on underneath |
| The portal | 5.4 | `night-3-portal-*` | suit, plug-night | Two men in profile, close together, almost silhouettes. The one in the suit speaks. The other now holds the bag. |
| The torch | 3.4 | `night-4-torch` | suit, plug-night, guard | From behind the two men. A guard walks out of the gate and his torch swings onto them. Both freeze. |
| Getaway | 4.4 | `night-5-getaway-*` | guard | Low camera on the wet road. A dark saloon speeds toward and past us, headlights flaring. The guard runs after it and falls behind. |
| Card | 2.6 | make in the edit | | "First week of the session" |

| Tobi | Secs | Still | People | Prompt |
| --- | --- | --- | --- | --- |
| Arrival | 8.6 | `tobi-1-arrival` | | Slow drone descent toward the blue-arched campus gate. Kekes and a yellow danfo wait outside. |
| Walk | 6.6 | `tobi-2-walk` | tobi | He walks toward us with a backpack, relaxed, calling back over his shoulder. |
| Call | 8.2 | `tobi-3-call` | tobi | He stands still, listening to a phone call, half smiling. |
| Security | 11 | `tobi-4-guard` | tobi, guard | Side view. The guard questions him with open hands. He answers. |
| Receipt | 7.6 | `tobi-5-receipt` | tobi | Close on his face as the smile goes and he works something out. |
| Gate | 6 | `tobi-6-gate` | tobi | From behind him, looking up at the gate. Slow push toward his shoulder. |

| Amaka | Secs | Still | People | Prompt |
| --- | --- | --- | --- | --- |
| Arrival | 8.8 | `amaka-1-arrival` | | Slow drone descent toward the blue-arched campus gate from the other side. |
| Walk | 6.6 | `amaka-2-walk` | amaka | She walks toward us with quick steps, one hand on her bag, tired from the journey. |
| Portal | 5.6 | `amaka-3-portal` | amaka | She stops, reads something and frowns. |
| The Plug | 9.4 | `amaka-4-plug` | amaka, plug-day | Side view. A young man in a yellow T-shirt sells her something with both hands. She doesn't move. |
| Ghost | 9 | `amaka-5-ghost` | amaka | Close on her face: calm, one eyebrow up, asking a polite question. |
| Gate | 6.2 | `amaka-6-gate` | amaka | From behind her, looking up at the gate. Slow push toward her shoulder. |

End both films on the last still. Play begins with the camera behind the lead on that same spot, so the cut is hidden.

The story and everyone in it are invented. Don't model the man in the suit on a real member of staff.
