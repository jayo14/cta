"""Night Class 101.1: slow songs for late hours."""
from band import Song
import numpy as np
import desk as D
import sounds as S


def after_the_last_lecture():
    s = Song('After the Last Lecture', 'Kemi Halogen', 75, 'Eb', 'intro4 A8 B8 A8 B8 sax8 out4', swing=.16, seed=71, low=2)
    s.prog('Abmaj9 Gm7 Fm9 Bb13'); s.prog('Abmaj9 Bb13 Gm7 Cm9', 'B'); w = 'A B sax'
    s.beat('kick', 'kickd', 'x......x..x.....', w); s.beat('snap', 'snap', '....x.......x...', w, late=.012); s.beat('snap', 'clap808', '............o...', 'B', db=-6); s.beat('hat', 'hat8', 'x.o.x.o.x.oox.o.', w, pan=.25); s.beat('hat', 'hat8o', '..............o.', w, pan=.25); s.beat('shaker', 'shlu', '..o...o...o...o.', w, pan=-.35)
    s.comp('keys', 'fm', 'x-------..x-x---', 'intro A B sax out', 51, 72, rootless=True); s.pad('pad', 'B sax', 53, 74, dark=1600); s.play('bass', 'sub', '1:6 .:1 1:1 1:2 .:2 5,:2 7,:2', w, base=36, follow='bass')
    s.sing('voice', '.:2 5:2 5:2 6:2 8:4 7:2 6:2 | 5:6 3:2 .:8 | .:2 4:2 4:2 5:2 6:4 5:2 4:2 | 3:4 2:6 .:6 | .:2 10:2 9:2 8:2 8:4 6:4 | 5:6 3:2 .:8 | .:2 4:2 5:2 6:2 8:4 6:4 | 5:8 .:8', 'u a e o a o e u', 'A', base=60, who='f', vib=.24, glide=.08, breath=.09)
    for o, d, p in ((0, 0, 0), (1, -6, .4), (2, -7, -.4)): s.sing('voice' if not o else 'back', '10:4 9:2 8:2 8:4 .:4 | 9:4 9:2 7:2 6:4 .:4 | 7:4 7:2 5:2 5:4 .:4 | 6:2 5:2 3:8 .:4', 'a o e u', 'B', base=60, who='f', vib=.22, under=o, db=d, pan=p, glide=.07, breath=.09)
    s.play('sax', 'sax', '.:4 5:2 8:2 10:6 9:2 | 8:3 7:1 5:4 .:8 | .:2 6:2 8:2 9:2 11:4 10:4 | 9:2 8:2 6:4 5:4 .:4 | 12/:6 10:2 8:4 10:4 | 9:1 10:1 9:1 7:1 5:6 .:6 | 8:2 9:2 11:2 9:2 8:4 6:4 | 5:4 7:4 6:6 .:2', 'sax', base=48)
    s.fx('keys', lambda a: D.tremolo(D.chorus(D.eq(a, 'hp110 lp6500'), mix=.3), 3.2, .25)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp180 hs6000+3'), -26, 3)); s.fx('sax', lambda a: D.eq(a, 'hp110 b900-2')); s.send('voice', .3, .14); s.send('back', .4, .1); s.send('sax', .34, .16); s.send('keys', .14); s.send('snap', .2)
    return s, s.mix({'voice': 0, 'back': -5, 'sax': -1, 'keys': -5, 'pad': -15, 'bass': -3, 'kick': -4, 'snap': -9, 'hat': -19, 'shaker': -21}, room=1.9, tone=4600, beat_echo=3)


def rain_on_the_roof():
    s = Song('Rain on the Roof', 'Dami & the Louvres', 83, 'B', 'intro4 A8 B8 guitar8 B8 out4', scale='minor', swing=.12, seed=72, low=1)
    s.prog('Gmaj7 F#m7 Em9 Bm7'); w = 'A B guitar'; r = np.random.default_rng(4); n = s.n; rain = D.eq(D.stereo(r.standard_normal(n)) * .3 + r.standard_normal((n, 2)) * .5, 'hp500 lp6500 b1800+2'); drops = np.zeros((n, 2)); k = r.integers(0, n - 900, int(n / 44100 * 14))
    for i in k: f = r.uniform(900, 2600); t = np.arange(700) / 44100; drops[i:i + 700] += (np.sin(2 * np.pi * f * t) * np.exp(-t / .006) * r.uniform(.2, 1))[:, None] * np.array([r.uniform(.2, 1), r.uniform(.2, 1)])
    s.tracks['rain'] = rain * .5 + drops * 2
    s.beat('kick', 'kickd', 'x.....x...x.....', w); s.beat('rim', 'rim', '....x.......x...', w, pan=.1); s.beat('hat', 'hat8', 'o.x.o.x.o.x.o.xo', w, pan=.25); s.beat('conga', 'congam', '..o..o....o..o.o', 'B guitar', pan=-.3); s.play('bass', 32, '1:5 .:1 1:2 5,:4 1:2 3:2', w, base=36, follow='bass')
    s.play('nylon', 24, '1:2 5:1 8:1 10:2 8:2 5:2 8:1 5:1 3:2 5:2', 'intro A B out', base=60, follow=True, pan=-.3); s.comp('keys', 4, 'x-----x---------', 'B guitar', 54, 73, pan=.25, rootless=True); s.pad('pad', 'B guitar out', 54, 74, dark=1300)
    s.sing('voice', '.:2 3:2 5:2 5:2 7:4 5:4 | 4:2 3:2 2:4 .:8 | .:2 1:2 3:2 4:2 5:4 3:4 | 2:2 1:10 .:4 | .:2 8:2 7:2 5:2 7:4 5:4 | 4:2 5:2 7:4 .:8 | .:2 8:2 7:2 5:2 4:4 3:4 | 4:2 5:10 .:4', 'a e o a u o e', 'A', base=60, who='f', vib=.24, glide=.07, breath=.1)
    s.sing('voice', '10:4 9:2 8:2 7:4 .:4 | 9:4 7:2 5:2 4:4 .:4 | 8:4 7:2 5:2 4:4 .:4 | 5:12 .:4', 'a e o u', 'B', base=60, who='f', vib=.24, breath=.1); s.sing('man', '10:4 9:2 8:2 7:4 .:4 | 9:4 7:2 5:2 4:4 .:4 | 8:4 7:2 5:2 4:4 .:4 | 5:12 .:4', 'a e o u', 'B', base=48, who='m', vib=.2, under=1, pan=.25)
    s.play('guitar', 26, '.:4 7:2 8:2 10:4 8:4 | 9:3 7:1 5:4 4:4 .:4 | .:2 8:1 10:1 11:2 10:2 8:4 7:4 | 5:2 7:2 8:8 .:4 | 12:4 10:2 8:2 10:4 7:4 | 9:2 7:2 5:2 7:2 4:4 .:4 | 8:1 7:1 5:1 7:1 8:2 11:2 10:4 8:4 | 5:12 .:4', 'guitar', base=60, vib=.15)
    s.fx('keys', lambda a: D.chorus(D.eq(a, 'hp150'), mix=.3)); s.fx('guitar', lambda a: D.eq(a, 'hp120 lp5500')); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp180 hs6000+3'), -26, 3)); s.send('voice man', .32, .12); s.send('guitar', .26, .16); s.send('nylon', .18); s.send('rim conga', .18)
    return s, s.mix({'voice': 0, 'man': -5, 'guitar': 0, 'nylon': -4, 'keys': -9, 'pad': -16, 'bass': -5, 'kick': -7, 'rim': -13, 'hat': -21, 'conga': -14, 'rain': -23}, room=1.7, tone=4400)


def walk_you_to_the_gate():
    s = Song('Walk You to the Gate', 'Femi Sixstrings', 93, 'F', 'intro4 A8 B8 A8 B8 out4', swing=.12, seed=73)
    s.prog('Bbmaj7 C F/A Dm7'); s.prog('Bbmaj7 C Am7 Dm7 Bbmaj7 C F F', 'B'); w = 'A B out'
    s.beat('kick', 'kick', 'x..x....x..x....', w); s.beat('rim', 'rim', 'x..x..x...x.x...', w, pan=.2); s.beat('snap', 'snap', '....x.......x...', w); s.beat('shaker', 'shd', 'o.x.o.x.o.x.o.x.', w, pan=-.35); s.beat('conga', 'conga', '......x.....x.x.', w, pan=-.25); s.beat('conga', 'tumba', '..x.......x.....', w, pan=-.25)
    s.play('bass', 33, '1:3 1:1 .:2 5,:2 1:3 5:1 .:2 3:2', w, base=36, follow='bass'); s.play('pick', 25, '1:1 5:1 8:1 5:1 10:1 5:1 8:1 5:1 9:1 5:1 8:1 5:1 10:1 8:1 5:1 3:1', '*', base=60, follow=True, pan=-.35); s.comp('keys', 4, '..x...x...x...x.', 'B out', 55, 74, pan=.3, hold=.6); s.pad('pad', 'B', 55, 74, dark=1500)
    s.sing('voice', '.:2 5:2 5:2 6:2 5:4 3:4 | 2:2 3:2 5:4 .:8 | .:2 5:2 8:2 8:2 7:4 5:4 | 6:2 5:2 3:6 .:6 | .:2 6:2 6:2 8:2 6:4 5:4 | 5:2 3:2 2:6 .:6 | .:2 3:2 5:2 6:2 5:4 3:4 | 2:2 1:8 .:6', 'o a e o a u o', 'A', base=48, who='m', vib=.22, glide=.06, breath=.07)
    b = '8:3 8:1 8:2 9:2 10:4 .:4 | 9:3 9:1 9:2 7:2 5:4 .:4 | 7:3 7:1 7:2 5:2 7:4 .:4 | 6:2 5:2 3:2 5:6 .:4 | 8:3 8:1 8:2 9:2 10:4 .:4 | 9:3 9:1 10:2 9:2 7:4 .:4 | 8:2 6:2 5:2 3:2 5:4 .:4 | 1:12 .:4'
    s.sing('voice', b, 'a e o a u', 'B', base=48, who='m', vib=.22, breath=.07); s.sing('back', b, 'a e o a u', 'B', base=60, who='f', vib=.2, breath=.1, db=-2, pan=.3); s.sing('back', b, 'a e o a u', 'B', base=48, who='m', under=1, vib=.2, db=-3, pan=-.3)
    s.play('lead', 25, '.:8 5:2 6:2 8:4 | 9:3 8:1 5:4 .:8 | .:8 8:2 9:2 10:4 | 8:2 6:2 5:4 .:8', 'intro out', base=60, pan=.1); s.play('lead', 25, '.:16 | .:8 9:1 8:1 7:1 5:1 2:4 | .:16 | .:8 10:1 8:1 6:1 5:1 3:4', 'A', base=60, pan=.25)
    s.fx('pick', lambda a: D.eq(a, 'hp140 b3500+2/1')); s.fx('keys', lambda a: D.tremolo(D.eq(a, 'hp150'), 4, .25)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp130 hs5500+3'), -25, 3)); s.fx('bass', lambda a: D.squeeze(a, -22, 3)); s.send('voice back', .26, .1); s.send('lead', .22, .12); s.send('pick', .12); s.send('snap rim', .16)
    return s, s.mix({'voice': 0, 'back': -5, 'lead': -2, 'pick': -6, 'keys': -11, 'pad': -15, 'bass': -4, 'kick': -6, 'rim': -13, 'snap': -11, 'shaker': -19, 'conga': -12}, room=1.4, tone=4600)
