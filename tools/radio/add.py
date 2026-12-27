#!/usr/bin/env python3
"""Puts something people made on a station: a presenter's voice, a student's own song, a podcast short.

    python add.py linkroad show.mp3 "Morning Show" "Ada, Mass Communication" --kind talk
    python add.py linkroad --stream https://example.org/live      the live stream of a real station (it needs their permission, https and CORS)
    python add.py linkroad --list | --remove "Morning Show"

It is levelled to the loudness of the songs, packed as Opus and written under "extra" in apps/client/public/data/radio.json. Needs ffmpeg.
Only put on what the people in it have agreed to, and no songs from records: the game is public.
"""
import argparse, json, re, subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'apps/client/public'; LIST = OUT / 'data/radio.json'
p = argparse.ArgumentParser(); p.add_argument('station'); p.add_argument('file', nargs='?'); p.add_argument('title', nargs='?'); p.add_argument('artist', nargs='?', default='')
p.add_argument('--kind', choices=['song', 'talk', 'podcast'], default='talk'); p.add_argument('--stream'); p.add_argument('--list', action='store_true'); p.add_argument('--remove'); a = p.parse_args()
d = json.loads(LIST.read_text()); s = next((x for x in d['stations'] if x['id'] == a.station), None)
if not s: raise SystemExit(f"No station {a.station}. There are: {', '.join(x['id'] for x in d['stations'])}")
if a.list: print('\n'.join(f"{x.get('kind', 'song')}: {x['title']} ({x.get('artist', '')}), {x['secs']:.0f} s" for x in s['extra']) or 'nothing yet'); raise SystemExit
if a.stream is not None:
    if a.stream and not a.stream.startswith('https://'): raise SystemExit('The address has to begin with https://, or browsers will not play it.')
    s.pop('stream', None); s.update({'stream': a.stream} if a.stream else {})
elif a.remove:
    gone = [x for x in s['extra'] if x['title'] == a.remove]; s['extra'] = [x for x in s['extra'] if x['title'] != a.remove]; [(OUT / x['file']).unlink(missing_ok=True) for x in gone]; print(len(gone), 'taken off')
else:
    if not a.file or not a.title: raise SystemExit('Give a file and a title.')
    name = re.sub(r'[^a-z0-9]+', '_', a.title.lower()).strip('_') or 'item'; f = OUT / f'assets/radio/{a.station}/extra/{name}.ogg'; f.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', a.file, '-vn', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=9', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', '-map_metadata', '-1', '-metadata', f'title={a.title}', str(f)], check=True)
    secs = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)], check=True, capture_output=True, text=True).stdout)
    s['extra'] = [x for x in s['extra'] if x['title'] != a.title] + [dict(title=a.title, artist=a.artist, file=str(f.relative_to(OUT)), secs=round(secs, 2), kind=a.kind)]; print(f'{a.title}: {secs:.0f} s, on {s["name"]}')
LIST.write_text(json.dumps(d, indent=1, ensure_ascii=False) + '\n')
