# Radio studio

Writes and records the music of the game's radio stations. Every song is original: the notes are written in `songs/*.py`, one file for each
station, and played by the instruments below. Nothing is sampled from a record and no real artist, song or station is copied.

| File | What it is |
|---|---|
| `sounds.py` | The instruments: struck sounds, tuned samples, a talking drum, log drum, sub bass and a wordless singing voice made from formants. |
| `desk.py` | The mixing desk: tone, compression, echo, room, rotary speaker, loudness and the final master. |
| `band.py` | `Song`: the form, chords and parts of a song in a short notation, played with human timing, then mixed. |
| `songs/` | The songs. Each function returns the song and its stereo recording. |

It needs Python with `numpy`, `scipy`, `soundfile` and `pyfluidsynth`, the program `fluidsynth`, and two free sound sets that are not kept here:

- **MuseScore General** soundfont (MIT licence): `apt-get install fluidsynth musescore-general-soundfont-lossless`. Path in `SOUNDFONT` if it is elsewhere.
- **Versilian Community Sample Library** (CC0): `git clone https://github.com/sgossner/VCSL ~/vcsl`. Path in `VCSL` if it is elsewhere.
