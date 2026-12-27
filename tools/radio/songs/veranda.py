"""Veranda Radio 91.9: highlife and palm-wine guitar."""
from band import Song
import desk as D


def yard(s, w, bell=True):
    """Highlife percussion: side stick on the clave, bell, shekere that never stops, congas that answer."""
    s.kit('kick', 36, 'x.......x.....o. x.......x..o..x.', w, 32); s.beat('stick', 'rim', 'x..x..x...x.x...', w, pan=.1); s.kit('hat', 42, '4.2.4.2.4.2.4.2.', w, 32, pan=.25)
    s.beat('shekere', 'bigd', 'x...x...x...x...', w, pan=-.35, cut=.22); s.beat('shekere', 'cabasa', '..oo..oo..oo..oo', w, pan=-.35, db=-3)
    if bell: s.beat('bell', 'agogoh', 'x...x.x...x.x...', w, pan=.45); s.beat('bell', 'agogol', '..x.....x.......', w, pan=.45)
    s.beat('conga', 'conga', '............x.x. ......x.....x.x.', w, pan=-.25); s.beat('conga', 'quintom', 'o.o.x.o.o.o.x...', w, pan=-.15); s.beat('conga', 'tumba', '........x....... x.......x.......', w, pan=-.3)
    s.send('stick conga', .14); s.send('bell', .1)


def old(s, names):
    """The tone of an old clean guitar amplifier: narrow, warm, a little chorus and a short slap of echo."""
    for g in names.split(): s.fx(g, lambda a: D.chorus(D.warm(D.eq(a, 'hp170 b2300+4/1 lp7500'), 1.15), mix=.3))


def sunday_rice():
    s = Song('Sunday Rice', 'The Veranda Five', 112, 'G', 'intro8 A8 B8 A8 B8 solo8 B8 out4', swing=.12, seed=31)
    s.prog('G G C C D7 D7 G G'); s.prog('C G D7 G', 'B out'); yard(s, 'intro:4-7 A B solo out'); s.kit('kick', 38, '........1.1.223.', 'intro:3 A:7 B:7 solo:7', 32); s.kit('crash', 49, 'x...............', 'A:0 B:0 solo:0', 32)
    s.play('bass', 32, '1:3 .:1 3:2 5:2 .:2 5:2 6:2 5:2 | 1:3 .:1 5:2 3:2 .:2 5,:2 6,:2 7,:2', '*', base=36, follow='bass')
    s.play('tenor', 27, '1:1 .:1 5:1 3:1 .:1 5:1 6:1 .:1 5:1 .:1 3:1 5:1 .:1 6:1 5:1 .:1', '*', base=60, follow=True, pan=-.5); s.comp('rhythm', 27, '..x...x...x...xo', 'intro:4-7 A B solo out', 55, 74, pan=.5, hold=.5, strum=.006)
    tune = '''.:4 5:2 5:2 6:2 5:2 3:4 | 5:2 3:2 2:2 1:4 .:6 | .:4 6:2 6:2 8:2 7:2 6:4 | 8:2 6:2 5:2 6:4 .:6 | .:4 4:2 4:2 5:2 4:2 2:4 | 4:2 2:2 1:2 2:4 .:6 | .:4 3:2 4:2 5:2 6:2 5:4 | 3:2 2:2 1:8 .:4'''
    s.play('trumpet', 56, tune, 'intro solo', base=60, vib=.12); s.play('trombone', 57, tune, 'intro solo', base=60, under=2, vib=.1)
    s.sing('voice', tune, 'e o e a o o e o', 'A', base=60, who='m', vib=.25); s.sing('voice', tune, 'e o e a o o e o', 'A', base=60, who='m', voices=1, under=1, db=-5, pan=.2)
    ans = '8:3 8:1 8:2 6:2 8:4 .:4 | 5:3 5:1 6:2 5:2 3:4 .:4 | 4:3 4:1 5:2 4:2 2:4 .:4 | 3:2 2:2 1:2 .:2 1:4 .:4 | 8:3 8:1 8:2 6:2 8:4 .:4 | 5:3 5:1 6:2 5:2 3:4 .:4 | 4:3 4:1 5:2 4:2 2:4 .:4 | 3:2 4:2 5:4 8:4 .:4'
    s.sing('choir', ans, 'o e o a e', 'B', base=60, voices=6, who='mf', spread=.6); s.sing('choir', ans, 'o e o a e', 'B', base=60, voices=4, who='mf', spread=.6, under=1)
    s.play('lead', 27, '''.:12 5:1 6:1 8:2 | 9:2 8:1 6:1 5:4 .:8 | .:12 8:1 9:1 10:2 | 8:2 6:2 8:4 .:8 | .:12 4:1 5:1 6:2 | 7:2 6:1 5:1 4:4 .:8 | .:12 5:1 6:1 7:2 | 8:3 5:1 3:4 .:8''', 'A', base=60, pan=.2)
    s.play('trumpet', 56, '.:12 5:2 6:2 | .:12 3:2 4:2 | .:12 4:2 5:2 | .:4 8^:2 8^:2 .:8', 'B', base=60); s.play('trombone', 57, '.:12 5:2 6:2 | .:12 3:2 4:2 | .:12 4:2 5:2 | .:4 8^:2 8^:2 .:8', 'B', base=60, under=1)
    s.play('lead', 27, '''3+5:2 4+6:2 5+8:4 .:2 5+8:1 4+6:1 3+5:4 | .:2 3+5:1 4+6:1 5+8:2 4+6:2 3+5:4 .:4 | 6+8:2 6+8:1 8+10:3 6+8:2 4+6:4 .:4 | .:2 8:1 10:1 11:2 10:2 8:4 6:4 |
        9:1 8:1 7:1 6:1 7:2 5:2 4:4 .:4 | 4+7:2 4+7:1 5+9:3 4+7:2 4+6:2 4:2 .:4 | .:2 5:1 6:1 8:2 9:2 10:3 9:1 8:4 | 3+5:2 4+6:2 3+5:2 1+3:2 1+3:4 .:4''', 'solo', base=60, db=2)
    s.play('lead', 27, '8+10:3 8+10:1 6+8:2 8+10:2 6+8:4 .:4 | 5+8:3 5+8:1 3+5:2 5+8:2 3+5:4 .:4 | 4+7:3 4+7:1 4+6:2 4+7:2 2+4:4 .:4 | 3+5:2 4+6:2 3+5:12', 'out', base=60)
    old(s, 'tenor rhythm lead'); s.fx('bass', lambda a: D.squeeze(D.eq(a, 'b90+2 lp4000'), -22, 3)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp150 hs5000+2'), -24, 3))
    s.send('lead', .16, .2); s.send('tenor rhythm', .1); s.send('voice', .2, .1); s.send('choir', .25); s.send('trumpet trombone', .25)
    return s, s.mix({'voice': 0, 'choir': -1, 'trumpet': -3, 'trombone': -6, 'lead': -3, 'tenor': -7, 'rhythm': -10, 'bass': -4, 'kick': -7, 'stick': -11, 'hat': -18, 'shekere': -14, 'bell': -15, 'conga': -9, 'crash': -18}, room=.8, tone=4500, beat_echo=2)


def under_the_almond_tree():
    s = Song('Under the Almond Tree', 'Uncle Bottle', 98, 'C', 'intro4 A8 B8 solo8 A8 out4', swing=.14, seed=32, low=-3)
    s.prog('C F G7 C'); s.prog('Am F C G7 Am F G7 C', 'B')
    s.beat('frame', 'frame', 'x.....x.x....... x.....x.x...x...', 'A B solo out', pan=-.1); s.beat('frame', 'frames', '....o.......o.oo', 'A B solo out', pan=-.2); s.beat('bottle', 'bell2', 'x..x..x...x.x...', '*', pan=.4, tune=9); s.beat('shaker', 'shd', '3.4.3.4.3.4.3.4.', 'A B solo out', pan=-.4); s.beat('shaker', 'shu', '.2.2.2.2.2.2.2.2', 'A B solo out', pan=-.4)
    s.play('pick', 24, '1,:2 5:1 8:1 5,:2 3:1 5:1 1,:2 8:1 5:1 5,:2 3:1 5:1 | 1,:2 5:1 8:1 5,:2 3:1 5:1 1,:2 8:1 9:1 5,:1 8:1 5:1 3:1', '*', base=60, follow=True, pan=-.35); s.play('pickb', 25, '.:2 3:1 5:1 .:2 5:1 8:1 .:2 5:1 3:1 .:2 5:1 .:1', 'A B solo', base=60, follow=True, pan=.45); s.play('bass', 32, '1:4 .:2 5,:2 1:4 5,:4', 'A B solo out', base=36, follow='bass')
    s.play('lead', 25, '''.:2 5:2 8:2 7:2 8:4 5:4 | 6:3 8:1 6:2 5:2 4:4 .:4 | .:2 4:2 5:2 7:2 9:4 7:2 5:2 | 8:3 7:1 6:2 5:2 3:4 .:4 | .:2 10:2 10:2 9:2 8:4 5:4 | 8:3 6:1 8:2 9:2 8:4 6:4 | 7:2 9:2 8:2 7:2 5:2 4:2 2:4 | 1:10 .:6''', 'A intro', base=60, pan=.1)
    v = '3:4 3:2 2:2 1:4 .:4 | 1:2 2:2 3:2 4:4 .:6 | 3:4 3:2 4:2 5:4 .:4 | 4:2 3:2 2:8 .:4 | 3:4 3:2 2:2 1:4 .:4 | 1:2 2:2 3:2 4:4 6:2 .:4 | 5:3 4:1 3:2 2:2 7,:4 .:4 | 1:10 .:6'
    s.sing('voice', v, 'o u o a o o u a', 'B', base=60, who='m', vib=.3, glide=.07); s.sing('voice', v, 'o u o a o o u a', 'B', base=60, who='m', vib=.3, over=1, db=-6, pan=.25)
    s.play('lead', 25, '.:12 5:1 6:1 5:1 3:1 | .:12 6:1 8:1 6:1 5:1 | .:12 8:1 7:1 6:1 5:1 | .:12 5:1 4:1 3:1 2:1', 'B', base=72, pan=.1)
    s.play('lead', 25, '''3+5:2 5+8:2 3+5:1 4+6:1 5+8:2 8+10:4 5+8:4 | 6+8:2 4+6:2 6+8:2 8+10:2 6+8:4 .:4 | 11:1 10:1 9:1 7:1 9:2 7:2 5:2 4:2 2:2 4:2 | 3+5:3 3+5:1 4+6:2 3+5:2 1+3:4 .:4 |
        8:1 9:1 10:2 12:2 10:2 8:1 9:1 8:2 5:4 | 6:1 8:1 9:2 11:2 9:2 8:4 6:4 | 7+9:2 7+9:1 9+11:3 7+9:2 5+7:4 4+7:4 | 5+8:4 3+5:4 1+3:6 .:2''', 'solo', base=60, pan=.1)
    for g in ('pick', 'pickb', 'lead'): s.fx(g, lambda a: D.eq(a, 'hp110 b3200+2/1'))
    s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp140 hs5000+2'), -24, 3)); s.send('lead', .16); s.send('pick pickb', .1); s.send('voice', .2); s.send('frame bottle', .12)
    return s, s.mix({'lead': 0, 'voice': 0, 'pick': -5, 'pickb': -9, 'bass': -8, 'frame': -8, 'bottle': -15, 'shaker': -17}, room=.6, tone=4000)


def good_evening_neighbour():
    s = Song('Good Evening, Neighbour', 'Evening Dress Band', 118, 'F', 'intro4 A16 B8 sax16 B8 A8 out4', swing=.1, seed=33)
    s.prog('F Dm7 Gm7 C7'); s.prog('Bb F C7 F', 'B'); yard(s, 'A B sax out'); s.kit('kick', 38, '....1.......1..1', 'A B sax out', 32); s.kit('kick', 38, '........2.23334.', 'intro:3 A:7 A:15 sax:7 sax:15 B:7', 32); s.kit('crash', 49, 'x...............', 'A:0 B:0 sax:0 sax:8', 32); s.beat('stick', 'tomhs', 'x..x..x.........', 'intro:1 intro:3')
    s.play('bass', 32, '1:2 .:1 1:1 3:2 .:2 5:2 .:1 5:1 6:2 5:2 | 1:2 .:1 1:1 3:2 .:2 5:2 5:2 3:2 2:2', '*', base=36, follow='bass')
    s.comp('rhythm', 27, '..x...x...x...x.', 'A B sax out', 57, 76, pan=.5, hold=.45, strum=.005); s.play('tenor', 27, '5:1 .:1 8:1 5:1 .:1 9:1 8:1 .:1 5:1 .:1 8:1 5:1 .:1 3:1 5:1 .:1', 'A B sax out', base=60, follow=True, pan=-.5); s.comp('organ', 16, 'x---------------', 'B sax:8-15', 55, 74)
    head = '''5:2 .:2 5:2 6:2 8:4 .:4 | 8:2 6:2 5:2 6:6 .:4 | 4:2 .:2 4:2 5:2 6:4 .:4 | 5:2 4:2 3:2 2:6 .:4 | 5:2 .:2 5:2 6:2 8:4 .:4 | 10:2 9:2 8:2 6:6 .:4 | 9:2 .:2 8:2 6:2 4:4 .:4 | 5:2 7,:2 2:2 1:6 .:4'''
    for n, i, u in (('trumpet', 56, 0), ('alto', 65, 1), ('trombone', 57, 2)): s.play(n, i, head, 'A', base=60, under=u, vib=.1)
    b = '''10:3 10:1 9:2 8:2 6:4 .:4 | 8:3 8:1 6:2 5:2 3:4 .:4 | 9:3 9:1 8:2 6:2 5:4 .:4 | 6:2 5:2 3:2 5:6 .:4 | 10:3 10:1 9:2 8:2 11:4 .:4 | 10:3 8:1 6:2 5:2 8:4 .:4 | 7:2 6:2 5:2 4:2 2:4 .:4 | 3:2 2:2 1:8 .:4'''
    s.sing('choir', b, 'a e o a o', 'B', base=48, voices=5, who='mf', spread=.55); s.sing('choir', b, 'a e o a o', 'B', base=48, voices=4, who='mf', spread=.55, under=1)
    for n, i, u in (('trumpet', 56, 0), ('alto', 65, 1), ('trombone', 57, 2)):
        s.play(n, i, '.:12 8^:2 8^:2 | .:12 8^:2 8^:2 | .:12 7^:2 7^:2 | .:8 5^:2 6^:2 8:4', 'B', base=60, under=u)
        s.play(n, i, '.:8 5^:1 .:1 5^:1 .:1 8^:1 .:3 | .:16 | .:16 | 6^:1 .:1 5^:1 .:1 4^:1 .:1 2:6 .:4', 'sax:8-15', base=60, under=u, db=-3)
        s.play(n, i, '5:1 .:2 5:1 .:2 5:2 6:2 8:2 .:4 | .:16 | 8:1 .:2 8:1 .:2 7:2 5:2 4:2 .:4 | .:16', 'intro', base=60, under=u)
        s.play(n, i, '5:2 .:2 5:2 6:2 8:4 .:4 | 8:2 6:2 5:2 6:6 .:4 | 4:2 5:2 6:2 7:2 9:4 7:4 | 8:3 .:1 8:12', 'out', base=60, under=u)
    s.play('sax', 'sax', '''.:2 5:1 6:1 8:2 9:2 10:4 .:4 | 8:2 9:1 10:1 8:2 6:2 5:4 .:4 | .:2 6:2 8:2 9:2 11:3 10:1 9:4 | 7:2 9:2 8:2 7:2 5:4 .:4 | 10/:6 9:2 8:2 6:2 5:4 | 6:1 8:1 6:1 5:1 3:2 5:2 6:4 .:4 | 4:2 6:2 8:2 9:2 8:2 6:2 4:4 | 5:2 7:2 9:2 7:2 5:4 .:4 |
        12/:4 10:2 12:2 10:4 .:4 | 8:1 9:1 10:1 9:1 8:2 6:2 8:4 .:4 | 11:2 11:1 10:1 9:2 8:2 6:4 .:4 | 9:3 8:1 7:2 5:2 4:4 .:4 | 5:1 6:1 8:1 9:1 10:2 12:2 13:4 .:4 | 12:2 10:2 8:2 10:2 6:4 .:4 | 6:2 8:2 9:2 11:2 13\\:4 .:4 | 9:2 8:2 7:2 9:2 8:4 .:4''', 'sax', base=60)
    old(s, 'tenor rhythm'); s.fx('bass', lambda a: D.squeeze(D.eq(a, 'b90+2 lp4000'), -22, 3)); s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp200'))); s.fx('sax', lambda a: D.squeeze(D.eq(a, 'hp110 b900-2 hs6000+2'), -24, 2.5)); s.fx('trumpet', lambda a: D.eq(a, 'b3000-2'))
    s.send('trumpet alto trombone', .24); s.send('sax', .22, .08); s.send('choir', .25); s.send('tenor rhythm', .1)
    return s, s.mix({'trumpet': -1, 'alto': -5, 'trombone': -5, 'sax': 0, 'choir': -1, 'tenor': -9, 'rhythm': -10, 'organ': -14, 'bass': -4, 'kick': -7, 'stick': -11, 'hat': -18, 'shekere': -15, 'bell': -16, 'conga': -10, 'crash': -18}, room=.9, tone=4800, beat_echo=2)
