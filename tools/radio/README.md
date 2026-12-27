# Radio studio

Writes and records the music of the game's radio stations. Every song is original: the notes are written in `songs/*.py`, one file for each
station, and played by the instruments below. Nothing is sampled from a record and no real artist, song or station is copied.

| File | What it is |
|---|---|
| `sounds.py` | The instruments: struck sounds, tuned samples, a talking drum, log drum, sub bass and a wordless singing voice made from formants. |
| `desk.py` | The mixing desk: tone, compression, echo, room, rotary speaker, loudness and the final master. |
| `band.py` | `Song`: the form, chords and parts of a song in a short notation, played with human timing, then mixed. |
| `songs/` | The songs, one file for each station, and the stations' own few notes (`idents.py`). Each function returns the song and its stereo recording. |
| `build.py` | Records everything that has changed and packs it for the game. |
| `add.py` | Puts a voice, a student's song, a podcast short or a live stream on a station. |

It needs Python with `numpy`, `scipy`, `soundfile` and `pyfluidsynth`, the program `fluidsynth`, and two free sound sets that are not kept here:

- **MuseScore General** soundfont (MIT licence): `apt-get install fluidsynth musescore-general-soundfont-lossless`. Path in `SOUNDFONT` if it is elsewhere.
- **Versilian Community Sample Library** (CC0): `git clone https://github.com/sgossner/VCSL ~/vcsl`. Path in `VCSL` if it is elsewhere.

## Making the stations

```
python build.py            # everything that has changed (24 songs and 8 idents: about 6 minutes on four cores)
python build.py sunday     # one station
```

The songs go to `apps/client/public/assets/radio/`, the list to `apps/client/public/data/radio.json`. They were written and mixed by measuring
(loudness, tone, rubs between notes), not by ear.

## Putting other things on air

`python add.py linkroad show.mp3 "Morning Show" "Ada, Mass Communication" --kind talk` puts a recording on Link Road FM, the campus station, between
its songs. `--stream https://…` gives a station a live stream: the game plays that when it answers, and the station's own songs when it does not. A real
station has to agree first, and its server has to allow other sites to play it (an `Access-Control-Allow-Origin` header).

Players can also add songs from their own computer in the game's settings; those stay in their browser.
