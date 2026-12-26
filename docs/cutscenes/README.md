# Cutscenes

> **Out of date:** this follows an older plot. It will be rewritten once the new story in `docs/story/11-full-plot.md` is approved.

## Who makes what
The in-game camera is good at places, walking, kekes and wide shots. The game's faces do not move: no talking mouths, no tears, no glance that changes everything. So:

| Made in the game | Made in Flow |
|---|---|
| Arrivals, walking and driving, phone calls, jokes, short talks with subtitles | Any scene that depends on a face, on hands doing something, or on a crowded room |

**Scenes that need Flow** (one file each; the first is written):
1. [The opening: *Already taken*](01-opening.md)
2. "You collected it already": the ID card with Bright's face (Dare)
3. The sewing box (Favour)
4. Seven hundred seats: "And your name, please?"
5. Bright tells the truth
6. The empty workshop: one needle
7. "Ask your madam how long she has known"
8. Favour and Dare's father: "Sorry"
9. The hearing
10. The last clearance queue, and Razor; and the woman in new lace, for the ending where nobody speaks

## How to work in Flow
- **Clips are short:** Google's guide for its Veo 3.1 model lists 4, 6 or 8 seconds, and up to three reference pictures. Every shot here fits in 8 seconds. Generate 8 and trim to the length given.
- **Make the character pictures first**, and attach them to every shot that person is in. That is what keeps a face the same.
- Paste the **LOOK** line and the person's **CHARACTER** line into every prompt, word for word.
- **Your classmates' voices:** leave the spoken line in the prompt, so the mouth moves for about the right time. Then mute the clip's voice in the edit and lay the recording over it. Lips will be close, not perfect, so most lines here are heard over a back, a hand or somebody listening.
- **Writing goes wrong** in generated video. Names, numbers and stamps that must be read are marked **[ADD IN EDIT]**.
- **Subtitles:** add them in the edit, or send the finished film with no subtitles and the game can show them.
- Get your classmates' permission in writing, even a WhatsApp message, before a public release.
- Finished film: 1920×1080 MP4, under about 40 MB, one per lead: `opening-dare.mp4` and `opening-favour.mp4`.
