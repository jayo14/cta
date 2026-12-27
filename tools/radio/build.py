#!/usr/bin/env python3
"""Records every station and packs it for the game.

    python build.py                 everything that has changed since the last time
    python build.py lagoon sunday   only these stations
    JOBS=2 python build.py          two at a time (default 4)

Songs go to apps/client/public/assets/radio/<station>/<name>.ogg (Opus, 48 kbit/s), the list to apps/client/public/data/radio.json.
Songs, talk or podcasts that people bring are listed there too, under "extra": see README.md. This script leaves those alone.
"""
import hashlib, importlib, json, os, subprocess, sys, tempfile, time
from multiprocessing import get_context
from pathlib import Path

HERE = Path(__file__).resolve().parent; sys.path[:0] = [str(HERE), str(HERE / 'songs')]
OUT = HERE.parents[1] / 'apps/client/public'; LIST = OUT / 'data/radio.json'
STATIONS = [
    ('lagoon', 'High Tide FM', '100.1', 'Afrobeats', ['small_chops', 'shuttle_fare', 'dusk_on_the_bridge']),
    ('laststop', 'Last Bus Stop', '107.1', 'Street pop and amapiano', ['no_change', 'hold_your_change', 'last_seat_home']),
    ('veranda', 'Veranda Radio', '91.9', 'Highlife', ['sunday_rice', 'under_the_almond_tree', 'good_evening_neighbour']),
    ('party', 'Party Rice FM', '104.9', 'Juju and fuji', ['spray_softly', 'canopy_and_chairs', 'until_the_cooler_is_empty']),
    ('longsong', 'Long Song Radio', '88.1', 'Afrobeat', ['queue_number_forty', 'generator_must_rest', 'come_back_tomorrow']),
    ('sunday', 'Sunday Best', '95.3', 'Gospel', ['this_morning_too', 'count_them_again', 'quiet_waters']),
    ('nightclass', 'Night Class', '101.1', 'Slow songs', ['after_the_last_lecture', 'rain_on_the_roof', 'walk_you_to_the_gate']),
    ('linkroad', 'Link Road FM', '106.1', 'The campus station', ['reading_week', 'library_fan', 'borrowed_notes']),
]


def mark(station, song):
    """Changes when the song, or the studio it is made in, does."""
    src = (HERE / 'songs' / ('idents.py' if song == 'ident' else f'{station}.py')).read_bytes(); return hashlib.sha1(src + b''.join((HERE / f).read_bytes() for f in ('band.py', 'desk.py', 'sounds.py'))).hexdigest()[:12]


def record(job):
    import soundfile as sf
    station, song = job; t = time.time(); s, a = getattr(importlib.import_module('idents'), station)() if song == 'ident' else getattr(importlib.import_module(station), song)()
    f = OUT / 'assets/radio' / station / f'{song}.ogg'; f.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        w = f'{d}/a.wav'; sf.write(w, a, 44100, subtype='PCM_24'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', w, '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-map_metadata', '-1', '-metadata', f'title={s.title}', '-metadata', f'artist={s.artist}', str(f)], check=True)
    return station, song, dict(title=s.title, artist=s.artist, file=f'assets/radio/{station}/{song}.ogg', secs=round(len(a) / 44100, 2), mark=mark(station, song)), f.stat().st_size, time.time() - t


if __name__ == '__main__':
    old = json.loads(LIST.read_text()) if LIST.exists() else {'stations': []}; had = {s['id']: s for s in old['stations']}; want = sys.argv[1:]; done = {}
    for id_, *_, songs in STATIONS:
        for k in ['ident'] + songs:
            q = (had.get(id_, {}).get('ident') if k == 'ident' else next((x for x in had.get(id_, {}).get('songs', []) if x['file'].endswith(f'/{k}.ogg')), None))
            if q and (OUT / q['file']).exists() and (q['mark'] == mark(id_, k) or want and id_ not in want): done[id_, k] = q
    jobs = [(i, k) for i, *_, songs in STATIONS for k in ['ident'] + songs if (i, k) not in done and (not want or i in want)]

    def write():
        L = []
        for i, name, freq, about, songs in STATIONS:
            S = [done[i, k] for k in songs if (i, k) in done]
            if S: L.append(dict(id=i, name=name, freq=freq, about=about, **({'ident': done[i, 'ident']} if (i, 'ident') in done else {}), songs=S, extra=had.get(i, {}).get('extra', []), **({'stream': had[i]['stream']} if had.get(i, {}).get('stream') else {})))
        LIST.write_text(json.dumps({'stations': L}, indent=1, ensure_ascii=False) + '\n')
    with get_context('spawn').Pool(int(os.environ.get('JOBS', 4)), maxtasksperchild=2) as pool:
        for i, k, q, size, dt in pool.imap_unordered(record, jobs, chunksize=1): done[i, k] = q; write(); print(f"{i}/{k}: {q['secs']:.0f}s, {size / 1024:.0f} kB, made in {dt:.0f}s", flush=True)
    write(); print(len(jobs), 'made,', len(done), 'in all')
