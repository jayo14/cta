"""Long Song Radio 88.1: Afrobeat by big bands: a few chords, a horn section, and nobody in a hurry."""
from band import Song
import desk as D


def engine(s, w, rest=''):
    """The drummer who never plays the same bar twice, the shekere that does, sticks and congas."""
    s.kit('kick', 36, 'x..x....o.x..x.. x..x...x..x..o..', w, 32); s.kit('snare', 38, '....4..1.1..4..2 ....4..1..2.4.1.', w, 32); s.kit('hat', 42, '4.3.4.3.4.3.4...', w, 32, pan=.25); s.kit('hat', 46, '..............3.', w, 32, pan=.25)
    s.beat('shekere', 'bigd', 'x...x...x...x...', w, pan=-.4, cut=.2); s.beat('shekere', 'cabasa', '..oo..oo..oo..oo', w, pan=-.4, db=-3); s.beat('stick', 'clave', 'x..x..x...x.x...', w + rest, pan=.45)
    s.beat('conga', 'conga', '..x...x.....x.x. ..x...x...x.x.xx', w, pan=-.2); s.beat('conga', 'tumba', 'x.......x..x....', w, pan=-.25); s.beat('conga', 'quintom', '....o.......o.o.', w, pan=-.12)
    s.send('snare conga stick', .12)


def section(s, text, where, db=0.0, low=True):
    """The horns together: trumpet on top, tenor and trombone under it, the baritone an octave down."""
    s.play('trumpet', 56, text, where, base=60, vib=.08, db=db); s.play('tenorsax', 66, text, where, base=60, under=1, db=db - 2); s.play('trombone', 57, text, where, base=60, under=2, db=db - 2)
    if low: s.play('bari', 67, text, where, base=48, db=db - 3)


def finish(s, guitars='tenor rhythm'):
    for g in guitars.split(): s.fx(g, lambda a: D.warm(D.eq(a, 'hp200 b2200+4/1 lp7000'), 1.25))
    s.fx('bass', lambda a: D.squeeze(D.eq(a, 'b85+2 lp3800'), -22, 3)); s.send('trumpet tenorsax trombone', .2, .05); s.send('bari', .12)


def queue_number_forty():
    s = Song('Queue Number Forty', 'The Tall Order Orchestra', 104, 'E', 'intro8 A8 B8 sax16 A8 C8 out4', scale='dorian', swing=.06, seed=51)
    s.prog('Em7 Em7 A7 A7'); engine(s, 'intro:4-7 A B sax C out'); s.kit('crash', 49, 'x...............', 'A:0 B:0 sax:0 C:0', 32); s.kit('snare', 38, '........2.233.45', 'intro:7 B:7 sax:15', 32)
    s.play('bass', 33, '1:2 .:1 5,:1 .:1 7,:1 1:2 .:4 3:1 4:1 3:1 1:1', '*', base=36, follow='bass'); s.play('tenor', 27, '1:1 .:1 3:1 4:1 .:1 3:1 1:1 .:1 7,:1 .:1 1:1 .:1 3:1 .:1 1:1 .:1', '*', base=60, follow=True, pan=-.55, hold=.6)
    s.comp('rhythm', 27, '..x...x...x.x...', 'intro:2-7 A B sax C out', 57, 76, pan=.55, hold=.4, strum=.005); s.comp('organ', 17, '......x-......x-', 'A B C', 57, 74, notes=3)
    section(s, '1:1 .:1 1:2 3:2 4:2 5:4 .:4 | .:16 | 6:1 .:1 6:2 5:2 4:2 5:4 .:4 | .:16', 'intro:4-7 C out')
    section(s, '.:16 | .:8 5^:1 .:1 5^:1 .:1 7^:1 .:3 | .:16 | .:8 5^:1 .:1 4^:1 .:1 2^:1 .:3', 'A B', -2)
    s.sing('voice', '''.:2 5:2 5:2 7:2 5:4 .:4 | 4:2 3:2 1:4 .:8 | .:2 5:2 5:2 6:2 9:4 .:4 | 8:2 6:2 5:4 .:8 | .:2 8:2 8:2 7:2 5:4 .:4 | 7:2 5:2 4:2 3:4 .:6 | .:2 5:2 6:2 5:2 4:2 2:4 .:2 | 2:2 4:2 5:8 .:4''', 'e o a e o o a e', 'A', base=48, who='m', vib=.2)
    for u in (0, 1): s.sing('choir', '8:2 .:1 8:1 .:2 7:2 5:4 .:4 | .:16 | 9:2 .:1 9:1 .:2 6:2 5:4 .:4 | .:16', 'o e a o', 'B', base=48, who='mf', voices=6, spread=.6, under=u)
    s.sing('voice', '.:16 | .:4 5:2 7:2 8:4 7:2 5:2 | .:16 | .:4 5:2 4:2 2:4 1:4', 'a e o a', 'B', base=48, who='m', vib=.2)
    s.play('sax', 'sax', '''.:2 1:2 3:1 4:1 5:6 .:4 | .:4 7:2 5:2 4:2 3:2 1:4 | .:2 5:2 7:1 8:1 9:6 .:4 | 8:2 7:2 5:4 .:8 | 8/:4 7:2 8:2 10:4 8:4 | 7:1 8:1 7:1 5:1 4:2 3:2 1:4 .:4 | 9:3 9:1 7:2 5:2 7:4 .:4 | 5:2 4:2 2:4 .:8 |
        8:1 10:1 11:1 10:1 8:2 7:2 8:4 .:4 | 12/:6 10:2 11:2 10:2 8:4 | 9:2 11:2 12:4 11:2 9:2 7:4 | 9:1 .:1 9:1 .:1 7:2 5:6 .:4 | 5:1 7:1 8:1 10:1 8:1 7:1 5:1 7:1 8:4 .:4 | 10:2 8:2 7:2 5:2 4:2 3:2 1:4 | 2:2 5:2 7:2 9:2 12:4 11:4 | 9\\:6 .:10''', 'sax', base=48)
    section(s, '.:16 | .:16 | .:12 7^:2 7^:2 | 9:6 .:10', 'sax:8-15', -3); finish(s); s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp250'))); s.fx('sax', lambda a: D.squeeze(D.eq(a, 'hp110 b900-2 hs6000+2'), -24, 2.5)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp130 hs5000+2'), -24, 3))
    s.send('sax', .2, .08); s.send('voice choir', .2, .06)
    return s, s.mix({'voice': 0, 'choir': -1, 'sax': 0, 'trumpet': -2, 'tenorsax': -5, 'trombone': -6, 'bari': -6, 'bass': -3, 'tenor': -7, 'rhythm': -9, 'organ': -13, 'kick': -6, 'snare': -10, 'hat': -17, 'shekere': -13, 'stick': -16, 'conga': -9, 'crash': -18}, room=.9, tone=4600)


def generator_must_rest():
    s = Song('Generator Must Rest', 'Tunde Longsleeves & Band', 114, 'A', 'intro8 A8 B8 keys16 B8 out4', scale='dorian', swing=.04, seed=52)
    s.prog('Am7 Am7 D7 D7'); s.prog('Fmaj7 G7 Am7 Am7', 'B'); engine(s, 'intro:4-7 A B keys out'); s.kit('crash', 49, 'x...............', 'A:0 B:0 keys:0 keys:8', 32); s.kit('snare', 38, '....2.2.3.3.4445', 'intro:7 A:7 keys:15', 32)
    s.play('bass', 33, '1:1 .:1 1:1 .:1 5,:1 7,:1 .:1 1:1 .:2 3:2 1:1 .:1 7,:2', 'intro A keys out', base=36, follow='bass'); s.play('bass', 33, '1:3 1:1 .:2 5,:2 1:3 1:1 5:2 3:2', 'B', base=36, follow='bass')
    s.play('tenor', 27, '1:1 1:1 .:1 3:1 .:1 4:1 .:1 5:1 .:1 4:1 .:1 3:1 1:1 .:1 7,:1 .:1', '*', base=60, follow=True, pan=-.55, hold=.55); s.comp('rhythm', 27, '..x..x....x..x..', 'intro:2-7 A B keys out', 57, 76, pan=.55, hold=.35, strum=.005)
    section(s, '5:2 .:2 5:1 7:1 8:2 .:2 7:2 5:4 | .:16 | 8:2 .:2 8:1 9:1 8:2 .:2 6:2 4:4 | .:16', 'intro:4-7 A out', -1); section(s, '8:6 .:2 7:2 5:2 .:4 | 9:6 .:2 7:2 4:2 .:4 | 8:4 .:2 7^:1 8^:1 10:4 .:4 | .:8 8^:1 .:1 7^:1 .:1 5:4', 'B', -2)
    for u in (0, 1): s.sing('choir', '.:16 | .:4 5:2 5:2 7:2 5:2 4:4 | .:16 | .:4 6:2 6:2 5:2 4:2 1:4', 'o a e o', 'A', base=48, who='mm', voices=5, spread=.55, under=u)
    s.sing('voice', '.:2 8:2 8:2 7:2 8:4 .:4 | .:16 | .:2 9:2 9:2 8:2 6:4 .:4 | .:16', 'e a o e', 'A', base=48, who='m', vib=.18)
    for u in (0, 1): s.sing('choir', '8:3 8:1 8:2 7:2 5:4 .:4 | 7:3 7:1 7:2 9:2 9:4 .:4 | 8:2 7:2 5:2 7:2 8:4 .:4 | 5:2 4:2 3:2 1:6 .:4', 'e o a e o', 'B', base=48, who='mf', voices=6, spread=.6, under=u)
    s.play('keys', 'fm', '''1+5:1 .:1 3+7:1 .:3 1+5:2 .:2 4+7:2 .:4 | 8:1 7:1 5:1 7:1 8:2 10:2 8:4 .:4 | 4+8:1 .:1 6+9:1 .:3 4+8:2 .:2 6+9:2 .:4 | 9:1 8:1 6:1 5:1 4:2 6:2 4:4 .:4 | 10:1 .:1 10:1 8:1 .:1 7:1 5:2 7:2 8:2 5:4 | 5:1 7:1 8:1 5:1 7:1 8:1 5:1 7:1 8:4 .:4 | 11:3 9:1 8:2 6:2 9:4 .:4 | 8:2 6:2 4:4 .:8 |
        12:2 10:2 8:2 10:2 7:4 .:4 | 8:1 10:1 8:1 7:1 5:1 7:1 5:1 4:1 3:4 .:4 | 9:1 .:1 9:1 11:1 .:1 9:1 8:2 6:4 .:4 | 6:1 8:1 9:1 11:1 9:1 8:1 6:1 4:1 6:4 .:4 | 5+8:3 5+8:1 .:2 7+10:2 5+8:4 .:4 | 3+7:3 3+7:1 .:2 5+8:2 3+7:4 .:4 | 4+8:3 4+8:1 .:2 6+9:2 4+8:4 .:4 | 6+11:4 4+9:4 4+8:6 .:2''', 'keys', base=60)
    s.play('clav', 7, '1:1 .:2 1:1 3:1 .:1 1:1 .:2 5,:1 .:1 7,:1 .:1 1:1 .:2', 'keys B', base=60, follow=True, pan=.25, hold=.5); section(s, '.:16 | .:16 | .:10 5^:1 .:1 7^:1 .:1 8^:2 | .:16', 'keys:8-15', -3)
    finish(s); s.fx('clav', lambda a: D.eq(a, 'hp200 b1800+3')); s.fx('keys', lambda a: D.tremolo(D.warm(D.eq(a, 'hp120'), 1.2), 4.2, .28)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp130 hs5000+2'), -24, 3)); s.send('keys', .16, .08); s.send('voice choir', .2, .06)
    return s, s.mix({'voice': 0, 'choir': -1, 'keys': 0, 'trumpet': -2, 'tenorsax': -5, 'trombone': -6, 'bari': -6, 'bass': -3, 'tenor': -7, 'rhythm': -10, 'clav': -12, 'kick': -6, 'snare': -10, 'hat': -17, 'shekere': -13, 'stick': -16, 'conga': -9, 'crash': -18}, room=.9, tone=4600)


def come_back_tomorrow():
    s = Song('Come Back Tomorrow', 'The Tall Order Orchestra', 96, 'G', 'intro4 A8 B8 trumpet8 A8 B8 out4', scale='minor', swing=.1, seed=53, low=-1)
    s.prog('Gm7 Gm7 Cm7 D7b9'); s.prog('Eb7 D7b9 Gm7 Gm7', 'B'); engine(s, 'A B trumpet out', ' intro'); s.kit('crash', 49, 'x...............', 'A:0 B:0 trumpet:0', 32); s.kit('snare', 38, '........2.2.3345', 'intro:3 B:7 trumpet:7', 32)
    s.play('bass', 32, '1:3 .:1 5,:1 .:1 1:2 .:2 3:1 1:1 5,:2 7,:2', '*', base=36, follow='bass'); s.play('bari', 67, '1:2 .:1 1:1 3:2 1:1 .:1 .:4 7,:2 5,:2 | .:16', 'intro A trumpet out', base=48)
    s.play('tenor', 27, '1:1 .:1 5:1 .:1 3:1 .:1 5:1 1:1 .:1 5:1 .:1 3:1 .:1 5:1 .:2', 'intro A B trumpet out', base=60, follow=True, pan=-.55, hold=.6); s.comp('rhythm', 27, '....x..x....x..x', 'A B trumpet out', 57, 76, pan=.55, hold=.4, strum=.005); s.comp('organ', 16, 'x---------------', 'B trumpet', 55, 72, notes=3)
    section(s, '.:16 | .:4 5:2 5:2 4:2 3:2 1:4 | .:16 | .:4 2:2 4:2 4:2 2:2 5:4', 'A', -2, False); section(s, '8:3 8:1 6:2 8:2 10:4 .:4 | 6:3 6:1 5:2 4:2 5:4 .:4 | 8:2 7:2 5:2 3:2 5:4 .:4 | .:8 1^:1 .:1 3^:1 .:1 5^:2 .:2', 'B', 0, False)
    s.sing('voice', '.:2 5:2 5:2 5:2 7:4 5:4 | 4:2 3:2 1:6 .:6 | .:2 4:2 6:2 6:2 8:4 6:4 | 5:2 4:2 2:6 .:6 | .:2 8:2 8:2 7:2 5:4 .:4 | 7:2 5:2 3:6 .:6 | .:2 6:2 6:2 5:2 4:4 3:4 | 2:2 4:2 5:8 .:4', 'o a e o e a o', 'A', base=48, who='m', vib=.24)
    for u in (0, 1): s.sing('choir', '10:2 .:2 9:2 8:2 7:4 .:4 | 8:2 .:2 7:2 6:2 5:4 .:4 | 8:4 7:4 5:4 .:4 | .:16', 'a o e a', 'B', base=48, who='mf', voices=6, spread=.6, under=u)
    s.play('solo', 59, '''.:4 5:2 7:2 8:6 .:2 | 7:1 8:1 7:1 5:1 3:4 .:8 | .:2 6:2 8:2 10:2 11:6 10:2 | 9:2 8:2 6:2 4:2 2:4 .:4 | 12/:4 10:2 12:2 10:4 8:4 | 7:2 8:2 10:2 8:2 7:4 5:4 | 8:1 10:1 8:1 6:1 4:4 6:4 8:4 | 9:2 8:2 7:2 5:6 .:4''', 'trumpet', base=60, vib=.18)
    finish(s); s.fx('bari', lambda a: D.eq(a, 'hp70 b200+2')); s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp220'))); s.fx('solo', lambda a: D.eq(a, 'hp250 b2500+2')); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp130 hs5000+2'), -24, 3)); s.send('solo', .3, .15); s.send('voice choir', .22, .06)
    return s, s.mix({'voice': 0, 'choir': -1, 'solo': -1, 'trumpet': -3, 'tenorsax': -5, 'trombone': -6, 'bari': -3, 'bass': -3, 'tenor': -8, 'rhythm': -10, 'organ': -13, 'kick': -6, 'snare': -10, 'hat': -17, 'shekere': -13, 'stick': -15, 'conga': -9, 'crash': -18}, room=1.0, tone=4400)
