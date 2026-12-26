# Cutscenes

These follow the current story, [the whole story](../story/11-full-plot.md). The game already plays all of it with subtitles; a Flow film replaces or adds to a scene when you have one.

## Who makes what
The in-game camera is good at places, walking, kekes and wide shots. The game's faces do not move: no talking mouths, no tears, no glance that changes everything. So:

| Made in the game | Made in Flow |
|---|---|
| Arrivals, walking and driving, phone calls, jokes, short talks with subtitles | Any scene that depends on a face, on hands doing something, or on a crowded room |

**Scenes that need Flow** (one file each; the first is written):
1. [The opening: *Clearance week*](01-opening.md)
2. The photocopier: a needle, a green light, a whole queue
3. "Where do I sign, sir?" in Dr. Cole's office (Dare)
4. "Say it here, sir." in the corridor (Favour)
5. Blackout at the store by the library
6. Seven hundred seats: the bag smokes
7. One name, eight minutes to midnight
8. Chef: "Who did you think was buying the meat?"
9. The crooked stitch
10. The panel: "Then another girl stands."

Only the opening can be dropped into the game today (see `FILMS` in `apps/client/src/gameplay/Openings.ts`). Playing films at the other scenes still has to be built.

## How to work in Flow
- **Clips are short:** Google's guide for its Veo 3.1 model lists 4, 6 or 8 seconds, and up to three reference pictures. Every shot here fits in 8 seconds. Generate 8 and trim to the length given.
- **Make the character pictures first**, and attach them to every shot that person is in. That is what keeps a face the same.
- Paste the **LOOK** line and the person's **CHARACTER** line into every prompt, word for word.
- **Language:** every line is good English, in a natural campus accent. No Pidgin unless a script says so.
- **Your classmates' voices:** leave the spoken line in the prompt, so the mouth moves for about the right time. Then mute the clip's voice in the edit and lay the recording over it. Lips will be close, not perfect, so most lines here are heard over a back, a hand or somebody listening.
- **Writing goes wrong** in generated video. Names, numbers and stamps that must be read are marked **[ADD IN EDIT]**.
- **Subtitles:** add them in the edit, or send the finished film with no subtitles and the game can show them.
- Get your classmates' permission in writing, even a WhatsApp message, before a public release.
- Finished film: 1920×1080 MP4, under about 40 MB, one per lead: `opening-dare.mp4` and `opening-favour.mp4`.
