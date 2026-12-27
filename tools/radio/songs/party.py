"""Party Rice FM 104.9: juju, talking drums, fuji drums."""
from band import Song
import desk as D


def drummers(s, w, kit=True):
    """The row of drummers at the back of a juju band."""
    s.beat('shekere', 'bigd', 'x.x.x.x.x.x.x.x.', w, pan=-.4, cut=.16); s.beat('shekere', 'cabasa', '.o.o.o.o.o.o.o.o', w, pan=-.4, db=-5)
    s.beat('bell', 'agogoh', 'x....x..x....x..', w, pan=.45); s.beat('bell', 'agogol', '...x.......x....', w, pan=.45)
    s.beat('conga', 'conga', '..x...x...x..x.x', w, pan=.25); s.beat('conga', 'tumba', 'x.......x...x...', w, pan=.2); s.beat('omele', 'bongoh', 'x.xxx.xxx.xxx.xx', w, pan=-.25, wobble=.2); s.beat('omele', 'bongol', '.x...x...x...x..', w, pan=-.25)
    if kit: s.kit('kick', 36, 'x.....o.x.....x.', w, 8); s.kit('snare', 38, '....x.......x... ....x.......x..1', w, 8); s.kit('hat', 42, '4.2.4.2.4.2.4.2.', w, 8, pan=.2)
    s.send('bell conga omele snare', .12)


def spray_softly():
    s = Song('Spray Softly', 'Alhaji Agbada & His Table Band', 114, 'D', 'intro8 A8 B8 steel8 A8 drums8 B8 out4', swing=.1, seed=41)
    s.prog('D G A7 D'); s.prog('D D G G A7 A7 D D', 'steel'); s.prog('D', 'drums')
    drummers(s, 'intro:4-7 A B steel drums out'); s.kit('crash', 49, 'x...............', 'A:0 B:0 steel:0', 8)
    s.play('bass', 33, '1:3 .:1 1:2 5,:2 .:2 5,:2 1:2 3:2 | 1:3 .:1 1:2 5,:2 .:2 3:2 5:2 6:2', 'intro A B steel out', base=36, follow='bass'); s.play('bass', 33, '1:2 .:6 1:2 .:6', 'drums', base=36, follow='bass')
    s.play('g', 27, '5:1 .:1 5:1 6:1 .:1 5:1 3:1 .:1 5:1 .:1 6:1 5:1 .:1 3:1 2:1 3:1', 'intro A B steel out', base=60, follow=True, pan=-.55); s.play('gb', 27, '1:1 .:2 5,:1 .:2 1:1 .:1 3:1 .:2 1:1 .:1 5,:1 .:2', 'intro A B steel out', base=60, follow=True, pan=.55); s.comp('gc', 28, '..x...x...x...x.', 'A B steel out', 57, 74, pan=.3, hold=.5)
    lead = '''.:2 5:2 5:2 6:2 5:4 3:4 | 6:2 6:2 5:2 4:6 .:4 | .:16 | .:16 | .:2 8:2 8:2 6:2 5:4 6:4 | 8:2 6:2 5:2 6:6 .:4 | .:16 | .:16'''
    ans = '''.:16 | .:16 | .:2 5:2 5:2 4:2 5:4 2:4 | 3:2 2:2 1:8 .:4'''
    s.sing('voice', lead, 'e o a e o o e a', 'A', base=60, who='m', vib=.28); s.sing('voice', lead, 'e o a e o o e a', 'A', base=60, who='m', vib=.28, under=1, db=-5, pan=.2)
    for u in (0, 1): s.sing('choir', ans, 'e o a e o', 'A', base=60, who='mm', voices=5, spread=.5, under=u)
    both = '8:3 8:1 8:2 9:2 10:4 .:4 | 8:3 8:1 6:2 8:2 6:4 .:4 | 7:3 7:1 7:2 8:2 9:4 .:4 | 8:2 6:2 5:8 .:4 | 10:3 10:1 9:2 8:2 10:4 .:4 | 11:3 10:1 8:2 6:2 8:4 .:4 | 9:2 9:2 7:2 5:2 4:4 .:4 | 5:2 6:2 8:8 .:4'
    for u in (0, 1): s.sing('choir', both, 'e e o a o', 'B', base=48, who='mf', voices=6, spread=.6, under=u)
    # the talking drum answers whoever is singing
    s.talk('talk', '''. . . . . . . . . . . . . . . . | . . . . . . . . . . . . L . H M | . . . . . . . . . . . . . . . . | . . . . . . H . H M . L . LH - . |
        . . . . . . . . . . . . . . . . | . . . . . . . . . . . . H . M L | . . . . . . . . . . . . . . . . | . . . . . . L L H . M . HL - - .''', 'A', pan=.1)
    s.talk('talk', 'L . H H . M . L . H . M LH - . . | . . L . H . . M . . L . . L L .', 'B intro:4-7 out', pan=.1, db=-4)
    s.talk('talk', '''L! . . L . . H! . H . M . L . . . | LH! - - . H . M . L . L . M . . . | H H . H H . M M . M M . L . L . | HL! - - - . . LH! - - - . . H . H . |
        L . L H . L . L H . L . H H M L | M . H . M . L . M . H . HL - - - | L L L L M M M M H H H H H . H . | HL! - - . L . . . L! . . . . . . .''', 'drums', pan=.1); s.beat('claps', 'claps', '....x.......x...', 'drums B', pan=-.1)
    s.play('steel', 26, '''5/:6 6:2 5:4 3:4 | 1/:8 .:8 | 6/:6 8:2 6:4 5:4 | 4:10 .:6 | 7/:6 8:2 9:4 7:4 | 5:6 4:2 2:6 .:2 | 3/:4 5:4 8:6 .:2 | 6:4 5:4 3:8''', 'steel', base=60, bank=8, vib=.22)
    s.play('steel', 26, '8/:12 .:4 | .:16 | 9/:6 7:6 .:4 | .:16', 'B', base=60, bank=8, vib=.22, db=-4); s.play('steel', 26, '5/:8 3:8 | 4:8 6:8 | 7:8 5:8 | 8:16', 'intro out', base=60, bank=8, vib=.22)
    s.comp('organ', 21, 'x---------------', 'B steel', 57, 74)
    for g in ('g', 'gb', 'gc'): s.fx(g, lambda a: D.chorus(D.eq(a, 'hp170 b2500+3/1 lp9000'), mix=.3))
    s.fx('steel', lambda a: D.chorus(D.eq(a, 'hp200 b1500+2'), mix=.4)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp150 hs5000+2'), -24, 3)); s.fx('bass', lambda a: D.squeeze(a, -22, 3))
    s.send('steel', .4, .2); s.send('voice choir', .22, .06); s.send('talk', .14); s.send('g gb', .12, .1); s.send('claps', .2)
    return s, s.mix({'voice': 0, 'choir': 0, 'talk': -1, 'steel': -3, 'g': -7, 'gb': -9, 'gc': -12, 'bass': -5, 'kick': -7, 'snare': -12, 'hat': -19, 'shekere': -13, 'bell': -15, 'conga': -10, 'omele': -13, 'organ': -15, 'claps': -11, 'crash': -18}, room=1.3)


def canopy_and_chairs():
    s = Song('Canopy and Chairs', 'Aso Ebi Orchestra', 122, 'G', 'intro4 A8 B8 A8 B8 seben16 B8 out4', swing=.06, seed=42)
    s.prog('G C D C'); s.prog('G C D7 G', 'B out'); drummers(s, 'intro:2-3 A B seben out'); s.kit('crash', 49, 'x...............', 'A:0 B:0 seben:0 seben:8', 8); s.kit('snare', 38, '........2.2.3434', 'intro:3 A:7 B:7 seben:7', 8)
    s.play('bass', 37, '1:2 .:1 1:1 5:2 .:1 5:1 8:2 .:1 5:1 6:2 5:2', '*', base=36, follow='bass')
    s.play('g', 27, '8:1 5:1 3:1 5:1 8:1 5:1 9:1 5:1 8:1 5:1 3:1 5:1 6:1 5:1 3:1 5:1', '*', base=60, follow=True, pan=-.5); s.play('gb', 27, '.:2 3+5:1 .:1 .:2 3+5:1 .:1 .:2 4+6:1 .:1 3+5:1 .:3', 'A B seben out', base=60, follow=True, pan=.55, hold=.7)
    s.sing('voice', '''.:4 5:2 5:2 3:4 .:4 | 6:2 5:2 4:2 6:6 .:4 | 7:2 6:2 5:2 7:6 .:4 | 6:2 5:2 4:2 3:6 .:4 | .:4 8:2 8:2 5:4 .:4 | 8:2 6:2 5:2 6:6 .:4 | 9:2 8:2 7:2 9:6 .:4 | 8:2 6:2 5:2 4:6 .:4''', 'e o e a o e o a', 'A', base=60, who='f', vib=.25)
    for u in (0, 1): s.sing('choir', '8:2 .:1 8:1 8:2 .:2 5:4 .:4 | 8:2 .:1 8:1 6:2 .:2 6:4 .:4 | 9:2 .:1 9:1 9:2 .:2 7:4 .:4 | 8:2 7:2 6:2 5:6 .:4', 'e o e a', 'B', base=48, who='mf', voices=7, spread=.65, under=u)
    for n, i, u in (('trumpet', 56, 0), ('trombone', 57, 2)): s.play(n, i, '.:12 5^:2 5^:2 | .:12 6^:2 6^:2 | .:12 7^:2 7^:2 | .:8 5^:1 .:1 6^:1 .:1 8:4', 'B', base=60, under=u); s.play(n, i, '8:4 .:12 | 8:2 .:2 6:2 .:10 | 9:4 .:12 | 8:2 .:2 6:2 .:2 5:4 .:4', 'seben:8-15', base=60, under=u)
    s.play('lead', 27, '''5:1 6:1 8:1 5:1 6:1 8:1 5:1 6:1 8:1 5:1 6:1 8:1 10:2 8:2 | 8:1 6:1 5:1 8:1 6:1 5:1 8:1 6:1 5:1 8:1 6:1 5:1 6:2 8:2 | 9:1 7:1 5:1 9:1 7:1 5:1 9:1 7:1 5:1 9:1 7:1 5:1 7:2 9:2 | 8:1 6:1 8:1 10:1 8:1 6:1 8:1 10:1 11:2 10:2 8:4 |
        3+5:1 .:1 3+5:1 4+6:1 .:1 3+5:1 .:1 3+5:1 5+8:2 4+6:2 3+5:4 | 6+8:1 .:1 6+8:1 6+8:1 .:1 8+10:1 .:1 6+8:1 4+6:2 6+8:2 6+8:4 | 7+9:1 .:1 7+9:1 9+11:1 .:1 7+9:1 .:1 7+9:1 5+7:2 7+9:2 5+7:4 | 6+8:2 5+7:2 4+6:2 6+8:2 4+6:4 .:4''', 'seben', base=60)
    s.play('lead', 27, '.:12 3:1 5:1 6:1 8:1 | .:16 | .:12 5:1 7:1 9:1 7:1 | .:16', 'A', base=60, pan=.15)
    s.talk('talk', 'L . . H . . M . . H . . L . . . | . . H . H . M . L . . LH - . . .', 'intro A', pan=.1, db=-5); s.talk('talk', 'H . H . M . L . . . . . . . . . | . . . . . . . . L . M . LH - - . | H H H . M M M . L L L . H . . . | HL - - - . . . . LH! - - . . . . .', 'seben B', pan=.1)
    s.comp('organ', 17, '..x...x...x...x.', 'B seben', 57, 74)
    for g in ('g', 'gb', 'lead'): s.fx(g, lambda a: D.chorus(D.eq(a, 'hp180 b2700+3/1'), mix=.35))
    s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp220'), speed=None)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp180 hs5000+2'), -24, 3)); s.fx('bass', lambda a: D.squeeze(a, -22, 3))
    s.send('voice choir', .24, .08); s.send('lead g gb', .13, .14); s.send('trumpet trombone', .24); s.send('talk', .12)
    return s, s.mix({'voice': 0, 'choir': 0, 'lead': -1, 'talk': -3, 'trumpet': -4, 'trombone': -6, 'g': -8, 'gb': -10, 'bass': -4, 'kick': -6, 'snare': -10, 'hat': -18, 'shekere': -14, 'bell': -16, 'conga': -10, 'omele': -14, 'organ': -14, 'crash': -17}, room=1.1)


def until_the_cooler_is_empty():
    s = Song('Until the Cooler Is Empty', 'Second Canopy', 126, 'A', 'intro8 A16 break8 B16 talk8 B8 out4', 'minor', swing=.07, seed=43)
    s.prog('Am Am Am G'); full = 'intro:4-7 A B talk out'; drummers(s, full, kit=False)
    s.kit('kick', 36, 'x..x..x...x.x...', 'A B talk out', 8); s.kit('snare', 37, '....x..x....x..x', 'A B', 8); s.beat('sakara', 'frames', 'x.xx.x.xx.xx.x.x', full, pan=-.1); s.beat('sakara', 'frame', 'x.....x...x.....', full, pan=0); s.beat('claps', 'claps', '....x.......x...', 'break B', pan=.1); s.beat('fill', 'tomls', '........x.xxx.xx', 'intro:7 A:7 A:15 break:7 B:15', pan=.1); s.beat('bell', 'bell2', 'x..x..x...x.x...', 'break', pan=.4)
    call = '''.:2 5:1 5:1 7:2 5:2 4:2 5:4 .:2 | .:4 5:1 4:1 3:2 4:2 3:2 1:4 | .:2 5:1 7:1 8:2 7:2 8:2 7:4 .:2 | 7:2 5:2 4:2 5:6 .:4 | .:2 8:1 8:1 10:2 8:2 7:2 8:4 .:2 | .:4 7:1 8:1 7:2 5:2 4:2 5:4 | .:2 5:1 4:1 5:2 7:2 5:2 4:2 3:2 .:2 | 4:2 3:2 7,:2 1:6 .:4'''
    s.sing('voice', call, 'e o a e o a o', 'A', base=48, who='m', vib=.3, glide=.06)
    s.sing('choir', '1:2 1:2 3:2 1:2 4:4 .:4 | 3:2 1:2 7,:2 1:6 .:4 | 1:2 1:2 3:2 4:2 5:4 .:4 | 4:2 3:2 2:2 7,:6 .:4', 'e o a o', 'break B', base=60, who='mm', voices=7, spread=.6, vib=.12)
    s.sing('voice', '.:16 | .:12 5:1 7:1 8:2 | 7:4 .:12 | .:12 8:2 7:2', 'e a o', 'B', base=48, who='m', vib=.3, glide=.06)
    s.talk('talk', 'L . . L . . H . H . M . L . . . | . . LH - . H . M . . L . . . . .', 'intro A', pan=.15, db=-4); s.talk('talk', '. . . . . . . . . . . . H . H M | . . . . . . . . . . . . LH - . . | . . . . . . . . . . . . H M L . | . . . . . . . . . . . . HL - - .', 'B', pan=.15)
    s.talk('talk', '''L! . H . L . H . L L H H M . . . | H! . . H . . M . . M . . L . L . | LH! - - . LH! - - . H . M . L . . . | H H M M L L M M H H H H HL! - - - |
        . . L . . H . . M . . L . . H . | L H L H L H L H M . M . L . . . | H! . H H . H H . M . M M . L L . | LH! - - - HL! - - - L! . . . . . . .''', 'talk', pan=.05, tune=2)
    s.play('bass', 33, '1:2 .:4 1:2 .:2 5,:2 7,:2 .:2 | 1:2 .:4 1:2 .:2 3:2 4:2 .:2', 'A B talk out', base=36, follow='bass'); s.play('organ', 18, '8:1 .:2 8:1 .:2 7:1 .:1 5:2 7:2 .:4 | .:16', 'B talk', base=60); s.play('organ', 18, '5:2 4:2 5:4 .:8 | .:16', 'A:8-15', base=60)
    s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp220 lp5000'))); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp140 b2500+3/1'), -24, 3)); s.send('voice', .2, .14); s.send('choir', .24, .05); s.send('talk sakara', .14); s.send('claps', .2); s.send('organ', .15, .1)
    return s, s.mix({'voice': 0, 'choir': 0, 'talk': -1, 'bass': -6, 'kick': -5, 'snare': -13, 'sakara': -8, 'shekere': -13, 'bell': -15, 'conga': -9, 'omele': -12, 'organ': -10, 'claps': -9, 'fill': -9}, room=1.0)
