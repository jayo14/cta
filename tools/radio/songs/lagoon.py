"""High Tide FM 100.1: Afrobeats."""
from band import Song
import desk as D


def groove(s, main, light='', kick='X.....x.o....... X.....x.o.....x.', dense=True):
    """The dance floor: a soft kick, rim shots in threes, the clap late in the bar, shaker and hand drums in the gaps."""
    a = main + ' ' + light
    s.beat('kick', 'kick', kick, main); s.beat('rim', 'rim', '...x..x....x..x. ...x..x....x..xo', a, pan=.08); s.beat('clap', 'clap808', '............x... ....o.......x...', main); s.beat('clap', 'snap', '....o.......x...', a, db=-4)
    s.beat('shaker', 'shd', '3.4.3.4.3.4.3.4.', a, pan=-.4); s.beat('shaker', 'shu', '.2.2.2.2.2.2.2.2', a, pan=-.4); s.beat('hat', 'hat8', 'o.x.o.x.o.x.o.xo', main, pan=.3); s.beat('hat', 'hat8o', '......x.........', main, pan=.3)
    if dense:
        s.beat('conga', 'conga', '.......x..x..... .......x..x....x', main, pan=-.28); s.beat('conga', 'quintom', '..o..o...o...o.. ..o..o...o...oo.', main, pan=-.18); s.beat('conga', 'tumba', '..............x. ..............x.', main, pan=-.35)
    s.send('rim clap', .16); s.send('conga shaker', .08)


def small_chops():
    s = Song('Small Chops', 'Carryover', 103, 'A', 'intro4 verse8 pre4 hook8 verseb8 hookb8 break8 hookc8 out4', 'minor', swing=.09, seed=11)
    s.prog('Fmaj7 G Am7 Em7'); s.prog('Dm7 Dm7 Fmaj7 G', 'pre'); s.prog('Dm9 Em7 Fmaj7 G Dm9 Em7 Fmaj7 E7', 'break')
    full = 'verse hook verseb hookb hookc'; groove(s, full, 'intro:2-3 pre break out')
    s.beat('kick', 'kick', 'X.......o.......', 'pre:0-2 break'); s.beat('fill', 'tomhs', '........x.x.x.xx', 'pre:3 verse:7 verseb:7', pan=.15); s.beat('fill', 'tomls', '..........x.x.x.', 'break:7', pan=-.1); s.beat('crash', 'crash', 'X...............', 'hook:0 hookb:0 hookc:0 break:0', cut=3.5)
    # bass: sings with the kick, walks at the end of the bar
    s.play('bass', 'sub', '1:3 .:3 1:2 1:3 .:3 5,:1 1:1 | 1:3 .:3 1:2 1:2 .:2 2:2 3:2', full + ' out', base=36, follow=True)
    s.play('bass', 'sub', '1:14 .:2', 'pre break', base=36, follow=True)
    s.play('log', 'log', '.:16 | .:8 1:2 .:1 1:2 5,:1 1:2', 'hook hookb hookc', base=48, follow=True)
    # keys, guitar, pad
    s.comp('keys', 4, 'x--.o..x-..o.x-. o--.x..x-..o....', 'intro ' + full, 55, 74, rootless=False); s.comp('keys', 4, 'x---------------', 'pre break out', 55, 76)
    s.play('guitar', 27, '.:4 5^:1 .:1 8^:1 .:2 7^:1 .:1 5^:1 .:1 3^:1 .:2 | .:2 5^:1 .:1 8^:1 .:1 9^:1 8^:1 .:1 5^:1 .:1 3^:1 .:4', 'verse verseb', base=60, follow=True)
    s.play('guitar', 27, '3?:1 5?:1 8:1 5?:1 3?:1 5?:1 8:1 5?:1 3?:1 5?:1 8:1 5?:1 3?:1 5?:1 9:1 8?:1', 'hookb hookc out', base=60, follow=True)
    s.pad('pad', 'pre hook hookb break hookc out', 57, 76)
    # the hook: a voice and a marimba, one step lower with each chord, then up again
    hook = '''.:2 5:2 5:1 .:1 5:2 3:3 1:3 .:2 | .:2 4:2 4:1 .:1 4:2 2:3 7,:3 .:2 | .:2 3:2 3:1 .:1 3:2 4:2 5:4 .:2 | 7:3 5:3 4:2 5:6 .:2 |
              .:2 5:2 5:1 .:1 5:2 3:3 1:3 .:2 | .:2 4:2 4:1 .:1 4:2 2:3 7,:3 .:2 | .:2 3:2 3:1 .:1 3:2 4:2 5:4 .:2 | 7:3 5:3 4:2 2:2 1:4 .:2'''
    s.sing('voice', hook, 'e o e o a e o e o a e e o ea e o e oa', 'hook hookb hookc', base=60, voices=3, who='mm', spread=.25); s.play('mallet', 12, hook, 'hook hookb hookc', base=72, hold=.5)
    s.sing('choir', '.:12 5+8:2 5+8:2 | 7,+4:4 .:12 | .:12 5+8:2 5+8:2 | 5+9:4 .:12', 'e o', 'hookb hookc', base=60, voices=6, who='mf', spread=.7)
    # verse: the saxophone talks, leaves room, talks again
    s.play('sax', 'sax', '''.:4 8:2 7:1 8:3 5:4 .:2 | .:4 7:2 5:1 7:2 4:3 .:4 | .:2 5:1 7:1 8/:4 7:1 5:1 3:4 .:2 | 4:2 5:2 7:3 5:7 .:2 |
        .:4 8:2 7:1 8:3 10:4 .:2 | 9:3 8:1 7:2 9:2 7:4 .:4 | 8/:3 7:1 5:2 3:2 4:1 5:1 3:4 .:2 | 2:3 3:1 4:2 2:6 .:4''', 'verse', base=60)
    s.play('sax', 'sax', '''.:6 5:1 7:1 8:2 8:1 9:1 8:4 | .:4 11:3 9:1 7:2 9:4 .:2 | .:2 10/:3 9:1 8:2 7:1 8:5 .:2 | 7:1 8:1 7:1 5:1 4:2 5:6 .:4 |
        .:4 8:1 8:1 10:2 8:3 7:1 5:4 | .:4 4:1 5:1 7:2 9:3 7:3 .:2 | 8:2 10:2 12/:4 10:1 9:1 8:4 .:2 | 7:3 5:3 4:2 5:6 .:2''', 'verseb', base=60)
    s.play('sax', 'sax', '.:12 7:1 8:1 10:2 | 9:4 .:12 | .:12 8:1 10:1 12:2 | 11/:3 9:5 .:8', 'hookc', base=60)
    # the pause: thumb piano and sax alone with the chords
    s.play('thumb', 108, '1:2 3:2 5:2 8:2 7:2 5:2 3:2 5:2', 'break intro', base=60, follow=True)
    s.play('sax', 'sax', '4:6 5:2 8:6 .:2 | 7:6 5:2 4:4 .:4 | 8:4 7:2 5:4 3:4 .:2 | 2:4 4:4 7:6 .:2 | 8:6 9:2 11:6 .:2 | 9:6 7:2 5:6 .:2 | 8:3 9:1 10:4 12:4 10:4 | #7:8 .:8', 'break', base=60)
    s.fx('bass', lambda a: D.duck(a, s.tracks['kick'], .35)); s.fx('guitar', lambda a: D.chorus(D.eq(a, 'hp180 b2600+3/1'))); s.fx('keys', lambda a: D.tremolo(D.eq(a, 'hp160'), 4.4, .22)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp160 hs5000+3'), -26, 3)); s.fx('sax', lambda a: D.squeeze(D.eq(a, 'hp110 b900-2 hs6000+2'), -24, 2.5))
    s.fx('pad', lambda a: D.duck(a, s.tracks['kick'], .4, .2))
    s.send('voice', .2, .22); s.send('choir', .3, .12); s.send('sax', .22, .16); s.send('mallet thumb', .22, .2); s.send('guitar', .12, .2); s.send('keys', .12)
    return s, s.mix({'voice': 0, 'sax': 0, 'kick': -3.5, 'bass': -3, 'log': -6, 'rim': -9, 'clap': -8, 'shaker': -17, 'hat': -17, 'conga': -11, 'fill': -9, 'crash': -14, 'keys': -8, 'guitar': -8, 'pad': -13, 'mallet': -7, 'choir': -6, 'thumb': -7}, room=1.2)


def shuttle_fare():
    s = Song('Shuttle Fare', 'Front Seat', 106, 'D', 'intro4 hook8 verse8 pre4 hookb8 solo8 prec4 hookc8 out4', swing=.08, seed=12)
    s.prog('G A Bm7 D/F#'); s.prog('Em7 F#m7 G A7sus', 'pre prec'); s.prog('G D/F# Em7 A7sus', 'solo')
    full = 'hook verse hookb solo hookc'; groove(s, full, 'intro:2-3 out', 'X..o..x.o...x... X..o..x.o.....x.')
    s.beat('kick', 'kick', 'X...x...X...x...', 'pre prec'); s.beat('rise', 'snare', '1...1...1...1... 1.1.1.1.1.1.1.1. 11112121222.2... 3333444455......', 'pre prec'); s.beat('crash', 'crash', 'X...............', 'hook:0 hookb:0 hookc:0 solo:0', cut=3)
    s.play('bass', 33, '1:3 .:3 1:2 .:4 5,:2 1:2 | 1:3 .:3 1:2 .:2 3:2 2:2 1:2', full, base=36, follow=True); s.play('bass', 33, '1:4 1:4 1:4 1:4', 'pre prec', base=36, follow=True, hold=.7); s.play('sub', 'sub', '1:6 .:2 1:4 .:4', full, base=36, follow=True)
    # two guitars that lock into each other, the way a highlife band would do it
    s.play('guitar', 27, '1:1 .:1 3:1 5:1 .:1 8:1 .:1 5:1 3:1 .:1 5:1 8:1 .:1 5:1 3:1 .:1 | .:2 3:1 5:1 .:1 8:1 .:1 9:1 8:1 .:1 5:1 8:1 .:1 5:1 .:2', 'intro verse solo out', base=60, follow=True, pan=-.45)
    s.play('guitarb', 28, '.:2 5:1 .:3 5:1 .:3 8:1 .:3 5:1 .:1', full + ' out', base=60, follow=True, pan=.5); s.comp('keys', 4, '..x...x...x...x.', 'hook hookb hookc', 57, 76); s.comp('keys', 4, 'x-------x-------', 'pre prec', 57, 76)
    s.pad('pad', 'pre hookb prec hookc out', 57, 76)
    hook = '''6:2 .:1 6:1 5:2 3:2 6:4 .:4 | 5:2 .:1 5:1 3:2 2:2 5:4 .:4 | 3:2 .:1 3:1 2:2 1:2 3:4 .:4 | 5:2 3:2 2:2 1:4 .:6 |
              8:2 .:1 8:1 6:2 5:2 6:4 .:4 | 9:2 .:1 9:1 8:2 6:2 5:4 .:4 | 8:2 .:1 8:1 6:2 5:2 3:4 .:4 | 5:2 3:2 2:2 1:6 .:4'''
    s.sing('voice', hook, 'e e o a o e e o e o a a e o', 'hook hookb hookc', base=60, voices=3, who='mm', spread=.25); s.play('lead', 27, hook, 'hook hookb hookc', base=60, over=0, hold=.8); s.play('leadb', 27, hook, 'hookb hookc', base=60, under=1, hold=.8, pan=.3)
    s.sing('choir', '.:12 8+10:2 8+10:2 | 9:2 7:2 .:12 | .:12 8+10:2 8+10:2 | 8:4 .:12', 'e o', 'hookb hookc', base=60, voices=6, who='mf', spread=.7)
    s.play('flute', 73, '''.:2 3:2 5:2 6:2 5:4 .:4 | .:2 2:2 5:2 7:2 5:4 .:4 | .:2 8:2 6:2 5:2 6:3 5:1 3:4 | 5:2 3:2 2:2 3:4 .:6 |
        .:2 8/:2 6:2 8:2 10:4 .:4 | 9:3 7:3 5:6 .:4 | 8:2 6:2 5:2 3:2 5:3 6:1 5:4 | 3:4 2:2 1:6 .:4''', 'verse', base=72, vib=.15)
    s.play('flute', 73, '5:4 7:4 9:6 .:2 | 8:4 6:4 #8:6 .:2 | 11:6 10:2 9:4 8:4 | 9:12 .:4', 'pre prec', base=60, vib=.15)
    s.play('sax', 'sax', '''.:4 6:1 8:1 9:1 8:1 10:4 .:4 | 9:2 8:1 6:1 5:4 .:4 6:1 8:1 9:2 | 10:3 9:1 8:2 9:4 .:6 | 9:2 8:2 6:2 5:6 .:4 |
        .:2 11/:4 10:1 9:1 8:4 .:4 | 10:2 9:1 8:1 6:2 5:4 .:2 6:2 8:2 | 9:3 10:1 9:2 8:2 6:4 .:4 | 9:4 8:2 9:6 .:4''', 'solo', base=60)
    s.fx('bass', lambda a: D.duck(D.squeeze(D.eq(a, 'lp3500'), -22, 3), s.tracks['kick'], .25)); s.fx('sub', lambda a: D.duck(a, s.tracks['kick'], .5))
    for g in ('guitar', 'lead', 'leadb'): s.fx(g, lambda a: D.chorus(D.eq(a, 'hp170 b2800+3/1 hs8000+2')))
    s.fx('guitarb', lambda a: D.eq(a, 'hp250 b1800+3/1')); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp160 hs5000+3'), -26, 3)); s.fx('sax', lambda a: D.squeeze(D.eq(a, 'hp110 b900-2 hs6000+2'), -24, 2.5)); s.fx('pad', lambda a: D.duck(a, s.tracks['kick'], .35, .2))
    s.send('voice', .2, .2); s.send('choir', .3, .12); s.send('sax flute', .22, .18); s.send('guitar lead leadb', .14, .16); s.send('keys', .15); s.send('rise', .15)
    return s, s.mix({'voice': 0, 'lead': -5, 'leadb': -8, 'sax': 0, 'flute': -1, 'kick': -4, 'bass': -6, 'sub': -5, 'rim': -9, 'clap': -8, 'shaker': -17, 'hat': -18, 'conga': -11, 'rise': -13, 'crash': -15, 'keys': -11, 'guitar': -5, 'guitarb': -11, 'pad': -14, 'choir': -6}, room=1.1)


def dusk_on_the_bridge():
    s = Song('Dusk on the Bridge', 'Blue Hour', 96, 'E', 'intro4 verse8 hook8 verseb8 hookb8 break4 hookc8 out4', 'minor', swing=.1, seed=13)
    s.prog('Em9 Cmaj9 Am9 Bm7'); s.prog('Cmaj9 D Em9 Bm7', 'hook hookb hookc'); s.prog('Am9 Bm7 Cmaj7 D', 'break')
    full = 'verse hook verseb hookb hookc'; groove(s, full, 'intro:2-3 out', 'X......o..x..... X......o..x...o.')
    s.beat('kick', 'kickd', 'X...............', 'break intro out'); s.beat('fill', 'tomls', '..........x..x.x', 'break:3 verse:7', pan=.1); s.beat('crash', 'crash', 'X...............', 'hook:0 hookb:0 hookc:0', cut=4)
    s.play('bass', 'sub', '1:6 .:1 1:2 .:1 1:3 5,:1 7,:2 | 1:6 .:1 1:2 .:1 1:4 .:2', full + ' out', base=36, follow=True); s.play('log', 'log', '.:3 1:2 .:1 1:2 .:2 5,:2 .:1 1:3 | .:16', 'hook hookb hookc', base=48, follow=True)
    s.comp('piano', 0, 'x-----x---o-----', 'intro verse verseb break out', 55, 76, bank=8); s.comp('piano', 0, 'x-..x-..o-..x-o.', 'hook hookb hookc', 57, 78, bank=8); s.pad('pad', '*', 55, 76, dark=1200)
    s.play('guitar', 24, '1:1 5:1 8:1 9:1 10:1 9:1 8:1 5:1 1:1 5:1 8:1 9:1 10:1 12:1 10:1 9:1', 'verseb hookb hookc break', base=48, follow=True, pan=.4)
    s.play('soprano', 'soprano', '''.:4 5:3 4:1 3:4 2:2 1:2 | 3:6 2:2 3:2 5:4 .:2 | .:4 3:3 2:1 1:4 7,:2 1:2 | 2:8 .:2 2:2 3:2 4:2 |
        5:6 7:2 5:4 .:4 | 5:2 4:2 3:2 2:2 3:6 .:2 | 1:2 3:2 5:4 4:2 3:2 .:4 | 2:10 .:6''', 'verse', base=60)
    s.play('soprano', 'soprano', '''.:2 8:2 7:2 5:2 7:4 .:4 | 5:3 4:1 3:4 .:2 3:2 5:2 7:2 | 8/:6 7:2 5:4 .:4 | 4:3 5:1 4:2 2:6 .:4 |
        .:2 8:2 9:2 10:2 9:4 8:4 | 7:3 8:1 7:2 5:6 .:4 | 3:2 5:2 8:4 7:2 5:2 .:4 | 7:4 5:4 4:6 .:2''', 'verseb', base=60)
    hook = '5:3 5:1 .:2 5:2 3:4 .:4 | 4:3 4:1 .:2 4:2 2:4 .:4 | 3:3 3:1 .:2 3:2 1:2 2:2 3:4 | 4:4 3:2 2:6 .:4'
    s.sing('voice', hook, 'o o o a o o o a o o o e o a a o', 'hook hookb hookc', base=60, voices=4, who='mfm', spread=.45); s.play('bell', 4, hook, 'hook hookb hookc', base=72, hold=.7)
    s.play('soprano', 'soprano', '.:12 5:1 7:1 8:2 | 9:4 .:8 7:2 8:2 | 10/:4 9:2 8:2 7:4 .:4 | .:16', 'hookb hookc', base=60)
    s.play('strings', 48, '8:16 | 9:16 | 10:16 | 11:8 9:8', 'break hookc', base=60)
    s.fx('bass', lambda a: D.duck(a, s.tracks['kick'], .4)); s.fx('guitar', lambda a: D.chorus(D.eq(a, 'hp200 b3000+2'))); s.fx('soprano', lambda a: D.squeeze(D.eq(a, 'hp180 hs6000+2'), -24, 2.5)); s.fx('piano', lambda a: D.eq(a, 'hp150 b400-2')); s.fx('pad', lambda a: D.duck(a, s.tracks['kick'], .35, .25))
    s.send('soprano', .32, .25); s.send('voice', .35, .15); s.send('piano bell', .22, .1); s.send('strings', .3); s.send('guitar', .2, .1)
    return s, s.mix({'soprano': 0, 'voice': -1, 'bell': -9, 'piano': -6, 'kick': -4, 'bass': -3, 'log': -7, 'rim': -10, 'clap': -9, 'shaker': -18, 'hat': -19, 'conga': -13, 'fill': -9, 'crash': -15, 'guitar': -12, 'pad': -11, 'strings': -10}, room=1.9)
